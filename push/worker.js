/**
 * BEACON push (Cloudflare Worker `beacon-push`, Dec 2, 2026).
 *
 * Sends iPhone/iPad push alerts for the BEACON app. No ArcGIS login and no county data stored here:
 *   - The app registers its device token and the topics it wants (POST /register).
 *   - Every 2 minutes the Worker reads three PUBLIC ArcGIS layers and pushes anything new:
 *       reports    new Stormwatch responder storm reports
 *       lifelines  a lifeline changing status in the Lifeline Status feed (what SIGNAL shows)
 *       alerts     new public BOCO ALERT messages (Resident org, from the Everbridge alert feed)
 *   - GET /inbox returns the last 50 pushes, so the app can show a list.
 *
 * Storage: KV namespace bound as PUSH. Keys: dev:<sha256(token)> → {token, topics, at}; state:<topic> → cursor;
 * inbox → recent pushes. Device tokens are deleted when Apple says they are no longer valid.
 *
 * Secrets: APNS_KEY (the .p8 file's text), APNS_KEY_ID. Vars: APNS_TEAM_ID, APNS_TOPIC (bundle id), APNS_HOST.
 */
const SVC = 'https://services6.arcgis.com/6h5xc2eGkGuRiFia/arcgis/rest/services/';
export const SOURCES = {
  reports: { url: SVC + 'Responder_Storm_Situation_Reports_4_view/FeatureServer/0' },
  lifelines: { url: SVC + 'EmergencyInformation_public_468a9f8a8b8e4b2a9c4102a1d00243f1/FeatureServer/1' },
  alerts: { item: 'f6b98ba37fd74b46b28d5127c2bfe6b8' }, // BOCO_Alert_Status_public (Resident only)
};
export const TOPICS = Object.keys(SOURCES);
export const LIFELINES = [['safetysecurity', 'Safety & Security'], ['foodhydrationshelter', 'Food, Water, Shelter'], ['healthmedical', 'Health & Medical'], ['energy', 'Energy'],
  ['communications', 'Communications'], ['transportation', 'Transportation'], ['hazardousmaterials', 'Hazardous Materials'], ['watersystems', 'Water Systems']];
const WORDS = { 'Minimal Impact': 'Stabilized', 'Moderate Impact': 'Impacted', 'Significant Impact': 'Destabilized' };
const MAX_INBOX = 50;

const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });
export async function sha(s) { return b64u(await crypto.subtle.digest('SHA-256', enc.encode(s))); }

// ---------- APNs ----------
let jwtCache = null;
export async function apnsJwt(env, now = Date.now()) {
  if (jwtCache && now - jwtCache.at < 45 * 60000 && jwtCache.kid === env.APNS_KEY_ID) return jwtCache.jwt;
  const pem = String(env.APNS_KEY || '').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  if (!pem || !env.APNS_KEY_ID) throw new Error('APNS_KEY / APNS_KEY_ID not set');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = b64u(enc.encode(JSON.stringify({ alg: 'ES256', kid: env.APNS_KEY_ID })));
  const body = b64u(enc.encode(JSON.stringify({ iss: env.APNS_TEAM_ID, iat: Math.floor(now / 1000) })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(head + '.' + body));
  jwtCache = { jwt: head + '.' + body + '.' + b64u(sig), at: now, kid: env.APNS_KEY_ID };
  return jwtCache.jwt;
}
export function resetJwt() { jwtCache = null; }

/** Send one push to one device. Returns 'ok', 'gone' (token dead: delete it) or an error string. */
export async function sendOne(env, token, note, fetchFn = fetch) {
  const host = env.APNS_HOST || 'api.push.apple.com';
  const r = await fetchFn(`https://${host}/3/device/${token}`, { method: 'POST', headers: {
    authorization: 'bearer ' + await apnsJwt(env), 'apns-topic': env.APNS_TOPIC || 'com.dmurray.BEACON', 'apns-push-type': 'alert', 'apns-priority': '10',
    'apns-expiration': String(Math.floor(Date.now() / 1000) + 6 * 3600), 'content-type': 'application/json' },
    body: JSON.stringify({ aps: { alert: { title: note.title, body: note.body }, sound: 'default', 'thread-id': note.topic, 'mutable-content': 0 }, topic: note.topic, ref: note.ref || '' }) });
  if (r.ok) return 'ok';
  let reason = ''; try { reason = (await r.json()).reason || ''; } catch (e) {}
  if (r.status === 410 || reason === 'BadDeviceToken' || reason === 'Unregistered' || reason === 'DeviceTokenNotForTopic') return 'gone';
  return `HTTP ${r.status} ${reason}`;
}

async function devices(env) {
  const out = []; let cursor;
  do {
    const l = await env.PUSH.list({ prefix: 'dev:', cursor });
    for (const k of l.keys) { const d = await env.PUSH.get(k.name, 'json'); if (d) out.push({ key: k.name, ...d }); }
    cursor = l.list_complete ? null : l.cursor;
  } while (cursor);
  return out;
}

export async function broadcast(env, notes, fetchFn = fetch) {
  if (!notes.length) return { sent: 0 };
  const devs = await devices(env), res = { sent: 0, gone: 0, failed: 0, errors: [] };
  for (const n of notes) {
    for (const d of devs) {
      if (!(d.topics || []).includes(n.topic)) continue;
      const r = await sendOne(env, d.token, n, fetchFn).catch((e) => 'error ' + e.message);
      if (r === 'ok') res.sent++;
      else if (r === 'gone') { res.gone++; await env.PUSH.delete(d.key); }
      else { res.failed++; if (res.errors.length < 5) res.errors.push(r); }
    }
  }
  const inbox = (await env.PUSH.get('inbox', 'json')) || [];
  await env.PUSH.put('inbox', JSON.stringify(notes.map((n) => ({ ...n, at: Date.now() })).concat(inbox).slice(0, MAX_INBOX)));
  return res;
}

// ---------- what's new ----------
async function q(fetchFn, url, params) {
  const r = await fetchFn(url + '/query?' + new URLSearchParams({ f: 'json', ...params }));
  const j = await r.json(); if (j.error) throw new Error(JSON.stringify(j.error).slice(0, 200)); return j;
}
async function alertsUrl(env, fetchFn) {
  const cached = await env.PUSH.get('url:alerts'); if (cached) return cached;
  const it = await (await fetchFn(`https://www.arcgis.com/sharing/rest/content/items/${SOURCES.alerts.item}?f=json`)).json();
  if (!it.url) throw new Error('alert view not found'); const u = it.url.replace(/\/$/, '') + '/0';
  await env.PUSH.put('url:alerts', u, { expirationTtl: 86400 }); return u;
}

/** New rows since the stored cursor (highest OBJECTID). First run only sets the cursor (no flood of old pushes). */
export async function newRows(env, topic, url, fields, fetchFn) {
  const st = await env.PUSH.get('state:' + topic, 'json');
  if (!st) { const j = await q(fetchFn, url, { where: '1=1', outStatistics: JSON.stringify([{ statisticType: 'max', onStatisticField: 'OBJECTID', outStatisticFieldName: 'm' }]) });
    const m = (j.features && j.features[0] && j.features[0].attributes.m) || 0; await env.PUSH.put('state:' + topic, JSON.stringify({ oid: m })); return { rows: [], prev: null }; }
  const j = await q(fetchFn, url, { where: `OBJECTID > ${Number(st.oid) || 0}`, outFields: fields, orderByFields: 'OBJECTID ASC', resultRecordCount: '50', returnGeometry: 'false' });
  const rows = (j.features || []).map((f) => f.attributes);
  if (rows.length) await env.PUSH.put('state:' + topic, JSON.stringify({ ...st, oid: rows[rows.length - 1].OBJECTID }));
  return { rows, prev: st };
}

/** Same title as the Stormwatch pop-up: the type's name from the layer's list, or what was typed for "Other". */
export function reportNote(a, labels = {}) {
  const code = String(a.type || '');
  let type = labels[code] || code.replace(/_/g, ' ');
  if (code.toLowerCase() === 'other' && a.type_other) type = a.type_other;
  return { topic: 'reports', title: 'Responder report: ' + (type || 'Storm report').slice(0, 60), body: String(a.comments || '').slice(0, 160) || 'Open Stormwatch for details.', ref: String(a.OBJECTID) };
}
async function typeLabels(env, fetchFn) {
  const c = await env.PUSH.get('labels:reports', 'json'); if (c) return c;
  const j = await (await fetchFn(SOURCES.reports.url + '?f=json')).json(), m = {};
  for (const f of j.fields || []) if (String(f.name).toLowerCase() === 'type') for (const cv of (f.domain || {}).codedValues || []) m[cv.code] = cv.name;
  await env.PUSH.put('labels:reports', JSON.stringify(m), { expirationTtl: 86400 }); return m;
}
export function lifelineNotes(prevRow, row) {
  if (!prevRow) return [];
  return LIFELINES.filter(([f]) => (prevRow[f] || '') !== (row[f] || '') && row[f]).map(([f, name]) => ({ topic: 'lifelines', title: 'Lifeline: ' + name, body: `Now ${WORDS[row[f]] || row[f]} (was ${WORDS[prevRow[f]] || prevRow[f] || 'not assessed'}).`, ref: f }));
}
export function alertNote(a) {
  if (/^(TEST|EXERCISE)/i.test(a.alert_type || '') || /TEST|EXERCISE/.test(a.title || '')) return null;
  return { topic: 'alerts', title: 'BOCO Alert: ' + String(a.title || a.alert_type || 'New alert').replace(/^BOCO ALERT:\s*/i, '').slice(0, 80), body: String(a.message || a.last_message || '').slice(0, 180), ref: String(a.OBJECTID) };
}

export async function runPoll(env, fetchFn = fetch) {
  const notes = [], log = {};
  try { const { rows } = await newRows(env, 'reports', SOURCES.reports.url, '*', fetchFn); if (rows.length) { const lb = await typeLabels(env, fetchFn).catch(() => ({})); rows.forEach((a) => notes.push(reportNote(a, lb))); } log.reports = rows.length; } catch (e) { log.reports = 'error ' + e.message; }
  try {
    const url = SOURCES.lifelines.url, { rows, prev } = await newRows(env, 'lifelines', url, '*', fetchFn);
    if (rows.length) { let before = prev && prev.row; for (const r of rows) { notes.push(...lifelineNotes(before, r)); before = r; } await env.PUSH.put('state:lifelines', JSON.stringify({ oid: rows[rows.length - 1].OBJECTID, row: rows[rows.length - 1] })); }
    else if (prev && !prev.row) { const j = await q(fetchFn, url, { where: '1=1', outFields: '*', orderByFields: 'OBJECTID DESC', resultRecordCount: '1' }); if (j.features && j.features[0]) await env.PUSH.put('state:lifelines', JSON.stringify({ oid: prev.oid, row: j.features[0].attributes })); }
    log.lifelines = rows.length;
  } catch (e) { log.lifelines = 'error ' + e.message; }
  try { const { rows } = await newRows(env, 'alerts', await alertsUrl(env, fetchFn), '*', fetchFn); rows.forEach((a) => { const n = alertNote(a); if (n) notes.push(n); }); log.alerts = rows.length; } catch (e) { log.alerts = 'error ' + e.message; }
  let sent = { sent: 0 };
  if (notes.length) { try { sent = await broadcast(env, notes, fetchFn); } catch (e) { sent = { error: e.message }; } }
  console.log(JSON.stringify({ push: { ...log, notes: notes.length, ...sent } }));
  return { log, notes, sent };
}

// ---------- HTTP ----------
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,DELETE', 'access-control-allow-headers': 'content-type' } });
    if (url.pathname === '/health') return json({ ok: true, service: 'BEACON push', apns: !!(env.APNS_KEY && env.APNS_KEY_ID) });
    if (url.pathname === '/inbox' && req.method === 'GET') return json({ items: (await env.PUSH.get('inbox', 'json')) || [] });
    if (url.pathname === '/register' && (req.method === 'POST' || req.method === 'DELETE')) {
      let b = {}; try { b = await req.json(); } catch (e) { return json({ error: 'bad body' }, 400); }
      const token = String(b.token || '').toLowerCase();
      if (!/^[0-9a-f]{64,200}$/.test(token)) return json({ error: 'bad token' }, 400);
      const key = 'dev:' + await sha(token);
      if (req.method === 'DELETE') { await env.PUSH.delete(key); return json({ ok: true }); }
      const topics = (Array.isArray(b.topics) ? b.topics : TOPICS).filter((t) => TOPICS.includes(t));
      await env.PUSH.put(key, JSON.stringify({ token, topics, at: Date.now(), app: String(b.app || 'beacon').slice(0, 20) }), { expirationTtl: 180 * 86400 });
      return json({ ok: true, topics });
    }
    return json({ error: 'not found' }, 404);
  },
  async scheduled(event, env, ctx) { ctx.waitUntil(runPoll(env)); },
};

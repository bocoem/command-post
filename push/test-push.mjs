// node push/test-push.mjs
import W, { runPoll, apnsJwt, resetJwt, lifelineNotes, alertNote, reportNote, sha } from './worker.js';
import { webcrypto } from 'node:crypto';
let fails = 0; const ok = (c, m) => { if (c) console.log('PASS ' + m); else { fails++; console.log('FAIL ' + m); } };

class KV { constructor() { this.m = new Map(); } async get(k, t) { const v = this.m.get(k); return v == null ? null : t === 'json' ? JSON.parse(v) : v; } async put(k, v) { this.m.set(k, v); } async delete(k) { this.m.delete(k); }
  async list({ prefix }) { return { keys: [...this.m.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }; } }

// a real P-256 key in PKCS8, like Apple's .p8
const kp = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const pk8 = Buffer.from(await webcrypto.subtle.exportKey('pkcs8', kp.privateKey)).toString('base64');
const env = { PUSH: new KV(), APNS_KEY: `-----BEGIN PRIVATE KEY-----\n${pk8}\n-----END PRIVATE KEY-----`, APNS_KEY_ID: 'ABC123DEFG', APNS_TEAM_ID: '6N9P686FD4', APNS_TOPIC: 'com.dmurray.BEACON' };

// JWT signs and verifies
const jwt = await apnsJwt(env);
const [h, b, s] = jwt.split('.'); const unb = (x) => Buffer.from(x.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
ok(JSON.parse(unb(h)).kid === 'ABC123DEFG' && JSON.parse(unb(b)).iss === '6N9P686FD4', 'JWT header and claims');
ok(await webcrypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, kp.publicKey, unb(s), new TextEncoder().encode(h + '.' + b)), 'JWT ES256 signature verifies');

// register
const tok = 'ab'.repeat(32), tok2 = 'cd'.repeat(32);
const call = async (path, method = 'GET', body) => { const r = await W.fetch(new Request('https://p' + path, { method, body: body ? JSON.stringify(body) : undefined }), env); return [r.status, await r.json()]; };
ok((await call('/register', 'POST', { token: 'nope' }))[0] === 400, 'bad token refused');
ok((await call('/register', 'POST', { token: tok, topics: ['reports', 'lifelines', 'alerts', 'junk'] }))[1].topics.length === 3, 'register with topics (junk dropped)');
await call('/register', 'POST', { token: tok2, topics: ['alerts'] });
ok(env.PUSH.m.has('dev:' + await sha(tok)), 'stored under a hash');
ok((await call('/health'))[1].apns === true, 'health');

// fake ArcGIS + APNs
let rows = { reports: [{ OBJECTID: 10 }], lifelines: [{ OBJECTID: 5, energy: 'Minimal Impact' }], alerts: [{ OBJECTID: 3 }] };
const sent = [];
const fakeFetch = async (url, opts = {}) => {
  const u = String(url), j = (o) => new Response(JSON.stringify(o));
  if (u.includes('api.push.apple.com')) { const t = u.split('/').pop(); sent.push({ t, body: JSON.parse(opts.body), auth: opts.headers.authorization }); return t === tok2 ? new Response(JSON.stringify({ reason: 'Unregistered' }), { status: 410 }) : new Response('', { status: 200 }); }
  if (u.includes('/sharing/rest/content/items/')) return j({ url: 'https://svc/BOCO_Alert_Status_public/FeatureServer' });
  if (u.endsWith('Responder_Storm_Situation_Reports_4_view/FeatureServer/0?f=json')) return j({ fields: [{ name: 'type', domain: { codedValues: [{ code: 'tree_down', name: 'Tree down' }] } }] });
  const topic = u.includes('Responder') ? 'reports' : u.includes('EmergencyInformation') ? 'lifelines' : 'alerts';
  const p = Object.fromEntries(new URL(u).searchParams);
  if (p.outStatistics) return j({ features: [{ attributes: { m: Math.max(...rows[topic].map((r) => r.OBJECTID)) } }] });
  const after = Number((p.where.match(/OBJECTID > (\d+)/) || [])[1] || -1);
  let fs = rows[topic].filter((r) => after < 0 || r.OBJECTID > after);
  if (p.orderByFields === 'OBJECTID DESC') fs = fs.slice().sort((a, b) => b.OBJECTID - a.OBJECTID).slice(0, 1);
  return j({ features: fs.map((attributes) => ({ attributes })) });
};
let r = await runPoll(env, fakeFetch);
ok(r.notes.length === 0 && sent.length === 0, 'first run only sets cursors (no flood of old items)');
r = await runPoll(env, fakeFetch);
ok(env.PUSH.m.has('state:lifelines') && JSON.parse(env.PUSH.m.get('state:lifelines')).row, 'lifeline baseline row stored');
rows.reports.push({ OBJECTID: 11, type: 'tree_down', comments: 'Rt 220 at Eagle Rock' });
rows.lifelines.push({ OBJECTID: 6, energy: 'Significant Impact' });
rows.alerts.push({ OBJECTID: 4, title: 'BOCO ALERT: FLASH FLOOD - Buchanan', message: 'Avoid low-water crossings.' }, { OBJECTID: 5, alert_type: 'TEST', title: 'TEST' });
r = await runPoll(env, fakeFetch);
ok(r.notes.length === 3, 'three new notes (test alert skipped): ' + r.notes.map((n) => n.title).join(' | '));
ok(r.notes.some((n) => n.title === 'Responder report: Tree down' && n.body === 'Rt 220 at Eagle Rock'), 'report title uses the type name');
ok(r.notes.some((n) => n.title === 'Lifeline: Energy' && /Now Destabilized \(was Stabilized\)/.test(n.body)), 'lifeline change in SIGNAL words');
ok(r.notes.some((n) => n.title === 'BOCO Alert: FLASH FLOOD - Buchanan'), 'BOCO alert title');
ok(sent.filter((x) => x.t === tok).length === 3, 'subscriber to all topics got 3');
ok(sent.filter((x) => x.t === tok2).length === 1, 'alerts-only device was tried once');
ok(!env.PUSH.m.has('dev:' + JSON.stringify(0)) && !(await env.PUSH.get('dev:' + await sha(tok2))), 'dead token removed after Apple said Unregistered');
ok(sent.every((x) => /^bearer /.test(x.auth) && x.body.aps.alert.title), 'pushes carry auth and alert');
ok(((await call('/inbox'))[1].items || []).length === 3, 'inbox keeps the pushes');
r = await runPoll(env, fakeFetch);
ok(r.notes.length === 0, 'nothing new, nothing sent');
ok(lifelineNotes(null, { energy: 'x' }).length === 0, 'no lifeline push without a baseline');
ok(alertNote({ alert_type: 'EXERCISE', title: 'x' }) === null, 'exercise alerts not pushed');
ok(reportNote({ type: 'other', type_other: 'Sinkhole', OBJECTID: 1 }).title === 'Responder report: Sinkhole', 'Other uses the typed-in name');
resetJwt();
console.log(fails ? fails + ' FAILED' : 'ALL PUSH TESTS PASSED'); process.exit(fails ? 1 : 0);

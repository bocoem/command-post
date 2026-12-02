// Turning on a separate SIGNING_KEY must not sign anyone out.  node gate/test-signing.mjs
import W from './worker.js';
import { fakeArc, ctx, ok } from './fake-arc.mjs';
fakeArc([{ OBJECTID: 1, uid: 'adminuid0001', kind: 'Person', email: 'dmurray@botetourtva.gov', full_name: 'Daniel', agency: 'Emergency Management', cb_level: 'Admin', mci_level: 'Admin', active: 'Yes' }]);
const env = { ARC_CLIENT_ID: 'x', ARC_CLIENT_SECRET: 'secret-secret-secret-123', QUIET: '1' };
const env2 = { ...env, SIGNING_KEY: 'separate-signing-key-0123456789' };
const env3 = { ...env2, LEGACY_SIGNING: 'off' };
const call = async (path, tok, e) => { const r = await W.fetch(new Request('https://g' + path, { headers: { Authorization: 'Bearer ' + tok, 'CF-Connecting-IP': '1.2.3.4' } }), e, ctx); return r.status; };
const enc = new TextEncoder(), b64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function tok(raw) { const k = await crypto.subtle.importKey('raw', enc.encode(raw), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); const body = b64u(enc.encode(JSON.stringify({ a: 'admin', u: 'adminuid0001', e: 'dmurray@botetourtva.gov', exp: Date.now() + 1e6 }))); return body + '.' + b64u(await crypto.subtle.sign('HMAC', k, enc.encode('tok.' + body))); }
const oldTok = await tok('beacon-gate.' + env.ARC_CLIENT_SECRET), newTok = await tok(env2.SIGNING_KEY), bad = await tok('someone-elses-key-0123456789');
ok(await call('/admin/users', oldTok, env) === 200, 'Today: old-key session works');
ok(await call('/admin/users', oldTok, env2) === 200, 'SIGNING_KEY on: old sessions still work (nobody signed out)');
ok(await call('/admin/users', newTok, env2) === 200, 'SIGNING_KEY on: new-key sessions work');
ok(await call('/admin/users', bad, env2) === 401, 'A session signed with any other key is refused');
ok(await call('/admin/users', oldTok, env3) === 401, 'LEGACY_SIGNING=off: old sessions refused');
ok(await call('/admin/users', newTok, env3) === 200, 'LEGACY_SIGNING=off: new sessions still work');
ok(await call('/admin/users', newTok, env) === 401, 'Without SIGNING_KEY a new-key session is refused');

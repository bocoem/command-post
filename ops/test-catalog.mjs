// node ops/test-catalog.mjs — checks the BEACON tool catalog (ops/catalog.js) and the directory rebuild.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const cat = require('./catalog.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const errs = cat.lint(); errs.forEach(e => console.log('  ' + e)); ok(!errs.length, 'catalog lint (' + cat.TOOLS.length + ' tools)');
// a minimal page with the same skeleton as the live directory
const page = '<style>x</style><div class="rz-sec"><div class="rz-tiles"><a class="rz-tile" href="#rz-r-em"><i>1 tools →</i></a></div></div>\n' +
  '<div class="rz-sec"><div class="rz-role" id="rz-r-em"><div class="rz-rh"><div><h3>old</h3></div></div><div class="rz-row">old row</div></div><div class="rz-role" id="rz-r-shel"><div class="rz-row">unclosed</div>' +
  '</div></div>\n<div class="rz-sec" id="rz-catalog"><div class="rz-sh"><h2>All tools</h2><span>x</span></div><span id="cpS-catalog"></span><details class="rz-det"><summary>old</summary></details><span id="cpE-catalog"></span></div>\n' +
  '<div class="rz-sec" id="rz-phone"><div class="rz-sh"><h2>Phone</h2></div><span id="cpS-offline"></span>old<span id="cpE-offline"></span></div>\n' +
  '<div class="rz-sec" id="rz-access"><div class="rz-gtab"><div><b>old group</b></div></div></div><div class="rz-foot">foot</div>';
const out = cat.render(page);
ok(cat.balanced(out), 'rebuilt page has balanced divs');
ok(!/old row|unclosed|old group|<summary>old/.test(out), 'old generated parts replaced');
ok(out.includes('<style>x</style>') && out.includes('rz-foot') && out.includes('id="rz-phone"'), 'hand-made parts kept');
cat.ROLES.forEach(R => ok(out.includes('id="rz-r-' + R.r + '"') && out.includes('#rz-r-' + R.r + '"'), 'role section + tile: ' + R.r));
ok((out.match(/class="rz-card"/g) || []).length === cat.TOOLS.length, 'every tool has a catalog card');
ok(cat.render(out) === out, 'rebuilding twice changes nothing');
// audit logic
const t = cat.TOOLS.find(x => x.k === 'ovw');
const info = {}; cat.TOOLS.forEach(x => (x.items || []).forEach(id => info[id] = { title: x.n, access: x.acc === 'open' ? 'public' : 'shared', groups: x.who.map(w => cat.GROUPS[w] && cat.GROUPS[w].t).filter(Boolean) }));
ok(cat.audit(info, []).filter(x => x[0] === '✗').length === 0, 'audit clean when sharing matches');
info[t.items[0]] = { title: t.n, access: 'public', groups: [] };
ok(cat.audit(info, []).some(x => x.includes('Countywide Operations Overview') && x.includes('public')), 'audit flags a group tool that is public');
ok(cat.audit(info, [{ id: 'f'.repeat(32), title: 'BEACON Something New', type: 'Dashboard', access: 'shared' }]).some(x => x.includes('BEACON Something New')), 'audit flags a BEACON item missing from the page');
{ // EM Operations' weekly link check reads ops/hub-tools.json, made from this catalog
  const { hubTools } = await import('./make-hub-tools.mjs'); const fs = await import('node:fs');
  ok(JSON.stringify(JSON.parse(fs.readFileSync(new URL('./hub-tools.json', import.meta.url))).tools) === JSON.stringify(hubTools()), 'ops/hub-tools.json is current (run node ops/make-hub-tools.mjs)'); }
console.log(fail ? fail + ' failed' : 'all passed'); process.exit(fail ? 1 : 0);

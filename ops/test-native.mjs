// Checks the ArcGIS-native builders against the real EM Ops schema.  node ops/test-native.mjs
import fs from 'node:fs';
import vm from 'node:vm';
let fails = 0;
const ok = (c, m) => { if (c) console.log('PASS ' + m); else { fails++; console.log('FAIL ' + m); } };
const ctx = { window: {}, console, Promise, setTimeout, JSON, Math, Date, Object, Array, String, Number, RegExp, Error };
ctx.window.CP = { ops: { act: {} }, arc: {}, ui: { icon: () => '' }, esc: (s) => String(s), store: { prefs: () => ({}), setPref() {} } };
vm.createContext(ctx);
const dir = new URL('.', import.meta.url).pathname;
vm.runInContext(fs.readFileSync(dir + '../data.js', 'utf8').replace(/^[\s\S]*?\(function \(CP\) \{/, '(function (CP) {'), ctx); // pick lists like CP.REQ_STATUS
vm.runInContext(fs.readFileSync(dir + 'schema.js', 'utf8'), ctx);
ctx.window.CP.ops.LISTS = ctx.window.CP.ops.LISTS || {};
vm.runInContext(fs.readFileSync(dir + 'native.js', 'utf8'), ctx);
const OPS = ctx.window.CP.ops, N = OPS.native;

ok(N && N.ORDER.length === 12, 'twelve modules');
for (const mk of N.ORDER) {
  const m = N.MODULES[mk];
  ok(m.layers.every((lk) => OPS.LAYERS[lk]), mk + ': every layer exists in the schema');
  const ids = {}; m.layers.forEach((lk, i) => { ids[OPS.LAYERS[lk].name] = i; });
  for (const lk of m.layers) {
    const names = new Set(OPS.LAYERS[lk].fields.map((f) => f[0]));
    const form = N.form(lk);
    const els = form.formElements.flatMap((e) => e.type === 'group' ? e.formElements : [e]);
    ok(els.length > 0 && els.every((e) => names.has(e.fieldName)), mk + '/' + lk + ': form fields all exist (' + els.length + ')');
    ok(els.every((e) => !/^(incident_key|practice)$/.test(e.fieldName)), mk + '/' + lk + ': no hidden keys in the form');
    const req = OPS.LAYERS[lk].fields.filter((f) => (f[4] || {}).req && !(f[4] || {}).hide).map((f) => f[0]);
    ok(req.every((n) => els.some((e) => e.fieldName === n && e.requiredExpression === 'expr/true')), mk + '/' + lk + ': required fields required');
    const doms = N.domains(lk);
    ok(doms.every((d) => names.has(d.name) && d.domain.codedValues.length && d.domain.codedValues.every((c) => c.code !== '')), mk + '/' + lk + ': drop-downs valid (' + doms.length + ')');
    ok(els.filter((e) => e.inputType.type === 'combo-box').every((e) => doms.some((d) => d.name === e.fieldName)), mk + '/' + lk + ': every drop-down field has a domain');
  }
  const wm = N.webmap(mk, 'https://x/FeatureServer', 'VIEWID', ids);
  ok(wm.operationalLayers.length + wm.tables.length === m.layers.length, mk + ': map has every layer');
  ok(wm.baseMap.title === 'Dark Gray Canvas', mk + ': dark basemap');
  const brand = { header: { type: 'header', title: 'OLD', backgroundImageURL: 'topo', logoImageURL: 'seal' }, theme: { id: 'user', type: 'resource' }, themeFile: { a: 1 }, version: '5.2.0' };
  const d = N.dashboard(mk, 'VIEWID', ids, 'MAPID', brand);
  const arcIds = new Set(d.arcadeDataSourceItems.map((a) => a.itemId));
  ok(d.desktopView.widgets.every((w) => !w.datasets || w.datasets.every((ds) => arcIds.has(ds.dataSource.itemId))), mk + ': every widget reads a defined source');
  const layoutIds = []; (function walk(e) { if (e.type === 'itemLayoutElement') layoutIds.push(e.id); (e.elements || []).forEach(walk); })(d.desktopView.layout.rootElement);
  ok(d.desktopView.widgets.every((w) => layoutIds.includes(w.id)) && layoutIds.length === d.desktopView.widgets.length, mk + ': every widget is placed');
  ok(d.desktopView.header.backgroundImageURL === 'topo' && d.desktopView.header.logoImageURL === 'seal' && d.desktopView.header.title === m.title.toUpperCase() && /BEACON/.test(d.desktopView.header.subtitle), mk + ': branded header copied (topo art, seal), own title');
  ok(d.theme.id === 'user' && d.version === '5.2.0', mk + ': BEACON theme and version copied');
  const plain = N.dashboard(mk, 'VIEWID', ids, 'MAPID', {});
  ok(plain.desktopView.header.backgroundImageURL && plain.desktopView.header.logoImageURL && plain.theme.type === 'builtIn', mk + ': falls back to the topo header and seal if the reference is unreadable');
  ok(brand.header.title === 'OLD', mk + ': reference header not modified');
  ok(d.arcadeDataSourceItems.every((a) => /FeatureSetByPortalItem\(p, 'VIEWID', \d+, \['\*'\], false\)/.test(a.script)), mk + ': Arcade reads the staff view');
  for (const L of m.lists) {
    const names = new Set(OPS.LAYERS[L[0]].fields.map((f) => f[0]).concat(['CreationDate', 'OBJECTID']));
    const sortF = L[3].split(' ')[0];
    ok(names.has(sortF), mk + ': list "' + L[1] + '" sorts by a real field (' + sortF + ')');
    const used = (L[2].match(/\b[a-z_]+\b(?=\s*(=|<>|<|>|IS|IN|NOT))/g) || []);
    ok(used.every((f) => names.has(f)), mk + ': list "' + L[1] + '" filters on real fields');
  }
  for (const c of (m.counts || []).concat((m.sums || []).map((s) => [s[0], s[1], s[3]]))) {
    const names = new Set(OPS.LAYERS[c[0]].fields.map((f) => f[0]).concat(['CreationDate']));
    const used = (c[2].match(/\b[a-z_]+\b(?=\s*(=|<>|<|>|IS|IN|NOT))/g) || []);
    ok(used.every((f) => names.has(f)), mk + ': count "' + c[1] + '" filters on real fields');
  }
  ok(!/Delete/.test('Query,Create,Update,Editing' + (m.sync ? ',Sync' : '')), mk + ': staff view has no Delete');
}
const rel = N.form('releases').formElements.flatMap((e) => e.type === 'group' ? e.formElements : [e]);
ok(['verified_by_1', 'verified_by_2'].every((n) => rel.find((e) => e.fieldName === n).requiredExpression === 'expr/true'), 'child release needs two staff names');
const reun = N.MODULES.reunify.lists[0];
ok(reun[3] === 'last_name ASC', 'reunification cases listed by last name');
ok(N.MODULES.reunify.sync === false && N.MODULES.afn.sync === false, 'personal-information modules are not copied to devices offline');
// countywide overview
{
  const mods = N.ORDER.map((mk) => { const ids = {}; N.MODULES[mk].layers.forEach((lk, i) => { ids[OPS.LAYERS[lk].name] = i; }); return { mk, viewId: 'V_' + mk, ids, url: 'https://x/' + mk + '/FeatureServer' }; });
  const d = N.overviewDash(mods, {}, 'MAPID'), w = d.desktopView.widgets, all = d.arcadeDataSourceItems.map((a) => a.script).join('\n');
  ok(w.filter((x) => x.type === 'indicatorWidget').length === N.OVERVIEW_KPIS.length, 'overview: six headline numbers, not a wall of them');
  ok(w.some((x) => x.type === 'mapWidget') && w.filter((x) => x.type === 'listWidget').length === 2, 'overview: map + needs-attention + latest-activity');
  const arcIds = new Set(d.arcadeDataSourceItems.map((a) => a.itemId));
  ok(w.every((x) => !x.datasets || x.datasets.every((ds) => arcIds.has(ds.dataSource.itemId))), 'overview: every widget reads a defined source');
  const lay = []; (function walk(e) { if (e.type === 'itemLayoutElement') lay.push(e.id); (e.elements || []).forEach(walk); })(d.desktopView.layout.rootElement);
  ok(w.every((x) => lay.includes(x.id)), 'overview: every widget placed');
  ok(!/\$f/.test(all), 'overview: no $f left in Arcade');
  const fieldsOk = (lk, expr) => [...expr.matchAll(/\$f\.(\w+)/g)].every((m) => OPS.LAYERS[lk].fields.some((f) => f[0] === m[1]));
  ok(N.OVERVIEW_ALERTS.every((r) => fieldsOk(r[1], r[4]) && fieldsOk(r[1], r[5])), 'overview: needs-attention fields exist');
  ok(N.OVERVIEW_ACTIVITY.every((r) => fieldsOk(r[1], r[3])), 'overview: activity fields exist');
  ok(!/first_name|last_name|caller_name|caller_phone|rp_name/.test(JSON.stringify(N.OVERVIEW_ALERTS) + JSON.stringify(N.OVERVIEW_ACTIVITY)), 'overview: no names or phone numbers of the public');
  const m = N.overviewMap(mods);
  ok(m.operationalLayers.length === N.OVERVIEW_MAP.length && m.operationalLayers.every((l) => /^https:\/\/x\//.test(l.url)), 'overview map: layers from staff views');
  ok(!N.OVERVIEW_MAP.some((p) => /reunify|afn|calls/.test(p[1])), 'overview map: no personal-information layers');
}
console.log(fails ? fails + ' FAILED' : 'ALL NATIVE TESTS PASSED');
process.exit(fails ? 1 : 0);

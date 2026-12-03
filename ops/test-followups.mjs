// node ops/test-followups.mjs — rules behind Storm Follow-ups (fu.data.js)
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const D = require('../fu.data.js');
let n = 0, bad = 0;
function ok(c, m) { n++; if (!c) { bad++; console.log('FAIL', m); } }
const H = 3600000, t0 = Date.UTC(2026, 11, 3, 15, 0);

// status defaults
ok(D.boStatus({ bo_followup: 'yes' }) === 'Requested', 'requested from form');
ok(D.boStatus({ bo_followup: 'no' }) === '', 'no request');
ok(D.boStatus({ bo_followup: 'yes', fu_status: 'Completed' }) === 'Completed', 'staff status wins');
ok(D.hcStatus({}) === 'New' && D.hcOpen({}), 'house check new + open');
ok(!D.hcOpen({ hc_status: 'Handled' }), 'handled closed');

// suggested recheck times
ok(D.hcSuggestedDue({ CreationDate: t0, type: 'Medical Needs-Good for 12 Hours' }) === t0 + 12 * H, '12 h');
ok(D.hcSuggestedDue({ CreationDate: t0, type: 'Medical Needs-Good For 24 Hours' }) === t0 + 24 * H, '24 h');
ok(D.hcSuggestedDue({ CreationDate: t0, type: 'Needs Evacuation' }) === t0, 'evac now');
ok(D.hcSuggestedDue({ CreationDate: t0, type: 'No Needs' }) === null, 'no needs');
ok(D.hcSuggestedDue({ CreationDate: t0, type: 'No Needs', hc_recheck_needed: 'yes' }) === t0 + 24 * H, 'responder asked');
ok(D.hcDue({ CreationDate: t0, type: 'No Needs', hc_status: 'Handled' }) === null, 'no due when handled');

// log
let log = '';
for (let i = 0; i < 400; i++) log = D.appendLog(log, D.logLine('Daniel Murray', t0, 'Note: line ' + i));
ok(log.length <= D.LOG_MAX, 'log capped');
ok(/line 399$/.test(log), 'newest kept');
ok(D.logLine('X', t0, 'a  b\nc').endsWith('] a b c'), 'log line one line');

// actions
const a = { GlobalID: '{A}', bo_followup: 'yes' };
let u = D.boAction(a, 'assign', { to: 'Building Official', note: 'Mike' }, 'DM', t0);
ok(u.fu_status === 'Assigned' && u.fu_assigned === 'Building Official' && u.fu_assigned_date === t0, 'assign');
ok(/Assigned to Building Official: Mike/.test(u.fu_log), 'assign log');
Object.assign(a, u);
u = D.boAction(a, 'complete', {}, 'DM', t0 + H); ok(u.fu_status === 'Completed' && u.fu_done_date === t0 + H, 'complete');
ok(D.logLines(u.fu_log).length === 2, 'two log lines');
Object.assign(a, u);
u = D.boAction(a, 'reopen', {}, 'DM', t0 + 2 * H); ok(u.fu_status === 'Assigned' && u.fu_done_date === null, 'reopen keeps assignee');
let threw = false; try { D.boAction(a, 'assign', { to: ' ' }, 'DM', t0); } catch (e) { threw = true; } ok(threw, 'assign needs a name');
threw = false; try { D.boAction(a, 'note', {}, 'DM', t0); } catch (e) { threw = true; } ok(threw, 'note needs text');
u = D.boAction({ GlobalID: 'B' }, 'request', {}, 'DM', t0); ok(u.fu_status === 'Requested', 'staff request');

const h = { GlobalID: 'H', CreationDate: t0, type: 'Medical Needs-Good for 12 Hours' };
u = D.hcAction(h, 'recheck', {}, 'DM', t0); ok(u.hc_status === 'Needs recheck' && u.hc_recheck_due === t0 + 12 * H, 'recheck default due');
u = D.hcAction(h, 'assign', { to: 'Engine 1' }, 'DM', t0); ok(u.hc_status === 'Needs recheck' && u.hc_assigned === 'Engine 1', 'assign new -> needs recheck');
u = D.hcAction(h, 'refer', { to: 'Social Services' }, 'DM', t0); ok(u.hc_status === 'Referred' && u.hc_referred_to === 'Social Services', 'refer');
u = D.hcAction(h, 'handled', { note: 'Family picked up' }, 'DM', t0); ok(u.hc_status === 'Handled' && u.hc_recheck_due === null && u.hc_notes === 'Family picked up', 'handled');

// houses + rechecks
const p = [37.5, -79.8];
const rows = [
  { a: { GlobalID: '{one}', CreationDate: t0, type: 'Medical Needs-Good for 12 Hours' }, ll: p },
  { a: { GlobalID: '{other}', CreationDate: t0 + 5, type: 'No Needs' }, ll: [37.51, -79.8] },
  { a: { GlobalID: '{two}', CreationDate: t0 + 13 * H, type: 'No Needs', hc_recheck: 'yes' }, ll: [37.50015, -79.80015] },
  { a: { GlobalID: '{nogeo}', CreationDate: t0 }, ll: null }
];
const hs = D.houses(rows);
ok(hs.length === 3, 'three houses (' + hs.length + ')');
const h1 = hs.filter(x => x.rows.length === 2)[0];
ok(h1 && h1.latest.a.GlobalID === '{two}', 'latest is newest');
const ups = D.recheckUpdates(h1, 'DM', t0 + 14 * H);
ok(ups.length === 2, 'two updates');
ok(ups[0].GlobalID === '{one}' && ups[0].hc_status === 'Rechecked' && /Rechecked: newer house check/.test(ups[0].hc_log), 'earlier rechecked');
ok(ups[1].GlobalID === '{two}' && ups[1].hc_parent === 'ONE', 'parent link');
h1.rows[0].a.hc_status = 'Rechecked'; h1.rows[1].a.hc_parent = 'ONE';
ok(D.recheckUpdates(h1, 'DM', t0).length === 0, 'idempotent');
h1.rows[0].a.hc_status = 'Handled';
ok(D.recheckUpdates(h1, 'DM', t0).length === 0, 'handled earlier left alone');

// field specs
ok(D.fields.bo.every(f => f.name.startsWith('fu_')) && D.fields.hc.every(f => f.name.startsWith('hc_')), 'field prefixes');
ok(D.fields.bo[0].domain.codedValues.length === 4 && D.fields.hc[0].domain.codedValues.length === 6, 'domains');

// ArcGIS app builders
const X = require('./followups-app.js');
const vw = { id: 'v'.repeat(32), url: 'https://x/FeatureServer' };
const mb = X.mapBo(vw), mh = X.mapHc(vw);
ok(mb.operationalLayers.length === 2 && mb.operationalLayers.every(l => l.formInfo && l.popupInfo && l.layerDefinition.definitionExpression), 'bo map layers');
ok(mh.operationalLayers[1].layerDefinition.definitionExpression === X.WHERE.hcOpen, 'hc open filter');
const fb = X.formBo(), names = []; (function w(els) { els.forEach(e => e.formElements ? w(e.formElements) : names.push(e)); })(fb.formElements);
ok(names.every(e => !e.valueExpression || fb.expressionInfos.some(x => x.name === e.valueExpression)), 'form calc expressions exist');
ok(names.filter(e => e.editableExpression).every(e => fb.expressionInfos.some(x => x.name === e.editableExpression)), 'form ro expressions exist');
ok(names.some(e => e.fieldName === 'fu_log' && e.valueExpression), 'log calculated');
ok(names.filter(e => e.requiredExpression || e.visibilityExpression).every(e => [e.requiredExpression, e.visibilityExpression].filter(Boolean).every(n => fb.expressionInfos.some(x => x.name === n))), 'bo rule expressions exist');
const fh = X.formHc(), hn = []; (function w(els) { els.forEach(e => e.formElements ? w(e.formElements) : hn.push(e)); })(fh.formElements);
ok(hn.filter(e => e.requiredExpression || e.visibilityExpression || e.valueExpression).every(e => [e.requiredExpression, e.visibilityExpression, e.valueExpression].filter(Boolean).every(n => fh.expressionInfos.some(x => x.name === n))), 'hc rule expressions exist');
ok(D.fields.bo.find(f => f.name === 'fu_assigned').domain.codedValues.length === D.BO_WHO.length && D.fields.hc.find(f => f.name === 'hc_referred_to').domain, 'pick lists');
const app = X.app({ bo: 'b'.repeat(32), hc: 'c'.repeat(32) });
const used = new Set(); Object.values(app.layouts).forEach(l => Object.values(l.content).forEach(c => used.add(c.widgetId)));
ok(Object.keys(app.widgets).every(id => used.has(id)), 'every widget placed');
ok([...used].every(id => app.widgets[id]), 'every placed widget exists');
Object.values(app.widgets).forEach(w => Object.values(w.layouts || {}).forEach(v => ok(app.layouts[v.LARGE], 'list layout ' + v.LARGE)));
Object.values(app.pages).forEach(p => ['LARGE', 'MEDIUM', 'SMALL'].forEach(z => ok(app.layouts[p.layout[z]], 'page layout ' + p.id + ' ' + z)));
Object.values(app.pages).forEach(p => ok(Object.values(app.layouts[p.layout.SMALL].content).some(c => /5$/.test(c.widgetId)), 'phone layout has the update panel ' + p.id));
const dsids = JSON.stringify(app.widgets).match(/dataSource_[12]-fu_[a-z_]+/g);
ok(dsids.every(d => [X.LAYER.boOpen, X.LAYER.boDone, X.LAYER.hcOpen, X.LAYER.hcDone].some(l => d.endsWith(l))), 'data source ids match map layers');
ok(Object.values(app.widgets).filter(w => /edit/.test(w.uri)).every(w => w.config.layersConfig.every(l => !l.addRecords && !l.deleteRecords && l.layerHonorMode === 'WEBMAP')), 'edit: update only, map form');
ok(/STORM/.test(app.widgets.widget_2.config.text), 'title');

console.log(bad ? bad + ' of ' + n + ' failed' : 'all ' + n + ' passed');
process.exit(bad ? 1 : 0);

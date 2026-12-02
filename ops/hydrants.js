/* EM OPS — Hydrants: one-time setup and health check (Setup → Hydrants). Dec 2, 2026.
   Builds the ArcGIS side of the hydrant module of Fire Preplans, with the signed-in publisher's account. Safe to rerun:
   it creates what is missing, adds fields that are new in the schema, and never removes or overwrites data.
   - BOCO_Hydrants (owner only): Hydrant_Reports, one point per report, photos as attachments
   - BOCO_Hydrants_Intake  public, add-only (crews: hydrant mode of the Preplan Builder / Preplans app, no sign-in)
   - BOCO_Hydrants_Review  BOCO Role – Preplans (Review): the same approvers as preplans (Preplan Review → Hydrants)
   - BOCO_Hydrants_Status  public, read-only: approved reports + out-of-service reports not yet confirmed
   - web map "BEACON Hydrants (field map)": county hydrants with BEACON's checked status on top (public)
   The county Hydrants layer (county GIS) is only read. The schema is hy.data.js. */
(function (CP) {
  'use strict';
  var OPS = CP.ops, A = CP.arc, U = CP.ui, E = CP.esc, I = U.icon;
  var HY = OPS.hydrants = { lines: [], busy: false, settle: 2500 };
  var S = window.HY_SCHEMA, N = S.names, FOLDER = 'BEACON Preplans', TAGS = 'Emergency Management,Fire,Hydrants,Preplans,BEACON';
  var EXT = { xmin: -80.2, ymin: 37.3, xmax: -79.4, ymax: 37.85, spatialReference: { wkid: 4326 } };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  function P(path) { return A.portal + '/sharing/rest' + path; }
  function admin(url) { return url.replace('/rest/services/', '/rest/admin/services/'); }
  function me() { return A.user.username; }
  function item(id) { return A.req(P('/content/items/' + id), {}); }
  function capsSame(a, b) { var n = function (x) { return String(x || '').split(',').map(function (y) { return y.trim(); }).filter(Boolean).sort().join(','); }; return n(a) === n(b); }
  async function anon(url, params) {
    var j = await fetch(url + '?' + new URLSearchParams(Object.assign({ f: 'json', _: Date.now() }, params || {})), { cache: 'no-store', credentials: 'omit' }).then(function (r) { return r.json(); });
    if (j && j.error) { var e = new Error(j.error.message || 'refused'); e.code = j.error.code; throw e; } return j;
  }

  // ---------- the layer, from the schema ----------
  var TYPES = { S: 'esriFieldTypeString', I: 'esriFieldTypeInteger', D: 'esriFieldTypeDouble', T: 'esriFieldTypeDate' };
  function fieldDef(f) {
    var d = { name: f[0], type: TYPES[f[1]], alias: f[2], nullable: true, editable: true };
    if (f[1] === 'S') d.length = f[3] || 255;
    if (f[4]) d.domain = { type: 'codedValue', name: 'HY_' + f[4], codedValues: S.domains[f[4]].map(function (c) { return { name: c, code: c }; }) };
    if (f[0] === 'status') d.defaultValue = 'Submitted';
    return d;
  }
  HY.fields = function () {
    return [{ name: 'OBJECTID', type: 'esriFieldTypeOID', alias: 'OBJECTID', nullable: false, editable: false },
      { name: 'GlobalID', type: 'esriFieldTypeGlobalID', alias: 'GlobalID', length: 38, nullable: false, editable: false },
      { name: 'CreationDate', type: 'esriFieldTypeDate', alias: 'Sent', nullable: true, editable: false },
      { name: 'Creator', type: 'esriFieldTypeString', alias: 'Sent by', length: 128, nullable: true, editable: false },
      { name: 'EditDate', type: 'esriFieldTypeDate', alias: 'Edited', nullable: true, editable: false },
      { name: 'Editor', type: 'esriFieldTypeString', alias: 'Edited by', length: 128, nullable: true, editable: false }].concat(S.fields.map(fieldDef));
  };
  var COLORS = { 'In service (checked)': [47, 191, 113], 'Limited use': [255, 159, 28], 'Out of service': [200, 16, 46], 'OOS reported, not yet confirmed': [255, 92, 120], 'Draft / dry hydrant / tank': [63, 169, 255] };
  HY.ARCADE = "var s = $feature.status; var i = $feature.in_service; var k = $feature.hyd_kind;\n" +
    "if (i == 'Out of service' && s != 'Approved') { return 'OOS reported, not yet confirmed' }\n" +
    "if (i == 'Out of service') { return 'Out of service' }\n" +
    "if (i == 'Limited use') { return 'Limited use' }\n" +
    "if (k == 'Dry hydrant' || k == 'Draft site' || k == 'Cistern / tank') { return 'Draft / dry hydrant / tank' }\n" +
    "return 'In service (checked)'";
  function sym(rgb, size, style) { return { type: 'esriSMS', style: style || 'esriSMSCircle', color: rgb.concat([255]), size: size || 11, outline: { type: 'esriSLS', style: 'esriSLSSolid', color: [255, 255, 255, 255], width: 1.5 } }; }
  HY.renderer = function () {
    return { type: 'uniqueValue', valueExpression: HY.ARCADE, valueExpressionTitle: 'Hydrant status (BEACON)', field1: null,
      defaultSymbol: sym([150, 150, 150]), defaultLabel: 'Other',
      uniqueValueInfos: Object.keys(COLORS).map(function (k) { return { value: k, label: k, symbol: sym(COLORS[k], /Out of|OOS/.test(k) ? 15 : 12, /Out of|OOS/.test(k) ? 'esriSMSX' : k.indexOf('Draft') === 0 ? 'esriSMSSquare' : 'esriSMSCircle') }; }) };
  };
  HY.layerDef = function () {
    return { id: 0, name: 'Hydrant_Reports', type: 'Feature Layer', description: 'Hydrant inspections, flow tests, problems, new hydrants and corrections', displayField: 'county_name',
      objectIdField: 'OBJECTID', globalIdField: 'GlobalID', hasAttachments: true, geometryType: 'esriGeometryPoint', capabilities: 'Create,Delete,Query,Update,Editing',
      editFieldsInfo: { creationDateField: 'CreationDate', creatorField: 'Creator', editDateField: 'EditDate', editorField: 'Editor' },
      fields: HY.fields(), types: [], templates: [{ name: 'Hydrant report', description: '', drawingTool: 'esriFeatureEditToolPoint', prototype: { attributes: { status: 'Submitted' } } }],
      indexes: [{ name: 'IX_GlobalID', fields: 'GlobalID', isAscending: true, isUnique: true, description: '' }, { name: 'IX_hyd_key', fields: 'hyd_key', isAscending: true, isUnique: false, description: '' }],
      supportsRollbackOnFailureParameter: true, allowGeometryUpdates: true, extent: EXT, hasZ: false, hasM: false, maxRecordCount: 2000,
      drawingInfo: { renderer: { type: 'simple', symbol: sym([47, 191, 113]) }, transparency: 0, labelingInfo: null } };
  };

  // ---------- small ArcGIS helpers ----------
  async function find(title, type) {
    var r = await A.req(P('/search'), { q: 'title:"' + title + '" AND type:"' + type + '" AND orgid:' + A.user.orgId, num: 20 });
    var hits = (r.results || []).filter(function (x) { return x.title === title && x.type === type; });
    return hits.find(function (x) { return x.owner === me(); }) || hits[0] || null;
  }
  async function findService(name) {
    try { var j = await A.req(S.base + encodeURIComponent(name) + '/FeatureServer', { _: Date.now() }); if (j && j.serviceItemId) return await item(j.serviceItemId); } catch (e) {}
    return find(name, 'Feature Service');
  }
  async function folder() {
    var r = await A.req(P('/content/users/' + me()), {}), f = (r.folders || []).find(function (x) { return x.title === FOLDER; }); if (f) return f.id;
    var c = await A.req(P('/content/users/' + me() + '/createFolder'), { title: FOLDER }, true); return (c.folder || {}).id || '';
  }
  async function base() { var f = await folder(); return P('/content/users/' + me() + (f ? '/' + f : '')); }
  async function share(it, how) {
    var r = await A.req(P('/content/users/' + it.owner + '/items/' + it.id + '/share'), { everyone: !!how.everyone, org: !!(how.org || how.everyone), groups: (how.groups || []).join(',') }, true);
    var miss = r.notSharedWith || [];
    if (miss.length) { var g = await A.req(P('/content/items/' + it.id + '/groups'), {}).catch(function () { return {}; }), have = (g.admin || []).concat(g.member || [], g.other || []).map(function (x) { return x.id; }); miss = miss.filter(function (id) { return have.indexOf(id) < 0; }); if (miss.length) throw new Error('could not share with ' + miss.length + ' group(s)'); }
  }
  function protect(it) { return it.protected ? Promise.resolve() : A.req(P('/content/users/' + it.owner + '/items/' + it.id + '/protect'), {}, true).catch(function () {}); }
  async function layer0(url) { var j = await A.req(url, { _: Date.now() }); return { has: (j.layers || []).some(function (l) { return l.id === 0; }), caps: j.capabilities || '' }; }

  // ---------- 1. the service ----------
  async function service(st) {
    var it = await findService(N.service), made = false;
    if (!it) {
      var r = await A.req((await base()) + '/createService', { createParameters: { name: N.service, serviceDescription: 'BEACON hydrant reports. Read and edit through the views.', hasStaticData: false, maxRecordCount: 2000, supportedQueryFormats: 'JSON', capabilities: 'Create,Delete,Query,Update,Editing', description: 'BEACON hydrant reports. Read and edit through the views.', copyrightText: 'Botetourt County Fire & EMS', spatialReference: { wkid: 4326 }, initialExtent: EXT, allowGeometryUpdates: true, units: 'esriDecimalDegrees', xssPreventionInfo: { xssPreventionEnabled: true, xssPreventionRule: 'InputOnly', xssInputRule: 'rejectInvalid' }, editorTrackingInfo: { enableEditorTracking: true, enableOwnershipAccessControl: false, allowOthersToQuery: true, allowOthersToUpdate: true, allowOthersToDelete: false, allowAnonymousToQuery: true, allowAnonymousToUpdate: false, allowAnonymousToDelete: false } }, outputType: 'featureService', tags: TAGS, snippet: 'BEACON hydrants: inspections, flow tests, problems, new hydrants and corrections, approved by the preplan approvers. Use the views.' }, true);
      if (!r.success) throw new Error('ArcGIS could not create ' + N.service);
      it = await item(r.itemId || r.serviceItemId); made = true;
    }
    var url = it.url.replace(/\/$/, ''), out = [];
    if (!(await layer0(url)).has) { var a = await A.req(admin(url) + '/addToDefinition', { addToDefinition: { layers: [HY.layerDef()] } }, true); if (a.success === false) throw new Error('could not add Hydrant_Reports'); out.push('layer added'); await sleep(HY.settle); }
    else { // schema grew: add new fields, update pick lists. Nothing removed.
      var li = await A.req(url + '/0', { _: Date.now() }), cur = {}; (li.fields || []).forEach(function (f) { cur[f.name] = f; });
      var want = HY.fields().filter(function (f) { return f.editable; }), add = want.filter(function (f) { return !cur[f.name]; });
      if (add.length) { await A.req(admin(url) + '/0/addToDefinition', { addToDefinition: { fields: add } }, true); out.push('+' + add.map(function (f) { return f.name; }).join(', ')); }
      var codes = function (f) { return ((f.domain || {}).codedValues || []).map(function (c) { return c.code; }).join('|'); };
      var grow = want.filter(function (f) { return f.domain && cur[f.name] && codes(cur[f.name]) !== codes(f); }).map(function (f) { return { name: f.name, domain: f.domain }; });
      if (grow.length) { await A.req(admin(url) + '/0/updateDefinition', { updateDefinition: { fields: grow } }, true); out.push('pick lists updated'); }
    }
    st.main = it; st.url = url;
    return (made ? 'created' : 'found') + (out.length ? ', ' + out.join('; ') : ', up to date');
  }

  // ---------- 2. views ----------
  var VIEWS = [
    { name: N.intake, caps: 'Create', hide: S.intakeHide, where: '', desc: 'BEACON hydrants: public, add-only. Crews send hydrant reports here with no sign-in (Preplan Builder / Preplans app).' },
    { name: N.review, caps: 'Create,Query,Update,Editing', hide: [], where: '', desc: 'BEACON hydrants: every report, for the preplan approvers (BOCO Role – Preplans (Review)). Preplan Review → Hydrants writes decisions here.' },
    { name: N.status, caps: 'Query', hide: S.statusHide, where: S.statusWhere, desc: 'BEACON hydrants: approved reports plus out-of-service reports not yet confirmed. Public, read-only. The newest approved report of a hydrant is its current state.' }
  ];
  async function view(st, v) {
    var it = await findService(v.name), made = false;
    if (!it) {
      var r = await A.req((await base()) + '/createService', { createParameters: { name: v.name, isView: true, sourceSchemaChangesAllowed: true, isUpdatableView: true, capabilities: v.caps, spatialReference: { wkid: 4326 } }, outputType: 'featureService', isView: true, tags: TAGS + ',View', snippet: v.desc }, true);
      if (!r.success) throw new Error('ArcGIS could not create the view');
      it = await item(r.itemId); made = true;
      await A.req(P('/content/users/' + me() + '/items/' + it.id + '/update'), { description: v.desc + '<br>View of ' + N.service + '. Made by EM Ops Setup → Hydrants; do not rename its layer.' }, true).catch(function () {});
      await A.req(P('/content/users/' + me() + '/addRelationship'), { originItemId: st.main.id, destinationItemId: it.id, relationshipType: 'Service2Service' }, true).catch(function () {});
    }
    var url = it.url.replace(/\/$/, ''), info = await layer0(url);
    if (!info.has) {
      var src = HY.layerDef(), flds = v.hide.length ? src.fields.filter(function (f) { return v.hide.indexOf(f.name) < 0; }).map(function (f) { return { name: f.name, alias: f.alias, source: f.name }; }) : '*';
      var d = { id: 0, name: src.name, type: src.type, displayField: src.displayField, description: src.description, geometryType: src.geometryType, drawingInfo: src.drawingInfo, adminLayerInfo: { viewLayerDefinition: { sourceServiceName: N.service, sourceLayerId: 0, sourceLayerFields: flds } } };
      var a = await A.req(admin(url) + '/addToDefinition', { addToDefinition: { layers: [d] } }, true); if (a.success === false) throw new Error('could not add the layer to the view');
      await sleep(HY.settle); info = await layer0(url);
    }
    var li = await A.req(url + '/0', { _: Date.now() }), upd = {}, problems = [];
    if ((li.viewDefinitionQuery || '') !== v.where) upd.viewDefinitionQuery = v.where;
    var show = v.hide.filter(function (n) { return (li.fields || []).some(function (f) { return f.name === n; }); });
    if (show.length) upd.fields = show.map(function (n) { return { name: n, visible: false }; });
    if (Object.keys(upd).length) {
      await A.req(admin(url) + '/0/updateDefinition', { updateDefinition: upd }, true); await sleep(HY.settle);
      li = await A.req(url + '/0', { _: Date.now() });
      if ((li.viewDefinitionQuery || '') !== v.where) problems.push('filter not applied');
      var still = v.hide.filter(function (n) { return (li.fields || []).some(function (f) { return f.name === n; }); }); if (still.length) problems.push('still shows ' + still.join(', '));
    }
    if (!capsSame(info.caps, v.caps)) await A.req(admin(url) + '/updateDefinition', { updateDefinition: { capabilities: v.caps } }, true);
    if (v.name === N.intake) await A.req(admin(url) + '/updateDefinition', { updateDefinition: { editorTrackingInfo: { enableEditorTracking: true, enableOwnershipAccessControl: true, allowOthersToQuery: false, allowOthersToUpdate: false, allowOthersToDelete: false, allowAnonymousToQuery: false, allowAnonymousToUpdate: false, allowAnonymousToDelete: false } } }, true).catch(function () {});
    st.views[v.name] = { id: it.id, url: url, owner: it.owner, protected: it.protected };
    if (problems.length) throw new Error('made, but not locked down: ' + problems.join('; '));
    return made ? 'created' : 'checked';
  }

  // ---------- 3. sharing ----------
  async function sharing(st) {
    var V = st.views;
    await share(V[N.intake], { everyone: true }); await share(V[N.review], { groups: [S.groups.review] }); await share(V[N.status], { everyone: true });
    for (var k of Object.keys(V)) await protect(V[k]);
    await share(st.main, {}); await protect(st.main);
    return 'Intake public (add only) · Review: Preplans (Review) group · Status public (read only) · full service owner only';
  }

  // ---------- 4. field map ----------
  var MAP_TITLE = 'BEACON Hydrants (field map)';
  HY.mapJson = function (statusUrl) {
    var cf = S.countyFields.split(',');
    return { operationalLayers: [
      { id: 'county_hydrants', title: 'County hydrants (county GIS)', url: S.county, layerType: 'ArcGISFeatureLayer', visibility: true, opacity: 1,
        layerDefinition: { drawingInfo: { renderer: { type: 'simple', symbol: { type: 'esriSMS', style: 'esriSMSCircle', color: [255, 255, 255, 230], size: 8, outline: { type: 'esriSLS', style: 'esriSLSSolid', color: [200, 16, 46, 255], width: 2 } } } }, minScale: 150000 },
        popupInfo: { title: 'Hydrant {Location_Name}', fieldInfos: cf.map(function (f) { return { fieldName: f, label: f.replace(/_/g, ' '), visible: f !== 'OBJECTID' }; }), description: null, showAttachments: false } },
      { id: 'beacon_hydrants', title: 'Hydrant status (checked by Fire & EMS)', url: statusUrl + '/0', layerType: 'ArcGISFeatureLayer', visibility: true, opacity: 1,
        layerDefinition: { drawingInfo: { renderer: HY.renderer() }, orderBy: [{ valueExpression: "IIf($feature.in_service == 'Out of service', 2, 1)", order: 'ascending' }] },
        popupInfo: { title: '{county_name} · {report_type}',
          expressionInfos: [{ name: 'state', title: 'Status', expression: HY.ARCADE, returnType: 'string' }],
          fieldInfos: S.fields.filter(function (f) { return S.statusHide.indexOf(f[0]) < 0; }).map(function (f) { return { fieldName: f[0], label: f[2], visible: true, format: f[1] === 'T' ? { dateFormat: 'shortDate' } : f[1] === 'D' ? { places: 0, digitSeparator: true } : undefined }; }).concat([{ fieldName: 'expression/state', label: 'Status', visible: true }]),
          description: null, showAttachments: true } }
    ],
    baseMap: { title: 'Streets', baseMapLayers: [{ id: 'streets', title: 'World Street Map', url: 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer', layerType: 'ArcGISTiledMapServiceLayer', visibility: true, opacity: 1 }] },
    spatialReference: { wkid: 102100, latestWkid: 3857 }, authoringApp: 'BEACON EM Ops', authoringAppVersion: '1', version: '2.31' };
  };
  async function map(st) {
    var it = st.mapId ? await item(st.mapId).catch(function () { return null; }) : null; it = it && it.id ? it : await find(MAP_TITLE, 'Web Map');
    var text = JSON.stringify(HY.mapJson(st.views[N.status].url)), made = false;
    if (!it) { var r = await A.req((await base()) + '/addItem', { type: 'Web Map', title: MAP_TITLE, tags: TAGS, snippet: 'County hydrants with the status Fire & EMS crews have checked: out of service, limited, flow test class. Reports are approved by the preplan approvers.', text: text, extent: '-80.2,37.3,-79.4,37.85', typeKeywords: 'ArcGIS Online,Explorer Web Map,Map,Online Map,Web Map' }, true); if (!r.success) throw new Error('could not create the map'); it = await item(r.id); made = true; }
    else await A.req(P('/content/users/' + it.owner + '/items/' + it.id + '/update'), { text: text }, true); // the map is fully made here: refresh it
    await share(it, { everyone: true }); await protect(it); st.mapId = it.id;
    return (made ? 'created' : 'refreshed') + ' (public; ' + it.id + ')';
  }

  // ---------- 5. health ----------
  HY.health = async function (st) {
    var V = st.views, out = [], ok = function (g, m) { out.push([g ? 'ok' : 'bad', m]); };
    var readable = async function (n) { try { await anon(V[n].url + '/0/query', { where: '1=1', returnCountOnly: true }); return true; } catch (e) { return false; } };
    ok(!(await readable(N.intake)), 'Intake: nobody can read reports through it');
    try { var d = await anon(V[N.intake].url + '/0'), leak = S.intakeHide.filter(function (n) { return (d.fields || []).some(function (f) { return f.name === n; }); }); ok(/Create/.test(d.capabilities || ''), 'Intake: crews can send with no sign-in'); ok(!leak.length, leak.length ? 'Intake: no-sign-in users could set ' + leak.join(', ') : 'Intake: status and review fields hidden'); ok(!!d.hasAttachments, 'Intake: photos can be attached'); } catch (e) { ok(false, 'Intake not public yet (' + e.message + ')'); }
    ok(!(await readable(N.review)), 'Review view needs a sign-in');
    try { var s0 = await anon(V[N.status].url + '/0'); ok((s0.viewDefinitionQuery || '') === S.statusWhere, 'Status view: approved + unconfirmed out-of-service only'); ok(capsSame(s0.capabilities, 'Query'), 'Status view: read only'); ok(!S.statusHide.some(function (n) { return (s0.fields || []).some(function (f) { return f.name === n; }); }), 'Status view hides crew names and reviewer notes'); } catch (e) { ok(false, 'Status view not readable with no sign-in (' + e.message + ')'); }
    try { await anon(S.county + '/query', { where: '1=1', returnCountOnly: true }); ok(true, 'County hydrant layer answers'); } catch (e) { ok(false, 'County hydrant layer not answering'); }
    return out;
  };

  // ---------- run ----------
  HY.run = async function () {
    if (HY.busy) return; HY.busy = true; HY.lines = [];
    var st = { views: {}, mapId: (CP.store.prefs().hyState || {}).map }, failed = false;
    var paint = function () { var b = document.getElementById('hyLog'); if (b) b.textContent = HY.lines.join('\n'); };
    var step = async function (name, fn) { if (failed) return; HY.lines.push('… ' + name); paint(); var at = HY.lines.length - 1; try { var r = await fn(); HY.lines[at] = '✓ ' + name + (r ? ': ' + r : ''); } catch (e) { console.warn(name, e); HY.lines[at] = '✗ ' + name + ': ' + (OPS.errText ? OPS.errText(e) : e.message); failed = true; } paint(); };
    try {
      await step(N.service, function () { return service(st); });
      for (var v of VIEWS) { var vv = v; await step(vv.name, function () { return view(st, vv); }); }
      await step('Sharing and delete protection', function () { return sharing(st); });
      await step('Field map', function () { return map(st); });
      if (!failed) { var h = await HY.health(st); h.forEach(function (x) { HY.lines.push((x[0] === 'ok' ? '✓ ' : '✗ ') + x[1]); }); HY.result = { ok: h.every(function (x) { return x[0] === 'ok'; }) }; CP.store.setPref('hyState', { t: Date.now(), map: st.mapId, views: Object.keys(st.views).reduce(function (o, k) { o[k] = st.views[k].id; return o; }, {}), main: st.main && st.main.id }); }
      else HY.lines.push('Stopped. Fix the line marked ✗ and run it again; it is safe to rerun.');
    } finally { HY.busy = false; paint(); if (OPS.repaint) OPS.repaint(); }
    return { st: st, failed: failed, result: HY.result };
  };

  HY.panel = function (canPub) {
    var p = CP.store.prefs().hyState;
    return '<div class="card" style="margin-top:14px"><h3>' + I('map') + 'Hydrants' + (p ? '<span class="x">' + OPS.chip('Active') + '</span>' : '') + '</h3>' +
      '<p class="dim" style="margin-top:0">Hydrant inspections, flow tests, problems, missing hydrants and county-map corrections. Crews send them from the Preplan Builder / Preplans app with no sign-in; the preplan approvers approve them in Preplan Review → Hydrants. Out-of-service reports show on the field map right away, marked not yet confirmed. The county hydrant layer is only read. Safe to rerun.</p>' +
      '<div class="row"><button class="btn pri" data-act="hyBuild"' + (canPub && !HY.busy ? '' : ' disabled') + '>' + I('build') + (p ? 'Check and repair hydrants' : 'Build hydrants') + '</button>' +
      (p && p.map ? '<a class="btn ghost" target="_blank" rel="noopener" href="' + E(A.portal + '/apps/mapviewer/index.html?webmap=' + p.map) + '">' + I('map') + 'Hydrant field map</a>' : '') + '</div>' +
      '<div id="hyLog" class="mono" style="font-size:12.5px;white-space:pre-wrap;margin-top:10px">' + E(HY.lines.join('\n')) + '</div></div>';
  };
  OPS.act.hyBuild = function () { HY.run().catch(function (e) { U.toast(E(e.message), 'err'); }); };
})(window.CP);

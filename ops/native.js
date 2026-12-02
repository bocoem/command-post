/* EM OPS — ArcGIS-native apps (Dec 1, 2026).
   Builds plain ArcGIS versions of the EM Ops tools on the SAME layers, alongside EM Ops (not replacing it):
     - pick lists become ArcGIS coded-value domains (from OPS.LISTS), so forms show drop-downs
     - a staff view per module with no Delete (records are never deleted from the field)
     - a web map per module with Field Maps smart forms built from OPS.LAYERS (groups, required, read-only)
     - a dashboard per module, branded like the rest of BEACON (header and theme copied from a branded BEACON
       dashboard, topo header art, navy/gold), with counts and lists (reunification sorted by last name)
     - shared only with the module's groups, delete protection on
   Everyday data entry (family check-in, responder check-in/out, POD tallies, volunteer sign-up) goes through public
   add-only Survey123 forms, which are made in the Survey123 website (see NATIVE_PUBLIC below for the list).
   Running it again updates everything in place. Another county can run the same step on its own EM Ops services. */
(function (CP) {
  'use strict';
  var OPS = CP.ops, A = CP.arc, U = CP.ui, E = CP.esc, I = U.icon, K = OPS.LISTS;
  var N = OPS.native = {};
  function P(path) { return A.portal + '/sharing/rest' + path; }
  function admin(url) { return url.replace('/rest/services/', '/rest/admin/services/'); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function uid() { return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }); }

  // ---------- BEACON look ----------
  N.BRAND = {
    navy: '#0E2033', panel: '#15304A', gold: '#FDB833', red: '#D02129', indigo: '#2E3192', text: '#E6ECF3', dim: '#A9B8CA', green: '#2FBF71',
    // a branded BEACON dashboard whose header (topo art, seal, colors) and theme are copied
    refDashboard: '7dddb021e06f4a52922526bd380a78a7',
    headerImage: 'https://botetourt.maps.arcgis.com/sharing/rest/content/items/84ccebbc68bd4d64b67479d1e6d2fdbd/data',
    seal: 'https://botetourt.maps.arcgis.com/sharing/rest/content/items/4a92157ef20543ffb1904ffa7591c227/resources/bcem_seal.png',
    basemap: { baseMapLayers: [{ id: 'dark', layerType: 'ArcGISTiledMapServiceLayer', url: 'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer', visibility: true, opacity: 1, title: 'Dark Gray Base' }], title: 'Dark Gray Canvas' }
  };

  // ---------- modules ----------
  // groups: regexes on ArcGIS group titles.  sort: list order per layer.  counts: dashboard indicators.  lists: dashboard lists.
  var EM = [/^BOCO Access 1 /];
  N.MODULES = {
    reunify: { title: 'Family Reunification', svc: 'prot', layers: ['reunify', 'intake', 'releases'], groups: EM, sync: false,
      blurb: 'Reunification cases (sorted by last name), family check-ins and the child release log. Restricted: personal information.',
      counts: [['reunify', 'Open cases', "status NOT IN ('Reunited','Closed')", 'gold'], ['reunify', 'Unaccompanied minors', "unaccompanied = 'Yes' AND status NOT IN ('Reunited','Closed')", 'red'],
        ['intake', 'New family check-ins', "status IS NULL OR status = 'New'", 'gold'], ['reunify', 'Reunited', "status = 'Reunited'", 'green'], ['releases', 'Children released', '1=1', 'green']],
      lists: [['reunify', 'CASES BY LAST NAME', "status NOT IN ('Closed')", 'last_name ASC', ['last_name', 'first_name', 'status', 'located_at', 'case_no']],
        ['reunify', 'UNACCOMPANIED MINORS', "unaccompanied = 'Yes' AND status NOT IN ('Reunited','Closed')", 'last_name ASC', ['last_name', 'first_name', 'age', 'center', 'status']],
        ['intake', 'FAMILY CHECK-INS TO REVIEW', "status IS NULL OR status IN ('New','Reviewed')", 'CreationDate DESC', ['last_name', 'first_name', 'intake_type', 'site', 'sought']],
        ['releases', 'CHILD RELEASES', '1=1', 'release_time DESC', ['child', 'released_to', 'relationship', 'verified_by_1', 'verified_by_2']]] },
    checkin: { title: 'Check-In & PAR', svc: 'main', layers: ['checkins', 'par'], groups: [/^BOCO Access [1-4] /], sync: true,
      blurb: 'Who is checked in (ICS 211) and PAR roll calls.',
      counts: [['checkins', 'Checked in now', "status IS NULL OR status <> 'Checked Out'", 'gold'], ['par', 'PAR roll calls', '1=1', 'gold'], ['par', 'Open PARs with missing', 'missing > 0 AND closed_time IS NULL', 'red']],
      lists: [['checkins', 'ON SCENE', "status IS NULL OR status <> 'Checked Out'", 'person ASC', ['person', 'agency', 'position', 'assignment', 'status']],
        ['par', 'PAR ROLL CALLS', '1=1', 'par_time DESC', ['par_time', 'reason', 'accounted', 'missing', 'missing_names']]] },
    costs: { title: 'Cost Recovery', svc: 'main', layers: ['costs'], groups: EM, sync: false,
      blurb: 'FEMA Public Assistance cost ledger.',
      counts: [['costs', 'Entries', '1=1', 'gold'], ['costs', 'Missing documentation', "doc_status IS NULL OR doc_status IN ('Missing','Partial')", 'red']],
      sums: [['costs', 'Total ($)', 'amount', '1=1', 'green']],
      lists: [['costs', 'LEDGER', '1=1', 'work_date DESC', ['work_date', 'pa_category', 'description', 'amount', 'doc_status']]] },
    afn: { title: 'Access & Functional Needs', svc: 'prot', layers: ['afn', 'afnchecks'], groups: EM, sync: false,
      blurb: 'AFN registry and welfare checks. Restricted: personal information.',
      counts: [['afn', 'Active registrants', "active IS NULL OR active = 'Yes'", 'gold'], ['afn', 'Power-dependent', "power_dependent = 'Yes'", 'red'], ['afnchecks', 'Welfare checks', '1=1', 'green']],
      lists: [['afn', 'REGISTRY', "active IS NULL OR active = 'Yes'", 'last_name ASC', ['last_name', 'first_name', 'address', 'needs', 'transport']],
        ['afnchecks', 'WELFARE CHECKS', '1=1', 'check_time DESC', ['person', 'result', 'checked_by', 'check_time']]] },
    pods: { title: 'Commodity PODs', svc: 'main', layers: ['podledger'], groups: [/^BOCO Access [1-4] /], sync: true,
      blurb: 'Points of distribution commodity ledger.',
      sums: [['podledger', 'Households served', 'households', "txn = 'Distributed'", 'green']],
      counts: [['podledger', 'Ledger entries', '1=1', 'gold']],
      lists: [['podledger', 'LEDGER', '1=1', 'txn_time DESC', ['pod', 'txn', 'commodity', 'qty', 'households']]] },
    volunteers: { title: 'Volunteers', svc: 'main', layers: ['volunteers', 'volhours'], groups: EM, sync: false,
      blurb: 'Volunteer and CERT roster and hours.',
      counts: [['volunteers', 'Volunteers', '1=1', 'gold']], sums: [['volhours', 'Hours logged', 'hours', '1=1', 'green']],
      lists: [['volunteers', 'ROSTER', '1=1', 'last_name ASC', ['last_name', 'first_name', 'team', 'status', 'phone']]] },
    training: { title: 'Training & Exercises', svc: 'main', layers: ['training', 'exercises', 'improve'], groups: EM, sync: false,
      blurb: 'NIMS training records, HSEEP exercises and the improvement plan.',
      counts: [['training', 'Training records', '1=1', 'gold'], ['exercises', 'Exercises', '1=1', 'gold'], ['improve', 'Open improvement items', "status IS NULL OR status <> 'Complete'", 'red']],
      lists: [['exercises', 'EXERCISES', '1=1', 'ex_date DESC', ['name', 'ex_type', 'ex_date', 'status']], ['improve', 'IMPROVEMENT PLAN', "status IS NULL OR status <> 'Complete'", 'due ASC', ['issue', 'owner', 'due', 'status']]] },
    plans: { title: 'Plan Library', svc: 'main', layers: ['plans'], groups: [/^BOCO Access [1-4] /], sync: true,
      blurb: 'EOP, annexes, SOPs and checklists with review dates.',
      counts: [['plans', 'Plans', '1=1', 'gold'], ['plans', 'Review overdue', 'next_review < CURRENT_TIMESTAMP', 'red']],
      lists: [['plans', 'PLANS', '1=1', 'title ASC', ['title', 'plan_type', 'next_review', 'status']]] },
    infra: { title: 'Critical Infrastructure', svc: 'main', layers: ['infra'], groups: [/^BOCO Access [1-4] /], sync: true,
      blurb: 'Facility status reports, power and generator fuel.',
      counts: [['infra', 'Reports', '1=1', 'gold'], ['infra', 'Down', "status = 'Down'", 'red']],
      lists: [['infra', 'LATEST REPORTS', '1=1', 'report_time DESC', ['facility', 'status', 'power', 'fuel_hours', 'needs']]] },
    flood: { title: 'Flood Watch', svc: 'main', layers: ['watch', 'impacts'], groups: [/^BOCO Access [1-4] /], sync: true,
      blurb: 'Low-water crossings and flood impact thresholds.',
      counts: [['watch', 'Watch points', '1=1', 'gold'], ['watch', 'Flooded / closed', "status = 'Flooded / closed'", 'red']],
      lists: [['watch', 'WATCH POINTS', '1=1', 'name ASC', ['name', 'road', 'status', 'flood_stage_ft']], ['impacts', 'IMPACT THRESHOLDS', '1=1', 'stage_ft ASC', ['gauge_name', 'stage_ft', 'category', 'impact']]] },
    resources: { title: 'Resources & Requests', svc: 'main', layers: ['resources', 'requests'], groups: [/^BOCO Access [1-4] /], sync: true,
      blurb: 'County resource inventory and ICS 213RR requests.',
      counts: [['resources', 'Resources', '1=1', 'gold'], ['requests', 'Open requests', "status NOT IN ('Filled','Cancelled','Unable to Fill')", 'red']],
      lists: [['resources', 'INVENTORY', '1=1', 'name ASC', ['name', 'category', 'owner', 'status']], ['requests', 'OPEN REQUESTS', "status NOT IN ('Filled','Cancelled','Unable to Fill')", 'req_time DESC', ['req_no', 'kind', 'qty', 'priority', 'status']]] },
    hotline: { title: 'Hotline Log', svc: 'main', layers: ['calls', 'info'], groups: EM, sync: false,
      blurb: 'Hotline call log and PIO-approved talking points.',
      counts: [['calls', 'Calls', '1=1', 'gold'], ['calls', 'Callbacks needed', "status = 'Callback needed'", 'red'], ['info', 'Approved answers', "status = 'Approved'", 'green']],
      lists: [['calls', 'RECENT CALLS', '1=1', 'call_time DESC', ['call_time', 'category', 'priority', 'status', 'summary']], ['info', 'TALKING POINTS', "status = 'Approved'", 'topic ASC', ['topic', 'question', 'answer']]] }
  };
  N.ORDER = ['reunify', 'checkin', 'costs', 'afn', 'pods', 'volunteers', 'training', 'plans', 'infra', 'flood', 'resources', 'hotline'];
  // Public add-only Survey123 forms (no sign-in) made in the Survey123 website on these layers.
  N.PUBLIC = [['Family check-in', 'intake'], ['Responder check-in / check-out', 'checkins'], ['POD tally', 'podledger'], ['Volunteer sign-up', 'volunteers']];

  // ---------- pure builders (tested in ops/test-native.mjs) ----------
  function fieldsOf(lk) { return OPS.LAYERS[lk].fields; }
  N.viewName = function (mk) { return 'BEACON_' + N.MODULES[mk].title.replace(/[^A-Za-z0-9]+/g, '_').replace(/_+$/, '') + '_Staff'; };
  N.mapTitle = function (mk) { return 'BEACON ' + N.MODULES[mk].title + ' (staff map)'; };
  N.dashTitle = function (mk) { return 'BEACON ' + N.MODULES[mk].title; };

  // coded-value domains for every pick-list field (not multi-select, not free text)
  N.domains = function (lk) {
    var out = [];
    fieldsOf(lk).forEach(function (f) {
      var ui = f[4] || {}; if (f[1] !== 'S' || !ui.o || ui.multi || ui.free) return;
      var vals = ui.o.filter(function (v) { return v !== '' && v != null && String(v).length <= (f[2] || 255); });
      if (!vals.length) return;
      out.push({ name: f[0], domain: { type: 'codedValue', name: OPS.LAYERS[lk].name + '_' + f[0], codedValues: vals.map(function (v) { return { name: String(v), code: String(v) }; }) } });
    });
    return out;
  };

  // Field Maps smart form from the EM Ops schema: groups (g), required (req), read-only (ro), hidden (hide), text areas.
  N.form = function (lk) {
    var l = OPS.LAYERS[lk], groups = [], byG = {}, top = [];
    fieldsOf(lk).forEach(function (f) {
      var ui = f[4] || {}, name = f[0];
      if (ui.hide && name !== 'incident_name') return;
      if (name === 'incident_key' || name === 'practice') return;
      var it = f[1] === 'T' ? { type: 'datetime-picker', includeTime: true } : f[1] === 'S' && ui.o && !ui.multi && !ui.free ? { type: 'combo-box', showNoValueOption: true }
        : f[1] === 'S' && (ui.area || (f[2] || 0) > 500) ? { type: 'text-area', maxLength: f[2] || 255, minLength: 0 } : f[1] === 'S' ? { type: 'text-box', maxLength: f[2] || 255, minLength: 0 } : { type: 'text-box' };
      var el = { type: 'field', fieldName: name, label: name === 'incident_name' ? 'Incident' : f[3], inputType: it };
      if (ui.hint) el.description = ui.hint;
      if (ui.ro && name !== 'incident_name') el.editableExpression = 'expr/false';
      if (ui.req) el.requiredExpression = 'expr/true';
      if (lk === 'releases' && name === 'verified_by_2') el.description = 'A second staff member, not the same person as staff 1. Both stay with the child until the release is done.';
      if (ui.g) { if (!byG[ui.g]) { byG[ui.g] = { type: 'group', label: ui.g, initialState: groups.length ? 'collapsed' : 'expanded', formElements: [] }; groups.push(byG[ui.g]); } byG[ui.g].formElements.push(el); }
      else top.push(el);
    });
    return { title: l.title, formElements: top.concat(groups),
      expressionInfos: [{ name: 'expr/true', title: 'Always', expression: 'true', returnType: 'boolean' }, { name: 'expr/false', title: 'Never', expression: 'false', returnType: 'boolean' }] };
  };

  // Pop-up from the list fields.
  N.popup = function (lk) {
    var l = OPS.LAYERS[lk], list = fieldsOf(lk).filter(function (f) { return (f[4] || {}).list; }).map(function (f) { return f[0]; });
    return { title: '{' + (list[0] || l.fields[0][0]) + '}', fieldInfos: fieldsOf(lk).filter(function (f) { return !(f[4] || {}).hide; }).map(function (f) { return { fieldName: f[0], label: f[3], visible: list.indexOf(f[0]) >= 0 || !!(f[4] || {}).req, isEditable: !(f[4] || {}).ro }; }),
      popupElements: [{ type: 'fields' }] };
  };

  N.webmap = function (mk, viewUrl, viewId, ids, offline) {
    var m = N.MODULES[mk], ops = [], tables = [];
    m.layers.forEach(function (lk) {
      var l = OPS.LAYERS[lk], id = ids[l.name]; if (id == null) return;
      var o = { id: lk, title: l.title, url: viewUrl + '/' + id, itemId: viewId, layerType: 'ArcGISFeatureLayer', formInfo: N.form(lk), popupInfo: N.popup(lk) };
      if (l.geom) { o.visibility = true; o.opacity = 1; ops.push(o); } else { delete o.layerType; tables.push(o); }
    });
    return { operationalLayers: ops, tables: tables, baseMap: N.BRAND.basemap, spatialReference: { wkid: 102100, latestWkid: 3857 }, authoringApp: 'BEACON EM Ops', authoringAppVersion: '1', version: '2.31',
      applicationProperties: { viewing: { search: { enabled: true, disablePlaceFinder: false } }, editing: { locationTracking: { enabled: false } }, offline: offline ? { editableLayers: { download: 'features', sync: 'syncFeaturesAndAttachments' } } : undefined },
      initialState: { viewpoint: { targetGeometry: { xmin: -8925000, ymin: 4495000, xmax: -8850000, ymax: 4540000, spatialReference: { wkid: 102100 } } } } };
  };

  // Dashboard: header + theme copied from a branded BEACON dashboard; counts, sums and lists from Arcade on the staff view.
  N.dashboard = function (mk, viewId, ids, mapId, brand) {
    var m = N.MODULES[mk], B = N.BRAND, col = { gold: B.gold, red: '#F0444C', green: B.green, blue: '#3D9BFF' };
    var lid = function (lk) { return ids[OPS.LAYERS[lk].name]; };
    // all fields: the filters below may name any of them
    var fset = function (lk) { return "FeatureSetByPortalItem(p, '" + viewId + "', " + lid(lk) + ", ['*'], false)"; };
    var arc = [], W = [];
    var totalsFields = [], lines = [];
    (m.counts || []).forEach(function (c, i) { if (lid(c[0]) == null) return; totalsFields.push("{name:'c" + i + "',type:'esriFieldTypeInteger'}"); lines.push("var c" + i + " = Count(Filter(" + fset(c[0]) + ", " + JSON.stringify(c[2]) + "));"); });
    (m.sums || []).forEach(function (s, i) { if (lid(s[0]) == null) return; totalsFields.push("{name:'s" + i + "',type:'esriFieldTypeDouble'}"); lines.push("var s" + i + " = DefaultValue(Sum(Filter(" + fset(s[0]) + ", " + JSON.stringify(s[3]) + "), '" + s[2] + "'), 0);"); });
    var attrs = (m.counts || []).map(function (c, i) { return lid(c[0]) == null ? null : 'c' + i + ': c' + i; }).concat((m.sums || []).map(function (s, i) { return lid(s[0]) == null ? null : 's' + i + ': s' + i; })).filter(Boolean);
    var totals = { type: 'arcadeItem', itemId: uid(), name: m.title + ' totals', refreshInterval: 1, script: "var p = Portal('https://www.arcgis.com');\n" + lines.join('\n') + "\nreturn FeatureSet(Text({ fields: [" + totalsFields.join(',') + "], geometryType: '', features: [{ attributes: { " + attrs.join(', ') + " } }] }));" };
    arc.push(totals);
    var ind = function (field, label, color) {
      var id = uid(); W.push({ id: id, dashboardItemType: 'widget', name: label, noDataState: {}, noFilterState: {}, focusModeEnabled: false, type: 'indicatorWidget', valueType: 'statistic', comparison: 'none', verticalAlignment: 'middle', showFeatureMenu: false,
        datasets: [{ type: 'serviceDataset', name: 'main', dataSource: { type: 'arcadeDataSource', itemId: totals.itemId }, groupByFields: [], orderByFields: [], statisticDefinitions: [{ onStatisticField: field, statisticType: 'sum', outStatisticFieldName: 'v' }], outFields: [field], returnDistinctValues: false, allowSourceDownload: false, allowSummaryDownload: false }],
        defaultSettings: { topSection: { maxHeight: 18, textInfo: { text: label.toUpperCase(), weight: 'bold', fillColor: B.dim } }, middleSection: { maxHeight: 46, textInfo: { text: '{calculated/value}', weight: 'bold', fillColor: col[color] || B.gold } }, bottomSection: { maxHeight: 10, textInfo: { text: '' } } },
        valueFormat: { name: 'value', prefix: false, style: 'decimal', useGrouping: true, maximumFractionDigits: 0 }, percentageFormat: { name: 'percentage', prefix: false, style: 'percent', useGrouping: true }, ratioFormat: { name: 'ratio', prefix: false, style: 'decimal', useGrouping: true, maximumFractionDigits: 2 }, noValueState: { textInfo: { text: '0' } } });
      return id; };
    var inds = [];
    (m.counts || []).forEach(function (c, i) { if (lid(c[0]) != null) inds.push(ind('c' + i, c[1], c[3])); });
    (m.sums || []).forEach(function (s, i) { if (lid(s[0]) != null) inds.push(ind('s' + i, s[1], s[4])); });
    var lists = [];
    (m.lists || []).forEach(function (L) {
      var lk = L[0]; if (lid(lk) == null) return;
      var flds = L[4].filter(function (f) { return fieldsOf(lk).some(function (x) { return x[0] === f; }); });
      var src = { type: 'arcadeItem', itemId: uid(), name: L[1], refreshInterval: 1, script: "var p = Portal('https://www.arcgis.com');\nvar fs = Filter(" + fset(lk) + ", " + JSON.stringify(L[2]) + ");\nreturn OrderBy(fs, " + JSON.stringify(L[3]) + ");" };
      arc.push(src);
      var main = flds[0], second = flds[1], rest = flds.slice(2);
      var html = '<div style="border-left:5px solid ' + B.gold + ';padding:4px 10px;"><p style="margin:0;font-size:14px;"><strong><span style="color:#FFFFFF;">{field/' + main + '}' + (second && /name/.test(main) && /name/.test(second) ? ', {field/' + second + '}' : '') + '</span></strong></p>'
        + '<p style="margin:0;font-size:12px;"><span style="color:' + B.dim + ';">' + (second && !(/name/.test(main) && /name/.test(second)) ? '{field/' + second + '} · ' : '') + rest.map(function (f) { return '{field/' + f + '}'; }).join(' · ') + '</span></p></div>';
      var id = uid(); W.push({ id: id, dashboardItemType: 'widget', name: L[1], title: L[1], noDataState: { textInfo: { text: 'Nothing here right now.' } }, noFilterState: {}, focusModeEnabled: false, type: 'listWidget', selectionMode: 'none', iconType: 'none', showFilter: true, text: html,
        datasets: [{ type: 'serviceDataset', name: 'main', dataSource: { type: 'arcadeDataSource', itemId: src.itemId }, groupByFields: [], orderByFields: [], statisticDefinitions: [], outFields: ['*'], returnDistinctValues: false, allowSourceDownload: false, allowSummaryDownload: false, maxFeatures: 500 }] });
      lists.push(id);
    });
    var hasGeom = m.layers.some(function (lk) { return OPS.LAYERS[lk].geom && lid(lk) != null; }), mapW = null;
    if (hasGeom && mapId) { mapW = uid(); W.push({ id: mapW, dashboardItemType: 'widget', name: 'Map', title: m.title.toUpperCase() + ' MAP', noDataState: {}, noFilterState: {}, focusModeEnabled: false, type: 'mapWidget', flashRepeats: 3, itemId: mapId, linkedMapWidgetIds: [], mapTools: [{ type: 'legendTool' }, { type: 'searchTool' }], showMeasureTool: false, showNavigation: true, showPanRotate: false, showLocate: false, showCompass: false, showPopup: true, scalebarStyle: 'none', editingEnabled: false, trackedFeatureRadius: 60, selectTool: { type: 'selectTool', clickToSelect: false, advanceSketchTools: [] } }); }
    var item = function (id, w, h) { return { type: 'itemLayoutElement', id: id, width: w, height: h }; };
    var listCol = { type: 'stackLayoutElement', orientation: 'row', id: uid(), width: mapW ? 0.45 : 1, height: 1, elements: lists.map(function (x) { return item(x, 1, 1 / Math.max(1, lists.length)); }) };
    if (!mapW && lists.length > 1) listCol = { type: 'stackLayoutElement', orientation: 'col', id: uid(), width: 1, height: 1, elements: lists.map(function (x) { return item(x, 1 / lists.length, 1); }) };
    var body = mapW ? { type: 'stackLayoutElement', orientation: 'col', id: uid(), width: 1, height: 0.84, elements: [item(mapW, 0.55, 1), listCol] } : Object.assign(listCol, { height: 0.84 });
    var layout = { type: 'dockingLayout', rootElement: { type: 'stackLayoutElement', orientation: 'row', id: uid(), width: 1, height: 1, elements: [
      { type: 'stackLayoutElement', orientation: 'col', id: uid(), width: 1, height: 0.16, elements: inds.map(function (x) { return item(x, 1 / Math.max(1, inds.length), 1); }) }, body] } };
    var header = brand && brand.header ? JSON.parse(JSON.stringify(brand.header)) : { type: 'header', dashboardItemType: 'panel', textColor: '#FFFFFF', titleTextColor: '#FFFFFF', backgroundColor: B.navy,
      logoImageURL: B.seal, logoSize: 'small', backgroundImageURL: B.headerImage, backgroundImageSizing: 'fit-height', normalBackgroundImagePlacement: 'left', horizontalBackgroundImagePlacement: 'top', showSignOutMenu: false, subtitlePlacement: 'sameLine', showMargin: false, menuContents: [] };
    header.title = N.dashTitle(mk).replace(/^BEACON /, '').toUpperCase(); header.subtitle = 'BEACON · Botetourt County Emergency Management';
    var view = { type: 'desktop', settings: { allowElementResizing: false, allowReset: false }, layout: layout, widgets: W, header: header };
    return { version: (brand && brand.version) || '5.1.0', authoringApp: 'ArcGIS Dashboards', authoringAppVersion: (brand && brand.version) || '5.1.0', maxPaginationRecords: 50000, maxChartRecords: 10000, timeZone: 'system',
      theme: (brand && brand.theme && brand.themeFile) ? brand.theme : { id: 'dark', type: 'builtIn' }, arcadeDataSourceItems: arc, elementMappings: {}, desktopView: view };
  };

  // ---------- ArcGIS steps ----------
  async function find(title, type) { var r = await A.req(P('/search'), { q: 'title:"' + title + '"' + (type ? ' AND type:"' + type + '"' : '') + ' AND orgid:' + A.user.orgId, num: 5 }); return (r.results || []).find(function (x) { return x.title === title; }) || null; }
  async function myGroups() { var me = await A.req(P('/community/self'), {}); return me.groups || []; }
  async function itemGroups(id) { var g = await A.req(P('/content/items/' + id + '/groups'), {}); return (g.admin || []).concat(g.member || [], g.other || []); }
  async function share(item, groupIds) { var cur = await itemGroups(item.id).catch(function () { return []; }); groupIds = groupIds.filter(function (g) { return !cur.some(function (c) { return c.id === g; }); }); if (!groupIds.length) return; var r = await A.req(P('/content/users/' + item.owner + '/items/' + item.id + '/share'), { everyone: false, org: false, groups: groupIds.join(',') }, true); if (r.notSharedWith && r.notSharedWith.length) throw new Error('could not share with ' + r.notSharedWith.length + ' group(s)'); }
  async function protect(item) { var it = await A.req(P('/content/items/' + item.id), {}); if (it.protected) return; await A.req(P('/content/users/' + it.owner + '/items/' + it.id + '/protect'), {}, true); }

  // 1. drop-downs: coded-value domains on the source layers
  N.addDomains = async function (mk) {
    var m = N.MODULES[mk], s = OPS.svc[m.svc]; if (!s || s.view) throw new Error('the full ' + OPS.SERVICES[m.svc].name + ' service is not available to you');
    var n = 0;
    for (var lk of m.layers) {
      var id = s.ids[OPS.LAYERS[lk].name]; if (id == null) continue;
      var info = await A.req(s.url + '/' + id, {}), have = {}; (info.fields || []).forEach(function (f) { have[f.name] = f; });
      var want = N.domains(lk).filter(function (d) { var h = have[d.name]; return h && JSON.stringify((h.domain || {}).codedValues || []) !== JSON.stringify(d.domain.codedValues); });
      if (!want.length) continue;
      var r = await A.req(admin(s.url) + '/' + id + '/updateDefinition', { updateDefinition: { fields: want } }, true);
      if (r.success === false) throw new Error('could not add drop-downs to ' + OPS.LAYERS[lk].name); n += want.length;
    }
    return n ? n + ' drop-downs added or updated' : 'drop-downs already in place';
  };

  // 2. staff view: only this module's layers, no Delete
  N.view = async function (mk) {
    var m = N.MODULES[mk], s = OPS.svc[m.svc], name = N.viewName(mk);
    // Offline (Sync) on a view needs Sync on the source service; without it the view is online-only.
    var srcInfo = await A.req(s.url, {}), srcSync = /Sync/.test(srcInfo.capabilities || '');
    if (m.sync && !srcSync) { // turn on offline (Sync) for the source service; additive, EM Ops is unaffected
      try { await A.req(admin(s.url) + '/updateDefinition', { updateDefinition: { capabilities: (srcInfo.capabilities || 'Query') + ',Sync', syncEnabled: true } }, true); await sleep(2000); srcInfo = await A.req(s.url, { _: Date.now() }); srcSync = /Sync/.test(srcInfo.capabilities || ''); } catch (e) { console.warn('sync', e); }
    }
    var caps = 'Query,Create,Update,Editing' + (m.sync && srcSync ? ',Sync' : '');
    var it = await find(name, 'Feature Service');
    if (!it) {
      var r = await A.req(P('/content/users/' + A.user.username + '/createService'), { createParameters: { name: name, isView: true, sourceSchemaChangesAllowed: true, isUpdatableView: true, capabilities: caps, spatialReference: { wkid: 4326 } }, outputType: 'featureService', isView: true, tags: 'BEACON,Emergency Management,EM Ops,View', snippet: N.MODULES[mk].blurb + ' Staff view (no deletes).' }, true);
      if (!r.success) throw new Error('ArcGIS could not create the view ' + name);
      it = { id: r.itemId, url: r.serviceurl || r.encodedServiceURL, owner: A.user.username };
      await A.req(P('/content/users/' + A.user.username + '/addRelationship'), { originItemId: s.id, destinationItemId: r.itemId, relationshipType: 'Service2Service' }, true).catch(function () {});
      await sleep(1500);
    }
    var url = it.url.replace(/\/$/, ''), info = await A.req(url, {}), have = {};
    (info.layers || []).concat(info.tables || []).forEach(function (x) { have[x.name] = x.id; });
    // a view made by an earlier run may ask for Sync the source can't give: fix its capabilities before adding layers
    if ((info.capabilities || '') !== caps) { await A.req(admin(url) + '/updateDefinition', { updateDefinition: { capabilities: caps } }, true); info = await A.req(url, { _: Date.now() }); }
    var srcName = decodeURIComponent(s.url.match(/services\/([^/]+)\/FeatureServer/)[1]), add = { layers: [], tables: [] };
    var used = Object.keys(have).map(function (k) { return have[k]; }), nid = used.length ? Math.max.apply(null, used) + 1 : 0;
    for (var lk of m.layers) {
      var l = OPS.LAYERS[lk]; if (have[l.name] != null || s.ids[l.name] == null) continue;
      var si = await A.req(s.url + '/' + s.ids[l.name], {});
      var d = { id: nid++, name: l.name, type: si.type, displayField: si.displayField, description: l.title, adminLayerInfo: { viewLayerDefinition: { sourceServiceName: srcName, sourceLayerId: s.ids[l.name], sourceLayerFields: '*' } } };
      if (si.geometryType) { d.geometryType = si.geometryType; d.drawingInfo = si.drawingInfo; }
      (si.type === 'Table' ? add.tables : add.layers).push(d);
    }
    if (add.layers.length || add.tables.length) {
      var a = await A.req(admin(url) + '/addToDefinition', { addToDefinition: add }, true); if (a.success === false) throw new Error('could not add layers to ' + name);
      info = await A.req(url, { _: Date.now() }); (info.layers || []).concat(info.tables || []).forEach(function (x) { have[x.name] = x.id; });
    }
    if ((info.capabilities || '') !== caps) await A.req(admin(url) + '/updateDefinition', { updateDefinition: { capabilities: caps } }, true);
    return { id: it.id, url: url, owner: it.owner || A.user.username, ids: have, offline: /Sync/.test(caps) };
  };

  // header, theme and theme file (themes/user.json) of a branded BEACON dashboard, so new dashboards look like the rest of BEACON
  N.brand = async function () {
    var out = {};
    try { var d = await A.req(P('/content/items/' + N.BRAND.refDashboard + '/data'), {}); var v = d.desktopView || {}; out = { header: v.header || null, theme: d.theme || null, version: d.version }; } catch (e) { return {}; }
    if (out.theme && out.theme.type === 'resource') {
      try { out.themeFile = await A.req(P('/content/items/' + N.BRAND.refDashboard + '/resources/themes/' + out.theme.id + '.json'), {}); } catch (e) { out.theme = null; }
    }
    return out;
  };
  async function putTheme(dash, brand) {
    if (!brand.themeFile || !brand.theme) return;
    var args = { resourcesPrefix: 'themes', fileName: brand.theme.id + '.json', text: JSON.stringify(brand.themeFile) };
    var base = P('/content/users/' + dash.owner + '/items/' + dash.id);
    try { await A.req(base + '/updateResources', args, true); } catch (e) { await A.req(base + '/addResources', args, true); }
  }

  async function upsert(title, type, text, extra) {
    var it = await find(title, type);
    if (it) { await A.req(P('/content/users/' + it.owner + '/items/' + it.id + '/update'), Object.assign({ text: JSON.stringify(text) }, extra || {}), true); return { id: it.id, owner: it.owner, made: false }; }
    var r = await A.req(P('/content/users/' + A.user.username + '/addItem'), Object.assign({ type: type, title: title, text: JSON.stringify(text) }, extra || {}), true);
    if (!r.success) throw new Error('could not create ' + title); return { id: r.id, owner: A.user.username, made: true };
  }

  // build or update one module
  N.build = async function (mk, log) {
    var m = N.MODULES[mk], say = log || function () {}, out = [];
    say(m.title + ': drop-downs…'); out.push(await N.addDomains(mk));
    say(m.title + ': staff view…'); var v = await N.view(mk); out.push('view ' + N.viewName(mk));
    say(m.title + ': map with forms…');
    var map = await upsert(N.mapTitle(mk), 'Web Map', N.webmap(mk, v.url, v.id, v.ids, v.offline), { tags: 'BEACON,Emergency Management,EM Ops,Field Maps', snippet: m.blurb + ' Staff map with Field Maps forms.', extent: '-80.2,37.3,-79.4,37.85', typeKeywords: v.offline ? 'Offline,Collector,Data Editing,Field Maps' : 'Collector,Data Editing,Field Maps' });
    say(m.title + ': dashboard…');
    var brand = await N.brand();
    var dash = await upsert(N.dashTitle(mk), 'Dashboard', N.dashboard(mk, v.id, v.ids, map.id, brand), { tags: 'BEACON,Emergency Management,EM Ops', snippet: m.blurb, typeKeywords: 'Dashboard,Operations Dashboard,ArcGIS Dashboards' });
    await putTheme(dash, brand);
    var gs = await myGroups(), want = gs.filter(function (g) { return m.groups.some(function (re) { return re.test(g.title); }); }).map(function (g) { return g.id; });
    for (var x of [v, map, dash]) { await share(x, want); await protect(x).catch(function () {}); }
    if (m.sync && !v.offline) out.push('online only (turn on Sync for offline use on ' + OPS.SERVICES[m.svc].name + ')');
    out.push('map ' + (map.made ? 'created' : 'updated'), 'dashboard ' + (dash.made ? 'created' : 'updated'), want.length ? 'shared with ' + want.length + ' group(s)' : 'not shared (no matching group)');
    var rec = CP.store.prefs().nativeApps || {}; rec[mk] = { view: v.id, map: map.id, dash: dash.id, at: Date.now() }; CP.store.setPref('nativeApps', rec);
    return out.join(' · ');
  };

  // ---------- countywide overview: an operations picture across every module ----------
  // Map of what's out there, one "needs attention" feed, a latest-activity feed and six headline numbers.
  N.OVERVIEW_TITLE = 'BEACON Countywide Operations Overview';
  N.OVERVIEW_MAP_TITLE = 'BEACON Countywide Operations Map';
  // headline numbers: [module, layer, label, where, color, sumField]
  N.OVERVIEW_KPIS = [
    ['checkin', 'checkins', 'Responders on scene', "status IS NULL OR status <> 'Checked Out'", 'gold'],
    ['reunify', 'reunify', 'Open reunification cases', "status NOT IN ('Reunited','Closed')", 'gold'],
    ['resources', 'requests', 'Open resource requests', "status NOT IN ('Filled','Cancelled','Unable to Fill')", 'red'],
    ['infra', 'infra', 'Facilities down', "status = 'Down'", 'red'],
    ['flood', 'watch', 'Crossings flooded / closed', "status = 'Flooded / closed'", 'red'],
    ['pods', 'podledger', 'Households served (PODs)', "txn = 'Distributed'", 'green', 'households']];
  // needs-attention feed: [module, layer, category, where, title expr, detail expr, time field]  (no names of the public)
  N.OVERVIEW_ALERTS = [
    ['reunify', 'reunify', 'UNACCOMPANIED MINOR', "unaccompanied = 'Yes' AND status NOT IN ('Reunited','Closed')", "'Case ' + $f.case_no", "DefaultValue($f.center, 'Location not set') + ' · ' + DefaultValue($f.status, 'Open')", 'EditDate'],
    ['infra', 'infra', 'FACILITY DOWN', "status = 'Down'", 'DefaultValue($f.facility, "Facility")', "DefaultValue($f.sector, '') + ' · power ' + DefaultValue($f.power, '?') + IIf(IsEmpty($f.needs), '', ' · needs ' + $f.needs)", 'report_time'],
    ['flood', 'watch', 'CROSSING CLOSED', "status = 'Flooded / closed'", 'DefaultValue($f.name, "Crossing")', "DefaultValue($f.road, '') + IIf(IsEmpty($f.homes_cut_off), '', ' · ' + $f.homes_cut_off + ' homes cut off')", 'status_time'],
    ['resources', 'requests', 'RESOURCE REQUEST', "status NOT IN ('Filled','Cancelled','Unable to Fill')", "DefaultValue($f.kind, 'Request') + ' × ' + DefaultValue($f.qty, 1)", "DefaultValue($f.priority, '') + ' · ' + DefaultValue($f.status, 'Open') + ' · ' + DefaultValue($f.deliver_to, '')", 'req_time'],
    ['hotline', 'calls', 'CALLBACK NEEDED', "status = 'Callback needed'", "DefaultValue($f.category, 'Hotline call')", "DefaultValue($f.priority, '') + ' · ' + Left(DefaultValue($f.summary, ''), 80)", 'call_time'],
    ['checkin', 'par', 'PAR — MISSING', 'missing > 0 AND closed_time IS NULL', "'PAR: ' + $f.missing + ' not accounted for'", "DefaultValue($f.reason, '')", 'par_time'],
    ['costs', 'costs', 'COST DOCS MISSING', "doc_status IN ('Missing','Partial')", "DefaultValue($f.description, 'Cost entry')", "DefaultValue($f.pa_category, '') + ' · ' + Text(DefaultValue($f.amount, 0), '$#,###')", 'work_date']];
  // latest activity: [module, layer, label, title expr, time field]
  N.OVERVIEW_ACTIVITY = [
    ['checkin', 'checkins', 'CHECK-IN', "DefaultValue($f.person, '') + ' · ' + DefaultValue($f.agency, '') + ' · ' + DefaultValue($f.status, 'Checked in')", 'checkin_time'],
    ['pods', 'podledger', 'POD', "DefaultValue($f.pod, 'POD') + ': ' + DefaultValue($f.txn, '') + ' ' + DefaultValue($f.qty, '') + ' ' + DefaultValue($f.commodity, '')", 'txn_time'],
    ['infra', 'infra', 'FACILITY', "DefaultValue($f.facility, '') + ' · ' + DefaultValue($f.status, '')", 'report_time'],
    ['flood', 'watch', 'FLOOD WATCH', "DefaultValue($f.name, '') + ' · ' + DefaultValue($f.status, '')", 'status_time'],
    ['resources', 'requests', 'REQUEST', "DefaultValue($f.kind, '') + ' · ' + DefaultValue($f.status, '')", 'req_time'],
    ['hotline', 'calls', 'HOTLINE', "DefaultValue($f.category, '') + ' · ' + DefaultValue($f.status, '')", 'call_time'],
    ['volunteers', 'volunteers', 'VOLUNTEER', "'New volunteer: ' + DefaultValue($f.team, 'unaffiliated')", 'CreationDate']];
  // map layers (no personal information): [module, layer]
  N.OVERVIEW_MAP = [['flood', 'watch'], ['checkin', 'checkins'], ['resources', 'resources']];

  N.overviewMap = function (mods) {
    var by = {}; mods.forEach(function (x) { by[x.mk] = x; });
    var ops = N.OVERVIEW_MAP.map(function (p) { var x = by[p[0]], l = OPS.LAYERS[p[1]]; if (!x || x.ids[l.name] == null || !x.url) return null;
      return { id: 'ov_' + p[1], title: l.title, url: x.url + '/' + x.ids[l.name], itemId: x.viewId, layerType: 'ArcGISFeatureLayer', visibility: true, opacity: 1, popupInfo: N.popup(p[1]) }; }).filter(Boolean);
    return { operationalLayers: ops, baseMap: N.BRAND.basemap, spatialReference: { wkid: 102100, latestWkid: 3857 }, authoringApp: 'BEACON EM Ops', authoringAppVersion: '1', version: '2.31',
      initialState: { viewpoint: { targetGeometry: { xmin: -8925000, ymin: 4495000, xmax: -8850000, ymax: 4540000, spatialReference: { wkid: 102100 } } } } };
  };

  N.overviewDash = function (mods, brand, mapId) {
    var B = N.BRAND, col = { gold: B.gold, red: '#F0444C', green: B.green }, W = [], arc = [], by = {};
    mods.forEach(function (x) { by[x.mk] = x; });
    var fs = function (mk, lk) { var x = by[mk], l = OPS.LAYERS[lk]; if (!x || x.ids[l.name] == null) return null; return "FeatureSetByPortalItem(p, '" + x.viewId + "', " + x.ids[l.name] + ", ['*'], false)"; };
    var has = function (lk, f) { return OPS.LAYERS[lk].fields.some(function (x) { return x[0] === f; }) || /^(EditDate|CreationDate)$/.test(f); };
    // 1. headline numbers (one Arcade source)
    var kf = [], kl = [], ka = [], kpis = [];
    N.OVERVIEW_KPIS.forEach(function (k, i) { var s = fs(k[0], k[1]); if (!s) return;
      kf.push("{name:'k" + i + "',type:'esriFieldTypeDouble'}");
      kl.push('var k' + i + ' = ' + (k[5] ? 'DefaultValue(Sum(Filter(' + s + ', ' + JSON.stringify(k[3]) + "), '" + k[5] + "'), 0);" : 'Count(Filter(' + s + ', ' + JSON.stringify(k[3]) + '));'));
      ka.push('k' + i + ': k' + i); kpis.push({ f: 'k' + i, label: k[2], color: k[4] }); });
    var ksrc = { type: 'arcadeItem', itemId: uid(), name: 'Headline numbers', refreshInterval: 1, script: "var p = Portal('https://www.arcgis.com');\n" + kl.join('\n') + "\nreturn FeatureSet(Text({ fields: [" + kf.join(',') + "], geometryType: '', features: [{ attributes: { " + ka.join(', ') + ' } }] }));' };
    arc.push(ksrc);
    var kids = kpis.map(function (t) {
      var id = uid(); W.push({ id: id, dashboardItemType: 'widget', name: t.label, noDataState: {}, noFilterState: {}, focusModeEnabled: false, type: 'indicatorWidget', valueType: 'statistic', comparison: 'none', verticalAlignment: 'middle', showFeatureMenu: false,
        datasets: [{ type: 'serviceDataset', name: 'main', dataSource: { type: 'arcadeDataSource', itemId: ksrc.itemId }, groupByFields: [], orderByFields: [], statisticDefinitions: [{ onStatisticField: t.f, statisticType: 'sum', outStatisticFieldName: 'v' }], outFields: [t.f], returnDistinctValues: false, allowSourceDownload: false, allowSummaryDownload: false }],
        defaultSettings: { topSection: { maxHeight: 0, textInfo: { text: '' } }, middleSection: { maxHeight: 55, textInfo: { text: '{calculated/value}', weight: 'bold', fillColor: col[t.color] || B.gold } }, bottomSection: { maxHeight: 20, textInfo: { text: t.label.toUpperCase(), weight: 'bold', fillColor: B.dim } } },
        valueFormat: { name: 'value', prefix: false, style: 'decimal', useGrouping: true, maximumFractionDigits: 0 }, percentageFormat: { name: 'percentage', prefix: false, style: 'percent', useGrouping: true }, ratioFormat: { name: 'ratio', prefix: false, style: 'decimal', useGrouping: true, maximumFractionDigits: 2 }, noValueState: { textInfo: { text: '0' } } });
      return id; });
    // 2. feeds: one FeatureSet built from several layers
    var feed = function (name, rows, isAlert) {
      var body = rows.map(function (r, ri) {
        var s = fs(r[0], r[1]); if (!s) return '';
        var tf = isAlert ? r[6] : r[4]; if (!has(r[1], tf)) tf = 'EditDate';
        var where = isAlert ? r[3] : '1=1', title = isAlert ? r[4] : r[3], detail = isAlert ? r[5] : "''", cat = isAlert ? r[2] : r[2];
        var v = 'f' + ri;
        return 'for (var ' + v + ' in Top(OrderBy(Filter(' + s + ', ' + JSON.stringify(where) + "), '" + tf + " DESC'), " + (isAlert ? 25 : 8) + ')) { Push(rows, { attributes: { cat: ' + JSON.stringify(cat) + ', title: Left(Text(' + title.replace(/\$f/g, v) + '), 120), detail: Left(Text(' + detail.replace(/\$f/g, v) + '), 160), at: Number(' + v + "['" + tf + "']) } }); }";
      }).filter(Boolean).join('\n');
      var src = { type: 'arcadeItem', itemId: uid(), name: name, refreshInterval: 1, script: "var p = Portal('https://www.arcgis.com');\nvar rows = [];\n" + body + "\nreturn OrderBy(FeatureSet(Text({ fields: [{name:'cat',type:'esriFieldTypeString'},{name:'title',type:'esriFieldTypeString'},{name:'detail',type:'esriFieldTypeString'},{name:'at',type:'esriFieldTypeDate'}], geometryType: '', features: rows })), 'at DESC');" };
      arc.push(src); return src; };
    var asrc = feed('Needs attention', N.OVERVIEW_ALERTS, true), lsrc = feed('Latest activity', N.OVERVIEW_ACTIVITY, false);
    var list = function (src, title, accent, empty) {
      var id = uid(); W.push({ id: id, dashboardItemType: 'widget', name: title, title: title, noDataState: { textInfo: { text: empty } }, noFilterState: {}, focusModeEnabled: false, type: 'listWidget', selectionMode: 'none', iconType: 'none', showFilter: false,
        text: '<div style="border-left:5px solid ' + accent + ';padding:4px 10px;"><p style="margin:0;font-size:11px;letter-spacing:.06em;"><strong><span style="color:' + accent + ';">{field/cat}</span></strong><span style="color:' + B.dim + ';"> · {field/at}</span></p><p style="margin:0;font-size:14px;"><strong><span style="color:#FFFFFF;">{field/title}</span></strong></p><p style="margin:0;font-size:12px;"><span style="color:' + B.dim + ';">{field/detail}</span></p></div>',
        datasets: [{ type: 'serviceDataset', name: 'main', dataSource: { type: 'arcadeDataSource', itemId: src.itemId }, groupByFields: [], orderByFields: [], statisticDefinitions: [], outFields: ['*'], returnDistinctValues: false, allowSourceDownload: false, allowSummaryDownload: false, maxFeatures: 100 }] });
      return id; };
    var alertsW = list(asrc, 'NEEDS ATTENTION', '#F0444C', 'Nothing needs attention right now.');
    var activityW = list(lsrc, 'LATEST ACTIVITY', B.gold, 'No activity yet.');
    var mapW = null;
    if (mapId) { mapW = uid(); W.push({ id: mapW, dashboardItemType: 'widget', name: 'Map', title: 'COUNTY OPERATIONS MAP', noDataState: {}, noFilterState: {}, focusModeEnabled: false, type: 'mapWidget', flashRepeats: 3, itemId: mapId, linkedMapWidgetIds: [], mapTools: [{ type: 'legendTool' }, { type: 'layerVisibilityTool' }, { type: 'searchTool' }], showMeasureTool: false, showNavigation: true, showPanRotate: false, showLocate: false, showCompass: false, showPopup: true, scalebarStyle: 'none', editingEnabled: false, trackedFeatureRadius: 60, selectTool: { type: 'selectTool', clickToSelect: false, advanceSketchTools: [] } }); }
    var item = function (id, w, h) { return { type: 'itemLayoutElement', id: id, width: w, height: h }; };
    var feeds = { type: 'stackLayoutElement', orientation: 'row', id: uid(), width: mapW ? 0.36 : 1, height: 1, elements: [item(alertsW, 1, 0.58), item(activityW, 1, 0.42)] };
    var body = { type: 'stackLayoutElement', orientation: 'col', id: uid(), width: 1, height: 0.86, elements: mapW ? [item(mapW, 0.64, 1), feeds] : [feeds] };
    var layout = { type: 'dockingLayout', rootElement: { type: 'stackLayoutElement', orientation: 'row', id: uid(), width: 1, height: 1, elements: [
      { type: 'stackLayoutElement', orientation: 'col', id: uid(), width: 1, height: 0.14, elements: kids.map(function (x) { return item(x, 1 / Math.max(1, kids.length), 1); }) }, body] } };
    var header = brand && brand.header ? JSON.parse(JSON.stringify(brand.header)) : { type: 'header', dashboardItemType: 'panel', textColor: '#FFFFFF', titleTextColor: '#FFFFFF', backgroundColor: B.navy, logoImageURL: B.seal, logoSize: 'small', backgroundImageURL: B.headerImage, backgroundImageSizing: 'fit-height', normalBackgroundImagePlacement: 'left', horizontalBackgroundImagePlacement: 'top', showSignOutMenu: false, subtitlePlacement: 'sameLine', showMargin: false, menuContents: [] };
    header.title = 'COUNTYWIDE OPERATIONS OVERVIEW'; header.subtitle = 'BEACON · Botetourt County Emergency Management';
    return { version: (brand && brand.version) || '5.1.0', authoringApp: 'ArcGIS Dashboards', authoringAppVersion: (brand && brand.version) || '5.1.0', maxPaginationRecords: 50000, maxChartRecords: 10000, timeZone: 'system',
      theme: (brand && brand.theme && brand.themeFile) ? brand.theme : { id: 'dark', type: 'builtIn' }, arcadeDataSourceItems: arc, elementMappings: {}, desktopView: { type: 'desktop', settings: { allowElementResizing: false, allowReset: false }, layout: layout, widgets: W, header: header } };
  };
  // builds from the staff views the module builds made; shared with the EM group only (it shows restricted counts, never names)
  N.buildOverview = async function () {
    var mods = [];
    for (var mk of N.ORDER) {
      var it = await find(N.viewName(mk), 'Feature Service'); if (!it) continue;
      var info = await A.req(it.url.replace(/\/$/, ''), {}), ids = {}; (info.layers || []).concat(info.tables || []).forEach(function (x) { ids[x.name] = x.id; });
      mods.push({ mk: mk, viewId: it.id, ids: ids, url: it.url.replace(/\/$/, '') });
    }
    if (!mods.length) throw new Error('build the module apps first');
    var brand = await N.brand();
    var map = await upsert(N.OVERVIEW_MAP_TITLE, 'Web Map', N.overviewMap(mods), { tags: 'BEACON,Emergency Management,EM Ops,Overview', snippet: 'Flood watch points, responder check-in locations and county resources on one map (no personal information).', extent: '-80.2,37.3,-79.4,37.85' });
    var dash = await upsert(N.OVERVIEW_TITLE, 'Dashboard', N.overviewDash(mods, brand, map.id), { tags: 'BEACON,Emergency Management,EM Ops,Overview', snippet: 'Key numbers from every BEACON ArcGIS module on one screen (counts only, no names).', typeKeywords: 'Dashboard,Operations Dashboard,ArcGIS Dashboards' });
    await putTheme(dash, brand);
    var gs = await myGroups(), want = gs.filter(function (g) { return EM.some(function (re) { return re.test(g.title); }); }).map(function (g) { return g.id; });
    for (var x of [map, dash]) { await share(x, want); await protect(x).catch(function () {}); }
    return { id: dash.id, modules: mods.length, made: dash.made };
  };

  // ---------- public add-only views for the no-login Survey123 forms ----------
  // anyone with the link can add a row; nobody can read, change or delete (Create only, shared with Everyone)
  N.PUBLIC_VIEWS = { checkins: 'BEACON_Public_Checkin', podledger: 'BEACON_Public_POD_Tally', volunteers: 'BEACON_Public_Volunteer_Signup' };
  N.publicView = async function (lk) {
    var l = OPS.LAYERS[lk], s = OPS.svc[l.svc], name = N.PUBLIC_VIEWS[lk]; if (!name) throw new Error('no public view for ' + lk);
    var it = await find(name, 'Feature Service');
    if (!it) {
      var r = await A.req(P('/content/users/' + A.user.username + '/createService'), { createParameters: { name: name, isView: true, sourceSchemaChangesAllowed: true, isUpdatableView: true, capabilities: 'Create', spatialReference: { wkid: 4326 } }, outputType: 'featureService', isView: true, tags: 'BEACON,Emergency Management,Public,Survey123', snippet: 'Public add-only view for the ' + l.title + ' Survey123 form. Anyone can add; nobody can read.' }, true);
      if (!r.success) throw new Error('could not create ' + name);
      it = { id: r.itemId, url: r.serviceurl || r.encodedServiceURL, owner: A.user.username }; await sleep(1500);
    }
    var url = it.url.replace(/\/$/, ''), info = await A.req(url, {}), have = (info.layers || []).concat(info.tables || []);
    if (!have.length) {
      var srcName = decodeURIComponent(s.url.match(/services\/([^/]+)\/FeatureServer/)[1]), si = await A.req(s.url + '/' + s.ids[l.name], {});
      var d = { id: 0, name: l.name, type: si.type, displayField: si.displayField, description: l.title + ' (public, add only)', adminLayerInfo: { viewLayerDefinition: { sourceServiceName: srcName, sourceLayerId: s.ids[l.name], sourceLayerFields: '*' } } };
      if (si.geometryType) { d.geometryType = si.geometryType; d.drawingInfo = si.drawingInfo; }
      var a = await A.req(admin(url) + '/addToDefinition', { addToDefinition: si.type === 'Table' ? { tables: [d] } : { layers: [d] } }, true); if (a.success === false) throw new Error('could not add the layer to ' + name);
    }
    if ((info.capabilities || '') !== 'Create') await A.req(admin(url) + '/updateDefinition', { updateDefinition: { capabilities: 'Create' } }, true);
    var full = await A.req(P('/content/items/' + it.id), {});
    if (full.access !== 'public') await A.req(P('/content/users/' + (full.owner || A.user.username) + '/items/' + it.id + '/share'), { everyone: true, org: true, groups: '' }, true);
    await protect({ id: it.id }).catch(function () {});
    // check from outside: an anonymous query must be refused
    var anon = await fetch(url + '/0/query?where=1%3D1&outFields=*&f=json').then(function (x) { return x.json(); }).catch(function () { return {}; });
    if (!anon.error) throw new Error(name + ' answered an anonymous query; it must be add-only');
    return { id: it.id, url: url };
  };

  // ---------- Setup card ----------
  N.panel = function (canPub) {
    var rec = CP.store.prefs().nativeApps || {};
    var rows = N.ORDER.map(function (mk) {
      var m = N.MODULES[mk], r = rec[mk];
      var links = r ? ' <a href="' + A.portal + '/apps/dashboards/' + r.dash + '" target="_blank" rel="noopener">dashboard</a> · <a href="' + A.portal + '/apps/mapviewer/index.html?webmap=' + r.map + '" target="_blank" rel="noopener">map</a>' : '';
      return '<div class="hcrow ' + (r ? 'ok' : 'mid') + '">' + I(r ? 'check' : 'clock') + '<div style="flex:1"><div><b>' + E(m.title) + '</b>' + links + '</div><div class="dim" style="font-size:12.5px">' + E(m.blurb) + '</div></div><button class="btn sm" data-act="nativeBuild" data-a="' + mk + '"' + (canPub ? '' : ' disabled') + '>' + I('build') + (r ? 'Update' : 'Build') + '</button></div>';
    }).join('');
    return '<div class="card" style="margin-top:14px;border-left:4px solid var(--gold)"><h3>' + I('dash') + 'ArcGIS apps (alongside EM Ops)<span class="x"><button class="btn sm pri" data-act="nativeBuild" data-a="all"' + (canPub ? '' : ' disabled') + '>' + I('play') + 'Build all</button></span></h3>'
      + '<p class="dim" style="margin-top:0">Plain ArcGIS versions of each tool on the same layers: drop-down lists, a staff view with no deletes, a staff map with Field Maps forms, and a BEACON-branded dashboard. EM Ops keeps working. Public no-login entry forms are made in Survey123: ' + N.PUBLIC.map(function (x) { return E(x[0]); }).join(', ') + '.</p>'
      + '<div class="hcrow ' + (rec._overview ? 'ok' : 'mid') + '">' + I(rec._overview ? 'check' : 'clock') + '<div style="flex:1"><div><b>Countywide Operations Overview</b>' + (rec._overview ? ' <a href="' + A.portal + '/apps/dashboards/' + rec._overview + '" target="_blank" rel="noopener">dashboard</a>' : '') + '</div><div class="dim" style="font-size:12.5px">Key numbers from every module on one screen (counts only). EOC wall or Apple TV.</div></div><button class="btn sm" data-act="nativeOverview"' + (canPub ? '' : ' disabled') + '>' + I('build') + (rec._overview ? 'Update' : 'Build') + '</button></div>'
      + '<div id="nativeLog" class="mono" style="font-size:12.5px;white-space:pre-wrap;margin-bottom:8px">' + E(OPS._nativeLog || '') + '</div><div class="hc">' + rows + '</div></div>';
  };
  OPS.act.nativeOverview = async function () {
    try { var r = await N.buildOverview(); var rec = CP.store.prefs().nativeApps || {}; rec._overview = r.id; CP.store.setPref('nativeApps', rec); OPS._nativeLog = '✓ Overview: ' + r.modules + ' modules, dashboard ' + (r.made ? 'created' : 'updated'); U.toast('Overview dashboard ready', 'ok', 5000); }
    catch (e) { OPS._nativeLog = '✗ Overview: ' + OPS.errText(e); }
    OPS.repaint();
  };
  OPS.act.nativeBuild = async function (which) {
    var out = [], box = function () { return document.getElementById('nativeLog'); };
    var log = function () { OPS._nativeLog = out.join('\n'); var b = box(); if (b) b.textContent = OPS._nativeLog; };
    await OPS.findServices();
    for (var mk of which === 'all' ? N.ORDER : [which]) {
      out.push('… ' + N.MODULES[mk].title); log(); var at = out.length - 1;
      try { var r = await N.build(mk, function (t) { out[at] = '… ' + t; log(); }); out[at] = '✓ ' + N.MODULES[mk].title + ': ' + r; }
      catch (e) { console.warn(mk, e); out[at] = '✗ ' + N.MODULES[mk].title + ': ' + OPS.errText(e); }
      log();
    }
    OPS.repaint(); U.toast('ArcGIS apps: done', 'ok', 5000);
  };
})(window.CP);

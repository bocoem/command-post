/* STORM FOLLOW-UPS — the ArcGIS side (Daniel, Dec 3: "make those followups live in arc… do an experience builder").
   Pure builders (no network) for:
   - two staff web maps, each with open / done layers on the staff view, pop-ups, and a Map Viewer form whose calculated
     fields keep the running log, who changed it and when (the Edit widget honours the map's form: layerHonorMode WEBMAP)
   - the Experience Builder app "BEACON Storm Follow-ups": Building Official page and House checks page, each a list of
     open items, the map, and an Edit panel. EM Operations / Stormwatch Responder header pattern (seal, title, menu, topo art).
   ops/followups.js creates or refreshes the items. Tests: node ops/test-followups.mjs */
(function (root) {
  'use strict';
  var X = {};
  var PORTAL = 'https://botetourt.maps.arcgis.com', WEB = 'https://beacon-web.dmurray-5fa.workers.dev/';
  X.TITLE = 'BEACON Storm Follow-ups';
  X.MAP_TITLES = { bo: 'BEACON Storm Follow-ups - Building Official (staff map)', hc: 'BEACON Storm Follow-ups - House checks (staff map)' };
  X.LAYER = { boOpen: 'fu_bo_open', boDone: 'fu_bo_done', hcOpen: 'fu_hc_open', hcDone: 'fu_hc_done' };
  X.WHERE = {
    boOpen: "(bo_followup = 'yes' AND fu_status IS NULL) OR fu_status IN ('Requested', 'Assigned')",
    boDone: "fu_status IN ('Completed', 'Not needed')",
    hcOpen: "hc_status IS NULL OR hc_status IN ('New', 'Needs recheck', 'Referred')",
    hcDone: "hc_status IN ('Rechecked', 'Handled', 'Closed')"
  };
  var EXT = { xmin: -8925000, ymin: 4490000, xmax: -8835000, ymax: 4545000, spatialReference: { wkid: 102100 } };

  // ---------- Arcade ----------
  var WHO = "var u = GetUser($layer);\nreturn IIf(IsEmpty(u), '', DefaultValue(u.fullName, u.username));";
  function logExpr(track, logField) {
    // track: [[field, label, kind]] kind: 'v' value, 'n' note, 'd' date
    // write $feature.<field> out in full: the form only re-runs a calculation when a field it names that way changes
    return 'var parts = [];\n' +
      track.map(function (t) {
        var a = '$feature.' + t[0], b = '$originalFeature.' + t[0];
        if (t[2] === 'n') return 'if (!IsEmpty(' + a + ') && ' + a + ' != ' + b + ') { Push(parts, \'Note: \' + ' + a + ') }';
        if (t[2] === 'd') return 'if (' + a + ' != ' + b + ') { Push(parts, \'' + t[1] + ' \' + IIf(IsEmpty(' + a + '), \'cleared\', Text(' + a + ', \'MMM D h:mm A\'))) }';
        return 'if (' + a + ' != ' + b + ') { Push(parts, \'' + t[1] + ' \' + DefaultValue(' + a + ', \'(cleared)\')) }';
      }).join('\n') +
      "\nvar o = $originalFeature;\nif (Count(parts) == 0) { return o." + logField + " }\n" +
      "var u = GetUser($layer);\nvar who = IIf(IsEmpty(u), 'staff', DefaultValue(u.fullName, u.username));\n" +
      "var line = '[' + Text(Now(), 'MMM D h:mm A') + ' · ' + who + '] ' + Concatenate(parts, '; ');\n" +
      "var out = IIf(IsEmpty(o." + logField + "), line, o." + logField + " + TextFormatting.NewLine + line);\n" +
      "return Right(out, 8000);";
  }
  X.arcade = {
    boAssignedDate: "if (!IsEmpty($feature.fu_assigned) && $feature.fu_assigned != $originalFeature.fu_assigned) { return Now() }\nif ($feature.fu_status == 'Assigned' && $originalFeature.fu_status != 'Assigned') { return Now() }\nreturn $originalFeature.fu_assigned_date;",
    boDoneDate: "var s = $feature.fu_status;\nif (s == 'Completed' || s == 'Not needed') { if ($originalFeature.fu_status != s) { return Now() } return $originalFeature.fu_done_date }\nreturn null;",
    boLog: logExpr([['fu_status', 'Status:', 'v'], ['fu_assigned', 'Assigned to', 'v'], ['fu_notes', '', 'n']], 'fu_log'),
    hcLog: logExpr([['hc_status', 'Status:', 'v'], ['hc_assigned', 'Assigned to', 'v'], ['hc_referred_to', 'Referred to', 'v'], ['hc_recheck_due', 'Recheck by', 'd'], ['hc_notes', '', 'n']], 'hc_log'),
    boStatusLabel: "IIf(IsEmpty($feature.fu_status), 'New request', $feature.fu_status)",
    hcStatusLabel: "IIf(IsEmpty($feature.hc_status), 'New', $feature.hc_status)",
    hcSuggested: "var t = $feature.CreationDate; var ty = DefaultValue($feature.type, '');\n" +
      "if (!IsEmpty($feature.hc_recheck_due)) { return 'Recheck by ' + Text($feature.hc_recheck_due, 'ddd MMM D h:mm A') }\n" +
      "if (Find('12 Hours', ty) > -1) { return 'Suggested recheck by ' + Text(DateAdd(t, 12, 'hours'), 'ddd MMM D h:mm A') }\n" +
      "if (Find('24 Hours', ty) > -1) { return 'Suggested recheck by ' + Text(DateAdd(t, 24, 'hours'), 'ddd MMM D h:mm A') }\n" +
      "if (Find('Needs Attention', ty) > -1 || Find('Needs Evacuation', ty) > -1) { return 'Needs attention now' }\n" +
      "if ($feature.hc_recheck_needed == 'yes') { return 'Responder asked for another check' }\nreturn 'No recheck needed';",
    hcOthers: function (viewId) {
      return "var fs = FeatureSetByPortalItem(Portal('" + PORTAL + "'), '" + viewId + "', 0, ['globalid', 'CreationDate', 'type', 'hc_status', 'responderteam_name'], false);\n" +
        "var near = OrderBy(Intersects(fs, BufferGeodetic($feature, 40, 'meters')), 'CreationDate DESC');\nvar out = [];\n" +
        "for (var f in near) { if (f.globalid == $feature.globalid) { continue }\n" +
        "  Push(out, Text(f.CreationDate, 'MMM D h:mm A') + ': ' + DefaultValue(f.type, '') + ' (' + DefaultValue(f.hc_status, 'New') + ')' + IIf(IsEmpty(f.responderteam_name), '', ', ' + f.responderteam_name)) }\n" +
        "return IIf(Count(out) == 0, 'No other checks at this address', Concatenate(out, TextFormatting.NewLine));";
    }
  };

  // ---------- forms (Map Viewer / Field Maps form JSON) ----------
  var RO = 'expr/system/false'; // the name Map Viewer uses for 'Editable' switched off (a custom name reads as a condition)
  function fld(name, label, o) {
    o = o || {}; var e = { type: 'field', fieldName: name, label: label };
    if (o.desc) e.description = o.desc;
    if (o.ro) e.editableExpression = RO;
    if (o.calc) { e.valueExpression = o.calc; e.editableExpression = RO; } // calculated fields must be read-only or the form ignores the calculation
    if (o.req) e.requiredExpression = o.req;
    if (o.vis) e.visibilityExpression = o.vis;
    e.inputType = o.input || { type: 'text-box', maxLength: 255, minLength: 0 };
    return e;
  }
  var AREA = function (n) { return { type: 'text-area', maxLength: n || 2000, minLength: 0 }; };
  var COMBO = { type: 'combo-box', showNoValueOption: true, noValueOptionLabel: 'New (not set yet)' };
  var DT = { type: 'datetime-picker', includeTime: true };
  function group(label, els, open) { return { type: 'group', label: label, initialState: open === false ? 'collapsed' : 'expanded', formElements: els }; }
  X.formBo = function () {
    return { title: '{type}: Building Official follow-up', description: 'Set the status, who it is assigned to, and a note. The log and dates fill in by themselves when you save.',
      formElements: [
        group('Follow-up', [
          fld('fu_status', 'Status', { input: COMBO, desc: 'Blank = new request. Assigned → Completed (or Not needed).' }),
          fld('fu_assigned', 'Assigned to', { input: Object.assign({}, COMBO, { noValueOptionLabel: 'Not assigned' }), req: 'expr/fu-bo-need-who', desc: 'Required once it is Assigned.' }),
          fld('fu_notes', 'Note', { input: AREA(2000), req: 'expr/fu-bo-need-note', desc: 'Required for Not needed. Each new note is added to the log.' })
        ]),
        group('What the responder asked', [
          fld('bo_request', 'What should the Building Official look at?', { ro: 1, input: AREA(1000) }),
          fld('comments', 'Comments', { ro: 1, input: AREA(1000) }),
          fld('name', 'Responder', { ro: 1 }), fld('phone_contact', 'Responder phone', { ro: 1 })
        ]),
        group('Log', [
          fld('fu_log', 'Log', { calc: 'expr/fu-bo-log', input: AREA(8000) }),
          fld('fu_assigned_date', 'Assigned on', { calc: 'expr/fu-bo-assigned', input: DT }),
          fld('fu_done_date', 'Completed on', { calc: 'expr/fu-bo-done', input: DT }),
          fld('fu_updated', 'Last updated', { calc: 'expr/fu-now', input: DT }),
          fld('fu_by', 'Last updated by', { calc: 'expr/fu-who' })
        ], false)
      ],
      expressionInfos: [
        { name: RO, title: 'Read only', expression: 'false', returnType: 'boolean' },
        { name: 'expr/fu-now', title: 'Now', expression: 'Now()', returnType: 'date' },
        { name: 'expr/fu-who', title: 'Signed-in user', expression: WHO, returnType: 'string' },
        { name: 'expr/fu-bo-log', title: 'Log', expression: X.arcade.boLog, returnType: 'string' },
        { name: 'expr/fu-bo-need-who', title: 'Assigned needs a name', expression: "$feature.fu_status == 'Assigned'", returnType: 'boolean' },
        { name: 'expr/fu-bo-need-note', title: 'Not needed needs a note', expression: "$feature.fu_status == 'Not needed' && $feature.fu_notes == $originalFeature.fu_notes", returnType: 'boolean' },
        { name: 'expr/fu-bo-assigned', title: 'Assigned on', expression: X.arcade.boAssignedDate, returnType: 'date' },
        { name: 'expr/fu-bo-done', title: 'Completed on', expression: X.arcade.boDoneDate, returnType: 'date' }
      ], preserveFieldValuesWhenHidden: true };
  };
  X.formHc = function () {
    return { title: '{type}: house check', description: 'Set the status, who is assigned, when to recheck, and a note. The log fills in by themselves when you save. Contains personal information.',
      formElements: [
        group('Status', [
          fld('hc_status', 'Status', { input: Object.assign({}, COMBO, { noValueOptionLabel: 'New' }), desc: 'Needs recheck, Rechecked (a newer check was done), Handled, Referred or Closed.' }),
          fld('hc_assigned', 'Assigned to', { input: Object.assign({}, COMBO, { noValueOptionLabel: 'Not assigned' }), req: 'expr/fu-hc-recheck', desc: 'Who does the recheck. Required for Needs recheck.' }),
          fld('hc_recheck_due', 'Recheck by', { input: DT, req: 'expr/fu-hc-recheck', vis: 'expr/fu-hc-recheck', desc: 'Required for Needs recheck.' }),
          fld('hc_referred_to', 'Referred to', { input: Object.assign({}, COMBO, { noValueOptionLabel: 'Not referred' }), req: 'expr/fu-hc-referred', vis: 'expr/fu-hc-referred' }),
          fld('hc_notes', 'Note', { input: AREA(2000), req: 'expr/fu-hc-need-note', desc: 'Required when it is Referred, Handled or Closed. Each new note is added to the log.' })
        ]),
        group('What the responder found', [
          fld('type', 'Result', { ro: 1 }), fld('resident_name', 'Resident', { ro: 1 }), fld('resident_phone_number', 'Phone', { ro: 1 }),
          fld('number_of_residents_at_this_add', 'Residents at this address', { ro: 1 }), fld('comments', 'Comments', { ro: 1, input: AREA(1000) }),
          fld('responderteam_name', 'Checked by', { ro: 1 }), fld('hc_recheck', 'Responder says this is a recheck', { ro: 1 }), fld('hc_recheck_needed', 'Responder says it needs another check', { ro: 1 })
        ]),
        group('Log', [
          fld('hc_log', 'Log', { calc: 'expr/fu-hc-log', input: AREA(8000) }),
          fld('hc_updated', 'Last updated', { calc: 'expr/fu-now', input: DT }),
          fld('hc_by', 'Last updated by', { calc: 'expr/fu-who' })
        ], false)
      ],
      expressionInfos: [
        { name: RO, title: 'Read only', expression: 'false', returnType: 'boolean' },
        { name: 'expr/fu-now', title: 'Now', expression: 'Now()', returnType: 'date' },
        { name: 'expr/fu-who', title: 'Signed-in user', expression: WHO, returnType: 'string' },
        { name: 'expr/fu-hc-log', title: 'Log', expression: X.arcade.hcLog, returnType: 'string' },
        { name: 'expr/fu-hc-recheck', title: 'Needs recheck', expression: "$feature.hc_status == 'Needs recheck'", returnType: 'boolean' },
        { name: 'expr/fu-hc-referred', title: 'Referred', expression: "$feature.hc_status == 'Referred'", returnType: 'boolean' },
        { name: 'expr/fu-hc-need-note', title: 'Closing needs a note', expression: "Includes(['Referred', 'Handled', 'Closed'], $feature.hc_status) && $feature.hc_status != $originalFeature.hc_status && $feature.hc_notes == $originalFeature.hc_notes", returnType: 'boolean' }
      ], preserveFieldValuesWhenHidden: true };
  };

  // ---------- pop-ups and symbols ----------
  function fi(n, l, date) { var f = { fieldName: n, label: l, visible: true }; if (date) f.format = { dateFormat: 'shortDateShortTime', digitSeparator: false }; return f; }
  X.popupBo = function () {
    return { title: '{type}: Building Official', expressionInfos: [{ name: 'st', title: 'Status', expression: X.arcade.boStatusLabel, returnType: 'string' }],
      fieldInfos: [{ fieldName: 'expression/st', label: 'Status', visible: true }, fi('fu_assigned', 'Assigned to'), fi('bo_request', 'Asked to look at'), fi('comments', 'Comments'), fi('name', 'Responder'), fi('phone_contact', 'Responder phone'), fi('CreationDate', 'Reported', 1), fi('fu_assigned_date', 'Assigned on', 1), fi('fu_done_date', 'Completed on', 1), fi('fu_notes', 'Latest note'), fi('fu_log', 'Log')],
      popupElements: [{ type: 'fields' }, { type: 'attachments', displayType: 'auto' }], showAttachments: true };
  };
  X.popupHc = function (viewId) {
    return { title: '{type}: house check', expressionInfos: [{ name: 'st', title: 'Status', expression: X.arcade.hcStatusLabel, returnType: 'string' }, { name: 'due', title: 'Recheck', expression: X.arcade.hcSuggested, returnType: 'string' }, { name: 'others', title: 'Other checks at this address', expression: X.arcade.hcOthers(viewId), returnType: 'string' }],
      fieldInfos: [{ fieldName: 'expression/st', label: 'Status', visible: true }, { fieldName: 'expression/due', label: 'Recheck', visible: true }, fi('hc_assigned', 'Assigned to'), fi('hc_referred_to', 'Referred to'), fi('resident_name', 'Resident'), fi('resident_phone_number', 'Phone'), fi('number_of_residents_at_this_add', 'Residents'), fi('comments', 'Comments'), fi('responderteam_name', 'Checked by'), fi('CreationDate', 'Checked', 1), fi('hc_recheck', 'Responder: recheck?'), fi('hc_recheck_needed', 'Responder: check again?'), fi('hc_notes', 'Latest note'), { fieldName: 'expression/others', label: 'Other checks at this address', visible: true }, fi('hc_log', 'Log')],
      popupElements: [{ type: 'fields' }], showAttachments: false };
  };
  function sms(rgb, size, style) { return { type: 'esriSMS', style: style || 'esriSMSCircle', color: rgb.concat([255]), size: size || 12, outline: { type: 'esriSLS', style: 'esriSLSSolid', color: [255, 255, 255, 255], width: 1.5 } }; }
  function uv(expr, title, vals) { return { type: 'uniqueValue', valueExpression: expr, valueExpressionTitle: title, defaultSymbol: sms([140, 150, 160]), defaultLabel: 'Other', uniqueValueInfos: vals.map(function (v) { return { value: v[0], label: v[0], symbol: sms(v[1], v[2] || 13, v[3]) }; }) }; }
  X.renderer = {
    boOpen: uv(X.arcade.boStatusLabel, 'Status', [['New request', [208, 33, 41], 15], ['Requested', [208, 33, 41], 15], ['Assigned', [253, 184, 51], 14]]),
    done: { type: 'simple', symbol: sms([120, 132, 145], 10) },
    hcOpen: uv(X.arcade.hcStatusLabel, 'Status', [['New', [208, 33, 41], 15], ['Needs recheck', [253, 184, 51], 15], ['Referred', [46, 49, 146], 13]])
  };

  // ---------- web maps ----------
  function lyr(id, title, view, where, rend, popup, form, vis) {
    return { id: id, title: title, url: view.url + '/0', itemId: view.id, layerType: 'ArcGISFeatureLayer', visibility: vis !== false, opacity: 1,
      layerDefinition: { definitionExpression: where, drawingInfo: { renderer: rend } }, popupInfo: popup, formInfo: form, disablePopup: false };
  }
  function basemap() {
    return { title: 'Imagery Hybrid', baseMapLayers: [
      { id: 'imagery', title: 'World Imagery', url: 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer', layerType: 'ArcGISTiledMapServiceLayer', visibility: true, opacity: 1 },
      { id: 'roads', title: 'Roads and places', url: 'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer', layerType: 'ArcGISTiledMapServiceLayer', visibility: true, opacity: 1, isReference: true },
      { id: 'labels', title: 'Labels', url: 'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer', layerType: 'ArcGISTiledMapServiceLayer', visibility: true, opacity: 1, isReference: true }] };
  }
  X.mapBo = function (view) {
    return { operationalLayers: [
      lyr(X.LAYER.boDone, 'Building Official: done', view, X.WHERE.boDone, X.renderer.done, X.popupBo(), X.formBo(), false),
      lyr(X.LAYER.boOpen, 'Building Official: open', view, X.WHERE.boOpen, X.renderer.boOpen, X.popupBo(), X.formBo())
    ], baseMap: basemap(), initialState: { viewpoint: { targetGeometry: EXT } }, spatialReference: { wkid: 102100, latestWkid: 3857 }, authoringApp: 'BEACON EM Ops', authoringAppVersion: '1', version: '2.31' };
  };
  X.mapHc = function (view) {
    return { operationalLayers: [
      lyr(X.LAYER.hcDone, 'House checks: handled / closed', view, X.WHERE.hcDone, X.renderer.done, X.popupHc(view.id), X.formHc(), false),
      lyr(X.LAYER.hcOpen, 'House checks: open', view, X.WHERE.hcOpen, X.renderer.hcOpen, X.popupHc(view.id), X.formHc())
    ], baseMap: basemap(), initialState: { viewpoint: { targetGeometry: EXT } }, spatialReference: { wkid: 102100, latestWkid: 3857 }, authoringApp: 'BEACON EM Ops', authoringAppVersion: '1', version: '2.31' };
  };

  // Map Viewer rejects a text box whose max length is longer than the field: clamp to the layer's real field lengths
  X.fitForm = function (form, fields) {
    var len = {}; (fields || []).forEach(function (f) { if (f.type === 'esriFieldTypeString') len[f.name] = f.length; });
    (function walk(els) { els.forEach(function (e) { if (e.formElements) return walk(e.formElements); var t = e.inputType; if (t && t.maxLength && len[e.fieldName]) t.maxLength = Math.min(t.maxLength, len[e.fieldName]); }); })(form.formElements);
    return form;
  };
  X.fitMap = function (map, fields) { map.operationalLayers.forEach(function (l) { if (l.formInfo) X.fitForm(l.formInfo, fields); }); return map; };

  // ---------- Experience Builder app ----------
  var V = '1.22.0';
  var seq = 0; function uniq() { seq++; var s = ('00000000' + seq.toString(16)).slice(-8); return s + '_aaaa_bbbb_cccc_' + ('000000000000' + (seq * 7919).toString(16)).slice(-12); }
  function exp(dsid, field, label) {
    var e = { name: '{' + label + '}', parts: [{ type: 'FIELD', exp: '{' + label + '}', dataSourceId: dsid, jimuFieldName: field, isFromRepeatedDataSourceContext: true }] };
    return '<exp data-uniqueid="' + uniq() + '" data-dsid="' + dsid + '" data-expression="' + encodeURIComponent(JSON.stringify(e)) + '">﻿<span contenteditable="false">{' + label + '}</span>﻿</exp>';
  }
  function useDs(dsid, root, fields) { var u = { dataSourceId: dsid, mainDataSourceId: dsid, rootDataSourceId: root }; if (fields) u.fields = fields; return u; }
  function img(id, label, url, alt, scale, link) {
    return { uri: 'widgets/common/image/', version: V, label: label, id: id, config: { functionConfig: { altText: alt || '', toolTip: '', linkParam: link || {}, scale: scale || 'Fit', imageParam: { url: url, originalUrl: url, imgSourceType: 'BY_URL' }, imageDisplayQualityMode: 'ORIGINAL', imgSourceType: '', srcExpression: null }, styleConfig: {} } };
  }
  function text(id, label, html, extra) { var w = { uri: 'widgets/common/text/', version: V, label: label, id: id, config: { text: html, style: { verticalAlign: 'start', wrap: true, overflow: 'auto', padding: 'p-1' } }, useDataSources: [] }; return Object.assign(w, extra || {}); }
  function cell(wid, bbox, lock) { return { type: 'WIDGET', widgetId: wid, bbox: bbox, setting: Object.assign({ autoProps: { left: false, right: true, top: false, bottom: true }, vCenter: false, hCenter: false }, lock ? { lockParent: true } : {}), isPending: false }; }
  function fixed(id, cells, label) { var c = {}, o = []; cells.forEach(function (x, i) { c[String(i)] = x; o.push(String(i)); }); return { id: id, type: 'FIXED', content: c, order: o, label: label || 'Fixed' }; }
  var CARD = { cardSize: { LARGE: { width: 360, height: 92 }, MEDIUM: { width: 300, height: 104 }, SMALL: { width: 360, height: 104 } } };
  function listCfg(searchHint, sorts) {
    return { maxItems: 500, space: 6, itemsPerPage: 20, isItemStyleConfirm: true, isInitialed: true, pageStyle: 'SCROLL', itemStyle: 'STYLE6', hoverType: 'HOVER0', selectedStyle: 'STYLE0', differentOddEven: false, scrollBarOpen: true, direction: 'VERTICAL', alignType: 'CENTER', scrollStep: 2,
      cardConfigs: {
        HOVER: Object.assign({ enable: false, backgroundStyle: { border: { type: 'solid', color: '#FDB833', width: '1px' } }, listLayout: 'Auto' }, CARD),
        SELECTED: Object.assign({ backgroundStyle: { border: { type: 'solid', color: '#FDB833', width: '3px' }, background: { color: 'rgba(253,184,51,0.15)', fillType: 'fit', image: { url: '' } } }, selectionMode: 'SINGLE', listLayout: 'Auto' }, CARD),
        DEFAULT: Object.assign({ enable: true, backgroundStyle: { border: { type: 'solid', color: '#24405f', width: '1px' }, background: { color: '#132a42', fillType: 'fit', image: { url: '' } } }, listLayout: 'Custom' }, CARD)
      },
      style: { id: 'default' }, isCheckEmptyTemplate: false, filters: null, isShowAutoRefresh: true, searchOpen: false, filterOpen: false, navigatorOpen: false, sortOpen: true, showSelectedOnlyOpen: false, searchHint: searchHint, showClearSelected: true, lockItemRatio: false, layoutType: 'ROW', keepAspectRatio: false, sqlExprObj: null, sortFields: null, sorts: sorts, noDataMessage: 'Nothing open right now.' };
  }
  function editCfg(layers, note) {
    return { layersConfig: layers.map(function (l) { return { id: l.ds, name: l.name, layerId: l.layer, useDataSource: useDs(l.ds, l.root), addRecords: false, deleteRecords: false, updateRecords: true, updateAttributes: true, updateGeometries: false, showFields: [], groupedFields: [], layerHonorMode: 'WEBMAP' }; }),
      editMode: 'ATTRIBUTE', description: '', noDataMessage: note, selfSnapping: false, featureSnapping: false, tooltip: true, templateFilter: true, relatedRecords: false };
  }
  function mapW(id, label, ds) { return { uri: 'widgets/arcgis/arcgis-map/', version: V, label: label, id: id, config: { isUseCustomMapState: false, initialMapDataSourceID: ds, disablePopUp: false, selectionHighlightColor: '#FDB833', initialMapState: null, toolConfig: { canZoom: true, canHome: true, canSearch: true, canNavigation: true, canBaseMap: true, canSelect: false, canSelectState: false, canLayers: true, canLegend: true } }, useDataSources: [{ dataSourceId: ds, mainDataSourceId: ds }], enableDataAction: false }; }

  // maps: { bo: itemId, hc: itemId }
  X.app = function (maps) {
    seq = 0;
    var W = {}, L = {}, add = function (w) { W[w.id] = w; return w.id; };
    var dsBo = 'dataSource_1', dsHc = 'dataSource_2', boO = dsBo + '-' + X.LAYER.boOpen, boD = dsBo + '-' + X.LAYER.boDone, hcO = dsHc + '-' + X.LAYER.hcOpen, hcD = dsHc + '-' + X.LAYER.hcDone;
    // header
    add(img('widget_1', 'Seal', WEB + 'seal.png', 'Botetourt County Emergency Management seal'));
    add(text('widget_2', 'Title', '<p style="margin:0"><span style="font-size: 10px; letter-spacing: 2px; color: #FDB833;"><strong>BOTETOURT COUNTY EMERGENCY MANAGEMENT</strong></span></p><p style="margin:0"><span style="font-size: 26px; color: #ffffff;"><strong>STORM </strong></span><span style="font-size: 26px; color: #FDB833;"><strong>FOLLOW-UPS</strong></span></p>'));
    add({ uri: 'widgets/common/menu/', version: V, label: 'Main menu', id: 'widget_3', config: { type: 'nav', vertical: false, menuStyle: 'underline', standard: { textAlign: 'center', gap: '0px', showIcon: false, showText: true } } });
    add(img('widget_4', 'Header art (desktop)', WEB + 'brand/topo/topo_2880x176.jpg', '', 'Fill'));
    add(img('widget_5', 'Header art (phone)', WEB + 'brand/topo/topo_780x200.jpg', '', 'Fill'));
    add(text('widget_6', 'Title (phone)', '<p style="margin:0"><span style="font-size: 9px; letter-spacing: 1.5px; color: #FDB833;"><strong>BOTETOURT COUNTY EM</strong></span></p><p style="margin:0"><span style="font-size: 19px; color: #ffffff;"><strong>STORM </strong></span><span style="font-size: 19px; color: #FDB833;"><strong>FOLLOW-UPS</strong></span></p>'));
    L.layout_h1 = fixed('layout_h1', [cell('widget_4', { left: '0px', top: '0px', width: '100%', height: '100%' }), cell('widget_1', { left: '18px', top: '12px', width: '64px', height: '64px' }), cell('widget_2', { left: '96px', top: '12px', width: '420px', height: '64px' }), cell('widget_3', { left: '52%', top: '22px', width: '46%', height: '44px' })]);
    L.layout_h2 = fixed('layout_h2', [cell('widget_5', { left: '0px', top: '0px', width: '100%', height: '100%' }), cell('widget_1', { left: '8px', top: '6px', width: '48px', height: '48px' }), cell('widget_6', { left: '64px', top: '6px', width: '260px', height: '50px' }), cell('widget_3', { left: '0%', top: '60px', width: '100%', height: '44px' })]);
    L.layout_f = fixed('layout_f', []);

    // one page = intro text, list (with card), map, edit
    function page(p) {
      add(text(p.w + '1', p.label + ' intro', '<p style="margin:0"><span style="font-size: 18px; color: #ffffff;"><strong>' + p.heading + '</strong></span></p><p style="margin:0"><span style="font-size: 13px; color: #A9B8C8;">' + p.intro + '</span></p>'));
      var card = add(text(p.w + '2', p.label + ' card', p.card, { useDataSources: [useDs(p.dsOpen, p.root, p.cardFields)], useDataSourcesEnabled: true }));
      L[p.l + 'c'] = fixed(p.l + 'c', [cell(card, { left: '0%', top: '0%', width: '100%', height: '100%' }, true)], 'Regular');
      W[p.w + '3'] = { uri: 'widgets/common/list/', version: V, label: p.label + ' list', id: p.w + '3', config: listCfg('', p.sorts), layouts: { DEFAULT: { LARGE: p.l + 'c', MEDIUM: p.l + 'c', SMALL: p.l + 'c' } }, useDataSourcesEnabled: true, useDataSources: [useDs(p.dsOpen, p.root, p.listFields)], enableDataAction: false };
      add(mapW(p.w + '4', p.label + ' map', p.root));
      W[p.w + '5'] = { uri: 'widgets/common/edit/', version: V, label: p.label + ' update', id: p.w + '5', config: editCfg(p.edit, p.editNote), useMapWidgetIds: [p.w + '4'], useDataSources: p.edit.map(function (l) { return useDs(l.ds, l.root); }), style: { border: { type: 'solid', color: '#24405f', width: '1px' } } };
      L[p.l] = fixed(p.l, [
        cell(p.w + '1', { left: '0.6%', top: '1%', width: '27%', height: '9%' }),
        cell(p.w + '3', { left: '0.6%', top: '10.5%', width: '27%', height: '88.5%' }),
        cell(p.w + '4', { left: '28.2%', top: '1%', width: '42%', height: '98%' }),
        cell(p.w + '5', { left: '70.8%', top: '1%', width: '28.6%', height: '98%' })
      ]);
      // iPad (MEDIUM): list on the left, map over the update panel on the right
      L[p.l + 'm'] = fixed(p.l + 'm', [
        cell(p.w + '1', { left: '1%', top: '1%', width: '38%', height: '8%' }),
        cell(p.w + '3', { left: '1%', top: '9.5%', width: '38%', height: '89.5%' }),
        cell(p.w + '4', { left: '40%', top: '1%', width: '59%', height: '33%' }),
        cell(p.w + '5', { left: '40%', top: '35%', width: '59%', height: '64%' })
      ]);
      // phone (SMALL): list on top, update panel below; the map stays on the bigger screens (Field Maps on a phone)
      L[p.l + 's'] = fixed(p.l + 's', [
        cell(p.w + '3', { left: '0%', top: '0%', width: '100%', height: '37%' }),
        cell(p.w + '5', { left: '0%', top: '38%', width: '100%', height: '62%' })
      ]);
      return { id: p.id, mode: 'FIT_WINDOW', type: 'NORMAL', layout: { LARGE: p.l, MEDIUM: p.l + 'm', SMALL: p.l + 's' }, isDefault: !!p.def, isVisible: true, label: p.label, header: true, footer: false, bodyBackgroundColor: '#0a1828' };
    }
    var pBo = page({ id: 'page_bo', w: 'widget_1', l: 'layout_bo', label: 'Building Official', def: 1, root: dsBo, dsOpen: boO,
      heading: 'Building Official follow-ups', intro: 'Open requests from the responder storm report form. Pick one, set Assigned → Completed and add a note. Done ones: map layers.',
      card: '<p style="margin:0"><span style="font-size: 15px; color: #ffffff;"><strong>' + exp(boO, 'type', 'type') + '</strong></span><span style="font-size: 12px; color: #FDB833;">  ' + exp(boO, 'fu_status', 'fu_status') + '</span></p><p style="margin:0"><span style="font-size: 13px; color: #EAF0F6;">' + exp(boO, 'bo_request', 'bo_request') + '</span></p><p style="margin:0"><span style="font-size: 11px; color: #A9B8C8;">' + exp(boO, 'CreationDate', 'CreationDate') + ' · ' + exp(boO, 'name', 'name') + ' · ' + exp(boO, 'fu_assigned', 'fu_assigned') + '</span></p>',
      cardFields: ['type', 'fu_status', 'bo_request', 'CreationDate', 'name', 'fu_assigned'], listFields: ['CreationDate', 'fu_status', 'type'],
      sorts: [{ ruleOptionName: 'Newest first', isEditOptionName: false, rule: [{ jimuFieldName: 'CreationDate', order: 'DESC' }] }, { ruleOptionName: 'Oldest first', isEditOptionName: false, rule: [{ jimuFieldName: 'CreationDate', order: 'ASC' }] }, { ruleOptionName: 'Status', isEditOptionName: false, rule: [{ jimuFieldName: 'fu_status', order: 'DESC' }, { jimuFieldName: 'CreationDate', order: 'ASC' }] }],
      edit: [{ ds: boO, root: dsBo, layer: X.LAYER.boOpen, name: 'Building Official: open' }, { ds: boD, root: dsBo, layer: X.LAYER.boDone, name: 'Building Official: done' }],
      editNote: 'Pick a request in the list or on the map to update it.' });
    var pHc = page({ id: 'page_hc', w: 'widget_2', l: 'layout_hc', label: 'House checks', root: dsHc, dsOpen: hcO,
      heading: 'House checks', intro: 'Open checks, newest first. The pop-up lists other checks at the same address. Personal information: don\'t share.',
      card: '<p style="margin:0"><span style="font-size: 15px; color: #ffffff;"><strong>' + exp(hcO, 'type', 'type') + '</strong></span><span style="font-size: 12px; color: #FDB833;">  ' + exp(hcO, 'hc_status', 'hc_status') + '</span></p><p style="margin:0"><span style="font-size: 13px; color: #EAF0F6;">' + exp(hcO, 'resident_name', 'resident_name') + ' · ' + exp(hcO, 'comments', 'comments') + '</span></p><p style="margin:0"><span style="font-size: 11px; color: #A9B8C8;">' + exp(hcO, 'CreationDate', 'CreationDate') + ' · ' + exp(hcO, 'responderteam_name', 'responderteam_name') + ' · recheck by ' + exp(hcO, 'hc_recheck_due', 'hc_recheck_due') + '</span></p>',
      cardFields: ['type', 'hc_status', 'resident_name', 'comments', 'CreationDate', 'responderteam_name', 'hc_recheck_due'], listFields: ['CreationDate', 'hc_status', 'hc_recheck_due', 'type'],
      sorts: [{ ruleOptionName: 'Newest first', isEditOptionName: false, rule: [{ jimuFieldName: 'CreationDate', order: 'DESC' }] }, { ruleOptionName: 'Recheck due', isEditOptionName: false, rule: [{ jimuFieldName: 'hc_recheck_due', order: 'ASC' }] }, { ruleOptionName: 'Result', isEditOptionName: false, rule: [{ jimuFieldName: 'type', order: 'ASC' }] }],
      edit: [{ ds: hcO, root: dsHc, layer: X.LAYER.hcOpen, name: 'House checks: open' }, { ds: hcD, root: dsHc, layer: X.LAYER.hcDone, name: 'House checks: handled / closed' }],
      editNote: 'Pick a house check in the list or on the map to update it.' });

    return {
      pages: { page_bo: pBo, page_hc: pHc }, layouts: L, exbVersion: V, mainSizeMode: 'LARGE', theme: 'themes/abyss/', customTheme: {}, sharedThemeVariables: { header: {}, body: {}, button: {} },
      forBuilderAttributes: { lockLayout: false }, template: 'blankfullscreen', widgets: W, views: {}, sections: {}, dialogs: {}, messageConfigs: {},
      attributes: { title: X.TITLE, portalUrl: PORTAL }, timestamp: Date.now(), mainLocale: 'en',
      dataSources: {
        dataSource_1: { id: dsBo, type: 'WEB_MAP', sourceLabel: X.MAP_TITLES.bo, itemId: maps.bo, portalUrl: PORTAL },
        dataSource_2: { id: dsHc, type: 'WEB_MAP', sourceLabel: X.MAP_TITLES.hc, itemId: maps.hc, portalUrl: PORTAL }
      },
      pageStructure: [{ page_bo: [] }, { page_hc: [] }],
      header: { layout: { LARGE: 'layout_h1', MEDIUM: 'layout_h1', SMALL: 'layout_h2' }, height: { LARGE: 88, MEDIUM: 88, SMALL: '108px' }, sticky: true, backgroundColor: '#0e2033' },
      footer: { layout: {}, height: {} }, widgetsManifest: {}
    };
  };
  X.typeKeywords = ['EXB Experience', 'JavaScript', 'publishVersion:' + V, 'Ready To Use', 'status: Published', 'template:blankfullscreen', 'version:' + V, 'Web Application', 'Web Experience', 'Web Mapping Application', 'Web Page', 'Web Site'];

  if (typeof module !== 'undefined' && module.exports) module.exports = X; else root.FU_APP = X;
})(typeof window !== 'undefined' ? window : this);

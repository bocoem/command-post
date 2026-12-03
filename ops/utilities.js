/* EM OPS — Utility infrastructure reference layers (Setup step).
   Pulls every public utility feature for Botetourt County at full detail (OpenStreetMap + federal archives),
   sorts it into sector layers that all share one schema, and loads it into BOCO_Utility_Infrastructure.
   Re-running refreshes the rows (same service, same item IDs). Reference data only: not for locating. */
(function (root) {
  'use strict';
  var UT = {};
  UT.SERVICE = 'BOCO_Utility_Infrastructure';
  UT.MAP = 'BEACON Utility Infrastructure (staff map)';
  UT.FIPS = '51023';
  UT.COUNTIES = 'https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/USA_Census_Counties/FeatureServer/0';
  UT.OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
  var FED = 'https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/';
  UT.FEDERAL = {
    hifldLines: { url: FED + 'US_Electric_Power_Transmission_Lines/FeatureServer/0', src: 'HIFLD Open Electric Power Transmission Lines (archive)', item: 'd4090758322c4d32a4cd002ffaa0aa12' },
    eiaGas: { url: FED + 'Natural_Gas_Interstate_and_Intrastate_Pipelines_1/FeatureServer/0', src: 'EIA Natural Gas Interstate and Intrastate Pipelines', item: '9833ca6c8103490b8ad145a30f0522ee' },
    eiaPetro: { url: FED + 'Petroleum_Products_Pipelines_1/FeatureServer/0', src: 'EIA Petroleum Products Pipelines', item: 'c745d9f4b81e42f3a54aee7aaa396975' },
    fccCell: { url: FED + 'Cellular_Towers_in_the_United_States/FeatureServer/0', src: 'FCC cellular sites via HIFLD (archive)', item: '84617c4387cb4554bdfe5bdc1ef7d22b' }
  };
  // County layers that stay where they are (live) and are only added to the staff map.
  var CB = 'https://services6.arcgis.com/6h5xc2eGkGuRiFia/arcgis/rest/services/';
  UT.COUNTY = [
    ['Water', 'Water mains (WVWA)', CB + 'Growth_Boundary/FeatureServer/8'],
    ['Water', 'Raw water mains', CB + 'Growth_Boundary/FeatureServer/6'],
    ['Water', 'Sewer gravity mains', CB + 'Growth_Boundary/FeatureServer/14'],
    ['Water', 'Sewer force mains', CB + 'Growth_Boundary/FeatureServer/13'],
    ['Water', 'Private water systems', CB + 'Growth_Boundary/FeatureServer/15'],
    ['Water', 'Hydrants', CB + 'Hydrants/FeatureServer/0'],
    ['Electric', 'Electric service areas', CB + 'Electric_Service_Areas/FeatureServer/0'],
    ['Communications', 'Towers (county)', CB + 'Botco_Current_GIS_gdb/FeatureServer/21'],
    ['Communications', 'Cell towers (county)', CB + 'Botco_Current_GIS_gdb/FeatureServer/22'],
    ['Communications', 'Commercial fiber (2020)', CB + 'BoCo_Commercial_fiber/FeatureServer/2']
  ];

  // One schema for every layer so they can be merged, joined or appended anywhere.
  UT.FIELDS = [
    ['asset_id', 'String', 'Asset ID (source:id)', 120], ['sector', 'String', 'Sector', 40], ['lifeline', 'String', 'Community lifeline', 40],
    ['asset_type', 'String', 'Asset type', 60], ['asset_class', 'String', 'Class', 60], ['name', 'String', 'Name', 200], ['operator', 'String', 'Operator / owner', 150],
    ['voltage_kv', 'String', 'Voltage (kV)', 40], ['max_kv', 'Double', 'Highest voltage (kV)'], ['circuits', 'String', 'Circuits / cables', 20], ['substance', 'String', 'Substance', 40],
    ['location', 'String', 'Overhead / underground', 30], ['structure', 'String', 'Structure', 60], ['height_m', 'Double', 'Height (m)'], ['status', 'String', 'Status', 40],
    ['ref', 'String', 'Reference / call sign', 80], ['source', 'String', 'Source', 120], ['source_id', 'String', 'Source record', 120], ['source_url', 'String', 'Source link', 300],
    ['source_date', 'Date', 'Source date'], ['retrieved', 'Date', 'Retrieved'], ['accuracy', 'String', 'Accuracy', 200], ['notes', 'String', 'Notes', 1000]
  ];
  // id, name, geometry, sector, title (map), group (map)
  UT.LAYERS = [
    { k: 'eLines', name: 'Electric_Lines', g: 'polyline', sector: 'Energy - Electric', title: 'Power lines (transmission, sub-transmission, distribution)', grp: 'Electric' },
    { k: 'eStruct', name: 'Electric_Structures', g: 'point', sector: 'Energy - Electric', title: 'Power towers and poles', grp: 'Electric' },
    { k: 'eSubs', name: 'Electric_Substations', g: 'polygon', sector: 'Energy - Electric', title: 'Substations and plants (footprints)', grp: 'Electric' },
    { k: 'eFac', name: 'Electric_Facilities', g: 'point', sector: 'Energy - Electric', title: 'Substations, transformers, switches, generation (points)', grp: 'Electric' },
    { k: 'pLines', name: 'Pipelines', g: 'polyline', sector: 'Energy - Gas and Liquids', title: 'Pipelines (gas, liquids, water transmission)', grp: 'Gas and pipelines' },
    { k: 'pFac', name: 'Pipeline_Facilities', g: 'point', sector: 'Energy - Gas and Liquids', title: 'Pipeline markers, valves, stations, fuel tanks', grp: 'Gas and pipelines' },
    { k: 'cSites', name: 'Communications_Sites', g: 'point', sector: 'Communications', title: 'Towers, masts, cell sites, exchanges', grp: 'Communications' },
    { k: 'cLines', name: 'Communications_Lines', g: 'polyline', sector: 'Communications', title: 'Telecom lines', grp: 'Communications' },
    { k: 'wFac', name: 'Water_Facilities', g: 'point', sector: 'Water and Wastewater', title: 'Water tanks, plants, pump stations, wells', grp: 'Water' },
    { k: 'fElec', name: 'Federal_Transmission_Lines', g: 'polyline', sector: 'Energy - Electric', title: 'Transmission lines (HIFLD, federal)', grp: 'Federal reference' },
    { k: 'fPipe', name: 'Federal_Pipelines', g: 'polyline', sector: 'Energy - Gas and Liquids', title: 'Gas and petroleum pipelines (EIA, federal)', grp: 'Federal reference' }
  ];
  UT.LIFELINE = { 'Energy - Electric': 'Energy', 'Energy - Gas and Liquids': 'Energy', 'Communications': 'Communications', 'Water and Wastewater': 'Water Systems' };
  UT.ACC = {
    osmOver: 'Traced from aerial imagery by OpenStreetMap volunteers; overhead routes generally within a few meters',
    osmUnder: 'Underground route approximate (volunteer-traced from right-of-way and markers). Not for locating; call 811',
    osmPoint: 'Volunteer-mapped location (OpenStreetMap)',
    hifld: 'National dataset, validated 2015-2022; route approximate',
    eia: 'Small-scale national dataset; route approximate (miles)',
    fcc: 'FCC license location'
  };

  UT.QUERY = function (fips) {
    return '[out:json][timeout:300];area["boundary"="administrative"]["admin_level"="6"]["name"="Botetourt County"]->.a;('
      + 'way["power"~"^(line|minor_line|cable)$"](area.a);'
      + 'node["power"~"^(tower|pole|portal|terminal|catenary_mast)$"](area.a);'
      + 'nwr["power"~"^(substation|plant|generator|transformer|switch|compensator|converter|busbar|bay)$"](area.a);'
      + 'way["man_made"="pipeline"](area.a);'
      + 'nwr["pipeline"~"^(valve|substation|marker|measurement)$"](area.a);'
      + 'node["marker"](area.a);node["man_made"="pipeline_marker"](area.a);'
      + 'nwr["man_made"~"^(mast|tower|communications_tower|water_tower|water_works|wastewater_plant|pumping_station|reservoir_covered|storage_tank|gasometer|water_well|petroleum_well|telephone_office)$"](area.a);'
      + 'nwr["telecom"](area.a);way["communication"="line"](area.a);nwr["office"="telecommunication"]["telecom"](area.a);'
      + ');out geom tags;';
  };

  // ---------- small helpers ----------
  function kvList(v) { return String(v || '').split(/[;,]/).map(function (x) { x = x.trim(); var n = parseFloat(x); return isNaN(n) ? null : n; }).filter(function (n) { return n != null; }); }
  function kvText(v) { return kvList(v).map(function (n) { var k = n >= 1000 ? n / 1000 : n; return String(Math.round(k * 10) / 10); }).join(' / '); }
  function kvMax(v) { var l = kvList(v).map(function (n) { return n >= 1000 ? n / 1000 : n; }); return l.length ? Math.max.apply(null, l) : null; }
  function num(v) { var n = parseFloat(String(v || '').replace(/[^0-9.\-]/g, '')); return isNaN(n) ? null : n; }
  function title(s) { return String(s || '').toLowerCase().replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }); }
  var OPN = [[/american electric power|appalachian power|^aep\b|apco/i, 'Appalachian Power (AEP)'], [/virginia electric|dominion/i, 'Dominion Energy Virginia'], [/craig.?botetourt/i, 'Craig-Botetourt Electric Cooperative'], [/columbia gas trans/i, 'Columbia Gas Transmission'], [/roanoke gas/i, 'Roanoke Gas Company'], [/western virginia water|wvwa/i, 'Western Virginia Water Authority'], [/cellco|verizon/i, 'Verizon Wireless'], [/uscoc|u\.?s\.? cellular/i, 'UScellular'], [/at ?& ?t|new cingular/i, 'AT&T'], [/t-mobile|sprint/i, 'T-Mobile']];
  UT.op = function (s) { s = String(s || '').trim(); if (!s || /^not available$/i.test(s)) return ''; for (var i = 0; i < OPN.length; i++) if (OPN[i][0].test(s)) return OPN[i][1]; return s; };
  function ctr(coords) { var x = 0, y = 0, n = 0; coords.forEach(function (c) { x += c[0]; y += c[1]; n++; }); return n ? [x / n, y / n] : null; }
  function geomOf(e) { return (e.geometry || []).filter(Boolean).map(function (p) { return [p.lon, p.lat]; }); }
  function closed(r) { return r.length > 3 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]; }
  // join open member ways into rings (multipolygon relations)
  function rings(parts) {
    var out = [], open = [];
    parts.forEach(function (p) { if (p.length < 2) return; if (closed(p)) out.push(p); else open.push(p.slice()); });
    while (open.length) {
      var r = open.shift(), grew = true;
      while (!closed(r) && grew) {
        grew = false;
        for (var i = 0; i < open.length; i++) {
          var o = open[i], a = r[r.length - 1], b = r[0], same = function (p, q) { return p[0] === q[0] && p[1] === q[1]; };
          if (same(a, o[0])) r = r.concat(o.slice(1)); else if (same(a, o[o.length - 1])) r = r.concat(o.slice(0, -1).reverse()); else if (same(b, o[o.length - 1])) r = o.concat(r.slice(1)); else if (same(b, o[0])) r = o.slice().reverse().concat(r.slice(1)); else continue;
          open.splice(i, 1); grew = true; break;
        }
      }
      if (closed(r)) out.push(r);
    }
    return out;
  }
  function area(r) { var s = 0; for (var i = 0; i < r.length - 1; i++) s += (r[i + 1][0] - r[i][0]) * (r[i + 1][1] + r[i][1]); return s; } // >0 = clockwise
  function cw(r, want) { return (area(r) > 0) === want ? r : r.slice().reverse(); }

  // ---------- OpenStreetMap → layers ----------
  UT.fromOverpass = function (json, today) {
    var L = {}; UT.LAYERS.forEach(function (l) { L[l.k] = []; });
    var seen = {};
    (json.elements || []).forEach(function (e) {
      var t = e.tags || {}, oid = e.type + '/' + e.id; if (seen[oid]) return; seen[oid] = 1;
      var base = { asset_id: 'osm:' + oid, name: t.name || '', operator: UT.op(t.operator || t.owner || ''), ref: t.ref || '', source: 'OpenStreetMap contributors (ODbL)', source_id: oid, source_url: 'https://www.openstreetmap.org/' + oid, retrieved: today, status: t.disused || t['disused:power'] ? 'Disused' : t.abandoned ? 'Abandoned' : t.construction || t['construction:power'] ? 'Under construction' : 'In service' };
      var pts = e.type === 'node' ? [[e.lon, e.lat]] : geomOf(e);
      var pt = e.type === 'node' ? { x: e.lon, y: e.lat } : (e.center ? { x: e.center.lon, y: e.center.lat } : (function () { var c = ctr(e.type === 'relation' ? [].concat.apply([], (e.members || []).map(geomOf)) : pts); return c ? { x: c[0], y: c[1] } : null; })());
      var line = function () { return pts.length > 1 ? { paths: [pts] } : null; };
      var poly = function () { if (e.type === 'way') return closed(pts) ? { rings: [cw(pts, true)] } : null; var outs = rings((e.members || []).filter(function (m) { return m.role !== 'inner'; }).map(geomOf)).map(function (r) { return cw(r, true); }), ins = rings((e.members || []).filter(function (m) { return m.role === 'inner'; }).map(geomOf)).map(function (r) { return cw(r, false); }); return outs.length ? { rings: outs.concat(ins) } : null; };
      var add = function (k, a, g) { if (!g) return; L[k].push({ attributes: Object.assign({}, base, a), geometry: g }); };
      var p = t.power, mm = t.man_made, kv = kvText(t.voltage), mx = kvMax(t.voltage);
      if (p === 'line' || p === 'minor_line' || p === 'cable') {
        var cls = p === 'minor_line' ? 'Distribution' : mx == null ? (p === 'cable' ? 'Cable (voltage unknown)' : 'Transmission (voltage unknown)') : mx >= 100 ? 'Transmission' : mx >= 23 ? 'Sub-transmission' : 'Distribution';
        add('eLines', { asset_type: p === 'cable' ? 'Power cable' : p === 'minor_line' ? 'Minor power line' : 'Power line', asset_class: cls, voltage_kv: kv, max_kv: mx, circuits: t.circuits || t.cables || '', location: p === 'cable' || t.location === 'underground' ? 'Underground' : 'Overhead', accuracy: p === 'cable' ? UT.ACC.osmUnder : UT.ACC.osmOver, notes: t.frequency ? 'Frequency ' + t.frequency + ' Hz' : '' }, line());
      } else if (/^(tower|pole|portal|terminal|catenary_mast)$/.test(p)) {
        add('eStruct', { asset_type: p === 'tower' ? 'Transmission tower' : p === 'pole' ? 'Power pole' : title(p), asset_class: p === 'tower' ? 'Transmission structure' : 'Line structure', structure: t.structure || t.design || t.material || '', height_m: num(t.height), accuracy: UT.ACC.osmPoint, notes: t['line_attachment'] ? 'Attachment ' + t['line_attachment'] : '' }, pt);
      } else if (p === 'substation' || p === 'plant') {
        var a = { asset_type: p === 'plant' ? 'Power plant' : 'Substation', asset_class: p === 'plant' ? (t['plant:source'] ? title(t['plant:source']) + ' generation' : 'Generation') : title(t.substation || 'Substation'), voltage_kv: kv, max_kv: mx, accuracy: UT.ACC.osmPoint, notes: t['plant:output:electricity'] ? 'Output ' + t['plant:output:electricity'] : '' };
        add('eFac', a, pt); if (e.type !== 'node') add('eSubs', a, poly());
      } else if (/^(generator|transformer|switch|compensator|converter|busbar|bay)$/.test(p)) {
        if (p === 'busbar' || p === 'bay') return; // inside substation yards; footprint already covers them
        add('eFac', { asset_type: title(p), asset_class: p === 'generator' ? (t['generator:source'] ? title(t['generator:source']) + ' generation' : 'Generation') : 'Substation equipment', voltage_kv: kvText(t.voltage || t['voltage:primary']), max_kv: kvMax(t.voltage || t['voltage:primary']), accuracy: UT.ACC.osmPoint, notes: t['generator:output:electricity'] ? 'Output ' + t['generator:output:electricity'] : '' }, pt);
      } else if (mm === 'pipeline') {
        var sub = (t.substance || t.type || '').toLowerCase(), water = /water|sewage|wastewater/.test(sub);
        add(water ? 'pLines' : 'pLines', { sector: water ? 'Water and Wastewater' : 'Energy - Gas and Liquids', lifeline: water ? 'Water Systems' : 'Energy', asset_type: water ? 'Water/sewer pipeline' : 'Pipeline', asset_class: t.usage ? title(t.usage) : (/columbia|transmission/i.test(t.operator || t.name || '') ? 'Transmission' : ''), substance: title(sub), location: title(t.location || 'underground'), structure: t.diameter ? 'Diameter ' + t.diameter : '', accuracy: UT.ACC.osmUnder }, line());
      } else if (t.pipeline || t.marker || mm === 'pipeline_marker') {
        add('pFac', { asset_type: t.pipeline === 'valve' ? 'Pipeline valve' : t.pipeline === 'substation' ? 'Pipeline station (' + (t.substation || 'compressor/regulator') + ')' : t.pipeline === 'measurement' ? 'Metering station' : 'Pipeline marker', asset_class: t.utility ? title(t.utility) : '', substance: title(t.substance || t.utility || ''), ref: t.ref || t['marker:ref'] || '', accuracy: UT.ACC.osmPoint, notes: t.description || t.inscription || '' }, pt);
      } else if (mm === 'storage_tank' || mm === 'gasometer') {
        var c = (t.content || '').toLowerCase();
        if (/water/.test(c)) add('wFac', { sector: 'Water and Wastewater', asset_type: 'Water storage tank', height_m: num(t.height), accuracy: UT.ACC.osmPoint, notes: t.capacity ? 'Capacity ' + t.capacity : '' }, pt);
        else add('pFac', { asset_type: mm === 'gasometer' ? 'Gas holder' : 'Storage tank', asset_class: c ? title(c) : 'Contents unknown', substance: title(c), height_m: num(t.height), accuracy: UT.ACC.osmPoint, notes: t.capacity ? 'Capacity ' + t.capacity : '' }, pt);
      } else if (/^(water_tower|water_works|wastewater_plant|pumping_station|reservoir_covered|water_well)$/.test(mm)) {
        add('wFac', { asset_type: { water_tower: 'Water tower', water_works: 'Water treatment plant', wastewater_plant: 'Wastewater treatment plant', pumping_station: 'Pump station', reservoir_covered: 'Covered reservoir', water_well: 'Water well' }[mm], asset_class: t.pumping_station || t.substance || t.drinking_water ? title(t.pumping_station || t.substance || ('drinking water ' + t.drinking_water)) : '', height_m: num(t.height), accuracy: UT.ACC.osmPoint }, pt);
      } else if (mm === 'petroleum_well') {
        add('pFac', { asset_type: 'Gas/oil well', accuracy: UT.ACC.osmPoint }, pt);
      } else if (mm === 'mast' || mm === 'tower' || mm === 'communications_tower' || t.telecom || t.communication || t.office) {
        if (e.type === 'way' && (t.telecom === 'line' || t.communication === 'line')) { add('cLines', { asset_type: 'Telecom line', asset_class: title(t['telecom:medium'] || t.telecom || ''), location: title(t.location || ''), accuracy: UT.ACC.osmOver }, line()); return; }
        var tt = (t['tower:type'] || '').toLowerCase();
        if (mm === 'tower' && /bell|minaret|clock|cooling|lighting|defensive|climbing/.test(tt)) return;
        var comm = /communication|radio|transmitter|cell/.test(tt) || mm === 'mast' || mm === 'communications_tower' || t.telecom || /\b(w|k)[a-z]{2,3}(-(am|fm|tv|lp))?\b/i.test(t.name || '');
        add('cSites', { asset_type: t.telecom === 'exchange' || mm === 'telephone_office' ? 'Telephone exchange' : t.telecom === 'data_center' ? 'Data center' : t.telecom ? 'Telecom ' + t.telecom.replace(/_/g, ' ') : mm === 'mast' ? 'Communications mast' : (comm ? 'Communications tower' : 'Tower (' + (tt || 'type not mapped') + ')'), asset_class: t['communication:mobile_phone'] === 'yes' ? 'Cellular' : t['communication:radio'] || t['communication:television'] ? 'Broadcast' : tt ? title(tt) : '', structure: t['tower:construction'] || '', height_m: num(t.height), accuracy: UT.ACC.osmPoint }, pt);
      }
    });
    // sector / lifeline on every row (pipelines may already carry water)
    UT.LAYERS.forEach(function (l) { L[l.k].forEach(function (f) { var a = f.attributes; a.sector = a.sector || l.sector; a.lifeline = a.lifeline || UT.LIFELINE[a.sector] || ''; }); });
    return L;
  };

  // ---------- federal layers → rows ----------
  UT.fromFederal = function (fed, today) {
    var out = { fElec: [], fPipe: [], cSites: [] }, ms = function (v) { return typeof v === 'number' && v > 0 ? v : null; };
    (fed.hifldLines || []).forEach(function (f) { var a = f.attributes; var kv = a.VOLTAGE > 0 ? a.VOLTAGE : null;
      out.fElec.push({ geometry: f.geometry, attributes: { asset_id: 'hifld:' + a.ID, sector: 'Energy - Electric', lifeline: 'Energy', asset_type: 'Power line', asset_class: kv == null ? 'Transmission (voltage unknown)' : kv >= 100 ? 'Transmission' : 'Sub-transmission', name: [a.SUB_1, a.SUB_2].filter(function (s) { return s && !/^(UNKNOWN|TAP|DEADEND)/.test(s); }).map(title).join(' – '), operator: UT.op(a.OWNER), voltage_kv: kv ? String(kv) : '', max_kv: kv, location: /UNDERGROUND/i.test(a.TYPE || '') ? 'Underground' : 'Overhead', status: title(a.STATUS || ''), ref: String(a.ID || ''), source: UT.FEDERAL.hifldLines.src, source_id: String(a.ID || ''), source_url: 'https://www.arcgis.com/home/item.html?id=' + UT.FEDERAL.hifldLines.item, source_date: ms(a.VAL_DATE) || ms(a.SOURCEDATE), retrieved: today, accuracy: UT.ACC.hifld, notes: 'From ' + (a.SUB_1 || '?') + ' to ' + (a.SUB_2 || '?') + (a.VOLT_CLASS ? '; class ' + a.VOLT_CLASS : '') } }); });
    [['eiaGas', 'Natural gas'], ['eiaPetro', 'Petroleum products']].forEach(function (x) { (fed[x[0]] || []).forEach(function (f, i) { var a = f.attributes;
      out.fPipe.push({ geometry: f.geometry, attributes: { asset_id: x[0] + ':' + (a.FID || a.OBJECTID || i), sector: 'Energy - Gas and Liquids', lifeline: 'Energy', asset_type: 'Pipeline', asset_class: a.TYPEPIPE || a.Pipename || '', name: a.Pipename || '', operator: UT.op(a.Operator || a.Opername || ''), substance: x[1], location: 'Underground', status: a.Status || '', source: UT.FEDERAL[x[0]].src, source_id: String(a.FID || a.OBJECTID || ''), source_url: 'https://www.arcgis.com/home/item.html?id=' + UT.FEDERAL[x[0]].item, retrieved: today, accuracy: UT.ACC.eia } }); }); });
    var seen = {};
    (fed.fccCell || []).forEach(function (f) { var a = f.attributes, key = a.Callsign + '@' + f.geometry.x.toFixed(4) + ',' + f.geometry.y.toFixed(4); if (seen[key]) return; seen[key] = 1;
      out.cSites.push({ geometry: f.geometry, attributes: { asset_id: 'fcc:' + (a.UniqSysID || key), sector: 'Communications', lifeline: 'Communications', asset_type: 'Cell site (FCC license)', asset_class: 'Cellular', name: title(a.LocAdd || ''), operator: UT.op(a.Licensee), structure: (a.StrucType || '').trim(), height_m: a.AllStruc > 0 ? a.AllStruc : null, status: a.LicStatus === 'A' ? 'Active license' : (a.LicStatus || ''), ref: a.Callsign || '', source: UT.FEDERAL.fccCell.src, source_id: String(a.UniqSysID || ''), source_url: a.url || '', retrieved: today, accuracy: UT.ACC.fcc, notes: title(a.LocCity || '') } }); });
    return out;
  };

  // ---------- service definition ----------
  var GT = { point: 'esriGeometryPoint', polyline: 'esriGeometryPolyline', polygon: 'esriGeometryPolygon' };
  function sls(c, w, style) { return { type: 'esriSLS', style: style || 'esriSLSSolid', color: c, width: w }; }
  function sms(c, s, style) { return { type: 'esriSMS', style: style || 'esriSMSCircle', color: c, size: s, outline: { color: [255, 255, 255, 200], width: 0.75 } }; }
  UT.renderer = function (l) {
    var uv = function (field, infos, def) { return { type: 'uniqueValue', field1: field, defaultSymbol: def, defaultLabel: 'Other', uniqueValueInfos: infos.map(function (x) { return { value: x[0], label: x[1] || x[0], symbol: x[2] }; }) }; };
    switch (l.k) {
      case 'eLines': case 'fElec': return { type: 'classBreaks', field: 'max_kv', minValue: 0, defaultSymbol: sls([150, 150, 150, 255], 1.2, 'esriSLSDash'), defaultLabel: 'Voltage unknown', classBreakInfos: [[34.5, 'Distribution / 34.5 kV and below', sls([120, 144, 156, 255], 1)], [99, 'Sub-transmission 35-99 kV', sls([38, 166, 154, 255], 1.6)], [161, 'Transmission 100-161 kV', sls([21, 101, 192, 255], 2)], [287, '230 kV', sls([249, 168, 37, 255], 2.4)], [400, '345 kV', sls([239, 108, 0, 255], 2.8)], [600, '500 kV', sls([198, 40, 40, 255], 3.2)], [900, '765 kV', sls([123, 31, 162, 255], 3.6)]].map(function (b) { return { classMaxValue: b[0], label: b[1], symbol: b[2] }; }) };
      case 'eStruct': return uv('asset_type', [['Transmission tower', null, sms([66, 66, 66, 255], 4, 'esriSMSSquare')], ['Power pole', null, sms([141, 110, 99, 255], 3)]], sms([120, 120, 120, 255], 3));
      case 'eSubs': return { type: 'simple', symbol: { type: 'esriSFS', style: 'esriSFSBackwardDiagonal', color: [253, 184, 51, 200], outline: sls([14, 32, 51, 255], 1.2) } };
      case 'eFac': return uv('asset_type', [['Substation', null, sms([253, 184, 51, 255], 9, 'esriSMSDiamond')], ['Power plant', null, sms([208, 33, 41, 255], 11, 'esriSMSDiamond')], ['Transformer', null, sms([14, 32, 51, 255], 5, 'esriSMSTriangle')], ['Generator', null, sms([208, 33, 41, 255], 6, 'esriSMSTriangle')]], sms([90, 90, 90, 255], 5, 'esriSMSTriangle'));
      case 'pLines': case 'fPipe': return uv('substance', [['Gas', 'Natural gas', sls([216, 27, 96, 255], 2.6, 'esriSLSDash')], ['Natural gas', null, sls([216, 27, 96, 255], 2.2, 'esriSLSDashDot')], ['Petroleum products', null, sls([109, 76, 65, 255], 2.4, 'esriSLSDash')], ['Water', null, sls([2, 119, 189, 255], 2.2, 'esriSLSDash')]], sls([109, 76, 65, 255], 2, 'esriSLSDash'));
      case 'pFac': return uv('asset_type', [['Pipeline marker', null, sms([216, 27, 96, 255], 5, 'esriSMSX')], ['Pipeline valve', null, sms([216, 27, 96, 255], 7, 'esriSMSDiamond')]], sms([109, 76, 65, 255], 7, 'esriSMSSquare'));
      case 'cSites': return uv('asset_type', [['Cell site (FCC license)', null, sms([106, 27, 154, 255], 8, 'esriSMSSquare')], ['Communications mast', null, sms([46, 49, 146, 255], 7, 'esriSMSTriangle')], ['Communications tower', null, sms([46, 49, 146, 255], 8, 'esriSMSTriangle')]], sms([46, 49, 146, 255], 6));
      case 'cLines': return { type: 'simple', symbol: sls([46, 49, 146, 255], 1.6, 'esriSLSDot') };
      case 'wFac': return { type: 'simple', symbol: sms([2, 119, 189, 255], 8) };
    }
  };
  UT.layerDef = function (l, id) {
    return { id: id, name: l.name, type: 'Feature Layer', geometryType: GT[l.g], description: l.title + '. Reference data, not for locating; call 811 before digging.', objectIdField: 'OBJECTID', globalIdField: 'GlobalID', displayField: 'name', hasAttachments: false, extent: { xmin: -80.3, ymin: 37.2, xmax: -79.4, ymax: 37.9, spatialReference: { wkid: 4326 } },
      drawingInfo: { renderer: UT.renderer(l), transparency: 0 },
      fields: [{ name: 'OBJECTID', type: 'esriFieldTypeOID', alias: 'OBJECTID', nullable: false, editable: false }, { name: 'GlobalID', type: 'esriFieldTypeGlobalID', alias: 'GlobalID', length: 38, nullable: false, editable: false }].concat(UT.FIELDS.map(function (f) { var d = { name: f[0], type: 'esriFieldType' + f[1], alias: f[2], nullable: true, editable: true }; if (f[3]) d.length = f[3]; return d; })),
      indexes: [{ name: 'idx_asset_id', fields: 'asset_id', isUnique: false, isAscending: true }, { name: 'idx_type', fields: 'asset_type', isUnique: false, isAscending: true }] };
  };
  UT.clean = function (rows) {
    var keep = {}; UT.FIELDS.forEach(function (f) { keep[f[0]] = f; });
    return rows.map(function (r) { var a = {}; Object.keys(r.attributes).forEach(function (k) { var f = keep[k], v = r.attributes[k]; if (!f || v === '' || v == null) return; if (f[1] === 'String') v = String(v).slice(0, f[3]); a[k] = v; }); return { attributes: a, geometry: r.geometry }; });
  };
  // BEACON maps that get the utility layers as an option (switched off). Staff maps point at the staff service;
  // public maps (UT.PUBLIC_MAPS) point at the public read-only view, so public viewers never get a sign-in prompt.
  UT.PUBLIC_VIEW = 'BOCO_Utility_Infrastructure_public';
  UT.PUBLIC_MAP = 'BEACON Utility Infrastructure (public map)';
  UT.PUBLIC_MAPS = [
    ['565be72ebd21458b83e678e9dbec50e2', 'Storm Reports - Public Map (Stormwatch, Stormwatch Responder)']
  ];
  UT.MAPS = [
    ['e54a8b90191947ad938ba6ece3d7a696', 'Emergency Management-Internal Map (Overwatch, EM Operations)'],
    ['940cb2e85c464cea9f70940d3d08e922', 'EM Operations Map'],
    ['c52f211def554d27aff2348a9bf6da52', 'Emergency Management-Internal Map (Fire & EMS Dashboard)'],
    ['643f5ee7b44c4be0881e0d43d415f2a6', 'EM Leadership Map'],
    ['b7aca471ede944179e648958835cc187', 'BEACON Countywide Operations Map'],
    ['9de8488e071444a4b400c3dd77238bc2', 'BEACON Critical Infrastructure (staff map)'],
    ['362861a31c794c969c8fd942a562a69b', 'BEACON Flood Watch (staff map)'],
    ['004fb0d02ca54a8db02d49aa4c335748', 'BEACON Resources & Requests (staff map)'],
    ['2afbd3963e234abc8ea8663a2ec5ad96', 'BEACON Commodity PODs (staff map)'],
    ['7a34176907524393b83da1131cdd7d81', 'BEACON Access & Functional Needs (staff map)'],
    ['3968448a8d564a498e2311c3a151a053', 'BOCO Damage Assessment - Command Map'],
    ['284f9632bc964d419fbc1efb2195edca', 'BOCO Damage Assessment - Tasking'],
    ['4027d85fb4654658ac569f5418cbfd5e', 'BOCO DA Teams - Field Collection'],
    ['ccd2285efbac49dfa70f1c2945b060b2', 'Public Assistance Dashboard (DA staff)'],
    ['ad07532a2ffd47bd91eb0242cb42f8b4', 'BEACON Preplans - Field'],
    ['a9967586d57141c39049af828979eee6', 'BEACON Preplans - Protected'],
    ['828e94dd7340451cb4d048d7ff2e9eb0', 'BOCO Evacuation Origins Map (EOC)'],
    ['9e13c2e804e6497ca6caecfc790bb7dd', 'CalTopo Live Tracking']
  ];
  UT.GROUP_ID = 'beacon_utilities';
  UT.popup = function () { return { title: '{asset_type}: {name}', fieldInfos: UT.FIELDS.map(function (f) { return { fieldName: f[0], label: f[2], visible: !/^(asset_id|source_id|lifeline)$/.test(f[0]) }; }), description: null, showAttachments: false }; };
  // One switched-off group with the sector groups inside; turning the group on shows lines, substations and sites (towers/poles and federal stay off).
  UT.group = function (url, ids) {
    var order = ['Electric', 'Gas and pipelines', 'Communications', 'Water', 'Federal reference'], sub = {};
    UT.LAYERS.forEach(function (l) { if (ids[l.name] == null) return; (sub[l.grp] = sub[l.grp] || []).push({ id: UT.GROUP_ID + '_' + l.name, title: l.title, url: url + '/' + ids[l.name], layerType: 'ArcGISFeatureLayer', visibility: l.k !== 'eStruct', opacity: 1, popupInfo: UT.popup() }); });
    return { id: UT.GROUP_ID, title: 'Utility infrastructure (reference, not for locating)', layerType: 'GroupLayer', visibility: false, opacity: 1,
      layers: order.filter(function (g) { return sub[g]; }).map(function (g) { return { id: UT.GROUP_ID + '_' + g.replace(/\W/g, ''), title: g, layerType: 'GroupLayer', visibility: g !== 'Federal reference', layers: sub[g].slice().reverse() }; }).reverse() };
  };
  // put the group on top of a map's layer list, replacing an older copy; nothing else in the map changes
  UT.addGroup = function (data, url, ids) {
    var d = JSON.parse(JSON.stringify(data || {}));
    d.operationalLayers = (d.operationalLayers || []).filter(function (l) { return l.id !== UT.GROUP_ID; });
    d.operationalLayers.push(UT.group(url, ids));
    return d;
  };

  UT.webmap = function (url, ids, county) {
    county = county || UT.COUNTY;
    var grp = {}, order = ['Electric', 'Gas and pipelines', 'Communications', 'Water', 'Federal reference'];
    UT.LAYERS.forEach(function (l) { (grp[l.grp] = grp[l.grp] || []).push({ id: l.name, title: l.title, url: url + '/' + ids[l.name], layerType: 'ArcGISFeatureLayer', visibility: l.grp !== 'Federal reference' && l.k !== 'eStruct', opacity: 1, popupInfo: { title: '{asset_type}: {name}', fieldInfos: UT.FIELDS.map(function (f) { return { fieldName: f[0], label: f[2], visible: !/^(asset_id|source_id|lifeline)$/.test(f[0]) }; }), description: null, showAttachments: false } }); });
    county.forEach(function (c, i) { var g = c[0] === 'Water' ? 'Water' : c[0] === 'Electric' ? 'Electric' : 'Communications'; (grp[g] = grp[g] || []).unshift({ id: 'county_' + i, title: c[1] + ' (county GIS, live)', url: c[2], layerType: 'ArcGISFeatureLayer', visibility: /mains|Hydrants/.test(c[1]) ? false : /service areas/.test(c[1]) ? false : true, opacity: /service areas/.test(c[1]) ? 0.35 : 1 }); });
    return { operationalLayers: order.filter(function (g) { return grp[g]; }).map(function (g) { return { id: 'grp_' + g.replace(/\W/g, ''), title: g, layerType: 'GroupLayer', visibility: g !== 'Federal reference', layers: grp[g] }; }).reverse(),
      baseMap: { title: 'Topographic', baseMapLayers: [{ id: 'topo', layerType: 'VectorTileLayer', title: 'World Topographic Map', styleUrl: 'https://cdn.arcgis.com/sharing/rest/content/items/7dc6cea0b1764a1f9af2e679f642f0f5/resources/styles/root.json', visibility: true, opacity: 1 }] },
      spatialReference: { wkid: 102100, latestWkid: 3857 }, authoringApp: 'BEACON EM Ops', authoringAppVersion: '1', version: '2.31',
      initialState: { viewpoint: { targetGeometry: { xmin: -8915000, ymin: 4483000, xmax: -8843000, ymax: 4552000, spatialReference: { wkid: 102100 } } } } };
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = UT; return; }

  // ---------- browser: build / refresh ----------
  var CP = root.CP, OPS = CP.ops, A = CP.arc, U = CP.ui, E = CP.esc, I = U.icon;
  OPS.utilities = UT;
  function P(p) { return A.portal + '/sharing/rest' + p; }
  function admin(u) { return u.replace('/rest/services/', '/rest/admin/services/'); }
  async function pub(url, params) { var r = await fetch(url, { method: 'POST', body: new URLSearchParams(Object.assign({ f: 'json' }, params)) }); var j = await r.json(); if (j.error) throw new Error(j.error.message); return j; }
  UT.countyPoly = async function () { var j = await pub(UT.COUNTIES + '/query', { where: "FIPS='" + UT.FIPS + "'", outFields: 'NAME', outSR: '4326', returnGeometry: 'true', geometryPrecision: '6' }); var g = j.features && j.features[0] && j.features[0].geometry; if (!g) throw new Error('county boundary not found'); return { rings: g.rings, spatialReference: { wkid: 4326 } }; };
  UT.fedPull = async function (poly) {
    var out = {};
    for (var k of Object.keys(UT.FEDERAL)) {
      var rows = [], off = 0;
      for (;;) { var j = await pub(UT.FEDERAL[k].url + '/query', { where: '1=1', geometry: JSON.stringify(poly), geometryType: 'esriGeometryPolygon', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', outFields: '*', outSR: '4326', returnGeometry: 'true', geometryPrecision: '6', resultOffset: String(off), resultRecordCount: '1000' }); rows = rows.concat(j.features || []); if (!j.exceededTransferLimit || !(j.features || []).length) break; off += j.features.length; }
      out[k] = rows;
    }
    return out;
  };
  UT.osmPull = async function (say) {
    var q = UT.QUERY(UT.FIPS), last = [];
    for (var i = 0; i < UT.OVERPASS.length * 2; i++) {
      var url = UT.OVERPASS[i % UT.OVERPASS.length], host = url.split('/')[2], ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, 240000);
      if (say) say('OpenStreetMap via ' + host + (i ? ' (try ' + (i + 1) + ')' : ''));
      try { var r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), signal: ctl.signal }); var t = await r.text(); if (t.charAt(0) === '{') { var j = JSON.parse(t); if ((j.elements || []).length) return j; last.push(host + ': no features'); } else last.push(host + ': ' + t.slice(0, 60).replace(/\s+/g, ' ')); }
      catch (e) { last.push(host + ': ' + (e.name === 'AbortError' ? 'timed out' : e.message)); }
      finally { clearTimeout(timer); }
      await new Promise(function (s) { setTimeout(s, 3000); });
    }
    throw new Error('OpenStreetMap servers did not answer (' + last.slice(-3).join('; ') + '). Try again later.');
  };
  async function find(t, type) { var r = await A.req(P('/search'), { q: 'title:"' + t + '" AND type:"' + type + '" AND owner:' + A.user.username, num: 5 }); return (r.results || []).find(function (x) { return x.title === t; }) || null; }
  UT.ensureService = async function (say) {
    var it = await find(UT.SERVICE, 'Feature Service'), url;
    if (!it) {
      say('Creating ' + UT.SERVICE);
      var r = await A.req(P('/content/users/' + A.user.username + '/createService'), { createParameters: { name: UT.SERVICE, serviceDescription: 'Botetourt County utility infrastructure reference layers (OpenStreetMap + federal). Built by BEACON EM Ops.', hasStaticData: false, maxRecordCount: 4000, supportedQueryFormats: 'JSON', capabilities: 'Create,Delete,Query,Update,Editing,Extract', spatialReference: { wkid: 4326 }, initialExtent: { xmin: -80.3, ymin: 37.2, xmax: -79.4, ymax: 37.9, spatialReference: { wkid: 4326 } }, allowGeometryUpdates: true, units: 'esriDecimalDegrees', xssPreventionInfo: { xssPreventionEnabled: true, xssPreventionRule: 'InputOnly', xssInputRule: 'rejectInvalid' } }, outputType: 'featureService', tags: 'BEACON,Emergency Management,Critical Infrastructure,Utilities,Lifelines', snippet: 'Power lines, structures, substations, pipelines, communications and water facilities in Botetourt County, one schema for every layer. Reference only: not for locating.' }, true);
      if (!r.success && !r.serviceurl) throw new Error('createService failed');
      it = { id: r.itemId, owner: A.user.username }; url = r.serviceurl || r.encodedServiceURL;
      await A.req(P('/content/users/' + A.user.username + '/items/' + r.itemId + '/update'), { title: UT.SERVICE, description: 'Utility infrastructure for Botetourt County, rebuilt from public sources by BEACON EM Ops (Setup → Utility infrastructure). Every layer has the same fields (asset_id, sector, lifeline, asset_type, asset_class, name, operator, voltage_kv, max_kv, substance, location, status, source, source_url, accuracy…) so layers can be merged or appended to other datasets. Sources: OpenStreetMap contributors (ODbL; attribution required), HIFLD Open archive, EIA, FCC. Reference only, not for locating underground facilities: call VA811. Do not rename layers or fields; EM Ops finds them by name.', accessInformation: '© OpenStreetMap contributors (ODbL); HIFLD; U.S. EIA; FCC', licenseInfo: 'OpenStreetMap data © OpenStreetMap contributors, available under the Open Database License (ODbL). Federal data public domain. For official use by Botetourt County; share to EM/staff groups only.' }, true).catch(function () {});
    } else { var full = await A.req(P('/content/items/' + it.id), {}); url = full.url; it.owner = full.owner; }
    var info = await A.req(url, {}), have = {}; (info.layers || []).forEach(function (x) { have[x.name] = x.id; });
    var missing = UT.LAYERS.filter(function (l) { return have[l.name] == null; });
    if (missing.length) {
      say('Adding ' + missing.length + ' layers');
      var used = Object.keys(have).map(function (k) { return have[k]; }), nid = used.length ? Math.max.apply(null, used) + 1 : 0;
      var defs = missing.map(function (l) { var id = UT.LAYERS.indexOf(l); if (used.indexOf(id) >= 0) id = nid++; return UT.layerDef(l, id); });
      var a = await A.req(admin(url) + '/addToDefinition', { addToDefinition: { layers: defs } }, true); if (a.success === false) throw new Error('could not add layers');
      info = await A.req(url, { _: Date.now() }); have = {}; (info.layers || []).forEach(function (x) { have[x.name] = x.id; });
    }
    return { item: it, url: url, ids: have };
  };
  async function load(url, id, rows, say, label) {
    await A.req(url + '/' + id + '/deleteFeatures', { where: '1=1' }, true);
    rows = UT.clean(rows);
    for (var i = 0; i < rows.length; i += 400) {
      var r = await A.req(url + '/' + id + '/applyEdits', { adds: rows.slice(i, i + 400), rollbackOnFailure: false }, true);
      var bad = (r.addResults || []).filter(function (x) { return !x.success; });
      if (bad.length) console.warn(label, bad.slice(0, 3));
      say(label + ' ' + Math.min(i + 400, rows.length) + ' / ' + rows.length);
    }
    return rows.length;
  }
  UT.build = async function (say) {
    say = say || function () {};
    var today = Date.now();
    say('County boundary'); var poly = await UT.countyPoly();
    var osm = await UT.osmPull(say);
    say('Federal layers'); var fed = await UT.fedPull(poly);
    var L = UT.fromOverpass(osm, today), F = UT.fromFederal(fed, today);
    L.fElec = F.fElec; L.fPipe = F.fPipe; L.cSites = L.cSites.concat(F.cSites);
    var s = await UT.ensureService(say), counts = {};
    // editing is on only while loading; everyone else gets read-only layers
    await A.req(admin(s.url) + '/updateDefinition', { updateDefinition: { capabilities: 'Create,Delete,Query,Update,Editing,Extract' } }, true);
    try { for (var l of UT.LAYERS) counts[l.name] = await load(s.url, s.ids[l.name], L[l.k], say, l.name); }
    finally { await A.req(admin(s.url) + '/updateDefinition', { updateDefinition: { capabilities: 'Query,Extract,Sync', syncEnabled: true } }, true).catch(function (e) { console.warn('could not turn editing off', e); }); }
    // staff map
    var map = await find(UT.MAP, 'Web Map'), text = JSON.stringify(UT.webmap(s.url, s.ids));
    if (map) await A.req(P('/content/users/' + map.owner + '/items/' + map.id + '/update'), { text: text }, true);
    else { var m = await A.req(P('/content/users/' + A.user.username + '/addItem'), { type: 'Web Map', title: UT.MAP, tags: 'BEACON,Emergency Management,Critical Infrastructure,Utilities', snippet: 'Power, gas, communications and water infrastructure for Botetourt County with the county water/sewer layers. Staff only. Not for locating.', extent: '-80.3,37.2,-79.4,37.9', accessInformation: '© OpenStreetMap contributors (ODbL); HIFLD; U.S. EIA; FCC; Botetourt County GIS', text: text }, true); map = { id: m.id, owner: A.user.username }; }
    // share to EM access groups (never public), protect from delete
    var me = await A.req(P('/community/self'), {}), gids = (me.groups || []).filter(function (g) { return /^BOCO Access [1-4] /.test(g.title); }).map(function (g) { return g.id; });
    for (var x of [s.item, map]) {
      if (gids.length) await A.req(P('/content/users/' + x.owner + '/items/' + x.id + '/share'), { everyone: false, org: false, groups: gids.join(',') }, true).catch(function () {});
      await A.req(P('/content/users/' + x.owner + '/items/' + x.id + '/protect'), {}, true).catch(function () {});
    }
    var rec = Object.assign(CP.store.prefs().utilityLayers || {}, { svc: s.item.id, map: map.id, at: today, counts: counts, groups: gids.length }); CP.store.setPref('utilityLayers', rec);
    say('Adding to BEACON maps'); try { await UT.addToMaps(say); } catch (e) { console.warn('maps', e); }
    return CP.store.prefs().utilityLayers;
  };

  // Public read-only view + public map (Daniel, Dec 2: "make it public" for the Field Guide). Every source is already public
  // (OpenStreetMap, HIFLD Open, EIA, FCC). The county's own layers are added only if county GIS already shares them publicly
  // (Daniel, Dec 2: "if its already public, make it public").
  UT.publish = async function (say) {
    say = say || function () {};
    var src = await find(UT.SERVICE, 'Feature Service'); if (!src) throw new Error('Build the utility layers first');
    var sfull = await A.req(P('/content/items/' + src.id), {}), sinfo = await A.req(sfull.url, {}), sids = {}; (sinfo.layers || []).forEach(function (x) { sids[x.name] = x.id; });
    var it = await find(UT.PUBLIC_VIEW, 'Feature Service'), url;
    if (!it) {
      say('Creating the public view');
      var r = await A.req(P('/content/users/' + A.user.username + '/createService'), { createParameters: { name: UT.PUBLIC_VIEW, isView: true, sourceSchemaChangesAllowed: true, isUpdatableView: false, capabilities: 'Query', spatialReference: { wkid: 4326 } }, outputType: 'featureService', isView: true, tags: 'BEACON,Emergency Management,Utilities,Public', snippet: 'Public read-only view of the Botetourt County utility reference layers (OpenStreetMap + federal). Not for locating; call 811.' }, true);
      if (!r.success) throw new Error('ArcGIS could not create the public view');
      it = { id: r.itemId, owner: A.user.username }; url = r.serviceurl || r.encodedServiceURL;
      await A.req(P('/content/users/' + A.user.username + '/addRelationship'), { originItemId: src.id, destinationItemId: r.itemId, relationshipType: 'Service2Service' }, true).catch(function () {});
      await new Promise(function (s) { setTimeout(s, 1500); });
    } else { var vf = await A.req(P('/content/items/' + it.id), {}); url = vf.url; it.owner = vf.owner; }
    url = url.replace(/\/$/, '');
    var info = await A.req(url, {}), have = {}; (info.layers || []).forEach(function (x) { have[x.name] = x.id; });
    var srcName = decodeURIComponent(sfull.url.match(/services\/([^/]+)\/FeatureServer/)[1]), add = [];
    for (var l of UT.LAYERS) {
      if (have[l.name] != null || sids[l.name] == null) continue;
      var si = await A.req(sfull.url + '/' + sids[l.name], {});
      add.push({ id: sids[l.name], name: l.name, type: si.type, displayField: si.displayField, description: l.title, geometryType: si.geometryType, drawingInfo: si.drawingInfo, adminLayerInfo: { viewLayerDefinition: { sourceServiceName: srcName, sourceLayerId: sids[l.name], sourceLayerFields: '*' } } });
    }
    if (add.length) { say('Adding ' + add.length + ' layers to the public view'); var a = await A.req(admin(url) + '/addToDefinition', { addToDefinition: { layers: add } }, true); if (a.success === false) throw new Error('could not add layers to the public view'); info = await A.req(url, { _: Date.now() }); have = {}; (info.layers || []).forEach(function (x) { have[x.name] = x.id; }); }
    if ((info.capabilities || '') !== 'Query') await A.req(admin(url) + '/updateDefinition', { updateDefinition: { capabilities: 'Query' } }, true);
    await A.req(P('/content/users/' + it.owner + '/items/' + it.id + '/update'), { title: UT.PUBLIC_VIEW, accessInformation: '© OpenStreetMap contributors (ODbL), HIFLD Open, U.S. EIA, FCC. Compiled by Botetourt County Emergency Management.', licenseInfo: 'Reference only. Not for locating or digging: call 811 (VA811) before you dig. OpenStreetMap data is available under the Open Database License.', description: 'Public, read-only view of ' + UT.SERVICE + '. Utility infrastructure for Botetourt County compiled from public sources. Routes are approximate. Not for locating; call 811.' }, true);
    // public map: same sector groups plus the county's own utility layers, but only those county GIS already shares
    // publicly (checked each run without a sign-in, so a layer they make private drops out on the next refresh)
    say('Public map');
    var county = [];
    for (var c of UT.COUNTY) { try { var j = await fetch(c[2] + '/query?f=json&where=1%3D1&returnCountOnly=true', { credentials: 'omit' }).then(function (r) { return r.json(); }); if (!j.error && typeof j.count === 'number') county.push(c); } catch (e) {} }
    var map = await find(UT.PUBLIC_MAP, 'Web Map'), text = JSON.stringify(UT.webmap(url, have, county));
    if (map) await A.req(P('/content/users/' + map.owner + '/items/' + map.id + '/update'), { text: text }, true);
    else { var m = await A.req(P('/content/users/' + A.user.username + '/addItem'), { type: 'Web Map', title: UT.PUBLIC_MAP, tags: 'BEACON,Emergency Management,Utilities,Public', snippet: 'Power lines, substations, pipelines, communications towers and water facilities in Botetourt County, from public sources. Reference only, not for locating: call 811 before you dig.', extent: '-80.3,37.2,-79.4,37.9', accessInformation: '© OpenStreetMap contributors (ODbL), HIFLD Open, U.S. EIA, FCC', licenseInfo: 'Reference only. Not for locating; call 811.', text: text }, true); map = { id: m.id, owner: A.user.username }; }
    for (var x of [it, map]) {
      await A.req(P('/content/users/' + x.owner + '/items/' + x.id + '/share'), { everyone: true, org: true }, true);
      await A.req(P('/content/users/' + x.owner + '/items/' + x.id + '/protect'), {}, true).catch(function () {});
    }
    var rec = CP.store.prefs().utilityLayers || {}; rec.pubView = it.id; rec.pubMap = map.id; rec.pubAt = Date.now(); CP.store.setPref('utilityLayers', rec);
    return { view: it.id, url: url, ids: have, map: map.id, county: county.length };
  };
  UT.mapLink = function (id) { return 'https://botetourt.maps.arcgis.com/apps/mapviewer/index.html?webmap=' + id; };

  UT.addToMaps = async function (say) {
    say = say || function () {};
    var it = await find(UT.SERVICE, 'Feature Service'); if (!it) throw new Error('Build the utility layers first');
    var full = await A.req(P('/content/items/' + it.id), {}), info = await A.req(full.url, {}), ids = {}; (info.layers || []).forEach(function (x) { ids[x.name] = x.id; });
    // offline Field Maps maps need every layer to support sync (download only; editing stays off)
    if (!/Sync/.test(info.capabilities || '')) { say('Turning on offline download'); await A.req(admin(full.url) + '/updateDefinition', { updateDefinition: { capabilities: 'Query,Extract,Sync', syncEnabled: true } }, true); }
    var done = [], skipped = [], audience = {}, pv = await find(UT.PUBLIC_VIEW, 'Feature Service'), pub = null;
    if (pv) { var pf = await A.req(P('/content/items/' + pv.id), {}), pi = await A.req(pf.url, {}); pub = { url: pf.url.replace(/\/$/, ''), ids: {}, open: pf.access === 'public' }; (pi.layers || []).forEach(function (x) { pub.ids[x.name] = x.id; }); }
    for (var m of UT.MAPS.concat(UT.PUBLIC_MAPS)) {
      try {
        var item = await A.req(P('/content/items/' + m[0]), {}), isPub = item.access === 'public';
        if (isPub && !(pub && pub.open)) { skipped.push(item.title + ' (public; publish the public view first)'); continue; }
        say('Adding to ' + item.title);
        var data = await A.req(P('/content/items/' + m[0] + '/data'), {});
        // backup of the map as it was, kept in the map item's own resources
        await A.req(P('/content/users/' + item.owner + '/items/' + item.id + '/addResources'), { fileName: 'before_utilities_' + new Date().toISOString().slice(0, 10) + '.json', resourcesPrefix: 'claudeBackup', text: JSON.stringify(data) }, true).catch(function () {});
        var upd = await A.req(P('/content/users/' + item.owner + '/items/' + item.id + '/update'), { text: JSON.stringify(isPub ? UT.addGroup(data, pub.url, pub.ids) : UT.addGroup(data, full.url, ids)) }, true);
        if (upd.success === false) throw new Error('update refused');
        if (isPub) { done.push(item.title); continue; }
        var g = await A.req(P('/content/items/' + item.id + '/groups'), {}).catch(function () { return {}; });
        (g.admin || []).concat(g.member || [], g.other || []).forEach(function (x) { if (/^BOCO (Access|Role|Device) /.test(x.title)) audience[x.id] = x.title; });
        done.push(item.title);
      } catch (e) { skipped.push(m[1] + ' (' + OPS.errText(e) + ')'); }
    }
    // everyone who can open those maps can also see the layers (staff groups only, never public or SYSTEM groups)
    // only the data layers widen; the staff map itself stays with BOCO Access 1–4 (as listed in ops/catalog.js)
    var gids = Object.keys(audience);
    if (gids.length) await A.req(P('/content/users/' + it.owner + '/items/' + it.id + '/share'), { everyone: false, org: false, groups: gids.join(',') }, true).catch(function () {});
    var rec = CP.store.prefs().utilityLayers || {}; rec.maps = done; rec.mapsAt = Date.now(); rec.skipped = skipped; rec.audience = gids.map(function (k) { return audience[k]; }); CP.store.setPref('utilityLayers', rec);
    return rec;
  };

  UT.panel = function (canPub) {
    var r = CP.store.prefs().utilityLayers;
    var links = r ? ' <a href="' + A.portal + '/home/item.html?id=' + r.svc + '" target="_blank" rel="noopener">layers</a> · <a href="' + A.portal + '/apps/mapviewer/index.html?webmap=' + r.map + '" target="_blank" rel="noopener">staff map</a>' + (r.pubMap ? ' · <a href="' + UT.mapLink(r.pubMap) + '" target="_blank" rel="noopener">public map</a>' : '') : '';
    var cnt = r ? '<div class="dim" style="font-size:12.5px">' + Object.keys(r.counts).map(function (k) { return E(k.replace(/_/g, ' ')) + ' ' + r.counts[k]; }).join(' · ') + ' · refreshed ' + E(OPS.ago(r.at)) + ' ago</div>' : '';
    return '<div class="card" style="margin-top:14px;border-left:4px solid var(--gold)"><h3>' + I('build') + 'Utility infrastructure<span class="x"><button class="btn sm' + (r ? '' : ' pri') + '" data-act="utilBuild"' + (canPub ? '' : ' disabled') + '>' + I(r ? 'refresh' : 'play') + (r ? 'Refresh' : 'Build') + '</button>' + (r ? ' <button class="btn sm" data-act="utilMaps"' + (canPub ? '' : ' disabled') + '>' + I('map') + 'Add to BEACON maps</button> <button class="btn sm" data-act="utilPublic"' + (canPub ? '' : ' disabled') + '>' + I('link') + (r.pubMap ? 'Refresh public map' : 'Publish public map') + '</button>' : '') + '</span></h3>'
      + '<p class="dim" style="margin-top:0">Power lines, towers and poles, substations, pipelines and markers, communications sites and water facilities for the county, pulled at full detail from OpenStreetMap and the federal archives into <b>' + E(UT.SERVICE) + '</b> (one schema on every layer), with a staff map that adds the county water/sewer layers. Shared to the EM access groups only. Reference data: not for locating.' + links + '</p>' + cnt
      + (r && r.maps ? '<div class="dim" style="font-size:12.5px">In ' + r.maps.length + ' maps as a switched-off layer group' + (r.skipped && r.skipped.length ? '; skipped: ' + E(r.skipped.join(', ')) : '') + '</div>' : '') + '<div id="utilLog" class="mono" style="font-size:12.5px;white-space:pre-wrap">' + E(OPS._utilLog || '') + '</div></div>';
  };
  OPS.act.utilMaps = async function () {
    var say = function (t) { OPS._utilLog = '… ' + t; var b = document.getElementById('utilLog'); if (b) b.textContent = OPS._utilLog; };
    try { var r = await UT.addToMaps(say); OPS._utilLog = '✓ Added to ' + r.maps.length + ' maps (off by default)' + (r.skipped.length ? '; skipped ' + r.skipped.length : '') + '; shared to ' + r.audience.length + ' staff groups'; U.toast('Utility layers added to the BEACON maps', 'ok', 5000); }
    catch (e) { console.warn(e); OPS._utilLog = '✗ ' + OPS.errText(e); }
    OPS.repaint();
  };
  OPS.act.utilPublic = async function () {
    var say = function (t) { OPS._utilLog = '… ' + t; var b = document.getElementById('utilLog'); if (b) b.textContent = OPS._utilLog; };
    try { var r = await UT.publish(say); OPS._utilLog = '✓ Public view and public map ready (' + Object.keys(r.ids).length + ' utility layers + ' + r.county + ' public county layers)'; U.toast('Public utility map ready', 'ok', 5000); }
    catch (e) { console.warn(e); OPS._utilLog = '✗ ' + OPS.errText(e); }
    OPS.repaint();
  };
  OPS.act.utilBuild = async function () {
    var box = function () { return document.getElementById('utilLog'); }, say = function (t) { OPS._utilLog = '… ' + t; var b = box(); if (b) b.textContent = OPS._utilLog; };
    try { var r = await UT.build(say); OPS._utilLog = '✓ ' + Object.keys(r.counts).reduce(function (n, k) { return n + r.counts[k]; }, 0) + ' features in ' + Object.keys(r.counts).length + ' layers; shared to ' + r.groups + ' group(s)'; U.toast('Utility layers ready', 'ok', 5000); }
    catch (e) { console.warn(e); OPS._utilLog = '✗ ' + OPS.errText(e); }
    OPS.repaint();
  };
})(typeof window !== 'undefined' ? window : this);

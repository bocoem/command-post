/* FIRE PREPLANS — Preplan Review → Hydrants (Dec 2, 2026).
   The same approvers as preplans (BOCO Role – Preplans (Review)) review hydrant reports from crews: inspections, flow tests,
   problems, missing hydrants and county-map corrections. Approval is the only switch: the public BOCO_Hydrants_Status view
   (field map, Builder, Preplans app) shows approved reports, plus out-of-service reports right away marked unconfirmed.
   Approving a report makes it the hydrant's current state: older approved reports of the same hydrant become Superseded,
   and the last flow test is carried forward so it is never lost. Corrections to the county map are listed until marked as
   sent to county GIS / the water system (the county layer is theirs; BEACON never edits it). Schema: hy.data.js. */
(function (CP) {
  'use strict';
  var A = CP.arc, U = CP.ui, E = CP.esc, I = U.icon, S = window.HY_SCHEMA;
  var H = CP.hyr = { list: [], tab: 'wait', q: '', cur: null, ok: null };
  var URL0 = S.base + S.names.review + '/FeatureServer', L0 = URL0 + '/0';
  var WAIT = ['Submitted', 'In Review', 'Needs Changes'];
  var LBL = {}; S.fields.forEach(function (f) { LBL[f[0]] = f[2]; });
  var GROUPS = [['Hydrant', ['report_type', 'county_name', 'county_id', 'hyd_kind', 'water_system', 'location_desc']], ['What they found', ['in_service', 'problems', 'opened_ok', 'drains_ok', 'caps_ok', 'clear_ok', 'outlets', 'steamer', 'cap_color']],
    ['Flow test', ['static_psi', 'residual_psi', 'pitot_psi', 'outlet_in', 'outlet_coef', 'flow_gpm', 'avail_20_gpm', 'nfpa_class', 'flow_hyd', 'last_flow_date']], ['Draft / tank', ['capacity_gal', 'lift_ft', 'supply_notes']],
    ['County map correction', ['fix_what', 'fix_detail', 'county_sent']], ['Crew', ['found_date', 'crew_name', 'crew_unit', 'notes']]];

  function day(ms) { return ms ? new Date(ms).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : ''; }
  function dtm(ms) { return ms ? new Date(ms).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''; }
  function gq(g) { return String(g || '').replace(/[^0-9A-Fa-f{}-]/g, ''); }
  function gk(g) { return String(g || '').toUpperCase().replace(/[{}]/g, ''); }
  function sq(s) { return String(s == null ? '' : s).replace(/'/g, "''"); }
  function meters(a, b) { if (!a || !b) return 1e12; var r = Math.PI / 180, x = (b[1] - a[1]) * r * Math.cos((a[0] + b[0]) / 2 * r), y = (b[0] - a[0]) * r; return 6371000 * Math.hypot(x, y); }
  function me() { return (A.user && (A.user.name || A.user.username)) || ''; }
  function main() { return document.getElementById('pprMain'); }
  function chip(st) { return '<span class="pprchip s-' + E(String(st || '').replace(/\W+/g, '')) + '">' + E(st || '—') + '</span>'; }
  function svc(a) { var c = a.in_service === 'Out of service' ? 'bad' : a.in_service === 'Limited use' ? 'warn' : 'info'; return a.in_service ? '<span class="pprflag ' + c + '">' + E(a.in_service) + '</span>' : ''; }
  function wait(t) { var w = document.getElementById('pprWait'); if (!w) { w = document.createElement('div'); w.id = 'pprWait'; w.className = 'pprwait'; document.body.appendChild(w); } w.innerHTML = '<div><span class="pprspin"></span>' + E(t || 'Working…') + '</div>'; }
  function done() { var w = document.getElementById('pprWait'); if (w) w.remove(); }
  function val(k, v) { if (v == null || v === '') return ''; var f = S.fields.find(function (x) { return x[0] === k; }); if (f && f[1] === 'T') return day(v); if (typeof v === 'number') return v.toLocaleString(); return String(v); }

  // ---------- access and data ----------
  H.access = async function () { if (H.ok != null) return H.ok; try { var j = await A.req(URL0, {}); H.ok = !!(j && j.layers); } catch (e) { H.ok = false; } return H.ok; };
  H.load = async function () {
    var out = [], off = 0;
    for (;;) { var r = await A.req(L0 + '/query', { where: '1=1', outFields: '*', returnGeometry: true, outSR: 4326, resultOffset: off, resultRecordCount: 1000, orderByFields: 'CreationDate DESC' }); out = out.concat(r.features || []); if (!r.exceededTransferLimit || !(r.features || []).length) break; off += r.features.length; }
    H.list = out.map(function (f) { var a = f.attributes; a._ll = f.geometry && f.geometry.y != null ? [f.geometry.y, f.geometry.x] : null; return a; });
    var appr = {}; H.list.forEach(function (a) { if (a.status === 'Approved' && (!appr[a.hyd_key] || (a.reviewed_date || 0) > (appr[a.hyd_key].reviewed_date || 0))) appr[a.hyd_key] = a; });
    H.current = appr;
    H.list.forEach(function (a) {
      var fl = [];
      if (WAIT.indexOf(a.status) >= 0) {
        var others = H.list.filter(function (o) { return o !== a && o.hyd_key === a.hyd_key && WAIT.indexOf(o.status) >= 0; });
        if (others.length) fl.push(['warn', others.length + ' other report' + (others.length > 1 ? 's' : '') + ' waiting on this hydrant']);
        if (a.in_service === 'Out of service' && a.status !== 'Needs Changes') fl.push(['bad', 'Showing as out of service (unconfirmed) on the field map now']);
        if (a.report_type === 'New hydrant') { var near = (H.county || []).filter(function (c) { return meters(c.ll, a._ll) < 25; }); if (near.length) fl.push(['warn', 'A county hydrant is ' + Math.round(meters(near[0].ll, a._ll) * 3.281) + ' ft away (' + (near[0].name || near[0].id) + '): duplicate?']); }
        var cur = appr[a.hyd_key]; if (cur && cur.in_service !== a.in_service && a.in_service) fl.push(['info', 'Changes status: ' + cur.in_service + ' → ' + a.in_service]);
      }
      if (a.status === 'Approved' && a.report_type === 'Correction' && a.county_sent !== 'Yes') fl.push(['warn', 'Not yet sent to county GIS / the water system']);
      a._flags = fl;
    });
    return H.list;
  };
  async function countyNear() { // the county layer, once, for duplicate and moved-location checks
    if (H.county) return; try { var r = await fetch(S.county + '/query?' + new URLSearchParams({ f: 'json', where: '1=1', outFields: 'OBJECTID,Location_ID,Location_Name,Location,Authority,Operational_Status,Static_Pressure', returnGeometry: 'true', outSR: '4326', resultRecordCount: 2000 })).then(function (x) { return x.json(); }); H.county = (r.features || []).map(function (f) { var a = f.attributes; return { oid: a.OBJECTID, id: a.Location_ID, name: a.Location_Name, loc: a.Location, auth: a.Authority, st: a.Operational_Status, psi: a.Static_Pressure, ll: [f.geometry.y, f.geometry.x] }; }); } catch (e) { H.county = []; }
  }
  H.waiting = function () { return H.list.filter(function (a) { return WAIT.indexOf(a.status) >= 0 && a.status !== 'Needs Changes'; }).length; };

  // ---------- the list ----------
  H.route = async function (h) {
    if (!(await H.access())) return main().innerHTML = '<div class="pprcard pprmsg"><h2>No access to hydrant reports</h2><p>Hydrant reports are reviewed by the preplan approvers (<b>BOCO Role – Preplans (Review)</b>). If you are one and see this, the hydrant layer may not be built yet: EM Ops → Setup → Hydrants.</p></div>';
    var m = h.match(/^hy\/open\/([0-9A-Fa-f{}-]+)/);
    if (!H.list.length || H.stale) { wait('Loading hydrant reports…'); try { await countyNear(); await H.load(); H.stale = false; } catch (e) { done(); return main().innerHTML = '<div class="pprcard pprmsg"><h2>Could not load hydrant reports</h2><p>' + E(e.message) + '</p></div>'; } done(); }
    document.title = 'Hydrants · Preplan Review';
    if (m) return openOne(m[1]);
    listView();
  };
  function groups() {
    var cur = H.current || {}, curList = Object.keys(cur).map(function (k) { return cur[k]; });
    var oosNow = curList.filter(function (a) { return a.in_service === 'Out of service'; }).concat(H.list.filter(function (a) { return (a.status === 'Submitted' || a.status === 'In Review') && a.in_service === 'Out of service'; }));
    return { wait: H.list.filter(function (a) { return WAIT.indexOf(a.status) >= 0; }).sort(function (x, y) { return (x.CreationDate || 0) - (y.CreationDate || 0); }),
      oos: oosNow, appr: curList.sort(function (x, y) { return String(x.county_name || '').localeCompare(String(y.county_name || '')); }),
      fix: H.list.filter(function (a) { return a.status === 'Approved' && a.report_type === 'Correction' && a.county_sent !== 'Yes'; }),
      past: H.list.filter(function (a) { return ['Superseded', 'Rejected', 'Retired'].indexOf(a.status) >= 0; }) };
  }
  function listView() {
    var g = groups(), tab = H.tab, q = H.q.toLowerCase();
    var tabs = [['wait', 'Waiting for review'], ['oos', 'Out of service now'], ['appr', 'Current (approved)'], ['fix', 'Corrections to send'], ['past', 'Past']];
    var rows = g[tab].filter(function (a) { return !q || [a.county_name, a.county_id, a.location_desc, a.report_id, a.crew_name, a.crew_unit, a.water_system, a.problems].join(' ').toLowerCase().indexOf(q) >= 0; });
    main().innerHTML = '<div class="pprstats"><div class="pprstat"><b>' + g.wait.filter(function (a) { return a.status !== 'Needs Changes'; }).length + '</b><span>Waiting</span></div><div class="pprstat' + (g.oos.length ? ' warn' : '') + '"><b>' + g.oos.length + '</b><span>Out of service</span></div><div class="pprstat ok"><b>' + g.appr.length + '</b><span>Hydrants checked</span></div><div class="pprstat' + (g.fix.length ? ' warn' : '') + '"><b>' + g.fix.length + '</b><span>Corrections to send</span></div></div>' +
      '<div class="pprtabs">' + tabs.map(function (t) { return '<button class="' + (t[0] === tab ? 'on' : '') + '" data-a="hytab" data-v="' + t[0] + '">' + E(t[1]) + ' <i>' + g[t[0]].length + '</i></button>'; }).join('') + '<input class="pprin pprsearch" id="hyrQ" placeholder="Search hydrant, street, crew" value="' + E(H.q) + '"><button class="pprbtn ghost" data-a="hyreload" title="Refresh">' + I('refresh') + '</button>' + (tab === 'fix' && rows.length ? '<button class="pprbtn ghost" data-a="hyfixcsv">' + I('down') + '<span>List for county GIS</span></button>' : '') + '</div>' +
      '<div class="pprlist">' + (rows.length ? rows.map(card).join('') : '<div class="pprempty">' + ({ wait: 'No hydrant reports waiting.', oos: 'No hydrant is out of service.', appr: 'No hydrants checked yet.', fix: 'No corrections waiting to be sent.', past: 'Nothing here yet.' })[tab] + '</div>') + '</div>';
    if (H.focusQ) { var qi = document.getElementById('hyrQ'); qi.focus(); qi.setSelectionRange(qi.value.length, qi.value.length); H.focusQ = false; }
  }
  function card(a) {
    return '<a class="pprrow" href="#hy/open/' + E(gq(a.GlobalID)) + '"><div class="pprrowm"><div class="pprrowt"><b>' + E(a.county_name || a.location_desc || a.report_id) + '</b>' + chip(a.status) + '<span class="pprchip s-upd">' + E(a.report_type) + '</span>' + svc(a) + '</div>' +
      '<div class="pprrowd">' + E([a.location_desc, a.water_system].filter(Boolean).join(' · ')) + (a.problems ? ' · ' + E(a.problems) : '') + (a.avail_20_gpm ? ' · ' + a.avail_20_gpm.toLocaleString() + ' gpm @ 20 psi (' + E(a.nfpa_class || '') + ')' : '') + '</div>' +
      '<div class="pprrowd dim">' + E(a.report_id || '') + ' · ' + (a.status === 'Approved' ? 'approved ' + E(day(a.reviewed_date)) + (a.reviewer ? ' by ' + E(a.reviewer) : '') : 'sent ' + E(dtm(a.CreationDate)) + (a.crew_name ? ' by ' + E([a.crew_name, a.crew_unit].filter(Boolean).join(', ')) : '')) + '</div>' +
      (a._flags.length ? '<div class="pprflags">' + a._flags.map(function (f) { return '<span class="pprflag ' + f[0] + '">' + E(f[1]) + '</span>'; }).join('') + '</div>' : '') + '</div></a>';
  }

  // ---------- one report ----------
  async function openOne(g) {
    var a = H.list.find(function (x) { return gk(x.GlobalID) === gk(g); }); if (!a) return main().innerHTML = '<div class="pprcard pprmsg"><h2>Not found</h2><p>That report is gone or was deleted. <a href="#hy">Back to hydrants</a></p></div>';
    H.cur = a; a._att = null; view();
    try { var q = await A.req(L0 + '/queryAttachments', { objectIds: a.OBJECTID, returnUrl: true }), tok = await A.token(); a._att = []; (q.attachmentGroups || []).forEach(function (gr) { (gr.attachmentInfos || []).forEach(function (i) { a._att.push(L0 + '/' + a.OBJECTID + '/attachments/' + i.id + (tok ? '?token=' + encodeURIComponent(tok) : '')); }); }); } catch (e) { a._att = []; }
    if (H.cur === a) view();
  }
  function checks(a) {
    var out = [], c = function (k, label, st, det) { out.push({ k: k, label: label, st: st, det: det || '' }); }, t = a.report_type;
    var cty = a.county_id != null ? (H.county || []).find(function (x) { return x.id === a.county_id; }) : null;
    if (t === 'New hydrant') { var near = (H.county || []).filter(function (x) { return meters(x.ll, a._ll) < 25; }); c('dup', 'Not already on the county map', near.length ? 'warn' : 'ok', near.length ? 'County hydrant ' + (near[0].name || near[0].id) + ' is ' + Math.round(meters(near[0].ll, a._ll) * 3.281) + ' ft away' : 'Nothing on the county map within 80 ft'); c('where', 'Location and description', a._ll && a.location_desc ? 'ok' : 'bad', a.location_desc || 'No description'); }
    else if (t === 'Correction') { var mv = cty && a._ll ? meters(cty.ll, a._ll) : 0; c('fix', 'What is wrong is clear', a.fix_what && (a.fix_detail || mv > 3) ? 'ok' : 'warn', [a.fix_what, a.fix_detail].filter(Boolean).join(': ')); c('mv', 'Location change', mv > 3 ? 'warn' : 'ok', mv > 3 ? 'Moved ' + Math.round(mv * 3.281) + ' ft from the county spot: check the imagery' : 'Same spot as the county map'); }
    else c('match', 'Report is on the right hydrant', cty ? (meters(cty.ll, a._ll) < 15 ? 'ok' : 'warn') : a.hyd_key ? 'ok' : 'bad', cty ? (cty.name || cty.id) + (cty.loc ? ', ' + cty.loc : '') : 'BEACON-added hydrant ' + (a.hyd_key || ''));
    if (t !== 'Correction') c('svc', 'Status found', a.in_service ? (a.in_service === 'In service' ? 'ok' : 'warn') : 'bad', a.in_service || 'Not given');
    if (t === 'Problem') c('prob', 'Problem described', a.problems || a.notes ? 'ok' : 'bad', a.problems || a.notes || 'Nothing listed');
    if (t === 'Inspection') c('insp', 'Inspection items answered', ['opened_ok', 'drains_ok', 'caps_ok', 'clear_ok'].every(function (k) { return a[k]; }) ? 'ok' : 'warn', ['opened_ok', 'drains_ok', 'caps_ok', 'clear_ok'].filter(function (k) { return a[k] === 'No'; }).map(function (k) { return LBL[k] + ': No'; }).join('; ') || 'Opened, drained, caps, clearance');
    if (t === 'Flow test') {
      var q = S.flowFromPitot(a.pitot_psi, a.outlet_in, a.outlet_coef) || a.flow_gpm, g = S.at20(a.static_psi, a.residual_psi, q);
      c('read', 'Static, residual and flow readings', a.static_psi && a.residual_psi && q ? (a.residual_psi < a.static_psi ? 'ok' : 'bad') : 'bad', a.static_psi + ' / ' + a.residual_psi + ' psi, ' + (q || '?') + ' gpm');
      c('math', 'Flow at 20 psi checks out', g && a.avail_20_gpm && Math.abs(g - a.avail_20_gpm) <= Math.max(25, g * 0.03) ? 'ok' : g ? 'warn' : 'bad', g ? g.toLocaleString() + ' gpm (class ' + S.classOf(g) + ')' + (a.avail_20_gpm && Math.abs(g - a.avail_20_gpm) > 25 ? '; crew entered ' + a.avail_20_gpm : '') : 'Cannot work it out');
      var drop = a.static_psi && a.residual_psi ? (a.static_psi - a.residual_psi) / a.static_psi : 0; c('drop', 'Pressure drop large enough for a good test', drop >= 0.1 ? 'ok' : 'warn', Math.round(drop * 100) + '% drop (NFPA 291 wants at least 10%)');
      if (cty && cty.psi && a.static_psi) c('cmp', 'Static close to the county figure', Math.abs(cty.psi - a.static_psi) <= 15 ? 'ok' : 'warn', 'County ' + cty.psi + ' psi, crew ' + a.static_psi + ' psi');
    }
    c('ph', 'Photo', (a._att || []).length ? 'ok' : t === 'Problem' || t === 'New hydrant' ? 'warn' : 'na', (a._att || []).length ? (a._att || []).length + ' attached' : a._att ? 'None' : 'Checking…');
    c('who', 'Crew name and unit', a.crew_name && a.crew_unit ? 'ok' : 'warn', [a.crew_name, a.crew_unit].filter(Boolean).join(', ') || 'Missing');
    return out;
  }
  function view() {
    var a = H.cur, can = true, waiting = WAIT.indexOf(a.status) >= 0, cks = checks(a), bad = cks.filter(function (c) { return c.st === 'bad'; }).length;
    var cty = a.county_id != null ? (H.county || []).find(function (x) { return x.id === a.county_id; }) : null;
    var hist = H.list.filter(function (o) { return o.hyd_key === a.hyd_key && o !== a; });
    var head = '<div class="pprtop"><a class="pprbtn ghost" href="#hy">' + I('list') + '<span>Back</span></a><div class="pprtitle"><div class="k">' + E(a.report_id || '') + ' · ' + E(a.report_type) + '</div><h1>' + E(a.county_name || a.location_desc || 'New hydrant') + '</h1><div class="pprsub">' + E([a.location_desc, a.water_system].filter(Boolean).join(' · ')) + ' ' + chip(a.status) + svc(a) + '</div></div></div>';
    var meta = '<div class="pprmeta"><span>Sent ' + E(dtm(a.CreationDate)) + '</span>' + (a.crew_name ? '<span>by ' + E([a.crew_name, a.crew_unit].filter(Boolean).join(', ')) + (a.found_date ? ' · checked ' + E(day(a.found_date)) : '') + '</span>' : '') + (a.reviewer ? '<span>' + (a.status === 'Approved' ? 'Approved' : 'Reviewer') + ': ' + E(a.reviewer) + (a.reviewed_date ? ', ' + E(day(a.reviewed_date)) : '') + '</span>' : '') + (a.review_notes ? '<span class="pprred">' + E(a.review_notes) + '</span>' : '') + '</div>';
    var secs = GROUPS.map(function (g) { var rows = g[1].filter(function (k) { return a[k] != null && a[k] !== ''; }); if (!rows.length) return ''; return '<section class="pprcard"><h3>' + E(g[0]) + '</h3><div class="pprfields">' + rows.map(function (k) { return '<div class="pprf"><span>' + E(LBL[k] || k) + '</span><b>' + E(val(k, a[k])) + '</b></div>'; }).join('') + '</div></section>'; }).join('');
    var county = cty ? '<section class="pprcard"><h3>County record <span class="dim">(county GIS, read only)</span></h3><div class="pprfields">' + [['Name', cty.name], ['Location ID', cty.id], ['Where', cty.loc], ['Water system', cty.auth], ['Status', cty.st], ['Static pressure', cty.psi ? cty.psi + ' psi' : '']].filter(function (p) { return p[1] != null && p[1] !== ''; }).map(function (p) { return '<div class="pprf"><span>' + E(p[0]) + '</span><b>' + E(String(p[1])) + '</b></div>'; }).join('') + '</div></section>' : '';
    var photos = '<section class="pprcard"><h3>Photos</h3>' + (a._att == null ? '<p class="dim">Loading…</p>' : a._att.length ? '<div class="pprphotos">' + a._att.map(function (u) { return '<a href="' + E(u) + '" target="_blank" rel="noopener"><img src="' + E(u) + '" alt="" loading="lazy"></a>'; }).join('') + '</div>' : '<p class="dim">No photos.</p>') + '</section>';
    var history = hist.length ? '<section class="pprcard"><h3>Other reports on this hydrant</h3><div class="pprlist">' + hist.map(card).join('') + '</div></section>' : '';
    var ck = '<aside class="pprside"><div class="pprcard pprck"><h3>Review checklist</h3><div class="pprcks">' + cks.map(function (c) { return '<div class="pprcki ' + c.st + ' on"><span class="dot"></span><span><b>' + E(c.label) + '</b><small>' + E(c.det) + '</small></span></div>'; }).join('') + '</div>' +
      (can && waiting ? '<div class="pprdec"><label class="pprl">Notes for the crew / record<textarea class="pprin" id="hyrNotes" rows="4" placeholder="What to fix, or anything the next reviewer should know">' + E(a.status === 'Needs Changes' ? '' : a.review_notes || '') + '</textarea></label>' +
        (a.status === 'Submitted' ? '<button class="pprbtn ghost wide" data-a="hyclaim">' + I('eye') + 'Mark In Review (I\'ve got it)</button>' : '') +
        '<div class="pprdecb"><button class="pprbtn warn" data-a="hyback">' + I('flag') + 'Send back</button><button class="pprbtn ok" data-a="hyok">' + I('check') + (a.in_service === 'Out of service' ? 'Confirm and approve' : 'Approve') + '</button></div>' +
        '<button class="pprbtn ghost wide" data-a="hyrej">' + I('x') + 'Reject (duplicate, wrong hydrant, not real)</button>' +
        '<div class="pprhint' + (bad ? ' bad' : '') + '">' + (bad ? bad + ' red item' + (bad > 1 ? 's' : '') + ': usually a send-back.' : a.in_service === 'Out of service' ? 'Approving confirms it out of service on the field map until a newer report is approved.' : 'Approving makes this the hydrant\'s current state; older approved reports of it become Superseded (the last flow test is kept).') + '</div></div>'
        : a.status === 'Approved' ? '<div class="pprdec">' + (a.report_type === 'Correction' ? '<button class="pprbtn' + (a.county_sent === 'Yes' ? ' ghost' : ' ok') + ' wide" data-a="hysent">' + I('check') + (a.county_sent === 'Yes' ? 'Marked sent to county GIS' : 'Mark sent to county GIS / water system') + '</button>' : '') + '<button class="pprbtn warn wide" data-a="hyretire">' + I('trash') + 'Retire (hydrant removed / record wrong)</button></div>' : '') + '</div></aside>';
    main().innerHTML = head + '<div class="pprgrid"><div class="pprcol">' + meta + '<section class="pprcard"><h3>Map</h3><div id="hyrMap" class="pprmap"></div><p class="dim" style="margin:6px 0 0">Gold: where the crew put it. Red ring: the county hydrant.</p></section>' + secs + county + photos + history + '</div>' + ck + '</div>';
    drawMap(a, cty);
  }
  function drawMap(a, cty) {
    var el = document.getElementById('hyrMap'); if (!el || !window.L) return; var Lf = window.L;
    var m = Lf.map(el, { zoomControl: true, attributionControl: true }); Lf.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 21, maxNativeZoom: 19, attribution: 'Esri, Maxar, Earthstar Geographics' }).addTo(m);
    Lf.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', { maxZoom: 21, maxNativeZoom: 19, opacity: 0.8 }).addTo(m);
    var pts = [];
    (H.county || []).forEach(function (c) { if (a._ll && meters(c.ll, a._ll) < 250) { Lf.circleMarker(c.ll, { radius: c === cty ? 11 : 7, color: '#C8102E', weight: 3, fillColor: '#fff', fillOpacity: 0.8 }).bindTooltip(E(c.name || String(c.id))).addTo(m); } });
    if (cty) pts.push(cty.ll);
    if (a._ll) { Lf.circleMarker(a._ll, { radius: 9, color: '#111', weight: 2, fillColor: '#FDB833', fillOpacity: 1 }).bindTooltip('Crew report').addTo(m); pts.push(a._ll); if (cty && meters(cty.ll, a._ll) > 3) Lf.polyline([cty.ll, a._ll], { color: '#FDB833', weight: 3, dashArray: '6 6' }).addTo(m); }
    if (pts.length > 1) m.fitBounds(pts, { padding: [60, 60], maxZoom: 20 }); else if (pts.length) m.setView(pts[0], 19); else m.setView([37.53, -79.85], 11);
    setTimeout(function () { m.invalidateSize(); }, 50);
  }

  // ---------- decisions (one all-or-nothing save on the Review view) ----------
  async function save(updates) {
    var res = await A.req(URL0 + '/applyEdits', { edits: [{ id: 0, updates: updates }], useGlobalIds: true, rollbackOnFailure: true }, true), bad = [];
    (Array.isArray(res) ? res : []).forEach(function (l) { (l.updateResults || []).forEach(function (x) { if (x && x.success === false) bad.push(x.error || {}); }); });
    if (bad.length) { var m = bad[0].description || bad[0].message || 'ArcGIS did not accept it'; throw new Error(CP.ppr && CP.ppr.whyFailed ? CP.ppr.whyFailed(m) : m); }
  }
  function notes() { var n = document.getElementById('hyrNotes'); return n ? n.value.trim() : ''; }
  async function decide(what) {
    var a = H.cur, now = Date.now(), up = { GlobalID: a.GlobalID, reviewer: me(), reviewed_date: now }, more = [], msg;
    if (what === 'claim') { up = { GlobalID: a.GlobalID, status: 'In Review', reviewer: me() }; msg = 'Marked In Review'; }
    else if (what === 'back') { up.status = 'Needs Changes'; up.review_notes = notes(); msg = 'Sent back'; }
    else if (what === 'rej') { up.status = 'Rejected'; up.review_notes = notes(); msg = 'Rejected: it is off the field map'; }
    else if (what === 'retire') { up = { GlobalID: a.GlobalID, status: 'Retired', reviewer: me(), reviewed_date: now }; msg = 'Retired'; }
    else if (what === 'sent') { up = { GlobalID: a.GlobalID, county_sent: 'Yes' }; msg = 'Marked sent to county GIS'; }
    else if (what === 'ok') {
      up.status = 'Approved'; up.review_notes = notes() || null;
      // the newest approved report is the hydrant's current state: older approved ones step aside, keeping the last flow test
      var olds = (await A.req(L0 + '/query', { where: "status = 'Approved' AND hyd_key = '" + sq(a.hyd_key) + "'", outFields: 'GlobalID,avail_20_gpm,nfpa_class,static_psi,residual_psi,flow_gpm,last_flow_date,found_date,report_type', returnGeometry: false })).features || [];
      olds = olds.map(function (f) { return f.attributes; }).filter(function (o) { return gk(o.GlobalID) !== gk(a.GlobalID); });
      if (a.avail_20_gpm) up.last_flow_date = a.found_date || now;
      else { var fl = olds.filter(function (o) { return o.avail_20_gpm; }).sort(function (x, y) { return (y.last_flow_date || y.found_date || 0) - (x.last_flow_date || x.found_date || 0); })[0]; if (fl) { up.avail_20_gpm = fl.avail_20_gpm; up.nfpa_class = fl.nfpa_class; up.last_flow_date = fl.last_flow_date || fl.found_date; if (!a.static_psi) up.static_psi = fl.static_psi; } }
      if (a.report_type === 'Flow test' && !a.avail_20_gpm) { var g = S.at20(a.static_psi, a.residual_psi, S.flowFromPitot(a.pitot_psi, a.outlet_in, a.outlet_coef) || a.flow_gpm); if (g) { up.avail_20_gpm = g; up.nfpa_class = S.classOf(g); up.last_flow_date = a.found_date || now; } }
      more = olds.map(function (o) { return { attributes: { GlobalID: o.GlobalID, status: 'Superseded' } }; });
      msg = (a.in_service === 'Out of service' ? 'Confirmed out of service' : 'Approved') + (more.length ? '; ' + more.length + ' older report' + (more.length > 1 ? 's' : '') + ' superseded' : '');
    }
    wait('Saving…');
    try { await save([{ attributes: up }].concat(more)); done(); U.toast(E(msg), 'ok', 5000); if (what === 'back' && up.review_notes) { try { await navigator.clipboard.writeText('Hydrant report ' + a.report_id + ' (' + (a.county_name || '') + ') was sent back: ' + up.review_notes); U.toast('Notes copied: paste them to the crew', 'ok', 5000); } catch (e) {} } H.stale = true; location.hash = what === 'claim' || what === 'sent' ? '#hy/open/' + gq(a.GlobalID) : '#hy'; if (what === 'claim' || what === 'sent') H.route(location.hash.slice(1)); }
    catch (e) { done(); U.toast('Not saved: ' + E(e.offline ? 'no connection' : (CP.ppr && CP.ppr.whyFailed ? CP.ppr.whyFailed(e.message) : e.message)), 'err', 12000); }
  }
  H.act = function (a, el) {
    if (a === 'hytab') { H.tab = el.dataset.v; listView(); return true; }
    if (a === 'hyreload') { H.stale = true; H.route('hy'); return true; }
    if (a === 'hyclaim') { decide('claim'); return true; }
    if (a === 'hyok') { var c = checks(H.cur).filter(function (x) { return x.st === 'bad'; }); if (c.length) U.confirm('Approve with red items?', E(c.map(function (x) { return x.label; }).join(', ')) + '.', 'Approve anyway', function () { decide('ok'); }); else decide('ok'); return true; }
    if (a === 'hyback') { if (!notes()) { U.toast('Write what the crew should fix first', 'err'); return true; } decide('back'); return true; }
    if (a === 'hyrej') { U.confirm('Reject this report?', 'It stays in the record as Rejected and comes off the field map. Nothing is deleted.', 'Reject', function () { decide('rej'); }, true); return true; }
    if (a === 'hyretire') { U.confirm('Retire this hydrant record?', 'Use it when the hydrant is gone or the record was wrong. It comes off the field map.', 'Retire', function () { decide('retire'); }, true); return true; }
    if (a === 'hysent') { if (H.cur.county_sent !== 'Yes') decide('sent'); return true; }
    if (a === 'hyfixcsv') { var rows = groups().fix, cols = ['report_id', 'county_id', 'county_name', 'water_system', 'fix_what', 'fix_detail', 'location_desc', 'crew_name', 'crew_unit', 'found_date']; var csv = [cols.concat(['lat', 'lon']).join(',')].concat(rows.map(function (r) { return cols.map(function (k) { return '"' + String(k === 'found_date' ? day(r[k]) : r[k] == null ? '' : r[k]).replace(/"/g, '""') + '"'; }).concat(r._ll ? [r._ll[0].toFixed(6), r._ll[1].toFixed(6)] : ['', '']).join(','); })).join('\n'); var b = new Blob([csv], { type: 'text/csv' }), l = document.createElement('a'); l.href = URL.createObjectURL(b); l.download = 'hydrant-corrections-' + new Date().toISOString().slice(0, 10) + '.csv'; l.click(); return true; }
    return false;
  };
  H.input = function (e) { if (e.target.id === 'hyrQ') { H.q = e.target.value; H.focusQ = true; listView(); return true; } return false; };
})(window.CP);

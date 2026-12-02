/* BEACON — Hydrants (inside the Preplan Builder and the Preplans app). Dec 2, 2026.
   Crews, no sign-in: tap a county hydrant on the map and Inspect it, Flow test it, Report a problem, or say the county map is
   wrong; or Add a missing hydrant / draft site. Reports go to the public add-only BOCO_Hydrants_Intake view, photos as
   attachments, and wait for the same approvers as preplans (Preplan Review → Hydrants). Out-of-service reports show on the
   field map at once, marked not yet confirmed. Works with no signal: reports wait on this iPad and go when there is one.
   The county Hydrants layer (county GIS) is only read, and cached on this iPad for no-signal use. Schema: hy.data.js. */
(function (CP) {
  'use strict';
  var A = CP.arc, U = CP.ui, E = CP.esc, I = U.icon, S = window.HY_SCHEMA, PB = CP.pb;
  var HY = CP.hy = { pane: 'home', sel: null, r: null, q: '', county: [], status: [], placing: false };
  var INTAKE = S.base + S.names.intake + '/FeatureServer/0', STATUS = S.base + S.names.status + '/FeatureServer/0';
  var QK = 'bcem.hy.reports.v1', CK = 'bcem.hy.county.v1', SK = 'bcem.hy.status.v1';
  var TYPES = [['Inspection', 'Inspect', 'check', 'Open it, check it, note what you find'], ['Flow test', 'Flow test', 'target', 'Static, residual and pitot: the app works out the flow'], ['Problem', 'Report a problem', 'warn', 'Out of service, damaged, blocked, leaking'], ['Correction', 'County map is wrong', 'pin', 'Wrong spot, wrong number, removed, wrong owner']];
  var FIXES = ['Location is wrong', 'Number / ID is wrong', 'Not there / removed', 'Owner / water system is wrong', 'Status is wrong', 'Other'];
  var DRAFT = ['Dry hydrant', 'Draft site', 'Cistern / tank'];

  // ---------- helpers ----------
  function guid() { var u = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }); return '{' + u.toUpperCase() + '}'; }
  function newId() { var d = new Date(), h = ''; for (var k = 0; k < 4; k++) h += (Math.random() * 16 | 0).toString(16); return 'HY-' + String(d.getFullYear()).slice(2) + CP.pad(d.getMonth() + 1) + '-' + h; }
  function meters(a, b) { if (!a || !b) return 1e12; var r = Math.PI / 180, x = (b[1] - a[1]) * r * Math.cos((a[0] + b[0]) / 2 * r), y = (b[0] - a[0]) * r; return 6371000 * Math.hypot(x, y); }
  function ft(m) { return m < 1000 ? Math.round(m * 3.281) + ' ft' : (m / 1609).toFixed(1) + ' mi'; }
  function day(ms) { return ms ? new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : ''; }
  function num(v) { if (v === '' || v == null) return null; var n = parseFloat(String(v).replace(/[^\d.]/g, '')); return isNaN(n) ? null : n; }
  function lget(k, d) { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } }
  function lput(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function queue() { return lget(QK, []); }
  function saveQ(q) { if (!lput(QK, q)) U.toast('This iPad is out of room: send what is waiting', 'err', 6000); }
  function render() { PB.render(); }
  function hydName(h) { var n = String(h.name || '').trim(); return n ? (/^\d/.test(n) ? 'Hydrant ' + n : n) : h.id != null ? 'Hydrant ' + h.id : 'Hydrant'; }

  // ---------- county hydrants and BEACON status (cached for no-signal use) ----------
  async function all(url, where, fields) { var out = [], off = 0; for (;;) { var r = await fetch(url + '/query?' + new URLSearchParams({ f: 'json', where: where, outFields: fields, returnGeometry: 'true', outSR: '4326', resultOffset: off, resultRecordCount: 1000 })).then(function (x) { return x.json(); }); if (r.error) throw new Error(r.error.message || 'not answering'); out = out.concat(r.features || []); if (!r.exceededTransferLimit || !(r.features || []).length) return out; off += r.features.length; } }
  HY.loadCounty = async function (force) {
    var c = lget(CK, null); if (c && c.rows) HY.county = c.rows;
    if (!force && c && Date.now() - c.t < 7 * 864e5) return;
    if (!navigator.onLine) return;
    try {
      var f = await all(S.county, '1=1', S.countyFields);
      HY.county = f.filter(function (x) { return x.geometry; }).map(function (x) { var a = x.attributes; return { oid: a.OBJECTID, id: a.Location_ID, name: a.Location_Name || '', loc: a.Location || '', auth: a.Authority || a.JurisdictionOwner || '', st: a.Operational_Status || '', psi: a.Static_Pressure, type: a.Hydrant_Type || '', color: a.Icon_Color || '', make: [a.Manufacturer, a.CastDate].filter(Boolean).join(' '), note: a.Comments || '', ll: [+x.geometry.y.toFixed(6), +x.geometry.x.toFixed(6)] }; });
      HY.county.forEach(function (h) { h.key = S.keyOfCounty(h.id, h.oid); });
      lput(CK, { t: Date.now(), rows: HY.county });
    } catch (e) { console.warn('county hydrants', e); }
  };
  HY.loadStatus = async function () {
    var c = lget(SK, null); if (c && c.rows) HY.status = c.rows;
    if (!navigator.onLine) return;
    try {
      var f = await all(STATUS, '1=1', 'OBJECTID,report_id,report_type,hyd_key,county_id,county_name,hyd_kind,water_system,in_service,problems,status,static_psi,avail_20_gpm,nfpa_class,found_date,reviewed_date,last_flow_date,location_desc,CreationDate');
      HY.status = f.map(function (x) { var a = x.attributes; a.ll = x.geometry ? [+x.geometry.y.toFixed(6), +x.geometry.x.toFixed(6)] : null; return a; });
      lput(SK, { t: Date.now(), rows: HY.status });
    } catch (e) { HY.statusErr = 1; }
  };
  // what BEACON knows now about one hydrant: an unconfirmed OOS beats the newest approved report
  HY.stateOf = function (key) {
    var rows = HY.status.filter(function (a) { return a.hyd_key === key; }); if (!rows.length) return null;
    var oos = rows.filter(function (a) { return a.status !== 'Approved' && a.in_service === 'Out of service'; }).sort(function (a, b) { return (b.CreationDate || 0) - (a.CreationDate || 0); })[0];
    var appr = rows.filter(function (a) { return a.status === 'Approved'; }).sort(function (a, b) { return (b.reviewed_date || 0) - (a.reviewed_date || 0); })[0];
    return { cur: oos || appr, unconfirmed: !!oos, appr: appr, flow: rows.filter(function (a) { return a.status === 'Approved' && a.avail_20_gpm; }).sort(function (a, b) { return (b.found_date || 0) - (a.found_date || 0); })[0] };
  };
  function stateChip(st) {
    if (!st || !st.cur) return '<span class="hychip">Not checked in BEACON yet</span>';
    var a = st.cur, cls = a.in_service === 'Out of service' ? 'bad' : a.in_service === 'Limited use' ? 'warn' : 'ok';
    return '<span class="hychip ' + cls + '">' + E(a.in_service || 'Checked') + (st.unconfirmed ? ' · reported, not yet confirmed' : ' · ' + day(a.reviewed_date || a.found_date)) + '</span>';
  }

  // ---------- the screen ----------
  HY.html = function () {
    return '<div class="hyx"><section class="hymaph" id="hyMapHost"></section><section class="hyside"><div class="hyscroll">' + side() + '</div></section></div>';
  };
  function side() {
    if (HY.pane === 'form' && HY.r) return form();
    if (HY.pane === 'hyd' && HY.sel) return hydCard();
    return homePane();
  }
  function homePane() {
    var q = queue(), wait = q.filter(function (r) { return !r.sent; }), sent = q.filter(function (r) { return r.sent; }).slice(-8).reverse();
    var hits = HY.q ? HY.county.filter(function (h) { var t = (h.id + ' ' + h.name + ' ' + h.loc + ' ' + h.auth).toLowerCase(); return HY.q.toLowerCase().split(/\s+/).every(function (w) { return t.indexOf(w) >= 0; }); }).slice(0, 12) : HY.near || [];
    var h = '<div class="hyhead"><h2>' + I('target') + 'Hydrants</h2><p>Tap a hydrant on the map, or find the ones near you. Anything you send goes to the preplan approver; an <b>out of service</b> report shows on the field map right away.</p></div>';
    if (HY.placing) return h + '<div class="cbpick"><div><b>Tap the map</b> where the missing hydrant or water source is</div><button class="btn ghost" data-pb="hyaddx">Cancel</button></div><div class="row"><button class="btn" data-pb="hygpsadd">' + I('pin') + 'It is where I am standing</button></div>';
    h += '<div class="hybig"><button class="btn pri" data-pb="hynear">' + I('pin') + 'Hydrants near me</button><button class="btn" data-pb="hyadd">' + I('plus') + 'Add missing</button></div>';
    h += '<input class="in hyq" id="hyQ" type="search" placeholder="Find by number, name or street" value="' + E(HY.q) + '" autocomplete="off">';
    if (!HY.county.length) h += '<div class="warnbox">' + (navigator.onLine ? 'Loading the county hydrants…' : 'The county hydrants load the first time there is a connection. You can still add a hydrant from where you stand.') + '</div>';
    if (hits.length) h += '<div class="hylist">' + hits.map(function (x) { var st = HY.stateOf(x.key); return '<button class="pbrow" data-pb="hysel" data-a="' + E(x.key) + '"><b>' + E(hydName(x)) + '</b><span>' + E([x.loc, x.auth, x._m != null ? ft(x._m) + ' away' : ''].filter(Boolean).join(' · ')) + '</span>' + stateChip(st) + '</button>'; }).join('') + '</div>';
    else if (HY.q) h += '<p class="dim">No county hydrant matches. If it is not on the map, add it.</p>';
    h += '<div class="hyleg"><span><i class="d ok"></i>In service</span><span><i class="d warn"></i>Limited</span><span><i class="d bad"></i>Out of service</span><span><i class="d blue"></i>Draft / dry / tank</span><span><i class="d cty"></i>County, not checked yet</span></div>';
    if (wait.length) h += '<h3 class="hyh">Waiting to send <span>' + wait.length + '</span></h3><div class="hylist">' + wait.map(qRow).join('') + '</div><div class="row"><button class="btn pri" data-pb="hysend"' + (navigator.onLine ? '' : ' disabled') + '>' + I('up') + (navigator.onLine ? 'Send now' : 'Sends when there is a connection') + '</button></div>';
    if (sent.length) h += '<h3 class="hyh">Sent from this iPad</h3><div class="hylist">' + sent.map(qRow).join('') + '</div>';
    return h;
  }
  function qRow(r) { return '<div class="pbrow sm"><b>' + E(r.a.report_type + ' · ' + (r.a.county_name || r.a.location_desc || r.a.report_id)) + '</b><span>' + E((r.sent ? 'Sent ' + day(r.sent) : r.err ? 'Not sent yet: ' + r.err : 'Saved ' + day(r.t)) + (r.ph && r.ph.length ? ' · ' + r.ph.length + ' photo' + (r.ph.length > 1 ? 's' : '') : '')) + '</span></div>'; }
  function hydCard() {
    var x = HY.sel, st = HY.stateOf(x.key), fl = st && st.flow;
    var h = '<button class="btn ghost hyback" data-pb="hyhome">' + I('home') + 'All hydrants</button>';
    h += '<div class="hycard"><div class="hyt"><b>' + E(hydName(x)) + '</b>' + stateChip(st) + '</div>' +
      '<dl>' + [['Where', x.loc], ['Water system', x.auth], ['County status', { INUSE: 'In use', PR: 'Private', OS: 'Out of service' }[x.st] || x.st], ['Static pressure (county)', x.psi ? x.psi + ' psi' : ''], ['Type', x.type], ['Make', x.make], ['County note', x.note], ['Last BEACON flow test', fl ? fl.avail_20_gpm + ' gpm at 20 psi (class ' + (fl.nfpa_class || S.classOf(fl.avail_20_gpm)) + '), ' + day(fl.found_date) : ''], ['Location ID', x.id]].filter(function (p) { return p[1] != null && p[1] !== ''; }).map(function (p) { return '<dt>' + E(p[0]) + '</dt><dd>' + E(String(p[1])) + '</dd>'; }).join('') + '</dl></div>';
    if (st && st.cur && st.cur.problems) h += '<div class="warnbox">' + E((st.unconfirmed ? 'Reported: ' : 'Last approved report: ') + st.cur.problems) + '</div>';
    h += '<div class="hyacts">' + TYPES.map(function (t) { return '<button class="hyact" data-pb="hystart" data-a="' + E(t[0]) + '">' + I(t[2]) + '<b>' + E(t[1]) + '</b><span>' + E(t[3]) + '</span></button>'; }).join('') + '</div>';
    return h;
  }

  // ---------- a report ----------
  function blank(type, x, ll) {
    var me = CP.store.prefs().hyMe || CP.store.prefs().pbMe || {};
    var a = { report_id: newId(), report_type: type, found_date: Date.now(), crew_name: me.name || me.by || '', crew_unit: me.unit || '', in_service: type === 'Problem' ? 'Out of service' : type === 'Correction' ? null : 'In service', outlet_in: 2.5, outlet_coef: 0.9 };
    if (x) { a.hyd_key = x.key; a.county_id = x.id; a.county_name = hydName(x); a.water_system = x.auth; a.location_desc = x.loc; a.hyd_kind = x.st === 'PR' ? 'Private' : x.type === 'Dry Hydrant' ? 'Dry hydrant' : 'Municipal'; }
    else { a.hyd_key = a.report_id; a.hyd_kind = 'Municipal'; a.county_name = null; }
    return { gid: guid(), a: a, ll: ll || (x && x.ll), ph: [], fix: [], probs: [], t: Date.now() };
  }
  function seg(k, opts, cur) { return '<div class="pbseg">' + opts.map(function (o) { return '<button type="button" class="' + (cur === o ? 'on' : '') + '" data-pb="hyseg" data-a="' + E(k + '|' + o) + '">' + E(o) + '</button>'; }).join('') + '</div>'; }
  function fld(k, label, o) { o = o || {}; var v = HY.r.a[k]; return '<label class="f' + (o.wide ? ' wide' : '') + '"><span>' + E(label) + '</span>' + (o.area ? '<textarea class="in" data-hy="' + k + '" rows="3">' + E(v || '') + '</textarea>' : '<input class="in" data-hy="' + k + '"' + (o.n ? ' inputmode="decimal"' : '') + ' value="' + E(v == null ? '' : v) + '" placeholder="' + E(o.ph || '') + '">') + '</label>'; }
  function row(label, inner, wide) { return '<div class="f' + (wide ? ' wide' : '') + '"><span>' + E(label) + '</span>' + inner + '</div>'; }
  function chips(list, on, act) { return '<div class="hychips">' + list.map(function (p) { return '<button type="button" class="' + (on.indexOf(p) >= 0 ? 'on' : '') + '" data-pb="' + act + '" data-a="' + E(p) + '">' + E(p) + '</button>'; }).join('') + '</div>'; }
  function flowCalc() {
    var a = HY.r.a, q = S.flowFromPitot(num(a.pitot_psi), num(a.outlet_in), num(a.outlet_coef));
    if (q) a.flow_gpm = q;
    var g = S.at20(num(a.static_psi), num(a.residual_psi), num(a.flow_gpm)); a.avail_20_gpm = g; a.nfpa_class = S.classOf(g);
    return g;
  }
  function form() {
    var r = HY.r, a = r.a, t = a.report_type, isNew = t === 'New hydrant', draft = DRAFT.indexOf(a.hyd_kind) >= 0;
    var h = '<button class="btn ghost hyback" data-pb="hyback">' + I('x') + 'Cancel</button>';
    h += '<div class="hyhead"><h2>' + E(t === 'Correction' ? 'County map is wrong' : t) + '</h2><p>' + E(isNew ? 'A hydrant or water source the county map does not show.' : a.county_name + (a.location_desc ? ' · ' + a.location_desc : '')) + '</p></div><div class="pbform">';
    if (isNew) {
      h += row('Kind of water source', seg('hyd_kind', S.domains.hyd_kind, a.hyd_kind), true) + fld('water_system', draft ? 'Owner / property' : 'Water system / owner', { ph: draft ? 'Property owner' : 'WVWA, Town of Fincastle, private…' }) + fld('location_desc', 'Where it is', { ph: 'Across from 105 Main St, behind the shed…' });
      h += '<div class="f wide"><span>Location</span><div class="row"><span class="dim">' + (r.ll ? 'Placed on the map. Drag the marker if it is off.' : 'Not placed yet.') + '</span><button type="button" class="btn" data-pb="hymove">' + I('pin') + 'Place on the map</button></div></div>';
    }
    if (t === 'Correction') {
      h += row('What is wrong', chips(FIXES, r.fix, 'hyfix'), true) + fld('fix_detail', 'What it should be', { wide: true, area: true, ph: 'The right number, owner or status; or "removed during the 2025 road work"' });
      h += '<div class="f wide"><span>Right location</span><div class="row"><span class="dim">' + (r.moved ? 'Moved to where it really is.' : 'If the spot is wrong, drag the gold marker on the map to where the hydrant really is.') + '</span></div></div>';
    }
    if (t !== 'Correction') h += row('Found it', seg('in_service', S.domains.in_service, a.in_service), true);
    if (t === 'Problem' || t === 'Inspection' || (isNew && !draft)) h += row(t === 'Problem' ? 'What is wrong' : 'Problems found (if any)', chips(S.problems, r.probs, 'hyprob'), true);
    if (t === 'Inspection' || (isNew && !draft)) {
      h += row('Opened and flowed', seg('opened_ok', S.domains.yn, a.opened_ok)) + row('Drained after closing', seg('drains_ok', S.domains.yn, a.drains_ok)) + row('Caps and threads good', seg('caps_ok', S.domains.yn, a.caps_ok)) + row('3 ft clear all round', seg('clear_ok', S.domains.yn, a.clear_ok));
      h += fld('outlets', 'Outlets', { ph: '2 × 2½ in + 4½ in steamer' }) + row('Steamer outlet', seg('steamer', S.domains.yn, a.steamer)) + row('Bonnet / cap color', seg('cap_color', S.domains.cap_color, a.cap_color), true) + fld('static_psi', 'Static pressure (psi), if you read it', { n: 1 });
    }
    if (isNew && draft) h += fld('capacity_gal', 'Water available (gallons)', { n: 1, ph: 'Pond: leave blank; tank: size' }) + fld('lift_ft', 'Draft lift (ft)', { n: 1 }) + fld('supply_notes', 'Access and draft notes', { wide: true, area: true, ph: 'All-weather access? Turnaround? Freezes? Pipe size…' });
    if (t === 'Flow test') {
      var g = flowCalc();
      h += '<p class="dim wide" style="grid-column:1/-1;margin:0">Read static with nothing flowing, then open the flow hydrant and read residual here and pitot at the flowing outlet.</p>';
      h += fld('static_psi', 'Static (psi)', { n: 1 }) + fld('residual_psi', 'Residual (psi)', { n: 1 }) + fld('pitot_psi', 'Pitot (psi)', { n: 1 }) + row('Flowing outlet (in)', seg('outlet_in', ['2.5', '4.5'], String(a.outlet_in))) + row('Outlet coefficient', seg('outlet_coef', ['0.9', '0.8', '0.7'], String(a.outlet_coef)) + '<small class="dim">0.9 smooth and rounded, 0.8 square, 0.7 square and projecting</small>') + fld('flow_gpm', 'Flow during test (gpm)', { n: 1, ph: 'Worked out from pitot' }) + fld('flow_hyd', 'Flowing hydrant (if not this one)', { ph: 'Number of the hydrant you opened' });
      h += '<div class="hycalc wide">' + (g ? '<b>' + g.toLocaleString() + ' gpm</b> available at 20 psi · NFPA class <b>' + a.nfpa_class + '</b> · paint: ' + E(S.colorOf(a.nfpa_class)) : 'Enter static, residual and pitot (or flow) to work out the flow at 20 psi.') + '</div>';
      h += row('Bonnet / cap color now', seg('cap_color', S.domains.cap_color, a.cap_color), true);
    }
    h += fld('notes', 'Notes', { wide: true, area: true }) + '</div>';
    h += '<h3 class="hyh">Photos <span>' + r.ph.length + '</span></h3><div class="row"><button type="button" class="btn" data-pb="hycam">' + I('plus') + 'Take a photo</button><button type="button" class="btn" data-pb="hylib">' + I('up') + 'Choose photos</button></div>' +
      (r.ph.length ? '<div class="pbphotos">' + r.ph.map(function (p, i) { return '<button type="button" data-pb="hyphdel" data-a="' + i + '"><img src="' + E(p.th) + '" alt=""><span>Remove</span></button>'; }).join('') + '</div>' : '');
    h += '<div class="pbform" style="margin-top:12px">' + '<label class="f"><span>Date checked</span><input class="in" type="date" data-hy="found_date_txt" value="' + new Date(a.found_date - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10) + '"></label>' + fld('crew_name', 'Your name') + fld('crew_unit', 'Unit / station', { ph: 'E1, Station 3…' }) + '</div>';
    var miss = missing(); h += (miss.length ? '<div class="warnbox">Still needed: ' + E(miss.join(', ')) + '</div>' : '');
    h += '<div class="row pbact"><button class="btn pri pbbig" data-pb="hysave"' + (miss.length ? ' disabled' : '') + '>' + I('up') + 'Send to the approver</button></div><p class="dim">' + (navigator.onLine ? 'It goes now.' : 'No connection: it waits on this iPad and goes when there is one.') + '</p>';
    return h;
  }
  function missing() {
    var r = HY.r, a = r.a, m = [];
    if (!r.ll) m.push('location on the map');
    if (!a.crew_name) m.push('your name');
    if (a.report_type === 'Problem' && !r.probs.length && !a.notes) m.push('what is wrong');
    if (a.report_type === 'Correction' && !r.fix.length) m.push('what is wrong on the map');
    if (a.report_type === 'Correction' && !a.fix_detail && !r.moved) m.push('what it should be (or move the marker)');
    if (a.report_type === 'Flow test' && !(num(a.static_psi) && num(a.residual_psi) && (num(a.pitot_psi) || num(a.flow_gpm)))) m.push('static, residual and pitot');
    if (a.report_type === 'New hydrant' && !a.location_desc) m.push('where it is');
    return m;
  }

  // ---------- map ----------
  HY.mount = function () {
    var host = document.getElementById('hyMapHost'); if (!host) return;
    if (!window.L || !CP.map) { host.innerHTML = '<div class="empty" style="margin:30px">The map needs a connection the first time it opens.</div>'; return; }
    if (!HY.mapEl) {
      HY.mapEl = document.createElement('div'); HY.mapEl.className = 'cbmapel'; host.appendChild(HY.mapEl);
      var m = HY.map = CP.map.create(HY.mapEl, { center: [37.53, -79.85], zoom: 12 });
      try { var bm = m._cpBase; Object.keys(bm).forEach(function (k) { if (m.hasLayer(bm[k])) m.removeLayer(bm[k]); }); bm.Imagery.addTo(m); } catch (e) {}
      HY.lyr = window.L.layerGroup().addTo(m);
      m.on('click', function (e) { if (HY.placing) place([+e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6)]); });
      m.on('moveend', draw);
    } else host.appendChild(HY.mapEl);
    HY.mapEl.classList.toggle('placing', !!HY.placing);
    // keep the panel's scroll place while a report is being filled in; start at the top on a new screen
    var sc = document.querySelector('.hyscroll'), key = HY.pane + '|' + (HY.r ? HY.r.gid : HY.sel ? HY.sel.key : '');
    if (sc) { if (key === HY._sk) sc.scrollTop = HY._st || 0; else HY._st = 0; HY._sk = key; sc.addEventListener('scroll', function () { HY._st = sc.scrollTop; }, { passive: true }); }
    setTimeout(function () { HY.map.invalidateSize(); draw(); }, 60);
  };
  function colorOf(st) { if (!st || !st.cur) return null; var a = st.cur; return a.in_service === 'Out of service' ? '#C8102E' : a.in_service === 'Limited use' ? '#ff9f1c' : DRAFT.indexOf(a.hyd_kind) >= 0 ? '#3fa9ff' : '#2FBF71'; }
  function draw() {
    var Lf = window.L, G = HY.lyr, m = HY.map; if (!G || !m) return; G.clearLayers();
    var b = m.getBounds().pad(0.2), z = m.getZoom(), sel = HY.sel && HY.sel.key;
    if (z >= 11) HY.county.forEach(function (x) {
      if (!b.contains(x.ll) && x.key !== sel) return;
      var st = HY.stateOf(x.key), c = colorOf(st), on = x.key === sel;
      var mk = Lf.circleMarker(x.ll, { radius: on ? 12 : z >= 17 ? 9 : z >= 14 ? 7 : 5, color: on ? '#FDB833' : c || '#C8102E', weight: on ? 4 : 3, fillColor: c ? c : '#fff', fillOpacity: 0.9 });
      mk.bindTooltip(E(hydName(x)) + (st && st.cur ? '<br>' + E(st.cur.in_service + (st.unconfirmed ? ' (reported)' : '')) : ''), { direction: 'top' });
      mk.on('click', function (e) { Lf.DomEvent.stopPropagation(e); if (HY.placing) return; act.hysel(x.key); }); G.addLayer(mk);
      if (st && st.unconfirmed) G.addLayer(Lf.marker(x.ll, { interactive: false, icon: Lf.divIcon({ className: '', iconSize: [0, 0], html: '<b class="hyx-oos">OOS?</b>' }) }));
    });
    // hydrants BEACON crews added (approved), and the one being placed or moved
    var seen = {}; HY.status.filter(function (a) { return a.ll && /^HY-/.test(a.hyd_key || '') && !seen[a.hyd_key] && (seen[a.hyd_key] = 1); }).forEach(function (a) {
      var st = HY.stateOf(a.hyd_key), c = colorOf(st) || '#3fa9ff'; if (st && st.cur && st.cur.ll) a = Object.assign({}, a, { ll: st.cur.ll });
      var mk = Lf.circleMarker(a.ll, { radius: 9, color: '#fff', weight: 2, fillColor: c, fillOpacity: 1 }).bindTooltip(E(a.county_name || a.location_desc || a.hyd_kind));
      mk.on('click', function (e) { Lf.DomEvent.stopPropagation(e); act.hysel(a.hyd_key); }); G.addLayer(mk);
    });
    if (HY.pane === 'form' && HY.r && HY.r.ll) {
      var pin = Lf.marker(HY.r.ll, { draggable: true, zIndexOffset: 900, icon: CP.map.pinIcon('#FDB833', 'H', 30) });
      pin.on('dragend', function (ev) { var p = ev.target.getLatLng(); HY.r.ll = [+p.lat.toFixed(6), +p.lng.toFixed(6)]; HY.r.moved = HY.r.a.report_type === 'Correction' && meters(HY.r.ll, HY.r.ll0) > 2; render(); });
      G.addLayer(pin);
    }
    if (z < 11) { if (!HY._zt) { HY._zt = 1; U.toast('Zoom in to see hydrants', 'ok', 2500); } }
  }
  function place(p) { HY.placing = false; if (HY.r) { HY.r.ll = p; HY.pane = 'form'; } else { HY.r = blank('New hydrant', null, p); HY.pane = 'form'; } render(); }
  function locate() { return new Promise(function (ok, no) { if (!navigator.geolocation) return no(new Error('This iPad is not sharing its location.')); navigator.geolocation.getCurrentPosition(function (g) { ok([+g.coords.latitude.toFixed(6), +g.coords.longitude.toFixed(6), g.coords.accuracy]); }, function () { no(new Error('Location is off for this app. Allow it in Settings, or tap the map instead.')); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 }); }); }

  // ---------- photos ----------
  function shrink(file, max, q) { return new Promise(function (ok, no) { var u = URL.createObjectURL(file), im = new Image(); im.onload = function () { var s = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', q)); }; im.onerror = function () { no(new Error('That file is not a picture')); }; im.src = u; }); }
  function pick(cam) {
    var i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; if (cam) i.setAttribute('capture', 'environment'); else i.multiple = true;
    i.onchange = async function () { for (var f of Array.from(i.files || [])) { try { var full = await shrink(f, 1600, 0.82), th = await shrink(f, 240, 0.6), k = 'hy:' + CP.uid(); await PB.store.blobPut(k, full); HY.r.ph.push({ k: k, th: th }); } catch (e) { U.toast(E(e.message), 'err'); } } render(); };
    i.click();
  }

  // ---------- sending ----------
  function attrs(r) {
    var a = JSON.parse(JSON.stringify(r.a)), out = {};
    a.problems = r.probs.join(', ') || null; a.fix_what = r.fix.join(', ') || null;
    if (a.report_type === 'New hydrant' && !a.county_name) a.county_name = ((a.hyd_kind || 'Hydrant') + (a.location_desc ? ' · ' + a.location_desc : '')).slice(0, 80);
    S.fields.forEach(function (f) { if (S.intakeHide.indexOf(f[0]) >= 0) return; var v = a[f[0]]; if (v === '' || v === undefined) v = null; if (v != null && (f[1] === 'I' || f[1] === 'D')) { v = num(v); if (v != null && f[1] === 'I') v = Math.round(v); } if (v != null && f[1] === 'S' && f[3]) v = String(v).slice(0, f[3]); out[f[0]] = v; });
    out.GlobalID = r.gid; return out;
  }
  async function edits(body) {
    var res = await A.req(S.base + S.names.intake + '/FeatureServer/applyEdits', { edits: body, useGlobalIds: true, rollbackOnFailure: true }, true), bad = [];
    (Array.isArray(res) ? res : []).forEach(function (l) { (l.addResults || []).concat((l.attachments || {}).addResults || []).forEach(function (x) { if (x && x.success === false) bad.push(x.error || {}); }); });
    if (bad.length && !bad.every(function (e) { return /duplicate|unique|already exists|violation/i.test((e.description || '') + (e.message || '')); })) throw new Error(bad[0].description || bad[0].message || 'ArcGIS did not accept it');
  }
  HY.sendOne = async function (r) {
    if (!r.added) { await edits([{ id: 0, adds: [{ attributes: attrs(r), geometry: { x: r.ll[1], y: r.ll[0], spatialReference: { wkid: 4326 } } }] }]); r.added = Date.now(); }
    for (var p of r.ph) {
      if (p.sent) continue; var data = await PB.store.blobGet(p.k); if (!data) { p.sent = 1; continue; }
      await edits([{ id: 0, attachments: { adds: [{ globalId: guid(), parentGlobalId: r.gid, contentType: 'image/jpeg', name: r.a.report_id + '-' + Date.now() + '.jpg', data: String(data).replace(/^data:[^,]*,/, '') }] } }]);
      p.sent = 1; PB.store.blobDel(p.k).catch(function () {});
    }
    r.sent = Date.now(); delete r.err;
  };
  HY.sendAll = async function () {
    if (HY._busy || !navigator.onLine) { if (navigator.onLine) HY._again = true; return; } HY._busy = true; var n = 0, bad = 0, tried = {};
    // write back one report at a time over the queue as it is now, so a report saved while this runs is never lost
    var put = function (r) { var cur = queue(), i = cur.findIndex(function (x) { return x.gid === r.gid; }); if (i >= 0) cur[i] = r; else cur.push(r); saveQ(cur); };
    try { for (;;) { var r = queue().find(function (x) { return !x.sent && !tried[x.gid]; }); if (!r) break; tried[r.gid] = 1; try { await HY.sendOne(r); n++; } catch (e) { r.err = e.offline ? 'no connection' : e.message; bad++; } put(r); } }
    finally { HY._busy = false; }
    saveQ(queue().filter(function (r) { return !r.sent || Date.now() - r.sent < 30 * 864e5; }));
    if (n) { U.toast(n + ' hydrant report' + (n > 1 ? 's' : '') + ' sent to the approver', 'ok', 5000); HY.loadStatus().then(function () { if (PB.view === 'hy') render(); }); }
    if (bad) U.toast(bad + ' not sent yet. They wait on this iPad.', 'err', 6000);
    if (PB.view === 'hy') render();
    if (HY._again) { HY._again = false; HY.sendAll(); }
  };

  // ---------- actions (through the Builder's data-pb clicks) ----------
  var act = PB.act;
  act.hy = async function () {
    PB.view = 'hy'; HY.pane = HY.pane === 'form' && HY.r ? 'form' : HY.sel ? 'hyd' : 'home'; render();
    if (!HY.county.length || !HY._loaded) { HY._loaded = 1; await Promise.all([HY.loadCounty(), HY.loadStatus()]); render(); }
    HY.sendAll();
  };
  act.hyhome = function () { HY.pane = 'home'; HY.sel = null; HY.r = null; HY.placing = false; render(); };
  act.hysel = function (key) {
    var x = HY.county.find(function (h) { return h.key === key; });
    if (!x) { var st = HY.stateOf(key), a = (st && st.cur) || HY.status.find(function (s) { return s.hyd_key === key; }); if (a) x = { key: key, id: null, name: a.county_name || a.location_desc || a.hyd_kind || 'Added hydrant', loc: a.location_desc || '', auth: a.water_system || '', st: '', ll: a.ll, type: a.hyd_kind }; }
    if (!x) return; HY.sel = x; HY.pane = 'hyd'; HY.r = null; render(); if (HY.map) HY.map.setView(x.ll, Math.max(HY.map.getZoom(), 18));
  };
  act.hystart = function (type) { var x = HY.sel; if (!x) return; HY.r = blank(type, x); HY.r.ll0 = x.ll.slice(); if (x.id == null && x.key) { HY.r.a.county_id = null; HY.r.a.hyd_key = x.key; } HY.pane = 'form'; render(); };
  act.hyback = function () { if (HY.r && (HY.r.ph.length || HY.r.a.notes)) return U.confirm('Throw this report away?', 'Nothing has been sent.', 'Throw away', function () { HY.r.ph.forEach(function (p) { PB.store.blobDel(p.k).catch(function () {}); }); HY.r = null; HY.pane = HY.sel ? 'hyd' : 'home'; render(); }); HY.r = null; HY.pane = HY.sel ? 'hyd' : 'home'; render(); };
  act.hyseg = function (v) { var i = v.indexOf('|'), k = v.slice(0, i), val = v.slice(i + 1); HY.r.a[k] = HY.r.a[k] === val && k !== 'outlet_in' && k !== 'outlet_coef' && k !== 'hyd_kind' && k !== 'in_service' ? null : (k === 'outlet_in' || k === 'outlet_coef' ? +val : val); render(); };
  act.hyprob = function (p) { var l = HY.r.probs, i = l.indexOf(p); if (i >= 0) l.splice(i, 1); else l.push(p); render(); };
  act.hyfix = function (p) { var l = HY.r.fix, i = l.indexOf(p); if (i >= 0) l.splice(i, 1); else l.push(p); render(); };
  act.hycam = function () { pick(true); }; act.hylib = function () { pick(false); };
  act.hyphdel = function (i) { var p = HY.r.ph.splice(+i, 1)[0]; if (p) PB.store.blobDel(p.k).catch(function () {}); render(); };
  act.hyadd = function () { HY.sel = null; HY.r = null; HY.placing = true; HY.pane = 'home'; render(); };
  act.hyaddx = function () { HY.placing = false; render(); };
  act.hymove = function () { HY.placing = true; HY.pane = 'home'; render(); };
  act.hygpsadd = function () { return locate().then(function (p) { if (HY.map) HY.map.setView(p, 19); place(p.slice(0, 2)); }); };
  act.hynear = function () {
    return locate().then(function (p) { HY.q = ''; HY.near = HY.county.map(function (x) { x._m = meters(p, x.ll); return x; }).sort(function (a, b) { return a._m - b._m; }).slice(0, 8); HY.pane = 'home'; render(); if (HY.map) HY.map.setView(p, 18); if (!HY.near.length) U.toast('The county hydrants have not loaded yet', 'err'); });
  };
  act.hysave = async function () {
    var r = HY.r; if (!r || missing().length) return;
    CP.store.setPref('hyMe', { name: r.a.crew_name, unit: r.a.crew_unit });
    var q = queue(); r.t = Date.now(); q.push(r); saveQ(q);
    var typ = r.a.report_type; HY.r = null; HY.pane = HY.sel ? 'hyd' : 'home'; render();
    U.toast(typ + ' saved' + (navigator.onLine ? ', sending…' : '. It goes when there is a connection.'), 'ok', 4000);
    // an out-of-service report shows on this iPad's map right away too
    if (r.a.in_service === 'Out of service') { HY.status.push({ hyd_key: r.a.hyd_key, report_type: typ, in_service: 'Out of service', status: 'Submitted', problems: r.probs.join(', '), CreationDate: Date.now(), ll: r.ll }); draw(); }
    HY.sendAll();
  };
  act.hysend = function () { HY.sendAll(); };

  // typing in the report and the search box
  document.addEventListener('input', function (e) {
    var el = e.target;
    if (el.id === 'hyQ') { HY.q = el.value; clearTimeout(HY._qt); HY._qt = setTimeout(function () { render(); var q = document.getElementById('hyQ'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }, 250); return; }
    if (!el.dataset || !el.dataset.hy || !HY.r) return;
    var k = el.dataset.hy; if (k === 'found_date_txt') { HY.r.a.found_date = el.value ? new Date(el.value + 'T12:00:00').getTime() : Date.now(); return; }
    HY.r.a[k] = el.value;
  });
  document.addEventListener('change', function (e) { var el = e.target; if (el.dataset && el.dataset.hy && HY.r) { if (el.dataset.hy === 'flow_gpm') HY.r.a.pitot_psi = null; if (/psi|flow_gpm|crew_name|location_desc|fix_detail|notes/.test(el.dataset.hy)) { clearTimeout(HY._rt); HY._rt = setTimeout(function () { var f = document.activeElement, k = f && f.dataset && f.dataset.hy; render(); if (k) { var n = document.querySelector('[data-hy="' + k + '"]'); if (n) n.focus(); } }, 0); } } });
  window.addEventListener('online', function () { HY.sendAll(); });
  window.addEventListener('resize', function () { if (HY.map) setTimeout(function () { HY.map.invalidateSize(); }, 80); });
  // waiting reports go quietly whenever the Builder opens with a connection
  setTimeout(function () { if (queue().some(function (r) { return !r.sent; })) HY.sendAll(); }, 4000);
})(window.CP);

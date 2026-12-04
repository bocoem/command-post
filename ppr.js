/* FIRE PREPLANS — Preplan Review (preplan-review.html)
   For approvers (BOCO Role – Preplans (Review)): the queue, the whole preplan on one screen (map, every field, hazmat,
   contacts, photos, what changed since the approved version), a review checklist, and Approve / Send back / Retire.
   Approvers can also edit any part of a preplan (fields, pin, map items, outlines, hazmat, contacts, photo captions): ppe.js.
   For chiefs and ICs (BOCO Role – Preplans (Protected)): the approved library, read only.
   Everyone with access: a printable preplan with an embedded map (Print → Save as PDF), full or field copy.
   All data stays in ArcGIS (BOCO_Preplans_Review / _Protected views). Approval writes the same things the Survey123
   review form does: the site's status, reviewer, date and notes, the status stamps on every related row, and it
   supersedes the older approved version of an update. Approval is the only switch the field views use. */
(function (CP) {
  'use strict';
  var A = CP.arc, U = CP.ui, E = CP.esc, I = U.icon, S = window.PB_SCHEMA;
  var R = CP.ppr = { mode: null, list: [], cur: null };
  // Saving decisions and edits needs an ArcGIS role that can edit features (group membership alone isn't enough). Checked once at sign-in.
  R.WRITES = ['edit', 'claim', 'back', 'approve', 'renew', 'supold', 'retire', 'startpp', 'asgsave', 'asgcancel', 'ppe-save', 'hyclaim', 'hyok', 'hyback', 'hyrej', 'hyretire', 'hysent'];
  R.writeOk = function (priv) { priv = priv || []; return priv.some(function (p) { return p === 'features:user:edit' || p === 'features:user:fullEdit' || /^portal:admin:/.test(p); }); };
  R.roleName = function () { var w = R.who || {}; var r = { org_admin: 'Administrator', org_publisher: 'Publisher', org_user: 'User', org_viewer: 'Viewer' }[w.roleId || w.role]; return r || (w.roleId ? 'a custom role' : (w.role || 'unknown')); };
  R.noWriteText = function () { return 'Your ArcGIS account (' + (R.who && R.who.role ? 'role: ' + R.roleName() : 'its role') + ') can open preplans but can\'t save changes. You\'re in the right group already; the county ArcGIS administrator needs to change your role to one that can edit features (User or Data Editor), then sign out and back in here.'; };
  R.whyFailed = function (msg) { msg = String(msg || ''); return /permission|not authori[sz]ed|access denied|does not have|privilege|\b403\b|not allowed/i.test(msg) ? 'ArcGIS refused the save for this account. ' + (R.canWrite === false ? R.noWriteText() : 'If you are already in BOCO Role – Preplans (Review), your ArcGIS role is the likely cause: the county ArcGIS administrator needs to give it a role that can edit features (User or Data Editor).') : msg; };
  try { R.framed = window.top !== window.self; } catch (e) { R.framed = true; }
  var SVC = { review: S.base + S.names.review + '/FeatureServer', prot: S.base + S.names.protected + '/FeatureServer' };
  var TABLES = ['Preplan_Features', 'Preplan_Footprints', 'Preplan_Hazmat', 'Preplan_Contacts', 'Preplan_Photos'];
  var REVIEW_FORM = 'f0568d791f9241ed805bb126fc41107a', DASH = '4f1d541ca2e54d4dad313641f252f459';
  var APP = 'https://experience.arcgis.com/experience/4c30bafd19354e7a99a58dc330dd39ea';
  var WAIT = ['Submitted', 'In Review', 'Needs Changes'];
  var FT = {}; S.features.forEach(function (f) { FT[f[0]] = { code: f[0], short: f[1], name: f[2], color: f[3], shape: f[4], group: f[5] }; });
  var SIDEC = { A: ['#ff3b3b', '#fff'], B: ['#f2f2f2', '#111'], C: ['#3fa9ff', '#fff'], D: ['#2FBF71', '#fff'] };
  var SENS_SITE = ['knox_location', 'gate_code', 'occupant_notes', 'reviewer', 'review_notes'];

  // ---------- small helpers ----------
  function gk(g) { return String(g || '').toUpperCase().replace(/[{}]/g, ''); }
  function gq(g) { return String(g || '').replace(/[^0-9A-Fa-f{}-]/g, ''); }
  function sq(s) { return String(s == null ? '' : s).replace(/'/g, "''"); }
  function day(ms) { return ms ? new Date(ms).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : ''; }
  function dtm(ms) { return ms ? new Date(ms).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''; }
  function has(v) { return v != null && String(v).trim() !== '' && v !== 'Unknown'; }
  function yes(v) { return v === 'Yes'; }
  function lbl(k) { var f = S.site[k]; return (f && f.l) || k; }
  function val(k, v) { if (v == null || v === '') return ''; if (S.site[k] && S.site[k].t === 'T') return day(v); if (typeof v === 'number' && /sqft|gpm|occ_/.test(k)) return v.toLocaleString(); return String(v); }
  function meters(a, b) { if (!a || !b) return 1e12; var r = Math.PI / 180, x = (b[1] - a[1]) * r * Math.cos((a[0] + b[0]) / 2 * r), y = (b[0] - a[0]) * r; return 6371000 * Math.hypot(x, y); }
  function addrKey(s) { return String(s || '').toUpperCase().split(',')[0].replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function ll(f) { return f && f.geometry && f.geometry.y != null ? [f.geometry.y, f.geometry.x] : null; }
  function restrictedOf(s) { return s.restricted === 'Yes' || S.restricted.indexOf(s.occupancy) >= 0 ? 'Yes' : 'No'; }
  function me() { return (A.user && (A.user.name || A.user.username)) || (A.auth() && A.auth().user) || ''; }
  function wait(t) { var w = document.getElementById('pprWait'); if (!w) { w = document.createElement('div'); w.id = 'pprWait'; w.className = 'pprwait'; document.body.appendChild(w); } w.innerHTML = '<div><span class="pprspin"></span>' + E(t || 'Working…') + '</div>'; }
  function done() { var w = document.getElementById('pprWait'); if (w) w.remove(); }
  function base() { return R.mode === 'review' ? SVC.review : SVC.prot; }
  async function ids(url) { if (R.ids && R.ids[url]) return R.ids[url]; var j = await A.req(url, {}); var o = {}; (j.layers || []).concat(j.tables || []).forEach(function (x) { o[x.name] = x.id; }); if (o.Preplan_Sites == null) throw new Error('no Preplan_Sites'); (R.ids = R.ids || {})[url] = o; return o; }
  // chiefs/ICs (library mode): child rows come from the joined approved-only views (the Protected view keeps only sites + photos since Dec 2)
  var JOIN = { Preplan_Features: 'BOCO_Preplans_Prot_Features', Preplan_Footprints: 'BOCO_Preplans_Prot_Footprints', Preplan_Hazmat: 'BOCO_Preplans_Prot_Hazmat', Preplan_Contacts: 'BOCO_Preplans_Prot_Contacts' };
  function L(name) { if (R.mode === 'library' && JOIN[name]) return S.base + JOIN[name] + '/FeatureServer/0'; return base() + '/' + R.ids[base()][name]; }
  async function all(layer, where, o) { o = o || {}; var out = [], off = 0; for (;;) { var r = await A.req(layer + '/query', Object.assign({ where: where, outFields: o.fields || '*', returnGeometry: !!o.geom, outSR: 4326, resultOffset: off, resultRecordCount: 1000, orderByFields: o.order || '' }, o.extra || {})); out = out.concat(r.features || []); if (!r.exceededTransferLimit || !(r.features || []).length) return out; off += r.features.length; } }

  // ---------- preplan codes: <fire district>-<yy>-<street number>, e.g. 2-26-123 (Daniel, Dec 2) ----------
  // district = the first-due company number of the county's Emergency Fire Zones layer at the pin (Co2 -> 2, Iron Gate/Co6 -> 6,
  // Roanoke County -> RC, outside every zone -> 0); yy = the year the preplan was started; number = the street number (0 if none).
  // One code per building: updates and a crew's work on an assigned preplan keep the code of the preplan they continue. Two
  // different buildings that would get the same code: the second gets a letter (2-26-123B).
  var ZONES = 'https://services6.arcgis.com/6h5xc2eGkGuRiFia/arcgis/rest/services/Emergency___Fire_Zones/FeatureServer/0';
  R.codeOk = function (v) { return /^(\d{1,2}|RC)-\d{2}-\d+[A-Z]?$/i.test(String(v || '').trim()); };
  R.normCode = function (v) { return String(v || '').trim().toUpperCase().replace(/\s+/g, '').replace(/[–—_.]/g, '-'); };
  R.zoneOf = function (first) { var m = String(first || '').match(/Co\s*(\d+)\s*$/i) || String(first || '').match(/Co\s*(\d+)/i); return m ? String(+m[1]) : /roanoke/i.test(first || '') ? 'RC' : '0'; };
  R.codeBase = function (dist, a) { var m = String(a.address || '').trim().match(/^(\d+)/), t = a.CreationDate || a.prepared_date || Date.now(); return dist + '-' + String(new Date(t).getFullYear()).slice(2) + '-' + (m ? String(+m[1]) : '0'); };
  var zc = {};
  async function district(p) {
    if (!p) return '0'; var k = p[0].toFixed(5) + ',' + p[1].toFixed(5); if (zc[k]) return zc[k];
    var j = await fetch(ZONES + '/query?' + new URLSearchParams({ f: 'json', geometry: p[1] + ',' + p[0], geometryType: 'esriGeometryPoint', inSR: 4326, spatialRel: 'esriSpatialRelIntersects', outFields: 'FIRST_FIRE', returnGeometry: false }), { credentials: 'omit' }).then(function (r) { return r.json(); });
    return (zc[k] = R.zoneOf(((j.features || [])[0] || { attributes: {} }).attributes.FIRST_FIRE));
  }
  function fam(a) { return String((a.submit_type && a.submit_type !== 'New' && a.replaces_site_id) || a.site_id || '').toUpperCase(); }
  function sameBuilding(a, o) { if (gk(a.GlobalID) === gk(o.GlobalID)) return false; var f = fam(a), g = fam(o), oc = String(o.ref_code || '').toUpperCase(); return !!f && (f === g || f === String(o.site_id || '').toUpperCase() || (!!oc && f === oc)); }
  // pure, for tests: the code a record should get, given every other record
  R.pickCode = function (a, list, dist) {
    var kin = list.filter(function (o) { return o.ref_code && sameBuilding(a, o); })[0]; if (kin) return kin.ref_code;
    var base = R.codeBase(dist, a), used = {}; list.forEach(function (o) { if (o.ref_code && gk(o.GlobalID) !== gk(a.GlobalID) && !sameBuilding(a, o)) used[String(o.ref_code).toUpperCase()] = 1; });
    if (!used[base.toUpperCase()]) return base;
    for (var i = 1; i < 26; i++) { var c = base + String.fromCharCode(65 + i); if (!used[c.toUpperCase()]) return c; }
    return base + '-' + String(a.OBJECTID || Date.now() % 1000);
  };
  async function ensureCodes() { // every preplan gets a code (Survey123 and Builder submissions arrive without one)
    if (R.mode !== 'review' || !R.fld || !R.fld.ref_code) return 0;
    var need = R.list.filter(function (a) { return !a.ref_code && (a._ll || R.list.some(function (o) { return o.ref_code && sameBuilding(a, o); })); }); if (!need.length) return 0;
    need.sort(function (x, y) { return (x.CreationDate || 0) - (y.CreationDate || 0); }); // the older building keeps the plain code
    var ups = [];
    for (var a of need) { try { a.ref_code = R.pickCode(a, R.list, await district(a._ll)); ups.push({ attributes: { GlobalID: a.GlobalID, ref_code: a.ref_code } }); } catch (e) {} }
    if (ups.length) await A.req(SVC.review + '/applyEdits', { edits: [{ id: R.ids[SVC.review].Preplan_Sites, updates: ups }], useGlobalIds: true }, true).catch(function () {});
    return ups.length;
  }
  R.ensureCodes = ensureCodes;
  function codeChip(a) { return a.ref_code ? '<span class="pprcode" title="Preplan code">' + E(a.ref_code) + '</span>' : ''; }

  // ---------- boot and access ----------
  R.boot = async function () {
    if (R.framed) document.body.classList.add('pprframed');
    document.getElementById('app').innerHTML = '<header class="pprhead"><div class="pprbadge"><img src="patch.png" alt="Botetourt County Fire &amp; EMS patch" onerror="this.onerror=null;this.src=\'seal.png\'"></div><div class="pprlock"><div class="k">Botetourt County Fire <i>&amp;</i> EMS</div><div class="t">Preplan <i>Review</i></div></div><span style="flex:1"></span><nav id="pprNav"></nav></header><div class="pprband"><i></i><i></i></div><main id="pprMain" class="pprmain"></main>';
    document.addEventListener('click', onClick); document.addEventListener('change', onChange); document.addEventListener('input', onInput);
    window.addEventListener('hashchange', route);
    try { if (await A.handleRedirect() === 'away') return; } catch (e) {}
    var qs = new URLSearchParams(location.search);
    // inside the Experience Builder app: ArcGIS sign-in won't load in a frame, so it runs in a pop-up (this page with ?bridge=1),
    // which hands the sign-in back to the framed page and closes
    if (qs.get('bridge')) {
      if (!A.signedIn()) return A.signIn();
      try { if (window.opener) { window.opener.postMessage({ pprAuth: A.auth() }, location.origin); return msgCard('Signed in', 'You can close this window and go back to Preplan Review.', false, '<button class="pprbtn pri" onclick="window.close()">Close</button>'); } } catch (e) {}
      return msgCard('Signed in', 'Go back to the Fire Preplans app and tap <b>Sign in</b> again, or use Preplan Review in this window.', false, '<a class="pprbtn pri" href="preplan-review.html">Open Preplan Review here</a>');
    }
    window.addEventListener('message', function (e) { if (e.origin === location.origin && e.data && e.data.pprAuth && e.data.pprAuth.token) { try { localStorage.setItem('bcem.cp.auth.v1', JSON.stringify(e.data.pprAuth)); } catch (x) {} location.reload(); } });
    if (!A.signedIn()) return signInCard();
    wait('Opening preplans…');
    try {
      var self = await A.req(A.portal + '/sharing/rest/community/self'); A.user = { username: self.username, name: self.fullName }; R.who = { role: self.role || '', roleId: self.roleId || '', type: self.userLicenseTypeId || '' }; R.canWrite = R.writeOk(self.privileges);
      var asLib = /[?&]view=library\b/.test(location.search);
      try { if (asLib) throw new Error('library view asked for'); await ids(SVC.review); R.mode = 'review'; } catch (e) { try { await ids(SVC.prot); R.mode = 'library'; } catch (e2) { R.mode = null; } }
    } catch (e) { done(); if (/token|Invalid|expired/i.test(e.message)) { A.signOut(); return signInCard(); } return msgCard('Could not reach ArcGIS', E(e.message), true); }
    done();
    if (!R.mode) return msgCard('No access to preplans yet', 'Signed in as <b>' + E(me()) + '</b>, but this account isn\'t in a preplan group. Approvers need <b>BOCO Role – Preplans (Review)</b> (with a Survey123 user type); chiefs and ICs need <b>BOCO Role – Preplans (Protected)</b>. Ask Emergency Management to add you.', true);
    try { var l0 = await A.req(base() + '/' + R.ids[base()].Preplan_Sites, {}); R.fld = {}; (l0.fields || []).forEach(function (f) { R.fld[f.name] = 1; }); } catch (e) { R.fld = {}; }
    nav(); await load(); route();
    if (R.mode === 'review' && CP.hyr) CP.hyr.access().then(function (ok) { if (ok && !CP.hyr.list.length) return CP.hyr.load().then(nav); }).catch(function () {});
  };
  function nav() {
    document.getElementById('pprNav').innerHTML = (R.mode === 'review' ? '<a class="pprbtn ghost" href="https://botetourt.maps.arcgis.com/apps/dashboards/' + DASH + '" target="_blank" rel="noopener">' + I('dash') + '<span>Dashboard</span></a>' : '') +
      '<a class="pprbtn ghost" href="#">' + I('list') + '<span>' + (R.mode === 'review' ? 'Preplans' : 'Preplans') + '</span></a>' + (R.mode === 'review' && CP.hyr ? '<a class="pprbtn ghost" href="#hy">' + I('target') + '<span>Hydrants' + (CP.hyr.waiting() ? ' (' + CP.hyr.waiting() + ')' : '') + '</span></a>' : '') + (R.framed ? '<a class="pprbtn ghost" href="' + E(location.href.split('#')[0]) + '" target="_blank" rel="noopener">' + I('link') + '<span>Own tab</span></a>' : '<a class="pprbtn ghost" href="' + APP + '">' + I('home') + '<span>Preplans home</span></a>') + '<button class="pprbtn ghost" data-a="signout" title="Signed in as ' + E(me()) + '">' + I('users') + '<span>Sign out</span></button>';
  }
  function signInCard() { msgCard('Sign in to review preplans', 'Use your county ArcGIS account. Approvers review and approve here; chiefs and ICs can open and print approved preplans.' + (R.framed ? ' Sign-in opens in a small window.' : ''), false, '<button class="pprbtn pri big" data-a="signin">' + I('check') + 'Sign in with ArcGIS</button>' + (R.framed ? '<p><a class="pprbtn ghost" href="' + E(location.href.split('#')[0]) + '" target="_blank" rel="noopener">Open in its own tab</a></p>' : '')); }
  function msgCard(t, body, out, extra) { document.getElementById('pprMain').innerHTML = '<div class="pprcard pprmsg"><h2>' + E(t) + '</h2><p>' + body + '</p>' + (extra || '') + (out ? '<p><button class="pprbtn ghost" data-a="signout">Sign in as someone else</button></p>' : '') + '</div>'; }

  // ---------- the list ----------
  async function load() {
    var url = L('Preplan_Sites'), where = R.mode === 'review' ? '1=1' : "status = 'Approved'", extra = ['ref_code', 'assigned_to', 'assign_notes'].filter(function (k) { return R.fld && R.fld[k]; });
    var rows = await all(url, where, { geom: true, fields: 'OBJECTID,GlobalID,CreationDate,EditDate,site_id,submit_type,replaces_site_id,status,reviewer,reviewed_date,review_months,site_name,address,community,first_due,occupancy,restricted,prepared_by,prepared_unit,prepared_date' + (extra.length ? ',' + extra.join(',') : ''), order: 'CreationDate DESC' });
    var cnt = {};
    await Promise.all(['Preplan_Features', 'Preplan_Photos', 'Preplan_Contacts'].map(function (t) {
      return A.req(L(t) + '/query', { where: '1=1', outStatistics: [{ statisticType: 'count', onStatisticField: 'OBJECTID', outStatisticFieldName: 'n' }], groupByFieldsForStatistics: 'parentglobalid' })
        .then(function (r) { (r.features || []).forEach(function (f) { var k = gk(f.attributes.parentglobalid); (cnt[k] = cnt[k] || {})[t] = f.attributes.n; }); }, function () {});
    }));
    R.list = rows.map(function (f) { var a = f.attributes; a._ll = ll(f); a._n = cnt[gk(a.GlobalID)] || {}; return a; });
    await ensureCodes();
    var appr = R.list.filter(function (a) { return a.status === 'Approved'; }), best = {};
    appr.forEach(function (a) { var k = String(a.site_id || '').toUpperCase(), t = a.reviewed_date || a.EditDate || 0; if (k && (!best[k] || t > best[k])) best[k] = t; });
    R.list.forEach(function (a) {
      var fl = [], sid = String(a.site_id || '').toUpperCase(), rep = String(a.replaces_site_id || '').toUpperCase();
      if (a.status === 'Approved') { if (sid && (a.reviewed_date || a.EditDate || 0) < best[sid]) fl.push(['warn', 'Older version still approved: set it to Superseded']); var d = dueOf(a); if (d) fl.push(d); }
      if (WAIT.indexOf(a.status) >= 0) {
        var asg = R.list.find(function (o) { return o.status === 'Assigned' && gk(o.GlobalID) !== gk(a.GlobalID) && String(o.site_id || '').toUpperCase() === sid; });
        if (asg) fl.push(['info', 'Finishes assigned preplan ' + (asg.ref_code || asg.site_id || '') + (asg.assigned_to ? ' (' + asg.assigned_to + ')' : '')]);
        if (a.submit_type && a.submit_type !== 'New') { var hit = appr.find(function (o) { var k = String(o.site_id || '').toUpperCase(), oc = String(o.ref_code || '').toUpperCase(); return (k && (k === rep || k === sid)) || (oc && oc === rep); }); fl.push(hit ? ['info', 'Update to ' + (hit.site_id || '') + (hit.site_name ? ' · ' + hit.site_name : '')] : ['warn', 'Says it updates ' + (a.replaces_site_id || a.site_id || '(no ID)') + ', but no approved preplan has that ID']); }
        else appr.forEach(function (o) { if ((addrKey(o.address) && addrKey(o.address) === addrKey(a.address)) || meters(a._ll, o._ll) < 75) fl.push(['warn', 'Possible duplicate of ' + (o.site_id || '') + ' ' + (o.site_name || '')]); });
        if (!a._ll) fl.push(['bad', 'No map location']);
      }
      if (a.status === 'Assigned') { fl.push(['info', 'Assigned' + (a.assigned_to ? ' to ' + a.assigned_to : '') + (a.ref_code ? ' · code ' + a.ref_code : ' · code comes when the pin is set')]); if (!a._ll) fl.push(['warn', 'No pin yet: open it, Edit preplan, set the pin']); }
      a._flags = fl;
    });
  }
  function dueOf(a) {
    if (!a.reviewed_date) return null; var d = new Date(a.reviewed_date); d.setMonth(d.getMonth() + (+a.review_months || 12));
    return Date.now() > d.getTime() ? ['bad', 'Review overdue since ' + day(d.getTime())] : d.getTime() - Date.now() < 60 * 864e5 ? ['warn', 'Review due ' + day(d.getTime())] : null;
  }
  function route() {
    if (!R.mode) return;
    if (CP.ppe && CP.ppe.on) { if (CP.ppe.leaving()) { history.pushState(null, '', '#open/' + gq(R.cur.site.GlobalID)); return; } CP.ppe.stop(); }
    document.title = 'Preplan Review · Botetourt County Fire & EMS';
    var h = location.hash.replace(/^#/, '');
    if (/^hy(\/|$)/.test(h) && CP.hyr) { document.body.classList.remove('pprprinting'); nav(); return CP.hyr.route(h); }
    var m = h.match(/^(open|print)\/([0-9A-Fa-f{}-]+)(?:\/(\w+))?/);
    document.body.classList.toggle('pprprinting', !!(m && m[1] === 'print'));
    if (!m) { R.cur = null; return listView(); }
    openSite(m[2], m[1], m[3]);
  }
  function listView() {
    var tab = R.tab || (R.mode === 'review' ? 'wait' : 'appr'), q = (R.q || '').toLowerCase();
    var groups = { asg: R.list.filter(function (a) { return a.status === 'Assigned'; }), wait: R.list.filter(function (a) { return WAIT.indexOf(a.status) >= 0; }), appr: R.list.filter(function (a) { return a.status === 'Approved'; }), past: R.list.filter(function (a) { return a.status === 'Superseded' || a.status === 'Retired'; }) };
    groups.wait.sort(function (x, y) { return (x.CreationDate || 0) - (y.CreationDate || 0); }); groups.appr.sort(function (x, y) { return String(x.site_name || '').localeCompare(String(y.site_name || '')); });
    var tabs = R.mode === 'review' ? [['wait', 'Waiting for review'], ['asg', 'Assigned to crews'], ['appr', 'Approved'], ['past', 'Superseded / retired']] : [['appr', 'Approved preplans']];
    var rows = groups[tab].filter(function (a) { return !q || [a.site_name, a.address, a.site_id, a.ref_code, a.assigned_to, a.community, a.occupancy, a.prepared_by, a.prepared_unit].join(' ').toLowerCase().indexOf(q) >= 0; });
    var due = groups.appr.filter(function (a) { return a._flags.some(function (f) { return /Review (due|overdue)|Older version/.test(f[1]); }); }).length;
    document.getElementById('pprMain').innerHTML =
      (R.mode === 'review' && R.canWrite === false ? '<div class="pprnoedit">' + R.noWriteText() + '</div>' : '') +
      (R.mode === 'review' ? '<div class="pprstats"><div class="pprstat"><b>' + groups.wait.filter(function (a) { return a.status !== 'Needs Changes'; }).length + '</b><span>Waiting</span></div><div class="pprstat"><b>' + groups.wait.filter(function (a) { return a.status === 'Needs Changes'; }).length + '</b><span>Sent back</span></div><div class="pprstat ok"><b>' + groups.appr.length + '</b><span>Approved</span></div><div class="pprstat' + (due ? ' warn' : '') + '"><b>' + due + '</b><span>Need attention</span></div></div>' : '') +
      '<div class="pprtabs">' + tabs.map(function (t) { return '<button class="' + (t[0] === tab ? 'on' : '') + '" data-a="tab" data-v="' + t[0] + '">' + E(t[1]) + ' <i>' + groups[t[0]].length + '</i></button>'; }).join('') + '<input class="pprin pprsearch" id="pprQ" placeholder="Search name, address, code, crew" value="' + E(R.q || '') + '"><button class="pprbtn ghost" data-a="reload" title="Refresh" aria-label="Refresh">' + I('refresh') + '</button>' + (R.mode === 'review' ? '<button class="pprbtn pri" data-a="startpp">' + I('plus') + 'Start a preplan</button>' : '') + '</div>' +
      '<div class="pprlist">' + (rows.length ? rows.map(cardHtml).join('') : '<div class="pprempty">' + (tab === 'wait' ? 'Nothing is waiting for review.' : tab === 'asg' ? 'Nothing assigned. <b>Start a preplan</b> to begin one and hand it to a crew.' : 'No preplans here yet.') + '</div>') + '</div>';
    if (R.focusQ) { var qi = document.getElementById('pprQ'); qi.focus(); qi.setSelectionRange(qi.value.length, qi.value.length); R.focusQ = false; }
  }
  function chip(st) { return '<span class="pprchip s-' + E(String(st || '').replace(/\W+/g, '')) + '">' + E(st || '—') + '</span>'; }
  function cardHtml(a) {
    var n = a._n, sides = '';
    return '<a class="pprrow" href="#open/' + E(gq(a.GlobalID)) + '"><div class="pprrowm"><div class="pprrowt"><b>' + E(a.site_name || '(no name)') + '</b>' + codeChip(a) + chip(a.status) + (a.submit_type && a.submit_type !== 'New' ? '<span class="pprchip s-upd">' + E(a.submit_type) + '</span>' : '') + (restrictedOf(a) === 'Yes' ? '<span class="pprchip s-res">Restricted</span>' : '') + '</div>' +
      '<div class="pprrowd">' + E([a.address, a.community].filter(Boolean).join(', ')) + (a.occupancy ? ' · ' + E(a.occupancy) : '') + '</div>' +
      '<div class="pprrowd dim">' + E(a.site_id || '') + ' · ' + (a.status === 'Assigned' ? 'started ' + E(day(a.CreationDate)) + (a.prepared_by ? ' by ' + E(a.prepared_by) : '') + ' · assigned to ' + E(a.assigned_to || '(no one yet)') : a.status === 'Approved' || a.status === 'Superseded' || a.status === 'Retired' ? 'approved ' + E(day(a.reviewed_date)) + (a.reviewer ? ' by ' + E(a.reviewer) : '') : 'sent ' + E(dtm(a.CreationDate)) + (a.prepared_by || a.prepared_unit ? ' by ' + E([a.prepared_by, a.prepared_unit].filter(Boolean).join(', ')) : '')) + '</div>' +
      (a._flags.length ? '<div class="pprflags">' + a._flags.map(function (f) { return '<span class="pprflag ' + f[0] + '">' + E(f[1]) + '</span>'; }).join('') + '</div>' : '') + '</div>' +
      '<div class="pprrowc"><span><b>' + (n.Preplan_Features || 0) + '</b> map items</span><span><b>' + (n.Preplan_Photos || 0) + '</b> photos</span><span><b>' + (n.Preplan_Contacts || 0) + '</b> contacts</span></div>' + sides + '</a>';
  }

  // ---------- one preplan ----------
  async function fetchSite(gid, url) {
    var id = await ids(url), out = { url: url, ids: id };
    var s = await A.req(url + '/' + id.Preplan_Sites + '/query', { where: "GlobalID = '" + gq(gid) + "'", outFields: '*', returnGeometry: true, outSR: 4326 });
    var f = (s.features || [])[0]; if (!f) throw new Error('That preplan isn\'t there any more (or this account can\'t see it).');
    out.site = f.attributes; out.ll = ll(f);
    var w = "parentglobalid = '" + gq(f.attributes.GlobalID) + "'";
    var cu = function (t) { return url === SVC.prot && JOIN[t] ? S.base + JOIN[t] + '/FeatureServer/0' : id[t] == null ? null : url + '/' + id[t]; };
    var got = await Promise.all(TABLES.map(function (t) { return !cu(t) ? [] : all(cu(t), w, { geom: t === 'Preplan_Features' || t === 'Preplan_Footprints', order: 'OBJECTID' }).catch(function () { return []; }); }));
    out.feats = got[0].map(function (x) { var a = x.attributes; a._ll = ll(x); return a; });
    out.fps = got[1].map(function (x) { var a = x.attributes; a._rings = ((x.geometry && x.geometry.rings) || []).map(function (r) { return r.map(function (p) { return [p[1], p[0]]; }); }); return a; });
    out.haz = got[2].map(function (x) { return x.attributes; }); out.con = got[3].map(function (x) { return x.attributes; }); out.pho = got[4].map(function (x) { return x.attributes; });
    out.att = {};
    if (out.pho.length && id.Preplan_Photos != null) {
      try {
        var q = await A.req(url + '/' + id.Preplan_Photos + '/queryAttachments', { objectIds: out.pho.map(function (p) { return p.OBJECTID; }).join(','), returnUrl: true });
        (q.attachmentGroups || []).forEach(function (g) { out.att[g.parentObjectId] = (g.attachmentInfos || []).map(function (i) { return { id: i.id, name: i.name, url: url + '/' + id.Preplan_Photos + '/' + g.parentObjectId + '/attachments/' + i.id }; }); });
      } catch (e) {}
    }
    return out;
  }
  async function openSite(gid, how, copy) {
    try {
      if (!R.cur || gk(R.cur.site.GlobalID) !== gk(gid) || R.cur._stale) {
        wait('Opening the preplan…'); R.cur = await fetchSite(gid, base());
        R.cur.old = null;
        var rep = R.cur.site.replaces_site_id || (R.cur.site.submit_type !== 'New' && R.cur.site.site_id);
        if (R.mode === 'review' && rep && WAIT.indexOf(R.cur.site.status) >= 0) {
          var o = R.list.filter(function (x) { return x.status === 'Approved' && (String(x.site_id || '').toUpperCase() === String(rep).toUpperCase() || (x.ref_code && String(x.ref_code).toUpperCase() === String(rep).toUpperCase())) && gk(x.GlobalID) !== gk(gid); })[0];
          if (o) try { R.cur.old = await fetchSite(o.GlobalID, base()); } catch (e) {}
        }
        R.tok = await A.token();
        done();
      }
      if (how === 'print') return printView(copy || 'full');
      reviewView();
    } catch (e) { done(); msgCard('Could not open the preplan', E(e.message), false, '<p><a class="pprbtn" href="#">Back to the list</a></p>'); }
  }

  // helpers for the editor (ppe.js)
  R.view = function () { reviewView(); };
  R.h = { wait: wait, done: done, me: me, load: load, openSite: function (g) { return openSite(g, 'open'); }, reviewUrl: function () { return SVC.review; }, reviewIds: function () { return R.ids[SVC.review]; } };

  // ---------- the review checklist ----------
  function featN(d, code) { return d.feats.filter(function (f) { return f.feature_type === code; }).length; }
  function anyFeat(d, codes) { return d.feats.some(function (f) { return codes.indexOf(f.feature_type) >= 0; }); }
  function photoOf(d, v) { return d.pho.some(function (p) { return p.photo_view === v && (d.att[p.OBJECTID] || []).length; }); }
  function checks(d) {
    var s = d.site, out = [], sp = s.sprinkler === 'Full' || s.sprinkler === 'Partial', sideMiss = ['a', 'b', 'c', 'd'].filter(function (x) { return !featN(d, 'side_' + x); }).map(function (x) { return x.toUpperCase(); });
    var restricted = restrictedOf(s) === 'Yes', nPh = d.pho.filter(function (p) { return (d.att[p.OBJECTID] || []).length; }).length;
    function c(sec, k, label, st, det) { out.push({ sec: sec, k: k, label: label, st: st, det: det || '' }); }
    c('Location', 'pin', 'Front-door pin is on the right building', d.ll ? 'ok' : 'bad', d.ll ? 'Check it on the map.' : 'No location: this preplan can\'t load on the Command Board.');
    c('Location', 'addr', 'Address, community and first due', has(s.address) && has(s.community) ? (has(s.first_due) ? 'ok' : 'warn') : 'bad', [s.address, s.community, s.first_due && 'first due ' + s.first_due].filter(Boolean).join(' · ') || 'Address missing');
    var dup = (R.list.find(function (a) { return gk(a.GlobalID) === gk(s.GlobalID); }) || {})._flags || [];
    var dupf = dup.filter(function (f) { return /duplicate|no approved preplan/.test(f[1]); });
    c('Location', 'dup', s.submit_type && s.submit_type !== 'New' ? 'Update matches the approved preplan' : 'Not a duplicate of an approved preplan', dupf.length ? 'warn' : 'ok', dupf.map(function (f) { return f[1]; }).join('; ') || (d.old ? 'Replaces ' + (d.old.site.site_id || '') + ' approved ' + day(d.old.site.reviewed_date) : 'No other approved preplan at this address.'));
    c('Building', 'occ', 'Occupancy and construction', has(s.occupancy) && has(s.construction) ? 'ok' : 'warn', [s.occupancy, s.construction].filter(has).join(' · ') || 'Missing');
    var truss = /truss|I-joist|bar joist/i.test(s.roof_struct || '');
    c('Building', 'roof', 'Roof and roof structure', has(s.roof) && has(s.roof_struct) ? (truss ? 'warn' : 'ok') : 'warn', [s.roof, s.roof_struct].filter(has).join(' · ') + (truss ? ' (lightweight/engineered: early collapse risk, say so in tactical notes)' : '') || 'Unknown');
    c('Building', 'size', 'Stories, square footage and fire flow', s.stories_above && (s.total_sqft || s.footprint_sqft) ? 'ok' : 'warn', [s.stories_above && s.stories_above + ' above' + (s.stories_below ? ', ' + s.stories_below + ' below' : ''), (s.total_sqft || s.footprint_sqft) && ((s.total_sqft || s.footprint_sqft).toLocaleString() + ' sq ft'), s.fire_flow_gpm && s.fire_flow_gpm.toLocaleString() + ' gpm'].filter(Boolean).join(' · ') + (s.footprint_sqft && !s.fire_flow_gpm ? ' (NFA estimate one floor involved: ~' + Math.round(s.footprint_sqft / 3 / 50) * 50 + ' gpm)' : ''));
    var lifeOcc = /Educational|Day care|Health care|board and care|Detention|Ambulatory|Hotel|Apartments|Assembly/.test(s.occupancy || '');
    c('Building', 'occs', 'Occupant load and who needs help to leave', (s.occ_day || s.occ_night) ? (lifeOcc && !has(s.occupant_notes) ? 'warn' : 'ok') : (lifeOcc ? 'warn' : 'na'), [s.occ_day && s.occ_day + ' day', s.occ_night && s.occ_night + ' night', s.hours].filter(Boolean).join(' · ') + (lifeOcc && !has(s.occupant_notes) ? ' (life-safety occupancy: add who needs help)' : ''));
    c('Map', 'sides', 'Sides A–D placed (A on the address side)', sideMiss.length ? (sideMiss.length === 4 ? 'bad' : 'warn') : 'ok', sideMiss.length ? 'Missing side ' + sideMiss.join(', ') : 'All four sides on the map.');
    c('Map', 'outline', 'Building outline traced', d.fps.length ? 'ok' : 'warn', d.fps.length ? d.fps.length + ' outline' + (d.fps.length > 1 ? 's' : '') : 'No outline.');
    c('Map', 'entry', 'Fire department entry', anyFeat(d, ['entry']) ? 'ok' : 'warn', anyFeat(d, ['entry']) ? featN(d, 'entry') + ' marked' : 'No entry marked.');
    c('Protection', 'spr', 'Sprinkler, standpipe and alarm', has(s.sprinkler) && has(s.alarm) ? 'ok' : 'warn', [s.sprinkler && 'Sprinkler ' + s.sprinkler + (s.sprinkler_type ? ' (' + s.sprinkler_type + ')' : ''), s.standpipe && s.standpipe !== 'None' && 'Standpipe ' + s.standpipe, s.fire_pump === 'Yes' && 'fire pump', s.alarm && 'Alarm ' + s.alarm].filter(Boolean).join(' · ') || 'Not filled in');
    if (sp || (s.standpipe && /Class/.test(s.standpipe))) c('Protection', 'fdc', 'FDC on the map', anyFeat(d, ['fdc']) ? 'ok' : (has(s.fdc_location) ? 'warn' : 'bad'), anyFeat(d, ['fdc']) ? s.fdc_location || 'Marked' : 'Not on the map' + (s.fdc_location ? ' (written: ' + s.fdc_location + ')' : ''));
    if (sp) c('Protection', 'riser', 'Riser room located', anyFeat(d, ['riser']) || has(s.riser_location) ? 'ok' : 'warn', s.riser_location || (anyFeat(d, ['riser']) ? 'On the map' : 'Missing'));
    if (s.alarm && s.alarm !== 'None' && s.alarm !== 'Unknown') c('Protection', 'facp', 'Alarm panel located', anyFeat(d, ['facp']) || has(s.facp_location) ? 'ok' : 'warn', s.facp_location || (anyFeat(d, ['facp']) ? 'On the map' : 'Missing'));
    c('Water', 'water', 'Water supply and nearest water on the map', has(s.water_supply) ? (anyFeat(d, ['water', 'dump']) ? 'ok' : 'warn') : 'warn', [s.water_supply, featN(d, 'water') && featN(d, 'water') + ' hydrant/water point' + (featN(d, 'water') > 1 ? 's' : ''), s.water_notes].filter(Boolean).join(' · ') || 'Not filled in');
    var knox = has(s.knox_location) || anyFeat(d, ['knox']);
    c('Access', 'knox', 'Knox box and access', knox ? (anyFeat(d, ['knox']) && d.feats.filter(function (f) { return f.feature_type === 'knox'; }).every(function (f) { return f.feat_sensitive === 'Yes'; }) || !anyFeat(d, ['knox']) ? 'ok' : 'warn') : 'na', knox ? (s.knox_location || 'On the map') + ' (kept off the field copy)' : (has(s.access_notes) ? s.access_notes : 'No Knox box recorded.'));
    c('Utilities', 'util', 'Gas, electric and water shutoffs', ['ug', 'ue', 'uw'].filter(function (x) { return anyFeat(d, [x]); }).length >= 2 ? 'ok' : 'warn', ['ug', 'ue', 'uw'].map(function (x) { return FT[x].name.split(' ')[0] + (anyFeat(d, [x]) ? ' ✓' : ' –'); }).join(' · ') + (s.utility_notes ? ' · ' + s.utility_notes : ''));
    if (yes(s.solar_pv)) c('Hazards', 'pv', 'Solar PV disconnect on the map', anyFeat(d, ['solar']) ? 'ok' : 'bad', anyFeat(d, ['solar']) ? 'Marked' : 'Solar is Yes but no rapid shutdown / disconnect marked.');
    if (yes(s.ess_battery)) c('Hazards', 'ess', 'Battery storage (ESS) on the map', anyFeat(d, ['ess']) ? 'ok' : 'bad', anyFeat(d, ['ess']) ? 'Marked' : 'ESS is Yes but not marked.');
    if (yes(s.hazmat)) c('Hazards', 'hm', 'Hazmat listed with UN / NFPA 704', d.haz.length ? (d.haz.every(function (h) { return has(h.un_number) || (h.nfpa_h != null && h.nfpa_f != null); }) ? 'ok' : 'warn') : 'bad', d.haz.length ? d.haz.length + ' material' + (d.haz.length > 1 ? 's' : '') + (s.tier2 === 'Yes' ? ' · Tier II' : '') : 'Hazmat is Yes but nothing is listed.');
    else c('Hazards', 'hm', 'Hazards reviewed', 'na', [s.solar_pv === 'No' && 'no solar', s.ess_battery === 'No' && 'no ESS', s.hazmat === 'No' && 'no hazmat'].filter(Boolean).join(', ') || 'Hazmat not answered');
    var h24 = d.con.some(function (x) { return x.available_24h === 'Yes'; });
    c('Contacts', 'con', 'At least one 24-hour contact', d.con.length ? (h24 ? 'ok' : 'warn') : 'warn', d.con.length ? d.con.length + ' contact' + (d.con.length > 1 ? 's' : '') + (h24 ? '' : ', none marked 24 h') : 'No contacts.');
    c('Photos', 'ph', 'Photos: Side A and the key spots', photoOf(d, 'Side A') ? (nPh >= 4 ? 'ok' : 'warn') : (nPh ? 'warn' : 'warn'), nPh + ' photo' + (nPh === 1 ? '' : 's') + (photoOf(d, 'Side A') ? '' : ', no Side A') + (anyFeat(d, ['fdc']) && !photoOf(d, 'FDC') ? ', no FDC photo' : ''));
    c('Field copy', 'restr', restricted ? 'Restricted building: kept off the field view' : 'Field view: Knox, codes and contacts hidden', 'ok', restricted ? (s.restricted === 'Yes' ? 'Marked restricted.' : s.occupancy + ' is always restricted.') + ' Only the Protected map and the Command Board for Command+ show it.' : 'Field crews see the building, systems, water and hazards.');
    c('Tactical', 'tac', 'Tactical notes make sense for a first-due officer', has(s.tactical_notes) ? 'ok' : 'warn', s.tactical_notes ? String(s.tactical_notes).slice(0, 140) + (s.tactical_notes.length > 140 ? '…' : '') : 'No tactical notes.');
    return out;
  }
  function ckKey(d) { return 'ppr.ck.' + gk(d.site.GlobalID); }
  function ckGet(d) { try { return JSON.parse(localStorage.getItem(ckKey(d)) || '{}'); } catch (e) { return {}; } }
  function ckPut(d, o) { try { localStorage.setItem(ckKey(d), JSON.stringify(o)); } catch (e) {} }

  // ---------- review screen ----------
  function sym(code, px) { return window.PPSYM.svg(code, px || 26, (FT[code] || FT.note).name); }

  function fieldRows(d, keys, o) {
    o = o || {}; var s = d.site, old = d.old && d.old.site;
    return keys.filter(function (k) { if (o.field && SENS_SITE.indexOf(k) >= 0) return false; var sh = S.site[k] && S.site[k].show; return !sh || sh[1].indexOf(s[sh[0]]) >= 0 || has(s[k]); }).map(function (k) {
      var v = val(k, s[k]), ch = old && String(val(k, old[k]) || '') !== String(v || ''); // compare what's shown: two times on the same day aren't a change
      return '<div class="pprf' + (v ? '' : ' empty') + (ch ? ' ch' : '') + '"><span>' + E(lbl(k)) + (S.site[k] && S.site[k].sens && !o.print ? ' <i class="pprlock" title="Kept off the field view">🔒</i>' : '') + '</span><b>' + (v ? E(v) : '—') + '</b>' + (ch ? '<em>was ' + (val(k, old[k]) ? E(val(k, old[k])) : 'blank') + '</em>' : '') + '</div>';
    }).join('');
  }
  function hazTable(d) {
    if (!d.haz.length) return '<div class="pprempty sm">No hazardous materials listed.</div>';
    return '<table class="pprtab"><tr><th>Material</th><th>UN / ERG</th><th>Qty</th><th>Where</th><th>NFPA 704</th><th>Notes</th></tr>' + d.haz.map(function (h) { return '<tr><td><b>' + E(h.material || '') + '</b></td><td>' + E([h.un_number && 'UN ' + h.un_number, h.erg_guide && 'ERG ' + h.erg_guide].filter(Boolean).join(' · ')) + '</td><td>' + E(h.quantity || '') + '</td><td>' + E(h.haz_location || '') + '</td><td>' + diamond(h) + '</td><td>' + E(h.haz_notes || '') + '</td></tr>'; }).join('') + '</table>';
  }
  function diamond(h) {
    if (h.nfpa_h == null && h.nfpa_f == null && h.nfpa_i == null) return '—';
    var sp = h.nfpa_s && h.nfpa_s !== 'None' ? String(h.nfpa_s).split(' ')[0] : '';
    return '<svg class="pprdia" viewBox="0 0 60 60" width="46" height="46"><g transform="rotate(45 30 30)"><rect x="9" y="9" width="21" height="21" fill="#e8342a"/><rect x="30" y="9" width="21" height="21" fill="#f2d21b"/><rect x="9" y="30" width="21" height="21" fill="#1f5fbf"/><rect x="30" y="30" width="21" height="21" fill="#fff"/><rect x="9" y="9" width="42" height="42" fill="none" stroke="#111" stroke-width="1.5"/></g>' +
      '<text x="30" y="19" text-anchor="middle" font-size="11" font-weight="800">' + E(h.nfpa_f == null ? '' : h.nfpa_f) + '</text><text x="17" y="34" text-anchor="middle" font-size="11" font-weight="800" fill="#fff">' + E(h.nfpa_h == null ? '' : h.nfpa_h) + '</text><text x="43" y="34" text-anchor="middle" font-size="11" font-weight="800">' + E(h.nfpa_i == null ? '' : h.nfpa_i) + '</text><text x="30" y="49" text-anchor="middle" font-size="8" font-weight="800">' + E(sp) + '</text></svg>';
  }
  function conTable(d) {
    if (!d.con.length) return '<div class="pprempty sm">No contacts.</div>';
    return '<table class="pprtab"><tr><th>Role</th><th>Name</th><th>Phone</th><th>24 h</th><th>Notes</th></tr>' + d.con.map(function (c) { return '<tr><td>' + E(c.contact_role || '') + '</td><td><b>' + E(c.contact_name || '') + '</b></td><td>' + E([c.contact_phone, c.contact_phone2].filter(Boolean).join(' / ')) + '</td><td>' + E(c.available_24h || '') + '</td><td>' + E(c.contact_notes || '') + '</td></tr>'; }).join('') + '</table>';
  }
  function featList(d, o) {
    o = o || {}; var list = d.feats.filter(function (f) { return !o.field || (f.feat_sensitive !== 'Yes' && f.feature_type !== 'knox'); });
    list.sort(function (a, b) { return S.features.findIndex(function (x) { return x[0] === a.feature_type; }) - S.features.findIndex(function (x) { return x[0] === b.feature_type; }); });
    if (!list.length) return '<div class="pprempty sm">Nothing placed on the map.</div>';
    return '<div class="pprfeats">' + list.map(function (f, i) { return '<div class="pprfeat"' + (o.print ? '' : ' data-a="fly" data-v="' + d.feats.indexOf(f) + '"') + '>' + sym(f.feature_type, o.print ? 18 : 26) + '<div><b>' + E(f.feat_label || (FT[f.feature_type] || FT.note).name) + '</b>' + (f.feat_floor ? ' <span class="dim">· floor ' + E(f.feat_floor) + '</span>' : '') + (f.feat_sensitive === 'Yes' && !o.print ? ' <i class="pprlock">🔒</i>' : '') + (f.feat_details ? '<div class="dim">' + E(f.feat_details) + '</div>' : '') + '</div></div>'; }).join('') + '</div>';
  }
  function photosHtml(d) {
    var ph = d.pho.filter(function (p) { return (d.att[p.OBJECTID] || []).length; });
    if (!ph.length) return '<div class="pprempty sm">No photos.</div>';
    return '<div class="pprphotos">' + ph.map(function (p) { var a = d.att[p.OBJECTID][0]; return '<figure><img loading="lazy" src="' + E(a.url + '?token=' + encodeURIComponent(R.tok || '')) + '" alt="' + E(p.photo_view || 'Photo') + '" data-a="photo"><figcaption><b>' + E(p.photo_view || '') + '</b>' + (p.photo_caption ? ' · ' + E(p.photo_caption) : '') + '</figcaption></figure>'; }).join('') + '</div>';
  }
  function reviewView() {
    var d = R.cur, s = d.site, can = R.mode === 'review', waiting = WAIT.indexOf(s.status) >= 0, cks = checks(d), st = ckGet(d);
    var total = cks.length, ticked = cks.filter(function (c) { return st[c.k] || c.st === 'na'; }).length, bad = cks.filter(function (c) { return c.st === 'bad'; }).length;
    var secs = []; cks.forEach(function (c) { if (secs.indexOf(c.sec) < 0) secs.push(c.sec); });
    var pages = S.pages.map(function (p) { return '<section class="pprcard" id="sec-' + p.k + '"><h3>' + E(p.t) + '</h3><div class="pprfields">' + fieldRows(d, p.f) + '</div></section>'; }).join('');
    var head = '<div class="pprtop"><a class="pprbtn ghost" href="#">' + I('list') + '<span>Back</span></a><div class="pprtitle"><div class="k">' + (s.ref_code ? 'Code ' + E(s.ref_code) + ' · ' : '') + E(s.site_id || '') + ' · ' + E(s.submit_type || 'New') + (s.replaces_site_id ? ' of ' + E(s.replaces_site_id) : '') + '</div><h1>' + E(s.site_name || '(no name)') + '</h1><div class="pprsub">' + E([s.address, s.community].filter(Boolean).join(', ')) + ' ' + chip(s.status) + (restrictedOf(s) === 'Yes' ? '<span class="pprchip s-res">Restricted</span>' : '') + '</div></div><span style="flex:1"></span>' +
      '<div class="pprtopb"><button class="pprbtn" data-a="print" data-v="full">' + I('print') + '<span>Print / PDF</span></button>' + (restrictedOf(s) === 'No' ? '<button class="pprbtn ghost" data-a="print" data-v="field">' + I('print') + '<span>Field copy</span></button>' : '') +
      (can && s.status !== 'Superseded' && s.status !== 'Retired' && CP.ppe ? '<button class="pprbtn pri" data-a="edit" title="Change any field, move or add map items, fix the outline, hazmat and contacts">' + I('forms') + '<span>Edit preplan</span></button>' : '') +
      (can ? '<a class="pprbtn ghost" target="_blank" rel="noopener" href="https://survey123.arcgis.com/share/' + REVIEW_FORM + '?mode=edit&objectId=' + s.OBJECTID + '" title="Fix a field in the Survey123 review form">' + I('forms') + '<span>Survey123</span></a>' : '') + '</div></div>';
    var meta = '<div class="pprmeta"><span>' + (s.status === 'Assigned' ? 'Started ' : 'Sent ') + E(dtm(s.CreationDate)) + '</span>' + (s.prepared_by || s.prepared_unit ? '<span>by ' + E([s.prepared_by, s.prepared_unit].filter(Boolean).join(', ')) + (s.prepared_date ? ' · walked ' + E(day(s.prepared_date)) : '') + '</span>' : '') + (s.reviewer ? '<span>' + (s.status === 'Approved' ? 'Approved' : 'Reviewer') + ': ' + E(s.reviewer) + (s.reviewed_date ? ', ' + E(day(s.reviewed_date)) : '') + '</span>' : '') + (s.review_notes ? '<span class="pprnote">Notes: ' + E(s.review_notes) + '</span>' : '') + (d.old ? '<span class="pprchg">Update: changed fields are marked <b>changed</b>, with the approved value beside them. Approved version: ' + d.old.feats.length + ' map items, ' + d.old.pho.length + ' photos, ' + d.old.con.length + ' contacts, ' + d.old.haz.length + ' hazmat.</span>' : '') + '</div>';
    var ck = '<aside class="pprside"><div class="pprcard pprck"><h3>Review checklist <span class="pprprog"><b>' + ticked + '</b>/' + total + '</span></h3><div class="pprbar"><i style="width:' + Math.round(ticked / total * 100) + '%"></i></div>' +
      secs.map(function (sec) { return '<div class="pprcks"><div class="pprcksh">' + E(sec) + '</div>' + cks.filter(function (c) { return c.sec === sec; }).map(function (c) { var on = st[c.k] || c.st === 'na'; return '<label class="pprcki ' + c.st + (on ? ' on' : '') + '"><input type="checkbox" data-ck="' + c.k + '"' + (on ? ' checked' : '') + (c.st === 'na' || !can || !waiting ? ' disabled' : '') + '><span class="dot"></span><span><b>' + E(c.label) + '</b><small>' + E(c.det) + '</small></span></label>'; }).join('') + '</div>'; }).join('') +
      (can && waiting ? '<div class="pprdec"><label class="pprl">Review again in<select class="pprin" id="pprMonths">' + [6, 12, 24, 36].map(function (m) { return '<option value="' + m + '"' + ((s.review_months || 12) === m ? ' selected' : '') + '>' + m + ' months</option>'; }).join('') + '</select></label>' +
        '<label class="pprl">Notes for the crew / record<textarea class="pprin" id="pprNotes" rows="4" placeholder="What to fix, or anything the next reviewer should know">' + E(st._notes != null ? st._notes : (s.status === 'Needs Changes' ? '' : s.review_notes || '')) + '</textarea></label>' +
        '<button class="pprbtn ghost wide" data-a="draft">' + I('copy') + 'Fill notes from open items</button>' +
        (s.status === 'Submitted' ? '<button class="pprbtn ghost wide" data-a="claim">' + I('eye') + 'Mark In Review (I\'ve got it)</button>' : '') +
        '<div class="pprdecb"><button class="pprbtn warn" data-a="back">' + I('flag') + 'Send back</button><button class="pprbtn ok" data-a="approve"' + (ticked < total ? ' data-short="1"' : '') + '>' + I('check') + 'Approve</button></div>' +
        (bad ? '<div class="pprhint bad">' + bad + ' red item' + (bad > 1 ? 's' : '') + ': usually a send-back.</div>' : ticked < total ? '<div class="pprhint">Tick each item as you check it. Approve asks before approving with items unticked.</div>' : '<div class="pprhint ok">Everything checked.</div>') + '</div>'
        : can && s.status === 'Approved' ? '<div class="pprdec"><button class="pprbtn ghost wide" data-a="renew">' + I('clock') + 'Reviewed again: restart the ' + (s.review_months || 12) + '-month clock</button><button class="pprbtn ghost wide" data-a="supold">' + I('refresh') + 'Supersede older approved versions</button><button class="pprbtn warn wide" data-a="retire">' + I('trash') + 'Retire (building gone / no longer needed)</button></div>'
        : '') + '</div></aside>';
    if (s.status === 'Assigned') ck = '<aside class="pprside">' + asgPanel(d, can) + '</aside>';
    var body = '<div class="pprgrid"><div class="pprcol">' + meta +
      '<section class="pprcard"><h3>Map <span class="dim">' + d.feats.length + ' items · ' + d.fps.length + ' outline' + (d.fps.length === 1 ? '' : 's') + '</span></h3><div id="pprMap" class="pprmap"></div>' + featList(d) + '</section>' +
      pages +
      '<section class="pprcard"><h3>Hazardous materials</h3>' + hazTable(d) + '</section>' +
      '<section class="pprcard"><h3>Contacts <i class="pprlock">🔒</i></h3>' + conTable(d) + '</section>' +
      '<section class="pprcard"><h3>Photos</h3>' + photosHtml(d) + '</section>' +
      '</div>' + ck + '</div>';
    document.getElementById('pprMain').innerHTML = head + body;
    drawMap(d);
  }
  function crewLink(code) { return location.origin + location.pathname.replace(/preplan-review\.html.*$/, '') + 'preplan.html?start=code&pp=' + encodeURIComponent(code || ''); }
  function crewMsg(s) { return 'Preplan assigned to you: ' + (s.site_name || '') + (s.address ? ', ' + s.address : '') + '.\nCode: ' + (s.ref_code || '(set the pin first)') + '\nOpen the Preplan Builder or the Preplans app, tap "I have a code" and enter it, or open: ' + crewLink(s.ref_code) + (s.assign_notes ? '\nNotes: ' + s.assign_notes : ''); }
  R.crewMsg = crewMsg;
  function asgPanel(d, can) {
    var s = d.site;
    return '<div class="pprcard pprasg"><h3>Assigned to a crew</h3>' +
      '<div class="pprbigcode">' + (s.ref_code ? E(s.ref_code) : '<span class="dim">Code comes when the pin is set</span>') + '</div>' +
      '<p class="dim">The crew opens it with this code (Preplan Builder or Preplans app → <b>I have a code</b>), finishes the walk and sends it. It comes back here under <b>Waiting for review</b>, marked as finishing this one. They see the map and building details you started, but not Knox, codes, occupant notes or contacts; those are added back when you approve.</p>' +
      (can ? '<label class="pprl">Assigned to (crew / unit)<input class="pprin" id="pprAsgTo" maxlength="80" value="' + E(s.assigned_to || '') + '" placeholder="e.g. Engine 2, B shift"></label>' +
        '<label class="pprl">Notes for the crew<textarea class="pprin" id="pprAsgNotes" rows="3" maxlength="300" placeholder="What to focus on, who to meet, when">' + E(s.assign_notes || '') + '</textarea></label>' +
        '<button class="pprbtn ghost wide" data-a="asgsave">' + I('check') + 'Save crew and notes</button>' +
        '<button class="pprbtn pri wide" data-a="asgcopy"' + (s.ref_code ? '' : ' disabled') + '>' + I('copy') + 'Copy the message for the crew</button>' +
        '<div class="pprhint">Use <b>Edit preplan</b> (top) to set the pin, outline and anything you already know before you send the code.</div>' +
        '<button class="pprbtn warn wide" data-a="asgcancel">' + I('trash') + 'Cancel this assignment</button>' : '') + '</div>';
  }
  function drawMap(d) {
    var el = document.getElementById('pprMap'); if (!el || !window.L) return;
    if (R.map) { try { R.map.remove(); } catch (e) {} }
    var m = R.map = window.L.map(el, { zoomControl: true, scrollWheelZoom: false, attributionControl: true, maxZoom: 21 });
    window.L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 21, maxNativeZoom: 19, attribution: 'Esri, Maxar, Earthstar Geographics' }).addTo(m);
    window.L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', { maxZoom: 21, maxNativeZoom: 19, opacity: 0.7 }).addTo(m);
    var pts = [];
    if (d.old) d.old.fps.forEach(function (f) { f._rings.forEach(function (r) { window.L.polygon(r, { color: '#93A9C3', weight: 2, dashArray: '4 6', fillOpacity: 0 }).bindTooltip('Approved version outline').addTo(m); }); });
    d.fps.forEach(function (f) { f._rings.forEach(function (r) { pts = pts.concat(r); window.L.polygon(r, { color: '#FDB833', weight: 3, fillColor: '#FDB833', fillOpacity: 0.12 }).bindTooltip(f.fp_label || 'Building outline').addTo(m); }); });
    if (d.ll) { pts.push(d.ll); window.L.marker(d.ll, { icon: window.L.divIcon({ className: 'pprpinw', html: '<div class="pprpin"></div>', iconSize: [22, 30], iconAnchor: [11, 30] }) }).bindTooltip('Front door / preplan pin').addTo(m); }
    R.mk = [];
    d.feats.forEach(function (f, i) { if (!f._ll) return; pts.push(f._ll); R.mk[i] = window.L.marker(f._ll, { icon: window.L.divIcon({ className: 'ppmkw', html: '<div class="ppmk">' + sym(f.feature_type, 24) + (f.feat_label && !/^side_/.test(f.feature_type) ? '<b class="pplbl">' + E(f.feat_label) + '</b>' : '') + '</div>', iconSize: [34, 34], iconAnchor: [17, 17] }) }).bindTooltip(E(f.feat_label || (FT[f.feature_type] || FT.note).name) + (f.feat_details ? '<br>' + E(f.feat_details) : '')).addTo(m); });
    var zc = function () { el.classList.toggle('ppzhi', m.getZoom() >= 20); }; m.on('zoomend', zc); setTimeout(zc, 0);
    if (pts.length > 1) m.fitBounds(window.L.latLngBounds(pts).pad(0.25), { maxZoom: 20 }); else if (pts.length) m.setView(pts[0], 19); else m.setView([37.55, -79.85], 11);
  }

  // ---------- decisions (same writes as the Survey123 review form, plus superseding) ----------
  async function apply(edits) {
    var r = await A.req(SVC.review + '/applyEdits', { edits: edits.filter(function (e) { return (e.updates || []).length || (e.adds || []).length; }), useGlobalIds: true, rollbackOnFailure: true }, true);
    var bad = []; (Array.isArray(r) ? r : []).forEach(function (l) { ['addResults', 'updateResults', 'deleteResults'].forEach(function (k) { (l[k] || []).forEach(function (x) { if (!x.success) bad.push((x.error && x.error.description) || 'save failed'); }); }); });
    if (bad.length) throw new Error(R.whyFailed(bad[0]));
    return r;
  }
  async function kidsOf(gids) {
    var id = R.ids[SVC.review], out = {}, inq = gids.map(function (g) { return "'" + gq(g) + "'"; }).join(',');
    for (var t of TABLES) out[t] = id[t] == null ? [] : await all(SVC.review + '/' + id[t], 'parentglobalid IN (' + inq + ')', { fields: 'OBJECTID,GlobalID,parentglobalid' });
    return out;
  }
  function stampEdits(kids, status, restricted) {
    var id = R.ids[SVC.review];
    return TABLES.filter(function (t) { return id[t] != null && kids[t].length; }).map(function (t) { var stp = S.child[t].stamp; return { id: id[t], updates: kids[t].map(function (k) { var a = { GlobalID: k.attributes.GlobalID }; a[stp[0]] = status; if (restricted) a[stp[1]] = restricted; return { attributes: a }; }) }; });
  }
  function merge(edits) { var by = {}; edits.forEach(function (e) { var b = (by[e.id] = by[e.id] || { id: e.id, updates: [], adds: [] }); b.updates = b.updates.concat(e.updates || []); b.adds = b.adds.concat(e.adds || []); }); return Object.keys(by).map(function (k) { var b = by[k]; if (!b.adds.length) delete b.adds; return b; }); }
  function newGid() { var c = window.crypto, u = c && c.randomUUID ? c.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (ch) { var r = Math.random() * 16 | 0; return (ch === 'x' ? r : (r & 3 | 8)).toString(16); }); return '{' + u.toUpperCase() + '}'; }
  // A crew's preplan that finishes an assignment: approving it retires the assignment (Superseded) and brings back what the crew
  // never saw (Knox location, gate code, occupant notes, contacts, Knox and other sensitive map items), unless the crew added them.
  R.carryOver = function (d, a, site, ids) {
    var edits = [], gid = d.site.GlobalID, rs = restrictedOf(Object.assign({}, d.site, site));
    ['knox_location', 'gate_code', 'occupant_notes'].forEach(function (k) { if (!d.site[k] && a.site[k]) site[k] = a.site[k]; });
    var stamp = function (t, at) { var sp = S.child[t].stamp; at[sp[0]] = 'Approved'; at[sp[1]] = rs; at.parentglobalid = gid; at.GlobalID = newGid(); return at; };
    var pick = function (o, keys) { var r = {}; keys.forEach(function (k) { if (o[k] != null) r[k] = o[k]; }); return r; };
    var cons = a.con.filter(function (c) { return !d.con.some(function (x) { return String(x.contact_name || '').toLowerCase() === String(c.contact_name || '').toLowerCase() && String(x.contact_phone || '') === String(c.contact_phone || ''); }); });
    if (cons.length && ids.Preplan_Contacts != null) edits.push({ id: ids.Preplan_Contacts, adds: cons.map(function (c) { return { attributes: stamp('Preplan_Contacts', pick(c, Object.keys(S.child.Preplan_Contacts.f))) }; }) });
    var sens = a.feats.filter(function (f) { return (f.feature_type === 'knox' || f.feat_sensitive === 'Yes') && f._ll && !d.feats.some(function (x) { return x.feature_type === f.feature_type && meters(x._ll, f._ll) < 4; }); });
    if (sens.length && ids.Preplan_Features != null) edits.push({ id: ids.Preplan_Features, adds: sens.map(function (f) { return { attributes: stamp('Preplan_Features', pick(f, Object.keys(S.child.Preplan_Features.f))), geometry: { x: f._ll[1], y: f._ll[0], spatialReference: { wkid: 4326 } } }; }) });
    return { edits: edits, cons: cons.length, feats: sens.length };
  };
  async function decide(status, notes, extra) {
    var d = R.cur, s = d.site, id = R.ids[SVC.review], site = { GlobalID: s.GlobalID, status: status, reviewer: me() };
    if (notes != null) site.review_notes = String(notes).slice(0, 1000);
    if (status === 'Approved') { site.reviewed_date = Date.now(); site.review_months = +(document.getElementById('pprMonths') || {}).value || s.review_months || 12; }
    Object.assign(site, extra || {});
    var edits = [{ id: id.Preplan_Sites, updates: [{ attributes: site }] }], sup = 0;
    if (status === 'Approved' || status === 'Retired' || status === 'Needs Changes') edits = edits.concat(stampEdits(await kidsOf([s.GlobalID]), status, restrictedOf(s)));
    if (status === 'Approved') {
      var key = String(site.site_id || s.site_id || '').toUpperCase(), rep = String(s.replaces_site_id || '').toUpperCase();
      var olds = R.list.filter(function (o) { var k = String(o.site_id || '').toUpperCase(), oc = String(o.ref_code || '').toUpperCase(); return o.status === 'Approved' && gk(o.GlobalID) !== gk(s.GlobalID) && ((k && (k === key || k === rep)) || (oc && oc === rep)); });
      if (rep && olds.length && String(olds[0].site_id || '').toUpperCase() !== key) site.site_id = olds[0].site_id; // an update keeps the preplan's ID (also when the crew typed its code)
      if (olds.length && olds[0].ref_code && R.fld && R.fld.ref_code) site.ref_code = olds[0].ref_code;
      var asgs = R.list.filter(function (o) { return o.status === 'Assigned' && gk(o.GlobalID) !== gk(s.GlobalID) && String(o.site_id || '').toUpperCase() === key; });
      for (var ao of asgs) {
        var ad = await fetchSite(ao.GlobalID, SVC.review), co = R.carryOver(d, ad, site, id);
        edits = edits.concat(co.edits); edits[0].updates.push({ attributes: { GlobalID: ao.GlobalID, status: 'Superseded' } });
        edits = edits.concat(stampEdits(await kidsOf([ao.GlobalID]), 'Superseded'));
        if (ao.ref_code && R.fld && R.fld.ref_code) site.ref_code = ao.ref_code;
      }
      if (olds.length) { sup = olds.length; olds.forEach(function (o) { edits[0].updates.push({ attributes: { GlobalID: o.GlobalID, status: 'Superseded' } }); }); edits = edits.concat(stampEdits(await kidsOf(olds.map(function (o) { return o.GlobalID; })), 'Superseded')); }
    }
    await apply(merge(edits));
    return sup;
  }
  function notesVal() { var n = document.getElementById('pprNotes'); return n ? n.value.trim() : ''; }
  function openItems(d) { var st = ckGet(d); return checks(d).filter(function (c) { return c.st !== 'na' && c.st !== 'ok' && !st[c.k]; }); }
  async function act(a, el) {
    if (R.mode === 'review' && R.canWrite === false && R.WRITES.indexOf(a) >= 0) return U.toast(R.noWriteText(), 'err', 12000);
    if (CP.hyr && CP.hyr.act(a, el)) return; // the Hydrants tab (hyr.js)
    if (CP.ppe && CP.ppe.act(a, el)) return; // editing a preplan (ppe.js)
    var d = R.cur;
    if (a === 'edit') return CP.ppe && CP.ppe.start();
    if (a === 'signin') { if (R.framed) { var w = window.open('preplan-review.html?bridge=1', 'pprsignin', 'width=520,height=720'); if (!w) location.href = 'preplan-review.html'; return; } return A.signIn(); }
    if (a === 'signout') { A.signOut(); location.hash = ''; return signInCard(); }
    if (a === 'tab') { R.tab = el.dataset.v; return listView(); }
    if (a === 'reload') { wait('Refreshing…'); try { await load(); } finally { done(); } return listView(); }
    if (a === 'print') { location.hash = 'print/' + gq(d.site.GlobalID) + '/' + el.dataset.v; return; }
    if (a === 'doprint') return window.print();
    if (a === 'fly') { var f = d.feats[+el.dataset.v]; if (f && f._ll && R.map) { R.map.setView(f._ll, 20); if (R.mk[+el.dataset.v]) R.mk[+el.dataset.v].openTooltip(); document.getElementById('pprMap').scrollIntoView({ behavior: 'smooth', block: 'center' }); } return; }
    if (a === 'photo') { var w = document.createElement('div'); w.className = 'pprlight'; w.innerHTML = '<img src="' + E(el.src) + '" alt="">'; w.onclick = function () { w.remove(); }; document.body.appendChild(w); return; }
    if (a === 'draft') { var items = openItems(d), n = document.getElementById('pprNotes'); n.value = (n.value ? n.value.trim() + '\n' : '') + items.map(function (c) { return '- ' + c.label + (c.det ? ': ' + c.det : ''); }).join('\n'); saveNotes(); return; }
    if (a === 'claim') return run('Marking it In Review…', function () { return decide('In Review', null); }, 'Marked In Review.');
    if (a === 'back') {
      var nt = notesVal(); if (!nt) { U.toast('Write what needs fixing first (or use "Fill notes from open items").', 'err', 5000); document.getElementById('pprNotes').focus(); return; }
      return U.confirm('Send back?', 'Status becomes <b>Needs Changes</b> with your notes. Nothing goes on any map. Crews don\'t get a message from ArcGIS: tell ' + E(d.site.prepared_by || d.site.prepared_unit || 'the crew') + ' what to fix (copy the notes). They send a corrected preplan as an Update.', 'Send back', function () { run('Sending back…', function () { return decide('Needs Changes', nt); }, 'Sent back. Notes copied, so you can paste them to the crew.', function () { try { navigator.clipboard.writeText(nt); } catch (e) {} }); });
    }
    if (a === 'approve') {
      var left = openItems(d), all_ = checks(d), stk = ckGet(d), nTick = all_.filter(function (c) { return stk[c.k] || c.st === 'na'; }).length, nt2 = (notesVal() + '\n[Checklist: ' + nTick + ' of ' + all_.length + ' items ticked' + (left.length ? ', approved with ' + left.length + ' open: ' + left.map(function (c) { return c.label; }).join('; ') : '') + '. ' + me() + ', ' + day(Date.now()) + ']').trim().slice(0, 1000), go = function () { run('Approving…', function () { return decide('Approved', nt2); }, null, function (sup) { U.toast('Approved' + (sup ? '; ' + sup + ' older version' + (sup > 1 ? 's' : '') + ' superseded' : '') + '. It\'s on the field maps and the Command Board now.', 'ok', 7000); }); };
      var bad = checks(d).filter(function (c) { return c.st === 'bad'; });
      return U.confirm('Approve this preplan?', (left.length ? '<b>' + left.length + ' item' + (left.length > 1 ? 's are' : ' is') + ' not ticked:</b><br>' + left.map(function (c) { return '· ' + E(c.label); }).join('<br>') + '<br><br>' : '') + (bad.length ? '<b class="pprred">' + bad.length + ' red item' + (bad.length > 1 ? 's' : '') + '.</b> ' : '') + 'Approving puts it on the field maps and the Command Board right away' + (restrictedOf(d.site) === 'Yes' ? ' (restricted: Protected map and Command+ only)' : '') + '.' + (d.old ? ' The approved version it updates becomes Superseded.' : ''), left.length ? 'Approve anyway' : 'Approve', go, !!left.length);
    }
    if (a === 'startpp') return startPreplan();
    if (a === 'asgsave') { var to = (document.getElementById('pprAsgTo') || {}).value || '', nn = (document.getElementById('pprAsgNotes') || {}).value || ''; return run('Saving…', function () { return apply([{ id: R.ids[SVC.review].Preplan_Sites, updates: [{ attributes: { GlobalID: d.site.GlobalID, assigned_to: to.trim().slice(0, 80) || null, assign_notes: nn.trim().slice(0, 300) || null } }] }]); }, 'Saved.'); }
    if (a === 'asgcopy') { var msg = crewMsg(d.site); try { navigator.clipboard.writeText(msg); U.toast('Copied. Paste it into a text, Teams or email to the crew.', 'ok', 5000); } catch (e) { U.modal('Message for the crew', '<textarea class="pprin" rows="6" readonly>' + E(msg) + '</textarea>', [{ label: 'Close', cls: 'pri' }]); } return; }
    if (a === 'asgcancel') return U.confirm('Cancel this assignment?', 'The crew\'s code stops working. The record stays in ArcGIS as Retired.', 'Cancel assignment', function () { run('Cancelling…', function () { return decide('Retired', d.site.review_notes || null); }, 'Assignment cancelled.'); }, true);
    if (a === 'renew') return run('Saving…', function () { return apply([{ id: R.ids[SVC.review].Preplan_Sites, updates: [{ attributes: { GlobalID: d.site.GlobalID, reviewed_date: Date.now(), reviewer: me() } }] }]); }, 'Review date restarted.');
    if (a === 'supold') return run('Checking…', function () { return decide('Approved', d.site.review_notes || null, { reviewed_date: d.site.reviewed_date, reviewer: d.site.reviewer, review_months: d.site.review_months }); }, null, function (sup) { U.toast(sup ? sup + ' older version' + (sup > 1 ? 's' : '') + ' superseded.' : 'No older approved version of this preplan ID.', 'ok', 5000); });
    if (a === 'retire') return U.confirm('Retire this preplan?', 'It comes off the field maps and the Command Board. The record stays in ArcGIS (status Retired).', 'Retire', function () { run('Retiring…', function () { return decide('Retired', d.site.review_notes || null); }, 'Retired.'); }, true);
  }
  // ---------- start a preplan and hand it to a crew ----------
  var GEO = 'https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer';
  function newSiteId() { var d = new Date(), h = ''; for (var k = 0; k < 4; k++) h += (Math.random() * 16 | 0).toString(16); return 'PP-' + String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, '0') + '-' + h; }
  function startPreplan() {
    if (!R.fld || !R.fld.assigned_to || !R.fld.ref_code) { U.toast('Assignments aren\'t set up in ArcGIS yet: run EM Ops → Setup → Fire preplans → Check and repair once.', 'err', 9000); return; }
    U.modal('Start a preplan', '<label class="pprl">Building or business name<input class="pprin" id="pprSN" maxlength="120" placeholder="e.g. Daleville Hardware"></label><label class="pprl">Street address, as dispatch would say it<input class="pprin" id="pprSA" maxlength="160" placeholder="e.g. 123 Roanoke Rd, Daleville"></label><label class="pprl">Assign to (crew / unit)<input class="pprin" id="pprST" maxlength="80" placeholder="e.g. Engine 2, B shift (you can add this later)"></label><label class="pprl">Notes for the crew<textarea class="pprin" id="pprSO" rows="3" maxlength="300"></textarea></label><p class="dim">It gets a preplan code from the fire district, the year and the street number. You can then set the pin, outline and anything you know, and send the crew the code.</p>',
      [{ label: 'Cancel', cls: 'ghost' }, { label: 'Start', cls: 'pri', fn: function (bg) {
        var v = function (id) { return (bg.querySelector('#' + id).value || '').trim(); }, n = v('pprSN'), ad = v('pprSA');
        if (!n) { U.toast('Give the building a name.', 'err'); return false; }
        (async function () {
          wait('Starting the preplan…');
          try {
            var ll = null; if (ad) { try { var g = await fetch(GEO + '/findAddressCandidates?' + new URLSearchParams({ f: 'json', countryCode: 'USA', location: '-79.85,37.55', SingleLine: ad, maxLocations: 1 })).then(function (r) { return r.json(); }); var c = (g.candidates || [])[0]; if (c && c.score >= 80) ll = [+c.location.y.toFixed(6), +c.location.x.toFixed(6)]; } catch (e) {} }
            var gid = newGid(), at = { GlobalID: gid, site_id: newSiteId(), submit_type: 'New', status: 'Assigned', site_name: n, address: ad || null, assigned_to: v('pprST') || null, assign_notes: v('pprSO') || null, target_hazard: 'No', restricted: 'No', prepared_by: me(), prepared_date: Date.now(), reviewer: me() };
            var add = { attributes: at }; if (ll) add.geometry = { x: ll[1], y: ll[0], spatialReference: { wkid: 4326 } };
            var r = await A.req(SVC.review + '/applyEdits', { edits: [{ id: R.ids[SVC.review].Preplan_Sites, adds: [add] }], useGlobalIds: true, rollbackOnFailure: true }, true);
            var ok = (r || []).some(function (l) { return (l.addResults || []).some(function (x) { return x.success; }); }); if (!ok) throw new Error('ArcGIS did not take the new preplan');
            await load(); done(); R.cur = null; location.hash = 'open/' + gq(gid);
            setTimeout(function () { if (R.cur && CP.ppe) { CP.ppe.start(); U.toast(ll ? 'Started. Drag the pin onto the front door, add what you know, Save, then copy the message for the crew.' : 'Started. Set the pin on the front door (the code needs it), add what you know, Save, then copy the message for the crew.', 'ok', 9000); } }, 900);
          } catch (e) { done(); U.toast('Not started: ' + E(R.whyFailed(e.message)), 'err', 12000); }
        })();
      } }]);
  }
  async function run(msg, fn, ok, after) {
    wait(msg);
    try { var r = await fn(); R.cur._stale = true; await load(); done(); if (ok) U.toast(ok, 'ok', 5000); if (after) after(r); try { localStorage.removeItem(ckKey(R.cur)); } catch (e) {} openSite(R.cur.site.GlobalID, 'open'); }
    catch (e) { done(); U.toast('Not saved: ' + E(R.whyFailed(e.message)), 'err', 12000); }
  }
  function saveNotes() { var n = document.getElementById('pprNotes'); if (!n || !R.cur) return; var st = ckGet(R.cur); st._notes = n.value; ckPut(R.cur, st); }
  function onClick(e) { var el = e.target.closest('[data-a]'); if (!el) return; if (el.tagName === 'BUTTON' || el.dataset.a === 'fly' || el.dataset.a === 'photo') { e.preventDefault(); act(el.dataset.a, el); } }
  function onChange(e) { var k = e.target.dataset && e.target.dataset.ck; if (k && R.cur) { var st = ckGet(R.cur); st[k] = e.target.checked; ckPut(R.cur, st); var sc = window.scrollY, ps = document.querySelector('.pprck'), pst = ps ? ps.scrollTop : 0; reviewView(); window.scrollTo(0, sc); var p2 = document.querySelector('.pprck'); if (p2) p2.scrollTop = pst; } }
  function onInput(e) { if (CP.hyr && CP.hyr.input(e)) return; if (e.target.id === 'pprQ') { R.q = e.target.value; R.focusQ = true; listView(); } else if (e.target.id === 'pprNotes') saveNotes(); }

  // ---------- printable preplan with an embedded map ----------
  var RM = 6378137;
  function merc(p) { return [RM * p[1] * Math.PI / 180, RM * Math.log(Math.tan(Math.PI / 4 + p[0] * Math.PI / 360))]; }
  function extentOf(pts, minM, aspect) {
    var xs = pts.map(merc), x0 = Math.min.apply(null, xs.map(function (p) { return p[0]; })), x1 = Math.max.apply(null, xs.map(function (p) { return p[0]; })), y0 = Math.min.apply(null, xs.map(function (p) { return p[1]; })), y1 = Math.max.apply(null, xs.map(function (p) { return p[1]; }));
    var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, k = 1 / Math.cos(pts[0][0] * Math.PI / 180), w = Math.max((x1 - x0) * 1.35, minM * k), h = Math.max((y1 - y0) * 1.35, minM * k / aspect);
    if (w / h > aspect) h = w / aspect; else w = h * aspect;
    return [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
  }
  function exportUrl(svc, ext, W, H) { return 'https://server.arcgisonline.com/ArcGIS/rest/services/' + svc + '/MapServer/export?bbox=' + ext.map(function (v) { return v.toFixed(2); }).join(',') + '&bboxSR=3857&imageSR=3857&size=' + W + ',' + H + '&format=jpg&transparent=false&dpi=192&f=image'; }
  function mapSvg(d, ext, W, H, o) {
    var sx = function (p) { var m = merc(p); return [((m[0] - ext[0]) / (ext[2] - ext[0]) * W).toFixed(1), ((ext[3] - m[1]) / (ext[3] - ext[1]) * H).toFixed(1)]; };
    var g = '';
    d.fps.forEach(function (f) { f._rings.forEach(function (r) { g += '<polygon points="' + r.map(function (p) { return sx(p).join(','); }).join(' ') + '" fill="rgba(253,184,51,.18)" stroke="#FDB833" stroke-width="5"/>'; }); });
    if (d.ll) { var p = sx(d.ll); g += '<g transform="translate(' + p[0] + ',' + p[1] + ') scale(1.6)"><path d="M0 0 C-14 -22 -18 -30 -18 -40 A18 18 0 1 1 18 -40 C18 -30 14 -22 0 0Z" fill="#C8102E" stroke="#fff" stroke-width="3"/><circle cy="-40" r="6" fill="#fff"/></g>'; }
    d.feats.forEach(function (f) {
      if (!f._ll || (o.field && (f.feat_sensitive === 'Yes' || f.feature_type === 'knox'))) return;
      var p = sx(f._ll), z = 46;
      g += '<svg x="' + (p[0] - z / 2) + '" y="' + (p[1] - z / 2) + '" width="' + z + '" height="' + z + '" viewBox="0 0 24 24">' + window.PPSYM.inner(f.feature_type) + '</svg>';
    });
    return '<svg class="pprsvg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" font-family="Barlow Condensed, Arial Narrow, Arial, sans-serif">' + g + '<g transform="translate(' + (W - 70) + ',80)"><circle r="42" fill="rgba(255,255,255,.9)" stroke="#111" stroke-width="3"/><path d="M0 -34 L12 8 L0 0 L-12 8Z" fill="#C8102E"/><text y="30" text-anchor="middle" font-size="22" font-weight="800">N</text></g>' + scaleBar(ext, W, H) + '</svg>';
  }
  function scaleBar(ext, W, H) {
    var lat = Math.atan(Math.sinh((ext[1] + ext[3]) / 2 / RM)), mpp = (ext[2] - ext[0]) / W * Math.cos(lat), ftpp = mpp * 3.28084;
    var opts = [25, 50, 100, 200, 250, 500, 1000, 2000], tgt = W * 0.18 * ftpp, ftv = opts.reduce(function (b, v) { return Math.abs(v - tgt) < Math.abs(b - tgt) ? v : b; }, opts[0]), px = ftv / ftpp;
    return '<g transform="translate(30,' + (H - 40) + ')"><rect x="-10" y="-30" width="' + (px + 110) + '" height="50" rx="6" fill="rgba(255,255,255,.88)"/><rect width="' + px + '" height="10" fill="#111"/><rect width="' + px / 2 + '" height="10" fill="#fff" stroke="#111" stroke-width="2"/><text x="' + (px + 10) + '" y="10" font-size="22" font-weight="700">' + ftv + ' ft</text></g>';
  }
  function legend(d, o) {
    var seen = {}; d.feats.forEach(function (f) { if (o.field && (f.feat_sensitive === 'Yes' || f.feature_type === 'knox')) return; seen[f.feature_type] = 1; });
    return Object.keys(seen).sort(function (a, b) { return S.features.findIndex(function (x) { return x[0] === a; }) - S.features.findIndex(function (x) { return x[0] === b; }); }).map(function (k) { return '<span>' + sym(k, 17) + E((FT[k] || FT.note).name) + '</span>'; }).join('');
  }
  function fact(l, v) { return has(v) ? '<div><span>' + E(l) + '</span><b>' + E(v) + '</b></div>' : ''; }
  function printView(copy) {
    var d = R.cur, s = d.site, field = copy === 'field', o = { field: field, print: 1 };
    if (field && restrictedOf(s) === 'Yes') copy = 'full', field = false, o.field = false;
    var pts = [].concat(d.ll ? [d.ll] : [], d.feats.filter(function (f) { return f._ll; }).map(function (f) { return f._ll; }), [].concat.apply([], d.fps.map(function (f) { return [].concat.apply([], f._rings); })));
    var W = 1600, H = 1000, siteMap = '', vic = '';
    if (pts.length) {
      var ext = extentOf(pts, 70, W / H), ext2 = extentOf([pts[0]], 1300, 1.6);
      siteMap = '<div class="pmap"><img src="' + exportUrl('World_Imagery', ext, W, H) + '" alt="Site map">' + mapSvg(d, ext, W, H, o) + '</div>';
      vic = '<div class="pmap vic"><img src="' + exportUrl('World_Street_Map', ext2, 1000, 625) + '" alt="Vicinity map"><svg class="pprsvg" viewBox="0 0 1000 625"><circle cx="500" cy="312" r="26" fill="none" stroke="#C8102E" stroke-width="7"/><circle cx="500" cy="312" r="7" fill="#C8102E"/></svg></div>';
    }
    var due = s.reviewed_date ? (function () { var x = new Date(s.reviewed_date); x.setMonth(x.getMonth() + (+s.review_months || 12)); return day(x.getTime()); })() : '';
    var stamp = s.status === 'Approved' ? 'APPROVED ' + day(s.reviewed_date) + (s.reviewer ? ' · ' + s.reviewer : '') : 'NOT APPROVED · ' + String(s.status || '').toUpperCase() + ' · DRAFT';
    var keyLoc = [['FDC', s.fdc_location], ['Sprinkler riser', s.riser_location], ['Alarm panel', s.facp_location]].concat(field ? [] : [['Knox box', s.knox_location], ['Gate / door code', s.gate_code]]);
    var foot = '<div class="pfoot"><span>Botetourt County Fire &amp; EMS · Fire Preplan ' + E(s.site_id || '') + '</span><span>' + (field ? 'FIELD COPY: no Knox, codes, contacts or photos' : 'PROTECTED: contains Knox, codes and contacts. Don\'t post or share outside the department.') + '</span><span>Printed ' + E(dtm(Date.now())) + (due ? ' · review due ' + E(due) : '') + '</span></div>';
    var hdr = function (sub) { return '<div class="phead"><img src="patch.png" alt=""><div class="pht"><div class="k">Botetourt County Fire &amp; EMS · Fire Preplan</div><h1>' + E(s.site_name || '') + '</h1><div class="pa">' + E([s.address, s.community].filter(Boolean).join(', ')) + (s.first_due ? ' · First due ' + E(s.first_due) : '') + '</div></div><div class="pid"><b>' + E(s.ref_code || s.site_id || '') + '</b>' + (s.ref_code ? '<small>' + E(s.site_id || '') + '</small>' : '') + '<span class="' + (s.status === 'Approved' ? 'ok' : 'bad') + '">' + E(stamp) + '</span>' + (sub ? '<i>' + E(sub) + '</i>' : '') + '</div></div><div class="pband"><i></i><i></i></div>'; };
    var p1 = '<section class="ppage">' + hdr(field ? 'Field copy' : 'Full preplan') +
      '<div class="pfacts">' + fact('Occupancy', s.occupancy + (s.occupancy_detail ? ' · ' + s.occupancy_detail : '')) + fact('Construction', s.construction) + fact('Roof', [s.roof, s.roof_struct].filter(has).join(' · ')) + fact('Stories', [s.stories_above && s.stories_above + ' above', s.stories_below && s.stories_below + ' below'].filter(Boolean).join(', ')) + fact('Square feet', (s.total_sqft || s.footprint_sqft) && (s.total_sqft || s.footprint_sqft).toLocaleString()) + fact('Fire flow', s.fire_flow_gpm && s.fire_flow_gpm.toLocaleString() + ' gpm') + fact('Sprinkler', s.sprinkler + (s.sprinkler_type && /Full|Partial/.test(s.sprinkler) ? ' · ' + s.sprinkler_type : '')) + fact('Standpipe', s.standpipe) + fact('Alarm', s.alarm) + fact('Water', s.water_supply) + fact('Occupants', [s.occ_day && s.occ_day + ' day', s.occ_night && s.occ_night + ' night'].filter(Boolean).join(' / ')) + fact('Target hazard', s.target_hazard === 'Yes' ? 'Yes' : '') + '</div>' +
      (siteMap || '<div class="pempty">No map location on this preplan.</div>') + '<div class="plegend">' + legend(d, o) + '<span><i class="pfp"></i>Building outline</span><span><i class="ppin"></i>Preplan pin</span></div>' +
      '<div class="pcols"><div><h4>Key locations</h4>' + keyLoc.filter(function (k) { return has(k[1]); }).map(function (k) { return '<div class="pkv"><span>' + E(k[0]) + '</span><b>' + E(k[1]) + '</b></div>'; }).join('') + (s.water_notes ? '<div class="pkv"><span>Water</span><b>' + E(s.water_notes) + '</b></div>' : '') + (s.access_notes ? '<div class="pkv"><span>Access</span><b>' + E(s.access_notes) + '</b></div>' : '') + '</div><div><h4>Tactical notes</h4><p class="ptac">' + E(s.tactical_notes || '—') + '</p>' + (has(s.hazard_notes) ? '<h4>Hazards</h4><p>' + E(s.hazard_notes) + '</p>' : '') + '</div></div>' + foot + '</section>';
    var p2 = '<section class="ppage">' + hdr('Details') + '<div class="pcols"><div>' + vic + '<h4>Map items</h4>' + featList(d, o) + '</div><div>' +
      S.pages.map(function (p) { var rows = fieldRows(d, p.f.filter(function (k) { return ['prepared_by', 'prepared_unit', 'prepared_date', 'tactical_notes'].indexOf(k) < 0; }), o); return rows ? '<h4>' + E(p.t) + '</h4><div class="pprfields p">' + rows + '</div>' : ''; }).join('') + '</div></div>' +
      '<h4>Hazardous materials</h4>' + hazTable(d) + (field ? '' : '<h4>Contacts</h4>' + conTable(d)) +
      '<div class="psign">Walked ' + E(day(s.prepared_date) || '') + (s.prepared_by || s.prepared_unit ? ' by ' + E([s.prepared_by, s.prepared_unit].filter(Boolean).join(', ')) : '') + ' · ' + E(stamp) + (s.review_months ? ' · reviewed every ' + s.review_months + ' months' : '') + '</div>' + foot + '</section>';
    var ph = d.pho.filter(function (p) { return (d.att[p.OBJECTID] || []).length; });
    var p3 = !field && ph.length ? '<section class="ppage">' + hdr('Photos') + '<div class="pphotos">' + ph.map(function (p) { return '<figure><img src="' + E(d.att[p.OBJECTID][0].url + '?token=' + encodeURIComponent(R.tok || '')) + '" alt=""><figcaption><b>' + E(p.photo_view || '') + '</b>' + (p.photo_caption ? ' · ' + E(p.photo_caption) : '') + '</figcaption></figure>'; }).join('') + '</div>' + foot + '</section>' : '';
    document.getElementById('pprMain').innerHTML = '<div class="pprtop noprint"><a class="pprbtn ghost" href="#open/' + E(gq(s.GlobalID)) + '">' + I('list') + '<span>Back to the preplan</span></a><div class="pprtitle"><h1>Print preview</h1><div class="pprsub">' + (field ? 'Field copy: leaves out Knox, codes, contacts, sensitive map items and photos.' : 'Full preplan: everything, including Knox, codes, contacts and photos.') + ' Use <b>Save as PDF</b> in the print dialog for a PDF.</div></div><span style="flex:1"></span><div class="pprtopb">' + (restrictedOf(s) === 'No' ? '<a class="pprbtn ghost" href="#print/' + E(gq(s.GlobalID)) + '/' + (field ? 'full' : 'field') + '">' + (field ? 'Full copy' : 'Field copy') + '</a>' : '') + '<button class="pprbtn pri" data-a="doprint">' + I('print') + '<span>Print / Save as PDF</span></button></div></div><div class="pdoc' + (field ? ' field' : '') + '">' + p1 + p2 + p3 + '</div>';
    document.title = 'Preplan ' + (s.site_id || '') + ' ' + (s.site_name || '') + (field ? ' (field copy)' : '');
  }
})(window.CP);

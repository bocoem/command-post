/* STORM FOLLOW-UPS (followups.html) — for EM staff, county ArcGIS sign-in.
   Tab 1 "Building Official": responder storm reports where the responder asked for a Building Official follow-up
   (or staff added one). Requested → Assigned → Completed / Not needed, with notes and a log.
   Tab 2 "House checks": every house check grouped by address (checks within 40 m), newest result on top, with
   New / Needs recheck / Rechecked / Handled / Referred / Closed, assignment, recheck due time, notes and a log.
   A newer check at the same address marks the earlier open ones Rechecked by itself.
   Data: the staff views BOCO_Storm_FollowUps and BOCO_HouseChecks_Staff (fu.data.js). Nothing else is stored. */
(function (CP) {
  'use strict';
  var A = CP.arc, E = CP.esc, D = window.FU_SCHEMA;
  var F = CP.fu = { tab: 'bo', bo: [], hc: [], houses: [], can: {}, filter: 'open', q: '' };
  var URL_ = { bo: D.base + D.views.bo + '/FeatureServer/0', hc: D.base + D.views.hc + '/FeatureServer/0' };
  var S123 = 'https://survey123.arcgis.com/share/';

  function me() { return (A.user && (A.user.name || A.user.username)) || (A.auth() && A.auth().user) || 'staff'; }
  function dtm(ms) { return ms ? new Date(ms).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''; }
  function ago(ms) { if (!ms) return ''; var m = Math.round((Date.now() - ms) / 60000); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; var h = Math.round(m / 60); if (h < 48) return h + ' h ago'; return Math.round(h / 24) + ' days ago'; }
  function ll(f) { return f && f.geometry && f.geometry.y != null ? [f.geometry.y, f.geometry.x] : null; }
  function el(id) { return document.getElementById(id); }
  function wait(t) { var w = el('fuWait'); if (!w) { w = document.createElement('div'); w.id = 'fuWait'; w.className = 'fuwait'; document.body.appendChild(w); } w.innerHTML = '<div><span class="fuspin"></span>' + E(t || 'Working…') + '</div>'; }
  function done() { var w = el('fuWait'); if (w) w.remove(); }
  function toast(t, bad) { var d = document.createElement('div'); d.className = 'futoast' + (bad ? ' bad' : ''); d.textContent = t; document.body.appendChild(d); setTimeout(function () { d.remove(); }, bad ? 6000 : 3000); }
  function pill(s) { return '<span class="fupill s-' + String(s || 'none').toLowerCase().replace(/[^a-z]+/g, '-') + '">' + E(s || '—') + '</span>'; }
  function typeLbl(t) { return String(t || '').replace(/_/g, ' ').replace(/^\w/, function (c) { return c.toUpperCase(); }); }
  function mapLink(p) { return p ? '<a class="fubtn ghost sm" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' + p[0].toFixed(6) + ',' + p[1].toFixed(6) + '">Directions</a>' : ''; }

  F.gid = {};
  function row(kind, f) { var a = f.attributes; if (a.GlobalID == null) { var k = Object.keys(a).filter(function (x) { return x.toLowerCase() === 'globalid'; })[0]; if (k) { F.gid[kind] = k; a.GlobalID = String(a[k]).replace(/[{}]/g, '').toUpperCase(); } } return { a: a, ll: ll(f) }; }
  async function all(url, where, fields) {
    var out = [], off = 0;
    for (;;) { var r = await A.req(url + '/query', { where: where, outFields: fields || '*', returnGeometry: true, outSR: 4326, resultOffset: off, resultRecordCount: 1000, orderByFields: 'CreationDate DESC' }); out = out.concat(r.features || []); if (!r.exceededTransferLimit || !(r.features || []).length) return out; off += r.features.length; }
  }
  async function save(kind, ups) {
    if (!ups.length) return;
    var gf = F.gid[kind] || 'GlobalID'; // Survey123 layers name it "globalid"
    var r = await A.req(URL_[kind] + '/applyEdits', { updates: ups.map(function (u) { var a = Object.assign({}, u); if (gf !== 'GlobalID') { a[gf] = '{' + String(a.GlobalID).replace(/[{}]/g, '') + '}'; delete a.GlobalID; } return { attributes: a }; }), useGlobalIds: true, rollbackOnFailure: true }, true);
    var bad = (r.updateResults || []).filter(function (x) { return !x.success; });
    if (bad.length) throw new Error((bad[0].error && bad[0].error.description) || 'ArcGIS refused the change');
  }

  // ---------- boot ----------
  F.boot = async function () {
    el('app').innerHTML = '<header class="fuhead"><img class="seal" src="seal.png" alt="Botetourt County Emergency Management seal"><div class="lock"><div class="k">Botetourt County Emergency Management</div><div class="t">Storm <i>Follow-ups</i></div></div><span style="flex:1"></span><nav id="fuNav"></nav></header><main id="fuMain" class="fumain"></main>';
    document.addEventListener('click', onClick); document.addEventListener('input', onInput); document.addEventListener('change', onInput);
    window.addEventListener('hashchange', route);
    try { if (await A.handleRedirect() === 'away') return; } catch (e) {}
    if (!A.signedIn()) return card('Sign in to track follow-ups', 'Use your county ArcGIS account. Building Official follow-ups are for Emergency Management staff; house checks also need the house checks group (they hold names and phone numbers).', '<button class="fubtn pri big" data-a="signin">Sign in with ArcGIS</button>');
    wait('Opening follow-ups…');
    try { var self = await A.req(A.portal + '/sharing/rest/community/self'); A.user = { username: self.username, name: self.fullName }; }
    catch (e) { done(); if (/token|Invalid|expired/i.test(e.message)) { A.signOut(); return F.boot(); } return card('Could not reach ArcGIS', E(e.message), '', true); }
    await Promise.all(['bo', 'hc'].map(function (k) { return A.req(URL_[k], {}).then(function () { F.can[k] = true; }).catch(function () { F.can[k] = false; }); }));
    done();
    if (!F.can.bo && !F.can.hc) return card('No access yet', 'Signed in as <b>' + E(me()) + '</b>, but this account can\'t open the follow-up lists. Building Official follow-ups need <b>BOCO Access 1 – Emergency Management</b>; house checks need that group or <b>BOCO Role – House Check Reviewers</b>. Ask Emergency Management to add you.', '', true);
    if (!F.can[F.tab]) F.tab = F.can.bo ? 'bo' : 'hc';
    await F.load(); route();
    setInterval(function () { if (!document.hidden && !el('fuMod')) F.load().then(route).catch(function () {}); }, 120000);
  };
  function card(t, body, extra, out) { el('fuNav').innerHTML = ''; el('fuMain').innerHTML = '<div class="fucard fumsg"><h2>' + E(t) + '</h2><p>' + body + '</p>' + (extra || '') + (out ? '<p><button class="fubtn ghost" data-a="signout">Sign in as someone else</button></p>' : '') + '</div>'; }

  F.load = async function () {
    var jobs = [];
    if (F.can.bo) jobs.push(all(URL_.bo, F.showAll ? '1=1' : "bo_followup = 'yes' OR fu_status IS NOT NULL").then(function (fs) { F.bo = fs.map(function (f) { return row('bo', f); }); }).catch(function (e) { F.boErr = e.message; }));
    if (F.can.hc) jobs.push(all(URL_.hc, '1=1').then(function (fs) { F.hc = fs.map(function (f) { return row('hc', f); }); F.houses = D.houses(F.hc); }).catch(function (e) { F.hcErr = e.message; }));
    await Promise.all(jobs);
    if (F.can.hc && F.houses.length) { // a newer check at the same address closes the earlier open ones
      var now = Date.now(), ups = []; F.houses.forEach(function (h) { ups = ups.concat(D.recheckUpdates(h, me(), now)); });
      if (ups.length) { try { await save('hc', ups); ups.forEach(function (u) { var r = F.hc.filter(function (x) { return x.a.GlobalID === u.GlobalID; })[0]; if (r) Object.assign(r.a, u); }); } catch (e) { console.warn('recheck link', e); } }
    }
  };

  // ---------- routing ----------
  function route() {
    var h = location.hash.replace(/^#/, ''), m = h.match(/^(bo|hc)(?:\/(.+))?$/);
    if (m && F.can[m[1]]) F.tab = m[1];
    nav();
    if (m && m[2]) return F.tab === 'bo' ? openBo(m[2]) : openHouse(m[2]);
    list();
  }
  function counts() {
    return { bo: F.bo.filter(function (r) { return D.boOpen(r.a); }).length, hc: F.houses.filter(function (h) { return D.hcOpen(h.latest.a); }).length };
  }
  function nav() {
    var c = counts();
    el('fuNav').innerHTML = (F.can.bo ? '<a class="fubtn ghost' + (F.tab === 'bo' ? ' on' : '') + '" href="#bo">Building Official' + (c.bo ? ' <b>' + c.bo + '</b>' : '') + '</a>' : '') +
      (F.can.hc ? '<a class="fubtn ghost' + (F.tab === 'hc' ? ' on' : '') + '" href="#hc">House checks' + (c.hc ? ' <b>' + c.hc + '</b>' : '') + '</a>' : '') +
      '<button class="fubtn ghost" data-a="refresh" title="Refresh">↻</button><button class="fubtn ghost" data-a="signout" title="Signed in as ' + E(me()) + '">Sign out</button>';
  }

  // ---------- lists ----------
  function bar(opts) {
    return '<div class="fubar"><div class="fuseg">' + opts.map(function (o) { return '<button class="' + (F.filter === o[0] ? 'on' : '') + '" data-a="filter" data-v="' + o[0] + '">' + E(o[1]) + '</button>'; }).join('') + '</div><input id="fuQ" class="fuq" type="search" placeholder="Search" value="' + E(F.q) + '"></div>';
  }
  function match(a, extra) { if (!F.q) return true; var s = JSON.stringify(a).toLowerCase() + ' ' + (extra || '').toLowerCase(); return F.q.toLowerCase().split(/\s+/).every(function (w) { return s.indexOf(w) >= 0; }); }
  function list() { return F.tab === 'bo' ? listBo() : listHc(); }
  function listBo() {
    var rows = F.bo.filter(function (r) {
      var s = D.boStatus(r.a);
      if (F.filter === 'open' && !D.boOpen(r.a)) return false;
      if (F.filter === 'done' && (s !== 'Completed' && s !== 'Not needed')) return false;
      if (F.filter === 'all' && !s && !F.showAll) return false;
      return match(r.a);
    });
    rows.sort(function (x, y) { var o = { Requested: 0, Assigned: 1 }; var a = o[D.boStatus(x.a)], b = o[D.boStatus(y.a)]; a = a == null ? 5 : a; b = b == null ? 5 : b; return a - b || (y.a.CreationDate || 0) - (x.a.CreationDate || 0); });
    var h = '<div class="fuintro"><h1>Building Official follow-ups</h1><p>Storm reports where a responder asked the Building Official to follow up. Assign each one, then mark it completed.</p></div>' + bar([['open', 'Open'], ['done', 'Done'], ['all', 'All']]) +
      '<label class="fuchk"><input type="checkbox" data-a="showall"' + (F.showAll ? ' checked' : '') + '> Include responder reports without a request (to add one)</label>';
    if (F.boErr) h += '<div class="fucard bad">Couldn\'t load: ' + E(F.boErr) + '</div>';
    h += rows.length ? '<div class="fulist">' + rows.map(function (r) {
      var a = r.a, s = D.boStatus(a);
      return '<a class="furow" href="#bo/' + E(a.GlobalID) + '"><div class="m"><div class="h">' + pill(s || 'No request') + '<b>' + E(typeLbl(a.type === 'other' ? a.type_other || 'Other' : a.type)) + '</b></div><div class="s">' + E(a.bo_request || a.comments || '') + '</div><div class="d">' + E(dtm(a.CreationDate)) + (a.name ? ' · ' + E(a.name) : '') + (a.fu_assigned ? ' · Assigned to ' + E(a.fu_assigned) : '') + '</div></div><span class="go">›</span></a>';
    }).join('') + '</div>' : '<div class="fucard fuempty">' + (F.filter === 'open' ? 'No open Building Official follow-ups.' : 'Nothing here.') + '</div>';
    el('fuMain').innerHTML = h;
  }
  function listHc() {
    var now = Date.now(), hs = F.houses.filter(function (h) {
      var a = h.latest.a;
      if (F.filter === 'open' && !D.hcOpen(a)) return false;
      if (F.filter === 'due' && !(D.hcOpen(a) && D.hcDue(a) && D.hcDue(a) <= now + 2 * 3600000)) return false;
      if (F.filter === 'done' && D.hcOpen(a)) return false;
      return match(a, h.rows.map(function (r) { return JSON.stringify(r.a); }).join(' '));
    });
    hs.sort(function (x, y) { var a = x.latest.a, b = y.latest.a; return (D.hcOpen(b) - D.hcOpen(a)) || ((D.hcDue(a) || 9e15) - (D.hcDue(b) || 9e15)) || (D.hcUrgency(a) - D.hcUrgency(b)) || ((b.CreationDate || 0) - (a.CreationDate || 0)); });
    var h = '<div class="fuintro"><h1>House checks</h1><p>One card per address. A new check at the same address marks the earlier one <b>Rechecked</b> by itself. Contains personal information: don\'t share.</p></div>' + bar([['open', 'Open'], ['due', 'Recheck due'], ['done', 'Handled / closed'], ['all', 'All']]);
    if (F.hcErr) h += '<div class="fucard bad">Couldn\'t load: ' + E(F.hcErr) + '</div>';
    h += hs.length ? '<div class="fulist">' + hs.map(function (hh) {
      var a = hh.latest.a, s = D.hcStatus(a), due = D.hcOpen(a) ? D.hcDue(a) : null, late = due && due <= now;
      return '<a class="furow" href="#hc/' + E(a.GlobalID) + '"><div class="m"><div class="h">' + pill(s) + (hh.rows.length > 1 ? '<span class="fucnt">' + hh.rows.length + ' checks</span>' : '') + (D.yes(a.hc_recheck) ? '<span class="fucnt">Recheck</span>' : '') + '<b>' + E(a.type === 'other' ? a.type_other || 'Other' : a.type || 'House check') + '</b></div><div class="s">' + E(a.resident_name || '') + (a.number_of_residents_at_this_add ? ' · ' + E(a.number_of_residents_at_this_add) + ' residents' : '') + (a.comments ? ' · ' + E(a.comments) : '') + '</div><div class="d">' + E(dtm(a.CreationDate)) + (a.responderteam_name ? ' · ' + E(a.responderteam_name) : '') + (a.hc_assigned ? ' · Assigned to ' + E(a.hc_assigned) : '') + (due ? ' · <span class="' + (late ? 'late' : '') + '">Recheck ' + (late ? 'overdue since ' : 'by ') + E(dtm(due)) + '</span>' : '') + '</div></div><span class="go">›</span></a>';
    }).join('') + '</div>' : '<div class="fucard fuempty">' + (F.filter === 'open' ? 'No open house checks.' : 'Nothing here.') + '</div>';
    el('fuMain').innerHTML = h;
  }

  // ---------- detail ----------
  function kv(k, v) { return v == null || v === '' ? '' : '<div class="fukv"><span>' + E(k) + '</span><b>' + E(v) + '</b></div>'; }
  function logHtml(log) { var ls = D.logLines(log); return ls.length ? '<div class="fulog">' + ls.reverse().map(function (l) { var m = l.match(/^\[([^\]]*)\]\s*(.*)$/); return '<div><span>' + E(m ? m[1] : '') + '</span>' + E(m ? m[2] : l) + '</div>'; }).join('') + '</div>' : '<p class="fudim">No actions yet.</p>'; }
  function mapBox(id, pts) {
    setTimeout(function () {
      var box = el(id); if (!box || !window.L) return; var p = pts.filter(Boolean); if (!p.length) { box.innerHTML = '<p class="fudim">No location.</p>'; return; }
      var m = L.map(box, { zoomControl: true, attributionControl: true }).setView(p[p.length - 1], 18);
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 20, attribution: 'Esri' }).addTo(m);
      p.forEach(function (q, i) { L.circleMarker(q, { radius: i === p.length - 1 ? 9 : 6, color: '#fff', weight: 2, fillColor: i === p.length - 1 ? '#FDB833' : '#8aa0b8', fillOpacity: 1 }).addTo(m); });
    }, 30);
    return '<div id="' + id + '" class="fumap"></div>';
  }
  function findBo(g) { return F.bo.filter(function (r) { return r.a.GlobalID === g; })[0]; }
  function openBo(g) {
    var r = findBo(g); if (!r) return list();
    var a = r.a, s = D.boStatus(a), open = D.boOpen(a);
    var acts = !s ? '<button class="fubtn pri" data-a="bo" data-v="request">Add a Building Official follow-up</button>' :
      (open ? '<button class="fubtn pri" data-a="bo" data-v="assign">' + (a.fu_assigned ? 'Reassign' : 'Assign') + '</button><button class="fubtn ok" data-a="bo" data-v="complete">Mark completed</button><button class="fubtn ghost" data-a="bo" data-v="notneeded">Not needed</button>' : '<button class="fubtn ghost" data-a="bo" data-v="reopen">Reopen</button>') + '<button class="fubtn ghost" data-a="bo" data-v="note">Add a note</button>';
    el('fuMain').innerHTML = '<a class="fuback" href="#bo">‹ All follow-ups</a><div class="fudet"><div class="fucard"><div class="h">' + pill(s || 'No request') + '<h2>' + E(typeLbl(a.type === 'other' ? a.type_other || 'Other' : a.type)) + '</h2></div>' +
      (a.bo_request ? '<div class="fuask"><span>What the responder asked the Building Official to look at</span>' + E(a.bo_request) + '</div>' : '') +
      kv('Reported', dtm(a.CreationDate) + ' (' + ago(a.CreationDate) + ')') + kv('Comments', a.comments) + kv('Responder', a.name) + kv('Phone', a.phone_contact) + kv('Email', a.email_contact) +
      kv('Assigned to', a.fu_assigned) + kv('Assigned on', dtm(a.fu_assigned_date)) + kv('Completed on', dtm(a.fu_done_date)) + kv('Latest note', a.fu_notes) +
      '<div class="fuacts">' + acts + mapLink(r.ll) + '</div></div><div class="fucard">' + mapBox('fuMapBo', [r.ll]) + '<h3>Log</h3>' + logHtml(a.fu_log) + '</div></div>';
  }
  function findHouse(g) { return F.houses.filter(function (h) { return h.rows.some(function (r) { return r.a.GlobalID === g; }); })[0]; }
  function openHouse(g) {
    var hh = findHouse(g); if (!hh) return list();
    var a = hh.latest.a, s = D.hcStatus(a), open = D.hcOpen(a), due = open ? D.hcDue(a) : null;
    var acts = (open ? '<button class="fubtn pri" data-a="hc" data-v="assign">' + (a.hc_assigned ? 'Reassign' : 'Assign') + '</button><button class="fubtn" data-a="hc" data-v="recheck">Needs recheck</button><button class="fubtn ok" data-a="hc" data-v="handled">Handled</button><button class="fubtn" data-a="hc" data-v="refer">Refer</button><button class="fubtn ghost" data-a="hc" data-v="close">Close</button>' : '<button class="fubtn ghost" data-a="hc" data-v="reopen">Reopen</button>') + '<button class="fubtn ghost" data-a="hc" data-v="note">Add a note</button>' +
      '<a class="fubtn ghost" target="_blank" rel="noopener" href="' + S123 + D.src.hc.form + (hh.ll ? '?center=' + hh.ll[0].toFixed(6) + ',' + hh.ll[1].toFixed(6) + '&field:hc_recheck=yes' : '') + '">New check here</a>' + mapLink(hh.ll);
    var hist = hh.rows.slice().reverse().map(function (r, i) { var x = r.a; return '<div class="fuhist' + (i === 0 ? ' now' : '') + '"><div class="h">' + pill(D.hcStatus(x)) + '<b>' + E(x.type === 'other' ? x.type_other || 'Other' : x.type || '') + '</b>' + (D.yes(x.hc_recheck) ? '<span class="fucnt">Recheck</span>' : '') + '</div><div class="d">' + E(dtm(x.CreationDate)) + (x.responderteam_name ? ' · ' + E(x.responderteam_name) : '') + '</div>' + (x.comments ? '<div class="s">' + E(x.comments) + '</div>' : '') + '</div>'; }).join('');
    el('fuMain').innerHTML = '<a class="fuback" href="#hc">‹ All house checks</a><div class="fudet"><div class="fucard"><div class="h">' + pill(s) + '<h2>' + E(a.type === 'other' ? a.type_other || 'Other' : a.type || 'House check') + '</h2></div>' +
      kv('Resident', a.resident_name) + kv('Phone', a.resident_phone_number) + kv('Residents at this address', a.number_of_residents_at_this_add) + kv('Comments', a.comments) + kv('Checked by', a.responderteam_name) + kv('Checked', dtm(a.CreationDate) + ' (' + ago(a.CreationDate) + ')') +
      kv('Responder says it needs another check', D.yes(a.hc_recheck_needed) ? 'Yes' : '') + kv('Assigned to', a.hc_assigned) + kv('Recheck due', due ? dtm(due) + (due <= Date.now() ? ' (overdue)' : '') : '') + kv('Referred to', a.hc_referred_to) + kv('Latest note', a.hc_notes) +
      '<div class="fuacts">' + acts + '</div><h3>Checks at this address (' + hh.rows.length + ')</h3>' + hist + '</div><div class="fucard">' + mapBox('fuMapHc', hh.rows.map(function (r) { return r.ll; })) + '<h3>Log</h3>' + hh.rows.slice().reverse().map(function (r) { return r.a.hc_log ? logHtml(r.a.hc_log) : ''; }).join('') + (hh.rows.some(function (r) { return r.a.hc_log; }) ? '' : '<p class="fudim">No actions yet.</p>') + '</div></div>';
  }

  // ---------- actions ----------
  var ASK = {
    assign: ['Assign to', 'Person, crew or agency', true], refer: ['Refer to', 'e.g. Social Services, Health Dept, Red Cross, Sheriff', true],
    recheck: ['Recheck by', '', false, 'due'], note: ['Note', 'What happened', false]
  };
  function modal(kind, act, cur) {
    var q = ASK[act], title = { request: 'Add a follow-up', assign: 'Assign', complete: 'Mark completed', notneeded: 'Not needed', reopen: 'Reopen', note: 'Add a note', recheck: 'Needs recheck', handled: 'Handled', refer: 'Refer', close: 'Close' }[act];
    var dueDef = kind === 'hc' && act === 'recheck' ? (D.hcSuggestedDue(cur) && D.hcSuggestedDue(cur) > Date.now() ? D.hcSuggestedDue(cur) : Date.now() + 12 * 3600000) : 0;
    var loc = function (ms) { var d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };
    var body = (q && q[2] ? '<label>' + E(q[0]) + '<input id="fuTo" placeholder="' + E(q[1]) + '" value="' + E(act === 'assign' ? (kind === 'bo' ? cur.fu_assigned : cur.hc_assigned) || (kind === 'bo' ? 'Building Official' : '') : '') + '"></label>' : '') +
      (dueDef ? '<label>Recheck by<input id="fuDue" type="datetime-local" value="' + loc(dueDef) + '"></label>' : '') +
      '<label>' + (act === 'note' ? 'Note' : 'Note (optional)') + '<textarea id="fuNote" rows="3" placeholder="What was done, who was called, what\'s next"></textarea></label>';
    var m = document.createElement('div'); m.id = 'fuMod'; m.className = 'fumodbg';
    m.innerHTML = '<div class="fumod"><h2>' + E(title) + '</h2>' + body + '<div class="fuacts"><button class="fubtn pri" data-a="go">Save</button><button class="fubtn ghost" data-a="x">Cancel</button></div></div>';
    document.body.appendChild(m); var f = el('fuTo') || el('fuNote'); if (f) f.focus();
    return new Promise(function (res) {
      m.addEventListener('click', function (e) { var b = e.target.closest('[data-a]'); if (e.target === m || (b && b.dataset.a === 'x')) { m.remove(); res(null); } else if (b && b.dataset.a === 'go') { var o = { to: el('fuTo') && el('fuTo').value, note: el('fuNote').value, due: el('fuDue') && el('fuDue').value ? new Date(el('fuDue').value).getTime() : undefined }; m.remove(); res(o); } });
    });
  }
  async function act(kind, v) {
    var g = location.hash.split('/')[1]; var r = kind === 'bo' ? findBo(g) : findHouse(g) && findHouse(g).latest; if (!r) return;
    var o = await modal(kind, v, r.a); if (!o) return;
    try {
      var u = kind === 'bo' ? D.boAction(r.a, v, o, me(), Date.now()) : D.hcAction(r.a, v, o, me(), Date.now());
      wait('Saving…'); await save(kind, [u]); Object.assign(r.a, u); done(); toast('Saved'); route();
    } catch (e) { done(); toast(e.message, true); }
  }
  function onClick(e) {
    var b = e.target.closest('[data-a]'); if (!b || b.closest('#fuMod')) return; var a = b.dataset.a;
    if (a === 'signin') return A.signIn();
    if (a === 'signout') { A.signOut(); location.hash = ''; return F.boot(); }
    if (a === 'refresh') { wait('Refreshing…'); return F.load().then(function () { done(); route(); }, function (er) { done(); toast(er.message, true); }); }
    if (a === 'filter') { F.filter = b.dataset.v; return list(); }
    if (a === 'bo' || a === 'hc') return act(a, b.dataset.v);
  }
  function onInput(e) {
    if (e.target.id === 'fuQ') { F.q = e.target.value; var p = e.target.selectionStart; list(); var q = el('fuQ'); q.focus(); try { q.setSelectionRange(p, p); } catch (x) {} }
    if (e.target.dataset && e.target.dataset.a === 'showall') { F.showAll = e.target.checked; F.filter = F.showAll ? 'all' : 'open'; wait('Loading…'); F.load().then(function () { done(); list(); }); }
  }
})(window.CP);

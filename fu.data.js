/* STORM FOLLOW-UPS — shared rules (fu.js, ops/followups.js, tests)
   Building Official follow-ups on responder storm reports, and house check tracking (rechecks, handled, referred…).
   Responders ask for a follow-up in the Survey123 forms (no sign-in). EM staff track them in the Experience Builder app "BEACON Storm Follow-ups"
   (county ArcGIS sign-in). Everything stays in the forms' own layers: staff fields are added to each layer and are
   only readable or editable through the staff views; the public forms stay add-only and never show them. */
(function (root) {
  'use strict';
  var BASE = 'https://services6.arcgis.com/6h5xc2eGkGuRiFia/arcgis/rest/services/';
  var D = {
    base: BASE,
    // source services behind each Survey123 form (the form writes through its public add-only _form view)
    src: {
      bo: { form: '87946e73db344d4da8e41655a205e6e7', svc: 'survey123_87946e73db344d4da8e41655a205e6e7', item: '1aab665682704b069984e007d561c8ce' },
      hc: { form: '3c05a771c9124f6096c7de50b40201b5', svc: 'survey123_3c05a771c9124f6096c7de50b40201b5', item: '479a03129bc248e0977fac75954bd4c9' }
    },
    // staff views (Query, Update; shared to staff groups only)
    views: { bo: 'BOCO_Storm_FollowUps', hc: 'BOCO_HouseChecks_Staff' },
    BO_STATUS: ['Requested', 'Assigned', 'Completed', 'Not needed'],
    HC_STATUS: ['New', 'Needs recheck', 'Rechecked', 'Handled', 'Referred', 'Closed'],
    BO_OPEN: ['Requested', 'Assigned'],
    HC_OPEN: ['New', 'Needs recheck', 'Referred'],
    // pick lists (Daniel can edit them in ArcGIS: the staff view → Data → Fields → the field → List of values; Check and repair adds new ones but never removes)
    BO_WHO: ['Building Official', 'Deputy Building Official', 'Building Inspector', 'Fire Marshal', 'EM staff'],
    HC_WHO: ['Fire & EMS crew', "Sheriff's Office deputy", 'EM staff', 'CERT team', 'Social Services', 'Health Department'],
    HC_REFER: ['Social Services', 'Adult Protective Services', 'Health Department', 'Red Cross', "Sheriff's Office", 'Fire & EMS', 'Utility company', 'Family / caregiver', 'Other (see note)'],
    SAME_HOUSE_M: 40, // house checks closer than this are the same address
    LOG_MAX: 8000
  };
  function dom(name, codes) { return { type: 'codedValue', name: name, codedValues: codes.map(function (c) { return { name: c, code: c }; }) }; }
  function S(name, alias, len, d) { var f = { name: name, alias: alias, type: 'esriFieldTypeString', length: len || 255, nullable: true, editable: true }; if (d) f.domain = d; return f; }
  function T(name, alias) { return { name: name, alias: alias, type: 'esriFieldTypeDate', length: 8, nullable: true, editable: true }; }
  // staff fields added to the source layers (the form questions themselves come from Survey123 when the form is published)
  D.fields = {
    bo: [
      S('fu_status', 'Follow-up status', 32, dom('fu_status', D.BO_STATUS)),
      S('fu_assigned', 'Assigned to', 128, dom('fu_assigned', D.BO_WHO)),
      T('fu_assigned_date', 'Assigned on'),
      T('fu_done_date', 'Completed on'),
      S('fu_notes', 'Follow-up notes', 2000),
      S('fu_log', 'Follow-up log', D.LOG_MAX),
      T('fu_updated', 'Follow-up updated'),
      S('fu_by', 'Follow-up updated by', 128)
    ],
    hc: [
      S('hc_status', 'Check status', 32, dom('hc_status', D.HC_STATUS)),
      S('hc_assigned', 'Assigned to', 128, dom('hc_assigned', D.HC_WHO)),
      T('hc_recheck_due', 'Recheck due'),
      S('hc_referred_to', 'Referred to', 128, dom('hc_referred_to', D.HC_REFER)),
      S('hc_notes', 'Staff notes', 2000),
      S('hc_log', 'Check log', D.LOG_MAX),
      S('hc_parent', 'Earlier check at this address', 64),
      T('hc_updated', 'Status updated'),
      S('hc_by', 'Status updated by', 128)
    ]
  };
  // the questions added to the forms (Survey123 creates these fields on publish)
  D.formFields = { bo: ['bo_followup', 'bo_request'], hc: ['hc_recheck', 'hc_recheck_needed'] };

  // ---------- status ----------
  D.yes = function (v) { return /^(yes|true|1)$/i.test(String(v == null ? '' : v).trim()); };
  D.boStatus = function (a) { return a.fu_status || (D.yes(a.bo_followup) ? 'Requested' : ''); };
  D.boOpen = function (a) { return D.BO_OPEN.indexOf(D.boStatus(a)) >= 0; };
  D.hcStatus = function (a) { return a.hc_status || 'New'; };
  D.hcOpen = function (a) { return D.HC_OPEN.indexOf(D.hcStatus(a)) >= 0; };
  var H = 3600000;
  // when a house check should be checked again, from what the responder found (null = no recheck needed)
  D.hcSuggestedDue = function (a) {
    var t = a.CreationDate || Date.now(), ty = String(a.type || '');
    if (/12 Hours/i.test(ty)) return t + 12 * H;
    if (/24 Hours/i.test(ty)) return t + 24 * H;
    if (/Needs Attention|Needs Evacuation/i.test(ty)) return t; // now
    if (D.yes(a.hc_recheck_needed)) return t + 24 * H;
    return null;
  };
  D.hcDue = function (a) { return a.hc_recheck_due || (D.hcStatus(a) === 'Needs recheck' || D.hcStatus(a) === 'New' ? D.hcSuggestedDue(a) : null); };
  D.hcUrgency = function (a) { // lower = more urgent (list sort)
    var ty = String(a.type || '');
    if (/Needs Evacuation/i.test(ty)) return 0; if (/Needs Attention/i.test(ty)) return 1; if (/12 Hours/i.test(ty)) return 2; if (/24 Hours/i.test(ty)) return 3; return 5;
  };

  // ---------- the log: one line per action, newest last, capped ----------
  D.stamp = function (ms) { var d = new Date(ms); return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }); };
  D.logLine = function (who, ms, text) { return '[' + D.stamp(ms) + ' · ' + (who || 'staff') + '] ' + String(text || '').replace(/\s+/g, ' ').trim(); };
  D.appendLog = function (log, line, max) {
    max = max || D.LOG_MAX; var s = (log ? String(log).replace(/\s+$/, '') + '\n' : '') + line;
    while (s.length > max) { var i = s.indexOf('\n'); if (i < 0) return s.slice(-max); s = '…' + s.slice(i + 1).replace(/^…/, ''); if (s.indexOf('\n') < 0 && s.length > max) return s.slice(-max); }
    return s;
  };
  D.logLines = function (log) { return String(log || '').split('\n').filter(function (x) { return x.trim(); }); };

  // ---------- house checks: same address = within SAME_HOUSE_M ----------
  function meters(a, b) { var r = Math.PI / 180, x = (b[1] - a[1]) * r * Math.cos((a[0] + b[0]) / 2 * r), y = (b[0] - a[0]) * r; return 6371000 * Math.hypot(x, y); }
  D.meters = meters;
  // rows: [{a: attributes, ll: [lat, lon] | null}] -> houses: [{rows: oldest..newest, latest, ll}]
  D.houses = function (rows, m) {
    m = m || D.SAME_HOUSE_M; var hs = [];
    rows.slice().sort(function (x, y) { return (x.a.CreationDate || 0) - (y.a.CreationDate || 0); }).forEach(function (r) {
      var h = null, best = 1e12;
      if (r.ll) hs.forEach(function (o) { if (!o.ll) return; var d = meters(r.ll, o.ll); if (d <= m && d < best) { best = d; h = o; } });
      if (!h) { h = { rows: [], ll: r.ll }; hs.push(h); }
      h.rows.push(r); h.latest = r; h.ll = r.ll || h.ll;
    });
    return hs;
  };
  // writes that make the earlier checks at a house agree with the newest one: earlier open checks become "Rechecked",
  // and the newest records which check it follows. Pure: returns [{GlobalID, …}] updates (attributes only).
  D.recheckUpdates = function (house, who, now) {
    var ups = [], rows = house.rows; if (rows.length < 2) return ups;
    var latest = house.latest.a;
    rows.slice(0, -1).forEach(function (r, i) {
      var a = r.a; if (!D.hcOpen(a)) return;
      var next = rows[i + 1].a;
      ups.push({ GlobalID: a.GlobalID, hc_status: 'Rechecked', hc_updated: now, hc_by: who, hc_log: D.appendLog(a.hc_log, D.logLine(who, now, 'Rechecked: newer house check ' + D.stamp(next.CreationDate || now) + (next.type ? ' (' + next.type + ')' : ''))) });
    });
    var prev = rows[rows.length - 2].a;
    if (!latest.hc_parent && prev.GlobalID) ups.push({ GlobalID: latest.GlobalID, hc_parent: String(prev.GlobalID).replace(/[{}]/g, '').toUpperCase() });
    return ups;
  };

  // ---------- actions -> attribute updates (pure) ----------
  // kind 'bo': act = assign | complete | notneeded | reopen | note | request ; o = {to, note}
  D.boAction = function (a, act, o, who, now) {
    o = o || {}; var u = { GlobalID: a.GlobalID, fu_updated: now, fu_by: who }, msg, note = String(o.note || '').trim();
    if (act === 'request') { u.fu_status = 'Requested'; msg = 'Follow-up requested by staff'; }
    else if (act === 'assign') { if (!String(o.to || '').trim()) throw new Error('Who is it assigned to?'); u.fu_status = 'Assigned'; u.fu_assigned = String(o.to).trim(); u.fu_assigned_date = now; msg = 'Assigned to ' + u.fu_assigned; }
    else if (act === 'complete') { u.fu_status = 'Completed'; u.fu_done_date = now; msg = 'Completed'; }
    else if (act === 'notneeded') { u.fu_status = 'Not needed'; u.fu_done_date = now; msg = 'Marked not needed'; }
    else if (act === 'reopen') { u.fu_status = a.fu_assigned ? 'Assigned' : 'Requested'; u.fu_done_date = null; msg = 'Reopened'; }
    else if (act === 'note') { if (!note) throw new Error('Type a note first.'); msg = 'Note'; }
    else throw new Error('Unknown action ' + act);
    if (note) { msg += ': ' + note; u.fu_notes = note; }
    u.fu_log = D.appendLog(a.fu_log, D.logLine(who, now, msg));
    return u;
  };
  // kind 'hc': act = assign | recheck | handled | refer | close | reopen | note ; o = {to, note, due}
  D.hcAction = function (a, act, o, who, now) {
    o = o || {}; var u = { GlobalID: a.GlobalID, hc_updated: now, hc_by: who }, msg, note = String(o.note || '').trim();
    if (act === 'assign') { if (!String(o.to || '').trim()) throw new Error('Who is it assigned to?'); u.hc_assigned = String(o.to).trim(); if (D.hcStatus(a) === 'New') u.hc_status = 'Needs recheck'; msg = 'Assigned to ' + u.hc_assigned; }
    else if (act === 'recheck') { u.hc_status = 'Needs recheck'; u.hc_recheck_due = o.due || D.hcSuggestedDue(a) || now + 24 * H; msg = 'Needs recheck by ' + D.stamp(u.hc_recheck_due); }
    else if (act === 'handled') { u.hc_status = 'Handled'; u.hc_recheck_due = null; msg = 'Handled'; }
    else if (act === 'refer') { if (!String(o.to || '').trim()) throw new Error('Referred to whom?'); u.hc_status = 'Referred'; u.hc_referred_to = String(o.to).trim(); msg = 'Referred to ' + u.hc_referred_to; }
    else if (act === 'close') { u.hc_status = 'Closed'; u.hc_recheck_due = null; msg = 'Closed'; }
    else if (act === 'reopen') { u.hc_status = 'Needs recheck'; msg = 'Reopened'; }
    else if (act === 'note') { if (!note) throw new Error('Type a note first.'); msg = 'Note'; }
    else throw new Error('Unknown action ' + act);
    if (note) { msg += ': ' + note; u.hc_notes = note; }
    u.hc_log = D.appendLog(a.hc_log, D.logLine(who, now, msg));
    return u;
  };

  // ---------- view specs (EM Ops setup builds and checks these) ----------
  D.viewSpec = {
    bo: { name: D.views.bo, title: 'BEACON Storm Follow-ups (staff)', src: D.src.bo.svc, caps: 'Query,Update,Editing', groups: ['BOCO Access 1 - Emergency Management (Full Access)', 'BOCO Role - Building Officials'], hidden: [] },
    hc: { name: D.views.hc, title: 'BEACON House Checks (staff)', src: D.src.hc.svc, caps: 'Query,Update,Editing', groups: ['BOCO Access 1 - Emergency Management (Full Access)', 'BOCO Role - House Check Reviewers'], hidden: [] }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = D; else root.FU_SCHEMA = D;
})(typeof window !== 'undefined' ? window : this);

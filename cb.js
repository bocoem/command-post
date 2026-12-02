/* BEACON — Command Board (commandboard.html)
   A tap-first tactical board for the first hour: fire alarms and structure fires most often, any incident when needed.
   It is a Command Post incident from the first tap: units are the incident's resources, assignments are its
   teams & areas (ICS 204), benchmarks, PAR, MAYDAY and CAN reports go in its activity log, and the IC goes in the org.
   "Move to Command Post" opens the same incident in Command Post with nothing to re-enter.
   Tablet or computer: full board. Phone: live read-only view (or ?view=1). Works offline like the rest of BEACON. */
(function (CP) {
  'use strict';
  var A = CP.arc, U = CP.ui, E = CP.esc, I = U.icon, AL = CP.alive;
  var CB = CP.cb = { inc: null, sel: null, list: null, saving: false };
  var TEMPLATES = {
    alarm: { n: 'Fire alarm', type: 'Fire', icon: 'bell', assign: [['group', 'Investigation'], ['staging', 'Staging']],
      marks: ['On-scene report · command established', 'Investigation started', 'Panel checked / zone found', 'Cause found', 'Area clear · no fire', 'System reset or turned over to owner'] },
    structure: { n: 'Structure fire', type: 'Fire', icon: 'flame', assign: [['group', 'Fire Attack'], ['group', 'Search'], ['group', 'Water Supply'], ['group', 'RIT'], ['group', 'On-Deck'], ['group', 'Ventilation'], ['staging', 'Staging'], ['group', 'Rehab']],
      marks: ['On-scene report · command established', '360 complete', 'Water supply established', 'RIT / On-Deck (2-Out) in place', 'Water on fire', 'Primary search complete', 'Knockdown', 'Fire control', 'Secondary search complete', 'Utilities secured', 'Loss stopped'] },
    vehicle: { n: 'Vehicle fire', type: 'Vehicle', icon: 'flame', assign: [['group', 'Fire Attack'], ['group', 'Traffic Control'], ['staging', 'Staging']], marks: ['On-scene report · command established', 'Work area blocked (fend-off)', 'Water on fire', 'Knockdown', 'Fire control', 'Hazards mitigated', 'Roadway cleared'] },
    brush: { n: 'Brush / wildland', type: 'Wildfire', icon: 'leaf', assign: [['division', 'Division A'], ['division', 'Division Z'], ['group', 'Water Supply'], ['staging', 'Staging']], marks: ['On-scene report · command established', '360 / lookouts posted', 'LCES: lookouts, comms, escape routes, safety zones', 'Anchor point established', 'Water supply established', 'Forward spread stopped', 'Contained', 'Mop-up complete'] },
    mva: { n: 'Vehicle accident', type: 'Vehicle', icon: 'car', assign: [['group', 'Extrication'], ['group', 'Patient Care'], ['group', 'Traffic Control'], ['group', 'Fire Protection'], ['staging', 'Staging']],
      marks: ['On-scene report · command established', 'Work area blocked (fend-off)', 'Triage report', 'Rescue/Extrication started', 'Rescue/Extrication completed', 'All patients transported', 'Roadway cleared'] },
    mci: { n: 'Mass casualty (MCI)', type: 'Other', icon: 'mci', assign: [['group', 'Triage'], ['group', 'Treatment'], ['group', 'Transport'], ['staging', 'Ambulance Staging']],
      marks: ['MCI declared · level set', 'Triage report', 'Triage started', 'Treatment area set up', 'Hospitals / RHCC notified', 'Triage complete', 'All RED transported', 'All patients transported'] },
    hazard: { n: 'Hazard / investigation', type: 'Fire', icon: 'bell', assign: [['group', 'Investigation'], ['group', 'Hazard Control'], ['staging', 'Staging']],
      marks: ['On-scene report · command established', 'Meter readings / area checked', 'Source found', 'Hazard controlled', 'Utility / owner notified', 'Released to owner'] },
    rescue: { n: 'Rescue', type: 'Other', icon: 'rescue', assign: [['group', 'Rescue'], ['group', 'Patient Care'], ['group', 'Safety'], ['staging', 'Staging']],
      marks: ['Size-up · victims located', 'Scene made safe', 'Access to victim', 'Victim removed', 'Patient care transferred', 'All personnel accounted for'] },
    other: { n: 'Other incident', type: 'Other', icon: 'flag', assign: [['staging', 'Staging']], marks: ['Scene size-up complete', 'Hazards identified', 'Incident stabilized', 'Scene cleared'] }
  };
  // Botetourt County fire call types and their current recommended responses (Current Fire Responses and Call Types.xlsx).
  // [CAD call type, recommended response, template, note]
  var CALLS = [
    ['F - FIRE ALARM', '2 FD, 1 EMS', 'alarm'], ['TARGET FIRE ALARM', '3 FD, 1 EMS, COUNTY 12', 'alarm'],
    ['F - STRUCTURE FIRE', '2 FD, 2 EMS, COUNTY 12', 'structure'], ['TARGET STRUCTURE', '3 FD, 2 EMS, COUNTY 12, COUNTY 11', 'structure'], ['F - WORKING FIRE', '2 FD, 2 EMS, COUNTY 12, ON-CALL, POWER COMPANY', 'structure', 'Working fire adds on-call and the power company'],
    ['F - VEHICLE FIRE', '1 FD, 1 EMS', 'vehicle'], ['F - BRUSH / GRASS FIRE', '1 FD, 1 MU', 'brush', 'MU will change to 1 EMS'], ['F - BURN ILLEGALLY', '1 FD', 'brush'],
    ['F - DUMPSTER FIRE', '1 FD, 1 EMS', 'vehicle'], ['F - OTHER FIRE', '1 FD, 1 EMS', 'vehicle'], ['F - SMOKE REPORT', '1 FD, 1 EMS', 'hazard'],
    ['F - CARBON MONOXIDE', '1 FD, 1 MU', 'hazard', 'MU will change to 1 EMS'], ["F - NAT'L GAS LEAK", '2 FD, 1 EMS', 'hazard'], ['F - INSIDE FIRE HAZARD', '2 FD, 1 EMS', 'hazard'],
    ['F - HAZMAT', '1 FD, 1 MU, COUNTY 11', 'hazard', 'MU will change to 1 EMS'], ['F - WIRES DOWN/TRANSFORMER', '1 FD', 'hazard'], ['F - FIRE SERVICE CALL', '1 FD', 'other'], ['F - FIRE STANDBY', '', 'other', 'No response plan'],
    ['F - ELEVATOR RESCUE', '1 FD', 'rescue'],
    ['MVC - ENTRAPMENT', '1 FD, 2 EMS, 1 SQUAD, COUNTY 12, VSP, LG', 'mva', 'LG as needed'], ['MVC - INJURY', '1 FD, 1 EMS, VSP', 'mva'], ['MVC - FD ONLY (NO PI)', '1 FD, VSP', 'mva'], ['MVC - VSP ONLY (NO PI)', 'VSP', 'mva'],
    ['MVC - MCI/BUS', '2 FD, 3 EMS, 1 SQUAD, COUNTY 11, COUNTY 12, VSP, LG', 'mci', 'LG as needed'],
    ['F - AIRPLANE CRASH', '1 FD, 2 EMS, COUNTY 12, COUNTY 11, VSP', 'mci'], ['F - TRAIN DERAILMENT', '1 FD, 1 MU, ON-CALL', 'mci', 'MU will change to 1 EMS'],
    ['SOTT - SEARCH & RESCUE', '1 FD, SOTT, COUNTY 7, LE', 'rescue'], ['SOTT - TECHNICAL RESCUE', '1 FD, 1 SQUAD, 1 MU, SOTT, COUNTY 12, COUNTY 7', 'rescue', 'MU can change to 1 EMS'], ['SOTT - WATER RESCUE', '1 FD, 1 SQUAD, 1 MU, SOTT, COUNTY 12, COUNTY 7', 'rescue', 'MU can change to 1 EMS'],
    ['BOMB SCARE', '1 DEP, 1 SGT, COUNTY 11', 'other', 'Then 2 MU, 1 RS, 2 FD (MU will change to 2 EMS)']
  ];
  function callFor(type) { var t = String(type || '').toUpperCase().replace(/\s+/g, ' ').trim(); if (!t) return null; var c = CALLS.find(function (x) { return x[0] === t; }) || CALLS.find(function (x) { return x[0].replace(/^F - /, '') === t.replace(/^F - /, ''); }) || CALLS.find(function (x) { return t.indexOf(x[0].replace(/^F - /, '').split(/[ \/(]/)[0]) >= 0 && x[0].replace(/^F - /, '').split(/[ \/(]/)[0].length > 3; }); return c || null; }
  // response line -> slots: [{label, n, match}]
  function slots(resp) {
    return String(resp || '').split(/,\s*/).filter(Boolean).map(function (p) {
      var m = /^(\d+)\s+(.+)$/.exec(p.trim()), n = m ? +m[1] : 1, l = (m ? m[2] : p).trim().toUpperCase();
      var test = /^(FD)$/.test(l) ? function (r) { return /Engine|Ladder|Tanker|Brush/.test(r.kind); } : /^(EMS|MU)$/.test(l) ? function (r) { return /Ambulance/.test(r.kind); } : /^SQUAD$/.test(l) ? function (r) { return /Rescue/.test(r.kind); }
        : /^VSP$/.test(l) ? function (r) { return /Law/.test(r.kind) && /^(VSP|TROOP|VA)/i.test(r.name || ''); } : /^(LE|DEP|SGT)$/.test(l) ? function (r) { return /Law/.test(r.kind); } : /^LG$/.test(l) ? function (r) { return /^HC|LG|LIFE/i.test(r.name); } : /^COUNTY (\d+)$/.test(l) ? (function (num) { return function (r) { return new RegExp('(^|\\D)' + num + '$').test((r.name || '').replace(/\s+/g, '')); }; })(l.split(' ')[1]) : null;
      return { label: l, n: n, test: test };
    });
  }
  var ADD_ASSIGN = { Groups: ['Fire Attack', 'Search', 'Ventilation', 'Water Supply', 'RIT', 'On-Deck', 'Recycle', 'Lookouts', 'Salvage', 'Overhaul', 'Utilities', 'Exposure', 'Medical', 'Rehab', 'Traffic Control', 'Investigation', 'Extrication', 'Patient Care', 'Fire Protection', 'Landing Zone'], Branches: ['Fire Branch', 'EMS Branch', 'Law Enforcement Branch'], EMS: [ 'Triage', 'Treatment', 'Transport', 'Ambulance Staging'], Divisions: ['Division 1', 'Division 2', 'Division 3', 'Roof', 'Basement', 'Side A', 'Side B', 'Side C', 'Side D'], Staging: ['Staging', 'Level 2 Staging'] };
  var KINDS = [['E', 'Engine', 'Engine'], ['L', 'Ladder', 'Ladder/Truck'], ['T', 'Tanker', 'Tanker/Tender'], ['R', 'Rescue', 'Rescue'], ['M', 'Medic', 'Ambulance (ALS)'], ['BR', 'Brush', 'Brush Truck'], ['BC', 'Chief', 'Overhead (single person)'], ['S', 'Squad', 'Rescue'], ['A', 'Ambulance', 'Ambulance (BLS)'], ['HC', 'Helicopter', 'Other'], ['VSP', 'State Police', 'Law Enforcement'], ['PD', 'Police', 'Law Enforcement'], ['U', 'Other', 'Other']];
  var MODES = ['Investigating', 'Rescue', 'Interior Attack', 'Exterior Attack', 'Defensive']; // manual: operational modes
  var COND = ['Nothing showing', 'Smoke showing', 'Fire showing', 'Working fire', 'Under control'];
  // status buttons that fit the kind of incident (fire terms only on fires)
  var SETS = {
    fire: [MODES, COND],
    wild: [['Size-up', 'Direct attack', 'Indirect attack', 'Structure protection', 'Mop-up'], ['Spreading', 'Spotting', 'Holding', 'Contained', 'Controlled']],
    mva: [['Size-up', 'Rescue', 'Stabilized', 'Recovery'], ['No injuries', 'Injuries', 'Entrapment', 'Rollover', 'Vehicle fire', 'Hazmat / fluids']],
    mci: [['Size-up', 'Triage', 'Treatment', 'Transport', 'Recovery'], ['Patients still being found', 'All patients found', 'Patients being transported', 'All patients transported']],
    rescue: [['Size-up', 'Rescue', 'Recovery'], ['Victim not located', 'Victim located', 'Access made', 'Victim removed']],
    hazard: [['Investigating', 'Mitigating', 'Monitoring'], ['Nothing found', 'Readings present', 'Source found', 'Hazard controlled']],
    other: [['Size-up', 'Active', 'Stabilized', 'Recovery'], ['Initial', 'Escalating', 'Stable', 'Under control']]
  };
  function setFor(tk) { return tk === 'brush' ? SETS.wild : /^(structure|vehicle|alarm)$/.test(tk) ? SETS.fire : SETS[tk] || SETS.other; }

  // ---------- Fire & EMS look ----------
  var PATCH = 'patch.png'; // Botetourt County Fire & EMS patch (full resolution, cached for offline)
  var SVG = {
    flame: '<path d="M12 2c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.6 1.6-4 2-6.5 1 1.2 2 2 3 2.2C12 5.6 11.5 4 12 2z"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0"/>',
    car: '<path d="M3 13l2-5a2 2 0 0 1 2-1.4h10A2 2 0 0 1 19 8l2 5v5h-3v-2H6v2H3zM5 13h14"/><circle cx="7.5" cy="15" r="1"/><circle cx="16.5" cy="15" r="1"/>',
    leaf: '<path d="M5 19c0-8 5-13 15-14-1 10-6 15-14 15M5 19l7-7"/>',
    flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>',
    mci: '<path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z"/>',
    engine: '<path d="M2 16V9h10v7M12 11h5l4 3v2M2 16h19"/><circle cx="6" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/><path d="M3 7h8"/>',
    ladder: '<path d="M7 3v18M17 3v18M7 7h10M7 11h10M7 15h10M7 19h10"/>',
    tanker: '<path d="M12 3l5.5 8a6 6 0 1 1-11 0z"/>',
    rescue: '<path d="M14 6l4 4-8 8-4-4zM16 4l4 4M4 20l2-2"/>',
    medic: '<path d="M10.5 3h3v6.4l5.5-3.2 1.5 2.6-5.5 3.2 5.5 3.2-1.5 2.6-5.5-3.2V21h-3v-6.4L5 17.8l-1.5-2.6L9 12 3.5 8.8 5 6.2l5.5 3.2z"/>',
    chief: '<path d="M3 16h18M5 16a7 7 0 0 1 14 0M12 9V6M9.5 6h5"/>',
    police: '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/>',
    brushk: '<path d="M5 19c0-8 5-13 15-14-1 10-6 15-14 15M5 19l7-7"/>',
    heli: '<path d="M3 6h18M12 6v3M6 9h9a3 3 0 0 1 0 6H8a2 2 0 0 1-2-2zM15 15l2 4M9 15l-1 4M6 19h12"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
    vent: '<path d="M12 20V5M6 11l6-6 6 6"/>',
    water: '<path d="M12 3l5.5 8a6 6 0 1 1-11 0z"/>',
    rit: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/><path d="M6.3 6.3l3.2 3.2M17.7 6.3l-3.2 3.2M6.3 17.7l3.2-3.2M17.7 17.7l-3.2-3.2"/>',
    rehab: '<path d="M5 9h11v5a5 5 0 0 1-10 0zM16 10h2a2 2 0 0 1 0 4h-2M8 3v3M12 3v3"/>',
    staging: '<path d="M7 20V4h6a4 4 0 0 1 0 8H7"/>',
    traffic: '<path d="M12 3l7 17H5zM9.5 14h5M10.6 10h2.8"/>',
    tools: '<path d="M14 6l4 4-8 8-4-4zM16 4l4 4M4 20l2-2"/>',
    triage: '<path d="M5 3h14v18H5zM9 7h6M9 11h6M9 15h3"/>',
    hazmat: '<path d="M12 3l9 9-9 9-9-9z"/><path d="M12 8v5M12 16v.5"/>',
    pen: '<path d="M4 20l1-5L16 4l4 4L9 19zM14 6l4 4"/>',
    eraser: '<path d="M8 20h12M5 15l9-9 5 5-7 7H8z"/>',
    cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'
  };
  function svg(k, cls) { return '<svg class="cbi ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (SVG[k] || SVG.flag) + '</svg>'; }
  function unitLook(r) {
    var k = r.kind || '';
    if (/Engine/.test(k)) return ['engine', 'u-eng']; if (/Ladder/.test(k)) return ['ladder', 'u-lad']; if (/Tanker/.test(k)) return ['tanker', 'u-tank'];
    if (/Ambulance/.test(k)) return ['medic', 'u-med']; if (/Rescue/.test(k)) return ['rescue', 'u-res']; if (/Brush/.test(k)) return ['brushk', 'u-brush'];
    if (/Overhead/.test(k)) return ['chief', 'u-chief']; if (/Law/.test(k)) return ['police', 'u-pd']; if (/^HC/i.test(r.name || '')) return ['heli', 'u-med'];
    return ['flag', 'u-oth'];
  }
  function asgLook(a) {
    var n = (a.division || a.group || a.branch || a.staging || '');
    var M = [[/attack|exposure|fire protection/i, 'flame', 'a-fire'], [/search/i, 'search', 'a-search'], [/vent|roof/i, 'vent', 'a-vent'], [/water/i, 'water', 'a-water'], [/RIT/i, 'rit', 'a-rit'], [/rehab/i, 'rehab', 'a-rehab'],
      [/triage/i, 'triage', 'a-ems'], [/treat|patient|medical|EMS|transport/i, 'medic', 'a-ems'], [/staging/i, 'staging', 'a-stg'], [/traffic/i, 'traffic', 'a-traffic'], [/extric|salvage|overhaul|utilit/i, 'tools', 'a-tools'], [/investig/i, 'bell', 'a-fire'], [/landing|LZ/i, 'heli', 'a-ems']];
    var m = M.find(function (x) { return x[0].test(n); }); return m ? [m[1], m[2]] : (a.division ? ['flag', 'a-div'] : ['flag', 'a-oth']);
  }
  function tplOf(i) { return TEMPLATES[kv('tpl', 'other')] || TEMPLATES.other; }

  // ---------- data helpers (all merge-safe items in the Command Post record) ----------
  function inc() { return CB.inc; }
  function kv(k, d) { var x = CP.byId(inc().cbKV || [], k); return x ? x.v : d; }
  function setKV(k, v) { var i = inc(); i.cbKV = i.cbKV || []; var x = CP.byId(i.cbKV, k); if (x) { x.v = v; x.u = CP.now(); } else i.cbKV.push({ id: k, v: v, u: CP.now() }); CP.touch(i, 'cbKV'); }
  function marks() { return AL(inc().cbMarks || []); }
  function log(text, cat) { var i = inc(), op = CP.curOP(i); CP.addItem(i, 'log', { ts: CP.now(), author: CP.me.name || '', pos: 'Command Board', cat: cat || 'Event', text: text, op: op ? op.n : 1 }); }
  function units() { return AL(inc().resources).filter(function (r) { return ['Released', 'Demobilized'].indexOf(r.status) < 0; }); }
  function asgs() { return AL(inc().assignments); }
  function aName(a) { return a.division || a.group || a.branch || a.staging || 'Assignment'; }
  function unitsIn(id) { return units().filter(function (r) { return r.assign === id; }); }
  function since(iso) { if (!iso) return ''; var s = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000)); var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + CP.pad(m) : m) + ':' + CP.pad(x); }
  function kindOf(name) { var n = String(name || '').toUpperCase().replace(/[^A-Z]/g, ''); var k = KINDS.find(function (x) { return n === x[0] || (x[0].length === 1 && n[0] === x[0] && n.length <= 2); }); return k ? k[2] : 'Other'; }

  var saveT = null;
  function commit(text, cat, quiet) {
    var i = inc(); if (text) log(text, cat);
    i.updatedBy = CP.me.name || ''; i.updated = CP.now(); CP.store.put(i); CP.store.setPref('cbCur', { key: i.id, t: Date.now() });
    if (A.status === 'on') { clearTimeout(saveT); saveT = setTimeout(push, 900); } else if (A.signedIn() && CP.sync) CP.sync.markIncident(i.id);
    if (CP.native) { clearTimeout(CB.natT); CB.natT = setTimeout(function () { nativeSave(inc()); }, 2500); }
    if (!quiet) render();
  }
  async function push() {
    if (!inc() || A.status !== 'on') return; CB.saving = true; paintSync();
    try { var before = inc().updated, merged = await A.save(CP.clone(inc())), clean = inc().updated === before; CB.inc = clean ? merged : CP.merge(inc(), merged); CB.inc._synced = CP.now(); CP.store.put(CB.inc); CB.pushedU = clean ? CB.inc.updated : null; CB.savedT = Date.now(); }
    catch (e) { if (e.offline && CP.sync) CP.sync.markIncident(inc().id); else U.toast('Save to ArcGIS failed: ' + E(e.message) + '. Saved on this device; it will retry.', 'err'); }
    CB.saving = false; paintSync();
  }
  function paintSync() { var el = document.getElementById('cbSync'); if (el) el.innerHTML = I('cloud') + (inc() ? saveState() : A.status === 'on' ? 'Shared live' : A.signedIn() ? 'Offline · saved here' : 'Not signed in') + (!cadPref() ? ' · CAD off' : cadOn() && CB.cadHealth && CB.cadHealth.stale ? ' · <b class="cbstale">CAD not updating</b>' : ''); }

  // ---------- CAD: on or off, and is the feed alive ----------
  // CAD is optional. Off (or not signed in, or no connection) = every unit, time and address is entered on the board by hand.
  var CAD_STALE = 20; // minutes with no change on the CAD units layer before the board warns that the feed has stopped
  function cadPref() { return CP.store.prefs().cbCad !== 'off'; }
  function cadOn() { return cadPref() && A.signedIn() && A.status === 'on'; }
  async function cadCheck() {
    if (!cadOn()) return;
    if (CB.cadHealth && Date.now() - CB.cadHealth.chk < 60000) return;
    var last = 0, err = '';
    await Promise.all([A.L.cad, A.L.cadUnits].map(function (u) { return A.req(u).then(function (j) { var e = (j && j.editingInfo) || {}; last = Math.max(last, e.dataLastEditDate || e.lastEditDate || 0); }).catch(function (e) { err = e.message; }); }));
    CB.cadHealth = { t: last, stale: !last || Date.now() - last > CAD_STALE * 60000, err: err, chk: Date.now() };
  }
  function ago(t) { var m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min ago' : CP.fmtDT(new Date(t).toISOString()); }
  function cadStatus() {
    var h = CB.cadHealth;
    if (!cadPref()) return '<div class="cbcadst off">' + I('radio') + '<span><b>CAD is off on this tablet.</b> Add units and times by hand. Everything else works the same.</span><button class="btn sm" data-cb="cadtoggle">Turn CAD on</button></div>';
    if (!A.signedIn()) return '<div class="cbcadst off">' + I('radio') + '<span><b>Manual mode.</b> Sign in to see CAD calls and units.</span></div>';
    if (A.status !== 'on') return '<div class="cbcadst off">' + I('radio') + '<span><b>No connection.</b> Running without CAD until the connection returns.</span></div>';
    if (h && h.stale) return '<div class="cbcadst bad">' + I('warn') + '<span><b>CAD feed is not updating</b>' + (h.t ? ' (last change ' + E(ago(h.t)) + ')' : '') + '. Calls and units below may be old. Add units by hand.</span><button class="btn sm" data-cb="cadtoggle">Turn CAD off</button></div>';
    return '<div class="cbcadst ok">' + I('radio') + '<span><b>CAD live</b>' + (h && h.t ? ' · updated ' + E(ago(h.t)) : '') + '</span><button class="btn sm ghost" data-cb="cadtoggle">Turn CAD off</button></div>';
  }

  // ---------- start screen ----------
  function viewerStart() {
    var l = CB.list || [];
    return '<div class="cbstart"><div class="cbstrip"><span class="lead">Signed in as ' + E(CP.gate.name) + ' · ' + E(CP.gate.level) + '. Running incidents open view-only.</span>' + (CP.gate.canUsers() ? '<button class="btn sm" data-cb="users" style="margin-left:8px">' + I('users') + 'Users</button>' : '') + '</div><div class="cbcols"><section class="card"><h3>' + I('list') + 'Running incidents</h3>' +
      (!Array.isArray(CB.list) ? '<div class="empty">Loading…</div>' : !l.length ? '<div class="empty">No running incidents.</div>' : l.map(function (x) { return '<button class="cbcad" data-cb="open" data-a="' + E(x.incident_key) + '"><b>' + E(x.incident_name) + '</b><span>' + E(x.incident_number || '') + ' · ' + E(x.incident_type || '') + '</span><i>' + (x.exercise === 'Yes' ? 'PRACTICE · ' : '') + 'started ' + E(x.start_time ? CP.fmtTime(new Date(x.start_time).toISOString()) : '') + '</i></button>'; }).join('')) +
      '</section></div></div>';
  }
  function startScreen() {
    if (app() && !CP.gate.can('Command')) return viewerStart();
    var l = CB.list, cad = CB.cad;
    var nCad = Array.isArray(cad) ? cad.length : '–', nInc = Array.isArray(l) ? l.length : '–';
    var h = '<div class="cbstart"><div class="cbstrip"><span class="lead">Start a board, pick up a CAD call, or rejoin a running incident.</span>' + (app() && CP.gate.canUsers() ? '<button class="btn sm" data-cb="users" style="margin-left:8px">' + I('users') + 'Users</button>' : '') +
      '<div class="hs"><button data-cb="htab" data-a="map"><b>' + nCad + '</b><span>Active fire &amp; EMS calls</span></button><div><b>' + nInc + '</b><span>Running incidents</span></div>' + (CB.wx && CB.wx.ok ? '<div class="w"><b>' + (CB.wx.f != null ? Math.round(CB.wx.f) + '°' : '–') + '</b><span>' + E(CB.wx.dir != null ? compass(CB.wx.dir) + ' ' + Math.round(CB.wx.mph || 0) + ' mph' : 'Wind calm') + '</span></div>' : '') + '</div></div>';
    h += '<div class="cbcols"><section class="card"><h3>' + I('plus') + 'New board</h3><div class="cbtypes">' + Object.keys(TEMPLATES).map(function (k) { return '<button class="cbtype t-' + k + (CB.tpl === k ? ' on' : '') + '" data-cb="tpl" data-a="' + k + '">' + svg(TEMPLATES[k].icon || 'flag') + E(TEMPLATES[k].n) + '</button>'; }).join('') + '</div>' +
      '<label class="f"><span>Call type (county response plan)</span><select class="in big" id="cbCall" data-cbchg="call"><option value="">Pick a call type, or tap a type above</option>' +
      [['Fire', /^(F - |TARGET)/], ['Vehicle crashes', /^MVC/], ['Rescue (SOTT)', /^SOTT/], ['Other', /^BOMB/]].map(function (g) { return '<optgroup label="' + g[0] + '">' + CALLS.filter(function (c) { return g[1].test(c[0]); }).map(function (c) { return '<option' + (CB.call && CB.call[0] === c[0] ? ' selected' : '') + '>' + E(c[0]) + '</option>'; }).join('') + '</optgroup>'; }).join('') + '</select></label>' +
      (CB.call ? '<div class="cbresp start">' + I('truck') + ' <b>Recommended response:</b> ' + E(CB.call[1] || 'none') + (CB.call[3] ? ' <span class="dim">(' + E(CB.call[3]) + ')</span>' : '') + '</div>' : '') +
      '<label class="f"><span>Address / location</span><input class="in big" id="cbAddr" autocomplete="off" autocorrect="off" placeholder="e.g. 123 Main St, Daleville" value="' + E(CB.addr || '') + '"><div class="cbsug" id="cbAddrSug">' + (CB.addrLL ? '<div class="cbsugok">' + I('check') + 'Located: ' + E(CB.addrLL[0].toFixed(5) + ', ' + CB.addrLL[1].toFixed(5)) + '</div>' : '') + '</div></label>' +
      '<label class="f"><span>CAD incident number <i class="dim">(optional · matches the ImageTrend report)</i></span><input class="in" id="cbCadNo" inputmode="numeric" placeholder="From dispatch, if you have it" value="' + E(CB.cadPick ? CB.cadPick.callid : CB.cadNo || '') + '"></label>' +
      '<div class="grid g2"><label class="f"><span>Incident Commander</span><input class="in" id="cbIC" value="' + E(CP.me.name || '') + '" placeholder="Your name / unit"></label><label class="f"><span>Command name</span><input class="in" id="cbCmd" placeholder="' + E(streetCmd(CB.addr) || 'Main St Command') + '"></label></div>' +
      '<label class="chk" style="margin:6px 0 12px"><input type="checkbox" id="cbEx"> Practice / training</label>' +
      '<button class="btn big pri" style="width:100%" data-cb="start">' + I('play') + 'Start command board</button></section>';
    h += '<section class="card"><h3>' + I('radio') + 'From an active CAD call</h3>' + cadStatus() + (cadOn() ? '<p class="dim" style="margin-top:0">Tap a call to fill the address and bring its units onto the board.</p>' : '') +
      (!cadOn() ? '' : cad === undefined ? '<div class="empty">Loading CAD…</div>' : !cad || !cad.length ? '<div class="dim">No active CAD calls' + (A.signedIn() ? '' : ' (sign in to see CAD)') + '.</div>' : cad.slice(0, 20).map(function (c) { return '<button class="cbcad' + (CB.cadPick && CB.cadPick.callid === c.callid ? ' on' : '') + '" data-cb="cad" data-a="' + E(c.callid) + '"><b>' + E(c.type || c.cat || 'Call') + '</b><span>' + E(c.addr || '') + '</span><i>' + E((c.units || []).map(function (u) { return u.id; }).join(' ') || 'no units yet') + '</i></button>'; }).join('')) + '</section>';
    h += '<section class="card"><h3>' + I('list') + 'Open a running incident</h3>' + (l === undefined ? '<div class="empty">Loading incidents…</div>' : !l || !l.length ? '<div class="dim">No open incidents' + (A.signedIn() ? '' : ' (sign in to see shared incidents)') + '.</div>' : l.map(function (x) { return '<button class="cbcad" data-cb="open" data-a="' + E(x.incident_key) + '"><b>' + E(x.incident_name) + '</b><span>' + E(x.incident_number || '') + ' · ' + E(x.incident_type || '') + '</span><i>' + (x.local ? 'ON THIS TABLET · ' : '') + (x.exercise === 'Yes' ? 'PRACTICE · ' : '') + 'started ' + E(CP.fmtDT(new Date(x.start_time).toISOString())) + '</i></button>'; }).join('')) + ((CB.closedList || []).length ? '<div class="cbsub" style="margin-top:14px">Closed in the last 3 days</div>' + CB.closedList.map(function (x) { return '<button class="cbcad closed" data-cb="open" data-a="' + E(x.incident_key) + '"><b>' + E(x.incident_name) + '</b><span>Closed ' + E(CP.fmtDT(new Date(x.closed_time).toISOString())) + '</span><i>open for the report</i></button>'; }).join('') : '') + '<div class="cbfilebtns">' + (CB.recN ? '<button class="btn pri" data-cb="recover">' + I('refresh') + 'Recover autosaved board' + (CB.recN > 1 ? 's (' + CB.recN + ')' : '') + '</button>' : '') + '<button class="btn" data-cb="restore">' + I('up') + 'Open a board from a file</button>' + (standalone() || app() ? '' : '<button class="btn ghost" data-cb="install">' + I('plus') + 'Install on this iPad</button>') + '</div></section></div></div>';
    return h;
  }
  // boards kept on this tablet (started offline, without signing in, or not yet shared)
  function localBoards(skip) {
    return CP.store.list().filter(function (x) { return x && x.status !== 'Closed' && (x.cbKV || x.cbMarks) && !(skip || {})[x.id]; })
      .map(function (x) { return { incident_key: x.id, incident_name: x.name, incident_number: x.number, incident_type: x.type, start_time: Date.parse(x.start), exercise: x.exercise ? 'Yes' : 'No', local: true }; });
  }
  async function loadLists() {
    try { CP.store.prune(null, 14); } catch (e) {}
    recoverable().then(function (l) { if (l.length !== (CB.recN || 0)) { CB.recN = l.length; if (!inc()) render(); } });
    if (!A.signedIn()) { CB.list = localBoards(); CB.cad = []; return; }
    try { var r = await A.listRemote(), seen = {}; r.forEach(function (x) { seen[x.incident_key] = 1; }); CB.closedList = r.filter(function (x) { return x.status === 'Closed' && x.closed_time && Date.now() - x.closed_time < 3 * 864e5; }).slice(0, 8); CB.list = r.filter(function (x) { return x.status !== 'Closed'; }).concat(localBoards(seen)).sort(function (a, b) { return (b.start_time || 0) - (a.start_time || 0); }).slice(0, 25); } catch (e) { CB.list = localBoards(); }
    if (!cadOn()) { CB.cad = []; return; }
    await cadCheck();
    try {
      var f = await A.query(A.L.cad, A.CAD_FIRE_EMS, { geom: true, order: 'calldate DESC', n: 60, fields: 'callid,callcat,calltype,fulladdr,city,calldate,agency' });
      var u = await A.query(A.L.cadUnits, "CFSNumber IS NOT NULL AND CFSNumber<>'' AND CFSNumber<>'0'", { fields: 'UnitID,StatusName,UnitTypeDesc,DeptName,CFSNumber', n: 1000 }).catch(function () { return []; });
      var by = {}; u.forEach(function (x) { var a = x.attributes; (by[a.CFSNumber] = by[a.CFSNumber] || []).push({ id: a.UnitID, st: a.StatusName, type: a.UnitTypeDesc, dept: a.DeptName }); });
      CB.cad = f.map(function (x) { var a = x.attributes; return { callid: String(a.callid), type: a.calltype, cat: a.callcat, addr: [a.fulladdr, a.city].filter(Boolean).join(', '), ll: x.geometry ? toLL(x.geometry) : null, units: by[String(a.callid)] || [] }; })
        .sort(function (a, b) { return (/fire|alarm|smoke/i.test(b.type + ' ' + b.cat) ? 1 : 0) - (/fire|alarm|smoke/i.test(a.type + ' ' + a.cat) ? 1 : 0); });
    } catch (e) { CB.cad = []; }
  }
  function toLL(g) { if (g.x == null) return null; if (Math.abs(g.x) > 180) { var R = 6378137; return [Math.atan(Math.exp(g.y / R)) * 360 / Math.PI - 90, g.x / R * 180 / Math.PI]; } return [g.y, g.x]; }

  async function startBoard() {
    var tk = CB.tpl || 'structure', T = TEMPLATES[tk], addr = (document.getElementById('cbAddr').value || '').trim(), ic = (document.getElementById('cbIC').value || '').trim(), ex = document.getElementById('cbEx').checked;
    if (!addr) { U.toast('Enter the address or location', 'err'); return; }
    if (ic) { CP.me = Object.assign({}, CP.me, { name: CP.me.name || ic }); CP.store.setPref('me', CP.me); }
    var ll = (CB.cadPick && CB.cadPick.ll) || (CB.addrLL && CB.addr === addr ? CB.addrLL : null);
    if (!ll && navigator.onLine) { try { var gg = await geocode(addr); if (gg) ll = gg.ll; } catch (e) {} }
    CB.addrLL = null;
    var ctName = CB.call ? CB.call[0].replace(/^F - /, '').toLowerCase().replace(/(^|[\s\/(-])([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); }).replace(/Mvc/, 'MVC').replace(/Sott/, 'SOTT').replace(/Vsp/, 'VSP').replace(/Mci/, 'MCI').replace(/Pi\)/, 'PI)') : T.n;
    var i = CP.newIncident({ name: (ex ? 'PRACTICE: ' : '') + ctName + ' · ' + addr, type: T.type, start: CP.now(), locdesc: addr, lat: ll ? +ll[0].toFixed(6) : null, lng: ll ? +ll[1].toFixed(6) : null, icName: ic, complexity: 5, opHours: 12, author: ic });
    if (ex) i.exercise = true;
    i.arc.auto = { incident: false, facilities: false }; // a fire alarm is not posted to the public incident map unless the IC turns it on in Command Post
    var SS = setFor(tk); i.cbKV = [{ id: 'tpl', v: tk, u: CP.now() }, { id: 'mode', v: SS === SETS.fire ? (tk === 'alarm' ? 'Investigating' : '') : SS[0][0], u: CP.now() }, { id: 'cond', v: SS === SETS.fire ? (tk === 'alarm' ? 'Nothing showing' : 'Smoke showing') : '', u: CP.now() }, { id: 'parEvery', v: 20, u: CP.now() }, { id: 'parT', v: CP.now(), u: CP.now() }];
    i.cbKV.push({ id: 'cmdName', v: ((document.getElementById('cbCmd') || {}).value || '').trim() || streetCmd(addr), u: CP.now() });
    if (tk === 'brush') { var ssn = ll ? sunset(ll[0], ll[1], new Date()) : null; i.cbKV.forEach(function (x) { if (x.id === 'parEvery') x.v = ssn && Date.now() > ssn.getTime() ? 60 : 120; }); }
    if (CB.call) i.cbKV.push({ id: 'call', v: { type: CB.call[0], resp: CB.call[1], note: CB.call[3] || '' }, u: CP.now() });
    var cadNo = ((document.getElementById('cbCadNo') || {}).value || '').trim() || (CB.cadPick ? CB.cadPick.callid : ''); if (cadNo) i.cbKV.push({ id: 'cadNo', v: cadNo, u: CP.now() }); CB.cadNo = '';
    if (tk === 'mci') i.cbKV.push({ id: 'mci', v: { t: CP.now(), est: 0 }, u: CP.now() });
    i.cbMarks = T.marks.map(function (m, n) { return { id: 'm' + n, label: m, t: '', by: '', u: CP.now() }; });
    T.assign.forEach(function (a) { var o = { branch: '', division: '', group: '', staging: '', work: '', special: '', needs: [], reportTo: '' }; o[a[0]] = a[1]; CP.addItem(i, 'assignments', o); });
    CB.inc = i; CB.tab = 'board';
    if (CB.cadPick) { CP.addItem(i, 'calls', { callid: CB.cadPick.callid, type: CB.cadPick.type, addr: CB.cadPick.addr, linked: CP.now() }); (CB.cadPick.units || []).forEach(function (u) { addUnit(u.id, kindOf(u.id), u.dept || '', /arriv|on ?scene/i.test(u.st || '') ? 'Checked In' : 'En Route', true); }); }
    log('Command Board started: ' + (CB.call ? CB.call[0] + ' (response: ' + (CB.call[1] || 'none') + ')' : T.n) + ' at ' + addr + (ic ? '. ' + ic + ' has command.' : '') + (CB.cadPick ? ' CAD ' + CB.cadPick.callid + '.' : ''), 'Event');
    CB.call = null; CP.store.setPref('curInc', { key: i.id, t: Date.now() }); history.replaceState(null, '', location.pathname + '?incident=' + encodeURIComponent(i.id));
    commit(null);
    if (A.status === 'on') push();
  }
  async function openBoard(key) {
    var i = CP.store.get(key);
    if (A.status === 'on') { try { var r = await A.loadRemote(key); if (r) i = i ? CP.merge(i, r) : r; } catch (e) { console.warn(e); } }
    if (!i) { U.toast('Could not open that incident here yet. Connect once to load it.', 'err'); return; }
    if (!i.cbMarks) { var T = TEMPLATES[/fire|wildfire/i.test(i.type) ? 'structure' : 'other']; i.cbMarks = T.marks.map(function (m, n) { return { id: 'm' + n, label: m, t: '', by: '', u: CP.now() }; }); i.cbKV = i.cbKV || [{ id: 'parEvery', v: 20, u: CP.now() }, { id: 'mode', v: 'Offensive', u: CP.now() }]; }
    CB.inc = i; CP.store.put(i); CP.store.setPref('curInc', { key: key, t: Date.now() });
    history.replaceState(null, '', location.pathname + '?incident=' + encodeURIComponent(key) + (phone() ? '&view=1' : '')); CB.ptab = 'list'; render(); window.scrollTo(0, 0);
  }

  // ---------- units ----------
  function addUnit(name, kind, agency, status, quiet) {
    name = String(name || '').trim().toUpperCase(); if (!name) return null;
    var ex = units().find(function (r) { return (r.name || '').toUpperCase() === name; }); if (ex) return ex;
    var r = CP.addItem(inc(), 'resources', { name: name, kind: kind || kindOf(name), type: '', agency: agency || '', leader: '', persons: crewDefault(kind || kindOf(name)), contact: '', orderNo: '', checkinLoc: 'Scene', status: status || 'Checked In', assign: '', checkin: CP.now(), enr: status === 'En Route' ? CP.now() : '', arrived: status && status !== 'Checked In' ? '' : CP.now() });
    if (!quiet) log(name + (status === 'En Route' ? ' responding' : ' on scene'), 'Resource');
    return r;
  }
  function moveUnit(r, aid) {
    var a = aid ? CP.byId(inc().assignments, aid) : null;
    var was = r.assign ? CP.byId(inc().assignments, r.assign) : null;
    if (isWork(a)) { if (!r.workT || !isWork(was)) r.workT = CP.now(); } else r.workT = '';
    if (a && aid !== r.assign) { r.asgT = CP.now(); r.ack = ''; }
    r.assign = aid || ''; r.status = !a ? 'Checked In' : a.staging ? 'Staged' : 'Assigned'; r.u = CP.now(); if (r.status !== 'En Route' && !r.arrived) r.arrived = CP.now(); CP.touch(inc(), 'resources');
    commit(r.name + (a ? ' assigned to ' + aName(a) : ' available (unassigned)'), 'Resource');
  }

  // quick log picks, by incident type
  var QUICK = {
    fire: ['Watch-out phrase…', 'Roof report…', 'Priority traffic: victim located', 'Fire in concealed space', 'Quick-hit', 'Knockdown', 'Withdraw ordered', 'ABANDON ordered', 'Occupants accounted for', 'Utilities on scene', 'Fire marshal requested', 'Red Cross requested'],
    mva: ['Vehicle stabilized', 'Patient extricated', 'LZ set off the roadway', 'Lane(s) reopened', 'Traffic diverted', 'Move-It: vehicles moved off travel lanes', 'Tow requested', 'VSP on scene'],
    mci: ['Triage complete', 'RHCC notified', 'Hospitals notified', 'Bus requested', 'Last patient transported', 'Additional ambulances requested', 'Helicopter requested', 'Command transferred'],
    rescue: ['Patient located', 'Patient accessed', 'Patient packaged', 'Patient removed', 'Rope system set', 'Helicopter requested', 'Command transferred'],
    hazard: ['Area evacuated', 'Readings taken', 'Utilities on scene', 'Hazmat team requested', 'Source located', 'All clear', 'Command transferred'],
    other: ['Command transferred', 'Additional units requested', 'Utilities on scene', 'Red Cross requested', 'All clear']
  };
  function quickFor() { var t = kv('tpl', 'other'); if (kv('mci') && t !== 'mci') return QUICK.mci; return QUICK[/^(alarm|structure|vehicle|brush)$/.test(t) ? 'fire' : t] || QUICK.other; }
  function saveNote(t) { t = (t || '').trim(); if (!t) return false; commit(t, /command/i.test(t) ? 'Decision' : 'Event'); return true; }

  // ---------- the board ----------
  function phone() { return window.innerWidth < 720 || Math.min(window.innerWidth, window.innerHeight) < 500 || new URLSearchParams(location.search).get('view') === '1' || (A.gate && !CP.gate.can('Command')); }
  function app() { return !!A.gate; }
  function board() {
    var i = inc(), mode = kv('mode', ''), cond = kv('cond', ''), parEvery = +kv('parEvery', 20), parT = kv('parT', i.start), parDue = new Date(parT).getTime() + parEvery * 60000, parLeft = Math.round((parDue - Date.now()) / 1000);
    var may = kv('mayday', null), ic = CP.personName(i, 'IC');
    var h = '<div class="cbx">';
    // top: where, clock, PAR, MAYDAY
    h += '<div class="cbtop' + (may ? ' mayday' : '') + '"><div class="cbaddr">' + svg(tplOf(i).icon || 'flag', 'big t-' + kv('tpl', 'other')) + '<div data-cb="staff" class="cbaddrt"><b>' + (kv('cmdName', '') ? '<em class="cbcmd">' + E(kv('cmdName')) + '</em>' : '') + E(i.location.desc || i.name) + '</b><span>' + E(i.number) + ' · ' + E(TEMPLATES[kv('tpl', 'other')] ? TEMPLATES[kv('tpl', 'other')].n : i.type) + (ic ? ' · IC ' + E(ic) : '') + (i.exercise ? ' · <span class="chip practice">PRACTICE</span>' : '') + (kv('mci') ? ' · <span class="chip red">MCI</span>' : '') + '</span>' + (staffLine() || wxChip() ? '<span class="cbstaff">' + wxChip() + E(staffLine()) + '</span>' : '') + '</div><span class="sync on" id="cbSync"></span></div>' +
      '<div class="cbclock"><span>ELAPSED</span><b id="cbEl">' + since(i.start) + '</b></div>' +
      '<button class="cbpar' + (parLeft <= 0 ? ' due' : parLeft < 120 ? ' soon' : '') + '" data-cb="par"><span>PAR · ' + ppl(onScene()) + ' on scene</span><b id="cbPar">' + (parLeft <= 0 ? 'DUE ' + since(new Date(parDue).toISOString()) : Math.floor(parLeft / 60) + ':' + CP.pad(parLeft % 60)) + '</b><i class="cbparbar"><i id="cbParBar" style="width:' + Math.max(0, Math.min(100, parLeft / (parEvery * 60) * 100)).toFixed(1) + '%"></i></i></button>' +
      '<div class="cbsafe"><button class="cbmay" data-cb="mayday">' + I('warn') + (may ? 'MAYDAY ACTIVE' : 'MAYDAY') + '</button><button class="cbet' + (kv('etraffic', null) ? ' on' : '') + '" data-cb="etraffic">' + (kv('etraffic', null) ? 'Clear emergency traffic' : 'Emergency traffic') + '</button></div></div>' + etBar();
    if (may) h += '<div class="cbmaybar">' + I('warn') + ' MAYDAY ' + E(since(may.t)) + ' · ' + E(may.who || '') + ' · ' + E(may.where || '') + ' · ' + E(may.air || '') + (may.rit ? ' · RIT: ' + E(may.rit) : '') + ' <button class="btn sm" data-cb="mayclear">Clear MAYDAY</button></div>';
    if (CB.tab === 'map') h += mapView(); else if (CB.tab === 'wb') h += wbView(); else {
    var free = units().filter(function (r) { return !r.assign; }), enr = free.filter(function (r) { return r.status === 'En Route'; }), avail = free.filter(function (r) { return r.status !== 'En Route'; });
    var su = CB.sel ? CP.byId(i.resources, CB.sel) : null;
    h += '<div class="cb3">';
    // LEFT: units waiting + add buttons
    h += '<section class="cbcol cbcolU"><div class="cbh">' + I('truck') + 'Waiting <span class="ct">' + free.length + '</span><span class="sp" style="flex:1"></span><span class="dim cbhint">' + units().length + ' on incident</span></div><div class="cbscroll cbuw">' +
      (avail.length ? avail.map(tile).join('') : '') + (enr.length ? '<div class="cbsub">Responding</div>' + enr.map(tile).join('') : '') +
      (free.length ? '' : '<div class="dim cbempty">' + (units().length ? 'All units are on a task.' : 'No units yet. Tap a unit type below to add one.') + '</div>') + '</div>' +
      '<div class="cbh sm">' + I('plus') + 'Add unit</div><div class="cbadd">' + KINDS.map(function (k) { return '<button data-cb="addk" data-a="' + k[0] + '" title="' + E(k[2]) + '">' + E(k[0]) + '</button>'; }).join('') + '<button data-cb="pov" title="Member arriving in a personal vehicle">POV</button></div>' +
      '<button class="btn cbcad" data-cb="cadunits">' + I('radio') + 'From CAD</button></section>';
    // CENTER: divisions and groups, all visible
    h += '<section class="cbcol cbcolA">' + mayPanel() + (CP.preplan ? CP.preplan.banner() : '') + promptBar() + longBar() + (su ? '<div class="cbpick"><div><b>' + E(su.name) + '</b> selected · tap a division or group to assign</div><div class="cbpickb">' +
        (su.assign || su.status === 'En Route' ? '<button class="btn" data-cb="qa" data-a="">' + I('check') + 'Available</button>' : '') +
        (workMin(su) ? '<button class="btn" data-cb="torehab" data-a="' + su.id + '">' + svg('rehab') + 'Rehab</button>' : '') + '<button class="btn" data-cb="crew" data-a="' + su.id + '">' + I('users') + (+su.persons ? su.persons + ' riding' : 'Crew') + '</button><button class="btn" data-cb="unote" data-a="' + su.id + '">' + I('log') + (su.note ? 'Edit note' : 'Note') + '</button><button class="btn" data-cb="umenu" data-a="' + su.id + '">' + I('menu') + 'Options</button><button class="btn ghost" data-cb="desel">Cancel</button></div></div>'
        : '<div class="cbh">' + svg('div') + 'Divisions & groups <span class="ct">' + asgs().filter(function (a) { return unitsIn(a.id).length; }).length + ' staffed</span><span class="sp" style="flex:1"></span><span class="dim cbhint">Tap a unit, then tap where it goes</span></div>') +
      '<div class="cbscroll"><div class="cbgrid">' + asgs().map(function (a) {
        var us = unitsIn(a.id), sup = a.reportTo || '', par = kv('par_' + a.id, null), can = a.cbCan || '', al = asgLook(a);
        return '<div id="asg_' + a.id + '" class="cbasg ' + al[1] + (a.staging ? ' stg' : a.division ? ' div' : '') + (su ? ' target' + (su.assign === a.id ? ' cur' : '') : '') + (us.length ? '' : ' empty') + '" data-cb="drop" data-a="' + a.id + '"><div class="cbah">' + svg(al[0], 'ah') + '<b>' + E(aName(a)) + '</b><span class="ct">' + us.length + '</span>' + (sup ? '<span class="sup">' + E(sup) + '</span>' : '') + '<button class="ibtn" data-cb="amenu" data-a="' + a.id + '" title="Assignment options">' + I('menu') + '</button></div>' +
          '<div class="cbau">' + (us.length ? us.map(tile).join('') : '<div class="dim">' + (su ? 'Tap to assign ' + E(su.name) + ' here' : 'No units') + '</div>') + '</div>' +
          (can || a.work ? '<div class="cbcan">' + E(can || a.work).slice(0, 120) + '</div>' : '') + (par ? '<div class="cbpok">' + I('check') + 'PAR ' + Math.round((Date.now() - new Date(par).getTime()) / 60000) + ' min ago</div>' : '') + '</div>';
      }).join('') + '<button class="cbasg cbnew" data-cb="newasg">' + I('plus') + 'Add division / group</button></div></div></section>';
    // RIGHT: status, benchmarks, notes
    var SET = setFor(kv('tpl', 'other')) === SETS.fire && kv('mci') ? SETS.mci : setFor(kv('tpl', 'other'));
    h += '<section class="cbcol cbcolS"><div class="cbscroll">' +
      '<div class="cbh sm">' + (setFor(kv('tpl', 'other')) === SETS.fire ? 'Operational mode' : setFor(kv('tpl', 'other')) === SETS.wild ? 'Tactics' : 'Phase') + '</div><div class="cbbtns">' + SET[0].map(function (m) { return '<button class="' + (m === mode ? 'on' : '') + (/Exterior|Defensive/.test(m) ? ' def' : '') + '" data-cb="mode" data-a="' + E(m) + '">' + E(m) + '</button>'; }).join('') + '</div>' +
      '<div class="cbh sm">Conditions</div><div class="cbbtns">' + SET[1].map(function (c) { return '<button class="' + (c === cond ? 'on' : '') + '" data-cb="cond" data-a="' + E(c) + '">' + E(c) + '</button>'; }).join('') + '</div>' +
      tlevelPanel() + reqPanel() + respPanel() + mciPanel() +
      '<div class="cbh sm">' + I('check') + 'Benchmarks <span class="ct">' + marks().filter(function (m) { return m.t; }).length + '/' + marks().length + '</span></div><div class="cbmarks">' + marks().map(function (m) { return '<button class="cbmark' + (m.t ? ' done' : '') + '" data-cb="mark" data-a="' + m.id + '" title="' + (m.t ? 'Done ' + E(CP.fmtTime(m.t)) : 'Tap when done') + '">' + I(m.t ? 'check' : 'clock') + '<span>' + E(m.label) + '</span>' + (m.t ? '<i>' + E(CP.fmtTime(m.t)) + '</i>' : '') + '</button>'; }).join('') +
      '<button class="cbmark add" data-cb="addmark">' + I('plus') + '<span>Add</span></button></div>' +
      photoStrip() + '<div class="cbh sm">' + I('log') + 'Quick log</div><div class="cbqk">' + quickFor().map(function (q) { return '<button data-cb="quick" data-a="' + E(q) + '">' + E(q) + '</button>'; }).join('') + '</div>' +
      '<div class="cbnote"><input id="cbQuick" class="in" placeholder="Type a note…"><button class="btn pri" data-cb="notesave">Save</button></div>' +
      '<div class="cblog">' + AL(i.log).slice(-12).reverse().map(function (l) { return '<div><span class="mono">' + E(CP.fmtTime(l.ts)) + '</span> ' + E(l.text) + '</div>'; }).join('') + '</div></div></section>';
    h += '</div>';
    }
    // BOTTOM: big action buttons
    h += '<div class="cbact">' + (kv('mci') ? '' : '<button class="red" data-cb="mci">' + svg('mci') + '<span>Declare MCI</span></button>') +
      '<button data-cb="can">' + I('msg') + '<span>CAN report</span></button><button data-cb="note">' + I('log') + '<span>Log entry</span></button><button data-cb="xfer">' + I('users') + '<span>Transfer IC</span></button><button data-cb="req">' + I('truck') + '<span>Request</span></button><button data-cb="report">' + I('print') + '<span>Report</span></button><button data-cb="peac">' + svg('hazmat') + '<span>PEAC-WMD</span></button><button data-cb="more">' + I('menu') + '<span>More</span></button>' +
      (app() ? '' : '<a class="pri" href="index.html?incident=' + encodeURIComponent(i.id) + '" target="_blank" rel="noopener" data-cb="tocp">' + I('link') + '<span>Command Post</span></a>') + '</div>';
    return h + '</div>';
  }
  function respPanel() {
    var c = kv('call', null); if (!c || !c.resp) return '';
    var used = {}, all = units();
    var chips = slots(c.resp).map(function (sl, ix) {
      var have = 0, tot = sl.n;
      if (sl.test) { all.forEach(function (r) { if (!used[r.id] && have < tot && sl.test(r)) { used[r.id] = 1; have++; } }); }
      else have = kv('slot_' + ix, 0) ? tot : 0;
      var cls = have >= tot ? 'ok' : have ? 'part' : 'none';
      return '<button class="cbslot ' + cls + '"' + (sl.test ? '' : ' data-cb="slot" data-a="' + ix + '"') + ' title="' + (sl.test ? 'Fills as matching units are added' : 'Tap when they arrive') + '"><b>' + E(sl.label) + '</b><span>' + have + '/' + tot + '</span></button>';
    }).join('');
    return '<div class="cbresp"><div class="cbsub" style="margin-top:0">' + E(c.type) + ' · response</div><div class="cbslots">' + chips + '</div>' + (c.note ? '<div class="dim" style="font-size:11.5px;margin-top:4px">' + E(c.note) + '</div>' : '') + '</div>';
  }
  function tile(r) {
    var on = CB.sel === r.id, st = r.status === 'En Route' ? 'enr' : r.status === 'Out of Service' ? 'oos' : r.assign ? 'asg' : 'av';
    var lk = unitLook(r), wm = workMin(r), av = r.status === 'En Route' ? avlFor(r) : null, kind = E((r.kind || '').replace(/ \(.*\)/, '').replace('Overhead', 'Chief'));
    var sub = r.status === 'En Route' ? (av && av.mi != null ? av.mi.toFixed(1) + ' mi out' : 'responding') : wm ? 'working ' + wm + 'm' : kind;
    var wc = wm >= wkMax() ? ' wkover' : wm >= wkWarn() ? ' wkwarn' : '';
    return '<button class="cbunit ' + st + ' ' + lk[1] + (on ? ' sel' : '') + wc + '" draggable="true" data-cb="unit" data-a="' + r.id + '">' + svg(lk[0]) + '<b>' + E(r.name) + (+r.persons ? '<em class="cbpp">' + r.persons + '</em>' : '') + (r.ack && r.asgT && r.ack >= r.asgT ? '<em class="cback" title="Acknowledged">✓</em>' : '') + (CB.tab === 'map' && r.lat != null && r.lat !== '' ? '<em class="cbpin" title="On the map">●</em>' : '') + '</b><span>' + sub + '</span>' + (r.note ? '<em class="cbun">' + E(r.note) + '</em>' : '') + '</button>';
  }

  // ---------- phone view (read-only, live) ----------
  // phone: Board (list) · Map · Whiteboard, all view-only; the iPad runs the incident
  function homeBtn() { return app() && CP.gate.incident ? '' : '<button class="cbphome" data-cb="home" aria-label="All incidents" title="All incidents">' + I('home') + '</button>'; }
  function phoneTabs() { return '<div class="cbphtabs' + (homeBtn() ? ' hh' : '') + '">' + homeBtn() + [['list', 'truck', 'Board'], ['map', 'map', 'Map'], ['wb', 'pen', 'Whiteboard']].map(function (t) { return '<button class="' + ((CB.ptab || 'list') === t[0] ? 'on' : '') + '" data-cb="ptab" data-a="' + t[0] + '">' + (t[1] === 'pen' ? svg('pen') : I(t[1])) + '<span>' + t[2] + '</span></button>'; }).join('') + '</div>'; }
  function phoneMapView() {
    var used = {}; syms().forEach(function (o) { used[o.k] = 1; });
    var leg = Object.keys(used).map(function (k) { var d = symDef(k); return '<span class="cbleg">' + symI(d) + E(d.n) + '</span>'; }).join('');
    return '<div class="cbph">' + phoneTabs() + '<div class="cbphmap"><div class="cbmaphost" id="cbMapHost"></div></div>' + (leg ? '<div class="cblegs">' + leg + '</div>' : '') + (CB.wx && CB.wx.ok ? '<div class="cbwxrow">' + wxChip() + '</div>' : '') + '<p class="dim" style="font-size:12px">View only. Updates every few seconds.</p></div>';
  }
  function phoneWbView() { return '<div class="cbph">' + phoneTabs() + '<div class="cbwb cbwbro"><div class="cbwbbar" id="cbWbBar">' + wbBarHtml() + '</div><div class="cbwbhost" id="cbWbHost"></div></div><p class="dim" style="font-size:12px">View only. Drawing is done on the command tablet.</p></div>'; }
  function phoneView() {
    if (app() && CP.gate.can('Command')) return phoneCmd();
    CB.ro = true;
    if (CB.ptab === 'map') return phoneMapView();
    if (CB.ptab === 'wb') return phoneWbView();
    var i = inc(), may = kv('mayday', null), parEvery = +kv('parEvery', 20), parDue = new Date(kv('parT', i.start)).getTime() + parEvery * 60000, left = Math.round((parDue - Date.now()) / 1000);
    var h = '<div class="cbph">' + phoneTabs() + myUnitCard() + '<div class="cbaddr cbphaddr"><b>' + E(i.location.desc || i.name) + '</b><span>' + [kv('cmdName', ''), kv('mode', ''), kv('cond', ''), i.exercise ? 'PRACTICE' : ''].filter(Boolean).map(E).join(' · ') + '</span></div>' +
      '<div class="cbphrow"><div><span>Elapsed</span><b id="cbEl">' + since(i.start) + '</b></div><div class="' + (left <= 0 ? 'bad-t' : '') + '"><span>PAR</span><b id="cbPar">' + (left <= 0 ? 'DUE' : Math.floor(left / 60) + ':' + CP.pad(left % 60)) + '</b></div><div><span>Units</span><b>' + units().length + '</b></div></div>' +
      (may ? '<div class="cbmaybar">' + I('warn') + ' ' + ['MAYDAY', may.who, may.where].filter(Boolean).map(E).join(' · ') + '</div>' : '') + mciPanel() +
      asgs().map(function (a) { var us = unitsIn(a.id); return '<div class="cbphasg"><b>' + E(aName(a)) + '</b>' + (a.reportTo ? ' <span class="dim">· ' + E(a.reportTo) + '</span>' : '') + '<div>' + (us.length ? us.map(function (r) { return '<span class="chip">' + E(r.name) + (r.note ? ' · ' + E(r.note) : '') + '</span>'; }).join(' ') : '<span class="dim">—</span>') + '</div></div>'; }).join('') +
      '<div class="cbphasg"><b>Not assigned</b><div>' + units().filter(function (r) { return !r.assign; }).map(function (r) { return '<span class="chip' + (r.status === 'En Route' ? ' blue' : '') + '">' + E(r.name) + (r.status === 'En Route' ? ' (resp.)' : '') + '</span>'; }).join(' ') + '</div></div>' +
      '<div class="cbh">Benchmarks</div>' + marks().map(function (m) { return '<div class="cbphm ' + (m.t ? 'ok-t' : 'dim') + '">' + I(m.t ? 'check' : 'clock') + E(m.label) + (m.t ? ' · ' + E(CP.fmtTime(m.t)) : '') + '</div>'; }).join('') +
      '<div class="cbh">Activity</div><div class="cblog">' + AL(i.log).slice(-10).reverse().map(function (l) { return '<div><span class="mono">' + E(CP.fmtTime(l.ts)) + '</span> ' + E(l.text) + '</div>'; }).join('') + '</div>' +
      (app() ? '<p class="dim" style="font-size:12px">Updates every few seconds · ' + E(CP.gate.name) + ' · ' + E(CP.gate.level) + (CP.gate.can('Officer') ? '' : ' (view only)') + '</p></div>' :
      '<div class="row" style="margin-top:12px;gap:8px"><a class="btn" href="commandboard.html?incident=' + encodeURIComponent(i.id) + '&view=0">Full board</a><a class="btn" href="index.html?incident=' + encodeURIComponent(i.id) + '">Command Post</a></div><p class="dim" style="font-size:12px">Updates every few seconds.</p></div>');
    return h;
  }


  // ---------- phone command view (app, Command and up): run the incident one-handed ----------
  // Top: where, clock, PAR, MAYDAY (always visible). Bottom: Board · Units · Map · Log · More.
  // Tap a division/group to put units in it; tap a unit to move it or set crew, note, rehab.
  function pnav() {
    var wait = units().filter(function (r) { return !r.assign && r.status !== 'Out of Service'; }).length, t = CB.ptab || 'list';
    return '<nav class="cbpnav">' + [['list', svg('div'), 'Board'], ['units', I('truck'), 'Units', wait], ['map', I('map'), 'Map'], ['log', I('log'), 'Log'], ['pmore', I('menu'), 'More']].map(function (x) {
      return '<button class="' + (t === x[0] ? 'on' : '') + '" data-cb="' + (x[0] === 'pmore' ? 'pmore' : 'ptab') + '" data-a="' + x[0] + '">' + x[1] + '<span>' + x[2] + '</span>' + (x[3] ? '<em>' + x[3] + '</em>' : '') + '</button>';
    }).join('') + '</nav>';
  }
  function pchip(r) {
    var wm = workMin(r), st = r.status === 'En Route' ? ' enr' : r.status === 'Out of Service' ? ' oos' : '', wc = wm >= wkMax() ? ' wkover' : wm >= wkWarn() ? ' wkwarn' : '';
    return '<button class="cbpu' + st + wc + '" data-cb="usheet" data-a="' + r.id + '"><b>' + E(r.name) + '</b>' + (+r.persons ? '<i>' + r.persons + '</i>' : '') + (needsAck(r) ? '<i class="need">!</i>' : r.ack && r.asgT && r.ack >= r.asgT ? '<i class="ok">✓</i>' : '') + (wm ? '<span>' + wm + 'm</span>' : r.status === 'En Route' ? '<span>resp.</span>' : '') + (r.note ? '<small>' + E(r.note) + '</small>' : '') + '</button>';
  }
  function phoneCmd() {
    CB.ro = false;
    var i = inc(), t = CB.ptab || 'list', may = kv('mayday', null), parEvery = +kv('parEvery', 20), parDue = new Date(kv('parT', i.start)).getTime() + parEvery * 60000, left = Math.round((parDue - Date.now()) / 1000);
    var h = '<div class="cbpc">';
    h += '<div class="cbptop' + (may ? ' mayday' : '') + '"><div class="cbptl">' + homeBtn() + '<div class="cbpwhere" data-cb="staff"><b>' + E(i.location.desc || i.name) + '</b><span>' + [kv('cmdName', ''), TEMPLATES[kv('tpl', 'other')] ? TEMPLATES[kv('tpl', 'other')].n : i.type, kv('mode', ''), kv('cond', ''), i.exercise ? 'PRACTICE' : ''].filter(Boolean).map(E).join(' · ') + '</span></div></div>' +
      '<div class="cbprow"><div class="cbpel"><span>Elapsed</span><b id="cbEl">' + since(i.start) + '</b></div><button class="cbpar' + (left <= 0 ? ' due' : left < 120 ? ' soon' : '') + '" data-cb="par"><span>PAR · ' + ppl(onScene()) + ' on scene</span><b id="cbPar">' + (left <= 0 ? 'DUE' : Math.floor(left / 60) + ':' + CP.pad(left % 60)) + '</b></button><button class="cbpmay" data-cb="mayday">' + I('warn') + '<span>' + (may ? 'ACTIVE' : 'MAYDAY') + '</span></button></div></div>';
    if (may) h += mayPanel();
    h += etBar();
    if (t === 'map') h += pmapView();
    else if (t === 'wb') h += '<div class="cbpwb">' + wbView() + '</div>';
    else if (t === 'units') {
      var free = units().filter(function (r) { return !r.assign; }), wait = free.filter(function (r) { return r.status !== 'En Route'; }), enr = free.filter(function (r) { return r.status === 'En Route'; }), on = units().filter(function (r) { return r.assign; });
      h += '<div class="cbph2">' + I('plus') + 'Add a unit</div><div class="cbpadd">' + KINDS.map(function (k) { return '<button data-cb="addk" data-a="' + k[0] + '">' + E(k[0]) + '<span>' + E(k[1]) + '</span></button>'; }).join('') + '<button data-cb="pov">POV<span>Personal vehicle</span></button><button data-cb="cadunits">' + I('radio') + '<span>From CAD</span></button></div>' +
        '<div class="cbph2">Waiting <em>' + wait.length + '</em></div><div class="cbpus">' + (wait.length ? wait.map(pchip).join('') : '<div class="dim">Nobody waiting.</div>') + '</div>' +
        (enr.length ? '<div class="cbph2">Responding <em>' + enr.length + '</em></div><div class="cbpus">' + enr.map(pchip).join('') + '</div>' : '') +
        '<div class="cbph2">On a task <em>' + on.length + '</em></div><div class="cbpus">' + (on.length ? on.map(pchip).join('') : '<div class="dim">None yet.</div>') + '</div>';
    } else if (t === 'log') {
      h += '<div class="cbph2">' + I('log') + 'Log</div><div class="cbnote"><input id="cbQuick" class="in big" placeholder="Type a note…"><button class="btn pri" data-cb="notesave">Save</button></div>' +
        '<div class="cbpquick">' + quickFor().map(function (q) { return '<button data-cb="quick" data-a="' + E(q) + '">' + E(q) + '</button>'; }).join('') + '</div>' +
        '<div class="cbpbtns"><button class="btn" data-cb="can">' + I('msg') + 'CAN report</button><button class="btn" data-cb="sizeup">On-scene report</button></div>' +
        '<div class="cblog cbplog">' + AL(i.log).slice(-40).reverse().map(function (l) { return '<div><span class="mono">' + E(CP.fmtTime(l.ts)) + '</span> ' + E(l.text) + '</div>'; }).join('') + '</div>';
    } else {
      var SET = setFor(kv('tpl', 'other')) === SETS.fire && kv('mci') ? SETS.mci : setFor(kv('tpl', 'other')), mode = kv('mode', ''), cond = kv('cond', '');
      h += '<div class="cbpchips">' + SET[0].map(function (m) { return '<button class="' + (m === mode ? 'on' : '') + (/Exterior|Defensive/.test(m) ? ' def' : '') + '" data-cb="mode" data-a="' + E(m) + '">' + E(m) + '</button>'; }).join('') + '</div>' +
        '<div class="cbpchips">' + SET[1].map(function (c) { return '<button class="' + (c === cond ? 'on' : '') + '" data-cb="cond" data-a="' + E(c) + '">' + E(c) + '</button>'; }).join('') + '</div>' + mciPanel();
      var wn = units().filter(function (r) { return !r.assign && r.status !== 'En Route' && r.status !== 'Out of Service'; }).length;
      if (wn) h += '<button class="cbpwait" data-cb="ptab" data-a="units">' + I('truck') + '<b>' + wn + ' waiting</b><span>Tap a division below to put units in it</span></button>';
      h += asgs().map(function (a) {
        var us = unitsIn(a.id), par = kv('par_' + a.id, null), al = asgLook(a);
        return '<div class="cbpasg ' + al[1] + (us.length ? '' : ' empty') + '"><button class="cbpah" data-cb="asheet" data-a="' + a.id + '">' + svg(al[0], 'ah') + '<b>' + E(aName(a)) + '</b>' + (a.reportTo ? '<span>' + E(a.reportTo) + '</span>' : '') + '<em>' + us.length + '</em>' + I('plus') + '</button>' +
          (us.length ? '<div class="cbpus">' + us.map(pchip).join('') + '</div>' : '') + (a.work || a.cbCan ? '<div class="cbpwork">' + E(a.cbCan || a.work).slice(0, 140) + '</div>' : '') + (par ? '<div class="cbpok">' + I('check') + 'PAR ' + Math.round((Date.now() - new Date(par).getTime()) / 60000) + ' min ago</div>' : '') + '</div>';
      }).join('') + '<button class="cbpnew" data-cb="newasg">' + I('plus') + 'Add division / group</button>';
      h += '<div class="cbph2">' + I('check') + 'Benchmarks <em>' + marks().filter(function (m) { return m.t; }).length + '/' + marks().length + '</em></div><div class="cbpmarks">' + marks().map(function (m) { return '<button class="' + (m.t ? 'done' : '') + '" data-cb="mark" data-a="' + m.id + '">' + I(m.t ? 'check' : 'clock') + '<span>' + E(m.label) + '</span>' + (m.t ? '<i>' + E(CP.fmtTime(m.t)) + '</i>' : '') + '</button>'; }).join('') + '</div>';
    }
    return h + pnav() + '</div>';
  }

  // ---------- phone map: the iPad map tools as a row of buttons and pop-up sheets ----------
  function pmapView() {
    var c = incLL(), su = CB.sel ? CP.byId(inc().resources, CB.sel) : null, pl = CB.placing || '', msg = '', btn = '';
    if (pl === 'inc') { msg = 'Tap the map where the incident is'; btn = '<button class="btn sm" data-cb="setloc">Cancel</button>'; }
    else if (pl.indexOf('side:') === 0) { msg = 'Tap the map to place side ' + E(pl.slice(5)); btn = '<button class="btn sm" data-cb="side" data-a="' + E(pl.slice(5)) + '">Cancel</button>'; }
    else if (pl.indexOf('sym:') === 0) { msg = 'Tap the map to place: ' + E(symDef(pl.slice(4)).n); btn = '<button class="btn sm pri" data-cb="sym" data-a="' + E(pl.slice(4)) + '">Done</button>'; }
    else if (su) { msg = 'Tap the map to place ' + E(su.name); btn = '<button class="btn sm" data-cb="desel">Cancel</button>'; }
    var ns = Object.keys(sides()).length, nsym = syms().length, placed = units().filter(function (r) { return r.lat != null && r.lat !== ''; }).length;
    var tools = [['pgps', I('target'), 'Here (GPS)'], ['setloc', I('pin'), c ? 'Move pin' : 'Set location'], ['psides', '<b class="cbsideA sA">A</b>', 'Sides' + (ns ? ' ' + ns + '/4' : '')], ['psyms', svg('flag'), 'Symbols' + (nsym ? ' ' + nsym : '')], ['pplace', I('truck'), 'Units' + (placed ? ' ' + placed : '')], ['mapfit', I('map'), 'Fit all'], ['players', I('eye'), 'Show']];
    return (msg ? '<div class="cbpplace"><b>' + msg + '</b>' + btn + '</div>' : '') +
      (c ? '' : '<div class="cbpwarn">No incident location yet. Tap <b>Here (GPS)</b> if you are at the scene, or <b>Set location</b> and tap the map.</div>') +
      '<div class="cbpchips cbpmt">' + tools.map(function (x) { return '<button data-cb="' + x[0] + '" class="' + ((x[0] === 'setloc' && pl === 'inc') || (x[0] === 'psides' && pl.indexOf('side:') === 0) || (x[0] === 'psyms' && pl.indexOf('sym:') === 0) || (x[0] === 'pplace' && su) ? 'on' : '') + '">' + x[1] + x[2] + '</button>'; }).join('') + '</div>' +
      '<div class="cbphmap cbpmap"><div class="cbmaphost" id="cbMapHost"></div></div>' +
      (c && CB.hyd && CB.hyd.length ? '<div class="cbph2">Nearest hydrants</div>' + CB.hyd.slice(0, 3).map(function (hh) { return '<div class="cbrow2' + (hh.out ? ' bad' : '') + '"><b>' + Math.round(hh.ft) + ' ft</b><span>' + E(hh.name) + (hh.psi ? ' · ' + hh.psi + ' psi' : '') + (hh.out ? ' · OUT OF SERVICE' : '') + '</span></div>'; }).join('') : c && CB.hyd && !CB.hyd.length ? '<div class="cbpwarn">No hydrants within about 1,000 yards. Plan for tanker water supply.</div>' : '');
  }
  // a sheet whose buttons run board actions, then close
  function psheet(title, body) {
    var bg = U.modal(title, body, [{ label: 'Close', cls: 'ghost' }], { nofocus: true });
    bg.addEventListener('click', function (e) { if (e.target.closest('[data-cb]') && !e.target.closest('[data-keep]')) setTimeout(U.closeModal, 0); });
    return bg;
  }
  function p_gps() {
    if (!navigator.geolocation) { U.toast('Location is not available on this device', 'err'); return; }
    U.toast('Finding your location…');
    navigator.geolocation.getCurrentPosition(function (pos) {
      var ll = [+pos.coords.latitude.toFixed(6), +pos.coords.longitude.toFixed(6)], acc = Math.round(pos.coords.accuracy || 0), c = incLL();
      var go = function () { var i = inc(); i.location.lat = ll[0]; i.location.lng = ll[1]; CP.touch(i, 'location'); CB.hyd = null; CB.hydFor = null; CB.mapC = null; commit('Incident location set from the IC\'s phone GPS (' + ll[0] + ', ' + ll[1] + (acc ? ', ±' + acc + ' m' : '') + ')', 'Event'); if (CB.map) CB.map.setView(ll, 18); };
      if (!c) return go();
      sure('Move the incident pin to where you are?', 'Your position is about ' + Math.round(miles(c, ll) * 5280) + ' ft from the current pin' + (acc ? ' (phone accuracy ±' + Math.round(acc * 3.28) + ' ft)' : '') + '.', 'Move pin', go);
    }, function (er) { U.toast(er.code === 1 ? 'Location is turned off for Command Board. Settings → Privacy → Location Services → Command Board.' : 'Could not get your location. Use Set location and tap the map.', 'err', 7000); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  }
  function p_sides() {
    var cur = sides();
    psheet('Building sides', '<p class="dim" style="margin-top:0">Pick a side, then tap the map where it is. Side A is normally the address side.</p><div class="cbpadd">' + SIDES.map(function (x) { return '<button data-cb="side" data-a="' + x + '"><b class="cbsideA s' + x + '">' + x + '</b><span>' + (cur[x] ? 'Placed · move' : 'Not placed') + '</span></button>'; }).join('') + '</div>' + (Object.keys(cur).length ? '<div class="cbpbtns"><button class="btn" data-cb="sidesclear">' + I('trash') + 'Clear all sides</button></div>' : ''));
  }
  function p_syms() {
    var keep = CB.symOpen; CB.symOpen = true; var body = symPanel(); CB.symOpen = keep;
    var n = syms().length;
    psheet('Map symbols', '<p class="dim" style="margin-top:0">Pick a symbol, then tap the map. Tap <b>Done</b> on the map when you have placed enough. Tap a placed symbol on the map to move or remove it.</p>' + body.replace(/<button class="btn xs ghost" data-cb="symshow">[^<]*<\/button>/, '') + (n ? '<div class="cbpbtns"><span class="dim">' + n + ' placed</span></div>' : ''));
  }
  function p_place() {
    var us = units();
    if (!us.length) { U.toast('Add units first (Units tab)', 'err'); return; }
    psheet('Place a unit', '<p class="dim" style="margin-top:0">Pick a unit, then tap the map where it is. Units already placed can also be dragged on the map.</p><div class="cbpmove">' + us.map(function (r) { var a = r.assign && CP.byId(inc().assignments, r.assign); return '<button data-cb="pplace1" data-a="' + r.id + '">' + E(r.name) + '<em>' + (r.lat != null && r.lat !== '' ? 'placed · move' : a ? E(aName(a)) : 'not placed') + '</em></button>'; }).join('') + '</div>');
  }
  function p_layers() {
    psheet('Show on the map', '<div class="cbpmove"><button data-cb="lyr" data-a="hyd" class="' + (CB.hide_hyd ? '' : 'on') + '">Hydrants<em>' + (CB.hide_hyd ? 'hidden' : 'shown') + '</em></button><button data-cb="lyr" data-a="avl" class="' + (CB.hide_avl ? '' : 'on') + '">Live units (CAD)<em>' + (CB.hide_avl ? 'hidden' : 'shown') + '</em></button><button data-cb="iso">Hazmat isolation zone<em>' + (kv('iso', null) ? E(kv('iso').rTxt) : 'none') + '</em></button></div>');
  }
  // undo the last unit move (mis-taps happen on a phone)
  function rememberMoves(list) { CB.lastMoves = list.map(function (r) { return { id: r.id, from: r.assign || '' }; }); CB.lastMoveT = Date.now(); }
  function p_undo() {
    var L0 = CB.lastMoves; if (!L0 || Date.now() - CB.lastMoveT > 120000) { U.toast('Nothing to undo', 'err'); return; } CB.lastMoves = null;
    L0.forEach(function (m) { var r = CP.byId(inc().resources, m.id); if (r && (r.assign || '') !== m.from) moveUnit(r, m.from); });
  }
  // tap a unit: where should it go, and what else
  function p_usheet(id) {
    var r = CP.byId(inc().resources, id); if (!r) return;
    var a = r.assign && CP.byId(inc().assignments, r.assign), wm = workMin(r);
    var bg = U.modal(r.name, '<p class="dim" style="margin-top:0">' + (a ? 'In <b>' + E(aName(a)) + '</b>' : r.status === 'En Route' ? 'Responding' : 'Waiting, not assigned') + (wm ? ' · working ' + wm + ' min' : '') + (+r.persons ? ' · ' + r.persons + ' riding' : '') + (needsAck(r) ? ' · <b>not acknowledged</b>' : '') + '</p>' +
      '<div class="cbph2" style="margin-top:0">Move to</div><div class="cbpmove">' + asgs().map(function (x) { return '<button class="' + (x.id === r.assign ? 'on' : '') + '" data-mv="' + x.id + '">' + E(aName(x)) + '<em>' + unitsIn(x.id).length + '</em></button>'; }).join('') +
      '<button data-mv="__new">' + I('plus') + 'New division / group</button>' + (r.assign || r.status === 'En Route' ? '<button data-mv="">Waiting (unassigned)</button>' : '') + '</div>' +
      '<div class="cbpbtns"><button class="btn" data-ua="map">' + I('pin') + (r.lat != null && r.lat !== '' ? 'Move on map' : 'Place on map') + '</button>' + (wm ? '<button class="btn" data-ua="rehab">' + svg('rehab') + 'Rehab</button>' : '') + '<button class="btn" data-ua="crew">' + I('users') + 'Crew</button><button class="btn" data-ua="note">' + I('log') + 'Note</button><button class="btn" data-ua="more">' + I('menu') + 'More</button></div>',
      [{ label: 'Close', cls: 'ghost' }], { nofocus: true });
    bg.addEventListener('click', function (e) {
      var m = e.target.closest('[data-mv]'), u = e.target.closest('[data-ua]'); if (!m && !u) return; e.preventDefault(); U.closeModal();
      if (m) { if (m.dataset.mv === '__new') { CB.sel = r.id; return setTimeout(act.newasg, 30); } if ((r.assign || '') === m.dataset.mv) return; rememberMoves([r]); moveUnit(r, m.dataset.mv); return U.toast(E(r.name) + ' moved <button class="btn xs" data-cb="pundo">Undo</button>', 'ok', 6000); }
      var k = u.dataset.ua;
      if (k === 'map') { CB.sel = r.id; CB.placing = null; return act.ptab('map', true); }
      if (k === 'rehab') act.torehab(r.id); else if (k === 'crew') setTimeout(function () { unitCrew(r.id); }, 30); else if (k === 'note') setTimeout(function () { unitNote(r.id); }, 30); else setTimeout(function () { unitMenu(r.id); }, 30);
    });
  };
  // tap a division/group: pick the units that go there
  function p_asheet(aid) {
    var a = CP.byId(inc().assignments, aid); if (!a) return;
    var cand = units().filter(function (r) { return r.assign !== aid && r.status !== 'Out of Service'; }).sort(function (x, y) { return (x.assign ? 1 : 0) - (y.assign ? 1 : 0); }), inn = unitsIn(aid);
    var bg = U.modal(aName(a), (inn.length ? '<div class="cbph2" style="margin-top:0">In ' + E(aName(a)) + '</div><div class="cbpus">' + inn.map(pchip).join('') + '</div>' : '') +
      '<div class="cbph2"' + (inn.length ? '' : ' style="margin-top:0"') + '>Add units</div>' + (cand.length ? '<div class="cbppick">' + cand.map(function (r) { var w = r.assign && CP.byId(inc().assignments, r.assign); return '<label><input type="checkbox" value="' + r.id + '"><b>' + E(r.name) + '</b><span>' + (w ? 'now in ' + E(aName(w)) : r.status === 'En Route' ? 'responding' : 'waiting') + '</span></label>'; }).join('') + '</div>' : '<div class="dim">No other units. Add them on the Units tab.</div>') +
      '<div class="cbpbtns"><button class="btn" data-as="opts">' + I('menu') + 'Supervisor, task, PAR, rename…</button></div>',
      [{ label: 'Cancel', cls: 'ghost' }, { label: 'Assign', cls: 'pri', fn: function (b) {
        var ids = [].slice.call(b.querySelectorAll('.cbppick input:checked')).map(function (x) { return x.value; }); if (!ids.length) { U.toast('Tick the units to assign', 'err'); return false; }
        var rs = ids.map(function (id) { return CP.byId(inc().resources, id); }).filter(Boolean); rememberMoves(rs); rs.forEach(function (r) { moveUnit(r, aid); }); U.toast(rs.length + ' assigned to ' + E(aName(a)) + ' <button class="btn xs" data-cb="pundo">Undo</button>', 'ok', 6000);
      } }], { nofocus: true });
    bg.addEventListener('click', function (e) { var o = e.target.closest('[data-as]'), c = e.target.closest('[data-cb="usheet"]'); if (o) { e.preventDefault(); U.closeModal(); setTimeout(function () { act.amenu(aid); }, 30); } if (c) { e.preventDefault(); e.stopPropagation(); U.closeModal(); setTimeout(function () { act.usheet(c.dataset.a); }, 30); } });
  };
  function p_pmore() {
    var o = [['req', 'Request resources'], (kv('mci') ? null : ['mci', 'Declare MCI']), ['xfer', 'Transfer command (new IC)'], ['wb', 'Whiteboard (view)'], ['etraffic', kv('etraffic', null) ? 'Clear emergency traffic' : 'Emergency traffic'], ['report', 'Incident report'], ['peac', 'PEAC-WMD'], ['calc', 'Calculators'], ['more', 'All options…']].filter(Boolean);
    var bg = U.modal('More', '<div class="cbmenu">' + o.map(function (x) { return '<button data-pm="' + x[0] + '"' + (x[0] === 'mci' ? ' class="red"' : '') + '>' + E(x[1]) + '</button>'; }).join('') + '</div>', [{ label: 'Close', cls: 'ghost' }], { nofocus: true });
    bg.addEventListener('click', function (e) { var b = e.target.closest('[data-pm]'); if (!b) return; e.preventDefault(); U.closeModal(); var k = b.dataset.pm; if (k === 'wb') return act.ptab('wb'); setTimeout(function () { act[k](); }, 30); });
  };

  // ---------- incident closed: a clear end state ----------
  function closedScreen() {
    var i = inc(), mins = Math.round((new Date(i.closed || Date.now()) - new Date(i.start)) / 60000);
    return '<div class="cbclosed"><div class="cbclosedin"><img class="cbclosedpatch" src="' + PATCH + '" alt=""><svg viewBox="0 0 24 24" width="56" height="56" fill="none" stroke="#2FBF71" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><path d="M7.5 12.5l3 3 6-6"></path></svg>' +
      '<div class="k">INCIDENT CLOSED</div><h1>' + E(i.location.desc || i.name) + '</h1>' +
      '<p>' + E(i.number) + ' · command terminated ' + E(CP.fmtDT(i.closed || CP.now())) + ' · ' + (mins >= 60 ? Math.floor(mins / 60) + ' h ' + (mins % 60) + ' min' : mins + ' min') + (i.exercise ? ' · PRACTICE' : '') + '</p>' +
      '<p class="dim">All units released. The record is saved in Command Post' + (A.status === 'on' ? ' and county ArcGIS.' : ' and will send to ArcGIS when this device is back online.') + '</p>' +
      '<div class="cbclosedbtns"><button class="btn big pri" data-cb="home">' + I('home') + 'Command Board home</button><button class="btn big" data-cb="report">' + I('print') + 'Incident report</button><button class="btn big" data-cb="itexport">' + I('up') + 'Export for ImageTrend</button><button class="btn big" data-cb="backup">' + I('down') + 'Save board to a file</button>' + (app() ? '' : '<a class="btn big" href="index.html?incident=' + encodeURIComponent(i.id) + '" target="_blank" rel="noopener">' + I('link') + 'Open in Command Post</a>') + '<button class="btn big ghost" data-cb="reopen">Reopen incident</button></div></div></div>';
  }

  // ---------- render ----------
  // A drawing bug must never blank the board mid-incident: show what happened and keep the data reachable.
  function render() {
    try { renderIn(); } catch (e) {
      console.error(e); var m = document.getElementById('cbmain'); if (!m) return;
      m.innerHTML = '<div class="cbstart"><section class="card cbcrash"><h3>' + I('warn') + 'The board hit a display problem</h3><p>Nothing is lost: the incident is saved on this tablet' + (A.status === 'on' ? ' and in ArcGIS' : '') + '.</p><p class="mono dim" style="font-size:12px">' + E(e && e.message || e) + '</p><div class="cbclosedbtns"><button class="btn big pri" onclick="location.reload()">' + I('refresh') + 'Reload the board</button>' + (inc() ? '<button class="btn big" data-cb="backup">' + I('down') + 'Save board to a file</button><button class="btn big" data-cb="report">' + I('print') + 'Incident report</button>' : '') + '</div></section></div>';
    }
    wake();
  }
  function renderIn() {
    var m = document.getElementById('cbmain'); if (!m) return;
    document.body.classList.remove('cbfit');
    if (!A.signedIn() && !inc() && !CB.localOk) { m.innerHTML = '<div class="cbstart"><div class="cbhero2 solo"><div class="ht"><p>Sign in with your county ArcGIS account so the board is shared live with Command Post, the EOC and phones on scene. You can also start offline; it shares once you sign in.</p><button class="btn big pri" data-cb="signin">' + I('cloud') + 'Sign in with ArcGIS</button> <button class="btn big" data-cb="local">Start without signing in</button></div></div></div>'; return; }
    if (!inc() && !CB.wx && navigator.onLine) loadWx();
    if (!inc()) { document.body.classList.remove('cbphone', 'cbpcmd', 'cbpslim'); var hv = CB.htab === 'map' ? homeMapView() : CB.htab === 'wb' ? homeWbView() : startScreen(); m.innerHTML = hv; document.body.classList.toggle('cbfit', CB.htab !== 'home'); var ts0 = document.getElementById('cbTabSlot'); if (ts0) ts0.innerHTML = homeTabs(); if (CB.htab === 'map') homeMapMount(); if (CB.htab === 'wb') wbMount(); return; }
    var y = window.scrollY, qn = document.getElementById('cbQuick'), qv = qn ? qn.value : '', qf = qn && document.activeElement === qn;
    var force = new URLSearchParams(location.search).get('view');
    CB.ro = false;
    m.innerHTML = inc().status === 'Closed' ? closedScreen() : (force === '0' && !(app() && !CP.gate.can('Command')) ? false : phone()) ? phoneView() : board();
    document.body.classList.toggle('cbfit', !!m.querySelector('.cbx'));
    document.body.classList.toggle('cbphone', !!m.querySelector('.cbpc,.cbph')); document.body.classList.toggle('cbpcmd', !!m.querySelector('.cbpc'));
    var ts = document.getElementById('cbTabSlot'); if (ts) ts.innerHTML = m.querySelector('.cbx') ? tabs() : '';
    if (m.querySelector('.cbx') && (!CB.wx || (incLL() && CB.wx.key !== incLL()[0].toFixed(2) + ',' + incLL()[1].toFixed(2)))) loadWx();
    if (m.querySelector('#cbMapHost')) mapMount(); if (m.querySelector('#cbWbHost')) wbMount();
    document.body.classList.toggle('practice', !!inc().exercise); CP.practice = !!inc().exercise;
    var q2 = document.getElementById('cbQuick'); if (q2 && qv) { q2.value = qv; } if (q2 && qf) { q2.focus(); try { q2.setSelectionRange(qv.length, qv.length); } catch (x) {} }
    paintSync(); window.scrollTo(0, y);
  }
  setInterval(function () {
    if (!inc()) return; var i = inc();
    var el = document.getElementById('cbEl'); if (el) el.textContent = since(i.start);
    var p = document.getElementById('cbPar'); if (p) { var due = new Date(kv('parT', i.start)).getTime() + (+kv('parEvery', 20)) * 60000, left = Math.round((due - Date.now()) / 1000); p.textContent = left <= 0 ? 'DUE ' + since(new Date(due).toISOString()) : Math.floor(left / 60) + ':' + CP.pad(left % 60); var b = p.closest('.cbpar'); if (b) { b.classList.toggle('due', left <= 0); b.classList.toggle('soon', left > 0 && left < 120); if (left === 0 && navigator.vibrate) navigator.vibrate([200, 100, 200]); } var pb = document.getElementById('cbParBar'); if (pb) pb.style.width = Math.max(0, Math.min(100, left / ((+kv('parEvery', 20)) * 60) * 100)).toFixed(1) + '%'; }
  }, 1000);
  // Idle backoff: a mounted truck iPad nobody has touched for 5 minutes checks less often (fewer requests through the gate).
  var lastTouch = Date.now(), tick = 0;
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) { document.addEventListener(ev, function () { lastTouch = Date.now(); }, { passive: true, capture: true }); });
  CB.idle = function () { return Date.now() - lastTouch > 5 * 60000; };
  // pull others' changes (phones and other tablets stay in step): every 5 s, every 10 s when idle
  setInterval(async function () {
    if (!inc() || A.status !== 'on' || CB.saving || CB.drawing || document.hidden || document.getElementById('modal')) return;
    if (CB.idle() && (++tick % 2)) return;
    try { var m = await A.checkRemote(inc()); if (m) { CB.inc = m; CP.store.put(m); render(); } } catch (e) {}
    if (kv('mci') && (!CB.mciLive || Date.now() - (CB.mciLive.t || 0) > 15000)) { var before = JSON.stringify(CB.mciLive || {}); await loadMci(); if (JSON.stringify(CB.mciLive || {}) !== before && !document.getElementById('modal')) render(); }
  }, 5000);

  // ---------- dialogs (no browser pop-ups: they are blocked in the BEACON pane and on some tablets) ----------
  function ask(title, fields, label, cb) {
    U.modal(title, fields.map(function (f, i) { return '<label class="f"><span>' + E(f.l) + '</span><input class="in big" name="q' + i + '" value="' + E(f.v || '') + '"></label>'; }).join(''),
      [{ label: 'Cancel', cls: 'ghost' }, { label: label || 'Save', cls: 'pri', fn: function (bg) { var v = fields.map(function (f, i) { return (bg.querySelector('[name="q' + i + '"]').value || '').trim(); }); if (!v[0]) { U.toast('Fill it in first', 'err'); return false; } cb(v); } }]);
  }
  function sure(title, text, label, cb) { setTimeout(function () { U.confirm(title, E(text), label, cb, true); }, 30); }

  // ---------- actions ----------
  var act = {};
  act.usheet = function (id) { p_usheet(id); }; act.pgps = function () { p_gps(); }; act.psides = function () { p_sides(); }; act.psyms = function () { p_syms(); }; act.pplace = function () { p_place(); }; act.players = function () { p_layers(); }; act.pundo = function () { p_undo(); }; act.pplace1 = function (id) { CB.sel = id; CB.placing = null; render(); }; act.asheet = function (aid) { p_asheet(aid); }; act.pmore = function () { p_pmore(); };
  // =================== tabs: board · map · whiteboard ===================
  CB.tab = CB.tab || 'board';
  act.tab = function (t) { CB.tab = t; CB.sel = null; CB.placing = null; render(); };
  CB.htab = CB.htab || 'home';
  act.htab = function (t) { CB.htab = t; render(); };
  function homeTabs() { return '<div class="cbtabs">' + [['home', 'home', 'Start'], ['map', 'map', 'Live map'], ['wb', 'pen', 'Whiteboard']].map(function (t) { return '<button class="' + (CB.htab === t[0] ? 'on' : '') + '" data-cb="htab" data-a="' + t[0] + '">' + (t[1] === 'pen' ? svg('pen') : I(t[1])) + '<span>' + t[2] + '</span></button>'; }).join('') + '</div>'; }
  act.cadgo = function (id) { CB.htab = 'home'; act.cad(id); if (CB.map) CB.map.closePopup(); };
  function homeMapView() {
    var calls = (CB.cad || []).filter(function (c) { return c.ll; }), u = CB.avl || [];
    var side = '<section class="cbcol cbmapside"><div class="cbscroll"><div class="cbh">' + I('radio') + 'Active fire & EMS calls <span class="ct">' + (CB.cad || []).length + '</span></div>' +
      (CB.cad === undefined ? '<div class="dim cbempty">Loading CAD…</div>' : !(CB.cad || []).length ? '<div class="dim cbempty">' + (A.signedIn() ? 'No active fire or EMS calls.' : 'Sign in to see CAD.') + '</div>' :
        CB.cad.map(function (c) { return '<button class="cbcad" data-cb="cadgo" data-a="' + E(c.callid) + '"><b>' + E(c.type || c.cat) + '</b><span>' + E(c.addr) + '</span><i>' + E(c.cat || '') + ' · ' + E((c.units || []).map(function (x) { return x.id; }).join(', ') || 'no units') + ' · tap to start a board</i></button>'; }).join('')) +
      '<div class="cbh sm">Live fire & EMS units <span class="ct">' + u.length + '</span></div>' + (A.status !== 'on' ? '<div class="dim cbempty">Sign in to see live unit locations.</div>' : !CB.avl ? '<div class="dim cbempty">Loading…</div>' :
        u.slice().sort(function (a, b) { return (a.stale - b.stale) || String(a.id).localeCompare(String(b.id)); }).map(function (v) { return '<div class="cbrow2' + (v.stale ? ' stale' : '') + '"><b>' + E(v.id) + '</b><span>' + E(v.type.toLowerCase()) + ' · ' + E(v.st.toLowerCase()) + (v.stale ? ' · old position' : '') + '</span></div>'; }).join('')) +
      '</div></section>';
    return '<div class="cbx cbhome"><div class="cbmapv">' + side + '<div class="cbmaphost" id="cbMapHost"></div></div></div>';
  }
  function homeMapMount() {
    var host = document.getElementById('cbMapHost'); if (!host) return;
    if (!window.L || !CP.map) { host.innerHTML = '<div class="empty" style="padding:30px">The map needs a connection the first time it opens.</div>'; return; }
    if (!CB.mapEl) { CB.mapEl = document.createElement('div'); CB.mapEl.className = 'cbmapel'; host.appendChild(CB.mapEl); var m = CB.map = CP.map.create(CB.mapEl, {}); CB.lyr = { hyd: L.layerGroup().addTo(m), avl: L.layerGroup().addTo(m), scene: L.layerGroup().addTo(m), units: L.layerGroup().addTo(m) }; m.on('click', mapClick); CB.mapInc = ''; }
    else host.appendChild(CB.mapEl);
    if (CB.mapInc !== '_home') { CB.mapInc = '_home'; CB.mapC = ''; CB.map.setView(CP.COUNTY.center, CP.COUNTY.zoom); }
    setTimeout(function () { CB.map.invalidateSize(); }, 40);
    var Ly = CB.lyr; Ly.scene.clearLayers(); Ly.units.clearLayers(); Ly.avl.clearLayers(); Ly.hyd.clearLayers();
    (CB.cad || []).forEach(function (c) { if (!c.ll) return; Ly.scene.addLayer(L.marker(c.ll, { zIndexOffset: 900, icon: L.divIcon({ className: '', iconSize: [0, 0], html: '<div class="cbcallpin ' + (/EMS/i.test(c.cat) ? 'ems' : 'fire') + '">' + svg(/EMS/i.test(c.cat) ? 'medic' : 'flame') + '<b>' + E(c.type || c.cat) + '</b></div>' }) }).bindPopup('<b>' + E(c.type || '') + '</b><br>' + E(c.addr) + '<br>' + E((c.units || []).map(function (x) { return x.id; }).join(', ')) + '<br><button class="btn xs pri" data-cb="cadgo" data-a="' + E(c.callid) + '">Start a board</button>')); });
    (CB.avl || []).forEach(function (v) { var cls = /ARRIV|SCENE/i.test(v.st) ? 'os' : /ENROUTE|EN ROUTE|RESPOND|DISPATCH/i.test(v.st) ? 'er' : 'av'; Ly.avl.addLayer(L.marker(v.ll, { zIndexOffset: 500, icon: L.divIcon({ className: '', iconSize: [0, 0], html: '<div class="cbavl ' + cls + (v.stale ? ' stale' : '') + '">' + E(v.id) + '</div>' }) }).bindPopup('<b>' + E(v.id) + '</b> · ' + E(v.type) + '<br>' + E(v.st) + '<br>Position ' + (v.t ? E(CP.fmtTime(new Date(v.t).toISOString())) : 'unknown') + ' (CAD)')); });
    if (!CB.avl || Date.now() - (CB.avlT || 0) > 15000) loadAvl().then(function (ok) { if (ok && !inc() && CB.htab === 'map') render(); });
  }
  function homeWbView() { return '<div class="cbx cbhome">' + wbView().replace('<div class="cbwb">', '<div class="cbwb"><div class="cbscratch">' + I('pen') + 'Scratch board on this tablet. Open or start an incident to draw on its shared whiteboard.</div>') + '</div>'; }
  function tabs() { return '<div class="cbtabs">' + [['board', 'truck', 'Board'], ['map', 'map', 'Map'], ['wb', 'pen', 'Whiteboard']].map(function (t) { return '<button class="' + (CB.tab === t[0] ? 'on' : '') + '" data-cb="tab" data-a="' + t[0] + '">' + (t[1] === 'pen' ? svg('pen') : I(t[1])) + '<span>' + t[2] + '</span></button>'; }).join('') + '</div>'; }

  // =================== crews: riding count, names, split ===================
  var CREW = [['Engine', 4], ['Ladder', 4], ['Tanker', 2], ['Rescue', 3], ['Ambulance', 2], ['Brush', 2], ['Overhead', 1], ['Law', 1]];
  function crewDefault(kind) { var c = CREW.find(function (x) { return (kind || '').indexOf(x[0]) === 0; }); return c ? c[1] : 2; }
  function ppl(list) { return list.reduce(function (s, r) { return s + (+r.persons || 0); }, 0); }
  function onScene() { return units().filter(function (r) { return r.status !== 'En Route' && r.status !== 'Out of Service'; }); }
  function rideRow(n, max, from) { var h = '<div class="cbride">'; for (var k = from || 1; k <= (max || 8); k++) h += '<button data-rd="' + k + '" class="' + (k === n ? 'on' : '') + '">' + k + '</button>'; return h + '</div>'; }
  function rideWire(bg) { bg.addEventListener('click', function (e) { var b = e.target.closest('[data-rd]'); if (!b) return; e.preventDefault(); bg.querySelectorAll('[data-rd]').forEach(function (x) { x.classList.toggle('on', x === b); }); }); }
  function rideVal(bg, d) { var b = bg.querySelector('[data-rd].on'); return b ? +b.dataset.rd : d; }
  function unitCrew(id) {
    var r = CP.byId(inc().resources, id); if (!r) return;
    var bg = U.modal('Crew · ' + r.name, '<div class="cbh sm">Riding (people on this unit)</div>' + rideRow(+r.persons || crewDefault(r.kind), 8) + '<label class="f" style="margin-top:10px"><span>Names (optional)</span><textarea class="in" name="crew" rows="3" placeholder="Capt. Smith, FF Jones, FF Lee">' + E(r.crew || '') + '</textarea></label>',
      [{ label: 'Cancel', cls: 'ghost' }, { label: 'Save', cls: 'pri', fn: function (b) { r.persons = rideVal(b, r.persons); r.crew = U.val(b, 'crew'); r.u = CP.now(); CP.touch(inc(), 'resources'); commit(r.name + ' crew: ' + r.persons + (r.crew ? ' (' + r.crew + ')' : ''), 'Resource'); } }], { nofocus: true });
    rideWire(bg);
  }
  function nextSplit(name) { var L2 = ['BRAVO', 'CHARLIE', 'DELTA', 'ECHO']; for (var k = 0; k < L2.length; k++) { var c = name + ' ' + L2[k]; if (!units().some(function (u) { return u.name === c; })) return c; } return name + 'X'; }
  function unitSplit(id) {
    var r = CP.byId(inc().resources, id); if (!r) return; var n = +r.persons || 0;
    if (n < 2) { U.toast('Set the crew count first (a split needs 2 or more).', 'err'); return; }
    var nm = nextSplit(r.name);
    var bg = U.modal('Split ' + r.name, '<p style="margin-top:0">How many of the ' + n + ' go with <b>' + E(nm) + '</b>?</p>' + rideRow(1, n - 1) + '<p class="dim" style="font-size:13px">' + E(nm) + ' shows up as its own unit so you can send it to a different task. Rejoin it from its options when the crew comes back together.</p>',
      [{ label: 'Cancel', cls: 'ghost' }, { label: 'Split crew', cls: 'pri', fn: function (b) { var k = rideVal(b, 1), s = addUnit(nm, r.kind, r.agency, 'Checked In', true); s.persons = k; s.parent = r.id; s.arrived = CP.now(); r.persons = n - k; r.u = CP.now(); CP.touch(inc(), 'resources'); CB.sel = s.id; commit(r.name + ' split: ' + k + ' to ' + nm + ', ' + (n - k) + ' stay with ' + r.name, 'Resource'); } }], { nofocus: true });
    rideWire(bg);
  }
  function unitRejoin(id) {
    var s = CP.byId(inc().resources, id), p = s && CP.byId(inc().resources, s.parent); if (!p) return;
    p.persons = (+p.persons || 0) + (+s.persons || 0); p.u = CP.now(); s.status = 'Released'; s.assign = ''; s.released = CP.now(); s.u = CP.now(); CP.touch(inc(), 'resources'); commit(s.name + ' rejoined ' + p.name + ' (' + p.persons + ' riding)', 'Resource');
  }

  // =================== work timers ===================
  function isWork(a) { return !!a && !a.staging && !/rehab|recycle|on-?deck|lookout/i.test(aName(a)); }
  function workMin(r) { if (!r.assign || !r.workT) return 0; var a = CP.byId(inc().assignments, r.assign); if (!isWork(a)) return 0; return Math.floor((Date.now() - new Date(r.workT).getTime()) / 60000); }
  function wkWarn() { return +kv('workWarn', 20); } function wkMax() { return +kv('workMax', 30); }
  function longCrews() { return units().filter(function (r) { return workMin(r) >= wkWarn(); }).sort(function (a, b) { return workMin(b) - workMin(a); }); }
  function rehabAsg() { var a = asgs().find(function (x) { return /rehab/i.test(aName(x)); }); return a || CP.addItem(inc(), 'assignments', { branch: '', division: '', group: 'Rehab', staging: '', work: '', special: '', needs: [], reportTo: '' }); }
  act.torehab = function (id) { var r = CP.byId(inc().resources, id); if (!r) return; CB.sel = null; moveUnit(r, rehabAsg().id); };
  function longBar() {
    var l = longCrews(); if (!l.length) return '';
    return '<div class="cblong">' + I('clock') + '<b>Work time</b>' + l.map(function (r) { var m = workMin(r); return '<button class="' + (m >= wkMax() ? 'over' : 'warn') + '" data-cb="torehab" data-a="' + r.id + '"><b>' + E(r.name) + '</b> ' + m + ' min <span>→ Rehab</span></button>'; }).join('') + '</div>';
  }
  act.worktimes = function () {
    var bg = U.modal('Crew work timers', '<p style="margin-top:0">A crew turns amber after this long on a working assignment (not Staging or Rehab), and red at the limit. Rehab or Staging resets it.</p><div class="cbh sm">Amber at</div><div class="cbride">' + [10, 15, 20, 25].map(function (n) { return '<button data-ww="' + n + '" class="' + (n === wkWarn() ? 'on' : '') + '">' + n + ' min</button>'; }).join('') + '</div><div class="cbh sm">Red at</div><div class="cbride">' + [20, 30, 40, 45, 60].map(function (n) { return '<button data-wm="' + n + '" class="' + (n === wkMax() ? 'on' : '') + '">' + n + ' min</button>'; }).join('') + '</div>', [{ label: 'Done', cls: 'pri' }], { nofocus: true });
    bg.addEventListener('click', function (e) { var b = e.target.closest('[data-ww],[data-wm]'); if (!b) return; e.preventDefault(); var k = b.dataset.ww ? 'workWarn' : 'workMax'; setKV(k, +(b.dataset.ww || b.dataset.wm)); bg.querySelectorAll(b.dataset.ww ? '[data-ww]' : '[data-wm]').forEach(function (x) { x.classList.toggle('on', x === b); }); commit(null, null, true); });
  };

  // =================== transfer of command ===================
  act.xfer = function () {
    var cur = CP.personName(inc(), 'IC') || 'not set', chiefs = units().filter(function (r) { return /Overhead/.test(r.kind || ''); }).map(function (r) { return r.name; });
    var bg = U.modal('Transfer command', '<p style="margin-top:0">Current Incident Commander: <b>' + E(cur) + '</b></p><label class="f"><span>New Incident Commander (name or unit)</span><input class="in big" name="ic"></label>' + (chiefs.length ? '<div class="cbmenu grid">' + chiefs.map(function (c) { return '<button data-ic="' + E(c) + '">' + E(c) + '</button>'; }).join('') + '</div>' : '') +
      '<label class="f"><span>Command name</span><input class="in" name="cn" value="' + E(kv('cmdName', '') || streetCmd(inc().location.desc)) + '"></label><div class="cbh sm" style="margin-top:10px">Transfer briefing (C.A.N.)</div><label class="f"><span>Safety concerns</span><input class="in" name="sc"></label><label class="f"><span>Conditions</span><input class="in" name="c" placeholder="Zero visibility first floor"></label><label class="f"><span>Actions / progress (mode, tactics)</span><input class="in" name="a" value="' + E(kv('mode', '') ? kv('mode') + ' mode' : '') + '"></label><label class="f"><span>Needs / units committed</span><input class="in" name="n"></label><label class="chk"><input type="checkbox" name="b1"> Face-to-face (or by radio if fast-attack)</label><label class="chk"><input type="checkbox" name="b2"> Announced on the tactical channel</label>',
      [{ label: 'Cancel', cls: 'ghost' }, { label: 'Transfer command', cls: 'pri', fn: function (b) {
        var n = U.val(b, 'ic'); if (!n) { U.toast('Who is taking command?', 'err'); return false; }
        var p = CP.person(inc(), 'IC'); if (p) { p.name = n; p.u = CP.now(); } else CP.addItem(inc(), 'org', { pos: 'IC', label: '', name: n, agency: '', phone: '', radio: '', email: '', checkin: CP.now() }); CP.touch(inc(), 'org');
        var cn = U.val(b, 'cn'); if (cn) setKV('cmdName', cn);
        var br = [b.querySelector('[name=b1]').checked ? 'face-to-face' : '', b.querySelector('[name=b2]').checked ? 'announced on tac' : ''].filter(Boolean), can = [['Safety', 'sc'], ['C', 'c'], ['A', 'a'], ['N', 'n']].map(function (x) { return U.val(b, x[1]) ? x[0] + ': ' + U.val(b, x[1]) : ''; }).filter(Boolean).join(' · '); if (can) br.push(can);
        setKV('xfers', (kv('xfers', []) || []).concat([{ t: CP.now(), from: cur, to: n }]));
        commit('COMMAND TRANSFERRED: ' + cur + ' to ' + n + (cn ? ' (' + cn + ')' : '') + (br.length ? '. ' + br.join(', ') : '') + '.', 'Decision');
      } }], { nofocus: true });
    bg.addEventListener('click', function (e) { var c = e.target.closest('[data-ic]'); if (!c) return; e.preventDefault(); bg.querySelector('[name=ic]').value = c.dataset.ic; });
  };

  // =================== scene photos ===================
  var PDB = null;
  function pdb() { return PDB || (PDB = new Promise(function (ok, no) { var r = indexedDB.open('beacon-cb-photos', 1); r.onupgradeneeded = function () { r.result.createObjectStore('p'); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; })); }
  async function pput(k, v) { var d = await pdb(); return new Promise(function (ok, no) { var t = d.transaction('p', 'readwrite'); if (v === undefined) t.objectStore('p').delete(k); else t.objectStore('p').put(v, k); t.oncomplete = function () { ok(); }; t.onerror = function () { no(t.error); }; }); }
  async function pget(k) { try { var d = await pdb(); return await new Promise(function (ok) { var q = d.transaction('p').objectStore('p').get(k); q.onsuccess = function () { ok(q.result); }; q.onerror = function () { ok(null); }; }); } catch (e) { return null; } }
  function shrink(file, max, q) { return new Promise(function (ok, no) { var u = URL.createObjectURL(file), im = new Image(); im.onload = function () { var s = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); var d = c.toDataURL('image/jpeg', q); c.toBlob(function (b) { ok({ blob: b, url: d }); }, 'image/jpeg', q); }; im.onerror = function () { no(new Error('Not an image')); }; im.src = u; }); }
  function photos() { return AL(inc().cbPhotos); }
  act.photo = function () {
    var f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*'; f.multiple = true;
    f.onchange = async function () {
      var n = 0;
      for (var k = 0; k < f.files.length; k++) { try { var full = await shrink(f.files[k], 1600, 0.82), th = await shrink(f.files[k], 220, 0.55), p = { id: CP.uid(), t: CP.now(), by: CP.me.name || '', cap: '', th: th.url, item: '', u: CP.now() }; await pput(p.id, full.blob); inc().cbPhotos = inc().cbPhotos || []; inc().cbPhotos.push(p); n++; } catch (e) { console.warn(e); } }
      if (!n) { U.toast('Could not read that photo', 'err'); return; }
      CP.touch(inc(), 'cbPhotos'); commit(n + ' scene photo' + (n > 1 ? 's' : '') + ' added', 'Event'); uploadPhotos();
    };
    f.click();
  };
  var upBusy = false, grpIds = null, upOff = 0;
  // in the app: through the gate, as attachments on the incident's Command Post row (Officer and up)
  async function uploadPhotosGate() {
    if (upBusy || A.status !== 'on' || !inc() || !A.own || !CP.gate.can('Officer') || Date.now() < upOff) return;
    var pend = photos().filter(function (p) { return !p.item && !p.att && !p.del; }); if (!pend.length) return; upBusy = true;
    try {
      var q = await A.req(A.own.url + '/0/query', { where: 'incident_key = ' + A.sq(inc().id), returnIdsOnly: true }), oid = (q.objectIds || [])[0];
      if (!oid) return; // the board hasn't reached ArcGIS yet; try again next minute
      for (var k = 0; k < pend.length; k++) {
        var p = pend[k], blob = await pget(p.id); if (!blob) continue;
        var fd = new FormData(); fd.append('attachment', blob, 'scene-' + p.id + '.jpg'); fd.append('f', 'json');
        var r = await fetch(CP.gate.url.replace(/\/$/, '') + '/arc/' + A.own.url.replace(/^https:\/\//, '') + '/0/' + oid + '/addAttachment', { method: 'POST', headers: { Authorization: 'Bearer ' + CP.gate.token }, body: fd }).then(function (x) { return x.json(); });
        var res = r && r.addAttachmentResult;
        if (!res || !res.success) throw new Error((r && r.error && r.error.message) || (res && res.error && res.error.description) || 'Photo upload failed');
        p.att = { oid: oid, id: res.objectId }; p.u = CP.now(); CP.touch(inc(), 'cbPhotos'); await pput(p.id, undefined); commit(null, null, true);
      }
    } catch (e) { if (!e.offline) { upOff = Date.now() + 10 * 60000; console.warn('photo upload', e); } } finally { upBusy = false; }
  }
  async function uploadPhotos() {
    if (A.gate) return uploadPhotosGate();
    if (upBusy || A.status !== 'on' || !inc() || !A.user) return; var pend = photos().filter(function (p) { return !p.item; }); if (!pend.length) return; upBusy = true;
    try {
      if (!grpIds) { var me = await A.req(A.portal + '/sharing/rest/community/self'); grpIds = (me.groups || []).filter(function (g) { return /^BOCO Access [1-4] /.test(g.title); }).map(function (g) { return g.id; }); }
      for (var k = 0; k < pend.length; k++) {
        var p = pend[k], blob = await pget(p.id); if (!blob) continue;
        var u = A.user.username, fd = new FormData();
        fd.append('f', 'json'); fd.append('token', (A.auth() || {}).token || ''); fd.append('type', 'Image'); fd.append('title', 'Incident ' + inc().number + ' scene photo ' + CP.fmtTime(p.t)); fd.append('tags', 'BEACON,Command Board,Scene photo,' + inc().number); fd.append('snippet', (inc().location.desc || inc().name) + (p.cap ? ' · ' + p.cap : '')); fd.append('file', blob, 'scene-' + p.id + '.jpg');
        var r = await fetch(A.portal + '/sharing/rest/content/users/' + u + '/addItem', { method: 'POST', body: fd }).then(function (x) { return x.json(); });
        if (!r.success) throw new Error((r.error && r.error.message) || 'Photo upload failed');
        if (grpIds.length) await A.req(A.portal + '/sharing/rest/content/users/' + u + '/items/' + r.id + '/share', { groups: grpIds.join(','), everyone: false, org: false }, true);
        p.item = r.id; p.u = CP.now(); CP.touch(inc(), 'cbPhotos'); await pput(p.id, undefined); commit(null, null, true);
      }
    } catch (e) { console.warn('photo upload', e); } finally { upBusy = false; }
  }
  setInterval(uploadPhotos, 60000);
  function photoUrl(p) {
    if (p.item && A.signedIn() && !A.gate) return A.portal + '/sharing/rest/content/items/' + p.item + '/data?token=' + encodeURIComponent((A.auth() || {}).token || '');
    if (p.att && A.own && A.signedIn() && !A.gate) return A.own.url + '/0/' + p.att.oid + '/attachments/' + p.att.id + '?token=' + encodeURIComponent((A.auth() || {}).token || '');
    return '';
  }
  // in the app the full photo comes through the gate (needs the sign-in header, so it is fetched, not linked)
  async function gatePhoto(p) {
    if (!A.gate || !p.att || !A.own) return '';
    try { var r = await fetch(CP.gate.url.replace(/\/$/, '') + '/arc/' + A.own.url.replace(/^https:\/\//, '') + '/0/' + p.att.oid + '/attachments/' + p.att.id, { headers: { Authorization: 'Bearer ' + CP.gate.token } }); if (!r.ok) return ''; return URL.createObjectURL(await r.blob()); } catch (e) { return ''; }
  }
  act.pview = async function (id) {
    var p = CP.byId(inc().cbPhotos, id); if (!p) return; var src = p.th, b = await pget(p.id); if (b) src = URL.createObjectURL(b); else if (photoUrl(p)) src = photoUrl(p); else if (p.att) src = (await gatePhoto(p)) || p.th;
    U.modal('Photo · ' + CP.fmtTime(p.t) + (p.by ? ' · ' + p.by : ''), '<img src="' + E(src) + '" alt="" style="width:100%;max-height:62vh;object-fit:contain;border-radius:8px;background:#000"><label class="f" style="margin-top:8px"><span>Caption</span><input class="in" name="cap" value="' + E(p.cap || '') + '" placeholder="Side C, second floor"></label><div class="dim" style="font-size:12px">' + (p.item ? 'Saved to county ArcGIS.' : 'Saved on this device. It uploads to county ArcGIS when online.') + '</div>',
      [{ label: 'Delete', cls: 'ghost', fn: function () { sure('Delete this photo?', 'It comes off the incident record.', 'Delete', function () { p.del = true; p.u = CP.now(); CP.touch(inc(), 'cbPhotos'); commit('Scene photo removed', 'Event'); }); } }, { label: 'Close', cls: 'ghost' }, { label: 'Save caption', cls: 'pri', fn: function (bg) { p.cap = U.val(bg, 'cap'); p.u = CP.now(); CP.touch(inc(), 'cbPhotos'); commit(p.cap ? 'Photo ' + CP.fmtTime(p.t) + ': ' + p.cap : null, 'Event'); } }]);
  };
  function photoStrip() {
    var ps = photos();
    return '<div class="cbh sm">' + svg('cam') + 'Photos <span class="ct">' + ps.length + '</span></div><div class="cbphotos">' + ps.slice(-8).reverse().map(function (p) { return '<button data-cb="pview" data-a="' + p.id + '" title="' + E(p.cap || CP.fmtTime(p.t)) + '"><img src="' + E(p.th) + '" alt="">' + (p.item || p.att ? '' : '<i title="Uploads when online">•</i>') + '</button>'; }).join('') + '<button class="add" data-cb="photo">' + svg('cam') + '<span>Add</span></button></div>';
  }

  // =================== acknowledge (phone view) ===================
  act.myunit = function (n) { CP.store.setPref('cbMyUnit', CP.store.prefs().cbMyUnit === n ? '' : n); render(); };
  act.ack = function (id) { var r = CP.byId(inc().resources, id); if (!r) return; var a = r.assign && CP.byId(inc().assignments, r.assign); r.ack = CP.now(); r.u = CP.now(); CP.touch(inc(), 'resources'); if (navigator.vibrate) navigator.vibrate(80); commit(r.name + ' acknowledged ' + (a ? aName(a) : 'assignment'), 'Communication'); };
  function needsAck(r) { return !!(r && r.assign && r.asgT && (!r.ack || r.ack < r.asgT)); }
  function myUnitCard() {
    if (app() && !CP.gate.can('Officer')) return '';
    var my = CP.store.prefs().cbMyUnit || '', mu = units().find(function (r) { return r.name === my; });
    var h = '<div class="cbmyu"><div class="cbh">' + I('truck') + 'My unit</div><div class="cbmyus">' + units().map(function (r) { return '<button class="' + (r.name === my ? 'on' : '') + (needsAck(r) ? ' need' : '') + '" data-cb="myunit" data-a="' + E(r.name) + '">' + E(r.name) + '</button>'; }).join('') + '</div>';
    if (!mu) return h + '<div class="dim" style="font-size:13px">Tap your unit to see your assignment and acknowledge it.</div></div>';
    var a = mu.assign && CP.byId(inc().assignments, mu.assign), need = needsAck(mu);
    if (need && !CB.lastNeed && navigator.vibrate) navigator.vibrate([250, 120, 250]); CB.lastNeed = need;
    return h + '<div class="cbmycard' + (need ? ' need' : '') + '"><b>' + E(mu.name) + ' → ' + (a ? E(aName(a)) : 'Not assigned') + '</b><span>' + (mu.asgT && a ? 'Assigned ' + E(CP.fmtTime(mu.asgT)) : '') + (mu.ack && !need ? ' · acknowledged ' + E(CP.fmtTime(mu.ack)) : '') + (workMin(mu) ? ' · working ' + workMin(mu) + ' min' : '') + '</span>' +
      (need ? '<button class="btn big pri" data-cb="ack" data-a="' + mu.id + '">' + I('check') + 'Acknowledge</button>' : '') + (a && (a.cbCan || a.work) ? '<div class="dim" style="margin-top:6px">' + E(a.cbCan || a.work) + '</div>' : '') + '</div></div>';
  }

  // =================== send the report ===================
  function summaryText(short) {
    var i = inc(), call = kv('call', null), ic = CP.personName(i, 'IC'), dmin = Math.round((new Date(i.closed || Date.now()) - new Date(i.start)) / 60000);
    var L1 = [(i.exercise ? 'PRACTICE · ' : '') + 'BOTETOURT COUNTY FIRE & EMS · INCIDENT ' + i.number, (i.location.desc || i.name), (call ? call.type : (TEMPLATES[kv('tpl', 'other')] || {}).n || i.type) + ' · ' + i.status,
      'Start ' + CP.fmtDT(i.start) + (i.closed ? ' · Closed ' + CP.fmtDT(i.closed) : '') + ' · ' + (dmin >= 60 ? Math.floor(dmin / 60) + ' h ' + (dmin % 60) + ' min' : dmin + ' min'),
      'IC: ' + (ic || '-') + ' · ' + (kv('mode', '') || '') + (kv('cond', '') ? ' · ' + kv('cond', '') : ''), 'Units: ' + AL(i.resources).length + ' · Personnel: ' + ppl(AL(i.resources).filter(function (r) { return !r.parent; }))];
    if (kv('mci', null)) { var c = mciCounts(); L1.push('MCI: ' + c.total + ' patients (R ' + c.red + ', Y ' + c.yellow + ', G ' + c.green + ', B ' + c.black + ')'); }
    if (short) return L1.join('\n');
    L1.push('', 'BENCHMARKS'); marks().forEach(function (m) { L1.push((m.t ? CP.fmtTime(m.t) : '----') + '  ' + m.label); });
    L1.push('', 'ASSIGNMENTS'); asgs().forEach(function (a) { var us = AL(i.resources).filter(function (r) { return r.assign === a.id; }); if (us.length) L1.push(aName(a) + ': ' + us.map(function (r) { return r.name; }).join(', ')); });
    L1.push('', 'TIMELINE (latest)'); AL(i.log).slice(-25).forEach(function (l) { L1.push(CP.fmtTime(l.ts) + '  ' + l.text); });
    L1.push('', 'Full record: ' + (app() ? 'https://beacon-web.dmurray-5fa.workers.dev/' : location.origin + location.pathname.replace(/[^\/]*$/, '')) + 'index.html?incident=' + encodeURIComponent(i.id));
    return L1.join('\n');
  }
  function sendBtns(html, fname) {
    var i = inc(), subj = 'Incident report ' + i.number + ' · ' + (i.location.desc || i.name), out = [
      { label: I('msg') + 'Email', cls: 'ghost', fn: function () { var t = summaryText(false); if (t.length > 1800) t = t.slice(0, 1800) + '\n…'; location.href = 'mailto:?subject=' + encodeURIComponent(subj) + '&body=' + encodeURIComponent(t); return false; } },
      { label: I('phone') + 'Text', cls: 'ghost', fn: function () { location.href = 'sms:?&body=' + encodeURIComponent(summaryText(true)); return false; } }];
    if (CP.native) out.push({ label: I('up') + 'Share file', cls: 'ghost', fn: function () { CP.native({ type: 'share', name: fname, text: html }); return false; } });
    else try { var f = new File([html], fname, { type: 'text/html' }); if (navigator.canShare && navigator.canShare({ files: [f] })) out.push({ label: I('up') + 'Share file', cls: 'ghost', fn: function () { navigator.share({ files: [f], title: subj, text: summaryText(true) }).catch(function () {}); return false; } }); } catch (e) {}
    return out;
  }

  // =================== live unit locations (CAD AVL) ===================
  var HYD = A.hydrants || A.L.cad.replace(/CAD%20Calls.*$/, 'Hydrants/FeatureServer/0');
  function norm(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function miles(a, b) { var R = 3958.8, t = Math.PI / 180, dl = (b[0] - a[0]) * t, dn = (b[1] - a[1]) * t, x = Math.sin(dl / 2) * Math.sin(dl / 2) + Math.cos(a[0] * t) * Math.cos(b[0] * t) * Math.sin(dn / 2) * Math.sin(dn / 2); return 2 * R * Math.asin(Math.sqrt(x)); }
  function incLL() { var l = inc() && inc().status !== 'Closed' && inc().location; return l && l.lat != null && l.lat !== '' ? [+l.lat, +l.lng] : null; }
  async function loadAvl() {
    if (!cadOn()) { CB.avl = []; return false; }
    try {
      var f = await A.query(A.L.cadUnits, "(MainTypeDesc IN ('FIRE','EMS') OR UnitTypeDesc IN ('FIRE MUTUAL','EMS MUTUAL','MEDEVAC')) AND Latitude IS NOT NULL", { fields: 'UnitID,StatusName,UnitTypeDesc,MainTypeDesc,DeptName,CFSNumber,Latitude,Longitude,LastPositionCheck', n: 500 });
      var c = incLL(), now = Date.now();
      CB.avl = f.map(function (x) { var a = x.attributes, ll = [+a.Latitude, +a.Longitude]; return { id: a.UnitID, st: a.StatusName || '', type: a.UnitTypeDesc || '', main: a.MainTypeDesc || '', dept: a.DeptName || '', cfs: a.CFSNumber || '', ll: ll, t: a.LastPositionCheck, stale: !a.LastPositionCheck || now - a.LastPositionCheck > 15 * 60000, mi: c ? miles(c, ll) : null }; }).filter(function (v) { return v.ll[0] && v.ll[1]; });
      CB.avlT = now; return true;
    } catch (e) { CB.avlT = Date.now(); console.warn('AVL', e); return false; }
  }
  function avlFor(r) { if (!CB.avl) return null; var n = norm(r.name); return CB.avl.find(function (v) { return norm(v.id) === n; }) || null; }
  function cadKind(v) { var t = v.type; return /^ENGINE/.test(t) ? 'Engine' : /LADDER/.test(t) ? 'Ladder/Truck' : /TANKER/.test(t) ? 'Tanker/Tender' : /SQUAD|SOTT/.test(t) ? 'Rescue' : /BRUSH|WILDLAND/.test(t) ? 'Brush Truck' : /^ALS$/.test(t) ? 'Ambulance (ALS)' : /BLS|EMS MUTUAL|ALL EMS/.test(t) ? 'Ambulance (BLS)' : /DUTY|CAPTAIN|SUPERVISOR|ONCALL|ADMIN|DIRECTOR|EMERGENCY MGNT/.test(t) ? 'Overhead (single person)' : kindOf(v.id); }
  act.avladd = function (id) { var v = (CB.avl || []).find(function (x) { return x.id === id; }); if (!v) return; var r = addUnit(v.id, cadKind(v), v.dept, /ARRIV|SCENE/i.test(v.st) ? 'Checked In' : 'En Route'); commit(null); U.toast(v.id + ' added to the board', 'ok'); };
  setInterval(function () { if (!inc() || A.status !== 'on' || document.hidden || inc().status === 'Closed') return; var enr = units().some(function (r) { return r.status === 'En Route'; }); if (CB.tab !== 'map' && !enr) return; loadAvl().then(function () { if (CB.tab === 'map') { if (CB.map) mapDraw(); } else if (enr && !document.getElementById('modal') && !CB.sel && !(document.activeElement && document.activeElement.id === 'cbQuick')) render(); }); }, 15000);
  // home live map: refresh calls and units
  // home map with no incident open: every 20 s while someone is using it, every 2 minutes when idle
  var homeTick = 0;
  setInterval(function () { if (inc() || CB.htab !== 'map' || A.status !== 'on' || document.hidden || document.getElementById('modal')) return; if (CB.idle() && (++homeTick % 6)) return; Promise.all([loadAvl(), loadLists()]).then(function () { if (!inc() && CB.htab === 'map') homeMapMount(); }); }, 20000);
  // keep work timers fresh on the board
  setInterval(function () { if (!inc() || CB.tab !== 'board' || CB.drawing || document.getElementById('modal') || (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) return; if (units().some(function (r) { return r.workT && r.assign; }) || prompts().length || (kv('pr', {}) && Object.keys(kv('pr', {}) || {}).length)) render(); }, 30000);

  // =================== scene map ===================
  function offset(c, brg, m) { var b = brg * Math.PI / 180; return [c[0] + m * Math.cos(b) / 111320, c[1] + m * Math.sin(b) / (111320 * Math.cos(c[0] * Math.PI / 180))]; }
  act.setloc = function () { CB.placing = CB.placing === 'inc' ? null : 'inc'; CB.sel = null; render(); if (CB.placing) U.toast('Tap the map where the incident is', 'ok'); };
  act.sidea = function (d) { setKV('sideA', +d); commit('Side A faces ' + ({ 0: 'north', 90: 'east', 180: 'south', 270: 'west' })[d], 'Event', true); render(); };
  act.lyr = function (k) { CB['hide_' + k] = !CB['hide_' + k]; render(); };
  act.mapfit = function () { if (!CB.map) return; var c = incLL(); var pts = units().filter(function (r) { return r.lat != null; }).map(function (r) { return [r.lat, r.lng]; }).concat(syms().filter(function (o) { return o.lat != null; }).map(function (o) { return [o.lat, o.lng]; })).concat(SIDES.map(function (x) { return (sides()[x] || {}).ll; }).filter(Boolean)); if (c) pts.push(c); if (pts.length > 1) CB.map.fitBounds(pts, { padding: [40, 40], maxZoom: 19 }); else if (c) CB.map.setView(c, 18); };
  // ---------- address lookup (works signed in or not: the public ArcGIS World Geocoder) ----------
  var GEO = 'https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer', GEO_NEAR = '-79.80,37.55'; // biased to Botetourt County
  function geoGet(op, p) { return fetch(GEO + '/' + op + '?' + new URLSearchParams(Object.assign({ f: 'json', countryCode: 'USA', location: GEO_NEAR }, p))).then(function (r) { return r.json(); }); }
  async function geocode(text, magicKey) {
    var p = { maxLocations: 1, outFields: 'Score,Match_addr' }; if (magicKey) { p.magicKey = magicKey; p.SingleLine = text; } else p.SingleLine = text + (/\b(va|virginia)\b/i.test(text) ? '' : ', Botetourt County, VA');
    var g = await geoGet('findAddressCandidates', p), c = (g.candidates || [])[0];
    return c && (magicKey || c.score >= 80) ? { ll: [+c.location.y.toFixed(6), +c.location.x.toFixed(6)], addr: c.address } : null;
  }
  var sugT = null;
  function addrSuggest(el) {
    clearTimeout(sugT); CB.addrLL = null; CB.addr = el.value;
    var box = document.getElementById('cbAddrSug'); if (!box) return; var q = el.value.trim();
    if (q.length < 4 || !navigator.onLine) { box.innerHTML = ''; return; }
    sugT = setTimeout(function () {
      geoGet('suggest', { text: q, maxSuggestions: 6 }).then(function (r) {
        if (el.value.trim() !== q) return;
        var s = (r.suggestions || []).filter(function (x) { return !x.isCollection; });
        box.innerHTML = s.map(function (x) { return '<button type="button" data-sug="' + E(x.magicKey) + '">' + I('pin') + '<span>' + E(x.text) + '</span></button>'; }).join('');
      }).catch(function () { box.innerHTML = ''; });
    }, 300);
  }
  document.addEventListener('input', function (e) { if (e.target && e.target.id === 'cbAddr') addrSuggest(e.target); });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-sug]'); if (!b) return; e.preventDefault();
    var el = document.getElementById('cbAddr'), box = document.getElementById('cbAddrSug'), txt = b.querySelector('span').textContent;
    if (el) el.value = txt; if (box) box.innerHTML = '<div class="dim cbsugwait">Finding it on the map…</div>';
    geocode(txt, b.dataset.sug).then(function (g) {
      if (!g) throw new Error('not found');
      var short = g.addr.replace(/, (USA|United States)$/, '').replace(/, Virginia, (\d{5})/, ', VA $1');
      CB.addr = short; CB.addrLL = g.ll; if (el) el.value = short;
      if (box) box.innerHTML = '<div class="cbsugok">' + I('check') + 'Located: ' + E(g.ll[0].toFixed(5) + ', ' + g.ll[1].toFixed(5)) + '</div>';
      var cmd = document.getElementById('cbCmd'); if (cmd && !cmd.value) cmd.placeholder = streetCmd(short) || cmd.placeholder;
    }).catch(function () { if (box) box.innerHTML = '<div class="dim cbsugwait">Could not place that address. It will be looked up again when the board starts, or set the pin on the map.</div>'; });
  });
  // default call type for each hot button (the IC can still change it)
  var TPL_CALL = { alarm: 'F - FIRE ALARM', structure: 'F - STRUCTURE FIRE', vehicle: 'F - VEHICLE FIRE', brush: 'F - BRUSH / GRASS FIRE', mva: 'MVC - INJURY', mci: 'MVC - MCI/BUS', hazard: 'F - INSIDE FIRE HAZARD', rescue: 'SOTT - TECHNICAL RESCUE', other: 'F - FIRE SERVICE CALL' };

  // ---------- coordinates ----------
  function ddm(v, pos, neg) { var a = Math.abs(v), d = Math.floor(a), m = (a - d) * 60; return d + '°' + (m < 10 ? '0' : '') + m.toFixed(3) + '\'' + (v >= 0 ? pos : neg); }
  function coordTxt(ll) { return ll ? { dec: ll[0].toFixed(5) + ', ' + ll[1].toFixed(5), ddm: ddm(ll[0], 'N', 'S') + ' ' + ddm(ll[1], 'E', 'W') } : null; }
  function coordsHtml() {
    var c = coordTxt(incLL()), t = coordTxt(CB.tapLL), row = function (lab, x, k) { return '<button class="cbcrow" data-cb="copyll" data-a="' + k + '" title="Tap to copy"><em>' + lab + '</em><b>' + E(x.dec) + '</b><span>' + E(x.ddm) + '</span></button>'; };
    return (c ? row('Incident', c, 'inc') : '<div class="cbcrow"><em>Incident</em><span>No location set</span></div>') + (t ? row('Tapped', t, 'tap') : '<div class="cbchint">Tap the map for a point\'s lat/long</div>');
  }
  function paintCoords() { var el = document.getElementById('cbCoords'); if (el) el.innerHTML = coordsHtml(); }

  // ---------- building sides: the IC places A, B, C and D (nothing is placed automatically) ----------
  var SIDES = ['A', 'B', 'C', 'D'];
  function sides() { return kv('sides', {}) || {}; }
  act.side = function (s) { CB.sel = null; CB.placing = CB.placing === 'side:' + s ? null : 'side:' + s; render(); };
  act.sidesclear = function () { if (!Object.keys(sides()).length) return; sure('Clear sides A–D?', 'Removes the side labels from the map for everyone.', 'Clear sides', function () { setKV('sides', {}); commit('Building sides cleared on the map', 'Event'); }); };
  function setSide(s, ll, moved) { var o = Object.assign({}, sides()); o[s] = { ll: ll, t: CP.now(), by: CP.me.name || '' }; setKV('sides', o); commit(moved ? null : 'Side ' + s + ' set on the map', 'Event', !!moved); }

  // ---------- incident symbols the IC places on the map ----------
  // [key, short code, name, color, group]
  // [key, code, name, color, group, shape]. Shapes follow ICS map symbols where one exists:
  // icp = square split on the diagonal; ring = letter in an open circle (Staging S, Base B, Camp C, Helibase H); solid = filled circle (Helispot H-1).
  // Symbols with no ICS standard keep the same look so the map reads as one set.
  var SYM = [
    ['icp', 'ICP', 'Incident command post', '#111111', 'Command', 'icp'], ['stg', 'S', 'Staging area', '#111111', 'Command', 'ring'], ['base', 'B', 'Incident base', '#111111', 'Command', 'ring'], ['camp', 'C', 'Camp', '#111111', 'Command', 'ring'],
    ['lz', 'H', 'Helispot / landing zone', '#111111', 'Command', 'solid'], ['acp', 'AC', 'Accountability point', '#9b6bff', 'Command', 'ring'], ['rehab', 'RH', 'Rehab', '#2FBF71', 'Command', 'ring'], ['tcp', 'TC', 'Traffic control / roadblock', '#ff8d3a', 'Command', 'sq'],
    ['entry', '▲', 'Entry point', '#2FBF71', 'Building'], ['victim', 'V', 'Victim / last seen', '#ff3b47', 'Building'], ['origin', '', 'Fire origin', '#ff3030', 'Building', 'origin'], ['exp', 'X', 'Exposure', '#ffb020', 'Building'], ['fdc', 'FDC', 'FDC / standpipe', '#ff3030', 'Building'], ['knox', 'K', 'Knox box', '#ffb020', 'Building'],
    ['riser', 'R', 'Sprinkler riser', '#ff3030', 'Building systems'], ['facp', 'FA', 'Fire alarm panel / annunciator', '#ff3030', 'Building systems'], ['elev', 'EL', 'Elevator', '#93A9C3', 'Building systems'], ['stair', 'ST', 'Stairwell', '#93A9C3', 'Building systems'], ['roof', 'RF', 'Roof access', '#2FBF71', 'Building systems'],
    ['solar', 'PV', 'Solar PV / rapid shutdown', '#ff8d3a', 'Building systems', 'tri'], ['ess', 'BAT', 'Battery storage (ESS)', '#ff8d3a', 'Building systems', 'tri'], ['gen', 'GEN', 'Generator', '#ff8d3a', 'Building systems'], ['o2', 'O2', 'Oxygen / medical gas', '#2FBF71', 'Building systems', 'tri'],
    ['ug', 'G', 'Gas shutoff / meter', '#ffd400', 'Utilities'], ['ue', 'E', 'Electric shutoff / meter', '#ff8d3a', 'Utilities'], ['uw', 'WS', 'Water shutoff', '#3fa9ff', 'Utilities'], ['wires', '!', 'Wires down', '#ff8d3a', 'Utilities', 'tri'],
    ['water', 'W', 'Water source / fill site', '#1e7bff', 'Water', 'ring'], ['dump', 'DT', 'Dump tank / draft site', '#1e7bff', 'Water', 'ring'], ['eng', 'PE', 'Supply / pump engine', '#1e7bff', 'Water', 'sq'], ['dp', 'DP', 'Drop point', '#111111', 'Water', 'sq'],
    ['haz', '!', 'Hazard', '#ff3b47', 'Hazards & EMS', 'tri'], ['triage', 'TRI', 'Triage', '#ffd400', 'Hazards & EMS'], ['treat', 'TX', 'Treatment area', '#ff3b47', 'Hazards & EMS'], ['trans', 'TR', 'Ambulance loading / transport', '#2FBF71', 'Hazards & EMS'], ['sz', 'SZ', 'Safety zone (wildland)', '#2FBF71', 'Hazards & EMS', 'ring'], ['note', '✎', 'Map note', '#93A9C3', 'Hazards & EMS']
  ];
  // circles: [key, name, color, default radius in feet]
  var ZONES = [['collapse', 'Collapse zone', '#ff3b47', 100], ['hot', 'Hot zone', '#ff3b47', 150], ['warm', 'Warm zone', '#ffb020', 300], ['cold', 'Cold zone', '#3fa9ff', 600]];
  function symDef(k) { var s = SYM.find(function (x) { return x[0] === k; }); if (s) return { k: k, code: s[1], n: s[2], c: s[3], sh: s[5] || 'chip' }; var z = ZONES.find(function (x) { return x[0] === k; }); return z ? { k: k, code: '', n: z[1], c: z[2], zone: true, r: z[3] } : { k: k, code: '?', n: 'Symbol', c: '#93A9C3' }; }
  function syms() { return AL(inc().cbSym); }
  act.sym = function (k) { CB.sel = null; CB.placing = CB.placing === 'sym:' + k ? null : 'sym:' + k; render(); };
  act.symshow = function () { CB.symOpen = !CB.symOpen; render(); };
  function placeSym(k, ll) {
    var d = symDef(k), i = inc(); i.cbSym = i.cbSym || [];
    var o = CP.addItem(i, 'cbSym', { k: k, lat: ll[0], lng: ll[1], lbl: '', r: d.zone ? d.r : 0, t: CP.now(), by: CP.me.name || '' });
    commit('Map: ' + d.n + ' placed', 'Event'); return o;
  }
  act.symedit = function (id) {
    var o = CP.byId(inc().cbSym, id); if (!o) return; var d = symDef(o.k); if (CB.map) CB.map.closePopup();
    var bg = U.modal(d.n, '<label class="f"><span>Label (shows on the map)</span><input class="in big" id="cbSyL" maxlength="40" value="' + E(o.lbl || '') + '" placeholder="e.g. Engine 1 fill site, Bravo door"></label>' + (d.zone ? '<label class="f"><span>Radius (feet)</span><input class="in big" id="cbSyR" inputmode="numeric" value="' + (+o.r || d.r) + '"></label>' : '') + '<p class="dim" style="font-size:13px">Placed ' + E(CP.fmtTime(o.t)) + (o.by ? ' by ' + E(o.by) : '') + '. Drag it on the map to move it.</p>',
      [{ label: I('trash') + 'Remove', cls: 'red', fn: function () { o.del = true; o.u = CP.now(); CP.touch(inc(), 'cbSym'); commit('Map: ' + d.n + (o.lbl ? ' (' + o.lbl + ')' : '') + ' removed', 'Event'); } }, { label: 'Cancel', cls: 'ghost' },
       { label: 'Save', cls: 'pri', fn: function (b) { o.lbl = (b.querySelector('#cbSyL').value || '').trim(); if (d.zone) { var r = +(b.querySelector('#cbSyR').value || '').replace(/[^\d.]/g, ''); if (r > 0 && r < 20000) o.r = Math.round(r); } o.u = CP.now(); CP.touch(inc(), 'cbSym'); commit(null); } }], { nofocus: true });
    return bg;
  }
  function symPanel() {
    var cur = CB.placing && CB.placing.indexOf('sym:') === 0 ? CB.placing.slice(4) : '', n = syms().length, grp = {};
    SYM.forEach(function (s) { (grp[s[4]] = grp[s[4]] || []).push(s); });
    var h = '<div class="cbh sm cbsymh"><span>Map symbols' + (n ? ' · ' + n + ' placed' : '') + '</span><button class="btn xs ghost" data-cb="symshow">' + (CB.symOpen ? 'Hide' : 'Show all') + '</button></div>';
    if (!CB.symOpen) { var quick = ['icp', 'stg', 'acp', 'rehab', 'water', 'haz']; return h + '<div class="cbsyms">' + quick.map(function (k) { var d = symDef(k); return symBtn(d, cur); }).join('') + '</div>'; }
    Object.keys(grp).forEach(function (g) { h += '<div class="cbsymg">' + E(g) + '</div><div class="cbsyms">' + grp[g].map(function (s) { return symBtn(symDef(s[0]), cur); }).join('') + '</div>'; });
    h += '<div class="cbsymg">Zones (circles)</div><div class="cbsyms">' + ZONES.map(function (z) { return symBtn(symDef(z[0]), cur); }).join('') + '</div>';
    return h;
  }
  // one icon for the palette, the map and the phone legend
  function symI(d) {
    if (window.PPSYM && !d.zone && window.PPSYM.has(d.k)) return window.PPSYM.svg(d.k, 26, d.n);
    if (d.zone) return '<i class="ics zone" style="--c:' + d.c + '"></i>';
    if (d.sh === 'icp') return '<i class="ics icp" title="Incident Command Post"></i>';
    if (d.sh === 'origin') return '<i class="ics origin" style="--c:' + d.c + '"></i>';
    return '<i class="ics ' + d.sh + '" style="--c:' + d.c + '"><b>' + E(d.code) + '</b></i>';
  }
  function symBtn(d, cur) { return '<button class="cbsymb' + (cur === d.k ? ' on' : '') + '" data-cb="sym" data-a="' + d.k + '" title="' + E(d.n) + '">' + symI(d) + '<span>' + E(d.n) + '</span></button>'; }
  function drawSyms(Ly) {
    syms().forEach(function (o) {
      var d = symDef(o.k), ll = [o.lat, o.lng]; if (o.lat == null) return;
      if (d.zone) Ly.scene.addLayer(L.circle(ll, { radius: (+o.r || d.r) * 0.3048, color: d.c, weight: 2, dashArray: o.k === 'collapse' ? '10 6' : null, fillColor: d.c, fillOpacity: o.k === 'cold' ? 0.04 : 0.1, interactive: false }));
      var mk = L.marker(ll, { draggable: !CB.ro, zIndexOffset: 700, icon: L.divIcon({ className: '', iconSize: [0, 0], html: '<div class="cbsym' + (d.zone ? ' z' : '') + (window.PPSYM && window.PPSYM.has(d.k) ? ' pp' : '') + '">' + symI(d) + (o.lbl || d.zone ? '<b class="lbl' + (o.pp ? ' ppl' : '') + '" style="--c:' + d.c + '">' + E(o.lbl || d.n + ' ' + (+o.r || d.r) + ' ft') + '</b>' : '') + '</div>' }) });
      mk.on('dragend', function (ev) { var p = ev.target.getLatLng(); o.lat = +p.lat.toFixed(6); o.lng = +p.lng.toFixed(6); o.u = CP.now(); CP.touch(inc(), 'cbSym'); commit(null, null, true); mapDraw(); });
      mk.on('click', function () { if (CB.ro) { if (o.lbl) U.toast(E(d.n + ': ' + o.lbl), 'ok'); return; } act.symedit(o.id); });
      Ly.scene.addLayer(mk);
    });
    var sd = sides(); SIDES.forEach(function (s) {
      var v = sd[s]; if (!v || !v.ll) return;
      var mk = L.marker(v.ll, { draggable: !CB.ro, zIndexOffset: 850, icon: L.divIcon({ className: '', iconSize: [22, 22], iconAnchor: [11, 11], html: '<div class="cbsideA s' + s + ' sm">' + s + '</div>' }) });
      mk.on('dragend', function (ev) { var p = ev.target.getLatLng(); setSide(s, [+p.lat.toFixed(6), +p.lng.toFixed(6)], true); mapDraw(); });
      Ly.scene.addLayer(mk);
    });
    if (CP.preplan) try { CP.preplan.draw(Ly.scene); } catch (e) { console.warn('preplan outline', e); }
  }
  function mapView() {
    var i = inc(), c = incLL(), su = CB.sel ? CP.byId(i.resources, CB.sel) : null, A0 = +kv('sideA', 180);
    var side = '<section class="cbcol cbmapside"><div class="cbscroll">' +
      (CB.placing === 'inc' ? '<div class="cbpick"><div><b>Tap the map</b> where the incident is</div><button class="btn ghost" data-cb="setloc">Cancel</button></div>' : CB.placing && CB.placing.indexOf('side:') === 0 ? '<div class="cbpick"><div><b>Tap the map</b> to place side ' + E(CB.placing.slice(5)) + '</div><button class="btn ghost" data-cb="side" data-a="' + E(CB.placing.slice(5)) + '">Cancel</button></div>' : CB.placing && CB.placing.indexOf('sym:') === 0 ? '<div class="cbpick"><div><b>Tap the map</b> to place: ' + E(symDef(CB.placing.slice(4)).n) + '</div><button class="btn ghost" data-cb="sym" data-a="' + E(CB.placing.slice(4)) + '">Done</button></div>' : su ? '<div class="cbpick"><div>Tap the map to place <b>' + E(su.name) + '</b></div><button class="btn ghost" data-cb="desel">Cancel</button></div>' : '') +
      (c ? '' : '<div class="warnbox" style="margin-bottom:8px">No incident location yet. Tap <b>Set incident location</b>, then tap the map.</div>') +
      '<div class="cbbtns"><button data-cb="setloc" class="' + (CB.placing === 'inc' ? 'on' : '') + '">' + I('pin') + (c ? 'Move incident pin' : 'Set incident location') + '</button><button data-cb="mapfit">' + I('target') + 'Fit scene</button></div>' +
      (CP.preplan ? CP.preplan.panel() : '') +
      '<div class="cbh sm cbsymh"><span>Building sides (you place them)</span>' + (Object.keys(sides()).length ? '<button class="btn xs ghost" data-cb="sidesclear">Clear</button>' : '') + '</div><div class="cbbtns c4 cbsidebtns">' + SIDES.map(function (s) { var set = !!sides()[s]; return '<button class="' + (CB.placing === 'side:' + s ? 'on' : '') + (set ? ' set' : '') + '" data-cb="side" data-a="' + s + '"><b class="cbsideA s' + s + '">' + s + '</b>' + (set ? '✓' : '') + '</button>'; }).join('') + '</div>' + symPanel() +
      '<div class="cbh sm">Hazmat / isolation</div><div class="cbbtns"><button data-cb="iso" class="' + (kv('iso', null) ? 'on' : '') + '">' + svg('hazmat') + (kv('iso', null) ? 'Zone ' + E(kv('iso').rTxt) : 'Isolation zone') + '</button><button data-cb="peac">' + svg('hazmat') + 'PEAC-WMD</button></div>' + (CB.wx && CB.wx.ok ? '<div class="cbwxrow">' + wxChip() + '</div>' : '') + '<div class="cbh sm">Show</div><div class="cbbtns"><button class="' + (CB.hide_hyd ? '' : 'on') + '" data-cb="lyr" data-a="hyd">Hydrants</button><button class="' + (CB.hide_avl ? '' : 'on') + '" data-cb="lyr" data-a="avl">Live units (CAD)</button></div>' +
      '<div class="cbh sm">' + I('truck') + 'Units · tap, then the map</div><div class="cbuw">' + (units().length ? units().map(tile).join('') : '<div class="dim cbempty">No units on the board yet.</div>') + '</div>' +
      '<div class="cbh sm">Nearest hydrants</div>' + (!c ? '<div class="dim cbempty">Set the incident location first.</div>' : !CB.hyd ? '<div class="dim cbempty">' + (A.status === 'on' ? 'Loading…' : 'Sign in to see hydrants.') + '</div>' : !CB.hyd.length ? '<div class="dim cbempty">No hydrants within about 1,000 yards. Plan for tanker water supply.</div>' :
        CB.hyd.slice(0, 5).map(function (h) { return '<div class="cbrow2' + (h.out ? ' bad' : '') + '"><b>' + Math.round(h.ft) + ' ft</b><span>' + E(h.name) + (h.psi ? ' · ' + h.psi + ' psi' : '') + (h.out ? ' · OUT OF SERVICE' : '') + '</span></div>'; }).join('')) +
      '<div class="cbh sm">Live fire & EMS units (CAD)</div>' + (A.status !== 'on' ? '<div class="dim cbempty">Sign in to see live unit locations.</div>' : !CB.avl ? '<div class="dim cbempty">Loading…</div>' :
        CB.avl.filter(function (v) { return v.mi != null && v.mi < 25; }).sort(function (a, b) { return a.mi - b.mi; }).slice(0, 14).map(function (v) { var on = units().some(function (r) { return norm(r.name) === norm(v.id); }); return '<div class="cbrow2' + (v.stale ? ' stale' : '') + '"><b>' + E(v.id) + '</b><span>' + E(v.st.toLowerCase()) + ' · ' + v.mi.toFixed(1) + ' mi' + (v.stale ? ' · old position' : '') + '</span>' + (on ? '<em>on board</em>' : '<button class="btn xs" data-cb="avladd" data-a="' + E(v.id) + '">+ Add</button>') + '</div>'; }).join('') || '<div class="dim cbempty">No fire or EMS units reporting a location.</div>') +
      '</div></section>';
    return '<div class="cbmapv">' + side + '<div class="cbmaphost" id="cbMapHost"></div></div>';
  }
  async function loadHyd() {
    var c = incLL(); if (!c || A.status !== 'on') return; var key = c.join(','); if (CB.hydFor === key) return; CB.hydFor = key;
    try {
      var d = 0.01, f = await A.query(HYD, '1=1', { geom: true, fields: 'Location_Name,Location,Static_Pressure,Operational_Status,Authority,Icon_Color', n: 300, extra: { geometry: JSON.stringify({ xmin: c[1] - d * 1.25, ymin: c[0] - d, xmax: c[1] + d * 1.25, ymax: c[0] + d, spatialReference: { wkid: 4326 } }), geometryType: 'esriGeometryEnvelope', inSR: 4326, spatialRel: 'esriSpatialRelIntersects' } });
      CB.hyd = f.filter(function (x) { return x.geometry; }).map(function (x) { var a = x.attributes, ll = [x.geometry.y, x.geometry.x]; return { ll: ll, name: a.Location_Name || 'Hydrant', where: a.Location || '', psi: a.Static_Pressure, out: a.Operational_Status && !/INUSE|IN USE|ACTIVE/i.test(a.Operational_Status), st: a.Operational_Status || '', auth: a.Authority || '', ft: miles(c, ll) * 5280 }; }).sort(function (a, b) { return a.ft - b.ft; });
    } catch (e) { CB.hyd = []; CB.hydFor = null; console.warn('hydrants', e); }
    if (CB.tab === 'map' || (CB.ptab === 'map' && document.querySelector('.cbpc'))) render();
  }
  function mapMount() {
    var host = document.getElementById('cbMapHost'); if (!host) return;
    if (!window.L || !CP.map) { host.innerHTML = '<div class="empty" style="padding:30px">The map needs a connection the first time it opens.</div>'; return; }
    var i = inc(), c = incLL();
    if (!CB.mapEl) {
      CB.mapEl = document.createElement('div'); CB.mapEl.className = 'cbmapel'; host.appendChild(CB.mapEl);
      var m = CB.map = CP.map.create(CB.mapEl, { center: c, zoom: c ? 18 : null });
      var zc = function () { CB.mapEl.classList.toggle('ppzhi', m.getZoom() >= 20); }; m.on('zoomend', zc); setTimeout(zc, 0);
      try { var bm = m._cpBase; Object.keys(bm).forEach(function (k) { if (m.hasLayer(bm[k])) m.removeLayer(bm[k]); }); bm.Imagery.addTo(m); } catch (e) {}
      CB.lyr = { hyd: L.layerGroup().addTo(m), avl: L.layerGroup().addTo(m), scene: L.layerGroup().addTo(m), units: L.layerGroup().addTo(m) };
      m.on('click', mapClick); CB.mapInc = i.id; CB.mapC = c ? c.join() : '';
    } else host.appendChild(CB.mapEl);
    if (CB.mapInc !== i.id || (c && CB.mapC !== c.join())) { CB.mapInc = i.id; CB.mapC = c ? c.join() : ''; if (c) CB.map.setView(c, 18); CB.roFit = false; }
    if (CB.ro && !CB.roFit) { CB.roFit = true; setTimeout(act.mapfit, 120); } // phone: open showing everything that is placed
    CB.mapEl.classList.toggle('placing', !!(CB.placing || CB.sel));
    setTimeout(function () { CB.map.invalidateSize(); }, 40);
    if (!c && !CB.ro && i.location.desc && navigator.onLine && !(CB.geoTried || {})[i.id]) { CB.geoTried = CB.geoTried || {}; CB.geoTried[i.id] = 1; geocode(i.location.desc).then(function (g) { if (!g || !inc() || inc().id !== i.id || incLL()) return; i.location.lat = g.ll[0]; i.location.lng = g.ll[1]; CP.touch(i, 'location'); CB.hyd = null; CB.hydFor = null; commit('Incident located from the address (' + g.ll[0].toFixed(5) + ', ' + g.ll[1].toFixed(5) + ')', 'Event'); }).catch(function () {}); }
    if (!host.querySelector('#cbCoords')) { var cc = document.createElement('div'); cc.id = 'cbCoords'; cc.className = 'cbcoords'; host.appendChild(cc); } paintCoords();
    mapDraw(); loadHyd(); if (!CB.avl || Date.now() - (CB.avlT || 0) > 15000) loadAvl().then(function (ok) { if (ok && (CB.tab === 'map' || (CB.ptab === 'map' && document.querySelector('.cbpc')))) render(); });
  }
  function mapClick(e) {
    if (!inc()) return;
    if (CB.ro) { CB.tapLL = [+e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6)]; paintCoords(); return; }
    var p = [+e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6)], i = inc();
    if (!CB.placing && !CB.sel) { CB.tapLL = p; paintCoords(); if (CB.tapMk) CB.tapMk.remove(); CB.tapMk = L.circleMarker(p, { radius: 7, color: '#FDB833', weight: 3, fillOpacity: 0 }).addTo(CB.map); return; }
    if (CB.placing && CB.placing.indexOf('side:') === 0) { var sd = CB.placing.slice(5); CB.placing = null; setSide(sd, p); return; }
    if (CB.placing && CB.placing.indexOf('sym:') === 0) { var sk = CB.placing.slice(4); placeSym(sk, p); if (symDef(sk).zone || /^(icp|stg|acp|rehab|lz)$/.test(sk)) { CB.placing = null; render(); } return; }
    if (CB.placing === 'inc') { i.location.lat = p[0]; i.location.lng = p[1]; CP.touch(i, 'location'); CB.placing = null; CB.hyd = null; CB.hydFor = null; commit('Incident location set on the map', 'Event'); return; }
    if (CB.sel) { var r = CP.byId(i.resources, CB.sel); CB.sel = null; if (r) { r.lat = p[0]; r.lng = p[1]; r.u = CP.now(); CP.touch(i, 'resources'); } commit(null); }
  }
  function mapDraw() {
    if (!CB.map || !inc()) return; var i = inc(), Ly = CB.lyr, c = incLL();
    Ly.scene.clearLayers(); Ly.units.clearLayers(); Ly.avl.clearLayers(); Ly.hyd.clearLayers();
    if (c) {
      Ly.scene.addLayer(L.marker(c, { icon: CP.map.pinIcon('#FDB833', '★', 34), zIndexOffset: 900, interactive: false }));
      var iz = kv('iso', null); if (iz && iz.r) { Ly.scene.addLayer(L.circle(c, { radius: iz.r, color: '#ff3b47', weight: 2, dashArray: '8 6', fillColor: '#ff3b47', fillOpacity: 0.08, interactive: false })); if (iz.p && CB.wx && CB.wx.ok && CB.wx.dir != null) { var dw = CB.wx.dir + 180, pts = [offset(c, dw - 30, iz.r)]; for (var a = -30; a <= 30; a += 5) pts.push(offset(c, dw + a, iz.r + iz.p)); pts.push(offset(c, dw + 30, iz.r)); Ly.scene.addLayer(L.polygon(pts, { color: '#ffb020', weight: 2, dashArray: '4 6', fillColor: '#ffb020', fillOpacity: 0.12, interactive: false })); } }
      if (CB.wx && CB.wx.ok && CB.wx.dir != null) Ly.scene.addLayer(L.marker(offset(c, CB.wx.dir, 70), { interactive: false, icon: L.divIcon({ className: '', iconSize: [0, 0], html: '<div class="cbwind" style="--r:' + (CB.wx.dir + 180) + 'deg"><i>➤</i><b>' + E(compass(CB.wx.dir)) + ' ' + Math.round(CB.wx.mph || 0) + '</b></div>' }) }));
    }
    drawSyms(Ly);
    if (!CB.hide_hyd) (CB.hyd || []).forEach(function (h) { Ly.hyd.addLayer(L.marker(h.ll, { icon: L.divIcon({ className: '', iconSize: [18, 18], iconAnchor: [9, 9], html: '<div class="cbhyd' + (h.out ? ' out' : '') + '">H</div>' }) }).bindPopup('<b>' + E(h.name) + '</b><br>' + E(h.where) + '<br>' + Math.round(h.ft) + ' ft from the incident' + (h.psi ? '<br>Static ' + h.psi + ' psi' : '') + '<br>' + E(h.st) + (h.auth ? ' · ' + E(h.auth) : ''))); });
    var board = {}; units().forEach(function (r) { board[norm(r.name)] = r; });
    if (!CB.hide_avl) (CB.avl || []).forEach(function (v) {
      var r = board[norm(v.id)], cls = /ARRIV|SCENE/i.test(v.st) ? 'os' : /ENROUTE|EN ROUTE|RESPOND|DISPATCH/i.test(v.st) ? 'er' : 'av';
      if (!r && cls === 'av' && v.mi != null && v.mi > 8) return;
      Ly.avl.addLayer(L.marker(v.ll, { zIndexOffset: 500, icon: L.divIcon({ className: '', iconSize: [0, 0], html: '<div class="cbavl ' + cls + (v.stale ? ' stale' : '') + (r ? ' mine' : '') + '">' + E(v.id) + '</div>' }) }).bindPopup('<b>' + E(v.id) + '</b> · ' + E(v.type) + '<br>' + E(v.st) + (v.cfs && v.cfs !== '0' ? ' · call ' + E(v.cfs) : '') + (v.mi != null ? '<br>' + v.mi.toFixed(1) + ' mi from the incident' : '') + '<br>Position ' + (v.t ? E(CP.fmtTime(new Date(v.t).toISOString())) : 'unknown') + ' (CAD)' + (r ? '' : '<br><button class="btn xs" data-cb="avladd" data-a="' + E(v.id) + '">+ Add to board</button>')));
    });
    units().forEach(function (r) {
      if (r.lat == null || r.lat === '') return; var lk = unitLook(r), a = r.assign && CP.byId(i.assignments, r.assign), wm = workMin(r);
      var mk = L.marker([r.lat, r.lng], { draggable: !CB.ro, zIndexOffset: 800, icon: L.divIcon({ className: '', iconSize: [0, 0], html: '<div class="cbmu ' + lk[1] + (CB.sel === r.id ? ' sel' : '') + (wm >= wkMax() ? ' wkover' : wm >= wkWarn() ? ' wkwarn' : '') + '">' + svg(lk[0]) + '<b>' + E(r.name) + '</b>' + (a ? '<i>' + E(aName(a)) + '</i>' : '') + '</div>' }) });
      mk.on('dragend', function (ev) { var p = ev.target.getLatLng(); r.lat = +p.lat.toFixed(6); r.lng = +p.lng.toFixed(6); r.u = CP.now(); CP.touch(inc(), 'resources'); commit(null, null, true); });
      mk.on('click', function () { if (!CB.ro) act.unit(r.id); });
      Ly.units.addLayer(mk);
    });
  }

  // =================== whiteboard (several pages) ===================
  // Each page is { id, n (name), bg: 'blank' | 'grid' | 'bldg' | 'road' }. Strokes carry pg (page id); strokes with no pg
  // belong to the first page ('p1'), so boards drawn before pages existed still open on page 1.
  var WBW = 2000, WBC = [['#ff3030', 'Red'], ['#f2f2f2', 'White'], ['#FDB833', 'Yellow'], ['#5aa9ff', 'Blue'], ['#3ddc84', 'Green']], WBS = [[4, 'Fine'], [8, 'Medium'], [16, 'Thick']];
  var WBBG = [['blank', 'Blank'], ['grid', 'Grid'], ['bldg', 'Building (sides A–D)'], ['road', 'Roadway']];
  CB.wbColor = CB.wbColor || '#ff3030'; CB.wbSize = CB.wbSize || 8; CB.wbTool = CB.wbTool || 'pen';
  var SCR = 'bcem.cb.scratch.v1';
  function wbDoc() { if (inc()) return inc(); if (!CB.scratch) { try { CB.scratch = JSON.parse(localStorage.getItem(SCR) || 'null'); } catch (e) {} CB.scratch = CB.scratch || { cbDraw: [] }; } return CB.scratch; }
  function wbSave(text, key) {
    if (inc()) { CP.touch(inc(), key || 'cbDraw'); commit(text || null, 'Event', true); }
    else { var d = wbDoc(); d.cbDraw = AL(d.cbDraw); d.cbPages = AL(d.cbPages); try { localStorage.setItem(SCR, JSON.stringify(CB.scratch)); } catch (e) { storeFull(); } }
  }
  function pages() { var d = wbDoc(), p = AL(d.cbPages); return p.length ? p : [{ id: 'p1', n: 'Page 1', bg: 'blank' }]; }
  function ensurePages() { var d = wbDoc(); d.cbPages = d.cbPages || []; if (!AL(d.cbPages).length) { var o = d.cbPages.find(function (x) { return x.id === 'p1'; }); if (o) { o.del = false; o.u = CP.now(); } else d.cbPages.push({ id: 'p1', n: 'Page 1', bg: 'blank', u: CP.now() }); } return d.cbPages; }
  function curPage() { var p = pages(); return p.find(function (x) { return x.id === CB.wbPage; }) || p[0]; }
  function pageOf(st) { return st.pg || 'p1'; }
  function allStrokes() { return AL(wbDoc().cbDraw); }
  function strokes(pid) { pid = pid || curPage().id; var first = pages()[0].id; return allStrokes().filter(function (s) { var g = pageOf(s); return g === pid || (pid === first && !pages().some(function (p) { return p.id === g; })); }); }
  act.wbc = function (c) { CB.wbColor = c; CB.wbTool = 'pen'; wbBar(); };
  act.wbs = function (s) { CB.wbSize = +s; CB.wbTool = 'pen'; wbBar(); };
  act.wbt = function (t) { CB.wbTool = t; wbBar(); };
  act.wbundo = function () { var me = CP.me.name || '', s = strokes(), last = null; for (var k = s.length - 1; k >= 0; k--) { if (!me || s[k].by === me) { last = s[k]; break; } } if (!last) return; last.del = true; last.u = CP.now(); wbSave(); wbDraw(); };
  act.wbclear = function () { if (!strokes().length) return; var pg = curPage(); sure('Clear "' + pg.n + '"?', inc() ? 'Erases everything on this page for everyone. Other pages are not touched.' : 'Erases this scratch page.', 'Clear page', function () { strokes().forEach(function (s) { s.del = true; s.u = CP.now(); }); wbSave(inc() ? 'Whiteboard page cleared: ' + pg.n : null); wbDraw(); }); };
  act.wbpg = function (id) { CB.wbPage = id; wbBar(); wbDraw(); };
  act.wbstep = function (d) { var p = pages(), k = p.indexOf(curPage()); k = (k + (+d) + p.length) % p.length; act.wbpg(p[k].id); };
  act.wbadd = function () {
    var bg = U.modal('New whiteboard page', '<label class="f"><span>Page name</span><input class="in big" id="cbPgN" value="Page ' + (pages().length + 1) + '"></label><div class="cbh sm">Background</div>' + chips('bg', WBBG.map(function (b) { return b[1]; })) , [{ label: 'Cancel', cls: 'ghost' }, { label: 'Add page', cls: 'pri', fn: function (b) {
      var n = (b.querySelector('#cbPgN').value || '').trim() || 'Page ' + (pages().length + 1), lab = chipVal(b, 'bg')[0], k = (WBBG.find(function (x) { return x[1] === lab; }) || WBBG[0])[0];
      var d = wbDoc(); ensurePages(); var pg = { id: CP.uid(), n: n.slice(0, 30), bg: k, u: CP.now() }; d.cbPages.push(pg); CB.wbPage = pg.id; wbSave(inc() ? 'Whiteboard page added: ' + pg.n : null, 'cbPages'); wbBar(); wbDraw(); } }], { nofocus: true });
    chipWire(bg); var f = bg.querySelector('[data-chip]'); if (f) f.classList.add('on');
  };
  act.wbpgmenu = function () {
    var pg = curPage(), only = pages().length < 2;
    var bg = U.modal('Page: ' + pg.n, '<label class="f"><span>Page name</span><input class="in big" id="cbPgN" value="' + E(pg.n) + '"></label><div class="cbh sm">Background</div>' + chips('bg', WBBG.map(function (b) { return b[1]; })) + (only ? '' : '<button class="btn red" style="margin-top:14px;width:100%" data-del="1">' + I('trash') + 'Delete this page</button>'),
      [{ label: 'Cancel', cls: 'ghost' }, { label: 'Save', cls: 'pri', fn: function (b) { var d = wbDoc(); ensurePages(); var p = CP.byId(d.cbPages, pg.id); if (!p) return; var lab = chipVal(b, 'bg')[0]; p.n = ((b.querySelector('#cbPgN').value || '').trim() || p.n).slice(0, 30); p.bg = (WBBG.find(function (x) { return x[1] === lab; }) || [p.bg])[0]; p.u = CP.now(); wbSave(null, 'cbPages'); wbBar(); wbDraw(); } }], { nofocus: true });
    chipWire(bg); bg.querySelectorAll('[data-chip]').forEach(function (c) { if (c.dataset.chip === (WBBG.find(function (x) { return x[0] === (pg.bg || 'blank'); }) || WBBG[0])[1]) c.classList.add('on'); });
    bg.addEventListener('click', function (e) { if (!e.target.closest('[data-del]')) return; e.preventDefault(); U.closeModal(); sure('Delete "' + pg.n + '"?', 'Removes the page and everything drawn on it' + (inc() ? ' for everyone' : '') + '.', 'Delete page', function () {
      var d = wbDoc(); ensurePages(); var ss = strokes(pg.id), p = CP.byId(d.cbPages, pg.id); ss.forEach(function (s) { s.del = true; s.u = CP.now(); }); if (p) { p.del = true; p.u = CP.now(); }
      CB.wbPage = null; if (inc()) CP.touch(inc(), 'cbDraw'); wbSave(inc() ? 'Whiteboard page deleted: ' + pg.n : null, 'cbPages'); wbBar(); wbDraw(); }); });
  };
  // bring scratch pages (drawn before the incident existed) into the incident
  function scratchLeft() { if (!inc()) return 0; var s = null; try { s = JSON.parse(localStorage.getItem(SCR) || 'null'); } catch (e) {} return s ? AL(s.cbDraw).length : 0; }
  act.wbimport = function () {
    var s = null; try { s = JSON.parse(localStorage.getItem(SCR) || 'null'); } catch (e) {} if (!s || !AL(s.cbDraw).length) return;
    var i = inc(), sp = AL(s.cbPages); if (!sp.length) sp = [{ id: 'p1', n: 'Page 1', bg: 'blank' }]; ensurePages(); i.cbDraw = i.cbDraw || [];
    var map = {}; sp.forEach(function (p) { if (!AL(s.cbDraw).some(function (x) { return pageOf(x) === p.id; })) return; var np = { id: CP.uid(), n: ('Scratch: ' + p.n).slice(0, 30), bg: p.bg || 'blank', u: CP.now() }; map[p.id] = np.id; i.cbPages.push(np); });
    AL(s.cbDraw).forEach(function (x) { var pg = map[pageOf(x)]; if (pg) i.cbDraw.push({ id: CP.uid(), c: x.c, w: x.w, p: x.p, pg: pg, by: x.by || CP.me.name || '', u: CP.now() }); });
    CB.wbPage = map[sp[0].id] || CB.wbPage; CB.scratch = null; localStorage.removeItem(SCR); CP.touch(i, 'cbPages'); wbSave('Scratch whiteboard pages added to the incident'); wbBar(); wbDraw(); U.toast('Scratch pages added', 'ok');
  };
  function wbBarHtml() {
    var cp = curPage(), pgs = pages(), sl = scratchLeft();
    if (CB.ro) return '<div class="cbwbpages">' + pgs.map(function (p, k) { var n = strokes(p.id).length; return '<button class="pg' + (p.id === cp.id ? ' on' : '') + '" data-cb="wbpg" data-a="' + E(p.id) + '"><b>' + (k + 1) + '</b>' + E(p.n) + (n ? '<i>' + n + '</i>' : '') + '</button>'; }).join('') + '</div>';
    return '<div class="cbwbpages">' + (pgs.length > 1 ? '<button class="tl ar" data-cb="wbstep" data-a="-1" title="Previous page">‹</button>' : '') + pgs.map(function (p, k) { var n = strokes(p.id).length; return '<button class="pg' + (p.id === cp.id ? ' on' : '') + '" data-cb="' + (p.id === cp.id ? 'wbpgmenu' : 'wbpg') + '" data-a="' + E(p.id) + '" title="' + (p.id === cp.id ? 'Rename, background or delete' : 'Open page') + '"><b>' + (k + 1) + '</b>' + E(p.n) + (n ? '<i>' + n + '</i>' : '') + (p.id === cp.id ? '<em>⋯</em>' : '') + '</button>'; }).join('') + (pgs.length > 1 ? '<button class="tl ar" data-cb="wbstep" data-a="1" title="Next page">›</button>' : '') + '<button class="tl add" data-cb="wbadd">' + I('plus') + 'Page</button>' + (sl ? '<button class="tl" data-cb="wbimport" title="Pages drawn on this tablet before the incident started">' + I('down') + 'Add scratch (' + sl + ')</button>' : '') + '</div>' +
      '<div class="cbwbtools">' + WBC.map(function (c) { return '<button class="sw' + (CB.wbTool === 'pen' && CB.wbColor === c[0] ? ' on' : '') + '" data-cb="wbc" data-a="' + c[0] + '" title="' + c[1] + '"><i style="background:' + c[0] + '"></i></button>'; }).join('') + '<span class="sep"></span>' +
      WBS.map(function (s) { return '<button class="sz' + (CB.wbSize === s[0] ? ' on' : '') + '" data-cb="wbs" data-a="' + s[0] + '" title="' + s[1] + '"><i style="width:' + (s[0] + 4) + 'px;height:' + (s[0] + 4) + 'px;background:' + CB.wbColor + '"></i></button>'; }).join('') + '<span class="sep"></span>' +
      '<button class="tl' + (CB.wbTool === 'pen' ? ' on' : '') + '" data-cb="wbt" data-a="pen">' + svg('pen') + 'Pen</button><button class="tl' + (CB.wbTool === 'erase' ? ' on' : '') + '" data-cb="wbt" data-a="erase">' + svg('eraser') + 'Eraser</button><span class="sp"></span><button class="tl" data-cb="wbundo">' + I('refresh') + 'Undo</button><button class="tl" data-cb="wbclear">' + I('trash') + 'Clear page</button></div>';
  }
  function wbBar() { var b = document.getElementById('cbWbBar'); if (b) b.innerHTML = wbBarHtml(); }
  function wbView() { return '<div class="cbwb"><div class="cbwbbar" id="cbWbBar">' + wbBarHtml() + '</div><div class="cbwbhost" id="cbWbHost"></div></div>'; }
  function wbPt(e) { var r = CB.wb.getBoundingClientRect(), s = WBW / r.width; return [Math.round((e.clientX - r.left) * s), Math.round((e.clientY - r.top) * s)]; }
  function wbCtx() { var c = CB.wb, x = c.getContext('2d'), s = c.width / WBW; x.setTransform(s, 0, 0, s, 0, 0); x.lineCap = 'round'; x.lineJoin = 'round'; return x; }
  function pts(st) { return typeof st.p === 'string' ? st.p.split(' ').map(function (q) { return q.split(',').map(Number); }) : st.p; }
  function drawStroke(x, st) { var ps = pts(st); if (!ps.length) return; x.strokeStyle = st.c; x.lineWidth = st.w; x.beginPath(); x.moveTo(ps[0][0], ps[0][1]); if (ps.length === 1) x.lineTo(ps[0][0] + 0.5, ps[0][1] + 0.5); for (var k = 1; k < ps.length; k++) { if (k < ps.length - 1) { var mx = (ps[k][0] + ps[k + 1][0]) / 2, my = (ps[k][1] + ps[k + 1][1]) / 2; x.quadraticCurveTo(ps[k][0], ps[k][1], mx, my); } else x.lineTo(ps[k][0], ps[k][1]); } x.stroke(); }
  // page background, drawn in board units (2000 wide, h tall)
  function paintBg(x, kind, h) {
    if (!kind || kind === 'blank') return;
    x.save(); x.lineCap = 'butt';
    if (kind === 'grid') { x.strokeStyle = 'rgba(160,190,230,.10)'; x.lineWidth = 2; for (var gx = 100; gx < WBW; gx += 100) { x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, h); x.stroke(); } for (var gy = 100; gy < h; gy += 100) { x.beginPath(); x.moveTo(0, gy); x.lineTo(WBW, gy); x.stroke(); } }
    if (kind === 'bldg') {
      var bw = 900, bh = Math.min(h * 0.5, 700), bx = (WBW - bw) / 2, by = (h - bh) / 2;
      x.strokeStyle = 'rgba(200,215,235,.35)'; x.lineWidth = 6; x.setLineDash([]); x.strokeRect(bx, by, bw, bh);
      x.strokeStyle = 'rgba(160,190,230,.10)'; x.lineWidth = 3; x.setLineDash([18, 16]); x.beginPath(); x.moveTo(bx + bw / 2, by); x.lineTo(bx + bw / 2, by + bh); x.moveTo(bx, by + bh / 2); x.lineTo(bx + bw, by + bh / 2); x.stroke(); x.setLineDash([]);
      x.fillStyle = 'rgba(253,184,51,.55)'; x.font = '800 54px "Barlow Condensed",Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('A · STREET', WBW / 2, by + bh + 60); x.fillText('C', WBW / 2, by - 50); x.fillText('B', bx - 60, by + bh / 2); x.fillText('D', bx + bw + 60, by + bh / 2);
      x.font = '700 34px "Barlow Condensed",Arial'; x.fillStyle = 'rgba(200,215,235,.28)'; ['1', '2', '3', '4'].forEach(function (q, k) { x.fillText(q, bx + bw * (k % 2 ? 0.75 : 0.25), by + bh * (k < 2 ? 0.25 : 0.75)); });
    }
    if (kind === 'road') {
      var cy = h / 2, lw = 140; x.fillStyle = 'rgba(160,190,230,.06)'; x.fillRect(0, cy - lw * 2, WBW, lw * 4);
      x.strokeStyle = 'rgba(200,215,235,.35)'; x.lineWidth = 6; [cy - lw * 2, cy + lw * 2].forEach(function (y) { x.beginPath(); x.moveTo(0, y); x.lineTo(WBW, y); x.stroke(); });
      x.strokeStyle = 'rgba(253,184,51,.45)'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, cy - 6); x.lineTo(WBW, cy - 6); x.moveTo(0, cy + 6); x.lineTo(WBW, cy + 6); x.stroke();
      x.strokeStyle = 'rgba(200,215,235,.25)'; x.lineWidth = 4; x.setLineDash([40, 40]); [cy - lw, cy + lw].forEach(function (y) { x.beginPath(); x.moveTo(0, y); x.lineTo(WBW, y); x.stroke(); }); x.setLineDash([]);
      x.fillStyle = 'rgba(253,184,51,.5)'; x.font = '800 40px "Barlow Condensed",Arial'; x.textAlign = 'left'; x.fillText('◀ Direction of travel', 40, cy - lw * 2 - 30); x.textAlign = 'right'; x.fillText('Direction of travel ▶', WBW - 40, cy + lw * 2 + 50);
    }
    x.restore();
  }
  function wbBg(x, w, h) { x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#080b10'; x.fillRect(0, 0, w, h); x.restore(); }
  function wbDraw() { var c = CB.wb; if (!c || !c.width) return; var x = c.getContext('2d'); wbBg(x, c.width, c.height); x = wbCtx(); paintBg(x, curPage().bg, c.height / (c.width / WBW)); strokes().forEach(function (s) { drawStroke(x, s); }); }
  function wbSize() { var c = CB.wb, h = c.parentNode; if (!h) return; var dpr = Math.min(window.devicePixelRatio || 1, 2), w = h.clientWidth, hh = h.clientHeight; c.width = Math.round(w * dpr); c.height = Math.round(hh * dpr); c.style.width = w + 'px'; c.style.height = hh + 'px'; }
  function eraseAt(p) { var hit = false, rad = 24; strokes().forEach(function (s) { if (pts(s).some(function (q) { return Math.abs(q[0] - p[0]) < rad && Math.abs(q[1] - p[1]) < rad; })) { s.del = true; s.u = CP.now(); hit = true; } }); if (hit) { CB.erased = true; wbDraw(); } }
  // drop points that add nothing to the line (keeps saved boards small on the tablet and in ArcGIS)
  function simplify(ps, eps) {
    if (ps.length < 3) return ps;
    var keep = new Uint8Array(ps.length); keep[0] = keep[ps.length - 1] = 1; var st = [[0, ps.length - 1]];
    while (st.length) { var r = st.pop(), a = ps[r[0]], b = ps[r[1]], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, best = -1, bi = -1;
      for (var k = r[0] + 1; k < r[1]; k++) { var p = ps[k], t = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0, ex = a[0] + t * dx - p[0], ey = a[1] + t * dy - p[1], d = ex * ex + ey * ey; if (d > best) { best = d; bi = k; } }
      if (best > eps * eps) { keep[bi] = 1; st.push([r[0], bi], [bi, r[1]]); } }
    return ps.filter(function (p, k) { return keep[k]; });
  }
  function wbMount() {
    var host = document.getElementById('cbWbHost'); if (!host) return;
    if (!CB.wb) {
      var c = CB.wb = document.createElement('canvas'); c.className = 'cbwbc'; var cur = null, penSeen = false;
      c.addEventListener('pointerdown', function (e) {
        if (CB.ro) return; // phone view: look, don't draw
        if (e.pointerType === 'pen') penSeen = true; else if (penSeen && e.pointerType === 'touch') return; // palm rejection once a pencil is used
        if (cur && !cur.erase) return; // one line at a time (a second finger does not start a new line)
        e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch (x) {} var p = wbPt(e); CB.drawing = true;
        if (CB.wbTool === 'erase') { cur = { erase: true, pid: e.pointerId }; eraseAt(p); return; }
        cur = { id: CP.uid(), pid: e.pointerId, pg: curPage().id, c: CB.wbColor, w: CB.wbSize, pts: [p], last: p }; var x = wbCtx(); x.fillStyle = cur.c; x.beginPath(); x.arc(p[0], p[1], cur.w / 2, 0, 7); x.fill();
      });
      c.addEventListener('pointermove', function (e) {
        if (!cur || e.pointerId !== cur.pid) return; e.preventDefault(); var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; if (!evs.length) evs = [e];
        evs.forEach(function (ev) { var p = wbPt(ev); if (cur.erase) { eraseAt(p); return; } var l = cur.last; if (Math.abs(p[0] - l[0]) + Math.abs(p[1] - l[1]) < 3) return; var x = wbCtx(); x.strokeStyle = cur.c; x.lineWidth = cur.w; x.beginPath(); x.moveTo(l[0], l[1]); x.lineTo(p[0], p[1]); x.stroke(); cur.pts.push(p); cur.last = p; });
      });
      var end = function (e) {
        if (!cur || (e && e.pointerId != null && cur.pid != null && e.pointerId !== cur.pid)) return; var s = cur; cur = null; CB.drawing = false;
        if (s.erase) { if (CB.erased) { CB.erased = false; wbSave(); } return; }
        var dd = wbDoc(); dd.cbDraw = dd.cbDraw || []; if (s.pg !== 'p1' || AL(dd.cbPages).length) ensurePages();
        dd.cbDraw.push({ id: s.id, c: s.c, w: s.w, pg: s.pg, p: simplify(s.pts, 1.5).map(function (q) { return q[0] + ',' + q[1]; }).join(' '), by: CP.me.name || '', u: CP.now() });
        wbSave(); wbDraw(); wbBar();
      };
      c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end); c.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') end(e); });
      window.addEventListener('resize', function () { if (CB.wb && CB.wb.parentNode) { wbSize(); wbDraw(); } });
    }
    host.appendChild(CB.wb); wbSize(); wbDraw();
  }
  // whiteboard pages as images for the report: [{ n, url }]
  function wbImages() {
    return pages().map(function (pg) {
      var s = strokes(pg.id); if (!s.length) return null;
      var maxY = 0; s.forEach(function (st) { pts(st).forEach(function (q) { if (q[1] > maxY) maxY = q[1]; }); });
      var w = 1000, sc = w / WBW, h = Math.max(400, Math.min(2000, Math.round((maxY + 40) * sc))), c = document.createElement('canvas'); c.width = w; c.height = h;
      var x = c.getContext('2d'); x.fillStyle = '#080b10'; x.fillRect(0, 0, w, h); x.setTransform(sc, 0, 0, sc, 0, 0); x.lineCap = 'round'; x.lineJoin = 'round'; paintBg(x, pg.bg, h / sc); s.forEach(function (st) { drawStroke(x, st); });
      return { n: pg.n, url: c.toDataURL('image/png') };
    }).filter(Boolean);
  }

  act.signin = function () { A.signIn(); };
  act.pp = function (a) { return CP.preplan ? CP.preplan.act(a) : null; };
  act.copyll = function (k) { var x = coordTxt(k === 'tap' ? CB.tapLL : incLL()); if (!x) return; var t = x.dec + ' (' + x.ddm + ')'; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { U.toast('Copied ' + E(t), 'ok'); }, function () { U.toast(E(t), 'ok', 8000); }); };
  // switching tabs drops a half-finished pick (a unit or a pin waiting for a map tap), unless the unit sheet asked for the map
  act.ptab = function (t, keep) { if (keep !== true) { CB.sel = null; CB.placing = null; } CB.ptab = t; window.scrollTo(0, 0); render(); };
  act.cadtoggle = function () { var on = !cadPref(); CP.store.setPref('cbCad', on ? 'on' : 'off'); CB.cadHealth = null; CB.cad = on ? undefined : []; CB.avl = on ? CB.avl : []; if (on && inc()) U.toast('CAD on', 'ok'); render(); if (!inc() || on) loadLists().then(render); };
  act.local = function () { CB.localOk = true; CP.store.setPref('cbLocal', 1); CB.list = localBoards(); CB.cad = []; render(); };
  act.tpl = function (k) { CB.tpl = k; if (!CB.call || CB.call[2] !== k) CB.call = CALLS.find(function (c) { return c[0] === TPL_CALL[k]; }) || null; CB.addr = (document.getElementById('cbAddr') || {}).value || CB.addr; render(); };
  act.cad = function (id) { var c = (CB.cad || []).find(function (x) { return x.callid === id; }); CB.cadPick = c; CB.addr = c.addr; var ct = callFor(c.type); if (ct) { CB.call = ct; CB.tpl = ct[2]; return render(); } if (/alarm/i.test(c.type + ' ' + c.cat)) CB.tpl = 'alarm'; else if (/struct|resid|commerc|building|house/i.test(c.type)) CB.tpl = 'structure'; else if (/mci|mass casualty|multiple patient/i.test(c.type + ' ' + c.cat)) CB.tpl = 'mci'; else if (/accident|mva|collision|crash|wreck|mvc/i.test(c.type + ' ' + c.cat)) CB.tpl = 'mva'; else if (/vehicle fire|car fire/i.test(c.type)) CB.tpl = 'vehicle'; else if (/brush|woods|grass|wild/i.test(c.type)) CB.tpl = 'brush'; render(); };
  act.start = function () { CB.ptab = 'list'; startBoard().then(function () { window.scrollTo(0, 0); }).catch(function (e) { U.toast(E(e.message), 'err'); }); };
  act.open = function (k) { openBoard(k); };
  act.mode = function (m) { if (setFor(kv('tpl', 'other')) === SETS.fire) return setMode(m); setKV('mode', m); commit('Phase: ' + m.toUpperCase(), 'Decision'); };
  act.cond = function (c) { setKV('cond', c); if (c === 'Working fire') workingFireNotes(); if (c === 'Working fire' && kv('tpl') === 'alarm') return upgrade(); commit('Conditions: ' + c, 'Event'); };
  act.unit = function (id, el) {
    // with a unit picked, tapping any unit inside another division/group assigns to that division/group
    if (CB.sel && CB.sel !== id && el && el.closest) { var card = el.closest('.cbasg[data-a]'), cur = CP.byId(inc().resources, CB.sel); if (card && cur && cur.assign !== card.dataset.a) { CB.sel = null; return moveUnit(cur, card.dataset.a); } }
    if (CB.sel === id) { CB.sel = null; render(); return; }
    CB.sel = id; render();
  };
  act.jump = function (aid) { var el = document.getElementById('asg_' + aid); if (!el) return; var t = document.querySelector('.cbtray'), off = t ? t.getBoundingClientRect().height + 12 : 12; window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - off, behavior: 'smooth' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); };
  act.qa = function (aid) { var r = CB.sel && CP.byId(inc().resources, CB.sel); CB.sel = null; if (r) moveUnit(r, aid || ''); else render(); };
  act.desel = function () { CB.sel = null; render(); };
  // drag a unit onto a division or group (mouse; tablets use tap)
  document.addEventListener('dragstart', function (e) { var t = e.target.closest && e.target.closest('.cbunit[data-a]'); if (!t) return; CB.drag = t.dataset.a; try { e.dataTransfer.setData('text/plain', t.dataset.a); e.dataTransfer.effectAllowed = 'move'; } catch (x) {} document.body.classList.add('cbdragging'); });
  document.addEventListener('dragend', function () { CB.drag = null; document.body.classList.remove('cbdragging'); document.querySelectorAll('.cbover').forEach(function (n) { n.classList.remove('cbover'); }); });
  document.addEventListener('dragover', function (e) { if (!CB.drag) return; var z = e.target.closest && e.target.closest('.cbasg[data-a],.cbtray'); if (!z) return; e.preventDefault(); document.querySelectorAll('.cbover').forEach(function (n) { if (n !== z) n.classList.remove('cbover'); }); z.classList.add('cbover'); });
  document.addEventListener('drop', function (e) { if (!CB.drag) return; var z = e.target.closest && e.target.closest('.cbasg[data-a],.cbtray'); if (!z) return; e.preventDefault(); var r = CP.byId(inc().resources, CB.drag); CB.drag = null; CB.sel = null; document.body.classList.remove('cbdragging'); if (!r) return; var aid = z.classList.contains('cbtray') ? '' : z.dataset.a; if ((r.assign || '') === aid && aid) return render(); moveUnit(r, aid); });
  act.drop = function (aid, el, e) {
    if (e && e.target.closest('[data-cb="unit"],[data-cb="amenu"]')) return;
    if (!CB.sel) return;
    var r = CP.byId(inc().resources, CB.sel); CB.sel = null; if (r) moveUnit(r, aid);
  };
  act.addk = function (k) {
    var kind = KINDS.find(function (x) { return x[0] === k; });
    var bg = U.modal('Add ' + kind[1], '<div class="cbpad"><input class="in big" id="cbUn" value="' + (k === 'U' ? '' : k) + '" style="font-size:28px;font-weight:800;text-transform:uppercase;text-align:center"><div class="cbkeys">' + '1 2 3 4 5 6 7 8 9 ⌫ 0 ✓'.split(' ').map(function (d) { return '<button data-k="' + d + '">' + d + '</button>'; }).join('') + '</div>' +
      '<div class="cbh sm" style="margin-top:10px">Riding</div>' + rideRow(crewDefault(kind[2]), 8) + '<label class="chk"><input type="checkbox" id="cbEnr"> Responding (not on scene yet)</label><input class="in" id="cbAg" placeholder="Agency (optional)" style="margin-top:8px"></div>', [{ label: 'Cancel', cls: 'ghost' }, { label: 'Add unit', cls: 'pri', fn: function (b) { go(b); } }], { nofocus: true });
    function go(b) { var n = b.querySelector('#cbUn').value; if (!n || n === k) { U.toast('Unit number?', 'err'); return false; } var r = addUnit(n, kind[2], b.querySelector('#cbAg').value, b.querySelector('#cbEnr').checked ? 'En Route' : 'Checked In'); if (r) r.persons = rideVal(b, r.persons); U.closeModal(); CB.sel = phone() ? null : r && r.id; commit(null); }
    rideWire(bg);
    bg.addEventListener('click', function (e) { var b = e.target.closest('[data-k]'); if (!b) return; e.preventDefault(); var i = bg.querySelector('#cbUn'); if (b.dataset.k === '⌫') i.value = i.value.slice(0, -1); else if (b.dataset.k === '✓') go(bg); else i.value += b.dataset.k; });
  };
  function unitNote(id) {
    var r = CP.byId(inc().resources, id); if (!r) return; CB.sel = null;
    var picks = ['Low on air', 'Needs rehab', 'Transporting', 'Out of water', 'Mechanical problem', 'Available for reassignment'];
    var bg = U.modal('Note for ' + r.name, '<textarea class="in" id="cbUN" rows="3" style="font-size:17px">' + E(r.note || '') + '</textarea><div class="cbmenu grid" style="margin-top:8px">' + picks.map(function (q) { return '<button data-q="' + E(q) + '">' + E(q) + '</button>'; }).join('') + '</div><p class="dim" style="font-size:12.5px">Shows on the unit and is logged with the time.</p>',
      [{ label: 'Cancel', cls: 'ghost' }].concat(r.note ? [{ label: 'Clear', cls: 'ghost', fn: function () { r.note = ''; r.u = CP.now(); CP.touch(inc(), 'resources'); commit(r.name + ': note cleared', 'Resource'); } }] : []).concat([{ label: 'Save', cls: 'pri', fn: function (b) { var t = b.querySelector('#cbUN').value.trim(); if (!t) { U.toast('Type a note first', 'err'); return false; } r.note = t; r.u = CP.now(); CP.touch(inc(), 'resources'); commit(r.name + ': ' + t, 'Resource'); } }]));
    bg.addEventListener('click', function (e) { var q = e.target.closest('[data-q]'); if (!q) return; e.preventDefault(); var n = bg.querySelector('#cbUN'); n.value = q.dataset.q === 'Transporting' ? 'Transporting to ' : q.dataset.q; n.focus(); });
  }
  function unitMenu(id) {
    var r = CP.byId(inc().resources, id); if (!r) return;
    var opts = [['crew', 'Crew: ' + (+r.persons ? r.persons + ' riding' : 'set riding count') + (r.crew ? ' (' + r.crew + ')' : '')]].concat(+r.persons >= 2 ? [['split', 'Split crew']] : []).concat(r.parent ? [['rejoin', 'Rejoin ' + ((CP.byId(inc().resources, r.parent) || {}).name || 'parent unit')]] : []).concat(r.assign && workMin(r) ? [['rehab', 'Send to Rehab (working ' + workMin(r) + ' min)']] : []).concat(r.assign ? [['recycle', 'Recycle (cool off, rehydrate, new bottle)']] : []).concat([['note', r.note ? 'Edit note: ' + r.note : 'Add a note']]).concat(r.note ? [['clrnote', 'Clear note']] : []).concat([['onscene', 'On scene (unassigned)'], ['oos', 'Out of service'], ['release', 'Release from incident'], ['rename', 'Rename / agency'], ['cancel', 'Deselect']]);
    var bg = U.modal(r.name, '<div class="cbmenu">' + opts.map(function (o) { return '<button data-um="' + o[0] + '"' + (o[0] === 'release' ? ' class="red"' : '') + '>' + E(o[1]) + '</button>'; }).join('') + '</div><p class="dim" style="font-size:12.5px">' + (r.asgT ? (needsAck(r) ? 'Assignment not acknowledged yet.' : 'Acknowledged ' + E(CP.fmtTime(r.ack)) + '.') + ' ' : '') + 'Tip: tap a unit, then tap an assignment to move it.</p>', [{ label: 'Close', cls: 'ghost' }], { nofocus: true });
    bg.addEventListener('click', function (e) {
      var b = e.target.closest('[data-um]'); if (!b) return; e.preventDefault(); U.closeModal(); CB.sel = null; var k = b.dataset.um;
      if (k === 'crew') setTimeout(function () { unitCrew(r.id); }, 30);
      else if (k === 'split') setTimeout(function () { unitSplit(r.id); }, 30);
      else if (k === 'rejoin') unitRejoin(r.id);
      else if (k === 'rehab') act.torehab(r.id);
      else if (k === 'recycle') { var ra = asgs().find(function (x) { return /recycle/i.test(aName(x)); }) || CP.addItem(inc(), 'assignments', { branch: '', division: '', group: 'Recycle', staging: '', work: '', special: '', needs: [], reportTo: '' }); moveUnit(r, ra.id); }
      else if (k === 'note') setTimeout(function () { unitNote(r.id); }, 30);
      else if (k === 'clrnote') { r.note = ''; r.u = CP.now(); CP.touch(inc(), 'resources'); commit(r.name + ': note cleared', 'Resource'); }
      else if (k === 'onscene') { r.status = 'Checked In'; r.assign = ''; if (!r.arrived) r.arrived = CP.now(); r.u = CP.now(); CP.touch(inc(), 'resources'); commit(r.name + ' on scene', 'Resource'); }
      else if (k === 'oos') { r.status = 'Out of Service'; r.u = CP.now(); CP.touch(inc(), 'resources'); commit(r.name + ' out of service', 'Resource'); }
      else if (k === 'release') { r.status = 'Released'; r.assign = ''; r.released = CP.now(); r.u = CP.now(); CP.touch(inc(), 'resources'); commit(r.name + ' released', 'Resource'); }
      else if (k === 'rename') setTimeout(function () { ask('Rename ' + r.name, [{ l: 'Unit', v: r.name }, { l: 'Agency', v: r.agency || '' }], 'Save', function (v) { r.name = v[0].toUpperCase(); r.agency = v[1]; r.u = CP.now(); CP.touch(inc(), 'resources'); commit(null); }); }, 30);
      else render();
    });
  }
  act.amenu = function (aid) {
    var a = CP.byId(inc().assignments, aid); if (!a) return;
    var bg = U.modal(aName(a), '<label class="f"><span>Supervisor (officer / unit)</span><input class="in" id="amSup" value="' + E(a.reportTo || '') + '"></label><label class="f"><span>Task / objective</span><input class="in" id="amWork" value="' + E(a.work || '') + '" placeholder="e.g. Interior attack, 1st floor, Side A"></label>' +
      '<div class="cbmenu"><button data-am="can">CAN report from ' + E(aName(a)) + '</button><button data-am="par">PAR: all accounted</button><button data-am="rename">Rename</button><button data-am="free" class="ghost">Release all units to unassigned</button><button data-am="del" class="red">Remove assignment</button></div>',
      [{ label: 'Close', cls: 'ghost' }, { label: 'Save', cls: 'pri', fn: function (b) { var s = b.querySelector('#amSup').value.trim(), w = b.querySelector('#amWork').value.trim(); var ch = []; if (s !== (a.reportTo || '')) ch.push(s + ' supervising ' + aName(a)); if (w !== (a.work || '')) ch.push(aName(a) + ': ' + w); a.reportTo = s; a.work = w; a.u = CP.now(); CP.touch(inc(), 'assignments'); commit(ch.join('. ') || null, 'Action'); } }], { nofocus: true });
    bg.addEventListener('click', function (e) {
      var b = e.target.closest('[data-am]'); if (!b) return; e.preventDefault(); var k = b.dataset.am; U.closeModal();
      if (k === 'can') return canReport(a);
      if (k === 'par') { setKV('par_' + a.id, CP.now()); commit('PAR ' + aName(a) + ': all accounted (' + unitsIn(a.id).map(function (r) { return r.name; }).join(', ') + ')', 'Safety'); }
      if (k === 'rename') setTimeout(function () { ask('Rename', [{ l: 'Name', v: aName(a) }], 'Save', function (v) { ['division', 'group', 'staging', 'branch'].forEach(function (f) { if (a[f]) a[f] = v[0]; }); a.u = CP.now(); CP.touch(inc(), 'assignments'); commit(null); }); }, 30);
      if (k === 'free') { unitsIn(a.id).forEach(function (r) { r.assign = ''; r.status = 'Checked In'; r.u = CP.now(); }); CP.touch(inc(), 'resources'); commit('Units released from ' + aName(a), 'Resource'); }
      if (k === 'del') sure('Remove ' + aName(a) + '?', 'Its units become unassigned.', 'Remove', function () { unitsIn(a.id).forEach(function (r) { r.assign = ''; r.status = 'Checked In'; r.u = CP.now(); }); a.del = true; a.u = CP.now(); CP.touch(inc(), 'assignments'); CP.touch(inc(), 'resources'); commit(aName(a) + ' removed', 'Action'); });
    });
  };
  act.newasg = function () {
    var bg = U.modal('Add division / group', Object.keys(ADD_ASSIGN).map(function (g) { return '<div class="fgrp">' + g + '</div><div class="cbmenu grid">' + ADD_ASSIGN[g].map(function (n) { return '<button data-na="' + E(g) + '|' + E(n) + '">' + E(n) + '</button>'; }).join('') + '</div>'; }).join('') + '<div class="row" style="margin-top:10px"><input class="in grow" id="naOther" placeholder="Other name"><button class="btn" data-na="Groups|">Add</button></div>', [{ label: 'Close', cls: 'ghost' }], { nofocus: true });
    bg.addEventListener('click', function (e) {
      var b = e.target.closest('[data-na]'); if (!b) return; e.preventDefault(); var p = b.dataset.na.split('|'), n = p[1] || bg.querySelector('#naOther').value.trim(); if (!n) return;
      var o = { branch: '', division: '', group: '', staging: '', work: '', special: '', needs: [], reportTo: '' }; o[p[0] === 'Divisions' ? 'division' : p[0] === 'Staging' ? 'staging' : 'group'] = n;
      var na = CP.addItem(inc(), 'assignments', o); U.closeModal(); var sr = CB.sel && CP.byId(inc().resources, CB.sel); CB.sel = null; if (sr && na) { log(n + ' established', 'Action'); moveUnit(sr, na.id); } else commit(n + ' established', 'Action');
    });
  };
  act.mark = function (id) {
    var m = CP.byId(inc().cbMarks, id); if (!m) return;
    if (!m.t && /^On-scene report/.test(m.label)) return act.sizeup();
    if (!m.t && /^360 complete$/.test(m.label)) return act.r360();
    if (!m.t && /^Triage report$/.test(m.label)) return act.triage(kv('tpl') === 'mva' && !markDone(/^360/));
    if (m.t) return sure('Clear this benchmark?', m.label, 'Clear', function () { m.t = ''; m.by = ''; m.u = CP.now(); CP.touch(inc(), 'cbMarks'); commit('Benchmark cleared: ' + m.label, 'Note'); });
    m.t = CP.now(); m.by = CP.me.name || ''; m.u = CP.now(); CP.touch(inc(), 'cbMarks');
    if (/under control/i.test(m.label) && kv('cond') !== 'Under control') setKV('cond', 'Under control');
    commit('BENCHMARK: ' + m.label + ' (' + since(inc().start) + ' into the incident)', 'Event');
  };
  act.addmark = function () { ask('Add benchmark', [{ l: 'Benchmark' }], 'Add', function (v) { inc().cbMarks = inc().cbMarks || []; inc().cbMarks.push({ id: CP.uid(), label: v[0], t: '', by: '', u: CP.now() }); CP.touch(inc(), 'cbMarks'); commit(null); }); };
  act.par = function () {
    var list = asgs().filter(function (a) { return unitsIn(a.id).length; }), every = +kv('parEvery', 20);
    var bg = U.modal('PAR · Personnel Accountability', '<div class="cbmenu">' + list.map(function (a) { return '<label class="cbparrow"><input type="checkbox" data-pa="' + a.id + '"> <b>' + E(aName(a)) + '</b> <span class="dim">' + E(unitsIn(a.id).map(function (r) { return r.name + (+r.persons ? ' (' + r.persons + ')' : ''); }).join(', ')) + '</span><em class="cbparn">' + ppl(unitsIn(a.id)) + '</em></label>'; }).join('') + '</div>' +
      '<div class="row" style="margin-top:10px;gap:8px"><span class="dim">PAR timer every</span>' + [10, 15, 20, 30].map(function (n) { return '<button class="btn xs' + (n === every ? ' pri' : '') + '" data-pe="' + n + '">' + n + ' min</button>'; }).join('') + '</div>',
      [{ label: 'Cancel', cls: 'ghost' }, { label: 'Record PAR', cls: 'pri', fn: function (b) {
        var ok = [], miss = [], pOk = 0, pAll = 0; b.querySelectorAll('[data-pa]').forEach(function (x) { var a = CP.byId(inc().assignments, x.dataset.pa), n = ppl(unitsIn(a.id)); pAll += n; if (x.checked) pOk += n; (x.checked ? ok : miss).push(aName(a)); if (x.checked) setKV('par_' + a.id, CP.now()); });
        setKV('parT', CP.now()); commit('PAR: ' + ok.length + ' of ' + list.length + ' assignments, ' + pOk + ' of ' + pAll + ' personnel accounted' + (miss.length ? '. NOT ACCOUNTED: ' + miss.join(', ') : ''), 'Safety');
        if (miss.length) U.toast('NOT ACCOUNTED: ' + E(miss.join(', ')), 'err', 9000);
      } }], { nofocus: true });
    bg.addEventListener('click', function (e) { var p = e.target.closest('[data-pe]'); if (!p) return; e.preventDefault(); setKV('parEvery', +p.dataset.pe); bg.querySelectorAll('[data-pe]').forEach(function (x) { x.classList.toggle('pri', x === p); }); commit(null, null, true); });
  };
  function canReport(a) {
    U.modal('CAN report' + (a ? ' · ' + aName(a) : ''), '<label class="f"><span>Conditions</span><input class="in" name="c" placeholder="What you see"></label><label class="f"><span>Actions</span><input class="in" name="a" placeholder="What you are doing"></label><label class="f"><span>Needs</span><input class="in" name="n" placeholder="What you need"></label>',
      [{ label: 'Cancel', cls: 'ghost' }, { label: 'Log it', cls: 'pri', fn: function (b) { var t = ['C: ' + U.val(b, 'c'), 'A: ' + U.val(b, 'a'), 'N: ' + U.val(b, 'n')].filter(function (x) { return x.length > 3; }).join(' · '); if (!t) return false; if (a) { a.cbCan = t; a.u = CP.now(); CP.touch(inc(), 'assignments'); } commit('CAN' + (a ? ' ' + aName(a) : '') + ': ' + t, 'Communication'); } }]);
  }
  act.can = function () { canReport(null); };
  act.notesave = function () { var b = document.getElementById('cbQuick'); if (!b) return; var t = b.value; if (!t.trim()) { b.focus(); U.toast('Type a note first', 'err'); return; } b.value = ''; saveNote(t); U.toast('Note saved', 'ok'); };
  act.quick = function (q) {
    if (q === 'Watch-out phrase…') return act.watch(); if (q === 'Roof report…') return act.roof(); var b = document.getElementById('cbQuick'), extra = b && b.value.trim(); if (b) b.value = ''; saveNote(q + (extra ? '. ' + extra : '')); U.toast('Logged: ' + q, 'ok'); };
  act.unote = function (id) { unitNote(id); };
  act.crew = function (id) { unitCrew(id); };
  act.umenu = function (id) { unitMenu(id); };
  act.note = function () { U.modal('Log entry', '<textarea class="in" id="cbNote" style="min-height:90px"></textarea><div class="cbmenu grid" style="margin-top:8px">' + quickFor().map(function (q) { return '<button data-q="' + E(q) + '">' + E(q) + '</button>'; }).join('') + '</div>', [{ label: 'Cancel', cls: 'ghost' }, { label: 'Log', cls: 'pri', fn: function (b) { var t = b.querySelector('#cbNote').value.trim(); if (!t) return false; commit(t, /command/i.test(t) ? 'Decision' : 'Event'); } }], { onOpen: function (b) { b.addEventListener('click', function (e) { var q = e.target.closest('[data-q]'); if (!q) return; e.preventDefault(); var n = b.querySelector('#cbNote'); n.value = (n.value ? n.value + '. ' : '') + q.dataset.q; }); } }); };
  act.more = function () {
    var bg = U.modal('More', '<div class="cbmenu">' + [['report', 'Incident report (print / PDF)'], ['ic', 'Transfer command (new IC)'], ['staff', 'Command staff, Unified Command, channels, CP / ACP'], ['sizeup', 'On-scene report'], ['r360', '360 report'], ['pov', 'POV check-in'], ['iso', 'Isolation zone (map)'], ['calc', 'Calculators: fire flow, hydrant, pump pressure, sprinkler, rural water'], ['gas', 'Gas / LEL calculator'], ['peac', 'PEAC-WMD (ERG, chemicals, sites)'], ['work', 'Crew work timers (' + wkWarn() + ' / ' + wkMax() + ' min)'], ['upgrade', kv('tpl') === 'alarm' ? 'Upgrade: alarm is a working fire' : 'Add structure-fire assignments'], (app() ? ['guestcode', 'Incident code for mutual aid (view only)'] : ['phonelink', 'Phone view link / QR']), (app() ? ['handoff', 'Hand off to another iPad'] : null), ['itexport', 'Export for ImageTrend (NERIS)' + (cadNoOf() ? ' · CAD ' + cadNoOf() : '')], ['backup', 'Save board to a file (backup or hand-off to another tablet)'], ['cadtoggle', cadPref() ? 'Turn CAD off on this tablet (run by hand)' : 'Turn CAD on'], (app() ? null : ['tocp', 'Move to Command Post (full ICS)']), [inc().status === 'Closed' ? 'reopen' : 'close', inc().status === 'Closed' ? 'Reopen incident' : 'Terminate command / close incident'], ['exit', 'Back to board list'], (app() && CP.gate.canUsers() ? ['users', 'Users (who can sign in)'] : null), (app() ? ['signout', 'Sign out on this device'] : null)].filter(Boolean).map(function (o) { return '<button data-mo="' + o[0] + '"' + (o[0] === 'close' ? ' class="red"' : '') + '>' + E(o[1]) + '</button>'; }).join('') + '</div>', [{ label: 'Close', cls: 'ghost' }], { nofocus: true });
    bg.addEventListener('click', function (e) {
      var b = e.target.closest('[data-mo]'); if (!b) return; e.preventDefault(); var k = b.dataset.mo; U.closeModal();
      if (k === 'ic') setTimeout(act.xfer, 30);
      if (k === 'work') setTimeout(act.worktimes, 30);
      if (/^(staff|sizeup|r360|pov|iso|gas|peac|calc)$/.test(k)) setTimeout(act[k], 30);
      if (k === 'upgrade') upgrade();
      if (k === 'phonelink') phoneLink();
      if (/^(guestcode|handoff|signout|users)$/.test(k)) setTimeout(act[k], 30);
      if (/^(itexport|backup|cadtoggle)$/.test(k)) setTimeout(act[k], 30);
      if (k === 'tocp') toCP();
      if (k === 'close') sure('Terminate command?', 'Releases every unit and closes the incident. The incident report opens next.', 'Terminate command', function () { var all = units(); all.forEach(function (r) { r.status = 'Released'; r.released = CP.now(); r.u = CP.now(); }); CP.touch(inc(), 'resources'); log('Command terminated. ' + all.length + ' unit(s) released. Incident closed after ' + since(inc().start) + '.', 'Decision'); CP.setPath(inc(), 'status', 'Closed'); CP.setPath(inc(), 'closed', CP.now()); commit(null); setTimeout(report, 300); });
      if (k === 'report') report();
      if (k === 'reopen') { CP.setPath(inc(), 'status', 'Active'); CP.setPath(inc(), 'closed', ''); commit('Incident reopened', 'Decision'); }
      if (k === 'exit') { CP.store.setPref('cbCur', null); CB.inc = null; history.replaceState(null, '', location.pathname); CB.list = undefined; render(); loadLists().then(render); }
    });
  };
  // =====================================================================
  // County Command & Operations Manual (v26-1) alignment
  // =====================================================================
  function minsSince(t) { return t ? (Date.now() - new Date(t).getTime()) / 60000 : 0; }
  function elMin() { return minsSince(inc().start); }
  function markDone(re) { return marks().some(function (m) { return m.t && re.test(m.label); }); }
  function markSet(re) { var m = marks().find(function (x) { return !x.t && re.test(x.label); }); if (m) { m.t = CP.now(); m.by = CP.me.name || ''; m.u = CP.now(); CP.touch(inc(), 'cbMarks'); } return m; }
  function fireTpl() { return /^(structure|alarm)$/.test(kv('tpl', 'other')); }
  function ritStaffed() { return asgs().some(function (a) { return /RIT|On-?Deck/i.test(aName(a)) && unitsIn(a.id).length; }); }
  function chips(name, opts, multi) { return '<div class="cbride" data-chips="' + name + '"' + (multi ? ' data-multi="1"' : '') + '>' + opts.map(function (o) { return '<button type="button" data-chip="' + E(o) + '">' + E(o) + '</button>'; }).join('') + '</div>'; }
  function chipWire(bg) { bg.addEventListener('click', function (e) { var b = e.target.closest('[data-chip]'); if (!b) return; e.preventDefault(); var g = b.parentNode; if (!g.dataset.multi) g.querySelectorAll('[data-chip]').forEach(function (x) { if (x !== b) x.classList.remove('on'); }); b.classList.toggle('on'); }); }
  function chipVal(bg, name) { return [].map.call(bg.querySelectorAll('[data-chips="' + name + '"] [data-chip].on'), function (x) { return x.dataset.chip; }); }
  function streetCmd(addr) { var s = String(addr || '').split(',')[0].replace(/^\s*\d+[A-Z]?\s+/i, '').replace(/\b(RD|ROAD|ST|STREET|AVE|AVENUE|DR|DRIVE|LN|LANE|CT|COURT|HWY|HIGHWAY|PKWY|BLVD|CIR|WAY|TRL|PL)\.?$/i, '').trim(); s = s.toLowerCase().replace(/(^|\s)([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); }); return s ? s + ' Command' : ''; }

  // ---------- on-scene report (initial radio report) ----------
  act.sizeup = function () {
    var tk = kv('tpl', 'other'), wild = tk === 'brush', mva = tk === 'mva', w = CB.wx && CB.wx.ok ? wxText(CB.wx) : '';
    var body = '<p class="dim" style="margin-top:0">Tell us what you see, establish and name command, request what you need now. (Manual: Basic Command Operations)</p>' +
      '<div class="grid g2"><label class="f"><span>Arriving unit</span><input class="in" name="unit" placeholder="Engine 5"></label><label class="f"><span>Establishing command (name)</span><input class="in" name="ic" value="' + E(CP.personName(inc(), 'IC') || CP.me.name || '') + '"></label></div>' +
      '<label class="f"><span>Command name</span><input class="in" name="cmd" value="' + E(kv('cmdName', '') || streetCmd(inc().location.desc)) + '"></label>' +
      (wild ? '<label class="f"><span>Values threatened</span><input class="in" name="vals" placeholder="Structures on Craigs Creek Rd, none at this time"></label><div class="grid g2"><label class="f"><span>Estimated acres</span><input class="in" name="acres"></label><label class="f"><span>Fuel</span>' + chips('fuel', ['Short grass', 'Tall grass', 'Brush', 'Timber / leaf litter', 'Slash']) + '</label></div><label class="f"><span>Wind</span><input class="in" name="wind" value="' + E(w) + '"></label><div class="grid g2"><label class="f"><span>Topography</span>' + chips('topo', ['Flat', 'Rolling', 'Steep', 'Ridge / drainage']) + '</label><label class="f"><span>Intensity</span>' + chips('inten', ['Low', 'Moderate', 'High', 'Extreme']) + '</label></div><label class="f"><span>Access</span><input class="in" name="access"></label>'
        : '<label class="f"><span>What you see</span><input class="in big" name="desc" placeholder="' + (mva ? 'Single car into the back of a tractor trailer, fluid leak' : 'Two-story single family dwelling') + '"></label>' + (mva ? '' : '<label class="f"><span>Conditions</span>' + chips('cond', COND.slice(0, 4)) + '</label><label class="chk"><input type="checkbox" name="wf"> This is a working fire</label>')) +
      '<label class="f"><span>Immediate resources needed (optional)</span><input class="in" name="need"></label>';
    var bg = U.modal('On-scene report · ' + (TEMPLATES[tk] || {}).n, body, [{ label: 'Cancel', cls: 'ghost' }, { label: 'Log report', cls: 'pri', fn: function (b) {
      var g = function (n) { return U.val(b, n); }, cmd = g('cmd'), ic = g('ic'), unit = g('unit') || 'First unit';
      var t = wild ? ['Approx ' + (g('acres') || '?') + ' acres', chipVal(b, 'fuel').join(', '), 'values threatened: ' + (g('vals') || 'none reported'), g('wind') && 'wind ' + g('wind'), chipVal(b, 'topo')[0], chipVal(b, 'inten')[0] && chipVal(b, 'inten')[0].toLowerCase() + ' intensity', g('access') && 'access: ' + g('access')].filter(Boolean).join('; ')
        : [g('desc'), (chipVal(b, 'cond')[0] || '').toLowerCase(), b.querySelector('[name=wf]') && b.querySelector('[name=wf]').checked ? 'this is a working fire' : ''].filter(Boolean).join(', ');
      if (cmd) setKV('cmdName', cmd);
      if (ic) { var p = CP.person(inc(), 'IC'); if (p) { p.name = ic; p.u = CP.now(); } else CP.addItem(inc(), 'org', { pos: 'IC', label: '', name: ic, agency: '', phone: '', radio: '', email: '', checkin: CP.now() }); CP.touch(inc(), 'org'); }
      if (!wild && chipVal(b, 'cond')[0]) setKV('cond', chipVal(b, 'cond')[0]);
      if (b.querySelector('[name=wf]') && b.querySelector('[name=wf]').checked) { setKV('cond', 'Working fire'); workingFireNotes(); }
      markSet(/^On-scene report/);
      commit('ON-SCENE REPORT: ' + unit + ' on scene. ' + t + '. ' + (ic || 'IC') + ' establishing ' + (cmd || 'command') + '.' + (g('need') ? ' Requesting: ' + g('need') + '.' : ''), 'Decision');
    } }], { nofocus: true });
    chipWire(bg);
  };
  // ---------- 360 report ----------
  act.r360 = function () {
    var tk = kv('tpl', 'other');
    if (tk === 'mva') return act.triage(true);
    var body = '<p class="dim" style="margin-top:0">360 report (all 6 sides). Manual: Structure Fire, 360 Size-Up.</p>' +
      '<label class="f"><span>360 status</span>' + chips('done', ['360 complete', '360 incomplete (size)', '360 incomplete (access)']) + '</label>' +
      '<label class="f"><span>Smoke / fire conditions, especially Charlie side</span><input class="in" name="cond" placeholder="Heavy fire on the rear with extension to the attic"></label>' +
      '<div class="grid g2"><label class="f"><span>Stories on Charlie side</span>' + chips('stories', ['1', '2', '3', '4+']) + '</label><label class="f"><span>Basement</span>' + chips('base', ['None', 'Basement', 'Walk-out', 'Fire in basement']) + '</label></div>' +
      '<label class="f"><span>Operational mode</span>' + chips('mode', MODES.slice(1)) + '</label>' +
      '<label class="f"><span>Safety concerns</span>' + chips('safe', ['Wires down', 'Pool', 'Aggressive dog', 'Collapse potential', 'Hoarding', 'Bars on windows', 'Gas meter', 'Solar panels'], true) + '</label>' +
      '<label class="f"><span>Changes to the plan / other</span><input class="in" name="iap"></label>';
    var bg = U.modal('360 report', body, [{ label: 'Cancel', cls: 'ghost' }, { label: 'Log 360', cls: 'pri', fn: function (b) {
      var d = chipVal(b, 'done')[0] || '360 complete', md = chipVal(b, 'mode')[0], st = chipVal(b, 'stories')[0], bs = chipVal(b, 'base')[0], sf = chipVal(b, 'safe');
      var t = [d, st && st + ' stories on Charlie side', bs && bs !== 'None' ? bs + ' basement' : (bs ? 'No basement' : ''), U.val(b, 'cond'), md && 'We are in ' + md + ' mode', U.val(b, 'iap'), sf.length && 'All units be aware: ' + sf.join(', ').toLowerCase()].filter(Boolean).map(function (x) { x = String(x).replace(/ basement basement$/i, ' basement'); return x.charAt(0).toUpperCase() + x.slice(1); }).join('. ');
      if (md) setMode(md, true);
      if (/complete$/.test(d)) markSet(/^360/);
      commit('360 REPORT: ' + t + '.', 'Decision');
    } }], { nofocus: true });
    chipWire(bg);
  };
  // ---------- triage report (MVC / MCI) ----------
  act.triage = function (with360) {
    var body = '<p class="dim" style="margin-top:0">Triage is part of size-up. Treat and transport Immediate, Delayed, Minor, Deceased.</p>' +
      (with360 ? '<div class="grid g2"><label class="f"><span>Vehicles involved</span><input class="in" name="veh" placeholder="One vehicle on its top"></label><label class="f"><span>Trapped</span>' + chips('trap', ['0', '1', '2', '3', '4+']) + '</label></div>' : '') +
      '<div class="cbtrig">' + [['red', 'Immediate (red)'], ['yellow', 'Delayed (yellow)'], ['green', 'Minor (green)'], ['black', 'Deceased (gray)']].map(function (k) { return '<label class="f t-' + k[0] + '"><span>' + k[1] + '</span><input class="in big" type="number" min="0" name="' + k[0] + '" value="0"></label>'; }).join('') + '</div>' +
      '<label class="f"><span>Resources needed</span><input class="in" name="need" placeholder="Dispatch a second medic unit"></label>';
    var bg = U.modal(with360 ? '360 / triage report' : 'Triage report', body, [{ label: 'Cancel', cls: 'ghost' }, { label: 'Log report', cls: 'pri', fn: function (b) {
      var n = function (k) { return +(b.querySelector('[name=' + k + ']').value || 0); }, tot = n('red') + n('yellow') + n('green') + n('black'), tr = chipVal(b, 'trap')[0];
      var t = (with360 ? [U.val(b, 'veh'), tr ? tr + ' trapped' : ''].filter(Boolean).join(', ') + '. ' : '') + tot + ' patient' + (tot === 1 ? '' : 's') + ': ' + n('red') + ' immediate, ' + n('yellow') + ' delayed, ' + n('green') + ' minor, ' + n('black') + ' deceased' + (U.val(b, 'need') ? '. ' + U.val(b, 'need') : '');
      if (tr && tr !== '0') setKV('cond', 'Entrapment');
      if (kv('mci')) setKV('mciTally', { red: n('red'), yellow: n('yellow'), green: n('green'), black: n('black') });
      markSet(/Triage report/); if (with360) markSet(/^360/);
      commit('TRIAGE REPORT: ' + t + '.', 'Decision');
      if (tot > 5 && !kv('mci')) setTimeout(function () { sure('Declare an MCI?', tot + ' patients reported.', 'Declare MCI', function () { act.mci(); }); }, 200);
    } }], { nofocus: true });
    chipWire(bg);
  };
  // ---------- roof report ----------
  act.roof = function () {
    var bg = U.modal('Roof report', '<label class="f"><span>Reporting unit</span><input class="in" name="u" placeholder="Ladder 2"></label><label class="f"><span>Type of roof</span>' + chips('type', ['Flat, built up', 'Pitched', 'Metal', 'Bowstring truss', 'Lightweight truss']) + '</label><label class="f"><span>Fire / smoke from the roof</span><input class="in" name="fs" placeholder="Light gray smoke from roof vents"></label><label class="f"><span>Stability</span>' + chips('stab', ['Appears stable', 'Sagging / spongy', 'Unsafe']) + '</label><div class="grid g2"><label class="f"><span>Fire walls</span>' + chips('fw', ['None noted', 'Present']) + '</label><label class="f"><span>Roof loads</span>' + chips('load', ['HVAC units', 'Skylights', 'Solar', 'Signage'], true) + '</label></div>',
      [{ label: 'Cancel', cls: 'ghost' }, { label: 'Log roof report', cls: 'pri', fn: function (b) { var t = [chipVal(b, 'type')[0], U.val(b, 'fs'), chipVal(b, 'stab')[0], chipVal(b, 'fw')[0] && 'fire walls: ' + chipVal(b, 'fw')[0].toLowerCase(), chipVal(b, 'load').length && 'loads: ' + chipVal(b, 'load').join(', ').toLowerCase()].filter(Boolean).join('. '); commit('ROOF REPORT' + (U.val(b, 'u') ? ' (' + U.val(b, 'u') + ')' : '') + ': ' + t + '.', 'Communication'); } }], { nofocus: true });
    chipWire(bg);
  };
  // ---------- MAYDAY watch-out phrases ----------
  var WATCH = ['Fire above our heads', 'Zero visibility', 'Running out of air', "Haven't found the seat of the fire", 'Fire below us', 'Hole in the floor / collapse', 'Lots of sprinklers going off', 'Hoarder house', 'Really hot, backing out', 'Ceiling / roof collapse', 'Flashover', 'Sending a firefighter out with a problem', 'Need more line to reach the fire', 'Lost multiple windows', 'Exit is blocked'];
  act.watch = function () {
    var bg = U.modal('MAYDAY watch-out phrase heard', '<p class="dim" style="margin-top:0">The more of these you hear, the higher the chance a MAYDAY is coming. Tap what you heard.</p><label class="f"><span>Unit</span><input class="in" name="u" placeholder="Engine 3"></label><div class="cbmenu grid">' + WATCH.map(function (w) { return '<button data-w="' + E(w) + '">' + E(w) + '</button>'; }).join('') + '</div>', [{ label: 'Close', cls: 'ghost' }], { nofocus: true });
    bg.addEventListener('click', function (e) { var b = e.target.closest('[data-w]'); if (!b) return; e.preventDefault(); var u = U.val(bg, 'u'); setKV('watch', (kv('watch', []) || []).concat([{ t: CP.now(), w: b.dataset.w, u: u }])); U.closeModal(); commit('WATCH-OUT' + (u ? ' (' + u + ')' : '') + ': "' + b.dataset.w + '"', 'Safety'); });
  };
  function recentWatch() { return (kv('watch', []) || []).filter(function (x) { return minsSince(x.t) <= 10; }); }

  // ---------- operational mode (manual terms) + emergency traffic ----------
  function isInside(m) { return /^(Rescue|Interior Attack)$/.test(m || ''); }
  function setMode(m, quiet) {
    var was = kv('mode', ''); if (was === m && !quiet) return; setKV('mode', m); setKV('modeT', CP.now());
    if (isInside(was) && /Exterior|Defensive/.test(m)) setKV('modeSwitch', { t: CP.now(), from: was, to: m });
    if (!quiet) commit('Operational mode: ' + m.toUpperCase() + (was && was !== m ? ' (was ' + was + ')' : ''), 'Decision');
  }
  act.etraffic = function () {
    var et = kv('etraffic', null);
    if (et) return sure('Clear Emergency Traffic?', 'Sound tones, give the update, tell units they may resume normal radio traffic.', 'Clear Emergency Traffic', function () { setKV('etraffic', null); commit('EMERGENCY TRAFFIC CLEARED after ' + since(et.t) + ': normal radio traffic may resume', 'Safety'); });
    var bg = U.modal('Emergency Traffic', '<p style="margin-top:0">IC only. Request emergency tones from dispatch (or your radio), then address everyone on scene.</p><div class="cbmenu grid">' + ['MAYDAY declared', 'Collapse potential', 'Switching to exterior / defensive: interior units withdraw, PAR on exit', 'ABANDON the building', 'Hazard: wires down / arcing', 'Other'].map(function (r) { return '<button data-et="' + E(r) + '">' + E(r) + '</button>'; }).join('') + '</div><label class="f" style="margin-top:8px"><span>Details</span><input class="in" name="d"></label>', [{ label: 'Close', cls: 'ghost' }], { nofocus: true });
    bg.addEventListener('click', function (e) { var b = e.target.closest('[data-et]'); if (!b) return; e.preventDefault(); var r = b.dataset.et + (U.val(bg, 'd') ? ': ' + U.val(bg, 'd') : ''); U.closeModal(); setKV('etraffic', { t: CP.now(), r: r }); commit('EMERGENCY TRAFFIC: ' + r, 'Safety'); if (navigator.vibrate) navigator.vibrate([300, 100, 300]); });
  };
  function etBar() { var et = kv('etraffic', null); return et ? '<div class="cbetbar">' + I('warn') + '<b>EMERGENCY TRAFFIC</b> ' + E(since(et.t)) + ' · ' + E(et.r) + '<span class="sp"></span><button class="btn sm" data-cb="etraffic">Clear</button></div>' : ''; }
  function workingFireNotes() { if (kv('wfT')) return; setKV('wfT', CP.now()); log('WORKING FIRE: dispatch notifies the on-call chief officer, the electric utility and the Sheriff\'s Office', 'Event'); }

  // ---------- MAYDAY: LUNAR, HELP order, resolution ----------
  var MAYCK = [['ack', 'MAYDAY acknowledged'], ['tones', 'Emergency tones + announcement: hold positions, radio silence'], ['lunar', 'LUNAR obtained (Location, Unit, Name, Assignment/Air, Resources)'], ['h1', 'HELP 1: talk to the MAYDAY firefighter (reassure, GRAB LIVES)'], ['h2', "HELP 2: MAYDAY firefighter's crew: location, ability to assist"], ['h3', 'HELP 3: other interior crews nearby: ability to assist'], ['h4', 'HELP 4: RIT deployed with the right resources'], ['backfill', 'RIT backfilled with another RIT'], ['div', 'Division Supervisor assigned to run the rescue'], ['res', 'Additional resources requested'], ['ems', 'EMS ready to intercept at the exit'], ['fire', 'Fire control continuing']];
  act.mayday = function () {
    var may = kv('mayday', null); if (may) { U.toast('MAYDAY already active. Use the MAYDAY checklist.', 'err'); return; }
    var rit = asgs().find(function (a) { return /RIT/i.test(aName(a)); });
    var bg = U.modal('MAYDAY', '<div class="warnbox" style="margin-bottom:10px">Acknowledge. Emergency tones. Get LUNAR. HELP order: MAYDAY FF, their crew, other interior crews, then RIT.</div><label class="f"><span>Declared by</span>' + chips('by', ['Self-declared', 'Third party (crew)', 'IC / Division (no response)', 'Witness']) + '</label><div class="grid g2"><label class="f"><span>L · Location</span><input class="in big" name="where" placeholder="2nd floor, Side C"></label><label class="f"><span>U · Unit</span><input class="in big" name="unit" placeholder="Engine 9"></label><label class="f"><span>N · Name</span><input class="in" name="name"></label><label class="f"><span>A · Assignment / Air</span><input class="in" name="air" placeholder="Search, low on air"></label><label class="f spanall"><span>R · Resources needed</span><input class="in" name="res"></label></div><label class="f"><span>Nature</span>' + chips('nat', ['Lost / disoriented', 'Trapped', 'Low on air, cannot exit', 'Injury / medical in IDLH', 'Missing / no radio contact']) + '</label>',
      [{ label: 'Cancel', cls: 'ghost' }, { label: 'Declare MAYDAY', cls: 'red', fn: function (b) {
        var g = function (n) { return U.val(b, n); }, m = { t: CP.now(), who: [g('unit'), g('name')].filter(Boolean).join(' · '), where: g('where'), air: g('air'), res: g('res'), nat: chipVal(b, 'nat')[0] || '', by: chipVal(b, 'by')[0] || '', rit: rit ? unitsIn(rit.id).map(function (r) { return r.name; }).join(', ') : '' };
        setKV('mayday', m); setKV('mayck', {}); setKV('etraffic', { t: CP.now(), r: 'MAYDAY declared' });
        commit('MAYDAY: ' + [m.nat, 'L: ' + (m.where || '?'), 'U: ' + (g('unit') || '?'), 'N: ' + (g('name') || '?'), 'A: ' + (m.air || '?'), 'R: ' + (m.res || '?'), m.by].filter(Boolean).join(' · ') + (m.rit ? '. RIT on scene: ' + m.rit : '. NO RIT ASSIGNED'), 'Safety');
        if (navigator.vibrate) navigator.vibrate([400, 150, 400, 150, 400]);
      } }], { nofocus: true });
    chipWire(bg);
  };
  act.mayck = function (k) { var c = Object.assign({}, kv('mayck', {}) || {}), it = MAYCK.find(function (x) { return x[0] === k; }); if (c[k]) delete c[k]; else c[k] = CP.now(); setKV('mayck', c); commit(c[k] ? 'MAYDAY: ' + it[1] : null, 'Safety', !c[k]); render(); };
  function mayPanel() {
    var m = kv('mayday', null); if (!m) return ''; var c = kv('mayck', {}) || {};
    return '<div class="cbmaypanel"><div class="cbmayh">' + I('warn') + '<b>MAYDAY · ' + E(since(m.t)) + '</b><span>' + E([m.who, m.where, m.air].filter(Boolean).join(' · ')) + '</span><button class="btn sm" data-cb="mayclear">Resolve MAYDAY</button></div><div class="cbmayck">' +
      MAYCK.map(function (x) { return '<button class="' + (c[x[0]] ? 'on' : '') + '" data-cb="mayck" data-a="' + x[0] + '">' + I(c[x[0]] ? 'check' : 'clock') + '<span>' + E(x[1]) + '</span>' + (c[x[0]] ? '<i>' + E(CP.fmtTime(c[x[0]])) + '</i>' : '') + '</button>'; }).join('') +
      '</div><div class="cbgrab"><b>GRAB LIVES</b> Gauge · Radio · Activate PASS · Breathe · Low · Illuminate · Volume · Exit · Shield</div></div>';
  }
  act.mayclear = function () {
    var m = kv('mayday', null); if (!m) return;
    var bg = U.modal('Resolve MAYDAY', '<p style="margin-top:0">Mark MAYDAY resolved only when all three are true:</p><label class="chk"><input type="checkbox" name="a"> Downed firefighter(s) removed from the hazard zone</label><label class="chk"><input type="checkbox" name="b"> All members involved in the rescue accounted for and out of the hazard zone</label><label class="chk"><input type="checkbox" name="c"> All other crews in the hazard zone accounted for</label><p class="dim" style="font-size:13px">Next: PAR of all units, reaffirm or change the mode, notifications (chiefs, family), quarantine gear for investigation.</p>',
      [{ label: 'Cancel', cls: 'ghost' }, { label: 'MAYDAY resolved', cls: 'pri', fn: function (b) { if (!['a', 'b', 'c'].every(function (k) { return b.querySelector('[name=' + k + ']').checked; })) { U.toast('All three must be true to resolve the MAYDAY', 'err'); return false; } setKV('mayday', null); setKV('etraffic', null); setKV('mayResolved', CP.now()); commit('MAYDAY RESOLVED after ' + since(m.t) + ': ' + (m.who || '') + '. PAR of all units next.', 'Safety'); setTimeout(act.par, 300); } }]);
  };

  // ---------- command staff, unified command, channels, CP / ACP ----------
  function staff() { return kv('staff', {}) || {}; }
  act.staff = function () {
    var s = staff();
    var bg = U.modal('Command staff & communications', '<div class="grid g2"><label class="f"><span>Command name</span><input class="in" name="cmd" value="' + E(kv('cmdName', '') || streetCmd(inc().location.desc)) + '"></label><label class="f"><span>Incident Commander</span><input class="in" name="ic" value="' + E(CP.personName(inc(), 'IC') || '') + '"></label><label class="f"><span>Safety Officer</span><input class="in" name="safety" value="' + E(s.safety || '') + '"></label><label class="f"><span>PIO</span><input class="in" name="pio" value="' + E(s.pio || '') + '"></label><label class="f"><span>Liaison Officer</span><input class="in" name="liaison" value="' + E(s.liaison || '') + '"></label><label class="f"><span>Accountability (ACP officer)</span><input class="in" name="acco" value="' + E(s.acco || '') + '"></label></div>' +
      '<label class="f"><span>Unified Command with</span>' + chips('uc', ["Sheriff's Office", 'VSP', 'VDOT', 'VDEM', 'Schools', 'Forestry (DOF / USFS)', 'Mutual aid FD'], true) + '</label><label class="f"><span>UC representatives</span><input class="in" name="ucrep" value="' + E(s.ucrep || '') + '" placeholder="Sgt. Hall (BCSO), Tpr. Diaz (VSP)"></label>' +
      '<div class="grid g2"><label class="f"><span>Tactical channel</span><input class="in" name="tac" value="' + E(s.tac || '') + '" placeholder="Fire TAC 2"></label><label class="f"><span>Other channels</span><input class="in" name="tac2" value="' + E(s.tac2 || '') + '" placeholder="Water supply on TAC 3"></label><label class="f"><span>Command post location</span><input class="in" name="cp" value="' + E(s.cp || '') + '" placeholder="Fire 2 vehicle, Side Alpha"></label><label class="f"><span>Accountability collection point (ACP)</span><input class="in" name="acp" value="' + E(s.acp || '') + '" placeholder="First engine officer door"></label></div>',
      [{ label: 'Cancel', cls: 'ghost' }, { label: 'Save', cls: 'pri', fn: function (b) {
        var g = function (n) { return U.val(b, n); }, n = { safety: g('safety'), pio: g('pio'), liaison: g('liaison'), acco: g('acco'), uc: chipVal(b, 'uc'), ucrep: g('ucrep'), tac: g('tac'), tac2: g('tac2'), cp: g('cp'), acp: g('acp') }, ch = [];
        [['safety', 'Safety Officer'], ['pio', 'PIO'], ['liaison', 'Liaison'], ['acco', 'Accountability'], ['tac', 'Tactical channel'], ['tac2', 'Other channels'], ['cp', 'Command post'], ['acp', 'ACP']].forEach(function (k) { if ((n[k[0]] || '') !== (s[k[0]] || '') && n[k[0]]) ch.push(k[1] + ': ' + n[k[0]]); });
        if (n.uc.join() !== (s.uc || []).join()) ch.push(n.uc.length ? 'Unified Command with ' + n.uc.join(', ') : 'Single command');
        setKV('staff', n); if (g('cmd') && g('cmd') !== kv('cmdName', '')) { setKV('cmdName', g('cmd')); ch.unshift('Command name: ' + g('cmd')); }
        if (g('ic') && g('ic') !== CP.personName(inc(), 'IC')) { var p = CP.person(inc(), 'IC'); if (p) { p.name = g('ic'); p.u = CP.now(); } else CP.addItem(inc(), 'org', { pos: 'IC', label: '', name: g('ic'), agency: '', phone: '', radio: '', email: '', checkin: CP.now() }); CP.touch(inc(), 'org'); ch.push('IC: ' + g('ic')); }
        commit(ch.length ? ch.join('; ') : null, 'Decision');
      } }], { nofocus: true });
    chipWire(bg); (s.uc || []).forEach(function (u) { var x = bg.querySelector('[data-chips="uc"] [data-chip="' + u.replace(/"/g, '') + '"]'); if (x) x.classList.add('on'); });
  };
  function staffLine() { var s = staff(), p = []; if (s.safety) p.push('Safety ' + s.safety); if (s.pio) p.push('PIO ' + s.pio); if ((s.uc || []).length) p.push('UC: ' + s.uc.join(', ')); if (s.tac) p.push(s.tac); if (s.cp) p.push('CP: ' + s.cp); if (s.acp) p.push('ACP: ' + s.acp); return p.join(' · '); }

  // ---------- POV check-in (Passport system) ----------
  act.pov = function () {
    var us = units().filter(function (r) { return !/^POV /.test(r.name); });
    var bg = U.modal('POV check-in', '<p class="dim" style="margin-top:0">Arrived in a personal vehicle: gear up, report to the ICP, hand over a helmet tag, wait for Unit, Task, Location.</p><label class="f"><span>Name</span><input class="in big" name="n"></label><label class="f"><span>Tag (qualification)</span>' + chips('tag', ['Chief officer (white)', 'Officer (red)', 'Interior FF (yellow)', 'EMS only (blue)', 'Recruit / non-cert (black)']) + '</label><label class="f"><span>Add to unit</span><div class="cbride" data-chips="unit">' + us.map(function (r) { return '<button type="button" data-chip="' + E(r.id) + '">' + E(r.name) + '</button>'; }).join('') + '<button type="button" data-chip="_standby">Standby at ICP</button></div></label>',
      [{ label: 'Cancel', cls: 'ghost' }, { label: 'Check in', cls: 'pri', fn: function (b) {
        var n = U.val(b, 'n'); if (!n) { U.toast('Name?', 'err'); return false; } var tag = chipVal(b, 'tag')[0] || '', u = chipVal(b, 'unit')[0] || '_standby', who = n + (tag ? ' (' + tag.replace(/ \(.*/, '') + ')' : '');
        if (u === '_standby') { var r = addUnit('POV ' + n.split(' ').pop().toUpperCase(), 'Other', '', 'Checked In', true); r.persons = 1; r.crew = who; r.note = 'POV · standby at ICP'; commit('POV check-in: ' + who + ', standby at ICP for assignment', 'Resource'); }
        else { var x = CP.byId(inc().resources, u); x.persons = (+x.persons || 0) + 1; x.crew = (x.crew ? x.crew + ', ' : '') + who; x.u = CP.now(); CP.touch(inc(), 'resources'); commit('POV check-in: ' + who + ' added to ' + x.name + ' (' + x.persons + ' riding). Update the Passport at the ACP.', 'Resource'); }
      } }], { nofocus: true });
    chipWire(bg);
  };

  // ---------- resource requests ----------
  var REQ = ['Second alarm (2 FDs)', 'Third alarm (2 FDs)', 'Engine', 'Ladder', 'Tanker', 'Squad / rescue', 'Ambulance (ALS)', 'Ambulance (BLS)', 'Air medical (LG)', 'Brush unit', 'Hazmat team', 'Technical rescue (SOTT)', 'Fire marshal', 'Electric utility', 'Gas company', 'VDOT traffic control', "Sheriff's Office", 'VSP', 'Red Cross', 'Rehab / canteen', 'Mutual aid (other)'];
  var RST = ['Requested', 'Dispatched', 'En route', 'On scene', 'Released', 'Cancelled'];
  function reqs() { return AL(inc().cbReq); }
  function addReq(what, qty, note) { inc().cbReq = inc().cbReq || []; var r = CP.addItem(inc(), 'cbReq', { what: what, qty: qty || 1, note: note || '', st: 'Requested', hist: [{ st: 'Requested', t: CP.now(), by: CP.me.name || '' }], t: CP.now() }); commit('REQUEST: ' + (qty > 1 ? qty + ' × ' : '') + what + (note ? ' (' + note + ')' : ''), 'Resource'); return r; }
  act.req = function (preset) {
    var bg = U.modal('Request resources', '<div class="cbmenu grid">' + REQ.map(function (q) { return '<button data-rq="' + E(q) + '" class="' + (q === preset ? 'on' : '') + '">' + E(q) + '</button>'; }).join('') + '</div><div class="grid g2" style="margin-top:8px"><label class="f"><span>Other / details</span><input class="in" name="w" value="' + E(preset || '') + '"></label><label class="f"><span>How many</span>' + rideRow(1, 6) + '</label></div>',
      [{ label: 'Cancel', cls: 'ghost' }, { label: 'Request', cls: 'pri', fn: function (b) { var w = U.val(b, 'w'); if (!w) { U.toast('What are you requesting?', 'err'); return false; } addReq(w, rideVal(b, 1)); } }], { nofocus: true });
    rideWire(bg); var q = rideVal(bg, 1); if (!q) { var f = bg.querySelector('[data-rd="1"]'); if (f) f.classList.add('on'); }
    bg.addEventListener('click', function (e) { var b = e.target.closest('[data-rq]'); if (!b) return; e.preventDefault(); bg.querySelector('[name=w]').value = b.dataset.rq; bg.querySelectorAll('[data-rq]').forEach(function (x) { x.classList.toggle('on', x === b); }); });
  };
  act.reqst = function (id) {
    var r = CP.byId(inc().cbReq, id); if (!r) return;
    var bg = U.modal((r.qty > 1 ? r.qty + ' × ' : '') + r.what, '<div class="cbride">' + RST.map(function (s) { return '<button data-rs="' + s + '" class="' + (s === r.st ? 'on' : '') + '">' + s + '</button>'; }).join('') + '</div><div class="cbreqh">' + (r.hist || []).map(function (h) { return '<div><span class="mono">' + E(CP.fmtTime(h.t)) + '</span> ' + E(h.st) + (h.by ? ' · ' + E(h.by) : '') + '</div>'; }).join('') + '</div><label class="f"><span>Note (units sent, ETA)</span><input class="in" name="n" value="' + E(r.note || '') + '"></label>',
      [{ label: 'Close', cls: 'ghost' }, { label: 'Save note', cls: 'pri', fn: function (b) { r.note = U.val(b, 'n'); r.u = CP.now(); CP.touch(inc(), 'cbReq'); commit(null); } }], { nofocus: true });
    bg.addEventListener('click', function (e) { var b = e.target.closest('[data-rs]'); if (!b) return; e.preventDefault(); if (b.dataset.rs === r.st) return; r.st = b.dataset.rs; r.hist = (r.hist || []).concat([{ st: r.st, t: CP.now(), by: CP.me.name || '' }]); r.note = U.val(bg, 'n'); r.u = CP.now(); CP.touch(inc(), 'cbReq'); U.closeModal(); commit('REQUEST ' + r.st.toUpperCase() + ': ' + r.what + ' (' + Math.round(minsSince(r.t)) + ' min after request)', 'Resource'); });
  };
  function reqPanel() {
    var rs = reqs().filter(function (r) { return !/Released|Cancelled/.test(r.st) || minsSince(r.u) < 15; });
    return '<div class="cbh sm">' + I('truck') + 'Requests <span class="ct">' + reqs().filter(function (r) { return !/On scene|Released|Cancelled/.test(r.st); }).length + ' open</span></div><div class="cbreqs">' + rs.map(function (r) { return '<button class="cbreq st-' + r.st.replace(/\s/g, '').toLowerCase() + '" data-cb="reqst" data-a="' + r.id + '"><b>' + (r.qty > 1 ? r.qty + ' × ' : '') + E(r.what) + '</b><span>' + E(r.st) + ' · ' + Math.round(minsSince((r.hist || []).slice(-1)[0] ? r.hist.slice(-1)[0].t : r.t)) + 'm</span></button>'; }).join('') + '<button class="cbreq add" data-cb="req">' + I('plus') + '<span>Request</span></button></div>';
  }

  // ---------- VDOT traffic incident level (roadway) ----------
  act.tlevel = function (l) { setKV('tlevel', +l); commit('VDOT traffic incident level ' + l + ' (' + ['', 'minor: under 30 min, no or minor lane blockage', 'intermediate: 30 min to 2 hr, lane blockage', 'major: over 2 hr or roadway closed in a direction'][+l] + '): advise dispatch to notify VDOT', 'Decision'); };
  function tlevelPanel() { if (!/^(mva|vehicle)$/.test(kv('tpl', ''))) return ''; var l = kv('tlevel', 0); return '<div class="cbh sm">VDOT traffic incident level</div><div class="cbbtns c3">' + [[1, 'Minor'], [2, 'Intermediate'], [3, 'Major']].map(function (x) { return '<button class="' + (l === x[0] ? 'on' : '') + '" data-cb="tlevel" data-a="' + x[0] + '">' + x[0] + ' · ' + x[1] + '</button>'; }).join('') + '</div>'; }

  // ---------- gas / LEL correction (manual: Natural and LP Gas Emergencies) ----------
  var LEL = { 'Methane (natural gas)': [1.0, 1.0], Propane: [1.4, 1.6], Gasoline: [2.6, 3.2] };
  act.calc = function () { if (!CP.calc) return U.toast('Calculators not loaded', 'err'); var o = { tab: 'flow' }; try { var pp = CP.preplan && CP.preplan.current && CP.preplan.current(); if (pp && pp.site) { o.sqft = +pp.site.footprint_sqft || null; o.floors = Math.min(3, +pp.site.stories_above || 1); } } catch (e) {} CP.calc.open(o); };
  act.gas = function () {
    var bg = U.modal('Gas emergencies · LEL correction', '<div class="grid g2"><label class="f"><span>Meter</span>' + chips('m', ['MultiRAE', 'QRAE 3']) + '</label><label class="f"><span>Gas</span>' + chips('g', Object.keys(LEL)) + '</label></div><label class="f"><span>Screen reading (% LEL)</span><input class="in big" type="number" step="0.1" name="r"></label><div class="cblel" id="cbLel">Pick meter and gas, enter the reading.</div>' +
      '<div class="cbgasref"><div><b>Natural gas</b> vapor density ~0.6 (rises), LEL 4–15%, simple asphyxiant.</div><div><b>Propane</b> vapor density ~1.5 (sinks, pools low), LEL 2.5–9.5%. Hose streams can push vapor.</div><div class="warnbox">Never extinguish a gas fire unless the fuel can be shut off immediately.</div><div>Approach upwind · charged handline with fog + dry chem backup · meter from the perimeter inward · explosion-proof fans only · CNG / LPG: 330 ft safety zone, approach at 45°, staging 300+ ft.</div></div>',
      [{ label: 'Close', cls: 'ghost' }, { label: 'Log reading', cls: 'pri', fn: function (b) { var t = calc(b); if (!t) { U.toast('Fill in meter, gas and reading', 'err'); return false; } commit('METER: ' + t, 'Safety'); } }], { nofocus: true });
    chipWire(bg);
    function calc(b) { var m = chipVal(b, 'm')[0], g = chipVal(b, 'g')[0], r = parseFloat(U.val(b, 'r')); if (!m || !g || isNaN(r)) return ''; var f = LEL[g][m === 'MultiRAE' ? 0 : 1], a = Math.round(r * f * 10) / 10; return m + ' reads ' + r + '% LEL × ' + f + ' (' + g + ') = ' + a + '% LEL actual'; }
    var upd = function () { var el = document.getElementById('cbLel'); if (!el) return; var t = calc(bg); el.innerHTML = t ? '<b>' + E(t.split('= ')[1]) + '</b><span>' + E(t) + '</span>' : 'Pick meter and gas, enter the reading.'; };
    bg.addEventListener('click', function () { setTimeout(upd, 0); }); bg.addEventListener('input', upd);
  };

  // ---------- PEAC-WMD (AristaTek: ERG, chemicals and county sites) ----------
  act.peac = function () {
    var a = inc() ? (inc().location.desc || '') : '';
    var w = window.open('https://peacweb.aristatek.com/', 'peacwmd'); if (w) try { w.focus(); } catch (e) {}
    if (a && navigator.clipboard) navigator.clipboard.writeText(a).then(function () { U.toast('Address copied. Paste it into PEAC search.', 'ok', 5000); }).catch(function () {});
    if (!w) U.toast('Allow pop-ups for BEACON to open PEAC-WMD', 'err', 6000);
  };

  // ---------- weather at the scene (NWS) ----------
  function wxText(w) { if (!w || !w.ok) return ''; var d = w.dir != null ? compass(w.dir) : 'calm'; return 'wind ' + d + (w.mph != null ? ' ' + Math.round(w.mph) + ' mph' : '') + (w.gust ? ' g' + Math.round(w.gust) : '') + (w.f != null ? ' · ' + Math.round(w.f) + '°F' : '') + (w.rh != null ? ' · RH ' + Math.round(w.rh) + '%' : ''); }
  function compass(d) { return ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(((d % 360) + 360) % 360 / 22.5) % 16]; }
  async function loadWx(force) {
    var c = incLL() || (inc() ? null : CP.COUNTY.center); if (!c) return; var key = c[0].toFixed(2) + ',' + c[1].toFixed(2);
    if (!force && CB.wx && CB.wx.key === key && Date.now() - CB.wx.at < 10 * 60000) return;
    try {
      var hd = { headers: { Accept: 'application/geo+json' } };
      var p = await fetch('https://api.weather.gov/points/' + c[0].toFixed(4) + ',' + c[1].toFixed(4), hd).then(function (r) { return r.json(); });
      var st = await fetch(p.properties.observationStations, hd).then(function (r) { return r.json(); }); var sid = st.features[0].properties.stationIdentifier;
      var o = (await fetch('https://api.weather.gov/stations/' + sid + '/observations/latest', hd).then(function (r) { return r.json(); })).properties;
      var kmh = function (v) { return v == null ? null : v * 0.621371; };
      CB.wx = { ok: true, key: key, at: Date.now(), st: sid, obs: o.timestamp, dir: o.windDirection.value, mph: kmh(o.windSpeed.value), gust: kmh(o.windGust.value), f: o.temperature.value == null ? null : o.temperature.value * 9 / 5 + 32, rh: o.relativeHumidity.value, txt: o.textDescription || '' };
      if (inc() && !kv('wx0')) { setKV('wx0', { t: CP.now(), dir: CB.wx.dir, mph: CB.wx.mph }); log('Weather at ' + CB.wx.st + ': ' + wxText(CB.wx) + (CB.wx.txt ? ', ' + CB.wx.txt.toLowerCase() : ''), 'Event'); commit(null, null, true); }
      if (!document.getElementById('modal')) render();
    } catch (e) { CB.wx = { ok: false, key: key, at: Date.now() }; console.warn('weather', e); }
  }
  setInterval(function () { if (inc() && inc().status !== 'Closed' && navigator.onLine) loadWx(); }, 5 * 60000);
  function wxChip() { var w = CB.wx; if (!w || !w.ok) return ''; return '<span class="cbwx" title="NWS ' + E(w.st) + ' ' + E(w.txt) + '"><i style="transform:rotate(' + ((w.dir || 0) + 180) + 'deg)">➤</i>' + E(wxText(w)) + '</span>'; }
  // sunset (NOAA approximation) for wildland PAR before dark
  function sunset(lat, lng, d) { var rad = Math.PI / 180, n = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5), g = 2 * Math.PI / 365 * (n - 1), eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g)), dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g), ha = Math.acos(Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(dec)) - Math.tan(lat * rad) * Math.tan(dec)) / rad, utcMin = 720 - 4 * (lng - ha) - eq, s = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); return new Date(s.getTime() + utcMin * 60000); }

  // ---------- isolation / protective action zone on the map ----------
  act.iso = function () {
    var z = kv('iso', null) || {};
    var bg = U.modal('Isolation & protective action zone', '<p class="dim" style="margin-top:0">Distances from PEAC-WMD / ERG or the manual. Drawn around the incident pin; the protective zone points downwind using current NWS wind.</p><label class="f"><span>Isolate in all directions</span>' + chips('r', ['100 ft', '330 ft (CNG / LPG)', '100 m', '800 m (fire, many guides)', '1600 m (1 mi)']) + '</label><div class="grid g2"><label class="f"><span>or custom</span><input class="in" name="r" placeholder="e.g. 500 ft"></label><label class="f"><span>Protect downwind</span><input class="in" name="p" value="' + E(z.pTxt || '') + '" placeholder="e.g. 0.5 mi or 1.4 km"></label></div><label class="f"><span>Material / note</span><input class="in" name="n" value="' + E(z.n || '') + '" placeholder="UN1075 LPG, guide 115"></label>',
      [{ label: 'Remove zone', cls: 'ghost', fn: function () { setKV('iso', null); commit('Isolation zone removed', 'Safety'); } }, { label: 'Cancel', cls: 'ghost' }, { label: 'Set zone', cls: 'pri', fn: function (b) {
        var rt = U.val(b, 'r') || chipVal(b, 'r')[0] || '', r = toM(rt), p = toM(U.val(b, 'p')); if (!r) { U.toast('Pick or enter an isolation distance', 'err'); return false; }
        setKV('iso', { r: r, rTxt: rt.replace(/ \(.*/, ''), p: p, pTxt: U.val(b, 'p'), n: U.val(b, 'n'), t: CP.now() }); commit('ISOLATION ZONE: isolate ' + rt.replace(/ \(.*/, '') + ' in all directions' + (p ? ', protect downwind ' + U.val(b, 'p') : '') + (U.val(b, 'n') ? ' (' + U.val(b, 'n') + ')' : ''), 'Safety');
      } }], { nofocus: true });
    chipWire(bg);
    function toM(s) { var m = String(s || '').match(/([\d.]+)\s*(ft|feet|m|meters?|km|mi|miles?)?/i); if (!m) return 0; var v = +m[1], u = (m[2] || 'ft').toLowerCase(); return u.indexOf('km') === 0 ? v * 1000 : u.indexOf('mi') === 0 ? v * 1609.34 : u === 'm' || u.indexOf('meter') === 0 ? v : v * 0.3048; }
  };

  // ---------- checklist prompts (triggers from the manual) ----------
  function prompts() {
    var i = inc(); if (!i || i.status === 'Closed') return [];
    var tk = kv('tpl', 'other'), el = elMin(), mode = kv('mode', ''), cond = kv('cond', ''), out = [], P = function (id, sev, text, acts) { out.push({ id: id, sev: sev, text: text, acts: acts || [] }); };
    var parLeft = (new Date(kv('parT', i.start)).getTime() + (+kv('parEvery', 20)) * 60000 - Date.now()) / 60000;
    if (el >= 2 && marks().some(function (m) { return /^On-scene report/.test(m.label); }) && !markDone(/^On-scene report/)) P('sizeup', 'warn', 'Give the on-scene report and name command.', [['On-scene report', 'sizeup']]);
    if (parLeft < -2) P('par' + Math.floor(new Date(kv('parT', i.start)).getTime() / 60000), 'red', 'PAR is overdue by ' + Math.round(-parLeft) + ' min.', [['Record PAR', 'par']]);
    var sw = kv('modeSwitch', null); if (sw && minsSince(sw.t) < 30) P('switch' + sw.t, 'red', 'Mode changed from ' + sw.from + ' to ' + sw.to + ': Emergency Traffic, withdraw interior crews, PAR on exit.', [['Emergency Traffic', 'etraffic'], ['Record PAR', 'par']]);
    if (recentWatch().length >= 2) P('watch' + recentWatch()[0].t, 'red', recentWatch().length + ' MAYDAY watch-out phrases in 10 min: consider PAR, withdrawing, or changing mode.', [['Record PAR', 'par'], ['Emergency Traffic', 'etraffic']]);
    if (kv('mayResolved') && minsSince(kv('mayResolved')) < 60) P('mayafter' + kv('mayResolved'), 'warn', 'After the MAYDAY: reaffirm or change the mode, notify chiefs and family, quarantine gear and artifacts.');
    if (tk === 'structure' || (tk === 'alarm' && /Fire showing|Working fire/.test(cond))) {
      if (el >= 5 && !markDone(/^360/)) P('360', 'warn', '360 report not given yet (all 6 sides, Charlie side, basement, mode, hazards).', [['360 report', 'r360']]);
      if (el >= 3 && (!mode || mode === 'Investigating') && /Smoke|Fire|Working/.test(cond)) P('mode', 'warn', 'Declare the operational mode: Rescue, Interior Attack, Exterior Attack or Defensive.');
      if (mode === 'Interior Attack' && !ritStaffed()) P('ritint', 'red', 'Interior Attack: RIT or an On-Deck crew (2-Out) must be in place before entry.');
      if (mode === 'Rescue' && !ritStaffed() && minsSince(kv('modeT', i.start)) >= 5) P('ritres', 'warn', 'Rescue Mode: establish RIT or On-Deck (2-Out) as soon as practicable.');
      if (cond === 'Working fire' && minsSince(kv('wfT', i.start)) >= 3 && !reqs().some(function (r) { return /alarm/i.test(r.what); })) P('alarm2', 'info', 'Working fire: need more firefighting companies? A Second Alarm brings 2 more fire departments.', [['Request 2nd alarm', 'req', 'Second alarm (2 FDs)']]);
      if (el >= 10 && !markDone(/Water supply/)) P('water', 'warn', '10 minutes: water supply plan not marked established (hydrant lay, tanker shuttle, nurse tanker).');
      if (el >= 20 && isInside(mode) && !markDone(/Primary search/)) P('primary', 'warn', '20 minutes without Primary Search Complete: reassess the mode, resources and air.', [['CAN report', 'can']]);
      if (el >= 25 && el < 41 && isInside(mode)) P('window', 'info', 'Entering the highest MAYDAY window (26 to 40 min on scene): check air, rotate crews, PAR.', [['Record PAR', 'par']]);
      if (markDone(/Fire control/) && !markDone(/Loss stopped/) && el >= 30) P('loss', 'info', 'Fire control marked: confirm Loss Stopped when salvage is done.');
    }
    if (tk === 'alarm' && /Fire showing|Working fire/.test(cond) && (!mode || mode === 'Investigating')) P('alarmfire', 'red', 'Fire found on an alarm: give an updated size-up with the operational mode and consider a Working Fire.', [['On-scene report', 'sizeup']]);
    if (tk === 'mva' || tk === 'vehicle') {
      if (el >= 3 && !markDone(/Work area blocked/)) P('block', 'warn', 'Block the work area (fend-off, pump panel to the work area). Request VDOT early on highways.', [['Request VDOT', 'req', 'VDOT traffic control']]);
      if (el >= 10 && !kv('tlevel')) P('tlevel', 'info', 'Set the VDOT traffic incident level (1 minor, 2 intermediate, 3 major).', [['Level 1', 'tlevel', '1'], ['Level 2', 'tlevel', '2'], ['Level 3', 'tlevel', '3']]);
      if (kv('tlevel') === 3 && el >= 105) P('queue', 'warn', 'Near 2 hours of closure: plan for the trapped queue with VDOT and VSP (open a lane or shoulder, crossover, contra-flow to the nearest exit, Salem TOC detours).');
    }
    if (tk === 'mva') {
      if (el >= 5 && !markDone(/Triage report/)) P('triage', 'warn', 'Give the triage report (immediate, delayed, minor, deceased) and request resources.', [['Triage report', 'triage']]);
      if (cond === 'Entrapment' && el >= 10 && !reqs().some(function (r) { return /air medical/i.test(r.what); })) P('lz', 'info', 'Entrapment past 10 minutes: consider air medical. Land off the roadway when you can.', [['Request air medical', 'req', 'Air medical (LG)']]);
    }
    if (tk === 'brush') {
      if (el >= 10 && !markDone(/LCES/)) P('lces', 'warn', 'LCES: post lookouts, confirm communications, identify escape routes and safety zones.');
      var c = incLL(); if (c) { var ss = sunset(c[0], c[1], new Date()), toDark = (ss - Date.now()) / 60000; if (toDark > 0 && toDark <= 45) P('dusk' + ss.toDateString(), 'warn', 'Sunset in ' + Math.round(toDark) + ' min: PAR at least 30 min before dark, then hourly at night.', [['Record PAR', 'par']]); }
      var w0 = kv('wx0', null); if (w0 && CB.wx && CB.wx.ok && CB.wx.dir != null && w0.dir != null) { var dd = Math.abs(((CB.wx.dir - w0.dir) + 540) % 360 - 180); if (dd >= 45 || (CB.wx.mph || 0) - (w0.mph || 0) >= 10) P('wind' + Math.round(CB.wx.dir / 45), 'red', 'Wind has changed (' + wxText(CB.wx) + '): recheck escape routes and safety zones, PAR.', [['Record PAR', 'par']]); }
    }
    if (kv('mci')) { var lv = mciLevel(mciCounts().total || (kv('mci').est || 0)); if (lv <= 2 && !markDone(/RHCC/)) P('rhcc', 'red', 'MCI Level ' + lv + ': notify RHCC at 1-866-679-7422.'); }
    if (tk === 'hazard' && el >= 1) P('gas', 'info', 'Gas or hazmat: approach upwind, charged handline with fog and dry chem, meter from the perimeter in. PEAC-WMD has the ERG and chemical data.', [['PEAC-WMD', 'peac'], ['LEL calculator', 'gas']]);
    var st = kv('pr', {}) || {};
    return out.filter(function (p) { var s = st[p.id]; return !s || (s.snooze && Date.now() > s.snooze); });
  }
  act.prdone = function (id) { var st = Object.assign({}, kv('pr', {}) || {}), p = prompts().find(function (x) { return x.id === id; }); st[id] = { done: CP.now() }; setKV('pr', st); commit(p ? 'Checklist: ' + p.text + ' (acknowledged)' : null, 'Decision'); };
  act.prlater = function (id) { var st = Object.assign({}, kv('pr', {}) || {}); st[id] = { snooze: Date.now() + 5 * 60000 }; setKV('pr', st); commit(null, null, true); render(); };
  act.pract = function (a) { var p = String(a).split('|'); if (act[p[0]]) act[p[0]](p[1]); };
  function promptBar() {
    var ps = prompts(); if (!ps.length) return ''; var sev = { red: 0, warn: 1, info: 2 }; ps.sort(function (a, b) { return sev[a.sev] - sev[b.sev]; });
    var show = CB.allPr ? ps : ps.slice(0, 2);
    return '<div class="cbprompts">' + show.map(function (p) { return '<div class="cbprompt ' + p.sev + '"><div class="t">' + I(p.sev === 'info' ? 'check' : 'warn') + '<span>' + E(p.text) + '</span></div><div class="a">' + p.acts.map(function (x) { return '<button class="btn sm' + (p.sev === 'red' ? ' red' : '') + '" data-cb="pract" data-a="' + E(x[1] + (x[2] ? '|' + x[2] : '')) + '">' + E(x[0]) + '</button>'; }).join('') + '<button class="btn sm ghost" data-cb="prlater" data-a="' + E(p.id) + '">Later</button><button class="btn sm ghost" data-cb="prdone" data-a="' + E(p.id) + '">' + I('check') + 'Done</button></div></div>'; }).join('') + (ps.length > 2 ? '<button class="cbprmore" data-cb="prall">' + (CB.allPr ? 'Show fewer' : '+' + (ps.length - 2) + ' more checklist items') + '</button>' : '') + '</div>';
  }
  act.prall = function () { CB.allPr = !CB.allPr; render(); };

  // ---------- incident report: everything that happened, ready to print or save as PDF ----------
  function report() {
    var i = inc(), all = AL(i.resources), lg = AL(i.log), dur = function (a, b) { if (!a) return ''; var m = Math.round(((b ? new Date(b) : new Date()) - new Date(a)) / 60000); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min'; };
    var row = function (c) { return '<tr>' + c.map(function (x) { return '<td>' + E(x == null ? '' : x) + '</td>'; }).join('') + '</tr>'; };
    var tbl = function (h, rows) { return '<table><thead><tr>' + h.map(function (x) { return '<th>' + E(x) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table>'; };
    var asgName = function (id) { var a = CP.byId(i.assignments, id); return a ? aName(a) : ''; };
    var body = '<div class="k">BOTETOURT COUNTY EMERGENCY MANAGEMENT · ' + E(CP.BRAND) + ' COMMAND BOARD</div><h1>Incident report: ' + E(i.location.desc || i.name) + '</h1>' +
      '<div class="sub">' + E(i.number) + ' · ' + E(TEMPLATES[kv('tpl', 'other')] ? TEMPLATES[kv('tpl', 'other')].n : i.type) + (i.exercise ? ' · PRACTICE' : '') + ' · Status ' + E(i.status) + '</div>' +
      (kv('preplan', null) ? '<p><b>Preplan used:</b> ' + E((kv('preplan').id || '') + ' · ' + (kv('preplan').name || '') + (kv('preplan').appr ? ' · approved ' + new Date(kv('preplan').appr).toLocaleDateString() : '') + ' · loaded ' + CP.fmtTime(kv('preplan').at) + ' by ' + (kv('preplan').by || '') + ' (' + (kv('preplan').n || 0) + ' map symbols)') + '</p>' : '') + (kv('call', null) ? '<p><b>Call type:</b> ' + E(kv('call').type) + ' · <b>Recommended response:</b> ' + E(kv('call').resp || 'none') + '</p>' : '') + (kv('mci', null) ? '<p><b>MCI declared</b> ' + E(CP.fmtDT(kv('mci').t)) + ' · patients ' + mciCounts().total + ' (red ' + mciCounts().red + ', yellow ' + mciCounts().yellow + ', green ' + mciCounts().green + ', black ' + mciCounts().black + ')</p>' : '') +
      tbl(['Started', 'Closed', 'Duration', 'Incident Commander', 'Final strategy', 'Conditions', 'Units'], [row([CP.fmtDT(i.start), i.closed ? CP.fmtDT(i.closed) : 'Open', dur(i.start, i.closed || null), CP.personName(i, 'IC'), kv('mode', ''), kv('cond', ''), all.length])]) +
      (function () { var ps = photos(), wbs = wbImages(); return (ps.length ? '<h2>Scene photos</h2><div style="display:flex;flex-wrap:wrap;gap:8px">' + ps.map(function (p) { return '<figure style="margin:0;width:150px"><img src="' + p.th + '" style="width:150px;border-radius:4px"><figcaption style="font-size:10px">' + E(CP.fmtTime(p.t)) + (p.cap ? ' · ' + E(p.cap) : '') + '</figcaption></figure>'; }).join('') + '</div><p style="font-size:10px;color:#555">Full-size photos: county ArcGIS, tag "' + E(inc().number) + '".</p>' : '') + wbs.map(function (w, k) { return '<h2>Whiteboard' + (wbs.length > 1 || w.n !== 'Page 1' ? ': ' + E(w.n) : '') + '</h2><img src="' + w.url + '" style="width:100%;max-width:700px;border-radius:6px;page-break-inside:avoid">'; }).join(''); })() + '<h2>Benchmarks</h2>' + tbl(['Benchmark', 'Time', 'Into incident', 'By'], marks().map(function (m) { return row([m.label, m.t ? CP.fmtTime(m.t) : 'not reached', m.t ? dur(i.start, m.t) : '', m.by]); })) +
      (function () { var st = staff(), rows = [['Command name', kv('cmdName', '')], ['Safety Officer', st.safety], ['PIO', st.pio], ['Liaison', st.liaison], ['Unified Command', (st.uc || []).join(', ') + (st.ucrep ? ' (' + st.ucrep + ')' : '')], ['Tactical channel(s)', [st.tac, st.tac2].filter(Boolean).join(' · ')], ['Command post', st.cp], ['Accountability collection point', st.acp], ['Weather', CB.wx && CB.wx.ok ? wxText(CB.wx) + ' (NWS ' + CB.wx.st + ')' : ''], ['VDOT traffic level', kv('tlevel', '') || '']].filter(function (x) { return x[1]; }); return rows.length ? '<h2>Command</h2>' + tbl(['Item', 'Detail'], rows.map(function (x) { return row(x); })) : ''; })() +
      (reqs().length ? '<h2>Resource requests</h2>' + tbl(['Request', 'Qty', 'Status', 'Requested', 'History', 'Note'], reqs().map(function (r) { return row([r.what, r.qty, r.st, CP.fmtTime(r.t), (r.hist || []).map(function (h) { return CP.fmtTime(h.t) + ' ' + h.st; }).join(' → '), r.note]); })) : '') +
      '<h2>Units</h2>' + tbl(['Unit', 'Riding', 'Type', 'Agency', 'Arrived', 'Last assignment', 'Status', 'Released', 'Time on scene', 'Note'], all.map(function (r) { return row([r.name + (r.parent ? ' (split)' : ''), r.persons || '', r.kind, r.agency, r.arrived || r.checkin ? CP.fmtTime(r.arrived || r.checkin) : '', asgName(r.assign) || (lg.slice().reverse().find(function (l) { return l.text.indexOf(r.name + ' assigned to ') === 0; }) || { text: '' }).text.replace(r.name + ' assigned to ', ''), r.status, r.released ? CP.fmtTime(r.released) : '', dur(r.arrived || r.checkin, r.released || i.closed || null), r.note || '']); })) +
      (syms().length || Object.keys(sides()).length ? '<h2>Map</h2>' + tbl(['Symbol', 'Label', 'Placed', 'By'], SIDES.filter(function (x) { return sides()[x]; }).map(function (x) { return row(['Side ' + x, '', CP.fmtTime(sides()[x].t), sides()[x].by]); }).concat(syms().map(function (o) { var d = symDef(o.k); return row([d.n + (d.zone ? ' (' + (+o.r || d.r) + ' ft)' : ''), o.lbl, CP.fmtTime(o.t), o.by]); }))) : '') +
      '<h2>Divisions & groups</h2>' + tbl(['Assignment', 'Supervisor', 'Task', 'Last CAN report'], asgs().map(function (a) { return row([aName(a), a.reportTo, a.work, a.cbCan]); })) +
      '<h2>Safety: PAR and MAYDAY</h2>' + tbl(['Time', 'Entry'], lg.filter(function (l) { return /^(PAR|MAYDAY)/.test(l.text); }).map(function (l) { return row([CP.fmtTime(l.ts), l.text]); }).concat(lg.some(function (l) { return /^(PAR|MAYDAY)/.test(l.text); }) ? [] : [row(['', 'No PAR or MAYDAY recorded'])])) +
      '<h2>Complete timeline</h2>' + tbl(['Time', 'Elapsed', 'Category', 'Entry', 'By'], lg.map(function (l) { return row([CP.fmtTime(l.ts), dur(i.start, l.ts), l.cat, l.text, l.author]); })) +
      '<div class="foot">Generated ' + E(CP.fmtDT(CP.now())) + ' by ' + E(CP.me.name || '') + '. The same record is in Command Post (Reports: ICS 201, 211, 214) and in county ArcGIS (BOCO_Command_Post).</div>';
    var css = '<style>body{font:12px/1.35 Arial,sans-serif;color:#111;margin:24px}h1{font:800 18px Arial;margin:2px 0}h2{font:700 13px Arial;margin:16px 0 6px;border-bottom:2px solid #0B1A2B;text-transform:uppercase;letter-spacing:.5px}.k{font:700 10px Arial;letter-spacing:2px;color:#555}.sub{color:#444;margin-bottom:10px}table{width:100%;border-collapse:collapse;margin-bottom:6px}th,td{border:1px solid #bbb;padding:4px 6px;text-align:left;vertical-align:top}th{background:#eef1f5;font-size:11px}.foot{margin-top:16px;font-size:10px;color:#666}@media print{button{display:none}}</style>';
    var html = '<!doctype html><html><head><meta charset="utf-8"><title>Incident report ' + E(i.number) + '</title>' + css + '</head><body>' + body + '</body></html>';
    var fname = 'Incident report ' + i.number + ' ' + (i.location.desc || '').replace(/[^\w ,-]+/g, '').slice(0, 40) + '.html';
    var bg = U.modal('Incident report', '<div class="cbreport">' + body + '</div>', [{ label: I('down') + 'Download', cls: 'ghost', fn: function () { saveFile(fname, html, 'text/html'); return false; } }, { label: I('print') + 'Print / save as PDF', cls: 'pri', fn: function () {
      if (CP.native) { CP.native({ type: 'print', html: html, name: fname.replace(/\.html?$/i, '') }); return false; }
      var w = window.open('', '_blank'); if (w) { w.document.write(html + '<script>setTimeout(function(){print()},300)<\/script>'); w.document.close(); } else { U.download(fname, html, 'text/html'); U.toast('Downloaded. Open it and print to save a PDF.', 'ok', 6000); } return false; } }, { label: 'Close', cls: 'ghost' }].slice(0, 2).concat(sendBtns(html, fname)).concat([{ label: 'Close', cls: 'ghost' }]), { wide: true });
    return bg;
  }

  // =================== autosave ===================
  // 1. Every change is written to this tablet at once (as before).
  // 2. Signed in and online: every change goes to county ArcGIS within a second, and every 2 minutes anything not yet
  //    confirmed is sent again. Once it is in ArcGIS, any signed-in tablet, phone or Command Post can open it, even if this iPad dies.
  // 3. Every 2 minutes (and when the iPad sleeps or the app is closed) a copy also goes into a second store on the
  //    tablet (IndexedDB, last 6 copies per incident), so a damaged or full main store can be recovered.
  var AUTOSAVE_MS = 120000, SDB = null;
  function sdb() { return SDB || (SDB = new Promise(function (ok, no) { try { var r = indexedDB.open('beacon-cb-autosave', 1); r.onupgradeneeded = function () { r.result.createObjectStore('inc', { keyPath: 'id' }); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; } catch (e) { no(e); } })); }
  function idb(mode, fn) { return sdb().then(function (db) { return new Promise(function (ok, no) { var tx = db.transaction('inc', mode), st = tx.objectStore('inc'), out = fn(st); tx.oncomplete = function () { ok(out && typeof IDBRequest !== 'undefined' && out instanceof IDBRequest ? out.result : out); }; tx.onerror = function () { no(tx.error); }; }); }); }
  async function snapshot() {
    var i = inc(); if (!i || CB.snapU === i.updated) return; var u = i.updated, copy = JSON.stringify(i);
    try {
      var rec = await idb('readonly', function (st) { return st.get(i.id); }) || { id: i.id, snaps: [] };
      rec.name = i.name; rec.status = i.status; rec.t = Date.now(); rec.snaps = (rec.snaps || []).concat([{ t: Date.now(), u: u, doc: copy }]).slice(-6);
      await idb('readwrite', function (st) { return st.put(rec); }); CB.snapU = u; CB.snapT = Date.now();
    } catch (e) { console.warn('autosave copy', e); }
  }
  function autosave(why) {
    var i = inc(); if (!i) return;
    CP.store.put(i); snapshot(); nativeSave(i);
    if (A.status === 'on' && !CB.saving && CB.pushedU !== i.updated) push();
    else if (A.signedIn() && A.status !== 'on' && CP.sync) CP.sync.markIncident(i.id);
    paintSync();
  }
  setInterval(function () { autosave('timer'); }, AUTOSAVE_MS);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') autosave('hidden'); });
  window.addEventListener('pagehide', function () { autosave('close'); });
  // Command Board home: copies in the second store that are newer than (or missing from) the main store
  async function recoverable() {
    try {
      var all = await idb('readonly', function (st) { return st.getAll(); }) || [];
      return all.filter(function (r) { var last = (r.snaps || []).slice(-1)[0]; if (!last) return false; var have = CP.store.get(r.id); return !have || (have.updated || '') < (last.u || ''); })
        .filter(function (r) { return Date.now() - r.t < 14 * 864e5; }).sort(function (a, b) { return b.t - a.t; });
    } catch (e) { return []; }
  }
  act.recover = async function () {
    var list = await recoverable(); if (!list.length) { U.toast('Nothing to recover on this tablet', 'ok'); return; }
    var bg = U.modal('Recover autosaved boards', '<p class="dim" style="margin-top:0">These copies are newer than what the board list has on this tablet.</p><div class="cbmenu">' + list.map(function (r) { var l = r.snaps[r.snaps.length - 1]; return '<button data-rid="' + E(r.id) + '">' + E(r.name || r.id) + ' · autosaved ' + E(CP.fmtDT(new Date(l.t).toISOString())) + '</button>'; }).join('') + '</div>', [{ label: 'Close', cls: 'ghost' }], { nofocus: true });
    bg.addEventListener('click', function (e) { var b = e.target.closest('[data-rid]'); if (!b) return; e.preventDefault(); var r = list.find(function (x) { return x.id === b.dataset.rid; }); var doc = JSON.parse(r.snaps[r.snaps.length - 1].doc), have = CP.store.get(r.id), m = have ? CP.merge(have, doc) : doc; CP.store.put(m); if (A.signedIn() && CP.sync) CP.sync.markIncident(m.id); U.closeModal(); openBoard(m.id).then(function () { if (inc()) commit('Board recovered from the tablet autosave copy', 'Event', true); }); });
  };
  function saveState() {
    var i = inc(); if (!i) return '';
    if (A.status === 'on') return CB.saving ? 'Saving…' : CB.pushedU === i.updated && CB.savedT ? 'Saved to ArcGIS ' + CP.fmtTime(new Date(CB.savedT).toISOString()) : 'Sending…';
    if (A.signedIn()) return 'Offline · saved on iPad · sends when back online';
    return 'On this iPad only · sign in to share';
  }


  // =================== app (iPhone / iPad) extras ===================
  // A copy of the open board goes to the app's own storage on every autosave: it survives the browser data being cleared
  // and is what "Recover" offers if the iPad's page storage is ever lost.
  function nativeSave(i) { if (!CP.native || !i) return; try { if (CB.natU === i.updated) return; CB.natU = i.updated; var c = CP.clone(i); delete c.arc; CP.native({ type: 'backup', id: i.id, name: i.name, updated: i.updated, status: i.status, json: JSON.stringify(c) }); } catch (e) {} }
  // alarms the iPad raises even when it is locked or another app is open: PAR due, and elapsed-time marks
  function alarms() {
    if (!CP.native) return; var i = inc(), out = [];
    if (i && i.status !== 'Closed' && !phone()) {
      var parDue = new Date(kv('parT', i.start)).getTime() + (+kv('parEvery', 20)) * 60000, st = new Date(i.start).getTime(), nm = i.location.desc || i.name;
      if (parDue > Date.now()) out.push({ id: 'par', at: parDue, title: 'PAR due', body: nm + ': ' + ppl(onScene()) + ' on scene. Record PAR.', sound: 'alert' });
      for (var m = 10; m <= 120; m += 10) { var t = st + m * 60000; if (t > Date.now()) { out.push({ id: 'el' + m, at: t, title: m + ' minutes on scene', body: nm, sound: 'soft' }); if (out.length > 6) break; } }
    }
    var sig = JSON.stringify(out.map(function (a) { return a.id + a.at; })); if (sig === CB.alarmSig) return; CB.alarmSig = sig;
    CP.native({ type: 'alarms', items: out });
  }
  act.guestcode = async function () {
    if (!CP.gate.can('Command')) { U.toast('Only Command can hand out incident codes.', 'err'); return; }
    try {
      // the code only works once the board is in ArcGIS (a board started with no connection hasn't been sent yet)
      if (A.own) { var have = await A.req(A.own.url + '/0/query', { where: 'incident_key = ' + A.sq(inc().id), returnCountOnly: true }).catch(function (e) { if (e.offline) throw e; return { count: 1 }; }); if (!have.count) { U.modal('Incident code', '<p><b>This board hasn\'t reached ArcGIS yet</b>, so a code for it wouldn\'t work. It sends as soon as this iPad has a connection; the bar at the top shows what is still waiting.</p><p>Try again in a minute.</p>', [{ label: 'OK', cls: 'pri' }]); push(); return; } }
      var r = await fetch(CP.gate.url.replace(/\/$/, '') + '/guest-code?incident=' + encodeURIComponent(inc().id), { headers: { Authorization: 'Bearer ' + CP.gate.token } }).then(function (x) { return x.json(); });
      if (!r.code) throw new Error((r.error && r.error.message) || 'No code');
      var qr = ''; try { if (window.qrcode) { var q = qrcode(0, 'M'); q.addData('beacon-incident:' + r.code); q.make(); qr = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } } catch (e) {}
      U.modal('Incident code', '<p>Mutual-aid officers sign in to the Command Board app with <b>"I have an incident code"</b>, their name and this code. They see this incident only, view-only, until it closes.</p><div class="cbgcode">' + E(r.code) + '</div>' + (qr ? '<div class="cbgqr">' + qr + '</div>' : ''), [{ label: 'Done', cls: 'pri' }]);
      log('Incident code given out for mutual-aid viewing', 'Event'); commit(null, null, true);
    } catch (e) { U.toast(e.offline || !navigator.onLine ? 'Needs a connection to make a code.' : E(e.message), 'err'); }
  };
  // Hand off: send everything now, confirm it is in ArcGIS, then the next iPad opens it from Running incidents
  act.handoff = async function () {
    var i = inc(); if (!i) return;
    if (A.status !== 'on') { U.modal('Hand off', '<p><b>No connection.</b> The board can\'t be confirmed in ArcGIS right now.</p><p>Hand off with a file instead: Save board to a file, then AirDrop it to the other iPad and open it there.</p>', [{ label: 'Save board to a file', cls: 'pri', fn: function () { act.backup(); } }, { label: 'Close', cls: 'ghost' }]); return; }
    U.toast('Sending everything…', 'ok');
    CB.pushedU = null; await push();
    if (CB.pushedU === inc().updated) U.modal('Ready to hand off', '<p>' + I('check') + ' <b>Saved to ArcGIS at ' + E(CP.fmtTime(new Date(CB.savedT).toISOString())) + '.</b></p><p>On the other iPad: open Command Board → Running incidents → <b>' + E(i.name) + '</b>. Transfer command there.</p>', [{ label: 'Done', cls: 'pri' }]);
    else U.modal('Not confirmed yet', '<p>The last changes have not reached ArcGIS. Try again, or hand off with a file (Save board to a file → AirDrop).</p>', [{ label: 'Try again', cls: 'pri', fn: function () { setTimeout(act.handoff, 50); } }, { label: 'Save board to a file', cls: 'ghost', fn: function () { act.backup(); } }]);
  };
  act.users = function () { if (CP.gate && CP.gate.users) CP.gate.users(); };
  act.signout = function () { sure('Sign out on this device?', 'Boards stay saved on this device. You will need an email code to sign back in.', 'Sign out', function () { autosave('signout'); CP.native({ type: 'signout' }); }); };
  // the app hands back a board kept in its own storage
  window.__beaconRestore = function (json) { try { var i = JSON.parse(json), have = CP.store.get(i.id), m = have ? CP.merge(have, i) : i; m.arc = (have && have.arc) || { auto: { incident: false, facilities: false } }; CP.store.put(m); openBoard(m.id); } catch (e) { U.toast('Could not open that saved board', 'err'); } };

  // =================== ImageTrend export (NERIS-shaped) ===================
  // ImageTrend Elite builds the fire report from CAD (incident number, dispatch and unit times). The board adds what CAD
  // does not know: tactical benchmarks, staffing, command, assignments, PAR/MAYDAY and a narrative. The export is keyed by
  // the CAD incident number so it lines up with the report Elite already created from CAD.
  // Field names follow the NERIS incident schema (tactic_timestamps, unit_responses); the ImageTrend admin confirms the mapping.
  var NERIS_TS = [
    ['command_established', /command established|^MCI declared|^Size-up/i],
    ['completed_sizeup', /^360 complete|^Scene size-up complete|^Size-up · victims located|^360 \/ lookouts/i],
    ['water_on_fire', /^Water on fire/i],
    ['primary_search_begin', /^Primary search (started|begun)/i],
    ['primary_search_complete', /^Primary search complete/i],
    ['fire_knocked_down', /^Knockdown/i],
    ['fire_under_control', /^Fire control|^Contained|^Forward spread stopped/i],
    ['extrication_complete', /^Rescue\/Extrication completed/i],
    ['suppression_complete', /^Loss stopped|^Mop-up complete/i]
  ];
  function isoLocal(t) { if (!t) return null; var d = new Date(t); if (isNaN(d)) return null; var o = -d.getTimezoneOffset(), sg = o >= 0 ? '+' : '-'; o = Math.abs(o); return d.getFullYear() + '-' + CP.pad(d.getMonth() + 1) + '-' + CP.pad(d.getDate()) + 'T' + CP.pad(d.getHours()) + ':' + CP.pad(d.getMinutes()) + ':' + CP.pad(d.getSeconds()) + sg + CP.pad(Math.floor(o / 60)) + ':' + CP.pad(o % 60); }
  function cadNoOf(i) { i = i || inc(); var k = kv('cadNo', ''); if (k) return String(k); var c = AL(i.calls)[0]; return c ? String(c.callid) : ''; }
  function tacticTimes() {
    var out = {}, lg = AL(inc().log);
    NERIS_TS.forEach(function (n) {
      var m = marks().find(function (x) { return x.t && n[1].test(x.label); });
      var l = m ? null : lg.find(function (x) { return n[1].test(String(x.text || '').replace(/^Benchmark: /, '')); });
      out[n[0]] = m ? m.t : l ? l.ts : null;
    });
    if (!out.command_established) out.command_established = inc().start || null;
    return out;
  }
  function unitTimeline(r, lg) { return lg.filter(function (l) { return String(l.text || '').indexOf(r.name + ' assigned to ') === 0; }).map(function (l) { return { time: isoLocal(l.ts), assignment: l.text.slice((r.name + ' assigned to ').length) }; }); }
  function narrative() {
    var i = inc(), call = kv('call', null), st = staff(), out = [];
    var first = AL(i.resources).filter(function (r) { return r.arrived; }).sort(function (a, b) { return a.arrived < b.arrived ? -1 : 1; })[0];
    out.push((call ? call.type.replace(/^F - /, '') : (TEMPLATES[kv('tpl', 'other')] || {}).n || i.type) + ' at ' + (i.location.desc || i.name) + '.' + (first ? ' First unit on scene: ' + first.name + ' at ' + CP.fmtTime(first.arrived) + '.' : ''));
    if (kv('cond', '')) out.push('Conditions: ' + kv('cond', '') + '.');
    if (kv('mode', '')) out.push('Strategy: ' + kv('mode', '') + '.');
    var ic = CP.personName(i, 'IC'); if (ic) out.push((kv('cmdName', '') ? kv('cmdName', '') + ' established' : 'Command established') + '; IC ' + ic + '.');
    if (st.safety) out.push('Safety Officer: ' + st.safety + '.');
    var done = marks().filter(function (m) { return m.t; }); if (done.length) out.push('Benchmarks: ' + done.map(function (m) { return m.label + ' ' + CP.fmtTime(m.t); }).join('; ') + '.');
    var asg = asgs().map(function (a) { var us = AL(i.resources).filter(function (r) { return r.assign === a.id || unitTimeline(r, AL(i.log)).some(function (x) { return x.assignment === aName(a); }); }); return us.length ? aName(a) + ': ' + us.map(function (r) { return r.name; }).join(', ') : ''; }).filter(Boolean);
    if (asg.length) out.push('Assignments: ' + asg.join('; ') + '.');
    var par = AL(i.log).filter(function (l) { return /^PAR/.test(l.text); }).length; if (par) out.push(par + ' PAR check(s) logged.');
    var may = AL(i.log).filter(function (l) { return /^MAYDAY/.test(l.text); }); if (may.length) out.push(may.map(function (l) { return CP.fmtTime(l.ts) + ' ' + l.text; }).join(' '));
    if (reqs().length) out.push('Requests: ' + reqs().map(function (r) { return (r.qty > 1 ? r.qty + ' × ' : '') + r.what + ' (' + r.st + ')'; }).join('; ') + '.');
    var notes = AL(i.log).filter(function (l) { return /Decision|Communication/.test(l.cat) && !/^(PAR|MAYDAY|Benchmark)/.test(l.text); }).slice(-15); if (notes.length) out.push('Key entries: ' + notes.map(function (l) { return CP.fmtTime(l.ts) + ' ' + l.text; }).join(' | '));
    if (i.closed) out.push('Command terminated ' + CP.fmtTime(i.closed) + '.');
    return out.join(' ').replace(/\s+/g, ' ').slice(0, 7900);
  }
  function exportData() {
    var i = inc(), lg = AL(i.log), cadNo = cadNoOf(i), call = kv('call', null), st = staff(), tt = tacticTimes();
    var units = AL(i.resources).filter(function (r) { return !r.parent; });
    return {
      format: 'BEACON Command Board export for ImageTrend Elite (NERIS-shaped)', version: 1, exported: isoLocal(CP.now()), exported_by: CP.me.name || '',
      practice: !!i.exercise,
      dispatch: { incident_number: cadNo || null, call_type: call ? call.type : null, recommended_response: call ? call.resp : null, cad_calls: AL(i.calls).map(function (c) { return { incident_number: String(c.callid), call_type: c.type || null, address: c.addr || null }; }) },
      base: {
        board_incident_number: i.number, board_incident_id: i.id, incident_name: i.name,
        location: { address: i.location.desc || null, latitude: i.location.lat !== '' && i.location.lat != null ? +i.location.lat : null, longitude: i.location.lng !== '' && i.location.lng != null ? +i.location.lng : null },
        board_type: (TEMPLATES[kv('tpl', 'other')] || {}).n || i.type, conditions_on_arrival: kv('cond', '') || null, strategy: kv('mode', '') || null,
        start: isoLocal(i.start), closed: isoLocal(i.closed), outcome_narrative: narrative()
      },
      tactic_timestamps: Object.keys(tt).reduce(function (o, k) { o[k] = isoLocal(tt[k]); return o; }, {}),
      command: { command_name: kv('cmdName', '') || null, incident_commander: CP.personName(i, 'IC') || null, safety_officer: st.safety || null, pio: st.pio || null, unified_command: st.uc || [], tactical_channels: [st.tac, st.tac2].filter(Boolean), command_post: st.cp || null, accountability_point: st.acp || null,
        transfers: lg.filter(function (l) { return /command (transferred|to )|has command|Transfer/i.test(l.text) && l.cat === 'Decision'; }).map(function (l) { return { time: isoLocal(l.ts), entry: l.text }; }) },
      unit_responses: units.map(function (r) { var splits = AL(i.resources).filter(function (x) { return x.parent === r.id; }); return {
        reported_unit_id: r.name, unit_type: r.kind || null, agency: r.agency || null, staffing: (+r.persons || 0) + splits.reduce(function (s, x) { return s + (x.status === 'Released' ? 0 : +x.persons || 0); }, 0) || null,
        dispatch: null, enroute_to_scene: isoLocal(r.enr), on_scene: isoLocal(r.arrived), unit_clear: isoLocal(r.released), status_at_export: r.status,
        assignments: unitTimeline(r, lg), note: r.note || null }; }),
      benchmarks: marks().map(function (m) { return { benchmark: m.label, time: isoLocal(m.t), by: m.by || null }; }),
      safety: { par_checks: lg.filter(function (l) { return /^PAR/.test(l.text); }).map(function (l) { return { time: isoLocal(l.ts), entry: l.text }; }), mayday: lg.filter(function (l) { return /^MAYDAY/.test(l.text); }).map(function (l) { return { time: isoLocal(l.ts), entry: l.text }; }) },
      resource_requests: reqs().map(function (r) { return { request: r.what, quantity: r.qty, status: r.st, requested: isoLocal(r.t), note: r.note || null }; }),
      mci: kv('mci', null) ? Object.assign({ declared: isoLocal(kv('mci').t) }, mciCounts()) : null,
      timeline: lg.map(function (l) { return { time: isoLocal(l.ts), category: l.cat, entry: l.text, by: l.author || null }; })
    };
  }
  function exportCsvs(d) {
    var units = U.csv([['CAD incident #', 'Unit', 'Type', 'Agency', 'Staffing', 'En route', 'On scene', 'Clear', 'Status', 'Assignments']].concat(d.unit_responses.map(function (u) { return [d.dispatch.incident_number || '', u.reported_unit_id, u.unit_type, u.agency, u.staffing, u.enroute_to_scene, u.on_scene, u.unit_clear, u.status_at_export, u.assignments.map(function (a) { return a.time.slice(11, 16) + ' ' + a.assignment; }).join(' | ')]; })));
    var times = U.csv([['CAD incident #', 'NERIS field', 'Time']].concat(Object.keys(d.tactic_timestamps).map(function (k) { return [d.dispatch.incident_number || '', k, d.tactic_timestamps[k] || '']; })).concat([[]]).concat([['CAD incident #', 'Benchmark', 'Time', 'By']]).concat(d.benchmarks.map(function (b) { return [d.dispatch.incident_number || '', b.benchmark, b.time || 'not reached', b.by || '']; })));
    return { units: units, times: times };
  }
  function exportName(d, ext) { return 'ImageTrend ' + (d.dispatch.incident_number || d.base.board_incident_number) + ' ' + (d.base.location.address || '').replace(/[^\w ,-]+/g, '').slice(0, 30).trim() + ext; }
  act.itexport = function () {
    if (!inc()) return;
    var d0 = exportData(), miss = [];
    if (!d0.dispatch.incident_number) miss.push('No CAD incident number. ImageTrend matches on it, so enter it above.');
    var noOn = d0.unit_responses.filter(function (u) { return !u.on_scene && u.status_at_export !== 'En Route'; }); if (noOn.length) miss.push(noOn.length + ' unit(s) have no on-scene time: ' + noOn.map(function (u) { return u.reported_unit_id; }).join(', ') + '.');
    var still = d0.unit_responses.filter(function (u) { return !u.unit_clear; }); if (still.length && inc().status !== 'Closed') miss.push('The incident is still open; ' + still.length + ' unit(s) have no clear time yet.');
    if (d0.practice) miss.push('This is a PRACTICE incident.');
    var tt = d0.tactic_timestamps;
    var body = '<label class="f"><span>CAD incident number</span><input class="in big" id="cbItNo" inputmode="numeric" value="' + E(d0.dispatch.incident_number || '') + '" placeholder="From dispatch"></label>' +
      (miss.length ? '<div class="cbitwarn">' + miss.map(function (m) { return '<div' + (/^No CAD/.test(m) ? ' data-w="nocad"' : '') + '>' + I('warn') + E(m) + '</div>'; }).join('') + '</div>' : '') +
      '<div class="cbh sm">Times sent (NERIS)</div><table class="cbittbl">' + Object.keys(tt).map(function (k) { return '<tr><td>' + E(k.replace(/_/g, ' ')) + '</td><td class="mono">' + (tt[k] ? E(CP.fmtTime(tt[k])) : '<span class="dim">–</span>') + '</td></tr>'; }).join('') + '</table>' +
      '<div class="cbh sm">' + d0.unit_responses.length + ' unit(s) · ' + d0.benchmarks.filter(function (b) { return b.time; }).length + ' benchmark(s) · ' + d0.timeline.length + ' log entries</div>' +
      '<p class="dim" style="font-size:13px">Dispatch and en-route times come from CAD in ImageTrend. The board adds on-scene and clear times, staffing, benchmarks, command and the narrative. Files: one .json (everything) and two .csv sheets (units, times).</p>';
    function fresh(b) { var no = (b.querySelector('#cbItNo').value || '').trim(); if (no !== kv('cadNo', '')) { setKV('cadNo', no); commit(no ? 'CAD incident number set: ' + no : null, 'Event', true); } return exportData(); }
    var btns = [
      { label: I('copy') + 'Copy narrative', cls: 'ghost', fn: function (b) { var t = fresh(b).base.outcome_narrative; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { U.toast('Narrative copied. Paste it into the ImageTrend narrative.', 'ok', 5000); }, function () { U.modal('Narrative', '<textarea class="in" style="min-height:220px">' + E(t) + '</textarea>', [{ label: 'Close', cls: 'ghost' }]); }); return false; } },
      { label: I('down') + 'Units .csv', cls: 'ghost', fn: function (b) { var d = fresh(b); saveFile(exportName(d, ' units.csv'), exportCsvs(d).units, 'text/csv'); return false; } },
      { label: I('down') + 'Times .csv', cls: 'ghost', fn: function (b) { var d = fresh(b); saveFile(exportName(d, ' times.csv'), exportCsvs(d).times, 'text/csv'); return false; } },
      { label: I('down') + 'Export .json', cls: 'pri', fn: function (b) { var d = fresh(b); saveFile(exportName(d, '.json'), JSON.stringify(d, null, 2), 'application/json'); log('Exported for ImageTrend' + (d.dispatch.incident_number ? ' (CAD ' + d.dispatch.incident_number + ')' : ''), 'Event'); commit(null, null, true); return false; } }
    ];
    if (CP.native) btns.push({ label: I('up') + 'Share all 3', cls: 'ghost', fn: function (b) { var d = fresh(b), c = exportCsvs(d); CP.native({ type: 'share', files: [{ name: exportName(d, '.json'), text: JSON.stringify(d, null, 2) }, { name: exportName(d, ' units.csv'), text: c.units }, { name: exportName(d, ' times.csv'), text: c.times }] }); log('Exported for ImageTrend' + (d.dispatch.incident_number ? ' (CAD ' + d.dispatch.incident_number + ')' : ''), 'Event'); commit(null, null, true); return false; } });
    else if (canShareFiles()) btns.push({ label: I('up') + 'Share all 3', cls: 'ghost', fn: function (b) { var d = fresh(b), c = exportCsvs(d); navigator.share({ files: [new File([JSON.stringify(d, null, 2)], exportName(d, '.json'), { type: 'application/json' }), new File([c.units], exportName(d, ' units.csv'), { type: 'text/csv' }), new File([c.times], exportName(d, ' times.csv'), { type: 'text/csv' })], title: 'ImageTrend export ' + (d.dispatch.incident_number || '') }).catch(function () {}); return false; } });
    btns.push({ label: 'Close', cls: 'ghost' });
    var mb = U.modal('Export for ImageTrend', body, btns, { nofocus: true, wide: true }), w = mb.querySelector('[data-w="nocad"]');
    mb.querySelector('#cbItNo').addEventListener('input', function (e) { if (w) w.style.display = e.target.value.trim() ? 'none' : ''; });
  };

  // =================== files on an iPad, board backup and hand-off ===================
  function standalone() { return !!(navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches)); }
  function canShareFiles() { try { return !!(navigator.canShare && navigator.canShare({ files: [new File(['x'], 'x.txt', { type: 'text/plain' })] })); } catch (e) { return false; } }
  // Installed on an iPad, a plain download has nowhere to go; the share sheet (Save to Files, AirDrop, Mail) does.
  function saveFile(name, content, type) {
    if (CP.native) { CP.native({ type: 'share', name: name, mime: type, text: content }); return; }
    if (standalone() && canShareFiles()) { var f = new File([content], name, { type: type }); navigator.share({ files: [f], title: name }).catch(function (e) { if (e && e.name !== 'AbortError') U.download(name, content, type); }); return; }
    U.download(name, content, type);
  }
  act.backup = function () {
    if (!inc()) return; var i = CP.clone(inc()); delete i.arc;
    var name = 'Board ' + i.number + ' ' + (i.location.desc || '').replace(/[^\w ,-]+/g, '').slice(0, 30).trim() + ' ' + CP.fmtTime(CP.now()) + '.beacon.json';
    saveFile(name, JSON.stringify({ beacon: 'command-board', v: 1, saved: CP.now(), by: CP.me.name || '', incident: i }), 'application/json');
    CP.store.setPref('cbLastBackup', { id: i.id, t: Date.now() });
  };
  act.restore = function () {
    var f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json';
    f.onchange = function () {
      var file = f.files && f.files[0]; if (!file) return;
      file.text().then(function (txt) {
        var j = JSON.parse(txt), i = j && j.incident; if (!i || !i.id || !Array.isArray(i.resources)) throw new Error('That file is not a Command Board backup.');
        var have = CP.store.get(i.id), m = have ? CP.merge(have, i) : i; m.arc = (have && have.arc) || { auto: { incident: false, facilities: false } };
        CP.store.put(m); if (A.signedIn() && CP.sync) CP.sync.markIncident(m.id);
        U.toast((have ? 'Merged with the copy on this tablet: ' : 'Opened: ') + E(m.name), 'ok', 5000);
        return openBoard(m.id).then(function () { if (inc()) commit('Board opened from a backup file' + (j.by ? ' saved by ' + j.by : '') + ' (' + CP.fmtDT(j.saved) + ')', 'Event', true); });
      }).catch(function (e) { U.toast(E(e.message || 'Could not read that file'), 'err', 6000); });
    };
    f.click();
  };
  // device storage full: the board keeps working in memory, so say so loudly and offer a backup file
  function storeFull() {
    if (CB.fullShown && Date.now() - CB.fullShown < 120000) return; CB.fullShown = Date.now();
    U.modal('This tablet is out of storage', '<p>The latest changes could not be saved on this tablet.' + (A.status === 'on' ? ' They are still being shared to ArcGIS.' : ' <b>You are offline, so they are only on screen.</b>') + '</p><p>Save a backup file now. Then close finished boards: Command Board home clears closed incidents older than a week.</p>', [{ label: I('down') + 'Save backup file', cls: 'pri', fn: function () { act.backup(); } }, { label: 'Later', cls: 'ghost' }], { sticky: true });
  }
  window.addEventListener('cp-store-full', storeFull);
  // keep the screen on while a board is open (iPadOS 16.4+; ignored where not supported)
  async function wake() {
    if (CP.native) { CP.native({ type: 'awake', on: !!(inc() && inc().status !== 'Closed') }); alarms(); return; }
    try { if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return; if (inc() && inc().status !== 'Closed') { if (!CB.wl) { CB.wl = await navigator.wakeLock.request('screen'); CB.wl.addEventListener('release', function () { CB.wl = null; }); } } else if (CB.wl) { CB.wl.release(); CB.wl = null; } } catch (e) {}
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') { CB.wl = null; wake(); } });
  act.install = function () {
    var ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (CB.bip) { CB.bip.prompt(); CB.bip.userChoice.finally(function () { CB.bip = null; render(); }); return; }
    U.modal('Install on this ' + (ios ? 'iPad' : 'device'), ios ? '<ol class="cbsteps"><li>Open this page in <b>Safari</b> (not Chrome or the Teams pane).</li><li>Tap the <b>Share</b> button ' + I('up') + ' at the top right.</li><li>Tap <b>Add to Home Screen</b>. Leave <b>Open as Web App</b> on, then tap <b>Add</b>.</li><li>Open <b>Command Board</b> from the home screen and sign in once. It opens full screen and works with no connection.</li></ol><p class="dim">Boards are kept on the iPad. Save a backup file (More → Save board to a file) before deleting the app.</p>' :
      '<p>Use your browser menu: <b>Install app</b> or <b>Add to Home screen</b>.</p>', [{ label: 'Done', cls: 'pri' }]);
  };
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); CB.bip = e; });

  // ---------- MCI ----------
  function mciLevel(n) { return n <= 15 ? 4 : n <= 30 ? 3 : n <= 100 ? 2 : 1; }
  function mciCounts() {
    var live = CB.mciLive, t = kv('mciTally', {}) || {};
    var c = live && live.ok ? live.c : { red: t.red || 0, yellow: t.yellow || 0, green: t.green || 0, black: t.black || 0 };
    c.total = c.red + c.yellow + c.green + c.black; return c;
  }
  async function loadMci() {
    if (!inc() || !kv('mci') || A.status !== 'on') return;
    try {
      // in the iPad app the gate lists the patient layer (counts only); on the web, find it by name
      if (!CB.ptUrl && CP.gate) { var gl = (CP.gate.layers || []).find(function (x) { return /PatientCare\/FeatureServer\/?$/.test(x.url); }); if (gl) CB.ptUrl = gl.url.replace(/\/$/, '') + '/0'; }
      if (!CB.ptUrl && !CP.gate) {
        for (var nm of ['BOCO_EMS_PatientCare', 'BOCO_EMS_PatientCare_Field']) {
          var r = await A.req(A.portal + '/sharing/rest/search', { q: 'title:"' + nm + '" AND orgid:' + A.user.orgId, num: 2 }); var it = (r.results || []).find(function (x) { return x.title === nm; }); if (!it) continue;
          var info = await A.req(it.url, {}); var l = (info.layers || []).concat(info.tables || []).find(function (x) { return x.name === 'PROT_MCI_Patients'; }); if (l) { CB.ptUrl = it.url.replace(/\/$/, '') + '/' + l.id; break; }
        }
        if (!CB.ptUrl) { CB.mciLive = { ok: false }; return; }
      }
      var st = await A.stats(CB.ptUrl, 'incident_key=' + A.sq(inc().id), [{ statisticType: 'count', onStatisticField: 'OBJECTID', outStatisticFieldName: 'n' }], 'triage,status');
      var c = { red: 0, yellow: 0, green: 0, black: 0 }; st.forEach(function (x) { var t = x.triage || ''; if (x.status === 'Entered in error') return; if (/Red/.test(t)) c.red += x.n; else if (/Yellow/.test(t)) c.yellow += x.n; else if (/Green/.test(t)) c.green += x.n; else if (/Black|Gray/.test(t)) c.black += x.n; });
      CB.mciLive = { ok: true, c: c, t: Date.now() };
    } catch (e) { CB.mciLive = { ok: false }; }
  }
  function mciPanel() {
    var m = kv('mci', null); if (!m) return '';
    var c = mciCounts(), lv = c.total ? mciLevel(c.total) : (m.est ? mciLevel(m.est) : 4), live = CB.mciLive && CB.mciLive.ok;
    var cell = function (k, lab, cls) { return '<div class="cbtri ' + cls + '"><b>' + c[k] + '</b><span>' + lab + '</span>' + (live ? '' : '<div class="row"><button class="btn xs" data-cb="tally" data-a="' + k + '|-1" aria-label="Minus ' + lab + '">−</button><button class="btn xs" data-cb="tally" data-a="' + k + '|1" aria-label="Plus ' + lab + '">+</button></div>') + '</div>'; };
    return '<div class="cbmci"><div class="cbh" style="color:#ffb3b8">' + svg('mci') + 'MCI · LEVEL ' + lv + '<span class="ct">' + c.total + (m.est && !c.total ? ' est ' + m.est : '') + '</span></div>' +
      '<div class="cbtris">' + cell('red', 'Red', 'r') + cell('yellow', 'Yellow', 'y') + cell('green', 'Green', 'g') + cell('black', 'Deceased', 'k') + '</div>' +
      (lv <= 2 ? '<div class="cbrhcc">' + I('phone') + ' Level ' + lv + ': call RHCC <b>1-866-679-7422</b></div>' : '') +
      '<div class="row" style="gap:6px;margin-top:8px"><a class="btn sm pri" href="' + (CP.gate ? 'beaconmci://open?incident=' : 'mci.html?incident=') + encodeURIComponent(inc().id) + '" target="_blank" rel="noopener">' + I('med') + (CP.gate ? 'Open MCI Board app' : 'MCI patient tracking') + '</a></div>' +
      '<div class="dim" style="font-size:11.5px;margin-top:4px">' + (live ? 'Live from MCI patient tracking.' : 'Tap +/− to keep a tally here; triage in the MCI app for full tracking.') + '</div></div>';
  }
  act.tally = function (a) { var p = a.split('|'), t = Object.assign({}, kv('mciTally', {}) || {}); t[p[0]] = Math.max(0, (t[p[0]] || 0) + (+p[1])); setKV('mciTally', t); var c = mciCounts(); var was = kv('mciLv', 4), now = mciLevel(c.total); if (now !== was) { setKV('mciLv', now); return commit('MCI now Level ' + now + ' (' + c.total + ' patients)', 'Event'); } commit(null, null, true); render(); };
  act.mci = function () {
    if (kv('mci')) { U.toast('MCI is already declared on this incident.', 'ok'); return; }
    U.modal('Declare MCI', '<p style="margin-top:0">Turns this incident into a mass casualty incident: adds Triage, Treatment, Transport and Ambulance Staging, MCI benchmarks and a live patient count, and opens MCI patient tracking on the same incident.</p><label class="f"><span>Estimated patients</span><input class="in big" name="est" type="number" min="1" inputmode="numeric" placeholder="e.g. 8"></label>' +
      '<div class="dim" style="font-size:13px">EOP levels: 4 = up to 15 · 3 = 16–30 · 2 = 31–100 · 1 = 101+ (call RHCC at Level 2 or 1).</div>',
      [{ label: 'Cancel', cls: 'ghost' }, { label: svg('mci') + 'Declare MCI', cls: 'red', fn: function (b) {
        var est = +U.val(b, 'est') || 0, lv = mciLevel(est || 1), have = asgs().map(aName);
        TEMPLATES.mci.assign.forEach(function (a) { if (have.indexOf(a[1]) >= 0) return; var o = { branch: '', division: '', group: '', staging: '', work: '', special: '', needs: [], reportTo: '' }; o[a[0]] = a[1]; CP.addItem(inc(), 'assignments', o); });
        var hm = marks().map(function (x) { return x.label; }); TEMPLATES.mci.marks.forEach(function (x) { if (hm.indexOf(x) < 0) inc().cbMarks.push({ id: CP.uid(), label: x, t: '', by: '', u: CP.now() }); });
        var first = inc().cbMarks.find(function (x) { return x.label === 'MCI declared · level set'; }); if (first) { first.t = CP.now(); first.by = CP.me.name || ''; first.u = CP.now(); } CP.touch(inc(), 'cbMarks');
        setKV('mci', { t: CP.now(), est: est }); setKV('mciLv', lv); if (setFor(kv('tpl', 'other')) !== SETS.fire) { setKV('mode', 'Triage'); setKV('cond', 'Patients still being found'); }
        if (lv <= 3 && inc().complexity > 3) CP.setPath(inc(), 'complexity', 3);
        commit('MCI DECLARED: Level ' + lv + (est ? ' (about ' + est + ' patients)' : '') + '. Triage, Treatment, Transport and Ambulance Staging established.' + (lv <= 2 ? ' Call RHCC 1-866-679-7422.' : ''), 'Decision');
        loadMci().then(render);
      } }]);
  };

  function upgrade() {
    var T = TEMPLATES.structure, have = asgs().map(aName);
    T.assign.forEach(function (a) { if (have.indexOf(a[1]) >= 0) return; var o = { branch: '', division: '', group: '', staging: '', work: '', special: '', needs: [], reportTo: '' }; o[a[0]] = a[1]; CP.addItem(inc(), 'assignments', o); });
    var hm = marks().map(function (m) { return m.label; }); T.marks.forEach(function (m) { if (hm.indexOf(m) < 0) inc().cbMarks.push({ id: CP.uid(), label: m, t: '', by: '', u: CP.now() }); }); CP.touch(inc(), 'cbMarks');
    setKV('tpl', 'structure'); setKV('cond', 'Working fire'); workingFireNotes();
    var cc = kv('call', null); if (cc && !/ON-CALL/.test(cc.resp)) setKV('call', { type: cc.type, resp: (cc.resp ? cc.resp + ', ' : '') + 'ON-CALL, POWER COMPANY, SO', note: 'Working fire: dispatch notifies the on-call chief, the electric utility and the Sheriff\'s Office' });
    var nm = inc().name.replace(/Fire alarm/, 'Structure fire'); if (nm !== inc().name) CP.setPath(inc(), 'name', nm);
    commit('UPGRADED to working structure fire', 'Decision');
  }
  function toCP() {
    var i = inc(); if (i.complexity >= 5) CP.setPath(i, 'complexity', 4);
    commit('Moved to Command Post (full ICS). Units, assignments and log carried over.', 'Decision', true);
    window.open('index.html?incident=' + encodeURIComponent(i.id) + '&view=dash', '_blank');
  }
  act.slot = function (ix) { setKV('slot_' + ix, !kv('slot_' + ix, 0)); commit(null); };
  act.home = function () { CP.store.setPref('cbCur', null); CB.htab = 'home'; CB.inc = null; CB.sel = null; history.replaceState(null, '', location.pathname); CB.list = undefined; CB.cad = undefined; render(); loadLists().then(render); };
  act.report = function () { report(); };
  act.reopen = function () { CP.setPath(inc(), 'status', 'Active'); CP.setPath(inc(), 'closed', ''); commit('Incident reopened', 'Decision'); };
  act.tocp = function (a, el, e) { e && e.preventDefault(); toCP(); };
  function phoneLink() {
    var url = location.origin + location.pathname + '?incident=' + encodeURIComponent(inc().id) + '&view=1', img = '';
    try { var q = window.qrcode(0, 'M'); q.addData(url); q.make(); img = q.createImgTag(5, 8); } catch (e) {}
    U.modal('Phone view', '<div style="text-align:center">' + img + '<p class="mono" style="word-break:break-all;font-size:12px">' + E(url) + '</p><p class="dim">Read-only live view for chiefs, officers and the EOC. Needs a county ArcGIS sign-in.</p></div>', [{ label: 'Copy link', fn: function () { navigator.clipboard.writeText(url); U.toast('Copied', 'ok'); return false; } }, { label: 'Close', cls: 'ghost' }]);
  }
  act.cadunits = async function () {
    if (!cadOn()) { U.toast(cadPref() ? 'CAD is not connected. Add units by tapping a type.' : 'CAD is off on this tablet. Add units by tapping a type.', 'err'); return; }
    var ids = AL(inc().calls).map(function (c) { return c.callid; }); if (!CB.cad) await loadLists();
    var calls = (CB.cad || []).filter(function (c) { return !ids.length || ids.indexOf(c.callid) >= 0; });
    if (!calls.length) { U.toast('No linked CAD call with units. Add units by tapping a type.', 'err'); return; }
    var n = 0; calls.forEach(function (c) { (c.units || []).forEach(function (u) { if (!units().some(function (r) { return (r.name || '').toUpperCase() === String(u.id).toUpperCase(); })) { addUnit(u.id, kindOf(u.id), u.dept || '', /arriv|on ?scene/i.test(u.st || '') ? 'Checked In' : 'En Route', true); n++; } }); });
    commit(n ? n + ' unit(s) added from CAD' : null, 'Resource'); U.toast(n ? n + ' unit(s) added from CAD' : 'All CAD units are already on the board', 'ok');
  };

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-cb]'); if (!el) return;
    var f = act[el.dataset.cb]; if (!f) return;
    if (el.tagName === 'A' && el.dataset.cb !== 'tocp') return;
    e.preventDefault(); e.stopPropagation();
    try { var r = f(el.dataset.a, el, e); if (r && r.catch) r.catch(function (er) { U.toast(E(er.message), 'err'); }); } catch (er) { console.error(er); U.toast(E(er.message), 'err'); if (CP.gate && CP.gate.report && !er.offline) CP.gate.report(er.message, 'button ' + el.dataset.cb); }
  });
  document.addEventListener('change', function (e) { var el = e.target.closest('[data-cbchg="call"]'); if (!el) return; CB.addr = (document.getElementById('cbAddr') || {}).value || CB.addr; CB.call = CALLS.find(function (c) { return c[0] === el.value; }) || null; if (CB.call) CB.tpl = CB.call[2]; render(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && e.target && e.target.id === 'cbQuick') { e.preventDefault(); act.notesave(); } });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && CB.sel && !document.getElementById('modal')) { CB.sel = null; render(); } });
  window.addEventListener('scroll', function () { var b = document.body, y = window.scrollY; if (!b.classList.contains('cbpcmd')) { b.classList.remove('cbpslim'); return; } if (y > 60) b.classList.add('cbpslim'); else if (y < 6) b.classList.remove('cbpslim'); }, { passive: true });
  window.addEventListener('resize', function () { clearTimeout(CB._rz); CB._rz = setTimeout(render, 200); });
  window.addEventListener('cp-incident-synced', function (ev) { if (inc() && inc().id === ev.detail) { var s = CP.store.get(ev.detail); if (s) { CB.inc = CP.merge(inc(), s); render(); } } });
  window.addEventListener('cp-reconnected', function () { if (inc()) push(); });

  // ---------- boot ----------
  CB.boot = async function () {
    CP.me = CP.store.prefs().me || {};
    // preplans (preplan.js): a narrow bridge, nothing else in the board is exposed
    if (CP.preplan) CP.preplan.connect({ inc: inc, kv: function (k, d) { return inc() ? kv(k, d) : d; }, setKV: setKV, commit: commit, render: render, incLL: incLL, symDef: symDef, sides: sides, ro: function () { return !!CB.ro; }, fit: function () { if (CB.map && CB.tab === 'map') act.mapfit(); },
      addSym: function (k, ll, lbl) { var d = symDef(k), i = inc(); i.cbSym = i.cbSym || []; return CP.addItem(i, 'cbSym', { k: k, lat: ll[0], lng: ll[1], lbl: lbl || '', r: d.zone ? d.r : 0, t: CP.now(), by: CP.me.name || '', pp: 1 }); } });
    document.getElementById('app').innerHTML = '<header class="cbfire cbh2"><div class="cbbadge"><img class="cbpatch" src="' + PATCH + '" alt="Botetourt County Fire &amp; EMS patch" onerror="this.onerror=null;this.src=\'seal.png\'"></div><div class="cblock"><div class="k">Botetourt County <i>·</i> BEACON</div><div class="t">Fire <i>&amp;</i> EMS <span>Command Board</span></div></div><span class="sp" style="flex:1"></span><nav id="cbTabSlot" class="cbhtabs"></nav><span class="sp" style="flex:1"></span><div class="cbhclock"><b id="cbClock">' + new Date().toTimeString().slice(0, 5) + '</b><span id="cbDate">' + new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + '</span></div><button class="btn cbhome" data-cb="home" title="Command Board home: all open incidents">' + I('home') + '<span>Home</span></button></header><main id="cbmain" class="cbwrap"></main>';
    setInterval(function () { var c = document.getElementById('cbClock'); if (c) c.textContent = new Date().toTimeString().slice(0, 5); }, 5000);
    try { if (await A.handleRedirect() === 'away') return; } catch (e) {}
    var qs = new URLSearchParams(location.search), want = qs.get('incident') || (A.gate && CP.gate.incident) || null;
    // reopened from the home screen (iPadOS often closes web apps in the background): go straight back to the board in use
    if (!want) { var cur = CP.store.prefs().cbCur, li = cur && Date.now() - cur.t < 12 * 3600e3 && CP.store.get(cur.key); if (li && li.status !== 'Closed') want = cur.key; }
    if (CP.store.prefs().cbLocal) CB.localOk = true;
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
    render();
    if (A.signedIn()) await A.connect();
    if (want) await openBoard(want); else { await loadLists(); render(); }
  };
})(window.CP);

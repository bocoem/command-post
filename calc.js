/* BEACON fireground calculators (Preplan Builder, Preplans app, Command Board).
   CP.calc.open({ tab, L, W, sqft, floors, exposures }) opens them in a modal. Works offline; nothing is stored or sent.
   CP.calc.f holds the plain math (tested by ops/test-calc.mjs). Figures are planning estimates, not engineering. */
(function (CP) {
  'use strict';
  var r0 = function (x) { return Math.round(x); }, r1 = function (x) { return Math.round(x * 10) / 10; };
  var num = function (v) { var n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(n) ? n : NaN; };

  // ---------- the math ----------
  var HOSE_C = { '1': 150, '1.5': 24, '1.75': 15.5, '2': 8, '2.5': 2, '3': 0.8, '4': 0.2, '5': 0.08 }; // friction loss coefficients (IFSTA)
  var HAZ = { // NFPA 13 density/area (sprinklers) and hose allowance (gpm)
    light: { l: 'Light hazard (offices, churches, schools)', d: 0.10, a: 1500, hose: 100 },
    oh1: { l: 'Ordinary 1 (parking, restaurants, laundries)', d: 0.15, a: 1500, hose: 250 },
    oh2: { l: 'Ordinary 2 (mercantile, shops, light mfg)', d: 0.20, a: 1500, hose: 250 },
    eh1: { l: 'Extra 1 (woodworking, upholstery)', d: 0.30, a: 2500, hose: 500 },
    eh2: { l: 'Extra 2 (flammable liquids, plastics)', d: 0.40, a: 2500, hose: 500 } };
  var OHC = { 3: 'Hazard 3: high (lumber, flammables, barns, mercantile)', 4: 'Hazard 4: moderately high (manufacturing, storage)', 5: 'Hazard 5: moderate (offices, apartments, schools)', 6: 'Hazard 6: low (light occupancies)', 7: 'Hazard 7: very low (dwellings, churches)' };
  var CC = { '0.5': 'Type I or II fire-resistive / noncombustible', '0.75': 'Type IV heavy timber', '1': 'Type III ordinary', '1.5': 'Type V wood frame' };
  var f = {
    // NFA quick calc: (L x W / 3) per involved floor, x % involvement, + 25% of that per exposure
    nfa: function (L, W, floors, exposures) {
      var area = L * W, one = area / 3, fl = Math.min(3, Math.max(1, Math.round(floors) || 1)), base = one * fl, ex = Math.max(0, exposures || 0);
      var at = function (p) { var b = base * p; return r0(b + b * 0.25 * ex); };
      return { area: area, floors: fl, perFloor: r0(one), p25: at(0.25), p50: at(0.5), p75: at(0.75), p100: at(1) };
    },
    iowa: function (L, W, H) { return r0(L * W * H / 100); }, // Iowa State: room volume (cu ft) / 100, for a 30-second knockdown
    // NFPA 291 flow test
    hydrantQ: function (pitot, d, c) { return 29.83 * (c || 0.9) * d * d * Math.sqrt(pitot); },
    at20: function (Qf, S, R) { if (!(S > R) || !(S > 20)) return NaN; return Qf * Math.pow((S - 20) / (S - R), 0.54); },
    nfpaClass: function (q) { return q >= 1500 ? ['AA', 'light blue', '#4FB3E8'] : q >= 1000 ? ['A', 'green', '#2E9E4F'] : q >= 500 ? ['B', 'orange', '#EF8A1A'] : ['C', 'red', '#D7262E']; },
    // what's left from the hydrant: % drop static to residual while flowing
    rule: function (S, R) { var d = (S - R) / S * 100; return { drop: r0(d), more: d <= 10 ? 3 : d <= 15 ? 2 : d <= 25 ? 1 : 0 }; },
    fl: function (q, len, size) { var c = HOSE_C[String(size)]; return c * Math.pow(q / 100, 2) * (len / 100); },
    sbFlow: function (tip, np) { return 29.7 * tip * tip * Math.sqrt(np); }, // smooth bore gpm
    elev: function (ft) { return ft * 0.434; },
    pdp: function (np, fl, app, elev) { return np + fl + (app || 0) + (elev || 0); },
    sprinkler: function (key, areaOverride) { var h = HAZ[key], a = areaOverride || h.a, s = h.d * a * 1.1; return { density: h.d, area: a, sprinkler: r0(s), hose: h.hose, total: r0(s + h.hose) }; }, // +10% for overage/imbalance
    shuttle: function (gal, fillMin, dumpMin, miles, mph) { var trip = fillMin + dumpMin + 2 * (miles / (mph > 0 ? mph : 35)) * 60; return { trip: r1(trip), gpm: trip > 0 ? r0(gal * 0.9 / trip) : NaN }; }, // 90% of tank usable
    nfpa1142: function (L, W, H, ohc, cc, exposed) { var v = L * W * H, ws = v / ohc * cc * (exposed ? 1.5 : 1); return { volume: v, gallons: r0(ws), min: ws < 2000 ? 2000 : null }; }
  };

  // ---------- UI ----------
  var TABS = [['flow', 'Fire flow'], ['hyd', 'Hydrant'], ['pump', 'Pump / friction loss'], ['spk', 'Sprinkler / FDC'], ['water', 'Rural water'], ['conv', 'Convert']];
  var E = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var inp = function (k, label, v, hint, step) { return '<label class="f"><span>' + label + '</span><input class="in big" type="number" inputmode="decimal" step="' + (step || 'any') + '" data-k="' + k + '" value="' + E(v == null ? '' : v) + '">' + (hint ? '<small>' + hint + '</small>' : '') + '</label>'; };
  var sel = function (k, label, opts, v) { return '<label class="f"><span>' + label + '</span><select class="in big" data-k="' + k + '">' + opts.map(function (o) { return '<option value="' + E(o[0]) + '"' + (String(o[0]) === String(v) ? ' selected' : '') + '>' + E(o[1]) + '</option>'; }).join('') + '</select></label>'; };
  var out = function (rows) { return rows.map(function (r) { return '<div class="ccrow' + (r[2] ? ' big' : '') + '"><span>' + r[0] + '</span><b>' + r[1] + '</b></div>'; }).join(''); };
  var gpm = function (x) { return isFinite(x) ? r0(x).toLocaleString() + ' gpm' : '–'; }, psi = function (x) { return isFinite(x) ? r0(x) + ' psi' : '–'; };

  var FORMS = {
    flow: function (o) {
      return '<div class="ccg">' + inp('L', 'Length (ft)', o.L) + inp('W', 'Width (ft)', o.W) + inp('F', 'Floors involved', 1, 'NFA counts the fire floor and the floors above it, up to 3' + (o.stories > 1 ? '. This building has ' + E(o.stories) + ' stories above ground.' : ''), 1) + inp('X', 'Exposures', o.exposures || 0, 'Add 25% of the fire flow for each exposed side or building', 1) + inp('H', 'Ceiling height (ft), for the Iowa formula', 8) + '</div>' +
        (o.sqft && !(o.L && o.W) ? '<p class="dim cchelp">The preplan says the largest floor is ' + E(o.sqft) + ' sq ft. Enter its length and width, or a square of that size is used.</p>' : '');
    },
    hyd: function () {
      return '<div class="ccg">' + inp('S', 'Static pressure (psi)', '') + inp('R', 'Residual pressure while flowing (psi)', '') + inp('P', 'Pitot pressure (psi)', '', 'Read at the flowing outlet') + sel('D', 'Flowing outlet', [['2.5', '2½" outlet'], ['4.5', '4½" steamer'], ['1.75', '1¾" outlet']], '2.5') + sel('C', 'Outlet shape (coefficient)', [['0.9', 'Smooth, rounded (0.90)'], ['0.8', 'Square, sharp (0.80)'], ['0.7', 'Square, projecting (0.70)']], '0.9') + '</div>' +
        '<p class="dim cchelp">Or skip the flow test: with only static and residual from a working pumper, the "how many more lines" estimate below still works.</p>';
    },
    pump: function () {
      return '<div class="ccg">' + sel('N', 'Nozzle', [['sb', 'Smooth bore handline (50 psi)'], ['sbm', 'Smooth bore master stream (80 psi)'], ['fog', 'Fog nozzle (100 psi)'], ['fogl', 'Low-pressure fog (50 / 75 psi)'], ['custom', 'Other: enter flow and pressure']], 'sb') +
        sel('T', 'Smooth bore tip', [['0.875', '7/8"'], ['0.9375', '15/16"'], ['1', '1"'], ['1.125', '1 1/8"'], ['1.25', '1 1/4"'], ['1.375', '1 3/8"'], ['1.5', '1 1/2"'], ['1.75', '1 3/4"'], ['2', '2"']], '0.9375') +
        inp('Q', 'Flow (gpm), fog or other', 150) + inp('NP', 'Nozzle pressure (psi), other', 100) +
        sel('Z', 'Hose size', Object.keys(HOSE_C).map(function (k) { return [k, k + '"' + (k === '1.75' ? ' (attack)' : k === '5' ? ' LDH' : '')]; }), '1.75') + inp('Len', 'Hose length (ft)', 200) +
        inp('A', 'Appliances (psi)', 0, 'Wye, siamese, monitor ~10–25; standpipe system 25') + inp('Fl', 'Floors above the pump (or negative below)', 0, '5 psi per floor above the first', 1) + inp('Ft', 'Or elevation change (ft)', '', '0.434 psi per foot; used instead of floors when filled') + '</div>';
    },
    spk: function () {
      return '<div class="ccg">' + sel('Hz', 'Occupancy hazard', Object.keys(HAZ).map(function (k) { return [k, HAZ[k].l]; }), 'oh1') + inp('Ar', 'Design area (sq ft), leave blank for the NFPA 13 default', '') + '</div>' +
        '<p class="dim cchelp">Supporting the FDC: pump about 150 psi at the FDC unless the preplan or FDC sign says otherwise. Use two 2½" or 3" lines, or LDH where the FDC takes it.</p>';
    },
    water: function () {
      return '<h3 class="cch">Tanker shuttle</h3><div class="ccg">' + inp('Tg', 'Tanker size (gal)', 3000) + inp('Tf', 'Fill time (min)', 5) + inp('Td', 'Dump time (min)', 3) + inp('Tm', 'Fill site distance, one way (miles)', 3) + inp('Ts', 'Average speed (mph)', 35) + inp('Tn', 'Tankers in the shuttle', 3, '', 1) + inp('Tr', 'Flow needed (gpm), optional', '') + '</div>' +
        '<h3 class="cch">NFPA 1142 minimum water supply</h3><div class="ccg">' + inp('VL', 'Length (ft)', '') + inp('VW', 'Width (ft)', '') + inp('VH', 'Height (ft), eaves to floor or average', '') +
        sel('VO', 'Occupancy hazard', Object.keys(OHC).map(function (k) { return [k, OHC[k]]; }), 7) + sel('VC', 'Construction', Object.keys(CC).map(function (k) { return [k, CC[k]]; }), '1.5') + sel('VE', 'Exposure within 50 ft', [['0', 'No'], ['1', 'Yes (x 1.5)']], '0') + '</div>';
    },
    conv: function () {
      return '<div class="ccg">' + inp('cg', 'Gallons', '') + inp('cl', 'Liters', '') + inp('cp', 'psi', '') + inp('ck', 'kPa', '') + inp('cb', 'bar', '') + inp('cf', 'Feet', '') + inp('cm', 'Meters', '') + inp('cs', 'Square feet', '') + inp('cq', 'Square meters', '') + inp('cw', 'Water weight: gallons', '', '8.34 lb per gallon') + '</div>';
    }
  };

  function v(bg, k) { var el = bg.querySelector('[data-k="' + k + '"]'); return el ? (el.tagName === 'SELECT' ? el.value : num(el.value)) : NaN; }
  var RES = {
    flow: function (bg, o) {
      var L = v(bg, 'L'), W = v(bg, 'W');
      if (!(L > 0 && W > 0) && o.sqft > 0) { L = W = Math.sqrt(o.sqft); }
      if (!(L > 0 && W > 0)) return '<p class="dim">Enter length and width.</p>';
      var n = f.nfa(L, W, v(bg, 'F') || 1, v(bg, 'X') || 0), H = v(bg, 'H');
      return out([['Area', r0(n.area).toLocaleString() + ' sq ft' + (n.floors > 1 ? ' × ' + n.floors + ' floors' : '')], ['25% involved', gpm(n.p25)], ['50% involved', gpm(n.p50)], ['75% involved', gpm(n.p75)], ['Fully involved', gpm(n.p100), 1]]) +
        (H > 0 ? out([['Iowa formula (one compartment, 30-second knockdown)', gpm(f.iowa(L, W, H))]]) : '') +
        '<p class="dim cchelp">Rough line count: 1¾" ≈ 150–185 gpm, 2½" ≈ 250–325 gpm, master stream ≈ 500–1,000 gpm. Above about 50% involvement, plan for defensive operations.</p>';
    },
    hyd: function (bg) {
      var S = v(bg, 'S'), R = v(bg, 'R'), P = v(bg, 'P'), h = '';
      if (P > 0) {
        var Q = f.hydrantQ(P, num(v(bg, 'D')), num(v(bg, 'C'))); h += out([['Flow during the test', gpm(Q)]]);
        if (S > 0 && R > 0) { var a = f.at20(Q, S, R), c = f.nfpaClass(a); h += out([['Available at 20 psi residual', gpm(a), 1], ['NFPA 291 class', '<span class="ccdot" style="background:' + c[2] + '"></span>Class ' + c[0] + ' (' + c[1] + ' bonnet)']]); }
      }
      if (S > 0 && R > 0 && R < S) { var r = f.rule(S, R); h += out([['Drop from static', r.drop + '%'], ['Same-size lines it can still add', r.more ? r.more + ' more (about ' + r.more + 'x what is flowing now)' : 'None: at or past the limit']]) + '<p class="dim cchelp">0–10% drop: 3 more of the same; 11–15%: 2 more; 16–25%: 1 more; over 25%: none.</p>'; }
      return h || '<p class="dim">Enter static and residual, and the pitot reading for a flow test.</p>';
    },
    pump: function (bg) {
      var N = v(bg, 'N'), q, np;
      if (N === 'sb' || N === 'sbm') { np = N === 'sb' ? 50 : 80; q = f.sbFlow(num(v(bg, 'T')), np); }
      else { q = v(bg, 'Q'); np = N === 'fog' ? 100 : N === 'fogl' ? 75 : v(bg, 'NP'); }
      if (!(q > 0) || !(np > 0)) return '<p class="dim">Enter flow and nozzle pressure.</p>';
      var fl = f.fl(q, v(bg, 'Len') || 0, v(bg, 'Z')), ft = v(bg, 'Ft'), el = isFinite(ft) ? f.elev(ft) : (v(bg, 'Fl') || 0) * 5;
      var p = f.pdp(np, fl, v(bg, 'A') || 0, el);
      return out([['Flow', gpm(q)], ['Nozzle pressure', psi(np)], ['Friction loss', psi(fl)], ['Elevation', psi(el)], ['Pump discharge pressure', psi(p), 1]]) + (p > 250 ? '<div class="warnbox">Over 250 psi: check the hose service-test rating, or relay / shorten the lay.</div>' : '') +
        '<p class="dim cchelp">FL = C × (gpm/100)² × (ft/100). C: 1¾" 15.5 · 2½" 2 · 3" 0.8 · 5" 0.08.</p>';
    },
    spk: function (bg) {
      var s = f.sprinkler(v(bg, 'Hz'), v(bg, 'Ar') > 0 ? v(bg, 'Ar') : null);
      return out([['Density', s.density + ' gpm/sq ft over ' + s.area.toLocaleString() + ' sq ft'], ['Sprinkler demand (+10%)', gpm(s.sprinkler)], ['Hose stream allowance', gpm(s.hose)], ['Total water to plan for', gpm(s.total), 1]]);
    },
    water: function (bg) {
      var h = '', s = f.shuttle(v(bg, 'Tg'), v(bg, 'Tf') || 0, v(bg, 'Td') || 0, v(bg, 'Tm') || 0, v(bg, 'Ts') || 35), n = v(bg, 'Tn') || 1, need = v(bg, 'Tr');
      if (v(bg, 'Tg') > 0 && isFinite(s.gpm)) {
        h += out([['Round trip per tanker', s.trip + ' min'], ['One tanker keeps up', gpm(s.gpm)], [n + ' tanker' + (n === 1 ? '' : 's') + ' keep up', gpm(s.gpm * n), 1]]);
        if (need > 0) h += out([['Tankers for ' + gpm(need), Math.ceil(need / s.gpm) + ' (same size and times)']]);
      }
      var L = v(bg, 'VL'), W = v(bg, 'VW'), H = v(bg, 'VH');
      if (L > 0 && W > 0 && H > 0) { var w = f.nfpa1142(L, W, H, num(v(bg, 'VO')), num(v(bg, 'VC')), v(bg, 'VE') === '1'); h += out([['Structure volume', r0(w.volume).toLocaleString() + ' cu ft'], ['Minimum water on hand (NFPA 1142)', (w.min || w.gallons).toLocaleString() + ' gal', 1]]) + (w.min ? '<p class="dim cchelp">The formula gave ' + w.gallons.toLocaleString() + ' gal; NFPA 1142 never goes below 2,000 gal.</p>' : ''); }
      return h || '<p class="dim">Fill in the tanker shuttle or the building size.</p>';
    },
    conv: function () { return ''; }
  };
  var CONV = { cg: ['cl', 3.78541], cl: ['cg', 1 / 3.78541], cp: ['ck', 6.89476, 'cb', 0.0689476], ck: ['cp', 1 / 6.89476, 'cb', 0.01], cb: ['cp', 14.5038, 'ck', 100], cf: ['cm', 0.3048], cm: ['cf', 1 / 0.3048], cs: ['cq', 0.092903], cq: ['cs', 1 / 0.092903] };

  var CSS = '.ccwrap{max-width:780px}.cctabs{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}.cctabs button{border:1px solid var(--line,#2c3f60);background:transparent;color:inherit;border-radius:999px;padding:8px 14px;font-weight:700;font-size:15px;min-height:40px}.cctabs button.on{background:#C8102E;border-color:#C8102E;color:#fff}' +
    '.ccg{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:4px 12px}.ccout{margin-top:12px;border-top:1px solid var(--line,#2c3f60);padding-top:10px}.ccrow{display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-bottom:1px dashed rgba(127,140,160,.25);font-size:16px}.ccrow b{text-align:right}.ccrow.big b{font-size:22px;color:#FDB833}.ccrow.big span{font-weight:700}' +
    '.cch{font-size:15px;text-transform:uppercase;letter-spacing:.08em;margin:12px 0 4px;opacity:.8}.cchelp{font-size:13px;margin:8px 0 0}.ccdot{display:inline-block;width:12px;height:12px;border-radius:50%;margin-right:6px;vertical-align:-1px}.ccnote{font-size:12px;opacity:.7;margin-top:12px}';

  function open(o) {
    o = o || {}; var tab = o.tab || 'flow', U = CP.ui;
    if (!document.getElementById('ccCss')) { var st = document.createElement('style'); st.id = 'ccCss'; st.textContent = CSS; document.head.appendChild(st); }
    var bg = U.modal('Calculators', '<div class="ccwrap"><div class="cctabs">' + TABS.map(function (t) { return '<button type="button" data-cct="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div><div id="ccForm"></div><div class="ccout" id="ccOut"></div><div class="ccnote">Planning estimates for the fireground, not engineering. Works offline; nothing is saved or sent.</div></div>', [{ label: 'Close', cls: 'ghost' }], { wide: true, nofocus: true });
    function show(t) {
      tab = t; bg.querySelectorAll('[data-cct]').forEach(function (b) { b.classList.toggle('on', b.dataset.cct === t); });
      bg.querySelector('#ccForm').innerHTML = FORMS[t](o); calc();
    }
    function calc() { try { bg.querySelector('#ccOut').innerHTML = RES[tab](bg, o); } catch (e) { bg.querySelector('#ccOut').innerHTML = '<p class="dim">Check the numbers.</p>'; } }
    bg.addEventListener('click', function (e) { var b = e.target.closest('[data-cct]'); if (b) { e.preventDefault(); show(b.dataset.cct); } });
    bg.addEventListener('input', function (e) {
      var k = e.target.dataset && e.target.dataset.k;
      if (tab === 'conv' && CONV[k]) { var x = num(e.target.value), c = CONV[k]; for (var i = 0; i < c.length; i += 2) { var t = bg.querySelector('[data-k="' + c[i] + '"]'); if (t) t.value = isFinite(x) ? String(Math.round(x * c[i + 1] * 100) / 100) : ''; } }
      if (tab === 'conv' && k === 'cw') { var g = num(e.target.value); e.target.nextElementSibling.textContent = isFinite(g) ? r0(g * 8.34).toLocaleString() + ' lb (' + r0(g * 8.34 / 2000 * 10) / 10 + ' tons)' : '8.34 lb per gallon'; }
      calc();
    });
    bg.addEventListener('change', calc);
    show(tab);
    return bg;
  }
  CP.calc = { open: open, f: f, HOSE_C: HOSE_C, HAZ: HAZ };
})(window.CP = window.CP || {});

/* FIRE PREPLANS — Preplan Review: edit a preplan while reviewing it (ppe.js, loaded by preplan-review.html after ppr.js)
   Approvers (Review group) can change every part of a preplan before or after approving it: every field, the front-door pin,
   every map item (move, retype, relabel, add, delete), the building outlines (drag corners, add a corner, redraw, delete),
   hazmat, contacts, and photo captions (or delete a photo). Nothing is written until Save; Save is one all-or-nothing
   applyEdits on the Review view (useGlobalIds). New child rows get the preplan's current status stamp, so on an approved
   preplan they show on the field views at once, exactly like the rest of it. Edits are recorded by ArcGIS editor tracking
   (Editor / EditDate) and in a line added to the reviewer notes. */
(function (CP) {
  'use strict';
  var R = CP.ppr, A = CP.arc, U = CP.ui, E = CP.esc, I = U.icon, S = window.PB_SCHEMA;
  var P = CP.ppe = { on: false };
  var FT = {}; S.features.forEach(function (f) { FT[f[0]] = { code: f[0], name: f[2], group: f[5] }; });
  var KIDS = { feats: 'Preplan_Features', fps: 'Preplan_Footprints', haz: 'Preplan_Hazmat', con: 'Preplan_Contacts', pho: 'Preplan_Photos' };
  var st = null;

  function guid() { var c = window.crypto; var u = c && c.randomUUID ? c.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (ch) { var r = Math.random() * 16 | 0; return (ch === 'x' ? r : (r & 3 | 8)).toString(16); }); return '{' + u.toUpperCase() + '}'; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function sym(code, px) { return window.PPSYM.svg(code, px || 24, (FT[code] || FT.note).name); }
  function fl(k) { return S.site[k] || {}; }
  function opts(dom, v, blank) { return (blank ? '<option value="">—</option>' : '') + (S.domains[dom] || []).map(function (o) { return '<option value="' + E(o[0]) + '"' + (String(v) === o[0] ? ' selected' : '') + '>' + E(o[1]) + '</option>'; }).join(''); }
  function isoDay(ms) { if (!ms) return ''; var d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function restricted(s) { return s.restricted === 'Yes' || S.restricted.indexOf(s.occupancy) >= 0 ? 'Yes' : 'No'; }
  function r6(n) { return +(+n).toFixed(7); }

  // ---------- start / stop ----------
  P.start = function () {
    var d = R.cur; if (!d || R.mode !== 'review') return;
    st = { d: d, s: clone(d.site), ll: d.ll ? d.ll.slice() : null, sel: null, add: null, out: null, draw: null, dirty: false,
      feats: d.feats.map(function (f) { var a = clone(f); delete a._ll; return { gid: f.GlobalID, a: a, ll: f._ll ? f._ll.slice() : null, o: JSON.stringify([a, f._ll]) }; }),
      fps: d.fps.map(function (f) { return { gid: f.GlobalID, a: { fp_label: f.fp_label || '' }, rings: clone(f._rings), o: JSON.stringify([f.fp_label || '', f._rings]) }; }),
      haz: d.haz.map(function (h) { return { gid: h.GlobalID, a: clone(h), o: JSON.stringify(h) }; }),
      con: d.con.map(function (c) { return { gid: c.GlobalID, a: clone(c), o: JSON.stringify(c) }; }),
      pho: d.pho.map(function (p) { return { gid: p.GlobalID, a: clone(p), o: JSON.stringify(p), att: d.att[p.OBJECTID] || [] }; }) };
    P.on = true; window.addEventListener('beforeunload', guard); render();
  };
  function guard(e) { if (P.on && st && st.dirty) { e.preventDefault(); e.returnValue = ''; } }
  P.stop = function () { P.on = false; st = null; window.removeEventListener('beforeunload', guard); if (P.map) { try { P.map.remove(); } catch (e) {} P.map = null; } };
  P.leaving = function () { return P.on && st && st.dirty && !confirm('Leave without saving your edits?'); };
  function touch() { st.dirty = true; var b = document.getElementById('ppeCount'); if (b) b.textContent = changeCount() ? changeCount() + ' change' + (changeCount() > 1 ? 's' : '') : 'No changes yet'; }

  // ---------- screen ----------
  function fieldInput(k) {
    var f = fl(k), v = st.s[k], id = 'ppe-' + k, attrs = ' id="' + id + '" class="pprin" data-e="site" data-k="' + k + '"';
    var inp = f.dom ? '<select' + attrs + '>' + opts(f.dom, v == null ? '' : v, true) + '</select>'
      : f.t === 'T' ? '<input type="date"' + attrs + ' value="' + isoDay(v) + '">'
      : f.t === 'I' ? '<input type="number" inputmode="numeric" step="1"' + attrs + ' value="' + (v == null ? '' : v) + '">'
      : f.multi || (f.n || 0) > 200 ? '<textarea rows="3"' + attrs + ' maxlength="' + (f.n || 1000) + '">' + E(v || '') + '</textarea>'
      : '<input' + attrs + ' maxlength="' + (f.n || 255) + '" value="' + E(v == null ? '' : v) + '">';
    return '<label class="ppef' + (f.multi ? ' wide' : '') + '" for="' + id + '"><span>' + E(f.l || k) + (f.sens ? ' <i class="pprlock" title="Kept off the field view">🔒</i>' : '') + '</span>' + inp + '</label>';
  }
  function rowTable(kind, cols) {
    var rows = st[kind].filter(function (r) { return !r.del; });
    var head = '<tr>' + cols.map(function (c) { return '<th>' + E(c[1]) + '</th>'; }).join('') + '<th></th></tr>';
    var body = rows.map(function (r) {
      var i = st[kind].indexOf(r);
      return '<tr>' + cols.map(function (c) { var k = c[0], f = S.child[KIDS[kind]].f[k] || {}, v = r.a[k], at = ' class="pprin" data-e="' + kind + '" data-i="' + i + '" data-k="' + k + '" aria-label="' + E(f.l || c[1]) + '"';
        return '<td>' + (f.dom ? '<select' + at + '>' + opts(f.dom, v == null ? '' : v, true) + '</select>' : '<input' + at + ' maxlength="' + (f.n || 255) + '" value="' + E(v == null ? '' : v) + '">') + '</td>'; }).join('') +
        '<td><button class="pprbtn ghost sm" data-a="ppe-delrow" data-k="' + kind + '" data-i="' + i + '" aria-label="Remove this row">' + I('trash') + '</button></td></tr>';
    }).join('');
    return (rows.length ? '<div class="ppetab"><table class="pprtab">' + head + body + '</table></div>' : '<div class="pprempty sm">None.</div>') +
      '<button class="pprbtn ghost" data-a="ppe-addrow" data-k="' + kind + '">' + I('plus') + 'Add ' + (kind === 'haz' ? 'a material' : 'a contact') + '</button>';
  }
  function photoEd() {
    var rows = st.pho.filter(function (r) { return !r.del; });
    if (!rows.length) return '<div class="pprempty sm">No photos. Photos are added by the crew (Preplan Builder or the Preplans app).</div>';
    return '<div class="ppephotos">' + rows.map(function (r) {
      var i = st.pho.indexOf(r), a = r.att[0];
      return '<figure>' + (a ? '<img loading="lazy" src="' + E(a.url + '?token=' + encodeURIComponent(R.tok || '')) + '" alt="' + E(r.a.photo_view || 'Photo') + '">' : '<div class="pprempty sm">No image</div>') +
        '<select class="pprin" data-e="pho" data-i="' + i + '" data-k="photo_view" aria-label="Photo of">' + opts('photo_view', r.a.photo_view || '', true) + '</select>' +
        '<input class="pprin" data-e="pho" data-i="' + i + '" data-k="photo_caption" maxlength="160" placeholder="Caption" aria-label="Caption" value="' + E(r.a.photo_caption || '') + '">' +
        '<button class="pprbtn ghost sm" data-a="ppe-delrow" data-k="pho" data-i="' + i + '">' + I('trash') + 'Delete photo</button></figure>';
    }).join('') + '</div>';
  }
  function palette() {
    var groups = []; S.features.forEach(function (f) { if (groups.indexOf(f[5]) < 0) groups.push(f[5]); });
    return '<div class="ppepal">' + groups.map(function (g) { return '<div class="ppepalg"><div class="pprcksh">' + E(g) + '</div><div class="ppepalb">' + S.features.filter(function (f) { return f[5] === g; }).map(function (f) { return '<button class="ppeadd' + (st.add === f[0] ? ' on' : '') + '" data-a="ppe-add" data-v="' + f[0] + '" title="' + E(f[2]) + '" aria-label="Add ' + E(f[2]) + '">' + sym(f[0], 26) + '</button>'; }).join('') + '</div></div>'; }).join('') + '</div>';
  }
  function selPanel() {
    if (st.sel == null || !st.feats[st.sel] || st.feats[st.sel].del) return '<div class="ppehint">Tap a symbol on the map to change it, or drag it to move it. Pick a symbol below, then tap the map, to add one.</div>';
    var f = st.feats[st.sel], a = f.a, i = st.sel, at = function (k) { return ' class="pprin" data-e="feats" data-i="' + i + '" data-k="' + k + '"'; };
    return '<div class="ppesel"><div class="ppeselh">' + sym(a.feature_type, 30) + '<b>' + E(a.feat_label || (FT[a.feature_type] || FT.note).name) + '</b><span style="flex:1"></span><button class="pprbtn ghost sm" data-a="ppe-unsel">Done</button></div>' +
      '<div class="ppegrid">' +
      '<label class="ppef"><span>What is here</span><select' + at('feature_type') + '>' + opts('feature_type', a.feature_type) + '</select></label>' +
      '<label class="ppef"><span>Label (shows on the map)</span><input' + at('feat_label') + ' maxlength="60" value="' + E(a.feat_label || '') + '"></label>' +
      '<label class="ppef"><span>Floor / level</span><input' + at('feat_floor') + ' maxlength="20" value="' + E(a.feat_floor || '') + '"></label>' +
      '<label class="ppef"><span>Sensitive (off the open field view)</span><select' + at('feat_sensitive') + (a.feature_type === 'knox' ? ' disabled' : '') + '>' + opts('yesno', a.feat_sensitive || 'No') + '</select></label>' +
      '<label class="ppef wide"><span>Details</span><textarea rows="2"' + at('feat_details') + ' maxlength="300">' + E(a.feat_details || '') + '</textarea></label></div>' +
      '<button class="pprbtn warn" data-a="ppe-delfeat">' + I('trash') + 'Delete this item</button></div>';
  }
  function outlineBar() {
    var n = st.fps.filter(function (f) { return !f.del; }).length;
    if (st.draw) return '<div class="ppeout on"><b>Drawing an outline:</b> tap each corner of the building in order (' + st.draw.length + ' so far). <button class="pprbtn ok sm" data-a="ppe-drawdone"' + (st.draw.length < 3 ? ' disabled' : '') + '>' + I('check') + 'Finish outline</button><button class="pprbtn ghost sm" data-a="ppe-drawcancel">Cancel</button></div>';
    var pin = st.ll ? '' : '<div class="ppeout on"><b>No front-door pin.</b> It can\'t load onto the Command Board without one. <button class="pprbtn ok sm" data-a="ppe-add" data-v="__pin">' + I('plus') + 'Set the pin</button></div>';
    return pin + '<div class="ppeout"><b>Building outline' + (n === 1 ? '' : 's') + ':</b> ' + (n ? 'drag a white corner to move it; drag a small middle dot to add a corner.' : 'none yet.') +
      ' <button class="pprbtn ghost sm" data-a="ppe-draw">' + I('plus') + (n ? 'Draw another' : 'Draw outline') + '</button>' + (n ? '<button class="pprbtn ghost sm" data-a="ppe-delfp">' + I('trash') + 'Remove outline' + (n > 1 ? 's' : '') + '</button>' : '') + '</div>';
  }
  function render() {
    var s = st.s;
    var head = '<div class="pprtop ppetop"><div class="pprtitle"><div class="k">Editing · ' + E(s.site_id || '') + ' · ' + E(s.status || '') + '</div><h1>' + E(s.site_name || '(no name)') + '</h1><div class="pprsub" id="ppeCount">' + (changeCount() ? changeCount() + ' change' + (changeCount() > 1 ? 's' : '') : 'No changes yet') + '</div></div><span style="flex:1"></span>' +
      '<div class="pprtopb"><button class="pprbtn ghost" data-a="ppe-cancel">' + I('x') + '<span>Cancel</span></button><button class="pprbtn ok" data-a="ppe-save">' + I('check') + '<span>Save changes</span></button></div></div>' +
      (s.status === 'Approved' ? '<div class="pprhint bad ppewarn">This preplan is approved: saved changes show on the field maps and the Command Board right away.</div>' : '');
    var map = '<section class="pprcard"><h3>Map <span class="dim">drag anything to move it</span></h3>' + outlineBar() + '<div id="ppeMap" class="pprmap ppemap' + (st.add || st.draw ? ' placing' : '') + '"></div>' +
      (st.add ? '<div class="ppehint on">Tap the map to place: <b>' + E(st.add === '__pin' ? 'the front-door pin' : (FT[st.add] || {}).name || st.add) + '</b> <button class="pprbtn ghost sm" data-a="ppe-add" data-v="">Cancel</button></div>' : '') +
      '<div id="ppeSel">' + selPanel() + '</div><h4 class="ppeh4">Add to the map</h4>' + palette() + '</section>';
    var pages = S.pages.map(function (p) { return '<section class="pprcard"><h3>' + E(p.t) + '</h3><div class="ppegrid">' + p.f.map(fieldInput).join('') + '</div></section>'; }).join('');
    var ids = '<section class="pprcard"><h3>Preplan record</h3><div class="ppegrid">' + ['site_id', 'submit_type', 'replaces_site_id'].map(fieldInput).join('') + '</div><div class="ppehint">Status, reviewer and dates are set by the Approve / Send back buttons, not here.</div></section>';
    document.getElementById('pprMain').innerHTML = head + '<div class="ppecol">' + map + pages +
      '<section class="pprcard"><h3>Hazardous materials</h3>' + rowTable('haz', [['material', 'Material'], ['un_number', 'UN'], ['erg_guide', 'ERG'], ['quantity', 'Qty'], ['haz_location', 'Where'], ['nfpa_h', 'H'], ['nfpa_f', 'F'], ['nfpa_i', 'I'], ['nfpa_s', 'Special'], ['haz_notes', 'Notes']]) + '</section>' +
      '<section class="pprcard"><h3>Contacts <i class="pprlock">🔒</i></h3>' + rowTable('con', [['contact_role', 'Role'], ['contact_name', 'Name'], ['contact_phone', 'Phone'], ['contact_phone2', 'Other phone'], ['available_24h', '24 h'], ['contact_notes', 'Notes']]) + '</section>' +
      '<section class="pprcard"><h3>Photos</h3>' + photoEd() + '</section>' + ids +
      '<div class="pprtopb ppebot"><button class="pprbtn ghost" data-a="ppe-cancel">Cancel</button><button class="pprbtn ok" data-a="ppe-save">' + I('check') + 'Save changes</button></div></div>';
    drawMap(true);
  }

  // ---------- the editable map ----------
  function icon(code, label, sel) { return window.L.divIcon({ className: 'ppmkw', html: '<div class="ppmk' + (sel ? ' ppesel-on' : '') + '">' + sym(code, 24) + (label && !/^side_/.test(code) ? '<b class="pplbl">' + E(label) + '</b>' : '') + '</div>', iconSize: [34, 34], iconAnchor: [17, 17] }); }
  function drawMap(fit) {
    var el = document.getElementById('ppeMap'); if (!el || !window.L) return;
    var keep = !fit && P.map ? { c: P.map.getCenter(), z: P.map.getZoom() } : null;
    if (P.map) { try { P.map.remove(); } catch (e) {} }
    var Lf = window.L, m = P.map = Lf.map(el, { zoomControl: true, scrollWheelZoom: false, maxZoom: 21, doubleClickZoom: !st.draw });
    Lf.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 21, maxNativeZoom: 19, attribution: 'Esri, Maxar, Earthstar Geographics' }).addTo(m);
    Lf.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', { maxZoom: 21, maxNativeZoom: 19, opacity: 0.7 }).addTo(m);
    var pts = [];
    st.fps.forEach(function (f) {
      if (f.del) return;
      f.rings.forEach(function (ring, ri) {
        pts = pts.concat(ring);
        var poly = Lf.polygon(ring, { color: '#FDB833', weight: 3, fillColor: '#FDB833', fillOpacity: 0.12, interactive: false }).addTo(m);
        ring.forEach(function (p, pi) {
          var v = Lf.marker(p, { draggable: true, icon: Lf.divIcon({ className: 'ppevx', iconSize: [14, 14], iconAnchor: [7, 7] }), title: 'Drag to move this corner' }).addTo(m);
          v.on('drag', function (ev) { var q = ev.target.getLatLng(); ring[pi] = [r6(q.lat), r6(q.lng)]; poly.setLatLngs(ring); });
          v.on('dragend', function () { touch(); drawMap(false); });
          var nx = ring[(pi + 1) % ring.length], mid = [(p[0] + nx[0]) / 2, (p[1] + nx[1]) / 2];
          var mv = Lf.marker(mid, { draggable: true, opacity: 0.8, icon: Lf.divIcon({ className: 'ppevx mid', iconSize: [10, 10], iconAnchor: [5, 5] }), title: 'Drag to add a corner here' }).addTo(m);
          mv.on('dragstart', function () { ring.splice(pi + 1, 0, mid.slice()); });
          mv.on('drag', function (ev) { var q = ev.target.getLatLng(); ring[pi + 1] = [r6(q.lat), r6(q.lng)]; poly.setLatLngs(ring); });
          mv.on('dragend', function () { touch(); drawMap(false); });
        });
      });
    });
    if (st.draw && st.draw.length) { Lf.polyline(st.draw, { color: '#3fa9ff', weight: 3, dashArray: '6 5' }).addTo(m); st.draw.forEach(function (p) { Lf.circleMarker(p, { radius: 5, color: '#3fa9ff', fillOpacity: 1 }).addTo(m); }); }
    if (st.ll) {
      pts.push(st.ll);
      var pin = Lf.marker(st.ll, { draggable: true, zIndexOffset: 900, title: 'Front door / preplan pin: drag to move', icon: Lf.divIcon({ className: 'pprpinw', html: '<div class="pprpin"></div>', iconSize: [22, 30], iconAnchor: [11, 30] }) }).addTo(m);
      pin.on('dragend', function (ev) { var q = ev.target.getLatLng(); st.ll = [r6(q.lat), r6(q.lng)]; touch(); });
    }
    st.feats.forEach(function (f, i) {
      if (f.del || !f.ll) return; pts.push(f.ll);
      var mk = Lf.marker(f.ll, { draggable: true, zIndexOffset: st.sel === i ? 800 : 0, icon: icon(f.a.feature_type, f.a.feat_label, st.sel === i), title: f.a.feat_label || (FT[f.a.feature_type] || FT.note).name }).addTo(m);
      mk.on('dragend', function (ev) { var q = ev.target.getLatLng(); f.ll = [r6(q.lat), r6(q.lng)]; touch(); });
      mk.on('click', function () { if (st.draw || st.add) return; st.sel = i; refreshSel(); drawMap(false); });
    });
    m.on('click', function (ev) {
      var p = [r6(ev.latlng.lat), r6(ev.latlng.lng)];
      if (st.draw) { st.draw.push(p); var b = document.querySelector('.ppeout'); if (b) b.outerHTML = outlineBar(); return drawMap(false); }
      if (st.add === '__pin') { st.ll = p; st.add = null; touch(); return render(); }
      if (st.add) {
        var t = st.add; st.feats.push({ gid: null, isNew: true, a: { feature_type: t, feat_label: '', feat_details: '', feat_floor: '', feat_sensitive: S.sensitiveTypes.indexOf(t) >= 0 ? 'Yes' : 'No' }, ll: p });
        st.sel = st.feats.length - 1; st.add = null; touch(); return render();
      }
    });
    var zc = function () { el.classList.toggle('ppzhi', m.getZoom() >= 20); }; m.on('zoomend', zc);
    if (keep) m.setView(keep.c, keep.z, { animate: false });
    else if (pts.length > 1) m.fitBounds(Lf.latLngBounds(pts).pad(0.25), { maxZoom: 20 }); else if (pts.length) m.setView(pts[0], 19); else m.setView([37.55, -79.85], 11);
    setTimeout(zc, 0);
  }
  function refreshSel() { var el = document.getElementById('ppeSel'); if (el) el.innerHTML = selPanel(); }

  // ---------- events (called from ppr.js) ----------
  P.act = function (a, el) {
    if (!P.on || !/^ppe-/.test(a)) return false;
    if (a === 'ppe-cancel') { if (st.dirty && !confirm('Throw away your edits?')) return true; P.stop(); R.view(); return true; }
    if (a === 'ppe-save') { save(); return true; }
    if (a === 'ppe-add') { st.add = el.dataset.v || null; st.draw = null; st.sel = null; render(); return true; }
    if (a === 'ppe-unsel') { st.sel = null; refreshSel(); drawMap(false); return true; }
    if (a === 'ppe-delfeat') { var f = st.feats[st.sel]; if (f) { if (f.isNew) st.feats.splice(st.sel, 1); else f.del = true; } st.sel = null; touch(); render(); return true; }
    if (a === 'ppe-draw') { st.draw = []; st.add = null; st.sel = null; render(); return true; }
    if (a === 'ppe-drawcancel') { st.draw = null; render(); return true; }
    if (a === 'ppe-drawdone') { if (st.draw.length >= 3) { st.fps.push({ gid: null, isNew: true, a: { fp_label: 'Outline' }, rings: [st.draw.slice()] }); touch(); } st.draw = null; render(); return true; }
    if (a === 'ppe-delfp') { if (!confirm('Remove the building outline' + (st.fps.filter(function (f) { return !f.del; }).length > 1 ? 's' : '') + '? You can draw a new one.')) return true; st.fps = st.fps.filter(function (f) { return !f.isNew; }); st.fps.forEach(function (f) { f.del = true; }); touch(); render(); return true; }
    if (a === 'ppe-addrow') { var k = el.dataset.k, a2 = {}; Object.keys(S.child[KIDS[k]].f).forEach(function (x) { a2[x] = null; }); if (k === 'con') a2.available_24h = 'No'; st[k].push({ gid: null, isNew: true, a: a2 }); touch(); render(); return true; }
    if (a === 'ppe-delrow') { var r = st[el.dataset.k][+el.dataset.i]; if (r) { if (el.dataset.k === 'pho' && !confirm('Delete this photo from the preplan?')) return true; if (r.isNew) st[el.dataset.k].splice(+el.dataset.i, 1); else r.del = true; } touch(); render(); return true; }
    return true;
  };
  function onEdit(e) {
    var t = e.target, kind = t.dataset && t.dataset.e; if (!P.on || !kind) return;
    var k = t.dataset.k, v = t.value;
    if (kind === 'site') {
      var f = fl(k);
      st.s[k] = v === '' ? null : f.t === 'I' ? (isNaN(parseInt(v, 10)) ? null : parseInt(v, 10)) : f.t === 'T' ? new Date(v + 'T12:00:00').getTime() : v;
    } else {
      var r = st[kind][+t.dataset.i]; if (!r) return; r.a[k] = v === '' ? null : v;
      if (kind === 'feats') {
        if (k === 'feature_type' && S.sensitiveTypes.indexOf(v) >= 0) r.a.feat_sensitive = 'Yes';
        if (e.type === 'change') { refreshSel(); drawMap(false); }
      }
    }
    touch();
  }
  document.addEventListener('input', onEdit); document.addEventListener('change', onEdit);

  // ---------- what changed ----------
  function siteChanges() {
    var o = st.d.site, out = {};
    Object.keys(S.site).forEach(function (k) { if (S.review.indexOf(k) >= 0) return; var a = st.s[k] == null ? null : st.s[k], b = o[k] == null ? null : o[k]; if (String(a) !== String(b)) out[k] = a; });
    return out;
  }
  function pinMoved() { var a = st.ll, b = st.d.ll; return !!a && (!b || a[0] !== b[0] || a[1] !== b[1]); }
  function kidChanges(kind) {
    return st[kind].filter(function (r) {
      if (r.isNew || r.del) return true;
      if (kind === 'feats') return JSON.stringify([r.a, r.ll]) !== r.o;
      if (kind === 'fps') return JSON.stringify([r.a.fp_label || '', r.rings]) !== r.o;
      return JSON.stringify(r.a) !== r.o;
    });
  }
  function changeCount() { if (!st) return 0; var n = Object.keys(siteChanges()).length + (pinMoved() ? 1 : 0); Object.keys(KIDS).forEach(function (k) { n += kidChanges(k).length; }); return n; }
  P.changeCount = changeCount;

  // ---------- the edits ArcGIS gets (one all-or-nothing applyEdits; exposed for tests) ----------
  P.build = function (ids, who, now) {
    var s = st.d.site, gid = s.GlobalID, siteNew = Object.assign({}, st.s), rs = restricted(siteNew), restrChanged = rs !== restricted(s);
    var edits = [], siteUp = Object.assign({ GlobalID: gid }, siteChanges());
    var n = changeCount();
    var line = '[Edited in review: ' + n + ' change' + (n === 1 ? '' : 's') + ' by ' + who + ', ' + new Date(now).toLocaleDateString() + ']';
    siteUp.review_notes = ((s.review_notes ? s.review_notes + '\n' : '') + line).slice(-1000);
    var su = { attributes: siteUp }; if (pinMoved()) su.geometry = { x: st.ll[1], y: st.ll[0], spatialReference: { wkid: 4326 } };
    edits.push({ id: ids.Preplan_Sites, updates: [su] });
    Object.keys(KIDS).forEach(function (kind) {
      var t = KIDS[kind], spec = S.child[t], lid = ids[t]; if (lid == null) return;
      var adds = [], ups = [], dels = [];
      var geom = function (r) { return kind === 'feats' ? (r.ll ? { x: r.ll[1], y: r.ll[0], spatialReference: { wkid: 4326 } } : null) : kind === 'fps' ? { rings: r.rings.map(function (ring) { var g = ring.map(function (p) { return [p[1], p[0]]; }); var a = g[0], z = g[g.length - 1]; if (a[0] !== z[0] || a[1] !== z[1]) g.push(a.slice()); return g; }), spatialReference: { wkid: 4326 } } : undefined; };
      var attrsOf = function (r) { var o = {}; Object.keys(spec.f).forEach(function (k) { if (k in r.a) o[k] = r.a[k]; }); return o; };
      kidChanges(kind).forEach(function (r) {
        if (r.del) { if (r.gid) dels.push(r.gid); return; }
        var at = attrsOf(r);
        if (r.isNew) { at.GlobalID = guid(); at.parentglobalid = gid; if (s.status === 'Approved' || s.status === 'Assigned') { at[spec.stamp[0]] = s.status; at[spec.stamp[1]] = rs; } /* approval stamps the rest */ var ad = { attributes: at }; if (spec.geom) ad.geometry = geom(r); adds.push(ad); return; }
        at.GlobalID = r.gid; var up = { attributes: at }; if (spec.geom) up.geometry = geom(r); ups.push(up);
      });
      if (restrChanged && s.status === 'Approved') { // keep every child's restricted stamp in step with the site
        var touched = ups.map(function (u) { return u.attributes.GlobalID; });
        ups.forEach(function (u) { u.attributes[spec.stamp[1]] = rs; });
        st[kind].forEach(function (r) { if (r.gid && !r.del && touched.indexOf(r.gid) < 0) { var a = { GlobalID: r.gid }; a[spec.stamp[1]] = rs; ups.push({ attributes: a }); } });
      }
      if (adds.length || ups.length || dels.length) { var e = { id: lid }; if (adds.length) e.adds = adds; if (ups.length) e.updates = ups; if (dels.length) e.deletes = dels; edits.push(e); }
    });
    return edits;
  };
  async function save() {
    if (!changeCount()) { U.toast('Nothing has changed.', 'info', 3000); return; }
    var bad = st.con.filter(function (r) { return !r.del && !(r.a.contact_name || r.a.contact_phone); }).length + st.haz.filter(function (r) { return !r.del && !r.a.material; }).length;
    if (bad) { U.toast('Fill in or remove the empty hazmat / contact rows first.', 'err', 5000); return; }
    var go = async function () {
      try {
        R.h.wait('Saving your edits…');
        var ids = R.h.reviewIds(), edits = P.build(ids, R.h.me(), Date.now());
        var r = await A.req(R.h.reviewUrl() + '/applyEdits', { edits: edits, useGlobalIds: true, rollbackOnFailure: true }, true);
        var errs = []; (Array.isArray(r) ? r : []).forEach(function (l) { ['addResults', 'updateResults', 'deleteResults'].forEach(function (k) { (l[k] || []).forEach(function (x) { if (!x.success) errs.push((x.error && x.error.description) || k.replace('Results', '') + ' failed'); }); }); });
        if (r && r.error) errs.push(r.error.message || 'ArcGIS refused the save');
        if (errs.length) throw new Error(R.whyFailed ? R.whyFailed(errs[0]) : errs[0]);
        var gid = st.d.site.GlobalID, live = st.s.status === 'Approved'; P.stop(); R.cur._stale = true; await R.h.load(); R.h.done();
        U.toast('Saved. ' + (live ? 'The field maps and the Command Board have it now.' : 'Approve it when you\'re ready.'), 'ok', 5000);
        R.h.openSite(gid);
      } catch (e) { R.h.done(); U.toast('Not saved: ' + E(R.whyFailed ? R.whyFailed(e.message) : e.message), 'err', 12000); }
    };
    if (st.s.status === 'Approved') return U.confirm('Save changes to an approved preplan?', 'It\'s live: the field maps and the Command Board show your changes as soon as they\'re saved.', 'Save changes', go);
    go();
  }
})(window.CP);

/* EM OPS — Storm follow-ups: setup and health check (Setup → Storm follow-ups). Dec 3, 2026.
   Adds the staff tracking fields to the Responder Storm Situation Reports and Responder House Checks services
   (the Survey123 forms' own source services), keeps them out of every public view, and makes two staff views:
   - BOCO_Storm_FollowUps     Query, Update · BOCO Access 1 – EM            (Building Official follow-ups)
   - BOCO_HouseChecks_Staff   Query, Update · Access 1 + House Check Reviewers (house check status, rechecks)
   followups.html reads and writes only these views. The forms stay public add-only. Safe to rerun: adds what's missing,
   hides staff fields wherever anonymous users could read or set them, never removes data. Schema: fu.data.js. */
(function (CP) {
  'use strict';
  var OPS = CP.ops, A = CP.arc, U = CP.ui, E = CP.esc, I = U.icon;
  var FX = OPS.followups = { lines: [], busy: false, settle: 2500 };
  var D = window.FU_SCHEMA, TAGS = 'Emergency Management,Stormwatch,House Checks,Follow-ups,BEACON';
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  function P(path) { return A.portal + '/sharing/rest' + path; }
  function admin(url) { return url.replace('/rest/services/', '/rest/admin/services/'); }
  function me() { return A.user.username; }
  function item(id) { return A.req(P('/content/items/' + id), {}); }
  function capsSame(a, b) { var n = function (x) { return String(x || '').split(',').map(function (y) { return y.trim(); }).filter(Boolean).sort().join(','); }; return n(a) === n(b); }
  async function anon(url, params) {
    var j = await fetch(url + '?' + new URLSearchParams(Object.assign({ f: 'json', _: Date.now() }, params || {})), { cache: 'no-store', credentials: 'omit' }).then(function (r) { return r.json(); });
    if (j && j.error) { var e = new Error(j.error.message || 'refused'); e.code = j.error.code; throw e; } return j;
  }
  function staffNames(k) { return D.fields[k].map(function (f) { return f.name; }); }
  async function groupIds(titles) {
    var out = [];
    for (var t of titles) { var r = await A.req(P('/community/groups'), { q: 'title:"' + t + '" AND orgid:' + A.user.orgId, num: 10 }); var g = (r.results || []).filter(function (x) { return x.title === t; })[0]; if (!g) throw new Error('group not found: ' + t); out.push(g.id); }
    return out;
  }
  async function findService(name) { try { var j = await A.req(D.base + name + '/FeatureServer', { _: Date.now() }); if (j && j.serviceItemId) return await item(j.serviceItemId); } catch (e) {} return null; }

  // 1. staff fields on the source layer
  async function fields(k, st) {
    var it = await item(D.src[k].item), url = it.url.replace(/\/$/, ''), li = await A.req(url + '/0', { _: Date.now() });
    var have = {}; (li.fields || []).forEach(function (f) { have[f.name] = f; });
    var add = D.fields[k].filter(function (f) { return !have[f.name]; });
    if (add.length) { var r = await A.req(admin(url) + '/0/addToDefinition', { addToDefinition: { fields: add } }, true); if (r.success === false) throw new Error('ArcGIS refused the new fields'); await sleep(FX.settle); }
    // pick lists: add the schema's values to each list; values someone added in ArcGIS are kept
    var codes = function (f) { return ((f && f.domain) || {}).codedValues || []; }, grow = [];
    D.fields[k].forEach(function (f) {
      if (!f.domain || !have[f.name]) return;
      var cur = codes(have[f.name]), names = cur.map(function (c) { return c.code; }), extra = codes(f).filter(function (c) { return names.indexOf(c.code) < 0; });
      if (!have[f.name].domain || extra.length) grow.push({ name: f.name, domain: { type: 'codedValue', name: f.domain.name, codedValues: cur.concat(extra) } });
    });
    if (grow.length) { await A.req(admin(url) + '/0/updateDefinition', { updateDefinition: { fields: grow } }, true); await sleep(FX.settle); }
    st[k] = { src: it, url: url, layerName: li.name, formFields: D.formFields[k].filter(function (n) { return have[n]; }) };
    return (add.length ? 'added ' + add.map(function (f) { return f.name; }).join(', ') : 'all ' + D.fields[k].length + ' staff fields there') + (grow.length ? '; pick lists: ' + grow.map(function (g) { return g.name; }).join(', ') : '');
  }
  // 2. every existing view of the source: staff fields hidden where anonymous users can read or write
  async function lockViews(k, st) {
    var rel = await A.req(P('/content/items/' + st[k].src.id + '/relatedItems'), { relationshipType: 'Service2Service', direction: 'forward' }), out = [];
    for (var v of rel.relatedItems || []) {
      if (!v.url || v.title === D.viewSpec[k].title) continue;
      var url = v.url.replace(/\/$/, ''), sv = await A.req(url, { _: Date.now() }), li = await A.req(url + '/0', { _: Date.now() });
      var pub = v.access === 'public', addOnly = !/Query/.test(sv.capabilities || '');
      if (!pub && !addOnly) { out.push(v.title + ': staff (left as is)'); continue; }
      var show = staffNames(k).filter(function (n) { return (li.fields || []).some(function (f) { return f.name === n; }); });
      if (show.length) { await A.req(admin(url) + '/0/updateDefinition', { updateDefinition: { fields: show.map(function (n) { return { name: n, visible: false }; }) } }, true); await sleep(FX.settle); }
      out.push(v.title + (show.length ? ': hid ' + show.length + ' staff fields' : ': no staff fields'));
    }
    return out.join(' · ') || 'no other views';
  }
  // 3. the staff view
  async function view(k, st) {
    var spec = D.viewSpec[k], it = await findService(spec.name), made = false;
    if (!it) {
      var f = await A.req(P('/content/users/' + me()), {}), fid = ((f.folders || []).find(function (x) { return x.title === 'BEACON Stormwatch'; }) || {}).id;
      if (!fid) { var c = await A.req(P('/content/users/' + me() + '/createFolder'), { title: 'BEACON Stormwatch' }, true); fid = (c.folder || {}).id; }
      var r = await A.req(P('/content/users/' + me() + (fid ? '/' + fid : '') + '/createService'), { createParameters: { name: spec.name, isView: true, sourceSchemaChangesAllowed: true, isUpdatableView: true, capabilities: spec.caps, spatialReference: { wkid: 4326 } }, outputType: 'featureService', isView: true, tags: TAGS + ',View', snippet: spec.title + ': staff tracking for Storm Follow-ups (followups.html). Sign-in only.' }, true);
      if (!r.success) throw new Error('ArcGIS could not create the view');
      it = await item(r.itemId); made = true;
      await A.req(P('/content/users/' + me() + '/items/' + it.id + '/update'), { title: spec.title, description: 'Staff view of ' + st[k].src.title + ' for BEACON Storm Follow-ups (followups.html). Made by EM Ops Setup → Storm follow-ups; do not rename its layer.' }, true).catch(function () {});
      await A.req(P('/content/users/' + me() + '/addRelationship'), { originItemId: st[k].src.id, destinationItemId: it.id, relationshipType: 'Service2Service' }, true).catch(function () {});
    }
    var url = it.url.replace(/\/$/, ''), j = await A.req(url, { _: Date.now() });
    if (!(j.layers || []).some(function (l) { return l.id === 0; })) {
      var src = await A.req(st[k].url + '/0', {});
      var d = { id: 0, name: src.name, type: 'Feature Layer', displayField: src.displayField, geometryType: src.geometryType, drawingInfo: src.drawingInfo, adminLayerInfo: { viewLayerDefinition: { sourceServiceName: D.src[k].svc, sourceLayerId: 0, sourceLayerFields: '*' } } };
      var a = await A.req(admin(url) + '/addToDefinition', { addToDefinition: { layers: [d] } }, true); if (a.success === false) throw new Error('could not add the layer to the view');
      await sleep(FX.settle); j = await A.req(url, { _: Date.now() });
    }
    if (!capsSame(j.capabilities, spec.caps)) await A.req(admin(url) + '/updateDefinition', { updateDefinition: { capabilities: spec.caps } }, true);
    var li = await A.req(url + '/0', { _: Date.now() }), want = staffNames(k).concat(st[k].formFields), hidden = want.filter(function (n) { return !(li.fields || []).some(function (f) { return f.name === n; }); });
    if (hidden.length) { await A.req(admin(url) + '/0/updateDefinition', { updateDefinition: { fields: hidden.map(function (n) { return { name: n, visible: true }; }) } }, true); await sleep(FX.settle); }
    var gs = await groupIds(spec.groups);
    var sh = await A.req(P('/content/users/' + it.owner + '/items/' + it.id + '/share'), { everyone: false, org: false, groups: gs.join(',') }, true), miss = sh.notSharedWith || [];
    if (miss.length) { var g = await A.req(P('/content/items/' + it.id + '/groups'), {}).catch(function () { return {}; }), have = (g.admin || []).concat(g.member || [], g.other || []).map(function (x) { return x.id; }); miss = miss.filter(function (id) { return have.indexOf(id) < 0; }); if (miss.length) throw new Error('could not share with ' + miss.length + ' group(s)'); }
    if (!it.protected) await A.req(P('/content/users/' + it.owner + '/items/' + it.id + '/protect'), {}, true).catch(function () {});
    st[k].view = { id: it.id, url: url };
    return (made ? 'created' : 'checked') + (hidden.length ? ', showed ' + hidden.join(', ') : '') + ' · shared with ' + spec.groups.join(', ');
  }
  // 4. the ArcGIS app: two staff web maps (pop-ups + form with the log calculations) and the Experience Builder app
  var X = window.FU_APP;
  async function findItem(title, type) { var r = await A.req(P('/search'), { q: 'title:"' + title + '" AND type:"' + type + '" AND owner:' + me(), num: 20 }); return (r.results || []).filter(function (x) { return x.title === title && x.type === type; })[0] || null; }
  async function folderId() { var f = await A.req(P('/content/users/' + me()), {}), fid = ((f.folders || []).find(function (x) { return x.title === 'BEACON Stormwatch'; }) || {}).id; if (!fid) { var c = await A.req(P('/content/users/' + me() + '/createFolder'), { title: 'BEACON Stormwatch' }, true); fid = (c.folder || {}).id; } return fid; }
  async function upsert(title, type, text, extra) {
    var it = await findItem(title, type), made = false;
    if (!it) { var fid = await folderId(); var r = await A.req(P('/content/users/' + me() + (fid ? '/' + fid : '') + '/addItem'), Object.assign({ type: type, title: title, text: text, tags: TAGS }, extra || {}), true); if (!r.success) throw new Error('could not create ' + title); it = await item(r.id); made = true; }
    else {
      try { var old = await A.req(P('/content/items/' + it.id + '/data'), {}); var fd = new FormData(); fd.append('f', 'json'); fd.append('token', await A.token()); fd.append('file', new Blob([JSON.stringify(old)], { type: 'application/json' }), 'before-' + new Date().toISOString().slice(0, 10) + '.json'); fd.append('resourcesPrefix', 'claudeBackup'); await fetch(P('/content/users/' + it.owner + '/items/' + it.id + '/addResources'), { method: 'POST', body: fd }); } catch (e) {}
      await A.req(P('/content/users/' + it.owner + '/items/' + it.id + '/update'), Object.assign({ text: text }, extra || {}), true);
    }
    return { it: it, made: made };
  }
  async function shareTo(it, titles) { var gs = await groupIds(titles); var sh = await A.req(P('/content/users/' + it.owner + '/items/' + it.id + '/share'), { everyone: false, org: false, groups: gs.join(',') }, true), miss = sh.notSharedWith || [];
    if (miss.length) { var g = await A.req(P('/content/items/' + it.id + '/groups'), {}).catch(function () { return {}; }), have = (g.admin || []).concat(g.member || [], g.other || []).map(function (x) { return x.id; }); miss = miss.filter(function (id) { return have.indexOf(id) < 0; }); if (miss.length) throw new Error('could not share ' + it.title); } if (!it.protected) await A.req(P('/content/users/' + it.owner + '/items/' + it.id + '/protect'), {}, true).catch(function () {}); }
  async function maps(st) {
    var out = [];
    for (var k of ['bo', 'hc']) {
      var v = st[k] && st[k].view; if (!v) { var it0 = await findService(D.viewSpec[k].name); v = { id: it0.id, url: it0.url.replace(/\/$/, '') }; st[k] = Object.assign(st[k] || {}, { view: v }); }
      var json = k === 'bo' ? X.mapBo(v) : X.mapHc(v), lf = await A.req(v.url + '/0', { _: Date.now() }); X.fitMap(json, lf.fields);
      var r = await upsert(X.MAP_TITLES[k], 'Web Map', JSON.stringify(json), { snippet: k === 'bo' ? 'Staff map: open and done Building Official follow-ups, with the update form.' : 'Staff map: open and handled house checks, with the update form. Personal information.', extent: '-80.2,37.3,-79.4,37.85', typeKeywords: 'ArcGIS Online,Explorer Web Map,Map,Online Map,Web Map' });
      await shareTo(r.it, D.viewSpec[k].groups); st[k].map = r.it.id; out.push((r.made ? 'created ' : 'updated ') + r.it.id);
    }
    return out.join(' · ');
  }
  async function app(st) {
    var cfg = X.app({ bo: st.bo.map, hc: st.hc.map }), text = JSON.stringify(cfg);
    var r = await upsert(X.TITLE, 'Web Experience', text, { snippet: 'Track Building Official follow-ups and house checks after a storm: status, assignment, rechecks and a log. EM staff and house check reviewers.', typeKeywords: X.typeKeywords.join(',') });
    var it = r.it;
    if (r.made) await A.req(P('/content/users/' + me() + '/items/' + it.id + '/update'), { url: 'https://experience.arcgis.com/experience/' + it.id }, true);
    // published copy: config/config.json (remove + add; an in-place update once left old bytes behind)
    await A.req(P('/content/users/' + it.owner + '/items/' + it.id + '/removeResources'), { resource: 'config/config.json' }, true).catch(function () {});
    var fd = new FormData(); fd.append('f', 'json'); fd.append('token', await A.token()); fd.append('file', new Blob([text], { type: 'application/json' }), 'config.json'); fd.append('resourcesPrefix', 'config');
    var ar = await fetch(P('/content/users/' + it.owner + '/items/' + it.id + '/addResources'), { method: 'POST', body: fd }).then(function (x) { return x.json(); });
    if (!ar.success) throw new Error('could not publish the app config');
    await shareTo(it, ['BOCO Access 1 - Emergency Management (Full Access)', 'BOCO Role - House Check Reviewers', 'BOCO Role - Building Officials']);
    st.app = it.id;
    return (r.made ? 'created' : 'updated') + ' https://experience.arcgis.com/experience/' + it.id;
  }
  FX.buildApp = async function (st) { st = st || {}; var a = await maps(st); var b = await app(st); return { maps: a, app: b, st: st }; };

  // 5. health
  FX.health = async function (st) {
    var out = [], ok = function (g, m) { out.push([g ? 'ok' : 'bad', m]); };
    for (var k of ['bo', 'hc']) {
      var nm = k === 'bo' ? 'Storm follow-ups' : 'House checks', v = st[k] && st[k].view; if (!v) { ok(false, nm + ': no staff view'); continue; }
      try { await anon(v.url + '/0/query', { where: '1=1', returnCountOnly: true }); ok(false, nm + ' staff view readable with no sign-in'); } catch (e) { ok(true, nm + ': staff view needs a sign-in'); }
      var li = await A.req(v.url + '/0', { _: Date.now() }), miss = staffNames(k).filter(function (n) { return !(li.fields || []).some(function (f) { return f.name === n; }); });
      ok(!miss.length, nm + (miss.length ? ': staff view is missing ' + miss.join(', ') : ': staff view has every tracking field'));
      ok(/Update/.test(li.capabilities || '') && !/Delete|Create/.test(li.capabilities || ''), nm + ': staff view can update, not add or delete');
      var rel = await A.req(P('/content/items/' + st[k].src.id + '/relatedItems'), { relationshipType: 'Service2Service', direction: 'forward' });
      for (var x of rel.relatedItems || []) {
        if (x.access !== 'public' || !x.url) continue;
        try { var pl = await anon(x.url.replace(/\/$/, '') + '/0'), leak = staffNames(k).filter(function (n) { return (pl.fields || []).some(function (f) { return f.name === n; }); }); ok(!leak.length, x.title + (leak.length ? ': PUBLIC users can see ' + leak.join(', ') : ': no staff fields public')); } catch (e) { ok(true, x.title + ': not readable anonymously'); }
      }
      var src = await anon(D.base + D.src[k].svc + '_form/FeatureServer/0').catch(function () { return null; });
      if (src) ok(!/Query|Update/.test(src.capabilities || ''), nm + ': the form stays add-only');
    }
    return out;
  };
  FX.run = async function () {
    if (FX.busy) return; FX.busy = true; FX.lines = [];
    var st = {}, failed = false;
    var paint = function () { var b = document.getElementById('fxLog'); if (b) b.textContent = FX.lines.join('\n'); };
    var step = async function (name, fn) { if (failed) return; FX.lines.push('… ' + name); paint(); var at = FX.lines.length - 1; try { var r = await fn(); FX.lines[at] = '✓ ' + name + (r ? ': ' + r : ''); } catch (e) { console.warn(name, e); FX.lines[at] = '✗ ' + name + ': ' + (OPS.errText ? OPS.errText(e) : e.message); failed = true; } paint(); };
    try {
      for (var k of ['bo', 'hc']) {
        var kk = k, nm = k === 'bo' ? 'Responder storm reports' : 'House checks';
        await step(nm + ': tracking fields', function () { return fields(kk, st); });
        await step(nm + ': public views', function () { return lockViews(kk, st); });
        await step(nm + ': staff view ' + D.viewSpec[kk].name, function () { return view(kk, st); });
      }
      await step('Staff maps (pop-ups and update forms)', function () { return maps(st); });
      await step('Experience Builder app', function () { return app(st); });
      if (!failed) { var h = await FX.health(st); h.forEach(function (x) { FX.lines.push((x[0] === 'ok' ? '✓ ' : '✗ ') + x[1]); }); FX.result = { ok: h.every(function (x) { return x[0] === 'ok'; }) }; if (CP.store) CP.store.setPref('fxState', { t: Date.now(), bo: st.bo.view.id, hc: st.hc.view.id, app: st.app }); }
      else FX.lines.push('Stopped. Fix the line marked ✗ and run it again; it is safe to rerun.');
    } finally { FX.busy = false; paint(); if (OPS.repaint) OPS.repaint(); }
    return { st: st, failed: failed, result: FX.result };
  };
  FX.panel = function (canPub) {
    var p = CP.store && CP.store.prefs().fxState;
    return '<div class="card" style="margin-top:14px"><h3>' + I('check') + 'Storm follow-ups' + (p ? '<span class="x">' + OPS.chip('Active') + '</span>' : '') + '</h3>' +
      '<p class="dim" style="margin-top:0">Building Official follow-ups from the responder storm report form, and house check tracking (rechecks, handled, referred). Adds staff fields to the two form services, hides them from every public view and makes the two staff views, two staff maps (pop-ups and an update form that keeps the log) and the Experience Builder app <b>BEACON Storm Follow-ups</b>. Safe to rerun.</p>' +
      '<div class="row"><button class="btn pri" data-act="fxBuild"' + (canPub && !FX.busy ? '' : ' disabled') + '>' + I('build') + (p ? 'Check and repair follow-ups' : 'Set up follow-ups') + '</button>' + (p && p.app ? '<a class="btn ghost" target="_blank" rel="noopener" href="https://experience.arcgis.com/experience/' + E(p.app) + '">' + I('link') + 'Open Storm Follow-ups</a>' : '') + '</div>' +
      '<div id="fxLog" class="mono" style="font-size:12.5px;white-space:pre-wrap;margin-top:10px">' + E(FX.lines.join('\n')) + '</div></div>';
  };
  OPS.act.fxBuild = function () { FX.run().catch(function (e) { U.toast(E(e.message), 'err'); }); };
})(window.CP);

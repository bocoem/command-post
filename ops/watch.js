/* EM OPS — EM Watch as the BEACON hub (Setup → EM Watch hub). Dec 3, 2026.
   Puts the BEACON bar, the All of BEACON page and one page per area into EM Watch (Experience Builder
   0ed836c463984dcc86ab3e1a6d36831a), built from ops/catalog.js by ops/watch-app.js. Every tool that can be framed
   opens inside EM Watch; the rest get a new-tab card.
   - Build in the draft: writes the app's draft only, so it can be looked at first (…/experience/<id>/?draft=true).
   - Publish: writes the draft AND the published config (config/config.json). The two differ in other places, so the
     hub is added to each one separately and nothing else moves between them.
   - Remove: takes the hub out of both and puts back the few recorded changes (header height, menu entries).
   Before any write the config being replaced is saved to the item's claudeBackup/ resources, and a build that would
   leave a dangling reference is refused. Safe to rerun: a rebuild replaces the hub's own pieces and keeps their ids.
   Setup → Hub pages calls WX.refresh() so a catalog change reaches EM Watch in the same step (master doc rule 13). */
(function (CP) {
  'use strict';
  var OPS = CP.ops, A = CP.arc, U = CP.ui, E = CP.esc, I = U.icon, X = window.WATCH_APP;
  var WX = OPS.watch = { lines: [], busy: false, state: null };
  var APP = 'https://experience.arcgis.com/experience/' + X.ITEM;
  function P(path) { return A.portal + '/sharing/rest' + path; }
  function cat() { var c = OPS.catalog || window.BEACON_CATALOG; if (!c) throw new Error('ops/catalog.js did not load'); var e = c.lint(); if (e.length) throw new Error('ops/catalog.js: ' + e.join('; ')); return c; }
  function stamp() { var d = new Date(), z = function (n) { return ('0' + n).slice(-2); }; return d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + '-' + z(d.getHours()) + z(d.getMinutes()) + z(d.getSeconds()); }
  async function form(path, fields) { // multipart POST: a 1.5 MB config is sent as it is, not URL-encoded
    var fd = new FormData(); fd.append('f', 'json'); fd.append('token', await A.token());
    Object.keys(fields).forEach(function (k) { var v = fields[k]; if (v && v.blob) fd.append(k, v.blob, v.name); else fd.append(k, v); });
    var r = await fetch(P(path), { method: 'POST', body: fd }).then(function (x) { return x.json(); });
    if (r && r.error) { var e = new Error(r.error.message || 'ArcGIS error'); e.details = r.error.details; throw e; }
    return r;
  }
  var json = function (o, name) { return { blob: new Blob([JSON.stringify(o)], { type: 'application/json' }), name: name }; };

  WX.read = async function () {
    var it = await A.req(P('/content/items/' + X.ITEM), {});
    if (!it || it.type !== 'Web Experience') throw new Error('EM Watch item not found');
    var draft = await A.req(P('/content/items/' + X.ITEM + '/data'), { _: Date.now() });
    var pub = await A.req(P('/content/items/' + X.ITEM + '/resources/config/config.json'), { _: Date.now() });
    if (!draft || !draft.pages || !pub || !pub.pages) throw new Error('could not read the EM Watch config');
    return { it: it, draft: draft, pub: pub };
  };
  async function backup(it, name, cfg) { var r = await form('/content/users/' + it.owner + '/items/' + it.id + '/addResources', { file: json(cfg, name), resourcesPrefix: 'claudeBackup' }); if (!r.success) throw new Error('could not save the backup ' + name); return name; }
  async function saveDraft(it, cfg) {
    var r = await form('/content/users/' + it.owner + '/items/' + it.id + '/update', { text: JSON.stringify(cfg) }); if (!r.success) throw new Error('ArcGIS did not save the draft');
    var back = await A.req(P('/content/items/' + it.id + '/data'), { _: Date.now() }); if (JSON.stringify(back) !== JSON.stringify(cfg)) throw new Error('the saved draft does not match what was sent');
  }
  // published copy: remove + add (an in-place update once left old bytes behind). If the add fails, the old one goes back.
  async function savePublished(it, cfg, old) {
    var base = '/content/users/' + it.owner + '/items/' + it.id, put = function (c) { return form(base + '/addResources', { file: json(c, 'config.json'), resourcesPrefix: 'config' }); };
    await A.req(P(base + '/removeResources'), { resource: 'config/config.json' }, true);
    var r = await put(cfg).catch(function () { return {}; }); if (!r.success) r = await put(cfg).catch(function () { return {}; });
    if (!r.success) { var u = await put(old).catch(function () { return {}; }); throw new Error(u.success ? 'ArcGIS refused the new published config; the old one was put back' : 'ArcGIS refused the new published config AND the old one: restore config/config.json from claudeBackup/ now'); }
    var back = await A.req(P('/content/items/' + it.id + '/resources/config/config.json'), { _: Date.now() }); if (JSON.stringify(back) !== JSON.stringify(cfg)) throw new Error('the published config does not match what was sent');
  }
  function check(before, after, what) { var b = X.lint(before), bad = X.lint(after).filter(function (e) { return b.indexOf(e) < 0; }); if (bad.length) throw new Error(what + ' would have ' + bad.length + ' broken reference(s): ' + bad.slice(0, 3).join('; ') + '. Nothing saved.'); }
  // the same hub already there? (ignores only the build time)
  function sameHub(a, b) { var n = function (c) { c = JSON.parse(JSON.stringify(c)); if (c.attributes && c.attributes[X.KEY]) c.attributes[X.KEY].at = null; return JSON.stringify(c); }; return !!X.manifest(a) && n(a) === n(b); }
  function line(s) { var c = cat(), d = X.summary(s.draft, c), p = X.summary(s.pub, c), f = function (x) { return !x.built ? 'no hub' : x.tools + ' tools' + (x.current ? '' : ' (out of date)'); }; return 'draft: ' + f(d) + ' · published: ' + f(p); }

  // target 'draft' = the draft only; 'live' = draft and published
  WX.build = async function (target) {
    var c = cat(), s = await WX.read(), ids = X.ids([s.draft, s.pub], c), at = new Date().toISOString(), t = stamp(), out = [];
    var nd = X.apply(s.draft, c, ids, { at: at }); check(s.draft, nd, 'the draft');
    var np = target === 'live' ? X.apply(s.pub, c, ids, { at: at }) : null; if (np) check(s.pub, np, 'the published app');
    if (!sameHub(s.draft, nd)) { await backup(s.it, 'draft-' + (X.manifest(s.draft) ? 'hub' : 'before-hub') + '-' + t + '.json', s.draft); await saveDraft(s.it, nd); out.push('draft saved'); }
    else out.push('draft already current');
    if (np) {
      if (!sameHub(s.pub, np)) { await backup(s.it, 'published-' + (X.manifest(s.pub) ? 'hub' : 'before-hub') + '-' + t + '.json', s.pub); await savePublished(s.it, np, s.pub); out.push('published'); }
      else out.push('published copy already current');
    }
    var n = X.summary(nd, c);
    return out.join(', ') + ' · ' + n.tools + ' tools in ' + X.AREAS.length + ' areas (' + n.counts.embed + ' open inside EM Watch, ' + (n.counts.link + n.counts.info) + ' are new-tab or info cards)';
  };
  WX.remove = async function () {
    var s = await WX.read(), t = stamp(), out = [];
    if (X.manifest(s.draft)) { var nd = X.strip(s.draft); check(s.draft, nd, 'the draft'); await backup(s.it, 'draft-hub-' + t + '.json', s.draft); await saveDraft(s.it, nd); out.push('draft'); }
    if (X.manifest(s.pub)) { var np = X.strip(s.pub); check(s.pub, np, 'the published app'); await backup(s.it, 'published-hub-' + t + '.json', s.pub); await savePublished(s.it, np, s.pub); out.push('published app'); }
    return out.length ? 'hub removed from the ' + out.join(' and the ') : 'no hub to remove';
  };
  // for Setup → Hub pages: rebuild the published hub when the catalog changed since it was built
  WX.refresh = async function () {
    var c = cat(), s = await WX.read(), p = X.summary(s.pub, c);
    if (!p.built) return 'EM Watch has no hub yet (Setup → EM Watch hub)';
    if (p.current && X.summary(s.draft, c).current) return 'already matches the catalog (' + p.tools + ' tools)';
    return WX.build('live');
  };
  WX.check = async function () { var s = await WX.read(); WX.state = { t: Date.now(), text: line(s), pub: X.summary(s.pub, cat()), draft: X.summary(s.draft, cat()) }; return WX.state.text; };

  WX.run = async function (what) {
    if (WX.busy) return; WX.busy = true; WX.lines = [];
    var paint = function () { var b = document.getElementById('wxLog'); if (b) b.textContent = WX.lines.join('\n'); };
    var step = async function (name, fn) { WX.lines.push('… ' + name); paint(); var at = WX.lines.length - 1; try { var r = await fn(); WX.lines[at] = '✓ ' + name + (r ? ': ' + r : ''); return true; } catch (e) { console.warn(name, e); WX.lines[at] = '✗ ' + name + ': ' + (OPS.errText ? OPS.errText(e) : e.message); return false; } finally { paint(); } };
    try {
      var ok = true;
      if (what === 'draft') ok = await step('Build the hub in the EM Watch draft', function () { return WX.build('draft'); });
      if (what === 'live') ok = await step('Build the hub and publish EM Watch', function () { return WX.build('live'); });
      if (what === 'remove') ok = await step('Remove the hub from EM Watch', WX.remove);
      await step('EM Watch now', WX.check);
      if (ok && what === 'draft') WX.lines.push('Look at it: ' + APP + '/?draft=true  (nothing is live until you publish)');
      if (!ok) WX.lines.push('Stopped. Nothing half-done is left behind; fix the line marked ✗ and run it again.');
    } finally { WX.busy = false; paint(); if (OPS.repaint) OPS.repaint(); }
    return WX.lines.slice();
  };
  WX.panel = function (canPub) {
    var st = WX.state, live = st && st.pub && st.pub.built, off = canPub && !WX.busy ? '' : ' disabled';
    return '<div class="card" style="margin-top:14px"><h3>' + I('link') + 'EM Watch hub' + (live ? '<span class="x">' + OPS.chip(st.pub.current ? 'Active' : 'Needs rebuild') + '</span>' : '') + '</h3>' +
      '<p class="dim" style="margin-top:0">Makes <b>EM Watch</b> the way in to all of BEACON: a BEACON bar under the header on every page, an <b>All of BEACON</b> page and a page per area where each tool opens inside EM Watch. Built from <code>ops/catalog.js</code>; the Field Guide is not touched. The config it replaces is backed up first. Safe to rerun.</p>' +
      '<div class="row"><button class="btn" data-act="wxDraft"' + off + '>' + I('build') + 'Build in the draft (preview)</button><button class="btn pri" data-act="wxLive"' + off + '>' + I('check') + (live ? 'Rebuild and publish' : 'Publish to EM Watch') + '</button>' +
      '<a class="btn ghost" target="_blank" rel="noopener" href="' + APP + '/?draft=true">' + I('link') + 'Open the draft</a><a class="btn ghost" target="_blank" rel="noopener" href="' + APP + '">' + I('link') + 'Open EM Watch</a>' +
      '<button class="btn ghost" data-act="wxCheck"' + (WX.busy ? ' disabled' : '') + '>Check</button>' + (st && (st.pub.built || st.draft.built) ? '<button class="btn ghost" data-act="wxRemove"' + off + '>Remove the hub</button>' : '') + '</div>' +
      '<div id="wxLog" class="mono" style="font-size:12.5px;white-space:pre-wrap;margin-top:10px">' + E(WX.lines.length ? WX.lines.join('\n') : st ? st.text : '') + '</div></div>';
  };
  var go = function (what) { return function () { WX.run(what).catch(function (e) { U.toast(E(e.message), 'err'); }); }; };
  OPS.act.wxDraft = go('draft'); OPS.act.wxLive = go('live'); OPS.act.wxCheck = go('check');
  OPS.act.wxRemove = function () { U.modal('Remove the hub from EM Watch?', '<p style="margin-top:0">Takes the BEACON bar, the All of BEACON page and the area pages out of EM Watch (draft and published) and puts the old menu back. The Field Guide is not affected. A backup is saved first.</p>', [{ label: 'Cancel', cls: 'ghost' }, { label: 'Remove the hub', cls: 'pri', fn: go('remove') }]); };
})(window.CP);

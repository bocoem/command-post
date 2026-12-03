/* EM OPS — EM Operations as the BEACON hub (Setup → EM Operations hub). Dec 3, 2026.
   Puts the BEACON bar, the All of BEACON page and one page per area into EM Operations (Experience Builder
   0ed836c463984dcc86ab3e1a6d36831a), built from ops/catalog.js by ops/watch-app.js. Every tool that can be framed
   opens inside EM Operations; the rest get a new-tab card.

   WHICH COPY IS WHICH (checked live Dec 3, 2026): the LIVE app is the item's data (/data); the Experience Builder's
   DRAFT is the item resource config/config.json (what …/experience/<id>/?draft=true shows). Earlier notes had the two
   the other way round. The two differ in other places, so the hub is added to each one separately and nothing else moves
   between them. "Build" writes both, the live app first.
   - Build / rebuild: live app + builder draft. A rebuild replaces the hub's own pieces and keeps their ids.
   - Remove: takes the hub out of both and puts back the few recorded changes (header height, menu entries).
   Before any write the config being replaced is saved to the item's claudeBackup/ resources, and a build that would
   leave a dangling reference is refused.
   Setup → Hub pages calls WX.refresh() so a catalog change reaches EM Operations in the same step (master doc rule 13). */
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

  // live = what people get; draft = what the Experience Builder opens
  WX.read = async function () {
    var it = await A.req(P('/content/items/' + X.ITEM), {});
    if (!it || it.type !== 'Web Experience') throw new Error('EM Operations item not found');
    var live = await A.req(P('/content/items/' + X.ITEM + '/data'), { _: Date.now() });
    var draft = await A.req(P('/content/items/' + X.ITEM + '/resources/config/config.json'), { _: Date.now() });
    if (!live || !live.pages || !draft || !draft.pages) throw new Error('could not read the EM Operations config');
    return { it: it, live: live, draft: draft };
  };
  async function backup(it, name, cfg) { var r = await form('/content/users/' + it.owner + '/items/' + it.id + '/addResources', { file: json(cfg, name), resourcesPrefix: 'claudeBackup' }); if (!r.success) throw new Error('could not save the backup ' + name); return name; }
  async function saveLive(it, cfg) {
    var r = await form('/content/users/' + it.owner + '/items/' + it.id + '/update', { text: JSON.stringify(cfg) }); if (!r.success) throw new Error('ArcGIS did not save the live app');
    var back = await A.req(P('/content/items/' + it.id + '/data'), { _: Date.now() }); if (JSON.stringify(back) !== JSON.stringify(cfg)) throw new Error('the saved live app does not match what was sent');
  }
  // builder draft: remove + add (an in-place update once left old bytes behind). If the add fails, the old one goes back.
  async function saveDraft(it, cfg, old) {
    var base = '/content/users/' + it.owner + '/items/' + it.id, put = function (c) { return form(base + '/addResources', { file: json(c, 'config.json'), resourcesPrefix: 'config' }); };
    await A.req(P(base + '/removeResources'), { resource: 'config/config.json' }, true);
    var r = await put(cfg).catch(function () { return {}; }); if (!r.success) r = await put(cfg).catch(function () { return {}; });
    if (!r.success) { var u = await put(old).catch(function () { return {}; }); throw new Error(u.success ? 'ArcGIS refused the new builder draft; the old one was put back' : 'ArcGIS refused the new builder draft AND the old one: restore config/config.json from claudeBackup/ now'); }
    var back = await A.req(P('/content/items/' + it.id + '/resources/config/config.json'), { _: Date.now() }); if (JSON.stringify(back) !== JSON.stringify(cfg)) throw new Error('the saved builder draft does not match what was sent');
  }
  function check(before, after, what) { var b = X.lint(before), bad = X.lint(after).filter(function (e) { return b.indexOf(e) < 0; }); if (bad.length) throw new Error(what + ' would have ' + bad.length + ' broken reference(s): ' + bad.slice(0, 3).join('; ') + '. Nothing saved.'); }
  // the same hub already there? (ignores only the build time)
  function sameHub(a, b) { var n = function (c) { c = JSON.parse(JSON.stringify(c)); if (c.attributes && c.attributes[X.KEY]) c.attributes[X.KEY].at = null; return JSON.stringify(c); }; return !!X.manifest(a) && n(a) === n(b); }
  function line(s) {
    var c = cat(), l = X.summary(s.live, c), d = X.summary(s.draft, c), f = function (x) { return !x.built ? 'no hub' : x.tools + ' tools' + (x.current ? '' : ' (out of date)'); };
    var df = X.diff(s.live, s.draft), parts = Object.keys(df.parts).map(function (k) { return df.parts[k] + ' ' + k; }).join(', ');
    return 'live app: ' + f(l) + ' · builder draft: ' + f(d) + (df.n ? '\n  ! Apart from the hub, the builder draft differs from the live app (' + parts + ')' + (df.unstyled ? '; ' + df.unstyled + ' guide pages have lost their styling in the draft' : '') + '. Publishing from the Experience Builder would put the draft over the live app.' : '\n  The builder draft matches the live app.');
  }

  WX.build = async function () {
    var c = cat(), s = await WX.read(), ids = X.ids([s.live, s.draft], c), at = new Date().toISOString(), t = stamp(), out = [];
    var nl = X.apply(s.live, c, ids, { at: at }); check(s.live, nl, 'the live app');
    var nd = X.apply(s.draft, c, ids, { at: at }); check(s.draft, nd, 'the builder draft');
    if (!sameHub(s.live, nl)) { await backup(s.it, 'live-' + (X.manifest(s.live) ? 'hub' : 'before-hub') + '-' + t + '.json', s.live); await saveLive(s.it, nl); out.push('live app saved'); } else out.push('live app already current');
    if (!sameHub(s.draft, nd)) { await backup(s.it, 'draft-' + (X.manifest(s.draft) ? 'hub' : 'before-hub') + '-' + t + '.json', s.draft); await saveDraft(s.it, nd, s.draft); out.push('builder draft saved'); } else out.push('builder draft already current');
    var n = X.summary(nl, c);
    return out.join(', ') + ' · ' + n.tools + ' tools in ' + X.AREAS.length + ' areas (' + n.counts.embed + ' open inside EM Operations, ' + (n.counts.link + n.counts.info) + ' are new-tab or info cards)';
  };
  WX.remove = async function () {
    var s = await WX.read(), t = stamp(), out = [];
    if (X.manifest(s.live)) { var nl = X.strip(s.live); check(s.live, nl, 'the live app'); await backup(s.it, 'live-hub-' + t + '.json', s.live); await saveLive(s.it, nl); out.push('live app'); }
    if (X.manifest(s.draft)) { var nd = X.strip(s.draft); check(s.draft, nd, 'the builder draft'); await backup(s.it, 'draft-hub-' + t + '.json', s.draft); await saveDraft(s.it, nd, s.draft); out.push('builder draft'); }
    return out.length ? 'hub removed from the ' + out.join(' and the ') : 'no hub to remove';
  };
  // for Setup → Hub pages: rebuild when the catalog changed since the hub was built
  WX.refresh = async function () {
    var c = cat(), s = await WX.read(), l = X.summary(s.live, c);
    if (!l.built) return 'EM Operations has no hub yet (Setup → EM Operations hub)';
    if (l.current && X.summary(s.draft, c).current) return 'already matches the catalog (' + l.tools + ' tools)';
    return WX.build();
  };
  WX.check = async function () { var s = await WX.read(), c = cat(); WX.state = { t: Date.now(), text: line(s), live: X.summary(s.live, c), draft: X.summary(s.draft, c), diff: X.diff(s.live, s.draft) }; return WX.state.text; };

  WX.run = async function (what) {
    if (WX.busy) return; WX.busy = true; WX.lines = [];
    var paint = function () { var b = document.getElementById('wxLog'); if (b) b.textContent = WX.lines.join('\n'); };
    var step = async function (name, fn) { WX.lines.push('… ' + name); paint(); var at = WX.lines.length - 1; try { var r = await fn(); WX.lines[at] = '✓ ' + name + (r ? ': ' + r : ''); return true; } catch (e) { console.warn(name, e); WX.lines[at] = '✗ ' + name + ': ' + (OPS.errText ? OPS.errText(e) : e.message); return false; } finally { paint(); } };
    try {
      var ok = true;
      if (what === 'build') ok = await step('Build the hub in EM Operations (live app and builder draft)', WX.build);
      if (what === 'remove') ok = await step('Remove the hub from EM Operations', WX.remove);
      await step('EM Operations now', WX.check);
      if (!ok) WX.lines.push('Stopped at the line marked ✗. Run Check to see what was saved; it is safe to run again.');
    } finally { WX.busy = false; paint(); if (OPS.repaint) OPS.repaint(); }
    return WX.lines.slice();
  };
  WX.panel = function (canPub) {
    var st = WX.state, live = st && st.live && st.live.built, off = canPub && !WX.busy ? '' : ' disabled';
    return '<div class="card" style="margin-top:14px"><h3>' + I('link') + 'EM Operations hub' + (live ? '<span class="x">' + OPS.chip(st.live.current ? 'Active' : 'Needs rebuild') + '</span>' : '') + '</h3>' +
      '<p class="dim" style="margin-top:0">Makes <b>EM Operations</b> the way in to all of BEACON: a BEACON bar under the header on every page, an <b>All of BEACON</b> page and a page per area where each tool opens inside EM Operations. Built from <code>ops/catalog.js</code>; the Field Guide is not touched. Writes the live app and the Experience Builder draft; what it replaces is backed up first. Safe to rerun. <b>Update hub pages</b> refreshes it too.</p>' +
      '<div class="row"><button class="btn pri" data-act="wxBuild"' + off + '>' + I('build') + (live ? 'Rebuild the hub' : 'Build the hub') + '</button>' +
      '<a class="btn ghost" target="_blank" rel="noopener" href="' + APP + '">' + I('link') + 'Open EM Operations</a>' +
      '<button class="btn ghost" data-act="wxCheck"' + (WX.busy ? ' disabled' : '') + '>Check</button>' + (st && (st.live.built || st.draft.built) ? '<button class="btn ghost" data-act="wxRemove"' + off + '>Remove the hub</button>' : '') + '</div>' +
      '<div id="wxLog" class="mono" style="font-size:12.5px;white-space:pre-wrap;margin-top:10px">' + E(WX.lines.length ? WX.lines.join('\n') : st ? st.text : '') + '</div></div>';
  };
  var go = function (what) { return function () { WX.run(what).catch(function (e) { U.toast(E(e.message), 'err'); }); }; };
  OPS.act.wxBuild = go('build'); OPS.act.wxCheck = go('check');
  OPS.act.wxRemove = function () { U.modal('Remove the hub from EM Operations?', '<p style="margin-top:0">Takes the BEACON bar, the All of BEACON page and the area pages out of EM Operations (live app and builder draft) and puts the old menu back. The Field Guide is not affected. A backup is saved first.</p>', [{ label: 'Cancel', cls: 'ghost' }, { label: 'Remove the hub', cls: 'pri', fn: go('remove') }]); };
})(window.CP);

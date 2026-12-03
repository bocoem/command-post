/* EM OPS — keep the two hub pages current (Setup → Hub pages)
   Responder Operations Directory (Hub page): rebuilt from ops/catalog.js (the one list of BEACON tools): every role
   section, the "All tools" catalog, the role tile counts and the access table; then each tool's sharing is checked. Public site (bocoem.org): adds the public information hotline number to the
   911 strip (only while the hotline is active) and a "Questions people are asking" tile linking to the public answers page.
   Everything this adds sits between markers, so running it again replaces it instead of duplicating it.
   Also refreshes the EM Operations hub (ops/watch.js), which is built from the same catalog, when the catalog changed.
   Also makes the public answers view: PIO-approved hotline answers only (no incident or staff details), read-only, public. */
(function (CP) {
  'use strict';
  var OPS = CP.ops, A = CP.arc, U = CP.ui, E = CP.esc, I = U.icon;
  var HB = OPS.hubs = {};
  var DIR_ID = 'a15306f28560414bbbb4f48c93b9f4f6', SITE_ID = '4a92157ef20543ffb1904ffa7591c227';
  var PUB_VIEW = 'BOCO_Hotline_Public_Answers';
  var BASE = 'https://beacon-web.dmurray-5fa.workers.dev/';
  function P(path) { return A.portal + '/sharing/rest' + path; }
  function brand() { return CP.BRAND || 'Command Post'; }
  function S(tag) { return '<span id="cpS-' + tag + '"></span>'; } function En(tag) { return '<span id="cpE-' + tag + '"></span>'; }
  function put(html, tag, block, insertAt) { // replace between markers, or insert at a position
    var s = html.indexOf(S(tag)), e = html.indexOf(En(tag));
    var wrapped = S(tag) + block + En(tag);
    if (s >= 0 && e > s) return html.slice(0, s) + wrapped + html.slice(e + En(tag).length);
    if (insertAt == null || insertAt < 0) throw new Error('could not find where to add ' + tag);
    return html.slice(0, insertAt) + wrapped + html.slice(insertAt);
  }
  function strip(html, tag) { var s = html.indexOf(S(tag)), e = html.indexOf(En(tag)); return s >= 0 && e > s ? html.slice(0, s) + html.slice(e + En(tag).length) : html; }

  // ---------- responder directory ----------
  // The whole tool list lives in ops/catalog.js (one entry per tool). This rebuilds the role sections, the All tools
  // catalog, the tile counts and the access table from it, backs the page up first, and checks every item's real sharing.
  function C() { var c = OPS.catalog || window.BEACON_CATALOG; if (!c) throw new Error('ops/catalog.js did not load'); return c; }
  HB.audit = async function () {
    var cat = C(), ids = {}, info = {};
    cat.TOOLS.forEach(function (t) { (t.items || []).forEach(function (id) { ids[id] = 1; }); });
    var me = await A.req(P('/community/users/' + A.user.username), {}), gname = {}; (me.groups || []).forEach(function (g) { gname[g.id] = g.title; });
    for (var id of Object.keys(ids)) {
      var it = await A.req(P('/content/items/' + id), {}).catch(function () { return null; }); if (!it || !it.id) continue;
      var sh = await A.req(P('/content/users/' + it.owner + '/items/' + id), {}).catch(function () { return {}; });
      info[id] = { title: it.title, access: it.access, groups: ((sh.sharing && sh.sharing.groups) || []).map(function (g) { return gname[g] || g; }) };
    }
    var owned = [], start = 1;
    while (start > 0) { var r = await A.req(P('/search'), { q: 'owner:' + A.user.username + ' AND title:BEACON', num: 100, start: start }); owned = owned.concat(r.results || []); start = r.nextStart; }
    return cat.audit(info, owned.map(function (o) { return { id: o.id, title: o.title, type: o.type, access: o.access }; }));
  };
  HB.directory = async function () {
    var cat = C(), errs = cat.lint(); if (errs.length) throw new Error('ops/catalog.js: ' + errs.join('; '));
    var it = await A.req(P('/content/items/' + DIR_ID), {}), d = await A.req(P('/content/items/' + DIR_ID + '/data'), {});
    var c = d.values.layout.sections[0].rows[0].cards[0].component.settings, before = JSON.stringify(d);
    var md = cat.render(c.markdown); if (!cat.balanced(md)) throw new Error('rebuilt page is not balanced; nothing saved');
    if (md === c.markdown) return 'already up to date (' + cat.TOOLS.length + ' tools)';
    var fd = new FormData(); fd.append('f', 'json'); fd.append('token', await A.token()); fd.append('resourcesPrefix', 'claudeBackup'); fd.append('fileName', 'directory-' + new Date().toISOString().slice(0, 10) + '.json'); fd.append('text', before);
    await fetch(P('/content/users/' + it.owner + '/items/' + DIR_ID + '/addResources'), { method: 'POST', body: fd }).catch(function () {});
    c.markdown = md;
    var r2 = await A.req(P('/content/users/' + it.owner + '/items/' + DIR_ID + '/update'), { text: JSON.stringify(d) }, true);
    if (!r2.success) throw new Error('ArcGIS did not save the directory page');
    return cat.TOOLS.length + ' tools in ' + cat.AREAS.length + ' areas and ' + cat.ROLES.length + ' role sections';
  };

  // ---------- public answers view (approved hotline answers only) ----------
  HB.publicView = async function () {
    var src = OPS.svc.main; if (!src || src.view) throw new Error('full EM Operations service needed');
    var r = await A.req(P('/search'), { q: 'title:"' + PUB_VIEW + '" AND orgid:' + A.user.orgId, num: 3 }), it = (r.results || []).find(function (x) { return x.title === PUB_VIEW; });
    if (!it) {
      var c = await A.req(P('/content/users/' + A.user.username + '/createService'), { createParameters: { name: PUB_VIEW, isView: true, capabilities: 'Query', spatialReference: { wkid: 4326 } }, outputType: 'featureService', isView: true, tags: 'Emergency Management,Hotline,Public', snippet: 'PIO-approved answers to the questions the public hotline is getting. Read-only.' }, true).catch(function (e) { if (e.offline) return { _lost: true }; throw e; });
      if (c._lost) { await new Promise(function (res) { setTimeout(res, 8000); }); r = await A.req(P('/search'), { q: 'title:"' + PUB_VIEW + '" AND orgid:' + A.user.orgId, num: 3 }); it = (r.results || []).find(function (x) { return x.title === PUB_VIEW; }); if (!it) throw new Error('ArcGIS did not answer; run it again'); }
      else it = { id: c.itemId, url: c.serviceurl || c.encodedServiceURL, owner: A.user.username };
    }
    var url = it.url.replace(/\/$/, ''), info = await A.req(url, {}), adm = url.replace('/rest/services/', '/rest/admin/services/');
    if (!(info.tables || []).concat(info.layers || []).length) {
      var si = await A.req(src.url + '/' + src.ids.OPS_HotlineInfo, {});
      await A.req(adm + '/addToDefinition', { addToDefinition: { tables: [{ id: 0, name: 'Answers', type: 'Table', displayField: 'question', description: 'Approved hotline answers', adminLayerInfo: { viewLayerDefinition: { sourceServiceName: src.url.match(/services\/([^/]+)\/FeatureServer/)[1], sourceLayerId: src.ids.OPS_HotlineInfo, sourceLayerFields: '*' } } }] } }, true).catch(function (e) { if (!e.offline) throw e; });
      await new Promise(function (res) { setTimeout(res, 3000); }); info = await A.req(url, {});
    }
    var t = (info.tables || []).concat(info.layers || [])[0]; if (!t) throw new Error('view has no table yet; run it again');
    var want = "status = 'Approved' AND (practice IS NULL OR practice <> 'Yes')";
    var hide = ['approved_by', 'times_used', 'pinned', 'incident_key', 'practice', 'Creator', 'Editor'].map(function (n) { return { name: n, visible: false }; });
    await A.req(adm + '/' + t.id + '/updateDefinition', { updateDefinition: { viewDefinitionQuery: want, fields: hide } }, true).catch(function (e) { if (!e.offline) throw e; });
    await A.req(P('/content/users/' + (it.owner || A.user.username) + '/items/' + it.id + '/share'), { everyone: true, org: true, groups: '' }, true);
    await new Promise(function (res) { setTimeout(res, 1500); });
    var li = await A.req(url + '/' + t.id, { _: Date.now() }); var leak = (li.fields || []).filter(function (f) { return /approved_by|incident_key|Creator|Editor/.test(f.name); }).map(function (f) { return f.name; });
    if ((li.viewDefinitionQuery || '') !== want || leak.length) throw new Error('public view not fully limited yet (' + ((li.viewDefinitionQuery || '') !== want ? 'filter' : '') + (leak.length ? ' fields ' + leak.join(',') : '') + '); run it again');
    return 'public, approved answers only';
  };

  // ---------- public site ----------
  HB.site = async function (o) {
    var it = await A.req(P('/content/items/' + SITE_ID), {}), d = await A.req(P('/content/items/' + SITE_ID + '/data'), {}), S0 = d.values.layout.sections;
    var strip911 = S0[1].rows[0].cards[0].component.settings;
    var tel = (o.phone || '').replace(/\D/g, '');
    strip911.markdown = o.active && tel ? put(strip911.markdown, 'hotline', ' <span>Public information hotline: <a href="tel:' + tel + '">' + E(o.phone) + '</a></span>', strip911.markdown.indexOf(S('hotline')) >= 0 ? null : strip911.markdown.lastIndexOf('</div>')) : strip(strip911.markdown, 'hotline');
    // "Stay informed" section: a tile row of our own
    var sec = S0.find(function (s) { return s.rows.some(function (r) { return r.cards.some(function (c) { return /Where official information comes from/.test(c.component.settings.markdown || ''); }); }); });
    if (!sec) throw new Error('could not find the Stay informed section');
    var html = '<div class="bc-grid bc-c2">' +
      '<div class="bc-tile bc-gold"><h3>Questions people are asking</h3><p>Answers from Botetourt County Emergency Management to the questions coming in to the public information hotline, updated as things change. In English and Spanish.</p><a class="bc-more" href="' + BASE + 'faq.html" target="_blank" rel="noopener">See current answers &rarr;</a></div>' +
      '<div class="bc-tile bc-blue"><h3>Public information hotline</h3><p>' + (o.active && tel ? 'Open now for questions about the current emergency: <a href="tel:' + tel + '"><strong>' + E(o.phone) + '</strong></a>. For emergencies call 9-1-1.' : 'During a major emergency the county opens a public information hotline. When it is open, the number appears at the top of this page and in county alerts. For emergencies call 9-1-1.') + '</p><a class="bc-more" href="' + BASE + 'faq.html" target="_blank" rel="noopener">Current answers &rarr;</a></div></div>';
    var mine = sec.rows.find(function (r) { return r.cards.some(function (c) { return (c.component.settings.markdown || '').indexOf(S('stay')) >= 0; }); });
    var mdc = { component: { name: 'markdown-card', settings: { markdown: S('stay') + html + En('stay'), schemaVersion: 2.1 } }, width: 12 };
    if (mine) mine.cards = [mdc]; else sec.rows.push({ cards: [mdc] });
    var r2 = await A.req(P('/content/users/' + it.owner + '/items/' + SITE_ID + '/update'), { text: JSON.stringify(d) }, true);
    if (!r2.success) throw new Error('ArcGIS did not save the site');
    CP.store.setPref('hubHotline', { phone: o.phone || '', active: !!o.active });
    return 'answers tile added' + (o.active && tel ? ', hotline ' + o.phone + ' shown at the top' : ', hotline number hidden (not active)');
  };

  HB.run = async function (o) {
    var out = [], box = function () { return document.getElementById('buildLog'); };
    var log = function () { OPS._buildLog = out.join('\n'); var b = box(); if (b) b.textContent = OPS._buildLog; };
    var step = async function (name, fn) { out.push('… ' + name); log(); var at = out.length - 1; try { var r = await fn(); out[at] = '✓ ' + name + (r ? ': ' + r : ''); } catch (e) { console.warn(name, e); out[at] = '✗ ' + name + ': ' + OPS.errText(e); } log(); };
    await step('Public answers view', HB.publicView);
    await step('Responder Operations Directory', HB.directory);
    await step('Directory check against ArcGIS sharing', async function () { var f = await HB.audit(); out.push.apply(out, f.length ? f.map(function (x) { return '    ' + x; }) : ['    every tool\'s sharing matches the page']); return f.filter(function (x) { return x[0] === '✗'; }).length + ' problem(s)'; });
    if (OPS.watch) await step('EM Operations hub (same tool list, inside EM Operations)', OPS.watch.refresh);
    await step('Public site (bocoem.org)', function () { return HB.site(o); });
    out.push('\nDone.'); log(); U.toast('Hub pages updated', 'ok');
  };
  OPS.act.hubs = function () {
    var p = CP.store.prefs().hubHotline || {};
    U.modal('Update hub pages', '<p style="margin-top:0">Rebuilds the <b>Responder Operations Directory</b> (bocoem.org/responder: every role section, the All tools catalog and the access table) from <code>ops/catalog.js</code>, checks each tool\'s ArcGIS sharing against it, and adds a <b>Questions people are asking</b> tile to the public site, backed by the PIO-approved hotline answers. Run it again whenever this changes.</p>' +
      '<div class="grid g2"><label class="f"><span>Public hotline number</span><input class="in" name="phone" value="' + E(p.phone || '') + '" placeholder="540-555-0100"></label><label class="chk" style="align-self:end"><input type="checkbox" name="active"' + (p.active ? ' checked' : '') + '> Hotline is open now (show the number on the public site)</label></div>',
      [{ label: 'Cancel', cls: 'ghost' }, { label: I('check') + 'Update hub pages', cls: 'pri', fn: function (bg) { HB.run({ phone: U.val(bg, 'phone'), active: !!U.val(bg, 'active') }); } }]);
  };
})(window.CP);

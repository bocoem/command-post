/* EM OPERATIONS — the BEACON hub (pure builders, no network). Dec 3, 2026.
   EM Operations (Experience Builder 0ed836c463984dcc86ab3e1a6d36831a) lands on the Field Guide. This adds, to its config:
   - a BEACON bar under the header on every page and every screen size (Guide · Situation · Incident · EOC · … · All of BEACON)
   - an "All of BEACON" page: one card per area (colour stripe, tool count, what it holds, an Open button)
   - one page per area: the area's name and tools down the left in a sidebar that can be hidden, grouped (Apps, Dashboards, Maps, Forms, Pages,
     Opens in a new tab, Phone and iPad apps; chips across the top on a tablet or phone) and the
     chosen tool opened INSIDE EM Operations (an Embed widget per tool). Tools that refuse to be framed, native apps and
     outside logins get a card with an "opens in a new tab" button instead.
   The tool list is ops/catalog.js (master doc rule 13): add a tool there and it shows up here on the next rebuild.

   Nothing of the Field Guide's content is touched. What IS changed in the existing config is recorded so it can be put
   back exactly: header heights (+BAR), header items sized in % (pinned to their old pixel size), the menu visibility of
   the five old pages the hub replaces (Map, Damage Assessment, DA Tasking, Command Post link, Incident Monitor link),
   and the page list (new pages added after the guide folders).

   X.apply(cfg, catalog, ids) -> new config (input untouched). Safe to rerun: it removes its own earlier output first.
   X.strip(cfg)               -> config with the hub removed and every recorded change put back.
   X.ids([cfg, …], catalog)   -> stable ids for everything generated (kept in cfg.attributes.beaconHub.ids), so the
                                 live app (item data) and the builder draft (config/config.json) get the same ids.
   X.diff(live, draft)        -> how the two differ outside the hub (the builder strips styling from the guide pages).
   X.lint(cfg)                -> dangling references anywhere in a config (used before/after, so a bad build is never saved).
   Tests: node ops/test-watch.mjs */
(function (root) {
  'use strict';
  var V = '1.22.0', PORTAL = 'https://botetourt.maps.arcgis.com', WEB = 'https://beacon-web.dmurray-5fa.workers.dev/';
  var X = { V: V, ITEM: '0ed836c463984dcc86ab3e1a6d36831a', KEY: 'beaconHub', BAR: 38, BUILD: 18 };
  X.MARK = 'https://beacon-web.dmurray-5fa.workers.dev/brand/ui/you_are_here.png';
  var K = { navy: '#0e2033', deep: '#0a1724', panel: '#15304a', panel2: '#1c3a5c', card: '#11263d', line: '#24476b', gold: '#fdb833', red: '#d02129', indigo: '#5b5fd6', ink: '#d6dee7', dim: '#a9b8c8' };
  var SIZES = ['LARGE', 'MEDIUM', 'SMALL'];

  // ---------- what goes where ----------
  // g = catalog mission areas shown in this hub area, in this order. bar = the label on the BEACON bar.
  // open = the tool the page opens on (catalog key); without it, the first tool that opens inside EM Operations.
  X.AREAS = [
    { k: 'sit', s: 'Overwatch, the maps, CAD, utilities and flood watch.', fam: 'red', bar: 'SITUATION', page: 'Situation', d: 'Overwatch, the maps, CAD, utilities, flood watch and lifeline status.', g: ['sa', 'cad'] },
    { k: 'inc', s: 'Command Post, Command Board, check-in, PAR and MCI.', fam: 'red', bar: 'INCIDENT', page: 'Incident', d: 'Command Post, Command Board, EM Ops, check-in, PAR and MCI.', g: ['cmd'] },
    { k: 'eoc', s: 'SitReps, lifelines, plans, training and costs.', fam: 'gold', bar: 'EOC', page: 'EOC', d: 'SitReps, checklists, lifeline reports, plans, training, costs and contacts.', g: ['eoc'], pages: [['SitReps', 'SitReps'], ['Checklists', 'Checklists'], ['Update my lifeline', 'Update my lifeline']] },
    { k: 'storm', s: 'Stormwatch, storm reports, house checks, follow-ups.', fam: 'red', bar: 'STORM', page: 'Storm', d: 'Stormwatch, responder and dispatch storm reports, house checks and follow-ups.', g: ['storm'] },
    { k: 'da', s: 'Field collection, tasking, IA and PA, VDEM report.', fam: 'indigo', bar: 'DAMAGE', page: 'Damage', d: 'Damage assessment: field collection, zone tasking, IA and PA, the VDEM report.', g: ['da'], open: 'dacmd' },
    { k: 'care', s: 'Shelters, reunification, Safe & Well and AFN.', fam: 'indigo', bar: 'MASS CARE', page: 'Mass care', d: 'Shelters, reunification, Safe & Well and access and functional needs.', g: ['care'] },
    { k: 'log', s: 'Resources and requests, PODs and volunteers.', fam: 'gold', bar: 'LOGISTICS', page: 'Logistics', d: 'Resources and requests, PODs and volunteers.', g: ['log'] },
    { k: 'pio', s: 'Public messages, the hotline and BOCO ALERT.', fam: 'gold', bar: 'PUBLIC INFO', page: 'Public info', d: 'Public messages, the hotline, the public site and BOCO ALERT.', g: ['pio'], open: 'pem' },
    { k: 'pp', s: 'Fire preplans and hydrants: build, review, maps.', fam: 'red', bar: 'PREPLANS', page: 'Preplans', d: 'Fire preplans and hydrants: build, review, maps and forms.', g: ['pp'] },
    { k: 'more', s: 'Swiftwater, SAR, UAS and the BEACON apps.', fam: 'gold', bar: null, page: 'Special ops and apps', d: 'Swiftwater, SAR and UAS links, the BEACON phone and iPad apps and the Responder Directory.', g: ['spec', 'apps'] }
  ];
  X.HOME = { page: 'All of BEACON', bar: 'ALL OF BEACON' };
  X.ALL = { page: 'Everything' };
  // which areas sit on the bar at each screen size ('guide' = the Field Guide home page, 'home' = All of BEACON)
  X.BARS = { LARGE: ['guide', 'sit', 'inc', 'eoc', 'storm', 'da', 'care', 'log', 'pio', 'pp', 'home'], MEDIUM: ['guide', 'sit', 'inc', 'eoc', 'storm', 'home'], SMALL: ['guide', 'sit', 'home'] };
  // old EM Operations pages the hub replaces in the menu (kept, only taken off the menu). id: label it must still have.
  X.REPLACED = { page_8: 'Map', page_17: 'Damage Assessment', page_18: 'DA Tasking', page_19: 'Command Post', page_20: 'Incident Monitor' };
  // per-tool exceptions (catalog key): skip = not shown, link = always a new-tab card
  var OVERRIDE = { emw: 'skip', users: 'link', fg: 'link' };
  var WHY = {
    users: 'Opens in its own tab so it uses the BEACON sign-in already on this device.',
    fg: 'The public copy of this guide, for sharing with departments and partners. You are in the master copy now.'
  };
  // extra views that are not catalog buttons: after tool key -> [[label, url]]
  var EXTRA = { cp: [['Incident Monitor', WEB + '?view=monitor']] };
  var DIRECTORY = ['Responder Directory', 'https://bocoem-botetourt.hub.arcgis.com/pages/responder-directory-x7k2', 'Every BEACON tool for every agency, by role, with who can open each one (bocoem.org/responder).'];

  // Can this address be shown inside EM Operations? Checked live Dec 3, 2026 from inside the app: ArcGIS apps, Survey123,
  // Hub pages, beacon-web, CalTopo and Google Calendar load in a frame; Everbridge, MapNova and the field apps do not.
  X.kind = function (url) {
    url = String(url || '');
    if (/\/sharing\/rest\/content\/items\/[0-9a-f]{32}\/resources\//.test(url) || /\.(pdf|png|jpe?g)(\?|#|$)/i.test(url)) return 'file';
    if (/^https:\/\/botetourt\.maps\.arcgis\.com\/apps\/(dashboards|mapviewer|instant)\//.test(url)) return 'embed';
    if (/^https:\/\/experience\.arcgis\.com\/experience\/[0-9a-f]{32}/.test(url)) return 'embed';
    if (/^https:\/\/survey123\.arcgis\.com\/share\/[0-9a-f]{32}/.test(url)) return 'embed';
    if (url.indexOf(WEB) === 0) return 'embed';
    if (/^https:\/\/[a-z0-9-]+\.hub\.arcgis\.com(\/|$)/.test(url)) return 'embed';
    if (/^https:\/\/caltopo\.com\/m\//.test(url)) return 'embed';
    if (/^https:\/\/www\.google\.com\/calendar\/embed/.test(url)) return 'embed';
    return 'link';
  };
  // the address actually framed: Survey123 forms fill the frame and sign in against the county portal
  X.embedUrl = function (url) {
    if (/^https:\/\/survey123\.arcgis\.com\/share\/[0-9a-f]{32}$/.test(url)) return url + '?portalUrl=' + PORTAL + '&embed=fullscreen';
    return url;
  };
  function why(t, links) {
    if (WHY[t.k]) return WHY[t.k];
    if (t.acc === 'pilot') return 'An iPhone and iPad app on TestFlight; it does not run in a browser. Ask Emergency Management for an invite.';
    if (links.some(function (l) { return /fieldmaps\.arcgis\.app|quickcapture\.arcgis\.app/.test(l.url); })) return 'Opens the ArcGIS field app on this phone or tablet.';
    if (t.acc === 'own') return 'An outside service with its own login. Its site does not allow being shown inside another app, so it opens in a new tab; EM Operations stays open here.';
    return 'This one does not allow being shown inside another app, so it opens in a new tab; EM Operations stays open here.';
  }

  // How an area's tool list is grouped (sidebar headings), in this order
  X.GROUPS = [['app', 'Apps'], ['dash', 'Dashboards'], ['map', 'Maps'], ['form', 'Forms'], ['page', 'Pages and calendars'], ['more', 'More views'], ['link', 'Opens in a new tab'], ['info', 'Phone and iPad apps']];
  X.group = function (v) {
    if (v.kind === 'link') return 'link';
    if (v.kind === 'info') return 'info';
    var u = v.url || '';
    if (/\/apps\/dashboards\//.test(u)) return 'dash';
    if (/\/apps\/(mapviewer|instant)\/|caltopo\.com/.test(u)) return 'map';
    if (/survey123\.arcgis\.com/.test(u)) return 'form';
    if (/hub\.arcgis\.com|google\.com\/calendar/.test(u)) return 'page';
    return 'app';
  };
  // a second address of one tool ("Staff map", "30 days") needs its tool's name to make sense on its own
  function subLabel(t, b) { var l = b.label, full = t.n + ' · ' + l; return (l.length <= 12 || (/\b(map|history|list)\b/i.test(l) && l.length <= 16)) && full.length <= 38 ? full : l; }

  // The hub's contents: [{ area, views: [{ key, tool, label, kind: embed|link|info, grp, url?, links?, n, d, why? }] }]
  X.plan = function (cat) {
    return X.AREAS.map(function (a) {
      var views = [];
      a.g.forEach(function (g) {
        cat.TOOLS.filter(function (t) { return t.g === g; }).forEach(function (t) {
          var ov = OVERRIDE[t.k]; if (ov === 'skip') return;
          var bs = (t.b || []).map(function (b, i) { var kd = X.kind(b[1]); return { i: i, label: b[0], url: b[1], kind: kd === 'file' ? 'file' : ov === 'link' ? 'link' : kd }; });
          var emb = bs.filter(function (b) { return b.kind === 'embed'; });
          if (emb.length) emb.forEach(function (b, n) { views.push({ key: t.k + '.' + b.i, tool: t.k, label: n ? subLabel(t, b) : t.n, kind: 'embed', url: X.embedUrl(b.url), n: n ? subLabel(t, b) : t.n, d: t.d }); });
          else {
            var links = bs.filter(function (b) { return b.kind === 'link'; }).slice(0, 3).map(function (b) { return { label: /^open\b/i.test(b.label) ? 'Open ' + t.n : b.label, url: b.url }; });
            views.push({ key: t.k + '.card', tool: t.k, label: t.n, kind: links.length ? 'link' : 'info', links: links, n: t.n, d: t.d, why: why(t, links) });
          }
          (EXTRA[t.k] || []).forEach(function (e, i) { views.push({ key: t.k + '.x' + i, tool: t.k, label: e[0], kind: 'embed', url: e[1], n: e[0], d: t.d }); });
        });
      });
      if (a.k === 'more') views.unshift({ key: 'directory.0', tool: 'directory', label: DIRECTORY[0], kind: 'embed', url: DIRECTORY[1], n: DIRECTORY[0], d: DIRECTORY[2] });
      // Experience Builder addresses a view by its label, so two views with one label would both open the first:
      // second addresses carry their tool's name (subLabel), and anything still repeated gets a number
      var seen = {}; views.forEach(function (v) { var l = v.label, i = 1; while (seen[v.label]) v.label = l + ' (' + (++i) + ')'; seen[v.label] = 1; });
      var first = (a.open && views.filter(function (v) { return v.tool === a.open && v.kind === 'embed'; })[0]) || views.filter(function (v) { return v.kind === 'embed'; })[0] || views[0];
      // a tool's second, third… addresses ("· 30 days", "· Staff map") go to "More views", so each list leads with one entry per tool
      var seenTool = {};
      views.forEach(function (v) { v.grp = X.group(v); if (v.kind === 'embed' && v.grp !== 'link' && v.grp !== 'info') { if (seenTool[v.tool]) v.grp = 'more'; seenTool[v.tool] = 1; } });
      var order = {}; X.GROUPS.forEach(function (g, i) { order[g[0]] = i; });
      views = views.map(function (v, i) { return [v, i]; }).sort(function (x, y) { return (order[x[0].grp] - order[y[0].grp]) || (x[1] - y[1]); }).map(function (x) { return x[0]; });
      return { area: a, views: views, open: first.key };
    });
  };
  // short fingerprint of the plan: tells a stale hub (catalog changed since it was built) from a current one
  X.sig = function (cat) {
    var s = JSON.stringify(X.plan(cat).map(function (p) { return [p.area.k, p.open, p.views.map(function (v) { return [v.key, v.label, v.kind, v.url || '', (v.links || []).map(function (l) { return l.url; })]; })]; })) + '|' + X.BUILD;
    var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h.toString(36);
  };

  // ---------- ids ----------
  var KINDS = { page: 'pages', layout: 'layouts', widget: 'widgets', view: 'views', section: 'sections', dataSource: 'dataSources' };
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function maxNum(cfg, coll, prefix) { var m = 0; Object.keys((cfg && cfg[coll]) || {}).forEach(function (id) { var x = /_(\d+)$/.exec(id); if (x && id.indexOf(prefix + '_') === 0) m = Math.max(m, +x[1]); }); return m; }
  // every key the build will ask for, in a fixed order
  function keys(cat) {
    var out = [], add = function (kind, key) { out.push(kind + ':' + key); };
    SIZES.forEach(function (S) { X.BARS[S].forEach(function (k) { add('widget', 'bar.' + S + '.' + k); }); });
    add('page', 'home'); SIZES.forEach(function (S) { add('layout', 'home.' + S); });
    add('widget', 'home.title'); add('widget', 'home.scroll'); add('layout', 'home.scroll');
    add('widget', 'fg.sb'); add('layout', 'fg.sbA'); add('layout', 'fg.sbB'); add('widget', 'fg.head');
    add('widget', 'hdr.phone');
    add('widget', 'fg.sbM'); add('layout', 'fg.sbMA'); add('layout', 'fg.sbMB'); add('widget', 'fg.headM');
    X.STATUS.forEach(function (t) { add('dataSource', 'ds.' + t.k); add('widget', 'status.' + t.k); });
    add('widget', 'now.label'); X.NOW.forEach(function (n, i) { add('widget', 'now.' + i); }); add('widget', 'now.col'); add('layout', 'now.col');
    SIZES.forEach(function (S) { X.BARS[S].forEach(function (k) { add('widget', 'mark.' + S + '.' + k); }); });
    ['guide'].concat(X.AREAS.map(function (a) { return a.k; }), ['life']).forEach(function (k) { add('widget', 'tile.' + k); add('layout', 'tile.' + k); add('widget', 'tile.' + k + '.s'); add('widget', 'tile.' + k + '.b'); add('widget', 'tile.' + k + '.t'); });
    add('layout', 'mark.empty'); add('widget', 'home.wrap'); add('layout', 'home.wrapL'); add('layout', 'home.wrapM'); add('widget', 'home.panel'); add('layout', 'home.gridL'); add('layout', 'home.gridM');
    add('widget', 'sec.now'); add('widget', 'sec.areas'); add('widget', 'sec.areasS'); X.STATUS.forEach(function (t) { add('widget', 'status.' + t.k + '.c'); add('layout', 'status.' + t.k + '.c'); });
    // the Everything page (Daniel, Dec 4: a tab at the top of the side list that holds every tool) and the tab strips
    X.GROUPS.forEach(function (g) { add('widget', 'all.g.' + g[0]); add('widget', 'all.gnav.' + g[0]); });
    X.AREAS.forEach(function (a) { add('widget', 'all.h.' + a.k); add('widget', 'all.nav.' + a.k); });
    add('section', 'all.lists'); add('widget', 'all.toggle'); ['k', 'a'].forEach(function (x) { add('view', 'all.l' + x); add('layout', 'all.l' + x); add('widget', 'all.col' + x); add('layout', 'all.col' + x); });
    add('page', 'all'); add('section', 'all'); ['L', 'M', 'S', 'side', 'sbA', 'sbB'].forEach(function (x) { add('layout', 'all.' + x); });
    ['side', 'sb', 'head', 'chips', 'foot'].forEach(function (x) { add('widget', 'all.' + x); }); add('widget', 'home.all');
    ['all'].concat(X.AREAS.map(function (a) { return a.k; })).forEach(function (k) { add('widget', k + '.tabs'); add('layout', k + '.tabs'); add('widget', k + '.tabA'); add('widget', k + '.tabB'); });
    X.plan(cat).forEach(function (p) {
      var a = p.area.k;
      p.views.forEach(function (v) {
        add('view', 'all.' + a + '.' + v.key); add('layout', 'all.' + a + '.' + v.key);
        if (v.kind === 'embed') add('widget', 'all.' + a + '.' + v.key);
        else { add('widget', 'all.' + a + '.' + v.key + '.card'); add('layout', 'all.' + a + '.' + v.key + '.card'); add('widget', 'all.' + a + '.' + v.key + '.t'); (v.links || []).forEach(function (l, i) { add('widget', 'all.' + a + '.' + v.key + '.b' + i); }); }
      });
    });
    X.plan(cat).forEach(function (p) {
      var a = p.area.k;
      add('page', a); add('section', a); add('layout', a + '.L'); add('layout', a + '.M'); add('widget', a + '.side'); add('layout', a + '.side'); add('widget', a + '.sb'); add('layout', a + '.sbA'); add('layout', a + '.sbB'); add('layout', a + '.S');
      add('widget', a + '.head'); add('widget', a + '.chips'); add('widget', a + '.foot');
      (p.area.pages || []).forEach(function (pg, i) { add('widget', a + '.pg' + i); });
      if ((p.area.pages || []).length) add('widget', a + '.grp.pages');
      X.GROUPS.forEach(function (g) { if (p.views.some(function (v) { return v.grp === g[0]; })) { add('widget', a + '.grp.' + g[0]); add('widget', a + '.nav.' + g[0]); } });
      p.views.forEach(function (v) {
        add('view', a + '.' + v.key); add('layout', a + '.' + v.key);
        if (v.kind === 'embed') add('widget', a + '.' + v.key);
        else { add('widget', a + '.' + v.key + '.card'); add('layout', a + '.' + v.key + '.card'); add('widget', a + '.' + v.key + '.t'); (v.links || []).forEach(function (l, i) { add('widget', a + '.' + v.key + '.b' + i); }); }
      });
    });
    return out;
  }
  X.ids = function (cfgs, cat) {
    cfgs = (cfgs || []).filter(Boolean);
    var known = {}, used = {};
    cfgs.forEach(function (c) { var m = c.attributes && c.attributes[X.KEY]; if (m && m.ids) Object.keys(m.ids).forEach(function (k) { if (!known[k]) known[k] = m.ids[k]; }); });
    // numbers: above everything in every config, and above every id already handed out
    var next = {}; Object.keys(KINDS).forEach(function (kind) { var m = 0; cfgs.forEach(function (c) { m = Math.max(m, maxNum(c, KINDS[kind], kind)); }); Object.keys(known).forEach(function (k) { if (k.indexOf(kind + ':') === 0) { var x = /_(\d+)$/.exec(known[k]); if (x) m = Math.max(m, +x[1]); } }); next[kind] = Math.max(m, 5000); });
    var out = {};
    keys(cat).forEach(function (k) { var kind = k.split(':')[0]; out[k] = known[k] || (kind + '_' + (++next[kind])); if (used[out[k]]) throw new Error('id used twice: ' + out[k]); used[out[k]] = 1; });
    return out;
  };

  // ---------- small builders (same shapes Experience Builder 1.22 writes) ----------
  function cell(wid, bbox, extra) { return Object.assign({ type: 'WIDGET', widgetId: wid, bbox: bbox, setting: { autoProps: { left: false, right: true, top: false, bottom: true } } }, extra || {}); }
  function scell(sid, bbox) { return { type: 'SECTION', sectionId: sid, bbox: bbox, setting: { autoProps: { left: false, right: true, top: false, bottom: true } } }; }
  function fixed(id, cells) { var c = {}, o = []; cells.forEach(function (x, i) { c[String(i)] = x; o.push(String(i)); }); return { id: id, type: 'FIXED', content: c, order: o }; }
  // a Column widget's spacing and padding live on its layout (layout.setting), not on the widget (checked in EB 1.22's runtime)
  function column(id, items, pad, space) { var c = {}, o = []; items.forEach(function (x, i) { var k = String(i + 1); c[k] = { type: 'WIDGET', widgetId: x[0], bbox: { height: x[1] } }; o.push(k); }); return { id: id, type: 'COLUMN', label: 'Default', content: c, order: o, setting: { space: space == null ? 0 : space, padding: { number: [pad || 0, pad || 0, pad || 0, pad || 0], unit: 'px' }, justifyContent: 'flex-start' } }; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function wText(id, label, html) { return { uri: 'widgets/common/text/', version: V, label: label, id: id, config: { text: html, style: { wrap: true } }, useDataSources: [] }; }
  function wEmbed(id, label, url) { return { uri: 'widgets/common/embed/', version: V, label: label, id: id, config: { embedType: 'url', expression: '<p>' + esc(url) + '</p>', enableLabel: false }, useDataSources: [] }; }
  function wColumn(id, label, lid, bg, pad, space) { return { uri: 'widgets/layout/column/', version: V, label: label, id: id, config: { space: space == null ? 2 : space, style: { padding: { space: [pad, pad, pad, pad], unit: 'px' }, justifyContent: 'flex-start', alignItems: 'stretch', background: { color: bg, fillType: 'fill' } } }, style: { background: { color: bg, fillType: 'fill' } }, layouts: { DEFAULT: { LARGE: lid, MEDIUM: lid, SMALL: lid } } }; }
  // a card: panel colour, hairline border, rounded corners, soft shadow (widget style + the column's own style)
  function asCard(w, bg, radius) {
    var look = { background: { color: bg, fillType: 'fill' }, border: { type: 'solid', color: K.line, width: '1px' }, borderRadius: { number: [radius, radius, radius, radius], unit: 'px' }, boxShadow: { offsetX: '0px', offsetY: '6px', blur: '18px', spread: '0px', color: 'rgba(0, 0, 0, 0.28)' } };
    w.style = look; if (w.config && w.config.style) { w.config.style.border = look.border; w.config.style.borderRadius = look.borderRadius; w.config.style.boxShadow = look.boxShadow; }
    return w;
  }
  function wFill(id, label, color) { var w = wText(id, label, '<p><span style="font-size: 2px;">&nbsp;</span></p>'); w.style = { background: { color: color, fillType: 'fill' } }; return w; }
  function style(o) { // one Button look: { bg, fg, size, bold, radius } and its hover
    var st = function (s) { return { enableDynamicStyle: false, background: { color: s.bg, fillType: 'fill' }, text: { bold: s.bold !== false, color: s.fg, size: s.size || '13px' }, border: { type: 'solid', color: s.bg, width: '0px' }, borderRadius: { number: [s.radius || 0, s.radius || 0, s.radius || 0, s.radius || 0], unit: 'px' } }; };
    return { themeStyle: { quickStyleType: 'default' }, useCustom: true, customStyle: { regular: st(o), hover: st(Object.assign({}, o, o.hover || {})) } };
  }
  function wButton(id, label, text, tip, link, look) { return { uri: 'widgets/common/button/', version: V, label: label, id: id, config: { functionConfig: { text: text, textExpression: null, toolTip: tip || '', toolTipExpression: null, linkParam: link }, styleConfig: style(look) }, useDataSources: [] }; }
  function toPage(pid) { return { linkType: 'PAGE', value: pid, openType: '_self' }; }
  function toView(pid, vid) { return { linkType: 'VIEW', value: pid + ',' + vid, openType: '_self' }; }
  // "Incident now": the first things reached for in an event (Daniel, Dec 4: go with the suggested set)
  X.NOW = [['Overwatch', 'sit', 'ow'], ['Command Post', 'inc', 'cp'], ['SitReps', 'page', 'SitReps'], ['Lifelines', 'eoc', 'EOC Lifeline Status'], ['Storm reports', 'storm', null], ['DA Command', 'da', null]];
  function toWeb(url) { return { linkType: 'WEB_ADDRESS', openType: '_blank', value: url, expression: null }; }
  // small line icons by kind of tool (shown in the sidebar lists)
  X.ICONS = {
    app: '<path d="M3 4h18v16H3z M3 8h18"/>', dash: '<path d="M4 20V10 M10 20V4 M16 20v-7 M22 20H2"/>', map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z M9 4v14 M15 6v14"/>',
    form: '<path d="M6 3h9l4 4v14H6z M9 11h7 M9 15h7"/>', page: '<path d="M4 4h16v16H4z M4 9h16 M9 9v11"/>', more: '<path d="M5 12h.01 M12 12h.01 M19 12h.01"/>',
    link: '<path d="M14 4h6v6 M20 4l-9 9 M18 14v6H4V6h6"/>', info: '<path d="M8 2h8v20H8z M11 18h2"/>'
  };
  function iconFor(grp) { return { svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (X.ICONS[grp] || X.ICONS.app) + '</svg>', properties: { color: K.dim, size: 14, inlineSvg: true } }; }
  // live status on All of BEACON: three tiles read with Arcade straight from ArcGIS (same way as the Field Guide's "Now" banner)
  var SVC = 'https://services6.arcgis.com/6h5xc2eGkGuRiFia/arcgis/rest/services/';
  var LIFE = { safetysecurity: 'Safety & Security', foodhydrationshelter: 'Food, Water, Shelter', healthmedical: 'Health & Medical', energy: 'Energy', communications: 'Communications', transportation: 'Transportation', hazardousmaterials: 'Hazardous Materials', watersystems: 'Water Systems' };
  var lifeLoop = 'var names = ' + JSON.stringify(LIFE) + ';\nvar imp = []; var des = []; var unk = [];\nfor (var k in names) { var v = r[k]; if (v == "Moderate Impact") { Push(imp, names[k]) } else if (v == "Significant Impact") { Push(des, names[k]) } else if (v != "Minimal Impact") { Push(unk, names[k]) } }\n';
  X.STATUS = [
    { k: 'eoc', label: 'EOC', item: 'c9068828dcab4368ae96e619a482da2c', layer: '0', url: SVC + 'survey123_631f7ff13dea429cbf8f04de16405a44_results/FeatureServer/0', src: 'SitRep_Reports',
      big: 'var r = First(OrderBy(fs, "report_time DESC"));\nvar active = !IsEmpty(r) && r.report_state != "Final" && r.eoc_status != "Normal Operations";\nif (active) { return r.incident_name } return "No active incident";',
      small: 'var r = First(OrderBy(fs, "report_time DESC"));\nvar active = !IsEmpty(r) && r.report_state != "Final" && r.eoc_status != "Normal Operations";\nif (active) { return "EOC: " + r.eoc_status + " · Op period " + r.operational_period }\nif (IsEmpty(r)) { return "EOC not activated" }\nreturn "EOC not activated · last SitRep " + Text(r.report_time, "M/D");' },
    { k: 'life', label: 'Lifelines', item: '44001fed423d40b9bc724deeca269372', layer: '1', url: SVC + 'EmergencyInformation_468a9f8a8b8e4b2a9c4102a1d00243f1/FeatureServer/1', src: 'Lifeline Status',
      big: 'var r = First(OrderBy(fs, "OBJECTID DESC"));\nif (IsEmpty(r)) { return "No status yet" }\n' + lifeLoop + 'if (Count(des) + Count(imp) + Count(unk) == 0) { return "All 8 stabilized" }\nvar p = [];\nif (Count(des) > 0) { Push(p, Count(des) + " destabilized") }\nif (Count(imp) > 0) { Push(p, Count(imp) + " impacted") }\nif (Count(unk) > 0) { Push(p, Count(unk) + " unknown") }\nreturn Concatenate(p, " · ");',
      small: 'var r = First(OrderBy(fs, "OBJECTID DESC"));\nif (IsEmpty(r)) { return "" }\n' + lifeLoop + 'var all = []; for (var i in des) { Push(all, des[i]) } for (var j in imp) { Push(all, imp[j]) }\nif (Count(all) > 0) { return Concatenate(all, ", ") }\nreturn "Updated " + Text(r.EditDate, "M/D h:mm A");' },
    { k: 'alert', label: 'BOCO ALERT', item: 'f6b98ba37fd74b46b28d5127c2bfe6b8', layer: '0', url: SVC + 'BOCO_Alert_Status_public/FeatureServer/0', src: 'BOCO_Alert_Status_public',
      big: 'var a = Filter(fs, "status <> \'Ended\'");\nvar n = Count(a);\nif (n == 0) { return "No active alerts" }\nreturn n + " active alert" + IIf(n == 1, "", "s");',
      small: 'var a = First(OrderBy(Filter(fs, "status <> \'Ended\'"), "sent_at DESC"));\nif (!IsEmpty(a)) { return a.title }\nvar l = First(OrderBy(fs, "sent_at DESC"));\nif (IsEmpty(l)) { return "Resident alerts" }\nreturn "Last: " + l.title + " (" + Text(l.sent_at, "M/D") + ")";' }
  ];
  function arcade(dsid, uid, script, styleOpen, styleClose) {
    var uds = [{ dataSourceId: dsid, mainDataSourceId: dsid, rootDataSourceId: dsid }];
    var full = 'var fs = $dataSources["' + dsid + '"].layer;\n' + script;
    var data = encodeURIComponent(JSON.stringify({ id: '__exb_data_sources_profile_arcade_content_' + uid, scriptContent: full, useDataSources: uds }));
    return styleOpen + '<arcade data-uniqueid="__exb_data_sources_profile_arcade_content_' + uid + '" data-dsid="' + dsid + '" data-arcade="' + data + '">﻿<span contenteditable="false">﻿Arcade﻿</span>﻿</arcade>' + styleClose;
  }

  function wNav(id, label, sid, vertical, views) {
    var item = vertical
      ? { default: { size: '13px', color: K.ink, borderRadius: '6px' }, hover: { bg: K.panel, color: '#ffffff', borderRadius: '6px' }, active: { bg: K.panel2, color: K.gold, bold: true, size: '13px', borderRadius: '6px' } }
      : { default: { bg: K.panel, color: K.ink, size: '13px', borderRadius: '16px' }, hover: { bg: K.panel2, color: '#ffffff', borderRadius: '16px' }, active: { bg: K.gold, color: K.navy, bold: true, size: '14px', borderRadius: '16px' } };
    return { uri: 'widgets/common/navigator/', version: V, label: label, id: id, config: { data: views ? { type: 'CUSTOM', section: sid, views: views } : { type: 'AUTO', section: sid, views: [] }, display: { advanced: true, vertical: !!vertical, type: 'nav', navStyle: 'default', standard: { scrollable: !vertical, textAlign: vertical ? 'left' : 'center', gap: vertical ? '2px' : '6px', showText: true, showIcon: !!vertical, iconPosition: 'start' }, variant: { root: { bg: vertical ? K.navy : K.deep }, item: item } } } };
  }
  // Experience Builder's Sidebar widget: FIRST panel (the tool list) folds away with the tab on its edge; SECOND fills the rest
  function wSidebar(id, label, first, second, size) {
    var cl = function (c, theme) { return { useTheme: false, color: c }; };
    return { uri: 'widgets/layout/sidebar/', version: V, label: label, id: id, config: {
      direction: 'HORIZONTAL', collapseSide: 'FIRST', overlay: false, size: size, resizable: false, defaultState: 1,
      divider: { visible: true, lineStyle: { type: 'solid', color: K.line, width: '1px' } },
      toggleBtn: { visible: true, iconSource: 0, icon: 'LEFT', offsetX: 18, offsetY: 0, position: 'CENTER', iconSize: 14, width: 18, height: 64,
        border: { type: 'solid', color: K.line, width: '1px' },
        color: { normal: { icon: cl(K.gold), bg: cl(K.panel) }, hover: { icon: cl(K.navy), bg: cl(K.gold) } },
        expandStyle: { style: { borderRadius: '0 10px 10px 0' } }, collapseStyle: { style: { borderRadius: '0 10px 10px 0' } } } },
      layouts: { FIRST: { LARGE: first, MEDIUM: first, SMALL: first }, SECOND: { LARGE: second, MEDIUM: second, SMALL: second } } };
  }
  function px(v) { var m = /^(-?\d+(\.\d+)?)(px)?$/.exec(String(v == null ? '' : v).trim()); return m ? +m[1] : NaN; }
  function pct(v) { var m = /^(-?\d+(\.\d+)?)%$/.exec(String(v == null ? '' : v).trim()); return m ? +m[1] : NaN; }

  // ---------- remove ----------
  X.manifest = function (cfg) { return (cfg && cfg.attributes && cfg.attributes[X.KEY]) || null; };
  X.strip = function (cfg0) {
    var cfg = clone(cfg0), m = X.manifest(cfg);
    if (!m) {
      var stray = Object.keys(cfg.widgets || {}).filter(function (id) { return /^Hub · /.test(cfg.widgets[id].label || ''); });
      if (stray.length) throw new Error('EM Operations has hub pieces but no record of them (' + stray.length + ' widgets labelled "Hub · …"); not touching it');
      return cfg;
    }
    var mine = {}; Object.keys(m.ids || {}).forEach(function (k) { mine[m.ids[k]] = k.split(':')[0]; });
    Object.keys(mine).forEach(function (id) { var coll = KINDS[mine[id]]; if (cfg[coll]) delete cfg[coll][id]; });
    // header: our bar cells out, recorded sizes back
    var sv = m.saved || {};
    Object.keys(sv.objs || {}).forEach(function (coll) { Object.keys(sv.objs[coll]).forEach(function (oid) { if (cfg[coll]) cfg[coll][oid] = clone(sv.objs[coll][oid]); }); });
    Object.keys(sv.cells || {}).forEach(function (lid) {
      var L = cfg.layouts[lid]; if (!L) return;
      Object.keys(L.content || {}).forEach(function (k) { if (mine[L.content[k].widgetId] === 'widget') { delete L.content[k]; if (L.order) L.order = L.order.filter(function (o) { return o !== k; }); } });
      Object.keys(sv.cells[lid]).forEach(function (k) { if (L.content[k]) L.content[k].bbox = sv.cells[lid][k]; });
    });
    if (sv.height && cfg.header) cfg.header.height = sv.height;
    Object.keys(sv.visible || {}).forEach(function (pid) { if (cfg.pages[pid]) cfg.pages[pid].isVisible = sv.visible[pid]; });
    cfg.pageStructure = (cfg.pageStructure || []).filter(function (e) { return mine[Object.keys(e)[0]] !== 'page'; });
    delete cfg.attributes[X.KEY];
    return cfg;
  };

  // ---------- build ----------
  // rough label width in px (bold caps at 12px) so each bar button gets the room its label needs
  function labelW(s) { return s.length * 7.7 + 24; }
  X.apply = function (cfg0, cat, ids, opt) {
    opt = opt || {};
    var cfg = X.strip(cfg0), plan = X.plan(cat);
    if (!cfg.header || !cfg.header.layout) throw new Error('EM Operations has no header layout');
    var home = Object.keys(cfg.pages).filter(function (p) { return cfg.pages[p].isDefault; })[0]; if (!home) throw new Error('EM Operations has no home page');
    var id = function (kind, key) { var v = ids[kind + ':' + key]; if (!v) throw new Error('no id for ' + kind + ':' + key); return v; };
    var W = cfg.widgets, L = cfg.layouts, used = {};
    var put = function (coll, o) { if (cfg[coll][o.id]) throw new Error('id already in EM Operations: ' + o.id); cfg[coll][o.id] = o; used[o.id] = 1; return o.id; };
    var byLabel = function (label) { return Object.keys(cfg.pages).filter(function (p) { return cfg.pages[p].label === label && cfg.pages[p].type === 'NORMAL'; })[0]; };
    var pageOf = function (k) { return k === 'guide' ? home : k === 'home' ? id('page', 'home') : id('page', k); };
    var barLabel = function (k) { return k === 'guide' ? 'GUIDE' : k === 'home' ? X.HOME.bar : X.AREAS.filter(function (a) { return a.k === k; })[0].bar; };
    var barTip = function (k) { return k === 'guide' ? 'Guide: the Field Guide (home)' : k === 'home' ? 'All of BEACON: every area on one page' : (function (a) { return a.page + ': ' + a.d; })(X.AREAS.filter(function (a) { return a.k === k; })[0]); };
    var saved = { height: clone(cfg.header.height || {}), cells: {}, visible: {}, objs: { layouts: {}, widgets: {} } };

    // 1. the BEACON bar: a row of buttons under the header art, on every page
    var done = {}, barPos = { LARGE: {}, MEDIUM: {}, SMALL: {} };
    SIZES.forEach(function (S) {
      var lid = cfg.header.layout[S], HL = lid && L[lid]; if (!HL) return; if (done[lid]) { barPos[S] = barPos[done[lid]]; return; } done[lid] = S;
      var h0 = px((cfg.header.height || {})[S]); if (isNaN(h0)) throw new Error('header height for ' + S + ' is not a pixel size');
      // items sized in % of the header would stretch with it: pin them to the size they have now
      saved.cells[lid] = {};
      Object.keys(HL.content).forEach(function (k) {
        var c = HL.content[k], b = c.bbox || {}; if (c.isPending) return;
        var nb = null; ['top', 'bottom', 'height'].forEach(function (p) { var v = pct(b[p]); if (!isNaN(v)) { nb = nb || clone(b); nb[p] = Math.round(v * h0) / 100 + 'px'; } });
        if (nb) { if (!isNaN(pct(b.top)) && !isNaN(pct(b.height))) delete nb.bottom; saved.cells[lid][k] = clone(b); c.bbox = nb; }
      });
      var list = X.BARS[S], tot = list.reduce(function (n, k) { return n + labelW(barLabel(k)); }, 0), x = 0, nk = Object.keys(HL.content).reduce(function (n, k) { return Math.max(n, +k || 0); }, 0);
      list.forEach(function (k, i) {
        var w = i === list.length - 1 ? 100 - x : Math.round(labelW(barLabel(k)) / tot * 10000) / 100;
        var isHome = k === 'home', wid = put('widgets', wButton(id('widget', 'bar.' + S + '.' + k), 'Hub · bar · ' + S + ' · ' + barLabel(k), barLabel(k), barTip(k), toPage(pageOf(k)),
          { bg: isHome ? K.panel : K.deep, fg: isHome ? K.gold : K.ink, size: S === 'LARGE' ? '12px' : '13px', hover: { bg: K.panel2, fg: K.gold } }));
        var key = String(++nk); HL.content[key] = cell(wid, { left: x + '%', top: h0 + 'px', width: w + '%', height: X.BAR + 'px' }); (HL.order = HL.order || []).push(key);
        barPos[S][k] = { left: x + '%', width: w + '%' };
        x = Math.round((x + w) * 100) / 100;
      });
      cfg.header.height[S] = (h0 + X.BAR) + 'px';
    });

    // phone header: its own two-line lockup (EM OPERATIONS / BOTETOURT COUNTY); the full lockup's small lines are ~7 px on a phone
    (function () {
      var sl = cfg.header.layout.SMALL, SL = sl && L[sl];
      if (!SL || sl === cfg.header.layout.MEDIUM || sl === cfg.header.layout.LARGE) return;
      var k = Object.keys(SL.content).filter(function (k) { var w = W[SL.content[k].widgetId]; return w && w.uri === 'widgets/common/image/' && /lockup/i.test(JSON.stringify(w.config || {})); })[0];
      if (!k) return;
      if (!saved.objs.layouts[sl]) saved.objs.layouts[sl] = clone(SL);
      var src = 'https://beacon-web.dmurray-5fa.workers.dev/brand/lockups/em_operations_lockup_phone.png';
      var w = { uri: 'widgets/common/image/', version: V, label: 'Hub · phone header title', id: id('widget', 'hdr.phone'), config: { functionConfig: { altText: 'EM Operations, Botetourt County', imageDisplayQualityMode: 'ORIGINAL', imageParam: { url: src, originalUrl: src, imgSourceType: 'BY_URL', originalWidth: 920, originalHeight: 168 }, imgSourceType: 'BY_URL', linkParam: {}, scale: 'Fit', srcExpression: null, toolTip: '' }, styleConfig: {} } };
      put('widgets', w);
      var b = SL.content[k].bbox || {}, top = px(b.top), h = px(b.height);
      SL.content[k] = Object.assign({}, SL.content[k], { widgetId: w.id, bbox: Object.assign({}, b, isNaN(top) || isNaN(h) ? {} : { top: (top + 2) + 'px', height: (h - 4) + 'px' }) });
    })();

    // text pieces, all in the BEACON type scale
    var eyebrow = function (t, c) { return '<p><strong style="color: ' + (c || 'rgb(253, 184, 51)') + '; font-size: 11px; letter-spacing: 1.5px;">' + esc(t.toUpperCase()) + '</strong></p>'; };
    var title = function (t, px) { return '<p><strong style="font-size: ' + px + 'px; color: rgb(255, 255, 255);">' + esc(t) + '</strong></p>'; };
    var body = function (t, px, c) { return '<p><span style="font-size: ' + (px || 13) + 'px; color: ' + (c || 'rgb(169, 184, 200)') + ';">' + esc(t) + '</span></p>'; };
    var countOf = function (p) { var n = p.views.length, e = p.views.filter(function (v) { return v.kind === 'embed'; }).length; return n + ' tool' + (n === 1 ? '' : 's') + (e === n ? '' : ' · ' + e + ' open here'); };

    // one tool as a view: an Embed filling the view, or a card for a tool that opens in a new tab / a phone app.
    // k = id prefix ('sit' on the Situation page, 'all.sit' on the Everything page); label = the view's label
    var makeView = function (k, a, v, label) {
        var vid = id('view', k + '.' + v.key), lid = id('layout', k + '.' + v.key), cells;
        if (v.kind === 'embed') cells = [cell(put('widgets', wEmbed(id('widget', k + '.' + v.key), 'Hub · ' + a.page + ' · ' + v.n, v.url)), { left: '0%', top: '0%', width: '100%', height: '100%' })];
        else {
          // a tool that can't open here: one card, left-aligned at a fixed size, with its buttons under the text
          var html = eyebrow(v.kind === 'info' ? 'Phone and iPad app' : 'Opens in a new tab') + title(v.n, 24) + body(v.d, 15, 'rgb(214, 222, 231)') + body(v.why, 13);
          var items = [[put('widgets', wText(id('widget', k + '.' + v.key + '.t'), 'Hub · ' + a.page + ' · ' + v.n + ' · text', html)), '150px']];
          (v.links || []).forEach(function (l, i) {
            items.push([put('widgets', wButton(id('widget', k + '.' + v.key + '.b' + i), 'Hub · ' + a.page + ' · ' + v.n + ' · ' + l.label, l.label + '  ↗', l.label + ' (opens in a new tab)', toWeb(l.url), { bg: i ? K.panel : K.gold, fg: i ? '#ffffff' : K.navy, size: '14px', radius: 8, hover: { bg: i ? K.panel2 : '#ffd479' } })), '44px']);
          });
          put('layouts', column(id('layout', k + '.' + v.key + '.card'), items, 28, 10));
          var cw = put('widgets', asCard(wColumn(id('widget', k + '.' + v.key + '.card'), 'Hub · ' + a.page + ' · ' + v.n + ' · card', id('layout', k + '.' + v.key + '.card'), K.card, 28, 10), K.card, 12));
          cells = [cell(cw, { left: '40px', top: '40px', width: '560px', height: (150 + 56 + (v.links || []).length * 54) + 'px' })];
        }
        put('layouts', fixed(lid, cells));
        cfg.views[vid] = { id: vid, label: label || v.label, icon: iconFor(v.grp), layout: { LARGE: lid, MEDIUM: lid, SMALL: lid } }; used[vid] = 1;
        return vid;
    };
    // the two tabs at the top of every side list: this area | Everything (on the Everything page: By area | Everything)
    var tabs = function (k, leftLabel, leftLink, leftOn, rightLink) {
      var on = { bg: K.gold, fg: K.navy, size: '12px', radius: 6, hover: { bg: '#ffd479', fg: K.navy } }, off = { bg: K.panel, fg: K.ink, size: '12px', radius: 6, hover: { bg: K.panel2, fg: K.gold } };
      var A = put('widgets', wButton(id('widget', k + '.tabA'), 'Hub · tabs · ' + leftLabel, leftLabel.toUpperCase(), leftOn ? 'You are here' : 'Back to the area pages', leftLink, leftOn ? on : off));
      var B = put('widgets', wButton(id('widget', k + '.tabB'), 'Hub · tabs · Everything', 'EVERYTHING', leftOn ? 'Every BEACON tool in one list' : 'You are here', rightLink, leftOn ? off : on));
      put('layouts', fixed(id('layout', k + '.tabs'), [cell(A, { left: '0px', top: '0px', width: 'calc(50% - 3px)', height: '32px' }), cell(B, { left: 'calc(50% + 3px)', top: '0px', width: 'calc(50% - 3px)', height: '32px' })]));
      return [put('widgets', { uri: 'widgets/layout/fixed/', version: V, label: 'Hub · tabs · ' + leftLabel + ' | Everything', id: id('widget', k + '.tabs'), config: {}, style: { background: { color: K.navy, fillType: 'fill' } }, layouts: { DEFAULT: { LARGE: id('layout', k + '.tabs'), MEDIUM: id('layout', k + '.tabs'), SMALL: id('layout', k + '.tabs') } } }), '40px'];
    };
    var allPid = id('page', 'all');

    // 2. area pages
    plan.forEach(function (p) {
      var a = p.area, k = a.k, sid = id('section', k), vids = [], vidOf = {};
      p.views.forEach(function (v) { var vid = makeView(k, a, v); vids.push(vid); vidOf[v.key] = vid; });
      cfg.sections[sid] = { id: sid, label: 'Hub · ' + a.page, views: vids, defaultView: id('view', k + '.' + p.open) }; used[sid] = 1;

      // sidebar (computer): the tabs, the area's name and what it covers, then its tools in groups (Apps, Dashboards, Maps, Forms…)
      var items = [tabs(k, a.bar ? a.page : a.page, toPage(id('page', k)), true, toPage(allPid)), [put('widgets', wText(id('widget', k + '.head'), 'Hub · ' + a.page + ' · heading', eyebrow('BEACON · ' + countOf(p)) + title(a.page, 22) + body(a.d, 12))), '124px']];
      var heading = function (key, t) { return [put('widgets', wText(id('widget', k + '.grp.' + key), 'Hub · ' + a.page + ' · ' + t, '<p><strong style="color: rgb(169, 184, 200); font-size: 10px; letter-spacing: 1.5px;">' + esc(t.toUpperCase()) + '</strong></p>')), '34px']; };
      var links = (a.pages || []).map(function (pg) { return [pg[0], byLabel(pg[1])]; }).filter(function (pg) { return pg[1]; });
      if ((a.pages || []).length) items.push(heading('pages', 'EM Operations pages'));
      links.forEach(function (pg, i) { items.push([put('widgets', wButton(id('widget', k + '.pg' + i), 'Hub · ' + a.page + ' · page · ' + pg[0], pg[0], pg[0] + ' (an EM Operations page)', toPage(pg[1]), { bg: K.panel, fg: '#ffffff', size: '13px', radius: 6, hover: { bg: K.panel2, fg: K.gold } })), '34px']); });
      X.GROUPS.forEach(function (g) {
        var vs = p.views.filter(function (v) { return v.grp === g[0]; }); if (!vs.length) return;
        items.push(heading(g[0], g[1]));
        items.push([put('widgets', wNav(id('widget', k + '.nav.' + g[0]), 'Hub · ' + a.page + ' · ' + g[1], sid, true, vs.map(function (v) { return vidOf[v.key]; }))), (vs.length * 33 + 4) + 'px']);
      });
      items.push([put('widgets', wText(id('widget', k + '.foot'), 'Hub · ' + a.page + ' · note', body('Everything here opens inside EM Operations except the tools under "Opens in a new tab".', 11))), '52px']);
      var side = put('widgets', wColumn(id('widget', k + '.side'), 'Hub · ' + a.page + ' · sidebar', id('layout', k + '.side'), K.navy, 16, 4));
      put('layouts', column(id('layout', k + '.side'), items, 14, 2));
      // the tool list sits in a Sidebar widget so it can be hidden (the tab on its edge) and the tool gets the full width
      put('layouts', fixed(id('layout', k + '.sbA'), [cell(side, { left: '0px', top: '0px', width: '100%', height: '100%' })]));
      put('layouts', fixed(id('layout', k + '.sbB'), [scell(sid, { left: '0px', top: '0px', width: '100%', height: '100%' })]));
      var sb = put('widgets', wSidebar(id('widget', k + '.sb'), 'Hub · ' + a.page + ' · sidebar (can be hidden)', id('layout', k + '.sbA'), id('layout', k + '.sbB'), '300px'));
      put('layouts', fixed(id('layout', k + '.L'), [cell(sb, { left: '0px', top: '0px', width: '100%', height: '100%' })]));
      // tablet and phone: the same tools as chips across the top
      var chips = put('widgets', wNav(id('widget', k + '.chips'), 'Hub · ' + a.page + ' · chips', sid, false));
      // iPad (Daniel, Dec 4: the same hideable sidebar on iPads); the phone keeps chips across the top
      put('layouts', fixed(id('layout', k + '.M'), [cell(sb, { left: '0px', top: '0px', width: '100%', height: '100%' })]));
      put('layouts', fixed(id('layout', k + '.S'), [cell(chips, { left: '0%', top: '0px', width: '100%', height: '52px' }), scell(sid, { left: '0%', top: '52px', width: '100%', height: 'calc(100% - 52px)' })]));
      var pid = id('page', k);
      cfg.pages[pid] = { id: pid, mode: 'FIT_WINDOW', type: 'NORMAL', layout: { LARGE: id('layout', k + '.L'), MEDIUM: id('layout', k + '.M'), SMALL: id('layout', k + '.S') }, isDefault: false, isVisible: true, label: a.page, header: true, footer: false }; used[pid] = 1;
    });

    // 2b. Everything: every tool in one side list, grouped by area (headings) and opening right here
    (function () {
      var sid = id('section', 'all'), vids = [], seen = {}, items = [], total = 0, first = null;
      items.push(tabs('all', 'By area', toPage(id('page', 'home')), false, toPage(allPid)));
      items.push([put('widgets', wText(id('widget', 'all.head'), 'Hub · Everything · heading', eyebrow('BEACON · every tool') + title('Everything', 22) + body('Every BEACON tool in one list. Sort it by kind or by area.', 12))), '104px']);
      // grouped by kind across all of BEACON (Daniel, Dec 4: "group by app, dashboard, ect"), areas in bar order within each
      var byGrp = {}, byArea = {};
      plan.forEach(function (p) {
        var a = p.area;
        p.views.forEach(function (v) {
          var label = (seen[v.label] ? v.label + ' (' + a.page + ')' : v.label); seen[label] = 1; label += '\u200b';
          var vid = makeView('all.' + a.k, a, v, label); vids.push(vid); total++;
          (byGrp[v.grp] = byGrp[v.grp] || []).push(vid); (byArea[a.k] = byArea[a.k] || []).push(vid);
          if (!first && v.kind === 'embed') first = vid;
        });
      });
      // two ways to sort the same list (Daniel, Dec 4: "a toggle that you can have the grouping go the two different ways"):
      // a small section in the side list with a By kind view and a By area view, switched by two chips
      var kindItems = [], areaItems = [], heading = function (wid, label, t, n) { return [put('widgets', wText(id('widget', wid), label, '<p><strong style="color: rgb(253, 184, 51); font-size: 11px; letter-spacing: 1.5px;">' + esc(t.toUpperCase()) + '</strong>&nbsp;&nbsp;<span style="font-size: 11px; color: rgb(169, 184, 200);">' + n + '</span></p>')), '34px']; };
      X.GROUPS.forEach(function (g) {
        var mine = byGrp[g[0]]; if (!mine || !mine.length) return;
        kindItems.push(heading('all.g.' + g[0], 'Hub · Everything · ' + g[1], g[1], mine.length));
        kindItems.push([put('widgets', wNav(id('widget', 'all.gnav.' + g[0]), 'Hub · Everything · ' + g[1] + ' · list', sid, true, mine)), (mine.length * 33 + 4) + 'px']);
      });
      plan.forEach(function (p) {
        var mine = byArea[p.area.k] || []; if (!mine.length) return;
        areaItems.push(heading('all.h.' + p.area.k, 'Hub · Everything · ' + p.area.page, p.area.page, mine.length));
        areaItems.push([put('widgets', wNav(id('widget', 'all.nav.' + p.area.k), 'Hub · Everything · ' + p.area.page + ' · area list', sid, true, mine)), (mine.length * 33 + 4) + 'px']);
      });
      var foot = [put('widgets', wText(id('widget', 'all.foot'), 'Hub · Everything · note', body('The same tools sit on each area page.', 11))), '40px'];
      kindItems.push(foot);
      var lsid = id('section', 'all.lists'), lv = [];
      [['k', 'By kind', kindItems], ['a', 'By area', areaItems]].forEach(function (x) {
        put('layouts', column(id('layout', 'all.col' + x[0]), x[2], 0, 2));
        var cw = put('widgets', wColumn(id('widget', 'all.col' + x[0]), 'Hub · Everything · ' + x[1], id('layout', 'all.col' + x[0]), K.navy, 0, 2));
        put('layouts', fixed(id('layout', 'all.l' + x[0]), [cell(cw, { left: '0px', top: '0px', width: '100%', height: '100%' })]));
        var vid = id('view', 'all.l' + x[0]);
        cfg.views[vid] = { id: vid, label: x[1], layout: { LARGE: id('layout', 'all.l' + x[0]), MEDIUM: id('layout', 'all.l' + x[0]), SMALL: id('layout', 'all.l' + x[0]) } }; used[vid] = 1; lv.push(vid);
      });
      cfg.sections[lsid] = { id: lsid, label: 'Hub · Everything · sort', views: lv, defaultView: lv[0] }; used[lsid] = 1;
      var toggle = wNav(id('widget', 'all.toggle'), 'Hub · Everything · By kind | By area', lsid, false);
      toggle.config.display.standard.textAlign = 'center'; toggle.config.display.standard.scrollable = false;
      items.push([put('widgets', toggle), '44px']);
      cfg.sections[sid] = { id: sid, label: 'Hub · Everything', views: vids, defaultView: first || vids[0] }; used[sid] = 1;
      // top part (tabs, heading, toggle) in a column; the chosen list fills the rest and scrolls on its own
      var topH = items.reduce(function (n, x) { return n + parseInt(x[1], 10) + 2; }, 28);
      var side = put('widgets', wColumn(id('widget', 'all.side'), 'Hub · Everything · sidebar', id('layout', 'all.side'), K.navy, 16, 4));
      put('layouts', column(id('layout', 'all.side'), items, 14, 2));
      put('layouts', fixed(id('layout', 'all.sbA'), [cell(side, { left: '0px', top: '0px', width: '100%', height: topH + 'px' }), scell(lsid, { left: '14px', top: topH + 'px', width: 'calc(100% - 28px)', height: 'calc(100% - ' + topH + 'px)' })]));
      put('layouts', fixed(id('layout', 'all.sbB'), [scell(sid, { left: '0px', top: '0px', width: '100%', height: '100%' })]));
      var sb = put('widgets', wSidebar(id('widget', 'all.sb'), 'Hub · Everything · sidebar (can be hidden)', id('layout', 'all.sbA'), id('layout', 'all.sbB'), '300px'));
      put('layouts', fixed(id('layout', 'all.L'), [cell(sb, { left: '0px', top: '0px', width: '100%', height: '100%' })]));
      put('layouts', fixed(id('layout', 'all.M'), [cell(sb, { left: '0px', top: '0px', width: '100%', height: '100%' })]));
      var chips = put('widgets', wNav(id('widget', 'all.chips'), 'Hub · Everything · chips', sid, false));
      put('layouts', fixed(id('layout', 'all.S'), [cell(chips, { left: '0%', top: '0px', width: '100%', height: '52px' }), scell(sid, { left: '0%', top: '52px', width: '100%', height: 'calc(100% - 52px)' })]));
      cfg.pages[allPid] = { id: allPid, mode: 'FIT_WINDOW', type: 'NORMAL', layout: { LARGE: id('layout', 'all.L'), MEDIUM: id('layout', 'all.M'), SMALL: id('layout', 'all.S') }, isDefault: false, isVisible: true, label: X.ALL.page, header: true, footer: false }; used[allPid] = 1;
    })();

    // 3. All of BEACON: a card per area (colour stripe, what it holds, an Open button), in a grid sized in pixels
    var stripe = { red: K.red, gold: K.gold, indigo: K.indigo };
    var byK = {}; plan.forEach(function (p) { byK[p.area.k] = p; });
    var tiles = [['guide', 'Field Guide', 'Who are you, lifeline guides, quick cards, checklists.', home, 'Start here', 'gold']]
      .concat(X.AREAS.map(function (a) { return [a.k, a.page, a.s, id('page', a.k), countOf(byK[a.k]), a.fam]; }));
    var life = byLabel('Update my lifeline'); if (life) tiles.push(['life', 'Update my lifeline', 'Report a lifeline as Stabilized, Impacted or Destabilized.', life, 'Lifeline report form', 'gold']);
    var famText = { red: '#ff6b6b', gold: K.gold, indigo: '#9ea2ff' };
    var tw = tiles.map(function (t) {
      var tx = put('widgets', wText(id('widget', 'tile.' + t[0] + '.t'), 'Hub · tile · ' + t[1] + ' · text', eyebrow(t[4], famText[t[5]] || K.gold) + title(t[1], 19) + body(t[2], 13)));
      var b = put('widgets', wButton(id('widget', 'tile.' + t[0] + '.b'), 'Hub · tile · ' + t[1], 'Open ' + t[1] + '  →', 'Open ' + t[1], toPage(t[3]), { bg: K.panel, fg: K.gold, size: '13px', radius: 6, hover: { bg: K.gold, fg: K.navy } }));
      put('layouts', column(id('layout', 'tile.' + t[0]), [[tx, '100px'], [b, '36px']], 20, 12));
      return put('widgets', asCard(wColumn(id('widget', 'tile.' + t[0]), 'Hub · tile · ' + t[1] + ' · card', id('layout', 'tile.' + t[0]), K.card, 20, 12), K.card, 12));
    });
    var head = put('widgets', wText(id('widget', 'home.title'), 'Hub · All of BEACON · title', eyebrow('Botetourt County Emergency Management') + title('All of BEACON', 28) + body('Every BEACON tool, by area. It all opens right here.', 14)));
    // "Incident now": one row of the buttons reached for first, above the cards
    var nowBtns = X.NOW.map(function (n, i) {
      var link = null;
      if (n[1] === 'page') { var pg = byLabel(n[2]); if (pg) link = toPage(pg); }
      else {
        var pa = byK[n[1]]; if (!pa) return null;
        var v = n[2] ? pa.views.filter(function (x) { return x.kind === 'embed' && (x.tool === n[2] || x.label === n[2]); })[0] : null;
        link = v ? toView(id('page', n[1]), id('view', n[1] + '.' + v.key)) : toPage(id('page', n[1]));
      }
      if (!link) return null;
      return put('widgets', wButton(id('widget', 'now.' + i), 'Hub · Incident now · ' + n[0], n[0], 'Open ' + n[0] + ' (inside EM Operations)', link, { bg: K.panel, fg: '#ffffff', size: '13px', radius: 8, hover: { bg: K.gold, fg: K.navy } }));
    }).filter(Boolean);
    var nowLabel = put('widgets', wText(id('widget', 'now.label'), 'Hub · Incident now · label', '<p><strong style="color: rgb(253, 184, 51); font-size: 11px; letter-spacing: 1.5px;">INCIDENT NOW</strong></p><p><span style="font-size: 11px; color: rgb(169, 184, 200);">First things to open</span></p>'));
    var tiles3 = X.STATUS.map(function (t) {
      var dsid = id('dataSource', 'ds.' + t.k);
      cfg.dataSources = cfg.dataSources || {};
      cfg.dataSources[dsid] = { id: dsid, type: 'FEATURE_LAYER', sourceLabel: 'Hub · ' + t.src, itemId: t.item, layerId: t.layer, portalUrl: 'https://botetourt.maps.arcgis.com', url: t.url, isHidden: true }; used[dsid] = 1;
      var html = '<p><strong style="color: rgb(253, 184, 51); font-size: 11px; letter-spacing: 1.5px;">' + esc(t.label.toUpperCase()) + '</strong></p>' +
        arcade(dsid, 'hub_' + t.k + '_big', t.big, '<p><strong style="font-size: 16px; color: rgb(255, 255, 255);">', '</strong></p>') +
        arcade(dsid, 'hub_' + t.k + '_small', t.small, '<p><span style="font-size: 12px; color: rgb(169, 184, 200);">', '</span></p>');
      var w = wText(id('widget', 'status.' + t.k), 'Hub · live status · ' + t.label, html);
      w.useDataSources = [{ dataSourceId: dsid, mainDataSourceId: dsid, rootDataSourceId: dsid, fields: [] }]; w.useDataSourcesEnabled = true;
      var tx = put('widgets', w);
      put('layouts', column(id('layout', 'status.' + t.k + '.c'), [[tx, '64px']], 16, 0));
      return put('widgets', asCard(wColumn(id('widget', 'status.' + t.k + '.c'), 'Hub · live status · ' + t.label + ' · card', id('layout', 'status.' + t.k + '.c'), K.card, 16, 0), K.card, 12));
    });
    // Build 11 (Daniel, Dec 4: "clean, graphically pleasing and not too crowded… professionally done"): one scrolling
    // panel (a Fixed Panel inside a Column, so a short window scrolls instead of cutting the last row off), wider margins,
    // section headings, the live status on its own row, then Incident now, then the area cards.
    var sec = function (k, t, sub) { return put('widgets', wText(id('widget', k), 'Hub · All of BEACON · ' + t, '<p><strong style="color: rgb(253, 184, 51); font-size: 11px; letter-spacing: 1.5px;">' + esc(t.toUpperCase()) + '</strong>' + (sub ? '<span style="font-size: 12px; color: rgb(169, 184, 200);">&nbsp;&nbsp;·&nbsp;&nbsp;' + esc(sub) + '</span>' : '') + '</p>')); };
    var allBtn = put('widgets', wButton(id('widget', 'home.all'), 'Hub · All of BEACON · Everything button', 'Everything in one list  →', 'Every BEACON tool in one side list', toPage(allPid), { bg: K.panel, fg: K.gold, size: '13px', radius: 8, hover: { bg: K.gold, fg: K.navy } }));
    var secNow = sec('sec.now', 'Incident now', 'first things to open');
    var secAreas = sec('sec.areas', 'All areas', 'every tool, grouped the way the EOP works');
    var LAY = { LARGE: { m: 40, cols: 4, card: 192, gap: 20 }, MEDIUM: { m: 28, cols: 3, card: 192, gap: 16 } };
    var spread = function (n, i, m, g) { return { left: 'calc(' + m + 'px + (100% - ' + (2 * m + (n - 1) * g) + 'px) / ' + n + ' * ' + i + ' + ' + i * g + 'px)', width: 'calc((100% - ' + (2 * m + (n - 1) * g) + 'px) / ' + n + ')' }; };
    var gridH = {};
    var grid = function (S) {
      var o = LAY[S], m = o.m, y = 32, out = [];
      out.push(cell(head, { left: m + 'px', top: y + 'px', width: 'calc(100% - ' + (2 * m + 240) + 'px)', height: '84px' }));
      out.push(cell(allBtn, { left: 'calc(100% - ' + (m + 220) + 'px)', top: (y + 22) + 'px', width: '220px', height: '40px' })); y += 84 + 24;
      tiles3.forEach(function (w, i) { out.push(cell(w, Object.assign(spread(tiles3.length, i, m, o.gap), { top: y + 'px', height: '96px' }))); }); y += 96 + 40;
      out.push(cell(secNow, { left: m + 'px', top: y + 'px', width: 'calc(100% - ' + 2 * m + 'px)', height: '24px' })); y += 24 + 12;
      nowBtns.forEach(function (w, i) { out.push(cell(w, Object.assign(spread(nowBtns.length, i, m, 12), { top: y + 'px', height: '44px' }))); }); y += 44 + 40;
      out.push(cell(secAreas, { left: m + 'px', top: y + 'px', width: 'calc(100% - ' + 2 * m + 'px)', height: '24px' })); y += 24 + 12;
      tw.forEach(function (w, i) { var c = i % o.cols, r = Math.floor(i / o.cols); out.push(cell(w, Object.assign(spread(o.cols, c, m, o.gap), { top: (y + r * (o.card + o.gap)) + 'px', height: o.card + 'px' }))); });
      y += Math.ceil(tw.length / o.cols) * (o.card + o.gap) - o.gap + 48;
      gridH[S] = y;
      return out;
    };
    put('layouts', fixed(id('layout', 'home.gridL'), grid('LARGE')));
    put('layouts', fixed(id('layout', 'home.gridM'), grid('MEDIUM')));
    var panel = put('widgets', { uri: 'widgets/layout/fixed/', version: V, label: 'Hub · All of BEACON · page body', id: id('widget', 'home.panel'), config: {}, style: { background: { color: K.deep, fillType: 'fill' } }, layouts: { DEFAULT: { LARGE: id('layout', 'home.gridL'), MEDIUM: id('layout', 'home.gridM'), SMALL: id('layout', 'home.gridM') } } });
    put('layouts', column(id('layout', 'home.wrapL'), [[panel, gridH.LARGE + 'px']], 0, 0));
    put('layouts', column(id('layout', 'home.wrapM'), [[panel, gridH.MEDIUM + 'px']], 0, 0));
    var wrapW = wColumn(id('widget', 'home.wrap'), 'Hub · All of BEACON · scrolls', id('layout', 'home.wrapL'), K.deep, 0, 0);
    wrapW.layouts.DEFAULT.MEDIUM = id('layout', 'home.wrapM'); wrapW.layouts.DEFAULT.SMALL = id('layout', 'home.wrapM');
    var wrap = put('widgets', wrapW);
    put('layouts', fixed(id('layout', 'home.LARGE'), [cell(wrap, { left: '0px', top: '0px', width: '100%', height: '100%' })]));
    put('layouts', fixed(id('layout', 'home.MEDIUM'), [cell(wrap, { left: '0px', top: '0px', width: '100%', height: '100%' })]));
    put('layouts', column(id('layout', 'now.col'), [[nowLabel, '40px']].concat(nowBtns.map(function (w) { return [w, '44px']; })), 0, 8));
    var nowCol = put('widgets', wColumn(id('widget', 'now.col'), 'Hub · Incident now · phone list', id('layout', 'now.col'), K.deep, 0, 8));
    var secAreasS = sec('sec.areasS', 'All areas');
    put('layouts', column(id('layout', 'home.scroll'), [[head, '96px']].concat(tiles3.map(function (w) { return [w, '96px']; })).concat([[nowCol, (40 + nowBtns.length * 52) + 'px'], [secAreasS, '28px']]).concat(tw.map(function (w) { return [w, '200px']; })), 20, 16));
    var scroll = put('widgets', wColumn(id('widget', 'home.scroll'), 'Hub · All of BEACON · phone list', id('layout', 'home.scroll'), K.deep, 20, 16));
    put('layouts', fixed(id('layout', 'home.SMALL'), [cell(scroll, { left: '0%', top: '0%', width: '100%', height: '100%' })]));
    var hp = id('page', 'home');
    cfg.pages[hp] = { id: hp, mode: 'FIT_WINDOW', type: 'NORMAL', layout: { LARGE: id('layout', 'home.LARGE'), MEDIUM: id('layout', 'home.MEDIUM'), SMALL: id('layout', 'home.SMALL') }, isDefault: false, isVisible: true, label: X.HOME.page, header: true, footer: false, bodyBackground: { color: K.deep, fillType: 'fill' } }; used[hp] = 1;

    // 3b. the Field Guide page gets the same left menu as the area pages (Daniel: "make it all the same"): its guide menu
    //     column goes into a Sidebar widget that can be hidden, with the same title block, padding, headings and list look.
    //     Only the layout and the menu's look change (recorded in saved.objs and put back by Remove); the guide pages don't.
    var fgMenu = function (S, sfx) {
      var hp0 = cfg.pages[home], lid = hp0 && hp0.layout && hp0.layout[S], HL = lid && L[lid];
      if (!HL || HL.type !== 'FIXED') return;
      var cells = Object.keys(HL.content).map(function (k) { return HL.content[k]; });
      var secCell = cells.filter(function (c) { return c.type === 'SECTION'; })[0];
      var colCell = cells.filter(function (c) { return c.type === 'WIDGET' && W[c.widgetId] && W[c.widgetId].uri === 'widgets/layout/column/'; })[0];
      if (!secCell || !colCell || cells.length !== 2) return; // not the shape we know: leave it alone
      var col = W[colCell.widgetId], ilid = col.layouts && col.layouts.DEFAULT && (col.layouts.DEFAULT[S] || col.layouts.DEFAULT.LARGE), IL = ilid && L[ilid];
      if (!IL || IL.type !== 'COLUMN') return;
      var keep = function (coll, oid) { if (!saved.objs[coll][oid]) saved.objs[coll][oid] = clone(cfg[coll][oid]); };
      keep('layouts', lid); keep('layouts', ilid); keep('widgets', col.id);
      // title block on top, then the guide's own headings and lists in the hub's look
      var head = put('widgets', wText(id('widget', 'fg.head' + sfx), 'Hub · Field Guide · heading' + (sfx ? ' · tablet' : ''), eyebrow('BEACON · Field Guide') + title('Field Guide', 22) + body('Who are you, lifeline guides, quick cards and checklists.', 12)));
      var nk = String(Object.keys(IL.content).reduce(function (n, k) { return Math.max(n, +k || 0); }, 0) + 1);
      IL.content[nk] = { type: 'WIDGET', widgetId: head, bbox: { height: '104px' } };
      IL.order = [nk].concat((IL.order || Object.keys(IL.content)).filter(function (k) { return k !== nk; }));
      IL.setting = { space: 2, padding: { number: [14, 14, 14, 14], unit: 'px' }, justifyContent: 'flex-start' };
      col.style = { background: { color: K.navy, fillType: 'fill' } };
      IL.order.forEach(function (k) {
        var c = IL.content[k], w = c && W[c.widgetId]; if (!w || w.id === head) return;
        if (w.uri === 'widgets/common/text/') {
          var t = String((w.config && w.config.text) || '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
          if (t && t.length < 40) { keep('widgets', w.id); w.config.text = '<p><strong style="color: rgb(169, 184, 200); font-size: 10px; letter-spacing: 1.5px;">' + esc(t.toUpperCase()) + '</strong></p>'; c.bbox = Object.assign({}, c.bbox, { height: '34px' }); }
        } else if (w.uri === 'widgets/common/navigator/' && w.config && w.config.display && w.config.display.vertical) {
          keep('widgets', w.id);
          w.config.display.variant = { root: { bg: K.navy }, item: { default: { size: '13px', color: K.ink, borderRadius: '6px' }, hover: { bg: K.panel, color: '#ffffff', borderRadius: '6px' }, active: { bg: K.panel2, color: K.gold, bold: true, size: '13px', borderRadius: '6px' } } };
          var n = (w.config.data && w.config.data.views || []).length; if (n) c.bbox = Object.assign({}, c.bbox, { height: (n * 33 + 4) + 'px' });
        }
      });
      put('layouts', fixed(id('layout', 'fg.sb' + sfx + 'A'), [cell(col.id, { left: '0px', top: '0px', width: '100%', height: '100%' })]));
      put('layouts', fixed(id('layout', 'fg.sb' + sfx + 'B'), [scell(secCell.sectionId, { left: '0px', top: '0px', width: '100%', height: '100%' })]));
      var sb = put('widgets', wSidebar(id('widget', 'fg.sb' + sfx), 'Hub · Field Guide · sidebar (can be hidden)' + (sfx ? ' · tablet' : ''), id('layout', 'fg.sb' + sfx + 'A'), id('layout', 'fg.sb' + sfx + 'B'), (S === 'LARGE' ? '300px' : '280px')));
      HL.content = { '0': cell(sb, { left: '0px', top: '0px', width: '100%', height: '100%' }) }; HL.order = ['0'];
    };
    fgMenu('LARGE', '');
    if (cfg.pages[home] && cfg.pages[home].layout && cfg.pages[home].layout.MEDIUM && cfg.pages[home].layout.MEDIUM !== cfg.pages[home].layout.LARGE) fgMenu('MEDIUM', 'M');

    // 3c. "you are here": the header is shared by every page, so each page draws a gold underline right under its own
    //     bar button (same left and width as the button; the page body starts where the header ends)
    var markers = function (pageKey, S, layoutId, own) {
      var pos = barPos[S] && barPos[S][pageKey], ML = L[layoutId]; if (!pos || !ML || ML.type !== 'FIXED') return;
      if (!own && !saved.objs.layouts[layoutId]) saved.objs.layouts[layoutId] = clone(ML);
      // Experience Builder gives layout items a 16 px minimum height on tablets and phones, so the bar is a 16 px empty
      // Column whose background image is a 4 px gold line at the top, transparent below (brand/ui/you_are_here.png)
      if (!L[id('layout', 'mark.empty')]) put('layouts', column(id('layout', 'mark.empty'), [], 0, 0));
      var mw = wColumn(id('widget', 'mark.' + S + '.' + pageKey), 'Hub · you are here · ' + S + ' · ' + barLabel(pageKey), id('layout', 'mark.empty'), 'rgba(0, 0, 0, 0)', 0, 0);
      mw.style = { background: { color: 'rgba(0, 0, 0, 0)', fillType: 'stretch', image: { url: X.MARK } } }; mw.config.style.background = mw.style.background;
      var w = put('widgets', mw);
      var nk = String(Object.keys(ML.content).reduce(function (n, k) { return Math.max(n, +k || 0); }, 0) + 1);
      ML.content[nk] = cell(w, { left: pos.left, top: '0px', width: pos.width, height: '16px' }); (ML.order = ML.order || Object.keys(ML.content).filter(function (k) { return k !== nk; })).push(nk);
    };
    SIZES.forEach(function (S) {
      plan.forEach(function (p) { var pg = cfg.pages[id('page', p.area.k)]; if (pg) markers(p.area.k, S, pg.layout[S], true); });
      markers('home', S, id('layout', 'home.' + S), true);
      var hp1 = cfg.pages[home]; if (hp1 && hp1.layout && (S === 'LARGE' || hp1.layout[S] !== hp1.layout.LARGE)) markers('guide', S, hp1.layout[S], false);
    });

    // 4. the menu: new pages after the guide folders; the five old pages the hub replaces come off the menu (kept)
    var ps = cfg.pageStructure = cfg.pageStructure || [], at = -1;
    ps.forEach(function (e, i) { var p = cfg.pages[Object.keys(e)[0]]; if (p && p.type === 'FOLDER') at = i; });
    var add = [hp, allPid].concat(X.AREAS.map(function (a) { return id('page', a.k); })).map(function (p) { var e = {}; e[p] = []; return e; });
    ps.splice.apply(ps, [at < 0 ? ps.length : at + 1, 0].concat(add));
    Object.keys(X.REPLACED).forEach(function (pid) { var p = cfg.pages[pid]; if (p && p.label === X.REPLACED[pid] && p.isVisible !== false) { saved.visible[pid] = p.isVisible === undefined ? true : p.isVisible; p.isVisible = false; } });

    // 5. the record that lets this be rebuilt or removed
    cfg.attributes = cfg.attributes || {};
    cfg.attributes[X.KEY] = { build: X.BUILD, sig: X.sig(cat), at: opt.at || null, ids: clone(ids), saved: saved, tools: plan.reduce(function (n, p) { return n + p.views.length; }, 0) };
    return cfg;
  };

  // ---------- checks ----------
  // every reference in a config that points at something missing (run before and after: only NEW problems block a save)
  X.lint = function (cfg) {
    var e = [], W = cfg.widgets || {}, L = cfg.layouts || {}, P = cfg.pages || {}, Vw = cfg.views || {}, S = cfg.sections || {};
    var lay = function (m, who) { Object.keys(m || {}).forEach(function (s) { if (!L[m[s]]) e.push(who + ': layout ' + m[s] + ' (' + s + ') missing'); }); };
    Object.keys(L).forEach(function (lid) { var c = L[lid].content || {}; Object.keys(c).forEach(function (k) { var x = c[k]; if (x.type === 'WIDGET' && !W[x.widgetId]) e.push(lid + '/' + k + ': widget ' + x.widgetId + ' missing'); if (x.type === 'SECTION' && !S[x.sectionId]) e.push(lid + '/' + k + ': section ' + x.sectionId + ' missing'); }); (L[lid].order || []).forEach(function (k) { if (!c[k]) e.push(lid + ': order lists ' + k + ' but there is no such item'); }); });
    Object.keys(W).forEach(function (wid) {
      var w = W[wid]; Object.keys(w.layouts || {}).forEach(function (n) { lay(w.layouts[n], wid); });
      var d = w.config && w.config.data; if (w.uri === 'widgets/common/navigator/' && d) { if (d.section && !S[d.section]) e.push(wid + ': section ' + d.section + ' missing'); (d.views || []).forEach(function (v) { if (!Vw[v]) e.push(wid + ': view ' + v + ' missing'); }); }
      var lp = w.uri === 'widgets/common/button/' && w.config && w.config.functionConfig && w.config.functionConfig.linkParam; if (lp && lp.linkType === 'PAGE' && !P[lp.value]) e.push(wid + ': page ' + lp.value + ' missing');
    });
    Object.keys(P).forEach(function (pid) { if (P[pid].type === 'NORMAL' || P[pid].layout) lay(P[pid].layout, pid); });
    Object.keys(Vw).forEach(function (v) { lay(Vw[v].layout, v); });
    Object.keys(S).forEach(function (s) { (S[s].views || []).forEach(function (v) { if (!Vw[v]) e.push(s + ': view ' + v + ' missing'); }); if (S[s].defaultView && !Vw[S[s].defaultView]) e.push(s + ': default view missing'); });
    var seen = {}; (cfg.pageStructure || []).forEach(function (en) { Object.keys(en).forEach(function (p) { [p].concat(en[p] || []).forEach(function (q) { if (!P[q]) e.push('menu: page ' + q + ' missing'); if (seen[q]) e.push('menu: page ' + q + ' listed twice'); seen[q] = 1; }); }); });
    Object.keys(P).forEach(function (p) { if (!seen[p]) e.push('page ' + p + ' is not in the menu list'); });
    if (cfg.header) lay(cfg.header.layout, 'header');
    if (cfg.footer) lay(cfg.footer.layout, 'footer');
    return e;
  };
  // How two configs differ outside the hub (the live app vs the Experience Builder draft): changed/missing object counts,
  // and how many code embeds have lost their inline styles in b (what the builder's sanitizer does to the guide pages).
  X.diff = function (a0, b0) {
    var a = X.strip(a0), b = X.strip(b0), out = { n: 0, parts: {}, unstyled: 0 };
    ['pages', 'widgets', 'layouts', 'views', 'sections', 'dialogs', 'dataSources'].forEach(function (c) {
      var A = a[c] || {}, B = b[c] || {}, d = 0; Object.keys(A).forEach(function (k) { if (JSON.stringify(A[k]) !== JSON.stringify(B[k])) d++; }); Object.keys(B).forEach(function (k) { if (!(k in A)) d++; });
      if (d) { out.parts[c] = d; out.n += d; }
    });
    ['header', 'footer', 'pageStructure', 'theme', 'customThemeOptions'].forEach(function (c) { if (JSON.stringify(a[c]) !== JSON.stringify(b[c])) { out.parts[c] = 1; out.n++; } });
    Object.keys(a.widgets || {}).forEach(function (k) { var x = a.widgets[k], y = (b.widgets || {})[k], cx = x && x.config && x.config.embedCode, cy = y && y.config && y.config.embedCode; if (cx && cy && cx !== cy && /style="[^"]/.test(cx) && !/style="[^"]/.test(cy)) out.unstyled++; });
    return out;
  };
  // what a config's hub holds, for the health check and the log line
  X.summary = function (cfg, cat) {
    var m = X.manifest(cfg); if (!m) return { built: false };
    var n = { embed: 0, link: 0, info: 0 }; if (cat) X.plan(cat).forEach(function (p) { p.views.forEach(function (v) { n[v.kind]++; }); });
    return { built: true, tools: m.tools, current: cat ? m.sig === X.sig(cat) : null, at: m.at, counts: n, pages: Object.keys(m.ids).filter(function (k) { return k.indexOf('page:') === 0; }).length };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = X; else root.WATCH_APP = X;
})(typeof window !== 'undefined' ? window : this);

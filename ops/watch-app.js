/* EM WATCH — the BEACON hub (pure builders, no network). Dec 3, 2026.
   EM Watch (Experience Builder 0ed836c463984dcc86ab3e1a6d36831a) lands on the Field Guide. This adds, to its config:
   - a BEACON bar under the header on every page and every screen size (Guide · Situation · Incident · EOC · … · All of BEACON)
   - an "All of BEACON" page: one tile per area
   - one page per area: the area's tools listed down the left (chips across the top on a tablet or phone) and the
     chosen tool opened INSIDE EM Watch (an Embed widget per tool). Tools that refuse to be framed, native apps and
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
  var X = { V: V, ITEM: '0ed836c463984dcc86ab3e1a6d36831a', KEY: 'beaconHub', BAR: 38, BUILD: 2 };
  var K = { navy: '#0e2033', deep: '#0a1724', panel: '#15304a', panel2: '#1c3a5c', gold: '#fdb833', ink: '#d6dee7', dim: '#a9b8c8' };
  var SIZES = ['LARGE', 'MEDIUM', 'SMALL'];

  // ---------- what goes where ----------
  // g = catalog mission areas shown in this hub area, in this order. bar = the label on the BEACON bar.
  // open = the tool the page opens on (catalog key); without it, the first tool that opens inside EM Watch.
  X.AREAS = [
    { k: 'sit', bar: 'SITUATION', page: 'Situation', d: 'Overwatch, the maps, CAD, utilities, flood watch and lifeline status.', g: ['sa', 'cad'] },
    { k: 'inc', bar: 'INCIDENT', page: 'Incident', d: 'Command Post, Command Board, EM Ops, check-in, PAR and MCI.', g: ['cmd'] },
    { k: 'eoc', bar: 'EOC', page: 'EOC', d: 'SitReps, checklists, lifeline reports, plans, training, costs and contacts.', g: ['eoc'], pages: [['SitReps', 'SitReps'], ['Checklists', 'Checklists'], ['Update my lifeline', 'Update my lifeline']] },
    { k: 'storm', bar: 'STORM', page: 'Storm', d: 'Stormwatch, responder and dispatch storm reports, house checks and follow-ups.', g: ['storm'] },
    { k: 'da', bar: 'DAMAGE', page: 'Damage', d: 'Damage assessment: field collection, zone tasking, IA and PA, the VDEM report.', g: ['da'], open: 'dacmd' },
    { k: 'care', bar: 'MASS CARE', page: 'Mass care', d: 'Shelters, reunification, Safe & Well and access and functional needs.', g: ['care'] },
    { k: 'log', bar: 'LOGISTICS', page: 'Logistics', d: 'Resources and requests, PODs and volunteers.', g: ['log'] },
    { k: 'pio', bar: 'PUBLIC INFO', page: 'Public info', d: 'Public messages, the hotline, the public site and BOCO ALERT.', g: ['pio'], open: 'pem' },
    { k: 'pp', bar: 'PREPLANS', page: 'Preplans', d: 'Fire preplans and hydrants: build, review, maps and forms.', g: ['pp'] },
    { k: 'more', bar: null, page: 'Special ops and apps', d: 'Swiftwater, SAR and UAS links, the BEACON phone and iPad apps and the Responder Directory.', g: ['spec', 'apps'] }
  ];
  X.HOME = { page: 'All of BEACON', bar: 'ALL OF BEACON' };
  // which areas sit on the bar at each screen size ('guide' = the Field Guide home page, 'home' = All of BEACON)
  X.BARS = { LARGE: ['guide', 'sit', 'inc', 'eoc', 'storm', 'da', 'care', 'log', 'pio', 'pp', 'home'], MEDIUM: ['guide', 'sit', 'inc', 'eoc', 'storm', 'home'], SMALL: ['guide', 'sit', 'home'] };
  // old EM Watch pages the hub replaces in the menu (kept, only taken off the menu). id: label it must still have.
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

  // Can this address be shown inside EM Watch? Checked live Dec 3, 2026 from inside the app: ArcGIS apps, Survey123,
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
    if (t.acc === 'own') return 'An outside service with its own login. Its site does not allow being shown inside another app, so it opens in a new tab; EM Watch stays open here.';
    return 'This one does not allow being shown inside another app, so it opens in a new tab; EM Watch stays open here.';
  }

  // The hub's contents: [{ area, views: [{ key, tool, label, kind: embed|link|info, url?, links?, n, d, why? }] }]
  X.plan = function (cat) {
    return X.AREAS.map(function (a) {
      var views = [];
      a.g.forEach(function (g) {
        cat.TOOLS.filter(function (t) { return t.g === g; }).forEach(function (t) {
          var ov = OVERRIDE[t.k]; if (ov === 'skip') return;
          var bs = (t.b || []).map(function (b, i) { var kd = X.kind(b[1]); return { i: i, label: b[0], url: b[1], kind: kd === 'file' ? 'file' : ov === 'link' ? 'link' : kd }; });
          var emb = bs.filter(function (b) { return b.kind === 'embed'; });
          if (emb.length) emb.forEach(function (b, n) { views.push({ key: t.k + '.' + b.i, tool: t.k, label: n ? '↳ ' + b.label : t.n, kind: 'embed', url: X.embedUrl(b.url), n: n ? t.n + ': ' + b.label : t.n, d: t.d }); });
          else {
            var links = bs.filter(function (b) { return b.kind === 'link'; }).slice(0, 3).map(function (b) { return { label: /^open\b/i.test(b.label) ? 'Open ' + t.n : b.label, url: b.url }; });
            views.push({ key: t.k + '.card', tool: t.k, label: t.n + (links.length ? ' ↗' : ''), kind: links.length ? 'link' : 'info', links: links, n: t.n, d: t.d, why: why(t, links) });
          }
          (EXTRA[t.k] || []).forEach(function (e, i) { views.push({ key: t.k + '.x' + i, tool: t.k, label: '↳ ' + e[0], kind: 'embed', url: e[1], n: e[0], d: t.d }); });
        });
      });
      if (a.k === 'more') views.unshift({ key: 'directory.0', tool: 'directory', label: DIRECTORY[0], kind: 'embed', url: DIRECTORY[1], n: DIRECTORY[0], d: DIRECTORY[2] });
      // Experience Builder addresses a view by its label, so two views with one label would both open the first:
      // repeated sub-labels ("↳ Staff map") get their tool's name, and anything still repeated gets a number
      var count = {}; views.forEach(function (v) { count[v.label] = (count[v.label] || 0) + 1; });
      views.forEach(function (v) { if (count[v.label] > 1 && v.label.charAt(0) === '↳') { var t = cat.TOOLS.filter(function (x) { return x.k === v.tool; })[0]; if (t) v.label += ' · ' + t.n; } });
      var seen = {}; views.forEach(function (v) { var l = v.label, i = 1; while (seen[v.label]) v.label = l + ' (' + (++i) + ')'; seen[v.label] = 1; });
      var first = (a.open && views.filter(function (v) { return v.tool === a.open && v.kind === 'embed'; })[0]) || views.filter(function (v) { return v.kind === 'embed'; })[0] || views[0];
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
  var KINDS = { page: 'pages', layout: 'layouts', widget: 'widgets', view: 'views', section: 'sections' };
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function maxNum(cfg, coll, prefix) { var m = 0; Object.keys((cfg && cfg[coll]) || {}).forEach(function (id) { var x = /_(\d+)$/.exec(id); if (x && id.indexOf(prefix + '_') === 0) m = Math.max(m, +x[1]); }); return m; }
  // every key the build will ask for, in a fixed order
  function keys(cat) {
    var out = [], add = function (kind, key) { out.push(kind + ':' + key); };
    SIZES.forEach(function (S) { X.BARS[S].forEach(function (k) { add('widget', 'bar.' + S + '.' + k); }); });
    add('page', 'home'); SIZES.forEach(function (S) { add('layout', 'home.' + S); });
    add('widget', 'home.title'); add('widget', 'home.scroll'); add('layout', 'home.scroll');
    ['guide'].concat(X.AREAS.map(function (a) { return a.k; }), ['life']).forEach(function (k) { add('widget', 'tile.' + k); add('layout', 'tile.' + k); add('widget', 'tile.' + k + '.b'); add('widget', 'tile.' + k + '.t'); });
    X.plan(cat).forEach(function (p) {
      var a = p.area.k;
      add('page', a); add('section', a); add('layout', a + '.L'); add('layout', a + '.M'); add('widget', a + '.side'); add('layout', a + '.side');
      add('widget', a + '.head'); add('widget', a + '.sub'); add('widget', a + '.nav'); add('widget', a + '.chips');
      (p.area.pages || []).forEach(function (pg, i) { add('widget', a + '.pg' + i); });
      if ((p.area.pages || []).length) add('widget', a + '.tools');
      p.views.forEach(function (v) {
        add('view', a + '.' + v.key); add('layout', a + '.' + v.key);
        if (v.kind === 'embed') add('widget', a + '.' + v.key);
        else { add('widget', a + '.' + v.key + '.t'); (v.links || []).forEach(function (l, i) { add('widget', a + '.' + v.key + '.b' + i); }); }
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
  function column(id, items) { var c = {}, o = []; items.forEach(function (x, i) { var k = String(i + 1); c[k] = { type: 'WIDGET', widgetId: x[0], bbox: { height: x[1] } }; o.push(k); }); return { id: id, type: 'COLUMN', label: 'Default', content: c, order: o }; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function wText(id, label, html) { return { uri: 'widgets/common/text/', version: V, label: label, id: id, config: { text: html, style: { wrap: true } }, useDataSources: [] }; }
  function wEmbed(id, label, url) { return { uri: 'widgets/common/embed/', version: V, label: label, id: id, config: { embedType: 'url', expression: '<p>' + esc(url) + '</p>', enableLabel: false }, useDataSources: [] }; }
  function wColumn(id, label, lid, bg, pad, space) { return { uri: 'widgets/layout/column/', version: V, label: label, id: id, config: { space: space == null ? 2 : space, style: { padding: { space: [pad, pad, pad, pad], unit: 'px' }, justifyContent: 'flex-start', alignItems: 'stretch', background: { color: bg, fillType: 'fill' } } }, layouts: { DEFAULT: { LARGE: lid, MEDIUM: lid, SMALL: lid } } }; }
  function style(o) { // one Button look: { bg, fg, size, bold, radius } and its hover
    var st = function (s) { return { enableDynamicStyle: false, background: { color: s.bg, fillType: 'fill' }, text: { bold: s.bold !== false, color: s.fg, size: s.size || '13px' }, border: { type: 'solid', color: s.bg, width: '0px' }, borderRadius: { number: [s.radius || 0, s.radius || 0, s.radius || 0, s.radius || 0], unit: 'px' } }; };
    return { themeStyle: { quickStyleType: 'default' }, useCustom: true, customStyle: { regular: st(o), hover: st(Object.assign({}, o, o.hover || {})) } };
  }
  function wButton(id, label, text, tip, link, look) { return { uri: 'widgets/common/button/', version: V, label: label, id: id, config: { functionConfig: { text: text, textExpression: null, toolTip: tip || '', toolTipExpression: null, linkParam: link }, styleConfig: style(look) }, useDataSources: [] }; }
  function toPage(pid) { return { linkType: 'PAGE', value: pid, openType: '_self' }; }
  function toWeb(url) { return { linkType: 'WEB_ADDRESS', openType: '_blank', value: url, expression: null }; }
  function wNav(id, label, sid, vertical) {
    var item = vertical
      ? { default: { size: '13px', color: K.ink }, hover: { bg: K.panel, color: '#ffffff' }, active: { bg: K.panel2, color: K.gold, bold: true, size: '13px', borderRadius: '6px' } }
      : { default: { bg: K.panel, color: K.ink, size: '14px', borderRadius: '16px' }, hover: { bg: K.panel2, color: '#ffffff', borderRadius: '16px' }, active: { bg: K.gold, color: K.navy, bold: true, size: '14px', borderRadius: '16px' } };
    return { uri: 'widgets/common/navigator/', version: V, label: label, id: id, config: { data: { type: 'AUTO', section: sid, views: [] }, display: { advanced: true, vertical: !!vertical, type: 'nav', navStyle: 'default', standard: { scrollable: !vertical, textAlign: vertical ? 'left' : 'center', gap: vertical ? '2px' : '6px', showText: true, showIcon: false, iconPosition: 'start' }, variant: { root: { bg: vertical ? K.navy : K.deep }, item: item } } } };
  }
  function px(v) { var m = /^(-?\d+(\.\d+)?)(px)?$/.exec(String(v == null ? '' : v).trim()); return m ? +m[1] : NaN; }
  function pct(v) { var m = /^(-?\d+(\.\d+)?)%$/.exec(String(v == null ? '' : v).trim()); return m ? +m[1] : NaN; }

  // ---------- remove ----------
  X.manifest = function (cfg) { return (cfg && cfg.attributes && cfg.attributes[X.KEY]) || null; };
  X.strip = function (cfg0) {
    var cfg = clone(cfg0), m = X.manifest(cfg);
    if (!m) {
      var stray = Object.keys(cfg.widgets || {}).filter(function (id) { return /^Hub · /.test(cfg.widgets[id].label || ''); });
      if (stray.length) throw new Error('EM Watch has hub pieces but no record of them (' + stray.length + ' widgets labelled "Hub · …"); not touching it');
      return cfg;
    }
    var mine = {}; Object.keys(m.ids || {}).forEach(function (k) { mine[m.ids[k]] = k.split(':')[0]; });
    Object.keys(mine).forEach(function (id) { var coll = KINDS[mine[id]]; if (cfg[coll]) delete cfg[coll][id]; });
    // header: our bar cells out, recorded sizes back
    var sv = m.saved || {};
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
    if (!cfg.header || !cfg.header.layout) throw new Error('EM Watch has no header layout');
    var home = Object.keys(cfg.pages).filter(function (p) { return cfg.pages[p].isDefault; })[0]; if (!home) throw new Error('EM Watch has no home page');
    var id = function (kind, key) { var v = ids[kind + ':' + key]; if (!v) throw new Error('no id for ' + kind + ':' + key); return v; };
    var W = cfg.widgets, L = cfg.layouts, used = {};
    var put = function (coll, o) { if (cfg[coll][o.id]) throw new Error('id already in EM Watch: ' + o.id); cfg[coll][o.id] = o; used[o.id] = 1; return o.id; };
    var byLabel = function (label) { return Object.keys(cfg.pages).filter(function (p) { return cfg.pages[p].label === label && cfg.pages[p].type === 'NORMAL'; })[0]; };
    var pageOf = function (k) { return k === 'guide' ? home : k === 'home' ? id('page', 'home') : id('page', k); };
    var barLabel = function (k) { return k === 'guide' ? 'GUIDE' : k === 'home' ? X.HOME.bar : X.AREAS.filter(function (a) { return a.k === k; })[0].bar; };
    var barTip = function (k) { return k === 'guide' ? 'Guide: the Field Guide (home)' : k === 'home' ? 'All of BEACON: every area on one page' : (function (a) { return a.page + ': ' + a.d; })(X.AREAS.filter(function (a) { return a.k === k; })[0]); };
    var saved = { height: clone(cfg.header.height || {}), cells: {}, visible: {} };

    // 1. the BEACON bar: a row of buttons under the header art, on every page
    var done = {};
    SIZES.forEach(function (S) {
      var lid = cfg.header.layout[S], HL = lid && L[lid]; if (!HL || done[lid]) return; done[lid] = 1;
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
        x = Math.round((x + w) * 100) / 100;
      });
      cfg.header.height[S] = (h0 + X.BAR) + 'px';
    });

    // 2. area pages
    plan.forEach(function (p) {
      var a = p.area, k = a.k, sid = id('section', k), vids = [];
      p.views.forEach(function (v) {
        var vid = id('view', k + '.' + v.key), lid = id('layout', k + '.' + v.key), cells;
        if (v.kind === 'embed') cells = [cell(put('widgets', wEmbed(id('widget', k + '.' + v.key), 'Hub · ' + a.page + ' · ' + v.n, v.url)), { left: '0%', top: '0%', width: '100%', height: '100%' })];
        else {
          var html = '<p><strong style="color: rgb(253, 184, 51); font-size: 11px;">' + esc(a.bar || 'BEACON') + '</strong></p><p><strong style="font-size: 26px; color: rgb(255, 255, 255);">' + esc(v.n) + '</strong></p><p><span style="font-size: 15px; color: rgb(214, 222, 231);">' + esc(v.d) + '</span></p><p><span style="font-size: 14px; color: rgb(169, 184, 200);">' + esc(v.why) + '</span></p>';
          cells = [cell(put('widgets', wText(id('widget', k + '.' + v.key + '.t'), 'Hub · ' + a.page + ' · ' + v.n + ' · card', html)), { left: '6%', top: '7%', width: '88%', height: '45%' })];
          (v.links || []).forEach(function (l, i) {
            cells.push(cell(put('widgets', wButton(id('widget', k + '.' + v.key + '.b' + i), 'Hub · ' + a.page + ' · ' + v.n + ' · ' + l.label, l.label + ' ↗', l.label + ' (opens in a new tab)', toWeb(l.url), { bg: i ? K.panel : K.gold, fg: i ? '#ffffff' : K.navy, size: '15px', radius: 8, hover: { bg: i ? K.panel2 : '#ffdba5' } })), { left: '6%', top: (55 + i * 13) + '%', width: '320px', height: '46px' }));
          });
        }
        put('layouts', fixed(lid, cells));
        cfg.views[vid] = { id: vid, label: v.label, layout: { LARGE: lid, MEDIUM: lid, SMALL: lid } }; used[vid] = 1; vids.push(vid);
      });
      cfg.sections[sid] = { id: sid, label: 'Hub · ' + a.page, views: vids, defaultView: id('view', k + '.' + p.open) }; used[sid] = 1;
      // sidebar (desktop): area name, in-Watch pages, then the tool list
      var items = [], hd = put('widgets', wText(id('widget', k + '.head'), 'Hub · ' + a.page + ' · heading', '<p><strong style="color: rgb(253, 184, 51); font-size: 11px;">' + esc((a.bar || a.page).toUpperCase()) + '</strong></p>'));
      items.push([hd, '22px']);
      var links = (a.pages || []).map(function (pg) { return [pg[0], byLabel(pg[1])]; }).filter(function (pg) { return pg[1]; });
      links.forEach(function (pg, i) { items.push([put('widgets', wButton(id('widget', k + '.pg' + i), 'Hub · ' + a.page + ' · page · ' + pg[0], pg[0], pg[0] + ' (an EM Watch page)', toPage(pg[1]), { bg: K.panel, fg: '#ffffff', size: '13px', radius: 6, hover: { bg: K.panel2, fg: K.gold } })), '34px']); });
      if ((a.pages || []).length) items.push([put('widgets', wText(id('widget', k + '.tools'), 'Hub · ' + a.page + ' · tools heading', '<p><strong style="color: rgb(253, 184, 51); font-size: 11px;">TOOLS</strong></p>')), '22px']);
      items.push([put('widgets', wNav(id('widget', k + '.nav'), 'Hub · ' + a.page + ' · tools', sid, true)), Math.round(p.views.length * 34 + 4) + 'px']);
      items.push([put('widgets', wText(id('widget', k + '.sub'), 'Hub · ' + a.page + ' · note', '<p><span style="font-size: 11px; color: rgb(169, 184, 200);">Tools open here, inside EM Watch. ↗ opens a new tab.</span></p>')), '44px']);
      var side = put('widgets', wColumn(id('widget', k + '.side'), 'Hub · ' + a.page + ' · sidebar', id('layout', k + '.side'), K.navy, 10));
      put('layouts', column(id('layout', k + '.side'), items));
      put('layouts', fixed(id('layout', k + '.L'), [cell(side, { left: '0%', top: '0%', width: '20%', height: '100%' }), scell(sid, { left: '20%', top: '0%', width: '80%', height: '100%' })]));
      // tablet and phone: the same list as chips across the top
      var chips = put('widgets', wNav(id('widget', k + '.chips'), 'Hub · ' + a.page + ' · chips', sid, false));
      put('layouts', fixed(id('layout', k + '.M'), [cell(chips, { left: '0%', top: '0px', width: '100%', height: '52px' }), scell(sid, { left: '0%', top: '52px', width: '100%', height: 'calc(100% - 52px)' })]));
      var pid = id('page', k);
      cfg.pages[pid] = { id: pid, mode: 'FIT_WINDOW', type: 'NORMAL', layout: { LARGE: id('layout', k + '.L'), MEDIUM: id('layout', k + '.M'), SMALL: id('layout', k + '.M') }, isDefault: false, isVisible: true, label: a.page, header: true, footer: false }; used[pid] = 1;
    });

    // 3. All of BEACON: one tile per area
    var tiles = [['guide', 'Field Guide', 'Who are you, lifeline guides, quick cards and checklists. Where EM Watch opens.', home]]
      .concat(X.AREAS.map(function (a) { return [a.k, a.page, a.d, id('page', a.k)]; }));
    var life = byLabel('Update my lifeline'); if (life) tiles.push(['life', 'Update my lifeline', 'Report a lifeline as Stabilized, Impacted or Destabilized.', life]);
    var tw = tiles.map(function (t) {
      var b = put('widgets', wButton(id('widget', 'tile.' + t[0] + '.b'), 'Hub · tile · ' + t[1], t[1], t[1] + ': ' + t[2], toPage(t[3]), { bg: K.panel, fg: K.gold, size: '16px', radius: 6, hover: { bg: K.panel2, fg: '#ffffff' } }));
      var tx = put('widgets', wText(id('widget', 'tile.' + t[0] + '.t'), 'Hub · tile · ' + t[1] + ' · text', '<p><span style="font-size: 13px; color: rgb(214, 222, 231);">' + esc(t[2]) + '</span></p>'));
      put('layouts', column(id('layout', 'tile.' + t[0]), [[b, '42px'], [tx, '60px']]));
      return put('widgets', wColumn(id('widget', 'tile.' + t[0]), 'Hub · tile · ' + t[1] + ' · card', id('layout', 'tile.' + t[0]), K.navy, 10, 6));
    });
    var title = put('widgets', wText(id('widget', 'home.title'), 'Hub · All of BEACON · title', '<p><strong style="color: rgb(253, 184, 51); font-size: 11px;">BEACON</strong></p><p><strong style="font-size: 24px; color: rgb(255, 255, 255);">All of BEACON</strong><span style="font-size: 14px; color: rgb(169, 184, 200);">  Pick an area. Every tool opens here, inside EM Watch.</span></p>'));
    var grid = function (cols, top, rowH) { return [cell(title, { left: '2%', top: '1.5%', width: '96%', height: top - 2 + '%' })].concat(tw.map(function (w, i) { var c = i % cols, r = Math.floor(i / cols), cw = (96 - (cols - 1) * 1.5) / cols; return cell(w, { left: Math.round((2 + c * (cw + 1.5)) * 100) / 100 + '%', top: Math.round((top + r * rowH) * 100) / 100 + '%', width: Math.round(cw * 100) / 100 + '%', height: (rowH - 2) + '%' }); })); };
    var rowsL = Math.ceil(tw.length / 4), rowsM = Math.ceil(tw.length / 3);
    put('layouts', fixed(id('layout', 'home.LARGE'), grid(4, 13, Math.floor(86 / rowsL))));
    put('layouts', fixed(id('layout', 'home.MEDIUM'), grid(3, 11, Math.floor(88 / rowsM))));
    put('layouts', column(id('layout', 'home.scroll'), [[title, '74px']].concat(tw.map(function (w) { return [w, '134px']; }))));
    var scroll = put('widgets', wColumn(id('widget', 'home.scroll'), 'Hub · All of BEACON · phone list', id('layout', 'home.scroll'), K.deep, 8, 8));
    put('layouts', fixed(id('layout', 'home.SMALL'), [cell(scroll, { left: '0%', top: '0%', width: '100%', height: '100%' })]));
    var hp = id('page', 'home');
    cfg.pages[hp] = { id: hp, mode: 'FIT_WINDOW', type: 'NORMAL', layout: { LARGE: id('layout', 'home.LARGE'), MEDIUM: id('layout', 'home.MEDIUM'), SMALL: id('layout', 'home.SMALL') }, isDefault: false, isVisible: true, label: X.HOME.page, header: true, footer: false }; used[hp] = 1;

    // 4. the menu: new pages after the guide folders; the five old pages the hub replaces come off the menu (kept)
    var ps = cfg.pageStructure = cfg.pageStructure || [], at = -1;
    ps.forEach(function (e, i) { var p = cfg.pages[Object.keys(e)[0]]; if (p && p.type === 'FOLDER') at = i; });
    var add = [hp].concat(X.AREAS.map(function (a) { return id('page', a.k); })).map(function (p) { var e = {}; e[p] = []; return e; });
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

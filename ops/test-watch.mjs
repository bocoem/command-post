// node ops/test-watch.mjs [path/to/a/real/config.json] — the EM Operations hub builder (ops/watch-app.js) against ops/catalog.js.
// With a path it also runs the same checks on a real Experience Builder config (e.g. the public EM Field Guide's).
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const X = require('./watch-app.js'), cat = require('./catalog.js');
let n = 0, bad = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// a small config with the same skeleton as EM Operations: header in three sizes, the guide home page with a section,
// guide link pages and a folder, the old pages the hub replaces, SitReps / Checklists / Update my lifeline
function sample() {
  const w = (id, uri, config, extra) => Object.assign({ uri, version: '1.22.0', label: id, config: config || {}, id }, extra || {});
  const cell = (wid, bbox, extra) => Object.assign({ type: 'WIDGET', widgetId: wid, bbox, setting: { autoProps: { left: false, right: true, top: false, bottom: true } } }, extra || {});
  const emb = (id, url) => w(id, 'widgets/common/embed/', { embedType: 'url', expression: '<p>' + url + '</p>', enableLabel: false });
  const one = (id, wid) => ({ id, type: 'FIXED', order: ['0'], content: { 0: cell(wid, { left: '0%', top: '0%', width: '100%', height: '100%' }) } });
  return {
    exbVersion: '1.22.0', mainSizeMode: 'LARGE', theme: 'themes/abyss/', attributes: { portalUrl: 'https://botetourt.maps.arcgis.com' },
    header: { layout: { LARGE: 'layout_5', SMALL: 'layout_12', MEDIUM: 'layout_94' }, height: { LARGE: '96px', MEDIUM: '84px', SMALL: '84px' }, sticky: true },
    footer: { layout: { LARGE: 'layout_162' }, height: { LARGE: 75 } },
    pages: {
      page_13: { id: 'page_13', mode: 'FIT_WINDOW', type: 'NORMAL', layout: { LARGE: 'layout_19' }, isDefault: true, isVisible: false, label: 'Field Guide', header: true, footer: false },
      page_100: { id: 'page_100', type: 'LINK', label: 'Who are you?', linkUrl: 'https://experience.arcgis.com/experience/x/page/Field-Guide/?views=view_26', openTarget: '_self', isVisible: true },
      page_109: { id: 'page_109', type: 'FOLDER', label: 'Lifelines', isVisible: true },
      page_110: { id: 'page_110', type: 'LINK', label: 'All lifelines', linkUrl: 'https://experience.arcgis.com/experience/x/page/Field-Guide/?views=view_18', isVisible: true },
      page_5: { id: 'page_5', mode: 'AUTO_SCROLL', type: 'NORMAL', layout: { LARGE: 'layout_2' }, isVisible: true, label: 'SitReps', header: true },
      page_8: { id: 'page_8', mode: 'FIT_WINDOW', type: 'NORMAL', layout: { LARGE: 'layout_3' }, isVisible: true, label: 'Map', header: true },
      page_16: { id: 'page_16', mode: 'FIT_WINDOW', type: 'NORMAL', layout: { LARGE: 'layout_133' }, isVisible: true, label: 'Checklists', header: true },
      page_17: { id: 'page_17', mode: 'FIT_WINDOW', type: 'NORMAL', layout: { LARGE: 'layout_137' }, isVisible: true, label: 'Damage Assessment', header: true },
      page_18: { id: 'page_18', mode: 'FIT_WINDOW', type: 'NORMAL', layout: { LARGE: 'layout_138' }, isVisible: true, label: 'DA Tasking', header: true },
      page_19: { id: 'page_19', type: 'LINK', label: 'Command Post', linkUrl: 'https://beacon-web.dmurray-5fa.workers.dev/', isVisible: true, openTarget: '_blank' },
      page_20: { id: 'page_20', type: 'LINK', label: 'Incident Monitor', linkUrl: 'https://beacon-web.dmurray-5fa.workers.dev/?view=monitor', isVisible: true },
      page_22: { id: 'page_22', mode: 'FIT_WINDOW', type: 'NORMAL', layout: { LARGE: 'layout_157' }, isVisible: true, label: 'Update my lifeline', header: true }
    },
    pageStructure: [{ page_13: [] }, { page_100: [] }, { page_109: ['page_110'] }, { page_5: [] }, { page_8: [] }, { page_16: [] }, { page_17: [] }, { page_18: [] }, { page_19: [] }, { page_20: [] }, { page_22: [] }],
    layouts: {
      layout_5: { type: 'FIXED', setting: { lockDescendants: true }, order: ['9', '0', '8', '3', '10'], content: {
        0: cell('widget_2', { left: '16px', top: '18px', width: '60px', height: '60px' }),
        3: cell('widget_5', { left: '25.2%', right: '0.8%', top: '25%', bottom: '25%', width: '74%', height: '50%' }, { isPending: true }),
        8: cell('widget_953', { left: '88px', top: '21px', width: '296px', height: '54px' }),
        9: cell('widget_950', { left: '0px', top: '0px', width: '100%', height: '100%' }),
        10: cell('widget_75', { left: 'auto', right: '16px', top: '26px', width: '44px', height: '44px' }) }, id: 'layout_5' },
      layout_94: { type: 'FIXED', order: ['9', '5'], content: { 9: cell('widget_950', { left: '0px', top: '0px', width: '100%', height: '100%' }), 5: cell('widget_75', { left: 'auto', right: '16px', top: '20px', width: '44px', height: '44px' }) }, id: 'layout_94' },
      layout_12: { type: 'FIXED', order: ['9', '5'], content: { 9: cell('widget_950', { left: '0px', top: '0px', width: '100%', height: '100%' }), 5: cell('widget_75', { left: 'auto', right: '6px', top: '20px', width: '44px', height: '44px' }) }, id: 'layout_12' },
      layout_162: { type: 'FIXED', content: {}, id: 'layout_162' },
      layout_19: { type: 'FIXED', order: ['0'], content: { 0: { type: 'SECTION', sectionId: 'section_1', bbox: { left: '21%', top: '0%', width: '79%', height: '100%' }, setting: {} } }, id: 'layout_19' },
      layout_20: one('layout_20', 'widget_30'), layout_2: one('layout_2', 'widget_10'), layout_3: one('layout_3', 'widget_7'), layout_133: one('layout_133', 'widget_11'),
      layout_137: one('layout_137', 'widget_140'), layout_138: one('layout_138', 'widget_141'), layout_157: one('layout_157', 'widget_963')
    },
    widgets: {
      widget_2: w('widget_2', 'widgets/common/image/'), widget_5: w('widget_5', 'widgets/common/menu/', { type: 'nav' }), widget_75: w('widget_75', 'widgets/common/menu/', { type: 'drawer' }),
      widget_950: w('widget_950', 'widgets/common/image/'), widget_953: w('widget_953', 'widgets/common/image/'),
      widget_30: w('widget_30', 'widgets/common/embed/', { embedType: 'code', embedCode: '<div>guide</div>' }), widget_10: w('widget_10', 'widgets/common/text/'), widget_11: w('widget_11', 'widgets/common/text/'),
      widget_7: emb('widget_7', 'https://experience.arcgis.com/experience/299778f2f57a472eb478ac1bf21bb424'),
      widget_140: emb('widget_140', 'https://botetourt.maps.arcgis.com/apps/dashboards/27c215c4c62b45698ca7a9c1e11bde86'),
      widget_141: emb('widget_141', 'https://botetourt.maps.arcgis.com/apps/instant/manager/index.html?appid=a3a1e3ca87024f37beb721b7fe451363'),
      widget_963: emb('widget_963', 'https://survey123.arcgis.com/share/3ceac2d67f0b40059c94fcbfb4e08b67?portalUrl=https://botetourt.maps.arcgis.com&amp;embed=fullscreen')
    },
    sections: { section_1: { id: 'section_1', label: 'Section', views: ['view_26'], defaultView: 'view_26' } },
    views: { view_26: { id: 'view_26', label: 'Who are you?', layout: { LARGE: 'layout_20' } } },
    dialogs: {}, dataSources: {}
  };
}

function suite(name, cfg0, full) {
  const before = JSON.stringify(cfg0), lint0 = X.lint(cfg0);
  const ids = X.ids([cfg0], cat), out = X.apply(cfg0, cat, ids, { at: 't' }), m = X.manifest(out), plan = X.plan(cat);
  ok(JSON.stringify(cfg0) === before, name + ': input not changed');
  const lint1 = X.lint(out), fresh = lint1.filter(e => lint0.indexOf(e) < 0);
  if (fresh.length) console.log(fresh.slice(0, 8));
  ok(!fresh.length, name + ': no new dangling references (' + fresh.length + ')');
  // every original object is still there, untouched, except the recorded changes
  const so = (X.manifest(out).saved.objs) || { layouts: {}, widgets: {} };
  ['widgets', 'views', 'sections', 'dialogs', 'dataSources'].forEach(c => ok(Object.keys(cfg0[c] || {}).every(k => (so[c] && so[c][k]) || same(cfg0[c][k], out[c][k])), name + ': original ' + c + ' untouched (apart from the recorded Field Guide menu)'));
  const hl = Object.values(cfg0.header.layout);
  ok(Object.keys(cfg0.layouts).every(k => hl.indexOf(k) >= 0 || so.layouts[k] || same(cfg0.layouts[k], out.layouts[k])), name + ': only the header and recorded Field Guide menu layouts changed');
  ok(Object.keys(so.widgets).every(k => /navigator|text|column/.test(cfg0.widgets[k].uri)) && Object.keys(so.widgets).every(k => same(so.widgets[k], cfg0.widgets[k])), name + ': recorded Field Guide pieces are the originals');
  { const hp = Object.values(out.pages).find(p => p.isDefault), H = out.layouts[hp.layout.LARGE], c0 = Object.values(H.content);
    if (Object.values(out.widgets).some(w => w.label === 'Hub · Field Guide · sidebar (can be hidden)')) ok(c0.length === 2 && out.widgets[c0[0].widgetId].uri === 'widgets/layout/sidebar/' && /you are here/.test(out.widgets[c0[1].widgetId].label) && Object.values(out.layouts[out.widgets[c0[0].widgetId].layouts.SECOND.LARGE].content)[0].type === 'SECTION', name + ': Field Guide menu is in a sidebar that can be hidden, guide section beside it'); }
  ok(Object.keys(cfg0.pages).every(k => same(Object.assign({}, cfg0.pages[k], { isVisible: 0 }), Object.assign({}, out.pages[k], { isVisible: 0 }))), name + ': original pages changed only in menu visibility');
  // header
  ['LARGE', 'MEDIUM', 'SMALL'].forEach(S => {
    const lid = out.header.layout[S], L = out.layouts[lid], h0 = parseFloat(cfg0.header.height[S]);
    ok(out.header.height[S] === (h0 + X.BAR) + 'px', name + ': ' + S + ' header ' + X.BAR + 'px taller');
    const bar = Object.values(L.content).filter(c => /^Hub · bar/.test((out.widgets[c.widgetId] || {}).label || ''));
    ok(bar.length === X.BARS[S].length, name + ': ' + S + ' bar has ' + X.BARS[S].length + ' buttons');
    ok(bar.every(c => c.bbox.top === h0 + 'px' && c.bbox.height === X.BAR + 'px'), name + ': ' + S + ' bar sits under the header art');
    const wsum = bar.reduce((a, c) => a + parseFloat(c.bbox.width), 0); ok(Math.abs(wsum - 100) < 0.05, name + ': ' + S + ' bar fills the width (' + wsum + ')');
    ok(Object.values(L.content).filter(c => !c.isPending && bar.indexOf(c) < 0).every(c => !/%$/.test(String(c.bbox.height)) || true) && Object.values(L.content).filter(c => !c.isPending).every(c => String(c.bbox.height) !== '100%'), name + ': ' + S + ' nothing in the header still stretches with it');
    ok(bar.every(c => out.pages[out.widgets[c.widgetId].config.functionConfig.linkParam.value]), name + ': ' + S + ' bar buttons open real pages');
  });
  // live status tiles: three Arcade text widgets, each on its own hub data source
  { const st = Object.values(out.widgets).filter(w => /^Hub · live status · /.test(w.label) && !/ · card$/.test(w.label));
    ok(st.length === X.STATUS.length && st.every(w => w.useDataSources.length === 1 && out.dataSources[w.useDataSources[0].dataSourceId] && /data-arcade=/.test(w.config.text) && (w.config.text.match(/<arcade /g) || []).length === 2), name + ': live status tiles bound to their data sources');
    const hp = Object.values(out.pages).find(p => p.label === X.HOME.page);
    // build 11: page body = Column (scrolls) → Fixed Panel → grid; each status text sits in a padded card column
    const inside = (lid, wid, seen = {}) => { if (!lid || seen[lid]) return false; seen[lid] = 1; const Lx = out.layouts[lid]; if (!Lx) return false;
      return Object.values(Lx.content).some(c => c.widgetId === wid || (c.widgetId && out.widgets[c.widgetId] && out.widgets[c.widgetId].layouts && Object.values(out.widgets[c.widgetId].layouts).some(d => Object.values(d).some(l => inside(l, wid, seen))))); };
    ['LARGE', 'MEDIUM'].forEach(S => ok(st.every(w => inside(hp.layout[S], w.id)), name + ': ' + S + ' All of BEACON shows the status tiles'));
    ['LARGE', 'MEDIUM'].forEach(S => { const w0 = out.widgets[Object.values(out.layouts[hp.layout[S]].content).find(c => c.widgetId && out.widgets[c.widgetId].uri === 'widgets/layout/column/').widgetId];
      const pl = out.layouts[w0.layouts.DEFAULT[S]], pc = Object.values(pl.content)[0], pw = out.widgets[pc.widgetId];
      ok(pw.uri === 'widgets/layout/fixed/' && parseInt(pc.bbox.height, 10) > 900, name + ': ' + S + ' All of BEACON scrolls (panel ' + pc.bbox.height + ')'); });
    ok(!Object.values(out.widgets).some(w => / · stripe$/.test(w.label)), name + ': no stripe bars on the cards'); }
  // you-are-here underlines and the Incident now row
  plan.forEach(p => { const pg = Object.values(out.pages).find(x => x.label === p.area.page); ['LARGE', 'MEDIUM', 'SMALL'].forEach(S => { const has = Object.values(out.layouts[pg.layout[S]].content).some(c => c.widgetId && /you are here/.test(out.widgets[c.widgetId].label)); ok(has === (X.BARS[S].indexOf(p.area.k) >= 0), name + ': ' + p.area.k + ' ' + S + ' underline only where the bar has its button'); }); });
  { const now = Object.values(out.widgets).filter(w => /^Hub · Incident now · /.test(w.label) && w.uri === 'widgets/common/button/');
    ok(now.length === X.NOW.filter(n => n[1] !== 'page' || Object.values(out.pages).some(p => p.label === n[2])).length && now.every(w => { const l = w.config.functionConfig.linkParam; return l.linkType === 'PAGE' ? !!out.pages[l.value] : l.linkType === 'VIEW' && out.pages[l.value.split(',')[0]] && out.views[l.value.split(',')[1]]; }), name + ': Incident now buttons open real pages and views'); }
  // pages, sections, views
  const areaPages = X.AREAS.map(a => Object.values(out.pages).find(p => p.label === a.page));
  ok(areaPages.every(Boolean), name + ': every area has a page');
  ok(Object.values(out.pages).some(p => p.label === X.HOME.page), name + ': All of BEACON page');
  plan.forEach((p, i) => {
    const pg = areaPages[i], L = out.layouts[pg.layout.LARGE], M = out.layouts[pg.layout.MEDIUM];
    const sbw = out.widgets[Object.values(L.content)[0].widgetId];
    ok(sbw.uri === 'widgets/layout/sidebar/' && sbw.config.collapseSide === 'FIRST' && sbw.config.toggleBtn.visible && out.widgets[Object.values(out.layouts[sbw.layouts.FIRST.LARGE].content)[0].widgetId].uri === 'widgets/layout/column/', name + ': ' + p.area.k + ' tool list is in a sidebar that can be hidden');
    const sec = out.sections[Object.values(out.layouts[sbw.layouts.SECOND.LARGE].content).find(c => c.type === 'SECTION').sectionId];
    ok(sec.views.length === p.views.length && out.views[sec.defaultView].label === p.views.find(v => v.key === p.open).label, name + ': ' + p.area.k + ' has ' + p.views.length + ' tools');
    ok(Object.values(M.content).some(c => c.widgetId === sbw.id) && Object.values(out.layouts[pg.layout.SMALL].content).some(c => c.type === 'SECTION' && c.sectionId === sec.id), name + ': ' + p.area.k + ' iPad uses the same hideable sidebar; phone shows the same tools');
    ok(sec.views.every(v => out.views[v].icon && /<svg/.test(out.views[v].icon.svg)), name + ': ' + p.area.k + ' every tool has an icon');
    p.views.forEach((v, j) => {
      const vw = out.views[sec.views[j]], vl = out.layouts[vw.layout.LARGE], ws = Object.values(vl.content).map(c => out.widgets[c.widgetId]);
      ok(vw.label === v.label && vw.layout.SMALL === vw.layout.LARGE, name + ': view ' + v.key);
      if (v.kind === 'embed') ok(ws.length === 1 && ws[0].uri === 'widgets/common/embed/' && ws[0].config.embedType === 'url' && ws[0].config.expression === '<p>' + v.url.replace(/&/g, '&amp;') + '</p>', name + ': ' + v.key + ' is framed');
      else {
        const inner = ws.length === 1 && ws[0].uri === 'widgets/layout/column/' ? Object.values(out.layouts[ws[0].layouts.DEFAULT.LARGE].content).map(c => out.widgets[c.widgetId]) : [];
        ok(inner.length && inner[0].uri === 'widgets/common/text/' && inner.slice(1).every(b => b.uri === 'widgets/common/button/' && b.config.functionConfig.linkParam.openType === '_blank'), name + ': ' + v.key + ' is a new-tab card');
        ok(inner.length - 1 === (v.links || []).length, name + ': ' + v.key + ' buttons');
      }
    });
  });
  // menu
  const order = out.pageStructure.map(e => Object.keys(e)[0]);
  const lastFolder = Math.max(-1, ...order.map((p, i) => out.pages[p].type === 'FOLDER' && !m.ids['page:' + p] ? i : -1));
  ok(order.indexOf(m.ids['page:home']) === lastFolder + 1, name + ': new pages follow the guide folders');
  ok(order.filter(p => Object.values(m.ids).indexOf(p) >= 0).length === X.AREAS.length + 2, name + ': menu lists All of BEACON, Everything and each area once');
  // Everything (build 14): one section with every tool, labels unique, one list per area; every area sidebar starts with the tabs
  { const ev = Object.values(out.pages).find(p => p.label === X.ALL.page), sec = Object.values(out.sections).find(s => s.label === 'Hub · Everything');
    const total = X.plan(cat).reduce((n, p) => n + p.views.length, 0), labels = sec ? sec.views.map(v => out.views[v].label) : [];
    ok(ev && sec && sec.views.length === total && new Set(labels).size === labels.length, name + ': Everything holds all ' + total + ' tools with unique names');
    const lists = Object.values(out.widgets).filter(w => /^Hub · Everything · .* · list$/.test(w.label));
    ok(lists.length > 3 && lists.every(w => X.GROUPS.some(g => w.label === 'Hub · Everything · ' + g[1] + ' · list')) && lists.reduce((n, w) => n + w.config.data.views.length, 0) === total, name + ': Everything lists every tool once, grouped by kind');
    const sortSec = Object.values(out.sections).find(x => x.label === 'Hub · Everything · sort'), tog = Object.values(out.widgets).find(w => w.label === 'Hub · Everything · By kind | By area');
    const areaLists = Object.values(out.widgets).filter(w => / · area list$/.test(w.label));
    ok(sortSec && sortSec.views.length === 2 && tog && tog.config.data.section === sortSec.id && areaLists.reduce((n, w) => n + w.config.data.views.length, 0) === total, name + ': Everything sorts by kind or by area (toggle)');
    ok(labels.every(l => !Object.values(out.views).some(v => v.label === l && sec.views.indexOf(v.id) < 0)), name + ': Everything view names are unique in the whole app');
    const sideOf = l => Object.values(out.widgets).find(w => w.label === l);
    ok(X.AREAS.concat([{ page: 'Everything' }]).every(a => { const sw = sideOf('Hub · ' + a.page + ' · sidebar'); const Ls = sw && out.layouts[sw.layouts.DEFAULT.LARGE]; const f = Ls && out.widgets[Ls.content[Ls.order[0]].widgetId]; return f && f.uri === 'widgets/layout/fixed/' && / \| Everything$/.test(f.label); }), name + ': every side list starts with the area | Everything tabs');
    ok(Object.values(out.widgets).filter(w => w.label === 'Hub · tabs · Everything').every(w => w.config.functionConfig.linkParam.value === ev.id), name + ': the Everything tab opens the Everything page'); }
  if (full) {
    ok(Object.keys(X.REPLACED).every(p => out.pages[p].isVisible === false), name + ': the five replaced pages are off the menu');
    ok(out.pages.page_5.isVisible && out.pages.page_22.isVisible && out.pages.page_13.isDefault, name + ': SitReps, Update my lifeline and the home page are as before');
    const eoc = areaPages[X.AREAS.findIndex(a => a.k === 'eoc')], sbw = out.widgets[Object.values(out.layouts[eoc.layout.LARGE].content).find(c => c.type === 'WIDGET').widgetId], side = out.widgets[Object.values(out.layouts[sbw.layouts.FIRST.LARGE].content)[0].widgetId];
    const kids = Object.values(out.layouts[side.layouts.DEFAULT.LARGE].content).map(c => out.widgets[c.widgetId]);
    ok(kids.filter(k => k.uri === 'widgets/common/button/').map(k => k.config.functionConfig.linkParam.value).join() === 'page_5,page_16,page_22', name + ': EOC sidebar links SitReps, Checklists, Update my lifeline');
  }
  // rerun and removal
  const again = X.apply(out, cat, X.ids([out], cat), { at: 't' });
  ok(same(again, out), name + ': building twice gives the same config');
  ok(same(X.ids([out], cat), ids) && same(X.ids([cfg0, out], cat), ids), name + ': ids are stable');
  ok(same(X.strip(out), cfg0), name + ': removing the hub restores the original exactly');
  ok(X.summary(out, cat).current === true && X.summary(cfg0).built === false, name + ': summary');
  // a new catalog tool gets a new view; everything else keeps its id
  const cat2 = Object.assign({}, cat, { TOOLS: cat.TOOLS.concat([{ k: 'zznew', g: 'log', n: 'New Thing', ty: 'Dashboard', acc: 'group', who: ['em'], in: ['em'], b: [['Open', 'https://botetourt.maps.arcgis.com/apps/dashboards/' + 'a'.repeat(32)]], d: 'x' }]) });
  const ids2 = X.ids([out], cat2), out2 = X.apply(out, cat2, ids2, { at: 't' });
  ok(Object.keys(ids).every(k => ids2[k] === ids[k]), name + ': old ids kept when the catalog grows');
  ok(Object.values(ids).indexOf(ids2['view:log.zznew.0']) < 0 && out2.views[ids2['view:log.zznew.0']].label === 'New Thing', name + ': new tool gets its own view');
  ok(X.summary(out, cat2).current === false && X.summary(out2, cat2).current === true, name + ': a changed catalog shows as stale until rebuilt');
  ok(!X.lint(out2).filter(e => lint0.indexOf(e) < 0).length, name + ': still clean after the catalog grows');
  // a tool removed from the catalog leaves nothing behind
  const cat3 = Object.assign({}, cat, { TOOLS: cat.TOOLS.filter(t => t.k !== 'vol') }), out3 = X.apply(out, cat3, X.ids([out], cat3), { at: 't' });
  ok(!out3.views[ids['view:log.vol.0']] && !out3.widgets[ids['widget:log.vol.0']] && !X.lint(out3).filter(e => lint0.indexOf(e) < 0).length, name + ': removed tool is cleaned up');
  ok(same(X.strip(out3), cfg0), name + ': removal still exact after a catalog change');
  return out;
}

// the plan
const plan = X.plan(cat), all = plan.reduce((a, p) => a.concat(p.views), []);
ok(cat.TOOLS.every(t => t.k === 'emw' || all.some(v => v.tool === t.k)), 'every catalog tool is in the hub (except EM Operations itself)');
ok(new Set(all.map(v => v.key)).size === all.length, 'view keys are unique');
ok(all.every(v => v.kind !== 'embed' || /^https:\/\//.test(v.url)), 'framed addresses are https');
ok(!all.some(v => v.kind === 'embed' && X.kind(v.url) !== 'embed'), 'nothing unframeable is framed');
ok(X.kind('https://manager.everbridge.net') === 'link' && X.kind('https://app.mapnova.com/login') === 'link' && X.kind('https://fieldmaps.arcgis.app/?referenceContext=open&itemID=x') === 'link', 'Everbridge, MapNova and Field Maps open in a new tab');
ok(X.kind('https://botetourt.maps.arcgis.com/sharing/rest/content/items/' + 'a'.repeat(32) + '/resources/x.pdf') === 'file' && !all.some(v => /\.(pdf|png)$/.test(v.url || '')), 'files are not tools');
ok(X.embedUrl('https://survey123.arcgis.com/share/' + 'b'.repeat(32)) === 'https://survey123.arcgis.com/share/' + 'b'.repeat(32) + '?portalUrl=https://botetourt.maps.arcgis.com&embed=fullscreen', 'Survey123 forms fill the frame');
ok(all.find(v => v.tool === 'users').kind === 'link' && all.find(v => v.tool === 'eb').links.length === 2 && all.find(v => v.tool === 'acb').kind === 'info', 'Users page and Everbridge are cards; native apps are info cards');
ok(plan.find(p => p.area.k === 'inc').views.find(v => v.url === 'https://beacon-web.dmurray-5fa.workers.dev/?view=monitor').grp === 'more', 'Incident Monitor is under More views');
ok(plan.every(p => { const t = {}; return p.views.every(v => { if (v.kind !== 'embed' || v.grp === 'link') return true; const first = !t[v.tool]; t[v.tool] = 1; return first ? v.grp !== 'more' : v.grp === 'more'; }); }), 'each tool listed once, its other addresses under More views');
ok(plan.find(p => p.area.k === 'sit').views[0].tool === 'ow', 'Situation opens on Overwatch');
ok(Object.values(X.BARS).every(b => b.every(k => k === 'guide' || k === 'home' || X.AREAS.some(a => a.k === k && a.bar))), 'bar entries are real areas');
ok(X.AREAS.every(a => a.g.every(g => cat.AREAS.some(c => c[0] === g))) && cat.AREAS.every(c => X.AREAS.some(a => a.g.indexOf(c[0]) >= 0)), 'every catalog mission area belongs to a hub area');

plan.forEach(p => { ok(new Set(p.views.map(v => v.label)).size === p.views.length, p.area.k + ': view labels are unique (Experience Builder opens a view by its label)'); ok(p.views.find(v => v.key === p.open).kind === 'embed', p.area.k + ': opens on a tool that shows inside EM Operations'); });
ok(plan.find(p => p.area.k === 'sit').views.filter(v => /Staff map/.test(v.label)).map(v => v.label).join('|') === 'Critical Infrastructure · Staff map|Flood Watch · Staff map', 'second addresses carry their tool name');
ok(plan.every(p => p.views.every(v => !/[↳↗]/.test(v.label))), 'no arrows in tool names');
ok(plan.every(p => p.views.every((v, i) => i === 0 || X.GROUPS.findIndex(g => g[0] === p.views[i - 1].grp) <= X.GROUPS.findIndex(g => g[0] === v.grp))), 'tools listed group by group');
ok(plan.every(p => new Set(p.views.map(v => v.label)).size === p.views.length), 'tool names unique within each area');
ok(plan.find(p => p.area.k === 'da').open === 'dacmd.0' && plan.find(p => p.area.k === 'pio').open === 'pem.0' && plan.find(p => p.area.k === 'sit').open === 'ow.0', 'areas open on the right tool');
{ // live vs builder draft
  const live = sample(), dr = sample(); live.widgets.widget_30.config.embedCode = '<div style="color:red">guide</div>'; dr.widgets.widget_30.config.embedCode = "<div style=''>guide</div>"; dr.widgets.widget_extra = { id: 'widget_extra', uri: 'widgets/common/text/', config: {} };
  const d = X.diff(X.apply(live, cat, X.ids([live, dr], cat)), dr); ok(d.n === 2 && d.parts.widgets === 2 && d.unstyled === 1, 'diff ignores the hub and counts real differences');
  ok(X.diff(X.apply(live, cat, X.ids([live], cat)), live).n === 0, 'a config and its hub version do not differ');
}
suite('sample', sample(), true);
// refuses to guess when hub pieces exist with no record
const lost = X.apply(sample(), cat, X.ids([sample()], cat)); delete lost.attributes[X.KEY];
let threw = false; try { X.apply(lost, cat, X.ids([lost], cat)); } catch (e) { threw = /no record/.test(e.message); } ok(threw, 'will not build on top of unrecorded hub pieces');
// draft and published get the same ids even when one has more widgets than the other
const a = sample(), b = sample(); b.widgets.widget_7777 = { uri: 'widgets/common/text/', version: '1.22.0', label: 'later', config: {}, id: 'widget_7777' };
const shared = X.ids([a, b], cat); ok(Object.values(shared).indexOf('widget_7777') < 0 && !X.lint(X.apply(b, cat, shared)).filter(e => !/widget_7777/.test(e)).length, 'ids clear both configs');

if (process.argv[2]) { const real = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); const o = suite('real', real, false); console.log('real config: ' + Object.keys(real.widgets).length + ' → ' + Object.keys(o.widgets).length + ' widgets, ' + Object.keys(real.pages).length + ' → ' + Object.keys(o.pages).length + ' pages, +' + Math.round((JSON.stringify(o).length - JSON.stringify(real).length) / 1024) + ' KB'); }
// build 3 looks: a Column's spacing and padding sit on its layout, its panel colour on the widget
{
  const base = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8')) : sample();
  const cat = require('./catalog.js'), out = X.apply(base, cat, X.ids([base], cat));
  const cols = Object.values(out.widgets).filter(w => /^Hub · /.test(w.label) && w.uri === 'widgets/layout/column/');
  ok(cols.length > 20 && cols.every(w => { const L = out.layouts[w.layouts.DEFAULT.LARGE]; return L.setting && L.setting.padding && L.setting.padding.unit === 'px' && w.style && w.style.background; }), 'hub columns carry layout padding and a widget background');
}
// the weekly link check reads ops/hub-tools.json: it must match the hub
{
  const { hubTools } = await import('./make-hub-tools.mjs');
  const fs = await import('node:fs');
  const f = JSON.parse(fs.readFileSync(new URL('./hub-tools.json', import.meta.url)));
  const same = JSON.stringify(f.tools) === JSON.stringify(hubTools());
  ok(same, 'ops/hub-tools.json is current (run node ops/make-hub-tools.mjs after changing the catalog or the hub)');
}
console.log(bad ? bad + ' of ' + n + ' failed' : 'all ' + n + ' passed'); process.exit(bad ? 1 : 0);



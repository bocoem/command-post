/* COMMAND POST — service worker: lets every page open and show its last data with no connection.
   - App pages and code: network first, last copy when offline (so a deploy is picked up right away when online).
   - Maps, fonts and libraries from other sites: cached copy first.
   - ArcGIS reads (GET): network first, last copy when offline. Sign-in tokens are stripped from the stored key.
     Records with personal information (protected services, shelter registry) are never stored on the device.
   - Writes (POST) are never cached; the app's outbox handles them. */
var V = 'cp-v59', SHELL = 'cp-shell-' + V, DATA = 'cp-data-' + V, LIB = 'cp-lib-' + V;
var PRIVATE = /BOCO_Preplans_(Protected|Review|Intake)|BOCO_EM_Protected|BOCO_EMS_PatientCare|Shelter_Registry|Shelter_Checkouts|Reunification|oauth2|\/generateToken/i;
var PAGES = ['./', 'index.html', 'ops.html', 'mci.html', 'reunify.html', 'checkin.html', 'family.html', 'hotline.html', 'faq.html', 'commandboard.html', 'commandboard.webmanifest', 'cb_icon_180.png', 'cb_icon_192.png', 'cb_icon_512.png', 'cb.css', 'cb.js', 'calc.js', 'preplan.js', 'preplan.html', 'preplan.webmanifest', 'pp_icon_180.png', 'pp_icon_192.png', 'pp_icon_512.png', 'pb.css', 'pb.js', 'pb.data.js', 'pp_symbols.js', 'pp_symbols.css', 'preplan-review.html', 'contacts.html', 'ppr.js', 'ppe.js', 'ppr.css', 'hy.js', 'hy.css', 'hy.data.js', 'hyr.js', 'followups.html', 'fu.js', 'fu.css', 'fu.data.js', 'ops/followups.js', 'data.js', 'ui.js', 'forms.js', 'arc.js', 'config.js', 'sync.js', 'map.js', 'lib/jsQR.js', 'lib/qrcode.js?v=1.4.4', 'lib/leaflet/leaflet.js?v=1.9.4', 'lib/leaflet/leaflet.css?v=1.9.4', 'lib/leaflet/images/layers.png', 'lib/leaflet/images/layers-2x.png', 'lib/leaflet/images/marker-icon.png', 'lib/leaflet/images/marker-icon-2x.png', 'lib/leaflet/images/marker-shadow.png', 'app.css', 'seal.png', 'patch.png', 'icon.png', 'cp_lockup.png', 'manifest.webmanifest', 'usng.html', 'usng.webmanifest', 'usng_icon.png', 'mt_lockup.png', 'mt_header_phone.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(SHELL).then(function (c) { return Promise.all(PAGES.map(function (p) { return c.add(new Request(p, { cache: 'reload' })).catch(function () {}); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf(V) < 0; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});

function keyOf(req) { var u = new URL(req.url); u.searchParams.delete('token'); u.searchParams.delete('_'); return u.toString(); }
var SLOW_MS = 8000; // how long to wait for the site before using the saved copy of a page
function savedCopy(hit) { var h = new Headers(hit.headers); h.set('x-cp-offline', '1'); return hit.blob().then(function (b) { return new Response(b, { status: hit.status, statusText: hit.statusText, headers: h }); }); }
async function netFirst(req, cacheName, key) {
  var c = await caches.open(cacheName), shell = cacheName === SHELL;
  var find = async function () { return await c.match(key || req, { ignoreVary: true }) || (shell ? await c.match(stripQuery(req)) : null); };
  try {
    var r;
    if (shell) {
      // Own pages and code: always ask the server for a newer copy (GitHub Pages otherwise lets the browser reuse one for 10 minutes).
      // If the site is down, a saved copy is used instead: when it cannot be reached, when it answers with a server error,
      // and when it has not answered after a few seconds.
      var have = await find(), ask = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' });
      r = have ? await Promise.race([ask, new Promise(function (ok, no) { setTimeout(function () { no(new Error('slow')); }, SLOW_MS); })]) : await ask;
      if (have && r && r.status >= 500) return savedCopy(have);
    } else r = await fetch(req);
    if (r && r.ok) c.put(key || req, r.clone()).catch(function () {});
    return r;
  } catch (e) {
    var hit = await find();
    if (hit) return savedCopy(hit);
    throw e;
  }
}
function stripQuery(req) { var u = new URL(req.url); u.search = ''; return u.toString(); }
async function cacheFirst(req) {
  var c = await caches.open(LIB), hit = await c.match(req);
  if (hit) return hit;
  var r = await fetch(req); if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()).catch(function () {});
  return r;
}
var tileCount = 0;
self.addEventListener('fetch', function (e) {
  var req = e.request; if (req.method !== 'GET') return;
  var u = new URL(req.url);
  if (u.origin === self.location.origin) {
    if (/\/sw\.js$/.test(u.pathname)) return;
    // page navigations with ?incident=… etc. fall back to the stored page
    e.respondWith(netFirst(req, SHELL, req.mode === 'navigate' ? stripQuery(req) : null));
    return;
  }
  if (/unpkg\.com|fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/.test(u.host)) { e.respondWith(cacheFirst(req)); return; }
  if (/arcgis\.com|arcgisonline\.com/.test(u.host)) {
    if (PRIVATE.test(u.href)) return; // never store personal information on the device
    if (/\/tile\/|\/MapServer\/tile|basemaps/.test(u.href)) { // map tiles: keep a modest set for offline maps
      e.respondWith(caches.open(LIB + '-tiles').then(async function (c) {
        var hit = await c.match(req); if (hit) return hit;
        var r = await fetch(req); if (r && r.ok && tileCount++ < 3000) c.put(req, r.clone()).catch(function () {}); return r;
      }));
      return;
    }
    e.respondWith(netFirst(req, DATA, keyOf(req)));
  }
});

/* SORTED service worker: app shell works offline, data is never cached (always live from Supabase). */
const VERSION = 'sorted-v2';
const SHELL = [
  './', 'index.html', 'offline.html', 'manifest.webmanifest', 'config.js',
  'css/base.css', 'css/screens.css',
  'js/icons.js', 'js/core.js', 'js/ui.js', 'js/api.js', 'js/state.js', 'js/auth.js',
  'js/buyer-home.js', 'js/buyer-shop.js', 'js/buyer-cart.js', 'js/buyer-search.js', 'js/buyer-orders.js', 'js/buyer-services.js', 'js/buyer-profile.js',
  'js/seller-dash.js', 'js/seller-products.js', 'js/seller-orders.js', 'js/seller-services.js', 'js/app.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/favicon-32.png', 'icons/apple-touch-icon.png'
];
// the pinned supabase-js build; keep this URL identical to the <script> tag in index.html
const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js';
const STATIC = VERSION + '-static', MEDIA = VERSION + '-media', MAX_MEDIA = 120;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(STATIC);
    await Promise.all(SHELL.map((u) => cache.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    // saved as an opaque copy so the app can start offline even after a single visit
    try { await cache.put(LIB, await fetch(new Request(LIB, { mode: 'no-cors' }))); } catch (e) { /* cached on a later visit instead */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = [STATIC, MEDIA];
    for (const k of await caches.keys()) if (k.startsWith('sorted-') && !keep.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function trim(name, max) {
  const cache = await caches.open(name), keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

async function networkFirst(request, fallbackUrl) {
  const cache = await caches.open(STATIC);
  const cached = await cache.match(request, { ignoreSearch: true });
  const net = fetch(request);
  net.then((res) => { if (res && res.ok) cache.put(request, res.clone()); }, () => {});
  try {
    // with a saved copy on hand, do not wait more than 4 seconds for a stalled mobile connection
    return cached ? await Promise.race([net, new Promise((_, no) => setTimeout(() => no(new Error('slow network')), 4000))]) : await net;
  } catch (err) {
    if (cached) return cached;
    if (fallbackUrl) { const off = await cache.match(fallbackUrl); if (off) return off; }
    throw err;
  }
}

async function staleWhileRevalidate(request, name) {
  const cache = await caches.open(name), hit = await cache.match(request);
  const fresh = fetch(request).then((res) => { if (res && (res.ok || res.type === 'opaque')) { cache.put(request, res.clone()); trim(name, MAX_MEDIA); } return res; }).catch(() => hit);
  return hit || fresh;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (req.mode === 'navigate') return event.respondWith(networkFirst(req, 'offline.html'));
    return event.respondWith(networkFirst(req));
  }
  // fonts and the pinned supabase-js build never change: serve from cache, refresh in the background
  if (/(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(url.hostname) || (url.hostname === 'cdn.jsdelivr.net' && url.pathname.includes('/@supabase/'))) {
    return event.respondWith(staleWhileRevalidate(req, STATIC));
  }
  // public product / shop photos
  if (/\.supabase\.co$/.test(url.hostname) && url.pathname.includes('/storage/v1/object/public/')) {
    return event.respondWith(staleWhileRevalidate(req, MEDIA));
  }
  // everything else (auth, database, realtime) goes straight to the network
});

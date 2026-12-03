/* CLC service worker (v3.11)
   - makes the app installable (Android / Windows / macOS / Linux Chrome & Edge, iOS "Add to Home Screen") and lets the page shell open without a connection;
   - handles a click on a status notification (focus the open window and tell it which page to show, or open a new one);
   - NEVER touches another origin: Supabase (data, login) and Cloudflare R2 (photos) go straight to the network and nothing from them is stored in a cache.
   Updating: a new version of this file waits until the user taps "โหลดใหม่" in the page (message SKIP_WAITING), so an open session is never swapped under the user. */
const VERSION = '3.28.0';
const CACHE = 'clc-shell-' + VERSION;
const INDEX = './index.html';
const NAV_TIMEOUT = 4000; // ms: a slow / hanging connection falls back to the stored page instead of a blank screen
const SHELL = [
  './', INDEX, './supabase.js?v=20', './manifest.webmanifest',
  './vendor/supabase-js-2.119.2.umd.js',
  './vendor/fonts/noto-sans-thai-thai-wght-normal.woff2', './vendor/fonts/noto-sans-thai-latin-wght-normal.woff2',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/icon-32.png'
];
const IMMUTABLE = /\/(?:vendor|icons)\//;
const PAGE_ID = /^[a-z]{2,20}$/;

self.addEventListener('install', e => {
  // cache:'reload' = bypass the HTTP cache (GitHub Pages sends max-age=600), so a new version never stores a 10-minute-old page
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('clc-shell-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', e => { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });

async function pageNetworkFirst(event) {
  const cache = await caches.open(CACHE);
  const net = fetch(event.request).then(res => { if (res && res.ok && !res.redirected) cache.put(INDEX, res.clone()); return res; });
  try {
    return await Promise.race([net, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), NAV_TIMEOUT))]);
  } catch (err) {
    const hit = await cache.match(INDEX);
    if (hit) { event.waitUntil(net.catch(() => {})); return hit; }
    return net; // nothing stored yet: wait for the network
  }
}

async function assetCached(event) {
  const cache = await caches.open(CACHE), req = event.request, hit = await cache.match(req);
  const ok = res => res && res.ok && res.type === 'basic';
  if (hit && IMMUTABLE.test(new URL(req.url).pathname)) return hit;            // vendor / icons never change under the same name
  const net = fetch(req).then(res => { if (ok(res)) cache.put(req, res.clone()); return res; });
  if (hit) { event.waitUntil(net.catch(() => {})); return hit; }                 // stale-while-revalidate
  return net;
}

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;       // Supabase / R2 / anything else: not our business
  if (req.mode === 'navigate') e.respondWith(pageNetworkFirst(e));
  else e.respondWith(assetCached(e));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const d = e.notification.data || {}, page = PAGE_ID.test(String(d.page || '')) ? d.page : '';
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const c = all.find(x => x.url.startsWith(self.registration.scope)) || all[0];
    if (c) { if (c.focus) await c.focus(); c.postMessage({ type: 'clc-open', page }); return; }
    if (self.clients.openWindow) await self.clients.openWindow('./' + (page ? '?page=' + page : ''));
  })());
});

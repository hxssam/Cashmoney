/* Hossam Pro service worker: works offline after the first visit */
const V = 'hossam-pro-gold-v11';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'fonts/Inter-400.woff2', 'fonts/Inter-500.woff2', 'fonts/Inter-600.woff2', 'fonts/Inter-700.woff2', 'fonts/Inter-800.woff2'];
const LIVE_API = /@fawazahmed0|open\.er-api\.com|exchangerate-api\.com/;      // exchange rates always go to the network
const STATIC_CDN = /^(cdn\.tailwindcss\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)$/;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || LIVE_API.test(r.url)) return;
  const u = new URL(r.url);
  const isShellDoc = r.mode === 'navigate' || u.pathname.endsWith('index.html');
  if (u.origin === location.origin && isShellDoc) {         // the app page itself: force a real network round-trip (no-store — GitHub Pages' own HTTP cache can otherwise hand back an old copy), so a new version shows the moment you open it
    e.respondWith(fetch(r, { cache: 'no-store' }).then(res => { if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; })
                          .catch(() => caches.match(r, { ignoreSearch: true }).then(hit => hit || caches.match('index.html'))));
  } else if (u.origin === location.origin) {                // other app files: instant from cache, refreshed in background
    e.respondWith(caches.match(r, { ignoreSearch: true }).then(hit => {
      const net = fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; })
                          .catch(() => hit || caches.match('index.html'));
      return hit || net;
    }));
  } else if (STATIC_CDN.test(u.host)) {                     // Tailwind + fonts: cached after first load
    e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); return res; })));
  }
});

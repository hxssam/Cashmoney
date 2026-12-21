// Hossam Pro 2 service worker. Bump V on every release: the new worker precaches fresh copies, then takes over.
const V = 'hossam-pro2-v9';
const SHELL = ['./', 'index.html', 'css/app.css', 'vendor/motion.js',
  'js/main.js', 'js/core/data.js', 'js/core/util.js', 'js/core/store.js', 'js/core/calc.js', 'js/core/fx.js', 'js/core/cloud.js', 'js/core/security.js', 'js/core/currencies.js',
  'js/ui/icons.js', 'js/ui/kit.js', 'js/ui/common.js', 'js/ui/settings.js', 'js/ui/lock.js', 'js/ui/theme.js', 'js/ui/banknotes.js', 'js/ui/transfer.js', 'js/ui/welcome.js', 'js/core/safety.js', 'js/core/photos.js',
  'js/screens/home.js', 'js/screens/wallet.js', 'js/screens/work.js', 'js/screens/goals.js',
  'fonts/manrope-latin-wght-normal.woff2', 'fonts/manrope-latin-ext-wght-normal.woff2', 'fonts/manrope-cyrillic-wght-normal.woff2',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => Promise.all(SHELL.map(u => fetch(new Request(u, { cache: 'reload' })).then(r => r.ok && c.put(u, r)).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && (k.startsWith('hossam-pro2-') || k.startsWith('hossam-pro-gold'))).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // live FX APIs & anything cross-origin go straight to the network
  if (req.mode === 'navigate') {
    if (url.pathname.includes('/legacy/')) return; // the previous app has its own worker
    // instant open: serve the cached shell, refresh it in the background (a new worker version reloads the page when it differs)
    e.respondWith(caches.open(V).then(async c => {
      const hit = await c.match('index.html');
      const net = fetch(req, { cache: 'no-store' }).then(r => { if (r.ok) c.put('index.html', r.clone()); return r; }).catch(() => null);
      return hit || (await net) || Response.error();
    }));
    return;
  }
  // stale-while-revalidate for the app's own files
  e.respondWith(caches.open(V).then(async c => {
    const hit = await c.match(req, { ignoreSearch: true });
    const net = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});

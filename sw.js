// Hossam Pro 2 service worker. Bump V on every release: the new worker precaches fresh copies, then takes over.
const V = 'hossam-pro2-v15';
const SHELL = ['./', 'index.html', 'css/app.css', 'vendor/motion.js', 'vendor/firebase-app-compat.js', 'vendor/firebase-auth-compat.js', 'vendor/firebase-firestore-compat.js',
  'js/main.js', 'js/core/data.js', 'js/core/util.js', 'js/core/store.js', 'js/core/calc.js', 'js/core/fx.js', 'js/core/cloud.js', 'js/core/sync.js', 'js/core/security.js', 'js/core/currencies.js',
  'js/ui/icons.js', 'js/ui/kit.js', 'js/ui/common.js', 'js/ui/settings.js', 'js/ui/lock.js', 'js/ui/theme.js', 'js/ui/banknotes.js', 'js/ui/welcome.js', 'js/core/safety.js', 'js/core/box.js', 'js/ui/notes.js', 'js/ui/boxsheet.js', 'js/core/photos.js', 'js/core/achievements.js', 'js/core/xlsx.js', 'js/ui/excel.js', 'js/ui/island.js', 'js/ui/maintenance.js',
  'js/screens/home.js', 'js/screens/wallet.js', 'js/screens/work.js', 'js/screens/goals.js',
  'fonts/manrope-latin-wght-normal.woff2', 'fonts/manrope-latin-ext-wght-normal.woff2', 'fonts/manrope-cyrillic-wght-normal.woff2',
  'icons/logo-light.png', 'icons/logo-ink.png', 'icons/app-180.png', 'icons/app-192.png', 'icons/app-512.png'];
self.addEventListener('install', e => {
  // all-or-nothing: a new version is used only when every one of its files arrived
  e.waitUntil(caches.open(V).then(c => Promise.all(SHELL.map(u => fetch(new Request(u, { cache: 'reload' })).then(r => { if (!r.ok) throw new Error(u); return c.put(u, r); })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && (k.startsWith('hossam-pro2-') || k.startsWith('hossam-pro-gold'))).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // live FX APIs & anything cross-origin go straight to the network
  // every file comes from the same release, so old and new code never mix
  e.respondWith(caches.open(V).then(async c => {
    const nav = req.mode === 'navigate' && !url.pathname.includes('/legacy/');
    const hit = await c.match(nav ? 'index.html' : req, { ignoreSearch: true });
    return hit || fetch(req);
  }));
});

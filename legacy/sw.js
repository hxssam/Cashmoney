// The old copy is retired: remove its worker so every old link opens the one real app.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.registration.unregister().then(() => self.clients.matchAll({ type: 'window' })).then(cs => cs.forEach(c => c.navigate('../')))));

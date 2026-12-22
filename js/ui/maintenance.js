// Header actions: update exchange rates · reload the newest version and clear old cached files (never touches your data).
import { state, flushSave } from '../core/store.js';
import { syncRates } from '../core/fx.js';
import { toast, $ } from './kit.js';

export async function refreshApp() {
  toast('Checking for the newest version…');
  // never wipe the offline files unless the site really answers (sw.js is not in the cache, so this hits the network)
  try { const r = await fetch('sw.js?probe=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw 0; } catch (e) { return toast('No internet — nothing was cleared'); }
  flushSave();
  try {
    let urls = [];
    if (window.caches) for (const k of await caches.keys()) { const c = await caches.open(k); urls.push(...(await c.keys()).map(q => q.url)); }
    if ('serviceWorker' in navigator) await Promise.all((await navigator.serviceWorker.getRegistrations()).map(r => r.unregister()));
    if (window.caches) await Promise.all((await caches.keys()).map(k => caches.delete(k)));
    await Promise.all([...new Set(urls)].map(u => fetch(u, { cache: 'reload' }).catch(() => {})));
  } catch (e) {}
  location.reload();
}

export async function updateRates(btn) {
  if (btn.disabled) return;
  const ic = $('svg', btn); btn.disabled = true; ic.classList.add('spin');
  let res = { ok: false };
  try { res = await syncRates(); } catch (e) {}
  ic.classList.remove('spin'); btn.disabled = false;
  toast(res.ok ? `$1 = ${state.rates.usdRub} ₽ · rates updated` : 'No connection — rates unchanged');
}

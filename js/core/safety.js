// Data safety net: rolling snapshots + a second copy in IndexedDB + a request for "persistent" storage.
// Nothing here ever deletes the live data; it only keeps extra copies so a bad restore / sync can always be undone.
const SNAP_KEY = 'hossam_snaps', MAX = 6, DB = 'hossam_safe';
const now = () => Date.now();

export function readSnaps() { try { return JSON.parse(localStorage.getItem(SNAP_KEY) || '[]'); } catch (e) { return []; } }
function writeSnaps(a) {
  for (let n = a.length; n > 0; n--) { try { localStorage.setItem(SNAP_KEY, JSON.stringify(a.slice(-n))); return; } catch (e) {} }
}
export function snap(st, label) {
  try {
    if (!st) return;
    const a = readSnaps(), json = JSON.stringify(st);
    if (a.length && JSON.stringify(a[a.length - 1].s) === json) return;
    a.push({ t: now(), l: label, s: JSON.parse(json) });
    writeSnaps(a.slice(-MAX));
  } catch (e) {}
}
export function dailySnap(st) { const a = readSnaps(); if (!a.length || now() - a[a.length - 1].t > 20 * 3600e3) snap(st, 'daily'); }

// ---- IndexedDB mirror ----
function idb() { return new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
let mt = null;
export function mirror(st) {
  clearTimeout(mt);
  mt = setTimeout(async () => { try { const d = await idb(); d.transaction('kv', 'readwrite').objectStore('kv').put(JSON.stringify(st), 'state'); } catch (e) {} }, 1500);
}
export async function readMirror() {
  try { const d = await idb(); return await new Promise(res => { const q = d.transaction('kv').objectStore('kv').get('state'); q.onsuccess = () => { try { res(q.result ? JSON.parse(q.result) : null); } catch (e) { res(null); } }; q.onerror = () => res(null); }); } catch (e) { return null; }
}
export function askPersistent() { try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {} }

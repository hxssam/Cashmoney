// Personal banknote photos: stored locally AND synced through the same cloud document (merge by timestamp), so every place shows the same notes.
const PKEY = 'hossam_note_photos', TKEY = 'hossam_note_photos_t';
let P = null, T = null; const hooks = new Set();
const rd = k => { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch (e) { return {}; } };
const load = () => { if (!P) { P = rd(PKEY); T = rd(TKEY); let fix = false; Object.keys(P).forEach(d => { if (!T[d]) { T[d] = 1; fix = true; } }); if (fix) save(); } };
const save = () => { try { localStorage.setItem(PKEY, JSON.stringify(P)); localStorage.setItem(TKEY, JSON.stringify(T)); return true; } catch (e) { return false; } };
const ping = () => { try { dispatchEvent(new Event('notephotos')); } catch (e) {} };
export const photoOf = d => { load(); return P[d] || ''; };
export const hasPhoto = d => !!photoOf(d);
export function setPhoto(d, url, t) {
  load(); const had = P[d], tt = t || Date.now();
  if (url) P[d] = url; else delete P[d];
  T[d] = tt;
  if (!save()) { if (had) P[d] = had; else delete P[d]; return false; }
  ping(); if (!t) hooks.forEach(f => { try { f(); } catch (e) {} });
  return true;
}
export const onLocalPhotoChange = f => hooks.add(f);
/** everything we know, incl. deletions, as { d: {u,t} } */
export function exportPhotos() { load(); const o = {}; Object.keys(T).forEach(d => { o[d] = { u: P[d] || '', t: T[d] }; }); return o; }
/** merge the cloud's copy; returns true when the cloud is missing something newer that we hold */
export function mergePhotos(remote) {
  load(); remote = remote || {}; let push = false, changed = false;
  Object.keys(remote).forEach(d => {
    const r = remote[d]; if (!r || typeof r.t !== 'number') return;
    if (r.t > (T[d] || 0)) { setPhoto(d, r.u || null, r.t); changed = true; }
  });
  Object.keys(T).forEach(d => { if (T[d] > ((remote[d] && remote[d].t) || 0)) push = true; });
  return { changed, push };
}

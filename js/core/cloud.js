// Cloud sync (Firebase). One Firestore document per account: { state: "<json>", updatedAt }.
// Banknote photos travel inside that same `state` text (key notePhotos) — no extra document fields.
// Rules: silent when it works · never loops · never overwrites newer data with stale data.
import { state, replaceState, setHooks, normalizeState, DEFAULT_STATE } from './store.js';
import { exportPhotos, mergePhotos, onLocalPhotoChange } from './photos.js';
import { canon, hash, decide } from './sync.js';
import { snap } from './safety.js';

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyD-Ay_Gq_KsMIgIC3b-BEQN0ogfg-Dh_mo', authDomain: 'hossammoney-c2f28.firebaseapp.com', projectId: 'hossammoney-c2f28',
  storageBucket: 'hossammoney-c2f28.firebasestorage.app', messagingSenderId: '176271842484', appId: '1:176271842484:web:d3f62591a65869188e0be1'
};
const SKIP_KEY = 'hossam_cloud_skip', ACCT_KEY = 'hossam_cloud_acct', LINK_KEY = 'hossam_cloud_linked';
const BASE_KEY = 'hossam_sync_base', AT_KEY = 'hossam_changed_at';
const MAX_CHARS = 900000; // a Firestore document holds 1 MiB

export const cloud = { user: null, status: 'off', pending: false, error: '', listeners: new Set(), onConflict: null, toast: null };
const emit = () => cloud.listeners.forEach(f => { try { f(cloud); } catch (e) {} });

const read = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const write = (k, v) => { try { v === undefined ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
export const cloudSkipped = () => read(SKIP_KEY) === '1';
/** this phone has signed in before (and did not sign out) */
export const cloudKnown = () => read(ACCT_KEY) === '1';
export const setCloudSkipped = v => write(SKIP_KEY, v ? '1' : undefined);

// ── what is compared / sent: your data, not where you happen to be on screen ──
const LOCAL_KEYS = ['selectedMonth', 'selectedYear', 'hideBalance', 'ui', 'notePhotos'];
function coreOf(st) {
  const n = normalizeState(structuredClone(st)), pinnedMonth = (n.ui && n.ui.pinnedMonth) || '';
  LOCAL_KEYS.forEach(k => delete n[k]);
  n.ui = { pinnedMonth };
  return n;
}
const sigOf = st => hash(canon(coreOf(st)));
const photoSig = ph => canon(Object.fromEntries(Object.entries(ph).map(([d, v]) => [d, v.t])));

let uid = null, unsub = null, ready = false, loading = null, initP = null;
let base = null, lastKey = '', failedKey = '', pushTimer = null, asking = false, latest = null, warned = false, retryTimer = null;
const sent = new Set();
let seenSig = sigOf(state);

function loadBase(u) { try { const b = JSON.parse(read(BASE_KEY) || 'null'); return b && b.uid === u ? b.sig : null; } catch (e) { return null; } }
function setBase(sig) { base = sig; write(BASE_KEY, JSON.stringify({ uid, sig })); }

// Firebase keeps the signed-in user in IndexedDB (not localStorage), so we look there too — plus our own flag.
async function hasStoredAccount() {
  if (read(ACCT_KEY) === '1') return true;
  try { for (let i = 0; i < localStorage.length; i++) if (String(localStorage.key(i)).startsWith('firebase:authUser:')) return true; } catch (e) {}
  try { if (indexedDB.databases) { const dbs = await indexedDB.databases(); if (dbs.some(d => d.name === 'firebaseLocalStorageDb')) return true; } } catch (e) {}
  return false;
}
function loadScript(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
}
function loadFirebase() {
  if (window.firebase && firebase.firestore) return Promise.resolve();
  if (loading) return loading;
  loading = (async () => {
    await loadScript('vendor/firebase-app-compat.js');
    await Promise.all([loadScript('vendor/firebase-auth-compat.js'), loadScript('vendor/firebase-firestore-compat.js')]);
  })().catch(e => { loading = null; throw e; });
  return loading;
}
const docRef = () => firebase.firestore().collection('hossamProUsers').doc(uid);

// ── sending ──
function send(sig, photos, withPhotos, key) {
  const body = coreOf(state);
  if (withPhotos) body.notePhotos = photos;
  let text = JSON.stringify(body);
  if (text.length > MAX_CHARS) { delete body.notePhotos; text = JSON.stringify(body); withPhotos = false; }
  const forUid = uid;
  sent.add(sig);
  docRef().set({ state: text, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true }).then(() => {
    if (uid !== forUid) return;
    setBase(sig); failedKey = '';
    if (cloud.error) { cloud.error = ''; emit(); }
  }).catch(err => {
    if (uid !== forUid) return;
    sent.delete(sig);
    // numbers matter most: if the write with photos is refused, send the numbers alone (once)
    if (withPhotos && Object.keys(photos).length) return send(sig, photos, false, key);
    failedKey = key; lastKey = '';
    cloud.error = (err && err.code) || 'write failed'; emit();
    if (!warned) { warned = true; cloud.toast && cloud.toast('Cloud sync failed — your data is safe on this phone'); }
  });
}
export function cloudPush() {
  clearTimeout(pushTimer); pushTimer = null;
  if (!uid || !ready || !window.firebase) return;
  const sig = sigOf(state), photos = exportPhotos(), key = sig + '|' + photoSig(photos);
  if (key === lastKey || key === failedKey) return; // never send the same thing twice → no loops
  lastKey = key;
  send(sig, photos, true, key);
}
function queuePush() {
  clearTimeout(pushTimer);
  if (document.hidden) cloudPush(); else pushTimer = setTimeout(cloudPush, 400);
}
setHooks({
  afterFlush: () => {
    const sig = sigOf(state);
    if (sig === seenSig) return; // only screen position changed
    seenSig = sig; write(AT_KEY, String(Date.now()));
    queuePush();
  }
});
document.addEventListener('visibilitychange', () => { if (document.hidden && pushTimer) cloudPush(); });
onLocalPhotoChange(queuePush);

// ── receiving ──
function newerPhotos(a, b) {
  const o = Object.assign({}, a || {});
  Object.entries(b || {}).forEach(([d, v]) => { if (v && (!o[d] || v.t > o[d].t)) o[d] = v; });
  return o;
}
function pull(remote, label) {
  const next = structuredClone(remote);
  next.ui = Object.assign({}, state.ui, { pinnedMonth: (remote.ui && remote.ui.pinnedMonth) || '' });
  ['selectedMonth', 'selectedYear', 'hideBalance'].forEach(k => { next[k] = state[k]; });
  delete next.notePhotos;
  replaceState(next, label || 'before-cloud');
  seenSig = sigOf(state); lastKey = '';
}
const RUB = [5000, 2000, 1000, 500, 200, 100, 50];
export function summarize(st) {
  const n = v => Number(v) || 0;
  const cash = RUB.reduce((a, d) => a + d * n((st.rubNotes || {})[d]), 0);
  let shifts = 0; Object.values(st.months || {}).forEach(m => { shifts += Object.values((m && m.days) || {}).filter(v => n(v) > 0).length; });
  return { cash, bank: n((st.accounts || {}).bank), plus: n((st.accounts || {}).plus), fx: (st.foreignNotes || []).length, shifts, loans: (st.loans || []).length };
}

async function onServerData(data) {
  latest = data;
  if (asking) return;
  let remote = null;
  try { if (data && typeof data.state === 'string') remote = JSON.parse(data.state); } catch (e) {}
  if (!remote) { ready = true; write(LINK_KEY, '1'); cloudPush(); return; } // empty cloud: this phone seeds it

  const photos = mergePhotos(newerPhotos(data.photos, remote.notePhotos)); // photos: newest of each note wins
  const rSig = sigOf(remote), lSig = sigOf(state);
  let action = decide({
    local: lSig, remote: rSig, base, sent, linked: read(LINK_KEY) === '1',
    untouched: lSig === sigOf(structuredClone(DEFAULT_STATE)),
    localAt: +read(AT_KEY) || 0, remoteAt: data.updatedAt && data.updatedAt.toMillis ? data.updatedAt.toMillis() : 0
  });
  if (action === 'ask') {
    asking = true; cloud.pending = true; emit();
    let choice = null;
    try {
      const at = data.updatedAt && data.updatedAt.toDate ? data.updatedAt.toDate() : null;
      choice = cloud.onConflict ? await cloud.onConflict({ local: summarize(state), remote: summarize(remote), at }) : null;
    } catch (e) {}
    asking = false; cloud.pending = false; emit();
    if (!choice) return; // nothing is touched until you decide
    if (latest !== data) { try { remote = JSON.parse(latest.state); } catch (e) {} }
    action = choice === 'cloud' ? 'pull' : 'push';
  }
  write(LINK_KEY, '1'); ready = true;
  if (action === 'same') { setBase(lSig); if (photos.push) cloudPush(); return; }
  if (action === 'pull') { pull(remote); setBase(sigOf(state)); if (photos.push) cloudPush(); return; }
  if (base !== rSig && !sent.has(rSig)) snap(remote, 'cloud-copy'); // keep what we are about to replace
  cloudPush();
}

function startListening() {
  clearTimeout(retryTimer);
  if (unsub) unsub();
  unsub = docRef().onSnapshot({ includeMetadataChanges: true }, s => {
    // only trust what the SERVER confirmed: cached copies and our own unsent writes are ignored
    if (s.metadata && (s.metadata.fromCache || s.metadata.hasPendingWrites)) return;
    onServerData(s.exists ? s.data() : null).catch(e => console.error(e));
  }, err => {
    cloud.error = (err && err.code) || 'read failed'; emit();
    retryTimer = setTimeout(() => { if (uid) startListening(); }, 30000);
  });
}
function reset() {
  clearTimeout(pushTimer); clearTimeout(retryTimer); if (unsub) unsub();
  unsub = null; uid = null; ready = false; base = null; lastKey = ''; failedKey = ''; sent.clear(); cloud.error = '';
}

/** idempotent; call once after first paint */
export function cloudInit({ force = false } = {}) {
  if (initP) return initP;
  initP = (async () => {
    if (!force && !(await hasStoredAccount())) { cloud.status = 'off'; emit(); initP = null; return; }
    cloud.status = 'wait'; emit();
    try {
      await loadFirebase();
      if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
      firebase.firestore().enablePersistence({ synchronizeTabs: true }).catch(() => {});
      firebase.auth().onAuthStateChanged(user => {
        if (user) {
          if (uid !== user.uid) { reset(); uid = user.uid; base = loadBase(uid); cloud.user = user.email; cloud.status = 'on'; write(ACCT_KEY, '1'); startListening(); }
        } else { reset(); cloud.user = null; cloud.status = 'signedout'; }
        emit();
      });
    } catch (e) { initP = null; cloud.status = 'error'; emit(); }
  })();
  return initP;
}
// opened without internet: connect as soon as it is back
addEventListener('online', () => { if (cloud.status === 'error') cloudInit(); });
async function sdk() {
  await cloudInit({ force: true });
  if (!window.firebase || !firebase.apps.length) { initP = null; await cloudInit({ force: true }); }
}
export async function cloudSignIn(email, pw) { await sdk(); await firebase.auth().signInWithEmailAndPassword(email, pw); }
export async function cloudSignUp(email, pw) { await sdk(); await firebase.auth().createUserWithEmailAndPassword(email, pw); }
export async function cloudSignOut() {
  [ACCT_KEY, LINK_KEY, BASE_KEY].forEach(k => write(k));
  if (window.firebase && firebase.apps.length) await firebase.auth().signOut();
}
export const cloudSignedIn = () => !!uid;

// Cloud sync (Firebase) — same project + same Firestore document format as the legacy app, so both stay in sync.
// The 520 KB Firebase SDK is loaded lazily, only when it can matter (after first paint, and only if an account exists or the user opens sign-in).
import { state, replaceState, flushSave, setHooks } from './store.js';
import { exportPhotos, mergePhotos, onLocalPhotoChange } from './photos.js';

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyD-Ay_Gq_KsMIgIC3b-BEQN0ogfg-Dh_mo', authDomain: 'hossammoney-c2f28.firebaseapp.com', projectId: 'hossammoney-c2f28',
  storageBucket: 'hossammoney-c2f28.firebasestorage.app', messagingSenderId: '176271842484', appId: '1:176271842484:web:d3f62591a65869188e0be1'
};
const SKIP_KEY = 'hossam_cloud_skip';
const ACCT_KEY = 'hossam_cloud_acct', LINK_KEY = 'hossam_cloud_linked';
let cloudUid = null, cloudUnsub = null, cloudReady = false, loading = null, initP = null, lastPushed = '', asking = false;
export const cloud = { user: null, status: 'off', pending: false, listeners: new Set(), onConflict: null, toast: null };
const emit = () => cloud.listeners.forEach(f => { try { f(cloud); } catch (e) {} });

export const cloudSkipped = () => { try { return localStorage.getItem(SKIP_KEY) === '1'; } catch (e) { return false; } };
export const setCloudSkipped = v => { try { v ? localStorage.setItem(SKIP_KEY, '1') : localStorage.removeItem(SKIP_KEY); } catch (e) {} };
const flag = (k, v) => { try { v === undefined ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
const getFlag = k => { try { return localStorage.getItem(k) === '1'; } catch (e) { return false; } };
// Firebase 11 keeps the signed-in user in IndexedDB (not localStorage), so we look there too — plus our own flag.
async function hasStoredAccount() {
  if (getFlag(ACCT_KEY)) return true;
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
  })();
  return loading;
}

export function cloudPush() {
  if (!cloudUid || !cloudReady || !window.firebase) return;
  const json = JSON.stringify(state);
  if (json === lastPushed) return;
  lastPushed = json;
  firebase.firestore().collection('hossamProUsers').doc(cloudUid).set({ state: json, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true }).catch(() => {});
}
setHooks({ afterFlush: cloudPush });
export function pushPhotos() {
  if (!cloudUid || !cloudReady || !window.firebase) return;
  const ph = exportPhotos(); if (!Object.keys(ph).length) return;
  firebase.firestore().collection('hossamProUsers').doc(cloudUid).set({ photos: ph, photosAt: Date.now() }, { merge: true }).catch(() => { cloud.toast && cloud.toast('Photos could not sync'); });
}
onLocalPhotoChange(pushPhotos);
const syncPhotos = data => { try { const r = mergePhotos(data && data.photos); if (r.push) pushPhotos(); } catch (e) {} };

function applyIncoming(raw) {
  try {
    const incoming = JSON.parse(raw);
    if (JSON.stringify(incoming) === JSON.stringify(state)) return;
    lastPushed = raw;
    replaceState(incoming, 'before-cloud');
    cloud.toast && cloud.toast('Synced from your other device');
  } catch (e) { /* ignore a corrupt snapshot */ }
}
const RUB = [5000, 2000, 1000, 500, 200, 100, 50];
export function summarize(st) {
  const n = v => Number(v) || 0;
  const cash = RUB.reduce((a, d) => a + d * n((st.rubNotes || {})[d]), 0);
  let shifts = 0; Object.values(st.months || {}).forEach(m => { shifts += Object.values((m && m.days) || {}).filter(v => n(v) > 0).length; });
  return { cash, bank: n((st.accounts || {}).bank), plus: n((st.accounts || {}).plus), fx: (st.foreignNotes || []).length, shifts, loans: (st.loans || []).length };
}
const sameState = raw => { try { return JSON.stringify(JSON.parse(raw)) === JSON.stringify(state); } catch (e) { return false; } };
function startListening(uid) {
  if (cloudUnsub) cloudUnsub();
  const docRef = firebase.firestore().collection('hossamProUsers').doc(uid);
  cloudUnsub = docRef.onSnapshot(async snap => {
    if (!snap.exists) { cloudReady = true; flag(LINK_KEY, '1'); cloudPush(); syncPhotos(null); return; } // first device: seed the cloud with local data
    const data = snap.data();
    if (!data || typeof data.state !== 'string') { cloudReady = true; flag(LINK_KEY, '1'); cloudPush(); syncPhotos(data); return; }
    // First time this device meets this cloud copy and they differ: never overwrite silently — ask.
    if (!getFlag(LINK_KEY) && !sameState(data.state)) {
      if (asking) return; asking = true; cloud.pending = true; emit();
      let choice = 'cloud';
      try {
        const at = data.updatedAt && data.updatedAt.toDate ? data.updatedAt.toDate() : null;
        if (cloud.onConflict) choice = await cloud.onConflict({ local: summarize(state), remote: summarize(JSON.parse(data.state)), at });
      } catch (e) { choice = null; }
      asking = false;
      if (choice === 'cloud') { flag(LINK_KEY, '1'); cloudReady = true; cloud.pending = false; applyIncoming(data.state); syncPhotos(data); }
      else if (choice === 'local') { flag(LINK_KEY, '1'); cloudReady = true; cloud.pending = false; lastPushed = ''; cloudPush(); syncPhotos(data); cloud.toast && cloud.toast('This device is now the master copy'); }
      emit(); return;
    }
    flag(LINK_KEY, '1'); cloudReady = true; cloud.pending = false;
    applyIncoming(data.state); syncPhotos(data);
  }, () => {});
}

/** idempotent; call once after first paint */
export function cloudInit({ force = false } = {}) {
  if (initP) return initP;
  initP = (async () => {
    if (!force && !(await hasStoredAccount())) { cloud.status = 'off'; emit(); initP = null; return; }
    try {
      await loadFirebase();
      if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
      firebase.firestore().enablePersistence({ synchronizeTabs: true }).catch(() => {});
      firebase.auth().onAuthStateChanged(user => {
        if (user) { cloudUid = user.uid; cloud.user = user.email; cloud.status = 'on'; flag(ACCT_KEY, '1'); startListening(user.uid); }
        else { cloudUid = null; cloudReady = false; cloud.user = null; cloud.status = 'off'; }
        emit();
      });
    } catch (e) { initP = null; cloud.status = 'error'; emit(); }
  })();
  return initP;
}
async function ready() {
  await cloudInit({ force: true });
  if (!window.firebase || !firebase.apps.length) { initP = null; await cloudInit({ force: true }); }
}
export async function cloudSignIn(email, pw) { await ready(); await firebase.auth().signInWithEmailAndPassword(email, pw); }
export async function cloudSignUp(email, pw) { await ready(); await firebase.auth().createUserWithEmailAndPassword(email, pw); }
export async function cloudSignOut() { flag(ACCT_KEY); flag(LINK_KEY); if (window.firebase && firebase.apps.length) await firebase.auth().signOut(); }
export const cloudSignedIn = () => !!cloudUid;

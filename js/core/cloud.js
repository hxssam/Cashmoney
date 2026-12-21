// Cloud sync (Firebase) — same project + same Firestore document format as the legacy app, so both stay in sync.
// The 520 KB Firebase SDK is loaded lazily, only when it can matter (after first paint, and only if an account exists or the user opens sign-in).
import { state, replaceState, flushSave, setHooks } from './store.js';

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyD-Ay_Gq_KsMIgIC3b-BEQN0ogfg-Dh_mo', authDomain: 'hossammoney-c2f28.firebaseapp.com', projectId: 'hossammoney-c2f28',
  storageBucket: 'hossammoney-c2f28.firebasestorage.app', messagingSenderId: '176271842484', appId: '1:176271842484:web:d3f62591a65869188e0be1'
};
const SKIP_KEY = 'hossam_cloud_skip';
let cloudUid = null, cloudUnsub = null, cloudReady = false, loading = null, inited = false, lastPushed = '';
export const cloud = { user: null, status: 'off', listeners: new Set() };
const emit = () => cloud.listeners.forEach(f => { try { f(cloud); } catch (e) {} });

export const cloudSkipped = () => { try { return localStorage.getItem(SKIP_KEY) === '1'; } catch (e) { return false; } };
export const setCloudSkipped = v => { try { v ? localStorage.setItem(SKIP_KEY, '1') : localStorage.removeItem(SKIP_KEY); } catch (e) {} };
const hasStoredAccount = () => { try { for (let i = 0; i < localStorage.length; i++) if (String(localStorage.key(i)).startsWith('firebase:authUser:')) return true; } catch (e) {} return false; };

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
  firebase.firestore().collection('hossamProUsers').doc(cloudUid).set({ state: json, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }).catch(() => {});
}
setHooks({ afterFlush: cloudPush });

function applyIncoming(raw) {
  try {
    const incoming = JSON.parse(raw);
    if (JSON.stringify(incoming) === JSON.stringify(state)) return;
    lastPushed = raw;
    replaceState(incoming);
    cloud.toast && cloud.toast('Synced from your other device');
  } catch (e) { /* ignore a corrupt snapshot */ }
}
function startListening(uid) {
  if (cloudUnsub) cloudUnsub();
  const docRef = firebase.firestore().collection('hossamProUsers').doc(uid);
  cloudUnsub = docRef.onSnapshot(snap => {
    if (!snap.exists) { cloudReady = true; cloudPush(); return; } // first device: seed the cloud with local data
    const data = snap.data();
    cloudReady = true;
    if (data && typeof data.state === 'string') applyIncoming(data.state);
  }, () => {});
}

/** idempotent; call once after first paint */
export async function cloudInit({ force = false } = {}) {
  if (inited) return;
  if (!force && !hasStoredAccount()) { cloud.status = 'off'; emit(); return; }
  inited = true;
  try {
    await loadFirebase();
    firebase.initializeApp(FIREBASE_CONFIG);
    firebase.firestore().enablePersistence({ synchronizeTabs: true }).catch(() => {});
    firebase.auth().onAuthStateChanged(user => {
      if (user) { cloudUid = user.uid; cloud.user = user.email; cloud.status = 'on'; startListening(user.uid); }
      else { cloudUid = null; cloudReady = false; cloud.user = null; cloud.status = 'off'; }
      emit();
    });
  } catch (e) { inited = false; cloud.status = 'error'; emit(); }
}
export async function cloudSignIn(email, pw) {
  await cloudInit({ force: true });
  await firebase.auth().signInWithEmailAndPassword(email, pw);
}
export async function cloudSignUp(email, pw) {
  await cloudInit({ force: true });
  await firebase.auth().createUserWithEmailAndPassword(email, pw);
}
export async function cloudSignOut() { if (window.firebase) await firebase.auth().signOut(); }
export const cloudSignedIn = () => !!cloudUid;

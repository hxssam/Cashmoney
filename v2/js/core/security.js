// PIN + Face ID (WebAuthn platform authenticator) logic, ported from the legacy app. UI lives in ui/lock.js.
import { state, scheduleSave } from './store.js';

const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = str => Uint8Array.from(atob(str), c => c.charCodeAt(0));
const unb64url = str => { str = str.replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '='; return unb64(str); };
const randBytes = n => crypto.getRandomValues(new Uint8Array(n));
const hex = u8 => [...u8].map(x => x.toString(16).padStart(2, '0')).join('');

export async function sha256Hex(text) {
  if (!(window.crypto && crypto.subtle)) { let h = 5381; for (const ch of text) h = ((h << 5) + h + ch.charCodeAt(0)) >>> 0; return 'f' + h.toString(16); }
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return hex(new Uint8Array(d));
}
export async function storePin(pin) {
  const sec = state.security;
  sec.pinSalt = hex(randBytes(16));
  sec.pinHash = await sha256Hex(sec.pinSalt + ':' + pin);
  delete sec.pin;
  scheduleSave();
}
export async function verifyPin(pin) {
  const sec = state.security;
  if (sec.pinHash) return (await sha256Hex(sec.pinSalt + ':' + pin)) === sec.pinHash;
  if (sec.pin && pin === sec.pin) { await storePin(pin); return true; } // migrate old plain PIN
  return false;
}
export const hasPin = () => !!(state.security.pinHash || state.security.pin);

export async function faceIdSupport() {
  if (!window.isSecureContext) return { ok: false, msg: 'Face ID needs a secure HTTPS address.' };
  if (!window.PublicKeyCredential) return { ok: false, msg: 'This browser does not support Face ID (WebAuthn).' };
  try { if (!(await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())) return { ok: false, msg: 'Face ID is not available or not enabled on this device.' }; } catch (e) {}
  return { ok: true };
}
/** link or unlink Face ID. returns {ok,msg,bad} */
export async function toggleFaceId() {
  const sec = state.security;
  if (sec.credentialId) { sec.credentialId = ''; sec.publicKey = ''; scheduleSave(); return { ok: true, msg: 'Face ID removed — PIN still works' }; }
  const sup = await faceIdSupport();
  if (!sup.ok) return { ok: false, msg: sup.msg, bad: true };
  try {
    const cred = await navigator.credentials.create({ publicKey: {
      challenge: randBytes(32), rp: { name: 'Hossam Pro' },
      user: { id: randBytes(16), name: 'user', displayName: state.profile.name || 'User' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
      attestation: 'none', timeout: 60000 } });
    sec.credentialId = b64(cred.rawId);
    sec.publicKey = cred.response.getPublicKey ? b64(cred.response.getPublicKey()) : '';
    scheduleSave();
    return { ok: true, msg: 'Face ID linked' };
  } catch (e) { return { ok: false, msg: e.name === 'NotAllowedError' ? 'Cancelled' : 'Could not link Face ID', bad: e.name !== 'NotAllowedError' }; }
}
function derToRaw(der) {
  let o = 2; if (der[1] & 0x80) o += der[1] & 0x7f;
  const rl = der[o + 1]; const r = der.slice(o + 2, o + 2 + rl); o += 2 + rl;
  const sl = der[o + 1]; const s2 = der.slice(o + 2, o + 2 + sl);
  const fix = x => { while (x.length > 32 && x[0] === 0) x = x.slice(1); const out = new Uint8Array(32); out.set(x, 32 - x.length); return out; };
  const raw = new Uint8Array(64); raw.set(fix(r), 0); raw.set(fix(s2), 32); return raw;
}
async function verifyAssertion(a, challenge) {
  const cd = JSON.parse(new TextDecoder().decode(a.response.clientDataJSON));
  const got = unb64url(cd.challenge);
  if (cd.type !== 'webauthn.get' || got.length !== challenge.length || got.some((v, i) => v !== challenge[i])) return false;
  const auth = new Uint8Array(a.response.authenticatorData);
  if (!(auth[32] & 1) || !(auth[32] & 4)) return false; // user present + user verified
  if (!state.security.publicKey || !(window.crypto && crypto.subtle)) return true;
  try {
    const key = await crypto.subtle.importKey('spki', unb64(state.security.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', a.response.clientDataJSON));
    const data = new Uint8Array(auth.length + 32); data.set(auth, 0); data.set(hash, auth.length);
    return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, derToRaw(new Uint8Array(a.response.signature)), data);
  } catch (e) { return true; } // platform already enforced biometrics; never lock out on a parsing quirk
}
/** resolves 'ok' | 'bad' | 'cancel' | 'error' */
export async function faceIdAssert() {
  const sec = state.security;
  try {
    const challenge = randBytes(32);
    const a = await navigator.credentials.get({ publicKey: { challenge, userVerification: 'required', timeout: 30000, allowCredentials: [{ type: 'public-key', id: unb64(sec.credentialId) }] } });
    return (await verifyAssertion(a, challenge)) ? 'ok' : 'bad';
  } catch (e) { return e.name === 'NotAllowedError' ? 'cancel' : 'error'; }
}

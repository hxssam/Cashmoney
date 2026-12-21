// Pure sync decisions (no DOM, no Firebase) so they can be tested on their own.

/** stable text form of any JSON value: key order never matters */
export function canon(v) {
  if (Array.isArray(v)) return '[' + v.map(x => canon(x === undefined ? null : x)).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
/** short fingerprint (FNV-1a, two seeds) */
export function hash(s) {
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ c, 2246822519); }
  return (a >>> 0).toString(16) + '-' + (b >>> 0).toString(16) + '-' + s.length;
}
/**
 * Three-way decision. local / remote / base are fingerprints (base = last state both sides agreed on).
 * returns 'same' | 'pull' (take cloud) | 'push' (send ours) | 'ask'
 */
export function decide({ local, remote, base, sent, linked, untouched, localAt, remoteAt }) {
  if (local === remote) return 'same';
  if (sent && sent.has(remote)) return 'push';          // our own older write coming back
  if (base) {
    if (local === base) return 'pull';                  // only the cloud changed
    if (remote === base) return 'push';                 // only this phone changed
    return (localAt || 0) > (remoteAt || 0) ? 'push' : 'pull'; // both changed: newest wins (loser is kept in Previous versions)
  }
  if (linked || untouched) return 'pull';
  return 'ask';
}

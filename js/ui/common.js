import { state } from '../core/store.js';
import { esc } from '../core/util.js';
import { sheet, el, $ } from './kit.js';

export const mask = t => (state.hideBalance ? '••••••' : t);
export const maskShort = t => (state.hideBalance ? '••••' : t);

export function initials(name) {
  const s = String(name || '').trim();
  if (!s) return 'H';
  const parts = s.split(/\s+/).slice(0, 2);
  return parts.map(p => [...p][0]).join('').toUpperCase();
}
/** avatar markup at a given pixel size */
export function avatarHtml(size, extra = '') {
  const p = state.profile, ring = p.ringClass || 'ring-gold';
  const inner = p.avatar ? `<img alt="" src="${p.avatar.replace(/"/g, '&quot;')}" draggable="false">` : `<span style="font-size:${Math.round(size * .38)}px">${esc(initials(p.name))}</span>`;
  return `<span class="avatar ${ring}" style="width:${size}px;height:${size}px;${extra}">${inner}</span>`;
}

/** colored donut segments: parts = [v1,v2,v3] on circles[i] */
export function setRing(circles, parts, r = 52) {
  const C = 2 * Math.PI * r, total = parts.reduce((a, v) => a + Math.max(0, v), 0), gap = 6;
  let acc = 0;
  circles.forEach((c, i) => {
    const v = Math.max(0, parts[i] || 0);
    const frac = total > 0 ? v / total : 0;
    const len = Math.max(0, frac * C - (frac > 0 && frac < 1 ? gap : 0));
    c.style.strokeDasharray = `${len} ${C - len}`;
    c.style.strokeDashoffset = `${-acc}`;
    acc += frac * C;
  });
}

/** promise-based confirm in a small sheet */
export function confirmBox({ title, msg, ok = 'Confirm', danger = false }) {
  return new Promise(res => {
    const body = el(`<div style="display:grid;gap:16px"><p style="color:var(--ink2);font-size:14.5px;line-height:1.5">${esc(msg || '')}</p><div class="grid2"><button class="btn" data-x="0">Cancel</button><button class="btn ${danger ? 'danger' : 'pri'}" data-x="1">${esc(ok)}</button></div></div>`);
    let done = false;
    const sh = sheet({ title, body, onClose: () => { if (!done) { done = true; res(false); } } });
    body.addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (!b) return; done = true; res(b.dataset.x === '1'); sh.close(); });
  });
}

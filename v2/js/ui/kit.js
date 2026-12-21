// Tiny UI toolkit: DOM helpers, motion helpers, toast, bottom sheets, segmented controls, press-and-hold.
import { animate, spring } from '../../vendor/motion.js';
import { icon } from './icons.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── motion ──
export const SPRING = { type: spring, stiffness: 320, damping: 26, mass: 1 };
export const SOFT = { type: spring, stiffness: 180, damping: 22 };
export function anim(node, kf, opts = {}) {
  if (!node) return { finished: Promise.resolve() };
  if (reduced) { opts = { ...opts, duration: 0.01, type: undefined }; }
  try { return animate(node, kf, opts); } catch (e) { return { finished: Promise.resolve() }; }
}
/** staggered entrance for a screen's blocks */
export function enter(root) {
  if (reduced) return;
  const items = [...root.querySelectorAll(':scope > .rise, :scope > * > .rise')].slice(0, 14);
  items.forEach((n, i) => {
    anim(n, { opacity: [0, 1], transform: ['translate3d(0,18px,0) scale(.985)', 'translate3d(0,0,0) scale(1)'] }, { duration: .55, delay: .03 + i * .045, ease: [.22, 1, .36, 1] });
  });
}
const counters = new WeakMap();
/** count a number up/down smoothly; `fmtFn` renders it. Respects reduced motion & hidden balance. */
export function countTo(node, to, fmtFn, after) {
  if (!node) return;
  const prev = counters.get(node) || { v: 0, raf: 0, init: false };
  cancelAnimationFrame(prev.raf);
  const from = prev.init ? prev.v : 0;
  if (reduced || from === to || Math.abs(to - from) < 0.5) { node.textContent = fmtFn(to); prev.v = to; prev.init = true; counters.set(node, prev); after && after(); return; }
  const t0 = performance.now(), dur = prev.init ? 520 : 900;
  const tick = now => {
    const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 4);
    const val = from + (to - from) * e;
    node.textContent = fmtFn(p === 1 ? to : val);
    prev.v = p === 1 ? to : val;
    after && after();
    if (p < 1) prev.raf = requestAnimationFrame(tick);
  };
  prev.init = true; counters.set(node, prev); prev.raf = requestAnimationFrame(tick);
}
/** shrink a text node's font until it fits its box (no overflow, ever) */
export function fit(node, min = .55) {
  if (!node) return;
  const base = +node.dataset.fs || (node.dataset.fs = parseFloat(getComputedStyle(node).fontSize));
  node.style.fontSize = base + 'px';
  const cw = node.clientWidth, sw = node.scrollWidth;
  if (cw && sw > cw) node.style.fontSize = Math.max(base * min, base * (cw / sw) * .98) + 'px';
}
export function shake(node) { if (!node) return; node.classList.remove('shake'); void node.offsetWidth; node.classList.add('shake'); }

// ── toast ──
export function toast(msg) {
  const host = $('#toasts'); if (!host) return;
  const t = el(`<div class="toast"></div>`); t.textContent = msg; host.appendChild(t);
  anim(t, { opacity: [0, 1], transform: ['translateY(14px) scale(.94)', 'translateY(0) scale(1)'] }, SPRING);
  setTimeout(() => { anim(t, { opacity: [1, 0], transform: ['translateY(0)', 'translateY(8px)'] }, { duration: .25 }).finished.then(() => t.remove()); }, 2300);
}

// ── segmented control with a spring lens ──
export function segmented(root, items, onPick, initial = 0) {
  root.classList.add('seg');
  root.innerHTML = '<span class="lens"></span>' + items.map((t, i) => `<button type="button" data-i="${i}">${t}</button>`).join('');
  const lens = $('.lens', root), btns = $$('button', root);
  let cur = -1;
  const place = (i, instant) => {
    const b = btns[i]; if (!b || !root.clientWidth) return;
    const x = b.offsetLeft - 4, w = b.offsetWidth;
    lens.style.width = w + 'px';
    if (instant || cur < 0) lens.style.transform = `translateX(${x}px)`; else anim(lens, { transform: `translateX(${x}px)` }, SPRING);
  };
  const set = (i, silent, instant) => { btns.forEach((b, k) => b.classList.toggle('on', k === i)); place(i, instant); const changed = cur !== i; cur = i; if (!silent && changed) onPick(i); };
  root.addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) set(+b.dataset.i); });
  const ro = new ResizeObserver(() => place(cur, true)); ro.observe(root);
  set(initial, true, true);
  return { set: (i, silent) => set(i, silent), get: () => cur, refresh: () => place(cur, true) };
}

// ── hold-to-repeat press (steppers) ──
export function press(node, fn) {
  let t1 = 0, t2 = 0;
  const stop = () => { clearTimeout(t1); clearInterval(t2); };
  node.addEventListener('pointerdown', e => {
    e.preventDefault(); fn();
    t1 = setTimeout(() => { t2 = setInterval(fn, 85); }, 420);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => node.addEventListener(ev, stop));
  node.addEventListener('contextmenu', e => e.preventDefault());
}

// ── bottom sheet (spring in, drag to dismiss) ──
let sheetCount = 0;
export function sheet({ title, body, full, onClose, actions }) {
  const back = el('<div class="sheet-back"></div>');
  const sh = el(`<section class="sheet${full ? ' full' : ''}" role="dialog" aria-modal="true"><div class="grab"></div><div class="sh-hd"><h3></h3><button class="ib" aria-label="Close">${icon('x')}</button></div><div class="sh-bd"></div></section>`);
  $('h3', sh).textContent = title || '';
  const bd = $('.sh-bd', sh);
  if (typeof body === 'string') bd.innerHTML = body; else if (body) bd.appendChild(body);
  document.body.append(back, sh);
  document.body.classList.add('sheet-open'); sheetCount++;
  anim(back, { opacity: [0, 1] }, { duration: .3 });
  anim(sh, { transform: ['translateY(100%)', 'translateY(0%)'] }, { type: spring, stiffness: 260, damping: 30 });
  let closing = false;
  const close = () => {
    if (closing) return; closing = true;
    anim(back, { opacity: [1, 0] }, { duration: .25 });
    anim(sh, { transform: [sh.style.transform || 'translateY(0%)', 'translateY(105%)'] }, { duration: .28, ease: [.4, 0, .9, .4] }).finished.then(() => {
      back.remove(); sh.remove(); if (--sheetCount <= 0) { sheetCount = 0; document.body.classList.remove('sheet-open'); } onClose && onClose();
    });
  };
  back.addEventListener('click', close);
  $('.sh-hd .ib', sh).addEventListener('click', close);
  // drag the grabber down to dismiss
  const grab = $('.grab', sh); let sy = 0, dy = 0, drag = false;
  grab.addEventListener('pointerdown', e => { drag = true; sy = e.clientY; dy = 0; grab.setPointerCapture(e.pointerId); });
  grab.addEventListener('pointermove', e => { if (!drag) return; dy = Math.max(0, e.clientY - sy); sh.style.transform = `translateY(${dy}px)`; });
  const end = () => { if (!drag) return; drag = false; if (dy > 110) close(); else { anim(sh, { transform: [`translateY(${dy}px)`, 'translateY(0px)'] }, SPRING); sh.style.transform = ''; } };
  grab.addEventListener('pointerup', end); grab.addEventListener('pointercancel', end);
  return { el: sh, body: bd, close };
}

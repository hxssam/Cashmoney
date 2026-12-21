// Lock screen: PIN pad, Face ID, cooldown after 5 wrong tries, auto-lock when the app goes to the background.
import { state } from '../core/store.js';
import { verifyPin, faceIdAssert } from '../core/security.js';
import { icon } from './icons.js';
import { $, $$, el, anim, shake, SPRING } from './kit.js';
import { avatarHtml } from './common.js';

let node, pin = '', fails = 0, lockedUntil = 0, cool = 0, faceBusy = false, hiddenAt = 0, mode = 'pin', open = false;

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'face', '0', 'del'];
function build() {
  node = el(`<div id="lock" hidden><div class="bg"><i></i><i></i><i></i></div>
    <div data-av></div><div style="text-align:center"><div class="eyebrow">Hossam Pro</div><div data-welcome style="font-size:24px;font-weight:800;letter-spacing:-.03em;margin-top:6px" dir="auto"></div></div>
    <div class="dots" data-dots><i></i><i></i><i></i><i></i></div>
    <div class="hint" data-status style="min-height:18px"></div>
    <div class="pad3" data-pad>${KEYS.map(k => k === 'face' ? `<button data-k="face" aria-label="Face ID">${icon('face')}</button>` : k === 'del' ? `<button class="ghost" data-k="del" aria-label="Delete">${icon('backspace')}</button>` : `<button data-k="${k}" class="num">${k}</button>`).join('')}</div>
    <button class="btn" data-facebig hidden style="height:64px;padding:0 28px">${icon('face')}<span>Unlock with Face ID</span></button>
    <button class="btn sm" data-usepin hidden>Use PIN instead</button></div>`);
  document.body.appendChild(node);
  node.addEventListener('click', e => {
    const k = e.target.closest('[data-k]');
    if (k) { const v = k.dataset.k; if (v === 'face') faceUnlock(false); else if (v === 'del') { pin = pin.slice(0, -1); dots(); } else digit(v); return; }
    if (e.target.closest('[data-facebig]')) faceUnlock(false);
    if (e.target.closest('[data-usepin]')) setMode('pin');
  });
}
const status = t => { $('[data-status]', node).textContent = t; };
function dots() { $$('[data-dots] i', node).forEach((d, i) => d.classList.toggle('on', i < pin.length)); }
function setMode(m) {
  mode = m; const face = m === 'face';
  $('[data-pad]', node).hidden = face; $('[data-dots]', node).hidden = face;
  $('[data-facebig]', node).hidden = !face; $('[data-usepin]', node).hidden = !face;
  $('[data-k="face"]', node).style.visibility = state.security.credentialId ? 'visible' : 'hidden';
  status(face ? 'Tap to unlock' : 'Enter your PIN');
}
function paint() {
  $('[data-av]', node).innerHTML = avatarHtml(96);
  const n = (state.profile.name || '').trim();
  $('[data-welcome]', node).textContent = n ? (/[؀-ۿ]/.test(n) ? `مرحباً بعودتك، ${n}` : `Welcome back, ${n}`) : 'Welcome back';
}
export function lockNow(auto) {
  if (!node) build();
  pin = ''; dots(); paint(); setMode(state.security.credentialId ? 'face' : 'pin');
  if (open) return; open = true;
  node.hidden = false; anim(node, { opacity: [0, 1] }, { duration: .25 });
  if (auto && state.security.credentialId) setTimeout(() => faceUnlock(true), 350);
}
function unlock() {
  pin = ''; fails = 0; dots(); open = false;
  anim(node, { opacity: [1, 0], transform: ['scale(1)', 'scale(1.04)'] }, { duration: .38, ease: [.22, 1, .36, 1] }).finished.then(() => { node.hidden = true; node.style.transform = ''; node.style.opacity = ''; });
}
function startCooldown() {
  lockedUntil = Date.now() + 30000; clearInterval(cool);
  const tick = () => { const left = Math.ceil((lockedUntil - Date.now()) / 1000); if (left <= 0) { clearInterval(cool); fails = 0; status('Enter your PIN'); return; } status(`Too many attempts — try again in ${left}s`); };
  tick(); cool = setInterval(tick, 500);
}
async function digit(d) {
  if (Date.now() < lockedUntil || pin.length >= 4) return;
  pin += d; dots();
  if (pin.length < 4) return;
  if (await verifyPin(pin)) return unlock();
  fails++; shake($('[data-dots]', node));
  setTimeout(() => { pin = ''; dots(); }, 350);
  if (fails >= 5) startCooldown(); else status(`Wrong PIN — ${5 - fails} left`);
}
async function faceUnlock(auto) {
  if (faceBusy || Date.now() < lockedUntil) return;
  if (!state.security.credentialId) { if (auto !== true) status('Use your PIN'); return; }
  faceBusy = true;
  try {
    const res = await faceIdAssert();
    if (res === 'ok') unlock();
    else if (res === 'bad') { setMode('pin'); status('Not recognised — use your PIN'); }
    else if (res === 'cancel') status(auto === true ? 'Tap to unlock' : 'Face ID cancelled — use your PIN');
    else { setMode('pin'); status('Use your PIN'); }
  } finally { faceBusy = false; }
}
export function initLock() {
  if (state.security.enabled) lockNow(true);
  document.addEventListener('visibilitychange', () => {
    const sec = state.security; if (!sec.enabled) return;
    if (document.hidden) { hiddenAt = Date.now(); if (sec.autoLock === 0) lockNow(false); }
    else if (hiddenAt && sec.autoLock >= 0) { const away = (Date.now() - hiddenAt) / 1000; if (away >= sec.autoLock && !open) lockNow(true); }
  });
}

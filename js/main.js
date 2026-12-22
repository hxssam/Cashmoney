// Boot, router, bottom navigation. Screens other than Home are separate modules, loaded on demand and prefetched when idle.
import { state, commit, onChange, storageOk, YEARS, freshStart, replaceState, scheduleSave } from './core/store.js';
import { readMirror, askPersistent } from './core/safety.js';
import { MONTHS, MK } from './core/data.js';
import { cloud, cloudInit } from './core/cloud.js';
import { icon } from './ui/icons.js';
import { spring } from '../vendor/motion.js';
import { $, $$, el, anim, enter, toast, sheet } from './ui/kit.js';
import { fmt } from './core/util.js';
import './ui/theme.js';
import { openSettings } from './ui/settings.js';
import { initLock } from './ui/lock.js';
import createHome from './screens/home.js';
import { refreshApp, updateRates } from './ui/maintenance.js';
import { freshUnlocks } from './core/achievements.js';

const TABS = [['home', 'Home', 'home'], ['wallet', 'Wallet', 'wallet'], ['work', 'Work', 'work'], ['goals', 'Goals', 'goal']];
const loaders = { wallet: () => import('./screens/wallet.js'), work: () => import('./screens/work.js'), goals: () => import('./screens/goals.js') };
const screens = {}, stale = new Set();
let cur = '', navLens, navBtns = [];

const app = $('#app');
const ctx = {
  go: t => go(t),
  togglePrivacy: () => { state.hideBalance = !state.hideBalance; commit(); },
  openSettings: () => openSettings(ctx),
  refreshAvatars: () => { screens[cur] && screens[cur].update(); }
};
cloud.toast = toast;
cloud.onConflict = ({ local, remote, at }) => new Promise(res => {
  const line = v => `Cash ${fmt(v.cash)} ₽ · Bank ${fmt(v.bank)} ₽${v.plus ? ` · Extra ${fmt(v.plus)} ₽` : ''}<br>${v.shifts} shift${v.shifts === 1 ? '' : 's'} logged · ${v.loans} loan${v.loans === 1 ? '' : 's'}`;
  const when = at ? ` · saved ${at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} ${at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : '';
  const body = el(`<div style="display:grid;gap:12px"><p style="color:var(--ink2);font-size:14px;line-height:1.5">This phone and your cloud account have different numbers. Choose the one to keep.</p>
    <button class="glass sm pad" data-c="cloud" style="text-align:left;display:grid;gap:4px"><b style="font-size:15px">Cloud copy${when}</b><small style="color:var(--ink2);font-size:12.5px;line-height:1.45;font-weight:600">${line(remote)}</small></button>
    <button class="glass sm pad" data-c="local" style="text-align:left;display:grid;gap:4px"><b style="font-size:15px">This device</b><small style="color:var(--ink2);font-size:12.5px;line-height:1.45;font-weight:600">${line(local)}</small></button></div>`);
  let done = false;
  const sh = sheet({ title: 'Which data to keep?', body, onClose: () => { if (!done) { done = true; res(null); } } });
  body.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; done = true; res(b.dataset.c); sh.close(); });
});

// ── shell ──
const bg = el('<div class="bg" aria-hidden="true"><i></i><i></i><i></i></div>'); document.body.prepend(bg);
document.body.append(el('<div id="toasts" aria-live="polite"></div>'), el('<div id="print"></div>'));
const nav = el(`<nav class="nav" id="nav" aria-label="Main"><div class="nav-in"><span class="lens"><i></i></span>${TABS.map(([k, label, ic]) => `<button data-t="${k}" aria-label="${label}">${icon(ic)}<span>${label}</span></button>`).join('')}</div></nav>`);
document.body.appendChild(nav);
navLens = $('.lens', nav); navBtns = $$('button', nav);
nav.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) go(b.dataset.t); });

function placeLens(instant) {
  const b = navBtns.find(x => x.dataset.t === cur); if (!b || !b.offsetWidth) return;
  const tf = `translateX(${b.offsetLeft}px)`, w = b.offsetWidth, glass = navLens.firstElementChild;
  if (instant || navLens._w === undefined) { navLens.style.width = w + 'px'; navLens.style.transform = tf; navLens._w = w; return; }
  navLens.style.width = w + 'px'; navLens._w = w;
  anim(navLens, { transform: tf }, { type: spring, stiffness: 380, damping: 26, mass: .9 });
  // liquid squash & stretch while the glass travels
  anim(glass, { transform: ['scale(1,1)', 'scale(1.28,.9)', 'scale(.97,1.04)', 'scale(1,1)'] }, { duration: .42, ease: 'easeInOut' });
}
function popIcon(b) { const s = $('svg', b); if (s) anim(s, { transform: ['scale(.62) rotate(-14deg)', 'scale(1.16) rotate(4deg)', 'scale(1) rotate(0deg)'] }, { duration: .5, ease: [.22, 1, .36, 1] }); }
addEventListener('resize', () => placeLens(true));

// Keep the bar glued to what is ACTUALLY visible (Safari's address bar changes the visual viewport without changing layout height).
(function pin() {
  const vv = window.visualViewport; if (!vv) return;
  const run = () => { const gap = innerHeight - (vv.height + vv.offsetTop); nav.style.transform = gap > 0.5 ? `translateY(${-gap}px)` : ''; };
  vv.addEventListener('resize', run); vv.addEventListener('scroll', run);
  addEventListener('orientationchange', () => setTimeout(run, 60)); addEventListener('load', run); run();
})();

// ── screens ──
/** the two header actions live on every screen */
function headerActions(s) {
  const act = $('.top .act', s.el); if (!act) return;
  const up = el(`<button class="ib" data-h="rates" aria-label="Update exchange rates">${icon('rates')}</button>`);
  const rf = el(`<button class="ib" data-h="refresh" aria-label="Refresh and clear cache">${icon('refresh')}</button>`);
  act.prepend(up, rf);
  up.addEventListener('click', () => updateRates(up));
  rf.addEventListener('click', () => { $('svg', rf).classList.add('spin'); refreshApp().finally(() => $('svg', rf).classList.remove('spin')); });
}
async function ensure(name) {
  if (screens[name]) return screens[name];
  const mod = await loaders[name]();
  if (screens[name]) return screens[name];
  const s = mod.default(ctx); screens[name] = s; app.appendChild(s.el); headerActions(s); s.update(); return s;
}
async function go(name) {
  if (!TABS.some(t => t[0] === name)) name = 'home';
  if (name === cur) { scrollTo({ top: 0, behavior: 'smooth' }); return; }
  const next = await ensure(name);
  const prev = screens[cur];
  cur = name;
  navBtns.forEach(b => b.classList.toggle('on', b.dataset.t === name));
  placeLens(false); popIcon(navBtns.find(b => b.dataset.t === name));
  if (prev) prev.el.classList.remove('on');
  next.el.classList.add('on');
  if (stale.has(name)) { stale.delete(name); }
  next.update(); next.onShow && next.onShow();
  scrollTo(0, 0);
  enter(next.el);
  state.ui.tab2 = name; scheduleSave();
}
function celebrate() {
  const fresh = freshUnlocks(); if (!fresh.length) return;
  const x = fresh[fresh.length - 1];
  const box = el(`<button class="celebrate" dir="rtl" lang="ar"><span class="rays"></span><span class="ico">${icon('trophy')}</span><small>إنجاز جديد</small><b></b><em></em></button>`);
  $('b', box).textContent = x.title; $('em', box).textContent = x.desc;
  document.body.append(box);
  anim(box, { opacity: [0, 1], transform: ['translate(-50%,-50%) scale(.6)', 'translate(-50%,-50%) scale(1)'] }, { type: spring, stiffness: 260, damping: 18 });
  const gone = () => box.remove();
  box.addEventListener('click', gone); setTimeout(gone, 3600);
}
onChange(() => {
  celebrate();
  if (screens[cur]) screens[cur].update();
  Object.keys(screens).forEach(k => { if (k !== cur) stale.add(k); });
});

// ── boot ── (open on the pinned month, otherwise the real current month — same rule as the legacy app)
(function pickMonth() {
  const now = new Date(), pk = state.ui.pinnedMonth;
  const key = (pk && state.months[pk]) ? pk : MK(now.getFullYear(), MONTHS[now.getMonth()]);
  const i = key.indexOf('-'), y = +key.slice(0, i), m = key.slice(i + 1);
  state.selectedYear = YEARS().includes(y) ? y : YEARS()[0]; state.selectedMonth = MONTHS.includes(m) ? m : 'Jan';
})();
screens.home = createHome(ctx); app.appendChild(screens.home.el); headerActions(screens.home);
const start = TABS.some(t => t[0] === state.ui.tab2) ? state.ui.tab2 : 'home';
(async () => {
  if (start === 'home') { cur = 'home'; navBtns[0].classList.add('on'); screens.home.el.classList.add('on'); screens.home.update(); screens.home.onShow(); requestAnimationFrame(() => { placeLens(true); enter(screens.home.el); }); }
  else { await go(start); placeLens(true); }
  initLock();
  askPersistent();
  freshUnlocks();
  if (freshStart) readMirror().then(m => { if (m) { replaceState(m, 'before-recover'); toast('Your data was recovered'); } }).catch(() => {});
  if (!storageOk) toast('Storage is blocked — changes will not be saved');
  // idle work: prefetch the other screens, then cloud + service worker
  const idle = (f, t) => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: t }) : setTimeout(f, 200));
  idle(() => { Object.keys(loaders).forEach(k => ensure(k).catch(() => {})); }, 350);
  setTimeout(() => idle(() => cloudInit(), 3000), 1800);
  setTimeout(() => import('./ui/welcome.js').then(m => { m.welcomeIfNeeded(); setTimeout(m.welcomeIfNeeded, 5000); }).catch(() => {}), 5200);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => placeLens(true));
})();

if ('serviceWorker' in navigator && window.isSecureContext) {
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) return; reloading = true; location.reload(); });
  addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then(reg => {
      if (!reg) return;
      const check = () => reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
      addEventListener('pageshow', check); addEventListener('focus', check); setInterval(check, 4 * 60 * 1000);
    }).catch(() => {});
  });
}

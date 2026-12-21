// Boot, router, bottom navigation. Screens other than Home are separate modules, loaded on demand and prefetched when idle.
import { state, commit, onChange, storageOk, YEARS } from './core/store.js';
import { MONTHS, MK } from './core/data.js';
import { cloud, cloudInit } from './core/cloud.js';
import { icon } from './ui/icons.js';
import { $, $$, el, anim, enter, toast, SPRING } from './ui/kit.js';
import { openSettings } from './ui/settings.js';
import { initLock } from './ui/lock.js';
import createHome from './screens/home.js';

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

// ── shell ──
const bg = el('<div class="bg" aria-hidden="true"><i></i><i></i><i></i></div>'); document.body.prepend(bg);
document.body.append(el('<div id="toasts" aria-live="polite"></div>'), el('<div id="print"></div>'));
const nav = el(`<nav class="nav" id="nav" aria-label="Main"><div class="nav-in"><span class="lens"></span>${TABS.map(([k, label, ic]) => `<button data-t="${k}" aria-label="${label}">${icon(ic)}<span>${label}</span></button>`).join('')}</div></nav>`);
document.body.appendChild(nav);
navLens = $('.lens', nav); navBtns = $$('button', nav);
nav.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) go(b.dataset.t); });

function placeLens(instant) {
  const b = navBtns.find(x => x.dataset.t === cur); if (!b || !b.offsetWidth) return;
  navLens.style.width = b.offsetWidth + 'px';
  const tf = `translateX(${b.offsetLeft}px)`;
  if (instant) navLens.style.transform = tf; else anim(navLens, { transform: tf }, SPRING);
}
addEventListener('resize', () => placeLens(true));

// Keep the bar glued to what is ACTUALLY visible (Safari's address bar changes the visual viewport without changing layout height).
(function pin() {
  const vv = window.visualViewport; if (!vv) return;
  const run = () => { const gap = innerHeight - (vv.height + vv.offsetTop); nav.style.transform = gap > 0.5 ? `translateY(${-gap}px)` : ''; };
  vv.addEventListener('resize', run); vv.addEventListener('scroll', run);
  addEventListener('orientationchange', () => setTimeout(run, 60)); addEventListener('load', run); run();
})();

// ── screens ──
async function ensure(name) {
  if (screens[name]) return screens[name];
  const mod = await loaders[name]();
  const s = mod.default(ctx); screens[name] = s; app.appendChild(s.el); s.update(); return s;
}
async function go(name) {
  if (!TABS.some(t => t[0] === name)) name = 'home';
  if (name === cur) { scrollTo({ top: 0, behavior: 'smooth' }); return; }
  const next = await ensure(name);
  const prev = screens[cur];
  cur = name;
  navBtns.forEach(b => b.classList.toggle('on', b.dataset.t === name));
  placeLens(false);
  if (prev) prev.el.classList.remove('on');
  next.el.classList.add('on');
  if (stale.has(name)) { stale.delete(name); }
  next.update(); next.onShow && next.onShow();
  scrollTo(0, 0);
  enter(next.el);
  state.ui.tab2 = name;
}
onChange(() => {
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
screens.home = createHome(ctx); app.appendChild(screens.home.el);
const start = TABS.some(t => t[0] === state.ui.tab2) ? state.ui.tab2 : 'home';
(async () => {
  if (start === 'home') { cur = 'home'; navBtns[0].classList.add('on'); screens.home.el.classList.add('on'); screens.home.update(); screens.home.onShow(); requestAnimationFrame(() => { placeLens(true); enter(screens.home.el); }); }
  else { await go(start); placeLens(true); }
  initLock();
  if (!storageOk) toast('Storage is blocked — changes will not be saved');
  // idle work: prefetch the other screens, then cloud + service worker
  const idle = window.requestIdleCallback || (f => setTimeout(f, 600));
  idle(() => { Object.keys(loaders).forEach(k => ensure(k).catch(() => {})); });
  setTimeout(() => cloudInit(), 1200);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => placeLens(true));
})();

if ('serviceWorker' in navigator && window.isSecureContext) {
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) return; reloading = true; location.reload(); });
  addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then(reg => {
      const check = () => reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
      addEventListener('pageshow', check); addEventListener('focus', check); setInterval(check, 4 * 60 * 1000);
    }).catch(() => {});
  });
}

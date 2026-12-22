// Single source of truth. The state shape, storage key and migrations are ported VERBATIM from the legacy app,
// so every number you ever saved opens untouched in the new app (same browser storage key).
import { MONTHS, MK, WD, RUB_DENOMS } from './data.js';
import { parseNum, breakdownAmt } from './util.js';

import { snap, dailySnap, mirror } from './safety.js';
export const STORAGE_KEY = 'hossam_tg_promax_v1';
export const DEFAULT_STATE = {
profile: { name: 'Hossam', avatar: '', ringClass: 'ring-gold' },
security: { enabled: false, pinHash: '', pinSalt: '', credentialId: '', publicKey: '', autoLock: 30 },
hideBalance: false,
ui: { tab: 'cash', collapsed: {}, pinnedMonth: '', shift: null },
roles: ['Chef (Шеф)', 'Sous Chef (Су-шеф)', 'Cook (Повар)', 'Cashier (Кассир)', 'Waiter (Официант)', 'Cleaner (Уборщик)', 'Driver (Водитель)', 'Manager (Менеджер)'],
lastFxSyncDate: '',
rates: { usdRub: 80.53, usdEgp: 56.12 },
rubNotes: { 5000: 1, 2000: 0, 1000: 1, 500: 0, 200: 0, 100: 9, 50: 1 },
foreignNotes: [
{ id: 1, currency: 'USD', denom: 100, count: 6, rateToRub: 80.53 },
{ id: 2, currency: 'USD', denom: 25, count: 1, rateToRub: 80.53 },
{ id: 3, currency: 'EGP', denom: 100, count: 4, rateToRub: 1.43 }
],
accounts: { bank: 0, plus: 0 },
selectedMonth: 'Oct',
selectedYear: 2026,
loans: [],
goal: null,
closedMonths: [],
months: {
'2026-Jan': { role: '', rate: '', payDay1: 28, payDay2: 15, pay1: 0, pay2: 0, days: {}, times: {} },
'2026-Feb': { role: '', rate: '', payDay1: 28, payDay2: 15, pay1: 0, pay2: 0, days: {}, times: {} },
'2026-Mar': { role: '', rate: '', payDay1: 28, payDay2: 15, pay1: 0, pay2: 0, days: {}, times: {} },
'2026-Apr': { role: '', rate: '', payDay1: 28, payDay2: 15, pay1: 0, pay2: 0, days: {}, times: {} },
'2026-May': { role: '', rate: '', payDay1: 28, payDay2: 15, pay1: 0, pay2: 0, days: {}, times: {} },
'2026-Jun': { role: '', rate: '', payDay1: 28, payDay2: 15, pay1: 0, pay2: 0, days: {}, times: {} },
'2026-Jul': { role: '', rate: '', payDay1: 28, payDay2: 15, pay1: 0, pay2: 0, days: {}, times: {} },
'2026-Aug': { role: '', rate: '', payDay1: 28, payDay2: 15, pay1: 0, pay2: 0, days: {}, times: {} },
'2026-Sep': {
role: 'Cook (Повар)', rate: 350, payDay1: 25, payDay2: 10, pay1: 36750, pay2: 34825,
days: { 5: 16, 6: 10, 7: 12.5, 8: 12.5, 11: 16, 12: 16, 14: 12, 15: 10, 18: 14.5, 19: 10, 22: 12, 23: 7, 24: 16, 25: 14, 26: 13.5, 29: 12.5 },
times: {}
},
'2026-Oct': {
role: 'Chef (Шеф)', rate: 350, payDay1: 28, payDay2: 15, pay1: 46000, pay2: 0,
days: { 1: 12.5, 2: 12, 3: 15, 6: 7.5, 7: 5, 8: 13.5, 9: 17, 10: 16, 13: 13, 14: 12, 15: 14, 16: 17, 17: 18, 20: 12.5, 21: 12.5, 22: 8, 23: 16, 24: 17, 27: 11.5, 28: 11.5 },
times: {}
},
'2026-Nov': { role: '', rate: '', payDay1: 28, payDay2: 15, pay1: 0, pay2: 0, days: {}, times: {} },
'2026-Dec': { role: '', rate: '', payDay1: 28, payDay2: 15, pay1: 0, pay2: 0, days: {}, times: {} }
}
};
export let state;
export let storageOk = true;
const hooks = { beforeFlush: null, afterFlush: null };
export const setHooks = h => Object.assign(hooks, h);

export function persist() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); storageOk = true; } catch (e) { storageOk = false; } }
export function normalizeState(st) {
st = Object.assign(structuredClone(DEFAULT_STATE), st || {});
if (!st.profile) st.profile = { name: 'Hossam', avatar: '', ringClass: 'ring-gold' };
if (!st.security) st.security = structuredClone(DEFAULT_STATE.security);
if (st.security.autoLock === undefined) st.security.autoLock = 30;
if (!st.security.enabled && st.security.pin) delete st.security.pin;
if (st.profile && st.profile.name === undefined) st.profile.name = 'Hossam';
if (st.profile && st.profile.ringClass === 'ring-emerald') st.profile.ringClass = 'ring-gold'; // the swatch colors used to all render gold; now they're real colors, so keep your ring looking exactly as it did
if (!st.rates) st.rates = { usdRub: 80.53, usdEgp: 56.12 };
if (!st.accounts) st.accounts = { bank: 0, plus: 0 };
if (!st.rubNotes) st.rubNotes = {};
if (!Array.isArray(st.foreignNotes)) st.foreignNotes = [];
if (!st.months) st.months = {};
// migrate legacy plain-month keys ("Oct") to year keys ("2026-Oct")
MONTHS.forEach(m => { if (st.months[m]) { if (!st.months[MK(2026, m)] || !Object.keys(st.months[MK(2026, m)].days || {}).length) st.months[MK(2026, m)] = st.months[m]; delete st.months[m]; } });
if (!Number.isInteger(st.selectedYear)) st.selectedYear = 2026;
YEARS().forEach(y => MONTHS.forEach(m => {
const k = MK(y, m);
if (!st.months[k]) st.months[k] = { role: '', rate: '', payDay1: 28, payDay2: 15, pay1: 0, pay2: 0, days: {}, times: {} };
if (!st.months[k].days) st.months[k].days = {};
if (!st.months[k].times) st.months[k].times = {};
}));
if (!Array.isArray(st.loans)) st.loans = [];
if (st.goal && typeof st.goal !== 'object') st.goal = null;
// an old plan with nothing ticked has nothing to count: it becomes a note box straight away
if (st.goal && !st.goal.box && !(st.goal.done || []).some(Boolean)) Object.assign(st.goal, { box: { rub: {}, fx: [] }, amounts: [], done: [], src: 'box' });
if (st.goal && st.goal.box) { const b = st.goal.box; b.rub = b.rub || {}; if (!Array.isArray(b.fx)) b.fx = []; }
if (!Array.isArray(st.closedMonths)) st.closedMonths = [];
if (!st.payLayoutV2) {
MKEYS(st).forEach(m => { const x = st.months[m]; if (parseNum(x.payDay1) > parseNum(x.payDay2)) { [x.payDay1, x.payDay2] = [x.payDay2, x.payDay1]; [x.pay1, x.pay2] = [x.pay2, x.pay1]; } });
st.payLayoutV2 = true;
}
st.ui = Object.assign(structuredClone(DEFAULT_STATE.ui), st.ui || {});
if (!st.ui.collapsed) st.ui.collapsed = {};
if (st.ui.collapsed.sumDetails === undefined) st.ui.collapsed.sumDetails = true;
if (!Array.isArray(st.roles)) st.roles = structuredClone(DEFAULT_STATE.roles);
MKEYS(st).forEach(m => { const r = (st.months[m] || {}).role; if (r && !st.roles.includes(r)) st.roles.push(r); });
MKEYS(st).forEach(m => [1, 2].forEach(sl => {
const x = st.months[m];
if (!x['ap' + sl]) { const v = parseNum(x['pay' + sl]), br = v > 0 ? breakdownAmt(v) : {}; x['rc' + sl] = br; x['rm' + sl] = false; x['ap' + sl] = { amt: v, notes: { ...br } }; }
}));
if (!st.payLayoutV3) {      // old default 15 / 28  ->  Advance 28 / Salary 15 (amounts and received notes travel with their day)
MKEYS(st).forEach(m => {
const x = st.months[m];
if (parseNum(x.payDay1) === 15 && parseNum(x.payDay2) === 28) ['payDay', 'pay', 'rc', 'rm', 'ap'].forEach(k => { const t = x[k + '1']; x[k + '1'] = x[k + '2']; x[k + '2'] = t; });
});
st.payLayoutV3 = true;
}
['expenses', 'cats', 'anchors', 'payTrack', 'ledgerV2'].forEach(k => { delete st[k]; });
if (!MONTHS.includes(st.selectedMonth)) st.selectedMonth = 'Oct';
st.ui.pinnedMonth = typeof st.ui.pinnedMonth === 'string' ? st.ui.pinnedMonth : '';
return st;
}
export function YEARS() { const y = new Date().getFullYear(); const out = []; for (let i = y - 1; i <= y + 5; i++) out.push(i); return out; }
export function MKEYS(st) { return Object.keys((st || state).months || {}); }
export function curKey() { return MK(state.selectedYear, state.selectedMonth); }
export function curMonth() { return state.months[curKey()] || (state.months[curKey()] = { role: '', rate: '', payDay1: 28, payDay2: 15, pay1: 0, pay2: 0, days: {}, times: {} }); }
export function splitKey(k) { const i = String(k).indexOf('-'); return { year: +String(k).slice(0, i), mon: String(k).slice(i + 1) }; }
export function daysInMonth(key) { const { year, mon } = splitKey(key); return new Date(year, MONTHS.indexOf(mon) + 1, 0).getDate(); }
export function weekdayOf(key, day) { const { year, mon } = splitKey(key); return WD[new Date(year, MONTHS.indexOf(mon), day).getDay()]; }
export const monthLabel = k => { const { year, mon } = splitKey(k); return `${mon} ${year}`; };

// ---------- load ----------
export let freshStart = false;
(function load() {
  let savedRaw = {};
  try { freshStart = !localStorage.getItem(STORAGE_KEY) && !localStorage.getItem('hossam_tg_pro_v1'); } catch (e) {}
  try { savedRaw = JSON.parse(localStorage.getItem(STORAGE_KEY) || localStorage.getItem('hossam_tg_pro_v1') || '{}'); } catch (e) { savedRaw = {}; }
  state = Object.assign(structuredClone(DEFAULT_STATE), savedRaw);
  if (!state.profile) state.profile = { name: 'Hossam', avatar: '', ringClass: 'ring-gold' };
  state = normalizeState(state);
})();

// ---------- change notification (coalesced to one frame) ----------
const subs = new Set();
let notifyQueued = false;
export function onChange(fn) { subs.add(fn); return () => subs.delete(fn); }
function notify() {
  if (notifyQueued) return;
  notifyQueued = true;
  requestAnimationFrame(() => { notifyQueued = false; subs.forEach(fn => { try { fn(); } catch (e) { console.error(e); } }); });
}
/** call after ANY mutation of `state` */
export function commit() { scheduleSave(); notify(); }
export function replaceState(next, label) { snap(state, label || 'before-restore'); state = normalizeState(next); persist(); notify(); if (label !== 'before-cloud') scheduleSave(); }

// ---------- debounced persistence ----------
let saveTimer = null, dirty = false;
export function scheduleSave() {
dirty = true;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, 100);
}
export function flushSave() {
  if (hooks.beforeFlush) hooks.beforeFlush();
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  if (!dirty) return; // an untouched (possibly old) tab never writes over newer data
dirty = false;
persist(); dailySnap(state); mirror(state);
  if (hooks.afterFlush) hooks.afterFlush();
}
window.addEventListener('pagehide', flushSave);
window.addEventListener('beforeunload', flushSave);
document.addEventListener('visibilitychange', () => { if (document.hidden) flushSave(); });

// The dream box holds REAL notes. Notes only move between your wallet and the box, so nothing is ever counted twice.
// state.goal.box = { rub: {5000: n, …}, fx: [{currency, denom, count, rate}] }
import { RUB_DENOMS } from './data.js';
import { parseNum, breakdownAmt } from './util.js';
import { state, commit } from './store.js';
import { snap } from './safety.js';

export const BOX_SQUARES = [5000, 2000, 1000, 500];
export const emptyBox = () => ({ rub: {}, fx: [] });

export function rateOf(cur, fallback) {
  const row = state.foreignNotes.find(r => r.currency === cur && parseNum(r.rateToRub) > 0);
  if (row) return parseNum(row.rateToRub);
  if (cur === 'USD') return parseNum(state.rates.usdRub) || 80.53;
  return parseNum(fallback);
}
/** every kind of note in the box, biggest first: {cur, denom, count, value (₽)} */
export function boxNotes(box = state.goal && state.goal.box) {
  if (!box) return [];
  const out = [];
  RUB_DENOMS.forEach(d => { const c = parseNum(box.rub[d]); if (c > 0) out.push({ cur: 'RUB', denom: d, count: c, value: d * c }); });
  [...box.fx].sort((a, b) => a.currency.localeCompare(b.currency) || b.denom - a.denom).forEach(x => {
    const c = parseNum(x.count); if (c > 0) out.push({ cur: x.currency, denom: parseNum(x.denom), count: c, value: parseNum(x.denom) * c * rateOf(x.currency, x.rate) });
  });
  return out;
}
export const boxValue = box => Math.round(boxNotes(box).reduce((a, n) => a + n.value, 0));
export const noteCount = box => boxNotes(box).reduce((a, n) => a + n.count, 0);

export function walletCount(cur, denom) {
  if (cur === 'RUB') return parseNum(state.rubNotes[denom]);
  return state.foreignNotes.reduce((a, r) => a + (r.currency === cur && parseNum(r.denom) === denom ? parseNum(r.count) : 0), 0);
}
function fromWallet(cur, denom, n) {
  if (cur === 'RUB') { state.rubNotes[denom] = Math.max(0, parseNum(state.rubNotes[denom]) - n); return; }
  for (const r of state.foreignNotes) {
    if (!n) break;
    if (r.currency !== cur || parseNum(r.denom) !== denom) continue;
    const k = Math.min(n, parseNum(r.count)); r.count = parseNum(r.count) - k; n -= k;
  }
}
function toWallet(cur, denom, n, rate) {
  if (cur === 'RUB') { state.rubNotes[denom] = parseNum(state.rubNotes[denom]) + n; return; }
  const row = state.foreignNotes.find(r => r.currency === cur && parseNum(r.denom) === denom);
  if (row) row.count = parseNum(row.count) + n;
  else state.foreignNotes.push({ id: Date.now() + Math.floor(Math.random() * 1e4), currency: cur, denom, count: n, rateToRub: rate });
}
function intoBox(box, cur, denom, n) {
  if (cur === 'RUB') { box.rub[denom] = Math.max(0, parseNum(box.rub[denom]) + n); return; }
  let x = box.fx.find(e => e.currency === cur && parseNum(e.denom) === denom);
  if (!x) { x = { currency: cur, denom, count: 0, rate: rateOf(cur) }; box.fx.push(x); }
  x.count = Math.max(0, parseNum(x.count) + n);
}
const inBox = (box, cur, denom) => cur === 'RUB' ? parseNum(box.rub[denom]) : box.fx.reduce((a, e) => a + (e.currency === cur && parseNum(e.denom) === denom ? parseNum(e.count) : 0), 0);

/** items: [{cur, denom, n}] */
export function boxAdd(items, { wallet = true } = {}) {
  const box = state.goal && state.goal.box; if (!box) return false;
  if (wallet && items.some(i => walletCount(i.cur, i.denom) < i.n)) return false;
  items.forEach(i => { if (wallet) fromWallet(i.cur, i.denom, i.n); intoBox(box, i.cur, i.denom, i.n); });
  commit(); return true;
}
export function boxTake(items) {
  const box = state.goal && state.goal.box; if (!box) return false;
  if (items.some(i => inBox(box, i.cur, i.denom) < i.n)) return false;
  items.forEach(i => { const e = box.fx.find(x => x.currency === i.cur); toWallet(i.cur, i.denom, i.n, rateOf(i.cur, e && e.rate)); intoBox(box, i.cur, i.denom, -i.n); });
  commit(); return true;
}
export function emptyToWallet() { boxTake(boxNotes().map(n => ({ cur: n.cur, denom: n.denom, n: n.count }))); }

/**
 * One-time move from the old tick squares to real notes. items = what is physically in the box.
 * takeRub / takeFx: those notes are still listed in the wallet and must leave it. Returns how many notes the wallet was short of.
 */
export function setupBox(items, { takeRub, takeFx }) {
  const g = state.goal; if (!g) return 0;
  snap(state, 'before-box');
  const oldSaved = g.amounts ? g.amounts.reduce((a, v, i) => a + (g.done[i] ? parseNum(v) : 0), 0) : 0;
  const box = emptyBox(), taken = emptyBox();
  let short = 0;
  items.forEach(i => {
    if (i.cur === 'RUB' ? takeRub : takeFx) { const have = Math.min(i.n, walletCount(i.cur, i.denom)); short += i.n - have; fromWallet(i.cur, i.denom, have); if (have) intoBox(taken, i.cur, i.denom, have); }
    intoBox(box, i.cur, i.denom, i.n);
  });
  // The old squares had already left Bank / Extra / Cash. Only notes that were NOT in the wallet can be that money;
  // the rest goes back, so the grand total never drops.
  if (g.src !== 'none') {
    const rest = Math.round(oldSaved - (boxValue(box) - boxValue(taken)));
    if (rest > 0) {
      if (g.src === 'bank' || g.src === 'plus') state.accounts[g.src] = parseNum(state.accounts[g.src]) + rest;
      else Object.entries(breakdownAmt(rest)).forEach(([d, n]) => { state.rubNotes[d] = parseNum(state.rubNotes[d]) + n; });
    }
  }
  g.legacy = { amounts: g.amounts, done: g.done, src: g.src };
  g.box = box; g.amounts = []; g.done = []; g.src = 'box';
  commit();
  return short;
}

/** the notes still needed, as whole banknotes. mix = 'mix' | 5000 | 2000 | 1000 | 500 */
export function planSquares(remaining, mix) {
  const out = [], pattern = [5000, 2000, 5000, 1000, 5000, 2000, 5000, 1000];
  let rem = Math.max(0, remaining);
  for (let i = 0; rem > 0 && out.length < 600; i++) {
    let v = +mix || pattern[i % pattern.length];
    if (v > rem) v = [...BOX_SQUARES].reverse().find(d => d >= rem && d <= v) || 500;
    out.push(v); rem -= v;
  }
  return out;
}

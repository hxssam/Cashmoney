// Choosing notes by hand. The app never picks banknotes for you.
import { RUB_DENOMS } from '../core/data.js';
import { parseNum, fmt } from '../core/util.js';
import { walletCount, rateOf } from '../core/box.js';
import { state } from '../core/store.js';
import { $, $$, el, sheet, press, shake } from './kit.js';
import { noteSrc } from './banknotes.js';

export const fxDef = (cur, denom) => ({ cur, denom });
export const rubDefs = () => RUB_DENOMS.map(d => ({ cur: 'RUB', denom: d }));
/** foreign notes worth listing: what is in the wallet / box, plus the usual dollar notes */
export function fxDefs(extra = [], dollars = true) {
  const seen = new Map();
  if (dollars) [100, 50, 20, 10, 5, 1].forEach(d => seen.set('USD:' + d, { cur: 'USD', denom: d }));
  state.foreignNotes.forEach(r => { if (parseNum(r.count) > 0 && parseNum(r.denom) > 0) seen.set(r.currency + ':' + parseNum(r.denom), { cur: r.currency, denom: parseNum(r.denom) }); });
  extra.forEach(n => seen.set(n.cur + ':' + n.denom, { cur: n.cur, denom: n.denom }));
  return [...seen.values()].sort((a, b) => (a.cur === 'USD' ? 0 : 1) - (b.cur === 'USD' ? 0 : 1) || a.cur.localeCompare(b.cur) || b.denom - a.denom);
}
export const faceLabel = (cur, denom) => cur === 'RUB' ? `${fmt(denom)} ₽` : cur === 'USD' ? `$${fmt(denom)}` : `${fmt(denom)} ${cur}`;

/**
 * A list of notes with − / + steppers.
 * defs [{cur, denom}], max(def) → limit, have(def) → small caption
 */
export function noteRows(defs, { max = () => 999, have = () => '', onChange } = {}) {
  const counts = defs.map(() => 0);
  const node = el(`<div class="picklist">${defs.map((d, i) => `<div class="pick" data-i="${i}">
      ${d.cur === 'RUB' ? `<img alt="" src="${noteSrc(d.denom)}" width="62" height="27">` : `<span class="fxtag">${d.cur}</span>`}
      <div class="who"><b>${faceLabel(d.cur, d.denom)}</b><small></small></div>
      <div class="stepper"><button type="button" data-s="-1" aria-label="Minus">−</button><input class="in c num" inputmode="numeric" value="0" aria-label="${faceLabel(d.cur, d.denom)}"><button type="button" class="p" data-s="1" aria-label="Plus">+</button></div></div>`).join('')}</div>`);
  const rows = $$('.pick', node);
  const set = (i, v) => {
    const top = max(defs[i]), n = Math.max(0, Math.min(top, Math.floor(v) || 0));
    if (v > top) shake(rows[i]);
    counts[i] = n; const inp = $('input', rows[i]); if (document.activeElement !== inp) inp.value = n; else if (n !== v) inp.value = n;
    rows[i].classList.toggle('on', n > 0); onChange && onChange();
  };
  const caption = () => rows.forEach((row, i) => { $('small', row).textContent = have(defs[i]); });
  rows.forEach((row, i) => {
    $$('[data-s]', row).forEach(b => press(b, () => set(i, counts[i] + +b.dataset.s)));
    $('input', row).addEventListener('input', e => set(i, parseNum(e.target.value)));
    $('input', row).addEventListener('focus', e => e.target.select());
  });
  caption();
  return {
    el: node,
    items: () => defs.map((d, i) => ({ ...d, n: counts[i] })).filter(x => x.n > 0),
    total: () => defs.reduce((a, d, i) => a + d.denom * counts[i] * (d.cur === 'RUB' ? 1 : rateOf(d.cur)), 0),
    reset() { counts.forEach((_, i) => { counts[i] = 0; $('input', rows[i]).value = 0; rows[i].classList.remove('on'); }); caption(); onChange && onChange(); }
  };
}

/** Which rouble notes exactly? Resolves [{cur:'RUB', denom, n}] that add up to `amount`, or null. */
export function pickCash({ title, amount, giving = true }) {
  return new Promise(resolve => {
    let done = false;
    const body = el(`<div class="picker"><div class="hint" data-h></div><div data-l></div><button class="btn pri block" data-ok></button></div>`);
    const ok = $('[data-ok]', body), hint = $('[data-h]', body);
    const defs = rubDefs().filter(d => !giving || walletCount('RUB', d.denom) > 0);
    let list;
    const paint = () => {
      if (!list) return;
      const t = list.total(), diff = amount - t;
      ok.textContent = diff === 0 ? (giving ? `Give ${fmt(amount)} ₽` : `Got ${fmt(amount)} ₽`) : diff > 0 ? `${fmt(diff)} ₽ more to choose` : `${fmt(-diff)} ₽ too much`;
      ok.disabled = diff !== 0;
      hint.textContent = `${fmt(t)} of ${fmt(amount)} ₽ chosen`;
    };
    list = noteRows(defs, { max: d => giving ? walletCount('RUB', d.denom) : 999, have: d => `In cash: ${walletCount('RUB', d.denom)}`, onChange: paint });
    $('[data-l]', body).appendChild(list.el); paint();
    const sh = sheet({ title, body, full: true, onClose: () => { if (!done) { done = true; resolve(null); } } });
    ok.addEventListener('click', () => { if (ok.disabled) return; done = true; resolve(list.items()); sh.close(); });
  });
}

// The three dream-box sheets: put notes in, take notes out, and the one-time count of what is already inside.
import { fmt } from '../core/util.js';
import { walletCount, boxNotes, boxAdd, boxTake, setupBox } from '../core/box.js';
import { state } from '../core/store.js';
import { $, el, sheet, segmented, toast, shake } from './kit.js';
import { noteRows, rubDefs, fxDefs } from './notes.js';

const plural = n => `${n} note${n === 1 ? '' : 's'}`;
const count = items => items.reduce((a, i) => a + i.n, 0);

export function putSheet() {
  const body = el(`<div class="picker"><div data-src></div><div data-l></div><button class="btn pri block" data-ok></button></div>`);
  const ok = $('[data-ok]', body);
  let wallet = true, list;
  const paint = () => { if (!list) return; const items = list.items(); ok.disabled = !items.length; ok.textContent = items.length ? `Put ${fmt(Math.round(list.total()))} ₽ in the box · ${plural(count(items))}` : 'Choose your notes'; };
  const draw = () => {
    const defs = [...rubDefs(), ...fxDefs([], !wallet)].filter(d => !wallet || walletCount(d.cur, d.denom) > 0);
    list = noteRows(defs, { max: d => wallet ? walletCount(d.cur, d.denom) : 999, have: d => wallet ? `In wallet: ${walletCount(d.cur, d.denom)}` : 'New money', onChange: paint });
    $('[data-l]', body).replaceChildren(defs.length ? list.el : el(`<div class="empty">No notes in your wallet. Choose “New money”.</div>`));
    paint();
  };
  const sh = sheet({ title: 'Put in the box', body, full: true });
  segmented($('[data-src]', body), ['From my wallet', 'New money'], i => { wallet = i === 0; draw(); });
  draw();
  ok.addEventListener('click', () => {
    const items = list.items(), total = Math.round(list.total());
    if (!items.length || !boxAdd(items, { wallet })) return shake(ok);
    sh.close(); toast(`+${fmt(total)} ₽ in the box`, { icon: 'goal', sub: `${plural(count(items))}${wallet ? ' moved from your wallet' : ''}` });
  });
}

export function takeSheet() {
  const body = el(`<div class="picker"><div class="hint">The notes go back to your wallet.</div><div data-l></div><button class="btn pri block" data-ok></button></div>`);
  const ok = $('[data-ok]', body), have = boxNotes();
  let list;
  const paint = () => { if (!list) return; const items = list.items(); ok.disabled = !items.length; ok.textContent = items.length ? `Take out ${fmt(Math.round(list.total()))} ₽ · ${plural(count(items))}` : 'Choose the notes'; };
  const inBox = d => (have.find(n => n.cur === d.cur && n.denom === d.denom) || { count: 0 }).count;
  list = noteRows(have.map(n => ({ cur: n.cur, denom: n.denom })), { max: inBox, have: d => `In the box: ${inBox(d)}`, onChange: paint });
  $('[data-l]', body).appendChild(list.el); paint();
  const sh = sheet({ title: 'Take out', body, full: true });
  ok.addEventListener('click', () => {
    const items = list.items(), total = Math.round(list.total());
    if (!items.length || !boxTake(items)) return shake(ok);
    sh.close(); toast(`${fmt(total)} ₽ back in your wallet`, { icon: 'cash', sub: plural(count(items)) });
  });
}

export function setupSheet(oldSaved) {
  const back = { cash: 'Cash', bank: 'Bank', plus: 'Extra' }[state.goal && state.goal.src];
  const body = el(`<div class="picker">
    <div class="hint">Count the notes that are really in your box now. Your old squares showed ${fmt(oldSaved)} ₽.${back ? ` Your total will not drop: what the old squares took from ${back} is returned if these notes don’t replace it.` : ''}</div>
    <div data-l></div>
    <div class="ask" data-q="rub"><b>Are these ₽ notes also in your Wallet numbers?</b><div class="chips"><button class="chip" data-v="1">Yes, take them out</button><button class="chip" data-v="0">No</button></div></div>
    <div class="ask" data-q="fx"><b>Are these $ notes also in your Foreign numbers?</b><div class="chips"><button class="chip" data-v="1">Yes, take them out</button><button class="chip" data-v="0">No</button></div></div>
    <button class="btn pri block" data-ok></button></div>`);
  const ok = $('[data-ok]', body), ans = { rub: null, fx: null }, ask = k => $(`[data-q="${k}"]`, body);
  let list;
  const paint = () => {
    if (!list) return;
    const items = list.items(), hasRub = items.some(i => i.cur === 'RUB'), hasFx = items.some(i => i.cur !== 'RUB');
    ask('rub').hidden = !hasRub; ask('fx').hidden = !hasFx;
    const missing = (hasRub && ans.rub === null) || (hasFx && ans.fx === null);
    ok.disabled = !items.length || missing;
    ok.textContent = !items.length ? 'Count your notes' : missing ? 'Answer the question above' : `Save box · ${fmt(Math.round(list.total()))} ₽ · ${plural(count(items))}`;
  };
  list = noteRows([...rubDefs(), ...fxDefs()], { have: d => `In wallet: ${walletCount(d.cur, d.denom)}`, onChange: paint });
  $('[data-l]', body).appendChild(list.el); paint();
  body.addEventListener('click', e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    const q = b.closest('[data-q]'); ans[q.dataset.q] = b.dataset.v === '1';
    q.querySelectorAll('[data-v]').forEach(x => x.classList.toggle('on', x === b)); paint();
  });
  const sh = sheet({ title: 'Count your box', body, full: true });
  ok.addEventListener('click', () => {
    if (ok.disabled) return;
    const items = list.items(), short = setupBox(items, { takeRub: !!ans.rub, takeFx: !!ans.fx });
    sh.close();
    toast('Your box is ready', { icon: 'goal', sub: short ? `${plural(short)} more than your wallet showed` : `${plural(count(items))} counted`, ms: short ? 5000 : 2800 });
  });
}

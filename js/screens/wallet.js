// WALLET — rouble notes as real note cards, foreign notes with live rates, bank & extra accounts.
import { state, commit } from '../core/store.js';
import { RUB_DENOMS } from '../core/data.js';
import { totals } from '../core/calc.js';
import { parseNum, fmt, fmtCompact, esc } from '../core/util.js';
import { onBaseRate, syncRates, defaultRate } from '../core/fx.js';
import { icon } from '../ui/icons.js';
import { $, $$, el, countTo, fit, segmented, press, sheet, toast, anim, SPRING, enter } from '../ui/kit.js';
import { mask } from '../ui/common.js';

const NOTE = { 50: ['#6cb1e4', '#2d6aa3'], 100: ['#d4a85e', '#8a6428'], 200: ['#72c477', '#2c7a3a'], 500: ['#bd86e0', '#6a3a9c'], 1000: ['#5fa6ec', '#2a52b2'], 2000: ['#45c8bd', '#197c86'], 5000: ['#f2825f', '#b03a2c'] };
const money = v => { const s = fmt(v); return s.length > 9 ? fmtCompact(v) : s; };

export default function create(ctx) {
  const root = el(`<section class="screen" id="s-wallet">
    <header class="top rise"><div class="ttl"><div class="eyebrow">Money in hand</div><h1 class="h1">Wallet</h1></div>
      <div class="act"><button class="ib" data-r="eye" aria-label="Hide balance"></button></div></header>
    <div class="rise" data-r="seg"></div>

    <div data-p="0" class="stack" style="margin-top:16px">
      <section class="glass pad rise"><div class="eyebrow">Cash in hand</div><div class="big num v" data-r="cashBig" style="font-size:38px;font-weight:800;letter-spacing:-.04em;margin-top:6px">0 ₽</div><div class="hrs" data-r="cashNotes" style="margin-top:4px"></div></section>
      <div class="rlist rise" data-r="notes"></div>
    </div>

    <div data-p="1" class="stack" style="margin-top:16px" hidden>
      <section class="glass pad rise"><div class="eyebrow">Foreign cash · in rubles</div><div class="big num v" data-r="fxBig" style="font-size:38px;font-weight:800;letter-spacing:-.04em;margin-top:6px">0 ₽</div>
        <div class="hrs" data-r="fxSync" style="margin-top:4px"></div>
        <div class="hair"></div>
        <div class="grid2"><label class="fld"><span>USD → RUB</span><input class="in c num" inputmode="decimal" data-r="usdRub"></label><label class="fld"><span>USD → EGP</span><input class="in c num" inputmode="decimal" data-r="usdEgp"></label></div>
        <button class="btn pri block" data-r="sync" style="margin-top:14px"></button></section>
      <div class="stack" data-r="fxList"></div>
      <button class="btn block rise" data-r="addFx"></button>
    </div>

    <div data-p="2" class="stack" style="margin-top:16px" hidden>
      <section class="glass pad rise"><div class="eyebrow">In accounts</div><div class="big num v" data-r="accBig" style="font-size:38px;font-weight:800;letter-spacing:-.04em;margin-top:6px">0 ₽</div></section>
      <section class="glass sm pad rise" style="display:grid;gap:14px">
        <label class="fld"><span>Bank balance</span><input class="in num" inputmode="decimal" data-r="bank" placeholder="0"></label>
        <label class="fld"><span>Extra account</span><input class="in num" inputmode="decimal" data-r="plus" placeholder="0"></label>
        <div class="hint">Salary you did not take as cash lands in Bank automatically.</div>
      </section>
    </div>
  </section>`);
  const r = {}; $$('[data-r]', root).forEach(n => r[n.dataset.r] = n);
  const panels = $$('[data-p]', root);
  r.eye.addEventListener('click', ctx.togglePrivacy);
  r.addFx.innerHTML = icon('plus') + 'Add currency';
  r.sync.innerHTML = icon('refresh') + '<span>Update rates</span>';
  const seg = segmented(r.seg, ['Rubles', 'Foreign', 'Accounts'], i => showPanel(i));
  function showPanel(i) {
    panels.forEach((p, k) => { p.hidden = k !== i; });
    const p = panels[i]; if (p) enter(p); update();
  }

  // ── rubles ──
  r.notes.innerHTML = RUB_DENOMS.map(d => `<div class="row nrow" data-d="${d}">
      <div class="note" style="--n1:${NOTE[d][0]};--n2:${NOTE[d][1]}"><span>${d >= 1000 ? d / 1000 + 'k' : d}</span></div>
      <div class="stepper"><button type="button" data-s="-1" aria-label="Minus">−</button><input class="in c num" inputmode="numeric" data-in="${d}"><button type="button" class="p" data-s="1" aria-label="Plus">+</button></div>
      <div class="nsub v num" data-sub="${d}"></div></div>`).join('');
  $$('[data-s]', r.notes).forEach(b => {
    const d = +b.closest('[data-d]').dataset.d, dlt = +b.dataset.s;
    press(b, () => { state.rubNotes[d] = Math.max(0, parseNum(state.rubNotes[d]) + dlt); commit(); });
  });
  r.notes.addEventListener('input', e => {
    const inp = e.target.closest('[data-in]'); if (!inp) return;
    state.rubNotes[+inp.dataset.in] = Math.max(0, Math.floor(parseNum(inp.value))); commit();
  });

  // ── foreign ──
  let fxSig = '';
  const lbl = 'font-size:9.5px';
  function fxCard(i) {
    return `<section class="glass sm fxc rise" data-id="${i.id}">
      <div class="hd"><button class="curbtn" data-pick="${i.id}"><b data-c></b><span class="v" data-n></span>${icon('chev')}</button><button class="xbtn" data-del="${i.id}" aria-label="Remove">${icon('x')}</button></div>
      <div class="grid3">
        <label class="fld"><span>Note</span><input class="in c num" inputmode="decimal" data-f="denom"></label>
        <label class="fld"><span>Qty</span><input class="in c num" inputmode="numeric" data-f="count"></label>
        <label class="fld"><span>Rate → ₽</span><input class="in c num" inputmode="decimal" data-f="rateToRub"></label>
      </div>
      <div class="fxres"><span class="v" data-eq></span><b class="v num" data-rub></b></div></section>`;
  }
  async function renderFx() {
    const { WORLD_CURRENCIES } = await import('../core/currencies.js');
    fxSig = state.foreignNotes.map(i => i.id + ':' + i.currency).join('|');
    r.fxList.innerHTML = state.foreignNotes.length ? state.foreignNotes.map(fxCard).join('') : `<div class="empty glass sm">No foreign notes yet</div>`;
    state.foreignNotes.forEach(i => {
      const c = $(`[data-id="${i.id}"]`, r.fxList); if (!c) return;
      $('[data-c]', c).textContent = i.currency; $('[data-n]', c).textContent = (WORLD_CURRENCIES[i.currency] || {}).name || '';
    });
    fillFx();
  }
  function fillFx() {
    state.foreignNotes.forEach(i => {
      const c = $(`[data-id="${i.id}"]`, r.fxList); if (!c) return;
      $$('[data-f]', c).forEach(inp => { if (document.activeElement !== inp) inp.value = i[inp.dataset.f]; });
      $('[data-eq]', c).textContent = `Note × Qty × Rate (${i.currency} → ₽)`;
      const rub = parseNum(i.denom) * parseNum(i.count) * parseNum(i.rateToRub);
      $('[data-rub]', c).textContent = `= ${mask(fmt(rub) + ' ₽')}`;
    });
  }
  r.fxList.addEventListener('input', e => {
    const inp = e.target.closest('[data-f]'); if (!inp) return;
    const row = state.foreignNotes.find(x => x.id === +inp.closest('[data-id]').dataset.id); if (!row) return;
    row[inp.dataset.f] = parseNum(inp.value); if (inp.dataset.f === 'rateToRub') row.manualRate = true; commit();
  });
  r.fxList.addEventListener('click', e => {
    const del = e.target.closest('[data-del]'), pick = e.target.closest('[data-pick]');
    if (del) { state.foreignNotes = state.foreignNotes.filter(x => x.id !== +del.dataset.del); commit(); }
    if (pick) openPicker(+pick.dataset.pick);
  });
  r.addFx.addEventListener('click', () => { state.foreignNotes.push({ id: Date.now(), currency: 'USD', denom: 100, count: 1, rateToRub: state.rates.usdRub }); commit(); });
  [r.usdRub, r.usdEgp].forEach(inp => inp.addEventListener('input', () => onBaseRate(r.usdRub.value, r.usdEgp.value)));
  r.sync.addEventListener('click', async () => {
    const ic = $('svg', r.sync), tx = $('span', r.sync);
    ic.classList.add('spin'); tx.textContent = 'Syncing…'; r.sync.disabled = true;
    const res = await syncRates();
    ic.classList.remove('spin'); r.sync.disabled = false;
    tx.textContent = res.ok ? 'Updated' : 'Offline';
    if (res.ok) toast('Rates updated'); else toast('No connection — rates unchanged');
    setTimeout(() => { tx.textContent = 'Update rates'; }, 2000);
  });
  async function openPicker(id) {
    const { WORLD_CURRENCIES } = await import('../core/currencies.js');
    const { POPULAR } = await import('../core/currencies.js');
    const row = state.foreignNotes.find(x => x.id === id); if (!row) return;
    const body = el(`<div style="display:grid;gap:12px"><input class="in" placeholder="Search currency" data-q autocomplete="off" autocapitalize="off"><div data-l style="display:grid;gap:2px;max-height:56dvh;overflow:auto;-webkit-overflow-scrolling:touch"></div></div>`);
    const L = $('[data-l]', body), Q = $('[data-q]', body);
    const draw = q => {
      q = q.trim().toLowerCase();
      const codes = Object.keys(WORLD_CURRENCIES), pop = POPULAR.filter(c => WORLD_CURRENCIES[c]);
      const list = q ? codes.filter(c => c.toLowerCase().includes(q) || WORLD_CURRENCIES[c].name.toLowerCase().includes(q)).slice(0, 80) : [...pop, ...codes.filter(c => !pop.includes(c)).sort()];
      L.innerHTML = list.map(c => `<button class="setrow" style="grid-template-columns:54px minmax(0,1fr) 18px;border-radius:14px;${c === row.currency ? 'background:rgba(124,245,210,.1)' : ''}" data-c="${c}"><b style="color:var(--a2)">${c}</b><small>${esc(WORLD_CURRENCIES[c].name)}</small>${c === row.currency ? icon('check') : '<span></span>'}</button>`).join('') || '<div class="empty">No match</div>';
    };
    draw(''); Q.addEventListener('input', () => draw(Q.value));
    const sh = sheet({ title: 'Currency', body, full: true });
    L.addEventListener('click', async e => {
      const b = e.target.closest('[data-c]'); if (!b) return;
      row.currency = b.dataset.c; row.rateToRub = await defaultRate(row.currency); row.manualRate = false;
      commit(); sh.close();
    });
  }
  // ── accounts ──
  [['bank', r.bank], ['plus', r.plus]].forEach(([k, inp]) => inp.addEventListener('input', () => { state.accounts[k] = parseNum(inp.value); commit(); }));

  function update() {
    const t = totals();
    r.eye.innerHTML = icon(state.hideBalance ? 'eyeoff' : 'eye');
    const p = seg.get();
    if (p === 0 || p < 0) {
      if (state.hideBalance) { r.cashBig.textContent = '••••••'; } else countTo(r.cashBig, t.cash, v => `${fmt(v)} ₽`, () => fit(r.cashBig));
      let n = 0; RUB_DENOMS.forEach(d => n += parseNum(state.rubNotes[d]));
      r.cashNotes.textContent = `${fmt(n)} notes`;
      RUB_DENOMS.forEach(d => {
        const c = parseNum(state.rubNotes[d]), inp = $(`[data-in="${d}"]`, r.notes);
        if (document.activeElement !== inp) inp.value = c;
        $(`[data-sub="${d}"]`, r.notes).textContent = mask(money(d * c) + ' ₽');
      });
    }
    if (p === 1) {
      const sig = state.foreignNotes.map(i => i.id + ':' + i.currency).join('|');
      if (sig !== fxSig || !r.fxList.firstElementChild) renderFx(); else fillFx();
      if (state.hideBalance) r.fxBig.textContent = '••••••'; else countTo(r.fxBig, t.fx, v => `${fmt(v)} ₽`, () => fit(r.fxBig));
      r.fxSync.textContent = state.lastFxSyncDate ? `Rates set ${state.lastFxSyncDate}` : 'Rates are manual until you tap update';
      if (document.activeElement !== r.usdRub) r.usdRub.value = state.rates.usdRub;
      if (document.activeElement !== r.usdEgp) r.usdEgp.value = state.rates.usdEgp;
    }
    if (p === 2) {
      if (state.hideBalance) r.accBig.textContent = '••••••'; else countTo(r.accBig, t.bank + t.plus, v => `${fmt(v)} ₽`, () => fit(r.accBig));
      if (document.activeElement !== r.bank) r.bank.value = state.accounts.bank;
      if (document.activeElement !== r.plus) r.plus.value = state.accounts.plus;
    }
  }
  return { el: root, update, onShow() { seg.refresh(); update(); } };
}

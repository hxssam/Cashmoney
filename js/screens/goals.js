// GOALS — the dream box (real banknotes, linked to the wallet) and the "lent out" ledger.
import { state, commit, curKey, scheduleSave } from '../core/store.js';
import { calcMonthStats, goalSavedTotal, ACC_KEYS, ACC_NAME, setGoal, addLoan, returnLoan, unreturnLoan, deleteLoan, loansOutstanding, totals } from '../core/calc.js';
import { parseNum, fmt, esc, shortDate } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { $, $$, el, countTo, fit, segmented, toast, shake, enter } from '../ui/kit.js';
import { mask, confirmBox } from '../ui/common.js';
import { achievements, motivation, goalStats, GROUPS } from '../core/achievements.js';
import { boxNotes, noteCount, planSquares, boxAdd, boxTake, walletCount, emptyToWallet, BOX_SQUARES } from '../core/box.js';
import { putSheet, takeSheet, setupSheet } from '../ui/boxsheet.js';
import { pickCash, faceLabel } from '../ui/notes.js';

const ACC_ICON = { cash: 'cash', bank: 'bank', plus: 'spark' };
const chipHtml = (sel, attr, extra = '') => ACC_KEYS.map(k => `<button class="chip ${k === sel ? 'on' : ''}" ${attr}="${k}">${icon(ACC_ICON[k])}${ACC_NAME[k]}</button>`).join('') + extra;

export default function create(ctx) {
  const root = el(`<section class="screen" id="s-goals">
    <header class="top rise"><div class="ttl"><div class="eyebrow">Plans & people</div><h1 class="h1">Goals</h1></div><div class="act"><button class="ib" data-r="eye" aria-label="Hide balance"></button></div></header>
    <div class="rise" data-r="seg"></div>

    <div data-p="0" class="stack" style="margin-top:8px">
      <section class="glass pad rise" data-r="gHero"></section>
      <section class="glass sm pad rise" data-r="gSetup" hidden><b style="font-size:16px">Turn your box into real notes</b><p class="hrs" style="line-height:1.55;margin:5px 0 10px">Count what is inside: how many 5,000, 2,000, dollars… Your old squares stay saved until you finish.</p><button class="btn pri block" data-r="gCount">Count my box</button></section>
      <section class="glass sm pad rise" data-r="gInv" hidden></section>
      <div class="grid2 rise" data-r="gMoves" hidden><button class="btn pri" data-r="gPut"></button><button class="btn" data-r="gTake"></button></div>
      <div class="dmsg card rise" data-r="gMsg"></div>
      <button class="btn block rise" data-r="gEdit" style="height:40px" hidden></button>
      <section class="glass sm pad rise" style="display:grid;gap:10px" data-r="gForm">
        <label class="fld"><span>Dream name</span><input class="in" data-r="gTitle" maxlength="28" placeholder="My dream" dir="auto"></label>
        <label class="fld"><span>Target ₽</span><input class="in c num" inputmode="numeric" data-r="gTarget" placeholder="100000"></label>
        <div><div class="eyebrow" style="margin:0 0 6px 4px">Empty squares are notes of</div><div class="chips" data-r="gMix"></div></div>
        <button class="btn pri block" data-r="gBuild"></button>
      </section>
      <div class="cells notes rise" data-r="gGrid"></div>
      <button class="btn block rise" data-r="gClear" hidden></button>
    </div>

    <div data-p="1" class="stack" style="margin-top:8px" hidden>
      <section class="glass pad rise" style="padding:12px 14px"><div class="eyebrow">Lent out</div><div class="num v" data-r="lTotal" style="font-size:30px;font-weight:800;letter-spacing:-.04em;margin-top:2px;color:var(--rose)"></div></section>
      <section class="glass sm pad rise" style="display:grid;gap:10px">
        <div class="grid2"><label class="fld"><span>Who</span><input class="in" data-r="lName" maxlength="24" placeholder="Name" dir="auto"></label><label class="fld"><span>Amount ₽</span><input class="in c num" inputmode="decimal" data-r="lAmt" placeholder="0"></label></div>
        <div><div class="eyebrow" style="margin:0 0 6px 4px">Take it from</div><div class="chips" data-r="lSrc"></div></div>
        <button class="btn pri block" data-r="lAdd"></button>
      </section>
      <div class="rlist rise" data-r="lList"></div>
    </div>

    <div data-p="2" class="stack" style="margin-top:8px" hidden>
      <section class="glass pad rise" style="padding:11px 14px;display:flex;align-items:center;gap:14px"><div class="num v" data-r="aCount" style="font-size:27px;font-weight:800;letter-spacing:-.03em;flex:none"></div><div style="min-width:0"><div class="eyebrow">Next award</div><div class="v" data-r="aNext" style="font-size:13px;font-weight:800;margin-top:2px"></div></div></section>
      <div class="chips agroups rise" data-r="aCats"></div>
      <div class="awards rise" data-r="aList"></div>
    </div>
  </section>`);
  const r = {}; $$('[data-r]', root).forEach(n => r[n.dataset.r] = n);
  const panels = $$('[data-p]', root);
  r.eye.addEventListener('click', ctx.togglePrivacy);
  r.gBuild.innerHTML = icon('check') + '<span>Save</span>'; r.gClear.innerHTML = icon('cash') + 'Empty the box into my wallet'; r.gPut.innerHTML = icon('plus') + 'Put in'; r.gTake.innerHTML = icon('cash') + 'Take out'; r.lAdd.innerHTML = icon('plus') + 'Note it';
  const seg = segmented(r.seg, ['Dream box', 'Lent out', 'Awards'], i => { panels.forEach((p, k) => { p.hidden = k !== i; }); enter(panels[i]); update(); });
  let draftMix = 'mix', loanSrc = 'cash', gridSig = '', editing = false, group = 'dream';
  r.aCats.addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (b) { group = b.dataset.cat; update(); enter(r.aList); } });
  r.gEdit.addEventListener('click', () => { editing = !editing; update(); if (editing) enter(r.gForm); });

  // ── dream ──
  r.gMix.addEventListener('click', e => { const b = e.target.closest('[data-mix]'); if (!b) return; const v = b.dataset.mix; if (state.goal) { state.goal.mix = v; commit(); } else { draftMix = v; update(); } });
  r.gTitle.addEventListener('input', () => { if (state.goal) { state.goal.title = r.gTitle.value.slice(0, 28); scheduleSave(); } });
  r.gBuild.addEventListener('click', () => {
    const fresh = !state.goal;
    if (!setGoal(r.gTarget.value, r.gTitle.value.trim()).ok) return shake(r.gTarget);
    if (fresh) { state.goal.mix = draftMix; commit(); }
    editing = false; update();
  });
  r.gPut.addEventListener('click', putSheet);
  r.gTake.addEventListener('click', takeSheet);
  r.gCount.addEventListener('click', () => setupSheet(goalSavedTotal()));
  r.gGrid.addEventListener('click', async e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    const cur = b.dataset.c, denom = +b.dataset.v, one = [{ cur, denom, n: 1 }], face = faceLabel(cur, denom);
    if (b.classList.contains('done')) {
      if (await confirmBox({ title: `Take ${face} out?`, msg: 'This note goes back to your wallet.', ok: 'Take out' })) boxTake(one);
      return;
    }
    let wallet = walletCount(cur, denom) > 0;
    if (!wallet && !(await confirmBox({ title: `No ${face} note in your wallet`, msg: 'Add it to the box as new money? Your wallet stays as it is.', ok: 'Add as new' }))) return;
    if (!boxAdd(one, { wallet })) return shake(b);
    const s = goalStats();
    toast(`${face} in the box`, { icon: 'goal', sub: `${s.done} notes · ${fmt(s.left)} ₽ left`, end: `${Math.round(s.pct * 100)}%` });
  });
  r.gClear.addEventListener('click', async () => { if (await confirmBox({ title: 'Empty the box?', msg: 'Every note goes back to your wallet.', ok: 'Empty', danger: true })) emptyToWallet(); });

  // ── loans ──
  r.lSrc.addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (b) { loanSrc = b.dataset.l; update(); } });
  r.lAdd.addEventListener('click', async () => {
    const amount = parseNum(r.lAmt.value), name = r.lName.value;
    if (!(amount > 0)) return shake(r.lAmt);
    let notes;
    if (loanSrc === 'cash') {
      if (amount % 50) { shake(r.lAmt); return toast('Cash is given in notes', { sub: 'Use a multiple of 50 ₽, or take it from Bank' }); }
      if (totals().cash < amount) return shake(r.lAmt);
      notes = await pickCash({ title: 'Which notes did you give?', amount });
      if (!notes) return;
    }
    const res = addLoan(name, amount, loanSrc, notes);
    if (!res.ok) { shake(r.lAmt); if (res.why === 'funds') toast(`Not enough ${ACC_NAME[loanSrc]}`); return; }
    r.lName.value = ''; r.lAmt.value = ''; toast(`${res.name} noted — ${fmt(res.amount)} ₽`);
  });
  r.lList.addEventListener('click', async e => {
    const ret = e.target.closest('[data-ret]'), un = e.target.closest('[data-un]'), del = e.target.closest('[data-ldel]');
    if (ret) {
      const id = +ret.dataset.id, to = ret.dataset.ret, loan = state.loans.find(l => l.id === id);
      let notes;
      if (to === 'cash') { notes = await pickCash({ title: 'Which notes did you get back?', amount: parseNum(loan.amount), giving: false }); if (!notes) return; }
      if (returnLoan(id, to, notes)) toast(`Returned to ${ACC_NAME[to]}`);
    }
    if (un) {
      const id = +un.dataset.un;
      if (unreturnLoan(id) === 'notes') {
        const loan = state.loans.find(l => l.id === id), notes = await pickCash({ title: 'Which notes leave your cash?', amount: parseNum(loan.amount) });
        if (notes) unreturnLoan(id, notes);
      }
    }
    if (del) { if (await confirmBox({ title: 'Delete this entry?', msg: 'If it was not returned, the money goes back to where it came from.', ok: 'Delete', danger: true })) deleteLoan(+del.dataset.ldel); }
  });

  function update() {
    r.eye.innerHTML = icon(state.hideBalance ? 'eyeoff' : 'eye');
    const p = seg.get(), g = state.goal;
    if (p === 2) {
      const list = achievements(), got = list.filter(x => x.done).length;
      r.aCount.textContent = `${got}/${list.length}`;
      const next = list.filter(x => !x.done && x.p < 1).sort((a, b) => b.p - a.p)[0];
      r.aNext.textContent = next ? `${next.title} · ${next.desc} · ${Math.floor(next.p * 100)}%` : 'All unlocked';
      r.aCats.innerHTML = GROUPS.map(([k, label]) => `<button class="chip ${k === group ? 'on' : ''}" data-cat="${k}">${label}</button>`).join('');
      r.aList.innerHTML = list.filter(x => x.group === group).map(x => `<div class="award ${x.done ? 'got' : ''}"><span class="ico">${icon(x.done ? x.icon : 'lock')}</span><b>${x.title}</b><small>${x.desc}</small><i style="--p:${x.p.toFixed(3)}"></i></div>`).join('');
    }
    if (p === 0) {
      r.gMsg.textContent = motivation();
      const stats = goalStats(), saved = goalSavedTotal(), left = g ? Math.max(0, g.target - saved) : 0;
      const pct = g && g.target ? Math.min(1, saved / g.target) : 0, C = 2 * Math.PI * 54;
      const st = calcMonthStats(curKey()), months = st.gross > 0 && left > 0 ? Math.ceil(left / st.gross) : 0;
      const box = g && g.box, old = g && !g.box;
      if (!g) r.gHero.innerHTML = `<div class="eyebrow">Dream box</div><div style="font-size:22px;font-weight:800;letter-spacing:-.03em;margin:6px 0 4px">Start your box</div><div class="hrs">Set a target, then put real notes in it.</div>`;
      else r.gHero.innerHTML = `<div style="display:grid;grid-template-columns:104px minmax(0,1fr);gap:16px;align-items:center">
        <div class="gring"><svg viewBox="0 0 132 132"><defs><linearGradient id="gg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7cf5d2"/><stop offset=".55" stop-color="#6bb6ff"/><stop offset="1" stop-color="#b48cff"/></linearGradient></defs><circle class="tr" cx="66" cy="66" r="54"/><circle class="pg" cx="66" cy="66" r="54" stroke="url(#gg)" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}"/></svg><div class="mid num">${Math.round(pct * 100)}%</div></div>
        <div style="min-width:0;display:grid;gap:10px"><div><div class="hrs">Saved</div><div class="num v" style="font-size:22px;font-weight:800;letter-spacing:-.03em">${mask(fmt(saved) + ' ₽')}</div></div>
        <div><div class="hrs">Still needed</div><div class="num v" style="font-size:17px;font-weight:800;letter-spacing:-.02em;color:var(--ink2)">${mask(fmt(left) + ' ₽')}</div></div>
        <div class="hrs">${box ? `${stats.done} notes inside` : 'old squares'}${months ? ` · ~${months} mo of this pay` : ''}</div></div></div>${left === 0 ? '<div class="hint ok" style="margin-top:12px">Target reached — congratulations!</div>' : ''}`;
      r.gSetup.hidden = !old;
      const inside = box ? boxNotes(g.box) : [];
      r.gInv.hidden = !box; r.gMoves.hidden = !box; r.gTake.disabled = !inside.length;
      r.gInv.innerHTML = box ? `<div class="invhd"><span class="eyebrow">In the box</span><b class="num">${noteCount(g.box)} notes</b></div>` + (inside.length
        ? `<div class="inv">${inside.map(n => `<div class="tag n${n.cur === 'RUB' ? n.denom : 'fx'}"><b class="num">${faceLabel(n.cur, n.denom)} <em>× ${n.count}</em></b><small class="num">${mask(fmt(n.value) + ' ₽')}</small></div>`).join('')}</div>`
        : '<div class="hrs">Empty. Tap “Put in”, or tap a square below.</div>') : '';
      const mix = g ? g.mix || 'mix' : draftMix;
      r.gMix.innerHTML = ['mix', ...BOX_SQUARES].map(v => `<button class="chip ${String(v) === String(mix) ? 'on' : ''}" data-mix="${v}">${v === 'mix' ? 'Mix' : fmt(v)}</button>`).join('');
      if (g) { if (document.activeElement !== r.gTitle) r.gTitle.value = g.title || ''; if (document.activeElement !== r.gTarget) r.gTarget.value = g.target; }
      r.gEdit.hidden = !g; r.gForm.hidden = !!g && !editing;
      r.gEdit.innerHTML = icon(editing ? 'check' : 'goal') + (editing ? 'Done' : 'Plan settings');
      r.gClear.hidden = !box || !editing || !inside.length;
      const plan = box ? planSquares(left, mix) : [];
      const sig = box ? JSON.stringify([inside.map(n => [n.cur, n.denom, n.count]), plan.length, mix, left]) : '';
      if (sig !== gridSig) {
        gridSig = sig;
        const cell = (cur, d, done) => `<button class="cell num ${done ? 'done' : ''} n${cur === 'RUB' ? d : 'fx'}" data-c="${cur}" data-v="${d}">${cur === 'RUB' ? fmt(d) : faceLabel(cur, d)}</button>`;
        r.gGrid.innerHTML = box ? inside.map(n => cell(n.cur, n.denom, true).repeat(Math.min(n.count, 400))).join('') + plan.map(v => cell('RUB', v, false)).join('') : '';
      }
    } else if (p === 1) {
      r.lTotal.textContent = mask(`${fmt(loansOutstanding())} ₽`);
      r.lSrc.innerHTML = chipHtml(loanSrc, 'data-l');
      const sorted = [...state.loans].sort((a, b) => (a.returned - b.returned) || b.id - a.id);
      r.lList.innerHTML = sorted.length ? sorted.map(l => {
        const back = l.returned ? `<button class="chip" style="height:32px;padding:0 12px;font-size:12px" data-un="${l.id}">Undo</button>`
          : ACC_KEYS.map(k => `<button class="ib" style="width:34px;height:34px" data-ret="${k}" data-id="${l.id}" title="Returned to ${ACC_NAME[k]}" aria-label="Returned to ${ACC_NAME[k]}">${icon(ACC_ICON[k], 16)}</button>`).join('');
        return `<div class="row" style="grid-template-columns:minmax(0,1fr) auto;${l.returned ? 'opacity:.55' : ''}">
          <div class="l"><b class="v" dir="auto">${esc(l.name)}${l.returned ? ' ✓' : ''}</b><small class="v">${shortDate(l.date)}${l.returned ? ` → back to ${ACC_NAME[l.returnedTo] || 'Bank'}` : ` · from ${ACC_NAME[l.src] || 'Cash'}`}</small></div>
          <div style="display:flex;align-items:center;gap:6px;min-width:0"><b class="num v" style="font-size:14.5px;color:${l.returned ? 'var(--ink3)' : 'var(--rose)'};${l.returned ? 'text-decoration:line-through' : ''}">${mask(fmt(l.amount) + ' ₽')}</b>${back}<button class="ib" style="width:34px;height:34px;color:var(--ink3)" data-ldel="${l.id}" aria-label="Delete">${icon('x', 16)}</button></div></div>`;
      }).join('') : '<div class="empty">Nothing lent out right now</div>';
    }
  }
  return { el: root, update, onShow() { seg.refresh(); editing = false; gridSig = '\0'; update(); } };
}

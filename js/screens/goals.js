// GOALS — the dream box (tick squares move real money) and the "lent out" ledger.
import { state, commit, curKey, scheduleSave } from '../core/store.js';
import { calcMonthStats, goalSavedTotal, ACC_KEYS, ACC_NAME, buildGoal, toggleGoalCell, resetGoalProgress, addLoan, returnLoan, unreturnLoan, deleteLoan, loansOutstanding } from '../core/calc.js';
import { parseNum, fmt, esc, shortDate } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { $, $$, el, countTo, fit, segmented, toast, shake, enter } from '../ui/kit.js';
import { mask, confirmBox } from '../ui/common.js';
import { achievements, motivation, goalStats, GROUPS } from '../core/achievements.js';

const ACC_ICON = { cash: 'cash', bank: 'bank', plus: 'spark' };
const chipHtml = (sel, attr, extra = '') => ACC_KEYS.map(k => `<button class="chip ${k === sel ? 'on' : ''}" ${attr}="${k}">${icon(ACC_ICON[k])}${ACC_NAME[k]}</button>`).join('') + extra;

export default function create(ctx) {
  const root = el(`<section class="screen" id="s-goals">
    <header class="top rise"><div class="ttl"><div class="eyebrow">Plans & people</div><h1 class="h1">Goals</h1></div><div class="act"><button class="ib" data-r="eye" aria-label="Hide balance"></button></div></header>
    <div class="rise" data-r="seg"></div>

    <div data-p="0" class="stack" style="margin-top:8px">
      <section class="glass pad rise" data-r="gHero"></section>
      <div class="dmsg card rise" data-r="gMsg"></div>
      <button class="btn block rise" data-r="gEdit" style="height:40px" hidden></button>
      <section class="glass sm pad rise" style="display:grid;gap:10px" data-r="gForm">
        <label class="fld"><span>Dream name</span><input class="in" data-r="gTitle" maxlength="28" placeholder="My dream" dir="auto"></label>
        <div class="grid2"><label class="fld"><span>Target ₽</span><input class="in c num" inputmode="numeric" data-r="gTarget" placeholder="100000"></label><label class="fld"><span>Squares</span><input class="in c num" inputmode="numeric" data-r="gSteps" placeholder="auto"></label></div>
        <div><div class="eyebrow" style="margin:0 0 6px 4px">Money comes from</div><div class="chips" data-r="gSrc"></div></div>
        <button class="btn pri block" data-r="gBuild"></button>
      </section>
      <div class="cells rise" data-r="gGrid"></div>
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
  r.gBuild.innerHTML = icon('spark') + '<span>Generate squares</span>'; r.gClear.innerHTML = icon('refresh') + 'Clear all ticks'; r.lAdd.innerHTML = icon('plus') + 'Note it';
  const seg = segmented(r.seg, ['Dream box', 'Lent out', 'Awards'], i => { panels.forEach((p, k) => { p.hidden = k !== i; }); enter(panels[i]); update(); });
  let draftSrc = 'bank', loanSrc = 'cash', gridSig = '', editing = false, group = 'dream';
  r.aCats.addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (b) { group = b.dataset.cat; update(); enter(r.aList); } });
  r.gEdit.addEventListener('click', () => { editing = !editing; update(); if (editing) enter(r.gForm); });

  // ── dream ──
  r.gSrc.addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (!b) return; if (state.goal) { state.goal.src = b.dataset.g; commit(); } else { draftSrc = b.dataset.g; update(); } });
  r.gTitle.addEventListener('input', () => { if (state.goal) { state.goal.title = r.gTitle.value.slice(0, 28); scheduleSave(); } });
  r.gBuild.addEventListener('click', async () => {
    if (state.goal && goalSavedTotal() > 0 && !(await confirmBox({ title: 'Build a new plan?', msg: 'Your ticked squares will be cleared and the money returns to its account.', ok: 'Build new', danger: true }))) return;
    if (state.goal && goalSavedTotal() > 0) resetGoalProgress();
    const res = buildGoal(r.gTarget.value, r.gSteps.value, draftSrc);
    if (!res.ok) return shake(r.gTarget);
    if (r.gTitle.value.trim()) state.goal.title = r.gTitle.value.trim().slice(0, 28);
    editing = false;
    commit();
  });
  r.gGrid.addEventListener('click', e => {
    const b = e.target.closest('[data-i]'); if (!b) return;
    const i = +b.dataset.i, was = !!state.goal.done[i];
    if (!toggleGoalCell(i)) return shake(b);
    const s = goalStats();
    if (!was) toast(`+${fmt(state.goal.amounts[i])} ₽ to your dream`, { icon: 'goal', sub: `${s.done}/${s.total} squares · ${fmt(s.left)} ₽ left`, end: `${Math.round(s.pct * 100)}%` });
  });
  r.gClear.addEventListener('click', async () => { if (await confirmBox({ title: 'Clear every tick?', msg: 'The money goes back to your account.', ok: 'Clear', danger: true })) resetGoalProgress(); });

  // ── loans ──
  r.lSrc.addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (b) { loanSrc = b.dataset.l; update(); } });
  r.lAdd.addEventListener('click', () => {
    const res = addLoan(r.lName.value, r.lAmt.value, loanSrc);
    if (!res.ok) { shake(r.lAmt); if (res.why === 'funds') { r.lAmt.value = ''; r.lAmt.placeholder = 'Not enough ' + ACC_NAME[loanSrc]; setTimeout(() => { r.lAmt.placeholder = '0'; }, 2200); } return; }
    r.lName.value = ''; r.lAmt.value = ''; toast(`${res.name} noted — ${fmt(res.amount)} ₽`);
  });
  r.lList.addEventListener('click', async e => {
    const ret = e.target.closest('[data-ret]'), un = e.target.closest('[data-un]'), del = e.target.closest('[data-ldel]');
    if (ret) { returnLoan(+ret.dataset.id, ret.dataset.ret); toast(`Returned to ${ACC_NAME[ret.dataset.ret]}`); }
    if (un) unreturnLoan(+un.dataset.un);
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
      const saved = goalSavedTotal(), left = g ? Math.max(0, g.target - saved) : 0, doneN = g ? g.done.filter(Boolean).length : 0;
      const pct = g && g.target ? Math.min(1, saved / g.target) : 0, C = 2 * Math.PI * 54;
      const st = calcMonthStats(curKey()), months = st.gross > 0 && left > 0 ? Math.ceil(left / st.gross) : 0;
      if (!g) r.gHero.innerHTML = `<div class="eyebrow">Dream box</div><div style="font-size:22px;font-weight:800;letter-spacing:-.03em;margin:6px 0 4px">Draw your squares</div><div class="hrs">Set a target, tap generate — every tick moves real money into the box.</div>`;
      else r.gHero.innerHTML = `<div style="display:grid;grid-template-columns:104px minmax(0,1fr);gap:16px;align-items:center">
        <div class="gring"><svg viewBox="0 0 132 132"><defs><linearGradient id="gg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7cf5d2"/><stop offset=".55" stop-color="#6bb6ff"/><stop offset="1" stop-color="#b48cff"/></linearGradient></defs><circle class="tr" cx="66" cy="66" r="54"/><circle class="pg" cx="66" cy="66" r="54" stroke="url(#gg)" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}"/></svg><div class="mid num">${Math.round(pct * 100)}%</div></div>
        <div style="min-width:0;display:grid;gap:10px"><div><div class="hrs">Saved</div><div class="num v" style="font-size:22px;font-weight:800;letter-spacing:-.03em">${mask(fmt(saved) + ' ₽')}</div></div>
        <div><div class="hrs">Still needed</div><div class="num v" style="font-size:17px;font-weight:800;letter-spacing:-.02em;color:var(--ink2)">${mask(fmt(left) + ' ₽')}</div></div>
        <div class="hrs">${doneN} / ${g.amounts.length} squares${months ? ` · ~${months} mo of this pay` : ''}</div></div></div>${left === 0 ? '<div class="hint ok" style="margin-top:12px">Target reached — congratulations!</div>' : ''}`;
      r.gSrc.innerHTML = chipHtml(g ? g.src : draftSrc, 'data-g', `<button class="chip ${(g ? g.src : draftSrc) === 'none' ? 'on' : ''}" data-g="none">Track only</button>`);
      if (g) { if (document.activeElement !== r.gTitle) r.gTitle.value = g.title || ''; if (document.activeElement !== r.gTarget) r.gTarget.value = g.target; if (document.activeElement !== r.gSteps) r.gSteps.value = g.amounts.length; }
      r.gBuild.lastElementChild.textContent = g ? 'Build a new plan' : 'Generate squares';
      r.gEdit.hidden = !g; r.gForm.hidden = !!g && !editing;
      r.gEdit.innerHTML = icon(editing ? 'check' : 'goal') + (editing ? 'Done' : 'Plan settings');
      r.gClear.hidden = !g || !editing || doneN === 0;
      const sig = g ? g.amounts.join(',') : '';
      if (sig !== gridSig) { gridSig = sig; r.gGrid.innerHTML = g ? g.amounts.map((v, i) => `<button class="cell num ${g.done[i] ? 'done' : ''}" data-i="${i}">${fmt(v)}</button>`).join('') : ''; }
      else if (g) $$('.cell', r.gGrid).forEach((c, i) => c.classList.toggle('done', !!g.done[i]));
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

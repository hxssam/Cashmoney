// WORK — calendar heat-map, shift calculator, payroll (advance / salary + notes received), closed-month archive.
import { state, commit, curKey, curMonth, YEARS, splitKey, daysInMonth, weekdayOf, monthLabel, scheduleSave } from '../core/store.js';
import { MONTHS, MK, RUB_DENOMS } from '../core/data.js';
import { calcMonthStats, effNotes, stepRecv, recvAuto, recvAllBank, commitPay, schedulePayCommit } from '../core/calc.js';
import { parseNum, fmt, esc, todayStr, defaultTimeRangeForHours, sumNotes } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { $, $$, el, countTo, segmented, press, sheet, toast, shake, enter } from '../ui/kit.js';
import { mask, maskShort, confirmBox } from '../ui/common.js';

const csvCell = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const kd = d => (d >= 1000 ? d / 1000 + 'k' : d);

export default function create(ctx) {
  const root = el(`<section class="screen" id="s-work">
    <header class="top rise"><div class="ttl"><div class="eyebrow" data-r="eyebrow">Shifts & payroll</div><h1 class="h1" data-r="title">Work</h1></div>
      <div class="act"><button class="ib" data-r="pin" aria-label="Pin month"></button></div></header>
    <div class="rise" style="display:grid;gap:6px;grid-template-columns:minmax(0,1fr)"><div class="chips" data-r="years"></div><div class="chips" data-r="months"></div></div>
    <section class="glass sm pad rise" style="margin-top:8px;padding:10px 14px"><div class="kpis" style="margin-top:0">
      <div class="kpi"><small>Hours</small><b class="v num" data-r="k0"></b></div><div class="kpi"><small>Shifts</small><b class="v num" data-r="k1"></b></div>
      <div class="kpi"><small>Earned</small><b class="v num" data-r="k2"></b></div><div class="kpi"><small>Left</small><b class="v num" data-r="k3"></b></div></div></section>
    <div class="rise" data-r="seg" style="margin-top:8px"></div>

    <div data-p="0" style="margin-top:8px"><section class="glass sm pad rise"><div class="wk" data-r="wk"></div><div class="cal" data-r="cal"></div><div class="hint" style="margin-top:9px">Tap a day to set its hours</div></section></div>

    <div data-p="1" class="stack" style="margin-top:8px" hidden>
      <section class="glass sm pad rise" style="display:grid;gap:10px">
        <div class="grid2"><label class="fld"><span>Start</span><input type="time" class="in c num" data-r="sStart" value="12:00"></label><label class="fld"><span>End</span><input type="time" class="in c num" data-r="sEnd" value="02:00"></label></div>
        <div class="grid3"><label class="fld"><span>Break h</span><input class="in c num" inputmode="decimal" data-r="sBrk" value="0"></label><label class="fld"><span>Net hours</span><input class="in c num" inputmode="decimal" data-r="sNet"></label><label class="fld"><span>Rate ₽/h</span><input class="in c num" inputmode="decimal" data-r="sRate"></label></div>
        <div class="tile" style="padding:14px;display:grid;gap:4px;text-align:center"><div class="eyebrow">This shift pays</div><div class="num v" data-r="sPay" style="font-size:32px;font-weight:800;letter-spacing:-.04em">0 ₽</div><div class="hrs num v" data-r="sConv"></div></div>
        <div><div class="eyebrow" style="margin:0 0 8px 4px">Log it on day</div><div class="chips" data-r="days"></div></div>
        <button class="btn pri block" data-r="sSave"></button>
      </section></div>

    <div data-p="2" class="stack" style="margin-top:8px" hidden>
      <section class="glass sm pad rise" style="display:grid;gap:10px">
        <div style="display:grid;grid-template-columns:minmax(0,1.7fr) minmax(0,1fr);gap:8px"><label class="fld"><span>Position</span><input class="in" data-r="role" placeholder="e.g. Chef (Шеф)" dir="auto"></label><label class="fld"><span>Rate ₽/h</span><input class="in c num" inputmode="decimal" data-r="rate" placeholder="0"></label></div>
        <div class="chips" data-r="roles"></div>
        <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px"><label class="fld"><span>Adv. day</span><input class="in c num" inputmode="numeric" data-r="pd1"></label><label class="fld"><span>Adv. ₽</span><input class="in c num" inputmode="decimal" data-r="pa1" placeholder="0"></label><label class="fld"><span>Sal. day</span><input class="in c num" inputmode="numeric" data-r="pd2"></label><label class="fld"><span>Sal. ₽</span><input class="in c num" inputmode="decimal" data-r="pa2" placeholder="0"></label></div>
      </section>
      <div class="rise" data-r="slseg"></div>
      <div class="stack" data-r="recv"></div>
    </div>

    <div data-p="3" class="stack" style="margin-top:8px" hidden>
      <button class="btn pri block rise" data-r="close"></button>
      <div class="rlist rise" data-r="archive"></div>
      <button class="btn block rise" data-r="csv"></button>
    </div>
  </section>`);
  const r = {}; $$('[data-r]', root).forEach(n => r[n.dataset.r] = n);
  const panels = $$('[data-p]', root);
  r.pin.addEventListener('click', () => { state.ui.pinnedMonth = state.ui.pinnedMonth === curKey() ? '' : curKey(); commit(); toast(state.ui.pinnedMonth ? `${monthLabel(curKey())} pinned — opens first` : 'Unpinned'); });
  r.sSave.innerHTML = icon('check') + 'Save to calendar';
  r.close.innerHTML = icon('archive') + '<span></span>';
  r.csv.innerHTML = icon('down') + 'Export closed months (Excel)';
  const seg = segmented(r.seg, ['Calendar', 'Shift', 'Pay', 'Archive'], i => { panels.forEach((p, k) => { p.hidden = k !== i; }); enter(panels[i]); update(); });

  // weekday header (Mon first — Russian week)
  r.wk.innerHTML = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((w, i) => `<span class="${i > 4 ? 'we' : ''}">${w}</span>`).join('');

  // ── pickers ──
  r.years.addEventListener('click', e => { const b = e.target.closest('[data-y]'); if (b) { state.selectedYear = +b.dataset.y; commit(); } });
  r.months.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) { state.selectedMonth = b.dataset.m; commit(); } });
  r.days.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (b) { logDay = +b.dataset.d; drawDays(true); } });
  let logDay = new Date().getDate();
  function centerChip(box) { const a = box.querySelector('.on'); if (a && box.clientWidth) box.scrollLeft = a.offsetLeft - box.clientWidth / 2 + a.offsetWidth / 2; }
  let daySig = '';
  function drawDays(force) {
    const n = daysInMonth(curKey()); logDay = Math.min(logDay, n);
    const sig = curKey() + '|' + logDay; if (!force && sig === daySig && r.days.firstElementChild) return; daySig = sig;
    r.days.innerHTML = Array.from({ length: n }, (_, i) => `<button class="chip ${i + 1 === logDay ? 'on' : ''}" style="min-width:42px;justify-content:center;padding:0 10px" data-d="${i + 1}">${i + 1}</button>`).join('');
    centerChip(r.days);
  }

  // ── calendar & day sheet ──
  r.cal.addEventListener('click', e => { const b = e.target.closest('[data-day]'); if (b) openDay(+b.dataset.day); });
  function openDay(day) {
    const cur = curMonth();
    const existing = cur.days[day] || '';
    const t = (cur.times && cur.times[day]) ? cur.times[day] : defaultTimeRangeForHours(existing);
    let st = '12:00', et = '02:00';
    if (t && t.includes('→')) { [st, et] = t.split('→').map(s => s.trim()); }
    const body = el(`<div style="display:grid;gap:14px"><div class="grid2"><label class="fld"><span>Start</span><input type="time" class="in c num" data-st value="${st}"></label><label class="fld"><span>End</span><input type="time" class="in c num" data-et value="${et}"></label></div>
      <label class="fld"><span>Hours worked</span><input class="in c num" inputmode="decimal" data-h value="${existing}" placeholder="0"></label>
      <div class="grid2"><button class="btn danger" data-clear>Clear day</button><button class="btn pri" data-save>Save</button></div></div>`);
    const S = $('[data-st]', body), E = $('[data-et]', body), H = $('[data-h]', body);
    const calc = () => { if (!S.value || !E.value) return; const [sH, sM] = S.value.split(':').map(Number), [eH, eM] = E.value.split(':').map(Number); let d = (eH + eM / 60) - (sH + sM / 60); if (d <= 0) d += 24; H.value = Math.max(0, Math.round(d * 100) / 100); };
    S.addEventListener('input', calc); E.addEventListener('input', calc);
    const sh = sheet({ title: `${weekdayOf(curKey(), day)} ${day} · ${monthLabel(curKey())}`, body });
    $('[data-save]', body).addEventListener('click', () => {
      if (!cur.times) cur.times = {};
      const hrs = parseNum(H.value);
      if (hrs > 0) { cur.days[day] = hrs; cur.times[day] = `${S.value || '12:00'}→${E.value || '02:00'}`; } else { delete cur.days[day]; delete cur.times[day]; }
      commit(); sh.close();
    });
    $('[data-clear]', body).addEventListener('click', () => { delete cur.days[day]; if (cur.times) delete cur.times[day]; commit(); sh.close(); });
  }

  // ── shift calculator (state.ui.shift persists like before) ──
  const SF = { start: r.sStart, end: r.sEnd, brk: r.sBrk, rate: r.sRate, net: r.sNet };
  function saveShiftForm() { state.ui.shift = { start: r.sStart.value, end: r.sEnd.value, brk: r.sBrk.value, rate: r.sRate.value, net: r.sNet.value }; scheduleSave(); }
  function fromTimes() {
    if (!r.sStart.value || !r.sEnd.value) return;
    const [sH, sM] = r.sStart.value.split(':').map(Number), [eH, eM] = r.sEnd.value.split(':').map(Number);
    let diff = (eH + eM / 60) - (sH + sM / 60); if (diff <= 0) diff += 24;
    r.sNet.value = Math.max(0, Math.round((diff - parseNum(r.sBrk.value)) * 100) / 100);
    fromDirect();
  }
  function fromDirect() {
    const net = Math.max(0, parseNum(r.sNet.value)), rate = parseNum(r.sRate.value), pay = net * rate;
    const usd = pay / (parseNum(state.rates.usdRub) || 80.53), egp = usd * (parseNum(state.rates.usdEgp) || 56.12);
    r.sPay.textContent = mask(`${fmt(pay)} ₽`);
    r.sConv.textContent = mask(`$${fmt(usd, 2)}  ·  ${fmt(egp, 0)} EGP`);
    saveShiftForm(); return net;
  }
  [r.sStart, r.sEnd, r.sBrk].forEach(i => i.addEventListener('input', fromTimes));
  [r.sNet, r.sRate].forEach(i => i.addEventListener('input', fromDirect));
  r.sSave.addEventListener('click', () => {
    const hours = fromDirect();
    if (!(hours > 0)) return shake(r.sNet);
    const cur = curMonth(); if (!cur.times) cur.times = {};
    const day = Math.min(logDay, daysInMonth(curKey()));
    cur.days[day] = hours; cur.times[day] = `${r.sStart.value || '12:00'}→${r.sEnd.value || '02:00'}`;
    const rv = parseNum(r.sRate.value); if (!cur.rate && rv > 0) cur.rate = rv;
    commit(); toast(`Day ${day} saved — ${hours}h`);
  });
  (function restore() {
    const f = state.ui.shift;
    if (f) { if (f.start) r.sStart.value = f.start; if (f.end) r.sEnd.value = f.end; if (f.brk !== undefined) r.sBrk.value = f.brk; if (f.net !== undefined && f.net !== '') r.sNet.value = f.net; if (f.rate) r.sRate.value = f.rate; }
    const mr = curMonth().rate; if (mr !== '' && mr !== undefined) r.sRate.value = mr;
    if (!f) fromTimes(); else fromDirect();
  })();

  // ── payroll ──
  r.roles.addEventListener('click', e => {
    const del = e.target.closest('[data-rdel]'), pick = e.target.closest('[data-rp]'), add = e.target.closest('[data-radd]');
    if (del) { e.stopPropagation(); state.roles.splice(+del.dataset.rdel, 1); commit(); return; }
    if (pick) { curMonth().role = state.roles[+pick.dataset.rp]; commit(); return; }
    if (add) { const v = r.role.value.trim(); if (v && !state.roles.includes(v)) state.roles.push(v); commit(); }
  });
  function meta() {
    const cur = curMonth();
    cur.role = r.role.value;
    cur.rate = r.rate.value === '' ? '' : parseNum(r.rate.value);
    cur.payDay1 = Math.min(31, Math.max(1, parseInt(r.pd1.value) || 28));
    cur.payDay2 = Math.min(31, Math.max(1, parseInt(r.pd2.value) || 15));
    cur.pay1 = parseNum(r.pa1.value); cur.pay2 = parseNum(r.pa2.value);
    commit(); schedulePayCommit();
  }
  [r.role, r.rate, r.pd1, r.pd2, r.pa1, r.pa2].forEach(i => i.addEventListener('input', meta));
  function drawRecv() {
    const x = curMonth();
    r.recv.innerHTML = [1, 2].map(sl => `<section class="glass sm slot rise" data-sl="${sl}">
      <h4>${icon('cash')}<span class="v">Notes you took</span><span style="margin-left:auto;display:flex;gap:6px"><button class="btn sm" data-auto>Auto</button><button class="btn sm" data-allbank>All to bank</button></span></h4>
      <div class="nsel">${RUB_DENOMS.map(d => `<div><small>${kd(d)}</small><button class="p" data-st="${d}" data-v="1">+</button><b data-n="${d}">0</b><button data-st="${d}" data-v="-1">−</button></div>`).join('')}</div>
      <div class="hint" data-hint></div>
      </section>`).join('');
    $$('[data-st]', r.recv).forEach(b => { const sl = +b.closest('[data-sl]').dataset.sl; press(b, () => stepRecv(sl, +b.dataset.st, +b.dataset.v)); });
    $$('[data-auto]', r.recv).forEach(b => b.addEventListener('click', () => recvAuto(+b.closest('[data-sl]').dataset.sl)));
    $$('[data-allbank]', r.recv).forEach(b => b.addEventListener('click', () => recvAllBank(+b.closest('[data-sl]').dataset.sl)));
  }
  drawRecv();
  segmented(r.slseg, ['Advance notes', 'Salary notes'], i => { $$('[data-sl]', r.recv).forEach(c => { c.hidden = +c.dataset.sl !== i + 1; }); });
  $$('[data-sl]', r.recv).forEach(c => { c.hidden = +c.dataset.sl !== 1; });
  function fillRecv() {
    const x = curMonth();
    [1, 2].forEach(sl => {
      const card = $(`[data-sl="${sl}"]`, r.recv), A = parseNum(x['pay' + sl]), N = effNotes(x, sl), cash = sumNotes(N), ap = x['ap' + sl] || { amt: 0, notes: {} };
      const synced = ap.amt === A && RUB_DENOMS.every(d => (ap.notes[d] || 0) === (N[d] || 0));
      RUB_DENOMS.forEach(d => { $(`[data-n="${d}"]`, card).textContent = N[d] || 0; });
      const h = $('[data-hint]', card);
      h.textContent = A > 0 ? `Cash ${fmt(cash)} ₽ → your notes · Bank ${fmt(A - cash)} ₽ → account ${synced ? '' : '…'}` : 'Enter the amount above first';
      h.classList.toggle('ok', A > 0 && synced);
    });
  }

  // ── archive ──
  r.close.addEventListener('click', async () => {
    const key = curKey(), m = curMonth(), st = calcMonthStats(key);
    if (!st.hours && !parseNum(m.pay1) && !parseNum(m.pay2)) {
      if (!(await confirmBox({ title: 'Close month?', msg: `${monthLabel(key)} has no hours or payments yet. Close it anyway?`, ok: 'Close it' }))) return;
    }
    const rec = { key, label: monthLabel(key), role: m.role || '—', rate: parseNum(m.rate), hours: st.hours, shifts: st.shifts, gross: st.gross,
      payLbl1: 'Advance', payLbl2: 'Salary', payDay1: parseNum(m.payDay1), payDay2: parseNum(m.payDay2), pay1: parseNum(m.pay1), pay2: parseNum(m.pay2),
      remaining: st.remaining, closedAt: new Date().toISOString() };
    const i = state.closedMonths.findIndex(x => x.key === key);
    if (i >= 0) state.closedMonths[i] = rec; else state.closedMonths.push(rec);
    commit(); toast(`${monthLabel(key)} closed & saved`);
  });
  r.archive.addEventListener('click', async e => {
    const pr = e.target.closest('[data-pdf]'), del = e.target.closest('[data-del]');
    if (pr) printReport(pr.dataset.pdf);
    if (del) { if (await confirmBox({ title: 'Delete record?', msg: 'This removes the closed-month record. Your shifts stay untouched.', ok: 'Delete', danger: true })) { state.closedMonths = state.closedMonths.filter(x => x.key !== del.dataset.del); commit(); } }
  });
  r.csv.addEventListener('click', () => {
    if (!state.closedMonths.length) return toast('No closed months yet');
    const rows = [...state.closedMonths].sort((a, b) => a.key < b.key ? -1 : 1);
    const header = ['Month', 'Role', 'Rate (₽/hr)', 'Hours', 'Shifts', 'Gross (₽)', 'Advance Label', 'Advance Day', 'Advance (₽)', 'Salary Label', 'Salary Day', 'Salary (₽)', 'Remaining (₽)', 'Closed On'];
    const lines = [header.map(csvCell).join(',')];
    rows.forEach(x => lines.push([x.label, x.role, x.rate, x.hours, x.shifts, Math.round(x.gross), x.payLbl1, x.payDay1, Math.round(x.pay1), x.payLbl2, x.payDay2, Math.round(x.pay2), Math.round(x.remaining), x.closedAt ? x.closedAt.slice(0, 10) : ''].map(csvCell).join(',')));
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'hossam_pro_closed_months.csv'; a.click();
    toast('Excel file ready — check Downloads');
  });
  function printReport(key) {
    const x = state.closedMonths.find(v => v.key === key); if (!x) return;
    const R = v => `${Math.round(v).toLocaleString('en-US')} ₽`;
    const pr = $('#print');
    pr.innerHTML = `<div class="brand"><img src="icons/icon-192.png" alt=""><div><div style="font-weight:800;font-size:18px">Hossam Pro</div><div style="color:#666;font-size:12px">Generated ${todayStr()}</div></div></div>
      <h1>${esc(x.label)} — Payroll Report</h1><div class="meta">Closed ${x.closedAt ? x.closedAt.slice(0, 10) : todayStr()}</div>
      <table><tr><th>Position</th><td>${esc(x.role)}</td></tr><tr><th>Rate</th><td>${x.rate ? x.rate + ' ₽/hr' : '—'}</td></tr><tr><th>Hours</th><td>${x.hours}</td></tr><tr><th>Shifts</th><td>${x.shifts}</td></tr>
      <tr><th>Gross earnings</th><td>${R(x.gross)}</td></tr><tr><th>${esc(x.payLbl1 || 'Advance')} (day ${x.payDay1 || '—'})</th><td>${R(x.pay1)}</td></tr><tr><th>${esc(x.payLbl2 || 'Salary')} (day ${x.payDay2 || '—'})</th><td>${R(x.pay2)}</td></tr>
      <tr class="tot"><td>Remaining</td><td>${R(x.remaining)}</td></tr></table>`;
    setTimeout(() => window.print(), 60);
  }

  // ── render ──
  let lastKey = '', roleSig = '';
  function update() {
    const key = curKey(), cur = curMonth(), st = calcMonthStats(key), { year, mon } = splitKey(key);
    r.title.textContent = mon + ' ' + year;
    r.pin.innerHTML = icon('pin'); r.pin.style.color = state.ui.pinnedMonth === key ? 'var(--amber)' : '';
    if (state.ui.pinnedMonth === key) $('svg', r.pin).setAttribute('fill', 'currentColor');
    if (lastKey !== key) {
      r.years.innerHTML = YEARS().map(y => `<button class="chip ${y === state.selectedYear ? 'on' : ''}" data-y="${y}">${y}</button>`).join('');
      r.months.innerHTML = MONTHS.map(m => `<button class="chip ${m === state.selectedMonth ? 'on' : ''}" data-m="${m}">${m}</button>`).join('');
      centerChip(r.years); centerChip(r.months);
    }
    r.k0.textContent = +st.hours.toFixed(2); r.k1.textContent = st.shifts; r.k2.textContent = maskShort(fmt(st.gross)); r.k3.textContent = maskShort(fmt(st.remaining));
    const p = seg.get();
    if (p === 0) {
      const n = daysInMonth(key), first = (new Date(year, MONTHS.indexOf(mon), 1).getDay() + 6) % 7, now = new Date();
      const isNow = year === now.getFullYear() && MONTHS.indexOf(mon) === now.getMonth();
      let max = 0; for (let d = 1; d <= n; d++) max = Math.max(max, parseNum(cur.days[d]));
      let h = '<span class="day blank"></span>'.repeat(first);
      for (let d = 1; d <= n; d++) {
        const v = parseNum(cur.days[d]), wd = weekdayOf(key, d);
        h += `<button class="day ${v > 0 ? 'w' : ''} ${isNow && d === now.getDate() ? 't' : ''}" style="--h:${max ? (v / max).toFixed(2) : 0}" data-day="${d}"><u>${d}</u><b class="num">${v > 0 ? +v.toFixed(1) : '·'}</b></button>`;
      }
      r.cal.innerHTML = h;
    }
    if (p === 1) {
      drawDays();
      const mr = cur.rate; if (mr !== '' && mr !== undefined && document.activeElement !== r.sRate) { r.sRate.value = mr; }
      fromDirect();
    }
    if (p === 2) {
      const set = (i, v) => { if (document.activeElement !== i) i.value = v; };
      set(r.role, cur.role || ''); set(r.rate, (cur.rate !== undefined && cur.rate !== '') ? cur.rate : '');
      set(r.pd1, cur.payDay1 || 28); set(r.pd2, cur.payDay2 || 15); set(r.pa1, cur.pay1 || ''); set(r.pa2, cur.pay2 || '');
      const rsig = state.roles.join('|') + '#' + (cur.role || '');
      if (rsig !== roleSig) { roleSig = rsig; r.roles.innerHTML = state.roles.map((x, i) => `<button class="chip ${x === (cur.role || '') ? 'on' : ''}" data-rp="${i}">${esc(x)}${x === (cur.role || '') ? `<span data-rdel="${i}" style="opacity:.6;margin-left:2px">${icon('x')}</span>` : ''}</button>`).join('') + `<button class="chip" data-radd>${icon('plus')}Save typed</button>`; }
      fillRecv();
    }
    if (p === 3) {
      r.close.lastElementChild.textContent = `Close ${monthLabel(key)}`;
      const rows = [...state.closedMonths].sort((a, b) => a.key < b.key ? 1 : -1);
      r.archive.innerHTML = rows.length ? rows.map(x => `<div class="row" style="grid-template-columns:minmax(0,1fr) auto auto"><div class="l"><b class="v" dir="auto">${esc(x.label)}</b><small class="v">${esc(x.role)} · ${x.hours}h · ${mask(Math.round(x.gross).toLocaleString('en-US') + ' ₽')}</small></div>
        <button class="ib" style="width:38px;height:38px" data-pdf="${x.key}" aria-label="PDF">${icon('file')}</button><button class="ib" style="width:38px;height:38px;color:var(--rose)" data-del="${x.key}" aria-label="Delete">${icon('trash')}</button></div>`).join('') : '<div class="empty">No closed months yet</div>';
    }
    lastKey = key;
  }
  return { el: root, update, onShow() { seg.refresh(); update(); centerChip(r.years); centerChip(r.months); } };
}

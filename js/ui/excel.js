// The Excel report: one Summary sheet + one sheet per month (every day, hours, pay, advance / salary, notes received).
import { state, splitKey, daysInMonth, weekdayOf, monthLabel } from '../core/store.js';
import { calcMonthStats, recvNotes, recvBank } from '../core/calc.js';
import { MONTHS, RUB_DENOMS } from '../core/data.js';
import { parseNum, todayStr, sumNotes } from '../core/util.js';
import { buildXlsx, dateSerial } from '../core/xlsx.js';
import { toast } from './kit.js';

const order = k => { const { year, mon } = splitKey(k); return year * 12 + MONTHS.indexOf(mon); };
const c = (v, s = 'text', f) => (f === undefined ? { v, s } : { v, s, f });
const dayDate = iso => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(iso || ''); return m ? `${m[3]}.${m[2]}.${m[1]}` : ''; };

function monthSheet(key) {
  const m = state.months[key], { year, mon } = splitKey(key), mi = MONTHS.indexOf(mon), n = daysInMonth(key), st = calcMonthStats(key), rate = parseNum(m.rate);
  const closed = state.closedMonths.find(v => v.key === key);
  const rows = [], merges = ['A1:F1', 'A2:F2'];
  rows.push([c(monthLabel(key), 'title')]);
  rows.push([c(closed ? `Closed on ${dayDate(closed.closedAt)}` : 'Month still open', 'sub')]);
  rows.push([c('Position', 'label'), c(m.role || '—'), c(''), c('Rate ₽ / hour', 'label'), c(rate, 'money')]);
  merges.push('B3:C3', 'E3:F3'); rows[2].push(c('', 'money'));
  rows.push([]);
  rows.push(['Date', 'Day', 'Start', 'End', 'Hours', 'Day pay'].map(t => c(t, 'head')));
  const first = rows.length + 1;
  for (let d = 1; d <= n; d++) {
    const h = parseNum(m.days[d]), on = h > 0, t = (m.times && m.times[d]) || '', [a = '', b = ''] = on && t.includes('→') ? t.split('→') : [];
    const r = rows.length + 1, p = on ? '' : 'off';
    rows.push([c(dateSerial(year, mi, d), on ? 'workDate' : 'offDate'), c(weekdayOf(key, d), on ? 'work' : p), c(a, on ? 'work' : p), c(b, on ? 'work' : p),
      c(on ? h : '', on ? 'work' : p), c(on ? h * rate : '', on ? 'workMoney' : 'offMoney', `IF(E${r}="","",E${r}*$E$3)`)]);
  }
  const last = rows.length, tot = last + 1;
  rows.push([c('Total', 'totL'), c('', 'totL'), c('Shifts', 'totN'), c(st.shifts, 'totN', `COUNTIF(E${first}:E${last},">0")`), c(st.hours, 'totN', `SUM(E${first}:E${last})`), c(st.gross, 'totM', `SUM(F${first}:F${last})`)]);
  merges.push(`A${tot}:B${tot}`);
  rows.push([]);

  rows.push([c('Payment of the month', 'h2')]);
  rows.push([c('Payment', 'headL'), c('', 'headL'), c('Day', 'head'), c('Cash notes', 'head'), c('To Bank', 'head'), c('Amount', 'head')]);
  merges.push(`A${rows.length}:B${rows.length}`);
  const pRow = [];
  [['Advance', 1], ['Salary', 2]].forEach(([label, sl]) => {
    pRow.push(rows.length + 1);
    rows.push([c(label), c(''), c(parseNum(m['payDay' + sl]) || '', 'num'), c(sumNotes(recvNotes(m, sl)), 'money'), c(recvBank(m, sl), 'money'), c(parseNum(m['pay' + sl]), 'money')]);
    merges.push(`A${rows.length}:B${rows.length}`);
  });
  const line = (label, v, f, s = 'totM', sl = 'totL') => { rows.push([c(label, sl), c('', sl), c('', sl), c('', sl), c('', sl), c(v, s, f)]); merges.push(`A${rows.length}:E${rows.length}`); return rows.length; };
  const paidR = line('Paid', st.paid, `F${pRow[0]}+F${pRow[1]}`);
  const earnR = line('Earned', st.gross, `F${tot}`, 'money', 'label');
  line('Remaining to receive', st.remaining, `F${earnR}-F${paidR}`);
  rows.push([]);

  rows.push([c('Banknotes received', 'h2')]);
  rows.push([c('Note', 'head'), c('Advance ×', 'head'), c('Salary ×', 'head'), c('Total ₽', 'head')]);
  const nf = rows.length + 1;
  RUB_DENOMS.forEach(d => {
    const r = rows.length + 1, a = recvNotes(m, 1)[d] || 0, b = recvNotes(m, 2)[d] || 0;
    rows.push([c(d, 'money'), c(a, 'num'), c(b, 'num'), c((a + b) * d, 'money', `(B${r}+C${r})*A${r}`)]);
  });
  rows.push([c('Cash total', 'totL'), c('', 'totL'), c('', 'totL'), c(sumNotes(recvNotes(m, 1)) + sumNotes(recvNotes(m, 2)), 'totM', `SUM(D${nf}:D${rows.length})`)]);
  merges.push(`A${rows.length}:C${rows.length}`);
  return { sheet: { name: monthLabel(key), cols: [15, 13, 11, 14, 12, 16], rows, merges, freeze: 5, onePage: true, heights: { 0: 30, 4: 22 } }, cells: { tot, pay: pRow } };
}

export function buildReport() {
  const live = Object.keys(state.months).filter(k => { const s = calcMonthStats(k); return s.hours > 0 || s.paid > 0; });
  const keys = [...new Set([...live, ...state.closedMonths.map(x => x.key)])].sort((a, b) => order(a) - order(b));
  if (!keys.length) return null;
  const sheets = [], rows = [], merges = ['A1:M1', 'A2:M2'];
  rows.push([c('Hossam Pro — Shifts & Pay', 'title')]);
  rows.push([c(`Created ${dayDate(todayStr())}`, 'sub')]);
  rows.push([]);
  rows.push(['Month', 'Position', 'Rate ₽/h', 'Shifts', 'Hours', 'Earned', 'Adv. day', 'Advance', 'Sal. day', 'Salary', 'Paid', 'Remaining', 'Status'].map(t => c(t, 'head')));
  const first = rows.length + 1, sum = { shifts: 0, hours: 0, gross: 0, pay1: 0, pay2: 0, paid: 0, rem: 0 };
  keys.forEach(key => {
    const closed = state.closedMonths.find(v => v.key === key), isLive = live.includes(key), r = rows.length + 1;
    let v, ref = null;
    if (isLive) {
      const m = state.months[key], s = calcMonthStats(key), ms = monthSheet(key);
      sheets.push(ms.sheet); ref = { q: `'${ms.sheet.name}'!`, ...ms.cells };
      v = { role: m.role || '—', rate: parseNum(m.rate), shifts: s.shifts, hours: s.hours, gross: s.gross, d1: parseNum(m.payDay1), pay1: parseNum(m.pay1), d2: parseNum(m.payDay2), pay2: parseNum(m.pay2), paid: s.paid, rem: s.remaining };
    } else { // the month's days were cleared afterwards: keep what was saved when it was closed
      const x = closed;
      const n = parseNum;
      v = { role: x.role || '—', rate: n(x.rate), shifts: n(x.shifts), hours: n(x.hours), gross: n(x.gross), d1: n(x.payDay1), pay1: n(x.pay1), d2: n(x.payDay2), pay2: n(x.pay2), paid: n(x.pay1) + n(x.pay2), rem: n(x.remaining) };
    }
    Object.keys(sum).forEach(k => { sum[k] += v[k] || 0; });
    const link = (val, s, addr) => (ref ? c(val, s, ref.q + addr) : c(val, s));
    rows.push([c(monthLabel(key), 'label'), c(v.role), c(v.rate, 'money'),
      link(v.shifts, 'num', ref && `D${ref.tot}`), link(v.hours, 'num', ref && `E${ref.tot}`), link(v.gross, 'money', ref && `F${ref.tot}`),
      c(v.d1 || '', 'num'), link(v.pay1, 'money', ref && `F${ref.pay[0]}`), c(v.d2 || '', 'num'), link(v.pay2, 'money', ref && `F${ref.pay[1]}`),
      c(v.paid, 'money', `H${r}+J${r}`), c(v.rem, 'money', `F${r}-K${r}`), c(closed ? (isLive ? 'Closed' : 'Closed (saved record)') : 'Open', 'center')]);
  });
  const last = rows.length, tc = (col, val, s) => c(val, s, `SUM(${col}${first}:${col}${last})`);
  rows.push([c(`Total · ${keys.length} month${keys.length === 1 ? '' : 's'}`, 'totL'), c('', 'totL'), c('', 'totL'), tc('D', sum.shifts, 'totN'), tc('E', sum.hours, 'totN'), tc('F', sum.gross, 'totM'), c('', 'totN'), tc('H', sum.pay1, 'totM'), c('', 'totN'), tc('J', sum.pay2, 'totM'), tc('K', sum.paid, 'totM'), tc('L', sum.rem, 'totM'), c('', 'totL')]);
  merges.push(`A${rows.length}:C${rows.length}`);
  const summary = { name: 'Summary', cols: [20, 18, 11, 8, 9, 13, 9, 13, 9, 13, 13, 13, 20], rows, merges, freeze: 4, landscape: true, heights: { 0: 30, 3: 22 } };
  return buildXlsx([summary, ...sheets]);
}

export function downloadExcel() {
  const bytes = buildReport();
  if (!bytes) return toast('No shifts or payments yet');
  const name = `Hossam_Pro_${todayStr()}.xlsx`, type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const save = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('Excel ready — check Downloads'); };
  const file = new File([bytes], name, { type });
  // on the phone the share sheet is the natural way: "Save to Files", or open it in Excel / Numbers
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file] }).catch(e => { if (e && e.name !== 'AbortError') save(); });
  else save();
}

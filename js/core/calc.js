// Business logic (money movement, payroll, loans, goal). Ported from the legacy app; DOM code removed.
import { RUB_DENOMS } from './data.js';
import { parseNum, sumNotes, breakdownAmt, todayStr } from './util.js';
import { state, commit, curKey, curMonth, MKEYS, scheduleSave } from './store.js';

export const ACC_KEYS = ['cash', 'bank', 'plus'];
export const ACC_NAME = { cash: 'Cash', bank: 'Bank', plus: 'Extra' };

export function calcMonthStats(mKey) {
  const m = state.months[mKey];
  if (!m) return { hours: 0, shifts: 0, gross: 0, remaining: 0, paid: 0 };
  let hours = 0, shifts = 0;
  for (let d = 1; d <= 31; d++) {
    const h = parseNum(m.days[d]);
    if (h > 0) { hours += h; shifts++; }
  }
  const gross = hours * parseNum(m.rate);
  const paid = parseNum(m.pay1) + parseNum(m.pay2);
  return { hours, shifts, gross, remaining: gross - paid, paid };
}
export const loansOutstanding = () => state.loans.filter(l => !l.returned).reduce((a, l) => a + parseNum(l.amount), 0);
export function goalSavedTotal() { const g = state.goal; return !g ? 0 : g.amounts.reduce((a, v, i) => a + (g.done[i] ? v : 0), 0); }
export const cashTotal = () => RUB_DENOMS.reduce((a, d) => a + d * parseNum(state.rubNotes[d]), 0);
export function accBalance(k) { return k === 'cash' ? cashTotal() : parseNum(state.accounts[k === 'bank' ? 'bank' : 'plus']); }

/** Everything the dashboards need, computed once per change. */
export function totals() {
  const cash = cashTotal();
  const bank = parseNum(state.accounts.bank), plus = parseNum(state.accounts.plus);
  let fx = 0;
  const byCur = {};
  state.foreignNotes.forEach(i => {
    const face = parseNum(i.denom) * parseNum(i.count);
    const rub = face * parseNum(i.rateToRub);
    fx += rub;
    const o = byCur[i.currency] || (byCur[i.currency] = { face: 0, rub: 0 });
    o.face += face; o.rub += rub;
  });
  let unpaid = 0;
  MKEYS().forEach(m => { unpaid += calcMonthStats(m).remaining; });
  const loansOut = loansOutstanding();
  const goalPot = (state.goal && state.goal.src !== 'none') ? goalSavedTotal() : 0;
  const rub = cash + bank + plus + goalPot;
  const now = rub + fx;
  const proj = now + unpaid - loansOut;
  const usdRub = parseNum(state.rates.usdRub) || 80.53, usdEgp = parseNum(state.rates.usdEgp) || 56.12;
  const usd = proj / usdRub;
  return { cash, bank, plus, fx, byCur, unpaid, loansOut, goalPot, rub, now, proj, usd, egp: usd * usdEgp, usdRub, usdEgp, month: calcMonthStats(curKey()) };
}

// ---- money moves between accounts (cash moves as real notes) ----
export function moveAccount(k, delta) {
  if (!delta) return true;
  if (k === 'cash') {
    const br = breakdownAmt(Math.abs(delta));
    if (delta < 0) {
      const exact = RUB_DENOMS.every(d => parseNum(state.rubNotes[d]) >= (br[d] || 0));
      if (!exact) {
        // no exact notes: pay with what you have and take change from the smallest bigger note (like a real shop)
        const have = {}; RUB_DENOMS.forEach(d => have[d] = parseNum(state.rubNotes[d]));
        let rem = Math.floor(Math.abs(delta) / 50) * 50; const use = {};
        for (const d of RUB_DENOMS) { const n = Math.min(have[d], Math.floor(rem / d)); if (n > 0) { use[d] = n; have[d] -= n; rem -= n * d; } }
        const change = {};
        if (rem > 0) {
          const big = [...RUB_DENOMS].reverse().find(d => d >= rem && have[d] > 0);
          if (!big) return false;
          use[big] = (use[big] || 0) + 1; have[big] -= 1;
          Object.assign(change, breakdownAmt(big - rem));
        }
        Object.keys(use).forEach(d => { state.rubNotes[d] = Math.max(0, parseNum(state.rubNotes[d]) - use[d]); });
        Object.keys(change).forEach(d => { state.rubNotes[d] = parseNum(state.rubNotes[d]) + change[d]; });
        return true;
      }
    }
    Object.keys(br).forEach(d => { state.rubNotes[d] = Math.max(0, parseNum(state.rubNotes[d]) + (delta > 0 ? br[d] : -br[d])); });
  } else {
    const f = k === 'bank' ? 'bank' : 'plus';
    state.accounts[f] = parseNum(state.accounts[f]) + delta;
  }
  return true;
}

// ---- loans ----
export function addLoan(name, amount, src) {
  amount = parseNum(amount);
  if (!(amount > 0)) return { ok: false, why: 'amount' };
  if (!moveAccount(src, -amount)) return { ok: false, why: 'funds' };
  const nm = String(name || '').trim().slice(0, 24) || '—';
  state.loans.push({ id: Date.now(), name: nm, amount, src, date: todayStr(), returned: false });
  commit();
  return { ok: true, name: nm, amount };
}
export function returnLoan(id, to) {
  const l = state.loans.find(x => x.id === id);
  if (!l || l.returned) return;
  moveAccount(to, parseNum(l.amount));
  l.returned = true; l.returnedTo = to; l.returnDate = todayStr();
  commit();
}
export function unreturnLoan(id) {
  const l = state.loans.find(x => x.id === id);
  if (!l || !l.returned) return;
  if (!moveAccount(l.returnedTo || 'bank', -parseNum(l.amount))) return false;
  l.returned = false; delete l.returnedTo; delete l.returnDate;
  commit();
  return true;
}
export function deleteLoan(id) {
  const l = state.loans.find(x => x.id === id);
  if (l && !l.returned) moveAccount(l.src || 'cash', parseNum(l.amount)); // money never came back: put it back where it came from
  state.loans = state.loans.filter(x => x.id !== id);
  commit();
}

// ---- dream goal ----
export const GOAL_STEPS = [50, 100, 200, 300, 500, 700, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 6000, 7000, 8000, 10000, 15000];
// varied amounts that add up to exactly the target, like the engraved box
export function planAmounts(target, n) {
  const avg = target / n;
  const pool = GOAL_STEPS.filter(v => v <= avg * 2.2 && v >= avg / 6);
  const base = pool.length ? pool : [Math.max(50, Math.round(avg / 50) * 50)];
  let out = Array.from({ length: n }, () => base[Math.floor(Math.random() * base.length)]);
  let sum = out.reduce((a, b) => a + b, 0);
  let guard = 0;
  while (sum !== target && guard++ < 6000) {
    const i = Math.floor(Math.random() * n), diff = target - sum;
    const step = Math.min(Math.abs(diff), 50 + Math.floor(Math.random() * 500));
    const rounded = Math.max(50, Math.round(step / 50) * 50);
    if (diff > 0) { out[i] += rounded; sum += rounded; }
    else if (out[i] - rounded >= 50) { out[i] -= rounded; sum -= rounded; }
  }
  if (sum !== target) out[0] += target - sum;
  return out.map(v => Math.max(50, v));
}
export function buildGoal(target, n, draftSrc) {
  target = Math.round(parseNum(target) || 0);
  n = Math.round(parseNum(n) || 0);
  if (target < 500) return { ok: false, why: 'target' };
  if (!(n > 0)) n = Math.min(200, Math.max(20, Math.round(target / 5000)));
  n = Math.min(400, Math.max(4, n));
  const src = state.goal ? state.goal.src : draftSrc;
  const amounts = planAmounts(target, n);
  state.goal = { title: (state.goal && state.goal.title) || 'My dream', target, amounts, done: amounts.map(() => false), src: src || 'bank', created: todayStr() };
  commit();
  return { ok: true };
}
export function toggleGoalCell(i) {
  const g = state.goal; if (!g) return false;
  const amt = parseNum(g.amounts[i]);
  if (!g.done[i]) {
    if (g.src !== 'none' && !moveAccount(g.src, -amt)) return false;
    g.done[i] = true;
  } else {
    if (g.src !== 'none') moveAccount(g.src, amt);
    g.done[i] = false;
  }
  commit();
  return true;
}
export function resetGoalProgress() {
  const g = state.goal; if (!g) return;
  if (g.src !== 'none') { const back = goalSavedTotal(); if (back) moveAccount(g.src, back); }
  g.done = g.amounts.map(() => false);
  commit();
}
export function setGoalSrc(k, draft) { if (!state.goal) { draft.src = k; } else { state.goal.src = k; scheduleSave(); } }

// ---- payroll: YOU place the money. Typing an amount never moves anything. ----
// pay{sl} = amount received · rc{sl} = notes you took · bk{sl} = part you put in Bank · ap{sl} = what is already applied
// what is already in your wallet (ap) is the truth; rc is only a fallback for very old months
export const recvNotes = (x, sl) => (x['ap' + sl] && x['ap' + sl].notes) || x['rc' + sl] || {};
export function recvBank(x, sl) {
  if (x['bk' + sl] !== undefined) return parseNum(x['bk' + sl]);
  const ap = x['ap' + sl] || { amt: 0, notes: {} }; // older months: whatever already went to Bank stays there
  return ap.amt - sumNotes(ap.notes || {});
}
function place(x, sl, notes, bank) {
  const ap = x['ap' + sl] || { amt: 0, notes: {} };
  const bankDelta = bank - (ap.amt - sumNotes(ap.notes));
  RUB_DENOMS.forEach(d => { const dv = (notes[d] || 0) - (ap.notes[d] || 0); if (dv) state.rubNotes[d] = Math.max(0, parseNum(state.rubNotes[d]) + dv); });
  if (bankDelta) state.accounts.bank = parseNum(state.accounts.bank) + bankDelta;
  x['rc' + sl] = { ...notes }; x['bk' + sl] = bank; x['rm' + sl] = true;
  x['ap' + sl] = { amt: sumNotes(notes) + bank, notes: { ...notes } };
  commit();
}
/** + / − one note. returns '' | 'noamount' | 'over' */
export function stepRecv(sl, d, delta) {
  const x = curMonth(), A = parseNum(x['pay' + sl]), N = { ...recvNotes(x, sl) }, B = recvBank(x, sl);
  if (delta > 0) {
    if (!(A > 0)) return 'noamount';
    if (sumNotes(N) + d + B > A) return 'over';
  } else if (!(N[d] > 0)) return '';
  N[d] = Math.max(0, (N[d] || 0) + delta);
  place(x, sl, N, B);
  return '';
}
export function recvRestBank(sl) {
  const x = curMonth(), A = parseNum(x['pay' + sl]), N = recvNotes(x, sl);
  const rest = A - sumNotes(N);
  if (!(A > 0) || rest < 0) return false;
  place(x, sl, N, rest);
  return true;
}
export function recvClear(sl) { place(curMonth(), sl, {}, 0); }

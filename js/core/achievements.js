// Awards + daily motivation. The app's interface is English only. Pure reading of state.
import { state } from './store.js';
import { goalSavedTotal, calcMonthStats, totals } from './calc.js';
import { noteCount, planSquares } from './box.js';
import { parseNum, fmt } from './util.js';

export function goalStats() {
  const g = state.goal; if (!g) return null;
  const saved = goalSavedTotal(), target = parseNum(g.target), pct = target ? Math.min(1, saved / target) : 0;
  const done = g.box ? noteCount(g.box) : g.done.filter(Boolean).length;
  const total = g.box ? done + planSquares(target - saved, g.mix).length : g.amounts.length;
  const step = [1, 5, 10, 15, 25, 35, 50, 65, 75, 85, 90, 100].find(s => pct * 100 < s) || 100;
  return { saved, target, pct, left: Math.max(0, target - saved), done, total, next: step, toNext: Math.max(0, Math.ceil(target * step / 100 - saved)) };
}

/** everything ever logged: live months, plus closed records whose days were cleared later */
function career() {
  let earned = 0, months = 0, adv = 0, sal = 0, full = 0;
  const seen = new Set();
  Object.keys(state.months).forEach(k => {
    const s = calcMonthStats(k), m = state.months[k];
    if (!(s.hours > 0 || s.paid > 0)) return;
    seen.add(k); earned += s.gross; if (s.hours > 0) months++;
    if (parseNum(m.pay1) > 0) adv++; if (parseNum(m.pay2) > 0) sal++;
    if (s.gross > 0 && s.paid >= s.gross) full++;
  });
  state.closedMonths.forEach(x => { if (!seen.has(x.key) && parseNum(x.hours) > 0) { earned += parseNum(x.gross); months++; } });
  return { earned, months, adv, sal, full };
}

export const GROUPS = [['dream', 'Dream'], ['squares', 'Notes'], ['saved', 'Saved'], ['work', 'Work'], ['more', 'More']];
const short = n => (n >= 1e6 ? n / 1e6 + 'M' : n >= 1000 ? n / 1000 + 'k' : String(n));

export function achievements() {
  const s = goalStats(), tag = state.goal ? state.goal.target : 0, c = career(), t = totals();
  const saved = s ? s.saved : 0, T = s ? s.target : 0, ticks = s ? s.done : 0, cells = s ? s.total : 0;
  const closed = state.closedMonths.length, back = state.loans.filter(l => l.returned).length;
  const fxUsd = t.usdRub ? t.fx / t.usdRub : 0;
  const out = [];
  const a = (group, id, title, desc, value, need, ic = 'trophy') => out.push({ group, id, title, desc, icon: ic, p: Math.max(0, Math.min(1, need > 0 ? value / need : 0)), done: need > 0 && value >= need });

  [[1, 'Ignition'], [5, 'Warm-up'], [10, 'Real start'], [15, 'Momentum'], [25, 'Quarter way'], [35, 'Rising'], [50, 'Halfway'], [65, 'Unshaken'], [75, 'So close'], [85, 'Final stretch'], [90, 'Final push'], [100, 'Dream done']]
    .forEach(([n, name]) => a('dream', `g${n}@${tag}`, name, `${n}% of your goal`, saved, T ? Math.ceil(T * n / 100) : 0, n === 100 ? 'trophy' : 'goal'));

  [[1, 'First step'], [5, 'Habit seed'], [10, 'Determined'], [20, 'Steady hand'], [30, 'Thirty strong'], [50, 'Half century'], [75, 'Relentless'], [100, 'Centurion'], [150, 'Iron will'], [200, 'Two hundred'], [300, 'Unstoppable']]
    .filter(([n]) => !cells || n < cells).forEach(([n, name]) => a('squares', `sq${n}@${tag}`, name, n === 1 ? '1 note in the box' : `${n} notes in the box`, ticks, n, 'check'));
  a('squares', `sqall@${tag}`, 'Full board', 'Fill the whole box', saved, T, 'trophy');

  [[5e3, 'Seed'], [1e4, 'Sprout'], [25e3, 'Root'], [5e4, 'Branch'], [1e5, 'Six figures'], [15e4, 'Builder'], [25e4, 'Quarter million'], [35e4, 'Heavyweight'], [5e5, 'Half million'], [65e4, 'Elite'], [75e4, 'Almost there'], [1e6, 'Millionaire']]
    .forEach(([n, name]) => a('saved', `sv${n}`, name, `${short(n)} ₽ in the box`, saved, n, 'spark'));

  [[1, 'On the clock'], [3, 'Season'], [6, 'Half a year'], [12, 'Full year']].forEach(([n, name]) => a('work', `wm${n}`, name, n === 1 ? '1 month logged' : `${n} months logged`, c.months, n, 'clock'));
  a('work', 'adv1', 'Advance in', 'First advance noted', c.adv, 1, 'cash');
  a('work', 'sal1', 'Payday', 'First salary noted', c.sal, 1, 'cash');
  a('work', 'full1', 'Paid in full', 'A month fully paid', c.full, 1, 'check');
  [[5e4, 'First 50k'], [1e5, 'First 100k'], [25e4, 'Pro earner'], [5e5, 'Big season'], [1e6, 'Earned a million']].forEach(([n, name]) => a('work', `er${n}`, name, `Earned ${short(n)} ₽`, c.earned, n, 'spark'));

  [[1, 'On the books'], [3, 'Organised'], [6, 'Accountant'], [12, 'Year closed']].forEach(([n, name]) => a('more', `month${n}`, name, n === 1 ? 'Close 1 month' : `Close ${n} months`, closed, n, 'archive'));
  a('more', 'back1', 'Money back', '1 loan returned', back, 1, 'hand');
  a('more', 'back5', 'Collector', '5 loans returned', back, 5, 'hand');
  a('more', 'clear', 'All square', 'Nothing left lent out', state.loans.length && !t.loansOut ? 1 : 0, 1, 'check');
  [[100, 'Globe'], [500, 'Hard currency'], [1000, 'Dollar club'], [5000, 'Vault']].forEach(([n, name]) => a('more', `fx${n}`, name, `$${short(n)} in foreign cash`, fxUsd, n, 'globe'));
  a('more', 'face', 'Signed', 'Add your photo', state.profile && state.profile.avatar ? 1 : 0, 1, 'spark');
  return out;
}

export function motivation() {
  const s = goalStats();
  if (!s) return 'Write your dream down first. A written dream becomes a goal.';
  if (s.pct >= 1) return 'You did it, Hossam. What is the next dream?';
  const pool = s.done === 0 ? [
    'The first note is the hardest. Put it in today.',
    'Do not wait for a big sum. Start with the smallest note.'
  ] : [
    `Only ${fmt(s.toNext)} ₽ to reach ${s.next}%.`,
    'Every note brings you closer, even a small one.',
    `${Math.round(s.pct * 100)}% done. You are not starting from zero.`,
    'The tired shift passes. The saved note stays.',
    'A chef knows: the best dish cooks on low heat.',
    'Compare today only with yesterday.',
    `${s.done} notes behind you. Keep them working.`,
    'Mise en place: save one note before the rush.',
    'Great dishes and great dreams are built layer by layer.',
    'Small and often beats big and someday.'
  ];
  return pool[Math.floor(Date.now() / 86400000) % pool.length];
}

const SEEN = 'hossam_ach_seen_v2';
/** awards unlocked since last look (first ever run stays silent) */
export function freshUnlocks() {
  const done = achievements().filter(x => x.done);
  let seen = null; try { seen = JSON.parse(localStorage.getItem(SEEN)); } catch (e) {}
  const first = !Array.isArray(seen), set = new Set(first ? [] : seen), fresh = done.filter(x => !set.has(x.id));
  if (first || fresh.length) { fresh.forEach(x => set.add(x.id)); try { localStorage.setItem(SEEN, JSON.stringify([...set])); } catch (e) {} }
  return first ? [] : fresh;
}

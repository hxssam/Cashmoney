// Dream achievements + daily motivation. The app's interface is English only. Pure reading of state.
import { state } from './store.js';
import { goalSavedTotal } from './calc.js';
import { parseNum, fmt } from './util.js';

export function goalStats() {
  const g = state.goal; if (!g) return null;
  const saved = goalSavedTotal(), target = parseNum(g.target), pct = target ? Math.min(1, saved / target) : 0;
  const done = g.done.filter(Boolean).length, total = g.amounts.length;
  const step = [10, 25, 50, 75, 90, 100].find(s => pct * 100 < s) || 100;
  return { saved, target, pct, left: Math.max(0, target - saved), done, total, next: step, toNext: Math.max(0, Math.ceil(target * step / 100 - saved)) };
}

export function achievements() {
  const s = goalStats(), tag = state.goal ? state.goal.target : 0;
  const closed = state.closedMonths.length, back = state.loans.filter(l => l.returned).length;
  const a = (id, title, desc, value, need) => ({ id, title, desc, p: Math.max(0, Math.min(1, need ? value / need : 0)), done: need > 0 && value >= need });
  const pct = s ? s.saved : 0, T = s ? s.target : 0;
  const goalA = (n, title, desc) => a(`g${n}@${tag}`, title, desc, pct, T ? Math.ceil(T * n / 100) : 0);
  return [
    a(`first@${tag}`, 'First step', 'Tick your first square', s ? s.done : 0, 1),
    goalA(10, 'Real start', '10% of your goal'),
    a(`sq10@${tag}`, 'Determined', '10 squares', s ? s.done : 0, 10),
    goalA(25, 'Quarter way', '25% of your goal'),
    goalA(50, 'Halfway', '50% of your goal'),
    a(`sq25@${tag}`, 'Unstoppable', '25 squares', s ? s.done : 0, 25),
    goalA(75, 'So close', '75% of your goal'),
    goalA(90, 'Final push', '90% of your goal'),
    goalA(100, 'Dream done', '100% reached'),
    a('month1', 'On the books', 'Close 1 month', closed, 1),
    a('month3', 'Organised', 'Close 3 months', closed, 3),
    a('back1', 'Money back', 'First loan returned', back, 1)
  ];
}

export function motivation() {
  const s = goalStats();
  if (!s) return 'Write your dream down first. A written dream becomes a goal.';
  if (s.pct >= 1) return 'You did it, Hossam. What is the next dream?';
  const pool = s.done === 0 ? [
    'The first square is the hardest. Tick it today.',
    'Do not wait for a big sum. Start with the smallest square.'
  ] : [
    `Only ${fmt(s.toNext)} ₽ to reach ${s.next}%.`,
    'Every square brings you closer, even a small one.',
    `${Math.round(s.pct * 100)}% done. You are not starting from zero.`,
    'The tired shift passes. The ticked square stays.',
    'A chef knows: the best dish cooks on low heat.',
    'Compare today only with yesterday.',
    `${s.done} squares behind you. Keep them working.`
  ];
  return pool[Math.floor(Date.now() / 86400000) % pool.length];
}

const SEEN = 'hossam_ach_seen';
/** achievements unlocked since last look (first ever run stays silent) */
export function freshUnlocks() {
  const done = achievements().filter(x => x.done);
  let seen = null; try { seen = JSON.parse(localStorage.getItem(SEEN)); } catch (e) {}
  const first = !Array.isArray(seen), set = new Set(first ? [] : seen), fresh = done.filter(x => !set.has(x.id));
  if (first || fresh.length) { fresh.forEach(x => set.add(x.id)); try { localStorage.setItem(SEEN, JSON.stringify([...set])); } catch (e) {} }
  return first ? [] : fresh;
}

// Dream achievements + daily motivation (Arabic, the user's own language). Pure reading of state.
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
    a(`first@${tag}`, 'أول خطوة', 'علّم أول مربع في صندوق الحلم', s ? s.done : 0, 1),
    goalA(10, 'البداية الحقيقية', '10% من هدفك'),
    a(`sq10@${tag}`, 'العزيمة', '10 مربعات', s ? s.done : 0, 10),
    goalA(25, 'ربع الطريق', '25% من هدفك'),
    goalA(50, 'نصف الحلم', '50% من هدفك'),
    a(`sq25@${tag}`, 'لا يتوقف', '25 مربعًا', s ? s.done : 0, 25),
    goalA(75, 'اقتربت جدًا', '75% من هدفك'),
    goalA(90, 'خطوة أخيرة', '90% من هدفك'),
    goalA(100, 'حققت الحلم', '100% — مبروك'),
    a('month1', 'شهر في الدفتر', 'أغلق أول شهر', closed, 1),
    a('month3', 'منظَّم', 'أغلق 3 شهور', closed, 3),
    a('back1', 'حقك رجع', 'استرجع أول سلفة', back, 1)
  ];
}

export function motivation() {
  const s = goalStats();
  if (!s) return 'اكتب حلمك أولًا، فالحلم المكتوب يصير هدفًا.';
  if (s.pct >= 1) return 'وصلت يا حسام. أنت تفعل ما تقوله. ما الحلم التالي؟';
  const pool = s.done === 0 ? [
    'أصعب مربع هو الأول. علّمه اليوم ولو كان صغيرًا.',
    'لا تنتظر المبلغ الكبير، ابدأ بأصغر مربع.'
  ] : [
    `باقي ${fmt(s.toNext)} ₽ فقط وتصل إلى ${s.next}%.`,
    'كل مربع تعلّمه يقرّبك، حتى لو كان صغيرًا.',
    `قطعت ${Math.round(s.pct * 100)}%. من بدأ لا يعود إلى الصفر.`,
    'تعب الوردية يذهب، والمربع المعلَّم يبقى.',
    'الشيف يعرف: الطبخة الجيدة على نار هادئة، وحلمك كذلك.',
    'لا تقارن نفسك بأحد. قارن اليوم بالأمس.',
    `${s.done} مربعًا خلفك. الاستسلام الآن يضيّعها.`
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

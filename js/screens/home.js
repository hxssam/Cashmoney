// HOME — the net-worth outlook, composition ring, account tiles, this month's rhythm and the dream goal.
import { state, curKey, daysInMonth, monthLabel } from '../core/store.js';
import { totals, goalSavedTotal } from '../core/calc.js';
import { parseNum, fmt, fmtCompact } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { cloud } from '../core/cloud.js';
import { goalStats, motivation, achievements } from '../core/achievements.js';
import { $, $$, el, countTo, fit } from '../ui/kit.js';
import { mask, maskShort, avatarHtml, setRing } from '../ui/common.js';

export default function create(ctx) {
  const root = el(`<section class="screen" id="s-home">
    <header class="top rise"><span class="logo" role="img" aria-label="HB"></span><div class="ttl" style="flex:1"><div class="eyebrow" data-r="greet"></div><h1 class="h1" data-r="name" dir="auto"></h1></div>
      <div class="act"><button class="ib" data-r="eye" aria-label="Hide balance"></button><button class="cloudb" data-r="avatar" aria-label="Settings"></button></div></header>

    <section class="glass hero rise">
      <div class="eyebrow">Net outlook</div>
      <div class="big num" data-r="big">0 ₽</div>
      <div class="sub num" data-r="sub"></div>
      <div class="ringrow">
        <div class="ring"><svg viewBox="0 0 128 128"><circle class="trk" cx="64" cy="64" r="52"/>
          <circle data-r="r0" cx="64" cy="64" r="52" stroke="#7cf5d2"/><circle data-r="r1" cx="64" cy="64" r="52" stroke="#6bb6ff"/><circle data-r="r3" cx="64" cy="64" r="52" stroke="#ff7fa3"/><circle data-r="r2" cx="64" cy="64" r="52" stroke="#b48cff"/><circle data-r="r4" cx="64" cy="64" r="52" stroke="#ff9a5c"/></svg>
          <div class="mid">Mix</div></div>
        <div class="legend">
          <div class="lg"><i style="background:#7cf5d2"></i><small>Rubles</small><b class="v num" data-r="l0"></b></div>
          <div class="lg"><i style="background:#6bb6ff"></i><small>Foreign cash</small><b class="v num" data-r="l1"></b></div>
          <div class="lg"><i style="background:#ff7fa3"></i><small>Dream box</small><b class="v num" data-r="l3"></b></div>
          <div class="lg"><i style="background:#b48cff"></i><small>Salary due</small><b class="v num" data-r="l2"></b></div>
          <div class="lg" data-r="lg4" hidden><i style="background:#ff9a5c"></i><small>Lent out</small><b class="v num" data-r="l4"></b></div>
        </div>
      </div>
    </section>

    <div class="sec rise"><b>Where it sits</b><span></span></div>
    <div class="stats rise" data-r="tiles"></div>

    <div class="sec rise"><b>This month</b><span data-r="mlabel"></span></div>
    <button class="glass sm pad rise" data-go="work" style="display:block;width:100%;text-align:left">
      <div class="kpis" style="margin-top:0">
        <div class="kpi"><small>Hours</small><b class="v num" data-r="k0"></b></div>
        <div class="kpi"><small>Shifts</small><b class="v num" data-r="k1"></b></div>
        <div class="kpi"><small>Earned</small><b class="v num" data-r="k2"></b></div>
        <div class="kpi"><small>Left</small><b class="v num" data-r="k3"></b></div>
      </div>
      <div class="bars" data-r="bars"></div>
    </button>

    <button class="glass sm rise dream" data-go="goals">
      <div class="dring"><svg viewBox="0 0 64 64"><circle class="tr" cx="32" cy="32" r="27"/><circle class="pg" data-r="gring" cx="32" cy="32" r="27"/></svg><b class="num" data-r="gp">0%</b></div>
      <div class="dinfo"><div class="dhead"><span class="v" data-r="gt" dir="auto"></span><small data-r="gaw"></small></div>
        <div class="dnums"><div><small>Saved</small><b class="v num" data-r="gsaved"></b></div><div><small>Left</small><b class="v num" data-r="gleft"></b></div><div><small>Notes</small><b class="v num" data-r="gsq"></b></div></div></div>
      <div class="dmsg" data-r="gmsg"></div>
    </button>
  </section>`);
  const r = {}; $$('[data-r]', root).forEach(n => r[n.dataset.r] = n);
  r.eye.innerHTML = icon('eye');
  r.bars.innerHTML = Array.from({ length: 31 }, (_, i) => `<i class="z" style="--i:${i}"></i>`).join('');
  const circles = [r.r0, r.r1, r.r3, r.r2, r.r4];
  r.eye.addEventListener('click', ctx.togglePrivacy);
  const drawCloud = () => { r.avatar.dataset.s = cloud.pending ? 'wait' : cloud.status === 'on' ? 'on' : 'off'; };
  drawCloud(); cloud.listeners.add(drawCloud);
  const avatar = () => { r.avatar.innerHTML = avatarHtml(36) + '<i></i>'; };
  r.avatar.addEventListener('click', ctx.openSettings);
  root.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) ctx.go(g.dataset.go); });
  const tileDefs = [
    ['cash', 'Cash', 'cash', '#ffd29a', 'wallet'], ['bank', 'Bank', 'bank', '#6bb6ff', 'wallet'],
    ['plus', 'Extra', 'spark', '#b48cff', 'wallet'], ['fx', 'Foreign', 'globe', '#7cf5d2', 'wallet'],
    ['goalPot', 'Dream', 'goal', '#ff7fa3', 'goals'], ['loansOut', 'Lent', 'hand', '#ff9a5c', 'goals']
  ];
  r.tiles.innerHTML = tileDefs.map(([k, label, ic, c, go]) => `<button class="tile stat link" data-go="${go}" style="--c:${c}"><span class="sh"><span class="ico">${icon(ic)}</span><small>${label}</small></span><b class="v num" data-t="${k}"></b></button>`).join('');
  const tv = {}; $$('[data-t]', root).forEach(n => tv[n.dataset.t] = n);

  const R = v => mask(`${fmt(v)} ₽`);
  const RS = v => { const t = fmt(v); return mask((t.length > 8 ? fmtCompact(v) : t) + ' ₽'); };
  function greet() { const h = new Date().getHours(); return h < 5 ? 'Late night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }

  function update() {
    const t = totals();
    r.greet.textContent = greet();
    r.name.textContent = (state.profile.name || '').trim() || 'Welcome';
    r.eye.innerHTML = icon(state.hideBalance ? 'eyeoff' : 'eye');
    avatar();
    const hid = state.hideBalance;
    if (hid) { r.big.textContent = '••••••'; fit(r.big); } else countTo(r.big, Math.round(t.proj), v => `${fmt(v)} ₽`, () => fit(r.big));
    r.sub.textContent = hid ? ' ' : `≈ $${fmt(t.usd, 0)}  ·  ${fmt(t.egp, 0)} EGP`;
    setRing(circles, [t.rub, t.fx, t.goalPot, t.unpaid, t.loansOut]);
    r.l0.textContent = R(t.rub); r.l1.textContent = R(t.fx); r.l2.textContent = R(t.unpaid); r.l3.textContent = R(t.goalPot); r.l4.textContent = R(t.loansOut); r.lg4.hidden = !t.loansOut;
    const gs = goalStats();
    Object.entries({ cash: t.cash, bank: t.bank, plus: t.plus, fx: t.fx, goalPot: gs ? gs.saved : 0, loansOut: t.loansOut }).forEach(([k, v]) => { tv[k].textContent = RS(v); });
    const key = curKey(), m = state.months[key], st = t.month;
    r.mlabel.textContent = monthLabel(key);
    r.k0.textContent = +st.hours.toFixed(2); r.k1.textContent = st.shifts;
    r.k2.textContent = maskShort(fmt(st.gross)); r.k3.textContent = maskShort(fmt(st.remaining));
    const n = daysInMonth(key), bars = $$('i', r.bars);
    let max = 0; for (let d = 1; d <= n; d++) max = Math.max(max, parseNum(m.days[d]));
    bars.forEach((b, i) => {
      const d = i + 1; b.style.display = d <= n ? '' : 'none';
      const h = parseNum(m.days[d]);
      b.classList.toggle('z', !(h > 0));
      b.style.setProperty('--s', h > 0 && max > 0 ? Math.max(.12, h / max) : .06);
    });
    const g = state.goal, C = 2 * Math.PI * 27, aw = achievements();
    r.gp.textContent = Math.round((gs ? gs.pct : 0) * 100) + '%';
    r.gring.style.strokeDasharray = C; r.gring.style.strokeDashoffset = C * (1 - (gs ? gs.pct : 0));
    r.gt.textContent = g ? (g.title || 'My dream') : 'Set your dream';
    r.gaw.textContent = `${aw.filter(x => x.done).length}/${aw.length} awards`;
    r.gsaved.textContent = gs ? RS(gs.saved) : '—'; r.gleft.textContent = gs ? RS(gs.left) : '—'; r.gsq.textContent = gs ? String(gs.done) : '—';
    r.gmsg.textContent = motivation();
  }
  return { el: root, update, onShow() { requestAnimationFrame(() => fit(r.big)); } };
}

// Island-style notifications. Web apps cannot drive the iPhone's real Dynamic Island (Apple reserves it for native apps),
// so this is a black capsule that grows out from just under it, while the app is open.
import { $, el, anim } from './kit.js';
import { spring } from '../../vendor/motion.js';
import { icon } from './icons.js';

const PILL = 'translateX(-50%) scale(.36,.55)', OPEN = 'translateX(-50%) scale(1,1)';
let box = null, showing = null, timer = 0;
const queue = [];

function build() {
  box = el(`<button type="button" class="island" role="status" aria-live="polite" hidden><span class="is-ico"></span><span class="is-txt"><b></b><small></small></span><span class="is-end"></span></button>`);
  box.addEventListener('click', close);
  document.body.appendChild(box);
}
function fill(n) {
  $('.is-ico', box).innerHTML = icon(n.icon || 'spark');
  $('b', box).textContent = n.title;
  const s = $('small', box); s.textContent = n.sub || ''; s.hidden = !n.sub;
  const e = $('.is-end', box); e.textContent = n.end || ''; e.hidden = !n.end;
  box.classList.toggle('gold', !!n.award);
}
function open(n) {
  showing = n; fill(n);
  clearTimeout(timer);
  if (box.hidden) { box.hidden = false; anim(box, { opacity: [0, 1], transform: [PILL, OPEN] }, { type: spring, stiffness: 320, damping: 24 }); }
  else anim(box, { transform: ['translateX(-50%) scale(.9,.86)', OPEN] }, { type: spring, stiffness: 420, damping: 22 });
  timer = setTimeout(close, n.ms || (n.award ? 3400 : 2300));
}
function close() {
  clearTimeout(timer);
  const next = queue.shift();
  if (next) return open(next);
  showing = null;
  anim(box, { opacity: [1, 0], transform: [OPEN, PILL] }, { duration: .26, ease: [.4, 0, .8, .5] }).finished.then(() => { if (!showing) box.hidden = true; });
}
/** {title, sub, end, icon, award, ms}. Awards are never cut off: plain messages wait behind them. */
export function island(n) {
  if (!box) build();
  if (showing && showing.award && !n.award) { const i = queue.findIndex(x => !x.award); if (i >= 0) queue.splice(i, 1); queue.push(n); return; }
  open(n);
}

// One-time sign-in prompt: after this, the same live data shows everywhere.
import { cloud, cloudSignIn, cloudSignUp, setCloudSkipped, cloudSkipped, cloudKnown } from '../core/cloud.js';
import { sheet, toast, $ } from './kit.js';

export function welcomeIfNeeded() {
  if (cloudSkipped() || cloud.pending || document.body.classList.contains('sheet-open')) return;
  // ask only when it is certain nobody is signed in: never while the account is still loading (slow net, offline)
  if (!(cloud.status === 'signedout' || (cloud.status === 'off' && !cloudKnown()))) return;
  const body = document.createElement('div');
  body.innerHTML = `<form novalidate><p style="margin:0 0 12px;line-height:1.5">Sign in once. Your numbers are saved in your account and show <b>the same everywhere</b>.</p>
    <div style="display:grid;gap:8px">
      <input class="inp" data-wl-em type="email" inputmode="email" autocomplete="username" autocapitalize="none" placeholder="Email" style="height:44px;padding:0 14px">
      <input class="inp" data-wl-pw type="password" autocomplete="current-password" placeholder="Password (6+ characters)" style="height:44px;padding:0 14px">
      <small data-wl-msg style="color:var(--ink3);min-height:16px"></small>
      <button type="submit" class="btn pri" data-wl-in style="width:100%">Sign in</button>
      <button type="button" class="btn" data-wl-up style="width:100%">Create account</button>
      <button type="button" class="btn" data-wl-later style="width:100%;opacity:.7">Later</button>
    </div></form>`;
  const off = () => cloud.listeners.delete(close);
  const sh = sheet({ title: 'One account', body, onClose: off });
  const close = () => { if (cloud.status === 'on') { off(); sh.close(); } };
  cloud.listeners.add(close);
  const msg = t => { $('[data-wl-msg]', body).textContent = t; };
  const run = async fn => {
    const em = $('[data-wl-em]', body).value.trim(), pw = $('[data-wl-pw]', body).value;
    if (!em || pw.length < 6) { msg('Enter email and a password of 6+ characters'); return; }
    msg('Connecting…');
    try { await fn(em, pw); setCloudSkipped(false); sh.close(); toast('Synced everywhere'); }
    catch (e) { msg((e && e.message || 'Failed').replace('Firebase: ', '').replace(/\s*\(auth\/[^)]+\)\.?/, '')); }
  };
  $('form', body).addEventListener('submit', e => { e.preventDefault(); run(cloudSignIn); });
  $('[data-wl-up]', body).addEventListener('click', () => run(cloudSignUp));
  $('[data-wl-later]', body).addEventListener('click', () => sh.close());
}

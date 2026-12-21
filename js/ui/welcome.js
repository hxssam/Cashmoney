// One-time sign-in prompt: after this, every browser / Home-Screen copy shows the same live data automatically.
import { cloud, cloudSignIn, cloudSignUp, setCloudSkipped, cloudSkipped } from '../core/cloud.js';
import { sheet, toast, $ } from './kit.js';

export function welcomeIfNeeded() {
  if (cloudSkipped() || document.body.classList.contains('sheet-open') || cloud.status === 'on' || cloud.status === 'wait' || cloud.pending) return;
  const body = document.createElement('div');
  body.innerHTML = `<p style="margin:0 0 12px;line-height:1.5">Sign in once. From then on, Safari, the Home-Screen icon and any other device show the <b>same data, automatically</b>. Nothing to copy.</p>
    <div style="display:grid;gap:8px">
      <input class="inp" data-wl-em type="email" inputmode="email" autocomplete="username" autocapitalize="none" placeholder="Email" style="height:44px;padding:0 14px">
      <input class="inp" data-wl-pw type="password" autocomplete="current-password" placeholder="Password (6+ characters)" style="height:44px;padding:0 14px">
      <small data-wl-msg style="color:var(--ink3);min-height:16px"></small>
      <button class="btn pri" data-wl-in style="width:100%">Sign in</button>
      <button class="btn" data-wl-up style="width:100%">Create account</button>
      <button class="btn" data-wl-later style="width:100%;opacity:.7">Later</button>
    </div>`;
  const sh = sheet({ title: 'One app, everywhere', body });
  const msg = t => { $('[data-wl-msg]', body).textContent = t; };
  const run = async fn => {
    const em = $('[data-wl-em]', body).value.trim(), pw = $('[data-wl-pw]', body).value;
    if (!em || pw.length < 6) { msg('Enter email and a password of 6+ characters'); return; }
    msg('Connecting…');
    try { await fn(em, pw); setCloudSkipped(false); sh.close(); toast('Synced everywhere'); }
    catch (e) { msg((e && e.message || 'Failed').replace('Firebase: ', '').replace(/\s*\(auth\/[^)]+\)\.?/, '')); }
  };
  $('[data-wl-in]', body).addEventListener('click', () => run(cloudSignIn));
  $('[data-wl-up]', body).addEventListener('click', () => run(cloudSignUp));
  $('[data-wl-later]', body).addEventListener('click', () => sh.close());
}

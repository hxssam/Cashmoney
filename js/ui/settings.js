// Settings sheet: profile + avatar crop, privacy, security (PIN / Face ID / auto-lock), cloud sync, backup & maintenance.
import { state, commit, replaceState, scheduleSave, DEFAULT_STATE, normalizeState } from '../core/store.js';
import { hasPin, storePin, toggleFaceId } from '../core/security.js';
import { cloud, cloudInit, cloudSignIn, cloudSignUp, cloudSignOut, setCloudSkipped, cloudSkipped } from '../core/cloud.js';
import { esc } from '../core/util.js';
import { icon } from './icons.js';
import { $, $$, el, sheet, toast, anim, segmented } from './kit.js';
import { avatarHtml, confirmBox } from './common.js';
import { getPref, setPref } from './theme.js';
import { copyData, pasteSheet } from './transfer.js';
import { readSnaps } from '../core/safety.js';

const RINGS = [['ring-gold', '#ffd29a'], ['ring-emerald', '#7cf5d2'], ['ring-cyan', '#6bf0ff'], ['ring-purple', '#b48cff'], ['ring-white', '#f3f5fb']];

export function openSettings(ctx) {
  const body = el(`<div style="display:grid;gap:16px">
    <section class="glass sm pad" style="display:grid;gap:14px">
      <div style="display:grid;grid-template-columns:auto minmax(0,1fr);gap:16px;align-items:center"><button data-av style="line-height:0;border-radius:50%" aria-label="Change photo"></button>
        <label class="fld"><span>Your name</span><input class="in" data-name maxlength="24" dir="auto" placeholder="Name"></label></div>
      <div style="display:flex;gap:12px;align-items:center;justify-content:space-between"><div data-rings style="display:flex;gap:14px;padding:6px"></div><button class="btn sm" data-photo>${icon('camera')}Photo</button></div>
      <input type="file" accept="image/*" data-file hidden>
    </section>

    <div class="rlist">
      <button class="setrow" data-priv><span class="ico">${icon('eyeoff')}</span><div><b>Hide balances</b><small>Mask every amount on screen</small></div><span class="toggle" data-t-priv></span></button>
    </div>

    <div class="sec" style="margin:6px 4px 0"><b>Appearance</b><span></span></div>
    <div data-theme-seg></div>

    <div class="sec" style="margin:6px 4px 0"><b>Security</b><span data-sec-s></span></div>
    <div class="rlist">
      <button class="setrow" data-lock><span class="ico">${icon('lock')}</span><div><b>App lock</b><small>Ask for PIN when opening</small></div><span class="toggle" data-t-lock></span></button>
      <div class="setrow"><span class="ico">${icon('key')}</span><div><b>PIN</b><small data-pin-s></small></div><input class="in c num" style="width:92px;height:42px" inputmode="numeric" maxlength="4" data-pin placeholder="••••" autocomplete="off"></div>
      <div class="setrow"><span class="ico">${icon('face')}</span><div><b>Face ID</b><small data-face-s></small></div><button class="btn sm" data-face></button></div>
      <div class="setrow"><span class="ico">${icon('clock')}</span><div><b>Auto-lock</b><small>After leaving the app</small></div>
        <select class="in" style="width:118px;height:42px;padding:0 10px;font-size:14px" data-auto><option value="0">Immediately</option><option value="30">30 seconds</option><option value="60">1 minute</option><option value="300">5 minutes</option><option value="900">15 minutes</option></select></div>
    </div>

    <div class="sec" style="margin:6px 4px 0"><b>Cloud sync</b><span data-cloud-s></span></div>
    <section class="glass sm pad" style="display:grid;gap:12px" data-cloud></section>

    <div class="sec" style="margin:6px 4px 0"><b>Data</b><span></span></div>
    <div class="rlist">
      <button class="setrow" data-export><span class="ico">${icon('down')}</span><div><b>Export backup</b><small>Download everything as a file</small></div>${icon('chevr')}</button>
      <button class="setrow" data-import><span class="ico">${icon('up')}</span><div><b>Import backup</b><small>Restore from a backup file</small></div>${icon('chevr')}</button>
      <button class="setrow" data-tcopy><span class="ico">${icon('down')}</span><div><b>Copy data</b><small>Move data between Safari and the Home-Screen app</small></div>${icon('chevr')}</button>
      <button class="setrow" data-tpaste><span class="ico">${icon('up')}</span><div><b>Paste data</b><small>Restore data copied from the other copy</small></div>${icon('chevr')}</button>
      <button class="setrow" data-snaps><span class="ico">${icon('up')}</span><div><b>Previous versions</b><small>Undo a restore or sync, saved automatically</small></div>${icon('chevr')}</button>
      <button class="setrow" data-refresh><span class="ico">${icon('refresh')}</span><div><b>Refresh app files</b><small>Fix a stuck or outdated version</small></div>${icon('chevr')}</button>
      <button class="setrow" data-reset><span class="ico" style="color:var(--rose)">${icon('trash')}</span><div><b style="color:var(--rose)">Reset everything</b><small>Back to the original numbers</small></div>${icon('chevr')}</button>
      <input type="file" accept="application/json,.json" data-ifile hidden>
    </div>
    <div class="hrs" style="text-align:center;padding:4px 0 8px">Hossam Pro 2.5 · Liquid Glass</div>
  </div>`);
  const $b = s => $(s, body);
  const sh = sheet({ title: 'Settings', body, full: true });
  { const order = ['auto', 'light', 'dark']; segmented($b('[data-theme-seg]'), ['Auto', 'Light', 'Dark'], i => setPref(order[i]), Math.max(0, order.indexOf(getPref()))); }

  // profile
  const draw = () => {
    $b('[data-av]').innerHTML = avatarHtml(76);
    $b('[data-rings]').innerHTML = RINGS.map(([c, col]) => `<button data-ring="${c}" aria-label="Ring color" style="flex:none;width:30px;height:30px;border-radius:50%;background:${col};box-shadow:${(state.profile.ringClass || 'ring-gold') === c ? '0 0 0 3px var(--bg),0 0 0 5px ' + col : 'inset 0 0 0 1px rgba(255,255,255,.3)'}"></button>`).join('');
    ctx.refreshAvatars && ctx.refreshAvatars();
  };
  draw();
  $b('[data-name]').value = state.profile.name || '';
  $b('[data-name]').addEventListener('input', e => { state.profile.name = e.target.value; commit(); });
  $b('[data-rings]').addEventListener('click', e => { const b = e.target.closest('[data-ring]'); if (b) { state.profile.ringClass = b.dataset.ring; commit(); draw(); } });
  const pickPhoto = () => $b('[data-file]').click();
  $b('[data-av]').addEventListener('click', pickPhoto); $b('[data-photo]').addEventListener('click', pickPhoto);
  $b('[data-file]').addEventListener('change', e => { const f = e.target.files[0]; if (f) openCrop(f, draw); e.target.value = ''; });

  // privacy + security
  const refresh = () => {
    $b('[data-t-priv]').classList.toggle('on', !!state.hideBalance);
    $b('[data-t-lock]').classList.toggle('on', !!state.security.enabled);
    $b('[data-pin-s]').textContent = hasPin() ? 'PIN is set' : 'Not set';
    const linked = !!state.security.credentialId;
    $b('[data-face-s]').textContent = linked ? 'Linked on this device' : (window.isSecureContext ? 'Not linked' : 'Needs HTTPS');
    $b('[data-face]').textContent = linked ? 'Remove' : 'Link';
    $b('[data-auto]').value = String(state.security.autoLock);
  };
  refresh();
  $b('[data-priv]').addEventListener('click', () => { state.hideBalance = !state.hideBalance; commit(); refresh(); });
  $b('[data-lock]').addEventListener('click', () => {
    const want = !state.security.enabled;
    if (want && !state.security.pinHash) { $b('[data-sec-s]').textContent = 'Set a 4-digit PIN first'; $b('[data-sec-s]').style.color = 'var(--rose)'; anim($b('[data-pin]'), { transform: ['translateX(-6px)', 'translateX(6px)', 'translateX(0)'] }, { duration: .3 }); return; }
    state.security.enabled = want; $b('[data-sec-s]').textContent = want ? 'Lock is on' : 'Lock is off'; $b('[data-sec-s]').style.color = ''; commit(); refresh();
  });
  $b('[data-pin]').addEventListener('input', async e => {
    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4);
    if (e.target.value.length === 4) { await storePin(e.target.value); e.target.value = ''; $b('[data-sec-s]').textContent = 'PIN updated'; $b('[data-sec-s]').style.color = ''; refresh(); }
  });
  $b('[data-face]').addEventListener('click', async () => { const res = await toggleFaceId(); $b('[data-sec-s]').textContent = res.msg; $b('[data-sec-s]').style.color = res.bad ? 'var(--rose)' : ''; refresh(); });
  $b('[data-auto]').addEventListener('change', e => { state.security.autoLock = parseInt(e.target.value); scheduleSave(); });

  // cloud
  const cbox = $b('[data-cloud]');
  const drawCloud = () => {
    $b('[data-cloud-s]').textContent = cloud.status === 'on' ? 'On' : 'Off';
    if (cloud.status === 'on') {
      cbox.innerHTML = `<div style="display:flex;align-items:center;gap:12px"><span class="ico setrow" style="padding:0;width:36px;height:36px;display:grid;place-items:center;border:0;color:var(--a1)">${icon('cloud')}</span><div style="min-width:0"><b class="v" style="display:block">Synced</b><small class="v" style="display:block;color:var(--ink3)">${esc(cloud.user || '')}</small></div></div><button class="btn block" data-so>${icon('logout')}Sign out</button>`;
    } else {
      cbox.innerHTML = `<div class="hrs" style="line-height:1.5">Keep Safari and your Home Screen app in sync across devices.</div>
        <label class="fld"><span>Email</span><input class="in" type="email" data-em autocomplete="email" autocapitalize="off"></label>
        <label class="fld"><span>Password</span><input class="in" type="password" data-pw autocomplete="current-password"></label>
        <div class="hint" data-cs style="color:var(--rose)"></div>
        <div class="grid2"><button class="btn pri" data-si>Sign in</button><button class="btn" data-su>Create account</button></div>`;
    }
  };
  drawCloud();
  const onCloud = () => drawCloud(); cloud.listeners.add(onCloud);
  cbox.addEventListener('click', async e => {
    const msg = t => { const n = $('[data-cs]', cbox); if (n) { n.textContent = t; n.style.color = 'var(--rose)'; } };
    const em = () => ($('[data-em]', cbox).value || '').trim(), pw = () => $('[data-pw]', cbox).value || '';
    if (e.target.closest('[data-so]')) { await cloudSignOut(); return; }
    const si = e.target.closest('[data-si]'), su = e.target.closest('[data-su]');
    if (!si && !su) return;
    if (!em() || !pw()) return msg('Enter your email and password');
    const n = $('[data-cs]', cbox); n.textContent = si ? 'Signing in…' : 'Creating account…'; n.style.color = 'var(--ink3)';
    try { si ? await cloudSignIn(em(), pw()) : await cloudSignUp(em(), pw()); setCloudSkipped(false); } catch (err) { msg(err.message || 'Failed'); }
  });
  cloudInit();

  // data
  $b('[data-export]').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'hossam_tg_promax_backup.json'; a.click();
  });
  $b('[data-snaps]').addEventListener('click', () => {
    const list = readSnaps().slice().reverse(), body = document.createElement('div');
    body.innerHTML = list.length ? list.map((x, i) => `<div class="setrow" style="cursor:default"><div style="flex:1;min-width:0"><b>${new Date(x.t).toLocaleString()}</b><small>${esc(x.l || '')}</small></div><button class="btn" data-sn="${i}" style="height:34px">Restore</button></div>`).join('') : '<p class="muted">No versions yet. They are saved automatically.</p>';
    const sh2 = sheet({ title: 'Previous versions', body });
    body.addEventListener('click', e => { const b = e.target.closest('[data-sn]'); if (!b) return; replaceState(list[+b.dataset.sn].s, 'before-undo'); toast('Version restored'); sh2.close(); refresh(); draw(); });
  });
  $b('[data-tcopy]').addEventListener('click', copyData);
  $b('[data-tpaste]').addEventListener('click', () => pasteSheet());
  $b('[data-import]').addEventListener('click', () => $b('[data-ifile]').click());
  $b('[data-ifile]').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = ev => { try { replaceState(JSON.parse(ev.target.result)); toast('Backup restored'); refresh(); draw(); } catch (err) { toast('Invalid backup file'); } };
    rd.readAsText(f); e.target.value = '';
  });
  $b('[data-reset]').addEventListener('click', async () => { if (await confirmBox({ title: 'Reset everything?', msg: 'All data returns to the original Excel numbers. This cannot be undone.', ok: 'Reset', danger: true })) { replaceState(structuredClone(DEFAULT_STATE)); toast('Reset done'); sh.close(); } });
  $b('[data-refresh]').addEventListener('click', async () => {
    toast('Clearing old files…');
    try { if ('serviceWorker' in navigator) { const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map(x => x.unregister())); } if (window.caches) { const keys = await caches.keys(); await Promise.all(keys.map(k => caches.delete(k))); } } catch (e) {}
    const url = new URL(location.href); url.searchParams.set('_r', Date.now()); location.replace(url.toString());
  });
  return sh;
}

// ── avatar crop sheet (canvas, pinch-free drag + zoom slider) ──
function openCrop(file, done) {
  const rd = new FileReader();
  rd.onload = ev => {
    const img = new Image();
    img.onload = () => {
      // pre-scale huge phone photos once so dragging stays at 60fps
      const max = 900, k = Math.min(1, max / Math.max(img.width, img.height));
      const src = document.createElement('canvas'); src.width = Math.round(img.width * k); src.height = Math.round(img.height * k);
      src.getContext('2d').drawImage(img, 0, 0, src.width, src.height);
      const body = el(`<div class="cropbox"><canvas width="200" height="200"></canvas><input type="range" min="1" max="3.5" step="0.01" value="1" aria-label="Zoom"><div class="hrs">Drag to position · slide to zoom</div><button class="btn pri block">${icon('check')}Use this photo</button></div>`);
      const cv = $('canvas', body), ctx2 = cv.getContext('2d'), zoom = $('input', body);
      const S = { scale: 1, ox: 0, oy: 0, drag: false, sx: 0, sy: 0 };
      const paint = () => {
        const cw = cv.width, ch = cv.height, base = Math.max(cw / src.width, ch / src.height), tot = base * S.scale, w = src.width * tot, h = src.height * tot;
        ctx2.fillStyle = '#000'; ctx2.fillRect(0, 0, cw, ch); ctx2.drawImage(src, (cw - w) / 2 + S.ox, (ch - h) / 2 + S.oy, w, h);
      };
      paint();
      const k2 = () => 200 / cv.getBoundingClientRect().width;
      cv.addEventListener('pointerdown', e => { S.drag = true; S.sx = e.clientX * k2() - S.ox; S.sy = e.clientY * k2() - S.oy; cv.setPointerCapture(e.pointerId); });
      cv.addEventListener('pointermove', e => { if (!S.drag) return; S.ox = e.clientX * k2() - S.sx; S.oy = e.clientY * k2() - S.sy; paint(); });
      ['pointerup', 'pointercancel'].forEach(t => cv.addEventListener(t, () => { S.drag = false; }));
      zoom.addEventListener('input', () => { S.scale = parseFloat(zoom.value); paint(); });
      const sh = sheet({ title: 'Profile photo', body });
      $('button', body).addEventListener('click', () => { state.profile.avatar = cv.toDataURL('image/jpeg', 0.88); commit(); done(); sh.close(); });
    };
    img.src = ev.target.result;
  };
  rd.readAsDataURL(file);
}

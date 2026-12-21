// Move data between two separate copies of the app (Safari tab vs. an old Home-Screen app) with plain text.
// iOS keeps their storage apart, so a text code is the bridge that never needs an account.
import { state, replaceState } from '../core/store.js';
import { sheet, toast, $ } from './kit.js';

export const isStandalone = () => !!(navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches));

export async function copyData() {
  const txt = 'HOSSAMPRO1:' + btoa(unescape(encodeURIComponent(JSON.stringify(state))));
  try { await navigator.clipboard.writeText(txt); toast('Data copied'); return true; }
  catch { const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} ta.remove(); toast(ok ? 'Data copied' : 'Copy failed'); return ok; }
}

export function pasteSheet() {
  const body = document.createElement('div');
  body.innerHTML = `<p class="muted" style="margin:0 0 10px">Paste the data copied from the other copy of the app.</p>
    <textarea class="inp" data-tx-code rows="5" style="width:100%;height:120px;padding:10px;resize:none" placeholder="HOSSAMPRO1:…"></textarea>
    <button class="btn pri" data-tx-go style="width:100%;margin-top:10px">Restore data</button>`;
  const sh = sheet({ title: 'Paste data', body });
  $('[data-tx-go]', body).addEventListener('click', () => {
    const v = $('[data-tx-code]', body).value.trim();
    try {
      if (!v.startsWith('HOSSAMPRO1:')) throw 0;
      const obj = JSON.parse(decodeURIComponent(escape(atob(v.slice(11)))));
      replaceState(obj); toast('Data restored'); setTimeout(() => location.reload(), 500);
    } catch { toast('Invalid data'); }
  });
  return sh;
}

// Shown only inside an installed Home-Screen copy: explains the split and offers one-tap rescue.
export function standaloneNotice() {
  if (!isStandalone()) return;
  try { if (localStorage.getItem('hossam_sa_seen') === '1') return; } catch {}
  const body = document.createElement('div');
  body.innerHTML = `<p style="margin:0 0 10px;line-height:1.5">This Home-Screen app keeps its own separate storage on iPhone, apart from Safari.<br>Copy your data here, then paste it in Safari (Settings → Paste data).</p>
    <button class="btn pri" data-tx-c style="width:100%">Copy my data</button>
    <button class="btn" data-tx-n style="width:100%;margin-top:8px">Don't show again</button>`;
  const sh = sheet({ title: 'Separate copy', body });
  $('[data-tx-c]', body).addEventListener('click', copyData);
  $('[data-tx-n]', body).addEventListener('click', () => { try { localStorage.setItem('hossam_sa_seen', '1'); } catch {} sh.close && sh.close(); });
}

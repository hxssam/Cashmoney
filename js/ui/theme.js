// Appearance: Auto (follows the phone), Light or Dark. Stored per device (not synced).
const KEY = 'hossam_theme';
const mq = matchMedia('(prefers-color-scheme: dark)');
export const getPref = () => { try { return localStorage.getItem(KEY) || 'auto'; } catch (e) { return 'auto'; } };
export function apply() {
  const p = getPref(), eff = p === 'auto' ? (mq.matches ? 'dark' : 'light') : p;
  document.documentElement.dataset.theme = eff;
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = eff === 'dark' ? '#05060b' : '#eceef4';
  return eff;
}
export function setPref(p) { try { localStorage.setItem(KEY, p); } catch (e) {} apply(); }
mq.addEventListener && mq.addEventListener('change', apply);

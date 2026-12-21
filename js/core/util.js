// Pure helpers (no state). parseNum/fmt are ported verbatim from the legacy app so numbers behave identically.
import { RUB_DENOMS } from './data.js';

export function parseNum(val) {
  if (val === undefined || val === null || val === '') return 0;
  const normalized = String(val)
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[٫,]/g, '.')
    .replace(/\s/g, '');
  const n = parseFloat(normalized);
  return isNaN(n) ? 0 : n;
}
export function fmt(n, d = 0) {
  return Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}
/** compact money: 1.2K / 3.4M for tight spaces */
export function fmtCompact(n) {
  const a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B';
  if (a >= 1e6) return (n / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M';
  if (a >= 1e4) return (n / 1e3).toFixed(1).replace(/\.?0+$/, '') + 'K';
  return fmt(n);
}
export const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const sumNotes = o => RUB_DENOMS.reduce((a, d) => a + d * (o[d] || 0), 0);
/** greedy note breakdown of an amount (rounded down to 50) */
export function breakdownAmt(amount) {
  const out = {}; let r = Math.floor(Math.abs(amount) / 50) * 50;
  RUB_DENOMS.forEach(d => { const n = Math.floor(r / d); if (n > 0) { out[d] = n; r -= n * d; } });
  return out;
}
export function shortDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return iso || '';
  const mo = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m[2] - 1] || m[2];
  return `${+m[3]} ${mo}`;
}
export function defaultTimeRangeForHours(h) {
  const num = parseFloat(h) || 0;
  if (num <= 0) return '';
  const endHour = (12 + num) % 24;
  const eH = Math.floor(endHour);
  const eM = Math.round((endHour - eH) * 60);
  return `12:00→${String(eH).padStart(2, '0')}:${String(eM).padStart(2, '0')}`;
}
export const raf2 = fn => requestAnimationFrame(() => requestAnimationFrame(fn));

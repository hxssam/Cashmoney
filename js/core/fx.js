// Live FX sync — runs ONLY when the user taps "Update rates" (never automatically), exactly like the legacy app.
import { state, commit } from './store.js';
import { parseNum } from './util.js';

const URLS = [
  'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
  'https://open.er-api.com/v6/latest/USD',
  'https://api.exchangerate-api.com/v4/latest/USD'
];

export async function syncRates() {
  const { WORLD_CURRENCIES } = await import('./currencies.js');
  let ratesObj = null;
  for (const url of URLS) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) continue;
      const data = await res.json();
      if (data.usd && data.usd.rub) {
        ratesObj = {};
        Object.keys(data.usd).forEach(k => ratesObj[k.toUpperCase()] = data.usd[k]);
        break;
      } else if (data.rates && data.rates.RUB) { ratesObj = data.rates; break; }
    } catch (err) {}
  }
  if (!(ratesObj && ratesObj.RUB && ratesObj.EGP)) return { ok: false };
  const rubPerUsd = +(ratesObj.RUB).toFixed(2);
  const egpPerUsd = +(ratesObj.EGP).toFixed(2);
  state.rates.usdRub = rubPerUsd; state.rates.usdEgp = egpPerUsd; state.rates.manual = false;
  const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  state.lastFxSyncDate = `${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} • ${nowTime}`;
  Object.keys(WORLD_CURRENCIES).forEach(code => {
    if (ratesObj[code]) WORLD_CURRENCIES[code].defaultRubRate = +(rubPerUsd / ratesObj[code]).toFixed(4);
  });
  state.foreignNotes.forEach(item => {
    if (ratesObj[item.currency]) { item.manualRate = false; item.rateToRub = +(rubPerUsd / ratesObj[item.currency]).toFixed(4); }
  });
  commit();
  return { ok: true, when: state.lastFxSyncDate };
}

/** rate (₽ per 1 unit) for a freshly chosen currency */
export async function defaultRate(code) {
  if (code === 'USD') return state.rates.usdRub;
  if (code === 'EGP') return +(state.rates.usdRub / state.rates.usdEgp).toFixed(3);
  const { WORLD_CURRENCIES } = await import('./currencies.js');
  return (WORLD_CURRENCIES[code] && WORLD_CURRENCIES[code].defaultRubRate) || 0;
}

/** user typed a base rate (USD→RUB / USD→EGP): propagate to the USD & EGP rows */
export function onBaseRate(usdRub, usdEgp) {
  state.rates.manual = true;
  state.rates.usdRub = parseNum(usdRub) || state.rates.usdRub || 1;
  state.rates.usdEgp = parseNum(usdEgp) || state.rates.usdEgp || 1;
  state.foreignNotes.forEach(item => {
    if (item.currency === 'USD') item.rateToRub = state.rates.usdRub;
    if (item.currency === 'EGP') item.rateToRub = +(state.rates.usdRub / state.rates.usdEgp).toFixed(3);
  });
  commit();
}

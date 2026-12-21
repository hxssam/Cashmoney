// Bank of Russia banknotes, drawn as vector art: real colours, guilloche, landmark engraving,
// security thread, hologram and serial. Each note is rendered once to a data-URI <img> (cheap to paint, no id clashes).
const FONT = "'SF Pro Display','Helvetica Neue',Arial,'Segoe UI',Roboto,'DejaVu Sans',sans-serif";

export const NOTE_INFO = {
  50:   { a: '#b4d3ea', m: '#76a6cc', b: '#42729c', words: 'ПЯТЬДЕСЯТ РУБЛЕЙ',  place: 'Saint Petersburg', what: 'Peter & Paul Fortress · Rostral Column' },
  100:  { a: '#f7c07a', m: '#ec9244', b: '#b9591f', words: 'СТО РУБЛЕЙ',        place: 'Moscow',           what: 'Spasskaya Tower · MSU · Ostankino Tower' },
  200:  { a: '#a5dd9f', m: '#5cb764', b: '#2a7a42', words: 'ДВЕСТИ РУБЛЕЙ',     place: 'Sevastopol',       what: 'Chersonesos · Monument to the Scuttled Ships' },
  500:  { a: '#cfa2ec', m: '#9965c9', b: '#5f3496', words: 'ПЯТЬСОТ РУБЛЕЙ',    place: 'Arkhangelsk',      what: 'Solovetsky Monastery · Peter the Great' },
  1000: { a: '#8fe3d4', m: '#37bfb0', b: '#13867f', words: 'ТЫСЯЧА РУБЛЕЙ',     place: 'Nizhny Novgorod',  what: 'Nikolskaya Tower · Meteor hydrofoil · 2025 design' },
  2000: { a: '#7ab9ee', m: '#3b86d6', b: '#1f4fa0', words: 'ДВЕ ТЫСЯЧИ РУБЛЕЙ', place: 'Vladivostok',      what: 'Russky Bridge · Vostochny Cosmodrome' },
  5000: { a: '#f7a07a', m: '#e0643f', b: '#a02e27', words: 'ПЯТЬ ТЫСЯЧ РУБЛЕЙ', place: 'Yekaterinburg',    what: 'Europe–Asia stele · Tale of the Urals · 2023 design' },
};

const dome = (cx, by, r) => `<path d="M${cx - r} ${by}Q${cx - r * 1.35} ${by - r * 1.5} ${cx} ${by - r * 2.7}Q${cx + r * 1.35} ${by - r * 1.5} ${cx + r} ${by}Z"/><path d="M${cx} ${by - r * 2.7}v-${r * .9}M${cx - r * .35} ${by - r * 3.2}h${r * .7}" fill="none"/>`;
const crane = (x, y, s = 1) => `<path d="M${x} ${y}q${3 * s} ${-3.2 * s} ${6 * s} 0q${-3 * s} ${-1.2 * s} ${-6 * s} 0z"/>`;

// Landmark engravings, local box 70 x 44 (drawn dark with a pale outline — looks like intaglio print).
const ART = {
  50: () => `<rect x="2" y="35" width="66" height="7"/><path d="M0 42h70"/>
    <rect x="22" y="19" width="12" height="16"/><path d="M28 1l1.5 18h-3z"/><circle cx="28" cy="1.6" r=".9"/><rect x="25" y="14" width="6" height="5"/>
    <path d="M24 28q4-6 8 0v7h-8z" fill="#000" fill-opacity=".3"/>
    <rect x="50" y="12" width="5" height="23"/><rect x="48" y="9.5" width="9" height="2.6"/><path d="M51 9.5q1.5-5 3 0z"/>
    ${[16, 22, 28].map(y => `<path d="M49.6 ${y}h-3l1.2 2.2h1.8zM55.4 ${y}h3l-1.2 2.2h-1.8z"/>`).join('')}
    <path d="M4 38q4-2 8 0t8 0t8 0t8 0t8 0t8 0t8 0" fill="none"/>`,
  100: () => `<path d="M0 42h70"/><rect x="0" y="34" width="27" height="8"/>${[1, 5, 9, 13, 17, 21, 25].map(x => `<rect x="${x}" y="32" width="2.4" height="2"/>`).join('')}
    <rect x="9" y="19" width="10" height="15"/><rect x="10" y="12" width="8" height="7"/><circle cx="14" cy="16" r="2.3"/><path d="M14 16v-1.5M14 16h1.2" fill="none"/><path d="M14 0.5l4 11.5h-8z"/><rect x="11.4" y="23" width="5" height="7" fill="#000" fill-opacity=".3"/>
    <rect x="34" y="17" width="9" height="25"/><rect x="28.5" y="27" width="5.5" height="15"/><rect x="43" y="27" width="5.5" height="15"/><rect x="36" y="11" width="5" height="6"/><path d="M38.5 1l2.2 10h-4.4z"/><path d="M38.5 1V-1" fill="none"/>
    <path d="M30 30h2M45 30h2M30 35h2M45 35h2M36.5 22h4M36.5 28h4" fill="none"/>
    <path d="M60 0l.9 33h-1.8z"/><ellipse cx="60" cy="22" rx="3.6" ry="1.6"/><ellipse cx="60" cy="16" rx="1.9" ry="1"/><path d="M54 42l6-11 6 11z"/>`,
  200: () => `<path d="M4 42h62"/><path d="M4 42V12q8-10 16 0v30z"/><path d="M8 42V14q4-6 8 0v28z" fill="#000" fill-opacity=".38"/><circle cx="12" cy="24" r="2.2"/><rect x="2" y="10" width="20" height="2.2"/>
    <path d="M34 42l4-9 5 2 6-6 6 5 7-1v9z"/><rect x="48" y="11" width="4.2" height="21"/><rect x="46" y="9" width="8.2" height="2.3"/>
    <path d="M39 8q5-5 9 1 4-6 12-1-6-.5-9 4-3-4-12-4z"/>
    <path d="M0 40q3-1.5 6 0t6 0M30 41q3-1.5 6 0" fill="none"/>`,
  500: () => `<rect x="2" y="30" width="46" height="12"/><path d="M2 30h46M2 36h46" fill="none"/>${dome(11, 30, 4.2)}${dome(25, 30, 5.2)}${dome(39, 30, 4.2)}
    <rect x="9" y="30" width="4" height="12" fill="#000" fill-opacity=".3"/><rect x="23" y="30" width="4" height="12" fill="#000" fill-opacity=".3"/>
    <path d="M50 38h18l-3 5h-12z"/><path d="M56 38V14M62 38V18" fill="none"/><path d="M56 15q6 3 0 12zM62 19q5 3 0 10z"/><path d="M56 27q-5 2 0 9z"/>
    <path d="M0 43q5-2 10 0t10 0t10 0t10 0" fill="none"/>`,
  1000: () => `<path d="M0 42h70"/><rect x="0" y="33" width="12" height="9"/><rect x="34" y="33" width="12" height="9"/>
    ${[0, 4, 8, 34, 38, 42].map(x => `<rect x="${x}" y="31" width="2.6" height="2.2"/>`).join('')}
    <rect x="14" y="14" width="18" height="28"/>${[14, 17.7, 21.4, 25.1, 28.8].map(x => `<rect x="${x}" y="10.5" width="2.6" height="3.5"/>`).join('')}
    <path d="M23 0l9 10.5H14z"/><path d="M23 0V-1.5" fill="none"/><path d="M19 20q4-5 8 0v8h-8z" fill="#000" fill-opacity=".34"/><rect x="21" y="32" width="4" height="10" fill="#000" fill-opacity=".34"/>
    <path d="M50 40h18l-3.2 4H53z"/><path d="M54 40v-5h8v5M57 35v-3h3v3" /><path d="M52 44l2-2M64 44l2-2" fill="none"/>
    <path d="M48 41q3-1.5 6 0t6 0t6 0t6 0" fill="none"/>
    <path d="M52 20l8-8 8 8" fill="none"/><path d="M60 12v22" fill="none"/><path d="M60 12L50 34M60 12L70 34M60 12L54 34M60 12L66 34" fill="none"/>`,
  2000: () => `<path d="M0 37h45M0 37v2h45v-2" /><path d="M12 37L16 5l4 32z"/><path d="M33 37L37 5l4 32z"/>
    ${[0, 1, 2, 3, 4, 5].map(i => `<path d="M16 6L${1 + i * 2.3} 37M16 6L${31 - i * 2.3} 37M37 6L${22 + i * 2.3} 37M37 6L${52 - i * 2.3} 37" fill="none"/>`).join('')}
    <path d="M0 42q4-1.6 8 0t8 0t8 0t8 0t8 0t8 0t8 0" fill="none"/>
    <path d="M60 1q3.4 6 3.4 14v22h-6.8V15q0-8 3.4-14z"/><path d="M56.4 22h-3v14l3 2zM63.6 22h3v14l-3 2z"/><path d="M58 38l2 6 2-6z"/><path d="M57 14h6" fill="none"/>`,
  5000: () => `<path d="M0 43h70"/><path d="M0 40L9 28l7 8 11-18 9 14 8-8 10 16z"/>
    <rect x="9" y="4" width="4" height="36"/><rect x="15" y="9" width="3.4" height="31"/><circle cx="14" cy="6" r="2.6" fill="none"/><rect x="6" y="38" width="15" height="4"/>
    <rect x="46" y="32" width="18" height="10"/><rect x="49" y="26" width="12" height="6"/><rect x="52" y="14" width="6" height="12"/>
    <circle cx="55" cy="10.5" r="3"/><path d="M52 15q-5 4-4 11h14q1-7-4-11z" fill-opacity=".6"/>
    <path d="M0 44q4-1.6 8 0t8 0t8 0t8 0t8 0t8 0" fill="none"/>`,
};

const cache = {};
export function noteSVG(d) {
  const p = NOTE_INFO[d]; if (!p) return '';
  const big = d >= 1000, fs = d >= 1000 ? 25 : d >= 100 ? 29 : 33;
  const gid = 'n' + d;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 65" width="600" height="260">
<defs>
<linearGradient id="${gid}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.a}"/><stop offset=".5" stop-color="${p.m}"/><stop offset="1" stop-color="${p.b}"/></linearGradient>
<radialGradient id="${gid}s" cx=".74" cy=".42" r=".6"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<radialGradient id="${gid}v" cx=".5" cy=".5" r=".75"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".32"/></radialGradient>
<pattern id="${gid}w1" width="10" height="5" patternUnits="userSpaceOnUse"><path d="M0 2.5Q2.5 0 5 2.5T10 2.5" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width=".38"/></pattern>
<pattern id="${gid}w2" width="10" height="5" patternTransform="rotate(18) translate(2 1)" patternUnits="userSpaceOnUse"><path d="M0 2.5Q2.5 5 5 2.5T10 2.5" fill="none" stroke="#000" stroke-opacity=".16" stroke-width=".34"/></pattern>
<linearGradient id="${gid}t" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".1"/><stop offset=".5" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity=".1"/></linearGradient>
<linearGradient id="${gid}h" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff8ad8"/><stop offset=".3" stop-color="#ffe27a"/><stop offset=".55" stop-color="#7affc6"/><stop offset=".8" stop-color="#7ab4ff"/><stop offset="1" stop-color="#d28aff"/></linearGradient>
<linearGradient id="${gid}n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="${p.a}"/></linearGradient>
</defs>
<rect width="150" height="65" rx="3.2" fill="url(#${gid}g)"/>
<rect width="150" height="65" rx="3.2" fill="url(#${gid}w1)"/><rect width="150" height="65" rx="3.2" fill="url(#${gid}w2)"/>
<ellipse cx="104" cy="31" rx="40" ry="27" fill="url(#${gid}s)"/>
<g fill="none" stroke="#fff" stroke-opacity=".16" stroke-width=".3">${[8, 14, 20, 26].map(r => `<circle cx="18" cy="48" r="${r}"/>`).join('')}${[10, 18, 26].map(r => `<circle cx="136" cy="14" r="${r}"/>`).join('')}</g>
<rect x="2.6" y="2.6" width="144.8" height="59.8" rx="2" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width=".55"/>
<rect x="4.4" y="4.4" width="141.2" height="56.2" rx="1.4" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width=".3"/>
<g transform="translate(76 10)" fill="#000" fill-opacity=".34" stroke="#fff" stroke-opacity=".62" stroke-width=".42" stroke-linejoin="round">${ART[d]()}</g>
<rect x="69.4" y="3" width="2.6" height="59" fill="#000" fill-opacity=".18"/><rect x="69.7" y="3" width="2" height="59" fill="url(#${gid}t)"/><path d="M70.7 4v57" stroke="${p.b}" stroke-opacity=".55" stroke-width=".5" stroke-dasharray="1.6 1.2"/>
<text x="9" y="13" font-family="${FONT}" font-size="4.2" font-weight="800" letter-spacing=".4" textLength="57" lengthAdjust="spacingAndGlyphs" fill="#fff" fill-opacity=".92">БИЛЕТ БАНКА РОССИИ</text>
<text x="8.5" y="${d >= 1000 ? 41 : 42}" font-family="${FONT}" font-size="${fs}" font-weight="900" letter-spacing="-.8" fill="url(#${gid}n)" stroke="${p.b}" stroke-opacity=".6" stroke-width=".9" paint-order="stroke" textLength="${d >= 1000 ? 56 : d >= 100 ? 46 : 32}" lengthAdjust="spacingAndGlyphs">${d}</text>
<text x="9" y="49.6" font-family="${FONT}" font-size="4.2" font-weight="800" letter-spacing=".42" fill="#fff" fill-opacity=".92">${p.words}</text>
<text x="9" y="58" font-family="'SF Mono',Menlo,Consolas,monospace" font-size="4.3" font-weight="700" letter-spacing=".5" fill="#fff" fill-opacity=".85">${['аА', 'бК', 'вМ', 'гП', 'еС', 'жТ', 'иХ'][[50, 100, 200, 500, 1000, 2000, 5000].indexOf(d)]} ${String(d * 731).padStart(7, '0').slice(-7)}</text>
<text x="144" y="11.4" text-anchor="end" font-family="${FONT}" font-size="6.2" font-weight="900" fill="#fff" fill-opacity=".92">${d}</text>
<text x="144" y="60" text-anchor="end" font-family="${FONT}" font-size="6.2" font-weight="900" fill="#fff" fill-opacity=".92">${d}</text>
<text x="127" y="60" text-anchor="end" font-family="${FONT}" font-size="6" font-weight="900" fill="#fff" fill-opacity=".85">₽</text>
<ellipse cx="61" cy="57.2" rx="4.4" ry="3.6" fill="url(#${gid}h)" stroke="#fff" stroke-opacity=".7" stroke-width=".4"/><path d="M58 58.6q3-4.6 6-.4" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width=".5"/>
<rect width="150" height="65" rx="3.2" fill="url(#${gid}v)"/>
</svg>`;
}

// Personal photos: the user can replace any drawn note with a photo of the real note he holds (kept on this device only).
const PKEY = 'hossam_note_photos';
let photos = null;
const loadPhotos = () => photos || (photos = (() => { try { return JSON.parse(localStorage.getItem(PKEY) || '{}'); } catch (e) { return {}; } })());
export const hasPhoto = d => !!loadPhotos()[d];
export function setPhoto(d, url) {
  const p = loadPhotos(); if (url) p[d] = url; else delete p[d];
  try { localStorage.setItem(PKEY, JSON.stringify(p)); return true; } catch (e) { return false; }
}
/** shrink + crop any photo to the 150x65 note ratio */
export function photoToNote(file) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const W = 720, H = 312, c = document.createElement('canvas'); c.width = W; c.height = H;
      const ratio = W / H, sr = img.width / img.height; let sw = img.width, sh = img.height, sx = 0, sy = 0;
      if (sr > ratio) { sw = img.height * ratio; sx = (img.width - sw) / 2; } else { sh = img.width / ratio; sy = (img.height - sh) / 2; }
      c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, W, H); URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', .84));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('bad image')); };
    img.src = url;
  });
}

/** data-URI for <img src> */
export function noteSrc(d) {
  return loadPhotos()[d] || cache[d] || (cache[d] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(noteSVG(d)));
}

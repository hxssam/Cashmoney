// Minimal, dependency-free .xlsx writer (stored ZIP + SpreadsheetML). Works offline, on the phone.
const enc = new TextEncoder();
const x = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const colName = i => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
export const dateSerial = (y, m, d) => Math.round((Date.UTC(y, m, d) - Date.UTC(1899, 11, 30)) / 86400000);

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(files) {
  const parts = [], central = []; let off = 0;
  const hdr = (n, f) => { const b = new Uint8Array(n), v = new DataView(b.buffer); f(v); return b; };
  for (const [name, text] of files) {
    const nm = enc.encode(name), data = enc.encode(text), crc = crc32(data);
    const common = (v, at) => { v.setUint16(at, 20, true); v.setUint16(at + 2, 0x0800, true); v.setUint16(at + 4, 0, true); v.setUint32(at + 6, 0x58210000, true); v.setUint32(at + 10, crc, true); v.setUint32(at + 14, data.length, true); v.setUint32(at + 18, data.length, true); v.setUint16(at + 22, nm.length, true); };
    parts.push(hdr(30, v => { v.setUint32(0, 0x04034b50, true); common(v, 4); }), nm, data);
    central.push(hdr(46, v => { v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); common(v, 6); v.setUint32(42, off, true); }), nm);
    off += 30 + nm.length + data.length;
  }
  const size = central.reduce((a, b) => a + b.length, 0);
  const end = hdr(22, v => { v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, size, true); v.setUint32(16, off, true); });
  const all = [...parts, ...central, end], out = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
  let p = 0; for (const a of all) { out.set(a, p); p += a.length; }
  return out;
}

// ── styles ──  font, fill, border, numFmt, horizontal
const FONTS = ['<sz val="11"/><color rgb="FF1C1F2A"/>', '<b/><sz val="11"/><color rgb="FF1C1F2A"/>', '<b/><sz val="11"/><color rgb="FFFFFFFF"/>', '<b/><sz val="18"/><color rgb="FF141826"/>', '<sz val="10"/><color rgb="FF7A8095"/>', '<b/><sz val="13"/><color rgb="FF141826"/>'];
const FILLS = ['FF222838', 'FFF5F6FA', 'FFE6E9F2', 'FFE4F6EE'];
const NUM = { gen: 0, money: 164, date: 165 };
const STYLE = {
  base: [0, 0, 0, 'gen'], title: [3, 0, 0, 'gen'], sub: [4, 0, 0, 'gen'], h2: [5, 0, 0, 'gen'],
  head: [2, 2, 1, 'gen', 'center'], headL: [2, 2, 1, 'gen'],
  text: [0, 0, 1, 'gen'], center: [0, 0, 1, 'gen', 'center'], date: [0, 0, 1, 'date', 'center'], num: [0, 0, 1, 'gen', 'center'], money: [0, 0, 1, 'money'],
  work: [0, 5, 1, 'gen', 'center'], workDate: [0, 5, 1, 'date', 'center'], workMoney: [0, 5, 1, 'money'],
  off: [4, 3, 1, 'gen', 'center'], offDate: [4, 3, 1, 'date', 'center'], offMoney: [4, 3, 1, 'money'],
  label: [1, 3, 1, 'gen'], totL: [1, 4, 1, 'gen'], totN: [1, 4, 1, 'gen', 'center'], totM: [1, 4, 1, 'money']
};
const KEYS = Object.keys(STYLE);
function stylesXml() {
  const xfs = KEYS.map(k => { const [f, fill, b, n, h] = STYLE[k]; return `<xf numFmtId="${NUM[n]}" fontId="${f}" fillId="${fill}" borderId="${b}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"${h ? ` horizontal="${h}"` : ''}/></xf>`; }).join('');
  const side = t => `<${t} style="thin"><color rgb="FFD5D9E4"/></${t}>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0&quot; ₽&quot;;\\-#,##0&quot; ₽&quot;"/><numFmt numFmtId="165" formatCode="dd\\.mm\\.yyyy"/></numFmts>` +
    `<fonts count="${FONTS.length}">${FONTS.map(f => `<font>${f}<name val="Calibri"/><family val="2"/></font>`).join('')}</fonts>` +
    `<fills count="${FILLS.length + 2}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${FILLS.map(c => `<fill><patternFill patternType="solid"><fgColor rgb="${c}"/><bgColor indexed="64"/></patternFill></fill>`).join('')}</fills>` +
    `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${side('left')}${side('right')}${side('top')}${side('bottom')}<diagonal/></border></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${KEYS.length}">${xfs}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
}
// fills are indexed after the two built-ins: 2 = dark header, 3 = zebra, 4 = total, 5 = worked day

function sheetXml(sh) {
  const rows = sh.rows.map((row, r) => {
    const ht = sh.heights && sh.heights[r];
    const cells = (row || []).map((c, i) => {
      if (!c) return '';
      const ref = colName(i) + (r + 1), s = ` r="${ref}" s="${Math.max(0, KEYS.indexOf(c.s || 'base'))}"`;
      if (c.f !== undefined) return typeof c.v === 'string' ? `<c${s} t="str"><f>${x(c.f)}</f><v>${x(c.v)}</v></c>` : `<c${s}><f>${x(c.f)}</f><v>${+c.v || 0}</v></c>`;
      if (c.v === undefined || c.v === null || c.v === '') return `<c${s}/>`;
      return typeof c.v === 'number' && isFinite(c.v) ? `<c${s}><v>${c.v}</v></c>` : `<c${s} t="inlineStr"><is><t xml:space="preserve">${x(c.v)}</t></is></c>`;
    }).join('');
    return `<row r="${r + 1}"${ht ? ` ht="${ht}" customHeight="1"` : ''}>${cells}</row>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>` +
    `<sheetViews><sheetView workbookViewId="0" showGridLines="0">${sh.freeze ? `<pane ySplit="${sh.freeze}" topLeftCell="A${sh.freeze + 1}" activePane="bottomLeft" state="frozen"/>` : ''}</sheetView></sheetViews>` +
    `<sheetFormatPr defaultRowHeight="18" customHeight="1"/><cols>${sh.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` +
    `<sheetData>${rows}</sheetData>${sh.merges && sh.merges.length ? `<mergeCells count="${sh.merges.length}">${sh.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}` +
    `<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="${sh.landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="${sh.onePage ? 1 : 0}"/></worksheet>`;
}

/** sheets: [{ name, cols:[width], rows:[[{v,s,f}]], heights:{rowIndex:pt}, merges:['A1:F1'], freeze, landscape }] */
export function buildXlsx(sheets) {
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return zip([
    ['[Content_Types].xml', `${H}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${H}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><bookViews><workbookView/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${x(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr fullCalcOnLoad="1"/></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', stylesXml()],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)])
  ]);
}

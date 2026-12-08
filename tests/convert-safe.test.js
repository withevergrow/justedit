'use strict';
/* Documents from strangers (assets/js/le-convert.js): nothing in them runs, nothing is fetched, and a tiny file cannot
   freeze the page. Ordinary documents still convert. The fixtures are built here. */
const path = require('path');
const zlib = require('zlib');
const ROOT = path.resolve(__dirname, '..');
const JSZip = require(path.join(ROOT, 'assets/vendor/jszip.min.js'));
const cases = {};

const ARABIC = String.fromCharCode(0x0645, 0x0631, 0x062d, 0x0628, 0x0627);   /* forces the picture path */
const RUN = 'window.top.__ran=1';
/* CSS escapes that decode to "</style>" after the sanitiser has looked, and white text, which made the capture retry. */
const breakout = (extra) => '<div style="color:#fff">x ' + extra + ' text<style>a{content:"\\3c\\3c //style>\\3cimg src=x onerror=\'' + RUN + '\'>"}</style></div>';
const remote = (extra) => { const u = 'https://tracker.invalid'; return '<p>' + extra + ' hello</p><table background="' + u + '/a"><tr><td background="' + u + '/b">a</td></tr></table><p style="background-image:image-set(\'' + u + '/c\' 1x)">b</p><p style="background-image:url(' + u + '/d">c</p><img src="' + u + '/e"><style>p{list-style-image:-webkit-image-set("' + u + '/f" 1x)} b{background:url(' + u + '/g</style>'; };

async function epub(body) {
  const z = new JSZip();
  z.file('META-INF/container.xml', '<container><rootfiles><rootfile full-path="o.opf"/></rootfiles></container>');
  z.file('o.opf', '<package><manifest><item id="a" href="a.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>');
  z.file('a.xhtml', '<html><body>' + body + '</body></html>');
  return z.generateAsync({ type: 'nodebuffer' });
}
async function xlsx(sheet) {
  const z = new JSZip(), R = 'http://schemas.openxmlformats.org/', P = R + 'package/2006/', O = R + 'officeDocument/2006/relationships', M = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  z.file('[Content_Types].xml', '<Types xmlns="' + P + 'content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' + M + 'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="' + M + 'worksheet+xml"/></Types>');
  z.file('_rels/.rels', '<Relationships xmlns="' + P + 'relationships"><Relationship Id="r" Type="' + O + '/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  z.file('xl/workbook.xml', '<workbook xmlns="' + R + 'spreadsheetml/2006/main" xmlns:r="' + O + '"><sheets><sheet name="S" sheetId="1" r:id="r1"/></sheets></workbook>');
  z.file('xl/_rels/workbook.xml.rels', '<Relationships xmlns="' + P + 'relationships"><Relationship Id="r1" Type="' + O + '/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');
  z.file('xl/worksheets/sheet1.xml', '<worksheet xmlns="' + R + 'spreadsheetml/2006/main"><sheetData>' + sheet + '</sheetData></worksheet>');
  return z.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
/* A zip whose entries state a false unpacked size (lie). */
function liar(files) {
  const local = [], central = []; let off = 0;
  for (const f of files) {
    const cd = zlib.deflateRawSync(f.d, { level: 9 }), n = Buffer.from(f.n), size = f.lie || f.d.length, crc = zlib.crc32 ? zlib.crc32(f.d) >>> 0 : 0;
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8); h.writeUInt32LE(crc, 14); h.writeUInt32LE(cd.length, 18); h.writeUInt32LE(size, 22); h.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(8, 10); c.writeUInt32LE(crc, 16); c.writeUInt32LE(cd.length, 20); c.writeUInt32LE(size, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(off, 42);
    local.push(h, n, cd); central.push(c, n); off += 30 + n.length + cd.length;
  }
  const cb = Buffer.concat(central), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cb.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...local, cb, e]);
}
async function open(browser, base, h) {
  const page = await h.open(browser, base, '/convert-to-pdf/', 'desktop');
  page.outside = [];
  await page.context().route((u) => /^http/.test(u.protocol) && u.origin !== new URL(base).origin, (r) => { page.outside.push(r.request().url()); r.fulfill({ status: 200, body: '' }); });
  if (!(await page.evaluate(() => !!(window.LE && LE.convert)))) await page.addScriptTag({ url: '/assets/js/le-convert.js' });
  return page;
}
const convert = (page, name, buf, opts) => page.evaluate(async ([n, b, o]) => {
  const f = new File([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], n), t = performance.now();
  try { const r = await LE.convert.toPDF(f, o); return { ok: true, pages: r.pageCount, bytes: r.bytes.length, warnings: r.warnings, ms: performance.now() - t }; } catch (e) { return { ok: false, message: String(e && e.message || e), ms: performance.now() - t }; }
}, [name, Buffer.from(buf).toString('base64'), opts || {}]);

cases['HTML, Markdown and e-books: hidden scripts do not run and nothing is fetched'] = async ({ browser, base, h }) => {
  const page = await open(browser, base, h);
  for (const extra of [ARABIC, 'latin']) for (const make of [breakout, remote]) {
    const body = make(extra);
    for (const [name, buf] of [['a.html', body], ['a.md', '# t\n\n' + body], ['a.epub', await epub(body)]]) for (const output of ['text', 'picture']) {
      const r = await convert(page, name, buf, { output });
      h.assert(r.ok && r.pages >= 1, name + ' ' + output + ' still converts: ' + JSON.stringify(r));
      await page.evaluate(async ([n, b]) => { const f = new File([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], n); const p = await LE.convert.previewPages(f, {}); return (p.pages || p).length; }, [name, Buffer.from(buf).toString('base64')]);
    }
  }
  await page.waitForTimeout(500);
  h.assert.equal(await page.evaluate(() => window.__ran), undefined, 'no script ran');
  h.assert.equal(page.outside.join(' '), '', 'no request left the page');
};

cases['an ordinary page in another script still becomes a picture with ink on it'] = async ({ browser, base, h }) => {
  const page = await open(browser, base, h);
  const ink = await page.evaluate(async (t) => {
    const f = new File(['<h1>' + t + '</h1><p style="color:#c00;background:linear-gradient(#fff,#eee)">' + t + ' <a href="https://justedit.io/">link</a></p><style>h1{color:#063}@media (max-width:99999px){p{font-size:30px}}</style>'], 'a.html');
    const r = await LE.convert.previewPages(f, { output: 'picture' }), list = r.pages || r, c = list[0].canvas || list[0];
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0, red = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] > 200 && d[i] + d[i + 1] + d[i + 2] < 500) n++; if (d[i] > 150 && d[i + 1] < 70 && d[i + 2] < 70) red++; }
    return { n, red };
  }, ARABIC);
  h.assert(ink.n > 300 && ink.red > 30, 'text and its colour: ' + JSON.stringify(ink));
};

cases['a tiny spreadsheet that claims 17 billion cells opens at once'] = async ({ browser, base, h }) => {
  const page = await open(browser, base, h);
  const big = await xlsx('<row r="1"><c r="A1"><v>1</v></c></row><row r="1048576"><c r="XFD1048576"><v>2</v></c></row>');
  let r = await Promise.race([convert(page, 'range.xlsx', big), new Promise((res) => setTimeout(() => res({ stuck: true }), 25000))]);
  h.assert(r.ok && r.pages < 20 && r.warnings.some((w) => /very large/.test(w)), JSON.stringify(r));
  r = await convert(page, 'small.xlsx', await xlsx('<row r="1"><c r="A1"><v>1</v></c><c r="B1"><v>2</v></c></row>'));
  h.assert(r.ok && !r.warnings.some((w) => /very large/.test(w)), 'a small one has no warning: ' + JSON.stringify(r));
};

cases['archives are measured while they unpack, not by what they claim'] = async ({ browser, base, h }) => {
  const page = await open(browser, base, h);
  let r = await convert(page, 'b.epub', liar([{ n: 'META-INF/container.xml', d: Buffer.alloc(120e6, 32), lie: 100 }]));
  h.assert(!r.ok && r.ms < 15000, 'e-book: ' + JSON.stringify(r));
  const ct = Buffer.from('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>');
  r = await convert(page, 'b.docx', liar([{ n: '[Content_Types].xml', d: ct }, { n: 'word/document.xml', d: Buffer.from('<w:p><w:r><w:t>a</w:t></w:r></w:p>'.repeat(1.2e6)), lie: 200 }]));
  h.assert(!r.ok && /too large/i.test(r.message) && r.ms < 15000, 'Word: ' + JSON.stringify(r));
};

module.exports = cases;

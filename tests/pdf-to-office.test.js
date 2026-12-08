/* PDF to Word, Excel and PowerPoint (LE.pdfToOffice, assets/js/le-pdf-to-office.js) and its PDF Studio panel.
   The fixture (tests/fixtures/pdf-to-office/make-fixtures.js) has headings, paragraphs, mixed styles, two lists, a link and a
   picture (page 1), a ruled table with merged header cells and a borderless table (page 2), two columns (page 3) and a scan
   (page 4). Outputs are checked from their XML (every part well-formed), then read back by independent readers that ship with
   the site: mammoth (Word), SheetJS (Excel) and the converter's PowerPoint reader. */
'use strict';
const path = require('path');

const FX = path.join(__dirname, 'fixtures', 'pdf-to-office');

async function studio(h, browser, base, vp) {
  const page = await h.open(browser, base, '/pdf-studio/', vp || 'desktop');
  page.setDefaultTimeout(60000);
  page.foreign = [];
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(base) && !/^(data|blob):/.test(u)) page.foreign.push(u); });
  await h.need(page, ['tooffice']);
  await page.waitForFunction(() => window.LE && LE.pdfToOffice && LE.pdfDocs);
  await page.evaluate(() => {
    window.__fx = async (n) => new Uint8Array(await (await fetch('/tests/fixtures/pdf-to-office/' + n)).arrayBuffer());
    window.__zip = async (bytes) => {
      if (!window.JSZip) await LE.lazy('../assets/vendor/jszip.min.js');
      const z = await JSZip.loadAsync(bytes);
      const parts = {}, bad = [];
      for (const n of Object.keys(z.files)) {
        if (z.files[n].dir) continue;
        if (/\.(xml|rels)$/.test(n)) {
          const t = await z.file(n).async('string');
          parts[n] = t;
          const doc = new DOMParser().parseFromString(t, 'application/xml');
          if (doc.getElementsByTagName('parsererror').length) bad.push(n);
        } else parts[n] = (await z.file(n).async('uint8array')).length;
      }
      return { parts, bad };
    };
    window.__count = (s, re) => (s.match(re) || []).length;
  });
  return page;
}

const cases = {};

cases['Word: real text with headings, styles, two lists, a link, a picture, a ruled table with merged cells, a borderless table, two columns in reading order and a page per page'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const res = await LE.pdfToOffice.convert(await __fx('report.pdf'), { format: 'docx' });
    const z = await __zip(res.bytes);
    const doc = z.parts['word/document.xml'];
    const rels = z.parts['word/_rels/document.xml.rels'];
    const text = (doc.match(/<w:t[^>]*>[^<]*<\/w:t>/g) || []).map((t) => t.replace(/<[^>]+>/g, '')).join('');
    const wordText = (s) => s.replace(/&amp;/g, '&');
    if (!window.mammoth) await LE.lazy('../assets/vendor/mammoth.browser.min.js');
    const html = (await mammoth.convertToHtml({ arrayBuffer: res.bytes.buffer.slice(res.bytes.byteOffset, res.bytes.byteOffset + res.bytes.length) })).value;
    return {
      report: res.report, mime: res.mime, bad: z.bad, names: Object.keys(z.parts),
      h1: /<w:pStyle w:val="Heading1"\/>.{0,600}Quarterly Field Report/.test(doc), h2: __count(doc, /<w:pStyle w:val="Heading2"\/>/g),
      bold: /<w:b\/><w:bCs\/><w:color w:val="0D8C33"\/>.{0,120}on track/.test(doc), italic: /<w:i\/>.{0,200}Written by the field team/.test(doc),
      numIds: [...new Set((doc.match(/<w:numId w:val="(\d+)"\/>/g) || []))].length, listParas: __count(doc, /<w:numPr>/g),
      decimal: /<w:numFmt w:val="decimal"\/>/.test(z.parts['word/numbering.xml']), bullet: /<w:numFmt w:val="bullet"\/>/.test(z.parts['word/numbering.xml']),
      markerGone: !/•\s*Book/.test(text) && /Book the repair crews/.test(text) && !/1\.\s*Confirm/.test(text),
      link: /TargetMode="External"/.test(rels) && /https:\/\/example\.com\/field-report/.test(rels) && /<w:hyperlink r:id="rId\d+"/.test(doc),
      drawings: __count(doc, /<w:drawing>/g), media: Object.keys(z.parts).filter((n) => /^word\/media\//.test(n)).length,
      tables: __count(doc, /<w:tbl>/g), gridSpan: /<w:gridSpan w:val="2"\/>/.test(doc), vMerge: __count(doc, /<w:vMerge w:val="restart"\/>/g), tblHeader: __count(doc, /<w:tblHeader\/>/g),
      cells: ['North', '1,250.50', '$2,560.50', '15/03/2025', 'Valve kit', '12.5%'].every((t) => text.indexOf(t) >= 0),
      shade: /<w:shd w:val="clear" w:color="auto" w:fill="E6EBF5"\/>/.test(doc),
      cols: /<w:cols w:num="2" w:equalWidth="0">/.test(doc), colBreak: /<w:br w:type="column"\/>/.test(doc),
      order: [text.indexOf('Alpha notes begin'), text.indexOf('Alpha notes end'), text.indexOf('Omega notes begin'), text.indexOf('Omega notes end')],
      pages: __count(doc, /<w:type w:val="nextPage"\/>/g), pgSz: __count(doc, /<w:pgSz w:w="12240" w:h="15840"\/>/g),
      fonts: /w:ascii="Times New Roman"/.test(doc) && /w:ascii="Arial"/.test(doc), sizes: /<w:sz w:val="48"\/>/.test(doc),
      title: /<dc:title>Quarterly field report<\/dc:title>/.test(z.parts['docProps/core.xml']),
      html: { h1: /<h1>(<strong>)?Quarterly Field Report/.test(html), h1s: (html.match(/<h1>.{0,80}/) || [''])[0], h2: __count(html, /<h2>/g), tables: __count(html, /<table>/g), img: __count(html, /<img /g), ul: __count(html, /<ul>/g), ol: __count(html, /<ol>/g), li: __count(html, /<li>/g), link: /<a href="https:\/\/example\.com\/field-report">/.test(html), text: wordText(html).indexOf('Most sites were in good order') >= 0 }
    };
  });
  h.assert.equal(r.bad.length, 0, 'every XML part is well-formed: ' + r.bad.join(', '));
  h.assert(r.names.includes('word/document.xml') && r.names.includes('word/styles.xml') && r.names.includes('word/numbering.xml') && r.names.includes('[Content_Types].xml'), 'the package parts');
  h.assert.equal(r.mime, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  h.assert(r.h1 && r.h2 >= 3, 'title is Heading 1, section headings Heading 2: ' + r.h2);
  h.assert(r.bold && r.italic, 'bold, colour and italic are kept on the runs');
  h.assert.equal(r.numIds, 2, 'a bullet list and a numbered list');
  h.assert.equal(r.listParas, 6, 'six list paragraphs');
  h.assert(r.decimal && r.bullet && r.markerGone, 'list markers became Word numbering');
  h.assert(r.link, 'the link is a hyperlink to its address');
  h.assert(r.drawings >= 2 && r.media >= 2, 'the picture and the scan are pictures: ' + r.drawings + ' / ' + r.media);
  h.assert.equal(r.tables, 2, 'the ruled and the borderless table are Word tables');
  h.assert(r.gridSpan && r.vMerge >= 3 && r.tblHeader >= 2, 'merged header cells across and down, repeating header rows');
  h.assert(r.cells && r.shade, 'cell text and shading');
  h.assert(r.cols && r.colBreak, 'page 3 is a two-column section');
  h.assert(r.order.every((v, i) => v >= 0 && (!i || v > r.order[i - 1])), 'left column, then right column: ' + r.order);
  h.assert.equal(r.pages, 3, 'each PDF page starts a new page');
  h.assert(r.pgSz >= 4, 'Letter page size kept');
  h.assert(r.fonts && r.sizes, 'font families and the 24 pt title size');
  h.assert(r.title, 'document title');
  h.assert.equal(r.report.scanned.join(), '3', 'page 4 is reported as a scan');
  h.assert(r.html.h1 && r.html.h2 >= 3 && r.html.tables === 2 && r.html.img >= 2 && r.html.ul === 1 && r.html.ol === 1 && r.html.li === 6 && r.html.link && r.html.text, 'mammoth reads it back: ' + JSON.stringify(r.html));
  h.assert.equal(page.foreign.length, 0, 'nothing leaves the device');
  h.assert.noErrors(page);
};

cases['Word from a browser-printed PDF: subset fonts and kerned runs become paragraphs; drawn bullets, justified text, a spanning table, a vector picture, a link and CSS columns'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const res = await LE.pdfToOffice.convert(await __fx('printed.pdf'), { format: 'docx' });
    const z = await __zip(res.bytes);
    const doc = z.parts['word/document.xml'];
    const paras = (doc.match(/<w:p>.*?<\/w:p>/g) || []).map((p) => ({ t: (p.match(/<w:t[^>]*>[^<]*<\/w:t>/g) || []).map((t) => t.replace(/<[^>]+>/g, '')).join(''), x: p }));
    const find = (s) => paras.filter((p) => p.t.indexOf(s) >= 0)[0] || { t: '', x: '' };
    const xlsx = await LE.pdfToOffice.convert(await __fx('printed.pdf'), { format: 'xlsx' });
    if (!window.XLSX) await LE.lazy('../assets/vendor/xlsx.full.min.js');
    const wb = XLSX.read(xlsx.bytes, { type: 'array', cellNF: true });
    const s = wb.Sheets[wb.SheetNames[0]];
    return {
      bad: z.bad.length,
      h1: /Heading1/.test(find('Printed Annual Review').x),
      firstPara: find('This page was printed by a browser').t, firstJust: /<w:jc w:val="both"\/>/.test(find('This page was printed by a browser').x),
      oneParagraph: /all of that\.$/.test(find('This page was printed by a browser').t.trim()),
      bold: /<w:b\/>.{0,200}bold words/.test(doc), italic: /<w:i\/>.{0,200}italic words/.test(doc),
      link: /example\.org\/annual/.test(z.parts['word/_rels/document.xml.rels']) && /<w:hyperlink/.test(find('link to the full review').x),
      bullets: paras.filter((p) => /<w:numFmt w:val="bullet"\/>/.test(z.parts['word/numbering.xml']) && /<w:numPr>/.test(p.x)).map((p) => p.t),
      table: /<w:gridSpan w:val="2"\/>/.test(doc) && /<w:vMerge w:val="restart"\/>/.test(doc) && /w:fill="E6EBF5"/.test(doc),
      picture: (doc.match(/<w:drawing>/g) || []).length, media: Object.keys(z.parts).filter((n) => /^word\/media\//.test(n)).length,
      cols: /<w:cols w:num="2"/.test(doc), order: [doc.indexOf('The first column ends here'), doc.indexOf('Second column words come next')],
      a4: /<w:pgSz w:w="11(89|90)\d" w:h="168[34]\d"\/>/.test(doc),
      sheet: wb.SheetNames.length, staff: s.B3 && [s.B3.t, s.B3.v], opened: s.D3 && [s.D3.t, s.D3.v, s.D3.z], merges: (s['!merges'] || []).length
    };
  });
  h.assert.equal(r.bad, 0);
  h.assert(r.h1, 'the title is a heading');
  h.assert(r.oneParagraph && r.firstJust, 'three justified lines are one justified paragraph: ' + r.firstPara);
  h.assert(r.bold && r.italic && r.link, 'bold, italic and the link inside a sentence');
  h.assert.equal(JSON.stringify(r.bullets), JSON.stringify(['Revenue grew in every region', 'Two new offices opened', 'Customer waiting times halved']), 'bullets drawn as shapes became a bullet list');
  h.assert(r.table, 'the table keeps its spans and header shading');
  h.assert(r.picture >= 1 && r.media >= 1, 'the drawing (vector shapes) is kept as a picture');
  h.assert(r.cols && r.order[0] > 0 && r.order[1] > r.order[0], 'CSS columns become a two-column section in order');
  h.assert(r.a4, 'A4 page');
  h.assert(r.sheet === 1 && r.staff[0] === 'n' && r.staff[1] === 42 && r.opened[0] === 'n' && r.opened[2] === 'yyyy-mm-dd' && r.merges === 3, 'Excel: typed staff numbers, ISO dates and three merges: ' + JSON.stringify(r));
  h.assert.noErrors(page);
};

cases['Excel: each table its own sheet, typed numbers, money, dates and percentages, merged header cells, widths, frozen header rows'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const res = await LE.pdfToOffice.convert(await __fx('report.pdf'), { format: 'xlsx' });
    const z = await __zip(res.bytes);
    if (!window.XLSX) await LE.lazy('../assets/vendor/xlsx.full.min.js');
    const wb = XLSX.read(res.bytes, { type: 'array', cellNF: true, cellDates: false });
    const s1 = wb.Sheets[wb.SheetNames[0]], s2 = wb.Sheets[wb.SheetNames[1]];
    const c = (s, a) => s[a] ? { t: s[a].t, v: s[a].v, z: s[a].z || null } : null;
    const perPage = await LE.pdfToOffice.convert(await __fx('report.pdf'), { format: 'xlsx', sheets: 'page' });
    const wb2 = XLSX.read(perPage.bytes, { type: 'array' });
    const asText = await LE.pdfToOffice.convert(await __fx('report.pdf'), { format: 'xlsx', typed: false });
    const wb3 = XLSX.read(asText.bytes, { type: 'array' });
    return {
      bad: z.bad, names: wb.SheetNames, report: res.report,
      head: [c(s1, 'A1'), c(s1, 'B1'), c(s1, 'B2'), c(s1, 'C2')], merges: (s1['!merges'] || []).map((m) => XLSX.utils.encode_range(m)).sort(),
      north: [c(s1, 'A3'), c(s1, 'B3'), c(s1, 'D3'), c(s1, 'E3')], south: c(s1, 'B4'),
      parts: [c(s2, 'A1'), c(s2, 'B2'), c(s2, 'C2'), c(s2, 'D2'), c(s2, 'D5')],
      frozen: /<pane ySplit="2" topLeftCell="A3"[^>]*state="frozen"\/>/.test(z.parts['xl/worksheets/sheet1.xml']) && /<pane ySplit="1"[^>]*state="frozen"\/>/.test(z.parts['xl/worksheets/sheet2.xml']),
      widths: __count(z.parts['xl/worksheets/sheet1.xml'], /<col min="\d+" max="\d+" width="[\d.]+" customWidth="1"\/>/g),
      bold: /<font><b\/>/.test(z.parts['xl/styles.xml']) && /<c r="A1" s="(\d+)"/.test(z.parts['xl/worksheets/sheet1.xml']),
      perPage: wb2.SheetNames, textB3: wb3.Sheets[wb3.SheetNames[0]].B3 && wb3.Sheets[wb3.SheetNames[0]].B3.t
    };
  });
  h.assert.equal(r.bad.length, 0, 'well-formed parts: ' + r.bad.join(', '));
  h.assert.equal(JSON.stringify(r.names), JSON.stringify(['Page 2 table 1', 'Page 2 table 2']), 'one sheet per table');
  h.assert.equal(r.head[0].v, 'Region');
  h.assert.equal(r.head[1].v, '2025');
  h.assert.equal(r.head[2].v + r.head[3].v, 'Q1Q2', 'second header row');
  h.assert.equal(JSON.stringify(r.merges), JSON.stringify(['A1:A2', 'B1:C1', 'D1:D2', 'E1:E2']), 'merged header cells');
  h.assert.equal(r.north[0].v, 'North');
  h.assert(r.north[1].t === 'n' && r.north[1].v === 1250.5 && r.north[1].z === '#,##0.00', 'a number with its format: ' + JSON.stringify(r.north[1]));
  h.assert(r.north[2].t === 'n' && r.north[2].v === 2560.5 && /\$/.test(r.north[2].z), 'money: ' + JSON.stringify(r.north[2]));
  h.assert(r.north[3].t === 'n' && r.north[3].v === 45731 && r.north[3].z === 'dd/mm/yyyy', '15/03/2025 is a date: ' + JSON.stringify(r.north[3]));
  h.assert(r.south.t === 'n' && r.south.v === 980, 'plain decimals');
  h.assert.equal(r.parts[0].v, 'Part', 'borderless table header');
  h.assert(r.parts[1].t === 'n' && r.parts[1].v === 12, 'quantity');
  h.assert(r.parts[2].t === 'n' && r.parts[2].v === 45, 'price');
  h.assert(r.parts[3].t === 'n' && Math.abs(r.parts[3].v - 0.1) < 1e-9 && /%/.test(r.parts[3].z), '10% is 0.1 as a percentage');
  h.assert(Math.abs(r.parts[4].v - 0.125) < 1e-9, '12.5%');
  h.assert(r.frozen, 'header rows are frozen (two for the two-row header)');
  h.assert(r.widths >= 5, 'column widths: ' + r.widths);
  h.assert(r.bold, 'a bold header');
  h.assert.equal(JSON.stringify(r.perPage), JSON.stringify(['Page 2']), 'one sheet per page');
  h.assert.equal(r.textB3, 's', 'values as text when asked');
  h.assert.noErrors(page);
};

cases['PowerPoint: a slide per page at the page shape, editable text where it was, pictures as pictures, the scan as a picture; pictures only'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const res = await LE.pdfToOffice.convert(await __fx('report.pdf'), { format: 'pptx' });
    const z = await __zip(res.bytes);
    const slides = Object.keys(z.parts).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort();
    const pres = z.parts['ppt/presentation.xml'];
    const sz = /<p:sldSz cx="(\d+)" cy="(\d+)"\/>/.exec(pres);
    const s1 = z.parts['ppt/slides/slide1.xml'], s2 = z.parts['ppt/slides/slide2.xml'], s4 = z.parts['ppt/slides/slide4.xml'];
    const t1 = (s1.match(/<a:t>[^<]*<\/a:t>/g) || []).map((t) => t.replace(/<[^>]+>/g, '')).join('|');
    const title = /<a:off x="(\d+)" y="(\d+)"\/>.{0,700}Quarterly Field Report/.exec(s1);
    const pics = await LE.pdfToOffice.convert(await __fx('report.pdf'), { format: 'pptx', pictures: true });
    const z2 = await __zip(pics.bytes);
    /* the site's own PowerPoint reader opens it */
    let read = null;
    try {
      if (!LE.convert) await LE.lazy('../assets/js/le-convert.js');
      const out = await LE.convert.toHTML(new File([res.bytes], 'out.pptx', { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }));
      const s = typeof out === 'string' ? out : JSON.stringify(out, (k, v) => (v instanceof Node ? v.outerHTML || v.textContent : v));
      read = { title: /Quarterly Field Report/.test(s), table: /Valve kit/.test(s) };
    } catch (e) { read = { error: String(e && e.message || e) }; }
    return {
      bad: z.bad, slides: slides.length, ratio: sz ? +sz[1] / +sz[2] : 0, cx: sz && +sz[1],
      text: t1, title: title ? [+title[1] / 12700, +title[2] / 12700] : null, sizes: /sz="2400"/.test(s1), bold: / b="1"/.test(s1), colour: /<a:srgbClr val="0D8C33"\/>/.test(s1),
      link: /<a:hlinkClick r:id="rId\d+"\/>/.test(s1) && /example\.com\/field-report/.test(z.parts['ppt/slides/_rels/slide1.xml.rels']),
      pics1: (s1.match(/<p:pic>/g) || []).length, pics2: (s2.match(/<p:pic>/g) || []).length, txt2: /Valve kit/.test(s2) && /1,250\.50/.test(s2),
      s4pics: (s4.match(/<p:pic>/g) || []).length, s4text: (s4.match(/<p:sp>/g) || []).length,
      picsOnly: Object.keys(z2.parts).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).map((n) => [(z2.parts[n].match(/<p:pic>/g) || []).length, (z2.parts[n].match(/<p:sp>/g) || []).length]),
      bad2: z2.bad, read
    };
  });
  h.assert.equal(r.bad.length + r.bad2.length, 0, 'well-formed parts');
  h.assert.equal(r.slides, 4, 'four slides for four pages');
  h.assert(Math.abs(r.ratio - 612 / 792) < 0.001 && r.cx === 612 * 12700, 'slide size is the page size: ' + r.ratio);
  h.assert(/Quarterly Field Report/.test(r.text) && /Book the repair crews/.test(r.text) && /Status:/.test(r.text), 'slide 1 has the text: ' + r.text.slice(0, 200));
  h.assert(r.title && Math.abs(r.title[0] - 72) < 2 && Math.abs(r.title[1] - 72 + 24 * 0.25) < 14, 'the title box sits where the title was: ' + r.title);
  h.assert(r.sizes && r.bold && r.colour && r.link, 'sizes, bold, colour and the link are kept');
  h.assert.equal(r.pics1, 1, 'slide 1: the picture is a picture shape (no page drawing needed)');
  h.assert(r.pics2 >= 1 && r.txt2, 'slide 2: table rules underneath as a drawing, the cells as text');
  h.assert(r.s4pics === 1 && r.s4text === 0, 'slide 4 (a scan) is its picture');
  h.assert(r.picsOnly.length === 4 && r.picsOnly.every((x) => x[0] === 1 && x[1] === 0), 'pictures only: one picture per slide: ' + JSON.stringify(r.picsOnly));
  h.assert(r.read && !r.read.error && r.read.title, 'the converter reads it back: ' + JSON.stringify(r.read));
  h.assert.noErrors(page);
};

cases['A locked PDF asks for its password (wrong, then right); cancel stops a conversion; pages can be chosen'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const asked = [];
    const res = await LE.pdfToOffice.convert(await __fx('locked.pdf'), { format: 'docx', askPassword: (why) => { asked.push(why); return asked.length === 1 ? 'wrong' : 'open sesame'; } });
    const z = await __zip(res.bytes);
    let noPw = null;
    try { await LE.pdfToOffice.convert(await __fx('locked.pdf'), { format: 'docx' }); } catch (e) { noPw = e.code; }
    let gaveUp = null;
    try { await LE.pdfToOffice.convert(await __fx('locked.pdf'), { format: 'docx', askPassword: () => null }); } catch (e) { gaveUp = !!e.cancelled; }
    const ctl = { aborted: false };
    let stopped = null, seen = 0;
    try { await LE.pdfToOffice.convert(await __fx('report.pdf'), { format: 'docx', signal: ctl, onProgress: (d) => { seen++; if (d >= 1) ctl.aborted = true; } }); } catch (e) { stopped = !!e.cancelled; }
    const two = await LE.pdfToOffice.convert(await __fx('report.pdf'), { format: 'pptx', pages: '2-3' });
    return { asked, text: /Quarterly Field Report/.test(z.parts['word/document.xml']), noPw, gaveUp, stopped, seen, slides: two.report.slides };
  });
  h.assert.equal(JSON.stringify(r.asked), JSON.stringify(['required', 'incorrect']), 'asked, then asked again after a wrong password');
  h.assert(r.text, 'the unlocked text is converted');
  h.assert.equal(r.noPw, 'password', 'no password: a password error');
  h.assert.equal(r.gaveUp, true, 'giving up is a cancel');
  h.assert(r.stopped === true && r.seen >= 2, 'cancel stops at the next page');
  h.assert.equal(r.slides, 2, 'pages 2-3 only');
  h.assert.noErrors(page);
};

cases['200 pages convert in steps without freezing the page, with progress for every page'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    await LE.pdf.ready();
    const { PDFDocument, StandardFonts } = window.PDFLib;
    const doc = await PDFDocument.create();
    const f = await doc.embedFont(StandardFonts.Helvetica), b = await doc.embedFont(StandardFonts.HelveticaBold);
    for (let i = 0; i < 200; i++) {
      const p = doc.addPage([595, 842]);
      p.drawText('Chapter ' + (i + 1), { x: 56, y: 780, size: 18, font: b });
      for (let l = 0; l < 40; l++) p.drawText('Line ' + l + ' of page ' + (i + 1) + ': the quick brown fox jumps over the lazy dog again and again.', { x: 56, y: 750 - l * 16, size: 10, font: f });
    }
    const bytes = await doc.save();
    let maxGap = 0, last = performance.now(), calls = 0;
    const beat = setInterval(() => { const t = performance.now(); maxGap = Math.max(maxGap, t - last); last = t; }, 50);
    const t0 = performance.now();
    const res = await LE.pdfToOffice.convert(bytes, { format: 'docx', onProgress: () => { calls++; } });
    clearInterval(beat);
    const z = await __zip(res.bytes);
    return { ms: Math.round(performance.now() - t0), maxGap: Math.round(maxGap), calls, pages: res.report.pages, breaks: __count(z.parts['word/document.xml'], /<w:type w:val="nextPage"\/>/g), h1: __count(z.parts['word/document.xml'], /<w:pStyle w:val="Heading1"\/>/g), bad: z.bad.length };
  });
  h.assert.equal(r.pages, 200);
  h.assert.equal(r.breaks, 199, 'a page break per page');
  h.assert.equal(r.h1, 200, 'every chapter title is a heading');
  h.assert(r.calls >= 400, 'progress for every page read and written: ' + r.calls);
  h.assert(r.maxGap < 1500, 'the page stays responsive: longest pause ' + r.maxGap + ' ms in ' + r.ms + ' ms');
  h.assert.equal(r.bad, 0);
};

cases['Studio: Save & export lists Word, Excel and PowerPoint; the deep link waits for a PDF, opens at its format and downloads the file'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/?panel=export-office&job=excel', 'desktop');
  page.setDefaultTimeout(60000);
  await page.waitForFunction(() => window.PS && document.body.classList.contains('ps-ready'));
  await page.waitForLoadState('load');
  h.assert.equal(await page.evaluate(() => PS.pendingPanel), 'export-office', 'waits for a file');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('.ps-empty [data-pst="choose"]')]);
  await chooser.setFiles(path.join(FX, 'report.pdf'));
  await page.waitForSelector('.ps-pane[data-pane="export-office"] .pto-work[data-job="excel"]', { timeout: 30000 });
  /* the scan on page 4 would be read by itself (on when scans are found); this case is about the tables */
  await page.evaluate(() => { PS.toOffice.state.ocr = false; });
  const dl = await h.capture(page, () => page.click('.pto-work [data-act="pto-go"]'), 60000);
  h.assert(/\.xlsx$/.test(dl.name) && dl.buf[0] === 0x50 && dl.buf[1] === 0x4b, 'an .xlsx download: ' + dl.name);
  await page.waitForSelector('.pto-result strong');
  h.assert(/2 tables in 2 sheets/.test(await page.textContent('.pto-result')), 'the result says what was found');
  /* the format buttons switch the options; Save & export links here */
  await page.click('.pto-tabs [data-v="ppt"]');
  await page.waitForSelector('.pto-work[data-job="ppt"]');
  h.assert(/Pictures only/.test(await page.textContent('.pto-work')), 'PowerPoint options');
  await page.evaluate(() => PS.openPanel('export'));
  await page.waitForSelector('.ps-pane[data-pane="export"] [data-act="to-office"][data-job="word"]');
  await page.click('.ps-pane[data-pane="export"] [data-act="to-office"][data-job="word"]');
  await page.waitForSelector('.ps-pane[data-pane="export-office"] .pto-work[data-job="word"]');
  await page.evaluate(() => { PS.toOffice.state.ocr = false; });
  const dl2 = await h.capture(page, () => page.click('.pto-work [data-act="pto-go"]'), 60000);
  h.assert(/\.docx$/.test(dl2.name), 'a .docx download: ' + dl2.name);
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  h.assert.noErrors(page, [/Warning|Indexing/i]);
};

cases['Studio at phone size: the panel fits and converts an edited document through the studio\'s own PDF'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'phone');
  page.setDefaultTimeout(60000);
  await page.waitForFunction(() => window.PS && document.body.classList.contains('ps-ready'));
  await page.evaluate(async () => {
    const b = new Uint8Array(await (await fetch('/tests/fixtures/pdf-to-office/report.pdf')).arrayBuffer());
    await PS.addFiles([new File([b], 'report.pdf', { type: 'application/pdf' })]);
  });
  await page.waitForFunction(() => PS.S.pages.length === 4);
  /* rotate a page: the source is now the studio's saved PDF */
  await page.evaluate(() => { PS.S.pages[1].rotation = 90; });
  await page.evaluate(() => { PS.toOfficeJob = 'ppt'; PS.openPanel('export-office'); });
  await page.waitForSelector('.ps-pane[data-pane="export-office"] .pto-work[data-job="ppt"]', { timeout: 30000 });
  const last = await page.evaluate(() => { PS.toOffice.state.ocr = false; return PS.toOffice.run('ppt', { noDownload: true }).then((x) => x && { slides: x.report.slides, size: x.size }); });
  h.assert(last && last.slides === 4 && last.size > 1000, 'converted: ' + JSON.stringify(last));
  h.assert(await h.noOverflow(page), 'no sideways scroll at phone size');
  h.assert.noErrors(page, [/Warning|Indexing/i]);
};

cases['Studio: "Read text in scanned pages" reads the scan on this device first, and its words land in the Word file'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'desktop');
  page.setDefaultTimeout(120000);
  /* the text reader's models come from this site's copy (model hosts blocked); without them the classic reader reads */
  await page.route(/huggingface\.co|agents\.(?:justedit\.io|justedit\.io)/, (r) => r.abort());
  await page.waitForFunction(() => window.PS && document.body.classList.contains('ps-ready'));
  await page.evaluate(async () => {
    const b = new Uint8Array(await (await fetch('/tests/fixtures/pdf-to-office/report.pdf')).arrayBuffer());
    await PS.addFiles([new File([b], 'report.pdf', { type: 'application/pdf' })]);
  });
  await page.waitForFunction(() => PS.S.pages.length === 4);
  await page.evaluate(() => PS.openPanel('export-office'));
  await page.waitForSelector('.pto-work[data-job="word"]', { timeout: 30000 });
  const r = await page.evaluate(async () => {
    PS.toOffice.state.ocr = true;
    /* Editable layout keeps text only by default (spec 5.4); keep the picture as well here */
    PS.toOffice.state.scanPicture = 'page';
    PS.toOffice.state.pages = 'some'; PS.toOffice.state.range = '4';
    const last = await PS.toOffice.run('word', { noDownload: true });
    if (!last) return null;
    if (!window.JSZip) await LE.lazy('../assets/vendor/jszip.min.js');
    const z = await JSZip.loadAsync(last.bytes);
    const doc = await z.file('word/document.xml').async('string');
    return { text: (doc.match(/<w:t[^>]*>[^<]*<\/w:t>/g) || []).map((t) => t.replace(/<[^>]+>/g, '')).join(' '), notes: last.notes, pics: (doc.match(/<w:drawing>/g) || []).length, unchanged: PS.S.pages.length };
  });
  h.assert(r, 'converted');
  h.assert(/scanned/i.test(r.text) && /letter/i.test(r.text), 'the scan was read: ' + r.text.slice(0, 200));
  h.assert(r.pics >= 1, 'the scanned picture is kept when asked');
  h.assert(r.notes.some((n) => /read on this device/.test(n)), 'the result says the text was read: ' + JSON.stringify(r.notes));
  h.assert.equal(r.unchanged, 4, 'the open document is not changed');
  h.assert.noErrors(page, [/Warning|Indexing/i, /ERR_FAILED/, /status of 404/]);
};


/* ---------- engine options (contract C4) ---------- */

/* small PDFs built in the page with the vendored pdf-lib */
async function makers(page) {
  await page.evaluate(() => {
    window.__mk = async (fn) => {
      await LE.pdf.ready();
      const P = window.PDFLib;
      const doc = await P.PDFDocument.create();
      const F = { r: await doc.embedFont(P.StandardFonts.Helvetica), b: await doc.embedFont(P.StandardFonts.HelveticaBold) };
      await fn(doc, F, P);
      return doc.save();
    };
    /* a ruled table: rows of strings, top-left at (x, y) in PDF points from the bottom */
    window.__grid = (p, F, P, rows, x, y, widths, rh) => {
      const W = widths.reduce((a, b) => a + b, 0);
      for (let r = 0; r <= rows.length; r++) p.drawLine({ start: { x, y: y - r * rh }, end: { x: x + W, y: y - r * rh }, thickness: 0.75, color: P.rgb(0, 0, 0) });
      let cx = x;
      for (let c = 0; c <= widths.length; c++) { p.drawLine({ start: { x: cx, y }, end: { x: cx, y: y - rows.length * rh }, thickness: 0.75, color: P.rgb(0, 0, 0) }); cx += widths[c] || 0; }
      rows.forEach((row, r) => { let tx = x; row.forEach((v, c) => { if (v) p.drawText(v, { x: tx + 4, y: y - r * rh - rh + 6, size: 10, font: r ? F.r : F.b }); tx += widths[c]; }); });
    };
    window.__text = (xml) => (xml.match(/<w:t[^>]*>[^<]*<\/w:t>/g) || []).map((t) => t.replace(/<[^>]+>/g, '')).join('');
  });
}

cases['Word options: running header and footer become header and footer parts with a live page number; A4 paper; links, pictures, tables and columns can be turned off'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await makers(page);
  const r = await page.evaluate(async () => {
    const bytes = await __mk(async (doc, F) => {
      for (let i = 0; i < 3; i++) {
        const p = doc.addPage([612, 792]);
        p.drawText('Annual plan 2026', { x: 72, y: 752, size: 9, font: F.r });
        p.drawText('Section ' + (i + 1), { x: 72, y: 690, size: 16, font: F.b });
        for (let l = 0; l < 8; l++) p.drawText('This is body line ' + (l + 1) + ' of section ' + (i + 1) + ' with enough words to look like prose.', { x: 72, y: 660 - l * 15, size: 11, font: F.r });
        const foot = 'Page ' + (i + 1) + ' of 3';
        p.drawText(foot, { x: 306 - F.r.widthOfTextAtSize(foot, 9) / 2, y: 36, size: 9, font: F.r });
      }
    });
    const res = await LE.pdfToOffice.convert(bytes, { format: 'docx' });
    const z = await __zip(res.bytes);
    const doc = z.parts['word/document.xml'];
    const off = await LE.pdfToOffice.convert(bytes, { format: 'docx', word: { headersFooters: false } });
    const zo = await __zip(off.bytes);
    const a4 = await LE.pdfToOffice.convert(bytes, { format: 'docx', word: { pageSize: 'a4' } });
    const za = await __zip(a4.bytes);
    if (!window.mammoth) await LE.lazy('../assets/vendor/mammoth.browser.min.js');
    const html = (await mammoth.convertToHtml({ arrayBuffer: res.bytes.buffer.slice(res.bytes.byteOffset, res.bytes.byteOffset + res.bytes.length) })).value;
    const rep = await __fx('report.pdf');
    const t = async (pages, word) => (await __zip((await LE.pdfToOffice.convert(rep, { format: 'docx', pages, word })).bytes)).parts['word/document.xml'];
    const noLinks = await t('1', { links: false }), noPics = await t('1', { pictures: false }), noTables = await t('2', { tables: false }), noCols = await t('3', { columns: false }), withCols = await t('3', {});
    return {
      bad: z.bad.concat(zo.bad, za.bad), report: { headers: res.report.headers, footers: res.report.footers },
      header: z.parts['word/header1.xml'] || '', footer: z.parts['word/footer1.xml'] || '',
      refs: /<w:headerReference w:type="default" r:id="rId\d+"\/>/.test(doc) && /<w:footerReference w:type="default" r:id="rId\d+"\/>/.test(doc),
      ct: /\/word\/header1\.xml/.test(z.parts['[Content_Types].xml']) && /\/word\/footer1\.xml/.test(z.parts['[Content_Types].xml']),
      bodyText: __text(doc), offText: __text(zo.parts['word/document.xml']), offHeader: !!zo.parts['word/header1.xml'],
      h1s: __count(doc, /<w:pStyle w:val="Heading1"\/>/g), html: /body line 3 of section 2/.test(html),
      a4: __count(za.parts['word/document.xml'], /<w:pgSz w:w="11906" w:h="16838"\/>/g),
      links: [/<w:hyperlink/.test(noLinks), /<w:hyperlink/.test(await t('1', {}))],
      pics: [__count(noPics, /<w:drawing>/g), __count(await t('1', {}), /<w:drawing>/g)],
      tables: __count(noTables, /<w:tbl>/g), tablesText: /Valve kit/.test(__text(noTables)),
      cols: [/<w:cols w:num="2"/.test(noCols), /<w:cols w:num="2"/.test(withCols)]
    };
  });
  h.assert.equal(r.bad.length, 0, 'well-formed parts: ' + r.bad.join(', '));
  h.assert(r.report.headers === 1 && r.report.footers === 1, 'one header and one footer: ' + JSON.stringify(r.report));
  h.assert(/Annual plan 2026/.test(r.header) && !/fldSimple/.test(r.header), 'the header part has the running title (its year is not a page number)');
  h.assert(/<w:fldSimple w:instr=" PAGE ">/.test(r.footer) && /<w:fldSimple w:instr=" NUMPAGES ">/.test(r.footer) && /Page /.test(r.footer), 'the footer has live page fields: ' + r.footer.slice(0, 600));
  h.assert(r.refs && r.ct, 'the sections point at the parts, and the parts are typed');
  h.assert(!/Annual plan/.test(r.bodyText) && !/Page \d of 3/.test(r.bodyText) && /Section 2/.test(r.bodyText), 'the running lines are out of the body');
  h.assert.equal(r.h1s, 3, 'the section titles stay headings');
  h.assert(r.html, 'mammoth reads the body');
  h.assert(/Annual plan 2026/.test(r.offText) && !r.offHeader, 'off: the lines stay in the pages');
  h.assert.equal(r.a4, 3, 'A4 paper on every page');
  h.assert(!r.links[0] && r.links[1], 'links can be turned off');
  h.assert(r.pics[0] === 0 && r.pics[1] >= 1, 'pictures can be left out: ' + r.pics);
  h.assert(r.tables === 0 && r.tablesText, 'tables off: the cells are text');
  h.assert(!r.cols[0] && r.cols[1], 'columns off: one column');
  h.assert.noErrors(page);
};

cases['Word options: exact layout frames, picture perfect pages, highlight and shading, character spacing, line breaks, hyphens, font policy and right-to-left text'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await makers(page);
  const r = await page.evaluate(async () => {
    const rep = await __fx('report.pdf');
    const ex = await LE.pdfToOffice.convert(rep, { format: 'docx', word: { layout: 'exact' } });
    const zx = await __zip(ex.bytes);
    const dx = zx.parts['word/document.xml'];
    if (!window.mammoth) await LE.lazy('../assets/vendor/mammoth.browser.min.js');
    const mm = async (b) => (await mammoth.convertToHtml({ arrayBuffer: b.buffer.slice(b.byteOffset, b.byteOffset + b.length) })).value;
    const exHtml = await mm(ex.bytes);
    const pic = async (q) => { const res = await LE.pdfToOffice.convert(rep, { format: 'docx', pages: '1-2', word: { layout: 'picture', imageQuality: q } }); const z = await __zip(res.bytes); return { z, res, media: Object.keys(z.parts).filter((n) => /^word\/media\//.test(n)) }; };
    const pb = await pic('balanced'), pm = await pic('max');
    /* highlight, shading and character spacing from a drawn PDF */
    const marked = await __mk(async (doc, F, P) => {
      const p = doc.addPage([612, 792]);
      p.drawText('Plain words before ', { x: 72, y: 700, size: 12, font: F.r });
      p.drawRectangle({ x: 70, y: 667, width: F.r.widthOfTextAtSize('Marked words', 12) + 4, height: 15, color: P.rgb(1, 1, 0) });
      p.drawText('Marked words', { x: 72, y: 670, size: 12, font: F.r });
      p.drawRectangle({ x: 70, y: 637, width: F.r.widthOfTextAtSize('Shaded words', 12) + 4, height: 15, color: P.rgb(0.8, 0.9, 1) });
      p.drawText('Shaded words', { x: 72, y: 640, size: 12, font: F.r });
      p.pushOperators(P.setCharacterSpacing(2));
      p.drawText('Spaced', { x: 72, y: 600, size: 12, font: F.r });
      p.pushOperators(P.setCharacterSpacing(0));
    });
    const hd = (await __zip((await LE.pdfToOffice.convert(marked, { format: 'docx' })).bytes)).parts['word/document.xml'];
    /* text handed in for a page (as text read from a scan is): hyphens, line breaks, font policy, right to left */
    const items = [
      { str: 'The quick team from the inter-', x0: 72, x1: 540, y: 120, size: 12, fam: 'Merriweather' },
      { str: 'national office met on Monday.', x0: 72, x1: 300, y: 134.5, size: 12, fam: 'Merriweather' },
      { str: 'A second paragraph set in a sans font.', x0: 72, x1: 330, y: 180, size: 12, fam: 'Roboto' },
      { str: 'مرحبا بالعالم من هنا', x0: 380, x1: 540, y: 240, size: 12, fam: 'Roboto' }
    ];
    const injected = async (word, extra) => {
      const res = await LE.pdfToOffice.convert(rep, Object.assign({ format: 'docx', pages: '1', itemsFor: async (pg, i) => (i === 0 ? items : null), word }, extra || {}));
      const z = await __zip(res.bytes);
      return { doc: z.parts['word/document.xml'], styles: z.parts['word/styles.xml'], report: res.report, bad: z.bad };
    };
    const office = await injected({}), keep = await injected({ fonts: 'keep', hyphens: false }), one = await injected({ fonts: 'one', oneFont: 'Georgia', lines: 'keep' }), ar = await injected({}, { lang: 'ara' });
    const fams = (x) => [...new Set((x.match(/w:ascii="([^"]+)"/g) || []).map((s) => s.slice(9, -1)))];
    return {
      bad: zx.bad.concat(pb.z.bad, pm.z.bad, office.bad, ar.bad), mode: ex.report.mode,
      frames: __count(dx, /<w:framePr /g), floatTables: __count(dx, /<w:tblpPr /g), sections: __count(dx, /<w:type w:val="nextPage"\/>/g), scanBehind: /behindDoc="1"/.test(dx),
      exHtml: /Most sites were in good order/.test(exHtml) && /Valve kit/.test(exHtml),
      pic: { mode: pb.res.report.mode, media: pb.media.length, text: __count(pb.z.parts['word/document.xml'], /<w:t[ >]/g), behind: __count(pb.z.parts['word/document.xml'], /behindDoc="1"/g),
        balanced: pb.media.reduce((s, n) => s + pb.z.parts[n], 0), max: pm.media.reduce((s, n) => s + pm.z.parts[n], 0) },
      hl: /<w:highlight w:val="yellow"\/>(<[^>]+>)*<\/w:rPr><w:t[^>]*>Marked words/.test(hd), shd: /<w:shd w:val="clear" w:color="auto" w:fill="CCE6FF"\/>(<[^>]+>)*<\/w:rPr><w:t[^>]*>Shaded words/.test(hd),
      plain: (() => { const m = /<w:rPr>((?:(?!<\/w:rPr>).)*)<\/w:rPr><w:t[^>]*>Plain words before/.exec(hd); return !!m && !/highlight|shd/.test(m[1]); })(),
      spacing: /<w:spacing w:val="40"\/>(<[^>]+>)*<\/w:rPr><w:t[^>]*>Spaced/.test(hd),
      joined: /international office/.test(__text(office.doc)), kept: /inter-/.test(__text(keep.doc)) && !/international/.test(__text(keep.doc)),
      br: /inter-<\/w:t><w:br\/>|inter-<\/w:t><\/w:r><w:r>(<w:rPr>.*?<\/w:rPr>)?<w:br\/>/.test(one.doc),
      officeFams: fams(office.doc), keepFams: fams(keep.doc), oneFams: fams(one.doc), fonts: office.report.fonts,
      bidiStyle: /<w:lang w:val="en-US" w:bidi="ar-SA"\/>/.test(ar.styles), bidiPara: /<w:bidi\/>(<[^>]+>)*<\/w:pPr>(<w:r>)?<w:r><w:rPr>.*?<w:rtl\/>/.test(ar.doc) || (/<w:bidi\/>/.test(ar.doc) && /<w:rtl\/><\/w:rPr><w:t xml:space="preserve">مرحبا/.test(ar.doc)),
      ltrNotRtl: !/<w:rtl\/><\/w:rPr><w:t xml:space="preserve">A second/.test(ar.doc)
    };
  });
  h.assert.equal(r.bad.length, 0, 'well-formed parts: ' + r.bad.join(', '));
  h.assert.equal(r.mode, 'exact');
  h.assert(r.frames >= 12, 'exact layout: paragraphs in frames on the page: ' + r.frames);
  h.assert(r.floatTables >= 2, 'tables placed on the page: ' + r.floatTables);
  h.assert(r.sections === 3 && r.scanBehind, 'a page per page, the scan behind its page');
  h.assert(r.exHtml, 'mammoth still reads the text');
  h.assert(r.pic.mode === 'picture' && r.pic.media === 2 && r.pic.text === 0 && r.pic.behind === 2, 'picture perfect: one picture per page and no text: ' + JSON.stringify(r.pic));
  h.assert(r.pic.max > r.pic.balanced, 'Maximum quality makes bigger pictures: ' + r.pic.balanced + ' / ' + r.pic.max);
  h.assert(r.hl && r.shd && r.plain, 'a yellow box is a highlight, a pale blue box shading; plain text has neither');
  h.assert(r.spacing, 'character spacing of 2 pt is 40 twentieths, and the letters are one word');
  h.assert(r.joined && r.kept, 'a word split at the line end is joined, unless asked not to');
  h.assert(r.br, 'kept line breaks are breaks');
  h.assert(r.officeFams.includes('Times New Roman') && r.officeFams.includes('Arial') && !r.officeFams.includes('Merriweather'), 'closest Office fonts: ' + r.officeFams);
  h.assert(r.keepFams.includes('Merriweather') && r.keepFams.includes('Roboto'), 'the PDF names kept: ' + r.keepFams);
  h.assert(r.oneFams.length === 1 && r.oneFams[0] === 'Georgia', 'one font: ' + r.oneFams);
  h.assert(r.fonts.some((f) => f.from === 'Merriweather' && f.to === 'Times New Roman'), 'the report lists the swapped fonts: ' + JSON.stringify(r.fonts));
  h.assert(r.bidiStyle && r.bidiPara && r.ltrNotRtl, 'Arabic: the document language, a right-to-left paragraph and run');
  h.assert.noErrors(page);
};

cases['PowerPoint options: fully editable real tables, bullets and shapes; notes; 16:9 fit and fill; picture with selectable text; a box per line; right to left'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await makers(page);
  const r = await page.evaluate(async () => {
    const rep = await __fx('report.pdf');
    const full = await LE.pdfToOffice.convert(rep, { format: 'pptx', ppt: { slides: 'full', notes: true } });
    const z = await __zip(full.bytes);
    const s1 = z.parts['ppt/slides/slide1.xml'], s2 = z.parts['ppt/slides/slide2.xml'];
    const t1 = (s1.match(/<a:t>[^<]*<\/a:t>/g) || []).map((t) => t.replace(/<[^>]+>/g, '')).join('|');
    const shapesPdf = await __mk(async (doc, F, P) => {
      const p = doc.addPage([720, 540]);
      p.drawRectangle({ x: 60, y: 300, width: 200, height: 120, color: P.rgb(0.2, 0.4, 0.8) });
      p.drawLine({ start: { x: 60, y: 260 }, end: { x: 660, y: 260 }, thickness: 2, color: P.rgb(0.8, 0, 0) });
      p.drawText('Shapes slide title', { x: 300, y: 480, size: 24, font: F.b });
    });
    const sp = await __zip((await LE.pdfToOffice.convert(shapesPdf, { format: 'pptx', ppt: { slides: 'full' } })).bytes);
    const ss = sp.parts['ppt/slides/slide1.xml'];
    const size = async (ppt) => { const res = await LE.pdfToOffice.convert(rep, { format: 'pptx', pages: '1', ppt }); const zz = await __zip(res.bytes); return { pres: zz.parts['ppt/presentation.xml'], s: zz.parts['ppt/slides/slide1.xml'], bad: zz.bad, report: res.report }; };
    const fit = await size({ slideSize: '16:9', slides: 'pictures' }), fill = await size({ slideSize: '16:9', fit: 'fill', slides: 'pictures' });
    const pt = await size({ slides: 'picture-text' }), para = await size({}), line = await size({ boxes: 'line' });
    const ar = await LE.pdfToOffice.convert(rep, { format: 'pptx', pages: '1', lang: 'ar', itemsFor: async () => [{ str: 'مرحبا بالعالم', x0: 380, x1: 540, y: 200, size: 14 }, { str: 'Latin words here', x0: 72, x1: 250, y: 260, size: 14 }] });
    const za = await __zip(ar.bytes);
    const off = (x) => { x = x.slice(x.indexOf('<p:pic>')); const m = /<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(x); return m ? m.slice(1).map((v) => +v / 12700) : null; };
    let read = null;
    try {
      if (!LE.convert) await LE.lazy('../assets/js/le-convert.js');
      const out = await LE.convert.toHTML(new File([full.bytes], 'out.pptx', { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }));
      const s = typeof out === 'string' ? out : JSON.stringify(out, (k, v) => (v instanceof Node ? v.outerHTML || v.textContent : v));
      read = { title: /Quarterly Field Report/.test(s) };
    } catch (e) { read = { error: String(e && e.message || e) }; }
    return {
      bad: z.bad.concat(sp.bad, fit.bad, fill.bad, pt.bad, za.bad), mode: full.report.mode,
      tbl: /<a:tbl>/.test(s2) && /<a:graphicFrame>|<p:graphicFrame>/.test(s2), gridSpan: /<a:tc gridSpan="2">/.test(s2), rowSpan: /rowSpan="2"/.test(s2), hMerge: /hMerge="1"/.test(s2), vMerge: /vMerge="1"/.test(s2),
      borders: /<a:lnL w="\d+"><a:solidFill>/.test(s2), shade: /<a:solidFill><a:srgbClr val="E6EBF5"\/><\/a:solidFill><\/a:tcPr>/.test(s2), cells: /Valve kit/.test(s2) && /North/.test(s2),
      noDrawing2: !/name="Page drawing"/.test(s2),
      buChar: /<a:buChar char="•"\/>/.test(s1), buNum: /<a:buAutoNum type="arabicPeriod"/.test(s1), markerGone: /\|Book the repair crews/.test('|' + t1) && !/•\s*Book/.test(t1) && !/1\.\s*Confirm/.test(t1),
      rect: /prst="rect"><a:avLst\/><\/a:prstGeom><a:solidFill><a:srgbClr val="3366CC"\/>/.test(ss), lineShape: /<p:cxnSp>.*prst="line".*<a:srgbClr val="CC0000"\/>/.test(ss), noBg: !/Page drawing/.test(ss), shapesTitle: /Shapes slide title/.test(ss),
      notes: !!z.parts['ppt/notesSlides/notesSlide1.xml'] && /Quarterly Field Report/.test(z.parts['ppt/notesSlides/notesSlide1.xml']) && !!z.parts['ppt/notesMasters/notesMaster1.xml'],
      notesLinks: /<p:notesMasterIdLst><p:notesMasterId r:id="rId\d+"\/><\/p:notesMasterIdLst>/.test(z.parts['ppt/presentation.xml']) && /notesSlide1\.xml/.test(z.parts['ppt/slides/_rels/slide1.xml.rels']) && /notesSlide\+xml/.test(z.parts['[Content_Types].xml']),
      fitSz: /<p:sldSz cx="12192000" cy="6858000"\/>/.test(fit.pres), fitPic: off(fit.s), fillPic: off(fill.s),
      pt: { pics: __count(pt.s, /<p:pic>/g), boxes: __count(pt.s, /<p:sp>/g), clear: /<a:alpha val="0"\/>/.test(pt.s), title: /Quarterly Field Report/.test(pt.s) },
      boxes: [para.report.textBoxes, line.report.textBoxes],
      rtl: /<a:pPr algn="r" rtl="1">/.test(za.parts['ppt/slides/slide1.xml']) && /lang="ar-SA"/.test(za.parts['ppt/slides/slide1.xml']), ltr: /<a:pPr algn="l">(<[^>]+>)*<a:r>.{0,400}Latin words/.test(za.parts['ppt/slides/slide1.xml']),
      read
    };
  });
  h.assert.equal(r.bad.length, 0, 'well-formed parts: ' + r.bad.join(', '));
  h.assert.equal(r.mode, 'full');
  h.assert(r.tbl && r.gridSpan && r.rowSpan && r.hMerge && r.vMerge, 'a real table with merged cells');
  h.assert(r.borders && r.shade && r.cells, 'borders, shading and cell text');
  h.assert(r.noDrawing2, 'the table rules are not also drawn as a picture');
  h.assert(r.buChar && r.buNum && r.markerGone, 'bullets and numbering are PowerPoint bullets, the markers off the text');
  h.assert(r.rect && r.lineShape && r.noBg && r.shapesTitle, 'a filled box and a rule are shapes, with no page picture');
  h.assert(r.notes && r.notesLinks, 'speaker notes with the page text');
  h.assert(r.fitSz && r.fitPic && Math.abs(r.fitPic[0] - (960 - 612 * 540 / 792) / 2) < 1 && Math.abs(r.fitPic[1]) < 1, '16:9 fit: the page in the middle: ' + r.fitPic);
  h.assert(r.fillPic && Math.abs(r.fillPic[0]) < 1 && r.fillPic[1] < -100 && Math.abs(r.fillPic[2] - 960) < 1, '16:9 fill: the page fills the width: ' + r.fillPic);
  h.assert(r.pt.pics === 1 && r.pt.boxes > 3 && r.pt.clear && r.pt.title, 'picture with selectable text: ' + JSON.stringify(r.pt));
  h.assert(r.boxes[1] > r.boxes[0], 'a box per line makes more boxes: ' + r.boxes);
  h.assert(r.rtl && r.ltr, 'right-to-left paragraphs are marked, others are not');
  h.assert(r.read && !r.read.error && r.read.title, 'the converter reads it back: ' + JSON.stringify(r.read));
  h.assert.noErrors(page);
};

cases['Excel options: fonts, alignment and borders per cell, a filter on the header, number style and date order, one sheet, text outside tables, joined pages, form fields, formatting off'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await makers(page);
  const r = await page.evaluate(async () => {
    if (!window.XLSX) await LE.lazy('../assets/vendor/xlsx.full.min.js');
    const rep = await __fx('report.pdf');
    const res = await LE.pdfToOffice.convert(rep, { format: 'xlsx' });
    const z = await __zip(res.bytes);
    const st = z.parts['xl/styles.xml'], sh1 = z.parts['xl/worksheets/sheet1.xml'];
    const wb = XLSX.read(res.bytes, { type: 'array' });
    const fontOf = (ref) => {
      const s = +((new RegExp('<c r="' + ref + '" s="(\\d+)"').exec(sh1) || [])[1]);
      const xf = (st.match(/<cellXfs[^>]*>(.*)<\/cellXfs>/)[1].match(/<xf [^>]*?(\/>|>.*?<\/xf>)/g) || [])[s] || '';
      const fid = +(/fontId="(\d+)"/.exec(xf) || [])[1];
      return { xf, font: (st.match(/<fonts[^>]*>(.*)<\/fonts>/)[1].match(/<font>.*?<\/font>/g) || [])[fid] };
    };
    const locPdf = await __mk(async (doc, F, P) => {
      const p = doc.addPage([612, 792]);
      __grid(p, F, P, [['Item', 'Amount', 'Spaced', 'Date'], ['Tea', '1.234,56', '2 345,50', '03/04/2025'], ['Milk', '12,5', '1 000,25', '11/04/2025']], 72, 700, [100, 100, 100, 100], 20);
    });
    const loc = async (excel) => XLSX.read((await LE.pdfToOffice.convert(locPdf, { format: 'xlsx', excel })).bytes, { type: 'array' }).Sheets['Page 1 table 1'];
    const de = await loc({ numberStyle: '1.234,56', dateOrder: 'mdy' }), fr = await loc({ numberStyle: '1 234,56', dateOrder: 'dmy' });
    const c = (s, a) => s[a] ? [s[a].t, s[a].v] : null;
    const usDates = await LE.pdfToOffice.convert(rep, { format: 'xlsx', excel: { dateOrder: 'mdy' } });
    const usWb = XLSX.read(usDates.bytes, { type: 'array' });
    const one = XLSX.read((await LE.pdfToOffice.convert(rep, { format: 'xlsx', excel: { sheets: 'one' } })).bytes, { type: 'array' });
    const outside = await LE.pdfToOffice.convert(rep, { format: 'xlsx', excel: { textOutside: true } });
    const ow = XLSX.read(outside.bytes, { type: 'array' });
    const otherText = ow.SheetNames.includes('Other text') ? XLSX.utils.sheet_to_csv(ow.Sheets['Other text']) : '';
    const twoPages = await __mk(async (doc, F, P) => {
      for (let i = 0; i < 2; i++) {
        const p = doc.addPage([612, 792]);
        __grid(p, F, P, [['Name', 'Score'], ['Row ' + (i * 2 + 1), String(10 + i * 2)], ['Row ' + (i * 2 + 2), String(11 + i * 2)]], 72, 700, [150, 100], 20);
      }
    });
    const joined = XLSX.read((await LE.pdfToOffice.convert(twoPages, { format: 'xlsx' })).bytes, { type: 'array' });
    const apart = XLSX.read((await LE.pdfToOffice.convert(twoPages, { format: 'xlsx', excel: { joinPages: false } })).bytes, { type: 'array' });
    const formPdf = await __mk(async (doc, F, P) => {
      const p = doc.addPage([612, 792]);
      p.drawText('Sign-up form', { x: 72, y: 720, size: 18, font: F.b });
      const form = doc.getForm();
      const tf = form.createTextField('full.name');
      tf.setText('Ada Lovelace');
      tf.addToPage(p, { x: 72, y: 640, width: 200, height: 22 });
      tf.acroField.getWidgets().forEach((w) => w.dict.set(P.PDFName.of('TU'), P.PDFString.of('Your full name')));
      const cb = form.createCheckBox('agree');
      cb.addToPage(p, { x: 72, y: 600, width: 14, height: 14 });
      cb.check();
    });
    const fres = await LE.pdfToOffice.convert(formPdf, { format: 'xlsx' });
    const fw = XLSX.read(fres.bytes, { type: 'array' });
    const plain = await __zip((await LE.pdfToOffice.convert(rep, { format: 'xlsx', excel: { formatting: false, freeze: false } })).bytes);
    return {
      bad: z.bad.concat(plain.bad),
      a1: fontOf('A1'), b1: fontOf('B1'), a3: fontOf('A3'),
      filter: (/<autoFilter ref="([^"]+)"\/>/.exec(sh1) || [])[1], sjsFilter: wb.Sheets[wb.SheetNames[0]]['!autofilter'], defName: /_xlnm\._FilterDatabase/.test(z.parts['xl/workbook.xml']),
      borders: /<(left|top) style="(thin|medium|thick)"><color rgb="FF(?!BFBFBF)[0-9A-F]{6}"\/>/.test(st),
      de: [c(de, 'B2'), c(de, 'C2'), c(de, 'D2'), c(de, 'B3')], fr: [c(fr, 'C2'), c(fr, 'C3'), c(fr, 'B2'), c(fr, 'D2')],
      usDate: c(usWb.Sheets[usWb.SheetNames[0]], 'E3'),
      one: one.SheetNames, oneRows: XLSX.utils.sheet_to_json(one.Sheets[one.SheetNames[0]], { header: 1, blankrows: true }).length,
      outside: ow.SheetNames, otherText: /Quarterly Field Report/.test(otherText) && /Page 1/.test(otherText) && !/Valve kit/.test(otherText),
      joined: joined.SheetNames, joinedRows: XLSX.utils.sheet_to_json(joined.Sheets[joined.SheetNames[0]], { header: 1 }).map((x) => x.join('|')), apart: apart.SheetNames,
      form: fw.SheetNames, fields: fres.report.fields, formRows: fw.Sheets['Form fields'] ? XLSX.utils.sheet_to_json(fw.Sheets['Form fields'], { header: 1 }) : null,
      plainFonts: (/<fonts count="(\d+)"/.exec(plain.parts['xl/styles.xml']) || [])[1], plainFill: /applyFill/.test(plain.parts['xl/styles.xml']), plainFrozen: /state="frozen"/.test(plain.parts['xl/worksheets/sheet1.xml']), plainFilter: /<autoFilter/.test(plain.parts['xl/worksheets/sheet1.xml'])
    };
  });
  h.assert.equal(r.bad.length, 0, 'well-formed parts: ' + r.bad.join(', '));
  h.assert(/<b\/>/.test(r.a1.font) && /<name val="Arial"\/>/.test(r.a1.font) && /<sz val="\d+(\.5)?"\/>/.test(r.a1.font), 'the header cell keeps its bold font and size: ' + r.a1.font);
  h.assert(/horizontal="center"/.test(r.b1.xf), 'the merged "2025" heading is centred: ' + r.b1.xf);
  h.assert(/<name val="Arial"\/>/.test(r.a3.font) && !/<b\/>/.test(r.a3.font), 'body cells: their own font, not bold');
  h.assert(r.filter && /^A2:E\d+$/.test(r.filter) && r.sjsFilter && r.defName, 'a filter on the last header row: ' + r.filter);
  h.assert(r.borders, 'borders from the PDF rules');
  h.assert.equal(JSON.stringify(r.de), JSON.stringify([['n', 1234.56], ['s', '2 345,50'], ['n', 45720], ['n', 12.5]]), '1.234,56 and month-first dates: ' + JSON.stringify(r.de));
  h.assert.equal(JSON.stringify(r.fr), JSON.stringify([['n', 2345.5], ['n', 1000.25], ['s', '1.234,56'], ['n', 45750]]), '1 234,56 and day-first dates: ' + JSON.stringify(r.fr));
  h.assert(r.usDate && r.usDate[0] === 's' && r.usDate[1] === '15/03/2025', 'a date that cannot be month-first stays text when month-first is chosen: ' + JSON.stringify(r.usDate));
  h.assert(r.one.length === 1 && r.one[0] === 'Tables' && r.oneRows >= 8, 'all tables on one sheet: ' + r.one + ' ' + r.oneRows);
  h.assert(r.outside.includes('Other text') && r.otherText, 'text outside the tables on its own sheet: ' + r.outside);
  h.assert(r.joined.length === 1 && r.joined[0] === 'Pages 1-2 table 1' && r.joinedRows.join() === 'Name|Score,Row 1|10,Row 2|11,Row 3|12,Row 4|13', 'a table over two pages is one, its header once: ' + JSON.stringify(r.joinedRows));
  h.assert.equal(r.apart.length, 2, 'not joined when asked');
  h.assert(r.form.includes('Form fields') && r.fields === 2, 'a form fields sheet: ' + r.form);
  h.assert.equal(JSON.stringify(r.formRows && r.formRows[0]), JSON.stringify(['Page', 'Field', 'Type', 'Value', 'Label']));
  h.assert(r.formRows.some((x) => x[1] === 'full.name' && x[2] === 'Text' && x[3] === 'Ada Lovelace' && x[4] === 'Your full name') && r.formRows.some((x) => x[1] === 'agree' && x[2] === 'Checkbox' && x[3] === 'Yes'), 'the fields, their values and labels: ' + JSON.stringify(r.formRows));
  h.assert(r.plainFonts === '2' && !r.plainFill && !r.plainFrozen && !r.plainFilter, 'formatting and freeze off: plain cells');
  h.assert.noErrors(page);
};

cases['CSV: UTF-8 with a byte order mark, RFC 4180 quoting, comma, semicolon or tab, a file per table in a ZIP or all in one'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const rep = await __fx('report.pdf');
    const per = await LE.pdfToOffice.convert(rep, { format: 'csv' });
    if (!window.JSZip) await LE.lazy('../assets/vendor/jszip.min.js');
    const zz = await JSZip.loadAsync(per.bytes);
    const names = Object.keys(zz.files).sort();
    const raw = await zz.file(names[0]).async('uint8array');
    const dec = (u) => new TextDecoder('utf-8', { ignoreBOM: true }).decode(u);
    const first = dec(raw), second = dec(await zz.file(names[1]).async('uint8array'));
    const semi = await LE.pdfToOffice.convert(rep, { format: 'xlsx', excel: { format: 'csv', csvSep: ';' } });
    const sz = await JSZip.loadAsync(semi.bytes);
    const semiText = dec(await sz.file(Object.keys(sz.files).sort()[0]).async('uint8array'));
    const one = await LE.pdfToOffice.convert(rep, { format: 'csv', excel: { csvFiles: 'one', csvSep: '\t' } });
    const oneText = dec(one.bytes);
    const I = LE.pdfToOffice._internals;
    return {
      per: { ext: per.ext, mime: per.mime, names, files: per.report.files }, bom: [raw[0], raw[1], raw[2]], first: first.slice(0, 400), second: second.slice(0, 300), crlf: /\r\n/.test(first) && !/[^\r]\n/.test(first),
      quoted: /"1,250\.50"/.test(first), semi: semiText.slice(1, 200), semiQuoted: /;1,250\.50;/.test(semiText) || /;1,250\.50\r?$/m.test(semiText),
      one: { ext: one.ext, mime: one.mime, bom: one.bytes[0] === 0xEF && one.bytes[1] === 0xBB && one.bytes[2] === 0xBF, both: /Region\t/.test(oneText) && /Part\t/.test(oneText), blank: /\r\n\t*\r\n/.test(oneText) },
      cells: [I.csvCell('=1+1', ','), I.csvCell('-12.5', ','), I.csvCell('say "hi"', ','), I.csvCell('a;b', ';'), I.csvCell('plain', ',')]
    };
  });
  h.assert(r.per.ext === 'zip' && r.per.mime === 'application/zip' && r.per.names.length === 2 && r.per.names.every((n) => /\.csv$/.test(n)), 'a CSV per table in a ZIP: ' + JSON.stringify(r.per));
  h.assert.equal(r.bom.join(), '239,187,191', 'UTF-8 byte order mark');
  h.assert(r.crlf, 'CRLF line ends');
  h.assert(/^﻿Region,2025,/.test(r.first) || /^.Region,2025,/.test(r.first), 'the header row: ' + r.first.slice(0, 80));
  h.assert(r.quoted, 'a value with the separator in it is quoted');
  h.assert(/Part,/.test(r.second), 'the second table: ' + r.second.slice(0, 80));
  h.assert(/^Region;2025;/.test(r.semi) && r.semiQuoted, 'semicolons, and commas need no quotes then: ' + r.semi.slice(0, 120));
  h.assert(r.one.ext === 'csv' && r.one.mime === 'text/csv' && r.one.bom && r.one.both && r.one.blank, 'all tables in one tab-separated file: ' + JSON.stringify(r.one));
  h.assert.equal(JSON.stringify(r.cells), JSON.stringify(["'=1+1", '-12.5', '"say ""hi"""', '"a;b"', 'plain']), 'formula guard and RFC 4180 quoting');
  h.assert.noErrors(page);
};

cases['detect() lists the tables for the preview; the export uses the chosen tables, header row and edited cells; convertMany makes one ZIP'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const rep = await __fx('report.pdf');
    const det = await LE.pdfToOffice.detect(rep);
    const t2 = det.pages[1].tables[1];
    const cells = t2.preview.map((row) => row.slice());
    cells[1][0] = 'Edited part';
    if (!window.XLSX) await LE.lazy('../assets/vendor/xlsx.full.min.js');
    const res = await LE.pdfToOffice.convert(rep, { format: 'xlsx', excel: { tables: [{ id: 'p2t1', include: false }, { id: t2.id, include: true, header: 0, cells }] } });
    const wb = XLSX.read(res.bytes, { type: 'array' });
    const s = wb.Sheets[wb.SheetNames[0]];
    const noHead = await LE.pdfToOffice.convert(rep, { format: 'xlsx', excel: { tables: [{ id: 'p2t1', include: false }, { id: t2.id, header: -1 }] } });
    const nz = await __zip(noHead.bytes);
    let none = null;
    try { await LE.pdfToOffice.convert(rep, { format: 'xlsx', excel: { tables: [{ id: 'p2t1', include: false }, { id: 'p2t2', include: false }] } }); } catch (e) { none = e.code; }
    const many = await LE.pdfToOffice.convertMany([{ name: 'report.pdf', bytes: rep }, { name: 'printed.pdf', bytes: await __fx('printed.pdf') }, { name: 'report.pdf', bytes: rep }, { name: 'locked.pdf', bytes: await __fx('locked.pdf') }], { format: 'docx', pages: '1' });
    if (!window.JSZip) await LE.lazy('../assets/vendor/jszip.min.js');
    const mz = await JSZip.loadAsync(many.bytes);
    const docx = await JSZip.loadAsync(await mz.file('printed.docx').async('uint8array'));
    const csvMany = await LE.pdfToOffice.convertMany([{ name: 'report.pdf', bytes: rep }], { format: 'csv' });
    const cz = await JSZip.loadAsync(csvMany.bytes);
    return {
      pages: det.pages.length, ids: det.pages[1].tables.map((t) => t.id), shape: det.pages[1].tables.map((t) => [t.rows, t.cols, t.header, t.ruled]), scan: det.pages[3].scan, firstRow: det.pages[1].tables[0].preview[0],
      p1: det.pages[0].tables.length, names: wb.SheetNames, a2: s.A2 && s.A2.v, a1: s.A1 && s.A1.v, frozen: !!s['!autofilter'],
      noHead: /state="frozen"/.test(nz.parts['xl/worksheets/sheet1.xml']), none,
      many: { mime: many.mime, ext: many.ext, files: Object.keys(mz.files).sort(), reports: many.reports.map((x) => [x.name, x.ok, x.file || x.code]) }, inner: !!docx.file('word/document.xml'),
      csvMany: Object.keys(cz.files).filter((n) => !cz.files[n].dir).sort()
    };
  });
  h.assert.equal(r.pages, 4);
  h.assert.equal(JSON.stringify(r.ids), JSON.stringify(['p2t1', 'p2t2']), 'table ids: ' + r.ids);
  h.assert(r.shape[0][1] === 5 && r.shape[0][2] === 1 && r.shape[0][3] === true && r.shape[1][2] === 0 && r.shape[1][3] === false, 'sizes, header rows and kinds: ' + JSON.stringify(r.shape));
  h.assert(r.scan && r.p1 === 0, 'page 4 is a scan, page 1 has no table');
  h.assert.equal(r.firstRow[0], 'Region');
  h.assert.equal(JSON.stringify(r.names), JSON.stringify(['Page 2 table 1']), 'only the chosen table: ' + r.names);
  h.assert(r.a1 === 'Part' && r.a2 === 'Edited part' && r.frozen, 'the edited cell is used, with its header row');
  h.assert(!r.noHead, 'no header row: nothing frozen');
  h.assert.equal(r.none, 'none-chosen', 'nothing chosen is an error the panel can show');
  h.assert(r.many.mime === 'application/zip' && r.many.ext === 'zip', 'one ZIP');
  h.assert.equal(JSON.stringify(r.many.files), JSON.stringify(['printed.docx', 'report (2).docx', 'report.docx']), 'a file for each PDF, names kept apart: ' + r.many.files);
  h.assert(r.many.reports.length === 4 && r.many.reports[3][1] === false && r.many.reports[3][2] === 'password' && r.inner, 'a locked PDF is reported, the others converted: ' + JSON.stringify(r.many.reports));
  h.assert(r.csvMany.length === 2 && r.csvMany.every((n) => /^report\/.+\.csv$/.test(n)), 'CSV files of a PDF go in its folder: ' + r.csvMany);
  h.assert.equal(page.foreign.length, 0, 'nothing leaves the device');
  h.assert.noErrors(page);
};

/* ---------- the panel (Part 2): options, pages, scans, preview, tables, several files ---------- */

/* the studio with report.pdf open and the panel at a format */
async function panel(h, browser, base, vp, job) {
  const page = await h.open(browser, base, '/pdf-studio/', vp || 'desktop');
  page.setDefaultTimeout(60000);
  page.foreign = [];
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(base) && !/^(data|blob):/.test(u)) page.foreign.push(u); });
  await page.waitForFunction(() => window.PS && document.body.classList.contains('ps-ready'));
  await page.evaluate(async () => {
    const b = new Uint8Array(await (await fetch('/tests/fixtures/pdf-to-office/report.pdf')).arrayBuffer());
    await PS.addFiles([new File([b], 'report.pdf', { type: 'application/pdf' })]);
  });
  await page.waitForFunction(() => PS.S.pages.length === 4);
  await page.evaluate((j) => { PS.toOfficeJob = j; PS.openPanel('export-office'); }, job || 'word');
  await page.waitForSelector('.ps-pane[data-pane="export-office"] .pto-work[data-job="' + (job || 'word') + '"]', { timeout: 30000 });
  return page;
}
const W = '.ps-pane[data-pane="export-office"] .pto-work';

cases['Panel: each format shows its own options with a one-line reason and Recommended defaults; choices persist across a reload and reach the file'] = async ({ browser, base, h }) => {
  const page = await panel(h, browser, base);
  await page.waitForFunction((W) => /Found 1 scanned page/.test(document.querySelector(W).textContent), W);
  h.assert(await page.isChecked(W + ' [data-opt="ocr"] input'), 'reading the scans is on by itself when scans are found');
  const word = await page.evaluate((W) => {
    const w = document.querySelector(W);
    return {
      cards: [...w.querySelectorAll('[data-opt="layout"] .pto-card')].map((c) => [c.getAttribute('data-v'), c.getAttribute('aria-checked'), !!c.querySelector('svg'), !!c.querySelector('.pto-rec')]),
      opts: [...w.querySelectorAll('[data-opt]')].map((n) => n.getAttribute('data-opt')),
      why: [...w.querySelectorAll('.pto-why')].every((p) => p.textContent.trim().length > 10),
      text: w.textContent
    };
  }, W);
  h.assert.equal(JSON.stringify(word.cards), JSON.stringify([['editable', 'true', true, true], ['exact', 'false', true, false], ['picture', 'false', true, false]]), 'three layout cards with pictures, Editable recommended: ' + JSON.stringify(word.cards));
  ['fonts', 'lines', 'hyphens', 'links', 'pictures', 'tables', 'headersFooters', 'columns', 'drawings', 'pageSize', 'ocr', 'insidePictures'].forEach((k) => h.assert(word.opts.includes(k), 'Word option ' + k + ': ' + word.opts));
  h.assert(word.why, 'each choice says why');
  h.assert(/Found 1 scanned page \(page 4\)/.test(word.text), 'the scans are counted: ' + word.text.slice(0, 80));
  h.assert(!/\b(OCR|WASM|Tesseract|Paddle|ONNX)\b/.test(word.text) && !/—/.test(word.text), 'plain words, no em dashes');
  /* picture perfect: the quality choice, no text options */
  await page.click(W + ' [data-opt="layout"] [data-v="picture"]');
  h.assert(await page.isVisible(W + ' [data-opt="imageQuality"]'), 'image quality for picture perfect');
  h.assert.equal(await page.locator(W + ' [data-opt="fonts"]').count(), 0, 'no font options for pictures');
  await page.click(W + ' [data-opt="layout"] [data-v="exact"]');
  h.assert(/Behind text/.test(await page.textContent(W + ' [data-opt="scanPicture"] [aria-pressed="true"]')), 'exact layout puts the scan behind its text by default');
  const openFolds = () => page.evaluate((W) => document.querySelectorAll(W + ' details.le-fold').forEach((f) => { f.open = true; }), W);
  await openFolds();
  await page.click(W + ' [data-opt="fonts"] [data-v="keep"]');
  /* PowerPoint and Excel */
  await page.click('.pto-tabs [data-v="ppt"]');
  await page.waitForSelector(W + '[data-job="ppt"]');
  const ppt = await page.evaluate((W) => ({ cards: [...document.querySelectorAll(W + ' [data-opt="slides"] .pto-card')].map((c) => c.getAttribute('data-v')), opts: [...document.querySelectorAll(W + ' [data-opt]')].map((n) => n.getAttribute('data-opt')) }), W);
  h.assert.equal(ppt.cards.join(), 'editable,full,picture-text,pictures', 'four slide modes');
  ['slideSize', 'boxes', 'notes', 'bgQuality', 'scan'].forEach((k) => h.assert(ppt.opts.includes(k), 'PowerPoint option ' + k));
  h.assert(!ppt.opts.includes('fit'), 'Fit and Fill only for another slide shape');
  await openFolds();
  await page.click(W + ' [data-opt="slideSize"] [data-v="16:9"]');
  h.assert(await page.locator(W + ' [data-opt="fit"]').count() === 1, 'Fit and Fill for 16:9');
  await page.click('.pto-tabs [data-v="excel"]');
  await page.waitForSelector(W + '[data-job="excel"]');
  const ex = await page.evaluate((W) => [...document.querySelectorAll(W + ' [data-opt]')].map((n) => n.getAttribute('data-opt')), W);
  ['format', 'sheets', 'typed', 'numberStyle', 'dateOrder', 'textOutside', 'formatting', 'freeze', 'joinPages', 'formFields'].forEach((k) => h.assert(ex.includes(k), 'Excel option ' + k));
  h.assert(await page.evaluate((W) => document.querySelector(W + ' [data-opt="textOutside"] input').checked, W), 'text outside tables is on for xlsx');
  await page.click(W + ' [data-opt="format"] [data-v="csv"]');
  const csv = await page.evaluate((W) => [...document.querySelectorAll(W + ' [data-opt]')].map((n) => n.getAttribute('data-opt')), W);
  h.assert(csv.includes('csvSep') && csv.includes('csvFiles') && !csv.includes('textOutside') && !csv.includes('sheets'), 'CSV: separator and files: ' + csv);
  h.assert(/Convert to CSV/.test(await page.textContent(W + ' [data-act="pto-go"]')), 'the button says CSV');
  /* a reload keeps every choice */
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.PS && document.body.classList.contains('ps-ready'));
  const kept = await page.evaluate(() => ({ word: JSON.parse(localStorage.getItem('le-pto-word')), ppt: JSON.parse(localStorage.getItem('le-pto-ppt')), excel: JSON.parse(localStorage.getItem('le-pto-excel')) }));
  h.assert(kept.word.layout === 'exact' && kept.word.fonts === 'keep' && kept.ppt.slideSize === '16:9' && kept.excel.format === 'csv', 'stored per format: ' + JSON.stringify(kept));
  await page.evaluate(async () => {
    const b = new Uint8Array(await (await fetch('/tests/fixtures/pdf-to-office/report.pdf')).arrayBuffer());
    await PS.addFiles([new File([b], 'report.pdf', { type: 'application/pdf' })]);
  });
  await page.waitForFunction(() => PS.S.pages.length === 4);
  await page.evaluate(() => { PS.toOfficeJob = 'word'; PS.openPanel('export-office'); });
  await page.waitForSelector(W + '[data-job="word"]', { timeout: 30000 });
  h.assert.equal(await page.getAttribute(W + ' [data-opt="layout"] [data-v="exact"]', 'aria-checked'), 'true', 'Exact layout still chosen after a reload');
  const r = await page.evaluate(async () => { PS.toOffice.state.ocr = false; const L = await PS.toOffice.run('word', { noDownload: true }); return L && { mode: L.report.mode, per: L.report.perPage.length }; });
  h.assert(r && r.mode === 'exact' && r.per === 4, 'the file is made in the chosen layout: ' + JSON.stringify(r));
  /* the page-by-page report: every page, the scan marked to check, a way to each page */
  const rep = await page.evaluate(() => ({ rows: [...document.querySelectorAll('.pto-report .pto-pages li')].map((li) => li.textContent), check: document.querySelectorAll('.pto-report li.is-check').length }));
  h.assert(rep.rows.length === 4 && /Exact layout/.test(rep.rows[0]) && /table/.test(rep.rows[1]) && /Scan/.test(rep.rows[3]) && rep.check === 1, 'page by page: ' + JSON.stringify(rep));
  await page.click('.pto-report > summary').catch(() => {});
  await page.evaluate(() => { const d = document.querySelector('.pto-report'); d.open = true; });
  await page.click('.pto-report [data-act="pto-goto"][data-page="2"]');
  await page.waitForFunction(() => PS.S.current === 2);
  h.assert.noErrors(page, [/Warning|Indexing/i]);
};

cases['Panel: the page picker chooses pages by click, Shift-click and keys, kept in step with the range field'] = async ({ browser, base, h }) => {
  const page = await panel(h, browser, base, 'desktop', 'ppt');
  await page.click(W + ' .pto-pages-seg [data-v="some"]');
  await page.waitForSelector(W + ' .pto-thumb canvas');
  h.assert.equal(await page.locator(W + ' .pto-thumb').count(), 4, 'a thumbnail per page');
  await page.click(W + ' .pto-thumb[data-i="0"]');
  h.assert.equal(await page.inputValue(W + ' .pto-range'), '', 'the current page was chosen first; clicking it drops it');
  await page.click(W + ' .pto-thumb[data-i="1"]');
  await page.click(W + ' .pto-thumb[data-i="3"]', { modifiers: ['Shift'] });
  h.assert.equal(await page.inputValue(W + ' .pto-range'), '2-4', 'Shift-click picks the pages between');
  /* keys: Left moves, Space drops page 3 */
  await page.focus(W + ' .pto-thumb[data-i="3"]');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Space');
  h.assert.equal(await page.inputValue(W + ' .pto-range'), '2, 4', 'arrow keys and Space');
  h.assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-i')), '2', 'focus moved with the arrow');
  /* typing a range ticks the thumbnails */
  await page.fill(W + ' .pto-range', '1, 3');
  const ticks = await page.evaluate((W) => [...document.querySelectorAll(W + ' .pto-thumb')].map((b) => b.getAttribute('aria-checked')), W);
  h.assert.equal(ticks.join(), 'true,false,true,false', 'the field drives the thumbnails');
  h.assert(/2 of 4 pages chosen/.test(await page.textContent(W + ' .pto-picked')), 'the count');
  const r = await page.evaluate(() => { PS.toOffice.state.ocr = false; return PS.toOffice.run('ppt', { noDownload: true }).then((x) => x && x.report.slides); });
  h.assert.equal(r, 2, 'only the chosen pages are converted');
  await page.click(W + ' [data-act="pto-pages-none"]');
  h.assert(await page.isDisabled(W + ' [data-act="pto-go"]'), 'no pages: nothing to convert');
  h.assert.noErrors(page, [/Warning|Indexing/i]);
};

cases['Panel: a PDF over 150 pages warns while all pages are chosen'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'desktop');
  page.setDefaultTimeout(60000);
  await page.waitForFunction(() => window.PS && document.body.classList.contains('ps-ready'));
  await page.evaluate(async () => {
    await LE.pdf.ready();
    const doc = await PDFLib.PDFDocument.create();
    for (let i = 0; i < 160; i++) doc.addPage([300, 400]);
    await PS.addFiles([new File([await doc.save()], 'long.pdf', { type: 'application/pdf' })]);
  });
  await page.waitForFunction(() => PS.S.pages.length === 160);
  await page.evaluate(() => PS.openPanel('export-office'));
  await page.waitForSelector(W, { timeout: 30000 });
  h.assert(/160 pages/.test(await page.textContent(W + ' .pto-big')) && await page.isVisible(W + ' .pto-big'), 'the warning shows');
  await page.click(W + ' .pto-pages-seg [data-v="some"]');
  h.assert(!(await page.isVisible(W + ' .pto-big')), 'and goes when pages are chosen');
  h.assert.noErrors(page, [/Warning|Indexing/i]);
};

cases['Panel: Excel tables preview: choose tables, edit a cell, pick the header row; the export uses them; none chosen says so'] = async ({ browser, base, h }) => {
  const page = await panel(h, browser, base, 'desktop', 'excel');
  await page.evaluate(() => { PS.toOffice.state.ocr = false; });
  await page.click(W + ' [data-act="pto-detect"]');
  await page.waitForSelector(W + ' .pto-tbl');
  h.assert.equal(await page.locator(W + ' .pto-tbl').count(), 2, 'two tables found');
  h.assert(/Page 2/.test(await page.textContent(W + ' .pto-tbl >> nth=0')), 'with their page');
  h.assert(/Export 2 tables to Excel/.test(await page.textContent(W + ' [data-act="pto-go"]')), 'the button counts them');
  await page.click(W + ' [data-act="pto-tables-none"]');
  h.assert(/Choose a table to export/.test(await page.textContent(W + ' [data-act="pto-go"]')) && await page.isDisabled(W + ' [data-act="pto-go"]'), 'nothing chosen: the button says so');
  await page.click(W + ' [data-act="pto-tables-all"]');
  await page.uncheck(W + ' .pto-tbl >> nth=0 >> input[type="checkbox"]');
  /* edit the first body cell of the second table */
  const cell = page.locator(W + ' .pto-tbl >> nth=1 >> td[data-r="1"][data-c="0"]');
  await cell.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Edited part');
  await page.keyboard.press('Enter');
  await page.selectOption(W + ' .pto-tbl >> nth=1 >> .pto-tbl-header', '0');
  h.assert(/Export 1 table to Excel/.test(await page.textContent(W + ' [data-act="pto-go"]')), 'one table chosen');
  const dl = await h.capture(page, () => page.click(W + ' [data-act="pto-go"]'), 60000);
  const r = await page.evaluate(async (b64) => {
    if (!window.XLSX) await LE.lazy('../assets/vendor/xlsx.full.min.js');
    const wb = XLSX.read(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), { type: 'array' });
    const s = wb.Sheets[wb.SheetNames[0]];
    return { names: wb.SheetNames, a1: s.A1 && s.A1.v, a2: s.A2 && s.A2.v, filter: !!s['!autofilter'] };
  }, dl.buf.toString('base64'));
  h.assert(/\.xlsx$/.test(dl.name), 'an xlsx: ' + dl.name);
  h.assert.equal(r.names.filter((n) => /table/.test(n)).length, 1, 'only the chosen table: ' + r.names);
  h.assert(r.a1 === 'Part' && r.a2 === 'Edited part' && r.filter, 'the edited cell and its header row reach the file: ' + JSON.stringify(r));
  h.assert(/1 table in 1 sheet/.test(await page.textContent('.pto-result')), 'the result');
  h.assert.noErrors(page, [/Warning|Indexing/i]);
};

cases['Panel: preview renders the Word file page by page against the PDF page, with a before and after slider, and downloads from there'] = async ({ browser, base, h }) => {
  const page = await panel(h, browser, base);
  await page.evaluate(() => { PS.toOffice.state.ocr = false; });
  await page.click(W + ' [data-act="pto-preview"]');
  await page.waitForSelector('.pto-pv .pto-cmp-before canvas', { timeout: 60000 });
  await page.waitForFunction(() => { const f = document.querySelector('.pto-pv .pto-cmp-frame'); return f && /Quarterly Field Report/.test(f.srcdoc); });
  h.assert.equal(await page.textContent('.pto-pv-where'), 'Page 1 of 4', 'page by page');
  await page.fill('.pto-pv .pto-cmp-range', '20');
  h.assert(/inset\(0(px)? 0(px)? 0(px)? 20%\)/.test(await page.evaluate(() => document.querySelector('.pto-cmp-after').style.clipPath)), 'the slider moves the line between before and after');
  await page.click('.pto-pv [data-act="pto-pv-next"]');
  await page.waitForFunction(() => /Valve kit/.test(document.querySelector('.pto-pv .pto-cmp-frame').srcdoc) && !/Quarterly Field Report/.test(document.querySelector('.pto-pv .pto-cmp-frame').srcdoc));
  h.assert.equal(await page.textContent('.pto-pv-where'), 'Page 2 of 4');
  h.assert.equal(await page.getAttribute('.pto-pv .pto-cmp-frame', 'sandbox'), 'allow-same-origin', 'no scripts in the preview');
  const dl = await h.capture(page, () => page.click('.pto-pv [data-act="pto-pv-download"]'));
  h.assert(/\.docx$/.test(dl.name), 'downloads from the preview: ' + dl.name);
  await page.keyboard.press('Escape');
  h.assert.equal(await page.locator('.pto-pv').count(), 0, 'Escape closes');
  /* PowerPoint: a slide per page */
  await page.click('.pto-tabs [data-v="ppt"]');
  /* reading stays on here: the preview never fetches the text reader, so the scanned slide is its picture */
  await page.click(W + ' [data-act="pto-preview"]');
  await page.waitForFunction(() => { const f = document.querySelector('.pto-pv .pto-cmp-frame'); return f && /Quarterly Field Report/.test(f.srcdoc); }, null, { timeout: 60000 });
  h.assert.equal(await page.textContent('.pto-pv-where'), 'Page 1 of 4', 'four slides');
  h.assert.equal(page.foreign.length, 0, 'nothing leaves the device');
  h.assert.noErrors(page, [/Warning|Indexing/i]);
};

cases['Panel: several PDFs at once become one ZIP, a locked one is listed as left out'] = async ({ browser, base, h }) => {
  const page = await panel(h, browser, base);
  await page.evaluate(async () => {
    const f = async (n) => new File([new Uint8Array(await (await fetch('/tests/fixtures/pdf-to-office/' + n)).arrayBuffer())], n, { type: 'application/pdf' });
    PS.toOffice.addFiles([await f('printed.pdf'), await f('locked.pdf'), new File(['x'], 'notes.txt', { type: 'text/plain' })]);
    PS.toOffice.state.ocr = false;
  });
  await page.waitForSelector(W + ' .pto-file-list');
  h.assert.equal(await page.locator(W + ' .pto-file:not(.is-open)').count(), 2, 'two PDFs added, the text file left out');
  h.assert(/Convert 3 PDFs to Word/.test(await page.textContent(W + ' [data-act="pto-go"]')), 'the button counts the files');
  const dl = await h.capture(page, () => page.click(W + ' [data-act="pto-go"]'), 90000);
  const r = await page.evaluate(async (b64) => {
    if (!window.JSZip) await LE.lazy('../assets/vendor/jszip.min.js');
    const z = await JSZip.loadAsync(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
    return Object.keys(z.files).sort();
  }, dl.buf.toString('base64'));
  h.assert.equal(dl.name, 'report-word.zip', 'one ZIP named for the open PDF');
  h.assert.equal(r.join(), 'printed.docx,report.docx', 'a Word file for each PDF that opened: ' + r);
  h.assert(/locked\.pdf: locked with a password/.test(await page.textContent('.pto-result')), 'the locked one is listed');
  await page.click(W + ' [data-act="pto-remove-all"]');
  h.assert(/^Convert to Word$/.test((await page.textContent(W + ' [data-act="pto-go"]')).trim()), 'back to one PDF');
  h.assert.noErrors(page, [/Warning|Indexing/i]);
};

cases['Panel at phone size: options, page picker and tables fit without sideways scroll, controls are 44px, both themes'] = async ({ browser, base, h }) => {
  for (const scheme of ['light', 'dark']) {
    const page = await panel(h, browser, base, 'small', 'excel');
    await page.emulateMedia({ colorScheme: scheme });
    await page.evaluate(() => { PS.toOffice.state.ocr = false; });
    await page.click(W + ' .pto-pages-seg [data-v="some"]');
    await page.click(W + ' [data-act="pto-pages-all"]');
    await page.click(W + ' [data-act="pto-detect"]');
    await page.waitForSelector(W + ' .pto-tbl');
    h.assert(await h.noOverflow(page), 'no sideways scroll at 360px (' + scheme + ')');
    const small = await page.evaluate((W) => [...document.querySelectorAll(W + ' button, ' + W + ' select, ' + W + ' input.pto-range, ' + W + ' label.ps-toggle')]
      .filter((n) => n.offsetParent && !n.closest('summary') && !n.classList.contains('le-help-i') && !n.closest('.le-fold:not([open])'))
      .map((n) => [n.className || n.tagName, Math.round(n.getBoundingClientRect().height)]).filter((x) => x[1] < 44), W);
    h.assert.equal(small.length, 0, 'targets of 44px: ' + JSON.stringify(small.slice(0, 6)));
    for (const job of ['word', 'ppt']) {
      await page.click('.pto-tabs [data-v="' + job + '"]');
      await page.waitForSelector(W + '[data-job="' + job + '"]');
      h.assert(await h.noOverflow(page), job + ' fits at 360px (' + scheme + ')');
    }
    h.assert.noErrors(page, [/Warning|Indexing/i]);
    await page.context().close();
  }
};

/* ---------- reading scans straight into the layout (spec 5.1, unit U6) ---------- */

const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const havePaddle = () => ['ppocr6-small-det', 'ppocr6-small-rec'].every((id) => fs.existsSync(path.join(ROOT, 'assets/models/ocr/paddle', id + '.onnx')));
const MODEL_REQ = /\/models\/ocr\/|huggingface\.co|agents\.(?:justedit\.io|justedit\.io)|\/vendor\/ort|ort-wasm|tesseract-core|le-ocr-paddle-worker/;

/* scans built in the page: a canvas drawn by `draw`, put into a PDF as one full-page JPEG (no text layer). */
async function scanMakers(page) {
  await makers(page);
  await page.evaluate(() => {
    window.__scanPdf = async (draws, extra) => {
      await LE.pdf.ready();
      const P = window.PDFLib;
      const doc = await P.PDFDocument.create();
      for (const draw of draws) {
        const c = document.createElement('canvas');
        c.width = 1275; c.height = 1650;          /* Letter at 150 dpi */
        const x = c.getContext('2d');
        x.fillStyle = '#fbfaf6'; x.fillRect(0, 0, c.width, c.height);
        draw(x, c);
        const jpg = await (await fetch(c.toDataURL('image/jpeg', 0.92))).arrayBuffer();
        const p = doc.addPage([612, 792]);
        p.drawImage(await doc.embedJpg(jpg), { x: 0, y: 0, width: 612, height: 792 });
        if (extra) await extra(doc, p, P);
      }
      return doc.save();
    };
    /* a letter with a heading, a paragraph, a bulleted list, a bold line and a red word, in 150 dpi pixels */
    window.__letter = (x) => {
      x.fillStyle = '#111';
      x.font = 'bold 54px Arial'; x.fillText('Garden Club Report', 150, 210);
      x.font = '28px Arial';
      ['The club met on Saturday to plan the spring work.', 'Everyone agreed on the jobs below and the dates for them.'].forEach((t, i) => x.fillText(t, 150, 330 + i * 46));
      ['Plant the tomatoes in the long bed', 'Water the beans every morning', 'Mend the gate by the shed'].forEach((t, i) => {
        x.beginPath(); x.arc(172, 482 + i * 52, 7, 0, 7); x.fill();
        x.fillText(t, 200, 492 + i * 52);
      });
      x.font = 'bold 28px Arial'; x.fillText('Next meeting in two weeks.', 150, 700);
      x.font = '28px Arial'; x.fillText('Bring your', 150, 760);
      x.fillStyle = '#c00000'; x.fillText('gloves', 150 + x.measureText('Bring your ').width, 760);
    };
  });
}

/* a PageModel (contract C1) as LE.ocr.pageModel gives it, for the letter above in PDF points; styles as LE.ocrStyle gives them */
function fakeModel() {
  const L = [];
  const line = (text, x, y, size, style, words) => {
    const ws = []; let wx = x;
    (words || text.split(' ').map((t) => ({ text: t }))).forEach((w) => {
      const wdt = w.text.length * size * 0.5;
      ws.push(Object.assign({ text: w.text, confidence: w.conf == null ? 95 : w.conf, bbox: { x: wx, y: y - size * 0.75, w: wdt, h: size * 0.95 } }, w.style ? { style: w.style } : {}));
      wx += wdt + size * 0.28;
    });
    L.push({ text, confidence: 94, bbox: { x, y: y - size * 0.75, w: wx - x, h: size * 0.95 }, angle: 0, baseline: { x0: x, y0: y, x1: wx, y1: y }, size, dir: 'ltr', script: 'Latin',
      style: Object.assign({ family: 'Arimo', weight: 400, italic: false, size, color: '#141414', paper: '#fbfaf6', letterSpacing: 0 }, style || {}), words: ws });
  };
  line('Garden Club Report', 72, 101, 26, { weight: 700 });
  line('The club met on Saturday to plan the spring work.', 72, 158, 13.4);
  line('Everyone agreed on the jobs below and the dates for them.', 72, 180, 13.4);
  ['Plant the tomatoes in the long bed', 'Water the beans every morning', 'Mend the gate by the shed'].forEach((t, i) => line('• ' + t, 80, 236 + i * 25, 13.4, null, [{ text: '•' }].concat(t.split(' ').map((w) => ({ text: w })))));
  line('Next meeting in two weeks.', 72, 336, 13.4, { weight: 700 });
  line('Bring your gloves kindly', 72, 365, 13.4, null, [{ text: 'Bring' }, { text: 'your' }, { text: 'gloves', style: { color: '#c00000', italic: true } }, { text: 'kindly', conf: 20 }]);
  return { width: 612, height: 792, engine: 'paddle', tier: 'small', confidence: 93, scale: 150 / 72, ms: 5, rotate: 0, blocks: [], lines: L };
}

cases['Scans read into the layout: the page model becomes styled runs, so a scan gets a heading, a list, bold, italic and colour; report.ocr; minimum confidence; the open reader is asked once per page'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await scanMakers(page);
  const r = await page.evaluate(async (model) => {
    const bytes = await __scanPdf([__letter]);
    const real = LE.ocr, calls = [];
    /* a stand-in reader with the C1 shape: what U1b's LE.ocr.pageModel returns for this page */
    LE.ocr = Object.assign({}, real || {}, { pageModel: async (pdf, o) => { calls.push({ page: o.page, langs: o.langs, tier: o.tier, confirmed: o.confirmed, doc: typeof pdf.getPage }); return Object.assign({ release() { this.released = true; } }, JSON.parse(JSON.stringify(model))); } });
    try {
      const items = LE.pdfToOffice._internals.ocrItems(model, {});
      const docx = await LE.pdfToOffice.convert(bytes, { format: 'docx', ocr: { langs: ['eng'], tier: 'small', confirmed: true } });
      const z = await __zip(docx.bytes);
      const doc = z.parts['word/document.xml'];
      const strict = await LE.pdfToOffice.convert(bytes, { format: 'docx', ocr: { langs: ['eng'], tier: 'small', confirmed: true, minConfidence: 50 } });
      const zs = await __zip(strict.bytes);
      const off = await LE.pdfToOffice.convert(bytes, { format: 'docx', ocr: true });
      const zo = await __zip(off.bytes);
      return {
        calls, report: docx.report, strictText: __text(zs.parts['word/document.xml']), strictReport: strict.report.ocr, offText: __text(zo.parts['word/document.xml']), offOcr: off.report.ocr || null,
        offDrawing: __count(zo.parts['word/document.xml'], /<w:drawing>/g),
        runs: items.map((it) => [it.str, it.fam, it.bold, it.italic, it.color, Math.round(it.size)]),
        h1: /<w:pStyle w:val="Heading1"\/>(?:(?!<\/w:p>).)*Garden Club Report/.test(doc),
        listParas: __count(doc, /<w:numPr>/g), bullet: /<w:numFmt w:val="bullet"\/>/.test(z.parts['word/numbering.xml'] || ''),
        markerGone: !/•\s*Plant/.test(__text(doc)) && /Plant the tomatoes/.test(__text(doc)),
        bold: /<w:b\/>(?:(?!<\/w:r>).)*Next meeting in two weeks/.test(doc), italicRed: /<w:i\/>(?:(?!<\/w:r>).)*<w:color w:val="C00000"\/>(?:(?!<\/w:r>).)*gloves/.test(doc),
        font: /w:ascii="Arial"/.test(doc), drawings: __count(doc, /<w:drawing>/g), text: __text(doc)
      };
    } finally { LE.ocr = real; }
  }, fakeModel());
  h.assert.equal(r.calls.length, 2, 'the reader is asked once per scanned page, for each conversion that reads: ' + JSON.stringify(r.calls));
  h.assert(r.calls.every((c) => c.page === 0 && c.langs.join() === 'eng' && c.tier === 'small' && c.confirmed === true && c.doc === 'function'), 'with the chosen language, quality and the person\'s yes, on the open document: ' + JSON.stringify(r.calls[0]));
  h.assert.equal(r.runs[0].join('|'), 'Garden Club Report|Arial|true|false|000000|26', 'a line of one style is one run, in an Office font, near-black ink as black');
  h.assert(r.runs.some((x) => x[0] === 'gloves' && x[3] === true && x[4] === 'C00000'), 'a word in another style is its own run: ' + JSON.stringify(r.runs.slice(-3)));
  h.assert(r.h1, 'the big bold first line is a heading');
  h.assert(r.listParas >= 3 && r.bullet && r.markerGone, 'the bullets are a real list: ' + r.listParas);
  h.assert(r.bold && r.italicRed && r.font, 'bold, italic and colour carry over');
  h.assert(/Bring your gloves/.test(r.text) && /Plant the tomatoes in the long bed/.test(r.text), 'words keep their spaces across runs: ' + r.text.slice(-120));
  h.assert.equal(r.drawings, 0, 'Editable layout keeps the words only (spec 5.4)');
  const o = r.report.ocr;
  h.assert(o && o.pages.length === 1 && o.pages[0].page === 0 && o.pages[0].how === 'page' && o.pages[0].engine === 'paddle' && o.pages[0].tier === 'small', 'report.ocr has the page: ' + JSON.stringify(o));
  h.assert(o.pages[0].words >= 40 && o.pages[0].uncertain === 1 && o.pages[0].confidence === 93 && o.words === o.pages[0].words, 'words, uncertain words and confidence: ' + JSON.stringify(o.pages[0]));
  h.assert.equal(r.report.perPage[0].words, o.pages[0].words, 'the page-by-page report counts the same words');
  h.assert(r.report.perPage[0].scan && r.report.perPage[0].read, 'the page is a scan that was read');
  h.assert(!/kindly/.test(r.strictText) && /gloves/.test(r.strictText) && r.strictReport.uncertain === 0, 'a minimum confidence leaves out the weak words');
  h.assert(r.offOcr === null && !/Garden/.test(r.offText) && r.offDrawing === 1, 'without reading, the scan stays a picture and nothing is read');
  h.assert.noErrors(page, [/Warning|Indexing/i]);
};

cases['Scans read into the layout: PowerPoint keeps the scan picture behind the selectable text by default; text only on request; Word exact puts it behind; inside pictures reads only the picture; a reader that fails keeps the picture'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await scanMakers(page);
  const r = await page.evaluate(async (model) => {
    const scan = await __scanPdf([__letter]);
    /* a normal page with real text and a picture holding words: only the words inside the picture are read */
    const mixed = await __mk(async (doc, F, P) => {
      const p = doc.addPage([612, 792]);
      p.drawText('A normal page with its own words', { x: 72, y: 720, size: 18, font: F.b });
      p.drawText('This sentence is real text in the file and is not read again.', { x: 72, y: 690, size: 11, font: F.r });
      const c = document.createElement('canvas'); c.width = 600; c.height = 300;
      const x = c.getContext('2d'); x.fillStyle = '#e8f0ff'; x.fillRect(0, 0, 600, 300); x.fillStyle = '#123'; x.font = 'bold 40px Arial'; x.fillText('Sign in the photo', 40, 160);
      const jpg = await (await fetch(c.toDataURL('image/jpeg', 0.9))).arrayBuffer();
      p.drawImage(await doc.embedJpg(jpg), { x: 72, y: 360, width: 300, height: 150 });
    });
    const inPic = { width: 612, height: 792, engine: 'paddle', tier: 'small', confidence: 90, rotate: 0, blocks: [], lines: [
      { text: 'A normal page with its own words', confidence: 95, bbox: { x: 72, y: 58, w: 300, h: 18 }, baseline: { x0: 72, y0: 72, x1: 372, y1: 72 }, size: 18, words: [{ text: 'A', confidence: 95, bbox: { x: 72, y: 58, w: 10, h: 18 } }] },
      { text: 'Sign in the photo', confidence: 91, bbox: { x: 92, y: 345, w: 170, h: 22 }, baseline: { x0: 92, y0: 362, x1: 262, y1: 362 }, size: 20,
        words: ['Sign', 'in', 'the', 'photo'].map((t, i) => ({ text: t, confidence: 91, bbox: { x: 92 + i * 45, y: 345, w: 40, h: 22 } })) }] };
    const real = LE.ocr, which = [];
    LE.ocr = Object.assign({}, real || {}, { pageModel: async (pdf, o) => { which.push(o.page); if (o.langs[0] === 'fail') { const e = new Error('engine broke'); e.code = 'engine'; throw e; } return JSON.parse(JSON.stringify(which.mixed ? inPic : model)); } });
    try {
      const oc = { langs: ['eng'], tier: 'small', confirmed: true };
      const slide = async (opts) => { const res = await LE.pdfToOffice.convert(scan, Object.assign({ format: 'pptx', ocr: oc }, opts || {})); const z = await __zip(res.bytes); return { s: z.parts['ppt/slides/slide1.xml'], report: res.report }; };
      const def = await slide(), textOnly = await slide({ ppt: { scan: 'text' } }), full = await slide({ ppt: { slides: 'full' } });
      const exact = await LE.pdfToOffice.convert(scan, { format: 'docx', ocr: oc, word: { layout: 'exact' } });
      const ze = await __zip(exact.bytes);
      const keep = await LE.pdfToOffice.convert(scan, { format: 'docx', ocr: oc, word: { scanPicture: 'page' } });
      const zk = await __zip(keep.bytes);
      which.mixed = true;
      const noIns = await LE.pdfToOffice.convert(mixed, { format: 'pptx', ocr: oc });
      const mp = await LE.pdfToOffice.convert(mixed, { format: 'pptx', ocr: Object.assign({ insidePictures: true }, oc) });
      const zm = await __zip(mp.bytes);
      const md = await LE.pdfToOffice.convert(mixed, { format: 'docx', ocr: Object.assign({ insidePictures: true }, oc) });
      const zmd = await __zip(md.bytes);
      which.mixed = false;
      const failed = await LE.pdfToOffice.convert(scan, { format: 'docx', ocr: { langs: ['fail'], tier: 'small', confirmed: true } });
      const zf = await __zip(failed.bytes);
      const xl = await LE.pdfToOffice.convert(scan, { format: 'xlsx', ocr: oc });
      return {
        def: { pics: __count(def.s, /<p:pic>/g), clear: __count(def.s, /<a:alpha val="0"\/>/g), title: /Garden Club Report/.test(def.s), picFirst: def.s.indexOf('<p:pic>') < def.s.indexOf('Garden Club') },
        textOnly: { pics: __count(textOnly.s, /<p:pic>/g), clear: /<a:alpha val="0"\/>/.test(textOnly.s), title: /Garden Club Report/.test(textOnly.s), bu: /<a:buChar/.test(textOnly.s) },
        full: { pics: __count(full.s, /<p:pic>/g), clear: /<a:alpha val="0"\/>/.test(full.s) },
        exact: { behind: /behindDoc="1"/.test(ze.parts['word/document.xml']), text: /Garden Club Report/.test(__text(ze.parts['word/document.xml'])) },
        keep: { drawings: __count(zk.parts['word/document.xml'], /<w:drawing>/g), text: /Garden Club Report/.test(__text(zk.parts['word/document.xml'])) },
        noIns: noIns.report.ocr.pages.length, mixedReport: mp.report.ocr,
        mixedSlide: (() => { const s = zm.parts['ppt/slides/slide1.xml']; const at = s.indexOf('Sign in the photo'); return { has: at > 0, clear: at > 0 && /<a:alpha val="0"\/>/.test(s.slice(Math.max(0, at - 700), at)), realOnce: (s.match(/A normal page with its own words/g) || []).length, pics: __count(s, /<p:pic>/g) }; })(),
        mixedDoc: (() => {
          const x = zmd.parts['word/document.xml'];
          /* the body's paragraphs in order: which holds the picture, and the first text after it */
          const paras = (x.match(/<w:p[ >](?:(?!<\/w:p>).)*<\/w:p>/g) || []).map((p) => ({ pic: /<w:drawing>/.test(p), text: __text(p), heading: /w:pStyle w:val="Heading/.test(p) }));
          const at = paras.findIndex((p) => p.pic), next = paras.slice(at + 1).find((p) => p.text.trim());
          return { sign: /Sign in the photo/.test(__text(x)), pics: __count(x, /<w:drawing>/g), real: (__text(x).match(/A normal page with its own words/g) || []).length,
            picAt: at, before: paras.slice(0, Math.max(0, at)).map((p) => p.text).join('|'), next: next && next.text, nextHeading: next && next.heading };
        })(),
        failed: { list: failed.report.ocr.failed, drawings: __count(zf.parts['word/document.xml'], /<w:drawing>/g) },
        xl: xl.report.sheets
      };
    } finally { LE.ocr = real; }
  }, fakeModel());
  h.assert(r.def.pics === 1 && r.def.clear > 5 && r.def.title && r.def.picFirst, 'PowerPoint: the scan picture, then its text over it, selectable and clear: ' + JSON.stringify(r.def));
  h.assert(r.textOnly.pics === 0 && !r.textOnly.clear && r.textOnly.title, 'Editable text only: no picture, visible text: ' + JSON.stringify(r.textOnly));
  h.assert(r.full.pics === 1 && r.full.clear, 'Fully editable keeps the scan picture too');
  h.assert(r.exact.behind && r.exact.text, 'Word exact layout: the scan behind its words');
  h.assert(r.keep.drawings === 1 && r.keep.text, 'Word "Keep picture": the picture and the words');
  h.assert.equal(r.noIns, 0, 'a normal page is not read unless asked');
  h.assert(r.mixedReport.pages.length === 1 && r.mixedReport.pages[0].how === 'pictures' && r.mixedReport.pages[0].words === 4, 'inside pictures: only the words in the picture: ' + JSON.stringify(r.mixedReport.pages));
  h.assert(r.mixedSlide.has && r.mixedSlide.clear && r.mixedSlide.realOnce === 1 && r.mixedSlide.pics === 1, 'PowerPoint: the words sit clear over their picture, the real text once: ' + JSON.stringify(r.mixedSlide));
  h.assert(r.mixedDoc.sign && r.mixedDoc.pics === 1 && r.mixedDoc.real === 1, 'Word: the picture stays and its words become text: ' + JSON.stringify(r.mixedDoc));
  h.assert(r.mixedDoc.picAt >= 0 && /A normal page with its own words/.test(r.mixedDoc.before) && !/Sign in the photo/.test(r.mixedDoc.before), 'Word: the page text comes first, then the picture: ' + JSON.stringify(r.mixedDoc));
  h.assert(/^\s*Sign in the photo\s*$/.test(r.mixedDoc.next || '') && !r.mixedDoc.nextHeading, 'Word: the words read in the picture are a block right after it, not a heading: ' + JSON.stringify(r.mixedDoc));
  h.assert(r.failed.list.length === 1 && r.failed.list[0].code === 'engine' && r.failed.drawings === 1, 'a page the reader cannot read is listed and kept as a picture: ' + JSON.stringify(r.failed));
  h.assert(r.xl && r.xl.length >= 1, 'Excel gets the read text on a sheet');
  h.assert.noErrors(page, [/Warning|Indexing/i]);
};

cases['scannedPages uses the one shared rule (LE.ocr.status) and gives the same pages without it'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await scanMakers(page);
  const r = await page.evaluate(async () => {
    const report = await __fx('report.pdf');
    /* a page with 20 letters of real text over a full-page picture is still a scan (25 or fewer) */
    const few = await __scanPdf([__letter], async (doc, p, P) => { p.drawText('Scanned on 2 March', { x: 40, y: 30, size: 8, font: await doc.embedFont(P.StandardFonts.Helvetica) }); });
    await LE.modules.need('ocr');
    const keep = LE.ocr;
    let own;
    LE.ocr = undefined;
    try { own = [await LE.pdfToOffice.scannedPages(report.slice(0)), await LE.pdfToOffice.scannedPages(few.slice(0))]; } finally { LE.ocr = keep; }
    let asked = 0;
    const st = LE.ocr.status;
    LE.ocr.status = function () { asked++; return st.apply(this, arguments); };
    try {
      const shared = [await LE.pdfToOffice.scannedPages(report.slice(0)), await LE.pdfToOffice.scannedPages(few.slice(0))];
      return { own, shared, asked, direct: (await st(report.slice(0))).scans };
    } finally { LE.ocr.status = st; }
  });
  h.assert.equal(JSON.stringify(r.own), '[[3],[0]]', 'without the reader module: page 4 of the report, and the scan with a short line');
  h.assert.equal(JSON.stringify(r.shared), JSON.stringify(r.own), 'the same pages through LE.ocr.status');
  h.assert.equal(r.asked, 2, 'LE.ocr.status decides when it is here');
  h.assert.equal(r.direct.join(), '3');
};

cases['Panel: the preview never downloads the text reader; scanned pages show as pictures with a note, and reading happens on the real export after one question'] = async ({ browser, base, h }) => {
  const page = await panel(h, browser, base);
  const models = [];
  page.on('request', (q) => { if (MODEL_REQ.test(q.url())) models.push(q.url()); });
  await page.route(/huggingface\.co|agents\.(?:justedit\.io|justedit\.io)/, (r) => r.abort());
  await page.waitForFunction((W) => /Found 1 scanned page/.test(document.querySelector(W).textContent), W);
  h.assert(await page.isChecked(W + ' [data-opt="ocr"] input'), 'reading is on (scans found)');
  /* Word preview with reading on */
  await page.click(W + ' [data-act="pto-preview"]');
  await page.waitForSelector('.pto-pv .pto-cmp-before canvas', { timeout: 60000 });
  await page.waitForFunction(() => { const f = document.querySelector('.pto-pv .pto-cmp-frame'); return f && /Quarterly Field Report/.test(f.srcdoc); });
  const wl = await page.evaluate(() => ({ notes: PS.toOffice.state.last.notes, ocr: PS.toOffice.state.last.report.ocr || null, scanPic: PS.toOffice.state.last.report.perPage[3] }));
  await page.keyboard.press('Escape');
  h.assert(wl.notes.some((n) => /show as pictures in this preview/.test(n) && /read when you convert/.test(n)), 'the preview says why: ' + JSON.stringify(wl.notes));
  h.assert(wl.ocr === null && wl.scanPic.scan && !wl.scanPic.read, 'nothing was read for the preview');
  /* PowerPoint preview with reading on: the scan is a picture slide */
  await page.click('.pto-tabs [data-v="ppt"]');
  await page.waitForSelector(W + '[data-job="ppt"]');
  h.assert(await page.isChecked(W + ' [data-opt="ocr"] input'), 'reading is on for PowerPoint too');
  await page.click(W + ' [data-act="pto-preview"]');
  await page.waitForFunction(() => { const f = document.querySelector('.pto-pv .pto-cmp-frame'); return f && /Quarterly Field Report/.test(f.srcdoc); }, null, { timeout: 60000 });
  const pl = await page.evaluate(async () => { const L = PS.toOffice.state.last; if (!window.JSZip) await LE.lazy('../assets/vendor/jszip.min.js'); const z = await JSZip.loadAsync(L.bytes); const s4 = await z.file('ppt/slides/slide4.xml').async('string'); return { pics: (s4.match(/<p:pic>/g) || []).length, sps: (s4.match(/<p:sp>/g) || []).length, notes: L.notes }; });
  await page.keyboard.press('Escape');
  h.assert(pl.pics === 1 && pl.sps === 0, 'the scanned slide is its picture: ' + JSON.stringify(pl));
  /* Excel's tables preview does not read either */
  await page.click('.pto-tabs [data-v="excel"]');
  await page.waitForSelector(W + '[data-job="excel"]');
  await page.click(W + ' [data-act="pto-detect"]');
  await page.waitForSelector(W + ' .pto-tbl');
  h.assert(await page.isVisible(W + ' .pto-unread'), 'the tables preview says scans are read on export');
  h.assert.equal(models.length, 0, 'no model file was asked for by a preview: ' + models.slice(0, 3).join(' '));
  h.assert.equal(page.foreign.filter((u) => !/huggingface|agents\.justedit/.test(u)).length, 0, 'nothing else leaves the device');
  /* the real export: one question first, and "Not now" fetches nothing and changes nothing */
  await page.click('.pto-tabs [data-v="word"]');
  await page.waitForSelector(W + '[data-job="word"]');
  await page.evaluate(() => { LE.downloads.setMode('ask'); });
  await page.click(W + ' [data-act="pto-go"]');
  await page.waitForSelector('dialog.ld-ask[open]', { timeout: 30000 });
  h.assert.equal(await page.locator('dialog.ld-ask').count(), 1, 'one question');
  h.assert(/Download Text reader( \([^)]+\))?\?/.test(await page.textContent('dialog.ld-ask h2')), 'it names the download');
  h.assert.equal(models.length, 0, 'nothing is fetched before the answer');
  await page.click('dialog.ld-ask [data-ld-no]');
  await page.waitForFunction(() => !document.querySelector('dialog.ld-ask[open]') && !PS.toOffice.state.busy);
  h.assert.equal(models.length, 0, 'Not now fetches nothing');
  h.assert(await page.evaluate(() => PS.toOffice.state.last.preview === true), 'no new file was made');
  h.assert.noErrors(page, [/Warning|Indexing/i, /ERR_FAILED/, /status of 404/]);
};

cases['Scans read for real (standard reader, when its files are on disk): the scanned letter gives a heading, a list and its words in Word, and the picture with selectable text in PowerPoint'] = async ({ browser, base, h }) => {
  if (!havePaddle()) { console.log('       skip: PP-OCRv6 small files are not in assets/models/ocr/paddle/ (node scripts/fetch-paddle-ocr.js small)'); return; }
  const page = await studio(h, browser, base);
  page.setDefaultTimeout(180000);
  await page.route(/huggingface\.co|agents\.(?:justedit\.io|justedit\.io)/, (r) => r.abort());
  await scanMakers(page);
  const r = await page.evaluate(async () => {
    await LE.modules.need('ocr');
    await LE.modules.need('ocrstyle');
    await LE.ocrStyle.ready();
    const bytes = await __scanPdf([__letter]);
    const oc = { langs: ['eng'], tier: 'small', confirmed: true };
    const docx = await LE.pdfToOffice.convert(bytes, { format: 'docx', ocr: oc });
    const z = await __zip(docx.bytes);
    const doc = z.parts['word/document.xml'];
    const ppt = await LE.pdfToOffice.convert(bytes, { format: 'pptx', ocr: oc });
    const zp = await __zip(ppt.bytes);
    const s = zp.parts['ppt/slides/slide1.xml'];
    /* Keep picture: the picture comes from the reader's own render */
    const keep = await LE.pdfToOffice.convert(bytes, { format: 'docx', ocr: oc, word: { scanPicture: 'page' } });
    const zk = await __zip(keep.bytes);
    /* the size from the ink alone (no styles measured), against the drawn sizes: 54 px and 28 px at 150 dpi */
    const pdf = await pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
    const bare = await LE.ocr.pageModel(pdf, { page: 0, langs: ['eng'], tier: 'small', confirmed: true, styles: false });
    const inkSizes = bare.lines.map((l) => [l.text, (LE.pdfToOffice._internals.ocrItems({ lines: [l] }, {})[0] || {}).size]);
    bare.release(); pdf.destroy();
    LE.ocr.unload();
    return {
      inkSizes, italics: __count(doc, /<w:i\/>/g), keepReused: keep.report.reusedRenders || 0, keepPics: __count(zk.parts['word/document.xml'], /<w:drawing>/g),
      ocr: docx.report.ocr, text: __text(doc),
      h1: /<w:pStyle w:val="Heading1"\/>(?:(?!<\/w:p>).)*Garden/.test(doc), list: __count(doc, /<w:numPr>/g), bold: /<w:b\/>(?:(?!<\/w:r>).)*Next/.test(doc),
      red: /<w:color w:val="([0-9A-F]{6})"\/>(?:(?!<\/w:r>).)*gloves/.exec(doc), pics: __count(s, /<p:pic>/g), clear: /<a:alpha val="0"\/>/.test(s), slideText: /Garden/.test(s)
    };
  });
  h.assert(r.ocr && r.ocr.pages.length === 1 && r.ocr.pages[0].engine === 'paddle' && r.ocr.pages[0].words >= 30, 'read with the standard reader: ' + JSON.stringify(r.ocr && r.ocr.pages));
  h.assert(/Garden Club Report/.test(r.text) && /Plant the tomatoes/.test(r.text) && /Mend the gate/.test(r.text), 'the words: ' + r.text.slice(0, 300));
  h.assert(r.h1, 'the heading is a Word heading');
  h.assert(r.list >= 3, 'the bullets are a list: ' + r.list + ' ' + r.text);
  h.assert(r.bold, 'the bold line is bold');
  if (r.red) h.assert(parseInt(r.red[1].slice(0, 2), 16) > 150 && parseInt(r.red[1].slice(2, 4), 16) < 90, 'the red word is red: ' + r.red[1]);
  h.assert(r.pics === 1 && r.clear && r.slideText, 'PowerPoint keeps the scan picture with selectable text');
  h.assert.equal(r.italics, 0, 'no upright word is read as italic (the letter has none)');
  h.assert(r.keepReused === 1 && r.keepPics === 1, 'Keep picture takes the reader\'s render: ' + JSON.stringify([r.keepReused, r.keepPics]));
  const want = (t) => /Garden Club/.test(t) ? 54 * 72 / 150 : 28 * 72 / 150;
  const off = r.inkSizes.filter((x) => x[1]).map((x) => [x[0].slice(0, 16), Math.round(x[1] * 10) / 10, Math.round(Math.abs(x[1] - want(x[0])) / want(x[0]) * 100)]);
  h.assert(off.length >= 6 && off.every((x) => x[2] <= 12), 'sizes from the ink alone are within 12% of the drawn size (was about 28% small): ' + JSON.stringify(off));
  h.assert.noErrors(page, [/Warning|Indexing/i, /ERR_FAILED/, /status of 404/]);
};

/* ---------- open items after U6 (unit F1) ---------- */

cases['Reading for export loads the text styles first; without them the size comes from the ink height (cap or x-height), not the ink height itself'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await scanMakers(page);
  const r = await page.evaluate(async (model) => {
    const I = LE.pdfToOffice._internals;
    const before = !!(LE.modules.loaded && LE.modules.loaded('ocrstyle')) || !!LE.ocrStyle;
    /* the reader's line size is the ink above the baseline: 0.72 em for a line with capitals or tall letters, 0.5 em without */
    const bare = JSON.parse(JSON.stringify(model));
    bare.lines.forEach((l) => { l.size = l.style.size * 0.72; delete l.style; });
    const drawn = model.lines.map((l) => l.style.size);
    const low = { text: 'a summer once', confidence: 90, bbox: { x: 72, y: 400, w: 90, h: 9 }, baseline: { x0: 72, y0: 407, x1: 162, y1: 407 }, size: 13.4 * 0.5,
      words: ['a', 'summer', 'once'].map((t, i) => ({ text: t, confidence: 90, bbox: { x: 72 + i * 30, y: 400, w: 26, h: 9 } })) };
    bare.lines.push(low); drawn.push(13.4);
    const sizes = bare.lines.map((l) => { const it = I.ocrItems({ lines: [l] }, {}); return it.length ? it[0].size : 0; });
    const box = I.ocrItems({ lines: [Object.assign({}, low, { size: 0, bbox: { x: 72, y: 400, w: 90, h: 13.4 * 1.28 } })] }, {})[0].size;
    /* convert with reading on asks for the style module before the first page is read */
    const bytes = await __scanPdf([__letter]);
    const real = LE.ocr, seen = [];
    LE.ocr = Object.assign({}, real || {}, { pageModel: async (pdf, o) => { seen.push(!!(LE.ocrStyle && LE.ocrStyle.analyze)); return Object.assign({ release() {} }, JSON.parse(JSON.stringify(model))); } });
    try { await LE.pdfToOffice.convert(bytes, { format: 'docx', ocr: { langs: ['eng'], tier: 'small', confirmed: true } }); } finally { LE.ocr = real; }
    return { before, seen, after: !!(LE.ocrStyle && typeof LE.ocrStyle.analyze === 'function'), sizes, drawn, box,
      unit: [I.inkSize('Garden Club Report', 26 * 0.72, 0), I.inkSize('a summer once', 13.4 * 0.5, 0), I.inkSize('x', 0, 13.4 * 1.28)] };
  }, fakeModel());
  h.assert(!r.before, 'the style module is not loaded before the person reads anything');
  h.assert(r.seen.length === 1 && r.seen[0] && r.after, 'convert loads the style module before the first page is read: ' + JSON.stringify(r.seen));
  r.sizes.forEach((s, i) => h.assert(Math.abs(s - r.drawn[i]) / r.drawn[i] < 0.05, 'line ' + i + ' size from the ink: ' + s.toFixed(2) + ' for ' + r.drawn[i]));
  h.assert(Math.abs(r.box - 13.4) < 0.7, 'with no ink height, from the line box: ' + r.box);
  h.assert(Math.abs(r.unit[0] - 26) < 0.3 && Math.abs(r.unit[1] - 13.4) < 0.3 && Math.abs(r.unit[2] - 13.4) < 0.3, 'inkSize: ' + r.unit.join());
  h.assert.noErrors(page, [/Warning|Indexing/i]);
};

cases['A Word scan that keeps its picture takes it from the reader\'s render (no second render) when it is sharp enough for the image quality, and releases it'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await scanMakers(page);
  const r = await page.evaluate(async (model) => {
    const bytes = await __scanPdf([__letter]);
    const real = LE.ocr, made = [];
    LE.ocr = Object.assign({}, real || {}, { pageModel: async () => {
      /* the reader's render at 150 dpi, painted one colour so the picture in the file can be told apart from a fresh render */
      const s = 150 / 72, c = document.createElement('canvas'); c.width = Math.round(612 * s); c.height = Math.round(792 * s);
      const x = c.getContext('2d'); x.fillStyle = '#2050c0'; x.fillRect(0, 0, c.width, c.height);
      const m = Object.assign(JSON.parse(JSON.stringify(model)), { canvas: c, scale: s, released: false });
      m.release = function () { m.released = true; if (m.canvas) { m.canvas.width = m.canvas.height = 1; } m.canvas = null; };
      made.push(m);
      return m;
    } });
    const blue = async (res) => {
      const z = await JSZip.loadAsync(res.bytes);
      const n = Object.keys(z.files).find((k) => /^word\/media\/./.test(k) && !z.files[k].dir);
      const img = await createImageBitmap(new Blob([await z.file(n).async('uint8array')]));
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      const p = x.getImageData(Math.round(img.width / 2), Math.round(img.height / 3), 1, 1).data;
      return { blue: p[2] > 150 && p[0] < 90, w: img.width };
    };
    try {
      const oc = { langs: ['eng'], tier: 'small', confirmed: true };
      if (!window.JSZip) await LE.lazy('../assets/vendor/jszip.min.js');
      const keep = await LE.pdfToOffice.convert(bytes, { format: 'docx', ocr: oc, word: { scanPicture: 'page' } });
      const maxQ = await LE.pdfToOffice.convert(bytes, { format: 'docx', ocr: oc, word: { scanPicture: 'page', imageQuality: 'max' } });
      const none = await LE.pdfToOffice.convert(bytes, { format: 'docx', ocr: oc });
      return { keep: Object.assign({ reused: keep.report.reusedRenders || 0 }, await blue(keep)), maxQ: Object.assign({ reused: maxQ.report.reusedRenders || 0 }, await blue(maxQ)),
        none: none.report.reusedRenders || 0, released: made.map((m) => m.released) };
    } finally { LE.ocr = real; }
  }, fakeModel());
  h.assert(r.keep.reused === 1 && r.keep.blue && r.keep.w === 1224, 'Keep picture (balanced): the reader\'s render, scaled to 2 px a point: ' + JSON.stringify(r.keep));
  h.assert(r.maxQ.reused === 0 && !r.maxQ.blue && r.maxQ.w > 1300, 'Maximum quality asks for more than the reader rendered: the page is rendered again: ' + JSON.stringify(r.maxQ));
  h.assert.equal(r.none, 0, 'Text only has no picture to take');
  h.assert(r.released.length === 3 && r.released.every(Boolean), 'every render is released: ' + JSON.stringify(r.released));
  h.assert.noErrors(page, [/Warning|Indexing/i]);
};

cases['Panel: up to 3 reading languages and a quality, with the Scan & read text pickers; kept with the panel\'s options; the converter reads with them'] = async ({ browser, base, h }) => {
  const page = await panel(h, browser, base);
  await page.route(/huggingface\.co|agents\.(?:justedit\.io|justedit\.io)/, (r) => r.abort());
  const models = [];
  page.on('request', (q) => { if (MODEL_REQ.test(q.url())) models.push(q.url()); });
  await page.waitForFunction((W) => /Found 1 scanned page/.test(document.querySelector(W).textContent), W);
  await page.waitForSelector(W + ' [data-opt="reader"] .por-lang-btn', { timeout: 30000 });
  h.assert.equal(await page.locator(W + ' select.pto-select[aria-label="Language of the text"]').count(), 0, 'the single-language list is gone');
  h.assert(await page.isVisible(W + ' [data-opt="reader"] .por-tiers [data-por-tier]'), 'the reading options are there');
  h.assert(await page.evaluate((W) => { const r = document.querySelector(W + ' [data-opt="reader"]'), l = r.querySelector('.por-langpick'), t = r.querySelector('.por-tierwrap'); return !!(l.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING) && r.querySelectorAll('.por-tiers [role="radio"]').length === 3; }, W), 'language first, then three option cards');
  await page.click(W + ' [data-opt="reader"] .por-lang-btn');
  await page.waitForSelector(W + ' .por-lang-list .por-li');
  const pick = async (id) => { await page.click(W + ' .por-lang-list [data-lang="' + id + '"]'); };
  await pick('fra'); await pick('deu');
  const full = await page.evaluate((W) => ({ on: [...document.querySelectorAll(W + ' .por-lang-list .por-li[aria-checked="true"]')].map((b) => b.getAttribute('data-lang')).filter((x, i, a) => a.indexOf(x) === i), off: !!document.querySelector(W + ' .por-lang-list [data-lang="spa"]:disabled') }), W);
  h.assert(full.on.length === 3 && ['eng', 'fra', 'deu'].every((x) => full.on.includes(x)) && full.off, 'three languages, and no fourth: ' + JSON.stringify(full));
  await page.click(W + ' [data-opt="reader"] .por-lang-done');
  await page.click(W + ' [data-opt="reader"] [data-por-tier="best"]');
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('le-pto-word')));
  h.assert(JSON.stringify(kept.langs) === JSON.stringify(['eng', 'fra', 'deu']) && kept.tier === 'best', 'kept with the Word options: ' + JSON.stringify({ langs: kept.langs, tier: kept.tier }));
  h.assert(/English, French, German|English, French, Deutsch/.test(await page.textContent(W + ' [data-opt="reader"] .por-lang-v')) || (await page.textContent(W + ' [data-opt="reader"] .por-lang-v')).split(',').length === 3, 'the button names the three');
  /* the converter reads with them, after the one question (here nothing is missing, so none is asked) */
  const r = await page.evaluate(async () => {
    const real = LE.ocr, calls = [];
    LE.ocr = Object.assign({}, real, {
      plan: async (o) => { calls.push({ plan: o.langs.join('+'), tier: o.tier }); return { langs: o.langs, tier: o.tier === 'medium' ? 'medium' : o.tier, notCached: 0, engine: 'paddle' }; },
      pageModel: async (pdf, o) => { calls.push({ read: o.langs.join('+'), tier: o.tier }); return { width: 612, height: 792, engine: 'paddle', tier: o.tier, confidence: 90, lines: [], blocks: [], release() {} }; },
      unload() {}
    });
    try { const L = await PS.toOffice.run('word', { noDownload: true }); return { calls, ok: !!(L && L.report) }; } finally { LE.ocr = real; }
  });
  h.assert(r.ok && r.calls.some((c) => c.plan === 'eng+fra+deu' && c.tier === 'best') && r.calls.some((c) => c.read === 'eng+fra+deu' && c.tier === 'best'), 'planned and read with the three and the quality: ' + JSON.stringify(r.calls));
  /* a reload: the panel's own choice is put back into the pickers */
  await page.evaluate(() => { localStorage.setItem('le-ocr-langs', JSON.stringify(['eng'])); localStorage.setItem('le-ocr-tier', 'auto'); });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.PS && document.body.classList.contains('ps-ready'));
  await page.evaluate(async () => {
    const b = new Uint8Array(await (await fetch('/tests/fixtures/pdf-to-office/report.pdf')).arrayBuffer());
    await PS.addFiles([new File([b], 'report.pdf', { type: 'application/pdf' })]);
  });
  await page.waitForFunction(() => PS.S.pages.length === 4);
  await page.evaluate(() => { PS.toOfficeJob = 'word'; PS.openPanel('export-office'); });
  await page.waitForSelector(W + ' [data-opt="reader"] .por-lang-btn', { timeout: 30000 });
  const back = await page.evaluate((W) => ({ langs: PS.ocr.state.langs, tier: PS.ocr.tier(), on: document.querySelector(W + ' [data-por-tier="best"]').getAttribute('aria-checked') }), W);
  h.assert(JSON.stringify(back.langs) === JSON.stringify(['eng', 'fra', 'deu']) && back.tier === 'best' && back.on === 'true', 'after a reload: ' + JSON.stringify(back));
  const text = await page.textContent(W);
  h.assert(!/\b(OCR|WASM|Tesseract|Paddle|ONNX)\b/.test(text) && !/—/.test(text), 'plain words, no em dashes');
  h.assert.equal(models.length, 0, 'choosing fetches no reading data: ' + models.slice(0, 3).join(' '));
  h.assert.noErrors(page, [/Warning|Indexing/i, /ERR_FAILED/, /status of 404/]);
};

cases['Panel at 360px: the language and quality pickers fit, with 44px targets'] = async ({ browser, base, h }) => {
  const page = await panel(h, browser, base, 'small');
  await page.route(/huggingface\.co|agents\.(?:justedit\.io|justedit\.io)/, (r) => r.abort());
  await page.waitForSelector(W + ' [data-opt="reader"] .por-lang-btn', { timeout: 30000 });
  await page.click(W + ' [data-opt="reader"] .por-lang-btn');
  await page.waitForSelector(W + ' .por-lang-list .por-li');
  h.assert(await h.noOverflow(page), 'no sideways scroll at 360px with the list open');
  const m = await page.evaluate((W) => {
    const s = document.querySelector(W + ' [data-opt="reader"]');
    const small = [...s.querySelectorAll('button, input')].filter((n) => { const r = n.getBoundingClientRect(); return r.width > 0 && r.height < 43.5; }).map((n) => n.className || n.tagName);
    return { small, right: Math.round(s.getBoundingClientRect().right), vw: innerWidth };
  }, W);
  h.assert.equal(m.small.length, 0, 'targets under 44px: ' + m.small.join(', '));
  h.assert(m.right <= m.vw, 'the pickers fit: ' + JSON.stringify(m));
  h.assert.noErrors(page, [/Warning|Indexing/i, /ERR_FAILED/, /status of 404/]);
};

/* Review fixes: what is read as a scan, CSV in one file, page numbers in Word, the Word preview's pages, number styles,
   chosen tables by place, the batch with a locked open PDF, the preview dialog's keys */
cases['a cover with a small logo and a title is not read as a scan; a page under a full-page picture is'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(() => {
    const I = LE.pdfToOffice._internals;
    const it = (str, inv) => ({ str, inv: !!inv, x0: 100, x1: 300, top: 100, bottom: 120 });
    const logo = { area: 150 * 60, x0: 20, x1: 170, top: 20, bottom: 80 }, full = { area: 590 * 830, x0: 0, x1: 595, top: 0, bottom: 842 };
    const an = (items, pics) => ({ items, pics, w: 595, h: 842 });
    return {
      cover: I.ocrWhich(an([it('Annual Report 2024')], [logo]), 0, { pages: 'auto' }),
      coverPics: I.ocrWhich(an([it('Annual Report 2024')], [logo]), 0, { pages: 'auto', insidePictures: true }),
      scan: I.ocrWhich(an([], [full]), 0, { pages: 'auto' }),
      searchable: I.ocrWhich(an([it('Invoice 4471', true)], [full]), 0, { pages: 'auto' })
    };
  });
  h.assert.equal(r.cover, null, 'the cover keeps its real text');
  h.assert.equal(r.coverPics, 'pictures', 'only its pictures are read when asked');
  h.assert.equal(r.scan, 'page', 'a scan is read');
  h.assert.equal(r.searchable, 'page', 'a scan with a few invisible words is read');
};

cases['CSV "All in one file" is one CSV: no form-fields file, and pages of text on one sheet'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    await LE.pdf.ready();
    const P = PDFLib;
    const withForm = await P.PDFDocument.load(await __fx('report.pdf'));
    withForm.getForm().createTextField('customer').addToPage(withForm.getPage(1), { x: 40, y: 40, width: 120, height: 18 });
    const a = await LE.pdfToOffice.convert(await withForm.save(), { format: 'csv', excel: { csvFiles: 'one', formFields: true } });
    const t = await P.PDFDocument.create(), font = await t.embedFont(P.StandardFonts.Helvetica);
    for (let i = 0; i < 3; i++) { const pg = t.addPage([595, 842]); pg.drawText('Plain words on page ' + (i + 1), { x: 60, y: 760, size: 12, font }); pg.drawText('A second line of text here', { x: 60, y: 740, size: 12, font }); }
    const b = await LE.pdfToOffice.convert(await t.save(), { format: 'csv', excel: { csvFiles: 'one' } });
    const txt = new TextDecoder().decode(b.bytes);
    return { a: a.ext, b: b.ext, pages: [1, 2, 3].every((n) => txt.indexOf('page ' + n) >= 0) };
  });
  h.assert.equal(r.a, 'csv', 'a form with a table: one CSV');
  h.assert.equal(r.b, 'csv', 'three pages of text: one CSV');
  h.assert(r.pages, 'every page is in it');
};

cases['Word page numbers: numbering after a cover starts at 1 there; a page range keeps the literal page count'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    await LE.pdf.ready();
    const P = PDFLib;
    const make = async (n, foot) => {
      const t = await P.PDFDocument.create(), font = await t.embedFont(P.StandardFonts.Helvetica);
      for (let i = 0; i < n; i++) {
        const pg = t.addPage([595, 842]);
        pg.drawText('Section ' + (i + 1) + ' heading text for this page', { x: 60, y: 760, size: 14, font });
        pg.drawText('Body words that run along the page so it is a paragraph of normal text.', { x: 60, y: 700, size: 11, font });
        const f = foot(i);
        if (f) pg.drawText(f, { x: 270, y: 30, size: 9, font });
      }
      return t.save();
    };
    const sect = async (bytes, o) => { const res = await LE.pdfToOffice.convert(bytes, Object.assign({ format: 'docx' }, o || {})); const z = await __zip(res.bytes); return { doc: z.parts['word/document.xml'], foot: Object.keys(z.parts).filter((k) => /footer\d*\.xml$/.test(k)).map((k) => z.parts[k]).join('') }; };
    const a = await sect(await make(6, (i) => i < 2 ? '' : 'Page ' + (i - 1)));
    const b = await sect(await make(6, (i) => 'Page ' + (i + 1) + ' of 6'), { pages: [2, 3, 4] });
    return { aStart: (a.doc.match(/<w:pgNumType w:start="(\d+)"/) || [])[1] || null, aFirstHasStart: /^[\s\S]*?<w:sectPr[\s\S]*?<\/w:sectPr>/.exec(a.doc)[0].indexOf('pgNumType') >= 0, aPage: /instr=" PAGE "/.test(a.foot), bNum: /NUMPAGES/.test(b.foot), bFoot: b.foot.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 200) };
  });
  h.assert(r.aPage, 'a live page number in the footer');
  h.assert.equal(r.aStart, '1', 'numbering restarts at 1 on the first numbered page');
  h.assert.equal(r.aFirstHasStart, false, 'not on the cover section');
  h.assert.equal(r.bNum, false, 'pages 3 to 5 of 6: the count stays the literal 6: ' + r.bFoot);
};

cases['Excel number style: dotted thousands are not read as decimals; spaced thousands with a decimal comma are numbers'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(() => {
    const I = LE.pdfToOffice._internals, run = (vals) => { const cs = I.columnStyle(vals, {}); return vals.map((v) => I.typeCell(v, cs)); };
    return { de: run(['1.000', '2.500', '12']), fr: run(['1 234,56', '12,50']), mixed: run(['1.250', '2.75']), chosen: (() => { const cs = I.columnStyle(['1.000', '2.500'], { numberStyle: '1.234,56' }); return I.typeCell('2.500', cs); })() };
  });
  h.assert(r.de[0].t === 's' || r.de[0].v === 1000, 'German 1.000 is never 1: ' + JSON.stringify(r.de));
  h.assert(r.de[1].t === 's' || r.de[1].v === 2500, 'German 2.500 is never 2.5: ' + JSON.stringify(r.de));
  h.assert(r.fr[0].t === 'n' && Math.abs(r.fr[0].v - 1234.56) < 1e-9, 'French amount: ' + JSON.stringify(r.fr));
  h.assert(r.mixed[1].t === 'n' && r.mixed[1].v === 2.75, 'a column with a real decimal point keeps it: ' + JSON.stringify(r.mixed));
  h.assert(r.chosen.t === 'n' && r.chosen.v === 2500, 'the chosen style decides: ' + JSON.stringify(r.chosen));
};

cases['chosen tables are matched by page and place, not only by number'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const rep = await __fx('report.pdf');
    const det = await LE.pdfToOffice.detect(rep, { pages: [1] });
    const ts = det.pages[0].tables;
    /* the choice for the second table arrives under the first one's number (as when a table above it appeared) */
    const sel = [{ id: ts[0].id, page: ts[1].page, box: ts[1].box, include: false }];
    const out = await LE.pdfToOffice.convert(rep, { format: 'xlsx', pages: [1], excel: { tables: sel, sheets: 'table' } });
    return { n: ts.length, tables: out.report.tables };
  });
  h.assert(r.n >= 2, 'two tables on page 2: ' + r.n);
  h.assert.equal(r.tables, r.n - 1, 'the table at the chosen place was left out, the other kept');
};

cases['Panel: CSV shows no number style or date order (they do not change a CSV)'] = async ({ browser, base, h }) => {
  const page = await panel(h, browser, base, 'desktop', 'excel');
  await page.click(W + ' [data-opt="format"] [data-v="csv"]');
  const opts = await page.evaluate((W) => [...document.querySelectorAll(W + ' [data-opt]')].map((n) => n.getAttribute('data-opt')), W);
  h.assert(!opts.includes('numberStyle') && !opts.includes('dateOrder'), 'CSV options: ' + opts);
};

cases['Word preview: a page with a title and a column section is one preview page'] = async ({ browser, base, h }) => {
  const page = await panel(h, browser, base);
  const r = await page.evaluate(async () => {
    if (!window.JSZip) await LE.lazy('../assets/vendor/jszip.min.js');
    const Wn = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const p = (t, type) => '<w:p>' + (type !== undefined ? '<w:pPr><w:sectPr>' + (type ? '<w:type w:val="' + type + '"/>' : '') + '</w:sectPr></w:pPr>' : '') + '<w:r><w:t>' + t + '</w:t></w:r></w:p>';
    const doc = '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="' + Wn + '"><w:body>' +
      '<w:p><w:r><w:t>Title one</w:t></w:r></w:p>' + p('end of title one', null) +
      '<w:p><w:r><w:t>Columns one</w:t></w:r></w:p>' + p('end of columns one', 'continuous') +
      '<w:p><w:r><w:t>Title two</w:t></w:r></w:p>' + p('end of title two', 'nextPage') +
      '<w:p><w:r><w:t>Columns two</w:t></w:r></w:p><w:sectPr><w:type w:val="continuous"/></w:sectPr></w:body></w:document>';
    const z = new JSZip(); z.file('word/document.xml', doc);
    const pager = await PS.toOffice._wordPager(await z.generateAsync({ type: 'uint8array' }));
    return pager.count;
  });
  h.assert.equal(r, 2, 'two pages, each a title and its columns');
};

cases['Panel: the preview keeps Escape and the focus when Next turns off on the last page'] = async ({ browser, base, h }) => {
  const page = await panel(h, browser, base);
  await page.evaluate(() => { PS.toOffice.state.ocr = false; });
  await page.focus(W + ' [data-act="pto-preview"]');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => /Page 1 of 4/.test((document.querySelector('.pto-pv-where') || {}).textContent || ''), null, { timeout: 60000 });
  await page.focus('.pto-pv [data-act="pto-pv-next"]');
  for (let i = 0; i < 3; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(300); }
  await page.waitForFunction(() => /Page 4 of 4/.test(document.querySelector('.pto-pv-where').textContent));
  const inside = await page.evaluate(() => !!document.activeElement.closest('.pto-pv'));
  h.assert(inside, 'the focus stays in the preview');
  await page.keyboard.press('Escape');
  h.assert.equal(await page.locator('.pto-pv').count(), 0, 'Escape closes');
  h.assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-act')), 'pto-preview', 'the focus goes back to Preview');
};

cases['Panel: an open PDF that was unlocked goes into the batch ZIP'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'desktop');
  page.setDefaultTimeout(60000);
  await page.waitForFunction(() => window.PS && document.body.classList.contains('ps-ready'));
  await page.evaluate(async () => {
    const b = new Uint8Array(await (await fetch('/tests/fixtures/pdf-to-office/locked.pdf')).arrayBuffer());
    PS.addFiles([new File([b], 'locked.pdf', { type: 'application/pdf' })]);
  });
  await page.waitForSelector('#ps-pw');
  await page.fill('#ps-pw', 'open sesame');   /* the fixture's own password (tests/fixtures/pdf-to-office/make-fixtures.js) */
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => PS.S.pages.length > 0 && PS.S.pages[0].docId);
  await page.evaluate(() => { PS.toOfficeJob = 'word'; PS.openPanel('export-office'); });
  await page.waitForSelector(W + '[data-job="word"]', { timeout: 30000 });
  await page.evaluate(async () => {
    const f = new File([new Uint8Array(await (await fetch('/tests/fixtures/pdf-to-office/printed.pdf')).arrayBuffer())], 'printed.pdf', { type: 'application/pdf' });
    PS.toOffice.addFiles([f]);
    PS.toOffice.state.ocr = false;
  });
  await page.waitForSelector(W + ' .pto-file-list');
  const dl = await h.capture(page, () => page.click(W + ' [data-act="pto-go"]'), 90000);
  const names = await page.evaluate(async (b64) => {
    if (!window.JSZip) await LE.lazy('../assets/vendor/jszip.min.js');
    return Object.keys((await JSZip.loadAsync(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)))).files).sort();
  }, dl.buf.toString('base64'));
  h.assert.equal(names.join(), 'locked.docx,printed.docx', 'both PDFs converted: ' + names);
};

module.exports = cases;

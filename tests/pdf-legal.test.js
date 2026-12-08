/* PDF Studio Legal pack (docs/research/ICP-AND-ROADMAP-2026-11.md item 18): Bates numbering job, redaction log,
   exhibits and bundle, PDF/A-2b check and fix, the panels (?panel=bates|redactlog|exhibits|pdfa|compare) and the
   inspector's Legal category. Fixtures are built in the page with pdf-lib (window.__mk). */
'use strict';
const fs = require('fs');
const path = require('path');

const IDS = ['bates', 'redactlog', 'exhibits', 'pdfa', 'compare'];

async function studio(h, browser, base, vp, url) {
  const page = await h.open(browser, base, url || '/pdf-studio/', vp || 'desktop');
  await h.need(page, ['legal', 'security', 'bulk']);
  await page.waitForFunction(() => window.LE && LE.pdfLegal && LE.legalLog && window.PS && PS.legal && LE.pdfSecurity && LE.pdfBulk);
  await page.evaluate(async () => {
    await LE.pdf.ready();
    /* A PDF with `pages` pages, each saying "<tag> page <n>" in Helvetica; rotate: { pageIndex: degrees }. */
    window.__mk = async (tag, pages, o) => {
      o = o || {};
      const doc = await PDFLib.PDFDocument.create();
      const f = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
      for (let i = 0; i < pages; i++) {
        const p = doc.addPage(o.size || [612, 792]);
        p.drawText(tag + ' page ' + (i + 1), { x: 72, y: 700, size: 14, font: f });
        if (o.secret) p.drawText(o.secret + ' ' + (i + 1), { x: 72, y: 600, size: 14, font: f });
        if (o.rotate && o.rotate[i]) p.setRotation(PDFLib.degrees(o.rotate[i]));
      }
      return new Uint8Array(await doc.save());
    };
    window.__texts = async (bytes) => {
      const d = await pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise, out = [];
      for (let i = 1; i <= d.numPages; i++) { const p = await d.getPage(i); const tc = await p.getTextContent(); out.push(tc.items.map((x) => x.str).join(' ').replace(/\s+/g, ' ')); p.cleanup(); }
      d.destroy();
      return out;
    };
    /* Where a string sits as the page is shown: fractions of the visible width and height (0,0 = top left). */
    window.__where = async (bytes, pageNo, needle) => {
      const d = await pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
      const p = await d.getPage(pageNo), vp = p.getViewport({ scale: 1 }), tc = await p.getTextContent();
      const it = tc.items.find((x) => x.str.indexOf(needle) >= 0);
      let r = null;
      if (it) { const pt = vp.convertToViewportPoint(it.transform[4], it.transform[5]); r = { x: pt[0] / vp.width, y: pt[1] / vp.height }; }
      d.destroy();
      return r;
    };
  });
  return page;
}

const cases = {};

cases['bates: numbers extract from every page in sequence across files; restart per file; the index CSV is exact'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const a = await __mk('Alpha', 3, { rotate: { 1: 90 } }), b = await __mk('Beta', 2, { size: [842, 595] });
    const files = [{ name: 'Alpha, "draft".pdf', bytes: a }, { name: 'Beta.pdf', bytes: b }];
    const res = await LE.pdfLegal.bates(files, { prefix: 'ABC', start: 7, digits: 6, position: 'br', font: 'Inter', size: 10 });
    const texts = [];
    for (const f of res.files) texts.push(await __texts(f.bytes));
    const per = await LE.pdfLegal.bates(files, { prefix: 'X-', suffix: '-C', start: 1, digits: 4, continuous: false, position: 'tl' });
    const perTexts = [];
    for (const f of per.files) perTexts.push(await __texts(f.bytes));
    return {
      texts, perTexts, csv: LE.pdfLegal.batesIndexCsv(res), next: res.next,
      ranges: res.files.map((f) => [f.first, f.last, f.pages]), perRanges: per.files.map((f) => [f.first, f.last]),
      br: await __where(res.files[0].bytes, 1, 'ABC000007'), brRot: await __where(res.files[0].bytes, 2, 'ABC000008'), tl: await __where(per.files[1].bytes, 1, 'X-0001-C'),
      custom: await __where((await LE.pdfLegal.bates([files[1]], { prefix: 'Q', position: 'custom', x: 50, y: 50, box: false })).files[0].bytes, 1, 'Q000001'),
      name: LE.pdfLegal.batesName(res.files[0]), label: LE.pdfLegal.batesLabel(42, { prefix: 'P', digits: 3, suffix: 'S' })
    };
  });
  const want = ['ABC000007', 'ABC000008', 'ABC000009', 'ABC000010', 'ABC000011'];
  const flat = [].concat(...r.texts);
  h.assert.equal(flat.length, 5, 'five pages in all');
  flat.forEach((t, i) => h.assert(t.indexOf(want[i]) >= 0, 'page ' + (i + 1) + ' reads ' + want[i] + ': ' + t));
  flat.forEach((t, i) => want.forEach((w, k) => { if (k !== i) h.assert(t.indexOf(w) < 0, 'page ' + (i + 1) + ' has only its own number'); }));
  h.assert(r.texts[0][0].indexOf('Alpha page 1') >= 0, 'the page content is kept');
  h.assert.equal(JSON.stringify(r.ranges), JSON.stringify([['ABC000007', 'ABC000009', 3], ['ABC000010', 'ABC000011', 2]]), 'continuous ranges');
  h.assert.equal(r.next, 12, 'next number');
  h.assert.equal(JSON.stringify(r.perRanges), JSON.stringify([['X-0001-C', 'X-0003-C'], ['X-0001-C', 'X-0002-C']]), 'per-file restart with suffix');
  h.assert(r.perTexts[1][1].indexOf('X-0002-C') >= 0, 'restarted numbering reads back');
  h.assert.equal(r.csv, '﻿File,First Bates,Last Bates,Pages\r\n"Alpha, ""draft"".pdf",ABC000007,ABC000009,3\r\nBeta.pdf,ABC000010,ABC000011,2\r\n', 'index CSV (BOM, CRLF, quoting)');
  h.assert(r.br && r.br.x > 0.7 && r.br.y > 0.9, 'bottom right on an upright page: ' + JSON.stringify(r.br));
  h.assert(r.brRot && r.brRot.x > 0.6 && r.brRot.y > 0.9, 'bottom right as shown on a turned page: ' + JSON.stringify(r.brRot));
  h.assert(r.tl && r.tl.x < 0.2 && r.tl.y < 0.1, 'top left: ' + JSON.stringify(r.tl));
  h.assert(r.custom && Math.abs(r.custom.x - 0.5) < 0.06 && Math.abs(r.custom.y - 0.5) < 0.06, 'custom position at the centre: ' + JSON.stringify(r.custom));
  h.assert.equal(r.name, 'Alpha, "draft" ABC000007-ABC000009.pdf', 'output name carries the range');
  h.assert.equal(r.label, 'P042S', 'label format');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['bates panel: ?panel=bates opens it; files added; preview drawn; numbering downloads a PDF with the numbers'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop', '/pdf-studio/?panel=bates');
  await page.waitForSelector('.ps-pane[data-pane="bates"] .lg-pane, .ps-pane[data-pane="bates"].lg-pane', { timeout: 15000 });
  const one = await page.evaluate(async () => Array.from(await __mk('Gamma', 2)));
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('.ps-pane[data-pane="bates"] [data-lg-add]')]);
  await chooser.setFiles([{ name: 'Gamma.pdf', mimeType: 'application/pdf', buffer: Buffer.from(one) }]);
  await page.waitForSelector('.ps-pane[data-pane="bates"] .lg-file');
  await page.fill('.ps-pane[data-pane="bates"] [data-lg-b="prefix"]', 'SMITH');
  await page.waitForSelector('.ps-pane[data-pane="bates"] .lg-stage canvas', { timeout: 15000 });
  h.assert((await page.textContent('.ps-pane[data-pane="bates"] .lg-sample')).indexOf('SMITH000001') === 0, 'sample shows the format');
  const dl = await h.capture(page, () => page.click('.ps-pane[data-pane="bates"] [data-lg-run="bates"]'));
  h.assert.equal(dl.name, 'Gamma SMITH000001-SMITH000002.pdf', 'download name');
  const texts = await page.evaluate(async (b) => __texts(new Uint8Array(b)), Array.from(dl.buf));
  h.assert(texts[0].indexOf('SMITH000001') >= 0 && texts[1].indexOf('SMITH000002') >= 0, 'numbers in the download: ' + texts.join(' | '));
  await page.waitForSelector('.ps-pane[data-pane="bates"] [data-lg-csv]');
  const csv = await h.capture(page, () => page.click('.ps-pane[data-pane="bates"] [data-lg-csv]'));
  h.assert.equal(csv.buf.toString('utf8'), '﻿File,First Bates,Last Bates,Pages\r\nGamma.pdf,SMITH000001,SMITH000002,2\r\n', 'index from the panel');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['redaction log: entries match the redactions applied in Protect (page, area, verified); CSV and PDF table'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(async () => { const b = await __mk('Memo', 2, { secret: 'SECRET-ACCOUNT-0042' }); await PS.addFiles([new File([b], 'Memo.pdf', { type: 'application/pdf' })]); });
  await page.waitForFunction(() => PS.S.pages.length === 2);
  const marks = await page.evaluate(() => {
    const u = PS.S.pages.map((r) => r.uid);
    const a = PS.security.addMark(u[0], { x: 70, y: 176, w: 260, h: 24, source: 'draw' });
    const b = PS.security.addMark(u[1], { x: 70, y: 176, w: 260, h: 24, source: 'find', kind: 'card' });
    const c = PS.security.addMark(u[1], { x: 400, y: 40, w: 100, h: 30, source: 'draw' });
    LE.legalLog.setMeta(a, { reason: 'AC', note: 'Advice to client' });
    LE.legalLog.setMeta(c, { reason: 'WP' });
    return [a, b, c];
  });
  /* Pending boxes show in the panel before anything is applied. */
  await page.evaluate(() => PS.openPanel('redactlog'));
  await page.waitForSelector('.ps-pane[data-pane="redactlog"] .lg-entry');
  h.assert.equal(await page.$$eval('.ps-pane[data-pane="redactlog"] .lg-entry', (n) => n.length), 3, 'three boxes listed');
  h.assert(await page.$('.ps-pane[data-pane="redactlog"] .lg-card-warn'), 'says they are not applied yet');
  h.assert.equal(await page.$eval('[data-lg-export="csv"]', (b) => b.disabled), true, 'nothing to export before applying');
  h.assert.equal(await page.$eval('[data-lg-reason="' + marks[1] + '"]', (s) => s.value), 'FIN', 'a found card number defaults to Financial account');
  /* Apply through Protect's own button and confirmation, as a person would. */
  await page.evaluate(() => { PS.openPanel('security'); PS.security.go('redact'); });
  await page.click('[data-sec-run="redact"]');
  await page.click('#ps-dialog .ps-dlg-foot button[type="submit"]');
  await page.waitForSelector('[data-verified]', { timeout: 60000 });
  const r = await page.evaluate(async () => {
    const snap = LE.legalLog.snapshot();
    snap.header.preparedBy = 'R. Alvarez'; snap.header.date = '18 November 2026';
    const pdf = await LE.pdfLegal.log.pdf(snap);
    return { snap, csv: LE.pdfLegal.log.csv(snap), text: (await __texts(pdf)).join(' '), verified: document.querySelector('[data-verified]').getAttribute('data-verified'), redacted: (await __texts(PS.security.results.redact.bytes)).join(' ') };
  });
  h.assert.equal(r.verified, 'true', 'Protect verified the redaction');
  h.assert(r.redacted.indexOf('SECRET-ACCOUNT') < 0, 'the text under the boxes is gone');
  const e = r.snap.entries;
  h.assert.equal(e.length, 3, 'one log entry per box');
  h.assert.equal(JSON.stringify(e.map((x) => x.id).sort()), JSON.stringify(marks.slice().sort()), 'entries are the boxes');
  h.assert.equal(JSON.stringify(e.map((x) => x.page)), JSON.stringify([1, 2, 2]), 'pages');
  h.assert.equal(JSON.stringify(e[0].area), JSON.stringify({ x: 70, y: 176, w: 260, h: 24 }), 'area of the first box');
  h.assert(e.every((x) => x.status === 'applied' && x.verified === true && /image|deleted/.test(x.method)), 'applied and verified: ' + JSON.stringify(e.map((x) => [x.status, x.verified, x.method])));
  /* In page order, then top to bottom: on page 2 the box near the top (WP) comes before the one lower down (FIN). */
  h.assert.equal(JSON.stringify(e.map((x) => x.reason)), JSON.stringify(['AC', 'WP', 'FIN']), 'reasons');
  const lines = r.csv.replace(/^﻿/, '').trim().split('\r\n');
  h.assert.equal(lines.length, 4, 'header and three rows');
  h.assert(/^#,Page,Location,/.test(lines[0]), 'CSV header');
  h.assert(lines[1].indexOf('1,1,top left,"x 70, y 176, 260 × 24 pt",AC,Attorney-client privilege,Advice to client') === 0, 'first row: ' + lines[1]);
  h.assert(lines[2].indexOf('WP,Attorney work product') > 0 && lines[2].indexOf('top right') > 0, 'second row: ' + lines[2]);
  h.assert(lines[3].indexOf('FIN,Financial account') > 0 && lines[3].indexOf('Yes,R. Alvarez,18 November 2026') > 0, 'third row: ' + lines[3]);
  h.assert(r.csv.indexOf('SECRET') < 0 && r.text.indexOf('SECRET') < 0, 'the log never holds the removed text');
  ['Redaction log', 'R. Alvarez', 'Attorney-client privilege', 'Attorney work product', 'Financial account', 'Advice to client', 'verified', 'Page 1 of 1'].forEach((w) => h.assert(r.text.indexOf(w) >= 0, 'PDF log has "' + w + '"'));
  /* The Redact tool in Edit is burned in at save: the save report's redacted pages are logged too. */
  const edit = await page.evaluate(() => {
    const ref = PS.S.pages[0];
    const had = ref.scene;
    ref.scene = { width: 612, height: 792, layers: [{ id: 'red-edit-1', type: 'shape', name: 'Redaction', redact: true, x: 20, y: 30, w: 40, h: 12 }] };
    PS.onSaved({ report: { redactedPages: [0] } });
    ref.scene = had;
    return LE.legalLog.entries.find((x) => x.id === 'red-edit-1');
  });
  h.assert(edit && edit.page === 1 && /saved/.test(edit.method), 'Edit redactions are logged at save: ' + JSON.stringify(edit));
  /* The panel shows them as applied, and exports. */
  await page.evaluate(() => PS.openPanel('redactlog'));
  await page.waitForSelector('.ps-pane[data-pane="redactlog"] .lg-entry.is-applied');
  const csv = await h.capture(page, () => page.click('[data-lg-export="csv"]'));
  h.assert(/^Redaction log - Memo\.csv$/.test(csv.name), 'CSV name: ' + csv.name);
  h.assert.noErrors(page, [/Warning|Invalid|Indexing/i]);
  await page.context().close();
};

cases['exhibits: the bundle has an index with the right page numbers, links and bookmarks; slip-sheets and stamps'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const items = [{ name: 'Lease.pdf', bytes: await __mk('Lease', 2), title: 'Commercial lease, 2024' }, { name: 'Letter.pdf', bytes: await __mk('Letter', 1), title: 'Notice letter' }, { name: 'Invoices.pdf', bytes: await __mk('Invoices', 3, { rotate: { 0: 90 } }), title: 'Unpaid invoices' }];
    const plan = { items, scheme: 'letters', start: 'C', party: 'plaintiff', caseNo: '2:26-cv-01234', caption: 'Northwind Capital v. Maison Ardent', date: 'November 18, 2026', color: 'yellow', stamp: 'first', position: 'br', slips: true, toc: true, title: 'Index of Exhibits', paper: 'letter' };
    const res = await LE.pdfLegal.exhibits(plan);
    const bytes = res.bytes, texts = await __texts(bytes);
    const d = await pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
    const outline = [];
    for (const o of (await d.getOutline()) || []) { let dest = o.dest; if (typeof dest === 'string') dest = await d.getDestination(dest); outline.push([o.title, (await d.getPageIndex(dest[0])) + 1]); }
    const links = [];
    for (const a of await (await d.getPage(1)).getAnnotations()) if (a.subtype === 'Link' && a.dest) links.push((await d.getPageIndex(a.dest[0])) + 1);
    const n = d.numPages; d.destroy();
    const sep = await LE.pdfLegal.exhibits(Object.assign({}, plan, { mode: 'separate', stamp: 'every' }));
    const sepTexts = await __texts(sep.files[2].bytes);
    const bat = await LE.pdfLegal.exhibits(Object.assign({}, plan, { bates: { prefix: 'NW', start: 1, digits: 5 } }));
    const batTexts = await __texts(bat.bytes);
    return { toc: res.report.toc, n, texts, outline, links, sep: sep.files.map((f) => f.name), sepTexts, batToc: bat.report.toc, batTexts, nums: [0, 25, 26, 27].map((i) => LE.pdfLegal.exhibitLabel(i, { scheme: 'letters', start: 'A' })) };
  });
  h.assert.equal(r.n, 10, 'index + 3 slips + 6 pages');
  h.assert.equal(JSON.stringify(r.toc.map((x) => [x.exhibit, x.page, x.pages])), JSON.stringify([['C', 2, 3], ['D', 5, 2], ['E', 7, 4]]), 'index rows: exhibit, page, pages');
  h.assert.equal(JSON.stringify(r.outline), JSON.stringify([['Index of Exhibits', 1], ['Exhibit C: Commercial lease, 2024', 2], ['Exhibit D: Notice letter', 5], ['Exhibit E: Unpaid invoices', 7]]), 'bookmarks point at the index and each slip-sheet');
  h.assert.equal(JSON.stringify(r.links), JSON.stringify([2, 5, 7]), 'index lines link to their exhibits');
  const toc = r.texts[0];
  ['Index of Exhibits', 'Northwind Capital v. Maison Ardent', '2:26-cv-01234', 'Commercial lease, 2024', 'Notice letter', 'Unpaid invoices'].forEach((w) => h.assert(toc.indexOf(w) >= 0, 'index has "' + w + '": ' + toc));
  h.assert(/C Commercial lease, 2024 2\b/.test(toc) && /D Notice letter 5\b/.test(toc) && /E Unpaid invoices 7\b/.test(toc), 'each row reads label, description, page: ' + toc);
  h.assert(/PLAINTIFF'S/.test(r.texts[1]) && /EXHIBIT/.test(r.texts[1]) && /\bC\b/.test(r.texts[1]) && /Commercial lease/.test(r.texts[1]), 'slip-sheet for C: ' + r.texts[1]);
  h.assert(/Lease page 1/.test(r.texts[2]) && /PLAINTIFF'S EXHIBIT/.test(r.texts[2]) && /Case No\. 2:26-cv-01234/.test(r.texts[2]), 'first page of C is stamped: ' + r.texts[2]);
  h.assert(/Lease page 2/.test(r.texts[3]) && !/EXHIBIT/.test(r.texts[3]), 'stamp on the first page only');
  h.assert(/Invoices page 1/.test(r.texts[7]) && /EXHIBIT/.test(r.texts[7]), 'stamp on a turned page');
  h.assert.equal(JSON.stringify(r.sep), JSON.stringify(['Exhibit C - Lease.pdf', 'Exhibit D - Letter.pdf', 'Exhibit E - Invoices.pdf']), 'separate files');
  h.assert(r.sepTexts.length === 4 && r.sepTexts.slice(1).every((t) => /EXHIBIT/.test(t)), 'every page stamped in separate mode');
  h.assert(r.batTexts[1].indexOf('NW00001') >= 0 && r.batTexts[9].indexOf('NW00009') >= 0 && r.batTexts[0].indexOf('NW0') < 0, 'bundle Bates after the index');
  h.assert.equal(JSON.stringify(r.batToc.map((x) => [x.batesFirst, x.batesLast])), JSON.stringify([['NW00001', 'NW00003'], ['NW00004', 'NW00005'], ['NW00006', 'NW00009']]), 'Bates ranges per exhibit');
  h.assert.equal(JSON.stringify(r.nums), JSON.stringify(['A', 'Z', 'AA', 'AB']), 'labels after Z');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['pdfa: the report flags known issues on fixtures; the fix adds XMP, an sRGB output intent and an ID and embeds fonts by re-rendering'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    /* Fixture 1: built-in (not embedded) font, JavaScript on open, see-through fill, no XMP, no output intent. */
    const doc = await PDFLib.PDFDocument.create();
    const f = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
    const p = doc.addPage([612, 792]);
    p.drawText('Filing text', { x: 72, y: 700, size: 14, font: f });
    p.drawRectangle({ x: 72, y: 500, width: 200, height: 80, color: PDFLib.rgb(1, 0, 0), opacity: 0.5 });
    doc.addPage([612, 792]);
    const js = doc.context.obj({ Type: 'Action', S: 'JavaScript', JS: PDFLib.PDFString.of('app.alert(1)') });
    doc.catalog.set(PDFLib.PDFName.of('OpenAction'), doc.context.register(js));
    const bad = new Uint8Array(await doc.save());
    const before = await LE.pdfLegal.pdfa.check(bad);
    const fixed = await LE.pdfLegal.pdfa.fix(bad);
    const after = await LE.pdfLegal.pdfa.check(fixed);
    /* Read the fixed file's catalogue back. */
    const L = await PDFLib.PDFDocument.load(fixed, { updateMetadata: false });
    const ctx = L.context, cat = L.catalog, N = (n) => PDFLib.PDFName.of(n);
    const meta = ctx.lookup(cat.get(N('Metadata')));
    const xmp = new TextDecoder().decode(meta.getContents());
    const oi = ctx.lookup(ctx.lookup(cat.get(N('OutputIntents'))).get(0));
    const prof = ctx.lookup(oi.get(N('DestOutputProfile')));
    const icc = PDFLib.decodePDFRawStream(prof).decode();
    const iccRaw = LE.pdfLegal.pdfa.icc();
    const fixedTexts = await __texts(fixed);
    /* Fixture 2: embedded library font: nothing to re-render, text stays selectable. */
    const d2 = await PDFLib.PDFDocument.create();
    const f2 = await LE.pdf.embedFont(d2, 'Inter', 400, false, { warnings: [] });
    d2.addPage([612, 792]).drawText('Embedded words', { x: 72, y: 700, size: 14, font: f2 });
    const good = new Uint8Array(await d2.save());
    const goodCheck = await LE.pdfLegal.pdfa.check(good);
    const goodFixed = await LE.pdfLegal.pdfa.fix(good);
    /* Fixture 3: password-protected. */
    const locked = await LE.pdfBulk.protect(good, { userPassword: 'pw-1234', ownerPassword: 'pw-5678' });
    const lockedCheck = await LE.pdfLegal.pdfa.check(locked);
    const sev = (c) => Object.fromEntries(c.items.map((x) => [x.id, x.severity]));
    return {
      before: sev(before), beforeFonts: before.items.find((x) => x.id === 'fonts'), beforeOk: before.ok, after: sev(after), afterOk: after.ok, fixedReport: { fixed: fixed.report.fixed, rerendered: fixed.report.rerendered },
      xmp, metaFilter: !!meta.dict.get(N('Filter')), metaType: String(meta.dict.get(N('Subtype'))), oiS: String(oi.get(N('S'))), oiCond: oi.get(N('OutputConditionIdentifier')).decodeText(), profN: prof.dict.get(N('N')).asNumber(),
      iccSame: icc.length === iccRaw.length && icc.every((b, i) => b === iccRaw[i]), iccHead: { size: (icc[0] << 24 | icc[1] << 16 | icc[2] << 8 | icc[3]) >>> 0, len: icc.length, acsp: String.fromCharCode(icc[36], icc[37], icc[38], icc[39]), cs: String.fromCharCode(icc[16], icc[17], icc[18], icc[19]), cls: String.fromCharCode(icc[12], icc[13], icc[14], icc[15]), ver: icc[8], tags: icc[128] << 24 | icc[129] << 16 | icc[130] << 8 | icc[131] },
      hasId: !!ctx.trailerInfo.ID, openAction: !!cat.get(N('OpenAction')), fixedTexts, producer: L.getProducer(),
      good: sev(goodCheck), goodRerendered: goodFixed.report.rerendered, goodAfterOk: goodFixed.report.after.ok, goodText: (await __texts(goodFixed)).join(' '),
      locked: sev(lockedCheck), lockedOk: lockedCheck.ok
    };
  });
  ['fonts', 'javascript', 'xmp', 'outputIntent', 'id'].forEach((k) => h.assert.equal(r.before[k], 'blocker', 'before: ' + k + ' is flagged'));
  h.assert.equal(r.before.transparency, 'warning', 'transparency is a warning without an output intent');
  h.assert(r.beforeFonts.fonts.indexOf('Helvetica') >= 0 && JSON.stringify(r.beforeFonts.pages) === '[0]', 'names the font and its page: ' + JSON.stringify(r.beforeFonts));
  h.assert.equal(r.beforeOk, false, 'not PDF/A before');
  h.assert(r.afterOk, 'no blockers after the fix: ' + JSON.stringify(r.after));
  ['fonts', 'javascript', 'xmp', 'outputIntent', 'id', 'transparency'].forEach((k) => h.assert.equal(r.after[k], 'pass', 'after: ' + k));
  h.assert.equal(JSON.stringify(r.fixedReport.rerendered), '[0]', 'only the page with the built-in font was redrawn');
  h.assert(/<pdfaid:part>2<\/pdfaid:part>/.test(r.xmp) && /<pdfaid:conformance>B<\/pdfaid:conformance>/.test(r.xmp) && /<pdf:Producer>JustEdit<\/pdf:Producer>/.test(r.xmp) && /<\?xpacket end="w"\?>$/.test(r.xmp), 'XMP names PDF/A-2b');
  h.assert(!r.metaFilter && r.metaType === '/XML', 'metadata stream is uncompressed XML');
  h.assert(r.oiS === '/GTS_PDFA1' && r.oiCond === 'sRGB IEC61966-2.1' && r.profN === 3, 'sRGB output intent: ' + [r.oiS, r.oiCond, r.profN]);
  h.assert(r.iccSame, 'the embedded profile is the built one');
  h.assert(r.iccHead.size === r.iccHead.len && r.iccHead.acsp === 'acsp' && r.iccHead.cs === 'RGB ' && r.iccHead.cls === 'mntr' && r.iccHead.ver === 2 && r.iccHead.tags === 9, 'ICC header: ' + JSON.stringify(r.iccHead));
  h.assert(r.hasId && !r.openAction && r.producer === 'JustEdit', 'ID added, script removed, producer matches the XMP');
  h.assert.equal(r.fixedTexts.length, 2, 'pages kept');
  h.assert.equal(r.good.fonts, 'pass', 'embedded fonts pass');
  h.assert(r.goodRerendered.length === 0 && r.goodAfterOk && /Embedded words/.test(r.goodText), 'nothing redrawn when fonts are embedded; text stays selectable');
  h.assert(r.locked.encryption === 'blocker' && !r.lockedOk, 'encryption is flagged: ' + JSON.stringify(r.locked));
  h.assert.noErrors(page);
  await page.context().close();
};

cases['panels: every Legal panel opens by ?panel=; Legal category cards in the inspector; help for every option; phones fit'] = async ({ browser, base, h }) => {
  const help = JSON.parse(fs.readFileSync(path.join(h.ROOT, 'assets/data/help/legal.json'), 'utf8'));
  h.assert(JSON.parse(fs.readFileSync(path.join(h.ROOT, 'assets/data/help/index.json'), 'utf8')).files.indexOf('legal.json') >= 0, 'legal.json is listed');
  const bad = Object.keys(help).filter((k) => !help[k].title || !help[k].short || !help[k].long);
  h.assert(!bad.length, 'help entries need title, short and long: ' + bad.join(', '));
  for (const id of IDS) {
    const page = await h.open(browser, base, '/pdf-studio/?panel=' + id, 'desktop');
    await page.waitForSelector('.ps-pane[data-pane="' + id + '"].lg-pane', { timeout: 20000 });
    const r = await page.evaluate((id) => {
      const pane = document.querySelector('.ps-pane[data-pane="' + id + '"]');
      return { ids: [...pane.querySelectorAll('[data-le-help]')].map((n) => n.getAttribute('data-le-help')), on: pane.querySelector('.lg-tab[aria-current="page"]').getAttribute('data-lg-go'), title: PS.S.panel };
    }, id);
    h.assert.equal(r.on, id, id + ': its tab is current');
    const missing = r.ids.filter((k) => !help[k]);
    h.assert(!missing.length, id + ': help missing for ' + missing.join(', '));
    h.assert(r.ids.length >= (id === 'compare' ? 2 : 4), id + ': options carry help ids (' + r.ids.length + ')');
    h.assert.noErrors(page);
    await page.context().close();
  }
  /* The inspector's Legal category, with a document open. */
  const page = await studio(h, browser, base);
  await page.evaluate(async () => { await PS.addFiles([new File([await __mk('Doc', 1)], 'Doc.pdf', { type: 'application/pdf' })]); });
  await page.waitForFunction(() => PS.inspector && PS.inspector.cards('legal').length === 5, null, { timeout: 20000 });
  const ins = await page.evaluate(() => ({ cats: PS.inspector.cats(), cards: PS.inspector.cards('legal'), found: PS.inspector.search('bates').slice(0, 3) }));
  h.assert(ins.cats.indexOf('legal') >= 0, 'Legal category');
  h.assert.equal(JSON.stringify(ins.cards), JSON.stringify(['legal-bates', 'legal-exhibits', 'legal-redactlog', 'legal-pdfa', 'legal-compare']), 'Legal cards');
  h.assert(ins.found.indexOf('legal-bates') >= 0, 'search finds the Bates job: ' + ins.found);
  ['pdf.cat.legal'].concat(ins.cards.map((c) => 'pdf.insp.' + c)).forEach((k) => h.assert(help[k], 'help for ' + k));
  await page.evaluate(() => { PS.inspector.search(''); PS.inspector.run('legal-exhibits'); });
  await page.waitForSelector('.ps-pane[data-pane="exhibits"] .lg-file', { timeout: 15000 });
  h.assert.equal(await page.$eval('.ps-pane[data-pane="exhibits"] .lg-badge', (n) => n.textContent), 'A', 'the open document becomes Exhibit A');
  await page.waitForSelector('.ps-pane[data-pane="exhibits"] .lg-stage canvas', { timeout: 15000 });
  /* Compare opens the Office kit's compare job. */
  await page.evaluate(() => PS.inspector.run('legal-compare'));
  await page.waitForFunction(() => document.body.classList.contains('po-open') && document.querySelector('[data-job="compare"]:not([hidden]) #po-work-title, #po-work-title') && /Compare/i.test(document.querySelector('#po-work-title').textContent), null, { timeout: 20000 });
  h.assert.noErrors(page, [/Warning|Invalid|Indexing/i]);
  await page.context().close();
  /* Phones: no sideways scroll in any panel. */
  for (const id of ['bates', 'exhibits', 'pdfa', 'redactlog']) {
    const ph = await h.open(browser, base, '/pdf-studio/?panel=' + id, 'phone');
    if (id === 'redactlog') {
      await h.need(ph, ['legal']);
      await ph.evaluate(async () => { await LE.pdf.ready(); const d = await PDFLib.PDFDocument.create(); d.addPage([612, 792]); await PS.addFiles([new File([await d.save()], 'P.pdf', { type: 'application/pdf' })]); });
    }
    await ph.waitForSelector('.ps-pane[data-pane="' + id + '"].lg-pane', { timeout: 20000 });
    await ph.waitForTimeout(300);
    h.assert(await h.noOverflow(ph), id + ': no sideways scroll at phone width');
    const wide = await ph.evaluate((id) => [...document.querySelectorAll('.ps-pane[data-pane="' + id + '"] *')].filter((n) => n.getBoundingClientRect().right > innerWidth + 1 && n.offsetParent !== null && !n.closest('.lg-nav, .lg-table-wrap')).map((n) => n.className).slice(0, 5), id);
    h.assert(!wide.length, id + ': nothing wider than the phone: ' + wide.join(' | '));
    h.assert.noErrors(ph);
    await ph.context().close();
  }
};

module.exports = cases;

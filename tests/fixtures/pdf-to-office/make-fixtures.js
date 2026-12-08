/* Builds the PDF to Word / Excel / PowerPoint fixture for tests/pdf-to-office.test.js with the vendored pdf-lib, inside Chromium.
   report.pdf, four Letter pages:
     1. a title, a heading, wrapped paragraphs, mixed bold/italic/colour, a bullet list, a numbered list, a link, a picture
     2. a heading, a ruled table with merged header cells (money, dates), a paragraph, a borderless table (quantities, %)
     3. a full-width heading over two columns of prose (left column first in reading order)
     4. a scan: one picture, no text
   locked.pdf: page 1 alone, protected with the password "open sesame" (the studio's own AES-256 protect).
   Usage: node tests/fixtures/pdf-to-office/make-fixtures.js */
'use strict';
const fs = require('fs');
const path = require('path');
const h = require('../../lib/harness');

const OUT = __dirname;

(async () => {
  const { server, base } = await h.serve();
  const browser = await h.chromium.launch();
  const page = await h.open(browser, base, '/pdf-studio/');
  await h.need(page, ['bulk']);
  const out = await page.evaluate(async () => {
    await LE.pdf.ready();
    const { PDFDocument, StandardFonts, rgb, PDFName, PDFString } = window.PDFLib;
    const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
    const doc = await PDFDocument.create();
    doc.setTitle('Quarterly field report');
    const F = { r: await doc.embedFont(StandardFonts.Helvetica), b: await doc.embedFont(StandardFonts.HelveticaBold), i: await doc.embedFont(StandardFonts.HelveticaOblique), t: await doc.embedFont(StandardFonts.TimesRoman) };
    const L = 72, R = 540;
    /* wraps text into lines that fit width at size; returns the lines */
    function wrap(text, font, size, width) {
      const words = text.split(' '), lines = [];
      let cur = '';
      words.forEach((w) => { const t = cur ? cur + ' ' + w : w; if (font.widthOfTextAtSize(t, size) > width && cur) { lines.push(cur); cur = w; } else cur = t; });
      if (cur) lines.push(cur);
      return lines;
    }
    function para(p, text, x, y, width, o) {
      o = o || {};
      const size = o.size || 11, lead = o.lead || 14.5, font = o.font || F.r;
      wrap(text, font, size, width).forEach((ln, i) => { p.drawText(ln, { x, y: y - i * lead, size, font, color: o.color }); y -= 0; });
      return y - wrap(text, font, size, width).length * lead;
    }

    /* ---------- page 1 ---------- */
    let p = doc.addPage([612, 792]);
    p.drawText('Quarterly Field Report', { x: L, y: 720, size: 24, font: F.b, color: rgb(0.1, 0.2, 0.45) });
    p.drawText('Summary', { x: L, y: 684, size: 15, font: F.b });
    let y = para(p, 'This report brings together the visits our teams made between January and March. It covers the sites we reached, what we found and the work that is still open, so that the next quarter can start from a clear picture.', L, 662, R - L);
    y = para(p, 'Most sites were in good order. A few needed repairs that could not wait, and those are listed in the tables on the next page together with what each one cost.', L, y - 8, R - L);
    /* mixed styles on one line */
    y -= 8;
    p.drawText('Status: ', { x: L, y, size: 11, font: F.r });
    p.drawText('on track', { x: L + F.r.widthOfTextAtSize('Status: ', 11), y, size: 11, font: F.b, color: rgb(0.05, 0.55, 0.2) });
    p.drawText(' for the whole region.', { x: L + F.r.widthOfTextAtSize('Status: ', 11) + F.b.widthOfTextAtSize('on track', 11), y, size: 11, font: F.r });
    y -= 22;
    p.drawText('Written by the field team, reviewed in April.', { x: L, y, size: 11, font: F.i });
    y -= 30;
    p.drawText('Next steps', { x: L, y, size: 15, font: F.b });
    y -= 22;
    ['Book the repair crews for the northern sites', 'Order replacement parts before the end of May', 'Share the findings with every regional lead'].forEach((t) => {
      p.drawText('•', { x: L + 8, y, size: 11, font: F.r });
      p.drawText(t, { x: L + 22, y, size: 11, font: F.r });
      y -= 16;
    });
    y -= 8;
    ['Confirm the budget with finance', 'Schedule the second round of visits', 'Publish the summary for the board'].forEach((t, i) => {
      p.drawText((i + 1) + '.', { x: L + 8, y, size: 11, font: F.r });
      p.drawText(t, { x: L + 24, y, size: 11, font: F.r });
      y -= 16;
    });
    y -= 10;
    const linkText = 'https://example.com/field-report';
    p.drawText('Full details: ', { x: L, y, size: 11, font: F.r });
    const lx = L + F.r.widthOfTextAtSize('Full details: ', 11), lw = F.r.widthOfTextAtSize(linkText, 11);
    p.drawText(linkText, { x: lx, y, size: 11, font: F.r, color: rgb(0.02, 0.35, 0.75) });
    const annot = doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [lx, y - 3, lx + lw, y + 11], Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: PDFString.of(linkText) } });
    p.node.set(PDFName.of('Annots'), doc.context.obj([doc.context.register(annot)]));
    /* a picture in the flow */
    const c = document.createElement('canvas'); c.width = 480; c.height = 240;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 480, 240); g.addColorStop(0, '#2a6fdb'); g.addColorStop(1, '#f0a030');
    x.fillStyle = g; x.fillRect(0, 0, 480, 240);
    x.fillStyle = '#ffffff'; x.beginPath(); x.arc(120, 120, 70, 0, Math.PI * 2); x.fill();
    for (let i = 0; i < 400; i++) { x.fillStyle = 'rgba(' + (i * 7 % 255) + ',' + (i * 13 % 255) + ',' + (i * 3 % 255) + ',0.5)'; x.fillRect((i * 37) % 480, (i * 53) % 240, 6, 6); }
    const jpg = await doc.embedJpg(await (await fetch(c.toDataURL('image/jpeg', 0.9))).arrayBuffer());
    p.drawImage(jpg, { x: 186, y: y - 150 - 24, width: 240, height: 120 });
    p.drawText('Page 1', { x: 290, y: 36, size: 9, font: F.r });

    /* ---------- page 2: a ruled table with merged header cells, a borderless table ---------- */
    p = doc.addPage([612, 792]);
    p.drawText('Regional results', { x: L, y: 720, size: 15, font: F.b });
    y = para(p, 'Spend by region for the first two quarters, and when each figure was last updated.', L, 696, R - L);
    const xs = [L, 180, 260, 340, 440, R];
    const top = y - 6, rh = 20;
    const ys = [top, top - rh, top - 2 * rh]; /* two header rows */
    const body = [['North', '1,250.50', '1,310.00', '$2,560.50', '15/03/2025'], ['South', '980.00', '1,045.25', '$2,025.25', '28/02/2025'], ['East', '1,105.75', '990.40', '$2,096.15', '31/03/2025'], ['West', '870.10', '1,120.00', '$1,990.10', '14/01/2025']];
    body.forEach((_, i) => ys.push(top - (3 + i) * rh));
    const grey = rgb(0.35, 0.35, 0.35);
    p.drawRectangle({ x: L, y: ys[2], width: R - L, height: 2 * rh, color: rgb(0.9, 0.92, 0.96) });
    const H = (yy, x0, x1) => p.drawLine({ start: { x: x0, y: yy }, end: { x: x1, y: yy }, thickness: 0.8, color: grey });
    const V = (xx, y0, y1) => p.drawLine({ start: { x: xx, y: y0 }, end: { x: xx, y: y1 }, thickness: 0.8, color: grey });
    H(ys[0], L, R); H(ys[1], xs[1], xs[3]); /* the line under "2025" only spans its two columns */
    for (let i = 2; i < ys.length; i++) H(ys[i], L, R);
    V(xs[0], ys[0], ys[ys.length - 1]); V(xs[5], ys[0], ys[ys.length - 1]);
    V(xs[1], ys[0], ys[ys.length - 1]); V(xs[3], ys[0], ys[ys.length - 1]); V(xs[4], ys[0], ys[ys.length - 1]);
    V(xs[2], ys[1], ys[ys.length - 1]); /* Q1 | Q2 split starts under "2025" */
    const cellText = (t, ci, yTop, hgt, font) => p.drawText(t, { x: xs[ci] + 6, y: yTop - hgt / 2 - 3.5, size: 10, font: font || F.r });
    cellText('Region', 0, ys[0], 2 * rh, F.b);
    p.drawText('2025', { x: (xs[1] + xs[3]) / 2 - F.b.widthOfTextAtSize('2025', 10) / 2, y: ys[0] - rh / 2 - 3.5, size: 10, font: F.b });
    cellText('Total', 3, ys[0], 2 * rh, F.b); cellText('Updated', 4, ys[0], 2 * rh, F.b);
    cellText('Q1', 1, ys[1], rh, F.b); cellText('Q2', 2, ys[1], rh, F.b);
    body.forEach((row, ri) => row.forEach((v, ci) => cellText(v, ci, ys[2 + ri], rh)));
    y = ys[ys.length - 1] - 26;
    y = para(p, 'Totals include parts and labour. The table below lists the parts we ordered most often.', L, y, R - L);
    y -= 14;
    const cols = [L, 250, 330, 420];
    const rows2 = [['Part', 'Qty', 'Unit price', 'Discount'], ['Valve kit', '12', '45.00', '10%'], ['Pressure gauge', '30', '12.50', '5%'], ['Seal set', '120', '3.20', '0%'], ['Control board', '4', '210.00', '12.5%']];
    rows2.forEach((row, ri) => { row.forEach((v, ci) => p.drawText(v, { x: cols[ci], y, size: 10, font: ri === 0 ? F.b : F.r })); y -= 16; });
    p.drawText('Page 2', { x: 290, y: 36, size: 9, font: F.r });

    /* ---------- page 3: two columns ---------- */
    p = doc.addPage([612, 792]);
    p.drawText('Notes from the field', { x: L, y: 720, size: 15, font: F.b });
    const colW = 222, gut = 24;
    const left = 'Alpha notes begin here. The northern sites were visited first because the roads were open early in the year. Crews found worn valves and two damaged gauges, and replaced them on the spot. Alpha notes end here.';
    const right = 'Omega notes begin here. The southern sites waited until March, when the weather cleared. Most of the work there was routine, and the teams finished a week ahead of the plan. Omega notes end here.';
    para(p, left, L, 694, colW, { font: F.t, size: 11, lead: 14 });
    para(p, right, L + colW + gut, 694, colW, { font: F.t, size: 11, lead: 14 });
    p.drawText('Page 3', { x: 290, y: 36, size: 9, font: F.r });

    /* ---------- page 4: a scan (a picture only) ---------- */
    p = doc.addPage([612, 792]);
    const s = document.createElement('canvas'); s.width = 1224; s.height = 1584;
    const sx = s.getContext('2d');
    sx.fillStyle = '#f7f5ef'; sx.fillRect(0, 0, s.width, s.height);
    sx.fillStyle = '#222'; sx.font = '40px serif'; sx.fillText('A scanned letter with no text layer', 140, 220);
    for (let i = 0; i < 20; i++) sx.fillRect(140, 300 + i * 50, 900 - (i % 3) * 120, 10);
    const scan = await doc.embedJpg(await (await fetch(s.toDataURL('image/jpeg', 0.8))).arrayBuffer());
    p.drawImage(scan, { x: 0, y: 0, width: 612, height: 792 });

    const files = { 'report.pdf': b64(await doc.save()) };
    /* the same first page, locked */
    const one = await PDFDocument.create();
    const [cp] = await one.copyPages(doc, [0]);
    one.addPage(cp);
    const plain = await one.save();
    files['locked.pdf'] = b64(await LE.pdfBulk.protect(plain, { userPassword: 'open sesame' }));
    return files;
  });
  Object.keys(out).forEach((n) => fs.writeFileSync(path.join(OUT, n), Buffer.from(out[n], 'base64')));
  /* printed.pdf: the same kinds of content printed by Chromium itself (embedded subset fonts, kerned text runs, justified
     lines, CSS columns, a real table with colspan and rowspan), the way most PDFs people get are made */
  const pp = await browser.newPage();
  const img = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="140"><rect width="300" height="140" fill="#2a6fdb"/><circle cx="70" cy="70" r="45" fill="#fff"/><rect x="150" y="30" width="120" height="80" fill="#f0a030"/></svg>').toString('base64');
  await pp.setContent(`<!doctype html><html><head><style>
    @page { size: A4; margin: 20mm; } body { font: 11pt/1.4 Arial, sans-serif; color: #111; }
    h1 { font-size: 22pt; color: #1a3370; margin: 0 0 10pt; } h2 { font-size: 14pt; margin: 14pt 0 6pt; }
    p { margin: 0 0 8pt; text-align: justify; } table { border-collapse: collapse; margin: 8pt 0; } td, th { border: 0.75pt solid #555; padding: 3pt 6pt; font-size: 10pt; }
    th { background: #e6ebf5; } .cols { column-count: 2; column-gap: 18pt; } .cols p { font-family: 'Times New Roman', serif; }
    a { color: #0645ad; } .num { text-align: right; }
  </style></head><body>
    <h1>Printed Annual Review</h1>
    <p>This page was printed by a browser, so its text is stored the way most everyday PDFs store it: fonts embedded as subsets, words placed with small kerning steps, and justified lines stretched to fill the measure. The converter has to rebuild paragraphs from all of that.</p>
    <p>The second paragraph mentions <strong>bold words</strong>, <em>italic words</em> and a <a href="https://example.org/annual">link to the full review</a> in the middle of a sentence, which should all survive.</p>
    <h2>Highlights</h2>
    <ul><li>Revenue grew in every region</li><li>Two new offices opened</li><li>Customer waiting times halved</li></ul>
    <h2>Figures</h2>
    <table><tr><th rowspan="2">Office</th><th colspan="2">Staff</th><th rowspan="2">Opened</th></tr><tr><th>2025</th><th>2026</th></tr>
      <tr><td>Lisbon</td><td class="num">42</td><td class="num">57</td><td>2019-04-01</td></tr>
      <tr><td>Nairobi</td><td class="num">18</td><td class="num">31</td><td>2026-02-15</td></tr>
      <tr><td>Osaka</td><td class="num">25</td><td class="num">29</td><td>2021-09-30</td></tr></table>
    <p><img src="${img}" width="225" height="105" alt=""></p>
    <h2>Letters</h2>
    <div class="cols"><p>First column words come first. Our teams spent the year listening to the people who use our services every day, and much of what changed came straight from those conversations. The first column ends here.</p>
    <p>Second column words come next. Some changes were small, such as clearer letters and shorter forms; others, like the new offices, took the whole year to plan and open. The second column ends here.</p></div>
  </body></html>`);
  fs.writeFileSync(path.join(OUT, 'printed.pdf'), await pp.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true }));
  console.log('wrote', Object.keys(out).join(', '), 'and printed.pdf');
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });

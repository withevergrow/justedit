'use strict';
/* The sample PDFs offered by the /pdf/ hub's drop zone ("No PDF handy? Try one"): assets/samples/pdf/*.pdf.
   Invented documents, marked SAMPLE, drawn with the bundled pdf-lib and the standard fonts (no font files embedded), so
   each is a few kilobytes. Run: node scripts/gen-media/hub-samples.js */
const fs = require('fs');
const path = require('path');
const { PDFDocument, StandardFonts, rgb, degrees } = require('../../assets/vendor/pdf-lib.min.js');

const OUT = path.join(__dirname, '../../assets/samples/pdf');
const INK = rgb(0.11, 0.13, 0.19), MUTED = rgb(0.42, 0.45, 0.52), LINE = rgb(0.85, 0.87, 0.9), ACCENT = rgb(0.14, 0.28, 0.94);
const A4 = [595.28, 841.89];

async function make(name, title, pages) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title + ' (sample)');
  pdf.setAuthor('JustEdit sample');
  pdf.setProducer('JustEdit');
  pdf.setCreator('scripts/gen-media/hub-samples.js');
  const reg = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  pages.forEach((draw, i) => {
    const p = pdf.addPage(A4);
    const { width, height } = p.getSize();
    let y = height - 72;
    const t = {
      p, width, reg, bold,
      text(s, o) { o = o || {}; const f = o.bold ? bold : reg, size = o.size || 10.5; p.drawText(s, { x: o.x || 64, y: o.y || y, size, font: f, color: o.color || INK }); if (!o.y) y -= o.gap || size * 1.7; },
      wrap(s, o) { o = o || {}; const f = o.bold ? bold : reg, size = o.size || 10.5, max = o.w || width - 128; let line = ''; s.split(' ').forEach((w) => { const n = line ? line + ' ' + w : w; if (f.widthOfTextAtSize(n, size) > max) { t.text(line, o); line = w; } else line = n; }); if (line) t.text(line, o); y -= 6; },
      rule(gap) { p.drawLine({ start: { x: 64, y: y + 6 }, end: { x: width - 64, y: y + 6 }, thickness: 0.8, color: LINE }); y -= gap || 14; },
      gap(n) { y -= n; },
      get y() { return y; },
    };
    /* SAMPLE across the corner, so it is never mistaken for a real document. */
    p.drawText('SAMPLE', { x: width - 150, y: height - 50, size: 22, font: bold, color: rgb(0.86, 0.2, 0.17), opacity: 0.35, rotate: degrees(-12) });
    draw(t);
    p.drawText(title + '  ·  page ' + (i + 1) + ' of ' + pages.length, { x: 64, y: 40, size: 8.5, font: reg, color: MUTED });
  });
  const bytes = await pdf.save({ useObjectStreams: true });
  fs.writeFileSync(path.join(OUT, name), bytes);
  console.log(name, bytes.length, 'bytes');
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await make('tenancy-agreement.pdf', 'Tenancy agreement', [
    (t) => {
      t.text('Tenancy agreement', { bold: true, size: 22, gap: 34 });
      t.text('Flat 3, 18 Elm Row', { color: MUTED, size: 11, gap: 28 });
      t.rule();
      t.wrap('This agreement is made on 2 March between the landlord, Morgan Hale, and the tenant, Priya Nair, for the flat named above.');
      t.text('1. Rent', { bold: true, size: 12, gap: 22 });
      t.wrap('Monthly rent: £1,240, paid on the first day of each month by bank transfer. The first payment is due on the day the tenancy starts.');
      t.text('2. Deposit', { bold: true, size: 12, gap: 22 });
      t.wrap('A deposit of £1,430 is held in a protected scheme and returned within ten days of the end of the tenancy, less any agreed deductions.');
      t.text('3. Term', { bold: true, size: 12, gap: 22 });
      t.wrap('The tenancy runs for twelve months from 1 April. Either party may end it after six months with two months’ notice in writing.');
      t.text('4. Repairs', { bold: true, size: 12, gap: 22 });
      t.wrap('The landlord keeps the structure, heating and hot water in good repair. The tenant reports any damage promptly and keeps the flat clean.');
    },
    (t) => {
      t.text('5. Use of the flat', { bold: true, size: 12, gap: 22 });
      t.wrap('The flat is a private home for the tenant only. No business use, no subletting without written consent, and no smoking indoors.');
      t.text('6. Signatures', { bold: true, size: 12, gap: 40 });
      ['Landlord', 'Tenant'].forEach((who) => {
        t.p.drawLine({ start: { x: 64, y: t.y }, end: { x: 300, y: t.y }, thickness: 0.8, color: INK });
        t.gap(14);
        t.text(who, { color: MUTED, size: 9.5, gap: 46 });
      });
      t.text('Date', { color: MUTED, size: 9.5 });
    },
  ]);
  await make('invoice.pdf', 'Invoice INV-0042', [
    (t) => {
      t.text('Northwind Studio', { bold: true, size: 18, gap: 22 });
      t.text('12 Harbour Street, Leeds', { color: MUTED, gap: 40 });
      t.text('Invoice INV-0042', { bold: true, size: 22, gap: 30 });
      t.text('Issued 14 March  ·  Due 28 March', { color: MUTED, gap: 30 });
      t.text('Bill to: Harbour Lettings, 4 Quay Lane, Hull', { gap: 34 });
      const cols = [64, 330, 410, 470];
      ['Description', 'Qty', 'Price', 'Total'].forEach((h, i) => t.text(h, { x: cols[i], y: t.y, bold: true, size: 10 }));
      t.gap(10); t.rule(18);
      [['Brand photography, half day', '1', '420.00', '420.00'], ['Retouching, per photo', '24', '6.50', '156.00'], ['Social media sizes, set', '3', '35.00', '105.00']].forEach((r) => {
        r.forEach((c, i) => t.text(c, { x: cols[i], y: t.y }));
        t.gap(24);
      });
      t.rule(20);
      [['Subtotal', '681.00'], ['VAT 20%', '136.20']].forEach(([k, v]) => { t.text(k, { x: 410, y: t.y, color: MUTED }); t.text(v, { x: 470, y: t.y }); t.gap(20); });
      t.text('Total due', { x: 410, y: t.y, bold: true, size: 12 }); t.text('£817.20', { x: 470, y: t.y, bold: true, size: 12, color: ACCENT }); t.gap(50);
      t.wrap('Pay by bank transfer to Northwind Studio, sort code 00-00-00, account 00000000, quoting INV-0042. Thank you.', { color: MUTED });
    },
  ]);
  await make('offer-letter.pdf', 'Offer letter', [
    (t) => {
      t.text('Brightline Labs', { bold: true, size: 18, gap: 46 });
      t.text('Dear Sam Rivera,', { gap: 26 });
      t.text('Offer of employment', { bold: true, size: 16, gap: 28 });
      t.wrap('We are delighted to offer you the role of Product Designer at Brightline Labs, starting on 6 May. You will report to the Head of Design and work from our Bristol studio three days a week.');
      t.wrap('Your salary is £52,000 a year, paid monthly, with 27 days of holiday plus public holidays and a pension matched up to 5%.');
      t.wrap('This offer depends on two satisfactory references. Please sign and return a copy of this letter by 22 April to accept.');
      t.gap(16);
      t.text('With best wishes,', { gap: 50 });
      t.text('Ada Okafor, Head of Design', { bold: true });
    },
  ]);
})();

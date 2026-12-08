/* PDF Studio, Protect > Hide information for good: Find sensitive data finds a phone number, a box is added, the file is redacted, verified and downloaded. */
'use strict';
const { tap, to } = require('./_util');
/* Scrolls the panel smoothly so the control is on screen, then taps it. */
async function press(p, loc, steps) {
  await loc.evaluate((e) => e.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  await p.waitForTimeout(450);
  return tap(p, loc, steps);
}

/* A one-page tenancy reference with a single phone number in it (sample data). */
async function makeDoc() {
  const P = window.PDFLib;
  const doc = await P.PDFDocument.create();
  doc.setTitle('Tenancy reference');
  const f = await doc.embedFont(P.StandardFonts.Helvetica), fb = await doc.embedFont(P.StandardFonts.HelveticaBold);
  const pg = doc.addPage([595.28, 841.89]);
  const ink = P.rgb(0.1, 0.11, 0.16), soft = P.rgb(0.4, 0.42, 0.48), accent = P.rgb(0.16, 0.33, 0.62);
  pg.drawRectangle({ x: 0, y: 781.89, width: 595.28, height: 60, color: accent });
  pg.drawText('Harbour Lettings', { x: 56, y: 806, size: 18, font: fb, color: P.rgb(1, 1, 1) });
  pg.drawText('Tenancy reference', { x: 56, y: 720, size: 24, font: fb, color: ink });
  pg.drawText('Issued 14 March 2026', { x: 56, y: 698, size: 11, font: f, color: soft });
  const rows = [['Tenant', 'Priya Nair'], ['Address', 'Flat 3, 18 Elm Row'], ['Tenancy', 'June 2023 to March 2026'], ['Rent', 'Paid on time, every month'], ['Phone', '+44 7700 900123'], ['Deposit', 'Returned in full']];
  let y = 650;
  rows.forEach(([k, v]) => {
    pg.drawText(k, { x: 56, y, size: 11, font: fb, color: soft });
    pg.drawText(v, { x: 104, y, size: 12, font: f, color: ink });
    pg.drawLine({ start: { x: 56, y: y - 10 }, end: { x: 539, y: y - 10 }, thickness: 0.5, color: P.rgb(0.86, 0.87, 0.9) });
    y -= 34;
  });
  const body = ['Priya has been a careful and considerate tenant. The flat was kept', 'clean and in good repair, and any issues were reported promptly.', 'We would happily let to her again and recommend her without', 'reservation to any landlord.'];
  y -= 16;
  body.forEach((l) => { pg.drawText(l, { x: 56, y, size: 12, font: f, color: ink }); y -= 19; });
  pg.drawText('Tom Becker', { x: 56, y: y - 40, size: 12, font: fb, color: ink });
  pg.drawText('Lettings manager', { x: 56, y: y - 56, size: 11, font: f, color: soft });
  return doc.save();
}

module.exports = {
  vw: 1280, vh: 800, w: 960, h: 600, phone: { x: 64, y: 0 },
  about: 'Screen recording: a phone number is found in a PDF, blacked out for good, checked and the redacted copy is downloaded.',
  async run(p, base, mark) {
    await p.goto(base + '/pdf-studio/', { waitUntil: 'networkidle' });
    await p.waitForFunction(() => window.PS && window.LE && LE.pdf && LE.modules);
    await p.evaluate(() => LE.modules.needAll(['security']));
    await p.evaluate(async (src) => {
      await LE.pdf.ready();
      const bytes = await (new Function('return (' + src + ')')())();
      await PS.addFiles([new File([bytes], 'Tenancy reference.pdf', { type: 'application/pdf' })]);
    }, makeDoc.toString());
    await p.waitForFunction(() => PS.S.pages.length > 0);
    await p.evaluate(() => PS.openPanel('security'));
    await p.waitForSelector('.sec-pane .sec-entry');
    await p.evaluate(() => PS.security.go('redact'));
    await p.waitForSelector('[data-sec-find]');
    /* No page strip: the page sits next to the panel, so the phone cut can hold both. */
    await p.evaluate(() => { document.body.classList.add('ps-thumbs-off'); window.dispatchEvent(new Event('resize')); });
    await p.waitForTimeout(400);
    await p.evaluate(() => { PS.setZoom(1.5); PS.E.viewer.scrollLeft = 0; PS.E.viewer.scrollTop = 0; });
    await p.mouse.move(700, 600);
    await p.waitForTimeout(1800);
    mark('start');
    await tap(p, p.locator('[data-sec-find]:visible').first(), 20);
    await p.waitForSelector('[data-sec-search]:visible');
    await p.waitForTimeout(300);
    await tap(p, p.locator('[data-sec-search]:visible').first(), 16);
    await p.waitForSelector('.sec-hits input', { timeout: 30000 });
    await p.waitForTimeout(900);
    await tap(p, p.locator('[data-sec-add]:visible').first(), 16);
    await p.waitForFunction(() => Object.keys(PS.security.marks).length === 1);
    await p.waitForTimeout(500);
    await press(p, p.locator('[data-sec-run="redact"]:visible').first(), 18);
    await p.waitForSelector('#ps-dialog[open]');
    await p.waitForTimeout(350);
    await tap(p, p.locator('#ps-dialog button[type="submit"]'), 14);
    await p.waitForSelector('[data-verified]', { timeout: 90000 });
    await p.waitForTimeout(500);
    const dl = p.locator('[data-sec-download]:visible').first();
    await dl.evaluate((e) => e.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
    await p.waitForTimeout(450);
    await to(p, dl, 16);
    await p.waitForTimeout(160);
    await Promise.all([p.waitForEvent('download').catch(() => {}), dl.click()]);
    await p.waitForTimeout(1100);
    mark('end');
  }
};

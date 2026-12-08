/* A printed order form with no fields (invented), made in the page with pdf-lib. Used by the Fill and form builder captures. */
'use strict';

/* Runs in the page. */
async function printedForm() {
  const P = PDFLib, doc = await P.PDFDocument.create(), pg = doc.addPage([595.28, 841.89]);
  const f = await doc.embedFont(P.StandardFonts.Helvetica), fb = await doc.embedFont(P.StandardFonts.HelveticaBold), H = 841.89, ink = P.rgb(0.1, 0.1, 0.1);
  const t = (s, x, y, size, font) => pg.drawText(s, { x, y: H - y, size: size || 11, font: font || f, color: ink });
  const line = (x1, y, x2) => pg.drawLine({ start: { x: x1, y: H - y }, end: { x: x2, y: H - y }, thickness: 0.8, color: ink });
  const vline = (x, y1, y2) => pg.drawLine({ start: { x, y: H - y1 }, end: { x, y: H - y2 }, thickness: 0.8, color: ink });
  doc.setTitle('Order form');
  t('Maple Street Bakery', 50, 60, 20, fb);
  t('Order form', 50, 84, 12);
  t('Full name', 50, 130); line(120, 132, 400);
  t('Email:', 50, 170);
  t('Pickup date: ______________', 50, 210);
  pg.drawRectangle({ x: 50, y: H - 310, width: 300, height: 70, borderColor: ink, borderWidth: 0.8 });
  t('Notes for the baker', 50, 232, 9);
  pg.drawRectangle({ x: 50, y: H - 355, width: 12, height: 12, borderColor: ink, borderWidth: 0.8 });
  t('Please call me when the order is ready', 70, 353);
  const tx = [50, 200, 350, 500], ty = [400, 424, 450, 476];
  ty.forEach((y) => line(50, y, 500));
  tx.forEach((x) => vline(x, 400, 476));
  t('Item', 56, 417, 10); t('Quantity', 206, 417, 10); t('Price', 356, 417, 10);
  return doc.save();
}
module.exports = { printedForm };

/* Runs in the page: the printed form made fillable with the studio's own form engine (invented field names). */
async function fillableForm() {
  await LE.modules.need('forms');
  const bytes = await (new Function('return (' + window.__printedSrc + ')')())();
  return LE.pdfForms.writeFields(bytes, [
    { type: 'text', page: 0, name: 'Full name', rect: { x: 122, y: 118, w: 276, h: 18 } },
    { type: 'text', page: 0, name: 'Email', rect: { x: 90, y: 156, w: 310, h: 18 } },
    { type: 'date', page: 0, name: 'Pickup date', rect: { x: 140, y: 196, w: 110, h: 18 }, format: 'DD/MM/YYYY' },
    { type: 'text', page: 0, name: 'Notes for the baker', rect: { x: 52, y: 242, w: 296, h: 66 }, multiline: true },
    { type: 'checkbox', page: 0, name: 'Call me', rect: { x: 50, y: 343, w: 12, h: 12 } }
  ]);
}
module.exports.fillableForm = fillableForm;

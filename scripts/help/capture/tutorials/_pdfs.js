/* Builds three invented Maple Street Bakery PDFs (a menu, a price list and an order form) with large photos in them,
   so that merging and compressing them has something to show. Returns the file paths. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const { PDFDocument, StandardFonts, rgb } = require(path.join(ROOT, 'assets', 'vendor', 'pdf-lib.min.js'));

const DOCS = [
  { file: 'bakery-menu.pdf', title: 'Maple Street Bakery: Autumn menu', lines: ['Sourdough loaf', 'Cinnamon buns', 'Oat and raisin cookies', 'Seasonal berry tart'], photos: ['food/food-002-full.jpg', 'food/food-037-full.jpg'] },
  { file: 'bakery-price-list.pdf', title: 'Maple Street Bakery: Price list', lines: ['Loaves from 4.50', 'Buns 2.20 each', 'Cookies 1.80 each', 'Tarts 3.90 each'], photos: ['food/food-016-full.jpg', 'food/food-028-full.jpg'] },
  { file: 'bakery-order-form.pdf', title: 'Maple Street Bakery: Order form', lines: ['Name: Asha Rao', 'Pick-up day: Saturday', 'Phone: 555 0100', 'Notes: nut free, please'], photos: ['food/food-024-full.jpg', 'food/food-005-full.jpg'] }
];

async function build() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'le-help-pdfs-'));
  const out = [];
  for (const d of DOCS) {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    const body = await doc.embedFont(StandardFonts.Helvetica);
    const page = doc.addPage([595.28, 841.89]);
    page.drawText(d.title, { x: 50, y: 780, size: 20, font, color: rgb(0.1, 0.1, 0.2) });
    d.lines.forEach((l, i) => page.drawText(l, { x: 50, y: 740 - i * 22, size: 13, font: body, color: rgb(0.2, 0.2, 0.25) }));
    for (let i = 0; i < d.photos.length; i++) {
      const img = await doc.embedJpg(fs.readFileSync(path.join(ROOT, 'assets', 'photos', 'stock', d.photos[i])));
      page.drawImage(img, { x: 50 + i * 255, y: 330, width: 240, height: 320 });
    }
    const f = path.join(dir, d.file);
    fs.writeFileSync(f, await doc.save());
    out.push(f);
  }
  return out;
}
module.exports = { build };

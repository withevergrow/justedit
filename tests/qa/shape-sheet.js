'use strict';
/* A contact sheet of every shape in the catalogue, filled and bordered as the canvas draws them. Not run by run.js.
   node tests/qa/shape-sheet.js <out.png> */
const fs = require('fs');
const h = require('../lib/harness');
(async () => {
  const out = process.argv[2] || require('path').join(require('os').tmpdir(), 'shape-sheet.png');
  const { server, base } = await h.serve();
  const browser = await h.chromium.launch();
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await h.need(page, ['assets']);
  const b64 = await page.evaluate(() => {
    const list = LE.assets.shapes(), cols = 10, cell = 130, rows = Math.ceil(list.length / cols);
    const cv = document.createElement('canvas'); cv.width = cols * cell; cv.height = rows * (cell + 16);
    const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height);
    list.forEach((sp, i) => {
      const ar = sp.aspect || 1, w = ar >= 1 ? 100 : 100 * ar, hh = ar >= 1 ? 100 / ar : 100;
      const ox = (i % cols) * cell + (cell - w) / 2, oy = Math.floor(i / cols) * (cell + 16) + (cell - hh) / 2;
      x.save(); x.translate(ox, oy);
      const p = new Path2D(sp.path(w, hh, {}));
      const open = sp.closed === false;
      if (!open) { const g = x.createLinearGradient(0, 0, w, hh); g.addColorStop(0, '#7457F0'); g.addColorStop(1, '#E0668E'); x.fillStyle = g; x.fill(p, sp.fillRule === 'evenodd' ? 'evenodd' : 'nonzero'); }
      x.lineWidth = 3; x.strokeStyle = '#17131F'; x.lineJoin = 'round'; x.stroke(p);
      x.restore();
      x.fillStyle = '#333'; x.font = '11px sans-serif'; x.textAlign = 'center';
      x.fillText(sp.id, (i % cols) * cell + cell / 2, Math.floor(i / cols) * (cell + 16) + cell + 8);
    });
    return cv.toDataURL('image/png').split(',')[1];
  });
  fs.writeFileSync(out, Buffer.from(b64, 'base64'));
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });

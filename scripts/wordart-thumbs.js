/* Word art: the tile pictures of the ten styles (docs/WORDART.md), drawn with the real engine.
   node scripts/wordart-thumbs.js [style ...]   writes assets/photos/wordart/<id>.webp (480 x 360, a few KB each).
   The pictures are on demand (never precached): Elements, the Apps search and the studio's style picker show them. */
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const h = require('../tests/lib/harness.js');
const OUT = path.resolve(__dirname, '..', 'assets', 'photos', 'wordart');

(async () => {
  const only = process.argv.slice(2);
  const { server, base } = await h.serve();
  const browser = await chromium.launch();
  let code = 0;
  try {
    const page = await (await browser.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 1, serviceWorkers: 'block' })).newPage();
    page.on('pageerror', (e) => { console.error('pageerror: ' + e.message); code = 1; });
    await page.goto(base + '/scripts/wordart/preview.html', { waitUntil: 'load' });
    await page.waitForFunction(() => window.LE && window.LE.wordart);
    const ids = await page.evaluate(() => window.LE.wordart.catalog.map((c) => c.id));
    fs.mkdirSync(OUT, { recursive: true });
    for (const id of ids.filter((i) => !only.length || only.includes(i))) {
      const url = await page.evaluate(async (i) => {
        const W = window.LE.wordart, def = await W.load(i), info = W.info(i);
        const spec = W.clean(def, null);
        const art = await W.render(spec, { size: 720 });
        const cv = W.canvas(480, 360), x = cv.getContext('2d');
        /* a backdrop of its own fills the tile; clear art sits on a soft wash of the style's tint */
        const solid = spec.bgOn === true;
        const g = x.createLinearGradient(0, 0, 480, 360);
        g.addColorStop(0, W.lighten(info.tint[0], 0.55)); g.addColorStop(1, W.lighten(info.tint[0], 0.1));
        x.fillStyle = g; x.fillRect(0, 0, 480, 360);
        x.imageSmoothingQuality = 'high';
        if (solid) W.cover(x, art, 0, 0, 480, 360);
        else { const s = Math.min(432 / art.width, 312 / art.height), w = art.width * s, hh = art.height * s; x.drawImage(art, (480 - w) / 2, (360 - hh) / 2, w, hh); }
        return cv.toDataURL('image/webp', 0.86);
      }, id);
      const buf = Buffer.from(url.split(',')[1], 'base64');
      fs.writeFileSync(path.join(OUT, id + '.webp'), buf);
      console.log(id + '.webp  ' + (buf.length / 1024).toFixed(1) + ' KB');
    }
  } catch (e) { console.error(String(e && e.stack || e)); code = 1; }
  await browser.close();
  server.close();
  process.exit(code);
})();

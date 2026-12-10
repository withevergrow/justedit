#!/usr/bin/env node
/* Small sample pictures for the photo looks studio (recipes/studio/): the look cards and the "Or try a sample photo"
   buttons draw from these instead of the full collage photos (about 15 KB each instead of about 110 KB), so the cards
   fill in quickly on a slow phone. Each is the centre 4:3 of assets/photos/collage/<id>.jpg at 360 x 270, WebP.
   The full photo still opens when a sample is chosen. Writes assets/photos/collage/small/<id>.webp, next to the credited originals.
   Run after changing SAMPLES in assets/js/le-recipes-ui.js: node scripts/make-recipe-samples.js (uses Playwright). */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const IDS = ['people-07', 'travel-05', 'street-03', 'nature-02', 'garden-05', 'arch-03'];
const W = 360, H = 270, Q = 0.74;
const OUT = path.join(ROOT, 'assets/photos/collage/small');

(async () => {
  process.env.PLAYWRIGHT_BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH || '0';
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent('<!doctype html><title>samples</title>');
  fs.mkdirSync(OUT, { recursive: true });
  for (const id of IDS) {
    const src = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(ROOT, 'assets/photos/collage', id + '.jpg')).toString('base64');
    const b64 = await page.evaluate(async ([s, w, h, q]) => {
      const img = new Image(); img.src = s; await img.decode();
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const k = Math.max(w / img.naturalWidth, h / img.naturalHeight), sw = w / k, sh = h / k;
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
      x.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, 0, 0, w, h);
      return c.toDataURL('image/webp', q).split(',')[1];
    }, [src, W, H, Q]);
    const file = path.join(OUT, id + '.webp');
    fs.writeFileSync(file, Buffer.from(b64, 'base64'));
    console.log(path.relative(ROOT, file), fs.statSync(file).size, 'bytes');
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });

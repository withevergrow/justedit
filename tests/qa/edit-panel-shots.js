/* Screenshots of the Edit panel for a photo and for a shape, per theme, mode and width (visual review; not run by run.js).
   Usage: node tests/qa/edit-panel-shots.js [skins=aqua,clear,graphite] [modes=light,dark] [widths=1440,1280,390] [out=qa-shots/edit] */
'use strict';
const fs = require('fs');
const path = require('path');
const h = require('../lib/harness');

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(k + '=')); return a ? a.slice(k.length + 1).split(',') : d; };
const SKINS = arg('skins', ['aqua', 'clear', 'graphite']);
const MODES = arg('modes', ['light', 'dark']);
const WIDTHS = arg('widths', ['1440', '1280', '390']).map(Number);
const OUT = path.resolve(__dirname, '..', '..', arg('out', ['qa-shots/edit'])[0]);

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { server, base } = await h.serve();
  const browser = await h.chromium.launch();
  const log = [];
  for (const skin of SKINS) for (const mode of MODES) for (const w of WIDTHS) {
    const phone = w < 768;
    const ctx = await browser.newContext({ viewport: { width: w, height: phone ? 844 : 900 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: 1, serviceWorkers: 'block', colorScheme: mode });
    await ctx.addInitScript(([k, t]) => { try { localStorage.setItem('le-skin', k); localStorage.setItem('le-theme', t); localStorage.setItem('le-studio-coach', '"done"'); } catch (e) {} }, [skin, mode]);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
      await page.evaluate(async () => { const r = await fetch('/assets/photos/collage/arch-02.jpg'); const b = await r.blob(); await window.LEStudio.newFromPhoto(new File([b], 'a.jpg', { type: 'image/jpeg' })); });
      await page.waitForTimeout(600);
      const img = await page.evaluate(() => (window.LEStudio.scene.layers().find((l) => l.type === 'image') || {}).id);
      await page.evaluate((id) => { window.LEStudio.scene.select([id]); window.LEStudio.openPanel('edit'); }, img);
      await page.waitForTimeout(700);
      await page.screenshot({ path: path.join(OUT, [skin, mode, w, 'photo'].join('-') + '.png') });
      const shp = await h.addLayers(page, [{ type: 'shape', shape: 'rectangle', fill: '#E0B354', x: 80, y: 80, w: 300, h: 220 }]);
      await page.evaluate((id) => { window.LEStudio.scene.select([id]); window.LEStudio.openPanel('edit'); }, shp[0]);
      await page.waitForTimeout(600);
      await page.screenshot({ path: path.join(OUT, [skin, mode, w, 'shape'].join('-') + '.png') });
      log.push([skin, mode, w, (await h.noOverflow(page)) ? 'ok' : 'OVERFLOW', errors.join(' | ').slice(0, 160)].join(' '));
    } catch (e) { log.push([skin, mode, w, 'FAILED', e.message.split('\n')[0]].join(' ')); }
    await ctx.close();
  }
  await browser.close(); server.close();
  console.log(log.join('\n'));
})();

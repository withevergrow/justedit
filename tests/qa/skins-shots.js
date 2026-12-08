/* Screenshots of every theme (html[data-skin]) in light and dark on the home page, the Design Studio and the PDF Studio,
   at desktop and phone width, for a visual review. Not run by tests/run.js.
   Usage: node tests/qa/skins-shots.js [skins=aqua,clear] [modes=light,dark] [pages=home,studio,pdf] [vps=desktop,phone] [out=qa-shots/skins]
   Writes <out>/<skin>-<mode>-<page>-<vp>.png. */
'use strict';
const fs = require('fs');
const path = require('path');
const h = require('../lib/harness');
const { chromium } = require('playwright');

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(k + '=')); return a ? a.slice(k.length + 1).split(',') : d; };
const SKINS = arg('skins', ['aqua', 'clear', 'lapis', 'graphite', 'paper', 'contrast', 'lumen', 'folio']);
const MODES = arg('modes', ['light', 'dark']);
const PAGES = arg('pages', ['home', 'studio', 'pdf']);
const VPS = arg('vps', ['desktop', 'phone']);
const OUT = path.resolve(__dirname, '..', '..', (arg('out', ['qa-shots/skins'])[0]));
const VP = { desktop: { width: 1440, height: 900, isMobile: false, hasTouch: false }, phone: { width: 390, height: 844, isMobile: true, hasTouch: true } };
const URL = { home: '/', studio: '/studio/', pdf: '/pdf-studio/' };

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { server, base } = await h.serve();
  const browser = await chromium.launch();
  const report = [];
  try {
    for (const skin of SKINS) for (const mode of MODES) for (const pg of PAGES) for (const vp of VPS) {
      const v = VP[vp];
      const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, isMobile: v.isMobile, hasTouch: v.hasTouch, deviceScaleFactor: 1, serviceWorkers: 'block', colorScheme: mode });
      await ctx.addInitScript(([k, t]) => { try { localStorage.setItem('le-theme', t); localStorage.setItem('le-skin', k); localStorage.setItem('le-studio-coach', '"done"'); } catch (e) {} }, [skin, mode]);
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      try {
        await page.goto(base + URL[pg], { waitUntil: 'networkidle' });
        if (pg === 'studio') {
          await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene, null, { timeout: 15000 });
          await page.evaluate(() => window.LEStudio.useSample());
          await page.waitForTimeout(700);
          if (vp === 'desktop') { await page.evaluate(() => window.LEStudio.openPanel('adjust')).catch(() => {}); await page.waitForTimeout(600); }
        } else if (pg === 'pdf') {
          const b = page.locator('text=Blank PDF').first();
          if (await b.count()) { await b.click(); await page.waitForTimeout(700); }
        } else {
          await page.waitForTimeout(1800);
        }
        const file = path.join(OUT, [skin, mode, pg, vp].join('-') + '.png');
        await page.screenshot({ path: file });
        const over = !(await h.noOverflow(page));
        report.push([skin, mode, pg, vp, over ? 'OVERFLOW' : 'ok', errors.length ? 'errors: ' + errors.slice(0, 2).join(' | ').slice(0, 200) : ''].join(' '));
      } catch (e) { report.push([skin, mode, pg, vp, 'FAILED', e.message.split('\n')[0]].join(' ')); }
      await ctx.close();
    }
  } finally {
    await browser.close(); server.close();
  }
  console.log(report.join('\n'));
})();

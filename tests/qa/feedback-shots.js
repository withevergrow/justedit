'use strict';
/* Pictures of every feedback state (docs/FEEDBACK.md), for looking at: node tests/qa/feedback-shots.js [--base URL] [--out dir]
   Waiting, the words after 1 s, the calmer line and Stop after 8 s, real progress, done, failed, an old preview being
   redrawn, a new item; on a tool page and in the studio, phone and desktop, light and dark, and right to left. */
const fs = require('fs');
const path = require('path');
const h = require('../lib/harness');
const { chromium } = require('playwright');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const OUT = arg('out', path.join(__dirname, '..', '..', '..', 'feedbackshots', 'states'));

(async () => {
  let base = arg('base', ''), server = null;
  if (!base) { const s = await h.serve(); base = s.base; server = s.server; }
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  for (const vpName of ['desktop', 'phone']) for (const scheme of ['light', 'dark']) {
    const vp = h.VIEWPORTS[vpName];
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.isMobile, hasTouch: vp.hasTouch, deviceScaleFactor: 2, serviceWorkers: 'block', colorScheme: scheme });
    const page = await ctx.newPage();
    const tag = vpName + '-' + scheme;
    await page.goto(base + '/image-compressor/', { waitUntil: 'load' });
    await page.waitForFunction(() => window.LE && LE.fb, null, { timeout: 15000 });
    const clipOf = async (sel, pad) => { const b = await page.locator(sel).first().boundingBox(); pad = pad || 90; return { x: Math.max(0, b.x - pad), y: Math.max(0, b.y - pad / 2), width: Math.min(vp.width, b.width + pad * 2), height: b.height + pad * 1.6 }; };
    const BTN = 'main .btn-primary';
    const shot = async (name, sel) => page.screenshot({ path: path.join(OUT, tag + '-' + name + '.png'), clip: await clipOf(sel || BTN) });
    await page.evaluate((s) => { const b = document.querySelector(s); window.__p = LE.fb.busy(b, new Promise((r) => setTimeout(r, 9800)), { label: 'Making your photos smaller', stop: function () {} }); }, BTN);
    await page.waitForTimeout(450); await shot('1-waiting');
    await page.waitForTimeout(900); await shot('2-words');
    await page.evaluate((s) => LE.fb.progress(document.querySelector(s), 0.6, '3 of 5 photos'), BTN);
    await page.waitForTimeout(350); await shot('3-progress');
    await page.waitForTimeout(6900); await shot('4-long');
    await page.evaluate((s) => { LE.fb.clear(document.querySelector(s)); LE.fb.ok(document.querySelector(s)); }, BTN);
    await page.waitForTimeout(380); await shot('5-done');
    await page.waitForTimeout(900);
    await page.evaluate((s) => LE.fb.fail(document.querySelector(s), 'That photo could not be read.'), BTN);
    await page.waitForTimeout(450); await shot('6-failed');
    await page.waitForTimeout(300);
    await page.evaluate(() => LE.fb.clear());
    await ctx.close();
  }
  /* The studio: a rail button while its panel downloads, Download done, the canvas while it is redrawn, a new item. */
  for (const vpName of ['desktop', 'phone']) {
    const page = await h.studioWithSample(browser, base, vpName, { deviceScaleFactor: 2 });
    await page.waitForFunction(() => window.LE && LE.fb, null, { timeout: 15000 });
    const vp = h.VIEWPORTS[vpName];
    const full = (name) => page.screenshot({ path: path.join(OUT, 'studio-' + vpName + '-' + name + '.png') });
    await page.evaluate(() => {
      const q = (s) => [].filter.call(document.querySelectorAll(s), (n) => n.offsetWidth)[0];
      const rail = q('#sx-rail .sx-rail-btn:nth-child(3)') || q('.sx-tabs button:nth-child(2)') || q('.sx-rail-btn');
      const dl = q('[data-cmd="export"]');
      if (rail) LE.fb.busy(rail, new Promise((r) => setTimeout(r, 4000)), { label: 'Downloading Text', now: 1 });
      if (dl) LE.fb.busy(dl, new Promise((r) => setTimeout(r, 1500)), { now: 1 }).then(() => LE.fb.ok(dl));
      LE.fb.stale(document.querySelector('#sx-stage canvas') || document.querySelector('canvas'), new Promise((r) => setTimeout(r, 4000)));
    });
    await page.waitForTimeout(1250); await full('1-waiting');
    await page.waitForTimeout(650); await full('2-done');
    await page.evaluate(() => { LE.fb.clear(); const c = window.LEStudio, id = c.scene.selection()[0] || (c.scene._doc.layers[0] || {}).id, r = id && c.scene.screenRect(id); if (r && LE.fb.ring) LE.fb.ring(r); });
    await page.waitForTimeout(200); await full('3-new');
    await page.context().close();
  }
  /* Right to left */
  {
    const page = await h.open(browser, base, '/image-compressor/', 'desktop', { deviceScaleFactor: 2 });
    await page.waitForFunction(() => window.LE && LE.fb, null, { timeout: 15000 });
    await page.evaluate(() => { document.documentElement.dir = 'rtl'; const b = document.querySelector('main .btn-primary'); LE.fb.busy(b, new Promise((r) => setTimeout(r, 3000)), { now: 1 }); LE.fb.progress(b, 0.3); });
    await page.waitForTimeout(500);
    const b = await page.locator('main .btn-primary').first().boundingBox();
    await page.screenshot({ path: path.join(OUT, 'rtl-progress.png'), clip: { x: b.x - 60, y: b.y - 30, width: b.width + 120, height: b.height + 60 } });
    await page.context().close();
  }
  await browser.close();
  if (server) server.close();
  console.log('saved in ' + OUT);
})().catch((e) => { console.error(e); process.exit(1); });

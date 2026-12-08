#!/usr/bin/env node
/* Real-app screenshots of the finished tool pages and of the themes (1440 x 900 at 2x) -> .benchtmp/launch/shots/
     node scripts/gen-media/launch/shots-tools.js [name ...]
   Names: t-compress t-split t-json t-words t-password   (tool pages, each in a different theme)
          theme-<skin> for aqua clear lapis graphite paper contrast lumen folio   (the same page in every theme) */
'use strict';
const fs = require('fs');
const path = require('path');
const L = require('./lib');
const U = require('../clips/_util');
const OUT = path.join(L.ROOT, '.benchtmp', 'launch', 'shots'); fs.mkdirSync(OUT, { recursive: true });
const SKINS = ['aqua', 'clear', 'lapis', 'graphite', 'paper', 'contrast', 'lumen', 'folio'];
const TEXT = 'Fresh sourdough every morning, baked in small batches with local flour. Order by 9 pm and collect it warm from the shop on Mill Lane, or have it delivered before breakfast.';

async function scrollToTool(p, sel, off) {
  await p.evaluate(([s, o]) => { const t = (s && document.querySelector(s)) || document.querySelector('main .tl-tool, main [class*="tl-tool"]') || document.querySelector('main'); scrollTo({ top: t.getBoundingClientRect().top + scrollY - o }); }, [sel || null, off || 84]);
  await p.waitForTimeout(900);
}
/* The image compressor with two photos added, Balanced picked and the compare slider moved. */
async function compress(p) {
  const btn = p.locator('main button:has-text("Choose photos")').first();
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), btn.click()]);
  await fc.setFiles([path.join(L.ROOT, 'assets/photos/collage/people-07.jpg'), path.join(L.ROOT, 'assets/photos/collage/travel-07.jpg')]);
  await p.waitForTimeout(1800);
  await p.locator('main button.tl-chip:has-text("Balanced")').click(); await p.waitForTimeout(900);
  const b = await p.locator('main .tl-compare').first().boundingBox();
  await p.mouse.move(b.x + b.width * 0.5, b.y + b.height / 2); await p.mouse.down(); await p.mouse.move(b.x + b.width * 0.4, b.y + b.height / 2, { steps: 8 }); await p.mouse.up();
  await p.mouse.move(1380, 860); await p.waitForTimeout(500);
}

const TOOLS = {
  't-compress': { page: 'image-compressor', skin: 'aqua', sel: 'main .tl-tool', off: 84, run: compress },
  't-split': { page: 'split-pdf', skin: 'folio', off: 84, async run(p) {
    const btn = p.locator('main button:visible').filter({ hasText: /^\s*Choose/ }).first();
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), btn.click()]);
    await fc.setFiles([path.join(L.ROOT, 'tests/fixtures/pdf-office/contract-v1.pdf')]); await p.waitForTimeout(2000);
    await p.locator('[data-v="each"]').first().click(); await p.mouse.move(1380, 860); await p.waitForTimeout(800);
  } },
  't-json': { page: 'json-formatter', skin: 'graphite', sel: '#inp', off: 150, async run(p) { await p.locator('#sample').click(); await p.mouse.move(1380, 860); await p.waitForTimeout(1200); } },
  't-words': { page: 'word-counter', skin: 'paper', sel: '#txt', off: 150, async run(p) {
    await p.locator('#txt').click(); await p.keyboard.insertText(TEXT); await p.waitForTimeout(700);
    await p.locator('main button.tl-chip:has-text("Meta description")').click(); await p.mouse.move(1380, 860); await p.waitForTimeout(900);
  } },
  't-password': { page: 'password-generator', skin: 'lapis', off: 84, async run(p) { await p.locator('#regen').click(); await p.mouse.move(1380, 860); await p.waitForTimeout(800); } },
};
/* The same page in every theme: the password generator from the top: heading font, picture, buttons, chips and the tool card. */
SKINS.forEach((k) => { TOOLS['theme-' + k] = { page: 'password-generator', skin: k, noScroll: true, async run(p) { await p.locator('#regen').click(); await p.mouse.move(1430, 20); await p.waitForTimeout(800); } }; });

(async () => {
  const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(TOOLS);
  const b = await L.chromium.launch();
  for (const n of names) {
    const t = TOOLS[n]; if (!t) { console.log('skip', n); continue; }
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, serviceWorkers: 'block', colorScheme: 'light' });
    await ctx.addInitScript((k) => { try { localStorage.setItem('le-skin', k); localStorage.setItem('le-theme', 'light'); } catch (e) { /* blocked */ } }, t.skin);
    await ctx.addInitScript(L.SEED); await ctx.addInitScript(L.HIDE);
    const p = await ctx.newPage(); p.on('pageerror', (e) => console.log(n, 'pageerror', e.message.slice(0, 120)));
    await p.goto(L.BASE + '/' + t.page + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (!t.noScroll) await scrollToTool(p, t.sel, t.off);
    await t.run(p);
    await p.screenshot({ path: path.join(OUT, n + '.png') });
    console.log('shot', n); await ctx.close();
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });

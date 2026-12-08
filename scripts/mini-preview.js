/* Mini apps: draw an app's pages to PNG files so they can be looked at, and run the contract checks (docs/MINIAPPS.md).

   node scripts/mini-preview.js <app> <outDir> [--template <id>] [--all] [--paper letter] [--orientation landscape] [--max 3]
     writes <outDir>/<app>-<template>-p<n>.png, one per page (--all: every template; --max: pages per template, default 3)
   node scripts/mini-preview.js <app> --check
     runs the checks every mini app must pass and exits 1 when one fails.

   It starts its own server on a free port, so several can run at once. */
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const h = require('../tests/lib/harness.js');

(async () => {
  const args = process.argv.slice(2);
  const id = args[0];
  if (!id) { console.error('Usage: node scripts/mini-preview.js <app> <outDir> [options] | <app> --check'); process.exit(2); }
  const flag = (n) => args.includes('--' + n);
  const val = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] != null ? args[i + 1] : d; };
  const check = flag('check');
  const outDir = !check && args[1] && !args[1].startsWith('--') ? path.resolve(args[1]) : null;
  if (!check && !outDir) { console.error('Give a folder for the pictures.'); process.exit(2); }
  const { server, base } = await h.serve();
  const browser = await chromium.launch();
  let code = 0;
  try {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    await page.goto(base + '/scripts/mini/preview.html', { waitUntil: 'load' });
    await page.waitForFunction(() => window.MiniPreview && window.LE && window.LE.mini);
    if (check) {
      const res = await page.evaluate((i) => window.MiniPreview.check(i), id);
      const bad = res.filter((r) => !r.ok);
      res.forEach((r) => { if (!r.ok || flag('verbose')) console.log((r.ok ? '  ok   ' : '  FAIL ') + r.name + (r.detail ? '  (' + r.detail + ')' : '')); });
      console.log(bad.length ? '\n' + bad.length + ' of ' + res.length + ' checks failed' : '\nall ' + res.length + ' checks passed');
      if (bad.length) code = 1;
    } else {
      fs.mkdirSync(outDir, { recursive: true });
      const o = { template: val('template', ''), all: flag('all'), paper: val('paper', ''), orientation: val('orientation', ''), max: Number(val('max', 3)) };
      const info = await page.evaluate((x) => window.MiniPreview.show(x.id, x.o), { id, o });
      await page.waitForTimeout(250);
      for (const it of info) {
        for (let n = 1; n <= it.pages; n++) {
          const f = path.join(outDir, id + '-' + it.template + '-p' + n + '.png');
          await page.locator('#pg-' + it.template + '-' + n).screenshot({ path: f });
          console.log(f + '  ' + it.ms + ' ms');
        }
      }
    }
    if (errors.length) { console.log('\nconsole errors:\n  ' + errors.join('\n  ')); code = 1; }
  } catch (e) {
    console.error(String(e && e.stack || e));
    code = 1;
  } finally {
    await browser.close();
    server.close();
  }
  process.exit(code);
})();

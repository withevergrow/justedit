#!/usr/bin/env node
/* Background looks audit (LE.bgfx): fail rates of Randomise per look, every preset, render time, and contact sheets.

   node scripts/bgfx-audit.js                          every look, 40 draws each, gated (what Randomise gives)
   node scripts/bgfx-audit.js --only reeded,fluted --n 60
   node scripts/bgfx-audit.js --raw                    the plain draw, no gate (to see what the gate catches)
   node scripts/bgfx-audit.js --sheet <dir>            also writes <dir>/<id>.png (and <id>-photo.png for looks that take a photo)
   node scripts/bgfx-audit.js --photo garden-01        the photo for filter looks (assets/photos/collage/<name>.jpg)

   Starts its own server (scripts/serve.js) on a free port and drives labs/bgfx-lab/ in Chromium. */
'use strict';
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const net = require('net');

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const N = +opt('n', 40);
const only = opt('only', '') ? String(opt('only')).split(',') : null;
const sheetDir = opt('sheet', '') ? path.resolve(String(opt('sheet'))) : '';
const raw = !!opt('raw', false);
const photo = String(opt('photo', 'garden-01'));
const ROOT = path.join(__dirname, '..');

function freePort() { return new Promise((ok) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); }); }

(async () => {
  const { chromium } = require('playwright');
  const port = await freePort();
  const srv = spawn(process.execPath, [path.join(ROOT, 'scripts', 'serve.js'), String(port)], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 700));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1480, height: 900 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  let total = 0, totalFail = 0;
  try {
    await page.goto(`http://127.0.0.1:${port}/labs/bgfx-lab/`);
    await page.waitForFunction(() => window.bgfxSheet && window.LE && window.LE.bgfx);
    const looks = await page.evaluate(() => window.LE.bgfx.looks().map((l) => ({ id: l.id, name: l.name, mode: l.mode })));
    if (sheetDir) fs.mkdirSync(sheetDir, { recursive: true });
    for (const L of looks) {
      if (only && only.indexOf(L.id) < 0) continue;
      const runs = [];
      if (L.mode !== 'filter') runs.push({ photo: '', tag: '' });
      if (L.mode !== 'gen') runs.push({ photo, tag: '-photo' });
      for (const run of runs) {
        const rows = await page.evaluate(([id, o]) => window.bgfxSheet(id, o).then((r) => r.map((x) => ({ name: x.name, ok: x.ok, fails: x.fails, ms: x.ms }))),
          [L.id, { n: N, raw, photo: run.photo, presets: true }]);
        const pres = rows.filter((r) => r.name.startsWith('preset'));
        const draws = rows.filter((r) => !r.name.startsWith('preset'));
        const fails = draws.filter((r) => !r.ok);
        const why = {};
        fails.forEach((r) => r.fails.forEach((w) => { why[w] = (why[w] || 0) + 1; }));
        const pf = pres.filter((r) => !r.ok).map((r) => r.name + ' (' + r.fails.join('/') + ')');
        const avg = draws.reduce((a, r) => a + r.ms, 0) / Math.max(1, draws.length);
        total += draws.length; totalFail += fails.length;
        console.log((L.id + run.tag).padEnd(18), String(fails.length).padStart(3) + '/' + String(draws.length).padEnd(4), (avg.toFixed(0) + ' ms@448x560').padStart(14), JSON.stringify(why), pf.length ? ' PRESET FAILS: ' + pf.join('; ') : '');
        if (sheetDir) await page.screenshot({ path: path.join(sheetDir, L.id + run.tag + '.png'), fullPage: true });
      }
      const ms = await page.evaluate(([id, mode, ph]) => window.bgfxTime(id, 1080, 1350, mode === 'filter' ? ph : ''), [L.id, L.mode, photo]);
      console.log(''.padEnd(18), 'full size 1080x1350:', ms.toFixed(0), 'ms');
    }
  } finally {
    console.log('total', totalFail + '/' + total, raw ? 'raw fails' : 'fails after the gate');
    if (errs.length) console.log('page errors:\n  ' + errs.slice(0, 12).join('\n  '));
    await browser.close();
    srv.kill();
  }
})().catch((e) => { console.error(e); process.exit(1); });

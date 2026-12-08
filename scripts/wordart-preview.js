/* Word art: render one style to PNG files so it can be looked at, and run the contract checks (docs/WORDART.md).

   node scripts/wordart-preview.js <style> <outDir> [--size 900] [--random 6] [--preset <id>] [--text "WORDS"] [--dark] [--each] [--fast] [--cols 3]
     writes <outDir>/<style>-sheet.png (every preset on one sheet; --random adds shuffles; --dark uses dark cards)
     and with --each one <outDir>/<style>-<preset>.png per preset at --size.
   node scripts/wordart-preview.js <style> --check
     runs the checks every style must pass and exits 1 when one fails.

   It starts its own server on a free port, so several can run at once. */
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const h = require('../tests/lib/harness.js');

(async () => {
  const args = process.argv.slice(2);
  const id = args[0];
  if (!id) { console.error('Usage: node scripts/wordart-preview.js <style> <outDir> [options] | <style> --check'); process.exit(2); }
  const flag = (n) => args.includes('--' + n);
  const val = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] != null ? args[i + 1] : d; };
  const check = flag('check');
  const outDir = !check && args[1] && !args[1].startsWith('--') ? path.resolve(args[1]) : null;
  if (!check && !outDir) { console.error('Give a folder for the pictures.'); process.exit(2); }
  const { server, base } = await h.serve();
  const browser = await chromium.launch();
  let code = 0;
  try {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    await page.goto(base + '/scripts/wordart/preview.html', { waitUntil: 'load' });
    await page.waitForFunction(() => window.WAPreview && window.LE && window.LE.wordart);
    if (check) {
      const res = await page.evaluate((i) => window.WAPreview.check(i), id);
      const bad = res.filter((r) => !r.ok);
      res.forEach((r) => console.log((r.ok ? '  ok   ' : '  FAIL ') + r.name + (r.detail ? '  (' + r.detail + ')' : '')));
      console.log(bad.length ? '\n' + bad.length + ' of ' + res.length + ' checks failed' : '\nall ' + res.length + ' checks passed');
      if (bad.length) code = 1;
    } else {
      fs.mkdirSync(outDir, { recursive: true });
      const o = { id, size: Number(val('size', 900)), random: Number(val('random', 0)), preset: val('preset', ''), text: val('text', ''), dark: flag('dark'), each: flag('each'), fast: flag('fast'), cols: Number(val('cols', 3)) };
      const res = await page.evaluate((x) => window.WAPreview.run(x), o);
      const save = (name, dataUrl) => { const f = path.join(outDir, name); fs.writeFileSync(f, Buffer.from(dataUrl.split(',')[1], 'base64')); return f; };
      console.log('sheet: ' + save(id + '-sheet' + (o.dark ? '-dark' : '') + '.png', res.sheet));
      res.items.forEach((it) => { console.log('  ' + it.name + '  ' + it.w + 'x' + it.h + '  ' + it.ms + ' ms' + (it.png ? '  ' + save(id + '-' + it.name + '.png', it.png) : '')); });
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

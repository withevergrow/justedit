/* Long seeded walks over the whole studio at once: canvas, panels, undo, modes (tests/lib/studio-walk.js).

     node tests/qa/studio-walk.js --browser chromium,webkit --size 390x844,375x667 --seed 1,2 --steps 120
     node tests/qa/studio-walk.js --size 1440x900 --mouse 1

   Exit code 1 when any walk breaks something; the failing step and the five before it are printed. */
'use strict';
const pw = require('playwright');
const h = require('../lib/harness.js');
const T = require('../lib/touch.js');
const W = require('../lib/canvas-walk.js');
const S = require('../lib/studio-walk.js');

function arg(name, d) { const i = process.argv.indexOf('--' + name); return i < 0 ? d : process.argv[i + 1]; }

(async () => {
  const own = arg('base', '') ? null : await h.serve(), base = arg('base', '') || own.base;
  const steps = +arg('steps', 60), seeds = arg('seed', '1').split(',').map(Number), useMouse = !!arg('mouse', '');
  let failed = 0, total = 0;
  for (const kind of arg('browser', 'chromium').split(',')) {
    const browser = kind === 'webkit' ? await W.launchWebkit() : await pw[kind].launch();
    for (const size of arg('size', '390x844').split(',')) for (const seed of seeds) {
      const [width, height] = size.split('x').map(Number);
      const page = await W.openPhone(browser, base, kind, 'iPhone 13', null, useMouse ? { viewport: { width, height }, isMobile: false, hasTouch: false, deviceScaleFactor: 1, userAgent: undefined } : { viewport: { width, height } });
      await W.populate(page);
      const f = useMouse ? S.mouse(page) : T.synth(page), t0 = Date.now();
      const r = await S.walk(page, f, { seed, steps, say: arg('log', '') ? (i, l, n) => console.log(i, l, n) : null });
      total += r.steps;
      console.log((r.fails.length ? 'FAIL ' : 'ok   ') + [kind, size, 'seed ' + seed, r.steps + ' steps', r.taps + ' taps', Math.round((Date.now() - t0) / 1000) + ' s'].join(' / '));
      r.fails.forEach((x) => console.log('   ' + x));
      if (r.fails.length) { failed++; await page.screenshot({ path: require('path').resolve(h.ROOT, '..', 'opusqa', 'walk-' + kind + '-' + size + '-' + seed + '.png') }).catch(() => {}); }
      await page.context().close();
    }
    await browser.close();
  }
  if (own) own.server.close();
  console.log(total + ' steps, ' + failed + ' walk(s) failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });

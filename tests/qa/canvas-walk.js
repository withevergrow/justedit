/* Long seeded walks of fingers over the studio canvas (tests/lib/canvas-walk.js), in Chromium and WebKit.

     node tests/qa/canvas-walk.js                         three seeds, 60 steps, Chromium (real touches and made ones) and WebKit
     node tests/qa/canvas-walk.js --browser webkit --seed 7 --steps 300 --device "iPhone SE"
     node tests/qa/canvas-walk.js --old 04bca1e2          the same walk on the canvas code of that commit (it must fail there)

   Exit code 1 when any walk breaks an invariant. The log of the failing walk is printed. */
'use strict';
const path = require('path');
const { execFileSync } = require('child_process');
const pw = require('playwright');
const h = require('../lib/harness.js');
const T = require('../lib/touch.js');
const W = require('../lib/canvas-walk.js');

function arg(name, d) { const i = process.argv.indexOf('--' + name); return i < 0 ? d : process.argv[i + 1]; }
const OLD = arg('old', '');
const FILES = ['assets/js/le-objects.js', 'assets/css/le-objects.css', 'assets/js/le-studio-ctxmenu.js', 'assets/js/le-studio-lazy.js', 'assets/js/le-studio.js', 'assets/js/le-studio-cutout.js', 'assets/css/studio.css'];

async function old(page) {
  if (!OLD) return;
  for (const f of FILES) {
    let body = null;
    try { body = execFileSync('git', ['show', OLD + ':' + f], { cwd: h.ROOT, maxBuffer: 64 << 20 }); } catch (e) { continue; }
    await page.route('**/' + f + '*', (r) => r.fulfill({ status: 200, body, contentType: /\.css$/.test(f) ? 'text/css' : 'text/javascript' }));
  }
}

(async () => {
  const { server, base } = await h.serve();
  const kinds = arg('browser', 'chromium,webkit').split(',');
  const seeds = arg('seed', '1,2,3').split(',').map(Number);
  const steps = +arg('steps', 60);
  const devices = arg('device', 'iPhone 13').split(',');
  const fingerKinds = arg('fingers', 'synth,real').split(',');
  let failed = 0, ran = 0;
  for (const kind of kinds) {
    let browser;
    try { browser = kind === 'webkit' ? await W.launchWebkit() : await pw[kind].launch(); } catch (e) { console.log('skip ' + kind + ': ' + String(e.message).split('\n')[0]); continue; }
    for (const device of devices) for (const fk of fingerKinds) {
      if (fk === 'real' && kind !== 'chromium') continue;
      for (const seed of seeds) {
        const ctxPage = await (async () => {
          if (!OLD) return W.openPhone(browser, base, kind, device);
          /* the old files have to be in place before the studio loads */
          const d = pw.devices[device];
          const o = kind === 'webkit' ? Object.assign({}, d) : { viewport: d.viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: d.userAgent };
          const ctx = await browser.newContext(Object.assign(o, { serviceWorkers: 'block' }));
          await ctx.addInitScript(() => { try { localStorage.setItem('le-photo-setup', '"seen"'); } catch (e) { /* blocked */ } });
          const page = await ctx.newPage();
          page.errors = [];
          page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
          await old(page);
          await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
          await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
          await page.evaluate(async () => { const b = await (await fetch('/assets/photos/collage/people-07.jpg')).blob(); await window.LEStudio.newFromPhoto(new File([b], 'p.jpg', { type: 'image/jpeg' })); });
          await page.waitForFunction(() => window.LEStudio.scene.layers().length === 1);
          await page.waitForTimeout(600);
          await page.addStyleTag({ content: '.sx-toast, .sx-coach, .le-coach { display: none !important; }' });
          return page;
        })();
        const page = ctxPage;
        await W.populate(page);
        const fingers = fk === 'real' ? await T.real(page) : T.synth(page);
        const t0 = Date.now();
        let res;
        try { res = await W.walk(page, fingers, { seed, steps }); } catch (e) { res = { fails: ['the walk itself threw: ' + e.message], log: [] }; }
        ran++;
        const name = [kind, device, fk, 'seed ' + seed].join(' / ');
        if (res.fails.length) {
          failed++;
          console.log('FAIL ' + name + ' (' + Math.round((Date.now() - t0) / 1000) + ' s)');
          res.fails.forEach((f) => console.log('   ' + f));
          if (arg('log', '')) console.log(res.log.join('\n'));
          await page.screenshot({ path: path.resolve(h.ROOT, '..', 'iphoneshots', 'walk-fail-' + kind + '-' + fk + '-' + seed + (OLD ? '-old' : '') + '.png') }).catch(() => {});
        } else console.log('ok   ' + name + ' (' + res.log.filter((l) => / ok/.test(l)).length + ' of ' + steps + ' steps checked, ' + Math.round((Date.now() - t0) / 1000) + ' s)');
        await fingers.close();
        await page.context().close();
      }
    }
    await browser.close();
  }
  server.close();
  console.log(failed ? failed + ' of ' + ran + ' walks failed' : 'all ' + ran + ' walks held');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });

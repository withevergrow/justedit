/* Homepage tour: hero, the template showcase, "What are you making", the privacy section, then the footer pet being fed.
   Short, quick scrolls with holds between them: a GIF only pays for the frames that change. */
'use strict';
const { glide, tap } = require('../lib');
module.exports = {
  vw: 1280, vh: 800, w: 960, h: 600, pets: true, fade: 0.25,
  ladder: [[8, 128], [8, 96], [6, 96], [6, 64]],
  async run(p, base, mark) {
    await p.goto(base + '/', { waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
    await p.mouse.move(980, 420);
    const top = (sel, off) => p.evaluate(([s, o]) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect().top + scrollY - o : 0; }, [sel, off]);
    const t1 = await top('.lh-tpl', 70), t2 = await top('.lh-make', 70), t3 = await top('.lh-priv', 70);
    await p.waitForTimeout(700);
    mark('start');
    await p.waitForTimeout(1300);
    await glide(p, t1, 550); await p.waitForTimeout(1000);
    await glide(p, t2, 550); await p.waitForTimeout(900);
    await glide(p, t3, 600); await p.waitForTimeout(1500);
    await glide(p, 99999, 900); await p.mouse.move(420, 420, { steps: 8 }); await p.waitForTimeout(300);
    await tap(p, p.locator('[data-lh-feed]'), 12); await p.waitForTimeout(1900);
    mark('end');
  }
};

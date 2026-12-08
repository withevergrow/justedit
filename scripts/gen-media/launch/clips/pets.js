/* The footer pets: the cat's eyes follow the pointer across the stage, a tap makes it hop with hearts, then the next
   two pets come in, watch the pointer and get a tap each. The tool cards orbit behind them. */
'use strict';
const { tap } = require('../lib');
module.exports = {
  vw: 1280, vh: 800, w: 960, h: 600, pets: true, fade: 0.25, crop: { x: 160, y: 108, w: 960, h: 600 },
  ladder: [[8, 96], [7, 96], [6, 96], [6, 64]],
  async run(p, base, mark) {
    await p.goto(base + '/', { waitUntil: 'networkidle' });
    await p.waitForTimeout(800);
    /* Bring the footer near so its pictures load, then centre the pet in the crop. */
    await p.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await p.waitForTimeout(1200);
    await p.evaluate(() => {
      const mid = document.querySelector('.lh-stage-mid'); const r = mid.getBoundingClientRect();
      scrollTo(0, scrollY + r.top + r.height / 2 - (108 + 330));
    });
    await p.mouse.move(260, 300); await p.waitForTimeout(1600);
    const pet = p.locator('[data-lh-pet]');
    mark('start');
    /* The eyes follow a slow sweep, left to right and back up. */
    await p.mouse.move(1020, 330, { steps: 40 }); await p.waitForTimeout(250);
    await p.mouse.move(700, 180, { steps: 24 }); await p.waitForTimeout(200);
    await tap(p, pet, 16); await p.waitForTimeout(1500);
    /* The next pet: it hops in, watches the pointer, gets a tap. */
    await tap(p, p.locator('[data-lh-pet-next]'), 14); await p.waitForTimeout(1100);
    await p.mouse.move(420, 260, { steps: 22 }); await p.waitForTimeout(250);
    await tap(p, pet, 16); await p.waitForTimeout(1400);
    /* One more (wait until the name has changed, so the tap is not swallowed by the previous hop). */
    const name = await p.locator('[data-lh-pet-name]').textContent();
    await tap(p, p.locator('[data-lh-pet-next]'), 14);
    await p.waitForFunction((n) => document.querySelector('[data-lh-pet-name]').textContent !== n, name, { timeout: 4000 }).catch(async () => {
      await p.waitForTimeout(400); await tap(p, p.locator('[data-lh-pet-next]'), 6);
    });
    await p.waitForTimeout(1100);
    await p.mouse.move(980, 240, { steps: 22 }); await p.waitForTimeout(700);
    mark('end');
  }
};

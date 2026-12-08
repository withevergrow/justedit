/* Product video scene: the footer pet follows the pointer and hops when tapped, then the next pet comes in and gets a tap. */
'use strict';
const { tap, caption } = require('../lib');
module.exports = {
  vw: 1920, vh: 1080, w: 1920, h: 1080, fmt: 'jpeg', speed: 1.5, pets: true,
  async run(p, base, mark) {
    await p.goto(base + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    await p.evaluate(() => scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(1000);
    await p.evaluate(() => { const r = document.querySelector('.lh-stage-mid').getBoundingClientRect(); scrollTo(0, scrollY + r.top + r.height / 2 - 600); });
    await p.mouse.move(500, 700); await p.waitForTimeout(1300);
    const pet = p.locator('[data-lh-pet]');
    mark('start'); await caption(p, 'Free. No account. Works offline.');
    await p.mouse.move(1500, 420, { steps: 36 }); await p.waitForTimeout(300);
    await tap(p, pet, 22); await p.waitForTimeout(1800);
    await tap(p, p.locator('[data-lh-pet-next]'), 20); await p.waitForTimeout(1200);
    await p.mouse.move(600, 380, { steps: 24 }); await p.waitForTimeout(300);
    await tap(p, pet, 18); await p.waitForTimeout(1800);
    mark('end');
  }
};

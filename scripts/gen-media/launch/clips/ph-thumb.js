/* Product Hunt thumbnail, 240 x 240 animated: the studio cat follows the pointer, with the logo badge on top. */
'use strict';
const path = require('path');
const { tap } = require('../lib');
module.exports = {
  vw: 1280, vh: 800, w: 240, h: 240, pets: true, dir: 'ph', fade: 0, maxMB: 2.8, noVideo: true,
  crop: { x: 450, y: 250, w: 350, h: 350 },
  overlay: { file: path.resolve(__dirname, '..', '..', '..', '..', '.benchtmp', 'launch', 'badge.png'), x: 8, y: 8 },
  ladder: [[15, 128], [12, 128], [10, 96]],
  async run(p, base, mark) {
    await p.goto(base + '/', { waitUntil: 'networkidle' });
    await p.waitForTimeout(800);
    await p.evaluate(() => document.querySelector('[data-lh-pet]').scrollIntoView({ block: 'center' }));
    await p.mouse.move(520, 560); await p.waitForTimeout(1500);
    mark('start');
    await p.mouse.move(540, 330, { steps: 14 }); await p.waitForTimeout(300);
    await p.mouse.move(770, 330, { steps: 22 }); await p.waitForTimeout(300);
    await p.mouse.move(720, 540, { steps: 18 }); await p.waitForTimeout(300);
    await p.mouse.move(540, 520, { steps: 20 }); await p.waitForTimeout(300);
    await p.mouse.move(540, 330, { steps: 16 }); await p.waitForTimeout(500);
    mark('end');
  }
};

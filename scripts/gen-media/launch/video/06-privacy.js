/* Product video scene: the privacy proof page, its live counter at zero. */
'use strict';
const { caption, glide } = require('../lib');
module.exports = {
  vw: 1920, vh: 1080, w: 1920, h: 1080, fmt: 'jpeg',
  async run(p, base, mark) {
    await p.goto(base + '/privacy-proof/', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    await p.mouse.move(1500, 500);
    mark('start'); await caption(p, 'Nothing leaves your device');
    await p.waitForTimeout(700);
    await glide(p, 520, 1100);
    await p.mouse.move(1440, 560, { steps: 18 }); await p.waitForTimeout(1700);
    mark('end');
  }
};

/* Crop an image: the crop frame on a photo, the ratio buttons, and the exact position and size boxes. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'image-cropper');
    await t.shot('crop-open', { ring: p.locator('#tool button:has-text("Choose photo")').first(), ringPad: 8 });
    await C.add(t, p, [C.PHOTO('people-07')]);
    await C.scroll(p, 84);
    await t.shot('crop-added', { ring: '#dl', ringPad: 6 });
    await t.tap(p.locator('[data-v="1"]').first(), 6);
    await t.pause(1000);
    await t.shot('crop-square', { ring: '[data-v="1"]', ringPad: 5 });
    await p.evaluate(() => window.scrollBy(0, 200)); await t.pause(400);
    await t.shot('crop-numbers', { clip: { x: 826, y: 84, width: 346, height: 716 }, ring: ['#cx', '#cw'] });
  }
};

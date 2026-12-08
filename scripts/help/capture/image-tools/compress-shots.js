/* Compress an image: the empty page, a result with the compare slider, and the size, quality, format and width settings. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'image-compressor');
    await t.shot('compress-open', { ring: p.locator('#tool button:has-text("Choose photos")').first(), ringPad: 8 });
    await C.add(t, p, [C.PHOTO('people-07'), C.PHOTO('travel-07')]);
    await C.scroll(p, 84);
    await t.shot('compress-result', { ring: '#dl-all', ringPad: 6 });
    await p.evaluate(() => window.scrollBy(0, 330)); await t.pause(400);
    await t.shot('compress-settings', { clip: { x: 826, y: 84, width: 346, height: 716 }, ring: ['#preset', '#fmt', '#mw'] });
    await C.scroll(p, 84);
    await t.tap(p.locator('button.tl-chip:has-text("Smallest")'), 6);
    await t.pause(900);
    await t.shot('compress-smallest', { ring: '#preset', ringPad: 6 });
  }
};

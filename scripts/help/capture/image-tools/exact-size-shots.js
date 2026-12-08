/* Compress to an exact size: the 50 KB page with a result, the limit buttons, and the pixel-size choices. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'compress-image-to-50kb');
    await C.add(t, p, [C.PHOTO('people-07'), C.PHOTO('garden-05')]);
    await C.scroll(p, 84);
    await t.shot('exact-result', { ring: '#dl-all', ringPad: 6 });
    await p.evaluate(() => window.scrollBy(0, 300)); await t.pause(400);
    await t.shot('exact-limits', { clip: { x: 826, y: 84, width: 346, height: 716 }, ring: ['#kb'] });
    await C.scroll(p, 84);
    await t.tap(p.locator('.tl-side [data-v="10"]').first(), 6);
    await t.pause(1200);
    await t.shot('exact-10kb', { ring: '.tl-side [data-v="10"]', ringPad: 5 });
  }
};

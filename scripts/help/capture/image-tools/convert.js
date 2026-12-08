/* Convert image formats: two photos are added, PNG then WebP are tried, and both are downloaded converted. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await C.open(p, base, 'image-converter');
    p.on('download', () => {});
    t.mark('start');
    await t.pause(600);
    await C.pick(t, p, [C.PHOTO('garden-05'), C.PHOTO('travel-07')], 1800);
    await t.tap(p.locator('[data-v="image/png"]').first(), 18); await t.pause(1400);
    await t.tap(p.locator('[data-v="image/webp"]').first(), 10); await t.pause(1400);
    await t.tap(p.locator('[data-v="image/png"]').first(), 10); await t.pause(1200);
    await t.tap(p.locator('#dl-all'), 18); await t.pause(1500);
    t.mark('end');
  }
};

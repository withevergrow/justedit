/* Photo filters: a photo is added, two looks are tried, a slider is moved, and the result is downloaded. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await C.open(p, base, 'image-filters');
    p.on('download', () => {});
    t.mark('start');
    await t.pause(600);
    await C.pick(t, p, [C.PHOTO('people-07')], 1500);
    await t.tap(p.locator('[data-v="Vintage"]').first(), 18); await t.pause(1000);
    await t.tap(p.locator('[data-v="Cool"]').first(), 14); await t.pause(1000);
    await t.tap(p.locator('[data-v="Noir"]').first(), 10); await t.pause(1000);
    await t.tap(p.locator('[data-v="Vivid"]').first(), 10); await t.pause(1000);
    await t.tap(p.locator('#dl'), 18); await t.pause(1500);
    t.mark('end');
  }
};

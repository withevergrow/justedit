/* Rotate and flip: a photo is turned, mirrored, straightened a little, and downloaded. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await C.open(p, base, 'rotate-flip-image');
    p.on('download', () => {});
    t.mark('start');
    await t.pause(600);
    await C.pick(t, p, [C.PHOTO('travel-07')], 1800);
    await t.tap(p.locator('#rr'), 18); await t.pause(1000);
    await t.tap(p.locator('#rr'), 8); await t.pause(900);
    await t.tap(p.locator('#fh'), 8); await t.pause(1000);
    await t.tap(p.locator('#reset'), 10); await t.pause(800);
    await t.tap(p.locator('#angn'), 10); await p.fill('#angn', '3'); await p.keyboard.press('Tab'); await t.pause(1200);
    await t.tap(p.locator('#dl'), 18); await t.pause(1500);
    t.mark('end');
  }
};

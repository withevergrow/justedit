/* Passport size photo: a portrait is added and framed, a size and an upload limit are picked, and the photo is downloaded. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await C.open(p, base, 'passport-size-photo-maker');
    p.on('download', () => {});
    t.mark('start');
    await t.pause(600);
    await C.pick(t, p, ['assets/photos/stock/portrait-business/portrait-business-004-full.jpg'], 2500);
    await t.slide(p.locator('#zoom'), 40, 20); await t.pause(700);
    await t.tap(p.locator('[data-v="51x51"]').first(), 14); await t.pause(1000);
    await t.tap(p.locator('[data-v="35x45"]').first(), 10); await t.pause(1000);
    await t.tap(p.locator('[data-v="100"]').first(), 10); await t.pause(1000);
    await t.tap(p.locator('#dl'), 18); await t.pause(1500);
    t.mark('end');
  }
};

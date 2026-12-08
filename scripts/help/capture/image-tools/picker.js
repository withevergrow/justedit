/* Colour picker: a photo is added, two colours are picked by clicking it, and the HEX code is copied. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await C.open(p, base, 'color-picker');
    t.mark('start');
    await t.pause(600);
    await C.pick(t, p, [C.PHOTO('garden-05')], 1800);
    const b = await p.locator('#cv').boundingBox();
    await t.tap({ x: b.x + b.width * 0.3, y: b.y + b.height * 0.25 }, 20); await t.pause(1000);
    await t.tap({ x: b.x + b.width * 0.62, y: b.y + b.height * 0.62 }, 18); await t.pause(1000);
    await t.tap(p.locator('#copyHex'), 18); await t.pause(1300);
    t.mark('end');
  }
};

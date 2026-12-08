/* Colour picker: a photo with a colour picked from it, the HEX, RGB and HSL boxes, and the dominant palette. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'color-picker');
    await t.shot('picker-open');
    await C.add(t, p, [C.PHOTO('garden-05')]);
    await C.scroll(p, 84);
    const b = await p.locator('#cv').boundingBox();
    await t.tap({ x: b.x + b.width * 0.3, y: b.y + b.height * 0.22 }, 10); await t.pause(800);
    await t.shot('picker-picked', { ring: ['#hex', '#copyHex'], ringPad: 6 });
    await p.evaluate(() => window.scrollBy(0, 250)); await t.pause(500);
    await t.shot('picker-palette', { ring: ['#copyPal', '#copyCss'], ringPad: 6 });
  }
};

/* Colour converter: #2F6BFF is typed, every format and the contrast appear, and the HEX is copied. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await C.open(p, base, 'color-converter', 150);
    t.mark('start'); await t.pause(500);
    await t.tap(p.locator('#inp'), 18); await p.keyboard.press('Control+A'); await p.keyboard.type('#2F6BFF', { delay: 110 }); await t.pause(1400);
    await t.tap(p.locator('#rand'), 16); await t.pause(1300);
    await t.tap(p.locator('#copyHex'), 18); await t.pause(1200);
    t.mark('end');
  }
};

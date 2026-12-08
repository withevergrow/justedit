/* Base64: text is typed and encoded as you type, swapped back to decode, and copied. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await C.open(p, base, 'base64-encoder', 180);
    t.mark('start'); await t.pause(500);
    await t.tap(p.locator('#inp'), 18); await p.keyboard.type('Maple Street Bakery opens at 7am', { delay: 55 }); await t.pause(1000);
    await t.tap(p.locator('#swap'), 18); await t.pause(1400);
    await t.tap(p.locator('#copy'), 16); await t.pause(1200);
    t.mark('end');
  }
};

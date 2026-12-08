/* Image to Base64: a photo is encoded, output formats are tried, and the code is copied. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await C.open(p, base, 'image-to-base64');
    t.mark('start');
    await t.pause(600);
    await C.pick(t, p, [C.PHOTO('garden-05')], 1800);
    await t.tap(p.locator('[data-v="css"]').first(), 18); await t.pause(1100);
    await t.tap(p.locator('[data-v="html"]').first(), 12); await t.pause(1100);
    await t.tap(p.locator('#copy'), 18); await t.pause(1300);
    t.mark('end');
  }
};

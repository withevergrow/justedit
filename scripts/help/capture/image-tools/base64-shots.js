/* Image to Base64: the page, the encoded result with its size note, and the output formats. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'image-to-base64');
    await t.shot('base64-open', { ring: '[data-v="dec"]', ringPad: 5 });
    await C.add(t, p, [C.PHOTO('garden-05')]);
    await C.scroll(p, 84);
    await t.shot('base64-result', { ring: '#copy', ringPad: 6 });
    await t.tap(p.locator('[data-v="css"]').first(), 6); await t.pause(800);
    await t.shot('base64-css', { ring: '[data-v="css"]', ringPad: 5 });
  }
};

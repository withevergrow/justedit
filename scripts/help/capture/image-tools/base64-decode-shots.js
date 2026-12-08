/* Image to Base64 in decode mode. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'image-to-base64');
    await p.locator('[data-v="dec"]').first().click();
    await t.pause(900);
    await t.shot('base64-decode', { ring: '[data-v="dec"]', ringPad: 5 });
  }
};

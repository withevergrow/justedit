/* Images to PDF: three photos are added, the last one is moved up, and the PDF is made. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await C.open(p, base, 'jpg-to-pdf');
    p.on('download', () => {});
    t.mark('start');
    await t.pause(600);
    await C.pick(t, p, [C.PHOTO('travel-07'), C.PHOTO('people-07'), C.PHOTO('garden-05')], 2000);
    await t.tap(p.locator('[data-a="up"]').nth(2), 18); await t.pause(800);
    await t.tap(p.locator('[data-a="up"]').nth(1), 12); await t.pause(900);
    await t.tap(p.locator('#goBtn'), 18); await t.pause(1800);
    t.mark('end');
  }
};

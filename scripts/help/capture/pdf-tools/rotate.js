/* Rotate a PDF: a three-page PDF is added, page 2 is turned right, and the PDF is saved. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await C.open(p, base, 'rotate-pdf');
    p.on('download', () => {});
    t.mark('start');
    await t.pause(600);
    await C.pick(t, p, [C.CONTRACT], 2200);
    await t.tap(p.locator('.tl-pg-pick').nth(1), 18); await t.pause(1200);
    await t.tap(p.locator('.tl-pg-pick').nth(1), 8); await t.pause(1000);
    await t.tap(p.locator('#saveBtn'), 18); await t.pause(1800);
    t.mark('end');
  }
};

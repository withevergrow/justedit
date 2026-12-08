/* Organise a PDF: page 3 is moved to the front, page 2 is deleted, and the PDF is saved. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await C.open(p, base, 'organize-pdf');
    p.on('download', () => {});
    t.mark('start');
    await t.pause(600);
    await C.pick(t, p, [C.CONTRACT], 2200);
    await t.tap(p.locator('[data-a="left"]').nth(2), 18); await t.pause(800);
    await t.tap(p.locator('[data-a="left"]').nth(1), 12); await t.pause(800);
    await t.tap(p.locator('[data-a="del"]').nth(1), 16); await t.pause(900);
    await t.tap(p.locator('#go'), 18); await t.pause(1800);
    t.mark('end');
  }
};

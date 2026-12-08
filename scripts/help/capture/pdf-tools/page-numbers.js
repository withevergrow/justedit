/* Add page numbers: a three-page PDF is added, bottom right and "Page 1 of N" are picked, and the numbers are added. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await C.open(p, base, 'add-page-numbers');
    p.on('download', () => {});
    t.mark('start');
    await t.pause(600);
    await C.pick(t, p, [C.CONTRACT], 2200);
    await C.zoom(p, 0.72);
    await t.tap(p.locator('[data-v="br"]').first(), 18); await t.pause(900);
    await t.tap(p.locator('[data-v="pageof"]').first(), 16); await t.pause(1300);
    await t.tap(p.locator('#go'), 18); await t.pause(1800);
    t.mark('end');
  }
};

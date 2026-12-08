/* Merge PDFs: three PDFs are added, the terms are moved up one place, and they are merged. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await C.open(p, base, 'merge-pdf');
    p.on('download', () => {});
    t.mark('start');
    await t.pause(600);
    await C.pick(t, p, [C.BUNDLE('letter'), C.BUNDLE('invoice'), C.BUNDLE('terms')], 1800);
    await t.tap(p.locator('button[aria-label="Move bundle-terms.pdf earlier"]'), 20); await t.pause(900);
    await t.tap(p.locator('#mergeBtn'), 20); await t.pause(1800);
    t.mark('end');
  }
};

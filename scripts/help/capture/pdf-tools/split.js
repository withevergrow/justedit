/* Split a PDF: a three-page PDF is added, two pages are picked, then Every page is chosen and the file is split. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await C.open(p, base, 'split-pdf');
    p.on('download', () => {});
    t.mark('start');
    await t.pause(600);
    await C.pick(t, p, [C.CONTRACT], 1800);
    await t.tap(p.getByRole('button', { name: 'Page 1', exact: true }), 18); await t.pause(500);
    await t.tap(p.getByRole('button', { name: 'Page 3', exact: true }), 12); await t.pause(900);
    await t.tap(p.locator('[data-v="each"]').first(), 16); await t.pause(1000);
    await t.tap(p.locator('#splitBtn'), 18); await t.pause(2200);
    t.mark('end');
  }
};

/* PDF to images: a three-page PDF is added, 150 DPI is picked, and every page is saved as a picture. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await C.open(p, base, 'pdf-to-jpg');
    p.on('download', () => {});
    t.mark('start');
    await t.pause(600);
    await C.pick(t, p, [C.CONTRACT], 2200);
    await t.tap(p.locator('[data-v="150"]').first(), 18); await t.pause(900);
    await t.tap(p.locator('#allBtn'), 18); await t.pause(2200);
    t.mark('end');
  }
};

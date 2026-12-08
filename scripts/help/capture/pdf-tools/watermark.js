/* Watermark a PDF: a three-page PDF is added, DRAFT is picked and tiled across the pages, and the watermark is added. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await C.open(p, base, 'watermark-pdf');
    p.on('download', () => {});
    t.mark('start');
    await t.pause(600);
    await C.pick(t, p, [C.CONTRACT], 2200);
    await C.zoom(p, 0.72);
    await t.tap(p.locator('[data-word="DRAFT"]').first(), 18); await t.pause(900);
    await t.tap(p.locator('[data-v="tile"]').first(), 16); await t.pause(1200);
    await t.tap(p.locator('#go'), 18); await t.pause(1800);
    t.mark('end');
  }
};

/* Add page numbers: the empty page, the preview, the position and format choices, start number and cover, size and colour, result. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'add-page-numbers');
    await t.shot('page-numbers-open', { ring: p.locator('#tool button:has-text("Choose a PDF")').first(), ringPad: 8 });
    await C.add(t, p, [C.CONTRACT], 2600);
    await C.zoom(p, 0.72);
    await t.shot('page-numbers-preview', { ring: ['#stage', '#go'], ringPad: 4 });
    await t.tap(p.locator('[data-v="br"]').first(), 6);
    await t.tap(p.locator('[data-v="pageof"]').first(), 6); await t.pause(900);
    await t.shot('page-numbers-style', { ring: ['#pos', '#fmt'], ringPad: 5 });
    await p.locator('#start').fill('5'); await p.locator('#skip').check(); await t.pause(900);
    await t.shot('page-numbers-start', { ring: ['#start', '#skip'], ringPad: 5 });
    await p.locator('#skip').uncheck(); await p.locator('#start').fill('1');
    await t.tap(p.locator('[data-v="#1d4ed8"]').first(), 6); await t.pause(900);
    await t.shot('page-numbers-size', { ring: ['#fs', '#mg', '#colChips'], ringPad: 5 });
    p.on('download', () => {});
    await t.tap(p.locator('#go'), 6); await t.pause(2000);
    await t.shot('page-numbers-done', {});
  }
};

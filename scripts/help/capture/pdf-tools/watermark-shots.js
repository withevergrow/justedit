/* Watermark a PDF: the empty page, the preview, the words, layout and pages, size and angle, font and colour, result. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'watermark-pdf');
    await t.shot('watermark-open', { ring: p.locator('#tool button:has-text("Choose a PDF")').first(), ringPad: 8 });
    await C.add(t, p, [C.CONTRACT], 2600);
    await C.zoom(p, 0.72);
    await t.shot('watermark-preview', { ring: ['#stage', '#go'], ringPad: 4 });
    await t.tap(p.locator('[data-word="DRAFT"]').first(), 6); await t.pause(800);
    await t.shot('watermark-words', { ring: ['#txt', '[data-word="DRAFT"]'], ringPad: 5 });
    await t.tap(p.locator('[data-v="tile"]').first(), 6); await t.pause(900);
    await t.shot('watermark-layout', { ring: ['#lay', '#scope'], ringPad: 5 });
    await t.shot('watermark-look', { ring: ['#fs', '#op', '#rot', '#font', '#colChips'], ringPad: 4 });
    p.on('download', () => {});
    await t.tap(p.locator('#go'), 6); await t.pause(2000);
    await t.shot('watermark-done', {});
  }
};

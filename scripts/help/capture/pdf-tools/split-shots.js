/* Split a PDF: the empty page, pages picked, a typed range, every page, every N pages, and the result. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'split-pdf');
    await t.shot('split-open', { ring: p.locator('#tool button:has-text("Choose a PDF")').first(), ringPad: 8 });
    await C.add(t, p, [C.CONTRACT]);
    await C.scroll(p, 84);
    await t.tap(p.getByRole('button', { name: 'Page 1', exact: true }), 6);
    await t.tap(p.getByRole('button', { name: 'Page 3', exact: true }), 6);
    await t.pause(500);
    await t.shot('split-pick', { ring: ['#grid', '#splitBtn'], ringPad: 4 });
    await p.locator('#ranges').fill('1-2, 3'); await t.pause(500);
    await t.shot('split-ranges', { ring: ['#ranges', '#sepRanges'], ringPad: 6 });
    await t.tap(p.locator('[data-v="each"]').first(), 6); await t.pause(700);
    await t.shot('split-each', { ring: ['[data-v="each"]', '#plan'], ringPad: 6 });
    await t.tap(p.locator('[data-v="n"]').first(), 6); await t.pause(500);
    await t.shot('split-every-n', { ring: ['[data-v="n"]', '#nPages'], ringPad: 6 });
    p.on('download', () => {});
    await t.tap(p.locator('[data-v="each"]').first(), 6); await t.pause(400);
    await p.locator('#splitBtn').click(); await t.pause(2200);
    await t.shot('split-done', { ring: '#outs', ringPad: 6 });
  }
};

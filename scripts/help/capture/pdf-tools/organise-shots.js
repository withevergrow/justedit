/* Organise a PDF: the empty page, the page cards, the buttons on one card, the whole-document buttons, and the result. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'organize-pdf');
    await t.shot('organise-open', { ring: p.locator('#tool button:has-text("Choose a PDF")').first(), ringPad: 8 });
    await C.add(t, p, [C.CONTRACT], 2600);
    await C.scroll(p, 84);
    await t.shot('organise-pages', { ring: ['#grid', '#go'], ringPad: 4 });
    await t.shot('organise-card', { ring: [p.locator('[data-a="rot"]').nth(1), p.locator('[data-a="dup"]').nth(1), p.locator('[data-a="blank"]').nth(1), p.locator('[data-a="del"]').nth(1)], ringPad: 3 });
    await t.shot('organise-whole', { ring: ['#rotAll', '#reverse', '#blankEnd', '#reset'], ringPad: 4 });
    await t.tap(p.locator('#reverse'), 6); await t.pause(700);
    await t.tap(p.locator('[data-a="del"]').nth(1), 6); await t.pause(700);
    await t.shot('organise-edited', { ring: ['#undo', '#go'], ringPad: 5 });
    p.on('download', () => {});
    await t.tap(p.locator('#go'), 6); await t.pause(2000);
    await t.shot('organise-done', {});
  }
};

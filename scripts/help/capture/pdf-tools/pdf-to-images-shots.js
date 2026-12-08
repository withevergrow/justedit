/* PDF to images: the empty page, the page list, format and resolution, PNG, and a finished download. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'pdf-to-jpg');
    await t.shot('pdf-to-images-open', { ring: p.locator('#tool button:has-text("Choose a PDF")').first(), ringPad: 8 });
    await C.add(t, p, [C.CONTRACT], 2600);
    await C.scroll(p, 84);
    await t.shot('pdf-to-images-pages', { ring: ['#grid', '#allBtn'], ringPad: 4 });
    await t.shot('pdf-to-images-settings', { ring: ['#fmt', '#dpi', '#q'], ringPad: 6 });
    await t.tap(p.getByRole('button', { name: 'Page 2', exact: true }), 6); await t.pause(600);
    await t.shot('pdf-to-images-some', { ring: ['#grid', '#pickAll', '#allBtn'], ringPad: 4 });
    await t.tap(p.locator('#pickAll'), 6); await t.pause(500);
    await t.tap(p.locator('[data-v="png"]').first(), 6); await t.pause(700);
    await t.shot('pdf-to-images-png', { ring: ['#fmt', '#fmtHelp'], ringPad: 6 });
    p.on('download', () => {});
    await t.tap(p.locator('#allBtn'), 6); await t.pause(2200);
    await t.shot('pdf-to-images-done', {});
  }
};

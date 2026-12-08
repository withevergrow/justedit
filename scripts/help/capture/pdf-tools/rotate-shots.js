/* Rotate a PDF: the empty page, one page turned, the arrows on a page, the all-pages buttons, and the saved result. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'rotate-pdf');
    await t.shot('rotate-open', { ring: p.locator('#tool button:has-text("Choose a PDF")').first(), ringPad: 8 });
    await C.add(t, p, [C.CONTRACT], 2600);
    await C.scroll(p, 84);
    await t.tap(p.locator('.tl-pg-pick').nth(1), 6); await t.pause(900);
    await t.shot('rotate-one', { ring: ['#grid', '#saveBtn'], ringPad: 4 });
    await t.shot('rotate-arrows', { ring: [p.getByRole('button', { name: 'Turn page 3 left' }), p.getByRole('button', { name: 'Turn page 3 right' })], ringPad: 4 });
    await t.shot('rotate-all', { ring: [p.getByRole('button', { name: 'Left', exact: true }), p.getByRole('button', { name: 'Right', exact: true }), p.getByRole('button', { name: '180°', exact: true }), '#reset'], ringPad: 4 });
    p.on('download', () => {});
    await t.tap(p.locator('#saveBtn'), 6); await t.pause(2000);
    await t.shot('rotate-done', {});
  }
};

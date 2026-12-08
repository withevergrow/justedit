/* Images to PDF: the empty page, photos in a list, the page settings, and the finished PDF. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'jpg-to-pdf');
    await t.shot('images-to-pdf-open', { ring: p.locator('#tool button:has-text("Choose images")').first(), ringPad: 8 });
    await C.add(t, p, [C.PHOTO('travel-07'), C.PHOTO('people-07'), C.PHOTO('garden-05')]);
    await C.scroll(p, 84);
    await t.shot('images-to-pdf-list', { ring: ['#goBtn', p.locator('[data-a="up"]').nth(2)], ringPad: 5 });
    await t.shot('images-to-pdf-settings', { ring: ['#size', '#orient', '#margin', '#outName'], ringPad: 4 });
    p.on('download', () => {});
    await p.locator('#goBtn').click(); await t.pause(2200);
    await t.shot('images-to-pdf-done', {});
  }
};

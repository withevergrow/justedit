/* Merge PDFs: the empty page, three files in a list, and the order buttons and file name. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'merge-pdf');
    await t.shot('merge-open', { ring: p.locator('#tool button:has-text("Choose PDFs")').first(), ringPad: 8 });
    await C.add(t, p, [C.BUNDLE('letter'), C.BUNDLE('invoice'), C.BUNDLE('terms')]);
    await C.scroll(p, 84);
    await t.shot('merge-list', { ring: '#mergeBtn', ringPad: 6 });
    await t.shot('merge-order', { ring: [p.locator('button[aria-label="Move bundle-terms.pdf earlier"]'), p.locator('button[aria-label="Remove bundle-terms.pdf"]')], ringPad: 4 });
    await t.shot('merge-name', { ring: '#outName', ringPad: 6 });
  }
};

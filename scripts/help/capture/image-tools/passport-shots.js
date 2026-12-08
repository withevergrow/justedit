/* Passport size photo: the empty page, a photo framed with guide lines, and the size, background and print sheet options. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'passport-size-photo-maker');
    await t.shot('passport-open');
    await C.add(t, p, ['assets/photos/stock/portrait-business/portrait-business-004-full.jpg'], 2800);
    await C.scroll(p, 84);
    await t.shot('passport-framed', { ring: '#zoom', ringPad: 6 });
    await p.evaluate(() => window.scrollBy(0, 300)); await t.pause(500);
    await t.shot('passport-options', { clip: { x: 0, y: 84, width: 1280, height: 716 } });
  }
};

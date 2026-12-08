/* Favicon generator: the empty page, a logo turned into every size, and the style and manifest settings. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'favicon-generator');
    await t.shot('favicon-open');
    await C.add(t, p, ['assets/icons/icon-512.png']);
    await C.scroll(p, 84);
    await t.shot('favicon-sizes', { ring: '#dlAll', ringPad: 6 });
    await t.tap(p.locator('[data-v="50"]').first(), 6); await t.pause(900);
    await t.shot('favicon-circle', { ring: '[data-v="50"]', ringPad: 5 });
    await p.evaluate(() => window.scrollBy(0, 330)); await t.pause(500);
    await t.shot('favicon-code', { ring: ['#html', '#mani'], ringPad: 6 });
  }
};

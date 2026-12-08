/* Photo filters: the page with a photo, the look tiles, and the eight fine-tune sliders. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'image-filters');
    await C.add(t, p, [C.PHOTO('people-07')]);
    await C.scroll(p, 84);
    await t.shot('filters-added', { ring: '[data-v="Vintage"]', ringPad: 5 });
    await t.tap(p.locator('[data-v="Vintage"]').first(), 6); await t.pause(1200);
    await t.shot('filters-vintage', { ring: '[data-v="Vintage"]', ringPad: 5 });
    await p.evaluate(() => window.scrollBy(0, 300)); await t.pause(500);
    await t.shot('filters-sliders', { ring: ['#s-brightness', '#s-contrast'], ringPad: 6 });
  }
};

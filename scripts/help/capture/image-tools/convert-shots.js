/* Convert image formats: the converter with photos added, the PNG option with its note, and a single-purpose page. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'image-converter');
    await t.shot('convert-open', { ring: p.locator('#tool button:has-text("Choose images")').first(), ringPad: 8 });
    await C.add(t, p, [C.PHOTO('garden-05'), C.PHOTO('travel-07')]);
    await C.scroll(p, 84);
    await t.shot('convert-added', { ring: '#dl-all', ringPad: 6 });
    await t.tap(p.locator('[data-v="image/png"]').first(), 6);
    await t.pause(1500);
    await t.shot('convert-png', { ring: '[data-v="image/png"]', ringPad: 5 });
    await t.tap(p.locator('[data-v="image/jpeg"]').first(), 6);
    await t.pause(900);
    await t.shot('convert-jpg-options', { clip: { x: 826, y: 236, width: 346, height: 470 }, ring: ['#q', '#bg'] });

    await C.open(p, base, 'png-to-jpg');
    await C.add(t, p, [C.PHOTO('people-07')]);
    await C.scroll(p, 84);
    await t.shot('convert-pngtojpg', { ring: ['#dl-all', '#to-pdf'], ringPad: 6 });
  }
};

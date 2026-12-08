/* Resize an image: the page with a photo added, a social preset with its fit choices, and the percent mode. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'image-resizer');
    await C.add(t, p, [C.PHOTO('garden-05')]);
    await C.scroll(p, 84);
    await t.shot('resize-added', { ring: '#preset', ringPad: 6 });
    await p.selectOption('#preset', { index: 1 });
    await t.pause(1000);
    await t.shot('resize-preset', { ring: ['#preset', '#dl'], ringPad: 6 });
    await p.evaluate(() => window.scrollBy(0, 330)); await t.pause(400);
    await t.shot('resize-fit', { clip: { x: 0, y: 84, width: 1280, height: 716 } });
    await C.scroll(p, 84);
    await t.tap(p.locator('#mode [data-v="pct"]').first(), 6);
    await t.tap(p.locator('#pctq [data-v="50"]').first(), 6);
    await t.pause(1000);
    await t.shot('resize-percent', { ring: ['#mode', '#pctq'], ringPad: 6 });
  }
};

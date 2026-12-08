/* Resize an image: a photo is added, a square preset is picked and its fit changed, then a 50 percent copy is made and downloaded. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await C.open(p, base, 'image-resizer');
    p.on('download', () => {});
    t.mark('start');
    await t.pause(600);
    await C.pick(t, p, [C.PHOTO('garden-05')], 1800);
    await t.to(p.locator('#preset'), 18); await t.pause(500);
    await p.selectOption('#preset', { index: 1 }); await t.pause(1500);
    await t.tap(p.locator('[data-v="contain"]').first(), 14); await t.pause(1300);
    await t.tap(p.locator('[data-v="stretch"]').first(), 10); await t.pause(1100);
    await t.tap(p.locator('#mode [data-v="pct"]').first(), 14); await t.pause(800);
    await t.tap(p.locator('#pctq [data-v="50"]').first(), 12); await t.pause(1200);
    await t.tap(p.locator('#dl'), 18); await t.pause(1500);
    t.mark('end');
  }
};

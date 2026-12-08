/* Compress an image: two photos are added, a size is picked, the slider compares before and after, and both are downloaded. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await C.open(p, base, 'image-compressor');
    p.on('download', () => {});
    t.mark('start');
    await t.pause(600);
    await C.pick(t, p, [C.PHOTO('people-07'), C.PHOTO('travel-07')], 1800);
    await t.tap(p.locator('button.tl-chip:has-text("Smallest")'), 18); await t.pause(900);
    await t.tap(p.locator('button.tl-chip:has-text("Balanced")'), 12); await t.pause(900);
    const b = await p.locator('.tl-compare').first().boundingBox();
    const y = b.y + b.height / 2;
    await p.mouse.move(b.x + b.width / 2, y, { steps: 16 }); await p.mouse.down();
    await p.mouse.move(b.x + b.width * 0.15, y, { steps: 18 }); await p.mouse.move(b.x + b.width * 0.8, y, { steps: 22 });
    await p.mouse.up(); await t.pause(500);
    await t.tap(p.locator('#dl-all'), 18); await t.pause(1500);
    t.mark('end');
  }
};

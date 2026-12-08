/* Crop an image: a photo is added, ratios are tried, the frame is dragged, and the crop is downloaded. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await C.open(p, base, 'image-cropper');
    p.on('download', () => {});
    t.mark('start');
    await t.pause(600);
    await C.pick(t, p, [C.PHOTO('people-07')], 1800);
    await t.tap(p.locator('[data-v="1.7777778"]').first(), 18); await t.pause(1100);
    await t.tap(p.locator('[data-v="1"]').first(), 10); await t.pause(1100);
    /* Drag the frame sideways: the middle of the frame is the handle for moving it. */
    const x = Number(await p.inputValue('#cx')), y = Number(await p.inputValue('#cy'));
    const w = Number(await p.inputValue('#cw')), h = Number(await p.inputValue('#ch'));
    const cv = await p.locator('#box').boundingBox().catch(() => null);
    if (cv) {
      const cx = cv.x + cv.width / 2, cy = cv.y + cv.height / 2;
      await p.mouse.move(cx, cy, { steps: 14 }); await p.mouse.down();
      await p.mouse.move(cx - 90, cy, { steps: 20 }); await p.mouse.move(cx + 40, cy, { steps: 20 });
      await p.mouse.up(); await t.pause(700);
    }
    void x; void y; void w; void h;
    await t.tap(p.locator('#dl'), 18); await t.pause(1500);
    t.mark('end');
  }
};

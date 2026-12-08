/* Watermark an image: a photo is added, the mark text is typed, moved to the centre, tiled, made fainter, and downloaded. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await C.open(p, base, 'watermark-image');
    p.on('download', () => {});
    t.mark('start');
    await t.pause(600);
    await C.pick(t, p, [C.PHOTO('garden-05')], 1800);
    await t.tap(p.locator('#wmText'), 16);
    await p.keyboard.press('Control+A');
    await p.keyboard.type('Maple Street Bakery', { delay: 55 }); await t.pause(700);
    await t.tap(p.locator('[data-v="8"]').first(), 14); await t.pause(500);
    await t.tap(p.locator('[data-v="4"]').first(), 10); await t.pause(900);
    await t.tap(p.locator('#tile + *, label:has(#tile)').first(), 14); await t.pause(1100);
    await t.tap(p.locator('#dl'), 18); await t.pause(1500);
    t.mark('end');
  }
};

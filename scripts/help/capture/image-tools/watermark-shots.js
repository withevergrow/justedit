/* Watermark an image: the text mark in place, the nine position buttons, tiling, and the logo choice. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'watermark-image');
    await C.add(t, p, [C.PHOTO('garden-05'), C.PHOTO('travel-07')]);
    await C.scroll(p, 84);
    await t.shot('watermark-added', { ring: '#wmText', ringPad: 6 });
    await p.fill('#wmText', 'Maple Street Bakery');
    await t.tap(p.locator('[data-v="4"]').first(), 6); await t.pause(900);
    await t.shot('watermark-position', { ring: '[data-v="4"]', ringPad: 4 });
    await p.evaluate(() => window.scrollBy(0, 250)); await t.pause(400);
    await t.shot('watermark-look', { clip: { x: 826, y: 84, width: 346, height: 716 }, ring: ['#opacity', '#size', '#rot'] });
    await C.scroll(p, 84);
    await p.locator('#tile').evaluate((e) => e.click()); await t.pause(900);
    await t.shot('watermark-tile', { ring: '#tile', ringPad: 8 });
    await t.tap(p.locator('[data-v="logo"]').first(), 6); await t.pause(900);
    await t.shot('watermark-logo', { ring: '[data-v="logo"]', ringPad: 5 });
    await p.locator('#tile').evaluate((e) => e.click()); await t.pause(300);
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.locator('button:has-text("Choose logo")').click()]);
    await fc.setFiles(t.root + '/assets/icons/icon-512.png'); await t.pause(1500);
    await C.scroll(p, 84);
    await t.shot('watermark-logo-placed', { ring: '#dl', ringPad: 6 });
  }
};

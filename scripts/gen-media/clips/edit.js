/* Photo editor: brightness and warmth raised with the sliders, then a square crop. */
'use strict';
const { tap, slide, studio, fromPhoto, panel } = require('./_util');
module.exports = {
  vw: 1280, vh: 800, w: 960, h: 600, phone: { x: 397, y: 0 },
  about: 'Screen recording: brightness and warmth are raised on a photo with two sliders, then the photo is cropped square.',
  async run(p, base, mark) {
    await studio(p, base);
    await fromPhoto(p, '/assets/photos/collage/people-08.jpg');
    await panel(p, 'adjust');
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await p.mouse.move(1100, 720);
    await p.waitForTimeout(1500);
    mark('start');
    const row = (label) => p.locator('#sx-panel-body').locator('xpath=.//*[normalize-space(text())="' + label + '"]/ancestor::*[.//input[@type="range"]][1]//input[@type="range"]').first();
    await slide(p, row('Brightness'), 18, 22); await p.waitForTimeout(450);
    await slide(p, row('Warmth'), 30, 22); await p.waitForTimeout(500);
    const crop = p.locator('#sx-panel-body button:visible:has-text("Crop")').first();
    await tap(p, crop, 14); await p.waitForTimeout(700);
    const sq = p.getByRole('button', { name: /^1:1$|Square/ }).first();
    if (await sq.count()) { await tap(p, sq, 12); await p.waitForTimeout(800); }
    const done = p.getByRole('button', { name: /^(Done|Apply)$/ }).first();
    if (await done.count()) { await tap(p, done, 12); await p.waitForTimeout(900); }
    await p.mouse.move(1150, 720, { steps: 10 });
    await p.waitForTimeout(900);
    mark('end');
  }
};

/* Adjust a photo: brightness and warmth raised with sliders, a Light fold opened, then Reset. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'clip',
  posterAt: 0.8,
  async run(p, base, t) {
    await L.start(p, t, '/assets/photos/collage/people-08.jpg');
    await t.panel('photo', { tab: 'adjust' });
    await p.mouse.move(1100, 720);
    await t.pause(1500);
    t.mark('start');
    await t.pause(500);
    await t.slide(L.slider(p, 'Brightness'), 18, 22); await t.pause(500);
    await t.slide(L.slider(p, 'Warmth'), 30, 22); await t.pause(500);
    await t.slide(L.slider(p, 'Saturation'), 20, 20); await t.pause(500);
    await L.fold(p, 'adjust.light', true);
    await t.pause(500);
    await p.locator('#sx-panel-body').evaluate((e) => e.scrollTo({ top: 300, behavior: 'smooth' }));
    await t.pause(800);
    await t.slide(L.slider(p, 'Shadows'), 40, 22); await t.pause(700);
    /* Hold Compare to flick to the original. */
    const cmp = p.locator('button:has-text("Compare"):visible').first();
    await t.to(cmp, 16); await p.mouse.down(); await t.pause(1100); await p.mouse.up(); await t.pause(900);
    await p.mouse.move(1150, 720, { steps: 10 });
    await t.pause(700);
    t.mark('end');
  }
};

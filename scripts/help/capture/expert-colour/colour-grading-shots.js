/* Colour grading: the curve, the colour mixer, wheels, white balance and a built-in look (LUT). */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  viewport: { w: 1280, h: 900 },
  timeout: 60000,
  async run(p, base, t) {
    await L.start(p, t, '/assets/photos/collage/garden-05.jpg');
    await L.panes(p, {});
    await L.cat(p, 'colour'); await t.pause(700);
    /* Curves */
    await L.addFx(p, 'curves', {});
    await p.waitForTimeout(800);
    await L.cat(p, 'light'); await L.reveal(p, 'curves'); await t.pause(800);
    const svg = () => p.locator('#xp-right [data-card="curves"] .xp-curve-svg').first();
    await L.dragIn(p, svg(), 0.25, 0.75, 0.26, 0.74, 4); await L.dragIn(p, svg(), 0.26, 0.74, 0.25, 0.75, 4);
    await t.pause(1000); await L.reveal(p, 'curves'); await t.pause(500);
    await L.dragIn(p, svg(), 0.25, 0.75, 0.25, 0.83, 10);
    await L.dragIn(p, svg(), 0.75, 0.25, 0.75, 0.15, 10);
    await t.pause(1000);
    await t.shot('grade-curves', { el: '#xp-right [data-card="curves"]', pad: 8, ring: '#xp-right [data-card="curves"] .xp-curve-ch', ringPad: 3 });
    await p.locator('#xp-right [data-card="curves"] .xp-curve-ch [data-ch="b"]').click();
    await t.pause(500);
    await t.shot('grade-curve-channels', { el: '#xp-right [data-card="curves"]', pad: 8, ring: ['#xp-right [data-card="curves"] .xp-curve-ch [data-ch="b"]', '#xp-right [data-card="curves"] select'], ringPad: 3 });
    /* Colour mixer */
    await L.cat(p, 'colour'); await L.reveal(p, 'hsl'); await t.pause(900);
    await L.slide(p, L.track(p, 'hsl', 1), '75%', 12); await t.pause(300);
    await L.slide(p, L.track(p, 'hsl', 4), '30%', 12); await t.pause(800);
    await t.shot('grade-mixer', { el: '#xp-right [data-card="hsl"]', pad: 8, ring: '#xp-right [data-card="hsl"] .xp-seg', ringPad: 3 });
    /* Wheels */
    await L.reveal(p, 'color-grading'); await t.pause(900);
    await L.wheel(p, 'color-grading', 0, -0.6, 0.5);
    await L.wheel(p, 'color-grading', 2, 0.5, -0.5);
    await t.pause(900);
    await t.shot('grade-wheels', { el: '#xp-right [data-card="color-grading"]', pad: 8, ring: '#xp-right [data-card="color-grading"] .xp-wheels-grid', ringPad: 2 });
    /* White balance */
    await L.reveal(p, 'temperature'); await t.pause(900);
    await t.shot('grade-white-balance', { el: '#xp-right [data-card="temperature"]', pad: 8 });
    /* A built-in look (LUT) */
    await L.reveal(p, 'lut'); await t.pause(900);
    const sel = p.locator('#xp-right [data-card="lut"] select').first();
    await sel.selectOption({ label: 'Teal and orange' }); await t.pause(2200);
    await t.shot('grade-lut', { el: '#xp-right [data-card="lut"]', pad: 8, ring: sel, ringPad: 3 });
    await t.shot('grade-lut-result');
  }
};

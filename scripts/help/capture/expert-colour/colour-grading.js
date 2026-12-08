/* Colour grading: an S-curve, the blue curve, then colour wheels for shadows and highlights, then the split view. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'clip',
  viewport: { w: 1280, h: 900 },
  posterAt: 0.8,
  timeout: 60000,
  async run(p, base, t) {
    await L.start(p, t, '/assets/photos/collage/garden-05.jpg');
    await L.panes(p, {});
    await L.addFx(p, 'curves', {});
    await p.waitForTimeout(800);
    await L.cat(p, 'light'); await L.reveal(p, 'curves');
    await p.waitForTimeout(800);
    const SVG = '#xp-right [data-card="curves"] .xp-curve-svg';
    const svg = () => p.locator(SVG).first();
    /* A first, invisible edit makes the panel settle (a point on the diagonal). */
    await L.dragIn(p, svg(), 0.25, 0.75, 0.26, 0.74, 4); await L.dragIn(p, svg(), 0.26, 0.74, 0.25, 0.75, 4);
    await p.waitForTimeout(1200);
    await L.reveal(p, 'curves'); await p.waitForTimeout(500);
    await p.mouse.move(520, 800);
    await t.pause(900);
    t.mark('start');
    await t.pause(500);
    await L.dragIn(p, svg(), 0.25, 0.75, 0.25, 0.83, 22);
    await L.dragIn(p, svg(), 0.75, 0.25, 0.75, 0.15, 22);
    await t.tap(p.locator('#xp-right [data-card="curves"] .xp-curve-ch [data-ch="b"]'), 14);
    await t.pause(500);
    await L.dragIn(p, svg(), 0.5, 0.5, 0.5, 0.55, 20);
    await t.pause(700);
    await L.cat(p, 'colour'); await L.reveal(p, 'color-grading');
    await t.pause(1300);
    await L.wheel(p, 'color-grading', 0, -0.55, 0.45);
    await L.wheel(p, 'color-grading', 2, 0.5, -0.45);
    await t.pause(900);
    const sp = p.locator('#xp-right [data-xp-cmp="split"]').first();
    await p.locator('#xp-right').getByRole('button', { name: 'Scopes' }).first().click().catch(() => {});
    await t.pause(900);
    await t.tap(sp, 14); await t.pause(1700);
    await t.tap(sp, 6); await t.pause(900);
    await p.mouse.move(500, 700, { steps: 10 });
    await t.pause(700);
    t.mark('end');
  }
};

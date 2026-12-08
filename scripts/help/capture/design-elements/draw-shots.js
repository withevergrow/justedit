/* Draw panel: pens, a stroke on a photo, and finishing. */
'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await t.studio();
    await t.fromPhoto('/assets/photos/collage/people-07.jpg');
    await L.deselect(p);
    await L.hideToasts(p);
    await t.panel('draw');
    await p.mouse.move(1150, 760);
    await t.pause(900);
    await t.shot('draw-panel', { ring: '#sx-panel-body' });
    /* Choose a colour, then draw a loop around the family */
    await p.locator('#sx-panel-body button[aria-label*="#E0668E" i], #sx-panel-body button[title*="#E0668E" i]').first().click().catch(() => console.log('no swatch'));
    await t.pause(400);
    await t.slide(p.locator('#sx-panel-body input[type=range]:visible').first(), 14, 8);
    await t.pause(300);
    await p.mouse.move(620, 300);
    await p.mouse.down();
    const pts = [];
    for (let a = 0; a <= 360; a += 12) { const r = a * Math.PI / 180; pts.push([850 + 300 * Math.cos(r - 2.6), 450 + 200 * Math.sin(r - 2.6)]); }
    for (const [x, y] of pts) await p.mouse.move(x, y, { steps: 3 });
    await p.mouse.up();
    await t.pause(900);
    await t.shot('draw-stroke');
    await p.locator('button:visible', { hasText: /^\s*Done\s*$/ }).first().click();
    await t.pause(1000);
    await t.shot('draw-done');
  }
};

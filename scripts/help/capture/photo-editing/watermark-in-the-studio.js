/* Watermark in the studio: type a name, set the size, add it in a corner, and add it. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'clip',
  posterAt: 0.92,
  async run(p, base, t) {
    await L.start(p, t, '/assets/photos/collage/garden-05.jpg');
    await t.panel('apps', { app: 'watermark' });
    await p.mouse.move(1100, 720);
    await t.pause(1400);
    t.mark('start');
    await t.pause(400);
    const input = p.locator('#sx-panel-body input.sx-input').first();
    await t.tap(input, 14);
    await p.keyboard.press('Control+A');
    await p.keyboard.type('Maple Street Bakery', { delay: 55 });
    await t.pause(400);
    await t.slide(L.slider(p, 'Size'), 48, 18);
    await t.pause(400);
    await t.tap(p.getByRole('button', { name: 'Add watermark' }), 16);
    await t.pause(1500);
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await p.mouse.move(1150, 740, { steps: 10 });
    await t.pause(1600);
    t.mark('end');
  }
};

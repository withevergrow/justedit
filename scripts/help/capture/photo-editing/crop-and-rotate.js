/* Crop and rotate: crop to a square with the ratio buttons, then rotate and flip. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'clip',
  posterAt: 0.9,
  async run(p, base, t) {
    await L.start(p, t, '/assets/photos/collage/people-08.jpg');
    await t.panel('photo', { tab: 'adjust' });
    await p.mouse.move(1100, 720);
    await t.pause(1400);
    t.mark('start');
    await t.pause(400);
    await t.tap(p.locator('#sx-panel-body .sx-quick-btn:has-text("Crop")').first(), 18);
    await t.pause(900);
    await t.tap(p.getByRole('button', { name: '1:1', exact: true }).first(), 14);
    await t.pause(1100);
    await t.tap(p.getByRole('button', { name: 'Done', exact: true }).first(), 14);
    await t.pause(1000);
    await t.tap(p.locator('#sx-panel-body .sx-quick-btn:has-text("Rotate")').first(), 16);
    await t.pause(900);
    await t.tap(p.locator('#sx-panel-body .sx-quick-btn:has-text("Flip")').first(), 12);
    await t.pause(1000);
    await p.mouse.move(1150, 740, { steps: 10 });
    await t.pause(700);
    t.mark('end');
  }
};

/* Crop and rotate: where Crop lives, the crop bar, a crop under way, and rotate and flip. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, t, '/assets/photos/collage/people-08.jpg');
    await L.selectPhoto(p);
    await t.shot('crop-toolbar', { ring: p.locator('button:visible:has-text("Crop")').first() });
    await t.panel('photo', { tab: 'adjust' });
    await t.pause(500);
    await t.tap(p.locator('#sx-panel-body .sx-quick-btn:has-text("Crop")').first(), 6);
    await t.pause(900);
    await p.mouse.move(1150, 760);
    await t.shot('crop-start', { ring: p.getByRole('button', { name: 'Free', exact: true }).first() });
    await t.tap(p.getByRole('button', { name: '1:1', exact: true }).first(), 6);
    await p.mouse.move(1150, 760);
    await t.pause(900);
    await t.shot('crop-square', { ring: [p.getByRole('button', { name: '1:1', exact: true }).first(), p.getByRole('button', { name: 'Done', exact: true }).first()] });
    await t.tap(p.getByRole('button', { name: 'Done', exact: true }).first(), 6);
    await t.pause(3000);
    await p.mouse.move(1150, 760);
    await t.shot('crop-done');
    await t.tap(p.locator('#sx-panel-body .sx-quick-btn:has-text("Rotate")').first(), 6);
    await p.mouse.move(1150, 760);
    await t.pause(900);
    await t.shot('crop-rotated', { ring: p.locator('#sx-panel-body .sx-quick-btn:has-text("Rotate")').first() });
  }
};

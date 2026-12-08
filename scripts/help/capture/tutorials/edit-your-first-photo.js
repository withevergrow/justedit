/* Edit your first photo: open it, Auto, brighter and warmer, crop to a square, download. */
'use strict';
const L = require('./_lib.js');
const P = require('./_photo.js');
module.exports = {
  kind: 'clip',
  posterAt: 0.9,
  async run(p, base, t) {
    await t.studio('/studio/');
    await L.noToasts(p);
    await p.mouse.move(900, 600);
    await t.pause(1500);
    t.mark('start');
    await t.pause(400);
    await P.openPhoto(p, t, true);
    await t.tap(p.locator('button:visible', { hasText: /^\s*Edit photo\s*$/ }).first(), 16);
    await t.pause(1000);
    await t.tap(p.locator('#sx-panel-body button:has-text("Auto")').first(), 16);
    await t.pause(1200);
    await t.tap(p.locator('button:visible:has-text("Crop") >> nth=0').first(), 16);
    await t.pause(900);
    await t.tap(p.getByRole('button', { name: '1:1', exact: true }).first(), 14);
    await t.pause(1000);
    await t.tap(p.getByRole('button', { name: 'Done', exact: true }).first(), 14);
    await t.pause(900);
    await L.deselect(p);
    await t.tap(p.locator('#sx-head [data-cmd=export]'), 18);
    await p.mouse.move(700, 300, { steps: 8 });
    await t.pause(900);
    await t.tap(p.locator('#sx-panel-body .sx-seg button', { hasText: /^JPG$/ }).first(), 14);
    await t.pause(700);
    p.on('download', () => {});
    await t.tap(p.locator('#sx-panel-body .sxe-actions [data-act=download]'), 16);
    await t.pause(1600);
    t.mark('end');
  }
};

/* The Effects panel for a shape and for a photo. */
'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await t.studio();
    await t.fromPhoto('/assets/photos/collage/travel-07.jpg');
    await L.hideToasts(p);
    await t.panel('elements', { tab: 'shapes' });
    await p.locator('.el-sgrid .sx-tile[aria-label="Rounded square"], .el-sgrid .sx-tile[aria-label="Circle"]').first().click();
    await t.pause(900);
    await L.btn(p, 'Effects').click();
    await t.pause(1200);
    await p.mouse.move(1150, 760);
    await t.shot('effects-panel', { ring: L.btn(p, 'Effects') });
    await L.scrollPanel(p, 600);
    await t.pause(500);
    await t.shot('effects-panel-more');
    /* Apply a Lift shadow and the Multiply blend */
    await L.scrollPanel(p, 0);
    await t.pause(300);
    await p.locator('#sx-panel-body button:has-text("Lift")').first().click();
    await t.pause(900);
    await p.locator('#sx-panel-body button:has-text("Multiply")').first().click();
    await t.pause(900);
    await t.pause(500);
    await t.shot('effects-applied');
  }
};

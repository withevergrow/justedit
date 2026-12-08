/* Your first collage: Apps, Collage, four photos from this device, Make collage, round the corners, download. */
'use strict';
const C = require('./_collage.js');
const L = require('./_lib.js');
module.exports = {
  kind: 'clip',
  posterAt: 0.9,
  async run(p, base, t) {
    await t.studio('/studio/?new=1080x1080');
    await p.waitForTimeout(1200);
    await L.noToasts(p);
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await p.evaluate(() => LE.modules.needAll(['collage']));
    await p.mouse.move(640, 700);
    await t.pause(1000);
    t.mark('start');
    await t.pause(500);
    await t.tap(p.locator('.sx-rail-btn', { hasText: 'Apps' }), 16);
    await t.pause(700);
    await t.tap(p.locator('.sxm-app').filter({ hasText: 'Collage' }).first(), 14);
    await p.waitForSelector('.sx-cl-sources');
    await t.pause(900);
    await C.pickPhotos(p, t, C.PHOTOS, { move: true });
    await t.pause(500);
    await C.make(p, t, { move: true });
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await t.pause(1200);
    /* A different layout */
    const lay = p.locator('.sx-cl-layouts button');
    await t.tap(lay.nth(1), 16);
    await t.pause(1200);
    await C.reveal(p, '.sx-cl-fold', 380);
    const radius = p.locator('#sx-panel-body input[aria-label="Corner radius"]:visible').first();
    await radius.scrollIntoViewIfNeeded();
    await t.slide(radius, 50, 22);
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await t.pause(900);
    await t.tap(p.locator('#sx-head [data-cmd=export]'), 18);
    await p.mouse.move(700, 300, { steps: 8 });
    await t.pause(900);
    await t.tap(p.locator('#sx-panel-body .sx-seg button', { hasText: /^JPG$/ }).first(), 14);
    await t.pause(600);
    p.on('download', () => {});
    await t.tap(p.locator('#sx-panel-body .sxe-actions [data-act=download]'), 16);
    await t.pause(1600);
    t.mark('end');
  }
};

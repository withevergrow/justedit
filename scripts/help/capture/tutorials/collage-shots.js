'use strict';
const C = require('./_collage.js');
const L = require('./_lib.js');
const slider = (n) => '#sx-panel-body .sx-slider:has(input[aria-label="' + n + '"])';
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await t.studio('/studio/?new=1080x1080');
    await t.pause(1500);
    await L.noToasts(p);
    await t.panel('apps');
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await t.pause(700);
    await t.shot('collage-apps', { ring: [p.locator('.sxm-app').filter({ hasText: 'Collage' }).first()] });
    await C.openBuilder(p, t);
    await C.pickPhotos(p, t);
    await t.shot('collage-photos', { ring: '.sx-cl-sources' });
    await t.shot('collage-make', { ring: ['.sx-cl-aspects', '.sx-cl-go'] });
    await C.make(p, t);
    await p.mouse.move(1180, 760);
    await t.shot('collage-layouts', { ring: ['.sx-cl-layouts'] });
    await p.locator('.sx-cl-layouts button').nth(1).click();
    await t.pause(1000);
    const radius = p.locator('#sx-panel-body input[aria-label="Corner radius"]:visible').first();
    await C.reveal(p, '.sx-cl-fold', 380);
    await radius.scrollIntoViewIfNeeded();
    await t.slide(radius, 50, 6);
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await t.pause(700);
    await t.shot('collage-corners', { ring: [slider('Corner radius')], ringPad: 4 });
    await p.locator('#sx-head [data-cmd=export]').click();
    await t.pause(900);
    await p.locator('#sx-panel-body .sx-seg button', { hasText: /^JPG$/ }).first().click();
    await t.pause(600);
    await t.shot('collage-download', { ring: ['#sx-panel-body .sx-seg button:has-text("JPG")', '#sx-panel-body .sxe-actions [data-act=download]'] });
  }
};

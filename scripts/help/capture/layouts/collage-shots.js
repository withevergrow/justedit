/* Collage maker pictures, in the order of the guide. */
'use strict';
const C = require('./_collage.js');

const slider = (n) => '#sx-panel-body .sx-slider:has(input[aria-label="' + n + '"])';

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    /* 1. Where the collage maker lives: the Apps panel of the Design Studio, with a blank page open. */
    await t.studio('/studio/?new=1080x1080');
    await t.pause(1500);
    await t.panel('apps');
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await t.pause(700);
    await t.shot('collage-open', { ring: ['.sx-rail-btn.is-on, .sx-rail-btn[aria-pressed="true"], .sx-rail-btn:has-text("Apps")', p.locator('.sxm-app').filter({ hasText: 'Collage' }).first()] });

    /* 2. The builder: choose photos, then the size. */
    await C.openBuilder(p, t);
    await C.pickPhotos(p, t);
    await t.shot('collage-add', { ring: '.sx-cl-sources' });
    await t.shot('collage-size', { ring: ['.sx-cl-aspects', '.sx-cl-go'] });
    await C.make(p, t);
    await t.shot('collage-layouts', { ring: ['.sx-cl-styles', '.sx-cl-layouts'] });

    /* 3. Spacing and corners. */
    const radius = p.locator('#sx-panel-body input[aria-label="Corner radius"]:visible').first();
    await C.reveal(p, '.sx-cl-fold', 380);
    await radius.scrollIntoViewIfNeeded();
    await t.slide(radius, 50, 6);
    await t.slide(p.locator('#sx-panel-body input[aria-label="Between photos"]:visible').first(), 30, 6);
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await t.pause(600);
    await t.shot('collage-corners', { ring: [slider('Corner radius'), slider('Between photos')], ringPad: 4 });
  }
};

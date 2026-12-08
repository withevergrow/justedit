/* Add photos to a design: the Photos panel, a photo added on top, Replace, and Crop. */
'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await t.studio();
    await t.fromPhoto('/assets/photos/collage/travel-07.jpg');
    await t.panel('photos');
    await L.deselect(p);
    await L.hideToasts(p);
    await t.pause(600);
    await t.shot('photos-panel', { ring: ['#sx-panel-body button:has-text("Add photos")', '#sx-panel-body .pk-cell >> nth=1'] });
    /* One click adds a photo on top of the design */
    await p.locator('#sx-panel-body .pk-cell').nth(4).click();
    await t.pause(1200);
    await p.evaluate(() => document.querySelectorAll('.sx-toast').forEach((e) => e.remove()));
    await t.shot('photos-added');
    /* Replace */
    await L.btn(p, 'Replace').click();
    await t.pause(800);
    await t.shot('photos-replace-dialog');
    await p.getByText('Stock photos', { exact: true }).last().click();
    await t.pause(1500);
    await t.shot('photos-replace-stock');
    await p.locator('.lsg-tile .lsg-quick').first().click({ force: true });
    await t.pause(1500);
    if (await p.getByText('Replace photo', { exact: true }).count()) { await p.locator('button:visible', { hasText: /^\s*Close\s*$/ }).last().click(); await t.pause(500); }
    await t.shot('photos-replaced', { ring: L.btn(p, 'Replace') });
    /* Crop */
    await L.btn(p, 'Crop').click();
    await t.pause(1000);
    await t.shot('photos-crop', { ring: ['button:has-text("1:1")', 'button:has-text("Done")'] });
    await p.locator('button:visible', { hasText: /^\s*1:1\s*$/ }).first().click();
    await t.pause(800);
    await p.locator('button:visible', { hasText: /^\s*Done\s*$/ }).first().click();
    await t.pause(900);
    await t.shot('photos-cropped');
  }
};

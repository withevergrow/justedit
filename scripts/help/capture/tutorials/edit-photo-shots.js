'use strict';
const L = require('./_lib.js');
const P = require('./_photo.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await t.studio('/studio/');
    await L.noToasts(p);
    await t.pause(1200);
    await t.shot('edit-photo-home', { ring: p.locator('button:visible, a:visible', { hasText: /Open a photo/ }).first() });
    await P.openPhoto(p, t);
    await t.shot('edit-photo-opened', { ring: p.locator('button:visible', { hasText: /^\s*Edit photo\s*$/ }).first() });
    await p.locator('button:visible', { hasText: /^\s*Edit photo\s*$/ }).first().click();
    await p.mouse.move(1150, 760);
    await t.pause(1200);
    await t.shot('edit-photo-panel', { ring: p.locator('#sx-panel-body button:has-text("Auto")').first() });
    await p.locator('#sx-panel-body button:has-text("Auto")').first().click();
    await t.pause(900);
    await p.mouse.move(1150, 760);
    await t.pause(900);
    await p.locator('button:visible:has-text("Crop") >> nth=0').first().click();
    await t.pause(900);
    await p.getByRole('button', { name: '1:1', exact: true }).first().click();
    await p.mouse.move(1150, 760);
    await t.pause(900);
    await t.shot('edit-photo-crop', { ring: [p.getByRole('button', { name: '1:1', exact: true }).first(), p.getByRole('button', { name: 'Done', exact: true }).first()] });
    await p.getByRole('button', { name: 'Done', exact: true }).first().click();
    await t.pause(900);
    await L.deselect(p);
    await p.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); c.cmd('fit'); });
    await t.pause(800);
    await t.shot('edit-photo-cropped');
    await p.locator('#sx-head [data-cmd=export]').click();
    await t.pause(900);
    await p.locator('#sx-panel-body .sx-seg button', { hasText: /^JPG$/ }).first().click();
    await t.pause(700);
    await t.shot('edit-photo-download', { ring: ['#sx-panel-body .sx-seg button:has-text("JPG")', '#sx-panel-body .sxe-actions [data-act=download]'] });
  }
};

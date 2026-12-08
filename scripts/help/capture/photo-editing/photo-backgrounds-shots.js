/* Photo backgrounds: put a cut-out subject on a colour, on a blurred copy of the photo, on a gradient or a photo; blur the background directly. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, t);
    await p.evaluate(() => LE.modules.needAll(['cutout']));
    await p.evaluate(async () => { const c = window.LEStudio, l = c.scene.layers().find((x) => x.type === 'image'); c.scene.select([l.id]); await window.LEStudioCutout.run(null, { quiet: true }); });
    await t.pause(800);
    await L.selectPhoto(p);
    await t.panel('cutout');
    await t.pause(900);
    await p.locator('#sx-panel-body').evaluate((e) => { e.scrollTop = e.scrollHeight; });
    await t.pause(500);
    await t.shot('bg-put-on', { el: '#sx-panel', pad: 6, ring: '#sx-panel-body .sxc-put' });
    await p.locator('#sx-panel-body .sxc-put button:has-text("Blurred photo")').click();
    await t.pause(1800);
    await p.mouse.move(1150, 740);
    await t.shot('bg-blurred', { ring: '#sx-panel-body .sxc-put' });
    await p.locator('#sx-panel-body .sxc-put button:has-text("Colour")').click();
    await t.pause(1200);
    await p.mouse.move(1150, 740);
    await t.shot('bg-colour-chips', { ring: '#sx-panel-body .sxc-colors' });
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await t.panel('background');
    await t.pause(900);
    await p.mouse.move(1150, 740);
    await t.shot('bg-panel', { ring: p.getByText('Choose a type').first() });
    await p.locator('#sx-panel-body').getByText('Gradient', { exact: true }).first().click();
    await t.pause(1300);
    await p.mouse.move(1150, 740);
    await t.shot('bg-gradient');
    await t.panel('background');
    await p.locator('#sx-panel-body').getByText('Photo', { exact: true }).first().click();
    await t.pause(1500);
    await p.mouse.move(1150, 740);
    await t.shot('bg-photo');
    /* Blur the background of a photo that has no cut-out. */
    await L.start(p, t);
    await L.selectPhoto(p);
    await t.panel('photo', { page: 'effects', focus: 'photo', fx: 'blurbg' });
    await t.pause(1500);
    await p.mouse.move(1150, 740);
    await t.shot('bg-blur-panel', { ring: '#sx-panel-body .sx-seg-sm' });
    await p.getByRole('button', { name: 'Apply background blur' }).click();
    await p.waitForFunction(() => !document.querySelector('.sx-busy, .le-busy'), null, { timeout: 60000 }).catch(() => {});
    await t.pause(6000);
    await p.mouse.move(1150, 740);
    await t.shot('bg-blur-result');
  }
};

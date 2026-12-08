/* Thumbnail maker pictures: photo, headline, cut out, eight layouts, the finished thumbnail. */
'use strict';
const S = require('./_studio.js');

module.exports = {
  kind: 'shots',
  timeout: 120000,
  async run(p, base, t) {
    await S.photoDesign(p, t, 'people-07');
    await p.evaluate(() => LE.modules.needAll(['cutout']));
    await p.waitForFunction(() => window.LEStudioCutout);
    await t.panel('apps');
    await t.shot('thumbnail-apps', { ring: p.locator('.sxm-app').filter({ hasText: 'Thumbnail' }).first() });
    await p.locator('.sxm-app').filter({ hasText: 'Thumbnail' }).first().click();
    await p.waitForSelector('.sxc-tk-head', { timeout: 20000 });
    await t.pause(1200);
    await p.locator('.sxc-tk-head').fill('Our best day');
    await t.pause(500);
    await t.shot('thumbnail-start', { ring: ['.sxc-tk-photos', p.getByRole('button', { name: 'Cut out the subject' })] });

    await p.getByRole('button', { name: 'Cut out the subject' }).click();
    await t.pause(1500);
    await t.shot('thumbnail-cutting', { ring: '.sxc-progress' });
    await p.waitForSelector('.sxc-tk-card', { timeout: 80000 });
    await p.waitForFunction(() => document.querySelectorAll('.sxc-tk-canvas').length >= 8, null, { timeout: 40000 });
    await p.locator('.sxc-tk-head').fill('Our best day');
    await p.waitForTimeout(1500);
    await p.waitForFunction(() => document.querySelectorAll('.sxc-tk-canvas').length >= 8, null, { timeout: 40000 });
    await t.pause(1000);
    await S.reveal(p, '.sxc-tk-head', 160);
    await t.shot('thumbnail-headline', { ring: '.sxc-tk-head', ringPad: 4 });
    await S.reveal(p, '.sxc-tk-grid', 200);
    await t.shot('thumbnail-layouts', { ring: '.sxc-tk-grid', ringPad: 2 });

    await p.locator('.sxc-tk-card').nth(2).click();
    await p.waitForFunction(() => window.LEStudio.scene.toJSON().width === 1280, null, { timeout: 30000 });
    await t.pause(2000);
    await p.evaluate(() => { window.LEStudio.scene.select([]); window.LEStudio.cmd('fit'); });
    await t.pause(900);
    await t.shot('thumbnail-result');
  }
};

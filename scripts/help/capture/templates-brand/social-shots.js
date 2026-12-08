'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await t.studio('/studio/?tool=templates&size=li-banner');
    await p.waitForSelector('#sx-panel-body .tpg-card', { timeout: 25000 });
    await t.pause(2500);
    await t.shot('social-banners', { ring: '#sx-panel-body .tpg-size' });
    await p.locator('#sx-panel-body .tpg-size').click();
    await t.pause(1000);
    await p.locator('#sx-panel-body .tpg-size').click();
    await t.pause(1200);
    await t.shot('social-size-list');
    await p.locator('#sx-panel-body .pk-page .pk-row-main', { hasText: 'Story / Reel' }).first().click();
    await p.waitForSelector('#sx-panel-body .tpg-card', { timeout: 20000 });
    await t.pause(2200);
    await t.shot('social-stories');
    await p.locator('#sx-panel-body .tpg-size').click();
    await t.pause(900);
    await p.locator('#sx-panel-body .tpg-size').click();
    await t.pause(900);
    await p.locator('#sx-panel-body .pk-page .pk-row-main', { hasText: 'YouTube thumbnail' }).first().click();
    await p.waitForSelector('#sx-panel-body .tpg-card', { timeout: 20000 });
    await t.pause(2200);
    await t.tap(p.locator('#sx-panel-body .tpg-card[data-tpl]').first());
    await p.waitForFunction(() => window.LEStudio.S.project && window.LEStudio.scene.layers().length > 2, null, { timeout: 25000 });
    await t.pause(3500);
    await t.shot('social-applied');
  }
};

'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await t.studio('/studio/?tool=templates&cat=wedding');
    await p.waitForSelector('#sx-panel-body .tpg-trads .tpg-chip', { timeout: 25000 });
    await t.pause(2500);
    await t.shot('wedding-open', { ring: '#sx-panel-body .tpg-chips .tpg-chip:has-text("Wedding")' });
    await t.shot('wedding-traditions', { ring: '#sx-panel-body .tpg-trads' });
    await p.locator('#sx-panel-body .tpg-trads .tpg-chip', { hasText: 'Sikh' }).click();
    await p.evaluate(() => { const r = document.querySelector('#sx-panel-body .tpg-trads'); r.scrollLeft = 0; });
    await t.pause(1800);
    await t.shot('wedding-sikh', { ring: '#sx-panel-body .tpg-trads' });
    await t.tap(p.locator('#sx-panel-body .tpg-card[data-tpl]').first());
    await p.waitForFunction(() => window.LEStudio.S.project && window.LEStudio.scene.layers().length > 2, null, { timeout: 25000 });
    await t.pause(3500);
    await t.shot('wedding-applied');
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await t.tap(p.locator('button[data-cmd="pagesPanel"]'));
    await t.pause(1500);
    await t.shot('wedding-pages', { ring: [p.locator('button[data-cmd="pagesPanel"]'), p.getByRole('button', { name: 'Duplicate' }).first()] });
  }
};

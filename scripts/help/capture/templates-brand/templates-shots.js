'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.blank(p, t);
    await t.shot('templates-open', { ring: L.rail(p, 'Templates') });
    await t.tap(L.rail(p, 'Templates'));
    await p.waitForSelector('#sx-panel-body .tpg-card', { timeout: 25000 });
    await t.pause(1500);
    await t.shot('templates-browse', { ring: '#sx-panel-body .tpg-chiprow' });
    await p.locator('#sx-panel-body .tpg-search input').fill('birthday');
    await t.pause(1500);
    await t.shot('templates-search', { ring: '#sx-panel-body .tpg-search' });
    await p.locator('#sx-panel-body .tpg-size').click();
    await t.pause(1200);
    await t.shot('templates-sizes');
  }
};

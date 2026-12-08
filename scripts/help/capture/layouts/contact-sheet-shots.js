/* Contact sheet: Apps, Contact sheet, for a design that holds several photos. */
'use strict';
const C = require('./_collage.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.built(p, t, ['people-07', 'travel-07', 'garden-05', 'garden-02', 'nature-01', 'people-02']);
    await p.evaluate(() => { window.LEStudio.scene.select([]); window.LEStudio.cmd('fit'); });
    await t.panel('apps');
    await p.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 160; });
    await t.pause(500);
    await t.shot('contact-apps', { ring: p.locator('.sxm-app').filter({ hasText: 'Contact sheet' }).first() });
    await p.locator('.sxm-app').filter({ hasText: 'Contact sheet' }).first().click();
    await p.waitForSelector('#sx-panel-body .sx-slider', { timeout: 20000 });
    await t.pause(1000);
    await t.slide(p.locator('#sx-panel-body input[aria-label="Columns"]:visible').first(), 4, 8);
    await t.pause(600);
    await t.shot('contact-panel', { ring: ['#sx-panel-body .sx-slider', p.getByRole('button', { name: 'Download contact sheet' })], ringPad: 4 });
  }
};

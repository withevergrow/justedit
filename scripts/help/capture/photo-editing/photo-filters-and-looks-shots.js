/* Filters and Looks: the tabs, one filter applied with its strength, the applied list, and a look with Strength. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, t);
    await t.panel('photo', { tab: 'filters' });
    await t.pause(2500);
    await p.mouse.move(1150, 740);
    await t.shot('filters-tab', { ring: p.locator('#sx-panel button:has-text("Filters")').first() });
    await p.locator('#sx-panel-body button:has-text("Window Light")').first().click();
    await p.mouse.move(1150, 740);
    await t.pause(1800);
    await t.shot('filters-applied', { ring: '#sx-panel-body button:has-text("Remove all")' });
    await p.locator('#sx-panel-body details:has-text("More portrait looks") > summary').first().click({ position: { x: 20, y: 12 } }).catch(() => {});
    await p.mouse.move(1150, 740);
    await t.pause(1500);
    await t.shot('filters-more', { el: '#sx-panel', pad: 6 });
    await t.panel('photo', { tab: 'looks' });
    await t.pause(2200);
    await p.mouse.move(1150, 740);
    await t.shot('looks-tab');
    await p.locator('#sx-panel-body').getByText('Golden Hour', { exact: true }).first().click();
    await p.mouse.move(1150, 740);
    await t.pause(2200);
    await t.shot('looks-applied', { ring: '#sx-panel-body input[type=range]' });
    await p.locator('#sx-panel-body input[type=search], #sx-panel-body input[placeholder*="Search"]').first().click();
    await p.keyboard.type('wedding', { delay: 40 });
    await t.pause(1500);
    await t.shot('looks-search');
  }
};

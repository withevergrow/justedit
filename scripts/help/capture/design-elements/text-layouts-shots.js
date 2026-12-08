/* Text layouts: the picker and one applied to the page. */
'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.blank(p, t);
    await L.hideToasts(p);
    await t.panel('text');
    await p.mouse.move(1150, 760);
    await t.pause(800);
    await L.scrollPanel(p, 330);
    await t.pause(500);
    await t.shot('text-layouts', { ring: '#sx-panel-body' });
    await p.locator('#sx-panel-body button:has-text("Classic hierarchy")').first().click();
    await t.pause(1500);
    await t.shot('text-layout-applied');
  }
};

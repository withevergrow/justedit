/* Download a design: open Download, choose JPG, a larger size and a quality, then download. Ends on the app's own
   "Downloaded" message. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'clip',
  posterAt: 0.8,
  async run(p, base, t) {
    await L.photoDesign(p, t, {});
    await p.evaluate(() => window.LEStudio.openPanel('export')); await t.pause(900);
    await p.evaluate(() => window.LEStudio.closePanel()); await t.pause(500);
    await p.mouse.move(700, 450);
    t.mark('start');
    await t.pause(600);
    await t.tap(p.locator('#sx-head [data-cmd=export]'), 18);
    await p.mouse.move(700, 300, { steps: 8 });
    await t.pause(900);
    const seg = (name) => p.locator('#sx-panel-body .sx-seg button', { hasText: new RegExp('^' + name + '$') }).first();
    await t.tap(seg('JPG'), 16);
    await t.pause(700);
    await t.tap(p.locator('#sx-panel-body .sx-chip', { hasText: /^2×/ }).first(), 14);
    await t.pause(700);
    const q = p.locator('#sx-panel-body input[type=range]').first();
    await t.slide(q, 80, 18);
    await t.pause(900);
    await t.tap(p.locator('#sx-panel-body .sxe-actions [data-act=download]'), 16);
    await t.pause(1500);
    t.mark('end');
  }
};

/* Glass and light clip: Apps, Glass and light, Randomise a background, Randomise again, Add as background. */
'use strict';
const L = require('./_lib.js');
const P = '#sx-panel-body';
module.exports = {
  kind: 'clip',
  timeout: 150000,
  posterAt: 0.97,
  async run(p, base, t) {
    await L.blank(p, t);
    await t.panel('apps');
    await t.pause(400);
    t.mark('start');
    const row = L.appRow(p, 'Glass and light');
    await row.scrollIntoViewIfNeeded();
    await t.pause(500);
    await t.tap(row);
    await p.waitForSelector(P + ' .bgx-tile img[src]', { timeout: 40000 });
    await t.pause(3000);
    await t.tap(p.locator(P + ' .bgx-tile[data-look="reeded"]'));
    await p.waitForSelector(P + ' .bgx-randomise', { timeout: 20000 });
    await t.pause(1800);
    await t.tap(p.locator(P + ' .bgx-randomise'));
    await t.pause(1800);
    await t.tap(p.locator(P + ' .bgx-randomise'));
    await t.pause(1800);
    await t.tap(p.locator('.pk-footer button', { hasText: 'Add as background' }));
    await t.pause(2800);
    t.mark('end');
  }
};

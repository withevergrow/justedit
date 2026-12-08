/* Pattern maker clip: Apps, Pattern maker, pick a ready-made pattern, shuffle, a colour set, use as background. */
'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'clip',
  timeout: 150000,
  posterAt: 0.97,
  async run(p, base, t) {
    await L.blank(p, t);
    await t.panel('apps');
    await t.pause(400);
    t.mark('start');
    const row = p.locator('.sxm-app').filter({ hasText: 'Pattern maker' }).first();
    await row.scrollIntoViewIfNeeded();
    await t.pause(500);
    await t.tap(row);
    await p.waitForSelector('#sx-modal .sxp-apply:not([disabled])', { timeout: 40000 });
    await t.pause(1800);
    await t.tap(p.locator('#sx-modal').getByText('Island hop').first());
    await t.pause(1800);
    await t.tap(p.locator('#sx-modal').getByRole('button', { name: 'Shuffle' }).first());
    await t.pause(1500);
    await t.tap(p.locator('#sx-modal').getByRole('button', { name: 'Shuffle' }).first());
    await t.pause(1500);
    await t.tap(p.locator('#sx-modal').getByRole('button', { name: 'Use as background' }).first());
    await t.pause(2500);
    t.mark('end');
  }
};

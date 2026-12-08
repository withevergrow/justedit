/* Gradient backgrounds clip: Apps, Gradient backgrounds, tap a gradient, tap again to fine-tune, change shape, shuffle, a slider. */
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
    const row = L.appRow(p, 'Gradient backgrounds');
    await row.scrollIntoViewIfNeeded();
    await t.pause(500);
    await t.tap(row);
    await p.waitForSelector('#sx-panel-body img', { timeout: 20000 });
    await t.pause(3000);
    const tile = p.locator('#sx-panel-body').getByText('Chroma', { exact: true }).first();
    await t.tap(tile);
    await t.pause(1600);
    await t.tap(tile);
    await t.pause(1400);
    await t.tap(p.locator('#sx-panel-body').getByRole('button', { name: 'Shuffle' }).first());
    await t.pause(1400);
    await t.tap(p.locator('#sx-panel-body').getByText('Aurora', { exact: true }).first());
    await t.pause(1500);
    await t.tap(p.locator('#sx-panel-body').getByRole('button', { name: 'Random colours' }).first());
    await t.pause(1500);
    await t.tap(p.locator('#sx-panel-body').getByRole('button', { name: 'Reverse' }).first());
    await t.pause(1800);
    t.mark('end');
  }
};

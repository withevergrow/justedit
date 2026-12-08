/* Waves and shapes clip: Apps, Waves and shapes, tap Layered peaks, change a slider, shuffle, colours. */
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
    const row = L.appRow(p, 'Waves and shapes');
    await row.scrollIntoViewIfNeeded();
    await t.pause(500);
    await t.tap(row);
    await p.waitForSelector('#sx-panel-body img', { timeout: 20000 });
    await t.pause(2500);
    await t.tap(p.locator('#sx-panel-body').getByText('Layered peaks', { exact: true }).first());
    await t.pause(2000);
    const sl = p.locator('#sx-panel-body input[type=range]').first();
    await t.slide(sl, 8);
    await t.pause(1200);
    await t.tap(p.locator('#sx-panel-body').getByRole('button', { name: 'Shuffle' }).first());
    await t.pause(1600);
    await t.tap(p.locator('#sx-panel-body').getByRole('button', { name: 'Random colours' }).first());
    await t.pause(2200);
    t.mark('end');
  }
};

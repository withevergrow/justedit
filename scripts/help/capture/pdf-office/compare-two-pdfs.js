/* Compare two PDFs clip: choose the older and newer file, compare, open a change, look at the picture view. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'clip',
  posterAt: 0.88,
  async run(p, base, t) {
    await L.job(p, base, 'panel=office&job=compare');
    await p.mouse.move(640, 600);
    await t.pause(900);
    t.mark('start');
    await L.pick(p, t, L.chooseBtn(p, 0), L.fx('contract-v1.pdf'));
    await L.pick(p, t, L.chooseBtn(p, 1), L.fx('contract-v2.pdf'));
    await t.pause(500);
    await t.tap(p.locator('.po-go'), 18);
    await p.waitForSelector('.po-change', { timeout: 60000 });
    await t.pause(1600);
    await t.tap(p.locator('.po-special-row').nth(1), 18);
    await p.waitForSelector('.po-vis canvas');
    await t.pause(1500);
    await t.tap(p.locator('.po-vis-bar .ps-seg button', { hasText: 'Difference' }), 16);
    await p.waitForSelector('.po-vis canvas');
    await t.pause(1800);
    await t.tap(p.locator('.po-vis-bar .ps-seg button', { hasText: 'Overlay' }), 16);
    await t.pause(1600);
    t.mark('end');
  }
};

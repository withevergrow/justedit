/* Build a PDF pack clip: add three files, set a cover title, reorder, build. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'clip',
  posterAt: 0.62,
  async run(p, base, t) {
    await L.job(p, base, 'panel=office&job=bundle');
    await p.mouse.move(640, 600);
    await t.pause(900);
    t.mark('start');
    await L.pick(p, t, '[data-po="bundle-add"]', ['bundle-letter.pdf', 'bundle-terms.pdf', 'bundle-invoice.pdf'].map(L.fx));
    await p.waitForFunction(() => document.querySelectorAll('.po-plan-list li').length >= 5);
    await t.pause(1200);
    await t.type('[data-k="cover-title"]', 'Maple Street Bakery pack', 45);
    await t.pause(1000);
    await t.tap(p.locator('.po-item:nth-child(3) [aria-label="Move up"]'), 16);
    await t.pause(1500);
    await t.tap(p.locator('.po-go'), 18);
    await p.waitForTimeout(800);
    await p.waitForFunction(() => { const g = document.getElementById('ps-progress'); return !g || g.hidden; }, null, { timeout: 90000 }).catch(() => {});
    await t.pause(2000);
    t.mark('end');
  }
};

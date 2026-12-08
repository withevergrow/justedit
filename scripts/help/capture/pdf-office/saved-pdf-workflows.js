/* Saved workflows clip: open a contract, pick the numbered draft workflow, run it. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'clip',
  posterAt: 0.92,
  async run(p, base, t) {
    await L.start(p, base);
    await L.choose(p, t, L.fx('contract-v1.pdf'));
    await L.noHint(p);
    await p.mouse.move(40, 440);
    t.mark('start');
    await t.pause(600);
    await t.tap(p.locator('#ps-rail > button[data-panel="tools"]'), 16);
    await t.pause(900);
    const e = p.getByRole('button', { name: 'Saved workflows' });
    await e.scrollIntoViewIfNeeded();
    await t.tap(e, 16);
    await p.waitForSelector('.po-wf');
    await t.pause(1400);
    await t.tap(p.locator('.po-wf[data-wf="numbered-draft"]'), 16);
    await t.pause(1300);
    await p.locator('.po-body').evaluate((b) => b.scrollTo({ top: 420, behavior: 'smooth' }));
    await t.pause(1800);
    await t.tap(p.locator('.po-go'), 18);
    await p.waitForTimeout(800);
    await p.waitForFunction(() => { const g = document.getElementById('ps-progress'); return !g || g.hidden; }, null, { timeout: 90000 }).catch(() => {});
    await t.pause(2600);
    t.mark('end');
  }
};

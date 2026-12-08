/* Themes and appearance: the header button, the Appearance dialog, Dark, Auto, and a few themes. */
'use strict';
const R = require('./_ring.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await p.goto(base + '/', { waitUntil: 'networkidle' });
    await t.pause(1200);
    await t.shot('theme-button', { ring: '.le-top button[aria-label="Appearance"]', ringPad: 4 });
    await p.click('.le-top button[aria-label="Appearance"]');
    await p.waitForSelector('#le-appearance[open]');
    await t.pause(1000);
    const dlg = p.locator('#le-appearance');
    await R.ringIn(p, '#le-appearance', ['#le-appearance .ap-mode', '#le-appearance .ap-grid'], 4);
    await t.shot('theme-dialog');
    await R.unringIn(p);
    await dlg.locator('[data-ap-mode="dark"]').click();
    await t.pause(900);
    await R.ringIn(p, '#le-appearance', '#le-appearance [data-ap-mode="dark"]', 4);
    await t.shot('theme-dark');
    await R.unringIn(p);
    await dlg.locator('[data-ap-mode="auto"]').click();
    await t.pause(900);
    await R.ringIn(p, '#le-appearance', '#le-appearance [data-ap-mode="auto"]', 4);
    await t.shot('theme-auto');
    await R.unringIn(p);
    await dlg.locator('[data-ap-mode="light"]').click();
    await dlg.locator('[data-ap-skin="paper"]').click();
    await t.pause(1000);
    await t.shot('theme-paper');
    await dlg.locator('[data-ap-skin="graphite"]').click();
    await t.pause(1000);
    await t.shot('theme-graphite');
  }
};

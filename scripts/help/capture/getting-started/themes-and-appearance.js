/* Themes and appearance: open Appearance, try Dark, then a few themes, then back to Light and Aqua. */
'use strict';
module.exports = {
  kind: 'clip',
  posterAt: 0.6,
  async run(p, base, t) {
    await p.goto(base + '/', { waitUntil: 'networkidle' });
    await t.pause(1200);
    await p.mouse.move(640, 420);
    t.mark('start');
    await t.pause(700);
    await t.tap(p.locator('.le-top button[aria-label="Appearance"]'));
    await t.pause(1100);
    const dlg = p.locator('#le-appearance');
    await t.tap(dlg.locator('[data-ap-mode="dark"]'));
    await t.pause(1100);
    for (const id of ['graphite', 'paper', 'lapis']) {
      await t.tap(dlg.locator('[data-ap-skin="' + id + '"]'), 18);
      await t.pause(1100);
    }
    await t.tap(dlg.locator('[data-ap-mode="light"]'));
    await t.pause(1000);
    await t.tap(dlg.locator('[data-ap-skin="aqua"]'), 18);
    await t.pause(1200);
    t.mark('end');
  }
};

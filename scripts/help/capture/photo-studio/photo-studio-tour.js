/* Design Studio tour: the left rail opens a panel for each job, the zoom bar changes the view, Simple and Expert
   switch the workspace, and the Menu holds the file commands. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'clip',
  posterAt: 0.3,
  async run(p, base, t) {
    await L.photoDesign(p, t, {});
    /* Warm the lazy panels so each one opens at once in the recording. */
    for (const id of ['text', 'photos', 'background', 'photo', 'apps']) { await p.evaluate((x) => window.LEStudio.openPanel(x), id); await t.pause(500); }
    await p.evaluate(() => window.LEStudio.closePanel());
    await p.mouse.move(700, 450);
    await t.pause(800);
    t.mark('start');
    await t.pause(500);
    const rail = (id) => p.locator('#sx-rail [data-panel-btn=' + id + ']');
    for (const id of ['text', 'photos', 'apps']) {
      await t.tap(rail(id), 18);
      await p.mouse.move(700, 450, { steps: 8 });
      await t.pause(800);
    }
    /* Zoom out with the slider, then Fit. */
    await t.slide(p.locator('#sx-zoom'), 50, 20);
    await t.pause(900);
    await t.tap(p.locator('#sx-foot [data-cmd=fit]'), 14);
    await t.pause(1000);
    /* Simple and Expert. */
    await t.tap(p.locator('[data-cmd="mode:expert"]'), 16);
    await t.pause(3300);
    await t.tap(p.locator('[data-cmd="mode:simple"]'), 16);
    await t.pause(1000);
    /* The Menu. */
    await t.tap(p.locator('[data-cmd=fileMenu]'), 16);
    await p.mouse.move(640, 620, { steps: 12 });
    await t.pause(1000);
    await t.tap(p.locator('.sx-pop-app [role=tab]', { hasText: /^Save$/ }).first(), 14);
    await t.pause(1000);
    t.mark('end');
  }
};

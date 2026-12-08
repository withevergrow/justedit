/* Shapes and lines: two shapes are added from Elements, one is recoloured, then an arrow is drawn between them. */
'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'clip',
  posterAt: 0.93,
  async run(p, base, t) {
    await L.blank(p, t);
    await t.panel('elements');
    await L.hideToasts(p);
    await p.mouse.move(1100, 700);
    await t.pause(1000);
    t.mark('start');
    await L.tapEl(p, t, p.locator('.el-cat[data-cat="shapes"]:visible').first());
    await t.pause(1100);
    await t.tap(p.locator('.el-sgrid .sx-tile[aria-label="Circle"]').first());
    await t.pause(900);
    await t.tap(p.locator('.el-sgrid .sx-tile[aria-label="Triangle"]').first());
    await t.pause(900);
    /* Recolour the heart */
    await t.tap(p.locator('button[aria-label="Fill color"]').first());
    await t.pause(700);
    const sw = p.locator('button[aria-label="#E0668E"]').first();
    await sw.scrollIntoViewIfNeeded();
    await t.tap(sw);
    await t.pause(700);
    await t.tap(p.locator('button:visible', { hasText: /^\s*Close\s*$/ }).last());
    await t.pause(500);
    const dismiss = p.getByText('Dismiss', { exact: true }).first();
    if (await dismiss.count()) { await t.tap(dismiss); await t.pause(500); }
    /* Back to Elements, then Lines: draw an arrow between the shapes */
    await t.tap(p.locator('#sx-panel button:has-text("Back")').first());
    await t.pause(800);
    await L.tapEl(p, t, p.locator('.el-cat[data-cat="lines"]:visible').first());
    await t.pause(1000);
    await t.tap(p.getByText('Draw an arrow', { exact: true }).first());
    await t.pause(600);
    const g = await p.evaluate(() => { const c = window.LEStudio; const rs = c.scene.layers().slice(-2).map((l) => c.scene.screenRect(l.id)); return { x1: rs[0].left + rs[0].width / 2, x2: rs[1].left + rs[1].width / 2, y: Math.max(rs[0].top + rs[0].height, rs[1].top + rs[1].height) + 50 }; });
    await L.drag(p, t, { x: g.x1, y: g.y }, { x: g.x2, y: g.y }, 20);
    await t.pause(900);
    await t.tap(p.locator('button:visible', { hasText: /^s*Dones*$/ }).first());
    await t.pause(700);
    await L.deselect(p);
    await p.mouse.move(1150, 700, { steps: 10 });
    await t.pause(1000);
    t.mark('end');
  }
};

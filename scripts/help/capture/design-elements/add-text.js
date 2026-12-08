/* Add and style text: a heading is added, typed, recoloured, made bigger, given a shadow and a gentle curve. */
'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'clip',
  posterAt: 0.92,
  async run(p, base, t) {
    await t.studio();
    await t.fromPhoto(L.BROWNIE);
    await t.panel('text');
    await L.deselect(p);
    await L.hideToasts(p);
    await p.mouse.move(1100, 700);
    await t.pause(1200);
    t.mark('start');
    await t.tap(p.getByText('Add a heading', { exact: true }).first());
    await t.pause(900);
    await p.keyboard.type('Maple Street Bakery', { delay: 70 });
    await t.pause(500);
    await p.keyboard.press('Escape');
    await t.pause(700);
    /* Colour */
    await t.tap(p.locator('button[aria-label="Text color"]').first());
    await t.pause(700);
    const sw = p.locator('button[aria-label="#F2D594"]').first(); await sw.scrollIntoViewIfNeeded(); await t.pause(300); await t.tap(sw);
    await t.pause(700);
    await t.tap(p.locator('button:visible', { hasText: /^\s*Close\s*$/ }).last());
    await t.pause(400);
    /* Size */
    for (let i = 0; i < 2; i++) { await t.tap(p.locator('button[aria-label="Bigger text"]').first(), 10); await t.pause(250); }
    await t.pause(500);
    /* Effects: the Neon look at the top of the panel */
    await t.tap(L.btn(p, 'Effects'));
    await t.pause(900);
    await t.tap(p.locator('#sx-panel-body button:has-text("Neon")').first());
    await t.pause(1200);
    /* Drag the heading up to the empty top of the photo */
    const at = await L.centre(p, 'text');
    await L.drag(p, t, { x: at.x, y: at.y - 6 }, { x: at.x, y: 250 });
    await t.pause(700);
    await L.deselect(p);
    await p.mouse.move(1150, 700, { steps: 10 });
    await t.pause(1100);
    t.mark('end');
  }
};

/* Layers panel, Arrange tab, hide, lock, rename and group. */
'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await t.studio();
    await t.fromPhoto(L.BROWNIE);
    await L.hideToasts(p);
    await t.panel('text');
    await p.getByText('Add a heading', { exact: true }).first().click();
    await t.pause(800);
    await p.keyboard.type('Maple Street Bakery');
    await p.keyboard.press('Escape');
    await t.pause(500);
    await p.locator('button[aria-label="Text color"]').first().click(); await t.pause(500);
    const sw = p.locator('button[aria-label="#F2D594"]').first(); await sw.scrollIntoViewIfNeeded(); await sw.click(); await t.pause(400);
    await p.locator('button:visible', { hasText: /^\s*Close\s*$/ }).last().click(); await t.pause(400);
    const at = await L.centre(p, 'text');
    await L.drag(p, t, { x: at.x, y: at.y - 6 }, { x: at.x, y: 230 }, 8);
    await t.panel('elements', { tab: 'shapes' });
    await p.locator('.el-sgrid .sx-tile[aria-label="Circle"]').first().click();
    await t.pause(900);
    await t.panel('layers');
    await p.locator('#sx-panel-body .sx-layer').first().hover();
    await t.pause(700);
    await t.shot('layers-panel', { ring: ['#sx-panel-body .sx-layer:first-child .sx-layer-eye', '#sx-panel-body .sx-layer:first-child .sx-layer-lock'], ringPad: 3 });
    /* Arrange tab */
    await p.locator('#sx-panel-body [role=tab][data-id="arrange"]').click();
    await t.pause(700);
    await t.shot('layers-arrange', { ring: '#sx-panel-body' });
    await p.locator('#sx-panel-body [role=tab][data-id="layers"]').click();
    await t.pause(500);
    /* Hide the circle */
    await p.locator('#sx-panel-body .sx-layer:first-child .sx-layer-eye').click();
    await t.pause(700);
    await t.shot('layers-hidden', { ring: '#sx-panel-body .sx-layer:first-child .sx-layer-eye', ringPad: 3 });
    await p.locator('#sx-panel-body .sx-layer:first-child .sx-layer-eye').click();
    await t.pause(400);
    /* Lock the heading */
    await p.locator('#sx-panel-body .sx-layer').nth(1).locator('.sx-layer-lock').click();
    await t.pause(700);
    await t.shot('layers-locked', { ring: '#sx-panel-body .sx-layer:nth-child(2) .sx-layer-lock', ringPad: 3 });
    await p.locator('#sx-panel-body .sx-layer').nth(1).locator('.sx-layer-lock').click();
    await t.pause(400);
    /* Select two layers (Shift-click) and look at More */
    await p.locator('#sx-panel-body .sx-layer').nth(0).locator('.sx-layer-name').click();
    await p.locator('#sx-panel-body .sx-layer').nth(1).locator('.sx-layer-name').click({ modifiers: ['Shift'] });
    await t.pause(700);
    await t.shot('layers-multi');
    const more = p.locator('button:visible', { hasText: /^\s*More\s*$/ });
    await more.last().click();
    await t.pause(700);
    await t.shot('layers-more');
    await p.keyboard.press('Escape');
    await t.pause(400);
    await p.locator('#sx-panel-body button:has-text("Group")').first().click();
    await t.pause(900);
    await t.shot('layers-grouped');
  }
};

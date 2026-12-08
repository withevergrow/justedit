/* Add and style text pictures. */
'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await t.studio();
    await t.fromPhoto(L.BROWNIE);
    await t.panel('text');
    await L.deselect(p);
    await L.hideToasts(p);
    await t.pause(500);
    await t.shot('text-panel', { ring: p.getByText('Add a heading', { exact: true }).first() });

    await t.tap(p.getByText('Add a heading', { exact: true }).first());
    await t.pause(900);
    await p.keyboard.type('Maple Street Bakery', { delay: 20 });
    await p.keyboard.press('Escape');
    await t.pause(700);
    const sw = async (hex) => { await p.locator('button[aria-label="Text color"]').first().click(); await t.pause(500); const b = p.locator('button[aria-label="' + hex + '"]').first(); await b.scrollIntoViewIfNeeded(); await b.click(); await t.pause(400); };
    await sw('#F2D594');
    await t.shot('text-colour', { ring: p.locator('button[aria-label="#F2D594"]').first(), ringPad: 4 });
    await p.locator('button:visible', { hasText: /^\s*Close\s*$/ }).last().click();
    await t.pause(500);
    for (let i = 0; i < 2; i++) await p.locator('button[aria-label="Bigger text"]').first().click();
    await t.pause(500);
    await t.shot('text-toolbar', { clip: { x: 420, y: 48, width: 860, height: 46 }, ring: ['button[aria-label="Text color"]', 'button[aria-label="Bigger text"]', 'button[aria-label="Alignment"]'] });

    /* Font */
    await p.locator('button:has-text("Plus Jakarta Sans")').first().click();
    await t.pause(1200);
    await t.shot('text-font');
    /* Spacing */
    await p.locator('button:visible', { hasText: /^\s*Spacing\s*$/ }).first().click();
    await t.pause(700);
    await t.shot('text-spacing', { ring: L.btn(p, 'Spacing') });
    await p.locator('button:visible', { hasText: /^\s*Close\s*$/ }).last().click();
    /* More menu */
    await L.btn(p, 'More').click().catch(() => {});
    await t.pause(600);
    await t.shot('text-more');
    await p.keyboard.press('Escape');
    await t.pause(300);
    /* Effects: top, curve, poster type */
    await p.locator('button:visible', { hasText: /^\s*Effects\s*$/ }).first().click();
    await t.pause(900);
    await p.locator('#sx-panel-body button:has-text("Neon")').first().click();
    await t.pause(900);
    await t.shot('text-effects', { ring: '#sx-panel-body' });
    await L.scrollPanel(p, 1000);
    await t.pause(400);
    await p.locator('#sx-panel-body button:has-text("Gentle")').first().click();
    await t.pause(900);
    await t.shot('text-curve');
    await L.scrollPanel(p, 1500);
    await t.pause(400);
    await t.shot('text-poster-type');
  }
};

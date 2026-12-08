/* Relight and depth: the Relight tab, the Light tool, the depth map, a light dragged onto the photo, the card. */
'use strict';
const L = require('./_lib');
const PHOTO = '/assets/photos/stock/portrait-business/portrait-business-009-full.jpg';
module.exports = {
  kind: 'shots',
  timeout: 90000,
  async run(p, base, t) {
    await L.start(p, t, PHOTO);
    await L.panes(p);
    const r0 = await L.screenRect(p);
    const IMG = { x: r0.left, y: r0.top, width: r0.width, height: r0.height };
    await p.mouse.move(700, 740); await t.pause(300);
    await t.shot('relight-before', { clip: IMG });
    await t.shot('relight-tab', { ring: 'button.xp-cat[data-cat="relight"]' });
    await L.cat(p, 'relight'); await t.pause(800);
    await t.shot('relight-cards', { el: '#xp-right', pad: 0 });
    await L.tool(p, 'light'); await t.pause(1500);
    await t.shot('light-tool', { ring: p.locator('button[aria-label^="Light ("]').first() });
    await p.locator('[data-add]').first().click(); await t.pause(2500);
    await t.shot('light-options', { clip: { x: 0, y: 48, width: 845, height: 90 }, ring: p.locator('[data-map]').first() });
    await p.locator('[data-map]').first().click();
    await p.waitForFunction(() => { const b = document.querySelector('[data-map]'); return b && /Depth map/.test(b.textContent) && !/Making/.test(b.textContent); }, null, { timeout: 80000 });
    await t.pause(4000);
    const r1 = await L.screenRect(p);
    const IMG1 = { x: r1.left, y: Math.max(r1.top, 150), width: r1.width, height: r1.height - Math.max(0, 150 - r1.top) };
    await p.locator('[data-ov]').first().click(); await t.pause(2500);
    await p.mouse.move(950, 100); await t.pause(300);
    await t.shot('depth-overlay', { clip: IMG1 });
    await p.locator('[data-ov]').first().click(); await t.pause(1500);
    /* Drag the light to the left of the face and raise its strength. */
    const [hx, hy] = [r1.left + r1.width * 0.2, r1.top + r1.height * 0.2];
    await p.mouse.move(hx, hy, { steps: 6 }); await p.mouse.down();
    await p.mouse.move(r1.left + r1.width * 0.08, r1.top + r1.height * 0.5, { steps: 16 }); await p.mouse.up(); await t.pause(2000);
    await t.shot('light-on-photo');
    const card = L.card(p, 'relight');
    const idx = (n) => p.evaluate((nm) => [...document.querySelectorAll('#xp-right [data-card="relight"] [role=slider]')].findIndex((e) => ((document.getElementById(e.getAttribute('aria-labelledby')) || {}).textContent || '').indexOf(nm) === 0), n);
    const ii = await idx('Intensity');
    await L.slide(p, card.locator('[role=slider]').nth(ii), 2.2, 10); await t.pause(3500);
    await t.shot('relight-controls', { el: '#xp-right', pad: 0 });
    await p.getByRole('button', { name: 'Done' }).first().click();
    await p.evaluate(() => { const T = window.LE.expert.tools; if (T.active() !== 'move') T.activate('move'); window.LEStudio.scene.select([]); });
    await t.pause(2500);
    const r2 = await L.screenRect(p);
    await p.mouse.move(950, 100); await t.pause(500);
    await t.shot('relight-after', { clip: { x: r2.left, y: r2.top, width: r2.width, height: r2.height } });
  }
};

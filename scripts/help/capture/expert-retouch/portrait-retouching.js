/* Portrait retouching: Retouch category, Portrait retouch card, Smoothness, Blemishes and Shine sliders, then the split view. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'clip',
  posterAt: 0.9,
  timeout: 40000,
  async run(p, base, t) {
    await L.start(p, t, '/assets/photos/stock/portrait-business/portrait-business-009-full.jpg');
    await L.panes(p);
    await p.mouse.move(620, 740); await t.pause(1200);
    t.mark('start');
    await t.pause(400);
    await t.tap(p.locator('button.xp-cat[data-cat="retouch"]').first(), 18);
    await t.pause(900);
    await L.reveal(p, 'portrait-retouch'); await t.pause(1200);
    const card = L.card(p, 'portrait-retouch');
    const idx = (n) => p.evaluate((nm) => [...document.querySelectorAll('#xp-right [data-card="portrait-retouch"] [role=slider]')].findIndex((e) => (document.getElementById(e.getAttribute('aria-labelledby')) || {}).textContent.indexOf(nm) === 0), n);
    for (const [n, v] of [['Smoothness', 70], ['Shine', 70]]) {
      const i = await idx(n);
      await L.slide(p, card.locator('[role=slider]').nth(i), v, 8); await t.pause(1600);
    }
    await p.mouse.move(620, 740, { steps: 14 }); await t.pause(600);
    /* The split view buttons are in the Scopes header, which was folded away: open the pane first. */
    await L.panes(p, []);
    await p.locator('#xp-right button.xp-pane-tog', { hasText: 'Scopes' }).first().click(); await t.pause(700);
    const btn = await L.split(p, t);
    await t.tap(btn, 16);
    await p.mouse.move(620, 740, { steps: 14 });
    await t.pause(1200);
    t.mark('end');
  }
};

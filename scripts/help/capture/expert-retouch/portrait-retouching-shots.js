/* Portrait retouching: the Retouch category, the Portrait retouch card, before and after, the skin mask view. */
'use strict';
const L = require('./_lib');
const PHOTO = '/assets/photos/stock/portrait-business/portrait-business-009-full.jpg';
module.exports = {
  kind: 'shots',
  timeout: 40000,
  async run(p, base, t) {
    await L.start(p, t, PHOTO);
    const r0 = await L.screenRect(p);
    await p.mouse.move(700, 700);
    const FACE = { x: r0.left + r0.width * 0.2, y: r0.top + r0.height * 0.14, width: r0.width * 0.6, height: r0.height * 0.5 };
    await t.shot('retouch-start', { ring: p.locator('button.xp-cat[data-cat="retouch"]').first() });
    await t.shot('portrait-before', { clip: FACE });
    await L.cat(p, 'retouch'); await t.pause(600);
    await L.panes(p);
    await L.reveal(p, 'portrait-retouch'); await t.pause(1500);
    const card = L.card(p, 'portrait-retouch');
    await t.shot('portrait-card', { el: '#xp-right', pad: 0, ring: card, ringPad: 2 });
    const tracks = card.locator('[role=slider]');
    const idx = (n) => p.evaluate((nm) => [...document.querySelectorAll('#xp-right [data-card="portrait-retouch"] [role=slider]')].findIndex((e) => (document.getElementById(e.getAttribute('aria-labelledby')) || {}).textContent.indexOf(nm) === 0), n);
    for (const [n, v] of [['Smoothness', 70], ['Blemishes', 60], ['Shine', 70], ['Contour', 25]]) {
      const i = await idx(n);
      if (i < 0) throw new Error('no slider ' + n);
      await L.slide(p, tracks.nth(i), v, 10); await t.pause(2200);
    }
    await p.mouse.move(700, 700); await t.pause(1500);
    await t.shot('portrait-after', { clip: FACE });
    await t.shot('portrait-sliders', { el: '#xp-right', pad: 0 });
  }
};

/* Portrait retouch: Eyes, Teeth and Lips need a face map (made with Find faces in the Face-aware liquify card). */
'use strict';
const L = require('./_lib');
const PHOTO = '/assets/photos/stock/portrait-business/portrait-business-009-full.jpg';
module.exports = {
  kind: 'shots',
  timeout: 40000,
  async run(p, base, t) {
    await L.start(p, t, PHOTO);
    await L.panes(p);
    const r0 = await L.screenRect(p);
    const MOUTH = { x: r0.left + r0.width * 0.25, y: r0.top + r0.height * 0.33, width: r0.width * 0.5, height: r0.height * 0.25 };
    await p.mouse.move(700, 700);
    await t.shot('face-map-before', { clip: MOUTH });
    /* The face map: Find faces, in the Face-aware liquify card. */
    await L.cat(p, 'lens'); await t.pause(500);
    await L.reveal(p, 'face-liquify'); await t.pause(1200);
    await p.locator('#xp-right [data-find]').first().click(); await t.pause(9000);
    await L.cat(p, 'retouch'); await t.pause(500);
    await L.reveal(p, 'portrait-retouch'); await t.pause(1200);
    const card = L.card(p, 'portrait-retouch');
    const idx = (n) => p.evaluate((nm) => [...document.querySelectorAll('#xp-right [data-card="portrait-retouch"] [role=slider]')].findIndex((e) => (document.getElementById(e.getAttribute('aria-labelledby')) || {}).textContent.indexOf(nm) === 0), n);
    for (const [n, v] of [['Eyes', 60], ['Teeth', 60], ['Lips', 40]]) {
      const i = await idx(n);
      await L.slide(p, card.locator('[role=slider]').nth(i), v, 10); await t.pause(2200);
    }
    await p.mouse.move(700, 700); await t.pause(1500);
    await t.shot('face-map-after', { clip: MOUTH });
    await t.shot('face-map-sliders', { el: '#xp-right', pad: 0 });
  }
};

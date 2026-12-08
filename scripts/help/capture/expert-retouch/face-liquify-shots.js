/* Face-aware liquify: Find faces, then named sliders. */
'use strict';
const L = require('./_lib');
const PHOTO = '/assets/photos/stock/portrait-business/portrait-business-009-full.jpg';
module.exports = {
  kind: 'shots',
  timeout: 40000,
  async run(p, base, t) {
    await L.start(p, t, PHOTO);
    await L.panes(p);
    await L.cat(p, 'lens'); await t.pause(600);
    await L.reveal(p, 'face-liquify'); await t.pause(1500);
    const card = L.card(p, 'face-liquify');
    await t.shot('face-liquify-start', { ring: '#xp-right [data-find]', ringPad: 8 });
    await p.locator('#xp-right [data-find]').first().click();
    await t.pause(9000);
    const r = await L.screenRect(p);
    const FACE = { x: r.left + r.width * 0.1, y: r.top + r.height * 0.1, width: r.width * 0.8, height: r.height * 0.6 };
    await p.mouse.move(700, 700); await t.pause(500);
    await t.shot('face-liquify-before', { clip: FACE });
    const tracks = card.locator('[role=slider]');
    const names = await card.locator('.xp-row-l, label').allInnerTexts().catch(() => []);
    const idx = (n) => p.evaluate((nm) => { const rows = [...document.querySelectorAll('#xp-right [data-card="face-liquify"] [role=slider]')]; return rows.findIndex((e) => (document.getElementById(e.getAttribute('aria-labelledby')) || {}).textContent === nm); }, n);
    for (const [n, v] of [['Face width', -15], ['Eye size', 15], ['Smile', 12]]) {
      const i = await idx(n);
      if (i < 0) throw new Error('no slider ' + n);
      const tr = tracks.nth(i);
      await tr.scrollIntoViewIfNeeded();
      await L.slide(p, tr, v, 10);
      await t.pause(1800);
    }
    await p.mouse.move(700, 700); await t.pause(1500);
    await t.shot('face-liquify-after', { clip: FACE });
    await card.evaluate((e) => e.scrollIntoView({ block: 'start' })); await t.pause(600);
    await t.shot('face-liquify-sliders', { el: '#xp-right', pad: 0 });
  }
};

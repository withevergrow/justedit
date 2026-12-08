/* Product shadows: each stage preset on the mug, and the cast shadow and reflection cards. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  viewport: { w: 1280, h: 900 },
  timeout: 120000,
  async run(p, base, t) {
    await L.startProduct(p, t);
    await L.panes(p, {});
    await L.cat(p, 'composite'); await L.reveal(p, 'contact-shadow'); await t.pause(900);
    const stage = (n) => p.locator('#xp-right [data-card="contact-shadow"]').getByRole('button', { name: n });
    const canvas = { clip: { x: 52, y: 92, width: 792, height: 768 } };
    for (const [n, name] of [['Hard sun', 'shadow-hard-sun'], ['Floating', 'shadow-floating'], ['Studio white sweep', 'shadow-studio-sweep'], ['Dark glossy', 'shadow-dark-glossy']]) {
      await stage(n).click();
      await t.pause(7000);
      await p.evaluate(() => window.LEStudio.scene.select([]));
      await t.pause(1200);
      await t.shot(name, canvas);
      await L.selectPhoto(p); await L.cat(p, 'composite'); await L.reveal(p, 'contact-shadow'); await t.pause(500);
    }
    await L.reveal(p, 'cast-shadow'); await t.pause(1000);
    await t.shot('shadow-cast-card', { el: '#xp-right', pad: 0, ring: '#xp-right [data-card="cast-shadow"] .xp-card-tog', ringPad: 2 });
    await L.reveal(p, 'floor-reflection'); await t.pause(1000);
    await t.shot('shadow-reflection-card', { el: '#xp-right', pad: 0 });
  }
};

/* Product shadows: a mug cut-out is staged with the Hard sun preset, then Dark glossy for a reflection. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'clip',
  viewport: { w: 1280, h: 900 },
  posterAt: 0.72,
  timeout: 120000,
  async run(p, base, t) {
    await L.startProduct(p, t);
    await L.panes(p, {});
    await L.cat(p, 'composite'); await L.reveal(p, 'contact-shadow'); await t.pause(900);
    const stage = (n) => p.locator('#xp-right [data-card="contact-shadow"]').getByRole('button', { name: n });
    await p.mouse.move(640, 760);
    t.mark('start');
    await t.pause(900);
    await t.tap(stage('Hard sun'), 24);
    await t.pause(6500);
    await t.tap(stage('Dark glossy'), 16);
    await t.pause(6500);
    await p.mouse.move(500, 600, { steps: 10 });
    await t.pause(1800);
    t.mark('end');
  }
};

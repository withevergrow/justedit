/* Product shadows: the Composite category, stage presets, contact, cast and floor reflection, edge refinement. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  viewport: { w: 1280, h: 900 },
  timeout: 90000,
  async run(p, base, t) {
    await L.startProduct(p, t);
    await L.panes(p, {});
    await t.shot('shadow-start');
    await L.cat(p, 'composite'); await t.pause(800);
    await t.shot('shadow-composite-category', { el: '#xp-right', pad: 0, ring: L.rail(p, 'Composite'), ringPad: 2 });
    await L.reveal(p, 'contact-shadow'); await t.pause(900);
    await L.slide(p, L.track(p, 'contact-shadow', 0), '70%', 12); await t.pause(2500);
    await t.shot('shadow-contact', { ring: '#xp-right [data-card="contact-shadow"]', ringPad: 2 });
    await L.reveal(p, 'contact-shadow'); await t.pause(500);
    await t.shot('shadow-stage-buttons', { el: '#xp-right', pad: 0, ring: p.locator('#xp-right [data-card="contact-shadow"]').getByRole('button', { name: 'Soft table reflection' }), ringPad: 4 });
  }
};

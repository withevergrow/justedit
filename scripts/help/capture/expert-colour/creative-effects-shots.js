/* Creative effects: the Creative category, film grain, a glow, tilt-shift handles, the Active list and Looks. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  viewport: { w: 1280, h: 900 },
  timeout: 60000,
  async run(p, base, t) {
    await L.start(p, t, '/assets/photos/collage/garden-05.jpg');
    await L.panes(p, {});
    await L.cat(p, 'creative'); await t.pause(800);
    await t.shot('fx-creative-category', { el: '#xp-right', pad: 0, ring: L.rail(p, 'Creative'), ringPad: 2 });
    await L.reveal(p, 'film-grain'); await t.pause(900);
    await L.slide(p, L.track(p, 'film-grain', 0), '45%', 12); await t.pause(1200);
    await t.shot('fx-film-grain', { el: '#xp-right [data-card="film-grain"]', pad: 8 });
    await L.reveal(p, 'glow'); await t.pause(900);
    await L.slide(p, L.track(p, 'glow', 0), '50%', 12); await t.pause(1800);
    await t.shot('fx-glow-result', { ring: '#xp-right [data-card="glow"]', ringPad: 2 });
    /* Lens: tilt-shift with its handles on the photo */
    await L.cat(p, 'lens'); await L.reveal(p, 'tilt-shift'); await t.pause(900);
    await L.slide(p, L.track(p, 'tilt-shift', 0), '60%', 12); await t.pause(2200);
    await t.shot('fx-tilt-shift', { ring: '#xp-right [data-card="tilt-shift"]', ringPad: 2 });
    /* Active list */
    await L.cat(p, 'active'); await t.pause(900);
    await t.shot('fx-active', { el: '#xp-right', pad: 0 });
  }
};

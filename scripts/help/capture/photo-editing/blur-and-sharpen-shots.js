/* Blur and sharpen: the Detail & texture fold in Edit photo, and the sliders in use. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, t, '/assets/photos/collage/garden-05.jpg');
    await t.panel('photo', { tab: 'adjust' });
    await L.fold(p, 'adjust.texture', true);
    await t.pause(400);
    await L.scrollPanel(p, 500);
    await t.pause(500);
    await t.shot('blur-fold', { el: '#sx-panel', pad: 6, ring: 'details[data-le-fold="adjust.texture"] > summary' });
    await t.slide(L.slider(p, 'Sharpness'), 60, 8);
    await p.mouse.move(1150, 740);
    await t.pause(800);
    await t.shot('blur-sharpness', { ring: L.slider(p, 'Sharpness'), ringPad: 10 });
    await t.slide(L.slider(p, 'Sharpness'), 0, 8);
    await t.slide(L.slider(p, 'Blur'), 35, 8);
    await p.mouse.move(1150, 740);
    await t.pause(900);
    await t.shot('blur-blurred', { ring: L.slider(p, 'Blur'), ringPad: 10 });
    await t.slide(L.slider(p, 'Blur'), 0, 8);
    await t.slide(L.slider(p, 'Vignette'), 45, 8);
    await t.slide(L.slider(p, 'Grain'), 30, 8);
    await p.mouse.move(1150, 740);
    await t.pause(900);
    await t.shot('blur-grain-vignette', { ring: [L.slider(p, 'Grain'), L.slider(p, 'Vignette')], ringPad: 10 });
  }
};

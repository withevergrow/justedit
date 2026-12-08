/* Adjust a photo: where it opens, the basics, and each fold. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, t, '/assets/photos/collage/people-08.jpg');
    await L.selectPhoto(p);
    await t.shot('adjust-edit-photo', { ring: p.locator('.sx-rail-btn:visible:has-text("Edit photo")').first() });
    await t.panel('photo', { tab: 'adjust' });
    await t.pause(600);
    await t.shot('adjust-panel', { ring: '#sx-panel-body .sx-quick' });
    await t.slide(L.slider(p, 'Brightness'), 18, 6);
    await t.slide(L.slider(p, 'Warmth'), 30, 6);
    await t.pause(600);
    await t.shot('adjust-basics', { ring: [L.slider(p, 'Brightness'), L.slider(p, 'Warmth')], ringPad: 10 });
    await L.fold(p, 'adjust.light', true); await L.fold(p, 'adjust.color', true);
    await L.scrollPanel(p, 330); await t.pause(500);
    await t.shot('adjust-folds', { el: '#sx-panel', pad: 6 });
    await L.scrollPanel(p, 2000); await t.pause(500);
    await t.shot('adjust-reset', { el: '#sx-panel', pad: 6, ring: '#sx-panel-body .sx-adj-reset' });
  }
};

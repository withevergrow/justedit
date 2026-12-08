/* Photobooth strip: find it, form, camera button, photos and caption, look, sizes, made. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.standard(p, t, {
      id: 'photobooth', search: 'photobooth', card: 'Photobooth strip',
      formRing: ['.mkp-open', 'photos'],
      async fill() {
        await L.openFolds(p);
        await L.clearPhotos(p, 'photos');
        const f = (n) => t.sample.file('assets/photos/collage/' + n + '.jpg');
        await L.addPhotos(p, 'photos', [f('people-08'), f('people-07'), f('people-06'), f('people-01')]);
        await L.fill(p, 'caption', 'Maple Street Bakery');
        await L.fill(p, 'date', '2026-11-28');
        await L.choose(p, 'look', 'Warm');
      },
      ring: ['photos', 'caption'],
      extras: [['photobooth-options', ['look', 'mirror', 'sheet']]],
      pick: 'Film edge'
    });
  }
};

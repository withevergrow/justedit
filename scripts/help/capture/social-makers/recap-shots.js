/* Recap collage: find it, form, photos and title, look, sizes, dates and stats, made. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.standard(p, t, {
      id: 'recap', search: 'recap', card: 'Recap collage',
      formRing: ['photos'],
      async fill() {
        await L.openFolds(p);
        await L.clearPhotos(p, 'photos');
        const f = (n) => t.sample.file('assets/photos/collage/' + n + '.jpg');
        await L.addPhotos(p, 'photos', ['garden-01', 'garden-02', 'books-01', 'still-02', 'street-02', 'arch-01', 'paper-01', 'nature-02'].map(f));
        await L.choose(p, 'period', 'Year');
        await L.fill(p, 'title', 'Maple Street 2026');
        await L.fill(p, 'from', '2026-01-01');
        await L.fill(p, 'to', '2026-11-28');
        await L.fill(p, 'stats', '18,400 loaves, 412 regulars, 1 busy Saturday');
      },
      ring: ['photos', 'title'],
      extras: [['recap-dates', ['from', 'to']], ['recap-period', ['period', 'order']]],
      pick: 'Big title'
    });
  }
};

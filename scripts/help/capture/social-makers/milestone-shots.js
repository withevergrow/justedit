/* Milestone card: find it, form, filled, looks, size, photo and colour, made. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.standard(p, t, {
      id: 'milestone', search: 'milestone', card: 'Milestone card',
      formRing: ['kind', 'start', 'headline'],
      async fill() {
        await L.choose(p, 'kind', 'Work anniversary');
        await L.openFolds(p);
        await L.fill(p, 'start', '2023-11-28');
        await L.fill(p, 'asOf', '2026-11-28');
        await L.fill(p, 'headline', '3 years at Maple Street');
        await L.fill(p, 'name', 'Asha Rao');
        await L.fill(p, 'note', 'Thank you for every loaf');
        await L.addPhotos(p, 'photo', [t.sample.file('assets/photos/collage/people-08.jpg')]);
      },
      ring: ['kind', 'start', 'headline', 'name', 'note'],
      extras: [['milestone-photo', ['photo', 'accent']]],
      pick: 'Big number'
    });
  }
};

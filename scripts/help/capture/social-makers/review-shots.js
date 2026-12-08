/* Review card: find it, form, filled, looks, size, stars and photo, made. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.standard(p, t, {
      id: 'review', search: 'review', card: 'Review card',
      formRing: ['review', 'name'],
      async fill() {
        await L.fill(p, 'review', 'The seeded loaf is gone by noon, and they always save me one. Best bread on the street.');
        await L.fill(p, 'name', 'Asha Rao');
        await L.fill(p, 'role', 'Regular since 2021');
        await L.addPhotos(p, 'photo', [t.sample.file('assets/photos/collage/people-07.jpg')]);
      },
      ring: ['review', 'name', 'role'],
      extras: [['review-stars', ['rating', 'photo', 'accent']]],
      pick: 'Gallery label'
    });
  }
};

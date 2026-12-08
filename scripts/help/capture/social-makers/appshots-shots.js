/* App store screenshots: find it, form, filled, looks, sizes, screenshots and colours, made. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.standard(p, t, {
      id: 'appshots', search: 'app store', card: 'App store screenshots',
      formRing: ['shots'],
      async fill() {
        await L.openFolds(p);
        await L.listRows(p, 'shots', [['Order bread in a tap', 'Pick up fresh from Maple Street'], ['See what is baking now', ''], ['Never miss a loaf', 'Reserve your favourites']]);
        await L.clearPhotos(p, 'photos');
        const f = (n) => t.sample.file('assets/photos/collage/' + n + '.jpg');
        await L.addPhotos(p, 'photos', [f('street-01'), f('arch-03'), f('garden-03')]);
      },
      ring: ['shots'],
      extras: [['appshots-photos', ['photos', 'accent', 'accent2', 'device']]],
      pick: 'Tilted'
    });
  }
};

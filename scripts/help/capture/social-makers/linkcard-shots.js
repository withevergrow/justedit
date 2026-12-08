/* Link card and banner: find it, form, filled, looks, sizes, tags and icon, made. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.standard(p, t, {
      id: 'linkcard', search: 'link card', card: 'Link card and banner',
      formRing: ['title', 'subline'],
      async fill() {
        await L.openFolds(p);
        await L.fill(p, 'title', 'Maple Street Bakery');
        await L.fill(p, 'subline', 'Fresh sourdough, baked every morning');
        await L.fill(p, 'site', 'maplestreet.example');
        await L.listRows(p, 'tags', ['Bread', 'Open daily', 'Since 2015']);
        await L.choose(p, 'icon', 'Leaf');
      },
      ring: ['title', 'subline', 'site'],
      extras: [['linkcard-tags', ['tags', 'icon']]],
      pick: 'Gradient mesh'
    });
  }
};

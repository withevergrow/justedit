/* Quote card: find it, the form, filled in, looks, size, photo and colour, made. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.find(p, t, 'quote', 'Quote card', 'quote-find');
    await L.calm(p);
    await t.shot('quote-form', { ring: [L.field(p, 'quote'), L.field(p, 'author')] });
    await L.fill(p, 'quote', 'Good bread takes time, and so does everything worth having.');
    await L.fill(p, 'author', 'Asha Rao');
    await L.fill(p, 'source', 'Maple Street Bakery');
    await t.pause(1500);
    await L.calm(p);
    await t.shot('quote-filled', { ring: [L.field(p, 'quote'), L.field(p, 'author'), L.field(p, 'source')] });
    await L.reveal(p, '.mk-stylebox', 4);
    await L.settle(p, t, 6);
    await L.calm(p);
    await t.shot('quote-looks', { ring: ['.mk-stylebox'] });
    await p.locator('.mk-style', { hasText: 'Emerald salon' }).first().click();
    await t.pause(1500);
    await L.reveal(p, '.mk-sizebox', 4);
    await L.calm(p);
    await t.shot('quote-size', { ring: ['.mk-sizebox'] });
    await L.reveal(p, L.field(p, 'photo'), 4);
    await L.calm(p);
    await t.shot('quote-photo', { ring: [L.field(p, 'photo'), L.field(p, 'accent')] });
    await L.make(p, t);
    await t.shot('quote-made', { ring: '.sx-toast-act' });
  }
};

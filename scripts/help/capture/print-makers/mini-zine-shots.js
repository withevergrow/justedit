'use strict';
const M = require('./_m');
module.exports = { kind: 'shots', async run(p, base, t) {
  await M.story(p, t, {
    id: 'zine', p: 'zn', formRing: ['title', 'subtitle'],
    async fill() { await M.put(p, 'title', 'Maple Street'); await M.put(p, 'subtitle', 'A tiny guide by Asha Rao'); },
    filledRing: ['title', 'subtitle'],
    extras: [
      { name: 'pages', async do() { await M.folds(p); await M.setList(p, 'pages', ['The bakery opens at six.', 'Follow your nose to the fresh bread.', 'Ben shapes every loaf by hand.']); }, reveal: M.key('pages'), ring: ['pages', 'back'] },
      { name: 'guides', reveal: M.key('guides'), ring: ['guides', 'photos'] }
    ],
    look: 'Classic', size: 'A4 landscape',
    async after() {
      await t.pause(500);
      await M.printRows(p, t, 'zn');
    }
  });
} };

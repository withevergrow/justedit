'use strict';
const M = require('./_m');
module.exports = { kind: 'shots', async run(p, base, t) {
  await M.story(p, t, {
    id: 'labels', p: 'lb', formRing: ['kind', 'lines'],
    async fill() { await M.setList(p, 'lines', ['Sourdough', 'Rye loaf', 'Cinnamon buns']); await M.put(p, 'second', 'Maple Street Bakery'); },
    filledRing: ['lines', 'second'],
    extras: [
      { name: 'sheet', async do() { await M.folds(p); }, reveal: M.key('grid'), ring: ['grid', 'icon', 'guides'] },
      { name: 'tags', async do() { await M.pick(p, 'kind', 'Gift tags'); }, reveal: M.key('kind'), ring: ['kind', 'lines'] },
      { name: 'back', async do() { await M.pick(p, 'kind', 'Labels'); }, reveal: M.key('kind'), ring: ['kind'] }
    ],
    look: 'Kraft', size: 'A4',
    async after() { await M.printRows(p, t, 'lb'); }
  });
} };

'use strict';
const M = require('./_m');
module.exports = { kind: 'shots', async run(p, base, t) {
  await M.story(p, t, {
    id: 'calendar', p: 'cal', formRing: ['kind', 'title'],
    async fill() { await M.put(p, 'title', 'Maple Street Bakery'); },
    filledRing: ['title'],
    extras: [
      { name: 'events', async do() { await M.folds(p); await M.setList(p, 'events', [['3', 'Bake sale'], ['14', 'Asha Rao birthday'], ['21', 'Bread class'], ['25', 'Closed']]); }, reveal: M.key('events'), ring: ['events'] },
      { name: 'planner', async do() { await M.pick(p, 'kind', 'Week planner'); }, reveal: M.key('kind'), gap: 10, ring: ['kind'] },
      { name: 'options', async do() { await M.pick(p, 'kind', 'Month'); }, reveal: M.key('month'), ring: ['month', 'year', 'weekStart', 'notes'] }
    ],
    look: 'Noir', size: 'A4 landscape',
    async after() { await M.printRows(p, t, 'cal'); }
  });
} };

'use strict';
const M = require('./_m');
module.exports = { kind: 'shots', async run(p, base, t) {
  await M.story(p, t, {
    id: 'chart', p: 'ch', formRing: ['kind', 'title'],
    async fill() { await M.folds(p);
      await M.put(p, 'title', 'Jobs this week');
      await M.setList(p, 'names', ['Asha', 'Ben']);
      await M.setList(p, 'tasks', ['Make my bed', 'Feed the cat', 'Tidy my toys', 'Help at the bakery']);
    },
    filledRing: ['title', 'names', 'tasks'],
    extras: [
      { name: 'days', async do() { await M.folds(p); }, reveal: M.key('days'), ring: ['days', 'weekStart'] },
      { name: 'reward', async do() { await M.pick(p, 'kind', 'Reward chart'); await M.pick(p, 'goal', '15'); await M.put(p, 'reward', 'A trip to the bakery'); }, reveal: M.key('goal'), ring: ['goal', 'reward'] },
      { name: 'back', async do() { await M.pick(p, 'kind', 'Chore chart'); }, reveal: M.key('kind'), ring: ['kind'] }
    ],
    look: 'Pastel', size: 'A4',
    async after() { await M.printRows(p, t, 'ch'); }
  });
} };

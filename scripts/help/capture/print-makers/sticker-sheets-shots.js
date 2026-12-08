'use strict';
const M = require('./_m');
module.exports = { kind: 'shots', async run(p, base, t) {
  await M.story(p, t, {
    id: 'stickers', p: 'st', formRing: ['items'],
    async fill() { await M.setList(p, 'items', ['Well done!', 'Super star', 'Great reading', 'Kind heart', 'Maple Street', 'Asha Rao']); },
    filledRing: ['items'],
    extras: [{ name: 'options', async do() { await M.folds(p); await M.pick(p, 'shape', 'Round'); }, reveal: M.key('shape'), ring: ['shape', 'size', 'repeat', 'guides'] }],
    look: 'Bright', size: 'A4',
    async after() { await M.printRows(p, t, 'st'); }
  });
} };

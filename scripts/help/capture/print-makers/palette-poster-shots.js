'use strict';
const M = require('./_m');
module.exports = { kind: 'shots', async run(p, base, t) {
  await M.story(p, t, {
    id: 'palette', p: 'pp', formRing: ['photo'],
    async fill() { await M.put(p, 'title', 'Maple Street at dusk'); await M.put(p, 'subtitle', 'Colours from the bakery window'); },
    filledRing: ['title', 'subtitle'],
    extras: [{ name: 'options', async do() { await M.pick(p, 'count', '7'); }, reveal: M.key('count'), ring: ['count', 'names'] }],
    look: 'Paint chips',
    async after() { await M.download(p, t, 'PNG'); await t.shot('pp-download', { ring: ['#sx-panel-body .sx-seg'], ringPad: 4 }); }
  });
} };

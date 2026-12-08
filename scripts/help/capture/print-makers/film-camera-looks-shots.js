'use strict';
const M = require('./_m');
module.exports = { kind: 'shots', async run(p, base, t) {
  await M.story(p, t, {
    id: 'film', p: 'fc', formRing: ['photos'],
    async fill() { await M.put(p, 'caption', 'Asha at the bakery'); },
    filledRing: ['caption'],
    extras: [{ name: 'stamp', reveal: M.key('stamp'), ring: ['stamp', 'date', 'backdrop'] }],
    look: 'Instant print',
    async after() { await M.download(p, t, 'JPG'); await t.shot('fc-download', { ring: ['#sx-panel-body .sx-seg'], ringPad: 4 }); }
  });
} };

'use strict';
const M = require('./_m');
module.exports = { kind: 'shots', async run(p, base, t) {
  await M.story(p, t, {
    id: 'albumcover', p: 'ac', formRing: ['artist', 'title'],
    async fill() { await M.put(p, 'artist', 'Asha Rao'); await M.put(p, 'title', 'Maple Street Nights'); },
    filledRing: ['artist', 'title'],
    extras: [{ name: 'details', async do() { await M.folds(p); }, reveal: M.key('note'), ring: ['note', 'sticker', 'stickerText', 'accent'] }],
    look: 'Neon night', size: 'Release',
    async after() { await M.download(p, t, 'PNG'); await t.shot('ac-download', { ring: ['#sx-panel-body .sx-seg'], ringPad: 4 }); }
  });
} };

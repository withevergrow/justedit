'use strict';
const M = require('./_m');
module.exports = { kind: 'shots', async run(p, base, t) {
  await M.story(p, t, {
    id: 'photobook', p: 'pb', formRing: ['title', 'subtitle'],
    async fill() { await M.put(p, 'title', 'A year at Maple Street'); await M.put(p, 'subtitle', 'Asha Rao and the bakery team'); },
    filledRing: ['title', 'subtitle'],
    extras: [
      { name: 'photos', async do() { await M.folds(p); }, reveal: M.key('photos'), ring: ['photos'] },
      { name: 'captions', async do() { await M.setList(p, 'captions', ['The first morning', 'Learning to shape loaves', 'Our busiest Saturday']); await M.pick(p, 'pages', '8'); }, reveal: M.key('captions'), ring: ['captions', 'pages'] }
    ],
    look: 'Lookbook', size: 'A5',
    async after() {
      await p.locator('#sx-bar-pages, [data-cmd=pages]').first().click().catch(() => {});
      await t.pause(1200);
      await t.shot('pb-pages');
      await M.printRows(p, t, 'pb');
    }
  });
} };

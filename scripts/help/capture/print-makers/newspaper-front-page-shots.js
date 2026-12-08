'use strict';
const M = require('./_m');
module.exports = { kind: 'shots', async run(p, base, t) {
  await M.story(p, t, {
    id: 'frontpage', p: 'fp', formRing: ['masthead', 'headline'],
    async fill() {
      await M.put(p, 'masthead', 'The Maple Street Gazette');
      await M.put(p, 'headline', 'Bakery Sells Out of Bread by Nine');
      await M.put(p, 'subhead', 'Asha Rao says the queue started before sunrise');
    },
    filledRing: ['masthead', 'headline', 'subhead'],
    extras: [
      { name: 'story', async do() {
        await M.folds(p);
        await M.put(p, 'dateline', 'MAPLE STREET');
        await M.put(p, 'body', 'Maple Street Bakery opened its doors at seven and had no loaves left by nine. Owner Asha Rao baked through the night and says she will double the order tomorrow.');
        await M.put(p, 'caption', 'The queue outside Maple Street Bakery');
      }, reveal: M.key('dateline'), ring: ['dateline', 'body', 'caption'] },
      { name: 'details', reveal: M.key('date'), ring: ['date', 'edition', 'photo', 'accent'] }
    ],
    look: 'Gazette noir', size: 'A4',
    async after() { await M.download(p, t, 'PDF'); await t.shot('fp-download', { ring: ['#sx-panel-body .sx-seg'], ringPad: 4 }); }
  });
} };

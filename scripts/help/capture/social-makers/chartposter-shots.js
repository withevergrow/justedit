/* Chart poster: find it, form, filled, looks, sizes, chart type and highlight, made. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.standard(p, t, {
      id: 'chartposter', search: 'chart poster', card: 'Chart poster',
      formRing: ['headline', 'data'],
      async fill() {
        await L.openFolds(p);
        await L.fill(p, 'eyebrow', 'Loaves sold this week');
        await L.fill(p, 'headline', 'Sourdough outsells every other loaf at Maple Street');
        await L.listRows(p, 'data', [['Sourdough', '120 loaves'], ['Seeded rye', '64 loaves'], ['Baguette', '48 loaves'], ['Milk loaf', '35 loaves']]);
        await L.fill(p, 'noteTitle', 'Sourdough sells out first');
        await L.fill(p, 'note', 'Order ahead to be sure of a loaf.');
        await L.fill(p, 'wordmark', 'Maple Street Bakery');
        await L.fill(p, 'source', 'Source: Maple Street Bakery till records. The bars are drawn to scale.');
      },
      ring: ['eyebrow', 'headline', 'data'],
      extras: [['chartposter-chart', ['chart', 'highlight', 'inside']], ['chartposter-source', ['source', 'wordmark']]],
      pick: null
    });
  }
};

'use strict';
const M = require('./_maker.js');
const ROWS = 'Name\tPrice\tDescription\tCategory\tCode\nSourdough loaf\t4.50\tSlow risen, crisp crust\tBread\tMS-01\nRye loaf\t4.80\tDark and dense\tBread\tMS-02\nLemon drizzle cake\t12.00\tWhole cake, serves eight\tCakes\tMS-03\nCarrot cake\t14.00\tCream cheese frosting\tCakes\tMS-04';
module.exports = { kind: 'shots', timeout: 240000, async run(p, base, t) {
  await M.story(p, t, { id: 'catalogue', result: 'catalogue-result', steps: [
    { name: 'catalogue-form', ring: ['.mk-modes'] },
    { do: async () => { await M.openFolds(p);
        await M.choose(p, 'kind', 'Price list'); await M.fill(p, 'business', 'Maple Street Bakery'); await M.fill(p, 'title', 'Price list 2027'); await M.fill(p, 'contact', 'hello@example.com'); await M.idle(p); },
      top: true, pause: 1500, name: 'catalogue-words', ring: ['.mk-field[data-key="kind"]', '#mk-business', '.mk-field[data-key="title"]'] },
    { do: async () => { await M.fill(p, 'items', ROWS); await p.locator('#mk-items').dispatchEvent('change'); await M.toggle(p, 'cover', false); await M.idle(p); await t.pause(800); },
      reveal: '.mk-field[data-key="items"]', gap: 6, pause: 1500, name: 'catalogue-rows', ring: ['.mk-field[data-key="items"]'] },
    { reveal: '.mk-field[data-key="currency"]', gap: 6, name: 'catalogue-more', ring: ['.mk-field[data-key="currency"]', '.mk-field[data-key="slots"]', '.mk-field[data-key="cover"]'] },
    { reveal: '.mk-stylebox', gap: 4, wait: true, pause: 1200, name: 'catalogue-styles', ring: ['.mk-stylebox .mk-style-head'] },
    { do: async () => { await M.style(p, 'Warm'); }, reveal: '.mk-sizebox', gap: 6, pause: 1400, name: 'catalogue-size', ring: ['.mk-sizebox'] }
  ] });
} };

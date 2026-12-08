'use strict';
const M = require('./_maker.js');
module.exports = { kind: 'shots', timeout: 240000, async run(p, base, t) {
  await M.story(p, t, { id: 'paycounter', result: 'paycounter-result', steps: [
    { name: 'paycounter-form', ring: ['.mk-modes'] },
    { do: async () => { await M.openFolds(p);
        await M.fill(p, 'shop', 'Maple Street Bakery'); await M.fill(p, 'upiId', 'sample@upi'); await M.fill(p, 'note', 'Bakery order'); await M.idle(p); },
      top: true, pause: 1500, name: 'paycounter-words', ring: ['#mk-shop', '#mk-upiId', '#mk-note'] },
    { do: async () => { await M.choose(p, 'lang', 'Hindi'); await M.idle(p); }, reveal: '.mk-field[data-key="lang"]', gap: 6, pause: 1500, name: 'paycounter-lang', ring: ['.mk-field[data-key="lang"]', '.mk-field[data-key="bw"]'] },
    { reveal: '.mk-stylebox', gap: 4, wait: true, pause: 1200, name: 'paycounter-styles', ring: ['.mk-stylebox .mk-style-head'] },
    { do: async () => { await M.style(p, 'Café'); }, reveal: '.mk-sizebox', gap: 6, pause: 1400, name: 'paycounter-size', ring: ['.mk-sizebox'] }
  ] });
} };

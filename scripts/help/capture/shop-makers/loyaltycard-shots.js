'use strict';
const M = require('./_maker.js');
module.exports = { kind: 'shots', timeout: 240000, async run(p, base, t) {
  await M.story(p, t, { id: 'loyaltycard', result: 'loyalty-result', steps: [
    { name: 'loyalty-form', ring: ['.mk-modes'] },
    { do: async () => { await M.openFolds(p);
        await M.fill(p, 'business', 'Maple Street Bakery'); await M.fill(p, 'tagline', 'Baked fresh every morning');
        await M.choose(p, 'stamps', '8'); await M.fill(p, 'reward', 'Your 8th loaf is free');
        await M.choose(p, 'icon', 'Heart'); await M.fill(p, 'contact', '14 Maple Street'); await M.idle(p); },
      top: true, pause: 1500, name: 'loyalty-words', ring: ['#mk-business', '.mk-field[data-key="stamps"]', '#mk-reward', '.mk-field[data-key="icon"]'] },
    { reveal: '.mk-field[data-key="holder"]', gap: 6, name: 'loyalty-holder', ring: ['#mk-holder', '#mk-number', '.mk-field[data-key="paper"]'] },
    { reveal: '.mk-stylebox', gap: 4, wait: true, pause: 1200, name: 'loyalty-styles', ring: ['.mk-stylebox .mk-style-head'] },
    { do: async () => { await M.style(p, 'Fresh'); }, pause: 1200 }
  ] });
} };

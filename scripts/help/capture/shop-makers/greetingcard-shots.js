'use strict';
const M = require('./_maker.js');
module.exports = { kind: 'shots', timeout: 240000, async run(p, base, t) {
  await M.story(p, t, { id: 'greetingcard', result: 'greeting-result', steps: [
    { name: 'greeting-form', ring: ['.mk-modes'] },
    { do: async () => { await M.openFolds(p);
        await M.choose(p, 'occasion', 'Thank you'); await M.fill(p, 'headline', 'Thank you so much');
        await M.fill(p, 'to', 'Asha Rao'); await M.fill(p, 'message', 'Thank you for the lovely cake. It made the whole party.'); await M.fill(p, 'from', 'With love, Daniel'); await M.idle(p); },
      top: true, pause: 1500, name: 'greeting-words', ring: ['.mk-field[data-key="occasion"]', '#mk-to', '#mk-message', '#mk-from'] },
    { reveal: '.mk-stylebox', gap: 4, wait: true, pause: 1200, name: 'greeting-styles', ring: ['.mk-stylebox .mk-style-head'] },
    { do: async () => { await M.style(p, 'Confetti'); }, reveal: '.mk-sizebox', gap: 6, pause: 1400, name: 'greeting-size', ring: ['.mk-sizebox'] }
  ] });
} };

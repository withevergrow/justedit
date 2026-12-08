'use strict';
const M = require('./_maker.js');
module.exports = { kind: 'shots', timeout: 240000, async run(p, base, t) {
  await M.story(p, t, { id: 'payposter', result: 'payposter-result', steps: [
    { name: 'payposter-form', ring: ['.mk-modes'] },
    { do: async () => { await M.openFolds(p);
        await M.fill(p, 'payee', 'Maple Street Bakery'); await M.fill(p, 'upiId', 'sample@upi'); await M.fill(p, 'note', 'Bakery order'); await M.idle(p); },
      top: true, pause: 1500, name: 'payposter-words', ring: ['.mk-field[data-key="mode"]', '#mk-payee', '#mk-upiId'] },
    { do: async () => { await M.choose(p, 'mode', 'Payment link'); await M.fill(p, 'link', 'https://example.com/pay'); await M.idle(p); }, top: true, name: 'payposter-link', ring: ['.mk-field[data-key="mode"]', '#mk-link'] },
    { do: async () => { await M.choose(p, 'mode', 'UPI (India)'); await M.idle(p); }, reveal: '.mk-stylebox', gap: 4, wait: true, pause: 1200, name: 'payposter-styles', ring: ['.mk-stylebox .mk-style-head'] },
    { do: async () => { await M.style(p, 'Counter card'); await p.mouse.move(5, 5); }, reveal: '.mk-sizebox', gap: 6, pause: 1400, name: 'payposter-size', ring: ['.mk-sizebox'] }
  ] });
} };

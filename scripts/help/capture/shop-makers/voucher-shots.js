'use strict';
const M = require('./_maker.js');
module.exports = { kind: 'shots', timeout: 240000, async run(p, base, t) {
  await M.story(p, t, { id: 'voucher', result: 'voucher-result', steps: [
    { name: 'voucher-form', ring: ['.mk-modes'] },
    { do: async () => { await M.openFolds(p);
        await M.fill(p, 'title', 'Gift voucher'); await M.fill(p, 'value', '£25'); await M.fill(p, 'offer', 'towards any loaf or cake');
        await M.fill(p, 'business', 'Maple Street Bakery'); await M.fill(p, 'to', 'Asha Rao'); await M.fill(p, 'from', 'Daniel');
        await M.fill(p, 'code', 'GV-0001'); await M.fill(p, 'valid', '31 December 2027'); await M.idle(p); },
      top: true, pause: 1500, name: 'voucher-words', ring: ['#mk-value', '#mk-to', '#mk-from'] },
    { reveal: '.mk-field[data-key="code"]', gap: 6, name: 'voucher-code', ring: ['#mk-code', '#mk-valid'] },
    { do: async () => { await M.toggle(p, 'qr', true); await M.idle(p); }, reveal: '.mk-field[data-key="qr"]', gap: 6, pause: 1500, name: 'voucher-qr', ring: ['.mk-field[data-key="qr"]', '.mk-field[data-key="paper"]'] },
    { reveal: '.mk-stylebox', gap: 4, wait: true, pause: 1200, name: 'voucher-styles', ring: ['.mk-stylebox .mk-style-head'] },
    { do: async () => { await M.style(p, 'Noir and gilt'); }, reveal: '.mk-sizebox', gap: 6, pause: 1400, name: 'voucher-size', ring: ['.mk-sizebox'] }
  ] });
  await M.open(p, t, 'voucher');
  await t.pause(500);
  await t.shot('voucher-many-button', { ring: ['.mk-many'] });
  await p.locator('.mk-foot button').filter({ hasText: /each row/i }).first().click();
  await p.waitForFunction(() => !document.querySelector('.mk-sheet'), null, { timeout: 60000 });
  await t.pause(5000);
  await t.shot('voucher-many');
} };

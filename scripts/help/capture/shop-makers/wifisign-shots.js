'use strict';
const M = require('./_maker.js');
module.exports = { kind: 'shots', timeout: 240000, async run(p, base, t) {
  await M.story(p, t, { id: 'wifisign', result: 'wifi-result', steps: [
    { name: 'wifi-form', ring: ['.mk-modes'] },
    { do: async () => { await M.openFolds(p);
        await M.fill(p, 'ssid', 'Maple Guest'); await M.fill(p, 'password', 'sample-password-123'); await M.choose(p, 'security', 'WPA2'); await M.idle(p); },
      top: true, pause: 1500, name: 'wifi-words', ring: ['.mk-field[data-key="ssid"]', '.mk-field[data-key="password"]', '.mk-field[data-key="security"]'] },
    { reveal: '.mk-field[data-key="hidden"]', gap: 6, name: 'wifi-more', ring: ['.mk-field[data-key="hidden"]', '.mk-field[data-key="heading"]', '.mk-field[data-key="note"]'] },
    { reveal: '.mk-stylebox', gap: 4, wait: true, pause: 1200, name: 'wifi-styles', ring: ['.mk-stylebox .mk-style-head'] },
    { do: async () => { await M.style(p, 'Boutique hotel'); }, reveal: '.mk-sizebox', gap: 6, pause: 1400, name: 'wifi-size', ring: ['.mk-sizebox'] }
  ] });
} };

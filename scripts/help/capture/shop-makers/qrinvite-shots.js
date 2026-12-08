'use strict';
const M = require('./_maker.js');
module.exports = { kind: 'shots', timeout: 240000, async run(p, base, t) {
  await M.story(p, t, { id: 'qrinvite', result: 'qrinvite-result', steps: [
    { name: 'qrinvite-form', ring: ['.mk-modes', '.mk-rsvp-tools'] },
    { do: async () => { await M.openFolds(p);
        await M.fill(p, 'names', 'Asha and Dev'); await M.fill(p, 'date', '2027-05-08'); await M.fill(p, 'time', '4 pm');
        await M.fill(p, 'venue', 'Maple Street Community Hall'); await M.fill(p, 'address', '14 Maple Street');
        await M.fill(p, 'link', 'https://example.com/rsvp'); await M.idle(p); },
      top: true, pause: 1500, name: 'qrinvite-words', ring: ['#mk-names', '#mk-date', '#mk-venue'] },
    { reveal: '.mk-field[data-key="link"]', gap: 6, name: 'qrinvite-link', ring: ['#mk-link', '.mk-field[data-key="linkKind"]'] },
    { reveal: '.mk-stylebox', gap: 4, wait: true, pause: 1200, name: 'qrinvite-styles', ring: ['.mk-stylebox .mk-style-head'] },
    { do: async () => { await M.style(p, 'Birthday'); }, reveal: '.mk-sizebox', gap: 6, pause: 1400, name: 'qrinvite-size', ring: ['.mk-sizebox'] }
  ] });
} };

'use strict';
const M = require('./_maker.js');
module.exports = { kind: 'shots', timeout: 240000, async run(p, base, t) {
  await M.story(p, t, { id: 'eventkit', result: 'eventkit-result', steps: [
    { name: 'eventkit-form', ring: ['.mk-modes', '.mk-rsvp-tools'] },
    { do: async () => { await M.openFolds(p);
        await M.fill(p, 'event', 'Maple Street Block Party'); await M.fill(p, 'date', '2027-06-19'); await M.fill(p, 'time', '2 pm till late');
        await M.fill(p, 'place', 'Maple Street Green'); await M.fill(p, 'host', 'Maple Street neighbours'); await M.fill(p, 'details', 'Bring a dish to share');
        await M.listRows(p, 'names', ['Asha Rao', 'Dev Menon', 'Lena', 'Sam']); await M.idle(p); },
      top: true, pause: 1500, name: 'eventkit-words', ring: ['#mk-event', '#mk-date', '#mk-place'] },
    { reveal: '.mk-field[data-key="names"]', gap: 6, name: 'eventkit-names', ring: ['.mk-field[data-key="names"]'] },
    { reveal: '.mk-stylebox', gap: 4, wait: true, pause: 1200, name: 'eventkit-styles', ring: ['.mk-stylebox .mk-style-head'] },
    { do: async () => { await M.style(p, 'Party'); }, reveal: '.mk-sizebox', gap: 6, pause: 1400, name: 'eventkit-size', ring: ['.mk-sizebox'] }
  ] });
} };

'use strict';
const M = require('./_maker.js');
module.exports = { kind: 'shots', timeout: 240000, async run(p, base, t) {
  await M.story(p, t, { id: 'weddingsuite', result: 'wedding-result', steps: [
    { name: 'wedding-form', ring: ['.mk-modes', '.mk-rsvp-tools'] },
    { do: async () => { await M.openFolds(p);
        await M.fill(p, 'p1', 'Asha Rao'); await M.fill(p, 'p2', 'Dev Menon'); await M.fill(p, 'date', '2027-05-08'); await M.fill(p, 'time', '4 pm'); await M.fill(p, 'p1line', 'daughter of Mr and Mrs Rao'); await M.fill(p, 'p2line', 'son of Mr and Mrs Menon');
        await M.fill(p, 'venue', 'Maple Street Community Hall'); await M.fill(p, 'address', '14 Maple Street'); await M.idle(p); },
      top: true, pause: 1500, name: 'wedding-words', ring: ['.mk-field[data-key="tradition"]', '#mk-p1', '#mk-p2'] },
    { reveal: '.mk-field[data-key="events"]', gap: 6, name: 'wedding-events', ring: ['.mk-field[data-key="events"]'] },
    { reveal: '.mk-field[data-key="savedate"]', gap: 6, name: 'wedding-pieces', ring: ['.mk-field[data-key="savedate"]', '.mk-field[data-key="rsvpcard"]', '.mk-field[data-key="menu"]'] },
    { reveal: '.mk-stylebox', gap: 4, wait: true, pause: 1200, name: 'wedding-styles', ring: ['.mk-stylebox .mk-style-head'] }
  ] });
} };

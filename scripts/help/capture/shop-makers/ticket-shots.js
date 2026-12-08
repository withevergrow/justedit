'use strict';
const M = require('./_maker.js');
module.exports = { kind: 'shots', timeout: 240000, async run(p, base, t) {
  await M.story(p, t, { id: 'ticket', result: 'ticket-result', steps: [
    { name: 'ticket-form', ring: ['.mk-modes'] },
    { do: async () => { await M.openFolds(p);
        await M.fill(p, 'event', 'Maple Street Spring Fair'); await M.fill(p, 'tagline', 'Music, food and games');
        await M.fill(p, 'date', '2027-04-17'); await M.fill(p, 'time', 'Gates 11 am'); await M.fill(p, 'venue', 'Maple Street Green');
        await M.fill(p, 'seat', 'General entry'); await M.fill(p, 'price', '£5'); await M.fill(p, 'code', 'A-0001'); await M.idle(p); },
      top: true, pause: 1500, name: 'ticket-words', ring: ['#mk-event', '#mk-date', '#mk-venue'] },
    { reveal: '.mk-field[data-key="seat"]', gap: 6, name: 'ticket-number', ring: ['#mk-code', '.mk-field[data-key="qr"]'] },
    { reveal: '.mk-stylebox', gap: 4, wait: true, pause: 1200, name: 'ticket-styles', ring: ['.mk-stylebox .mk-style-head'] },
    { do: async () => { await M.style(p, 'Classic'); }, reveal: '.mk-sizebox', gap: 6, pause: 1400, name: 'ticket-size', ring: ['.mk-sizebox'] }
  ] });
} };

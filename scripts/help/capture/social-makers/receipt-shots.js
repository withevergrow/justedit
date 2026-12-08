/* Receipt list: find it, form, filled, looks, size, footer and colour, made. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.standard(p, t, {
      id: 'receipt', search: 'receipt', card: 'Receipt list',
      formRing: ['title', 'items'],
      async fill() {
        await L.openFolds(p);
        await L.fill(p, 'title', 'Maple Street 2026');
        await L.fill(p, 'subtitle', 'A year of bread');
        await L.listRows(p, 'items', [['Loaves baked', '18,400'], ['Seeded rolls', '9,250'], ['Cinnamon buns', '3,100'], ['Regulars welcomed', '412'], ['Early mornings', '312']]);
        await L.fill(p, 'totalLabel', 'Total');
        await L.fill(p, 'total', '1 busy year');
        await L.fill(p, 'footer', 'Thank you, come again');
      },
      ring: ['title', 'subtitle', 'items'],
      extras: [['receipt-lines', ['items']], ['receipt-total', ['totalLabel', 'total', 'date', 'footer']]],
      pick: 'Ticket'
    });
  }
};

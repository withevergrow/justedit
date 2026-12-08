/* Proforma invoice (UK shown): valid until, payment details, the document, then Document changed to the tax invoice. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  timeout: 150000,
  viewport: { w: 1280, h: 1100 },
  async run(p, base, t) {
    await L.open(p, base, 'kind=proforma&country=GB', 'full');
    await L.fillSeller(p);
    await L.fillBuyer(p);
    await L.fillLines(p, [['Wedding cake, three tier', 1, 'cake', 420], ['Cupcakes, box of twelve', 8, 'box', 18], ['Delivery and set-up', 1, 'job', 40]]);
    await L.fillEnd(p, { payment: 'Account name: Maple Street Bakery\nSort code 00-00-00 · Account 00000000\nPlease pay in advance to confirm the order.', 'sign.name': 'Ben Carter', 'sign.title': 'Owner' });
    await L.settle(p, 2000);
    await L.scrollTop(p);
    await t.shot('proforma-type', { ring: '[data-le-help="docs-kind"]', ringPad: 6 });
    await L.section(p, 'Details', 8);
    await t.shot('proforma-details', { ring: ['[data-path="number"]', '[data-path="valid"]'], ringPad: 5 });
    await L.section(p, 'Payment, notes and signature', 8);
    await t.shot('proforma-payment', { ring: '[data-path="payment"]', ringPad: 6 });
    await L.scrollTop(p);
    await t.shot('proforma-document', { el: '.pdm-page', pad: 10 });
    await p.selectOption('[data-le-help="docs-kind"]', 'tax-invoice');
    await L.settle(p, 2200);
    await L.scrollTop(p);
    await t.shot('proforma-to-invoice', { ring: '[data-le-help="docs-kind"]', ringPad: 6 });
  }
};

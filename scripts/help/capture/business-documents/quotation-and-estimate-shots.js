/* Quotation and estimate (UK shown): valid until, lines, terms, the finished page, then the same lines as an invoice. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  timeout: 150000,
  viewport: { w: 1280, h: 1100 },
  async run(p, base, t) {
    await L.open(p, base, 'kind=quote&country=GB', 'full');
    await L.fillSeller(p);
    await L.fillBuyer(p);
    await L.fillLines(p, [['Wedding cake, three tier', 1, 'cake', 420], ['Cupcakes, box of twelve', 8, 'box', 18], ['Delivery and set-up', 1, 'job', 40]]);
    await L.fillEnd(p, { 'seller.vat': 'GB000000000', terms_text: 'Prices are valid for 30 days. A 50% deposit confirms the order.', 'sign.name': 'Ben Carter', 'sign.title': 'Owner', payment: 'Account name: Maple Street Bakery\nSort code 00-00-00 · Account 00000000' });
    await L.settle(p, 1800);
    await L.scrollTop(p);
    await t.shot('quote-type', { ring: '[data-le-help="docs-kind"]', ringPad: 6 });
    await L.section(p, 'Details', 8);
    await t.shot('quote-valid', { ring: '[data-path="valid"]', ringPad: 6 });
    await L.section(p, 'Lines', 8);
    await t.shot('quote-lines');
    await L.section(p, 'Payment, notes and signature', 8);
    await L.fold(p, 'More details');
    await L.field(p, '[data-path="terms_text"]', 200);
    await t.shot('quote-terms', { ring: '[data-path="terms_text"]', ringPad: 6 });
    await L.scrollTop(p);
    await t.shot('quote-document', { el: '.pdm-page', pad: 10 });

    /* Estimate: same lines, marked as not binding */
    await p.selectOption('[data-le-help="docs-kind"]', 'estimate');
    await L.settle(p, 2200);
    await t.shot('estimate-document', { el: '.pdm-page', pad: 10 });

    /* Accepted: change Document to the tax invoice */
    await p.selectOption('[data-le-help="docs-kind"]', 'tax-invoice');
    await L.settle(p, 2200);
    await L.scrollTop(p);
    await t.shot('quote-to-invoice', { ring: '[data-le-help="docs-kind"]', ringPad: 6 });
  }
};

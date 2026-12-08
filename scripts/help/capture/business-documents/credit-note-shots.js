/* Credit note (India): the original invoice number and date, the reason, tax reversed per line. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  timeout: 150000,
  viewport: { w: 1280, h: 1100 },
  async run(p, base, t) {
    await L.open(p, base, 'kind=credit-note&country=IN', 'full');
    await L.fillSeller(p, { address: '12 Maple Street\nPune, Maharashtra 411001', phone: '+91 20 5550 0000' }, { gstin: '27AAAAA0000A1Z2', pan: 'AAAAA0000A' });
    await L.pick(p, 'seller.state', '27');
    await L.fillBuyer(p, { name: 'Asha Rao Catering', address: '4 Orchard Lane\nPune, Maharashtra 411002', email: 'asha@example.com' });
    await L.put(p, 'buyer.gstin', '27BBBBB0000B1ZT');
    await L.pick(p, 'buyer.state', '27');
    await L.pick(p, 'tax.pos', '27');
    await L.put(p, 'original', 'INV-2026-0001');
    await L.put(p, 'originalDate', '2026-11-10');
    await L.put(p, 'reason', 'Returned cakes');
    await L.fillLines(p, [['Birthday cake, chocolate', 2, 'Nos', 850, 18, '1905']]);
    await L.fold(p, 'More details');
    await L.put(p, 'payment', 'Pay by bank transfer. Maple Street Bakery, account no. 00000000, IFSC SAMP0000001');
    await L.fillEnd(p, { 'sign.name': 'Ben Carter', 'sign.title': 'Owner' });
    await L.settle(p, 2200);
    await L.scrollTop(p);
    await t.shot('credit-type', { ring: '[data-le-help="docs-kind"]', ringPad: 6 });
    await L.section(p, 'Details', 8);
    await t.shot('credit-original', { ring: ['[data-path="original"]', '[data-path="originalDate"]', '[data-path="reason"]'], ringPad: 5 });
    await L.section(p, 'Lines', 8);
    await t.shot('credit-lines');
    await L.field(p, '[data-path="payment"]', 120);
    await t.shot('credit-payment', { ring: '[data-path="payment"]', ringPad: 5 });
    await L.scrollTop(p);
    await t.shot('credit-document', { el: '.pdm-page', pad: 10 });
  }
};

/* Purchase order (UK shown): your business as buyer, the supplier, delivery date, lines, terms. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  timeout: 150000,
  viewport: { w: 1280, h: 1100 },
  async run(p, base, t) {
    await L.open(p, base, 'kind=purchase-order&country=GB', 'full');
    await L.fillSeller(p);
    await L.fillBuyer(p, { name: 'Sample Flour Mills Ltd', address: '1 Mill Road\nLeeds LS2 2BB', email: 'orders@example.com' });
    await L.put(p, 'deliveryDate', '2026-12-10');
    await L.put(p, 'reference', 'Delivery to the bakery back door');
    await L.fillLines(p, [['Strong white flour, 25 kg bag', 12, 'bag', 21], ['Wholemeal flour, 25 kg bag', 6, 'bag', 23], ['Fresh yeast, 500 g', 10, 'pack', 3.5]]);
    await L.fold(p, 'More details');
    await L.put(p, 'payment', 'Pay within 14 days by bank transfer. Maple Street Bakery, account no. 00000000, IFSC SAMP0000001');
    await L.fillEnd(p, { terms_text: 'Please confirm the order by email. Deliver between 7 and 9 am.', 'sign.name': 'Ben Carter', 'sign.title': 'Owner' });
    await L.settle(p, 2000);
    await L.scrollTop(p);
    await t.shot('po-type', { ring: '[data-le-help="docs-kind"]', ringPad: 6 });
    await L.section(p, 'Your business', 8);
    await t.shot('po-buyer');
    await L.section(p, 'Supplier', 8);
    await t.shot('po-supplier', { ring: '[data-path="buyer.name"]', ringPad: 5 });
    await L.section(p, 'Details', 8);
    await t.shot('po-delivery', { ring: ['[data-path="deliveryDate"]', '[data-path="number"]'], ringPad: 5 });
    await L.section(p, 'Lines', 8);
    await t.shot('po-lines');
    await L.field(p, '[data-path="payment"]', 120);
    await t.shot('po-payment', { ring: '[data-path="payment"]', ringPad: 5 });
    await L.scrollTop(p);
    await t.shot('po-document', { el: '.pdm-page', pad: 10 });
  }
};

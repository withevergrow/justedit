/* Delivery challan (India): consignee, transport details, items with HSN, three copies. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  timeout: 150000,
  viewport: { w: 1280, h: 1100 },
  async run(p, base, t) {
    await L.open(p, base, 'kind=delivery-note&country=IN', 'full');
    await L.fillSeller(p, { address: '12 Maple Street\nPune, Maharashtra 411001', phone: '+91 20 5550 0000' }, { gstin: '27AAAAA0000A1Z2', pan: 'AAAAA0000A' });
    await L.pick(p, 'seller.state', '27');
    await L.fillBuyer(p, { name: 'Asha Rao Catering', address: '4 Orchard Lane\nBengaluru, Karnataka 560025', email: 'asha@example.com' });
    await L.put(p, 'buyer.gstin', '29CCCCC0000C1ZG');
    await L.pick(p, 'buyer.state', '29');
    await L.pick(p, 'tax.pos', '29');
    await L.put(p, 'ship.carrier', 'Sample Carriers');
    await L.put(p, 'ship.vehicle', 'MH 00 AB 0000');
    await L.put(p, 'ship.purpose', 'Goods sent for a catering event');
    await L.fillLines(p, [['Birthday cake, chocolate', 10, 'Nos', 850, null, '1905'], ['Sourdough loaves', 60, 'Nos', 110, null, '1905'], ['Cupcakes, box of six', 20, 'box', 120, null, '1905']]);
    await L.fillEnd(p, { 'sign.name': 'Ben Carter', 'sign.title': 'Owner' });
    await L.settle(p, 2000);
    await L.scrollTop(p);
    await t.shot('challan-type', { ring: '[data-le-help="docs-kind"]', ringPad: 6 });
    await L.section(p, 'Consignee', 8);
    await t.shot('challan-consignee', { ring: ['[data-path="buyer.name"]', '[data-path="buyer.state"]'], ringPad: 5 });
    await L.fold(p, 'More details');
    await L.field(p, '[data-path="buyer.gstin"]', 200);
    await t.shot('challan-gstin', { ring: '[data-path="buyer.gstin"]', ringPad: 5 });
    await L.section(p, 'Details', 8);
    await t.shot('challan-transport', { ring: ['[data-path="ship.carrier"]', '[data-path="ship.vehicle"]', '[data-path="ship.purpose"]'], ringPad: 5 });
    await L.section(p, 'Lines', 8);
    await t.shot('challan-lines', { ring: '[data-line="0"][data-key="code"]', ringPad: 5 });
    await L.scrollTop(p);
    await t.shot('challan-document', { el: '.pdm-page', pad: 10 });
    await L.pageAt(p, 1);
    await t.shot('challan-copy-two', { el: p.locator('.pdm-page').nth(1), pad: 10 });
  }
};

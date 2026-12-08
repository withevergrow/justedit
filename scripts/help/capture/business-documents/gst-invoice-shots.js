/* GST tax invoice (India): GSTIN, place of supply, HSN codes, CGST and SGST or IGST, UPI code, e-invoice file, the check. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  timeout: 120000,
  viewport: { w: 1280, h: 1100 },
  async run(p, base, t) {
    await L.open(p, base, 'kind=tax-invoice&country=IN', 'full');
    await L.fillSeller(p, { address: '12 Maple Street\nPune, Maharashtra 411001', phone: '+91 20 5550 0000' }, { gstin: '27AAAAA0000A1Z2', pan: 'AAAAA0000A' });
    await L.pick(p, 'seller.state', '27');
    await L.fillBuyer(p, { name: 'Asha Rao Catering', address: '4 Orchard Lane\nPune, Maharashtra 411002', email: 'asha@example.com' });
    await L.put(p, 'buyer.gstin', '27BBBBB0000B1ZT');
    await L.pick(p, 'buyer.state', '27');
    await L.pick(p, 'tax.pos', '27');
    await L.put(p, 'reference', 'ORDER-001');
    await L.fillLines(p, [['Birthday cake, chocolate', 10, 'Nos', 850, 18, '1905'], ['Sourdough loaves', 60, 'Nos', 110, 5, '1905'], ['Delivery by courier', 1, 'job', 500, 18, '996812']]);
    await L.fillEnd(p, { 'payQr.upi': 'maplebakery@example', payment: 'Bank: Example Bank, Pune branch\nA/c no. 000000000000 · IFSC EXMP0000000', 'sign.name': 'Ben Carter', 'sign.title': 'Owner' });
    await L.settle(p, 2000);

    await L.scrollTop(p);
    await L.section(p, 'From', 8);
    const ed = p.locator('.pdm-sec:has(h3:has-text("From")) button:has-text("Edit")').first();
    if (await ed.count()) { await ed.click(); await t.pause(800); await L.section(p, 'From', 8); }
    await t.shot('gst-seller', { ring: ['[data-path="seller.gstin"]', '[data-path="seller.pan"]', '[data-path="seller.state"]'], ringPad: 5 });
    await L.section(p, 'Bill to', 8);
    await t.shot('gst-bill-to', { ring: ['[data-path="buyer.gstin"]', '[data-path="buyer.state"]'], ringPad: 5 });
    await L.section(p, 'Details', 8);
    await t.shot('gst-place', { ring: '[data-path="tax.pos"]', ringPad: 5 });
    await L.section(p, 'Lines', 8);
    await t.shot('gst-lines', { ring: ['[data-line="0"][data-key="code"]', '[data-line="0"][data-key="rate"]'], ringPad: 5 });
    await t.shot('gst-document-intra', { el: '.pdm-page', pad: 10 });

    await L.section(p, 'Totals and tax', 8);
    await L.fold(p, 'Tax options');
    await L.field(p, '[data-path="tax.reverseCharge"]', 260);
    await t.shot('gst-tax-options', { ring: ['[data-path="tax.reverseCharge"]', '[data-path="roundTotal"]', '[data-path="words"]'], ringPad: 6 });
    await L.section(p, 'Payment, notes and signature', 8);
    await t.shot('gst-upi', { ring: '[data-path="payQr.on"]', ringPad: 8 });
    await L.section(p, 'E-invoice files', 8);
    await t.shot('gst-einvoice', { ring: 'button:has-text("GST e-invoice JSON")', ringPad: 5 });
    await L.section(p, 'Check before you send', 8);
    await t.shot('gst-check', { ring: '.pdm-checks', ringPad: 6 });

    /* A customer in another state: the tax becomes IGST */
    await L.scrollTop(p);
    await L.section(p, 'Bill to', 8);
    await L.put(p, 'buyer.gstin', '29AAAAA0000A1ZY');
    await L.pick(p, 'buyer.state', '29');
    await L.section(p, 'Details', 8);
    await L.pick(p, 'tax.pos', '29');
    await L.settle(p, 2000);
    await t.shot('gst-document-inter', { el: '.pdm-page', pad: 10 });
  }
};

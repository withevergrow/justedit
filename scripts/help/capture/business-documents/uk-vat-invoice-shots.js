/* UK VAT invoice: VAT number, company number, tax point, VAT per line, reverse charge, other currencies, the check. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  timeout: 150000,
  viewport: { w: 1280, h: 1100 },
  async run(p, base, t) {
    await L.open(p, base, 'kind=tax-invoice&country=GB', 'full');
    await L.fillSeller(p, null, { vat: 'GB000000000', company: '00000000', office: '12 Maple Street, Leeds LS1 1AA' });
    await L.fillBuyer(p);
    await L.put(p, 'supplyDate', '2026-11-20');
    await L.fillLines(p, [['Birthday cake, chocolate', 2, 'cake', 24, 20], ['Sourdough loaves', 30, 'loaf', 3.5, 0], ['Cupcakes, box of six', 4, 'box', 12, 20]]);
    await L.fillEnd(p, { payment: 'Account name: Maple Street Bakery\nSort code 00-00-00 · Account 00000000', 'sign.name': 'Ben Carter', 'sign.title': 'Owner' });
    await p.evaluate(() => { const e = document.querySelector('[data-path="tax.inclusive"]'); if (e && e.checked) e.click(); });
    await L.settle(p, 2200);
    await L.scrollTop(p);
    await L.section(p, 'From', 8);
    const ed = p.locator('.pdm-sec:has(h3:has-text("From")) button:has-text("Edit")').first();
    if (await ed.count()) { await ed.click(); await t.pause(800); await L.section(p, 'From', 8); }
    await t.shot('vat-seller', { ring: ['[data-path="seller.vat"]', '[data-path="seller.company"]'], ringPad: 5 });
    await L.section(p, 'Details', 8);
    await L.fold(p, 'More details');
    await L.field(p, '[data-path="supplyDate"]', 160);
    await t.shot('vat-taxpoint', { ring: '[data-path="supplyDate"]', ringPad: 6 });
    await L.section(p, 'Lines', 8);
    await t.shot('vat-lines', { ring: ['[data-line="0"][data-key="rate"]', '[data-line="1"][data-key="rate"]'], ringPad: 5 });
    await L.section(p, 'Totals and tax', 8);
    await L.fold(p, 'Tax options');
    await L.field(p, '[data-path="tax.reverseCharge"]', 260);
    await t.shot('vat-options', { ring: ['[data-path="tax.inclusive"]', '[data-path="tax.reverseCharge"]'], ringPad: 6 });
    await L.section(p, 'Check before you send', 8);
    await t.shot('vat-check', { ring: '.pdm-checks', ringPad: 6 });
    await L.scrollTop(p);
    await t.shot('vat-document', { el: '.pdm-page', pad: 10 });

    /* A bill in euros: an exchange rate box appears */
    await L.section(p, 'Details', 8);
    await L.pick(p, 'currency', 'EUR');
    await L.settle(p, 1500);
    await L.field(p, '[data-path="fxRate"]', 200);
    await t.shot('vat-exchange', { ring: '[data-path="fxRate"]', ringPad: 6 });
  }
};

'use strict';
const I = require('./_invoice.js');
const L = require('../pdf-studio/_lib.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, base);
    await t.pause(1200);
    await t.shot('invoice-start', { ring: p.locator('button:visible', { hasText: 'Invoice or quote' }).first() });
    await p.locator('button:visible', { hasText: 'Invoice or quote' }).first().click();
    await p.waitForSelector('[data-path="buyer.name"]', { timeout: 30000 });
    await t.pause(1200);
    await p.evaluate(() => { const sels = [...document.querySelectorAll('select')].filter((e) => e.offsetParent); const c = sels.find((e) => [...e.options].some((o) => o.value === 'IN')); if (c) c.setAttribute('data-ring-country', '1'); const d = sels.find((e) => e !== c && [...e.options].some((o) => /^Invoice$/.test(o.textContent.trim()))); if (d) d.setAttribute('data-ring-doc', '1'); });
    await p.mouse.move(1180, 400);
    await t.shot('invoice-country', { ring: ['[data-ring-doc]'] });
    await I.scrollTo(p, I.field(p, 'seller.name'), 120);
    await I.field(p, 'seller.name').fill('Maple Street Bakery');
    await I.field(p, 'seller.address').fill('12 Maple Street').catch(() => {});
    await I.scrollTo(p, I.field(p, 'buyer.name'), 120);
    await I.field(p, 'buyer.name').fill('Asha Rao Catering');
    await t.pause(600);
    await t.shot('invoice-names', { ring: [I.field(p, 'seller.name'), I.field(p, 'buyer.name')] });
    await I.scrollTo(p, I.line(p, 'description'), 120);
    await I.line(p, 'description').fill('Sourdough loaves');
    await I.line(p, 'qty').fill('20');
    await I.line(p, 'price').fill('4.50');
    await p.mouse.move(1180, 760);
    await t.pause(1000);
    await t.shot('invoice-line', { ring: [I.line(p, 'description'), I.line(p, 'qty'), I.line(p, 'price')], ringPad: 3 });
    await t.shot('invoice-download', { ring: 'button:has-text("Download PDF")' });
  }
};

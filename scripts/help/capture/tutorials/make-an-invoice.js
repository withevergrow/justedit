/* Make an invoice: start screen, Invoice or quote, country, who it is from and to, one line, download. */
'use strict';
const I = require('./_invoice.js');
module.exports = {
  kind: 'clip',
  posterAt: 0.9,
  async run(p, base, t) {
    await I.openInvoice(p, base, t);
    await p.mouse.move(640, 700);
    t.mark('start');
    await t.pause(500);
    await t.tap(p.locator('button:visible', { hasText: 'Invoice or quote' }).first(), 18);
    await p.waitForSelector('[data-path="buyer.name"]', { timeout: 30000 });
    await t.pause(1200);
    await t.to(p.locator('select:visible:has(option[value="IN"])').first(), 16);
    await t.pause(900);
    await I.scrollTo(p, I.field(p, 'seller.name'), 120);
    await t.type(I.field(p, 'seller.name'), 'Maple Street Bakery', 45);
    await t.pause(300);
    await I.scrollTo(p, I.field(p, 'buyer.name'), 120);
    await t.type(I.field(p, 'buyer.name'), 'Asha Rao Catering', 45);
    await t.pause(300);
    await I.scrollTo(p, I.line(p, 'description'), 120);
    await t.type(I.line(p, 'description'), 'Sourdough loaves', 45);
    await t.pause(300);
    const retype = async (loc, text) => { const at = await t.to(loc, 14); await t.pause(150); await p.mouse.click(at.x, at.y, { clickCount: 3 }); await p.keyboard.type(text, { delay: 120 }); };
    await retype(I.line(p, 'qty'), '20');
    await t.pause(500);
    await retype(I.line(p, 'price'), '4.50');
    await t.pause(1200);
    p.on('download', () => {});
    await t.tap(p.locator('button:visible:has-text("Download PDF")').first(), 20);
    await t.pause(1600);
    t.mark('end');
  }
};

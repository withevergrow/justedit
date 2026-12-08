/* Safe to send clip: open a quote, make a copy to send, see the checks, reach the download. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'clip',
  posterAt: 0.9,
  async run(p, base, t) {
    await L.start(p, base);
    await L.addDoc(p, 'leakyQuote', 'Wedding cake quote.pdf');
    await p.evaluate(() => PS.openPanel('security'));
    await p.waitForSelector('.sec-pane .sec-entry');
    await p.mouse.move(700, 600);
    await t.pause(1200);
    t.mark('start');
    await t.tap(p.locator('[data-sec="send"]'), 18);
    await p.waitForSelector('[data-sec-run="send"]');
    await t.pause(1400);
    await t.tap(p.locator('[data-sec-run="send"]'), 16);
    await p.waitForSelector('.sec-result .sec-card-ok, .sec-result .sec-card-warn', { timeout: 90000 });
    await t.pause(1400);
    await p.locator('#ps-panel-body').evaluate((e) => e.scrollTo({ top: 400, behavior: 'smooth' }));
    await t.pause(1500);
    const dl = p.locator('[data-sec-download]:visible').first();
    await dl.evaluate((e) => e.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
    await t.pause(600);
    await t.to(dl, 16);
    await t.pause(1000);
    t.mark('end');
  }
};

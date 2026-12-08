/* Safety check pictures: a clean file, a file with a script, what was found, and the safe copy. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    /* A clean file first. */
    await L.start(p, base);
    await L.addFile(p, t, t.sample.pdf('invoice'));
    await p.evaluate(() => PS.openPanel('security'));
    await p.waitForSelector('.sec-pane .sec-entry');
    await p.mouse.move(700, 790);
    await t.pause(500);
    await t.shot('safety-entry', { ring: '[data-sec="safety"]', ringPad: 3 });
    await p.evaluate(() => PS.security.go('safety'));
    await p.waitForSelector('.sec-verdict', { timeout: 30000 });
    await t.pause(900);
    console.log('  clean verdict:', await p.locator('.sec-verdict').innerText());
    await t.shot('safety-clean', { el: '#ps-panel', pad: 4, ring: '.sec-verdict', ringPad: 3 });

    /* A file with a script in it. */
    await L.start(p, base);
    await L.addDoc(p, 'leakyQuote', 'Wedding cake quote.pdf');
    await p.evaluate(() => PS.openPanel('security'));
    await p.waitForSelector('.sec-pane .sec-entry');
    await p.evaluate(() => PS.security.go('safety'));
    await p.waitForSelector('.sec-verdict', { timeout: 30000 });
    await p.mouse.move(700, 790);
    await t.pause(900);
    await t.shot('safety-warning', { el: '#ps-panel', pad: 4, ring: '.sec-verdict', ringPad: 3 });
    const found = p.locator('.sec-findings');
    await found.evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await t.pause(500);
    await t.shot('safety-found', { el: '#ps-panel', pad: 4, ring: '.sec-findings', ringPad: 3 });
    const mk = p.locator('[data-sec-run="safe"]');
    await mk.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await t.pause(400);
    await t.shot('safety-make', { el: '#ps-panel', pad: 4, ring: mk, ringPad: 4 });
    await mk.click();
    await p.waitForSelector('.sec-result .sec-card-ok, .sec-result .sec-card-warn', { timeout: 60000 });
    await p.locator('#ps-panel-body').evaluate((e) => { e.scrollTop = 0; });
    await t.pause(900);
    await t.shot('safety-copy', { el: '#ps-panel', pad: 4, ring: '.sec-result', ringPad: 2 });
  }
};

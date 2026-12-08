/* Safe to send pictures: the entry, the options, the result, and the checks on the new file. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, base);
    await L.addDoc(p, 'leakyQuote', 'Wedding cake quote.pdf');
    await p.evaluate(() => PS.openPanel('security'));
    await p.waitForSelector('.sec-pane .sec-entry');
    await p.mouse.move(700, 790);
    await t.pause(500);
    await t.shot('send-entry', { ring: '[data-sec="send"]', ringPad: 3 });

    await p.evaluate(() => PS.security.go('send'));
    await p.waitForSelector('[data-sec-run="send"]');
    await t.pause(1500);
    console.log('  options:', (await p.locator('.sec-opts').innerText()).replace(/\n+/g, ' | '));
    await t.shot('send-options', { el: '#ps-panel', pad: 4, ring: '.sec-opts', ringPad: 3 });
    const go = p.locator('[data-sec-run="send"]');
    await go.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await t.pause(400);
    await t.shot('send-run', { el: '#ps-panel', pad: 4, ring: go, ringPad: 4 });
    await go.click();
    await p.waitForSelector('.sec-result .sec-card-ok, .sec-result .sec-card-warn', { timeout: 90000 });
    await p.locator('#ps-panel-body').evaluate((e) => { e.scrollTop = 0; });
    await t.pause(900);
    await t.shot('send-ready', { el: '#ps-panel', pad: 4, ring: '.sec-card', ringPad: 3 });
    const sub = p.locator('.sec-result .sec-sub').nth(1);
    await sub.evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await t.pause(500);
    await t.shot('send-checks', { el: '#ps-panel', pad: 4, ring: sub, ringPad: 3 });
    const dl = p.locator('[data-sec-download]');
    await dl.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await t.pause(400);
    await t.shot('send-download', { el: '#ps-panel', pad: 4, ring: dl, ringPad: 4 });
  }
};

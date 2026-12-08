/* What a PDF reveals pictures: the list of hidden details, open groups, Remove all of this, and the before and after table. */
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
    await t.shot('reveal-entry', { ring: '[data-sec="reveal"]', ringPad: 3 });

    await p.evaluate(() => PS.security.go('reveal'));
    await p.waitForSelector('.sec-group', { timeout: 30000 });
    await t.pause(900);
    await t.shot('reveal-summary', { ring: '.sec-summary', ringPad: 3 });

    const body = p.locator('#ps-panel-body');
    await p.locator('.sec-group[data-group="info"] summary').click();
    await t.pause(500);
    await p.locator('.sec-group[data-group="info"]').evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await t.pause(500);
    await t.shot('reveal-who', { el: '#ps-panel', pad: 4, ring: '.sec-group[data-group="info"]', ringPad: 2 });
    await p.locator('.sec-group[data-group="info"] summary').click();

    await p.locator('.sec-group[data-group="hiddenText"] summary').click();
    await t.pause(500);
    await p.locator('.sec-group[data-group="hiddenText"]').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await t.pause(500);
    await t.shot('reveal-hidden', { el: '#ps-panel', pad: 4, ring: '.sec-group[data-group="hiddenText"]', ringPad: 2 });
    await p.locator('.sec-group[data-group="hiddenText"] summary').click();

    await p.locator('.sec-group[data-group="comments"] summary').click();
    await t.pause(500);
    await p.locator('.sec-group[data-group="comments"]').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await t.pause(500);
    await t.shot('reveal-comments', { el: '#ps-panel', pad: 4, ring: '.sec-group[data-group="comments"]', ringPad: 2 });
    await p.locator('.sec-group[data-group="comments"] summary').click();

    const rm = p.locator('[data-sec-run="scrub"]');
    await rm.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await t.pause(500);
    await t.shot('reveal-remove', { el: '#ps-panel', pad: 4, ring: rm, ringPad: 4 });
    await rm.click();
    await p.waitForSelector('.sec-ba', { timeout: 60000 });
    await t.pause(900);
    await body.evaluate((e) => { e.scrollTop = 0; });
    await t.pause(400);
    await t.shot('reveal-after', { el: '#ps-panel', pad: 4, ring: '.sec-ba', ringPad: 3 });
    const dl = p.locator('[data-sec-download]');
    await dl.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await t.pause(400);
    await t.shot('reveal-download', { el: '#ps-panel', pad: 4, ring: dl, ringPad: 4 });
  }
};

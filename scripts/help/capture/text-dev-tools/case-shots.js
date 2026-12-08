/* Case converter: the page, a few cases, every case at once, use as input and download. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'case-converter', 100);
    await t.shot('case-open', { ring: '#inp', ringPad: 4 });
    await C.fill(p, '#inp', 'maple street bakery opens at seven every morning');
    await p.locator('[data-k="title"]').first().click(); await p.waitForTimeout(700);
    await t.shot('case-title', { ring: '[data-k="title"]', ringPad: 5 });
    await p.locator('[data-k="camel"]').first().click(); await p.waitForTimeout(700);
    await t.shot('case-camel', { ring: ['[data-k="camel"]', '#copy'], ringPad: 5 });
    await p.locator('[data-k="kebab"]').first().click(); await p.waitForTimeout(700);
    await t.shot('case-kebab', { ring: '[data-k="kebab"]', ringPad: 5 });
    await p.locator('#use').scrollIntoViewIfNeeded(); await p.waitForTimeout(400);
    await t.shot('case-actions', { ring: ['#use', '#dl', '#sample', '#clear'], ringPad: 5 });
    await p.evaluate(() => { const e = [...document.querySelectorAll('main h2,main h3')].find((x) => /Every case at once/.test(x.textContent)); if (e) e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -110); });
    await p.waitForTimeout(500);
    await t.shot('case-all');
  }
};

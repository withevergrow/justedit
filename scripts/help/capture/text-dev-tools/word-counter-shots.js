/* Word counter: the empty page, the counts, goals and the most used words. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'word-counter');
    await t.shot('wc-open', { ring: '#txt', ringPad: 4 });
    await C.fill(p, '#txt', C.BAKERY);
    await C.scroll(p, 84);
    await t.shot('wc-counts', { ring: '#txt', ringPad: 4 });
    await p.locator('button[data-v="meta"]').click(); await p.waitForTimeout(700);
    await t.shot('wc-meta', { ring: 'button[data-v="meta"]', ringPad: 5 });
    await p.locator('button[data-v="x"]').click(); await p.waitForTimeout(700);
    await t.shot('wc-x', { ring: 'button[data-v="x"]', ringPad: 5 });
    await p.locator('button[data-v="custom"]').click(); await p.waitForTimeout(500);
    await p.locator('#gN').fill('60'); await p.waitForTimeout(500);
    await p.locator('button[data-v="words"]').click(); await p.waitForTimeout(700);
    await t.shot('wc-custom', { ring: ['button[data-v="custom"]', '#gN'], ringPad: 5 });
    await p.locator('button[data-v="none"]').click(); await p.waitForTimeout(400);
    await p.evaluate(() => { const e = [...document.querySelectorAll('main *')].find((x) => /Most used words/.test(x.textContent) && x.children.length < 3); if (e) e.scrollIntoView({ block: 'center' }); });
    await p.waitForTimeout(500);
    await t.shot('wc-keywords');
  }
};

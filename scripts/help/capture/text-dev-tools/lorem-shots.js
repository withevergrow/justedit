/* Lorem ipsum generator: the page, units, length, formats and the opening phrase. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'lorem-ipsum-generator', 100);
    await t.shot('lorem-open', { ring: ['[data-u="p"]', '#n'], ringPad: 5 });
    await p.locator('#n').fill('5'); await p.waitForTimeout(600);
    await p.locator('[data-v="long"]').first().click(); await p.waitForTimeout(700);
    await t.shot('lorem-length', { ring: '[data-v="long"]', ringPad: 5 });
    await p.locator('[data-u="s"]').first().click(); await p.waitForTimeout(500);
    await p.locator('#n').fill('4'); await p.waitForTimeout(700);
    await t.shot('lorem-sentences', { ring: '[data-u="s"]', ringPad: 5 });
    await p.locator('[data-u="w"]').first().click(); await p.waitForTimeout(500);
    await p.locator('#n').fill('25'); await p.waitForTimeout(700);
    await t.shot('lorem-words', { ring: '[data-u="w"]', ringPad: 5 });
    await p.locator('[data-u="p"]').first().click(); await p.waitForTimeout(400);
    await p.locator('#n').fill('2'); await p.locator('[data-v="short"]').first().click(); await p.waitForTimeout(400);
    await p.locator('[data-f="html"]').first().click(); await p.waitForTimeout(700);
    await t.shot('lorem-html', { ring: '[data-f="html"]', ringPad: 5 });
    await p.locator('[data-f="md"]').first().click(); await p.waitForTimeout(700);
    await t.shot('lorem-markdown', { ring: '[data-f="md"]', ringPad: 5 });
    await p.locator('[data-f="text"]').first().click(); await p.waitForTimeout(400);
    await p.locator('label:has(#start)').click(); await p.waitForTimeout(700);
    await t.shot('lorem-start', { ring: 'label:has(#start)', ringPad: 6 });
    await t.shot('lorem-copy', { ring: ['#copy', '#dl', '#gen'], ringPad: 5 });
  }
};

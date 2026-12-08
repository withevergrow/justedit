/* Compare two texts: the page, side by side, inline, words, and the ignore options. */
'use strict';
const C = require('./_common');
const A = 'Maple Street Bakery\nOpen: 7am to 5pm\nSourdough 4.50\nRye 4.00\nCinnamon buns on Saturday\nCall 555 0100';
const B = 'Maple Street Bakery\nOpen: 7am to 6pm\nSourdough 4.50\nSeeded loaf 4.25\nRye 4.00\nCinnamon buns on Saturday and Sunday\nCall 555 0100';
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'text-diff', 100);
    await t.shot('diff-open', { ring: ['#a', '#b'], ringPad: 4 });
    await p.locator('#a').fill(A); await p.locator('#b').fill(B); await p.waitForTimeout(900);
    await t.shot('diff-split', { ring: '[data-view="split"]', ringPad: 5 });
    await p.locator('[data-view="unified"]').first().click(); await p.waitForTimeout(800);
    await t.shot('diff-inline', { ring: '[data-view="unified"]', ringPad: 5 });
    await p.locator('[data-mode="word"]').first().click(); await p.waitForTimeout(800);
    await t.shot('diff-words', { ring: '[data-mode="word"]', ringPad: 5 });
    await p.locator('[data-mode="line"]').first().click();
    await p.locator('[data-view="split"]').first().click(); await p.waitForTimeout(500);
    const pad = '\nFind us on Mill Lane\nBring your own bag\nWe close on Mondays\nCards and cash welcome\nThank you for shopping local\nSee you soon';
    await p.locator('#a').fill(A + pad); await p.locator('#b').fill(B + pad); await p.waitForTimeout(600);
    await p.locator('label:has(#oc)').click(); await p.waitForTimeout(800);
    await t.shot('diff-only-changes', { ring: 'label:has(#oc)', ringPad: 8 });
    await p.locator('label:has(#oc)').click();
    await p.locator('#swap').scrollIntoViewIfNeeded();
    await t.shot('diff-swap', { ring: ['#swap', 'label:has(#ic)', 'label:has(#iw)'], ringPad: 6 });
  }
};

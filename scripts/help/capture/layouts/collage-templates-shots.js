/* Collage maker: the Templates tab. */
'use strict';
const C = require('./_collage.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.openBuilder(p, t);
    await p.locator('.sx-cl-tabs button', { hasText: 'Templates' }).click();
    await p.waitForSelector('.sx-cg-card', { timeout: 20000 });
    await t.pause(2000);
    await t.shot('collage-templates', { ring: '.sx-cl-tabs' });
    await p.locator('.sx-cg-card', { hasText: 'Coquette' }).first().click();
    await p.waitForFunction(() => document.querySelectorAll('.sx-cg-card').length >= 8, null, { timeout: 20000 });
    await t.pause(1800);
    await t.shot('collage-template-style');
  }
};

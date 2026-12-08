/* Case converter: a sentence is pasted, turned into Title Case and camelCase, and copied. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await C.open(p, base, 'case-converter', 150);
    t.mark('start'); await t.pause(500);
    await t.tap(p.locator('#inp'), 18); await p.keyboard.insertText('maple street bakery opens at seven every morning'); await t.pause(900);
    await t.tap(p.locator('[data-k="title"]').first(), 18); await t.pause(1100);
    await t.tap(p.locator('[data-k="camel"]').first(), 14); await t.pause(1100);
    await t.tap(p.locator('[data-k="snake"]').first(), 14); await t.pause(1100);
    await t.tap(p.locator('#copy'), 16); await t.pause(1300);
    t.mark('end');
  }
};

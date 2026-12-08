/* Unit converter: "5 km to mi" is typed and converted, then Weight and Temperature are opened. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await C.open(p, base, 'unit-converter', 150);
    t.mark('start'); await t.pause(500);
    await t.tap(p.locator('#q'), 18); await p.keyboard.type('5 km to mi', { delay: 85 }); await p.keyboard.press('Enter'); await t.pause(1500);
    await t.tap(p.locator('[data-c="weight"]').first(), 18); await t.pause(1100);
    await t.tap(p.locator('[data-c="temperature"]').first(), 14); await t.pause(1100);
    await t.tap(p.locator('#swap'), 14); await t.pause(1100);
    t.mark('end');
  }
};

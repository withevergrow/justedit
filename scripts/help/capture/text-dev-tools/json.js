/* JSON formatter: a sample is formatted, a comma is added to break it, and removing it makes it valid. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await C.open(p, base, 'json-formatter', 150);
    t.mark('start'); await t.pause(500);
    await t.tap(p.locator('#inp'), 16); await p.keyboard.insertText(C.JSON_OK); await t.pause(1500);
    await t.tap(p.locator('button[data-v="tree"]').first(), 16); await t.pause(1400);
    await t.tap(p.locator('button[data-v="text"]').first(), 12); await t.pause(700);
    await t.tap(p.locator('#inp'), 16); await p.keyboard.press('Control+End'); await p.keyboard.press('Backspace'); await t.pause(1700);
    await p.keyboard.type('}', { delay: 120 }); await t.pause(1500);
    t.mark('end');
  }
};

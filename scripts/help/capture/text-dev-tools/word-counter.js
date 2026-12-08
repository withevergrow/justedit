/* Word counter: a text is pasted, the counts update and the goal bar shows the room left. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await C.open(p, base, 'word-counter', 150);
    t.mark('start');
    await t.tap(p.locator('#txt'), 18); await t.pause(300);
    await p.keyboard.insertText(C.BAKERY.slice(0, 120)); await t.pause(400);
    await p.keyboard.insertText(C.BAKERY.slice(120)); await t.pause(1000);
    await t.tap(p.locator('button[data-v="meta"]'), 18); await t.pause(1200);
    await t.tap(p.locator('button[data-v="x"]'), 14); await t.pause(1200);
    t.mark('end');
  }
};

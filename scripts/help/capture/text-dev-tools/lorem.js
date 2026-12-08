/* Lorem ipsum generator: paragraphs, a count of five, the opening phrase off and on, copy. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await C.open(p, base, 'lorem-ipsum-generator', 150);
    t.mark('start'); await t.pause(600);
    await t.tap(p.locator('#n'), 14); await p.keyboard.press('Control+A'); await p.keyboard.type('5', { delay: 90 }); await t.pause(1100);
    await t.tap(p.locator('[data-v="long"]').first(), 16); await t.pause(1100);
    await t.tap(p.locator('[data-f="html"]').first(), 16); await t.pause(1200);
    await t.tap(p.locator('#copy'), 16); await t.pause(1300);
    t.mark('end');
  }
};

/* Certificates for a whole class: the maker, a new line of wording, a list of names, five files in a zip. */
'use strict';
const C = require('./_cert.js');
module.exports = {
  kind: 'clip',
  posterAt: 0.92,
  async run(p, base, t) {
    await C.openMaker(p, t);
    await p.mouse.move(640, 700);
    await t.pause(900);
    t.mark('start');
    await t.pause(500);
    const forBox = p.locator('textarea:visible').first();
    await t.tap(forBox, 16);
    await p.keyboard.press('Control+A');
    await t.pause(400);
    await p.keyboard.type('for taking part in the Year 5 science fair', { delay: 35 });
    await t.pause(1500);
    await t.tap(p.locator('.mk-foot .mk-many'), 18);
    await p.waitForFunction(() => document.querySelector('.vx-map'), null, { timeout: 30000 });
    await C.hideToast(p);
    await C.paste(p, t, true);
    await C.wizard(p, t, true);
    await t.pause(500);
    t.mark('end');
  }
};

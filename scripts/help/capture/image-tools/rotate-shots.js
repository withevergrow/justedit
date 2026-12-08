/* Rotate and flip: the page with a photo added, the turn buttons, and the straighten slider. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'rotate-flip-image');
    await C.add(t, p, [C.PHOTO('travel-07')]);
    await C.scroll(p, 84);
    await t.shot('rotate-added', { ring: ['#rl', '#rr', '#fh', '#fv'], ringPad: 5 });
    await t.tap(p.locator('#rr'), 6); await t.pause(500);
    await t.tap(p.locator('#fh'), 6); await t.pause(900);
    await t.shot('rotate-turned', { ring: ['#rr', '#fh'], ringPad: 5 });
    await t.tap(p.locator('#reset'), 6); await t.pause(500);
    await t.tap(p.locator('#angn'), 8); await p.fill('#angn', '3'); await p.keyboard.press('Tab'); await t.pause(1000);
    await t.shot('rotate-straighten', { ring: ['#ang', '#angn'], ringPad: 6 });
  }
};

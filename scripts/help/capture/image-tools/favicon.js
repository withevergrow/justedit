/* Favicon generator: a logo is added, the shape is changed, and every file is downloaded together. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await C.open(p, base, 'favicon-generator');
    p.on('download', () => {});
    t.mark('start');
    await t.pause(600);
    await C.pick(t, p, ['assets/icons/icon-512.png'], 1800);
    await t.tap(p.locator('[data-v="50"]').first(), 18); await t.pause(1000);
    await t.tap(p.locator('[data-v="0"]').first(), 10); await t.pause(1000);
    await t.tap(p.locator('[data-v="22"]').first(), 10); await t.pause(1000);
    await t.tap(p.locator('#dlAll'), 18); await t.pause(1500);
    t.mark('end');
  }
};

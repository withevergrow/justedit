/* Password generator: the length is raised, symbols are switched off and on, and the password is copied. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await C.open(p, base, 'password-generator', 120);
    t.mark('start'); await t.pause(700);
    await t.slide(p.locator('#len'), 32); await t.pause(900);
    const sy = p.locator('label:has(#sy)');
    await t.tap(sy, 18); await t.pause(900);
    await t.tap(sy, 8); await t.pause(900);
    await t.tap(p.locator('#regen'), 16); await t.pause(800);
    await t.tap(p.locator('[data-mode="pp"]').first(), 16); await t.pause(1200);
    await t.tap(p.locator('#copy'), 16); await t.pause(1300);
    t.mark('end');
  }
};

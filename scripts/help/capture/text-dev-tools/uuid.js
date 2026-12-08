/* UUID generator: one UUID is copied, ten are made and shown as JSON, and all are copied. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await C.open(p, base, 'uuid-generator', 200);
    t.mark('start'); await t.pause(600);
    await t.tap(p.locator('button[data-v="7"]').first(), 18); await t.pause(900);
    await t.tap(p.locator('#copyOne'), 18); await t.pause(900);
    await t.tap(p.locator('[data-bulk="10"]').first(), 18); await t.pause(1200);
    await t.tap(p.locator('button[data-v="json"]').first(), 16); await t.pause(1100);
    await t.tap(p.locator('#copyAll'), 16); await t.pause(1200);
    t.mark('end');
  }
};

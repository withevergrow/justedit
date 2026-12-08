/* Hash generator: "hello" is typed, the hashes update, the expected hash is pasted to check it, and SHA-256 is copied. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await C.open(p, base, 'hash-generator', 150);
    t.mark('start'); await t.pause(500);
    await t.tap(p.locator('#inp'), 18); await p.keyboard.type('hello', { delay: 150 }); await t.pause(1000);
    await t.tap(p.locator('#ver'), 18); await p.keyboard.insertText('2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824'); await t.pause(1400);
    await t.tap(p.locator('#copyMain'), 16); await t.pause(1200);
    t.mark('end');
  }
};

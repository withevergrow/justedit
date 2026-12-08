/* Resize a signature: a photo of a signature is added, the pixel size and limit are picked, ink is set to black, and it is downloaded. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await C.open(p, base, 'resize-signature');
    const sig = await C.signature(p);
    p.on('download', () => {});
    t.mark('start');
    await t.pause(600);
    await C.pick(t, p, [sig], 2200);
    await t.tap(p.locator('[data-v="280x120"]').first(), 18); await t.pause(900);
    await t.tap(p.locator('[data-v="140x60"]').first(), 10); await t.pause(900);
    await t.tap(p.locator('[data-v="10"]').first(), 10); await t.pause(900);
    await t.tap(p.locator('[data-v="black"]').first(), 10); await t.pause(1000);
    await t.tap(p.locator('#dl'), 18); await t.pause(1500);
    t.mark('end');
  }
};

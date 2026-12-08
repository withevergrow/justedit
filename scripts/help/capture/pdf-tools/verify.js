/* Verify a file: the check page is opened from a receipt link that carries the expected fingerprint, the same file is added, and the page says it matches. */
'use strict';
const C = require('./_common');
const SHA = '0e667d3ad8e8cc588d1f989afc15a89bab892c7cc22c3007b71e656ab9cbb3c9';
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await p.goto(base + '/verify/#sha256=' + SHA, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
    await C.scroll(p, 150);
    t.mark('start');
    await t.pause(900);
    await C.pick(t, p, [C.CONTRACT], 2400);
    await p.mouse.move(1150, 700, { steps: 12 }); await t.pause(1000);
    t.mark('end');
  }
};

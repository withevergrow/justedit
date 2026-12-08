/* Verify a file: the empty page, a fingerprint on its own, a receipt link with a match, a mismatch, and the paste box. */
'use strict';
const C = require('./_common');
const SHA = '0e667d3ad8e8cc588d1f989afc15a89bab892c7cc22c3007b71e656ab9cbb3c9';
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'verify');
    await C.scroll(p, 150);
    await t.shot('verify-open', { ring: p.locator('#tool button:has-text("Choose a file")').first(), ringPad: 8 });
    await C.add(t, p, [C.CONTRACT], 2200);
    await C.scroll(p, 150);
    await t.shot('verify-fingerprint', { ring: ['#vf-short', '#vf-copy'], ringPad: 6 });
    await t.tap(p.locator('#vf-manual summary'), 6); await t.pause(500);
    await p.locator('#vf-paste').fill(SHA); await t.pause(800);
    await C.scroll(p, -120);
    await t.shot('verify-paste', { ring: ['#vf-paste'], ringPad: 6 });
    await p.goto('about:blank');
    await p.goto(base + '/verify/#sha256=' + SHA, { waitUntil: 'networkidle' });
    await p.waitForTimeout(900);
    await C.scroll(p, 150);
    await t.shot('verify-link', { ring: '#vf-expected', ringPad: 6 });
    await C.add(t, p, [C.CONTRACT], 2200);
    await C.scroll(p, 150);
    await t.shot('verify-match', { ring: '#vf-verdict', ringPad: 6 });
    await C.add(t, p, [C.BUNDLE('letter')], 2200);
    await C.scroll(p, 150);
    await t.shot('verify-different', { ring: '#vf-verdict', ringPad: 6 });
  }
};

/* Resize a signature: the empty page, a signature photo cleaned and sized, and the size limit and ink choices. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'resize-signature');
    await t.shot('signature-open');
    await C.add(t, p, [await C.signature(p)], 2800);
    await C.scroll(p, 84);
    await t.shot('signature-result', { ring: '#dl', ringPad: 6 });
    await p.evaluate(() => window.scrollBy(0, 330)); await t.pause(400);
    await t.tap(p.locator('[data-v="black"]').first(), 6); await t.pause(1000);
    await t.shot('signature-ink', { ring: ['[data-v="black"]', '#thr'], ringPad: 6 });
  }
};

/* Red-eye: the tool and its options bar. The sample photos have no red eyes, so no result picture is made. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  timeout: 40000,
  async run(p, base, t) {
    await L.start(p, t, '/assets/photos/stock/portrait-business/portrait-business-009-full.jpg');
    await L.tool(p, 'redeye'); await t.pause(1500);
    await p.mouse.move(950, 400); await t.pause(300);
    await t.shot('redeye-tool', { ring: p.locator('button[aria-label^="Red-eye ("]').first() });
    await t.shot('redeye-options', { clip: { x: 0, y: 48, width: 845, height: 90 } });
  }
};

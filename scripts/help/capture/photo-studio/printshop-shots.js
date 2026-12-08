/* Send to print shop: the dialog that makes the print file. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.photoDesign(p, t, {});
    await L.open(p, t, 'export', null, 1200);
    const row = p.locator('#sx-panel-body [data-act=printshop]');
    await row.scrollIntoViewIfNeeded();
    await t.pause(400);
    await t.shot('ps-row', { ring: row, ringPad: 4 });
    await t.tap(row, 10);
    await p.mouse.move(640, 790);
    await t.pause(4000);
    await t.shot('ps-dialog');
  }
};

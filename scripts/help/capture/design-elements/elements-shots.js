/* Elements pictures: shapes, lines, icons, stickers, emoji, illustrations and frames. */
'use strict';
const L = require('./_lib.js');
const tile = (p, n) => p.locator('#sx-panel-body .sx-tile:visible').nth(n);
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.blank(p, t);
    await L.hideToasts(p);
    await t.panel('elements');
    await t.pause(600);
    await t.shot('elements-home', { ring: p.locator('.el-cat[data-cat="shapes"]:visible').first(), ringPad: 4 });
    /* Shapes */
    await p.locator('.el-cat[data-cat="shapes"]:visible').first().click();
    await t.pause(1200);
    await t.shot('shapes-panel', { ring: p.locator('.el-sgrid .sx-tile[aria-label="Circle"]').first() });
    await p.locator('.el-sgrid .sx-tile[aria-label="Circle"]').first().click();
    await t.pause(1000);
    await t.shot('shapes-toolbar', { ring: ['button[aria-label="Fill color"]', 'button:visible:has-text("Border")'] });
    /* Lines */
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await t.panel('elements', { tab: 'lines' });
    await p.mouse.move(1100, 700);
    await t.pause(900);
    await t.shot('lines-panel');
    /* Icons */
    await t.panel('elements', { tab: 'icons' });
    await p.mouse.move(1100, 700);
    await t.pause(1500);
    await t.shot('icons-panel');
    await tile(p, 0).click().catch(() => {});
    await t.pause(1000);
    await t.shot('icons-added');
    /* Stickers */
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await t.panel('elements', { tab: 'stickers' });
    await p.mouse.move(1100, 700);
    await t.pause(1200);
    await t.shot('stickers-panel');
    /* Emoji */
    await t.panel('elements', { tab: 'emoji' });
    await p.mouse.move(1100, 700);
    await t.pause(1200);
    await t.shot('emoji-panel');
    /* Illustrations */
    await t.panel('elements', { tab: 'illustrations' });
    await p.mouse.move(1100, 700);
    await t.pause(1500);
    await t.shot('illustrations-panel');
  }
};

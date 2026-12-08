/* Illustrations (added and recoloured) and photo frames. */
'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.blank(p, t);
    await L.hideToasts(p);
    await t.panel('elements', { tab: 'illustrations' });
    await p.mouse.move(1100, 700);
    await t.pause(1500);
    await t.shot('illustrations-panel', { ring: p.locator('#sx-panel-body .sx-tile:visible').first() });
    await p.locator('#sx-panel-body .sx-tile:visible').first().click();
    await t.pause(1200);
    await t.shot('illustrations-added');
    /* Frames */
    await t.studio();
    await t.fromPhoto('/assets/photos/collage/people-07.jpg');
    await L.deselect(p);
    await L.hideToasts(p);
    await t.panel('elements', { tab: 'frames' });
    await p.mouse.move(1100, 740);
    await t.pause(1200);
    await t.shot('frames-panel', { clip: { x: 0, y: 48, width: 420, height: 752 } });
    await p.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().find((x) => x.type === 'image'); if (l) c.scene.select([l.id]); });
    await t.pause(600);
    await p.locator('#sx-panel-body .sx-tile:visible').nth(0).click();
    await t.pause(1500);
    await t.shot('frames-applied');
  }
};

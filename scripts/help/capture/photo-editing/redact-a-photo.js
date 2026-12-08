/* Redact a photo: pick Blur, drag over a face, pick Box, drag over another. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'clip',
  posterAt: 0.92,
  async run(p, base, t) {
    await L.start(p, t);
    await L.selectPhoto(p);
    await t.panel('redact');
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await p.mouse.move(1150, 740);
    await t.pause(1500);
    t.mark('start');
    await t.pause(500);
    await t.tap(p.locator('#sx-panel-body .sxp-mode[data-mode="blur"]').first(), 18);
    await t.pause(500);
    await t.to({ x: 722, y: 262 }, 16);
    await p.mouse.down();
    await p.mouse.move(822, 360, { steps: 22 });
    await p.mouse.up();
    await t.pause(1300);
    await p.keyboard.press('Escape');
    await p.evaluate(() => { window.LEStudio.scene.select([]); window.LEStudio.openPanel('redact'); });
    await t.pause(700);
    await t.tap(p.locator('#sx-panel-body .sxp-mode[data-mode="solid"]').first(), 18);
    await t.pause(500);
    await t.to({ x: 880, y: 330 }, 16);
    await p.mouse.down();
    await p.mouse.move(985, 440, { steps: 22 });
    await p.mouse.up();
    await t.pause(1500);
    await p.mouse.move(1150, 740, { steps: 12 });
    await t.pause(1000);
    t.mark('end');
  }
};

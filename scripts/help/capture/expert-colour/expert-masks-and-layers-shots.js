/* Masks and layers: an adjustment layer, the add menu, a gradient mask, the Mask page and History. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  viewport: { w: 1280, h: 900 },
  timeout: 90000,
  async run(p, base, t) {
    await L.start(p, t, '/assets/photos/collage/garden-05.jpg');
    await L.panes(p, { layers: true });
    await t.tap(p.locator('#xp-right .xp-lay-foot [data-act="adj"]'), 10);
    await t.pause(600);
    await p.keyboard.type('exposure', { delay: 40 });
    await t.pause(800);
    await t.shot('mask-add-adjustment', { clip: { x: 560, y: 0, width: 720, height: 900 } });
    await p.keyboard.press('Enter'); await t.pause(1500);
    await L.slide(p, L.track(p, 'exposure', 0), '30%', 10); await t.pause(1500);
    await t.shot('mask-adjustment-layer', { el: '#xp-right', pad: 0, ring: '#xp-right .xp-lay.is-adjust', ringPad: 2 });
    /* Gradient mask drawn on the canvas */
    await t.tap(p.locator('button[aria-label^="Gradient mask"]').first(), 10);
    await t.pause(500);
    const r = await p.evaluate(() => { const l = window.LEStudio.scene.layers().find((x) => x.type === 'image'); return window.LEStudio.scene.screenRect(l.id); });
    const x = r.left + r.width * 0.5;
    await p.mouse.move(x, r.top + r.height * 0.08, { steps: 12 }); await p.mouse.down();
    await p.mouse.move(x, r.top + r.height * 0.55, { steps: 20 }); await p.mouse.up();
    await t.pause(1800);
    await t.shot('mask-gradient', { ring: 'button[aria-label^="Gradient mask"]', ringPad: 3 });
    await p.keyboard.press('v');
    await t.pause(500);
    await L.panes(p, {});
    await L.rail(p, 'Mask').click(); await t.pause(1200);
    await t.shot('mask-page', { el: '#xp-right', pad: 0, ring: L.rail(p, 'Mask'), ringPad: 2 });
    await L.rail(p, 'History').click(); await t.pause(1200);
    await t.shot('mask-history', { el: '#xp-right', pad: 0 });
  }
};

/* Design Studio tour pictures: the start screen, each region of the window, the Menu, Layers and Expert mode. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    /* 1. The start screen. */
    await t.studio('/studio/');
    await t.pause(1500);
    await t.shot('tour-home', { ring: '.sx-start-inner input' });

    /* 2. The studio with a design open. */
    await L.photoDesign(p, t, {});
    await t.shot('tour-window');
    await t.shot('tour-rail', { ring: '#sx-rail', ringPad: 0 });
    await t.shot('tour-topbar', { clip: { x: 0, y: 0, width: 1280, height: 100 }, ring: '#sx-head', ringPad: -2 });

    /* The bar under the top bar changes with what is selected. */
    await p.evaluate(() => { const c = window.LEStudio; c.scene.select([c.scene.layers()[0].id]); });
    await t.pause(700);
    await p.mouse.move(700, 400);
    await t.shot('tour-toolbar', { ring: '#sx-tool', ringPad: -2 });
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await t.pause(400);
    await t.shot('tour-footer', { clip: { x: 0, y: 700, width: 1280, height: 100 }, ring: '#sx-foot', ringPad: -2 });

    /* 3. A panel opens beside the canvas. */
    await L.open(p, t, 'text', null, 900);
    await t.shot('tour-panel', { ring: '#sx-panel', ringPad: -2 });

    /* 4. Layers. */
    await L.open(p, t, 'layers', null, 700);
    await t.shot('tour-layers');
    await p.evaluate(() => window.LEStudio.closePanel());
    await t.pause(400);

    /* 5. The Menu. */
    await t.tap(p.locator('[data-cmd=fileMenu]'));
    await p.mouse.move(640, 640);
    await t.pause(900);
    await t.shot('tour-menu');
    await p.keyboard.press('Escape');
    await t.pause(400);

    /* 6. Simple and Expert. */
    await t.shot('tour-modes', { clip: { x: 640, y: 0, width: 640, height: 50 }, ring: ['[data-cmd="mode:simple"]', '[data-cmd="mode:expert"]'], ringPad: 4 });
    await t.tap(p.locator('[data-cmd="mode:expert"]'));
    await t.pause(4500);
    await p.mouse.move(430, 500);
    await t.shot('tour-expert');
  }
};

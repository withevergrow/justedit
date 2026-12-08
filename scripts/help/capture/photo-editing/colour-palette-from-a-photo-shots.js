/* Colour palette from a photo: where it lives, the six colours, the copy buttons, and the colours in use. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, t, '/assets/photos/collage/garden-05.jpg');
    await t.panel('apps');
    await t.pause(800);
    await t.shot('palette-apps', { ring: p.locator('#sx-panel-body').getByText('Palette', { exact: true }).first() });
    await t.panel('apps', { app: 'palette' });
    await p.mouse.move(1150, 740);
    await t.pause(800);
    await t.shot('palette-colours', { ring: '#sx-panel-body .sx-palette' });
    await t.shot('palette-copy', { el: '#sx-panel', pad: 6, ring: ['#sx-panel-body button:has-text("Copy CSS")', '#sx-panel-body button:has-text("Copy JSON")', '#sx-panel-body button:has-text("Swatch PNG")'] });
    await p.getByRole('button', { name: 'Add to document colors' }).click();
    await t.pause(500);
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await t.panel('background');
    await t.pause(800);
    await p.locator('#sx-panel-body').getByText('Colour', { exact: true }).first().click().catch(() => {});
    await t.pause(1200);
    await p.mouse.move(1150, 740);
    await t.shot('palette-in-use');
  }
};

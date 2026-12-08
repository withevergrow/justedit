/* Watermark in the studio: where it lives, the panel, a corner mark, a tiled mark and the logo choice. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, t, '/assets/photos/collage/garden-05.jpg');
    await t.panel('apps');
    await t.pause(800);
    await t.shot('watermark-apps', { ring: p.locator('#sx-panel-body').getByText('Watermark', { exact: true }).first() });
    await t.panel('apps', { app: 'watermark' });
    await p.mouse.move(1150, 740);
    await t.pause(600);
    await t.shot('watermark-panel', { ring: '#sx-panel-body .sx-seg-sm' });
    const input = p.locator('#sx-panel-body input.sx-input').first();
    await input.fill('Maple Street Bakery');
    await t.slide(L.slider(p, 'Size'), 48, 6);
    await t.slide(L.slider(p, 'Opacity'), 70, 6);
    await t.pause(300);
    await t.shot('watermark-options', { el: '#sx-panel', pad: 6, ring: [L.slider(p, 'Size'), L.slider(p, 'Opacity')] });
    await p.getByRole('button', { name: 'Add watermark' }).click();
    await t.pause(1500);
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await p.mouse.move(1150, 740);
    await t.pause(600);
    await t.shot('watermark-corner');
    await t.panel('apps', { app: 'watermark' });
    await p.locator('#sx-panel-body button:has-text("Tiled")').first().click();
    await p.getByRole('button', { name: 'Add watermark' }).click();
    await t.pause(1500);
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await p.mouse.move(1150, 740);
    await t.pause(600);
    await t.shot('watermark-tiled');
    await t.panel('apps', { app: 'watermark' });
    await p.evaluate(() => { const d = document.querySelector('details[data-le-fold="apps.watermark.logo"]'); if (d) d.open = true; });
    await p.locator('#sx-panel-body').evaluate((e) => { e.scrollTop = 400; });
    await t.pause(600);
    await t.shot('watermark-logo', { el: '#sx-panel', pad: 6 });
  }
};

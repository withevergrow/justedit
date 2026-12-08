/* Upscale a photo: the panel, the two methods, and a real Standard 2x run. The AI method downloads a model first; it is not run here. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, t, '/assets/photos/collage/arch-02.jpg');
    await L.selectPhoto(p);
    await t.panel('apps');
    await t.pause(800);
    await t.shot('upscale-apps', { ring: p.locator('#sx-panel-body').getByText('Upscale', { exact: true }).first() });
    await t.panel('apps', { app: 'upscale' });
    await p.mouse.move(1150, 740);
    await t.pause(900);
    await t.shot('upscale-panel', { ring: p.getByText('2× bigger').first() });
    await p.getByText('4× bigger').first().click();
    await t.pause(500);
    await t.shot('upscale-4x', { el: '#sx-panel', pad: 6, ring: p.getByText('4× bigger').first() });
    await p.getByText('2× bigger').first().click();
    await p.getByText('Smooth enlargement').first().click();
    await t.pause(500);
    await t.shot('upscale-standard', { el: '#sx-panel', pad: 6, ring: p.getByText('Smooth enlargement').first() });
    await p.getByRole('button', { name: /^Upscale 2×/ }).first().click();
    await t.pause(3500);
    await p.mouse.move(1150, 740);
    await t.shot('upscale-result');
  }
};

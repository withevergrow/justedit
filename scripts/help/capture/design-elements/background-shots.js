/* Background panel pictures. */
'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.blank(p, t);
    await L.hideToasts(p);
    await t.panel('background');
    await p.mouse.move(1100, 740);
    await t.pause(800);
    await t.shot('background-panel', { ring: '#sx-panel-body' });
    const types = ['Colour', 'Gradient', 'Photo', 'Pattern', 'Texture', 'Glass and light'];
    for (const ty of types) {
      await t.panel('background');
      await p.mouse.move(1100, 740);
      const tl = p.locator('#sx-panel-body button:visible', { hasText: new RegExp('^\s*' + ty + '\s*$') }).first();
      await tl.click();
      await t.pause(1800);
      await p.evaluate(() => window.LEStudio.cmd('fit'));
      await t.pause(500);
      await t.shot('background-' + ty.toLowerCase().replace(/ /g, '-'));
    }
    /* A gradient applied to the page */
    await t.panel('background');
    await p.locator('#sx-panel-body button:visible', { hasText: /^s*Gradients*$/ }).first().click();
    await t.pause(1500);
    await p.getByText('Iris haze', { exact: true }).first().click();
    await t.pause(2200);
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await p.mouse.move(1100, 740);
    await t.pause(700);
    await t.shot('background-applied');
  }
};

/* Turn a photo into art: the panel on a real photo, a painting style, the result on the page, and Edit again. No model, nothing to download. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, t, '/assets/photos/stock/pets/pets-003.webp');
    await L.selectPhoto(p);
    await t.panel('art');
    await p.waitForFunction(() => window.LEStudioArt && window.LEStudioArt.state.last && document.querySelectorAll('.art-pic.has-pic').length >= 7, null, { timeout: 60000 });
    await p.mouse.move(1150, 740);
    await t.pause(600);
    await t.shot('art-panel', { ring: p.locator('.art-style[data-style="pencil"]').first() });
    await p.locator('.art-tabs [data-g="painting"]').click();
    await p.locator('.art-style[data-style="watercolour"]').click();
    await p.waitForFunction(() => window.LEStudioArt.state.o.style === 'watercolour' && document.querySelectorAll('.art-pic.has-pic').length >= 6, null, { timeout: 60000 });
    await t.pause(2500);
    await t.shot('art-style', { el: '#sx-panel', pad: 6, ring: p.locator('.art-style[data-style="watercolour"]').first() });
    await p.locator('.sart-use').click();
    await p.waitForSelector('.sart-back', { timeout: 60000 });
    await p.mouse.move(1150, 740);
    await t.pause(1500);
    await t.shot('art-result');
    await t.shot('art-again', { el: '#sx-panel', pad: 6, ring: p.locator('.sart-back').first() });
  }
};

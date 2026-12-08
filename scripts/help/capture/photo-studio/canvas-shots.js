/* Zoom, rulers, guides and the grid, and Present. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.photoDesign(p, t, {});
    const foot = { clip: { x: 640, y: 700, width: 640, height: 100 } };
    await t.shot('zr-zoombar', Object.assign({ ring: ['#sx-zoom', '[data-cmd=zoomMenu]', '#sx-foot [data-cmd=fit]'], ringPad: 4 }, foot));
    await t.slide(p.locator('#sx-zoom'), 130, 6);
    await t.pause(700);
    await t.shot('zr-zoomed');
    await t.tap(p.locator('[data-cmd=zoomMenu]'), 10);
    await t.pause(600);
    await t.shot('zr-zoom-menu');
    await p.keyboard.press('Escape');
    await p.evaluate(() => { window.LEStudio.closePop && window.LEStudio.closePop(); window.LEStudio.cmd('fit'); });
    await t.pause(600);
    /* Rulers and the grid. */
    await t.tap(p.locator('[data-cmd=guidesMenu]'), 10);
    await t.pause(700);
    await t.shot('zr-guides-menu');
    const sw = p.locator('.sx-pop [role=switch], .sx-pop input[type=checkbox]');
    await sw.nth(0).click({ force: true });
    await t.pause(500);
    await sw.nth(1).click({ force: true });
    await t.pause(900);
    await p.mouse.move(700, 450);
    await t.shot('zr-rulers-grid');
    await p.evaluate(() => window.LEStudio.closePop && window.LEStudio.closePop());
    await t.pause(500);
    /* Present. */
    await p.keyboard.press('Control+Alt+p');
    await t.pause(2500);
    await p.mouse.move(640, 700);
    await t.pause(500);
    await t.shot('present-open');
    await p.keyboard.press('Escape');
  }
};

'use strict';
const L = require('./_lib.js');
const P = require('./_product.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await t.studio('/studio/');
    await L.noToasts(p);
    await P.openPhoto(p, t, false);
    await P.warm(p);
    await p.evaluate(() => { const c = window.LEStudio; c.scene.select([]); if (c.S.panel) c.closePanel(); c.cmd('fit'); });
    await p.mouse.move(640, 400); await p.mouse.click(640, 400);
    await p.mouse.move(1150, 760);
    await t.pause(900);
    await t.shot('cut-out-opened', { ring: p.locator('button:visible', { hasText: /^\s*Remove background\s*$/ }).first() });
    await p.locator('button:visible', { hasText: /^\s*Remove background\s*$/ }).first().click();
    await P.done(p);
    await p.mouse.move(1150, 760);
    await t.pause(1500);
    await t.shot('cut-out-result', { ring: p.locator('#sx-panel-body .sx-seg, #sx-panel-body button:has-text("Original")').first() });
    await p.locator('.sx-rail-btn:visible:has-text("Background")').first().click();
    await t.pause(600);
    await L.deselect(p);
    await p.locator('#sx-panel-body :is(button,[role=button],.pk-tile):visible:has-text("Colour")').last().click();
    await t.pause(600);
    await p.evaluate(() => { const i = [...document.querySelectorAll('#sx-panel-body input')].find((e) => /^#[0-9a-f]{6}$/i.test(e.value)); if (i) i.setAttribute('data-hexbox', '1'); });
    await t.shot('cut-out-background', { ring: '[data-hexbox]' });
    await p.locator('[data-hexbox]').click({ clickCount: 3 });
    await p.keyboard.type('#F1EDE4');
    await p.keyboard.press('Enter');
    await p.mouse.move(1150, 760);
    await t.pause(1000);
    await t.shot('cut-out-white');
    await p.locator('#sx-head [data-cmd=export]').click();
    await t.pause(900);
    await p.locator('#sx-panel-body .sx-seg button', { hasText: /^JPG$/ }).first().click();
    await t.pause(700);
    await t.shot('cut-out-download', { ring: ['#sx-panel-body .sx-seg button:has-text("JPG")', '#sx-panel-body .sxe-actions [data-act=download]'] });
  }
};

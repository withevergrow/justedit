/* Cut out a product photo: open it, Remove background, a white background, download as JPG. */
'use strict';
const L = require('./_lib.js');
const P = require('./_product.js');
module.exports = {
  kind: 'clip',
  posterAt: 0.9,
  async run(p, base, t) {
    await t.studio('/studio/');
    await L.noToasts(p);
    await P.openPhoto(p, t, false);
    await P.warm(p);
    await p.evaluate(() => { const c = window.LEStudio; c.scene.select([]); if (c.S.panel) c.closePanel(); c.cmd('fit'); });
    await p.mouse.move(1150, 720);
    await t.pause(1500);
    t.mark('start');
    await t.pause(500);
    await p.mouse.move(640, 400, { steps: 8 });
    await p.mouse.click(640, 400);
    await t.pause(700);
    await t.tap(p.locator('button:visible', { hasText: /^\s*Remove background\s*$/ }).first(), 18);
    await P.done(p);
    await t.pause(1500);
    await t.tap(p.locator('.sx-rail-btn:visible:has-text("Background")').first(), 14);
    await t.pause(600);
    await L.deselect(p);
    await t.tap(p.locator('#sx-panel-body :is(button,[role=button],.pk-tile):visible:has-text("Colour")').last(), 12);
    await t.pause(600);
    await p.evaluate(() => { const i = [...document.querySelectorAll('#sx-panel-body input')].find((e) => /^#[0-9a-f]{6}$/i.test(e.value)); if (i) i.setAttribute('data-hexbox', '1'); });
    const hex = p.locator('[data-hexbox]');
    await t.to(hex, 14); await t.pause(200);
    await p.mouse.click(...(await (async () => { const b = await hex.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2, { clickCount: 3 }]; })()));
    await p.keyboard.type('#F1EDE4', { delay: 90 });
    await p.keyboard.press('Enter');
    await t.pause(1200);
    await t.tap(p.locator('#sx-head [data-cmd=export]'), 18);
    await p.mouse.move(700, 300, { steps: 8 });
    await t.pause(900);
    await t.tap(p.locator('#sx-panel-body .sx-seg button', { hasText: /^JPG$/ }).first(), 14);
    await t.pause(700);
    p.on('download', () => {});
    await t.tap(p.locator('#sx-panel-body .sxe-actions [data-act=download]'), 16);
    await t.pause(1600);
    t.mark('end');
  }
};

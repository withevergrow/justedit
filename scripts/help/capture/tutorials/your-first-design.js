/* Your first design: pick a template, retype the heading, replace the photo, download. */
'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'clip',
  posterAt: 0.9,
  async run(p, base, t) {
    await t.studio('/studio/?tool=templates&q=bakery');
    const card = p.locator('#sx-panel-body .tpg-card[data-tpl="cp-baked-this-morning"]');
    await card.waitFor({ timeout: 30000 });
    await L.noToasts(p);
    await p.mouse.move(700, 600);
    await t.pause(1500);
    t.mark('start');
    await t.pause(500);
    await t.tap(card, 18);
    await p.waitForFunction(() => window.LEStudio.scene.layers().length > 2, null, { timeout: 20000 });
    await t.pause(1400);
    /* The heading */
    await t.to({ x: 720, y: 230 }, 18); await t.pause(250);
    await p.mouse.dblclick(720, 230);
    await t.pause(700);
    await p.keyboard.press('Control+A');
    await p.keyboard.type('Fresh from the oven.', { delay: 70 });
    await t.pause(600);
    await p.keyboard.press('Escape');
    await t.pause(500);
    /* The photo */
    await t.to({ x: 700, y: 520 }, 18); await t.pause(200);
    await p.mouse.click(700, 520);
    await t.pause(800);
    await t.tap(L.btn(p, 'Replace photo'), 14);
    await t.pause(800);
    await t.tap(p.locator('.sx-rep-tabs button', { hasText: 'This device' }), 12);
    await t.pause(600);
    const choose = p.locator('.sx-rep-device button', { hasText: 'Choose a photo' });
    await t.to(choose, 14); await t.pause(200);
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), choose.click()]);
    await fc.setFiles(t.sample.file('assets/photos/stock/food/food-037-full.jpg'));
    await p.waitForSelector('.sx-rep-card', { state: 'detached', timeout: 15000 }).catch(() => {});
    await t.pause(1500);
    await L.deselect(p);
    await t.pause(500);
    /* Download */
    await t.tap(p.locator('#sx-head [data-cmd=export]'), 18);
    await p.mouse.move(700, 300, { steps: 8 });
    await t.pause(1000);
    p.on('download', () => {});
    await t.tap(p.locator('#sx-panel-body .sxe-actions [data-act=download]'), 16);
    await t.pause(1600);
    t.mark('end');
  }
};

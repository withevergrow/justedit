'use strict';
const path = require('path');
const { to, tap, caption, layerPoint } = require('../lib');
const PHOTO = path.resolve(__dirname, '..', '..', '..', '..', 'assets', 'photos', 'collage', 'people-08.jpg');
module.exports = {
  vw: 1920, vh: 1080, w: 1920, h: 1080, fmt: 'jpeg', speed: 1.4,
  async run(p, base, mark) {
    await p.goto(base + '/studio/?tool=templates&q=aurelia', { waitUntil: 'networkidle' });
    const card = p.locator('#sx-panel-body .tpg-card[data-tpl="sig-aurelia-or"]').first();
    await card.waitFor({ timeout: 30000 });
    await p.mouse.move(900, 700); await p.waitForTimeout(500);
    mark('start'); await caption(p, 'Pick a template');
    await p.waitForTimeout(500);
    await tap(p, card, 16);
    await p.waitForFunction(() => window.LEStudio.scene.layers().length > 4, null, { timeout: 20000 });
    await p.waitForTimeout(900);
    await p.evaluate(() => window.LEStudio.cmd('fit')); await p.waitForTimeout(500);
    await caption(p, 'Change the words');
    const title = await layerPoint(p, 'house');
    await to(p, title, 14); await p.waitForTimeout(150); await p.mouse.dblclick(title.x, title.y);
    await p.waitForTimeout(600); await p.keyboard.type('SOLENE', { delay: 100 }); await p.waitForTimeout(350);
    await p.keyboard.press('Escape'); await p.waitForTimeout(250);
    await caption(p, 'Swap in your photo');
    const arch = await layerPoint(p, 'photo');
    await to(p, arch, 14); await p.waitForTimeout(150); await p.mouse.click(arch.x, arch.y - 200);
    await p.waitForTimeout(600);
    const choose = p.locator('button:visible:has-text("Choose a photo")').first();
    await choose.waitFor({ timeout: 8000 });
    await to(p, choose, 10); await p.waitForTimeout(150);
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), choose.click()]);
    await fc.setFiles(PHOTO);
    await p.waitForFunction(() => { const l = window.LEStudio.scene.layers().find((x) => x.id === 'photo'); return l && l.src; }, null, { timeout: 20000 });
    await p.waitForTimeout(900);
    await caption(p, 'Download. Nothing is uploaded.');
    await tap(p, p.locator('button:visible:has-text("Download")').first(), 14);
    await p.waitForTimeout(700);
    await tap(p, p.locator('#sx-panel-body button:visible:has-text("Download")').last(), 12);
    await p.waitForTimeout(1200);
    mark('end');
  }
};

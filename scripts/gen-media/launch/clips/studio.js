/* Studio: pick a template, change its words and its photo, download. */
'use strict';
const path = require('path');
const { to, tap } = require('../lib');
const PHOTO = path.resolve(__dirname, '..', '..', '..', '..', 'assets', 'photos', 'collage', 'people-08.jpg');
module.exports = {
  vw: 1280, vh: 800, w: 960, h: 600, fade: 0.25, ladder: [[20, 256], [15, 256], [12, 192], [10, 160]],
  async run(p, base, mark) {
    await p.goto(base + '/studio/?tool=templates&q=aurelia', { waitUntil: 'networkidle' });
    const card = p.locator('#sx-panel-body .tpg-card[data-tpl="sig-aurelia-or"]').first();
    await card.waitFor({ timeout: 30000 });
    await p.mouse.move(640, 500);
    await p.waitForTimeout(900);
    mark('start');
    await p.waitForTimeout(250);
    await tap(p, card, 14);
    await p.waitForFunction(() => window.LEStudio.scene.layers().length > 4, null, { timeout: 20000 });
    await p.waitForTimeout(900);
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await p.waitForTimeout(300);
    /* The title: double-click selects its words, typing replaces them. */
    const title = { x: 850, y: 185 };
    await to(p, title, 12); await p.waitForTimeout(120); await p.mouse.dblclick(title.x, title.y);
    await p.waitForTimeout(700);
    await p.keyboard.type('SOLENE', { delay: 95 });
    await p.waitForTimeout(350);
    await p.keyboard.press('Escape');
    await p.waitForTimeout(200);
    /* The photo: tap the arch, choose a picture. */
    const arch = { x: 850, y: 430 };
    await to(p, arch, 12); await p.waitForTimeout(150); await p.mouse.click(arch.x, arch.y);
    await p.waitForTimeout(600);
    const choose = p.locator('button:visible:has-text("Choose a photo")').first();
    await choose.waitFor({ timeout: 8000 });
    await to(p, choose, 10); await p.waitForTimeout(150);
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), choose.click()]);
    await fc.setFiles(PHOTO);
    await p.waitForFunction(() => { const l = window.LEStudio.scene.layers().find((x) => x.id === 'photo'); return l && l.src; }, null, { timeout: 20000 });
    await p.waitForTimeout(1000);
    await p.mouse.move(900, 300, { steps: 8 });
    await p.waitForTimeout(250);
    /* Download. */
    const dl = p.locator('button:visible:has-text("Download")').first();
    await tap(p, dl, 14);
    await p.waitForTimeout(700);
    const go = p.locator('#sx-panel-body button:visible:has-text("Download")').last();
    await tap(p, go, 12);
    await p.waitForTimeout(900);
    mark('end');
  }
};

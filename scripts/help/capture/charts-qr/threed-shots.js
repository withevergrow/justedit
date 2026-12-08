/* 3D objects pictures: Elements, 3D, adding an object, turning it, light, finish and colour. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.blank(p, t, '1080x1080');
    await p.evaluate(() => window.LEStudio.openPanel('elements'));
    await p.waitForSelector('.sx-el-3d');
    await t.pause(1200);
    await L.reveal(p, '.sx-el-3d', 200);
    await t.shot('threed-open', { ring: ['.sx-rail-btn:has-text("Elements")', '.sx-el-3d'], ringPad: 4 });
    await p.locator('.sx-el-3d').first().click();
    await p.waitForSelector('#sx-panel-body img[src*="sphere.webp"]', { state: 'visible' });
    await t.pause(2500);
    await t.shot('threed-catalogue', { ring: ['#sx-panel-body input[placeholder^="Search"]'], ringPad: 4 });
    const heart = p.locator('#sx-panel-body img[src*="/heart.webp"]:visible').first();
    await p.locator("#sx-panel-body").evaluate((b) => { b.scrollTop = 600; });
    await t.pause(1200);
    await heart.click();
    await p.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.model3d), null, { timeout: 30000 });
    await t.pause(3500);
    await p.evaluate(() => { window.LEStudio.cmd('fit'); document.querySelectorAll('.sx-toast').forEach((e) => e.remove()); });
    await t.pause(1500);
    console.log(await p.evaluate(() => window.LEStudio.S.panel + ' | ' + [...document.querySelectorAll('#sx-toolbar button, [data-cmd]')].map((b) => b.getAttribute('data-cmd') || b.textContent.trim()).filter(Boolean).join(' | ').slice(0, 600)));
    await t.shot('threed-added');
  }
};

/* 3D objects pictures: views, angle, light, finish, colours, shadow and turning on the canvas. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.blank(p, t, '1080x1080');
    await p.evaluate(() => window.LEStudio.openPanel('elements'));
    await p.waitForSelector('.sx-el-3d');
    await t.pause(1000);
    await p.locator('.sx-el-3d').first().click();
    await p.waitForSelector('#sx-panel-body img[src*="sphere.webp"]', { state: 'visible' });
    await t.pause(2000);
    await p.locator('#sx-panel-body').evaluate((b) => { b.scrollTop = 600; });
    await t.pause(800);
    await p.locator('#sx-panel-body img[src*="/heart.webp"]:visible').first().click();
    await p.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.model3d), null, { timeout: 30000 });
    await t.pause(3000);
    await p.evaluate(() => { window.LEStudio.cmd('fit'); document.querySelectorAll('.sx-toast').forEach((e) => e.remove()); });
    await p.mouse.move(1000, 700);
    await t.pause(1200);
    console.log(await p.evaluate(() => document.getElementById('sx-panel-body').innerText.replace(/\n+/g, ' | ').slice(0, 900)));
    await p.locator('#sx-panel-body button', { hasText: 'Isometric' }).first().click();
    await t.pause(2500);
    await t.shot('threed-views', { ring: ['#sx-panel-body button:has-text("Isometric")'], ringPad: 4 });
    await L.reveal(p, '#sx-panel-body :text-is("Angle")', 30);
    const turn = p.locator('#sx-panel-body input[type=range]').nth(1);
    await t.slide(turn, 60, 20);
    await t.pause(2500);
    await t.shot('threed-angle', { ring: ['#sx-panel-body :text-is("Angle")'], ringPad: 6 });
    await L.reveal(p, '#sx-panel-body :text-is("Light")', 40);
    await t.shot('threed-light', { ring: ['#sx-panel-body :text-is("Light")'], ringPad: 6 });
    await L.reveal(p, '#sx-panel-body :text-is("Finish")', 40);
    await p.locator('#sx-panel-body button', { hasText: 'Glass' }).first().click().catch(() => {});
    await t.pause(2500);
    await t.shot('threed-finish', { ring: ['#sx-panel-body :text-is("Finish")'], ringPad: 6 });
    await L.reveal(p, '#sx-panel-body :text-is("Main colour")', 40);
    await t.shot('threed-colour', { ring: ['#sx-panel-body :text-is("Main colour")'], ringPad: 6 });
    await L.scrollPanel(p, 0);
    await p.locator('#sx-panel-body button', { hasText: 'Rotate in 3D' }).first().click();
    await t.pause(1500);
    await p.mouse.move(850, 420);
    await p.mouse.down();
    await p.mouse.move(930, 400, { steps: 12 });
    await t.pause(1500);
    await t.shot('threed-rotate');
    await p.mouse.up();
  }
};

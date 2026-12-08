/* Quick makers: Apps, Quick makers, search for a maker, answer the guided questions, pick a look, Make it. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'clip',
  posterAt: 0.93,
  init: L.guided,
  async run(p, base, t) {
    await t.studio('/studio/?new=1080x1080');
    await p.waitForTimeout(1200);
    await p.evaluate(() => { window.LEStudio.cmd('fit'); return LE.makers.ready(); });
    await p.mouse.move(640, 700);
    await t.pause(900);
    t.mark('start');
    await t.pause(400);
    await t.tap(p.locator('.sx-rail-btn', { hasText: 'Apps' }), 16);
    await t.pause(700);
    await t.tap(p.locator('.sxm-app').filter({ hasText: 'Quick makers' }).first(), 14);
    await p.waitForSelector('input[placeholder="Search makers"]');
    await t.pause(900);
    await t.tap(p.locator('input[placeholder="Search makers"]'), 12);
    await p.locator('input[placeholder="Search makers"]').fill('business card');
    await t.pause(1000);
    await t.tap(p.locator('.mk-card', { hasText: 'Business card' }).first(), 14);
    await p.waitForSelector('.mk-wiz-choice.is-main', { timeout: 30000 });
    await t.pause(1600);
    await t.tap(p.locator('.mk-wiz-choice.is-main'), 14);
    await t.pause(800);
    await p.locator('#mk-name').fill('');
    await t.type('#mk-name', 'Asha Rao', 80);
    await t.pause(500);
    await t.tap(p.locator('.mk-wnext'), 12);
    await t.pause(800);
    await t.tap(p.locator('.mk-wiz-skipall'), 12);
    await L.settle(p, 6);
    await t.pause(700);
    await t.tap(p.locator('.mk-make'), 14);
    await p.waitForFunction(() => !window.LEStudioMakers.form() && window.LEStudio.scene.toJSON().maker, null, { timeout: 40000 });
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await p.mouse.move(1000, 600, { steps: 10 });
    await t.pause(1600);
    t.mark('end');
  }
};

/* Flyer maker clip: Apps, Quick makers, Flyer, type the words, pick a look, Make it. */
'use strict';
const M = require('./_maker.js');

module.exports = {
  kind: 'clip',
  posterAt: 0.97,
  timeout: 180000,
  async run(p, base, t) {
    await t.studio('/studio/?new=1080x1350');
    await p.waitForTimeout(1200);
    await p.evaluate(() => { window.LEStudio.cmd('fit'); return LE.makers.ready(); });
    await p.mouse.move(640, 700);
    await t.pause(900);
    t.mark('start');
    await t.pause(400);
    await t.tap(p.locator('.sx-rail-btn', { hasText: 'Apps' }), 16);
    await t.pause(700);
    await t.tap(p.locator('.sxm-app').filter({ hasText: 'Quick makers' }).first(), 14);
    await p.waitForSelector('.mk-search input', { timeout: 30000 });
    await t.pause(700);
    await t.type(p.locator('.mk-search input'), 'flyer', 60);
    await p.waitForSelector('.mk-card[data-maker="flyer"]', { timeout: 30000 });
    await t.pause(600);
    await t.tap(p.locator('.mk-card[data-maker="flyer"]').first(), 14);
    await p.waitForSelector('.mk-sheet .mk-render', { timeout: 40000 });
    await t.pause(1500);
    p.setDefaultTimeout(20000);
    const say = async (id, text) => {
      await t.tap(p.locator('#' + id), 10);
      await t.pause(350);
      await p.keyboard.press('Control+A');
      await p.keyboard.type(text, { delay: 26 });
      await p.waitForFunction(() => { const b = document.querySelector('.mk-busy'); return !b || b.hidden; }, null, { timeout: 15000 }).catch(() => {});
      await t.pause(900);
    };
    await say('mk-headline', 'Fresh bread every morning');
    await say('mk-where', 'Maple Street Bakery, 14 Maple Street');
    await M.reveal(p, '.mk-stylebox', 4);
    await M.wait(p, t);
    await t.tap(p.locator('.mk-style', { hasText: 'Grand hotel' }).first(), 14);
    await t.pause(1300);
    await t.tap(p.locator('.mk-make'), 18);
    await p.waitForSelector('.mk-sheet', { state: 'detached', timeout: 90000 });
    await t.pause(1800);
    await p.evaluate(() => { window.LEStudio.scene.select([]); window.LEStudio.cmd('fit'); });
    await p.mouse.move(900, 600);
    await t.pause(1800);
    t.mark('end');
  }
};

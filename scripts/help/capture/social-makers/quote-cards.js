/* Quote cards: Apps, Quick makers, search, type a quote, pick a look, Make it. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'clip',
  posterAt: 0.93,
  async run(p, base, t) {
    await t.studio('/studio/?new=1080x1080');
    await p.waitForTimeout(1200);
    await p.evaluate(() => { window.LEStudio.cmd('fit'); return LE.makers.ready(['quote']); });
    await p.mouse.move(640, 700);
    await t.pause(800);
    t.mark('start');
    await t.pause(300);
    await t.tap(p.locator('.sx-rail-btn', { hasText: 'Apps' }), 16);
    await t.pause(700);
    await t.tap(p.locator('.sxm-app').filter({ hasText: 'Quick makers' }).first(), 14);
    await p.waitForSelector('input[placeholder="Search makers"]');
    await t.pause(600);
    await t.type('input[placeholder="Search makers"]', 'quote', 60);
    await t.pause(900);
    await t.tap(p.locator('.mk-card', { hasText: 'Quote card' }).first(), 14);
    await p.waitForSelector('.mk-sheet .mk-render', { timeout: 60000 });
    await t.pause(1800);
    await t.tap(L.field(p, 'quote').locator('textarea'), 12);
    await L.field(p, 'quote').locator('textarea').fill('');
    await t.type(L.field(p, 'quote').locator('textarea'), 'Good bread takes time, and so does everything worth having.', 35);
    await t.pause(500);
    await t.tap(L.field(p, 'author').locator('input'), 12);
    await L.field(p, 'author').locator('input').fill('');
    await t.type(L.field(p, 'author').locator('input'), 'Asha Rao', 50);
    await t.pause(700);
    await L.reveal(p, '.mk-stylebox', 4);
    await L.settle(p, t, 6);
    await t.pause(500);
    await t.tap(p.locator('.mk-style', { hasText: 'Emerald salon' }).first(), 12);
    await t.pause(1400);
    await t.tap(p.locator('.mk-make'), 14);
    await p.waitForSelector('.mk-sheet', { state: 'detached', timeout: 90000 });
    await t.pause(1200);
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await p.mouse.move(1000, 620, { steps: 8 });
    await t.pause(1800);
    t.mark('end');
  }
};

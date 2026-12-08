/* Screenshot beautifier: Apps, Quick makers, search, add a screenshot, headline, backdrop, Make it. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'clip',
  posterAt: 0.93,
  async run(p, base, t) {
    await t.studio('/studio/?new=1080x1080');
    await p.waitForTimeout(1200);
    await p.evaluate(() => { window.LEStudio.cmd('fit'); return LE.makers.ready(['beautify']); });
    await p.mouse.move(640, 600);
    await t.pause(800);
    t.mark('start');
    await t.pause(300);
    await t.tap(p.locator('.sx-rail-btn', { hasText: 'Apps' }), 16);
    await t.pause(700);
    await t.tap(p.locator('.sxm-app').filter({ hasText: 'Quick makers' }).first(), 14);
    await p.waitForSelector('input[placeholder="Search makers"]');
    await t.pause(700);
    await t.type('input[placeholder="Search makers"]', 'screenshot', 60);
    await t.pause(900);
    await t.tap(p.locator('.mk-card', { hasText: 'Screenshot beautifier' }).first(), 14);
    await p.waitForSelector('.mk-sheet .mk-render', { timeout: 60000 });
    await t.pause(2200);
    await L.openFolds(p);
    await L.reveal(p, L.field(p, 'shot'), 4);
    await t.pause(500);
    await t.tap(L.field(p, 'shot').locator('.mk-use'), 12);
    await p.waitForSelector('.mk-picker input[type=file]', { state: 'attached' });
    await t.pause(600);
    await p.locator('.mk-picker input[type=file]').setInputFiles([t.sample.file('assets/photos/collage/screen-01.jpg')]);
    await p.waitForSelector('.mk-picker', { state: 'detached', timeout: 30000 });
    await t.pause(1400);
    await L.reveal(p, L.field(p, 'caption'), 4);
    await t.pause(300);
    await t.tap(L.field(p, 'caption').locator('input'), 12);
    await t.type(L.field(p, 'caption').locator('input'), 'Our new online menu is live', 45);
    await t.pause(900);
    await L.reveal(p, L.field(p, 'palette'), 4);
    await p.locator('.mk-field[data-key="palette"] select').selectOption({ label: 'Peach' });
    await t.pause(1400);
    await t.tap(p.locator('.mk-make'), 14);
    await p.waitForSelector('.mk-sheet', { state: 'detached', timeout: 90000 });
    await t.pause(1200);
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await p.mouse.move(640, 620, { steps: 8 });
    await t.pause(1800);
    t.mark('end');
  }
};

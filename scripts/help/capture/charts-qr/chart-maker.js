/* Chart maker: Apps, Charts, choose the sales file, fix the one bad cell, pick the line chart, then change the type, the
   theme and the highlighted series. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'clip',
  posterAt: 0.93,
  async run(p, base, t) {
    await L.blank(p, t, '1600x1000');
    await p.evaluate(() => LE.modules && LE.modules.needAll && LE.modules.needAll(['chart']).catch(() => {}));
    await p.mouse.move(700, 640);
    await t.pause(800);
    t.mark('start');
    await t.pause(400);
    await L.app(p, t, 'Charts');
    await L.ready(p, t);
    await L.chooseFile(p, t, t.sample.file('tests/fixtures/chart-sales.csv'));
    await p.waitForSelector('.cx-list .cx-card');
    await p.waitForFunction(() => document.querySelectorAll('.cx-list .cx-thumb canvas').length >= 3);
    await t.pause(1300);
    await t.tap(p.locator('.cx-bad .cx-fix'), 14);
    await p.waitForSelector('.cx-table .cx-cell.is-bad');
    await t.pause(500);
    const cell = p.locator('.cx-cell.is-bad');
    await t.to(cell, 14); await t.pause(150); await cell.click();
    await p.keyboard.press('Control+A');
    await p.keyboard.type('1,500', { delay: 90 });
    await t.pause(500);
    await t.tap(p.locator('.cx-actions [data-a="done"]'), 14);
    await p.waitForSelector('.cx-list .cx-card');
    await t.pause(700);
    await t.tap(p.locator('.cx-list .cx-card').first(), 14);
    await p.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.chart));
    await t.pause(900);
    await p.evaluate(() => { window.LEStudio.cmd('fit'); });
    await t.pause(1100);
    await t.tap(p.locator('.cx-theme[data-theme="dark"]'), 14);
    await t.pause(1100);
    await t.tap(p.locator('.cx-chips .cx-chip', { hasText: 'Returns' }), 14);
    await t.pause(1100);
    await L.reveal(p, '.cx-grid .cx-card[data-type="column"]', 120);
    await t.tap(p.locator('.cx-grid .cx-card[data-type="column"]'), 14);
    await t.pause(1500);
    await p.mouse.move(1180, 740, { steps: 10 });
    await t.pause(700);
    t.mark('end');
  }
};

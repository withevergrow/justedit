/* Chart maker pictures: Excel, pasting, typing, an example chart, and the Edit chart chip. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.blank(p, t, '1600x1000');
    await p.evaluate(() => window.LEStudio.openPanel('chart'));
    await p.waitForSelector('.cx-drop');
    await L.ready(p, t);
    await p.setInputFiles('.cx-drop input[type=file]', t.sample.file('tests/fixtures/chart-rooms.xlsx'));
    await p.waitForSelector('.cx-list .cx-card');
    await p.waitForFunction(() => document.querySelectorAll('.cx-list .cx-thumb canvas').length >= 2);
    await p.selectOption('.cx-field select', 'Growth');
    await p.waitForFunction(() => /4 rows/.test(document.querySelector('.cx-sum').textContent));
    await p.waitForFunction(() => document.querySelectorAll('.cx-list .cx-thumb canvas').length >= 2);
    await t.pause(1000);
    await t.shot('chart-excel', { ring: ['.cx-field select', '.cx-sum'], ringPad: 4 });
    await p.click('.cx-list .cx-card >> nth=0');
    await p.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.chart));
    await t.pause(1200);
    await p.evaluate(() => { window.LEStudio.cmd('fit'); document.querySelectorAll('.sx-toast').forEach((e) => e.remove()); });
    await t.pause(700);
    await t.shot('chart-excel-result');

    /* paste and type, on a fresh design */
    await L.blank(p, t, '1600x1000');
    await p.evaluate(() => window.LEStudio.openPanel('chart'));
    await p.waitForSelector('#cx-paste');
    await L.ready(p, t);
    await p.fill('#cx-paste', 'Fruit\tKilos\nApples\t12\nPears\t7\nPlums\t3\nCherries\t9');
    await p.waitForSelector('.cx-list .cx-card');
    await p.waitForFunction(() => document.querySelectorAll('.cx-list .cx-thumb canvas').length >= 2);
    await t.pause(900);
    await t.shot('chart-paste', { ring: ['.cx-sum', '.cx-list .cx-card >> nth=0'], ringPad: 4 });
    await p.click('[data-a="over"]').catch(() => {});
    await t.pause(500);
    await p.getByRole('button', { name: 'Type it here' }).click().catch(() => {});
    await p.waitForSelector('.cx-table');
    await t.pause(600);
    await t.shot('chart-typeit', { ring: ['.cx-table', '.cx-actions [data-a="done"]'], ringPad: 4 });
  }
};

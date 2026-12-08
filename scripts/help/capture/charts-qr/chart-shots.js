/* Chart maker pictures: the way in, the data, the suggestions and the chart on the page. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.blank(p, t, '1600x1000');
    await p.evaluate(() => window.LEStudio.openPanel('apps'));
    await p.waitForSelector('.sxm-app');
    await t.pause(1000);
    await L.reveal(p, '.sxm-app[data-app="chart"]', 200);
    await t.shot('chart-open', { ring: ['.sx-rail-btn:has-text("Apps")', '.sxm-app[data-app="chart"]'] });

    await p.evaluate(() => window.LEStudio.openPanel('chart'));
    await p.waitForSelector('.cx-drop');
    await L.ready(p, t);
    await p.waitForFunction(() => document.querySelectorAll('.cx-grid .cx-thumb canvas').length >= 8, null, { timeout: 30000 }).catch(() => {});
    await t.shot('chart-ways', { ring: ['.cx-drop textarea', '.cx-drop label:has-text("Choose a file")', '.cx-drop button:has-text("Type it here")'], ringPad: 4 });
    await L.reveal(p, '.cx-grid', 120);
    await t.shot('chart-examples', { el: '#sx-panel', pad: 0, ring: '.cx-grid', ringPad: 4 });

    await L.reveal(p, '.cx-drop', 0);
    await p.setInputFiles('.cx-drop input[type=file]', t.sample.file('tests/fixtures/chart-sales.csv'));
    await p.waitForSelector('.cx-list .cx-card');
    await p.waitForFunction(() => document.querySelectorAll('.cx-list .cx-thumb canvas').length >= 3);
    await t.pause(900);
    await t.shot('chart-suggest', { ring: ['.cx-sum', '.cx-list'], ringPad: 4 });
    await p.click('.cx-bad .cx-fix');
    await p.waitForSelector('.cx-table .cx-cell.is-bad');
    await t.pause(500);
    await t.shot('chart-fix', { ring: ['.cx-cell.is-bad', '.cx-actions [data-a="done"]'] });
    await p.fill('.cx-cell.is-bad', '1,500');
    await p.click('.cx-actions [data-a="done"]');
    await p.waitForSelector('.cx-list .cx-card');
    await t.pause(900);
    await p.click('.cx-list .cx-card >> nth=0');
    await p.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.chart));
    await t.pause(1000);
    await p.evaluate(() => { window.LEStudio.cmd('fit'); document.querySelectorAll('.sx-toast').forEach((e) => e.remove()); });
    await t.pause(900);
    await p.mouse.move(1000, 760);
    await t.shot('chart-onpage', { ring: ['[data-cmd="chart:edit"]', '.cx-tabs'], ringPad: 4 });
  }
};

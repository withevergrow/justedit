/* Chart maker pictures: highlight and theme, type, options, data, words, Excel, typing and pasting, the Edit chart chip. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.blank(p, t, '1600x1000');
    await L.salesChart(p, t);
    await p.click('.cx-theme[data-theme="paper"]');
    await t.pause(900);
    await p.locator('.cx-chips .cx-chip', { hasText: 'Sales' }).first().click();
    await t.pause(1200);
    await p.evaluate(() => document.querySelectorAll('.sx-toast').forEach((e) => e.remove()));
    await t.shot('chart-highlight', { ring: ['.cx-chips', '.cx-themes'], ringPad: 4 });

    await L.reveal(p, '.cx-grid', 120);
    await t.pause(500);
    await p.waitForFunction(() => document.querySelectorAll('.cx-grid .cx-thumb canvas').length >= 8, null, { timeout: 30000 }).catch(() => {});
    await p.click('.cx-grid .cx-card[data-type="column"]');
    await t.pause(1300);
    await L.reveal(p, '.cx-grid', 120);
    await t.shot('chart-types', { ring: '.cx-grid', ringPad: 4 });

    await L.scrollPanel(p, 0);
    await p.evaluate(() => { const d = [...document.querySelectorAll('#sx-panel-body details')].find((x) => /Options/.test(x.textContent.slice(0, 40))); if (d) d.open = true; });
    await t.pause(700);
    await L.reveal(p, '#sx-panel-body details.le-fold', 0);
    await t.shot('chart-options', { ring: '#sx-panel-body details.le-fold', ringPad: 2 });

    await L.scrollPanel(p, 0);
    await p.evaluate(() => { window.LEStudioCharts.state().tab = 'data'; window.LEStudio.renderPanel(true); });
    await t.pause(900);
    await t.shot('chart-data', { ring: [p.getByRole('button', { name: 'Edit the numbers' }), p.getByRole('button', { name: 'Use other data' })], ringPad: 4 });
    await L.reveal(p, '#sx-panel-body :text("What goes where")', 60);
    await t.shot('chart-mapping', { ring: '#sx-panel-body :text("What goes where")', ringPad: 4 });

    await L.scrollPanel(p, 0);
    await p.evaluate(() => { window.LEStudioCharts.state().tab = 'text'; window.LEStudio.renderPanel(true); });
    await t.pause(700);
    const inputs = p.locator('#sx-panel-body .cx-field input');
    await inputs.nth(0).fill('Sales and returns, first half');
    await inputs.nth(1).fill('Maple Street Bakery, 2026');
    await t.pause(500);
    console.log('fields', await inputs.count(), await p.evaluate(() => [...document.querySelectorAll('#sx-panel-body .cx-field')].map((f) => f.textContent.trim().slice(0, 30)).join(' | ')));
    await t.pause(900);
    await t.shot('chart-words', { ring: '#sx-panel-body .cx-field >> nth=0', ringPad: 3 });
  }
};

/* Waves and shapes pictures. */
'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'shots',
  timeout: 150000,
  async run(p, base, t) {
    await L.blank(p, t);
    await t.panel('apps');
    await t.pause(500);
    const row = L.appRow(p, 'Waves and shapes');
    await row.scrollIntoViewIfNeeded();
    await t.pause(400);
    await t.shot('waves-apps', { ring: row });
    await row.click();
    await p.waitForSelector('#sx-panel-body img', { timeout: 20000 });
    await t.pause(3000);
    await p.mouse.move(1200, 120);
    await t.pause(500);
    await t.shot('waves-list', { ring: p.locator('#sx-panel-body').getByText('As the background', { exact: true }).first() });
    await p.locator('#sx-panel-body').getByText('Layered peaks', { exact: true }).first().click();
    await t.pause(2200);
    await p.mouse.move(1200, 120);
    await t.pause(500);
    await t.shot('waves-controls', { ring: p.locator('#sx-panel-body').getByText('Adjust', { exact: true }).first() });
    await L.scrollTo(p, p.locator('#sx-panel-body').getByText('See-through backdrop').first(), 40);
    await p.mouse.move(1200, 120);
    await t.pause(500);
    await t.shot('waves-use', { ring: [p.locator('#sx-panel-body').getByText('See-through backdrop').first(), p.getByRole('button', { name: 'Add as element' })] });
    await p.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); c.cmd('fit'); });
    await t.pause(1200);
    await t.shot('waves-result');
  }
};

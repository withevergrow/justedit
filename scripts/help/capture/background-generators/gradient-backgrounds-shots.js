/* Gradient backgrounds pictures. */
'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'shots',
  timeout: 150000,
  async run(p, base, t) {
    await L.blank(p, t);
    await t.panel('apps');
    await t.pause(500);
    const row = L.appRow(p, 'Gradient backgrounds');
    await row.scrollIntoViewIfNeeded();
    await t.pause(400);
    await t.shot('gradients-apps', { ring: row });
    await row.click();
    await p.waitForSelector('#sx-panel-body img', { timeout: 20000 });
    await t.pause(3500);
    await p.mouse.move(1200, 120);
    await t.pause(700);
    await t.shot('gradients-list', { ring: p.locator('#sx-panel-body').getByText('Mesh', { exact: true }).first() });
    const tile = p.locator('#sx-panel-body').getByText('Midnight swirl', { exact: true }).first();
    await tile.click();
    await t.pause(1800);
    await tile.click();
    await t.pause(2000);
    await p.mouse.move(1200, 120);
    await t.pause(500);
    await t.shot('gradients-controls', { ring: [p.locator('#sx-panel-body').getByText('Shape', { exact: true }).first()] });
    await L.scrollTo(p, p.locator('#sx-panel-body').getByText('Adjust', { exact: true }).first(), 10);
    await t.shot('gradients-adjust');
    await L.scrollTo(p, p.locator('#sx-panel-body').getByText('Use it', { exact: true }).first(), 10);
    await t.shot('gradients-use', { ring: [p.getByRole('button', { name: 'Add as a layer' }), p.getByRole('button', { name: 'PNG' })] });
    await p.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); c.cmd('fit'); });
    await t.pause(1200);
    await t.shot('gradients-result');
  }
};

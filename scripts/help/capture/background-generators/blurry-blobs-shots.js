/* Blurry blobs pictures. */
'use strict';
const L = require('./_lib.js');
const P = '#sx-panel-body';
module.exports = {
  kind: 'shots',
  timeout: 150000,
  async run(p, base, t) {
    await L.blank(p, t);
    await t.panel('apps');
    await t.pause(500);
    const row = L.appRow(p, 'Blurry blobs');
    await row.scrollIntoViewIfNeeded();
    await t.pause(400);
    await t.shot('blobs-apps', { ring: row });
    await row.click();
    await p.waitForSelector(P + ' .sxb-tile, ' + P + ' img', { timeout: 30000 });
    await t.pause(3500);
    await p.mouse.move(1200, 120);
    await t.pause(400);
    await t.shot('blobs-list', { ring: [p.locator(P).getByRole('button', { name: 'Randomise a blob' })] });
    await p.locator(P).getByText('Sunset cloud', { exact: true }).first().click();
    await t.pause(2500);
    await p.mouse.move(1200, 120);
    await t.pause(400);
    await t.shot('blobs-controls');
    await L.scrollTo(p, p.locator(P).getByText('Complexity', { exact: true }).first(), 10);
    await t.shot('blobs-shape');
    await L.scrollTo(p, p.locator(P).getByText('Softness', { exact: true }).first(), 10);
    await t.shot('blobs-soft');
    await L.scrollTo(p, p.locator(P).getByText('Use it', { exact: true }).first(), 10);
    await t.shot('blobs-use');
    await p.locator(P).getByRole('button', { name: 'Use as background' }).first().click();
    await t.pause(2000);
    await p.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); c.scene.select([]); c.cmd('fit'); });
    await t.pause(1500);
    await t.shot('blobs-result');
  }
};

/* Pattern maker pictures. */
'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'shots',
  timeout: 150000,
  async run(p, base, t) {
    await L.blank(p, t);
    await t.panel('apps');
    await t.pause(500);
    const row = L.appRow(p, 'Pattern maker');
    await row.scrollIntoViewIfNeeded();
    await t.pause(400);
    await t.shot('pattern-maker-apps', { ring: row });
    await row.click();
    await p.waitForSelector('#sx-modal .sxp-apply:not([disabled])', { timeout: 40000 });
    await t.pause(2500);
    await t.shot('pattern-maker-open');
    await p.locator('#sx-modal').getByText('Island hop').first().click();
    await t.pause(2000);
    await t.shot('pattern-maker-library', { clip: { x: 26, y: 85, width: 290, height: 640 } });
    const insp = p.locator('#sx-modal .sx-lab-insp');
    await L.scrollTo(p, p.locator('#sx-modal').getByText('Arrangement', { exact: true }).first(), 8);
    await t.pause(400);
    await t.shot('pattern-maker-layout', { clip: { x: 908, y: 85, width: 340, height: 640 } });
    await L.scrollTo(p, p.locator('#sx-modal').getByText('How icons are coloured').first(), 8);
    await t.pause(400);
    await t.shot('pattern-maker-colours', { clip: { x: 908, y: 85, width: 340, height: 640 } });
    await p.locator('#sx-modal').getByRole('button', { name: 'Use as background' }).first().click();
    await t.pause(2500);
    await p.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); c.cmd('fit'); });
    await t.pause(1200);
    await t.shot('pattern-maker-result');
  }
};

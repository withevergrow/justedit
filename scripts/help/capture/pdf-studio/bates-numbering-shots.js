/* Bates numbering pictures: the panel, the number format, the preview, and the result. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.open(p, base, t, t.sample.pdf('tenancy-agreement'));
    await L.noHint(p);
    await p.evaluate(() => PS.openPanel('bates'));
    await p.waitForSelector('.ps-pane[data-pane="bates"] .lg-pane, .ps-pane[data-pane="bates"].lg-pane', { timeout: 30000 });
    await t.pause(1500);
    await p.mouse.move(700, 790);
    console.log('  panel:', (await p.locator('#ps-panel-body').innerText()).replace(/\n+/g, ' | ').slice(0, 1800));
    await t.shot('bates-panel', { ring: '#ps-panel', ringPad: 2 });
    const add = p.locator('.ps-pane[data-pane="bates"] [data-lg-add]');
    const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 15000 }), add.click()]);
    await fc.setFiles([t.sample.pdf('offer-letter'), t.sample.pdf('invoice')]);
    await p.waitForSelector('.ps-pane[data-pane="bates"] .lg-file', { timeout: 20000 });
    await t.pause(800);
    await p.fill('.ps-pane[data-pane="bates"] [data-lg-b="prefix"]', 'MAPLE');
    await p.waitForSelector('.ps-pane[data-pane="bates"] .lg-stage canvas', { timeout: 20000 });
    await t.pause(1500);
    await t.shot('bates-files', { ring: '.ps-pane[data-pane="bates"] .lg-file', ringPad: 4 });
    await t.shot('bates-format', { ring: '.ps-pane[data-pane="bates"] [data-lg-b="prefix"]', ringPad: 6 });
    const stage = p.locator('.ps-pane[data-pane="bates"] .lg-stage');
    await stage.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await t.pause(900);
    await t.shot('bates-preview', { el: '#ps-panel', pad: 4, ring: stage, ringPad: 4 });
    const run = p.locator('.ps-pane[data-pane="bates"] [data-lg-run="bates"]');
    await run.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await t.pause(500);
    await t.shot('bates-run', { el: '#ps-panel', pad: 4, ring: run, ringPad: 5 });
    console.log('  panel after:', (await p.locator('#ps-panel-body').innerText()).replace(/\n+/g, ' | ').slice(0, 1800));
  }
};

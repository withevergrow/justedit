/* Convert PDF to anything: the page, a PDF chosen, each target's options, the result. */
'use strict';
const path = require('path');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await p.goto(base + '/convert-pdf/', { waitUntil: 'networkidle' });
    await t.pause(900);
    await t.shot('convert-pdf-open', { ring: '.cvf-drop', ringPad: 8 });
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('.cvf-drop')]);
    await fc.setFiles(path.join(t.root, 'tests/fixtures/pdf-to-office/report.pdf'));
    await p.waitForFunction(() => window.CVF && CVF.S.pdf && !document.querySelector('[data-cvf="convert"]').disabled, null, { timeout: 30000 });
    await t.pause(800);
    const tool = p.locator('#cvf-tool');
    await t.shot('convert-pdf-targets', { el: tool, pad: 10, ring: '.cvf-targets', ringPad: 4 });
    for (const v of ['excel', 'ppt', 'image']) {
      await p.click('.cvf-target:has(input[value="' + v + '"])'); await t.pause(500);
      await t.shot('convert-pdf-opt-' + v, { el: tool, pad: 10, ring: '.cvf-opt:not([hidden])', ringPad: 4 });
    }
    await p.click('.cvf-target:has(input[value="word"])'); await t.pause(400);
    p.on('download', () => {});
    await p.click('[data-cvf="convert"]');
    await p.waitForSelector('#cvf-result:not([hidden]) .cvf-ok', { timeout: 60000 });
    await t.pause(600);
    await p.locator('#cvf-result').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await t.pause(500);
    await t.shot('convert-pdf-done', { ring: '#cvf-result', ringPad: 4 });
  }
};

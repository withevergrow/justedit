/* Convert to PDF: a Word file is chosen, previewed, set to Exact picture of each page, and downloaded. */
'use strict';
const path = require('path');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await p.goto(base + '/convert-to-pdf/', { waitUntil: 'networkidle' });
    p.on('download', () => {});
    await t.pause(800);
    t.mark('start');
    const btn = p.locator('[data-cv="pick"]').first();
    await t.to(btn, 18); await t.pause(300);
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), btn.click()]);
    await fc.setFiles([path.join(t.root, 'scripts/fixtures/sample.docx')]);
    await p.waitForSelector('#cv-pages .cv-page, #cv-pages canvas, #cv-pages img', { timeout: 40000 });
    await t.pause(2200);
    await t.tap(p.locator('[data-opt="output"] [data-v="picture"]'), 16);
    await t.pause(2800);
    await t.tap(p.locator('[data-opt="output"] [data-v="text"]'), 12);
    await t.pause(1800);
    await t.tap(p.locator('.cv-bar-dl'), 18);
    await t.pause(1800);
    t.mark('end');
  }
};

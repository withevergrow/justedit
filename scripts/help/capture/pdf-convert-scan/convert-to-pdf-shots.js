/* Convert to PDF: the start page, a Word file, the page setup, the header and footer, several files merged, a picture of each page. */
'use strict';
const path = require('path');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    const F = (n) => path.join(t.root, n);
    await p.goto(base + '/convert-to-pdf/', { waitUntil: 'networkidle' });
    await t.pause(900);
    await t.shot('convert-to-pdf-open', { ring: '[data-cv="pick"]', ringPad: 8 });
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.locator('[data-cv="pick"]').first().click()]);
    await fc.setFiles([F('scripts/fixtures/sample.docx')]);
    await p.waitForSelector('#cv-pages canvas, #cv-pages img, #cv-pages .cv-page', { timeout: 40000 });
    await t.pause(2500);
    await t.shot('convert-to-pdf-preview', { ring: ['.cv-bar-dl', '.cv-files .btn'], ringPad: 5 });
    await t.shot('convert-to-pdf-setup', { el: '#cv-opts', pad: 8, ring: '[data-opt="output"]', ringPad: 4 });
    /* header and footer */
    await p.locator('.cv-more summary').click();
    await p.fill('#cv-footer', 'Page {page} of {pages}');
    await p.fill('#cv-header', '{file}');
    await p.locator('[data-opt="pageNumbers"]').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await t.pause(2500);
    await t.shot('convert-to-pdf-footer', { ring: ['#cv-header', '#cv-footer'], ringPad: 4 });
    /* several files */
    await p.evaluate(() => window.scrollTo(0, 0));
    const [fc2] = await Promise.all([p.waitForEvent('filechooser'), p.locator('.cv-files [data-cv="pick"]').click()]);
    await fc2.setFiles([F('assets/photos/collage/garden-05.jpg'), F('scripts/fixtures/sample.xlsx')]);
    await t.pause(3500);
    await p.evaluate(() => window.scrollTo(0, 0));
    await t.shot('convert-to-pdf-many', { ring: ['.cv-list li:nth-child(2) [data-item="up"]', '.cv-list li:nth-child(3) [data-item="x"]'], ringPad: 4 });
  }
};

'use strict';
const { tap, addFiles } = require('./_util');
module.exports = require('./_tool')('pdf-to-jpg', 'Screen recording: A three-page PDF is added, 150 DPI is picked, and every page is saved as a JPG.', async (p, mark) => {
  mark('start'); await p.waitForTimeout(600);
  await addFiles(p, ['tests/fixtures/pdf-office/contract-v1.pdf']); await p.waitForTimeout(2000);
  await tap(p, p.locator('[data-v="150"]').first(), 18); await p.waitForTimeout(900);
  p.on('download', () => {});
  await tap(p, p.locator('#allBtn'), 18); await p.waitForTimeout(2000);
  mark('end');
});

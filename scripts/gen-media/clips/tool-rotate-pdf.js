'use strict';
const { tap, addFiles } = require('./_util');
module.exports = require('./_tool')('rotate-pdf', 'Screen recording: A three-page PDF is added, page 2 is turned right, and the PDF is saved.', async (p, mark) => {
  mark('start'); await p.waitForTimeout(600);
  await addFiles(p, ['tests/fixtures/pdf-office/contract-v1.pdf']); await p.waitForTimeout(2000);
  await tap(p, p.locator('.tl-pg-pick').nth(1), 18); await p.waitForTimeout(1100);
  p.on('download', () => {});
  await tap(p, p.locator('#saveBtn'), 18); await p.waitForTimeout(1800);
  mark('end');
});

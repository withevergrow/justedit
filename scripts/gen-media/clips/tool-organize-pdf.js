'use strict';
const { tap, addFiles } = require('./_util');
module.exports = require('./_tool')('organize-pdf', 'Screen recording: A three-page PDF is added, page 3 is moved to the front, page 2 is deleted, and the PDF is saved.', async (p, mark) => {
  mark('start'); await p.waitForTimeout(600);
  await addFiles(p, ['tests/fixtures/pdf-office/contract-v1.pdf']); await p.waitForTimeout(2000);
  await tap(p, p.locator('[data-a="left"]').nth(2), 18); await p.waitForTimeout(800);
  await tap(p, p.locator('[data-a="left"]').nth(1), 12); await p.waitForTimeout(800);
  await tap(p, p.locator('[data-a="del"]').nth(1), 16); await p.waitForTimeout(900);
  p.on('download', () => {});
  await tap(p, p.locator('#go'), 18); await p.waitForTimeout(1600);
  mark('end');
});

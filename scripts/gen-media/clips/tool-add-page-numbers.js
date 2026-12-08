'use strict';
const { tap, addFiles } = require('./_util');
module.exports = require('./_tool')('add-page-numbers', 'Screen recording: A three-page PDF is added, bottom right and Page 1 of N are picked, the preview updates, and the numbers are added.', async (p, mark) => {
  mark('start'); await p.waitForTimeout(600);
  await addFiles(p, ['tests/fixtures/pdf-office/contract-v1.pdf']); await p.waitForTimeout(2000);
  await tap(p, p.locator('[data-v="br"]').first(), 18); await p.waitForTimeout(900);
  await tap(p, p.locator('[data-v="pageof"]').first(), 16); await p.waitForTimeout(1300);
  p.on('download', () => {});
  await tap(p, p.locator('#go'), 18); await p.waitForTimeout(1600);
  mark('end');
});

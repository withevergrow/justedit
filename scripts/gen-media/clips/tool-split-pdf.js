'use strict';
const { tap, addFiles } = require('./_util');
module.exports = require('./_tool')('split-pdf', 'Screen recording: A three-page PDF is added, Every page is picked and it is split into three files.', async (p, mark) => {
  mark('start'); await p.waitForTimeout(600);
  await addFiles(p, ['tests/fixtures/pdf-office/contract-v1.pdf']); await p.waitForTimeout(1800);
  await tap(p, p.locator('[data-v="each"]').first(), 18); await p.waitForTimeout(900);
  p.on('download', () => {});
  await tap(p, p.locator('#splitBtn'), 18); await p.waitForTimeout(2000);
  mark('end');
});

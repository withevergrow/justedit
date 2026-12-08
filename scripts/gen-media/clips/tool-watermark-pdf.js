'use strict';
const { tap, addFiles } = require('./_util');
module.exports = require('./_tool')('watermark-pdf', 'Screen recording: A three-page PDF is added, DRAFT is picked and tiled across the pages, and the watermark is added.', async (p, mark) => {
  mark('start'); await p.waitForTimeout(600);
  await addFiles(p, ['tests/fixtures/pdf-office/contract-v1.pdf']); await p.waitForTimeout(2000);
  await tap(p, p.locator('[data-word="DRAFT"]').first(), 18); await p.waitForTimeout(900);
  await tap(p, p.locator('[data-v="tile"]').first(), 16); await p.waitForTimeout(1200);
  p.on('download', () => {});
  await tap(p, p.locator('#go'), 18); await p.waitForTimeout(1600);
  mark('end');
});

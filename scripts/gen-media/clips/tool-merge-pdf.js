'use strict';
const { tap, to } = require('./_util');
module.exports = require('./_tool')('merge-pdf', 'Screen recording: three PDFs are added, the terms are moved earlier, and they are merged into one PDF.', async (p, mark) => {
  mark('start');
  const btn = p.locator('main button:has-text("Choose PDFs")').first();
  await to(p, btn, 18); await p.waitForTimeout(200);
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), btn.click()]);
  await fc.setFiles(['tests/fixtures/pdf-office/bundle-letter.pdf', 'tests/fixtures/pdf-office/bundle-invoice.pdf', 'tests/fixtures/pdf-office/bundle-terms.pdf']);
  await p.waitForTimeout(1800);
  await tap(p, p.locator('main button[aria-label="Move bundle-terms.pdf earlier"]'), 20); await p.waitForTimeout(900);
  p.on('download', () => {});
  await tap(p, p.locator('#mergeBtn'), 20); await p.waitForTimeout(1800);
  mark('end');
});

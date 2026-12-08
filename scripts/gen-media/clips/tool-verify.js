'use strict';
/* /verify/ opened from a link that carries the expected SHA-256; the same file is added and the page says it matches. */
const { addFiles } = require('./_util');
const SHA = '0e667d3ad8e8cc588d1f989afc15a89bab892c7cc22c3007b71e656ab9cbb3c9';
module.exports = require('./_tool')('verify', 'Screen recording: a verify link with the expected fingerprint is opened, the agreement PDF is added, and the page confirms it is the same file.', async (p, mark) => {
  await p.goto(new URL(p.url()).origin + '/verify/#sha256=' + SHA, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  await p.evaluate(() => { const t = document.querySelector('main button.btn-primary, main [class*="tl-tool"]') || document.querySelector('main'); window.scrollTo({ top: t.getBoundingClientRect().top + scrollY - 260 }); });
  await p.waitForTimeout(800);
  mark('start'); await p.waitForTimeout(600);
  await addFiles(p, ['tests/fixtures/pdf-office/contract-v1.pdf']); await p.waitForTimeout(2600);
  await p.mouse.move(1150, 700, { steps: 12 }); await p.waitForTimeout(800);
  mark('end');
});

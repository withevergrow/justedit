'use strict';
const { tap } = require('./_util');
module.exports = require('./_tool')('text-diff', 'Screen recording: a sample pair of texts is compared, shown side by side and then inline, with additions in green and removals in red.', async (p, mark) => {
  mark('start'); await p.waitForTimeout(500);
  await tap(p, p.locator('#sample'), 18); await p.waitForTimeout(1300);
  await tap(p, p.locator('[data-view="split"]').first(), 16); await p.waitForTimeout(1200);
  await tap(p, p.locator('[data-view="unified"]').first(), 14); await p.waitForTimeout(1200);
  await p.mouse.move(1150, 700, { steps: 12 }); await p.waitForTimeout(800);
  mark('end');
}, { sel: 'main textarea', off: 190 });

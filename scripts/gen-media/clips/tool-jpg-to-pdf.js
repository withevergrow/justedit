'use strict';
const { tap, addFiles } = require('./_util');
module.exports = require('./_tool')('jpg-to-pdf', 'Screen recording: Three photos are added, the last one is moved to the front, and they are turned into one PDF.', async (p, mark) => {
  mark('start'); await p.waitForTimeout(600);
  await addFiles(p, ['assets/photos/collage/travel-07.jpg', 'assets/photos/collage/people-07.jpg', 'assets/photos/collage/garden-05.jpg']); await p.waitForTimeout(1800);
  const up = p.locator('[data-a="up"]').nth(2);
  await tap(p, up, 18); await p.waitForTimeout(700);
  await tap(p, p.locator('[data-a="up"]').nth(1), 12); await p.waitForTimeout(800);
  p.on('download', () => {});
  await tap(p, p.locator('#goBtn'), 18); await p.waitForTimeout(1800);
  mark('end');
});

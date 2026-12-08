'use strict';
const { tap, slide, addFiles } = require('./_util');
module.exports = require('./_tool')('color-picker', 'Screen recording: A photo is added, two colours are picked by clicking on it, and the HEX code is copied.', async (p, mark) => {
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(p.url()).origin }).catch(() => {});
  mark('start'); await p.waitForTimeout(600);
  await addFiles(p, ['assets/photos/collage/garden-05.jpg']); await p.waitForTimeout(1800);
  const cv = p.locator('#cv'); const b = await cv.boundingBox();
  await tap(p, { x: b.x + b.width * 0.3, y: b.y + b.height * 0.25 }, 20); await p.waitForTimeout(1000);
  await tap(p, { x: b.x + b.width * 0.62, y: b.y + b.height * 0.62 }, 18); await p.waitForTimeout(1000);
  await tap(p, p.locator('#copyHex'), 18); await p.waitForTimeout(1300);
  mark('end');
}, { sel: 'main [data-tl-choose]', off: 170 });

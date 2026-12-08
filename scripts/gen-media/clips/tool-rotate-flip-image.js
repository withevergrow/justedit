'use strict';
const { tap, slide, addFiles } = require('./_util');
module.exports = require('./_tool')('rotate-flip-image', 'Screen recording: A photo is added, rotated right twice, flipped horizontally, and downloaded.', async (p, mark) => {
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(p.url()).origin }).catch(() => {});
  mark('start'); await p.waitForTimeout(600);
  await addFiles(p, ['assets/photos/collage/garden-05.jpg']); await p.waitForTimeout(1800);
  await tap(p, p.locator('#rr'), 18); await p.waitForTimeout(800);
  await tap(p, p.locator('#rr'), 6); await p.waitForTimeout(800);
  await tap(p, p.locator('#fh'), 16); await p.waitForTimeout(1000);
  p.on('download', () => {});
  await tap(p, p.locator('#dl'), 18); await p.waitForTimeout(1400);
  mark('end');
}, { sel: 'main [data-tl-choose]', off: 170 });

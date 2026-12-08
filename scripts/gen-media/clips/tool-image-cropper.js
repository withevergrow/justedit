'use strict';
const { tap, slide, addFiles } = require('./_util');
module.exports = require('./_tool')('image-cropper', 'Screen recording: A photo is added, the square 1:1 crop is picked, and the cropped photo is downloaded.', async (p, mark) => {
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(p.url()).origin }).catch(() => {});
  mark('start'); await p.waitForTimeout(600);
  await addFiles(p, ['assets/photos/collage/garden-05.jpg']); await p.waitForTimeout(1800);
  await tap(p, p.locator('[data-v="1"]').first(), 18); await p.waitForTimeout(1300);
  p.on('download', () => {});
  await tap(p, p.locator('#dl'), 18); await p.waitForTimeout(1500);
  mark('end');
}, { sel: 'main [data-tl-choose]', off: 170 });

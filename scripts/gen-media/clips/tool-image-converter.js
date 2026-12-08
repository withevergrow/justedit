'use strict';
const { tap, slide, addFiles } = require('./_util');
module.exports = require('./_tool')('image-converter', 'Screen recording: Two photos are added, PNG is picked, and both are downloaded converted.', async (p, mark) => {
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(p.url()).origin }).catch(() => {});
  mark('start'); await p.waitForTimeout(600);
  await addFiles(p, ['assets/photos/collage/garden-05.jpg', 'assets/photos/collage/travel-07.jpg']); await p.waitForTimeout(1800);
  await tap(p, p.locator('[data-v="image/png"]').first(), 18); await p.waitForTimeout(1300);
  p.on('download', () => {});
  await tap(p, p.locator('#dl-all'), 18); await p.waitForTimeout(1500);
  mark('end');
}, { sel: 'main [data-tl-choose]', off: 170 });

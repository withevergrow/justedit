'use strict';
const { tap, slide, addFiles } = require('./_util');
module.exports = require('./_tool')('image-filters', 'Screen recording: A photo is added, the Vintage and Cool filters are tried, the strength is raised, and it is downloaded.', async (p, mark) => {
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(p.url()).origin }).catch(() => {});
  mark('start'); await p.waitForTimeout(600);
  await addFiles(p, ['assets/photos/collage/garden-05.jpg']); await p.waitForTimeout(1200);
  await tap(p, p.locator('[data-v="Vintage"]').first(), 18); await p.waitForTimeout(800);
  await tap(p, p.locator('[data-v="Cool"]').first(), 14); await p.waitForTimeout(1000);
  await slide(p, p.locator('main input[type=range]').first(), 85, 18); await p.waitForTimeout(500);
  p.on('download', () => {});
  await tap(p, p.locator('#dl'), 18); await p.waitForTimeout(1300);
  mark('end');
}, { sel: 'main [data-tl-choose]', off: 170 });

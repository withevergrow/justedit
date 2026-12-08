'use strict';
const { tap, slide, addFiles } = require('./_util');
module.exports = require('./_tool')('image-resizer', 'Screen recording: A photo is added, scaled to 50 percent with one tap, and downloaded.', async (p, mark) => {
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(p.url()).origin }).catch(() => {});
  mark('start'); await p.waitForTimeout(600);
  await addFiles(p, ['assets/photos/collage/garden-05.jpg']); await p.waitForTimeout(1800);
  await tap(p, p.locator('#mode [data-v="pct"]').first(), 18); await p.waitForTimeout(800);
  await tap(p, p.locator('#pctq [data-v="50"]').first(), 16); await p.waitForTimeout(1100);
  p.on('download', () => {});
  await tap(p, p.locator('#dl'), 18); await p.waitForTimeout(1500);
  mark('end');
}, { sel: 'main [data-tl-choose]', off: 170 });

'use strict';
const { tap, slide, addFiles } = require('./_util');
module.exports = require('./_tool')('watermark-image', 'Screen recording: A photo is added, a text watermark is typed and tiled across it, and the photo is downloaded.', async (p, mark) => {
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(p.url()).origin }).catch(() => {});
  mark('start'); await p.waitForTimeout(600);
  await addFiles(p, ['assets/photos/collage/garden-05.jpg']); await p.waitForTimeout(1800);
  await tap(p, p.locator('#wmText'), 18); await p.keyboard.press('Control+A'); await p.keyboard.type('© Studio North', { delay: 70 }); await p.waitForTimeout(800);
  await tap(p, p.locator('#tile'), 18); await p.waitForTimeout(1200);
  p.on('download', () => {});
  await tap(p, p.locator('#dl'), 18); await p.waitForTimeout(1400);
  mark('end');
}, { sel: 'main [data-tl-choose]', off: 170 });

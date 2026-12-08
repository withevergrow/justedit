'use strict';
const { tap, slide, addFiles } = require('./_util');
module.exports = require('./_tool')('image-to-base64', 'Screen recording: A photo is added and encoded, CSS background output is picked, and the code is copied.', async (p, mark) => {
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(p.url()).origin }).catch(() => {});
  mark('start'); await p.waitForTimeout(600);
  await addFiles(p, ['assets/photos/collage/garden-05.jpg']); await p.waitForTimeout(1800);
  await tap(p, p.locator('[data-v="css"]').first(), 18); await p.waitForTimeout(1100);
  await tap(p, p.locator('[data-v="html"]').first(), 12); await p.waitForTimeout(900);
  await tap(p, p.locator('#copy'), 18); await p.waitForTimeout(1300);
  mark('end');
}, { sel: 'main [data-tl-choose]', off: 170 });

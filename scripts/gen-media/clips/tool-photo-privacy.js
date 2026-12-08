'use strict';
const { tap, slide, addFiles } = require('./_util');
module.exports = require('./_tool')('photo-privacy', 'Screen recording: A photo that reveals where it was taken is added, its hidden details are listed, and a cleaned copy is downloaded.', async (p, mark) => {
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(p.url()).origin }).catch(() => {});
  mark('start'); await p.waitForTimeout(600);
  await addFiles(p, ['tests/fixtures/privacy/full.jpg']); await p.waitForTimeout(1800);
  await p.mouse.move(800, 600, { steps: 12 }); await p.waitForTimeout(1200);
  p.on('download', () => {});
  await tap(p, p.locator('#pp-go'), 18); await p.waitForTimeout(1600);
  mark('end');
}, { sel: 'main [data-tl-choose]', off: 170 });

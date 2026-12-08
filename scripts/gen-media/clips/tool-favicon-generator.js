'use strict';
const { tap, slide, addFiles } = require('./_util');
module.exports = require('./_tool')('favicon-generator', 'Screen recording: A logo is added, every favicon size is shown in a grid, and all are downloaded together.', async (p, mark) => {
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(p.url()).origin }).catch(() => {});
  mark('start'); await p.waitForTimeout(600);
  await addFiles(p, ['assets/icons/icon-512.png']); await p.waitForTimeout(1800);
  await p.mouse.move(700, 500, { steps: 12 }); await p.waitForTimeout(1200);
  p.on('download', () => {});
  await tap(p, p.locator('#dlAll'), 18); await p.waitForTimeout(1500);
  mark('end');
}, { sel: '#dlAll', off: 170 });

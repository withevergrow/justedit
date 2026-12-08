'use strict';
const { tap } = require('./_util');
module.exports = require('./_tool')('base64-encoder', 'Screen recording: a line of text is typed and encoded to Base64 as you type, swapped back, and copied.', async (p, mark) => {
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(p.url()).origin }).catch(() => {});
  mark('start'); await p.waitForTimeout(500);
  await tap(p, p.locator('#inp'), 18); await p.keyboard.type('Hello from JustEdit!', { delay: 55 }); await p.waitForTimeout(900);
  await tap(p, p.locator('#swap'), 18); await p.waitForTimeout(1300);
  await tap(p, p.locator('#copy'), 16); await p.waitForTimeout(1200);
  mark('end');
}, { sel: '#inp', off: 200 });

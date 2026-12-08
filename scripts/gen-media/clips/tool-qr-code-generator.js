'use strict';
const { tap } = require('./_util');
module.exports = require('./_tool')('qr-code-generator', 'Screen recording: a web address is typed, the QR code updates, two colour looks are tried, and it is downloaded as a PNG.', async (p, mark) => {
  mark('start'); await p.waitForTimeout(500);
  await tap(p, p.locator('#f-url'), 18); await p.keyboard.press('Control+A'); await p.keyboard.type('sunnyside.example/menu', { delay: 35 }); await p.waitForTimeout(900);
  await tap(p, p.locator('[data-preset="plum"]').first(), 18); await p.waitForTimeout(1000);
  await tap(p, p.locator('[data-preset="ocean"]').first(), 14); await p.waitForTimeout(1000);
  p.on('download', () => {});
  await tap(p, p.locator('#png'), 18); await p.waitForTimeout(1300);
  mark('end');
}, { sel: '[data-t="link"]', off: 110 });

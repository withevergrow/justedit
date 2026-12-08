'use strict';
const { tap } = require('./_util');
module.exports = require('./_tool')('color-converter', 'Screen recording: #2F6BFF is typed, its HEX, RGB and HSL values and the contrast preview appear, and the HEX is copied.', async (p, mark) => {
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(p.url()).origin }).catch(() => {});
  mark('start'); await p.waitForTimeout(500);
  await tap(p, p.locator('#inp'), 18); await p.keyboard.press('Control+A'); await p.keyboard.type('#2F6BFF', { delay: 110 }); await p.waitForTimeout(1300);
  const tx = p.locator('#tx');
  if (await tx.isVisible().catch(() => false)) { await tap(p, tx, 18); await p.keyboard.press('Control+A'); await p.keyboard.type('#FFFFFF', { delay: 70 }); await p.waitForTimeout(1000); }
  await tap(p, p.locator('#copyHex'), 18); await p.waitForTimeout(1200);
  mark('end');
}, { sel: '#inp', off: 170 });

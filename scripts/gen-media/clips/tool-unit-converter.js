'use strict';
const { tap } = require('./_util');
module.exports = require('./_tool')('unit-converter', 'Screen recording: "5 km to mi" is typed and converted, then the Weight and Temperature groups are opened.', async (p, mark) => {
  mark('start'); await p.waitForTimeout(500);
  await tap(p, p.locator('#q'), 18); await p.keyboard.type('5 km to mi', { delay: 85 }); await p.keyboard.press('Enter'); await p.waitForTimeout(1400);
  await tap(p, p.locator('[data-c="weight"]').first(), 18); await p.waitForTimeout(1100);
  await tap(p, p.locator('[data-c="temperature"]').first(), 14); await p.waitForTimeout(1100);
  await tap(p, p.locator('[data-c="length"]').first(), 14); await p.waitForTimeout(1000);
  mark('end');
}, { sel: '#q', off: 150 });

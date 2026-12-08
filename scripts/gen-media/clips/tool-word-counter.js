'use strict';
const { tap } = require('./_util');
const TEXT = 'Fresh sourdough every morning, baked in small batches with local flour. Order by 9 pm and collect it warm from the shop on Mill Lane, or have it delivered before breakfast.';
module.exports = require('./_tool')('word-counter', 'Screen recording: a short text is pasted, the counts update, and the Meta description goal shows how much room is left.', async (p, mark) => {
  mark('start');
  await tap(p, p.locator('#txt'), 18); await p.waitForTimeout(300);
  await p.keyboard.insertText(TEXT.slice(0, 70)); await p.waitForTimeout(350);
  await p.keyboard.insertText(TEXT.slice(70)); await p.waitForTimeout(900);
  await tap(p, p.locator('main button.tl-chip:has-text("Meta description")'), 20); await p.waitForTimeout(1200);
  await tap(p, p.locator('main button.tl-chip:has-text("X post")'), 14); await p.waitForTimeout(1100);
  await p.mouse.move(1180, 760, { steps: 12 }); await p.waitForTimeout(500);
  mark('end');
}, { sel: '#txt', off: 150 });

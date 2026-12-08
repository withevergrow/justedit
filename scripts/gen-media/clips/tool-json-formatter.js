'use strict';
const { tap } = require('./_util');
module.exports = require('./_tool')('json-formatter', 'Screen recording: a sample JSON is formatted, its last brace is deleted so the error and its line show, and typing the brace back makes it valid again.', async (p, mark) => {
  mark('start'); await p.waitForTimeout(500);
  await tap(p, p.locator('#sample'), 18); await p.waitForTimeout(1300);
  await tap(p, p.locator('#inp'), 16); await p.keyboard.press('Control+End'); await p.waitForTimeout(300);
  await p.keyboard.press('Backspace'); await p.waitForTimeout(1500);
  await p.waitForTimeout(600);
  await p.keyboard.type('}', { delay: 120 }); await p.waitForTimeout(1500);
  mark('end');
}, { sel: '#inp', off: 150 });

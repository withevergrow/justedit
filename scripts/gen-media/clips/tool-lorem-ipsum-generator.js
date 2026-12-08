'use strict';
const { tap, slide } = require('./_util');
module.exports = require('./_tool')('lorem-ipsum-generator', 'Screen recording: paragraphs are picked, the count is raised to five, the classic Lorem ipsum opening is switched off and on, and the text is copied.', async (p, mark) => {
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(p.url()).origin }).catch(() => {});
  mark('start'); await p.waitForTimeout(500);
  await tap(p, p.locator('[data-u="p"]').first(), 18); await p.waitForTimeout(900);
  const n = p.locator('#n');
  if ((await n.getAttribute('type')) === 'range') await slide(p, n, 5, 24);
  else { await tap(p, n, 14); await p.keyboard.press('Control+A'); await p.keyboard.type('5', { delay: 90 }); }
  await p.waitForTimeout(900);
  await tap(p, p.locator('#start'), 16); await p.waitForTimeout(900);
  await tap(p, p.locator('#start'), 8); await p.waitForTimeout(700);
  await tap(p, p.locator('#copy'), 16); await p.waitForTimeout(1100);
  mark('end');
}, { sel: '[data-u="p"]', off: 170 });

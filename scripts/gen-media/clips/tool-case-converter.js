'use strict';
const { tap } = require('./_util');
module.exports = require('./_tool')('case-converter', 'Screen recording: a sentence is pasted, turned into Title Case and then camelCase, and copied.', async (p, mark) => {
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(p.url()).origin }).catch(() => {});
  mark('start'); await p.waitForTimeout(500);
  await tap(p, p.locator('#inp'), 18); await p.keyboard.insertText('the quick brown fox jumps over the lazy dog'); await p.waitForTimeout(900);
  await tap(p, p.locator('[data-k="title"]').first(), 18); await p.waitForTimeout(1100);
  await tap(p, p.locator('[data-k="camel"]').first(), 14); await p.waitForTimeout(1100);
  await tap(p, p.locator('#copy'), 16); await p.waitForTimeout(1200);
  mark('end');
}, { sel: '#inp', off: 170 });

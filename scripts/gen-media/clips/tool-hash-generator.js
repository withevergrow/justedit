'use strict';
const { tap } = require('./_util');
module.exports = require('./_tool')('hash-generator', 'Screen recording: "hello" is typed and its SHA-256 and other hashes update as you type, the expected hash is pasted to check it, and the hash is copied.', async (p, mark) => {
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(p.url()).origin }).catch(() => {});
  mark('start'); await p.waitForTimeout(500);
  await tap(p, p.locator('#inp'), 18); await p.keyboard.type('hello', { delay: 150 }); await p.waitForTimeout(1000);
  await tap(p, p.locator('#ver'), 18); await p.keyboard.insertText('2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824'); await p.waitForTimeout(1300);
  await tap(p, p.locator('#copyMain'), 16); await p.waitForTimeout(1200);
  mark('end');
}, { sel: '[data-v="text"]', off: 150 });

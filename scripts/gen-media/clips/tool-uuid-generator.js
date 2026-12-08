'use strict';
const { tap } = require('./_util');
module.exports = require('./_tool')('uuid-generator', 'Screen recording: one UUID is copied, ten are made and shown as JSON, and all are copied.', async (p, mark) => {
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(p.url()).origin }).catch(() => {});
  mark('start'); await p.waitForTimeout(500);
  await tap(p, p.locator('#copyOne'), 18); await p.waitForTimeout(900);
  await tap(p, p.locator('[data-bulk="10"]').first(), 18); await p.waitForTimeout(1200);
  await tap(p, p.locator('#listG [data-v="json"]').first(), 16); await p.waitForTimeout(1100);
  await tap(p, p.locator('#copyAll'), 16); await p.waitForTimeout(1200);
  mark('end');
}, { sel: '#copyOne', off: 220 });

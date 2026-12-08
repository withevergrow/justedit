'use strict';
const { tap, slide } = require('./_util');
module.exports = require('./_tool')('password-generator', 'Screen recording: the password length is raised, symbols are switched off and on, and the password is copied.', async (p, mark) => {
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(p.url()).origin }).catch(() => {});
  mark('start');
  await slide(p, p.locator('#len'), 32, 30); await p.waitForTimeout(700);
  const sy = p.locator('main label.tl-chip:has-text("!@#$")');
  await tap(p, sy, 18); await p.waitForTimeout(800);
  await tap(p, sy, 8); await p.waitForTimeout(800);
  await tap(p, p.locator('#regen'), 16); await p.waitForTimeout(700);
  await tap(p, p.locator('#copy'), 16); await p.waitForTimeout(1300);
  mark('end');
});

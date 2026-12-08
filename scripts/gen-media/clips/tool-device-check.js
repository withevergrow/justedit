'use strict';
const { tap } = require('./_util');
module.exports = require('./_tool')('device-check', 'Screen recording: the device check runs on load, the page scrolls through its groups of results, and the report is copied.', async (p, mark) => {
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(p.url()).origin }).catch(() => {});
  await p.waitForTimeout(1500);
  mark('start'); await p.waitForTimeout(600);
  await p.mouse.move(700, 500, { steps: 10 });
  const btn = p.locator('[data-ls-copy]').first();
  const target = await btn.evaluate((e) => e.getBoundingClientRect().top + scrollY - 520);
  const from = await p.evaluate(() => scrollY);
  for (let i = 1; i <= 60; i++) { await p.evaluate((y) => window.scrollTo(0, y), from + (target - from) * (1 - Math.pow(1 - i / 60, 2))); await p.waitForTimeout(75); }
  await p.waitForTimeout(500);
  await tap(p, btn, 18); await p.waitForTimeout(1300);
  mark('end');
});

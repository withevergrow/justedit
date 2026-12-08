/* UUID generator: v4 and v7, formats, checking a UUID and lists as lines, JSON or SQL. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'uuid-generator', 100);
    await t.shot('uuid-open', { ring: ['#newOne', '#copyOne'], ringPad: 5 });
    await p.locator('button[data-v="7"]').first().click(); await p.waitForTimeout(700);
    await t.shot('uuid-v7', { ring: 'button[data-v="7"]', ringPad: 5 });
    await p.locator('button[data-v="4"]').first().click(); await p.waitForTimeout(300);
    await p.locator('label:has(#upper)').click(); await p.locator('label:has(#braces)').click(); await p.waitForTimeout(700);
    await t.shot('uuid-format', { ring: ['label:has(#upper)', 'label:has(#braces)'], ringPad: 5 });
    await p.locator('label:has(#upper)').click(); await p.locator('label:has(#braces)').click();
    await p.locator('label:has(#nohy)').click(); await p.waitForTimeout(600);
    await t.shot('uuid-nohyphens', { ring: 'label:has(#nohy)', ringPad: 6 });
    await p.locator('label:has(#nohy)').click(); await p.waitForTimeout(300);
    await p.locator('#val').scrollIntoViewIfNeeded();
    await p.locator('#val').fill('0190f2a4-7b6e-7c3d-8a1f-2b9d4c6e8f01'); await p.waitForTimeout(900);
    await t.shot('uuid-check', { ring: '#val', ringPad: 5 });
    await p.locator('#val').fill('not-a-uuid'); await p.waitForTimeout(700);
    await t.shot('uuid-check-bad', { ring: '#val', ringPad: 5 });
    await p.locator('[data-bulk="10"]').first().click(); await p.waitForTimeout(800);
    await p.locator('#list').scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
    await p.evaluate(() => window.scrollBy(0, 150)); await p.waitForTimeout(400);
    await t.shot('uuid-list', { ring: ['[data-bulk="10"]', '#copyAll'], ringPad: 5 });
    await p.locator('#listG [data-v="json"], button[data-v="json"]').first().click(); await p.waitForTimeout(700);
    await t.shot('uuid-json', { ring: 'button[data-v="json"]', ringPad: 5 });
    await p.locator('button[data-v="sql"]').first().click(); await p.waitForTimeout(700);
    await t.shot('uuid-sql', { ring: 'button[data-v="sql"]', ringPad: 5 });
  }
};

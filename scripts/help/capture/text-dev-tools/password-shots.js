/* Password generator: password and passphrase modes, strength, look-alikes and lists. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'password-generator', 100);
    await t.shot('pw-open', { ring: ['#out', '#copy'], ringPad: 5 });
    await t.slide(p.locator('#len'), 32, 0).catch(async () => { await p.locator('#len').fill('32'); });
    await p.waitForTimeout(700);
    await t.shot('pw-length', { ring: '#len', ringPad: 6 });
    await p.locator('label:has(#sy)').click(); await p.waitForTimeout(500);
    await p.locator('label:has(#amb)').click(); await p.waitForTimeout(700);
    await t.shot('pw-sets', { ring: ['label:has(#sy)', 'label:has(#amb)'], ringPad: 5 });
    await p.locator('label:has(#sy)').click(); await p.locator('label:has(#amb)').click(); await p.waitForTimeout(300);
    await p.locator('[data-mode="pp"]').first().click(); await p.waitForTimeout(800);
    await t.shot('pw-passphrase', { ring: '[data-mode="pp"]', ringPad: 5 });
    await p.locator('#sep').selectOption({ index: 1 }).catch(() => {}); await p.waitForTimeout(600);
    await t.shot('pw-passphrase-options', { ring: ['#sep', '#words'], ringPad: 6 });
    await p.locator('[data-mode="pw"]').first().click(); await p.waitForTimeout(500);
    await p.locator('[data-bulk="10"]').first().click(); await p.waitForTimeout(900);
    await p.evaluate(() => { const e = document.querySelector('#copyAll'); if (e) e.scrollIntoView({ block: 'center' }); }); await p.waitForTimeout(500);
    await t.shot('pw-bulk', { ring: ['[data-bulk="10"]', '#copyAll'], ringPad: 5 });
  }
};

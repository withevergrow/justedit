/* Unit converter: a typed question, categories, units, swap and the all-units list. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'unit-converter', 100);
    await t.shot('unit-open', { ring: ['#q', '[data-c="length"]'], ringPad: 5 });
    await p.locator('#q').fill('5 km to mi'); await p.locator('#q').press('Enter'); await p.waitForTimeout(900);
    await t.shot('unit-question', { ring: '#q', ringPad: 5 });
    await p.locator('[data-c="temperature"]').first().click(); await p.waitForTimeout(500);
    await p.locator('#v1').fill('180'); await p.locator('#u1').selectOption({ label: 'Celsius (°C)' }).catch(() => {}); await p.waitForTimeout(800);
    await t.shot('unit-temperature', { ring: '[data-c="temperature"]', ringPad: 5 });
    await p.locator('[data-c="weight"]').first().click(); await p.waitForTimeout(500);
    await p.locator('#v1').fill('2'); await p.waitForTimeout(800);
    await t.shot('unit-pick-units', { ring: ['#u1', '#u2'], ringPad: 5 });
    await p.locator('#swap').click(); await p.waitForTimeout(700);
    await t.shot('unit-swap', { ring: ['#swap', '#copy'], ringPad: 5 });
    await p.locator('[data-c="data"]').first().click(); await p.waitForTimeout(600);
    await p.evaluate(() => { const e = [...document.querySelectorAll('main h2,main h3')].find((x) => /^All .* units for/.test(x.textContent.trim())); if (e) e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -110); });
    await p.waitForTimeout(500);
    await t.shot('unit-all');
  }
};

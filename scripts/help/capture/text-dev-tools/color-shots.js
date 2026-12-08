/* Colour converter: formats, contrast, the fix, shades, picker and random. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'color-converter', 100);
    await t.shot('colour-open', { ring: ['#inp', '#rand'], ringPad: 5 });
    await p.locator('#inp').fill('#2F6BFF'); await p.waitForTimeout(900);
    await t.shot('colour-formats', { ring: '#inp', ringPad: 5 });
    await p.locator('#inp').fill('tomato'); await p.waitForTimeout(900);
    await t.shot('colour-name', { ring: '#inp', ringPad: 5 });
    await p.locator('#inp').fill('#2F6BFF'); await p.waitForTimeout(600);
    await p.evaluate(() => { const e = document.querySelector('#tx'); if (e) e.scrollIntoView({ block: 'center' }); }); await p.waitForTimeout(500);
    await t.shot('colour-contrast', { ring: '#tx', ringPad: 5 });
    if (await p.locator('#useFix').count()) {
      await t.shot('colour-fix', { ring: '#useFix', ringPad: 5 });
      await p.locator('#useFix').click(); await p.waitForTimeout(800);
    }
    await p.evaluate(() => { const e = document.querySelector('button[data-hex]'); if (e) e.scrollIntoView({ block: 'center' }); }); await p.waitForTimeout(500);
    await t.shot('colour-shades', { ring: p.locator('button[data-hex]').nth(8), ringPad: 5 });
    await C.scroll(p, 84);
    await p.locator('#rand').click(); await p.waitForTimeout(800);
    await t.shot('colour-random', { ring: '#rand', ringPad: 5 });
    await t.shot('colour-copy', { ring: '#copyHex', ringPad: 5 });
  }
};

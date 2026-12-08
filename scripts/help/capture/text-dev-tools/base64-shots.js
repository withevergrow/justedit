/* Base64 encode and decode: text both ways, URL-safe, file to Base64 and Base64 to file. */
'use strict';
const C = require('./_common');
const NOTE = { name: 'price-list.txt', mimeType: 'text/plain', buffer: Buffer.from('Maple Street Bakery\nSourdough 4.50\nRye 4.00\nSeeded loaf 4.25\n') };
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'base64-encoder', 100);
    await t.shot('b64-open', { ring: ['#inp', 'button[data-v="enc"]'], ringPad: 4 });
    await C.fill(p, '#inp', 'Maple Street Bakery: fresh bread at 7am');
    await t.shot('b64-encode', { ring: '#out', ringPad: 4 });
    await C.fill(p, '#inp', 'Bakery menu >>> sourdough??? rye???');
    await t.shot('b64-standard', { ring: '#out', ringPad: 4 });
    await p.locator('label:has(#urlsafe)').click(); await p.waitForTimeout(500);
    await t.shot('b64-urlsafe', { ring: 'label:has(#urlsafe)', ringPad: 6 });
    await p.locator('label:has(#urlsafe)').click(); await p.waitForTimeout(300);
    await C.fill(p, '#inp', 'Maple Street Bakery: fresh bread at 7am');
    await p.locator('#swap').click(); await p.waitForTimeout(800);
    await t.shot('b64-decode', { ring: ['button[data-v="dec"]', '#swap'], ringPad: 5 });
    await p.evaluate(() => { const e = document.querySelector('#fOut'); const c = e && e.closest('section,div'); (document.querySelector('.tlChoose,[data-tl-choose]') || e || document.body).scrollIntoView({ block: 'center' }); });
    await p.waitForTimeout(400);
    await t.shot('b64-file-open');
    await p.locator('main input[type=file]').first().setInputFiles(NOTE); await p.waitForTimeout(1200);
    await t.shot('b64-file-result', { ring: ['#asUri', '#fCopy', '#fDl'], ringPad: 5 });
    await p.evaluate(() => document.querySelector('#bIn').scrollIntoView({ block: 'center' })); await p.waitForTimeout(400);
    await p.locator('#bIn').fill('data:text/plain;base64,TWFwbGUgU3RyZWV0IEJha2VyeQpTb3VyZG91Z2ggNC41MAo='); await p.waitForTimeout(900);
    await t.shot('b64-to-file', { ring: ['#bIn', '#bDl'], ringPad: 5 });
  }
};

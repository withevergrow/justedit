/* Hash generator: text, file, copy, uppercase and the checksum check (match and no match). */
'use strict';
const C = require('./_common');
const H = '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824';
const FILE = { name: 'price-list.txt', mimeType: 'text/plain', buffer: Buffer.from('Maple Street Bakery\nSourdough 4.50\nRye 4.00\nSeeded loaf 4.25\n') };
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'hash-generator', 100);
    await t.shot('hash-open', { ring: ['#inp', 'button[data-v="file"]'], ringPad: 4 });
    await C.fill(p, '#inp', 'hello', 900);
    await t.shot('hash-text', { ring: ['#copyMain', 'button[data-i="1"]'], ringPad: 5 });
    await p.locator('label:has(#upper)').click(); await p.waitForTimeout(600);
    await t.shot('hash-upper', { ring: 'label:has(#upper)', ringPad: 6 });
    await p.locator('label:has(#upper)').click(); await p.waitForTimeout(300);
    await p.locator('#ver').scrollIntoViewIfNeeded();
    await p.locator('#ver').fill(H); await p.waitForTimeout(900);
    await t.shot('hash-match', { ring: '#ver', ringPad: 5 });
    await p.locator('#ver').fill(H.slice(0, 60) + '0000'); await p.waitForTimeout(900);
    await t.shot('hash-nomatch', { ring: '#ver', ringPad: 5 });
    await p.locator('#ver').fill(''); await C.scroll(p, 84);
    await p.locator('button[data-v="file"]').first().click(); await p.waitForTimeout(500);
    await t.shot('hash-file-open', { ring: 'button[data-v="file"]', ringPad: 5 });
    await p.locator('main input[type=file]').first().setInputFiles(FILE); await p.waitForTimeout(1500);
    await p.locator('#ver').fill(require('crypto').createHash('sha256').update(FILE.buffer).digest('hex')); await p.waitForTimeout(900);
    await t.shot('hash-file-match', { ring: '#ver', ringPad: 5 });
  }
};

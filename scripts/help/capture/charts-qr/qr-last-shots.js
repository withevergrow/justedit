/* QR code page pictures: margin, the scan check, downloads and Make many. */
'use strict';
const Q = require('./_qr.js');
const setValue = (p, sel, v) => p.evaluate((a) => { const e = document.querySelector(a.sel); e.value = a.v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, { sel, v });

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await Q.page(p, t);
    await Q.fold(p, 'advanced');
    await Q.scrollTo(p, '[data-sec="advanced"]', 20);
    await t.shot('qr-margin', { ring: ['[data-k="margin"]', '[data-k="damage-it-survives"]', '[data-k="rounded-tile"]'], ringPad: 3 });

    /* a pale code that will not scan */
    await Q.fold(p, 'color');
    await setValue(p, 'input[data-k="dots"]', '#f2d9a0');
    await setValue(p, 'input[data-k="background"]', '#fff7e0');
    await Q.settle(p); await t.pause(1200);
    await Q.scrollTo(p, '.qr-app', 14);
    await t.shot('qr-check-fail', { ring: ['.qr-badge', '.qr-status'], ringPad: 4 });
    await p.click('#png');
    await t.pause(900);
    await Q.scrollTo(p, '.qr-anyway', 420);
    await t.shot('qr-anyway', { ring: '.qr-anyway', ringPad: 4 });
    await p.click('.qr-anyway [data-cancel]');
    await p.click('.qr-status [data-fix]').catch(() => {});
    await Q.settle(p); await t.pause(1000);
    await Q.scrollTo(p, '.qr-app', 14);
    await t.shot('qr-check-fixed', { ring: ['.qr-badge'], ringPad: 4 });

    await p.evaluate(() => { document.querySelector('.qr-out-more').open = true; });
    await t.pause(500);
    await Q.scrollTo(p, '#png', 230);
    await t.shot('qr-export', { ring: ['#png', '#svg', '#pdf', '#copy', '#studio'], ringPad: 3 });
    await p.selectOption('#pdfmode', { index: 1 }).catch(() => {});
    console.log('pdf modes', await p.evaluate(() => [...document.querySelectorAll('#pdfmode option')].map((o) => o.textContent).join(' | ')), '| px', await p.evaluate(() => [...document.querySelectorAll('#px option')].map((o) => o.textContent).join(' | ')));

    /* make many */
    await p.click('#manyBtn');
    await t.pause(700);
    await p.fill('.qr-bulk textarea', 'name\tlink\nTable 1\thttps://example.com/t/1\nTable 2\thttps://example.com/t/2\nTable 3\thttps://example.com/t/3');
    await p.waitForSelector('.qr-bulk-map select');
    await t.pause(900);
    await Q.scrollTo(p, '#many', 20);
    await t.shot('qr-many', { ring: ['.qr-bulk textarea', '.qr-bulk-map'], ringPad: 4 });
    console.log(await p.evaluate(() => document.querySelector('#many').innerText.slice(0, 1200)));
  }
};

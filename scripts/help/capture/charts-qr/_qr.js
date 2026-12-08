/* Helpers for the QR code page captures. */
'use strict';
module.exports = {
  async page(p, t) {
    await p.goto(t.base + '/qr-code-generator/', { waitUntil: 'networkidle' });
    await p.addStyleTag({ content: '.le-top{display:none!important}' });
    await p.waitForSelector('#cv');
    await t.pause(1500);
    await p.fill('#f-url', 'https://example.com');
    await t.pause(700);
  },
  async scrollTo(p, sel, gap) {
    await p.evaluate(([s, g]) => { const e = document.querySelector(s); window.scrollTo(0, window.scrollY + e.getBoundingClientRect().top - g); }, [sel, gap == null ? 20 : gap]);
    await p.waitForTimeout(500);
  },
  /* Opens a fold the way a person does and waits for its tiles to draw. */
  async fold(p, name) {
    const d = p.locator('[data-sec="' + name + '"]');
    if (!(await d.evaluate((e) => e.open))) await d.locator('summary').first().click();
    await p.waitForTimeout(1300);
  },
  settle(p) { return p.waitForFunction(() => { const s = document.querySelector('.qr-status'); return s && s.getAttribute('data-state') !== 'busy'; }, null, { timeout: 15000 }).catch(() => {}); }
};

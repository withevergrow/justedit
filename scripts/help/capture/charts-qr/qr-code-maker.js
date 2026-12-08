/* QR code maker page: type a link, tap a look, change the dots, add a label frame, download. */
'use strict';

async function scrollTo(p, sel, gap) {
  await p.evaluate(([s, g]) => { const e = document.querySelector(s); window.scrollTo({ top: window.scrollY + e.getBoundingClientRect().top - g }); }, [sel, gap]);
  await p.waitForTimeout(700);
}
module.exports = {
  kind: 'clip',
  posterAt: 0.9,
  async run(p, base, t) {
    await p.goto(base + '/qr-code-generator/', { waitUntil: 'networkidle' });
    await p.waitForSelector('#cv');
    await t.pause(1200);
    await scrollTo(p, '.qr-app', 90);
    await p.mouse.move(700, 600);
    t.mark('start');
    await t.pause(500);
    await t.tap(p.locator('#f-url'), 16);
    await p.keyboard.press('Control+A');
    await p.keyboard.type('https://example.com/menu', { delay: 45 });
    await t.pause(900);
    await scrollTo(p, '.qr-presets', 90);
    await t.tap(p.locator('button[data-preset="berry"]'), 16);
    await t.pause(1100);
    await scrollTo(p, '[data-sec="style"]', 90);
    await t.tap(p.locator('[data-sec="style"] summary').first(), 14);
    await t.pause(1500);
    await t.tap(p.locator('[data-k="dot-shape"] button[data-v="dots"]'), 14);
    await t.pause(1100);
    await scrollTo(p, '[data-sec="frame"]', 90);
    await t.tap(p.locator('[data-sec="frame"] summary').first(), 14);
    await t.pause(1500);
    await t.tap(p.locator('[data-k="frame"] button[data-v="label"]'), 14);
    await t.pause(500);
    await t.tap(p.locator('#f-cta'), 14);
    await p.keyboard.press('Control+A');
    await p.keyboard.type('Scan for the menu', { delay: 45 });
    await t.pause(1200);
    await scrollTo(p, '.qr-app', 90);
    await t.pause(900);
    p.on('download', () => {});
    await t.tap(p.locator('#png'), 16);
    await t.pause(1400);
    t.mark('end');
  }
};

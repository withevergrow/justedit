/* Redact clip: find a phone number, add it as a box, redact, verify and download. */
'use strict';
const L = require('./_lib');

/* Scrolls the panel so the control is on screen, then taps it. */
async function press(p, t, loc, steps) {
  await loc.evaluate((e) => e.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  await t.pause(450);
  return t.tap(loc, steps);
}

module.exports = {
  kind: 'clip',
  posterAt: 0.9,
  async run(p, base, t) {
    await L.start(p, base);
    await L.addDoc(p, 'tenancyRef', 'Tenancy reference.pdf');
    await p.evaluate(() => PS.openPanel('security'));
    await p.waitForSelector('.sec-pane .sec-entry');
    await p.evaluate(() => { document.body.classList.add('ps-thumbs-off'); window.dispatchEvent(new Event('resize')); });
    await t.pause(400);
    await p.evaluate(() => { PS.setZoom(1.3); PS.E.viewer.scrollLeft = 0; PS.E.viewer.scrollTop = 0; });
    await p.mouse.move(700, 600);
    await t.pause(1400);
    t.mark('start');
    await t.tap(p.locator('[data-sec="redact"]'), 18);
    await p.waitForSelector('[data-sec-find]:visible');
    await t.pause(500);
    await t.tap(p.locator('[data-sec-find]:visible').first(), 16);
    await p.waitForSelector('[data-sec-search]:visible');
    await t.pause(300);
    await t.tap(p.locator('[data-sec-search]:visible').first(), 16);
    await p.waitForSelector('.sec-hits input', { timeout: 30000 });
    await t.pause(1100);
    await t.tap(p.locator('[data-sec-add]:visible').first(), 16);
    await p.waitForFunction(() => Object.keys(PS.security.marks).length === 1);
    await t.pause(900);
    await press(p, t, p.locator('[data-sec-run="redact"]:visible').first(), 18);
    await p.waitForSelector('#ps-dialog[open]');
    await t.pause(900);
    await t.tap(p.locator('#ps-dialog button[type="submit"]'), 14);
    await p.waitForSelector('[data-verified]', { timeout: 90000 });
    await t.pause(1200);
    const dl = p.locator('[data-sec-download]:visible').first();
    await dl.evaluate((e) => e.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
    await t.pause(500);
    await t.to(dl, 16);
    await t.pause(900);
    t.mark('end');
  }
};

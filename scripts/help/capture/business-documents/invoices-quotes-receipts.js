/* Clip: pick Invoice in the Documents panel, show all fields, type a client and a line, Download PDF. */
'use strict';
const L = require('./_lib');

async function retype(p, t, loc, text) {
  await t.to(loc, 18);
  await t.pause(160);
  await loc.click({ clickCount: 3 });
  await t.pause(250);
  await p.keyboard.type(text, { delay: 120 });
}

module.exports = {
  kind: 'clip',
  timeout: 90000,
  posterAt: 0.8,
  async run(p, base, t) {
    await L.open(p, base, '');
    await p.mouse.move(640, 500);
    await t.pause(900);
    t.mark('start');
    await t.tap(p.locator('[data-kind="invoice"]'), 20);
    await p.locator('[data-act="wz-next"]').waitFor({ timeout: 30000 });
    await t.pause(1700);
    await t.tap(p.getByRole('button', { name: /Show all fields/ }).first(), 18);
    await p.locator('[data-path="buyer.name"]:visible').first().waitFor();
    await t.pause(900);
    await retype(p, t, p.locator('[data-path="buyer.name"]:visible').first(), 'Asha Rao');
    await t.pause(900);
    await L.field(p, '[data-line="0"][data-key="description"]', 70);
    await t.pause(700);
    await retype(p, t, p.locator('[data-line="0"][data-key="qty"]:visible').first(), '3');
    await t.pause(900);
    await retype(p, t, p.locator('[data-line="0"][data-key="price"]:visible').first(), '4800');
    await t.pause(1300);
    const dl = p.locator('[data-act="docs-pdf"]');
    await t.to(dl, 22);
    await t.pause(300);
    await Promise.all([p.waitForEvent('download', { timeout: 20000 }).catch(() => {}), dl.click()]);
    await t.pause(1800);
    t.mark('end');
  }
};

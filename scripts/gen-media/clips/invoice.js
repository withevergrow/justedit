/* Documents: an Indian GST tax invoice. A quantity and a price are typed in a line, the preview's amounts and total due update, then Download PDF. */
'use strict';
const { tap, to } = require('./_util');

async function field(p, line, key) { return p.locator(`[data-line="${line}"][data-key="${key}"]:visible`).first(); }
/* Selects the whole value with the pointer, then types the new one a key at a time. */
async function retype(p, loc, text) {
  const at = await to(p, loc, 18);
  await p.waitForTimeout(160);
  await p.mouse.click(at.x, at.y, { clickCount: 3 });
  await p.waitForTimeout(250);
  await p.keyboard.type(text, { delay: 140 });
}

module.exports = {
  vw: 1280, vh: 800, w: 960, h: 600, phone: { x: 466, y: 0 },
  about: 'Screen recording: on a GST tax invoice the quantity and unit price of a line are typed in, the amounts and total due update on the preview, and the invoice is downloaded as a PDF.',
  async run(p, base, mark) {
    await p.goto(base + '/pdf-studio/?panel=documents&kind=tax-invoice&country=IN', { waitUntil: 'networkidle' });
    await p.locator('button:visible:has-text("Show all fields")').first().waitFor({ timeout: 20000 });
    await p.waitForTimeout(800);
    await p.locator('button:visible:has-text("Show all fields")').first().click();
    await p.locator('[data-path="buyer.name"]:visible').first().waitFor();
    /* Their own client, so the preview is no longer marked Sample. */
    await p.locator('[data-path="buyer.name"]:visible').first().fill('Lotus Bay Hotels LLP');
    await p.waitForTimeout(600);
    /* Line items in view: the first line's description near the top of the form. */
    await (await field(p, 0, 'description')).evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await p.evaluate(() => { const e = document.querySelector('[data-line="0"][data-key="description"]'); let s = e.parentElement; while (s && s.scrollHeight <= s.clientHeight + 2) s = s.parentElement; if (s) s.scrollTop -= 70; });
    await p.mouse.move(420, 700);
    await p.waitForTimeout(2200);
    mark('start');
    await retype(p, await field(p, 0, 'qty'), '20');
    await p.waitForTimeout(1100);
    await retype(p, await field(p, 0, 'price'), '9200');
    await p.waitForTimeout(1300);
    const dl = p.locator('button:visible:has-text("Download PDF")').first();
    await to(p, dl, 22);
    await p.waitForTimeout(160);
    await Promise.all([p.waitForEvent('download', { timeout: 15000 }).catch(() => {}), dl.click()]);
    await p.waitForTimeout(1400);
    mark('end');
  }
};

/* Shared steps for the pdf-convert-scan captures (files starting with "_" are not captures). */
'use strict';
const path = require('path');
const FX = (t, n) => path.join(t.root, 'tests/fixtures', n);

/* The PDF Studio opened by its deep link with a PDF chosen through the file chooser. */
async function studio(p, base, t, url, file, wait) {
  await p.goto(base + url, { waitUntil: 'networkidle' });
  await p.waitForFunction(() => window.PS && document.body.classList.contains('ps-ready'));
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('.ps-empty [data-pst="choose"]')]);
  await fc.setFiles(file);
  await p.waitForFunction(() => PS.S.pages.length > 0, null, { timeout: 40000 });
  if (wait) await p.waitForSelector(wait, { timeout: 40000 });
  await t.pause(1800);
}
/* The Not now button of the "page is a scan" bar, so a picture shows the panel and not the bar. */
async function noOffer(p) {
  const b = p.locator('button:has-text("Not now")').first();
  if (await b.isVisible().catch(() => false)) await b.click();
  await p.waitForTimeout(400);
}
/* Scrolls an element of the panel to the top of the panel. */
async function show(p, sel, block) {
  await p.locator(sel).first().evaluate((e, b) => e.scrollIntoView({ block: b || 'start' }), block);
  await p.waitForTimeout(450);
}
module.exports = { FX, studio, noOffer, show };

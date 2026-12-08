'use strict';
/* The done card after a download (le-done.js), where-your-work-is-kept popover (le-studio-backup.js), Print beside Download. */
const cases = {};

cases['download shows the done card with the file name, Download again, Email, WhatsApp and Copy file name'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'desktop', h.PHOTO(0));
  await h.openPanel(page, 'export', { tab: 'image' });
  const dl = await h.capture(page, () => page.locator('#sx-panel-body .sxe-actions [data-act="download"]').click());
  await page.waitForSelector('.le-done');
  const t = await page.textContent('.le-done');
  h.assert(/Saved to your Downloads folder as/.test(t) && t.indexOf(dl.name) >= 0, 'names the file: ' + t);
  for (const a of ['again', 'email', 'whatsapp', 'copy', 'close']) h.assert(await page.locator('.le-done [data-done="' + a + '"]').count() === 1, a);
  h.assert(/^mailto:/.test(await page.getAttribute('.le-done [data-done="email"]', 'href')), 'mailto');
  h.assert(/^https:\/\/wa\.me\//.test(await page.getAttribute('.le-done [data-done="whatsapp"]', 'href')), 'wa.me');
  h.assert(!/em dash|—/.test(t), 'no em dash');
  const again = await h.capture(page, () => page.click('.le-done [data-done="again"]'));
  h.assert.equal(again.name, dl.name, 'Download again gives the same file');
  await page.click('.le-done [data-done="close"]');
  await page.waitForTimeout(400);
  h.assert.equal(await page.locator('.le-done').count(), 0, 'dismissed');
  h.assert.noErrors(page);
};

cases['Print sits beside Download in the Download panel'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'desktop', h.PHOTO(0));
  await h.openPanel(page, 'export', { tab: 'image' });
  h.assert.equal(await page.locator('#sx-panel-body .sxe-actions [data-act="print"]').count(), 1, 'Print in the action bar');
  h.assert.equal(await page.locator('#sx-panel-body [data-act="print"]').count(), 1, 'only one Print');
  h.assert(/Print/.test(await page.textContent('#sx-panel-body .sxe-actions [data-act="print"]')), 'labelled');
};

cases['the save status explains where work is kept, with backup actions'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'desktop', h.PHOTO(0));
  await page.click('#sx-save');
  await page.waitForSelector('.sx-pop-saveinfo');
  const t = await page.textContent('.sx-pop-saveinfo');
  h.assert(/kept in this browser on this device/.test(t) && /not uploaded/.test(t) && /Clearing this browser/.test(t), t);
  h.assert(/Save a backup file/.test(t) && /Open a backup/.test(t), 'actions');
  const f = await h.capture(page, () => page.click('.sx-pop-saveinfo [data-cmd="exportProject"]'));
  h.assert(/\.jepack$/.test(f.name), f.name);
  h.assert.noErrors(page);
};

module.exports = cases;

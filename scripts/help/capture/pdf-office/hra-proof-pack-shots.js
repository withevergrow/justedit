/* HRA proof pack pictures (invented tenant, landlord and address; the PAN is the form's own placeholder). */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.job(p, base, 'panel=office&job=workflows&workflow=hra-proof-pack');
    await p.waitForSelector('dialog.wfk-hra[open]');
    const d = p.locator('dialog.wfk-hra');
    await t.pause(1000);
    await t.shot('hra-open');
    await d.locator('[data-k="rent"]').fill('15000');
    await d.locator('[data-k="tenant"]').fill('Asha Rao');
    await d.locator('[data-k="landlord"]').fill('Ben Ortiz');
    await d.locator('[data-k="property"]').fill('Flat 4, Maple Street Court, Sample Town');
    await d.locator('[data-k="landlordPan"]').fill('ABCDE1234F');
    await t.pause(1500);
    await t.shot('hra-details', { ring: ['[data-k="rent"]', '[data-k="landlordPan"]'], ringPad: 3 });
    await d.locator('summary', { hasText: 'Receipt design' }).click();
    await t.pause(500);
    await d.locator('summary', { hasText: 'Receipt design' }).evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await t.pause(500);
    await t.shot('hra-options', { ring: '.wfk-fold', ringPad: 3 });
    await d.locator('#wfk-h2').scrollIntoViewIfNeeded();
    const [a] = await Promise.all([p.waitForEvent('filechooser'), d.locator('[data-a="pick"][data-kind]').nth(0).click()]);
    await a.setFiles(L.fx('bundle-terms.pdf'));
    await t.pause(500);
    const [b] = await Promise.all([p.waitForEvent('filechooser'), d.locator('[data-a="pick"][data-kind]').nth(2).click()]);
    await b.setFiles(L.fx('bundle-invoice.pdf'));
    await t.pause(900);
    await d.locator('#wfk-h2').scrollIntoViewIfNeeded();
    await t.shot('hra-proofs', { ring: '.wfk-slots', ringPad: 4 });
    await d.locator('#wfk-h3').scrollIntoViewIfNeeded();
    await d.locator('[data-kb="500"]').click();
    await t.pause(600);
    await t.shot('hra-size', { ring: '.wfk-chips', ringPad: 4 });
    await d.locator('[data-a="go"]').click();
    await d.locator('.wfk-result:not([hidden])').waitFor({ timeout: 120000 });
    await t.pause(1200);
    await t.shot('hra-ready', { ring: '[data-a="download"], .wfk-result .btn-gold, .wfk-result .btn:first-child', ringPad: 4 });
    await d.getByRole('button', { name: 'Open in the studio' }).click();
    await p.waitForFunction(() => window.PS && PS.S.pages.length > 0, null, { timeout: 60000 });
    await t.pause(1500);
    await p.locator('.po-close').click();
    await t.pause(1200);
    await L.noHint(p);
    await t.shot('hra-in-studio');
  }
};

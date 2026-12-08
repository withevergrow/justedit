/* Bulk certificates: the certificate maker's list button, the sample list, Match, Check, Preview and Create. */
'use strict';
const L = require('./_lib');
const B = require('./_bulk');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.open(p, t, 'certificate');
    await p.mouse.move(300, 760);
    await t.shot('bulkcert-button', { ring: '.mk-many', ringPad: 5 });
    await p.locator('.mk-many').click();
    await p.waitForSelector('#sx-panel-body .vx-lead', { timeout: 30000 });
    await t.pause(500);
    await p.evaluate(() => { [...document.querySelectorAll('body *')].forEach((e) => { if (e.children.length === 0 && /example list is loaded/.test(e.textContent)) { let n = e; while (n.parentElement && n.parentElement !== document.body) n = n.parentElement; n.style.display = 'none'; } }); });
    await t.shot('bulkcert-example', { ring: ['#sx-panel-body .vx-map-row', '.vx-next'], ringPad: 4 });
    /* Back to Your list, and choose the sample list file. */
    await B.body(p).locator('button:visible:has-text("Your list")').first().click();
    await t.pause(800);
    await p.locator('input[type=file]').first().setInputFiles(t.sample.list('certificate'));
    await t.pause(1500);
    await t.shot('bulkcert-list', { ring: ['#sx-panel-body .vx-next', p.getByText('Choose a file').first()], ringPad: 4 });
    await B.next(p, null, /which column/);
    await t.shot('bulkcert-match', { ring: ['#sx-panel-body .vx-map-row', '.vx-next'], ringPad: 4 });
    await B.next(p, null, /check/);
    await t.shot('bulkcert-check', { ring: '.vx-next', ringPad: 4 });
    await B.next(p, null, /preview/, 1500);
    await p.mouse.move(700, 760);
    await t.shot('bulkcert-preview', { ring: ['.vx-next'], ringPad: 4 });
    await B.next(p, null, /create/);
    await t.shot('bulkcert-create', { ring: ['.vx-kinds'], ringPad: 4 });
    await B.body(p).locator('button:visible:has-text("One PDF")').first().click();
    await t.pause(500);
    await t.shot('bulkcert-pdf', { ring: ['.vx-kinds', '.vx-next'], ringPad: 4 });
    await B.body(p).locator('button:visible:has-text("Several per printed page")').first().click();
    await t.pause(1500);
    await t.shot('bulkcert-sheets', { ring: ['.vx-kinds'], ringPad: 4 });
    await B.body(p).locator('button:visible:has-text("Add as pages")').first().click();
    await t.pause(500);
    await B.next(p, null, /Create/, 10);
    await p.waitForFunction(() => window.LEStudio.S.project && window.LEStudio.S.project.pages.length >= 4, null, { timeout: 40000 });
    await t.pause(1000);
    await p.locator('.sx-tb[data-cmd="pagesPanel"]:visible').first().click();
    await t.pause(3000);
    await t.shot('bulkcert-pages');
  }
};

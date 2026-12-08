/* Build a PDF pack pictures, ending with the finished pack opened in the studio. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const L = require('./_lib');

const body = (p, y) => p.evaluate((v) => { document.querySelector('.po-body').scrollTop = v === 'end' ? 99999 : v; }, y);

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.job(p, base, 'panel=office&job=bundle');
    await t.shot('pack-open', { ring: '[data-po="bundle-add"]', ringPad: 5 });
    await L.pick(p, t, '[data-po="bundle-add"]', ['bundle-letter.pdf', 'bundle-terms.pdf', 'bundle-invoice.pdf'].map(L.fx), false);
    await p.waitForFunction(() => document.querySelectorAll('.po-plan-list li').length >= 5);
    await p.fill('[data-k="cover-title"]', 'Maple Street Bakery pack');
    await p.click('.po-item:nth-child(3) [aria-label="Move up"]');
    await t.pause(800);
    await t.shot('pack-files', { ring: '.po-item:nth-child(2)', ringPad: 3 });
    await t.shot('pack-plan', { ring: '.po-plan-list', ringPad: 6 });
    await body(p, 380);
    await t.pause(400);
    await t.shot('pack-cover');
    await p.getByRole('button', { name: 'Add a section' }).click();
    await t.pause(700);
    await body(p, 0);
    await t.shot('pack-section', { ring: '.po-item:last-child', ringPad: 3 });
    await body(p, 900);
    await t.pause(400);
    await t.shot('pack-numbers');
    await p.locator('.po-work summary', { hasText: 'Header, footer' }).click();
    await t.pause(500);
    await body(p, 'end');
    await t.pause(500);
    await t.shot('pack-header-footer');
    await body(p, 0);
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('.po-go')]);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'le-pack-'));
    const file = path.join(dir, dl.suggestedFilename());
    await dl.saveAs(file);
    await L.start(p, base);
    await L.choose(p, t, file);
    await L.noHint(p);
    await t.pause(800);
    await t.shot('pack-result');
    fs.rmSync(dir, { recursive: true, force: true });
  }
};

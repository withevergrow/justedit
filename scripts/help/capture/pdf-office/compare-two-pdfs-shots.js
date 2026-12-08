/* Compare two PDFs pictures. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.job(p, base, 'panel=office&job=compare');
    await t.shot('compare-open', { ring: ['.po-pick:nth-of-type(1) .po-pick-acts .btn', '.po-pick:nth-of-type(2) .po-pick-acts .btn'], ringPad: 4 });
    await L.pick(p, t, L.chooseBtn(p, 0), L.fx('contract-v1.pdf'), false);
    await L.pick(p, t, L.chooseBtn(p, 1), L.fx('contract-v2.pdf'), false);
    await t.shot('compare-picked', { ring: '.po-go', ringPad: 5 });
    await p.click('.po-go');
    await p.waitForSelector('.po-change', { timeout: 60000 });
    await t.pause(1500);
    await t.shot('compare-result', { ring: '.po-special', ringPad: 4 });
    await p.locator('.po-seg-wrap button[data-v="moved"]').click();
    await t.pause(500);
    await t.shot('compare-filters', { ring: '.po-seg-wrap', ringPad: 4, clip: { x: 0, y: 60, width: 680, height: 680 } });
    await p.locator('.po-seg-wrap button[data-v="all"]').click();
    await p.locator('.po-special-row').nth(1).click();
    await p.waitForSelector('.po-vis canvas');
    await t.pause(1200);
    await t.shot('compare-sidebyside', { ring: '.po-vis-bar .ps-seg', ringPad: 4, clip: { x: 680, y: 60, width: 600, height: 520 } });
    for (const [m, n] of [['Overlay', 'compare-overlay'], ['Difference', 'compare-difference']]) {
      await p.locator('.po-vis-bar .ps-seg button', { hasText: m }).click();
      await p.waitForSelector('.po-vis canvas');
      await t.pause(1200);
      await t.shot(n, { ring: '.po-vis-bar .ps-seg', ringPad: 4, clip: { x: 680, y: 60, width: 600, height: 520 } });
    }
    await t.shot('compare-report', { ring: '.po-go', ringPad: 5, clip: { x: 0, y: 720, width: 1280, height: 80 } });
    await L.job(p, base, 'panel=office&job=compare');
    await L.pick(p, t, L.chooseBtn(p, 0), L.fx('scan-v1.pdf'), false);
    await L.pick(p, t, L.chooseBtn(p, 1), L.fx('scan-v2.pdf'), false);
    await p.click('.po-go');
    await p.waitForSelector('.po-vis canvas', { timeout: 90000 });
    await t.pause(1800);
    await t.shot('compare-scans');
  }
};

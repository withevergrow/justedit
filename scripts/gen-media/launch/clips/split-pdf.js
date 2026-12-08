/* Split PDF tool page: a three-page PDF is added, "Every page" is picked, and it is split into three files. */
'use strict';
const path = require('path');
const { to, tap } = require('../lib');
module.exports = {
  vw: 1280, vh: 800, w: 960, h: 600, fade: 0.25, ladder: [[10, 160], [8, 128], [8, 96], [6, 96]],
  init: () => { try { localStorage.setItem('le-skin', 'aqua'); localStorage.setItem('le-theme', 'light'); } catch (e) { /* blocked */ } },
  async run(p, base, mark) {
    await p.goto(base + '/split-pdf/', { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    await p.evaluate(() => { const t = document.querySelector('main .tl-tool') || document.querySelector('main section:has(button.btn-primary)') || document.querySelector('main'); scrollTo({ top: t.getBoundingClientRect().top + scrollY - 84 }); });
    await p.mouse.move(900, 500); await p.waitForTimeout(900);
    mark('start');
    const btn = p.locator('main button:visible').filter({ hasText: /^\s*Choose/ }).first();
    await to(p, btn, 18); await p.waitForTimeout(200);
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), btn.click()]);
    await fc.setFiles([path.join(__dirname, '..', '..', '..', '..', 'tests', 'fixtures', 'pdf-office', 'contract-v1.pdf')]);
    await p.waitForTimeout(1800);
    await tap(p, p.locator('[data-v="each"]').first(), 18); await p.waitForTimeout(1000);
    await tap(p, p.locator('#splitBtn'), 18); await p.waitForTimeout(2200);
    mark('end');
  }
};

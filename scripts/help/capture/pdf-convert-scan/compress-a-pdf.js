/* Compress a PDF: a PDF is chosen, Under 500 KB picked, Compress pressed, and the result shown. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await p.goto(base + '/pdf-studio/?panel=bulk&job=compress', { waitUntil: 'networkidle' });
    await p.waitForFunction(() => window.PS && document.body.classList.contains('ps-ready'));
    p.on('download', () => {});
    await t.pause(1200);
    t.mark('start');
    const btn = p.locator('.pb-work .pb-source .btn:not(.btn-ghost)');
    await t.to(btn, 18); await t.pause(300);
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), btn.click()]);
    await fc.setFiles(L.FX(t, 'pdf-bulk/images-heavy.pdf'));
    await t.pause(1600);
    await t.tap(p.locator('.pb-seg-wrap').getByText('Under 500 KB'), 16);
    await t.pause(900);
    await t.tap(p.locator('.pb-go'), 18);
    await p.waitForSelector('.pb-result', { timeout: 90000 });
    await t.pause(2200);
    await t.tap(p.locator('.pb-result ~ * .btn-gold, .pb-foot .btn-gold, .pb-go').first(), 16);
    await t.pause(1500);
    t.mark('end');
  }
};

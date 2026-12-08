/* Combine and shrink PDFs: merge three files, compress the result under 500 KB, add a password. */
'use strict';
const C = require('./_combine.js');
module.exports = {
  kind: 'clip',
  posterAt: 0.97,
  timeout: 60000,
  async run(p, base, t) {
    const list = await C.files();
    await C.openMerge(p, base);
    await p.mouse.move(900, 700);
    await t.pause(600);
    t.mark('start');
    await t.pause(300);
    await C.chooseOnPage(p, t, list, false);
    await t.tap(p.locator('main button[aria-label="Move bakery-order-form.pdf earlier"]'), 18);
    await t.pause(900);
    const merged = await C.save(p, async () => { await t.tap(p.locator('#mergeBtn'), 18); }, 'merged.pdf');
    await t.pause(700);
    /* Compress */
    await C.openJob(p, base, 'compress');
    await t.pause(500);
    await C.chooseInJob(p, t, merged, false);
    await t.tap(p.locator('.pb-work:not([hidden]) [data-v="500kb"]').first(), 14);
    await t.pause(700);
    await t.tap(p.locator('.pb-go'), 16);
    await p.waitForSelector('.pb-result', { timeout: 90000 });
    await t.pause(700);
    const small = await C.save(p, async () => { await t.tap(p.locator('.pb-go'), 16); }, 'small.pdf');
    await t.pause(500);
    /* Password */
    await C.openJob(p, base, 'protect');
    await t.pause(400);
    await C.chooseInJob(p, t, small, false);
    await t.tap(p.locator('.pb-suggest'), 16);
    await t.pause(700);
    await t.tap(p.locator('.pb-go'), 16);
    await p.waitForSelector('.pb-result', { timeout: 60000 });
    await t.pause(600);
    await C.save(p, async () => { await t.tap(p.locator('.pb-go'), 16); }, 'locked.pdf');
    await t.pause(600);
    t.mark('end');
  }
};

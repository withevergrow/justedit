'use strict';
const C = require('./_combine.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    const list = await C.files();
    await C.openMerge(p, base);
    await t.shot('combine-merge-page', { ring: 'main button:has-text("Choose PDFs")' });
    await C.chooseOnPage(p, t, list, true);
    await p.locator('main button[aria-label="Move bakery-order-form.pdf earlier"]').click();
    await t.pause(700);
    await p.mouse.move(1180, 780);
    await t.shot('combine-order', { ring: ['main button[aria-label="Move bakery-order-form.pdf earlier"]', '#mergeBtn'] });
    const merged = await C.save(p, () => p.locator('#mergeBtn').click(), 'merged.pdf');
    await t.pause(1200);
    await t.shot('combine-merged');
    await C.openJob(p, base, 'compress');
    await C.chooseInJob(p, t, merged, true);
    await p.locator('.pb-work:not([hidden]) [data-v="500kb"]').first().click();
    await t.pause(600);
    await t.shot('combine-compress', { ring: ['.pb-work:not([hidden]) [data-v="500kb"]', '.pb-go'] });
    await p.locator('.pb-go').click();
    await p.waitForSelector('.pb-result', { timeout: 90000 });
    await t.pause(1000);
    await t.shot('combine-compressed', { ring: '.pb-result' });
    const small = await C.save(p, () => p.locator('.pb-go').click(), 'small.pdf');
    await C.openJob(p, base, 'protect');
    await C.chooseInJob(p, t, small, true);
    await p.locator('.pb-suggest').click();
    await t.pause(1000);
    await t.shot('combine-password', { ring: ['.pb-suggest', '.pb-go'] });
    await p.locator('.pb-go').click();
    await p.waitForSelector('.pb-result', { timeout: 60000 });
    await t.pause(1000);
    await t.shot('combine-locked', { ring: '.pb-result' });
  }
};

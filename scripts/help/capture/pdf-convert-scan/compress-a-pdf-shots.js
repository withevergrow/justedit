/* Compress a PDF: the page, the sizes, a custom size, a size from a link, a result, and a size that cannot be reached. */
'use strict';
const L = require('./_lib');
async function open(p, t, url) {
  await p.goto(t.base + url, { waitUntil: 'networkidle' });
  await p.waitForFunction(() => window.PS && document.body.classList.contains('ps-ready'));
  await t.pause(1500);
}
async function choose(p, t, name) {
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('.pb-work .pb-source .btn:not(.btn-ghost)')]);
  await fc.setFiles(L.FX(t, 'pdf-bulk/' + name));
  await t.pause(1800);
}
module.exports = {
  kind: 'shots',
  timeout: 60000,
  async run(p, base, t) {
    await open(p, t, '/pdf-studio/?panel=bulk&job=compress');
    await t.shot('compress-open', { ring: '.pb-work .pb-source .btn:not(.btn-ghost)', ringPad: 5 });
    await choose(p, t, 'images-heavy.pdf');
    await t.shot('compress-sizes', { ring: '.pb-seg-wrap', ringPad: 4 });
    await p.locator('.pb-seg-wrap').getByText('Custom').click();
    await t.pause(500);
    await t.shot('compress-custom', { ring: '.pb-sub input', ringPad: 4 });
    await p.locator('.pb-seg-wrap').getByText('Under 500 KB').click();
    await t.pause(300);
    p.on('download', () => {});
    await p.click('.pb-go');
    await p.waitForSelector('.pb-result', { timeout: 90000 });
    await t.pause(800);
    await t.shot('compress-result', { ring: '.pb-result', ringPad: 4 });
    /* a size from a link, and one that text alone cannot reach */
    await open(p, t, '/pdf-studio/?panel=bulk&job=compress&target=50kb');
    await choose(p, t, 'images-heavy.pdf');
    await t.shot('compress-linked', { ring: '.pb-seg-wrap', ringPad: 4 });
    await p.click('.pb-go');
    await p.waitForSelector('.pb-result', { timeout: 120000 });
    await t.pause(800);
    await t.shot('compress-honest', { ring: '.pb-result', ringPad: 4 });
  }
};

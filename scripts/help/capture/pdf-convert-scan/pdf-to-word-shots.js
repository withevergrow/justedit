/* PDF to Word in the PDF Studio: the panel, layouts, text and keep options, scans, pages, preview, result. */
'use strict';
const L = require('./_lib');
const W = '.ps-pane[data-pane="export-office"] .pto-work';
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.studio(p, base, t, '/pdf-studio/?panel=export-office&job=word', L.FX(t, 'pdf-to-office/report.pdf'), '.pto-work[data-job="word"]');
    await L.noOffer(p);
    await t.shot('pdf-to-word-open', { ring: '.pto-tabs', ringPad: 4 });
    await t.shot('pdf-to-word-layout', { ring: W + ' [data-opt="layout"]', ringPad: 4 });
    await p.evaluate(() => document.querySelectorAll('.pto-work details').forEach((d) => { d.open = true; }));
    await L.show(p, W + ' [data-opt="fonts"]');
    await t.shot('pdf-to-word-text', { ring: [W + ' [data-opt="fonts"]', W + ' [data-opt="lines"]'], ringPad: 4 });
    await L.show(p, W + ' [data-opt="tables"]');
    await t.shot('pdf-to-word-keep', { ring: W + ' [data-opt="headersFooters"]', ringPad: 4 });
    await L.show(p, W + ' [data-opt="pageSize"]');
    await t.shot('pdf-to-word-size', { ring: W + ' [data-opt="pageSize"]', ringPad: 4 });
    await L.show(p, W + ' [data-opt="ocr"]');
    await t.shot('pdf-to-word-scans', { ring: [W + ' [data-opt="ocr"]', W + ' [data-opt="scanPicture"]'], ringPad: 4 });
    await L.show(p, W + ' .pto-pages-seg', 'center');
    await p.evaluate(() => document.querySelector('.pto-work .pto-pages-seg').scrollIntoView({ block: 'start' }));
    await p.click(W + ' .pto-pages-seg [data-v="some"]');
    await p.waitForSelector(W + ' .pto-thumb canvas');
    await t.pause(700);
    await p.click(W + ' .pto-thumb[data-i="1"]');
    await t.pause(500);
    await t.shot('pdf-to-word-pages', { ring: W + ' .pto-pages-seg', ringPad: 4 });
    await L.show(p, W + ' [data-act="pto-go"]', 'center');
    await p.click(W + ' [data-act="pto-preview"]');
    await t.pause(6000);
    await t.shot('pdf-to-word-preview', {});
    await p.keyboard.press('Escape');
    await t.pause(600);
    if (await p.locator('.pto-preview, [role=dialog]').first().isVisible().catch(() => false)) await p.keyboard.press('Escape');
    p.on('download', () => {});
    await L.show(p, W + ' [data-act="pto-go"]', 'center');
    await p.click(W + ' [data-act="pto-go"]');
    await p.waitForSelector('.pto-result strong', { timeout: 90000 });
    await t.pause(700);
    await L.show(p, '.pto-result', 'center');
    await t.shot('pdf-to-word-done', { ring: '.pto-result', ringPad: 4 });
  }
};

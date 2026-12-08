/* PDF to Excel in the PDF Studio: format, sheets, values, more options, scans, result. */
'use strict';
const L = require('./_lib');
const W = '.ps-pane[data-pane="export-office"] .pto-work';
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.studio(p, base, t, '/pdf-studio/?panel=export-office&job=excel', L.FX(t, 'pdf-to-office/report.pdf'), '.pto-work[data-job="excel"]');
    await L.noOffer(p);
    await t.shot('pdf-to-excel-open', { ring: '.pto-tabs', ringPad: 4 });
    await p.evaluate(() => document.querySelectorAll('.pto-work details').forEach((d) => { d.open = true; }));
    await L.show(p, W + ' [data-opt="format"]');
    await t.shot('pdf-to-excel-format', { ring: [W + ' [data-opt="format"]', W + ' [data-opt="sheets"]'], ringPad: 4 });
    await L.show(p, W + ' [data-opt="typed"]');
    await t.shot('pdf-to-excel-values', { ring: [W + ' [data-opt="numberStyle"]', W + ' [data-opt="dateOrder"]'], ringPad: 4 });
    await L.show(p, W + ' [data-opt="textOutside"]');
    await t.shot('pdf-to-excel-more', { ring: [W + ' [data-opt="freeze"]', W + ' [data-opt="joinPages"]'], ringPad: 4 });
    await L.show(p, W + ' [data-opt="ocr"]');
    await t.shot('pdf-to-excel-scans', { ring: W + ' [data-opt="ocr"]', ringPad: 4 });
    /* tables are on page 2; the scan on page 4 stays out of this run */
    await L.show(p, W + ' .pto-pages-seg');
    await p.click(W + ' .pto-pages-seg [data-v="some"]');
    await p.waitForSelector(W + ' .pto-thumb canvas');
    await p.fill(W + ' .pto-range', '1-3');
    await t.pause(500);
    p.on('download', () => {});
    await L.show(p, W + ' [data-act="pto-go"]', 'center');
    await p.click(W + ' [data-act="pto-go"]');
    await p.waitForSelector('.pto-result strong', { timeout: 90000 });
    await t.pause(700);
    await L.show(p, '.pto-result', 'center');
    await t.shot('pdf-to-excel-done', { ring: '.pto-result', ringPad: 4 });
  }
};

/* PDF to PowerPoint in the PDF Studio: the slide kinds, slide size, more options, result. */
'use strict';
const L = require('./_lib');
const W = '.ps-pane[data-pane="export-office"] .pto-work';
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.studio(p, base, t, '/pdf-studio/?panel=export-office&job=ppt', L.FX(t, 'pdf-to-office/report.pdf'), '.pto-work[data-job="ppt"]');
    await L.noOffer(p);
    await t.shot('pdf-to-powerpoint-open', { ring: '.pto-tabs', ringPad: 4 });
    await p.evaluate(() => document.querySelectorAll('.pto-work details').forEach((d) => { d.open = true; }));
    await L.show(p, W + ' [data-opt="slides"]');
    await t.shot('pdf-to-powerpoint-slides', { ring: W + ' [data-opt="slides"]', ringPad: 4 });
    await L.show(p, W + ' [data-opt="slideSize"]');
    await t.shot('pdf-to-powerpoint-size', { ring: W + ' [data-opt="slideSize"]', ringPad: 4 });
    await L.show(p, W + ' [data-opt="boxes"]');
    await t.shot('pdf-to-powerpoint-more', { ring: [W + ' [data-opt="boxes"]', W + ' [data-opt="notes"]', W + ' [data-opt="bgQuality"]'], ringPad: 4 });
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
    await t.shot('pdf-to-powerpoint-done', { ring: '.pto-result', ringPad: 4 });
  }
};

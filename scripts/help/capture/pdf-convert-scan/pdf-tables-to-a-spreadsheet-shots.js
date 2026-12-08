/* PDF tables to a spreadsheet: the Docs panel, the tables job, a table found, a column fixed, Excel and CSV. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await p.goto(base + '/pdf-studio/?panel=docs', { waitUntil: 'networkidle' });
    await p.waitForFunction(() => window.PS && document.body.classList.contains('ps-ready'));
    await t.pause(1500);
    await t.shot('tables-open', { ring: '[data-job="tables"]', ringPad: 5 });
    await p.click('[data-job="tables"]');
    await t.pause(900);
    await t.shot('tables-job', { ring: '[data-act="choose-pdf"]', ringPad: 5 });
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('[data-act="choose-pdf"]')]);
    await fc.setFiles(L.FX(t, 'pdf-docs/tables-borderless.pdf'));
    await p.waitForFunction(() => !document.querySelector('[data-act="find-page"]').disabled, null, { timeout: 40000 });
    await t.pause(1500);
    await t.shot('tables-choose', { ring: '[data-act="find-page"]', ringPad: 5 });
    await p.click('[data-act="find-page"]');
    await p.waitForSelector('.pd-grid');
    await t.pause(1200);
    await t.shot('tables-found', {});
    await t.shot('tables-grid', { el: '.pd-grid', pad: 14 });
    await p.click('[data-merge="0"]');
    await t.pause(600);
    await t.shot('tables-merge', { ring: ['[data-split="0"]'], ringPad: 4 });
    await p.click('[data-split="0"]');
    await t.pause(500);
    await t.shot('tables-save', { ring: ['[data-act="xlsx"]', '[data-act="csv"]'], ringPad: 5 });
  }
};

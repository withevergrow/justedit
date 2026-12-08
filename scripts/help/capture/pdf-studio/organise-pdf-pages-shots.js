/* Organise pages pictures: the Pages panel, the Organize grid, rotate, move, delete, insert a blank page. */
'use strict';
const L = require('./_lib');
const act = (p, n) => p.locator('#ps-panel-body').getByRole('button', { name: n, exact: true }).first();

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, base);
    await p.evaluate(async () => {
      await LE.pdf.ready();
      const files = [];
      for (const n of ['tenancy-agreement', 'invoice', 'offer-letter']) files.push(new File([await (await fetch('/assets/samples/pdf/' + n + '.pdf')).arrayBuffer()], n + '.pdf', { type: 'application/pdf' }));
      await PS.addFiles(files);
    });
    await p.waitForFunction(() => PS.S.pages.length >= 4, null, { timeout: 40000 });
    await t.pause(2500);
    await L.noHint(p);
    await p.mouse.move(700, 790);
    await t.shot('pages-panel', { ring: '#ps-panel', ringPad: 2 });

    /* Rotate page 2. */
    await p.locator('#ps-panel-body .ps-thumb, .ps-thumb-list [role="option"]').nth(1).click();
    await t.pause(600);
    await t.shot('pages-select', { ring: ['#ps-panel-body button:has-text("Rotate left")', '#ps-panel-body button:has-text("Rotate right")', '#ps-panel-body button:has-text("Delete")'], ringPad: 3 });
    await act(p, 'Rotate right').click();
    await t.pause(1200);

    /* Organize grid. */
    await act(p, 'Organize').click();
    await p.waitForSelector('#ps-organize:not([hidden])');
    await t.pause(1800);
    await t.shot('pages-grid', { ring: '#ps-organize .ps-org-head', ringPad: 2 });

    /* Insert section. */
    await p.locator('[data-act="close-organize"]').click();
    await t.pause(500);
    const ins = p.locator('#ps-panel-body').getByText('Insert pages').first();
    await ins.evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await t.pause(500);
    await t.shot('pages-insert', { el: '#ps-panel', pad: 4, ring: ins, ringPad: 6 });
  }
};

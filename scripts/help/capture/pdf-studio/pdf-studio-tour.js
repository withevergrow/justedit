/* PDF Studio tour: open a PDF from the start screen, look at each item on the rail, then save. */
'use strict';
const L = require('./_lib');
const path = require('path');

module.exports = {
  kind: 'clip',
  posterAt: 0.93,
  async run(p, base, t) {
    await L.start(p, base);
    await p.mouse.move(640, 700);
    await t.pause(1500);
    t.mark('start');
    await t.pause(700);
    await L.choose(p, t, t.sample.pdf('tenancy-agreement'));
    await t.pause(800);
    for (const id of ['edit', 'sign', 'fill', 'protect', 'convert', 'tools']) await L.rail(p, t, id);
    await L.rail(p, t, 'pages');
    await t.pause(500);
    await t.tap(p.locator('[data-act="save"]'), 22);
    await p.waitForFunction(() => { const g = document.getElementById('ps-progress'); return !g || g.hidden; }, null, { timeout: 30000 }).catch(() => {});
    await t.pause(1700);
    t.mark('end');
  }
};

/* Stamps and icons pictures: the panel, a Paid stamp placed next to the total, the picture kinds. */
'use strict';
const L = require('./_lib');
const tile = (p, n) => p.locator('#ps-panel-body').getByRole('button', { name: n, exact: true }).first();

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.open(p, base, t, t.sample.pdf('invoice'), 'edit');
    await p.mouse.move(700, 790);
    await t.shot('stamps-tile', { ring: tile(p, 'Stamp'), ringPad: 4 });
    await tile(p, 'Stamp').click();
    await t.pause(1500);
    await t.shot('stamps-panel', { ring: ['#ps-panel-body button:has-text("Icons")', '#ps-panel-body button:has-text("Stickers")', '#ps-panel-body button:has-text("Emoji")', '#ps-panel-body button:has-text("Simple")'], ringPad: 3 });
    await p.locator('#ps-panel-body button:has-text("Paid")').locator('visible=true').first().click();
    await t.pause(500);
    await p.mouse.click(930, 560);
    await t.pause(1000);
    await t.shot('stamp-placed');
  }
};

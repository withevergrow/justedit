/* Add text pictures: the tile, typing on the page, the style controls. */
'use strict';
const L = require('./_lib');
const tile = (p, n) => p.locator('#ps-panel-body').getByRole('button', { name: n, exact: true }).first();

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.open(p, base, t, t.sample.pdf('invoice'), 'edit');
    await p.mouse.move(700, 790);
    await t.shot('addtext-tile', { ring: tile(p, 'Add text'), ringPad: 5 });
    await tile(p, 'Add text').click();
    await t.pause(600);
    await p.mouse.click(660, 690);
    await t.pause(700);
    await p.keyboard.type('Paid in full, thank you', { delay: 10 });
    await t.pause(500);
    await t.shot('addtext-typing', { ring: '#ps-ctx', ringPad: 4 });
    await p.keyboard.press('Escape');
    await p.keyboard.press('Escape');
    await t.pause(600);
    await t.shot('addtext-result');
    await tile(p, 'Add text').click();
    await t.pause(500);
    const font = p.locator('#ps-panel-body').getByText('Font', { exact: true }).first();
    await font.evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await t.pause(500);
    await t.shot('addtext-style', { el: '#ps-panel', pad: 4, ring: font, ringPad: 6 });
  }
};

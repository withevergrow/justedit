/* Whiteout pictures: the tile and a line covered with white. */
'use strict';
const L = require('./_lib');
const tile = (p, n) => p.locator('#ps-panel-body').getByRole('button', { name: n, exact: true }).first();

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.open(p, base, t, t.sample.pdf('invoice'), 'edit');
    await p.mouse.move(700, 790);
    await t.shot('whiteout-tile', { ring: tile(p, 'Whiteout'), ringPad: 4 });
    await tile(p, 'Whiteout').click();
    await t.pause(500);
    await p.mouse.move(636, 336);
    await p.mouse.down();
    await p.mouse.move(900, 360, { steps: 12 });
    await p.mouse.up();
    await t.pause(600);
    await t.shot('whiteout-result', { clip: { x: 560, y: 270, width: 700, height: 150 } });
    await p.keyboard.press('Escape');
    await t.pause(400);
    await t.shot('whiteout-after');
  }
};

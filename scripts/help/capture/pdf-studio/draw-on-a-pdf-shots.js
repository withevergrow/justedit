/* Draw pictures: the pen, the width setting and the eraser. */
'use strict';
const L = require('./_lib');
const tile = (p, n) => p.locator('#ps-panel-body').getByRole('button', { name: n, exact: true }).first();

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.open(p, base, t, t.sample.pdf('invoice'), 'edit');
    await p.mouse.move(700, 790);
    await t.shot('draw-tile', { ring: [tile(p, 'Draw'), tile(p, 'Eraser')], ringPad: 4 });
    await tile(p, 'Draw').click();
    await t.pause(500);
    /* An oval around the total. */
    const cx = 1100, cy = 570, rx = 100, ry = 24;
    await p.mouse.move(cx + rx, cy);
    await p.mouse.down();
    for (let a = 0; a <= 2 * Math.PI + 0.2; a += 0.15) await p.mouse.move(cx + rx * Math.cos(a), cy + ry * Math.sin(a), { steps: 2 });
    await p.mouse.up();
    await t.pause(500);
    await t.shot('draw-result', { ring: '#ps-hint', ringPad: 4 });
    const w = p.locator('#ps-panel-body').getByText('Pen width', { exact: true }).first();
    await w.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await t.pause(500);
    await t.shot('draw-width', { el: '#ps-panel', pad: 4, ring: w, ringPad: 6 });
    await p.keyboard.press('Escape');
    await tile(p, 'Eraser').click().catch(async () => { await p.evaluate(() => PS.openPanel('edit')); await tile(p, 'Eraser').click(); });
    await t.pause(500);
    await p.mouse.move(cx - rx - 4, cy);
    await p.mouse.down();
    await p.mouse.move(cx - rx + 14, cy, { steps: 8 });
    await p.mouse.up();
    await t.pause(600);
    await t.shot('eraser-result');
  }
};

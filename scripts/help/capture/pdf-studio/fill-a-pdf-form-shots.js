/* Fill a form pictures: marking a printed form, stamping details, answers and data. */
'use strict';
const L = require('./_lib');
const { openForm } = require('./_lib2');
const tile = (p, n) => p.locator('#ps-panel-body').getByRole('button', { name: n, exact: true }).first();

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await openForm(p, base, false);
    await L.rail(p, t, 'fill', true);
    await L.noHint(p);
    await p.mouse.move(700, 790);
    await t.shot('fill-panel', { ring: '#ps-rail [data-panel="fill"]', ringPad: 3 });
    await t.shot('fill-marks-tiles', { ring: [tile(p, 'Text'), tile(p, 'Check'), tile(p, 'Cross'), tile(p, 'Dot'), tile(p, 'Date'), tile(p, 'Signature')], ringPad: 3 });
    await tile(p, 'Text').click();
    await t.pause(500);
    const pg = await p.locator('.pv-page').first().boundingBox();
    const s = pg.width / 595.28;
    await p.mouse.click(pg.x + 125 * s, pg.y + 128 * s);
    await t.pause(700);
    await p.keyboard.type('Asha Rao', { delay: 8 });
    await p.keyboard.press('Escape');
    await t.pause(500);
    await tile(p, 'Check').click();
    await t.pause(400);
    await p.mouse.click(pg.x + 56 * s, pg.y + 349 * s);
    await t.pause(700);
    await p.keyboard.press('Escape');
    await p.keyboard.press('Escape');
    await t.pause(500);
    await t.shot('fill-marks-placed');

    const det = p.locator('#ps-panel-body').getByRole('button', { name: /Stamp my details/ }).first();
    await det.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await t.pause(400);
    await t.shot('fill-stamp-details', { el: '#ps-panel', pad: 4, ring: det, ringPad: 4 });
    const ans = p.locator('#ps-panel-body').getByText('Answers and data').first();
    await ans.evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await t.pause(400);
    await t.shot('fill-answers', { el: '#ps-panel', pad: 4, ring: ans, ringPad: 6 });
  }
};

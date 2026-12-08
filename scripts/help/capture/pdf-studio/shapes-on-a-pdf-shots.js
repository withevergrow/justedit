/* Shapes pictures: the shape picker, a star dragged out on the page, the Box and Arrow quick tools. */
'use strict';
const L = require('./_lib');
const tile = (p, n) => p.locator('#ps-panel-body').getByRole('button', { name: n, exact: true }).first();

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.open(p, base, t, t.sample.pdf('invoice'), 'edit');
    await p.mouse.move(700, 790);
    await t.shot('shapes-tile', { ring: tile(p, 'Shapes'), ringPad: 4 });
    await tile(p, 'Shapes').click();
    await t.pause(900);
    console.log('  buttons:', await p.evaluate(() => [...document.querySelectorAll('#ps-panel-body button')].slice(0, 16).map((b) => (b.getAttribute('aria-label') || b.title || b.textContent.trim() || b.className)).join(' | ')));
    await t.shot('shapes-panel', { ring: '#ps-panel-body', ringPad: 2 });
    const star = p.locator('#ps-panel-body button[aria-label="Star"], #ps-panel-body button[title="Star"]').first();
    if (await star.count()) await star.click(); else await p.locator('#ps-panel-body button').nth(16).click();
    await t.pause(500);
    await p.mouse.move(700, 520);
    await p.mouse.down();
    await p.mouse.move(790, 600, { steps: 10 });
    await p.mouse.up();
    await t.pause(700);
    await t.shot('shapes-placed');
    await p.keyboard.press('Escape');
    await p.keyboard.press('Escape');
    await t.pause(400);
    await t.shot('shapes-quick', { ring: ['#ps-ctx button:has-text("Box")', '#ps-ctx button:has-text("Arrow")'], ringPad: 4, clip: { x: 540, y: 50, width: 740, height: 60 } });
  }
};

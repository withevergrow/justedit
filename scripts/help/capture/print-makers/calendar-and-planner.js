/* Calendar clip: set the title, mark days, choose a look, make the calendar. */
'use strict';
const M = require('./_m');
module.exports = {
  kind: 'clip',
  posterAt: 0.95,
  async run(p, base, t) {
    await M.open(p, t, 'calendar');
    await p.mouse.move(900, 600);
    await t.pause(800);
    t.mark('start');
    await p.locator(M.key('title') + ' input').fill('');
    await t.type(M.key('title') + ' input', 'Maple Street Bakery', 60);
    await t.pause(800);
    await M.reveal(p, '.mk-stylebox', 30);
    await M.settle(p, 8);
    await t.tap(M.style(p, 'Noir'), 14);
    await t.pause(1500);
    await t.tap(p.locator('.mk-make'), 14);
    await p.waitForFunction(() => !window.LEStudioMakers.form() && window.LEStudio.scene.toJSON().maker, null, { timeout: 40000 });
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await p.mouse.move(1000, 640, { steps: 10 });
    await t.pause(1800);
    t.mark('end');
  }
};

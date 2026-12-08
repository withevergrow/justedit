/* Movie poster clip: type the title and tagline, pick a look, make the poster. */
'use strict';
const M = require('./_m');

module.exports = {
  kind: 'clip',
  posterAt: 0.95,
  async run(p, base, t) {
    await M.open(p, t, 'movieposter');
    await p.mouse.move(900, 600);
    await t.pause(800);
    t.mark('start');
    await p.locator(M.key('title') + ' input').fill('');
    await t.type(M.key('title') + ' input', 'The Last Loaf', 70);
    await t.pause(400);
    await p.locator(M.key('tagline') + ' input').fill('');
    await t.type(M.key('tagline') + ' input', 'One bakery. One night. No bread left.', 40);
    await t.pause(800);
    await M.reveal(p, '.mk-stylebox', 30);
    await M.settle(p, 8);
    await t.tap(M.style(p, 'Festival noir'), 14);
    await t.pause(1500);
    await t.tap(p.locator('.mk-make'), 14);
    await p.waitForFunction(() => !window.LEStudioMakers.form() && window.LEStudio.scene.toJSON().maker, null, { timeout: 40000 });
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await p.mouse.move(1000, 640, { steps: 10 });
    await t.pause(1800);
    t.mark('end');
  }
};

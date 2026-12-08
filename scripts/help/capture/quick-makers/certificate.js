/* Certificate maker: the form is typed into, a look is chosen, Make it puts the certificate on the page. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'clip',
  posterAt: 0.95,
  async run(p, base, t) {
    await L.open(p, t, 'certificate');
    await p.mouse.move(900, 600);
    await t.pause(800);
    t.mark('start');
    await t.pause(500);
    await p.locator('.mk-field[data-key="name"] input').fill('');
    await t.type('.mk-field[data-key="name"] input', 'Asha Rao', 80);
    await t.pause(500);
    await p.locator('.mk-field[data-key="reason"] textarea').fill('');
    await t.type('.mk-field[data-key="reason"] textarea', 'for finishing the baking course', 45);
    await t.pause(500);
    await p.locator('.mk-field[data-key="issuer"] input').fill('');
    await t.type('.mk-field[data-key="issuer"] input', 'Maple Street Bakery', 55);
    await t.pause(900);
    await L.reveal(p, '.mk-stylebox', 30);
    await L.settle(p, 8);
    await t.pause(500);
    await t.tap(L.style(p, 'Noir and gilt'), 14);
    await t.pause(1500);
    await t.tap(p.locator('.mk-make'), 14);
    await p.waitForFunction(() => !window.LEStudioMakers.form() && window.LEStudio.scene.toJSON().maker, null, { timeout: 40000 });
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await p.mouse.move(1000, 640, { steps: 10 });
    await t.pause(1800);
    t.mark('end');
  }
};

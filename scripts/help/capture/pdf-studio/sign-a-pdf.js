/* Sign: type a name as a signature, place it on an offer letter, add the date. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'clip',
  posterAt: 0.92,
  async run(p, base, t) {
    await L.start(p, base);
    await L.choose(p, t, t.sample.pdf('offer-letter'));
    await p.mouse.move(640, 650);
    await t.pause(900);
    t.mark('start');
    await L.rail(p, t, 'sign');
    await t.tap(p.locator('.ps-pane[data-pane="sign"] .ps-tab').filter({ hasText: 'Type' }), 14);
    await t.pause(500);
    await t.type(p.locator('.ps-pane[data-pane="sign"] input[type=text]').first(), 'Asha Rao', 90);
    await t.pause(900);
    await t.tap(p.locator('.ps-place'), 16);
    await t.pause(600);
    await t.to({ x: 760, y: 610 }, 18);
    await t.pause(500);
    await p.mouse.click(760, 610);
    await t.pause(1400);
    const dateBtn = p.locator('.ps-pane[data-pane="sign"] button').filter({ hasText: /^\s*Date\s*$/ }).first();
    await dateBtn.evaluate((e) => e.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    await t.pause(700);
    await t.tap(dateBtn, 16);
    await t.pause(500);
    await t.to({ x: 930, y: 690 }, 16);
    await p.mouse.click(930, 690);
    await t.pause(1200);
    await p.keyboard.press('Escape');
    await p.mouse.move(1000, 400, { steps: 10 });
    await t.pause(1400);
    t.mark('end');
  }
};

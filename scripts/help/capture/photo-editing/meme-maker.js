/* Meme maker: top and bottom captions typed in, then added to the photo. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'clip',
  posterAt: 0.92,
  async run(p, base, t) {
    await L.start(p, t, '/assets/photos/collage/people-07.jpg');
    await t.panel('apps', { app: 'meme' });
    await p.mouse.move(1100, 720);
    await t.pause(1400);
    t.mark('start');
    await t.pause(400);
    const ins = p.locator('#sx-panel-body input.sx-input');
    await t.tap(ins.nth(0), 14);
    await t.pause(600);
    await ins.nth(0).focus();
    await p.keyboard.press('Control+A');
    await p.keyboard.type('WHEN THE PHOTO SHOOT', { delay: 50 });
    await t.tap(ins.nth(1), 14);
    await p.keyboard.press('Control+A');
    await p.keyboard.type('FINALLY STARTS', { delay: 50 });
    await t.pause(500);
    await t.tap(p.getByRole('button', { name: 'Add meme captions' }), 16);
    await t.pause(1300);
    await p.mouse.move(1150, 740, { steps: 12 });
    await t.pause(1200);
    t.mark('end');
  }
};

/* Find pictures: the Find button, the find bar with a match count. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.open(p, base, t, t.sample.pdf('tenancy-agreement'), 'pages');
    await L.noHint(p);
    await p.mouse.move(700, 790);
    await t.shot('find-button', { ring: '[data-act="find"]', ringPad: 5, clip: { x: 640, y: 0, width: 640, height: 60 } });
    await p.locator('[data-act="find"]').click();
    await p.waitForSelector('#ps-find:not([hidden])');
    await p.locator('#ps-find-input').type('deposit', { delay: 40 });
    await p.keyboard.press('Enter');
    await t.pause(1200);
    await t.shot('find-bar', { ring: '#ps-find', ringPad: 4 });
  }
};

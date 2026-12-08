/* Save options pictures: the panel from top to bottom. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.open(p, base, t, t.sample.pdf('tenancy-agreement'), 'pages');
    await L.noHint(p);
    await p.evaluate(() => PS.openPanel('export'));
    await t.pause(1200);
    await p.mouse.move(700, 790);
    await t.shot('save-panel', { ring: '#ps-panel', ringPad: 2 });
    const body = p.locator('#ps-panel-body');
    console.log('  panel:', (await body.innerText()).replace(/\n+/g, ' | ').slice(0, 1500));
    const imgs = body.getByText('Pages as images').first();
    await imgs.evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await t.pause(500);
    await t.shot('save-images', { el: '#ps-panel', pad: 4, ring: imgs, ringPad: 6 });
    await body.evaluate((e) => { e.scrollTop += 520; });
    await t.pause(500);
    await t.shot('save-more', { el: '#ps-panel', pad: 4 });
  }
};

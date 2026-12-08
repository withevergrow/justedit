/* Image pictures: the tile and a photo placed on a page. */
'use strict';
const L = require('./_lib');
const tile = (p, n) => p.locator('#ps-panel-body').getByRole('button', { name: n, exact: true }).first();

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.open(p, base, t, t.sample.pdf('invoice'), 'edit');
    await p.mouse.move(700, 790);
    await t.shot('image-tile', { ring: tile(p, 'Image'), ringPad: 4 });
    const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 15000 }), tile(p, 'Image').click()]);
    await fc.setFiles(t.sample.file('assets/photos/collage/garden-05.jpg'));
    await t.pause(1500);
    console.log('  tool after choosing:', await p.evaluate(() => PS.S.tool + ' | ' + ((document.getElementById('ps-hint') || {}).textContent || '')));
    await t.shot('image-chosen');
    await p.mouse.click(700, 505);
    await t.pause(1200);
    await t.shot('image-placed');
  }
};

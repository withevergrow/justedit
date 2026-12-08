/* Meme maker: the panel with its two caption boxes, the captions added, and the caption styled as text. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, t, '/assets/photos/collage/garden-05.jpg');
    await L.selectPhoto(p);
    await t.panel('apps');
    await t.pause(900);
    const memeRow = p.locator('#sx-panel-body').getByText('Meme', { exact: true }).first();
    await memeRow.scrollIntoViewIfNeeded();
    await t.pause(500);
    await t.shot('meme-apps', { ring: memeRow });
    await t.panel('apps', { app: 'meme' });
    await t.pause(700);
    const ins = p.locator('#sx-panel-body input.sx-input');
    await ins.nth(0).fill('WHEN THE PHOTO SHOOT');
    await ins.nth(1).fill('FINALLY STARTS');
    await p.mouse.move(1150, 740);
    await t.shot('meme-panel', { ring: [ins.nth(0), ins.nth(1)] });
    await p.getByRole('button', { name: 'Add meme captions' }).click();
    await t.pause(1400);
    await p.mouse.move(1150, 740);
    await t.shot('meme-added');
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await t.pause(500);
    await t.shot('meme-result');
  }
};

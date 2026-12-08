/* Shared by the product cut-out clip and pictures. */
'use strict';
const PHOTO = 'assets/photos/stock/campaign-snacks/campaign-snacks-02-full.jpg';
async function openPhoto(p, t, move) {
  const tile = p.locator('button:visible, a:visible', { hasText: /Open a photo/ }).first();
  if (move) { await t.to(tile, 18); await t.pause(250); }
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), tile.click()]);
  await fc.setFiles(t.sample.file(PHOTO));
  await p.waitForFunction(() => window.LEStudio.scene.layers().length >= 1, null, { timeout: 20000 });
  await t.pause(1500);
}
/* Loads the cut-out model once and undoes, so the recorded tap is quick. */
async function warm(p) {
  await p.evaluate(() => LE.modules.needAll(['cutout']));
  await p.evaluate(async () => {
    const c = window.LEStudio, l = c.scene.layers().find((x) => x.type === 'image');
    c.scene.select([l.id]);
    const r = await window.LEStudioCutout.run(null, { quiet: true });
    if (!r) throw new Error('warm-up cut-out failed');
    c.scene.undo();
  });
  await p.evaluate(() => { const c = window.LEStudio; c.scene.select([c.scene.layers().find((x) => x.type === 'image').id]); });
}
const done = (p) => p.waitForFunction(() => { const l = window.LEStudio.scene.layers().find((x) => x.type === 'image'); return l && l.cutout && l.cutout.enabled; }, null, { timeout: 60000 });
module.exports = { PHOTO, openPhoto, warm, done };

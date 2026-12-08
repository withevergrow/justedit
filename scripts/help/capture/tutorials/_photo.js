/* Steps shared by the edit-a-photo clip and pictures. */
'use strict';
const PHOTO = 'assets/photos/collage/people-08.jpg';
const slider = (p, label) => p.locator('#sx-panel-body input[type=range][aria-label="' + label + '"]:visible').first();
async function openPhoto(p, t, move) {
  const tile = p.locator('button:visible, a:visible', { hasText: /Open a photo/ }).first();
  if (move) await t.to(tile, 18), await t.pause(250);
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), tile.click()]);
  await fc.setFiles(t.sample.file(PHOTO));
  await p.waitForFunction(() => window.LEStudio.scene.layers().length >= 1, null, { timeout: 20000 });
  await t.pause(1500);
}
module.exports = { PHOTO, slider, openPhoto };

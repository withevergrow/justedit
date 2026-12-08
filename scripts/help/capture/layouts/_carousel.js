/* Shared: a portrait photo design ready to become a carousel. */
'use strict';
const S = require('./_studio.js');

async function portraitPhoto(p, t) {
  await S.photoDesign(p, t, 'travel-07');
  await p.evaluate(() => window.LEStudio.size.apply(1080, 1350, 'Instagram portrait'));
  await t.pause(1500);
  await p.evaluate(() => { window.LEStudio.scene.select([]); window.LEStudio.cmd('fit'); });
  await t.pause(600);
}
module.exports = { portraitPhoto };

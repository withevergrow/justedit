/* Shrink and convert photos: compress, resize to a square, save as JPG, each step fed with the last download. */
'use strict';
const S = require('./_small.js');
module.exports = {
  kind: 'clip',
  posterAt: 0.9,
  async run(p, base, t) {
    await S.IC.open(p, base, 'image-compressor');
    await p.mouse.move(900, 700);
    await t.pause(1000);
    t.mark('start');
    await t.pause(300);
    await S.addFile(p, t, t.sample.file(S.START), false);
    await t.tap(p.locator('button.tl-chip:has-text("Balanced")'), 16);
    await t.pause(900);
    const small = await S.save(p, async () => { await t.tap(S.dlBtn(p), 16); }, 'small');
    await t.pause(500);
    await S.IC.open(p, base, 'image-resizer');
    await S.addFile(p, t, small, false);
    await t.tap(p.locator('#mode [data-v="pct"]').first(), 14); await t.pause(700);
    await t.tap(p.locator('#pctq [data-v="50"]').first(), 12); await t.pause(1200);
    const sq = await S.save(p, async () => { await t.tap(S.dlBtn(p), 16); }, 'square');
    await t.pause(500);
    await S.IC.open(p, base, 'image-converter');
    await S.addFile(p, t, sq, false);
    await t.tap(p.locator('[data-v="image/jpeg"]').first(), 16); await t.pause(1200);
    await S.save(p, async () => { await t.tap(S.dlBtn(p), 16); }, 'final');
    await t.pause(1200);
    t.mark('end');
  }
};

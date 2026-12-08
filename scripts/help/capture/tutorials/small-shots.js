'use strict';
const S = require('./_small.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await S.IC.open(p, base, 'image-compressor');
    await t.shot('small-compress-open', { ring: p.locator('#tool button:has-text("Choose")').first(), ringPad: 8 });
    await S.addFile(p, t, t.sample.file(S.START), true);
    await S.IC.scroll(p, 84);
    await p.locator('button.tl-chip:has-text("Balanced")').click();
    await t.pause(900);
    await t.shot('small-compress-result', { ring: ['button.tl-chip:has-text("Balanced")', S.dlBtn(p)], ringPad: 6 });
    const small = await S.save(p, () => S.dlBtn(p).click(), 'small');
    await S.IC.open(p, base, 'image-resizer');
    await S.addFile(p, t, small, true);
    await S.IC.scroll(p, 84);
    await p.locator('#mode [data-v="pct"]').first().click(); await t.pause(500);
    await p.locator('#pctq [data-v="50"]').first().click(); await t.pause(1000);
    await t.shot('small-resize', { ring: ['#mode', '#pctq', S.dlBtn(p)], ringPad: 6 });
    const sq = await S.save(p, () => S.dlBtn(p).click(), 'square');
    await S.IC.open(p, base, 'image-converter');
    await S.addFile(p, t, sq, true);
    await S.IC.scroll(p, 84);
    await p.locator('[data-v="image/jpeg"]').first().click(); await t.pause(1200);
    await t.shot('small-convert', { ring: ['[data-v="image/jpeg"]', S.dlBtn(p)], ringPad: 6 });
  }
};

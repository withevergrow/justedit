/* Measures character advance widths (in ems) of the display faces the campaign templates use, with the studio's own font
   files in headless Chromium, and writes scripts/design-templates/_widths.json. The template builder uses the table to size
   stacked, fit-to-width headlines (layer.tfx.stack) and badges exactly, without a browser at build time.
   Run: node scripts/measure-template-fonts.js */
'use strict';
const fs = require('fs');
const path = require('path');
const h = require('../tests/lib/harness');

const FACES = [['Anton', 400], ['Bebas Neue', 400], ['League Gothic', 400], ['Oswald', 700], ['Archivo Black', 400], ['Inter Tight', 800], ['Inter Tight', 900], ['Inter Tight', 600],
  ['Inter', 800], ['Inter', 900], ['Shrikhand', 400], ['Fraunces', 900], ['Fraunces', 600], ['Barlow Condensed', 700], ['Bricolage Grotesque', 800], ['Unbounded', 800],
  ['Titan One', 400], ['Righteous', 400], ['Bodoni Moda', 900], ['Young Serif', 400], ['Syne', 800], ['Space Grotesk', 700]];
const CHARS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,!?\'’&%$£€+-—/:#@()';

(async () => {
  const { server, base } = await h.serve();
  const browser = await h.chromium.launch();
  try {
    const page = await h.open(browser, base, '/studio/', 'desktop');
    await page.waitForFunction(() => window.LE && window.LE.modules);
    await page.evaluate(() => window.LE.modules.need(['fontlib']));
    const out = await page.evaluate(async ([faces, chars]) => {
      const res = {};
      const cv = document.createElement('canvas').getContext('2d');
      for (const [fam, wt] of faces) {
        await window.LE.fonts.load(fam, wt, false);
        await document.fonts.ready;
        cv.font = 'normal ' + wt + ' 1000px ' + window.LE.fonts.css(fam);
        const t = {};
        for (const ch of chars) t[ch] = Math.round(cv.measureText(ch).width) / 1000;
        res[fam + ' ' + wt] = t;
      }
      return res;
    }, [FACES, CHARS]);
    fs.writeFileSync(path.join(__dirname, 'design-templates', '_widths.json'), JSON.stringify(out) + '\n');
    console.log('measured ' + Object.keys(out).length + ' faces');
  } finally { await browser.close(); server.close(); }
})();

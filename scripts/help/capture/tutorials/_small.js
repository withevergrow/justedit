/* Steps shared by the shrink-and-convert clip and pictures: three tool pages in a row, each fed with the last download. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const IC = require('../image-tools/_common.js');
const dir = () => { const d = path.join(os.tmpdir(), 'le-help-tut-img'); fs.mkdirSync(d, { recursive: true }); return d; };
const START = 'assets/photos/stock/food/food-002-full.jpg';
const dlBtn = (p) => p.locator('#dl-all:visible, #dl:visible').first();
async function addFile(p, t, f, quick) {
  const btn = p.locator('#tool button:has-text("Choose")').first();
  if (quick) { await p.locator('main input[type=file]').first().setInputFiles(f); }
  else { await t.to(btn, 18); await t.pause(200); const [fc] = await Promise.all([p.waitForEvent('filechooser'), btn.click()]); await fc.setFiles(f); }
  await t.pause(1800);
}
async function save(p, trigger, name) {
  const [d] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), trigger()]);
  const f = path.join(dir(), name + path.extname(d.suggestedFilename()));
  await d.saveAs(f);
  return f;
}
module.exports = { IC, START, dlBtn, addFile, save };

/* Steps shared by the combine-and-shrink clip and pictures. `quick` = no visible pointer. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('./_pdfs.js');

const saved = () => path.join(os.tmpdir(), 'le-help-tut');
async function files() { fs.mkdirSync(saved(), { recursive: true }); return P.build(); }
async function openMerge(p, base) {
  await p.goto(base + '/merge-pdf/', { waitUntil: 'networkidle' });
  await p.waitForTimeout(900);
  await p.evaluate(() => { const t = document.querySelector('#tool'); if (t) window.scrollTo(0, t.getBoundingClientRect().top + scrollY - 84); });
  await p.waitForTimeout(500);
}
async function chooseOnPage(p, t, list, quick) {
  const btn = p.locator('main button:has-text("Choose PDFs")').first();
  if (quick) { await p.locator('main input[type=file]').first().setInputFiles(list); }
  else { await t.to(btn, 18); await t.pause(200); const [fc] = await Promise.all([p.waitForEvent('filechooser'), btn.click()]); await fc.setFiles(list); }
  await t.pause(1800);
}
async function save(p, trigger, name) {
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), trigger()]);
  const f = path.join(saved(), name);
  await dl.saveAs(f);
  return f;
}
async function openJob(p, base, job) {
  await p.goto(base + '/pdf-studio/?panel=bulk&job=' + job, { waitUntil: 'networkidle' });
  await p.waitForSelector('.pb-work:not([hidden]) .pb-source .btn:not(.btn-ghost)', { timeout: 40000 });
  await p.waitForTimeout(900);
}
async function chooseInJob(p, t, f, quick) {
  const btn = p.locator('.pb-work:not([hidden]) .pb-source .btn:not(.btn-ghost)').first();
  if (!quick) { await t.to(btn, 18); await t.pause(200); }
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), btn.click()]);
  await fc.setFiles(f);
  await t.pause(900);
}
module.exports = { files, openMerge, chooseOnPage, save, openJob, chooseInJob, saved };

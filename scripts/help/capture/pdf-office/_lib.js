/* Shared steps for the PDF office captures. Files starting with "_" are not captures. */
'use strict';
const path = require('path');
const L = require('../pdf-studio/_lib');

const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const fx = (n) => path.join(ROOT, 'tests', 'fixtures', 'pdf-office', n);
const bulk = (n) => path.join(ROOT, 'tests', 'fixtures', 'pdf-bulk', n);

/* Opens the PDF Studio straight on a job (the same address the feature page uses) and waits for the workbench. */
async function job(p, base, query) {
  await L.start(p, base, '/pdf-studio/?' + query);
  await p.waitForSelector('.po-work:not([hidden]), .pb-work:not([hidden])', { timeout: 40000 }).catch(() => {});
  await p.waitForTimeout(1200);
}

/* Clicks a button that opens a file chooser and gives it files. */
async function pick(p, t, target, files, move) {
  const loc = typeof target === 'string' ? p.locator(target).first() : target;
  if (move !== false) { await t.to(loc, 16); await t.pause(300); }
  const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 15000 }), loc.click()]);
  await fc.setFiles(files);
  await t.pause(900);
}

/* Scrolls the workbench body (or any scroll box) to a position. */
function scrollBody(p, top, sel) {
  return p.evaluate(([y, s]) => { const e = document.querySelector(s || '.po-body'); if (e) e.scrollTop = y; }, [top, sel || null]);
}

module.exports = Object.assign({}, L, { ROOT, fx, bulk, job, pick, scrollBody });

/* The Choose button inside the nth file box of a workbench (0 based). */
module.exports.chooseBtn = (p, n) => p.locator('.po-pick').nth(n).locator('.po-pick-acts .btn').first();

/* Bulk (mail-merge) helpers. */
module.exports.mergeTemplate = (p, t, file, move) => module.exports.pick(p, t, '.pb-work .pb-source .btn:not(.btn-ghost)', file || module.exports.bulk('placeholder-template.pdf'), move);
module.exports.mergeSheet = (p, t, file, move) => module.exports.pick(p, t, p.getByRole('button', { name: 'Choose a spreadsheet' }), file || module.exports.bulk('data.csv'), move);
module.exports.into = (p, sel, block) => p.evaluate(([s, b]) => { const e = document.querySelector(s); if (e) e.scrollIntoView({ block: b || 'start' }); }, [sel, block]);

/* Opens an Office job from the Tools panel of the studio, the way a person does. */
module.exports.fromTools = async (p, t, name, quick) => {
  const e = p.getByRole('button', { name });
  if (!(await e.count())) await module.exports.rail(p, t, 'tools', true);
  await e.scrollIntoViewIfNeeded();
  await t.pause(300);
  if (quick === false) return e;
  await e.click();
  await p.waitForSelector('.po-work:not([hidden])');
  await t.pause(1000);
  return e;
};

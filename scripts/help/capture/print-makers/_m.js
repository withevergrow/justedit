/* Shared steps for the print maker captures (built on the quick maker helpers). */
'use strict';
const L = require('./_lib');

const SHEET = { el: '.mk-sheet', pad: 0 };
const key = (k) => '.mk-field[data-key="' + k + '"]';

/* A picture of the open form (the whole sheet), optionally ringing fields by key. */
async function formShot(p, t, name, keys, extra) {
  await p.mouse.move(40, 780);
  await t.pause(900);
  const o = Object.assign({}, SHEET);
  if (keys && keys.length) { o.ring = keys.map(key); o.ringPad = 4; }
  await t.shot(name, Object.assign(o, extra || {}));
}
/* Sets the rows of a list field. Each row is a string, or an array of strings for a two column list. */
async function setList(p, k, rows) {
  const f = p.locator(key(k)).first();
  await f.scrollIntoViewIfNeeded();
  for (let i = 0; i < rows.length; i++) {
    while ((await f.locator('.mk-row').count()) <= i) { await f.locator('.mk-add').click(); await p.waitForTimeout(150); }
    const cells = Array.isArray(rows[i]) ? rows[i] : [rows[i]];
    for (let c = 0; c < cells.length; c++) await f.locator('.mk-row').nth(i).locator('input').nth(c).fill(cells[c]);
  }
  while ((await f.locator('.mk-row').count()) > rows.length) {
    const n = await f.locator('.mk-row').count();
    await f.locator('.mk-row').nth(n - 1).locator('button').last().click(); await p.waitForTimeout(120);
  }
}
/* Picks one option of a choice field by its visible name (a menu or a row of buttons). */
async function pick(p, k, name) {
  const f = p.locator(key(k)).first();
  await f.scrollIntoViewIfNeeded();
  if (await f.locator('select').count()) { await f.locator('select').first().selectOption({ label: name }); }
  else await f.locator('button, .mk-opt').filter({ hasText: name }).first().click();
  await p.waitForTimeout(300);
}
/* Opens every fold in the form. */
async function folds(p) {
  await p.evaluate(() => document.querySelectorAll('.mk-sheet details').forEach((d) => { d.open = true; }));
  await p.waitForTimeout(400);
}
/* Opens the Download panel from the top bar and picks a file type. */
async function download(p, t, type) {
  await p.evaluate(() => window.LEStudio.scene.select([]));
  await p.locator('#sx-head [data-cmd=export]').click();
  await t.pause(1300);
  if (type) await p.locator('#sx-panel-body .sx-seg button', { hasText: new RegExp('^' + type + '$') }).first().click();
  await p.mouse.move(760, 420);
  await t.pause(900);
}
module.exports = Object.assign({}, L, { SHEET, key, formShot, setList, pick, folds, download });

/* One maker as pictures. cfg: { id, p (picture prefix), formRing, fill(), filledRing, extras: [{ name, do, ring, reveal, gap }],
   look (style name), lookRing, size (a size button name to choose first), made (name of the result picture), after() }. */
async function story(p, t, cfg) {
  await L.open(p, t, cfg.id, cfg.qs);
  await formShot(p, t, cfg.p + '-form', cfg.formRing);
  if (cfg.fill) await cfg.fill();
  await formShot(p, t, cfg.p + '-filled', cfg.filledRing);
  for (const x of (cfg.extras || [])) {
    if (x.do) await x.do();
    if (x.reveal) await L.reveal(p, x.reveal, x.gap == null ? 10 : x.gap);
    await formShot(p, t, cfg.p + '-' + x.name, x.ring);
  }
  if (cfg.look) {
    await L.reveal(p, '.mk-stylebox', 20);
    await L.settle(p, 8);
    await L.style(p, cfg.look).click();
    await formShot(p, t, cfg.p + '-looks', null, { ring: L.style(p, cfg.look), ringPad: 4 });
  }
  await L.reveal(p, '.mk-sizebox', 200);
  if (cfg.size) await p.locator('.mk-sizebox button').filter({ hasText: cfg.size }).first().click();
  await formShot(p, t, cfg.p + '-sizes', null, { ring: '.mk-sizebox', ringPad: 4 });
  await L.make(p, t);
  await t.shot(cfg.p + '-made');
  if (cfg.after) await cfg.after();
}
module.exports.story = story;

/* Download as PDF, then a second picture of the Print and Send to print shop rows. */
async function printRows(p, t, prefix) {
  await download(p, t, 'PDF');
  await t.shot(prefix + '-pdf', { ring: ['#sx-panel-body .sx-seg'], ringPad: 4 });
  const row = (re) => p.locator('#sx-panel-body button:visible').filter({ hasText: re }).first();
  /* Print stays at the foot of the panel; the print shop row is further down, so bring it to the middle. */
  await row(/^\s*Send to print shop/).evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await t.pause(600);
  await t.shot(prefix + '-print', { ring: [row(/^\s*Print/), row(/^\s*Send to print shop/)], ringPad: 4 });
}
module.exports.printRows = printRows;

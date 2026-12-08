/* Shared steps for the social maker captures: open a maker's form, fill fields, scroll, make the design. */
'use strict';

async function open(p, t, id, query) {
  await t.studio('/studio/?make=' + id + (query || ''));
  await p.waitForSelector('.mk-sheet .mk-render', { timeout: 60000 });
  await t.pause(2500);
}
const field = (p, key) => p.locator('.mk-field[data-key="' + key + '"]').first();
/* Scrolls the form column so an element sits `gap` px below its top. */
async function reveal(p, target, gap) {
  const loc = typeof target === 'string' ? p.locator(target).first() : target;
  await loc.evaluate((el, g) => {
    let s = el.parentElement;
    while (s && !(s.scrollHeight > s.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(s).overflowY))) s = s.parentElement;
    if (!s) return;
    const pv = document.querySelector('.mk-preview');
    const stick = pv && getComputedStyle(pv).position === 'sticky' ? pv.getBoundingClientRect().height : 0;
    s.scrollTop += el.getBoundingClientRect().top - s.getBoundingClientRect().top - (g == null ? 12 : g) - stick;
  }, gap);
  await p.waitForTimeout(450);
}
async function openFolds(p) {
  await p.evaluate(() => document.querySelectorAll('details.mk-tier, details.le-fold').forEach((d) => { d.open = true; }));
  await p.waitForTimeout(500);
}
async function fill(p, key, text) {
  const el = field(p, key).locator('input:not([type=checkbox]):not([type=file]):not([type=color]), textarea').first();
  await el.fill(String(text));
  await p.waitForTimeout(150);
}
async function choose(p, key, name) {
  const f = field(p, key);
  const sel = f.locator('select');
  if (await sel.count()) { await sel.first().selectOption({ label: name }); await p.waitForTimeout(250); return; }
  await f.locator('.mk-opt, button').filter({ hasText: name }).first().click();
  await p.waitForTimeout(250);
}
async function listRows(p, key, rows) {
  const f = field(p, key);
  for (let i = 0; i < rows.length; i++) {
    if ((await f.locator('.mk-row').count()) <= i) { await f.locator('.mk-add').click(); await p.waitForTimeout(200); }
    const ins = f.locator('.mk-row').nth(i).locator('input');
    const arr = Array.isArray(rows[i]) ? rows[i] : [rows[i]];
    for (let c = 0; c < arr.length; c++) await ins.nth(c).fill(arr[c]);
  }
  while ((await f.locator('.mk-row').count()) > rows.length) {
    await f.locator('.mk-row').last().locator('.sx-iconbtn').click();
    await p.waitForTimeout(150);
  }
}
async function settle(p, t, n) {
  await p.waitForFunction((k) => document.querySelectorAll('.mk-style-thumb.is-ready').length >= k, n || 3, { timeout: 60000 }).catch(() => {});
  await t.pause(800);
}
async function make(p, t) {
  await p.locator('.mk-make').click();
  await p.waitForSelector('.mk-sheet', { state: 'detached', timeout: 90000 });
  await t.pause(2500);
  await p.evaluate(() => { try { window.LEStudio.scene.select([]); window.LEStudio.cmd('fit'); } catch (e) { /* ignore */ } });
  await t.pause(1500);
}
/* Moves the pointer off the form so no tip is showing. */
async function calm(p) { await p.mouse.move(8, 400); await p.waitForTimeout(500); }
module.exports = { calm, open, field, reveal, openFolds, fill, choose, listRows, settle, make };

/* Adds photos to a photo field through its "From this device" button. */
async function addPhotos(p, key, paths) {
  await field(p, key).locator('.mk-use').click();
  await p.waitForSelector('.mk-picker input[type=file]', { state: 'attached' });
  await p.locator('.mk-picker input[type=file]').setInputFiles(paths);
  await p.waitForSelector('.mk-picker', { state: 'detached', timeout: 30000 });
  await p.waitForTimeout(1200);
}
module.exports.addPhotos = addPhotos;

/* Apps, Quick makers, search: a picture of the gallery with the maker's card ringed. */
async function find(p, t, search, cardText, shotName, narrow) {
  await t.studio('/studio/?new=1080x1080');
  await t.pause(1500);
  await t.panel('apps');
  await p.locator('.sxm-app').filter({ hasText: 'Quick makers' }).first().click();
  await p.waitForSelector('input[placeholder="Search makers"]');
  await t.type('input[placeholder="Search makers"]', search, 40);
  await p.locator('input[placeholder="Search makers"]').fill(search);
  await t.pause(1800);
  await p.mouse.move(700, 700);
  await t.shot(shotName, { ring: ['input[placeholder="Search makers"]', p.locator('.mk-card', { hasText: cardText }).first()] });
  if (narrow) { await p.setViewportSize({ width: 880, height: 900 }); await t.pause(600); }
  await p.locator('.mk-card', { hasText: cardText }).first().click();
  await p.waitForSelector('.mk-sheet .mk-render', { timeout: 60000 });
  await t.pause(3000);
}
module.exports.find = find;

/* The usual set of pictures for a maker at the full window size.
   spec: { id, search, card, fill: async () => {}, ring: [keys], extras: [[shotName, [keys]]], pick: 'style name' } */
async function standard(p, t, spec) {
  const id = spec.id;
  await find(p, t, spec.search, spec.card, id + '-find', spec.narrow);
  await calm(p);
  await t.shot(id + '-form', { ring: spec.formRing.map((k) => (k[0] === '.' ? p.locator(k).first() : field(p, k))) });
  await spec.fill();
  await reveal(p, field(p, spec.ring[0]), 4);
  await t.pause(1500);
  await calm(p);
  await t.shot(id + '-filled', { ring: spec.ring.map((k) => field(p, k)) });
  await reveal(p, '.mk-stylebox', 4);
  await settle(p, t, 4);
  await calm(p);
  await t.shot(id + '-looks', { ring: ['.mk-stylebox'] });
  if (spec.pick) { await p.locator('.mk-style', { hasText: spec.pick }).first().click(); await t.pause(1500); }
  await reveal(p, '.mk-sizebox', 4);
  await calm(p);
  await t.shot(id + '-size', { ring: ['.mk-sizebox'] });
  await openFolds(p);
  for (const [name, keys] of (spec.extras || [])) {
    await reveal(p, field(p, keys[0]), 4);
    await calm(p);
    await t.shot(name, { ring: keys.map((k) => field(p, k)) });
  }
  await make(p, t);
  if (spec.narrow) { await p.setViewportSize({ width: 1280, height: 800 }); await t.pause(900); await p.evaluate(() => window.LEStudio.cmd('fit')); await t.pause(1200); }
  await t.shot(id + '-made', { ring: '.sx-toast-act' });
}
module.exports.standard = standard;

/* Removes every photo in a photo field (the sample ones), one by one. */
async function clearPhotos(p, key) {
  const f = field(p, key);
  while (await f.locator('.mk-ph-x').count()) { await f.locator('.mk-ph-x').first().click(); await p.waitForTimeout(250); }
}
module.exports.clearPhotos = clearPhotos;

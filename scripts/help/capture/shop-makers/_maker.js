/* Shared steps for the shop makers: open a maker's form, fill fields, scroll the form, make the design. */
'use strict';

async function open(p, t, id, qs) {
  await t.studio('/studio/?make=' + id + (qs || ''));
  p.setDefaultTimeout(20000);
  await p.waitForSelector('.mk-sheet .mk-render', { timeout: 60000 });
  await t.pause(2500);
}
/* Scrolls the form column so that an element sits `gap` px below its top. */
async function reveal(p, target, gap) {
  const loc = typeof target === 'string' ? p.locator(target).first() : target;
  await loc.evaluate((el, g) => {
    const f = document.querySelector('.mk-form');
    const r = el.getBoundingClientRect(), b = f.getBoundingClientRect();
    f.scrollTop += r.top - b.top - (g == null ? 8 : g);
  }, gap);
  await loc.evaluate(() => { const b = document.querySelector('.mk-body'); if (b) b.scrollTop = 0; const v = document.querySelector('.mk-preview'); if (v) v.scrollTop = 0; });
  await p.waitForTimeout(350);
}
const field = (p, key) => p.locator('.mk-field[data-key="' + key + '"]').first();
/* Opens the folds so every field is in the page. */
async function openFolds(p) {
  await p.evaluate(() => document.querySelectorAll('details.mk-tier, details.le-fold').forEach((d) => { d.open = true; }));
  await p.waitForTimeout(500);
}
/* Types into a text, long text or number field, replacing the sample. */
async function fill(p, key, text) {
  const el = p.locator('.mk-field[data-key="' + key + '"] input:not([type=checkbox]), .mk-field[data-key="' + key + '"] textarea').first();
  await el.fill(String(text));
  await p.waitForTimeout(150);
}
/* Picks a choice shown as buttons (data-key) by its visible name. */
async function choose(p, key, name) {
  const f = field(p, key);
  const sel = f.locator('select');
  if (await sel.count()) { await sel.first().selectOption({ label: name }); return; }
  await f.locator('.mk-opt, button').filter({ hasText: name }).first().click();
  await p.waitForTimeout(250);
}
/* Rows of a plain list field (a text box per row): sets the rows one by one. */
async function listRows(p, key, rows) {
  const f = field(p, key);
  for (let i = 0; i < rows.length; i++) {
    const inputs = f.locator('.mk-row input');
    if ((await inputs.count()) <= i) { await f.locator('.mk-add').click(); await p.waitForTimeout(200); }
    await f.locator('.mk-row').nth(i).locator('input').first().fill(rows[i]);
  }
}
async function wait(p, t) { await p.waitForFunction(() => document.querySelectorAll('.mk-style-thumb.is-ready').length >= 2, null, { timeout: 60000 }).catch(() => {}); await t.pause(800); }
/* Makes the design, waits for the form to close and the page to show, then fits it in the window. */
async function make(p, t) {
  await p.locator('.mk-make').click();
  await p.waitForSelector('.mk-sheet', { state: 'detached', timeout: 90000 });
  await t.pause(2500);
  await p.evaluate(() => { try { window.LEStudio.scene.select([]); window.LEStudio.cmd('fit'); } catch (e) { /* ignore */ } });
  await t.pause(1500);
}
module.exports = { open, reveal, field, openFolds, fill, choose, listRows, wait, make };

/* One maker, start to finish, as pictures. cfg: { id, qs, steps: [{ name, do, reveal, ring, top, whole }], result: 'name', after }.
   Each step runs `do`, scrolls the form to `reveal` (or to the top with `top`), and takes a picture of the whole window
   (`whole`) or of the maker's sheet, with `ring` around the control. Then Make it and the result picture. */
async function story(p, t, cfg) {
  await open(p, t, cfg.id, cfg.qs);
  for (const s of cfg.steps) {
    if (s.do) await s.do();
    if (s.top) await p.locator('.mk-form').evaluate((f) => { f.scrollTop = 0; });
    if (s.reveal) await reveal(p, s.reveal, s.gap);
    if (s.wait) await wait(p, t);
    await t.pause(s.pause || 900);
    if (s.name) { const o = s.whole ? {} : { el: '.mk-sheet', pad: 0 }; if (s.ring) o.ring = s.ring; await t.shot(s.name, o); }
  }
  if (cfg.result !== false) {
    await make(p, t);
    if (cfg.result) await t.shot(cfg.result, cfg.resultOpts || {});
  }
  if (cfg.after) await cfg.after();
}
module.exports.story = story;

async function toggle(p, key, on) { await field(p, key).locator('input[type=checkbox]').setChecked(!!on); await p.waitForTimeout(250); }
async function size(p, name) { await p.locator('.mk-sizebox button, .mk-sizebox select').first().waitFor(); const sel = p.locator('.mk-sizebox select'); if (await sel.count()) await sel.first().selectOption({ label: name }); else await p.locator('.mk-sizebox button').filter({ hasText: name }).first().click(); await p.waitForTimeout(500); }
async function style(p, name) { const b = p.locator('.mk-style').filter({ hasText: name }).first(); await b.scrollIntoViewIfNeeded(); await b.click({ force: true }); await p.waitForTimeout(900); }
/* Waits until the form's live preview has finished drawing. */
const idle = (p) => p.waitForFunction(() => { const b = document.querySelector('.mk-busy'); return !b || b.hidden; }, null, { timeout: 20000 }).catch(() => {});
Object.assign(module.exports, { toggle, size, style, idle });

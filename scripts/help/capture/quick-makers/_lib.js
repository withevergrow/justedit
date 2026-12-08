/* Shared steps for the quick maker captures. */
'use strict';

/* Opens a maker's form straight from its link (full form unless the capture's init chose the guided one). */
async function open(p, t, id, query) {
  await t.studio('/studio/?make=' + id + (query || ''));
  await p.waitForSelector('.mk-sheet .mk-render', { timeout: 30000 });
  await t.pause(1800);
}
const field = (p, key) => p.locator('.mk-field[data-key="' + key + '"]').first();
/* Types into a text box or text area. The first fill replaces the sample words. */
async function put(p, key, value) {
  const f = field(p, key);
  await f.scrollIntoViewIfNeeded();
  await f.locator('input:not([type=checkbox]):not([type=file]):not([type=color]), textarea').first().fill(value);
}
async function settle(p, n) {
  await p.waitForFunction((k) => document.querySelectorAll('.mk-style-thumb.is-ready').length >= k, n || 6, { timeout: 60000 }).catch(() => {});
  await p.waitForTimeout(600);
}
/* Scrolls the form pane so an element sits `gap` px below the top of the form. */
async function reveal(p, target, gap) {
  const loc = typeof target === 'string' ? p.locator(target).first() : target;
  await loc.evaluate((el, g) => {
    let s = el.parentElement;
    while (s && !(s.scrollHeight > s.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(s).overflowY))) s = s.parentElement;
    if (!s) return;
    s.scrollTop += el.getBoundingClientRect().top - s.getBoundingClientRect().top - (g == null ? 20 : g);
  }, gap);
  await p.waitForTimeout(500);
}
async function make(p, t) {
  await p.locator('.mk-make').click();
  await p.waitForFunction(() => !window.LEStudioMakers.form() && window.LEStudio.scene.toJSON().maker, null, { timeout: 40000 });
  await p.evaluate(() => window.LEStudio.cmd('fit'));
  await t.pause(1500);
}
const style = (p, name) => p.locator('.mk-stylebox').getByRole('button', { name: new RegExp(name) }).first();
const guided = () => { try { localStorage.setItem('le-makers-mode', '{}'); } catch (e) { /* storage blocked */ } };
/* The usual run of pictures for one maker: the form, a filled form, the More details fold, the looks and size, the result.
   cfg: { id, pre, fills: { key: text }, more: [keys shown in More details], style, after(p, t) } */
async function standard(p, t, cfg) {
  const keys = Object.keys(cfg.fills);
  await open(p, t, cfg.id);
  await p.mouse.move(300, 760);
  await t.shot(cfg.pre + '-form', { ring: keys.slice(0, 3).map((k) => '.mk-field[data-key="' + k + '"]'), ringPad: 4 });
  for (const k of keys) await put(p, k, cfg.fills[k]);
  await p.mouse.move(300, 760);
  await t.pause(1200);
  await field(p, keys[0]).evaluate((e) => e.scrollIntoView({ block: 'start' }));
  await reveal(p, field(p, keys[0]), 10);
  await t.shot(cfg.pre + '-filled', { ring: keys.slice(0, 4).map((k) => '.mk-field[data-key="' + k + '"]'), ringPad: 4 });
  await p.locator('details.mk-tier summary').first().click();
  await t.pause(600);
  if (cfg.moreFills) for (const k of Object.keys(cfg.moreFills)) await put(p, k, cfg.moreFills[k]);
  await reveal(p, field(p, cfg.more[0]), 20);
  await t.pause(800);
  await t.shot(cfg.pre + '-more', { ring: cfg.more.map((k) => '.mk-field[data-key="' + k + '"]'), ringPad: 4 });
  for (const x of cfg.extra || []) {
    await reveal(p, field(p, x.keys[0]), 20);
    await t.pause(700);
    await t.shot(cfg.pre + '-' + x.name, { ring: x.keys.map((k) => '.mk-field[data-key="' + k + '"]'), ringPad: 4 });
  }
  await reveal(p, '.mk-stylebox', 30);
  await settle(p, 8);
  await style(p, cfg.style).click();
  await p.mouse.move(300, 760);
  await t.pause(1200);
  await t.shot(cfg.pre + '-looks', { ring: style(p, cfg.style), ringPad: 4 });
  await reveal(p, '.mk-sizebox', 300);
  await t.shot(cfg.pre + '-size', { ring: '.mk-sizebox', ringPad: 4 });
  if (cfg.beforeMake) await cfg.beforeMake(p, t);
  await make(p, t);
  await p.evaluate(() => window.LEStudio.scene.select([]));
  await t.shot(cfg.pre + '-made');
  if (cfg.after) await cfg.after(p, t);
}
module.exports = { standard, open, field, put, settle, reveal, make, style, guided };

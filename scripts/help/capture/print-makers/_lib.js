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
module.exports = { open, field, put, settle, reveal, make, style, guided };

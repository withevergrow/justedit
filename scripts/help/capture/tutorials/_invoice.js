/* Steps shared by the invoice clip and pictures. */
'use strict';
const L = require('../pdf-studio/_lib.js');
const field = (p, path) => p.locator('[data-path="' + path + '"]:visible').first();
const line = (p, key) => p.locator('[data-line="0"][data-key="' + key + '"]:visible').first();
async function scrollTo(p, loc, gap) {
  await loc.evaluate((e, g) => { let s = e.parentElement; while (s && s.scrollHeight <= s.clientHeight + 2) s = s.parentElement; const b = e.getBoundingClientRect(); if (s) { const sb = s.getBoundingClientRect(); s.scrollTo({ top: s.scrollTop + b.top - sb.top - g, behavior: 'smooth' }); } }, gap == null ? 140 : gap);
  await p.waitForTimeout(700);
}
async function openInvoice(p, base, t) {
  await L.start(p, base);
  await t.pause(1000);
}
async function chooseUK(p) {
  await p.locator('select:visible').filter({ has: p.locator('option[value="GB"]') }).first().selectOption('GB');
  await p.waitForTimeout(900);
}
module.exports = { field, line, scrollTo, openInvoice, chooseUK };

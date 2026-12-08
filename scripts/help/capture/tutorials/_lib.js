/* Shared steps for the tutorial captures. Files starting with "_" are not captures. */
'use strict';
const path = require('path');
const noToasts = (p) => p.addStyleTag({ content: '.sx-toast{display:none!important}' });
const deselect = (p) => p.evaluate(() => window.LEStudio.scene.select([]));
const btn = (p, name) => p.locator('button:visible', { hasText: new RegExp('^\s*' + name + '\s*$') }).first();
const sel = (p, type, i) => p.evaluate(([ty, k]) => { const c = window.LEStudio, ls = c.scene.layers().filter((l) => l.type === ty); const l = ls[k || 0]; const r = c.scene.screenRect(l.id); return { x: r.left + r.width / 2, y: r.top + r.height / 2, left: r.left, top: r.top, w: r.width, h: r.height }; }, [type, i]);
/* Opens the templates panel with a search and picks one template. quick = no pointer. */
async function openTemplate(p, t, q, id, quick) {
  await t.studio('/studio/?tool=templates&q=' + encodeURIComponent(q));
  const card = p.locator('#sx-panel-body .tpg-card[data-tpl="' + id + '"]');
  await card.waitFor({ timeout: 30000 });
  await t.pause(800);
  if (quick) await card.click(); else await t.tap(card, 18);
  await p.waitForFunction(() => window.LEStudio.scene.layers().length > 2, null, { timeout: 20000 });
  await t.pause(1200);
}
module.exports = { path, noToasts, deselect, btn, sel, openTemplate };

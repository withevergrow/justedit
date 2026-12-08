/* One design, every size: a template, then Download, Every size, three sizes, one zip. */
'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'clip',
  posterAt: 0.9,
  async run(p, base, t) {
    await t.studio('/studio/?tool=templates&q=retro+weekend');
    const card = p.locator('#sx-panel-body .tpg-card[data-tpl="ig-retro-diner"]');
    await card.waitFor({ timeout: 30000 });
    await p.evaluate(() => { localStorage.setItem('le-studio-export-sizes', JSON.stringify({ ids: [], custom: [], format: 'jpeg' })); });
    await L.noToasts(p);
    await p.mouse.move(700, 600);
    await t.pause(1500);
    t.mark('start');
    await t.pause(500);
    await t.tap(card, 18);
    await p.waitForFunction(() => window.LEStudio.scene.layers().length > 2, null, { timeout: 20000 });
    await t.pause(1500);
    await p.evaluate(() => { const c = window.LEStudio; if (c.closePanel) c.closePanel(); c.scene.select([]); c.cmd('fit'); });
    await t.pause(800);
    await t.tap(p.locator('button:visible:has-text("Download")').first(), 16);
    await t.pause(650);
    await t.tap(p.locator('#sx-panel-body :is(button,[role=tab]):visible:has-text("Every size")').first(), 12);
    await t.pause(650);
    const chip = (n) => p.locator('#sx-panel-body .sxe-size-chip:visible', { hasText: n }).first();
    for (const n of ['Instagram post', 'Instagram portrait', 'Story / Reel']) { await t.tap(chip(n), 11); await t.pause(350); }
    const dy = await p.evaluate(() => { const g = document.querySelector('#sx-panel-body .sxe-thumbs'); return g.getBoundingClientRect().top - 175; });
    await p.mouse.move(250, 450, { steps: 10 });
    const n = Math.max(1, Math.round(dy / 120));
    for (let i = 0; i < n; i++) { await p.mouse.wheel(0, dy / n); await t.pause(45); }
    await p.waitForFunction(() => document.querySelectorAll('#sx-panel-body .sxe-thumb.is-ready').length >= 3, null, { timeout: 20000 });
    await t.pause(900);
    p.on('download', (d) => d.cancel().catch(() => {}));
    await t.tap(p.locator('#sx-panel-body button:visible:has-text("Download zip")').first(), 14);
    await t.pause(1400);
    await p.mouse.move(1215, 430, { steps: 10 });
    await t.pause(500);
    t.mark('end');
  }
};

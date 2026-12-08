/* Every size: one template is exported as a square post, a portrait post and a story in one zip. */
'use strict';
const { tap } = require('./_util');

module.exports = {
  vw: 1280, vh: 800, w: 960, h: 600, phone: { x: 0, y: 0 },
  about: 'Screen recording: from one open design, Download > Every size picks a square post, a portrait post and a story, the three adapted previews appear and they download together as a zip.',
  async run(p, base, mark) {
    await p.goto(base + '/studio/?tool=templates&q=retro+weekend', { waitUntil: 'networkidle' });
    const card = p.locator('#sx-panel-body .tpg-card[data-tpl="ig-retro-diner"]');
    await card.waitFor({ timeout: 30000 });
    await p.waitForTimeout(800);
    await card.click();
    await p.waitForFunction(() => window.LEStudio && window.LEStudio.scene.layers().length > 2, null, { timeout: 20000 });
    /* No sizes chosen yet, so the three picks are what the clip shows. */
    await p.evaluate(() => { localStorage.setItem('le-studio-export-sizes', JSON.stringify({ ids: [], custom: [], format: 'jpeg' })); });
    await p.evaluate(() => { window.LEStudio.closePanel && window.LEStudio.closePanel(); window.LEStudio.scene.select([]); window.LEStudio.cmd('fit'); });
    await p.waitForTimeout(1200);
    await p.mouse.move(1215, 430);
    await p.waitForTimeout(1500);
    mark('start');
    await p.waitForTimeout(1100);
    await tap(p, p.locator('button:visible:has-text("Download")').first(), 16);
    await p.waitForTimeout(650);
    await tap(p, p.locator('#sx-panel-body :is(button,[role=tab]):visible:has-text("Every size")').first(), 12);
    await p.waitForTimeout(650);
    const chip = (n) => p.locator('#sx-panel-body .sxe-size-chip:visible', { hasText: n }).first();
    for (const n of ['Instagram post', 'Instagram portrait', 'Story / Reel']) { await tap(p, chip(n), 11); await p.waitForTimeout(350); }
    await p.waitForTimeout(150);
    /* Scroll the panel down to the Preview grid. */
    const dy = await p.evaluate(() => { const g = document.querySelector('#sx-panel-body .sxe-thumbs'); return g.getBoundingClientRect().top - 175; });
    await p.mouse.move(250, 450, { steps: 10 });
    const n = Math.max(1, Math.round(dy / 120));
    for (let i = 0; i < n; i++) { await p.mouse.wheel(0, dy / n); await p.waitForTimeout(45); }
    await p.waitForFunction(() => document.querySelectorAll('#sx-panel-body .sxe-thumb.is-ready').length >= 3, null, { timeout: 20000 });
    await p.waitForTimeout(800);
    p.on('download', (d) => d.cancel().catch(() => {}));
    await tap(p, p.locator('#sx-panel-body button:visible:has-text("Download zip")').first(), 14);
    await p.waitForTimeout(1300);
    await p.mouse.move(1215, 430, { steps: 10 });
    await p.waitForTimeout(500);
    mark('end');
  }
};

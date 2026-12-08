'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await t.studio('/studio/?tool=templates&q=retro+weekend');
    const card = p.locator('#sx-panel-body .tpg-card[data-tpl="ig-retro-diner"]');
    await card.waitFor({ timeout: 30000 });
    await p.evaluate(() => { localStorage.setItem('le-studio-export-sizes', JSON.stringify({ ids: [], custom: [], format: 'jpeg' })); });
    await L.noToasts(p);
    await t.pause(1200);
    await t.shot('every-size-template', { ring: card });
    await card.click();
    await p.waitForFunction(() => window.LEStudio.scene.layers().length > 2, null, { timeout: 20000 });
    await t.pause(1500);
    await p.evaluate(() => { const c = window.LEStudio; if (c.closePanel) c.closePanel(); c.scene.select([]); c.cmd('fit'); });
    await t.pause(800);
    await t.shot('every-size-design', { ring: 'button:has-text("Download") >> nth=0' });
    await p.locator('button:visible:has-text("Download")').first().click();
    await t.pause(800);
    await p.locator('#sx-panel-body :is(button,[role=tab]):visible:has-text("Every size")').first().click();
    await t.pause(800);
    await p.mouse.move(1215, 430);
    await t.shot('every-size-tab', { ring: '#sx-panel-body .sxe-size-chip >> nth=0' });
    const chip = (n) => p.locator('#sx-panel-body .sxe-size-chip:visible', { hasText: n }).first();
    for (const n of ['Instagram post', 'Instagram portrait', 'Story / Reel']) { await chip(n).click(); await t.pause(300); }
    await t.shot('every-size-chosen', { ring: [chip('Instagram post'), chip('Instagram portrait'), chip('Story / Reel')], ringPad: 3 });
    await p.evaluate(() => { const g = document.querySelector('#sx-panel-body .sxe-thumbs'); const b = document.getElementById('sx-panel-body'); let n = g; while (n && n.scrollHeight <= n.clientHeight + 2) n = n.parentElement; if (n) n.scrollTop += g.getBoundingClientRect().top - 175; });
    await p.waitForFunction(() => document.querySelectorAll('#sx-panel-body .sxe-thumb.is-ready').length >= 3, null, { timeout: 20000 });
    await t.pause(900);
    await t.shot('every-size-zip', { ring: '#sx-panel-body button:has-text("Download zip")' });
  }
};

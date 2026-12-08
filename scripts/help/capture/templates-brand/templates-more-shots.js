'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.blank(p, t);
    await L.templates(p, t);
    await p.locator('#sx-panel-body .tpg-search input').fill('birthday');
    await t.pause(1500);
    await t.shot('templates-blank-link', { ring: '#sx-panel-body .tpg-sec .pk-more.tpg-use' });
    await p.locator('#sx-panel-body .tpg-card[data-tpl]').first().click();
    await p.waitForFunction(() => window.LEStudio.scene.layers().length > 2, null, { timeout: 20000 });
    await t.pause(2500);
    await t.shot('templates-applied', { ring: '.sx-toast' });
    /* edit a line */
    const r = await p.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().filter(x => x.type === 'text' && /turns 40/i.test(x.text || ''))[0]; const s = c.scene.screenRect(l.id); return { x: s.left + s.width / 2, y: s.top + s.height / 2 }; });
    await p.mouse.click(r.x, r.y);
    await t.pause(1500);
    await t.shot('templates-edit');
    /* with content: the choice dialog */
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await L.templates(p, t);
    await p.locator('#sx-panel-body .tpg-search input').fill('birthday');
    await t.pause(1500);
    await p.locator('#sx-panel-body .tpg-card[data-tpl]').nth(1).click();
    await p.waitForSelector('.tpg-ask', { timeout: 10000 });
    await t.pause(1200);
    await t.shot('templates-ask');
    await p.locator('.tpg-ask [data-m="page"]').click();
    await t.pause(2500);
    /* full gallery */
    await p.locator('#sx-panel-body .tpg-search input').fill('');
    await t.pause(800);
    await t.shot('templates-gallery-btn', { ring: '#sx-panel-body .tpg-full' });
    await p.locator('#sx-panel-body .tpg-full').click();
    await p.waitForSelector('.tpgx .tpg-card', { timeout: 20000 });
    await t.pause(2500);
    await t.shot('templates-gallery');
  }
};

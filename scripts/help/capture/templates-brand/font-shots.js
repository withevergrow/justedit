'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.blank(p, t);
    await L.applyTemplate(p, t, 'ig-quote-forest');
    await L.closePanel(p);
    const r = await p.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().filter(x => x.type === 'text' && /Design is/.test(x.text || ''))[0]; const s = c.scene.screenRect(l.id); return { x: s.left + s.width / 2, y: s.top + s.height / 2 }; });
    await p.mouse.click(r.x, r.y);
    await t.pause(1300);
    const fb = p.locator('button').filter({ hasText: 'Cormorant' }).first();
    await p.mouse.move(1100, 760); await t.pause(500);
    await t.shot('font-open', { ring: fb });
    await t.tap(fb);
    await p.waitForSelector('#sx-panel-body .sf-pick', { timeout: 20000 });
    await t.pause(1500);
    await p.mouse.move(1100, 760); await t.pause(500);
    await t.shot('font-current', { ring: '#sx-panel-body .sf-current' });
    /* filters */
    await p.getByPlaceholder('Search 299 fonts').fill('');
    await p.locator('#sx-panel-body select').nth(1).selectOption({ label: 'Elegant' }).catch(async () => { console.log('feel option?', await p.locator('#sx-panel-body select').nth(1).innerText()); });
    await t.pause(1500);
    await p.evaluate(() => { const b = document.getElementById('sx-panel-body'); let n = b; while (n && n.scrollHeight <= n.clientHeight + 2) n = n.parentElement; if (n) n.scrollTop = 300; });
    await t.pause(900);
    await p.mouse.move(1100, 760); await t.pause(500);
    await t.shot('font-filters', { ring: '.sf-filters' });
    /* favourites */
    await p.locator('#sx-panel-body .sf-fav').first().click();
    await t.pause(700);
    await p.mouse.move(1100, 760); await t.pause(500);
    await t.shot('font-favourite', { ring: '#sx-panel-body .sf-fav[aria-pressed="true"]' });
    /* views */
    await p.locator('#sx-panel-body .sf-views button', { hasText: 'Favourites' }).click();
    await t.pause(1000);
    await p.mouse.move(1100, 760); await t.pause(500);
    await t.shot('font-views', { ring: '#sx-panel-body .sf-views' });
    await p.locator('#sx-panel-body .sf-views button', { hasText: 'JustEdit originals' }).click();
    await t.pause(1800);
    await p.mouse.move(1100, 760); await t.pause(500);
    await t.shot('font-originals', { ring: '#sx-panel-body .sf-intents' });
    /* pairing and offline */
    await p.evaluate(() => { const b = document.getElementById('sx-panel-body'); let n = b; while (n && n.scrollHeight <= n.clientHeight + 2) n = n.parentElement; if (n) n.scrollTop = 0; });
    await t.pause(600);
    await p.mouse.move(1100, 760); await t.pause(500);

    await p.locator('#sx-panel-body .sf-views button', { hasText: 'Saved on this device' }).click();
    await t.pause(1500);
    await p.evaluate(() => { const b = document.getElementById('sx-panel-body'); let n = b; while (n && n.scrollHeight <= n.clientHeight + 2) n = n.parentElement; if (n) n.scrollTop = 330; });
    await t.pause(800);
    await p.mouse.move(1100, 760); await t.pause(500);
    await t.shot('font-save', { ring: '.sf-save' });
  }
};

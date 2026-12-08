/* Font library: select text, open the font list, search, preview by hovering, pick one. */
'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'clip',
  posterAt: 0.92,
  async run(p, base, t) {
    await L.blank(p, t);
    await L.applyTemplate(p, t, 'ig-quote-forest');
    await L.closePanel(p);
    await p.mouse.move(900, 600);
    await t.pause(900);
    const r = await p.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().filter(x => x.type === 'text' && /Design is/.test(x.text || ''))[0]; const s = c.scene.screenRect(l.id); return { x: s.left + s.width / 2, y: s.top + s.height / 2 }; });
    t.mark('start');
    await t.to(r, 14);
    await p.mouse.click(r.x, r.y);
    await t.pause(1300);
    await t.tap(p.locator('button').filter({ hasText: 'Cormorant' }).first());
    await p.waitForSelector('#sx-panel-body .sf-pick', { timeout: 20000 });
    await t.pause(1500);
    await t.tap(p.getByPlaceholder('Search 299 fonts'));
    await t.type(p.getByPlaceholder('Search 299 fonts'), 'serif');
    await t.pause(1500);
    const picks = p.locator('#sx-panel-body .sf-pick');
    for (const i of [1, 2, 3]) { await t.to(picks.nth(i), 8); await t.pause(1300); }
    await t.tap(picks.nth(2));
    await t.pause(1800);
    await p.mouse.move(1000, 640, { steps: 10 });
    await t.pause(900);
    t.mark('end');
  }
};

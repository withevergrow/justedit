/* Design templates: Templates, search, pick one, change its words. */
'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'clip',
  posterAt: 0.9,
  async run(p, base, t) {
    await L.blank(p, t);
    await p.mouse.move(900, 500);
    await t.pause(900);
    t.mark('start');
    await t.tap(L.rail(p, 'Templates'));
    await p.waitForSelector('#sx-panel-body .tpg-card', { timeout: 25000 });
    await t.pause(1500);
    await p.mouse.move(250, 520, { steps: 8 });
    for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, 100); await t.pause(60); }
    await t.pause(900);
    await t.type(p.locator('#sx-panel-body .tpg-search input'), 'birthday');
    await t.pause(1800);
    await t.tap(p.locator('#sx-panel-body .tpg-card[data-tpl]').first());
    await p.waitForFunction(() => window.LEStudio.scene.layers().length > 2, null, { timeout: 20000 });
    await t.pause(2200);
    const r = await p.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().filter(x => x.type === 'text' && /turns 40/i.test(x.text || ''))[0] || c.scene.layers().filter(x => x.type === 'text')[0]; const s = c.scene.screenRect(l.id); return { x: s.left + s.width / 2, y: s.top + s.height / 2 }; });
    await t.to(r, 14);
    await p.mouse.dblclick(r.x, r.y);
    await t.pause(900);
    await p.keyboard.press('Control+A');
    await p.keyboard.type('Asha turns 50', { delay: 70 });
    await t.pause(900);
    await p.evaluate(() => { const e = document.activeElement; if (e && e.blur) e.blur(); });
    await p.keyboard.press('Escape');
    await t.pause(1200);
    t.mark('end');
  }
};

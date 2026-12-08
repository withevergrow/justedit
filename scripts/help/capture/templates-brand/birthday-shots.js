'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await t.studio('/studio/?tool=templates&cat=party&q=birthday');
    await p.waitForSelector('#sx-panel-body .tpg-card', { timeout: 25000 });
    await t.pause(2500);
    await t.shot('birthday-open', { ring: ['#sx-panel-body .tpg-search', '#sx-panel-body .tpg-chips .tpg-chip:has-text("Party")'] });
    await t.tap(p.locator('#sx-panel-body .tpg-card[data-tpl]').first());
    await p.waitForFunction(() => window.LEStudio.S.project && window.LEStudio.scene.layers().length > 2, null, { timeout: 25000 });
    await t.pause(3500);
    await t.shot('birthday-applied');
    const r = await p.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().filter(x => x.type === 'text' && /turns 40/i.test(x.text || ''))[0]; const s = c.scene.screenRect(l.id); return { x: s.left + s.width / 2, y: s.top + s.height / 2 }; });
    await t.to(r, 14);
    await p.mouse.dblclick(r.x, r.y);
    await t.pause(900);
    await p.keyboard.press('Control+A');
    await p.keyboard.type('Asha turns 50', { delay: 40 });
    await t.pause(700);
    await t.shot('birthday-edit');
    await p.keyboard.press('Escape');
    await t.pause(600);
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await t.shot('birthday-download', { ring: p.getByRole('button', { name: /^Download$/ }).first() });
  }
};

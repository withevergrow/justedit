/* Embed a design: Share as template link, Copy embed code, then the read-only viewer that code shows. */
'use strict';
const { BATCHES } = require('./_poster.js');
module.exports = {
  kind: 'clip',
  posterAt: 0.9,
  async run(p, base, t) {
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await t.studio('/studio/?agent=1');
    await p.click('.sxa-ask [data-yes]');
    await t.pause(600);
    await p.evaluate(async (B) => {
      await LEAgent.begin({ name: 'Claude', task: 'Bake sale poster', wait: 5000 });
      LEAgent._person.setSpeed('instant');
      for (const b of B) await LEAgent.apply(b.ops, { label: b.label });
      await LEAgent.apply([{ op: 'rename', name: 'Bake sale poster' }, { op: 'page.add', id: 'p2', background: '#FFF8EC', layers: [{ id: 'p2-title', type: 'text', text: 'What we are baking', font: 'Anton', size: 96, color: '#14213D', x: 90, y: 110, w: 900 }, { id: 'p2-list', type: 'text', text: 'Sourdough\nCinnamon buns\nLemon cake', font: 'Inter', size: 60, color: '#17131F', x: 90, y: 330, w: 900 }] }], { label: 'Second page' });
      await LEAgent.apply([{ op: 'page.select', page: 0 }], { label: 'Back to page 1' });
      await LEAgent.end({ summary: 'Made a two page poster' });
    }, BATCHES);
    await t.pause(1500);
    await p.click('.sxa-bar [data-act="off"]').catch(async () => { await p.click('.sxa-bar [data-act="more"]'); await p.click('.sxa-bar [data-act="off"]'); });
    await t.pause(600);
    await p.mouse.move(640, 420);
    t.mark('start');
    await t.pause(500);
    await t.to(p.getByRole('button', { name: 'Menu' }).first());
    await p.getByRole('button', { name: 'Menu' }).first().click();
    await t.pause(900);
    await t.to({ x: 620, y: 330 });
    await p.locator('#sx-mm-tab-save').dispatchEvent('click');
    await t.pause(900);
    await t.tap(p.locator('button:has-text("Share as a template link")').first());
    await t.pause(2200);
    const emb = p.getByRole('button', { name: 'Copy embed code' });
    await t.tap(emb);
    await t.pause(1500);
    const code = await p.evaluate(() => navigator.clipboard.readText().catch(() => ''));
    const m = /src="([^"]+)"/.exec(code || '');
    if (!m) throw new Error('No embed code on the clipboard: ' + String(code).slice(0, 80));
    const src = m[1].replace(/&amp;/g, '&');
    await t.pause(900);
    await p.keyboard.press('Escape');
    await t.pause(400);
    await p.goto(base + src.replace(/^https?:\/\/[^/]+/, ''), { waitUntil: 'networkidle' });
    await t.pause(2500);
    await t.tap(p.getByRole('button', { name: /next/i }).first());
    await t.pause(1800);
    await t.tap(p.getByRole('button', { name: /previous/i }).first());
    await t.pause(1500);
    t.mark('end');
  }
};

/* RAW develop: where RAW opens, the licence question, the opened file, the develop controls. */
'use strict';
const path = require('path');
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  timeout: 170000,
  async run(p, base, t) {
    const file = path.join(t.root, 'labs', 'raw', 'samples', 'nikon-d80-glarus.nef');
    await L.blank(p, t, '?mode=expert&open=raw');
    await p.waitForFunction(() => window.LE.expert && window.LE.expert.active(), null, { timeout: 60000 });
    await t.pause(800);
    await t.shot('raw-link', { clip: { x: 200, y: 700, width: 640, height: 100 }, ring: '.sx-toast-act' });
    /* The same command is in the Menu. */
    await t.tap(p.locator('button[data-cmd="fileMenu"]').first(), 8);
    await t.pause(900);
    await t.shot('raw-menu', { ring: p.getByText('Open RAW photo…').first() });
    await p.keyboard.press('Escape'); await t.pause(400);
    const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.locator('.sx-toast-act', { hasText: 'Choose a photo' }).click()]);
    await chooser.setFiles(file);
    await p.getByRole('button', { name: 'Try anyway' }).waitFor({ timeout: 30000 });
    await t.pause(600);
    await t.shot('raw-support', { ring: p.getByRole('button', { name: 'Try anyway' }) });
    await p.getByRole('button', { name: 'Try anyway' }).click();
    await L.rawLayer(p);
    await p.addStyleTag({ content: '.sx-toast{display:none!important}' });
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await L.panes(p);
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await t.pause(1500);
    await t.shot('raw-opened');
    await L.cat(p, 'light'); await t.pause(500);
    await L.reveal(p, 'develop.basic'); await t.pause(1500);
    await t.shot('raw-develop-card', { el: '#xp-right', pad: 0 });
    const r = await L.screenRect(p);
    const IMG = { x: r.left, y: r.top, width: r.width, height: r.height };
    await p.mouse.move(700, 740); await t.pause(500);
    await t.shot('raw-before', { clip: IMG });
    const card = L.card(p, 'develop.basic');
    const idx = (n) => p.evaluate((nm) => [...document.querySelectorAll('#xp-right [data-card="develop.basic"] [role=slider]')].findIndex((e) => (document.getElementById(e.getAttribute('aria-labelledby')) || {}).textContent.indexOf(nm) === 0), n);
    for (const [n, v] of [['Highlights', -70], ['Shadows', 45], ['Contrast', 15], ['Vibrance', 30]]) {
      const i = await idx(n);
      if (i < 0) throw new Error('no slider ' + n);
      const tr = card.locator('[role=slider]').nth(i);
      await tr.scrollIntoViewIfNeeded();
      await L.slide(p, tr, v, 10); await t.pause(2500);
    }
    await p.mouse.move(700, 740); await t.pause(1500);
    await t.shot('raw-after', { clip: IMG });
    await t.shot('raw-tone-sliders', { el: '#xp-right', pad: 0 });
    for (const [cat, id, name] of [['detail', 'develop.detail', 'raw-detail'], ['lens', 'develop.lens', 'raw-lens'], ['light', 'develop.tonemap', 'raw-tonemap']]) {
      await L.cat(p, cat); await t.pause(600);
      await L.reveal(p, id); await t.pause(1500);
      await t.shot(name, { el: '#xp-right', pad: 0 });
    }
  }
};

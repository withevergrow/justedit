/* HDR merge: where it opens, three bracketed photos, the merged result and its tone mapping. Brackets are made from one sample photo. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  timeout: 120000,
  async run(p, base, t) {
    const files = L.brackets(t.root);
    /* B. The link and the Menu entry, then the merge. */
    await L.blank(p, t, '?mode=expert&open=hdr');
    await p.waitForFunction(() => window.LE.expert && window.LE.expert.active(), null, { timeout: 60000 });
    await t.pause(800);
    await t.shot('hdr-link', { clip: { x: 200, y: 700, width: 640, height: 100 }, ring: '.sx-toast-act' });
    await t.tap(p.locator('button[data-cmd="fileMenu"]').first(), 8);
    await t.pause(900);
    await t.shot('hdr-menu', { ring: p.getByText('Merge to HDR…').first() });
    await p.keyboard.press('Escape'); await t.pause(500);
    const [chooser] = await Promise.all([p.waitForEvent('filechooser', { timeout: 20000 }), p.locator('.sx-toast-act', { hasText: 'Choose photos' }).click()]);
    await chooser.setFiles(files);
    await t.pause(900);
    await t.shot('hdr-merging');
    await L.rawLayer(p, 90000).catch(() => {});
    await p.waitForFunction(() => window.LEStudio.scene.layers().length >= 1, null, { timeout: 90000 });
    await t.pause(5000);
    await t.shot('hdr-done');
    await p.addStyleTag({ content: '.sx-toast{display:none!important}' });
    await p.evaluate(() => { window.LEStudio.scene.select([]); window.LEStudio.cmd('fit'); });
    await L.panes(p);
    await t.pause(2000);
    const r2 = await L.screenRect(p);
    await p.mouse.move(700, 740); await t.pause(500);
    await t.shot('hdr-merged', { clip: { x: r2.left, y: r2.top, width: r2.width, height: r2.height } });
    await L.cat(p, 'light'); await t.pause(500);
    await L.reveal(p, 'develop.tonemap'); await t.pause(1500);
    await t.shot('hdr-tonemap', { el: '#xp-right', pad: 0 });
  }
};

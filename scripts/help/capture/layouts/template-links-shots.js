/* Template links: the Share as template link window, and what the person who opens the link sees. */
'use strict';
const S = require('./_studio.js');

module.exports = {
  kind: 'shots',
  timeout: 60000,
  async run(p, base, t) {
    await S.photoDesign(p, t, 'garden-05');
    await p.evaluate(async () => {
      const c = window.LEStudio, w = () => new Promise((r) => setTimeout(r, 300));
      c.addText({ text: 'Maple Street Open Day', size: 64 }); await w();
      const l = c.scene.layers().slice(-1)[0];
      c.scene.update(l.id, { color: '#ffffff', y: 40 }); await w();
      c.scene.select([]);
    });
    const dismiss = p.getByRole('button', { name: 'Dismiss' });
    if (await dismiss.count()) await dismiss.first().click();
    await t.tap(p.locator('button:visible:has-text("Download")').first(), 6);
    await t.pause(900);
    const row = p.locator('#sx-panel-body .sxe-row', { hasText: 'Share as template link' });
    await S.reveal(p, row, 300);
    await t.shot('template-link-row', { ring: row, ringPad: 4 });
    await row.click();
    await p.waitForSelector('.sxd-share .sxd-linkrow input', { timeout: 20000 });
    await p.locator('.sxd-share [data-by]').fill('Asha Rao');
    await p.waitForFunction(() => /^http/.test(document.querySelector('.sxd-share .sxd-linkrow input').value), null, { timeout: 20000 });
    await t.pause(1800);
    await t.shot('template-link-dialog', { ring: ['.sxd-share [data-by]', '.sxd-share .sxd-meter', '.sxd-share [data-copy]'], ringPad: 4 });
    const url = await p.locator('.sxd-share .sxd-linkrow input').inputValue();
    await p.evaluate(() => window.LEStudio.closeModal());
    /* The person who gets the link. */
    await p.goto(url, { waitUntil: 'networkidle' });
    await p.waitForSelector('.sxd-sheet', { timeout: 30000 });
    await p.waitForSelector('.sxd-preview canvas', { timeout: 20000 });
    await t.pause(1200);
    await t.shot('template-link-open', { ring: ['.sxd-sheet [data-yes]'], ringPad: 4 });
    await p.locator('.sxd-sheet [data-yes]').click();
    await t.pause(2500);
    await t.shot('template-link-result');
  }
};

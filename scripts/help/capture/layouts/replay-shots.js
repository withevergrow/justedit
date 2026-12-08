/* Process replay pictures: the Replay tab and a finished replay. */
'use strict';
const S = require('./_studio.js');

module.exports = {
  kind: 'shots',
  timeout: 90000,
  async run(p, base, t) {
    await S.photoDesign(p, t);
    /* A few real edits so the replay has something to play back. */
    await p.evaluate(async () => {
      const c = window.LEStudio, w = () => new Promise((r) => setTimeout(r, 350));
      c.addText({ text: 'Golden hour', size: 80 }); await w();
      c.addText({ text: 'a quiet evening walk', size: 34 }); await w();
      const ls = c.scene.layers(); c.scene.update(ls[ls.length - 1].id, { y: 380, color: '#ffffff' }); await w();
      c.scene.update(ls[ls.length - 2].id, { color: '#ffffff' }); await w();
      c.lsSet('le-studio-replay', { length: 6, hold: 1, curve: 'ease', endTag: false });
      c.scene.select([]);
      document.querySelectorAll('.sx-toast,.sx-snack,.sx-sugg').forEach((e) => e.remove());
    });
    const dismiss = p.getByRole('button', { name: 'Dismiss' });
    if (await dismiss.count()) await dismiss.first().click();
    await t.pause(500);
    await t.tap(p.locator('button:visible:has-text("Download")').first(), 6);
    await t.pause(800);
    await t.tap(p.locator('#sx-panel-body :is(button,[role=tab]):visible:has-text("Replay")').first(), 6);
    await t.pause(1500);
    await t.shot('replay-open', { ring: '#sx-panel-body :is(button,[role=tab]):visible:has-text("Replay")' });
    await t.shot('replay-settings', { ring: ['#sx-panel-body .sx-slider:has(input[aria-label="Length"])', '#sx-panel-body .sx-seg-sm'], ringPad: 4 });
    await S.reveal(p, '#sx-panel-body .sxe-make', 300);
    await t.shot('replay-end-tag', { ring: ['#sx-panel-body .sx-toggle', '#sx-panel-body .sxe-make'] });
    await p.locator('#sx-panel-body .sxe-make').click();
    await p.waitForSelector('#sx-panel-body video.sxe-video', { timeout: 70000 });
    await t.pause(2000);
    await t.shot('replay-result', { ring: '#sx-panel-body video.sxe-video' });
  }
};

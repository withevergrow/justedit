/* Export every size: pictures of the panel, a preview's adjust sheet, and the extra choices. */
'use strict';
const S = require('./_studio.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await S.photoDesign(p, t);
    await p.evaluate(() => { localStorage.setItem('le-studio-export-sizes', JSON.stringify({ ids: ['ig-post', 'ig-portrait', 'ig-story', 'fb-post'], custom: [], format: 'jpeg' })); });
    await t.tap(p.locator('button:visible:has-text("Download")').first(), 6);
    await t.pause(800);
    await t.tap(p.locator('#sx-panel-body :is(button,[role=tab]):visible:has-text("Every size")').first(), 6);
    await p.waitForFunction(() => document.querySelectorAll('#sx-panel-body .sxe-thumb.is-ready').length >= 1, null, { timeout: 20000 });
    await t.pause(1200);
    await t.shot('every-size-open', { ring: ['#sx-panel-body :is(button,[role=tab]):visible:has-text("Every size")'] });
    await S.reveal(p, '#sx-panel-body .sxe-size-chip', 120);
    await t.shot('every-size-chips', { ring: '#sx-panel-body .sxe-size-chip:has-text("Instagram post")', ringPad: 4 });

    /* Custom size and file type. */
    await S.reveal(p, '#sx-panel-body input[type=number]', 160);
    await t.pause(500);
    await t.shot('every-size-custom');

    /* Previews and the zip button. */
    await S.reveal(p, '#sx-panel-body .sxe-thumbs', 120);
    await t.pause(800);
    await t.shot('every-size-previews', { ring: '#sx-panel-body .sxe-thumbs', ringPad: 2 });
    await p.locator('#sx-panel-body .sxe-thumb').nth(1).click();
    await t.pause(1500);
    await t.shot('every-size-adjust');
    await p.getByRole('button', { name: 'Done' }).click();
    await t.pause(600);
    await p.evaluate(() => { const b = document.getElementById('sx-panel-body'); b.scrollTop = b.scrollHeight; });
    await t.pause(600);
    await t.shot('every-size-actions', { ring: ['#sx-panel-body button:has-text("Download zip")', '#sx-panel-body button:has-text("Share")', '#sx-panel-body button:has-text("Add these as pages")'] });
  }
};

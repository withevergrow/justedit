/* Animate pictures: Apps, the whole-page styles, Play, one element, and the video and GIF choices. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.animDesign(p, t);
    await p.evaluate(() => window.LEStudio.openPanel('apps'));
    await p.waitForSelector('.sxm-app');
    await t.pause(1000);
    await L.reveal(p, '.sxm-app:has-text("Animate")', 200);
    await t.shot('animate-open', { ring: ['.sx-rail-btn:has-text("Apps")', '.sxm-app:has-text("Animate")'] });
    await p.locator('.sxm-app', { hasText: 'Animate' }).first().click();
    await p.waitForSelector('.sxa-tile', { state: 'visible' });
    await t.pause(1200);
    await t.shot('animate-page', { ring: ['#sx-panel-body .sxa-tile >> nth=0', '#sx-panel-body [role="tab"]:has-text("Whole page")'], ringPad: 3 });
    await p.click('#sx-panel-body .sxa-tile[data-style="rise"]');
    await t.pause(1200);
    await p.evaluate(() => document.querySelectorAll('.sx-toast').forEach((e) => e.remove()));
    await p.mouse.move(1000, 700);
    await t.shot('animate-chosen', { ring: ['#sx-panel-body button:has-text("Play")', '.sxa-chip'], ringPad: 4 });
    await p.click('#sx-panel-body button:has-text("Play")');
    await t.pause(1500);
    await t.shot('animate-playing', { ring: '.sxa-chip', ringPad: 4 });
    await t.pause(4000);
    await L.reveal(p, '#sx-panel-body :text("Length")', 120);
    await t.shot('animate-length', { ring: ['#sx-panel-body .sxa-length, #sx-panel-body input[type=range] >> nth=0'], ringPad: 6 });

    await p.evaluate(() => { window.LEStudio.scene.select([window.LEStudio.scene.layers().find((l) => l.text === 'Summer sale').id]); });
    await t.pause(1500);
    await p.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 0; });
    await p.click('#sx-panel-body [role="tab"][data-id="sel"]').catch(() => {});
    await t.pause(900);
    await t.shot('animate-selected', { ring: ['#sx-panel-body [role="tab"][data-id="sel"]', '#sx-panel-body .sxa-tile >> nth=1'], ringPad: 3 });
    await p.click('#sx-panel-body .sxa-tile[data-in="pop"]');
    await t.pause(900);
    await L.reveal(p, '#sx-panel-body :text("Delay")', 120);
    await t.shot('animate-timing', { ring: ['#sx-panel-body :text("Delay")', '#sx-panel-body :text("Feel")', '#sx-panel-body .sxa-alltext'], ringPad: 4 });

    await p.click('#sx-panel-body button:has-text("Download video or GIF")');
    await p.waitForSelector('#sx-panel-body :text("File type")', { state: 'visible' });
    await t.pause(1000);
    await t.shot('animate-video', { ring: ['#sx-panel-body :text("MP4") >> nth=0', '#sx-panel-body :text("Small")'], ringPad: 4 });
    await p.click('#sx-panel-body [role="tab"]:has-text("GIF"), #sx-panel-body button:has-text("GIF")');
    await t.pause(1200);
    await L.reveal(p, '#sx-panel-body :text("Estimated")', 300);
    await t.shot('animate-gif', { ring: ['#sx-panel-body :text("Plays")', '#sx-panel-body :text("Estimated")'], ringPad: 4 });
  }
};

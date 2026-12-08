/* Animate: Apps, Animate, a whole-page style, Play, then Download video or GIF and the file choices. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'clip',
  posterAt: 0.55,
  async run(p, base, t) {
    await L.animDesign(p, t);
    await p.mouse.move(700, 640);
    await t.pause(900);
    t.mark('start');
    await t.pause(300);
    await L.app(p, t, 'Animate');
    await p.waitForSelector('.sxa-tile', { state: 'visible' });
    await t.pause(900);
    await L.tap(p, t, p.locator('#sx-panel-body .sxa-tile[data-style="rise"]'));
    await t.pause(500);
    await L.tap(p, t, p.locator('#sx-panel-body button:has-text("Play")').first());
    await t.pause(4800);
    await L.tap(p, t, p.locator('#sx-panel-body button:has-text("Download video or GIF")'));
    await p.waitForSelector('#sx-panel-body :text("File type")', { state: 'visible' });
    await t.pause(900);
    await L.tap(p, t, p.locator('#sx-panel-body [role="tab"]:has-text("GIF"), #sx-panel-body button:has-text("GIF")').first());
    await t.pause(1500);
    await p.mouse.move(1180, 740, { steps: 10 });
    await t.pause(700);
    t.mark('end');
  }
};

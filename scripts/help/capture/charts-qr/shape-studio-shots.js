/* Shape studio pictures (the stand-alone page). */
'use strict';
const S = require('./_shape.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await S.open(p, t);
    await t.shot('shapes-tour', { ring: ['#ss-t-presets', '#ss-stage', '#ss-fam-open', '#ss-dl'], ringPad: 4 });
    await p.fill('#ss-q', 'flower');
    await t.pause(900);
    await t.shot('shapes-library', { ring: ['#ss-t-presets', '#ss-q', '#ss-groups'], ringPad: 3 });
    await p.fill('#ss-q', '');
    await t.pause(600);
    await p.locator('.sx-lab-tile', { hasText: 'Daisy' }).first().click();
    await t.pause(1500);
    await t.shot('shapes-daisy', { ring: ['.sx-lab-tile:has-text("Daisy")', '#ss-art'], ringPad: 3 });
    await p.click('#ss-fam-open');
    await t.pause(1300);
    await t.shot('shapes-family', { ring: ['#ss-famsheet', '#ss-fq'], ringPad: -3 });
    await p.click('#ss-fams button[data-f="flower"]');
    await t.pause(1500);
    await S.right(p, '#ss-params', 8);
    await t.shot('shapes-sliders', { ring: '#ss-params', ringPad: 3 });
    await S.right(p, '#ss-pals', 70);
    await t.shot('shapes-colour', { ring: ['#ss-pals', '#ss-fill'], ringPad: 3 });
  }
};

/* Text behind a photo: the Text behind tile, the dialog while it finds the subject, the options, the result on the page
   and the Download button. The subject finder runs in the browser on this machine. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, t, '/assets/photos/collage/people-07.jpg');
    await p.evaluate(() => LE.modules.needAll(['cutout', 'textfx']));
    await L.selectPhoto(p);
    await p.evaluate(() => window.LEStudio.cmd('editPhoto'));
    const tile = p.locator('#sx-panel-body .ph-moretools button[aria-label="Text behind"]').first();
    await tile.waitFor({ timeout: 20000 });
    await tile.scrollIntoViewIfNeeded();
    await t.pause(900);
    await t.shot('text-behind-open', { ring: tile });

    await tile.click();
    await p.locator('.sx-modal .sxtb-stage').waitFor({ timeout: 20000 });
    await t.pause(700);
    await t.shot('text-behind-finding', { el: '.sx-modal-card', pad: 0 });

    await p.waitForFunction(() => { const b = document.querySelector('.sxtb-go'); return b && !b.disabled; }, null, { timeout: 120000 });
    await t.pause(600);
    await p.fill('.sxtb-words', 'WEEKEND');
    await p.locator('.sxtb-font', { hasText: 'Bebas Neue' }).first().click();
    await t.pause(900);
    await t.shot('text-behind-words', { el: '.sx-modal-card', pad: 0, ring: '.sxtb-words' });

    await p.locator('.sxtb-posbtn', { hasText: 'Behind the head' }).first().click();
    await p.locator('.sxtb-color[aria-label="Gold"]').first().click();
    await t.pause(900);
    await t.shot('text-behind-adjust', { el: '.sx-modal-card', pad: 0, ring: '.sxtb-pos' });

    await p.locator('.sxtb-go').click();
    await p.waitForFunction(() => document.querySelector('.sx-modal').hidden, null, { timeout: 20000 });
    await p.evaluate(() => { window.LEStudio.scene.select([]); window.LEStudio.cmd('fit'); });
    await t.pause(1500);
    await t.shot('text-behind-result', { ring: '#sx-head [data-cmd=export]' });
  }
};

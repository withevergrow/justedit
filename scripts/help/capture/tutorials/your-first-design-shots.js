'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await t.studio('/studio/?tool=templates&q=bakery');
    await p.waitForSelector('#sx-panel-body .tpg-card[data-tpl="cp-baked-this-morning"]', { timeout: 30000 });
    await L.noToasts(p);
    await t.pause(1200);
    await t.shot('first-design-templates', { ring: ['#sx-panel-body input[type=search], #sx-panel-body input[type=text] >> nth=0', '#sx-panel-body .tpg-card[data-tpl="cp-baked-this-morning"]'] });
    await p.locator('#sx-panel-body .tpg-card[data-tpl="cp-baked-this-morning"]').click();
    await p.waitForFunction(() => window.LEStudio.scene.layers().length > 2, null, { timeout: 20000 });
    await t.pause(1500);
    await L.deselect(p);
    await p.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); c.cmd('fit'); });
    await t.pause(700);
    await t.shot('first-design-opened');
    await p.mouse.dblclick(720, 230);
    await t.pause(800);
    await p.keyboard.press('Control+A');
    await p.keyboard.type('Fresh from the oven.');
    await t.pause(500);
    await p.keyboard.press('Escape');
    await t.pause(600);
    const h = await L.sel(p, 'text', 0);
    await t.shot('first-design-heading');
    await p.mouse.click(700, 520);
    await t.pause(800);
    await t.shot('first-design-photo-selected', { ring: L.btn(p, 'Replace photo') });
    await L.btn(p, 'Replace photo').click();
    await t.pause(700);
    await p.locator('.sx-rep-tabs button', { hasText: 'This device' }).click();
    await t.pause(500);
    await t.shot('first-design-replace', { ring: '.sx-rep-device button' });
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.locator('.sx-rep-device button').click()]);
    await fc.setFiles(t.sample.file('assets/photos/stock/food/food-037-full.jpg'));
    await p.waitForSelector('.sx-rep-card', { state: 'detached', timeout: 15000 }).catch(() => {});
    await t.pause(1500);
    await L.deselect(p);
    await t.pause(500);
    await p.locator('#sx-head [data-cmd=export]').click();
    await t.pause(1200);
    await t.shot('first-design-download', { ring: ['#sx-panel-body .sxe-actions [data-act=download]'] });
  }
};

/* Your designs: the panel, a card's menu, rename, delete, storage, activity, the start screen list, photo folders. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await t.studio('/studio/');
    /* Three saved designs, each started from a different sample photo. */
    for (const [src, name] of [['arch-02', 'Open house flyer'], ['garden-05', 'Garden party invite'], ['people-07', 'Spring picnic']]) {
      await p.evaluate(async ([s, nm]) => {
        const b = await (await fetch('/assets/photos/collage/' + s + '.jpg')).blob();
        await window.LEStudio.newFromPhoto(new File([b], nm + '.jpg', { type: 'image/jpeg' }));
      }, [src, name]);
      await p.waitForFunction(() => window.LEStudio.scene.layers().length >= 1);
      await t.pause(2500);
      await p.evaluate(() => window.LEStudio.saveNow && window.LEStudio.saveNow());
      await t.pause(3500);
    }
    await p.evaluate(() => { const c = window.LEStudio; if (c.coach) c.coach('off'); c.scene.select([]); c.cmd('fit'); });
    await t.tap(p.locator('#sx-head [data-cmd=yourDesigns]'), 10);
    await p.mouse.move(760, 600);
    await t.pause(3000);
    await t.shot('yd-panel', { ring: '#sx-head [data-cmd=yourDesigns]', ringPad: 4 });
    const more = p.locator('#sx-panel-body .sx-proj-more').nth(1);
    await t.tap(more, 10);
    await t.pause(700);
    await t.shot('yd-card-menu');
    await p.locator('.sx-pop .sx-menu [data-a=rename]').click();
    await t.pause(800);
    await t.shot('yd-rename');
    await p.keyboard.press('Escape');
    await t.pause(500);
    await p.locator('#sx-panel-body .sx-proj-more').nth(1).click();
    await t.pause(500);
    await p.locator('.sx-pop .sx-menu [data-a=del]').click();
    await t.pause(800);
    await t.shot('yd-delete');
    await p.keyboard.press('Escape');
    await t.pause(500);
    /* Storage and activity folds. */
    await p.evaluate(() => { const b = document.getElementById('sx-panel-body'); b.scrollTop = 9999; });
    await t.pause(400);
    const folds = p.locator('#sx-panel-body details');
    await folds.nth(0).locator('summary').click();
    await t.pause(1500);
    await folds.nth(1).locator('summary').click();
    await t.pause(1000);
    await p.evaluate(() => { const b = document.getElementById('sx-panel-body'); b.scrollTop = 9999; });
    await t.pause(500);
    await t.shot('yd-storage');

    /* The start screen lists them too. */
    await p.evaluate(() => { try { localStorage.removeItem('le-studio-last'); } catch (e) {} });
    await t.studio('/studio/');
    await t.pause(2000);
    await t.tap(p.locator('.sh-side').getByText('Your designs'), 10);
    await p.mouse.move(1100, 760);
    await t.pause(2500);
    await t.shot('yd-home');

    /* Photo folders live in the Photos panel. */
    await L.photoDesign(p, t, {});
    await L.open(p, t, 'photos', null, 1500);
    await t.shot('yd-folder-button', { ring: '#sx-panel-body button:has-text("Add folder")', ringPad: 4 });
  }
};

/* Design pages: the Page button, the strip, the add menu, a page's menu, the grid view, several selected, hidden. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.photoDesign(p, t, {});
    await t.shot('pg-footer', { clip: { x: 0, y: 700, width: 640, height: 100 }, ring: '#sx-foot [data-cmd=pages]', ringPad: 4 });
    await t.tap(p.locator('#sx-foot [data-cmd=pages]'), 10);
    await p.mouse.move(760, 400);
    await t.pause(1200);
    /* Add a page with the plus button, then look at the add menu. */
    await t.tap(p.locator('#sx-pages .sxp-add'), 10);
    await t.pause(1000);
    await t.tap(p.locator('#sx-pages .sxp-addmore'), 10);
    await t.pause(700);
    await t.shot('pg-add-menu');
    await p.keyboard.press('Escape');
    await t.pause(400);
    /* A title on page 2. */
    await p.evaluate(() => {
      const c = window.LEStudio;
      c.scene.add({ type: 'text', text: 'Opening hours', x: 60, y: 80, w: 800, h: 100, size: 72, color: '#1f2a44' });
      c.scene.select([]);
    });
    await t.pause(1200);
    await t.shot('pg-strip', { ring: '#sx-pages', ringPad: -2 });

    /* The menu for one page. */
    const thumbs = p.locator('#sx-pages .sxp-list [data-k]');
    await thumbs.nth(1).click({ button: 'right' });
    await t.pause(700);
    await t.shot('pg-page-menu');
    await p.getByText('Hide page', { exact: true }).click();
    await t.pause(1200);
    await p.evaluate(() => document.querySelectorAll('.sx-toast').forEach((e) => e.remove()));
    await t.shot('pg-hidden', { ring: '#sx-pages', ringPad: -2 });

    /* The grid view, with two pages picked. */
    await t.tap(p.locator('#sx-pages [data-act=grid]'), 10);
    await p.mouse.move(900, 400);
    await t.pause(1800);
    const cards = p.locator('#sx-panel-body .sxp-gridlist [data-k]');
    await cards.nth(0).click();
    await cards.nth(1).click({ modifiers: ['Shift'] });
    await p.mouse.move(900, 400);
    await t.pause(700);
    await t.shot('pg-grid-multi', { ring: '#sx-panel-body .sxp-bar', ringPad: 4 });
  }
};

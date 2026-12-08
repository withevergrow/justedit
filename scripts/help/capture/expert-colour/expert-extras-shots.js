/* Extras: favourites and recently used, save look, and the shortcut sheet. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  viewport: { w: 1280, h: 900 },
  timeout: 90000,
  async run(p, base, t) {
    await L.start(p, t, '/assets/photos/collage/garden-05.jpg');
    await L.panes(p, {});
    await L.addFx(p, 'vibrance', {}); await L.reveal(p, 'vibrance'); await t.pause(800);
    await L.slide(p, L.track(p, 'vibrance', 0), '70%', 10); await t.pause(1000);
    await p.locator('#xp-right [data-card="vibrance"] .xp-card-fav').first().click(); await t.pause(500);
    /* Favourites and recently used on the Overview page */
    await L.rail(p, 'Overview').click(); await t.pause(1200);
    await t.shot('overview-page', { el: '#xp-right', pad: 0, ring: L.rail(p, 'Overview'), ringPad: 2 });
    /* Save look as a recipe */
    await t.shot('save-look', { el: '#xp-right', pad: 0, ring: '#xp-right .xp-save-look', ringPad: 4 });
    /* Shortcut sheet */
    await p.mouse.click(450, 450);
    await p.keyboard.press('Shift+?'); await t.pause(1200);
    await t.shot('shortcuts-sheet');
  }
};

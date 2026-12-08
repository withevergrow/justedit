/* Collage maker pictures for the sub-features: layouts, styles, photos, background, margin, templates, and the
   things you do on the page itself (swap, move or zoom, replace). */
'use strict';
const C = require('./_collage.js');

const cells = (p) => p.evaluate(() => {
  const c = window.LEStudio, m = window.LEStudioCollage.meta(c);
  return m.order.map((sid) => { const l = c.scene.layers().find((x) => x.slot && x.slot.id === sid); const r = c.scene.screenRect(l.id); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, id: l.id }; });
});
const top = (p) => p.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 0; });

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.built(p, t);
    await p.evaluate(() => window.LEStudio.cmd('fit'));

    /* Shuffle and Next layout. */
    await p.locator('.sx-cl-act', { hasText: 'Next layout' }).click();
    await t.pause(900);
    await t.shot('collage-actions', { ring: '.sx-cl-acts' });

    /* Style row. */
    await p.locator('.sx-cl-style', { hasText: 'Instant prints' }).click();
    await t.pause(1500);
    await top(p);
    await t.shot('collage-style', { ring: '.sx-cl-styles' });
    await p.locator('.sx-cl-style', { hasText: 'Classic' }).click();
    await t.pause(1200);

    /* Photos: the count, the strip, an empty cell. */
    await p.locator('.sx-cl-countrow button[aria-label="More"]').click();
    await t.pause(1000);
    await C.reveal(p, '.sx-cl-countrow', 200);
    await t.shot('collage-photos', { ring: ['.sx-cl-countrow', '.sx-cl-strip'] });
    /* Add photos: the picker with its own Back link. */
    await p.locator('.sx-cl-thumb-add').click();
    await t.pause(1200);
    await t.shot('collage-add-more', { ring: ['.sx-cl-back', '.sx-cl-sources', '.sx-cl-go'] });
    await p.locator('.sx-cl-back').click();
    await t.pause(900);
    await p.locator('.sx-cl-countrow button[aria-label="Fewer"]').click();
    await t.pause(900);

    /* Background and size. */
    await C.reveal(p, '.sx-cl-swatches', 160);
    await p.locator('.sx-cl-swatches button[aria-label="#17131F"]').first().click();
    await t.pause(900);
    await t.shot('collage-background', { ring: ['.sx-cl-swatches'] });
    await p.locator('.sx-cl-asp', { hasText: 'Story' }).click();
    await t.pause(1500);
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await t.pause(700);
    await t.shot('collage-size-story', { ring: '.sx-cl-aspects' });
    await p.locator('.sx-cl-asp', { hasText: 'Square' }).click();
    await t.pause(1200);

    /* Margin, border and shadow. */
    await p.locator('.sx-cl-fold summary').click();
    await t.pause(500);
    await C.reveal(p, '.sx-cl-fold', 90);
    await t.slide(p.locator('#sx-panel-body input[aria-label="Outer margin"]:visible').first(), 70, 6);
    await t.slide(p.locator('#sx-panel-body input[aria-label="Width"]:visible').first(), 14, 6);
    await t.slide(p.locator('#sx-panel-body input[aria-label="Shadow"]:visible').first(), 45, 6);
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await t.pause(900);
    await t.shot('collage-margin', { ring: '.sx-cl-fold' });
  }
};

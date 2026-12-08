/* Shared steps for the photo-editing captures. Files starting with "_" are helpers, not captures. */
'use strict';
const PHOTO = '/assets/photos/collage/people-07.jpg';
module.exports = {
  PHOTO,
  /* Opens the studio on a fresh design from a photo, hides toasts, fits the page. */
  async start(p, t, src) {
    await t.studio('/studio/');
    await t.fromPhoto(src || PHOTO);
    await p.addStyleTag({ content: '.sx-toast{display:none!important}' });
    await p.evaluate(() => window.LEStudio.cmd('fit'));
  },
  selectPhoto(p) {
    return p.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().find((x) => x.type === 'image'); if (l) c.scene.select([l.id]); });
  },
  fold(p, key, open) {
    return p.evaluate(([k, o]) => { const d = document.querySelector('details[data-le-fold="' + k + '"]'); if (d) d.open = o; }, [key, open !== false]);
  },
  slider(p, label) { return p.locator('#sx-panel-body input[type=range][aria-label="' + label + '"]:visible').first(); },
  scrollPanel(p, y) { return p.locator('#sx-panel-body').evaluate((e, v) => { e.scrollTop = v; }, y); }
};

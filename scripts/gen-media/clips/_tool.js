/* Shared setup for the tool-page clips (1280 x 800, Aqua light, outputs under assets/media/tools/<slug>/ and a JPEG poster). */
'use strict';
module.exports = function (slug, about, run, scrollTo) {
  return {
    vw: 1280, vh: 800, w: 1280, h: 800, phone: null, limit: 600 * 1024, about,
    out: 'assets/media/tools/' + slug + '/clip', poster: 'assets/photos/tools/' + slug + '/clip.jpg',
    async run(p, base, mark) {
      await p.addInitScript(() => { try { localStorage.setItem('le-skin', 'aqua'); localStorage.setItem('le-theme', 'light'); } catch (e) {} });
      await p.goto(base + '/' + slug + '/', { waitUntil: 'networkidle' });
      await p.waitForTimeout(1200);
      /* The tool card a little under the sticky header. */
      await p.evaluate((st) => { const t = (st && document.querySelector(st.sel)) || document.querySelector('main .tl-tool, main [class*="tl-tool"], main section:has(button.btn-primary)') || document.querySelector('main'); window.scrollTo({ top: t.getBoundingClientRect().top + scrollY - (st ? st.off : 84) }); }, scrollTo || null);
      await p.waitForTimeout(900);
      await run(p, mark);
    }
  };
};

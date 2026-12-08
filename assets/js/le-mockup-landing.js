/* JustEdit: the Mockup generator landing page (mockup-generator/, written by scripts/gen-media/mockup-landing.py).
   One thing only: the header's filled button steps back (html.mg-hero-on) while the hero's own Open the mockup studio is
   on screen, so one filled button shows at a time. Everything else on the page is plain HTML: nothing fades in on scroll
   (docs/UI-CRAFT.md, rule 13). */
(function (global) {
  'use strict';
  var doc = document, html = doc.documentElement, IO = global.IntersectionObserver;
  var cta = doc.querySelector('[data-mg-cta]');
  if (cta && IO) {
    html.classList.add('mg-hero-on');
    new IO(function (es) { html.classList.toggle('mg-hero-on', es[0].isIntersecting); }, { rootMargin: '-64px 0px 0px 0px' }).observe(cta);
  }
})(window);

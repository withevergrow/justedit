/* Home page: the catch demo (docs/POSITIONING.md).
   Motion stops when the page is paused (html.lh-still) or the system asks for reduced motion. */
(function () {
  'use strict';
  var root = document.documentElement;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function still() { return reduce || root.classList.contains('lh-still'); }
  function inView(el, fn, margin) {
    if (!el) return;
    if (!('IntersectionObserver' in window)) { fn(); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { io.disconnect(); fn(); } });
    }, { rootMargin: margin || '0px 0px -20% 0px' });
    io.observe(el);
  }

  /* The catch: strike the list, then flip the invite between the usual way and here. */
  var catchSec = document.querySelector('[data-nx-catch]');
  var demo = document.querySelector('[data-nx-demo]');
  if (catchSec && demo) {
    var tabs = demo.querySelectorAll('[data-nx-show]');
    var timer = 0, touched = false;
    var show = function (state) {
      demo.setAttribute('data-state', state);
      for (var i = 0; i < tabs.length; i++) tabs[i].setAttribute('aria-pressed', String(tabs[i].getAttribute('data-nx-show') === state));
    };
    var cycle = function () {
      clearTimeout(timer);
      if (touched || still()) return;
      timer = setTimeout(function () {
        show(demo.getAttribute('data-state') === 'catch' ? 'free' : 'catch');
        cycle();
      }, demo.getAttribute('data-state') === 'catch' ? 2600 : 4200);
    };
    for (var t = 0; t < tabs.length; t++) {
      tabs[t].addEventListener('click', function () { touched = true; clearTimeout(timer); show(this.getAttribute('data-nx-show')); });
    }
    inView(catchSec, function () { catchSec.classList.add('nx-in'); cycle(); });
    new MutationObserver(function () { if (still()) clearTimeout(timer); else cycle(); }).observe(root, { attributes: true, attributeFilter: ['class'] });
  }

})();

/* JustEdit convert pages: the "Convert to PDF" / "Convert PDF to anything" switcher (convert-to-pdf/, convert-pdf/).
   The tabs are plain links between two real pages, so each URL is its own indexable page and works without script.
   With script, a copy of the tabs drawn in the active style sits on top, clipped to the active tab (clip-path inset);
   moving the clip slides the highlight and its text colour together. A click slides it to the tab you chose, and the
   page you arrive on slides it in from the tab you left (sessionStorage, this tab only). Reduced motion: no slide. */
(function (global) {
  'use strict';

  var d = global.document;
  var KEY = 'le-cv-tab-from';

  function reduced() {
    try { return global.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  }

  function setup(nav) {
    var tabs = [].slice.call(nav.querySelectorAll('.cv-tab'));
    var current = tabs.filter(function (a) { return a.getAttribute('aria-current') === 'page'; })[0];
    if (!current || nav.querySelector('.cv-tabs-on')) return;

    /* the active-style copy: not focusable, not read out, never hit by the pointer */
    var on = d.createElement('div');
    on.className = 'cv-tabs-on';
    on.setAttribute('aria-hidden', 'true');
    tabs.forEach(function (a) {
      var s = d.createElement('span');
      s.className = 'cv-tab';
      s.innerHTML = a.innerHTML;
      on.appendChild(s);
    });
    nav.appendChild(on);

    function clipTo(a) {
      var w = nav.clientWidth;
      if (!w) return;
      var left = a.offsetLeft, right = w - (a.offsetLeft + a.offsetWidth);
      on.style.clipPath = 'inset(0 ' + right + 'px 0 ' + left + 'px round 999px)';
    }

    var from = null;
    try { from = global.sessionStorage.getItem(KEY); global.sessionStorage.removeItem(KEY); } catch (e) {}
    var start = from && tabs.filter(function (a) { return a.getAttribute('data-tab') === from && a !== current; })[0];
    if (start && !reduced()) {
      clipTo(start);
      nav.classList.add('is-live');
      void on.offsetWidth;   /* commit the start position, then slide */
      global.requestAnimationFrame(function () {
        on.classList.add('is-moving');
        clipTo(current);
      });
    } else {
      clipTo(current);
      nav.classList.add('is-live');
    }
    on.addEventListener('transitionend', function () { on.classList.remove('is-moving'); });

    nav.addEventListener('click', function (e) {
      var a = e.target.closest('.cv-tab');
      if (!a || !nav.contains(a)) return;
      if (a === current) { e.preventDefault(); return; }
      if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;   /* new tab or window: nothing to slide */
      try { global.sessionStorage.setItem(KEY, current.getAttribute('data-tab')); } catch (x) {}
      if (!reduced()) { on.classList.add('is-moving'); clipTo(a); }
    });

    /* widths change with the font loading, the viewport and the phone labels */
    var settle = function () { if (!on.classList.contains('is-moving')) clipTo(current); };
    if (global.ResizeObserver) new global.ResizeObserver(settle).observe(nav);
    else global.addEventListener('resize', settle);
    if (d.fonts && d.fonts.ready) d.fonts.ready.then(settle, function () {});
    /* back/forward cache: the page comes back as it was left (mid-slide toward the other tab) */
    global.addEventListener('pageshow', function (e) { if (e.persisted) { on.classList.remove('is-moving'); clipTo(current); } });
  }

  function boot() { [].forEach.call(d.querySelectorAll('[data-cv-tabs]'), setup); }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);

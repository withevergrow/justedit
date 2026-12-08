/* A soft trail of lit cells on the /tools/ hero's grid (tools-page.css, .tl-hero-lines): the 24 px cells under the
   pointer take a faint accent tint and fade back over about two seconds.

   Switch: loaded only while TL_TRAIL is true in scripts/build-pages.js (toolsPage). Set it to false and rebuild, or
   delete this file, its script tag and the .tl-trail rule in tools-page.css, to remove the effect.

   Cost: one canvas the size of the hero, drawn with requestAnimationFrame only while a cell is fading, then idle.
   Passive pointer listener; the hero's position is read once when a trail starts (not per frame); the canvas is resized
   by a ResizeObserver. Off for reduced motion, touch and coarse pointers, the high-contrast skin (no grid), and while
   the hero is off screen. No network, no storage. ES2018. */
(function () {
  'use strict';
  var hero = document.querySelector('.tl-hero');
  var lines = hero && hero.querySelector('.tl-hero-lines');
  if (!lines || !window.matchMedia || !window.requestAnimationFrame) return;
  var fine = matchMedia('(hover: hover) and (pointer: fine)');
  var still = matchMedia('(prefers-reduced-motion: reduce)');
  if (!fine.matches || still.matches) return;

  var CELL = 24; /* the fine grid in .tl-hero-lines: background-size 24px, position 50% -1px */
  var LIFE = 2000; /* ms from lit to gone */
  var cv = document.createElement('canvas');
  cv.className = 'tl-trail';
  cv.setAttribute('aria-hidden', 'true');
  lines.parentNode.insertBefore(cv, lines.nextSibling);
  var ctx = cv.getContext('2d');
  if (!ctx) { cv.remove(); return; }

  var W = 0, H = 0, dpr = 1, ox = 0, oy = -1, top = 0, left = 0;
  var lit = new Map(); /* cell key -> time lit */
  var raf = 0, inView = true, on = true, dead = false, colour = '', peak = 0.12, lastX = -1, lastY = -1, fresh = true;

  var size = function () {
    if (dead) return;
    var r = cv.getBoundingClientRect(); /* on resize only; fractional, as the grid's own background is placed */
    W = r.width; H = r.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ox = (W - CELL) / 2 % CELL; /* background-position 50%: the tile's left edge sits at (W - 24) / 2 */
    on = getComputedStyle(lines).display !== 'none';
    fresh = true;
  };
  /* Once per trail: where the hero is on the page, and the theme's accent. */
  var place = function () {
    var r = cv.getBoundingClientRect();
    left = r.left + window.pageXOffset; top = r.top + window.pageYOffset;
    colour = getComputedStyle(cv).color;
    peak = document.documentElement.getAttribute('data-theme') === 'dark' ? 0.16 : 0.11;
    fresh = false;
  };

  var light = function (cx, cy, now) {
    if (cx < -1 || cy < -1 || cx * CELL > W + CELL || cy * CELL > H + CELL) return;
    lit.set(cx + ',' + cy, now);
  };
  var draw = function (now) {
    raf = 0;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = colour;
    lit.forEach(function (t, k) {
      var age = Math.max(0, (now - t) / LIFE);
      if (age >= 1) { lit.delete(k); return; }
      var i = k.indexOf(','), cx = +k.slice(0, i), cy = +k.slice(i + 1);
      ctx.globalAlpha = peak * (1 - age) * (1 - age); /* eases out */
      /* Inside the 1 px lines, snapped to whole device pixels as the grid's own lines are. */
      var x = Math.round((ox + cx * CELL + 1) * dpr), y = Math.round((oy + cy * CELL + 1) * dpr);
      ctx.fillRect(x, y, Math.round((ox + (cx + 1) * CELL) * dpr) - x, Math.round((oy + (cy + 1) * CELL) * dpr) - y);
    });
    ctx.globalAlpha = 1;
    if (lit.size) raf = requestAnimationFrame(draw);
  };

  hero.addEventListener('pointermove', function (e) {
    if (dead || !on || !inView || e.pointerType !== 'mouse') return;
    if (fresh || !lit.size) place();
    var now = performance.now();
    var x = e.pageX - left - ox, y = e.pageY - top - oy;
    var cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    /* A fast move skips cells: light the ones between the last cell and this one. */
    if (lastX !== -1 && lit.size) {
      var dx = cx - lastX, dy = cy - lastY, n = Math.min(Math.max(Math.abs(dx), Math.abs(dy)), 12);
      for (var s = 1; s < n; s++) light(Math.round(lastX + dx * s / n), Math.round(lastY + dy * s / n), now - (n - s) * 12);
    }
    light(cx, cy, now);
    lastX = cx; lastY = cy;
    if (!raf) raf = requestAnimationFrame(draw);
  }, { passive: true });
  hero.addEventListener('pointerleave', function () { lastX = lastY = -1; }, { passive: true });

  if (window.ResizeObserver) new ResizeObserver(size).observe(cv);
  else window.addEventListener('resize', size, { passive: true });
  if (window.IntersectionObserver) {
    new IntersectionObserver(function (es) {
      inView = es[es.length - 1].isIntersecting;
      if (!inView) { lit.clear(); lastX = lastY = -1; if (raf) { cancelAnimationFrame(raf); raf = 0; } ctx.clearRect(0, 0, cv.width, cv.height); }
    }).observe(hero);
  }
  var off = function () {
    dead = true; lit.clear(); if (raf) cancelAnimationFrame(raf); raf = 0; cv.remove();
  };
  if (still.addEventListener) { still.addEventListener('change', off); fine.addEventListener('change', off); }
  size();
})();

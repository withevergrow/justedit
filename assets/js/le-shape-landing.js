/* JustEdit: the SVG Shape Generator landing page (svg-shape-generator/, written by scripts/gen-media/shape-landing.py).
   - The header's filled button steps back (html.sg-hero-on) while the hero's own Open the shape studio is on screen.
   - Demo clip: the still shows first. The clip loads and loops only while it is on screen, pauses off screen, and has a
     labelled Pause demo / Play demo button. Under reduced motion or Save-Data the still stays and no video is fetched.
   - Depth hero: three layers of shapes drift apart with the pointer (a spring towards the pointer, not a jump) and the
     scroll. Runs only while the hero is on screen; nothing moves under reduced motion.
   Everything else on the page is plain HTML: nothing fades in on scroll (docs/UI-CRAFT.md, rule 13). */
(function (global) {
  'use strict';
  var doc = document, html = doc.documentElement;
  var mq = function (q) { return !!(global.matchMedia && global.matchMedia(q).matches); };
  var reduced = mq('(prefers-reduced-motion: reduce)');
  var IO = global.IntersectionObserver;

  /* ---------- One filled button in view ---------- */
  var cta = doc.querySelector('[data-sg-cta]');
  if (cta && IO) {
    html.classList.add('sg-hero-on');
    new IO(function (es) { html.classList.toggle('sg-hero-on', es[0].isIntersecting); }, { rootMargin: '-64px 0px 0px 0px' }).observe(cta);
  }

  /* ---------- Demo clip ---------- */
  var demo = doc.querySelector('[data-sg-demo]');
  var vid = demo && demo.querySelector('video[data-sg-video]'), btn = demo && demo.querySelector('[data-sg-vbtn]');
  var saveData = !!(navigator.connection && navigator.connection.saveData);
  if (vid && btn && IO && !reduced && !saveData) {
    var base = vid.getAttribute('data-sg-video'), loaded = false, paused = false, seen = false;
    var load = function () {
      if (loaded) return;
      loaded = true;
      [['webm', 'video/webm'], ['mp4', 'video/mp4']].forEach(function (t) { var s = doc.createElement('source'); s.src = base + '.' + t[0]; s.type = t[1]; vid.appendChild(s); });
      vid.preload = 'auto';
      vid.load();
    };
    var play = function () {
      if (paused || !seen) return;
      load();
      var p = vid.play();
      if (p && p.catch) p.catch(function () {});
    };
    var label = function () {
      btn.setAttribute('aria-pressed', paused ? 'true' : 'false');
      btn.lastChild.textContent = paused ? 'Play demo' : 'Pause demo';
    };
    vid.addEventListener('playing', function () { demo.classList.add('is-playing'); });
    btn.hidden = false;
    label();
    btn.addEventListener('click', function () {
      paused = !paused;
      if (paused) vid.pause(); else play();
      label();
    });
    new IO(function (es) {
      seen = es[0].isIntersecting;
      if (seen) play(); else vid.pause();
    }, { threshold: 0.35 }).observe(vid);
  }

  /* ---------- Depth hero ---------- */
  var scene = doc.querySelector('[data-depth-scene]'), hero = scene && scene.closest('.sg-hero');
  if (scene && hero && !reduced) {
    var layers = [].map.call(scene.querySelectorAll('.sg-layer'), function (el) { return { el: el, k: +el.getAttribute('data-depth') || 0.5 }; });
    var tx = 0, ty = 0, cx = 0, cy = 0, sy = 0, on = true, raf = 0;
    var frame = function () {
      raf = 0;
      cx += (tx - cx) * 0.07; cy += (ty - cy) * 0.07;
      layers.forEach(function (L) {
        L.el.style.transform = 'translate3d(' + (cx * 22 * L.k).toFixed(2) + 'px,' + (cy * 14 * L.k - sy * 0.12 * L.k).toFixed(2) + 'px,0)';
      });
      if (on && (Math.abs(tx - cx) > 0.001 || Math.abs(ty - cy) > 0.001)) raf = requestAnimationFrame(frame);
    };
    var kick = function () { if (on && !raf) raf = requestAnimationFrame(frame); };
    if (mq('(pointer: fine)')) hero.addEventListener('pointermove', function (e) {
      var r = hero.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width - 0.5) * 2; ty = ((e.clientY - r.top) / r.height - 0.5) * 2; kick();
    });
    hero.addEventListener('pointerleave', function () { tx = 0; ty = 0; kick(); });
    global.addEventListener('scroll', function () { if (!on) return; sy = Math.min(global.scrollY, 900); kick(); }, { passive: true });
    if (IO) new IO(function (es) { on = es[0].isIntersecting; hero.classList.toggle('is-off', !on); if (on) kick(); }).observe(hero);
  }
})(window);

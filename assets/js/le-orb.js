/* The thinking orb: LE.orb(el, state, size) turns el (or a new span) into a small globe of fine dots that turns and
   breathes. state: '' (working) | 'searching' (a wave of light passes over the dots). LE.orb.done(el): it draws in and
   a tick takes its place. Styles and what it is for: assets/css/le-orb.css, docs/FEEDBACK.md. Asked for by
   le-feedback.js the first time something thinks (LE.fb.kit); no script runs while it turns. ES2018, no dependencies. */
(function (w) {
  'use strict';
  var d = w.document, LE = w.LE = w.LE || {};
  if (LE.orb || !d) return;
  /* n dots spread evenly over a sphere (a golden-angle spiral), tipped towards the eye and drawn flat as two small
     pictures: the far half (faint, fine) and the near half (brighter and larger the nearer a dot is). The two turn
     against each other at different speeds, which reads as a turning globe and costs two small layers. */
  var made = {};
  function ball(n) {
    if (made[n]) return made[n];
    for (var out = ['', ''], f = n < 40 ? 1.5 : 1, i = 0; i < n; i++) {
      var y = 1 - (i + 0.5) * 2 / n, r = Math.sqrt(1 - y * y), a = i * 2.39996, z0 = r * Math.sin(a), z = y * 0.4794 + z0 * 0.8776, near = z > 0;
      out[near ? 1 : 0] += '<circle cx="' + (r * Math.cos(a) * 0.88).toFixed(2) + '" cy="' + ((y * 0.8776 - z0 * 0.4794) * 0.88).toFixed(2) + '" r="' + ((near ? 0.05 + 0.045 * z : 0.04) * f).toFixed(3) + '" opacity="' + (near ? 0.5 + 0.5 * z : 0.4 + 0.25 * z).toFixed(2) + '"/>';
    }
    return (made[n] = out.map(function (c) { return '<svg viewBox="-1 -1 2 2">' + c + '</svg>'; }));
  }
  var io = w.IntersectionObserver ? new w.IntersectionObserver(function (l) {
    l.forEach(function (e) { if (!e.target.isConnected && !e.isIntersecting) io.unobserve(e.target); else e.target.classList.toggle('is-off', !e.isIntersecting); });
  }) : null;
  LE.orb = function (el, state, size) {
    el = el || d.createElement('span');
    el.classList.add('le-orb');
    el.classList.remove('is-done');
    el.setAttribute('aria-hidden', 'true');
    if (state) el.setAttribute('data-s', state); else el.removeAttribute('data-s');
    if (size) el.style.setProperty('--s', (size = Math.max(16, Math.min(56, size))) + 'px');
    var b = ball(size && size < 24 ? 26 : 48);
    if (!el.firstChild) { el.innerHTML = b[0] + b[1]; if (io) io.observe(el); }
    /* searching: the near dots once more, bright, seen through a band that crosses the globe */
    if (state && !el.querySelector('span')) el.insertAdjacentHTML('beforeend', '<span>' + b[1] + '</span>');
    return el;
  };
  LE.orb.done = function (el) { if (el) el.classList.add('is-done'); };
  LE.orb.ball = ball;
  /* The wave: LE.wave(target, opts) -> { setProgress(0..1 | null), setText(text), done(), stop() }. It covers target, or
     with opts.rect (a function giving a client rect) one layer on a canvas; opts.box() may add { w, h, rot, radius } so it
     keeps the layer's own size, turn and corners. opts.text: a pill with the orb, the words and the share done.
     opts.delay: ms before it shows (a stop() before then shows nothing). opts.small: a card or thumbnail. It is placed
     again when the page is touched, scrolled or resized and a few times a second, never every frame. */
  LE.wave = function (target, opts) {
    opts = opts || {};
    var none = function () {}, me = { setProgress: none, setText: none, done: none, stop: none };
    if (!target) return me;
    var host = d.createElement('div'), pill = null, label = opts.text || '', frac = null, dead = 0, raf = 0, iv = 0, timer = 0;
    host.className = 'le-wave is-own' + (opts.small ? ' is-fine' : '');
    host.setAttribute('aria-hidden', 'true');
    host.innerHTML = '<u><u></u></u>';
    if (label) {
      pill = d.createElement('div');
      pill.className = 'le-wave-pill';
      pill.setAttribute('role', 'status');
      pill.appendChild(LE.orb(null, opts.state, 20));
      pill.appendChild(d.createElement('span'));
    }
    function say() { if (pill) { var t = label + '…' + (frac != null ? ' ' + Math.round(frac * 100) + '%' : ''); if (pill.lastChild.textContent !== t) pill.lastChild.textContent = t; } }
    function place() {
      raf = 0;
      if (dead || !host.isConnected) return;
      var r = opts.rect ? opts.rect() : null, b = target.getBoundingClientRect(), x = opts.box ? opts.box() : null, s = host.style;
      if (!opts.rect) r = { left: b.left, top: b.top, width: b.width, height: b.height };
      if (!r || !(r.width > 0)) { s.display = 'none'; return; }
      var w0 = x && x.w ? x.w : r.width, h0 = x && x.h ? x.h : r.height, cx = r.left - b.left + r.width / 2, cy = r.top - b.top + r.height / 2;
      s.display = '';
      s.left = cx - w0 / 2 + 'px'; s.top = cy - h0 / 2 + 'px'; s.width = w0 + 'px'; s.height = h0 + 'px';
      s.transform = x && x.rot ? 'rotate(' + x.rot + 'deg)' : '';
      s.borderRadius = x && x.radius ? x.radius + 'px' : opts.rect ? '' : getComputedStyle(target).borderRadius;
      if (pill) { pill.style.left = cx + 'px'; pill.style.top = cy + 'px'; }
    }
    function soon() { if (!raf && !dead) raf = w.requestAnimationFrame(place); }
    var EV = ['pointermove', 'wheel', 'touchmove', 'scroll', 'resize'], cap = { capture: true, passive: true };
    function show() {
      timer = 0;
      if (dead || !target.isConnected) return;
      if (getComputedStyle(target).position === 'static') target.style.position = 'relative';
      target.insertBefore(host, opts.before && opts.before.parentNode === target ? opts.before : null);
      if (pill) target.insertBefore(pill, host.nextSibling);
      say(); place();
      EV.forEach(function (k) { w.addEventListener(k, soon, cap); });
      iv = setInterval(soon, 300);
      if (io) io.observe(host);
      w.requestAnimationFrame(function () { host.classList.add('is-on'); if (pill) pill.classList.add('is-on'); });
    }
    function end(cls, ms) {
      if (dead) return;
      dead = 1;
      clearTimeout(timer); clearInterval(iv);
      EV.forEach(function (k) { w.removeEventListener(k, soon, cap); });
      if (cls) host.classList.add(cls); else host.classList.remove('is-on');
      if (pill) pill.classList.remove('is-on');
      setTimeout(function () { host.remove(); if (pill) pill.remove(); }, ms);
    }
    me.setProgress = function (f) { frac = f == null || !isFinite(f) ? null : Math.max(0, Math.min(1, f)); say(); };
    me.setText = function (t) { label = t || label; say(); };
    me.done = function () { end('is-done', 760); };
    me.stop = function () { end('', 260); };
    if (opts.delay) timer = setTimeout(show, opts.delay); else show();
    return me;
  };
  /* A feedback overlay (a waiting card, a preview being redrawn, the page on the canvas) takes the same look. */
  LE.wave.dress = function (o, small) { if (o && o.isConnected && !o.querySelector('u')) { o.classList.add('le-wave'); if (small) o.classList.add('is-fine'); o.insertAdjacentHTML('beforeend', '<u><u></u></u>'); } };
})(window);

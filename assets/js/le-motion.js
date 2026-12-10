/* JustEdit motion helpers (LE.motion): one sheet driver, one settle helper, one skeleton set.

   Rules this file keeps (docs/UI-CRAFT.md section 4):
   - Only `transform` and `opacity` move. A sheet keeps one box height while it moves; the page is laid out once, at rest.
   - Motion is a CSS transition, so it can be caught and turned around mid-flight from where it is.
   - The finger moves the sheet 1:1 with one `transform` write per frame, on the sheet only. Past its tallest size it
     slows down (friction) instead of hitting a wall.
   - No travel under `prefers-reduced-motion`, in a hidden tab, or when the last input was the keyboard: the state
     changes at once.
   - `will-change` is set when a motion starts and removed when it ends. While a sheet moves it has the class
     `le-moving` (the skins drop `backdrop-filter` there).

   Sheet driver, for a sheet fixed to the bottom edge whose box height is what shows at rest:

     var sh = LE.motion.sheet(el, {
       root: rootEl, prop: '--sheet-h',   // optional: a variable written at rest only (the canvas area reads it)
       max: function () { return px; },   // tallest size; the finger gets friction past it
       onRest: function (px) {},          // after every motion, once
       onReserve: function (px) {},       // the root variable changed (the canvas area has a new size): fit here
       onMove: function (px, ms, ease) {},// a settle starts: where it rests, how long it takes, on which curve
       ride: { el: el2, y: function (px) {} }   // optional: el2 travels with the sheet (see "A rider" below)
     });
     sh.follow(px)                        // finger: show px of the sheet now
     sh.snap(px, { velocity, done })      // settle at px and rest there; 0 slides it out, then done() (hide it there)
     sh.jump(px)                          // rest at px at once
     sh.flip(mutate, { done })            // sizes kept in CSS: mutate() switches the state, the driver animates the change
     sh.visible()  sh.rest()  sh.moving()

   A rider is an element laid out by the room the sheet keeps (a tool strip that sits on the sheet's top edge at rest). While
   the sheet moves, the room is not written, so the rider would stay where it was and jump when the sheet rests. ride.y(px)
   says how far (px, down is positive) the rider must be moved from where the page lays it out now for the sheet to show px;
   it reads the room as it is when called. The driver moves the rider with the sheet: the same write per finger frame, the same
   transition (duration and curve) per settle, and when the room changes mid-flight the shift is made up with `translate`, so
   the running transition is not restarted. At rest its inline styles are gone. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.motion) return;
  var d = global.document;
  var EASE = { out: 'cubic-bezier(0.23, 1, 0.32, 1)', drawer: 'cubic-bezier(0.32, 0.72, 0, 1)', inOut: 'cubic-bezier(0.77, 0, 0.175, 1)' };
  var DUR = { press: 120, fade: 120, ui: 160, panel: 200, sheet: 340, sheetMin: 180 };
  var mq = global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function reduced() { return !!mq.matches; }

  /* The last input: a key or a pointer. Keyboard-started changes do not travel (they are repeated often and fast). */
  var keyboard = false;
  var MOD = { Shift: 1, Control: 1, Alt: 1, Meta: 1 };
  if (d && d.addEventListener) {
    d.addEventListener('keydown', function (e) { if (!MOD[e.key] && !keyboard) { keyboard = true; d.documentElement.classList.add('le-kbd'); } }, true);
    d.addEventListener('pointerdown', function () { if (keyboard) { keyboard = false; d.documentElement.classList.remove('le-kbd'); } }, true);
  }
  function still() { return reduced() || d.hidden || keyboard; }

  /* always a transform, also for 0: an empty value would hand the sheet back to its stylesheet transform mid-motion */
  function ty(px) { return 'translate3d(0,' + (Math.round(px * 10) / 10) + 'px,0)'; }
  function shiftOf(el) {
    var t = global.getComputedStyle(el).transform;
    if (!t || t === 'none') return 0;
    var m = /^matrix3d\((.+)\)$/.exec(t), n = /^matrix\((.+)\)$/.exec(t);
    if (m) return parseFloat(m[1].split(',')[13]) || 0;
    if (n) return parseFloat(n[1].split(',')[5]) || 0;
    return 0;
  }

  /* Run one transform transition on el and call done once: on transitionend, or a little after it should have ended
     (a transition that never starts, because nothing changed, sends no event). Returns cancel(). */
  function settle(el, transform, done, ms, ease, always) {
    ms = ms == null ? DUR.sheet : ms;
    var over = false, t = 0;
    function end(e) {
      if (over || (e && (e.target !== el || e.propertyName !== 'transform'))) return;
      over = true;
      global.clearTimeout(t);
      el.removeEventListener('transitionend', end);
      el.removeEventListener('transitioncancel', end);
      if (done) done();
    }
    if ((!always && still()) || ms <= 0) { el.style.transition = 'none'; el.style.transform = transform; over = true; if (done) done(); return function () {}; }
    ease = ease || EASE.drawer;
    /* visibility rides along for the same time: a sheet that closes stays visible until it has left */
    el.style.transition = 'transform ' + ms + 'ms ' + ease + ', visibility ' + ms + 'ms linear';
    el.style.transform = transform;
    el.addEventListener('transitionend', end);
    t = global.setTimeout(end, ms + 120);
    return function () { over = true; global.clearTimeout(t); el.removeEventListener('transitionend', end); };
  }

  function sheet(el, o) {
    if (el._leSheet) return el._leSheet;   /* one driver per sheet: asking again returns it */
    o = o || {};
    var rest = 0;        /* px showing at rest (0 = closed); the box height at rest */
    var H = 0;           /* box height while lifted for a motion (0 = not lifted) */
    var vis = 0;         /* px showing now, as last asked */
    var flying = null;   /* cancel() of the transition in flight */
    var raf = 0, cap = 0, known = false, early = 0;
    var rd = o.ride && o.ride.el && typeof o.ride.y === 'function' ? o.ride : null, comp = 0;   /* the rider; its make-up shift */
    el.classList.add('le-sheet');

    function rideY(px) { try { var y = +rd.y(px); return isFinite(y) ? y : 0; } catch (e) { return 0; } }
    /* the rider shows px of the sheet now (no transition) */
    function rideAt(px) {
      if (!rd) return;
      var r = rd.el.style;
      r.transition = 'none';
      r.willChange = 'transform';
      r.transform = ty(rideY(px));
    }
    /* caught mid-flight: it stays where it shows, the make-up shift folded into its transform */
    function rideStop() {
      if (!rd || !rd.el.style.transform) return;
      var r = rd.el.style, at = shiftOf(rd.el) + comp;
      comp = 0;
      r.transition = 'none'; r.translate = ''; r.transform = ty(at);
    }
    function rideRest() {
      if (!rd) return;
      var r = rd.el.style;
      comp = 0;
      r.transition = ''; r.transform = ''; r.translate = ''; r.willChange = '';   /* (no stylesheet transition on it: it rests at once) */
    }

    function boxH() { return H || rest; }
    /* The room the page keeps for the sheet (the root variable). Written when the sheet rests; when it is about to show less,
       one frame after it starts to move, so the canvas is already there as the sheet uncovers it. */
    function reserve(px) {
      if (!o.root) return;
      var v = px + 'px', name = o.prop || '--sheet-h';
      if (o.root.style.getPropertyValue(name) === v) return;
      o.root.style.setProperty(name, v);
      if (o.onReserve) o.onReserve(px);
    }
    function reserved() { return o.root ? parseFloat(o.root.style.getPropertyValue(o.prop || '--sheet-h')) || 0 : 0; }
    function noEarly() { if (early) { global.cancelAnimationFrame(early.raf); global.clearTimeout(early.t); early = 0; } }
    function visible() {
      if (!known) { rest = el.hidden ? 0 : Math.round(el.getBoundingClientRect().height); vis = rest; known = true; }
      if (flying) vis = boxH() - shiftOf(el);
      return vis;
    }
    function begin() {
      if (el.classList.contains('le-moving')) return;
      el.classList.add('le-moving');
      el.style.willChange = 'transform';
    }
    function stop() {   /* freeze where it is (a motion in flight is caught, not finished) */
      noEarly();
      if (!flying) return;
      var now = visible();
      rideStop();
      flying(); flying = null;
      el.style.transition = 'none';
      el.style.transform = ty(boxH() - now);
      vis = now;
    }
    /* The box gets taller without what shows moving: one layout, of the sheet only (it is out of the page's flow). */
    function lift(h) {
      h = Math.round(h);
      if (boxH() >= h) { if (!H) { H = rest; } return; }
      H = h;
      el.style.transition = 'none';
      el.style.height = H + 'px';
      el.style.transform = ty(H - vis);
    }
    function write() { raf = 0; el.style.transform = ty(boxH() - vis); rideAt(vis); }
    function atRest(px, done) {
      flying = null;
      noEarly();
      if (raf) { global.cancelAnimationFrame(raf); raf = 0; }
      rest = vis = px; H = 0; cap = 0;
      if (px === 0 && done) done();   /* closed: the caller hides it before the styles go back */
      el.style.transition = 'none';
      if (o.root) { reserve(px); el.style.height = ''; }
      else el.style.height = px && !o.css ? px + 'px' : '';
      rideRest();   /* in the same task as the room: the page lays the rider out where it shows */
      el.style.transform = '';
      el.style.willChange = '';
      el.classList.remove('le-moving');
      void el.offsetHeight;           /* the new box is in place before a stylesheet transition can see the change */
      el.style.transition = '';
      if (px !== 0 && done) done();
      if (o.onRest) o.onRest(px);
      said(px);
    }
    function said(px) { try { el.dispatchEvent(new global.CustomEvent('le-sheet-rest', { detail: { px: px } })); } catch (e) {} }
    function follow(px) {
      visible();
      stop();
      begin();
      if (!cap) cap = Math.round(o.max ? o.max() : global.innerHeight * 0.92);
      if (px > cap) px = cap + Math.sqrt(px - cap) * 4;   /* friction past the tallest size */
      if (px < 0) px = 0;
      if (!H) { H = rest; el.style.transition = 'none'; }
      if (px > H && H < cap) lift(cap);                    /* at most once per drag; past the cap it rides up (studio.css fills under it) */
      vis = px;
      if (!raf) raf = global.requestAnimationFrame(write);
    }
    function snap(px, opt) {
      opt = opt || {};
      px = Math.max(0, Math.round(px));
      visible();
      var from = vis;
      if (opt.animate === false || (opt.animate !== true && still()) || !el.getClientRects().length) { stop(); return atRest(px, opt.done); }
      if (Math.abs(from - px) < 1 && !H && !flying) {   /* already there */
        if (o.root && o.root.style.getPropertyValue(o.prop || '--sheet-h') !== px + 'px') return atRest(px, opt.done);
        if (opt.done) opt.done();
        return;
      }
      stop();
      if (Math.abs(vis - px) < 1) return atRest(px, opt.done);   /* let go where it belongs: nothing to travel */
      begin();
      if (raf) { global.cancelAnimationFrame(raf); raf = 0; }
      if (!H) { H = rest; el.style.transition = 'none'; }
      if (px > H) lift(px);
      else el.style.transform = ty(H - from);
      rideAt(from);
      void el.offsetHeight;   /* the start position is committed, so the transition runs from it */
      var dist = Math.abs(px - from), v = Math.abs(opt.velocity || 0);
      var ms = v > 0.3 ? Math.max(DUR.sheetMin, Math.min(DUR.sheet, Math.round(dist / v * 2.4))) : Math.max(DUR.sheetMin + 40, Math.min(DUR.sheet, 200 + dist * 0.35));
      vis = px;
      var to = ty(H - px);
      if (rd) {   /* the rider: the same time and curve as the sheet */
        rd.el.style.transition = 'transform ' + ms + 'ms ' + EASE.drawer;
        rd.el.style.transform = ty(rideY(px));
      }
      if (o.onMove) { try { o.onMove(px, ms, EASE.drawer); } catch (e) {} }
      flying = settle(el, to, function () { atRest(px, opt.done); }, ms, null, true);
      if (flying && o.root && px < reserved()) {
        /* it will show less: the box keeps its height, the page gets its room back just after the motion has started
           (after that frame is on screen: the compositor carries the sheet while the page is laid out once). The rider's
           layout moves with the room; `translate` makes that up, so its transition runs on untouched. */
        el.style.height = H + 'px';
        early = { raf: global.requestAnimationFrame(function () {
          early.t = global.setTimeout(function () {
            early = 0;
            var y0 = rd ? rideY(px) : 0;
            reserve(px);
            if (rd && rd.el.style.transform) { comp += rideY(px) - y0; rd.el.style.translate = comp ? '0 ' + (Math.round(comp * 10) / 10) + 'px' : ''; }
          }, 0);
        }), t: 0 };
      }
    }
    function jump(px) { snap(px, { animate: false }); }

    /* Sizes kept in CSS (data-snap and the like): mutate() switches the state; what shows glides from where it was. */
    function flip(mutate, opt) {
      opt = opt || {};
      if (raf) { global.cancelAnimationFrame(raf); write(); }
      var r0 = el.getBoundingClientRect();
      if (flying) { flying(); flying = null; }
      el.style.transition = 'none'; el.style.transform = ''; el.style.height = '';
      H = 0; cap = 0;
      mutate();
      var r1 = el.getBoundingClientRect();
      var cssY = shiftOf(el), top1 = r1.top - cssY;   /* the box's own top in the new state, before its stylesheet transform */
      function end() {
        flying = null;
        el.style.transition = 'none'; el.style.transform = ''; el.style.height = ''; el.style.willChange = ''; el.style.visibility = '';
        el.classList.remove('le-moving');
        void el.offsetHeight;
        el.style.transition = '';
        known = false;
        if (opt.done) opt.done();
        if (o.onRest) o.onRest(Math.round(r1.height));
        said(Math.round(r1.height));
      }
      if (still() || Math.abs(r0.top - r1.top) < 1 || !r0.height) { el.style.transition = ''; known = false; if (opt.done) opt.done(); if (o.onRest) o.onRest(Math.round(r1.height)); return; }
      begin();
      if (global.getComputedStyle(el).visibility === 'hidden') el.style.visibility = 'visible';   /* a state that hides it: in view until it has left */
      var grow = Math.max(0, top1 - r0.top);          /* it showed more than the new box holds: keep the tall box while it moves */
      if (grow) el.style.height = Math.round(r1.height + grow) + 'px';
      el.style.transform = ty(r0.top - (top1 - grow));
      void el.offsetHeight;
      var dist = Math.abs(r1.top - r0.top);
      flying = settle(el, ty(r1.top - (top1 - grow)), end, Math.max(DUR.sheetMin + 40, Math.min(DUR.sheet, 200 + dist * 0.35)), null, true);
      known = true; rest = Math.round(r1.height); H = Math.round(r1.height + grow); vis = H - (r1.top - (top1 - grow));
    }

    return (el._leSheet = {
      el: el, follow: follow, snap: snap, jump: jump, flip: flip, visible: visible,
      rest: function () { visible(); return rest; },
      moving: function () { return !!flying || !!H; },
      forget: function () { known = false; }   /* the box was resized by something else (rotation, CSS): measure again */
    });
  }

  /* ---------- Skeletons: the shape of what arrives (assets/css/le-motion.css) ---------- */
  var KINDS = { rows: 4, cards: 6, tiles: 9, thumbs: 6, pages: 2, start: 1 };
  function node(cls, html) { var n = d.createElement('div'); n.className = cls; if (html) n.innerHTML = html; return n; }
  function skeleton(kind, count, label) {
    if (!KINDS[kind]) kind = 'rows';
    count = Math.max(1, Math.min(48, count || KINDS[kind]));
    var wrap = node('le-skel le-skel-' + kind), i, h = '';
    wrap.setAttribute('role', 'status');
    wrap.setAttribute('aria-busy', 'true');
    wrap.setAttribute('aria-label', label || 'Loading');
    if (kind === 'rows') for (i = 0; i < count; i++) h += '<div class="le-skel-row"><i class="le-sk le-sk-ic"></i><span><i class="le-sk le-sk-l1"></i><i class="le-sk le-sk-l2"></i></span></div>';
    else if (kind === 'cards') for (i = 0; i < count; i++) h += '<div class="le-skel-card"><i class="le-sk le-sk-art"></i><i class="le-sk le-sk-l1"></i><i class="le-sk le-sk-l2"></i></div>';
    else if (kind === 'tiles' || kind === 'thumbs') for (i = 0; i < count; i++) h += '<i class="le-sk le-sk-tile"></i>';
    else if (kind === 'pages') for (i = 0; i < count; i++) h += '<div class="le-skel-page"><i class="le-sk le-sk-h"></i><i class="le-sk le-sk-l1"></i><i class="le-sk le-sk-l1"></i><i class="le-sk le-sk-l2"></i><i class="le-sk le-sk-block"></i><i class="le-sk le-sk-l1"></i><i class="le-sk le-sk-l2"></i></div>';
    else h = '<i class="le-sk le-sk-h"></i><div class="le-skel-acts"><i class="le-sk le-sk-act"></i><i class="le-sk le-sk-act"></i><i class="le-sk le-sk-act"></i><i class="le-sk le-sk-act"></i></div><div class="le-skel-cards"><i class="le-sk le-sk-art"></i><i class="le-sk le-sk-art"></i><i class="le-sk le-sk-art"></i></div>';
    wrap.innerHTML = h;
    watch(wrap);
    return wrap;
  }
  /* A sweep runs only while its skeleton is on screen (rule 20: pause off-screen animation). */
  var io = null;
  function watch(n) {
    if (!global.IntersectionObserver) return;
    if (!io) io = new global.IntersectionObserver(function (list) {
      list.forEach(function (e) {
        if (!e.target.isConnected) { io.unobserve(e.target); return; }
        e.target.classList.toggle('is-off', !e.isIntersecting);
      });
    });
    io.observe(n);
  }
  /* Content that arrives fades in over 120 ms, with no movement. The class is removed after, so nothing is left behind. */
  function reveal(n) {
    if (!n || !n.classList || still()) return n;
    n.classList.add('le-reveal');
    function off(e) { if (e.target !== n) return; n.classList.remove('le-reveal'); n.removeEventListener('animationend', off); }
    n.addEventListener('animationend', off);
    global.setTimeout(function () { n.classList.remove('le-reveal'); }, DUR.fade + 200);
    return n;
  }
  /* Swap a skeleton for what it stood for. */
  function arrive(skel, content) {
    if (skel && skel.parentNode) { if (content) skel.parentNode.replaceChild(content, skel); else skel.parentNode.removeChild(skel); }
    if (io && skel) io.unobserve(skel);
    return reveal(content);
  }
  /* A thin line for work that knows how far it is (0 to 1) and takes more than 400 ms. It moves by transform. */
  function progress(host) {
    var bar = node('le-prog'), fill = d.createElement('i'), t = 0, on = false;
    bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100');
    bar.appendChild(fill);
    t = global.setTimeout(function () { on = true; if (host && host.isConnected !== false) host.appendChild(bar); }, 400);
    return {
      el: bar,
      set: function (f) { f = Math.max(0, Math.min(1, +f || 0)); fill.style.transform = 'translateX(' + ((f - 1) * 100).toFixed(2) + '%)'; bar.setAttribute('aria-valuenow', String(Math.round(f * 100))); },
      done: function () { global.clearTimeout(t); if (on && bar.parentNode) bar.parentNode.removeChild(bar); }
    };
  }
  /* will-change for the length of one motion only. */
  function during(el, ms, props) {
    el.style.willChange = props || 'transform, opacity';
    global.setTimeout(function () { el.style.willChange = ''; }, (ms || DUR.panel) + 60);
  }

  LE.motion = {
    ease: EASE, dur: DUR, reduced: reduced, still: still, keyboard: function () { return keyboard; },
    sheet: sheet, settle: settle, skeleton: skeleton, reveal: reveal, arrive: arrive, progress: progress, during: during
  };
})(typeof window !== 'undefined' ? window : this);

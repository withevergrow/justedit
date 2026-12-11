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
       readers: [el2],                    // optional: other elements that read that variable (it is written on them and on the sheet too)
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
    /* Only when asked for (o.readers): a page that clears the variable on its root itself, to fall back on its
       stylesheet's own size (the Recipes studio), must not find an old value left on the sheet. */
    var readers = o.root && o.readers ? [el].concat(o.readers).filter(Boolean) : [];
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
      /* The elements that read the room get it written on themselves too (the sheet, and o.readers). A value they only
         inherit is not enough: WebKit does not restyle a child whose registered, non-inherited custom property is
         `inherit` when the parent's value changes, so on iPhone the sheet kept its old height (docs/PANELS.md). Checked
         before the early return, so a reader that missed a write is put right by the next one. */
      for (var i = 0; i < readers.length; i++) if (readers[i].style.getPropertyValue(name) !== v) readers[i].style.setProperty(name, v);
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

  /* ---------- Sheet gestures: one set of rules for every bottom sheet ----------
     The studio panel, popover sheets (Menu, colours, options), LE.pk.sheet, dialogs that rise from the bottom and the lab
     dialogs' Library | Settings pane all move by these rules, each through its own driver (sheet() above):

       var g = LE.motion.grab({
         sheet: sh,                              // the driver (sheet() above); or follow(px) and shown() below
         handles: [grip, head],                  // a drag that starts here always moves the sheet (not on a button or field)
         handle: function (target) {},           // optional: the same for handles drawn again with the content (a test)
         host: el,                               // optional: the sheet element, where the content's presses are heard
         body: el,                               // the content (a function may return it): see the rules below
         on: function (e) { return true; },      // is the sheet live for this press (a phone, a sheet that is open)
         sizes: function () { return { peek: px, half: px, full: px }; },   // the rest sizes, read once per drag
         at: function () { return 'half'; },     // the size it rests at now
         go: function (name, { velocity }) {},   // settle at a size (velocity: px per ms, down is positive)
         close: function ({ velocity }) {},      // optional: pulled or flicked down past the smallest size. Without it the
                                                 // sheet stays at its smallest size
         tap: function () {},                    // optional: a tap on a handle (default: one size up, the tallest steps down)
         begin: function (sizes) {},             // optional: a drag starts (the sheet will move)
         follow: function (px) {}, shown: function () { return px; }   // optional: instead of sheet.follow / sheet.visible
       });

     A handle: the sheet follows the finger 1:1 (with friction past its tallest size); a flick carries on at the finger's
     speed to the next size; a hard flick down closes it. A tap steps it up a size.
     The content, as in iOS and Android sheets: below its tallest size a drag up raises the sheet instead of scrolling the
     content; at its tallest size the content scrolls. A drag down moves the sheet only when what is under the finger is
     scrolled to its top. Sideways drags, sliders, fields, and anything with touch-action none or pan-x keep their own gesture.
     Touch and pen only on the content (a mouse selects and scrolls there as before). */
  var FLICK_WIN = 80, FLICK_STALE = 100;
  /* A real finger drifts a few px during a tap; browsers still call it a tap (a click follows) up to about 10 to 15 px.
     A drag from the content starts only past this, so a tap on a tile is never taken for a drag and its click never dropped. */
  var TAP_SLOP = 10, TAP_BACK = 6;
  /* A drag from the content is followed on the window: the tile it started on may be drawn again while the finger moves
     (its events would no longer reach the sheet). One set of listeners for every sheet; the drag in progress gets them. */
  var liveGrab = null, liveOn = false;
  function liveListen() {
    if (liveOn) return;
    liveOn = true;
    global.addEventListener('pointermove', function (e) { if (liveGrab) liveGrab.move(e); }, true);
    global.addEventListener('pointerup', function (e) { if (liveGrab) liveGrab.up(e); }, true);
    global.addEventListener('pointercancel', function (e) { if (liveGrab) liveGrab.cancel(e); }, true);
  }
  var NOGRAB = 'input, textarea, [contenteditable=""], [contenteditable="true"], [role="slider"], [data-sheet-nodrag]';
  /* A drag whose end never arrives. Phones lose a pointerup now and then (the pressed node is drawn again, the app is
     switched away mid-drag, a system gesture takes the touch). A drag is never left open: it ends, as a cancel would, on
     the next press anywhere, when the last finger leaves the screen (touchend is a second witness to the same lift), when
     the page is hidden or loses focus, or after LOST_MS with no event from its pointer. Without this the sheet stayed
     under a finger that had gone and no later drag could start (docs/PANELS.md, invariant 7). */
  var LOST_MS = 4000, grabs = [], lostOn = false;
  function lostListen() {
    if (lostOn || !global.addEventListener) return;
    lostOn = true;
    function all(why, e) { for (var i = 0; i < grabs.length; i++) grabs[i](why, e); }
    global.addEventListener('pointerdown', function (e) { all('press', e); }, true);
    ['touchend', 'touchcancel'].forEach(function (n) {
      /* after the pointerup of the same lift has had its turn */
      global.addEventListener(n, function (e) { if (!e.touches || !e.touches.length) global.setTimeout(function () { all('lift'); }, 60); }, true);
    });
    global.addEventListener('blur', function () { all('away'); });
    global.addEventListener('pagehide', function () { all('away'); });
    if (d && d.addEventListener) d.addEventListener('visibilitychange', function () { if (d.hidden) all('away'); });
  }
  /* A tap on a sheet that is still on its way counts. The sheet goes on under the finger, so the browser's click lands on
     whatever is there by then: the gap between two tiles, the next tile, the header. The click goes to the control the
     finger came down on. (A press that becomes a drag, or is held, is left alone.) */
  function tapOnMoving(e, moving) {
    var b = e.isPrimary && e.pointerType !== 'mouse' && moving() && e.target.closest ? e.target.closest('button, a[href], [role="button"], [role="tab"], [role="option"], label') : null;
    if (!b || b.closest('input, select, textarea')) return;
    var id = e.pointerId, x = e.clientX, y = e.clientY, t0 = Date.now(), t = 0, sent = false;
    function off() {
      global.clearTimeout(t);
      global.removeEventListener('pointerup', lift, true); global.removeEventListener('pointercancel', gone, true); global.removeEventListener('pointerdown', next, true); global.removeEventListener('click', click, true);
    }
    function gone(ev) { if (ev.pointerId === id) off(); }
    function next(ev) { if (ev !== e) off(); }
    function lift(ev) {
      if (ev.pointerId !== id) return;
      if (Math.abs(ev.clientX - x) >= TAP_SLOP || Math.abs(ev.clientY - y) >= TAP_SLOP || Date.now() - t0 > 500) { off(); return; }
      t = global.setTimeout(off, 350);
    }
    function click(ev) {
      if (sent) return;
      if (!ev.isTrusted || !b.isConnected || b.contains(ev.target)) { off(); return; }
      sent = true;
      ev.preventDefault(); ev.stopImmediatePropagation();
      off();
      if (!b.disabled) b.click();
    }
    global.addEventListener('pointerup', lift, true); global.addEventListener('pointercancel', gone, true); global.addEventListener('pointerdown', next, true); global.addEventListener('click', click, true);
  }
  function grab(o) {
    var st = null, eat = 0, dog = 0;
    var handles = [].concat(o.handles || []).filter(Boolean);
    function bodyEl() { return typeof o.body === 'function' ? o.body() : o.body; }
    function stamp(e) { return e.timeStamp > 0 ? e.timeStamp : (global.performance ? global.performance.now() : Date.now()); }
    /* The finger's speed when it lets go: px per ms (down is positive) over the last 60 to 80 ms of moves, from a short ring
       of samples, so one late or doubled move event does not decide it. A finger that stopped before letting go has no flick. */
    function sample(g, e) {
      var ring = g.ring, t = stamp(e);
      ring.push({ y: e.clientY, t: t });
      while (ring.length > 2 && t - ring[0].t > FLICK_WIN * 2) ring.shift();
    }
    function speed(ring, now) {
      var last = ring[ring.length - 1];
      if (!last || now - last.t > FLICK_STALE) return 0;
      var i = ring.length - 1;
      while (i > 0 && last.t - ring[i - 1].t <= FLICK_WIN) i--;
      if (last.t - ring[i].t < 16 && i > 0 && last.t - ring[i - 1].t <= FLICK_WIN * 2) i--;   /* sparse moves: one more sample */
      var dt = last.t - ring[i].t;
      return dt >= 8 ? (last.y - ring[i].y) / dt : 0;
    }
    function sizes() {
      var s = (o.sizes && o.sizes()) || {}, out = {};
      ['peek', 'half', 'full'].forEach(function (n) { if (s[n] > 0) out[n] = Math.round(s[n]); });
      return out;
    }
    function order(s) { return Object.keys(s).sort(function (a, b) { return s[a] - s[b]; }); }
    function shown() { return o.shown ? o.shown() : o.sheet.visible(); }
    function follow(px) { if (o.follow) o.follow(px); else o.sheet.follow(px); }
    function close(v) { if (o.close) o.close({ velocity: v }); else { var s = sizes(), n = order(s)[0]; if (n) o.go(n, { velocity: v }); } }
    function start(e, mode) {
      st = { y: e.clientY, x: e.clientX, h: 0, id: e.pointerId, ring: [], s: sizes(), mode: mode, on: mode === 'handle', t: e.target, at: Date.now() };
      if (st.on) { st.h = shown(); if (o.begin) o.begin(st.s); }
      sample(st, e);
      watch();
    }
    /* (see LOST_MS above) */
    function watch() { global.clearTimeout(dog); dog = global.setTimeout(function () { lost('idle'); }, LOST_MS); }
    function lost(why, e) {
      if (!st) return;
      if (why === 'press' && (!e || e.pointerId === st.id || Date.now() - st.at < 30)) return;   /* its own press, or the same press heard twice */
      if (why === 'lift' && st.ring.length && Date.now() - st.at < 80) return;
      var s0 = st, last = s0.ring[s0.ring.length - 1];
      global.clearTimeout(dog);
      if (!s0.on) { st = null; done(); return; }
      up({ type: 'pointercancel', pointerId: s0.id, clientY: last ? last.y : s0.y, currentTarget: null, lost: why });
      done();
    }
    function blocked(n, stop) {
      for (; n && n.nodeType === 1; n = n.parentElement) {
        if (n.matches(NOGRAB)) return true;
        var ta = global.getComputedStyle(n).touchAction;
        if (ta === 'none' || (/pan-x/.test(ta) && !/pan-y/.test(ta))) return true;
        if (n === stop) break;
      }
      return false;
    }
    /* something between the finger and the content's edge is scrolled down: a drag down scrolls it back first */
    function scrolled(n, stop) {
      for (; n && n.nodeType === 1; n = n.parentElement) {
        if (n.scrollTop > 0 && n.scrollHeight > n.clientHeight + 1) {
          var oy = global.getComputedStyle(n).overflowY;
          if (oy === 'auto' || oy === 'scroll') return true;
        }
        if (n === stop) break;
      }
      return false;
    }
    function onHandle(e) {
      var ctl = e.target.closest('button, input, select, textarea, a');   /* a button on the handle (Close) is not a drag; a handle that is a button is */
      if (st || !o.on(e) || (ctl && ctl !== e.currentTarget && e.currentTarget.contains(ctl))) return;
      start(e, 'handle');
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) {}
    }
    function onBody(e) {
      var b = bodyEl();
      if (st || e.defaultPrevented || !e.isPrimary) return;
      for (var i = 0; i < handles.length; i++) if (handles[i].contains(e.target)) return;
      /* a handle drawn again with the content (o.handle says which): as a handle, its own target holds the pointer */
      if (o.handle && o.handle(e.target)) {
        if (!o.on(e) || e.target.closest('button, input, select, textarea, a')) return;
        start(e, 'handle');
        st.host = true; liveGrab = live; liveListen();
        try { e.target.setPointerCapture(e.pointerId); } catch (err) {}
        return;
      }
      if (!b || e.pointerType === 'mouse' || !o.on(e) || blocked(e.target, b)) return;
      start(e, 'body');
      st.host = true; liveGrab = live; liveListen();
    }
    function move(e) {
      if (!st || e.pointerId !== st.id) return;
      watch();
      sample(st, e);
      if (!st.on) {
        var dx = e.clientX - st.x, dy = e.clientY - st.y;
        if (Math.abs(dy) < TAP_SLOP && Math.abs(dx) < TAP_SLOP) return;   /* a finger never lands still: inside the tap slop it is a tap */
        var full = st.s.full || 0, now = shown();
        if (Math.abs(dx) > Math.abs(dy)) { st = null; return; }                                     /* sideways: its own gesture */
        if (dy < 0 && (o.at() === 'full' || !full || now >= full - 2)) { st = null; return; }   /* at full: the content scrolls */
        if (dy > 0 && scrolled(st.t, bodyEl())) { st = null; return; }                           /* scrolled down: it scrolls back first */
        st.on = true; st.y = e.clientY; st.h = now;                                              /* from here, without the slop */
        if (o.begin) o.begin(st.s);
      }
      follow(st.h - (e.clientY - st.y));
    }
    function up(e) {
      if (!st || e.pointerId !== st.id) return;
      var s0 = st;
      st = null;
      global.clearTimeout(dog);
      if (s0.mode === 'handle' && e.currentTarget) { try { if (e.currentTarget.hasPointerCapture && e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch (err) {} }
      if (!s0.on) return;
      var hgt = s0.h - (e.clientY - s0.y), moved = Math.abs(e.clientY - s0.y);
      /* Lifted within a few px of where the sheet took over: the browser still makes a click of it, so it is a tap. The
         sheet goes back to where it rested and the click goes through. */
      if (s0.mode === 'body' && e.type === 'pointerup' && moved < TAP_BACK) { var back = sizes(), was = o.at(); if (back[was]) o.go(was, {}); return; }
      if (s0.mode === 'body') eat = Date.now();   /* the tap that a drag on a tile would end with is not a tap */
      if (e.type === 'pointerup' && e.clientY !== s0.ring[s0.ring.length - 1].y) sample(s0, e);
      var v = e.type === 'pointerup' ? speed(s0.ring, stamp(e)) : 0;   /* px per ms, down is positive */
      var s = sizes(), names = order(s), fl = { velocity: v };
      if (!names.length) return;
      /* (a touch the browser took for itself ends in pointercancel: that is not a tap, and a tap here sends the sheet up a size) */
      if (s0.mode === 'handle' && moved < 6 && e.type === 'pointercancel') { var was0 = o.at(), sz0 = sizes(); if (sz0[was0]) o.go(was0, {}); return; }
      if (s0.mode === 'handle' && moved < 6) {
        if (o.tap) { o.tap(); return; }
        var at = o.at(), k = names.indexOf(at);
        o.go(k < 0 ? names[0] : k === names.length - 1 ? names[Math.max(0, k - 1)] : names[k + 1], {});
        return;
      }
      /* a hard flick down on a handle closes from any height, in one go (it slides out at the finger's speed) */
      if (v > 0.8 && s0.mode === 'handle' && o.close) { close(v); return; }
      if (Math.abs(v) > 0.45) {
        /* a flick: down, on to the next size below where the finger let go (below the smallest, it closes); up, to the tallest */
        if (v > 0) {
          var below = names.filter(function (n) { return s[n] < hgt - 4; });
          if (!below.length) { close(v); return; }
          o.go(below[below.length - 1], fl);
        } else o.go(names[names.length - 1], fl);
        return;
      }
      if (o.close && hgt < s[names[0]] * 0.7) { close(0); return; }
      var best = names[0];
      names.forEach(function (n) { if (Math.abs(hgt - s[n]) < Math.abs(hgt - s[best])) best = n; });
      /* pulled up past about a third of the way to the full screen, or by a thumb's reach (96 px): that is what was meant.
         A slow pull of 140 px on a tall phone used to fall back to half, which reads as a list that will not scroll. */
      var base = Math.max(s0.h, s.half || 0);
      if (s.full && hgt > s0.h + 20 && hgt > base + Math.min((s.full - base) * 0.35, 96)) best = 'full';
      /* and pulled down from the full screen by a third of the way to half: down, not back up */
      if (best === 'full' && s.half && s0.h >= s.full - 4 && hgt < s.full - (s.full - s.half) * 0.35) best = 'half';
      o.go(best, fl);
    }
    handles.forEach(function (n) {
      n.addEventListener('pointerdown', onHandle);
      n.addEventListener('pointermove', move);
      n.addEventListener('pointerup', up);
      n.addEventListener('pointercancel', up);
    });
    /* The content listens on the sheet (it can be drawn again inside); a drag that has taken the sheet keeps the page from
       scrolling (touchmove is cancelled while it lasts), and the tap it would end with is dropped. */
    function done() { if (!st && liveGrab === live) liveGrab = null; }
    var live = {
      move: function (e) { if (st && st.host) move(e); done(); },
      up: function (e) { if (st && st.host) up(e); done(); },
      cancel: function (e) { if (st && st.host && e.pointerId === st.id) { if (st.on) up(e); else st = null; } done(); }
    };
    var host = o.host || (handles[0] && handles[0].parentElement) || bodyEl();
    if (host && (o.body || o.handle)) {
      /* The click a drag on a tile would end with is dropped (eat). Only that one: a phone sends no click after a drag,
         so the mark is taken off by the next press and can never swallow the tap that follows. */
      host.addEventListener('pointerdown', function () { eat = 0; }, true);
      host.addEventListener('pointerdown', function (e) { if (o.sheet && o.sheet.moving) tapOnMoving(e, o.sheet.moving); }, true);
      host.addEventListener('pointerdown', onBody);
      host.addEventListener('touchmove', function (e) { if (st && st.on && st.mode === 'body' && e.cancelable) e.preventDefault(); }, { passive: false });
      host.addEventListener('click', function (e) { if (eat && Date.now() - eat < 400) { eat = 0; e.preventDefault(); e.stopPropagation(); } }, true);
    }
    grabs.push(lost);
    lostListen();
    return { busy: function () { return !!(st && st.on); }, held: function () { return !!st; }, cancel: function () { st = null; global.clearTimeout(dog); done(); } };
  }

  /* ---------- A sheet that sizes itself: its own height, a peek, full ----------
     For a box that rises from the bottom and is as tall as its content (capped by its stylesheet max-height): popover
     sheets, dialogs, pickers. It rests at its own height ('half'), at a peek when that is tall, or at full (the whole
     room, whatever it holds); pulled or flicked down it closes. One driver per box; calling again on
     the next open puts it back at its own height.

       LE.motion.drive(el, {
         handle: function (target) { return true; },   // the grip and the header: drags there always move the sheet
         on: function () { return true; },              // is it a sheet now (a phone)
         room: function () { return px; },              // optional: the most it may show (default: the window less 8px)
         close: function () {}                          // close it (called once it has slid out)
       });                                              // el._snap says where it rests: 'peek', 'half' or 'full' */
  function sizes(el, o) {
    var hs = el.style.height, ms = el.style.maxHeight, vh = o && o.room ? o.room() : global.innerHeight - 8;
    el.style.height = ''; el.style.maxHeight = '';
    var nat = el.offsetHeight;
    el.style.height = hs; el.style.maxHeight = ms;
    /* pulled up it always reaches the full screen, also when what it holds is short (owner, 11 Dec 2026) */
    var full = vh, half = Math.min(nat, full), out = { half: half };
    if (full > half + 24) out.full = full;
    var peek = Math.round(Math.min(global.innerHeight * 0.3, vh * 0.4));
    if (half > peek + 64) out.peek = peek;
    return out;
  }
  function drive(el, o) {
    o = o || {};
    el._snap = 'half';
    if (el._sheetDrv) { if (el._sheetDrv.moving()) el._sheetDrv.jump(el._sheetDrv.visible()); el._sheetDrv.forget(); }
    el.style.height = ''; el.style.maxHeight = '';
    if (el._sheetDrv) return el._sheetDrv;
    var drv = el._sheetDrv = sheet(el, {
      max: function () { return sizes(el, o).full || sizes(el, o).half; },
      /* at its own height the box sizes itself again (its content can change); other sizes are fixed */
      onRest: function (px) { if (!px || (el._snap === 'half' && Math.abs(px - sizes(el, o).half) < 2)) { el.style.height = ''; el.style.maxHeight = ''; drv.forget(); } }
    });
    grab({
      sheet: drv, host: el, body: el, handle: o.handle,
      on: function () { return !el.hidden && el.isConnected && (!o.on || o.on()); },
      sizes: function () { return sizes(el, o); },
      at: function () { return el._snap || 'half'; },
      shown: function () { if (!drv.moving()) drv.forget(); return drv.visible(); },
      begin: function () { el.style.maxHeight = 'none'; },
      go: function (name, fl) { var s = sizes(el, o); el._snap = name; el.style.maxHeight = 'none'; drv.snap(s[name] || s.half, { velocity: fl.velocity }); },
      close: function (fl) { drv.snap(0, { velocity: fl.velocity, done: o.close }); }
    });
    /* The phone is turned, or the window resized, while it rests at a size it was dragged to: that height was measured
       for the old screen (a sheet at full, turned on its side, was twice as tall as the screen, its close button out of
       reach). It takes the same rest on the new screen; where it is no longer a sheet, its stylesheet sizes it again. */
    global.addEventListener('resize', function () {
      if (!el.isConnected || drv.moving() || !(el.style.height || el.style.maxHeight)) return;
      var live = !el.hidden && (!o.on || o.on()), s = live ? sizes(el, o) : {}, n = el._snap;
      if (live && n !== 'half' && s[n]) { drv.jump(s[n]); return; }
      el._snap = 'half'; el.style.height = ''; el.style.maxHeight = ''; drv.forget();
    });
    return drv;
  }

  /* ---------- A full-height sheet: a gallery or a set-up that opens over the page on a phone ----------
     It opens at the height its stylesheet gives it (the window less 8px), rests there or at a little over half, its
     content scrolls at full, and pulled or flicked down it closes. Adds the grip (.le-grip, app.css) unless given one.
       LE.motion.tall(el, { mq: '(max-width: 760px)', grip: node, head: node, on: function () {}, close: function () {} }) */
  function tall(el, o) {
    if (!global.matchMedia) return;
    var mq = global.matchMedia(o.mq || '(max-width: 760px)'), at = 'full', grip = o.grip;
    if (!grip) {
      grip = document.createElement('div');
      grip.className = 'le-grip';
      grip.setAttribute('aria-hidden', 'true');
      el.appendChild(grip);
    }
    function sizes() { var vh = global.innerHeight; return { half: Math.round(vh * 0.6), full: vh - 8 }; }
    var drv = sheet(el, {
      max: function () { return sizes().full; },
      onRest: function (px) { if (px && at === 'full') { el.style.height = ''; drv.forget(); } }   /* at full the stylesheet sizes it (a turned phone) */
    });
    function fit() { el.classList.toggle('le-is-sheet', mq.matches); if (!mq.matches) { at = 'full'; el.style.height = ''; drv.forget(); } }
    fit();
    if (mq.addEventListener) mq.addEventListener('change', fit);
    grab({
      sheet: drv, handles: [grip, o.head], host: el, body: el,
      on: function () { return mq.matches && el.isConnected && (!o.on || o.on()); },
      sizes: sizes,
      at: function () { return at; },
      shown: function () { if (!drv.moving()) drv.forget(); return drv.visible(); },
      go: function (name, fl) { at = name; drv.snap(sizes()[name], { velocity: fl.velocity }); },
      close: function (fl) { drv.snap(0, { velocity: fl.velocity, done: function () { el.style.visibility = 'hidden'; o.close(); } }); }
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
    sheet: sheet, grab: grab, drive: drive, tall: tall, settle: settle, skeleton: skeleton, reveal: reveal, arrive: arrive, progress: progress, during: during
  };
})(typeof window !== 'undefined' ? window : this);

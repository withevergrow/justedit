/* JustEdit studio: the full-screen photo workspace used by Remove objects (le-studio-eraser.js) and Enhance photo
 * (le-studio-enhance.js). Module "bench" in le-studio-lazy.js.  window.LEBench
 *
 * On a phone the panel is a sheet over the bottom of the photo: its grip and its content drag it to a peek, half or the whole
 * screen (LE.motion.grab, le-motion.js). It never closes the editor: only Close does, and it asks first.
 *
 * It draws one photo on a large stage with zoom, pan, pinch and a before-and-after slider, beside a panel the tool fills.
 * It knows nothing about what the tool does and never touches the design.
 *
 *   LEBench.open({
 *     title, sub, label,          heading, the line under it, the dialog's accessible name
 *     actions: [{ id, label, icon, gold, fn }]   buttons at the right of the top bar
 *     width, height               the photo's size in pixels
 *     paint(x, v)                 draw the photo: the context is already in photo pixels
 *     before(x, v)                draw the "before" photo the same way (shown left of the slider)
 *     over(x, v)                  draw on top, in screen pixels (brush ring, outlines); v has px(X), py(Y)
 *     side(el, W), bar(el, W)     fill the panel and the bar under the stage
 *     pointer: { down(p, e), move(p, e), up(p, e, cancelled), hover(p | null, e) }   p = { x, y } in photo pixels;
 *                                 down() returns true to take the gesture, otherwise it pans
 *     key(e)                      true when handled
 *     dirty()                     true when closing would lose work
 *     closed()                    called once when it has gone
 *   }) -> W
 *   W: { root, stage, side, bar, draw(), view(), toPhoto(cx, cy), zoom(z | 'fit'), compare(on), comparing(), busy(text, frac, cancel),
 *        status(text, warn), ask(html, [{ label, gold, fn }]), hideAsk(), action(id) -> button, close(result), done: Promise<result> }
 */
(function () {
  'use strict';
  if (window.LEBench) return;
  var OPEN = null;

  function esc(s) { return String(s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
  function ic(n) { var c = window.LEStudio; return c && c.ic ? c.ic(n) : ''; }
  function btn(label, cls, icon) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'btn ' + (cls || 'btn-ghost btn-sm');
    b.innerHTML = (icon ? ic(icon) : '') + '<span>' + esc(label) + '</span>';
    return b;
  }

  function open(o) {
    if (OPEN) OPEN.close(null);
    var root = document.createElement('div'), st = { zoom: 'fit', pan: { x: 0, y: 0 }, compare: false, split: 0.5, resolve: null, confirming: false };
    var ret = document.activeElement, overflow = document.documentElement.style.overflow;
    root.className = 'bench'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', o.label || o.title);
    root.innerHTML =
      '<header class="bench-top"><button type="button" class="btn btn-ghost btn-sm" data-act="cancel">' + ic('x') + '<span>Close</span></button>' +
        '<h2 class="bench-title">' + esc(o.title) + '<small>' + esc(o.sub || '') + '</small></h2><span class="bench-acts"></span></header>' +
      '<div class="bench-main"><div class="bench-stagewrap"><div class="bench-stage" tabindex="0"><canvas aria-hidden="true"></canvas>' +
        '<div class="bench-busy" role="status" aria-live="polite" hidden><p></p><div class="bench-bar"><i></i></div><button type="button" class="btn btn-ghost btn-sm" data-act="stop">' + ic('x') + '<span>Stop</span></button></div></div>' +
        '<div class="bench-view" role="toolbar" aria-label="View"><span class="bench-tools"></span><span class="bench-sp"></span>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-act="compare" aria-pressed="false">' + ic('compare') + '<span>Before and after</span></button>' +
          '<span class="bench-zoom" role="group" aria-label="Zoom"><button type="button" data-z="fit" aria-pressed="true">Fit</button><button type="button" data-z="1" aria-pressed="false">100%</button><button type="button" data-z="3" aria-pressed="false">300%</button></span></div></div>' +
      '<aside class="bench-side"><div class="bench-grip" aria-hidden="true"></div><p class="bench-status" aria-live="polite"></p><div class="bench-ask" role="alertdialog" aria-label="Question" hidden></div><div class="bench-body"></div><p class="bench-priv">' + esc(o.sub || '') + '</p></aside></div>';   /* the line under the title, where a phone has no room for it */
    document.body.appendChild(root);
    document.body.classList.add('bench-open');   /* studio-bench.css: the studio's message bar shows above the workspace */
    document.documentElement.style.overflow = 'hidden';
    var stage = root.querySelector('.bench-stage'), cv = stage.querySelector('canvas');
    stage.setAttribute('aria-label', o.stageLabel || 'Your photo. Scroll or pinch to zoom. Keys: plus, minus, 0 to fit, arrows to move, C for before and after.');
    var stop = null, onWide = null;

    var W = {
      root: root, stage: stage, side: root.querySelector('.bench-body'), bar: root.querySelector('.bench-tools'),
      draw: draw, view: view, toPhoto: toPhoto, zoom: zoom, compare: compare, comparing: function () { return st.compare; },
      busy: busy, status: status, ask: ask, hideAsk: hideAsk, close: close, btn: btn, cancel: cancel,
      action: function (id) { return root.querySelector('.bench-acts [data-id="' + id + '"]'); },
      done: new Promise(function (r) { st.resolve = r; })
    };
    OPEN = W;

    (o.actions || []).forEach(function (a) {
      var b = btn(a.label, a.gold ? 'btn-gold btn-sm' : 'btn-ghost btn-sm', a.icon);
      b.setAttribute('data-id', a.id);
      b.onclick = function () { a.fn(W, b); };
      root.querySelector('.bench-acts').appendChild(b);
    });

    /* ---------- view ---------- */
    function view() {
      var r = stage.getBoundingClientRect(), fit = Math.min((r.width - 24) / o.width, (r.height - 24) / o.height);
      var s = Math.max(0.01, st.zoom === 'fit' ? fit : st.zoom), x = r.width / 2 + st.pan.x - o.width * s / 2, y = r.height / 2 + st.pan.y - o.height * s / 2;
      return { s: s, x: x, y: y, W: r.width, H: r.height, px: function (X) { return x + X * s; }, py: function (Y) { return y + Y * s; } };
    }
    var raf = 0;
    function draw() { if (!raf) raf = requestAnimationFrame(function () { raf = 0; if (OPEN === W) paint(); }); }
    function paint() {
      var dpr = Math.min(2, window.devicePixelRatio || 1), v = view(), w = Math.max(1, Math.round(v.W * dpr)), h = Math.max(1, Math.round(v.H * dpr));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      var x = cv.getContext('2d'), pw = o.width * v.s, ph = o.height * v.s, cut = v.x + pw * st.split;
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h);
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.imageSmoothingQuality = 'high'; x.imageSmoothingEnabled = v.s < 2;
      function layer(fn, x0, x1) {
        x.save(); x.beginPath(); x.rect(x0, v.y, x1 - x0, ph); x.clip();
        x.translate(v.x, v.y); x.scale(v.s, v.s); fn(x, v); x.restore();
      }
      layer(o.paint, st.compare && o.before ? cut : v.x, v.x + pw);
      if (st.compare && o.before) {
        layer(o.before, v.x, cut);
        x.fillStyle = '#fff'; x.fillRect(cut - 1, v.y, 2, ph);
        var my = Math.max(40, Math.min(v.H - 40, v.y + ph / 2));
        x.save(); x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 8; x.beginPath(); x.arc(cut, my, 17, 0, Math.PI * 2); x.fill(); x.restore();
        x.strokeStyle = '#1D1D1F'; x.lineWidth = 2; x.beginPath();
        x.moveTo(cut - 5, my - 5); x.lineTo(cut - 10, my); x.lineTo(cut - 5, my + 5); x.moveTo(cut + 5, my - 5); x.lineTo(cut + 10, my); x.lineTo(cut + 5, my + 5); x.stroke();
        tag(x, 'Before', Math.max(v.x, 0) + 8, Math.max(v.y, 0) + 8, 'left'); tag(x, 'After', Math.min(v.x + pw, v.W) - 8, Math.max(v.y, 0) + 8, 'right');
      } else if (o.over) o.over(x, v);
    }
    function tag(x, t, X, Y, side) {
      x.font = '600 12px system-ui,sans-serif'; x.textBaseline = 'middle'; x.textAlign = 'left';
      var tw = x.measureText(t).width + 16, l = side === 'right' ? X - tw : X;
      x.fillStyle = 'rgba(0,0,0,.6)'; x.beginPath(); if (x.roundRect) x.roundRect(l, Y, tw, 24, 12); else x.rect(l, Y, tw, 24); x.fill();
      x.fillStyle = '#fff'; x.fillText(t, l + 8, Y + 12.5);
    }
    function toPhoto(cx, cy) { var r = stage.getBoundingClientRect(), v = view(); return { x: (cx - r.left - v.x) / v.s, y: (cy - r.top - v.y) / v.s }; }
    function zoom(z) {
      st.zoom = z === 'fit' ? 'fit' : Math.max(0.02, Math.min(16, z));
      if (z === 'fit') st.pan = { x: 0, y: 0 };
      root.querySelectorAll('.bench-zoom button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-z') === String(st.zoom))); });
      draw();
    }
    function zoomAt(s, cx, cy) {   /* keep the point under the pointer where it is */
      var p = toPhoto(cx, cy), r = stage.getBoundingClientRect();
      s = Math.max(0.02, Math.min(16, s));
      st.pan = { x: cx - r.left - r.width / 2 + o.width * s / 2 - p.x * s, y: cy - r.top - r.height / 2 + o.height * s / 2 - p.y * s };
      zoom(s);
    }
    function compare(on) { st.compare = !!on && !!o.before; root.querySelector('[data-act="compare"]').setAttribute('aria-pressed', String(st.compare)); draw(); }

    /* ---------- the pointer ---------- */
    var pts = {}, pinch = null, g = null;   /* g: { mode: 'tool' | 'pan' | 'split', … } */
    function count() { return Object.keys(pts).length; }
    stage.addEventListener('pointerdown', function (e) {
      if (e.target.closest && e.target.closest('.bench-busy')) return;
      try { stage.setPointerCapture(e.pointerId); } catch (x) { /* a test's made-up pointer */ }
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (count() === 2) {
        if (g && g.mode === 'tool' && o.pointer.up) o.pointer.up(toPhoto(e.clientX, e.clientY), e, true);
        var ids = Object.keys(pts), a = pts[ids[0]], b = pts[ids[1]];
        g = null; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: view().s, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
        return;
      }
      if (count() > 2) return;
      var v = view(), r = stage.getBoundingClientRect(), p = toPhoto(e.clientX, e.clientY);
      if (st.compare && Math.abs(e.clientX - r.left - (v.x + o.width * v.s * st.split)) < 28) g = { mode: 'split' };
      else if (e.button === 0 && !st.space && !st.compare && o.pointer && o.pointer.down && o.pointer.down(p, e)) g = { mode: 'tool' };
      else { g = { mode: 'pan', x: e.clientX, y: e.clientY, pan: { x: st.pan.x, y: st.pan.y } }; if (st.zoom === 'fit') st.zoom = v.s; stage.classList.add('is-panning'); }
    });
    stage.addEventListener('pointermove', function (e) {
      if (pts[e.pointerId]) pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (pinch && count() === 2) {
        var ids = Object.keys(pts), a = pts[ids[0]], b = pts[ids[1]], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        zoomAt(pinch.s * Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, pinch.d), mx, my);
        st.pan.x += mx - pinch.mx; st.pan.y += my - pinch.my; pinch.mx = mx; pinch.my = my; draw();
        return;
      }
      var p = toPhoto(e.clientX, e.clientY);
      if (!g) { if (o.pointer && o.pointer.hover) o.pointer.hover(p, e); return; }
      if (g.mode === 'split') { var v = view(), r = stage.getBoundingClientRect(); st.split = Math.max(0, Math.min(1, (e.clientX - r.left - v.x) / (o.width * v.s))); draw(); }
      else if (g.mode === 'pan') { st.pan.x = g.pan.x + e.clientX - g.x; st.pan.y = g.pan.y + e.clientY - g.y; draw(); }
      else if (o.pointer.move) {
        var all = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
        if (all && all.length > 1) all.forEach(function (q) { o.pointer.move(toPhoto(q.clientX, q.clientY), q); }); else o.pointer.move(p, e);
      }
    });
    function end(e) {
      if (!pts[e.pointerId]) return;
      delete pts[e.pointerId];
      if (count() < 2) pinch = null;
      stage.classList.remove('is-panning');
      if (g && g.mode === 'tool' && o.pointer.up) o.pointer.up(toPhoto(e.clientX, e.clientY), e, e.type === 'pointercancel');
      g = null;
    }
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', end);
    stage.addEventListener('pointerleave', function (e) { if (!g && o.pointer && o.pointer.hover) o.pointer.hover(null, e); });
    stage.addEventListener('wheel', function (e) { e.preventDefault(); zoomAt(view().s * Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); }, { passive: false });

    /* ---------- keys ---------- */
    function field(t) { return t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t.type !== 'range' && t.type !== 'checkbox' && t.type !== 'radio'); }
    function onKey(e) {
      if (OPEN !== W) return;
      e.stopPropagation();   /* the studio's own shortcuts stay off while this is open */
      if (e.key === 'Escape') { e.preventDefault(); cancel(); return; }
      if (e.key === 'Tab') {
        var f = Array.prototype.filter.call(root.querySelectorAll('button:not([disabled]),input:not([disabled]),[tabindex="0"]'), function (n) { return n.offsetParent !== null; });
        if (!f.length) return;
        var at = f.indexOf(document.activeElement);
        if (e.shiftKey && at <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && (at < 0 || at === f.length - 1)) { e.preventDefault(); f[0].focus(); }
        return;
      }
      if (field(e.target)) return;
      if (o.key && o.key(e)) { e.preventDefault(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var onStage = e.target === stage || e.target === document.body, r = stage.getBoundingClientRect(), mx = r.left + r.width / 2, my = r.top + r.height / 2, step = e.shiftKey ? 80 : 24;
      if (e.key === ' ' && onStage) st.space = true;
      else if (e.key === '+' || e.key === '=') zoomAt(view().s * 1.25, mx, my);
      else if (e.key === '-') zoomAt(view().s / 1.25, mx, my);
      else if (e.key === '0') zoom('fit');
      else if (e.key === 'c' || e.key === 'C') compare(!st.compare);
      else if (onStage && e.key === 'ArrowLeft') { st.pan.x += step; draw(); }
      else if (onStage && e.key === 'ArrowRight') { st.pan.x -= step; draw(); }
      else if (onStage && e.key === 'ArrowUp') { st.pan.y += step; draw(); }
      else if (onStage && e.key === 'ArrowDown') { st.pan.y -= step; draw(); }
      else return;
      e.preventDefault();
    }
    function onKeyUp(e) { if (e.key === ' ') st.space = false; }
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('keyup', onKeyUp, true);
    var ro = null;
    if (window.ResizeObserver) { ro = new ResizeObserver(draw); ro.observe(stage); }
    window.addEventListener('resize', draw);

    /* ---------- the phone's sheet ---------- */
    var sheetTo = null;   /* (size) -> the sheet rests there, on a phone */
    (function () {
      var M = window.LE && window.LE.motion, pane = root.querySelector('.bench-side'), main = root.querySelector('.bench-main');
      if (!M || !M.sheet || !M.grab || !window.matchMedia) return;
      var mq = matchMedia('(max-width: 767px)'), at = 'half';
      function sizes() {
        var half = Math.round(innerHeight * 0.42), out = { half: half, full: main.clientHeight - 8 };
        if (half > 210) out.peek = 124;
        return out;
      }
      var drv = M.sheet(pane, { root: root, prop: '--bench-sheet-h', max: function () { return sizes().full; }, onReserve: draw });
      function go(name, fl) { at = name; root.setAttribute('data-sheet', name); drv.snap(sizes()[name] || sizes().half, { velocity: (fl && fl.velocity) || 0 }); }
      root.setAttribute('data-sheet', at);
      M.grab({
        sheet: drv, handles: [pane.querySelector('.bench-grip')], host: pane, body: pane,
        on: function () { return mq.matches; },
        sizes: sizes, at: function () { return at; },
        shown: function () { if (!drv.moving()) drv.forget(); return drv.visible(); },
        go: go
      });
      sheetTo = function (name) { if (mq.matches && at !== name) go(name); };
      W.sheet = function (name) { if (name && sheetTo) sheetTo(name); return at; };
      /* turned to landscape or made wide: back to the stylesheet's own height */
      onWide = function () { if (!mq.matches) { root.style.removeProperty('--bench-sheet-h'); pane.style.height = ''; } else if (at !== 'half' || root.style.getPropertyValue('--bench-sheet-h')) { drv.forget(); go(at); } };
      window.addEventListener('resize', onWide);
    })();

    /* ---------- messages ---------- */
    var wave = null;
    function busy(text, frac, onStop) {
      var n = root.querySelector('.bench-busy'), bar = n.querySelector('.bench-bar');
      stop = onStop || null;
      root.classList.toggle('is-busy', !!text);
      /* the wave over the part of the photo that is in view (docs/FEEDBACK.md) */
      if (text && !wave && window.LE && LE.aiWorking) wave = LE.aiWorking(stage, { delay: 120, before: n, rect: function () {
        var r = stage.getBoundingClientRect(), v = view(), x = Math.max(0, v.x), y = Math.max(0, v.y);
        return { left: r.left + x, top: r.top + y, width: Math.min(r.width, v.x + o.width * v.s) - x, height: Math.min(r.height, v.y + o.height * v.s) - y };
      } });
      else if (!text && wave) { wave.done(); wave = null; }
      n.hidden = !text;
      if (!text) return;
      /* the thinking orb over the words */
      if (window.LE && LE.fb && LE.fb.think && !n.querySelector('.bench-orb')) { var orb = document.createElement('span'); orb.className = 'bench-orb'; LE.fb.think(n.insertBefore(orb, n.firstChild), '', 24); }
      n.querySelector('p').textContent = text;
      bar.classList.toggle('is-ind', frac == null);
      bar.querySelector('i').style.width = frac == null ? '' : Math.round(Math.max(0, Math.min(1, frac)) * 100) + '%';
      n.querySelector('[data-act="stop"]').hidden = !stop;
    }
    function status(t, warn) { var s = root.querySelector('.bench-status'); s.textContent = t || ''; s.hidden = !t; s.classList.toggle('is-warn', !!warn); if (t && warn) unpeek(); }
    function unpeek() { if (sheetTo && root.getAttribute('data-sheet') === 'peek') sheetTo('half'); }   /* something to read: not under a folded sheet */
    function ask(html, buttons) {
      var a = root.querySelector('.bench-ask');
      a.innerHTML = '<p>' + html + '</p>'; a.hidden = false; unpeek();
      var row = document.createElement('div'); row.className = 'bench-askrow';
      buttons.forEach(function (x) { var b = btn(x.label, x.gold ? 'btn-gold btn-sm' : 'btn-ghost btn-sm'); if (x.id) b.setAttribute('data-id', x.id); b.onclick = function () { hideAsk(); if (x.fn) x.fn(); }; row.appendChild(b); });
      a.appendChild(row);
      var first = row.querySelector('button'); if (first) first.focus();
      if (a.scrollIntoView) a.scrollIntoView({ block: 'nearest' });
    }
    function hideAsk() { var a = root.querySelector('.bench-ask'); a.hidden = true; a.innerHTML = ''; st.confirming = false; }
    function cancel() {
      if (st.confirming || !(o.dirty && o.dirty())) { close(null); return; }
      ask('<b>Close without using your changes?</b> Your design stays as it was.', [{ label: 'Keep editing', id: 'keep', gold: true, fn: function () { stage.focus(); } }, { label: 'Discard changes', id: 'discard', fn: function () { close(null); } }]);
      st.confirming = true;
    }
    function close(result) {
      if (OPEN !== W) return;
      OPEN = null;
      if (wave) wave.stop();
      document.removeEventListener('keydown', onKey, true); document.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('resize', draw);
      if (onWide) window.removeEventListener('resize', onWide);
      if (ro) ro.disconnect();
      root.remove();
      if (!document.querySelector('.bench')) document.body.classList.remove('bench-open');
      document.documentElement.style.overflow = overflow || '';
      if (o.closed) o.closed(result);
      if (ret && ret.isConnected && ret.focus) { try { ret.focus(); } catch (e) { /* gone */ } }
      st.resolve(result);
    }

    root.querySelector('[data-act="cancel"]').onclick = cancel;
    root.querySelector('[data-act="compare"]').onclick = function () { compare(!st.compare); };
    root.querySelector('[data-act="compare"]').hidden = !o.before;
    root.querySelector('[data-act="stop"]').onclick = function () { if (stop) stop(); };
    root.querySelectorAll('.bench-zoom button').forEach(function (b) { b.onclick = function () { var z = b.getAttribute('data-z'); zoom(z === 'fit' ? 'fit' : +z); }; });
    status('');
    if (o.side) o.side(W.side, W);
    if (o.bar) o.bar(W.bar, W);
    draw();
    stage.focus({ preventScroll: true });
    return W;
  }

  window.LEBench = { open: open, current: function () { return OPEN; }, btn: btn };
})();

/* JustEdit Design Studio: the pen tool and Edit points (docs/VECTOR.md). Deferred module "pen" (le-studio-lazy.js);
   styles studio-pen.css (prefix sxv-). The geometry is le-vector.js (LE.vector); a drawn shape is an ordinary shape layer
   { type: 'shape', shape: 'vector', params: { d, vw, vh } } that le-objects.js draws.

   - Pen (scene tool 'vpen', command penStart): a click adds a corner, press and drag pulls out a curve (Alt moves only the
     leaving handle, Shift snaps to 15°). The next segment follows the pointer; the first point closes the shape. Enter or a
     double-click finishes an open line, Backspace (or Ctrl+Z) removes the last point, Esc finishes what is drawn and a
     second Esc puts the pen down. Nothing is in the document until the path is finished: one path is one undo step.
   - Edit points (scene tool 'vpts', command editPoints): every anchor of the selected shape, and the handles of the
     selected ones. Drag a point or a handle, click the outline to add a point, double-click a point to switch corner and
     smooth, Delete removes, arrows nudge (Shift = 10), drag on empty space selects several. Any library shape is first
     turned into a vector shape in place; that step joins the first edit in history and is taken back when nothing was
     edited. Every drag or action is one undo step; the layer box always hugs the outline (LE.vector.toLayer).
   - toVector turns the selected shapes into vector shapes without opening the editor.
   Both tools share one overlay over the canvas (it does its own hit testing, nearest first, 22 px reach on touch) and one
   labelled bar on the stage. Public: window.LEStudioPen (start, edit, stop, state). Nothing here is stored or fetched. */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var H = P._hooks = P._hooks || {};
  var CMDS = P._cmds = P._cmds || {};
  if (!LE || !LE.vector || !LE.vector.toLayer || window.LEStudioPen) return;
  var V = LE.vector;
  function hook(n, f) { (H[n] = H[n] || []).push(f); }

  var PEN = 'vpen', PTS = 'vpts';
  var MAX_PTS = 3000;          /* more anchors than this are not edited by hand */
  var FILL = '#7457F0';        /* the studio's fill for a new shape (le-studio.js addShape) */
  var INK = '#17131F';
  var ICONS = {
    'vp-pen': '<path d="M12 3l5.5 9.5L14 19h-4l-3.5-6.5z"/><path d="M12 3v9"/><circle cx="12" cy="13.2" r="1.2"/><path d="M9.5 21.5h5"/>',
    'vp-points': '<path d="M5 18C6 10 12 6 19 6"/><rect x="3" y="16" width="4" height="4" rx=".6"/><rect x="17" y="4" width="4" height="4" rx=".6"/><path d="M9 9.5l4 5.5" opacity=".6"/><circle cx="13.6" cy="15.8" r="1.3"/>'
  };
  function regIcons(c) { if (c && c.I) Object.keys(ICONS).forEach(function (k) { if (!c.I[k]) c.I[k] = ICONS[k]; }); }

  /* ---------- Small helpers ---------- */
  function el(tag, cls, attrs, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    Object.keys(attrs || {}).forEach(function (a) { if (attrs[a] != null) n.setAttribute(a, attrs[a]); });
    if (text != null) n.textContent = text;
    return n;
  }
  function stop(e) { e.stopPropagation(); }
  function hyp(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  function r1(v) { return Math.round(v * 10) / 10; }
  function snapTo(a, b, step) {
    var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    var ang = Math.round(Math.atan2(dy, dx) / step) * step;
    return [a[0] + Math.cos(ang) * len, a[1] + Math.sin(ang) * len];
  }
  function snap15(a, b) { return snapTo(a, b, Math.PI / 12); }
  function coarse(e) { return !!e && (e.pointerType === 'touch' || e.pointerType === 'pen'); }
  function reach(e) { return coarse(e) ? 22 : 9; }        /* points and handles: a 44 px target on touch */
  function reachSeg(e) { return coarse(e) ? 16 : 6; }     /* the outline */
  function hasHandles(pts) { return pts.some(function (a) { return a.hi || a.ho; }); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  /* ---------- Page coordinates: the page ↔ the canvas element (zoom and pan included) ---------- */
  function view(c) {
    var s = c.scene;
    if (s._docToCss) { var o = s._docToCss(0, 0), u = s._docToCss(1, 0); return { k: (u.x - o.x) || 1, x: o.x, y: o.y }; }
    var pr = s.pageRect(), r = s.el.getBoundingClientRect(), d = c.doc();
    return { k: pr.width / d.width || 1, x: pr.left - r.left, y: pr.top - r.top };
  }
  function cssOf(v, x, y) { return [x * v.k + v.x, y * v.k + v.y]; }
  function cssAt(c, e) { var r = c.scene.el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  function docOf(v, q) { return [(q[0] - v.x) / v.k, (q[1] - v.y) / v.k]; }
  function pathCss(v, paths) { return V.toD(V.map(paths, function (x, y) { return cssOf(v, x, y); }), 1); }
  function move(n, q) { n.style.transform = 'translate(' + r1(q[0]) + 'px,' + r1(q[1]) + 'px)'; }

  /* ---------- History: one undo step for a whole drag or action ---------- */
  var seq = 0;
  function session(c) {
    var s = c.scene;
    return {
      key: 'sxp' + (++seq), n: s._hist ? s._hist.undo.length : 0, used: false,
      seal: function () {
        if (!this.used) return;
        this.used = false;
        var h = s._hist;
        if (h && h.undo.length > this.n + 1) h.undo.splice(this.n + 1);
        if (s._endHist) s._endHist();
        joinConversion(c);
        if (c.onHistory) c.onHistory({ canUndo: s.canUndo(), canRedo: s.canRedo() });
        if (c.markDirty) c.markDirty();
      }
    };
  }

  /* ---------- The overlay, the bar and the live region (shared by both tools) ---------- */
  var T = { c: null, mode: null, ov: null, svg: null, nodes: null, knobs: null, tip: null, live: null, bar: null };
  var PN = { pts: [], g: null, cur: null, hot: false, lastId: null, tap: null };
  var ED = { id: null, sel: [], g: null, conv: null, sig: '', click: null, nudge: null, raf: 0, ghost: null };

  function say(msg) { var n = T.live; if (!n) return; n.textContent = ''; setTimeout(function () { if (T.live === n) n.textContent = msg; }, 20); }

  function mount(c, mode) {
    unmount();
    regIcons(c);
    T.c = c; T.mode = mode;
    var ov = T.ov = el('div', 'sxv-ov', { 'data-mode': mode });
    T.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    T.svg.setAttribute('class', 'sxv-svg');
    T.svg.setAttribute('aria-hidden', 'true');
    T.nodes = el('div', 'sxv-nodes');
    T.knobs = el('div', 'sxv-nodes sxv-knobs');
    T.tip = el('span', 'sxv-tip', { hidden: '', 'aria-hidden': 'true' }, 'Close shape');
    ov.appendChild(T.svg); ov.appendChild(T.nodes); ov.appendChild(T.knobs); ov.appendChild(T.tip);
    T.live = el('div', 'sxv-live', { role: 'status', 'aria-live': 'polite' });
    c.scene.el.appendChild(ov);
    c.scene.el.appendChild(T.live);
    ov.addEventListener('pointerdown', function (e) { onDown(c, e); });
    ov.addEventListener('pointermove', function (e) { stop(e); if (T.mode === 'pen') penMove(c, e); else ptsMove(c, e); });
    ov.addEventListener('pointerup', function (e) { stop(e); if (T.mode === 'pen') penUp(c, e); else ptsUp(c, e); });
    ov.addEventListener('pointercancel', function (e) { stop(e); if (T.mode === 'pen') penUp(c, e, true); else ptsUp(c, e, true); });
    ov.addEventListener('pointerleave', function () { if (T.mode === 'pen' && !PN.g && PN.cur) { PN.cur = null; PN.hot = false; renderPen(c); } else if (T.mode === 'pts' && ED.ghost) { ED.ghost = null; syncPts(c); } });
    ov.addEventListener('dblclick', stop);
    ov.addEventListener('click', stop);
    ov.addEventListener('contextmenu', function (e) { e.preventDefault(); e.stopPropagation(); });
    if (mode === 'pts') bindNodes(c);
    buildBar(c, mode);
  }
  function unmount() {
    if (ED.raf) { cancelAnimationFrame(ED.raf); ED.raf = 0; }
    if (T.ov) T.ov.remove();
    if (T.live) T.live.remove();
    if (T.bar) T.bar.remove();
    T.ov = T.svg = T.nodes = T.knobs = T.tip = T.live = T.bar = null;
    T.mode = null;
  }
  function onDown(c, e) {
    /* Space-drag and the middle button pan the page: the canvas's own gesture, so the event is left alone. */
    if (c.scene._space || e.button === 1) return;
    e.stopPropagation();
    if (e.button != null && e.button > 0) return;
    e.preventDefault();
    if (!c.S.project) return;
    if (T.mode === 'pen') penDown(c, e); else ptsDown(c, e);
  }
  function grab(e) { try { T.ov.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events */ } }
  function focusCanvas(c) { try { c.scene.el.focus({ preventScroll: true }); } catch (err) { /* not focusable */ } }

  var BARS = {
    pen: { name: 'Pen', label: 'Pen: undo a point, close the shape or finish', acts: [['undo', 'Undo point'], ['close', 'Close shape'], ['done', 'Done']] },
    pts: { name: 'Edit points', label: 'Edit points: change the selected points or finish', acts: [['corner', 'Corner'], ['smooth', 'Smooth'], ['del', 'Delete point'], ['path', 'Open path'], ['done', 'Done']] }
  };
  function buildBar(c, mode) {
    var spec = BARS[mode];
    var b = T.bar = el('div', 'sxv-bar', { role: 'toolbar', 'aria-label': spec.label, 'data-mode': mode });
    b.innerHTML = '<span class="sxv-bar-t">' + c.ic(mode === 'pen' ? 'vp-pen' : 'vp-points') + '<span>' + c.esc(spec.name) + '</span></span>' +
      spec.acts.map(function (a) { return '<button type="button" class="sxv-btn' + (a[0] === 'done' ? ' is-primary' : '') + '" data-act="' + a[0] + '">' + c.esc(a[1]) + '</button>'; }).join('');
    b.addEventListener('pointerdown', stop);
    b.addEventListener('dblclick', stop);
    b.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('[data-act]');
      if (!t) return;
      e.stopPropagation();
      if (t.getAttribute('aria-disabled') === 'true') { say(t.getAttribute('data-why') || 'Not available yet.'); return; }
      act(c, t.getAttribute('data-act'));
    });
    (c.E && c.E.stage ? c.E.stage : c.scene.el).appendChild(b);
    syncBar(c);
  }
  function setBtn(name, o) {
    var b = T.bar && T.bar.querySelector('[data-act="' + name + '"]');
    if (!b) return;
    if (o.label != null && b.textContent !== o.label) b.textContent = o.label;
    b.setAttribute('aria-disabled', String(!!o.off));
    if (o.off && o.why) b.setAttribute('data-why', o.why); else b.removeAttribute('data-why');
    if (o.pressed != null) b.setAttribute('aria-pressed', String(!!o.pressed));
  }
  function syncBar(c, paths) {
    if (!T.bar) return;
    if (T.mode === 'pen') {
      var n = PN.pts.length;
      setBtn('undo', { off: !n, why: 'There is no point to undo yet.' });
      setBtn('close', { off: !canClose(), why: 'A closed shape needs three points, or two with a curve.' });
      return;
    }
    paths = paths || pathsNow(c);
    if (!paths) return;
    var picked = ED.sel.map(function (k) { return at(paths, k); }).filter(Boolean);
    var none = !picked.length, why = 'Select a point first.';
    setBtn('corner', { off: none, why: why, pressed: !none && picked.every(function (a) { return kindOf(a) === 'corner'; }) });
    setBtn('smooth', { off: none, why: why, pressed: !none && picked.every(function (a) { return kindOf(a) === 'smooth'; }) });
    setBtn('del', { off: none, why: why, label: picked.length > 1 ? 'Delete points' : 'Delete point' });
    setBtn('path', { label: targets(paths).some(function (p) { return !p.closed; }) ? 'Close path' : 'Open path' });
  }
  function act(c, name) {
    if (T.mode === 'pen') {
      if (name === 'undo') undoPoint(c);
      else if (name === 'close') finishPen(c, true);
      else if (name === 'done') stopTool(c);
      return;
    }
    if (name === 'corner' || name === 'smooth') setKind(c, name);
    else if (name === 'del') deleteSel(c);
    else if (name === 'path') togglePath(c);
    else if (name === 'done') stopTool(c);
  }

  /* ---------- The pen ---------- */
  function canClose() { var p = PN.pts; return p.length >= 3 || (p.length === 2 && hasHandles(p)); }
  function penDown(c, e) {
    if (PN.g) return;   /* a second finger while a point is being placed */
    grab(e);
    focusCanvas(c);
    var v = view(c), q = cssAt(c, e), p = docOf(v, q), pts = PN.pts, n = pts.length, now = Date.now();
    var tap = PN.tap;
    PN.tap = { t: now, q: q };
    if (n >= 2 && hyp(cssOf(v, pts[0].x, pts[0].y), q) <= reach(e)) {   /* the first point: close (a drag bends the last side) */
      PN.g = { type: 'close', pid: e.pointerId, q: q, moved: false };
      PN.hot = true;
      renderPen(c);
      return;
    }
    if (n && tap && now - tap.t < 400 && hyp(tap.q, q) < (coarse(e) ? 24 : 6)) { PN.tap = null; finishPen(c, false); return; }   /* double-click or double tap */
    if (e.shiftKey && n) p = snap15([pts[n - 1].x, pts[n - 1].y], p);
    pts.push({ x: p[0], y: p[1], hi: null, ho: null });
    PN.g = { type: 'add', i: n, pid: e.pointerId, q: q, moved: false };
    PN.cur = null; PN.hot = false;
    renderPen(c);
    syncBar(c);
  }
  function penMove(c, e) {
    var g = PN.g, pts = PN.pts, n = pts.length, v = view(c), q = cssAt(c, e), p = docOf(v, q);
    if (!g) {
      if (e.pointerType === 'touch' || !n) return;
      var last = pts[n - 1];
      PN.cur = e.shiftKey ? snap15([last.x, last.y], p) : p;
      PN.hot = n >= 2 && hyp(cssOf(v, pts[0].x, pts[0].y), q) <= reach(e);
      renderPen(c);
      return;
    }
    if (e.pointerId !== g.pid) return;
    if (!g.moved && hyp(g.q, q) < (coarse(e) ? 6 : 3)) return;
    g.moved = true;
    var a = g.type === 'close' ? pts[0] : pts[g.i];
    if (!a) return;
    if (e.shiftKey) p = snap15([a.x, a.y], p);
    var mirror = [2 * a.x - p[0], 2 * a.y - p[1]];
    if (g.type === 'close') a.hi = mirror;                 /* only the closing side bends: what is drawn stays */
    else { a.ho = p; if (!e.altKey) a.hi = mirror; }       /* Alt: the arriving handle stays where it is */
    renderPen(c);
  }
  function penUp(c, e, cancelled) {
    var g = PN.g;
    if (!g || (e && e.pointerId !== g.pid)) return;
    PN.g = null;
    if (g.type === 'close') {
      PN.hot = false;
      if (cancelled) { renderPen(c); return; }
      if (!canClose()) { say('Add one more point before closing the shape.'); renderPen(c); return; }
      finishPen(c, true);
      return;
    }
    if (cancelled) PN.pts.splice(g.i, 1);
    else {
      var n = PN.pts.length;
      say(n === 1 ? 'First point placed. Click to add more points, press and drag for a curve. Click the first point to close the shape.' : (g.moved ? 'Curve point ' : 'Point ') + n + ' added.');
    }
    renderPen(c);
    syncBar(c);
  }
  function undoPoint(c) {
    if (PN.g || !PN.pts.length) return false;
    PN.pts.pop();
    PN.hot = false;
    var n = PN.pts.length;
    say(n ? 'Point removed. ' + plural(n, 'point', 'points') + ' left.' : 'Point removed. Nothing is drawn.');
    renderPen(c);
    syncBar(c);
    return true;
  }
  /* Ends the path being drawn: a closed shape is filled, an open line gets a stroke. One layer, one undo step. */
  function finishPen(c, closed) {
    var pts = [], id = null;
    PN.pts.forEach(function (a) { var l = pts[pts.length - 1]; if (!l || a.hi || a.ho || l.ho || Math.hypot(a.x - l.x, a.y - l.y) > 0.05) pts.push(a); });
    PN.pts = []; PN.cur = null; PN.hot = false; PN.g = null; PN.tap = null;
    if (closed && pts.length < 3 && !(pts.length === 2 && hasHandles(pts))) closed = false;
    if (pts.length >= 2) id = addPath(c, pts, closed);
    else if (pts.length === 1) say('One point is not a shape yet, so nothing was added.');
    renderPen(c);
    syncBar(c);
    return id;
  }
  function addPath(c, pts, closed) {
    var patch = V.toLayer([{ closed: !!closed, pts: pts }], { rotation: 0 });
    if (!patch) { say('That shape could not be added.'); return null; }
    var k = c.center ? c.center().k || 1 : 1, d = (c.S && c.S.draw) || {};
    var layer = Object.assign(patch, closed
      ? { name: 'Drawn shape', fill: { type: 'solid', color: FILL } }
      : { name: 'Drawn line', fill: { type: 'none' }, stroke: { width: Math.max(1, ((d.widths && d.widths.line) || 6) * k), color: /^#[0-9a-f]{3,8}$/i.test(d.color || '') ? d.color : INK, cap: 'round', join: 'round' } });
    var id = c.scene.add(layer);
    /* While the pen is still up the new shape is not selected: the next click draws, and no panel opens over the page. */
    if (c.scene.tool() === PEN) c.scene.select([]);
    PN.lastId = id;
    say(closed ? 'Shape closed and added with ' + plural(pts.length, 'point', 'points') + '. Keep drawing, or choose Done.' : 'Line added with ' + plural(pts.length, 'point', 'points') + '. Keep drawing, or choose Done.');
    return id;
  }
  function renderPen(c) {
    if (T.mode !== 'pen' || !T.ov) return;
    var v = view(c), pts = PN.pts, n = pts.length, svg = '', nodes = '', g = PN.g;
    function node(cls, q) { return '<i class="' + cls + '" style="transform:translate(' + r1(q[0]) + 'px,' + r1(q[1]) + 'px)"></i>'; }
    if (n) {
      var d = pathCss(v, [{ closed: false, pts: pts }]);
      svg += '<path class="sxv-halo" d="' + d + '"/><path class="sxv-line" d="' + d + '"/>';
      var last = pts[n - 1];
      if (PN.cur && !g) {   /* the next segment, as it would be drawn */
        var to = PN.hot ? pts[0] : { x: PN.cur[0], y: PN.cur[1], hi: null };
        svg += '<path class="sxv-band" d="' + pathCss(v, [{ closed: false, pts: [{ x: last.x, y: last.y, hi: null, ho: last.ho }, { x: to.x, y: to.y, hi: PN.hot ? to.hi : null, ho: null }] }]) + '"/>';
      }
      var active = g && g.type === 'close' ? pts[0] : last, aq = cssOf(v, active.x, active.y);
      ['hi', 'ho'].forEach(function (side) {
        if (!active[side]) return;
        var hq = cssOf(v, active[side][0], active[side][1]);
        svg += '<line class="sxv-arm" x1="' + r1(aq[0]) + '" y1="' + r1(aq[1]) + '" x2="' + r1(hq[0]) + '" y2="' + r1(hq[1]) + '"/>';
        nodes += node('sxv-k', hq);
      });
      pts.forEach(function (a, i) {
        nodes += node('sxv-a' + (a.hi || a.ho ? ' is-smooth' : '') + (i === n - 1 ? ' is-sel' : '') + (i === 0 && n >= 2 ? ' is-first' + (PN.hot ? ' is-hot' : '') : ''), cssOf(v, a.x, a.y));
      });
    }
    T.svg.innerHTML = svg;
    T.nodes.innerHTML = nodes;
    T.ov.classList.toggle('is-hot', !!PN.hot);
    T.tip.hidden = !(PN.hot && n >= 2);
    if (PN.hot && n >= 2) move(T.tip, cssOf(v, pts[0].x, pts[0].y));
  }

  /* ---------- Edit points: reading and writing the layer ---------- */
  function key(pi, i) { return pi + ':' + i; }
  function at(paths, k) { var s = String(k).split(':'), p = paths[+s[0]]; return p ? p.pts[+s[1]] || null : null; }
  function count(paths) { return paths.reduce(function (n, p) { return n + p.pts.length; }, 0); }
  function editable(l) { return !!(l && l.type === 'shape' && V.local(l)); }
  /* A curve that starts or ends straight is written with that handle on its anchor: here that is no handle. */
  function bare(paths) {
    (paths || []).forEach(function (p) { p.pts.forEach(function (a) {
      if (a.hi && Math.hypot(a.hi[0] - a.x, a.hi[1] - a.y) < 0.02) a.hi = null;
      if (a.ho && Math.hypot(a.ho[0] - a.x, a.ho[1] - a.y) < 0.02) a.ho = null;
    }); });
    return paths;
  }
  function outlineOf(l) { return bare(V.ofLayer(l)); }
  function pathsNow(c) { var l = ED.id ? c.scene.layer(ED.id) : null; return l && l.type === 'shape' ? outlineOf(l) : null; }
  /* The paths the bar's Open / Close acts on: those with a selected point, else all of them. */
  function targets(paths) {
    var hit = {};
    ED.sel.forEach(function (k) { hit[String(k).split(':')[0]] = 1; });
    var list = paths.filter(function (p, pi) { return hit[pi]; });
    return list.length ? list : paths;
  }
  function isSmooth(a) {
    if (!a.hi || !a.ho) return false;
    var ux = a.hi[0] - a.x, uy = a.hi[1] - a.y, vx = a.ho[0] - a.x, vy = a.ho[1] - a.y;
    var lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
    if (lu < 1e-6 || lv < 1e-6) return false;
    return (ux * vx + uy * vy) / (lu * lv) < 0 && Math.abs(ux * vy - uy * vx) / (lu * lv) < 0.04;
  }
  function kindOf(a) { return !a.hi && !a.ho ? 'corner' : isSmooth(a) ? 'smooth' : 'bent'; }
  function kindName(a) { var k = kindOf(a); return k === 'bent' ? 'corner with handles' : k; }
  /* Old shape settings (a star's points, a corner radius) go when the outline becomes a path. */
  function swapParams(l, next) {
    var out = {};
    Object.keys(l.params || {}).forEach(function (k) { out[k] = undefined; });
    return Object.assign(out, next);
  }
  function tidy(paths) {
    return paths.map(function (p) {
      return { closed: !!p.closed, pts: p.pts.map(function (a) {
        var hi = a.hi && Math.hypot(a.hi[0] - a.x, a.hi[1] - a.y) > 0.01 ? a.hi : null, ho = a.ho && Math.hypot(a.ho[0] - a.x, a.ho[1] - a.y) > 0.01 ? a.ho : null;
        return { x: a.x, y: a.y, hi: hi, ho: ho };
      }) };
    }).filter(function (p) { return p.pts.length > 1; });
  }
  /* Page-coordinate paths → what to write on the layer: its box hugs the outline, the rotation stays. */
  function layerPatch(l, paths) {
    var patch = V.toLayer(tidy(paths), { rotation: +l.rotation || 0 });
    if (!patch) return null;
    delete patch.type;
    patch.params = swapParams(l, patch.params);
    patch.radius = 0;
    return patch;
  }
  /* The same outline in the same box, as a vector shape (nothing moves). */
  function vectorPatch(l) {
    var paths = V.local(l);
    if (!paths) return null;
    var d = V.toD(paths);
    if (!d || d.length > V.MAX_D) return null;
    return { shape: 'vector', params: swapParams(l, { d: d, vw: Math.max(1, +l.w || 1), vh: Math.max(1, +l.h || 1) }), radius: 0 };
  }
  function commit(c, paths, sess) {
    var l = c.scene.layer(ED.id);
    if (!l) return false;
    var patch = layerPatch(l, paths);
    if (!patch) return false;
    c.scene.update(ED.id, patch, { coalesce: sess.key });
    sess.used = true;
    return true;
  }
  /* A shape turned into a vector on the way in: its step and the first edit are one undo step. */
  function joinConversion(c) {
    var cv = ED.conv, h = c.scene._hist;
    if (!cv || !h) return;
    if (h.undo[cv.n - 1] === cv.top && h.undo.length === cv.n) return;   /* nothing edited yet */
    if (h.undo[cv.n - 1] === cv.top && h.undo.length === cv.n + 1) h.undo.splice(cv.n);
    ED.conv = null;
  }
  /* Left without an edit: the shape is what it was (a star keeps its settings), and history has no empty step. */
  function dropConversion(c, id, cv) {
    var s = c.scene, h = s._hist, l = id ? s.layer(id) : null;
    if (!cv || !h || !l || h.undo.length !== cv.n || h.undo[cv.n - 1] !== cv.top) return;
    if (!V.isVector(l) || l.params.d !== cv.d || l.x !== cv.x || l.y !== cv.y || l.w !== cv.w || l.h !== cv.h) return;
    s.undo();
    if (h.redo.length) h.redo.pop();
    if (c.onHistory) c.onHistory({ canUndo: s.canUndo(), canRedo: s.canRedo() });
  }

  /* ---------- Edit points: geometry ---------- */
  function lerp(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  /* A new anchor on segment i of a path at t; the curve keeps its shape (de Casteljau). Returns its index. */
  function insertAt(p, i, t) {
    var n = p.pts.length, a = p.pts[i], b = p.pts[(i + 1) % n], add;
    if (!a.ho && !b.hi) add = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, hi: null, ho: null };
    else {
      var p0 = [a.x, a.y], p1 = a.ho || p0, p3 = [b.x, b.y], p2 = b.hi || p3;
      var q0 = lerp(p0, p1, t), q1 = lerp(p1, p2, t), q2 = lerp(p2, p3, t), r0 = lerp(q0, q1, t), r1p = lerp(q1, q2, t), s = lerp(r0, r1p, t);
      a.ho = q0; b.hi = q2;
      add = { x: s[0], y: s[1], hi: r0, ho: r1p };
    }
    p.pts.splice(i + 1, 0, add);
    return i + 1;
  }
  function cubicAt(s, t) {
    var u = 1 - t, a = u * u * u, b = 3 * u * u * t, c2 = 3 * u * t * t, d = t * t * t;
    return [a * s[0][0] + b * s[1][0] + c2 * s[2][0] + d * s[3][0], a * s[0][1] + b * s[1][1] + c2 * s[2][1] + d * s[3][1]];
  }
  /* The nearest place on the outline to q (canvas pixels), within `far`. */
  function nearSeg(paths, v, q, far) {
    var best = null;
    paths.forEach(function (p, pi) {
      V.segments(p).forEach(function (seg, si) {
        var s = [cssOf(v, seg[0][0], seg[0][1]), cssOf(v, seg[1][0], seg[1][1]), cssOf(v, seg[2][0], seg[2][1]), cssOf(v, seg[3][0], seg[3][1])];
        var x0 = Math.min(s[0][0], s[1][0], s[2][0], s[3][0]) - far, x1 = Math.max(s[0][0], s[1][0], s[2][0], s[3][0]) + far;
        var y0 = Math.min(s[0][1], s[1][1], s[2][1], s[3][1]) - far, y1 = Math.max(s[0][1], s[1][1], s[2][1], s[3][1]) + far;
        if (q[0] < x0 || q[0] > x1 || q[1] < y0 || q[1] > y1) return;
        var t, d, pt;
        if (seg[4]) {
          var dx = s[3][0] - s[0][0], dy = s[3][1] - s[0][1], len = dx * dx + dy * dy;
          t = len ? Math.max(0, Math.min(1, ((q[0] - s[0][0]) * dx + (q[1] - s[0][1]) * dy) / len)) : 0;
          pt = [s[0][0] + dx * t, s[0][1] + dy * t];
          d = hyp(pt, q);
        } else {
          var N = 24, bi = 0, bd = Infinity, i, lo, hi;
          for (i = 0; i <= N; i++) { var di = hyp(cubicAt(s, i / N), q); if (di < bd) { bd = di; bi = i; } }
          lo = Math.max(0, (bi - 1) / N); hi = Math.min(1, (bi + 1) / N);
          for (i = 0; i < 18; i++) {   /* narrow in on the closest t */
            var m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
            if (hyp(cubicAt(s, m1), q) < hyp(cubicAt(s, m2), q)) hi = m2; else lo = m1;
          }
          t = (lo + hi) / 2; pt = cubicAt(s, t); d = hyp(pt, q);
        }
        if (d <= far && (!best || d < best.d)) best = { p: pi, i: si, t: Math.max(0.02, Math.min(0.98, t)), d: d, q: pt };
      });
    });
    return best;
  }
  /* What is under the pointer: a handle of a selected point, a point (the nearest wins), else the outline. */
  function hitTest(paths, v, q, e) {
    var R = reach(e), best = null;
    ED.sel.forEach(function (k) {
      var a = at(paths, k);
      if (!a) return;
      ['hi', 'ho'].forEach(function (side) {
        if (!a[side]) return;
        var d = hyp(cssOf(v, a[side][0], a[side][1]), q);
        if (d <= R && (!best || d * 0.8 < best.w)) best = { type: 'handle', key: k, side: side, w: d * 0.8 };
      });
    });
    paths.forEach(function (p, pi) {
      p.pts.forEach(function (a, i) {
        var d = hyp(cssOf(v, a.x, a.y), q);
        if (d <= R && (!best || d < best.w)) best = { type: 'anchor', key: key(pi, i), w: d };
      });
    });
    if (best) return best;
    var s = nearSeg(paths, v, q, reachSeg(e));
    return s ? { type: 'seg', p: s.p, i: s.i, t: s.t, q: s.q } : null;
  }
  /* Smooth handles for an anchor: along the line its neighbours make, a third of the way to each. */
  function smoothen(p, i) {
    var n = p.pts.length, a = p.pts[i];
    var prev = p.closed ? p.pts[(i - 1 + n) % n] : p.pts[i - 1], next = p.closed ? p.pts[(i + 1) % n] : p.pts[i + 1];
    if (prev === a) prev = null;
    if (next === a) next = null;
    var here = [a.x, a.y], dir;
    if (a.hi && a.ho) dir = [a.ho[0] - a.hi[0], a.ho[1] - a.hi[1]];
    else if (a.ho) dir = [a.ho[0] - a.x, a.ho[1] - a.y];
    else if (a.hi) dir = [a.x - a.hi[0], a.y - a.hi[1]];
    else if (prev && next) dir = [next.x - prev.x, next.y - prev.y];
    else if (next) dir = [next.x - a.x, next.y - a.y];
    else if (prev) dir = [a.x - prev.x, a.y - prev.y];
    else return;
    var len = Math.hypot(dir[0], dir[1]);
    if (len < 1e-6) return;
    dir = [dir[0] / len, dir[1] / len];
    var lo = a.ho ? hyp(a.ho, here) : next ? hyp([next.x, next.y], here) / 3 : 0;
    var li = a.hi ? hyp(a.hi, here) : prev ? hyp([prev.x, prev.y], here) / 3 : 0;
    if (!lo) lo = li;
    if (!li) li = lo;
    a.ho = [a.x + dir[0] * lo, a.y + dir[1] * lo];
    a.hi = [a.x - dir[0] * li, a.y - dir[1] * li];
  }
  function shift(a, dx, dy) {
    a.x += dx; a.y += dy;
    if (a.hi) a.hi = [a.hi[0] + dx, a.hi[1] + dy];
    if (a.ho) a.ho = [a.ho[0] + dx, a.ho[1] + dy];
  }
  /* One handle to a new place; on a smooth point the other keeps its length and turns to stay opposite (not with Alt). */
  function setHandle(a, side, to, smooth, alt, other0) {
    var o = side === 'hi' ? 'ho' : 'hi';
    a[side] = to;
    if (!smooth || alt || !other0) return;
    var len = Math.hypot(other0[0] - a.x, other0[1] - a.y), dx = a.x - to[0], dy = a.y - to[1], dl = Math.hypot(dx, dy);
    if (dl > 1e-6) a[o] = [a.x + dx / dl * len, a.y + dy / dl * len];
  }

  /* ---------- Edit points: drawing the overlay ---------- */
  function labelOf(paths, pi, i, a) {
    return 'Point ' + (i + 1) + ' of ' + paths[pi].pts.length + (paths.length > 1 ? ', part ' + (pi + 1) + ' of ' + paths.length : '') + ', ' + kindName(a) + '. Arrow keys move it.';
  }
  function drawPts(c, paths, extra) {
    if (T.mode !== 'pts' || !T.ov) return;
    var v = view(c), svg = '', selSet = {};
    ED.sel.forEach(function (k) { selSet[k] = 1; });
    var d = pathCss(v, paths);
    svg += '<path class="sxv-halo" d="' + d + '"/><path class="sxv-line" d="' + d + '"/>';
    /* Anchors: rebuilt only when the number of points changes, so keyboard focus stays on its point. */
    var sig = ED.id + '|' + paths.map(function (p) { return p.pts.length; }).join(',');
    var act = document.activeElement, fk = act && T.ov.contains(act) ? [act.getAttribute('data-k'), act.getAttribute('data-side')] : null;
    if (sig !== ED.sig) {
      var html = '';
      paths.forEach(function (p, pi) { p.pts.forEach(function (a, i) { html += '<button type="button" class="sxv-a" data-k="' + key(pi, i) + '" tabindex="-1"></button>'; }); });
      T.nodes.innerHTML = html;
      ED.sig = sig;
    }
    var nodes = T.nodes.children, at0 = 0, tab = ED.sel.length ? ED.sel[0] : '0:0', knobs = [];
    paths.forEach(function (p, pi) {
      p.pts.forEach(function (a, i) {
        var n = nodes[at0++], k = key(pi, i), on = !!selSet[k];
        if (!n) return;
        var cls = 'sxv-a' + (a.hi || a.ho ? ' is-smooth' : '') + (on ? ' is-sel' : '') + (!p.closed && (i === 0 || i === p.pts.length - 1) ? ' is-end' : '');
        if (n.className !== cls) n.className = cls;
        n.setAttribute('aria-pressed', String(on));
        n.setAttribute('aria-label', labelOf(paths, pi, i, a));
        n.tabIndex = k === tab ? 0 : -1;
        var q = cssOf(v, a.x, a.y);
        move(n, q);
        if (!on) return;
        ['hi', 'ho'].forEach(function (side) {
          if (!a[side]) return;
          var hq = cssOf(v, a[side][0], a[side][1]);
          svg += '<line class="sxv-arm" x1="' + r1(q[0]) + '" y1="' + r1(q[1]) + '" x2="' + r1(hq[0]) + '" y2="' + r1(hq[1]) + '"/>';
          knobs.push({ k: k, side: side, q: hq, label: 'Handle ' + (side === 'hi' ? 'before' : 'after') + ' point ' + (i + 1) + '. Arrow keys move it.' });
        });
      });
    });
    var ksig = knobs.map(function (h) { return h.k + h.side; }).join(',');
    if (T.knobs.getAttribute('data-sig') !== ksig) {
      T.knobs.innerHTML = knobs.map(function (h) { return '<button type="button" class="sxv-k" data-k="' + h.k + '" data-side="' + h.side + '" tabindex="-1"></button>'; }).join('');
      T.knobs.setAttribute('data-sig', ksig);
    }
    knobs.forEach(function (h, i) { var n = T.knobs.children[i]; if (!n) return; n.setAttribute('aria-label', h.label); move(n, h.q); });
    if (extra && extra.marquee) {
      var m = extra.marquee;
      svg += '<rect class="sxv-marq" x="' + r1(Math.min(m[0][0], m[1][0])) + '" y="' + r1(Math.min(m[0][1], m[1][1])) + '" width="' + r1(Math.abs(m[1][0] - m[0][0])) + '" height="' + r1(Math.abs(m[1][1] - m[0][1])) + '"/>';
    }
    if (ED.ghost && !ED.g) svg += '<circle class="sxv-ghost" cx="' + r1(ED.ghost[0]) + '" cy="' + r1(ED.ghost[1]) + '" r="4.5"/>';
    T.svg.innerHTML = svg;
    /* The node that had focus was rebuilt: focus goes back to the same point (or the canvas when it is gone). */
    if (fk && !T.ov.contains(document.activeElement)) { if (!focusNode(fk[0], fk[1])) focusCanvas(c); }
  }
  function nodeOf(k, side) {
    if (!T.ov) return null;
    return side ? T.knobs.querySelector('[data-k="' + k + '"][data-side="' + side + '"]') : T.nodes.querySelector('[data-k="' + k + '"]');
  }
  function focusNode(k, side) {
    var n = nodeOf(k, side);
    if (!n) return false;
    if (n !== document.activeElement) try { n.focus({ preventScroll: true }); } catch (err) { return false; }
    return true;
  }
  /* Reads the layer again and redraws: after an edit, undo, redo, a zoom, or a change made elsewhere (the Edit panel). */
  function syncPts(c) {
    if (T.mode !== 'pts' || ED.g) return;
    var l = c.scene.layer(ED.id), paths = l && l.type === 'shape' && !l.locked && l.visible !== false ? outlineOf(l) : null;
    if (!paths || !paths.length) { stopTool(c); return; }
    ED.sel = ED.sel.filter(function (k) { return !!at(paths, k); });
    drawPts(c, paths);
    syncBar(c, paths);
  }
  var soon = 0;
  function syncSoon(c) {
    if (soon) return;
    soon = requestAnimationFrame(function () {
      soon = 0;
      if (T.mode === 'pen') renderPen(c);
      else if (T.mode === 'pts') { if (ED.g && ED.g.cur) drawPts(c, ED.g.cur, ED.g.extra); else syncPts(c); }
    });
  }
  function describe(paths) {
    var n = ED.sel.length;
    if (!n) return 'No point selected.';
    if (n > 1) return n + ' points selected.';
    var s = ED.sel[0].split(':'), a = at(paths, ED.sel[0]);
    return a ? 'Point ' + (+s[1] + 1) + ' of ' + paths[+s[0]].pts.length + ' selected, ' + kindName(a) + '.' : '';
  }

  /* ---------- Edit points: pointer ---------- */
  function ptsDown(c, e) {
    if (ED.g) return;
    endNudge();
    var paths = pathsNow(c);
    if (!paths) { stopTool(c); return; }
    grab(e);
    var v = view(c), q = cssAt(c, e), p = docOf(v, q), hit = hitTest(paths, v, q, e);
    var g = { pid: e.pointerId, q: q, start: p, moved: false, base: paths, s: session(c), slop: coarse(e) ? 6 : 3 };
    ED.ghost = null;
    ED.g = g;   /* set before any focus moves, so focusing a point does not change the selection */
    if (hit && hit.type === 'handle') {
      var a = at(paths, hit.key);
      g.type = 'handle'; g.key = hit.key; g.side = hit.side; g.smooth = isSmooth(a);
      g.off = [a[hit.side][0] - p[0], a[hit.side][1] - p[1]];   /* the handle does not jump to the pointer */
      focusNode(hit.key, hit.side);
    } else if (hit && hit.type === 'anchor') {
      var was = ED.sel.indexOf(hit.key) >= 0;
      g.type = 'anchor'; g.key = hit.key; g.was = was; g.shift = e.shiftKey;
      if (e.shiftKey) { if (was) { ED.sel = ED.sel.filter(function (k) { return k !== hit.key; }); g.type = 'none'; } else ED.sel = ED.sel.concat([hit.key]); }
      else if (!was) ED.sel = [hit.key];
      drawPts(c, paths);
      focusNode(hit.key);
      syncBar(c, paths);
    } else if (hit && hit.type === 'seg') {
      /* The outline: a new point right there. A drag that follows moves it, all in the same undo step. */
      if (count(paths) >= MAX_PTS) { ED.g = null; say('This shape has too many points to add more.'); focusCanvas(c); return; }
      var next = V.copy(paths), ni = insertAt(next[hit.p], hit.i, hit.t), nk = key(hit.p, ni);
      if (!commit(c, next, g.s)) { ED.g = null; focusCanvas(c); return; }
      g.type = 'anchor'; g.key = nk; g.was = true; g.base = next; g.added = true;
      ED.sel = [nk]; ED.click = null;
      drawPts(c, next);
      focusNode(nk);
      syncBar(c, next);
      say('Point added. ' + plural(count(next), 'point', 'points') + ' in all.');
    } else {
      var l = c.scene._find ? c.scene._find(ED.id) : null;
      g.type = 'marquee'; g.shift = e.shiftKey; g.inside = !!(l && c.scene._hits && c.scene._hits(l, p[0], p[1]));
      focusCanvas(c);
    }
  }
  function dragged(g, p, e) {
    var paths = V.copy(g.base);
    if (g.type === 'anchor') {
      var to = e.shiftKey && !g.shift ? snapTo(g.start, p, Math.PI / 4) : p, dx = to[0] - g.start[0], dy = to[1] - g.start[1];
      ED.sel.forEach(function (k) { var a = at(paths, k); if (a) shift(a, dx, dy); });
    } else if (g.type === 'handle') {
      var a2 = at(paths, g.key), b0 = at(g.base, g.key);
      if (!a2) return paths;
      var hp = [p[0] + g.off[0], p[1] + g.off[1]];
      if (e.shiftKey) hp = snap15([a2.x, a2.y], hp);
      setHandle(a2, g.side, hp, g.smooth, e.altKey, b0[g.side === 'hi' ? 'ho' : 'hi']);
    }
    return paths;
  }
  function flush(c) {
    var g = ED.g;
    if (ED.raf) { cancelAnimationFrame(ED.raf); ED.raf = 0; }
    if (!g || !g.dirty) return;
    g.dirty = false;
    if (commit(c, g.cur, g.s)) drawPts(c, g.cur);
  }
  function ptsMove(c, e) {
    var g = ED.g, v = view(c), q = cssAt(c, e);
    if (!g) {
      if (e.pointerType === 'touch') return;
      var paths = pathsNow(c);
      if (!paths) return;
      var hit = hitTest(paths, v, q, e), ghost = hit && hit.type === 'seg' ? hit.q : null;
      T.ov.style.cursor = !hit ? '' : hit.type === 'seg' ? 'copy' : 'move';
      if ((ghost && (!ED.ghost || hyp(ghost, ED.ghost) > 0.5)) || (!ghost && ED.ghost)) { ED.ghost = ghost; drawPts(c, paths); }
      return;
    }
    if (e.pointerId !== g.pid) return;
    if (!g.moved && hyp(g.q, q) < g.slop) return;
    g.moved = true;
    if (g.type === 'none') return;
    if (g.type === 'marquee') { g.extra = { marquee: [g.q, q] }; g.cur = g.base; g.end = q; drawPts(c, g.base, g.extra); return; }
    g.cur = dragged(g, docOf(v, q), e);
    g.dirty = true;
    if (!ED.raf) ED.raf = requestAnimationFrame(function () { ED.raf = 0; flush(c); });
  }
  function ptsUp(c, e, cancelled) {
    var g = ED.g;
    if (!g || (e && e.pointerId !== g.pid)) return;
    flush(c);
    ED.g = null;
    var now = Date.now(), msg = '';
    if (g.type === 'marquee') {
      if (g.moved && g.end) {
        var v = view(c), x0 = Math.min(g.q[0], g.end[0]), x1 = Math.max(g.q[0], g.end[0]), y0 = Math.min(g.q[1], g.end[1]), y1 = Math.max(g.q[1], g.end[1]);
        var picked = g.shift ? ED.sel.slice() : [];
        g.base.forEach(function (p, pi) { p.pts.forEach(function (a, i) { var q = cssOf(v, a.x, a.y), k = key(pi, i); if (q[0] >= x0 && q[0] <= x1 && q[1] >= y0 && q[1] <= y1 && picked.indexOf(k) < 0) picked.push(k); }); });
        ED.sel = picked;
        msg = describe(g.base);
      } else if (!cancelled && !g.inside) { stopTool(c); return; }   /* a click away from the shape: done */
      else if (ED.sel.length) { ED.sel = []; msg = 'No point selected.'; }
    } else if (g.type === 'anchor' && !g.moved && !cancelled) {
      if (!g.shift && g.was && ED.sel.length > 1 && !g.added) ED.sel = [g.key];
      var last = ED.click;
      ED.click = g.added ? null : { k: g.key, t: now };
      if (last && last.k === g.key && now - last.t < 400 && !g.shift && !g.added) {   /* double-click: corner ↔ smooth */
        ED.click = null;
        g.s.seal();
        var a = at(g.base, g.key);
        setKind(c, a && kindOf(a) === 'corner' ? 'smooth' : 'corner', [g.key]);
        return;
      }
      if (!g.added) msg = describe(g.base);
    } else if (g.moved && (g.type === 'anchor' || g.type === 'handle')) {
      ED.click = null;
      msg = g.type === 'handle' ? 'Handle moved.' : ED.sel.length > 1 ? ED.sel.length + ' points moved.' : 'Point moved.';
    } else if (g.type === 'none') msg = describe(g.base);
    g.s.seal();
    syncPts(c);
    if (msg) say(msg);
  }

  /* ---------- Edit points: actions (each one undo step) ---------- */
  function apply(c, paths, msg) {
    var s = session(c);
    if (!commit(c, paths, s)) { say('That change could not be made.'); return false; }
    s.seal();
    syncPts(c);
    if (msg) say(msg);
    return true;
  }
  function setKind(c, kind, keys) {
    endNudge();
    var paths = pathsNow(c);
    keys = keys || ED.sel;
    if (!paths) return;
    if (!keys.length) { say('Select a point first.'); return; }
    keys.forEach(function (k) {
      var s = String(k).split(':'), p = paths[+s[0]], a = p && p.pts[+s[1]];
      if (!a) return;
      if (kind === 'corner') { a.hi = null; a.ho = null; } else smoothen(p, +s[1]);
    });
    apply(c, paths, keys.length > 1 ? keys.length + ' points are now ' + (kind === 'corner' ? 'corners.' : 'smooth.') : 'The point is now ' + (kind === 'corner' ? 'a corner.' : 'smooth.'));
  }
  function deleteSel(c) {
    endNudge();
    var paths = pathsNow(c);
    if (!paths) return;
    if (!ED.sel.length) { say('Select a point first.'); return; }
    var drop = {}, out = [], gone = 0;
    ED.sel.forEach(function (k) { drop[k] = 1; });
    paths.forEach(function (p, pi) {
      var pts = p.pts.filter(function (a, i) { if (drop[key(pi, i)]) { gone++; return false; } return true; });
      if (pts.length < 2) return;   /* one point is not a path */
      out.push({ closed: p.closed && (pts.length > 2 || hasHandles(pts)), pts: pts });
    });
    ED.sel = [];
    if (!out.length) {   /* nothing left to draw: the layer goes, as one undo step */
      var id = ED.id, live = T.live;
      ED.conv = null;
      c.scene.setTool('select');
      c.scene.remove([id]);
      if (c.toast) c.toast('The shape had no points left, so it was removed. Undo brings it back.');
      if (live) live.textContent = '';
      return;
    }
    apply(c, out, (gone === 1 ? 'Point deleted. ' : gone + ' points deleted. ') + plural(count(out), 'point', 'points') + ' left.');
  }
  function togglePath(c) {
    endNudge();
    var paths = pathsNow(c);
    if (!paths) return;
    var list = targets(paths), closing = list.some(function (p) { return !p.closed; });
    if (closing) {
      if (!list.some(function (p) { return !p.closed && (p.pts.length > 2 || hasHandles(p.pts)); })) { say('A closed shape needs three points. Click the outline to add one.'); return; }
      list.forEach(function (p) { if (p.pts.length > 2 || hasHandles(p.pts)) p.closed = true; });
      apply(c, paths, 'Path closed.');
      return;
    }
    /* Open: the side arriving at the selected point goes (the last side when no single point is selected). */
    var sel = [];
    paths.forEach(function (p, pi) {
      if (list.indexOf(p) < 0) return;
      var mine = ED.sel.filter(function (k) { return +k.split(':')[0] === pi; });
      if (mine.length === 1) {
        var i = +mine[0].split(':')[1];
        p.pts = p.pts.slice(i).concat(p.pts.slice(0, i));
        sel.push(key(pi, 0));
      }
      p.closed = false;
    });
    ED.sel = sel.length ? sel : [];
    apply(c, paths, 'Path opened' + (sel.length ? ' at the selected point.' : '.'));
  }
  function endNudge() { var n = ED.nudge; if (!n) return; ED.nudge = null; clearTimeout(n.t); n.s.seal(); }
  function nudge(c, dx, dy) {
    var paths = pathsNow(c);
    if (!paths) return false;
    var act = document.activeElement, side = act && T.knobs && T.knobs.contains(act) ? act.getAttribute('data-side') : null, hk = side ? act.getAttribute('data-k') : null;
    if (side) {
      var a = at(paths, hk);
      if (!a || !a[side]) return false;
      setHandle(a, side, [a[side][0] + dx, a[side][1] + dy], isSmooth(a), false, a[side === 'hi' ? 'ho' : 'hi']);
    } else {
      if (!ED.sel.length) return false;
      ED.sel.forEach(function (k) { var b = at(paths, k); if (b) shift(b, dx, dy); });
    }
    var n = ED.nudge || (ED.nudge = { s: session(c), t: 0 });
    clearTimeout(n.t);
    n.t = setTimeout(endNudge, 600);   /* a run of presses is one undo step */
    if (!commit(c, paths, n.s)) return true;
    syncPts(c);
    return true;
  }
  /* Keyboard: Tab walks the points (and the handles of the selected one); focus selects. One tab stop from outside. */
  function order() { return T.ov ? [].slice.call(T.ov.querySelectorAll('.sxv-nodes button')).sort(function (a, b) {
    var x = a.getAttribute('data-k').split(':'), y = b.getAttribute('data-k').split(':');
    return (x[0] - y[0]) || (x[1] - y[1]) || ((a.getAttribute('data-side') ? (a.getAttribute('data-side') === 'hi' ? 1 : 2) : 0) - (b.getAttribute('data-side') ? (b.getAttribute('data-side') === 'hi' ? 1 : 2) : 0));
  }) : []; }
  function bindNodes(c) {
    T.ov.addEventListener('focusin', function (e) {
      var t = e.target, k = t && t.getAttribute && t.getAttribute('data-k');
      if (!k || ED.g || t.getAttribute('data-side') || ED.sel.indexOf(k) >= 0) return;
      ED.sel = [k];
      var paths = pathsNow(c);
      if (!paths) return;
      drawPts(c, paths);
      syncBar(c, paths);
      say(describe(paths));
    });
    T.ov.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return;
      var list = order(), i = list.indexOf(document.activeElement), j = i + (e.shiftKey ? -1 : 1);
      if (i < 0 || j < 0 || j >= list.length) return;   /* past the ends: on to the rest of the page */
      e.preventDefault();
      e.stopPropagation();
      list[j].focus({ preventScroll: true });
    });
  }

  /* ---------- Starting and stopping ---------- */
  function stopTool(c) {
    c = c || T.c || window.LEStudio;
    if (!c) return;
    var t = c.scene.tool();
    if (t === PEN || t === PTS) c.scene.setTool('select');
  }
  function modeFor(c, id, label) {
    if (c.modes && c.modes.enter) c.modes.enter(id, { label: label, bar: false, enter: id === PTS, done: function () { if (c.scene.tool() === id) c.scene.setTool('select'); } });
  }
  function startPen(c) {
    c = c || window.LEStudio;
    if (!c) return;
    bindScene(c);
    if (!c.S.project && c.newDesign) c.newDesign(1080, 1080, 'Untitled design');
    if (c.scene.tool() === PEN) return;
    if (c.closePop) c.closePop();
    modeFor(c, PEN, 'Pen');
    c.scene.select([]);
    c.scene.setTool(PEN);
  }
  function startEdit(c) {
    c = c || window.LEStudio;
    if (!c) return;
    bindScene(c);
    if (c.scene.tool() === PTS) { stopTool(c); return; }   /* the button again: done */
    if (c.scene.tool() === PEN) stopTool(c);               /* what was being drawn is finished first */
    var ids = c.sel ? c.sel() : c.scene.selection();
    if (ids.length !== 1) { c.toast('Select one shape to edit its points.'); return; }
    var l = c.scene.layer(ids[0]), raw = c.scene._find ? c.scene._find(ids[0]) : l;
    if (!editable(l)) { c.toast('This layer has no points to edit. Shapes and things drawn with the pen do.'); return; }
    if (l.locked || (c.scene._locked && c.scene._locked(raw))) { c.toast('Unlock this layer to edit its points.'); return; }
    var paths = V.ofLayer(l);
    if (!paths || !paths.length) { c.toast('This shape has no points to edit.'); return; }
    if (count(paths) > MAX_PTS) { c.toast('This shape has too many points to edit by hand.'); return; }
    if (c.closePop) c.closePop();
    var patch = V.isVector(l) ? null : vectorPatch(l), conv = null;
    if (!V.isVector(l) && !patch) { c.toast('This shape could not be turned into points.'); return; }
    modeFor(c, PTS, 'Edit points');   /* first: leaving another mode may write its own undo step */
    if (patch) {   /* any other shape: the same outline in the same place, now a path */
      var h = c.scene._hist, n0 = h ? h.undo.length : 0;
      c.scene.update(l.id, patch);
      if (c.scene._endHist) c.scene._endHist();
      if (h && h.undo.length === n0 + 1) conv = { n: h.undo.length, top: h.undo[h.undo.length - 1], d: patch.params.d, x: l.x, y: l.y, w: l.w, h: l.h };
    }
    ED.id = l.id; ED.sel = []; ED.g = null; ED.conv = conv; ED.sig = ''; ED.click = null; ED.nudge = null; ED.ghost = null;
    c.scene.setTool(PTS);
  }
  function beginPen(c) {
    PN.pts = []; PN.g = null; PN.cur = null; PN.hot = false; PN.lastId = null; PN.tap = null;
    mount(c, 'pen');
    renderPen(c);
    say('Pen. Click to add points, press and drag for a curve. Click the first point to close the shape.');
  }
  function endPen(c, next) {
    if (PN.pts.length) finishPen(c, false);
    var id = PN.lastId;
    PN.lastId = null;
    unmount();
    if (c.modes && c.modes.ended) c.modes.ended(PEN);
    if (next === 'select' && id && c.scene.layer(id) && !c.scene.selection().length) c.scene.select([id]);
  }
  function beginPts(c) {
    if (!ED.id) { var ids = c.scene.selection(); ED.id = ids.length === 1 ? ids[0] : null; ED.sel = []; ED.conv = null; ED.sig = ''; }
    mount(c, 'pts');
    var paths = pathsNow(c);
    if (!paths) { setTimeout(function () { stopTool(c); }, 0); return; }
    drawPts(c, paths);
    syncBar(c, paths);
    say('Editing ' + plural(count(paths), 'point', 'points') + '. Drag a point to move it. Click the outline to add a point. Double-click a point to switch between corner and smooth.');
  }
  function endPts(c) {
    endNudge();
    var g = ED.g, id = ED.id, cv = ED.conv;
    if (g && g.s) { flush(c); g.s.seal(); cv = ED.conv; }
    ED.id = null; ED.sel = []; ED.g = null; ED.conv = null; ED.sig = ''; ED.click = null; ED.ghost = null;
    unmount();
    if (c.modes && c.modes.ended) c.modes.ended(PTS);
    dropConversion(c, id, cv);
  }

  var bound = null;
  function bindScene(c) {
    if (!c || !c.scene || bound === c.scene) return;
    bound = c.scene;
    var s = c.scene;
    s.on('tool', function (e) {
      var t = e.tool;
      if (T.mode === 'pen' && t !== PEN) endPen(c, t);
      if (T.mode === 'pts' && t !== PTS) endPts(c);
      if (t === PEN && T.mode !== 'pen') beginPen(c);
      else if (t === PTS && T.mode !== 'pts') beginPts(c);
    });
    s.on('change', function () { if (T.mode === 'pts' && !ED.g) syncSoon(c); });
    s.on('zoom', function () { if (T.mode) syncSoon(c); });
    s.on('history', function () {
      var cv = ED.conv, h = s._hist;
      if (cv && h && (h.undo.length < cv.n || h.undo[cv.n - 1] !== cv.top)) ED.conv = null;   /* the conversion itself was undone */
      if (T.mode === 'pts' && !ED.g) syncSoon(c);
    });
    window.addEventListener('resize', function () { if (T.mode) syncSoon(c); });
    if (s.tool() === PEN) beginPen(c); else if (s.tool() === PTS) beginPts(c);
  }

  /* ---------- Keyboard ---------- */
  function blocked(c, e) {
    var t = e.target;
    if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return true;
    if (c.E && ((c.E.modal && !c.E.modal.hidden) || (c.E.pop && !c.E.pop.hidden))) return true;
    if (document.querySelector('.pk-pop.is-on, .pk-sheet.is-on')) return true;
    /* Enter and Space on a button press that button. */
    if ((e.key === 'Enter' || e.key === ' ') && t && t.closest && t.closest('button, a, [role="button"]') && !(T.ov && T.ov.contains(t))) return true;
    return false;
  }
  var DIRS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  /* True when the key was used. No side effects otherwise: it may be asked twice for one press. */
  function onKey(c, e) {
    var k = e.key, mod = e.ctrlKey || e.metaKey, t = e.target;
    if (T.bar && t && T.bar.contains(t) && DIRS[k] && !mod) {   /* the bar is a toolbar: arrows move between its buttons */
      var list = [].slice.call(T.bar.querySelectorAll('button')), i = list.indexOf(t), j = i + (k === 'ArrowLeft' || k === 'ArrowUp' ? -1 : 1);
      if (list[j]) list[j].focus();
      return true;
    }
    if (T.mode === 'pen') {
      if (k === 'Escape') { if (PN.g) return true; if (PN.pts.length) finishPen(c, false); else stopTool(c); return true; }
      if (k === 'Enter' && !mod) { if (PN.pts.length) finishPen(c, false); else stopTool(c); return true; }
      if ((k === 'Backspace' || k === 'Delete') && !mod) { undoPoint(c); return true; }
      if (mod && !e.shiftKey && (k === 'z' || k === 'Z') && PN.pts.length) { undoPoint(c); return true; }
      return false;
    }
    if (T.mode === 'pts') {
      if (k === 'Escape') { if (!ED.g) stopTool(c); return true; }
      if ((k === 'Backspace' || k === 'Delete') && !mod) { if (!ED.g) deleteSel(c); return true; }
      if (DIRS[k] && !mod && !e.altKey) {
        if (ED.g) return true;
        var step = e.shiftKey ? 10 : 1;
        return nudge(c, DIRS[k][0] * step, DIRS[k][1] * step) || true;
      }
      if (mod && (k === 'a' || k === 'A')) {
        var paths = pathsNow(c);
        if (!paths || ED.g) return true;
        ED.sel = [];
        paths.forEach(function (p, pi) { p.pts.forEach(function (a, i2) { ED.sel.push(key(pi, i2)); }); });
        syncPts(c);
        say(describe(paths));
        return true;
      }
      if (mod && (k === 'z' || k === 'Z' || k === 'y' || k === 'Y')) endNudge();   /* then the studio's own undo runs */
      return false;
    }
    return false;
  }
  window.addEventListener('keydown', function (e) {
    var c = T.c;
    if (!T.mode || !c || blocked(c, e)) return;
    if (onKey(c, e)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  hook('key', function (c, e) {
    if (!T.mode || blocked(c, e)) return false;
    if (onKey(c, e)) { e.preventDefault(); return true; }
    return false;
  });

  /* ---------- Hooks, toolbar and commands ---------- */
  hook('init', function (c) { regIcons(c); bindScene(c); });
  hook('select', function (c, ids) {
    bindScene(c);
    if (T.mode === 'pts' && !(ids && ids.length === 1 && ids[0] === ED.id)) stopTool(c);
  });
  hook('page', function (c) {
    /* Another page: what was half drawn stays behind (it must not land on this page). */
    if (T.mode === 'pen') { PN.pts = []; PN.lastId = null; }
    if (T.mode === 'pts') ED.conv = null;
    if (T.mode) stopTool(c);
  });
  hook('toolbar', function (c) {
    if (c.scene.tool() !== PEN) return null;
    regIcons(c);
    return '<span class="sx-tb-label" data-pri="1">' + c.ic('vp-pen') + 'Pen</span>' +
      (c.isPhone && c.isPhone() ? '' : '<span class="sx-tb-label sxv-tb-hint" data-pri="3">Click to add points. Press and drag for a curve. Click the first point to close the shape.</span>');
  });

  CMDS.penStart = function (c) { if (c.scene.tool() === PEN) stopTool(c); else startPen(c); };
  CMDS.editPoints = function (c) { startEdit(c); };
  CMDS.toVector = function (c) {
    var ids = (c.sel ? c.sel() : c.scene.selection()), list = ids.map(function (id) { return c.scene.layer(id); });
    var todo = list.filter(function (l) { return l && l.type === 'shape' && !l.locked && !V.isVector(l) && V.local(l); });
    if (!todo.length) { c.toast(list.some(function (l) { return V.isVector(l); }) ? 'This is already a vector shape. Use Edit points to reshape it.' : 'Select a shape to turn it into a vector shape.'); return; }
    var run = function () { todo.forEach(function (l) { var p = vectorPatch(l); if (p) c.scene.update(l.id, p); }); };
    if (c.batch) c.batch(run); else run();
    c.renderToolbar();
    c.toast(todo.length === 1 ? 'Now a vector shape. Use Edit points to reshape it.' : todo.length + ' shapes are now vector shapes.');
  };

  /* The Draw panel (le-studio-draw.js) shows these notes while the pen is on. */
  P._drawPen = {
    tool: PEN,
    title: 'Draw a shape with the pen',
    tip: 'Click to place points, press and drag for curves. Click the first point to close the shape.',
    note: 'Enter or a double-click finishes an open line. Backspace removes the last point. Later, select the shape and choose Edit points to reshape it.'
  };

  window.LEStudioPen = {
    start: function () { startPen(window.LEStudio); },
    edit: function () { startEdit(window.LEStudio); },
    stop: function () { stopTool(window.LEStudio); },
    /* What the tools are doing, for tests and other modules: { mode: 'pen' | 'pts' | null, points, id, selected } */
    state: function () {
      var c = T.c, paths = T.mode === 'pts' && c ? pathsNow(c) : null;
      return { mode: T.mode, points: T.mode === 'pen' ? PN.pts.length : paths ? count(paths) : 0, id: T.mode === 'pts' ? ED.id : null, selected: T.mode === 'pts' ? ED.sel.slice() : [] };
    },
    PEN: PEN, PTS: PTS
  };
  var c0 = window.LEStudio;
  if (c0 && c0.scene) { regIcons(c0); bindScene(c0); }
})();

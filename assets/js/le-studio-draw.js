/* JustEdit Design Studio: Draw (round 5). Lines, arrows, curves, elbows, polylines, arcs and freehand lines as editable
   vector layers (le-lines.js draws them), plus pens: pen (pressure), marker, highlighter (multiply, straightens when held),
   pencil (grain), calligraphy (a flat nib) and an eraser for strokes. Deferred module "draw" (le-studio-lazy.js); styles
   studio-draw.css (prefix sxd-). Docs: docs/PANEL-UX.md "Draw".

   - The Draw panel: one strip of line tools, one of pens, then the options of the tool in use. Changing an option also
     changes the line or stroke that is selected, so drawing then tweaking needs no extra clicks.
   - On the canvas: a drag draws (Shift snaps to 15°); polyline points are clicks, Enter / double-click / Finish ends it,
     Esc finishes and a second Esc puts the tool down. A tap draws a default line. Every stroke or edit is one undo step.
   - A selected line shows its own handles (ends, curve controls, the arc's middle, an elbow's bend, polyline points and
     "+" between them) instead of the box; the quick toolbar shows its colour, width, ends and dash.
   Public: window.LEStudioDraw (start, stop, tool, settings, finish). */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var H = P._hooks = P._hooks || {};
  var CMDS = P._cmds = P._cmds || {};
  if (!LE || !LE.lines) return;
  var LN = LE.lines;
  function hook(n, f) { (H[n] = H[n] || []).push(f); }

  /* ---------- Tools ---------- */
  var TOOLS = [
    { id: 'line', g: 'lines', label: 'Line', kind: 'straight', ends: ['none', 'none'], tip: 'Drag to draw a straight line. Hold Shift to snap to 15°.' },
    { id: 'arrow', g: 'lines', label: 'Arrow', kind: 'straight', ends: ['none', 'arrow'], tip: 'Drag from the tail to the tip. Hold Shift to snap to 15°.' },
    { id: 'curve', g: 'lines', label: 'Curve', kind: 'curve', ends: ['none', 'none'], tip: 'Drag from start to end, then shape it with the two round handles.' },
    { id: 'elbow', g: 'lines', label: 'Elbow', kind: 'elbow', ends: ['none', 'arrow'], tip: 'Drag to connect two points with right angles. Move the middle handle to shift the bend.' },
    { id: 'poly', g: 'lines', label: 'Polyline', kind: 'poly', ends: ['none', 'none'], tip: 'Click to add points. Double-click, press Enter or tap Finish to end it.' },
    { id: 'arc', g: 'lines', label: 'Arc', kind: 'arc', ends: ['none', 'none'], tip: 'Drag from start to end, then pull the middle handle to bend it.' },
    { id: 'free', g: 'lines', label: 'Free line', kind: 'free', ends: ['none', 'none'], tip: 'Draw freely: it becomes a smooth vector line that can take arrow ends.' },
    { id: 'pen', g: 'pens', label: 'Pen', tip: 'A crisp line. With a stylus it follows your pressure.' },
    { id: 'marker', g: 'pens', label: 'Marker', tip: 'A flat, slightly see-through marker.' },
    { id: 'highlighter', g: 'pens', label: 'Highlighter', tip: 'Wide and see-through, it darkens what it covers. Hold still at the end to make it straight.' },
    { id: 'pencil', g: 'pens', label: 'Pencil', tip: 'A soft graphite line with grain.' },
    { id: 'calligraphy', g: 'pens', label: 'Calligraphy', tip: 'A flat nib: thick and thin by direction.' },
    { id: 'eraser', g: 'pens', label: 'Eraser', tip: 'Drag over strokes and lines to remove them.' }
  ];
  var BY = {}; TOOLS.forEach(function (t) { BY[t.id] = t; });
  var KIND_TOOL = { straight: 'line', curve: 'curve', elbow: 'elbow', poly: 'poly', arc: 'arc', free: 'free' };
  var PEN_MODES = [['pen', 'Pen'], ['marker', 'Marker'], ['highlighter', 'Highlighter'], ['pencil', 'Pencil'], ['calligraphy', 'Calligraphy']];
  var HL_COLORS = ['#FFE56A', '#FFB86B', '#FF8FB1', '#B9F27C', '#7FE3F0', '#C9B6FF'];
  var ICONS = {
    'dw-line': '<path d="M5 19L19 5"/>',
    'dw-arrow': '<path d="M5 19L18 6"/><path d="M10 5.5h8.5V14" />',
    'dw-curve': '<path d="M4 18C7 4 16 20 20 6"/>',
    'dw-elbow': '<path d="M4 6h8v12h8"/>',
    'dw-poly': '<path d="M3 18l5-9 5 6 4-9 4 4"/>',
    'dw-arc': '<path d="M4 17a8 8 0 0 1 16 0"/>',
    'dw-free': '<path d="M3 15c2-5 4-6 6-2s3 4 5 0 4-5 7-2"/>',
    'dw-pen': '<path d="M4 20l1.4-4.6L15.8 5a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.6 18.6z"/><path d="M13.6 7.2l3.2 3.2"/>',
    'dw-marker': '<path d="M14.5 3.5l6 6-8 8-6-6z"/><path d="M6.5 11.5L4 17l3 3 5.5-2.5"/>',
    'dw-highlighter': '<path d="M9.5 13.5l7-9 3.5 3-7.5 8.5z"/><path d="M9.5 13.5L8 17l2.5 1 2-2.5"/><path d="M3 21h10" stroke-width="3" opacity=".45"/>',
    'dw-pencil': '<path d="M4.5 19.5l1-4.2L15.8 5l3.2 3.2L8.7 18.5z"/><path d="M4.5 19.5l3-1"/><path d="M13.8 7l3.2 3.2"/>',
    'dw-calligraphy': '<path d="M12 2.8l4.2 7.4L12 21l-4.2-10.8z"/><path d="M12 10.5v4"/><circle cx="12" cy="10" r="1.1"/>',
    'dw-eraser': '<path d="M8.5 20H20"/><path d="M4.6 15.4l9.3-9.3a2 2 0 0 1 2.8 0l2.2 2.2a2 2 0 0 1 0 2.8L12 18.1H7.3z"/><path d="M9.2 10.8l5 5"/>',
    'dw-width': '<path d="M4 7h16" stroke-width="1.4"/><path d="M4 12h16" stroke-width="2.6"/><path d="M4 17.5h16" stroke-width="4"/>',
    'dw-swap': '<path d="M5 9h13l-3.5-3.5M19 15H6l3.5 3.5"/>',
    'dw-draw': '<path d="M3 17c3-1 4-8 7-8s2 6 5 6 3-4 6-5"/>',
    'dw-vpen': '<path d="M12 3l5.5 9.5L14 19h-4l-3.5-6.5z"/><path d="M12 3v9"/><circle cx="12" cy="13.2" r="1.2"/><path d="M9.5 21.5h5"/>'
  };
  var D_DEF = {
    tool: 'pen', color: '#17131F', hl: '#FFE56A',
    widths: { line: 6, pen: 4, marker: 14, highlighter: 26, pencil: 4, calligraphy: 12, eraser: 24 },
    opac: { line: 1, pen: 1, marker: 0.9, highlighter: 0.55, pencil: 1, calligraphy: 1 },
    ends: {}, dash: 'solid', cap: 'round', smoothing: 0.55, hold: true
  };
  TOOLS.forEach(function (t) { if (t.ends) D_DEF.ends[t.id] = t.ends.slice(); });

  function settings(c) {
    var d = c.S.draw || (c.S.draw = {});
    Object.keys(D_DEF).forEach(function (k) {
      var v = D_DEF[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) { var o = d[k] && typeof d[k] === 'object' ? d[k] : (d[k] = {}); Object.keys(v).forEach(function (kk) { if (o[kk] == null) o[kk] = Array.isArray(v[kk]) ? v[kk].slice() : v[kk]; }); }
      else if (d[k] == null) d[k] = v;
    });
    if (!BY[d.tool]) d.tool = 'pen';
    return d;
  }
  function save(c) { var d = settings(c); d.mode = BY[d.tool].g === 'pens' && d.tool !== 'eraser' ? d.tool : (d.mode || 'pen'); c.lsSet('le-studio-draw', d); }
  function fam(tool) { return BY[tool] && BY[tool].g === 'lines' ? 'line' : tool; }
  function isLineTool(t) { return !!(BY[t] && BY[t].g === 'lines'); }
  function colorFor(d, t) { return t === 'highlighter' ? d.hl : d.color; }
  function k(c) { var cc = c.center ? c.center() : null; return cc && cc.k ? cc.k : 1; }

  /* ---------- History: one undo step for a whole stroke or edit ---------- */
  var seq = 0;
  function session(c) {
    var s = c.scene;
    return {
      key: 'sxd' + (++seq), first: null,
      mark: function () { var h = s._hist; if (!this.first && h && h.undo.length) this.first = h.undo[h.undo.length - 1]; },
      seal: function () {
        var h = s._hist;
        if (h && this.first) { var i = h.undo.lastIndexOf(this.first); if (i >= 0 && h.undo.length > i + 1) h.undo.splice(i + 1); }
        if (s._endHist) s._endHist();
        if (c.onHistory) c.onHistory({ canUndo: s.canUndo(), canRedo: s.canRedo() });
        if (c.markDirty) c.markDirty();
      }
    };
  }

  /* ---------- Geometry helpers ---------- */
  function snap15(a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    var ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12);
    return [a[0] + Math.cos(ang) * len, a[1] + Math.sin(ang) * len];
  }
  /* Control points for a kind, from a drag a → b. */
  function ptsFor(kind, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    var nx = dy / L, ny = -dx / L;   /* to the left of the drag: a left-to-right drag bows upwards */
    if (kind === 'curve') return [a, [a[0] + dx * 0.25 + nx * L * 0.32, a[1] + dy * 0.25 + ny * L * 0.32], [a[0] + dx * 0.75 + nx * L * 0.32, a[1] + dy * 0.75 + ny * L * 0.32], b];
    if (kind === 'arc') return [a, [a[0] + dx / 2 + nx * L * 0.3, a[1] + dy / 2 + ny * L * 0.3], b];
    return [a, b];
  }
  function rdp(pts, eps) {
    if (pts.length < 3) return pts.slice();
    var keep = new Array(pts.length); keep[0] = keep[pts.length - 1] = true;
    var stack = [[0, pts.length - 1]];
    while (stack.length) {
      var r = stack.pop(), a = pts[r[0]], b = pts[r[1]], best = -1, bi = -1;
      for (var i = r[0] + 1; i < r[1]; i++) {
        var dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
        var d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + b[0] * a[1] - b[1] * a[0]) / l;
        if (d > best) { best = d; bi = i; }
      }
      if (best > eps) { keep[bi] = true; stack.push([r[0], bi], [bi, r[1]]); }
    }
    return pts.filter(function (p, i) { return keep[i]; });
  }
  function average(pts, win) {
    if (!win || pts.length < 3) return pts;
    return pts.map(function (p, i) {
      if (i === 0 || i === pts.length - 1) return p;
      var sx = 0, sy = 0, n = 0;
      for (var j = Math.max(0, i - win); j <= Math.min(pts.length - 1, i + win); j++) { sx += pts[j][0]; sy += pts[j][1]; n++; }
      return [sx / n, sy / n];
    });
  }
  function bakeInk(layer, docs) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    docs.forEach(function (p) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); });
    var pad = (layer.width || 4) + 2;
    var x = x0 - pad, y = y0 - pad;
    return { x: x, y: y, w: Math.max(8, x1 - x0 + pad * 2), h: Math.max(8, y1 - y0 + pad * 2), points: docs.map(function (p) { return [Math.round((p[0] - x) * 100) / 100, Math.round((p[1] - y) * 100) / 100, p[2] == null ? 0.5 : p[2]]; }) };
  }

  /* ---------- Page coordinates ---------- */
  function docAt(c, e) {
    var pr = c.scene.pageRect(), d = c.doc();
    return [(e.clientX - pr.left) / pr.width * d.width, (e.clientY - pr.top) / pr.height * d.height];
  }
  function toCss(c, p) {
    var s = c.scene;
    if (s._docToCss) { var q = s._docToCss(p[0], p[1]); return [q.x, q.y]; }
    var pr = s.pageRect(), r = s.el.getBoundingClientRect(), d = c.doc();
    return [pr.left - r.left + p[0] / d.width * pr.width, pr.top - r.top + p[1] / d.height * pr.height];
  }
  function zoom(c) { return c.scene.zoom ? c.scene.zoom() || 1 : 1; }

  /* ---------- The drawing overlay (on while the Draw tool is on) ---------- */
  var T = { c: null, ov: null, g: null, poly: null, live: null };
  function active(c) { return !!(c && c.scene && c.scene.tool() === 'draw'); }
  /* The pen tool for shapes (le-studio-pen.js, command penStart) is its own tool on the canvas; this panel offers it and
     shows its notes while it is on. */
  function penOn(c) { return !!(c && c.scene && c.scene.tool() === 'vpen'); }
  var PEN_NOTES = { title: 'Draw a shape with the pen', tip: 'Click to place points, press and drag for curves. Click the first point to close the shape.', note: 'Enter or a double-click finishes an open line. Backspace removes the last point.' };
  function mount(c) {
    if (T.ov && T.ov.isConnected) { T.ov.setAttribute('data-tool', settings(c).tool); return; }
    T.c = c;
    var ov = document.createElement('div');
    ov.className = 'sxd-ov';
    ov.setAttribute('aria-hidden', 'true');
    ov.setAttribute('data-tool', settings(c).tool);
    T.live = document.createElement('div');
    T.live.className = 'sxd-live';
    T.live.setAttribute('role', 'status');
    T.live.setAttribute('aria-live', 'polite');
    c.scene.el.appendChild(ov);
    c.scene.el.appendChild(T.live);
    T.ov = ov;
    ov.addEventListener('pointerdown', function (e) { stop(e); down(c, e); });
    ov.addEventListener('pointermove', function (e) { stop(e); move(c, e); });
    ov.addEventListener('pointerup', function (e) { stop(e); up(c, e); });
    ov.addEventListener('pointercancel', function (e) { stop(e); up(c, e, true); });
    ov.addEventListener('dblclick', function (e) { stop(e); if (T.poly) finishPoly(c); });
    ov.addEventListener('contextmenu', function (e) { e.preventDefault(); e.stopPropagation(); });
    placeHandles(c);
  }
  function unmount(c) {
    if (T.poly) finishPoly(c);
    if (T.g && T.g.timer) clearTimeout(T.g.timer);
    T.g = null;
    if (T.ov) T.ov.remove();
    if (T.live) T.live.remove();
    T.ov = null; T.live = null;
    if (c) placeHandles(c);
  }
  function stop(e) { e.stopPropagation(); }
  function say(msg) { if (T.live) { T.live.textContent = ''; setTimeout(function () { if (T.live) T.live.textContent = msg; }, 20); } }

  function down(c, e) {
    if (e.button != null && e.button > 0) return;
    if (T.g) return;   /* a second finger while drawing: ignored */
    e.preventDefault();
    try { T.ov.setPointerCapture(e.pointerId); } catch (err) {}
    var d = settings(c), t = d.tool, p = docAt(c, e);
    if (!c.S.project) return;
    if (t === 'poly') { polyClick(c, p, e); return; }
    if (t === 'eraser') { T.g = { type: 'erase', s: session(c), hit: {}, last: p, pid: e.pointerId }; erase(c, p, p); return; }
    if (isLineTool(t) && t !== 'free') { T.g = { type: 'line', t: t, a: p, b: p, css: [e.clientX, e.clientY], moved: false, s: session(c), pid: e.pointerId }; return; }
    var pr = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.55;
    T.g = { type: 'ink', t: t, pts: [[p[0], p[1], pr]], css: [e.clientX, e.clientY], anchor: [e.clientX, e.clientY], s: session(c), pid: e.pointerId, id: null };
    if (t !== 'free') inkUpdate(c);
    armHold(c);
  }
  function move(c, e) {
    var g = T.g;
    if (!g) { if (T.poly && e.pointerType !== 'touch') polyHover(c, docAt(c, e), e); return; }
    if (g.pid != null && e.pointerId !== g.pid) return;
    var p = docAt(c, e);
    if (g.type === 'erase') { erase(c, g.last, p); g.last = p; return; }
    if (g.type === 'line') {
      if (!g.moved && Math.hypot(e.clientX - g.css[0], e.clientY - g.css[1]) < 4) return;
      g.moved = true;
      g.b = e.shiftKey ? snap15(g.a, p) : p;
      lineUpdate(c, g);
      return;
    }
    if (g.type === 'ink') {
      if (g.straight) {
        var a = g.pts[0], b = e.shiftKey ? snap15(a, p) : p;
        if (g.t === 'highlighter' && !e.shiftKey) { var dy = Math.abs(b[1] - a[1]), dx = Math.abs(b[0] - a[0]); if (dy < dx * 0.1) b = [b[0], a[1]]; }
        g.pts = [a, [b[0], b[1], a[2]]];
        inkUpdate(c);
        return;
      }
      var last = g.css;
      if (Math.hypot(e.clientX - last[0], e.clientY - last[1]) < (g.t === 'free' ? 2 : 1.2)) return;
      g.css = [e.clientX, e.clientY];
      var pr = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.55;
      g.pts.push([p[0], p[1], pr]);
      if (Math.hypot(e.clientX - g.anchor[0], e.clientY - g.anchor[1]) > 5) { g.anchor = [e.clientX, e.clientY]; armHold(c); }
      inkUpdate(c);
    }
  }
  function up(c, e, cancelled) {
    var g = T.g;
    if (!g) return;
    if (g.pid != null && e && e.pointerId !== g.pid) return;
    if (g.timer) clearTimeout(g.timer);
    T.g = null;
    if (g.type === 'erase') { finishErase(c, g); return; }
    if (g.type === 'line') {
      if (cancelled && !g.id) return;
      if (!g.moved) {   /* a tap: a default line from here, to the right */
        var len = 240 * k(c);
        g.b = [g.a[0] + len, g.a[1]];
        if (g.t === 'elbow') g.b = [g.a[0] + len, g.a[1] + len * 0.5];
        lineUpdate(c, g);
      }
      g.s.seal();
      if (g.id) { c.scene.select([g.id]); placeHandles(c); }
      return;
    }
    if (g.type === 'ink') {
      if (g.t === 'free') finishFree(c, g);
      else { if (!g.id) inkUpdate(c); g.s.seal(); }
      if (g.id) c.scene.select([g.id]);
      placeHandles(c);
    }
  }
  function armHold(c) {
    var g = T.g;
    if (!g || g.type !== 'ink') return;
    if (g.timer) clearTimeout(g.timer);
    if (!settings(c).hold) return;
    g.timer = setTimeout(function () {
      if (T.g !== g || g.straight || g.pts.length < 3) return;
      var a = g.pts[0], b = g.pts[g.pts.length - 1];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) * zoom(c) < 16) return;
      g.straight = true;
      if (g.t === 'highlighter' && Math.abs(b[1] - a[1]) < Math.abs(b[0] - a[0]) * 0.1) b = [b[0], a[1], b[2]];
      g.pts = [a, [b[0], b[1], a[2]]];
      inkUpdate(c);
      if (T.ov) T.ov.classList.add('is-straight');
      setTimeout(function () { if (T.ov) T.ov.classList.remove('is-straight'); }, 500);
      say('Straightened');
    }, 520);
  }

  /* A line being dragged out. */
  function lineStyle(c, t) {
    var d = settings(c);
    return { stroke: { width: Math.max(0.5, d.widths.line * k(c)), color: d.color, cap: d.cap, join: 'round' }, start: d.ends[t][0], end: d.ends[t][1], dash: d.dash, opacity: d.opac.line };
  }
  function lineUpdate(c, g) {
    var kind = BY[g.t].kind;
    var pts = ptsFor(kind, g.a, g.b);
    if (!g.id) {
      var st = lineStyle(c, g.t);
      var spec = LN.make({ kind: kind, pts: pts, stroke: st.stroke, start: st.start, end: st.end, dash: st.dash, opacity: st.opacity,
        axis: Math.abs(g.b[0] - g.a[0]) >= Math.abs(g.b[1] - g.a[1]) ? 'h' : 'v', name: lineName(g.t, st) });
      g.id = c.scene.add(spec);
      g.s.mark();
      return;
    }
    var l = c.scene.layer(g.id);
    if (!l) return;
    var patch = { params: Object.assign({}, l.params) };
    if (kind === 'elbow') patch.params.axis = Math.abs(g.b[0] - g.a[0]) >= Math.abs(g.b[1] - g.a[1]) ? 'h' : 'v';
    c.scene.update(g.id, LN.rebake(l, pts, patch), { coalesce: g.s.key });
    g.s.mark();
  }
  function lineName(t, st) {
    if (st.end !== 'none' || st.start !== 'none') return t === 'curve' ? 'Curved arrow' : t === 'elbow' ? 'Elbow arrow' : t === 'arc' ? 'Arc arrow' : 'Arrow';
    return { line: 'Line', arrow: 'Line', curve: 'Curve', elbow: 'Elbow line', poly: 'Polyline', arc: 'Arc', free: 'Free line' }[t] || 'Line';
  }

  /* Freehand strokes (pens) and the freehand vector line. */
  function inkUpdate(c) {
    var g = T.g;
    if (!g) return;
    var d = settings(c), t = g.t;
    if (t === 'free') {
      if (g.pts.length < 2) return;
      var st = lineStyle(c, 'free');
      var pts = g.pts.map(function (p) { return [p[0], p[1]]; });
      if (!g.id) {
        g.id = c.scene.add(LN.make({ kind: 'free', pts: pts, stroke: st.stroke, start: st.start, end: st.end, dash: st.dash, opacity: st.opacity, name: lineName('free', st) }));
        g.s.mark();
      } else {
        var l = c.scene.layer(g.id);
        if (l) { c.scene.update(g.id, LN.rebake(l, pts), { coalesce: g.s.key }); g.s.mark(); }
      }
      return;
    }
    var width = Math.max(0.5, d.widths[t] * k(c));
    if (!g.id) {
      var layer = { type: 'path', mode: t, width: width, color: colorFor(d, t), smoothing: d.smoothing, opacity: d.opac[t] == null ? 1 : d.opac[t],
        blend: t === 'highlighter' ? 'multiply' : 'source-over', name: { pen: 'Pen', marker: 'Marker', highlighter: 'Highlight', pencil: 'Pencil', calligraphy: 'Calligraphy' }[t] };
      Object.assign(layer, bakeInk(layer, g.pts));
      g.id = c.scene.add(layer);
      g.s.mark();
      return;
    }
    var cur = c.scene.layer(g.id);
    if (!cur) return;
    c.scene.update(g.id, bakeInk(cur, g.pts), { coalesce: g.s.key });
    g.s.mark();
  }
  function finishFree(c, g) {
    if (!g.id) return;
    var l = c.scene.layer(g.id);
    if (!l) return;
    var d = settings(c);
    var pts = g.straight ? g.pts.map(function (p) { return [p[0], p[1]]; }) : average(g.pts.map(function (p) { return [p[0], p[1]]; }), Math.round(d.smoothing * 4));
    var eps = Math.max(0.4, 0.8 / zoom(c));
    var out = rdp(pts, eps);
    while (out.length > 256) { eps *= 1.5; out = rdp(pts, eps); }
    if (out.length === 2 && !g.straight && pts.length > 2) out = [pts[0], pts[pts.length - 1]];
    c.scene.update(g.id, LN.rebake(l, out), { coalesce: g.s.key });
    g.s.mark();
    g.s.seal();
  }

  /* Polyline: clicks add points; the last point follows the pointer. */
  function polyClick(c, p, e) {
    var now = Date.now();
    var P0 = T.poly;
    if (P0 && !c.scene.layer(P0.id)) P0 = T.poly = null;   /* undone meanwhile */
    if (P0) {
      var last = P0.pts[P0.pts.length - 1];
      if (e.shiftKey) p = snap15(last, p);
      var near = Math.hypot(p[0] - last[0], p[1] - last[1]) * zoom(c) < 8;
      if (near && now - P0.at < 450) { finishPoly(c); return; }
      var first = P0.pts[0];
      if (P0.pts.length >= 2 && Math.hypot(p[0] - first[0], p[1] - first[1]) * zoom(c) < 10) { P0.pts.push(first.slice()); P0.live = null; polyWrite(c); finishPoly(c); return; }
      if (!near) P0.pts.push(p);
      P0.at = now;
      P0.live = null;
      polyWrite(c);
      say(P0.pts.length + ' points. Enter or double-click to finish.');
      return;
    }
    var s = session(c);
    T.poly = { s: s, pts: [p], live: null, at: now, id: null };
    var st = lineStyle(c, 'poly');
    T.poly.id = c.scene.add(LN.make({ kind: 'poly', pts: [p, [p[0] + 0.01, p[1]]], stroke: st.stroke, start: st.start, end: st.end, dash: st.dash, opacity: st.opacity, name: lineName('poly', st) }));
    s.mark();
    c.scene.select([]);   /* selected only once it is finished (Backspace removes the last point meanwhile) */
    c.renderToolbar();
    say('Polyline started. Click to add points; Enter or double-click to finish.');
  }
  function polyHover(c, p, e) {
    var P0 = T.poly;
    if (!P0) return;
    var last = P0.pts[P0.pts.length - 1];
    P0.live = e && e.shiftKey ? snap15(last, p) : p;
    polyWrite(c);
  }
  function polyWrite(c) {
    var P0 = T.poly, l = P0 && c.scene.layer(P0.id);
    if (!l) return;
    var pts = P0.pts.concat(P0.live ? [P0.live] : []);
    if (pts.length < 2) pts = [pts[0], [pts[0][0] + 0.01, pts[0][1]]];
    c.scene.update(P0.id, LN.rebake(l, pts), { coalesce: P0.s.key });
    P0.s.mark();
  }
  function finishPoly(c) {
    var P0 = T.poly;
    if (!P0) return false;
    T.poly = null;
    var l = c.scene.layer(P0.id);
    if (!l) { c.renderToolbar(); return true; }
    var pts = [];
    P0.pts.forEach(function (p) { var q = pts[pts.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.5) pts.push(p); });
    if (pts.length < 2) { c.scene.remove([P0.id]); P0.s.mark(); P0.s.seal(); c.renderToolbar(); say('Polyline removed: it needs two points.'); return true; }
    c.scene.update(P0.id, LN.rebake(l, pts), { coalesce: P0.s.key });
    P0.s.mark();
    P0.s.seal();
    c.scene.select([P0.id]);
    c.renderToolbar();
    placeHandles(c);
    say('Polyline finished with ' + pts.length + ' points.');
    return true;
  }

  /* Eraser: whole strokes and lines it touches; one undo step. */
  function erasable(l) { return l && !l.locked && l.visible !== false && (l.type === 'path' || LN.isLine(l)); }
  function erase(c, a, b) {
    var g = T.g, s = c.scene;
    var steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * zoom(c) / 4));
    var rad = settings(c).widths.eraser / 2 / zoom(c);
    var raw = s._doc ? s._doc.layers : [];
    raw.forEach(function (l) {
      if (!erasable(l) || g.hit[l.id] || (s._locked && s._locked(l))) return;
      for (var i = 0; i <= steps; i++) {
        var x = a[0] + (b[0] - a[0]) * i / steps, y = a[1] + (b[1] - a[1]) * i / steps;
        if (hitsNear(s, l, x, y, rad)) { g.hit[l.id] = 1; break; }
      }
    });
    var ids = Object.keys(g.hit).filter(function (id) { var l = s.layer(id); return l && l.visible !== false; });
    ids.forEach(function (id) { s.update(id, { visible: false }, { coalesce: g.s.key }); g.s.mark(); });
  }
  function hitsNear(s, l, x, y, rad) {
    if (s._hits && s._hits(l, x, y)) return true;
    if (!rad) return false;
    for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4; if (s._hits && s._hits(l, x + Math.cos(a) * rad, y + Math.sin(a) * rad)) return true; }
    return false;
  }
  function finishErase(c, g) {
    var ids = Object.keys(g.hit);
    if (!ids.length) return;
    c.scene.remove(ids);
    g.s.mark();
    g.s.seal();
    say(ids.length === 1 ? 'One stroke erased.' : ids.length + ' strokes erased.');
  }

  /* ---------- Handles for a selected line ---------- */
  var HS = { el: null, svg: null, id: null, g: null };
  function selLine(c) {
    var ids = c.sel ? c.sel() : c.scene.selection();
    if (ids.length !== 1) return null;
    var l = c.scene.layer(ids[0]);
    return LN.isLine(l) && !l.locked ? l : null;
  }
  function handleSpecs(l) {
    var p = l.params || {}, kind = p.kind || 'straight', w = LN.worldPts(l), n = w.length;
    if (n < 2 || kind === 'free') return [];
    var list = [{ i: 0, role: 'end', label: 'Start of the line', at: w[0] }];
    if (kind === 'curve' && n >= 4) {
      list.push({ i: 1, role: 'ctrl', label: 'Curve handle near the start', at: w[1], from: w[0] }, { i: 2, role: 'ctrl', label: 'Curve handle near the end', at: w[2], from: w[3] });
    } else if (kind === 'arc' && n >= 3) {
      list.push({ i: 1, role: 'mid', label: 'Middle of the arc: drag to bend it', at: w[1] });
    } else if (kind === 'poly') {
      for (var i = 1; i < n - 1; i++) list.push({ i: i, role: 'vertex', label: 'Point ' + (i + 1) + ' of ' + n, at: w[i] });
      for (var j = 0; j < n - 1 && n < 256; j++) list.push({ i: j + 1, role: 'add', label: 'Add a point between ' + (j + 1) + ' and ' + (j + 2), at: [(w[j][0] + w[j + 1][0]) / 2, (w[j][1] + w[j + 1][1]) / 2] });
    } else if (kind === 'elbow') {
      var poly = LN.polyOf('elbow', w, p);
      list.push({ i: -1, role: 'bend', label: 'Bend: drag to move it', at: [(poly[1][0] + poly[2][0]) / 2, (poly[1][1] + poly[2][1]) / 2] });
    }
    list.push({ i: n - 1, role: 'end', label: 'End of the line', at: w[n - 1] });
    return list;
  }
  function placeHandles(c) {
    var s = c.scene, l = selLine(c);
    var tool = s.tool();
    var show = l && !T.g && (tool === 'select' || tool === 'draw') && !s._crop && !(s._gesture && /^(move|resize|rotate)$/.test(s._gesture.type)) && !(T.poly && T.poly.id === l.id);
    var specs = show ? handleSpecs(l) : [];
    s.el.classList.toggle('sxd-on', !!(show && specs.length));
    if (!specs.length) { if (HS.el) HS.el.hidden = true; HS.id = null; return; }
    if (!HS.el || !HS.el.isConnected) {
      HS.el = document.createElement('div');
      HS.el.className = 'sxd-hs';
      HS.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      HS.svg.setAttribute('class', 'sxd-guides');
      HS.svg.setAttribute('aria-hidden', 'true');
      HS.el.appendChild(HS.svg);
      s.el.appendChild(HS.el);
    }
    HS.el.hidden = false;
    var sig = l.id + ':' + specs.map(function (h) { return h.role + h.i; }).join(',');
    if (HS.sig !== sig) {
      [].slice.call(HS.el.querySelectorAll('.sxd-h')).forEach(function (n) { n.remove(); });
      specs.forEach(function (h) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'sxd-h is-' + h.role;
        b.setAttribute('data-role', h.role);
        b.setAttribute('data-i', h.i);
        b.setAttribute('aria-label', h.label + (h.role === 'add' ? '' : '. Arrow keys move it.'));
        b.title = h.role === 'add' ? 'Drag to add a point' : h.role === 'vertex' ? 'Drag to move · double-click to remove' : '';
        bindHandle(c, b);
        HS.el.appendChild(b);
      });
      HS.sig = sig;
    }
    HS.id = l.id;
    var nodes = HS.el.querySelectorAll('.sxd-h');
    var guides = '';
    specs.forEach(function (h, idx) {
      var q = toCss(c, h.at), n = nodes[idx];
      if (!n) return;
      n.style.left = q[0] + 'px';
      n.style.top = q[1] + 'px';
      n.setAttribute('aria-label', h.label + (h.role === 'add' ? '' : '. Arrow keys move it.'));
      if (h.from) { var f = toCss(c, h.from); guides += '<line x1="' + f[0] + '" y1="' + f[1] + '" x2="' + q[0] + '" y2="' + q[1] + '"/>'; }
    });
    HS.svg.innerHTML = guides;
  }
  var placeSoon = (function () { var raf = 0; return function (c) { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; placeHandles(c); }); }; })();

  function bindHandle(c, b) {
    b.addEventListener('pointerdown', function (e) {
      e.stopPropagation();
      e.preventDefault();
      if (e.button != null && e.button > 0) return;
      var l = c.scene.layer(HS.id);
      if (!l) return;
      try { b.setPointerCapture(e.pointerId); } catch (err) {}
      HS.g = { id: l.id, role: b.getAttribute('data-role'), i: Number(b.getAttribute('data-i')), s: session(c), pid: e.pointerId, css: [e.clientX, e.clientY], moved: false, inserted: false };
      b.classList.add('is-drag');
    });
    b.addEventListener('pointermove', function (e) {
      e.stopPropagation();
      var g = HS.g;
      if (!g || e.pointerId !== g.pid) return;
      if (!g.moved && Math.hypot(e.clientX - g.css[0], e.clientY - g.css[1]) < 2) return;
      g.moved = true;
      dragHandle(c, g, docAt(c, e), e.shiftKey);
    });
    var end = function (e) {
      e.stopPropagation();
      var g = HS.g;
      if (!g || e.pointerId !== g.pid) return;
      HS.g = null;
      b.classList.remove('is-drag');
      g.s.seal();
      placeHandles(c);
      c.renderToolbar();
    };
    b.addEventListener('pointerup', end);
    b.addEventListener('pointercancel', end);
    b.addEventListener('dblclick', function (e) {
      e.stopPropagation();
      if (b.getAttribute('data-role') !== 'vertex') return;
      removeVertex(c, Number(b.getAttribute('data-i')));
    });
    b.addEventListener('keydown', function (e) {
      var role = b.getAttribute('data-role'), i = Number(b.getAttribute('data-i'));
      if ((e.key === 'Delete' || e.key === 'Backspace') && role === 'vertex') { e.preventDefault(); e.stopPropagation(); removeVertex(c, i); return; }
      var dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!dir || role === 'add') return;
      e.preventDefault();
      e.stopPropagation();
      var l = c.scene.layer(HS.id);
      if (!l) return;
      var step = (e.shiftKey ? 10 : 1);
      var at;
      if (role === 'bend') { var poly = LN.polyOf('elbow', LN.worldPts(l), l.params); at = [(poly[1][0] + poly[2][0]) / 2, (poly[1][1] + poly[2][1]) / 2]; }
      else at = LN.worldPts(l)[i];
      var g = { id: l.id, role: role, i: i, s: session(c) };
      dragHandle(c, g, [at[0] + dir[0] * step, at[1] + dir[1] * step], false);
      g.s.seal();
      placeHandles(c);
      var again = HS.el && HS.el.querySelector('.sxd-h[data-role="' + role + '"][data-i="' + i + '"]');
      if (again && again !== document.activeElement) again.focus({ preventScroll: true });
    });
  }
  function dragHandle(c, g, p, shift) {
    var l = c.scene.layer(g.id);
    if (!l) return;
    var w = LN.worldPts(l), kind = (l.params && l.params.kind) || 'straight';
    var patch = { params: Object.assign({}, l.params) };
    if (g.role === 'add' && !g.inserted) { w.splice(g.i, 0, p); g.inserted = true; g.role = 'vertex'; }
    if (g.role === 'bend') {
      var a = w[0], b = w[w.length - 1], axis = patch.params.axis === 'v' ? 1 : 0;
      var span = b[axis] - a[axis];
      patch.params.mid = Math.abs(span) < 0.5 ? 0.5 : Math.round(Math.min(1, Math.max(0, (p[axis] - a[axis]) / span)) * 1000) / 1000;
    } else {
      if (shift && (g.role === 'end' || g.role === 'vertex')) {
        var other = g.i === 0 ? w[1] : w[g.i - 1];
        if (kind === 'straight' || kind === 'poly' || kind === 'elbow') p = snap15(other, p);
      }
      /* moving an end of a curve takes its own handle along, so the curve keeps its shape */
      if (kind === 'curve' && g.role === 'end' && w.length >= 4) {
        var ci = g.i === 0 ? 1 : 2, dx = p[0] - w[g.i][0], dy = p[1] - w[g.i][1];
        w[ci] = [w[ci][0] + dx, w[ci][1] + dy];
      }
      w[g.i] = p;
    }
    c.scene.update(g.id, LN.rebake(l, w, patch), { coalesce: g.s.key });
    g.s.mark();
    placeSoon(c);
  }
  function removeVertex(c, i) {
    var l = c.scene.layer(HS.id);
    if (!l) return;
    var w = LN.worldPts(l);
    if (w.length <= 2 || i <= 0 || i >= w.length - 1) return;
    w.splice(i, 1);
    var s = session(c);
    c.scene.update(l.id, LN.rebake(l, w), { coalesce: s.key });
    s.mark(); s.seal();
    placeHandles(c);
    say('Point removed.');
  }

  /* ---------- Starting and stopping ---------- */
  function start(c, tool, preset) {
    c = c || window.LEStudio;
    if (!c) return;
    if (!c.S.project && c.newDesign) c.newDesign(1080, 1080, 'Untitled design');
    T.byClick = null;
    var d = settings(c);
    if (T.poly) finishPoly(c);
    if (tool && BY[tool] && tool !== d.tool) {
      d.tool = tool;
      /* another tool: the line drawn last is let go, so the new options do not restyle it */
      var was = target(c);
      if (was && LN.isLine(was) && (was.params || {}).kind !== BY[tool].kind) c.scene.select([]);
    }
    if (preset && isLineTool(d.tool)) {
      if (preset.end) d.ends[d.tool][1] = preset.end;
      if (preset.start) d.ends[d.tool][0] = preset.start;
    }
    save(c);
    if (c.scene.tool() !== 'draw') c.scene.setTool('draw');
    mount(c);
    if (T.ov) T.ov.setAttribute('data-tool', d.tool);
    c.renderToolbar();
    refreshPanel(c);
  }
  function stopTool(c) {
    c = c || window.LEStudio;
    if (!c) return;
    if (c.scene.tool() === 'draw') c.scene.setTool('select'); else unmount(c);
  }

  /* ---------- Applying options (to the next stroke and to the selected one) ---------- */
  function target(c) {
    var ids = c.sel ? c.sel() : [];
    if (ids.length !== 1) return null;
    var l = c.scene.layer(ids[0]);
    if (!l || l.locked) return null;
    return LN.isLine(l) || l.type === 'path' ? l : null;
  }
  function famOfLayer(l) { return LN.isLine(l) ? 'line' : l && l.type === 'path' ? l.mode || 'pen' : null; }
  function patchLine(c, l, what, key) {
    var p = Object.assign({}, l.params || {}), stroke = Object.assign({ width: 4, color: '#17131F', cap: 'round', join: 'round' }, l.stroke || {});
    var patch = {};
    if (what.color != null) stroke.color = what.color;
    if (what.width != null) stroke.width = what.width;
    if (what.cap != null) stroke.cap = what.cap;
    if (what.color != null || what.width != null || what.cap != null) patch.stroke = stroke;
    ['dash', 'start', 'end', 'head'].forEach(function (kk) { if (what[kk] != null) { p[kk] = what[kk]; patch.params = p; } });
    if (what.opacity != null) patch.opacity = what.opacity;
    /* width and ends change the room the line needs: its box is worked out again */
    if (what.width != null || what.start != null || what.end != null || what.head != null) Object.assign(patch, LN.rebake(Object.assign({}, l, { stroke: stroke, params: p }), LN.worldPts(l)));
    c.patch([l.id], patch, key);
  }
  /* what: { color, width (setting units), opacity, dash, cap, start, end, smoothing, mode } */
  function apply(c, what, key) {
    var d = settings(c), t = d.tool, f = fam(t);
    if (what.color != null) { if (t === 'highlighter') d.hl = what.color; else d.color = what.color; }
    if (what.width != null) d.widths[f] = what.width;
    if (what.opacity != null && f !== 'eraser') d.opac[f] = what.opacity;
    if (what.dash != null) d.dash = what.dash;
    if (what.cap != null) d.cap = what.cap;
    if (what.start != null && d.ends[t]) d.ends[t][0] = what.start;
    if (what.end != null && d.ends[t]) d.ends[t][1] = what.end;
    if (what.smoothing != null) d.smoothing = what.smoothing;
    save(c);
    /* the line just drawn (still selected) follows: draw, then tweak. Pen strokes keep their ink. */
    var l = target(c);
    if (l && famOfLayer(l) === 'line' && f === 'line' && (l.params || {}).kind === BY[t].kind) editLayer(c, l, what, key);
  }
  /* Changes one layer; widths are given in setting units (× the page scale). */
  function editLayer(c, l, what, key) {
    var w = what.width != null ? Math.max(0.5, what.width * k(c)) : null;
    if (LN.isLine(l)) { patchLine(c, l, Object.assign({}, what, { width: w }), key); return; }
    var patch = {};
    if (what.color != null) patch.color = what.color;
    if (w != null) patch.width = w;
    if (what.opacity != null) patch.opacity = what.opacity;
    if (what.smoothing != null) patch.smoothing = what.smoothing;
    if (what.mode) { patch.mode = what.mode; patch.blend = what.mode === 'highlighter' ? 'multiply' : 'source-over'; }
    c.patch([l.id], patch, key);
  }

  /* ---------- UI pieces ---------- */
  function regIcons(c) { if (c && c.I) Object.keys(ICONS).forEach(function (kk) { if (!c.I[kk]) c.I[kk] = ICONS[kk]; }); }
  function endIcon(type, side) { return LN.icon(side === 'start' ? { start: type, end: 'none', head: 1.2 } : { end: type, start: 'none', head: 1.2 }); }
  function dashIcon(style) { return LN.icon({ dash: style, width: style === 'long' ? 1.4 : 2, cap: 'butt' }); }
  function kindIcon(kind) { return '<svg class="sx-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS['dw-' + (KIND_TOOL[kind] || 'line')] + '</svg>'; }
  function colors(c, t) {
    var out = [];
    var add = function (v) { if (typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v) && out.map(function (x) { return x.toLowerCase(); }).indexOf(v.toLowerCase()) < 0) out.push(v); };
    if (t === 'highlighter') HL_COLORS.forEach(add);
    (c.docColors ? c.docColors() : []).forEach(add);
    (c.PALETTE || []).forEach(add);
    return out;
  }
  function el(tag, cls, attrs, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    Object.keys(attrs || {}).forEach(function (a) { if (attrs[a] != null) n.setAttribute(a, attrs[a]); });
    if (text != null) n.textContent = text;
    return n;
  }
  /* A row of choices drawn as small pictures (ends, dashes): one tap. */
  function picks(host, label, items, value, onPick) {
    var row = el('div', 'sxd-picks', { role: 'radiogroup', 'aria-label': label });
    items.forEach(function (it) {
      var b = el('button', 'sxd-pick', { type: 'button', role: 'radio', 'aria-checked': String(it.id === value), 'aria-label': label + ': ' + it.label, title: it.label, 'data-v': it.id });
      b.innerHTML = it.icon;
      b.addEventListener('click', function () {
        [].forEach.call(row.children, function (x) { x.setAttribute('aria-checked', String(x === b)); });
        onPick(it.id);
      });
      row.appendChild(b);
    });
    row.addEventListener('keydown', function (e) {
      var list = [].slice.call(row.children), i = list.indexOf(document.activeElement);
      if (i < 0) return;
      var j = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % list.length : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (i - 1 + list.length) % list.length : -1;
      if (j < 0) return;
      e.preventDefault();
      list[j].focus();
      list[j].click();
    });
    host.appendChild(row);
    return row;
  }
  function endItems(side) { return LN.ENDS.map(function (e) { return { id: e[0], label: e[1], icon: endIcon(e[0], side) }; }); }
  function dashItems() { return LN.DASHES.map(function (x) { return { id: x[0], label: x[1], icon: dashIcon(x[0]) }; }); }

  /* The options of a tool (panel) or of a layer (Edit). o: { tool, layer } */
  function options(c, host, o) {
    var pk = LE.pk, d = settings(c);
    var layer = o.layer || null;
    var t = layer ? (LN.isLine(layer) ? KIND_TOOL[(layer.params || {}).kind] || 'line' : layer.mode || 'pen') : d.tool;
    var f = layer ? famOfLayer(layer) : fam(t);
    var line = f === 'line';
    var set = function (what, key) {
      if (layer) { var cur = c.scene.layer(layer.id); if (cur) editLayer(c, cur, what, key); layer = c.scene.layer(layer.id) || layer; }
      else apply(c, what, key);
    };
    var gk = function () { return c.gesture ? c.gesture() : null; };
    var key = gk();
    var curColor = layer ? (line ? (layer.stroke || {}).color : layer.color) : colorFor(d, t);
    var curWidth = layer ? Math.round((line ? (layer.stroke || {}).width || 4 : layer.width || 4) / k(c) * 10) / 10 : d.widths[f];
    var curOpac = layer ? (layer.opacity == null ? 1 : layer.opacity) : (d.opac[f] == null ? 1 : d.opac[f]);

    if (t === 'eraser' && !layer) {
      var es = pk.section(host, { title: 'Eraser' });
      pk.slider(es, { label: 'Size', min: 4, max: 120, value: d.widths.eraser, reset: 24, help: 'draw.size', onInput: function (v) { d.widths.eraser = v; save(c); } });
      es.appendChild(c.h('<p class="sx-note">Drag over strokes and lines to remove them. One drag is one undo step.</p>'));
      return;
    }
    if (layer && !line) {
      var ms = pk.section(host, { title: 'Pen', help: 'draw.pens' });
      picks(ms, 'Pen', PEN_MODES.map(function (m) { return { id: m[0], label: m[1], icon: c.ic('dw-' + m[0]) }; }), layer.mode || 'pen', function (v) { set({ mode: v }); });
    }
    if (layer && line) {
      var ks = pk.section(host, { title: 'Line type', help: 'draw.kind' });
      picks(ks, 'Line type', [['straight', 'Straight'], ['curve', 'Curve'], ['elbow', 'Elbow'], ['arc', 'Arc'], ['poly', 'Polyline']].map(function (x) { return { id: x[0], label: x[1], icon: kindIcon(x[0]) }; }),
        (layer.params || {}).kind, function (v) { convert(c, layer.id, v); });
      if ((layer.params || {}).kind === 'elbow') {
        pk.seg(ks, [{ id: 'h', label: 'Across first' }, { id: 'v', label: 'Down first' }], { value: (layer.params || {}).axis === 'v' ? 'v' : 'h', label: 'Bend direction', onChange: function (v) { var cur = c.scene.layer(layer.id); if (!cur) return; var p = Object.assign({}, cur.params, { axis: v }); c.patch([cur.id], LN.rebake(cur, LN.worldPts(cur), { params: p })); } });
      }
    }

    var cs = pk.section(host, { title: 'Colour', help: 'draw.color' });
    var sw = pk.swatches(cs, colors(c, t), {
      value: curColor, label: (line ? 'Line' : 'Pen') + ' colour',
      onPick: function (col) { set({ color: col }); c.renderToolbar(); },
      picker: function (anchor) {
        c.colorPop(anchor, { value: curColor, title: line ? 'Line colour' : 'Pen colour', onChange: function (v, kk) { curColor = v; set({ color: v }, kk); sw.set(v); c.renderToolbar(); } });
      }
    });

    var ss = pk.section(host, { title: 'Stroke' });   /* not "Size" over a slider called Size */
    pk.slider(ss, { label: line ? 'Width' : 'Size', min: 1, max: t === 'highlighter' || t === 'marker' ? 80 : line ? 40 : 60, step: 1, value: Math.round(curWidth), reset: D_DEF.widths[f] || 6, help: 'draw.size',
      onInput: function (v) { set({ width: v }, key); }, onChange: function () { key = gk(); c.renderToolbar(); } });
    pk.slider(ss, { label: 'Opacity', min: 5, max: 100, step: 1, unit: '%', value: Math.round(curOpac * 100), reset: Math.round((D_DEF.opac[f] == null ? 1 : D_DEF.opac[f]) * 100), help: 'draw.opacity',
      onInput: function (v) { set({ opacity: v / 100 }, key); }, onChange: function () { key = gk(); } });
    if (line) {
      var dash = layer ? (layer.params || {}).dash || 'solid' : d.dash;
      ss.appendChild(el('div', 'sxd-lab', null, 'Dash'));
      picks(ss, 'Dash', dashItems(), dash, function (v) { set({ dash: v }); c.renderToolbar(); });
      var cap = layer ? (layer.stroke || {}).cap || 'round' : d.cap;
      ss.appendChild(el('div', 'sxd-lab', null, 'Line caps'));
      pk.seg(ss, [{ id: 'round', label: 'Round' }, { id: 'square', label: 'Square' }, { id: 'butt', label: 'Flat' }], { value: cap, label: 'Line ends', onChange: function (v) { set({ cap: v }); } });

      var en = pk.section(host, { title: 'Ends', help: 'draw.ends' });
      var ends = layer ? [(layer.params || {}).start || 'none', (layer.params || {}).end || 'none'] : d.ends[t];
      en.appendChild(el('div', 'sxd-lab', null, 'Start'));
      picks(en, 'Start', endItems('start'), ends[0], function (v) { set({ start: v }); c.renderToolbar(); });
      en.appendChild(el('div', 'sxd-lab', null, 'End'));
      picks(en, 'End', endItems('end'), ends[1], function (v) { set({ end: v }); c.renderToolbar(); });
      var head = layer ? (layer.params || {}).head || 1 : null;
      if (layer) pk.slider(en, { label: 'End size', min: 30, max: 300, step: 5, unit: '%', value: Math.round(head * 100), reset: 100, onInput: function (v) { var cur = c.scene.layer(layer.id); if (cur) patchLine(c, cur, { head: v / 100 }, key); }, onChange: function () { key = gk(); } });
      var swp = c.h('<button type="button" class="btn btn-ghost btn-sm sxd-swap">' + c.ic('dw-swap') + '<span>Swap start and end</span></button>');
      swp.onclick = function () {
        if (layer) { var cur = c.scene.layer(layer.id); if (cur) { var pts = LN.worldPts(cur).reverse(); var p = Object.assign({}, cur.params, { start: (cur.params || {}).end || 'none', end: (cur.params || {}).start || 'none' }); if (p.kind === 'elbow') p.mid = 1 - (p.mid == null ? 0.5 : p.mid); c.patch([cur.id], LN.rebake(cur, pts, { params: p })); } }
        else { var e2 = d.ends[t]; d.ends[t] = [e2[1], e2[0]]; save(c); }
        c.renderPanel(true);
      };
      en.appendChild(swp);
    } else {
      var sm = pk.section(host, { title: 'Feel' });
      pk.slider(sm, { label: 'Smoothing', min: 0, max: 100, unit: '%', value: Math.round((layer ? (layer.smoothing == null ? 0.55 : layer.smoothing) : d.smoothing) * 100), reset: 55, help: 'draw.smoothing',
        onInput: function (v) { set({ smoothing: v / 100 }, key); }, onChange: function () { key = gk(); } });
      if (!layer) sm.appendChild(c.ui.toggle('Straighten when you hold still', d.hold, function (v) { d.hold = v; save(c); }, 'Draw, then pause: the stroke becomes a straight line.'));
    }
    if (layer && line) {
      var dl = c.h('<button type="button" class="btn btn-ghost btn-sm sxd-svg">' + c.ic('download') + '<span>Download this line as SVG</span></button>');
      dl.onclick = function () { downloadSvg(c, layer.id); };
      host.appendChild(dl);
    }
  }
  function convert(c, id, kind) {
    var l = c.scene.layer(id);
    if (!l || !LN.isLine(l)) return;
    var w = LN.worldPts(l), a = w[0], b = w[w.length - 1];
    var p = Object.assign({}, l.params, { kind: kind });
    if (kind === 'elbow') { p.mid = 0.5; p.axis = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? 'h' : 'v'; }
    var pts = kind === 'poly' ? (l.params.kind === 'poly' ? w : [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b]) : ptsFor(kind, a, b);
    c.patch([id], LN.rebake(l, pts, { params: p }));
    c.renderPanel(true);
    placeHandles(c);
  }
  function downloadSvg(c, id) {
    var l = c.scene.layer(id);
    if (!l) return;
    var blob = new Blob([LN.svg(l)], { type: 'image/svg+xml' });
    c.download(blob, (c.safeName ? c.safeName(l.name || 'line') : 'line') + '.svg');
    c.toast('Saved the line as SVG.');
  }

  /* ---------- The Draw panel ---------- */
  function toolStrip(c, host) {
    var d = settings(c);
    var wrap = el('div', 'sxd-strips');
    [['lines', 'Lines and arrows'], ['pens', 'Pens and brushes']].forEach(function (gr) {
      /* A small name over each row (the row's own group name for screen readers), so two rows of icons read as two kinds. */
      wrap.appendChild(el('div', 'sxd-glab', { 'aria-hidden': 'true' }, gr[1]));
      var row = el('div', 'sxd-tools', { role: 'group', 'aria-label': gr[1] });
      TOOLS.filter(function (t) { return t.g === gr[0]; }).forEach(function (t) {
        var b = el('button', 'sxd-tool sx-draw-mode', { type: 'button', 'data-tool': t.id, 'aria-pressed': String(t.id === d.tool && active(c)), 'aria-label': t.label, title: t.label, 'data-le-help': 'draw.' + t.id, 'data-le-help-at': 'none' });
        b.innerHTML = c.ic('dw-' + t.id) + '<span class="sxd-tool-l">' + c.esc(t.label) + '</span>';
        /* A second click on the tool picked here puts it down (the mode bar's Done and Esc do the same). The first click on
           the tool the panel started by itself only confirms it. */
        b.addEventListener('click', function () {
          if (active(c) && settings(c).tool === t.id && T.byClick === t.id) { T.byClick = null; stopTool(c); return; }
          start(c, t.id);
          T.byClick = t.id;
        });
        row.appendChild(b);
      });
      wrap.appendChild(row);
    });
    if (CMDS.penStart) {   /* shapes, point by point: a labelled row under the two strips */
      var pb = el('button', 'sxd-penrow', { type: 'button', 'data-pen': '', 'aria-pressed': String(penOn(c)) });
      pb.innerHTML = c.ic('dw-vpen') + '<span class="sxd-penrow-t"><b>' + c.esc(PEN_NOTES.title) + '</b><small>Click to place points, drag for curves</small></span>';
      pb.addEventListener('click', function () { T.byClick = null; c.cmd('penStart'); });
      wrap.appendChild(pb);
    }
    wrap.setAttribute('data-pk-noswipe', '');
    setTimeout(function () {   /* a phone's single row: the tool in use in view */
      var on = wrap.querySelector('[aria-pressed="true"]');
      if (on && wrap.scrollWidth > wrap.clientWidth + 1) wrap.scrollLeft = Math.max(0, on.getBoundingClientRect().left - wrap.getBoundingClientRect().left + wrap.scrollLeft - 60);
    }, 0);
    wrap.addEventListener('keydown', function (e) {
      var list = [].slice.call(wrap.querySelectorAll('.sxd-tool')), i = list.indexOf(document.activeElement);
      if (i < 0) return;
      var j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'ArrowDown' ? i + 7 : e.key === 'ArrowUp' ? i - 7 : -99;
      if (j === -99) return;
      e.preventDefault();
      j = Math.max(0, Math.min(list.length - 1, j));
      list[j].focus();
    });
    host.appendChild(wrap);
    return wrap;
  }
  function refreshPanel(c) {
    if (c.S.panel !== 'draw') return;
    var body = c.E.panelBody;
    var d = settings(c);
    [].forEach.call(body.querySelectorAll('.sxd-tool'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-tool') === d.tool && active(c))); });
    var pb = body.querySelector('.sxd-penrow');
    if (pb) pb.setAttribute('aria-pressed', String(penOn(c)));
    var host = body.querySelector('.sxd-opts');
    if (!host || host.getAttribute('data-tool') === (penOn(c) ? 'vpen' : d.tool)) return;
    drawOptions(c, host);
  }
  function drawOptions(c, host) {
    var d = settings(c), t = BY[d.tool];
    host.textContent = '';
    if (penOn(c)) {   /* the pen for shapes is on: its notes, not the options of a line tool that is not in use */
      var notes = P._drawPen || PEN_NOTES, ph = el('div', 'sxd-head');
      host.setAttribute('data-tool', 'vpen');
      ph.innerHTML = c.ic('dw-vpen') + '<div><b>' + c.esc(notes.title) + '</b><small>' + c.esc(notes.tip) + '</small></div>';
      host.appendChild(ph);
      host.appendChild(c.h('<p class="sx-note sxd-note">' + c.esc(notes.note) + ' Esc or Done puts the pen down.</p>'));
      return;
    }
    host.setAttribute('data-tool', d.tool);
    var head = el('div', 'sxd-head');
    head.innerHTML = c.ic('dw-' + t.id) + '<div><b>' + c.esc(t.label) + '</b><small>' + c.esc(t.tip) + '</small></div>';
    host.appendChild(head);
    options(c, host, { tool: d.tool });
    host.appendChild(c.h('<p class="sx-note sxd-note">Every line and stroke is its own layer: select it later to move, recolour, reshape or delete it. Esc or Done puts the tool down.</p>'));
  }
  var PANEL = {
    title: 'Draw', eyebrow: 'Lines, arrows and pens',
    render: function (c, body, o) {
      o = o || {};
      regIcons(c);
      if (P._u && P._u.needProject && P._u.needProject(c, body)) return;
      var d = settings(c);
      var tool = o.tool && BY[o.tool] ? o.tool : d.tool;
      var preset = o.end || o.start ? { end: o.end, start: o.start } : null;
      var keepPen = penOn(c) && !preset && !(o.tool && BY[o.tool]);   /* the pen for shapes stays on when this panel is only redrawn */
      o.tool = null; o.end = null; o.start = null;   /* a redraw keeps what the person chose since */
      if (!keepPen && (!active(c) || tool !== d.tool || preset)) start(c, tool, preset);
      var st = LE.pk.sticky(body);
      toolStrip(c, st);
      var host = el('div', 'sxd-opts');
      body.appendChild(host);
      drawOptions(c, host);
    }
  };
  P.draw = PANEL;

  /* Edit: a selected line or stroke gets the same options. */
  (function wrapEdit() {
    var base = P.edit;
    if (!base || base.__sxd) return;
    var editTimer = 0;
    P.edit = Object.assign({}, base, {
      __sxd: true,
      title: function (c) { var l = c.one && c.one(); if (LN.isLine(l)) return 'Edit line'; return typeof base.title === 'function' ? base.title(c) : base.title; },
      doc: function (c, body) {
        var l = c.one && c.one();
        if (!(LN.isLine(l) || (l && l.type === 'path'))) return base.doc ? base.doc.apply(this, arguments) : undefined;
        if (c.E.panel.contains(document.activeElement) || (c.E.pop && !c.E.pop.hidden)) { if (c.syncSwatches) c.syncSwatches(); return; }
        clearTimeout(editTimer);
        editTimer = setTimeout(function () { if (c.S.panel === 'edit' && !c.S.pointer && !HS.g) c.renderPanel(true); }, 160);
      },
      render: function (c, body, o) {
        var l = c.one && c.one();
        if (!(LN.isLine(l) || (l && l.type === 'path'))) return base.render.apply(this, arguments);
        regIcons(c);
        options(c, body, { layer: l });
        var again = c.h('<button type="button" class="btn btn-ghost btn-sm sxd-again">' + c.ic('dw-draw') + '<span>Draw another</span></button>');
        again.onclick = function () { c.openPanel('draw', { tool: LN.isLine(l) ? KIND_TOOL[(l.params || {}).kind] || 'line' : l.mode || 'pen' }); };
        body.appendChild(again);
      }
    });
  })();

  /* ---------- Quick toolbar ---------- */
  function tbtn(c, cmd, label, o) {
    o = o || {};
    var txt = o.text ? (o.text === true ? label : o.text) : (c.isPhone && c.isPhone() && o.short ? o.short : '');
    return '<button type="button" class="sx-tb' + (txt ? ' has-text' : '') + (o.cls ? ' ' + o.cls : '') + '" data-cmd="' + cmd + '" data-pri="' + (o.pri == null ? 2 : o.pri) + '" aria-label="' + c.esc(o.aria || label) + '" title="' + c.esc(o.title || label) + '"' +
      (o.pressed != null ? ' aria-pressed="' + !!o.pressed + '"' : '') + (o.popup ? ' aria-haspopup="' + o.popup + '" aria-expanded="false"' : '') + '>' + (o.html || (o.icon ? c.ic(o.icon) : '')) + (txt ? '<span>' + c.esc(txt) + '</span>' : '') + '</button>';
  }
  function swatchBtn(c, cmd, color, label) {
    var ph = c.isPhone && c.isPhone();
    return '<button type="button" class="sx-tb sx-tb-swatch' + (ph ? ' has-text' : '') + '" data-cmd="' + cmd + '" data-pri="1" aria-label="' + c.esc(label) + '" title="' + c.esc(label) + '" aria-haspopup="dialog"><i style="background:' + c.esc(color) + '"></i>' + (ph ? '<span>Colour</span>' : '') + '</button>';
  }
  var SEP = '<span class="sx-tb-sep" aria-hidden="true"></span>';
  function lineControls(c, l) {
    var p = l.params || {}, st = l.stroke || {};
    return swatchBtn(c, 'lineColor', st.color || '#17131F', 'Line colour') +
      tbtn(c, 'lineWidth', 'Width', { pri: 1, popup: 'dialog', html: c.ic('dw-width'), text: String(Math.round((st.width || 4) / k(c))), aria: 'Width ' + Math.round((st.width || 4) / k(c)), short: 'Width' }) +
      tbtn(c, 'lineEnds:start', 'Start', { pri: 2, popup: 'menu', html: '<span class="sxd-tbi">' + endIcon(p.start || 'none', 'start') + '</span>', aria: 'Start: ' + endName(p.start), short: 'Start' }) +
      tbtn(c, 'lineEnds:end', 'End', { pri: 1, popup: 'menu', html: '<span class="sxd-tbi">' + endIcon(p.end || 'none', 'end') + '</span>', aria: 'End: ' + endName(p.end), short: 'End' }) +
      tbtn(c, 'lineDash', 'Dash', { pri: 2, popup: 'menu', html: '<span class="sxd-tbi">' + dashIcon(p.dash || 'solid') + '</span>', aria: 'Dash: ' + dashName(p.dash), short: 'Dash' });
  }
  function endName(v) { var e = LN.ENDS.filter(function (x) { return x[0] === (v || 'none'); })[0]; return e ? e[1] : 'None'; }
  function dashName(v) { var e = LN.DASHES.filter(function (x) { return x[0] === (v || 'solid'); })[0]; return e ? e[1] : 'Solid'; }
  function tail(c) {
    var ph = c.isPhone && c.isPhone();
    return SEP + tbtn(c, 'position', 'Position', { text: true, pri: 2, popup: 'dialog', icon: 'position' }) +
      (ph ? tbtn(c, 'more', 'More options', { pri: 0, cls: 'sx-tb-more', popup: 'menu', icon: 'more', short: 'More' }) : tbtn(c, 'tbMore', 'More', { text: true, pri: 0, cls: 'sx-tb-more', popup: 'menu', icon: 'more' }));
  }
  hook('toolbar', function (c, kind, l) {
    regIcons(c);
    var tool = c.scene.tool();
    var line = l && LN.isLine(l) && (c.sel ? c.sel().length === 1 : true) ? l : null;
    if (tool === 'draw') {
      var d = settings(c), t = BY[d.tool];
      var html = tbtn(c, 'drawTools', 'Tool: ' + t.label, { text: c.isPhone && c.isPhone() ? t.label : t.label, pri: 1, popup: 'menu', icon: 'dw-' + t.id, aria: 'Drawing tool: ' + t.label + '. Change tool' });
      if (T.poly) html += tbtn(c, 'lineFinish', 'Finish line (Enter)', { text: 'Finish', pri: 0, icon: 'check', short: 'Finish' });
      if (line && isLineTool(d.tool)) html += SEP + lineControls(c, line);
      else if (d.tool !== 'eraser') {
        html += SEP + swatchBtn(c, 'drawInk', colorFor(d, d.tool), (isLineTool(d.tool) ? 'Line' : 'Pen') + ' colour') +
          tbtn(c, 'lineWidth', 'Width', { pri: 1, popup: 'dialog', html: c.ic('dw-width'), text: String(d.widths[fam(d.tool)]), aria: 'Width ' + d.widths[fam(d.tool)], short: 'Width' });
        if (isLineTool(d.tool)) {
          var e2 = d.ends[d.tool];
          html += tbtn(c, 'lineEnds:end', 'End', { pri: 2, popup: 'menu', html: '<span class="sxd-tbi">' + endIcon(e2[1], 'end') + '</span>', aria: 'End: ' + endName(e2[1]), short: 'End' });
        }
      }
      return html;   /* Done is on the mode bar (le-studio.js "Modes"), never in an overflow menu */
    }
    if (line) return lineControls(c, line) + tbtn(c, 'edit', 'Edit line', { text: true, pri: 2, icon: 'adjust' }) + tbtn(c, 'drawMore', 'Draw another', { pri: 3, icon: 'dw-draw', short: 'Draw' }) + tail(c);
    return null;
  });

  function lineOrSettings(c) { var l = target(c); return l && LN.isLine(l) ? l : null; }
  /* While drawing, the toolbar sets the tool (and the line just drawn); otherwise it changes the selected line. */
  function change(c, what, key) {
    if (c.scene.tool() === 'draw') apply(c, what, key);
    else { var l = lineOrSettings(c); if (l) editLayer(c, l, what, key); }
  }
  function current(c) {
    var d = settings(c), l = lineOrSettings(c);
    var drawing = c.scene.tool() === 'draw';
    if (l && (!drawing || isLineTool(d.tool))) {
      var p = l.params || {}, st = l.stroke || {};
      return { line: true, color: st.color || '#17131F', width: Math.round((st.width || 4) / k(c)), start: p.start || 'none', end: p.end || 'none', dash: p.dash || 'solid' };
    }
    var e2 = d.ends[d.tool] || ['none', 'none'];
    return { line: isLineTool(d.tool), color: colorFor(d, d.tool), width: d.widths[fam(d.tool)], start: e2[0], end: e2[1], dash: d.dash };
  }
  function after(c) { c.renderToolbar(); if (c.S.panel === 'draw' || c.S.panel === 'edit') c.renderPanel(true); }
  CMDS.drawTools = function (c, arg, el) {
    regIcons(c);
    var d = settings(c);
    LE.pk.popover(el, LE.pk.menu(TOOLS.map(function (t) {
      return { label: t.label, icon: '<svg class="sx-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS['dw-' + t.id] + '</svg>', checked: t.id === d.tool, onClick: function () { start(c, t.id); } };
    }).reduce(function (acc, it, i) { if (i === 7) acc.push({ sep: true }); acc.push(it); return acc; }, [])));
  };
  CMDS.lineColor = function (c, arg, el) {
    var cur = current(c);
    c.colorPop(el, { value: cur.color, title: cur.line ? 'Line colour' : 'Pen colour', onChange: function (v, kk) { change(c, { color: v }, kk); c.renderToolbar(); } });
  };
  CMDS.drawInk = CMDS.lineColor;
  CMDS.lineWidth = function (c, arg, el) {
    if (!el) return;
    var cur = current(c), d = settings(c);
    var box = document.createElement('div');
    box.className = 'sxd-pop';
    var key = c.gesture ? c.gesture() : null;
    LE.pk.slider(box, { label: 'Width', min: 1, max: cur.line ? 40 : 80, value: cur.width, reset: cur.line ? 6 : D_DEF.widths[fam(d.tool)] || 6,
      onInput: function (v) { change(c, { width: v }, key); }, onChange: function () { key = c.gesture ? c.gesture() : null; } });
    LE.pk.popover(el, box, { title: 'Width', onClose: function () { after(c); } });
  };
  CMDS.lineEnds = function (c, side, el) {
    side = side === 'start' ? 'start' : 'end';
    var cur = current(c)[side];
    LE.pk.popover(el, LE.pk.menu(LN.ENDS.map(function (e) {
      return { label: e[1], icon: '<span class="sxd-mi">' + endIcon(e[0], side) + '</span>', checked: e[0] === cur, onClick: function () { var w = {}; w[side] = e[0]; change(c, w); after(c); } };
    })), { title: side === 'start' ? 'Start' : 'End' });
  };
  CMDS.lineDash = function (c, arg, el) {
    var cur = current(c).dash;
    LE.pk.popover(el, LE.pk.menu(LN.DASHES.map(function (x) {
      return { label: x[1], icon: '<span class="sxd-mi">' + dashIcon(x[0]) + '</span>', checked: x[0] === cur, onClick: function () { change(c, { dash: x[0] }); after(c); } };
    })));
  };
  CMDS.lineFinish = function (c) { finishPoly(c); };
  CMDS.lineSvg = function (c) { var l = lineOrSettings(c); if (l) downloadSvg(c, l.id); };
  CMDS.drawMore = function (c) { var l = lineOrSettings(c); c.openPanel('draw', { tool: l ? KIND_TOOL[(l.params || {}).kind] || 'line' : null }); };
  CMDS.drawStart = function (c, arg) { var a = String(arg || '').split('/'); start(c, a[0], a[1] ? { end: a[1] } : null); if (c.S.panel !== 'draw') c.openPanel('draw', { tool: a[0], end: a[1] || null }); };

  /* ---------- Elements › Lines & arrows: draw them first, then the ready-made ones ---------- */
  var HEAD = [
    ['line', 'Draw a line', null], ['arrow', 'Draw an arrow', 'arrow'], ['curve', 'Curved arrow', 'arrow'],
    ['elbow', 'Elbow connector', 'arrow'], ['poly', 'Polyline', null], ['free', 'Freehand line', null]
  ];
  P._linesHead = function (c, host, o) {
    regIcons(c);
    if (o && o.q) return;
    var sec = el('section', 'sxd-el', { 'aria-label': 'Draw your own' });
    sec.appendChild(el('h4', 'el-gh', null, 'Draw your own'));
    var g = el('div', 'sxd-el-grid');
    HEAD.forEach(function (h) {
      var b = el('button', 'sxd-el-tile', { type: 'button', 'data-draw': h[0] + (h[2] ? '/' + h[2] : ''), 'aria-label': h[1] + ': then drag on the page', title: h[1] });
      var icon = h[0] === 'curve' ? LN.icon({ kind: 'curve', end: 'arrow', width: 2 }) : h[0] === 'elbow' ? '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h8v12h6"/><path d="M15.5 15l3 3-3 3"/></svg>' : c.ic('dw-' + h[0]);
      b.innerHTML = '<span class="sxd-el-art">' + icon + '</span><span class="sxd-el-l">' + c.esc(h[1]) + '</span>';
      b.addEventListener('click', function () { c.openPanel('draw', { tool: h[0], end: h[2] || (BY[h[0]].ends || [])[1] || 'none' }); });
      g.appendChild(b);
    });
    sec.appendChild(g);
    sec.appendChild(el('h4', 'el-gh sxd-el-after', null, 'Ready-made'));
    host.appendChild(sec);
  };

  /* ---------- Hooks ---------- */
  hook('init', function (c) { regIcons(c); bindScene(c); });
  var bound = null;
  function bindScene(c) {
    if (!c || !c.scene || bound === c.scene) return;
    bound = c.scene;
    var s = c.scene;
    s.on('tool', function (e) {
      if (e.tool === 'draw') mount(c); else { unmount(c); T.byClick = null; }
      placeSoon(c);
      if (c.S.panel === 'draw') refreshPanel(c);
    });
    s.on('select', function () { placeSoon(c); });
    s.on('change', function () { placeSoon(c); });
    s.on('zoom', function () { placeSoon(c); });
    s.on('history', function () { placeSoon(c); if (T.poly && T.poly.id && !s.layer(T.poly.id)) { T.poly = null; c.renderToolbar(); } });
    window.addEventListener('resize', function () { placeSoon(c); });
    if (s.tool() === 'draw') mount(c);
    placeSoon(c);
  }
  hook('select', function (c) { bindScene(c); placeSoon(c); });
  hook('page', function (c) { if (T.poly) finishPoly(c); placeSoon(c); });
  hook('panel-close', function (c, id) { if (id === 'draw' && c.scene.tool() === 'draw') c.scene.setTool('select'); });
  hook('escape', function (c) {
    if (T.g) return false;
    if (T.poly) { finishPoly(c); return true; }
    if (active(c)) { c.scene.setTool('select'); if (c.S.panel === 'draw' && c.closePanel && !c.isPhone()) { /* the panel stays: its tools are one tap away */ } return true; }
    return false;
  });
  hook('key', function (c, e) {
    if (T.poly && e.key === 'Enter') { e.preventDefault(); finishPoly(c); return true; }
    if (T.poly && e.key === 'Backspace') {
      e.preventDefault();
      if (T.poly.pts.length > 1) { T.poly.pts.pop(); polyWrite(c); } else finishPoly(c);
      return true;
    }
    return false;
  });

  window.LEStudioDraw = {
    start: function (tool, preset) { start(window.LEStudio, tool, preset); },
    stop: function () { stopTool(window.LEStudio); },
    tool: function () { var c = window.LEStudio; return active(c) ? settings(c).tool : null; },
    settings: function () { return settings(window.LEStudio); },
    finish: function () { return finishPoly(window.LEStudio); },
    tools: function () { return TOOLS.map(function (t) { return t.id; }); },
    _handles: function () { return HS; }
  };
  var c0 = window.LEStudio;
  if (c0 && c0.scene) { regIcons(c0); bindScene(c0); }
})();

/* JustEdit Expert: vector tools. Layers are scene shapes of kind 'vector' (le-objects.js), coordinates in fractions of
 * the layer box.
 *   P Pen: click for a corner point, drag for a smooth point with handles. Click the first point to close; Enter or Esc
 *     ends an open path.
 *   A Direct selection: drag points and handles of the selected pen path. Alt drags one handle on its own (a sharp turn).
 *     Double-click a point: smooth or corner. Delete removes the selected point.
 *   X.vector.combine(ids, op): unite, subtract, intersect or exclude. The layers are drawn, combined pixel by pixel at up to
 *     1024 px and traced back into outlines, so any layer (shape, text, path) can take part.
 *   X.vector.outline(id): text to an editable vector shape, traced the same way.
 * Rotated or flipped layers are edited in their unrotated box. */
(function (global) {
  'use strict';
  var X = global.LE && global.LE.expert;
  if (!X || !X.tools) return;
  var T = X.tools, h = X.h, esc = X.esc, NS = 'http://www.w3.org/2000/svg';
  var V = X.vector = X.vector || {};

  /* ---------- View mapping: document <-> overlay pixels ---------- */
  function view(a) {
    var r = a.layer.getBoundingClientRect(), p0 = a.toDoc(r.left, r.top), p1 = a.toDoc(r.left + 100, r.top + 100);
    var sx = 100 / ((p1.x - p0.x) || 1), sy = 100 / ((p1.y - p0.y) || 1);
    return { px: function (x, y) { return [(x - p0.x) * sx, (y - p0.y) * sy]; }, k: sx };
  }
  function svgEl(a) {
    var s = document.createElementNS(NS, 'svg');
    s.setAttribute('class', 'xp-tool-svg xp-vec-svg'); s.setAttribute('aria-hidden', 'true');
    s.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none';
    a.layer.appendChild(s);
    return s;
  }
  function dPath(nodes, vw, closed) {
    if (!nodes.length) return '';
    function P(x, y) { var p = vw.px(x, y); return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }
    var d = 'M' + P(nodes[0].x, nodes[0].y);
    function seg(a, b) { d += 'C' + P(a.x + a.ox, a.y + a.oy) + ' ' + P(b.x + b.ix, b.y + b.iy) + ' ' + P(b.x, b.y); }
    for (var i = 1; i < nodes.length; i++) seg(nodes[i - 1], nodes[i]);
    if (closed && nodes.length > 2) { seg(nodes[nodes.length - 1], nodes[0]); d += 'Z'; }
    return d;
  }
  function drawNodes(svg, nodes, vw, o) {
    o = o || {};
    var html = '<path d="' + dPath(nodes, vw, o.closed) + '" fill="none" stroke="#4f7cff" stroke-width="1.5"/>';
    if (o.rubber && nodes.length) { var q = nodes[nodes.length - 1], a = vw.px(q.x + q.ox, q.y + q.oy), b = vw.px(o.rubber.x, o.rubber.y); html += '<path d="M' + a.join(' ') + 'L' + b.join(' ') + '" stroke="#4f7cff" stroke-dasharray="4 3" fill="none"/>'; }
    nodes.forEach(function (n, i) {
      var p = vw.px(n.x, n.y);
      if (o.handles !== false) [['ix', 'iy'], ['ox', 'oy']].forEach(function (k) {
        if (!n[k[0]] && !n[k[1]]) return;
        var q = vw.px(n.x + n[k[0]], n.y + n[k[1]]);
        html += '<line x1="' + p[0] + '" y1="' + p[1] + '" x2="' + q[0] + '" y2="' + q[1] + '" stroke="#4f7cff"/><circle cx="' + q[0] + '" cy="' + q[1] + '" r="3.5" fill="#4f7cff"/>';
      });
      html += '<rect x="' + (p[0] - 4) + '" y="' + (p[1] - 4) + '" width="8" height="8" fill="' + (o.sel === i ? '#4f7cff' : '#fff') + '" stroke="#4f7cff" stroke-width="1.5"/>';
    });
    svg.innerHTML = html;
  }

  /* ---------- Nodes <-> layer ---------- */
  function node(x, y) { return { x: x, y: y, ix: 0, iy: 0, ox: 0, oy: 0 }; }
  function bounds(nodes) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    nodes.forEach(function (n) { [[0, 0], [n.ix, n.iy], [n.ox, n.oy]].forEach(function (d) { var x = n.x + d[0], y = n.y + d[1]; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }); });
    return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
  }
  /* Document-space nodes -> { x, y, w, h, params } for the layer. */
  function toLayer(nodes, open) {
    var b = bounds(nodes);
    var f = nodes.map(function (n) { return { x: (n.x - b.x) / b.w, y: (n.y - b.y) / b.h, ix: n.ix / b.w, iy: n.iy / b.h, ox: n.ox / b.w, oy: n.oy / b.h }; });
    return { x: b.x, y: b.y, w: b.w, h: b.h, params: { nodes: f, open: !!open } };
  }
  function fromLayer(l) {
    return ((l.params && l.params.nodes) || []).map(function (n) { return { x: l.x + n.x * l.w, y: l.y + n.y * l.h, ix: (n.ix || 0) * l.w, iy: (n.iy || 0) * l.h, ox: (n.ox || 0) * l.w, oy: (n.oy || 0) * l.h }; });
  }
  V.toLayer = toLayer; V.fromLayer = fromLayer;
  V.isPath = function (l) { return !!(l && l.type === 'shape' && l.shape === 'vector' && l.params && Array.isArray(l.params.nodes) && l.params.nodes.length); };

  /* ---------- Pen (P) ---------- */
  var pen = null;
  function penCommit(open) {
    if (!pen) return;
    var p = pen; pen = null;
    if (p.svg) p.svg.remove();
    if (p.nodes.length < 2) return;
    var c = p.a.ctx, g = toLayer(p.nodes, open);
    var id = c.scene.add(Object.assign({ type: 'shape', shape: 'vector', name: 'Path',
      fill: { type: 'solid', color: '#7457F0' },
      stroke: open ? { width: 3, color: '#17131F', cap: 'round', join: 'round' } : null }, g));
    c.scene.select([id && id.id || id]);
  }
  V.penCommit = function (open) { penCommit(open !== false); };
  T.register({ id: 'pen', key: 'P', label: 'Pen', group: 'design', order: 14, replace: true, cursor: 'crosshair',
    icon: '<path d="M12 19l7-7 3 3-7 7-3-3Z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5Z"/><path d="M2 2l7.6 7.6"/><circle cx="11" cy="11" r="2"/>',
    activate: function (a) {
      pen = { a: a, nodes: [], drag: null, svg: svgEl(a), pid: null };
      a.capture(true, 'crosshair');
      function paint(rubber) { if (pen) drawNodes(pen.svg, pen.nodes, view(a), { rubber: rubber }); }
      function down(e) {
        if (!pen || e.button > 0) return;
        e.preventDefault();
        var d = a.toDoc(e.clientX, e.clientY), vw = view(a), n0 = pen.nodes[0];
        if (n0 && pen.nodes.length > 2) { var p = vw.px(n0.x, n0.y), q = vw.px(d.x, d.y); if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 9) { penCommit(false); setTimeout(function () { T.activate('move'); }, 0); return; } }
        var n = node(d.x, d.y); pen.nodes.push(n); pen.drag = n; pen.pid = e.pointerId;
        try { a.layer.setPointerCapture(e.pointerId); } catch (err) {}
        paint();
      }
      function move(e) {
        if (!pen) return;
        var d = a.toDoc(e.clientX, e.clientY);
        if (pen.drag && e.pointerId === pen.pid) { var n = pen.drag; n.ox = d.x - n.x; n.oy = d.y - n.y; if (!e.altKey) { n.ix = -n.ox; n.iy = -n.oy; } paint(); }
        else paint(d);
      }
      function up(e) { if (pen && e.pointerId === pen.pid) { pen.drag = null; pen.pid = null; } }
      a.layer.addEventListener('pointerdown', down); a.layer.addEventListener('pointermove', move); a.layer.addEventListener('pointerup', up); a.layer.addEventListener('pointercancel', up);
      this._off = function () { a.layer.removeEventListener('pointerdown', down); a.layer.removeEventListener('pointermove', move); a.layer.removeEventListener('pointerup', up); a.layer.removeEventListener('pointercancel', up); };
    },
    deactivate: function (a) { if (this._off) this._off(); penCommit(true); a.capture(false); },
    onKey: function (e) {
      if (e.key === 'Enter') { penCommit(true); setTimeout(function () { T.activate('move'); }, 0); return true; }
      if ((e.key === 'Backspace' || e.key === 'Delete') && pen && pen.nodes.length) { pen.nodes.pop(); drawNodes(pen.svg, pen.nodes, view(pen.a)); return true; }
      return false;
    },
    options: function () { return h('<span class="xp-opts"><span class="xp-opt-note">Click for a corner point, drag for a curve. Click the first point to close the shape. Enter ends an open path. Alt while dragging bends one side only.</span></span>'); } });

  /* ---------- Direct selection (A) ---------- */
  var ds = null;
  function dsWrite() {
    if (!ds) return;
    var g = toLayer(ds.nodes, ds.open);
    if (!ds.key) ds.key = ds.a.ctx.gesture();
    ds.a.ctx.patch(ds.id, { x: g.x, y: g.y, w: g.w, h: g.h, params: g.params }, ds.key);
  }
  function dsPaint() { if (ds) drawNodes(ds.svg, ds.nodes, view(ds.a), { closed: !ds.open, sel: ds.sel }); }
  T.register({ id: 'direct', key: 'A', label: 'Direct selection (edit points)', group: 'select', order: 11, replace: true, cursor: 'default',
    icon: '<path d="M5 3l14 8-6 1.5L10 19Z" fill="none"/><rect x="15" y="15" width="5" height="5"/>',
    activate: function (a) {
      var s = a.ctx.scene, ids = s.selection(), l = ids.length === 1 ? s.layer(ids[0]) : null;
      if (!V.isPath(l)) { a.toast('Select a pen path to edit its points. Shapes made with the Pen tool or by combining shapes have points.'); setTimeout(function () { T.activate('move'); }, 0); return; }
      ds = { a: a, id: l.id, nodes: fromLayer(l), open: !!l.params.open, svg: svgEl(a), sel: -1, drag: null, key: null };
      a.capture(true, 'default');
      dsPaint();
      function hit(e) {
        var vw = view(a), r = a.layer.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, best = null;
        ds.nodes.forEach(function (n, i) {
          [['a', 0, 0], ['o', n.ox, n.oy], ['i', n.ix, n.iy]].forEach(function (k) {
            if (k[0] !== 'a' && !k[1] && !k[2]) return;
            var p = vw.px(n.x + k[1], n.y + k[2]), dd = Math.hypot(p[0] - mx, p[1] - my);
            if (dd < 9 && (!best || dd < best.d)) best = { i: i, part: k[0], d: dd };
          });
        });
        return best;
      }
      function down(e) {
        if (!ds || e.button > 0) return;
        var b = hit(e);
        if (!b) { ds.sel = -1; dsPaint(); return; }
        e.preventDefault();
        ds.sel = b.i;
        if (e.detail >= 2 && b.part === 'a') { toggleSmooth(b.i); return; }
        ds.drag = { i: b.i, part: b.part, pid: e.pointerId, alt: e.altKey };
        ds.key = null;
        try { a.layer.setPointerCapture(e.pointerId); } catch (err) {}
        dsPaint();
      }
      function move(e) {
        if (!ds || !ds.drag || e.pointerId !== ds.drag.pid) return;
        var d = a.toDoc(e.clientX, e.clientY), n = ds.nodes[ds.drag.i];
        if (ds.drag.part === 'a') { n.x = d.x; n.y = d.y; }
        else {
          var k = ds.drag.part === 'o' ? ['ox', 'oy', 'ix', 'iy'] : ['ix', 'iy', 'ox', 'oy'];
          n[k[0]] = d.x - n.x; n[k[1]] = d.y - n.y;
          if (!ds.drag.alt && !e.altKey) { n[k[2]] = -n[k[0]]; n[k[3]] = -n[k[1]]; }
        }
        dsPaint(); dsWrite();
      }
      function up(e) { if (ds && ds.drag && e.pointerId === ds.drag.pid) { ds.drag = null; ds.key = null; } }
      a.layer.addEventListener('pointerdown', down); a.layer.addEventListener('pointermove', move); a.layer.addEventListener('pointerup', up); a.layer.addEventListener('pointercancel', up);
      this._off = function () { a.layer.removeEventListener('pointerdown', down); a.layer.removeEventListener('pointermove', move); a.layer.removeEventListener('pointerup', up); a.layer.removeEventListener('pointercancel', up); };
    },
    deactivate: function (a) { if (this._off) this._off(); this._off = null; if (ds && ds.svg) ds.svg.remove(); ds = null; a.capture(false); },
    onKey: function (e) {
      if (!ds || ds.sel < 0 || (e.key !== 'Delete' && e.key !== 'Backspace')) return false;
      if (ds.nodes.length <= 2) { ds.a.toast('A path needs at least two points.'); return true; }
      ds.nodes.splice(ds.sel, 1); ds.sel = -1; ds.key = null; dsWrite(); dsPaint();
      return true;
    },
    options: function () { return h('<span class="xp-opts"><span class="xp-opt-note">Drag a point or a handle. Alt bends one side only. Double-click a point to make it smooth or sharp. Delete removes the selected point.</span></span>'); } });
  function toggleSmooth(i) {
    var n = ds.nodes[i];
    if (n.ix || n.iy || n.ox || n.oy) { n.ix = n.iy = n.ox = n.oy = 0; }
    else {
      var L = ds.nodes.length, p = ds.nodes[(i - 1 + L) % L], q = ds.nodes[(i + 1) % L];
      var dx = (q.x - p.x) / 4, dy = (q.y - p.y) / 4;
      n.ox = dx; n.oy = dy; n.ix = -dx; n.iy = -dy;
    }
    ds.key = null; dsWrite(); dsPaint();
  }
  V.editing = function () { return ds ? { id: ds.id, nodes: ds.nodes.length } : null; };

  /* ---------- Pixel outlines: canvas alpha -> polygons (even-odd) ---------- */
  function trace(cv) {
    var w = cv.width, hh = cv.height, data = cv.getContext('2d').getImageData(0, 0, w, hh).data;
    function on(x, y) { return x >= 0 && y >= 0 && x < w && y < hh && data[(y * w + x) * 4 + 3] > 127; }
    var next = {};   /* "x,y" -> list of end points */
    function edge(x0, y0, x1, y1) { var k = x0 + ',' + y0; (next[k] || (next[k] = [])).push([x1, y1]); }
    for (var y = 0; y < hh; y++) for (var x = 0; x < w; x++) {
      if (!on(x, y)) continue;
      if (!on(x, y - 1)) edge(x, y, x + 1, y);
      if (!on(x + 1, y)) edge(x + 1, y, x + 1, y + 1);
      if (!on(x, y + 1)) edge(x + 1, y + 1, x, y + 1);
      if (!on(x - 1, y)) edge(x, y + 1, x, y);
    }
    var loops = [];
    Object.keys(next).forEach(function (k) {
      while (next[k] && next[k].length) {
        var st = k.split(',').map(Number), pts = [st], cur = next[k].pop(), guard = 0;
        while (guard++ < 4e6) {
          var ck = cur[0] + ',' + cur[1];
          if (ck === k) break;
          pts.push(cur);
          var list = next[ck]; if (!list || !list.length) break;
          cur = list.pop();
        }
        if (pts.length > 2) loops.push(simplify(pts));
      }
    });
    return loops.filter(function (p) { return p.length > 2; });
  }
  /* Ramer-Douglas-Peucker on a closed loop, tolerance in pixels. */
  function simplify(pts) {
    var tol = 0.75;
    function rdp(a, b, out) {
      var A = pts[a], B = pts[b], dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1, far = -1, fd = 0;
      for (var i = a + 1; i < b; i++) { var d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + B[0] * A[1] - B[1] * A[0]) / L; if (d > fd) { fd = d; far = i; } }
      if (fd > tol) { rdp(a, far, out); rdp(far, b, out); } else out.push(B);
    }
    var mid = Math.floor(pts.length / 2), out = [pts[0]];
    pts = pts.concat([pts[0]]);
    rdp(0, mid, out); rdp(mid, pts.length - 1, out);
    out.pop();
    return out;
  }
  V.trace = trace;

  function unionBox(ls) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    ls.forEach(function (l) { x0 = Math.min(x0, l.x); y0 = Math.min(y0, l.y); x1 = Math.max(x1, l.x + l.w); y1 = Math.max(y1, l.y + l.h); });
    return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
  }
  /* Draws `ls` (bottom first) into one canvas over box `b`, combined with `op`. Resolves { cv, k } (pixels per unit). */
  function rasterize(c, ls, b, op) {
    var k = Math.min(4, 1024 / Math.max(b.w, b.h));
    var cv = document.createElement('canvas'); cv.width = Math.max(1, Math.ceil(b.w * k)); cv.height = Math.max(1, Math.ceil(b.h * k));
    var g = cv.getContext('2d');
    return Promise.all(ls.map(function (l) { return c.scene.exportLayer(l.id, k); })).then(function (imgs) {
      imgs.forEach(function (im, i) {
        if (!im) return;
        g.globalCompositeOperation = i === 0 ? 'source-over' : ({ unite: 'source-over', subtract: 'destination-out', intersect: 'destination-in', exclude: 'xor' })[op] || 'source-over';
        g.drawImage(im, (ls[i].x - b.x) * k, (ls[i].y - b.y) * k, ls[i].w * k, ls[i].h * k);
      });
      return { cv: cv, k: k };
    });
  }
  function polysOf(r) {
    var W = r.cv.width, H = r.cv.height;
    return trace(r.cv).map(function (p) { var q = []; p.forEach(function (pt) { q.push(Math.round(pt[0] / W * 1e4) / 1e4, Math.round(pt[1] / H * 1e4) / 1e4); }); return q; });
  }
  function fillOf(l) {
    if (l.type === 'text') return { type: 'solid', color: l.color || '#17131F' };
    if (l.type === 'path') return { type: 'solid', color: l.color || '#17131F' };
    return l.fill && l.fill.color ? { type: 'solid', color: l.fill.color } : { type: 'solid', color: '#7457F0' };
  }
  var OPS = { unite: 'Unite', subtract: 'Subtract', intersect: 'Intersect', exclude: 'Exclude' };
  V.OPS = OPS;
  V.combine = function (ids, op) {
    var c = global.LEStudio, s = c.scene;
    var order = s.layers().map(function (l) { return l.id; });
    var ls = ids.map(function (id) { return s.layer(id); }).filter(function (l) { return l && /^(shape|text|path|svg)$/.test(l.type); })
      .sort(function (p, q) { return order.indexOf(p.id) - order.indexOf(q.id); });
    if (ls.length < 2) { c.toast('Select two or more shapes to combine.'); return Promise.resolve(null); }
    var b = op === 'subtract' ? unionBox([ls[0]]) : unionBox(ls);
    return rasterize(c, ls, b, op).then(function (r) {
      var polys = polysOf(r);
      if (!polys.length) { c.toast('Nothing is left after ' + OPS[op].toLowerCase() + '.'); return null; }
      var at = order.indexOf(ls[0].id), nid = null;
      c.batch(function () {
        nid = s.add({ type: 'shape', shape: 'vector', name: OPS[op] + 'd shape', x: b.x, y: b.y, w: b.w, h: b.h, params: { polys: polys }, fill: fillOf(ls[0]), stroke: null, opacity: ls[0].opacity });
        nid = nid && nid.id || nid;
        s.remove(ls.map(function (l) { return l.id; }));
        s.order(nid, at);
        s.select([nid]);
      });
      return nid;
    });
  };
  V.outline = function (id) {
    var c = global.LEStudio, s = c.scene, l = s.layer(id);
    if (!l || l.type !== 'text') { c.toast('Select a text layer to outline.'); return Promise.resolve(null); }
    return rasterize(c, [l], l, 'unite').then(function (r) {
      var polys = polysOf(r); if (!polys.length) return null;
      var at = s.layers().map(function (x) { return x.id; }).indexOf(id), nid = null;
      c.batch(function () {
        nid = s.add({ type: 'shape', shape: 'vector', name: 'Outlined: ' + String(l.text || '').slice(0, 24), x: l.x, y: l.y, w: l.w, h: l.h, rotation: l.rotation || 0, params: { polys: polys }, fill: fillOf(l), stroke: null, opacity: l.opacity });
        nid = nid && nid.id || nid;
        s.remove([id]); s.order(nid, at); s.select([nid]);
      });
      return nid;
    });
  };
})(window);

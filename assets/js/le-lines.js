/* JustEdit: lines, arrows and textured ink (round 5, Draw). Loaded on demand: by le-objects.js the first time a page or an
   export draws a line layer or a pencil / calligraphy stroke, and by the studio's Draw module (le-studio-draw.js).

   A line is an ordinary shape layer, so it moves, resizes, groups, saves and exports like any other:
     { type: 'shape', shape: 'pathline', fill: { type: 'none' },
       stroke: { width, color, cap: 'round' | 'square' | 'butt', join },
       params: { kind: 'straight' | 'poly' | 'curve' | 'elbow' | 'arc' | 'free',
                 pts: [[u, v], …]          control points as fractions of the layer box (so a resize scales the line),
                 start, end: 'none' | 'arrow' | 'open' | 'triangle' | 'circle' | 'square' | 'bar' | 'diamond',
                 head: 1                    size of the ends (they also grow with the stroke width),
                 dash: 'solid' | 'dash' | 'dot' | 'long',
                 mid: 0.5, axis: 'h' | 'v'  elbow: where the bend sits and which way the line leaves its start } }
   pts by kind: straight [a, b]; poly [a, …, z]; curve [a, c1, c2, b] (cubic Bézier); elbow [a, b]; arc [a, through, b];
   free [a, …, z] (drawn smooth through them). A freehand path layer may have mode 'pencil' or 'calligraphy' (drawn here).
   Public: window.LE.lines. Nothing here is stored or fetched. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  if (LE.lines) return;

  var KINDS = { straight: 1, poly: 1, curve: 1, elbow: 1, arc: 1, free: 1 };
  var ENDS = [
    ['none', 'None'], ['arrow', 'Arrow'], ['open', 'Open arrow'], ['triangle', 'Triangle'],
    ['circle', 'Circle'], ['square', 'Square'], ['bar', 'Bar'], ['diamond', 'Diamond']
  ];
  var END_OK = {}; ENDS.forEach(function (e) { END_OK[e[0]] = 1; });
  var DASHES = [['solid', 'Solid'], ['dash', 'Dashed'], ['dot', 'Dotted'], ['long', 'Long dash']];
  var NIB = -38 * Math.PI / 180;   /* calligraphy: a flat nib held at a fixed angle */

  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function r2(n) { return Math.round(n * 100) / 100; }
  function dist(a, b) { return Math.hypot(b[0] - a[0], b[1] - a[1]); }
  function kindOf(p) { return p && KINDS[p.kind] ? p.kind : 'straight'; }
  function endOf(v) { return END_OK[v] ? v : 'none'; }

  /* ---------- Geometry: control points (any frame) to a polyline ---------- */
  function cubic(a, b, c, d, n) {
    var out = [];
    for (var i = 0; i <= n; i++) {
      var t = i / n, u = 1 - t;
      var w0 = u * u * u, w1 = 3 * u * u * t, w2 = 3 * u * t * t, w3 = t * t * t;
      out.push([w0 * a[0] + w1 * b[0] + w2 * c[0] + w3 * d[0], w0 * a[1] + w1 * b[1] + w2 * c[1] + w3 * d[1]]);
    }
    return out;
  }
  function circle3(a, b, c) {
    var d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
    var span = Math.max(dist(a, c), 1e-6);
    if (Math.abs(d) < span * span * 0.004) return null;
    var A = a[0] * a[0] + a[1] * a[1], B = b[0] * b[0] + b[1] * b[1], C = c[0] * c[0] + c[1] * c[1];
    var ux = (A * (b[1] - c[1]) + B * (c[1] - a[1]) + C * (a[1] - b[1])) / d;
    var uy = (A * (c[0] - b[0]) + B * (a[0] - c[0]) + C * (b[0] - a[0])) / d;
    return { x: ux, y: uy, r: Math.hypot(a[0] - ux, a[1] - uy) };
  }
  function arcPts(a, m, b) {
    var o = circle3(a, m, b);
    if (!o) return [a, b];
    var TAU = Math.PI * 2;
    var norm = function (t) { t %= TAU; return t < 0 ? t + TAU : t; };
    var t0 = Math.atan2(a[1] - o.y, a[0] - o.x), tm = Math.atan2(m[1] - o.y, m[0] - o.x), t1 = Math.atan2(b[1] - o.y, b[0] - o.x);
    var s = norm(t1 - t0), sm = norm(tm - t0);
    var sweep = sm <= s ? s : s - TAU;
    var n = clamp(Math.ceil(Math.abs(sweep) * o.r / 4), 8, 160);
    var out = [];
    for (var i = 0; i <= n; i++) { var t = t0 + sweep * i / n; out.push([o.x + Math.cos(t) * o.r, o.y + Math.sin(t) * o.r]); }
    out[0] = a.slice(0, 2); out[n] = b.slice(0, 2);
    return out;
  }
  function smoothPts(pts) {
    if (pts.length < 3) return pts.map(function (p) { return [p[0], p[1]]; });
    var out = [[pts[0][0], pts[0][1]]];
    for (var i = 1; i < pts.length - 1; i++) {
      var p0 = i === 1 ? pts[0] : [(pts[i - 1][0] + pts[i][0]) / 2, (pts[i - 1][1] + pts[i][1]) / 2];
      var p2 = i === pts.length - 2 ? pts[i + 1] : [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2];
      var c = pts[i];
      for (var k = 1; k <= 6; k++) {
        var t = k / 6, u = 1 - t;
        out.push([u * u * p0[0] + 2 * u * t * c[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p2[1]]);
      }
    }
    return out;
  }
  /* The drawn polyline for control points pts (same frame in and out). */
  function polyOf(kind, pts, p) {
    p = p || {};
    if (!pts || pts.length < 2) return (pts || []).map(function (q) { return [q[0], q[1]]; });
    var a = pts[0], b = pts[pts.length - 1];
    if (kind === 'curve' && pts.length >= 4) {
      var len = dist(pts[0], pts[1]) + dist(pts[1], pts[2]) + dist(pts[2], pts[3]);
      return cubic(pts[0], pts[1], pts[2], pts[3], clamp(Math.ceil(len / 5), 12, 120));
    }
    if (kind === 'arc' && pts.length >= 3) return arcPts(pts[0], pts[1], pts[2]);
    if (kind === 'elbow') {
      var mid = clamp(num(p.mid, 0.5), 0, 1);
      if (p.axis === 'v') { var my = a[1] + (b[1] - a[1]) * mid; return [[a[0], a[1]], [a[0], my], [b[0], my], [b[0], b[1]]]; }
      var mx = a[0] + (b[0] - a[0]) * mid; return [[a[0], a[1]], [mx, a[1]], [mx, b[1]], [b[0], b[1]]];
    }
    if (kind === 'free') return smoothPts(pts);
    if (kind === 'poly') return pts.map(function (q) { return [q[0], q[1]]; });
    return [[a[0], a[1]], [b[0], b[1]]];
  }

  /* ---------- A layer's frames ---------- */
  function localPts(layer) {
    var w = layer.w || 1, h = layer.h || 1;
    return ((layer.params && layer.params.pts) || []).map(function (q) { return [num(q[0], 0) * w, num(q[1], 0) * h]; });
  }
  function flatten(layer) { return polyOf(kindOf(layer.params), localPts(layer), layer.params); }
  function frame(layer) {
    var r = (layer.rotation || 0) * Math.PI / 180;
    return { cx: layer.x + layer.w / 2, cy: layer.y + layer.h / 2, cos: Math.cos(r), sin: Math.sin(r), fx: layer.flipX ? -1 : 1, fy: layer.flipY ? -1 : 1 };
  }
  /* Local (0..w, 0..h) to page, and back. */
  function toWorld(layer, lx, ly) {
    var f = frame(layer), x = (lx - layer.w / 2) * f.fx, y = (ly - layer.h / 2) * f.fy;
    return [f.cx + x * f.cos - y * f.sin, f.cy + x * f.sin + y * f.cos];
  }
  function toLocal(layer, wx, wy) {
    var f = frame(layer), dx = wx - f.cx, dy = wy - f.cy;
    return [(dx * f.cos + dy * f.sin) * f.fx + layer.w / 2, (-dx * f.sin + dy * f.cos) * f.fy + layer.h / 2];
  }
  function worldPts(layer) { return localPts(layer).map(function (q) { return toWorld(layer, q[0], q[1]); }); }
  function headSize(w, head) { return Math.max(7, (w || 4) * 3.2) * clamp(num(head, 1), 0.3, 4); }
  function padOf(stroke, p) {
    var w = (stroke && stroke.width) || 4;
    var ends = endOf(p && p.start) !== 'none' || endOf(p && p.end) !== 'none';
    return w / 2 + (ends ? headSize(w, p && p.head) * 0.75 : 0) + 2;
  }
  /* New box and normalised points for control points given on the page, keeping the layer's turn and flip. */
  function rebake(layer, world, patch) {
    var L = Object.assign({}, layer, patch || {});
    var p = Object.assign({}, L.params || {});
    var f = frame(L);
    var q = world.map(function (w) {
      var dx = w[0] - f.cx, dy = w[1] - f.cy;
      return [(dx * f.cos + dy * f.sin) * f.fx, (-dx * f.sin + dy * f.cos) * f.fy];
    });
    var poly = polyOf(kindOf(p), q, p);
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    poly.forEach(function (s) { x0 = Math.min(x0, s[0]); y0 = Math.min(y0, s[1]); x1 = Math.max(x1, s[0]); y1 = Math.max(y1, s[1]); });
    if (!isFinite(x0)) { x0 = y0 = 0; x1 = y1 = 1; }
    var pad = padOf(L.stroke, p);
    x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    var bw = Math.max(2, x1 - x0), bh = Math.max(2, y1 - y0);
    var rx = (x0 + bw / 2) * f.fx, ry = (y0 + bh / 2) * f.fy;
    var ncx = f.cx + rx * f.cos - ry * f.sin, ncy = f.cy + rx * f.sin + ry * f.cos;
    p.pts = q.map(function (s) { return [Math.round((s[0] - x0) / bw * 1e5) / 1e5, Math.round((s[1] - y0) / bh * 1e5) / 1e5]; });
    return { x: r2(ncx - bw / 2), y: r2(ncy - bh / 2), w: r2(bw), h: r2(bh), params: p };
  }
  /* A new line layer from page points. */
  function make(o) {
    o = o || {};
    var stroke = Object.assign({ width: 6, color: '#17131F', cap: 'round', join: 'round' }, o.stroke || {});
    var params = { kind: KINDS[o.kind] ? o.kind : 'straight', start: endOf(o.start), end: endOf(o.end), dash: o.dash || 'solid', head: o.head == null ? 1 : o.head };
    if (params.kind === 'elbow') { params.mid = o.mid == null ? 0.5 : o.mid; params.axis = o.axis === 'v' ? 'v' : 'h'; }
    var base = { type: 'shape', shape: 'pathline', x: 0, y: 0, w: 1, h: 1, rotation: 0, fill: { type: 'none' }, stroke: stroke, params: params };
    var geo = rebake(base, o.pts || [[0, 0], [100, 0]]);
    return Object.assign(base, geo, o.name ? { name: o.name } : {}, o.opacity != null ? { opacity: o.opacity } : {});
  }

  /* ---------- Ends ---------- */
  /* Walk back d along the polyline from its end ('end') or start ('start'): the tip and the direction it points. */
  function tipOf(poly, side, d) {
    var pts = side === 'start' ? poly.slice().reverse() : poly;
    var n = pts.length, tip = pts[n - 1], acc = 0, q = pts[0];
    for (var i = n - 1; i > 0; i--) {
      var seg = dist(pts[i - 1], pts[i]);
      if (acc + seg >= d) { var t = (d - acc) / (seg || 1); q = [pts[i][0] + (pts[i - 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i - 1][1] - pts[i][1]) * t]; break; }
      acc += seg; q = pts[i - 1];
    }
    var dx = tip[0] - q[0], dy = tip[1] - q[1], l = Math.hypot(dx, dy);
    if (l < 1e-6) { dx = 1; dy = 0; l = 1; }
    return { x: tip[0], y: tip[1], ux: dx / l, uy: dy / l };
  }
  /* How far the shaft stops short of the tip, so it never pokes through a closed end. */
  function trimFor(type, s, w) {
    switch (type) {
      case 'arrow': return s * 0.62;
      case 'triangle': return s * 0.85;
      case 'circle': return s * 0.32;
      case 'square': return s * 0.3;
      case 'diamond': return s * 0.45;
      case 'open': case 'bar': return w * 0.5;
      default: return 0;
    }
  }
  /* The end as geometry: polygons to fill, circles, and polylines to stroke at the line's width. */
  function endGeo(type, t, s) {
    var ux = t.ux, uy = t.uy, nx = -uy, ny = ux, x = t.x, y = t.y;
    var P = function (a, b) { return [x + ux * a + nx * b, y + uy * a + ny * b]; };
    switch (type) {
      case 'arrow': return { fill: [[P(0, 0), P(-s, s * 0.5), P(-s * 0.72, 0), P(-s, -s * 0.5)]] };
      case 'triangle': return { fill: [[P(0, 0), P(-s, s * 0.52), P(-s, -s * 0.52)]] };
      case 'diamond': return { fill: [[P(s * 0.5, 0), P(0, s * 0.38), P(-s * 0.5, 0), P(0, -s * 0.38)]] };
      case 'square': var h = s * 0.33; return { fill: [[P(h, h), P(-h, h), P(-h, -h), P(h, -h)]] };
      case 'circle': return { circle: [[x, y, s * 0.36]] };
      case 'open': return { stroke: [[P(-s * 0.85, s * 0.55), P(0, 0), P(-s * 0.85, -s * 0.55)]] };
      case 'bar': return { stroke: [[P(0, s * 0.5), P(0, -s * 0.5)]] };
      default: return null;
    }
  }
  function lineLength(poly) { var l = 0; for (var i = 1; i < poly.length; i++) l += dist(poly[i - 1], poly[i]); return l; }
  function trimPoly(poly, a, b) {
    var total = lineLength(poly);
    if (total <= a + b + 0.5) return [];
    var out = poly.map(function (q) { return [q[0], q[1]]; });
    function cut(list, d) {
      var acc = 0;
      for (var i = 1; i < list.length; i++) {
        var seg = dist(list[i - 1], list[i]);
        if (acc + seg >= d) {
          var t = (d - acc) / (seg || 1);
          var q = [list[i - 1][0] + (list[i][0] - list[i - 1][0]) * t, list[i - 1][1] + (list[i][1] - list[i - 1][1]) * t];
          return [q].concat(list.slice(i));
        }
        acc += seg;
      }
      return list.slice(-1);
    }
    if (a > 0) out = cut(out, a);
    if (b > 0) out = cut(out.reverse(), b).reverse();
    return out;
  }
  function dashOf(style, w) {
    w = Math.max(0.5, w || 4);
    if (style === 'dash') return [w * 3, w * 2.2];
    if (style === 'long') return [w * 7, w * 2.6];
    if (style === 'dot') return [0.001, w * 2];
    return [];
  }
  /* Everything the line draws, in its own box: the shaft (polyline + style) and the ends. */
  function model(layer) {
    var p = layer.params || {};
    var st = layer.stroke || {};
    var w = Math.max(0.25, num(st.width, 4));
    var poly = flatten(layer);
    var s = headSize(w, p.head);
    var a = endOf(p.start), b = endOf(p.end);
    var ends = [];
    if (poly.length >= 2 && lineLength(poly) > 0.01) {
      if (a !== 'none') ends.push(endGeo(a, tipOf(poly, 'start', s * 0.6), s));
      if (b !== 'none') ends.push(endGeo(b, tipOf(poly, 'end', s * 0.6), s));
    }
    var dash = p.dash === 'dash' || p.dash === 'dot' || p.dash === 'long' ? p.dash : 'solid';
    return {
      poly: poly, shaft: trimPoly(poly, trimFor(a, s, w), trimFor(b, s, w)), ends: ends.filter(Boolean),
      width: w, color: st.color || '#17131F', cap: dash === 'dot' ? 'round' : (st.cap || 'round'), join: st.join && st.join !== 'miter' ? st.join : 'round',
      dash: dashOf(dash, w), size: s
    };
  }

  /* ---------- Drawing ---------- */
  function paint(ctx, layer) {
    var m = model(layer);
    if (m.poly.length < 2) return;
    ctx.lineWidth = m.width;
    ctx.strokeStyle = m.color;
    ctx.fillStyle = m.color;
    ctx.lineCap = m.cap;
    ctx.lineJoin = m.join;
    if (m.shaft.length >= 2) {
      ctx.setLineDash(m.dash);
      ctx.beginPath();
      ctx.moveTo(m.shaft[0][0], m.shaft[0][1]);
      for (var i = 1; i < m.shaft.length; i++) ctx.lineTo(m.shaft[i][0], m.shaft[i][1]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    m.ends.forEach(function (g) {
      (g.fill || []).forEach(function (poly) {
        ctx.beginPath();
        ctx.moveTo(poly[0][0], poly[0][1]);
        for (var k = 1; k < poly.length; k++) ctx.lineTo(poly[k][0], poly[k][1]);
        ctx.closePath();
        ctx.fill();
      });
      (g.circle || []).forEach(function (o) { ctx.beginPath(); ctx.arc(o[0], o[1], o[2], 0, Math.PI * 2); ctx.fill(); });
      (g.stroke || []).forEach(function (poly) {
        ctx.save();
        ctx.lineCap = m.cap === 'butt' ? 'square' : m.cap;
        ctx.lineJoin = m.cap === 'square' || m.cap === 'butt' ? 'miter' : 'round';
        ctx.beginPath();
        ctx.moveTo(poly[0][0], poly[0][1]);
        for (var k = 1; k < poly.length; k++) ctx.lineTo(poly[k][0], poly[k][1]);
        ctx.stroke();
        ctx.restore();
      });
    });
  }
  function segDist(px, py, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1;
    var t = clamp(((px - a[0]) * dx + (py - a[1]) * dy) / l, 0, 1);
    return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
  }
  /* Is the local point (lx, ly) on the line (within slop)? */
  function hit(layer, lx, ly, slop) {
    var m = model(layer);
    var reach = m.width / 2 + (slop == null ? 8 : slop);
    for (var i = 1; i < m.poly.length; i++) if (segDist(lx, ly, m.poly[i - 1], m.poly[i]) <= reach) return true;
    var p = layer.params || {};
    if ((endOf(p.start) !== 'none' && dist([lx, ly], m.poly[0] || [0, 0]) <= m.size * 0.7 + reach) ||
        (endOf(p.end) !== 'none' && dist([lx, ly], m.poly[m.poly.length - 1] || [0, 0]) <= m.size * 0.7 + reach)) return true;
    return false;
  }

  /* ---------- Textured ink for freehand strokes (path layers) ---------- */
  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function seedOf(pts) { var h = 2166136261; for (var i = 0; i < Math.min(pts.length, 24); i++) { h ^= Math.round(pts[i][0] * 7) + Math.round(pts[i][1] * 13); h = Math.imul(h, 16777619); } return h >>> 0; }
  function inkSamples(layer) {
    var pts = layer.points || [];
    var sm = clamp(num(layer.smoothing, 0.55), 0, 1);
    var win = Math.round(sm * 4);
    var out = pts.map(function (q, i) {
      if (!win) return [q[0], q[1], q[2] == null ? 0.5 : q[2]];
      var sx = 0, sy = 0, sp = 0, n = 0;
      for (var k = Math.max(0, i - win); k <= Math.min(pts.length - 1, i + win); k++) { sx += pts[k][0]; sy += pts[k][1]; sp += pts[k][2] == null ? 0.5 : pts[k][2]; n++; }
      return i === 0 || i === pts.length - 1 ? [q[0], q[1], q[2] == null ? 0.5 : q[2]] : [sx / n, sy / n, sp / n];
    });
    return out;
  }
  function paintPencil(ctx, layer) {
    var pts = inkSamples(layer);
    var w = Math.max(0.5, num(layer.width, 3));
    var base = ctx.globalAlpha;
    ctx.fillStyle = layer.color || '#2B2B33';
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    /* a faint core keeps the line continuous */
    ctx.globalAlpha = base * 0.5;
    ctx.lineWidth = Math.max(0.5, w * 0.6);
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    if (pts.length === 1) ctx.lineTo(pts[0][0] + 0.01, pts[0][1]);
    ctx.stroke();
    /* graphite grain: small dabs scattered across the width, the same every time it is drawn */
    var R = rng(seedOf(pts)), total = 0;
    for (var j = 1; j < pts.length; j++) total += dist(pts[j - 1], pts[j]);
    var step = Math.max(0.45, w * 0.22, total / 14000);
    var dab = Math.max(0.5, w * 0.26);
    var carry = 0;
    for (var s = 1; s < pts.length; s++) {
      var a = pts[s - 1], b = pts[s], len = dist(a, b);
      var pr = ((a[2] || 0.5) + (b[2] || 0.5)) / 2;
      var t = carry;
      while (t < len) {
        var f = t / (len || 1), x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f;
        for (var k = 0; k < 2; k++) {
          var ang = R() * Math.PI * 2, rad = Math.sqrt(R()) * w * 0.5;
          ctx.globalAlpha = base * Math.min(1, (0.3 + 0.55 * R()) * (0.6 + 0.6 * pr));
          ctx.fillRect(x + Math.cos(ang) * rad - dab / 2, y + Math.sin(ang) * rad - dab / 2, dab, dab);
        }
        t += step;
      }
      carry = t - len;
    }
    ctx.globalAlpha = base;
  }
  function paintCalligraphy(ctx, layer) {
    var pts = inkSamples(layer);
    var w = Math.max(1, num(layer.width, 10));
    ctx.fillStyle = layer.color || '#17131F';
    ctx.strokeStyle = ctx.fillStyle;
    var nx = Math.cos(NIB), ny = Math.sin(NIB);
    ctx.beginPath();
    for (var i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i];
      var ha = w / 2 * (0.65 + 0.5 * (a[2] == null ? 0.5 : a[2])), hb = w / 2 * (0.65 + 0.5 * (b[2] == null ? 0.5 : b[2]));
      var q = [[a[0] + nx * ha, a[1] + ny * ha], [b[0] + nx * hb, b[1] + ny * hb], [b[0] - nx * hb, b[1] - ny * hb], [a[0] - nx * ha, a[1] - ny * ha]];
      var area = 0;
      for (var k = 0; k < 4; k++) { var p0 = q[k], p1 = q[(k + 1) % 4]; area += p0[0] * p1[1] - p1[0] * p0[1]; }
      if (area < 0) q.reverse();   /* one winding for every quad, so overlaps never cancel out */
      ctx.moveTo(q[0][0], q[0][1]);
      ctx.lineTo(q[1][0], q[1][1]);
      ctx.lineTo(q[2][0], q[2][1]);
      ctx.lineTo(q[3][0], q[3][1]);
      ctx.closePath();
    }
    ctx.fill();
    /* a hairline so the thinnest strokes (along the nib) never vanish */
    ctx.lineWidth = Math.max(0.6, w * 0.09);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var j = 1; j < pts.length; j++) ctx.lineTo(pts[j][0], pts[j][1]);
    if (pts.length === 1) ctx.lineTo(pts[0][0] + 0.01, pts[0][1]);
    ctx.stroke();
  }
  function paintInk(ctx, layer) {
    if (!layer || !layer.points || !layer.points.length) return;
    if (layer.mode === 'calligraphy') paintCalligraphy(ctx, layer); else paintPencil(ctx, layer);
  }

  /* ---------- SVG ---------- */
  function esc(s) { return String(s).replace(/[&<>"]/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]; }); }
  function d(poly, close) { return poly.map(function (q, i) { return (i ? 'L' : 'M') + r2(q[0]) + ' ' + r2(q[1]); }).join('') + (close ? 'Z' : ''); }
  /* The line's own picture as SVG markup: its box, its turn and flip, opacity. o.inline: no xml header / size (icons). */
  function svg(layer, o) {
    o = o || {};
    var m = model(layer);
    var col = esc(o.color || m.color);
    var parts = [];
    if (m.shaft.length >= 2) {
      parts.push('<path d="' + d(m.shaft) + '" fill="none" stroke="' + col + '" stroke-width="' + r2(m.width) + '" stroke-linecap="' + m.cap + '" stroke-linejoin="' + m.join + '"' +
        (m.dash.length ? ' stroke-dasharray="' + m.dash.map(function (x) { return r2(Math.max(x, 0.01)); }).join(' ') + '"' : '') + '/>');
    }
    m.ends.forEach(function (g) {
      (g.fill || []).forEach(function (poly) { parts.push('<path d="' + d(poly, true) + '" fill="' + col + '"/>'); });
      (g.circle || []).forEach(function (c) { parts.push('<circle cx="' + r2(c[0]) + '" cy="' + r2(c[1]) + '" r="' + r2(c[2]) + '" fill="' + col + '"/>'); });
      (g.stroke || []).forEach(function (poly) {
        parts.push('<path d="' + d(poly) + '" fill="none" stroke="' + col + '" stroke-width="' + r2(m.width) + '" stroke-linecap="' + (m.cap === 'butt' ? 'square' : m.cap) + '" stroke-linejoin="' + (m.cap === 'round' ? 'round' : 'miter') + '"/>');
      });
    });
    var w = r2(layer.w), h = r2(layer.h);
    if (o.inline) return '<svg viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true" focusable="false">' + parts.join('') + '</svg>';
    var rot = layer.rotation || 0, flip = layer.flipX || layer.flipY;
    var vb = [0, 0, w, h], g0 = '', g1 = '';
    if (rot || flip) {
      var cs = [[0, 0], [layer.w, 0], [layer.w, layer.h], [0, layer.h]].map(function (q) { return toWorld(layer, q[0], q[1]); });
      var xs = cs.map(function (q) { return q[0]; }), ys = cs.map(function (q) { return q[1]; });
      var minX = Math.min.apply(null, xs), minY = Math.min.apply(null, ys);
      vb = [0, 0, r2(Math.max.apply(null, xs) - minX), r2(Math.max.apply(null, ys) - minY)];
      g0 = '<g transform="translate(' + r2(layer.x + layer.w / 2 - minX) + ' ' + r2(layer.y + layer.h / 2 - minY) + ') rotate(' + r2(rot) + ') scale(' + (layer.flipX ? -1 : 1) + ' ' + (layer.flipY ? -1 : 1) + ') translate(' + r2(-layer.w / 2) + ' ' + r2(-layer.h / 2) + ')">';
      g1 = '</g>';
    }
    var op = layer.opacity != null && layer.opacity < 1 ? ' opacity="' + r2(layer.opacity) + '"' : '';
    return '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="' + vb[2] + '" height="' + vb[3] + '" viewBox="' + vb.join(' ') + '">' +
      '<g' + op + '>' + g0 + parts.join('') + g1 + '</g></svg>';
  }
  /* A small picture of an end, a dash or a kind, for buttons: 24 × 24, drawn in currentColor. */
  function icon(o) {
    o = o || {};
    var kind = o.kind || 'straight';
    var pts = o.pts || (kind === 'curve' ? [[0.12, 0.75], [0.3, 0.1], [0.7, 0.9], [0.88, 0.25]] : kind === 'arc' ? [[0.12, 0.72], [0.5, 0.22], [0.88, 0.72]] : [[0.14, 0.5], [0.86, 0.5]]);
    var L = { w: 24, h: 24, x: 0, y: 0, params: { kind: kind, pts: pts, start: o.start || 'none', end: o.end || 'none', dash: o.dash || 'solid', head: o.head || 0.85, mid: 0.5, axis: 'h' },
      stroke: { width: o.width || 2, color: 'currentColor', cap: o.cap || 'round' } };
    return svg(L, { inline: true });
  }

  LE.lines = {
    ENDS: ENDS, DASHES: DASHES, KINDS: Object.keys(KINDS),
    paint: paint, hit: hit, paintInk: paintInk, flatten: flatten, polyOf: polyOf, model: model,
    worldPts: worldPts, toWorld: toWorld, toLocal: toLocal, rebake: rebake, make: make, headSize: headSize, dashOf: dashOf,
    svg: svg, icon: icon, isLine: function (l) { return !!(l && l.type === 'shape' && l.shape === 'pathline'); }
  };
})();

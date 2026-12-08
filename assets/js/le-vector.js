/* JustEdit: vector paths (docs/VECTOR.md). The shared geometry behind the pen tool (le-studio-pen.js), Combine shapes
   (le-vector-bool.js, le-studio-combine.js) and Trace to vector (le-trace.js, le-studio-trace.js). Loaded on demand
   (module 'vector' in le-studio-lazy.js); drawing a vector shape needs none of this (le-objects.js draws it).

   A vector shape is an ordinary shape layer, so it moves, resizes, rotates, takes any fill and stroke, saves and exports:
     { type: 'shape', shape: 'vector', params: { d, vw, vh }, fill, stroke }
   params.d is an SVG path whose box is 0..vw by 0..vh; the layer draws it scaled to its own w by h. Holes are even-odd.

   The working form here is a list of paths, each a list of anchors:
     paths = [ { closed: true | false, pts: [ { x, y, hi: [x, y] | null, ho: [x, y] | null }, … ] }, … ]
   hi is the handle that shapes the curve arriving at the anchor, ho the one leaving it (both absolute); null means that
   side is straight. A segment a → b is a line when a.ho and b.hi are both null, else a cubic (a missing handle sits on
   its anchor). A closed path also has the segment last → first.

   Public: window.LE.vector
     clean(d)                         the path text if it is safe to draw, else ''
     parse(d)                         path text → paths (M L H V C S Q T A Z, absolute or relative; arcs become cubics)
     toD(paths, places)               paths → path text (absolute M L C Z, 2 decimals unless places is given)
     copy(paths), map(paths, fn)      fn(x, y) → [x, y] on every anchor and handle
     bounds(paths)                    exact box { x, y, w, h } (curve extremes, not handles), or null when empty
     flatten(paths, tol)              → [ { closed, pts: [[x, y], …] } ] polylines within tol (default 0.25) of the curves
     simplify(pts, eps, closed)       fewer points on a polyline (Ramer-Douglas-Peucker)
     area(pts)                        signed area of a polygon [[x, y], …]
     fit(pts, { closed, tolerance, corner, window })
                                      polyline → one path of smooth cubics (Schneider's fit). tolerance: the most a curve
                                      may stray (default 1); corner: a turn sharper than this many degrees stays a corner
                                      (default 55); window: how far along the line a turn is measured (default 3 × tolerance)
     isVector(layer)                  a vector shape layer?
     local(layer)                     the outline of a layer in its own box (0..w, 0..h): vector shapes, every library
                                      shape, and the box (or rounded box, or mask shape) of a photo. null for the rest
     ofLayer(layer)                   the same outline in page coordinates (size, flips and rotation applied)
     toLayer(paths, { rotation, places })
                                      page-coordinate paths → { type, shape, x, y, w, h, rotation, flipX, flipY, params }
                                      to pass to scene.add or scene.update (the box hugs the path); null when empty
     segments(path)                   every side of one path as [p0, c1, c2, p3, straight]
     toPage(layer)(lx, ly), toLocal(layer)(pageX, pageY)   one point between a layer's own box and the page
     MAX_D                            the longest path text a layer may carry (600,000 characters)
   Nothing here is stored or fetched. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  if (LE.vector && LE.vector.parse) return;
  var V = LE.vector = LE.vector || {};   /* le-vector-bool.js may have added boolean() first */

  var MAX_D = 600000;
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function hyp(a, b) { return Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1])); }
  function anchor(x, y, hi, ho) { return { x: x, y: y, hi: hi || null, ho: ho || null }; }

  function clean(d) {
    if (typeof d !== 'string' || !d || d.length > MAX_D) return '';
    if (!/[MmLlCcSsQqTtAaZzHhVv]/.test(d)) return '';
    if (/[^MmLlCcSsQqTtAaZzHhVv0-9eE+.,\s-]/.test(d)) return '';
    return d;
  }

  /* ---------- Path text → anchors ---------- */
  function arcCubics(x1, y1, rx, ry, deg, fa, fs, x2, y2) {
    rx = Math.abs(rx); ry = Math.abs(ry);
    if (x1 === x2 && y1 === y2) return [];
    if (!rx || !ry) return null;   /* a straight line */
    var phi = deg * Math.PI / 180, sp = Math.sin(phi), cp = Math.cos(phi);
    var dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
    var x1p = cp * dx + sp * dy, y1p = -sp * dx + cp * dy;
    var lam = x1p * x1p / (rx * rx) + y1p * y1p / (ry * ry);
    if (lam > 1) { var grow = Math.sqrt(lam); rx *= grow; ry *= grow; }
    var den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
    var co = den ? Math.sqrt(Math.max(0, (rx * rx * ry * ry - den) / den)) * (fa === fs ? -1 : 1) : 0;
    var cxp = co * rx * y1p / ry, cyp = -co * ry * x1p / rx;
    var cx = cp * cxp - sp * cyp + (x1 + x2) / 2, cy = sp * cxp + cp * cyp + (y1 + y2) / 2;
    var th1 = Math.atan2((y1p - cyp) / ry, (x1p - cxp) / rx);
    var th2 = Math.atan2((-y1p - cyp) / ry, (-x1p - cxp) / rx);
    var dth = th2 - th1;
    if (fs && dth < 0) dth += Math.PI * 2;
    else if (!fs && dth > 0) dth -= Math.PI * 2;
    var n = Math.max(1, Math.ceil(Math.abs(dth) / (Math.PI / 2) - 1e-9));
    var step = dth / n, k = 4 / 3 * Math.tan(step / 4), out = [];
    function put(px, py) { return [cp * px - sp * py + cx, sp * px + cp * py + cy]; }
    for (var j = 0; j < n; j++) {
      var a = th1 + j * step, b = a + step;
      var ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      var end = j === n - 1 ? [x2, y2] : put(rx * cb, ry * sb);
      out.push([put(rx * (ca - k * sa), ry * (sa + k * ca)), put(rx * (cb + k * sb), ry * (sb - k * cb)), end]);
    }
    return out;
  }

  function parse(d) {
    d = clean(d);
    var paths = [];
    if (!d) return paths;
    var t = [], re = /([MmLlHhVvCcSsQqTtAaZz])|([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/g, m;
    while ((m = re.exec(d))) t.push(m[1] ? m[1] : parseFloat(m[2]));
    var i = 0, cmd = '', prev = '', cur = null, bad = false;
    var x = 0, y = 0, sx = 0, sy = 0, c2 = null, q = null;
    function n() { var v = t[i]; if (typeof v !== 'number' || !isFinite(v)) { bad = true; return 0; } i++; return v; }
    function start(px, py) { cur = { closed: false, pts: [anchor(px, py)] }; paths.push(cur); }
    function last() { return cur.pts[cur.pts.length - 1]; }
    function line(px, py) { if (!cur) start(x, y); cur.pts.push(anchor(px, py)); }
    function curve(a, b, px, py) {   /* a handle that sits on its own anchor is no handle */
      if (!cur) start(x, y);
      var l = last();
      l.ho = Math.abs(a[0] - l.x) < 1e-6 && Math.abs(a[1] - l.y) < 1e-6 ? null : a;
      cur.pts.push(anchor(px, py, Math.abs(b[0] - px) < 1e-6 && Math.abs(b[1] - py) < 1e-6 ? null : b));
    }
    while (i < t.length && !bad) {
      if (typeof t[i] === 'string') cmd = t[i++];
      else if (!cmd) break;
      else if (cmd === 'M') cmd = 'L';
      else if (cmd === 'm') cmd = 'l';
      else if (cmd === 'Z' || cmd === 'z') break;
      var C = cmd.toUpperCase(), rel = cmd !== C, ox = rel ? x : 0, oy = rel ? y : 0;
      var x1, y1, x2, y2, px, py;
      if (C === 'Z') { if (cur) cur.closed = true; x = sx; y = sy; cur = null; }
      else if (C === 'M') { x = ox + n(); y = oy + n(); if (bad) break; sx = x; sy = y; start(x, y); }
      else if (C === 'L') { px = ox + n(); py = oy + n(); if (bad) break; line(px, py); x = px; y = py; }
      else if (C === 'H') { px = ox + n(); if (bad) break; line(px, y); x = px; }
      else if (C === 'V') { py = oy + n(); if (bad) break; line(x, py); y = py; }
      else if (C === 'C' || C === 'S') {
        if (C === 'C') { x1 = ox + n(); y1 = oy + n(); }
        else if (c2 && (prev === 'C' || prev === 'S')) { x1 = 2 * x - c2[0]; y1 = 2 * y - c2[1]; }
        else { x1 = x; y1 = y; }
        x2 = ox + n(); y2 = oy + n(); px = ox + n(); py = oy + n();
        if (bad) break;
        curve([x1, y1], [x2, y2], px, py);
        c2 = [x2, y2]; x = px; y = py;
      } else if (C === 'Q' || C === 'T') {
        if (C === 'Q') { x1 = ox + n(); y1 = oy + n(); }
        else if (q && (prev === 'Q' || prev === 'T')) { x1 = 2 * x - q[0]; y1 = 2 * y - q[1]; }
        else { x1 = x; y1 = y; }
        px = ox + n(); py = oy + n();
        if (bad) break;
        curve([x + 2 / 3 * (x1 - x), y + 2 / 3 * (y1 - y)], [px + 2 / 3 * (x1 - px), py + 2 / 3 * (y1 - py)], px, py);
        q = [x1, y1]; x = px; y = py;
      } else if (C === 'A') {
        var rx = n(), ry = n(), rot = n(), fa = n(), fs = n();
        px = ox + n(); py = oy + n();
        if (bad) break;
        var parts = arcCubics(x, y, rx, ry, rot, !!fa, !!fs, px, py);
        if (parts === null) line(px, py);
        else parts.forEach(function (b) { curve(b[0], b[1], b[2][0], b[2][1]); });
        x = px; y = py;
      }
      prev = C;
    }
    return tidy(paths);
  }

  /* A closed path that ends where it began keeps one anchor there; empty and single-point leftovers go. */
  function tidy(paths) {
    return paths.filter(function (p) {
      var pts = p.pts;
      if (p.closed && pts.length > 1) {
        var a = pts[0], z = pts[pts.length - 1];
        if (Math.abs(a.x - z.x) < 1e-6 && Math.abs(a.y - z.y) < 1e-6) { a.hi = z.hi; pts.pop(); }
      }
      return pts.length > 1 || (pts.length === 1 && (pts[0].hi || pts[0].ho));
    });
  }

  /* ---------- Anchors → path text ---------- */
  function toD(paths, places) {
    var mul = Math.pow(10, places == null ? 2 : places);
    function f(v) { return String(Math.round(v * mul) / mul); }
    function seg(a, b) {
      if (!a.ho && !b.hi) return 'L' + f(b.x) + ' ' + f(b.y);
      var c1 = a.ho || [a.x, a.y], c2 = b.hi || [b.x, b.y];
      return 'C' + f(c1[0]) + ' ' + f(c1[1]) + ' ' + f(c2[0]) + ' ' + f(c2[1]) + ' ' + f(b.x) + ' ' + f(b.y);
    }
    var d = '';
    (paths || []).forEach(function (p) {
      var pts = p.pts || [];
      if (!pts.length) return;
      d += 'M' + f(pts[0].x) + ' ' + f(pts[0].y);
      for (var i = 1; i < pts.length; i++) d += seg(pts[i - 1], pts[i]);
      if (p.closed) {
        var a = pts[pts.length - 1], b = pts[0];
        if (pts.length > 1 && (a.ho || b.hi)) d += seg(a, b);
        d += 'Z';
      }
    });
    return d;
  }

  function copy(paths) {
    return (paths || []).map(function (p) {
      return { closed: !!p.closed, pts: p.pts.map(function (a) { return anchor(a.x, a.y, a.hi && a.hi.slice(0, 2), a.ho && a.ho.slice(0, 2)); }) };
    });
  }
  function map(paths, fn) {
    return (paths || []).map(function (p) {
      return { closed: !!p.closed, pts: p.pts.map(function (a) {
        var o = fn(a.x, a.y);
        return anchor(o[0], o[1], a.hi ? fn(a.hi[0], a.hi[1]) : null, a.ho ? fn(a.ho[0], a.ho[1]) : null);
      }) };
    });
  }

  /* Every segment of a path as [p0, c1, c2, p3, straight]. */
  function segments(p) {
    var pts = p.pts, out = [], n = pts.length;
    if (n < 2) return out;
    var count = p.closed ? n : n - 1;
    for (var i = 0; i < count; i++) {
      var a = pts[i], b = pts[(i + 1) % n];
      var straight = !a.ho && !b.hi;
      out.push([[a.x, a.y], a.ho || [a.x, a.y], b.hi || [b.x, b.y], [b.x, b.y], straight]);
    }
    return out;
  }

  function bounds(paths) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    function see(x, y) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    function at(s, t, k) { var u = 1 - t; return u * u * u * s[0][k] + 3 * u * u * t * s[1][k] + 3 * u * t * t * s[2][k] + t * t * t * s[3][k]; }
    (paths || []).forEach(function (p) {
      if (p.pts.length === 1) see(p.pts[0].x, p.pts[0].y);
      segments(p).forEach(function (s) {
        see(s[0][0], s[0][1]); see(s[3][0], s[3][1]);
        if (s[4]) return;
        for (var k = 0; k < 2; k++) {   /* where the curve turns back along x, then along y */
          var a = -s[0][k] + 3 * s[1][k] - 3 * s[2][k] + s[3][k], b = 2 * (s[0][k] - 2 * s[1][k] + s[2][k]), c = s[1][k] - s[0][k];
          var ts = [];
          if (Math.abs(a) < 1e-12) { if (Math.abs(b) > 1e-12) ts.push(-c / b); }
          else { var disc = b * b - 4 * a * c; if (disc >= 0) { var r = Math.sqrt(disc); ts.push((-b + r) / (2 * a), (-b - r) / (2 * a)); } }
          ts.forEach(function (t) { if (t > 0 && t < 1) see(at(s, t, 0), at(s, t, 1)); });
        }
      });
    });
    if (x0 === Infinity) return null;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  /* ---------- Curves → polylines ---------- */
  function flatten(paths, tol) {
    tol = Math.max(0.001, num(tol, 0.25));
    return (paths || []).map(function (p) {
      var out = [];
      function push(x, y) { var l = out[out.length - 1]; if (!l || Math.abs(l[0] - x) > 1e-9 || Math.abs(l[1] - y) > 1e-9) out.push([x, y]); }
      if (p.pts.length) push(p.pts[0].x, p.pts[0].y);
      segments(p).forEach(function (s) {
        if (s[4]) { push(s[3][0], s[3][1]); return; }
        var ax = s[0][0] - 2 * s[1][0] + s[2][0], ay = s[0][1] - 2 * s[1][1] + s[2][1];
        var bx = s[1][0] - 2 * s[2][0] + s[3][0], by = s[1][1] - 2 * s[2][1] + s[3][1];
        var worst = Math.sqrt(Math.max(ax * ax + ay * ay, bx * bx + by * by));
        var n = Math.min(400, Math.max(1, Math.ceil(Math.sqrt(0.75 * worst / tol))));
        for (var i = 1; i <= n; i++) {
          var t = i / n, u = 1 - t;
          var w0 = u * u * u, w1 = 3 * u * u * t, w2 = 3 * u * t * t, w3 = t * t * t;
          push(w0 * s[0][0] + w1 * s[1][0] + w2 * s[2][0] + w3 * s[3][0], w0 * s[0][1] + w1 * s[1][1] + w2 * s[2][1] + w3 * s[3][1]);
        }
      });
      if (p.closed && out.length > 1) {
        var a = out[0], z = out[out.length - 1];
        if (Math.abs(a[0] - z[0]) < 1e-9 && Math.abs(a[1] - z[1]) < 1e-9) out.pop();
      }
      return { closed: !!p.closed, pts: out };
    });
  }

  function area(pts) {
    var s = 0;
    for (var i = 0, n = pts.length; i < n; i++) { var a = pts[i], b = pts[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; }
    return s / 2;
  }

  function segDist2(p, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], len = dx * dx + dy * dy;
    var t = len ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len)) : 0;
    var x = a[0] + t * dx - p[0], y = a[1] + t * dy - p[1];
    return x * x + y * y;
  }

  function simplify(pts, eps, closed) {
    var n = pts.length;
    if (n < 3) return pts.slice();
    var e2 = Math.max(0, num(eps, 1)); e2 *= e2;
    function run(list) {
      var keep = new Uint8Array(list.length), stack = [[0, list.length - 1]];
      keep[0] = keep[list.length - 1] = 1;
      while (stack.length) {
        var r = stack.pop(), far = -1, worst = e2;
        for (var i = r[0] + 1; i < r[1]; i++) { var dd = segDist2(list[i], list[r[0]], list[r[1]]); if (dd > worst) { worst = dd; far = i; } }
        if (far > 0) { keep[far] = 1; stack.push([r[0], far], [far, r[1]]); }
      }
      return list.filter(function (_, i) { return keep[i]; });
    }
    if (!closed) return run(pts);
    /* A closed line is cut at its two farthest-apart points so neither is thrown away. */
    var far = 0, best = -1;
    for (var i = 1; i < n; i++) { var d0 = hyp(pts[0], pts[i]); if (d0 > best) { best = d0; far = i; } }
    var a = run(pts.slice(0, far + 1)), b = run(pts.slice(far).concat([pts[0]]));
    return a.slice(0, -1).concat(b.slice(0, -1));
  }

  /* ---------- Polyline → smooth cubics (Schneider, "An algorithm for automatically fitting digitized curves") ---------- */
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
  function unit(v) { var l = Math.sqrt(v[0] * v[0] + v[1] * v[1]); return l > 1e-12 ? [v[0] / l, v[1] / l] : [0, 0]; }
  function bez(b, t, k) { var u = 1 - t; return u * u * u * b[0][k] + 3 * u * u * t * b[1][k] + 3 * u * t * t * b[2][k] + t * t * t * b[3][k]; }

  function chord(pts) {
    var u = [0], i;
    for (i = 1; i < pts.length; i++) u.push(u[i - 1] + hyp(pts[i], pts[i - 1]));
    var total = u[u.length - 1] || 1;
    for (i = 1; i < u.length; i++) u[i] /= total;
    return u;
  }
  function generate(pts, u, t1, t2) {
    var n = pts.length, p0 = pts[0], p3 = pts[n - 1];
    var c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
    for (var i = 0; i < n; i++) {
      var t = u[i], s = 1 - t;
      var b0 = s * s * s, b1 = 3 * s * s * t, b2 = 3 * s * t * t, b3 = t * t * t;
      var a1 = [t1[0] * b1, t1[1] * b1], a2 = [t2[0] * b2, t2[1] * b2];
      c00 += a1[0] * a1[0] + a1[1] * a1[1];
      c01 += a1[0] * a2[0] + a1[1] * a2[1];
      c11 += a2[0] * a2[0] + a2[1] * a2[1];
      var tx = pts[i][0] - (p0[0] * (b0 + b1) + p3[0] * (b2 + b3)), ty = pts[i][1] - (p0[1] * (b0 + b1) + p3[1] * (b2 + b3));
      x0 += a1[0] * tx + a1[1] * ty;
      x1 += a2[0] * tx + a2[1] * ty;
    }
    var det = c00 * c11 - c01 * c01;
    var al1 = Math.abs(det) > 1e-12 ? (x0 * c11 - x1 * c01) / det : 0;
    var al2 = Math.abs(det) > 1e-12 ? (c00 * x1 - c01 * x0) / det : 0;
    var len = hyp(p0, p3), eps = 1e-6 * len;
    if (al1 < eps || al2 < eps || al1 > len * 3 || al2 > len * 3) al1 = al2 = len / 3;
    return [p0, [p0[0] + t1[0] * al1, p0[1] + t1[1] * al1], [p3[0] + t2[0] * al2, p3[1] + t2[1] * al2], p3];
  }
  function maxError(pts, b, u) {
    var worst = 0, at = Math.floor(pts.length / 2);
    for (var i = 1; i < pts.length - 1; i++) {
      var dx = bez(b, u[i], 0) - pts[i][0], dy = bez(b, u[i], 1) - pts[i][1], e = dx * dx + dy * dy;
      if (e >= worst) { worst = e; at = i; }
    }
    return { e: worst, i: at };
  }
  function reparam(pts, b, u) {
    return u.map(function (t, i) {
      var s = 1 - t, k, q = [0, 0], q1 = [0, 0], q2 = [0, 0];
      for (k = 0; k < 2; k++) {
        q[k] = bez(b, t, k);
        q1[k] = 3 * (s * s * (b[1][k] - b[0][k]) + 2 * s * t * (b[2][k] - b[1][k]) + t * t * (b[3][k] - b[2][k]));
        q2[k] = 6 * (s * (b[2][k] - 2 * b[1][k] + b[0][k]) + t * (b[3][k] - 2 * b[2][k] + b[1][k]));
      }
      var top = (q[0] - pts[i][0]) * q1[0] + (q[1] - pts[i][1]) * q1[1];
      var bot = q1[0] * q1[0] + q1[1] * q1[1] + (q[0] - pts[i][0]) * q2[0] + (q[1] - pts[i][1]) * q2[1];
      if (Math.abs(bot) < 1e-12) return t;
      return Math.max(0, Math.min(1, t - top / bot));
    });
  }
  function fitRun(pts, t1, t2, err, out, depth) {
    var n = pts.length;
    if (n < 2) return;
    if (n === 2) {
      var third = hyp(pts[0], pts[1]) / 3;
      out.push([pts[0], [pts[0][0] + t1[0] * third, pts[0][1] + t1[1] * third], [pts[1][0] + t2[0] * third, pts[1][1] + t2[1] * third], pts[1]]);
      return;
    }
    var u = chord(pts), b = generate(pts, u, t1, t2), me = maxError(pts, b, u);
    if (me.e < err) { out.push(b); return; }
    if (me.e < err * 16) {
      for (var k = 0; k < 4; k++) {
        u = reparam(pts, b, u);
        b = generate(pts, u, t1, t2);
        me = maxError(pts, b, u);
        if (me.e < err) { out.push(b); return; }
      }
    }
    if (depth > 40) { out.push(b); return; }
    var s = Math.max(1, Math.min(n - 2, me.i));
    var tc = unit(sub(pts[s - 1], pts[s + 1]));
    if (!tc[0] && !tc[1]) tc = unit(sub(pts[s - 1], pts[s]));
    fitRun(pts.slice(0, s + 1), t1, tc, err, out, depth + 1);
    fitRun(pts.slice(s), [-tc[0], -tc[1]], t2, err, out, depth + 1);
  }
  /* The direction a run leaves its first point, looking `reach` along it so pixel steps do not decide it. */
  function leave(pts, reach) {
    for (var i = 1; i < pts.length; i++) if (hyp(pts[0], pts[i]) >= reach || i === pts.length - 1) return unit(sub(pts[i], pts[0]));
    return [0, 0];
  }

  function fit(points, o) {
    o = o || {};
    var closed = !!o.closed, tol = Math.max(0.01, num(o.tolerance, 1));
    var cornerCos = Math.cos(Math.max(1, Math.min(179, num(o.corner, 55))) * Math.PI / 180);
    var reach = Math.max(1e-6, num(o.window, tol * 3));
    var pts = [], i;
    (points || []).forEach(function (p) { var l = pts[pts.length - 1]; if (!l || hyp(l, p) > 1e-9) pts.push([+p[0], +p[1]]); });
    if (closed && pts.length > 1 && hyp(pts[0], pts[pts.length - 1]) < 1e-9) pts.pop();
    var n = pts.length;
    if (n < 2) return { closed: closed, pts: pts.map(function (p) { return anchor(p[0], p[1]); }) };
    if (n === 2 || (closed && n === 3)) return { closed: closed, pts: pts.map(function (p) { return anchor(p[0], p[1]); }) };

    /* Corners: where the line turns sharply, measured between the points `reach` before and after. */
    function look(at, dir) {
      var j = at, guard = 0;
      while (guard++ < n) {
        var nx = j + dir;
        if (closed) nx = (nx + n) % n; else if (nx < 0 || nx >= n) break;
        if (nx === at) break;
        j = nx;
        if (hyp(pts[at], pts[j]) >= reach) break;
      }
      return j;
    }
    var corners = [];
    for (i = 0; i < n; i++) {
      if (!closed && (i === 0 || i === n - 1)) { corners.push(i); continue; }
      var a = look(i, -1), b = look(i, 1);
      if (a === i || b === i) continue;
      var va = unit(sub(pts[i], pts[a])), vb = unit(sub(pts[b], pts[i]));
      if (va[0] * vb[0] + va[1] * vb[1] < cornerCos) corners.push(i);
    }
    /* Neighbouring points that both read as corners are one corner: keep the sharpest of each cluster. */
    if (corners.length > 1) {
      var kept = [], turn = function (ix) {
        var p = pts[(ix - 1 + n) % n], q = pts[(ix + 1) % n];
        var v1 = unit(sub(pts[ix], p)), v2 = unit(sub(q, pts[ix]));
        return v1[0] * v2[0] + v1[1] * v2[1];
      };
      corners.forEach(function (c) {
        var l = kept[kept.length - 1];
        var ends = !closed && (c === 0 || c === n - 1 || l === 0);
        if (l != null && !ends && hyp(pts[l], pts[c]) < reach * 0.75) { if (turn(c) < turn(l)) kept[kept.length - 1] = c; }
        else kept.push(c);
      });
      corners = kept;
    }

    var err = tol * tol, beziers = [], runs = [];
    if (closed && !corners.length) {
      var loop = pts.concat([pts[0]]);
      var tan = unit(sub(pts[1], pts[n - 1]));
      fitRun(loop, tan, [-tan[0], -tan[1]], err, beziers, 0);
    } else {
      if (closed) {
        for (i = 0; i < corners.length; i++) {
          var from = corners[i], to = corners[(i + 1) % corners.length], run = [], j = from;
          for (;;) { run.push(pts[j]); if (j === to && run.length > 1) break; j = (j + 1) % n; if (run.length > n + 1) break; }
          runs.push(run);
        }
      } else {
        for (i = 0; i < corners.length - 1; i++) runs.push(pts.slice(corners[i], corners[i + 1] + 1));
      }
      runs.forEach(function (run) {
        if (run.length < 2) return;
        var back = run.slice().reverse();
        fitRun(run, leave(run, reach), leave(back, reach), err, beziers, 0);
      });
    }

    /* Beziers → anchors; a curve that hugs its chord is written as a straight side. */
    var flat = (tol * 0.35) * (tol * 0.35), out = [];
    beziers.forEach(function (b, k) {
      var straight = segDist2(b[1], b[0], b[3]) < flat && segDist2(b[2], b[0], b[3]) < flat;
      if (!out.length) out.push(anchor(b[0][0], b[0][1]));
      if (!straight) out[out.length - 1].ho = [b[1][0], b[1][1]];
      if (closed && k === beziers.length - 1) { if (!straight) out[0].hi = [b[2][0], b[2][1]]; }
      else out.push(anchor(b[3][0], b[3][1], straight ? null : [b[2][0], b[2][1]]));
    });
    return { closed: closed, pts: out };
  }

  /* ---------- Layers ---------- */
  function isVector(l) { return !!(l && l.type === 'shape' && l.shape === 'vector' && l.params && typeof l.params.d === 'string' && clean(l.params.d)); }

  function specPath(id, w, h, params) {
    var find = LE.Scene && LE.Scene.shapeSpec;
    var spec = find ? find(id) : null;
    if (!spec || !spec.path || spec.strokeOnly) return null;
    var d = null;
    try { d = spec.path(w, h, params || {}); } catch (e) { d = null; }
    return typeof d === 'string' ? d : null;
  }

  function local(l) {
    if (!l) return null;
    var w = Math.max(1, num(l.w, 1)), h = Math.max(1, num(l.h, 1)), d = null;
    if (l.type === 'shape') {
      if (l.shape === 'vector') {
        if (!isVector(l)) return null;
        var vw = num(l.params.vw, 0) > 0 ? +l.params.vw : w, vh = num(l.params.vh, 0) > 0 ? +l.params.vh : h;
        var kx = w / vw, ky = h / vh;
        return map(parse(l.params.d), function (x, y) { return [x * kx, y * ky]; });
      }
      if (l.shape === 'glyph' || l.shape === 'pathline' || l.redact) return null;
      var params = {}, src = l.params || {};
      Object.keys(src).forEach(function (k) { params[k] = src[k]; });
      if (params.radius == null && l.radius) params.radius = l.radius;
      d = specPath(l.shape, w, h, params);
    } else if (l.type === 'image') {
      if (l.mask && l.mask !== 'none') d = specPath(l.mask, w, h, { radius: l.radius });
      if (!d) {
        var r = Math.max(0, Math.min(num(l.radius, 0), w / 2, h / 2));
        d = r > 0
          ? 'M' + r + ' 0H' + (w - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + w + ' ' + r + 'V' + (h - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + (w - r) + ' ' + h +
            'H' + r + 'A' + r + ' ' + r + ' 0 0 1 0 ' + (h - r) + 'V' + r + 'A' + r + ' ' + r + ' 0 0 1 ' + r + ' 0Z'
          : 'M0 0H' + w + 'V' + h + 'H0Z';
      }
    }
    if (!d) return null;
    var paths = parse(d);
    return paths.length ? paths : null;
  }

  /* The same mapping as the scene's own (le-objects.js localToWorld): flips, then rotation about the box centre. */
  function toPage(l) {
    var w = Math.max(1, num(l.w, 1)), h = Math.max(1, num(l.h, 1));
    var r = num(l.rotation, 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    var cx = num(l.x, 0) + w / 2, cy = num(l.y, 0) + h / 2;
    return function (lx, ly) {
      var x = lx - w / 2, y = ly - h / 2;
      if (l.flipX) x = -x;
      if (l.flipY) y = -y;
      return [cx + x * c - y * s, cy + x * s + y * c];
    };
  }
  function toLocal(l) {
    var w = Math.max(1, num(l.w, 1)), h = Math.max(1, num(l.h, 1));
    var r = -num(l.rotation, 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    var cx = num(l.x, 0) + w / 2, cy = num(l.y, 0) + h / 2;
    return function (wx, wy) {
      var dx = wx - cx, dy = wy - cy;
      var x = dx * c - dy * s, y = dx * s + dy * c;
      if (l.flipX) x = -x;
      if (l.flipY) y = -y;
      return [x + w / 2, y + h / 2];
    };
  }

  function ofLayer(l) {
    var paths = local(l);
    return paths ? map(paths, toPage(l)) : null;
  }

  function toLayer(paths, o) {
    o = o || {};
    if (!paths || !paths.length) return null;
    var rot = num(o.rotation, 0), r = rot * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    var flat = rot ? map(paths, function (x, y) { return [x * c + y * s, -x * s + y * c]; }) : paths;
    var b = bounds(flat);
    if (!b) return null;
    var w = Math.max(1, b.w), h = Math.max(1, b.h);
    var ox = b.x - (w - b.w) / 2, oy = b.y - (h - b.h) / 2;   /* a hairline sits in the middle of its 1 px box */
    var d = toD(map(flat, function (x, y) { return [x - ox, y - oy]; }), o.places);
    if (!d || d.length > MAX_D) return null;
    var mx = ox + w / 2, my = oy + h / 2;   /* the box centre, turned back to where it sits on the page */
    var px = mx * c - my * s, py = mx * s + my * c;
    var round = function (v) { return Math.round(v * 100) / 100; };
    return {
      type: 'shape', shape: 'vector',
      x: round(px - w / 2), y: round(py - h / 2), w: round(w), h: round(h),
      rotation: rot, flipX: false, flipY: false,
      params: { d: d, vw: round(w), vh: round(h) }
    };
  }

  V.MAX_D = MAX_D;
  V.clean = clean;
  V.parse = parse;
  V.toD = toD;
  V.copy = copy;
  V.map = map;
  V.segments = segments;
  V.bounds = bounds;
  V.flatten = flatten;
  V.simplify = simplify;
  V.area = area;
  V.fit = fit;
  V.isVector = isVector;
  V.local = local;
  V.ofLayer = ofLayer;
  V.toLayer = toLayer;
  V.toPage = toPage;     /* toPage(layer)(lx, ly) → [pageX, pageY] */
  V.toLocal = toLocal;   /* toLocal(layer)(pageX, pageY) → [lx, ly] */
})();

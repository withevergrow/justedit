/* JustEdit: shapes from equations (the SVG Shape Generator page, svg-shape-generator/). ES2018 IIFE, no dependencies,
   no network. Every shape is drawn from its own maths here; nothing is copied from another collection.

   LE.shapes.families            -> [{ id, name, group, kind, eq, note, params:[{ id, label, min, max, step, def } | { id, label, options:[[v, label]], def }] }]
   LE.shapes.palettes            -> [{ id, name, bg, colors:[4 hex] }]
   LE.shapes.presets             -> [{ id, name, family, p, style, tags }]  starting points for the gallery
   LE.shapes.spec(family, over)  -> a complete spec { family, p, seed, style } with defaults filled in and clamped
   LE.shapes.clean(spec)         -> the same spec, validated (unknown keys dropped, numbers clamped, colours checked)
   LE.shapes.build(spec)         -> { parts:[{ d, tone }], box:{ x, y, w, h }, kind, rule }   the geometry
   LE.shapes.svg(spec, opts)     -> a clean SVG string: one viewBox, no scripts, no ids except one gradient, 1-decimal numbers
                                     opts: { size } sets width/height (default: the viewBox size)
   LE.shapes.sheet(style)        -> the matching set of tile pieces as one SVG sheet
   LE.shapes.random(spec, rnd)   -> a new spec with the family's controls shuffled inside their ranges

   LE.shapes.quality(spec | mix)  -> { ok, score, fails, m }  the quality gate every preset, mix and Randomise result passes

   Geometry lives in a 1000 x 1000 working square centred on (500, 500); the SVG's viewBox is the drawing's own bounds.

   ADDING A FAMILY OR PRESET (full guide: docs/SHAPES.md, "Quality gate" and "Adding a family")
   1. Add an entry to FAMILIES: id, name, group, kind ('fill' | 'line'), eq, note, params, gen(p, rnd, q). Keep gen safe
      for any settings a person can choose (clamp couplings in gen, as Geometric tiles caps its 2 x 2 merges).
   2. Give it rand(R, style): designed, coupled ranges for Randomise (R.num, R.int, R.pick, R.wpick, R.chance).
   3. Tune q (thresholds over QUALITY) and/or check(p, G, m) until ugly drawings fail and good ones pass; look at
      node scripts/shape-audit.js --only <id> --n 300 --sheet <dir>  (contact sheets with reasons), not only the numbers.
   4. Add presets with ps(...); the first is Randomise's fallback. Every preset and mix must pass quality().
   5. node tests/run.js shape-quality  and  node tests/run.js svg-shape-generator  (new families are picked up). */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.shapes && LE.shapes.__ready) return;

  var TAU = Math.PI * 2, PHI = (1 + Math.sqrt(5)) / 2, CX = 500, CY = 500, R = 400;

  /* ---------- Numbers, randomness, noise ---------- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  /* Value noise on a lattice, smoothed with a quintic fade; fbm adds octaves. */
  function noise2(seed) {
    var r = rng(seed * 7919 + 17), P = new Float32Array(256 * 256);
    for (var i = 0; i < P.length; i++) P[i] = r() * 2 - 1;
    function at(x, y) { return P[((y & 255) << 8) | (x & 255)]; }
    function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
    return function (x, y) {
      var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = fade(xf), v = fade(yf);
      var a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
  }
  function fbm(n, x, y, oct) { var s = 0, amp = 0.5, f = 1, t = 0; for (var o = 0; o < oct; o++) { s += amp * n(x * f, y * f); t += amp; amp *= 0.5; f *= 2; } return s / t; }
  function gcd(a, b) { a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b)); while (b) { var t = b; b = a % b; a = t; } return a || 1; }

  /* ---------- Path writing: 1-decimal numbers, bounds tracked as we go ---------- */
  var BB = null;
  function nb() { BB = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; }
  function grow(x, y) { if (x < BB.x0) BB.x0 = x; if (y < BB.y0) BB.y0 = y; if (x > BB.x1) BB.x1 = x; if (y > BB.y1) BB.y1 = y; }
  function f(n) { var v = Math.round(n * 10) / 10; return (v === 0 ? 0 : v).toString(); }
  function pt(x, y) { grow(x, y); return f(x) + ' ' + f(y); }
  function poly(pts, closed) {
    if (!pts.length) return '';
    var s = 'M' + pt(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) s += 'L' + pt(pts[i][0], pts[i][1]);
    return s + (closed ? 'Z' : '');
  }
  /* Smooth closed curve through points: quadratic segments between midpoints (compact and always tangent-continuous). */
  function smooth(pts) {
    var n = pts.length;
    if (n < 3) return poly(pts, true);
    var mid = function (a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
    var m0 = mid(pts[n - 1], pts[0]), s = 'M' + pt(m0[0], m0[1]);
    for (var i = 0; i < n; i++) { var p = pts[i], m = mid(p, pts[(i + 1) % n]); grow(p[0], p[1]); s += 'Q' + f(p[0]) + ' ' + f(p[1]) + ' ' + pt(m[0], m[1]); }
    return s + 'Z';
  }
  /* Catmull-Rom through every point (true interpolation) for organic blobs. */
  function spline(pts) {
    var n = pts.length, s = 'M' + pt(pts[0][0], pts[0][1]);
    for (var i = 0; i < n; i++) {
      var p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      var c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6, c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
      grow(c1x, c1y); grow(c2x, c2y);
      s += 'C' + f(c1x) + ' ' + f(c1y) + ' ' + f(c2x) + ' ' + f(c2y) + ' ' + pt(p2[0], p2[1]);
    }
    return s + 'Z';
  }
  function circle(cx, cy, r) {
    grow(cx - r, cy - r); grow(cx + r, cy + r);
    return 'M' + f(cx - r) + ' ' + f(cy) + 'a' + f(r) + ' ' + f(r) + ' 0 1 0 ' + f(2 * r) + ' 0a' + f(r) + ' ' + f(r) + ' 0 1 0 ' + f(-2 * r) + ' 0Z';
  }
  /* The furthest a quadratic from p to q (control b) reaches on one axis: its turning point, or p where it has none. */
  function reach(p, b, q) { var t = (p - b) / (p - 2 * b + q); return t > 0 && t < 1 ? p * (1 - t) * (1 - t) + 2 * b * t * (1 - t) + q * t * t : p; }
  /* Rounded polygon: each corner cut by a quadratic whose legs are a share of the shorter neighbouring edge. */
  function rounded(pts, k) {
    if (!k || k <= 0) return poly(pts, true);
    var n = pts.length, s = '';
    for (var i = 0; i < n; i++) {
      var a = pts[(i - 1 + n) % n], b = pts[i], c = pts[(i + 1) % n];
      var la = Math.hypot(b[0] - a[0], b[1] - a[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
      var d = Math.min(la, lc) * 0.5 * clamp(k, 0, 1);
      var p = [b[0] + (a[0] - b[0]) * d / (la || 1), b[1] + (a[1] - b[1]) * d / (la || 1)];
      var q = [b[0] + (c[0] - b[0]) * d / (lc || 1), b[1] + (c[1] - b[1]) * d / (lc || 1)];
      grow(reach(p[0], b[0], q[0]), reach(p[1], b[1], q[1]));   /* the corner's own tip, or the viewBox would slice it flat */
      s += (i ? 'L' : 'M') + pt(p[0], p[1]) + 'Q' + f(b[0]) + ' ' + f(b[1]) + ' ' + pt(q[0], q[1]);
    }
    return s + 'Z';
  }
  /* Ramer-Douglas-Peucker on a closed ring, to keep contour paths small. */
  function simplify(pts, eps) {
    if (pts.length < 8) return pts;
    function rdp(a, b, out) {
      var A = pts[a], B = pts[b], dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1e-9, best = -1, bi = -1;
      for (var i = a + 1; i < b; i++) { var d = Math.abs((pts[i][0] - A[0]) * dy - (pts[i][1] - A[1]) * dx) / L; if (d > best) { best = d; bi = i; } }
      if (best > eps) { rdp(a, bi, out); out.push(pts[bi]); rdp(bi, b, out); }
    }
    var half = pts.length >> 1, out = [pts[0]];
    rdp(0, half, out); out.push(pts[half]); rdp(half, pts.length - 1, out); out.push(pts[pts.length - 1]);
    return out;
  }
  function fit(pts, size) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    pts.forEach(function (p) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; });
    var k = (size || 2 * R) / Math.max(x1 - x0, y1 - y0, 1e-9), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    return pts.map(function (p) { return [CX + (p[0] - mx) * k, CY + (p[1] - my) * k]; });
  }
  function polar(fn, n, turns) {
    var out = [], end = TAU * (turns || 1);
    for (var i = 0; i < n; i++) { var t = end * i / n, r = fn(t); out.push([Math.cos(t) * r, Math.sin(t) * r]); }
    return out;
  }
  function rot(pts, deg, cx, cy) {
    var a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    cx = cx == null ? CX : cx; cy = cy == null ? CY : cy;
    return pts.map(function (p) { var x = p[0] - cx, y = p[1] - cy; return [cx + x * c - y * s, cy + x * s + y * c]; });
  }

  /* ---------- Marching squares: closed contours of a scalar field (the border must be below the level) ---------- */
  function contours(F, nx, ny, lvl, map) {
    var segs = [], pos = {};
    function key(kind, i, j) {
      var k = kind + i + ',' + j;
      if (!pos[k]) {
        var a, b, x, y;
        if (kind === 'h') { a = F[j * nx + i]; b = F[j * nx + i + 1]; var t = (lvl - a) / ((b - a) || 1e-9); x = i + t; y = j; }
        else { a = F[j * nx + i]; b = F[(j + 1) * nx + i]; var u = (lvl - a) / ((b - a) || 1e-9); x = i; y = j + u; }
        pos[k] = map(x, y);
      }
      return k;
    }
    for (var j = 0; j < ny - 1; j++) for (var i = 0; i < nx - 1; i++) {
      var a = F[j * nx + i], b = F[j * nx + i + 1], c = F[(j + 1) * nx + i + 1], d = F[(j + 1) * nx + i];
      var idx = (a > lvl ? 8 : 0) | (b > lvl ? 4 : 0) | (c > lvl ? 2 : 0) | (d > lvl ? 1 : 0);
      if (idx === 0 || idx === 15) continue;
      var T = function () { return key('h', i, j); }, Rg = function () { return key('v', i + 1, j); }, B = function () { return key('h', i, j + 1); }, Lf = function () { return key('v', i, j); };
      var centre = (a + b + c + d) / 4 > lvl;
      switch (idx) {
        case 1: case 14: segs.push([Lf(), B()]); break;
        case 2: case 13: segs.push([B(), Rg()]); break;
        case 3: case 12: segs.push([Lf(), Rg()]); break;
        case 4: case 11: segs.push([T(), Rg()]); break;
        case 6: case 9: segs.push([T(), B()]); break;
        case 7: case 8: segs.push([Lf(), T()]); break;
        case 5: if (centre) { segs.push([Lf(), T()]); segs.push([B(), Rg()]); } else { segs.push([Lf(), B()]); segs.push([T(), Rg()]); } break;
        case 10: if (centre) { segs.push([T(), Rg()]); segs.push([Lf(), B()]); } else { segs.push([Lf(), T()]); segs.push([B(), Rg()]); } break;
      }
    }
    var adj = {};
    segs.forEach(function (s, n) { (adj[s[0]] = adj[s[0]] || []).push(n); (adj[s[1]] = adj[s[1]] || []).push(n); });
    var used = new Uint8Array(segs.length), rings = [];
    for (var n = 0; n < segs.length; n++) {
      if (used[n]) continue;
      used[n] = 1;
      var start = segs[n][0], cur = segs[n][1], ring = [pos[start]], guard = 0;
      while (cur !== start && guard++ < 200000) {
        ring.push(pos[cur]);
        var nxt = -1, list = adj[cur] || [];
        for (var q = 0; q < list.length; q++) if (!used[list[q]]) { nxt = list[q]; break; }
        if (nxt < 0) break;
        used[nxt] = 1;
        cur = segs[nxt][0] === cur ? segs[nxt][1] : segs[nxt][0];
      }
      if (ring.length > 3) rings.push(ring);
    }
    return rings;
  }
  function ringArea(r) { var s = 0; for (var i = 0, n = r.length; i < n; i++) { var a = r[i], b = r[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }
  /* A field sampled on an n x n grid over the working square, with a mask that pulls the edges under the level. */
  function field(n, fn, maskShape) {
    var F = new Float32Array(n * n);
    for (var j = 0; j < n; j++) for (var i = 0; i < n; i++) {
      var u = i / (n - 1) * 2 - 1, v = j / (n - 1) * 2 - 1, val = fn(u, v, i, j);
      if (i === 0 || j === 0 || i === n - 1 || j === n - 1) val = -1e6;
      else if (maskShape === 'circle' && u * u + v * v > 0.92 * 0.92) val = -1e6;
      F[j * n + i] = val;
    }
    return F;
  }
  function gridMap(n, span) { span = span || 2 * R; return function (x, y) { return [CX - span / 2 + x / (n - 1) * span, CY - span / 2 + y / (n - 1) * span]; }; }
  function ringsToParts(rings, minArea, eps, tone) {
    return rings.filter(function (r) { return Math.abs(ringArea(r)) > (minArea || 0); }).map(function (r) { return { d: smooth(simplify(r, eps || 0.8)), tone: tone || 0 }; });
  }

  /* ---------- Polygon clipping (Voronoi cells) ---------- */
  function clipHalf(poly, nx, ny, c) { /* keep points with nx*x + ny*y <= c */
    var out = [];
    for (var i = 0, n = poly.length; i < n; i++) {
      var A = poly[i], B = poly[(i + 1) % n], da = nx * A[0] + ny * A[1] - c, db = nx * B[0] + ny * B[1] - c;
      if (da <= 0) out.push(A);
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) { var t = da / (da - db); out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); }
    }
    return out;
  }
  function centroid(p) {
    var a = 0, x = 0, y = 0;
    for (var i = 0, n = p.length; i < n; i++) { var P = p[i], Q = p[(i + 1) % n], c = P[0] * Q[1] - Q[0] * P[1]; a += c; x += (P[0] + Q[0]) * c; y += (P[1] + Q[1]) * c; }
    if (Math.abs(a) < 1e-9) return p[0];
    return [x / (3 * a), y / (3 * a)];
  }
  function outline(shape, r) {
    if (shape === 'square') return [[CX - r, CY - r], [CX + r, CY - r], [CX + r, CY + r], [CX - r, CY + r]];
    var o = [];
    for (var i = 0; i < 72; i++) { var t = TAU * i / 72; o.push([CX + Math.cos(t) * r, CY + Math.sin(t) * r]); }
    return o;
  }
  function inside(shape, x, y, r) { return shape === 'square' ? Math.abs(x - CX) < r && Math.abs(y - CY) < r : Math.hypot(x - CX, y - CY) < r; }

  /* ---------- L-systems ---------- */
  var LSYS = {
    koch: { axiom: 'F--F--F', rules: { F: 'F+F--F+F' }, angle: 60, max: 5, closed: true },
    dragon: { axiom: 'FX', rules: { X: 'X+YF+', Y: '-FX-Y' }, angle: 90, max: 12 },
    hilbert: { axiom: 'A', rules: { A: '+BF-AFA-FB+', B: '-AF+BFB+FA-' }, angle: 90, max: 6 },
    arrowhead: { axiom: 'A', rules: { A: 'B-A-B', B: 'A+B+A' }, angle: 60, max: 8, draw: 'AB' },
    plant: { axiom: 'X', rules: { X: 'F+[[X]-X]-F[-FX]+X', F: 'FF' }, angle: 25, max: 5, start: -90 }
  };
  function lsystem(type, iters, angleOff) {
    var L = LSYS[type], s = L.axiom;
    iters = clamp(Math.round(iters), 1, L.max);
    for (var i = 0; i < iters && s.length < 400000; i++) { var o = ''; for (var k = 0; k < s.length; k++) { var ch = s[k]; o += L.rules[ch] || ch; } s = o; }
    var x = 0, y = 0, a = (L.start || 0) * Math.PI / 180, da = (L.angle + (angleOff || 0)) * Math.PI / 180, stack = [], lines = [], cur = [[0, 0]], draw = L.draw || 'F';
    for (var j = 0; j < s.length; j++) {
      var c = s[j];
      if (draw.indexOf(c) >= 0) { x += Math.cos(a); y += Math.sin(a); cur.push([x, y]); }
      else if (c === '+') a += da;
      else if (c === '-') a -= da;
      else if (c === '[') stack.push([x, y, a]);
      else if (c === ']') { if (cur.length > 1) lines.push(cur); var st = stack.pop(); x = st[0]; y = st[1]; a = st[2]; cur = [[x, y]]; }
    }
    if (cur.length > 1) lines.push(cur);
    return { lines: lines, closed: !!L.closed };
  }
  function fitMany(lines, size) {
    var all = [].concat.apply([], lines), x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    all.forEach(function (p) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; });
    var k = (size || 2 * R) / Math.max(x1 - x0, y1 - y0, 1e-9), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    return lines.map(function (l) { return l.map(function (p) { return [CX + (p[0] - mx) * k, CY + (p[1] - my) * k]; }); });
  }
  /* merge collinear runs so a turtle path writes one L per straight stretch */
  function collapse(pts) {
    if (pts.length < 3) return pts;
    var out = [pts[0]];
    for (var i = 1; i < pts.length - 1; i++) {
      var a = out[out.length - 1], b = pts[i], c = pts[i + 1];
      if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) > 1e-6) out.push(b);
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  /* columns for n repeats: near square, a little wider than tall, and the fewest empty cells in the last row */
  function gridCols(n) {
    var best = 1, score = Infinity;
    for (var c = Math.max(1, Math.floor(Math.sqrt(n))); c <= Math.ceil(Math.sqrt(n * 1.6)); c++) {
      var r = Math.ceil(n / c), empty = r * c - n, sc = empty * 3 + Math.abs(c / r - 1.2);
      if (sc < score) { score = sc; best = c; }
    }
    return best;
  }
  /* ---------- Geometric tile pieces: drawn in a unit cell, turned in quarter steps ---------- */
  /* Each piece is a list of commands in cell units (0..1): ['M',u,v] ['L',u,v] ['A',r,large,sweep,u,v] ['Z']. */
  var PIECES = {
    quarter: { name: 'Quarter circle', cmds: [['M', 0, 0], ['L', 1, 0], ['A', 1, 0, 1, 0, 1], ['Z']] },
    half: { name: 'Half circle', cmds: [['M', 0, 0], ['L', 1, 0], ['A', 0.5, 0, 1, 0, 0], ['Z']] },
    circle: { name: 'Circle', cmds: [['M', 0, 0.5], ['A', 0.5, 1, 0, 1, 0.5], ['A', 0.5, 1, 0, 0, 0.5], ['Z']] },
    leaf: { name: 'Leaf', cmds: [['M', 1, 0], ['A', 1, 0, 1, 0, 1], ['A', 1, 0, 1, 1, 0], ['Z']] },
    drop: { name: 'Drop', cmds: [['M', 0, 0], ['L', 0.5, 0], ['A', 0.5, 0, 1, 1, 0.5], ['A', 0.5, 0, 1, 0.5, 1], ['A', 0.5, 0, 1, 0, 0.5], ['Z']] },
    arch: { name: 'Arch', cmds: [['M', 0, 1], ['L', 0, 0.5], ['A', 0.5, 0, 1, 1, 0.5], ['L', 1, 1], ['Z']] },
    square: { name: 'Square', cmds: [['M', 0, 0], ['L', 1, 0], ['L', 1, 1], ['L', 0, 1], ['Z']] },
    triangle: { name: 'Triangle', cmds: [['M', 0, 0], ['L', 1, 0], ['L', 0, 1], ['Z']] },
    bite: { name: 'Bite', cmds: [['M', 0, 0], ['L', 1, 0], ['L', 1, 1], ['A', 1, 0, 0, 0, 0], ['Z']] },
    ring: { name: 'Quarter ring', cmds: [['M', 0, 0], ['L', 1, 0], ['A', 1, 0, 1, 0, 1], ['L', 0, 0.5], ['A', 0.5, 0, 0, 0.5, 0], ['Z']] },
    pill: { name: 'Pill', cmds: [['M', 0.25, 0.25], ['L', 0.75, 0.25], ['A', 0.25, 0, 1, 0.75, 0.75], ['L', 0.25, 0.75], ['A', 0.25, 0, 1, 0.25, 0.25], ['Z']] }
  };
  var PIECE_SETS = {
    bauhaus: ['quarter', 'half', 'circle', 'square', 'leaf'],
    arches: ['arch', 'half', 'drop', 'square', 'quarter'],
    soft: ['drop', 'leaf', 'circle', 'pill', 'half'],
    cuts: ['bite', 'ring', 'triangle', 'quarter', 'square'],
    all: Object.keys(PIECES)
  };
  function piece(id, x, y, s, turn) {
    var P = PIECES[id] || PIECES.square, a = (turn | 0) % 4;
    function tx(u, v) { var X = u, Y = v; for (var k = 0; k < a; k++) { var t = X; X = 1 - Y; Y = t; } return [x + X * s, y + Y * s]; }
    var d = '';
    P.cmds.forEach(function (c) {
      if (c[0] === 'Z') { d += 'Z'; return; }
      if (c[0] === 'A') { var q = tx(c[4], c[5]); d += 'A' + f(c[1] * s) + ' ' + f(c[1] * s) + ' 0 ' + c[2] + ' ' + c[3] + ' ' + pt(q[0], q[1]); return; }
      var p = tx(c[1], c[2]); d += c[0] + pt(p[0], p[1]);
    });
    grow(x, y); grow(x + s, y + s);
    return d;
  }

  /* ---------- Families ---------- */
  /* The flat Cool shapes (le-shapes-cool.js, loaded first when present): [id, name, viewBox, [[d, evenodd]]] */
  var COOL = (global.LE && global.LE.shapesCool && global.LE.shapesCool.items) || [], COOL_BY = {};
  COOL.forEach(function (c) { COOL_BY[c[0]] = c; });
  var RD_PATTERNS = { coral: [0.0545, 0.062], mitosis: [0.0367, 0.0649], worms: [0.078, 0.061], maze: [0.029, 0.057], spots: [0.035, 0.065] };
  var SHAPE_OPT = [['circle', 'Circle'], ['square', 'Square']];

  var FAMILIES = [
    { id: 'tiles', name: 'Geometric tiles', group: 'Geometry', kind: 'fill', bg: true, multi: true,
      eq: 'cell(i, j) = piece × turn(k·90°), piece ∈ set',
      note: 'A grid where every cell holds one piece from a matching set (quarter and half circles, leaves, drops, arches) turned in quarter steps. Pieces share one radius, so neighbours line up into new shapes. Some cells merge into big 2 × 2 tiles.',
      params: [
        { id: 'cols', label: 'Columns', min: 1, max: 12, step: 1, def: 4 },
        { id: 'rows', label: 'Rows', min: 1, max: 12, step: 1, def: 3 },
        { id: 'set', label: 'Piece set', options: [['bauhaus', 'Bauhaus'], ['arches', 'Arches'], ['soft', 'Soft'], ['cuts', 'Cut-outs'], ['all', 'Everything']], def: 'bauhaus' },
        { id: 'density', label: 'Filled cells', min: 0.2, max: 1, step: 0.05, def: 0.9, fmt: 'pct' },
        { id: 'big', label: 'Big tiles', min: 0, max: 0.8, step: 0.05, def: 0.3, fmt: 'pct' },
        { id: 'backs', label: 'Coloured cells', min: 0, max: 1, step: 0.05, def: 0.35, fmt: 'pct' },
        { id: 'gap', label: 'Gap', min: 0, max: 30, step: 1, def: 6 }
      ],
      gen: function (p, rnd) {
        var cols = p.cols, rows = p.rows, g = p.gap, s = Math.min(900 / cols, 900 / rows), parts = [], set = PIECE_SETS[p.set] || PIECE_SETS.bauhaus;
        var used = new Uint8Array(cols * rows), bigAt = new Uint8Array(cols * rows), x0 = CX - (cols * s + (cols - 1) * g) / 2, y0 = CY - (rows * s + (rows - 1) * g) / 2;
        /* big 2 x 2 tiles stay accents: about one per 9 cells, none on grids under 3 x 3 or where one would cover over a third
           of the grid (on 3 x 3 a big tile swallows the sheet),
           never two side by side; empty cells (no colour, no piece) stay at or under 30% of the grid whatever the density */
        var n = cols * rows, maxBig = cols >= 3 && rows >= 3 && 4 / n <= 0.34 ? Math.floor(n / 9) : 0, nBig = 0, maxEmpty = Math.floor(n * 0.3), empty = 0;
        var toneB = new Uint8Array(n).fill(9), toneP = new Uint8Array(n).fill(9);
        function nearBig(i, j) {
          for (var b = j - 1; b <= j + 2; b++) for (var a = i - 1; a <= i + 2; a++) {
            if ((a === i - 1 || a === i + 2) && (b === j - 1 || b === j + 2)) continue;
            if (a >= 0 && b >= 0 && a < cols && b < rows && bigAt[b * cols + a]) return true;
          }
          return false;
        }
        function cell(i, j, span) {
          /* three colours on the backdrop, as in a printed Bauhaus sheet: a coloured cell never holds a piece of its own colour */
          var x = x0 + i * (s + g), y = y0 + j * (s + g), size = span * s + (span - 1) * g, back = rnd() < p.backs, bt = Math.floor(rnd() * 3);
          /* colours already drawn on any side: a colour that touches its own colour melts into one flat block */
          var near = {}, a, b;
          function see(a2, b2) { if (a2 >= 0 && b2 >= 0 && a2 < cols && b2 < rows) { near[toneB[b2 * cols + a2]] = 1; near[toneP[b2 * cols + a2]] = 1; } }
          for (b = j; b < j + span; b++) { see(i - 1, b); see(i + span, b); }
          for (a = i; a < i + span; a++) { see(a, j - 1); see(a, j + span); }
          if (back) { for (a = 0; a < 3 && near[(bt + a) % 3]; a++); if (a < 3) bt = (bt + a) % 3; }
          for (b = j; b < j + span; b++) for (a = i; a < i + span; a++) toneB[b * cols + a] = back ? bt : 9;
          var bp = back ? { d: piece('square', x, y, size, 0), tone: bt, back: span, at: j * cols + i } : null;
          if (bp) parts.push(bp);
          grow(x, y); grow(x + size, y + size);
          /* a big tile always holds a piece (never a hole or a flat block) */
          if (rnd() > p.density && span === 1 && (back || empty < maxEmpty)) { if (!back) empty++; return; }
          var t = Math.floor(rnd() * 3), t0;
          for (a = 0; a < 3; a++) { t0 = (t + a) % 3; if (!(back && t0 === bt) && !near[t0]) break; }
          t = a < 3 ? t0 : back && t === bt ? (t + 1) % 3 : t;
          for (b = j; b < j + span; b++) for (a = i; a < i + span; a++) toneP[b * cols + a] = t;
          /* a square on a coloured cell, or a 2 x 2 square, reads as one flat block: take the next piece of the set */
          var k = Math.floor(rnd() * set.length), id = set[k];
          if (id === 'square' && (back || span > 1)) id = set[(k + 1) % set.length];
          var turn = Math.floor(rnd() * 4);
          parts.push({ d: piece(id, x, y, size, turn), tone: t, pid: id, span: span, at: j * cols + i });
          /* Mix fill draws one path per colour, so a coloured cell drawn later would hide its piece: cut the piece out of it */
          if (bp) bp.d += hole(id, x, y, size, turn);
        }
        function hole(id, x, y, sz, turn) {
          /* the piece outline wound against the cell square, so nonzero filling leaves it open */
          var P = PIECES[id] || PIECES.square, pts = [], segs = [];
          function tx(u, v) { var X = u, Y = v; for (var k = 0; k < turn % 4; k++) { var t = X; X = 1 - Y; Y = t; } return [x + X * sz, y + Y * sz]; }
          P.cmds.forEach(function (c) {
            if (c[0] === 'M') pts.push(tx(c[1], c[2]));
            else if (c[0] === 'L' || c[0] === 'A') { pts.push(c[0] === 'L' ? tx(c[1], c[2]) : tx(c[4], c[5])); segs.push(c); }
          });
          var flip = windSame(id), q = flip ? pts.slice().reverse() : pts, d = 'M' + f(q[0][0]) + ' ' + f(q[0][1]);
          for (var k = 1; k < q.length; k++) {
            var c = flip ? segs[segs.length - k] : segs[k - 1];
            d += c[0] === 'L' ? 'L' + f(q[k][0]) + ' ' + f(q[k][1]) : 'A' + f(c[1] * sz) + ' ' + f(c[1] * sz) + ' 0 ' + c[2] + ' ' + (flip ? 1 - c[3] : c[3]) + ' ' + f(q[k][0]) + ' ' + f(q[k][1]);
          }
          return d + 'Z';
        }
        function windSame(id) {
          /* signed area of the unit piece (no grow(): this must not touch the drawing's bounds) */
          function area(k) {
            var d = '', A = 0;
            PIECES[k].cmds.forEach(function (c) { d += c[0] === 'Z' ? 'Z' : c[0] === 'A' ? 'A' + c[1] * 100 + ' ' + c[1] * 100 + ' 0 ' + c[2] + ' ' + c[3] + ' ' + c[4] * 100 + ' ' + c[5] * 100 : c[0] + c[1] * 100 + ' ' + c[2] * 100; });
            parsePath(d, [1, 0, 0, 1, 0, 0], []).forEach(function (P) { for (var q = 0; q < P.length; q++) { var u = P[q], v = P[(q + 1) % P.length]; A += u[0] * v[1] - v[0] * u[1]; } });
            return A;
          }
          return area(PIECES[id] ? id : 'square') * area('square') > 0;
        }
        for (var j = 0; j < rows; j++) for (var i = 0; i < cols; i++) {
          if (used[j * cols + i]) continue;
          if (i < cols - 1 && j < rows - 1 && !used[j * cols + i + 1] && rnd() < p.big && nBig < maxBig && !nearBig(i, j)) {
            used[j * cols + i] = used[j * cols + i + 1] = used[(j + 1) * cols + i] = used[(j + 1) * cols + i + 1] = 1;
            bigAt[j * cols + i] = bigAt[j * cols + i + 1] = bigAt[(j + 1) * cols + i] = bigAt[(j + 1) * cols + i + 1] = 1;
            nBig++;
            cell(i, j, 2);
          } else { used[j * cols + i] = 1; cell(i, j, 1); }
        }
        return { parts: parts, grid: true };
      },
      /* a designer's sheet: most cells filled, a few big tiles, a third of the cells coloured, a pleasing aspect */
      rand: function (R) {
        var cols = R.int(3, 7), rows = clamp(Math.round(cols * R.wpick([[1, 3], [0.75, 3], [1.34, 1.5], [0.6, 1]])), 3, 7);
        return { cols: cols, rows: rows, set: R.wpick([['bauhaus', 3], ['arches', 2], ['soft', 2], ['cuts', 2], ['all', 2]]),
          density: R.num(0.85, 1), big: cols * rows < 12 ? 0 : R.wpick([[0, 1], [0.15, 2], [0.25, 3], [0.35, 2]]), backs: R.num(0.2, 0.5),
          gap: R.wpick([[0, 3], [4, 2], [6, 2], [8, 2], [12, 1]]) };
      },
      /* fails a sheet that reads as empty, as one block, or as one piece repeated */
      check: function (p, G) {
        var n = p.cols * p.rows, cov = {}, pieces = 0, big = 0, ids = {}, types = 0, set = PIECE_SETS[p.set] || PIECE_SETS.bauhaus;
        G.parts.forEach(function (x) {
          cov[x.at] = 1;
          if (x.pid) { pieces++; if (x.span > 1) big++; if (!ids[x.pid]) { ids[x.pid] = 1; types++; } }
        });
        var slots = n - 3 * big, empty = slots - Object.keys(cov).length;
        if (n < 6) return 'too few cells';
        if (big && 4 / n > 0.34) return 'one tile covers most of the frame';
        if (empty / slots > 0.3) return 'mostly empty cells';
        if (pieces < slots * 0.55) return 'too few pieces';
        if (types < Math.min(3, set.length, pieces)) return 'too few kinds of piece';
        return '';
      } },
    { id: 'pieces', name: 'Tile pieces', group: 'Geometry', kind: 'fill', multi: true,
      eq: 'r = cell size; every arc has radius r or r/2',
      note: 'The matching set behind Geometric tiles, one piece repeated or the whole set in turn, up to 100 pieces. Because every curve uses the cell size or half of it, any two pieces placed side by side join cleanly.',
      params: [
        { id: 'piece', label: 'Piece', visual: true, options: [['set', 'The whole set']].concat(Object.keys(PIECES).map(function (k) { return [k, PIECES[k].name]; })), def: 'set' },
        { id: 'count', label: 'How many', min: 1, max: 100, step: 1, def: 12 },
        { id: 'turn', label: 'Turn', options: [[0, '0°'], [1, '90°'], [2, '180°'], [3, '270°'], ['step', 'Step round'], ['shuffle', 'Shuffle']], def: 0 },
        { id: 'colour', label: 'Colours', options: [['cycle', 'In turn'], ['shuffle', 'Shuffled'], ['one', 'One colour']], def: 'cycle' },
        { id: 'gap', label: 'Gap', min: 0, max: 60, step: 2, def: 16 }
      ],
      gen: function (p, rnd) {
        var keys = Object.keys(PIECES), n = p.count, cols = gridCols(n), rows = Math.ceil(n / cols);
        var s = Math.min(900 / (cols + (cols - 1) * p.gap / 160), 900 / (rows + (rows - 1) * p.gap / 160)), g = s * p.gap / 160, parts = [];
        var x0 = CX - (cols * s + (cols - 1) * g) / 2, y0 = CY - (rows * s + (rows - 1) * g) / 2;
        for (var k = 0; k < n; k++) {
          var i = k % cols, j = Math.floor(k / cols), id = p.piece === 'set' ? keys[k % keys.length] : p.piece;
          var turn = p.turn === 'step' ? (i + j) % 4 : p.turn === 'shuffle' ? Math.floor(rnd() * 4) : +p.turn;
          var tone = p.colour === 'one' ? 0 : p.colour === 'shuffle' ? Math.floor(rnd() * 4) : k % 4;
          parts.push({ d: piece(id, x0 + i * (s + g), y0 + j * (s + g), s, turn), tone: tone });
        }
        return { parts: parts };
      },
      /* one big piece is a design of its own (Mix fill then shows one colour on the backdrop) */
      q: { multi: { colours: 2, dominant: 0.9 } },
      /* one big piece, or a repeat that fills its grid, with the gap shrinking as the count grows */
      rand: function (R, style) {
        var count = R.wpick([[1, 3], [4, 1], [6, 1], [9, 2], [12, 2], [16, 2], [20, 1], [25, 2], [36, 2], [49, 1], [64, 1]]);
        var shapes = Object.keys(PIECES).filter(function (k) { return k !== 'square'; });
        /* alone, a square or a triangle is just a flat block cut in half */
        if (count === 1) return { count: 1, piece: R.pick(shapes.filter(function (k) { return k !== 'triangle'; })), turn: R.int(0, 3), colour: 'one', gap: 16 };
        var tight = R.chance(count >= 16 ? 0.4 : 0.15);
        return { count: count, piece: R.wpick([['set', count <= 25 ? 3 : 1]].concat(shapes.map(function (k) { return [k, 1]; }))),
          turn: R.wpick([['step', 3], ['shuffle', tight ? 4 : 2], [0, 1], [1, 1]]),
          colour: style && style.fill === 'palette' ? R.wpick([['cycle', 3], ['shuffle', 3], ['one', 0.5]]) : 'one',
          gap: tight ? 0 : count <= 9 ? R.pick([20, 24, 32]) : count <= 25 ? R.pick([10, 14, 18, 24]) : R.pick([6, 8, 12]) };
      },
      check: function (p, G) {
        /* shuffled colours on a small repeat can land on one colour: keep it a mix */
        if (p.count < 4 || p.colour !== 'shuffle') return '';
        var c = [0, 0, 0, 0]; G.parts.forEach(function (x) { c[x.tone % 4]++; });
        return Math.max.apply(null, c) > G.parts.length * 0.55 ? 'one colour takes over' : '';
      } },
    COOL.length ? { id: 'cool', name: 'Cool shapes', group: 'Geometry', kind: 'fill', multi: true, seeded: true,
      eq: 'one flat shape per cell, repeated on a grid',
      note: 'Flat, single-colour shapes from the open Coolshapes set (Vijay Verma, MIT licence): moons, flowers, wheels, polygons and abstract forms. Use one big, or repeat it as a pattern with turns and colours from the palette.',
      params: [
        { id: 'shape', label: 'Shape', visual: true, options: COOL.map(function (c) { return [c[0], c[1]]; }), def: COOL[0][0] },
        { id: 'count', label: 'How many', min: 1, max: 100, step: 1, def: 1 },
        { id: 'turn', label: 'Turn', options: [[0, '0°'], [1, '90°'], [2, '180°'], [3, '270°'], ['step', 'Step round'], ['shuffle', 'Shuffle']], def: 0 },
        { id: 'colour', label: 'Colours', options: [['one', 'One colour'], ['cycle', 'In turn'], ['shuffle', 'Shuffled']], def: 'one' },
        { id: 'gap', label: 'Gap', min: 0, max: 60, step: 2, def: 12 }
      ],
      gen: function (p, rnd) {
        var item = COOL_BY[p.shape] || COOL[0], n = p.count, cols = gridCols(n), rows = Math.ceil(n / cols);
        var s = Math.min(900 / (cols + (cols - 1) * p.gap / 160), 900 / (rows + (rows - 1) * p.gap / 160)), g = s * p.gap / 160, parts = [];
        var x0 = CX - (cols * s + (cols - 1) * g) / 2, y0 = CY - (rows * s + (rows - 1) * g) / 2;
        var inner = item[3].map(function (q) { return '<path d="' + q[0] + '"' + (q[1] ? ' fill-rule="evenodd"' : '') + '/>'; }).join('');
        for (var k = 0; k < n; k++) {
          var i = k % cols, j = Math.floor(k / cols), x = x0 + i * (s + g), y = y0 + j * (s + g);
          var turn = p.turn === 'step' ? (i + j) % 4 : p.turn === 'shuffle' ? Math.floor(rnd() * 4) : +p.turn;
          var tone = p.colour === 'one' ? 0 : p.colour === 'shuffle' ? Math.floor(rnd() * 4) : k % 4;
          var el = '<svg x="' + f(x) + '" y="' + f(y) + '" width="' + f(s) + '" height="' + f(s) + '" viewBox="' + item[2] + '">' + inner + '</svg>';
          if (turn) el = '<g transform="rotate(' + turn * 90 + ' ' + f(x + s / 2) + ' ' + f(y + s / 2) + ')">' + el + '</g>';
          grow(x, y); grow(x + s, y + s);
          parts.push({ el: el, tone: tone });
        }
        return { parts: parts };
      },
      /* Coolshapes are detailed: small repeats of the fine ones turn to noise, so busy starts a little later than for
         plain fills (at 96 px a 6 x 6 repeat of a flower is already ~0.45 edges and still reads well); one big shape is
         a design of its own */
      q: { edges: [0.006, 0.48], multi: { colours: 2, dominant: 0.86 } },
      rand: function (R, style) {
        var count = R.wpick([[1, 4], [4, 1], [6, 1], [9, 2], [12, 1], [16, 2], [20, 1], [25, 1], [36, 0.5]]);
        if (count === 1) return { count: 1, turn: R.wpick([[0, 3], [1, 1], [2, 1], [3, 1]]), colour: 'one', gap: 12 };
        return { count: count, turn: R.wpick([[0, 3], ['step', 2], ['shuffle', 2], [1, 0.5]]),
          colour: style && style.fill === 'palette' ? R.wpick([['cycle', 3], ['shuffle', 2], ['one', 0.5]]) : 'one',
          gap: count <= 9 ? R.pick([20, 24, 32]) : count <= 20 ? R.pick([14, 18, 24]) : R.pick([10, 14, 18]) };
      },
      check: function (p, G) {
        if (p.count < 4 || p.colour !== 'shuffle') return '';
        var c = [0, 0, 0, 0]; G.parts.forEach(function (x) { c[x.tone % 4]++; });
        return Math.max.apply(null, c) > G.parts.length * 0.55 ? 'one colour takes over' : '';
      } } : null,
    { id: 'squircle', name: 'Superellipse', group: 'Geometry', kind: 'fill',
      eq: '|x/a|ⁿ + |y/b|ⁿ = 1',
      note: 'Gabriel Lamé’s curve (1818). n = 2 is an ellipse, about 4 gives the soft “squircle” of app icons, and large n approaches a rectangle; n below 1 pinches it into a four-pointed star.',
      params: [
        { id: 'n', label: 'Exponent n', min: 0.4, max: 12, step: 0.1, def: 4.5 },
        { id: 'aspect', label: 'Height', min: 0.3, max: 1, step: 0.01, def: 1, fmt: 'pct' },
        { id: 'rotate', label: 'Turn', min: 0, max: 90, step: 1, def: 0, fmt: 'deg' }
      ],
      /* one colour on the backdrop: a diamond has only soft diagonal edges, so there is no colour pair to measure */
      q: { ink: [0.2, 0.985], pairDist: 0 },
      /* drawn as a kind (squircle, ellipse, four-point star, pill, diamond) so height and turn suit the exponent */
      rand: function (R) {
        var a, kind = R.wpick([['squircle', 5], ['ellipse', 2], ['star', 2], ['pill', 2], ['diamond', 1]]);
        if (kind === 'squircle') { a = R.chance(0.65) ? 1 : R.num(0.6, 0.85); return { n: R.num(2.8, 6), aspect: a, rotate: a === 1 ? R.wpick([[0, 5], [45, 1]]) : R.pick([0, 0, 90]) }; }
        if (kind === 'ellipse') return { n: 2, aspect: R.num(0.5, 0.8), rotate: R.pick([0, 0, 90, 30, 45, 60]) };
        if (kind === 'star') return { n: R.num(0.55, 0.85), aspect: R.chance(0.7) ? 1 : R.num(0.7, 0.9), rotate: R.pick([0, 45, 45]) };
        if (kind === 'pill') return { n: R.num(2.4, 3.6), aspect: R.num(0.4, 0.6), rotate: R.pick([0, 0, 90]) };
        return { n: R.num(1, 1.6), aspect: R.chance(0.5) ? 1 : R.num(0.6, 0.85), rotate: R.pick([0, 0, 90]) };
      },
      check: function (p) {
        if (p.n < 0.6 && p.aspect < 0.6) return 'pinched too thin';
        if (p.n > 9) return 'almost a plain box';
        if (p.aspect < 0.98 && p.rotate % 15 !== 0) return 'turned to an odd angle';
        if (p.aspect < 0.95 && p.n > 2.2 && p.rotate % 90 !== 0) return 'tilted box';
        return '';
      },
      gen: function (p) {
        var pts = [];
        for (var i = 0; i < 360; i++) {
          var t = TAU * i / 360, c = Math.cos(t), s = Math.sin(t);
          pts.push([CX + R * Math.sign(c) * Math.pow(Math.abs(c), 2 / p.n), CY + R * p.aspect * Math.sign(s) * Math.pow(Math.abs(s), 2 / p.n)]);
        }
        return { parts: [{ d: poly(simplify(rot(pts, p.rotate), 0.25), true) }] };
      } },
    { id: 'superformula', name: 'Superformula', group: 'Geometry', kind: 'fill',
      eq: 'r(φ) = ( |cos(mφ/4)|^n₂ + |sin(mφ/4)|^n₃ )^(−1/n₁)',
      note: 'Johan Gielis’s generalisation of the superellipse (2003). m sets the symmetry, n₁ the overall puffiness and n₂, n₃ how sharp the lobes are: starfish, shells, flowers and soft polygons all come from one line.',
      params: [
        { id: 'm', label: 'Symmetry m', min: 0, max: 24, step: 1, def: 6 },
        { id: 'n1', label: 'n₁', min: 0.1, max: 20, step: 0.1, def: 1.2 },
        { id: 'n2', label: 'n₂', min: 0.1, max: 20, step: 0.1, def: 1.7 },
        { id: 'n3', label: 'n₃', min: 0.1, max: 20, step: 0.1, def: 1.7 }
      ],
      q: { pairDist: 0 },
      /* With n2 = n3 = n the radius swings between 1 and 2^((n/2 - 1) / n1): below n = 2 that is the valley depth,
         above it the corner reach. Each kind picks that ratio first and solves n1 from it, so nothing blows up. */
      rand: function (R) {
        var kind = R.wpick([['starfish', 3], ['scallop', 3], ['poly', 3], ['flower', 3], ['mixed', 2]]), m, n1, n2, n3;
        if (kind === 'starfish') { m = R.int(4, 8); n2 = R.num(0.3, 1); n1 = (1 - n2 / 2) / (Math.log(1 / R.num(0.42, 0.62)) / Math.LN2); n3 = n2; }
        else if (kind === 'scallop') { m = R.int(6, 16); n2 = R.num(0.5, 1.4); n1 = (1 - n2 / 2) / (Math.log(1 / R.num(0.72, 0.9)) / Math.LN2); n3 = n2; }
        else if (kind === 'poly') { m = R.wpick([[3, 1], [4, 1], [5, 3], [6, 3], [7, 1], [8, 2]]); n2 = R.num(4, 12); n1 = (n2 / 2 - 1) / (Math.log(R.num(1.12, 1.45)) / Math.LN2); n3 = n2; }
        else if (kind === 'flower') { m = R.int(5, 12); n2 = R.num(5, 14); n1 = (n2 / 2 - 1) / (Math.log(R.num(1.5, m <= 6 ? 2.8 : 2.2)) / Math.LN2); n3 = n2; }
        else { m = 2 * R.int(3, 6); n2 = R.num(3, 10); n3 = n2 * R.pick([0.5, 0.6, 1.6, 2]); n1 = (Math.max(n2, n3) / 2 - 1) / (Math.log(R.num(1.3, 1.9)) / Math.LN2); }
        return { m: m, n1: Math.max(0.2, Math.min(20, n1)), n2: n2, n3: Math.min(20, n3) };
      },
      check: function (p) {
        var N = 720, hi = 0, lo = Infinity, sum = 0, cl = 0, rs = [], i, r, t, a;
        for (i = 0; i < N; i++) {
          t = Math.PI * 4 * i / N; a = Math.pow(Math.abs(Math.cos(p.m * t / 4)), p.n2) + Math.pow(Math.abs(Math.sin(p.m * t / 4)), p.n3);
          r = Math.pow(a, -1 / p.n1); if (!(r < 50)) { r = 50; cl++; }
          rs.push(r); if (r > hi) hi = r; if (r < lo) lo = r;
        }
        for (i = 0; i < N; i++) sum += rs[i] * rs[i];
        var fill = sum / N / (hi * hi); /* share of the bounding circle the shape covers */
        if (cl) return 'spikes run off the page';
        if (lo / hi > 0.93) return 'almost a plain circle';
        if (fill < 0.28) return 'arms too thin';
        if (p.m >= 10 && fill < 0.4) return 'spikes too fine';
        return '';
      },
      gen: function (p) {
        /* odd m with n2 != n3 only closes after two turns; one turn would leave a step at the seam */
        var two = p.m % 2 === 1 && p.n2 !== p.n3;
        var pts = polar(function (t) { var a = Math.pow(Math.abs(Math.cos(p.m * t / 4)), p.n2) + Math.pow(Math.abs(Math.sin(p.m * t / 4)), p.n3); return Math.min(Math.pow(a, -1 / p.n1), 50); }, two ? 1800 : 900, two ? 2 : 1);
        return { parts: [{ d: poly(simplify(fit(pts, 2 * R), 0.25), true) }] };
      } },
    { id: 'star', name: 'Stars and polygons', group: 'Geometry', kind: 'fill',
      eq: 'vertexₖ = (r_k cos(kπ/n + τ), r_k sin(kπ/n + τ)), r alternates 1, inner',
      note: 'Points alternate between an outer and an inner circle. Inner = 100% gives a regular polygon; corner rounding cuts every corner with a curve, and twist turns the inner points for a spun, pinwheel look.',
      params: [
        { id: 'points', label: 'Points', min: 3, max: 32, step: 1, def: 5 },
        { id: 'inner', label: 'Inner radius', min: 0.1, max: 1, step: 0.01, def: 0.48, fmt: 'pct' },
        { id: 'round', label: 'Corner rounding', min: 0, max: 1, step: 0.01, def: 0.25, fmt: 'pct' },
        /* past half a step between points the edges would cross, so the slider ends there (lim): with 12 points it runs to 15,
           where it used to run to 40 and do nothing after 15 */
        { id: 'twist', label: 'Twist', min: -40, max: 40, step: 1, def: 0, fmt: 'deg', lim: function (p) { var m = Math.max(1, Math.min(40, Math.floor(180 / (p.points || 5)))); return [-m, m]; } }
      ],
      q: { pairDist: 0 },
      /* drawn as a kind: the inner radius that suits 5 points makes 24 points a hairy urchin, so each kind couples them */
      rand: function (R) {
        var kind = R.wpick([['star', 4], ['polygon', 2], ['burst', 3], ['sparkle', 1], ['pinwheel', 2], ['soft', 2]]), n, tw;
        if (kind === 'star') { n = R.int(5, 8); return { points: n, inner: R.num(0.38, 0.58) + (n - 5) * 0.03, round: R.wpick([[0, 2], [R.num(0.1, 0.4), 3]]), twist: 0 }; }
        if (kind === 'polygon') return { points: R.int(3, 10), inner: 1, round: R.wpick([[0, 1], [R.num(0.15, 0.6), 2]]), twist: 0 };
        if (kind === 'burst') { n = R.int(12, 28); return { points: n, inner: R.num(1 - 3.4 / n, Math.min(0.92, 1 - 1.6 / n)), round: R.wpick([[0, 2], [R.num(0.15, 0.5), 2], [1, 1]]), twist: 0 }; }
        if (kind === 'sparkle') return { points: 4, inner: R.num(0.28, 0.42), round: R.num(0, 0.15), twist: 0 };
        if (kind === 'pinwheel') { n = R.int(5, 10); tw = Math.round(180 / n * R.num(0.55, 0.95)) * (R.chance(0.5) ? 1 : -1); return { points: n, inner: R.num(0.42, 0.62), round: R.num(0, 0.3), twist: tw }; }
        n = R.int(5, 10); return { points: n, inner: R.num(0.55, 0.75), round: R.num(0.8, 1), twist: 0 };
      },
      check: function (p) {
        var n = p.points, tw, a, b, tip;
        if (p.inner >= 0.999) return '';
        tw = clamp(p.twist, -180 / n, 180 / n) * Math.PI / 180;
        /* the angle at an outer point between the edges to its two inner neighbours */
        a = Math.atan2(p.inner * Math.sin(Math.PI / n + tw), p.inner * Math.cos(Math.PI / n + tw) - 1);
        b = Math.atan2(p.inner * Math.sin(-Math.PI / n + tw), p.inner * Math.cos(-Math.PI / n + tw) - 1);
        tip = Math.abs(a - b); if (tip > Math.PI) tip = 2 * Math.PI - tip;
        tip = tip * 180 / Math.PI;
        if (tip < (n > 9 ? 26 : 22) * (p.round > 0.6 ? 0.75 : 1)) return 'spikes too thin';
        if (p.inner > 0.93 && n > 6) return 'points barely show';
        return '';
      },
      gen: function (p) {
        var pts = [], n = p.points, tw = clamp(p.twist, -180 / n, 180 / n) * Math.PI / 180; /* past half a step the edges cross */
        for (var i = 0; i < n * 2; i++) {
          var r = i % 2 ? R * p.inner : R, t = -Math.PI / 2 + Math.PI * i / n + (i % 2 ? tw : 0);
          if (p.inner >= 0.999 && i % 2) continue;
          pts.push([CX + Math.cos(t) * r, CY + Math.sin(t) * r]);
        }
        return { parts: [{ d: rounded(pts, p.round) }] };
      } },
    { id: 'gear', name: 'Gears', group: 'Geometry', kind: 'fill', rule: 'evenodd',
      eq: 'r(θ) = r₀ + h · tooth(nθ/2π), hole radius h₀',
      note: 'A ring of trapezoid teeth around a disc. Tooth width is the share of each step the tooth covers; the hole is cut with the even-odd rule, so the gear stays one clean path.',
      params: [
        { id: 'teeth', label: 'Teeth', min: 5, max: 60, step: 1, def: 14 },
        { id: 'depth', label: 'Tooth depth', min: 0.04, max: 0.35, step: 0.01, def: 0.14, fmt: 'pct' },
        { id: 'width', label: 'Tooth width', min: 0.25, max: 0.75, step: 0.01, def: 0.5, fmt: 'pct' },
        { id: 'hole', label: 'Hole', min: 0, max: 0.6, step: 0.01, def: 0.26, fmt: 'pct' },
        { id: 'round', label: 'Softness', min: 0, max: 1, step: 0.01, def: 0.3, fmt: 'pct' }
      ],
      q: { pairDist: 0 },
      /* tooth depth follows the pitch (fine teeth are shallow), and the hole always leaves a solid ring */
      rand: function (R) {
        var teeth = R.wpick([[R.int(6, 12), 3], [R.int(12, 24), 4], [R.int(24, 44), 2]]), pitch = 2 * Math.PI / teeth;
        var depth = Math.max(0.05, Math.min(0.3, pitch * R.num(0.3, 0.62)));
        var hole = R.chance(0.12) ? 0 : R.num(0.16, Math.max(0.2, Math.min(0.56, 1 - depth - 0.24)));
        return { teeth: teeth, depth: depth, width: R.num(0.4, 0.6), hole: hole, round: R.wpick([[0, 1], [R.num(0.1, 0.5), 3], [R.num(0.5, 1), 1]]) };
      },
      check: function (p) {
        var k = p.depth / (2 * Math.PI / p.teeth); /* tooth depth against tooth pitch */
        if (k > 0.8) return 'teeth too long and thin';
        if (k < 0.14) return 'teeth too shallow';
        if (p.hole > 0.01 && 1 - p.depth - p.hole < 0.16) return 'ring too thin';
        if (p.hole > 0.01 && p.hole < 0.1) return 'hole too small';
        if (p.width < 0.3 || p.width > 0.7) return 'teeth too pointed or too tight';
        return '';
      },
      gen: function (p) {
        var n = p.teeth, ro = R, ri = R * (1 - p.depth), pts = [], step = TAU / n, w = p.width * step, slope = step * 0.12;
        for (var i = 0; i < n; i++) {
          var a = i * step - Math.PI / 2;
          [[a - w / 2 - slope, ri], [a - w / 2 + slope, ro], [a + w / 2 - slope, ro], [a + w / 2 + slope, ri]].forEach(function (q) { pts.push([CX + Math.cos(q[0]) * q[1], CY + Math.sin(q[0]) * q[1]]); });
        }
        var d = rounded(pts, p.round * 0.6);
        if (p.hole > 0.01) d += circle(CX, CY, R * p.hole);
        return { parts: [{ d: d }] };
      } },
    { id: 'flower', name: 'Flowers and petals', group: 'Nature', kind: 'fill', multi: true,
      eq: 'r(θ) = 1 − d + d · |cos(nθ/2)|^(1/s)',
      note: 'A circle pushed out into n petals. Depth d is how far the petals reach, softness s how round their tips are. Extra layers sit half a petal round and smaller, like the rows of a real bloom.',
      params: [
        { id: 'petals', label: 'Petals', min: 3, max: 24, step: 1, def: 6 },
        { id: 'depth', label: 'Petal depth', min: 0.1, max: 1, step: 0.01, def: 0.6, fmt: 'pct' },
        { id: 'soft', label: 'Softness', min: 0.3, max: 4, step: 0.05, def: 1.3 },
        { id: 'layers', label: 'Layers', min: 1, max: 4, step: 1, def: 2 },
        { id: 'centre', label: 'Centre', min: 0, max: 0.45, step: 0.01, def: 0.16, fmt: 'pct' }
      ],
      q: { multi: { colours: 2 } }, /* one row of petals with a small centre is still a good flower */
      /* more petals take a shallower depth; the centre is sized from the innermost row so it never swallows it */
      rand: function (R, st) {
        var mix = st && st.fill === 'palette';
        var n = R.wpick([[R.int(4, 6), 3], [R.int(7, 10), 4], [R.int(11, 16), 2]]);
        var depth = R.num(Math.max(0.2, 1.6 / n), Math.min(0.9, 2.2 / n + 0.42));
        var soft = R.wpick([[R.num(0.6, 1), 2], [R.num(1, 1.8), 4], [R.num(1.8, 3), 2]]);
        var layers = mix ? R.wpick([[1, 2], [2, 5], [3, 3], [4, 1]]) : 1; /* in one colour the inner rows cannot be seen */
        var kin = Math.pow(0.68, layers - 1);
        var centre = !mix || R.chance(0.15) ? 0 : Math.max(0.06, R.num(0.3, 0.62) * kin * (1 - depth * 0.5));
        return { petals: n, depth: depth, soft: soft, layers: layers, centre: Math.min(0.45, centre) };
      },
      check: function (p) {
        if (p.petals * p.depth > 14) return 'petals too thin';
        if (p.petals * p.depth < 1) return 'petals barely show';
        if (p.centre > 0.92 * Math.pow(0.68, p.layers - 1)) return 'centre hides the petals';
        return '';
      },
      gen: function (p) {
        var parts = [];
        for (var L = 0; L < p.layers; L++) {
          var k = Math.pow(0.68, L), off = L % 2 ? Math.PI / p.petals : 0;
          var pts = polar(function (t) { return (1 - p.depth + p.depth * Math.pow(Math.abs(Math.cos(p.petals * (t + off) / 2)), 1 / p.soft)) * R * k; }, 720)
            .map(function (q) { return [CX + q[0], CY + q[1]]; });
          parts.push({ d: poly(simplify(pts, 0.25), true), tone: L });
        }
        if (p.centre > 0.01) parts.push({ d: circle(CX, CY, R * p.centre), tone: p.layers });
        return { parts: parts };
      } },
    { id: 'rose', name: 'Rose curves', group: 'Curves', kind: 'fill', rule: 'evenodd',
      eq: 'r = cos(kθ), k = n/d',
      note: 'Guido Grandi’s rhodonea (1723). With whole k the rose has k petals when k is odd and 2k when even; fractions such as 5/3 weave overlapping petals that the even-odd fill turns into lace.',
      params: [
        { id: 'n', label: 'n', min: 1, max: 12, step: 1, def: 5 },
        { id: 'd', label: 'd', min: 1, max: 9, step: 1, def: 3 },
        { id: 'offset', label: 'Fullness', min: 0, max: 1, step: 0.01, def: 0, fmt: 'pct' }
      ],
      q: { ink: [0.22, 0.985], edges: [0.006, 0.225], pairDist: 0 },
      /* readable n/d pairs only (mostly whole k, then halves and thirds); fullness mainly on whole k, where it stays symmetric */
      rand: function (R) {
        var nd = R.wpick([[[R.wpick([[2, 2], [3, 3], [4, 3], [5, 3], [6, 2], [7, 1], [8, 1]]), 1], 6], [[R.pick([1, 3, 5, 7]), 2], 3], [[R.pick([2, 4, 5, 7, 8]), 3], 3], [[R.pick([1, 3, 5, 7]), 4], 1], [[R.pick([2, 3, 4, 6]), 5], 1]]);
        var off = nd[1] === 1 ? R.wpick([[0, 4], [nd[0] % 2 && nd[0] > 3 ? 0 : R.num(0.1, 0.45), 3], [R.num(0.6, 1), 2]]) : nd[0] === 1 ? 0 : R.wpick([[0, 4], [R.num(0.15, 0.6), 1]]);
        return { n: nd[0], d: nd[1], offset: off };
      },
      check: function (p) {
        var g = gcd(p.n, p.d), n = p.n / g, d = p.d / g;
        if (n === 1 && d === 1) return p.offset < 0.2 ? 'plain circle' : 'lopsided';
        if (n === 1 && (d % 2 || p.offset > 0.05)) return 'lopsided';
        if (n + d > 13 || (d > 5 && n > 5)) return 'too dense to read';
        return '';
      },
      gen: function (p) {
        var g = gcd(p.n, p.d), n = p.n / g, d = p.d / g, k = n / d, turns = (n * d) % 2 && !(p.offset > 0) ? d / 2 : d; /* the half-period shortcut only holds without an offset */
        var pts = polar(function (t) { return (Math.cos(k * t) + p.offset) / (1 + p.offset); }, Math.min(4000, 400 * Math.ceil(turns * 2)), turns);
        return { parts: [{ d: poly(simplify(fit(pts, 2 * R), 0.2), true) }] };
      } },
    { id: 'lissajous', name: 'Lissajous', group: 'Curves', kind: 'line',
      eq: 'x = sin(a·t + δ), y = sin(b·t)',
      note: 'The figures Jules Lissajous drew with light and tuning forks (1857): two perpendicular vibrations. The ratio a : b decides the knot; the phase δ opens or closes it.',
      params: [
        { id: 'a', label: 'a', min: 1, max: 13, step: 1, def: 3 },
        { id: 'b', label: 'b', min: 1, max: 13, step: 1, def: 4 },
        { id: 'phase', label: 'Phase δ', min: 0, max: 180, step: 1, def: 90, fmt: 'deg' }
      ],
      /* Coprime a : b only (4 : 2 just redraws 2 : 1, a = b is an ellipse), not too lopsided (1 : 9 is a zigzag), and
         as many crossings as the line width leaves room for. The curve folds onto itself (an open arc drawn twice) when
         δ = jπ/2b with j of the parity of b − a, so the phase is drawn around the midpoints between those. */
      rand: function (H, style) {
        var sw = clamp(+(style && style.sw) || 4, 1, 16), hi = sw >= 10 ? 5 : sw >= 6 ? 7 : sw < 2.5 ? 11 : 9;
        var lo = Math.min(hi + 2, Math.max(3, Math.ceil(26 / sw))), pairs = [], a, b;
        for (a = 1; a <= hi; a++) for (b = 1; b <= hi; b++) if (a !== b && gcd(a, b) === 1 && a + b >= lo && Math.min(a, b) * 3 >= Math.max(a, b)) pairs.push([[a, b], Math.abs(a - b) === 1 ? 2 : 1]);
        var ab = H.wpick(pairs), j = Math.abs(ab[1] - ab[0]) % 2;
        return { a: ab[0], b: ab[1], phase: Math.round(90 / ab[1] * (j + 1 + 2 * H.int(0, ab[1] - 1) + H.num(-0.45, 0.45))) % 180 };
      },
      gen: function (p) {
        var pts = [], N = 1600, dl = p.phase * Math.PI / 180;
        for (var i = 0; i < N; i++) { var t = TAU * i / N; pts.push([CX + R * Math.sin(p.a * t + dl), CY + R * Math.sin(p.b * t)]); }
        return { parts: [{ d: poly(simplify(pts, 0.2), true) }] };
      } },
    { id: 'harmonograph', name: 'Harmonograph', group: 'Physics', kind: 'line', seeded: true,
      eq: 'x = Σ Aᵢ sin(fᵢt + pᵢ) e^(−dt), same for y',
      note: 'A Victorian drawing machine: two swinging pendulums move the pen, a third the paper. Friction (d) makes every loop a little smaller, so the drawing spirals inward. Near-whole frequency ratios give the classic rosettes.',
      params: [
        { id: 'ratio', label: 'Frequency ratio', options: [['1:1', '1 : 1'], ['2:1', '2 : 1'], ['3:2', '3 : 2'], ['4:3', '4 : 3'], ['3:1', '3 : 1'], ['5:4', '5 : 4']], def: '3:2' },
        { id: 'detune', label: 'Detune', min: 0, max: 0.03, step: 0.0005, def: 0.006 },
        { id: 'damping', label: 'Friction', min: 0.0005, max: 0.02, step: 0.0005, def: 0.004 },
        { id: 'phase', label: 'Phase', min: 0, max: 180, step: 1, def: 60, fmt: 'deg' }
      ],
      /* Each pass of the figure sits about 2500 x friction inside the last (frame units), so friction follows the line
         width: less and the loops run into a solid, much more and only a scribble is left. Fast ratios also need enough
         friction to die down inside the 250 cycle cap. Detune is set by how far the figure drifts over its whole life. */
      rand: function (H, style) {
        var sw = clamp(+(style && style.sw) || 4, 1, 16), ratio = H.wpick([['3:2', 3], ['2:1', 2], ['4:3', 2], ['3:1', 2], ['5:4', 2], ['1:1', 0.6]]);
        var lo = clamp(Math.max(sw * 0.0015, +ratio.split(':')[0] * 0.0012), 0.002, 0.016), d = H.num(lo, Math.min(0.02, lo * 2.2));
        return { ratio: ratio, damping: d, detune: Math.min(0.03, H.num(1.2, 6) * d / 3), phase: H.int(20, 160) };
      },
      gen: function (p, rnd) {
        /* run until friction has taken most of the swing, but never past ~250 cycles: ~28 points a cycle keeps the curve smooth and the file small */
        var r = p.ratio.split(':'), f1 = +r[0], f2 = +r[1], ph = p.phase * Math.PI / 180, p2 = rnd() * TAU, p3 = rnd() * TAU, pts = [], fm = Math.max(f1, f2) + p.detune;
        var T = Math.min(3 / p.damping, 250 * TAU / fm), N = Math.round(clamp(fm * T / TAU * 28, 1500, 7500));
        for (var i = 0; i < N; i++) {
          var t = T * i / N, e = Math.exp(-p.damping * t);
          pts.push([(Math.sin(f1 * t + ph) + 0.5 * Math.sin((f2 + p.detune) * t + p2)) * e, (Math.sin((f2) * t) + 0.5 * Math.sin((f1 + p.detune) * t + p3)) * e]);
        }
        return { parts: [{ d: poly(simplify(fit(pts, 2 * R), 0.35), false) }] };
      } },
    { id: 'spiro', name: 'Spirograph', group: 'Curves', kind: 'line',
      eq: 'x = (R ∓ r)cos t ± p·cos((R ∓ r)t/r)',
      note: 'A wheel of r teeth rolling inside (hypotrochoid) or outside (epitrochoid) a ring of R teeth, with the pen p from its centre. The pattern closes after r / gcd(R, r) turns, so the tooth counts set how many loops you get.',
      params: [
        { id: 'ring', label: 'Ring teeth R', min: 24, max: 150, step: 1, def: 96 },
        { id: 'wheel', label: 'Wheel teeth r', min: 6, max: 90, step: 1, def: 52 },
        { id: 'pen', label: 'Pen distance', min: 0.1, max: 1.6, step: 0.01, def: 0.8, fmt: 'pct' },
        { id: 'mode', label: 'Rolls', options: [['in', 'Inside'], ['out', 'Outside']], def: 'in' }
      ],
      /* Drawn from the reduced ratio: M = r / gcd turns round the ring (the amount of line, so it follows the line width)
         and N = R / gcd lobes, coprime. The wheel stays between a fifth and four fifths of the ring (a wheel nearly as big
         as the ring only draws a wobbly circle), and the pen is far enough out for the band to be a third of the figure. */
      rand: function (H, style) {
        var sw = clamp(+(style && style.sw) || 4, 1, 16), out = H.chance(0.3), lo = Math.max(3, Math.ceil(24 / sw)), M = H.int(lo, clamp(Math.round(150 / sw), lo + 2, 40));
        var nlo = Math.ceil(M / (out ? 0.65 : 0.8)), nhi = Math.min(150, Math.floor(M / 0.22), Math.max(nlo + 4, Math.floor(800 / sw))), N = 2 * M + 1, t, c;
        for (t = 0; t < 40; t++) { c = H.int(nlo, nhi); if (gcd(c, M) === 1) { N = c; break; } }
        var g = Math.max(1, Math.ceil(24 / N), Math.ceil(6 / M)), rho = M / N, plo = Math.max(0.45, 0.22 * (out ? 1 + rho : 1 - rho) / rho);
        return { ring: N * g, wheel: M * g, pen: Math.min(1.6, H.num(plo, Math.max(plo + 0.2, out ? 1.2 : 1.3))), mode: out ? 'out' : 'in' };
      },
      gen: function (p) {
        var Rr = p.ring, r = Math.min(p.wheel, p.mode === 'in' ? Rr - 1 : 999), d = p.pen * r, turns = r / gcd(Rr, r), N = Math.min(9000, Math.max(800, 260 * turns)), pts = [], sgn = p.mode === 'in' ? 1 : -1;
        for (var i = 0; i < N; i++) {
          var t = TAU * turns * i / N, k = (Rr - sgn * r) / r;
          pts.push([(Rr - sgn * r) * Math.cos(t) + sgn * d * Math.cos(k * t), (Rr - sgn * r) * Math.sin(t) - d * Math.sin(k * t)]);
        }
        return { parts: [{ d: poly(simplify(fit(pts, 2 * R), 0.25), true) }] };
      } },
    { id: 'spiral', name: 'Spirals', group: 'Nature', kind: 'line',
      eq: 'golden r = φ^(2θ/π) · Archimedes r = aθ · Fermat r = a√θ',
      note: 'Three growth laws. The golden spiral widens by φ ≈ 1.618 every quarter turn, as in shells; Archimedes’ keeps an even gap, like a rolled ribbon; Fermat’s has two arms closing on the centre, the sunflower’s spiral.',
      params: [
        { id: 'type', label: 'Kind', options: [['golden', 'Golden'], ['arch', 'Archimedean'], ['fermat', 'Fermat']], def: 'golden' },
        { id: 'turns', label: 'Turns', min: 1, max: 14, step: 0.25, def: 3.5 },
        { id: 'arms', label: 'Arms', min: 1, max: 8, step: 1, def: 1 },
        { id: 'twist', label: 'Turn', min: 0, max: 360, step: 1, def: 0, fmt: 'deg' }
      ],
      /* Turns x arms is the number of windings across the radius, so it is drawn against the line width: Archimedes'
         gap is 400 / (turns x arms), Fermat's outer gap 100 / (turns x arms). A golden spiral grows 6.9 times a turn, so
         past three or four turns the extra ones are a dot in the middle: it gets few turns and more arms instead. */
      rand: function (H, style) {
        var sw = clamp(+(style && style.sw) || 4, 1, 16), type = H.pick(['golden', 'arch', 'fermat']), arms, turns, hi, prod;
        if (type === 'golden') {
          arms = H.wpick(sw >= 10 ? [[1, 3], [2, 2], [3, 1]] : sw < 3 ? [[3, 1], [4, 2], [5, 2], [6, 2], [8, 1]] : sw < 6 ? [[2, 1], [3, 2], [4, 2], [5, 1], [6, 1]] : [[1, 2], [2, 2], [3, 2], [4, 1]]);
          turns = H.num(2, 3.75);
        } else {
          hi = type === 'arch' ? clamp(90 / sw, 4, 32) : clamp(50 / sw, 3, 24);
          prod = H.num(type === 'arch' ? clamp(20 / sw, 3, hi - 1) : clamp(12 / sw, 2, hi - 1), hi);
          arms = H.int(1, clamp(Math.floor(prod / 1.5), 1, 4));
          turns = clamp(prod / arms, 1.5, 14);
        }
        return { type: type, arms: arms, turns: Math.round(turns * 4) / 4, twist: H.int(0, 359) };
      },
      gen: function (p) {
        var lines = [], end = TAU * p.turns, N = Math.round(220 * p.turns);
        for (var a = 0; a < p.arms; a++) {
          var off = TAU * a / p.arms + p.twist * Math.PI / 180;
          [1, -1].forEach(function (side) {
            if (side < 0 && p.type !== 'fermat') return;
            var pts = [];
            for (var i = 0; i <= N; i++) {
              var t = end * i / N, r = p.type === 'golden' ? Math.pow(PHI, 2 * t / Math.PI) : p.type === 'arch' ? t : Math.sqrt(t);
              pts.push([side * r * Math.cos(t + off), side * r * Math.sin(t + off)]);
            }
            lines.push(pts);
          });
        }
        return { parts: fitMany(lines, 2 * R).map(function (l, k) { return { d: poly(simplify(l, 0.2), false), tone: k }; }) };
      } },
    { id: 'phyllotaxis', name: 'Phyllotaxis', group: 'Nature', kind: 'fill', multi: true,
      eq: 'θₖ = k · 137.508°, rₖ = c√k',
      note: 'Helmut Vogel’s sunflower model (1979). Each new seed turns by the golden angle and sits a little further out, so seeds never line up and the head packs evenly. Nudge the angle by a tenth of a degree and spokes appear.',
      params: [
        { id: 'count', label: 'Seeds', min: 20, max: 1400, step: 10, def: 420 },
        { id: 'angle', label: 'Divergence angle', min: 130, max: 145, step: 0.01, def: 137.51, fmt: 'deg' },
        { id: 'size', label: 'Seed size', min: 0.2, max: 1.6, step: 0.01, def: 0.85, fmt: 'pct' },
        { id: 'growth', label: 'Grow outward', min: 0, max: 1, step: 0.01, def: 0.55, fmt: 'pct' },
        { id: 'bands', label: 'Colour bands', options: [['spiral', 'Along spirals'], ['rings', 'In rings'], ['one', 'One colour']], def: 'spiral' }
      ],
      /* dots on a backdrop: the gaps are the backdrop, so it may take most of the frame; dots are small, so their
         anti-aliased rims sit close to the backdrop colour (lower pairDist), and many dots make many edges */
      q: { ink: [0.1, 0.8], edges: [0.006, 0.5], pairDist: 15, multi: { dominant: 0.9, colours: 3 } },
      /* dot diameter is size / (2 sqrt(count)) of the head: below ~1.1% it is dust; the outer dots are
         size x (1 + 0.6 growth) wide against a spacing of about 1.9, so past ~1.8 they run into a blob */
      check: function (p) { return p.size / (2 * Math.sqrt(p.count)) < 0.011 ? 'dots too fine' : p.size * (1 + 0.6 * p.growth) > 1.8 ? 'dots run together' : ''; },
      rand: function (R, st) {
        var N = R.wpick([[R.int(15, 30) * 10, 2], [R.int(30, 65) * 10, 5], [R.int(65, 90) * 10, 2]]), g = R.num(0.15, 0.8);
        var lo = Math.max(0.78, 0.028 * Math.sqrt(N)), hi = Math.max(lo, Math.min(1.3, 1.6 / (1 + 0.6 * g)));
        /* far-off angles only read as rings or arms on a dense head; on a sparse one they look like scatter */
        var angle = R.wpick([[R.num(137.48, 137.53), 6], [R.chance(0.5) ? R.num(137.05, 137.4) : R.num(137.62, 138), 3], [R.num(132, 143), N >= 500 ? 1 : 0]]);
        /* many dots in four colours along the spirals turn to confetti: dense heads colour in rings; a few dots in
           rings leave the inner colours too small to count */
        var bands = st.fill !== 'palette' ? R.pick(['spiral', 'rings', 'one']) : N > 650 ? R.wpick([['rings', 3], ['spiral', 1]]) : N < 300 ? 'spiral' : R.wpick([['spiral', 5], ['rings', 3]]);
        return { count: N, growth: g, size: R.num(lo, hi), angle: angle, bands: bands };
      },
      gen: function (p) {
        var N = p.count, c = R / Math.sqrt(N), a = p.angle * Math.PI / 180, parts = [];
        for (var k = 1; k <= N; k++) {
          var r = c * Math.sqrt(k), t = k * a, s = c * 0.5 * p.size * (1 - p.growth + p.growth * 1.6 * Math.sqrt(k / N));
          parts.push({ d: circle(CX + r * Math.cos(t), CY + r * Math.sin(t), s), tone: p.bands === 'one' ? 0 : p.bands === 'rings' ? Math.floor(4 * Math.sqrt(k / N) * 1.999) % 4 : (k % 21) % 4 });
        }
        return { parts: parts, merge: true };
      } },
    { id: 'voronoi', name: 'Voronoi cells', group: 'Nature', kind: 'fill', multi: true, seeded: true,
      eq: 'cellᵢ = { x : |x − pᵢ| ≤ |x − pⱼ| for all j }',
      note: 'Every point of the shape belongs to its nearest seed, as in giraffe patches, dragonfly wings and dried mud. Relaxing moves each seed to the middle of its cell (Lloyd’s algorithm) for calmer, rounder cells.',
      params: [
        { id: 'cells', label: 'Cells', min: 3, max: 90, step: 1, def: 22 },
        { id: 'gap', label: 'Gap', min: 0, max: 40, step: 1, def: 12 },
        { id: 'round', label: 'Rounding', min: 0, max: 1, step: 0.01, def: 0.7, fmt: 'pct' },
        { id: 'relax', label: 'Relax', min: 0, max: 6, step: 1, def: 2 },
        { id: 'shape', label: 'Outline', options: SHAPE_OPT, def: 'circle' }
      ],
      /* a square of cells with no gap fills the frame edge to edge: that is a mosaic, not a flood */
      q: { ink: [0.12, 1] },
      /* a cell is about 800 / sqrt(cells) across: keep the gap under a fifth of that so cells stay cells, not dots */
      rand: function (R) {
        var n = R.wpick([[R.int(8, 18), 3], [R.int(18, 40), 5], [R.int(40, 70), 2]]), cw = 800 / Math.sqrt(n);
        return { cells: n, gap: Math.min(40, Math.round(cw * R.num(0.02, 0.2))), round: R.num(0.1, n < 12 ? 0.6 : 0.85), relax: R.int(1, 4), shape: R.pick(['circle', 'square']) };
      },
      gen: function (p, rnd) {
        var pts = [], bound = outline(p.shape, R), guard = 0;
        while (pts.length < p.cells && guard++ < 10000) { var x = CX + (rnd() * 2 - 1) * R, y = CY + (rnd() * 2 - 1) * R; if (inside(p.shape, x, y, R * 0.98)) pts.push([x, y]); }
        function cells(gap) {
          return pts.map(function (P, i) {
            var c = bound;
            for (var j = 0; j < pts.length && c.length; j++) {
              if (i === j) continue;
              var Q = pts[j], nx = Q[0] - P[0], ny = Q[1] - P[1], L = Math.hypot(nx, ny) || 1e-9;
              c = clipHalf(c, nx, ny, (Q[0] * Q[0] + Q[1] * Q[1] - P[0] * P[0] - P[1] * P[1]) / 2 - gap / 2 * L);
            }
            return c;
          });
        }
        for (var it = 0; it < p.relax; it++) pts = cells(0).map(function (c, i) { return c.length > 2 ? centroid(c) : pts[i]; });
        /* colour so touching cells differ: a cell's corner on the bisector of seeds i and j means they share a border;
           each cell takes a random tone its already coloured neighbours do not use (one rnd() per cell, as before) */
        var c0 = cells(0), tones = [];
        pts.forEach(function (P, i) {
          var used = [0, 0, 0, 0];
          for (var j = 0; j < i; j++) {
            var Q = pts[j], nx = Q[0] - P[0], ny = Q[1] - P[1], L = Math.hypot(nx, ny) || 1e-9, cc = (Q[0] * Q[0] + Q[1] * Q[1] - P[0] * P[0] - P[1] * P[1]) / 2;
            for (var v = 0; v < c0[i].length; v++) if (Math.abs(nx * c0[i][v][0] + ny * c0[i][v][1] - cc) < 0.5 * L) { used[tones[j]] = 1; break; }
          }
          var free = [0, 1, 2, 3].filter(function (t) { return !used[t]; }), r = rnd();
          tones.push(free.length ? free[Math.floor(r * free.length)] : Math.floor(r * 4));
        });
        return { parts: cells(p.gap).map(function (c, i) { return c.length > 2 ? { d: rounded(simplify(c, 0.5), p.round), tone: tones[i] } : null; }).filter(Boolean) };
      } },
    { id: 'reaction', name: 'Reaction–diffusion', group: 'Nature', kind: 'fill', rule: 'evenodd', seeded: true, heavy: true,
      eq: '∂v/∂t = D_v∇²v + uv² − (F + k)v',
      note: 'Alan Turing’s idea (1952) of how spots and stripes grow, run here as the Gray–Scott model: two chemicals spread and react on a grid, and the outline of one of them is traced as the shape. Feed and kill rates pick coral, worms, mazes or spots.',
      params: [
        { id: 'pattern', label: 'Pattern', options: [['coral', 'Coral'], ['mitosis', 'Cells'], ['worms', 'Worms'], ['maze', 'Maze'], ['spots', 'Spots']], def: 'coral' },
        { id: 'steps', label: 'Growth', min: 400, max: 3200, step: 100, def: 1800 },
        { id: 'level', label: 'Edge level', min: 0.12, max: 0.4, step: 0.01, def: 0.22 },
        { id: 'shape', label: 'Outline', options: SHAPE_OPT, def: 'circle' }
      ],
      /* spots and cells grow by splitting, so they need more steps to fill the plate, and their peaks are low:
         a high edge level traces only their tips. Coral, maze and worms spread fast and stand a higher level. */
      rand: function (R) {
        var pat = R.wpick([['coral', 3], ['maze', 3], ['worms', 2], ['mitosis', 2], ['spots', 1]]), slow = pat === 'mitosis' || pat === 'spots';
        return { pattern: pat, steps: 100 * (slow ? R.int(22, 28) : R.int(15, 24)), level: slow ? R.num(0.14, 0.21) : R.num(0.15, 0.27), shape: R.pick(['circle', 'square']) };
      },
      gen: function (p, rnd, q) {
        var n = q && q.fast ? 64 : 96, U = new Float32Array(n * n), V = new Float32Array(n * n), U2 = new Float32Array(n * n), V2 = new Float32Array(n * n), FK = RD_PATTERNS[p.pattern] || RD_PATTERNS.coral, F = FK[0], K = FK[1];
        U.fill(1);
        for (var s = 0; s < 10 + Math.floor(rnd() * 8); s++) {
          var cx = Math.floor(n * (0.25 + rnd() * 0.5)), cy = Math.floor(n * (0.25 + rnd() * 0.5)), rr = 2 + Math.floor(rnd() * 3);
          for (var y = -rr; y <= rr; y++) for (var x = -rr; x <= rr; x++) { var id = ((cy + y + n) % n) * n + ((cx + x + n) % n); U[id] = 0.5; V[id] = 0.25 + rnd() * 0.1; }
        }
        var steps = q && q.fast ? Math.round(p.steps * 0.45) : p.steps;
        for (var it = 0; it < steps; it++) {
          for (var j = 0; j < n; j++) {
            var jm = ((j - 1 + n) % n) * n, j0 = j * n, jp = ((j + 1) % n) * n;
            for (var i = 0; i < n; i++) {
              var im = (i - 1 + n) % n, ip = (i + 1) % n, k = j0 + i, u = U[k], v = V[k];
              var lu = 0.2 * (U[j0 + im] + U[j0 + ip] + U[jm + i] + U[jp + i]) + 0.05 * (U[jm + im] + U[jm + ip] + U[jp + im] + U[jp + ip]) - u;
              var lv = 0.2 * (V[j0 + im] + V[j0 + ip] + V[jm + i] + V[jp + i]) + 0.05 * (V[jm + im] + V[jm + ip] + V[jp + im] + V[jp + ip]) - v;
              var uvv = u * v * v;
              U2[k] = u + lu - uvv + F * (1 - u);
              V2[k] = v + 0.5 * lv + uvv - (F + K) * v;
            }
          }
          var t = U; U = U2; U2 = t; t = V; V = V2; V2 = t;
        }
        var G = field(n, function (u, v, i, j) { return V[j * n + i]; }, p.shape);
        return { parts: ringsToParts(contours(G, n, n, p.level, gridMap(n)), 20, 0.6) };
      } },
    { id: 'metaballs', name: 'Metaballs', group: 'Organic', kind: 'fill', seeded: true,
      eq: 'Σ rᵢ² / |x − cᵢ|² = threshold',
      note: 'Each ball spreads a field that fades with distance; where the fields add up past the threshold, the surface is drawn. Balls that come close melt together like drops of mercury.',
      params: [
        { id: 'balls', label: 'Balls', min: 2, max: 16, step: 1, def: 6 },
        { id: 'size', label: 'Ball size', min: 0.3, max: 1.4, step: 0.01, def: 0.8, fmt: 'pct' },
        { id: 'spread', label: 'Spread', min: 0.1, max: 1.2, step: 0.01, def: 0.85, fmt: 'pct' },
        { id: 'goo', label: 'Gooeyness', min: 0.4, max: 1.8, step: 0.01, def: 1, fmt: 'pct' }
      ],
      /* one ball alone draws a disc of radius r·sqrt(goo), r ≈ 0.12 · size; the balls sit about 0.62 · spread out.
         Keep that disc a fixed share of the spread (smaller with more balls), so they touch and melt without
         swallowing each other into one round disc or falling apart into specks */
      check: function (p, G) {
        var s = G.parts[0] && G.parts[0].stat;
        if (!s) return '';
        return s.n === 1 && s.round > 0.9 ? 'one round disc' : s.n >= 3 && s.share < 0.42 ? 'scattered specks' : '';
      },
      rand: function (R) {
        var b = R.int(4, 10), spread = R.num(0.6, 1), goo = R.num(0.8, 1.4), rho = R.num(0.17, 0.3) * Math.pow(6 / b, 0.35) * 0.62 * spread;
        return { balls: b, spread: spread, goo: goo, size: Math.max(0.3, Math.min(1.4, rho / (0.12 * Math.sqrt(goo)))) };
      },
      gen: function (p, rnd) {
        var B = [];
        for (var i = 0; i < p.balls; i++) { var a = rnd() * TAU, d = (0.25 + 0.75 * Math.sqrt(rnd())) * 0.62 * p.spread; B.push([Math.cos(a) * d, Math.sin(a) * d, (0.07 + rnd() * 0.1) * p.size]); }
        var n = 120, G = field(n, function (u, v) { var s = 0; for (var k = 0; k < B.length; k++) { var dx = u - B[k][0], dy = v - B[k][1]; s += B[k][2] * B[k][2] / (dx * dx + dy * dy + 1e-6); } return s; });
        var rings = contours(G, n, n, 1 / p.goo, gridMap(n)), parts = ringsToParts(rings, 10, 0.5);
        /* for the quality check: how many pieces, the biggest one's share of the area, and its roundness (4πA / P²) */
        if (parts.length) {
          var tot = 0, big = 0, bigP = 1;
          rings.forEach(function (r) {
            var a = Math.abs(ringArea(r)); if (a <= 10) return;
            tot += a; if (a > big) { big = a; bigP = 0; for (var i = 0; i < r.length; i++) { var P = r[i], Q = r[(i + 1) % r.length]; bigP += Math.hypot(Q[0] - P[0], Q[1] - P[1]); } }
          });
          parts[0].stat = { n: parts.length, share: big / (tot || 1), round: 4 * Math.PI * big / (bigP * bigP) };
        }
        return { parts: parts };
      } },
    { id: 'blob', name: 'Organic blobs', group: 'Organic', kind: 'fill', multi: true, seeded: true,
      eq: 'r(θ) = 1 + w · noise(θ), drawn through n anchor points',
      note: 'Anchor points at even angles get random distances from the centre, then a smooth Catmull–Rom curve passes through all of them. Fewer points give pebbles, more points and more wobble give splashes.',
      params: [
        { id: 'points', label: 'Anchor points', min: 3, max: 16, step: 1, def: 6 },
        { id: 'wobble', label: 'Wobble', min: 0, max: 0.9, step: 0.01, def: 0.4, fmt: 'pct' },
        { id: 'layers', label: 'Layers', min: 1, max: 5, step: 1, def: 1 },
        { id: 'stretch', label: 'Stretch', min: 0.5, max: 1, step: 0.01, def: 1, fmt: 'pct' }
      ],
      /* inner layers reuse the radii shifted by one anchor and a small turn, so with a big wobble they poke out of the
         outer layer: layered blobs keep the wobble low. In Mix fill one layer is one colour, so draw 2 to 4. */
      rand: function (R, st) {
        var layers = st.fill === 'palette' ? R.int(2, 4) : 1;
        return { points: R.int(5, 11), layers: layers, wobble: layers > 1 ? R.num(0.1, 0.32) : R.num(0.15, 0.5), stretch: R.num(0.65, 1) };
      },
      gen: function (p, rnd) {
        var radii = [];
        for (var i = 0; i < p.points; i++) radii.push(1 - p.wobble * 0.55 + rnd() * p.wobble * 0.55 * 2);
        var parts = [];
        for (var L = 0; L < p.layers; L++) {
          var k = 1 - L * (0.7 / Math.max(1, p.layers)), jit = L ? (rnd() - 0.5) * 0.25 : 0, pts = [];
          for (var j = 0; j < p.points; j++) { var t = TAU * j / p.points - Math.PI / 2 + jit, r = R * k * radii[(j + L) % p.points]; pts.push([CX + Math.cos(t) * r, CY + Math.sin(t) * r * p.stretch]); }
          parts.push({ d: spline(pts), tone: L });
        }
        return { parts: parts };
      } },
    { id: 'topo', name: 'Contour rings', group: 'Organic', kind: 'line', seeded: true, heavy: true,
      eq: 'h(x, y) = Σ 2⁻ᵒ noise(2ᵒx, 2ᵒy), drawn at levels h = c₁ … cₙ',
      note: 'A made-up landscape from layered noise, cut at even heights like the contour lines of a map. More rings means smaller steps in height; scale zooms the terrain in or out.',
      params: [
        { id: 'levels', label: 'Rings', min: 3, max: 28, step: 1, def: 12 },
        { id: 'scale', label: 'Terrain scale', min: 0.5, max: 4, step: 0.05, def: 1.5 },
        { id: 'detail', label: 'Detail', min: 1, max: 5, step: 1, def: 3 },
        { id: 'shape', label: 'Outline', options: SHAPE_OPT.concat([['island', 'Island']]), def: 'island' }
      ],
      /* ring density grows with rings x scale (and detail adds wiggle): past ~0.52 edges it reads as mud */
      q: { edges: [0.05, 0.52] },
      check: function (p, G) { return G.parts.length < 4 ? 'too few rings' : ''; },
      rand: function (R) {
        var scale = R.num(0.8, 2.2), detail = scale < 1.4 ? R.wpick([[2, 3], [3, 3], [4, 1]]) : R.wpick([[1, 1], [2, 3], [3, 2]]);
        return { scale: scale, detail: detail, levels: R.int(5, Math.max(6, Math.min(20, Math.round(22 / scale) - detail))), shape: R.wpick([['island', 3], ['circle', 2], ['square', 2]]) };
      },
      gen: function (p, rnd) {
        var nz = noise2(Math.floor(rnd() * 1e6)), n = 96, ox = rnd() * 50, oy = rnd() * 50;
        var G = field(n, function (u, v) {
          var h = fbm(nz, ox + u * p.scale * 1.6, oy + v * p.scale * 1.6, p.detail) * 0.5 + 0.5;
          if (p.shape === 'island') h = h * 0.75 + 0.6 * (1 - Math.min(1, Math.hypot(u, v))) - 0.18;
          return h;
        }, p.shape === 'circle' ? 'circle' : null);
        var lo = Infinity, hi = -Infinity;
        for (var i = 0; i < G.length; i++) if (G[i] > -1e5) { if (G[i] < lo) lo = G[i]; if (G[i] > hi) hi = G[i]; }
        var parts = [];
        for (var L = 1; L <= p.levels; L++) parts = parts.concat(ringsToParts(contours(G, n, n, lo + (hi - lo) * (0.08 + 0.88 * L / (p.levels + 1)), gridMap(n)), 30, 1.1, L % 4));
        return { parts: parts };
      } },
    { id: 'interference', name: 'Wave interference', group: 'Physics', kind: 'fill', rule: 'evenodd',
      eq: 'ψ(x) = Σ cos(2π |x − sᵢ| / λ)',
      note: 'Ripples from several point sources add up: crests meet crests and grow, crests meet troughs and cancel. The filled bands are where the sum is above zero, the pattern of two stones dropped in a pond.',
      params: [
        { id: 'sources', label: 'Sources', min: 1, max: 5, step: 1, def: 2 },
        { id: 'wave', label: 'Wavelength', min: 0.06, max: 0.5, step: 0.005, def: 0.16 },
        { id: 'spacing', label: 'Source spacing', min: 0, max: 0.9, step: 0.01, def: 0.4, fmt: 'pct' },
        { id: 'shape', label: 'Outline', options: SHAPE_OPT, def: 'circle' }
      ],
      /* fringes between two sources are about λ / (2 sin(θ/2)) apart, finer than λ itself: more sources set further
         apart need a longer wavelength, or the plate turns to moiré */
      rand: function (R) {
        var s = R.wpick([[1, 1], [2, 4], [3, 3], [4, 2], [5, 1]]), sp = s === 1 ? 0 : R.num(0.15, 0.6);
        return { sources: s, spacing: sp, wave: R.num(0.13 + 0.02 * (s - 1) + 0.06 * sp, 0.3 + 0.02 * (s - 1)), shape: R.pick(['circle', 'square']) };
      },
      gen: function (p) {
        var S = [];
        for (var i = 0; i < p.sources; i++) { var a = TAU * i / p.sources + Math.PI / 2; S.push([Math.cos(a) * p.spacing * 0.6, Math.sin(a) * p.spacing * 0.6]); }
        var n = 150, G = field(n, function (u, v) { var s = 0; for (var k = 0; k < S.length; k++) s += Math.cos(TAU * Math.hypot(u - S[k][0], v - S[k][1]) / p.wave); return s; }, p.shape);
        return { parts: ringsToParts(contours(G, n, n, 0, gridMap(n)), 30, 0.5) };
      } },
    { id: 'chladni', name: 'Chladni figures', group: 'Physics', kind: 'fill', rule: 'evenodd',
      eq: 'cos(nπx)cos(mπy) − cos(mπx)cos(nπy) = 0',
      note: 'Ernst Chladni scattered sand on a bowed metal plate (1787): the sand gathers on the nodal lines that stay still. Each pair of modes n, m gives its own figure; line weight is how much sand settles.',
      params: [
        { id: 'n', label: 'Mode n', min: 1, max: 10, step: 1, def: 3 },
        { id: 'm', label: 'Mode m', min: 1, max: 10, step: 1, def: 5 },
        { id: 'weight', label: 'Line weight', min: 0.02, max: 0.4, step: 0.01, def: 0.1 },
        { id: 'shape', label: 'Plate', options: SHAPE_OPT, def: 'square' }
      ],
      /* the field's slope grows with the mode, so a line is about 2w / (π max(n, m)) wide while the line length grows
         with the mode: the sand on the plate (ink) follows w alone. Under ~0.14 it is hairlines; above ~0.27 the
         antinodes fill in. n − m even gives the symmetric stars and crosses, odd gives diagonal ripples. */
      rand: function (R) {
        var n = R.int(1, 7), m = R.chance(0.75) ? n + 2 * R.int(1, 2) : n + 1;
        if (n + m < 5) m += 2; /* (1, 2) is two bare lines */
        if (R.chance(0.5)) { var t = n; n = m; m = t; }
        return { n: n, m: m, weight: R.num(0.15, n + m > 11 ? 0.23 : 0.27), shape: R.pick(['square', 'circle']) };
      },
      gen: function (p) {
        var m = p.m === p.n ? p.m + 1 : p.m, n = 160;
        var G = field(n, function (u, v) { var x = (u + 1) / 2, y = (v + 1) / 2; return p.weight - Math.abs(Math.cos(p.n * Math.PI * x) * Math.cos(m * Math.PI * y) - Math.cos(m * Math.PI * x) * Math.cos(p.n * Math.PI * y)); }, p.shape);
        return { parts: ringsToParts(contours(G, n, n, 0, gridMap(n)), 12, 0.45) };
      } },
    { id: 'standing', name: 'Standing waves', group: 'Physics', kind: 'line',
      eq: 'y = A · sin(kπx) · cos(ωtᵢ)',
      note: 'A string fixed at both ends can only vibrate in whole half-waves. Drawing it at several moments shows the still nodes and the swelling loops between them: harmonic k sets how many loops.',
      params: [
        { id: 'lines', label: 'Lines', min: 2, max: 48, step: 1, def: 16 },
        { id: 'harm', label: 'Harmonic k', min: 1, max: 9, step: 1, def: 3 },
        { id: 'amp', label: 'Amplitude', min: 0.05, max: 1, step: 0.01, def: 0.7, fmt: 'pct' },
        { id: 'stack', label: 'Stacking', min: 0, max: 1, step: 0.01, def: 0, fmt: 'pct' }
      ],
      /* Two pictures: one string seen at many moments (no stacking, tall swing, so it is not a thin strip), or a stack
         of strings whose swing is one to two and a half gaps, so neighbours weave without piling up. The number of lines
         is what fits at three line widths apart. */
      rand: function (H, style) {
        var sw = clamp(+(style && style.sw) || 4, 1, 16), s, L, amp, hi, d;
        if (H.chance(0.35)) {
          s = H.num(0, 0.1); amp = H.num(0.78, 1);
          hi = clamp(Math.floor(400 * amp / (3 * sw)), 5, 28); L = H.int(Math.max(4, Math.round(hi * 0.45)), hi);
        } else {
          s = H.num(0.4, 1);
          hi = clamp(1 + Math.floor(800 * s / (3.8 * sw)), 4, 26); L = H.int(Math.max(4, Math.round(hi * 0.3)), hi);
          d = 800 * s / (L - 1); amp = clamp(H.num(0.8, 2.6) * d / (200 * (1 - 0.6 * s)), 0.15, 1);
        }
        return { lines: L, amp: amp, stack: s, harm: H.wpick(sw >= 10 ? [[1, 2], [2, 3], [3, 2]] : [[1, 1], [2, 3], [3, 3], [4, 2], [5, 1], [6, 1]]) };
      },
      gen: function (p) {
        var parts = [];
        for (var i = 0; i < p.lines; i++) {
          var ph = Math.cos(Math.PI * i / Math.max(1, p.lines - 1)), base = CY + (i / Math.max(1, p.lines - 1) - 0.5) * 2 * R * p.stack, pts = [];
          for (var k = 0; k <= 200; k++) { var x = k / 200; pts.push([CX - R + 2 * R * x, base + R * 0.5 * p.amp * Math.sin(p.harm * Math.PI * x) * ph * (1 - p.stack * 0.6)]); }
          parts.push({ d: poly(simplify(pts, 0.15), false), tone: i % 4 });
        }
        return { parts: parts };
      } },
    { id: 'moire', name: 'Moiré', group: 'Physics', kind: 'line',
      eq: 'two line sets, offset Δ or turned α: beats at 1/|f₁ − f₂|',
      note: 'Two fine, regular patterns laid over each other make a third, large pattern that is in neither, the beat of two nearly equal frequencies. Tiny offsets or turns make big, slow fringes.',
      params: [
        { id: 'type', label: 'Pattern', options: [['circles', 'Rings'], ['lines', 'Lines'], ['rays', 'Rays']], def: 'circles' },
        { id: 'count', label: 'Density', min: 8, max: 80, step: 1, def: 34 },
        { id: 'offset', label: 'Offset', min: 0, max: 0.5, step: 0.005, def: 0.12, fmt: 'pct' },
        { id: 'angle', label: 'Turn', min: 0, max: 30, step: 0.5, def: 6, fmt: 'deg' }
      ],
      /* Moiré is meant to be dense: a full disc of fine lines covers 79% of the frame, so the usual "flooded" limit
         does not apply. What is rejected instead is mud, where the lines run together and one colour takes the disc. */
      q: { ink: [0.15, 0.86], edges: [0.05, 0.7] },
      check: function (p, G, m) { return m.ink > 0.7 && m.dominant > 0.45 ? 'lines run together' : ''; },
      /* Density follows the line width so each set of lines covers at most about 30% (ring gap 376 / n, line gap
         400 / n, ray gap at half radius 419 / n). Small turns and offsets make the broad fringes; lines turned more
         than about 12° are just a crosshatch. */
      rand: function (H, style) {
        var sw = clamp(+(style && style.sw) || 4, 1, 16), type = H.pick(['circles', 'lines', 'rays']);
        var hi = type === 'circles' ? clamp(Math.floor(113 / sw), 8, 40) : type === 'lines' ? clamp(Math.floor(120 / sw), 8, 36) : clamp(Math.floor(110 / sw), 8, 36);
        return { type: type, count: H.int(clamp(Math.round(hi * 0.55), 8, 16), hi),
          offset: type === 'circles' ? H.num(0.05, 0.28) : type === 'lines' ? H.num(0, 0.3) : H.num(0.1, 0.4),
          angle: type === 'lines' ? H.num(3, 12) : H.num(0, 30) };
      },
      gen: function (p) {
        var parts = [], n = p.count, off = p.offset * R;
        if (p.type === 'circles') {
          [-1, 1].forEach(function (s, tone) { for (var i = 1; i <= n; i++) { var r = R * i / n * (1 - p.offset * 0.5); parts.push({ d: circle(CX + s * off / 2, CY, r), tone: tone }); } });
        } else if (p.type === 'lines') {
          [0, p.angle].forEach(function (ang, tone) {
            for (var i = 0; i < n * 2; i++) {
              var y = -R + 2 * R * (i + 0.5) / (n * 2) + tone * off * 0.2, h = Math.sqrt(Math.max(0, R * R - y * y));
              if (h < 1) continue;
              parts.push({ d: poly(rot([[CX - h, CY + y], [CX + h, CY + y]], ang), false), tone: tone });
            }
          });
        } else {
          [-1, 1].forEach(function (s, tone) {
            for (var i = 0; i < n * 3; i++) { var a = TAU * i / (n * 3) + (tone ? p.angle * Math.PI / 180 : 0), cx = CX + s * off / 2; parts.push({ d: poly([[cx, CY], [cx + Math.cos(a) * R, CY + Math.sin(a) * R]], false), tone: tone }); }
          });
        }
        return { parts: parts };
      } },
    { id: 'fractal', name: 'Fractals', group: 'Fractals', kind: 'line',
      eq: 'L-system: string rewriting, e.g. F → F+F−−F+F, drawn by a turtle',
      note: 'Aristid Lindenmayer’s rewriting rules (1968): replace every line with a smaller copy of a pattern, again and again. The Koch snowflake has infinite edge around a finite area; Hilbert’s curve fills a square; the plant branches like a fern.',
      params: [
        { id: 'type', label: 'Fractal', options: [['koch', 'Koch snowflake'], ['hilbert', 'Hilbert curve'], ['dragon', 'Dragon curve'], ['arrowhead', 'Sierpiński arrowhead'], ['plant', 'Fern plant']], def: 'koch' },
        { id: 'iter', label: 'Depth', min: 1, max: 8, step: 1, def: 4 },
        { id: 'bend', label: 'Angle change', min: -10, max: 10, step: 0.5, def: 0, fmt: 'deg' }
      ],
      /* An outlined snowflake is a closed shape (judged as a fill) but drawn as a line here, so the line limits apply. */
      q: { ink: [0.05, 0.8], edges: [0.02, 0.6], pairDist: 0 },
      /* Depth per fractal, as deep as the line width can still show (the smallest step stays about three line widths;
         the Depth control stops at 8, so that is the dragon's ceiling).
         Bending the angle opens the snowflake and warps the Hilbert grid, so those stay exact; the dragon and the
         arrowhead take a small bend now and then, and the fern always leans a little. */
      rand: function (H, style) {
        var sw = clamp(+(style && style.sw) || 4, 1, 16), type = H.wpick([['koch', 2], ['hilbert', 2], ['dragon', 2], ['arrowhead', 2], ['plant', 3]]), iter, hi, bend = 0;
        if (type === 'koch') iter = sw <= 2 ? H.pick([4, 5]) : sw <= 5 ? H.pick([3, 4, 4]) : sw <= 10 ? 3 : H.pick([2, 3]);
        else if (type === 'hilbert') { hi = clamp(Math.floor(Math.log(150 / sw + 1) / Math.LN2), 3, 6); iter = H.chance(0.65) ? hi : Math.max(3, hi - 1); }
        else if (type === 'dragon') { iter = sw > 10 ? H.pick([6, 7]) : H.pick([7, 8, 8]); if (H.chance(0.35)) bend = H.num(-2, 2); }
        else if (type === 'arrowhead') { hi = clamp(Math.floor(Math.log(800 / (2.8 * sw)) / Math.LN2), 4, 7); iter = H.int(Math.max(4, hi - 1), hi); if (H.chance(0.3)) bend = H.num(-4, 4); }
        else { iter = sw <= 5 ? H.pick([4, 5, 5]) : sw <= 10 ? 4 : 3; bend = H.num(-6, 6); }
        return { type: type, iter: iter, bend: Math.round(bend * 2) / 2 };
      },
      gen: function (p) {
        var res = lsystem(p.type, p.iter, p.bend), lines = fitMany(res.lines, 2 * R);
        return { parts: lines.map(function (l) { return { d: poly(collapse(l), res.closed) }; }), kind: res.closed ? 'fill' : 'line' };
      } }
  ];
  FAMILIES = FAMILIES.filter(Boolean);
  var BY = {};
  FAMILIES.forEach(function (F) { BY[F.id] = F; });

  /* ---------- Palettes (our own picks) ---------- */
  var PALETTES = [
    { id: 'cobalt', name: 'Cobalt', bg: '#1A3DB8', colors: ['#FFFFFF', '#0A1640', '#7C95FF', '#F2C14E'] },
    { id: 'clay', name: 'Clay', bg: '#F4EADB', colors: ['#C8553D', '#2D3047', '#F2A65A', '#5A8F8B'] },
    { id: 'mint', name: 'Mint', bg: '#E6F2EC', colors: ['#174D3C', '#3FA27F', '#F4A259', '#FFFFFF'] },
    { id: 'ink', name: 'Ink', bg: '#FFFFFF', colors: ['#111111', '#6B6B6B', '#C9C9C9', '#3A3A3A'] },
    { id: 'night', name: 'Night', bg: '#0F1024', colors: ['#F5EFE3', '#FF5E5B', '#2EC4B6', '#FFD166'] },
    { id: 'sorbet', name: 'Sorbet', bg: '#FFF3EE', colors: ['#FF6F6F', '#FFB84D', '#6C4CF5', '#22B8A7'] },
    { id: 'harbour', name: 'Harbour', bg: '#F6F1E7', colors: ['#1D3557', '#E63946', '#8EC5CC', '#457B9D'] },
    { id: 'moss', name: 'Moss', bg: '#EFEBE0', colors: ['#2F4B26', '#86A35A', '#D7A13F', '#8C3B2E'] },
    { id: 'neon', name: 'Ultraviolet', bg: '#170F2B', colors: ['#B48CFF', '#FF5FD0', '#FFC45E', '#2FF0DC'] },
    { id: 'dusk', name: 'Dusk', bg: '#ECE2D2', colors: ['#3B2A2D', '#B5838D', '#E5989B', '#6D6875'] }
  ];
  var PAL = {};
  PALETTES.forEach(function (x) { PAL[x.id] = x; });

  /* ---------- Specs ---------- */
  var HEX = /^#[0-9a-fA-F]{6}$/;
  function defStyle(F, palId) {
    var P = PAL[palId] || PAL.cobalt, line = F.kind === 'line';
    return { palette: P.id, colors: P.colors.slice(), bg: P.bg, bgOn: !!F.bg, fill: line ? 'none' : F.multi ? 'palette' : 'solid', angle: 135, strokeOn: line, stroke: P.colors[0], sw: line ? 4 : 6, dash: 'solid' };
  }
  function cleanParams(F, p) {
    var out = {};
    F.params.forEach(function (d) {
      var v = p && Object.prototype.hasOwnProperty.call(p, d.id) ? p[d.id] : d.def;
      if (d.options) { var hit = d.options.filter(function (o) { return String(o[0]) === String(v); })[0]; out[d.id] = hit ? hit[0] : d.def; }
      else { v = +v; out[d.id] = isFinite(v) ? clamp(Math.round(v / d.step) * d.step, d.min, d.max) : d.def; out[d.id] = Math.round(out[d.id] * 1e6) / 1e6; }
    });
    return out;
  }
  function cleanStyle(F, st) {
    var d = defStyle(F, st && st.palette), o = {};
    st = st || {};
    o.palette = PAL[st.palette] ? st.palette : d.palette;
    o.colors = (Array.isArray(st.colors) && st.colors.length === 4 && st.colors.every(function (c) { return HEX.test(c); })) ? st.colors.map(function (c) { return c.toUpperCase(); }) : d.colors;
    o.bg = HEX.test(st.bg) ? st.bg.toUpperCase() : d.bg;
    o.bgOn = typeof st.bgOn === 'boolean' ? st.bgOn : d.bgOn;
    o.fill = ['solid', 'linear', 'radial', 'palette', 'none'].indexOf(st.fill) >= 0 ? st.fill : d.fill;
    o.angle = isFinite(+st.angle) ? clamp(Math.round(+st.angle), 0, 360) : d.angle;
    o.strokeOn = typeof st.strokeOn === 'boolean' ? st.strokeOn : d.strokeOn;
    o.stroke = HEX.test(st.stroke) ? st.stroke.toUpperCase() : d.stroke;
    o.sw = isFinite(+st.sw) ? clamp(+st.sw, 0.5, 40) : d.sw;
    o.dash = ['solid', 'dash', 'dot'].indexOf(st.dash) >= 0 ? st.dash : d.dash;
    if (o.fill === 'none' && !o.strokeOn) o.strokeOn = true;
    return o;
  }
  function clean(spec) {
    spec = spec && typeof spec === 'object' ? spec : {};
    var F = BY[spec.family] || BY.tiles;
    var seed = Math.floor(+spec.seed);
    return { family: F.id, p: cleanParams(F, spec.p), seed: isFinite(seed) && seed > 0 ? seed % 2147483647 : 1, style: cleanStyle(F, spec.style) };
  }
  function spec(family, over) {
    over = over || {};
    var F = BY[family] || BY.tiles;
    return clean({ family: F.id, p: over.p, seed: over.seed || 7, style: Object.assign(defStyle(F, over.style && over.style.palette), over.style || {}) });
  }

  /* ---------- Build and write ---------- */
  var cache = { key: '', out: null };
  function build(s, q) {
    s = clean(s);
    var key = JSON.stringify([s.family, s.p, s.seed, q && q.fast ? 1 : 0]);
    if (cache.key === key) return cache.out;
    var F = BY[s.family];
    nb();
    var g = F.gen(s.p, rng(s.seed * 2654435761 >>> 0), q || {}) || { parts: [] };
    var box = isFinite(BB.x0) ? { x: BB.x0, y: BB.y0, w: Math.max(1, BB.x1 - BB.x0), h: Math.max(1, BB.y1 - BB.y0) } : { x: 100, y: 100, w: 800, h: 800 };
    var out = { parts: g.parts.filter(function (x) { return x && (x.d || x.el); }), box: box, kind: g.kind || F.kind, rule: F.rule || '', grid: !!g.grid, merge: !!g.merge };
    cache = { key: key, out: out };
    return out;
  }
  function attr(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }
  /* render(spec) -> { vb: [x, y, w, h], inner }: the drawing without its <svg> wrapper, so mixes can nest it. */
  function render(s, opts) {
    opts = opts || {};
    s = clean(s);
    var G = build(s, opts), st = s.style, sw = st.strokeOn ? st.sw : 0, pad = sw / 2 + (G.grid ? 0 : 2);
    var vx = G.box.x - pad, vy = G.box.y - pad, vw = G.box.w + pad * 2, vh = G.box.h + pad * 2;
    if (st.bgOn && !G.grid && !opts.noBg) { var m = Math.max(vw, vh) * 0.08; vx -= m; vy -= m; vw += 2 * m; vh += 2 * m; }
    var id = (opts.idPrefix || 'shg') + (s.seed % 46656).toString(36), defs = '', fill;
    if (st.fill === 'linear') {
      var a = (st.angle - 90) * Math.PI / 180, cx = vx + vw / 2, cy = vy + vh / 2, L = Math.abs(vw / 2 * Math.cos(a)) + Math.abs(vh / 2 * Math.sin(a));
      defs = '<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + f(cx - Math.cos(a) * L) + '" y1="' + f(cy - Math.sin(a) * L) + '" x2="' + f(cx + Math.cos(a) * L) + '" y2="' + f(cy + Math.sin(a) * L) + '"><stop offset="0" stop-color="' + st.colors[0] + '"/><stop offset="1" stop-color="' + st.colors[2] + '"/></linearGradient>';
      fill = 'url(#' + id + ')';
    } else if (st.fill === 'radial') {
      defs = '<radialGradient id="' + id + '" gradientUnits="userSpaceOnUse" cx="' + f(vx + vw / 2) + '" cy="' + f(vy + vh / 2) + '" r="' + f(Math.hypot(vw, vh) / 2) + '"><stop offset="0" stop-color="' + st.colors[2] + '"/><stop offset="1" stop-color="' + st.colors[0] + '"/></radialGradient>';
      fill = 'url(#' + id + ')';
    } else fill = st.fill === 'none' ? 'none' : st.colors[0];
    var g = ' fill="' + fill + '"';
    if (G.rule) g += ' fill-rule="evenodd"';
    if (st.strokeOn) {
      g += ' stroke="' + st.stroke + '" stroke-width="' + f(sw) + '" stroke-linecap="round" stroke-linejoin="round"';
      if (st.dash === 'dash') g += ' stroke-dasharray="' + f(sw * 3) + ' ' + f(sw * 2.2) + '"';
      if (st.dash === 'dot') g += ' stroke-dasharray="0 ' + f(sw * 2.2) + '"';
    }
    var body = '', paths = G.parts.filter(function (p) { return p.d; }), els = G.parts.filter(function (p) { return p.el; });
    if (st.fill === 'palette') {
      /* one path (or one group) per colour: same picture, far fewer elements */
      var by = {}, order = [];
      G.parts.forEach(function (p) { var c = st.colors[((p.tone || 0) % 4 + 4) % 4]; if (!by[c]) { by[c] = { d: [], el: [] }; order.push(c); } if (p.d) by[c].d.push(p.d); else by[c].el.push(p.el); });
      order.forEach(function (c) {
        if (by[c].d.length) body += '<path fill="' + c + '" d="' + by[c].d.join('') + '"/>';
        if (by[c].el.length) body += '<g fill="' + c + '">' + by[c].el.join('') + '</g>';
      });
    } else {
      if (paths.length > 1 && !G.rule && st.fill !== 'none' && !G.merge) body = paths.map(function (p) { return '<path d="' + p.d + '"/>'; }).join('');
      else if (paths.length) body = '<path d="' + paths.map(function (p) { return p.d; }).join('') + '"/>';
      body += els.map(function (p) { return p.el; }).join('');
    }
    var bg = st.bgOn && !opts.noBg ? '<rect x="' + f(vx) + '" y="' + f(vy) + '" width="' + f(vw) + '" height="' + f(vh) + '" fill="' + st.bg + '"/>' : '';
    return { vb: [vx, vy, vw, vh], inner: (defs ? '<defs>' + defs + '</defs>' : '') + bg + '<g' + g + '>' + body + '</g>' };
  }
  function shrink(out) {
    /* very dense drawings drop to whole units (a tenth of a pixel at 1000 px), which keeps them well inside the studio's 200 KB */
    return out.length > LIMIT ? out.replace(/-?\d+\.\d+/g, function (m) { var v = Math.round(+m); return String(v === 0 ? 0 : v); }) : out;
  }
  function vbStr(v) { return f(v[0]) + ' ' + f(v[1]) + ' ' + f(v[2]) + ' ' + f(v[3]); }
  function svg(s, opts) {
    opts = opts || {};
    if (s && s.kind === 'mix') return compose(s, opts);
    var R0 = render(s, opts), vw = R0.vb[2], vh = R0.vb[3];
    var W = opts.size ? Math.round(opts.size * (vw >= vh ? 1 : vw / vh)) : Math.round(vw), H = opts.size ? Math.round(opts.size * (vh > vw ? 1 : vh / vw)) : Math.round(vh);
    var title = opts.title ? '<title>' + attr(opts.title).replace(/"/g, '') + '</title>' : '';
    return shrink('<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vbStr(R0.vb) + '" width="' + W + '" height="' + H + '">' + title + R0.inner + '</svg>');
  }

  /* ---------- Mixes: two or more styles layered on one frame ----------
     { kind: 'mix', name, w, h, bg, bgOn, layers: [{ spec, x, y, w, h (0..1 of the frame), fit: 'meet' | 'slice', opacity, blend, turn }] }
     Each layer is drawn in a nested <svg> placed on the frame; its own backdrop is left out (the frame has one). */
  var BLENDS = ['normal', 'multiply', 'screen', 'overlay', 'soft-light', 'darken', 'lighten', 'difference'];
  function num(v, a, b, d) { v = +v; return isFinite(v) && v !== null ? clamp(v, a, b) : d; }
  function cleanMix(m) {
    m = m && typeof m === 'object' ? m : {};
    var L = (Array.isArray(m.layers) ? m.layers : []).slice(0, 6).map(function (l) {
      l = l || {};
      return { spec: clean(l.spec), x: num(l.x, -0.5, 1.5, 0), y: num(l.y, -0.5, 1.5, 0), w: num(l.w, 0.02, 2, 1), h: num(l.h, 0.02, 2, 1),
        fit: l.fit === 'slice' ? 'slice' : 'meet', opacity: num(l.opacity, 0, 1, 1), blend: BLENDS.indexOf(l.blend) >= 0 ? l.blend : 'normal', turn: num(l.turn, -180, 180, 0) };
    });
    if (!L.length) L.push({ spec: clean({}), x: 0, y: 0, w: 1, h: 1, fit: 'meet', opacity: 1, blend: 'normal', turn: 0 });
    return { kind: 'mix', name: String(m.name || 'Mix').slice(0, 60), w: Math.round(num(m.w, 100, 4000, 1000)), h: Math.round(num(m.h, 100, 4000, 1000)),
      bg: HEX.test(m.bg) ? m.bg.toUpperCase() : '#FFFFFF', bgOn: m.bgOn !== false, layers: L };
  }
  function compose(m, opts) {
    opts = opts || {};
    m = cleanMix(m);
    var W = m.w, H = m.h, body = '';
    m.layers.forEach(function (l, i) {
      var R0 = render(l.spec, { idPrefix: 'mx' + i + '_', noBg: true, fast: opts.fast });
      var x = l.x * W, y = l.y * H, w = l.w * W, h = l.h * H, st = [];
      if (l.blend !== 'normal') st.push('mix-blend-mode:' + l.blend);
      var el = '<svg x="' + f(x) + '" y="' + f(y) + '" width="' + f(w) + '" height="' + f(h) + '" viewBox="' + vbStr(R0.vb) + '" preserveAspectRatio="xMidYMid ' + l.fit + '"' +
        (l.opacity < 1 ? ' opacity="' + Math.round(l.opacity * 100) / 100 + '"' : '') + (st.length ? ' style="' + st.join(';') + '"' : '') + '>' + R0.inner + '</svg>';
      if (l.turn) el = '<g transform="rotate(' + f(l.turn) + ' ' + f(x + w / 2) + ' ' + f(y + h / 2) + ')">' + el + '</g>';
      body += el;
    });
    var sw = opts.size ? Math.round(opts.size * (W >= H ? 1 : W / H)) : W, sh = opts.size ? Math.round(opts.size * (H > W ? 1 : H / W)) : H;
    var t = opts.title || m.name, title = t ? '<title>' + attr(t).replace(/"/g, '') + '</title>' : '';
    return shrink('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + sw + '" height="' + sh + '">' + title +
      (m.bgOn ? '<rect width="' + W + '" height="' + H + '" fill="' + m.bg + '"/>' : '') + body + '</svg>');
  }
  var LIMIT = 160000;
  function sheet(style) {
    return svg({ family: 'pieces', p: { piece: 'set', count: 11, gap: 24, turn: 0, colour: "cycle" }, seed: 3, style: Object.assign({}, style || {}, { fill: 'palette' }) }, { title: 'Tile pieces' });
  }
  /* ---------- Randomise: draw inside good ranges, then keep only drawings that pass the quality gate ----------
     A family's `rand(R, style)` returns the controls it wants to set (any it leaves out are drawn from the middle of
     their range). R has rnd(), num(lo, hi), int(lo, hi), pick([..]), wpick([[value, weight], ..]) and chance(p).
     random() tries up to 14 draws (4 for heavy families), returns the first that passes quality(), else the best
     one if it is close, else the family's first preset with a fresh seed (presets are tested to pass). */
  function helpers(rnd) {
    return {
      rnd: rnd,
      num: function (lo, hi) { return lo + rnd() * (hi - lo); },
      int: function (lo, hi) { return lo + Math.floor(rnd() * (hi - lo + 1)); },
      pick: function (a) { return a[Math.floor(rnd() * a.length)]; },
      wpick: function (a) { var t = 0, k; for (k = 0; k < a.length; k++) t += a[k][1]; var r = rnd() * t; for (k = 0; k < a.length; k++) { r -= a[k][1]; if (r <= 0) return a[k][0]; } return a[a.length - 1][0]; },
      chance: function (q) { return rnd() < q; }
    };
  }
  function randomRaw(s, rnd) {
    s = clean(s);
    rnd = rnd || Math.random;
    var F = BY[s.family], p = {}, H2 = helpers(rnd);
    F.params.forEach(function (d) {
      if (d.options) p[d.id] = d.options[Math.floor(rnd() * d.options.length)][0];
      else { var lo = d.min + (d.max - d.min) * 0.1, hi = d.max - (d.max - d.min) * 0.25; p[d.id] = lo + rnd() * (hi - lo); }
    });
    if (F.rand) { var o = F.rand(H2, s.style) || {}; Object.keys(o).forEach(function (k) { p[k] = o[k]; }); }
    return clean({ family: s.family, p: p, seed: 1 + Math.floor(rnd() * 999998), style: s.style });
  }
  /* a shape without its backdrop must still read on the studio's light canvas: white on Cobalt or cream on Night would
     look blank there, so Randomise turns the palette backdrop on for those */
  function readable(c) {
    if (c.style.bgOn || quality(c, { backdrop: '#EDEDED' }).ok) return c;
    return clean({ family: c.family, p: c.p, seed: c.seed, style: Object.assign({}, c.style, { bgOn: true }) });
  }
  function random(s, rnd) {
    s = clean(s);
    rnd = rnd || Math.random;
    var F = BY[s.family], tries = F.heavy ? 4 : 14, best = null, bestQ = null;
    for (var t = 0; t < tries; t++) {
      var c = readable(randomRaw(s, rnd)), q = quality(c);
      if (q.ok) return c;
      if (!best || q.score < bestQ.score) { best = c; bestQ = q; }
    }
    var pr = PRESETS.filter(function (x) { return x.family === F.id; })[0];
    if (pr && bestQ.score > 1.5) {
      var fb = clean({ family: F.id, p: pr.p, seed: 1 + Math.floor(rnd() * 999998), style: s.style });
      return readable(F.seeded && quality(fb).ok ? fb : clean({ family: F.id, p: pr.p, seed: pr.seed, style: s.style }));
    }
    return best;
  }

  /* ---------- Presets: starting points for the gallery ---------- */
  function ps(id, name, family, p, style, tags, seed) { return { id: id, name: name, family: family, p: p || {}, style: style || {}, tags: tags || '', seed: seed || 7 }; }
  var PRESETS = [
    ps('tiles-cobalt', 'Cobalt grid', 'tiles', { cols: 4, rows: 3, set: 'bauhaus', big: 0.35, backs: 0.3, gap: 8 }, { palette: 'cobalt' }, 'bauhaus pattern background', 11),
    ps('tiles-clay', 'Clay arches', 'tiles', { cols: 5, rows: 3, set: 'arches', big: 0.2, backs: 0.25, gap: 0 }, { palette: 'clay' }, 'arch mid century', 23),
    ps('tiles-mint', 'Soft mint', 'tiles', { cols: 4, rows: 4, set: 'soft', big: 0.25, backs: 0.4, gap: 10 }, { palette: 'mint' }, 'organic pattern', 5),
    ps('tiles-night', 'Night cuts', 'tiles', { cols: 6, rows: 4, set: 'cuts', big: 0.15, backs: 0.2, gap: 4 }, { palette: 'night' }, 'dark', 31),
    ps('tiles-sorbet', 'Sorbet pills', 'tiles', { cols: 6, rows: 4, set: 'soft', big: 0.2, backs: 0.5, gap: 6, density: 0.85 }, { palette: 'sorbet' }, 'playful pattern', 8),
    ps('pieces-set', 'The matching set', 'pieces', { piece: 'set', count: 11 }, { palette: 'cobalt', bgOn: true }, 'tile kit pieces', 3),
    ps('pieces-quarter', 'Quarter circle', 'pieces', { piece: 'quarter', count: 1 }, { palette: 'clay', fill: 'solid' }, 'corner', 3),
    ps('pieces-arch', 'Arch', 'pieces', { piece: 'arch', count: 1 }, { palette: 'harbour', fill: 'solid' }, 'door window', 3),
    ps('pieces-leaves', 'Leaf weave', 'pieces', { piece: 'leaf', count: 36, turn: 'step', colour: 'shuffle', gap: 8 }, { palette: 'mint', fill: 'palette', bgOn: true }, 'pattern repeat', 5),
    ps('pieces-quarters', 'Quarter mosaic', 'pieces', { piece: 'quarter', count: 64, turn: 'shuffle', colour: 'shuffle', gap: 0 }, { palette: 'clay', fill: 'palette', bgOn: true }, 'truchet pattern', 9),
    ps('pieces-pills', 'Pill rows', 'pieces', { piece: 'pill', count: 30, turn: 'step', colour: 'cycle', gap: 4 }, { palette: 'sorbet', fill: 'palette' }, 'capsule pattern', 2),
    ps('cool-moon', 'Swirl', 'cool', { shape: 'moon-1' }, { palette: 'neon', fill: 'linear', angle: 160, colors: ['#FFC45E', '#FF5FD0', '#FF5FD0', '#2FF0DC'] }, 'swirl pinwheel', 1),
    ps('cool-flower', 'Soft flower', 'cool', { shape: 'flower-3' }, { palette: 'sorbet', fill: 'solid', colors: ['#6C4CF5', '#FFB84D', '#FF6F6F', '#22B8A7'] }, 'bloom', 1),
    ps('cool-wheel', 'Wheel', 'cool', { shape: 'wheel-2' }, { palette: 'clay', fill: 'solid' }, 'sun badge', 1),
    ps('cool-pattern', 'Cool pattern', 'cool', { shape: 'misc-2', count: 25, turn: 'step', colour: 'cycle', gap: 16 }, { palette: 'harbour', fill: 'palette', bgOn: true }, 'repeat pattern', 3),
    ps('cool-polygons', 'Polygon party', 'cool', { shape: 'polygon-3', count: 16, turn: 'shuffle', colour: 'shuffle', gap: 24 }, { palette: 'night', fill: 'palette', bgOn: true }, 'geometric', 6),
    ps('squircle', 'Squircle', 'squircle', { n: 4.5 }, { palette: 'sorbet', fill: 'linear', angle: 140 }, 'app icon rounded square', 1),
    ps('astroid', 'Four-point star', 'squircle', { n: 0.7, rotate: 45 }, { palette: 'neon', fill: 'radial', bgOn: true }, 'sparkle twinkle', 1),
    ps('sf-starfish', 'Starfish', 'superformula', { m: 5, n1: 2, n2: 7, n3: 7 }, { palette: 'clay' }, 'sea star', 1),
    ps('sf-cloud', 'Cloud', 'superformula', { m: 8, n1: 3, n2: 0.6, n3: 0.6 }, { palette: 'harbour', fill: 'solid' }, 'scallop badge', 1),
    ps('sf-shell', 'Soft six-point', 'superformula', { m: 6, n1: 6, n2: 9, n3: 9 }, { palette: 'mint' }, 'polygon', 1),
    ps('star-5', 'Rounded star', 'star', { points: 5, inner: 0.5, round: 0.35 }, { palette: 'sorbet', colors: ['#FFB84D', '#FF6F6F', '#6C4CF5', '#22B8A7'] }, 'rating favourite', 1),
    ps('star-burst', 'Badge burst', 'star', { points: 24, inner: 0.84, round: 0.2 }, { palette: 'cobalt', colors: ['#F2C14E', '#0A1640', '#7C95FF', '#FFFFFF'] }, 'seal sale sticker sunburst', 1),
    ps('star-spin', 'Pinwheel', 'star', { points: 8, inner: 0.42, round: 0.1, twist: 22 }, { palette: 'night', fill: 'linear' }, 'spin', 1),
    ps('star-hex', 'Soft hexagon', 'star', { points: 6, inner: 1, round: 0.4 }, { palette: 'moss' }, 'polygon hexagon', 1),
    ps('gear', 'Gear', 'gear', {}, { palette: 'ink' }, 'cog settings machine', 1),
    ps('gear-fine', 'Fine cog', 'gear', { teeth: 36, depth: 0.08, hole: 0.5, round: 0.1 }, { palette: 'harbour' }, 'ring', 1),
    ps('flower-daisy', 'Daisy', 'flower', { petals: 8, depth: 0.7, soft: 1.4, layers: 2, centre: 0.18 }, { palette: 'sorbet' }, 'bloom petal', 1),
    ps('flower-scallop', 'Scallop', 'flower', { petals: 12, depth: 0.12, soft: 1, layers: 1, centre: 0 }, { palette: 'clay', fill: 'solid' }, 'badge frame wavy circle', 1),
    ps('flower-clover', 'Clover', 'flower', { petals: 4, depth: 0.9, soft: 0.6, layers: 1, centre: 0 }, { palette: 'mint', fill: 'solid' }, 'luck leaf', 1),
    ps('rose-5', 'Five-petal rose', 'rose', { n: 5, d: 1 }, { palette: 'sorbet', fill: 'radial' }, 'rhodonea', 1),
    ps('rose-lace', 'Lace rose', 'rose', { n: 5, d: 3 }, { palette: 'night', bgOn: true }, 'mandala', 1),
    ps('rose-8', 'Eight petals', 'rose', { n: 4, d: 1, offset: 0.25 }, { palette: 'moss', fill: 'linear' }, 'flower', 1),
    ps('liss-knot', 'Lissajous knot', 'lissajous', { a: 3, b: 4, phase: 90 }, { palette: 'cobalt', bgOn: true, sw: 5 }, 'oscilloscope', 1),
    ps('liss-weave', 'Weave', 'lissajous', { a: 5, b: 6, phase: 30 }, { palette: 'ink', sw: 2.5 }, 'line art', 1),
    ps('harmono', 'Harmonograph', 'harmonograph', {}, { palette: 'ink', sw: 1.4 }, 'pendulum line art', 12),
    ps('harmono-night', 'Pendulum night', 'harmonograph', { ratio: '2:1', damping: 0.003, detune: 0.004 }, { palette: 'neon', bgOn: true, sw: 1.6, stroke: '#B48CFF' }, 'glow', 4),
    ps('spiro-classic', 'Spirograph', 'spiro', { ring: 96, wheel: 52, pen: 0.8 }, { palette: 'harbour', sw: 2, stroke: '#E63946' }, 'hypotrochoid', 1),
    ps('spiro-epi', 'Epitrochoid', 'spiro', { ring: 60, wheel: 24, pen: 0.9, mode: 'out' }, { palette: 'neon', bgOn: true, sw: 2, stroke: '#2FF0DC' }, 'guilloche', 1),
    ps('spiral-golden', 'Golden spiral', 'spiral', { type: 'golden', turns: 3.5 }, { palette: 'clay', sw: 10, stroke: '#C8553D' }, 'fibonacci shell', 1),
    ps('spiral-arch', 'Ribbon spiral', 'spiral', { type: 'arch', turns: 7, arms: 2 }, { palette: 'ink', sw: 8, stroke: '#111111' }, 'hypnotic', 1),
    ps('spiral-fermat', 'Fermat spiral', 'spiral', { type: 'fermat', turns: 9, arms: 1 }, { palette: 'mint', sw: 6, stroke: '#174D3C' }, 'sunflower', 1),
    ps('phyllo', 'Sunflower', 'phyllotaxis', { count: 420 }, { palette: 'clay' }, 'seeds dots fibonacci', 1),
    ps('phyllo-rings', 'Dotted rings', 'phyllotaxis', { count: 700, size: 0.6, growth: 0.2, bands: 'rings' }, { palette: 'night', bgOn: true }, 'halftone', 1),
    ps('phyllo-spokes', 'Off by a hair', 'phyllotaxis', { count: 600, angle: 137.3, size: 0.7 }, { palette: 'cobalt', bgOn: true }, 'spokes', 1),
    ps('voronoi', 'Pebbles', 'voronoi', { cells: 22 }, { palette: 'moss' }, 'stones cells mosaic', 9),
    ps('voronoi-sq', 'Crazy paving', 'voronoi', { cells: 40, gap: 8, round: 0.35, shape: 'square' }, { palette: 'harbour' }, 'tiles mosaic', 4),
    ps('rd-coral', 'Coral', 'reaction', { pattern: 'coral' }, { palette: 'sorbet', fill: 'solid' }, 'turing pattern', 5),
    ps('rd-maze', 'Fingerprint maze', 'reaction', { pattern: 'maze', steps: 2400 }, { palette: 'ink', fill: 'solid' }, 'labyrinth', 8),
    ps('rd-spots', 'Leopard spots', 'reaction', { pattern: 'mitosis', steps: 2600 }, { palette: 'clay', fill: 'solid' }, 'animal print', 3),
    ps('metaballs', 'Mercury', 'metaballs', {}, { palette: 'cobalt', fill: 'linear' }, 'liquid drops gooey', 6),
    ps('metaballs-big', 'Lava lamp', 'metaballs', { balls: 9, size: 1.1, spread: 1, goo: 1.1 }, { palette: 'sorbet', fill: 'radial' }, 'retro', 21),
    ps('blob', 'Pebble blob', 'blob', { points: 6, wobble: 0.35 }, { palette: 'mint', fill: 'solid' }, 'organic shape', 14),
    ps('blob-layers', 'Layered blob', 'blob', { points: 7, wobble: 0.5, layers: 3 }, { palette: 'sorbet' }, 'splash', 3),
    ps('topo', 'Topographic', 'topo', {}, { palette: 'ink', sw: 2.5, stroke: '#111111' }, 'map contour lines', 17),
    ps('topo-sq', 'Contour tile', 'topo', { levels: 11, scale: 1.2, detail: 2, shape: 'square' }, { palette: 'moss', bgOn: true, sw: 2, stroke: '#2F4B26' }, 'terrain', 2),
    ps('interference', 'Two ripples', 'interference', {}, { palette: 'cobalt', fill: 'solid', bgOn: true }, 'pond waves', 1),
    ps('interference-3', 'Three sources', 'interference', { sources: 3, wave: 0.12, spacing: 0.5 }, { palette: 'night', fill: 'solid', bgOn: true }, 'pattern', 1),
    ps('chladni', 'Chladni plate', 'chladni', { n: 3, m: 5 }, { palette: 'ink', fill: 'solid' }, 'sand sound cymatics', 1),
    ps('chladni-round', 'Round plate', 'chladni', { n: 2, m: 7, weight: 0.14, shape: 'circle' }, { palette: 'clay', fill: 'solid' }, 'cymatics', 1),
    ps('standing', 'Standing wave', 'standing', { lines: 16, harm: 3 }, { palette: 'harbour', sw: 3, stroke: '#1D3557' }, 'string harmonic', 1),
    ps('standing-stack', 'Wave stack', 'standing', { lines: 22, harm: 2, amp: 0.4, stack: 0.85 }, { palette: 'neon', bgOn: true, sw: 3, stroke: '#FF5FD0' }, 'lines', 1),
    ps('moire', 'Moiré rings', 'moire', {}, { palette: 'ink', sw: 2.5, stroke: '#111111' }, 'optical', 1),
    ps('moire-lines', 'Moiré lines', 'moire', { type: 'lines', count: 22, angle: 7 }, { palette: 'cobalt', bgOn: true, sw: 2.2, stroke: '#FFFFFF' }, 'optical', 1),
    ps('koch', 'Koch snowflake', 'fractal', { type: 'koch', iter: 4 }, { palette: 'harbour', fill: 'solid', strokeOn: false }, 'snow winter', 1),
    ps('hilbert', 'Hilbert curve', 'fractal', { type: 'hilbert', iter: 5 }, { palette: 'ink', sw: 4, stroke: '#111111' }, 'maze line', 1),
    ps('dragon', 'Dragon curve', 'fractal', { type: 'dragon', iter: 11 }, { palette: 'clay', sw: 3, stroke: '#C8553D' }, 'paper folding', 1),
    ps('fern', 'Fern', 'fractal', { type: 'plant', iter: 5 }, { palette: 'moss', sw: 2, stroke: '#2F4B26' }, 'plant leaf branch', 1)
  ];

  /* ---------- Style mixes: pairings that work, with the reason in one line ---------- */
  function ly(family, p, style, place, seed) {
    place = place || {};
    return { spec: spec(family, { p: p, seed: seed || 7, style: style }), x: place.x || 0, y: place.y || 0, w: place.w == null ? 1 : place.w, h: place.h == null ? 1 : place.h,
      fit: place.fit || 'meet', opacity: place.o == null ? 1 : place.o, blend: place.blend || 'normal', turn: place.turn || 0 };
  }
  function solid(c) { return { fill: 'solid', colors: [c, c, c, c], strokeOn: false }; }
  function line(c, w) { return { fill: 'none', strokeOn: true, stroke: c, sw: w || 3 }; }
  function mx(id, name, note, w, h, bg, layers, tags) { return { id: id, name: name, note: note, tags: tags || '', mix: cleanMix({ kind: 'mix', name: name, w: w, h: h, bg: bg, layers: layers }) }; }
  var MIXES = [
    mx('mix-bauhaus-burst', 'Bauhaus burst', 'A strict grid needs one thing that breaks it: the toothed badge is the only warm colour and the only edge that is not a quarter turn.', 1000, 1250, '#1A3DB8', [
      ly('tiles', { cols: 4, rows: 5, set: 'bauhaus', big: 0.3, backs: 0.25, gap: 0, density: 0.92 }, { palette: 'cobalt', fill: 'palette', bgOn: false }, { fit: 'slice' }, 11),
      ly('star', { points: 22, inner: 0.84, round: 0.25 }, solid('#F2C14E'), { x: 0.56, y: 0.05, w: 0.38, h: 0.38 })], 'poster grid badge'),
    mx('mix-topo-bloom', 'Topo bloom', 'Thin lines and one solid mass: the eye lands on the blob first, then reads the map. The lines keep to the deep green; the blob takes the only warm hue.', 1000, 1000, '#E6F2EC', [
      ly('topo', { levels: 9, scale: 1, detail: 2, shape: 'square' }, line('#174D3C', 2.6), { fit: 'slice', o: 0.9 }, 17),
      ly('blob', { points: 7, wobble: 0.45 }, solid('#F4A259'), { x: 0.22, y: 0.22, w: 0.56, h: 0.56, blend: 'multiply' }, 14)], 'organic calm'),
    mx('mix-seed-squircle', 'Seeds in a squircle', 'A soft container makes fine texture feel deliberate: the sunflower dots stay inside a calm squircle, and screen blending lets them glow on the night colour.', 1000, 1000, '#0F1024', [
      ly('squircle', { n: 4.2 }, { palette: 'night', fill: 'radial', colors: ['#1B1D3A', '#FF5E5B', '#3A3D7A', '#FFD166'], strokeOn: false }, { x: 0.1, y: 0.1, w: 0.8, h: 0.8 }),
      ly('phyllotaxis', { count: 520, size: 0.75, growth: 0.6, bands: 'spiral' }, { palette: 'night', fill: 'palette' }, { x: 0.18, y: 0.18, w: 0.64, h: 0.64, blend: 'screen' })], 'dots glow night'),
    mx('mix-rose-moire', 'Rose on moiré', 'Optical texture behind, one bold figure in front. The moiré is kept light and grey so it hums without competing with the red rose.', 1000, 1000, '#FFFFFF', [
      ly('moire', { type: 'circles', count: 40, offset: 0.1 }, line('#9A9A9A', 1.6), { fit: 'slice', o: 0.75 }),
      ly('rose', { n: 5, d: 1 }, solid('#E63946'), { x: 0.2, y: 0.2, w: 0.6, h: 0.6, blend: 'multiply' })], 'optical bold'),
    mx('mix-pebbles-goo', 'Pebbles and drops', 'Two organic families that share no edges: angular-but-soft Voronoi cells below, liquid metaballs above in the lightest tone so the layers separate.', 1000, 1000, '#EFEBE0', [
      ly('voronoi', { cells: 30, gap: 14, round: 0.7, relax: 2, shape: 'square' }, { palette: 'moss', fill: 'palette' }, { fit: 'slice', o: 0.95 }, 9),
      ly('metaballs', { balls: 7, size: 1.1, spread: 0.9, goo: 1.1 }, solid('#F7F3EA'), { x: 0.15, y: 0.15, w: 0.7, h: 0.7 }, 6)], 'natural stones'),
    mx('mix-arches-spiral', 'Arches and a spiral', 'Arches are all about the quarter circle; the golden spiral is built from quarter circles too, so one dark line ties the whole sheet together.', 1000, 1250, '#F4EADB', [
      ly('tiles', { cols: 4, rows: 5, set: 'arches', big: 0.2, backs: 0.3, gap: 0 }, { palette: 'clay', fill: 'palette' }, { fit: 'slice' }, 23),
      ly('spiral', { type: 'golden', turns: 3.25 }, line('#2D3047', 16), { x: 0.08, y: 0.12, w: 0.84, h: 0.76 })], 'mid century'),
    mx('mix-flower-field', 'Flower field', 'Repeat a shape small as texture, then show it once, huge: scale contrast does the work and the palette stays one family.', 1000, 1000, '#FFF3EE', [
      ly('cool', { shape: 'flower-3', count: 49, turn: 'shuffle', colour: 'shuffle', gap: 20 }, { palette: 'sorbet', fill: 'palette' }, { fit: 'slice', o: 0.28 }, 4),
      ly('cool', { shape: 'flower-3', count: 1 }, solid('#6C4CF5'), { x: 0.2, y: 0.2, w: 0.6, h: 0.6 })], 'playful pattern'),
    mx('mix-chladni-sun', 'Chladni sun', 'A warm disc behind a dark line figure reads like sand on a glowing plate; multiply keeps the lines crisp where they cross the sun.', 1000, 1000, '#ECE2D2', [
      ly('squircle', { n: 2 }, solid('#E5989B'), { x: 0.12, y: 0.12, w: 0.76, h: 0.76 }),
      ly('chladni', { n: 2, m: 7, weight: 0.08, shape: 'circle' }, solid('#3B2A2D'), { x: 0.12, y: 0.12, w: 0.76, h: 0.76, blend: 'multiply' })], 'cymatics warm'),
    mx('mix-pendulum-stars', 'Pendulum and stars', 'One fine continuous line needs a few small solid accents to anchor it. Keep accents to the corners so the drawing keeps the centre.', 1000, 1250, '#170F2B', [
      ly('harmonograph', { ratio: '3:2', detune: 0.005, damping: 0.0035, phase: 70 }, line('#B48CFF', 1.6), { x: 0.06, y: 0.12, w: 0.88, h: 0.76 }, 12),
      ly('squircle', { n: 0.7, rotate: 45 }, solid('#FFC45E'), { x: 0.74, y: 0.06, w: 0.18, h: 0.18 }),
      ly('squircle', { n: 0.7, rotate: 45 }, solid('#FF5FD0'), { x: 0.1, y: 0.8, w: 0.1, h: 0.1 })], 'music night'),
    mx('mix-ripple-moon', 'Ripple swirl', 'Ripples radiate, the swirl sits still: one calm solid shape over an energetic field, in two colours only.', 1000, 1000, '#1A3DB8', [
      ly('interference', { sources: 2, wave: 0.14, spacing: 0.5, shape: 'square' }, solid('#2B50D6'), { fit: 'slice' }),
      ly('cool', { shape: 'moon-1', count: 1 }, solid('#F2C14E'), { x: 0.25, y: 0.25, w: 0.5, h: 0.5 })], 'waves calm'),
    mx('mix-fern-arch', 'Fern in an arch', 'A botanical line drawing framed by one architectural shape, the look of a museum print. The frame is pale so the fern stays the subject.', 800, 1000, '#F6F1E7', [
      ly('pieces', { piece: 'arch', count: 1, gap: 0 }, solid('#8EC5CC'), { x: 0.12, y: 0.08, w: 0.76, h: 0.84 }),
      ly('fractal', { type: 'plant', iter: 5 }, line('#1D3557', 2.2), { x: 0.2, y: 0.22, w: 0.6, h: 0.66 })], 'botanical print'),
    mx('mix-wave-dome', 'Wave dome', 'Stacked lines become a horizon when one solid half circle rises behind them: a sunset from two families and three colours.', 1000, 1250, '#F4EADB', [
      ly('pieces', { piece: 'half', count: 1, turn: 2 }, solid('#F2A65A'), { x: 0.18, y: 0.16, w: 0.64, h: 0.36 }),
      ly('standing', { lines: 22, harm: 2, amp: 0.35, stack: 0.9 }, line('#C8553D', 7), { x: 0.06, y: 0.4, w: 0.88, h: 0.54 })], 'sunset retro')
  ];

  /* ---------- Quality gate: rasterise what we emit, then measure it ----------
     raster(svgString, n) draws the small SVG subset this file writes (svg, g, rect, path, gradients; nested svg with
     viewBox and meet/slice; rotate transforms; opacity; even-odd) on an n-pixel grid, with no DOM, so the same check
     runs in the page, in Node and in tests. measure() turns the pixels into a few numbers a designer would look at;
     verdict() compares them with the family's profile (QUALITY defaults, overridden by a family's `q`). */
  function parsePath(d, M, out) {
    var i = 0, n = d.length, cmd = '', x = 0, y = 0, sx = 0, sy = 0, cx = 0, cy = 0, qx = 0, qy = 0, cur = null, prev = '';
    function ws() { while (i < n) { var c = d.charCodeAt(i); if (c === 32 || c === 44 || c === 9 || c === 10 || c === 13) i++; else break; } }
    function num() { ws(); var m = /^[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?/.exec(d.substr(i, 40)); if (!m) return NaN; i += m[0].length; return +m[0]; }
    function flag() { ws(); var c = d[i]; if (c === '0' || c === '1') { i++; return +c; } return NaN; }
    function put(px, py) { cur.push([M[0] * px + M[2] * py + M[4], M[1] * px + M[3] * py + M[5]]); }
    function start(px, py) { cur = []; out.push(cur); put(px, py); }
    function quad(x0, y0, x1, y1, x2, y2) { for (var k = 1; k <= 8; k++) { var t = k / 8, u = 1 - t; put(u * u * x0 + 2 * u * t * x1 + t * t * x2, u * u * y0 + 2 * u * t * y1 + t * t * y2); } }
    function cub(x0, y0, x1, y1, x2, y2, x3, y3) { for (var k = 1; k <= 10; k++) { var t = k / 10, u = 1 - t; put(u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3); } }
    function ang(ux, uy, vx, vy) { return Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy); }
    function arc(x1, y1, rx, ry, phi, fa, fs, x2, y2) {
      rx = Math.abs(rx); ry = Math.abs(ry);
      if (!rx || !ry) { put(x2, y2); return; }
      var c = Math.cos(phi), s = Math.sin(phi), dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, xp = c * dx + s * dy, yp = -s * dx + c * dy;
      var lam = xp * xp / (rx * rx) + yp * yp / (ry * ry); if (lam > 1) { lam = Math.sqrt(lam); rx *= lam; ry *= lam; }
      var nu = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp, de = rx * rx * yp * yp + ry * ry * xp * xp;
      var co = Math.sqrt(Math.max(0, nu / (de || 1e-12))) * (fa === fs ? -1 : 1), cxp = co * rx * yp / ry, cyp = -co * ry * xp / rx;
      var ccx = c * cxp - s * cyp + (x1 + x2) / 2, ccy = s * cxp + c * cyp + (y1 + y2) / 2;
      var t1 = ang(1, 0, (xp - cxp) / rx, (yp - cyp) / ry), dt = ang((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
      if (!fs && dt > 0) dt -= TAU; else if (fs && dt < 0) dt += TAU;
      var k = Math.max(2, Math.ceil(Math.abs(dt) / (Math.PI / 12)));
      for (var j = 1; j <= k; j++) { var t = t1 + dt * j / k; put(ccx + rx * Math.cos(t) * c - ry * Math.sin(t) * s, ccy + rx * Math.cos(t) * s + ry * Math.sin(t) * c); }
    }
    var guard = 0;
    while (i < n && guard++ < 2e6) {
      ws(); if (i >= n) break;
      var ch = d[i];
      if (/[A-Za-z]/.test(ch)) { cmd = ch; i++; if (cmd === 'Z' || cmd === 'z') { if (cur) { x = sx; y = sy; cur.closed = true; } prev = cmd; continue; } }
      else if (!cmd) break;
      var rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase(), ox = rel ? x : 0, oy = rel ? y : 0, a, b, e, g, h2, k2, at = i;
      if (C === 'M') { a = num() + ox; b = num() + oy; if (isNaN(a + b)) break; start(a, b); x = sx = a; y = sy = b; cmd = rel ? 'l' : 'L'; }
      else if (C === 'L') { a = num() + ox; b = num() + oy; if (isNaN(a + b)) break; if (!cur) start(x, y); put(a, b); x = a; y = b; }
      else if (C === 'H') { a = num() + ox; if (isNaN(a)) break; if (!cur) start(x, y); put(a, y); x = a; }
      else if (C === 'V') { b = num() + oy; if (isNaN(b)) break; if (!cur) start(x, y); put(x, b); y = b; }
      else if (C === 'C' || C === 'S') {
        if (C === 'C') { a = num() + ox; b = num() + oy; } else { a = /[CcSs]/.test(prev) ? 2 * x - cx : x; b = /[CcSs]/.test(prev) ? 2 * y - cy : y; }
        e = num() + ox; g = num() + oy; h2 = num() + ox; k2 = num() + oy; if (isNaN(a + b + e + g + h2 + k2)) break;
        if (!cur) start(x, y); cub(x, y, a, b, e, g, h2, k2); cx = e; cy = g; x = h2; y = k2;
      } else if (C === 'Q' || C === 'T') {
        if (C === 'Q') { a = num() + ox; b = num() + oy; } else { a = /[QqTt]/.test(prev) ? 2 * x - qx : x; b = /[QqTt]/.test(prev) ? 2 * y - qy : y; }
        e = num() + ox; g = num() + oy; if (isNaN(a + b + e + g)) break;
        if (!cur) start(x, y); quad(x, y, a, b, e, g); qx = a; qy = b; x = e; y = g;
      } else if (C === 'A') {
        a = num(); b = num(); e = num(); var fa = flag(), fs = flag(); h2 = num() + ox; k2 = num() + oy; if (isNaN(a + b + e + fa + fs + h2 + k2)) break;
        if (!cur) start(x, y); arc(x, y, a, b, e * Math.PI / 180, fa, fs, h2, k2); x = h2; y = k2;
      } else break;
      if (i === at) break;
      prev = cmd;
    }
    return out;
  }
  function attrs(s) { var o = {}, m, re = /([\w:-]+)="([^"]*)"/g; while ((m = re.exec(s))) o[m[1]] = m[2]; return o; }
  function hexRgb(h) { return HEX.test(h) ? [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)] : null; }
  function mul(A, B) { return [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]]; }
  function inv(A) { var det = A[0] * A[3] - A[1] * A[2] || 1e-12; return [A[3] / det, -A[1] / det, -A[2] / det, A[0] / det, (A[2] * A[5] - A[3] * A[4]) / det, (A[1] * A[4] - A[0] * A[5]) / det]; }
  function raster(svgStr, n, backdrop) {
    /* drawn at twice the size, then averaged down, so dots and hairlines smaller than a pixel still count */
    n = n || 96;
    var big = rasterAt(svgStr, n * 2, backdrop), W = Math.max(1, big.w >> 1), H = Math.max(1, big.h >> 1), px = new Float32Array(W * H * 3);
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) for (var c = 0; c < 3; c++) {
      var a = ((2 * y) * big.w + 2 * x) * 3 + c, b = a + 3, d = a + big.w * 3, e = d + 3;
      px[(y * W + x) * 3 + c] = (big.px[a] + big.px[b] + big.px[d] + big.px[e]) / 4;
    }
    return { w: W, h: H, px: px, bg: big.bg, vb: big.vb };
  }
  function rasterAt(svgStr, n, backdrop) {
    var root = /<svg[^>]*viewBox="([^"]+)"/.exec(svgStr), vb = root ? root[1].split(/[\s,]+/).map(Number) : [0, 0, 1000, 1000];
    var sc = n / Math.max(vb[2], vb[3]), W = Math.max(1, Math.round(vb[2] * sc)), H = Math.max(1, Math.round(vb[3] * sc));
    var back = hexRgb(backdrop || '#EDEDED'), px = new Float32Array(W * H * 3), bgSet = null, grads = {}, stack = [];
    for (var q = 0; q < W * H; q++) { px[q * 3] = back[0]; px[q * 3 + 1] = back[1]; px[q * 3 + 2] = back[2]; }
    var st = { M: [sc, 0, 0, sc, -vb[0] * sc, -vb[1] * sc], fill: '#000000', stroke: 'none', sw: 1, rule: 'nonzero', op: 1, blend: 'normal' };
    function inherit(a, base) {
      var s = { M: base.M, fill: base.fill, stroke: base.stroke, sw: base.sw, rule: base.rule, op: base.op, blend: base.blend };
      if (a.fill) s.fill = a.fill;
      if (a.stroke) s.stroke = a.stroke;
      if (a['stroke-width']) s.sw = +a['stroke-width'];
      if (a['fill-rule']) s.rule = a['fill-rule'];
      if (a.opacity) s.op = base.op * +a.opacity;
      if (a.style && /mix-blend-mode:\s*([\w-]+)/.test(a.style)) s.blend = /mix-blend-mode:\s*([\w-]+)/.exec(a.style)[1];
      if (a.transform) { var r = /rotate\(([-\d.e]+)\s+([-\d.e]+)\s+([-\d.e]+)\)/.exec(a.transform); if (r) { var t = +r[1] * Math.PI / 180, c = Math.cos(t), sn = Math.sin(t), X = +r[2], Y = +r[3]; s.M = mul(s.M, [c, sn, -sn, c, X - c * X + sn * Y, Y - sn * X - c * Y]); } }
      return s;
    }
    function paintAt(k, rgb, a, blend) {
      if (a <= 0) return;
      var o = k * 3, r = rgb[0], g = rgb[1], b = rgb[2];
      if (blend === 'multiply') { r = r * px[o] / 255; g = g * px[o + 1] / 255; b = b * px[o + 2] / 255; }
      else if (blend === 'screen') { r = 255 - (255 - r) * (255 - px[o]) / 255; g = 255 - (255 - g) * (255 - px[o + 1]) / 255; b = 255 - (255 - b) * (255 - px[o + 2]) / 255; }
      px[o] += (r - px[o]) * a; px[o + 1] += (g - px[o + 1]) * a; px[o + 2] += (b - px[o + 2]) * a;
    }
    function colourFn(fill, s) {
      var m = /^url\(#([^)]+)\)$/.exec(fill || '');
      if (m && grads[m[1]]) {
        var G = grads[m[1]], I = inv(s.M);
        return function (X, Y) {
          var ux = I[0] * X + I[2] * Y + I[4], uy = I[1] * X + I[3] * Y + I[5], t;
          if (G.kind === 'l') { var dx = G.x2 - G.x1, dy = G.y2 - G.y1; t = ((ux - G.x1) * dx + (uy - G.y1) * dy) / (dx * dx + dy * dy || 1); }
          else t = Math.hypot(ux - G.cx, uy - G.cy) / (G.r || 1);
          t = clamp(t, 0, 1);
          return [G.a[0] + (G.b[0] - G.a[0]) * t, G.a[1] + (G.b[1] - G.a[1]) * t, G.a[2] + (G.b[2] - G.a[2]) * t];
        };
      }
      var rgb = hexRgb(fill);
      return rgb ? function () { return rgb; } : null;
    }
    function fillPolys(polys, rule, col, op, blend) {
      var rows = [];
      for (var j = 0; j < H; j++) rows.push([]);
      polys.forEach(function (P) {
        for (var e = 0, L = P.length; e < L; e++) {
          var A = P[e], B = P[(e + 1) % L];
          if (A[1] === B[1]) continue;
          var dir = B[1] > A[1] ? 1 : -1, y0 = Math.min(A[1], B[1]), y1 = Math.max(A[1], B[1]);
          for (var j = Math.max(0, Math.ceil(y0 - 0.5)); j < H && j + 0.5 < y1; j++) {
            var yy = j + 0.5; if (yy < y0) continue;
            rows[j].push([A[0] + (B[0] - A[0]) * (yy - A[1]) / (B[1] - A[1]), dir]);
          }
        }
      });
      for (var j = 0; j < H; j++) {
        var R0 = rows[j]; if (!R0.length) continue;
        R0.sort(function (a, b) { return a[0] - b[0]; });
        var w = 0;
        for (var k = 0; k < R0.length - 1; k++) {
          w += R0[k][1];
          var inside = rule === 'evenodd' ? (k + 1) % 2 === 1 : w !== 0;
          if (!inside) continue;
          for (var i = Math.max(0, Math.ceil(R0[k][0] - 0.5)); i < W && i + 0.5 < R0[k + 1][0]; i++) paintAt(j * W + i, col(i + 0.5, j + 0.5), op, blend);
        }
      }
    }
    function strokePolys(polys, rgb, w, op, blend) {
      /* ink per pixel = stroke length inside it x width; thin lines tint, thick lines cover */
      var acc = new Float32Array(W * H), hit = [];
      polys.forEach(function (P) {
        var L = P.length, last = P.closed ? L : L - 1;
        for (var e = 0; e < last; e++) {
          var A = P[e], B = P[(e + 1) % L], len = Math.hypot(B[0] - A[0], B[1] - A[1]), steps = Math.max(1, Math.ceil(len * 2));
          for (var k = 0; k < steps; k++) {
            var t = (k + 0.5) / steps, X = A[0] + (B[0] - A[0]) * t, Y = A[1] + (B[1] - A[1]) * t, rad = w / 2;
            var xa = Math.floor(X - rad), xb = Math.floor(X + rad), ya = Math.floor(Y - rad), yb = Math.floor(Y + rad);
            if (w <= 1) { xa = xb = Math.floor(X); ya = yb = Math.floor(Y); }
            var share = (len / steps) * w / ((xb - xa + 1) * (yb - ya + 1));
            for (var yy = ya; yy <= yb; yy++) for (var xx = xa; xx <= xb; xx++) {
              if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
              var id = yy * W + xx; if (!acc[id]) hit.push(id); acc[id] += share;
            }
          }
        }
      });
      hit.forEach(function (id) { paintAt(id, rgb, Math.min(1, acc[id]) * op, blend); });
    }
    var re = /<(\/?)(\w+)([^>]*?)(\/?)>/g, m, depth = 0, gradCur = null;
    while ((m = re.exec(svgStr))) {
      var close = m[1] === '/', tag = m[2], self = m[4] === '/', a = close ? {} : attrs(m[3]);
      if (tag === 'title' || tag === 'defs') continue;
      if (tag === 'linearGradient' || tag === 'radialGradient') {
        if (close) { gradCur = null; continue; }
        gradCur = grads[a.id] = tag === 'linearGradient' ? { kind: 'l', x1: +a.x1, y1: +a.y1, x2: +a.x2, y2: +a.y2 } : { kind: 'r', cx: +a.cx, cy: +a.cy, r: +a.r };
        continue;
      }
      if (tag === 'stop') { if (gradCur) { var c0 = hexRgb(a['stop-color']) || [0, 0, 0]; if (!gradCur.a) gradCur.a = c0; gradCur.b = c0; } continue; }
      if (close) { if (tag === 'g' || tag === 'svg') st = stack.pop() || st; continue; }
      if (tag === 'svg') {
        if (!depth++) { continue; }
        var ns = inherit(a, st), v = (a.viewBox || '0 0 1 1').split(/[\s,]+/).map(Number), X0 = +a.x || 0, Y0 = +a.y || 0, Wd = +a.width || v[2], Hd = +a.height || v[3];
        var slice = /slice/.test(a.preserveAspectRatio || ''), k0 = slice ? Math.max(Wd / v[2], Hd / v[3]) : Math.min(Wd / v[2], Hd / v[3]);
        ns.M = mul(ns.M, [k0, 0, 0, k0, X0 + (Wd - v[2] * k0) / 2 - v[0] * k0, Y0 + (Hd - v[3] * k0) / 2 - v[1] * k0]);
        stack.push(st); if (!self) st = ns; continue;
      }
      if (tag === 'g') { if (self) continue; stack.push(st); st = inherit(a, st); continue; }
      if (tag === 'rect') {
        var s2 = inherit(a, st), rx = +a.x || 0, ry = +a.y || 0, rw = +a.width, rh = +a.height, col = colourFn(s2.fill, s2);
        var poly2 = [[rx, ry], [rx + rw, ry], [rx + rw, ry + rh], [rx, ry + rh]].map(function (p) { return [s2.M[0] * p[0] + s2.M[2] * p[1] + s2.M[4], s2.M[1] * p[0] + s2.M[3] * p[1] + s2.M[5]]; });
        if (col) { fillPolys([poly2], 'nonzero', col, s2.op, s2.blend); if (!bgSet && stack.length <= 1) bgSet = hexRgb(s2.fill); }
        continue;
      }
      if (tag === 'path' && a.d) {
        var s3 = inherit(a, st), polys = parsePath(a.d, s3.M, []).filter(function (P) { return P.length > 1; });
        var fc = s3.fill === 'none' ? null : colourFn(s3.fill, s3);
        if (fc) fillPolys(polys, s3.rule, fc, s3.op, s3.blend);
        var sc2 = hexRgb(s3.stroke);
        if (sc2 && s3.sw > 0) strokePolys(polys, sc2, s3.sw * Math.sqrt(Math.abs(s3.M[0] * s3.M[3] - s3.M[1] * s3.M[2])), s3.op, s3.blend);
      }
    }
    return { w: W, h: H, px: px, bg: bgSet || back, vb: vb };
  }
  function lum(c) { var f2 = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f2(c[0]) + 0.7152 * f2(c[1]) + 0.0722 * f2(c[2]); }
  function cdist(a, b) { var rm = (a[0] + b[0]) / 2, dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2]; return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db) / 3; }
  /* measure -> { ink, dominant, colours, edges, pairDist, aspect }
     ink: share of the frame that differs visibly from the backdrop; dominant: share of the most common colour;
     colours: colours covering at least 2%; edges: share of neighbouring pixel pairs that differ visibly (structure);
     pairDist: the weakest colour difference among borders between main colours (each 2%+ of the frame, blends left out) that make up
     at least 4% of those borders (contrast between touching areas; 255 when no two main colours touch). */
  function measure(R) {
    var W = R.w, H = R.h, px = R.px, N = W * H, bins = {}, ink = 0, bg = R.bg;
    function at(k) { return [px[k * 3], px[k * 3 + 1], px[k * 3 + 2]]; }
    function bin(c) { return (c[0] >> 5) * 64 + (c[1] >> 5) * 8 + (c[2] >> 5); }
    var keys = new Int32Array(N), rep = {};
    for (var k = 0; k < N; k++) {
      var c = at(k), b = bin(c); keys[k] = b; bins[b] = (bins[b] || 0) + 1; if (!rep[b]) rep[b] = c;
      if (cdist(c, bg) > 14) ink++;
    }
    var counts = Object.keys(bins).map(function (b) { return bins[b]; }).sort(function (a, b) { return b - a; });
    /* main colours cover 2%+; one that is just a blend of two bigger main colours (soft edges, thin gaps) is not its own colour */
    var mains = Object.keys(bins).filter(function (b) { return bins[b] >= N * 0.02; }).sort(function (a, b) { return bins[b] - bins[a]; }), main = {};
    mains.forEach(function (b, i) {
      var c = rep[b], blend = false;
      for (var x = 0; x < i && !blend; x++) for (var y = x + 1; y < i && !blend; y++) {
        var A = rep[mains[x]], B = rep[mains[y]], d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], L = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1;
        var t = ((c[0] - A[0]) * d[0] + (c[1] - A[1]) * d[1] + (c[2] - A[2]) * d[2]) / L;
        if (t > 0.12 && t < 0.88 && bins[b] < Math.min(bins[mains[x]], bins[mains[y]]) && cdist(c, [A[0] + d[0] * t, A[1] + d[1] * t, A[2] + d[2] * t]) < 12) blend = true;
      }
      if (!blend) main[b] = 1;
    });
    var edges = 0, pairs = 0, pc = {};
    function edge(k1, k2) {
      pairs++;
      if (keys[k1] === keys[k2]) return;
      var d = cdist(at(k1), at(k2)); if (d <= 14) return;
      edges++;
      if (!main[keys[k1]] || !main[keys[k2]]) return; /* soft edge pixels are not colours of their own */
      var a = Math.min(keys[k1], keys[k2]), b = Math.max(keys[k1], keys[k2]), id = a + ':' + b; pc[id] = (pc[id] || 0) + 1;
    }
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) { var i0 = y * W + x; if (x < W - 1) edge(i0, i0 + 1); if (y < H - 1) edge(i0, i0 + W); }
    var minPair = Infinity, major = 0;
    Object.keys(pc).forEach(function (id) { major += pc[id]; });
    Object.keys(pc).forEach(function (id) {
      if (pc[id] < major * 0.04) return;
      var ab = id.split(':'), d = cdist(rep[ab[0]], rep[ab[1]]);
      if (d < minPair) minPair = d;
    });
    return { ink: ink / N, dominant: counts[0] / N, colours: counts.filter(function (v) { return v >= N * 0.02; }).length, edges: edges / Math.max(1, pairs),
      pairDist: isFinite(minPair) ? minPair : 255, aspect: Math.min(R.vb[2], R.vb[3]) / Math.max(R.vb[2], R.vb[3]) };
  }
  /* Default profile per kind. A family may override any key with `q: {...}`; `q.multi` keys apply only in Mix fill. */
  var QUALITY = {
    fill: { ink: [0.12, 0.985], dominant: 0.97, edges: [0.006, 0.42], aspect: 0.3, pairDist: 22, colours: 1 },
    line: { ink: [0.05, 0.75], dominant: 0.97, edges: [0.02, 0.6], aspect: 0.3, pairDist: 0, colours: 1 },
    multi: { dominant: 0.78, colours: 3 }
  };
  function profile(F, kind, style) {
    var base = QUALITY[kind === 'line' ? 'line' : 'fill'], q = F.q || {}, o = {};
    Object.keys(base).forEach(function (k) { o[k] = base[k]; });
    if (style.fill === 'palette' && F.multi) Object.keys(QUALITY.multi).forEach(function (k) { o[k] = QUALITY.multi[k]; });
    Object.keys(q).forEach(function (k) { if (k !== 'multi') o[k] = q[k]; });
    if (style.fill === 'palette' && q.multi) Object.keys(q.multi).forEach(function (k) { o[k] = q.multi[k]; });
    return o;
  }
  /* quality(spec | mix, opts) -> { ok, score, fails:[text], m: metrics }. score 0 is perfect; each failed rule adds how far off it is.
     opts.backdrop judges a shape without its backdrop on that colour instead of its palette's (the studio's light canvas is #EDEDED). */
  function quality(s, opts) {
    opts = opts || {};
    var fails = [], score = 0, out, m, pr, kind;
    function fail(why, by) { fails.push(why); score += 1 + Math.max(0, by || 0); }
    try { out = svg(s, { fast: opts.fast }); } catch (e) { return { ok: false, score: 99, fails: ['throws: ' + e.message], m: null }; }
    if (/NaN|Infinity|undefined/.test(out)) fail('bad number');
    /* mixes are composed on purpose and may use tone-on-tone texture, so contrast between touching colours is not judged */
    if (s && s.kind === 'mix') { pr = { ink: [0.15, 1], dominant: 0.93, edges: [0.01, 0.5], aspect: 0, pairDist: 0, colours: 2 }; }
    else {
      s = clean(s);
      var G = build(s), F = BY[s.family];
      kind = G.kind;
      if (!G.parts.length) fail('nothing drawn', 5);
      pr = profile(F, kind, s.style);
    }
    /* a shape without its backdrop is judged on its palette's backdrop, the colour it was picked to sit on */
    var bd = s.kind === 'mix' ? (s.bgOn !== false ? s.bg : '#EDEDED') : s.style.bgOn || !opts.backdrop ? s.style.bg : opts.backdrop;
    if (s.kind !== 'mix' && s.style.strokeOn && kind === 'line' && cdist(hexRgb(s.style.stroke), hexRgb(bd)) < 40) fail('line colour too close to the backdrop');
    m = measure(raster(out, opts.n || 96, HEX.test(bd) ? bd : '#EDEDED'));
    if (m.ink < pr.ink[0]) fail('nearly blank', (pr.ink[0] - m.ink) * 10);
    if (m.ink > pr.ink[1]) fail('flooded', (m.ink - pr.ink[1]) * 10);
    if (m.dominant > pr.dominant) fail('one colour takes over', (m.dominant - pr.dominant) * 10);
    if (m.colours < pr.colours) fail('too few colours', pr.colours - m.colours);
    if (m.edges < pr.edges[0]) fail('too little detail', (pr.edges[0] - m.edges) * 40);
    if (m.edges > pr.edges[1]) fail('too busy', (m.edges - pr.edges[1]) * 10);
    if (m.aspect < pr.aspect) fail('too thin', (pr.aspect - m.aspect) * 10);
    if (m.pairDist < pr.pairDist) fail('neighbours too alike', (pr.pairDist - m.pairDist) / 10);
    if (s.kind !== 'mix' && BY[s.family].check) { var extra = BY[s.family].check(s.p, build(s), m); if (extra) fail(extra, 1); }
    return { ok: !fails.length, score: score, fails: fails, m: m };
  }

  LE.shapes = {
    __ready: true,
    families: FAMILIES, byId: BY, palettes: PALETTES, presets: PRESETS, pieces: PIECES, pieceSets: PIECE_SETS,
    spec: spec, clean: clean, build: build, svg: svg, render: render, sheet: sheet, random: random,
    mixes: MIXES, compose: compose, cleanMix: cleanMix, blends: BLENDS,
    presetSpec: function (pr) { return spec(pr.family, { p: pr.p, seed: pr.seed, style: pr.style }); },
    rng: rng, randomRaw: randomRaw, quality: quality, raster: raster, measure: measure, QUALITY: QUALITY
  };
})(typeof window !== 'undefined' ? window : this);

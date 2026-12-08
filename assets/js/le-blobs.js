/* JustEdit: blurry gradient blobs. Soft decorative shapes (an organic blob, a cloud, a swoosh, a ring or loop, a dome,
   wisps, a mesh orb, a glow) filled with a 2â€“4 colour gradient, blurred to nothing at the edges, with optional fading and
   fine film grain, on a see-through background. A blob is plain data on an SVG layer (layer.gen):
     { kind: 'blob', v: 1, shape, seed, colors: [2â€“4 hex], grad: 'linear' | 'radial' | 'pieces', angle,
       complexity, smooth, size, thick, bend, blur, fade, grain, grainSize, ar }
   LE.blobs.svg(spec) draws it as one SVG (viewBox long side 1000, aspect `ar`); the same spec always gives the same
   picture, and the layer's own opacity and blend mode sit on top. Blur and grain are SVG filters (feGaussianBlur,
   feTurbulence), so the studio's preview, PNG/JPG/PDF export and a reopened file all rasterise the same markup.
   Round 5 adds eight organic families (shape 'lobed' | 'bean' | 'drop' | 'comma' | 'poly' | 'bumpy' | 'star' | 'arch'; FAM
   below): one smooth outline each from an implicit field, checked against thin necks, self-crossing, kinks, area and aspect
   (LE.blobs.inspect measures it), plus spec fields lobes, noise: 'stipple' (a dithered noise edge), grad: 'mesh', and fx
   (layers: echo outlines, contour ripples, a glitch outline, satellites, outline accents, one layer).
   275 presets (113 classic + 162 new) are compact parameter rows (no pictures). Our own code and data. No DOM needed: runs
   in Node and tests. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.blobs && LE.blobs.version) return;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function f1(v) { return String(Math.round(v * 10) / 10); }
  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % 999998 + 1; }
  function hex(c) {
    var m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(c || '').trim());
    if (!m) return null;
    var h = m[1].length === 3 ? m[1].split('').map(function (x) { return x + x; }).join('') : m[1];
    return '#' + h.toUpperCase();
  }
  /* Colour words for search ("blue", "pink"...), from the hue, lightness and saturation of a stop. */
  function hsl(c) {
    var h = hex(c) || '#808080', r = parseInt(h.slice(1, 3), 16) / 255, g = parseInt(h.slice(3, 5), 16) / 255, b = parseInt(h.slice(5, 7), 16) / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0, hu = 0;
    if (d) hu = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [hu * 60, s, l];
  }
  function colorWord(c) {
    var x = hsl(c), h = x[0], s = x[1], l = x[2];
    if (l > 0.93 || (s < 0.2 && l > 0.85)) return 'white';
    if (s < 0.14) return l < 0.25 ? 'black' : 'grey';
    if (l < 0.14) return 'black';
    if (h < 14 || h >= 345) return 'red';
    if (h < 40) return l > 0.75 ? 'peach' : 'orange';
    if (h < 66) return 'yellow';
    if (h < 160) return 'green';
    if (h < 200) return 'cyan';
    if (h < 250) return 'blue';
    if (h < 290) return 'purple';
    return 'pink';
  }
  function mixHex(a, b, t) {
    a = hex(a) || '#808080'; b = hex(b) || '#808080';
    var o = '#';
    for (var i = 1; i < 7; i += 2) { var v = Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t); o += ('0' + v.toString(16)).slice(-2); }
    return o.toUpperCase();
  }

  /* ---------- Paths ---------- */
  /* A smooth closed curve through points (Catmull-Rom as cubic BÃ©ziers). */
  function closed(pts, tension) {
    var n = pts.length, k = (tension == null ? 1 : tension) / 6;
    if (n < 3) return '';
    var at = function (i) { return pts[(i + n) % n]; };
    var d = 'M' + f1(pts[0][0]) + ' ' + f1(pts[0][1]);
    for (var i = 0; i < n; i++) {
      var p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      d += 'C' + f1(p1[0] + (p2[0] - p0[0]) * k) + ' ' + f1(p1[1] + (p2[1] - p0[1]) * k) + ' ' + f1(p2[0] - (p3[0] - p1[0]) * k) + ' ' + f1(p2[1] - (p3[1] - p1[1]) * k) + ' ' + f1(p2[0]) + ' ' + f1(p2[1]);
    }
    return d + 'Z';
  }
  function ellipsePts(cx, cy, rx, ry, n, wob, r) {
    var out = [], ph = r() * 6.283;
    for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2, k = 1 + wob * (Math.sin(a * 2 + ph) * 0.5 + (r() - 0.5) * 0.6); out.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); }
    return out;
  }
  /* A band along a centre line: widths per point; open bands taper to points, closed ones give an outer and an inner ring. */
  function band(line, widths, isClosed) {
    var n = line.length, L = [], R = [];
    for (var i = 0; i < n; i++) {
      var a = line[isClosed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = line[isClosed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      var tx = b[0] - a[0], ty = b[1] - a[1], m = Math.hypot(tx, ty) || 1, nx = -ty / m, ny = tx / m, w = widths[i] / 2;
      L.push([line[i][0] + nx * w, line[i][1] + ny * w]); R.push([line[i][0] - nx * w, line[i][1] - ny * w]);
    }
    return isClosed ? [L, R.reverse()] : [L.concat(R.reverse())];
  }

  /* ---------- Shapes: each returns pieces { rings: [[x,y]...][], i: colour index, op } in unit space (fitted later) ---------- */
  var SHAPES = [
    { id: 'blob', name: 'Blob', d: { complexity: 45, smooth: 65, size: 92, thick: 40, bend: 0, blur: 40, fade: 0, grain: 25, grainSize: 1.4, angle: 135, ar: 1, grad: 'linear' } },
    { id: 'cloud', name: 'Cloud', d: { complexity: 55, smooth: 70, size: 95, thick: 40, bend: 0, blur: 36, fade: 0, grain: 18, grainSize: 1.4, angle: 90, ar: 1.5, grad: 'pieces' } },
    { id: 'swoosh', name: 'Swoosh', d: { complexity: 30, smooth: 70, size: 95, thick: 50, bend: 45, blur: 28, fade: 15, grain: 18, grainSize: 1.4, angle: 0, ar: 1.6, grad: 'linear' } },
    { id: 'ring', name: 'Ring', d: { complexity: 35, smooth: 70, size: 90, thick: 40, bend: 35, blur: 26, fade: 0, grain: 18, grainSize: 1.4, angle: 45, ar: 1.2, grad: 'linear' } },
    { id: 'dome', name: 'Dome', d: { complexity: 25, smooth: 70, size: 95, thick: 40, bend: 0, blur: 34, fade: 0, grain: 22, grainSize: 1.4, angle: 90, ar: 1.4, grad: 'linear' } },
    { id: 'wisp', name: 'Wisps', d: { complexity: 55, smooth: 70, size: 95, thick: 30, bend: 20, blur: 26, fade: 25, grain: 14, grainSize: 1.4, angle: 0, ar: 1.8, grad: 'pieces' } },
    { id: 'orb', name: 'Mesh orb', d: { complexity: 25, smooth: 70, size: 92, thick: 40, bend: 0, blur: 18, fade: 0, grain: 28, grainSize: 1.4, angle: 135, ar: 1, grad: 'pieces' } },
    { id: 'glow', name: 'Glow', d: { complexity: 15, smooth: 80, size: 95, thick: 40, bend: 0, blur: 34, fade: 0, grain: 8, grainSize: 1.4, angle: 90, ar: 1, grad: 'radial' } },
    /* Organic families (v2): one smooth closed outline each, constraint-checked (see FAM). lobes: [min, max, label, names?] */
    { id: 'lobed', name: 'Lobes', v2: true, lobes: [2, 5, 'Lobes'], kw: 'lobes lobed peanut cloud organic fluid metaball bubble', d: { complexity: 45, smooth: 55, size: 92, thick: 50, bend: 0, blur: 24, fade: 0, grain: 18, grainSize: 1.4, angle: 135, ar: 1.25, grad: 'linear', lobes: 3 } },
    { id: 'bean', name: 'Bean', v2: true, kw: 'bean kidney organic fluid pill capsule', d: { complexity: 40, smooth: 60, size: 92, thick: 45, bend: 55, blur: 24, fade: 0, grain: 18, grainSize: 1.4, angle: 120, ar: 1.6, grad: 'linear' } },
    { id: 'drop', name: 'Drop', v2: true, lobes: [1, 2, 'Form', ['', 'Drop', 'Heart']], kw: 'drop teardrop water droplet heart love organic', d: { complexity: 35, smooth: 55, size: 92, thick: 45, bend: 0, blur: 22, fade: 0, grain: 18, grainSize: 1.4, angle: 90, ar: 0.8, grad: 'linear', lobes: 1 } },
    { id: 'comma', name: 'Comma', v2: true, kw: 'comma swirl tail curl tadpole paisley organic fluid', d: { complexity: 30, smooth: 55, size: 92, thick: 45, bend: 60, blur: 22, fade: 0, grain: 18, grainSize: 1.4, angle: 45, ar: 1.1, grad: 'linear' } },
    { id: 'poly', name: 'Pebble', v2: true, lobes: [3, 6, 'Corners'], kw: 'pebble rounded triangle square pentagon polygon stone soft', d: { complexity: 35, smooth: 55, size: 92, thick: 50, bend: 45, blur: 22, fade: 0, grain: 18, grainSize: 1.4, angle: 135, ar: 1, grad: 'linear', lobes: 3 } },
    { id: 'bumpy', name: 'Puffy', v2: true, lobes: [5, 12, 'Bumps'], kw: 'cloud bumpy puffy fluffy scalloped cumulus flower organic', d: { complexity: 40, smooth: 50, size: 92, thick: 50, bend: 0, blur: 22, fade: 0, grain: 18, grainSize: 1.4, angle: 90, ar: 1.4, grad: 'linear', lobes: 8 } },
    { id: 'star', name: 'Soft star', v2: true, lobes: [3, 8, 'Points'], kw: 'star sparkle spiky twinkle shine burst soft point', d: { complexity: 25, smooth: 45, size: 92, thick: 40, bend: 0, blur: 18, fade: 0, grain: 18, grainSize: 1.4, angle: 135, ar: 1, grad: 'radial', lobes: 4 } },
    { id: 'arch', name: 'Arch', v2: true, lobes: [1, 3, 'Form', ['', 'Arch', 'L shape', 'Hook']], kw: 'arch rainbow l-shape l shape horseshoe hook bend curve organic', d: { complexity: 25, smooth: 55, size: 92, thick: 50, bend: 40, blur: 20, fade: 0, grain: 18, grainSize: 1.4, angle: 0, ar: 1.4, grad: 'linear', lobes: 1 } }
  ];
  var SHAPE = {};
  SHAPES.forEach(function (s) { SHAPE[s.id] = s; });
  /* controls: [key, label, min, max, step]; which shapes use them. */
  var CONTROLS = {
    complexity: ['complexity', 'Complexity', 0, 100, 1], smooth: ['smooth', 'Smoothness', 0, 100, 1], size: ['size', 'Size', 30, 100, 1],
    thick: ['thick', 'Thickness', 5, 100, 1], bend: ['bend', 'Bend', -100, 100, 1], blur: ['blur', 'Blur', 0, 100, 1], fade: ['fade', 'Fade out', 0, 100, 1],
    grain: ['grain', 'Grain', 0, 100, 1], grainSize: ['grainSize', 'Grain size', 1, 4, 0.1], angle: ['angle', 'Direction', 0, 360, 1],
    lobes: ['lobes', 'Lobes', 1, 12, 1]
  };
  var USES = {
    blob: ['complexity', 'smooth', 'size'], cloud: ['complexity', 'smooth', 'size'], swoosh: ['complexity', 'thick', 'bend', 'size'],
    ring: ['complexity', 'thick', 'bend', 'size'], dome: ['complexity', 'smooth', 'size'], wisp: ['complexity', 'thick', 'bend', 'size'],
    orb: ['complexity', 'size'], glow: ['complexity', 'size'],
    lobed: ['lobes', 'complexity', 'smooth', 'size'], bean: ['bend', 'thick', 'complexity', 'smooth', 'size'], drop: ['lobes', 'thick', 'complexity', 'size'],
    comma: ['bend', 'thick', 'size'], poly: ['lobes', 'smooth', 'bend', 'complexity', 'size'], bumpy: ['lobes', 'complexity', 'smooth', 'size'],
    star: ['lobes', 'thick', 'smooth', 'complexity', 'size'], arch: ['lobes', 'thick', 'bend', 'complexity', 'size']
  };
  /* Layers (organic families): echo outlines, contour ripples, a glitch outline, satellites and outline accents, one layer. */
  var FX = { echo: [0, 6], ripple: [0, 8], glitch: [0, 1], sats: [0, 3], geo: [0, 3], gap: [4, 40], lw: [1, 10] };
  var FXD = { gap: 14, lw: 3 };

  var GEO = {};
  GEO.blob = function (s, r) {
    var cx = s.complexity / 100, sm = s.smooth / 100, n = 4 + Math.round(cx * 8), amp = 0.08 + 0.42 * cx, rad = [], i, ph = r() * 6.283;
    for (i = 0; i < n; i++) rad.push(1 + amp * (r() * 2 - 1));
    for (var p = 0; p < Math.round(sm * 3); p++) rad = rad.map(function (v, j) { return rad[(j - 1 + n) % n] * 0.25 + v * 0.5 + rad[(j + 1) % n] * 0.25; });
    var pts = [];
    for (i = 0; i < n; i++) { var a = ph + (i + (r() - 0.5) * 0.5 * cx) / n * Math.PI * 2; pts.push([Math.cos(a) * rad[i], Math.sin(a) * rad[i]]); }
    return { pieces: [{ rings: [pts], i: 0 }], tension: 0.7 + 0.6 * sm };
  };
  GEO.cloud = function (s, r) {
    var cx = s.complexity / 100, k = 3 + Math.round(cx * 5), out = [], wob = 0.04 + 0.12 * (1 - s.smooth / 100);
    out.push({ rings: [ellipsePts(0, 0.22, 1.15, 0.34, 16, wob, r)], i: 0 });
    for (var j = 0; j < k; j++) {
      var x = k > 1 ? (j / (k - 1) - 0.5) * 1.8 : 0, bump = 1 - x * x * 0.45, rr = (0.28 + 0.3 * bump) * (0.75 + 0.5 * r());
      out.push({ rings: [ellipsePts(x + (r() - 0.5) * 0.15, 0.2 - rr * 0.75 - bump * 0.18 + (r() - 0.5) * 0.12, rr, rr * 0.92, 14, wob, r)], i: 1 + Math.floor(r() * 6) });
    }
    return { pieces: out, tension: 1 };
  };
  function swooshLine(s, r, N, yOff, phase) {
    var cx = s.complexity / 100, bend = s.bend / 100, skew = 0.75 + r() * 0.6, ph = phase == null ? r() * 6.283 : phase, tilt = (r() - 0.5) * 0.35, line = [], tt = [];
    for (var i = 0; i <= N; i++) {
      var t = i / N, x = -1 + 2 * t, y = -bend * 0.85 * (1 - Math.pow(2 * Math.pow(t, skew) - 1, 2)) + cx * 0.32 * Math.sin(t * Math.PI * (1.5 + cx * 2) + ph) + x * tilt + (yOff || 0);
      line.push([x, y]); tt.push(t);
    }
    return { line: line, t: tt, skew: skew };
  }
  GEO.swoosh = function (s, r) {
    var L = swooshLine(s, r, 44), th = 0.07 + 0.55 * s.thick / 100;
    var w = L.t.map(function (t) { return th * Math.pow(Math.sin(Math.PI * Math.pow(t, L.skew)), 0.75) + 0.004; });
    return { pieces: [{ rings: band(L.line, w, false), i: 0 }], tension: 1 };
  };
  GEO.wisp = function (s, r) {
    var cx = s.complexity / 100, n = 1 + Math.round(cx * 4), th = 0.05 + 0.34 * s.thick / 100, out = [], ph = r() * 6.283;
    for (var j = 0; j < n; j++) {
      var off = n > 1 ? (j / (n - 1) - 0.5) * 0.5 : 0;
      var L = swooshLine({ complexity: 40 + cx * 50, bend: s.bend * (0.7 + 0.5 * r()) }, r, 40, off, ph + j * (0.5 + r() * 0.6));
      var k = th * (0.7 + 0.6 * r()), w = L.t.map(function (t) { return k * Math.pow(Math.sin(Math.PI * Math.pow(t, L.skew)), 0.6) + 0.003; });
      out.push({ rings: band(L.line, w, false), i: j, op: 0.55 + 0.45 * r() });
    }
    return { pieces: out, tension: 1 };
  };
  GEO.ring = function (s, r) {
    var cx = s.complexity / 100, N = 48, th = 0.08 + 0.6 * s.thick / 100, ryf = 1 - Math.abs(s.bend) / 100 * 0.72, f = 1 + Math.round(cx * 2), ph = r() * 6.283, ph2 = r() * 6.283, line = [], w = [];
    for (var i = 0; i < N; i++) {
      var a = i / N * Math.PI * 2, rr = 1 + cx * 0.18 * Math.sin(a * (f + 1) + ph2);
      line.push([Math.cos(a) * rr, Math.sin(a) * rr * ryf]);
      w.push(th * (0.5 + 0.5 * (0.5 + 0.5 * Math.sin(a * f + ph))));
    }
    if (s.bend < 0) line = line.map(function (p) { return [p[0], -p[1]]; });
    return { pieces: [{ rings: band(line, w, true), i: 0 }], tension: 1, evenodd: true };
  };
  GEO.dome = function (s, r) {
    var cx = s.complexity / 100, pts = [], n = 20, ph = r() * 6.283, sag = (s.smooth / 100) * 0.08;
    for (var i = 0; i <= n; i++) { var a = Math.PI - i / n * Math.PI, k = 1 + cx * 0.16 * Math.sin(a * 3 + ph) + (r() - 0.5) * cx * 0.08; pts.push([Math.cos(a) * k, -Math.sin(a) * k * 1.05]); }
    for (var j = 1; j < 6; j++) { var x = 1 - j / 6 * 2; pts.push([x, sag * Math.sin(j / 6 * Math.PI) + (r() - 0.5) * 0.02 * cx]); }
    return { pieces: [{ rings: [pts], i: 0 }], tension: 0.9 };
  };
  GEO.orb = function (s, r) {
    var cx = s.complexity / 100, base = ellipsePts(0, 0, 1, 1, 28, cx * 0.12, r), spots = [], n = Math.max(3, s.colors.length + 1);
    for (var j = 0; j < n; j++) {
      var a = r() * 6.283, d = 0.15 + 0.45 * r(), rr = 0.38 + 0.3 * r();
      spots.push({ rings: [ellipsePts(Math.cos(a) * d, Math.sin(a) * d, rr, rr * (0.8 + 0.3 * r()), 14, 0.08, r)], i: 1 + j % Math.max(1, s.colors.length - 1) });
    }
    return { pieces: [{ rings: [base], i: 0, orb: true }].concat(spots), tension: 1, orb: true };
  };
  GEO.glow = function (s, r) {
    var cx = s.complexity / 100;
    return { pieces: [{ rings: [ellipsePts(0, 0, 1, 1, 24, cx * 0.18, r)], i: 0 }], tension: 1, glow: true };
  };

  /* ---------- Organic families (v2): implicit fields, contoured ----------
     Each family builds a field f(x, y) (negative inside, roughly a signed distance) from a few primitives: circles joined
     with a smooth minimum (metaballs), round cones along a curved spine (variable radius), discs intersected with a smooth
     maximum (rounded, bowed polygons), or a polar profile (soft stars). The outline is the zero contour (marching squares
     on a 56-cell grid), resampled, lightly smoothed and drawn as one closed cubic Bézier. Contours never cross themselves;
     the rest is checked and a candidate that breaks a rule is replaced by the next one from the same seed:
       - one piece, no holes (exactly one contour of any size);
       - no thin necks: on the inside distance D (half the local thickness) every saddle between two prominent peaks must
         stay at least 40 % of the deepest point (the final check accepts 35 %): a "neck" is where two thick parts meet,
         so a tail or a tip, which has only one thick side, is never a neck;
       - curvature: the smallest radius of curvature on the outline over the shape's size stays above a family limit
         (3.5 %, or 1.2 % for families that want a soft point: drops, commas, stars);
       - area at least 35 % of the bounding box, aspect within 1 : 2.6; centred in its box.
     LE.blobs.inspect(spec) measures all of it on the final Bézier (the tests run it over 500 seeds per family). */
  function smin(a, b, k) { if (!(k > 0)) return a < b ? a : b; var h = Math.max(k - Math.abs(a - b), 0) / k; return (a < b ? a : b) - h * h * k * 0.25; }
  function smax(a, b, k) { return -smin(-a, -b, k); }
  /* Exact distance to a round cone (a capsule whose ends have radii ra and rb). */
  function cone(px, py, ax, ay, bx, by, ra, rb) {
    px -= ax; py -= ay;
    var ux = bx - ax, uy = by - ay, h = ux * ux + uy * uy, b = ra - rb;
    if (h <= b * b + 1e-9) return Math.min(Math.sqrt(px * px + py * py) - ra, Math.sqrt((px - ux) * (px - ux) + (py - uy) * (py - uy)) - rb);
    var qx = Math.abs(px * uy - py * ux) / h, qy = (px * ux + py * uy) / h, cx = Math.sqrt(h - b * b);
    var k = cx * qy - b * qx;
    if (k < 0) return Math.sqrt(h * (qx * qx + qy * qy)) - ra;
    if (k > cx) return Math.sqrt(h * (qx * qx + qy * qy + 1 - 2 * qy)) - rb;
    return cx * qx + b * qy - ra;
  }
  /* A spine: points with radii. Field = the nearest round cone (segments far away are skipped by their boxes). */
  function spineField(P) {
    var n = P.length - 1, box = [];
    for (var i = 0; i < n; i++) { var a = P[i], b = P[i + 1], m = Math.max(a[2], b[2]); box.push([Math.min(a[0], b[0]) - m, Math.min(a[1], b[1]) - m, Math.max(a[0], b[0]) + m, Math.max(a[1], b[1]) + m]); }
    return function (x, y) {
      var d = 1e9;
      for (var i = 0; i < n; i++) {
        var q = box[i], ox = Math.max(q[0] - x, 0, x - q[2]), oy = Math.max(q[1] - y, 0, y - q[3]);
        if (ox * ox + oy * oy > (d > 0 ? d * d : 0) && d < 1e8) continue;
        var a = P[i], b = P[i + 1], v = cone(x, y, a[0], a[1], b[0], b[1], a[2], b[2]);
        if (v < d) d = v;
      }
      return d;
    };
  }
  function spineBounds(P, pad) {
    var b = [Infinity, Infinity, -Infinity, -Infinity];
    P.forEach(function (q) { b[0] = Math.min(b[0], q[0] - q[2]); b[1] = Math.min(b[1], q[1] - q[2]); b[2] = Math.max(b[2], q[0] + q[2]); b[3] = Math.max(b[3], q[1] + q[2]); });
    return [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad];
  }
  /* A spine from a start point and a heading, by curvature: kap(t) (per unit length) and radius rad(t), K steps. */
  function walk(x, y, head, len, K, kap, rad) {
    var P = [[x, y, rad(0)]], ds = len / K;
    for (var i = 1; i <= K; i++) { var t = (i - 0.5) / K, kc = 1 / (1.4 * rad(t)), kv = kap(t); head += Math.max(-kc, Math.min(kc, kv)) * ds; x += Math.cos(head) * ds; y += Math.sin(head) * ds; P.push([x, y, rad(i / K)]); }
    return P;
  }
  function ri(v, a, b) { return Math.max(a, Math.min(b, Math.round(v))); }
  var TAU = Math.PI * 2;
  var FAM = {};
  /* Lobes: 2-5 circles, each overlapping one before it, never grazing the others (grazing makes a neck or a hole). */
  FAM.lobed = function (s, r) {
    var n = ri(s.lobes, 2, 5), irr = s.complexity / 100, C = [[0, 0, 1]], chain = r() < 0.45, tries = 0;
    while (C.length < n && tries++ < 80) {
      var pi = chain ? C.length - 1 : Math.floor(r() * C.length), par = C[pi], rr = 1 - (0.12 + 0.3 * irr) * r();
      var ang = chain && C.length > 1 ? Math.atan2(par[1] - C[pi - 1][1], par[0] - C[pi - 1][0]) + (r() - 0.5) * (0.7 + 1.5 * irr) : r() * TAU;
      var d = (par[2] + rr) * (0.5 + 0.26 * r()), x = par[0] + Math.cos(ang) * d, y = par[1] + Math.sin(ang) * d, ok = Math.hypot(x, y) < 2.1;
      for (var j = 0; ok && j < C.length; j++) {
        if (j === pi) continue;
        var q = Math.hypot(x - C[j][0], y - C[j][1]) / (C[j][2] + rr);
        if (q < 0.5 || (q > 0.8 && q < 1.25)) ok = false;
      }
      if (ok) C.push([x, y, rr]);
    }
    var k = (0.25 + 0.55 * s.smooth / 100) * Math.min.apply(null, C.map(function (c) { return c[2]; }));
    var b = [Infinity, Infinity, -Infinity, -Infinity];
    C.forEach(function (c) { b[0] = Math.min(b[0], c[0] - c[2]); b[1] = Math.min(b[1], c[1] - c[2]); b[2] = Math.max(b[2], c[0] + c[2]); b[3] = Math.max(b[3], c[1] + c[2]); });
    return { f: function (x, y) { var v = 1e9; for (var i = 0; i < C.length; i++) v = smin(v, Math.sqrt((x - C[i][0]) * (x - C[i][0]) + (y - C[i][1]) * (y - C[i][1])) - C[i][2], k); return v; },
      b: [b[0] - 0.3, b[1] - 0.3, b[2] + 0.3, b[3] + 0.3], rot: r() * TAU };
  };
  /* Bean / kidney: a circular-arc spine (radius at least 1.35x the body) with ends of slightly different size and a soft waist. */
  FAM.bean = function (s, r) {
    var irr = s.complexity / 100, R = 0.62 + 0.42 * s.thick / 100, L = 2, A = (0.12 + 0.62 * Math.abs(s.bend) / 100) * Math.PI, e0 = 0.78 + 0.22 * r(), e1 = 0.78 + 0.22 * r();
    var pinch = (0.04 + 0.2 * irr) * r(), wob = irr * 0.5 * (r() - 0.5);
    if (L / A < 1.35 * R) A = L / (1.35 * R);
    var P = walk(-1, 0, -A / 2, L, 16, function (t) { return A / L + wob * Math.sin(TAU * t); }, function (t) { return R * (e0 * (1 - t) + e1 * t) * (1 - pinch * 4 * t * (1 - t)); });
    return { f: spineField(P), b: spineBounds(P, 0.25), rot: r() * TAU };
  };
  /* Drop (round body to a soft tip, sides gently convex) or heart (two lobes running into one soft point). */
  FAM.drop = function (s, r) {
    var irr = s.complexity / 100, rt = 0.1 + 0.07 * r(), P, f, b;
    if (ri(s.lobes, 1, 2) === 2) {
      var a = 0.5 + 0.18 * r(), R1 = 0.74 + 0.12 * r(), R2 = R1 * (1 + (r() - 0.5) * 0.2 * irr), ty = 1.6 - 0.3 * s.thick / 100 + 0.15 * r();
      var k = 0.18;
      f = function (x, y) { return smin(cone(x, y, -a, 0, 0, ty, R1, rt), cone(x, y, a, 0, 0, ty, R2, rt), k); };
      b = [-a - R1 - 0.3, -R1 - 0.3, a + R2 + 0.3, ty + rt + 0.3];
      return { f: f, b: b, rot: (r() - 0.5) * 0.4, soft: true };
    }
    var len = 2.3 - 0.9 * s.thick / 100 + (r() - 0.5) * 0.3 * irr, ex = 0.7 + 0.35 * r(), bend = (r() - 0.5) * 0.5 * irr;
    P = walk(0, 0, -Math.PI / 2, len, 8, function () { return bend; }, function (t) { return rt + (1 - rt) * Math.pow(1 - t, ex); });
    return { f: spineField(P), b: spineBounds(P, 0.25), rot: (r() - 0.5) * 1.1, soft: true };
  };
  /* Comma: a round head with a tail that curls (curvature tightening towards the tip, always wider than the tail is thick). */
  FAM.comma = function (s, r) {
    var curl = 0.3 + 0.7 * Math.abs(s.bend) / 100, T = (0.55 + 0.4 * curl) * Math.PI, len = 2.4 + 0.9 * (1 - s.thick / 100), rt = 0.13 + 0.07 * r(), ex = 0.6 + 0.3 * r(), dir = r() < 0.5 ? 1 : -1;
    var P = walk(0, 0, r() * TAU, len, 18, function (t) { return dir * T / len * (0.8 + 0.4 * t); }, function (t) { return rt + (1 - rt) * Math.pow(1 - t, ex); });
    return { f: spineField(P), b: spineBounds(P, 0.25), rot: 0, soft: true };
  };
  /* Exact distance to a polygon (negative inside). */
  function polySdf(V) {
    var n = V.length;
    return function (x, y) {
      var d = (x - V[0][0]) * (x - V[0][0]) + (y - V[0][1]) * (y - V[0][1]), sg = 1;
      for (var i = 0, j = n - 1; i < n; j = i, i++) {
        var ex = V[j][0] - V[i][0], ey = V[j][1] - V[i][1], wx = x - V[i][0], wy = y - V[i][1], t = (wx * ex + wy * ey) / (ex * ex + ey * ey);
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        var bx = wx - ex * t, by = wy - ey * t, bb = bx * bx + by * by;
        if (bb < d) d = bb;
        var c1 = y >= V[i][1], c2 = y < V[j][1], c3 = ex * wy > ey * wx;
        if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) sg = -sg;
      }
      return sg * Math.sqrt(d);
    };
  }
  /* Pebble: 3-6 corners on a circle (spacing and radius jittered), each edge bowed out along an arc (sagitta up to a fifth of
     the edge), then the whole outline offset by a large radius: corners become circular arcs of that radius, never kinks. */
  FAM.poly = function (s, r) {
    var n = ri(s.lobes, 3, 6), irr = s.complexity / 100, bow = (0.02 + 0.16 * Math.abs(s.bend) / 100) * (n > 4 ? 0.6 : 1), rc = (0.1 + 0.32 * s.smooth / 100) * (n > 4 ? 0.8 : 1), th0 = r() * TAU, V = [], P = [];
    for (var i = 0; i < n; i++) { var a = th0 + TAU * i / n + (r() - 0.5) * 0.45 * irr * TAU / n, rr = 1 - 0.2 * irr * r(); V.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
    for (i = 0; i < n; i++) {
      var p = V[i], q = V[(i + 1) % n], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, nl = Math.hypot(mx, my) || 1, sag = bow * Math.hypot(q[0] - p[0], q[1] - p[1]);
      for (var k = 0; k < 6; k++) { var t = k / 6, bulge = sag * 4 * t * (1 - t); P.push([p[0] + (q[0] - p[0]) * t + mx / nl * bulge, p[1] + (q[1] - p[1]) * t + my / nl * bulge]); }
    }
    var f = polySdf(P);
    return { f: function (x, y) { return f(x, y) - rc; }, b: [-1.25 - rc, -1.25 - rc, 1.25 + rc, 1.25 + rc], rot: 0, convex: true };
  };
  /* Puffy: an ellipse with 5-12 round bumps on its edge (all round, or a cloud: bumps on top, a flatter base). */
  FAM.bumpy = function (s, r) {
    var n = ri(s.lobes, 5, 12), irr = s.complexity / 100, ea = 1, eb = 0.6 + 0.28 * r(), cloud = r() < 0.5, k = 0.05 + 0.12 * s.smooth / 100, Bm = [];
    var a0 = cloud ? Math.PI * 1.04 : r() * TAU, span = cloud ? Math.PI * 0.92 : TAU, per = (cloud ? 2.9 : 5) / n;
    for (var i = 0; i < n; i++) {
      var t = cloud ? (n > 1 ? i / (n - 1) : 0.5) : i / n, a = a0 + span * t + (r() - 0.5) * 0.4 * irr * span / n;
      var rb = per * (0.72 + 0.18 * r() + (cloud ? 0.3 * Math.sin(Math.PI * t) : 0)) * (1 + (r() - 0.5) * 0.45 * irr);
      Bm.push([Math.cos(a) * ea * 0.97, Math.sin(a) * eb * 0.97, rb]);
    }
    var mn = Math.min(ea, eb);
    return { f: function (x, y) {
      var v = (Math.sqrt(x * x / (ea * ea) + y * y / (eb * eb)) - 1) * mn, w = 1e9;
      for (var i = 0; i < Bm.length; i++) w = smin(w, Math.sqrt((x - Bm[i][0]) * (x - Bm[i][0]) + (y - Bm[i][1]) * (y - Bm[i][1])) - Bm[i][2], k * 0.6);
      return smin(v, w, k);
    }, b: [-1.75, -1.6, 1.75, 1.6], rot: cloud ? (r() - 0.5) * 0.3 : r() * TAU };
  };
  /* Soft star: a polar profile r(t) = A(t) (1 - depth (1 - g)), g = ((1 + cos n t) / 2)^sharp; sharp is capped so the tip's
     radius of curvature (1 / (1 + depth sharp n^2 / 2)) never drops under ~3 % of the radius. */
  FAM.star = function (s, r) {
    var n = ri(s.lobes, 3, 8), irr = s.complexity / 100, depth = 0.62 - 0.36 * s.thick / 100 - 0.015 * Math.max(0, n - 5), sharp = 1.1 + 2.2 * (1 - s.smooth / 100);
    sharp = Math.min(sharp, 44 / (depth * n * n));
    if (n >= 5) sharp = Math.max(sharp, Math.min(1.6, 44 / (depth * n * n)));
    var p1 = r() * TAU, p2 = r() * TAU, th0 = r() * TAU, am = irr * 0.16;
    return { f: function (x, y) {
      var t = Math.atan2(y, x) - th0, g = Math.pow((1 + Math.cos(n * t)) / 2, sharp), A = 1 + am * (0.6 * Math.sin(t + p1) + 0.4 * Math.sin(2 * t + p2));
      return Math.sqrt(x * x + y * y) - A * (1 - depth * (1 - g));
    }, b: [-1.3, -1.3, 1.3, 1.3], rot: 0, soft: true, polar: true };
  };
  /* Arch (an arc band, 150-215 degrees), L (two arms and a filleted elbow) or hook (a leg and a half turn). The spine's radius
     of curvature always exceeds the band's half-width by half again, so the inside edge stays a curve, not a crease. */
  FAM.arch = function (s, r) {
    var form = ri(s.lobes, 1, 3), irr = s.complexity / 100, w = 0.28 + 0.3 * s.thick / 100, ph = r() * TAU, P;
    function rad(t) { return w * (1 + irr * 0.14 * Math.sin(TAU * t + ph)); }
    if (form === 1) {
      var A = (0.82 + 0.36 * Math.abs(s.bend) / 100) * Math.PI, rho = Math.max(1, w * 1.6);
      P = [];
      for (var k = 0; k <= 22; k++) { var phi = Math.PI / 2 + A / 2 - A * k / 22; P.push([rho * Math.cos(phi), -rho * Math.sin(phi), rad(k / 22)]); }
      return { f: spineField(P), b: spineBounds(P, 0.25), rot: (r() - 0.5) * 0.5 + (r() < 0.2 ? Math.PI : 0) };
    }
    var a1 = 1 + 0.6 * r(), a2 = 1 + 0.6 * r(), fr = w * (1.5 + 0.4 * r());
    if (form === 2) {
      var seg = [], K1 = 6, i;
      for (i = 0; i <= K1; i++) seg.push([0, -a1 + (a1 - fr) * i / K1]);
      for (i = 1; i <= 8; i++) { var q = Math.PI / 2 * i / 8; seg.push([fr - fr * Math.cos(q), -fr + fr * Math.sin(q)]); }
      for (i = 1; i <= K1; i++) seg.push([fr + (a2 - fr) * i / K1, 0]);
      P = seg.map(function (p, j) { return [p[0], p[1], rad(j / (seg.length - 1))]; });
      return { f: spineField(P), b: spineBounds(P, 0.25), rot: Math.floor(r() * 4) * Math.PI / 2 + (r() - 0.5) * 0.5 };
    }
    var rh = Math.max(w * 1.6, 0.7 + 0.3 * r());
    P = walk(0, a1, -Math.PI / 2, a1, 6, function () { return 0; }, function (t) { return rad(t * 0.3); });
    var tail = walk(P[P.length - 1][0], P[P.length - 1][1], -Math.PI / 2, rh * Math.PI, 14, function () { return 1 / rh; }, function (t) { return rad(0.3 + 0.7 * t); });
    P = P.concat(tail.slice(1));
    return { f: spineField(P), b: spineBounds(P, 0.25), rot: (r() - 0.5) * 0.6 + (r() < 0.5 ? 0 : Math.PI) };
  };
  var SOFT = { drop: 1, comma: 1, star: 1 }, WHY = {};
  var LIMIT = { neck: 0.35, curve: 0.035, soft: 0.012, scallop: 0.02, area: 0.35, aspect: 2.6 };
  /* Smallest radius of curvature over size: soft points may be tighter; a scalloped cloud's dips a little tighter too. */
  function curveLimit(id) { return SOFT[id] ? LIMIT.soft : id === 'bumpy' ? LIMIT.scallop : LIMIT.curve; }

  /* The field on a grid: (nx+1) x (ny+1) samples, two cells of margin, positive on the border so every contour closes. */
  function sample(f, b, N) {
    var w = b[2] - b[0], hh = b[3] - b[1], h = Math.max(w, hh) / N, nx = Math.ceil(w / h) + 4, ny = Math.ceil(hh / h) + 4;
    var x0 = (b[0] + b[2]) / 2 - nx * h / 2, y0 = (b[1] + b[3]) / 2 - ny * h / 2, W1 = nx + 1, v = new Float64Array(W1 * (ny + 1));
    for (var j = 0; j <= ny; j++) for (var i = 0; i <= nx; i++) { var val = f(x0 + i * h, y0 + j * h); if (i === 0 || j === 0 || i === nx || j === ny) val = Math.max(val, h * 0.5 + 1e-6); v[j * W1 + i] = val; }
    return { nx: nx, ny: ny, x0: x0, y0: y0, h: h, v: v };
  }
  /* Marching squares at a level: closed loops of points (saddles resolved by the cell's centre). */
  function march(G, lev) {
    var nx = G.nx, ny = G.ny, v = G.v, W1 = nx + 1, P = {}, adj = {};
    function ep(kind, i, j) {
      var id = (j * W1 + i) * 2 + kind;
      if (!P[id]) { var a = v[j * W1 + i] - lev, b = (kind ? v[(j + 1) * W1 + i] : v[j * W1 + i + 1]) - lev, t = a / (a - b); P[id] = kind ? [G.x0 + i * G.h, G.y0 + (j + t) * G.h] : [G.x0 + (i + t) * G.h, G.y0 + j * G.h]; }
      return id;
    }
    function seg(e1, e2) { (adj[e1] = adj[e1] || []).push(e2); (adj[e2] = adj[e2] || []).push(e1); }
    for (var j = 0; j < ny; j++) for (var i = 0; i < nx; i++) {
      var a = v[j * W1 + i] - lev, b = v[j * W1 + i + 1] - lev, c = v[(j + 1) * W1 + i + 1] - lev, d = v[(j + 1) * W1 + i] - lev;
      var code = (a < 0 ? 8 : 0) | (b < 0 ? 4 : 0) | (c < 0 ? 2 : 0) | (d < 0 ? 1 : 0);
      if (!code || code === 15) continue;
      var T = function () { return ep(0, i, j); }, Bo = function () { return ep(0, i, j + 1); }, L = function () { return ep(1, i, j); }, R = function () { return ep(1, i + 1, j); };
      var mid = (a + b + c + d) / 4 < 0;
      switch (code) {
        case 8: case 7: seg(T(), L()); break;
        case 4: case 11: seg(T(), R()); break;
        case 2: case 13: seg(R(), Bo()); break;
        case 1: case 14: seg(Bo(), L()); break;
        case 12: case 3: seg(L(), R()); break;
        case 9: case 6: seg(T(), Bo()); break;
        case 10: if (mid) { seg(T(), R()); seg(Bo(), L()); } else { seg(T(), L()); seg(R(), Bo()); } break;
        case 5: if (mid) { seg(T(), L()); seg(R(), Bo()); } else { seg(T(), R()); seg(Bo(), L()); } break;
      }
    }
    var seen = {}, loops = [];
    Object.keys(adj).forEach(function (k0) {
      if (seen[k0]) return;
      var loop = [], prev = null, cur = k0, guard = 0;
      while (cur != null && !seen[cur] && guard++ < 100000) {
        seen[cur] = 1; loop.push(P[cur]);
        var nb = adj[cur], nxt = nb[0] != prev && !seen[nb[0]] ? nb[0] : nb[1] != null && !seen[nb[1]] ? nb[1] : null;
        prev = cur; cur = nxt == null ? null : String(nxt);
      }
      if (loop.length > 2) loops.push(loop);
    });
    return loops;
  }
  function area(pts) { var a = 0; for (var i = 0, n = pts.length; i < n; i++) { var p = pts[i], q = pts[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
  function bbox(list) {
    var b = [Infinity, Infinity, -Infinity, -Infinity];
    list.forEach(function (pts) { pts.forEach(function (p) { if (p[0] < b[0]) b[0] = p[0]; if (p[1] < b[1]) b[1] = p[1]; if (p[0] > b[2]) b[2] = p[0]; if (p[1] > b[3]) b[3] = p[1]; }); });
    return b;
  }
  function resample(pts, M) {
    var n = pts.length, cum = [0], i;
    for (i = 1; i <= n; i++) cum.push(cum[i - 1] + Math.hypot(pts[i % n][0] - pts[i - 1][0], pts[i % n][1] - pts[i - 1][1]));
    var L = cum[n], out = [], k = 0;
    for (i = 0; i < M; i++) {
      var s = L * i / M;
      while (cum[k + 1] < s) k++;
      var t = (s - cum[k]) / ((cum[k + 1] - cum[k]) || 1), a = pts[k % n], b = pts[(k + 1) % n];
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
    return out;
  }
  function relax(pts, passes) {
    for (var p = 0; p < passes; p++) {
      var n = pts.length;
      pts = pts.map(function (q, i) { var a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n]; return [q[0] * 0.5 + (a[0] + b[0]) * 0.25, q[1] * 0.5 + (a[1] + b[1]) * 0.25]; });
    }
    return pts;
  }
  function rotate(pts, a) { if (!a) return pts; var c = Math.cos(a), s = Math.sin(a); return pts.map(function (p) { return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; }); }
  /* Distance (in cells) from each inside sample to the outside: two-pass chamfer (1, sqrt 2) on the grid. Unlike the field
     itself (a union's field underestimates depth), this is close to the true half-thickness everywhere. */
  function chamfer(G) {
    var nx = G.nx, ny = G.ny, W1 = nx + 1, D = new Float64Array(W1 * (ny + 1)), q = Math.SQRT2, i, j, k;
    for (k = 0; k < D.length; k++) D[k] = G.v[k] < 0 ? 1e9 : 0;
    for (j = 1; j <= ny; j++) for (i = 0; i <= nx; i++) { k = j * W1 + i; if (!D[k]) continue; var m = D[k]; if (i > 0) m = Math.min(m, D[k - 1] + 1, D[k - W1 - 1] + q); m = Math.min(m, D[k - W1] + 1); if (i < nx) m = Math.min(m, D[k - W1 + 1] + q); D[k] = m; }
    for (j = ny - 1; j >= 0; j--) for (i = nx; i >= 0; i--) { k = j * W1 + i; if (!D[k]) continue; var n2 = D[k]; if (i < nx) n2 = Math.min(n2, D[k + 1] + 1, D[k + W1 + 1] + q); n2 = Math.min(n2, D[k + W1] + 1); if (i > 0) n2 = Math.min(n2, D[k + W1 - 1] + q); D[k] = n2; }
    return D;
  }
  /* Persistence of the inside distance on a grid: the lowest saddle between two prominent peaks, over the deepest point. */
  function neckOf(D, nx, ny) {
    var W1 = nx + 1, idx = [], i;
    for (i = 0; i < D.length; i++) if (D[i] > 0) idx.push(i);
    if (!idx.length) return 0;
    idx.sort(function (a, b) { return D[b] - D[a]; });
    var par = new Int32Array(D.length).fill(-1), peak = new Float64Array(D.length), dmax = D[idx[0]], prom = dmax * 0.1, worst = 1;
    function find(x) { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; }
    for (var k = 0; k < idx.length; k++) {
      var c = idx[k], dc = D[c];
      par[c] = c; peak[c] = dc;
      var x = c % W1, nb = [x > 0 ? c - 1 : -1, x < nx ? c + 1 : -1, c - W1, c + W1];
      for (var j = 0; j < 4; j++) {
        var q = nb[j];
        if (q < 0 || q >= D.length || par[q] < 0) continue;
        var ra = find(c), rb = find(q);
        if (ra === rb) continue;
        if (Math.min(peak[ra], peak[rb]) - dc > prom) worst = Math.min(worst, dc / dmax);
        if (peak[ra] >= peak[rb]) par[rb] = ra; else par[ra] = rb;
      }
    }
    return worst;
  }
  /* Smallest radius of curvature along closed points (circumradius of each triple). */
  function minRadius(pts) {
    var n = pts.length, m = Infinity;
    for (var i = 0; i < n; i++) {
      var a = pts[(i - 1 + n) % n], b = pts[i], c = pts[(i + 1) % n];
      var ab = Math.hypot(b[0] - a[0], b[1] - a[1]), bc = Math.hypot(c[0] - b[0], c[1] - b[1]), ca = Math.hypot(a[0] - c[0], a[1] - c[1]);
      var cr = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
      if (cr < 1e-12) continue;
      m = Math.min(m, ab * bc * ca / (2 * cr));
    }
    return m;
  }
  var OCACHE = {}, OKEYS = [];
  function organicKey(s) { return [s.shape, s.seed, s.complexity, s.smooth, s.thick, s.bend, s.lobes].join('|'); }
  /* The outline in unit space (rotated), with the field for echoes. Up to 10 candidates from the seed; then a safe pebble. */
  function organic(s) {
    var key = organicKey(s);
    if (OCACHE[key]) return OCACHE[key];
    var r = rng(s.seed * 2654435761 + SHAPES.indexOf(SHAPE[s.shape]) * 131 + 3), out = null, tries = 0, soft = !!SOFT[s.shape];
    for (; tries < 10 && !out; tries++) out = candidate(FAM[s.shape](s, r), s, soft, true);
    /* Still nothing: the same family, calmer (no irregularity, smoother), before the last resort. */
    var calm = Object.assign({}, s, { complexity: 0, smooth: Math.max(s.smooth, 70) });
    for (; tries < 16 && !out; tries++) out = candidate(FAM[s.shape](calm, r), calm, soft, true);
    if (!out) { out = candidate(FAM.lobed({ lobes: 2, complexity: 10, smooth: 80 }, rng(s.seed + 1)), s, false, false); out.fallback = true; }
    out.tries = tries;
    OCACHE[key] = out; OKEYS.push(key);
    if (OKEYS.length > 80) delete OCACHE[OKEYS.shift()];
    return out;
  }
  function candidate(c, s, soft, strict) {
    var G = sample(c.f, c.b, 56), loops = march(G, 0);
    if (!loops.length) return null;
    loops.sort(function (a, b) { return Math.abs(area(b)) - Math.abs(area(a)); });
    if (strict && loops.length > 1 && Math.abs(area(loops[1])) > Math.abs(area(loops[0])) * 0.002) { WHY.loops = (WHY.loops || 0) + 1; return null; }
    if (strict && !c.convex && !c.polar) {
      if (neckOf(chamfer(G), G.nx, G.ny) < 0.4) { WHY.neck = (WHY.neck || 0) + 1; return null; }
    }
    var pts = resample(loops[0], 200);
    pts = relax(pts, 2 + Math.round(s.smooth / 100 * 4));
    pts = rotate(resample(pts, soft ? 72 : 60), c.rot);
    if (area(pts) < 0) pts.reverse();
    var b = bbox([pts]), size = Math.max(b[2] - b[0], b[3] - b[1]), asp = (b[2] - b[0]) / (b[3] - b[1]);
    if (strict && minRadius(bezierPts(pts, 4)) / size < curveLimit(s.shape) * 1.2) { WHY.curve = (WHY.curve || 0) + 1; return null; }
    if (strict && (asp > LIMIT.aspect * 0.97 || asp < 1 / (LIMIT.aspect * 0.97))) { WHY.aspect = (WHY.aspect || 0) + 1; return null; }
    if (strict && Math.abs(area(pts)) / ((b[2] - b[0]) * (b[3] - b[1])) < LIMIT.area * 1.05) { WHY.area = (WHY.area || 0) + 1; return null; }
    return { pts: pts, f: c.f, b: c.b, rot: c.rot || 0, size: size };
  }
  /* Points on the Bézier closed() draws (Catmull-Rom, tension 1): per samples per segment. */
  function bezierPts(pts, per) {
    var n = pts.length, out = [], k = 1 / 6;
    for (var i = 0; i < n; i++) {
      var p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      var c1 = [p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k], c2 = [p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k];
      for (var j = 0; j < per; j++) {
        var t = j / per, u = 1 - t;
        out.push([u * u * u * p1[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p2[0], u * u * u * p1[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p2[1]]);
      }
    }
    return out;
  }
  function crosses(pts) {
    var n = pts.length;
    function hit(a, b, c, d) {
      var d1 = (d[0] - c[0]) * (a[1] - c[1]) - (d[1] - c[1]) * (a[0] - c[0]), d2 = (d[0] - c[0]) * (b[1] - c[1]) - (d[1] - c[1]) * (b[0] - c[0]);
      var d3 = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), d4 = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
      return d1 * d2 < 0 && d3 * d4 < 0;
    }
    for (var i = 0; i < n; i++) for (var j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; if (hit(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n])) return true; }
    return false;
  }
  /* Exact inside distance to a polygon on a grid, then the neck persistence. */
  function polyNeck(pts, N) {
    var b = bbox([pts]), h = Math.max(b[2] - b[0], b[3] - b[1]) / N, nx = Math.ceil((b[2] - b[0]) / h) + 2, ny = Math.ceil((b[3] - b[1]) / h) + 2, W1 = nx + 1, D = new Float64Array(W1 * (ny + 1)), n = pts.length;
    for (var j = 0; j <= ny; j++) for (var i = 0; i <= nx; i++) {
      var x = b[0] - h + i * h, y = b[1] - h + j * h, inside = false, dm = Infinity;
      for (var k = 0, l = n - 1; k < n; l = k++) {
        var p = pts[k], q = pts[l];
        if ((p[1] > y) !== (q[1] > y) && x < (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) + p[0]) inside = !inside;
        var ux = q[0] - p[0], uy = q[1] - p[1], t = ((x - p[0]) * ux + (y - p[1]) * uy) / (ux * ux + uy * uy || 1);
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        var dx = p[0] + ux * t - x, dy = p[1] + uy * t - y, dd = dx * dx + dy * dy;
        if (dd < dm) dm = dd;
      }
      D[j * W1 + i] = inside ? Math.sqrt(dm) : -Math.sqrt(dm);
    }
    return neckOf(D, nx, ny);
  }

  /* ---------- Data: check, defaults, draw ---------- */
  var GRADS = { linear: 1, radial: 1, pieces: 1, mesh: 1 };
  function clean(spec) {
    if (!spec || typeof spec !== 'object') return null;
    var sh = SHAPE.hasOwnProperty(spec.shape) ? SHAPE[spec.shape] : SHAPE.blob, d = sh.d;
    var cols = (Array.isArray(spec.colors) ? spec.colors : []).slice(0, 12).map(hex).filter(Boolean).slice(0, 4);
    if (cols.length < 2) cols = cols.length ? [cols[0], mixHex(cols[0], '#FFFFFF', 0.5)] : ['#1F5CFF', '#35C9FF'];
    var o = { kind: 'blob', v: 1, shape: sh.id, seed: clamp(Math.round(num(spec.seed, 7)), 1, 999999), colors: cols, grad: GRADS[spec.grad] ? spec.grad : d.grad };
    if (sh.v2 && o.grad === 'pieces') o.grad = 'mesh';
    Object.keys(CONTROLS).forEach(function (k) {
      if (k === 'lobes') return;
      var c = CONTROLS[k], v = clamp(num(spec[k], d[k]), c[2], c[3]);
      o[k] = c[4] >= 1 ? Math.round(v) : Math.round(v * 10) / 10;
    });
    if (sh.lobes) o.lobes = clamp(Math.round(num(spec.lobes, d.lobes)), sh.lobes[0], sh.lobes[1]);
    if (spec.noise === 'stipple') o.noise = 'stipple';
    if (sh.v2 && spec.fx && typeof spec.fx === 'object') {
      var fx = {}, any = false;
      Object.keys(FX).forEach(function (k) {
        var v = clamp(Math.round(num(spec.fx[k], FXD[k] || 0)), FX[k][0], FX[k][1]);
        if (FXD[k] == null) { if (v) { fx[k] = v; any = true; } } else fx[k] = v;
      });
      var lc = hex(spec.fx.lc), gc = Array.isArray(spec.fx.gc) ? spec.fx.gc.slice(0, 2).map(hex).filter(Boolean) : [];
      if (lc) fx.lc = lc;
      if (gc.length === 2) fx.gc = gc;
      if (any) o.fx = fx;
    }
    o.ar = Math.round(clamp(num(spec.ar, d.ar), 0.25, 4) * 1000) / 1000;
    if (typeof spec.name === 'string' && spec.name.trim()) o.name = spec.name.replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 60);
    if (typeof spec.preset === 'string' && /^[a-z0-9-]{1,40}$/.test(spec.preset)) o.preset = spec.preset;
    if (spec.role === 'bg' || spec.role === 'el') o.role = spec.role;
    return o;
  }
  function defaults(shape, seed) { var s = clean({ shape: shape || 'blob', seed: seed || 7 }); return s; }
  /* The box the layer should have for this spec on a page (elements: about half the short side). */
  function boxFor(spec, pw, ph) {
    var s = clean(spec) || defaults('blob'), m = Math.min(pw, ph) * 0.62, w, h;
    if (s.ar >= 1) { w = Math.min(pw * 0.9, m * Math.sqrt(s.ar) * 1.1); h = w / s.ar; } else { h = Math.min(ph * 0.9, m / Math.sqrt(s.ar) * 1.1); w = h * s.ar; }
    return { w: Math.round(w), h: Math.round(h) };
  }
  var BLURK = { cloud: 1.3, wisp: 1.2 };
  function geometry(s) {
    var W = s.ar >= 1 ? 1000 : Math.round(1000 * s.ar), H = s.ar >= 1 ? Math.round(1000 / s.ar) : 1000, mn = Math.min(W, H);
    var sd = Math.max(0.5, mn * (0.004 + 0.075 * s.blur / 100) * (BLURK[s.shape] || 1)), margin = Math.min(sd * 2.5, mn * 0.3) + mn * 0.02;
    var bw = (W - 2 * margin) * s.size / 100, bh = (H - 2 * margin) * s.size / 100;
    return { W: W, H: H, sd: sd, box: { x: (W - bw) / 2, y: (H - bh) / 2, w: bw, h: bh } };
  }
  /* Fit every ring of every piece into the box (the union's bounds stretched to it, curves' overshoot allowed for). */
  function fit(g, box) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    g.pieces.forEach(function (p) { p.rings.forEach(function (ring) { ring.forEach(function (q) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }); }); });
    var pad = 0.04, kx = box.w * (1 - pad * 2) / ((x1 - x0) || 1), ky = box.h * (1 - pad * 2) / ((y1 - y0) || 1), ox = box.x + box.w * pad, oy = box.y + box.h * pad;
    g.pieces.forEach(function (p) { p.rings = p.rings.map(function (ring) { return ring.map(function (q) { return [ox + (q[0] - x0) * kx, oy + (q[1] - y0) * ky]; }); }); });
    return g;
  }
  function stops(cols, lastAlpha) {
    return cols.map(function (c, i) { var o = cols.length > 1 ? i / (cols.length - 1) : 0; return '<stop offset="' + f1(o * 100) + '%" stop-color="' + c + '"' + (lastAlpha != null && i === cols.length - 1 ? ' stop-opacity="' + lastAlpha + '"' : '') + '/>'; }).join('');
  }
  function linearAttrs(box, angle) {
    var a = angle * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), e = (Math.abs(box.w * ca) + Math.abs(box.h * sa)) / 2, cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    return 'gradientUnits="userSpaceOnUse" x1="' + f1(cx - ca * e) + '" y1="' + f1(cy - sa * e) + '" x2="' + f1(cx + ca * e) + '" y2="' + f1(cy + sa * e) + '"';
  }
  /* Blur, then film grain: luminance noise blended over the blurred colour, kept inside the shape's own transparency. */
  function filmFilter(s, W, H, sd, grain) {
    var f = '<filter id="f" filterUnits="userSpaceOnUse" x="0" y="0" width="' + W + '" height="' + H + '" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceGraphic" stdDeviation="' + f1(sd) + '" result="b"/>';
    if (grain) {
      var amt = Math.round(s.grain / 100 * 0.85 * 1000) / 1000, bf = Math.round(0.85 / s.grainSize * 1000) / 1000;
      f += '<feColorMatrix in="b" type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 0 1" result="bo"/>' +
        '<feTurbulence type="fractalNoise" baseFrequency="' + bf + '" numOctaves="2" seed="' + (s.seed % 997) + '" stitchTiles="stitch" result="n"/>' +
        '<feColorMatrix in="n" type="matrix" values="3.4 0 0 0 -1.2 3.4 0 0 0 -1.2 3.4 0 0 0 -1.2 0 0 0 0 1" result="gn"/>' +
        '<feBlend in="gn" in2="bo" mode="overlay" result="x"/>' +
        '<feComposite in="x" in2="bo" operator="arithmetic" k1="0" k2="' + amt + '" k3="' + (Math.round((1 - amt) * 1000) / 1000) + '" k4="0" result="m"/>' +
        '<feComposite in="m" in2="b" operator="in"/>';
    }
    return f + '</filter>';
  }
  /* Stipple: a dithered noise gradient. The shape's alpha, blurred, is a density (1 in the core, falling off past the
     edge); each pixel is on where the density beats a noise value (feTurbulence, stretched to roughly 0-1), so the core is
     solid and the edge breaks up into grains, like dithered shading. Amount mixes the dots with the smooth density.
     Only SVG filter primitives: preview, PNG/JPG/PDF and a reopened file rasterise the same markup. */
  function stippleFilter(s, W, H, sd) {
    var amt = Math.round((0.35 + 0.65 * s.grain / 100) * 1000) / 1000, bf = Math.round(0.62 / s.grainSize * 1000) / 1000;
    return '<filter id="sf" filterUnits="userSpaceOnUse" x="0" y="0" width="' + W + '" height="' + H + '" color-interpolation-filters="sRGB">' +
      '<feGaussianBlur in="SourceAlpha" stdDeviation="' + f1(sd) + '" result="a0"/>' +
      '<feComponentTransfer in="a0" result="a"><feFuncA type="linear" slope="1.7" intercept="-0.25"/></feComponentTransfer>' +
      '<feTurbulence type="fractalNoise" baseFrequency="' + bf + '" numOctaves="1" seed="' + (s.seed % 997) + '" result="n"/>' +
      '<feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 2.2 0 0 0 -0.65" result="na"/>' +
      '<feComposite in="a" in2="na" operator="arithmetic" k1="0" k2="4" k3="-4" k4="0.45" result="d"/>' +
      '<feComponentTransfer in="d" result="t"><feFuncA type="discrete" tableValues="0 1"/></feComponentTransfer>' +
      '<feComposite in="t" in2="a" operator="arithmetic" k1="0" k2="' + amt + '" k3="' + (Math.round((1 - amt) * 1000) / 1000) + '" k4="0" result="m"/>' +
      '<feFlood flood-color="#fff"/><feComposite in2="m" operator="in"/></filter>';
  }
  /* Colour that reaches past the shape (under a stipple mask): blurred wide, alpha pushed back to solid. */
  function spreadFilter(W, H, sd) {
    return '<filter id="fb" filterUnits="userSpaceOnUse" x="0" y="0" width="' + W + '" height="' + H + '" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="' + f1(sd) + '"/><feComponentTransfer><feFuncA type="linear" slope="40" intercept="0"/></feComponentTransfer></filter>';
  }
  function fadeWrap(s, W, H, defs, inner) {
    if (!(s.fade > 0)) return inner;
    defs.push('<linearGradient id="mg" ' + linearAttrs({ x: 0, y: 0, w: W, h: H }, s.angle) + '><stop offset="0" stop-color="#fff"/><stop offset="0.35" stop-color="#fff" stop-opacity="' + (Math.round((1 - s.fade / 100 * 0.35) * 100) / 100) + '"/><stop offset="1" stop-color="#fff" stop-opacity="' + (Math.round((1 - s.fade / 100) * 100) / 100) + '"/></linearGradient>');
    defs.push('<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="' + W + '" height="' + H + '"><rect width="' + W + '" height="' + H + '" fill="url(#mg)"/></mask>');
    return '<g mask="url(#m)">' + inner + '</g>';
  }
  function wrapSvg(W, H, defs, inner) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none"><defs>' + defs.join('') + '</defs>' + inner + '</svg>'; }
  /* Mesh glow: the first colour as the base, soft spots of the others melting into it (seeded places inside the box). */
  function meshSpots(s, box, defs, W, H) {
    var r = rng(s.seed * 13 + 5), cols = s.colors, n = cols.length, R = Math.max(box.w, box.h) / 2, out = '', k = Math.max(3, (n - 1) * 2);
    for (var j = 0; j < k; j++) {
      var x = box.x + box.w * (0.12 + 0.76 * r()), y = box.y + box.h * (0.12 + 0.76 * r()), rr = R * (0.32 + 0.3 * r());
      out += '<circle cx="' + f1(x) + '" cy="' + f1(y) + '" r="' + f1(rr) + '" fill="' + cols[1 + j % Math.max(1, n - 1)] + '"/>';
    }
    defs.push('<filter id="fi" filterUnits="userSpaceOnUse" x="0" y="0" width="' + W + '" height="' + H + '" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="' + f1(Math.max(4, R * 0.3)) + '"/></filter>');
    return '<g filter="url(#fi)">' + out + '</g>';
  }
  /* opts: { thumb: true } leaves the film grain out (a 90 px tile cannot show it); stipple stays, it is the look. */
  function svg(spec, opts) {
    opts = opts || {};
    var s = clean(spec) || defaults('blob');
    if (SHAPE[s.shape].v2) return svgOrganic(s, opts);
    var G = geometry(s), W = G.W, H = G.H, box = G.box;
    var r = rng(s.seed * 2654435761 + SHAPES.indexOf(SHAPE[s.shape]) * 131 + 3);
    var g = fit(GEO[s.shape](s, r), box), defs = [], body = '', cols = s.colors, n = cols.length;
    var cxB = box.x + box.w / 2, cyB = box.y + box.h / 2, R = Math.max(box.w, box.h) / 2;
    /* Fill: one gradient over the whole shape, or each piece its own colour. */
    var one = 'url(#g)';
    if (g.glow) defs.push('<radialGradient id="g" gradientUnits="userSpaceOnUse" cx="' + f1(cxB) + '" cy="' + f1(cyB) + '" r="' + f1(R) + '" gradientTransform="translate(' + f1(cxB) + ' ' + f1(cyB) + ') scale(' + (Math.round(box.w / 2 / R * 1000) / 1000) + ' ' + (Math.round(box.h / 2 / R * 1000) / 1000) + ') translate(' + f1(-cxB) + ' ' + f1(-cyB) + ')">' + stops(cols.concat([cols[n - 1]]), 0) + '</radialGradient>');
    else if (s.grad === 'radial') defs.push('<radialGradient id="g" gradientUnits="userSpaceOnUse" cx="' + f1(cxB) + '" cy="' + f1(cyB) + '" r="' + f1(R * 1.05) + '">' + stops(cols) + '</radialGradient>');
    else defs.push('<linearGradient id="g" ' + linearAttrs(box, s.angle) + '>' + stops(cols) + '</linearGradient>');
    var pieces = s.grad === 'pieces' && !g.glow && g.pieces.length > 1, mesh = s.grad === 'mesh' && !g.glow && !g.orb;
    function paint(p) { return pieces || g.orb ? cols[p.i % n] : one; }
    function path(p, fill) { return '<path d="' + p.rings.map(function (ring) { return closed(ring, g.tension); }).join('') + '" fill="' + fill + '"' + (g.evenodd ? ' fill-rule="evenodd"' : '') + (p.op != null && p.op < 1 ? ' fill-opacity="' + (Math.round(p.op * 100) / 100) + '"' : '') + '/>'; }
    if (g.orb) {
      /* A mesh orb: the round base (its gradient), soft spots of the other colours melting inside it. */
      var baseD = closed(g.pieces[0].rings[0], 1);
      defs.push('<clipPath id="oc"><path d="' + baseD + '"/></clipPath>');
      defs.push('<filter id="fi" filterUnits="userSpaceOnUse" x="0" y="0" width="' + W + '" height="' + H + '" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="' + f1(Math.max(4, R * 0.22)) + '"/></filter>');
      if (s.grad !== 'pieces') { body += '<path d="' + baseD + '" fill="' + one + '"/>'; }
      else body += '<path d="' + baseD + '" fill="' + cols[0] + '"/>';
      body += '<g clip-path="url(#oc)"><g filter="url(#fi)">' + g.pieces.slice(1).map(function (p) { return path(p, cols[p.i % n]); }).join('') + '</g></g>';
    } else if (mesh) {
      var allD = g.pieces.map(function (p) { return p.rings.map(function (ring) { return closed(ring, g.tension); }).join(''); }).join('');
      defs.push('<clipPath id="mc"><path d="' + allD + '"' + (g.evenodd ? ' clip-rule="evenodd"' : '') + '/></clipPath>');
      body = '<g clip-path="url(#mc)"><rect x="' + f1(box.x) + '" y="' + f1(box.y) + '" width="' + f1(box.w) + '" height="' + f1(box.h) + '" fill="' + cols[0] + '"/>' + meshSpots(s, box, defs, W, H) + '</g>';
    } else {
      /* Bigger pieces first, so small puffs sit on top. */
      body = g.pieces.map(function (p) { return path(p, paint(p)); }).join('');
    }
    var inner;
    if (s.noise === 'stipple' && s.grain > 0) {
      /* The white silhouette (blurred by the shape's own blur) is the density; the colour reaches past the edge. */
      var sil = g.pieces.map(function (p) { return '<path d="' + p.rings.map(function (ring) { return closed(ring, g.tension); }).join('') + '" fill="#fff"' + (g.evenodd ? ' fill-rule="evenodd"' : '') + (p.op != null && p.op < 1 ? ' fill-opacity="' + (Math.round(p.op * 100) / 100) + '"' : '') + '/>'; }).join('');
      defs.push(stippleFilter(s, W, H, Math.max(G.sd, Math.min(W, H) * 0.012)), spreadFilter(W, H, Math.max(G.sd, R * 0.12)));
      defs.push('<mask id="sm" maskUnits="userSpaceOnUse" x="0" y="0" width="' + W + '" height="' + H + '"><g filter="url(#sf)">' + sil + '</g></mask>');
      inner = '<g mask="url(#sm)"><g filter="url(#fb)">' + body + '</g></g>';
    } else {
      defs.push(filmFilter(s, W, H, G.sd, !opts.thumb && s.grain > 0));
      inner = '<g filter="url(#f)">' + body + '</g>';
    }
    /* Fade out: transparent towards the end of the direction. */
    return wrapSvg(W, H, defs, fadeWrap(s, W, H, defs, inner));
  }

  /* ---------- Organic families: layout (outline, layers) and drawing ---------- */
  function bilinear(G, x, y) {
    var fx = (x - G.x0) / G.h, fy = (y - G.y0) / G.h;
    if (fx < 0 || fy < 0 || fx >= G.nx || fy >= G.ny) return G.h * 4 + 1;
    var i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j, W1 = G.nx + 1, v = G.v;
    return (v[j * W1 + i] * (1 - tx) + v[j * W1 + i + 1] * tx) * (1 - ty) + (v[(j + 1) * W1 + i] * (1 - tx) + v[(j + 1) * W1 + i + 1] * tx) * ty;
  }
  function centroid(pts) {
    var a = 0, x = 0, y = 0;
    for (var i = 0, n = pts.length; i < n; i++) { var p = pts[i], q = pts[(i + 1) % n], c = p[0] * q[1] - q[0] * p[1]; a += c; x += (p[0] + q[0]) * c; y += (p[1] + q[1]) * c; }
    return a ? [x / (3 * a), y / (3 * a)] : [0, 0];
  }
  function bigLoop(G, lev, M) {
    var loops = march(G, lev);
    if (!loops.length) return null;
    loops.sort(function (a, b) { return Math.abs(area(b)) - Math.abs(area(a)); });
    return resample(relax(resample(loops[0], 160), 2), M);
  }
  var LCACHE = {}, LKEYS = [];
  /* Everything in unit space, then one uniform fit (centred) into the box: the outline, satellites and the lines. */
  function layout(s) {
    var key = organicKey(s) + '|' + JSON.stringify(s.fx || 0) + '|' + s.ar + '|' + s.size + '|' + s.blur + '|' + s.angle;
    if (LCACHE[key]) return LCACHE[key];
    var G = geometry(s), g = organic(s), main = g.pts, fx = s.fx || {}, size = g.size, cen = centroid(main), lines = [], sats = [];
    var r = rng(s.seed * 31 + 17), gapU = (fx.gap || FXD.gap) / 100 * size * 0.45, ring = [main];
    var nl = Math.max(fx.echo || 0, fx.ripple || 0);
    if (nl) {
      var ra = s.angle * Math.PI / 180 + Math.PI - g.rot, sh = gapU * 0.7, ext = gapU * (nl + 1) * 1.15 + sh * nl, b0 = g.b;
      var EG = sample(g.f, [b0[0] - ext, b0[1] - ext, b0[2] + ext, b0[3] + ext], 64), c0 = rotate([cen], -g.rot)[0], Rc = Math.sqrt(Math.abs(area(main)) / Math.PI), i, pts;
      for (i = 1; i <= (fx.echo || 0); i++) { pts = bigLoop(EG, gapU * i, 56); if (pts) lines.push({ kind: 'echo', i: i, n: fx.echo, pts: rotate(pts, g.rot) }); }
      for (i = 1; i <= (fx.ripple || 0); i++) {
        var t = 0.55 * i / (fx.ripple + 1), sx = Math.cos(ra) * sh * i, sy = Math.sin(ra) * sh * i, RG = { nx: EG.nx, ny: EG.ny, x0: EG.x0, y0: EG.y0, h: EG.h, v: new Float64Array(EG.v.length) }, W1 = EG.nx + 1;
        for (var jj = 0; jj <= EG.ny; jj++) for (var ii = 0; ii <= EG.nx; ii++) {
          var x = EG.x0 + ii * EG.h, y = EG.y0 + jj * EG.h, val = (1 - t) * bilinear(EG, x - sx, y - sy) + t * (Math.hypot(x - sx - c0[0], y - sy - c0[1]) - Rc) - gapU * i * 0.8;
          if (ii === 0 || jj === 0 || ii === EG.nx || jj === EG.ny) val = Math.max(val, EG.h);
          RG.v[jj * W1 + ii] = val;
        }
        pts = bigLoop(RG, 0, 56);
        if (pts) lines.push({ kind: 'ripple', i: i, n: fx.ripple, pts: rotate(pts, g.rot) });
      }
      lines.forEach(function (l) { ring.push(l.pts); });
    }
    var outer = bbox(ring);
    function reach(u) { var m = -Infinity; ring.forEach(function (pts) { pts.forEach(function (p) { m = Math.max(m, (p[0] - cen[0]) * u[0] + (p[1] - cen[1]) * u[1]); }); }); return m; }
    var phi = r() * TAU, k;
    for (k = 0; k < (fx.sats || 0); k++) {
      var a = phi + k * TAU / (fx.sats + 0.7) + (r() - 0.5) * 0.5, u = [Math.cos(a), Math.sin(a)], rs = size * (0.06 + 0.07 * r()), d = reach(u) + rs * (1.25 + 0.9 * r()), p1 = r() * TAU, p2 = r() * TAU, sp = [];
      for (var q = 0; q < 28; q++) { var th = q / 28 * TAU, rr = rs * (1 + 0.09 * Math.sin(2 * th + p1) + 0.05 * Math.sin(3 * th + p2)); sp.push([cen[0] + u[0] * d + Math.cos(th) * rr, cen[1] + u[1] * d + Math.sin(th) * rr]); }
      sats.push(sp);
    }
    var geo = [];
    for (k = 0; k < (fx.geo || 0); k++) {
      var a2 = phi + Math.PI * 0.55 + k * TAU / (fx.geo + 0.9) + (r() - 0.5) * 0.6, u2 = [Math.cos(a2), Math.sin(a2)], gr = size * (0.06 + 0.06 * r()), d2 = reach(u2) * (0.78 + 0.4 * r()) + gr * 0.4;
      geo.push({ type: (k + Math.floor(r() * 2)) % 2 ? 'tri' : 'circle', x: cen[0] + u2[0] * d2, y: cen[1] + u2[1] * d2, r: gr, rot: r() * TAU });
    }
    var all = ring.concat(sats).concat(geo.map(function (o) { return [[o.x - o.r, o.y - o.r], [o.x + o.r, o.y + o.r]]; }));
    var gl = fx.glitch ? size * 0.03 : 0, ub = bbox(all);
    ub = [ub[0] - gl, ub[1] - gl, ub[2] + gl, ub[3] + gl];
    var box = G.box, pad = 0.03, kk = Math.min(box.w * (1 - 2 * pad) / ((ub[2] - ub[0]) || 1), box.h * (1 - 2 * pad) / ((ub[3] - ub[1]) || 1));
    var ox = box.x + box.w / 2 - (ub[0] + ub[2]) / 2 * kk, oy = box.y + box.h / 2 - (ub[1] + ub[3]) / 2 * kk;
    function map(pts) { return pts.map(function (p) { return [ox + p[0] * kk, oy + p[1] * kk]; }); }
    var mm = map(main);
    var out = { G: G, main: mm, mainBox: bbox([mm]), allBox: [ox + ub[0] * kk, oy + ub[1] * kk, ox + ub[2] * kk, oy + ub[3] * kk], sats: sats.map(map), size: size * kk, glitch: gl * kk,
      lines: lines.map(function (l) { return { kind: l.kind, i: l.i, n: l.n, pts: map(l.pts) }; }),
      geo: geo.map(function (o) { return { type: o.type, x: ox + o.x * kk, y: oy + o.y * kk, r: o.r * kk, rot: o.rot }; }),
      natural: (ub[2] - ub[0]) / ((ub[3] - ub[1]) || 1) };
    LCACHE[key] = out; LKEYS.push(key);
    if (LKEYS.length > 60) delete LCACHE[LKEYS.shift()];
    return out;
  }
  function svgOrganic(s, opts) {
    var L = layout(s), G = L.G, W = G.W, H = G.H, mn = Math.min(W, H), cols = s.colors, n = cols.length, defs = [], fx = s.fx || {};
    var mb = L.mainBox, box = { x: mb[0], y: mb[1], w: mb[2] - mb[0], h: mb[3] - mb[1] }, R = Math.max(box.w, box.h) / 2, cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    var mainD = closed(L.main, 1), shapeD = mainD + L.sats.map(function (p) { return closed(p, 1); }).join('');
    var mesh = s.grad === 'mesh', stip = s.noise === 'stipple' && s.grain > 0, content, spots = '';
    if (s.grad === 'radial') {
      var a = s.angle * Math.PI / 180;
      defs.push('<radialGradient id="g" gradientUnits="userSpaceOnUse" cx="' + f1(cx - Math.cos(a) * R * 0.18) + '" cy="' + f1(cy - Math.sin(a) * R * 0.18) + '" r="' + f1(R * 1.1) + '">' + stops(cols) + '</radialGradient>');
    } else if (!mesh) defs.push('<linearGradient id="g" ' + linearAttrs(box, s.angle) + '>' + stops(cols) + '</linearGradient>');
    if (mesh) spots = meshSpots(s, box, defs, W, H);
    if (stip) {
      defs.push(stippleFilter(s, W, H, Math.max(G.sd, mn * 0.012)));
      defs.push('<mask id="sm" maskUnits="userSpaceOnUse" x="0" y="0" width="' + W + '" height="' + H + '"><g filter="url(#sf)"><path d="' + shapeD + '" fill="#fff"/></g></mask>');
      content = '<g mask="url(#sm)"><rect width="' + W + '" height="' + H + '" fill="' + (mesh ? cols[0] : 'url(#g)') + '"/>' + spots + '</g>';
    } else {
      defs.push(filmFilter(s, W, H, G.sd, !opts.thumb && s.grain > 0));
      if (mesh) {
        defs.push('<clipPath id="mc"><path d="' + shapeD + '"/></clipPath>');
        content = '<g filter="url(#f)"><g clip-path="url(#mc)"><rect x="' + f1(box.x - R) + '" y="' + f1(box.y - R) + '" width="' + f1(box.w + 2 * R) + '" height="' + f1(box.h + 2 * R) + '" fill="' + cols[0] + '"/>' + spots + '</g></g>';
      } else content = '<g filter="url(#f)"><path d="' + shapeD + '" fill="url(#g)"/></g>';
    }
    /* Lines: crisp strokes. Echoes, ripples and accents behind; the glitch outline in front. */
    var lc = fx.lc || cols[n - 1], lw = (fx.lw || FXD.lw) * mn / 1000 * 2, behind = '', front = '';
    function st(c, w, op) { return ' fill="none" stroke="' + c + '" stroke-width="' + f1(w) + '" stroke-linejoin="round" stroke-linecap="round"' + (op < 1 ? ' stroke-opacity="' + (Math.round(op * 100) / 100) + '"' : ''); }
    L.geo.forEach(function (o) {
      if (o.type === 'circle') behind += '<circle cx="' + f1(o.x) + '" cy="' + f1(o.y) + '" r="' + f1(o.r) + '"' + st(lc, lw * 0.8, 0.9) + '/>';
      else { var t = []; for (var q = 0; q < 3; q++) { var aa = o.rot + q * TAU / 3; t.push(f1(o.x + Math.cos(aa) * o.r) + ' ' + f1(o.y + Math.sin(aa) * o.r)); } behind += '<path d="M' + t.join('L') + 'Z"' + st(lc, lw * 0.8, 0.9) + '/>'; }
    });
    L.lines.slice().reverse().forEach(function (l) {
      behind += '<path d="' + closed(l.pts, 1) + '"' + (l.kind === 'echo' ? st(lc, lw, 1 - (l.i - 1) / Math.max(1, l.n) * 0.55) : st(lc, lw * 0.6, 0.9 - 0.4 * l.i / (l.n + 1))) + '/>';
    });
    if (fx.glitch) {
      var gc = fx.gc || ['#FF4FD8', '#2EF2A5'], dg = L.glitch;
      front = '<path d="' + mainD + '"' + st(gc[0], lw, 1) + ' transform="translate(' + f1(dg) + ' ' + f1(-dg * 0.6) + ')"/><path d="' + mainD + '"' + st(gc[1], lw, 1) + ' transform="translate(' + f1(-dg) + ' ' + f1(dg * 0.6) + ')"/>';
    }
    return wrapSvg(W, H, defs, fadeWrap(s, W, H, defs, behind + content + front));
  }
  /* The aspect that fits an organic spec without empty bands (to size its layer); classic shapes keep theirs. */
  function autoAr(spec) {
    var s = clean(spec);
    if (!s || !SHAPE[s.shape].v2 || s.role === 'bg') return s;
    var nat = layout(s).natural;
    s.ar = Math.round(clamp(nat, 0.4, 2.5) * 100) / 100;
    return s;
  }
  function svgUrl(spec, opts) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(spec, opts)); }

  /* ---------- Colour sets: suggestions for 2â€“4 stops ---------- */
  var PALETTES = [
    ['deep-sea', 'Deep sea', '#0A2A8F #1F5CFF #35C9FF'], ['cotton', 'Cotton candy', '#FFD1E8 #FF9BCB #B9A6FF'], ['sunset', 'Sunset', '#FFB347 #FF6A88 #8F5BFF'],
    ['aurora', 'Aurora', '#34D399 #60A5FA #C084FC'], ['iris', 'Iridescent', '#9DF3FF #C7A6FF #FFB3E6 #FFF3A6'], ['ember', 'Ember', '#FFD0C0 #FF6B5B #D7263D'],
    ['citrus', 'Citrus', '#FFF6B8 #FFC93C #FF7E29'], ['lagoon', 'Lagoon', '#0369A1 #22D3EE #A7F3D0'], ['grape', 'Grape', '#5B21B6 #A855F7 #F472B6'],
    ['mint', 'Mint', '#DFFFF2 #7DEBB8 #22D3EE'], ['peach', 'Peach', '#FFE3CC #FFB38A #FF8F9F'], ['lilac', 'Lilac', '#EBDDFF #C7A8FF #8B5CF6'],
    ['neon', 'Neon', '#00F0FF #7A00FF #FF00C8'], ['forest', 'Fresh green', '#D9F99D #4CD964 #0FA968'], ['mist', 'White mist', '#FFFFFF #EEF2F7 #D9E2EC'],
    ['candy', 'Hot pink', '#FF7AC6 #FF2E88 #C2185B'], ['ocean', 'Ocean', '#E0F2FE #60A5FA #1E3A8A'], ['gold', 'Gold', '#FFF1C1 #FFC045 #FF8A00'],
    ['terracotta', 'Terracotta', '#9A3412 #EA580C #FED7AA'], ['riso', 'Risograph', '#0078BF #FF48B0 #FFE800'], ['ink', 'Ink duotone', '#111827 #E5E7EB'], ['memphis', 'Memphis', '#FDE047 #F472B6 #22D3EE']
  ].map(function (p) { return { id: p[0], name: p[1], colors: p[2].split(' ') }; });
  /* The twelve shown as one-tap chips in the creator. */
  var CHIPS = ['deep-sea', 'sunset', 'aurora', 'iris', 'cotton', 'citrus', 'lagoon', 'grape', 'neon', 'terracotta', 'riso', 'ink'];

  /* ---------- Presets: [id, name, group, shape, colours, settings] ----------
     settings: c complexity, s smooth, z size, t thick, n bend, b blur, f fade, g grain, k grain size, a direction, r aspect,
     gr l|r|p (linear, radial, pieces), o layer opacity %, m layer blend. Anything left out takes the shape's default. */
  var ROWS = [
    /* Soft clouds */
    ['cotton-candy', 'Cotton candy', 'Soft clouds', 'cloud', 'FFD1E8 FF9BCB FFC4A8', 'gr:p b40 g18'],
    ['sky-cloud', 'Sky cloud', 'Soft clouds', 'cloud', 'E0F2FF 9CD3FF 6FB6FF', 'gr:l a90 c60 b46'],
    ['lilac-puff', 'Lilac puff', 'Soft clouds', 'cloud', 'EBDDFF C7A8FF F3C6FF', 'c45 b42'],
    ['peach-cloud', 'Peach cloud', 'Soft clouds', 'cloud', 'FFE3CC FFB38A FF9F9F', 'c65 b38'],
    ['mint-cloud', 'Mint cloud', 'Soft clouds', 'cloud', 'DFFFF2 9EF0D1 7FD8FF', 'c50 b44'],
    ['storm-cloud', 'Storm cloud', 'Soft clouds', 'cloud', 'C9D3E6 8D9BB8 5B6787', 'gr:l a90 c80 b40 g30'],
    ['sunset-cloud', 'Sunset cloud', 'Soft clouds', 'cloud', 'FFB86B FF7A8A B46BFF', 'gr:l a0 c55 b40'],
    ['white-cloud', 'White cloud', 'Soft clouds', 'cloud', 'FFFFFF F4F7FB E6ECF5', 'c60 b55 g10 o90'],
    ['lemon-cloud', 'Lemon cloud', 'Soft clouds', 'cloud', 'FFF6B8 FFE27A FFD1A1', 'c40 b42'],
    ['lagoon-cloud', 'Lagoon cloud', 'Soft clouds', 'cloud', '3D7BFF 33D1FF A8F0FF', 'gr:l a120 c70 b38 g24'],
    ['rose-cloud', 'Rose cloud', 'Soft clouds', 'cloud', 'FFC2D1 FF8FAB E86A92', 'c35 b40'],
    ['aurora-cloud', 'Aurora cloud', 'Soft clouds', 'cloud', '7CFFCB 4FC3FF B388FF', 'gr:l a0 c75 b44'],
    /* Swooshes */
    ['orange-swoosh', 'Orange swoosh', 'Swooshes', 'swoosh', 'FFB347 FF7E29 FF4E50', 'n40 t55'],
    ['green-v', 'Green V-swoosh', 'Swooshes', 'swoosh', 'D9F99D 4CD964 0FA968', 'n100 t42 c8 r1.3 b22'],
    ['ocean-swoosh', 'Ocean swoosh', 'Swooshes', 'swoosh', '1E3CFF 2D9CFF 5EE7FF', 'n30 t60 c40'],
    ['pink-ribbon', 'Pink ribbon', 'Swooshes', 'swoosh', 'FF9ECF FF5FA8 C94BFF', 'n-35 t45 c55'],
    ['gold-arc', 'Gold arc', 'Swooshes', 'swoosh', 'FFE29A FFC045 FF8A00', 'n70 t35 c10'],
    ['teal-sweep', 'Teal sweep', 'Swooshes', 'swoosh', '6FF7E8 1FC8C8 0A7F9A', 'n20 t70 c35 b34'],
    ['violet-sweep', 'Violet sweep', 'Swooshes', 'swoosh', 'C4B5FD 8B5CF6 5B21B6', 'n50 t50 c25 f30'],
    ['red-streak', 'Red streak', 'Swooshes', 'swoosh', 'FF8A80 FF3B3B C2185B', 'n15 t30 c20 r2.2 b20'],
    ['rainbow-arc', 'Rainbow arc', 'Swooshes', 'swoosh', 'FF5F6D FFC371 47E891 3DA5FF', 'n80 t50 c5 b26'],
    ['mint-stroke', 'Mint stroke', 'Swooshes', 'swoosh', 'CFFFE5 7DEBB8 36C2A0', 'n-20 t40 c60'],
    ['dusk-swoosh', 'Dusk swoosh', 'Swooshes', 'swoosh', 'FF9A8B FF6A88 6A4BFF', 'n55 t65 c30 b36'],
    ['s-curve', 'S-curve', 'Swooshes', 'swoosh', '9DB5FF 6F7BFF F08CFF', 'n-10 t45 c85'],
    /* Rings */
    ['iridescent-ring', 'Iridescent ring', 'Rings', 'ring', '9DF3FF C7A6FF FFB3E6 FFF3A6', 't35 c40 n30 g24'],
    ['holo-loop', 'Holo loop', 'Rings', 'ring', '7DF9FF 9B8CFF FF8AD8', 'n60 t45 c55'],
    ['blue-halo', 'Blue halo', 'Rings', 'ring', '2563EB 38BDF8 A5F3FC', 'n10 t40 c20'],
    ['pink-halo', 'Pink halo', 'Rings', 'ring', 'FF7EB6 FFB3D9 FF4D94', 'n25 t50 c30'],
    ['golden-loop', 'Golden loop', 'Rings', 'ring', 'FFE08A FFB547 FF7A45', 'n55 t38 c45'],
    ['mint-halo', 'Mint halo', 'Rings', 'ring', 'B5FFE1 5EEAD4 22D3EE', 'n0 t30 c25 b32'],
    ['fine-halo', 'Fine halo', 'Rings', 'ring', 'E0E7FF A5B4FC 818CF8', 'n15 t10 c15 b14'],
    ['donut-glow', 'Donut glow', 'Rings', 'ring', 'FDBA74 FB7185 C084FC', 'n5 t88 c20 b30'],
    ['tilted-orbit', 'Tilted orbit', 'Rings', 'ring', '93C5FD C4B5FD F9A8D4', 'n85 t40 c35 r1.6'],
    ['twisted-loop', 'Twisted loop', 'Rings', 'ring', '6EE7B7 3B82F6 A855F7', 'n45 t55 c95'],
    ['peach-halo', 'Peach halo', 'Rings', 'ring', 'FFE5D0 FFB997 FF8F70', 'n20 t60 c10 b36'],
    /* Glows */
    ['yellow-glow', 'Yellow glow', 'Glows', 'glow', 'FFF7AE FFE45C FFC93C', 'b30'],
    ['white-glow', 'White glow', 'Glows', 'glow', 'FFFFFF F5F8FF E8EEFF', 'b36'],
    ['peach-glow', 'Peach glow', 'Glows', 'glow', 'FFE5D0 FFB997 FF8F70', 'b34'],
    ['pink-glow', 'Pink glow', 'Glows', 'glow', 'FFE0F0 FF9CCF FF5CAE', 'b34 c30'],
    ['blue-glow', 'Blue glow', 'Glows', 'glow', 'E0F0FF 7CC4FF 2E8BFF', 'b32'],
    ['violet-glow', 'Violet glow', 'Glows', 'glow', 'F0E6FF C3A1FF 8B5CF6', 'b36 c25'],
    ['green-glow', 'Green glow', 'Glows', 'glow', 'EFFFD6 B4F06A 5CD65C', 'b34'],
    ['cyan-glow', 'Cyan glow', 'Glows', 'glow', 'E6FFFF 7FF3FF 00C2E0', 'b32'],
    ['sun-glow', 'Sun glow', 'Glows', 'glow', 'FFF1C1 FFB648 FF6B1A', 'b30 g14'],
    ['ember-glow', 'Ember glow', 'Glows', 'glow', 'FFD0C0 FF6B5B D7263D', 'b34 c40'],
    ['morning-mist', 'Morning mist', 'Glows', 'glow', 'FFFFFF EEF2F7 D9E2EC', 'b60 c45 r1.8 o80'],
    ['sunrise-glow', 'Sunrise glow', 'Glows', 'glow', 'FFF3B0 FF9F80 FF5E9C', 'b34 r1.3'],
    /* Mesh orbs */
    ['deep-sea-orb', 'Deep sea orb', 'Mesh orbs', 'orb', '0B1E8A 1E5BFF 38D0FF 9BF4FF', 'g34 b16'],
    ['candy-orb', 'Candy orb', 'Mesh orbs', 'orb', 'FF9ACB FFD3A5 A0C4FF', 'b18'],
    ['sunset-orb', 'Sunset orb', 'Mesh orbs', 'orb', 'FF6B6B FFB86B FFE66D', 'b18'],
    ['grape-orb', 'Grape orb', 'Mesh orbs', 'orb', '5B21B6 A855F7 F472B6', 'b16 g32'],
    ['mint-orb', 'Mint orb', 'Mesh orbs', 'orb', '0EA5A4 5EEAD4 C7F9CC', 'b18'],
    ['fire-orb', 'Fire orb', 'Mesh orbs', 'orb', 'B91C1C F97316 FDE047', 'b16 g30'],
    ['lagoon-orb', 'Lagoon orb', 'Mesh orbs', 'orb', '0369A1 22D3EE A7F3D0', 'b18'],
    ['berry-orb', 'Berry orb', 'Mesh orbs', 'orb', '9D174D EC4899 FBCFE8', 'b16'],
    ['aurora-orb', 'Aurora orb', 'Mesh orbs', 'orb', '34D399 60A5FA C084FC', 'b20 c40'],
    ['peach-orb', 'Peach orb', 'Mesh orbs', 'orb', 'FDBA74 FCA5A5 FDE68A', 'b20'],
    ['cosmic-orb', 'Cosmic orb', 'Mesh orbs', 'orb', '1E1B4B 6D28D9 EC4899 F59E0B', 'b14 g36'],
    ['ice-orb', 'Ice orb', 'Mesh orbs', 'orb', 'DBEAFE 93C5FD E0E7FF', 'b22 g18'],
    /* Wisps */
    ['purple-wisps', 'Purple wisps', 'Wisps', 'wisp', 'C4B5FD A78BFA 7C3AED', 'c60 t30'],
    ['smoke-wisps', 'Smoke wisps', 'Wisps', 'wisp', 'E5E7EB CBD5E1 94A3B8', 'c70 t25 b30'],
    ['pink-wisps', 'Pink wisps', 'Wisps', 'wisp', 'FBCFE8 F9A8D4 EC4899', 'c55 t35'],
    ['blue-wisps', 'Blue wisps', 'Wisps', 'wisp', 'BFDBFE 60A5FA 2563EB', 'c65 t30 n-30'],
    ['gold-wisps', 'Gold wisps', 'Wisps', 'wisp', 'FEF3C7 FCD34D F59E0B', 'c50 t28'],
    ['teal-wisps', 'Teal wisps', 'Wisps', 'wisp', '99F6E4 2DD4BF 0D9488', 'c75 t22'],
    ['aurora-wisps', 'Aurora wisps', 'Wisps', 'wisp', '6EE7B7 67E8F9 A78BFA', 'c90 t26 b32'],
    ['flame-wisps', 'Flame wisps', 'Wisps', 'wisp', 'FDBA74 FB923C EF4444', 'c45 t40 n40'],
    ['silk-ribbon', 'Silk ribbon', 'Wisps', 'wisp', 'FFE4E6 FDA4AF FB7185', 'c25 t60 n30'],
    ['night-wisps', 'Night wisps', 'Wisps', 'wisp', '818CF8 C084FC F0ABFC', 'c80 t24'],
    /* Blobs and domes */
    ['deep-blue', 'Deep blue blob', 'Blobs', 'blob', '0A2A8F 1F5CFF 35C9FF', 'c45 s70 b38 g36 a150'],
    ['red-smudge', 'Red smudge', 'Blobs', 'blob', 'FF6B6B E63946 B5172F', 'c75 s35 b30 g30 r1.4'],
    ['hot-pink-dome', 'Hot-pink dome', 'Blobs', 'dome', 'FF7AC6 FF2E88 FF4FA3', 'b28 g24'],
    ['purple-blob', 'Purple blob', 'Blobs', 'blob', '7C3AED A855F7 E879F9', 'c40 b40'],
    ['cyan-blob', 'Cyan blob', 'Blobs', 'blob', '22D3EE 67E8F9 A5F3FC', 'c55 b42 a60'],
    ['tangerine-blob', 'Tangerine blob', 'Blobs', 'blob', 'FDBA74 FB923C F97316', 'c35 b40'],
    ['lime-blob', 'Lime blob', 'Blobs', 'blob', 'D9F99D A3E635 84CC16', 'c60 b38'],
    ['butter-blob', 'Butter blob', 'Blobs', 'blob', 'FEF3C7 FDE68A FBBF24', 'c30 b44 gr:r'],
    ['peach-dome', 'Peach dome', 'Blobs', 'dome', 'FFD6A5 FFADAD FFC6FF', 'b34 c20'],
    ['sky-dome', 'Sky dome', 'Blobs', 'dome', 'BAE6FD 7DD3FC 38BDF8', 'b32 c35'],
    ['mint-dome', 'Mint dome', 'Blobs', 'dome', 'A7F3D0 6EE7B7 34D399', 'b30 c15'],
    ['lava-blob', 'Lava blob', 'Blobs', 'blob', 'F43F5E FB923C FACC15', 'c85 s55 b30 g30'],
    ['ink-blob', 'Ink blob', 'Blobs', 'blob', '1E293B 334155 475569', 'c50 b36 g40'],
    ['silver-smudge', 'Silver smudge', 'Blobs', 'blob', 'F1F5F9 CBD5E1 94A3B8', 'c75 s40 b34 r1.5'],
    /* Pastel */
    ['pastel-dream', 'Pastel dream', 'Pastel', 'cloud', 'FBCFE8 DDD6FE BAE6FD', 'c55 b44'],
    ['pastel-ring', 'Pastel ring', 'Pastel', 'ring', 'E9D5FF FBCFE8 FEF3C7', 'n40 t50 c40'],
    ['pastel-swoosh', 'Pastel swoosh', 'Pastel', 'swoosh', 'BBF7D0 BAE6FD DDD6FE', 'n45 t60'],
    ['pastel-orb', 'Pastel orb', 'Pastel', 'orb', 'FECDD3 FDE68A A7F3D0', 'b20 g20'],
    ['pastel-glow', 'Pastel glow', 'Pastel', 'glow', 'FCE7F3 E0E7FF DBEAFE', 'b36 c30'],
    ['pastel-blob', 'Pastel blob', 'Pastel', 'blob', 'FDE2E4 E2ECE9 BEE1E6', 'c50 b42 a45'],
    ['pastel-wisps', 'Pastel wisps', 'Pastel', 'wisp', 'E0F2FE F5D0FE FBCFE8', 'c60 t35'],
    ['pastel-dome', 'Pastel dome', 'Pastel', 'dome', 'FFE4E6 FEF9C3 E0F2FE', 'b34'],
    ['lavender-haze', 'Lavender haze', 'Pastel', 'blob', 'DDD6FE C7D2FE E9D5FF', 'c30 b55 g12'],
    ['baby-cloud', 'Baby cloud', 'Pastel', 'cloud', 'E0F2FE FCE7F3 FEF9C3', 'c40 b42'],
    /* Vivid */
    ['vivid-burst', 'Vivid burst', 'Vivid', 'orb', 'FF006E FB5607 FFBE0B', 'b14 g30'],
    ['electric-swoosh', 'Electric swoosh', 'Vivid', 'swoosh', '3A86FF 8338EC FF006E', 'n50 t55 c30'],
    ['vivid-ring', 'Vivid ring', 'Vivid', 'ring', 'FF0054 FFBD00 00F5D4', 'n30 t45 c50'],
    ['electric-blob', 'Electric blob', 'Vivid', 'blob', '00F5FF 0066FF 7B2FFF', 'c50 b34 g30'],
    ['pop-cloud', 'Pop cloud', 'Vivid', 'cloud', 'FF5E5B FFED66 00CECB', 'c60 b36'],
    ['acid-wisps', 'Acid wisps', 'Vivid', 'wisp', 'B8FF00 00FFA3 00D1FF', 'c70 t30'],
    ['magenta-glow', 'Magenta glow', 'Vivid', 'glow', 'FFB3F7 FF00E5 C800FF', 'b30'],
    ['citrus-blob', 'Citrus blob', 'Vivid', 'blob', 'FFEA00 FF9E00 FF5400', 'c40 b36 a90'],
    ['tropical-orb', 'Tropical orb', 'Vivid', 'orb', '00BBF9 00F5D4 FEE440', 'b16'],
    ['rgb-swoosh', 'RGB swoosh', 'Vivid', 'swoosh', 'FF0040 00FF95 0080FF', 'n-40 t50 c45'],
    /* Dark mode: bright light for dark pages (Screen blend) */
    ['neon-orb', 'Neon orb', 'Dark mode', 'orb', '7B2FFF 00E1FF FF2BD6', 'b16 g30 m:screen'],
    ['cyber-ring', 'Cyber ring', 'Dark mode', 'ring', '00F0FF 7A00FF FF00C8', 'n40 t40 c45 m:screen'],
    ['plasma-glow', 'Plasma glow', 'Dark mode', 'glow', 'FF3CAC 784BA0 2B86C5', 'b30 m:screen'],
    ['aurora-night', 'Aurora night', 'Dark mode', 'wisp', '00FFA3 00C2FF 9D4EDD', 'c80 t30 m:screen'],
    ['ember-cloud', 'Ember cloud', 'Dark mode', 'cloud', 'FF7A00 FF0054 9E0059', 'c55 b40 m:screen'],
    ['deep-space', 'Deep space', 'Dark mode', 'blob', '3A0CA3 4361EE 4CC9F0', 'c45 b40 g34 m:screen'],
    ['toxic-swoosh', 'Toxic swoosh', 'Dark mode', 'swoosh', '39FF14 00FFC6 00B3FF', 'n45 t50 m:screen'],
    ['violet-mist', 'Violet mist', 'Dark mode', 'glow', '9D4EDD C77DFF E0AAFF', 'b50 c40 r1.6 o75 m:screen'],
    ['ultraviolet', 'Ultraviolet', 'Dark mode', 'orb', '240046 7B2CBF E0AAFF', 'b16 g36'],
    ['night-dome', 'Night dome', 'Dark mode', 'dome', '4CC9F0 4361EE 7209B7', 'b32 m:screen'],
    /* ---- Round 5: organic families, grainy stipple, layered fluid compositions, duotones and poster glows ----
       Extra settings: l lobes / corners / bumps / points / form, nz:s stipple noise, gr:m mesh glow,
       x: layers (e echoes, r ripples, g glitch, s satellites, o outline accents, d spacing, w line width), lc: line colour,
       gc: the two glitch colours. */
    /* Lobes & peanuts */
    ['blue-peanut', 'Blue peanut', 'Lobes & peanuts', 'lobed', '1F5CFF 35C9FF', 'l2 c40 b22'],
    ['peach-peanut', 'Peach peanut', 'Lobes & peanuts', 'lobed', 'FFD6A5 FFB38A FF8F9F', 'l2 c30 b26'],
    ['lilac-lobes', 'Lilac lobes', 'Lobes & peanuts', 'lobed', 'F0ABFC C7A8FF 8B5CF6', 'l3 c55 b24'],
    ['coral-trio', 'Coral trio', 'Lobes & peanuts', 'lobed', 'FFC371 FF8A80 FF5E62', 'l3 c45 b20 g24'],
    ['mint-bubbles', 'Mint bubbles', 'Lobes & peanuts', 'lobed', 'A7F3D0 34D399 22D3EE', 'l4 c60 b22'],
    ['sky-lobes', 'Sky lobes', 'Lobes & peanuts', 'lobed', 'BAE6FD 60A5FA 2563EB', 'l3 c35 b24 a90'],
    ['lemon-lobes', 'Lemon lobes', 'Lobes & peanuts', 'lobed', 'FEF08A FACC15 FB923C', 'l3 c50 b20'],
    ['berry-cluster', 'Berry cluster', 'Lobes & peanuts', 'lobed', 'F472B6 C026D3 7C3AED', 'l5 c55 b22 g26'],
    ['ink-peanut', 'Ink peanut', 'Lobes & peanuts', 'lobed', '94A3B8 475569 1E293B', 'l2 c35 b16 g34'],
    ['rose-lobes', 'Rose lobes', 'Lobes & peanuts', 'lobed', 'FFC2D1 FF8FAB E86A92', 'l4 c40 b26'],
    ['ocean-lobes', 'Ocean lobes', 'Lobes & peanuts', 'lobed', '0EA5E9 2563EB 1E3A8A', 'l3 c65 b20 gr:r'],
    ['sunny-trio', 'Sunny trio', 'Lobes & peanuts', 'lobed', 'FFE29A FFB547 FF7A45', 'l3 c30 b22 gr:m'],
    ['aqua-pair', 'Aqua pair', 'Lobes & peanuts', 'lobed', '5EEAD4 06B6D4 0891B2', 'l2 c60 b18'],
    ['grape-lobes', 'Grape lobes', 'Lobes & peanuts', 'lobed', 'A78BFA 7C3AED 4C1D95', 'l4 c50 b20 gr:m'],
    /* Beans */
    ['blue-bean', 'Blue bean', 'Beans', 'bean', '60A5FA 2563EB 1E40AF', 'n55 t45 b20'],
    ['jelly-bean', 'Jelly bean', 'Beans', 'bean', 'FFB3D9 FF7AC6 FF2E88', 'n40 t55 b18 g22'],
    ['coral-kidney', 'Coral kidney', 'Beans', 'bean', 'FFB4A2 FF7F6B E5383B', 'n80 t50 b22'],
    ['mint-pill', 'Mint pill', 'Beans', 'bean', 'D1FAE5 6EE7B7 10B981', 'n10 t60 b20'],
    ['violet-bean', 'Violet bean', 'Beans', 'bean', 'DDD6FE A78BFA 6D28D9', 'n65 t40 b24 gr:m'],
    ['sand-bean', 'Sand bean', 'Beans', 'bean', 'FDE68A F59E0B B45309', 'n50 t50 b18 g30'],
    ['lagoon-bean', 'Lagoon bean', 'Beans', 'bean', 'A7F3D0 22D3EE 0369A1', 'n70 t45 c60 b22'],
    ['peach-kidney', 'Peach kidney', 'Beans', 'bean', 'FFE5D0 FFB997 FF8F70', 'n85 t55 b26'],
    ['night-bean', 'Night bean', 'Beans', 'bean', '312E81 6366F1 A5B4FC', 'n45 t50 b16 g34'],
    ['lime-pill', 'Lime pill', 'Beans', 'bean', 'ECFCCB A3E635 4D7C0F', 'n5 t70 b18'],
    ['candy-bean', 'Candy bean', 'Beans', 'bean', 'FBCFE8 C4B5FD 93C5FD', 'n60 t45 b26 gr:m'],
    ['red-bean', 'Red bean', 'Beans', 'bean', 'FCA5A5 EF4444 991B1B', 'n75 t40 c55 b20'],
    /* Drops & hearts */
    ['water-drop', 'Water drop', 'Drops & hearts', 'drop', 'E0F2FE 7DD3FC 0284C7', 'l1 t40 b16 a90'],
    ['ink-drop', 'Ink drop', 'Drops & hearts', 'drop', '6366F1 312E81 0F172A', 'l1 t55 b14 g30'],
    ['honey-drop', 'Honey drop', 'Drops & hearts', 'drop', 'FEF3C7 FBBF24 D97706', 'l1 t50 b18 a90'],
    ['rose-drop', 'Rose drop', 'Drops & hearts', 'drop', 'FFE4E6 FDA4AF E11D48', 'l1 t35 b18'],
    ['mint-drop', 'Mint drop', 'Drops & hearts', 'drop', 'ECFDF5 6EE7B7 059669', 'l1 t45 b18 gr:r'],
    ['ocean-drop', 'Ocean drop', 'Drops & hearts', 'drop', '67E8F9 3B82F6 1E3A8A', 'l1 t60 c50 b18 gr:r'],
    ['soft-heart', 'Soft heart', 'Drops & hearts', 'drop', 'FFC2D1 FF5C8A E11D48', 'l2 b18 a90'],
    ['candy-heart', 'Candy heart', 'Drops & hearts', 'drop', 'FBCFE8 F472B6 C026D3', 'l2 b20 gr:m'],
    ['peach-heart', 'Peach heart', 'Drops & hearts', 'drop', 'FFE3CC FFB38A FF6B6B', 'l2 b22'],
    ['lilac-heart', 'Lilac heart', 'Drops & hearts', 'drop', 'EDE9FE C4B5FD 8B5CF6', 'l2 b20 gr:r'],
    ['fire-heart', 'Fire heart', 'Drops & hearts', 'drop', 'FDE047 FB923C DC2626', 'l2 b16 g26'],
    ['glow-heart', 'Glow heart', 'Drops & hearts', 'drop', 'FF9CCF FF3CAC 784BA0', 'l2 b24 m:screen'],
    /* Commas */
    ['blue-comma', 'Blue comma', 'Commas', 'comma', '93C5FD 3B82F6 1D4ED8', 'n60 b18'],
    ['coral-comma', 'Coral comma', 'Commas', 'comma', 'FFB4A2 FF6B6B C9184A', 'n80 b20'],
    ['mint-comma', 'Mint comma', 'Commas', 'comma', 'A7F3D0 34D399 047857', 'n40 t60 b18'],
    ['violet-swirl', 'Violet swirl', 'Commas', 'comma', 'E9D5FF A855F7 6B21A8', 'n100 b20 gr:m'],
    ['sun-comma', 'Sun comma', 'Commas', 'comma', 'FEF08A FDBA74 F97316', 'n70 t40 b16 g24'],
    ['paisley-pink', 'Paisley pink', 'Commas', 'comma', 'FBCFE8 EC4899 9D174D', 'n90 t55 b18'],
    ['teal-tadpole', 'Teal tadpole', 'Commas', 'comma', '99F6E4 14B8A6 0F766E', 'n50 t30 b16'],
    ['ink-comma', 'Ink comma', 'Commas', 'comma', '475569 1E293B 0F172A', 'n75 b14 g36'],
    ['peach-curl', 'Peach curl', 'Commas', 'comma', 'FFE5D0 FFB997 FB7185', 'n95 t50 b22 gr:r'],
    ['aurora-comma', 'Aurora comma', 'Commas', 'comma', '6EE7B7 60A5FA C084FC', 'n65 b20'],
    /* Pebbles: rounded triangles, squares and stones */
    ['tri-pebble', 'Triangle pebble', 'Pebbles', 'poly', 'FDBA74 FB923C EA580C', 'l3 s55 n40 b16'],
    ['soft-triangle', 'Soft triangle', 'Pebbles', 'poly', 'C7D2FE 818CF8 4F46E5', 'l3 s80 n60 b18'],
    ['square-pebble', 'Square pebble', 'Pebbles', 'poly', 'A7F3D0 34D399 059669', 'l4 s60 n30 b16'],
    ['river-stone', 'River stone', 'Pebbles', 'poly', 'E7E5E4 A8A29E 57534E', 'l5 s70 n50 c60 b18 g30'],
    ['pink-pebble', 'Pink pebble', 'Pebbles', 'poly', 'FBCFE8 F472B6 DB2777', 'l4 s75 n55 b18'],
    ['sky-pebble', 'Sky pebble', 'Pebbles', 'poly', 'E0F2FE 7DD3FC 0EA5E9', 'l5 s65 n45 b18 gr:r'],
    ['lemon-triangle', 'Lemon triangle', 'Pebbles', 'poly', 'FEF9C3 FDE047 EAB308', 'l3 s50 n30 c40 b16'],
    ['violet-stone', 'Violet stone', 'Pebbles', 'poly', 'DDD6FE A78BFA 7C3AED', 'l6 s60 n50 b18 gr:m'],
    ['coral-pebble', 'Coral pebble', 'Pebbles', 'poly', 'FFD6CC FF8A73 F2542D', 'l4 s50 n70 c55 b16'],
    ['night-pebble', 'Night pebble', 'Pebbles', 'poly', '1E1B4B 4338CA 818CF8', 'l3 s65 n50 b14 g32'],
    ['jade-pebble', 'Jade pebble', 'Pebbles', 'poly', 'D1FAE5 5EEAD4 0D9488', 'l5 s55 n40 c35 b18'],
    ['candy-triangle', 'Candy triangle', 'Pebbles', 'poly', 'FBCFE8 C4B5FD 93C5FD', 'l3 s70 n70 b20 gr:m'],
    ['sand-stone', 'Sand stone', 'Pebbles', 'poly', 'FEF3C7 FCD34D D97706', 'l6 s70 n35 c50 b16 g28'],
    ['berry-square', 'Berry square', 'Pebbles', 'poly', 'F9A8D4 BE185D 831843', 'l4 s65 n55 b16'],
    /* Puffy clouds */
    ['puffy-white', 'Puffy white cloud', 'Puffy clouds', 'bumpy', 'FFFFFF F1F5F9 CBD5E1', 'l8 b22 g12'],
    ['puffy-sky', 'Puffy sky', 'Puffy clouds', 'bumpy', 'E0F2FE 93C5FD 3B82F6', 'l9 b22 a90'],
    ['puffy-pink', 'Puffy pink', 'Puffy clouds', 'bumpy', 'FFE4E6 F9A8D4 EC4899', 'l7 b22'],
    ['mint-scallop', 'Mint scallop', 'Puffy clouds', 'bumpy', 'D1FAE5 6EE7B7 10B981', 'l10 c30 b18'],
    ['sunset-puff', 'Sunset puff', 'Puffy clouds', 'bumpy', 'FDBA74 F472B6 A78BFA', 'l8 b24 a0'],
    ['lilac-puffy', 'Lilac puffy', 'Puffy clouds', 'bumpy', 'EDE9FE C4B5FD 8B5CF6', 'l6 b22 gr:m'],
    ['storm-puff', 'Storm puff', 'Puffy clouds', 'bumpy', 'CBD5E1 64748B 334155', 'l9 c60 b20 g30'],
    ['lemon-puff', 'Lemon puff', 'Puffy clouds', 'bumpy', 'FEF9C3 FDE68A F59E0B', 'l7 b22 gr:r'],
    ['flower-puff', 'Flower puff', 'Puffy clouds', 'bumpy', 'FECDD3 FB7185 E11D48', 'l6 c20 s70 b18 gr:r'],
    ['aqua-puff', 'Aqua puff', 'Puffy clouds', 'bumpy', 'CFFAFE 67E8F9 0891B2', 'l11 c45 b20'],
    ['peach-puff', 'Peach puff', 'Puffy clouds', 'bumpy', 'FFEDD5 FDBA74 FB7185', 'l9 c35 b24'],
    ['dream-puff', 'Dream puff', 'Puffy clouds', 'bumpy', 'FBCFE8 DDD6FE BAE6FD', 'l8 c40 b26 gr:m'],
    /* Soft stars and sparkles */
    ['soft-sparkle', 'Soft sparkle', 'Soft stars', 'star', 'FFFFFF FDE68A F59E0B', 'l4 t20 s55 b14 gr:r'],
    ['blue-sparkle', 'Blue sparkle', 'Soft stars', 'star', 'E0F2FE 60A5FA 1D4ED8', 'l4 t25 b14 gr:r'],
    ['pink-star', 'Pink star', 'Soft stars', 'star', 'FCE7F3 F472B6 BE185D', 'l5 t45 s50 b16 gr:r'],
    ['gold-burst', 'Gold burst', 'Soft stars', 'star', 'FEF3C7 FBBF24 B45309', 'l8 t50 s45 b14 g20 gr:r'],
    ['violet-twinkle', 'Violet twinkle', 'Soft stars', 'star', 'F5F3FF A78BFA 6D28D9', 'l4 t15 s40 b12 gr:r'],
    ['mint-star', 'Mint star', 'Soft stars', 'star', 'ECFDF5 6EE7B7 047857', 'l6 t50 s60 b16 gr:r'],
    ['coral-flower', 'Coral flower', 'Soft stars', 'star', 'FFE4E6 FDA4AF F43F5E', 'l6 t75 s70 b16 gr:r'],
    ['sun-star', 'Sun star', 'Soft stars', 'star', 'FEF08A FB923C EF4444', 'l7 t55 s55 b14 gr:r'],
    ['ice-sparkle', 'Ice sparkle', 'Soft stars', 'star', 'FFFFFF BAE6FD 38BDF8', 'l4 t30 s50 b18 gr:r'],
    ['lilac-flower', 'Lilac flower', 'Soft stars', 'star', 'FAF5FF E9D5FF A855F7', 'l5 t80 s75 b18 gr:r'],
    ['night-star', 'Night star', 'Soft stars', 'star', 'C7D2FE 6366F1 312E81', 'l4 t25 s50 b12 g30 gr:r'],
    ['three-point', 'Three-point star', 'Soft stars', 'star', 'FDE68A F97316 BE123C', 'l3 t35 s55 b14 gr:r'],
    /* Arches & L shapes */
    ['rainbow-arch', 'Rainbow arch', 'Arches & L shapes', 'arch', 'FF5F6D FFC371 47E891 3DA5FF', 'l1 t55 n40 b16 a0'],
    ['peach-arch', 'Peach arch', 'Arches & L shapes', 'arch', 'FFE5D0 FFB997 FF8F70', 'l1 t65 n30 b18'],
    ['blue-arch', 'Blue arch', 'Arches & L shapes', 'arch', 'BFDBFE 3B82F6 1E3A8A', 'l1 t45 n60 b16'],
    ['sage-arch', 'Sage arch', 'Arches & L shapes', 'arch', 'ECFCCB A3B18A 588157', 'l1 t70 n20 b18 g24'],
    ['coral-l', 'Coral L', 'Arches & L shapes', 'arch', 'FDBA74 FB7185 E11D48', 'l2 t55 b16'],
    ['violet-l', 'Violet L', 'Arches & L shapes', 'arch', 'DDD6FE 8B5CF6 4C1D95', 'l2 t65 b16 gr:m'],
    ['mint-l', 'Mint L', 'Arches & L shapes', 'arch', 'A7F3D0 10B981 065F46', 'l2 t45 b14'],
    ['lemon-hook', 'Lemon hook', 'Arches & L shapes', 'arch', 'FEF08A FACC15 CA8A04', 'l3 t55 b16'],
    ['pink-hook', 'Pink hook', 'Arches & L shapes', 'arch', 'FBCFE8 EC4899 9D174D', 'l3 t60 b16 gr:r'],
    ['night-arch', 'Night arch', 'Arches & L shapes', 'arch', 'A5B4FC 4338CA 1E1B4B', 'l1 t50 n70 b14 g30'],
    ['terracotta-arch', 'Terracotta arch', 'Arches & L shapes', 'arch', 'FED7AA EA580C 9A3412', 'l1 t60 n50 b16 g26'],
    ['sky-l', 'Sky L', 'Arches & L shapes', 'arch', 'E0F2FE 38BDF8 0369A1', 'l2 t50 b18 gr:r'],
    /* Grainy: dithered noise gradients, a dark core breaking into grain at the edge */
    ['grainy-orange', 'Grainy orange', 'Grainy', 'lobed', 'C2410C F97316 FDBA74', 'nz:s gr:r l3 b41 g75 k1.4'],
    ['grainy-blue-bean', 'Grainy blue bean', 'Grainy', 'bean', '1E3A8A 2563EB 93C5FD', 'nz:s gr:r b45 g80'],
    ['grainy-pink-star', 'Grainy pink star', 'Grainy', 'star', '9D174D EC4899 FBCFE8', 'nz:s gr:r l4 t20 b34 g80'],
    ['grainy-sun', 'Grainy sun', 'Grainy', 'glow', 'B45309 F59E0B FEF3C7', 'nz:s b38 g85'],
    ['grainy-ink-pebble', 'Grainy ink pebble', 'Grainy', 'poly', '0F172A 334155 94A3B8', 'nz:s gr:r l3 b41 g80 k1.8'],
    ['grainy-violet-drop', 'Grainy violet drop', 'Grainy', 'drop', '4C1D95 7C3AED DDD6FE', 'nz:s gr:r l1 b38 g75'],
    ['grainy-red-heart', 'Grainy red heart', 'Grainy', 'drop', '7F1D1D DC2626 FCA5A5', 'nz:s gr:r l2 b38 g80'],
    ['grainy-teal-comma', 'Grainy teal comma', 'Grainy', 'comma', '134E4A 0D9488 99F6E4', 'nz:s gr:r b41 g75'],
    ['grainy-cloud', 'Grainy cloud', 'Grainy', 'bumpy', '1E40AF 60A5FA DBEAFE', 'nz:s gr:r l8 b41 g70'],
    ['grainy-arch', 'Grainy arch', 'Grainy', 'arch', '9A3412 EA580C FED7AA', 'nz:s gr:l l1 t60 b38 g80 a90'],
    ['grainy-l', 'Grainy L', 'Grainy', 'arch', '1E1B4B 6366F1 C7D2FE', 'nz:s gr:l l2 b38 g80 a45'],
    ['grainy-peanut', 'Grainy peanut', 'Grainy', 'lobed', '166534 22C55E BBF7D0', 'nz:s gr:r l2 b41 g75'],
    ['dither-orb', 'Dither orb', 'Grainy', 'glow', '0B1E8A 1E5BFF 9BF4FF', 'nz:s b49 g90 k1.2'],
    ['dither-swoosh', 'Dither swoosh', 'Grainy', 'swoosh', '831843 DB2777 FBCFE8', 'nz:s n50 t60 b30 g80'],
    ['grainy-mint', 'Grainy mint', 'Grainy', 'bean', '065F46 10B981 D1FAE5', 'nz:s gr:l n30 t70 b45 g70 a90'],
    ['grainy-sparkle', 'Grainy sparkle', 'Grainy', 'star', '111827 4B5563 E5E7EB', 'nz:s gr:r l4 t15 b30 g85'],
    ['grainy-gold', 'Grainy gold', 'Grainy', 'poly', '92400E F59E0B FDE68A', 'nz:s gr:r l5 s70 b41 g75'],
    ['grainy-lilac-puff', 'Grainy lilac puff', 'Grainy', 'bumpy', '5B21B6 A78BFA EDE9FE', 'nz:s gr:r l7 b38 g70'],
    ['grainy-coral', 'Grainy coral', 'Grainy', 'lobed', '9F1239 F43F5E FECDD3', 'nz:s gr:m l4 b38 g70'],
    ['stipple-moon', 'Stipple moon', 'Grainy', 'glow', '1F2937 6B7280 F3F4F6', 'nz:s b34 g90 k2'],
    /* Fluid layers: a main shape with echo outlines, contour ripples, glitch edges, satellites and accents (one layer) */
    ['fluid-echo', 'Fluid echo', 'Fluid layers', 'lobed', 'FF4FD8 8B5CF6 22D3EE', 'l3 b8 x:e3.d12.w3 lc:8B5CF6'],
    ['contour-ripple', 'Contour ripple', 'Fluid layers', 'bean', '60A5FA 2563EB', 'b10 x:r6.d10.w2 lc:2563EB'],
    ['glitch-blob', 'Glitch blob', 'Fluid layers', 'lobed', 'A78BFA 7C3AED', 'l3 b6 x:g1.w3 gc:FF4FD8.2EF2A5'],
    ['orbit-blob', 'Orbit blob', 'Fluid layers', 'lobed', 'FDBA74 FB7185', 'l2 b10 x:s3.o2.w3 lc:FB7185'],
    ['ripple-drop', 'Ripple drop', 'Fluid layers', 'drop', '7DD3FC 0284C7', 'l1 b8 x:r7.d9.w2 lc:0284C7'],
    ['echo-heart', 'Echo heart', 'Fluid layers', 'drop', 'FF8FAB E11D48', 'l2 b8 x:e4.d10.w3 lc:E11D48'],
    ['glitch-star', 'Glitch star', 'Fluid layers', 'star', 'FDE68A F59E0B', 'l4 t25 b6 gr:r x:g1.w3 gc:FF4FD8.22D3EE'],
    ['fluid-poster', 'Fluid poster', 'Fluid layers', 'bean', 'FF6B6B FFD93D 6BCB77', 'n70 b10 gr:m x:r5.s2.o1.d11.w2 lc:1E293B'],
    ['halo-pebble', 'Halo pebble', 'Fluid layers', 'poly', 'C4B5FD 7C3AED', 'l3 s70 b8 x:e2.d16.w4 lc:C4B5FD'],
    ['satellite-cloud', 'Satellite cloud', 'Fluid layers', 'bumpy', 'E0F2FE 60A5FA', 'l8 b12 x:s3.w3'],
    ['contour-comma', 'Contour comma', 'Fluid layers', 'comma', 'A7F3D0 059669', 'n70 b8 x:r6.d10.w2 lc:059669'],
    ['neon-glitch', 'Neon glitch', 'Fluid layers', 'lobed', '312E81 111827', 'l4 b4 x:g1.w4 gc:FF2BD6.00F0FF'],
    ['wave-echo', 'Wave echo', 'Fluid layers', 'arch', 'FBCFE8 EC4899', 'l1 t55 b8 x:e3.d12.w3 lc:EC4899'],
    ['ripple-star', 'Ripple star', 'Fluid layers', 'star', 'FEF3C7 F97316', 'l5 t45 b8 gr:r x:r5.d10.w2 lc:F97316'],
    ['memphis-blob', 'Memphis blob', 'Fluid layers', 'lobed', 'FDE047 F472B6', 'l3 b6 x:s2.o3.g1.w3 lc:1E293B gc:22D3EE.F472B6'],
    ['echo-l', 'Echo L', 'Fluid layers', 'arch', '93C5FD 1D4ED8', 'l2 b8 x:e3.d14.w3 lc:1D4ED8'],
    ['grainy-ripple', 'Grainy ripple', 'Fluid layers', 'bean', '1E3A8A 3B82F6 BFDBFE', 'nz:s gr:r b50 g75 x:r5.d11.w2 lc:1E3A8A'],
    ['glow-orbit', 'Glow orbit', 'Fluid layers', 'bumpy', 'A855F7 EC4899', 'l7 b20 gr:m x:s2.o2.w2 lc:A855F7'],
    ['echo-pebble', 'Echo pebble', 'Fluid layers', 'poly', 'FDBA74 EA580C', 'l4 s60 b8 x:e4.d10.w2 lc:EA580C'],
    ['liquid-glitch', 'Liquid glitch', 'Fluid layers', 'comma', '5EEAD4 0D9488', 'n80 b6 x:g1.e2.d12.w3 lc:0D9488 gc:FF4FD8.FACC15'],
    ['ripple-heart', 'Ripple heart', 'Fluid layers', 'drop', 'FDA4AF E11D48', 'l2 b8 x:r6.d10.w2 lc:FDA4AF'],
    ['cosmic-echo', 'Cosmic echo', 'Fluid layers', 'lobed', '6D28D9 EC4899 F59E0B', 'l4 b10 gr:m x:e3.s1.d12.w2 lc:6D28D9'],
    /* Duotone */
    ['duo-blue-pink', 'Blue and pink', 'Duotone', 'lobed', '3B82F6 EC4899', 'l3 b20 a135'],
    ['duo-orange-purple', 'Orange and purple', 'Duotone', 'bean', 'F97316 7C3AED', 'n60 b20'],
    ['duo-mint-navy', 'Mint and navy', 'Duotone', 'comma', '34D399 1E3A8A', 'n70 b18'],
    ['duo-yellow-red', 'Yellow and red', 'Duotone', 'star', 'FDE047 DC2626', 'l4 t30 b14 gr:r'],
    ['duo-lime-teal', 'Lime and teal', 'Duotone', 'poly', 'A3E635 0D9488', 'l3 s70 b16'],
    ['duo-pink-orange', 'Pink and orange', 'Duotone', 'bumpy', 'F472B6 FB923C', 'l8 b20 a0'],
    ['duo-cyan-violet', 'Cyan and violet', 'Duotone', 'arch', '22D3EE 8B5CF6', 'l1 t55 n40 b16 a0'],
    ['duo-peach-plum', 'Peach and plum', 'Duotone', 'drop', 'FDBA74 701A75', 'l2 b16'],
    ['duo-black-white', 'Black and white', 'Duotone', 'lobed', '111827 F9FAFB', 'l2 b14 g30 a90'],
    ['duo-red-blue', 'Red and blue', 'Duotone', 'bean', 'EF4444 2563EB', 'n40 t55 b16 gr:m'],
    ['duo-green-cream', 'Green and cream', 'Duotone', 'poly', '166534 FEF3C7', 'l5 s60 b16 gr:r'],
    ['duo-sky-sun', 'Sky and sun', 'Duotone', 'glow', '38BDF8 FACC15', 'b30'],
    /* Poster glows: mesh colour, heavy blur */
    ['poster-aurora', 'Aurora glow', 'Poster glows', 'lobed', '34D399 60A5FA C084FC', 'gr:m l4 b45 g24'],
    ['poster-sunset', 'Sunset glow', 'Poster glows', 'bean', 'FF6A88 FFB347 8F5BFF', 'gr:m n50 b45 g24'],
    ['poster-peach', 'Peach glow', 'Poster glows', 'bumpy', 'FFD6A5 FFADAD FFC6FF', 'gr:m l8 b45'],
    ['poster-neon', 'Neon glow', 'Poster glows', 'lobed', '00F0FF 7A00FF FF00C8', 'gr:m l3 b40 g26 m:screen'],
    ['poster-ocean', 'Ocean glow', 'Poster glows', 'comma', '0369A1 22D3EE A7F3D0', 'gr:m n60 b45'],
    ['poster-candy', 'Candy glow', 'Poster glows', 'poly', 'FF9ACB FFD3A5 A0C4FF', 'gr:m l4 s80 b45'],
    ['poster-fire', 'Fire glow', 'Poster glows', 'star', 'B91C1C F97316 FDE047', 'gr:m l5 t70 s70 b40 g26'],
    ['poster-lilac', 'Lilac glow', 'Poster glows', 'drop', 'EBDDFF C7A8FF 8B5CF6 F0ABFC', 'gr:m l1 b45'],
    ['poster-lime', 'Lime glow', 'Poster glows', 'arch', 'D9F99D 4CD964 0FA968', 'gr:m l1 t70 b40'],
    ['poster-cosmic', 'Cosmic glow', 'Poster glows', 'lobed', '1E1B4B 6D28D9 EC4899 F59E0B', 'gr:m l5 b40 g30 m:screen']
  ];
  /* Shelves in Elements, in this order: the new organic and layered looks first, then the classic groups. */
  var GROUPS = ['Fluid layers', 'Grainy', 'Lobes & peanuts', 'Beans', 'Drops & hearts', 'Commas', 'Pebbles', 'Puffy clouds', 'Soft stars', 'Arches & L shapes', 'Duotone', 'Poster glows',
    'Soft clouds', 'Swooshes', 'Rings', 'Glows', 'Mesh orbs', 'Wisps', 'Blobs', 'Pastel', 'Vivid', 'Dark mode'];
  var GROUP_WORDS = { 'Fluid layers': 'fluid layers layered composition', Grainy: 'grain grainy noise stipple dither dithered texture risograph',
    Duotone: 'duotone two colour color', 'Poster glows': 'glow poster mesh aura gradient', 'Lobes & peanuts': 'peanut lobes', 'Puffy clouds': 'cloud clouds puffy', 'Soft stars': 'star stars sparkle', 'Soft clouds': 'cloud clouds',
    'Arches & L shapes': 'arch arches l-shape', Pebbles: 'pebble stone rounded', Beans: 'bean beans', Commas: 'comma', 'Drops & hearts': 'drop heart' };
  var KEY = { c: 'complexity', s: 'smooth', z: 'size', t: 'thick', n: 'bend', b: 'blur', f: 'fade', g: 'grain', k: 'grainSize', a: 'angle', r: 'ar', l: 'lobes' };
  var GR = { l: 'linear', r: 'radial', p: 'pieces', m: 'mesh' };
  var FXK = { e: 'echo', r: 'ripple', g: 'glitch', s: 'sats', o: 'geo', d: 'gap', w: 'lw' };
  var PRESETS = ROWS.map(function (row) {
    var spec = { shape: row[3], colors: row[4].split(' ').map(function (x) { return '#' + x; }), seed: hash(row[0]), name: row[1], preset: row[0] }, layer = { opacity: 1, blend: 'source-over' };
    row[5].split(' ').forEach(function (tok) {
      if (!tok) return;
      if (tok.indexOf('gr:') === 0) spec.grad = GR[tok.slice(3)];
      else if (tok.indexOf('nz:') === 0) spec.noise = tok.slice(3) === 's' ? 'stipple' : 'film';
      else if (tok.indexOf('x:') === 0) { spec.fx = spec.fx || {}; tok.slice(2).split('.').forEach(function (x) { if (FXK[x.charAt(0)]) spec.fx[FXK[x.charAt(0)]] = num(x.slice(1), 0); }); }
      else if (tok.indexOf('lc:') === 0) { spec.fx = spec.fx || {}; spec.fx.lc = '#' + tok.slice(3); }
      else if (tok.indexOf('gc:') === 0) { spec.fx = spec.fx || {}; spec.fx.gc = tok.slice(3).split('.').map(function (x) { return '#' + x; }); }
      else if (tok.indexOf('m:') === 0) layer.blend = tok.slice(2);
      else if (tok.charAt(0) === 'o') layer.opacity = clamp(num(tok.slice(1), 100), 5, 100) / 100;
      else if (KEY[tok.charAt(0)]) spec[KEY[tok.charAt(0)]] = num(tok.slice(1), 0);
    });
    var s = clean(spec), words = {};
    s.colors.forEach(function (c) { words[colorWord(c)] = 1; });
    var fx = s.fx || {}, extra = [GROUP_WORDS[row[2]] || '', SHAPE[s.shape].kw || '', s.noise === 'stipple' ? 'grain grainy noise stipple dither' : '', s.grad === 'mesh' ? 'mesh glow' : '',
      fx.echo ? 'echo outline outlines layered' : '', fx.ripple ? 'ripple contour lines layered' : '', fx.glitch ? 'glitch offset outline' : '', fx.sats ? 'satellite satellites dots' : '', fx.geo ? 'circle triangle accents memphis' : '',
      s.colors.length === 2 ? 'duotone' : ''].join(' ');
    return { id: row[0], name: row[1], group: row[2], dark: row[2] === 'Dark mode' || layer.blend === 'screen', spec: s, layer: layer, colors: Object.keys(words),
      search: (row[1] + ' ' + row[2] + ' ' + SHAPE[s.shape].name + ' ' + Object.keys(words).join(' ') + (s.colors.length > 3 ? ' iridescent rainbow' : '') + ' ' + extra).toLowerCase().replace(/\s+/g, ' ') };
  });
  var BY_ID = {};
  PRESETS.forEach(function (p) { BY_ID[p.id] = p; });
  function find(q, limit) {
    var toks = String(q || '').toLowerCase().split(/[^a-z0-9-]+/).filter(Boolean).map(function (w) { return w === 'gray' ? 'grey' : w === 'violet' ? 'purple' : w === 'magenta' ? 'pink' : w === 'teal' || w === 'aqua' ? 'cyan' : w; });
    var out = PRESETS.filter(function (p) { return toks.every(function (w) { return p.search.indexOf(w) >= 0 || (w.length > 3 && /s$/.test(w) && p.search.indexOf(w.slice(0, -1)) >= 0); }); });
    return limit ? out.slice(0, limit) : out;
  }

  /* ---------- Randomise ---------- */
  /* A new look from a seed: a shape, settings in tasteful ranges and (unless kept) colours from the suggestions,
     sometimes shifted. keep: { colors: true } keeps the colours; { shape: 'ring' } keeps the shape. */
  function random(seed, base, keep) {
    keep = keep || {};
    var r = rng(seed * 7 + 11), b = clean(base) || defaults('blob');
    /* Any shape: the organic families come up twice as often as the classic ones. */
    var pool = SHAPES.concat(SHAPES.filter(function (x) { return x.v2; }));
    var shape = keep.shape && SHAPE[keep.shape] ? keep.shape : pool[Math.floor(r() * pool.length)].id, sh = SHAPE[shape], d = sh.d;
    var colors = keep.colors ? b.colors.slice() : PALETTES[Math.floor(r() * PALETTES.length)].colors.slice();
    if (!keep.colors && r() < 0.35) colors.reverse();
    if (!keep.colors && colors.length > 2 && r() < 0.3) colors = colors.slice(0, colors.length - 1);
    function around(v, spread, lo, hi) { return Math.round(clamp(v + (r() - 0.5) * 2 * spread, lo, hi)); }
    var s = {
      shape: shape, seed: 1 + Math.floor(r() * 999998), colors: colors, grad: d.grad === 'radial' ? 'radial' : r() < 0.7 ? d.grad : ['linear', 'radial', 'pieces'][Math.floor(r() * 3)],
      complexity: around(d.complexity, 30, 0, 100), smooth: around(d.smooth, 25, 20, 100), size: around(92, 6, 70, 100), thick: around(d.thick, 25, 10, 95),
      bend: around(d.bend, 60, -100, 100), blur: around(d.blur, 14, 10, 70), fade: r() < 0.7 ? 0 : around(30, 25, 0, 80), grain: around(d.grain, 14, 0, 60),
      grainSize: Math.round((1 + r() * 1.4) * 10) / 10, angle: Math.round(r() * 360), ar: b.role === 'bg' ? b.ar : d.ar
    };
    if (sh.v2) {
      s.grad = ['linear', 'linear', 'radial', 'mesh'][Math.floor(r() * 4)];
      s.blur = around(d.blur, 10, 6, 45);
      if (sh.lobes) s.lobes = sh.lobes[0] + Math.floor(r() * (sh.lobes[1] - sh.lobes[0] + 1));
      if (r() < 0.18) { s.noise = 'stipple'; s.grain = around(75, 15, 50, 95); s.blur = around(52, 10, 35, 70); s.grad = 'radial'; }
      if (keep.fx !== false && b.fx && b.shape === shape) s.fx = JSON.parse(JSON.stringify(b.fx));
      s.ar = autoAr(s).ar;
    }
    if (b.role) { s.role = b.role; if (b.role === 'bg') s.ar = b.ar; }
    return clean(s);
  }

  /* Measure the drawn outline of an organic spec against the rules (null for the classic shapes). */
  function inspect(spec) {
    var s = clean(spec);
    if (!s || !SHAPE[s.shape].v2) return null;
    var g = organic(s), dense = bezierPts(g.pts, 6), b = bbox([dense]), w = b[2] - b[0], h = b[3] - b[1], soft = !!SOFT[s.shape];
    var L = layout(s), lb = L.allBox, G = L.G;
    var res = { neck: Math.round(polyNeck(bezierPts(g.pts, 3), 56) * 1000) / 1000, radius: Math.round(minRadius(dense) / Math.max(w, h) * 10000) / 10000, crosses: crosses(dense),
      area: Math.round(Math.abs(area(dense)) / (w * h) * 1000) / 1000, aspect: Math.round(w / h * 1000) / 1000, tries: g.tries, fallback: !!g.fallback, soft: soft,
      offCentre: Math.round(Math.max(Math.abs((lb[0] + lb[2]) / 2 - G.W / 2) / G.W, Math.abs((lb[1] + lb[3]) / 2 - G.H / 2) / G.H) * 1000) / 1000 };
    res.ok = res.neck >= LIMIT.neck && res.radius >= curveLimit(s.shape) && !res.crosses && res.area >= LIMIT.area && res.aspect <= LIMIT.aspect && res.aspect >= 1 / LIMIT.aspect && res.offCentre < 0.01;
    return res;
  }

  LE.blobs = {
    version: 2, shapes: SHAPES, limits: LIMIT, _why: WHY, inspect: inspect, fx: FX, fxDefaults: FXD, autoAr: autoAr,
    /* The same measures on any closed polygon (the tests feed it a dumbbell and a figure eight to prove they bite). */
    measure: function (pts) { var b = bbox([pts]), w = b[2] - b[0], h = b[3] - b[1]; return { neck: polyNeck(pts, 56), radius: minRadius(pts) / Math.max(w, h), crosses: crosses(pts), area: Math.abs(area(pts)) / (w * h) }; },
    chips: CHIPS.map(function (id) { return PALETTES.filter(function (p) { return p.id === id; })[0]; }).filter(Boolean),
    /* A preset's spec with its natural aspect (organic ones), worked out on first use and kept. */
    presetSpec: function (p) { p = typeof p === 'string' ? BY_ID[p] : p; if (!p) return null; if (!p._fit) p._fit = SHAPE[p.spec.shape].v2 ? autoAr(p.spec) : p.spec; return JSON.parse(JSON.stringify(p._fit)); },
    layout: function (spec) { var s = clean(spec); return s && SHAPE[s.shape].v2 ? layout(s) : null; }, shape: function (id) { return SHAPE[id] || null; }, controls: CONTROLS, uses: USES,
    clean: clean, defaults: defaults, svg: svg, svgUrl: svgUrl, boxFor: boxFor, random: random,
    palettes: PALETTES, presets: PRESETS, groups: GROUPS, preset: function (id) { return BY_ID[id] || null; }, find: find,
    colorWord: colorWord, hex: hex,
    reseed: function (spec, seed) { var s = clean(spec) || defaults('blob'); s.seed = clamp(Math.round(num(seed, 1)), 1, 999999); return s; },
    isBlob: function (l) { return !!(l && l.type === 'svg' && l.gen && l.gen.kind === 'blob'); }
  };
  if (typeof module === 'object' && module.exports) module.exports = LE.blobs;
})(typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : typeof globalThis !== 'undefined' ? globalThis : this);

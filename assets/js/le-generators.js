/* JustEdit: background and shape generators (Waves & shapes). Thirteen generators that turn a few numbers into SVG:
   layered waves and peaks, a blob, a blob scene, blurry blobs, flowing lines, topography, circle scatter, stacked steps,
   low-poly, halftone dots, squiggles and a sunburst. A generator is plain data on its layer (layer.gen):
     { kind: 'gen', type, colors: [backdrop, colour 1, ...], fill: 'flat' | 'gradient', clear: bool, seed, p: { control: value } }
   LE.gen.svg(spec, w, h) draws it for a w × h box; the same spec always gives the same picture. Our own code and art;
   the feature set follows what people expect from online wave and blob makers. Loaded on demand (le-studio-lazy.js).
   No DOM needed, so it also runs in Node and in tests. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.gen && LE.gen.version) return;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function f1(v) { return String(Math.round(v * 10) / 10); }
  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  /* ---------- Colour: hex in, OKLab mixing, hex out ---------- */
  function hex(c) {
    c = String(c || '').trim();
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
    if (!m) return null;
    var h = m[1].length === 3 ? m[1].split('').map(function (x) { return x + x; }).join('') : m[1];
    return '#' + h.toUpperCase();
  }
  function s2l(v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  function l2s(v) { v = clamp(v, 0, 1); return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)); }
  function toLab(c) {
    var h = hex(c) || '#808080', r = s2l(parseInt(h.slice(1, 3), 16)), g = s2l(parseInt(h.slice(3, 5), 16)), b = s2l(parseInt(h.slice(5, 7), 16));
    var l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
  }
  function fromLab(L, A, B) {
    var l = L + 0.3963377774 * A + 0.2158037573 * B, m = L - 0.1055613458 * A - 0.0638541728 * B, s = L - 0.0894841775 * A - 1.2914855480 * B;
    l = l * l * l; m = m * m * m; s = s * s * s;
    var rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s];
    return '#' + rgb.map(function (v) { return ('0' + l2s(v).toString(16)).slice(-2); }).join('').toUpperCase();
  }
  function mix(a, b, t) { var A = toLab(a), B = toLab(b); return fromLab(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); }
  function shade(c, d) { var A = toLab(c); return fromLab(clamp(A[0] + d, 0, 1), A[1], A[2]); }
  function lum(c) { return toLab(c)[0]; }
  /* A colour at t (0–1) along a list, mixed in OKLab. */
  function ramp(list, t) {
    if (!list.length) return '#808080';
    if (list.length === 1) return list[0];
    var x = clamp(t, 0, 1) * (list.length - 1), i = Math.min(list.length - 2, Math.floor(x));
    return mix(list[i], list[i + 1], x - i);
  }

  /* ---------- Noise (gradient noise, seeded) ---------- */
  function noise(seed) {
    var r = rng(seed * 7919 + 13), p = new Uint8Array(512), i;
    for (i = 0; i < 256; i++) p[i] = i;
    for (i = 255; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = p[i]; p[i] = p[j]; p[j] = t; }
    for (i = 0; i < 256; i++) p[i + 256] = p[i];
    var G = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]];
    function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
    function n2(x, y) {
      var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
      function g(h, dx, dy) { var v = G[h & 7]; return v[0] * dx + v[1] * dy; }
      var a = g(p[p[X] + Y], xf, yf), b = g(p[p[X + 1] + Y], xf - 1, yf), c = g(p[p[X] + Y + 1], xf, yf - 1), d = g(p[p[X + 1] + Y + 1], xf - 1, yf - 1);
      var u = fade(xf), v = fade(yf);
      return (a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v;
    }
    function fbm(x, y, o) { var s = 0, w = 0, amp = 1, f = 1; for (var k = 0; k < o; k++) { s += amp * n2(x * f + k * 31.7, y * f - k * 17.3); w += amp; amp *= 0.5; f *= 2; } return s / w; }
    return { n2: n2, fbm: fbm };
  }

  /* ---------- Paths ---------- */
  /* A smooth curve through points (Catmull-Rom as cubic Béziers). */
  function smooth(pts, closed, tension) {
    var n = pts.length, k = (tension == null ? 1 : tension) / 6;
    if (n < 2) return '';
    var at = closed ? function (i) { return pts[(i + n) % n]; } : function (i) { return pts[clamp(i, 0, n - 1)]; };
    var d = 'M' + f1(pts[0][0]) + ' ' + f1(pts[0][1]), end = closed ? n : n - 1;
    for (var i = 0; i < end; i++) {
      var p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      d += 'C' + f1(p1[0] + (p2[0] - p0[0]) * k) + ' ' + f1(p1[1] + (p2[1] - p0[1]) * k) + ' ' + f1(p2[0] - (p3[0] - p1[0]) * k) + ' ' + f1(p2[1] - (p3[1] - p1[1]) * k) + ' ' + f1(p2[0]) + ' ' + f1(p2[1]);
    }
    return closed ? d + 'Z' : d;
  }
  function poly(pts, closed) { return pts.map(function (p, i) { return (i ? 'L' : 'M') + f1(p[0]) + ' ' + f1(p[1]); }).join('') + (closed ? 'Z' : ''); }
  /* Fewer points along a line that keeps its shape (Ramer–Douglas–Peucker). */
  function simplify(pts, tol) {
    if (pts.length < 3) return pts;
    var keep = new Uint8Array(pts.length), stack = [[0, pts.length - 1]], t2 = tol * tol;
    keep[0] = keep[pts.length - 1] = 1;
    while (stack.length) {
      var s = stack.pop(), a = pts[s[0]], b = pts[s[1]], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, best = -1, bi = -1;
      for (var i = s[0] + 1; i < s[1]; i++) {
        var p = pts[i], d;
        if (L === 0) d = (p[0] - a[0]) * (p[0] - a[0]) + (p[1] - a[1]) * (p[1] - a[1]);
        else { var c = (dx * (a[1] - p[1]) - dy * (a[0] - p[0])); d = c * c / L; }
        if (d > best) { best = d; bi = i; }
      }
      if (best > t2) { keep[bi] = 1; stack.push([s[0], bi], [bi, s[1]]); }
    }
    return pts.filter(function (p, i) { return keep[i]; });
  }
  /* Through the midpoints, each vertex a control point: smooth and compact. */
  function quad(pts, closed) {
    var n = pts.length;
    if (n < 3) return poly(pts, closed);
    function mid(a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
    var d, i;
    if (closed) {
      var m0 = mid(pts[n - 1], pts[0]);
      d = 'M' + f1(m0[0]) + ' ' + f1(m0[1]);
      for (i = 0; i < n; i++) { var m = mid(pts[i], pts[(i + 1) % n]); d += 'Q' + f1(pts[i][0]) + ' ' + f1(pts[i][1]) + ' ' + f1(m[0]) + ' ' + f1(m[1]); }
      return d + 'Z';
    }
    d = 'M' + f1(pts[0][0]) + ' ' + f1(pts[0][1]);
    for (i = 1; i < n - 1; i++) { var q = mid(pts[i], pts[i + 1]); d += 'Q' + f1(pts[i][0]) + ' ' + f1(pts[i][1]) + ' ' + f1(q[0]) + ' ' + f1(q[1]); }
    return d + 'L' + f1(pts[n - 1][0]) + ' ' + f1(pts[n - 1][1]);
  }
  /* A closed blob: n points round a centre, each radius nudged by the randomness. */
  function blobPts(cx, cy, rx, ry, n, rand, r) {
    var out = [], ph = r() * Math.PI * 2;
    for (var i = 0; i < n; i++) {
      var a = ph + (i + (r() - 0.5) * 0.35 * rand) / n * Math.PI * 2, k = 1 + rand * (r() - 0.62) * 0.75;
      out.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
    }
    return out;
  }

  /* ---------- The generators ----------
     controls: [key, label, min, max, step, default]; colors: backdrop first; el: made to sit on a page as an element. */
  var TYPES = [
    { id: 'waves', name: 'Layered waves', group: 'Waves', colors: ['#FFF4E6', '#FFC4A8', '#F29E9E', '#C07B98', '#7A6283'],
      controls: [['layers', 'Layers', 2, 10, 1, 5], ['height', 'Height', 0, 100, 1, 45], ['waves', 'Waves', 1, 10, 1, 4], ['start', 'Start', 0, 90, 1, 38]] },
    { id: 'peaks', name: 'Layered peaks', group: 'Waves', colors: ['#FDE2C8', '#F4A38C', '#C9637A', '#7A3E65', '#2F1D45'],
      controls: [['layers', 'Layers', 2, 10, 1, 4], ['height', 'Height', 0, 100, 1, 55], ['peaks', 'Peaks', 2, 24, 1, 7], ['jagged', 'Jaggedness', 0, 100, 1, 50]] },
    { id: 'steps', name: 'Stacked steps', group: 'Waves', colors: ['#E8F4FD', '#9DD6F8', '#4FB3F0', '#1784C7', '#0B4F7A'],
      controls: [['layers', 'Layers', 2, 10, 1, 5], ['steps', 'Steps', 3, 30, 1, 10], ['height', 'Height', 0, 100, 1, 50], ['start', 'Start', 0, 90, 1, 35]] },
    { id: 'blob', name: 'Blob', group: 'Shapes', el: true, grad: true, colors: ['#FFFFFF', '#7B5CFA', '#F06BC8'],
      controls: [['points', 'Points', 3, 12, 1, 6], ['wobble', 'Wobble', 0, 100, 1, 45], ['size', 'Size', 30, 100, 1, 85]] },
    { id: 'blobscene', name: 'Blob scene', group: 'Shapes', colors: ['#1B1B3A', '#693668', '#A74482', '#F84AA7', '#FF7AA0'],
      controls: [['layers', 'Layers', 1, 8, 1, 4], ['size', 'Size', 10, 100, 1, 55], ['wobble', 'Wobble', 0, 100, 1, 45], ['corners', 'Corners', 1, 4, 1, 2]] },
    { id: 'blurblobs', name: 'Blurry blobs', group: 'Shapes', colors: ['#F7F2FF', '#8B5CF6', '#EC4899', '#F59E0B', '#10B981'],
      controls: [['count', 'Blobs', 2, 9, 1, 4], ['size', 'Size', 15, 100, 1, 60], ['blur', 'Blur', 0, 100, 1, 70], ['spread', 'Spread', 0, 100, 1, 65]] },
    { id: 'circles', name: 'Circle scatter', group: 'Shapes', colors: ['#FFF8F0', '#FF6B6B', '#FFD93D', '#6BCB77', '#4D96FF'],
      controls: [['count', 'Circles', 5, 200, 1, 60], ['size', 'Size', 5, 100, 1, 35], ['variety', 'Variety', 0, 100, 1, 65], ['outline', 'Outlined', 0, 100, 1, 25]] },
    { id: 'lowpoly', name: 'Low-poly', group: 'Shapes', colors: ['#1E1B4B', '#4338CA', '#7C3AED', '#DB2777', '#F59E0B'],
      controls: [['cells', 'Cells', 3, 30, 1, 10], ['jitter', 'Jitter', 0, 100, 1, 65], ['depth', 'Depth', 0, 100, 1, 40], ['angle', 'Direction', 0, 360, 1, 135]] },
    { id: 'lines', name: 'Flowing lines', group: 'Lines', colors: ['#0B1026', '#6366F1', '#EC4899', '#F59E0B'],
      controls: [['count', 'Lines', 3, 80, 1, 40], ['curve', 'Curvature', 0, 100, 1, 55], ['stroke', 'Stroke', 0.5, 8, 0.5, 2], ['spacing', 'Spacing', 5, 100, 1, 78]] },
    { id: 'contour', name: 'Topography', group: 'Lines', colors: ['#F6F1E7', '#B49A6A', '#7A5F3A'],
      controls: [['levels', 'Lines', 4, 30, 1, 14], ['zoom', 'Zoom', 10, 100, 1, 40], ['stroke', 'Stroke', 0.5, 6, 0.5, 2.5], ['detail', 'Detail', 1, 4, 1, 2]] },
    { id: 'squiggle', name: 'Squiggle', group: 'Lines', el: true, colors: ['#FFF7ED', '#F97316', '#0EA5E9', '#A855F7'],
      controls: [['lines', 'Lines', 1, 6, 1, 2], ['loops', 'Loops', 2, 30, 1, 6], ['height', 'Height', 5, 100, 1, 60], ['stroke', 'Stroke', 1, 24, 0.5, 10]] },
    { id: 'dots', name: 'Halftone dots', group: 'Patterns', colors: ['#111827', '#F472B6', '#60A5FA'],
      controls: [['density', 'Density', 8, 64, 1, 32], ['size', 'Dot size', 10, 100, 1, 85], ['fade', 'Fade', 0, 100, 1, 75], ['angle', 'Direction', 0, 360, 1, 45]] },
    { id: 'burst', name: 'Sunburst', group: 'Patterns', colors: ['#FFE8A3', '#FFC94D', '#FF9F1C', '#FF6B35'],
      controls: [['rays', 'Rays', 4, 64, 1, 20], ['twist', 'Twist', 0, 100, 1, 0], ['centre', 'Centre', 0, 100, 1, 50], ['width', 'Ray width', 10, 90, 1, 50]] }
  ];
  var TYPE = {};
  TYPES.forEach(function (t) { TYPE[t.id] = t; });

  /* The colours a shape draws with: the backdrop is colors[0], the rest are the shapes' (at least one). */
  function inks(s) { var c = s.colors.slice(1); return c.length ? c : [shade(s.colors[0], lum(s.colors[0]) > 0.5 ? -0.35 : 0.35)]; }
  /* Fill for shape i: flat, or a soft gradient from its colour to the next (each its own <linearGradient>). */
  function painter(s, defs, angle) {
    var n = 0;
    return function (col, next) {
      if (s.fill !== 'gradient') return col;
      var id = 'g' + (n++), a = (angle == null ? 90 : angle) * Math.PI / 180, x = Math.cos(a) / 2, y = Math.sin(a) / 2;
      defs.push('<linearGradient id="' + id + '" x1="' + f1(0.5 - x) + '" y1="' + f1(0.5 - y) + '" x2="' + f1(0.5 + x) + '" y2="' + f1(0.5 + y) + '"><stop offset="0" stop-color="' + col + '"/><stop offset="1" stop-color="' + (next || shade(col, 0.12)) + '"/></linearGradient>');
      return 'url(#' + id + ')';
    };
  }

  var GEN = {};
  /* Layers of smooth waves from the start line down, back to front. */
  GEN.waves = function (s, W, H, r, defs) {
    var P = s.p, n = P.layers, cols = inks(s), paint = painter(s, defs, 90), out = '', top = H * P.start / 100, span = H - top, amp = span / n * (0.2 + 1.6 * P.height / 100);
    for (var i = 0; i < n; i++) {
      var base = top + span * (i + 0.6) / (n + 0.4), k = P.waves + 1, pts = [], ph = r() * 6;
      for (var j = 0; j <= k; j++) pts.push([W * j / k, base + amp * (0.5 * Math.sin(j * 1.7 + ph) + (r() - 0.5))]);
      pts[0][0] = -W * 0.02; pts[k][0] = W * 1.02;
      var col = ramp(cols, n > 1 ? i / (n - 1) : 0);
      out += '<path d="' + smooth(pts, false, 1) + 'L' + f1(W * 1.02) + ' ' + f1(H + 2) + 'L' + f1(-W * 0.02) + ' ' + f1(H + 2) + 'Z" fill="' + paint(col, ramp(cols, Math.min(1, (i + 1) / Math.max(1, n - 1)))) + '"/>';
    }
    return out;
  };
  /* Mountain ridges: straight segments, taller and paler at the back. */
  GEN.peaks = function (s, W, H, r, defs) {
    var P = s.p, n = P.layers, cols = inks(s), paint = painter(s, defs, 90), out = '';
    for (var i = 0; i < n; i++) {
      var base = H * (0.42 + 0.5 * (i + 1) / (n + 0.5)), k = P.peaks + i, pts = [], amp = H * (0.08 + 0.42 * P.height / 100) * (1 - i * 0.08);
      for (var j = 0; j <= k; j++) {
        var up = j % 2 === 0, jit = P.jagged / 100;
        pts.push([W * (j + (j && j < k ? (r() - 0.5) * 0.6 * jit : 0)) / k, base - (up ? amp * (0.55 + 0.45 * r()) : amp * (0.1 + 0.35 * r() * jit))]);
      }
      pts[0][0] = -2; pts[k][0] = W + 2;
      out += '<path d="' + poly(pts, false) + 'L' + f1(W + 2) + ' ' + f1(H + 2) + 'L-2 ' + f1(H + 2) + 'Z" fill="' + paint(ramp(cols, n > 1 ? i / (n - 1) : 0)) + '"/>';
    }
    return out;
  };
  /* Steps: each layer a skyline of flat treads. */
  GEN.steps = function (s, W, H, r, defs) {
    var P = s.p, n = P.layers, cols = inks(s), paint = painter(s, defs, 90), out = '', top = H * P.start / 100, span = H - top;
    for (var i = 0; i < n; i++) {
      var base = top + span * (i + 0.5) / (n + 0.3), k = P.steps, d = 'M-2 ' + f1(H + 2), y = base, amp = span / n * (0.3 + 1.7 * P.height / 100);
      for (var j = 0; j < k; j++) {
        y = clamp(base + amp * (r() - 0.5), 0, H);
        d += 'L' + f1(j ? W * j / k : -2) + ' ' + f1(y) + 'L' + f1(j === k - 1 ? W + 2 : W * (j + 1) / k) + ' ' + f1(y);
      }
      out += '<path d="' + d + 'L' + f1(W + 2) + ' ' + f1(H + 2) + 'Z" fill="' + paint(ramp(cols, n > 1 ? i / (n - 1) : 0)) + '"/>';
    }
    return out;
  };
  GEN.blob = function (s, W, H, r, defs) {
    var P = s.p, cols = inks(s), m = Math.min(W, H) * P.size / 100 * 0.48, paint = painter(s, defs, 45);
    var pts = blobPts(W / 2, H / 2, m, m, P.points, P.wobble / 100, r);
    return '<path d="' + smooth(pts, true, 1.1) + '" fill="' + paint(cols[0], cols[1]) + '"/>';
  };
  /* Blob scene: concentric blobs grown out of the corners, each ring a step along the colours. */
  GEN.blobscene = function (s, W, H, r, defs) {
    var P = s.p, cols = inks(s), paint = painter(s, defs, 45), out = '', corners = [[0, 0], [W, H], [W, 0], [0, H]], start = Math.floor(r() * 2) * 2;
    if (start) corners = [corners[2], corners[3], corners[0], corners[1]];
    var R = Math.hypot(W, H) * (0.12 + 0.5 * P.size / 100);
    for (var c = 0; c < P.corners; c++) {
      var cx = corners[c][0], cy = corners[c][1];
      for (var i = 0; i < P.layers; i++) {
        var k = 1 - i / (P.layers + 0.6), pts = blobPts(cx, cy, R * k, R * k, 9, P.wobble / 100, r);
        out += '<path d="' + smooth(pts, true, 1) + '" fill="' + paint(ramp(cols, P.layers > 1 ? i / (P.layers - 1) : 0)) + '"/>';
      }
    }
    return out;
  };
  GEN.blurblobs = function (s, W, H, r, defs) {
    var P = s.p, cols = inks(s), out = '', m = Math.min(W, H), sd = m * 0.012 + m * 0.11 * P.blur / 100;
    defs.push('<filter id="bl" x="-60%" y="-60%" width="220%" height="220%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="' + f1(sd) + '"/></filter>');
    out += '<g filter="url(#bl)">';
    var list = [];
    for (var i = 0; i < P.count; i++) {
      var sp = 0.2 + 0.8 * P.spread / 100, cx = W * (0.5 + (r() - 0.5) * sp), cy = H * (0.5 + (r() - 0.5) * sp), rad = m * (0.1 + 0.28 * P.size / 100) * (0.65 + 0.6 * r());
      list.push({ rad: rad, d: smooth(blobPts(cx, cy, rad * (0.85 + 0.3 * r()), rad, 7, 0.35, r), true, 1), c: cols[i % cols.length] });
    }
    list.sort(function (a, b) { return b.rad - a.rad; }).forEach(function (b) { out += '<path d="' + b.d + '" fill="' + b.c + '"/>'; });
    return out + '</g>';
  };
  GEN.circles = function (s, W, H, r, defs) {
    var P = s.p, cols = inks(s), out = '', m = Math.min(W, H), big = m * (0.015 + 0.13 * P.size / 100);
    void defs;
    for (var i = 0; i < P.count; i++) {
      var rad = big * (1 - P.variety / 100 * 0.85 * r()), col = cols[Math.floor(r() * cols.length)], cx = r() * W, cy = r() * H;
      if (r() * 100 < P.outline) out += '<circle cx="' + f1(cx) + '" cy="' + f1(cy) + '" r="' + f1(rad) + '" fill="none" stroke="' + col + '" stroke-width="' + f1(Math.max(1, rad * 0.18)) + '"/>';
      else out += '<circle cx="' + f1(cx) + '" cy="' + f1(cy) + '" r="' + f1(rad) + '" fill="' + col + '"/>';
    }
    return out;
  };
  /* Low-poly: a jittered grid cut into triangles, coloured along a direction with a little light and shade. */
  GEN.lowpoly = function (s, W, H, r) {
    var P = s.p, all = s.colors, cx = Math.max(2, P.cells), cy = Math.max(2, Math.round(cx * H / W)), j = P.jitter / 100 * 0.45, pts = [], out = '';
    var a = P.angle * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), ext = (Math.abs(W * ca) + Math.abs(H * sa)) / 2;
    for (var y = 0; y <= cy; y++) for (var x = 0; x <= cx; x++) {
      var edgeX = x === 0 || x === cx, edgeY = y === 0 || y === cy;
      pts.push([W * (x + (edgeX ? 0 : (r() - 0.5) * 2 * j)) / cx, H * (y + (edgeY ? 0 : (r() - 0.5) * 2 * j)) / cy]);
    }
    function tri(p, q, t) {
      var mx = (p[0] + q[0] + t[0]) / 3 - W / 2, my = (p[1] + q[1] + t[1]) / 3 - H / 2, k = 0.5 + (mx * ca + my * sa) / (2 * ext);
      var col = shade(ramp(all, k), (r() - 0.5) * 0.16 * P.depth / 100);
      out += '<path d="' + poly([p, q, t], true) + '" fill="' + col + '" stroke="' + col + '" stroke-width="0.6" stroke-linejoin="round"/>';
    }
    for (var gy = 0; gy < cy; gy++) for (var gx = 0; gx < cx; gx++) {
      var A = pts[gy * (cx + 1) + gx], B = pts[gy * (cx + 1) + gx + 1], C = pts[(gy + 1) * (cx + 1) + gx], D = pts[(gy + 1) * (cx + 1) + gx + 1];
      if ((gx + gy) % 2) { tri(A, B, D); tri(A, D, C); } else { tri(A, B, C); tri(B, D, C); }
    }
    return out;
  };
  /* Flowing lines: a family of curves sharing one smooth path, fanning apart and back together. */
  GEN.lines = function (s, W, H, r, defs) {
    var P = s.p, n = P.count, cols = inks(s), out = '', k = 14, ph = r() * 6, ph2 = r() * 6, ph3 = r() * 6, amp = H * 0.32 * P.curve / 100, gap = H * 0.9 * P.spacing / 100;
    var shared = []; for (var j = 0; j <= k; j++) shared.push(Math.sin(j / k * 4.2 + ph) * 0.6 + Math.sin(j / k * 9.1 + ph2) * 0.25 + (r() - 0.5) * 0.3);
    var paint = painter(s, defs, 0);
    for (var i = 0; i < n; i++) {
      var t = n > 1 ? i / (n - 1) - 0.5 : 0, pts = [];
      for (var q = 0; q <= k; q++) {
        var x = q / k, fan = 0.55 + 0.45 * Math.sin(x * 3.4 + ph3);
        pts.push([W * (x * 1.1 - 0.05), H / 2 + shared[q] * amp + t * gap * fan]);
      }
      var col = ramp(cols, n > 1 ? i / (n - 1) : 0);
      out += '<path d="' + smooth(pts, false, 1) + '" fill="none" stroke="' + paint(col, ramp(cols, Math.min(1, (i + 1) / n + 0.2))) + '" stroke-width="' + f1(P.stroke) + '" stroke-linecap="round"/>';
    }
    return out;
  };
  /* Topography: contour lines of a noise landscape (marching squares, joined, simplified, smoothed). */
  GEN.contour = function (s, W, H, r) {
    var P = s.p, cols = inks(s), nz = noise(Math.floor(r() * 1e6) + 1), gw = 72, gh = Math.max(8, Math.round(gw * H / W)), fq = 0.6 + 4.4 * (1 - P.zoom / 100);
    var V = new Float32Array((gw + 1) * (gh + 1)), lo = Infinity, hi = -Infinity, x, y;
    for (y = 0; y <= gh; y++) for (x = 0; x <= gw; x++) {
      var v = nz.fbm(x / gw * fq * W / Math.max(W, H) * 1.6 + 3.1, y / gh * fq * H / Math.max(W, H) * 1.6 - 1.7, P.detail);
      V[y * (gw + 1) + x] = v; if (v < lo) lo = v; if (v > hi) hi = v;
    }
    var out = '', nH = gw * (gh + 1);
    function ePt(e, lev) {
      var a, b, ax, ay, bx, by;
      if (e < nH) { var j = Math.floor(e / gw), i = e % gw; a = V[j * (gw + 1) + i]; b = V[j * (gw + 1) + i + 1]; ax = i; ay = j; bx = i + 1; by = j; }
      else { var e2 = e - nH, j2 = Math.floor(e2 / (gw + 1)), i2 = e2 % (gw + 1); a = V[j2 * (gw + 1) + i2]; b = V[(j2 + 1) * (gw + 1) + i2]; ax = i2; ay = j2; bx = i2; by = j2 + 1; }
      var t = (lev - a) / ((b - a) || 1e-9);
      return [(ax + (bx - ax) * t) * W / gw, (ay + (by - ay) * t) * H / gh];
    }
    for (var L = 0; L < P.levels; L++) {
      var lev = lo + (hi - lo) * (L + 0.5) / P.levels, segs = [], adj = {};
      for (y = 0; y < gh; y++) for (x = 0; x < gw; x++) {
        var tl = V[y * (gw + 1) + x] > lev, tr = V[y * (gw + 1) + x + 1] > lev, br = V[(y + 1) * (gw + 1) + x + 1] > lev, bl = V[(y + 1) * (gw + 1) + x] > lev;
        var c = (tl ? 8 : 0) | (tr ? 4 : 0) | (br ? 2 : 0) | (bl ? 1 : 0);
        if (c === 0 || c === 15) continue;
        var T = y * gw + x, B = (y + 1) * gw + x, Lf = nH + y * (gw + 1) + x, R = Lf + 1, e = [];
        switch (c) {
          case 1: case 14: e = [[Lf, B]]; break;
          case 2: case 13: e = [[B, R]]; break;
          case 3: case 12: e = [[Lf, R]]; break;
          case 4: case 11: e = [[T, R]]; break;
          case 5: e = [[Lf, T], [B, R]]; break;
          case 6: case 9: e = [[T, B]]; break;
          case 7: case 8: e = [[Lf, T]]; break;
          case 10: e = [[T, R], [Lf, B]]; break;
        }
        e.forEach(function (sg) { var id = segs.length; segs.push(sg); (adj[sg[0]] = adj[sg[0]] || []).push(id); (adj[sg[1]] = adj[sg[1]] || []).push(id); });
      }
      var used = new Uint8Array(segs.length), d = '';
      for (var si = 0; si < segs.length; si++) {
        if (used[si]) continue;
        used[si] = 1;
        var chain = [segs[si][0], segs[si][1]];
        [1, 0].forEach(function (dir) {
          for (var guard = 0; guard < 20000; guard++) {
            var endE = dir ? chain[chain.length - 1] : chain[0], nx = (adj[endE] || []).filter(function (id) { return !used[id]; })[0];
            if (nx == null) break;
            used[nx] = 1;
            var o = segs[nx][0] === endE ? segs[nx][1] : segs[nx][0];
            if (dir) chain.push(o); else chain.unshift(o);
          }
        });
        var closed = chain.length > 3 && chain[0] === chain[chain.length - 1], pts = chain.map(function (eid) { return ePt(eid, lev); });
        if (closed) pts.pop();
        pts = simplify(pts, 0.7);
        if (pts.length >= 2) d += quad(pts, closed);
      }
      if (d) out += '<path d="' + d + '" fill="none" stroke="' + ramp(cols, P.levels > 1 ? L / (P.levels - 1) : 0) + '" stroke-width="' + f1(P.stroke * (L % 5 === 4 ? 1.8 : 1)) + '" stroke-linejoin="round" stroke-linecap="round"/>';
    }
    return out;
  };
  /* Squiggles: cursive loops travelling across the box. */
  GEN.squiggle = function (s, W, H, r) {
    var P = s.p, cols = inks(s), out = '', n = P.lines;
    for (var i = 0; i < n; i++) {
      var base = H * (n > 1 ? 0.25 + 0.5 * i / (n - 1) : 0.5), amp = H * 0.4 * P.height / 100 / Math.sqrt(n), loopR = Math.min(W / P.loops * 0.62, amp * 0.85 + 10), pts = [], k = P.loops * 7, ph = r() * 6, ph2 = r() * 6;
      /* Keep every loop inside the box (with the stroke). */
      var room = H * (n > 1 ? Math.min(0.18, 0.3 / (n - 1)) : 0.4) - P.stroke, need = amp * 0.6 + loopR * 1.1;
      if (need > room && need > 0) { var sh = Math.max(0.2, room / need); amp *= sh; loopR *= sh; }
      for (var j = 0; j <= k; j++) {
        var t = j / k, th = t * P.loops * Math.PI * 2 + ph, wave = Math.sin(t * Math.PI * 2 * (1 + r() * 0.04) + ph2) * amp * 0.6;
        pts.push([W * 0.05 + loopR + (W * 0.9 - 2 * loopR) * t + Math.cos(th) * loopR, base + wave + Math.sin(th) * loopR * (0.9 + 0.2 * r())]);
      }
      out += '<path d="' + smooth(pts, false, 1) + '" fill="none" stroke="' + cols[i % cols.length] + '" stroke-width="' + f1(P.stroke) + '" stroke-linecap="round" stroke-linejoin="round"/>';
    }
    return out;
  };
  /* Halftone: a grid of dots shrinking along a direction, one path per tone so the file stays small. */
  GEN.dots = function (s, W, H, r) {
    var P = s.p, cols = inks(s), nx = P.density, cell = W / nx, ny = Math.max(2, Math.round(H / cell)), a = P.angle * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    while (nx * ny > 3200) { nx--; cell = W / nx; ny = Math.max(2, Math.round(H / cell)); }
    var ext = (Math.abs(W * ca) + Math.abs(H * sa)) / 2, buckets = 8, paths = [];
    for (var b = 0; b < buckets; b++) paths.push('');
    for (var y = 0; y < ny; y++) for (var x = 0; x < nx; x++) {
      var cx = (x + 0.5) * cell + (y % 2 ? cell / 2 : 0) - cell / 4, cy = (y + 0.5) * H / ny, t = 0.5 + ((cx - W / 2) * ca + (cy - H / 2) * sa) / (2 * ext);
      var k = 1 - P.fade / 100 * clamp(t, 0, 1), rad = cell * 0.5 * P.size / 100 * k;
      if (rad < 0.25) continue;
      var bi = Math.min(buckets - 1, Math.floor(clamp(t, 0, 0.999) * buckets));
      paths[bi] += 'M' + f1(cx - rad) + ' ' + f1(cy) + 'a' + f1(rad) + ' ' + f1(rad) + ' 0 1 0 ' + f1(rad * 2) + ' 0a' + f1(rad) + ' ' + f1(rad) + ' 0 1 0 ' + f1(-rad * 2) + ' 0';
    }
    void r;
    return paths.map(function (d, i) { return d ? '<path d="' + d + '" fill="' + ramp(cols, i / (buckets - 1)) + '"/>' : ''; }).join('');
  };
  /* Sunburst: rays from a centre, alternating colours, optionally twisted. */
  GEN.burst = function (s, W, H, r) {
    var P = s.p, cols = inks(s), n = P.rays, cx = W / 2, cy = H * P.centre / 100, R = Math.hypot(W, H) * 1.05, out = '', tw = P.twist / 100 * 1.2, wr = P.width / 100, ph = r() * Math.PI;
    for (var i = 0; i < n; i++) {
      var a0 = ph + i / n * Math.PI * 2, a1 = a0 + Math.PI * 2 / n * wr, am = (a0 + a1) / 2 + tw;
      var p0 = [cx + Math.cos(a0) * R, cy + Math.sin(a0) * R], p1 = [cx + Math.cos(a1) * R, cy + Math.sin(a1) * R], c0 = [cx + Math.cos(a0 + tw) * R * 0.5, cy + Math.sin(a0 + tw) * R * 0.5], c1 = [cx + Math.cos(a1 + tw) * R * 0.5, cy + Math.sin(a1 + tw) * R * 0.5];
      void am;
      out += '<path d="M' + f1(cx) + ' ' + f1(cy) + 'Q' + f1(c0[0]) + ' ' + f1(c0[1]) + ' ' + f1(p0[0]) + ' ' + f1(p0[1]) + 'L' + f1(p1[0]) + ' ' + f1(p1[1]) + 'Q' + f1(c1[0]) + ' ' + f1(c1[1]) + ' ' + f1(cx) + ' ' + f1(cy) + 'Z" fill="' + cols[i % cols.length] + '"/>';
    }
    return out;
  };

  /* ---------- Data: check, defaults, draw ---------- */
  function clean(spec) {
    if (!spec || typeof spec !== 'object') return null;
    var t = TYPE.hasOwnProperty(spec.type) ? TYPE[spec.type] : TYPE.waves;
    var cols = (Array.isArray(spec.colors) ? spec.colors : []).slice(0, 8).map(hex).filter(Boolean);
    if (!cols.length) cols = t.colors.slice();
    var o = { kind: 'gen', type: t.id, colors: cols, fill: spec.fill === 'gradient' ? 'gradient' : 'flat', clear: spec.clear === true, seed: clamp(Math.round(num(spec.seed, 1)), 1, 999999), p: {} };
    var p = spec.p && typeof spec.p === 'object' ? spec.p : {};
    t.controls.forEach(function (c) { var v = clamp(num(p[c[0]], c[5]), c[2], c[3]); o.p[c[0]] = c[4] >= 1 ? Math.round(v) : Math.round(v / c[4]) * c[4]; });
    if (typeof spec.name === 'string' && spec.name.trim()) o.name = spec.name.replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 60);
    if (spec.role === 'bg' || spec.role === 'el') o.role = spec.role;   /* the page's background, or an element on it */
    return o;
  }
  function defaults(type, seed) {
    var t = TYPE[type] || TYPE.waves, p = {};
    t.controls.forEach(function (c) { p[c[0]] = c[5]; });
    return { kind: 'gen', type: t.id, colors: t.colors.slice(), fill: t.grad ? 'gradient' : 'flat', clear: !!t.el, seed: seed || 7, p: p };
  }
  /* The SVG for a w × h box: a viewBox whose long side is 1000, the backdrop unless clear, then the shapes. */
  function svg(spec, w, h) {
    var s = clean(spec) || defaults('waves'), k = 1000 / Math.max(1, w, h), W = Math.max(10, Math.round(w * k)), H = Math.max(10, Math.round(h * k));
    var r = rng(s.seed * 2654435761 + TYPES.indexOf(TYPE[s.type]) * 97 + 1), defs = [], body = (GEN[s.type] || GEN.waves)(s, W, H, r, defs);
    var el = TYPE[s.type].el;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="' + (el ? 'xMidYMid meet' : 'none') + '">' +
      (defs.length ? '<defs>' + defs.join('') + '</defs>' : '') + (s.clear ? '' : '<rect width="' + W + '" height="' + H + '" fill="' + s.colors[0] + '"/>') + body + '</svg>';
  }
  function svgUrl(spec, w, h) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(spec, w, h)); }
  /* Sixteen colour sets, backdrop first. */
  var PALETTES = [
    ['coral-dusk', 'Coral dusk', '#FFF4E6 #FFC4A8 #F29E9E #C07B98 #7A6283'], ['night-sky', 'Night sky', '#0B1026 #1E3A8A #6366F1 #EC4899 #F59E0B'],
    ['ocean', 'Ocean', '#E8F4FD #9DD6F8 #4FB3F0 #1784C7 #0B4F7A'], ['forest', 'Forest', '#F1F5EC #A7C4A0 #5E8C61 #2F5D3A #173622'],
    ['candy', 'Candy', '#FFF1F7 #FF8FB8 #FFC59E #A9C8FF #C8B5FF'], ['sunrise', 'Sunrise', '#FDE2C8 #F4A38C #C9637A #7A3E65 #2F1D45'],
    ['neon', 'Neon', '#0A0614 #FF2E88 #7A1FA2 #05D9E8 #FFE66D'], ['desert', 'Desert', '#F6E7C8 #E8A15C #C2643F #8F3B2A #3A1F12'],
    ['mint', 'Mint', '#F0FFF8 #B5F2D8 #6FD6B4 #2FA389 #12614F'], ['grape', 'Grape', '#1B1B3A #693668 #A74482 #F84AA7 #FF7AA0'],
    ['mono', 'Graphite', '#F4F4F5 #D4D4D8 #A1A1AA #52525B #18181B'], ['ink', 'Ink', '#111827 #374151 #6B7280 #D1D5DB #F9FAFB'],
    ['citrus', 'Citrus', '#FFFBEA #FFE066 #FFB703 #FB8500 #E85D04'], ['berry', 'Berry', '#FDF2F8 #F9A8D4 #EC4899 #9D174D #500724'],
    ['lagoon', 'Lagoon', '#071423 #0E4D64 #137177 #3DB2A6 #A7F0E4'], ['retro', 'Retro', '#FFF8F0 #FF6B6B #FFD93D #6BCB77 #4D96FF']
  ].map(function (p) { return { id: p[0], name: p[1], colors: p[2].split(' ') }; });

  LE.gen = {
    version: 1, types: TYPES, type: function (id) { return TYPE[id] || null; }, clean: clean, defaults: defaults, svg: svg, svgUrl: svgUrl,
    palettes: PALETTES, mix: mix, ramp: ramp, hex: hex,
    /* A new arrangement: the same settings, another seed. */
    reseed: function (spec, seed) { var s = clean(spec) || defaults('waves'); s.seed = clamp(Math.round(num(seed, 1)), 1, 999999); return s; }
  };
  if (typeof module === 'object' && module.exports) module.exports = LE.gen;
})(typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : typeof globalThis !== 'undefined' ? globalThis : this);

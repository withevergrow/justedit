/* JustEdit: Word art style "brush" (Brush lettering). Contract: docs/WORDART.md.

   Painted words from our own stroke alphabet. Every letter is a short list of centreline strokes, written the way a
   brush letterer writes it (stems down, bars across, bowls clockwise). Three hands share the skeletons and change
   how they are written: width, bow, overshoot, which shapes they prefer. Common letters have alternates, picked by
   the seed so a repeated letter is not a copy of the last one.

   The paint: each stroke gets its own small texture, as long as the stroke and as tall as the brush is wide. The
   texture is built per pixel from a few streak fields (clumps of bristles, bristles, fine hairs) that run along the
   stroke, so colour, paint load and dry gaps all travel with the brush. It is then laid along the stroke in thin
   slices that turn with it. Strokes go down in writing order, each on its own layer, so later paint sits on earlier
   paint.

   Our own code, glyph shapes and palettes. Nothing here is copied from a font or a stroke-font data set. */
(function () {
  'use strict';
  var W = window.LE && window.LE.wordart;
  if (!W) return;
  var clamp = W.clamp, lerp = W.lerp, PI = Math.PI, D2R = PI / 180;
  function smooth(t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }

  /* ---------- The stroke alphabet ----------
     One string per shape: "[hands=]width:stroke|stroke|...". Units are hundredths of the cap height, x to the right,
     y down from the cap line (0) to the baseline (100). A stroke is a list of "x,y" points joined by a smooth curve.
       @cx,cy,rx,ry,a0,a1   points along an arc (degrees, 0 = right, 90 = down)
       c after a point      a corner: the brush lifts and starts a new stroke from there
       n before a stroke    a narrow stroke (commas, quotes, accents)
       t before a stroke    the stroke thins to a point
     A stroke of one point is a dab. "hands=" lists the hands a shape belongs to (b bold, c casual, w wide); a shape
     without it suits every hand. The first shape a hand can use is its usual one. */
  var GLYPHS = {
    A: ['w=62:31,0 2,100|31,0 60,100|-10,68 72,60', '60:30,0 2,100|30,0 58,100|9,66 53,64', 'c=58:2,100 8,42 29,0 50,42 56,100|8,68 52,62', '62:36,0 0,100|30,3 62,100|6,72 58,60'],
    B: ['w=62:10,0 10,100|-8,5 @30,26,24,22,-90,90 -4,50|-4,50 @34,75,28,24,-90,90 -8,98', '62:8,0 8,100|2,3 @30,26,24,23,-90,90 8,50|8,50 @34,75,28,25,-90,90 2,99', '60:8,0 8,100|2,4 @28,27,22,23,-90,85 14,52c @34,76,26,24,-88,90 2,98'],
    C: ['62:@34,50,32,50,-48,-312', '62:58,22 46,6 28,1 10,18 4,50 10,82 28,99 48,95 60,78'],
    D: ['w=64:10,0 10,100|-10,5 @28,50,36,46,-90,90 -10,96', '64:8,0 8,100|2,3 @28,50,34,47,-90,90 2,98', '64:10,0 6,100|0,10 @24,50,40,44,-80,84 0,94'],
    E: ['w=56:12,0 12,100|-8,5 62,1|-6,51 54,47|-8,97 64,93', '56:8,0 8,100|3,3 54,3|5,50 46,50|3,98 56,98', 'c=58:8,58 54,48 47,16 30,2 12,18 4,54 13,86 34,100 58,84', '56:@31,27,23,25,-40,-250|@31,74,27,26,-112,-320', '56:10,0 6,100|0,8 56,0|4,54 46,46|2,99 58,94'],
    F: ['w=54:12,0 12,100|-8,5 62,1|-6,52 52,47', '54:8,0 8,100|3,3 54,3|5,50 44,50', '54:10,0 6,100|0,8 56,0|2,54 46,46'],
    G: ['66:@34,50,32,50,-50,-350|36,58 68,58', '66:@34,50,32,50,-50,-325|40,56 64,56c 62,102'],
    H: ['w=64:8,0 8,100|56,0 56,100|-14,55 80,45', '64:8,0 8,100|56,0 56,100|2,50 62,50', '64:10,0 6,100|58,0 54,100|0,58 64,44'],
    I: ['16:8,0 8,100', 'w=34:17,0 17,100|-6,5 40,1|-6,98 40,94', '30:15,0 15,100|2,5 28,2|2,97 28,99'],
    J: ['46:40,0 @20,72,20,27,0,150', '56:8,3 56,3|38,3 @19,72,19,27,0,150'],
    K: ['62:8,0 8,100|56,0 10,56|24,44 60,100', '62:8,0 8,100|58,0 12,54c 60,100'],
    L: ['w=54:10,0 10,100|-8,97 62,93', '54:8,0 8,98c 54,98', 'c=54:10,0 7,76 14,95 54,93', '54:8,0 8,100|2,96 54,99'],
    M: ['80:8,0 4,100|8,0 40,72|72,0 40,72|72,0 76,100', 'c=78:3,100 12,0c 39,68c 66,0c 75,100', '80:10,0 10,100|10,2 40,62c 70,2|70,0 70,100'],
    N: ['66:8,0 8,100|8,0 58,100|58,0 58,100', 'c=64:6,100 10,0c 54,100c 58,0', '66:10,0 6,100|8,2 56,98|60,0 56,100'],
    O: ['68:@34,50,32,50,-110,262', '68:@34,50,32,50,-60,-432', 'cw=68:42,2 16,12 4,50 14,88 34,100 56,86 64,48 52,12 32,0 16,10'],
    P: ['w=60:10,0 10,100|-10,6 @32,28,28,24,-90,90 -6,56', '60:8,0 8,100|2,3 @32,28,26,25,-90,90 6,54', '60:10,0 6,100|0,9 @30,29,28,24,-85,100 4,58'],
    Q: ['68:@34,50,32,50,-110,262|38,70 70,106', '68:@34,50,32,50,-60,-432|40,74 56,88 74,100'],
    R: ['w=62:10,0 10,100|-10,6 @32,27,27,23,-90,90 -6,54|24,52 64,102', '62:8,0 8,100|2,3 @32,27,25,24,-90,90 6,52|26,52 60,100', '62:8,0 8,100|2,4 @31,27,25,23,-90,90 14,52c 60,100', 'c=62:10,0 6,100|0,10 @30,28,27,23,-85,100 8,56|22,54 40,74 62,98'],
    S: ['62:@33,26,22,24,-35,-230 @33,74,24,24,-50,145', '62:56,10 40,2 16,8 10,28 28,46 52,60 58,80 40,98 18,96 4,82'],
    T: ['w=60:-10,6 70,0|30,2 30,100', '60:0,3 60,3|30,3 30,100', '62:2,8 30,3 62,6|32,5 29,100', '60:30,0 30,100|0,9 62,1'],
    U: ['64:8,0 @32,66,24,32,180,0 56,0', 'c=62:8,0 @30,68,22,30,180,0 52,6|53,0 55,100'],
    V: ['64:4,0 32,100|60,0 32,100', '64:4,0 30,100c 60,0'],
    W: ['90:2,0 22,100|45,12 22,100|45,12 68,100|88,0 68,100', '90:2,0 22,100c 45,14c 68,100c 88,0'],
    X: ['62:6,0 56,100|56,0 6,100', '62:4,0 58,100|60,4 2,96'],
    Y: ['62:4,0 31,54|58,0 31,54|31,54 31,100', 'c=60:4,0 30,56|58,0 22,100'],
    Z: ['62:4,3 58,3c 4,98c 60,98', '62:2,6 60,2|58,3 4,98|2,96 60,99'],
    '0': ['56:@28,50,26,50,-110,262', '56:@28,50,26,50,-60,-432'],
    '1': ['34:4,24 26,2c 26,100'],
    '2': ['60:@30,26,24,24,-170,50 4,98c 58,98'],
    '3': ['58:@28,26,22,24,-150,90|@30,74,26,25,-90,150'],
    '4': ['62:42,0 2,68c 62,68|46,22 46,100'],
    '5': ['58:10,3 54,3|12,3 10,46c @30,70,27,28,-110,150'],
    '6': ['58:50,4 20,26 @30,70,24,29,190,-190'],
    '7': ['60:4,3 58,3c 24,100'],
    '8': ['58:@29,26,20,24,-100,270|@29,74,25,25,-100,270'],
    '9': ['58:@29,30,24,28,0,-360 52,58 30,100'],
    '.': ['14:7,97'],
    ',': ['16:nt10,90 4,116'],
    '!': ['16:t8,0 8,66|8,97'],
    '?': ['52:@26,26,22,24,-170,60 26,70|26,97'],
    '\'': ['14:n8,0 5,26'],
    '"': ['30:n8,0 5,26|n24,0 21,26'],
    '-': ['40:2,56 38,56'],
    '&': ['66:62,100 16,28 18,8 32,1 44,14 38,34 10,64 8,84 26,99 46,90 64,54'],
    ':': ['14:7,42|7,97'],
    ';': ['16:8,42|nt10,90 4,116'],
    '(': ['26:n22,-6 6,50 22,106'],
    ')': ['26:n4,-6 20,50 4,106'],
    '/': ['40:36,0 4,100'],
    '+': ['48:2,54 46,54|24,30 24,78'],
    '=': ['44:2,42 42,42|2,66 42,66'],
    '*': ['40:n20,8 20,48|n4,16 36,40|n36,16 4,40'],
    '#': ['60:n20,6 12,96|n46,6 38,96|n2,36 58,36|n0,66 56,66'],
    '%': ['70:n60,0 10,100|n@16,20,12,16,-100,270|n@54,80,12,16,-100,270'],
    '$': ['62:@33,26,22,24,-35,-230 @33,74,24,24,-50,145|n32,-8 32,108'],
    '_': ['50:0,104 50,104']
  };
  /* Accents, written over the letter they belong to: x is measured from the middle of the letter. */
  var ACCENTS = {
    '́': 'n-7,-18 9,-36', '̀': 'n-9,-36 7,-18', '̂': 'n-14,-18 0,-36c 14,-18', '̌': 'n-14,-36 0,-18c 14,-36',
    '̃': 'n-16,-22 -6,-32 6,-22 16,-32', '̈': 'n-11,-27|n11,-27', '̊': 'n@0,-28,8,8,-90,270', '̧': 'n0,104 6,114 -6,122',
    '̄': 'n-14,-27 14,-27', '̇': 'n0,-27'
  };
  var SAME = { '’': '\'', '‘': '\'', '“': '"', '”': '"', '–': '-', '—': '-', '‐': '-', '‑': '-', '−': '-', '×': 'X' };
  var SPELL = { 'ß': 'SS', 'Æ': 'AE', 'æ': 'ae', 'Œ': 'OE', 'œ': 'oe', '…': '...' };

  function parseStrokes(src, dx) {
    var out = [];
    src.split('|').forEach(function (s) {
      var narrow = false, taper = false;
      while (s[0] === 'n' || s[0] === 't') { if (s[0] === 'n') narrow = true; else taper = true; s = s.slice(1); }
      var pts = [], pieces = [];
      s.split(' ').forEach(function (tok) {
        if (!tok) return;
        if (tok[0] === '@') {
          var a = tok.slice(1).split(',').map(Number), n = Math.max(2, Math.ceil(Math.abs(a[5] - a[4]) / 30));
          for (var k = 0; k <= n; k++) { var ang = (a[4] + (a[5] - a[4]) * k / n) * D2R; pts.push([(a[0] + dx + a[2] * Math.cos(ang)) / 100, (a[1] + a[3] * Math.sin(ang)) / 100 - 1]); }
          return;
        }
        var corner = tok[tok.length - 1] === 'c';
        if (corner) tok = tok.slice(0, -1);
        var xy = tok.split(','), p = [(Number(xy[0]) + dx) / 100, Number(xy[1]) / 100 - 1];
        pts.push(p);
        if (corner) { pieces.push(pts); pts = [p.slice()]; }
      });
      pieces.push(pts);
      pieces.forEach(function (pp, j) { if (pp.length) out.push({ pts: pp, narrow: narrow, taper: taper && j === pieces.length - 1, dab: pp.length === 1, join: j > 0 }); });
    });
    return out;
  }
  var parsed = {}, forHand = {};
  function variants(ch) {
    if (parsed[ch]) return parsed[ch];
    parsed[ch] = GLYPHS[ch].map(function (str) {
      var tags = '', m = /^([bcw]+)=/.exec(str);
      if (m) { tags = m[1]; str = str.slice(m[0].length); }
      var i = str.indexOf(':');
      return { tags: tags, w: Number(str.slice(0, i)) / 100, strokes: parseStrokes(str.slice(i + 1), 0) };
    });
    return parsed[ch];
  }
  /* The shapes a hand may use for a character, its usual one first. */
  function shapesFor(ch, tag) {
    var key = tag + ch;
    if (forHand[key]) return forHand[key];
    var all = variants(ch), own = all.filter(function (v) { return v.tags.indexOf(tag) >= 0; }), any = all.filter(function (v) { return !v.tags; });
    forHand[key] = own.concat(any);
    return forHand[key];
  }

  /* ---------- Hands ---------- */
  var HANDS = {
    bold: { tag: 'b', wScale: 0.94, brush: 0.185, over: 0.035, bow: 0.012, jit: 0.010, rot: 0.03, dirK: 0.08, pen: -0.5, track: 0.015, point: 0.15, cut: 0.22, bristles: 15, small: 0.78 },
    casual: { tag: 'c', wScale: 0.80, brush: 0.170, over: 0.055, bow: 0.05, jit: 0.016, rot: 0.055, dirK: 0.18, pen: -0.6, track: 0.02, point: 0.6, cut: 0.4, bristles: 13, small: 0.76 },
    wide: { tag: 'w', wScale: 1.2, brush: 0.25, over: 0.13, bow: 0.025, jit: 0.014, rot: 0.04, dirK: 0.06, pen: -0.4, track: 0.03, point: 0.05, cut: 0.3, bristles: 18, small: 0.78 }
  };
  /* "A font you choose": every word is drawn in that font and filled with the same brush paint (the way characters the
     alphabet lacks are painted), so any family in the font library can be used. */
  HANDS.font = Object.assign({}, HANDS.bold, { rot: 0.02 });

  /* ---------- Paint looks ---------- */
  var LOOKS = {
    streaky: { marble: 0.34, tone: 0.80, ridge: 0.35, dome: 0.14, spec: 0, dryBase: 0.60, rag: 1.25, opacity: 0.96, shadow: 0.20, rim: 0, blot: 0, mult: false, clump: 6, wob: 0.05 },
    glossy: { marble: 0.5, tone: 0.40, ridge: 0.85, dome: 0.30, spec: 0.8, dryBase: 0.25, rag: 0.8, opacity: 1, shadow: 0.40, rim: 0, blot: 0, mult: false, clump: 3.2, wob: 0.10 },
    dry: { marble: 0.20, tone: 0.55, ridge: 0.12, dome: 0.05, spec: 0, dryBase: 1.35, rag: 1.8, opacity: 0.97, shadow: 0, rim: 0, blot: 0, mult: false, clump: 6, wob: 0.04 },
    watery: { marble: 0.24, tone: 0.30, ridge: 0.05, dome: 0, spec: 0, dryBase: 0.30, rag: 0.6, opacity: 0.86, shadow: 0, rim: 0.04, wash: 0.3, mult: true, clump: 4, wob: 0.06 }
  };

  /* ---------- Colours ---------- */
  var PALETTES = [
    { id: 'ocean', name: 'Ocean blues', colors: ['#0A2A8C', '#1250D0', '#1C86EE', '#4FC0F8', '#A9E2FF'], bgs: ['#F4F8FF', '#FFF6E5'] },
    { id: 'sunset', name: 'Sunset', colors: ['#3F51D9', '#B14BD8', '#FF5A8A', '#FF8B3D', '#FFD23F'], bgs: ['#EAE3D5', '#FFF7EC', '#1B1530'] },
    { id: 'candy', name: 'Candy neon', colors: ['#FF2D9A', '#FF7A1A', '#FFD91A', '#16C7E8', '#8B3DFF'], bgs: ['#FFFFFF', '#14121C', '#FFF4FA'] },
    { id: 'ink', name: 'Ink black', colors: ['#0D0D12', '#1A1A22', '#30303C', '#55556A'], bgs: ['#F6F1E7', '#FFE98A', '#FFD9D2'] },
    { id: 'forest', name: 'Forest', colors: ['#0E3B2C', '#1B6B45', '#3FA34D', '#8CC63F', '#D6DC5A'], bgs: ['#F5F1E3', '#FFFDF5'] },
    { id: 'berry', name: 'Berry', colors: ['#4B0F52', '#8F1D6C', '#D72A72', '#FF6B8E', '#FFB3C7'], bgs: ['#FFF3F6', '#FFF9EE'] },
    { id: 'fire', name: 'Fire', colors: ['#7A1508', '#D4301A', '#FF6A13', '#FFB627', '#FFE98A'], bgs: ['#FFF8E8', '#1A0F0A'] },
    { id: 'teal', name: 'Teal and coral', colors: ['#0B5D5A', '#12A594', '#F9C74F', '#F9844A', '#E63B5C'], bgs: ['#FFF8EE', '#0E2A2E'] },
    { id: 'chalk', name: 'Chalk white', colors: ['#FFFFFF', '#EEF2F7', '#CBD5E4', '#FFFFFF'], bgs: ['#1B1E2B', '#12332B', '#3A1D4A'], needBg: true }
  ];
  var LUT_N = 512;
  function makeLut(colors) {
    var l = new Uint8Array(LUT_N * 3);
    for (var i = 0; i < LUT_N; i++) { var c = W.rgb(W.ramp(colors, i / (LUT_N - 1))); l[i * 3] = c[0]; l[i * 3 + 1] = c[1]; l[i * 3 + 2] = c[2]; }
    return l;
  }

  /* ---------- Curves ---------- */
  /* A smooth curve through the points (centripetal Catmull-Rom), as a dense list of points about `step` apart. */
  function spline(P, step) {
    var n = P.length, out = [], i, k;
    if (n < 3) return P.map(function (p) { return p.slice(); });
    function knot(a, b) { return Math.max(1e-3, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1]))); }
    for (i = 0; i < n - 1; i++) {
      var p1 = P[i], p2 = P[i + 1];
      var p0 = P[i - 1] || [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]], p3 = P[i + 2] || [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]];
      var t0 = 0, t1 = t0 + knot(p0, p1), t2 = t1 + knot(p1, p2), t3 = t2 + knot(p2, p3);
      var steps = Math.max(3, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
      for (k = i === 0 ? 0 : 1; k <= steps; k++) {
        var t = t1 + (t2 - t1) * k / steps, o = [0, 0];
        for (var d = 0; d < 2; d++) {
          var a1 = (t1 - t) / (t1 - t0) * p0[d] + (t - t0) / (t1 - t0) * p1[d];
          var a2 = (t2 - t) / (t2 - t1) * p1[d] + (t - t1) / (t2 - t1) * p2[d];
          var a3 = (t3 - t) / (t3 - t2) * p2[d] + (t - t2) / (t3 - t2) * p3[d];
          var b1 = (t2 - t) / (t2 - t0) * a1 + (t - t0) / (t2 - t0) * a2;
          var b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3;
          o[d] = (t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2;
        }
        out.push(o);
      }
    }
    return out;
  }
  /* Push both ends of a dense curve out along their direction (a brush starts before and runs on past the shape). */
  function extend(pts, e0, e1) {
    var n = pts.length;
    if (n < 2) return pts;
    var a = pts[0], b = pts[1], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    var y = pts[n - 2], z = pts[n - 1], d2 = Math.hypot(z[0] - y[0], z[1] - y[1]) || 1;
    var out = pts.slice();
    if (e0 > 0) out.unshift([a[0] - (b[0] - a[0]) / d * e0, a[1] - (b[1] - a[1]) / d * e0]);
    if (e1 > 0) out.push([z[0] + (z[0] - y[0]) / d2 * e1, z[1] + (z[1] - y[1]) / d2 * e1]);
    return out;
  }

  /* ---------- Letters ---------- */
  var NB = 12, B_TOP = -1.3, B_STEP = 0.15;
  /* One written letter: the shape's strokes with this hand's bow, overshoot and wobble, scaled, turned and slanted.
     Coordinates are in cap heights, x from the letter's left edge, y from the baseline (up is negative). */
  function writeGlyph(shape, extra, H, o, rnd) {
    var sc = o.scale, wS = shape.w * H.wScale, cx = wS * sc / 2, cy = -0.5 * sc, cr = Math.cos(o.rot), sr = Math.sin(o.rot);
    function tf(p) {
      var x = p[0] * sc - cx, y = p[1] * sc - cy;
      var X = x * cr - y * sr + cx, Y = x * sr + y * cr + cy + o.dy;
      return [X - Y * o.slant, Y];
    }
    var inst = { strokes: [], minX: 1e9, maxX: -1e9, L: new Float32Array(NB).fill(1e9), R: new Float32Array(NB).fill(-1e9) };
    shape.strokes.concat(extra || []).forEach(function (s) {
      var j1 = rnd(), j2 = rnd(), j3 = rnd(), j4 = rnd(), j5 = rnd();
      var pts = s.pts.map(function (p) { return [p[0] * H.wScale, p[1]]; });
      var out;
      var src;
      if (s.dab) { src = pts; out = [tf(pts[0])]; }
      else {
        var mx = 0, my = 0;
        pts.forEach(function (p) { mx += p[0]; my += p[1]; });
        mx /= pts.length; my /= pts.length;
        var jr = (j3 - 0.5) * 3.2 * o.jit, c = Math.cos(jr), sn = Math.sin(jr), jx = (j1 - 0.5) * 2 * o.jit, jy = (j2 - 0.5) * 2 * o.jit;
        pts = pts.map(function (p) { var x = p[0] - mx, y = p[1] - my; return [x * c - y * sn + mx + jx, x * sn + y * c + my + jy]; });
        if (pts.length === 2) {
          var a = pts[0], b = pts[1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (len > 0.22) { var bow = (j4 - 0.5) * 2 * H.bow * o.bow; pts = [a, [(a[0] + b[0]) / 2 - (b[1] - a[1]) * bow, (a[1] + b[1]) / 2 + (b[0] - a[0]) * bow], b]; }
        }
        var over = s.narrow ? H.over * 0.4 : H.over;
        src = extend(spline(pts, 0.02), s.join ? over * 0.55 : over * (0.35 + 0.9 * j4), s.taper ? 0 : over * (0.35 + 0.9 * j5));
        out = src.map(tf);
      }
      /* spacing looks at the letter's own box: bars that shoot past it may cross the neighbours */
      src.forEach(function (q) {
        var p = tf([clamp(q[0], -0.02, wS + 0.02), q[1]]);
        if (p[0] < inst.minX) inst.minX = p[0];
        if (p[0] > inst.maxX) inst.maxX = p[0];
        var b0 = clamp(Math.floor((p[1] - B_TOP) / B_STEP), 0, NB - 1);
        for (var bb = Math.max(0, b0 - 1); bb <= Math.min(NB - 1, b0 + 1); bb++) { if (p[0] < inst.L[bb]) inst.L[bb] = p[0]; if (p[0] > inst.R[bb]) inst.R[bb] = p[0]; }
      });
      inst.strokes.push({ pts: out, narrow: s.narrow, taper: s.taper, dab: s.dab });
    });
    return inst;
  }

  var FB_FONT = '"Arial Black", "Segoe UI", "Noto Sans", "Helvetica Neue", Arial, sans-serif';
  function fbCss(px) { return '800 ' + px + 'px ' + FB_FONT; }
  var FBC = fbCss;   /* the face for painted runs: the fallback above, or the chosen font while a render is drawing */
  var meter = null;
  function measure(text) {
    if (!meter) meter = W.canvas(8, 8).getContext('2d');
    meter.font = FBC(100);
    return Math.max(10, meter.measureText(text).width) / 100;
  }

  /* Break the words into the lines to paint: the person's own line breaks, and long lines wrapped into a stack. */
  function wrapLines(text) {
    var raw = Array.from(String(text || '').replace(/\r/g, '')).slice(0, 220).join('').split('\n').map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    var out = [], total = raw.reduce(function (a, l) { return a + Array.from(l).length; }, 0);
    var target = Math.max(7, Math.round(Math.sqrt(total * 2.6))), limit = Math.max(16, Math.round(target * 1.5));
    raw.forEach(function (line) {
      var n = Array.from(line).length;
      if (n <= limit) { out.push(line); return; }
      var cur = '';
      line.split(' ').forEach(function (w) {
        var wc = Array.from(w);
        while (wc.length > target * 1.6) { if (cur) { out.push(cur); cur = ''; } out.push(wc.slice(0, target).join('')); wc = wc.slice(target); }
        w = wc.join('');
        if (!w) return;
        if (!cur) cur = w;
        else if (Array.from(cur).length + 1 + wc.length <= target) cur += ' ' + w;
        else { out.push(cur); cur = w; }
      });
      if (cur) out.push(cur);
    });
    return out;
  }

  /* A line of text → the things to write: letters from the alphabet, spaces, and runs the alphabet does not have. */
  function tokens(line, whole) {
    var out = [], run = '';
    if (whole) {
      line.split(' ').forEach(function (w, i) { if (i) out.push({ space: true }); if (w) out.push({ fb: w }); });
      return out;
    }
    function flush() { if (run) { out.push({ fb: run }); run = ''; } }
    var chars = [];
    Array.from(line).forEach(function (ch) { if (SPELL[ch]) Array.from(SPELL[ch]).forEach(function (c) { chars.push(c); }); else chars.push(SAME[ch] || ch); });
    chars.forEach(function (ch) {
      if (ch === ' ' || ch === ' ') { flush(); out.push({ space: true }); return; }
      var base = ch, marks = [];
      if (!GLYPHS[ch.toUpperCase()] && ch.normalize) {
        var d = Array.from(ch.normalize('NFD'));
        if (d.length > 1 && /^[A-Za-z]$/.test(d[0]) && d.slice(1).every(function (m) { return ACCENTS[m]; })) { base = d[0]; marks = d.slice(1); }
      }
      var up = base.toUpperCase();
      if (up.length === 1 && GLYPHS[up]) { flush(); out.push({ ch: up, small: up !== base, marks: marks }); }
      else run += ch;
    });
    flush();
    return out;
  }

  /* ---------- Layout: everything in cap heights, no pixels yet ---------- */
  function layout(spec) {
    var H = HANDS[spec.hand] || HANDS.casual, rnd = W.rng(spec.seed * 2654435761 + 17);
    var v = clamp(spec.variety / 100, 0, 1), bounce = clamp(spec.bounce / 100, 0, 1), slant = Math.tan(clamp(spec.slant, -30, 30) * D2R);
    var bwU = H.brush * lerp(0.58, 1.55, clamp(spec.brush / 100, 0, 1));
    /* one colour per letter or line: leave out the colours that would fade into the page */
    var page = spec.bgOn ? spec.bg : (spec.colors.reduce(function (a, c) { return a + W.lum(c); }, 0) / Math.max(1, spec.colors.length) > 0.6 ? '#16151A' : '#FFFFFF');
    var solid = spec.colors.filter(function (c) { return W.contrast(c, page) >= 2; });
    if (solid.length < 2) solid = spec.colors.slice().sort(function (a, b) { return W.contrast(b, page) - W.contrast(a, page); }).slice(0, Math.max(1, Math.min(2, spec.colors.length)));
    var solidPos = solid.map(function (c) { return spec.colors.length > 1 ? spec.colors.indexOf(c) / (spec.colors.length - 1) : 0; });
    var nCol = solidPos.length, colStart = Math.floor(rnd() * nCol), letterNo = 0;
    var last = {};
    var lines = wrapLines(spec.text).map(function (text, li) {
      var items = [], gi = 0;
      tokens(text, spec.hand === 'font').forEach(function (tk) {
        if (tk.space) { items.push({ space: true }); return; }
        var r1 = rnd(), r2 = rnd(), r3 = rnd(), r4 = rnd(), r5 = rnd(), r6 = rnd();
        var sizeJ = 1 + (r3 - 0.5) * (0.05 * v + 0.26 * bounce);
        var dy = ((gi % 2) ? 1 : -1) * (0.25 + 0.75 * r5) * 0.085 * bounce + (r6 - 0.5) * 0.02 * v;
        var rot = (r4 - 0.5) * 2 * (H.rot * (0.25 + 0.75 * v) + 0.06 * bounce);
        gi++;
        if (tk.fb) {
          var fw = measure(tk.fb) * 1.3 * sizeJ, box = { fb: tk.fb, size: 1.3 * sizeJ, dy: dy, slant: slant, minX: 0, maxX: fw, L: new Float32Array(NB).fill(0), R: new Float32Array(NB).fill(fw), strokes: [], letter: letterNo++ };
          items.push(box);
          return;
        }
        var list = shapesFor(tk.ch, H.tag), idx = 0, prev = last[tk.ch];
        if (list.length > 1) {
          if (prev == null) idx = r1 < v * 0.4 ? 1 + Math.floor(r2 * (list.length - 1)) : 0;
          else idx = r1 < v * 1.25 ? (prev + 1 + Math.floor(r2 * (list.length - 1))) % list.length : prev;
        }
        last[tk.ch] = idx;
        var shape = list[idx], extra = [];
        tk.marks.forEach(function (m) { extra = extra.concat(parseStrokes(ACCENTS[m], shape.w * 50)); });
        var inst = writeGlyph(shape, extra, H, { scale: (tk.small ? H.small : 1) * sizeJ, rot: rot, dy: dy, slant: slant, jit: H.jit * (0.3 + 1.1 * v), bow: 0.5 + v }, rnd);
        inst.letter = letterNo++;
        inst.small = tk.small;
        items.push(inst);
      });
      return { items: items, li: li };
    }).filter(function (l) { return l.items.some(function (it) { return !it.space; }); });
    if (!lines.length) return null;

    /* place the letters of a line: each one as close to the last as their shapes allow */
    function place(line, bw) {
      var gap = bw * 1.0 + H.track, prev = null, pen = 0, x0 = 1e9, x1 = -1e9;
      line.items.forEach(function (it) {
        if (it.space) { if (prev) { pen = prev.x + prev.maxX + gap + 0.26 + bw * 0.3; prev = null; } return; }
        if (!prev) it.x = pen - it.minX;
        else {
          var k = -1e9;
          for (var b = 0; b < NB; b++) if (prev.R[b] > -1e8 && it.L[b] < 1e8) k = Math.max(k, prev.R[b] - it.L[b]);
          if (k < -1e8) k = prev.maxX - it.minX;
          it.x = Math.max(prev.x + k + gap, prev.x + prev.minX + 0.14 - it.minX);
        }
        prev = it;
        x0 = Math.min(x0, it.x + it.minX);
        x1 = Math.max(x1, it.x + it.maxX);
      });
      line.x0 = x0;
      line.w = Math.max(0.05, x1 - x0);
    }
    var MAXS = 2.4, wMax = 0;
    lines.forEach(function (l) { place(l, bwU); wMax = Math.max(wMax, l.w); });
    lines.forEach(function (l) { l.bw = bwU * Math.pow(clamp(wMax / l.w, 1, MAXS), -0.4); place(l, l.bw); });
    wMax = 0;
    lines.forEach(function (l) { wMax = Math.max(wMax, l.w); });
    var y = 0, strokes = [], sNo = 0;
    function colourFor(letter, li) {
      if (spec.spread === 'letter') return { p0: solidPos[(colStart + letter) % nCol], span: (rnd() - 0.5) * 0.10, mk: 0.25 };
      if (spec.spread === 'line') return { p0: solidPos[(colStart + li) % nCol], span: (rnd() - 0.5) * 0.08, mk: 0.25 };
      var dir = rnd() < 0.5 ? -1 : 1;
      return { p0: rnd(), span: dir * (0.35 + 0.5 * rnd()), mk: 1 };
    }
    lines.forEach(function (l, i) {
      l.s = clamp(wMax / l.w, 1, MAXS);
      l.bwAbs = l.bw * l.s;
      if (i === 0) y = l.s;
      else y += l.s + 0.5 * (lines[i - 1].bwAbs + l.bwAbs) * 0.86 + 0.045 * l.s;
      l.base = y;
      var ox = (wMax - l.w * l.s) / 2 - l.x0 * l.s;
      l.items.forEach(function (it) {
        if (it.space) return;
        if (it.fb) {
          strokes.push({ fb: it.fb, x: ox + it.x * l.s, y: y + it.dy * l.s, size: it.size * l.s, w: it.maxX * l.s, slant: it.slant, bw: l.bwAbs, col: colourFor(it.letter, i), seed: sNo++ });
          return;
        }
        it.strokes.forEach(function (st) {
          var col = colourFor(it.letter, i);
          strokes.push({ pts: st.pts.map(function (p) { return [ox + (it.x + p[0]) * l.s, y + p[1] * l.s]; }), bw: l.bwAbs * (st.narrow ? 0.6 : 1) * (it.small ? 0.92 : 1), taper: st.taper, dab: st.dab, col: col, seed: sNo++ });
        });
      });
    });
    var lastL = lines[lines.length - 1];
    if (spec.underline) {
      var uy = lastL.base + lastL.bwAbs * 1.05 + 0.13 * lastL.s, rise = wMax * (0.035 + 0.03 * rnd()) + wMax * Math.max(0, slant) * 0.08;
      var xa = wMax * (0.07 + 0.07 * rnd()), xb = wMax * (0.87 + 0.08 * rnd());
      strokes.push({ pts: spline([[xa, uy + rise * 0.5], [lerp(xa, xb, 0.4), uy + rise * 0.3], [xb, uy - rise * 0.5]], 0.02), bw: lastL.bwAbs * 0.92, taper: true, dab: false, col: colourFor(letterNo + 1, lines.length), seed: sNo++, flick: true });
    }
    var bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
    strokes.forEach(function (st) {
      if (st.fb) { bx0 = Math.min(bx0, st.x - st.size * 0.1); bx1 = Math.max(bx1, st.x + st.w + st.size * 0.3); by0 = Math.min(by0, st.y - st.size * 1.05); by1 = Math.max(by1, st.y + st.size * 0.3); return; }
      var m = st.bw * 0.62;
      st.pts.forEach(function (p) { if (p[0] - m < bx0) bx0 = p[0] - m; if (p[0] + m > bx1) bx1 = p[0] + m; if (p[1] - m < by0) by0 = p[1] - m; if (p[1] + m > by1) by1 = p[1] + m; });
    });
    return { strokes: strokes, x0: bx0, y0: by0, w: bx1 - bx0, h: by1 - by0, H: H, bw: bwU };
  }

  /* ---------- Paint ---------- */
  /* A field of streaks, cols × rows: random values on a coarse grid (nx along the stroke, ny across it), smooth along
     the stroke. Across it the bands are either smooth (clumps) or crisp (bristles). wob bends the bands a little. */
  function field(cols, rows, cells, ny, rnd, crisp, wob, wobAmt) {
    var nx = Math.ceil(cells) + 2, g = new Float32Array(nx * ny), out = new Float32Array(cols * rows), i, r, c;
    for (i = 0; i < g.length; i++) g[i] = rnd();
    var ix = new Int32Array(cols), fx = new Float32Array(cols);
    for (c = 0; c < cols; c++) { var x = c / cols * cells, xi = Math.min(nx - 2, x | 0), f = x - xi; ix[c] = xi; fx[c] = f * f * (3 - 2 * f); }
    /* crisp bands are bristles: no two the same width */
    var yrow = new Float32Array(rows), bpx = new Float32Array(rows), top = ny - 1.0001;
    if (crisp) {
      var cum = [0], k = 0;
      for (i = 0; i < ny; i++) cum.push(cum[i] + 0.4 + 1.2 * rnd());
      for (r = 0; r < rows; r++) {
        var pos = (r + 0.5) / rows * cum[ny];
        while (k < ny - 1 && cum[k + 1] < pos) k++;
        yrow[r] = k + (pos - cum[k]) / (cum[k + 1] - cum[k]) - 0.5;
        bpx[r] = (cum[k + 1] - cum[k]) / cum[ny] * rows;
      }
    } else for (r = 0; r < rows; r++) yrow[r] = (r + 0.5) / rows * (ny - 1);
    for (r = 0; r < rows; r++) {
      var y0 = yrow[r], o = r * cols, band = bpx[r];
      for (c = 0; c < cols; c++) {
        var y = y0 + (wob ? wob[c] * wobAmt * ny : 0);
        y = y < 0 ? 0 : y > top ? top : y;
        var yi = y | 0, fy = y - yi;
        if (crisp) { fy = (fy - 0.5) * band + 0.5; fy = fy < 0 ? 0 : fy > 1 ? 1 : fy; } else fy = fy * fy * (3 - 2 * fy);
        var p = yi * nx + ix[c], a = g[p] + (g[p + 1] - g[p]) * fx[c], b = g[p + nx] + (g[p + nx + 1] - g[p + nx]) * fx[c];
        out[o + c] = a + (b - a) * fy;
      }
    }
    return out;
  }
  function line1(n, cells, rnd) {
    var g = [], out = new Float32Array(n), i;
    for (i = 0; i < cells + 1; i++) g.push(rnd());
    for (i = 0; i < n; i++) { var x = i / n * (cells - 1e-4), xi = x | 0, f = x - xi; f = f * f * (3 - 2 * f); out[i] = g[xi] + (g[xi + 1] - g[xi]) * f; }
    return out;
  }

  /* The paint for one stroke, as pixels: cols along the stroke, rows across the brush. T says how the stroke runs
     (length in brush widths, the light on each column, where its colour starts and how far it travels). */
  function makeTexture(R, T) {
    var cols = T.cols, rows = T.rows, pad = T.pad, P = R.look, rnd = T.rnd, B = R.H.bristles;
    var nb = Math.max(0.3, T.nb), streak = R.streak, dl = P.dryBase * R.dry;
    var wob = line1(cols, Math.max(1, Math.ceil(nb / 3)), rnd);
    for (var q = 0; q < cols; q++) wob[q] -= 0.5;
    var f1 = field(cols, rows, nb / P.clump, 5, rnd, false, wob, P.wob * 2);
    var f2 = field(cols, rows, nb / 5, B, rnd, true, wob, P.wob);
    var f3 = field(cols, rows, nb / 3, B * 3, rnd, true, wob, P.wob);
    var fg = field(cols, rows, nb / 3, B * 2 + 1, rnd, true, wob, P.wob);
    /* the two ends: where each bristle starts and where it runs out */
    var bwc = T.bwc, e0c = line1(rows, 5, rnd), e1c = line1(rows, 5, rnd), e0f = line1(rows, B * 2, rnd), e1f = line1(rows, B * 2, rnd);
    var s0 = new Float32Array(rows), s1 = new Float32Array(rows), r, c;
    var rag0 = bwc * (0.08 + 0.30 * dl), rag1 = bwc * (0.30 + 1.2 * dl) * P.rag, inner = cols - 2 * pad;
    var cut0 = (rnd() - 0.35) * 1.4 * R.H.cut, cut1 = (rnd() - 0.5) * 1.6 * R.H.cut, point = T.taper ? 1.3 : R.H.point * rnd() * rnd();
    var worst0 = 0, worst1 = 0;
    for (r = 0; r < rows; r++) {
      var u = (r + 0.5) / rows * 2 - 1, au = Math.abs(u);
      s0[r] = rag0 * (0.5 * e0c[r] + 0.5 * e0f[r] * e0f[r]) + bwc * Math.abs(cut0) * (cut0 > 0 ? u + 1 : 1 - u) / 2;
      s1[r] = rag1 * (0.55 * e1c[r] * e1c[r] + 0.45 * e1f[r] * e1f[r] * e1f[r]) + bwc * Math.abs(cut1) * (cut1 > 0 ? u + 1 : 1 - u) / 2 + bwc * point * Math.pow(au, 1.5);
      if (s0[r] > worst0) worst0 = s0[r];
      if (s1[r] > worst1) worst1 = s1[r];
    }
    var fit = Math.min(1, inner * 0.62 / Math.max(1, worst0 + worst1));
    for (r = 0; r < rows; r++) { s0[r] = pad + s0[r] * fit; s1[r] = cols - 1 - pad - s1[r] * fit; }
    /* along the stroke: colour, how dry the brush is, the light */
    var pal = new Float32Array(cols), dryC = new Float32Array(cols), la = T.la;
    for (c = 0; c < cols; c++) {
      var t = clamp((c - pad) / Math.max(1, inner), 0, 1), dEnd = Math.min(c - pad, cols - pad - c) / Math.max(1, bwc * 0.8);
      pal[c] = T.col.p0 + T.col.span * t;
      dryC[c] = dl * (0.10 + 0.50 * Math.pow(t, 1.4) + 0.22 * (1 - clamp(dEnd, 0, 1))) + (T.flick ? 0.12 * t : 0);
    }
    var img = R.tctx.createImageData(cols, rows), d = img.data, lut = R.lut;
    var marble = P.marble * T.col.mk * (0.45 + 0.55 * streak) , tone2 = P.tone * streak * 0.75, tone3 = P.tone * streak * 0.5;
    var ridgeK = P.ridge * (0.3 + 0.7 * streak) * 2.2 * rows / 40, domeK = P.dome, edgeDry = 0.08 + 0.45 * dl;
    var third = 1 / T.cover;
    for (r = 0; r < rows; r++) {
      var uu = (r + 0.5) / rows * 2 - 1, auu = Math.abs(uu), edgeA = Math.min(1, (1 - auu) * rows * 0.5 + 0.5), au8 = Math.pow(auu, 8), o = r * cols;
      var rimM = smooth((auu - 0.6) / 0.4), rim = P.rim * rimM, up = r > 0 ? -cols : 0, dn = r < rows - 1 ? cols : 0;
      for (c = 0; c < cols; c++) {
        var i = o + c, j = i * 4, n1 = f1[i], n2 = f2[i], n3 = f3[i];
        var a = edgeA;
        if (c < s0[r]) a *= Math.max(0, 1 - (s0[r] - c));
        if (c > s1[r]) a *= Math.max(0, 1 - (c - s1[r]));
        if (a > 0) { var gv = (fg[i] * 0.62 + n2 * 0.38 - dryC[c] - edgeDry * au8) * 9 + 0.5; a *= gv < 0 ? 0 : gv > 1 ? 1 : gv; }
        if (a <= 0.004) { d[j + 3] = 0; continue; }
        var p = pal[c] + (n1 - 0.5) * marble * 1.5 + (n2 - 0.5) * marble * 0.8;
        p = p - 2 * Math.floor(p / 2);
        if (p > 1) p = 2 - p;
        var li = ((p * (LUT_N - 1)) | 0) * 3, cr = lut[li], cg = lut[li + 1], cb = lut[li + 2];
        /* height of the paint: clumps, bristles and hairs; its slope across the brush catches the light */
        var hU = f1[i + up] * 0.5 + f2[i + up] * 0.32 + f3[i + up] * 0.18, hD = f1[i + dn] * 0.5 + f2[i + dn] * 0.32 + f3[i + dn] * 0.18;
        var ridge = -(hD - hU) * la[c] * ridgeK;
        ridge = ridge < -0.5 ? -0.5 : ridge > 0.5 ? 0.5 : ridge;
        var dome = uu * la[c] * domeK;
        var hair = (n3 - 0.5) * 2;
        var sh = (n2 - 0.5) * tone2 + hair * Math.abs(hair) * tone3 + ridge + dome - rim;
        if (sh > 0) { var k = sh * 0.9; if (k > 0.85) k = 0.85; cr += (255 - cr) * k; cg += (255 - cg) * k; cb += (255 - cb) * k; }
        else { var m = 1 + (sh * 0.9 < -0.55 ? -0.55 : sh * 0.9); cr *= m; cg *= m; cb *= m; }
        if (P.spec) { var sp = (ridge + dome - 0.2) * 4.5; sp = (sp < 0 ? 0 : sp > 1 ? 1 : sp) * P.spec; cr += (255 - cr) * sp; cg += (255 - cg) * sp; cb += (255 - cb) * sp; }
        if (P.wash) { var ws = P.wash * (0.25 + 0.75 * (1 - n1)) * (1 - 0.85 * rimM); cr += (255 - cr) * ws; cg += (255 - cg) * ws; cb += (255 - cb) * ws; }
        d[j] = cr; d[j + 1] = cg; d[j + 2] = cb;
        /* slices overlap `cover` deep, so each lays down a share of the paint that adds up to a */
        d[j + 3] = 255 * (a >= 0.996 ? 1 : 1 - Math.pow(1 - a, third));
      }
    }
    if (R.tex.width < cols + 2 || R.tex.height < rows + 2) { R.tex.width = Math.max(R.tex.width, cols + 2); R.tex.height = Math.max(R.tex.height, rows + 2); }
    R.tctx.clearRect(0, 0, cols + 2, rows + 2);
    R.tctx.putImageData(img, 0, 0);
  }

  /* Points every `ds` pixels along a list of points. */
  function resample(pts, ds) {
    var n = pts.length, seg = new Float32Array(n), L = 0, i;
    for (i = 1; i < n; i++) { L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg[i] = L; }
    var m = Math.max(3, Math.round(L / ds) + 1), step = L / (m - 1), X = new Float32Array(m), Y = new Float32Array(m), j = 1;
    for (i = 0; i < m; i++) {
      var dd = i * step;
      while (j < n - 1 && seg[j] < dd) j++;
      var a = seg[j - 1], b = seg[j], t = b > a ? (dd - a) / (b - a) : 0;
      X[i] = lerp(pts[j - 1][0], pts[j][0], t); Y[i] = lerp(pts[j - 1][1], pts[j][1], t);
    }
    return { X: X, Y: Y, n: m, L: L, step: step };
  }
  function boxBlur(a, rad) {
    var n = a.length, out = new Float32Array(n), acc = new Float64Array(n + 1), i;
    for (i = 0; i < n; i++) acc[i + 1] = acc[i] + a[i];
    for (i = 0; i < n; i++) { var lo = Math.max(0, i - rad), hi = Math.min(n - 1, i + rad); out[i] = (acc[hi + 1] - acc[lo]) / (hi - lo + 1); }
    return out;
  }

  function paintStroke(R, st) {
    var k = R.k, bwPx = st.bw * k, ds = R.ds, as = R.as, H = R.H, rnd = W.rng((R.seed * 9973 + st.seed * 7919 + 101) >>> 0);
    var px = st.pts.map(function (p) { return [(p[0] - R.x0) * k + R.pad, (p[1] - R.y0) * k + R.pad]; });
    var wMul = 1;
    if (st.dab) {
      var dl = bwPx * 0.42, ang = -0.5 + (rnd() - 0.5) * 0.5, c0 = px[0];
      px = [[c0[0] - Math.cos(ang) * dl, c0[1] - Math.sin(ang) * dl], [c0[0] + Math.cos(ang) * dl, c0[1] + Math.sin(ang) * dl]];
      wMul = 0.86;
    } else px = extend(px, bwPx * 0.05, st.taper ? bwPx * 0.1 : bwPx * 0.17);
    var S = resample(px, ds), n = S.n, X = S.X, Y = S.Y, step = S.step, i;
    var th = new Float32Array(n);
    for (i = 0; i < n; i++) {
      var a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      th[i] = Math.atan2(Y[b] - Y[a], X[b] - X[a]);
      if (i) { while (th[i] - th[i - 1] > PI) th[i] -= 2 * PI; while (th[i] - th[i - 1] < -PI) th[i] += 2 * PI; }
    }
    var rad = Math.max(1, Math.round(bwPx * 0.28 / step));
    th = boxBlur(boxBlur(th, rad), rad);
    var wn = line1(n, Math.ceil(S.L / (bwPx * 1.5)) + 2, rnd), hw = new Float32Array(n), hMax = 0;
    for (i = 0; i < n; i++) {
      var t = i / (n - 1), prof = 0.88 + 0.12 * smooth(t / 0.07);
      if (st.flick) prof = (0.3 + 0.7 * smooth(t / 0.22)) * (1 - 0.78 * smooth((t - 0.4) / 0.6));
      else prof *= st.taper ? 1 - 0.7 * smooth((t - 0.3) / 0.7) : 1 - 0.07 * smooth((t - 0.8) / 0.2);
      var dirF = 1 - H.dirK + H.dirK * Math.abs(Math.sin(th[i] - H.pen));
      hw[i] = Math.max(0.6, 0.5 * bwPx * wMul * prof * dirF * (1 + 0.07 * (wn[i] - 0.5)));
      if (hw[i] > hMax) hMax = hw[i];
    }
    var pad = 2, cols = Math.ceil(S.L * as) + 2 * pad + 1, rows = clamp(Math.ceil(hMax * 2), 4, R.maxRows);
    var la = new Float32Array(cols);
    for (i = 0; i < cols; i++) { var si = clamp(Math.round((i - pad) / as / step), 0, n - 1); la[i] = 0.5 * Math.sin(th[si]) - 0.85 * Math.cos(th[si]); }
    makeTexture(R, { cols: cols, rows: rows, pad: pad, nb: S.L / Math.max(1, bwPx), bwc: bwPx * as, la: la, col: st.col, taper: st.taper, flick: st.flick, rnd: rnd, cover: R.cover });
    /* lay the texture along the stroke in thin overlapping slices, each turned to the brush */
    var m = hMax + R.cover * step + 3, bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
    for (i = 0; i < n; i++) { if (X[i] < bx0) bx0 = X[i]; if (X[i] > bx1) bx1 = X[i]; if (Y[i] < by0) by0 = Y[i]; if (Y[i] > by1) by1 = Y[i]; }
    bx0 = Math.max(0, Math.floor(bx0 - m)); by0 = Math.max(0, Math.floor(by0 - m)); bx1 = Math.min(R.w, Math.ceil(bx1 + m)); by1 = Math.min(R.h, Math.ceil(by1 + m));
    if (bx1 <= bx0 || by1 <= by0) return;
    var lc = R.lctx, sMin = -pad / as, sMax = (cols - pad) / as, half = R.cover * step / 2;
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.clearRect(bx0, by0, bx1 - bx0, by1 - by0);
    for (i = 0; i < n; i++) {
      var dth = Math.abs(th[Math.min(n - 1, i + 1)] - th[Math.max(0, i - 1)]) * 0.5, hx = half + hw[i] * dth, sc = i * step;
      var sa = Math.max(sMin, sc - hx), sb = Math.min(sMax, sc + hx);
      if (sb <= sa) continue;
      var co = Math.cos(th[i]), sn = Math.sin(th[i]);
      lc.setTransform(co, sn, -sn, co, X[i], Y[i]);
      lc.drawImage(R.tex, sa * as + pad, 0, (sb - sa) * as, rows, sa - sc, -hw[i], sb - sa, 2 * hw[i]);
    }
    lc.setTransform(1, 0, 0, 1, 0, 0);
    stamp(R, bx0, by0, bx1 - bx0, by1 - by0, bwPx);
  }

  /* Put the layer's fresh paint on the picture: a soft shadow on the paint already there, then the paint. */
  function stamp(R, x, y, w, h, bwPx) {
    var ctx = R.ctx, P = R.look;
    if (P.shadow && !R.fast) {
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      ctx.shadowColor = 'rgba(8,10,30,' + P.shadow + ')';
      ctx.shadowBlur = Math.max(1, bwPx * 0.16);
      ctx.shadowOffsetX = R.w + 40 + bwPx * 0.03; ctx.shadowOffsetY = bwPx * 0.05;
      ctx.drawImage(R.layer, x, y, w, h, x - R.w - 40, y, w, h);
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha = P.opacity;
    if (P.mult) ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(R.layer, x, y, w, h, x, y, w, h);
    ctx.restore();
  }

  /* Characters the alphabet does not have: the system's own letters, filled with the same paint. */
  function paintFallback(R, st) {
    var k = R.k, X = (st.x - R.x0) * k + R.pad, Y = (st.y - R.y0) * k + R.pad, fpx = st.size * k, wPx = st.w * k, hPx = fpx * 1.5;
    var as = R.as, pad = 2, L = wPx + fpx * 0.8, cols = Math.ceil(L * as) + 2 * pad + 1, rows = clamp(Math.ceil(hPx), 4, R.maxRows), rnd = W.rng((R.seed * 9973 + st.seed * 7919 + 101) >>> 0);
    var la = new Float32Array(cols).fill(-0.85);
    makeTexture(R, { cols: cols, rows: rows, pad: pad, nb: L / Math.max(1, st.bw * k * 2.2), bwc: fpx * 0.3 * as, la: la, col: st.col, taper: false, flick: false, rnd: rnd, cover: 1 });
    var lc = R.lctx, bx = Math.max(0, Math.floor(X - fpx * 0.8)), by = Math.max(0, Math.floor(Y - fpx * 1.3)), bw = Math.min(R.w - bx, Math.ceil(wPx + fpx * 1.9)), bh = Math.min(R.h - by, Math.ceil(fpx * 1.9));
    if (bw <= 0 || bh <= 0) return;
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.clearRect(bx, by, bw, bh);
    lc.save();
    lc.beginPath(); lc.rect(bx, by, bw, bh); lc.clip();
    lc.setTransform(1, 0, -st.slant, 1, X, Y);
    lc.font = FBC(fpx);
    lc.textBaseline = 'alphabetic';
    lc.fillStyle = '#000';
    lc.fillText(st.fb, 0, 0);
    lc.globalCompositeOperation = 'source-in';
    lc.rotate(-0.05);
    lc.drawImage(R.tex, 0, 0, cols, rows, -fpx * 0.4, -fpx * 1.12, L, hPx);
    lc.restore();
    stamp(R, bx, by, bw, bh, st.bw * k);
  }

  /* ---------- The small line ---------- */
  var SUB_FONT = 'Montserrat', SUB = { family: SUB_FONT, w: 600 };
  function subText(spec) { return Array.from(String(spec.sub || '').replace(/\s+/g, ' ').trim().toUpperCase()).slice(0, 44); }
  function drawSub(ctx, chars, cx, cy, capPx, maxW, spread, colour) {
    var fpx = capPx / 0.7, widths, sum, gap, n = chars.length, i;
    for (var pass = 0; pass < 6; pass++) {
      ctx.font = W.css(fpx, SUB.family, SUB.w);
      widths = chars.map(function (c) { return ctx.measureText(c).width; });
      sum = widths.reduce(function (a, b) { return a + b; }, 0);
      gap = n > 1 ? (spread ? clamp((maxW - sum) / (n - 1), fpx * 0.18, fpx * 1.5) : fpx * 0.34) : 0;
      if (sum + gap * (n - 1) <= maxW * 1.001) break;
      fpx *= Math.max(0.6, maxW / (sum + gap * (n - 1)));
    }
    var x = cx - (sum + gap * (n - 1)) / 2;
    ctx.save();
    ctx.fillStyle = colour; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    for (i = 0; i < n; i++) { ctx.fillText(chars[i], x, cy + fpx * 0.35); x += widths[i] + gap; }
    ctx.restore();
  }

  /* ---------- Render ---------- */
  function draw(spec, env) {
    var size = env.size, fast = !!env.fast, model = layout(spec), sub = subText(spec), under = sub.length && spec.subPos === 'under';
    var cv, ctx;
    if (!model) {
      cv = W.canvas(size, Math.round(size * 0.4)); ctx = cv.getContext('2d');
      if (spec.bgOn) { ctx.fillStyle = spec.bg; ctx.fillRect(0, 0, cv.width, cv.height); }
      return cv;
    }
    var subCap = under ? clamp(model.w * 0.04, 0.07, 0.4) : clamp(model.h * 0.085, model.w * 0.028, model.w * 0.06), extra = under ? subCap * 2.7 : 0;
    var padF = spec.bgOn ? 0.07 : 0.012, pad = Math.round(size * padF);
    var k = (size - 2 * pad) / Math.max(model.w, model.h + extra);
    cv = W.canvas(model.w * k + 2 * pad, (model.h + extra) * k + 2 * pad); ctx = cv.getContext('2d');
    var layer = W.canvas(cv.width, cv.height), tex = W.canvas(64, 64);
    var ds = fast ? 2 : clamp(size / 1100, 1, 1.8);
    var R = {
      ctx: ctx, layer: layer, lctx: layer.getContext('2d'), tex: tex, tctx: tex.getContext('2d'), w: cv.width, h: cv.height,
      k: k, x0: model.x0, y0: model.y0, pad: pad, H: model.H, look: LOOKS[spec.paint] || LOOKS.streaky, lut: makeLut(spec.colors),
      streak: clamp(spec.streaks / 100, 0, 1), dry: clamp(spec.dry / 100, 0, 1), fast: fast, ds: ds, as: fast ? 0.34 : 0.5, cover: 3, maxRows: fast ? 72 : 256, seed: spec.seed
    };
    R.lctx.imageSmoothingEnabled = true;
    model.strokes.forEach(function (st) { if (st.fb) paintFallback(R, st); else paintStroke(R, st); });
    if (sub.length) {
      var cx = pad + model.w * k / 2;
      if (under) drawSub(ctx, sub, cx, pad + (model.h + subCap * 1.9) * k, subCap * k, model.w * k * 0.96, false, spec.subColor);
      else drawSub(ctx, sub, cx, pad + model.h * k * 0.5, subCap * k, model.w * k * 0.94, true, spec.subColor);
    }
    if (spec.bgOn) { ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = spec.bg; ctx.fillRect(0, 0, cv.width, cv.height); ctx.globalCompositeOperation = 'source-over'; }
    return cv;
  }

  function okBackdrop(colors, bg) {
    var sum = 0, low = 99;
    colors.forEach(function (c) { var k = W.contrast(c, bg); sum += k; if (k < low) low = k; });
    return low >= 1.5 && sum / colors.length >= 3.2;
  }

  W.define({
    id: 'brush',
    defaults: {
      text: 'Fresh\nPaint', sub: '', subPos: 'across', hand: 'casual', font: 'Permanent Marker', subFont: SUB_FONT, variety: 60, slant: 9, bounce: 45, underline: true,
      paint: 'streaky', brush: 50, streaks: 65, dry: 40,
      colors: PALETTES[0].colors.slice(), spread: 'stroke', subColor: '#17131F',
      bgOn: false, bg: '#F4F8FF', seed: 7
    },
    controls: function (spec) {
      var hasSub = !!String(spec.sub || '').trim();
      return [
        { id: 'text', type: 'text', label: 'Words', group: 'Words', rows: 3, max: 200, placeholder: 'Type your words', help: 'Press Enter to start a new line.' },
        { id: 'sub', type: 'text', label: 'Small line', group: 'Words', rows: 1, max: 40, placeholder: 'A few small words, if you like', help: 'A row of small capitals laid over or under the painted words.' },
        hasSub ? { id: 'subPos', type: 'select', label: 'Small line sits', group: 'Words', options: [['across', 'Across the words'], ['under', 'Under the words']] } : null,
        { id: 'hand', type: 'select', label: 'Lettering', group: 'Letters', options: [['bold', 'Bold caps'], ['casual', 'Casual slant'], ['wide', 'Wide brush'], ['font', 'A font you choose']] },
        { id: 'font', type: 'font', label: 'Font', group: 'Letters', options: ['Permanent Marker', 'Caveat Brush', 'Kaushan Script', 'Rock Salt', 'Anton', 'Bangers', 'Loudline'], also: { hand: 'font' }, help: 'The first three Lettering choices paint our own brush alphabet. Pick a font here to paint any font instead.' },
        hasSub ? { id: 'subFont', type: 'font', label: 'Small line font', group: 'Letters', options: ['Montserrat', 'Bebas Neue', 'Oswald', 'Archivo Black'] } : null,
        { id: 'variety', type: 'range', label: 'Letter variety', group: 'Letters', min: 0, max: 100, step: 1, unit: '%', help: 'How much a repeated letter differs from the last one.' },
        { id: 'slant', type: 'range', label: 'Slant', group: 'Letters', min: -12, max: 24, step: 1, unit: '°' },
        { id: 'bounce', type: 'range', label: 'Bounce', group: 'Letters', min: 0, max: 100, step: 1, unit: '%', help: 'Letters jump up and down and change size.' },
        { id: 'underline', type: 'toggle', label: 'Painted underline', group: 'Letters' },
        { id: 'paint', type: 'select', label: 'Paint', group: 'Look', options: [['streaky', 'Streaky'], ['glossy', 'Thick and glossy'], ['dry', 'Dry brush'], ['watery', 'Watery']] },
        { id: 'brush', type: 'range', label: 'Brush width', group: 'Look', min: 10, max: 100, step: 1, unit: '%' },
        { id: 'streaks', type: 'range', label: 'Bristle streaks', group: 'Look', min: 0, max: 100, step: 1, unit: '%' },
        { id: 'dry', type: 'range', label: 'Dryness', group: 'Look', min: 0, max: 100, step: 1, unit: '%', help: 'A drier brush leaves gaps and ragged ends.' },
        { id: 'colors', type: 'palette', label: 'Colours', group: 'Colours', options: PALETTES.map(function (p) { return { id: p.id, name: p.name, colors: p.colors.slice() }; }) },
        { id: 'spread', type: 'select', label: 'Colour changes', group: 'Colours', options: [['stroke', 'Along each stroke'], ['letter', 'One colour per letter'], ['line', 'One colour per line']] },
        hasSub ? { id: 'subColor', type: 'color', label: 'Small line colour', group: 'Colours' } : null,
        { id: 'bgOn', type: 'toggle', label: 'Backdrop', group: 'Backdrop' },
        spec.bgOn ? { id: 'bg', type: 'color', label: 'Backdrop colour', group: 'Backdrop' } : null,
        { id: 'seed', type: 'seed', label: 'Shuffle', group: 'Backdrop', help: 'A new set of letter shapes and streaks.' }
      ];
    },
    presets: [
      { id: 'ocean', name: 'Ocean blues', spec: {} },
      { id: 'sunset', name: 'Sunset sweep', spec: { hand: 'wide', paint: 'streaky', colors: PALETTES[1].colors.slice(), spread: 'stroke', slant: 10, bounce: 20, brush: 58, streaks: 70, dry: 45, underline: false, bgOn: true, bg: '#EAE3D5', seed: 12 } },
      { id: 'candy', name: 'Candy gloss', spec: { hand: 'bold', paint: 'glossy', colors: PALETTES[2].colors.slice(), spread: 'stroke', slant: 0, bounce: 40, brush: 46, streaks: 85, dry: 30, underline: false, seed: 31 } },
      { id: 'ink', name: 'Dry ink', spec: { hand: 'casual', paint: 'dry', colors: PALETTES[3].colors.slice(), spread: 'line', slant: 12, bounce: 50, brush: 48, streaks: 60, dry: 62, underline: true, seed: 5 } },
      { id: 'forest', name: 'Forest wash', spec: { hand: 'wide', paint: 'watery', colors: PALETTES[4].colors.slice(), spread: 'stroke', slant: 6, bounce: 25, brush: 55, streaks: 50, dry: 30, underline: false, seed: 44 } },
      { id: 'berry', name: 'Berry letters', spec: { hand: 'bold', paint: 'streaky', colors: PALETTES[5].colors.slice(), spread: 'letter', slant: 4, bounce: 55, brush: 52, streaks: 70, dry: 35, underline: false, seed: 23 } },
      { id: 'chalk', name: 'Night chalk', spec: { hand: 'casual', paint: 'dry', colors: PALETTES[8].colors.slice(), spread: 'line', slant: 8, bounce: 40, brush: 44, streaks: 45, dry: 55, underline: true, bgOn: true, bg: '#1B1E2B', subColor: '#FFFFFF', seed: 9 } },
      { id: 'fire', name: 'Hot sauce', spec: { hand: 'bold', paint: 'glossy', colors: PALETTES[6].colors.slice(), spread: 'stroke', slant: 10, bounce: 30, brush: 56, streaks: 75, dry: 25, underline: true, seed: 61 } }
    ],
    randomise: function (spec, rnd) {
      function pick(a) { return a[Math.floor(rnd() * a.length) % a.length]; }
      var pal = pick(PALETTES), hand = pick(['bold', 'casual', 'casual', 'wide']), paint = pick(['streaky', 'streaky', 'glossy', 'dry', 'watery']);
      if (pal.id === 'chalk' && paint === 'watery') paint = 'dry';
      if (pal.id === 'ink' && paint === 'glossy') paint = 'dry';
      var out = {
        hand: hand, paint: paint, colors: pal.colors.slice(),
        spread: pal.id === 'ink' || pal.id === 'chalk' ? 'line' : pick(['stroke', 'stroke', 'stroke', 'letter', 'line']),
        slant: hand === 'bold' ? Math.round(rnd() * 8) : 5 + Math.round(rnd() * 11),
        bounce: Math.round((hand === 'wide' ? 10 : 25) + rnd() * 35),
        brush: Math.round((paint === 'dry' ? 38 : 44) + rnd() * 20),
        streaks: Math.round(50 + rnd() * 40),
        dry: Math.round(paint === 'dry' ? 45 + rnd() * 25 : paint === 'glossy' ? 15 + rnd() * 20 : 25 + rnd() * 30),
        variety: Math.round(45 + rnd() * 45),
        underline: rnd() < 0.45,
        seed: 1 + Math.floor(rnd() * 999998)
      };
      var bgs = pal.bgs.filter(function (b) { return okBackdrop(pal.colors, b); });
      out.bgOn = !!bgs.length && (pal.needBg || rnd() < 0.3);
      if (out.bgOn) { out.bg = pick(bgs); out.subColor = W.lum(out.bg) < 0.2 ? '#FFFFFF' : '#17131F'; }
      else if (pal.needBg) { out.colors = PALETTES[0].colors.slice(); out.spread = 'stroke'; }
      else out.subColor = '#17131F';
      return out;
    },
    render: function (spec, env) {
      var jobs = [], main = spec.hand === 'font' ? W.face(spec.font, null, 'Permanent Marker', 'heavy') : null, sub = null;
      if (main) jobs.push(W.font(main.family, main.w));
      if (subText(spec).length) { var sf = W.face(spec.subFont, null, SUB_FONT, 600); sub = { family: sf.family, w: sf.w }; jobs.push(W.font(sub.family, sub.w)); }
      function go() {
        if (main) FBC = function (px) { return W.css(px, main.family, main.w, false, main.kind); };
        if (sub) SUB = sub;
        try { return draw(spec, env); } finally { FBC = fbCss; SUB = { family: SUB_FONT, w: 600 }; }
      }
      return jobs.length ? Promise.all(jobs).then(go) : go();
    }
  });
})();

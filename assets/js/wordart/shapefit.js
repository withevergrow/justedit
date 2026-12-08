/* JustEdit: Word art style "Words in a shape" (shapefit). Reference: docs/WORDART.md.

   Words are stretched to fill a shape, row by row: a ready-made outline, a made shape (polygon or blob) or one the person
   draws. How it works:
     1. The shape is drawn once as a 512 px mask (the same at every output size, so a preview and an export lay out alike).
     2. The planner splits it top to bottom into rows and gives each row its words, trying many row scales and keeping
        the one where every word is stretched least and the text ends where the shape ends. A row can hold "bricks":
        two or three short words stacked beside a big one.
     3. Each row cell gets an envelope: its top and bottom follow the outline or the neighbouring row, its sides follow
        the outline. The words are drawn large and flat, then mapped through that envelope pixel by pixel.
     4. The result is cut with the exact outline, so nothing leaves the shape.
   Our own code and outlines. */
(function () {
  'use strict';
  var W = window.LE && window.LE.wordart;
  if (!W) return;
  var clamp = W.clamp, TAU = Math.PI * 2;
  var PRES = 512, MPAD = 3;

  /* ---------- Paths: "M x y L x y C .. Q .. Z", absolute only ---------- */
  var NEED = { M: 2, L: 2, C: 6, Q: 4, Z: 0 };
  function parse(d) {
    var tk = String(d).match(/[MLCQZ]|-?\d*\.?\d+/g) || [], out = [], i = 0, op, n, a, j;
    while (i < tk.length) {
      op = tk[i++]; n = NEED[op];
      if (n == null) continue;
      do { a = [op]; for (j = 0; j < n; j++) a.push(parseFloat(tk[i++])); out.push(a); if (op === 'M') op = 'L'; } while (n && i < tk.length && NEED[tk[i]] == null);
    }
    return out;
  }
  function trace(x, cmds, k, ox, oy) {
    for (var i = 0; i < cmds.length; i++) {
      var c = cmds[i], o = c[0];
      if (o === 'M') x.moveTo(c[1] * k + ox, c[2] * k + oy);
      else if (o === 'L') x.lineTo(c[1] * k + ox, c[2] * k + oy);
      else if (o === 'C') x.bezierCurveTo(c[1] * k + ox, c[2] * k + oy, c[3] * k + ox, c[4] * k + oy, c[5] * k + ox, c[6] * k + oy);
      else if (o === 'Q') x.quadraticCurveTo(c[1] * k + ox, c[2] * k + oy, c[3] * k + ox, c[4] * k + oy);
      else x.closePath();
    }
  }
  /* every point of the path, curves cut into short lines (for boxes) */
  function flat(cmds) {
    var out = [], px = 0, py = 0, i, c, o, t, u, s;
    for (i = 0; i < cmds.length; i++) {
      c = cmds[i]; o = c[0];
      if (o === 'M' || o === 'L') { px = c[1]; py = c[2]; out.push(px, py); }
      else if (o === 'C') {
        for (s = 1; s <= 16; s++) { t = s / 16; u = 1 - t; out.push(u * u * u * px + 3 * u * u * t * c[1] + 3 * u * t * t * c[3] + t * t * t * c[5], u * u * u * py + 3 * u * u * t * c[2] + 3 * u * t * t * c[4] + t * t * t * c[6]); }
        px = c[5]; py = c[6];
      } else if (o === 'Q') {
        for (s = 1; s <= 12; s++) { t = s / 12; u = 1 - t; out.push(u * u * px + 2 * u * t * c[1] + t * t * c[3], u * u * py + 2 * u * t * c[2] + t * t * c[4]); }
        px = c[3]; py = c[4];
      }
    }
    return out;
  }
  function boxOf(pts, grow) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, i;
    for (i = 0; i < pts.length; i += 2) { if (pts[i] < x0) x0 = pts[i]; if (pts[i] > x1) x1 = pts[i]; if (pts[i + 1] < y0) y0 = pts[i + 1]; if (pts[i + 1] > y1) y1 = pts[i + 1]; }
    grow = grow || 0;
    return { x0: x0 - grow, y0: y0 - grow, x1: x1 + grow, y1: y1 + grow };
  }
  function join(a, b) { return { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) }; }
  function sized(b) { b.w = Math.max(1e-6, b.x1 - b.x0); b.h = Math.max(1e-6, b.y1 - b.y0); return b; }
  function dot(cx, cy, r) { var k = r * 0.5523; return 'M' + cx + ' ' + (cy - r) + ' C' + (cx + k) + ' ' + (cy - r) + ' ' + (cx + r) + ' ' + (cy - k) + ' ' + (cx + r) + ' ' + cy + ' C' + (cx + r) + ' ' + (cy + k) + ' ' + (cx + k) + ' ' + (cy + r) + ' ' + cx + ' ' + (cy + r) + ' C' + (cx - k) + ' ' + (cy + r) + ' ' + (cx - r) + ' ' + (cy + k) + ' ' + (cx - r) + ' ' + cy + ' C' + (cx - r) + ' ' + (cy - k) + ' ' + (cx - k) + ' ' + (cy - r) + ' ' + cx + ' ' + (cy - r) + ' Z'; }

  /* A closed list of points as a path whose corners are rounded: rd 0 (sharp) to 1 (cut back to the middle of each side). */
  function roundPoly(pts, rd) {
    var n = pts.length >> 1, out = [], i, px, py, ax, ay, bx, by, da, db, d;
    if (n < 3) return out;
    for (i = 0; i < n; i++) {
      px = pts[i * 2]; py = pts[i * 2 + 1];
      ax = pts[((i + n - 1) % n) * 2]; ay = pts[((i + n - 1) % n) * 2 + 1];
      bx = pts[((i + 1) % n) * 2]; by = pts[((i + 1) % n) * 2 + 1];
      da = Math.hypot(ax - px, ay - py); db = Math.hypot(bx - px, by - py);
      d = rd * 0.5 * Math.min(da, db);
      if (d < 1e-5 || da < 1e-9 || db < 1e-9) out.push([i ? 'L' : 'M', px, py]);
      else {
        out.push([i ? 'L' : 'M', px + (ax - px) / da * d, py + (ay - py) / da * d]);
        out.push(['Q', px, py, px + (bx - px) / db * d, py + (by - py) / db * d]);
      }
    }
    out.push(['Z']);
    return out;
  }

  /* ---------- How fillable a shape is: its share of its box, and how much survives losing its thin parts ---------- */
  function distTo(src, w, h) {
    /* chamfer distance to the nearest cell where src is 0 */
    var d = new Float32Array(w * h), x, y, i, v;
    for (i = 0; i < w * h; i++) d[i] = src[i] ? 1e6 : 0;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x; v = d[i]; if (!v) continue;
      if (x > 0 && d[i - 1] + 1 < v) v = d[i - 1] + 1;
      if (y > 0) { if (d[i - w] + 1 < v) v = d[i - w] + 1; if (x > 0 && d[i - w - 1] + 1.414 < v) v = d[i - w - 1] + 1.414; if (x < w - 1 && d[i - w + 1] + 1.414 < v) v = d[i - w + 1] + 1.414; }
      d[i] = v;
    }
    for (y = h - 1; y >= 0; y--) for (x = w - 1; x >= 0; x--) {
      i = y * w + x; v = d[i]; if (!v) continue;
      if (x < w - 1 && d[i + 1] + 1 < v) v = d[i + 1] + 1;
      if (y < h - 1) { if (d[i + w] + 1 < v) v = d[i + w] + 1; if (x < w - 1 && d[i + w + 1] + 1.414 < v) v = d[i + w + 1] + 1.414; if (x > 0 && d[i + w - 1] + 1.414 < v) v = d[i + w - 1] + 1.414; }
      d[i] = v;
    }
    return d;
  }
  /* stats(cmds) → { share: area / box area, keep: the part left after thin limbs are removed, 0..1 } */
  function stats(cmds, rule) {
    var b = sized(boxOf(flat(cmds))), G = 96, k = (G - 6) / Math.max(b.w, b.h), w = Math.ceil(b.w * k) + 6, h = Math.ceil(b.h * k) + 6;
    var cv = W.canvas(w, h), x = cv.getContext('2d', { willReadFrequently: true });
    x.beginPath(); trace(x, cmds, k, 3 - b.x0 * k, 3 - b.y0 * k); x.fill(rule || 'nonzero');
    var d = x.getImageData(0, 0, w, h).data, ins = new Uint8Array(w * h), n = 0, i;
    for (i = 0; i < w * h; i++) if (d[i * 4 + 3] > 127) { ins[i] = 1; n++; }
    if (!n) return { share: 0, keep: 0 };
    var r = 0.06 * G, d1 = distTo(ins, w, h), core = new Uint8Array(w * h), any = 0;
    for (i = 0; i < w * h; i++) if (d1[i] > r) { core[i] = 0; any++; } else core[i] = 1;
    if (!any) return { share: n / (b.w * k * b.h * k), keep: 0 };
    var d2 = distTo(core, w, h), kept = 0;
    for (i = 0; i < w * h; i++) if (ins[i] && d2[i] <= r + 0.8) kept++;
    return { share: n / (b.w * k * b.h * k), keep: kept / n };
  }

  /* ---------- Ready-made outlines (drawn for this style, in a box about 100 wide). parts: [path, line width or 0 to fill, 1 = behind] ---------- */
  var READY = [
    ['heart', 'Heart', 'M50 94 C36 82 4 60 4 32 C4 16 15 5 29 5 C38 5 46 10 50 19 C54 10 62 5 71 5 C85 5 96 16 96 32 C96 60 64 82 50 94 Z'],
    ['circle', 'Circle', dot(50, 50, 48)],
    ['star', 'Star', null],
    ['mountain', 'Mountain', 'M44 3 C49 11 57 24 61 31 L67 28 C77 44 89 62 98 76 C87 72 80 81 68 78 C56 75 50 85 38 81 C26 77 14 83 2 77 C16 56 33 23 44 3 Z'],
    ['glass', 'Drinking glass', 'M11 6 L89 6 L79 91 Q78 97 72 97 L28 97 Q22 97 21 91 Z', [['M10 1.5 L90 1.5', 3, 0], ['M27 101.5 L73 101.5', 4.5, 0]]],
    ['lolly', 'Ice lolly', 'M19 30 C19 13 32 3 50 3 C68 3 81 13 81 30 L81 80 Q81 87 74 87 L26 87 Q19 87 19 80 Z', [['M44 86 L56 86 L56 116 Q56 122 50 122 Q44 122 44 116 Z', 0, 1]]],
    ['mug', 'Mug', 'M10 8 L76 8 L72 86 Q71 95 62 95 L24 95 Q15 95 14 86 Z', [['M75 27 C98 25 98 65 73 67', 7, 1]]],
    ['bubble', 'Speech bubble', 'M17 6 L83 6 Q98 6 98 21 L98 58 Q98 73 83 73 L52 73 L26 95 L31 73 L17 73 Q2 73 2 58 L2 21 Q2 6 17 6 Z'],
    ['cloud', 'Cloud', 'M23 84 C10 84 2 74 2 62 C2 50 10 42 21 41 C21 24 34 11 50 11 C63 11 74 19 78 31 C90 30 98 40 98 53 C98 71 90 84 77 84 Z'],
    ['drop', 'Drop', 'M50 3 C58 24 85 44 85 66 C85 85 70 98 50 98 C30 98 15 85 15 66 C15 44 42 24 50 3 Z'],
    ['apple', 'Apple', 'M50 24 C58 15 74 13 84 23 C96 35 94 62 82 80 C74 92 62 99 50 93 C38 99 26 92 18 80 C6 62 4 35 16 23 C26 13 42 15 50 24 Z', [['M50 23 C50 15 52 9 57 4', 3.5, 0], ['M58 13 C64 3 77 1 86 5 C82 15 68 19 58 13 Z', 0, 0]]],
    ['house', 'House', 'M50 5 L97 46 L86 46 L86 96 L14 96 L14 46 L3 46 Z', [['M69 8 L79 8 L79 31 L69 22 Z', 0, 1]]],
    ['tree', 'Tree', 'M50 3 L70 33 L63 33 L80 61 L72 61 L93 89 L7 89 L28 61 L20 61 L37 33 L30 33 Z', [['M43 88 L57 88 L57 102 L43 102 Z', 0, 1]]],
    ['bulb', 'Light bulb', 'M50 3 C76 3 94 21 94 45 C94 61 84 71 76 81 C72 86 70 89 70 94 L30 94 C30 89 28 86 24 81 C16 71 6 61 6 45 C6 21 24 3 50 3 Z', [['M34 100 L66 100', 5, 0], ['M34 108 L66 108', 5, 0], ['M43 115.5 L57 115.5', 5, 0]]],
    ['shield', 'Shield', 'M50 3 C64 11 80 14 94 14 L94 50 C94 74 76 90 50 98 C24 90 6 74 6 50 L6 14 C20 14 36 11 50 3 Z'],
    ['bottle', 'Bottle', 'M39 8 L61 8 L61 26 C61 35 79 38 79 51 L79 112 Q79 120 71 120 L29 120 Q21 120 21 112 L21 51 C21 38 39 35 39 26 Z', [['M37 0 L63 0 L63 5.5 L37 5.5 Z', 0, 0]]],
    ['shirt', 'T-shirt', 'M33 5 C40 14 60 14 67 5 L98 22 L88 44 L76 38 L76 96 L24 96 L24 38 L12 44 L2 22 Z'],
    ['pin', 'Map pin', 'M50 3 C74 3 90 20 90 41 C90 63 66 80 50 98 C34 80 10 63 10 41 C10 20 26 3 50 3 Z'],
    ['crown', 'Crown', 'M5 26 L29 47 L50 12 L71 47 L95 26 L86 82 L14 82 Z', [['M17 90 L83 90', 7, 0], [dot(5, 21, 4.5), 0, 0], [dot(50, 7, 4.5), 0, 0], [dot(95, 21, 4.5), 0, 0]]],
    ['balloon', 'Balloon', 'M50 3 C76 3 92 23 92 47 C92 70 70 88 54 92 L58 99 L42 99 L46 92 C30 88 8 70 8 47 C8 23 24 3 50 3 Z', [['M50 99 C44 108 57 116 50 128', 1.6, 1]]]
  ];
  var READY_IDS = {};
  READY.forEach(function (r) { READY_IDS[r[0]] = r; });
  var shapeCache = {};
  function finish(key, cmds, parts, rule) {
    var sb = sized(boxOf(flat(cmds))), fb = { x0: sb.x0, y0: sb.y0, x1: sb.x1, y1: sb.y1 };
    parts = (parts || []).map(function (p) { var c = parse(p[0]); fb = join(fb, boxOf(flat(c), p[1] / 2)); return { cmds: c, w: p[1], under: !!p[2] }; });
    return { key: key, cmds: cmds, parts: parts, sb: sb, fb: sized(fb), rule: rule === 'evenodd' ? 'evenodd' : 'nonzero' };
  }

  /* ---------- Make a shape: polygon and star ---------- */
  function polyCmds(o) {
    var n = Math.round(clamp(o.sides, 3, 12)), depth = clamp(o.star, 0, 100) / 100, turn = o.turn * Math.PI / 180;
    var ax = Math.pow(2, clamp(o.stretch, -100, 100) / 100), half = Math.PI / n;
    /* the deepest star keeps its tips at 40 degrees or wider, so a word still fits in an arm */
    var rMin = 0.364 / (Math.sin(half) + 0.364 * Math.cos(half)), rIn = Math.cos(half) + (rMin - Math.cos(half)) * depth;
    var pts = [], i, a;
    for (i = 0; i < n; i++) {
      a = turn - Math.PI / 2 + i * TAU / n;
      pts.push(Math.cos(a) * ax, Math.sin(a));
      if (depth > 0.01) pts.push(Math.cos(a + half) * rIn * ax, Math.sin(a + half) * rIn);
    }
    return roundPoly(pts, clamp(o.round, 0, 100) / 100);
  }
  /* Blob: a soft closed curve, radius 1 plus a few waves. The radius never reaches 0, so it cannot cross itself. */
  function blobCmds(o, scale) {
    var n = Math.round(clamp(o.bumps, 2, 9)), rnd = W.rng((Math.round(o.blobSeed) || 1) * 7919 + n * 131);
    var A = clamp(o.wobble, 0, 100) / 100 * Math.min(0.3, 1 / n) * (scale == null ? 1 : scale);
    var p1 = rnd() * TAU, p2 = rnd() * TAU, p3 = rnd() * TAU, i2 = 0.2 + 0.35 * rnd(), i3 = 0.1 + 0.25 * rnd(), ax = 0.85 + 0.45 * rnd(), n3 = n > 2 ? n - 1 : n + 2;
    var pts = [], i, t, r;
    for (i = 0; i < 96; i++) {
      t = i / 96 * TAU;
      r = 1 + A * (Math.cos(n * t + p1) + i2 * Math.cos((n + 1) * t + p2) + i3 * Math.cos(n3 * t + p3));
      pts.push(Math.cos(t) * r * ax, Math.sin(t) * r);
    }
    return roundPoly(pts, 1);
  }
  /* The made shape, repaired until it can hold words: thin limbs and slivers are eased back. */
  function madeShape(spec) {
    var blob = spec.family === 'blob', o, key, cmds, st, i, sc = 1;
    if (blob) {
      key = 'b:' + [spec.bumps, spec.wobble, spec.blobSeed].join(',');
      if (shapeCache[key]) return shapeCache[key];
      for (i = 0; i < 10; i++) { cmds = blobCmds(spec, sc); st = stats(cmds); if (st.keep >= 0.9 && st.share >= 0.45) break; sc *= 0.8; }
    } else {
      key = 'p:' + [spec.sides, spec.round, spec.star, spec.turn, spec.stretch].join(',');
      if (shapeCache[key]) return shapeCache[key];
      o = { sides: spec.sides, round: spec.round, star: spec.star, turn: spec.turn, stretch: spec.stretch };
      for (i = 0; i < 12; i++) { cmds = polyCmds(o); st = stats(cmds); if (st.keep >= 0.8 && st.share >= 0.34) break; o.star *= 0.8; o.stretch *= 0.8; if (i > 5) o.round = Math.max(o.round, 20); }
    }
    return (shapeCache[key] = finish(key, cmds, null));
  }
  var PEBBLE = { bumps: 3, wobble: 45, blobSeed: 5 };
  function shapeOf(spec) {
    if (spec.source === 'make') return madeShape(spec);
    if (spec.source === 'draw') {
      var d = Array.isArray(spec.drawn) ? spec.drawn.filter(function (v) { return typeof v === 'number' && isFinite(v); }) : [];
      if (d.length >= 8) {
        var key = 'd:' + d.join(',');
        if (!shapeCache[key]) { var b = boxOf(d), sc = 100 / Math.max(1e-6, b.x1 - b.x0, b.y1 - b.y0); shapeCache[key] = finish(key, roundPoly(d.map(function (v, i) { return (v - (i & 1 ? b.y0 : b.x0)) * sc; }), 0.5), null); }
        return shapeCache[key];
      }
      if (!shapeCache.pebble) shapeCache.pebble = finish('pebble', blobCmds(PEBBLE, 1), null);
      return shapeCache.pebble;
    }
    /* a shape from the library (Elements, photo frames, the shape generator, icons): its outline travels in the spec */
    if (!READY_IDS[spec.shape] && typeof spec.shapePath === 'string' && spec.shapePath.length > 8) {
      var lk = 'l:' + (spec.shapeRule === 'evenodd' ? 'e' : 'n') + W.hash(spec.shapePath);
      if (!shapeCache[lk]) { var lc = parse(spec.shapePath); if (lc.length >= 3) shapeCache[lk] = finish(lk, lc, null, spec.shapeRule); }
      if (shapeCache[lk]) return shapeCache[lk];
    }
    var r = READY_IDS[spec.shape] || READY[0], k = 'r:' + r[0];
    if (!shapeCache[k]) shapeCache[k] = finish(k, r[2] ? parse(r[2]) : polyCmds({ sides: 5, star: 62, round: 14, turn: 0, stretch: 0 }), r[3]);
    return shapeCache[k];
  }

  /* ---------- Draw your own: tidy a hand-drawn line into one closed outline of at most 120 points ---------- */
  function resample(pts, n, closed) {
    var m = pts.length >> 1, len = [0], i, tot = 0, cnt = closed ? m : m - 1, out = [], j = 0, t, a, b, f, seg;
    for (i = 0; i < cnt; i++) { a = i; b = (i + 1) % m; tot += Math.hypot(pts[b * 2] - pts[a * 2], pts[b * 2 + 1] - pts[a * 2 + 1]); len.push(tot); }
    if (tot < 1e-9) return pts.slice(0, 2);
    for (i = 0; i < n; i++) {
      t = tot * i / (closed ? n : n - 1);
      while (j < cnt - 1 && len[j + 1] < t) j++;
      seg = len[j + 1] - len[j]; f = seg > 1e-12 ? (t - len[j]) / seg : 0; a = j; b = (j + 1) % m;
      out.push(pts[a * 2] + (pts[b * 2] - pts[a * 2]) * f, pts[a * 2 + 1] + (pts[b * 2 + 1] - pts[a * 2 + 1]) * f);
    }
    return out;
  }
  function smoothClosed(pts, passes) {
    var n = pts.length >> 1, a = pts, b, i, p, q, k;
    for (k = 0; k < passes; k++) {
      b = new Array(n * 2);
      for (i = 0; i < n; i++) { p = (i + n - 1) % n; q = (i + 1) % n; b[i * 2] = (a[p * 2] + 2 * a[i * 2] + a[q * 2]) / 4; b[i * 2 + 1] = (a[p * 2 + 1] + 2 * a[i * 2 + 1] + a[q * 2 + 1]) / 4; }
      a = b;
    }
    return a;
  }
  function crosses(pts) {
    var n = pts.length >> 1, i, j, ax, ay, bx, by, cx, cy, dx, dy, d1, d2, d3, d4;
    for (i = 0; i < n; i++) {
      ax = pts[i * 2]; ay = pts[i * 2 + 1]; bx = pts[((i + 1) % n) * 2]; by = pts[((i + 1) % n) * 2 + 1];
      for (j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        cx = pts[j * 2]; cy = pts[j * 2 + 1]; dx = pts[((j + 1) % n) * 2]; dy = pts[((j + 1) % n) * 2 + 1];
        d1 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); d2 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
        d3 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx); d4 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
        if (d1 * d2 < 0 && d3 * d4 < 0) return true;
      }
    }
    return false;
  }
  function hull(pts) {
    var p = [], i, n = pts.length >> 1, lo = [], up = [];
    for (i = 0; i < n; i++) p.push([pts[i * 2], pts[i * 2 + 1]]);
    p.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    function cr(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    for (i = 0; i < n; i++) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p[i]) <= 0) lo.pop(); lo.push(p[i]); }
    for (i = n - 1; i >= 0; i--) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p[i]) <= 0) up.pop(); up.push(p[i]); }
    lo.pop(); up.pop();
    var out = [];
    lo.concat(up).forEach(function (q) { out.push(q[0], q[1]); });
    return out;
  }
  /* The outside edge of everything the line covers: fill it, thicken it, close the holes, walk round the biggest piece. */
  function outerEdge(pts) {
    var G = 160, cv = W.canvas(G, G), x = cv.getContext('2d', { willReadFrequently: true }), n = pts.length >> 1, i, j;
    x.beginPath();
    for (i = 0; i < n; i++) { if (i) x.lineTo(8 + pts[i * 2] * (G - 16), 8 + pts[i * 2 + 1] * (G - 16)); else x.moveTo(8 + pts[0] * (G - 16), 8 + pts[1] * (G - 16)); }
    x.closePath(); x.fill('nonzero'); x.lineWidth = 7; x.lineJoin = 'round'; x.lineCap = 'round'; x.stroke();
    var d = x.getImageData(0, 0, G, G).data, ins = new Uint8Array(G * G), out = new Uint8Array(G * G), st = [], p, q;
    for (i = 0; i < G * G; i++) ins[i] = d[i * 4 + 3] > 100 ? 1 : 0;
    /* flood the outside from the border; what it cannot reach is the drawing with its holes closed */
    for (i = 0; i < G; i++) { st.push(i, (G - 1) * G + i, i * G, i * G + G - 1); }
    while (st.length) {
      p = st.pop(); if (out[p] || ins[p]) continue; out[p] = 1;
      q = p % G; if (q > 0) st.push(p - 1); if (q < G - 1) st.push(p + 1); if (p >= G) st.push(p - G); if (p < G * G - G) st.push(p + G);
    }
    /* the biggest connected piece */
    var lab = new Int32Array(G * G), best = 0, bestN = 0, cur = 0, cnt;
    for (i = 0; i < G * G; i++) {
      if (out[i] || lab[i]) continue;
      cur++; cnt = 0; st = [i];
      while (st.length) {
        p = st.pop(); if (out[p] || lab[p]) continue; lab[p] = cur; cnt++;
        q = p % G; if (q > 0) st.push(p - 1); if (q < G - 1) st.push(p + 1); if (p >= G) st.push(p - G); if (p < G * G - G) st.push(p + G);
      }
      if (cnt > bestN) { bestN = cnt; best = cur; }
    }
    if (bestN < 12) return [];
    function at(px, py) { return px >= 0 && py >= 0 && px < G && py < G && lab[py * G + px] === best; }
    /* walk the edge (Moore neighbours, clockwise) from the top-left pixel */
    var DX = [-1, -1, 0, 1, 1, 1, 0, -1], DY = [0, -1, -1, -1, 0, 1, 1, 1], sx = -1, sy = -1, cx, cy, b = 0, edge = [], guard = 0, k, dd, found;
    for (i = 0; i < G * G && sx < 0; i++) if (lab[i] === best) { sx = i % G; sy = (i / G) | 0; }
    cx = sx; cy = sy;
    do {
      edge.push((cx + 0.5 - 8) / (G - 16), (cy + 0.5 - 8) / (G - 16));
      found = false;
      for (k = 1; k <= 8; k++) {
        dd = (b + k) % 8;
        if (at(cx + DX[dd], cy + DY[dd])) { cx += DX[dd]; cy += DY[dd]; b = (dd & 1) ? (dd + 5) % 8 : (dd + 6) % 8; found = true; break; }
      }
      j = 0;
    } while (found && !(cx === sx && cy === sy) && ++guard < G * G * 4);
    return edge;
  }
  function simplify(pts, maxPts) {
    /* Ramer-Douglas-Peucker on the closed line, loosened until it has few enough points */
    var n = pts.length >> 1, eps = 0.0016, keep, out, i;
    function rdp(a, b) {
      var ax = pts[a * 2], ay = pts[a * 2 + 1], bx = pts[b * 2], by = pts[b * 2 + 1], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-9, worst = 0, wi = -1, k, d;
      for (k = a + 1; k < b; k++) { d = Math.abs((pts[k * 2] - ax) * dy - (pts[k * 2 + 1] - ay) * dx) / L; if (d > worst) { worst = d; wi = k; } }
      if (worst > eps && wi > 0) { rdp(a, wi); keep[wi] = 1; rdp(wi, b); }
    }
    for (;;) {
      keep = new Uint8Array(n); keep[0] = 1; var mid = n >> 1; keep[mid] = 1;
      rdp(0, mid); rdp(mid, n - 1); keep[n - 1] = 1;
      out = [];
      for (i = 0; i < n; i++) if (keep[i]) out.push(pts[i * 2], pts[i * 2 + 1]);
      if ((out.length >> 1) <= maxPts || eps > 0.05) break;
      eps *= 1.35;
    }
    return out;
  }
  function areaOf(pts) { var n = pts.length >> 1, a = 0, i, j; for (i = 0; i < n; i++) { j = (i + 1) % n; a += pts[i * 2] * pts[j * 2 + 1] - pts[j * 2] * pts[i * 2 + 1]; } return Math.abs(a) / 2; }
  /* fixDrawing(points 0..1, x then y) → { ok, pts, note }: one closed, smooth outline, repaired where it has to be. */
  function fixDrawing(raw) {
    var pts = [], i, n, note = 'Shape ready.';
    for (i = 0; i + 1 < (raw ? raw.length : 0); i += 2) {
      var px = clamp(Number(raw[i]) || 0, 0, 1), py = clamp(Number(raw[i + 1]) || 0, 0, 1);
      if (!pts.length || Math.hypot(px - pts[pts.length - 2], py - pts[pts.length - 1]) > 0.003) pts.push(px, py);
    }
    n = pts.length >> 1;
    var b = n ? boxOf(pts) : { x0: 0, y0: 0, x1: 0, y1: 0 }, bw = b.x1 - b.x0, bh = b.y1 - b.y0, big = Math.max(bw, bh);
    if (n < 4 || big < 0.05) return { ok: false, pts: [], note: 'That was too small to use. Draw a bigger outline.' };
    var open = Math.hypot(pts[0] - pts[n * 2 - 2], pts[1] - pts[n * 2 - 1]) > 0.3 * Math.hypot(bw, bh);
    var line = 0;
    for (i = 1; i < n; i++) line += Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1]);
    var loop = resample(pts, 200, true), scribble = line > 3.4 * (bw + bh) * 2 / 2;
    if (open) note = 'The two ends were joined to close your shape.';
    if (scribble || crosses(resample(pts, 120, true))) {
      var e = outerEdge(loop);
      if (e.length >= 16) { loop = resample(e, 200, true); note = scribble ? 'That was a scribble, so the outside edge of the whole drawing was used.' : 'Your lines crossed, so the outside edge of the whole drawing was used.'; }
    }
    loop = smoothClosed(loop, 6);
    var st = stats(roundPoly(loop, 0));
    if (st.keep < 0.72 || st.share < 0.2) {
      loop = smoothClosed(resample(hull(loop), 200, true), 3);
      st = stats(roundPoly(loop, 0));
      note = 'Parts of that were too thin for words, so its outer hull was used.';
      if (st.share < 0.2 || areaOf(loop) < 0.0015) return { ok: false, pts: [], note: 'That was too thin to hold words. Draw a wider outline.' };
    }
    /* a small drawing is made bigger, so the pad shows what will be used */
    b = boxOf(loop); bw = b.x1 - b.x0; bh = b.y1 - b.y0; big = Math.max(bw, bh);
    if (big < 0.3) {
      var sc = 0.6 / big, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
      loop = loop.map(function (v, k) { return 0.5 + (v - (k & 1 ? cy : cx)) * sc; });
      note = 'Your drawing was small, so it was made bigger.';
    }
    var out = simplify(loop, 120).map(function (v) { return Math.round(clamp(v, 0, 1) * 10000) / 10000; });
    if ((out.length >> 1) < 4) return { ok: false, pts: [], note: 'That did not make a shape. Draw one closed outline.' };
    return { ok: true, pts: out, note: note };
  }

  /* The drawing pad (a `custom` control). The outline is stored in spec.drawn as x, y pairs from 0 to 1. */
  function mountPad(host, api) {
    var doc = host.ownerDocument || document, wrap = doc.createElement('div'), cv = doc.createElement('canvas'), bar = doc.createElement('div'), note = doc.createElement('p');
    var cur = (api.spec().drawn || []).slice(), hist = [], live = null, pid = null, x = cv.getContext('2d'), SZ = 480;
    function btn(label) {
      var b = doc.createElement('button');
      b.type = 'button'; b.textContent = label;
      b.style.cssText = 'font:inherit;font-weight:600;min-height:40px;padding:8px 16px;border-radius:8px;border:1px solid var(--line,rgba(0,0,0,.16));background:var(--surface,#fff);color:var(--ink,#17131F);cursor:pointer';
      return b;
    }
    var undo = btn('Undo'), clear = btn('Clear');
    wrap.style.cssText = 'display:grid;gap:8px';
    cv.width = cv.height = SZ;
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', 'Drawing pad. Draw one closed outline with a mouse, finger or pen.');
    cv.style.cssText = 'display:block;width:100%;max-width:320px;aspect-ratio:1/1;touch-action:none;cursor:crosshair;border-radius:12px;border:1px solid var(--line,rgba(0,0,0,.16));background:var(--surface,#fff)';
    bar.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
    note.setAttribute('aria-live', 'polite');
    note.style.cssText = 'margin:0;font-size:13px;line-height:1.4;color:var(--muted,#6B6775)';
    bar.appendChild(undo); bar.appendChild(clear);
    wrap.appendChild(cv); wrap.appendChild(bar); wrap.appendChild(note);
    host.appendChild(wrap);
    function cssVar(name, fb) { try { var v = (doc.defaultView || window).getComputedStyle(host).getPropertyValue(name); return v && v.trim() ? v.trim() : fb; } catch (e) { return fb; } }
    function say(t) { note.textContent = t; }
    function paint() {
      var ink = cssVar('--ink', '#17131F'), pri = cssVar('--primary', '#7C3AED'), mut = cssVar('--muted', '#6B6775'), i;
      x.clearRect(0, 0, SZ, SZ);
      if (cur.length >= 8) {
        x.beginPath(); trace(x, roundPoly(cur, 0.5), SZ, 0, 0);
        x.globalAlpha = 0.16; x.fillStyle = pri; x.fill(); x.globalAlpha = 1;
        x.lineWidth = 4; x.lineJoin = 'round'; x.strokeStyle = pri; x.stroke();
      } else if (!live) {
        x.fillStyle = mut; x.font = '600 26px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText('Draw your shape here', SZ / 2, SZ / 2);
      }
      if (live && live.length >= 4) {
        x.beginPath(); x.moveTo(live[0] * SZ, live[1] * SZ);
        for (i = 2; i < live.length; i += 2) x.lineTo(live[i] * SZ, live[i + 1] * SZ);
        x.lineWidth = 5; x.lineJoin = 'round'; x.lineCap = 'round'; x.strokeStyle = ink; x.stroke();
      }
      undo.disabled = !hist.length; clear.disabled = cur.length < 8;
      undo.style.opacity = undo.disabled ? '0.5' : '1'; clear.style.opacity = clear.disabled ? '0.5' : '1';
    }
    function pos(e) { var r = cv.getBoundingClientRect(); return [clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1), clamp((e.clientY - r.top) / Math.max(1, r.height), 0, 1)]; }
    function commit(next, text) { hist.push(cur); if (hist.length > 40) hist.shift(); cur = next; api.set({ drawn: cur.slice() }, true); say(text); paint(); }
    function down(e) {
      if (e.button != null && e.button > 0) return;
      e.preventDefault(); pid = e.pointerId;
      try { cv.setPointerCapture(pid); } catch (err) { /* older browsers */ }
      live = pos(e); paint();
    }
    function move(e) {
      if (!live || e.pointerId !== pid) return;
      e.preventDefault();
      var list = e.getCoalescedEvents ? e.getCoalescedEvents() : null, i, p;
      if (!list || !list.length) list = [e];
      for (i = 0; i < list.length; i++) { p = pos(list[i]); if (Math.hypot(p[0] - live[live.length - 2], p[1] - live[live.length - 1]) > 0.004) live.push(p[0], p[1]); }
      paint();
    }
    function up(e) {
      if (!live || e.pointerId !== pid) return;
      var res = e.type === 'pointercancel' ? null : fixDrawing(live);
      live = null; pid = null;
      if (res && res.ok) commit(res.pts, res.note);
      else { if (res) say(res.note); paint(); }
    }
    function onUndo() { if (!hist.length) return; cur = hist.pop(); api.set({ drawn: cur.slice() }, true); say(cur.length >= 8 ? 'Back to the shape before.' : 'Back to an empty pad.'); paint(); }
    function onClear() { if (cur.length < 8) return; commit([], 'Cleared. A soft pebble is used until you draw a shape.'); }
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    undo.addEventListener('click', onUndo); clear.addEventListener('click', onClear);
    say(cur.length >= 8 ? 'Draw again to replace this shape.' : 'Draw one closed outline. A soft pebble is used until you do.');
    paint();
    return {
      update: function (spec) {
        var d = spec && Array.isArray(spec.drawn) ? spec.drawn : [];
        if (live || d.join(',') === cur.join(',')) return;
        cur = d.slice(); paint();
      },
      destroy: function () {
        cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up);
        undo.removeEventListener('click', onUndo); clear.removeEventListener('click', onClear);
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      }
    };
  }

  /* ---------- Every shape JustEdit has, as an outline the fitter can fill ----------
     Sources, gathered when the shape picker opens (nothing here is fetched before then):
       Drawn      the twenty outlines above, a made shape (straight sides or a soft blob) and draw your own
       Basic      the Elements shapes (LE.assets.shapes, le-assets.js) that are not photo frames
       Frames     the photo frame shapes (le-studio-panels.js MASKS, drawn by le-assets.js)
       Generated  the shape generator (LE.shapes, module "shapeslib"): its cool shapes and the presets and families that
                  make one clean silhouette
       Icons      solid Phosphor icons (assets/data/phosphor.json, through LE.assets) that read as a silhouette
     Each is turned into absolute M L C Q Z commands in a 0 0 100 100 box (its longest side 100, centred), kept only if
     words can fill it (stats: enough of its box, no limbs too thin for a word), and written into the spec as `shapePath`
     with its fill rule, so a design opened later draws the same shape with nothing else loaded. */
  var ARC_K = 4 / 3;
  /* SVG path data of any kind (relative, H V S T A) → absolute M L C Q Z */
  function pathCmds(d) {
    var s = String(d || ''), i = 0, n = s.length, out = [], cmd = '', cx = 0, cy = 0, sx = 0, sy = 0, lc = null, lq = null;
    function ws() { while (i < n && /[\s,]/.test(s[i])) i++; }
    function num() {
      ws();
      var m = /^[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/.exec(s.slice(i, i + 40));
      if (!m) return NaN;
      i += m[0].length;
      return parseFloat(m[0]);
    }
    function flag() { ws(); var c = s[i]; if (c === '0' || c === '1') { i++; return c === '1'; } return NaN; }
    function arc(x1, y1, rx, ry, phi, fa, fs, x2, y2) {
      if (!rx || !ry || (x1 === x2 && y1 === y2)) { out.push(['L', x2, y2]); return; }
      rx = Math.abs(rx); ry = Math.abs(ry);
      var p = phi * Math.PI / 180, cp = Math.cos(p), sp = Math.sin(p);
      var dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, x1p = cp * dx + sp * dy, y1p = -sp * dx + cp * dy;
      var lam = x1p * x1p / (rx * rx) + y1p * y1p / (ry * ry);
      if (lam > 1) { lam = Math.sqrt(lam); rx *= lam; ry *= lam; }
      var num2 = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p, den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
      var co = (fa === fs ? -1 : 1) * Math.sqrt(Math.max(0, num2 / Math.max(1e-12, den)));
      var cxp = co * rx * y1p / ry, cyp = -co * ry * x1p / rx;
      var ccx = cp * cxp - sp * cyp + (x1 + x2) / 2, ccy = sp * cxp + cp * cyp + (y1 + y2) / 2;
      function ang(ux, uy, vx, vy) { var a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy); return a; }
      var t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry), dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
      if (!fs && dt > 0) dt -= TAU; else if (fs && dt < 0) dt += TAU;
      var segs = Math.max(1, Math.ceil(Math.abs(dt) / (Math.PI / 2))), dd = dt / segs, k = ARC_K * Math.tan(dd / 4), j;
      var P = function (ux, uy) { var X = ux * rx, Y = uy * ry; return [cp * X - sp * Y + ccx, sp * X + cp * Y + ccy]; };
      for (j = 0; j < segs; j++) {
        var a1 = t1 + j * dd, a2 = a1 + dd, c1 = Math.cos(a1), s1 = Math.sin(a1), c2 = Math.cos(a2), s2 = Math.sin(a2);
        var e1x = c1 - k * s1, e1y = s1 + k * c1, e2x = c2 + k * s2, e2y = s2 - k * c2;
        var q1 = P(e1x, e1y), q2 = P(e2x, e2y), q3 = P(c2, s2);
        out.push(['C', q1[0], q1[1], q2[0], q2[1], q3[0], q3[1]]);
      }
    }
    var guard = 0;
    while (i < n && guard++ < 200000) {
      ws();
      if (i >= n) break;
      if (/[A-Za-z]/.test(s[i])) cmd = s[i++];
      else if (!cmd) { i++; continue; }
      var rel = cmd === cmd.toLowerCase() && cmd !== 'z' ? 1 : 0, C = cmd.toUpperCase(), x, y, x1, y1, x2, y2, start = i;
      var ox = rel ? cx : 0, oy = rel ? cy : 0;
      if (C === 'Z') { out.push(['Z']); cx = sx; cy = sy; lc = lq = null; cmd = ''; continue; }
      if (C === 'M') { x = num() + ox; y = num() + oy; if (isNaN(x) || isNaN(y)) break; out.push(['M', x, y]); cx = sx = x; cy = sy = y; cmd = rel ? 'l' : 'L'; lc = lq = null; continue; }
      if (C === 'L') { x = num() + ox; y = num() + oy; if (isNaN(x) || isNaN(y)) break; out.push(['L', x, y]); cx = x; cy = y; lc = lq = null; }
      else if (C === 'H') { x = num() + ox; if (isNaN(x)) break; out.push(['L', x, cy]); cx = x; lc = lq = null; }
      else if (C === 'V') { y = num() + oy; if (isNaN(y)) break; out.push(['L', cx, y]); cy = y; lc = lq = null; }
      else if (C === 'C') { x1 = num() + ox; y1 = num() + oy; x2 = num() + ox; y2 = num() + oy; x = num() + ox; y = num() + oy; if (isNaN(y)) break; out.push(['C', x1, y1, x2, y2, x, y]); lc = [x2, y2]; lq = null; cx = x; cy = y; }
      else if (C === 'S') { x2 = num() + ox; y2 = num() + oy; x = num() + ox; y = num() + oy; if (isNaN(y)) break; x1 = lc ? 2 * cx - lc[0] : cx; y1 = lc ? 2 * cy - lc[1] : cy; out.push(['C', x1, y1, x2, y2, x, y]); lc = [x2, y2]; lq = null; cx = x; cy = y; }
      else if (C === 'Q') { x1 = num() + ox; y1 = num() + oy; x = num() + ox; y = num() + oy; if (isNaN(y)) break; out.push(['Q', x1, y1, x, y]); lq = [x1, y1]; lc = null; cx = x; cy = y; }
      else if (C === 'T') { x = num() + ox; y = num() + oy; if (isNaN(y)) break; x1 = lq ? 2 * cx - lq[0] : cx; y1 = lq ? 2 * cy - lq[1] : cy; out.push(['Q', x1, y1, x, y]); lq = [x1, y1]; lc = null; cx = x; cy = y; }
      else if (C === 'A') {
        var rx = num(), ry = num(), ph = num(), fa = flag(), fs = flag();
        x = num() + ox; y = num() + oy;
        if (isNaN(y) || fa !== fa || fs !== fs) break;
        arc(cx, cy, rx, ry, ph, fa, fs, x, y); cx = x; cy = y; lc = lq = null;
      } else { i++; continue; }
      if (i === start) i++;
    }
    return out;
  }
  /* commands (from one or more paths) → one outline in a 0 0 100 100 box, longest side 100, centred */
  function intoBox(list) {
    var all = [], pts = [];
    list.forEach(function (c) { all = all.concat(c); });
    pts = flat(all);
    if (pts.length < 6) return null;
    var b = sized(boxOf(pts)), k = 100 / Math.max(b.w, b.h), ox = (100 - b.w * k) / 2 - b.x0 * k, oy = (100 - b.h * k) / 2 - b.y0 * k;
    return all.map(function (c) { var o = [c[0]]; for (var j = 1; j < c.length; j += 2) o.push(c[j] * k + ox, c[j + 1] * k + oy); return o; });
  }
  function r1(v) { v = Math.round(v * 10) / 10; return (v === 0 ? 0 : v).toString(); }
  /* commands → compact path text (at most 4000 characters, the most a spec string keeps; long ones are simplified) */
  function encode(cmds) {
    function write(list, dp) { return list.map(function (c) { return c[0] + c.slice(1).map(dp).join(' '); }).join(''); }
    var d = write(cmds, r1);
    if (d.length <= 3990) return d;
    d = write(cmds, function (v) { return String(Math.round(v)); });
    if (d.length <= 3990) return d;
    /* very detailed outlines: each closed part becomes a simplified line, small parts dropped */
    var parts = [], cur = null;
    cmds.forEach(function (c) { if (c[0] === 'M') { cur = [c]; parts.push(cur); } else if (cur) cur.push(c); });
    for (var lim = 60; lim >= 8; lim = Math.floor(lim * 0.7)) {
      var outD = '';
      parts.forEach(function (pc) {
        var pp = flat(pc), b = boxOf(pp);
        if (b.x1 - b.x0 < 3 && b.y1 - b.y0 < 3) return;
        var sp = simplify(pp.map(function (v) { return v / 100; }), lim).map(function (v) { return v * 100; });
        if (sp.length < 6) return;
        for (var j = 0; j < sp.length; j += 2) outD += (j ? 'L' : 'M') + Math.round(sp[j]) + ' ' + Math.round(sp[j + 1]);
        outD += 'Z';
      });
      if (outD.length <= 3990) return outD;
    }
    return '';
  }
  function thumbOf(d, rule, extra) { return '<path d="' + d + '" fill="currentColor" fill-rule="' + (rule === 'evenodd' ? 'evenodd' : 'nonzero') + '"/>' + (extra || ''); }
  function fillable(cmds, rule) { var st = stats(cmds, rule); return st.share >= 0.22 && st.keep >= 0.55; }
  function libItem(id, name, group, words, list, rule) {
    var cmds = intoBox(list);
    if (!cmds || !fillable(cmds, rule)) return null;
    var d = encode(cmds);
    if (!d) return null;
    /* the tile draws a lighter copy (whole numbers), the spec keeps the full outline */
    var td = cmds.map(function (c) { return c[0] + c.slice(1).map(function (v) { return String(Math.round(v)); }).join(' '); }).join('');
    return { id: id, name: name, group: group, words: words || '', svg: thumbOf(td.length < d.length ? td : d, rule), path: d, rule: rule === 'evenodd' ? 'evenodd' : 'nonzero' };
  }
  function nameOf(slug) { var t = String(slug).replace(/[-_]+/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1); }

  /* Drawn: the ready-made outlines (with their extra parts drawn in the tile), the two made shapes and draw your own */
  function drawnShapes() {
    var out = READY.map(function (r) {
      var sh = shapeOf({ source: 'ready', shape: r[0] }), b = sh.fb, k = 100 / Math.max(b.w, b.h), ox = (100 - b.w * k) / 2 - b.x0 * k, oy = (100 - b.h * k) / 2 - b.y0 * k;
      function dOf(c) { return c.map(function (q) { var o = [q[0]]; for (var j = 1; j < q.length; j += 2) o.push(q[j] * k + ox, q[j + 1] * k + oy); return o[0] + o.slice(1).map(r1).join(' '); }).join(''); }
      var parts = sh.parts.map(function (p) { return p.w ? '<path d="' + dOf(p.cmds) + '" fill="none" stroke="currentColor" stroke-width="' + r1(p.w * k) + '" stroke-linecap="round" opacity=".55"/>' : '<path d="' + dOf(p.cmds) + '" fill="currentColor" opacity=".55"/>'; }).join('');
      return { id: r[0], name: r[1], group: 'Drawn', words: 'ready made ' + r[0], svg: '<path d="' + dOf(sh.cmds) + '" fill="currentColor"/>' + parts, pick: { source: 'ready', shape: r[0], shapePath: '', shapeRule: 'nonzero' } };
    });
    var hex = polyCmds({ sides: 6, star: 0, round: 22, turn: 0, stretch: 0 }), blob = blobCmds({ bumps: 4, wobble: 55, blobSeed: 3 }, 1);
    function dd(c) { var q = intoBox([c]); return q.map(function (x) { return x[0] + x.slice(1).map(r1).join(' '); }).join(''); }
    out.push({ id: 'make:polygon', name: 'Make: straight sides', group: 'Drawn', words: 'polygon hexagon star make sides', svg: '<path d="' + dd(hex) + '" fill="currentColor"/>', pick: { source: 'make', family: 'polygon' } });
    out.push({ id: 'make:blob', name: 'Make: soft blob', group: 'Drawn', words: 'blob pebble organic make', svg: '<path d="' + dd(blob) + '" fill="currentColor"/>', pick: { source: 'make', family: 'blob' } });
    out.push({ id: 'draw', name: 'Draw your own', group: 'Drawn', words: 'draw hand drawn freehand pen own', svg: '<path d="M22 70 C14 52 22 26 46 22 C70 18 86 34 80 56 C75 74 54 82 38 78" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/><path d="M62 84 L84 62 L90 68 L68 90 L58 92 Z" fill="currentColor"/>', pick: { source: 'draw' } });
    return out;
  }
  /* Elements shapes and photo frames (le-assets.js draws both); a frame shape is listed once, under Frames */
  var NOT_FILLABLE = { 'frame-square': 1, 'frame-rounded': 1, brackets: 1, 'arrow-circular': 1, check: 1, cross: 1 };
  function assetShapes(LE) {
    var A = LE.assets, P = window.LEStudioPanels, masks = P && P._elData && P._elData.MASKS ? P._elData.MASKS.slice(1) : [], out = [], frameIds = {};
    if (!A || !A.shapes) return out;
    var byId = {};
    A.shapes().forEach(function (sp) { byId[sp.id] = sp; });
    function cmdsOf(sp) {
      var w = 100, h = 100, tp = {};
      if (sp.aspect > 0) { if (sp.aspect >= 1) h = 100 / Math.min(sp.aspect, 4); else w = 100 * sp.aspect; }
      Object.keys(sp.editable || {}).forEach(function (key) { var e = sp.editable[key]; if (e && typeof e.default === 'number' && /radius|corner/i.test(key)) tp[key] = e.default * 100 / 300; });
      if (sp.cells) tp.gap = 1.6;
      try { return pathCmds(sp.path(w, h, tp)); } catch (e) { return null; }
    }
    masks.forEach(function (m) {
      var sp = byId[m[0]];
      if (!sp) return;
      frameIds[m[0]] = 1;
      var c = cmdsOf(sp), it = c && c.length ? libItem('frame:' + m[0], m[1], 'Frames', 'photo frame ' + (m[3] || '') + ' ' + (sp.keywords || ''), [c], sp.fillRule) : null;
      if (it) out.push(it);
    });
    A.shapes().forEach(function (sp) {
      if (frameIds[sp.id] || NOT_FILLABLE[sp.id] || sp.closed === false || sp.strokeOnly || /^(line|dashed-line|arrow-line|polyline|curve|arc)$/.test(sp.id)) return;
      var c = cmdsOf(sp), it = c && c.length ? libItem('el:' + sp.id, sp.name, 'Basic', 'elements ' + sp.id + ' ' + (sp.keywords || ''), [c], sp.fillRule) : null;
      if (it) out.unshift(it);
    });
    /* Basic first, in the Elements order */
    var basic = out.filter(function (x) { return x.group === 'Basic'; }).reverse(), frames = out.filter(function (x) { return x.group === 'Frames'; });
    return basic.concat(frames);
  }
  /* The shape generator: its cool shapes, then presets and families that make one clean silhouette */
  var GEN_SKIP = { tiles: 1, pieces: 1, phyllotaxis: 1, voronoi: 1, reaction: 1, interference: 1, chladni: 1, cool: 1 };
  function generatedShapes(LE) {
    var S = LE.shapes, out = [], seen = {};
    if (!S || !S.build) return out;
    var cool = LE.shapesCool && LE.shapesCool.items || [];
    cool.forEach(function (c) {
      var list = (c[3] || []).map(function (p) { return pathCmds(p[0]); }), odd = (c[3] || []).some(function (p) { return p[1]; });
      var it = libItem('gen:cool:' + c[0], c[1], 'Generated', 'cool shape generator ' + c[0], list, odd ? 'evenodd' : 'nonzero');
      if (it) out.push(it);
    });
    function add(id, name, spec, words) {
      var F = S.byId[spec.family];
      if (!F || F.kind !== 'fill' || GEN_SKIP[spec.family]) return;
      var g;
      try { g = S.build(spec); } catch (e) { return; }
      var ds = (g.parts || []).filter(function (p) { return p.d; });
      if (!ds.length || ds.length > 4) return;
      var key = ds.map(function (p) { return p.d.length; }).join(',') + spec.family;
      if (seen[key]) return;
      seen[key] = 1;
      var it = libItem(id, name, 'Generated', 'shape generator maths ' + (words || ''), ds.map(function (p) { return pathCmds(p.d); }), g.rule === 'evenodd' ? 'evenodd' : 'nonzero');
      if (it) out.push(it);
    }
    (S.presets || []).forEach(function (pr) { add('gen:' + pr.id, pr.name, S.presetSpec(pr), pr.family + ' ' + (pr.tags || '')); });
    (S.families || []).forEach(function (F) { add('gen:family:' + F.id, F.name, S.spec(F.id), F.id); });
    return out;
  }
  /* Solid icons that read as a silhouette (Phosphor "fill" set, MIT licence, already part of Elements) */
  var ICONS = ('heart heart-straight heart-break star star-four sparkle shooting-star moon moon-stars sun sun-horizon cloud cloud-sun cloud-moon cloud-lightning cloud-rain cloud-snow rainbow-cloud ' +
    'lightning fire fire-simple leaf campfire house house-simple warehouse lighthouse crown diamond gift medal seal seal-check shield-check shield-star shield-chevron ' +
    'flag flag-banner flag-pennant tag tag-simple bookmark bookmark-simple book-open book-bookmark envelope envelope-simple chat chat-circle chat-centered chat-teardrop quotes ' +
    'bell bell-simple call-bell megaphone megaphone-simple microphone microphone-stage headphones music-note music-note-simple music-notes speaker-high ' +
    'camera video-camera image monitor laptop device-mobile device-tablet printer floppy-disk database archive folder folder-simple file trash stamp sticker ' +
    'map-pin map-pin-simple globe-hemisphere-east globe-hemisphere-west compass-rose car-profile fire-truck ' +
    'hand hand-palm hand-fist hand-heart hand-peace hand-pointing hand-waving thumbs-up thumbs-down user users smiley smiley-wink smiley-sticker lego-smiley ' +
    'bug bug-beetle bug-droid palette paint-brush paint-bucket pen-nib lamp-pendant shopping-bag shopping-cart-simple lock gear gear-six eye sunglasses ' +
    'play plus pentagon hexagon octagon triangle square circle pentagram star-of-david star-and-crescent check-fat warning x').split(' ');
  var ICON_NAMES = { 'heart-straight': 'Heart, straight', 'star-four': 'Four point star', 'hand-palm': 'Open hand', 'hand-fist': 'Fist', 'hand-peace': 'Peace sign', 'check-fat': 'Tick', x: 'Cross', 'lego-smiley': 'Toy face', 'car-profile': 'Car', 'globe-hemisphere-east': 'Globe, east', 'globe-hemisphere-west': 'Globe, west', 'shopping-cart-simple': 'Shopping cart', 'fire-simple': 'Flame' };
  function iconShapes(LE) {
    var A = LE.assets, out = [];
    if (!A || !A.svg) return out;
    ICONS.forEach(function (n) {
      var svg = '';
      try { svg = A.svg('phosphor:' + n + '-fill'); } catch (e) { return; }
      var ds = [], re = /<path[^>]*\sd="([^"]+)"/g, m, odd = /fill-rule="evenodd"/.test(svg);
      while ((m = re.exec(svg))) ds.push(pathCmds(m[1]));
      if (!ds.length) return;
      var it = libItem('icon:' + n, ICON_NAMES[n] || nameOf(n), 'Icons', 'icon ' + n.replace(/-/g, ' '), ds, odd ? 'evenodd' : 'nonzero');
      if (it) out.push(it);
    });
    return out;
  }
  /* library(onMore) → Promise<shapes>: Drawn at once, the rest as their sources load. onMore(all) is called each time a
     group arrives, so the picker can grow while the person looks. */
  var libCache = null;
  function library(onMore) {
    var LE = window.LE || {}, M = LE.modules, all = drawnShapes();
    if (libCache) { if (onMore) onMore(libCache.slice()); return Promise.resolve(libCache.slice()); }
    var groups = { Drawn: all, Basic: [], Frames: [], Generated: [], Icons: [] };
    function emit() { var list = groups.Drawn.concat(groups.Basic, groups.Frames, groups.Generated, groups.Icons); if (onMore) onMore(list); return list; }
    function need(id) { return M && M.need ? Promise.resolve(M.need(id)).catch(function () {}) : Promise.resolve(); }
    var later = (window.requestIdleCallback ? function (f) { return new Promise(function (res) { window.requestIdleCallback(function () { res(f()); }, { timeout: 300 }); }); } : function (f) { return new Promise(function (res) { setTimeout(function () { res(f()); }, 30); }); });
    var jobs = [
      need('assets').then(function () { return later(function () { var a = assetShapes(LE); groups.Basic = a.filter(function (x) { return x.group === 'Basic'; }); groups.Frames = a.filter(function (x) { return x.group === 'Frames'; }); emit(); }); }),
      need('shapeslib').then(function () { return later(function () { groups.Generated = generatedShapes(LE); emit(); }); }),
      need('assets').then(function () { return LE.assets && LE.assets.load ? LE.assets.load('phosphor').catch(function () {}) : null; }).then(function () { return later(function () { groups.Icons = iconShapes(LE); emit(); }); })
    ];
    emit();
    return Promise.all(jobs).then(function () { var list = emit(); if (list.length > all.length) libCache = list; return list; });
  }
  /* the picker's value for a spec */
  function pickedId(s) { return s.source === 'make' ? 'make:' + (s.family === 'blob' ? 'blob' : 'polygon') : s.source === 'draw' ? 'draw' : (s.shape || 'heart'); }
  function pickPatch(it) { return it.pick ? Object.assign({}, it.pick) : { source: 'ready', shape: it.id, shapePath: it.path, shapeRule: it.rule, shapeName: it.name }; }

  /* The shape control (a `custom` control): the studio's shape picker (LE.lab.shapePicker) when it is there, else a plain
     list of buttons. It grows as the library's groups arrive. */
  function mountShapes(host, api) {
    var doc = host.ownerDocument || document, lab = window.LE && window.LE.lab, alive = true, picker = null, shapes = [], wrap = doc.createElement('div');
    wrap.className = 'sxwa-shapepick';
    host.appendChild(wrap);
    var note = doc.createElement('p');
    note.className = 'sxwa-shapepick-note';
    note.setAttribute('aria-live', 'polite');
    function pickIt(it) { api.set(pickPatch(it), true); }
    function draw(list) {
      if (!alive) return;
      shapes = list;
      var val = pickedId(api.spec()), q = wrap.querySelector('input[type="search"]'), qv = q ? q.value : '', chip = wrap.querySelector('.sx-lab-chip[aria-pressed="true"]'), cv = chip ? chip.textContent : 'All';
      var scroll = wrap.querySelector('.sx-lab-shapes'), top = scroll ? scroll.scrollTop : 0;
      wrap.textContent = '';
      if (lab && lab.shapePicker) {
        picker = lab.shapePicker(wrap, list, { value: val, onChange: pickIt });
        /* keep what the person had typed or chosen while the list grew */
        var nq = wrap.querySelector('input[type="search"]');
        if (nq && qv) { nq.value = qv; nq.dispatchEvent(new Event('input')); }
        if (cv !== 'All') Array.prototype.forEach.call(wrap.querySelectorAll('.sx-lab-chip'), function (b) { if (b.textContent === cv) b.click(); });
        var ns = wrap.querySelector('.sx-lab-shapes'); if (ns) ns.scrollTop = top;
      } else {
        var g = doc.createElement('div');
        g.style.cssText = 'display:grid;grid-template-columns:repeat(5,1fr);gap:6px;max-height:300px;overflow:auto';
        list.forEach(function (it) {
          var b = doc.createElement('button');
          b.type = 'button'; b.title = it.name; b.setAttribute('aria-label', it.name); b.dataset.id = it.id;
          b.setAttribute('aria-pressed', String(it.id === val));
          b.style.cssText = 'aspect-ratio:1;border-radius:10px;border:1px solid var(--line,rgba(0,0,0,.16));background:var(--surface,#fff);color:var(--ink,#17131F);padding:8px;cursor:pointer';
          b.innerHTML = '<svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true">' + it.svg + '</svg>';
          b.onclick = function () { pickIt(it); };
          g.appendChild(b);
        });
        wrap.appendChild(g);
        picker = { set: function (id) { Array.prototype.forEach.call(g.children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.id === id)); }); } };
      }
      var cur = list.filter(function (x) { return x.id === val; })[0];
      note.textContent = (cur ? 'Shape: ' + cur.name + '. ' : '') + list.length + ' shapes' + (list.length < 60 ? ', more are loading.' : '.');
      wrap.appendChild(note);
    }
    var t = 0;
    library(function (list) { clearTimeout(t); t = setTimeout(function () { draw(list); }, list.length === shapes.length ? 0 : 60); });
    return {
      update: function (spec) {
        if (!picker) return;
        var id = pickedId(spec);
        picker.set(id);
        var cur = shapes.filter(function (x) { return x.id === id; })[0];
        note.textContent = (cur ? 'Shape: ' + cur.name + '. ' : '') + shapes.length + ' shapes.';
      },
      destroy: function () { alive = false; clearTimeout(t); if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }
    };
  }

  /* ---------- Lettering ---------- */
  var FACES = { 'Anton': 400, 'League Gothic': 400, 'Bebas Neue': 400, 'Oswald': 700, 'Fjalla One': 400, 'Loudline': 700, 'Polestack': 700 };
  var SCRIPTS = { 'Pacifico': 400, 'Lobster': 400, 'Kaushan Script': 400, 'Jollyhop': 400 };
  var STOP = {};
  'a an the of and to in on at for is it so or be by as we my me i you your our with from that this but not are was if up do'.split(' ').forEach(function (w) { STOP[w] = 1; });
  var mctx = null, mcache = {}, mcount = 0;
  /* the ink box of a string at 100 px: l (left of the origin), w, a (above the baseline), d (below) */
  function measure(str, css) {
    var key = css + '\n' + str, m = mcache[key];
    if (m) return m;
    if (!mctx) mctx = W.canvas(8, 8).getContext('2d');
    mctx.font = css;
    var t = mctx.measureText(str);
    m = { l: t.actualBoundingBoxLeft || 0, w: (t.actualBoundingBoxLeft || 0) + (t.actualBoundingBoxRight || 0), a: t.actualBoundingBoxAscent || 0, d: t.actualBoundingBoxDescent || 0 };
    if (++mcount > 6000) { mcache = {}; mcount = 0; }
    mcache[key] = m;
    return m;
  }
  /* Capitals share one box (the height of H), so a row of them lines up top and bottom; anything else uses its own ink. */
  function boxFor(str, css) {
    var m = measure(str, css), capH = measure('H', css).a;
    if (capH > 10 && /^[\x20-\x7E]+$/.test(str) && str === str.toUpperCase() && /[A-Z0-9&]/.test(str)) return { l: m.l, w: m.w, A: capH, D: 0 };
    return { l: m.l, w: m.w, A: m.a, D: m.d };
  }
  function tokens(spec, F) {
    var raw = String(spec.text == null ? '' : spec.text).split(/\s+/).filter(Boolean).slice(0, 360), tk = { n: 0, caps: [], scr: [], box: [], rc: [], imp: [] }, pc = {};
    raw.forEach(function (w) {
      var up = w.toUpperCase(), caps = spec.upper ? up : w, b = boxFor(caps, F.caps(100));
      if (!(b.w > 0.5) || !(b.A + b.D > 0.5)) return;
      tk.caps.push(caps);
      tk.scr.push(w !== w.toLowerCase() && w === up && w.length > 1 ? w.charAt(0) + w.slice(1).toLowerCase() : w);
      tk.box.push(b); tk.rc.push(b.w / (b.A + b.D));
      var plain = w.toLowerCase().replace(/[^a-z]/g, '');
      tk.imp.push(plain.length >= 3 && !STOP[plain]);
    });
    tk.n = tk.caps.length;
    tk.phraseStr = function (p, k) { var s = [], i; for (i = 0; i < k; i++) s.push(tk.scr[(p + i) % tk.n]); return s.join(' '); };
    tk.phraseBox = function (p, k) {
      var key = (p % tk.n) + ':' + k, b = pc[key], m;
      if (!b) { m = measure(tk.phraseStr(p, k), F.script(100)); b = pc[key] = { l: m.l, w: m.w, A: m.a, D: m.d }; }
      return b;
    };
    return tk;
  }

  /* ---------- The mask: the shape at a fixed size, with counts that make "how much of this band is inside" one lookup ---------- */
  function buildMask(shape, insetD) {
    var sb = shape.sb, kP = (PRES - 2 * MPAD) / Math.max(sb.w, sb.h), mw = Math.ceil(sb.w * kP) + 2 * MPAD, mh = Math.ceil(sb.h * kP) + 2 * MPAD;
    var cv = W.canvas(mw, mh), x = cv.getContext('2d', { willReadFrequently: true });
    x.beginPath(); trace(x, shape.cmds, kP, MPAD - sb.x0 * kP, MPAD - sb.y0 * kP); x.fill(shape.rule);
    if (insetD > 0) { x.globalCompositeOperation = 'destination-out'; x.lineWidth = 2 * insetD * kP; x.lineJoin = 'round'; x.stroke(); }
    var d = x.getImageData(0, 0, mw, mh).data, al = new Uint8Array(mw * mh), S = mh + 1, pre = new Uint32Array(mw * S), rowCnt = new Uint32Array(mh), cumA = new Uint32Array(mh + 1), i, px, py, top = -1, bot = 0, area = 0;
    for (i = 0; i < mw * mh; i++) al[i] = d[i * 4 + 3];
    for (px = 0; px < mw; px++) for (py = 0; py < mh; py++) { i = al[py * mw + px] > 127 ? 1 : 0; pre[px * S + py + 1] = pre[px * S + py] + i; rowCnt[py] += i; }
    for (py = 0; py < mh; py++) { cumA[py + 1] = cumA[py] + rowCnt[py]; if (rowCnt[py]) { if (top < 0) top = py; bot = py + 1; area += rowCnt[py]; } }
    return { mw: mw, mh: mh, kP: kP, al: al, pre: pre, S: S, rowCnt: rowCnt, cumA: cumA, top: Math.max(0, top), bot: bot, area: area, cnt: new Uint16Array(mw) };
  }
  /* The cells of a flat band: runs of columns that are at least 40% inside. Each also owns the thinner columns beside it. */
  function bandCells(M, y0, y1) {
    var S = M.S, pre = M.pre, mw = M.mw, need = (y1 - y0) * 0.4, full = (y1 - y0) * 0.8, st = 2, cells = [], cur = null, cnt = M.cnt, x, c, i, a, lo, hi;
    for (x = 0; x < mw; x += st) {
      c = pre[x * S + y1] - pre[x * S + y0]; cnt[x] = c;
      if (c >= need && c > 0) { if (!cur) { cur = { x0: x, x1: x, sum: 0, n: 0, good: 0, e0: x, e1: x, cand: null, s: 0 }; cells.push(cur); } cur.x1 = x; cur.sum += c; cur.n++; if (c >= full) cur.good++; }
      else cur = null;
    }
    for (i = 0; i < cells.length; i++) {
      cur = cells[i]; lo = i ? (cells[i - 1].x1 + cur.x0) / 2 : -1; hi = i < cells.length - 1 ? (cur.x1 + cells[i + 1].x0) / 2 : mw;
      a = cur.sum; cur.e0 = cur.x0; cur.e1 = cur.x1;
      for (x = cur.x0 - st; x > lo && x >= 0 && cnt[x] > 0; x -= st) { a += cnt[x]; cur.e0 = x; }
      for (x = cur.x1 + st; x < hi && x < mw && cnt[x] > 0; x += st) { a += cnt[x]; cur.e1 = x; }
      cur.area = a * st; cur.hEst = cur.sum / cur.n; cur.wEst = cur.area / cur.hEst;
      cur.taper = 1 - cur.good * st / (cur.e1 - cur.e0 + st);
    }
    return cells;
  }
  function hash01(a, b, c) { var h = Math.imul((a | 0) ^ 0x9E3779B9, 0x85EBCA6B) ^ Math.imul((b | 0) + 0x7F4A7C15, 0xC2B2AE35) ^ Math.imul((c | 0) + 0x165667B1, 0x27D4EB2F); h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; return (h >>> 0) / 4294967296; }

  /* ---------- The planner ---------- */
  var RHYTHM = {
    even: { pat: [1], beta: 0.3, lam: 5, brick: 0, wave: 0 },
    mixed: { pat: [1.3, 0.8, 1, 1.45, 0.78, 1.1, 0.86], beta: 0.72, lam: 1.1, brick: 0.3, wave: 0 },
    bricks: { pat: [1.6, 1, 1.8, 0.85, 1.5, 1.1], beta: 0.6, lam: 0.9, brick: 0.9, wave: 0 },
    wavy: { pat: [1.25, 0.85, 1.05, 1.4, 0.8], beta: 0.7, lam: 1.1, brick: 0.12, wave: 1 }
  };
  var BRICKS = [[2, 'B'], ['B', 2], [3, 'B'], ['B', 3], ['B', 2, 'B'], [2, 'B', 'B'], ['B', 'B', 2]];
  function makePlan(M, tk, o) {
    var N = tk.n, top = M.top, bot = M.bot, H = bot - top, A = M.area, cumA = M.cumA, plan = { rows: [], capTop: 0, capBot: 0 };
    if (!N || H < 12 || A < 80) return plan;
    var R = RHYTHM[o.rhythm] || RHYTHM.mixed, D = Math.max(M.mw, M.mh), rsum = 0, i, k0, hE;
    for (i = 0; i < N; i++) rsum += tk.rc[i] + 0.16;
    for (k0 = 1; k0 < 60; k0++) { hE = Math.sqrt(A / (k0 * rsum)); if (hE <= H / 2.7) break; }
    var hmin = Math.max(5, Math.min(0.5 * hE, 0.055 * D)), hmaxRow = Math.max(hmin * 1.5, Math.min(0.5 * H, 2.6 * hE));
    /* rows end where the shape's width jumps (the eaves of a house, the tiers of a tree), never across such a line */
    var wMax = 0, brk = [], y2, jmp, bj, by;
    for (i = top; i < bot; i++) if (M.rowCnt[i] > wMax) wMax = M.rowCnt[i];
    for (i = top + Math.round(0.07 * H); i < bot - Math.round(0.07 * H); i++) {
      if (Math.abs(M.rowCnt[i + 2] - M.rowCnt[i - 2]) <= 0.075 * wMax) continue;
      bj = 0; by = i;
      for (y2 = i; y2 < bot - 2 && Math.abs(M.rowCnt[y2 + 2] - M.rowCnt[y2 - 2]) > 0.075 * wMax; y2++) { jmp = Math.abs(M.rowCnt[y2] - M.rowCnt[y2 - 1]); if (jmp > bj) { bj = jmp; by = y2; } }
      brk.push(by); i = y2 + 2;
    }
    function gxOf(h) { return o.gx + 0.12 * h; }
    function natOf(c, h) { var n = 0, j, it; for (j = 0; j < c.items.length; j++) { it = c.items[j]; n += it.t === 's' ? it.r * Math.max(0.2, 1 - (it.m - 1) * o.gy / h) / it.m : it.r; } return n; }
    function hard(s) { return s < 0.6 ? 9 * Math.log(0.6 / s) : s > 1.7 ? 9 * Math.log(s / 1.7) : 0; }
    function single(q, script) { return script ? { t: 'p', p: q % N, k: 1, r: tk.phraseBox(q, 1).w / Math.max(1, tk.phraseBox(q, 1).A + tk.phraseBox(q, 1).D) } : { t: 'w', i: q % N, r: tk.rc[q % N] }; }
    function build(p, script, w, h, ri, brickRow, ci, taper) {
      var list = [], k, nat = 0, items, q, r, b, gx = gxOf(h), ex, bi, pat, used, ok, it, j, lo, hi, sum, stackNat, tot;
      if (script) {
        for (k = 1; k <= 4; k++) {
          b = tk.phraseBox(p, k); r = b.w / Math.max(1, b.A + b.D);
          ex = (k === 1 && !tk.imp[p % N] && N > 4 ? 0.3 : 0) + (k > 2 ? 0.12 * (k - 2) : 0);
          list.push({ items: [{ t: 'p', p: p % N, k: k, r: r }], used: k, ex: ex + (brickRow ? 0.5 : 0) + 0.1 * hash01(o.seed, ri * 16 + ci, k) });
          if (w / (h * r) < 0.5) break;
        }
      } else {
        items = [];
        for (k = 1; k <= 7; k++) {
          q = (p + k - 1) % N; nat += tk.rc[q]; items.push({ t: 'w', i: q, r: tk.rc[q] });
          ex = (k === 1 ? (tk.imp[q] ? -0.08 : (N > 4 ? 0.3 : 0)) : 0) + (k > 4 ? 0.12 * (k - 4) : 0);
          list.push({ items: items.slice(), used: k, ex: ex + (brickRow ? 0.5 : 0) + 0.1 * hash01(o.seed, ri * 16 + ci, k) });
          if ((w - (k - 1) * gx) / (h * nat) < 0.5) break;
        }
      }
      if (R.brick > 0 && taper < 0.16 && h >= 2 * hmin * 0.8 + o.gy) {
        for (bi = 0; bi < BRICKS.length; bi++) {
          pat = BRICKS[bi]; items = []; used = 0; ok = true; tot = 0; stackNat = 0;
          for (j = 0; j < pat.length && ok; j++) {
            if (pat[j] === 'B') { it = single(p + used, script); used++; tot += it.r; items.push(it); }
            else {
              k = pat[j]; if (h < k * hmin * 0.8 + (k - 1) * o.gy) { ok = false; break; }
              it = { t: 's', m: k, list: [], r: 0, lo: 1e9, hi: 0 }; sum = 0;
              for (q = 0; q < k; q++) { r = tk.rc[(p + used) % N]; it.list.push((p + used) % N); used++; sum += r; if (r < it.lo) it.lo = r; if (r > it.hi) it.hi = r; }
              it.r = sum / k;
              if (it.hi / it.lo > 1.8) ok = false;
              lo = it.r * Math.max(0.2, 1 - (k - 1) * o.gy / h) / k; stackNat += lo; tot += lo; items.push(it);
            }
          }
          if (!ok || used > N) continue;
          if (stackNat / tot < 0.26 || stackNat / tot > 0.72) continue;
          list.push({ items: items, used: used, brick: 1, ex: (brickRow ? -0.9 : 0.55) + 0.1 * hash01(o.seed, ri * 16 + ci, 20 + bi) });
        }
      }
      return list;
    }
    function score(c, w, h, tgt) {
      var n = natOf(c, h), s = (w - (c.items.length - 1) * gxOf(h)) / (h * n), e, cost, j, it;
      if (!(s > 0.01)) s = 0.01;
      e = Math.log(s / tgt); cost = 3 * e * e + hard(s) + c.ex;
      for (j = 0; j < c.items.length; j++) { it = c.items[j]; if (it.t === 's') cost += hard(s * it.r / it.lo) + hard(s * it.r / it.hi); }
      return { c: c, s: s, cost: cost };
    }
    function solveRow(y, hNom, p, ri, tgt, rot) {
      var maxH = bot - y, script = !!o.mix && ((ri + o.par) & 1) === 1, brickRow = R.brick > 0 && hash01(o.seed, ri + rot * 31, 7) < R.brick;
      var hNomC = clamp(hNom, hmin, hmaxRow);
      function fit(h) {
        var k, rem;
        h = Math.round(clamp(h, hmin, Math.min(hmaxRow, maxH)));
        for (k = 0; k < brk.length; k++) if (brk[k] > y + 0.6 * hmin) { if (brk[k] <= y + 1.45 * h) h = brk[k] - y; break; }
        rem = maxH - h;
        if (rem < Math.max(0.9 * hmin, 0.42 * h) || A - cumA[y + h] < 0.3 * (cumA[y + h] - cumA[y])) h = maxH;
        return Math.max(2, h);
      }
      function evalBand(h, forced) {
        var cells = bandCells(M, y, y + h), bandA = cumA[y + h] - cumA[y], tot = 0, used = 0, covered = 0, ci, cl, list, best, k, sc, e;
        for (ci = 0; ci < cells.length; ci++) {
          cl = cells[ci]; covered += cl.area;
          list = forced && cells.length === 1 ? [forced] : build(p + used, script, cl.wEst, cl.hEst, ri, brickRow, ci, cl.taper);
          best = null;
          for (k = 0; k < list.length; k++) { sc = score(list[k], cl.wEst, cl.hEst, tgt); if (!best || sc.cost < best.cost) best = sc; }
          if (best && best.s >= 0.5 && best.s <= 2.4) { cl.cand = best.c; cl.s = best.s; used += best.c.used; tot += (best.cost + 1.6 * Math.max(0, cl.taper - 0.3) * clamp(natOf(best.c, cl.hEst) / 2.2, 0.4, 1.6)) * cl.area; }
          else {
            /* no run of the next words fits this cell (a small tile or dot beside others in the row): the word of the
               phrase that fits it best goes there instead, so no part of the shape is left without words */
            var alt = null, q2, sc2, fits = [];
            if (!script && cells.length > 1) {
              for (q2 = 0; q2 < N; q2++) {
                sc2 = score({ items: [{ t: 'w', i: q2, r: tk.rc[q2] }], used: 0, ex: 0.3 }, cl.wEst, cl.hEst, tgt);
                if (sc2.s >= 0.5 && sc2.s <= 2.4) fits.push(sc2);
                if (!alt || sc2.cost < alt.cost) alt = sc2;
              }
              /* several words fit: take turns, so a row of small tiles does not repeat one word */
              if (fits.length > 1) alt = fits[(p + ri * 5 + ci * 3) % fits.length];
            }
            if (alt && alt.s >= 0.38 && alt.s <= 3.2) { cl.cand = alt.c; cl.s = alt.s; tot += (alt.cost + 1) * cl.area; }
            else { cl.cand = null; tot += 7 * cl.area; }
          }
          cl.list = list;
        }
        tot += 5 * Math.max(0, bandA - covered);
        e = Math.log(h / hNomC);
        return { y0: y, y1: y + h, script: script, cells: cells, used: used, area: bandA, h: h, cost: (bandA > 0 ? tot / bandA : 0) + R.lam * e * e };
      }
      var h0 = fit(hNom), best = evalBand(h0), r, hs, j, c, cl, n, hn, h, tried = {};
      tried[h0] = 1;
      if (best.cells.length === 1) {
        cl = best.cells[0];
        var list = cl.list, w0 = cl.wEst, he0 = cl.hEst;
        for (j = 0; j < list.length; j++) {
          c = list[j]; n = natOf(c, he0);
          hn = (w0 - (c.items.length - 1) * gxOf(he0)) / (tgt * n * (he0 / h0));
          h = fit(Math.pow(h0, 1 - R.beta) * Math.pow(Math.max(1, hn), R.beta));
          if (h === h0) continue;
          r = evalBand(h, c);
          if (r.cells.length === 1 && r.cells[0].cand && r.cost < best.cost) best = r;
        }
      } else {
        hs = [fit(h0 * 0.78), fit(h0 * 1.28)];
        for (j = 0; j < hs.length; j++) { if (tried[hs[j]]) continue; tried[hs[j]] = 1; r = evalBand(hs[j]); if (r.cost < best.cost) best = r; }
      }
      return best;
    }
    function run(h0, tgt, rot, capTop) {
      var y = top + capTop, p = 0, rows = [], cost = 0, areaSum = 0, capBot = 0, row;
      while (y < bot - 1 && rows.length < 240) {
        if (rows.length && p % N === 0 && A - cumA[y] < 0.05 * A) { capBot = bot - y; break; }
        row = solveRow(y, h0 * R.pat[(rows.length + rot) % R.pat.length], p, rows.length, tgt, rot);
        rows.push(row); y = row.y1; p += row.used; cost += row.cost * row.area; areaSum += row.area;
      }
      var total = areaSum ? cost / areaSum : 99, e = p % N, capA = (cumA[top + capTop] - cumA[top]) + (capBot ? A - cumA[bot - capBot] : 0);
      total += 3 * capA / A;
      if (p < N) total += 6 + 40 * (N - p) / N;
      else if (e) total += (N >= 8 ? 2.2 : 0.9) + 0.6 * Math.min(e, N - e) / N;
      total += 0.5 * Math.abs(Math.ceil(p / N) - k0);
      return { rows: rows, capTop: capTop, capBot: capBot, total: total, used: p };
    }
    var caps = [0], y1, wTop = 0;
    wTop = M.rowCnt[Math.min(bot - 1, top + Math.round(0.04 * H))];
    if (wTop < 0.2 * wMax) { for (y1 = top; y1 < bot && cumA[y1] - cumA[top] < 0.012 * A; y1++); if (y1 - top > 3) caps.push(y1 - top); }
    var facs = [0.6, 0.69, 0.79, 0.9, 1.02, 1.16, 1.32, 1.5], tgts = [0.95, 1.1, 1.26], rot0 = o.seed % R.pat.length, best = null, a, b, c, d, res;
    for (d = 0; d < caps.length; d++) for (a = 0; a < facs.length; a++) for (b = 0; b < tgts.length; b++) for (c = 0; c < (R.pat.length > 1 ? 2 : 1); c++) {
      res = run(hE * facs[a], tgts[b], rot0 + c * 3, caps[d]);
      if (!best || res.total < best.total) best = res;
    }
    return best || plan;
  }
  /* "Longest words in the widest rows": order the words by how wide the shape is where each will sit. */
  function fitOrder(M, tk) {
    var N = tk.n, pos = [], i, y = M.top, order, words, out = { caps: [], scr: [], box: [], rc: [], imp: [] };
    for (i = 0; i < N; i++) {
      while (y < M.bot - 1 && M.cumA[y + 1] < M.area * (i + 0.5) / N) y++;
      pos.push({ i: i, w: M.rowCnt[y] });
    }
    order = pos.slice().sort(function (a, b) { return b.w - a.w || a.i - b.i; });
    words = []; for (i = 0; i < N; i++) words.push(i);
    words.sort(function (a, b) { return tk.rc[b] - tk.rc[a] || a - b; });
    var at = new Array(N);
    for (i = 0; i < N; i++) at[order[i].i] = words[i];
    for (i = 0; i < N; i++) { out.caps.push(tk.caps[at[i]]); out.scr.push(tk.scr[at[i]]); out.box.push(tk.box[at[i]]); out.rc.push(tk.rc[at[i]]); out.imp.push(tk.imp[at[i]]); }
    tk.caps = out.caps; tk.scr = out.scr; tk.box = out.box; tk.rc = out.rc; tk.imp = out.imp;
  }

  /* ---------- The envelopes: for every cell, its top and bottom per column and its left and right per height ---------- */
  function buildGeometry(M, plan, o) {
    var mw = M.mw, mh = M.mh, al = M.al, rows = plan.rows, nR = rows.length, geo = { cells: [], solids: [] }, K = 1.6, IN = 0.72, r, x, i, j;
    if (!nR) return geo;
    var waves = [];
    for (i = 0; i <= nR; i++) {
      if (!o.wave || i === 0 || i === nR) { waves.push(null); continue; }
      var hmn = Math.min(rows[i - 1].y1 - rows[i - 1].y0, rows[i].y1 - rows[i].y0), rnd = W.rng(o.seed * 131 + i * 977);
      waves.push({ a: hmn * (0.09 + 0.09 * rnd()), f: (0.7 + 0.8 * rnd()) * TAU / mw, p: rnd() * TAU });
    }
    function bnd(k, xx) { var y = k < nR ? rows[k].y0 : rows[nR - 1].y1, w = waves[k]; return w ? y + w.a * Math.sin(xx * w.f + w.p) : y; }
    function cov(xx, yy) {
      /* how much of the mask covers this point, 0..255, read between two rows */
      if (xx < 0 || xx >= mw) return 0;
      var fy = yy - 0.5, j0 = Math.floor(fy), f = fy - j0, a = j0 >= 0 && j0 < mh ? al[j0 * mw + xx] : 0, b = j0 + 1 >= 0 && j0 + 1 < mh ? al[(j0 + 1) * mw + xx] : 0;
      return a + (b - a) * f;
    }
    if (plan.capTop) geo.solids.push([0, M.top, mw, rows[0].y0 - o.g / 2]);
    if (plan.capBot) geo.solids.push([0, rows[nR - 1].y1 + o.g / 2, mw, M.bot]);
    var ct = new Float32Array(mw), cb = new Float32Array(mw), ca = new Float32Array(mw), cbm = new Float32Array(mw), use = new Uint8Array(mw);
    for (r = 0; r < nR; r++) {
      var row = rows[r], gt = (r > 0 || plan.capTop) ? o.g / 2 : 0, gb = (r < nR - 1 || plan.capBot) ? o.g / 2 : 0;
      /* per column: the band, and the longest run of the shape inside it */
      for (x = 0; x < mw; x++) {
        var t0 = bnd(r, x + 0.5) + gt, b0 = bnd(r + 1, x + 0.5) - gb, j0 = Math.max(0, Math.floor(t0)), j1 = Math.min(mh - 1, Math.ceil(b0) - 1), bestLen = 0, bestA = NaN, bestB = NaN, start = -1, a1, b1;
        ct[x] = t0; cb[x] = b0;
        for (j = j0; j <= j1 + 1; j++) {
          var inside = j <= j1 && al[j * mw + x] > 127;
          if (inside && start < 0) start = j;
          else if (!inside && start >= 0) {
            a1 = start === j0 ? t0 : Math.max(t0, start + 1 - (al[start * mw + x] + al[(start - 1) * mw + x]) / 255);
            b1 = j - 1 === j1 ? b0 : Math.min(b0, j - 1 + (al[(j - 1) * mw + x] + (j < mh ? al[j * mw + x] : 0)) / 255);
            if (b1 - a1 > bestLen) { bestLen = b1 - a1; bestA = a1; bestB = b1; }
            start = -1;
          }
        }
        ca[x] = bestA; cbm[x] = bestB; use[x] = bestLen >= 0.4 * (b0 - t0) && bestLen > 0.5 ? 1 : 0;
      }
      /* cells: runs of usable columns, each owning the thin columns beside it */
      var gcells = [], cur = null;
      for (x = 0; x < mw; x++) { if (use[x]) { if (!cur) { cur = { x0: x, x1: x, e0: x, e1: x }; gcells.push(cur); } cur.x1 = x; } else cur = null; }
      for (i = 0; i < gcells.length; i++) {
        cur = gcells[i];
        var lo = i ? Math.floor((gcells[i - 1].x1 + cur.x0) / 2) : -1, hi = i < gcells.length - 1 ? Math.floor((cur.x1 + gcells[i + 1].x0) / 2) + 1 : mw;
        cur.e0 = cur.x0; cur.e1 = cur.x1;
        for (x = cur.x0 - 1; x > lo && ca[x] === ca[x]; x--) cur.e0 = x;
        for (x = cur.x1 + 1; x < hi && ca[x] === ca[x]; x++) cur.e1 = x;
        cur.nl = i > 0 && cur.e0 - 1 <= lo; cur.nr = i < gcells.length - 1 && cur.e1 + 1 >= hi;
      }
      /* thin stray columns that belong to no cell become solid */
      var owned = new Uint8Array(mw), s0 = -1;
      for (i = 0; i < gcells.length; i++) for (x = gcells[i].e0; x <= gcells[i].e1; x++) owned[x] = 1;
      for (x = 0; x <= mw; x++) {
        var stray = x < mw && !owned[x] && ca[x] === ca[x];
        if (stray && s0 < 0) s0 = x;
        else if (!stray && s0 >= 0) { geo.solids.push([s0, row.y0 + gt, x, row.y1 - gb]); s0 = -1; }
      }
      /* match the planner's cells by overlap */
      for (i = 0; i < gcells.length; i++) {
        cur = gcells[i];
        var pick = null, ov = 0, pc;
        for (j = 0; j < row.cells.length; j++) { pc = row.cells[j]; var o2 = Math.min(pc.x1, cur.x1) - Math.max(pc.x0, cur.x0); if (o2 > ov && !pc.taken) { ov = o2; pick = pc; } }
        if (!pick || !pick.cand) { geo.solids.push([cur.e0 + (cur.nl ? o.g / 2 : 0), row.y0 + gt, cur.e1 + 1 - (cur.nr ? o.g / 2 : 0), row.y1 - gb]); continue; }
        pick.taken = true;
        var e0 = cur.e0, n = cur.e1 - e0 + 1, T = new Float32Array(n), B = new Float32Array(n), full, mid;
        for (j = 0; j < n; j++) {
          x = e0 + j; full = cb[x] - ct[x];
          T[j] = ca[x] === ca[x] ? Math.min(ca[x], ct[x] + IN * full) : ct[x] + IN * full;
          B[j] = cbm[x] === cbm[x] ? Math.max(cbm[x], cb[x] - IN * full) : cb[x] - IN * full;
        }
        for (j = 1; j < n; j++) { if (T[j - 1] + K < T[j]) T[j] = T[j - 1] + K; if (B[j - 1] - K > B[j]) B[j] = B[j - 1] - K; }
        for (j = n - 2; j >= 0; j--) { if (T[j + 1] + K < T[j]) T[j] = T[j + 1] + K; if (B[j + 1] - K > B[j]) B[j] = B[j + 1] - K; }
        var hSum = 0, hN = 0;
        for (j = 0; j < n; j++) {
          x = e0 + j; full = cb[x] - ct[x];
          if (T[j] < ct[x]) T[j] = ct[x];
          if (B[j] > cb[x]) B[j] = cb[x];
          if (B[j] - T[j] < 0.22 * full) { mid = (T[j] + B[j]) / 2; T[j] = mid - 0.11 * full; B[j] = mid + 0.11 * full; }
          if (x >= cur.x0 && x <= cur.x1) { hSum += B[j] - T[j]; hN++; }
        }
        var Hm = hN ? hSum / hN : 1, NV = clamp(Math.round(Hm) + 1, 3, 600), L = new Float32Array(NV), Rr = new Float32Array(NV), any = false, cvr = new Float32Array(n), q, v, xl, xr, yy;
        for (q = 0; q < NV; q++) {
          v = q / (NV - 1); xl = -1; xr = -1;
          for (j = 0; j < n; j++) {
            yy = T[j] + v * (B[j] - T[j]);
            yy = Math.min(Math.max(yy, T[j] + 1.3), Math.max(T[j] + 1.3, B[j] - 1.3));
            cvr[j] = cov(e0 + j, yy);
            if (cvr[j] >= 128) { if (xl < 0) xl = j; xr = j; }
          }
          if (xl < 0) { L[q] = NaN; Rr[q] = NaN; continue; }
          any = true;
          L[q] = e0 + xl + 1 - (cvr[xl] + (xl > 0 ? cvr[xl - 1] : 0)) / 255;
          Rr[q] = e0 + xr + (cvr[xr] + (xr < n - 1 ? cvr[xr + 1] : 0)) / 255;
        }
        if (!any) { geo.solids.push([cur.e0, row.y0 + gt, cur.e1 + 1, row.y1 - gb]); continue; }
        fillGaps(L); fillGaps(Rr); soften(L); soften(Rr);
        var maxW = 0, Wm = 0, lmin = cur.nl ? e0 + o.g / 2 : -1e9, rmax = cur.nr ? cur.e1 + 1 - o.g / 2 : 1e9;
        for (q = 0; q < NV; q++) { L[q] = Math.max(lmin, L[q] - 0.7); Rr[q] = Math.min(rmax, Rr[q] + 0.7); if (Rr[q] - L[q] > maxW) maxW = Rr[q] - L[q]; }
        for (q = 0; q < NV; q++) {
          if (Rr[q] - L[q] < 0.3 * maxW) { mid = (L[q] + Rr[q]) / 2; L[q] = mid - 0.15 * maxW; Rr[q] = mid + 0.15 * maxW; }
          Wm += Rr[q] - L[q];
        }
        Wm /= NV;
        /* push the outline edges out a touch: the exact outline cuts them later, which keeps that edge crisp */
        for (j = 0; j < n; j++) { x = e0 + j; if (T[j] > ct[x] + 0.05) T[j] = Math.max(ct[x], T[j] - 0.7); if (B[j] < cb[x] - 0.05) B[j] = Math.min(cb[x], B[j] + 0.7); }
        geo.cells.push({ e0: e0, n: n, T: T, B: B, L: L, R: Rr, NV: NV, Wm: Wm, Hm: Hm, cand: pick.cand, script: row.script });
      }
      for (j = 0; j < row.cells.length; j++) row.cells[j].taken = false;
    }
    return geo;
  }
  function fillGaps(a) {
    var n = a.length, i, last = NaN;
    for (i = 0; i < n; i++) { if (a[i] === a[i]) last = a[i]; else if (last === last) a[i] = last; }
    last = NaN;
    for (i = n - 1; i >= 0; i--) { if (a[i] === a[i]) last = a[i]; else if (last === last) a[i] = last; }
  }
  function soften(a) {
    var n = a.length, k, i, p, c;
    for (k = 0; k < 2; k++) { p = a[0]; for (i = 1; i < n - 1; i++) { c = a[i]; a[i] = (p + 2 * c + a[i + 1]) / 4; p = c; } }
  }

  /* ---------- Layout: the mask, the plan and the envelopes for one spec (kept, so colours and size changes are free) ---------- */
  var lastKey = '', lastLay = null;
  function fontsOf(spec) {
    /* any family in the font library: the faces above keep their tuned weight, any other is drawn in its boldest cut */
    var a = W.face(spec.font, FACES, 'Anton', 'heavy'), b = W.face(spec.script, SCRIPTS, 'Pacifico', 'bold');
    var fam = a.family, scr = b.family;
    return {
      fam: fam, scr: scr, wt: a.w, swt: b.w,
      caps: function (px) { return W.css(px, fam, a.w, false, a.kind); },
      script: function (px) { return W.css(px, scr, b.w, false, b.kind === 'sans' ? 'sans' : 'script'); }
    };
  }
  function layout(spec, shape, insetD, gD, F) {
    var key = [shape.key, insetD.toFixed(4), gD.toFixed(4), spec.text, spec.upper, spec.order, F.fam + F.wt, spec.mix ? F.scr + F.swt : '', spec.rhythm, spec.seed].join('|');
    if (key === lastKey && lastLay) return lastLay;
    var M = buildMask(shape, insetD), tk = tokens(spec, F), R = RHYTHM[spec.rhythm] || RHYTHM.mixed;
    if (spec.order === 'fit' && tk.n > 1 && M.area > 0) fitOrder(M, tk);
    var g = gD * M.kP, seed = Math.round(spec.seed) || 1;
    var plan = makePlan(M, tk, { gx: g, gy: g, rhythm: spec.rhythm, mix: !!spec.mix, par: seed & 1, seed: seed });
    var geo = buildGeometry(M, plan, { g: g, wave: !!R.wave, seed: seed });
    lastKey = key; lastLay = { M: M, tk: tk, plan: plan, geo: geo, g: g };
    return lastLay;
  }

  /* ---------- Drawing ---------- */
  function put(sx, str, css, b, x, y, w, h, A, D) {
    var f = h / Math.max(1e-3, A + D), kx = w / Math.max(1e-3, b.w * f);
    sx.font = css(100 * f);
    sx.setTransform(kx, 0, 0, 1, x + b.l * f * kx, y + A * f);
    sx.fillText(str, 0, 0);
  }
  /* the words of one cell, flat, filling a SW x SH bitmap edge to edge */
  function paintCell(sx, cell, SW, SH, tk, F, gxS, gyS) {
    var items = cell.cand.items, nat = [], tot = 0, A = 0, D = 0, i, j, it, b, hs, sum, s, x, w;
    for (i = 0; i < items.length; i++) { it = items[i]; if (it.t === 'w') { b = tk.box[it.i]; if (b.A > A) A = b.A; if (b.D > D) D = b.D; } }
    for (i = 0; i < items.length; i++) {
      it = items[i];
      if (it.t === 'w') { b = tk.box[it.i]; nat.push(b.w * SH / (A + D)); }
      else if (it.t === 'p') { b = tk.phraseBox(it.p, it.k); nat.push(b.w * SH / Math.max(1, b.A + b.D)); }
      else { hs = (SH - (it.m - 1) * gyS) / it.m; sum = 0; for (j = 0; j < it.m; j++) { b = tk.box[it.list[j]]; sum += b.w * hs / (b.A + b.D); } nat.push(sum / it.m); }
      tot += nat[i];
    }
    gxS = Math.min(gxS, SW * 0.5 / Math.max(1, items.length - 1));
    s = (SW - (items.length - 1) * gxS) / Math.max(1e-3, tot); x = 0;
    sx.fillStyle = '#000'; sx.textAlign = 'left'; sx.textBaseline = 'alphabetic';
    for (i = 0; i < items.length; i++) {
      it = items[i]; w = nat[i] * s;
      if (it.t === 'w') put(sx, tk.caps[it.i], F.caps, tk.box[it.i], x, 0, w, SH, A, D);
      else if (it.t === 'p') { b = tk.phraseBox(it.p, it.k); put(sx, tk.phraseStr(it.p, it.k), F.script, b, x, 0, w, SH, b.A, b.D); }
      else { hs = (SH - (it.m - 1) * gyS) / it.m; for (j = 0; j < it.m; j++) { b = tk.box[it.list[j]]; put(sx, tk.caps[it.list[j]], F.caps, b, x, j * (hs + gyS), w, hs, b.A, b.D); } }
      x += w + gxS;
    }
    sx.setTransform(1, 0, 0, 1, 0, 0);
  }
  /* map a flat cell bitmap through its envelope into the picture's alpha */
  function warp(out, cw, ch, c, src, SW, SH, kp, offX, offY) {
    var T = c.T, B = c.B, L = c.L, R = c.R, n = c.n, NV = c.NV, e0 = c.e0, q, lmin = 1e9, rmax = -1e9;
    for (q = 0; q < NV; q++) { if (L[q] < lmin) lmin = L[q]; if (R[q] > rmax) rmax = R[q]; }
    var X0 = Math.max(0, Math.floor(lmin * kp + offX) - 1), X1 = Math.min(cw - 1, Math.ceil(rmax * kp + offX) + 1), X, Y, xp, fi, i0, i1, fr, t, b, hgt, Y0, Y1, yp, v, vv, j0, j1, f2, Lv, Rv, u, sx, sy, ix, iy, fx, fy, a00, a10, a01, a11, val, o, p;
    for (X = X0; X <= X1; X++) {
      xp = (X + 0.5 - offX) / kp;
      fi = xp - 0.5 - e0; if (fi < 0) fi = 0; if (fi > n - 1) fi = n - 1;
      i0 = fi | 0; i1 = i0 < n - 1 ? i0 + 1 : i0; fr = fi - i0;
      t = T[i0] + (T[i1] - T[i0]) * fr; b = B[i0] + (B[i1] - B[i0]) * fr; hgt = b - t;
      if (hgt < 0.05) continue;
      Y0 = Math.max(0, Math.floor(t * kp + offY) - 1); Y1 = Math.min(ch - 1, Math.ceil(b * kp + offY) + 1);
      for (Y = Y0; Y <= Y1; Y++) {
        yp = (Y + 0.5 - offY) / kp; v = (yp - t) / hgt;
        vv = v < 0 ? 0 : v > 1 ? 1 : v; vv *= NV - 1; j0 = vv | 0; j1 = j0 < NV - 1 ? j0 + 1 : j0; f2 = vv - j0;
        Lv = L[j0] + (L[j1] - L[j0]) * f2; Rv = R[j0] + (R[j1] - R[j0]) * f2;
        u = (xp - Lv) / (Rv - Lv);
        sx = u * SW - 0.5; sy = v * SH - 0.5;
        if (sx <= -1 || sy <= -1 || sx >= SW || sy >= SH) continue;
        ix = Math.floor(sx); iy = Math.floor(sy); fx = sx - ix; fy = sy - iy;
        p = (iy * SW + ix) * 4 + 3;
        a00 = ix >= 0 && iy >= 0 ? src[p] : 0;
        a10 = ix < SW - 1 && iy >= 0 ? src[p + 4] : 0;
        a01 = ix >= 0 && iy < SH - 1 ? src[p + SW * 4] : 0;
        a11 = ix < SW - 1 && iy < SH - 1 ? src[p + SW * 4 + 4] : 0;
        val = (a00 + (a10 - a00) * fx) * (1 - fy) + (a01 + (a11 - a01) * fx) * fy;
        o = Y * cw + X;
        if (val > out[o]) out[o] = val;
      }
    }
  }
  function partsDraw(x, shape, under, colour, kO, ox, oy) {
    shape.parts.forEach(function (p) {
      if (p.under !== under) return;
      x.beginPath(); trace(x, p.cmds, kO, ox, oy);
      if (p.w) { x.lineWidth = p.w * kO; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = colour; x.stroke(); }
      else { x.fillStyle = colour; x.fill(); }
    });
  }
  function draw(spec, env, F) {
    var size = env.size, shape = shapeOf(spec), fillLook = spec.look === 'fill', m = spec.bgOn ? 0.085 : 0.03;
    var U = (1 - 2 * m) / Math.max(shape.fb.w, shape.fb.h), kO = U * size;
    var cw = Math.max(8, Math.round(shape.fb.w * kO + 2 * m * size)), ch = Math.max(8, Math.round(shape.fb.h * kO + 2 * m * size));
    var ox = m * size - shape.fb.x0 * kO, oy = m * size - shape.fb.y0 * kO;
    var g = 0.0025 + 0.02 * clamp(spec.gap, 0, 100) / 100, lw = 0.0075, ring = 0.015;
    var inset = fillLook ? (spec.outline ? ring + lw + Math.max(g, 0.008) : Math.max(1.5 * g, 0.013)) : (spec.outline ? lw / 2 + Math.max(g, 0.006) : 0);
    var lay = layout(spec, shape, inset / U, g / U, F), M = lay.M, geo = lay.geo, tk = lay.tk;
    var kp = kO / M.kP, offX = ox + shape.sb.x0 * kO - MPAD * kp, offY = oy + shape.sb.y0 * kO - MPAD * kp;
    var cv = W.canvas(cw, ch), x = cv.getContext('2d'), ink = W.hex(spec.ink) || '#111111', i;
    cw = cv.width; ch = cv.height;
    var R = shape.rule || 'nonzero';
    function outline(c) { c.beginPath(); trace(c, shape.cmds, kO, ox, oy); }

    /* the words: every cell drawn flat, then bent into place */
    var words = W.canvas(cw, ch), wx = words.getContext('2d'), al = new Uint8ClampedArray(cw * ch), os = env.fast ? 1 : size <= 1400 ? 2 : 1.5;
    for (i = 0; i < geo.cells.length; i++) {
      var c = geo.cells[i], SW = Math.round(clamp(c.Wm * kp * os, 4, 4096)), SH = Math.round(clamp(c.Hm * kp * os, 4, 4096));
      var sc = W.canvas(SW, SH), sx = sc.getContext('2d', { willReadFrequently: true });
      paintCell(sx, c, sc.width, sc.height, tk, F, (lay.g + 0.12 * c.Hm) * kp * os * (sc.width / Math.max(1, c.Wm * kp * os)), lay.g * kp * os);
      warp(al, cw, ch, c, sx.getImageData(0, 0, sc.width, sc.height).data, sc.width, sc.height, kp, offX, offY);
    }
    var img = wx.createImageData(cw, ch), d = img.data, rgb = W.rgb(ink), n = cw * ch, p;
    for (i = 0, p = 0; i < n; i++, p += 4) { if (al[i]) { d[p] = rgb[0]; d[p + 1] = rgb[1]; d[p + 2] = rgb[2]; d[p + 3] = al[i]; } }
    wx.putImageData(img, 0, 0);
    if (!fillLook) {
      /* in "words make the shape", a tip too small for a word is filled in, so the outline stays whole */
      wx.fillStyle = ink;
      geo.solids.forEach(function (s) { wx.fillRect(s[0] * kp + offX, s[1] * kp + offY, (s[2] - s[0]) * kp, (s[3] - s[1]) * kp); });
      if (!tk.n) { wx.globalAlpha = 0.16; outline(wx); wx.fill(R); wx.globalAlpha = 1; }
    }
    wx.globalCompositeOperation = 'destination-in'; outline(wx); wx.fillStyle = '#000'; wx.fill(R);
    if (inset > 0) { wx.globalCompositeOperation = 'destination-out'; wx.lineWidth = 2 * inset * size; wx.lineJoin = 'round'; wx.stroke(); }

    /* the picture */
    if (spec.bgOn) { x.fillStyle = W.hex(spec.bg) || '#FFFFFF'; x.fillRect(0, 0, cw, ch); }
    var accent = W.hex(spec.accent) || '#888888';
    partsDraw(x, shape, true, accent, kO, ox, oy);
    if (fillLook) { outline(x); x.fillStyle = W.hex(spec.fill) || '#E5484D'; x.fill(R); }
    x.drawImage(words, 0, 0);
    if (spec.outline) {
      if (fillLook) {
        var rc = W.canvas(cw, ch), rx = rc.getContext('2d'), r2 = W.canvas(cw, ch), r2x = r2.getContext('2d');
        outline(rx); rx.fillStyle = ink; rx.fill(R); rx.globalCompositeOperation = 'destination-out'; rx.lineJoin = 'round'; rx.lineWidth = 2 * ring * size; rx.stroke();
        outline(r2x); r2x.fill(R); r2x.globalCompositeOperation = 'destination-out'; r2x.lineJoin = 'round'; r2x.lineWidth = 2 * (ring + lw) * size; r2x.stroke();
        rx.drawImage(r2, 0, 0);
        x.drawImage(rc, 0, 0);
      } else { outline(x); x.lineWidth = lw * size; x.lineJoin = 'round'; x.strokeStyle = ink; x.stroke(); }
    }
    partsDraw(x, shape, false, accent, kO, ox, oy);
    return cv;
  }

  /* ---------- Looks for presets and Shuffle ---------- */
  var FILLS = [
    ['#E5484D', '#FFF6EC', '#8C2F39', '#FFF1E6'], ['#1F5FBF', '#FFFFFF', '#CFE0F7', '#EAF2FD'], ['#0F766E', '#ECFDF5', '#134E4A', '#E6F6F3'],
    ['#7C3AED', '#F5F0FF', '#4C1D95', '#F1EAFE'], ['#111827', '#FDE047', '#F59E0B', '#FEF9C3'], ['#F5B700', '#2A2103', '#57534E', '#FFF8DC'],
    ['#E0399A', '#FFFFFF', '#9CA3AF', '#FDE7F3'], ['#1E7A46', '#F4FBEF', '#7A4A21', '#EEF7E9'], ['#C2410C', '#FFF7ED', '#7C2D12', '#FFEDD5'],
    ['#0369A1', '#F0F9FF', '#0C4A6E', '#E0F2FE'], ['#6B3F2A', '#FBEBD3', '#3F2518', '#F6EBDD'], ['#BE123C', '#FFF1F2', '#881337', '#FFE4E6']
  ];
  var INKS = [
    ['#1B1B1F', '#E2B77A', '#FFFFFF'], ['#FFFFFF', '#F8C537', '#2F6DB5'], ['#0F172A', '#64748B', '#F8FAFC'], ['#F8C537', '#F59E0B', '#101B3A'],
    ['#7C2D12', '#C2410C', '#FFEDD5'], ['#FFF6EC', '#FCA5A5', '#B91C1C'], ['#14532D', '#7A4A21', '#ECFCCB'], ['#FDF2F8', '#F9A8D4', '#831843']
  ];
  function pick(list, rnd) { return list[Math.floor(rnd() * list.length) % list.length]; }

  W.define({
    id: 'shapefit',
    defaults: {
      text: 'BE KIND WORK HARD STAY HUMBLE DREAM BIG LAUGH OFTEN AND NEVER STOP LEARNING', seed: 7, upper: true, order: 'typed',
      source: 'ready', shape: 'heart', shapePath: '', shapeRule: 'nonzero', shapeName: '', family: 'polygon', sides: 6, round: 20, star: 0, turn: 0, stretch: 0, bumps: 4, wobble: 55, blobSeed: 3, drawn: [],
      font: 'Anton', mix: false, script: 'Pacifico', rhythm: 'mixed', gap: 30,
      look: 'fill', outline: false, ink: '#FFF6EC', fill: '#E5484D', accent: '#8C2F39', bgOn: false, bg: '#FFF1E6'
    },
    controls: function (spec) {
      var s = spec || {}, src = s.source, made = src === 'make', poly = made && s.family !== 'blob', blob = made && s.family === 'blob';
      var hasPart = (src === 'ready' || !src) && (READY_IDS[s.shape] || !s.shapePath) ? !!((READY_IDS[s.shape] || READY[0])[3]) : false;
      return [
        { id: 'text', type: 'text', label: 'Words', group: 'Words', rows: 3, max: 600, placeholder: 'Type the words to fit in the shape', help: 'A few words are repeated to fill the shape. Many words are drawn smaller.' },
        { id: 'upper', type: 'toggle', label: 'Capital letters', group: 'Words' },
        { id: 'order', type: 'select', label: 'Word order', group: 'Words', options: [['typed', 'As typed'], ['fit', 'Longest in widest rows']] },
        { id: 'shape', type: 'custom', label: 'Shape', group: 'Shape', help: 'Every shape in JustEdit: drawn outlines, Elements shapes, photo frames, generated shapes and icons. Or make or draw your own.', mount: mountShapes },
        poly && { id: 'sides', type: 'range', label: 'Sides', group: 'Shape', min: 3, max: 12, step: 1 },
        poly && { id: 'round', type: 'range', label: 'Round corners', group: 'Shape', min: 0, max: 100, step: 1, unit: '%' },
        poly && { id: 'star', type: 'range', label: 'Star points', group: 'Shape', min: 0, max: 100, step: 1, unit: '%', help: 'Pulls the sides in to make a star. Very thin points are eased back so words still fit.' },
        poly && { id: 'turn', type: 'range', label: 'Turn', group: 'Shape', min: -180, max: 180, step: 1, unit: '°' },
        poly && { id: 'stretch', type: 'range', label: 'Wide or tall', group: 'Shape', min: -100, max: 100, step: 1 },
        blob && { id: 'bumps', type: 'range', label: 'Bumps', group: 'Shape', min: 2, max: 9, step: 1 },
        blob && { id: 'wobble', type: 'range', label: 'How wobbly', group: 'Shape', min: 0, max: 100, step: 1, unit: '%' },
        blob && { id: 'blobSeed', type: 'seed', label: 'Another blob', group: 'Shape' },
        src === 'draw' && { id: 'drawn', type: 'custom', label: 'Your shape', group: 'Shape', help: 'Draw one closed outline with a mouse, finger or pen. It is tidied for you.', mount: mountPad },
        { id: 'font', type: 'font', label: 'Lettering', group: 'Letters', options: Object.keys(FACES), help: 'Any font works. Tall, narrow letters fill a shape best.' },
        { id: 'mix', type: 'toggle', label: 'Mix in a script', group: 'Letters', help: 'Every other row is drawn in a flowing script.' },
        s.mix && { id: 'script', type: 'font', label: 'Script font', group: 'Letters', options: Object.keys(SCRIPTS) },
        { id: 'rhythm', type: 'select', label: 'Row heights', group: 'Letters', options: [['even', 'Even'], ['mixed', 'Big and small'], ['bricks', 'Stacked bricks'], ['wavy', 'Wavy rows']] },
        { id: 'gap', type: 'range', label: 'Gap between words', group: 'Letters', min: 0, max: 100, step: 1, unit: '%' },
        { id: 'look', type: 'select', label: 'Look', group: 'Look', options: [['ink', 'Words make the shape'], ['fill', 'Light words on a filled shape']] },
        { id: 'outline', type: 'toggle', label: 'Outline the shape', group: 'Look' },
        { id: 'ink', type: 'color', label: 'Words', group: 'Colours' },
        s.look !== 'ink' && { id: 'fill', type: 'color', label: 'Shape', group: 'Colours' },
        hasPart && { id: 'accent', type: 'color', label: 'Extra part', group: 'Colours', help: 'The stick, rim, handle or string.' },
        { id: 'bgOn', type: 'toggle', label: 'Backdrop', group: 'Backdrop' },
        s.bgOn && { id: 'bg', type: 'color', label: 'Backdrop colour', group: 'Backdrop' },
        { id: 'seed', type: 'seed', label: 'Layout', group: 'Look' }
      ];
    },
    presets: [
      { id: 'heart', name: 'Red heart', spec: {} },
      { id: 'lolly', name: 'Ice lolly', spec: { shape: 'lolly', look: 'ink', rhythm: 'bricks', ink: '#1B1B1F', accent: '#E2B77A', bgOn: true, bg: '#FFFFFF', gap: 22, seed: 4 } },
      { id: 'glass', name: 'Milk glass', spec: { shape: 'glass', font: 'Oswald', mix: true, rhythm: 'wavy', fill: '#1F5FBF', ink: '#FFFFFF', accent: '#CFE0F7', seed: 3 } },
      { id: 'mountain', name: 'Mountain peak', spec: { shape: 'mountain', look: 'ink', font: 'League Gothic', rhythm: 'mixed', ink: '#FFFFFF', bgOn: true, bg: '#2F6DB5', gap: 24, seed: 5 } },
      { id: 'bubble', name: 'Speech bubble', spec: { shape: 'bubble', fill: '#111827', ink: '#FDE047', font: 'Bebas Neue', seed: 2 } },
      { id: 'mug', name: 'Coffee mug', spec: { shape: 'mug', fill: '#6B3F2A', ink: '#FBEBD3', accent: '#6B3F2A', mix: true, script: 'Lobster', bgOn: true, bg: '#F6EBDD', seed: 6 } },
      { id: 'bulb', name: 'Bright idea', spec: { shape: 'bulb', fill: '#F5B700', ink: '#2A2103', accent: '#57534E', font: 'Fjalla One', seed: 9 } },
      { id: 'tree', name: 'Festive tree', spec: { shape: 'tree', fill: '#1E7A46', ink: '#F4FBEF', accent: '#7A4A21', font: 'Bebas Neue', order: 'fit', seed: 3 } },
      { id: 'balloon', name: 'Party balloon', spec: { shape: 'balloon', fill: '#E0399A', ink: '#FFFFFF', accent: '#9CA3AF', font: 'Loudline', seed: 8 } },
      { id: 'star', name: 'Gold star', spec: { shape: 'star', look: 'ink', ink: '#F8C537', bgOn: true, bg: '#101B3A', order: 'fit', seed: 2 } },
      { id: 'shirt', name: 'Team shirt', spec: { shape: 'shirt', fill: '#0F766E', ink: '#ECFDF5', font: 'Oswald', rhythm: 'bricks', seed: 5 } },
      { id: 'cloud', name: 'Blue cloud', spec: { shape: 'cloud', fill: '#0369A1', ink: '#F0F9FF', font: 'Polestack', seed: 4 } },
      { id: 'badge', name: 'Hexagon badge', spec: { source: 'make', family: 'polygon', sides: 6, round: 24, look: 'ink', outline: true, ink: '#0F172A', bgOn: true, bg: '#F8FAFC', font: 'League Gothic', seed: 6 } },
      { id: 'pebble', name: 'Soft pebble', spec: { source: 'make', family: 'blob', bumps: 3, wobble: 60, blobSeed: 8, fill: '#7C3AED', ink: '#F5F0FF', rhythm: 'wavy', seed: 2 } },
      { id: 'apple', name: 'Teacher apple', spec: { shape: 'apple', fill: '#BE123C', ink: '#FFF1F2', accent: '#3F6212', seed: 11 } },
      { id: 'house', name: 'Happy home', spec: { shape: 'house', look: 'ink', ink: '#7C2D12', accent: '#C2410C', bgOn: true, bg: '#FFEDD5', font: 'Fjalla One', seed: 3 } },
      { id: 'shield', name: 'Club shield', spec: { shape: 'shield', fill: '#0F172A', ink: '#F8FAFC', outline: true, font: 'League Gothic', seed: 7 } },
      { id: 'bottle', name: 'Green bottle', spec: { shape: 'bottle', fill: '#166534', ink: '#F0FDF4', accent: '#A16207', font: 'Oswald', seed: 2 } },
      { id: 'crown', name: 'Gold crown', spec: { shape: 'crown', fill: '#B45309', ink: '#FFFBEB', accent: '#78350F', seed: 5 } },
      { id: 'drop', name: 'Water drop', spec: { shape: 'drop', fill: '#0E7490', ink: '#ECFEFF', mix: true, script: 'Kaushan Script', seed: 4 } },
      { id: 'pin', name: 'Map pin', spec: { shape: 'pin', fill: '#DC2626', ink: '#FFFFFF', order: 'fit', seed: 6 } },
      { id: 'circle', name: 'Round stamp', spec: { shape: 'circle', look: 'ink', outline: true, ink: '#1E3A8A', bgOn: true, bg: '#EFF6FF', font: 'Bebas Neue', seed: 8 } }
    ],
    randomise: function (spec, rnd) {
      var out = { seed: 1 + Math.floor(rnd() * 99998) }, fillLook = rnd() < 0.62, pal;
      if (spec.source === 'make') {
        if (rnd() < 0.5) { out.family = 'polygon'; out.sides = 3 + Math.floor(rnd() * 8); out.round = Math.round(rnd() * 60); out.star = rnd() < 0.4 ? Math.round(30 + rnd() * 50) : 0; out.turn = 0; out.stretch = Math.round((rnd() - 0.5) * 60); }
        else { out.family = 'blob'; out.bumps = 2 + Math.floor(rnd() * 5); out.wobble = Math.round(30 + rnd() * 55); out.blobSeed = 1 + Math.floor(rnd() * 9998); }
      } else if (spec.source !== 'draw' && !(spec.shapePath && !READY_IDS[spec.shape])) { out.shape = pick(READY, rnd)[0]; out.shapePath = ''; }   /* a shape picked from the library stays */
      out.font = pick(Object.keys(FACES), rnd);
      out.mix = rnd() < 0.25; out.script = pick(Object.keys(SCRIPTS), rnd);
      out.rhythm = pick(['mixed', 'mixed', 'bricks', 'wavy', 'even'], rnd);
      out.order = rnd() < 0.3 ? 'fit' : 'typed';
      out.gap = Math.round(18 + rnd() * 30);
      out.outline = rnd() < 0.2;
      if (fillLook) { pal = pick(FILLS, rnd); out.look = 'fill'; out.fill = pal[0]; out.ink = pal[1]; out.accent = pal[2]; out.bg = pal[3]; out.bgOn = rnd() < 0.4; }
      else { pal = pick(INKS, rnd); out.look = 'ink'; out.ink = pal[0]; out.accent = pal[1]; out.bg = pal[2]; out.bgOn = true; }
      return out;
    },
    render: function (spec, env) {
      var F = fontsOf(spec), jobs = [W.font(F.fam, F.wt)];
      if (spec.mix) jobs.push(W.font(F.scr, F.swt));
      return Promise.all(jobs).then(function () { return draw(spec, env, F); });
    },
    /* for tests and the lab page */
    tools: { dbg: function () { return lastLay; }, fixDrawing: fixDrawing, stats: stats, polyCmds: polyCmds, blobCmds: blobCmds, shapeOf: shapeOf, shapes: READY.map(function (r) { return r[0]; }),
      library: library, pathCmds: pathCmds, encode: encode, pickPatch: pickPatch }
  });
})();

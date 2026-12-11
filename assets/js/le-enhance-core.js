/* JustEdit photo enhancer: looking at a photo and fixing its light (no AI model, no DOM).  self.LEEnhanceCore / module.exports
 *
 * Runs in a page, in a worker (le-enhance-worker.js) and in Node (tests). Pictures are { data: RGBA bytes, width, height }.
 *
 *   analyse(pic)                 -> report (below). Give it the photo at its own size: noise and sharpness are measured there.
 *   light(pic, report, k)        -> pic, changed in place. k: 0..1
 *   align(points)                -> { a, b, c, d, e, f, size }   photo -> 512 px face picture (canvas setTransform order)
 *   invert(m)                    -> the way back
 *
 * report: {
 *   tone:   { p1, p5, p50, p95, p99 }   brightness, 0..1
 *   tint:   { r, g, b, amount }         gains that remove a colour cast; amount 0..1
 *   chroma                              how colourful, 0..1
 *   noise                               grain, in 0..255 steps
 *   scale                               the size at which the photo is really sharp: 1, 0.5 (soft) or 0.35 (blurry)
 *   block                               how visible JPEG blocks are: 1 = not at all
 *   found:  [{ id, label }]             what to tell the person, worst first
 *   suggest: { light, clean, size }     starting strengths (0..100) and size (1 | 2 | 4)
 * }
 */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.LEEnhanceCore = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* ---------- small helpers ---------- */
  /* Brightness (0..1) at about `side` pixels on the long edge, each value the average of the pixels it covers. */
  function small(pic, side) {
    var W = pic.width, H = pic.height, k = Math.min(1, side / Math.max(W, H)), w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
    var out = new Float32Array(w * h * 3), d = pic.data;
    for (var y = 0; y < h; y++) {
      var y0 = Math.floor(y * H / h), y1 = Math.max(y0 + 1, Math.floor((y + 1) * H / h)), sy = Math.max(1, Math.floor((y1 - y0) / 3));
      for (var x = 0; x < w; x++) {
        var x0 = Math.floor(x * W / w), x1 = Math.max(x0 + 1, Math.floor((x + 1) * W / w)), sx = Math.max(1, Math.floor((x1 - x0) / 3));
        var r = 0, g = 0, b = 0, n = 0;
        for (var yy = y0; yy < y1; yy += sy) for (var xx = x0; xx < x1; xx += sx) {
          var p = (yy * W + xx) * 4, a = d[p + 3] / 255;   /* see-through parts count as white */
          r += d[p] * a + 255 * (1 - a); g += d[p + 1] * a + 255 * (1 - a); b += d[p + 2] * a + 255 * (1 - a); n++;
        }
        var o = (y * w + x) * 3;
        out[o] = r / n / 255; out[o + 1] = g / n / 255; out[o + 2] = b / n / 255;
      }
    }
    return { rgb: out, w: w, h: h };
  }
  function luma(r, g, b) { return 0.299 * r + 0.587 * g + 0.114 * b; }
  function boxBlur(src, w, h, r) {   /* mean over (2r+1) x (2r+1), edges repeat */
    var tmp = new Float32Array(w * h), out = new Float32Array(w * h), x, y, s, i, n = 2 * r + 1;
    for (y = 0; y < h; y++) {
      s = 0;
      for (i = -r; i <= r; i++) s += src[y * w + clamp(i, 0, w - 1)];
      for (x = 0; x < w; x++) { tmp[y * w + x] = s / n; s += src[y * w + clamp(x + r + 1, 0, w - 1)] - src[y * w + clamp(x - r, 0, w - 1)]; }
    }
    for (x = 0; x < w; x++) {
      s = 0;
      for (i = -r; i <= r; i++) s += tmp[clamp(i, 0, h - 1) * w + x];
      for (y = 0; y < h; y++) { out[y * w + x] = s / n; s += tmp[clamp(y + r + 1, 0, h - 1) * w + x] - tmp[clamp(y - r, 0, h - 1) * w + x]; }
    }
    return out;
  }

  /* ---------- grain and sharpness, at the photo's own pixels ---------- */
  /* A few square patches spread over the photo, as brightness 0..255. */
  function patches(pic, side, across) {
    var W = pic.width, H = pic.height, s = Math.min(side, W, H), out = [], d = pic.data;
    if (s < 32) return out;
    for (var j = 0; j < across; j++) for (var i = 0; i < across; i++) {
      var x0 = Math.round((W - s) * (across === 1 ? 0.5 : i / (across - 1)) * 0.92 + (W - s) * 0.04), y0 = Math.round((H - s) * (across === 1 ? 0.5 : j / (across - 1)) * 0.92 + (H - s) * 0.04);
      var g = new Float32Array(s * s);
      for (var y = 0; y < s; y++) for (var x = 0; x < s; x++) { var p = ((y0 + y) * W + x0 + x) * 4; g[y * s + x] = luma(d[p], d[p + 1], d[p + 2]); }
      out.push({ g: g, s: s, x: x0, y: y0 });
    }
    return out;
  }
  function half(g, s) {   /* half size, averaged 2 x 2 */
    var t = s >> 1, out = new Float32Array(t * t);
    for (var y = 0; y < t; y++) for (var x = 0; x < t; x++) out[y * t + x] = (g[2 * y * s + 2 * x] + g[2 * y * s + 2 * x + 1] + g[(2 * y + 1) * s + 2 * x] + g[(2 * y + 1) * s + 2 * x + 1]) / 4;
    return { g: out, s: t };
  }
  /* The finest detail at one size: the picture minus a half-size copy of itself, as the variance in 8 x 8 blocks. */
  function fine(g, s) {
    var b = half(g, s), t = b.s, cells = [], N = 8;
    function up(x, y) {
      var fx = clamp((x + 0.5) / 2 - 0.5, 0, t - 1), fy = clamp((y + 0.5) / 2 - 0.5, 0, t - 1), ix = Math.min(t - 2, Math.floor(fx)), iy = Math.min(t - 2, Math.floor(fy));
      fx -= ix; fy -= iy;
      var q = iy * t + ix;
      return (b.g[q] * (1 - fx) + b.g[q + 1] * fx) * (1 - fy) + (b.g[q + t] * (1 - fx) + b.g[q + t + 1] * fx) * fy;
    }
    for (var by = 0; by + N <= s; by += N) for (var bx = 0; bx + N <= s; bx += N) {
      var v = 0, lo = 255, hi = 0;
      for (var y = by; y < by + N; y++) for (var x = bx; x < bx + N; x++) {
        var p = g[y * s + x], e = p - up(x, y);
        v += e * e; if (p < lo) lo = p; if (p > hi) hi = p;
      }
      cells.push({ v: v / (N * N), lo: lo, hi: hi });
    }
    return { cells: cells, half: b };
  }
  function quantile(a, q) { if (!a.length) return 0; var s = Float32Array.from(a).sort(); return s[clamp(Math.floor(q * (s.length - 1)), 0, s.length - 1)]; }
  function texture(pic) {
    var list = patches(pic, 192, 3), flat = [], L = [[], [], []];
    list.forEach(function (p) {
      var g = p.g, s = p.s;
      for (var lv = 0; lv < 3 && s >= 24; lv++) {
        var f = fine(g, s);
        /* blown-out and black blocks hold neither grain nor detail */
        f.cells.forEach(function (c) { if (c.hi > 8 && c.lo < 247) { L[lv].push(c.v); if (lv === 0) flat.push(c.v); } });
        g = f.half.g; s = f.half.s;
      }
    });
    /* Grain: the detail left in the calmest tenth of the photo. */
    var n2 = quantile(flat, 0.1), noise = Math.sqrt(Math.max(0, n2)) * 1.8;   /* 1.8: measured against known grain (the half-size copy holds part of it, and the calmest tenth reads low) */
    /* Detail at each size: the strong blocks (edges and texture), with the grain taken out. */
    var d = L.map(function (v, i) { return Math.sqrt(Math.max(0, quantile(v, 0.9) - n2 * Math.pow(0.28, i))); });
    var r0 = d[1] > 0.5 ? d[0] / d[1] : 1, r1 = d[2] > 0.5 ? d[1] / d[2] : 1;
    var scale = 1;
    /* grain looks like detail, so a grainy photo needs less of a drop to count as soft */
    if (r0 < (noise > 2.4 ? 0.6 : 0.45)) scale = r0 < 0.36 && r1 < 0.55 ? 0.35 : 0.5;
    return { noise: noise, r0: r0, r1: r1, scale: scale, detail: d };
  }
  /* JPEG blocks: how much bigger the steps on the 8-pixel grid are than the steps in between. Only a photo that still has its
     own pixels shows this, so a resized one reads as 1. */
  function blocks(pic) {
    var W = pic.width, H = pic.height, d = pic.data, on = 0, off = 0, n1 = 0, n2 = 0;
    if (W < 64 || H < 64) return 1;
    var stepY = Math.max(1, Math.floor(H / 160)), maxX = Math.min(W - 1, 1600);
    for (var y = 4; y < H; y += stepY) for (var x = 1; x < maxX; x++) {
      var p = (y * W + x) * 4, e = Math.abs(d[p + 1] - d[p - 3]);
      if (e > 24) continue;   /* a real edge */
      if (x % 8 === 0) { on += e; n1++; } else if (x % 8 === 4) { off += e; n2++; }
    }
    return n1 && n2 && off > 0 ? (on / n1 + 0.5) / (off / n2 + 0.5) : 1;   /* 0.5: in a plain, smooth photo hardly any step is no block */
  }

  /* ---------- the report ---------- */
  function analyse(pic) {
    var s = small(pic, 320), n = s.w * s.h, hist = new Uint32Array(256), i, chroma = 0, nr = 0, ng = 0, nb = 0, nn = 0;
    for (i = 0; i < n; i++) {
      var r = s.rgb[i * 3], g = s.rgb[i * 3 + 1], b = s.rgb[i * 3 + 2], l = luma(r, g, b), mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      hist[clamp(Math.round(l * 255), 0, 255)]++;
      chroma += mx - mn;
      /* nearly grey, neither black nor white: what should have no colour says what the light was */
      if (l > 0.15 && l < 0.94 && mx - mn < 0.22 * mx) { nr += r; ng += g; nb += b; nn++; }
    }
    chroma /= n;
    function p(q) { var t = q * n, c = 0; for (var k = 0; k < 256; k++) { c += hist[k]; if (c >= t) return k / 255; } return 1; }
    var tone = { p1: p(0.01), p5: p(0.05), p50: p(0.5), p95: p(0.95), p99: p(0.99) };
    var tint = { r: 1, g: 1, b: 1, amount: 0 };
    if (nn > n * 0.1 && chroma > 0.012) {   /* (a black and white photo has no tint to take out, even a sepia one keeps its look) */
      var m = (nr + ng + nb) / 3, share = clamp(nn / n / 0.3, 0, 1);
      var gr = m / nr, gg = m / ng, gb = m / nb, off = Math.max(Math.abs(gr - 1), Math.abs(gg - 1), Math.abs(gb - 1));
      /* about half of it: warm light is often wanted */
      tint.amount = clamp((off - 0.03) / 0.09, 0, 1) * share;
      tint.r = clamp(1 + (gr - 1) * 0.55, 0.9, 1.12); tint.g = clamp(1 + (gg - 1) * 0.55, 0.92, 1.08); tint.b = clamp(1 + (gb - 1) * 0.55, 0.9, 1.12);
    }
    var tx = texture(pic), block = blocks(pic), side = Math.max(pic.width, pic.height);
    var found = [], light = 35, clean = 45, size = 1;
    if (tone.p50 < 0.2) { found.push({ id: 'dark', label: 'Dark' }); light = 85; }
    else if (tone.p50 < 0.33 || tone.p99 < 0.72) { found.push({ id: 'dark', label: 'A little dark' }); light = 70; }
    if (tone.p50 >= 0.2 && chroma < 0.2 && tone.p95 - tone.p5 < 0.42) { found.push({ id: 'flat', label: 'Washed out' }); light = Math.max(light, 75); }
    if (tint.amount > 0.6) { found.push({ id: 'tint', label: 'Colour tint' }); light = Math.max(light, 60); }
    if (tx.scale <= 0.35) { found.push({ id: 'blurry', label: 'Blurry' }); clean = 100; }
    else if (tx.scale <= 0.5) { found.push({ id: 'soft', label: 'A little soft' }); clean = 90; }
    if (tx.noise > 6.5) { found.push({ id: 'noisy', label: 'Very grainy' }); clean = Math.max(clean, 95); }
    else if (tx.noise > 2.4) { found.push({ id: 'noisy', label: 'Grainy' }); clean = Math.max(clean, 80); }
    if (block > 1.75) { found.push({ id: 'blocks', label: 'Blocky from saving' }); clean = Math.max(clean, 85); }
    if (side < 900) { found.push({ id: 'small', label: 'Small photo' }); clean = Math.max(clean, 80); size = side < 450 ? 4 : 2; }
    return { width: pic.width, height: pic.height, tone: tone, tint: tint, chroma: chroma, noise: tx.noise, scale: tx.scale, block: block, texture: tx, found: found, suggest: { light: light, clean: clean, size: size } };
  }

  /* ---------- light and colour ---------- */
  /* The brightness of each part of the photo, following edges (a guided filter at a small size): v = a * brightness + b. */
  function baseOf(pic, gain) {
    var s = small(pic, 256), n = s.w * s.h, L = new Float32Array(n), LL = new Float32Array(n), i;
    for (i = 0; i < n; i++) { L[i] = Math.min(1, luma(s.rgb[i * 3] * gain[0], s.rgb[i * 3 + 1] * gain[1], s.rgb[i * 3 + 2] * gain[2])); LL[i] = L[i] * L[i]; }
    var r = Math.max(2, Math.round(Math.max(s.w, s.h) / 22)), m = boxBlur(L, s.w, s.h, r), mm = boxBlur(LL, s.w, s.h, r), a = new Float32Array(n), b = new Float32Array(n);
    for (i = 0; i < n; i++) { var v = Math.max(0, mm[i] - m[i] * m[i]); a[i] = v / (v + 0.012); b[i] = m[i] * (1 - a[i]); }
    return { a: boxBlur(a, s.w, s.h, r), b: boxBlur(b, s.w, s.h, r), w: s.w, h: s.h };
  }
  /* Where each brightness goes, as 1025 steps. */
  function curve(tone) {
    /* the darkest part goes most of the way to black in a washed-out photo, only a little in one with a full range */
    var wash = clamp((0.6 - (tone.p95 - tone.p5)) / 0.25, 0, 1), near = Math.min(tone.p1, 0.12) * 0.75;
    var lo = near + (Math.min(tone.p1, 0.36) * 0.8 - near) * wash, hi = Math.max(tone.p99, 0.46);
    hi = 1 - (1 - hi) * 0.86;   /* never all the way: fog, night and silhouettes keep some of their mood */
    var m = clamp((tone.p50 - lo) / (hi - lo), 0.02, 0.98), want = m;
    if (m < 0.42) want = m + (0.45 - m) * 0.66; else if (m > 0.7) want = m - (m - 0.7) * 0.4;
    var gamma = clamp(Math.log(want) / Math.log(m), 0.5, 1.5), flat = clamp((0.6 - (tone.p95 - tone.p5) / (hi - lo)) / 0.4, 0, 1) * 0.35;
    var out = new Float32Array(1026);
    for (var i = 0; i <= 1025; i++) {
      var x = clamp((i / 1024 - lo) / (hi - lo), 0, 1), y = Math.pow(x, gamma);
      y += (y * y * (3 - 2 * y) - y) * (0.12 + flat);   /* a little contrast, more for a flat photo */
      out[i] = y;
    }
    return out;
  }
  function light(pic, report, k) {
    k = clamp(k == null ? 1 : k, 0, 1);
    if (k <= 0) return pic;
    var t = report.tint, ta = t.amount, gr = 1 + (t.r - 1) * ta, gg = 1 + (t.g - 1) * ta, gb = 1 + (t.b - 1) * ta;
    var base = baseOf(pic, [gr, gg, gb]), lut = curve(report.tone), W = pic.width, H = pic.height, d = pic.data;
    var vib = report.chroma < 0.012 ? 0 : clamp((0.3 - report.chroma) / 0.3, 0, 1) * 0.3 + 0.05;   /* dull colours get more; black and white none */
    var bw = base.w, bh = base.h, A = base.a, B = base.b, x, y;
    var colX = new Int32Array(W), colF = new Float32Array(W);
    for (x = 0; x < W; x++) { var fx = clamp((x + 0.5) * bw / W - 0.5, 0, bw - 1), ix = Math.min(Math.max(0, bw - 2), Math.floor(fx)); colX[x] = ix; colF[x] = bw > 1 ? fx - ix : 0; }
    var dx = bw > 1 ? 1 : 0;
    for (y = 0; y < H; y++) {
      var fy = clamp((y + 0.5) * bh / H - 0.5, 0, bh - 1), iy = Math.min(Math.max(0, bh - 2), Math.floor(fy)), wy = bh > 1 ? fy - iy : 0, r0 = iy * bw, r1 = r0 + (bh > 1 ? bw : 0);
      for (x = 0; x < W; x++) {
        var p = (y * W + x) * 4;
        if (d[p + 3] === 0) continue;
        var or = d[p] / 255, og = d[p + 1] / 255, ob = d[p + 2] / 255, r = or * gr, g = og * gg, b = ob * gb, l = luma(r, g, b);
        var i0 = r0 + colX[x], i1 = r1 + colX[x], wx = colF[x];
        var a = (A[i0] * (1 - wx) + A[i0 + dx] * wx) * (1 - wy) + (A[i1] * (1 - wx) + A[i1 + dx] * wx) * wy;
        var c = (B[i0] * (1 - wx) + B[i0 + dx] * wx) * (1 - wy) + (B[i1] * (1 - wx) + B[i1 + dx] * wx) * wy;
        var q = a * l + c;
        q = q < 0 ? 0 : q > 1 ? 1 : q;
        var qi = q * 1024, qf = qi | 0, nq = lut[qf] + (lut[qf + 1] - lut[qf]) * (qi - qf);
        var lift = q > 0.004 ? nq / q : 1;
        lift = lift < 0.6 ? 0.6 : lift > 3 ? 3 : lift;
        /* fine detail keeps its size, a touch stronger; in lifted shadows less so, or their grain would show */
        var nl = nq + (l - q) * (lift > 1 ? 1 + (Math.min(lift, 1.8) - 1) * 0.55 : lift) * 1.06;
        nl = nl < 0 ? 0 : nl > 1 ? 1 : nl;
        var m = l > 0.004 ? nl / l : 1;
        if (m > 3.2) m = 3.2;
        r *= m; g *= m; b *= m;
        var mx = r > g ? (r > b ? r : b) : (g > b ? g : b), mn = r < g ? (r < b ? r : b) : (g < b ? g : b), sat = mx - mn;
        var v = 1 + vib * (1 - sat) * (1 - sat);
        r = nl + (r - nl) * v; g = nl + (g - nl) * v; b = nl + (b - nl) * v;
        mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
        if (mx > 1 && mx > nl) { var f = (1 - nl) / (mx - nl); if (f < 0) f = 0; r = nl + (r - nl) * f; g = nl + (g - nl) * f; b = nl + (b - nl) * f; }
        d[p] = (or + (r - or) * k) * 255 + 0.5; d[p + 1] = (og + (g - og) * k) * 255 + 0.5; d[p + 2] = (ob + (b - ob) * k) * 255 + 0.5;
      }
    }
    return pic;
  }

  /* ---------- faces ---------- */
  /* Where the eyes, nose tip and mouth corners sit in a 512 px face picture (the FFHQ layout the face model was trained on). */
  var FACE = [[192.98, 239.95], [318.90, 240.19], [256.63, 314.02], [201.26, 371.41], [313.09, 371.15]];
  /* points: the same five places in the photo. The closest turn, size and shift (least squares). */
  function align(points) {
    var n = FACE.length, mx = 0, my = 0, ux = 0, uy = 0, i, s = 0, c = 0, v = 0;
    for (i = 0; i < n; i++) { mx += points[i][0] / n; my += points[i][1] / n; ux += FACE[i][0] / n; uy += FACE[i][1] / n; }
    for (i = 0; i < n; i++) {
      var x = points[i][0] - mx, y = points[i][1] - my, X = FACE[i][0] - ux, Y = FACE[i][1] - uy;
      c += x * X + y * Y; s += x * Y - y * X; v += x * x + y * y;
    }
    if (!v) return null;
    var a = c / v, b = s / v;
    return { a: a, b: b, c: -b, d: a, e: ux - a * mx + b * my, f: uy - b * mx - a * my, size: 512 / Math.hypot(a, b) };   /* size: how many photo pixels the face picture covers */
  }
  function invert(m) {
    var q = m.a * m.d - m.b * m.c;
    return { a: m.d / q, b: -m.b / q, c: -m.c / q, d: m.a / q, e: (m.c * m.f - m.d * m.e) / q, f: (m.b * m.e - m.a * m.f) / q };
  }

  return { analyse: analyse, light: light, align: align, invert: invert, curve: curve, FACE: FACE };
});

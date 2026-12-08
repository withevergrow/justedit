/* JustEdit: Trace to vector (docs/VECTOR.md). Turns the pixels of a logo, sketch or photo into filled vector shapes,
   one layer per colour, in the anchor form of le-vector.js. No DOM: it takes an ImageData (or any { width, height, data })
   and runs in a Web Worker made from this same file, or in slices on the page when workers are not available.
   Nothing is fetched or stored. The studio panel is le-studio-trace.js.

   Public: window.LE.trace
     run(image, options, onProgress)  → Promise of
         { width, height,                       the input size; every coordinate below is in input pixels
           layers: [ { color: '#rrggbb', paths, area, points } ],   bottom to top; paths = [ { closed, pts: [ { x, y, hi, ho } ] } ]
           stats: { shapes, points, ms, colors, background, threshold, tolerance, reduced, work: [w, h], worker, steps } }
         A newer run supersedes an older one: the older promise rejects with code 'cancelled'. Other codes: 'small'
         (under 16 px), 'empty' (nothing but transparency, or nothing left once the background colour is gone; see
         error.reason 'transparent' | 'background'). onProgress(fraction, stage) is called a few times per run.
         Treat the image as read-only: its pixels are kept (by identity) so that changing an option re-runs only the steps
         that depend on it.
     cancel()                         stops the current run
     presets()                        [ { id, name, desc, options } ]: logo, bw, illustration, poster
     options(o)                       the options as the tracer will use them (defaults filled in, values clamped)
     toSvg(result, { decimals })      a standalone SVG: one even-odd <path> per layer
     toD(layer, decimals)             the path text of one layer

   Options (all optional)
     mode 'color' | 'bw'      colours, or black and white by a brightness threshold
     colors 2..24             the most colours to keep (fewer come out when the picture has fewer)
     threshold null | 1..254  bw: brightness under this is ink; null picks it from the picture (Otsu, then centred)
     detail 0..100            higher keeps smaller specks and thinner bits (it sets the smallest region kept)
     smoothness 0..100        how far a curve may stray from the pixel edge (fit tolerance, 0.5 to 3 px of the working size)
     corners 0..100           higher keeps more turns as sharp corners (corner angle 110° down to 30°)
     removeBackground bool    drop the colour that fills most of the border, so a logo on white has no white box
     maxSize 64..2400         long edge of the working picture (default 1200); bigger inputs are averaged down
     alphaThreshold 1..255    pixels more transparent than this stay empty (default 128)
     noise 0..3               passes of the edge-keeping smoothing that takes JPEG noise off flat areas (default 1)
     merge 0..0.2             colours closer than this (OKLab distance) count as one (default 0.03)
     maxPoints                total anchors allowed (default 40,000); see "Budgets"

   How it works
   1. Working size. Large pictures are box-averaged down (premultiplied, so transparent edges do not darken); pictures
      under 300 px are enlarged 2 to 4 times with bilinear filtering, which lets the soft edge pixels place the outline
      between pixels.
   2. Clean up. A 3 × 3 sigma filter averages only neighbours of nearly the same colour (noise goes, edges and corners
      stay), then soft edge pixels that lie between the two colours on either side snap to the nearer one, so the blend
      between red and green never becomes a brown shape of its own.
   3. Colours. A 6-bit-per-channel histogram is cut in OKLab by variance (the box with the largest error is split where
      the two halves differ most), refined by five k-means passes, near-identical colours are merged and negligible ones
      dropped. Deterministic: no random seeds. Black and white skips this for a threshold.
   4. Specks. 8-connected regions smaller than the "detail" size join the neighbour they touch most (nearest colour on a
      tie). The background colour, if asked, becomes empty.
   5. Seams: stacking with a small underlap. Colours are ordered largest area first (the bottom). Each colour's shape is
      its own region plus a strip 2 px wide that reaches under every neighbour stacked above it, except within a pixel of a
      colour below it or of empty space. So where two colours meet, the upper shape's edge is the only visible edge and the
      lower one ends hidden underneath: independent curve fits cannot open a gap, and no hairline of the page shows between
      shapes when they are drawn with anti-aliasing. Whatever the order, the top-most shape at any pixel is that pixel's
      own colour. Shapes that sit side by side keep their true area (a full "everything above is filled in" stack would
      not, and would show lower colours as fringes along shared edges).
   6. Outlines. Each shape's boundary is walked along pixel edges (interior on the right; a diagonal touch joins whichever
      of the two sides is locally the thinner), giving outer loops and hole loops for one even-odd path.
   7. Curves. The staircase is removed by taking the midpoint of every pixel edge (exact for horizontal, vertical and 45°
      edges), keeping the true vertex where two straight runs of 3 px or more meet, and two light smoothing passes. The
      loop then starts at its straightest spot and goes through LE.vector.fit: straight sides become lines, sharp turns
      stay corners, the rest become cubics. Corners between two straight sides are moved to where the two sides, each
      refitted through its own points, cross.
   8. Budgets. If the result has more than maxPoints anchors, or one layer's path text would pass LE.vector.MAX_D, the fit
      runs again with a looser tolerance and the smallest loops are dropped; stats.reduced counts those rounds. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  var HAS_DOM = typeof document !== 'undefined';
  var IS_WORKER = !HAS_DOM && typeof importScripts === 'function' && typeof postMessage === 'function';
  var SRC = '';
  try { SRC = HAS_DOM ? (document.currentScript && document.currentScript.src) || '' : IS_WORKER ? String(global.location && global.location.href) : ''; } catch (e) { SRC = ''; }
  if (IS_WORKER && !(LE.vector && LE.vector.fit)) {
    if (typeof global.window === 'undefined') global.window = global;   /* le-vector.js hangs itself on window.LE */
    importScripts(SRC.replace(/le-trace\.js/, 'le-vector.js'));
  }
  if (LE.trace && LE.trace.run) return;
  function V() { return LE.vector; }
  function now() { return global.performance && global.performance.now ? global.performance.now() : Date.now(); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function fail(code, message, reason) { var e = new Error(message); e.code = code; if (reason) e.reason = reason; return e; }

  /* ---------- Options ---------- */
  var DEFAULTS = { mode: 'color', colors: 8, threshold: null, detail: 60, smoothness: 40, corners: 75, removeBackground: false, maxSize: 1200, alphaThreshold: 128, noise: 1, merge: 0.03, maxPoints: 40000 };
  var PRESETS = [
    { id: 'logo', name: 'Logo', desc: 'Flat colours and crisp edges', options: { mode: 'color', colors: 6, detail: 60, smoothness: 40, corners: 75, removeBackground: true, noise: 1, merge: 0.05 } },
    { id: 'bw', name: 'Black and white', desc: 'Line art, sketches and signatures', options: { mode: 'bw', threshold: null, detail: 60, smoothness: 40, corners: 75, removeBackground: true, noise: 1 } },
    { id: 'illustration', name: 'Illustration', desc: 'Drawings and cartoons with more colours', options: { mode: 'color', colors: 12, detail: 70, smoothness: 40, corners: 65, removeBackground: false, noise: 1, merge: 0.03 } },
    { id: 'poster', name: 'Photo poster', desc: 'A photo as bold flat shapes', options: { mode: 'color', colors: 10, detail: 35, smoothness: 60, corners: 40, removeBackground: false, noise: 3, merge: 0.015 } }
  ];
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function cleanOptions(o) {
    o = o || {};
    var t = o.threshold == null || o.threshold === '' ? null : clamp(Math.round(num(o.threshold, 128)), 1, 254);
    return {
      mode: o.mode === 'bw' ? 'bw' : 'color',
      colors: clamp(Math.round(num(o.colors, DEFAULTS.colors)), 2, 24),
      threshold: t,
      detail: clamp(num(o.detail, DEFAULTS.detail), 0, 100),
      smoothness: clamp(num(o.smoothness, DEFAULTS.smoothness), 0, 100),
      corners: clamp(num(o.corners, DEFAULTS.corners), 0, 100),
      removeBackground: !!o.removeBackground,
      maxSize: clamp(Math.round(num(o.maxSize, DEFAULTS.maxSize)), 64, 2400),
      alphaThreshold: clamp(Math.round(num(o.alphaThreshold, DEFAULTS.alphaThreshold)), 1, 255),
      noise: clamp(Math.round(num(o.noise, DEFAULTS.noise)), 0, 3),
      merge: clamp(num(o.merge, DEFAULTS.merge), 0, 0.2),
      maxPoints: clamp(Math.round(num(o.maxPoints, DEFAULTS.maxPoints)), 200, 200000)
    };
  }
  function tolerance(o) { return 0.5 * Math.pow(6, o.smoothness / 100); }
  function cornerAngle(o) { return 110 - 0.8 * o.corners; }
  function speckArea(o, w, h) {
    var k = clamp(w * h / 1e6, 0.15, 2);
    return Math.max(2, Math.round(k * 720 * Math.pow(2, -8.5 * o.detail / 100)));
  }

  /* ---------- Colour: sRGB ↔ OKLab ---------- */
  var LIN = new Float32Array(256);
  (function () { for (var i = 0; i < 256; i++) { var c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); } })();
  function lin(c) { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function toLab(r, g, b) {
    var lr = lin(r), lg = lin(g), lb = lin(b);
    var l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
    var m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
    var s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
    return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
  }
  function enc(v) { v = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; return clamp(Math.round(v * 255), 0, 255); }
  function fromLab(L, a, b) {
    var l = L + 0.3963377774 * a + 0.2158037573 * b, m = L - 0.1055613458 * a - 0.0638541728 * b, s = L - 0.0894841775 * a - 1.2914855480 * b;
    l = l * l * l; m = m * m * m; s = s * s * s;
    return [enc(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), enc(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), enc(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)];
  }
  function hex(r, g, b) { return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1); }

  /* ---------- 1. Working size ---------- */
  function shrink(src, sw, sh, dw, dh) {
    var out = new Uint8ClampedArray(dw * dh * 4), fx = sw / dw, fy = sh / dh;
    for (var dy = 0; dy < dh; dy++) {
      var y0 = dy * fy, y1 = Math.min(sh, y0 + fy), iy0 = Math.floor(y0), iy1 = Math.min(sh, Math.ceil(y1 - 1e-9));
      for (var dx = 0; dx < dw; dx++) {
        var x0 = dx * fx, x1 = Math.min(sw, x0 + fx), ix0 = Math.floor(x0), ix1 = Math.min(sw, Math.ceil(x1 - 1e-9));
        var R = 0, G = 0, B = 0, A = 0, W = 0;
        for (var sy = iy0; sy < iy1; sy++) {
          var wy = Math.min(sy + 1, y1) - Math.max(sy, y0), row = sy * sw * 4;
          for (var sx = ix0; sx < ix1; sx++) {
            var wgt = (Math.min(sx + 1, x1) - Math.max(sx, x0)) * wy, i = row + sx * 4, a = src[i + 3] * wgt;
            R += src[i] * a; G += src[i + 1] * a; B += src[i + 2] * a; A += a; W += wgt;
          }
        }
        var o = (dy * dw + dx) * 4;
        if (A > 0) { out[o] = R / A; out[o + 1] = G / A; out[o + 2] = B / A; }
        out[o + 3] = W > 0 ? A / W : 0;
      }
    }
    return out;
  }
  function grow(src, sw, sh, dw, dh) {
    var out = new Uint8ClampedArray(dw * dh * 4), fx = sw / dw, fy = sh / dh;
    for (var dy = 0; dy < dh; dy++) {
      var y = clamp((dy + 0.5) * fy - 0.5, 0, sh - 1), ya = Math.floor(y), yb = Math.min(sh - 1, ya + 1), ty = y - ya;
      for (var dx = 0; dx < dw; dx++) {
        var x = clamp((dx + 0.5) * fx - 0.5, 0, sw - 1), xa = Math.floor(x), xb = Math.min(sw - 1, xa + 1), tx = x - xa;
        var i00 = (ya * sw + xa) * 4, i10 = (ya * sw + xb) * 4, i01 = (yb * sw + xa) * 4, i11 = (yb * sw + xb) * 4;
        var w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
        var a00 = src[i00 + 3] * w00, a10 = src[i10 + 3] * w10, a01 = src[i01 + 3] * w01, a11 = src[i11 + 3] * w11, A = a00 + a10 + a01 + a11, o = (dy * dw + dx) * 4;
        if (A > 0) {
          out[o] = (src[i00] * a00 + src[i10] * a10 + src[i01] * a01 + src[i11] * a11) / A;
          out[o + 1] = (src[i00 + 1] * a00 + src[i10 + 1] * a10 + src[i01 + 1] * a01 + src[i11 + 1] * a11) / A;
          out[o + 2] = (src[i00 + 2] * a00 + src[i10 + 2] * a10 + src[i01 + 2] * a01 + src[i11 + 2] * a11) / A;
        }
        out[o + 3] = A;
      }
    }
    return out;
  }
  function stageWork(src, o) {
    var sw = src.width, sh = src.height, long = Math.max(sw, sh), k = 1;
    if (long > o.maxSize) k = o.maxSize / long;
    else if (long < 300) k = Math.min(long < 100 ? 4 : long < 150 ? 3 : 2, o.maxSize / long);
    var w = Math.max(1, Math.round(sw * k)), h = Math.max(1, Math.round(sh * k));
    var px = w === sw && h === sh ? src.data : k < 1 ? shrink(src.data, sw, sh, w, h) : grow(src.data, sw, sh, w, h);   /* never written to */
    var n = w * h, solid = new Uint8Array(n), count = 0, thr = o.alphaThreshold;
    for (var i = 0; i < n; i++) if (px[i * 4 + 3] >= thr) { solid[i] = 1; count++; }
    return { w: w, h: h, px: px, solid: solid, count: count, kx: sw / w, ky: sh / h };
  }

  /* ---------- 2. Clean up: noise off flat areas, soft edge pixels to one side ---------- */
  function sigmaPass(px, solid, w, h, T) {
    var out = new Uint8ClampedArray(px);
    for (var y = 0; y < h; y++) {
      var ya = y > 0 ? y - 1 : y, yb = y < h - 1 ? y + 1 : y;
      for (var x = 0; x < w; x++) {
        var p = y * w + x;
        if (!solid[p]) continue;
        var i = p * 4, r = px[i], g = px[i + 1], b = px[i + 2], sr = 0, sg = 0, sb = 0, n = 0;
        var xa = x > 0 ? x - 1 : x, xb = x < w - 1 ? x + 1 : x;
        for (var yy = ya; yy <= yb; yy++) {
          for (var xx = xa; xx <= xb; xx++) {
            var q = yy * w + xx;
            if (!solid[q]) continue;
            var j = q * 4, dr = px[j] - r, dg = px[j + 1] - g, db = px[j + 2] - b;
            if ((dr < 0 ? -dr : dr) + (dg < 0 ? -dg : dg) + (db < 0 ? -db : db) <= T) { sr += px[j]; sg += px[j + 1]; sb += px[j + 2]; n++; }
          }
        }
        out[i] = sr / n; out[i + 1] = sg / n; out[i + 2] = sb / n;
      }
    }
    return out;
  }
  function snapPass(px, solid, w, h, T2) {
    var out = new Uint8ClampedArray(px), OFF = [-1, 1, -w, w, -w - 1, w + 1, -w + 1, w - 1];
    for (var y = 1; y < h - 1; y++) {
      for (var x = 1; x < w - 1; x++) {
        var c = y * w + x;
        if (!solid[c]) continue;
        var best = T2, bp = -1, bq = -1;
        for (var k = 0; k < 8; k += 2) {
          var p = c + OFF[k], q = c + OFF[k + 1];
          if (!solid[p] || !solid[q]) continue;
          var p4 = p * 4, q4 = q * 4, dr = px[q4] - px[p4], dg = px[q4 + 1] - px[p4 + 1], db = px[q4 + 2] - px[p4 + 2], d2 = dr * dr + dg * dg + db * db;
          if (d2 > best) { best = d2; bp = p4; bq = q4; }
        }
        if (bp < 0) continue;
        var c4 = c * 4;
        var vr = px[bq] - px[bp], vg = px[bq + 1] - px[bp + 1], vb = px[bq + 2] - px[bp + 2];
        var cr = px[c4] - px[bp], cg = px[c4 + 1] - px[bp + 1], cb = px[c4 + 2] - px[bp + 2];
        var dot = cr * vr + cg * vg + cb * vb, t = dot / best;
        if (t <= 0.02 || t >= 0.98) continue;
        var res = cr * cr + cg * cg + cb * cb - dot * dot / best;
        if (res > best * 0.1 + 40) continue;
        var s = t < 0.5 ? bp : bq;
        out[c4] = px[s]; out[c4 + 1] = px[s + 1]; out[c4 + 2] = px[s + 2];
      }
    }
    return out;
  }
  function stageClean(work, o) {
    var px = work.px, i, soft;
    for (i = 0; i < o.noise; i++) px = sigmaPass(px, work.solid, work.w, work.h, 30 + 18 * i);
    soft = px;   /* soft edges as they are: how far an edge pixel is covered places the outline between pixels */
    if (o.mode !== 'bw') { px = snapPass(px, work.solid, work.w, work.h, 900); px = snapPass(px, work.solid, work.w, work.h, 900); }
    return { px: px, soft: soft };
  }

  /* ---------- 3. Colours ---------- */
  function quantColor(work, px, o) {
    var n = work.w * work.h, solid = work.solid, BINS = 262144, i, k;
    var cnt = new Uint32Array(BINS), sr = new Uint32Array(BINS), sg = new Uint32Array(BINS), sb = new Uint32Array(BINS);
    for (i = 0; i < n; i++) {
      if (!solid[i]) continue;
      var j = i * 4, bin = ((px[j] >> 2) << 12) | ((px[j + 1] >> 2) << 6) | (px[j + 2] >> 2);
      cnt[bin]++; sr[bin] += px[j]; sg[bin] += px[j + 1]; sb[bin] += px[j + 2];
    }
    var nb = 0;
    for (i = 0; i < BINS; i++) if (cnt[i]) nb++;
    var slot = new Int32Array(BINS).fill(-1), bw = new Float64Array(nb), bL = new Float64Array(nb), bA = new Float64Array(nb), bB = new Float64Array(nb), brgb = new Uint8Array(nb * 3), total = 0;
    for (i = 0, k = 0; i < BINS; i++) {
      if (!cnt[i]) continue;
      var c = cnt[i], r = sr[i] / c, g = sg[i] / c, b = sb[i] / c, lab = toLab(r, g, b);
      slot[i] = k; bw[k] = c; bL[k] = lab[0]; bA[k] = lab[1]; bB[k] = lab[2];
      brgb[k * 3] = Math.round(r); brgb[k * 3 + 1] = Math.round(g); brgb[k * 3 + 2] = Math.round(b);
      total += c; k++;
    }
    var AX = [bL, bA, bB];
    /* Variance cut: split the box with the largest error where its two halves differ most. */
    function box(list) {
      var w = 0, m = [0, 0, 0], v = [0, 0, 0], a, q;
      for (q = 0; q < list.length; q++) { var id = list[q]; w += bw[id]; for (a = 0; a < 3; a++) m[a] += bw[id] * AX[a][id]; }
      for (a = 0; a < 3; a++) m[a] /= w || 1;
      for (q = 0; q < list.length; q++) { var id2 = list[q]; for (a = 0; a < 3; a++) { var d = AX[a][id2] - m[a]; v[a] += bw[id2] * d * d; } }
      var axis = v[0] >= v[1] && v[0] >= v[2] ? 0 : v[1] >= v[2] ? 1 : 2;
      return { list: list, w: w, m: m, sse: v[0] + v[1] + v[2], axis: axis };
    }
    var all = [];
    for (i = 0; i < nb; i++) all.push(i);
    var boxes = [box(all)], floor = total * 2e-5;
    while (boxes.length < o.colors) {
      var pick = -1, worst = floor;
      for (i = 0; i < boxes.length; i++) if (boxes[i].list.length > 1 && boxes[i].sse > worst) { worst = boxes[i].sse; pick = i; }
      if (pick < 0) break;
      var bx = boxes[pick], ax = AX[bx.axis];
      var list = bx.list.slice().sort(function (p, q) { return ax[p] - ax[q] || p - q; });
      var wl = 0, sl = 0, sAll = 0, bestAt = -1, bestGain = -1;
      for (i = 0; i < list.length; i++) sAll += bw[list[i]] * ax[list[i]];
      for (i = 0; i < list.length - 1; i++) {
        wl += bw[list[i]]; sl += bw[list[i]] * ax[list[i]];
        if (ax[list[i + 1]] === ax[list[i]]) continue;
        var wr = bx.w - wl, dm = sl / wl - (sAll - sl) / wr, gain = wl * wr * dm * dm / bx.w;
        if (gain > bestGain) { bestGain = gain; bestAt = i; }
      }
      if (bestAt < 0) { bx.sse = 0; continue; }
      boxes.splice(pick, 1, box(list.slice(0, bestAt + 1)), box(list.slice(bestAt + 1)));
    }
    /* k-means on the bins */
    var K = boxes.length, cen = boxes.map(function (b2) { return b2.m.slice(); }), asg = new Uint8Array(nb), cw = new Float64Array(K);
    function assign() {
      var changed = 0;
      for (var q = 0; q < nb; q++) {
        var best = 0, bd = Infinity;
        for (var c2 = 0; c2 < K; c2++) {
          if (!cen[c2]) continue;
          var d0 = bL[q] - cen[c2][0], d1 = bA[q] - cen[c2][1], d2 = bB[q] - cen[c2][2], dd = d0 * d0 + d1 * d1 + d2 * d2;
          if (dd < bd) { bd = dd; best = c2; }
        }
        if (asg[q] !== best) { asg[q] = best; changed++; }
      }
      return changed;
    }
    function means() {
      var s = [], q, c2;
      for (c2 = 0; c2 < K; c2++) { s.push([0, 0, 0]); cw[c2] = 0; }
      for (q = 0; q < nb; q++) { c2 = asg[q]; cw[c2] += bw[q]; s[c2][0] += bw[q] * bL[q]; s[c2][1] += bw[q] * bA[q]; s[c2][2] += bw[q] * bB[q]; }
      for (c2 = 0; c2 < K; c2++) { if (!cen[c2]) continue; if (cw[c2] > 0) cen[c2] = [s[c2][0] / cw[c2], s[c2][1] / cw[c2], s[c2][2] / cw[c2]]; else cen[c2] = null; }
    }
    asg.fill(255);
    for (i = 0; i < 5; i++) { var ch = assign(); means(); if (!ch) break; }
    /* near-identical colours are one colour; colours almost nothing uses are dropped */
    var m2 = o.merge * o.merge;
    for (;;) {
      var pa = -1, pb = -1, pd = m2;
      for (i = 0; i < K; i++) {
        if (!cen[i]) continue;
        for (k = i + 1; k < K; k++) {
          if (!cen[k]) continue;
          var e0 = cen[i][0] - cen[k][0], e1 = cen[i][1] - cen[k][1], e2 = cen[i][2] - cen[k][2], ee = e0 * e0 + e1 * e1 + e2 * e2;
          if (ee < pd) { pd = ee; pa = i; pb = k; }
        }
      }
      if (pa < 0) break;
      var wa = cw[pa], wb = cw[pb], ws = wa + wb || 1;
      cen[pa] = [(cen[pa][0] * wa + cen[pb][0] * wb) / ws, (cen[pa][1] * wa + cen[pb][1] * wb) / ws, (cen[pa][2] * wa + cen[pb][2] * wb) / ws];
      cw[pa] = wa + wb; cen[pb] = null; cw[pb] = 0;
    }
    var live = 0;
    for (i = 0; i < K; i++) if (cen[i]) live++;
    for (i = 0; i < K && live > 1; i++) if (cen[i] && cw[i] < Math.max(4, total * 5e-5)) { cen[i] = null; live--; }
    assign(); means();
    /* the colour of each cluster: its commonest shade when one shade is most of it (flat art keeps its exact colour) */
    var topW = new Float64Array(K), topAt = new Int32Array(K).fill(-1), map = new Int32Array(K).fill(-1), pal = [];
    for (i = 0; i < nb; i++) if (bw[i] > topW[asg[i]]) { topW[asg[i]] = bw[i]; topAt[asg[i]] = i; }
    for (i = 0; i < K; i++) {
      if (!cen[i] || !(cw[i] > 0)) continue;
      var rgb = topW[i] >= cw[i] * 0.5 ? [brgb[topAt[i] * 3], brgb[topAt[i] * 3 + 1], brgb[topAt[i] * 3 + 2]] : fromLab(cen[i][0], cen[i][1], cen[i][2]);
      map[i] = pal.length;
      pal.push({ rgb: rgb, ref: rgb, lab: toLab(rgb[0], rgb[1], rgb[2]) });
    }
    var lab8 = new Uint8Array(n).fill(255);
    for (i = 0; i < n; i++) {
      if (!solid[i]) continue;
      var j2 = i * 4;
      lab8[i] = map[asg[slot[((px[j2] >> 2) << 12) | ((px[j2 + 1] >> 2) << 6) | (px[j2 + 2] >> 2)]]];
    }
    return { lab: lab8, pal: pal, threshold: null };
  }
  function quantBw(work, px, o) {
    var n = work.w * work.h, solid = work.solid, hist = new Float64Array(256), lum = new Uint8Array(n), i, total = 0;
    for (i = 0; i < n; i++) {
      if (!solid[i]) continue;
      var j = i * 4, v = (px[j] * 54 + px[j + 1] * 183 + px[j + 2] * 19 + 128) >> 8;
      lum[i] = v; hist[v]++; total++;
    }
    var t = o.threshold;
    if (t == null) {
      /* Otsu, then the midpoint of the two sides' means: soft edge pixels then split at half coverage */
      var sum = 0, wB = 0, sB = 0, best = -1, at = 127;
      for (i = 0; i < 256; i++) sum += i * hist[i];
      for (i = 0; i < 255; i++) {
        wB += hist[i]; sB += i * hist[i];
        var wF = total - wB;
        if (!wB || !wF) continue;
        var d = sB / wB - (sum - sB) / wF, between = wB * wF * d * d;
        if (between > best) { best = between; at = i; }
      }
      var cut = at + 0.5;
      for (var it = 0; it < 4; it++) {
        var w0 = 0, s0 = 0, w1 = 0, s1 = 0;
        for (i = 0; i < 256; i++) { if (i < cut) { w0 += hist[i]; s0 += i * hist[i]; } else { w1 += hist[i]; s1 += i * hist[i]; } }
        if (!w0 || !w1) break;
        cut = (s0 / w0 + s1 / w1) / 2;
      }
      t = clamp(Math.round(cut), 1, 254);
    }
    /* the paper and the ink as they really are (the commonest brightness on each side, and the colour there) */
    var peak = [255, 0], top = [-1, -1], sums = [[0, 0, 0, 0], [0, 0, 0, 0]], c, lab8 = new Uint8Array(n).fill(255);
    for (i = 0; i < 256; i++) { c = i < t ? 1 : 0; if (hist[i] > top[c]) { top[c] = hist[i]; peak[c] = i; } }
    for (i = 0; i < n; i++) {
      if (!solid[i]) continue;
      c = lum[i] < t ? 1 : 0; lab8[i] = c;
      if (c ? lum[i] <= peak[1] : lum[i] >= peak[0]) { var s4 = sums[c], j4 = i * 4; s4[0] += px[j4]; s4[1] += px[j4 + 1]; s4[2] += px[j4 + 2]; s4[3]++; }
    }
    function ref(k, d) { var s5 = sums[k]; return s5[3] ? [s5[0] / s5[3], s5[1] / s5[3], s5[2] / s5[3]] : d; }
    return { lab: lab8, pal: [{ rgb: [255, 255, 255], ref: ref(0, [255, 255, 255]), lab: toLab(255, 255, 255) }, { rgb: [0, 0, 0], ref: ref(1, [0, 0, 0]), lab: toLab(0, 0, 0) }], threshold: t };
  }

  /* ---------- 4. Specks: small 8-connected regions join the neighbour they touch most ---------- */
  function despeckle(lab, w, h, minArea, pal) {
    var n = w * h, comp = new Int32Array(n), par = new Int32Array(n + 1), next = 0, x, y, i;
    function find(a) { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; }
    function union(a, b) { a = find(a); b = find(b); if (a === b) return a; if (a < b) { par[b] = a; return a; } par[a] = b; return b; }
    for (y = 0; y < h; y++) {
      for (x = 0; x < w; x++) {
        i = y * w + x;
        var L = lab[i], a = -1;
        if (x > 0 && lab[i - 1] === L) a = find(comp[i - 1]);
        if (y > 0) {
          if (lab[i - w] === L) a = a < 0 ? find(comp[i - w]) : union(a, comp[i - w]);
          else {
            if (x > 0 && lab[i - w - 1] === L) a = a < 0 ? find(comp[i - w - 1]) : union(a, comp[i - w - 1]);
            if (x < w - 1 && lab[i - w + 1] === L) a = a < 0 ? find(comp[i - w + 1]) : union(a, comp[i - w + 1]);
          }
        }
        if (a < 0) { par[next] = next; a = next++; }
        comp[i] = a;
      }
    }
    var remap = new Int32Array(next).fill(-1), nc = 0;
    for (i = 0; i < n; i++) { var r = find(comp[i]); if (remap[r] < 0) remap[r] = nc++; comp[i] = remap[r]; }
    var area = new Int32Array(nc), clab = new Uint8Array(nc);
    for (i = 0; i < n; i++) { area[comp[i]]++; clab[comp[i]] = lab[i]; }
    var small = [];
    for (i = 0; i < nc; i++) if (area[i] < minArea) small.push(i);
    if (!small.length || nc < 2) return 0;
    var pos = new Int32Array(nc).fill(-1), fillAt = new Int32Array(nc), S = 0;
    small.forEach(function (c) { pos[c] = S; fillAt[c] = S; S += area[c]; });
    var size0 = new Int32Array(nc);
    for (i = 0; i < nc; i++) size0[i] = area[i];
    var plist = new Int32Array(S);
    for (i = 0; i < n; i++) { var c0 = comp[i]; if (pos[c0] >= 0) plist[fillAt[c0]++] = i; }
    var cpar = new Int32Array(nc), nextC = new Int32Array(nc).fill(-1), tail = new Int32Array(nc), tal = new Int32Array(nc);
    for (i = 0; i < nc; i++) { cpar[i] = i; tail[i] = i; }
    function cfind(a2) { while (cpar[a2] !== a2) { cpar[a2] = cpar[cpar[a2]]; a2 = cpar[a2]; } return a2; }
    function dist(la, lb) {
      if (la === 255 || lb === 255) return 1e9;
      var p = pal[la].lab, q = pal[lb].lab, d0 = p[0] - q[0], d1 = p[1] - q[1], d2 = p[2] - q[2];
      return d0 * d0 + d1 * d1 + d2 * d2;
    }
    small.sort(function (p, q) { return area[p] - area[q] || p - q; });
    var merged = 0;
    small.forEach(function (c) {
      if (cpar[c] !== c || area[c] >= minArea) return;
      var touched = [], k = c;
      while (k >= 0) {
        for (var s = pos[k], e = pos[k] + size0[k]; s < e; s++) {
          var p = plist[s], px = p % w, r2;
          if (px > 0) { r2 = cfind(comp[p - 1]); if (r2 !== c) { if (!tal[r2]) touched.push(r2); tal[r2]++; } }
          if (px < w - 1) { r2 = cfind(comp[p + 1]); if (r2 !== c) { if (!tal[r2]) touched.push(r2); tal[r2]++; } }
          if (p >= w) { r2 = cfind(comp[p - w]); if (r2 !== c) { if (!tal[r2]) touched.push(r2); tal[r2]++; } }
          if (p < n - w) { r2 = cfind(comp[p + w]); if (r2 !== c) { if (!tal[r2]) touched.push(r2); tal[r2]++; } }
        }
        k = nextC[k];
      }
      var best = -1, bn = 0, bd = 0;
      for (var q = 0; q < touched.length; q++) {
        var t = touched[q], cnt = tal[t], dd = dist(clab[c], clab[t]);
        tal[t] = 0;
        if (cnt > bn || (cnt === bn && (dd < bd || (dd === bd && t < best)))) { best = t; bn = cnt; bd = dd; }
      }
      if (best < 0) return;
      cpar[c] = best; area[best] += area[c]; merged++;
      if (pos[best] >= 0) { nextC[tail[best]] = c; tail[best] = tail[c]; }
    });
    if (merged) for (i = 0; i < n; i++) lab[i] = clab[cfind(comp[i])];
    return merged;
  }
  function stageRegions(work, q, o) {
    var w = work.w, h = work.h, n = w * h, lab = new Uint8Array(q.lab), i, x, y;
    despeckle(lab, w, h, speckArea(o, w, h), q.pal);
    var K = q.pal.length, background = null, lab0 = lab;
    if (o.removeBackground) {
      var edge = new Float64Array(K), seen = 0;
      for (x = 0; x < w; x++) { [x, (h - 1) * w + x].forEach(function (p) { if (lab[p] !== 255) { edge[lab[p]]++; seen++; } }); }
      for (y = 1; y < h - 1; y++) { [y * w, y * w + w - 1].forEach(function (p) { if (lab[p] !== 255) { edge[lab[p]]++; seen++; } }); }
      var bg = -1, most = 0;
      for (i = 0; i < K; i++) if (edge[i] > most) { most = edge[i]; bg = i; }
      if (bg >= 0 && seen) {
        lab0 = new Uint8Array(lab);
        for (i = 0; i < n; i++) if (lab[i] === bg) lab[i] = 255;
        background = hex(q.pal[bg].rgb[0], q.pal[bg].rgb[1], q.pal[bg].rgb[2]);
      }
    }
    var areas = new Float64Array(K), left = 0;
    for (i = 0; i < n; i++) if (lab[i] !== 255) { areas[lab[i]]++; left++; }
    var order = [];
    for (i = 0; i < K; i++) if (areas[i] > 0) order.push(i);
    order.sort(function (a, b) { return areas[b] - areas[a] || a - b; });
    return { lab: lab, lab0: lab0, order: order, areas: areas, left: left, background: background };
  }

  /* ---------- 5 and 6. Stacked shapes with an underlap, walked along pixel edges ---------- */
  var UNDERLAP = 2;
  function stageLoops(work, reg) {
    var w = work.w, h = work.h, PW = w + 2, PN = PW * (h + 2), order = reg.order, R = order.length, lab = reg.lab, x, y, i, r;
    var rankOf = new Int8Array(256).fill(-1);
    for (r = 0; r < R; r++) rankOf[order[r]] = r;
    /* rk: the rank of each pixel (-1 empty, 127 outside the picture); bits: which shapes cover it */
    var rk = new Int8Array(PN).fill(127), bits = new Uint32Array(PN), tmp = new Uint32Array(PN);
    var x0 = new Int32Array(R).fill(w), y0 = new Int32Array(R).fill(h), x1 = new Int32Array(R).fill(-1), y1 = new Int32Array(R).fill(-1);
    for (y = 0; y < h; y++) {
      for (x = 0; x < w; x++) {
        var k = rankOf[lab[y * w + x]], p = (y + 1) * PW + x + 1;
        rk[p] = k;
        if (k < 0) continue;
        bits[p] = 1 << k;
        if (x < x0[k]) x0[k] = x; if (x > x1[k]) x1[k] = x; if (y < y0[k]) y0[k] = y; if (y > y1[k]) y1[k] = y;
      }
    }
    if (R > 1) {
      for (var pass = 0; pass < UNDERLAP; pass++) {
        var diag = pass % 2 === 0;
        for (y = 1; y <= h; y++) {
          for (p = y * PW + 1, x = 0; x < w; x++, p++) {
            var own = rk[p], cur = bits[p];
            if (own <= 0) { tmp[p] = cur; continue; }
            var o = bits[p - 1] | bits[p + 1] | bits[p - PW] | bits[p + PW];
            if (diag) o |= bits[p - PW - 1] | bits[p - PW + 1] | bits[p + PW - 1] | bits[p + PW + 1];
            tmp[p] = cur | (o & ((1 << own) - 1));
          }
        }
        var sw = bits; bits = tmp; tmp = sw;
      }
      /* never under a pixel that touches a colour further down, or empty space: that edge belongs to the shape on top */
      for (y = 1; y <= h; y++) {
        for (p = y * PW + 1, x = 0; x < w; x++, p++) {
          var mine = rk[p];
          if (mine <= 0 || bits[p] === (1 << mine)) continue;
          var m = rk[p - 1];
          if (rk[p + 1] < m) m = rk[p + 1]; if (rk[p - PW] < m) m = rk[p - PW]; if (rk[p + PW] < m) m = rk[p + PW];
          if (rk[p - PW - 1] < m) m = rk[p - PW - 1]; if (rk[p - PW + 1] < m) m = rk[p - PW + 1]; if (rk[p + PW - 1] < m) m = rk[p + PW - 1]; if (rk[p + PW + 1] < m) m = rk[p + PW + 1];
          if (m < mine) bits[p] = (bits[p] & ((1 << (m + 1)) - 1)) | (1 << mine);
        }
      }
    }
    var seen = new Uint8Array(PN), layers = [];
    /* A hole that holds nothing but shapes stacked above is filled in: the shape underneath is whole (a banner under its
       letters, the page under a logo), with fewer points. What may not be filled is found by flooding, through the pixels
       of higher shapes, from every such pixel that touches a lower colour, empty space or the picture's edge. */
    if (R > 1) {
      var stack = new Int32Array(PN), NB = [-1, 1, -PW, PW];
      for (r = 0; r < R - 1; r++) {
        var fb = 1 << r, top = 0, q2, kk;
        var fy0 = Math.max(0, y0[r] - 1), fy1 = Math.min(h - 1, y1[r] + 1), fx0 = Math.max(0, x0[r] - 1), fx1 = Math.min(w - 1, x1[r] + 1), open = 0;
        for (y = fy0; y <= fy1; y++) {
          for (p = (y + 1) * PW + fx0 + 1, x = fx0; x <= fx1; x++, p++) {
            if (rk[p] <= r || (bits[p] & fb)) continue;
            open++;
            var bad = x === fx0 || x === fx1 || y === fy0 || y === fy1;
            for (kk = 0; kk < 4 && !bad; kk++) { q2 = rk[p + NB[kk]]; if (q2 < r || q2 === 127) bad = true; }
            if (bad) { seen[p] = 1; stack[top++] = p; }
          }
        }
        if (!open) continue;
        while (top) {
          p = stack[--top];
          for (kk = 0; kk < 4; kk++) {
            var nb = p + NB[kk];
            if (seen[nb] || rk[nb] <= r || rk[nb] === 127 || (bits[nb] & fb)) continue;
            var nxx = nb % PW - 1, nyy = ((nb / PW) | 0) - 1;
            if (nxx < fx0 || nxx > fx1 || nyy < fy0 || nyy > fy1) continue;
            seen[nb] = 1; stack[top++] = nb;
          }
        }
        for (y = fy0; y <= fy1; y++) {
          for (p = (y + 1) * PW + fx0 + 1, x = fx0; x <= fx1; x++, p++) {
            if (seen[p]) seen[p] = 0;
            else if (rk[p] > r && !(bits[p] & fb)) bits[p] |= fb;
          }
        }
      }
    }
    for (r = 0; r < R; r++) {
      var bit = 1 << r, loops = [];
      seen.fill(0);
      var ya = Math.max(0, y0[r] - UNDERLAP), yb = Math.min(h - 1, y1[r] + UNDERLAP), xa = Math.max(0, x0[r] - UNDERLAP), xb = Math.min(w - 1, x1[r] + UNDERLAP);
      for (y = ya; y <= yb; y++) {
        for (x = xa; x <= xb; x++) {
          p = (y + 1) * PW + x + 1;
          if (!(bits[p] & bit) || (bits[p - PW] & bit) || (seen[p] & 1)) continue;
          var lp = follow(bits, seen, PW, w, h, bit, x, y);
          if (Math.abs(lp.area) >= 2) loops.push(lp);
        }
      }
      layers.push({ label: order[r], bit: bit, area: reg.areas[order[r]], loops: loops });
    }
    return { layers: layers, bits: bits, PW: PW };
  }
  /* One boundary loop from the top-left corner of pixel (sx, sy), heading east, interior on the right. Vertices are the
     turns only. Outer loops come out with a positive area, holes negative. */
  function follow(bits, seen, PW, w, h, bit, sx, sy) {
    var vx = sx, vy = sy, dir = 0, P = (sy + 1) * PW + sx + 1, v = [], area = 0, lx = sx, ly = sy, guard = 4 * (w + 2) * (h + 2) + 8;
    function thin(cx, cy) {   /* is the shape the thinner side around this corner? (16 pixels around it) */
      var c = 0;
      for (var yy = cy - 2; yy < cy + 2; yy++) {
        if (yy < 0 || yy >= h) continue;
        for (var xx = cx - 2; xx < cx + 2; xx++) if (xx >= 0 && xx < w && (bits[(yy + 1) * PW + xx + 1] & bit)) c++;
      }
      return c <= 8;
    }
    do {
      if (dir === 0) { seen[P] |= 1; vx++; P++; }
      else if (dir === 1) { seen[P - 1] |= 2; vy++; P += PW; }
      else if (dir === 2) { seen[P - PW - 1] |= 4; vx--; P--; }
      else { seen[P - PW] |= 8; vy--; P -= PW; }
      var aR, aL;
      if (dir === 0) { aR = P; aL = P - PW; }
      else if (dir === 1) { aR = P - 1; aL = P; }
      else if (dir === 2) { aR = P - PW - 1; aL = P - 1; }
      else { aR = P - PW; aL = P - PW - 1; }
      var inR = bits[aR] & bit, inL = bits[aL] & bit;
      var nd = inR ? (inL ? (dir + 3) & 3 : dir) : inL ? (thin(vx, vy) ? (dir + 3) & 3 : (dir + 1) & 3) : (dir + 1) & 3;
      if (nd !== dir) { v.push(vx, vy); area += lx * vy - vx * ly; lx = vx; ly = vy; dir = nd; }
    } while (!(vx === sx && vy === sy && dir === 0) && --guard > 0);
    return { v: v, area: area / 2 };
  }

  /* ---------- 7. Curves ---------- */
  /* How far the true edge sits from a pixel edge, from how much of the pixels on either side the shape covers
     (-0.5 to 0.5, outwards positive). (px, py) is the pixel inside, (nx, ny) points out of the shape. 0 when it cannot
     be told: a hidden edge under another shape, a line thinner than 2 px, the picture's border, two colours too alike. */
  function edgeShift(E, px, py, nx, ny) {
    var w = E.w, h = E.h, PW = E.PW, bits = E.bits, bit = E.bit;
    var qx = px + nx, qy = py + ny, ax = px - nx, ay = py - ny, bx = qx + nx, by = qy + ny;
    if (qx < 0 || qy < 0 || qx >= w || qy >= h || ax < 0 || ay < 0 || ax >= w || ay >= h) return 0;
    if (!(bits[(ay + 1) * PW + ax + 1] & bit)) return 0;
    if (bx >= 0 && by >= 0 && bx < w && by < h && (bits[(by + 1) * PW + bx + 1] & bit)) return 0;
    var ip = py * w + px, iq = qy * w + qx, s;
    if (E.lab0[ip] !== E.label) return 0;
    if (!E.solid[iq]) s = (E.px[ip * 4 + 3] + E.px[iq * 4 + 3]) / 255 - 1;
    else {
      var lb = E.lab0[iq];
      if (lb === 255 || lb === E.label) return 0;
      var A = E.pal[E.label].ref, B = E.pal[lb].ref, vr = A[0] - B[0], vg = A[1] - B[1], vb = A[2] - B[2], d2 = vr * vr + vg * vg + vb * vb;
      if (d2 < 900) return 0;
      var c = E.px, fa = ((c[ip * 4] - B[0]) * vr + (c[ip * 4 + 1] - B[1]) * vg + (c[ip * 4 + 2] - B[2]) * vb) / d2, fb = ((c[iq * 4] - B[0]) * vr + (c[iq * 4 + 1] - B[1]) * vg + (c[iq * 4 + 2] - B[2]) * vb) / d2;
      s = (fa < 0 ? 0 : fa > 1 ? 1 : fa) + (fb < 0 ? 0 : fb > 1 ? 1 : fb) - 1;
    }
    return s < -0.5 ? -0.5 : s > 0.5 ? 0.5 : s;
  }
  /* The loop's turns → points to fit: the midpoint of each pixel edge, moved onto the true edge where the soft pixels
     tell (edgeShift); the true vertex where two straight runs of 3 px or more meet. */
  function outline(v, E) {
    var m = v.length / 2, pts = [], hard = [], i, len = new Float64Array(m);
    for (i = 0; i < m; i++) { var j = (i + 1) % m; len[i] = Math.abs(v[j * 2] - v[i * 2]) + Math.abs(v[j * 2 + 1] - v[i * 2 + 1]); }
    function isHard(k) { return len[(k + m - 1) % m] >= 3 && len[k] >= 3; }
    /* the shift of unit edge e of run k; next to a hard corner an edge takes its neighbour's (the corner blurs its own) */
    function shift(k, e) {
      if (!E) return 0;
      var L = len[k], n = (k + 1) % m;
      if (e === 0 && isHard(k)) e = 1;
      else if (e === L - 1 && isHard(n)) e = L - 2;
      var ux = (v[n * 2] - v[k * 2]) / L, uy = (v[n * 2 + 1] - v[k * 2 + 1]) / L, mx = v[k * 2] + ux * (e + 0.5), my = v[k * 2 + 1] + uy * (e + 0.5);
      return edgeShift(E, Math.round(mx - 0.5 * uy - 0.5), Math.round(my + 0.5 * ux - 0.5), uy, -ux);
    }
    for (i = 0; i < m; i++) {
      var ax = v[i * 2], ay = v[i * 2 + 1], nx = (i + 1) % m, L = len[i], ux = (v[nx * 2] - ax) / L, uy = (v[nx * 2 + 1] - ay) / L, e, s;
      if (isHard(i)) {
        var pv = (i + m - 1) % m, pl = len[pv], pux = (ax - v[pv * 2]) / pl, puy = (ay - v[pv * 2 + 1]) / pl, s1 = shift(pv, pl - 1), s2 = shift(i, 0);
        pts.push([ax + puy * s1 + uy * s2, ay - pux * s1 - ux * s2]); hard.push(1);
      }
      var list = [];
      if (L <= 8) for (e = 0; e < L; e++) list.push(e);
      else {
        var span = L - 4, k = Math.ceil(span / 4);
        list.push(0, 1);
        for (e = 0; e < k; e++) list.push(2 + Math.min(span - 1, Math.floor((e + 0.5) * span / k)));
        list.push(L - 2, L - 1);
      }
      for (e = 0; e < list.length; e++) {
        s = shift(i, list[e]);
        pts.push([ax + ux * (list[e] + 0.5) + uy * s, ay + uy * (list[e] + 0.5) - ux * s]); hard.push(0);
      }
    }
    return { pts: pts, hard: hard };
  }
  /* Low-pass along the loop without shrinking it (Taubin: a step in, a slightly larger step out). Hard corners stay put. */
  function soften(pts, hard, passes) {
    var n = pts.length, i;
    for (var p = 0; p < passes * 2; p++) {
      var out = new Array(n), f = p % 2 ? -0.53 : 0.5;
      for (i = 0; i < n; i++) {
        if (hard[i]) { out[i] = pts[i]; continue; }
        var a = pts[i ? i - 1 : n - 1], b = pts[i], c = pts[i + 1 < n ? i + 1 : 0];
        out[i] = [b[0] + f * ((a[0] + c[0]) / 2 - b[0]), b[1] + f * ((a[1] + c[1]) / 2 - b[1])];
      }
      pts = out;
    }
    return pts;
  }
  /* Even spacing along the loop (hard corners kept): the fit's tangents then come from points a few pixels apart. */
  function respace(pts, hard, sp) {
    var n = pts.length, out = [], flags = [], i, carry = 0;
    if (!(sp > 1.05)) return { pts: pts, hard: hard };
    for (i = 0; i < n; i++) {
      var a = pts[i], b = pts[i + 1 < n ? i + 1 : 0], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.sqrt(dx * dx + dy * dy);
      if (hard[i]) { out.push(a); flags.push(1); carry = 0; }
      else if (!out.length) { out.push(a); flags.push(0); carry = 0; }
      var d = sp - carry;
      while (d < len - 1e-9) { out.push([a[0] + dx * d / len, a[1] + dy * d / len]); flags.push(0); d += sp; }
      carry = len - (d - sp);
      if (hard[i + 1 < n ? i + 1 : 0] && out.length > 1) {   /* no sample right next to a hard corner */
        var l = out[out.length - 1];
        if (!flags[flags.length - 1] && (l[0] - b[0]) * (l[0] - b[0]) + (l[1] - b[1]) * (l[1] - b[1]) < sp * sp * 0.16) { out.pop(); flags.pop(); }
      }
    }
    return { pts: out, hard: flags };
  }
  /* Where the loop is straightest, so the fit never starts on a corner. */
  function calmest(pts, k) {
    var n = pts.length;
    if (n < 4 * k + 2) return 0;
    var dev = new Float64Array(n), i;
    for (i = 0; i < n; i++) {
      var a = pts[(i + n - k) % n], b = pts[(i + k) % n], p = pts[i], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
      var cr = (p[0] - a[0]) * dy - (p[1] - a[1]) * dx;
      dev[i] = l2 > 1e-9 ? cr * cr / l2 : 1e6;
      if (l2 < k * k * 0.5) dev[i] += 1e3;   /* a hairpin: the two ends nearly meet */
    }
    var best = 0, bs = Infinity;
    for (i = 0; i < n; i++) {
      var s = dev[(i + n - 2 * k) % n] + dev[(i + n - k) % n] + dev[i] + dev[(i + k) % n] + dev[(i + 2 * k) % n];
      if (s < bs - 1e-12) { bs = s; best = i; }
    }
    return best;
  }
  /* A line through points (total least squares): [px, py, dx, dy], or null. */
  function lineThrough(list) {
    var n = list.length, mx = 0, my = 0, i;
    if (n < 3) return null;
    for (i = 0; i < n; i++) { mx += list[i][0]; my += list[i][1]; }
    mx /= n; my /= n;
    var sxx = 0, sxy = 0, syy = 0;
    for (i = 0; i < n; i++) { var dx = list[i][0] - mx, dy = list[i][1] - my; sxx += dx * dx; sxy += dx * dy; syy += dy * dy; }
    if (sxx + syy < 1e-9) return null;
    var th = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    return [mx, my, Math.cos(th), Math.sin(th)];
  }
  /* Corners between two straight sides move to where the sides cross, each side refitted through its own points
     (the points near a corner are left out: they are where the pixel grid blunts a tip). */
  function sharpen(path, pts) {
    var A = path.pts, n = A.length, np = pts.length, i;
    if (n < 3) return;
    var at = {}, idx = new Int32Array(n);
    for (i = 0; i < np; i++) at[pts[i][0] + ',' + pts[i][1]] = i;
    for (i = 0; i < n; i++) { var hit = at[A[i].x + ',' + A[i].y]; idx[i] = hit == null ? -1 : hit; }
    var sides = new Array(n);
    for (i = 0; i < n; i++) {
      var a = A[i], b = A[(i + 1) % n], ia = idx[i], ib = idx[(i + 1) % n];
      sides[i] = null;
      if (a.ho || b.hi || ia < 0 || ib < 0 || ia === ib) continue;
      var len = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)), trim = Math.min(4, len * 0.2), t2 = trim * trim, list = [];
      for (var j = ia, guard = 0; guard <= np; j = (j + 1) % np, guard++) {
        var p = pts[j], da = (p[0] - a.x) * (p[0] - a.x) + (p[1] - a.y) * (p[1] - a.y), db = (p[0] - b.x) * (p[0] - b.x) + (p[1] - b.y) * (p[1] - b.y);
        if (da >= t2 && db >= t2) list.push(p);
        if (j === ib) break;
      }
      sides[i] = lineThrough(list);
      if (sides[i]) sides[i].push(len);
    }
    for (i = 0; i < n; i++) {
      var s1 = sides[(i + n - 1) % n], s2 = sides[i], c = A[i];
      if (!s1 || !s2 || c.hi || c.ho) continue;
      var den = s1[2] * s2[3] - s1[3] * s2[2];
      if (Math.abs(den) < 0.17) continue;   /* nearly parallel sides have no useful crossing */
      var u = ((s2[0] - s1[0]) * s2[3] - (s2[1] - s1[1]) * s2[2]) / den, x = s1[0] + s1[2] * u, y = s1[1] + s1[3] * u;
      var reach = clamp(Math.min(s1[4], s2[4]) * 0.2, 1.5, 4);   /* a thin tip is blunted by a few pixels; short sides move less */
      if ((x - c.x) * (x - c.x) + (y - c.y) * (y - c.y) > reach * reach) continue;
      c.x = x; c.y = y;
    }
  }
  /* One cubic through points P with fixed end directions (t1 leaving the first point, t2 leaving the last one backwards):
     least squares for the two handle lengths, the points' places along the curve improved by Newton steps. */
  function fitCubic(P, t1, t2) {
    var n = P.length, p0 = P[0], p3 = P[n - 1], u = new Float64Array(n), tot = 0, i, best = null;
    for (i = 1; i < n; i++) { tot += Math.sqrt((P[i][0] - P[i - 1][0]) * (P[i][0] - P[i - 1][0]) + (P[i][1] - P[i - 1][1]) * (P[i][1] - P[i - 1][1])); u[i] = tot; }
    if (!(tot > 0) || n < 3) return null;
    for (i = 1; i < n; i++) u[i] /= tot;
    var len = Math.sqrt((p3[0] - p0[0]) * (p3[0] - p0[0]) + (p3[1] - p0[1]) * (p3[1] - p0[1]));
    for (var it = 0; it < 6; it++) {
      var c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0, t, s;
      for (i = 0; i < n; i++) {
        t = u[i]; s = 1 - t;
        var b0 = s * s * s, b1 = 3 * s * s * t, b2 = 3 * s * t * t, b3 = t * t * t;
        var a1x = t1[0] * b1, a1y = t1[1] * b1, a2x = t2[0] * b2, a2y = t2[1] * b2;
        var tx = P[i][0] - (p0[0] * (b0 + b1) + p3[0] * (b2 + b3)), ty = P[i][1] - (p0[1] * (b0 + b1) + p3[1] * (b2 + b3));
        c00 += a1x * a1x + a1y * a1y; c01 += a1x * a2x + a1y * a2y; c11 += a2x * a2x + a2y * a2y;
        x0 += a1x * tx + a1y * ty; x1 += a2x * tx + a2y * ty;
      }
      var det = c00 * c11 - c01 * c01, al1 = 0, al2 = 0;
      if (Math.abs(det) > 1e-12) { al1 = (x0 * c11 - x1 * c01) / det; al2 = (c00 * x1 - c01 * x0) / det; }
      if (al1 < 1e-6 * tot || al2 < 1e-6 * tot || al1 > 3 * tot || al2 > 3 * tot) { if (!len) return best; al1 = al2 = len / 3; }
      var c1x = p0[0] + t1[0] * al1, c1y = p0[1] + t1[1] * al1, c2x = p3[0] + t2[0] * al2, c2y = p3[1] + t2[1] * al2, worst = 0;
      for (i = 1; i < n - 1; i++) {
        t = u[i]; s = 1 - t;
        var qx = s * s * s * p0[0] + 3 * s * s * t * c1x + 3 * s * t * t * c2x + t * t * t * p3[0] - P[i][0];
        var qy = s * s * s * p0[1] + 3 * s * s * t * c1y + 3 * s * t * t * c2y + t * t * t * p3[1] - P[i][1];
        var e = qx * qx + qy * qy;
        if (e > worst) worst = e;
        var dx = 3 * (s * s * (c1x - p0[0]) + 2 * s * t * (c2x - c1x) + t * t * (p3[0] - c2x)), dy = 3 * (s * s * (c1y - p0[1]) + 2 * s * t * (c2y - c1y) + t * t * (p3[1] - c2y));
        var ex = 6 * (s * (c2x - 2 * c1x + p0[0]) + t * (p3[0] - 2 * c2x + c1x)), ey = 6 * (s * (c2y - 2 * c1y + p0[1]) + t * (p3[1] - 2 * c2y + c1y));
        var den = dx * dx + dy * dy + qx * ex + qy * ey;
        if (Math.abs(den) > 1e-12) u[i] = clamp(t - (qx * dx + qy * dy) / den, 0, 1);
      }
      if (!best || worst < best.err) best = { c1: [c1x, c1y], c2: [c2x, c2y], err: worst };
    }
    return best;
  }
  function unitOf(ax, ay) { var l = Math.sqrt(ax * ax + ay * ay); return l > 1e-12 ? [ax / l, ay / l] : null; }
  /* Fewer anchors, better curves, after LE.vector.fit:
     1. a stretch between two corners whose points lie on one line becomes one straight side (the fit splits a side when
        the corner point sits a little off it);
     2. smooth joins take their direction from the points a few steps either side;
     3. two pieces that one cubic can replace, with room to spare, become one;
     4. every curve is refitted between its final ends. */
  function economise(path, pts, tol) {
    var A = path.pts, np = pts.length, at = {}, idx = [], i, j, drops = 0;
    if (A.length < 2) return;
    for (i = 0; i < np; i++) at[pts[i][0] + ',' + pts[i][1]] = i;
    for (i = 0; i < A.length; i++) { var hit = at[A[i].x + ',' + A[i].y]; if (hit == null) return; idx.push(hit); }
    for (i = 0; i < A.length; i++) if (idx[(i + 1) % A.length] <= idx[i]) drops++;
    if (drops !== 1) return;   /* a loop that passes one point twice: leave it as fitted */
    function span(a, b) { var out = [], k = idx[a]; for (var g = 0; g <= np; g++) { out.push(pts[k]); if (k === idx[b] && g) break; k = k + 1 < np ? k + 1 : 0; } return out; }
    function wrap(k) { var n = A.length; return ((k % n) + n) % n; }
    function dirOut(k) { var a = A[k], b = A[wrap(k + 1)]; return a.ho ? unitOf(a.ho[0] - a.x, a.ho[1] - a.y) : unitOf(b.x - a.x, b.y - a.y); }
    function dirIn(k) { var a = A[k], b = A[wrap(k - 1)]; return a.hi ? unitOf(a.x - a.hi[0], a.y - a.hi[1]) : unitOf(a.x - b.x, a.y - b.y); }
    function smoothAt(k) { var v1 = dirIn(k), v2 = dirOut(k); return !!(v1 && v2 && v1[0] * v2[0] + v1[1] * v2[1] > 0.985); }
    /* 1 */
    var corners = [];
    for (j = 0; j < A.length; j++) if (!smoothAt(j)) corners.push(j);
    if (corners.length >= 2) {
      var kill = {}, lim = Math.max(0.35, 0.6 * tol);
      corners.forEach(function (c0, ci) {
        var c1 = corners[(ci + 1) % corners.length], a = A[c0], b = A[c1];
        if (wrap(c0 + 1) === c1 && !a.ho && !b.hi) return;
        var P = span(c0, c1), len = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)), trim = Math.min(4, len * 0.2), t2 = trim * trim, list = [];
        for (var q = 0; q < P.length; q++) {
          var da = (P[q][0] - a.x) * (P[q][0] - a.x) + (P[q][1] - a.y) * (P[q][1] - a.y), db = (P[q][0] - b.x) * (P[q][0] - b.x) + (P[q][1] - b.y) * (P[q][1] - b.y);
          if (da >= t2 && db >= t2) list.push(P[q]);
        }
        var ln = lineThrough(list);
        if (!ln) return;
        function off(x, y) { return Math.abs((x - ln[0]) * ln[3] - (y - ln[1]) * ln[2]); }
        for (q = 0; q < list.length; q++) if (off(list[q][0], list[q][1]) > lim) return;
        if (off(a.x, a.y) > 2.5 || off(b.x, b.y) > 2.5) return;
        a.ho = null; b.hi = null;
        for (var k = wrap(c0 + 1); k !== c1; k = wrap(k + 1)) kill[k] = 1;
      });
      for (j = A.length - 1; j >= 0; j--) if (kill[j]) { A.splice(j, 1); idx.splice(j, 1); }
    }
    /* 2 */
    var n = A.length;
    for (j = 0; j < n; j++) {
      var a0 = A[j];
      if (!a0.hi || !a0.ho || !smoothAt(j)) continue;
      var gp = (idx[j] - idx[(j + n - 1) % n] + np) % np || np, gn = (idx[(j + 1) % n] - idx[j] + np) % np || np, m = Math.min(12, gp >> 1, gn >> 1, Math.max(1, Math.round(Math.min(gp, gn) / 4)));
      if (m < 1) continue;
      var f = pts[(idx[j] + m) % np], bk = pts[(idx[j] - m + np) % np], d = unitOf(f[0] - bk[0], f[1] - bk[1]);
      if (!d || d[0] * (a0.ho[0] - a0.x) + d[1] * (a0.ho[1] - a0.y) <= 0) continue;
      var l1 = Math.sqrt((a0.x - a0.hi[0]) * (a0.x - a0.hi[0]) + (a0.y - a0.hi[1]) * (a0.y - a0.hi[1])), l2 = Math.sqrt((a0.ho[0] - a0.x) * (a0.ho[0] - a0.x) + (a0.ho[1] - a0.y) * (a0.ho[1] - a0.y));
      a0.hi = [a0.x - d[0] * l1, a0.y - d[1] * l1]; a0.ho = [a0.x + d[0] * l2, a0.y + d[1] * l2];
    }
    /* 3 */
    var e2 = tol * tol * 0.49, changed = true, sweeps = 0;
    while (changed && sweeps++ < 4 && A.length > 2) {
      changed = false;
      for (j = 0; j < A.length && A.length > 2; j++) {
        if (!smoothAt(j)) continue;
        var pi = wrap(j - 1), ni = wrap(j + 1), t1 = dirOut(pi), tb = dirIn(ni);
        if (!t1 || !tb || pi === ni) continue;
        var P = span(pi, ni);
        if (P.length > 700) continue;
        var one = fitCubic(P, t1, [-tb[0], -tb[1]]);
        if (!one || one.err > e2) continue;
        A[pi].ho = one.c1; A[ni].hi = one.c2;
        A.splice(j, 1); idx.splice(j, 1); j--; changed = true;
      }
    }
    /* 4 */
    for (j = 0; j < A.length; j++) {
      var s0 = A[j], s1 = A[wrap(j + 1)];
      if (!s0.ho || !s1.hi || s0 === s1) continue;
      var u1 = unitOf(s0.ho[0] - s0.x, s0.ho[1] - s0.y), u2 = unitOf(s1.hi[0] - s1.x, s1.hi[1] - s1.y);
      if (!u1 || !u2) continue;
      var again = fitCubic(span(j, wrap(j + 1)), u1, u2);
      if (again && again.err <= tol * tol) { s0.ho = again.c1; s1.hi = again.c2; }
    }
  }
  function fitLoop(lp, tol, corner, E) {
    var o = outline(lp.v, E), pts = soften(o.pts, o.hard, 3), per = 0, pi;
    if (pts.length >= 24) pts = respace(pts, o.hard, clamp(pts.length / 48, 1, 2)).pts;
    var n = pts.length;
    for (pi = 0; pi < n; pi++) { var pa = pts[pi], pb = pts[pi + 1 < n ? pi + 1 : 0]; per += Math.sqrt((pb[0] - pa[0]) * (pb[0] - pa[0]) + (pb[1] - pa[1]) * (pb[1] - pa[1])); }
    if (n < 4) return null;
    /* small shapes get a tighter fit: a 1 px error is nothing on a big curve and a dent in a small one */
    var size = Math.sqrt(Math.abs(lp.area)), t = clamp(tol * size / 120, Math.min(0.45, tol), tol);
    var win = Math.max(1.6, Math.min(Math.max(3, 2.2 * t), per / 10));
    var st = calmest(pts, Math.max(2, Math.ceil(win * 2 * n / (per || 1))));
    if (st) pts = pts.slice(st).concat(pts.slice(0, st));
    var path = V().fit(pts, { closed: true, tolerance: t, corner: corner, window: win });
    var A = path.pts;
    if (A.length > 3) {   /* a corner found on both sides of the seam is one corner */
      var a = A[0], z = A[A.length - 1];
      if ((a.x - z.x) * (a.x - z.x) + (a.y - z.y) * (a.y - z.y) < 0.6 && !z.ho && !a.hi) { a.hi = z.hi; A.pop(); }
    }
    if (A.length < 2 || (A.length === 2 && !A[0].ho && !A[0].hi && !A[1].ho && !A[1].hi)) return null;
    economise(path, pts, t);
    sharpen(path, pts);
    return path;
  }
  function scalePath(path, kx, ky) {
    function r(v) { return Math.round(v * 100) / 100; }
    return { closed: true, pts: path.pts.map(function (a) { return { x: r(a.x * kx), y: r(a.y * ky), hi: a.hi ? [r(a.hi[0] * kx), r(a.hi[1] * ky)] : null, ho: a.ho ? [r(a.ho[0] * kx), r(a.ho[1] * ky)] : null }; }) };
  }
  function places(width, height) { return Math.max(width, height) >= 1000 ? 1 : 2; }
  function toD(layer, decimals) { return V().toD(layer.paths, decimals == null ? 2 : decimals); }

  /* ---------- The run: steps kept per picture, so a changed option redoes only what depends on it ---------- */
  var STEPS = ['work', 'clean', 'quant', 'regions', 'loops'];
  function step(S, name, key, fn) {
    var hit = S.st[name], t0 = now();
    if (hit && hit.key === key) return hit.value;
    for (var i = STEPS.indexOf(name); i < STEPS.length; i++) delete S.st[STEPS[i]];
    var value = fn();
    S.st[name] = { key: key, value: value };
    S.took[name] = Math.round(now() - t0);
    return value;
  }
  async function pipeline(S, o, ctl) {
    var t0 = now(), src = S.src;
    S.took = {};
    if (!src || !src.data || !(src.width > 0) || !(src.height > 0) || src.data.length < src.width * src.height * 4) throw fail('small', 'There is no picture to trace.');
    if (Math.max(src.width, src.height) < 16 || Math.min(src.width, src.height) < 4) throw fail('small', 'This picture is too small to trace.');
    ctl.progress(0.02, 'size');
    var work = step(S, 'work', o.maxSize + '|' + o.alphaThreshold, function () { return stageWork(src, o); });
    if (!work.count) throw fail('empty', 'This picture is fully transparent.', 'transparent');
    await ctl.tick(); ctl.progress(0.1, 'clean');
    var clean = step(S, 'clean', o.noise + '|' + o.mode, function () { return stageClean(work, o); });
    await ctl.tick(); ctl.progress(0.28, 'colors');
    var q = step(S, 'quant', o.mode === 'bw' ? 'bw|' + o.threshold : 'c|' + o.colors + '|' + o.merge, function () { return o.mode === 'bw' ? quantBw(work, clean.px, o) : quantColor(work, clean.px, o); });
    await ctl.tick(); ctl.progress(0.42, 'regions');
    var reg = step(S, 'regions', o.detail + '|' + o.removeBackground, function () { return stageRegions(work, q, o); });
    if (!reg.left) throw fail('empty', 'Nothing is left once the background colour is removed.', 'background');
    await ctl.tick(); ctl.progress(0.52, 'outlines');
    var lo = step(S, 'loops', '-', function () { return stageLoops(work, reg); });
    await ctl.tick(); ctl.progress(0.6, 'curves');
    var tFit = now();

    var tol = tolerance(o), corner = cornerAngle(o), kx = work.kx, ky = work.ky, dec = places(src.width, src.height);
    var maxD = (V().MAX_D || 600000) * 0.8, total = 0, reduced = 0, drop = 2, layers, shapes, all = 0, done;
    lo.layers.forEach(function (l) { all += l.loops.length; });
    for (;;) {
      layers = []; total = 0; shapes = 0; done = 0;
      var over = false;
      for (var li = 0; li < lo.layers.length; li++) {
        var L = lo.layers[li], paths = [], pts = 0;
        var E = { w: work.w, h: work.h, PW: lo.PW, bits: lo.bits, bit: L.bit, label: L.label, lab0: reg.lab0, solid: work.solid, px: clean.soft, pal: q.pal };
        for (var k = 0; k < L.loops.length; k++) {
          var lp = L.loops[k];
          done++;
          if (Math.abs(lp.area) < drop) continue;
          var path = fitLoop(lp, tol, corner, E);
          if (!path) continue;
          /* Nothing may bulge past the picture's own edges: every point and handle stays inside its box, so the traced
             shapes sit exactly over the photo (a cubic never leaves the hull of its four points). */
          paths.push(V().map([scalePath(path, kx, ky)], function (x, y) { return [Math.max(0, Math.min(src.width, x)), Math.max(0, Math.min(src.height, y))]; })[0]);
          pts += path.pts.length;
          if (lp.area > 0) shapes++;
          if ((done & 15) === 0) { var wait = ctl.tick(); if (wait) { await wait; ctl.progress(0.6 + 0.38 * done / (all || 1), 'curves'); } }
        }
        if (!paths.length) continue;
        var rgb = q.pal[L.label].rgb, layer = { color: hex(rgb[0], rgb[1], rgb[2]), paths: paths, area: Math.round(L.area * kx * ky), points: pts };
        if (V().toD(paths, dec).length > maxD) over = true;
        total += pts;
        layers.push(layer);
      }
      if ((total <= o.maxPoints && !over) || reduced >= 6) break;
      reduced++;
      tol *= 1.6;
      if (reduced > 1) drop *= 4;
    }
    if (!layers.length) throw fail('empty', 'Nothing is left to trace.', o.removeBackground ? 'background' : 'transparent');
    ctl.progress(1, 'done');
    S.took.curves = Math.round(now() - tFit);
    return {
      width: src.width, height: src.height, layers: layers,
      stats: { shapes: shapes, points: total, ms: Math.round(now() - t0), colors: layers.length, background: reg.background, threshold: q.threshold, tolerance: Math.round(tol * 100) / 100, reduced: reduced, work: [work.w, work.h], worker: IS_WORKER, steps: S.took }
    };
  }

  /* ---------- Running it: in a worker made from this file, else in slices here ---------- */
  var SEQ = 0, ACTIVE = null, KEYS = typeof WeakMap === 'function' ? new WeakMap() : null, KEYSEQ = 0;
  var WK = null, WKdead = false, WKkey = 0, LOCAL = null;
  function cancelled() { return fail('cancelled', 'Cancelled.'); }
  function keyOf(img) {
    if (!KEYS) return ++KEYSEQ;
    var k = KEYS.get(img);
    if (!k) { k = ++KEYSEQ; KEYS.set(img, k); }
    return k;
  }
  function asImage(image) {
    if (image && image.data && image.width && image.height) return image;
    if (image && typeof image.getContext === 'function') { var x = image.getContext('2d'); return x.getImageData(0, 0, image.width, image.height); }
    throw fail('small', 'There is no picture to trace.');
  }
  function controller(alive, slice, onProgress) {
    var last = now();
    return {
      progress: function (f, stage) { if (alive() && onProgress) { try { onProgress(f, stage); } catch (e) { /* a listener's own error */ } } },
      /* Returns nothing while the slice has time left; otherwise a promise that lets other work in, and throws if a newer run took over. */
      tick: function () {
        if (!alive()) throw cancelled();
        if (now() - last < slice) return null;
        return new Promise(function (res, rej) { setTimeout(function () { last = now(); if (alive()) res(); else rej(cancelled()); }, 0); });
      }
    };
  }
  function runLocal(job, img, o) {
    if (!LOCAL || LOCAL.key !== job.key) LOCAL = { key: job.key, src: img, st: {} };
    /* On the page itself (no worker) the working picture is smaller, so no single step holds the page for long. */
    var opts = HAS_DOM ? Object.assign({}, o, { maxSize: Math.min(o.maxSize, 800) }) : o;
    var ctl = controller(function () { return ACTIVE === job; }, 12, job.onProgress);
    return new Promise(function (res) { setTimeout(res, 0); }).then(function () { return pipeline(LOCAL, opts, ctl); });
  }
  function worker() {
    if (WK || WKdead || !SRC || typeof Worker !== 'function') return WK;
    try { WK = new Worker(SRC); } catch (e) { WKdead = true; return null; }
    WK.onmessage = function (e) {
      var d = e.data || {}, job = ACTIVE;
      if (!job || d.id !== job.id) return;
      if (d.type === 'progress') { if (job.onProgress) { try { job.onProgress(d.f, d.stage); } catch (err) { /* a listener's own error */ } } }
      else if (d.type === 'done') job.finish(null, d.result);
      else if (d.type === 'error') { if (d.code === 'nosrc') { WKkey = 0; job.start(); } else job.finish(fail(d.code || 'failed', d.message || 'The trace did not work.', d.reason)); }
    };
    WK.onerror = function (e) {
      if (e && e.preventDefault) e.preventDefault();
      WKdead = true; WKkey = 0;
      try { WK.terminate(); } catch (err) { /* already gone */ }
      WK = null;
      if (ACTIVE) ACTIVE.start();   /* carry on without the worker */
    };
    return WK;
  }
  function run(image, options, onProgress) {
    var img, o = cleanOptions(options);
    try { img = asImage(image); } catch (e) { return Promise.reject(e); }
    if (ACTIVE) { var old = ACTIVE; ACTIVE = null; old.reject(cancelled()); }
    return new Promise(function (resolve, reject) {
      var job = ACTIVE = { id: ++SEQ, key: keyOf(img), onProgress: onProgress, reject: reject };
      job.finish = function (err, result) {
        if (ACTIVE !== job) return;
        ACTIVE = null;
        if (err) reject(err); else resolve(result);
      };
      job.start = function () {
        var w = worker();
        if (!w) { runLocal(job, img, o).then(function (r) { job.finish(null, r); }, function (e) { job.finish(e); }); return; }
        try {
          if (WKkey !== job.key) {
            var copy = new Uint8ClampedArray(img.data);
            w.postMessage({ type: 'run', id: job.id, key: job.key, options: o, image: { width: img.width, height: img.height, data: copy } }, [copy.buffer]);
            WKkey = job.key;
          } else w.postMessage({ type: 'run', id: job.id, key: job.key, options: o });
        } catch (e) { WKdead = true; WK = null; WKkey = 0; job.start(); }
      };
      job.start();
    });
  }
  function cancel() {
    if (!ACTIVE) return;
    var old = ACTIVE; ACTIVE = null;
    if (WK) { try { WK.postMessage({ type: 'cancel' }); } catch (e) { /* the worker is gone */ } }
    old.reject(cancelled());
  }

  function toSvg(result, opts) {
    opts = opts || {};
    if (!result || !result.layers) return '';
    var dec = opts.decimals == null ? places(result.width, result.height) : opts.decimals, w = Math.round(result.width), h = Math.round(result.height);
    var out = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">\n';
    result.layers.forEach(function (l) {
      var d = V().toD(l.paths, dec);
      if (d) out += '<path fill="' + (/^#[0-9a-f]{6}$/i.test(l.color) ? l.color : '#000000') + '" fill-rule="evenodd" d="' + d + '"/>\n';
    });
    return out + '</svg>\n';
  }

  LE.trace = {
    run: run, cancel: cancel, toSvg: toSvg, toD: toD,
    presets: function () { return JSON.parse(JSON.stringify(PRESETS)); },
    options: cleanOptions,
    defaults: function () { return cleanOptions({}); },
    /* for tests and tools */
    _lab: { toLab: toLab, fromLab: fromLab }, _busy: function () { return !!ACTIVE; }, _usesWorker: function () { return !!WK && !WKdead; }
  };
  if (typeof module === 'object' && module.exports) module.exports = LE.trace;

  /* As a worker: one picture is kept between runs; a newer run (or cancel) ends the one in progress at its next pause. */
  if (IS_WORKER) {
    var SESSION = null, CURRENT = 0;
    global.onmessage = function (e) {
      var d = e.data || {};
      if (d.type === 'cancel') { CURRENT = 0; return; }
      if (d.type !== 'run') return;
      var id = d.id;
      CURRENT = id;
      if (d.image) SESSION = { key: d.key, src: d.image, st: {} };
      if (!SESSION || SESSION.key !== d.key) { global.postMessage({ id: id, type: 'error', code: 'nosrc' }); return; }
      var ctl = controller(function () { return CURRENT === id; }, 40, function (f, stage) { global.postMessage({ id: id, type: 'progress', f: f, stage: stage }); });
      pipeline(SESSION, d.options, ctl).then(function (result) {
        if (CURRENT === id) global.postMessage({ id: id, type: 'done', result: result });
      }, function (err) {
        if (CURRENT === id && !(err && err.code === 'cancelled')) global.postMessage({ id: id, type: 'error', code: (err && err.code) || 'failed', message: (err && err.message) || '', reason: err && err.reason });
      });
    };
  }
})(typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : typeof globalThis !== 'undefined' ? globalThis : this);

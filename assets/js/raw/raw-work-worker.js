/* Worker for RAW working copies (Expert step X5). Our own code. Turns a decode (camera-native linear RGB, black removed, sensor white = 1)
 * into the scene-referred picture LE.fx develops: upright, reduced to the working size, highlights reconstructed with the as-shot
 * white balance, converted with the camera's matrices to linear Rec. 709 / sRGB primaries (unbounded), baseline exposure applied.
 *
 * In:  { id, cmd: 'work', data: ArrayBuffer, format: 'f16'|'f32', width, height, meta, opts: { orientation, cap, recovery, matrix, baseline, estimate } }
 *      { id, cmd: 'ca', data: ArrayBuffer (Float32 RGB), width, height }                       -> lateral CA estimate on a small copy
 *      { id, cmd: 'stats', data, width, height, noise?, white? }                               -> luminance percentiles (for auto tone); with noise: true also stats.noise
 * stats.noise = { a, b, chroma, blocks }: luminance noise variance = a * Y + b in the working copy's own units and pixels (see noiseStats).
 * Out: { id, ok: true, result } (the pixel buffer is transferred) | { id, progress } | { id, ok: false, error }
 */
'use strict';
importScripts('raw-core.js', 'raw-develop.js');
var HALF = null;
function halfLUT() { if (HALF) return HALF; HALF = new Float32Array(65536); for (var i = 0; i < 65536; i++) HALF[i] = LERawCore.halfToFloat(i); return HALF; }
function toF32(buf, format) {
  if (format === 'f32') return new Float32Array(buf);
  if (format === 'u16') { var u = new Uint16Array(buf), o = new Float32Array(u.length); for (var i = 0; i < u.length; i++) o[i] = u[i] / 16384; return o; }
  var h = new Uint16Array(buf), t = halfLUT(), f = new Float32Array(h.length);
  for (var j = 0; j < h.length; j++) { var v = t[h[j]]; f[j] = v === v && isFinite(v) ? v : 0; }
  return f;
}
/* Area-average resampling, separable (exact box integration of the source over each target pixel). RGB interleaved. */
function resample(src, w, h, tw, th) {
  if (tw === w && th === h) return src;
  function axis(n, tn) { // for each target index: list of [srcIndex, weight]
    var out = [], k = n / tn;
    for (var i = 0; i < tn; i++) { var a = i * k, b = a + k, s = Math.floor(a), e = Math.min(n, Math.ceil(b)), lst = []; for (var j = s; j < e; j++) { var wgt = Math.min(b, j + 1) - Math.max(a, j); if (wgt > 1e-9) lst.push(j, wgt / k); } out.push(lst); }
    return out;
  }
  var ax = axis(w, tw), ay = axis(h, th), tmp = new Float32Array(tw * h * 3), out = new Float32Array(tw * th * 3), x, y, q;
  for (y = 0; y < h; y++) { var row = y * w * 3, orow = y * tw * 3; for (x = 0; x < tw; x++) { var l = ax[x], r = 0, g = 0, b = 0; for (q = 0; q < l.length; q += 2) { var o = row + l[q] * 3, wt = l[q + 1]; r += src[o] * wt; g += src[o + 1] * wt; b += src[o + 2] * wt; } tmp[orow + x * 3] = r; tmp[orow + x * 3 + 1] = g; tmp[orow + x * 3 + 2] = b; } }
  for (y = 0; y < th; y++) { var ly = ay[y], oo = y * tw * 3; for (x = 0; x < tw; x++) { var r2 = 0, g2 = 0, b2 = 0; for (q = 0; q < ly.length; q += 2) { var o2 = (ly[q] * tw + x) * 3, w2 = ly[q + 1]; r2 += tmp[o2] * w2; g2 += tmp[o2 + 1] * w2; b2 += tmp[o2 + 2] * w2; } out[oo + x * 3] = r2; out[oo + x * 3 + 1] = g2; out[oo + x * 3 + 2] = b2; } }
  return out;
}
function fitSize(w, h, cap) { if (!cap || Math.max(w, h) <= cap) return [w, h]; var k = cap / Math.max(w, h); return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]; }
/* Grey-world on near-neutral pixels (after the as-shot balance), in camera space: the camera's response to the scene's average light. */
function autoNeutral(cam, n, gains) {
  var sr = 0, sg = 0, sb = 0, cnt = 0, step = Math.max(1, Math.floor(n / 200000));
  for (var pass = 0; pass < 2; pass++) {
    sr = sg = sb = cnt = 0;
    for (var i = 0; i < n; i += step) {
      var r = cam[i * 3], g = cam[i * 3 + 1], b = cam[i * 3 + 2];
      if (r >= 0.98 || g >= 0.98 || b >= 0.98) continue;
      var R = r * gains[0], G = g * gains[1], B = b * gains[2], mx = Math.max(R, G, B), mn = Math.min(R, G, B);
      if (mx < 0.02) continue;
      var sat = (mx - mn) / mx; if (sat > (pass ? 0.25 : 0.5)) continue;
      var w = 1 - sat; sr += R * w; sg += G * w; sb += B * w; cnt += w;
    }
    if (cnt > 50) { gains = [gains[0] * sg / sr, gains[1], gains[2] * sg / sb]; }
  }
  return [1 / gains[0], 1 / gains[1], 1 / gains[2]].map(function (v, k, a) { return v / Math.max(a[0], a[1], a[2]); });
}
function lumaStats(rgb, n) {
  var step = Math.max(1, Math.floor(n / 250000)), L = [];
  for (var i = 0; i < n; i += step) { var y = 0.2126 * rgb[i * 3] + 0.7152 * rgb[i * 3 + 1] + 0.0722 * rgb[i * 3 + 2]; L.push(Math.log2(Math.max(y, 1e-6))); }
  L.sort(function (a, b) { return a - b; });
  function q(p) { return L[Math.min(L.length - 1, Math.floor(p * L.length))]; }
  var s = 0; for (var j = 0; j < L.length; j++) s += L[j];
  return { p1: q(0.01), p5: q(0.05), p25: q(0.25), p50: q(0.5), p75: q(0.75), p95: q(0.95), p99: q(0.99), p999: q(0.999), meanLog: s / L.length, n: L.length };
}
/* Noise of the working copy, from the picture itself (our own code; the method follows Foi, Trimeche, Katkovnik and Egiazarian 2008,
   "Practical Poissonian-Gaussian noise modeling and fitting for single-image raw data"): sensor noise has a variance that is affine
   in the signal, var(Y) = a * Y + b (photon noise plus read noise).
   1. Sampled 8 x 8 blocks of luminance each give a mean and the variance left after removing their best-fit plane (shading does
      not count), split into the part inside 2 x 2 cells (fine) and the part between cells (coarse, scaled to the same expectation).
   2. Smooth blocks: noise has a fixed coarse-to-fine ratio (1 when white, a little more after demosaicing), while texture and edges
      have much more coarse than fine energy. The ratio's lower quartile over the picture is taken as the noise's own, and blocks up
      to 1.6 times that are kept.
   3. Kept blocks are grouped by brightness; each group's median variance is one point, and a weighted line through the points that
      distrusts points above it (leftover texture only ever adds variance) gives a and b, both >= 0.
   chroma: standard deviation of the colour-difference noise (R - Y and B - Y, pooled) at Y = 0.18, by the same method.
   white: the luminance sensor white maps to (blocks near it are clipped and left out). Reads about 1.5 million samples at most. */
function noiseStats(rgb, w, h, white) {
  var B = 8, nbx = Math.floor(w / B), nby = Math.floor(h / B), none = { a: 0, b: 0, chroma: 0, blocks: 0 };
  if (nbx < 4 || nby < 4) return none;
  var st = Math.max(1, Math.ceil(Math.sqrt(nbx * nby / 24000))), cap = Math.ceil(nbx / st) * Math.ceil(nby / st);
  var ms = new Float64Array(cap), vs = new Float64Array(cap), cs = new Float64Array(cap), rs = new Float64Array(cap), n = 0, top = 0.8 * (white > 0 ? white : 1), k;
  var cell = new Float64Array(16);
  for (var by = 0; by < nby; by += st) for (var bx = 0; bx < nbx; bx += st) {
    var s = 0, s2 = 0, sx = 0, sy = 0, mx = -1e9, r1 = 0, r2 = 0, rx = 0, ry = 0, b1 = 0, b2 = 0, bxs = 0, bys = 0, bad = false;
    for (k = 0; k < 16; k++) cell[k] = 0;
    for (var j = 0; j < B; j++) {
      var o = ((by * B + j) * w + bx * B) * 3, dy = j - 3.5;
      for (var i = 0; i < B; i++, o += 3) {
        var R = rgb[o], G = rgb[o + 1], Bl = rgb[o + 2], y = 0.2126 * R + 0.7152 * G + 0.0722 * Bl, dx = i - 3.5, cr = R - y, cb = Bl - y;
        if (!(y === y)) { bad = true; break; }
        s += y; s2 += y * y; sx += dx * y; sy += dy * y; if (y > mx) mx = y; cell[(j >> 1) * 4 + (i >> 1)] += y;
        r1 += cr; r2 += cr * cr; rx += dx * cr; ry += dy * cr; b1 += cb; b2 += cb * cb; bxs += dx * cb; bys += dy * cb;
      }
      if (bad) break;
    }
    if (bad || mx > top) continue;
    var m = s / 64; if (m <= 0) continue;
    /* between cells: 16 cell means on a 4 x 4 grid, plane removed (13 degrees of freedom), times 4; inside cells: the rest (48) */
    var c2 = 0, cx = 0, cy = 0;
    for (k = 0; k < 16; k++) { var cm = cell[k] / 4; c2 += cm * cm; cx += ((k & 3) - 1.5) * cm; cy += ((k >> 2) - 1.5) * cm; }
    var coarse = Math.max(0, c2 - m * m * 16 - (cx * cx + cy * cy) / 20), fine = Math.max(0, s2 - 4 * c2), tot = (fine + 4 * coarse) / 61;
    ms[n] = m; vs[n] = tot; rs[n] = fine > 0 ? (4 * coarse / 13) / (fine / 48) : (coarse > 0 ? 1e9 : 1);
    cs[n] = Math.max(0, ((r2 - r1 * r1 / 64 - (rx * rx + ry * ry) / 336) + (b2 - b1 * b1 / 64 - (bxs * bxs + bys * bys) / 336)) / 122);
    n++;
  }
  if (n < 60) return none;
  function quant(a, p) { a.sort(function (x, y2) { return x - y2; }); return a[Math.min(a.length - 1, Math.floor(p * a.length))]; }
  var rmax = 1.6 * Math.max(quant(Array.prototype.slice.call(rs.subarray(0, n)), 0.25), 0.5);
  /* groups of equal width in sqrt(mean), between the 1st and 99th percentile of the kept block means */
  var kept = []; for (k = 0; k < n; k++) if (rs[k] <= rmax) kept.push(k);
  if (kept.length < 40) return none;
  var all = kept.map(function (q) { return ms[q]; }).sort(function (p, q) { return p - q; });
  var lo = Math.sqrt(all[Math.floor(0.01 * all.length)]), hi = Math.sqrt(all[Math.min(all.length - 1, Math.floor(0.99 * all.length))]), NB = 20, bins = [], pts = [];
  if (!(hi > lo)) hi = lo + 1e-6;
  for (k = 0; k < NB; k++) bins.push({ m: [], v: [], c: [] });
  kept.forEach(function (q) { var bi = Math.floor((Math.sqrt(ms[q]) - lo) / (hi - lo) * NB); if (bi < 0 || bi >= NB) return; bins[bi].m.push(ms[q]); bins[bi].v.push(vs[q]); bins[bi].c.push(cs[q]); });
  /* the median of s^2 with 61 degrees of freedom is 0.989 sigma^2 (Wilson-Hilferty); with 122, 0.995 */
  bins.forEach(function (bn) { if (bn.m.length < 8) return; pts.push({ m: quant(bn.m, 0.5), v: quant(bn.v, 0.5) / 0.989, c: quant(bn.c, 0.5) / 0.995, n: bn.m.length }); });
  if (!pts.length) return none;
  /* var = a m + b, least squares on relative errors (a variance estimate's own scatter is proportional to it); points that sit above
     the line count less on each of four rounds */
  function fit(key) {
    var a = 0, b = 0, floor = 0, i2, t;
    for (i2 = 0; i2 < pts.length; i2++) floor += pts[i2][key]; floor = Math.max(floor / pts.length * 0.05, 1e-14);
    for (var round = 0; round < 4; round++) {
      var Sw = 0, Sm = 0, Sv = 0, Smm = 0, Smv = 0;
      for (i2 = 0; i2 < pts.length; i2++) {
        t = pts[i2]; var pred = round ? Math.max(a * t.m + b, floor) : Math.max(t[key], floor), wgt = Math.min(t.n, 400) / (pred * pred);
        if (round) { var e = (t[key] - pred) / pred; if (e > 0) wgt /= 1 + (e / 0.25) * (e / 0.25); else wgt /= 1 + (e / 0.6) * (e / 0.6); }
        Sw += wgt; Sm += wgt * t.m; Sv += wgt * t[key]; Smm += wgt * t.m * t.m; Smv += wgt * t.m * t[key];
      }
      var det = Sw * Smm - Sm * Sm;
      if (pts.length >= 3 && det > 1e-9 * Sw * Smm) { a = (Sw * Smv - Sm * Sv) / det; b = (Sv - a * Sm) / Sw; } else { a = Smv / Math.max(Smm, 1e-30); b = 0; }
      if (a < 0) { a = 0; b = Sv / Sw; } else if (b < 0) { b = 0; a = Smv / Math.max(Smm, 1e-30); }
    }
    return [a, b];
  }
  var L = fit('v'), C = fit('c');
  function r3(v) { return v > 0 && isFinite(v) ? +v.toPrecision(4) : 0; }
  return { a: r3(L[0]), b: r3(L[1]), chroma: r3(Math.sqrt(Math.max(0, C[0] * 0.18 + C[1]))), blocks: kept.length };
}
/* Reconstructed highlights keep the colour of their surroundings near the clip edge and fade to neutral the further the estimate goes
   above the clip level, and the more channels were clipped (colour propagation alone leaves mint or lilac casts in skies and suns). */
function fadeClipped(cam, out, n, gains, thr) {
  var lo = Math.min(gains[0], gains[1], gains[2]) * thr;
  for (var i = 0; i < n; i++) {
    var o = i * 3, nc = (cam[o] >= thr ? 1 : 0) + (cam[o + 1] >= thr ? 1 : 0) + (cam[o + 2] >= thr ? 1 : 0);
    if (!nc) continue;
    var r = out[o], g = out[o + 1], b = out[o + 2], mx = Math.max(r, g, b);
    if (nc === 3) { out[o] = out[o + 1] = out[o + 2] = mx; continue; }   /* nothing is known of its colour: neutral, at least as bright as the clip */
    var over = Math.min(1, Math.max(0, (mx / lo - 1) / 0.6)), t = nc === 1 ? 0.25 + 0.45 * over : 0.35 + 0.45 * over, mean = (r + g + b) / 3;
    out[o] = r + (mean - r) * t; out[o + 1] = g + (mean - g) * t; out[o + 2] = b + (mean - b) * t;
  }
}
/* Where the sensor really saturates. The decoders scale by the file's white level, but many cameras saturate a little below it
   (a 12-bit file whose pixels pile up at 0.94, say), and a channel stuck there then looks unclipped and turns highlights magenta.
   A channel whose largest values pile up (at least 0.02 % of the pixels within 0.4 % of its maximum) is taken to clip at that level. */
function clipLevel(cam, n) {
  var lvl = 0.995;
  for (var c = 0; c < 3; c++) {
    var mx = 0, i; for (i = c; i < n * 3; i += 3) if (cam[i] > mx) mx = cam[i];
    if (mx >= 0.995 || mx < 0.5) continue;
    var near = 0; for (i = c; i < n * 3; i += 3) if (cam[i] >= mx * 0.996) near++;
    if (near > n * 0.0002) lvl = Math.min(lvl, mx * 0.996);
  }
  return lvl;
}
var RECOVERY = { reconstruct: 'ratio', clip: 'clip', off: 'none' };
self.onmessage = function (ev) {
  var m = ev.data, id = m.id;
  try {
    if (m.cmd === 'work') {
      var o = m.opts || {}, meta = m.meta || {}, w = m.width, h = m.height;
      var cam = toF32(m.data, m.format);
      self.postMessage({ id: id, progress: 0.2 });
      if (o.orientation && o.orientation !== 1) { var ori = LERawCore.applyOrientation(cam, w, h, o.orientation); cam = ori.data; w = ori.width; h = ori.height; }
      var result = { width: w, height: h, full: [w, h] };
      if (o.matrix === false) { // camera space, only upright and reduced (HDR frames)
        var sz0 = fitSize(w, h, o.cap), d0 = resample(cam, w, h, sz0[0], sz0[1]);
        result.width = sz0[0]; result.height = sz0[1]; result.data = d0;
        self.postMessage({ id: id, ok: true, result: result }, [d0.buffer]); return;
      }
      var color = meta.color || meta, cm = LERawCore.cameraToSpace(color, 'as-shot', 'srgb');
      result.asShot = [cm.temp, cm.tint]; result.colorFallback = !!cm.fallback;
      if (o.estimate) { // auto white balance from the full data (sampled)
        var nAuto = autoNeutral(cam, w * h, cm.gains);
        try { var ca = LERawCore.cameraToSpace(color, { neutral: nAuto }, 'srgb'); result.auto = [Math.round(ca.temp), Math.round(ca.tint)]; } catch (e) { result.auto = result.asShot; }
      }
      var img = { width: w, height: h, data: cam };
      var clipAt = clipLevel(cam, w * h);
      result.clipLevel = clipAt;
      if (clipAt < 0.995) { var ks = 1 / clipAt; for (var q = 0; q < cam.length; q++) cam[q] *= ks; }   /* the real saturation becomes sensor white */
      var rec = LERawDevelop.whiteBalanceAndHighlights(img, cm.gains, RECOVERY[o.recovery] || 'ratio');
      result.clipped = rec.clipped / (w * h);
      if ((o.recovery || 'reconstruct') === 'reconstruct' && rec.clipped) fadeClipped(cam, rec.data, w * h, cm.gains, 0.995);
      self.postMessage({ id: id, progress: 0.6 });
      var sz = fitSize(w, h, o.cap), data = resample(rec.data, w, h, sz[0], sz[1]);
      var k = Math.pow(2, o.baseline || 0), M = cm.wbMatrix;
      for (var i = 0, n = sz[0] * sz[1]; i < n; i++) {
        var r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2];
        data[i * 3] = k * (M[0] * r + M[1] * g + M[2] * b); data[i * 3 + 1] = k * (M[3] * r + M[4] * g + M[5] * b); data[i * 3 + 2] = k * (M[6] * r + M[7] * g + M[8] * b);
      }
      result.width = sz[0]; result.height = sz[1]; result.data = data;
      if (o.estimate) { result.stats = lumaStats(data, sz[0] * sz[1]); result.stats.noise = noiseStats(data, sz[0], sz[1], k); }
      self.postMessage({ id: id, ok: true, result: result }, [data.buffer]);
    } else if (m.cmd === 'ca') {
      var src = new Float32Array(m.data), s2 = fitSize(m.width, m.height, 720), small = resample(src, m.width, m.height, s2[0], s2[1]);
      var est = LERawDevelop.estimateCA({ width: s2[0], height: s2[1], data: small }, 0.004, 7);
      self.postMessage({ id: id, ok: true, result: { r: est.kR, b: est.kB } });
    } else if (m.cmd === 'stats') {
      var sd = new Float32Array(m.data), sr = lumaStats(sd, m.width * m.height);
      if (m.noise) sr.noise = noiseStats(sd, m.width, m.height, m.white || 0);   /* asked for by name: the caller passes a full working copy, not a reduced one */
      self.postMessage({ id: id, ok: true, result: sr });
    }
  } catch (e) { self.postMessage({ id: id, ok: false, error: String(e && e.message || e) }); }
};

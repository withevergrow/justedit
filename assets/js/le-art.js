/* JustEdit: Photo to art. Turns a photo into a drawing, a painting or a print, on this device.
   No DOM in the engine: it takes pixels, runs in a Web Worker made from this same file, or in slices on the page
   when workers are not available. Nothing is fetched or stored; there is no model. The panels are
   le-studio-art.js (Design Studio) and le-tool-art.js (the tool pages). Notes: docs/ART.md.

   Public: window.LE.art
     styles()                 [ { id, name, group: 'sketch' | 'painting' | 'more', ctl: [...], def: {...} } ]
     options(o)               the options as the engine will use them (defaults of the style filled in, values clamped)
     open(source, { cap })    Promise of a session for one picture (canvas, image, bitmap or ImageData)
       session.preview(o, { size, onRough })    Promise of ImageData: a rough picture first (onRough), then the fine one
       session.render(o, { width, height, onProgress })   Promise of a canvas at full size, made band by band
       session.thumbs(ids, size, onThumb)       small pictures of every style, from this same photo
       session.cancel()  session.close()
     A newer preview replaces an older one: the older promise rejects with code 'cancelled'.

   Options: style, strength 0..100, detail 0..100, line 0..100, brush 0..100, colour 'full' | 'soft' | 'bw',
   paper 'white' | 'cream' | 'toned', face true | false ("Keep faces clearer"), seed (Shuffle).

   How a picture is made, in two stages
   A. Fields, at a working size (at most 1800 px on the long edge; a preview uses 900 or less). Brightness, edge
      direction, line strength, painted colour, paint height and the like, as numbers per pixel. Every radius is
      multiplied by the picture's size, so a small preview and a large export describe the same drawing.
   B. Drawing, at the output size, in bands of rows. The fields are read smoothly at the output size; paper,
      grain, hatching, dots, tiles and hard edges are worked out per output pixel from coordinates that do not
      depend on the size. Bands need nothing from each other, so there are no seams and memory stays small.

   Methods, all written here from the papers (no code taken from anywhere):
     lines        flow-based difference of Gaussians on a smoothed structure tensor (Kang, Lee, Chui 2007;
                  Kyprianidis, Doellner 2008), XDoG thresholding (Winnemoeller, Kyprianidis, Olsen 2012)
     pencil       tone matched to pencil drawings and strokes that run past their ends (Lu, Xu, Jia 2012)
     oil, poster  anisotropic Kuwahara filter with polynomial weights (Kyprianidis, Kang, Doellner 2009, 2010),
                  bristles by line integral convolution (Cabral, Leedom 1993)
     thick paint  curved brush strokes in layers (Hertzmann 1998) with a height map lit from one side
     watercolour  abstraction, wobble, pigment density from edges, flow and paper (Bousseau et al. 2006)
     cartoon      edge-keeping smoothing, soft brightness steps and flow lines (Winnemoeller, Olsen, Gooch 2006);
                  the smoothing is a guided filter (He, Sun, Tang 2010)
     low poly     Delaunay triangulation (Bowyer 1981, Watson 1981) of points placed by detail
     mosaic       Voronoi cells of points placed by detail */
(function (root) {
  'use strict';
  var IS_WORKER = typeof WorkerGlobalScope !== 'undefined' && typeof self !== 'undefined' && self instanceof WorkerGlobalScope;
  var A = {};
  /* ---------- small maths ---------- */
  function F(n) { return new Float32Array(n); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sstep(a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }

  /* Integer hash to 0..1 and value noise. Everything "random" in a picture comes from these, with coordinates in
     reference pixels (the picture scaled to about 1000 x 750), so a preview and a large export get the same grain,
     the same strokes and the same tiles. */
  function hash(ix, iy, seed) {
    var h = (Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(seed | 0, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  /* Value noise from a 512 x 512 table of hashes (a seed shifts the table), so a call is four reads. */
  var NT = new Float32Array(512 * 512);
  (function () { for (var i = 0; i < 262144; i++) NT[i] = hash(i & 511, i >> 9, 7); })();
  function vnoise(x, y, seed) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    ix = (ix + seed * 57) & 511; iy = (iy + seed * 113) & 511;
    var r0 = iy << 9, r1 = ((iy + 1) & 511) << 9, x1 = (ix + 1) & 511, a = NT[r0 | ix], b = NT[r0 | x1], c = NT[r1 | ix], d = NT[r1 | x1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  function fbm(x, y, seed, oct) {
    var v = 0, a = 0.5, t = 0;
    for (var i = 0; i < oct; i++) { v += a * vnoise(x, y, seed + i * 17); t += a; x = x * 2.03 + 11.7; y = y * 2.03 + 5.3; a *= 0.5; }
    return v / t;
  }
  /* A streaky texture: noise that is long one way and thin the other, at an angle. Pencil and brush marks. */
  function streak(u, v, ca, sa, len, wid, seed) {
    var a = (u * ca + v * sa) / len, b = (v * ca - u * sa) / wid;
    return 0.62 * vnoise(a, b, seed) + 0.38 * vnoise(a * 2.7 + 3.1, b * 1.9 + 7.7, seed + 5);
  }

  /* ---------- blurs ---------- */
  function boxH(src, dst, w, h, r) {
    if (r > (w - 1) >> 1) r = (w - 1) >> 1;
    if (r < 1) { dst.set(src); return; }
    var ia = 1 / (r + r + 1);
    for (var y = 0; y < h; y++) {
      var ti = y * w, li = ti, ri = ti + r, fv = src[ti], lv = src[ti + w - 1], val = (r + 1) * fv, j;
      for (j = 0; j < r; j++) val += src[ti + j];
      for (j = 0; j <= r; j++) { val += src[ri++] - fv; dst[ti++] = val * ia; }
      for (j = r + 1; j < w - r; j++) { val += src[ri++] - src[li++]; dst[ti++] = val * ia; }
      for (j = w - r; j < w; j++) { val += lv - src[li++]; dst[ti++] = val * ia; }
    }
  }
  function boxV(src, dst, w, h, r) {   /* row by row with one running sum per column: memory is read in order */
    if (r > (h - 1) >> 1) r = (h - 1) >> 1;
    if (r < 1) { dst.set(src); return; }
    var ia = 1 / (r + r + 1), acc = new Float32Array(w), x, y, a, b, o;
    for (x = 0; x < w; x++) acc[x] = (r + 1) * src[x];
    for (y = 1; y <= r; y++) { a = y * w; for (x = 0; x < w; x++) acc[x] += src[a + x]; }
    for (y = 0; y < h; y++) {
      o = y * w; for (x = 0; x < w; x++) dst[o + x] = acc[x] * ia;
      a = Math.min(h - 1, y + r + 1) * w; b = Math.max(0, y - r) * w;
      for (x = 0; x < w; x++) acc[x] += src[a + x] - src[b + x];
    }
  }
  function box(src, w, h, r) { var t = F(w * h), o = F(w * h); boxH(src, t, w, h, r); boxV(t, o, w, h, r); return o; }
  /* Gaussian blur: a true kernel when small, three box passes when large (linear time at any radius). */
  function gauss(src, w, h, sigma) {
    var n = w * h, out = F(n), tmp = F(n), i, x, y, k;
    if (sigma < 0.25) { out.set(src); return out; }
    if (sigma < 1.5) {
      var r = Math.ceil(sigma * 2.5), ker = [], sum = 0;
      for (k = -r; k <= r; k++) { var g = Math.exp(-k * k / (2 * sigma * sigma)); ker.push(g); sum += g; }
      for (k = 0; k < ker.length; k++) ker[k] /= sum;
      for (y = 0; y < h; y++) {
        var row = y * w;
        for (x = 0; x < w; x++) {
          var a = 0;
          if (x >= r && x < w - r) { for (k = -r; k <= r; k++) a += src[row + x + k] * ker[k + r]; }
          else for (k = -r; k <= r; k++) { var xx = x + k; xx = xx < 0 ? 0 : xx >= w ? w - 1 : xx; a += src[row + xx] * ker[k + r]; }
          tmp[row + x] = a;
        }
      }
      for (y = 0; y < h; y++) {
        var orow = y * w;
        for (k = -r; k <= r; k++) {
          var yy = y + k; yy = yy < 0 ? 0 : yy >= h ? h - 1 : yy;
          var srow = yy * w, kv = ker[k + r];
          for (x = 0; x < w; x++) out[orow + x] += tmp[srow + x] * kv;
        }
      }
      return out;
    }
    var wi = Math.sqrt(12 * sigma * sigma / 3 + 1), wl = Math.floor(wi); if (wl % 2 === 0) wl--;
    var m = Math.round((12 * sigma * sigma - 3 * wl * wl - 12 * wl - 9) / (-4 * wl - 4));
    out.set(src);
    for (i = 0; i < 3; i++) { var rr = ((i < m ? wl : wl + 2) - 1) >> 1; boxH(out, tmp, w, h, rr); boxV(tmp, out, w, h, rr); }
    return out;
  }
  function bil(p, w, h, x, y) {
    if (x < 0) x = 0; else if (x > w - 1.001) x = w - 1.001;
    if (y < 0) y = 0; else if (y > h - 1.001) y = h - 1.001;
    var ix = x | 0, iy = y | 0, fx = x - ix, fy = y - iy, i = iy * w + ix;
    var a = p[i], b = p[i + 1], c = p[i + w], d = p[i + w + 1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  /* Area-average resize of one plane (down), bilinear (up). */
  function resize(p, w, h, W, H) {
    var o = F(W * H), x, y;
    if (W === w && H === h) { o.set(p); return o; }
    if (W > w || H > h) {
      var xi = new Int32Array(W), xf = F(W);
      for (x = 0; x < W; x++) { var sx = (x + 0.5) * w / W - 0.5; sx = sx < 0 ? 0 : sx > w - 1.001 ? w - 1.001 : sx; xi[x] = sx | 0; xf[x] = sx - xi[x]; }
      for (y = 0; y < H; y++) {
        var sy = (y + 0.5) * h / H - 0.5; sy = sy < 0 ? 0 : sy > h - 1.001 ? h - 1.001 : sy;
        var iy = sy | 0, ty = sy - iy, ra = iy * w, rb = ra + w, oo = y * W;
        for (x = 0; x < W; x++) { var i0 = xi[x], t = xf[x], v0 = p[ra + i0] + (p[ra + i0 + 1] - p[ra + i0]) * t, v1 = p[rb + i0] + (p[rb + i0 + 1] - p[rb + i0]) * t; o[oo + x] = v0 + (v1 - v0) * ty; }
      }
      return o;
    }
    var fx = w / W, fy = h / H;
    for (y = 0; y < H; y++) {
      var y0 = Math.floor(y * fy), y1 = Math.max(y0 + 1, Math.min(h, Math.floor((y + 1) * fy)));
      for (x = 0; x < W; x++) {
        var x0 = Math.floor(x * fx), x1 = Math.max(x0 + 1, Math.min(w, Math.floor((x + 1) * fx))), s = 0;
        for (var yy = y0; yy < y1; yy++) { var r = yy * w; for (var xx = x0; xx < x1; xx++) s += p[r + xx]; }
        o[y * W + x] = s / ((x1 - x0) * (y1 - y0));
      }
    }
    return o;
  }

  /* Guided filter (He, Sun, Tang 2010): smooths the planes in P while keeping the edges of the guide I. */
  function guided(I, P, w, h, r, eps) {
    /* the fast form (He, Sun 2015): the two coefficients are found on a smaller copy and read back smoothly */
    var ss = r >= 8 ? 4 : r >= 3 ? 2 : 1, W = ss > 1 ? Math.ceil(w / ss) : w, H = ss > 1 ? Math.ceil(h / ss) : h, n = W * H, rr = Math.max(1, Math.round(r / ss));
    var Is = ss > 1 ? resize(I, w, h, W, H) : I, mI = box(Is, W, H, rr), t = F(n), i, out = [], N = w * h;
    for (i = 0; i < n; i++) t[i] = Is[i] * Is[i];
    var vI = box(t, W, H, rr);
    for (i = 0; i < n; i++) vI[i] -= mI[i] * mI[i];
    for (var c = 0; c < P.length; c++) {
      var p = ss > 1 ? resize(P[c], w, h, W, H) : P[c], mP = box(p, W, H, rr);
      for (i = 0; i < n; i++) t[i] = Is[i] * p[i];
      var cIP = box(t, W, H, rr), a = F(n), b = F(n);
      for (i = 0; i < n; i++) { var av = (cIP[i] - mI[i] * mP[i]) / (vI[i] + eps); a[i] = av; b[i] = mP[i] - av * mI[i]; }
      var ma = box(a, W, H, rr), mb = box(b, W, H, rr), q = F(N);
      if (ss > 1) { ma = resize(ma, W, H, w, h); mb = resize(mb, W, H, w, h); }
      for (i = 0; i < N; i++) q[i] = ma[i] * I[i] + mb[i];
      out.push(q);
    }
    return out;
  }

  /* ---------- the working picture ---------- */
  function Ctx(src, o) {
    var w = src.w, h = src.h, n = w * h, d = src.data, i, j;
    this.w = w; this.h = h; this.n = n; this.o = o;
    this.s = Math.sqrt(n) / 866;              /* 1 at about 1000 x 750: every radius below is multiplied by it */
    var R = this.R = F(n), G = this.G = F(n), B = this.B = F(n), L = this.L = F(n), hasA = false;
    for (i = 0, j = 0; i < n; i++, j += 4) {
      var a = d[j + 3], r = d[j] / 255, g = d[j + 1] / 255, b = d[j + 2] / 255;
      if (a < 255) { hasA = true; var k = a / 255; r = r * k + 1 - k; g = g * k + 1 - k; b = b * k + 1 - k; }   /* see-through parts sit on white */
      R[i] = r; G[i] = g; B[i] = b; L[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    }
    if (hasA) { this.A = F(n); for (i = 0, j = 3; i < n; i++, j += 4) this.A[i] = d[j] / 255; }
    this._c = {};
  }
  Ctx.prototype.memo = function (key, fn) { return this._c[key] || (this._c[key] = fn.call(this)); };
  /* Brightness stretched to the picture's own range (1st to 99th percentile) with the middle lifted towards 0.5:
     a night photo and a washed-out one both give a full drawing. */
  Ctx.prototype.Ln = function () {
    return this.memo('Ln', function () {
      var n = this.n, L = this.L, hist = new Uint32Array(256), i, o = F(n);
      for (i = 0; i < n; i++) hist[(L[i] * 255) | 0]++;
      var lo = 0, hi = 255, acc = 0, med = 128;
      for (acc = 0, i = 0; i < 256; i++) { acc += hist[i]; if (acc > n * 0.01) { lo = i; break; } }
      for (acc = 0, i = 255; i >= 0; i--) { acc += hist[i]; if (acc > n * 0.01) { hi = i; break; } }
      for (acc = 0, i = 0; i < 256; i++) { acc += hist[i]; if (acc >= n * 0.5) { med = i; break; } }
      if (hi - lo < 40) { var mid = (hi + lo) / 2; lo = Math.max(0, mid - 20); hi = Math.min(255, mid + 20); }
      var m = clamp((med - lo) / (hi - lo), 0.08, 0.92), gam = clamp(Math.log(0.5) / Math.log(m), 0.55, 1.6);
      gam = 1 + (gam - 1) * 0.6;
      var lut = F(256);
      for (i = 0; i < 256; i++) lut[i] = Math.pow(clamp((i - lo) / (hi - lo), 0, 1), gam);
      for (i = 0; i < n; i++) o[i] = lut[(L[i] * 255) | 0];
      this.lev = { lo: lo / 255, hi: hi / 255, gam: gam };
      return o;
    });
  };
  /* The same stretch on colour (kept gentler), for the painted styles. */
  Ctx.prototype.rgbN = function () {
    return this.memo('rgbN', function () {
      this.Ln(); var lv = this.lev, n = this.n, lo = lv.lo * 0.7, sc = 1 / Math.max(0.3, (lv.hi + (1 - lv.hi) * 0.3) - lo), g = 1 + (lv.gam - 1) * 0.6;
      var o = [F(n), F(n), F(n)], P = [this.R, this.G, this.B], lut = F(1025), i;
      for (i = 0; i <= 1024; i++) lut[i] = Math.pow(clamp((i / 1024 - lo) * sc, 0, 1), g);
      for (var c = 0; c < 3; c++) for (i = 0; i < n; i++) o[c][i] = lut[(P[c][i] * 1024) | 0];
      return o;
    });
  };
  /* Smoothed structure tensor (Brox et al.; Kyprianidis and Doellner 2008): the edge tangent flow. tx, ty is the
     direction along the edge, an how strongly one direction wins (0 flat, 1 a clean edge), mg the edge strength. */
  Ctx.prototype.etf = function (sigma) {
    return this.memo('etf' + sigma.toFixed(2), function () {
      var w = this.w, h = this.h, n = this.n, P = [this.R, this.G, this.B], E = F(n), Fm = F(n), Gm = F(n), x, y, c;
      for (c = 0; c < 3; c++) {
        var p = P[c];
        for (y = 0; y < h; y++) {
          var ym = (y > 0 ? y - 1 : 0) * w, yc = y * w, yp = (y < h - 1 ? y + 1 : y) * w;
          for (x = 0; x < w; x++) {
            var xm = x > 0 ? x - 1 : 0, xp = x < w - 1 ? x + 1 : x;
            var gx = (p[ym + xp] + 2 * p[yc + xp] + p[yp + xp] - p[ym + xm] - 2 * p[yc + xm] - p[yp + xm]) * 0.25;
            var gy = (p[yp + xm] + 2 * p[yp + x] + p[yp + xp] - p[ym + xm] - 2 * p[ym + x] - p[ym + xp]) * 0.25;
            var i = yc + x; E[i] += gx * gx; Fm[i] += gx * gy; Gm[i] += gy * gy;
          }
        }
      }
      var mg0 = F(n); for (var q = 0; q < n; q++) mg0[q] = Math.sqrt(E[q] + Gm[q]);
      if (sigma >= 1.6 && w > 64 && h > 64) {   /* the tensor is smooth: blur a half-size copy and read it back */
        var hw = w >> 1, hh = h >> 1;
        E = resize(gauss(resize(E, w, h, hw, hh), hw, hh, sigma / 2), hw, hh, w, h); Fm = resize(gauss(resize(Fm, w, h, hw, hh), hw, hh, sigma / 2), hw, hh, w, h); Gm = resize(gauss(resize(Gm, w, h, hw, hh), hw, hh, sigma / 2), hw, hh, w, h);
      } else { E = gauss(E, w, h, sigma); Fm = gauss(Fm, w, h, sigma); Gm = gauss(Gm, w, h, sigma); }
      var tx = F(n), ty = F(n), an = F(n), mg = F(n);
      for (var i2 = 0; i2 < n; i2++) {
        var e = E[i2], f = Fm[i2], g = Gm[i2], d = Math.sqrt((e - g) * (e - g) + 4 * f * f), l1 = (e + g + d) * 0.5, l2 = (e + g - d) * 0.5;
        var vx = l1 - e, vy = -f, len = Math.sqrt(vx * vx + vy * vy);
        if (len > 1e-9) { tx[i2] = vx / len; ty[i2] = vy / len; } else { tx[i2] = 0; ty[i2] = 1; }
        an[i2] = l1 + l2 > 1e-9 ? (l1 - l2) / (l1 + l2) : 0; mg[i2] = Math.sqrt(l1 > 0 ? l1 : 0);
      }
      return { tx: tx, ty: ty, an: an, mg: mg, raw: mg0 };
    });
  };
  /* Where skin is likely (a soft test in YCbCr that holds for light and dark skin), blurred: a helper for
     "Keep faces clearer", not a face finder. */
  Ctx.prototype.skin = function () {
    return this.memo('skin', function () {
      var n = this.n, R = this.R, G = this.G, B = this.B, m = F(n);
      for (var i = 0; i < n; i++) {
        var r = R[i] * 255, g = G[i] * 255, b = B[i] * 255, cb = 128 - 0.169 * r - 0.331 * g + 0.5 * b, cr = 128 + 0.5 * r - 0.419 * g - 0.081 * b;
        var a = (cb - 108) / 20, c = (cr - 153) / 17, v = Math.exp(-(a * a + c * c) * 1.3);
        m[i] = (r > 40 && r > b) ? v : 0;
      }
      m = gauss(m, this.w, this.h, 5 * this.s);
      for (var j = 0; j < n; j++) m[j] = sstep(0.3, 0.7, m[j]);
      return gauss(m, this.w, this.h, 4 * this.s);
    });
  };
  Ctx.prototype.smooth = function (r, eps, P) {   /* edge-keeping smoothing of colour, guided by brightness */
    var key = 'sm' + r.toFixed(1) + '_' + eps + (P ? Math.random() : '');
    return this.memo(key, function () { return guided(this.L, P || [this.R, this.G, this.B], this.w, this.h, Math.max(1, Math.round(r)), eps); });
  };

  /* Flow-based difference of Gaussians (Kang, Lee, Chui 2007; XDoG: Winnemoeller, Kyprianidis, Olsen 2012).
     Across the edge: Ge - tau * Gr with sigma_r = 1.6 sigma_e. Then smoothed along the flow line. The result is
     below zero on a line. */
  function pad(P, w, h, B) {   /* a copy with B pixels of repeated edge all round, so inner loops need no bounds tests */
    var W = w + 2 * B, H = h + 2 * B, O = F(W * H), x, y;
    for (y = 0; y < H; y++) {
      var sy = y - B; sy = sy < 0 ? 0 : sy >= h ? h - 1 : sy; var so = sy * w, oo = y * W;
      for (x = 0; x < B; x++) O[oo + x] = P[so];
      O.set(P.subarray(so, so + w), oo + B);
      for (x = 0; x < B; x++) O[oo + B + w + x] = P[so + w - 1];
    }
    return O;
  }
  function fdog(L0, w, h, etf, se, sm, tau) {
    var n = w * h, D = F(n), H = F(n), tx = etf.tx, ty = etf.ty, sr = se * 1.6, T = Math.max(1, Math.ceil(sr * 2.1)), i, x, y, k;
    var we = F(T + 1), We = 0, Wr = 0, wr = F(T + 1), wd = F(T + 1);
    for (k = 0; k <= T; k++) { we[k] = Math.exp(-k * k / (2 * se * se)); wr[k] = Math.exp(-k * k / (2 * sr * sr)); We += (k ? 2 : 1) * we[k]; Wr += (k ? 2 : 1) * wr[k]; }
    for (k = 0; k <= T; k++) wd[k] = we[k] / We - wr[k] / Wr * tau;
    var B = T + 2, W = w + 2 * B, L = pad(L0, w, h, B);
    for (y = 0, i = 0; y < h; y++) for (x = 0; x < w; x++, i++) {
      var nx = -ty[i], ny = tx[i], c0 = (y + B) * W + x + B, acc = L[c0] * wd[0], bx = x + B, by = y + B;
      for (k = 1; k <= T; k++) {
        var px = bx + nx * k, py = by + ny * k, ix = px | 0, iy = py | 0, fx = px - ix, fy = py - iy, j = iy * W + ix;
        var a = L[j], b = L[j + 1], c = L[j + W], v1 = a + (b - a) * fx + (c - a) * fy + (a - b - c + L[j + W + 1]) * fx * fy;
        px = bx - nx * k; py = by - ny * k; ix = px | 0; iy = py | 0; fx = px - ix; fy = py - iy; j = iy * W + ix;
        a = L[j]; b = L[j + 1]; c = L[j + W];
        acc += wd[k] * (v1 + a + (b - a) * fx + (c - a) * fy + (a - b - c + L[j + W + 1]) * fx * fy);
      }
      D[i] = acc;
    }
    /* along the edge: the flow line is followed with the direction re-read every second step */
    var S = Math.max(1, Math.ceil(sm * 2)), wm = F(S + 1), B2 = S + 2, W2 = w + 2 * B2, Dp = pad(D, w, h, B2);
    for (k = 0; k <= S; k++) wm[k] = Math.exp(-k * k / (2 * sm * sm));
    for (y = 0, i = 0; y < h; y++) for (x = 0; x < w; x++, i++) {
      var sum = D[i], ws = 1, t0x = tx[i], t0y = ty[i];
      for (var dir = -1; dir <= 1; dir += 2) {
        var cx = x + 0.5, cy = y + 0.5, vx = t0x * dir, vy = t0y * dir;
        for (k = 1; k <= S; k++) {
          cx += vx; cy += vy;
          var rx = cx | 0, ry = cy | 0;
          sum += wm[k] * Dp[(ry + B2) * W2 + rx + B2]; ws += wm[k];
          if ((k & 1) === 0) {
            if (rx < 0 || ry < 0 || rx >= w || ry >= h) { for (k++; k <= S; k++) { cx += vx; cy += vy; sum += wm[k] * Dp[((cy | 0) + B2) * W2 + (cx | 0) + B2]; ws += wm[k]; } break; }
            var jj = ry * w + rx, ux = tx[jj], uy = ty[jj];
            if (ux * vx + uy * vy < 0) { ux = -ux; uy = -uy; }
            vx = ux; vy = uy;
          }
        }
      }
      H[i] = sum / ws;
    }
    return H;
  }
  /* Line integral along the (straight) edge direction: lines run on past their ends, as sketched ones do. */
  function lineSmear(P0, w0, h0, etf, len0) {
    var w = w0 >> 1, h = h0 >> 1, n = w * h, P = resize(P0, w0, h0, w, h), O = F(n), tx = etf.tx, ty = etf.ty, S = Math.max(1, Math.round(len0 / 2)), i, x, y, k;
    var DX = F(16), DY = F(16); for (k = 0; k < 16; k++) { DX[k] = Math.cos(k * Math.PI / 8); DY[k] = Math.sin(k * Math.PI / 8); }
    for (y = 0, i = 0; y < h; y++) for (x = 0; x < w; x++, i++) {
      var j = (y * 2) * w0 + x * 2, q = Math.round(Math.atan2(ty[j], tx[j]) * 8 / Math.PI) & 15, vx = DX[q], vy = DY[q], sum = P[i], ws = 1;
      for (k = 1; k <= S; k++) {
        var wk = 1 - k / (S + 1), ax = (x + vx * k + 0.5) | 0, ay = (y + vy * k + 0.5) | 0, bx = (x - vx * k + 0.5) | 0, by = (y - vy * k + 0.5) | 0;
        if (ax >= 0 && ay >= 0 && ax < w && ay < h) { sum += wk * P[ay * w + ax]; }
        if (bx >= 0 && by >= 0 && bx < w && by < h) { sum += wk * P[by * w + bx]; }
        ws += 2 * wk;
      }
      O[i] = sum / ws;
    }
    return resize(O, w, h, w0, h0);
  }
  /* Drops specks: connected groups of "on" pixels smaller than minArea are cleared (for clean line art). */
  function despeckle(P, w, h, thr, minArea) {
    var n = w * h, lab = new Int32Array(n), stack = new Int32Array(n), i, cur = 0;
    for (i = 0; i < n; i++) {
      if (lab[i] || P[i] >= thr) continue;
      cur++; var sp = 0, cnt = 0, start = i; stack[sp++] = i; lab[i] = cur;
      var members = [];
      while (sp) {
        var p = stack[--sp]; cnt++; if (cnt <= minArea) members.push(p);
        var x = p % w, y = (p / w) | 0;
        for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
          var xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          var q = yy * w + xx; if (!lab[q] && P[q] < thr) { lab[q] = cur; stack[sp++] = q; }
        }
      }
      if (cnt < minArea) for (var m = 0; m < members.length; m++) P[members[m]] = 1;
      void start;
    }
    return P;
  }
  function lineOf(H, n, phi, skin, soften) {   /* response to a 0..1 line field: 1 is paper, 0 is a full line */
    var E = F(n);
    for (var i = 0; i < n; i++) {
      var v = H[i]; if (v >= 0) { E[i] = 1; continue; }
      var ph = skin ? phi * (1 - soften * skin[i]) : phi, t = Math.exp(2 * ph * v);   /* 1 + tanh(x) = 2e^{2x} / (e^{2x} + 1) */
      E[i] = 2 * t / (t + 1);
    }
    return E;
  }
  /* ---------- painting tools ---------- */
  /* Anisotropic Kuwahara filter with polynomial weights (Kyprianidis, Kang, Doellner 2009; Kyprianidis 2010).
     Each pixel takes the mean of the calmest of eight sectors of an ellipse stretched along the local edge
     direction: flat, brush-like areas that follow the forms. Samples are taken on a stride, so the cost does not
     grow with the brush size. */
  var KS = null;
  function kuSamples() {
    if (KS) return KS;
    var M = 27, zeta = 0.34, zc = 0.58, eta = (zeta + Math.cos(zc)) / (Math.sin(zc) * Math.sin(zc)), HS = Math.SQRT1_2, px = F(M), py = F(M), ws = [], ks = [], st = new Int32Array(M + 1);
    for (var i = 0; i < M; i++) {
      var r = 0.5 * Math.sqrt((i + 0.35) / M), a = i * 2.39996323, vx = i ? r * Math.cos(a) : 0, vy = i ? r * Math.sin(a) : 0, wk = [], sum = 0, z, k;
      var vxx = zeta - eta * vx * vx, vyy = zeta - eta * vy * vy;
      z = vy + vxx; wk[0] = z > 0 ? z * z : 0; z = -vx + vyy; wk[2] = z > 0 ? z * z : 0; z = -vy + vxx; wk[4] = z > 0 ? z * z : 0; z = vx + vyy; wk[6] = z > 0 ? z * z : 0;
      var ux = HS * (vx - vy), uy = HS * (vx + vy); vxx = zeta - eta * ux * ux; vyy = zeta - eta * uy * uy;
      z = uy + vxx; wk[1] = z > 0 ? z * z : 0; z = -ux + vyy; wk[3] = z > 0 ? z * z : 0; z = -uy + vxx; wk[5] = z > 0 ? z * z : 0; z = ux + vyy; wk[7] = z > 0 ? z * z : 0;
      for (k = 0; k < 8; k++) sum += wk[k];
      var g = Math.exp(-3.125 * (vx * vx + vy * vy)) / sum;
      for (k = 0; k < 8; k++) if (wk[k] > 0) { ws.push(wk[k] * g); ks.push(k * 5); }
      px[i] = vx * 2; py[i] = vy * 2; st[i + 1] = ws.length;
    }
    return (KS = { M: M, px: px, py: py, w: new Float32Array(ws), k: new Int32Array(ks), st: st });
  }
  function kuwahara(P, w, h, etf, radius, alpha, hard, skin, faceK) {
    /* A fixed set of points in the unit disc (a sunflower spiral), with their eight sector weights worked out
       once. Per pixel the disc is stretched and turned to the local ellipse, so the cost is the same at any radius;
       the picture is blurred a little first so the spaced samples do not pick up noise. A sector's calm is judged
       by its spread of brightness. */
    var n = w * h, O = [F(n), F(n), F(n)], pre = radius > 3 ? radius / 5 : 0, Bd = Math.ceil(radius * 2) + 2, W = w + 2 * Bd;
    var R = pad(pre ? gauss(P[0], w, h, pre) : P[0], w, h, Bd), G = pad(pre ? gauss(P[1], w, h, pre) : P[1], w, h, Bd), B = pad(pre ? gauss(P[2], w, h, pre) : P[2], w, h, Bd);
    var tx = etf.tx, ty = etf.ty, an = etf.an, S = kuSamples(), M = S.M, spx = S.px, spy = S.py, sw = S.w, sk = S.k, sst = S.st, m = new Float64Array(40), k, i, x, y;
    for (y = 0, i = 0; y < h; y++) for (x = 0; x < w; x++, i++) {
      var rad = skin ? radius * (1 - faceK * skin[i]) : radius; if (rad < 1.2) rad = 1.2;
      var A = an[i], a = rad * (alpha + A) / alpha, b = rad * alpha / (alpha + A), c = tx[i], s = ty[i];
      var m00 = c * a, m01 = -s * b, m10 = s * a, m11 = c * b, bx = x + Bd + 0.5, by = y + Bd + 0.5;
      for (k = 0; k < 40; k++) m[k] = 0;
      for (var q = 0; q < M; q++) {
        var j = ((by + m10 * spx[q] + m11 * spy[q]) | 0) * W + ((bx + m00 * spx[q] + m01 * spy[q]) | 0), cr = R[j], cg = G[j], cb = B[j], l = cr + cg + cg + cb;
        for (var e = sst[q], e1 = sst[q + 1]; e < e1; e++) {
          var wv = sw[e], o = sk[e];
          m[o] += cr * wv; m[o + 1] += cg * wv; m[o + 2] += cb * wv; m[o + 3] += wv; m[o + 4] += l * l * wv;
        }
      }
      var or = 0, og = 0, ob = 0, ow = 0;
      for (k = 0; k < 40; k += 5) {
        var ww = m[k + 3]; if (ww < 1e-9) continue;
        var r1 = m[k] / ww, g1 = m[k + 1] / ww, b1 = m[k + 2] / ww, lm = r1 + g1 + g1 + b1, s2 = Math.abs(m[k + 4] / ww - lm * lm) * 0.19;
        var t = 1000 * hard * s2, wgt = 1 / (1 + t * t * t * t);
        or += r1 * wgt; og += g1 * wgt; ob += b1 * wgt; ow += wgt;
      }
      O[0][i] = or / ow; O[1][i] = og / ow; O[2][i] = ob / ow;
    }
    return O;
  }
  /* Line integral convolution along the flow (Cabral and Leedom 1993): turns noise into bristle marks. */
  function lic(N, w, h, etf, len) {
    var n = w * h, O = F(n), tx = etf.tx, ty = etf.ty, S = Math.max(1, Math.round(len)), i, x, y;
    for (y = 0, i = 0; y < h; y++) for (x = 0; x < w; x++, i++) {
      var sum = N[i], ws = 1;
      for (var dir = -1; dir <= 1; dir += 2) {
        var cx = x, cy = y, vx = tx[i] * dir, vy = ty[i] * dir;
        for (var k = 1; k <= S; k++) {
          cx += vx; cy += vy; var rx = (cx + 0.5) | 0, ry = (cy + 0.5) | 0;
          if (rx < 0 || ry < 0 || rx >= w || ry >= h) break;
          var j = ry * w + rx, ux = tx[j], uy = ty[j];
          if (ux * vx + uy * vy < 0) { ux = -ux; uy = -uy; }
          vx = ux; vy = uy; sum += N[j]; ws++;
        }
      }
      O[i] = sum / ws;
    }
    return O;
  }
  /* Painting with curved brush strokes in layers, large brush first (Hertzmann 1998). Each layer paints only where
     the canvas is still far from the picture; a stroke follows the edge direction and ends where its colour stops
     fitting. A height map is built with the colour, for the light on the paint. Stroke positions and colours come
     from reference coordinates and the seed, so every size gives the same painting. */
  function paint(c, ref, o) {
    var w = c.w, h = c.h, n = c.n, s = c.s, seed = o.seed | 0, etf = c.etf(3 * s), tx = etf.tx, ty = etf.ty, an = etf.an, mg = etf.mg;
    var C = [gauss(ref[0], w, h, o.radii[0] * s), gauss(ref[1], w, h, o.radii[0] * s), gauss(ref[2], w, h, o.radii[0] * s)];
    var Hh = F(n), C0 = C[0], C1 = C[1], C2 = C[2], d0x = Math.cos(o.dir), d0y = Math.sin(o.dir), skin = o.skin, count = 0;
    for (var li = 0; li < o.radii.length; li++) {
      var Rr = o.radii[li], R = Rr * s, sg = R * 0.42;
      if (li && R < 1.7) break;                                        /* too fine to show at this size */
      var r0 = sg > 0.6 ? gauss(ref[0], w, h, sg) : ref[0], r1 = sg > 0.6 ? gauss(ref[1], w, h, sg) : ref[1], r2 = sg > 0.6 ? gauss(ref[2], w, h, sg) : ref[2];
      var gref = Rr * o.grid * (li ? 1 : 1.6), stp = R * 1.8, cols = Math.ceil(w / (gref * s)), rows = Math.ceil(h / (gref * s)), strokes = [], gx, gy;
      var B0 = C0.slice(), B1 = C1.slice(), B2 = C2.slice();        /* the canvas as this layer found it */
      for (gy = 0; gy < rows; gy++) for (gx = 0; gx < cols; gx++) {
        var x0 = Math.floor(gx * gref * s), y0 = Math.floor(gy * gref * s), x1 = Math.min(w, Math.floor((gx + 1) * gref * s)), y1 = Math.min(h, Math.floor((gy + 1) * gref * s));
        if (x1 <= x0 || y1 <= y0) continue;
        var px, py;
        if (li === 0) {
          px = x0 + (x1 - x0) * hash(gx, gy, seed + 3); py = y0 + (y1 - y0) * hash(gx, gy, seed + 4);
        } else {
          var st = R > 6 ? 2 : 1, es = 0, em = -1, ex = x0, ey = y0, cnt = 0, sk = 0;
          for (var yy = y0; yy < y1; yy += st) for (var xx = x0; xx < x1; xx += st) {
            var q = yy * w + xx, e = Math.abs(B0[q] - r0[q]) + Math.abs(B1[q] - r1[q]) + Math.abs(B2[q] - r2[q]);
            es += e; cnt++; if (skin) sk += skin[q]; if (e > em) { em = e; ex = xx; ey = yy; }
          }
          var thr = o.thr * (1 + 0.25 * li) * (skin ? 1 - o.faceK * sk / cnt : 1);
          if (es / cnt < thr) continue;
          px = ex; py = ey;
        }
        strokes.push(px, py, hash(gx + li * 977, gy, seed + 9));
      }
      /* seeded order */
      var ns = strokes.length / 3, ord = new Uint32Array(ns), keys = F(ns), k;
      for (k = 0; k < ns; k++) { ord[k] = k; keys[k] = strokes[k * 3 + 2]; }
      Array.prototype.sort.call(ord, function (a, b) { return keys[a] - keys[b]; });
      var pts = new Float32Array(2 * (o.maxLen + 2));
      for (var oi = 0; oi < ns; oi++) {
        var si = ord[oi], sx = strokes[si * 3], sy = strokes[si * 3 + 1], hk = strokes[si * 3 + 2];
        var ix = sx | 0, iy = sy | 0, qi = iy * w + ix, cr = r0[qi], cg = r1[qi], cb = r2[qi];
        if (o.jit) {   /* each stroke mixes its own colour a little differently */
          var jv = 1 + (hash(si, li, seed + 21) - 0.5) * o.jit, jr = (hash(si, li, seed + 22) - 0.5) * o.jit * 0.6, mean = (cr + cg + cb) / 3, sat = 1 + o.sat + (hash(si, li, seed + 23) - 0.5) * o.jit;
          cr = clamp((mean + (cr - mean) * sat) * jv + jr, 0, 1); cg = clamp((mean + (cg - mean) * sat) * jv, 0, 1); cb = clamp((mean + (cb - mean) * sat) * jv - jr, 0, 1);
        }
        var np = 1, x = sx, y = sy, lx = 0, ly = 0; pts[0] = x; pts[1] = y;
        for (k = 1; k <= o.maxLen; k++) {
          var ci = (y | 0) * w + (x | 0);
          if (k > o.minLen) {
            var dc = Math.abs(r0[ci] - B0[ci]) + Math.abs(r1[ci] - B1[ci]) + Math.abs(r2[ci] - B2[ci]);
            var ds = Math.abs(r0[ci] - cr) + Math.abs(r1[ci] - cg) + Math.abs(r2[ci] - cb);
            if (dc < ds) break;
          }
          var kf = clamp(mg[ci] * 9, 0, 1) * an[ci] * o.flow, ux = tx[ci], uy = ty[ci];
          var bx = k === 1 ? d0x : lx, by = k === 1 ? d0y : ly;
          if (ux * bx + uy * by < 0) { ux = -ux; uy = -uy; }
          var wob = (vnoise(x / s / 90, y / s / 90, seed + 31) - 0.5) * o.swirl, dxn = d0x * Math.cos(wob) - d0y * Math.sin(wob), dyn = d0x * Math.sin(wob) + d0y * Math.cos(wob);
          if (dxn * bx + dyn * by < 0) { dxn = -dxn; dyn = -dyn; }
          var vx = ux * kf + dxn * (1 - kf), vy = uy * kf + dyn * (1 - kf);
          if (k > 1) { vx = o.fc * vx + (1 - o.fc) * lx; vy = o.fc * vy + (1 - o.fc) * ly; }
          var vl = Math.sqrt(vx * vx + vy * vy); if (vl < 1e-5) break; vx /= vl; vy /= vl;
          x += vx * stp; y += vy * stp; if (x < 0 || y < 0 || x >= w || y >= h) break;
          lx = vx; ly = vy; pts[np * 2] = x; pts[np * 2 + 1] = y; np++;
        }
        if (np === 1) { pts[2] = sx + d0x * R * 0.6; pts[3] = sy + d0y * R * 0.6; np = 2; }
        /* put the stroke down */
        var hb = 0.35 + 0.65 * hk, len0 = 0, wr = R * (0.8 + 0.4 * hash(si, li, seed + 41)), flat = wr < 2.2, bo = ((hash(si, li, seed + 42) * 4000) | 0), nb2 = o.bristles * 2;
        for (k = 0; k < np - 1; k++) {
          var ax = pts[k * 2], ay = pts[k * 2 + 1], ex2 = pts[k * 2 + 2], ey2 = pts[k * 2 + 3], sl = Math.sqrt((ex2 - ax) * (ex2 - ax) + (ey2 - ay) * (ey2 - ay)) || 1e-4, dxu = (ex2 - ax) / sl, dyu = (ey2 - ay) / sl;
          var mnx = Math.max(0, Math.floor(Math.min(ax, ex2) - wr - 1)), mxx = Math.min(w - 1, Math.ceil(Math.max(ax, ex2) + wr + 1));
          var mny = Math.max(0, Math.floor(Math.min(ay, ey2) - wr - 1)), mxy = Math.min(h - 1, Math.ceil(Math.max(ay, ey2) + wr + 1));
          for (var yy2 = mny; yy2 <= mxy; yy2++) for (var xx2 = mnx; xx2 <= mxx; xx2++) {
            var rx = xx2 - ax, ry = yy2 - ay, t = rx * dxu + ry * dyu, tc = t < 0 ? 0 : t > sl ? sl : t, ox = rx - dxu * tc, oy = ry - dyu * tc, d;
            if (ox * ox + oy * oy > (wr + 1) * (wr + 1)) continue;
            d = Math.sqrt(ox * ox + oy * oy);
            var perp = (ry * dxu - rx * dyu) / wr, br = 0.5, edge = wr;
            if (!flat) {   /* bristles: a row of random values across the stroke, read from the noise table */
              var bf = (perp + 1.2) * nb2, bi = bf | 0, bt = bf - bi, al = (len0 + tc) / (wr * 2.5), ai = al | 0;
              br = NT[(bo + bi) & 262143] * (1 - bt) + NT[(bo + bi + 1) & 262143] * bt;
              edge = wr * (0.82 + 0.24 * (NT[(bo + 97 + ai) & 262143] * (1 - (al - ai)) + NT[(bo + 98 + ai) & 262143] * (al - ai)) + 0.1 * (br - 0.5));
            }
            var a = (edge - d) / 1.3 + 0.5; if (a <= 0) continue; if (a > 1) a = 1; a *= o.opac;
            var p2 = yy2 * w + xx2, tone = 1 + (br - 0.5) * o.streak;
            C0[p2] += (cr * tone - C0[p2]) * a; C1[p2] += (cg * tone - C1[p2]) * a; C2[p2] += (cb * tone - C2[p2]) * a;
            var rim = d / wr, hv = o.knife ? hb * (0.75 + 0.5 * sstep(0.55, 0.95, rim) * (perp > 0 ? 1 : 0.3)) + (br - 0.5) * 0.12 : hb * (0.6 + 0.4 * (1 - rim * rim)) + (br - 0.5) * o.ridge;
            Hh[p2] += (hv - Hh[p2]) * a;
          }
          len0 += sl;
        }
        count++;
      }
    }
    return { C: C, H: Hh, strokes: count };
  }
  /* A small palette by k-means (seeded maximin start) on a fixed grid of samples. */
  function palette(P, w, h, K, seed) {
    var gx = 120, gy = Math.max(8, Math.round(120 * h / w)), m = gx * gy, S = F(m * 3), i, k, c;
    for (i = 0; i < m; i++) { var x = ((i % gx) + 0.5) / gx * w - 0.5, y = (((i / gx) | 0) + 0.5) / gy * h - 0.5; for (c = 0; c < 3; c++) S[i * 3 + c] = bil(P[c], w, h, x, y); }
    var cen = F(K * 3), first = (hash(1, 2, seed) * m) | 0, dmin = F(m).fill(1e9);
    for (c = 0; c < 3; c++) cen[c] = S[first * 3 + c];
    for (k = 1; k < K; k++) {
      var best = 0, bd = -1;
      for (i = 0; i < m; i++) {
        var dr = S[i * 3] - cen[k * 3 - 3], dg = S[i * 3 + 1] - cen[k * 3 - 2], db = S[i * 3 + 2] - cen[k * 3 - 1], d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
        if (d < dmin[i]) dmin[i] = d; if (dmin[i] > bd) { bd = dmin[i]; best = i; }
      }
      for (c = 0; c < 3; c++) cen[k * 3 + c] = S[best * 3 + c];
    }
    var acc = new Float64Array(K * 4);
    for (var it = 0; it < 10; it++) {
      acc.fill(0);
      for (i = 0; i < m; i++) {
        var r = S[i * 3], g = S[i * 3 + 1], b = S[i * 3 + 2], bk = 0, bdd = 1e9;
        for (k = 0; k < K; k++) { var e0 = r - cen[k * 3], e1 = g - cen[k * 3 + 1], e2 = b - cen[k * 3 + 2], dd = 2 * e0 * e0 + 4 * e1 * e1 + 3 * e2 * e2; if (dd < bdd) { bdd = dd; bk = k; } }
        acc[bk * 4] += r; acc[bk * 4 + 1] += g; acc[bk * 4 + 2] += b; acc[bk * 4 + 3]++;
      }
      for (k = 0; k < K; k++) if (acc[k * 4 + 3]) for (c = 0; c < 3; c++) cen[k * 3 + c] = acc[k * 4 + c] / acc[k * 4 + 3];
    }
    return cen;
  }
  /* Delaunay triangulation (Bowyer 1981, Watson 1981), points sorted by x so finished triangles leave the search. */
  function delaunay(pts) {
    var n = pts.length / 2, idx = [], i, j;
    for (i = 0; i < n; i++) idx.push(i);
    idx.sort(function (a, b) { return pts[a * 2] - pts[b * 2] || pts[a * 2 + 1] - pts[b * 2 + 1]; });
    var minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
    for (i = 0; i < n; i++) { minx = Math.min(minx, pts[i * 2]); maxx = Math.max(maxx, pts[i * 2]); miny = Math.min(miny, pts[i * 2 + 1]); maxy = Math.max(maxy, pts[i * 2 + 1]); }
    var dm = Math.max(maxx - minx, maxy - miny) || 1, mx = (minx + maxx) / 2, my = (miny + maxy) / 2;
    var P = Array.prototype.slice.call(pts); P.push(mx - 20 * dm, my - dm, mx, my + 20 * dm, mx + 20 * dm, my - dm);
    function circ(a, b, c) {
      var ax = P[a * 2], ay = P[a * 2 + 1], bx = P[b * 2] - ax, by = P[b * 2 + 1] - ay, cx = P[c * 2] - ax, cy = P[c * 2 + 1] - ay;
      var d = 2 * (bx * cy - by * cx) || 1e-12, ux = (cy * (bx * bx + by * by) - by * (cx * cx + cy * cy)) / d, uy = (bx * (cx * cx + cy * cy) - cx * (bx * bx + by * by)) / d;
      return { a: a, b: b, c: c, x: ax + ux, y: ay + uy, r2: ux * ux + uy * uy };
    }
    var open = [circ(n, n + 1, n + 2)], done = [], edges = [];
    for (i = 0; i < n; i++) {
      var p = idx[i], px = P[p * 2], py = P[p * 2 + 1]; edges.length = 0;
      for (j = open.length - 1; j >= 0; j--) {
        var t = open[j], dx = px - t.x;
        if (dx > 0 && dx * dx > t.r2) { done.push(t); open.splice(j, 1); continue; }
        var dy = py - t.y;
        if (dx * dx + dy * dy - t.r2 > 1e-9) continue;
        edges.push(t.a, t.b, t.b, t.c, t.c, t.a); open.splice(j, 1);
      }
      /* drop edges that appear twice */
      for (j = 0; j < edges.length; j += 2) {
        if (edges[j] < 0) continue;
        for (var k = j + 2; k < edges.length; k += 2) {
          if ((edges[j] === edges[k] && edges[j + 1] === edges[k + 1]) || (edges[j] === edges[k + 1] && edges[j + 1] === edges[k])) { edges[j] = edges[k] = -1; break; }
        }
      }
      for (j = 0; j < edges.length; j += 2) if (edges[j] >= 0) open.push(circ(edges[j], edges[j + 1], p));
    }
    var out = [], all = done.concat(open);
    for (i = 0; i < all.length; i++) if (all[i].a < n && all[i].b < n && all[i].c < n) out.push(all[i].a, all[i].b, all[i].c);
    return out;
  }
  /* Points placed by detail: a coarse jittered grid everywhere, finer cells where the picture has more going on. */
  function detailSites(c, baseRef, levels, thr, seed) {
    var w = c.w, h = c.h, s = c.s, det = c.memo('det', function () { return gauss(c.etf(2 * s).raw, w, h, 6 * s); });
    var pts = [], skin = c.o.face ? c.skin() : null;
    function cell(x0, y0, size, lev, gx, gy) {
      var cx = x0 + size / 2, cy = y0 + size / 2, px = clamp(cx, 0, w - 1) | 0, py = clamp(cy, 0, h - 1) | 0, d = det[py * w + px] + (skin ? skin[py * w + px] * 0.02 : 0);
      if (lev < levels && d > thr * (1 + lev * 0.9)) {
        var hs = size / 2;
        cell(x0, y0, hs, lev + 1, gx * 2, gy * 2); cell(x0 + hs, y0, hs, lev + 1, gx * 2 + 1, gy * 2);
        cell(x0, y0 + hs, hs, lev + 1, gx * 2, gy * 2 + 1); cell(x0 + hs, y0 + hs, hs, lev + 1, gx * 2 + 1, gy * 2 + 1);
        return;
      }
      var jx = (hash(gx, gy, seed + lev * 101) - 0.5) * 0.7 * size, jy = (hash(gx, gy, seed + lev * 101 + 50) - 0.5) * 0.7 * size;
      pts.push(clamp(cx + jx, 0, w - 1), clamp(cy + jy, 0, h - 1));
    }
    var g = baseRef * s, cols = Math.ceil(w / g), rows = Math.ceil(h / g);
    for (var gy = 0; gy < rows; gy++) for (var gx = 0; gx < cols; gx++) cell(gx * g, gy * g, g, 0, gx, gy);
    return pts;
  }
  /* ---------- drawing the result ---------- */
  var PAPER = { white: [0.985, 0.98, 0.968], cream: [0.957, 0.928, 0.86], toned: [0.83, 0.775, 0.68] };
  var STY = {}, ORDER = [];
  function style(id, def) { def.id = id; STY[id] = def; ORDER.push(id); }

  /* One band of rows of the output. Fields made at the working size are read at the output size here, and grain,
     paper, hatching and hard edges are worked out per output pixel, so a large export is sharp and bands join
     without a seam (nothing in a band depends on its neighbours). */
  function Band(f, W, H, y0, y1) {
    this.f = f; this.W = W; this.H = H; this.y0 = y0; this.y1 = y1; this.rows = y1 - y0;
    this.k = W / f.w; this.so = Math.sqrt(W * H) / 866; this.out = new Uint8ClampedArray(W * this.rows * 4);
  }
  Band.prototype.up = function (p, pad) {
    var f = this.f, W = this.W, fw = f.w, fh = f.h, y0 = this.y0, rows = this.rows; pad = pad || 0;
    if (W === fw && this.H === fh && !pad) return p.subarray(y0 * W, (y0 + rows) * W);
    var o = F(W * (rows + 2 * pad)), sx = fw / W, sy = fh / this.H, xi = new Int32Array(W), xf = F(W), x;
    for (x = 0; x < W; x++) { var fx = (x + 0.5) * sx - 0.5; fx = fx < 0 ? 0 : fx > fw - 1.001 ? fw - 1.001 : fx; xi[x] = fx | 0; xf[x] = fx - xi[x]; }
    for (var r = 0; r < rows + 2 * pad; r++) {
      var fy = (y0 + r - pad + 0.5) * sy - 0.5; fy = fy < 0 ? 0 : fy > fh - 1.001 ? fh - 1.001 : fy;
      var iy = fy | 0, ty = fy - iy, a = iy * fw, b = a + fw, oo = r * W;
      for (x = 0; x < W; x++) { var i = xi[x], t = xf[x], v0 = p[a + i] + (p[a + i + 1] - p[a + i]) * t, v1 = p[b + i] + (p[b + i + 1] - p[b + i]) * t; o[oo + x] = v0 + (v1 - v0) * ty; }
    }
    return o;
  };
  Band.prototype.alpha = function () {
    if (!this.f.A) return;
    var a = this.up(this.f.A), o = this.out;
    for (var i = 0, n = a.length; i < n; i++) o[i * 4 + 3] = a[i] * 255;
  };
  function put(o, j, r, g, b) { o[j] = r * 255 + 0.5; o[j + 1] = g * 255 + 0.5; o[j + 2] = b * 255 + 0.5; o[j + 3] = 255; }

  /* Tone matched to how pencil drawings spread their greys (Lu, Xu, Jia 2012): mostly light, a band of mid greys,
     a little dark. */
  function toneMatch(P, n, wB, wM, wD) {
    var hist = new Float64Array(256), tgt = new Float64Array(256), i, sum = 0, o = F(n);
    for (i = 0; i < n; i++) hist[clamp(P[i] * 255, 0, 255) | 0]++;
    for (i = 0; i < 256; i++) {
      var v = wB * Math.exp(-(255 - i) / 9) / 9 + (i >= 105 && i <= 225 ? wM / 120 : 0) + wD * Math.exp(-(i - 90) * (i - 90) / 242) / 27.6;
      tgt[i] = v; sum += v;
    }
    var lut = F(256), acc = 0, tacc = tgt[0] / sum, j = 0;
    for (i = 0; i < 256; i++) {
      acc += hist[i] / n;
      while (j < 255 && tacc < acc) { j++; tacc += tgt[j] / sum; }
      lut[i] = j / 255;
    }
    for (i = 1; i < 255; i++) lut[i] = (lut[i - 1] + 2 * lut[i] + lut[i + 1]) / 4;
    for (i = 0; i < n; i++) { var f = clamp(P[i] * 255, 0, 254.99), b = f | 0; o[i] = lut[b] + (lut[b + 1] - lut[b]) * (f - b); }
    return o;
  }
  /* Shared start of the drawn styles: cleaned brightness, edge flow, line field, sketchy smear. */
  function* drawBase(c, o, p) {
    var w = c.w, h = c.h, n = c.n, s = c.s, Ln = c.Ln(); yield 0.08;
    var Lg = guided(Ln, [Ln], w, h, Math.max(1, Math.round(p.gr * s)), p.eps)[0]; yield 0.22;
    var etf = c.etf(p.flow * s); yield 0.4;
    var H = fdog(Lg, w, h, etf, Math.max(0.45, p.se * s), p.sm * s, p.tau); yield 0.62;
    var skin = o.face ? c.skin() : null, E = lineOf(H, n, p.phi, skin, 0.6);
    if (p.smear) {
      var ink = F(n), i; for (i = 0; i < n; i++) ink[i] = 1 - E[i];
      var sm = lineSmear(ink, w, h, etf, p.smear * s);
      for (i = 0; i < n; i++) E[i] = 1 - clamp(0.6 * ink[i] + 1.15 * sm[i], 0, 1);
    }
    yield 0.75;
    return { Ln: Ln, Lg: Lg, etf: etf, E: E, H: H, skin: skin };
  }
  function fields(c, extra) { var f = { w: c.w, h: c.h, s: c.s }; if (c.A) f.A = c.A; for (var k in extra) f[k] = extra[k]; return f; }
  var ANG = Math.PI / 180;

  /* ----- Pencil ----- */
  function* pencilAn(c, o) {
    var s = c.s, st = o.strength;
    var b = yield* drawBase(c, o, { gr: 3, eps: 0.004 + 0.02 * (1 - o.detail), flow: 2.2, se: 0.7 + 0.9 * o.line, sm: 2.6, tau: 0.985, phi: 60 + 300 * o.detail, smear: 8 });
    var Ts = guided(b.Ln, [b.Ln], c.w, c.h, Math.max(2, Math.round(5 * s)), 0.012)[0];
    var T = toneMatch(Ts, c.n, 0.78 - 0.34 * st, 0.2 + 0.2 * st, 0.02 + 0.14 * st), ti; for (ti = 0; ti < c.n; ti++) T[ti] = 0.55 * T[ti] + 0.45 * (1 - (1 - Ts[ti]) * (0.75 + 0.3 * st)); yield 0.95;
    var f = fields(c, { E: b.E, T: T });
    if (o.style === 'colourpencil') {
      var C = c.smooth(4 * s, 0.01, c.rgbN()), n = c.n;
      for (var i = 0; i < n; i++) {
        var r = C[0][i], g = C[1][i], bl = C[2][i], m = (r + g + bl) / 3, k = 1.35 + 0.5 * st;
        C[0][i] = clamp(m + (r - m) * k, 0, 1); C[1][i] = clamp(m + (g - m) * k, 0, 1); C[2][i] = clamp(m + (bl - m) * k, 0, 1);
      }
      f.C = C; f.T = Ts;
    }
    return f;
  }
  function pencilComp(f, o, bd) {
    var W = bd.W, rows = bd.rows, so = bd.so, out = bd.out, T = bd.up(f.T), E = bd.up(f.E), pc = PAPER[o.paper] || PAPER.white, seed = o.seed | 0;
    var a1 = (-52 + (hash(1, 1, seed) - 0.5) * 30) * ANG, a2 = a1 + (68 + hash(2, 1, seed) * 30) * ANG, c1 = Math.cos(a1), s1 = Math.sin(a1), c2 = Math.cos(a2), s2 = Math.sin(a2);
    var col = f.C ? [bd.up(f.C[0]), bd.up(f.C[1]), bd.up(f.C[2])] : null, st = o.strength;
    for (var y = 0, i = 0, j = 0; y < rows; y++) {
      var v = (bd.y0 + y) / so;
      for (var x = 0; x < W; x++, i++, j += 4) {
        var u = x / so, grain = 0.6 * vnoise(u * 0.7, v * 0.7, 11) + 0.4 * vnoise(u * 0.23, v * 0.23, 12);
        var m = streak(u, v, c1, s1, 46, 1.5, seed + 1), ln = (1 - E[i]) * (0.7 + 0.55 * grain), pap = 0.965 + 0.05 * grain;
        if (!col) {
          var d = 1 - T[i];
          if (d > 0.4) { var m2 = streak(u, v, c2, s2, 40, 1.5, seed + 2), t2 = sstep(0.4, 0.75, d); m = m + (Math.max(m, m2) - m) * t2; }
          var g = Math.pow(d, 1.15) * (0.22 + 1.15 * sstep(0.28, 0.72, m)) * (0.72 + 0.56 * grain) * sstep(0.06, 0.3, d) + d * 0.2;
          if (g > 0.93) g = 0.93; ln *= 0.92; if (ln > 0.9) ln = 0.9;
          var dark = 1 - (1 - g) * (1 - ln);
          put(out, j, pc[0] * pap * (1 - dark) + 0.16 * dark, pc[1] * pap * (1 - dark) + 0.16 * dark, pc[2] * pap * (1 - dark) + 0.185 * dark);
        } else {
          var r = col[0][i], gg = col[1][i], b = col[2][i], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), need = Math.max(1 - T[i], (mx - mn) * 1.2);
          var m3 = streak(u, v, c2, s2, 40, 1.6, seed + 2), tex = 0.5 * sstep(0.25, 0.75, m) + 0.5 * sstep(0.25, 0.75, m3);
          var a0 = sstep(0.05, 0.85, need), cov = clamp(a0 * (0.55 + 0.3 * st) + (0.75 - 0.3 * a0) * tex * sstep(0.02, 0.3, need), 0, 1) * (0.75 + 0.5 * grain);
          if (cov > 1) cov = 1; if (ln > 0.85) ln = 0.85; ln *= 0.9;
          var pr = pc[0] * pap * (1 - cov * (1 - r)), pg = pc[1] * pap * (1 - cov * (1 - gg)), pb = pc[2] * pap * (1 - cov * (1 - b));
          put(out, j, pr + (r * 0.3 - pr) * ln, pg + (gg * 0.3 - pg) * ln, pb + (b * 0.32 - pb) * ln);
        }
      }
    }
    bd.alpha();
  }
  style('pencil', { name: 'Pencil sketch', group: 'sketch', ctl: ['line', 'paper'], def: { strength: 60, detail: 55, line: 35, paper: 'white' }, an: pencilAn, comp: pencilComp });
  style('colourpencil', { name: 'Coloured pencil', group: 'sketch', ctl: ['line', 'paper'], def: { strength: 60, detail: 55, line: 30, paper: 'white' }, an: pencilAn, comp: pencilComp });

  /* ----- Charcoal ----- */
  style('charcoal', { name: 'Charcoal', group: 'sketch', ctl: ['line', 'paper'], def: { strength: 65, detail: 45, line: 45, paper: 'cream' },
    an: function* (c, o) {
      var s = c.s, st = o.strength;
      var b = yield* drawBase(c, o, { gr: 3, eps: 0.012, flow: 2.6, se: 1.0 + 1.3 * o.line, sm: 3.2, tau: 0.982, phi: 60 + 240 * o.detail, smear: 10 });
      var Ts = guided(b.Ln, [b.Ln], c.w, c.h, Math.max(2, Math.round(4 * s)), 0.012)[0];
      var T = gauss(toneMatch(Ts, c.n, 0.62 - 0.3 * st, 0.24 + 0.06 * st, 0.14 + 0.24 * st), c.w, c.h, 0.7 * s); yield 0.95;
      return fields(c, { E: b.E, T: T });
    },
    comp: function (f, o, bd) {
      var W = bd.W, rows = bd.rows, so = bd.so, out = bd.out, T = bd.up(f.T), E = bd.up(f.E), pc = PAPER[o.paper] || PAPER.cream, seed = o.seed | 0;
      var a1 = (-40 + (hash(1, 1, seed) - 0.5) * 40) * ANG, c1 = Math.cos(a1), s1 = Math.sin(a1);
      for (var y = 0, i = 0, j = 0; y < rows; y++) {
        var v = (bd.y0 + y) / so;
        for (var x = 0; x < W; x++, i++, j += 4) {
          var u = x / so, tooth = 0.55 * vnoise(u * 0.5, v * 0.5, 21) + 0.3 * vnoise(u * 0.17, v * 0.17, 22) + 0.15 * vnoise(u * 1.3, v * 1.3, 23);
          var d = 1 - T[i], sm = streak(u, v, c1, s1, 90, 7, seed + 4), dep = Math.pow(d, 1.25) * (0.8 + 0.4 * sm);
          var g = dep * (0.3 + 0.95 * sstep(0.32, 0.68, tooth + (dep - 0.45) * 1.1)) + d * 0.1;
          var ln = (1 - E[i]) * (0.35 + 1.0 * sstep(0.25, 0.65, tooth + (1 - E[i]) * 0.45));
          if (g > 0.96) g = 0.96; if (ln > 0.95) ln = 0.95;
          var dark = 1 - (1 - g) * (1 - ln), pap = 0.96 + 0.06 * tooth;
          put(out, j, pc[0] * pap * (1 - dark) + 0.085 * dark, pc[1] * pap * (1 - dark) + 0.08 * dark, pc[2] * pap * (1 - dark) + 0.078 * dark);
        }
      }
      bd.alpha();
    } });

  /* ----- Ink (XDoG) ----- */
  style('ink', { name: 'Ink drawing', group: 'sketch', ctl: ['line', 'colour'], def: { strength: 50, detail: 55, line: 40, colour: 'bw', paper: 'white' },
    an: function* (c, o) {
      var w = c.w, h = c.h, n = c.n, s = c.s, Ln = c.Ln(); yield 0.08;
      var Lg = guided(Ln, [Ln], w, h, Math.max(1, Math.round(2.5 * s)), 0.006 + 0.02 * (1 - o.detail))[0]; yield 0.2;
      var etf = c.etf(2.4 * s), p = 16 + 22 * o.detail, se = Math.max(0.5, (0.8 + 1.1 * o.line) * s); yield 0.35;
      var U = fdog(Lg, w, h, etf, se, 3 * s, p / (1 + p)), i; yield 0.6;
      var skin = o.face ? c.skin() : null;
      for (i = 0; i < n; i++) U[i] = U[i] * (1 + p) + (skin ? 0.07 * skin[i] : 0);
      var H = fdog(Lg, w, h, etf, se * 0.8, 3 * s, 0.985), E = lineOf(H, n, 70 + 260 * o.detail, skin, 0.6); yield 0.9;
      var f = fields(c, { U: U, E: E });
      if (o.colour !== 'bw') f.C = c.smooth(6 * s, 0.03, c.rgbN());
      return f;
    },
    comp: function (f, o, bd) {
      var W = bd.W, rows = bd.rows, so = bd.so, out = bd.out, U = bd.up(f.U), E = bd.up(f.E), pc = PAPER[o.paper] || PAPER.white;
      var eps = 0.2 + 0.36 * o.strength, aa = 0.05 + 0.12 / bd.k, e = clamp(0.34 / bd.k, 0.08, 0.34);
      var col = f.C ? [bd.up(f.C[0]), bd.up(f.C[1]), bd.up(f.C[2])] : null, soft = o.colour === 'soft';
      for (var y = 0, i = 0, j = 0; y < rows; y++) {
        var v = (bd.y0 + y) / so;
        for (var x = 0; x < W; x++, i++, j += 4) {
          var u = x / so, ink = 1 - sstep(eps - aa, eps + aa, U[i]), l2 = 1 - sstep(0.5 - e, 0.5 + e, E[i]);
          if (l2 > ink) ink = l2; ink *= 0.97;
          var pap = 0.975 + 0.035 * vnoise(u * 0.5, v * 0.5, 31), pr = pc[0] * pap, pg = pc[1] * pap, pb = pc[2] * pap;
          if (col) {
            var wsh = 0.5 + 0.5 * fbm(u / 50, v / 50, 33, 2), k = soft ? 0.42 : 0.8, r = col[0][i], g = col[1][i], b = col[2][i], m = (r + g + b) / 3, sat = soft ? 1.1 : 1.45;
            r = clamp(m + (r - m) * sat, 0, 1); g = clamp(m + (g - m) * sat, 0, 1); b = clamp(m + (b - m) * sat, 0, 1);
            k *= 0.75 + 0.5 * wsh; pr *= 1 - k * (1 - r) * 0.85; pg *= 1 - k * (1 - g) * 0.85; pb *= 1 - k * (1 - b) * 0.85;
          }
          put(out, j, pr + (0.06 - pr) * ink, pg + (0.06 - pg) * ink, pb + (0.085 - pb) * ink);
        }
      }
      bd.alpha();
    } });

  /* ----- Pen and cross-hatch ----- */
  style('hatch', { name: 'Pen and cross-hatch', group: 'sketch', ctl: ['line', 'paper'], def: { strength: 60, detail: 55, line: 30, paper: 'cream' },
    an: function* (c, o) {
      var s = c.s;
      var b = yield* drawBase(c, o, { gr: 3, eps: 0.006 + 0.02 * (1 - o.detail), flow: 2.4, se: 0.65 + 0.9 * o.line, sm: 3, tau: 0.985, phi: 70 + 280 * o.detail, smear: 0 });
      var Ts = guided(b.Ln, [b.Ln], c.w, c.h, Math.max(2, Math.round(4 * s)), 0.01)[0]; yield 0.95;
      return fields(c, { E: b.E, T: Ts });
    },
    comp: function (f, o, bd) {
      var W = bd.W, rows = bd.rows, so = bd.so, out = bd.out, T = bd.up(f.T), E = bd.up(f.E), pc = PAPER[o.paper] || PAPER.cream, seed = o.seed | 0;
      var base = (-48 + (hash(3, 1, seed) - 0.5) * 24), angs = [base, base + 82, base - 28, base + 46], thr = [0.3, 0.5, 0.66, 0.8], ca = [], sa = [], L;
      for (L = 0; L < 4; L++) { ca.push(Math.cos(angs[L] * ANG)); sa.push(Math.sin(angs[L] * ANG)); }
      var per = 4.6 - 1.2 * o.detail + 0.8, aa = 0.55 / so, e = clamp(0.34 / bd.k, 0.08, 0.34), gain = 0.75 + 0.7 * o.strength, lw = 0.3 + 0.5 * o.line;
      for (var y = 0, i = 0, j = 0; y < rows; y++) {
        var v = (bd.y0 + y) / so;
        for (var x = 0; x < W; x++, i++, j += 4) {
          var u = x / so, d = (1 - T[i]) * gain, ink = 1 - sstep(0.5 - e, 0.5 + e, E[i]);
          for (L = 0; L < 4 && ink < 0.99; L++) {
            if (d <= thr[L]) break;
            var a = u * ca[L] + v * sa[L], b = v * ca[L] - u * sa[L];
            b += 1.5 * (vnoise(a / 55, b / 30, seed + 40 + L) - 0.5);
            var q = b / per, li = Math.floor(q), t = Math.abs(q - li - 0.5) * per, hl = hash(li, L, seed + 50);
            var gate = vnoise(a / (22 + 30 * hl) + hl * 91, li * 0.37, seed + 60 + L);
            var wd = lw * (0.55 + 1.1 * clamp((d - thr[L]) / 0.3, 0, 1)) * (0.75 + 0.5 * hl);
            var k = sstep(wd + aa, wd - aa, t) * sstep(0.2, 0.3, gate + (d - thr[L]) * 0.8);
            if (k > ink) ink = k;
          }
          if (d > 0.97) ink = Math.max(ink, sstep(0.97, 1.02, d));
          var pap = 0.97 + 0.04 * vnoise(u * 0.5, v * 0.5, 31); ink *= 0.96;
          put(out, j, pc[0] * pap * (1 - ink) + 0.07 * ink, pc[1] * pap * (1 - ink) + 0.065 * ink, pc[2] * pap * (1 - ink) + 0.09 * ink);
        }
      }
      bd.alpha();
    } });

  /* ----- Line art, a colouring page ----- */
  style('lineart', { name: 'Colouring page', group: 'sketch', ctl: ['line'], def: { strength: 50, detail: 45, line: 45 },
    an: function* (c, o) {
      var w = c.w, h = c.h, n = c.n, s = c.s, Ln = c.Ln(); yield 0.08;
      var r = Math.max(2, Math.round((3 + 5 * o.strength) * s)), Lg = guided(Ln, [Ln], w, h, r, 0.008 + 0.012 * o.strength)[0]; yield 0.3;
      var etf = c.etf(3 * s), se = Math.max(0.6, (0.9 + 1.3 * o.line) * s); yield 0.45;
      var H = fdog(Lg, w, h, etf, se, 4 * s, 0.982); yield 0.7;
      var E = lineOf(H, n, 140 + 520 * o.detail, o.face ? c.skin() : null, 0.5);
      E = gauss(E, w, h, 0.45 * s);
      despeckle(E, w, h, 0.72, Math.round((30 - 18 * o.detail) * s * s + 4)); yield 0.95;
      return fields(c, { E: E });
    },
    comp: function (f, o, bd) {
      var W = bd.W, rows = bd.rows, out = bd.out, E = bd.up(f.E), e = clamp(0.22 / bd.k, 0.05, 0.22);
      for (var i = 0, j = 0, n = W * rows; i < n; i++, j += 4) { var p = sstep(0.72 - e, 0.72 + e, E[i]); put(out, j, p, p, p); }
      bd.alpha();
    } });

  /* ----- Blueprint ----- */
  style('blueprint', { name: 'Blueprint', group: 'sketch', ctl: ['line'], def: { strength: 60, detail: 55, line: 35 },
    an: function* (c, o) {
      var b = yield* drawBase(c, o, { gr: 3, eps: 0.008 + 0.02 * (1 - o.detail), flow: 2.6, se: 0.7 + 1.0 * o.line, sm: 3.2, tau: 0.985, phi: 70 + 280 * o.detail, smear: 0 });
      var G = gauss(b.E, c.w, c.h, 3 * c.s); yield 0.95;
      return fields(c, { E: b.E, G: G, T: gauss(b.Ln, c.w, c.h, 3 * c.s) });
    },
    comp: function (f, o, bd) {
      var W = bd.W, rows = bd.rows, so = bd.so, out = bd.out, E = bd.up(f.E), G = bd.up(f.G), T = bd.up(f.T), e = clamp(0.36 / bd.k, 0.1, 0.36), aa = 0.6 / so, st = o.strength;
      for (var y = 0, i = 0, j = 0; y < rows; y++) {
        var v = (bd.y0 + y) / so, gy1 = Math.abs(v / 36 - Math.round(v / 36)) * 36, gy2 = Math.abs(v / 180 - Math.round(v / 180)) * 180;
        for (var x = 0; x < W; x++, i++, j += 4) {
          var u = x / so, mot = fbm(u / 140, v / 140, 71, 3), fib = vnoise(u * 0.6, v * 0.6, 72);
          var gx1 = Math.abs(u / 36 - Math.round(u / 36)) * 36, gx2 = Math.abs(u / 180 - Math.round(u / 180)) * 180;
          var grid = 0.1 * sstep(0.35 + aa, 0.35 - aa, Math.min(gx1, gy1)) + 0.14 * sstep(0.6 + aa, 0.6 - aa, Math.min(gx2, gy2));
          var ln = (1 - sstep(0.5 - e, 0.5 + e, E[i])) * (0.82 + 0.18 * fib) + (1 - G[i]) * 0.5 * st + (1 - T[i]) * 0.05, k = clamp(ln + grid, 0, 1), sh = 0.86 + 0.26 * mot + 0.04 * fib;
          put(out, j, 0.06 * sh + (0.93 - 0.06 * sh) * k, 0.2 * sh + (0.96 - 0.2 * sh) * k, 0.5 * sh + (1 - 0.5 * sh) * k);
        }
      }
      bd.alpha();
    } });

  /* ----- Chalk on a board ----- */
  style('chalk', { name: 'Chalkboard', group: 'sketch', ctl: ['line', 'colour'], def: { strength: 60, detail: 50, line: 45, colour: 'bw' },
    an: function* (c, o) {
      var s = c.s;
      var b = yield* drawBase(c, o, { gr: 4, eps: 0.015, flow: 2.8, se: 1.0 + 1.3 * o.line, sm: 3.2, tau: 0.983, phi: 45 + 220 * o.detail, smear: 6 });
      var Ts = guided(b.Ln, [b.Ln], c.w, c.h, Math.max(2, Math.round(6 * s)), 0.02)[0]; yield 0.95;
      var f = fields(c, { E: b.E, T: Ts });
      if (o.colour !== 'bw') f.C = c.smooth(6 * s, 0.03, c.rgbN());
      return f;
    },
    comp: function (f, o, bd) {
      var W = bd.W, rows = bd.rows, so = bd.so, out = bd.out, T = bd.up(f.T), E = bd.up(f.E), seed = o.seed | 0, st = o.strength;
      var a1 = (-55 + (hash(1, 1, seed) - 0.5) * 30) * ANG, c1 = Math.cos(a1), s1 = Math.sin(a1);
      var col = f.C ? [bd.up(f.C[0]), bd.up(f.C[1]), bd.up(f.C[2])] : null, soft = o.colour === 'soft';
      for (var y = 0, i = 0, j = 0; y < rows; y++) {
        var v = (bd.y0 + y) / so;
        for (var x = 0; x < W; x++, i++, j += 4) {
          var u = x / so, tooth = 0.6 * vnoise(u * 0.55, v * 0.55, 81) + 0.4 * vnoise(u * 0.19, v * 0.19, 82), dust = fbm(u / 110, v / 110, 83, 3);
          var lraw = 1 - E[i], ln = lraw * (0.3 + 1.0 * sstep(0.28, 0.6, tooth + lraw * 0.5));
          var br = sstep(0.62 - 0.2 * st, 1, T[i]), m = streak(u, v, c1, s1, 50, 2.2, seed + 3);
          var sh = br * br * (0.7 + 0.3 * sstep(0.35, 0.7, m)) * sstep(0.3, 0.62, tooth + br * 0.35) * (0.3 + 0.4 * st);
          var k = 1 - (1 - clamp(ln, 0, 0.95)) * (1 - clamp(sh, 0, 0.9));
          var bs = 0.8 + 0.5 * dust + 0.06 * tooth, br0 = 0.105 * bs, bg0 = 0.15 * bs, bb0 = 0.135 * bs, cr = 0.95, cg = 0.95, cb = 0.92;
          if (col) {
            var r = col[0][i], g = col[1][i], b = col[2][i], mx = Math.max(r, g, b, 0.001), sat = soft ? 0.45 : 0.85;
            cr = 0.95 + (r / mx - 0.95) * sat; cg = 0.95 + (g / mx - 0.95) * sat; cb = 0.92 + (b / mx - 0.92) * sat;
          }
          put(out, j, br0 + (cr - br0) * k, bg0 + (cg - bg0) * k, bb0 + (cb - bb0) * k);
        }
      }
      bd.alpha();
    } });
  function satur(C, n, k, lift) {
    for (var i = 0; i < n; i++) {
      var r = C[0][i], g = C[1][i], b = C[2][i], m = (r + g + b) / 3;
      r = m + (r - m) * k; g = m + (g - m) * k; b = m + (b - m) * k;
      if (lift) { r = 1 - (1 - r) * lift; g = 1 - (1 - g) * lift; b = 1 - (1 - b) * lift; }
      C[0][i] = r < 0 ? 0 : r > 1 ? 1 : r; C[1][i] = g < 0 ? 0 : g > 1 ? 1 : g; C[2][i] = b < 0 ? 0 : b > 1 ? 1 : b;
    }
    return C;
  }
  function tone3(C, n, mode) {   /* colour: full, soft or black and white */
    if (mode === 'full' || !mode) return C;
    for (var i = 0; i < n; i++) {
      var r = C[0][i], g = C[1][i], b = C[2][i], l = 0.299 * r + 0.587 * g + 0.114 * b;
      if (mode === 'bw') { C[0][i] = C[1][i] = C[2][i] = l; } else { C[0][i] = 1 - (1 - (l + (r - l) * 0.55)) * 0.86; C[1][i] = 1 - (1 - (l + (g - l) * 0.55)) * 0.86; C[2][i] = 1 - (1 - (l + (b - l) * 0.55)) * 0.86; }
    }
    return C;
  }
  /* Paint lit from the top left: the height map's slope lightens one side of every ridge and darkens the other. */
  function litComp(f, o, bd, p) {
    var W = bd.W, rows = bd.rows, so = bd.so, out = bd.out, R = bd.up(f.C[0]), G = bd.up(f.C[1]), B = bd.up(f.C[2]), Hh = bd.up(f.H, 1), k = bd.k * p.amt * 0.9 / Math.max(0.3, f.s);
    for (var y = 0, i = 0, j = 0; y < rows; y++) {
      var v = (bd.y0 + y) / so, hr = (y + 1) * W;
      for (var x = 0; x < W; x++, i++, j += 4) {
        var u = x / so, xm = x > 0 ? x - 1 : 0, xp = x < W - 1 ? x + 1 : x;
        var dh = (Hh[hr - W + xm] - Hh[hr + W + xp]) * k, sh = 1 + clamp(dh, -0.5, 0.5), sp = dh > 0.12 ? (dh - 0.12) * p.spec : 0;
        var a = u * 6.2832 / p.weave, b = v * 6.2832 / p.weave, wv = (Math.cos(a) * Math.sin(b) * 0.6 + Math.sin(a) * Math.cos(b)) * p.canvas * (0.6 + 0.8 * vnoise(u / 7, v / 7, 91));
        sh += wv;
        put(out, j, R[i] * sh + sp, G[i] * sh + sp, B[i] * sh + sp);
      }
    }
    bd.alpha();
  }

  /* ----- Oil ----- */
  style('oil', { name: 'Oil painting', group: 'painting', q: 0.56, ctl: ['brush', 'colour'], def: { strength: 65, detail: 50, brush: 45, colour: 'full' },
    an: function* (c, o) {
      var w = c.w, h = c.h, n = c.n, s = c.s, rgb = c.rgbN(); yield 0.05;
      var etf = c.etf(3.2 * s), rad = (2.6 + 7.5 * o.brush) * (0.65 + 0.6 * o.strength) * (1.25 - 0.5 * o.detail) * s; yield 0.15;
      var K = kuwahara(rgb, w, h, etf, rad, 1, 9, o.face ? c.skin() : null, 0.5); yield 0.7;
      satur(K, n, 1.22, 0); tone3(K, n, o.colour);
      var N = F(n), i = 0;
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++, i++) N[i] = vnoise(x / s * 0.55, y / s * 0.55, 95 + (o.seed | 0));
      var d0 = -0.7 + (hash(5, 5, o.seed | 0) - 0.5), bx = F(n), by = F(n);
      for (i = 0; i < n; i++) { var kf = clamp(etf.mg[i] * 9, 0, 1) * etf.an[i], ux = etf.tx[i], uy = etf.ty[i], wob = d0 + (vnoise((i % w) / s / 70, ((i / w) | 0) / s / 70, 96) - 0.5) * 1.6, dx = Math.cos(wob), dy = Math.sin(wob); if (ux * dx + uy * dy < 0) { ux = -ux; uy = -uy; } ux = ux * kf + dx * (1 - kf); uy = uy * kf + dy * (1 - kf); var ul = Math.sqrt(ux * ux + uy * uy) || 1; bx[i] = ux / ul; by[i] = uy / ul; }
      var Hh = lic(N, w, h, { tx: bx, ty: by }, 12 * s); yield 0.95;
      return fields(c, { C: K, H: Hh });
    },
    comp: function (f, o, bd) { litComp(f, o, bd, { amt: 0.5 + 0.5 * o.strength, spec: 0.15, weave: 3.4, canvas: 0.03 }); } });

  function* strokeAn(c, o, p) {
    var n = c.n, rgb = c.rgbN(); yield 0.05;
    rgb = [rgb[0].slice(), rgb[1].slice(), rgb[2].slice()]; satur(rgb, n, p.sat0, 0); tone3(rgb, n, o.colour);
    var etf = c.etf(3 * c.s); void etf; yield 0.2;
    p.skin = o.face ? c.skin() : null; p.seed = (o.seed | 0) + 7;
    var r = paint(c, rgb, p); yield 0.95;
    return fields(c, { C: r.C, H: gauss(r.H, c.w, c.h, 0.6), strokes: r.strokes });
  }
  /* ----- Impasto, palette knife ----- */
  style('impasto', { name: 'Thick paint', group: 'painting', q: 0.7, ctl: ['brush', 'colour'], def: { strength: 65, detail: 55, brush: 45, colour: 'full' },
    an: function* (c, o) {
      var b = 0.6 + 0.9 * o.brush, radii = [17 * b, 9 * b, 4.6 * b]; if (o.detail > 0.35) radii.push(2.4 * b);
      return yield* strokeAn(c, o, { radii: radii, grid: 1.15, thr: 0.34 - 0.2 * o.detail, faceK: 0.75, maxLen: 5, minLen: 1, fc: 0.7, flow: 1, swirl: 1.2, dir: -0.6 + (hash(5, 5, o.seed | 0) - 0.5) * 1.2,
        jit: 0.1, sat: 0.12, sat0: 1.18, opac: 1, knife: true, bristles: 2.5, streak: 0.1, ridge: 0.25 });
    },
    comp: function (f, o, bd) { litComp(f, o, bd, { amt: 0.16 + 0.2 * o.strength, spec: 0.35, weave: 3.4, canvas: 0.012 }); } });
  /* ----- Impressionist ----- */
  style('impression', { name: 'Impressionist', group: 'painting', q: 0.7, ctl: ['brush', 'colour'], def: { strength: 65, detail: 55, brush: 40, colour: 'full' },
    an: function* (c, o) {
      var b = 0.6 + 0.9 * o.brush, radii = [13 * b, 7.5 * b, 4.2 * b]; if (o.detail > 0.7) radii.push(2.6 * b);
      return yield* strokeAn(c, o, { radii: radii, grid: 1.2, thr: 0.36 - 0.2 * o.detail, faceK: 0.75, maxLen: 2, minLen: 1, fc: 0.8, flow: 0.8, swirl: 2.2, dir: -0.9 + (hash(5, 5, o.seed | 0) - 0.5) * 1.6,
        jit: 0.12 + 0.2 * o.strength, sat: 0.2 + 0.3 * o.strength, sat0: 1.2, opac: 1, knife: false, bristles: 4, streak: 0.16, ridge: 0.3 });
    },
    comp: function (f, o, bd) { litComp(f, o, bd, { amt: 0.16 + 0.18 * o.strength, spec: 0.15, weave: 3.4, canvas: 0.028 }); } });

  /* ----- Watercolour (after Bousseau et al. 2006: abstraction, wobble, pigment density from edges, flow and paper) ----- */
  style('watercolour', { name: 'Watercolour', group: 'painting', q: 0.62, ctl: ['line', 'colour'], def: { strength: 60, detail: 50, line: 25, colour: 'full' },
    an: function* (c, o) {
      var w = c.w, h = c.h, n = c.n, s = c.s, seed = o.seed | 0, i, x, y, k, rgb = c.rgbN(); yield 0.05;
      var r1 = Math.max(2, Math.round((3 + 6 * o.strength) * (1.3 - 0.6 * o.detail) * s)), S = guided(c.L, rgb, w, h, r1, 0.035); yield 0.25;
      S = guided(c.L, S, w, h, Math.max(1, r1 >> 1), 0.012); yield 0.4;
      /* glazes: brightness in soft steps, colour kept */
      var nl = 5 + Math.round(7 * o.detail), ph = 7;
      for (i = 0; i < n; i++) {
        var r = S[0][i], g = S[1][i], b = S[2][i], l = 0.299 * r + 0.587 * g + 0.114 * b, qn = (Math.floor(l * nl) + 0.5) / nl, ql = qn + Math.tanh(ph * (l - qn) * nl / 3) / (2 * nl), kq = l > 0.004 ? ql / l : 1;
        S[0][i] = r * kq; S[1][i] = g * kq; S[2][i] = b * kq;
      }
      satur(S, n, 1.3, 0.84); tone3(S, n, o.colour); yield 0.5;
      /* hand wobble, then wet areas run together */
      var Wp = [F(n), F(n), F(n)], amp = 2.4 * s;
      for (y = 0, i = 0; y < h; y++) for (x = 0; x < w; x++, i++) {
        var u = x / s, v = y / s, dx = (vnoise(u / 19, v / 19, seed + 1) - 0.5) * 2 * amp + (vnoise(u / 5, v / 5, seed + 2) - 0.5) * amp * 0.5, dy = (vnoise(u / 19, v / 19, seed + 3) - 0.5) * 2 * amp + (vnoise(u / 5, v / 5, seed + 4) - 0.5) * amp * 0.5;
        for (k = 0; k < 3; k++) Wp[k][i] = bil(S[k], w, h, x + dx, y + dy);
      }
      yield 0.65;
      var etf = c.etf(2.5 * s), mg = etf.mg, Bl = [gauss(Wp[0], w, h, 5 * s), gauss(Wp[1], w, h, 5 * s), gauss(Wp[2], w, h, 5 * s)];
      for (y = 0, i = 0; y < h; y++) for (x = 0; x < w; x++, i++) {
        var wet = sstep(0.42, 0.7, fbm(x / s / 130, y / s / 130, seed + 5, 2)) * (1 - clamp(mg[i] * 14, 0, 1)) * 0.6;
        if (wet > 0.01) for (k = 0; k < 3; k++) Wp[k][i] += (Bl[k][i] - Wp[k][i]) * wet;
      }
      yield 0.8;
      /* where one wash meets another, pigment gathers */
      var Ed = F(n);
      for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
        i = y * w + x; var e = 0;
        for (k = 0; k < 3; k++) { var p = Wp[k], gx = p[i + 1] - p[i - 1], gy = p[i + w] - p[i - w]; e += gx * gx + gy * gy; }
        Ed[i] = clamp(Math.sqrt(e) * 3.2 * s, 0, 1);
      }
      Ed = gauss(Ed, w, h, 0.7 * s);
      var f = fields(c, { C: Wp, Ed: Ed });
      if (o.line > 0.04) {
        var Ln = c.Ln(), Lg = guided(Ln, [Ln], w, h, Math.max(1, Math.round(3 * s)), 0.01)[0];
        f.E = lineOf(fdog(Lg, w, h, etf, Math.max(0.5, 0.8 * s), 3 * s, 0.985), n, 60 + 200 * o.detail, o.face ? c.skin() : null, 0.6);
      }
      yield 0.97;
      return f;
    },
    comp: function (f, o, bd) {
      var W = bd.W, H = bd.H, rows = bd.rows, so = bd.so, out = bd.out, C = [bd.up(f.C[0]), bd.up(f.C[1]), bd.up(f.C[2])], Ed = bd.up(f.Ed), E = f.E ? bd.up(f.E) : null, seed = o.seed | 0;
      var pc = [0.985, 0.975, 0.955], lk = o.line;
      for (var y = 0, i = 0, j = 0; y < rows; y++) {
        var Y = bd.y0 + y, v = Y / so;
        for (var x = 0; x < W; x++, i++, j += 4) {
          var u = x / so, turb = fbm(u / 60, v / 60, seed + 11, 3), gran = 0.65 * vnoise(u * 0.5, v * 0.5, 101) + 0.35 * vnoise(u * 0.16, v * 0.16, 102);
          var r = C[0][i], g = C[1][i], b = C[2][i], dk = 1 - (r + g + b) / 3;
          var de = Math.min(x, W - 1 - x, Y, H - 1 - Y) / so, bm = sstep(6, 26, de + 30 * (fbm(u / 45, v / 45, seed + 12, 2) - 0.5) + 7 * (vnoise(u / 6, v / 6, seed + 13) - 0.5));
          var dens = 1 + 2.1 * Ed[i] + 0.7 * (turb - 0.5) + 0.75 * (gran - 0.5) * (0.35 + dk) + 0.9 * bm * (1 - bm) * 4 * 0.35;
          var d1 = dens - 1;
          r = r - r * (1 - r) * d1; g = g - g * (1 - g) * d1; b = b - b * (1 - b) * d1;
          var pap = 0.972 + 0.045 * gran, pr = pc[0] * pap, pg = pc[1] * pap, pb = pc[2] * pap;
          r = pr * (1 + (clamp(r, 0, 1) - 1) * bm); g = pg * (1 + (clamp(g, 0, 1) - 1) * bm); b = pb * (1 + (clamp(b, 0, 1) - 1) * bm);
          if (E) { var ln = (1 - E[i]) * (0.35 + 0.5 * gran) * (0.5 + 1.2 * lk) * bm; if (ln > 0.8) ln = 0.8; r += (0.2 - r) * ln; g += (0.2 - g) * ln; b += (0.23 - b) * ln; }
          put(out, j, r, g, b);
        }
      }
      bd.alpha();
    } });

  /* ----- Gouache, poster paint ----- */
  style('gouache', { name: 'Poster paint', group: 'painting', q: 0.56, ctl: ['brush', 'colour'], def: { strength: 60, detail: 50, brush: 40, colour: 'full' },
    an: function* (c, o) {
      var w = c.w, h = c.h, n = c.n, s = c.s, rgb = c.rgbN(); yield 0.05;
      var etf = c.etf(3.2 * s), rad = (2.5 + 6 * o.brush) * (0.7 + 0.5 * o.strength) * s; yield 0.15;
      var K = kuwahara(rgb, w, h, etf, rad, 1, 9, o.face ? c.skin() : null, 0.5); yield 0.8;
      satur(K, n, 1.25, 0.96); tone3(K, n, o.colour);
      var pal = palette(K, w, h, Math.round(7 + 13 * o.detail), o.seed | 0); yield 0.95;
      return fields(c, { C: K, pal: pal });
    },
    comp: function (f, o, bd) {
      var W = bd.W, rows = bd.rows, so = bd.so, out = bd.out, R = bd.up(f.C[0]), G = bd.up(f.C[1]), B = bd.up(f.C[2]), pal = f.pal, K = pal.length / 3, seed = o.seed | 0;
      var a1 = (-35 + (hash(1, 1, seed) - 0.5) * 50) * ANG, c1 = Math.cos(a1), s1 = Math.sin(a1);
      for (var y = 0, i = 0, j = 0; y < rows; y++) {
        var v = (bd.y0 + y) / so;
        for (var x = 0; x < W; x++, i++, j += 4) {
          var u = x / so, r = R[i], g = G[i], b = B[i], k1 = 0, k2 = 0, d1 = 1e9, d2 = 1e9;
          for (var k = 0; k < K; k++) {
            var e0 = r - pal[k * 3], e1 = g - pal[k * 3 + 1], e2 = b - pal[k * 3 + 2], d = 2 * e0 * e0 + 4 * e1 * e1 + 3 * e2 * e2;
            if (d < d1) { d2 = d1; k2 = k1; d1 = d; k1 = k; } else if (d < d2) { d2 = d; k2 = k; }
          }
          var grain = vnoise(u * 0.45, v * 0.45, 111), brush = streak(u, v, c1, s1, 36, 2.4, seed + 6);
          var t = (Math.sqrt(d2) - Math.sqrt(d1)) / (Math.sqrt(d2) + Math.sqrt(d1) + 1e-6) + (grain - 0.5) * 0.1 + (brush - 0.5) * 0.14, m = sstep(-0.035, 0.035, t);
          var sh = 0.955 + 0.06 * brush + 0.035 * grain;
          put(out, j, (pal[k2 * 3] + (pal[k1 * 3] - pal[k2 * 3]) * m) * sh, (pal[k2 * 3 + 1] + (pal[k1 * 3 + 1] - pal[k2 * 3 + 1]) * m) * sh, (pal[k2 * 3 + 2] + (pal[k1 * 3 + 2] - pal[k2 * 3 + 2]) * m) * sh);
        }
      }
      bd.alpha();
    } });

  /* ----- Pointillism ----- */
  style('pointillism', { name: 'Dots of paint', group: 'painting', q: 0.5, ctl: ['brush', 'colour'], def: { strength: 60, detail: 55, brush: 40, colour: 'full' },
    an: function* (c, o) {
      var w = c.w, h = c.h, n = c.n, s = c.s, seed = o.seed | 0, rgb = c.rgbN(); yield 0.05;
      var C = [gauss(rgb[0], w, h, 2.2 * s), gauss(rgb[1], w, h, 2.2 * s), gauss(rgb[2], w, h, 2.2 * s)]; satur(C, n, 1.25 + 0.4 * o.strength, 0); tone3(C, n, o.colour); yield 0.3;
      var det = gauss(c.etf(2 * s).raw, w, h, 5 * s), skin = o.face ? c.skin() : null, bs = 0.75 + 0.9 * o.brush, sizes = [13 * bs, 8.4 * bs, 5.4 * bs], layers = [], jit = 0.1 + 0.22 * o.strength; yield 0.5;
      var refW = w / s, refH = h / s;
      for (var L = 0; L < 3; L++) {
        var cs = sizes[L], cols = Math.ceil(refW / cs) + 1, rows = Math.ceil(refH / cs) + 1, m = cols * rows, D = { cs: cs, cols: cols, rows: rows, rad: cs * (L === 0 ? 0.8 : 0.64), x: F(m), y: F(m), r: F(m), g: F(m), b: F(m), on: new Uint8Array(m), pri: F(m) };
        for (var gy = 0; gy < rows; gy++) for (var gx = 0; gx < cols; gx++) {
          var q = gy * cols + gx, ux = (gx + 0.5 + (hash(gx, gy, seed + L * 31 + 1) - 0.5) * 0.7) * cs, uy = (gy + 0.5 + (hash(gx, gy, seed + L * 31 + 2) - 0.5) * 0.7) * cs;
          var px = clamp(ux * s, 0, w - 1), py = clamp(uy * s, 0, h - 1), pi = (py | 0) * w + (px | 0), d = det[pi] + (skin ? skin[pi] * 0.03 : 0);
          D.x[q] = ux; D.y[q] = uy; D.pri[q] = hash(gx, gy, seed + L * 31 + 3);
          D.on[q] = L === 0 ? 1 : (d > (L === 1 ? 0.016 : 0.034) * (1.6 - 1.2 * o.detail) ? 1 : 0);
          var r = bil(C[0], w, h, px, py), g = bil(C[1], w, h, px, py), b = bil(C[2], w, h, px, py), vj = 1 + (hash(gx, gy, seed + L * 31 + 4) - 0.5) * jit;
          D.r[q] = clamp(r * vj + (hash(gx, gy, seed + L * 31 + 5) - 0.5) * jit, 0, 1); D.g[q] = clamp(g * vj + (hash(gx, gy, seed + L * 31 + 6) - 0.5) * jit, 0, 1); D.b[q] = clamp(b * vj + (hash(gx, gy, seed + L * 31 + 7) - 0.5) * jit, 0, 1);
        }
        layers.push(D);
      }
      yield 0.95;
      return fields(c, { C: [gauss(C[0], w, h, 8 * s), gauss(C[1], w, h, 8 * s), gauss(C[2], w, h, 8 * s)], dots: layers });
    },
    comp: function (f, o, bd) {
      var W = bd.W, rows = bd.rows, so = bd.so, out = bd.out, R = bd.up(f.C[0]), G = bd.up(f.C[1]), B = bd.up(f.C[2]), dots = f.dots, aa = 0.7 / so;
      for (var y = 0, i = 0, j = 0; y < rows; y++) {
        var v = (bd.y0 + y) / so;
        for (var x = 0; x < W; x++, i++, j += 4) {
          var u = x / so, r = 0.9 * 0.22 + R[i] * 0.78, g = 0.87 * 0.22 + G[i] * 0.78, b = 0.8 * 0.22 + B[i] * 0.78, cov = 0;
          for (var L = 2; L >= 0 && cov < 0.99; L--) {
            var D = dots[L], cs = D.cs, gx = Math.floor(u / cs), gy = Math.floor(v / cs), best = -1, bp = -1, bd2 = 0;
            for (var yy = gy - 1; yy <= gy + 1; yy++) { if (yy < 0 || yy >= D.rows) continue;
              for (var xx = gx - 1; xx <= gx + 1; xx++) { if (xx < 0 || xx >= D.cols) continue;
                var q = yy * D.cols + xx; if (!D.on[q]) continue;
                var dx = u - D.x[q], dy = v - D.y[q], d2 = dx * dx + dy * dy; if (d2 < D.rad * D.rad && D.pri[q] > bp) { bp = D.pri[q]; best = q; bd2 = d2; }
              } }
            if (best >= 0) {
              var dd = Math.sqrt(bd2), a = clamp((D.rad - dd) / aa, 0, 1) * (1 - cov), lit = 1 + 0.1 * ((D.x[best] - u) + (D.y[best] - v)) / D.rad;
              r += (D.r[best] * lit - r) * a; g += (D.g[best] * lit - g) * a; b += (D.b[best] * lit - b) * a; cov += a;
            }
          }
          var wv = 1 + 0.03 * (vnoise(u * 0.4, v * 0.4, 121) - 0.5);
          put(out, j, r * wv, g * wv, b * wv);
        }
      }
      bd.alpha();
    } });
  /* ----- Cartoon (Winnemoeller, Olsen, Gooch 2006: abstraction, soft colour steps, flow lines) ----- */
  style('cartoon', { name: 'Cartoon', group: 'more', ctl: ['line', 'colour'], def: { strength: 60, detail: 50, line: 45, colour: 'full' },
    an: function* (c, o) {
      var w = c.w, h = c.h, n = c.n, s = c.s, rgb = c.rgbN(); yield 0.05;
      var r1 = Math.max(2, Math.round((3 + 6 * o.strength) * s)), S = guided(c.L, rgb, w, h, r1, 0.012 + 0.03 * o.strength); yield 0.25;
      var Ls = F(n), i; for (i = 0; i < n; i++) Ls[i] = 0.299 * S[0][i] + 0.587 * S[1][i] + 0.114 * S[2][i];
      S = guided(Ls, S, w, h, Math.max(1, r1 >> 1), 0.006); yield 0.45;
      var Ln = c.Ln(), Lg = guided(Ln, [Ln], w, h, Math.max(1, Math.round(3 * s)), 0.008 + 0.015 * (1 - o.detail))[0], etf = c.etf(2.6 * s); yield 0.6;
      var H = fdog(Lg, w, h, etf, Math.max(0.6, (0.85 + 1.2 * o.line) * s), 3.2 * s, 0.982); yield 0.85;
      var E = gauss(lineOf(H, n, 40 + 190 * o.detail, o.face ? c.skin() : null, 0.6), w, h, 0.4 * s);
      return fields(c, { C: S, E: E });
    },
    comp: function (f, o, bd) {
      var W = bd.W, rows = bd.rows, so = bd.so, out = bd.out, R = bd.up(f.C[0]), G = bd.up(f.C[1]), B = bd.up(f.C[2]), E = bd.up(f.E), e = clamp(0.3 / bd.k, 0.07, 0.3);
      var nl = 4 + Math.round(5 * o.detail), ph = 3.2 + 5 * o.strength, mode = o.colour, sat = mode === 'soft' ? 1.05 : 1.4, per = 3.6, aa = 0.6 / so;
      for (var y = 0, i = 0, j = 0; y < rows; y++) {
        var v = (bd.y0 + y) / so;
        for (var x = 0; x < W; x++, i++, j += 4) {
          var r = R[i], g = G[i], b = B[i], l = 0.299 * r + 0.587 * g + 0.114 * b, qn = (Math.floor(l * nl) + 0.5) / nl, ql = qn + Math.tanh(ph * (l - qn) * nl) / (2 * nl), k = l > 0.004 ? ql / l : 1;
          var ink = 1 - sstep(0.5 - e, 0.5 + e, E[i]);
          if (mode === 'bw') {
            /* manga: white, a dot screen for the middle, black for the dark */
            var u = x / so, a = (u + v) * 0.7071 / per, bb = (v - u) * 0.7071 / per, dt = Math.sqrt((a - Math.round(a)) * (a - Math.round(a)) + (bb - Math.round(bb)) * (bb - Math.round(bb))) * per;
            var tone = clamp((0.72 - ql) / 0.5, 0, 1), dot = sstep(aa, -aa, dt - per * 0.62 * Math.sqrt(tone)) * (tone > 0.02 ? 1 : 0), blk = sstep(0.24, 0.2, ql);
            var p = 1 - Math.max(ink, dot * 0.9, blk); put(out, j, p * 0.98 + 0.04, p * 0.98 + 0.04, p * 0.97 + 0.05);
          } else {
            r *= k; g *= k; b *= k; var m = (r + g + b) / 3; r = m + (r - m) * sat; g = m + (g - m) * sat; b = m + (b - m) * sat;
            if (mode === 'soft') { r = 1 - (1 - r) * 0.8; g = 1 - (1 - g) * 0.8; b = 1 - (1 - b) * 0.8; ink *= 0.8; put(out, j, r + (r * 0.25 - r) * ink, g + (g * 0.2 - g) * ink, b + (b * 0.3 - b) * ink); }
            else put(out, j, r + (0.07 - r) * ink, g + (0.06 - g) * ink, b + (0.09 - b) * ink);
          }
        }
      }
      bd.alpha();
    } });

  /* ----- Pop art ----- */
  var POP = [
    [[0.11, 0.09, 0.3], [0.9, 0.12, 0.35], [1, 0.8, 0.1], [1, 0.96, 0.8]], [[0.05, 0.1, 0.35], [0.0, 0.6, 0.75], [1, 0.45, 0.55], [1, 0.95, 0.6]],
    [[0.2, 0.05, 0.25], [0.95, 0.35, 0.1], [0.2, 0.8, 0.7], [0.98, 0.95, 0.85]], [[0.1, 0.1, 0.12], [0.85, 0.1, 0.12], [0.98, 0.75, 0.62], [1, 0.97, 0.9]],
    [[0.02, 0.2, 0.2], [0.55, 0.2, 0.75], [0.3, 0.85, 0.3], [1, 1, 0.55]], [[0.25, 0.05, 0.1], [0.1, 0.35, 0.85], [1, 0.6, 0.15], [0.85, 0.97, 1]]];
  style('popart', { name: 'Pop art', group: 'more', ctl: ['line'], def: { strength: 60, detail: 50, line: 50 },
    an: function* (c, o) {
      var w = c.w, h = c.h, n = c.n, s = c.s;
      var b = yield* drawBase(c, o, { gr: 4, eps: 0.012, flow: 2.8, se: 1.0 + 1.2 * o.line, sm: 3.4, tau: 0.98, phi: 110 + 380 * o.detail, smear: 0 });
      var T = gauss(guided(b.Ln, [b.Ln], w, h, Math.max(2, Math.round((3 + 5 * o.strength) * s)), 0.02)[0], w, h, 0.8 * s);
      var hist = new Uint32Array(256), i, acc = 0, th = [], want = [0.16, 0.42, 0.72], wi = 0;
      for (i = 0; i < n; i++) hist[clamp(T[i] * 255, 0, 255) | 0]++;
      for (i = 0; i < 256 && wi < 3; i++) { acc += hist[i]; while (wi < 3 && acc >= n * want[wi]) { th.push((i + 0.5) / 255); wi++; } }
      while (th.length < 3) th.push(1);
      for (i = 0; i < 3; i++) th[i] = 0.6 * th[i] + 0.4 * [0.2, 0.42, 0.7][i];
      yield 0.95;
      return fields(c, { T: T, E: gauss(b.E, w, h, 0.4 * s), th: th });
    },
    comp: function (f, o, bd) {
      var W = bd.W, rows = bd.rows, so = bd.so, out = bd.out, T = bd.up(f.T), E = bd.up(f.E), th = f.th, pal = POP[(((o.seed | 0) - 1) % POP.length + POP.length) % POP.length];
      var e = clamp(0.3 / bd.k, 0.07, 0.3), per = 5.2 + 3 * (1 - o.detail), aa = 0.02 / Math.max(1, bd.k) + 0.004;
      for (var y = 0, i = 0, j = 0; y < rows; y++) {
        var v = (bd.y0 + y) / so;
        for (var x = 0; x < W; x++, i++, j += 4) {
          var u = x / so, t = T[i], a = (u + v) * 0.7071 / per, b = (v - u) * 0.7071 / per, spot = 0.5 - 0.25 * (Math.cos(6.2832 * a) + Math.cos(6.2832 * b));
          var m0 = sstep(th[0] - aa, th[0] + aa, t), m1 = sstep(-aa * 4, aa * 4, t - (th[0] + (th[1] - th[0]) * (0.25 + spot * 0.9))), m2 = sstep(th[2] - aa, th[2] + aa, t);
          var r = pal[0][0] + (pal[1][0] - pal[0][0]) * m0, g = pal[0][1] + (pal[1][1] - pal[0][1]) * m0, bl = pal[0][2] + (pal[1][2] - pal[0][2]) * m0;
          r += (pal[2][0] - r) * m1 * m0; g += (pal[2][1] - g) * m1 * m0; bl += (pal[2][2] - bl) * m1 * m0;
          r += (pal[3][0] - r) * m2 * m1; g += (pal[3][1] - g) * m2 * m1; bl += (pal[3][2] - bl) * m2 * m1;
          var ink = 1 - sstep(0.62 - e, 0.62 + e, E[i]);
          put(out, j, r + (0.05 - r) * ink, g + (0.04 - g) * ink, bl + (0.07 - bl) * ink);
        }
      }
      bd.alpha();
    } });

  /* ----- Halftone ----- */
  var DUO = [[0.08, 0.08, 0.1], [0.1, 0.2, 0.55], [0.75, 0.12, 0.15], [0.05, 0.4, 0.35], [0.45, 0.15, 0.5], [0.85, 0.35, 0.05]];
  style('halftone', { name: 'Halftone print', group: 'more', q: 0.5, ctl: ['colour', 'paper'], def: { strength: 60, detail: 50, colour: 'full', paper: 'white' },
    an: function* (c, o) {
      var w = c.w, h = c.h, s = c.s, rgb = c.rgbN(), sg = (1.2 + 2.2 * (1 - o.detail)) * s; yield 0.3;
      var C = [gauss(rgb[0], w, h, sg), gauss(rgb[1], w, h, sg), gauss(rgb[2], w, h, sg)]; yield 0.95;
      return fields(c, { C: C });
    },
    comp: function (f, o, bd) {
      var W = bd.W, rows = bd.rows, so = bd.so, out = bd.out, R = bd.up(f.C[0]), G = bd.up(f.C[1]), B = bd.up(f.C[2]), pc = PAPER[o.paper] || PAPER.white;
      var per = 3.6 + 7 * (1 - o.detail), aa = 0.9 / (per * so), mode = o.colour, con = 0.9 + 0.5 * o.strength, duo = DUO[((o.seed | 0) % DUO.length + DUO.length) % DUO.length];
      var angs = [15, 75, 0, 45], ca = [], sa = [], q;
      for (q = 0; q < 4; q++) { ca.push(Math.cos(angs[q] * ANG) / per); sa.push(Math.sin(angs[q] * ANG) / per); }
      function scr(u, v, q, cov) { var a = u * ca[q] + v * sa[q], b = v * ca[q] - u * sa[q], spot = 0.5 - 0.25 * (Math.cos(6.2832 * a) + Math.cos(6.2832 * b)); return sstep(-aa, aa, cov - spot); }
      for (var y = 0, i = 0, j = 0; y < rows; y++) {
        var v = (bd.y0 + y) / so;
        for (var x = 0; x < W; x++, i++, j += 4) {
          var u = x / so, r = clamp((R[i] - 0.5) * con + 0.5, 0, 1), g = clamp((G[i] - 0.5) * con + 0.5, 0, 1), b = clamp((B[i] - 0.5) * con + 0.5, 0, 1);
          var pr = pc[0], pg = pc[1], pb = pc[2];
          if (mode === 'full') {
            var cc = 1 - r, mm = 1 - g, yy = 1 - b, kk = Math.min(cc, mm, yy) * 0.85, dn = 1 - kk + 1e-4; cc = (cc - kk) / dn; mm = (mm - kk) / dn; yy = (yy - kk) / dn;
            var ic = scr(u, v, 0, cc), im = scr(u, v, 1, mm), iy = scr(u, v, 2, yy), ik = scr(u, v, 3, kk);
            pr *= (1 - 0.92 * ic) * (1 - 0.1 * im); pg *= (1 - 0.3 * ic) * (1 - 0.88 * im) * (1 - 0.06 * iy); pb *= (1 - 0.08 * ic) * (1 - 0.35 * im) * (1 - 0.9 * iy);
            var kd = 1 - 0.93 * ik; pr *= kd; pg *= kd; pb *= kd;
          } else {
            var l = 0.299 * r + 0.587 * g + 0.114 * b, ink = scr(u, v, 3, 1 - l) * 0.96, ic2 = mode === 'bw' ? DUO[0] : duo;
            pr += (ic2[0] - pr) * ink; pg += (ic2[1] - pg) * ink; pb += (ic2[2] - pb) * ink;
          }
          put(out, j, pr, pg, pb);
        }
      }
      bd.alpha();
    } });

  /* ----- Low poly ----- */
  style('lowpoly', { name: 'Low poly', group: 'more', q: 0.6, ctl: ['line', 'colour'], def: { strength: 55, detail: 55, line: 0, colour: 'full' },
    an: function* (c, o) {
      var w = c.w, h = c.h, n = c.n, s = c.s, rgb = c.rgbN(), seed = o.seed | 0; yield 0.05;
      var base = 100 - 62 * o.detail, pts = detailSites(c, base, 3, 0.03 - 0.018 * o.detail, seed), i, k; yield 0.3;
      var nb = Math.ceil(w / (base * s * 0.6)), mb = Math.ceil(h / (base * s * 0.6));
      for (i = 0; i <= nb; i++) pts.push(i * (w - 1) / nb, 0, i * (w - 1) / nb, h - 1);
      for (i = 1; i < mb; i++) pts.push(0, i * (h - 1) / mb, w - 1, i * (h - 1) / mb);
      var tri = delaunay(pts); yield 0.6;
      var C = [gauss(rgb[0], w, h, 1.6 * s), gauss(rgb[1], w, h, 1.6 * s), gauss(rgb[2], w, h, 1.6 * s)]; satur(C, n, 1.1 + 0.4 * o.strength, 0); tone3(C, n, o.colour);
      var nt = tri.length / 3, col = F(nt * 3), P = new Float32Array(pts.length);
      for (i = 0; i < pts.length; i += 2) { P[i] = pts[i] / (w - 1); P[i + 1] = pts[i + 1] / (h - 1); }
      for (i = 0; i < nt; i++) {
        var a = tri[i * 3], b = tri[i * 3 + 1], d = tri[i * 3 + 2], cx = (pts[a * 2] + pts[b * 2] + pts[d * 2]) / 3, cy = (pts[a * 2 + 1] + pts[b * 2 + 1] + pts[d * 2 + 1]) / 3;
        var sh = 1 + (hash(Math.round(cx / s), Math.round(cy / s), seed + 5) - 0.5) * 0.07 * (0.5 + o.strength);
        for (k = 0; k < 3; k++) {
          var p = C[k], v = bil(p, w, h, cx, cy) * 2 + bil(p, w, h, (cx * 2 + pts[a * 2]) / 3, (cy * 2 + pts[a * 2 + 1]) / 3) + bil(p, w, h, (cx * 2 + pts[b * 2]) / 3, (cy * 2 + pts[b * 2 + 1]) / 3) + bil(p, w, h, (cx * 2 + pts[d * 2]) / 3, (cy * 2 + pts[d * 2 + 1]) / 3);
          col[i * 3 + k] = clamp(v / 5 * sh, 0, 1);
        }
      }
      yield 0.95;
      return fields(c, { pts: P, tri: tri, col: col });
    },
    comp: function (f, o, bd) {
      var W = bd.W, H = bd.H, rows = bd.rows, y0 = bd.y0, out = bd.out, P = f.pts, tri = f.tri, col = f.col, nt = tri.length / 3, lw = o.line * 1.6 * bd.so, i;
      for (i = 3; i < out.length; i += 4) out[i] = 255;
      for (var t = 0; t < nt; t++) {
        var a = tri[t * 3], b = tri[t * 3 + 1], c = tri[t * 3 + 2];
        var ax = P[a * 2] * W - 0.5, ay = P[a * 2 + 1] * H - 0.5, bx = P[b * 2] * W - 0.5, by = P[b * 2 + 1] * H - 0.5, cx = P[c * 2] * W - 0.5, cy = P[c * 2 + 1] * H - 0.5;
        var mny = Math.max(y0, Math.floor(Math.min(ay, by, cy))), mxy = Math.min(y0 + rows - 1, Math.ceil(Math.max(ay, by, cy)));
        if (mny > mxy) continue;
        var mnx = Math.max(0, Math.floor(Math.min(ax, bx, cx))), mxx = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
        var area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(area) < 1e-6) continue;
        var sg = area > 0 ? 1 : -1, r = col[t * 3] * 255, g = col[t * 3 + 1] * 255, bl = col[t * 3 + 2] * 255;
        var l0 = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay)), l1 = Math.sqrt((cx - bx) * (cx - bx) + (cy - by) * (cy - by)), l2 = Math.sqrt((ax - cx) * (ax - cx) + (ay - cy) * (ay - cy));
        for (var y = mny; y <= mxy; y++) for (var x = mnx; x <= mxx; x++) {
          var w0 = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) * sg, w1 = ((cx - bx) * (y - by) - (cy - by) * (x - bx)) * sg, w2 = ((ax - cx) * (y - cy) - (ay - cy) * (x - cx)) * sg;
          if (w0 < -0.5 || w1 < -0.5 || w2 < -0.5) continue;
          var j = ((y - y0) * W + x) * 4, k = 1;
          if (lw > 0.05) { var de = Math.min(w0 / l0, w1 / l1, w2 / l2); k = 1 + 0.22 * (1 - sstep(lw * 0.5 - 0.5, lw * 0.5 + 0.5, de)); }
          out[j] = r * k; out[j + 1] = g * k; out[j + 2] = bl * k;
        }
      }
      bd.alpha();
    } });

  /* ----- Mosaic and stained glass: Voronoi cells, more of them where there is detail ----- */
  function* cellAn(c, o, glass) {
    var w = c.w, h = c.h, n = c.n, s = c.s, rgb = c.rgbN(), seed = o.seed | 0; yield 0.05;
    var base = glass ? 58 - 30 * o.detail : 40 - 22 * o.detail, pts = detailSites(c, base, 2, (glass ? 0.022 : 0.018) - 0.012 * o.detail, seed), ns = pts.length / 2; yield 0.3;
    var sg = base * s / (glass ? 7 : 10), C = [gauss(rgb[0], w, h, sg), gauss(rgb[1], w, h, sg), gauss(rgb[2], w, h, sg)]; satur(C, n, glass ? 1.5 + 0.5 * o.strength : 1.12 + 0.3 * o.strength, 0); tone3(C, n, o.colour); yield 0.6;
    var X = F(ns), Y = F(ns), col = F(ns * 3), cols = Math.ceil(w / (base * s)), rows = Math.ceil(h / (base * s)), cnt = new Int32Array(cols * rows + 1), i, b;
    for (i = 0; i < ns; i++) {
      X[i] = pts[i * 2] / s; Y[i] = pts[i * 2 + 1] / s;
      var jit = 1 + (hash(i, 3, seed) - 0.5) * (glass ? 0.1 : 0.14);
      for (var k = 0; k < 3; k++) col[i * 3 + k] = clamp(bil(C[k], w, h, pts[i * 2], pts[i * 2 + 1]) * jit, 0, 1);
      cnt[Math.min(rows - 1, (Y[i] / base) | 0) * cols + Math.min(cols - 1, (X[i] / base) | 0) + 1]++;
    }
    for (i = 0; i < cols * rows; i++) cnt[i + 1] += cnt[i];
    var list = new Int32Array(ns), fill = cnt.slice();
    for (i = 0; i < ns; i++) { b = Math.min(rows - 1, (Y[i] / base) | 0) * cols + Math.min(cols - 1, (X[i] / base) | 0); list[fill[b]++] = i; }
    yield 0.95;
    var f = fields(c, { X: X, Y: Y, col: col, start: cnt, list: list, cols: cols, rows: rows, base: base });
    if (glass) { f.C = [gauss(rgb[0], w, h, 1.5 * s), gauss(rgb[1], w, h, 1.5 * s), gauss(rgb[2], w, h, 1.5 * s)]; satur(f.C, n, 1.5 + 0.5 * o.strength, 0); tone3(f.C, n, o.colour); }
    return f;
  }
  function cellComp(f, o, bd, glass) {
    var W = bd.W, rows = bd.rows, so = bd.so, out = bd.out, X = f.X, Y = f.Y, col = f.col, st = f.start, list = f.list, cols = f.cols, rws = f.rows, base = f.base, seed = o.seed | 0;
    var C = glass ? [bd.up(f.C[0]), bd.up(f.C[1]), bd.up(f.C[2])] : null, gw = glass ? 0.9 + 1.5 * o.line : 0.6 + 1.3 * o.line, aa = 0.6 / so;
    for (var y = 0, i = 0, j = 0; y < rows; y++) {
      var v = (bd.y0 + y) / so;
      for (var x = 0; x < W; x++, i++, j += 4) {
        var u = x / so, bx = Math.min(cols - 1, (u / base) | 0), by = Math.min(rws - 1, (v / base) | 0), d1 = 1e12, d2 = 1e12, k1 = 0, rr = 1;
        for (;;) {
          for (var yy = by - rr; yy <= by + rr; yy++) { if (yy < 0 || yy >= rws) continue;
            for (var xx = bx - rr; xx <= bx + rr; xx++) { if (xx < 0 || xx >= cols) continue; if (rr === 2 && Math.abs(xx - bx) < 2 && Math.abs(yy - by) < 2) continue;
              var q = yy * cols + xx;
              for (var p = st[q]; p < st[q + 1]; p++) { var s2 = list[p], dx = u - X[s2], dy = v - Y[s2], d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; k1 = s2; } else if (d < d2) d2 = d; }
            } }
          if (rr === 2 || d2 < base * base * 0.98) break; rr = 2;
        }
        var e = (Math.sqrt(d2) - Math.sqrt(d1)) * 0.5, m = sstep(gw * 0.5 - aa, gw * 0.5 + aa, e), r = col[k1 * 3], g = col[k1 * 3 + 1], b = col[k1 * 3 + 2];
        if (glass) {
          var glow = 0.82 + 0.3 * sstep(0, 9, e), tx = 0.95 + 0.1 * vnoise(u / 3 + k1 * 7.1, v / 14, seed + 3);
          r = (r * 0.5 + C[0][i] * 0.5) * glow * tx; g = (g * 0.5 + C[1][i] * 0.5) * glow * tx; b = (b * 0.5 + C[2][i] * 0.5) * glow * tx;
          var hl = 0.06 + 0.05 * sstep(gw * 0.2, 0, e);
          put(out, j, hl + (r - hl) * m, hl + (g - hl) * m, hl * 1.1 + (b - hl * 1.1) * m);
        } else {
          var ddx = u - X[k1], ddy = v - Y[k1], dl = Math.sqrt(d1) + 1e-4, bev = 1 - sstep(gw * 0.5, gw * 0.5 + 2.6, e), sh = 1 + 0.16 * bev * (-(ddx + ddy) / dl * 0.7071) + 0.05 * (vnoise(u * 0.6, v * 0.6, 131) - 0.5);
          var gr = 0.8 + 0.08 * vnoise(u * 0.8, v * 0.8, 132);
          put(out, j, gr + (r * sh - gr) * m, gr * 0.98 + (g * sh - gr * 0.98) * m, gr * 0.94 + (b * sh - gr * 0.94) * m);
        }
      }
    }
    bd.alpha();
  }
  style('mosaic', { name: 'Mosaic', group: 'more', q: 0.6, ctl: ['line', 'colour'], def: { strength: 55, detail: 60, line: 35, colour: 'full' },
    an: function* (c, o) { return yield* cellAn(c, o, false); }, comp: function (f, o, bd) { cellComp(f, o, bd, false); } });
  style('glass', { name: 'Stained glass', group: 'more', q: 0.6, ctl: ['line', 'colour'], def: { strength: 60, detail: 55, line: 45, colour: 'full' },
    an: function* (c, o) { return yield* cellAn(c, o, true); }, comp: function (f, o, bd) { cellComp(f, o, bd, true); } });

  /* ----- Linocut, stencil ----- */
  var LINO = [[0.07, 0.07, 0.08], [0.06, 0.14, 0.34], [0.45, 0.07, 0.08], [0.05, 0.26, 0.2], [0.26, 0.12, 0.36], [0.4, 0.2, 0.06]];
  style('linocut', { name: 'Linocut print', group: 'more', ctl: ['line', 'colour'], def: { strength: 55, detail: 50, line: 45, colour: 'bw' },
    an: function* (c, o) {
      var w = c.w, h = c.h, n = c.n, s = c.s, Ln = c.Ln(); yield 0.08;
      var Lg = guided(Ln, [Ln], w, h, Math.max(2, Math.round(4 * s)), 0.012 + 0.02 * (1 - o.detail))[0]; yield 0.25;
      var etf = c.etf(3 * s), p = 10 + 18 * o.detail, U = fdog(Lg, w, h, etf, Math.max(0.7, (1.0 + 1.4 * o.line) * s), 4 * s, p / (1 + p)), i, skin = o.face ? c.skin() : null; yield 0.8;
      for (i = 0; i < n; i++) U[i] = U[i] * (1 + p) + (skin ? 0.1 * skin[i] : 0);
      return fields(c, { U: U, T: gauss(Ln, w, h, 4 * s) });
    },
    comp: function (f, o, bd) {
      var W = bd.W, rows = bd.rows, so = bd.so, out = bd.out, U = bd.up(f.U), T = bd.up(f.T), seed = o.seed | 0, pc = PAPER.cream, ic = LINO[((seed - 1) % LINO.length + LINO.length) % LINO.length];
      var lo = 0.2 + 0.3 * o.strength, hi = lo + 0.3, per = 4.4, ang = (-38 + (hash(7, 7, seed) - 0.5) * 40) * ANG, ca = Math.cos(ang), sa = Math.sin(ang), aa = 0.6 / so, two = o.colour !== 'bw';
      var c2 = [0.5 * (ic[1] + ic[2]) + 0.45, 0.5 * (ic[0] + ic[2]) + 0.42, 0.5 * (ic[0] + ic[1]) + 0.32];
      for (var y = 0, i = 0, j = 0; y < rows; y++) {
        var v = (bd.y0 + y) / so;
        for (var x = 0; x < W; x++, i++, j += 4) {
          var u = x / so, t = U[i] + (vnoise(u / 2.6, v / 2.6, 141) - 0.5) * 0.07, ink;
          if (t < lo) ink = 1; else if (t > hi) ink = 0; else {
            var b = (v * ca - u * sa) + 1.8 * (vnoise((u * ca + v * sa) / 40, (v * ca - u * sa) / 22, seed + 9) - 0.5), q = b / per, dl = Math.abs(q - Math.floor(q) - 0.5) * per, fr = (hi - t) / (hi - lo);
            ink = sstep(aa, -aa, dl - fr * per * 0.5);
          }
          ink *= 0.9 + 0.1 * sstep(0.12, 0.3, vnoise(u * 0.55, v * 0.55, 142) + 0.1 * vnoise(u / 30, v / 30, 143));
          var pap = 0.97 + 0.04 * vnoise(u * 0.45, v * 0.45, 144), pr = pc[0] * pap, pg = pc[1] * pap, pb = pc[2] * pap;
          if (two) { var m = sstep(0.62 + aa * 0.1, 0.58, T[i] + (vnoise(u / 3, v / 3, 145) - 0.5) * 0.05) * 0.9; pr += (clamp(c2[0], 0, 1) - pr) * m; pg += (clamp(c2[1], 0, 1) - pg) * m; pb += (clamp(c2[2], 0, 1) - pb) * m; }
          put(out, j, pr + (ic[0] - pr) * ink, pg + (ic[1] - pg) * ink, pb + (ic[2] - pb) * ink);
        }
      }
      bd.alpha();
    } });

  /* ----- Pixel art ----- */
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  style('pixel', { name: 'Pixel art', group: 'more', ctl: ['colour'], def: { strength: 55, detail: 50, colour: 'full' },
    an: function* (c, o) {
      var w = c.w, h = c.h, rgb = c.rgbN(), N = Math.round(44 + 116 * o.detail), cs = Math.max(w, h) / N, gw = Math.max(4, Math.round(w / cs)), gh = Math.max(4, Math.round(h / cs)), m = gw * gh, i, k; yield 0.1;
      var S = [resize(rgb[0], w, h, gw, gh), resize(rgb[1], w, h, gw, gh), resize(rgb[2], w, h, gw, gh)]; satur(S, m, 1.3, 0);
      for (k = 0; k < 3; k++) for (i = 0; i < m; i++) S[k][i] = clamp((S[k][i] - 0.5) * 1.12 + 0.5, 0, 1);
      tone3(S, m, o.colour === 'bw' ? 'bw' : 'full'); yield 0.5;
      var K = o.colour === 'bw' ? 4 : o.colour === 'soft' ? 10 : 24, pal = palette(S, gw, gh, K, o.seed | 0), px = new Uint8Array(m * 3), amp = 0.02 + 0.07 * o.strength;
      for (i = 0; i < m; i++) {
        var d = (BAYER[(((i / gw) | 0) & 3) * 4 + ((i % gw) & 3)] / 16 - 0.47) * amp, r = S[0][i] + d, g = S[1][i] + d, b = S[2][i] + d, bk = 0, bd = 1e9;
        for (k = 0; k < K; k++) { var e0 = r - pal[k * 3], e1 = g - pal[k * 3 + 1], e2 = b - pal[k * 3 + 2], dd = 2 * e0 * e0 + 4 * e1 * e1 + 3 * e2 * e2; if (dd < bd) { bd = dd; bk = k; } }
        px[i * 3] = pal[bk * 3] * 255; px[i * 3 + 1] = pal[bk * 3 + 1] * 255; px[i * 3 + 2] = pal[bk * 3 + 2] * 255;
      }
      yield 0.95;
      return fields(c, { px: px, gw: gw, gh: gh });
    },
    comp: function (f, o, bd) {
      var W = bd.W, H = bd.H, rows = bd.rows, out = bd.out, px = f.px, gw = f.gw, gh = f.gh, xi = new Int32Array(W), x;
      for (x = 0; x < W; x++) xi[x] = Math.min(gw - 1, (x * gw / W) | 0) * 3;
      for (var y = 0, j = 0; y < rows; y++) {
        var row = Math.min(gh - 1, ((bd.y0 + y) * gh / H) | 0) * gw * 3;
        for (x = 0; x < W; x++, j += 4) { var p = row + xi[x]; out[j] = px[p]; out[j + 1] = px[p + 1]; out[j + 2] = px[p + 2]; out[j + 3] = 255; }
      }
      bd.alpha();
    } });
  /* ---------- options ---------- */
  var COLOURS = { full: 1, soft: 1, bw: 1 };
  A.styles = function () { return ORDER.map(function (id) { var s = STY[id]; return { id: id, name: s.name, group: s.group, ctl: s.ctl.slice(), def: Object.assign({}, s.def) }; }); };
  A.options = function (o) {
    o = o || {}; var s = STY[o.style] || STY.pencil, d = s.def, pct = function (v, dv) { return Math.round(clamp(num(v, dv), 0, 100)); };
    var out = { style: s.id, strength: pct(o.strength, d.strength), detail: pct(o.detail, d.detail), face: o.face !== false, seed: Math.round(clamp(num(o.seed, 1), 0, 99999)) };
    if (s.ctl.indexOf('line') >= 0) out.line = pct(o.line, d.line);
    if (s.ctl.indexOf('brush') >= 0) out.brush = pct(o.brush, d.brush);
    if (s.ctl.indexOf('colour') >= 0) out.colour = COLOURS[o.colour] ? o.colour : d.colour;
    if (s.ctl.indexOf('paper') >= 0) out.paper = PAPER[o.paper] ? o.paper : d.paper;
    return out;
  };
  function inner(o) {
    o = A.options(o); var d = STY[o.style].def;
    return { style: o.style, strength: o.strength / 100, detail: o.detail / 100, line: (o.line == null ? d.line || 0 : o.line) / 100, brush: (o.brush == null ? d.brush || 0 : o.brush) / 100,
      colour: o.colour || d.colour || 'full', paper: o.paper || d.paper || 'white', face: o.face, seed: o.seed };
  }
  function shrink(src, W, H) {
    var w = src.w, h = src.h, d = src.data, o = new Uint8ClampedArray(W * H * 4), fx = w / W, fy = h / H;
    for (var y = 0; y < H; y++) {
      var y0 = Math.floor(y * fy), y1 = Math.max(y0 + 1, Math.min(h, Math.floor((y + 1) * fy)));
      for (var x = 0; x < W; x++) {
        var x0 = Math.floor(x * fx), x1 = Math.max(x0 + 1, Math.min(w, Math.floor((x + 1) * fx))), r = 0, g = 0, b = 0, a = 0;
        for (var yy = y0; yy < y1; yy++) { var p = (yy * w + x0) * 4; for (var xx = x0; xx < x1; xx++, p += 4) { r += d[p]; g += d[p + 1]; b += d[p + 2]; a += d[p + 3]; } }
        var k = 1 / ((x1 - x0) * (y1 - y0)), q = (y * W + x) * 4; o[q] = r * k; o[q + 1] = g * k; o[q + 2] = b * k; o[q + 3] = a * k;
      }
    }
    return { w: W, h: H, data: o };
  }
  function fit(w, h, long) { var k = Math.min(1, long / Math.max(w, h)); return [Math.max(8, Math.round(w * k)), Math.max(8, Math.round(h * k))]; }
  /* Stage A as a generator: it yields a share done between steps, so a runner can report, pause or stop. */
  A.analyse = function* (src, opts, long) {
    var o = inner(opts), s = STY[o.style], d = fit(src.w, src.h, (long || Math.max(src.w, src.h)) * (s.q || 0.66));
    var pic = d[0] === src.w && d[1] === src.h ? src : shrink(src, d[0], d[1]), c = new Ctx(pic, o);
    var f = yield* s.an(c, o);
    f.style = o.style;
    return f;
  };
  A.compose = function (f, opts, W, H, y0, y1) {
    var o = inner(opts), bd = new Band(f, W, H, y0, y1);
    STY[f.style].comp(f, o, bd);
    return bd.out;
  };
  A.render = function (src, opts, W, H, long) {   /* all at once (tests, the command line, small pictures) */
    var g = A.analyse(src, opts, long), st = g.next(); while (!st.done) st = g.next();
    W = W || src.w; H = H || src.h;
    return { w: W, h: H, data: A.compose(st.value, opts, W, H, 0, H), fields: st.value };
  };
  A._ = { Ctx: Ctx, guided: guided, lineSmear: lineSmear, toneMatch: toneMatch, fdog: fdog, kuwahara: kuwahara, paint: paint, delaunay: delaunay, gauss: gauss, shrink: shrink, hash: hash, STY: STY };

  /* ---------- the host: runs jobs, in the worker or (without workers) on the page ---------- */
  function Host(post) {
    var SRC = null, small = {}, cur = 0, cache = null;
    var tick = (function () {
      if (typeof MessageChannel === 'undefined') return function () { return new Promise(function (r) { setTimeout(r, 0); }); };
      var ch = new MessageChannel(), q = []; ch.port1.onmessage = function () { var f = q.shift(); if (f) f(); };
      return function () { return new Promise(function (r) { q.push(r); ch.port2.postMessage(0); }); };
    })();
    function sized(long) {
      var d = fit(SRC.w, SRC.h, long), k = d[0] + 'x' + d[1];
      if (d[0] === SRC.w && d[1] === SRC.h) return SRC;
      return small[k] || (small[k] = shrink(SRC, d[0], d[1]));
    }
    async function fieldsFor(job, opts, long, onp) {
      var key = JSON.stringify(A.options(opts)) + '@' + long;
      if (cache && cache.key === key) return cache.f;
      var g = A.analyse(sized(long), opts, long), st = g.next(), last = Date.now();
      while (!st.done) {
        if (onp) onp(st.value);
        if (Date.now() - last > 10) { await tick(); last = Date.now(); if (job !== cur) throw { code: 'cancelled' }; }
        st = g.next();
      }
      cache = { key: key, f: st.value };
      return st.value;
    }
    async function run(m) {
      var job = cur = m.job, t0 = Date.now();
      try {
        if (!SRC) throw { code: 'nosource' };
        var f = await fieldsFor(job, m.opts, m.long, function (p) { post({ t: 'prog', job: job, p: p * 0.6 }); });
        var W = m.W, H = m.H, step = Math.max(8, Math.min(H, Math.round((m.bandPx || 400000) / W)));
        for (var y = 0; y < H; y += step) {
          var y1 = Math.min(H, y + step), buf = A.compose(f, m.opts, W, H, y, y1).buffer;
          post({ t: 'band', job: job, y: y, rows: y1 - y, W: W, buf: buf }, [buf]);
          post({ t: 'prog', job: job, p: 0.6 + 0.4 * y1 / H });
          await tick(); if (job !== cur) throw { code: 'cancelled' };
        }
        post({ t: 'done', job: job, ms: Date.now() - t0, W: W, H: H });
      } catch (e) { post({ t: 'fail', job: job, code: (e && e.code) || 'error', message: e && e.message ? String(e.message) : '' }); }
    }
    async function thumbs(m) {
      var job = cur = m.job;
      try {
        var d = fit(SRC.w, SRC.h, m.size), pic = shrink(SRC, d[0], d[1]);
        for (var i = 0; i < m.ids.length; i++) {
          var o = Object.assign({}, m.opts || {}, { style: m.ids[i] }); delete o.strength; delete o.detail; delete o.line; delete o.brush; delete o.colour; delete o.paper;
          var r = A.render(pic, o, d[0], d[1]);
          post({ t: 'thumb', job: job, id: m.ids[i], w: d[0], h: d[1], buf: r.data.buffer }, [r.data.buffer]);
          await tick(); if (job !== cur) throw { code: 'cancelled' };
        }
        post({ t: 'done', job: job });
      } catch (e) { post({ t: 'fail', job: job, code: (e && e.code) || 'error', message: e && e.message ? String(e.message) : '' }); }
    }
    return function (m) {
      if (m.t === 'src') { SRC = { w: m.w, h: m.h, data: new Uint8ClampedArray(m.buf) }; small = {}; cache = null; cur = 0; }
      else if (m.t === 'run') run(m);
      else if (m.t === 'thumbs') thumbs(m);
      else if (m.t === 'cancel') cur = 0;
    };
  }
  A.Host = Host;

  if (IS_WORKER) {
    var host = Host(function (m, tr) { self.postMessage(m, tr || []); });
    self.onmessage = function (e) { host(e.data); };
    return;
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = A; }
  if (typeof document === 'undefined') return;

  /* ---------- the page side ---------- */
  var SRC_URL = (document.currentScript && document.currentScript.src) || '', JOB = 0;
  function limits() {
    var nav = root.navigator || {}, small = (nav.deviceMemory && nav.deviceMemory <= 4) || /iPhone|iPad|iPod|Android/i.test(nav.userAgent || '') || (nav.maxTouchPoints > 1 && /Mac/.test(nav.platform || ''));
    return { cap: small ? 1280 : 1800, area: small ? 12e6 : 36e6, preview: 900, small: !!small };
  }
  A.limits = limits;
  function canvasOf(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function Session(pic, ow, oh) {
    this.pic = pic; this.width = ow; this.height = oh; this.jobs = {}; this.w = null; this.sent = false; this.closed = false;
  }
  Session.prototype._worker = function () {
    var S = this;
    if (S.w) return S.w;
    var onmsg = function (m) { var j = S.jobs[m.job]; if (j) j(m); }, w = null;
    if (typeof Worker !== 'undefined' && SRC_URL && !A.noWorker) {
      try {
        var wk = new Worker(SRC_URL);
        wk.onmessage = function (e) { onmsg(e.data); };
        wk.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); for (var k in S.jobs) S.jobs[k]({ t: 'fail', job: +k, code: 'worker' }); };
        w = { post: function (m, tr) { wk.postMessage(m, tr || []); }, kill: function () { wk.terminate(); }, real: true };
      } catch (e) { w = null; }
    }
    if (!w) { var h = Host(function (m) { setTimeout(function () { onmsg(m); }, 0); }); w = { post: function (m) { h(m); }, kill: function () { h({ t: 'cancel' }); }, real: false }; }
    var copy = new Uint8ClampedArray(S.pic.data);          /* the session keeps its own pixels, for a restart after Stop */
    w.post({ t: 'src', w: S.pic.w, h: S.pic.h, buf: copy.buffer }, w.real ? [copy.buffer] : null);
    S.w = w; return w;
  };
  Session.prototype._job = function (msg, onBand, onProg) {
    var S = this, job = ++JOB; msg.job = job;
    var p = new Promise(function (res, rej) {
      S.jobs[job] = function (m) {
        if (m.t === 'prog') { if (onProg) onProg(m.p); return; }
        if (m.t === 'band' || m.t === 'thumb') { onBand(m); return; }
        delete S.jobs[job];
        if (m.t === 'done') res(m); else { var e = new Error(m.message || m.code); e.code = m.code; rej(e); }
      };
    });
    p.job = job; S._worker().post(msg);
    return p;
  };
  Session.prototype._drop = function (job, hard) {
    var j = this.jobs[job]; if (!j) return;
    if (hard && this.w) { this.w.kill(); this.w = null; } else if (this.w) this.w.post({ t: 'cancel', job: job });
    j({ t: 'fail', job: job, code: 'cancelled' });
  };
  Session.prototype.preview = function (opts, x) {
    var S = this; x = x || {};
    if (S._pv) S._drop(S._pv, false);
    if (S._th) { S._drop(S._th, false); S._thAgain = true; }
    var long = Math.min(x.size || 900, Math.max(S.pic.w, S.pic.h)), full = fit(S.pic.w, S.pic.h, long);
    function pass(lg) {
      var d = fit(S.pic.w, S.pic.h, lg), img = new ImageData(d[0], d[1]);
      var p = S._job({ t: 'run', opts: opts, long: lg, W: d[0], H: d[1] }, function (m) { img.data.set(new Uint8ClampedArray(m.buf), m.y * d[0] * 4); }, x.onProgress);
      S._pv = p.job;
      return p.then(function (m) { img.ms = m.ms; return img; });
    }
    var rough = x.onRough && long > 520 ? pass(Math.round(long / 2)).then(function (img) { x.onRough(img, full); }) : Promise.resolve();
    return rough.then(function () { return pass(long); }).then(function (img) { S._pv = 0; if (S._thAgain && S._thArgs) { S._thAgain = false; S.thumbs.apply(S, S._thArgs); } return img; });
  };
  Session.prototype.render = function (opts, x) {
    var S = this; x = x || {};
    var lim = limits(), W = x.width || S.width, H = x.height || S.height, k = Math.min(1, Math.sqrt((x.maxArea || lim.area) / (W * H)));
    W = Math.max(8, Math.round(W * k)); H = Math.max(8, Math.round(H * k));
    var cv = canvasOf(W, H), g = cv.getContext('2d');
    if (!g) return Promise.reject(Object.assign(new Error('This picture is too large for this device.'), { code: 'memory' }));
    var p = S._job({ t: 'run', opts: opts, long: Math.max(S.pic.w, S.pic.h), W: W, H: H, bandPx: 500000 }, function (m) { g.putImageData(new ImageData(new Uint8ClampedArray(m.buf), m.W, m.rows), 0, m.y); }, x.onProgress);
    S._rd = p.job;
    return p.then(function (m) { S._rd = 0; cv.ms = m.ms; return cv; }, function (e) { S._rd = 0; cv.width = cv.height = 1; throw e; });
  };
  Session.prototype.thumbs = function (ids, size, onThumb, opts) {
    var S = this; S._thArgs = [ids, size, onThumb, opts];
    var seen = S._seen || (S._seen = {}), todo = ids.filter(function (id) { return !seen[id]; });
    if (!todo.length) return Promise.resolve();
    var p = S._job({ t: 'thumbs', ids: todo, size: size || 180, opts: opts }, function (m) { seen[m.id] = 1; onThumb(m.id, new ImageData(new Uint8ClampedArray(m.buf), m.w, m.h)); });
    S._th = p.job;
    return p.then(function () { S._th = 0; }, function () { S._th = 0; });
  };
  /* Stop: a running export ends at once (its worker is ended and a new one starts with the next request). */
  Session.prototype.cancel = function () { if (this._rd) this._drop(this._rd, true); if (this._pv) this._drop(this._pv, false); };
  Session.prototype.close = function () { this.closed = true; for (var k in this.jobs) this._drop(+k, false); if (this.w) this.w.kill(); this.w = null; this.pic = null; };
  A.open = function (source, x) {
    x = x || {};
    return new Promise(function (res, rej) {
      try {
        var lim = limits(), cap = x.cap || lim.cap, ow, oh, pic;
        if (source && source.data && source.width && !source.getContext) {
          ow = source.width; oh = source.height; pic = { w: ow, h: oh, data: source.data };
          if (Math.max(ow, oh) > cap) { var d0 = fit(ow, oh, cap); pic = shrink(pic, d0[0], d0[1]); }
        } else {
          ow = source.naturalWidth || source.videoWidth || source.width; oh = source.naturalHeight || source.videoHeight || source.height;
          if (!(ow > 0 && oh > 0)) throw new Error('That picture could not be read.');
          var d = fit(ow, oh, cap), cv = canvasOf(d[0], d[1]), g = cv.getContext('2d', { willReadFrequently: true });
          g.imageSmoothingQuality = 'high';
          /* large reductions in two steps, so fine detail is averaged and not skipped */
          if (ow > d[0] * 2.2) { var mid = canvasOf(d[0] * 2, d[1] * 2), mg = mid.getContext('2d'); mg.imageSmoothingQuality = 'high'; mg.drawImage(source, 0, 0, mid.width, mid.height); g.drawImage(mid, 0, 0, d[0], d[1]); mid.width = mid.height = 1; }
          else g.drawImage(source, 0, 0, d[0], d[1]);
          var id = g.getImageData(0, 0, d[0], d[1]); pic = { w: d[0], h: d[1], data: id.data }; cv.width = cv.height = 1;
        }
        if (Math.min(pic.w, pic.h) < 8) throw Object.assign(new Error('That picture is too small.'), { code: 'small' });
        res(new Session(pic, ow, oh));
      } catch (e) { rej(e); }
    });
  };
  root.LE = root.LE || {}; root.LE.art = A;
})(typeof self !== 'undefined' ? self : this);

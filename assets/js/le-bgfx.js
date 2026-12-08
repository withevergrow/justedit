/* JustEdit: background creators drawn from colours and maths, or from a photo (LE.bgfx). Glass, light and texture looks:
   reeded and fluted glass, sliced glow, pixel stretch, dot lens grid, echo glow, soft tube, woven fabric and motion streaks.
   This file is the core: the registry, shared maths (seeded random, colour ramps, blur, grain, value noise), the palettes,
   the quality gate and Randomise with bounded retries. The looks live in assets/js/bgfx/le-bgfx-*.js and register with
   LE.bgfx.add(look). Everything is plain Canvas 2D and typed arrays, so it runs the same on old phones, in tests and in the
   audit (scripts/bgfx-audit.js). docs/BGFX.md is the guide for adding a look.

   Look contract (see docs/BGFX.md for the full text):
     { id, name, desc, words, mode: 'gen' | 'filter' | 'both',
       params: [ { key, label, type: 'range' | 'select' | 'colors' | 'bool', min, max, step, def, options, group } ],
       presets: [ { name, p } ]   first preset is the known-good fallback
       rand: function (R, env) { return { key: value, ... } }   coupled random choices; R = rnd num int pick wpick chance palette
       render: function (ctx, p, env)   draws the whole frame; env = { w, h, u, src, rng, U }
       q: { metric: limit or [lo, hi] }, check: function (p, m) { return 'reason' or '' } }
   Lengths in params are in "units": 1 unit = 1/1000 of the frame's short side (env.u pixels), so a preview and a
   full-size export look the same. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  if (LE.bgfx && LE.bgfx.version) return;

  /* ------------------------------------------------------------------ maths */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(e0, e1, x) { var t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }
  function fract(x) { return x - Math.floor(x); }
  /* mulberry32: same seed, same drawing, everywhere. */
  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash2(x, y, s) {
    var h = (x | 0) * 374761393 + (y | 0) * 668265263 + (s | 0) * 2147483647;
    h = (h ^ (h >>> 13)) * 1274126177;
    h = h ^ (h >>> 16);
    return (h >>> 0) / 4294967296;
  }
  /* Smooth value noise in 0..1 and fractal sums of it. */
  function noise(seed) {
    return function (x, y) {
      var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      var a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed), c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
      return lerp(lerp(a, b, u), lerp(c, d, u), v);
    };
  }
  function fbm(seed, oct) {
    var n = noise(seed);
    oct = oct || 4;
    return function (x, y) {
      var s = 0, a = 0.5, f = 1, t = 0;
      for (var i = 0; i < oct; i++) { s += a * n(x * f + i * 17.3, y * f - i * 9.1); t += a; a *= 0.5; f *= 2; }
      return s / t;
    };
  }

  /* ------------------------------------------------------------------ colour */
  function hex(h) {
    h = String(h || '#000').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h.slice(0, 6), 16);
    if (!isFinite(n)) n = 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function toHex(c) { return '#' + c.map(function (v) { var s = clamp(Math.round(v), 0, 255).toString(16); return s.length < 2 ? '0' + s : s; }).join('').toUpperCase(); }
  function rgba(c, a) { return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + (a == null ? 1 : a) + ')'; }
  /* sRGB <-> linear tables: mixes in linear light so blends stay bright instead of going muddy in the middle. */
  var TOLIN = new Float32Array(256);
  for (var i0 = 0; i0 < 256; i0++) { var s0 = i0 / 255; TOLIN[i0] = s0 <= 0.04045 ? s0 / 12.92 : Math.pow((s0 + 0.055) / 1.055, 2.4); }
  function toLin(v) { return TOLIN[clamp(Math.round(v), 0, 255)]; }
  function fromLin(l) { l = clamp(l, 0, 1); return 255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055); }
  function mix(a, b, t) { return [fromLin(lerp(toLin(a[0]), toLin(b[0]), t)), fromLin(lerp(toLin(a[1]), toLin(b[1]), t)), fromLin(lerp(toLin(a[2]), toLin(b[2]), t))]; }
  function luma(c) { return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  /* A ramp through 2+ colours as a 256-entry table (Uint8ClampedArray, rgb rgb ...). stops: optional positions 0..1. */
  function ramp(colors, n, stops) {
    n = n || 256;
    var cs = (colors && colors.length ? colors : ['#000', '#fff']).map(function (c) { return typeof c === 'string' ? hex(c) : c; });
    if (cs.length === 1) cs = [cs[0], cs[0]];
    var out = new Uint8ClampedArray(n * 3), k = cs.length - 1;
    for (var i = 0; i < n; i++) {
      var t = i / (n - 1), seg, f;
      if (stops && stops.length === cs.length) {
        seg = 0;
        while (seg < k - 1 && t > stops[seg + 1]) seg++;
        f = clamp((t - stops[seg]) / Math.max(1e-6, stops[seg + 1] - stops[seg]), 0, 1);
      } else { seg = Math.min(k - 1, Math.floor(t * k)); f = t * k - seg; }
      var c = mix(cs[seg], cs[seg + 1], f);
      out[i * 3] = c[0]; out[i * 3 + 1] = c[1]; out[i * 3 + 2] = c[2];
    }
    return out;
  }
  function rampAt(tab, t) { var n = tab.length / 3, i = clamp(Math.round(t * (n - 1)), 0, n - 1) * 3; return [tab[i], tab[i + 1], tab[i + 2]]; }

  /* ------------------------------------------------------------------ pixels */
  function canvas(w, h) {
    var c;
    if (typeof document !== 'undefined') { c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
    throw new Error('No canvas here');
  }
  function ctx2d(c) { return c.getContext('2d', { willReadFrequently: true }); }
  /* The photo drawn to cover w x h (centred crop), as a canvas. */
  function cover(src, w, h, fx, fy) {
    var c = canvas(w, h), g = ctx2d(c);
    var sw = src.naturalWidth || src.videoWidth || src.width, sh = src.naturalHeight || src.videoHeight || src.height;
    var s = Math.max(w / sw, h / sh), dw = sw * s, dh = sh * s;
    g.imageSmoothingEnabled = true;
    try { g.imageSmoothingQuality = 'high'; } catch (e) {}
    g.drawImage(src, (w - dw) * (fx == null ? 0.5 : fx), (h - dh) * (fy == null ? 0.5 : fy), dw, dh);
    return c;
  }
  /* Separable box blur on one Float32Array channel; three passes approximate a Gaussian of sigma ~ r * 0.58 * sqrt(3). */
  function boxLine(src, dst, n, stride, off, r) {
    var acc = 0, inv = 1 / (2 * r + 1), i;
    for (i = -r; i <= r; i++) acc += src[off + clamp(i, 0, n - 1) * stride];
    for (i = 0; i < n; i++) {
      dst[off + i * stride] = acc * inv;
      acc += src[off + Math.min(n - 1, i + r + 1) * stride] - src[off + Math.max(0, i - r) * stride];
    }
  }
  function blurChannel(a, w, h, rx, ry, passes) {
    rx = Math.max(0, Math.round(rx)); ry = ry == null ? rx : Math.max(0, Math.round(ry));
    passes = passes || 3;
    if (!rx && !ry) return a;
    var t = new Float32Array(a.length), p, i;
    for (p = 0; p < passes; p++) {
      if (rx) { for (i = 0; i < h; i++) boxLine(a, t, w, 1, i * w, rx); a.set(t); }
      if (ry) { for (i = 0; i < w; i++) boxLine(a, t, h, w, i, ry); a.set(t); }
    }
    return a;
  }
  /* Planes: { w, h, r, g, b } Float32Array 0..255. From and to ImageData / canvases. */
  function planes(src, w, h) {
    var d;
    if (src && src.data) { d = src.data; w = src.width; h = src.height; }
    else { var c = src.getContext ? src : null; w = w || src.width; h = h || src.height; d = ctx2d(c).getImageData(0, 0, w, h).data; }
    var n = w * h, r = new Float32Array(n), g = new Float32Array(n), b = new Float32Array(n);
    for (var i = 0, j = 0; i < n; i++, j += 4) { r[i] = d[j]; g[i] = d[j + 1]; b[i] = d[j + 2]; }
    return { w: w, h: h, r: r, g: g, b: b };
  }
  function blank(w, h) { var n = w * h; return { w: w, h: h, r: new Float32Array(n), g: new Float32Array(n), b: new Float32Array(n) }; }
  function blurPlanes(P, rx, ry, passes) { blurChannel(P.r, P.w, P.h, rx, ry, passes); blurChannel(P.g, P.w, P.h, rx, ry, passes); blurChannel(P.b, P.w, P.h, rx, ry, passes); return P; }
  function putPlanes(ctx, P) {
    var im = ctx.createImageData(P.w, P.h), d = im.data, n = P.w * P.h;
    for (var i = 0, j = 0; i < n; i++, j += 4) { d[j] = P.r[i]; d[j + 1] = P.g[i]; d[j + 2] = P.b[i]; d[j + 3] = 255; }
    ctx.putImageData(im, 0, 0);
    return im;
  }
  /* Bilinear sample of planes at (x, y) into out[0..2]. Clamps at the edges. */
  function sample(P, x, y, out) {
    var w = P.w, h = P.h;
    x = clamp(x, 0, w - 1.001); y = clamp(y, 0, h - 1.001);
    var xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, i = yi * w + xi;
    var a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, d = fx * fy;
    out[0] = P.r[i] * a + P.r[i + 1] * b + P.r[i + w] * c + P.r[i + w + 1] * d;
    out[1] = P.g[i] * a + P.g[i + 1] * b + P.g[i + w] * c + P.g[i + w + 1] * d;
    out[2] = P.b[i] * a + P.b[i + 1] * b + P.b[i + w] * c + P.b[i + w + 1] * d;
    return out;
  }
  /* Film grain on the canvas: amount 0..1 (about +-60 levels at 1), size in pixels (1 = per pixel), mono or colour. */
  /* A table of 4096 Gaussian values (built once) indexed by an integer hash per grain cell: one hash per cell, no random
     calls per pixel, no visible tiling. About 5 to 8 times faster than drawing fresh values. */
  var GAUSS = null;
  function gaussTable() {
    if (GAUSS) return GAUSS;
    var r = rng(90210), t = new Float32Array(4096);
    for (var i = 0; i < 4096; i++) t[i] = (r() + r() + r() + r() - 2) * 0.8660254;
    return (GAUSS = t);
  }
  /* mid-tone weighting as on film: 0.45 + 2.2 L(1 - L), by the pixel's 8-bit luma sum */
  var GW = new Float32Array(766);
  for (var gi = 0; gi < 766; gi++) { var gl = gi / 765; GW[gi] = 0.45 + 2.2 * gl * (1 - gl); }
  function grainData(d, w, h, amount, seed, size, colour) {
    if (!(amount > 0)) return;
    var T = gaussTable(), amp = amount * 60, s = (seed | 0) * 2654435761;
    size = Math.max(1, Math.round(size || 1));
    var cx = new Int32Array(w);
    for (var x0 = 0; x0 < w; x0++) cx[x0] = (x0 / size) | 0;
    for (var y = 0; y < h; y++) {
      var cy = ((y / size) | 0) * 374761393 + s, j = y * w * 4;
      for (var x = 0; x < w; x++, j += 4) {
        var hh = Math.imul(cx[x] * 668265263 + cy, 1274126177); hh ^= hh >>> 15;
        var m = amp * GW[d[j] + d[j + 1] + d[j + 2]], v = T[hh & 4095] * m;
        if (colour) { var c2 = T[(hh >>> 12) & 4095] * m * 0.3, c3 = T[(hh >>> 20) & 4095] * m * 0.3; v *= 0.7; d[j] += v + c2; d[j + 1] += v + c3; d[j + 2] += v - c2; }
        else { d[j] += v; d[j + 1] += v; d[j + 2] += v; }
      }
    }
  }
  /* Film grain on the canvas: amount 0..1 (about +-60 levels at 1), size in pixels (1 = per pixel), mono or colour. */
  function grain(ctx, w, h, amount, seed, size, colour) {
    if (!(amount > 0)) return;
    var im = ctx.getImageData(0, 0, w, h);
    grainData(im.data, w, h, amount, seed, size, colour);
    ctx.putImageData(im, 0, 0);
  }

  /* ------------------------------------------------------------------ palettes */
  /* Curated sets. Each look picks from the ids it lists in `palettes` (or all). Order inside a set is meaningful per look
     (most looks read it as background first, then the colours from deep to light). */
  var PALETTES = [
    { id: 'ember', name: 'Ember', colors: ['#2A0606', '#7A1607', '#D9480F', '#FF8A3D', '#FFD9A8'] },
    { id: 'sunset', name: 'Sunset', colors: ['#FFF4E2', '#FFB000', '#FF5A1F', '#E0151B'] },
    { id: 'tangerine', name: 'Tangerine', colors: ['#FFF7E6', '#FFC9A3', '#FF7A2F', '#F04A0A'] },
    { id: 'plum', name: 'Plum', colors: ['#3D0020', '#8C0A3E', '#E8336D', '#FF9BC8', '#FFF0F6'] },
    { id: 'sakura', name: 'Sakura', colors: ['#FAF1F5', '#FFB3E6', '#FF4F9A', '#C4004F', '#4A0024'] },
    { id: 'ocean', name: 'Ocean', colors: ['#03122B', '#0B3D91', '#2F7BEA', '#9CC9FF', '#EEF6FF'] },
    { id: 'tube', name: 'Periwinkle', colors: ['#E9E7E3', '#1B1E6B', '#2F55E0', '#8FA4F0', '#F6CFE0'] },
    { id: 'aurora', name: 'Aurora', colors: ['#06141B', '#0F5257', '#2BC48A', '#B8F2C9', '#F2FFF7'] },
    { id: 'spectrum', name: 'Spectrum', colors: ['#07080C', '#1D3FBF', '#9FD2F2', '#F3E7CF', '#E08A2E', '#5A1C08'] },
    { id: 'lilac', name: 'Lilac', colors: ['#F4F0FA', '#C9B8F0', '#8B6CE0', '#4B2A9E', '#1C0F3D'] },
    { id: 'mint', name: 'Mint', colors: ['#F3FBF6', '#B9EBCF', '#4CC38A', '#137A52', '#05301F'] },
    { id: 'citrus', name: 'Citrus', colors: ['#FFFBE8', '#FFE45C', '#FFB21E', '#FF6A00', '#7A2600'] },
    { id: 'mono', name: 'Graphite', colors: ['#0E0F12', '#3A3D45', '#8A8F9A', '#D4D7DD', '#F6F7F9'] },
    { id: 'rose', name: 'Rose gold', colors: ['#2B1416', '#7C3A3F', '#D88C83', '#F6C9B8', '#FFF1EA'] },
    { id: 'lagoon', name: 'Lagoon', colors: ['#F2FBFB', '#9EE3E0', '#22A6B3', '#0B5F78', '#062436'] },
    { id: 'berry', name: 'Berry', colors: ['#14031F', '#4E0D5C', '#B0127A', '#FF5E8E', '#FFD0C2'] }
  ];
  function palette(id) { for (var i = 0; i < PALETTES.length; i++) if (PALETTES[i].id === id) return PALETTES[i]; return null; }

  /* ------------------------------------------------------------------ registry */
  var LOOKS = [], BY = {};
  function add(look) {
    if (!look || !look.id || typeof look.render !== 'function') throw new Error('bgfx: a look needs an id and render()');
    if (BY[look.id]) { LOOKS.splice(LOOKS.indexOf(BY[look.id]), 1); }
    look.params = look.params || [];
    look.presets = look.presets || [];
    look.mode = look.mode || 'gen';
    LOOKS.push(look); BY[look.id] = look;
    return look;
  }
  function get(id) { return BY[id] || null; }
  function paramOf(L, key) { for (var i = 0; i < L.params.length; i++) if (L.params[i].key === key) return L.params[i]; return null; }
  function defaults(id) {
    var L = BY[id], p = {};
    if (!L) return p;
    L.params.forEach(function (d) { p[d.key] = Array.isArray(d.def) ? d.def.slice() : d.def; });
    p.seed = 1;
    return p;
  }
  /* clean(id, p): every key present, numbers in range and on the step, selects from their options, colours valid hex. */
  var HEX = /^#[0-9a-f]{6}$/i;
  function clean(id, p) {
    var L = BY[id], o = defaults(id);
    if (!L) return o;
    p = p || {};
    L.params.forEach(function (d) {
      var v = p[d.key];
      if (d.type === 'range') {
        v = +v;
        if (!isFinite(v)) v = d.def;
        v = clamp(v, d.min, d.max);
        if (d.step) v = Math.round((v - d.min) / d.step) * d.step + d.min;
        o[d.key] = +v.toFixed(4);
      } else if (d.type === 'select') {
        o[d.key] = d.options.some(function (x) { return x[0] === v; }) ? v : d.def;
      } else if (d.type === 'bool') {
        o[d.key] = v == null ? !!d.def : !!v;
      } else if (d.type === 'colors') {
        var arr = Array.isArray(v) ? v.filter(function (c) { return HEX.test(String(c)); }).map(function (c) { return String(c).toUpperCase(); }) : [];
        var lo = d.min || 2, hi = d.max || 6;
        if (arr.length < lo) arr = d.def.slice();
        o[d.key] = arr.slice(0, hi);
      } else if (d.type === 'color') {
        o[d.key] = HEX.test(String(v)) ? String(v).toUpperCase() : d.def;
      }
    });
    o.seed = (p.seed >>> 0) || 1;
    return o;
  }

  /* render(id, p, { w, h, src, canvas, fx, fy }) -> canvas. src: an image or canvas (needed when mode is 'filter'). */
  function render(id, p, opts) {
    opts = opts || {};
    var L = BY[id];
    if (!L) throw new Error('bgfx: unknown look ' + id);
    var w = Math.max(8, Math.round(opts.w || 800)), h = Math.max(8, Math.round(opts.h || 800));
    var c = opts.canvas || canvas(w, h);
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    var g = ctx2d(c);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none';
    var q = clean(id, p);
    var src = opts.src ? cover(opts.src, w, h, opts.fx, opts.fy) : null;
    if (L.mode === 'filter' && !src) throw new Error('bgfx: ' + L.name + ' needs a photo');
    var env = { w: w, h: h, u: Math.min(w, h) / 1000, src: src, rng: rng(q.seed), seed: q.seed, U: U, preview: !!opts.preview };
    L.render(g, q, env);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none';
    return c;
  }

  /* ------------------------------------------------------------------ quality gate */
  /* Same approach as the shape generator's gate (LE.shapes.quality): render small, measure, compare with per-look limits.
     Measured on a box-averaged copy (long side 96) so grain does not read as detail.
       lumaStd   spread of brightness (0..128): flat or washed-out results are low
       range     5th to 95th percentile of brightness (0..255): contrast
       meanL     average brightness: all-black or all-white results sit at the ends
       dominant  share of the most common colour bin: one colour taking the whole frame
       colours   colour bins covering 2% or more
       edges     share of neighbouring pixels that differ: structure; very high is noise
       clipped   share of pixels at pure black or white
       alpha     share of see-through pixels (backgrounds are opaque)
       bad       a NaN or an exception
     With a photo: diff (mean change from the photo, 0..255) and sim (correlation of brightness with the photo, -1..1). */
  var GATE = { lumaStd: [9, 120], range: [28, 255], meanL: [14, 244], dominant: 0.86, colours: 1, edges: [0.004, 0.62], clipped: 0.6, alpha: 0.01, diff: 6, sim: 0.12 };
  function small(c, long) {
    long = long || 96;
    var w = c.width, h = c.height, s = long / Math.max(w, h), sw = Math.max(4, Math.round(w * s)), sh = Math.max(4, Math.round(h * s));
    var o = canvas(sw, sh), g = ctx2d(o);
    g.imageSmoothingEnabled = true;
    try { g.imageSmoothingQuality = 'high'; } catch (e) {}
    /* two halvings keep the average honest (one big drawImage step skips pixels in some browsers) */
    var mid = c;
    if (Math.max(w, h) > long * 4) { mid = canvas(sw * 4, sh * 4); var gm = ctx2d(mid); gm.imageSmoothingEnabled = true; try { gm.imageSmoothingQuality = 'high'; } catch (e) {} gm.drawImage(c, 0, 0, mid.width, mid.height); }
    g.drawImage(mid, 0, 0, sw, sh);
    return g.getImageData(0, 0, sw, sh);
  }
  function cdist(a, b) { var dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2]; return Math.sqrt(dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11) * 1.7; }
  function measure(c, src) {
    var im = small(c), d = im.data, W = im.width, H = im.height, N = W * H;
    var Ls = new Float32Array(N), bins = {}, keys = new Int32Array(N), sum = 0, sum2 = 0, clip = 0, see = 0, bad = 0;
    for (var k = 0; k < N; k++) {
      var j = k * 4, r = d[j], g = d[j + 1], b = d[j + 2];
      if (d[j + 3] < 250) see++;
      var L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (L !== L) bad++;
      Ls[k] = L; sum += L; sum2 += L * L;
      if ((r < 6 && g < 6 && b < 6) || (r > 250 && g > 250 && b > 250)) clip++;
      var bn = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5); keys[k] = bn; bins[bn] = (bins[bn] || 0) + 1;
    }
    var mean = sum / N, sd = Math.sqrt(Math.max(0, sum2 / N - mean * mean));
    var sorted = Array.prototype.slice.call(Ls).sort(function (a, b) { return a - b; });
    var counts = Object.keys(bins).map(function (b2) { return bins[b2]; }).sort(function (a, b) { return b - a; });
    var edges = 0, pairs = 0;
    function edge(a, b) { pairs++; if (keys[a] === keys[b]) return; var ja = a * 4, jb = b * 4; if (cdist([d[ja], d[ja + 1], d[ja + 2]], [d[jb], d[jb + 1], d[jb + 2]]) > 14) edges++; }
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) { var i0 = y * W + x; if (x < W - 1) edge(i0, i0 + 1); if (y < H - 1) edge(i0, i0 + W); }
    var m = { lumaStd: sd, range: sorted[Math.floor(N * 0.95)] - sorted[Math.floor(N * 0.05)], meanL: mean, dominant: counts[0] / N,
      colours: counts.filter(function (v) { return v >= N * 0.02; }).length, edges: edges / Math.max(1, pairs), clipped: clip / N, alpha: see / N, bad: bad };
    /* The shared gate (LE.shapes.measure, le-shapes.js, loaded with this module in the studio) gives dominant, colours,
       edges and pairDist exactly as the shape generator measures them; the copy above is the fallback without it. */
    var S = LE.shapes;
    if (S && typeof S.measure === 'function') {
      var px = new Float32Array(N * 3), mr = 0, mg = 0, mb = 0;
      for (k = 0; k < N; k++) { px[k * 3] = d[k * 4]; px[k * 3 + 1] = d[k * 4 + 1]; px[k * 3 + 2] = d[k * 4 + 2]; mr += d[k * 4]; mg += d[k * 4 + 1]; mb += d[k * 4 + 2]; }
      try {
        var sm = S.measure({ w: W, h: H, px: px, bg: [mr / N, mg / N, mb / N], vb: [0, 0, W, H] });
        m.dominant = sm.dominant; m.colours = sm.colours; m.edges = sm.edges; m.pairDist = sm.pairDist; m.shared = true;
      } catch (e) { /* keep the local numbers */ }
    }
    if (src) {
      var s2 = small(cover(src, c.width, c.height)), e = s2.data, diff = 0, sa = 0, sb = 0, sab = 0, saa = 0, sbb = 0;
      for (k = 0; k < N; k++) {
        j = k * 4;
        var la = 0.2126 * e[j] + 0.7152 * e[j + 1] + 0.0722 * e[j + 2], lb = Ls[k];
        diff += (Math.abs(e[j] - d[j]) + Math.abs(e[j + 1] - d[j + 1]) + Math.abs(e[j + 2] - d[j + 2])) / 3;
        sa += la; sb += lb; sab += la * lb; saa += la * la; sbb += lb * lb;
      }
      var cov = sab / N - (sa / N) * (sb / N), va = saa / N - (sa / N) * (sa / N), vb = sbb / N - (sb / N) * (sb / N);
      m.diff = diff / N;
      m.sim = va > 1 && vb > 1 ? cov / Math.sqrt(va * vb) : 0;
    }
    return m;
  }
  function limits(L, withSrc) {
    var o = {}, q = (L && L.q) || {};
    Object.keys(GATE).forEach(function (k) { o[k] = GATE[k]; });
    Object.keys(q).forEach(function (k) { if (k !== 'photo') o[k] = q[k]; });
    if (withSrc && q.photo) Object.keys(q.photo).forEach(function (k) { o[k] = q.photo[k]; });
    return o;
  }
  var MAXES = { dominant: 1, clipped: 1, alpha: 1 };
  function judge(L, p, m, withSrc) {
    var lim = limits(L, withSrc), fails = [], score = 0;
    function fail(why, by) { fails.push(why); score += 1 + Math.max(0, by || 0); }
    if (m.bad) fail('bad pixels', 5);
    Object.keys(lim).forEach(function (k) {
      var v = m[k], l = lim[k];
      if (v == null || l == null) return;
      if (Array.isArray(l)) {
        if (v < l[0]) fail(k + ' low', (l[0] - v) / Math.max(1e-6, Math.abs(l[0])));
        else if (v > l[1]) fail(k + ' high', (v - l[1]) / Math.max(1e-6, Math.abs(l[1])));
      } else if (MAXES[k]) { if (v > l) fail(k + ' high', (v - l) / Math.max(1e-6, l)); }
      else if (k === 'colours' || k === 'diff' || k === 'sim') { if (v < l) fail(k + ' low', (l - v) / Math.max(1e-6, Math.abs(l))); }
    });
    if (L && typeof L.check === 'function') { var why = ''; try { why = L.check(p, m, withSrc) || ''; } catch (e) { why = 'check threw'; } if (why) fail(why, 1); }
    return { ok: !fails.length, score: score, fails: fails, m: m };
  }
  /* quality(id, p, { src, w, h }) -> { ok, score, fails, m }. Renders at gate size (long side 240 by default). */
  function quality(id, p, opts) {
    opts = opts || {};
    var L = BY[id];
    if (!L) return { ok: false, score: 99, fails: ['unknown look'], m: null };
    var a = opts.aspect || (opts.src ? (opts.src.naturalHeight || opts.src.height) / (opts.src.naturalWidth || opts.src.width) : 1.25);
    var long = opts.size || 240, w = a > 1 ? Math.round(long / a) : long, h = a > 1 ? long : Math.round(long * a);
    var c;
    try { c = render(id, p, { w: w, h: h, src: opts.src, preview: true }); }
    catch (e) { return { ok: false, score: 99, fails: ['throws: ' + (e && e.message)], m: null }; }
    var m = measure(c, opts.src ? c._src || cover(opts.src, w, h) : null);
    return judge(L, clean(id, p), m, !!opts.src);
  }

  /* ------------------------------------------------------------------ Randomise */
  function picker(r) {
    var R = {
      rnd: r,
      num: function (a, b) { return a + (b - a) * r(); },
      int: function (a, b) { return Math.floor(a + (b - a + 1) * r()); },
      pick: function (arr) { return arr[Math.floor(r() * arr.length)]; },
      wpick: function (pairs) { var t = 0, i; for (i = 0; i < pairs.length; i++) t += pairs[i][1]; var x = r() * t; for (i = 0; i < pairs.length; i++) { x -= pairs[i][1]; if (x <= 0) return pairs[i][0]; } return pairs[pairs.length - 1][0]; },
      chance: function (p) { return r() < p; },
      /* a palette's colours (ids from the look's own list when given) */
      palette: function (ids) { var list = ids && ids.length ? ids.map(palette).filter(Boolean) : PALETTES; return R.pick(list).colors.slice(); }
    };
    return R;
  }
  /* randomRaw(id, seed, opts): every range drawn from its middle 80%, every select picked, then the look's own rand(). */
  function randomRaw(id, seed, opts) {
    opts = opts || {};
    var L = BY[id], r = rng(seed), R = picker(r), p = defaults(id);
    if (!L) return p;
    L.params.forEach(function (d) {
      if (d.fixed) return;
      if (d.type === 'range') { var a = d.min + (d.max - d.min) * 0.1, b = d.max - (d.max - d.min) * 0.1; p[d.key] = R.num(a, b); }
      else if (d.type === 'select') p[d.key] = R.pick(d.options)[0];
      else if (d.type === 'bool') p[d.key] = R.chance(0.5);
      else if (d.type === 'colors') p[d.key] = R.palette(L.palettes);
    });
    if (typeof L.rand === 'function') {
      var o = L.rand(R, { src: !!opts.src, keep: opts.keep || {} }) || {};
      Object.keys(o).forEach(function (k) { p[k] = o[k]; });
    }
    if (opts.keep) Object.keys(opts.keep).forEach(function (k) { if (opts.keep[k] != null) p[k] = opts.keep[k]; });
    p.seed = (Math.floor(r() * 2147483646) + 1) >>> 0;
    return clean(id, p);
  }
  /* random(id, seed, { src, keep, tries }): up to `tries` draws (default 8, 4 for heavy looks); the first that passes the
     gate, else the best scoring, else the first preset. Same seed, same result. */
  function random(id, seed, opts) {
    opts = opts || {};
    var L = BY[id];
    if (!L) return defaults(id);
    var tries = opts.tries || (L.heavy ? 4 : 8), best = null, bestScore = Infinity;
    var base = (seed >>> 0) || 1;
    for (var t = 0; t < tries; t++) {
      var p = randomRaw(id, base + t * 7919, opts);
      var q = quality(id, p, { src: opts.src, size: opts.size });
      if (q.ok) return p;
      if (q.score < bestScore) { bestScore = q.score; best = p; }
    }
    var pre = L.presets[0] ? clean(id, Object.assign({}, L.presets[0].p, opts.keep || {})) : null;
    if (pre && quality(id, pre, { src: opts.src, size: opts.size }).ok) return pre;
    return best || pre || defaults(id);
  }
  function preset(id, k) { var L = BY[id]; var pr = L && L.presets[k || 0]; return pr ? clean(id, pr.p) : defaults(id); }

  var U = { clamp: clamp, lerp: lerp, smooth: smooth, fract: fract, rng: rng, hash2: hash2, noise: noise, fbm: fbm, hex: hex, toHex: toHex, rgba: rgba,
    mix: mix, luma: luma, toLin: toLin, fromLin: fromLin, ramp: ramp, rampAt: rampAt, canvas: canvas, ctx2d: ctx2d, cover: cover, blurChannel: blurChannel,
    planes: planes, blank: blank, blurPlanes: blurPlanes, putPlanes: putPlanes, sample: sample, grain: grain, grainData: grainData };

  LE.bgfx = {
    version: 1, add: add, get: get, looks: function () { return LOOKS.slice(); }, param: function (id, key) { var L = BY[id]; return L ? paramOf(L, key) : null; },
    defaults: defaults, clean: clean, render: render, quality: quality, measure: measure, judge: judge, limits: limits, GATE: GATE,
    random: random, randomRaw: randomRaw, preset: preset, palettes: PALETTES, palette: palette, U: U
  };
})();

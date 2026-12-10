/* JustEdit effect pack "darkroom" (Expert, RAW workflow round). Contract: docs/FX-AUTHORING.md. */
(function (global) {
  'use strict';
  var LE = global.LE, FX = LE && LE.fx;
  if (!FX || !FX.register) return;
  var M = FX.math;
  FX.darkroom = FX.darkroom || {};

  /* ================================================================== tone-equalizer (begin) */
  /* Exposure per brightness band, the way a printer dodges and burns: a gain in EV is looked up from a smooth MASK of the picture's
   * luminance and multiplied into R, G and B, so hue is kept and, because the mask is smooth inside a surface, so is local contrast.
   * The ideas are those published for darktable's tone equalizer (A. Pierre); the code is this project's own.
   *
   *   I  = Rec. 709 luminance of the pixel (scene-linear).
   *   Mask: an edge-aware smooth of V, as a fast guided filter (He, Sun, Tang 2010; He and Sun 2015) at quarter resolution
   *   (an eighth while a control is dragged), applied at full resolution through its coefficients:
   *       eigf:    V = log2(I)     exposure-independent: variances are in EV^2, so an edge is a brightness RATIO and the filter
   *                                behaves the same in shadows and highlights (to first order var(ln I) = var(I) / mean(I)^2, the
   *                                normalisation the exposure-independent guided filter applies)
   *       guided:  V = I / 0.18    the classic filter on linear light: the threshold is absolute, so shadows are smoothed more and
   *                                bright edges are followed more; across a very strong edge some light leaks into the dark side
   *       m = mean(V), mp = mean(P)                 P = V, or V rounded to steps of `quantize` EV (posterised input, guide V)
   *       var = mean((V - m)^2), cov = mean((V - m)(P - mp))     deviations are taken from the blurred mean, not as a difference of
   *                                                              two large means, which half-float targets would cancel away
   *       a = cov / (var + eps), b = mp - a * m;   B = mean(a) * V + mean(b);   mask EV = B (eigf) or log2(0.18 B) (guided)
   *     Every mean is a Gaussian of sigma rho = radius % of the long side, weighted by alpha (a cut-out's outside does not count).
   *     eps = t^2 with t the contrast an edge needs to be followed: 2 EV at feather 0 falling to 0.05 EV at feather 100 (eigf);
   *     1.5 falling to 0.03 times middle grey (guided).
   *     none: the mask is the pixel itself, so this is an ordinary tone curve (one colour pass, local contrast is not kept).
   *   Mask EV   x = -4 + (mask EV + maskExposure + 4) * maskContrast      (the contrast pivots on the middle band, -4 EV)
   *   Gain      G(x) = mean(b) + sum_i w_i exp(-(x - c_i)^2 / (2 s^2)),  c_i = -8 .. 0, w solved so that G(c_i) = b_i
   *             (Gaussian radial-basis interpolation; s = 0.45 .. 1.05 EV from `smoothing`); x is held inside -8 .. 0.
   *             Like every smooth interpolation it overshoots between bands when one band stands far from its neighbours
   *             (about 17 % of the jump at the default smoothing, more at high smoothing).
   *   Safeguard the slope of G is kept at or above -0.9 / maskContrast, so the output EV never falls while the mask EV rises: strong
   *             opposite gains in neighbouring bands flatten a gradient at worst, they cannot invert it. A single band more than
   *             about 0.7 EV above its right-hand neighbour already meets the limit and is lowered slightly.
   *   Output    rgb * 2^G(x).
   * The curve is tabulated in JavaScript (257 entries over -8 .. 0 EV); the shaders only look it up. */
  var TE_NODES = 9, TE_LUT = 257, TE_PIVOT = -4;
  var TE_BANDS = ['b0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8'];
  var TE_W = 'vec3(0.2126, 0.7152, 0.0722)';
  /* u_n > 0: the linear domain, in units of u_n (0.18); else log2 */
  var TE_V = 'uniform float u_n; float teV(float I){ return u_n > 0.0 ? I / u_n : log2(I); } float teQ(float I, float q){ float L = floor(log2(I) / q + 0.5) * q; return u_n > 0.0 ? exp2(L) / u_n : L; }';
  /* low resolution: (w V, w P, w, 1); four taps cover the block of source pixels behind one target pixel */
  var TE_STAT = [
    TE_V, 'uniform float u_q;',
    'vec3 teTap(vec2 o){ vec4 s = texture(u_src, v_uv + o * u_texel); float a = s.a > 0.0 ? s.a : 1.0; float I = max(dot(s.rgb / a, ' + TE_W + '), 1e-7);',
    '  float V = teV(I); return vec3(V, u_q > 0.0 ? teQ(I, u_q) : V, 1.0) * s.a; }',
    'vec4 fx(){ vec3 t = teTap(vec2(-0.25, -0.25)) + teTap(vec2(0.25, -0.25)) + teTap(vec2(-0.25, 0.25)) + teTap(vec2(0.25, 0.25)); return vec4(t * 0.25, 1.0); }'
  ].join('\n');
  /* low resolution: (w dV^2, w dV dP, w, 1), deviations from the blurred means */
  var TE_DEV = [
    'uniform sampler2D u_mean;',
    'vec4 fx(){ vec4 s = texture(u_src, v_uv), k = texture(u_mean, v_uv); float w = max(s.z, 1e-4), wk = max(k.z, 1e-4);',
    '  float dV = s.x / w - k.x / wk, dP = s.y / w - k.y / wk;',
    '  return vec4(vec3(dV * dV, dV * dP, 1.0) * s.z, 1.0); }'
  ].join('\n');
  /* low resolution: (w a, w b, w, 1) */
  var TE_AB = [
    'uniform sampler2D u_mean; uniform float u_eps;',
    'vec4 fx(){ vec4 d = texture(u_src, v_uv), k = texture(u_mean, v_uv); float wd = max(d.z, 1e-4), wk = max(k.z, 1e-4);',
    '  float m = k.x / wk, mp = k.y / wk; float a = clamp((d.y / wd) / (d.x / wd + u_eps), 0.0, 1.0);',
    '  return vec4(vec3(a, mp - a * m, 1.0) * min(k.z, 1.0), 1.0); }'
  ].join('\n');
  /* full resolution: the mask from the coefficients, its EV, the gain from the table. u_m: mask exposure, mask contrast, pivot */
  var TE_FINAL = [
    TE_V, 'uniform sampler2D u_ab; uniform sampler2D u_lut; uniform vec3 u_m;',
    'vec4 fx(){ vec4 s = texture(u_src, v_uv); float al = s.a > 0.0 ? s.a : 1.0; float I = max(dot(s.rgb / al, ' + TE_W + '), 1e-7);',
    '  vec4 ab = texture(u_ab, v_uv); float w = ab.z; float V = teV(I); float B = w > 1e-4 ? (ab.x * V + ab.y) / w : V;',
    '  float ev = u_n > 0.0 ? log2(max(B * u_n, 1e-7)) : B;',
    '  float x = u_m.z + (ev + u_m.x - u_m.z) * u_m.y;',
    '  return vec4(s.rgb * exp2(lut1(u_lut, (x + 8.0) / 8.0)), s.a); }'
  ].join('\n');
  /* detail 'none', and devices without half-float targets: the pixel is its own mask. $k: mask exposure, mask contrast, pivot, quantize */
  var TE_PLAIN = 'uniform sampler2D $t; uniform vec4 $k; vec3 $fx(vec3 c){ float L = log2(max(dot(c, ' + TE_W + '), 1e-7)); if ($k.w > 0.0) L = floor(L / $k.w + 0.5) * $k.w;' +
    ' float x = $k.z + (L + $k.x - $k.z) * $k.y; return c * exp2(lut1($t, (x + 8.0) / 8.0)); }';

  function teNum(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }
  function teSolve(A, y) {   /* Gaussian elimination with partial pivoting; A is n x n (changed in place) */
    var n = y.length, x = y.slice(), i, j, k;
    for (i = 0; i < n; i++) {
      var best = i;
      for (j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[best][i])) best = j;
      var t = A[i]; A[i] = A[best]; A[best] = t; var tx = x[i]; x[i] = x[best]; x[best] = tx;
      if (Math.abs(A[i][i]) < 1e-12) continue;
      for (j = i + 1; j < n; j++) { var f = A[j][i] / A[i][i]; if (!f) continue; for (k = i; k < n; k++) A[j][k] -= f * A[i][k]; x[j] -= f * x[i]; }
    }
    for (i = n - 1; i >= 0; i--) { var s = x[i]; for (k = i + 1; k < n; k++) s -= A[i][k] * x[k]; x[i] = Math.abs(A[i][i]) < 1e-12 ? 0 : s / A[i][i]; }
    return x;
  }
  /* The gain table in EV over mask EV -8 .. 0, or null when every band is 0. opts.guard === false leaves the slope alone (tests). */
  function teCurve(p, opts) {
    var b = TE_BANDS.map(function (k) { return Math.max(-2, Math.min(2, teNum(p[k], 0))); }), i, j;
    if (b.every(function (v) { return v === 0; })) return null;
    var sigma = 0.45 + 0.6 * Math.max(0, Math.min(100, teNum(p.smoothing, 50))) / 100, den = 2 * sigma * sigma;
    var mean = b.reduce(function (s, v) { return s + v; }, 0) / TE_NODES, A = [];
    for (i = 0; i < TE_NODES; i++) { A.push([]); for (j = 0; j < TE_NODES; j++) A[i].push(Math.exp(-(i - j) * (i - j) / den)); }
    var w = teSolve(A, b.map(function (v) { return v - mean; }));
    var t = new Float64Array(TE_LUT), h = (TE_NODES - 1) / (TE_LUT - 1);
    for (i = 0; i < TE_LUT; i++) { var x = i * h, s = mean; for (j = 0; j < TE_NODES; j++) s += w[j] * Math.exp(-(x - j) * (x - j) / den); t[i] = Math.max(-3, Math.min(3, s)); }
    if (!opts || opts.guard !== false) {
      /* slope >= -0.9 / maskContrast: once pushing later values up, once pulling earlier values down, then the mean of the two
         (each obeys the limit, so their mean does), which spreads the correction evenly around a steep fall */
      var lim = 0.9 / Math.max(0.25, Math.min(4, teNum(p.maskContrast, 1))) * h, up = new Float64Array(t), dn = new Float64Array(t);
      for (i = 1; i < TE_LUT; i++) if (up[i] < up[i - 1] - lim) up[i] = up[i - 1] - lim;
      for (i = TE_LUT - 2; i >= 0; i--) if (dn[i] > dn[i + 1] + lim) dn[i] = dn[i + 1] + lim;
      for (i = 0; i < TE_LUT; i++) t[i] = 0.5 * (up[i] + dn[i]);
    }
    var out = new Float32Array(TE_LUT);
    for (i = 0; i < TE_LUT; i++) out[i] = Math.round(t[i] * 4096) / 4096;
    return out;
  }
  /* Everything passes() and radius() need. rho: the mask's Gaussian sigma in document pixels (a fraction of the long side, which a
     RAW or HDR layer injects as `extent`; elsewhere the long side of the layer box, or 3000 pixels when no box is known). */
  function tePlan(p, box) {
    var lut = teCurve(p);
    if (!lut) return null;
    var f = Math.max(0, Math.min(100, teNum(p.feather, 50))) / 100, mode = p.detail === 'guided' || p.detail === 'none' ? p.detail : 'eigf';
    var t = mode === 'guided' ? 1.5 * Math.pow(0.02, f) : 2 * Math.pow(0.025, f);   /* the contrast an edge needs: times middle grey, or in EV */
    return {
      lut: lut, mode: mode, eps: t * t,
      rho: (teNum(p.extent, 0) > 0 ? p.extent : box && box.w > 0 && box.h > 0 ? Math.max(box.w, box.h) : 3000) * Math.max(0.5, Math.min(10, teNum(p.radius, 2))) / 100,
      m: [Math.max(-4, Math.min(4, teNum(p.maskExposure, 0))), Math.max(0.25, Math.min(4, teNum(p.maskContrast, 1))), TE_PIVOT],
      q: Math.max(0, Math.min(2, teNum(p.quantize, 0)))
    };
  }
  /* Mask exposure and contrast that put two luminances (EV, low and high) on -7 and -1 EV of the mask. */
  function teFit(lo, hi) {
    lo = Math.max(-12, Math.min(4, lo)); hi = Math.max(lo, Math.min(6, hi));
    var c = hi - lo > 0.05 ? 6 / (hi - lo) : 4;
    c = Math.max(0.25, Math.min(4, c));
    var e = Math.max(-4, Math.min(4, TE_PIVOT - 0.5 * (lo + hi)));
    return { maskExposure: Math.round(e * 100) / 100, maskContrast: Math.round(c * 100) / 100 };
  }
  function teEV(display) { return Math.log2(Math.max(M.srgbToLinear(Math.max(0, Math.min(1, display))), Math.pow(2, -12))); }
  /* 5th and 95th percentile of display luminance (0-1) of a canvas or image, from a copy of at most 256 pixels */
  function tePercentiles(image) {
    try {
      var w0 = image.naturalWidth || image.width, h0 = image.naturalHeight || image.height;
      if (!(w0 > 0 && h0 > 0)) return null;
      var k = Math.min(1, 256 / Math.max(w0, h0)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
      var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(image, 0, 0, c.width, c.height);
      var d = x.getImageData(0, 0, c.width, c.height).data, hist = new Float64Array(256), n = 0, i;
      for (i = 0; i < d.length; i += 4) { if (d[i + 3] < 8) continue; hist[Math.round(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2])]++; n++; }
      if (!n) return null;
      var acc = 0, p5 = null, p95 = null;
      for (i = 0; i < 256; i++) { acc += hist[i]; if (p5 == null && acc >= 0.05 * n) p5 = i / 255; if (p95 == null && acc >= 0.95 * n) { p95 = i / 255; break; } }
      return { p5: p5, p95: p95 == null ? 1 : p95 };
    } catch (e) { return null; }
  }
  var TE_PRESETS = {
    compress: { label: 'Compress shadows and highlights', b: [1, 0.9, 0.7, 0.4, 0.1, -0.2, -0.45, -0.65, -0.8], message: 'Shadows lifted and highlights lowered.' },
    lift: { label: 'Lift shadows', b: [1.2, 1.1, 0.9, 0.6, 0.3, 0.1, 0, 0, 0], message: 'Shadows lifted.' },
    recover: { label: 'Recover highlights', b: [0, 0, 0, 0, -0.1, -0.3, -0.6, -0.9, -1.1], message: 'Highlights lowered.' }
  };
  /* An action answers with a patch of this entry, or, when it was called without one, with an entry to add or merge */
  function teAnswer(ctx, patch, message) { return ctx.entry ? { p: patch, message: message } : { fx: [{ type: 'tone-equalizer', p: patch }], message: message }; }

  var teParams = {};
  TE_BANDS.forEach(function (k, i) {
    teParams[k] = { type: 'number', min: -2, max: 2, default: 0, step: 0.01, unit: 'ev', label: (i === 8 ? '0' : '-' + (8 - i)) + ' EV', help: 'Exposure change for the parts of the picture whose mask is about ' + (i === 8 ? '0' : '-' + (8 - i)) + ' EV.' };
  });
  teParams.smoothing = { type: 'number', min: 0, max: 100, default: 50, step: 1, label: 'Curve smoothing', help: 'How gently the correction passes from one band to the next.' };
  teParams.detail = { type: 'choice', default: 'eigf', label: 'Keep detail', options: [{ value: 'eigf', label: 'Edge-aware, any exposure' }, { value: 'guided', label: 'Edge-aware, smoother shadows' }, { value: 'none', label: 'Off (plain tone curve)' }] };
  teParams.radius = { type: 'number', min: 0.5, max: 10, default: 2, step: 0.1, unit: '%', label: 'Mask radius', help: 'How far the mask is smoothed, in percent of the long side.' };
  teParams.feather = { type: 'number', min: 0, max: 100, default: 50, step: 1, label: 'Edge refinement', help: 'Higher follows edges more closely; lower gives softer transitions and can show halos.' };
  teParams.maskExposure = { type: 'number', min: -4, max: 4, default: 0, step: 0.01, unit: 'ev', label: 'Mask exposure' };
  teParams.maskContrast = { type: 'number', min: 0.25, max: 4, default: 1, step: 0.01, label: 'Mask contrast' };
  teParams.quantize = { type: 'number', min: 0, max: 2, default: 0, step: 0.05, unit: 'ev', label: 'Mask steps', help: 'Rounds the mask to steps of this many EV before smoothing. 0 is off.' };
  teParams.extent = { type: 'number', min: 0, max: 100000, default: 0, step: 1, label: 'extent', help: 'Set by a RAW or HDR layer (long side in document pixels); leave it out.', ui: { hidden: true } };

  FX.register({
    id: 'tone-equalizer', name: 'Tone equalizer', group: 'light', version: 1, space: 'linear',
    source: { order: 35 },   /* on a RAW or HDR layer: after develop.tonemap (30), before the tone response of develop.basic (40) */
    inject: function (p, ctx) { if (ctx.extent) p.extent = ctx.extent; return p; },
    params: teParams,
    /* three Gaussians in a row (means, deviations, coefficients) act like one of sigma * sqrt(3); they run at quarter resolution */
    radius: function (p, sc, box) {
      var q = tePlan(p, box); if (!q || q.mode === 'none') return 0;
      return 4 * M.blurReach(Math.sqrt(3) * q.rho * sc / 4) + 32;
    },
    draft: function (p) { return p; },   /* the cheaper mask is chosen in passes() from g.draft */
    passes: function (g, p) {
      var q = tePlan(p, g.box);
      if (!q) return;
      var lut = g.lut1d(q.lut, 1);
      if (q.mode === 'none' || !g.float) { g.color(TE_PLAIN, { t: lut, k: [q.m[0], q.m[1], q.m[2], q.q] }); return; }
      var src = g.source, lo = { scale: g.draft ? 0.125 : 0.25 }, n = q.mode === 'guided' ? 0.18 : 0;
      var stat = g.pass(TE_STAT, { u_src: src, u_q: q.q, u_n: n }, lo);
      var mean = g.blur(q.rho, { source: stat });
      var dev = g.pass(TE_DEV, { u_src: stat, u_mean: mean }, lo); g.release(stat);
      var vr = g.blur(q.rho, { source: dev }); g.release(dev);
      var abl = g.pass(TE_AB, { u_src: vr, u_mean: mean, u_eps: q.eps }, lo); g.release(vr); g.release(mean);
      var ab = g.blur(q.rho, { source: abl }); g.release(abl);
      var out = g.pass(TE_FINAL, { u_src: src, u_ab: ab, u_lut: lut, u_m: q.m, u_n: n });
      g.release(ab);
      return out;
    },
    support: { needs: ['webgl2'], wants: ['webgl-float'], memoryMB: 120 },
    ui: {
      section: 'Light', order: 3, keywords: ['dodge', 'burn', 'shadows', 'highlights', 'zones', 'dynamic range', 'backlit'],
      controls: [
        { action: 'tone-equalizer.auto', label: 'Fit mask to photo' },
        { action: 'tone-equalizer.compress', label: TE_PRESETS.compress.label },
        { action: 'tone-equalizer.lift', label: TE_PRESETS.lift.label },
        { action: 'tone-equalizer.recover', label: TE_PRESETS.recover.label },
        { heading: 'Exposure by brightness' },
        'b0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8', 'smoothing',
        { heading: 'Mask settings' },
        'detail',
        { param: 'radius', when: { detail: ['eigf', 'guided'] } },
        { param: 'feather', when: { detail: ['eigf', 'guided'] } },
        'maskExposure', 'maskContrast', 'quantize'
      ]
    },
    agent: {
      summary: 'Exposure per brightness band, like dodging and burning by zone. Nine gains in EV (b0 to b8) act on the parts of the picture whose smoothed brightness (the mask) is -8, -7, ... 0 EV; the gain multiplies R, G and B, so hue stays and, because the mask is smooth inside surfaces and follows edges, texture and local contrast stay too. Scene-linear: on a RAW or HDR layer it runs before the tone response of develop.basic.',
      tips: [
        'First run the action tone-equalizer.auto ("Fit mask to photo"): it sets maskExposure and maskContrast so the photo spreads over the bands (about -7 to -1 EV). Without it a bright photo sits in the top two bands and most sliders do nothing.',
        'Backlit portrait: fit the mask, then b1 +1.0, b2 +0.9, b3 +0.7, b4 +0.4, b5 +0.1 and leave b6 to b8 at 0; detail eigf, radius 2 to 3, feather 60 to 75 so the lift stops at the outline of the face and hair.',
        'Interior with bright windows: fit the mask, then b6 -0.5, b7 -0.9, b8 -1.2 for the windows and b1 to b3 +0.5 to +0.8 for the room (the action tone-equalizer.compress is a start); feather 70, radius 1.5 to 2.5 so window frames stay clean.',
        'Landscape with bright sky: b6 -0.4, b7 -0.7, b8 -0.9 and b2 to b4 +0.3 to +0.5; radius 3 to 5 gives a soft transition at the horizon, feather 50 to 65.',
        'Keep neighbouring bands close (differences under about 0.6 EV). Opposite strong values next to each other are flattened by a safeguard so tones never invert, but the area turns dull.',
        'Halos along edges: raise feather or lower radius. Texture looks flat: detail is set to none, or feather is so high that the mask follows the texture; lower feather.',
        'quantize 0.5 to 1 makes the mask piecewise flat, which helps keep contrast inside large even areas. detail none is an ordinary tone curve without the mask.'
      ],
      example: { type: 'tone-equalizer', p: { b1: 1, b2: 0.9, b3: 0.7, b4: 0.4, b5: 0.1, b7: -0.3, b8: -0.5, detail: 'eigf', radius: 2.5, feather: 65, maskExposure: 1.2, maskContrast: 1.3 } }
    }
  });

  FX.actions.register({
    id: 'tone-equalizer.auto', label: 'Fit mask to photo', needs: ['stats', 'image'],
    summary: 'Sets mask exposure and mask contrast so the darkest and brightest 5 % of the photo land near -7 and -1 EV of the mask.',
    run: function (ctx) {
      var L = ctx.stats && ctx.stats.percentiles && ctx.stats.percentiles.luma, q = L && typeof L.p5 === 'number' && typeof L.p95 === 'number' ? { p5: L.p5, p95: L.p95 } : null;
      if (!q && ctx.image) q = tePercentiles(ctx.image);
      if (!q) return { ok: false, message: 'The photo of this layer could not be measured.' };
      var fit = teFit(teEV(q.p5), teEV(q.p95));
      return teAnswer(ctx, fit, 'Mask fitted: exposure ' + (fit.maskExposure > 0 ? '+' : '') + fit.maskExposure + ' EV, contrast ' + fit.maskContrast + '.');
    }
  });
  Object.keys(TE_PRESETS).forEach(function (name) {
    var pr = TE_PRESETS[name];
    FX.actions.register({
      id: 'tone-equalizer.' + name, label: pr.label, summary: pr.label + ': sets the nine band gains of the tone equalizer. Fit the mask to the photo first.',
      run: function (ctx) { var patch = {}; TE_BANDS.forEach(function (k, i) { patch[k] = pr.b[i]; }); return teAnswer(ctx, patch, pr.message); }
    });
  });
  /* For tests and CPU references: the gain table (EV over mask EV -8 .. 0), the fit, the presets */
  FX.darkroom.toneEqualizer = {
    curve: teCurve, fit: teFit, ev: teEV, percentiles: tePercentiles, bands: TE_BANDS.slice(), pivot: TE_PIVOT,
    presets: Object.keys(TE_PRESETS).reduce(function (o, k) { o[k] = TE_PRESETS[k].b.slice(); return o; }, {})
  };
  /* ================================================================== tone-equalizer (end) */

  /* ================================================================== film-negative (begin) */
  /* Inverts a photographed or scanned film negative into a positive, by film density rather than by flipping values, as a darkroom
   * print does (the idea of darktable's "negadoctor": density above the film base, a density range, a print contrast; our own model
   * and code). Linear light in, scene-referred linear light out:
   *   transmittance  t_c = x_c / base_c                  base: the clear film edge (the orange mask of colour negative film)
   *   density        d_c = max(0, -log10 t_c) + bal_c    bal: per-channel density offsets, like an enlarger's colour filtration
   *   positive       y_c = 2^ev * 10^((d_c - dmax) * contrast / 0.6)
   *                  the densest part of the negative (dmax, the brightest light of the scene) prints at 1.0; 0.6 is the usual
   *                  gamma of colour negative film, so contrast 1 gives back the scene's own contrast.
   *   black          y = (y - k) / (1 - k), k = black / 100 (lifts or crushes the deepest shadows), then mono when asked.
   * The automatic set-up (action film-negative.auto) reads the photo: base from the brightest 0.3 % of each channel, dmax from the
   * densest 0.5 %, balance so each channel's median density matches green's (removes the cast the mask leaves). */
  var NEG_GLSL = [
    'uniform vec3 $base; uniform vec4 $k; uniform vec3 $bal; uniform vec2 $m;',
    /* $k: dmax, contrast / 0.6 * log2(10), exposure (EV), black; $m: mono, - */
    'vec3 $fx(vec3 c){ vec3 t = max(c, vec3(1e-6)) / max($base, vec3(1e-4)); vec3 d = max(-log2(t) * 0.30103, vec3(0.0)) + $bal;',
    '  vec3 y = exp2((d - $k.x) * $k.y + $k.z); y = ($k.w != 0.0) ? (y - vec3($k.w)) / (1.0 - $k.w) : y;',
    '  if ($m.x > 0.5) y = vec3(dot(y, vec3(0.2126, 0.7152, 0.0722)));',
    '  return y; }'
  ].join('\n');
  function negPlan(p, M) {
    var hex = M.parseColor ? M.parseColor(p.base) : null, base = hex ? [hex[0], hex[1], hex[2]].map(function (v) { return M.srgbToLinear(v > 1 ? v / 255 : v); }) : [0.7, 0.35, 0.18];
    return { base: base, k: [p.dmax, p.contrast / 0.6 * Math.LN10 / Math.LN2, p.exposure, p.black / 100], bal: [p.red / 200, p.green / 200, p.blue / 200], mono: p.mode === 'bw' ? 1 : 0 };
  }
  FX.register({
    id: 'film-negative', name: 'Film negative', group: 'colour', version: 1, space: 'linear',
    params: {
      mode: { type: 'choice', default: 'color', label: 'Film', options: [{ value: 'color', label: 'Colour negative' }, { value: 'bw', label: 'Black and white negative' }] },
      base: { type: 'color', default: '#d79a6c', label: 'Film base colour', help: 'The colour of the clear film between frames (the orange mask on colour film). Fit to photo sets it.' },
      dmax: { type: 'number', min: 0.2, max: 4, default: 1.6, step: 0.01, label: 'Density range', help: 'How dense the negative gets: the densest part becomes white.' },
      contrast: { type: 'number', min: 0.3, max: 3, default: 1, step: 0.01, label: 'Contrast', help: 'Print contrast. 1 gives back the scene\'s own contrast for colour negative film.' },
      exposure: { type: 'number', min: -4, max: 4, default: 0, step: 0.01, unit: 'ev', label: 'Print exposure' },
      black: { type: 'number', min: -20, max: 20, default: 0, step: 0.1, label: 'Black level' },
      red: { type: 'number', min: -100, max: 100, default: 0, step: 1, label: 'Red balance', help: 'Like a cyan or red filter in the enlarger: moves the colour of the whole print.' },
      green: { type: 'number', min: -100, max: 100, default: 0, step: 1, label: 'Green balance' },
      blue: { type: 'number', min: -100, max: 100, default: 0, step: 1, label: 'Blue balance' }
    },
    passes: function (g, p) {
      var q = negPlan(p, FX.math);
      g.color(NEG_GLSL, { base: q.base, k: q.k, bal: q.bal, m: [q.mono, 0] });
    },
    support: { needs: ['webgl2'], wants: ['webgl-float'], memoryMB: 40 },
    ui: { section: 'Colour', order: 90, controls: [{ action: 'film-negative.auto', label: 'Fit to photo' }, 'mode', 'base', 'dmax', 'contrast', 'exposure', 'black', { heading: 'Colour balance' }, 'red', 'green', 'blue'] },
    agent: {
      summary: 'Turns a photographed or scanned film negative (colour or black and white) into a positive by film density, like a darkroom print: film base colour, density range, print contrast and exposure, and red, green and blue balance like enlarger filtration. Run the action film-negative.auto first; it reads the photo and sets base, density range and balance.',
      tips: [
        'Colour negative shot with a camera on a light table: open the RAW, set develop.basic profile "none" and white balance "as-shot" (keep the light table neutral), add film-negative, then film-negative.auto.',
        'Crop the film holder out first, or leave a strip of clear film base in the frame: the automatic base reading uses the brightest part of the negative.',
        'A cast left after auto: move red, green or blue balance by 5 to 20 in the opposite direction; for skin tones check against a neutral grey in the scene.',
        'Flat-looking scans: contrast 1.2 to 1.5; harsh ones: 0.8. Print exposure moves everything brighter or darker in stops.',
        'Black and white negatives: mode bw; base is the clear film, usually close to neutral grey.'
      ],
      example: { type: 'film-negative', p: { mode: 'color', base: '#d89c6e', dmax: 1.7, contrast: 1.1, exposure: 0.2, red: 0, green: 4, blue: -6 } }
    }
  });
  /* Fit to photo: reads a reduced copy of the layer's picture (linear light), sets base, density range and balance. Pure: returns data. */
  function negFit(img, mode) {
    var M = FX.math, W = img.width || img.naturalWidth, H = img.height || img.naturalHeight; if (!W || !H) return null;
    var k = Math.min(1, 512 / Math.max(W, H)), w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h; var x = cv.getContext('2d'); x.drawImage(img, 0, 0, w, h);
    var px = x.getImageData(0, 0, w, h).data, n = w * h, ch = [new Float32Array(n), new Float32Array(n), new Float32Array(n)], i, c;
    var lut = new Float32Array(256); for (i = 0; i < 256; i++) lut[i] = M.srgbToLinear(i / 255);
    for (i = 0; i < n; i++) for (c = 0; c < 3; c++) ch[c][i] = lut[px[i * 4 + c]];
    function pct(a, q) { var s = Array.prototype.slice.call(a).sort(function (u, v) { return u - v; }); return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * s.length)))]; }
    var base = ch.map(function (a) { return Math.max(pct(a, 0.997), 1e-3); });
    var dens = ch.map(function (a, ci) { var d = new Float32Array(n); for (var j = 0; j < n; j++) d[j] = Math.max(0, -Math.log(Math.max(a[j], 1e-6) / base[ci]) / Math.LN10); return d; });
    var med = dens.map(function (d) { return pct(d, 0.5); }), bal = med.map(function (m) { return med[1] - m; });
    var dmax = Math.max.apply(null, dens.map(function (d, ci) { return pct(d, 0.995) + bal[ci]; }));
    if (!(dmax > 0.05)) return null;
    var hex = '#' + base.map(function (v) { var b = Math.round(255 * M.linearToSrgb(Math.min(1, v))); return (b < 16 ? '0' : '') + b.toString(16); }).join('');
    var p = { base: hex, dmax: Math.round(Math.min(4, Math.max(0.2, dmax)) * 100) / 100, red: 0, green: 0, blue: 0 };
    if (mode !== 'bw') { p.red = Math.round(Math.max(-100, Math.min(100, bal[0] * 200))); p.blue = Math.round(Math.max(-100, Math.min(100, bal[2] * 200))); }
    return p;
  }
  if (FX.actions) FX.actions.register({
    id: 'film-negative.auto', label: 'Fit to photo', needs: ['image'], summary: 'Reads the negative: film base colour, density range and colour balance.',
    run: function (ctx) {
      if (!ctx.image) return { ok: false, message: 'The photo is not ready yet. Try again in a moment.' };
      var p = negFit(ctx.image, ctx.p && ctx.p.mode);
      return p ? { p: p, message: 'Fitted to the negative. Fine-tune with the balance sliders.' } : { ok: false, message: 'This does not look like a negative: no film density found.' };
    }
  });
  FX.negative = { plan: function (p) { return negPlan(Object.assign(FX.defaults('film-negative'), p), FX.math); }, fit: negFit };
  /* ================================================================== film-negative (end) */

  /* ================================================================== hot-pixels (begin) */
  /* Removes hot and stuck pixels (single bright points from long exposures, high ISO or a warm sensor), as darktable's "hot pixels"
   * module does on the raw data; here after demosaicing, where one hot photosite has become a small bright blob of up to 3 x 3.
   * Per pixel and per channel: the ring of the 16 pixels at distance 2 gives the local maximum R and mean m. A value above
   * R * (1 + threshold) + 0.002 cannot belong to anything wider than the blob, so it moves to m by `strength`. Stars and fine
   * highlights wider than about 3 pixels are kept; raise the threshold if small stars fade. Linear light. */
  var HOT_GLSL = [
    'uniform vec2 u_h;',   /* threshold, strength */
    'vec4 fx(){ vec4 s0 = src(v_uv); float a = s0.a > 0.0 ? s0.a : 1.0; vec3 c = s0.rgb / a; vec3 mx = vec3(0.0), sum = vec3(0.0);',
    '  for (int i = -2; i <= 2; i++) { vec4 t1 = src(v_uv + docToUV(vec2(float(i), -2.0) / u_scale)), t2 = src(v_uv + docToUV(vec2(float(i), 2.0) / u_scale));',
    '    vec3 a1 = t1.rgb / max(t1.a, 1e-4), a2 = t2.rgb / max(t2.a, 1e-4); mx = max(mx, max(a1, a2)); sum += a1 + a2; }',
    '  for (int j = -1; j <= 1; j++) { vec4 t1 = src(v_uv + docToUV(vec2(-2.0, float(j)) / u_scale)), t2 = src(v_uv + docToUV(vec2(2.0, float(j)) / u_scale));',
    '    vec3 a1 = t1.rgb / max(t1.a, 1e-4), a2 = t2.rgb / max(t2.a, 1e-4); mx = max(mx, max(a1, a2)); sum += a1 + a2; }',
    '  vec3 m = sum / 16.0; vec3 hot = step(mx * (1.0 + u_h.x) + 0.002, c); c = mix(c, m, hot * u_h.y);',
    '  return vec4(c * s0.a, s0.a); }'
  ].join('\n');
  FX.register({
    id: 'hot-pixels', name: 'Hot pixels', group: 'detail', version: 1, space: 'linear',
    params: {
      strength: { type: 'number', min: 0, max: 100, default: 0, step: 1, unit: '%', label: 'Strength', help: 'How far a hot pixel moves to its surroundings. 100 replaces it.' },
      threshold: { type: 'number', min: 5, max: 300, default: 50, step: 1, unit: '%', label: 'Threshold', help: 'How much brighter than everything around it a point must be to count as a hot pixel. Raise it if small stars fade.' }
    },
    radius: function (p, sc) { return p.strength > 0 ? Math.ceil(2 * Math.max(1, sc)) + 1 : 0; },
    passes: function (g, p) {
      if (!(p.strength > 0)) return;
      return g.pass(HOT_GLSL, { u_h: [p.threshold / 100, p.strength / 100] });
    },
    support: { needs: ['webgl2'], wants: ['webgl-float'], memoryMB: 40 },
    ui: { section: 'Detail', order: 8, controls: ['strength', 'threshold'] },
    agent: {
      summary: 'Removes hot and stuck pixels: isolated bright points from long exposures, high ISO or a warm sensor, up to about 3 pixels wide after demosaicing. Bigger highlights and stars wider than that are kept.',
      tips: [
        'Long exposure at night or a warm camera: strength 100, threshold 50.',
        'Astro photos: threshold 120 to 200, so faint small stars are not taken for hot pixels; check at 100 % zoom.',
        'Pitfalls: on a photo shrunk well below its own size a hot pixel is already averaged away; apply on the full-size RAW layer.'
      ],
      example: { type: 'hot-pixels', p: { strength: 100, threshold: 50 } }
    }
  });
  /* ================================================================== hot-pixels (end) */
})(window);

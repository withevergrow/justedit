/* JustEdit: rich gradients (docs/FORMAT-DESIGN.md "Rich gradients"). Twenty gradient shapes (mesh, aurora, conic,
   liquid, grain, silk, holographic, glass orbs, dunes, arches, sunburst, rings, ribbons, glow edges, vignette frames,
   light leaks, clouds, metallic sheens, plus modern linear and radial), 100 curated palettes and 134 ready-made presets.
   A gradient is plain data ({ kind: "rich", type, colors, stops?, angle, spread, soft, grain, scale, seed, points? }, checked by
   LE.Scene.richOf in le-objects.js); this file only draws it. Colours mix in OKLab with their chroma kept, so midpoints
   never go muddy. Each shape is a colour field computed per pixel at a capped "field" resolution (cached, a small draft
   while something is being dragged), drawn scaled to the page, then film grain is laid over at the full output size.
   Loaded on demand by LE.gradBoot (le-objects.js) the first time a page or a fill uses one. No DOM needed for pixels(),
   so the same code renders contact sheets in Node. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.grad && LE.grad.version) return;
  var PI2 = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function sstep(a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
  function fract(x) { return x - Math.floor(x); }

  /* ---------------------------------------------------------------- Colour: sRGB <-> OKLab */
  var S2L = new Float32Array(256);
  for (var si = 0; si < 256; si++) { var sc0 = si / 255; S2L[si] = sc0 <= 0.04045 ? sc0 / 12.92 : Math.pow((sc0 + 0.055) / 1.055, 2.4); }
  var LN = 8192, L2S = new Float32Array(LN + 2);
  for (var li = 0; li <= LN + 1; li++) { var lv = Math.min(1, li / LN); L2S[li] = 255 * (lv <= 0.0031308 ? 12.92 * lv : 1.055 * Math.pow(lv, 1 / 2.4) - 0.055); }
  function lin2s(v) { if (v <= 0) return 0; if (v >= 1) return 255; var f = v * LN, i = f | 0; return L2S[i] + (L2S[i + 1] - L2S[i]) * (f - i); }
  var NAMED = { white: '#ffffff', black: '#000000', transparent: '#00000000' };
  var parseMemo = {};
  function parse(s) {
    s = String(s || '').trim().toLowerCase();
    if (parseMemo[s]) return parseMemo[s];
    var out = null, m;
    if (NAMED[s]) s = NAMED[s];
    if ((m = /^#([0-9a-f]{3,8})$/.exec(s))) {
      var h = m[1];
      if (h.length === 3 || h.length === 4) h = h.split('').map(function (x) { return x + x; }).join('');
      if (h.length === 6 || h.length === 8) out = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    } else if ((m = /^rgba?\(([^)]+)\)$/.exec(s))) {
      var p = m[1].split(/[\s,\/]+/).filter(Boolean).map(function (x) { return /%$/.test(x) ? parseFloat(x) * 2.55 : Number(x); });
      if (p.length >= 3) out = [p[0], p[1], p[2]].map(function (x) { return clamp(Math.round(x) || 0, 0, 255); });
    } else if (typeof document !== 'undefined') {
      try { var cx = parse.cx || (parse.cx = document.createElement('canvas').getContext('2d')); cx.fillStyle = '#000'; cx.fillStyle = s; var r = cx.fillStyle; if (/^#/.test(r)) out = parse(r); } catch (e) { out = null; }
    }
    return (parseMemo[s] = out || [127, 127, 127]);
  }
  function rgb2lab(r, g, b) {
    r = S2L[r | 0]; g = S2L[g | 0]; b = S2L[b | 0];
    var l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    var m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    var s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
  }
  function lab(c) { var p = parse(c); return rgb2lab(p[0], p[1], p[2]); }
  /* OKLab -> sRGB bytes, written at data[i..i+2]; d is the dither offset (-0.5..0.5). */
  function put(data, i, L, A, B, d) {
    var l = L + 0.3963377774 * A + 0.2158037573 * B, m = L - 0.1055613458 * A - 0.0638541728 * B, s = L - 0.0894841775 * A - 1.2914855480 * B;
    l = l * l * l; m = m * m * m; s = s * s * s;
    data[i] = lin2s(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) + d;
    data[i + 1] = lin2s(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) + d;
    data[i + 2] = lin2s(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s) + d;
    data[i + 3] = 255;
  }
  function hexOf(L, A, B) {
    var d = [0, 0, 0, 0];
    put(d, 0, L, A, B, 0);
    return '#' + [0, 1, 2].map(function (k) { return ('0' + Math.round(clamp(d[k], 0, 255)).toString(16)).slice(-2); }).join('');
  }
  function chroma(c) { return Math.sqrt(c[1] * c[1] + c[2] * c[2]); }
  /* OKLab mix that keeps chroma: the straight line between two colours dips towards grey; push it back out to the
     interpolated chroma (most of the way), so blue to orange stays vivid instead of passing through mud. */
  function mixLab(A, B, t, o) {
    var L = A[0] + (B[0] - A[0]) * t, a = A[1] + (B[1] - A[1]) * t, b = A[2] + (B[2] - A[2]) * t;
    var ca = chroma(A), cb = chroma(B), cl = ca + (cb - ca) * t, cm = Math.sqrt(a * a + b * b);
    /* Near-opposite hues (violet to gold): go round the hue circle (OKLCH, the short way) instead of through grey. */
    if (ca > 0.025 && cb > 0.025 && cm < cl * 0.92) {
      var ha = Math.atan2(A[2], A[1]), dh = Math.atan2(B[2], B[1]) - ha;
      if (dh > Math.PI) dh -= PI2; else if (dh < -Math.PI) dh += PI2;
      var h = ha + dh * t, w = clamp((0.92 - cm / cl) / 0.3, 0, 1);
      a += (cl * Math.cos(h) - a) * w; b += (cl * Math.sin(h) - b) * w;
      cm = Math.sqrt(a * a + b * b);
    }
    if (cm > 1e-4 && cl > cm) { var k = 1 + (cl / cm - 1) * 0.85; if (k > 4) k = 4; a *= k; b *= k; }
    o = o || [0, 0, 0]; o[0] = L; o[1] = a; o[2] = b;
    return o;
  }
  /* A palette as a smooth ramp (N samples): eased between stops (no Mach bands at a stop), mixed with chroma kept. */
  var RN = 512;
  function ramp(labs, cyclic, stops) {
    if (stops) { var m = labs.length; return rampAt(labs, cyclic ? stops.map(function (p) { return p * (m - 1) / m; }) : stops, cyclic); }
    var list = cyclic ? labs.concat([labs[0]]) : labs;
    var n = list.length, R = new Float32Array(RN * 3), o = [0, 0, 0];
    for (var i = 0; i < RN; i++) {
      var t = i / (RN - 1) * (n - 1), k = Math.min(n - 2, Math.floor(t)), f = t - k;
      f = f + (f * f * (3 - 2 * f) - f) * 0.55;
      if (n === 1) { o[0] = list[0][0]; o[1] = list[0][1]; o[2] = list[0][2]; } else mixLab(list[k], list[k + 1], f, o);
      R[i * 3] = o[0]; R[i * 3 + 1] = o[1]; R[i * 3 + 2] = o[2];
    }
    return R;
  }
  /* Colour stops (the optional `stops` of a gradient): one position (0..1) per colour, as in CSS. The ramp puts colour k
     at pos[k] with the same eased, chroma-kept mixing between neighbours. Open ramp: flat colour before the first stop
     and after the last. Cyclic ramp: the last stop blends back to the first across 1 to 0. ramp() scales the stops of a
     cyclic ramp by (n-1)/n, which is where evenly spaced colours already sit, so the wrap keeps its share of the circle
     and a stop that leaves its even place moves the picture smoothly, with no jump and no hard seam. */
  function rampAt(list, pos, cyclic) {
    var n = list.length, R = new Float32Array(RN * 3), o = [0, 0, 0];
    for (var i = 0; i < RN; i++) {
      var t = i / (RN - 1), k = -1, j;
      if (cyclic && t < pos[0]) t += 1;
      for (j = 0; j < n; j++) if (pos[j] <= t) k = j;
      if (k < 0) setC(o, list[0]);
      else if (k === n - 1 && !cyclic) setC(o, list[k]);
      else {
        var B = k === n - 1 ? list[0] : list[k + 1], span = (k === n - 1 ? pos[0] + 1 : pos[k + 1]) - pos[k], f = span > 1e-9 ? (t - pos[k]) / span : 0;
        f = f < 0 ? 0 : f > 1 ? 1 : f;
        f = f + (f * f * (3 - 2 * f) - f) * 0.55;
        mixLab(list[k], B, f, o);
      }
      R[i * 3] = o[0]; R[i * 3 + 1] = o[1]; R[i * 3 + 2] = o[2];
    }
    return R;
  }
  function r4(v) { return Math.round(v * 1e4) / 1e4; }
  function evenStops(n) { var o = []; for (var i = 0; i < n; i++) o.push(n > 1 ? r4(i / (n - 1)) : 0); return o; }
  /* Colours and their stops checked together: null when the stops are unusable (not one finite number per colour,
     fewer than two). Otherwise the colours in stop order with the stops clamped to 0..1 and rounded to 4 places;
     stops that are exactly even come back as null, so an evenly spaced gradient is stored and drawn as it always was. */
  function stopPairs(colors, stops) {
    var n = colors.length, P = [], i, even = true;
    if (!Array.isArray(stops) || n < 2 || stops.length !== n) return null;
    for (i = 0; i < n; i++) {
      if (typeof stops[i] !== 'number' || !isFinite(stops[i])) return null;
      P.push({ c: colors[i], p: r4(clamp(stops[i], 0, 1)), i: i });
    }
    P.sort(function (a, b) { return a.p - b.p || a.i - b.i; });
    for (i = 0; i < n; i++) if (Math.abs(P[i].p - i / (n - 1)) > 1.0001e-4) even = false;
    return { colors: P.map(function (q) { return q.c; }), stops: even ? null : P.map(function (q) { return q.p; }) };
  }
  /* Stops for a ramp made of some of the palette in another order (sorted by lightness, only the bright ones...): the
     positions of the colours it keeps, in rising order, so the spacing carries over by rank. */
  function stopsFor(K, list) {
    if (!K.stops) return null;
    var out = [];
    for (var i = 0; i < list.length; i++) { var j = K.labs.indexOf(list[i]); if (j < 0) return null; out.push(K.stops[j]); }
    return out.sort(function (a, b) { return a - b; });
  }
  /* There and back (conic): the colours out to the half turn at half their positions, then mirrored home. */
  function mirrorStops(items, p) {
    var L = [], Q = [], n = items.length, k;
    for (k = 0; k < n; k++) { L.push(items[k]); Q.push(p[k] / 2); }
    for (k = n - 1; k >= 0; k--) { if (k === n - 1 && p[k] >= 1) continue; L.push(items[k]); Q.push(1 - p[k] / 2); }
    return { list: L, pos: Q };
  }
  function samp(R, t, o) {
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    var f = t * (RN - 1), i = f | 0, j = i < RN - 1 ? i + 1 : i, w = f - i;
    i *= 3; j *= 3;
    o[0] = R[i] + (R[j] - R[i]) * w; o[1] = R[i + 1] + (R[j + 1] - R[i + 1]) * w; o[2] = R[i + 2] + (R[j + 2] - R[i + 2]) * w;
    return o;
  }
  function mixTo(o, c, t) { if (t <= 0) return; if (t > 1) t = 1; o[0] += (c[0] - o[0]) * t; o[1] += (c[1] - o[1]) * t; o[2] += (c[2] - o[2]) * t; }
  function setC(o, c) { o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; }
  function sat(o, k) { o[1] *= k; o[2] *= k; }
  var WHITE = [1, 0, 0];

  /* ---------------------------------------------------------------- Seeded noise */
  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  var G2 = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
  var F2 = 0.5 * (Math.sqrt(3) - 1), Gk = (3 - Math.sqrt(3)) / 6;
  function noise(seed) {
    var r = rng(seed * 7919 + 13), p = new Uint8Array(256), perm = new Uint8Array(512), i;
    for (i = 0; i < 256; i++) p[i] = i;
    for (i = 255; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = p[i]; p[i] = p[j]; p[j] = t; }
    for (i = 0; i < 512; i++) perm[i] = p[i & 255];
    function n2(x, y) {
      var s = (x + y) * F2, i0 = Math.floor(x + s), j0 = Math.floor(y + s), t = (i0 + j0) * Gk;
      var x0 = x - i0 + t, y0 = y - j0 + t, i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
      var x1 = x0 - i1 + Gk, y1 = y0 - j1 + Gk, x2 = x0 - 1 + 2 * Gk, y2 = y0 - 1 + 2 * Gk;
      var ii = i0 & 255, jj = j0 & 255, n = 0, g, tt;
      tt = 0.5 - x0 * x0 - y0 * y0; if (tt > 0) { g = G2[perm[ii + perm[jj]] & 7]; tt *= tt; n += tt * tt * (g[0] * x0 + g[1] * y0); }
      tt = 0.5 - x1 * x1 - y1 * y1; if (tt > 0) { g = G2[perm[ii + i1 + perm[jj + j1]] & 7]; tt *= tt; n += tt * tt * (g[0] * x1 + g[1] * y1); }
      tt = 0.5 - x2 * x2 - y2 * y2; if (tt > 0) { g = G2[perm[ii + 1 + perm[jj + 1]] & 7]; tt *= tt; n += tt * tt * (g[0] * x2 + g[1] * y2); }
      return 70 * n;
    }
    function fbm(x, y, oct) {
      var a = 0.5, f = 1, s = 0, w = 0;
      for (var k = 0; k < oct; k++) { s += a * n2(x * f + k * 17.3, y * f - k * 9.1); w += a; a *= 0.5; f *= 2.03; }
      return s / w;
    }
    return { n2: n2, fbm: fbm };
  }

  /* ---------------------------------------------------------------- The shapes */
  /* Each type: id, name, family, whether its edges are crisp (rendered at a higher field resolution for export),
     its defaults, and what its controls mean (labels shown in the editor; null hides a control). */
  var TYPES = [
    ['mesh', 'Mesh', 'Soft blends', 0, { spread: 0.45, soft: 0.45, grain: 0.05 }, { spread: 'Flow', soft: 'Blend', scale: 'Ripple', angle: 'Rotation' }],
    ['aurora', 'Aurora', 'Light', 0, { spread: 0.6, soft: 0.5, grain: 0.06 }, { spread: 'Shimmer', soft: 'Glow', scale: 'Waves', angle: 'Tilt' }],
    ['conic', 'Conic sweep', 'Geometric', 0, { spread: 0.45, soft: 0.45, grain: 0.04 }, { spread: 'Swirl', soft: 'Centre blend', scale: null, angle: 'Rotation' }],
    ['liquid', 'Liquid', 'Soft blends', 1, { spread: 0.35, soft: 0.3, grain: 0.04 }, { spread: 'Wobble', soft: 'Melt', scale: 'Blob size', angle: 'Light' }],
    ['grainy', 'Grain', 'Texture', 0, { angle: 150, spread: 0.5, soft: 0.6, grain: 0.42 }, { spread: 'Flow', soft: 'Haze', scale: 'Blob size', angle: 'Direction' }],
    ['silk', 'Silk', 'Luxe', 0, { angle: 24, spread: 0.5, soft: 0.45, grain: 0.03 }, { spread: 'Ripple', soft: 'Sheen', scale: 'Folds', angle: 'Direction' }],
    ['holo', 'Holographic', 'Luxe', 0, { angle: 35, spread: 0.5, soft: 0.5, grain: 0.06 }, { spread: 'Swirl', soft: 'Pearl', scale: 'Bands', angle: 'Direction' }],
    ['orbs', 'Glass orbs', 'Light', 1, { spread: 0.5, soft: 0.45, grain: 0.04 }, { spread: 'Spotlight', soft: 'Glass', scale: 'Orb size', angle: 'Light' }],
    ['dunes', 'Waves & dunes', 'Scenic', 1, { spread: 0.5, soft: 0.25, grain: 0.05 }, { spread: 'Height', soft: 'Mist', scale: 'Waves', angle: 'Tilt' }],
    ['arch', 'Arches', 'Scenic', 1, { spread: 0.5, soft: 0.35, grain: 0.05 }, { spread: 'Gap', soft: 'Shadow', scale: 'Size', angle: 'Rotation' }],
    ['sunburst', 'Sunburst', 'Geometric', 0, { spread: 0.45, soft: 0.5, grain: 0.04 }, { spread: 'Glow', soft: 'Ray edge', scale: 'Rays', angle: 'Rotation' }],
    ['rings', 'Rings & halos', 'Geometric', 1, { spread: 0.6, soft: 0.4, grain: 0.04 }, { spread: 'Offset', soft: 'Ring edge', scale: 'Rings', angle: 'Direction' }],
    ['ribbons', 'Ribbons', 'Luxe', 1, { angle: 348, spread: 0.5, soft: 0.4, grain: 0.04 }, { spread: 'Spacing', soft: 'Shadow', scale: 'Twists', angle: 'Rotation' }],
    ['glow', 'Glow edge', 'Light', 1, { spread: 0.35, soft: 0.5, grain: 0.05 }, { spread: 'Inset', soft: 'Glow', scale: null, angle: 'Colour turn' }],
    ['vignette', 'Vignette frame', 'Light', 0, { spread: 0.45, soft: 0.5, grain: 0.06 }, { spread: 'Squareness', soft: 'Falloff', scale: null, angle: 'Offset' }],
    ['leak', 'Light leak', 'Texture', 0, { spread: 0.5, soft: 0.55, grain: 0.22 }, { spread: 'Reach', soft: 'Spread', scale: null, angle: 'Turn' }],
    ['clouds', 'Clouds & fog', 'Scenic', 0, { spread: 0.45, soft: 0.5, grain: 0.05 }, { spread: 'Cover', soft: 'Softness', scale: 'Cloud size', angle: 'Turn' }],
    ['metal', 'Metallic sheen', 'Luxe', 0, { angle: 18, spread: 0.45, soft: 0.45, grain: 0.07 }, { spread: 'Brushing', soft: 'Polish', scale: 'Bands', angle: 'Direction' }],
    ['linear', 'Smooth linear', 'Classic', 0, { angle: 120, spread: 0.15, soft: 0.5, grain: 0.04 }, { spread: 'Wave', soft: 'Softness', scale: 'Wave size', angle: 'Angle' }],
    ['radial', 'Soft radial', 'Classic', 0, { angle: 270, spread: 0.35, soft: 0.5, grain: 0.04 }, { spread: 'Offset', soft: 'Falloff', scale: 'Wave size', angle: 'Direction' }]
  ].map(function (t) {
    return { id: t[0], name: t[1], family: t[2], crisp: !!t[3], defaults: Object.assign({ angle: 0, spread: 0.5, soft: 0.5, grain: 0.05, scale: 1 }, t[4]), labels: Object.assign({ angle: 'Angle', spread: 'Spread', soft: 'Softness', grain: 'Grain', scale: 'Scale' }, t[5]) };
  });
  /* Gradient Studio (round 3): four more shapes for the grainy looks (blurred blobs, liquid swirl, chroma stripes, glow on
     dark). They are not in TYPES (the classic gallery's twenty folds); every type is in TYPE. */
  var MORE_TYPES = [
    ['blobs', 'Blobs', 'Studio', 0, { spread: 0.5, soft: 0.7, grain: 0.32, warp: 0.35 }, { spread: 'Spread', soft: 'Blur', scale: 'Blob size', angle: 'Rotation' }],
    ['swirl', 'Swirl', 'Studio', 0, { angle: 30, spread: 0.55, soft: 0.45, grain: 0.3 }, { spread: 'Swirl', soft: 'Softness', scale: 'Bands', angle: 'Direction' }],
    ['stripes', 'Stripes', 'Studio', 0, { angle: 75, spread: 0.5, soft: 0.35, grain: 0.3, warp: 0.25 }, { spread: 'Bend', soft: 'Blend', scale: 'Stripes', angle: 'Direction' }],
    ['spot', 'Glow', 'Studio', 0, { angle: 35, spread: 0.5, soft: 0.5, grain: 0.36, vignette: 0.3 }, { spread: 'Glow size', soft: 'Falloff', scale: 'Reach', angle: 'Direction' }]
  ].map(function (t) {
    return { id: t[0], name: t[1], family: t[2], crisp: !!t[3], defaults: Object.assign({ angle: 0, spread: 0.5, soft: 0.5, grain: 0.3, scale: 1, warp: 0, vignette: 0 }, t[4]), labels: Object.assign({ angle: 'Angle', spread: 'Spread', soft: 'Softness', grain: 'Grain', scale: 'Scale' }, t[5]) };
  });
  var TYPE = {};
  TYPES.concat(MORE_TYPES).forEach(function (t) { if (t.defaults.warp == null) t.defaults.warp = 0; if (t.defaults.vignette == null) t.defaults.vignette = 0; TYPE[t.id] = t; });
  /* The studio's nine shapes, in the order the editor shows them. */
  var STUDIO_TYPES = ['mesh', 'blobs', 'aurora', 'swirl', 'stripes', 'spot', 'linear', 'radial', 'conic'];

  /* Context shared by the field functions: palette ramps, noise, the controls. */
  function context(spec, fw, fh) {
    var colors = (spec.colors || []).slice(0, 9);
    if (colors.length < 2) colors = colors.length ? [colors[0], colors[0]] : ['#7457F0', '#E0668E'];
    var labs = colors.map(lab), st = Array.isArray(spec.stops) && spec.stops.length === labs.length ? spec.stops : null;
    var sorted = labs.slice().sort(function (a, b) { return a[0] - b[0]; });
    var byC = labs.slice().sort(function (a, b) { return chroma(b) - chroma(a); });
    var meanL = labs.reduce(function (s, c) { return s + c[0]; }, 0) / labs.length;
    var seed = clamp(Math.round(num(spec.seed, 1)), 1, 999999);
    var ang = num(spec.angle, 0) * Math.PI / 180;
    var ax = Math.sqrt(fw / fh), ay = Math.sqrt(fh / fw);
    var K = {
      fw: fw, fh: fh, ax: ax, ay: ay, FS: Math.sqrt(fw * fh), labs: labs, sorted: sorted, byC: byC, meanL: meanL,
      sp: clamp(num(spec.spread, 0.5), 0, 1), so: clamp(num(spec.soft, 0.5), 0, 1), sc: clamp(num(spec.scale, 1), 0.25, 4),
      seed: seed, ang: ang, ca: Math.cos(ang), sa: Math.sin(ang), rnd: rng(seed * 2654435761 + 97), nz: noise(seed),
      R: ramp(labs, false, st), RS: null, RC: ramp(labs, true, st), points: spec.points, stops: st
    };
    K.RS = ramp(sorted, false, stopsFor(K, sorted));
    K.aa = 1.25 / K.FS;
    K.ext = 0.5 * (ax * Math.abs(K.ca) + ay * Math.abs(K.sa));
    K.rmax = 0.5 * Math.sqrt(ax * ax + ay * ay);
    K.dark = meanL < 0.62;
    return K;
  }
  function lighter(c, d) { return [Math.min(1, c[0] + d), c[1], c[2]]; }
  function darker(c, k) { return [c[0] * k, c[1] * (0.6 + 0.4 * k), c[2] * (0.6 + 0.4 * k)]; }

  var FIELDS = {};
  FIELDS.linear = function (K) {
    var R = K.R, nz = K.nz, k = 1 + (0.5 - K.so) * 0.9, wf = 1.4 * K.sc, wa = K.sp * 0.12;
    return function (X, Y, u, v, o) {
      var t = 0.5 + (X * K.ca + Y * K.sa) / (2 * K.ext);
      if (wa) t += wa * nz.fbm(X * wf + 3.1, Y * wf - 1.7, 2);
      samp(R, 0.5 + (t - 0.5) * k, o);
    };
  };
  FIELDS.radial = function (K) {
    /* With colour stops the colours keep their own order, the first at the centre (as CSS draws it); without, lightest at the centre. */
    var R = K.stops ? K.R : K.RS, inv = !K.stops, q = 0, nz = K.nz, cx = K.ca * 0.36 * K.sp * K.ax, cy = K.sa * 0.36 * K.sp * K.ay;
    var rm = 0; [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { rm = Math.max(rm, Math.hypot(q[0] * K.ax / 2 - cx, q[1] * K.ay / 2 - cy)); });
    var pw = 0.55 + 0.9 * K.so, wf = 1.6 * K.sc;
    return function (X, Y, u, v, o) {
      var r = Math.hypot(X - cx, Y - cy) / rm;
      r += 0.03 * nz.fbm(X * wf, Y * wf, 2);
      q = Math.pow(clamp(r, 0, 1), pw);
      samp(R, inv ? 1 - q : q, o);
    };
  };
  /* Mesh: 4–9 colour points blended by inverse distance (chroma kept), the space gently warped so it flows. */
  function meshPoints(K) {
    var pts = Array.isArray(K.points) && K.points.length >= 2 ? K.points : autoPoints(K.labs.length, K.seed);
    return pts.slice(0, MAXPTS).map(function (p, i) { return { x: (num(p.x, 0.5) - 0.5) * K.ax, y: (num(p.y, 0.5) - 0.5) * K.ay, c: p.color ? lab(p.color) : K.labs[i % K.labs.length] }; });
  }
  var MAXPTS = 12;
  function autoPoints(n, seed) {
    var r = rng(seed * 31 + 7), out = [], m = Math.max(4, Math.min(MAXPTS, n));
    var base = [[0.14, 0.16], [0.86, 0.2], [0.82, 0.84], [0.16, 0.82], [0.52, 0.48], [0.5, 0.08], [0.94, 0.52], [0.48, 0.94], [0.06, 0.5], [0.3, 0.34], [0.7, 0.66], [0.32, 0.68]];
    for (var i = 0; i < m; i++) out.push({ x: clamp(base[i][0] + (r() - 0.5) * 0.22, 0.02, 0.98), y: clamp(base[i][1] + (r() - 0.5) * 0.22, 0.02, 0.98) });
    return out;
  }
  FIELDS.mesh = function (K) {
    var P = meshPoints(K), n = P.length, nz = K.nz, pw = 1.2 + (1 - K.so) * 1.1, eps = 0.008 + 0.035 * K.so, wa = 0.05 + K.sp * 0.14, wf = 0.75 * K.sc;
    var px = new Float32Array(n), py = new Float32Array(n), pl = new Float32Array(n), pa = new Float32Array(n), pb = new Float32Array(n), pc = new Float32Array(n);
    /* Each point's reach is an ellipse stretched along the flow (the angle, a little different per point), so colours
       lie in long sweeps rather than round spots. */
    var cs = new Float32Array(n), sn = new Float32Array(n), st = 1.35 + 0.9 * K.sp, flow = K.ang + 0.6;
    P.forEach(function (p, i) {
      px[i] = p.x; py[i] = p.y; pl[i] = p.c[0]; pa[i] = p.c[1]; pb[i] = p.c[2]; pc[i] = chroma(p.c);
      var th = flow + (K.rnd() - 0.5) * 0.9; cs[i] = Math.cos(th); sn[i] = Math.sin(th);
    });
    return function (X, Y, u, v, o) {
      var qx = X + wa * nz.n2(X * wf + 11.3, Y * wf + 3.7), qy = Y + wa * nz.n2(X * wf - 7.1, Y * wf + 9.2);
      var sw = 0, L = 0, A = 0, B = 0, C = 0;
      for (var k = 0; k < n; k++) {
        var ex = qx - px[k], ey = qy - py[k], du = (ex * cs[k] + ey * sn[k]) / st, dv = (-ex * sn[k] + ey * cs[k]) * st;
        var w = Math.exp(-pw * Math.log(du * du + dv * dv + eps));
        sw += w; L += w * pl[k]; A += w * pa[k]; B += w * pb[k]; C += w * pc[k];
      }
      L /= sw; A /= sw; B /= sw; C /= sw;
      var cm = Math.sqrt(A * A + B * B);
      if (cm > 1e-4 && C > cm) { var f = 1 + (C / cm - 1) * 0.8; if (f > 3) f = 3; A *= f; B *= f; }
      o[0] = L; o[1] = A; o[2] = B;
    };
  };
  /* Aurora: curtains of light over the darkest colour, sharp at the bottom, fading upwards, with vertical shimmer. */
  FIELDS.aurora = function (K) {
    var base = K.dark ? K.sorted[0] : K.sorted[K.sorted.length - 1];
    var lights = K.byC.filter(function (c) { return c !== base; });
    if (!lights.length) lights = [K.labs[0]];
    var nk = Math.max(2, Math.min(3, lights.length)), nz = K.nz, top = darker(base, 0.72), low = [0, 0, 0];
    mixLab(base, lights[0], 0.16, low);
    var ph = K.rnd() * 6, cc = [0, 0, 0], amb = lights[0];
    return function (X, Y, u, v, o) {
      mixLab(top, low, sstep(-0.1, 1.1, v), o);
      var Xr = X * K.ca + Y * K.sa, Yr = -X * K.sa + Y * K.ca;
      var ae = (Yr + 0.02) / 0.5; mixTo(o, amb, 0.16 * Math.exp(-ae * ae));
      for (var k = 0; k < nk; k++) {
        var off = (k - (nk - 1) / 2) * 0.12 * (0.55 + K.sp);
        var yc = -0.07 * K.ay + off + 0.12 * nz.fbm(Xr * 0.7 * K.sc + k * 4.1 + ph, k * 2.7, 2) + 0.035 * Math.sin(Xr * 2.1 * K.sc + k * 1.9 + ph);
        var d = Yr - yc, I;
        if (d < 0) { var e = d / (0.21 + 0.25 * K.so); I = Math.exp(-e * e); } else { var e2 = d / (0.05 + 0.07 * K.so); I = Math.exp(-e2 * e2); }
        if (I < 0.003) continue;
        var st = 0.5 + 0.5 * nz.n2(Xr * 13 * K.sc + k * 7.7, Yr * 0.35 + k * 3);
        I *= 1 - (0.08 + 0.22 * K.sp) * (1 - st);
        I *= 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(Xr * 1.5 * K.sc + k * 2.3 + ph));
        mixLab(lights[k % lights.length], lights[(k + 1) % lights.length], 0.5 + 0.5 * Math.sin(Xr * 1.2 + k + ph), cc);
        mixTo(o, cc, I * 0.9);
        o[0] += I * Math.exp(-d * d / 0.0015) * 0.1;
      }
    };
  };
  FIELDS.conic = function (K) {
    var r0 = K.rnd(), cx = Math.cos(r0 * PI2) * 0.12 * K.ax, cy = Math.sin(r0 * PI2) * 0.12 * K.ay;
    var swirl = (K.sp - 0.3) * 2.6, mid = [0, 0, 0], cb = 0.02 + 0.16 * K.so, ms = K.stops && mirrorStops(K.labs, K.stops), tmp = [0, 0, 0];
    var RC = ms ? rampAt(ms.list, ms.pos, true) : ramp(K.labs.concat(K.labs.slice(1, -1).reverse()), true);
    var acc = [0, 0, 0]; for (var i = 0; i < 16; i++) { samp(RC, i / 16, tmp); acc[0] += tmp[0] / 16; acc[1] += tmp[1] / 16; acc[2] += tmp[2] / 16; }
    setC(mid, acc); mid[0] = Math.min(1, mid[0] + 0.06);
    return function (X, Y, u, v, o) {
      var dx = X - cx, dy = Y - cy, r = Math.sqrt(dx * dx + dy * dy);
      var th = Math.atan2(dy, dx) - K.ang + swirl * r * 3;
      samp(RC, fract(th / PI2), o);
      var m = sstep(0, cb, r);
      if (m < 1) { mixTo(o, mid, 1 - m); }
      o[0] *= 1 - 0.09 * Math.min(1, r * 1.3) * (1 - K.so * 0.5);
    };
  };
  /* Liquid: lava-lamp metaballs with a glossy highlight and a soft glow on the ground. */
  FIELDS.liquid = function (K) {
    var light = !K.dark, g0 = light ? K.sorted[K.sorted.length - 1] : K.sorted[0], g1 = light ? K.sorted[K.sorted.length - 2] : K.sorted[1];
    var cols = K.byC.filter(function (c) { return Math.abs(c[0] - g0[0]) > 0.2; });
    if (cols.length < 2) cols = K.byC.filter(function (c) { return c !== g0; });
    var nb = 5, bx = [], by = [], br = [], bl = [], bc = [];
    for (var i = 0; i < nb; i++) {
      bx.push((0.12 + 0.76 * K.rnd() - 0.5) * K.ax); by.push((0.12 + 0.76 * K.rnd() - 0.5) * K.ay);
      var r = (0.1 + 0.11 * K.rnd()) * K.sc; br.push(r * r); bl.push(cols[i % cols.length]); bc.push(chroma(cols[i % cols.length]));
    }
    var lx = -0.5 * K.ca + 0.5 * K.sa, ly = -0.5 * K.sa - 0.5 * K.ca, lz = 0.7, ln = Math.hypot(lx, ly, lz); lx /= ln; ly /= ln; lz /= ln;
    var hx = lx, hy = ly, hz = lz + 1, hn = Math.hypot(hx, hy, hz); hx /= hn; hy /= hn; hz /= hn;
    var nz = K.nz, wq = K.sp * 0.08, e = 0.03 + K.so * 0.4, body = [0, 0, 0], bg = [0, 0, 0], dk = [0, 0, 0], steep = 0.05;
    return function (X, Y, u, v, o) {
      var qx = X + wq * nz.n2(X * 2.1 + 1.7, Y * 2.1), qy = Y + wq * nz.n2(X * 2.1 - 4.1, Y * 2.1 + 2.2);
      var F = 0, W = 0, gx = 0, gy = 0, L = 0, A = 0, B = 0, C = 0;
      for (var k = 0; k < nb; k++) {
        var dx = qx - bx[k], dy = qy - by[k], d2 = dx * dx + dy * dy + 1e-6, f = br[k] / d2;
        F += f; gx -= 2 * f * dx / d2; gy -= 2 * f * dy / d2;
        var f2 = f * f / br[k]; W += f2;
        L += f2 * bl[k][0]; A += f2 * bl[k][1]; B += f2 * bl[k][2]; C += f2 * bc[k];
      }
      L /= W; A /= W; B /= W; C /= W;
      var cm = Math.sqrt(A * A + B * B); if (cm > 1e-4 && C > cm) { var q = 1 + (C / cm - 1) * 0.8; A *= q; B *= q; }
      body[0] = L; body[1] = A; body[2] = B;
      mixLab(g1, g0, sstep(-0.2, 1.1, v), bg);
      mixTo(bg, body, sstep(0.2, 1, F) * 0.28);
      /* A dome over the blobs: height 1 - 1/F; its slope lights the surface. */
      var k2 = steep / (F * F), nx = -gx * k2, ny = -gy * k2, nn = Math.sqrt(nx * nx + ny * ny + 1);
      nx /= nn; ny /= nn; var nzz = 1 / nn;
      var df = Math.max(0, nx * lx + ny * ly + nzz * lz);
      dk[0] = body[0] * 0.55; dk[1] = body[1] * 0.85; dk[2] = body[2] * 0.85;
      mixLab(dk, body, Math.min(1, 0.25 + df * 0.95), o);
      o[0] += 0.04;
      mixTo(o, lighter(body, 0.2), Math.pow(1 - nzz, 2) * 0.35);
      var sp = Math.max(0, nx * hx + ny * hy + nzz * hz);
      mixTo(o, WHITE, Math.pow(sp, 36) * 0.7);
      var m = sstep(1 - e, 1 + e * 0.5, F);
      setC(body, o); setC(o, bg); mixTo(o, body, m);
    };
  };
  FIELDS.grainy = function (K) {
    var R = K.R, nz = K.nz, n = 3, bx = [], by = [], bc = [];
    var cols = K.byC;
    for (var i = 0; i < n; i++) { bx.push((0.12 + 0.76 * K.rnd() - 0.5) * K.ax); by.push((0.12 + 0.76 * K.rnd() - 0.5) * K.ay); bc.push(cols[i % cols.length]); }
    var s2 = Math.pow((0.24 + 0.26 * K.so) / K.sc, 2), wa = K.sp * 0.12;
    return function (X, Y, u, v, o) {
      var qx = X + wa * nz.fbm(X * 1.5, Y * 1.5 + 4, 2), qy = Y + wa * nz.fbm(X * 1.5 + 7, Y * 1.5, 2);
      samp(R, 0.5 + (qx * K.ca + qy * K.sa) / (2 * K.ext), o);
      for (var k = 0; k < n; k++) { var dx = qx - bx[k], dy = qy - by[k]; mixTo(o, bc[k], 0.85 * Math.exp(-(dx * dx + dy * dy) / s2)); }
    };
  };
  /* Silk: satin folds. Valleys take the deep colours, ridges the light ones, with a narrow sheen on each crest. */
  FIELDS.silk = function (K) {
    var RS = K.RS, nz = K.nz, amp = 0.25 + 1.1 * K.sp, ex = 5 + (1 - K.so) * 26, p1 = K.rnd() * 6, p2 = K.rnd() * 6, k = 10 * K.sc;
    return function (X, Y, u, v, o) {
      var Xr = X * K.ca + Y * K.sa, Yr = -X * K.sa + Y * K.ca;
      /* Folds fan out and bend: their spacing changes along the cloth, a slow warp drapes them. */
      var w = nz.fbm(Xr * 0.45 + 2.3, Yr * 0.45 - 4.1, 2) * amp;
      var ph = Yr * k * (1 + 0.32 * Math.sin(Xr * 0.9 + p1)) + 1.3 * Math.sin(Xr * 1.25 * K.sc + p1) + 0.55 * Math.sin(Xr * 2.7 * K.sc + p2 + Yr * 1.4) + w * 2.2;
      var s = 0.5 + 0.5 * Math.sin(ph);
      /* Light falls off across the cloth, so the folds are not all equally lit. */
      var lit = 0.72 + 0.28 * Math.sin(Xr * 0.8 + Yr * 0.6 + p2);
      samp(RS, 0.06 + 0.84 * Math.pow(s, 1.9) * lit, o);
      var spc = Math.pow(s, ex) * lit;
      o[0] += 0.1 * spc;
      mixTo(o, WHITE, spc * 0.1);
      var c2 = 0.5 + 0.5 * Math.cos(ph);
      o[0] -= 0.04 * Math.pow(1 - s, 3) * c2;
    };
  };
  /* Holographic foil: an iridescent sweep through the palette, pearly, with soft creases catching the light. */
  FIELDS.holo = function (K) {
    var bright = K.labs.filter(function (c) { return c[0] > 0.45; });
    var RC = bright.length >= 2 ? ramp(bright, true, stopsFor(K, bright)) : K.RC, nz = K.nz, pearl = 0.14 + 0.26 * K.so, sw = 0.25 + 0.6 * K.sp, f = 0.85 * K.sc;
    return function (X, Y, u, v, o) {
      var Xr = X * K.ca + Y * K.sa, Yr = -X * K.sa + Y * K.ca;
      var wx = nz.fbm(X * f + 5, Y * f - 2, 2), wy = nz.fbm(X * f - 3, Y * f + 7, 2);
      var t = 0.6 * Xr + 0.22 * Yr + sw * wx + 0.15 * wy;
      samp(RC, fract(t * 1.05 + 0.5), o);
      o[0] += (0.96 - o[0]) * pearl; sat(o, 0.95);
      var h = Math.pow(0.5 + 0.5 * Math.cos((wx - wy) * 7 + Xr * 2.6), 9);
      mixTo(o, WHITE, 0.26 * h);
    };
  };
  /* Glass orbs: spheres lit from one side with a rim and a hot highlight, soft shadows, a spotlight from above. */
  FIELDS.orbs = function (K) {
    var light = !K.dark, base = light ? K.sorted[K.sorted.length - 1] : K.sorted[0], base2 = light ? K.sorted[K.sorted.length - 2] : K.sorted[1];
    var cols = K.byC.filter(function (c) { return c !== base; });
    var LAYOUTS = [[[0.4, 0.5, 0.27], [0.74, 0.3, 0.15], [0.7, 0.76, 0.1]], [[0.6, 0.47, 0.26], [0.26, 0.7, 0.15], [0.28, 0.26, 0.08]], [[0.5, 0.56, 0.29], [0.18, 0.24, 0.11], [0.84, 0.8, 0.13]]];
    var spec = LAYOUTS[K.seed % 3];
    var O = spec.map(function (s, i) {
      return { x: (s[0] + (K.rnd() - 0.5) * 0.08 - 0.5) * K.ax, y: (s[1] + (K.rnd() - 0.5) * 0.08 - 0.5) * K.ay, r: s[2] * K.sc, c: cols[i % cols.length] };
    });
    var lx = -0.55 * K.ca + 0.55 * K.sa, ly = -0.55 * K.sa - 0.55 * K.ca, lz = 0.63, ln = Math.hypot(lx, ly, lz); lx /= ln; ly /= ln; lz /= ln;
    var hx = lx, hy = ly, hz = lz + 1, hn = Math.hypot(hx, hy, hz); hx /= hn; hy /= hn; hz /= hn;
    var sx = (K.rnd() - 0.5) * 0.3 * K.ax, glass = 0.55 + 0.35 * (1 - K.so), spot = K.sorted[K.sorted.length - 1];
    var body = [0, 0, 0], dk = O.map(function (b) { return darker(b.c, 0.42); }), lt = O.map(function (b) { return lighter(b.c, 0.22); });
    return function (X, Y, u, v, o) {
      mixLab(base, base2, sstep(-0.3, 1.3, v) * 0.7, o);
      var yy = Y + 0.5 * K.ay, cw = 0.1 + 0.5 * yy * (0.4 + K.sp), sd = (X - sx - yy * 0.18) / cw;
      mixTo(o, spot, Math.exp(-sd * sd) * Math.pow(Math.max(0, 1 - v), 0.8) * (0.12 + 0.3 * K.sp));
      for (var k = 0; k < O.length; k++) {
        var b = O[k], ex = (X - b.x) / (b.r * 1.15), ey = (Y - (b.y + b.r * 0.98)) / (b.r * 0.26);
        o[0] -= 0.13 * Math.exp(-(ex * ex + ey * ey)) * o[0];
      }
      for (var j = 0; j < O.length; j++) {
        var q = O[j], dx = X - q.x, dy = Y - q.y, d = Math.sqrt(dx * dx + dy * dy) / q.r, ea = K.aa / q.r;
        if (d > 1 + ea) continue;
        var a = sstep(1 + ea, 1 - ea, d), z = Math.sqrt(Math.max(0, 1 - d * d)), nx = dx / q.r, ny = dy / q.r;
        var df = Math.max(0, nx * lx + ny * ly + z * lz);
        mixLab(dk[j], q.c, Math.min(1, df * 1.15), body);
        var behind = [o[0], o[1], o[2]];
        mixTo(body, behind, (1 - glass) * (0.4 + 0.6 * z));
        var rim = Math.pow(1 - z, 2.4);
        mixTo(body, lt[j], rim * 0.6);
        var sh = Math.max(0, nx * hx + ny * hy + z * hz);
        mixTo(body, WHITE, Math.pow(sh, 70) * 0.92 + Math.pow(sh, 9) * 0.12);
        mixTo(o, body, a);
      }
    };
  };
  /* Waves & dunes: layered horizons, misty at the back, deeper at the front, a rim of light on every crest. */
  FIELDS.dunes = function (K) {
    var RS = K.RS, nz = K.nz, NL = 5, ph = K.rnd() * 6, aaw = K.aa + K.so * 0.02, col = [0, 0, 0], sky0 = [0, 0, 0], sky1 = [0, 0, 0];
    var amp = 0.035 + 0.08 * K.sp;
    samp(RS, 0.72, sky0); samp(RS, 1, sky1);
    var LC = []; for (var i = 0; i < NL; i++) { var c = [0, 0, 0]; samp(RS, 0.86 - (i + 0.6) / (NL + 0.25) * 0.86, c); LC.push(c); }
    return function (X, Y, u, v, o) {
      var Xr = (X * K.ca + Y * K.sa) * K.sc, Yr = -X * K.sa + Y * K.ca;
      mixLab(sky0, sky1, sstep(-0.5 * K.ay, 0.1, Yr), o);
      for (var i = 0; i < NL; i++) {
        var f1 = 2.0 + i * 0.37, p = ph + i * 1.7;
        var yc = -0.16 * K.ay + i * 0.12 * K.ay * (1.15 - 0.25 * K.sp) + amp * (Math.sin(Xr * f1 + p) + 0.42 * Math.sin(Xr * (4.4 + i * 0.5) + p * 1.3)) + 0.022 * nz.n2(Xr * 1.4 + i * 3, i * 5);
        var dd = Yr - yc;
        if (dd < -aaw) continue;
        var a = sstep(-aaw, aaw, dd);
        setC(col, LC[i]);
        col[0] -= 0.07 * sstep(0, 0.22, dd) + 0.035 * (0.5 + 0.5 * Math.cos(Xr * f1 + p)) * sstep(0, 0.09, dd);
        col[0] += 0.065 * Math.exp(-Math.max(dd, 0) / 0.013);
        if (K.so > 0.05) mixTo(col, sky1, K.so * 0.35 * (1 - i / NL));
        mixTo(o, col, a);
      }
    };
  };
  /* Arches: nested windows, each a palette colour with an inner shadow, a low sun in the innermost. */
  FIELDS.arch = function (K) {
    var R = K.R, n = 4, aa = K.aa, top = [0, 0, 0], bot = [0, 0, 0], col = [0, 0, 0], c2 = [0, 0, 0], sun = [0, 0, 0];
    samp(K.RS, 0.94, top); samp(K.RS, 0.78, bot);
    var A = [];
    for (var i = 0; i < n; i++) {
      var hw = (0.31 - i * 0.052 * (0.55 + K.sp)) * K.sc;
      var yc = -0.3 * K.ay + hw + i * 0.075 * (0.55 + K.sp) * K.sc + (1 - K.sc) * 0.1;
      A.push({ hw: hw, yc: yc, t: (i + 0.5) / n });
    }
    var last = A[n - 1], sr = last.hw * 0.52, scy = last.yc + last.hw * 0.25, shw = 0.022 + 0.05 * K.so;
    samp(K.RS, 1, sun); sun[0] = Math.min(1, sun[0] + 0.04);
    function sd(X, Y, a) { return Y < a.yc ? Math.sqrt(X * X + (Y - a.yc) * (Y - a.yc)) - a.hw : Math.abs(X) - a.hw; }
    return function (X0, Y0, u, v, o) {
      var X = X0 * K.ca + Y0 * K.sa, Y = -X0 * K.sa + Y0 * K.ca;
      mixLab(top, bot, v, o);
      for (var i = 0; i < n; i++) {
        var a = A[i], d = sd(X, Y, a);
        if (d > 0) { o[0] -= 0.06 * Math.exp(-d / (shw * 1.6)) * o[0]; continue; }
        var al = sstep(aa, -aa, d);
        samp(R, a.t * 0.88, col); samp(R, Math.min(1, a.t * 0.88 + 0.14), c2);
        mixTo(col, c2, sstep(a.yc - a.hw, a.yc + 0.7, Y) * 0.65);
        col[0] -= 0.07 * Math.exp(d / shw);
        mixTo(o, col, al);
        if (i === n - 1) {
          var ds = Math.sqrt(X * X + (Y - scy) * (Y - scy)) - sr;
          mixTo(o, sun, Math.exp(-Math.max(ds, 0) / 0.06) * 0.3 * al);
          mixTo(o, sun, sstep(aa, -aa, ds) * al);
        }
      }
    };
  };
  FIELDS.sunburst = function (K) {
    var RS = K.RS, n = Math.round(8 + 16 * K.sc), cx = -Math.sin(K.ang) * 0.47 * K.ay, cy = Math.cos(K.ang) * 0.47 * K.ay;
    var e = 0.12 + 0.85 * K.so, alt = [0, 0, 0], glow = lighter(K.sorted[K.sorted.length - 1], 0.04), g2 = 0.02 + 0.08 * K.sp;
    return function (X, Y, u, v, o) {
      var dx = X - cx, dy = Y - cy, r = Math.sqrt(dx * dx + dy * dy), th = Math.atan2(dy, dx);
      var rays = Math.cos(th * n + 0.35 * Math.sin(r * 4));
      var m = sstep(-e, e, rays), t = 1 - Math.min(1, r / (K.rmax * 1.55));
      samp(RS, 0.08 + 0.86 * t, o); samp(RS, Math.min(1, 0.2 + 0.86 * t), alt);
      mixTo(o, alt, m * (0.1 + 0.22 * K.sp)); o[0] += (m - 0.5) * 0.02;
      mixTo(o, glow, Math.exp(-r * r / g2) * 0.65);
    };
  };
  /* Rings & halos: thin glowing rings from a centre that can sit off the page, over a soft radial of the palette. */
  FIELDS.rings = function (K) {
    var R = K.R, off = 0.62 * K.sp, cx = -K.ca * off * K.ax, cy = -K.sa * off * K.ay, k = 5.5 * K.sc, lw = 0.035 + 0.13 * K.so;
    var hl = lighter(K.sorted[K.sorted.length - 1], 0.04), far = K.rmax + off * 0.9, ring = [0, 0, 0];
    return function (X, Y, u, v, o) {
      var r = Math.sqrt((X - cx) * (X - cx) + (Y - cy) * (Y - cy)), q = r / far;
      samp(R, Math.min(1, q * 0.95), o);
      var f = fract(r * k) - 0.5, ln = Math.exp(-(f / lw) * (f / lw)), fade = 1 - 0.55 * Math.min(1, q);
      samp(R, Math.min(1, q * 0.95 + 0.25), ring); ring[0] = Math.min(1, ring[0] + 0.12);
      mixTo(o, ring, ln * 0.42 * fade);
      var e = (q - 0.18) / (0.07 + 0.1 * K.so);
      mixTo(o, hl, Math.exp(-e * e) * 0.3 + Math.exp(-q * q / 0.004) * 0.5);
    };
  };
  /* Ribbons: three twisting satin bands, each with a back face, a sheen stripe and a soft cast shadow. */
  FIELDS.ribbons = function (K) {
    var light = K.meanL > 0.55, b0 = [0, 0, 0], b1 = [0, 0, 0], col = [0, 0, 0];
    if (light) { samp(K.RS, 1, b1); setC(b0, b1); mixTo(b0, WHITE, 0.45); } else { samp(K.RS, 0, b0); samp(K.RS, 0.22, b1); mixTo(b1, b0, 0.5); }
    var cols = [], nb = 3, ph = K.rnd() * 6;
    var chrom = K.byC.filter(function (c) { return Math.abs(c[0] - b0[0]) > 0.08 && c[0] > 0.22 && c[0] < 0.97; });
    if (chrom.length < 2) chrom = K.byC.filter(function (c) { return Math.abs(c[0] - b0[0]) > 0.08; });
    if (!chrom.length) chrom = K.byC;
    for (var i = 0; i < nb; i++) cols.push(chrom[i % chrom.length]);
    var shk = 0.09 * (0.4 + K.so);
    return function (X, Y, u, v, o) {
      mixLab(b0, b1, v, o);
      var Xr = X * K.ca + Y * K.sa, Yr = -X * K.sa + Y * K.ca;
      for (var b = 0; b < nb; b++) {
        var yc = (b - 1) * 0.15 * (0.55 + K.sp) + 0.11 * Math.sin(Xr * 1.9 * K.sc + b * 1.7 + ph) + 0.04 * Math.sin(Xr * 4.1 * K.sc + b * 2.9 + ph);
        var tw = Math.cos(Xr * 1.5 * K.sc + b * 2.1 + ph), at = Math.abs(tw);
        var hw = (0.05 + 0.03 * K.sp) * (0.16 + 0.84 * at), dv = Yr - yc;
        var se = (dv - 0.035) / (hw * 1.8 + 0.02); o[0] -= shk * Math.exp(-se * se) * o[0];
        var q = Math.abs(dv) / hw, aq = K.aa / hw;
        if (q > 1 + aq) continue;
        var a = sstep(1 + aq, 1 - aq, q), acr = dv / hw;
        setC(col, cols[b]);
        if (tw < 0) col[0] -= 0.12;
        col[0] += 0.1 * (1 - acr * acr) * at - 0.06 * (1 - at);
        var s = (acr + 0.35 * (tw < 0 ? -1 : 1)) / 0.22;
        mixTo(col, WHITE, Math.exp(-s * s) * at * 0.32);
        mixTo(o, col, a);
      }
    };
  };
  function sdBox(X, Y, hx, hy, r) {
    var qx = Math.abs(X) - hx + r, qy = Math.abs(Y) - hy + r;
    return Math.sqrt(Math.max(qx, 0) * Math.max(qx, 0) + Math.max(qy, 0) * Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  }
  FIELDS.glow = function (K) {
    var base = K.dark ? K.sorted[0] : K.sorted[K.sorted.length - 1], base2 = darker(base, 0.82);
    var chrom = K.byC.filter(function (c) { return c !== base; });
    var gl = chrom.length > 1 ? chrom : K.labs, RC = ramp(gl, true, stopsFor(K, gl));
    var ins = 0.045 + 0.2 * K.sp, hx = K.ax / 2 - ins, hy = K.ay / 2 - ins, rad = 0.05 + 0.1 * K.so, w = 0.025 + 0.11 * K.so;
    var edge = [0, 0, 0], hot = [0, 0, 0], ctr = lighter(base, K.dark ? 0.05 : -0.03);
    return function (X, Y, u, v, o) {
      var d = sdBox(X, Y, hx, hy, rad), r = Math.sqrt(X * X + Y * Y);
      /* Inside, a smooth distance (no creases along the diagonals). */
      if (d < 0) d = 0.025 * Math.log(Math.exp(-(hx - Math.abs(X)) / 0.025) + Math.exp(-(hy - Math.abs(Y)) / 0.025));
      samp(RC, fract(Math.atan2(Y, X) / PI2 + K.ang / PI2 + 0.5), edge);
      mixLab(ctr, base, Math.min(1, r / K.rmax), o);
      if (d < 0) { mixTo(o, edge, Math.exp(d / w) * 0.95); }
      else { setC(o, base2); mixTo(o, edge, Math.exp(-d / (w * 0.7)) * 0.92); }
      setC(hot, edge); hot[0] = Math.min(1, hot[0] + 0.18); sat(hot, 0.7);
      var ln = d / (K.aa * 1.5 + 0.003);
      mixTo(o, hot, Math.exp(-ln * ln) * 0.7);
    };
  };
  FIELDS.vignette = function (K) {
    var RS = K.RS, p = 2 + 1.6 * K.sp, lo = 0.12 - 0.1 * K.so, hi = 1.2 + 0.35 * K.so, cx = K.ca * 0.08, cy = K.sa * 0.08;
    var c0 = [0, 0, 0], c1 = [0, 0, 0], c2 = [0, 0, 0];
    samp(RS, 0.86, c0); samp(RS, 0.62, c1); samp(RS, 0.02, c2);
    return function (X, Y, u, v, o) {
      var ex = Math.abs((X - cx * K.ax) / (K.ax / 2)), ey = Math.abs((Y - cy * K.ay) / (K.ay / 2));
      var e = Math.pow(Math.pow(ex, p) + Math.pow(ey, p), 1 / p);
      var t = sstep(lo, hi, e);
      mixLab(c0, c1, Math.min(1, t * 1.6), o);
      mixTo(o, c2, sstep(0.35, 1, t) * 0.92);
    };
  };
  FIELDS.leak = function (K) {
    var b0 = [0, 0, 0], b1 = [0, 0, 0];
    samp(K.RS, K.dark ? 0 : 1, b0); samp(K.RS, K.dark ? 0.14 : 0.88, b1);
    var chrom = K.byC.filter(function (c) { return Math.abs(c[0] - b0[0]) > 0.1; }); if (!chrom.length) chrom = K.byC;
    var L = [], rot = K.ang;
    for (var i = 0; i < 3; i++) {
      var side = Math.floor(K.rnd() * 4), t = 0.15 + 0.7 * K.rnd(), ox, oy;
      if (side === 0) { ox = (t - 0.5) * K.ax; oy = -K.ay / 2; } else if (side === 1) { ox = K.ax / 2; oy = (t - 0.5) * K.ay; } else if (side === 2) { ox = (t - 0.5) * K.ax; oy = K.ay / 2; } else { ox = -K.ax / 2; oy = (t - 0.5) * K.ay; }
      var x2 = ox * Math.cos(rot) - oy * Math.sin(rot), y2 = ox * Math.sin(rot) + oy * Math.cos(rot);
      var dir = Math.atan2(-y2, -x2) + (K.rnd() - 0.5) * 0.9;
      L.push({ x: x2, y: y2, dx: Math.cos(dir), dy: Math.sin(dir), l: (0.42 + 0.4 * K.rnd()) * (0.55 + K.sp), w: 0.1 + 0.12 * K.rnd() + 0.12 * K.so, c: chrom[i % chrom.length] });
    }
    return function (X, Y, u, v, o) {
      mixLab(b0, b1, sstep(0, 1, (u + v) / 2), o);
      for (var k = 0; k < L.length; k++) {
        var q = L[k], px = X - q.x, py = Y - q.y, al = px * q.dx + py * q.dy, ac = -px * q.dy + py * q.dx;
        var fa = al < 0 ? al * 3 : al, I = Math.exp(-(fa / q.l) * (fa / q.l) - (ac / q.w) * (ac / q.w));
        if (I < 0.003) continue;
        mixTo(o, q.c, I * 0.95); o[0] += I * I * 0.09;
      }
    };
  };
  FIELDS.clouds = function (K) {
    var RS = K.RS, nz = K.nz, cov = 0.56 - 0.3 * K.sp, e = 0.07 + 0.25 * K.so, s0 = [0, 0, 0], s1 = [0, 0, 0], cl = [0, 0, 0], csh = [0, 0, 0], cld = [0, 0, 0], fog = [0, 0, 0];
    samp(RS, 0.62, s0); samp(RS, 0.97, s1); samp(RS, 1, cl); cl[0] = Math.min(1, cl[0] + (1 - cl[0]) * 0.6); sat(cl, 0.6); samp(RS, 0.72, csh); samp(RS, 1, fog);
    var f = 1.7 * K.sc, ph = K.rnd() * 20;
    return function (X, Y, u, v, o) {
      var Xr = X * K.ca + Y * K.sa, Yr = -X * K.sa + Y * K.ca;
      mixLab(s0, s1, sstep(-0.05, 1.05, v), o);
      var n = 0.5 + 0.5 * nz.fbm(Xr * f + ph, Yr * f * 1.7, 5);
      var m = sstep(cov, cov + e, n);
      if (m > 0.001) {
        var n2 = 0.5 + 0.5 * nz.fbm(Xr * f + ph, (Yr + 0.035) * f * 1.7, 5);
        mixLab(csh, cl, clamp(0.5 + (n - n2) * 5, 0, 1), cld);
        mixTo(o, cld, m * 0.92);
      }
      mixTo(o, fog, sstep(0.45, 1.05, v) * 0.38);
    };
  };
  /* Metallic sheen: anisotropic bands from the palette sorted dark to light, a polished highlight on the brightest. */
  FIELDS.metal = function (K) {
    var RS = K.RS, nz = K.nz, ph = K.rnd() * 6, lo = 0.02 + 0.1 * K.so, hi = 0.98 - 0.1 * K.so;
    return function (X, Y, u, v, o) {
      var Xr = X * K.ca + Y * K.sa, Yr = -X * K.sa + Y * K.ca, s = K.sc;
      var w = Yr * 2.1 * s + 0.22 * Math.sin(Xr * 1.3 + ph) + 0.1 * nz.fbm(Xr * 0.6, Yr * 0.9, 2);
      var v1 = 0.5 + 0.5 * Math.cos(PI2 * w), v2 = 0.5 + 0.5 * Math.cos(PI2 * (w * 1.73 + 0.31)), v3 = 0.5 + 0.5 * Math.cos(PI2 * (w * 3.1 + 0.7));
      var t = sstep(lo, hi, 0.55 * v1 + 0.3 * v2 + 0.15 * v3);
      samp(RS, 0.04 + 0.92 * t, o);
      mixTo(o, WHITE, Math.pow(t, 9) * 0.45);
      o[0] += K.sp * 0.035 * nz.n2(Xr * 1.1 * s + ph, Yr * 160 * s);
    };
  };

  /* Blurred blobs: soft organic shapes of colour over the first colour (the backdrop), larger ones first, so they melt
     into each other like the grainy blob posters. Blur goes from crisp-edged to pure haze. */
  FIELDS.blobs = function (K) {
    var base = K.labs[0], cols = K.labs.length > 1 ? K.labs.slice(1) : [lighter(K.labs[0], 0.3)];
    var r = rng(K.seed * 13 + 5), n = Math.max(3, Math.min(9, cols.length + 1 + Math.round(K.sp * 3))), B = [];
    for (var i = 0; i < n; i++) {
      var rad = (0.17 + 0.22 * r()) * K.sc * (1.15 - 0.3 * i / n), e = 0.65 + 0.7 * r(), th = r() * Math.PI + K.ang;
      var sp = 0.3 + 0.7 * K.sp;
      B.push({ x: (r() - 0.5) * K.ax * sp * 1.05, y: (r() - 0.5) * K.ay * sp * 1.05, r2: rad * rad, e: e, c: Math.cos(th), s: Math.sin(th), col: cols[i % cols.length] });
    }
    B.sort(function (a, b) { return b.r2 - a.r2; });
    /* Blur shapes the falloff: a Gaussian when soft, a flat-topped bell with a quicker (still smooth) edge when crisp. */
    var pw = 1 + 2.2 * (1 - K.so), top = lighter(base, K.dark ? 0.03 : 0.02);
    return function (X, Y, u, v, o) {
      mixLab(top, base, v, o);
      for (var k = 0; k < B.length; k++) {
        var b = B[k], dx = X - b.x, dy = Y - b.y, du = dx * b.c + dy * b.s, dv = -dx * b.s + dy * b.c;
        var d2 = (du * du / b.e + dv * dv * b.e) / b.r2;
        if (d2 > 9) continue;
        mixTo(o, b.col, Math.exp(-Math.pow(d2 * 0.9, pw) * 1.1) * 0.95);
      }
    };
  };
  /* Liquid swirl: the space folded by layered sine waves (a cheap domain warp), read through the palette in order, so
     the first and last colours pool and the middle ones ride the folds. */
  FIELDS.swirl = function (K) {
    var R = K.R, f = 1.1 + 1.6 * K.sc, amp = 0.25 + 1.25 * K.sp, p1 = K.rnd() * 6, p2 = K.rnd() * 6, hard = 1 - K.so;
    return function (X, Y, u, v, o) {
      var x = (X * K.ca + Y * K.sa) * f, y = (-X * K.sa + Y * K.ca) * f;
      for (var i = 1; i < 6; i++) { x += amp / i * Math.sin(i * y * 1.27 + p1 + i * 0.7); y += amp / i * Math.cos(i * x * 0.93 + p2 - i * 1.3); }
      var t = 0.5 + 0.5 * Math.sin(x * 1.1 + y * 0.6 + p1);
      if (hard > 0) t += (t * t * (3 - 2 * t) - t) * hard * 1.6;
      samp(R, t, o);
      o[0] += 0.045 * Math.sin(x * 2.3 - y) * (1 - K.so);
    };
  };
  /* Chroma stripes: bands of the palette, bent by waves, with a thin bright fringe on each edge. */
  FIELDS.stripes = function (K) {
    var cols = K.labs, n = cols.length, cnt = Math.max(2, Math.round(3 + 7 * (K.sc - 0.25) / 1.75)), amp = 0.04 + 0.32 * K.sp, ph = K.rnd() * 6, nz = K.nz;
    var edge = 0.03 + 0.6 * K.so, c2 = [0, 0, 0];
    return function (X, Y, u, v, o) {
      var Xr = X * K.ca + Y * K.sa, Yr = -X * K.sa + Y * K.ca;
      var w = Xr + amp * (Math.sin(Yr * 2.3 + ph) + 0.55 * Math.sin(Yr * 4.9 + ph * 1.7 + Xr * 1.4)) + amp * 0.45 * nz.n2(Xr * 1.3 + 2, Yr * 1.3 - 4);
      var s = (w / (2 * K.ext) + 0.5) * cnt, i = Math.floor(s), f = s - i;
      setC(o, cols[((i % n) + n) % n]); setC(c2, cols[(((i + 1) % n) + n) % n]);
      mixTo(o, c2, sstep(1 - edge, 1, f));
      o[0] += 0.05 * Math.sin(f * Math.PI) - 0.03;
      var fr = (f - 0.985) / 0.02; o[0] += 0.07 * Math.exp(-fr * fr) * (1 - K.so);
    };
  };
  /* Glow on dark: one to three light sources over the first colour, each with a hot core, a stretched glow and a long
     bloom tail, the way light falls in the grainy dark posters. */
  FIELDS.spot = function (K) {
    var base = K.labs[0], lights = K.labs.length > 1 ? K.labs.slice(1) : [lighter(base, 0.5)];
    var r = rng(K.seed * 17 + 3), nl = Math.min(3, lights.length), S = [];
    var anchors = [[-0.18, 0.2], [0.24, -0.16], [0.02, -0.34], [-0.3, -0.22]], a0 = Math.floor(r() * 4);
    for (var i = 0; i < nl; i++) {
      var an = anchors[(a0 + i) % 4], sz = (0.26 + 0.36 * K.sp) * (1 - i * 0.16) * (0.6 + 0.4 * K.sc);
      S.push({ x: (an[0] + (r() - 0.5) * 0.12) * K.ax * (0.7 + 0.3 * K.sc), y: (an[1] + (r() - 0.5) * 0.12) * K.ay * (0.7 + 0.3 * K.sc), s2: sz * sz, c: lights[i] });
    }
    var fall = 0.6 + 1.8 * (1 - K.so), e = 1.45, lift = lighter(base, 0.035);
    return function (X, Y, u, v, o) {
      mixLab(lift, base, sstep(-0.2, 1, v), o);
      for (var k = 0; k < S.length; k++) {
        var q = S[k], dx = X - q.x, dy = Y - q.y, du = dx * K.ca + dy * K.sa, dv = -dx * K.sa + dy * K.ca;
        var d2 = (du * du / e + dv * dv * e) / q.s2, I = Math.exp(-d2 * fall) + 0.22 * Math.exp(-Math.sqrt(d2) * 1.3);
        mixTo(o, q.c, Math.min(1, I));
        o[0] += 0.1 * Math.exp(-d2 * 9);
      }
    };
  };

  /* ---------------------------------------------------------------- Pixels */
  function normSpec(spec) {
    spec = spec || {};
    var t = TYPE[spec.type] ? spec.type : 'mesh', d = TYPE[t].defaults;
    var cols = (Array.isArray(spec.colors) ? spec.colors : []).slice(0, 9), sp = stopPairs(cols, spec.stops);
    return {
      type: t, colors: sp ? sp.colors : cols, stops: sp ? sp.stops : null, angle: num(spec.angle, d.angle), spread: clamp(num(spec.spread, d.spread), 0, 1),
      soft: clamp(num(spec.soft, d.soft), 0, 1), grain: clamp(num(spec.grain, d.grain), 0, 1), scale: clamp(num(spec.scale, d.scale), 0.25, 4), seed: clamp(Math.round(num(spec.seed, 1)), 1, 999999),
      warp: clamp(num(spec.warp, d.warp), 0, 1), vignette: clamp(num(spec.vignette, d.vignette), 0, 1), grainSize: clamp(num(spec.grainSize, 1), 0.5, 4), noise: spec.noise === 'color' ? 'color' : 'mono',
      points: Array.isArray(spec.points) ? spec.points.slice(0, MAXPTS).map(function (p) { return { x: num(p && p.x, 0.5), y: num(p && p.y, 0.5), color: p && p.color }; }) : null
    };
  }
  function keyOf(spec) {
    var s = normSpec(spec), k = [s.type, s.colors, s.angle, s.spread, s.soft, s.scale, s.seed, s.points, s.warp, s.vignette];
    if (s.stops) k.push(s.stops);
    return JSON.stringify(k);
  }
  /* The colour field as RGBA bytes (fw × fh), with ordered dithering so smooth areas never band. Warp bends the space
     for every shape; the vignette darkens the edges. */
  function pixels(spec, fw, fh, out) {
    var s = normSpec(spec);
    fw = Math.max(2, Math.round(fw)); fh = Math.max(2, Math.round(fh));
    var K = context(s, fw, fh), fn = (FIELDS[s.type] || FIELDS.mesh)(K);
    var data = out || new Uint8ClampedArray(fw * fh * 4), o = new Float64Array(3), i = 0;
    var wa = s.warp * 0.3, nz = K.nz, vg = s.vignette, rm = K.rmax;
    for (var y = 0; y < fh; y++) {
      var v = (y + 0.5) / fh, Y = (v - 0.5) * K.ay;
      for (var x = 0; x < fw; x++, i += 4) {
        var u = (x + 0.5) / fw, X = (u - 0.5) * K.ax;
        if (wa > 0) fn(X + wa * nz.fbm(X * 1.4 + 5.2, Y * 1.4 - 1.3, 2), Y + wa * nz.fbm(X * 1.4 - 3.7, Y * 1.4 + 8.1, 2), u, v, o);
        else fn(X, Y, u, v, o);
        if (vg > 0) { var rr = Math.sqrt(X * X + Y * Y) / rm, k = 1 - vg * 0.8 * sstep(0.3, 1.08, rr); o[0] *= k; o[1] *= 0.5 + 0.5 * k; o[2] *= 0.5 + 0.5 * k; }
        var L = o[0] < 0 ? 0 : o[0] > 1 ? 1 : o[0];
        put(data, i, L, o[1], o[2], BAYER[(y & 7) * 8 + (x & 7)]);
      }
    }
    return data;
  }
  var BAYER = (function () {
    var m = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];
    return new Float32Array(m.map(function (x) { return (x + 0.5) / 64 - 0.5; }));
  })();
  /* Film grain baked into bytes (tiles, fills, contact sheets): mono, strongest in the mid-tones. aniso stretches it
     along the gradient's direction (brushed metal). */
  /* opts.size (0.5–4) makes each grain larger; opts.color gives every channel its own noise (colour grain). */
  function grainPixels(data, w, h, amount, seed, aniso, angle, opts) {
    if (!(amount > 0)) return data;
    opts = opts || {};
    var r = rng(seed * 977 + 5), N = 64 * 64, nt = opts.color ? 3 : 1, tile = new Float32Array(N * nt), k;
    for (k = 0; k < N * nt; k++) tile[k] = (r() + r() + r() - 1.5) * 1.15;
    var amp = amount * 150, ca = Math.cos(angle || 0), sa = Math.sin(angle || 0), i = 0, gs = clamp(num(opts.size, 1), 0.5, 4), inv = 1 / gs;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++, i += 4) {
        var tx = gs === 1 ? x : Math.floor(x * inv), ty = gs === 1 ? y : Math.floor(y * inv);
        if (aniso) { var rx = x * ca + y * sa, ry = -x * sa + y * ca; tx = Math.floor(rx / 9); ty = Math.floor(ry); }
        var at = ((ty & 63) << 6) | (tx & 63), n = tile[at];
        var l = (data[i] + data[i + 1] + data[i + 2]) / 765, wgt = 0.3 + 2.8 * l * (1 - l), dd = n * amp * wgt / 2;
        if (nt === 3) { var d2 = tile[at + N] * amp * wgt / 2, d3 = tile[at + 2 * N] * amp * wgt / 2; data[i] += dd; data[i + 1] += d2; data[i + 2] += d3; }
        else { data[i] += dd; data[i + 1] += dd; data[i + 2] += dd; }
      }
    }
    return data;
  }
  function studioType(t) { return STUDIO_TYPES.indexOf(t) >= 0 && MORE_TYPES.some(function (m) { return m.id === t; }); }
  /* Classic shapes always carry a whisper of grain (it hides banding); the studio's own take the amount as set, 0 included. */
  function grainAmount(s) { var g = clamp(num(s.grain, 0), 0, 1); return studioType(s.type) || s.noise === 'color' || s.grainSize != null ? g : Math.max(0.02, g); }

  /* ---------------------------------------------------------------- Canvas, cache, painting */
  function mkCanvas(w, h) {
    if (typeof OffscreenCanvas === 'function') { try { return new OffscreenCanvas(w, h); } catch (e) { /* old engines */ } }
    if (typeof document === 'undefined') return null;
    var c = document.createElement('canvas'); c.width = w; c.height = h; return c;
  }
  /* A phone keeps fewer (iPhones cap what all canvases may take together). Whatever was drawn in the last two seconds stays
     whatever the count: a page with more gradients than the limit would otherwise redraw for ever. */
  var COARSE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  var CACHE = [], CACHE_PX = 0, CACHE_MAX = COARSE ? 6e6 : 14e6, CACHE_N = COARSE ? 14 : 48;
  function cacheGet(k) { for (var i = 0; i < CACHE.length; i++) if (CACHE[i].k === k) { var e = CACHE.splice(i, 1)[0]; e.at = Date.now(); CACHE.push(e); return e.c; } return null; }
  function cachePut(k, c) {
    CACHE.push({ k: k, c: c, px: c.width * c.height, at: Date.now() }); CACHE_PX += c.width * c.height;
    while ((CACHE_PX > CACHE_MAX || CACHE.length > CACHE_N) && CACHE.length > 1 && Date.now() - CACHE[0].at > 2000) { var e = CACHE.shift(); CACHE_PX -= e.px; }
  }
  var STATS = { renders: 0, ms: 0, last: 0, worker: 0 };
  function fieldKey(spec, fw, fh, grained) { return keyOf(spec) + '|' + fw + 'x' + fh + (grained ? '|g' : ''); }
  function bake(data, spec, fw, fh) {
    var s = normSpec(spec), g = grainAmount(spec || {});
    grainPixels(data, fw, fh, g * Math.min(1, Math.sqrt(fw * fh) / 700 + 0.35), s.seed, s.type === 'metal', s.angle * Math.PI / 180, { size: s.grainSize * Math.max(1, Math.sqrt(fw * fh) / 1400), color: s.noise === 'color' });
  }
  function toCanvas(k, data, fw, fh) {
    var cv = mkCanvas(fw, fh);
    if (!cv) return null;
    var x = cv.getContext('2d'), img = x.createImageData(fw, fh);
    img.data.set(data);
    x.putImageData(img, 0, 0);
    cachePut(k, cv);
    return cv;
  }
  function field(spec, fw, fh, grained) {
    var k = fieldKey(spec, fw, fh, grained);
    var hit = cacheGet(k);
    if (hit) return hit;
    var t0 = Date.now(), data = pixels(spec, fw, fh);
    if (grained) bake(data, spec, fw, fh);
    STATS.renders++; STATS.last = Date.now() - t0; STATS.ms += STATS.last;
    return toCanvas(k, data, fw, fh);
  }
  /* The same field computed off the main thread (this file as a worker), so a full-size render never blocks a frame.
     Without workers it runs a moment later on the main thread. */
  var SRC = (function () { try { return document.currentScript && document.currentScript.src; } catch (e) { return ''; } })() || (LE.gradBoot && LE.gradBoot.src) || '';
  var WK = null, WKdead = false, WKjobs = {}, WKseq = 0, INFLIGHT = {};
  function worker() {
    if (WK || WKdead) return WK;
    try { WK = new Worker(SRC); } catch (e) { WKdead = true; return null; }
    WK.onmessage = function (e) {
      var d = e.data || {}, j = WKjobs[d.id];
      delete WKjobs[d.id];
      pump();
      if (!j) return;
      if (!d.buf) { j.fail(); return; }
      STATS.worker++;
      var px = new Uint8ClampedArray(d.buf);
      j.done(j.raw ? px : toCanvas(j.k, px, j.fw, j.fh));
    };
    WK.onerror = function () {
      WKdead = true;
      var all = Object.keys(WKjobs).map(function (id) { return WKjobs[id]; }).concat(WKq[0], WKq[1]);
      WKjobs = {}; WKq = [[], []];
      try { WK.terminate(); } catch (e) {}
      WK = null;
      all.forEach(function (j) { j.fail(); });
    };
    return WK;
  }
  /* One worker, two lines: a picture asked for by a page or a layer (0) goes before every gallery tile (1), so a tap on a
     gradient never waits for tiles still being drawn. A tile whose turn comes after it scrolled away is skipped. */
  var WKq = [[], []], WKmax = COARSE ? 1 : 2;
  function ask(job, line) { WKq[line].push(job); pump(); }
  function pump() {
    while (WK && Object.keys(WKjobs).length < WKmax) {
      var j = WKq[0].shift() || WKq[1].shift();
      if (!j) return;
      if (j.wanted && !j.wanted()) { j.skip(); continue; }
      var id = ++WKseq;
      WKjobs[id] = j;
      try { WK.postMessage({ id: id, spec: j.spec, fw: j.fw, fh: j.fh, grained: j.grained }); } catch (e) { delete WKjobs[id]; j.fail(); }
    }
  }
  function fieldAsync(spec, fw, fh, grained) {
    var k = fieldKey(spec, fw, fh, grained), hit = cacheGet(k);
    if (hit) return Promise.resolve(hit);
    if (INFLIGHT[k]) return INFLIGHT[k];
    var plain = JSON.parse(JSON.stringify(spec));
    var job = new Promise(function (res) {
      function local() { setTimeout(function () { res(field(plain, fw, fh, grained)); }, 0); }
      var w = SRC && typeof Worker === 'function' ? worker() : null;
      if (!w) { local(); return; }
      ask({ k: k, spec: plain, fw: fw, fh: fh, grained: !!grained, done: res, fail: local }, 0);
    });
    INFLIGHT[k] = job;
    job.then(function () { delete INFLIGHT[k]; }, function () { delete INFLIGHT[k]; });
    return job;
  }
  /* Finished bytes (grain baked in) for a picture the caller keeps itself (gallery tiles): not cached here. */
  /* o.wanted: asked when its turn comes; false (it scrolled away) and the promise gives null. */
  function pixelsAsync(spec, fw, fh, o) {
    var plain = JSON.parse(JSON.stringify(spec));
    fw = Math.max(2, Math.round(fw)); fh = Math.max(2, Math.round(fh));
    return new Promise(function (res) {
      function local() { setTimeout(function () { var px = pixels(plain, fw, fh); bake(px, plain, fw, fh); res(px); }, 0); }
      var w = SRC && typeof Worker === 'function' ? worker() : null;
      if (!w) { local(); return; }
      ask({ raw: true, spec: plain, fw: fw, fh: fh, grained: true, done: res, fail: local, wanted: o && o.wanted, skip: function () { res(null); } }, 1);
    });
  }
  /* Bytes as a picture address (blob:), through one shared canvas: a gallery of tiles keeps no canvas alive. JPEG where the
     browser cannot write WebP (Safari), since a grainy PNG is many times the size. */
  var URLCV = null, URLMIME = /^Apple/.test((global.navigator && navigator.vendor) || '') ? 'image/jpeg' : 'image/webp';
  function pictureUrl(px, w, h) {
    return new Promise(function (res) {
      var cv = URLCV || (URLCV = document.createElement('canvas'));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      var x = cv.getContext('2d'), img = x.createImageData(w, h);
      img.data.set(px);
      x.putImageData(img, 0, 0);
      if (!cv.toBlob) { res(cv.toDataURL('image/jpeg', 0.9)); return; }
      cv.toBlob(function (b) { res(b ? URL.createObjectURL(b) : ''); }, URLMIME, 0.92);
    });
  }
  /* Field size for an output of pw × ph device pixels: capped by pixel count, quantised so zooming does not re-render. */
  var CAP = { draft: 30000, preview: 300000, previewCrisp: 640000, export: 1600000, exportCrisp: 3600000 };
  function fieldSize(pw, ph, cap) {
    var a = Math.max(1, pw * ph), k;
    if (a > cap) k = Math.sqrt(cap / a);
    else { var n = Math.floor(Math.log(cap / a) / Math.log(4)); k = Math.sqrt(cap / Math.pow(4, n) / a); }
    return [Math.max(2, Math.round(pw * k)), Math.max(2, Math.round(ph * k))];
  }
  function pixScale(ctx) { try { var m = ctx.getTransform(); return Math.max(1e-3, Math.sqrt(Math.abs(m.a * m.d - m.b * m.c))); } catch (e) { return 1; } }
  /* Grain tiles: mid-grey noise for an overlay pass (mono or one noise per channel), and sparse bright specks for a screen
     pass, so the grain shows on near-black as it does on film. */
  var noiseTiles = {};
  function grainTile(kind) {
    if (noiseTiles[kind]) return noiseTiles[kind];
    var n = 192, cv = mkCanvas(n, n);
    if (!cv) return null;
    var x = cv.getContext('2d'), img = x.createImageData(n, n), r = rng(kind === 'color' ? 777 : kind === 'speck' ? 31337 : 4242), d = img.data;
    for (var i = 0; i < n * n * 4; i += 4) {
      var g = (r() + r() + r() - 1.5) * 150;
      if (kind === 'speck') { var q = Math.max(0, g) * 1.5; d[i] = d[i + 1] = d[i + 2] = q; }
      else if (kind === 'color') { d[i] = 128 + g; d[i + 1] = 128 + (r() + r() + r() - 1.5) * 150; d[i + 2] = 128 + (r() + r() + r() - 1.5) * 150; }
      else d[i] = d[i + 1] = d[i + 2] = 128 + g;
      d[i + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    return (noiseTiles[kind] = cv);
  }
  function drawGrain(ctx, spec, w, h, s) {
    var amt = grainAmount(spec);
    if (!(amt > 0) || !ctx.createPattern) return;
    var gs = clamp(num(spec.grainSize, 1), 0.5, 4), px = Math.max(1, s * Math.min(w, h) / 1400) * gs, k = px / s;
    var base = Math.min(1, 0.45 + s * Math.min(w, h) / 2600);
    function pass(kind, op, alpha) {
      var tile = grainTile(kind), pat = tile && ctx.createPattern(tile, 'repeat');
      if (!pat) return;
      try {
        var M = new DOMMatrix();
        if (spec.type === 'metal') M = M.rotate(num(spec.angle, 0)).scale(k * 10, k); else M = M.scale(k, k);
        if (kind === 'speck') M = M.translate(61, 37);
        pat.setTransform(M);
      } catch (e) { /* no pattern transforms: fixed-size grain */ }
      ctx.save();
      ctx.globalCompositeOperation = op;
      ctx.globalAlpha *= alpha;
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    pass(spec.noise === 'color' ? 'color' : 'mono', 'overlay', Math.min(1, amt * 0.85) * base);
    if (amt > 0.08) pass('speck', 'screen', Math.min(0.5, amt * 0.32) * base);
  }
  /* Progressive preview: a quick draft now (or the last good picture of the same gradient), the full preview from the
     worker a moment after things stop changing. */
  var upTimer = 0, upJobs = {}, DRAG = { on: false }, LASTGOOD = {};
  function schedule(spec, fw, fh, scene, grained) {
    upJobs[fieldKey(spec, fw, fh, grained)] = { spec: JSON.parse(JSON.stringify(spec)), fw: fw, fh: fh, scene: scene, grained: !!grained };
    clearTimeout(upTimer);
    upTimer = setTimeout(flushJobs, 70);
  }
  function flushJobs() {
    if (DRAG.on) return;
    var jobs = upJobs; upJobs = {};
    Object.keys(jobs).forEach(function (k) {
      var j = jobs[k];
      fieldAsync(j.spec, j.fw, j.fh, j.grained).then(function () { if (j.scene && !j.scene._dead && j.scene._mark) j.scene._mark(); });
    });
  }
  /* The draft drawn while something is dragged: fewer field pixels for the costlier shapes, so a frame stays under 16 ms. */
  var COST = { mesh: 1.6, swirl: 2.4, liquid: 1.8, orbs: 1.5, clouds: 1.8, holo: 1.5, blobs: 2, aurora: 5, stripes: 2.2, silk: 1.3, ribbons: 1.5, dunes: 1.5, spot: 1.3 };
  /* How much of that a device can draw in a frame: less on a phone to start with, then from what its drafts really took. */
  var DRAFT = COARSE ? 0.4 : 1;
  function draft(spec, pw, ph, grained) {
    var d = draftSize(spec, pw, ph), n = STATS.renders, cv = field(spec, d[0], d[1], grained);
    if (STATS.renders !== n) {
      if (STATS.last > 14) DRAFT = Math.max(0.1, DRAFT * Math.max(0.4, 12 / STATS.last));
      else if (STATS.last < 4 && DRAFT < 1) DRAFT = Math.min(1, DRAFT * 1.2);
    }
    return cv;
  }
  function draftSize(spec, pw, ph) {
    var s = spec || {}, c = (COST[s.type] || 1) * (num(s.warp, 0) > 0 ? 1.5 : 1) * (Array.isArray(s.points) && s.points.length > 8 ? 1.3 : 1);
    return fieldSize(pw, ph, CAP.draft * DRAFT / c);
  }
  function capFor(spec, preview, fill) {
    var crisp = TYPE[spec.type] && TYPE[spec.type].crisp;
    if (preview) return crisp && !fill ? CAP.previewCrisp : CAP.preview;
    return crisp ? CAP.exportCrisp : CAP.export;
  }
  /* The picture to draw now: the full one if cached; else (on screen) a draft and the full one scheduled. */
  function pick(spec, pw, ph, preview, grained, scene, slot) {
    var want = fieldSize(pw, ph, capFor(spec, preview, grained));
    if (!preview) return { cv: field(spec, want[0], want[1], grained), full: true };
    var k = fieldKey(spec, want[0], want[1], grained), cv = cacheGet(k);
    if (cv) { LASTGOOD[slot] = { k: keyOf(spec), cv: cv }; return { cv: cv, full: true }; }
    var lg = LASTGOOD[slot];
    if (!DRAG.on && lg && lg.k === keyOf(spec)) cv = lg.cv;
    else cv = draft(spec, pw, ph, grained);
    schedule(spec, want[0], want[1], scene, grained);
    return { cv: cv, full: false };
  }
  function paint(ctx, spec, w, h, opts) {
    opts = opts || {};
    if (!spec || !Array.isArray(spec.colors) || !spec.colors.length) return false;
    var s = pixScale(ctx), pw = Math.max(1, w * s), ph = Math.max(1, h * s);
    var preview = opts.preview != null ? !!opts.preview : !!(ctx.canvas && ctx.canvas.isConnected);
    var r = pick(spec, pw, ph, preview, false, opts.scene, 'bg:' + (opts.slot || ''));
    if (!r.cv) return false;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    try { ctx.imageSmoothingQuality = 'high'; } catch (e) { /* older engines */ }
    ctx.drawImage(r.cv, 0, 0, w, h);
    ctx.restore();
    drawGrain(ctx, spec, w, h, s);
    return r.full;
  }
  /* A fill for shapes and text: the field (grain baked in) as a pattern over 0,0 – w,h of the layer. */
  function fillStyle(ctx, spec, w, h, opts) {
    opts = opts || {};
    if (!spec || !Array.isArray(spec.colors) || !spec.colors.length) return null;
    var s = pixScale(ctx), pw = Math.max(1, w * s), ph = Math.max(1, h * s);
    var preview = opts.preview != null ? !!opts.preview : !!(ctx.canvas && ctx.canvas.isConnected);
    var r = pick(spec, pw, ph, preview, true, opts.scene, 'fill:' + (opts.slot || ''));
    if (!r.cv) return null;
    var pat = ctx.createPattern(r.cv, 'no-repeat');
    if (!pat) return null;
    try { pat.setTransform(new DOMMatrix([w / r.cv.width, 0, 0, h / r.cv.height, 0, 0])); } catch (e) { return null; }
    return pat;
  }
  /* Before an export: the full-size pictures for every rich gradient on the page, computed in the worker so the
     synchronous draw that follows finds them in the cache. uses: [{ spec, w, h, fill }] in document units. */
  function prepare(uses, scale) {
    scale = Math.max(1e-3, num(scale, 1));
    return Promise.all((uses || []).map(function (u) {
      if (!u || !u.spec || !Array.isArray(u.spec.colors)) return null;
      var want = fieldSize(Math.max(1, u.w * scale), Math.max(1, u.h * scale), capFor(u.spec, false, !!u.fill));
      return fieldAsync(u.spec, want[0], want[1], !!u.fill);
    })).then(function () { return true; });
  }
  /* A finished picture (gallery tiles, help cards, thumbnails): field + baked grain, at exactly w × h. */
  function canvas(spec, w, h) { return field(spec, Math.max(2, Math.round(w)), Math.max(2, Math.round(h)), true); }

  /* ---------------------------------------------------------------- 100 palettes */
  var CATS = [
    ['luxury', 'Luxury'], ['pastel', 'Editorial pastels'], ['nordic', 'Scandinavian neutrals'], ['sunset', 'Sunset & dawn'], ['ocean', 'Ocean'], ['botanical', 'Botanical'],
    ['neon', 'Neon & vapor'], ['tech', 'Tech & aurora'], ['festive', 'Festive'], ['earth', 'Earthy & terracotta'], ['mono', 'Monochrome'], ['metal', 'Metals']
  ];
  var PAL = [
    ['champagne', 'Champagne', 'luxury', '#2B2118 #6E5639 #C9A86A #E8D5A9 #F7EEDC'],
    ['emerald-gold', 'Emerald & gold', 'luxury', '#062A22 #0B4D3B #1F7A5C #C9A24A #F1DFA6'],
    ['oxblood', 'Oxblood', 'luxury', '#1E0709 #4A0E14 #7A1E25 #B4574A #E9C9B4'],
    ['midnight-sapphire', 'Midnight sapphire', 'luxury', '#050A1F #0C1A4A #1D3A8A #4F79D9 #C7D6FF'],
    ['onyx-pearl', 'Onyx & pearl', 'luxury', '#0B0B0D #2A2A30 #6B6A72 #CFCBC4 #F6F3EE'],
    ['noir-gold', 'Noir & gold', 'luxury', '#0A0806 #2A2116 #8C6B32 #D8B66A #FFF3D1'],
    ['amethyst-velvet', 'Amethyst velvet', 'luxury', '#12071F #34124F #6A2C8C #B27BD6 #EBD9F7'],
    ['bordeaux-blush', 'Bordeaux blush', 'luxury', '#2A0A14 #6B1830 #B4475F #E7A3A9 #FBE7E2'],
    ['maison-ivory', 'Maison ivory', 'luxury', '#3B3128 #7A6A58 #B9A68D #E5D9C6 #FAF6EF'],
    ['royal-plum', 'Royal plum', 'luxury', '#1A0820 #45163F #8A2D6B #D07AA6 #F6D7E6'],
    ['jade-palace', 'Jade palace', 'luxury', '#04241F #0E5446 #3E9A82 #A8D5C2 #F3F6EE'],
    ['cognac', 'Cognac', 'luxury', '#1C0D05 #4C220E #8F4A1E #CF8A4B #F3D2A6'],
    ['peony', 'Peony', 'pastel', '#FBE8E7 #F6C9CF #E9A6BD #C8A9E0 #A9C1EE'],
    ['lavender-haze', 'Lavender haze', 'pastel', '#EDE7FB #D5C8F5 #B7A6EE #F2C4DE #FFE9E3'],
    ['mint-sorbet', 'Mint sorbet', 'pastel', '#E6F7EF #BFEBD8 #9CDDE0 #CFE3FA #F8F1E7'],
    ['peach-cream', 'Peach cream', 'pastel', '#FFF3E6 #FFD9BF #FBB99A #F4A3A8 #FCE3D7'],
    ['butter-sky', 'Butter & sky', 'pastel', '#FFF6D6 #FCE7A8 #CFE6F2 #A9CDEE #E7E0F7'],
    ['lilac-mist', 'Lilac mist', 'pastel', '#F3EEFA #DCCFF0 #C2B5E8 #A9B9E6 #E5EEF8'],
    ['quartz-serenity', 'Quartz & serenity', 'pastel', '#F7CAC9 #F2D6DE #D9D8EE #B3C7E6 #92A8D1'],
    ['sherbet', 'Sherbet', 'pastel', '#FFE1D0 #FFC7B8 #FFB3C7 #E8B5F0 #C2C8FF'],
    ['pistachio-cream', 'Pistachio cream', 'pastel', '#F4F6E6 #DDE8C1 #BFD9A6 #F2D8B0 #F9EBDD'],
    ['oat-linen', 'Oat & linen', 'nordic', '#F6F1E9 #E7DDD0 #CDBFAE #A79A8A #6F665C'],
    ['fjord-fog', 'Fjord fog', 'nordic', '#EEF1F2 #D6DDE0 #B5C1C6 #8A9BA3 #5B6B73'],
    ['birch', 'Birch', 'nordic', '#F8F6F1 #E9E4DA #D4CCBE #B7AE9F #8E877B'],
    ['sandstone', 'Sandstone', 'nordic', '#F3EADF #E2D2BF #C9B39A #A48D74 #7A6754'],
    ['sage-clay', 'Sage & clay', 'nordic', '#EEF0E8 #D5DBC9 #B4BFA6 #C9A890 #8F6E5A'],
    ['nordic-dusk', 'Nordic dusk', 'nordic', '#2F3542 #4B5568 #8D9AB0 #D6DCE6 #EEF1F5'],
    ['greige', 'Greige', 'nordic', '#F4F2EF #E1DDD7 #C7C0B7 #A39B91 #77706A'],
    ['chalk-ink', 'Chalk & ink', 'nordic', '#FAFAF8 #E6E6E1 #BDBDB6 #5F6266 #23262B'],
    ['golden-hour', 'Golden hour', 'sunset', '#2B1B3D #7A2E55 #D9574A #F49A4A #FFD98A'],
    ['dawn-blush', 'Dawn blush', 'sunset', '#2C3E70 #7C6BA8 #E58FA6 #F9C3A0 #FFF0D4'],
    ['desert-dusk', 'Desert dusk', 'sunset', '#2A1A2E #6A2C3E #C45B4A #E8A15C #F6D7A7'],
    ['tangerine-sky', 'Tangerine sky', 'sunset', '#3A1C5C #B23A6E #FF6B4A #FFA94D #FFE3A3'],
    ['pink-horizon', 'Pink horizon', 'sunset', '#1F2A5A #6B4C9A #E0729C #FFB199 #FFE8D6'],
    ['amber-glow', 'Amber glow', 'sunset', '#3B1408 #8A2E0E #E0661C #F7A440 #FDE2A6'],
    ['lavender-dusk', 'Lavender dusk', 'sunset', '#1B1938 #463A78 #9B6FB8 #E7A4C4 #FBD9D2'],
    ['first-light', 'First light', 'sunset', '#0E1A3A #2B4C7E #8CA6C9 #F3C9B6 #FFF1E2'],
    ['deep-lagoon', 'Deep lagoon', 'ocean', '#021A24 #04364A #0A6C7C #2FB3B0 #A8EFE0'],
    ['coral-reef', 'Coral reef', 'ocean', '#0B3954 #087E8B #59C3C3 #FF8A7A #FFD6C9'],
    ['tidal', 'Tidal', 'ocean', '#081F3A #11406B #2F76A8 #79B7D6 #DDF1F7'],
    ['seafoam', 'Seafoam', 'ocean', '#E9F8F5 #BDEBE3 #86D3CF #4FA9B8 #2A6F8F'],
    ['abyss', 'Abyss', 'ocean', '#01030A #04122A #0A2A55 #145A8C #3FA4C9'],
    ['riviera', 'Riviera', 'ocean', '#0D3B66 #1B6CA8 #3FA9D6 #F4E3C1 #FDF7EC'],
    ['mediterranean', 'Mediterranean', 'ocean', '#0B2545 #13315C #134074 #8DA9C4 #EEF4ED'],
    ['glacier-lake', 'Glacier lake', 'ocean', '#0F3D4C #1E6F80 #5BB1BF #B9E3E6 #F2FBFB'],
    ['eucalyptus', 'Eucalyptus', 'botanical', '#1E3B33 #3E6B5B #7FA390 #C1D6C6 #EEF3EC'],
    ['fern-moss', 'Fern & moss', 'botanical', '#0F2416 #24452A #4D7A3E #9BBF6B #E3EDC4'],
    ['olive-grove', 'Olive grove', 'botanical', '#2A2B17 #55572E #8A8A4E #C6C08C #EEEAD2'],
    ['garden-rose', 'Garden rose', 'botanical', '#20372B #4E7458 #E3A7A1 #F2C9C1 #FBEDE8'],
    ['lotus-pond', 'Lotus pond', 'botanical', '#0E3B3A #2F7466 #8FC1A9 #F3B9C6 #FCE4EA'],
    ['lavender-field', 'Lavender field', 'botanical', '#2E2A4F #5B4C8A #9B87C7 #C9D6A3 #F2F1E4'],
    ['matcha-latte', 'Matcha latte', 'botanical', '#2F3A1F #5E7A3A #9DB86A #D9E4B5 #F7F4E6'],
    ['tropical', 'Tropical', 'botanical', '#06281F #0F5C45 #23A36F #F2C14E #F9E8B8'],
    ['vaporwave', 'Vaporwave', 'neon', '#1A1446 #5B2A86 #FF6AD5 #94D0FF #C9F4FF'],
    ['synthwave', 'Synthwave', 'neon', '#0D0221 #241734 #7A1FA2 #FF2E88 #FFB86C'],
    ['cyber-lime', 'Cyber lime', 'neon', '#050A12 #0B2E36 #00A6A6 #7CFF6B #E9FF9A'],
    ['neon-city', 'Neon city', 'neon', '#0A0A23 #2B1462 #FF2A6D #05D9E8 #D1F7FF'],
    ['electric-violet', 'Electric violet', 'neon', '#0E0636 #3B0FA3 #7B2FF7 #F107A3 #FFB3E6'],
    ['miami-night', 'Miami night', 'neon', '#10002B #5A189A #FF7AA8 #E0AAFF #5CE1E6'],
    ['acid-pop', 'Acid pop', 'neon', '#FF3CAC #784BA0 #2B86C5 #2EE6A6 #F9F871'],
    ['ultraviolet', 'Ultraviolet', 'neon', '#07020F #2A0A4A #6A1BB5 #B44DFF #F1C4FF'],
    ['holo-pastel', 'Holo pastel', 'neon', '#FFD1F0 #C8B6FF #A0E7FF #B9FBC0 #FFF5BA'],
    ['northern-lights', 'Northern lights', 'tech', '#030B16 #06243A #0F7C6C #31E3A0 #9B7CFF'],
    ['aurora', 'Aurora', 'tech', '#02060F #0A2140 #1AA39A #7CF5C8 #E06CF0'],
    ['ion', 'Ion', 'tech', '#050816 #11214F #2D5BFF #6EE7FF #E3FBFF'],
    ['graphite-violet', 'Graphite violet', 'tech', '#08080C #16151F #3A2E73 #7466F0 #C9C2FF'],
    ['spectrum-flow', 'Spectrum flow', 'tech', '#0B2341 #6A5CFF #20C7F2 #FF7DB0 #FFC85A'],
    ['quantum', 'Quantum', 'tech', '#04040A #141436 #3A1C8C #00B3FF #7DF9FF'],
    ['solar-flare', 'Solar flare', 'tech', '#0B0614 #3B0C3A #C2185B #FF6F3C #FFD166'],
    ['polar', 'Polar', 'tech', '#F4F8FF #D6E6FF #A9C8FF #7BE3D6 #3A6EA5'],
    ['mint-circuit', 'Mint circuit', 'tech', '#031814 #073B33 #10B981 #A7F3D0 #ECFDF5'],
    ['festival-lights', 'Festival of lights', 'festive', '#2A0A3D #7A0F4F #D7263D #F49D37 #FFE29A'],
    ['evergreen', 'Evergreen holiday', 'festive', '#0B2416 #16422A #A4161A #E5B85C #F6EFE0'],
    ['countdown', 'Midnight countdown', 'festive', '#05050F #1B1A3A #4B3F8F #D4AF37 #FFF2C7'],
    ['colour-festival', 'Festival of colour', 'festive', '#FF3D7F #FF9F1C #FFE45E #2EC4B6 #7B61FF'],
    ['valentine', 'Valentine', 'festive', '#3D0814 #8C1C3A #E63E6D #FF9EB5 #FFE4EC'],
    ['moonlit', 'Moonlit night', 'festive', '#071A2C #12385C #2E7D7A #D9C27A #F6EED8'],
    ['spring-festival', 'Spring festival', 'festive', '#8C1D18 #D7322C #F28C38 #F7C548 #FFF1CF'],
    ['harvest', 'Harvest', 'festive', '#3A1F0F #8B3A13 #D9762B #E8B04B #F5E3B8'],
    ['terracotta', 'Terracotta', 'earth', '#3B1D14 #7A3B26 #C2643F #E3A37C #F4DCC6'],
    ['adobe-clay', 'Adobe clay', 'earth', '#4A2C23 #9A5B44 #D08C6A #E9C3A3 #F6EADB'],
    ['clay-olive', 'Clay & olive', 'earth', '#3D2B1F #8A5A3C #C48B60 #A3A380 #E8E1CF'],
    ['canyon', 'Canyon', 'earth', '#2D1410 #6E2C1E #B4532A #E29A55 #F7D9A8'],
    ['mocha', 'Mocha', 'earth', '#1E1410 #4A3127 #7E5A47 #B89279 #E9D8C7'],
    ['rust-sand', 'Rust & sand', 'earth', '#5A2310 #A3441D #D9824B #EDC394 #FAF0E1'],
    ['ochre', 'Ochre', 'earth', '#3A2A0E #7C5A16 #C6902E #E9C46A #F8EBCB'],
    ['sienna-rose', 'Sienna rose', 'earth', '#4A1F1A #8E3F34 #C97A6B #E9B8A8 #F8E6DE'],
    ['graphite', 'Graphite', 'mono', '#0E0F12 #23262B #43474F #7A7F88 #C9CCD1'],
    ['ink-wash', 'Ink wash', 'mono', '#111318 #2E3340 #5A6375 #A3ABBA #EEF0F4'],
    ['bone', 'Bone', 'mono', '#F7F4EE #E8E2D6 #CFC6B6 #A99F8F #6E665A'],
    ['cobalt-tones', 'Cobalt tones', 'mono', '#071233 #0F2A6B #1F4FBF #6F95F0 #D6E2FF'],
    ['rose-tones', 'Rose tones', 'mono', '#3A0E1E #7A1F3D #C23E6A #EC8FAE #FBE1EA'],
    ['emerald-tones', 'Emerald tones', 'mono', '#022016 #064E36 #0B8A5E #4FD1A0 #D3F7E8'],
    ['violet-tones', 'Violet tones', 'mono', '#160B33 #34187A #5B34C9 #9F85F2 #E8E0FF'],
    ['noir', 'Noir', 'mono', '#000000 #121212 #2A2A2A #595959 #A6A6A6'],
    ['gold', 'Gold', 'metal', '#3B2A0C #8A6420 #D4A847 #F6E3A1 #FFF8E1'],
    ['rose-gold', 'Rose gold', 'metal', '#4A2620 #9A5A4C #D9978A #F5CFC2 #FFF1EC'],
    ['silver', 'Silver', 'metal', '#2A2D33 #6B717C #B5BAC3 #E6E9EE #FFFFFF'],
    ['bronze', 'Bronze', 'metal', '#2A160B #6B3B1C #A86A35 #D9A66B #F3D9B0'],
    ['platinum', 'Platinum', 'metal', '#3A3C40 #8A8D93 #C9CBCF #ECEDEF #F9FAFB']
  ].map(function (p) { return { id: p[0], name: p[1], cat: p[2], colors: p[3].split(' ') }; });
  var PALBY = {};
  PAL.forEach(function (p) { PALBY[p.id] = p; });

  /* ---------------------------------------------------------------- 134 ready-made gradients */
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 9973) + 1; }
  /* [id, name, type, palette, overrides: a angle, s spread, o soft, g grain, k scale, e seed] */
  var PRE = [
    ['mesh-champagne', 'Champagne mesh', 'mesh', 'champagne', {}], ['mesh-lavender', 'Lavender haze', 'mesh', 'lavender-haze', {}], ['mesh-peach', 'Peach cream', 'mesh', 'peach-cream', {}],
    ['mesh-sapphire', 'Midnight sapphire', 'mesh', 'midnight-sapphire', { s: 0.6 }], ['mesh-spectrum', 'Spectrum flow', 'mesh', 'spectrum-flow', { s: 0.55 }], ['mesh-sherbet', 'Sherbet', 'mesh', 'sherbet', {}],
    ['mesh-eucalyptus', 'Eucalyptus', 'mesh', 'eucalyptus', {}], ['mesh-golden', 'Golden hour', 'mesh', 'golden-hour', { s: 0.6 }], ['mesh-seafoam', 'Seafoam', 'mesh', 'seafoam', {}],
    ['aurora-north', 'Northern lights', 'aurora', 'northern-lights', {}], ['aurora-borealis', 'Aurora', 'aurora', 'aurora', {}], ['aurora-ion', 'Ion field', 'aurora', 'ion', {}],
    ['aurora-quantum', 'Quantum', 'aurora', 'quantum', {}], ['aurora-mint', 'Mint circuit', 'aurora', 'mint-circuit', {}], ['aurora-dusk', 'Lavender dusk', 'aurora', 'lavender-dusk', {}],
    ['aurora-uv', 'Ultraviolet', 'aurora', 'ultraviolet', {}],
    ['conic-holo', 'Pastel prism', 'conic', 'holo-pastel', {}], ['conic-sapphire', 'Sapphire sweep', 'conic', 'midnight-sapphire', {}], ['conic-golden', 'Golden sweep', 'conic', 'golden-hour', {}],
    ['conic-electric', 'Electric', 'conic', 'electric-violet', { s: 0.6 }], ['conic-rose', 'Rose sweep', 'conic', 'rose-tones', {}], ['conic-noir-gold', 'Noir & gold', 'conic', 'noir-gold', {}],
    ['conic-sherbet', 'Sherbet swirl', 'conic', 'sherbet', { s: 0.7 }],
    ['liquid-synth', 'Lava lamp', 'liquid', 'synthwave', {}], ['liquid-peach', 'Peach melt', 'liquid', 'peach-cream', {}], ['liquid-amethyst', 'Amethyst', 'liquid', 'amethyst-velvet', {}],
    ['liquid-coral', 'Coral reef', 'liquid', 'coral-reef', {}], ['liquid-lime', 'Cyber lime', 'liquid', 'cyber-lime', {}], ['liquid-emerald', 'Emerald & gold', 'liquid', 'emerald-gold', {}],
    ['liquid-horizon', 'Pink horizon', 'liquid', 'pink-horizon', {}],
    ['grain-tangerine', 'Tangerine', 'grainy', 'tangerine-sky', {}], ['grain-dawn', 'Dawn', 'grainy', 'dawn-blush', {}], ['grain-riviera', 'Riviera', 'grainy', 'riviera', {}],
    ['grain-terracotta', 'Terracotta', 'grainy', 'terracotta', {}], ['grain-acid', 'Acid pop', 'grainy', 'acid-pop', {}], ['grain-lavender', 'Lavender', 'grainy', 'lavender-haze', {}],
    ['grain-noir', 'Noir', 'grainy', 'graphite-violet', { g: 0.5 }],
    ['silk-champagne', 'Champagne silk', 'silk', 'champagne', {}], ['silk-oxblood', 'Oxblood satin', 'silk', 'oxblood', {}], ['silk-emerald', 'Emerald satin', 'silk', 'emerald-gold', {}],
    ['silk-blush', 'Bordeaux blush', 'silk', 'bordeaux-blush', {}], ['silk-sapphire', 'Sapphire silk', 'silk', 'midnight-sapphire', {}], ['silk-pearl', 'Onyx & pearl', 'silk', 'onyx-pearl', {}],
    ['silk-plum', 'Royal plum', 'silk', 'royal-plum', {}],
    ['holo-pastel', 'Holographic foil', 'holo', 'holo-pastel', {}], ['holo-vapor', 'Vapor foil', 'holo', 'vaporwave', {}], ['holo-sherbet', 'Sherbet foil', 'holo', 'sherbet', {}],
    ['holo-lilac', 'Lilac pearl', 'holo', 'lilac-mist', {}], ['holo-mint', 'Mint pearl', 'holo', 'mint-sorbet', {}], ['holo-quartz', 'Quartz foil', 'holo', 'quartz-serenity', {}],
    ['orbs-sapphire', 'Sapphire orbs', 'orbs', 'midnight-sapphire', {}], ['orbs-amethyst', 'Amethyst orbs', 'orbs', 'amethyst-velvet', {}], ['orbs-emerald', 'Jade orbs', 'orbs', 'jade-palace', {}],
    ['orbs-gold', 'Gold spotlight', 'orbs', 'noir-gold', {}], ['orbs-coral', 'Coral glass', 'orbs', 'coral-reef', {}], ['orbs-ion', 'Ion glass', 'orbs', 'ion', {}],
    ['orbs-pastel', 'Peach glass', 'orbs', 'peach-cream', {}],
    ['dunes-desert', 'Desert dusk', 'dunes', 'desert-dusk', {}], ['dunes-canyon', 'Canyon', 'dunes', 'canyon', {}], ['dunes-sand', 'Sandstone', 'dunes', 'sandstone', {}],
    ['dunes-tidal', 'Tidal waves', 'dunes', 'tidal', { s: 0.7 }], ['dunes-lavender', 'Lavender hills', 'dunes', 'lavender-dusk', {}], ['dunes-fjord', 'Fjord', 'dunes', 'fjord-fog', { o: 0.5 }],
    ['dunes-golden', 'Golden hour', 'dunes', 'golden-hour', {}],
    ['arch-terracotta', 'Terracotta arches', 'arch', 'terracotta', {}], ['arch-sunset', 'Sunset window', 'arch', 'tangerine-sky', {}], ['arch-sage', 'Sage & clay', 'arch', 'sage-clay', {}],
    ['arch-blush', 'Dawn window', 'arch', 'dawn-blush', {}], ['arch-adobe', 'Adobe', 'arch', 'adobe-clay', {}], ['arch-midnight', 'Midnight window', 'arch', 'midnight-sapphire', {}],
    ['arch-olive', 'Olive grove', 'arch', 'olive-grove', {}],
    ['sun-amber', 'Amber burst', 'sunburst', 'amber-glow', {}], ['sun-festival', 'Festival burst', 'sunburst', 'festival-lights', {}], ['sun-canyon', 'Retro canyon', 'sunburst', 'canyon', {}],
    ['sun-horizon', 'Pink horizon', 'sunburst', 'pink-horizon', {}], ['sun-ochre', 'Ochre rays', 'sunburst', 'ochre', {}], ['sun-harvest', 'Harvest', 'sunburst', 'harvest', {}],
    ['rings-sapphire', 'Sapphire halo', 'rings', 'midnight-sapphire', { a: 210 }], ['rings-sherbet', 'Sherbet rings', 'rings', 'sherbet', { a: 135 }], ['rings-noir-gold', 'Gilded halo', 'rings', 'noir-gold', { a: 300, s: 0.35 }],
    ['rings-mint', 'Mint ripples', 'rings', 'mint-sorbet', { a: 45 }], ['rings-cobalt', 'Cobalt rings', 'rings', 'cobalt-tones', { a: 270, s: 0.75 }], ['rings-rose', 'Rose halo', 'rings', 'rose-tones', { a: 90, s: 0.2 }],
    ['ribbons-spectrum', 'Spectrum ribbons', 'ribbons', 'spectrum-flow', {}], ['ribbons-champagne', 'Champagne ribbons', 'ribbons', 'champagne', {}], ['ribbons-coral', 'Coral ribbons', 'ribbons', 'coral-reef', {}],
    ['ribbons-violet', 'Electric ribbons', 'ribbons', 'electric-violet', {}], ['ribbons-festival', 'Festival ribbons', 'ribbons', 'colour-festival', {}], ['ribbons-oxblood', 'Oxblood ribbons', 'ribbons', 'oxblood', {}],
    ['ribbons-seafoam', 'Seafoam ribbons', 'ribbons', 'seafoam', {}],
    ['glow-neon', 'Neon city', 'glow', 'neon-city', {}], ['glow-uv', 'Ultraviolet edge', 'glow', 'ultraviolet', {}], ['glow-aurora', 'Aurora edge', 'glow', 'aurora', {}],
    ['glow-sapphire', 'Sapphire edge', 'glow', 'midnight-sapphire', {}], ['glow-gold', 'Gilded frame', 'glow', 'noir-gold', {}], ['glow-miami', 'Miami night', 'glow', 'miami-night', {}],
    ['vig-oat', 'Oat & linen', 'vignette', 'oat-linen', {}], ['vig-graphite', 'Graphite', 'vignette', 'graphite', {}], ['vig-cognac', 'Cognac', 'vignette', 'cognac', {}],
    ['vig-ink', 'Ink wash', 'vignette', 'ink-wash', {}], ['vig-emerald', 'Emerald', 'vignette', 'emerald-tones', {}], ['vig-bone', 'Bone', 'vignette', 'bone', {}],
    ['leak-amber', 'Amber leak', 'leak', 'amber-glow', {}], ['leak-golden', 'Golden leak', 'leak', 'golden-hour', {}], ['leak-valentine', 'Rose leak', 'leak', 'valentine', {}],
    ['leak-cognac', 'Cognac leak', 'leak', 'cognac', {}], ['leak-synth', 'Synth leak', 'leak', 'synthwave', {}], ['leak-dawn', 'First light', 'leak', 'first-light', {}],
    ['leak-oxblood', 'Oxblood leak', 'leak', 'oxblood', {}],
    ['clouds-dawn', 'Dawn clouds', 'clouds', 'dawn-blush', {}], ['clouds-lavender', 'Lavender fog', 'clouds', 'lavender-haze', {}], ['clouds-sherbet', 'Sherbet sky', 'clouds', 'sherbet', {}],
    ['clouds-fjord', 'Fjord fog', 'clouds', 'fjord-fog', {}], ['clouds-butter', 'Butter & sky', 'clouds', 'butter-sky', {}], ['clouds-quartz', 'Quartz clouds', 'clouds', 'quartz-serenity', {}],
    ['metal-gold', 'Brushed gold', 'metal', 'gold', {}], ['metal-rose-gold', 'Rose gold', 'metal', 'rose-gold', {}], ['metal-silver', 'Silver', 'metal', 'silver', {}],
    ['metal-bronze', 'Bronze', 'metal', 'bronze', {}], ['metal-platinum', 'Platinum', 'metal', 'platinum', {}], ['metal-champagne', 'Champagne gold', 'metal', 'champagne', {}],
    ['metal-graphite', 'Gunmetal', 'metal', 'graphite', {}],
    ['lin-golden', 'Golden hour', 'linear', 'golden-hour', { a: 100 }], ['lin-riviera', 'Riviera', 'linear', 'riviera', { a: 90 }], ['lin-sage', 'Sage & clay', 'linear', 'sage-clay', { a: 120 }],
    ['lin-plum', 'Royal plum', 'linear', 'royal-plum', { a: 135 }], ['lin-ion', 'Ion', 'linear', 'ion', { a: 60 }], ['lin-birch', 'Birch', 'linear', 'birch', { a: 90 }],
    ['rad-sapphire', 'Sapphire glow', 'radial', 'midnight-sapphire', { a: 270 }], ['rad-peach', 'Peach glow', 'radial', 'peach-cream', { a: 300 }], ['rad-lagoon', 'Lagoon', 'radial', 'deep-lagoon', { a: 250 }],
    ['rad-noir', 'Noir spotlight', 'radial', 'onyx-pearl', { a: 270 }], ['rad-lavender', 'Lavender', 'radial', 'lavender-haze', { a: 320 }], ['rad-terracotta', 'Terracotta', 'radial', 'terracotta', { a: 90 }]
  ];
  var FEATURED = ['mesh-champagne', 'aurora-north', 'silk-champagne', 'holo-pastel', 'orbs-sapphire', 'dunes-desert', 'mesh-spectrum', 'arch-terracotta', 'metal-gold', 'liquid-synth', 'ribbons-spectrum', 'grain-tangerine'];
  /* Light palettes read their colours from light to dark in some shapes; reversing keeps the dark colour at the edge. */
  var REVERSE = { vignette: 1 };
  function paletteColors(id) { var p = PALBY[id]; return p ? p.colors.slice() : null; }
  function presetSpec(p) {
    var t = TYPE[p[2]], o = p[4] || {}, d = t.defaults;
    var colors = paletteColors(p[3]) || ['#7457F0', '#E0668E'];
    void REVERSE;
    return {
      kind: 'rich', type: p[2], colors: colors, palette: p[3], id: p[0], name: p[1],
      angle: o.a != null ? o.a : d.angle, spread: o.s != null ? o.s : d.spread, soft: o.o != null ? o.o : d.soft, grain: o.g != null ? o.g : d.grain,
      scale: o.k != null ? o.k : d.scale, seed: o.e != null ? o.e : hash(p[0])
    };
  }
  var PRESETS = PRE.map(function (p) { return { id: p[0], name: p[1], type: p[2], palette: p[3], featured: FEATURED.indexOf(p[0]) >= 0, spec: presetSpec(p) }; });
  var PREBY = {};
  PRESETS.forEach(function (p) { PREBY[p.id] = p; });

  /* ---------------------------------------------------------------- Gradient Studio: 47 grainy looks */
  /* [id, name, type, colours, overrides: a angle, s spread, o soft, g grain, k scale, e seed, w warp, v vignette, z grain size, n 'color'] */
  var SPRE = [
    ['st-mesh-iris', 'Iris haze', 'mesh', '#EDE7F6 #B7A3F2 #6A6CF6 #3BB6F2 #8CE6E2', { g: 0.3 }],
    ['st-mesh-peach', 'Peach fuzz', 'mesh', '#FDE8DC #F7B79B #F48FB1 #FFD6A5 #C9B6F2', { g: 0.28 }],
    ['st-mesh-lagoon', 'Lagoon', 'mesh', '#0B1F3A #1B5E8C #31B6C8 #A7F0E4 #F1F7F6', { g: 0.32, s: 0.6 }],
    ['st-mesh-sorbet', 'Sorbet', 'mesh', '#FFE3EC #FF9EC4 #FFC896 #FFF1B8 #B8E1FF', { g: 0.26 }],
    ['st-mesh-dusk', 'Violet dusk', 'mesh', '#120C2E #4B2C8F #C04B9C #FF8A6B #FFD3A1', { g: 0.36, s: 0.6, w: 0.2 }],
    ['st-mesh-moss', 'Moss & gold', 'mesh', '#0F1A12 #2E5A3A #8DB255 #E8D27A #F6F0D8', { g: 0.34 }],
    ['st-mesh-glacier', 'Glacier', 'mesh', '#F4F8FB #CFE3F3 #9BC3EA #6D8FE0 #E7E3F7', { g: 0.24 }],
    ['st-mesh-fire', 'Firecracker', 'mesh', '#2B0A14 #C8173A #FF5A2E #FFB03A #FFE7A8', { g: 0.36, w: 0.25 }],
    ['st-blob-chroma', 'Chroma', 'blobs', '#F3F0EC #7B12FF #E21FD4 #FF6B3D', { o: 0.55, g: 0.34, k: 1.05, s: 0.2, w: 0.45 }],
    ['st-blob-blush', 'Blush', 'blobs', '#F7E9E6 #F2609E #F9B7CC #BCD7F2 #FFD3B5', { o: 0.85, g: 0.3 }],
    ['st-blob-molten', 'Molten', 'blobs', '#0C0D10 #E8371E #FF9B2E #0F5C61', { o: 0.6, g: 0.42, w: 0.4, k: 1.2, s: 0.25 }],
    ['st-blob-candy', 'Candy cloud', 'blobs', '#FCEFF5 #FF8FB8 #FFC59E #A9C8FF #C8B5FF', { o: 0.9, g: 0.26 }],
    ['st-blob-current', 'Deep current', 'blobs', '#071423 #1E5BFF #26C6DA #EAF6FF', { o: 0.6, g: 0.42, w: 0.45 }],
    ['st-blob-citrus', 'Citrus', 'blobs', '#FFF8E6 #FFB300 #FF5E3A #8BD17C', { o: 0.72, g: 0.3 }],
    ['st-blob-noir', 'Noir bloom', 'blobs', '#0B0B0D #6B4CFF #FF4FA3 #2EC5FF', { o: 0.66, g: 0.46 }],
    ['st-blob-sage', 'Sage mist', 'blobs', '#EEF0E6 #9DB89A #E8C6A0 #C9D8E8', { o: 0.88, g: 0.26 }],
    ['st-aur-borealis', 'Borealis', 'aurora', '#030A12 #0B3D3A #1FD39A #7CF5C8 #8A7CFF', { g: 0.38 }],
    ['st-aur-forest', 'Forest glow', 'aurora', '#050906 #12351E #57B947 #E1D45B', { g: 0.46, a: 340 }],
    ['st-aur-violet', 'Violet veil', 'aurora', '#07040F #2A0E5C #8B3DFF #FF6BD5', { g: 0.4, a: 12 }],
    ['st-aur-dawn', 'Polar dawn', 'aurora', '#0A1024 #233A7A #FF8BA7 #FFD6A5', { g: 0.36 }],
    ['st-aur-ion', 'Ion', 'aurora', '#02060E #0B2E5A #00C2FF #B8F3FF', { g: 0.4, a: 350 }],
    ['st-aur-ember', 'Ember curtain', 'aurora', '#0B0504 #4A1408 #FF5E1A #FFC56B', { g: 0.44, a: 8 }],
    ['st-swl-midnight', 'Midnight swirl', 'swirl', '#0A0A0B #F2552C #F7B267 #1C7C7D #EDE6DA', { s: 0.62, o: 0.22, g: 0.34 }],
    ['st-swl-candy', 'Candy swirl', 'swirl', '#FBD3E0 #F7A3C4 #FFC7A1 #BFD7F5 #FCE9F0', { o: 0.62, g: 0.28 }],
    ['st-swl-smoke', 'Silver smoke', 'swirl', '#0B0B0B #3A3A3A #9A9A9A #EDEDED', { o: 0.72, g: 0.52, s: 0.45 }],
    ['st-swl-blue', 'Blue hour', 'swirl', '#0E1E5B #F4F6FB #4C7BD9 #0A1236 #A9C3F0', { o: 0.66, w: 0.3, g: 0.34 }],
    ['st-swl-oil', 'Oil slick', 'swirl', '#05060A #3B1C8C #00B3A4 #F2D16B #E2457A', { o: 0.3, g: 0.36 }],
    ['st-swl-peach', 'Peach silk', 'swirl', '#FFF2E8 #FFC3A0 #FF8F7A #F7D6E0', { o: 0.72, g: 0.26 }],
    ['st-swl-retro', 'Retro marble', 'swirl', '#1B1A3A #E94F37 #F6F7EB #3F88C5 #F2BB05', { o: 0.18, k: 1.3, g: 0.3 }],
    ['st-str-chroma', 'Chroma bands', 'stripes', '#101820 #2D6CFF #F04BA0 #FFB547 #F3EFE6', { o: 0.45, g: 0.34 }],
    ['st-str-sunset', 'Sunset bands', 'stripes', '#F7B26A #FDE1A8 #9CC8EE #F28C6B', { o: 0.62, g: 0.3 }],
    ['st-str-mosaic', 'Mosaic', 'stripes', '#F6E7C8 #E1473B #1F4E8C #2BA39A #F2C14E', { o: 0.12, s: 0.2, a: 45, g: 0.4, w: 0 }],
    ['st-str-neon', 'Neon run', 'stripes', '#0A0614 #FF2E88 #7A1FA2 #05D9E8 #FFE66D', { o: 0.3, g: 0.38 }],
    ['st-str-desert', 'Desert lines', 'stripes', '#3A1F12 #C2643F #E8A15C #F6D7A7 #8F3B2A', { o: 0.4, a: 100, g: 0.34 }],
    ['st-str-prism', 'Soft prism', 'stripes', '#E9F1FF #FFD6E8 #FFF2C2 #D3F5E4 #E3D7FF', { o: 0.7, g: 0.24 }],
    ['st-spot-ember', 'Ember light', 'spot', '#0E0B0A #C76A2A #F2B27A', { g: 0.46, v: 0.4 }],
    ['st-spot-spectrum', 'Spectrum edge', 'spot', '#08080E #1D3CFF #E8D43A #E23C2A', { g: 0.46, s: 0.6 }],
    ['st-spot-signal', 'Signal green', 'spot', '#050806 #1E7A3B #A6E25A #F2E86D', { g: 0.5, a: 120 }],
    ['st-spot-night', 'Night blue', 'spot', '#04050C #1E4DFF #6EE7FF', { g: 0.42 }],
    ['st-spot-rose', 'Rose light', 'spot', '#0D0609 #B3124A #FF7AA2 #FFD1DC', { g: 0.46, a: 200 }],
    ['st-spot-silver', 'Silver light', 'spot', '#060606 #8C8C8C #F0F0F0', { g: 0.56, s: 0.6 }],
    ['st-lin-iris', 'Iris fall', 'linear', '#ECE6F7 #B9A8F0 #5B5BF2 #2FB8F0 #7FE3E8', { a: 90, g: 0.32, w: 0.22, s: 0.3 }],
    ['st-lin-fire', 'Fire sky', 'linear', '#E425C6 #F2416B #F7712E #F9A62B #F6C64A', { a: 90, g: 0.3, w: 0.15 }],
    ['st-rad-plum', 'Plum glow', 'radial', '#120818 #5B1E6E #E86A92 #FFD0B0', { a: 250, s: 0.5, g: 0.36 }],
    ['st-rad-mint', 'Mint halo', 'radial', '#E9FFF5 #9BE7CF #4DB6AC #1D4E5A', { a: 300, g: 0.3 }],
    ['st-con-holo', 'Holo turn', 'conic', '#FFD1F0 #C8B6FF #A0E7FF #B9FBC0 #FFF5BA', { g: 0.3, s: 0.6 }],
    ['st-con-night', 'Night prism', 'conic', '#0B0B12 #3A1C8C #FF6F3C #FFD166 #00B3FF', { g: 0.42 }]
  ];
  var SFEAT = ['st-blob-chroma', 'st-swl-midnight', 'st-mesh-iris', 'st-spot-ember', 'st-aur-forest', 'st-str-chroma', 'st-blob-blush', 'st-lin-fire'];
  function studioSpec(p) {
    var t = TYPE[p[2]], o = p[4] || {}, d = t.defaults;
    var s = {
      kind: 'rich', type: p[2], colors: p[3].split(' '), id: p[0], name: p[1],
      angle: o.a != null ? o.a : d.angle, spread: o.s != null ? o.s : d.spread, soft: o.o != null ? o.o : d.soft, grain: o.g != null ? o.g : 0.3,
      scale: o.k != null ? o.k : d.scale, seed: o.e != null ? o.e : hash(p[0]), warp: o.w != null ? o.w : d.warp, vignette: o.v != null ? o.v : d.vignette,
      grainSize: o.z != null ? o.z : 1, noise: o.n === 'color' ? 'color' : 'mono'
    };
    return s;
  }
  var SPRESETS = SPRE.map(function (p) { return { id: p[0], name: p[1], type: p[2], featured: SFEAT.indexOf(p[0]) >= 0, spec: studioSpec(p) }; });
  SPRESETS.forEach(function (p) { PREBY[p.id] = p; });

  /* Harmonious colours in OKLCH: a hue scheme (analogous, complementary, triad, split), a lightness plan (dark backdrop
     with glowing colour, pale backdrop with pastels, or vivid), chroma pulled back into the sRGB gamut. */
  function labToLin(L, A, B) {
    var l = L + 0.3963377774 * A + 0.2158037573 * B, m = L - 0.1055613458 * A - 0.0638541728 * B, s = L - 0.0894841775 * A - 1.2914855480 * B;
    l = l * l * l; m = m * m * m; s = s * s * s;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s];
  }
  function lch(L, C, h) {
    for (var k = 0; k < 24; k++) {
      var A = C * Math.cos(h), B = C * Math.sin(h), q = labToLin(L, A, B);
      if (q[0] >= -0.002 && q[0] <= 1.002 && q[1] >= -0.002 && q[1] <= 1.002 && q[2] >= -0.002 && q[2] <= 1.002) return hexOf(L, A, B);
      C *= 0.88;
    }
    return hexOf(L, 0, 0);
  }
  var SCHEMES = [[0, 0.45, 0.9, 0.2], [0, Math.PI, 0.35, Math.PI + 0.35], [0, 2.09, 4.19, 1.05], [0, 2.6, 3.7, 0.4], [0, -0.5, 0.5, 1]];
  function harmonyColors(n, seed, mode) {
    var r = rng(seed * 2246822519 + 3), h0 = r() * PI2, sc = SCHEMES[Math.floor(r() * SCHEMES.length)], out = [];
    mode = mode || ['dark', 'light', 'vivid'][Math.floor(r() * 3)];
    n = clamp(Math.round(num(n, 4)), 2, 6);
    for (var i = 0; i < n; i++) {
      var h = h0 + sc[(i + (mode === 'vivid' ? 0 : -1) + sc.length) % sc.length] + (r() - 0.5) * 0.3, L, C;
      if (mode === 'dark') { if (i === 0) { L = 0.12 + 0.07 * r(); C = 0.02 + 0.03 * r(); } else { L = 0.55 + 0.32 * r(); C = 0.12 + 0.1 * r(); } }
      else if (mode === 'light') { if (i === 0) { L = 0.95 + 0.025 * r(); C = 0.01 + 0.015 * r(); } else { L = 0.7 + 0.18 * r(); C = 0.07 + 0.1 * r(); } }
      else { L = 0.5 + 0.35 * (i / Math.max(1, n - 1)) + (r() - 0.5) * 0.08; C = 0.14 + 0.09 * r(); }
      out.push(lch(clamp(L, 0, 1), C, h));
    }
    return out;
  }
  function modeOf(colors) {
    var L = (colors || []).map(function (c) { return lab(c)[0]; });
    if (!L.length) return 'vivid';
    if (L[0] < 0.3) return 'dark';
    if (L[0] > 0.88) return 'light';
    return 'vivid';
  }
  /* New colours, everything else kept; a mesh keeps its points. */
  function randomColors(spec, seed) {
    var s = clone(spec) || {}, n = clamp((s.colors || []).length || 4, 2, 6);
    var mode = s.type === 'spot' || s.type === 'aurora' ? 'dark' : modeOf(s.colors);
    if (rng(seed * 7 + 1)() < 0.25 && s.type !== 'spot' && s.type !== 'aurora') mode = ['dark', 'light', 'vivid'][Math.floor(rng(seed * 11 + 5)() * 3)];
    return withPalette(s, harmonyColors(n, seed, mode), null);
  }
  /* A whole new look with taste: a studio shape, harmonious colours that suit it, controls in their good ranges. */
  var SHUF_W = [['mesh', 18], ['blobs', 18], ['swirl', 16], ['spot', 12], ['aurora', 10], ['stripes', 10], ['linear', 8], ['radial', 4], ['conic', 4]];
  function shuffle(spec, seed) {
    var r = rng(num(seed, 1) * 2654435761 + 11), tot = 0, pick = r() * 100, t = 'mesh';
    for (var i = 0; i < SHUF_W.length; i++) { tot += SHUF_W[i][1]; if (pick < tot) { t = SHUF_W[i][0]; break; } }
    var mode = t === 'spot' || t === 'aurora' ? 'dark' : t === 'blobs' ? (r() < 0.5 ? 'light' : 'dark') : ['dark', 'light', 'vivid'][Math.floor(r() * 3)];
    var n = t === 'spot' ? 3 + Math.floor(r() * 2) : 4 + Math.floor(r() * 2), d = TYPE[t].defaults;
    var out = {
      kind: 'rich', type: t, colors: harmonyColors(n, Math.floor(r() * 999998) + 1, mode),
      angle: Math.round(r() * 360), spread: Math.round((0.3 + 0.5 * r()) * 100) / 100, soft: Math.round((0.3 + 0.55 * r()) * 100) / 100,
      scale: Math.round((0.75 + 0.6 * r()) * 100) / 100, seed: 1 + Math.floor(r() * 99998), grain: Math.round((0.2 + 0.3 * r()) * 100) / 100,
      grainSize: r() < 0.2 ? 1.5 : 1, noise: r() < 0.2 ? 'color' : 'mono', warp: Math.round(clamp(d.warp + (r() - 0.3) * 0.4, 0, 0.8) * 100) / 100,
      vignette: mode === 'dark' ? Math.round((0.15 + 0.25 * r()) * 100) / 100 : 0, name: 'Shuffled'
    };
    if (t === 'linear') out.angle = [90, 120, 135, 160, 45][Math.floor(r() * 5)];
    void spec;
    return out;
  }
  /* CSS where CSS can say it: linear, radial and conic natively; mesh, blobs and glow as stacked radial gradients. No grain. */
  function css(spec) {
    var s = normSpec(spec), cols = s.colors.length > 1 ? s.colors : [s.colors[0] || '#ffffff', s.colors[0] || '#ffffff'], n = cols.length;
    var pc = function (v) { return Math.round(v * 100) + '%'; };
    var stops = function (list) { return list.map(function (c, i) { return c + ' ' + pc(i / (list.length - 1)); }).join(', '); };
    var ang = Math.round(((s.angle + 90) % 360 + 360) % 360);
    /* Colour stops: the colours at their own positions, in their own order. */
    var at = function (list, pos) { return list.map(function (c, i) { return c + ' ' + Math.round(pos[i] * 1e4) / 100 + '%'; }).join(', '); };
    var sp = s.stops && s.stops.length === n ? s.stops : null;
    if (sp && s.type === 'linear') return 'background: linear-gradient(' + ang + 'deg, ' + at(cols, sp) + ');';
    if (sp && s.type === 'radial') return 'background: radial-gradient(circle at 50% 50%, ' + at(cols, sp) + ');';
    if (sp && s.type === 'conic') { var ms = mirrorStops(cols, sp); return 'background: conic-gradient(from ' + ang + 'deg at 50% 50%, ' + at(ms.list, ms.pos) + ');'; }
    if (s.type === 'linear') return 'background: linear-gradient(' + ang + 'deg, ' + stops(cols) + ');';
    if (s.type === 'radial') return 'background: radial-gradient(circle at 50% 50%, ' + stops(cols.slice().sort(function (a, b) { return lab(b)[0] - lab(a)[0]; })) + ');';
    if (s.type === 'conic') return 'background: conic-gradient(from ' + ang + 'deg at 50% 50%, ' + cols.concat(cols.slice(1, -1).reverse()).concat([cols[0]]).join(', ') + ');';
    var layers = [];
    if (s.type === 'mesh') {
      meshPointsOf(s).forEach(function (p) { layers.push('radial-gradient(at ' + pc(p.x) + ' ' + pc(p.y) + ', ' + (p.color || cols[0]) + ' 0px, transparent 55%)'); });
      return 'background: ' + layers.join(', ') + ', ' + cols[0] + ';';
    }
    if (s.type === 'blobs' || s.type === 'spot') {
      var pts = autoPoints(Math.max(4, n), s.seed);
      cols.slice(1).forEach(function (c, i) { var p = pts[i % pts.length]; layers.push('radial-gradient(' + (s.type === 'spot' ? 'ellipse' : 'circle') + ' at ' + pc(p.x) + ' ' + pc(p.y) + ', ' + c + ' 0%, transparent ' + (s.type === 'spot' ? 50 : 42) + '%)'); });
      return 'background: ' + layers.join(', ') + ', ' + cols[0] + ';';
    }
    return null;
  }
  /* A finished picture at exactly w × h (download as PNG or JPG): the export-size field, grain drawn at that size. */
  function renderCanvas(spec, w, h) {
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
    var want = fieldSize(w, h, capFor(normSpec(spec), false, false));
    return fieldAsync(spec, want[0], want[1], false).then(function (f) {
      var cv = mkCanvas(w, h);
      if (typeof document !== 'undefined' && !(cv && cv.toBlob)) { cv = document.createElement('canvas'); cv.width = w; cv.height = h; }
      var x = cv.getContext('2d');
      x.imageSmoothingEnabled = true;
      try { x.imageSmoothingQuality = 'high'; } catch (e) { /* older engines */ }
      x.drawImage(f, 0, 0, w, h);
      drawGrain(x, spec, w, h, 1);
      return cv;
    });
  }

  /* ---------------------------------------------------------------- Editing helpers */
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  /* New colours for a gradient; a mesh keeps its points and takes the colours in turn. */
  function withPalette(spec, colors, paletteId) {
    var s = clone(spec) || {};
    s.colors = colors.slice(0, 9);
    if (!Array.isArray(s.stops) || s.stops.length !== s.colors.length) delete s.stops;   /* stops stay only while there is one per colour */
    if (paletteId) s.palette = paletteId; else delete s.palette;
    if (Array.isArray(s.points)) s.points = s.points.map(function (p, i) { return { x: p.x, y: p.y, color: s.colors[i % s.colors.length] }; });
    delete s.id;
    return s;
  }
  /* Another shape with the same colours: the new shape's defaults, the same angle and seed. */
  function withType(spec, type) {
    var t = TYPE[type];
    if (!t) return clone(spec);
    var s = clone(spec) || {};
    s.type = type;
    /* A studio gradient (it has a grain size) keeps its grain and finish; the shape's own defaults for the rest. */
    var studio = s.grainSize != null || studioType(type);
    ['spread', 'soft', 'scale'].concat(studio ? ['warp'] : ['grain']).forEach(function (k) { s[k] = t.defaults[k]; });
    if (studio) { if (s.grain == null) s.grain = 0.3; if (s.grainSize == null) s.grainSize = 1; if (s.vignette == null) s.vignette = t.defaults.vignette; }
    s.angle = t.defaults.angle;
    if (type !== 'mesh') delete s.points;
    delete s.id;
    return s;
  }
  /* ---- Colour stops, for an editor with a bar of draggable stops. Every one returns a new gradient; none changes its input. */
  /* The position of each colour: the gradient's own stops, or evenly spaced ones. For a checked gradient (clean) they
     line up with its colours one for one. */
  function stopsOf(spec) { var s = normSpec(spec); return s.stops ? s.stops.slice() : evenStops(s.colors.length); }
  /* The colour of the palette ramp at t (0..1) as hex: what the bar shows under the pointer. */
  function colorAt(spec, t) {
    var s = normSpec(spec), cols = s.colors.length > 1 ? s.colors : s.colors.length ? [s.colors[0], s.colors[0]] : ['#7457F0', '#E0668E'];
    var o = samp(ramp(cols.map(lab), false, s.stops && s.stops.length === cols.length ? s.stops : null), clamp(num(t, 0), 0, 1), [0, 0, 0]);
    return hexOf(o[0], o[1], o[2]);
  }
  function syncPoints(s) { if (Array.isArray(s.points)) s.points = s.points.map(function (p, i) { return { x: p.x, y: p.y, color: s.colors[i % s.colors.length] }; }); }
  /* A new stop at t, in the colour the ramp has there (so the picture hardly changes until it is recoloured). Nine colours is the most. */
  function addStop(spec, t) {
    var s = clean(spec);
    if (!s || s.colors.length >= 9) return s;
    t = r4(clamp(num(t, 0.5), 0, 1));
    var p = stopsOf(s), c = colorAt(s, t), k = 0;
    while (k < p.length && p[k] <= t) k++;
    s.colors.splice(k, 0, c); p.splice(k, 0, t); s.stops = p;
    syncPoints(s); delete s.palette; delete s.id;
    return clean(s);
  }
  /* Stop i taken out; the others stay where they are. Two colours is the least. */
  function removeStop(spec, i) {
    var s = clean(spec);
    if (!s || s.colors.length <= 2 || i !== Math.floor(i) || i < 0 || i >= s.colors.length) return s;
    var p = stopsOf(s);
    s.colors.splice(i, 1); p.splice(i, 1); s.stops = p;
    syncPoints(s); delete s.palette; delete s.id;
    return clean(s);
  }
  /* Stop i moved to t. It is clamped between its neighbours (it never passes one), so the order of the colours, and
     the index of the stop being dragged, stay the same for the whole drag. */
  function moveStop(spec, i, t) {
    var s = clean(spec);
    if (!s || i !== Math.floor(i) || i < 0 || i >= s.colors.length) return s;
    var p = stopsOf(s);
    p[i] = r4(clamp(num(t, p[i]), i > 0 ? p[i - 1] : 0, i < p.length - 1 ? p[i + 1] : 1));
    s.stops = p; delete s.id;
    return clean(s);
  }
  /* The colours the other way round: stops mirrored (1 - x), mesh points recoloured in turn, the palette name dropped. */
  function reverse(spec) {
    var s = clone(spec) || {}, cols = Array.isArray(s.colors) ? s.colors : [], sp = stopPairs(cols, s.stops);
    if (sp) cols = sp.colors;
    s.colors = cols.slice().reverse();
    if (sp && sp.stops) s.stops = sp.stops.map(function (x) { return r4(1 - x); }).reverse(); else delete s.stops;
    if (s.colors.length) syncPoints(s);
    delete s.palette;
    return s;
  }
  /* Mesh points as editable data (auto-placed ones written out). */
  function meshPointsOf(spec) {
    if (Array.isArray(spec.points) && spec.points.length >= 2) return clone(spec.points);
    var cols = spec.colors || [];
    return autoPoints(cols.length, clamp(Math.round(num(spec.seed, 1)), 1, 999999)).map(function (p, i) { return { x: Math.round(p.x * 1000) / 1000, y: Math.round(p.y * 1000) / 1000, color: cols[i % cols.length] }; });
  }
  /* What readers without this engine draw: a plain linear gradient of the palette. */
  function fallback(spec) {
    var cols = (spec && spec.colors || []).slice(0, 8);
    return { type: 'gradient', kind: 'linear', colors: cols.length > 1 ? cols : ['#ffffff', '#e7e5eb'], angle: Math.round(num(spec && spec.angle, 0)), color: cols[0] || '#ffffff' };
  }
  /* A palette's harmony: the smallest chroma kept at any midpoint, as a share of the endpoints' (1 = never greyer). */
  function harmony(colors) {
    var labs = colors.map(lab), worst = 1, o = [0, 0, 0];
    for (var i = 0; i + 1 < labs.length; i++) {
      var A = labs[i], B = labs[i + 1], want = Math.min(chroma(A), chroma(B));
      if (want < 0.03) continue;
      for (var t = 0.25; t < 0.8; t += 0.25) { mixLab(A, B, t, o); worst = Math.min(worst, chroma(o) / (chroma(A) + (chroma(B) - chroma(A)) * t)); }
    }
    return worst;
  }

  /* The full check of a rich gradient (le-objects.js richOf calls it once this file is here). */
  var SAFE_COL = /^(?:#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})|(?:rgb|hsl)a?\(\s*[\d.%\s,\/]+\)|[a-z]{3,24})$/i;
  function col(v) { return typeof v === 'string' && SAFE_COL.test(v.trim()) ? v.trim() : ''; }
  function r4n(v, d, a, b) { return Math.round(clamp(num(v, d), a, b) * 1e4) / 1e4; }
  function clean(s) {
    if (!s || typeof s !== 'object') return null;
    var cs = (Array.isArray(s.colors) ? s.colors : []).slice(0, 9).map(col).filter(Boolean);
    if (cs.length < 2) return null;
    var o = { kind: 'rich', type: TYPE[s.type] && TYPE.hasOwnProperty(s.type) ? s.type : 'mesh', colors: cs, angle: r4n(s.angle, 0, -360, 360), spread: r4n(s.spread, 0.5, 0, 1),
      soft: r4n(s.soft, 0.5, 0, 1), grain: r4n(s.grain, 0.05, 0, 1), scale: r4n(s.scale, 1, 0.25, 4), seed: Math.round(r4n(s.seed, 1, 1, 999999)) };
    var pts = (Array.isArray(s.points) ? s.points : []).slice(0, MAXPTS).filter(function (p) { return p && typeof p === 'object'; })
      .map(function (p, i) { return { x: r4n(p.x, 0.5, 0, 1), y: r4n(p.y, 0.5, 0, 1), color: col(p.color) || cs[i % cs.length] }; });
    if (pts.length > 1) o.points = pts;
    /* Colour stops: only when one usable position per colour and not simply even, so gradients without them stay
       byte-for-byte what they were. Out of order: the colours are put in stop order with them. */
    var sp = Array.isArray(s.colors) && cs.length === s.colors.length ? stopPairs(cs, s.stops) : null;
    if (sp) { o.colors = sp.colors; if (sp.stops) o.stops = sp.stops; }
    /* Studio fields: only when set, so classic gradients stay byte-for-byte what they were. */
    if (s.warp != null) o.warp = r4n(s.warp, 0, 0, 1);
    if (s.vignette != null) o.vignette = r4n(s.vignette, 0, 0, 1);
    if (s.grainSize != null) o.grainSize = r4n(s.grainSize, 1, 0.5, 4);
    if (s.noise === 'color' || s.noise === 'mono') o.noise = s.noise;
    ['id', 'palette'].forEach(function (k) { if (typeof s[k] === 'string' && /^[\w-]{1,60}$/.test(s[k])) o[k] = s[k]; });
    if (typeof s.name === 'string' && s.name.trim()) o.name = s.name.replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 60);
    return o;
  }
  /* Before an export: every rich gradient of a page (background and fills), at the export scale. */
  function prepareDoc(d, scale) {
    var L = [], b = d && d.background;
    if (!d) return Promise.resolve(true);
    if (b && b.spec && b.spec.kind === 'rich') L.push({ spec: b.spec, w: d.width, h: d.height });
    (d.layers || []).forEach(function (l) { if (l && l.fill && l.fill.type === 'rich' && l.fill.gradient) L.push({ spec: l.fill.gradient, w: l.w, h: l.h, fill: true }); });
    return prepare(L, scale);
  }

  LE.grad = {
    version: 1, clean: clean, prepareDoc: prepareDoc,
    types: TYPES, type: function (id) { return TYPE[id] || null; },
    palettes: PAL, palette: function (id) { return PALBY[id] || null; }, categories: CATS,
    presets: PRESETS, preset: function (id) { return PREBY[id] || null; }, featured: FEATURED.slice(),
    paint: paint, fillStyle: fillStyle, canvas: canvas, canvasAsync: function (spec, w, h) { return fieldAsync(spec, Math.max(2, Math.round(w)), Math.max(2, Math.round(h)), true); },
    prepare: prepare, pixels: pixels, pixelsAsync: pixelsAsync, pictureUrl: pictureUrl, grainPixels: grainPixels,
    withPalette: withPalette, withType: withType, meshPoints: meshPointsOf, fallback: fallback, harmony: harmony,
    key: keyOf, lab: lab, hex: function (c) { return hexOf(c[0], c[1], c[2]); }, mixLab: mixLab,
    /* While a control is being dragged: drafts only (the full render follows the release). */
    drag: function (on) { DRAG.on = !!on; if (!on) { clearTimeout(upTimer); upTimer = setTimeout(flushJobs, 40); } },
    stats: function () { return { renders: STATS.renders, ms: STATS.ms, last: STATS.last, worker: STATS.worker, workerOk: !!WK && !WKdead, cached: CACHE.length, px: CACHE_PX }; },
    flush: function () { CACHE = []; CACHE_PX = 0; LASTGOOD = {}; },
    caps: CAP,
    /* Gradient Studio (round 3): its nine shapes, 47 grainy looks, taste-led shuffles, CSS, full-size pictures. */
    allTypes: TYPES.concat(MORE_TYPES), studioTypes: STUDIO_TYPES.map(function (id) { return TYPE[id]; }), studioPresets: SPRESETS, studioFeatured: SFEAT.slice(),
    maxPoints: MAXPTS, shuffle: shuffle, randomColors: randomColors, harmonyColors: harmonyColors, css: css, renderCanvas: renderCanvas,
    draftSize: draftSize, fieldSize: fieldSize, drawGrain: drawGrain, normalize: normSpec,
    /* Colour stops: positions along the ramp, for an editor with draggable stops. */
    stopsOf: stopsOf, colorAt: colorAt, addStop: addStop, removeStop: removeStop, moveStop: moveStop, reverse: reverse
  };
  if (typeof module === 'object' && module.exports) module.exports = LE.grad;
  /* As a worker (le-gradients.js loaded with new Worker): compute fields on request, hand the bytes back. */
  if (typeof document === 'undefined' && typeof importScripts === 'function' && typeof postMessage === 'function') {
    global.onmessage = function (e) {
      var d = e.data || {};
      try {
        var px = pixels(d.spec, d.fw, d.fh);
        if (d.grained) bake(px, d.spec, d.fw, d.fh);
        global.postMessage({ id: d.id, buf: px.buffer }, [px.buffer]);
      } catch (err) { global.postMessage({ id: d.id, buf: null }); }
    };
  }
})(typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : typeof globalThis !== 'undefined' ? globalThis : this);

/* JustEdit effect pack "perspective" (Expert, RAW workflow round). Contract: docs/FX-AUTHORING.md.
 *
 *   perspective        Rotate and perspective: straighten, correct converging verticals or horizontals (keystone), shear, fit.
 *   perspective.auto   The action behind the "Auto" buttons: finds straight line segments and fits the sliders to them.
 *
 * The model (own code; the idea of a camera model with rotation, two tilts, shear and an assumed focal length, fitted to detected
 * line segments, is the published method of darktable's "rotate and perspective" module by Ulrich Pegelow):
 *   Coordinates are normalised to the layer box: origin at the centre, x right, y down, half the longer side = 1, so the box is
 *   [-a, a] x [-b, b] with max(a, b) = 1. The same parameters therefore give the same picture at any resolution.
 *   A source point s goes to the output point  o ~ Fit * Aspect * N * T * Kh * Kv * Shear * Rot * s  (homogeneous 3x3):
 *     Rot     in-plane rotation by `rotate` degrees (positive turns the picture clockwise)
 *     Shear   the symmetric shear [[1, k], [k, 1]], k = shear / 200
 *     Kv      a camera tilt about the horizontal axis by tv = vertical * 0.4 degrees, for a pinhole camera of focal length
 *             F = focal / 18 (a 36 mm wide frame is 2 units wide):  y' = (F cos tv * y - F^2 sin tv) / (y sin tv + F cos tv),
 *             x' = F x / (same). Positive values widen the top: they correct verticals that converge upwards.
 *     Kh      the same about the vertical axis by th = horizontal * 0.4 degrees. Positive values widen the left side.
 *     T, N    move the picture centre back to the centre and scale so the area at the centre is kept
 *     Aspect  diag(sqrt(aspect), 1 / sqrt(aspect))
 *     Fit     a uniform scale about the centre: 'none' 1; 'auto' the largest centred rectangle of the box's own shape that lies
 *             inside the warped picture fills the box (no empty corners); 'keep' the whole warped picture fits inside the box.
 *   If the tilts would put the vanishing line too close to the picture (the depth of a corner under 0.15 of the centre's), both
 *   tilts are reduced by tenths until it does not: every parameter set gives a convex picture.
 *   The shader walks the inverse per output pixel and samples with Catmull-Rom (16 taps, limited to the range of the four nearest
 *   texels so nothing rings); outside the source is transparent, with a one-pixel soft edge.
 */
(function (global) {
  'use strict';
  var LE = global.LE, FX = LE && LE.fx;
  if (!FX || !FX.register) return;

  var GPU = { needs: ['webgl2'], wants: ['webgl-float'], memoryMB: 60 };
  var DEG = Math.PI / 180, TILT = 0.4, MIN_DEPTH = 0.15, FIT_MARGIN = 1.001;
  var DEFAULTS = { rotate: 0, vertical: 0, horizontal: 0, shear: 0, focal: 28, fit: 'none', aspect: 1 };

  /* ---------- 3x3 matrices, row-major ---------- */
  function mul(A, B) {
    var o = new Array(9), r, c;
    for (r = 0; r < 3; r++) for (c = 0; c < 3; c++) o[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c];
    return o;
  }
  function inv(m) {
    var a = m[0], b = m[1], c = m[2], d = m[3], e = m[4], f = m[5], g = m[6], h = m[7], i = m[8];
    var A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C;
    if (!(Math.abs(det) > 1e-300)) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
    return [A / det, (c * h - b * i) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, (c * d - a * f) / det, C / det, (b * g - a * h) / det, (a * e - b * d) / det];
  }
  function num(v, lo, hi, d) { v = +v; return v === v && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; }
  function clean(p) {
    p = p || {};
    return {
      rotate: num(p.rotate, -45, 45, 0), vertical: num(p.vertical, -100, 100, 0), horizontal: num(p.horizontal, -100, 100, 0), shear: num(p.shear, -100, 100, 0),
      focal: num(p.focal, 10, 300, 28), fit: p.fit === 'auto' || p.fit === 'keep' ? p.fit : 'none', aspect: num(p.aspect, 0.5, 2, 1)
    };
  }
  function shape(box) {
    var w = box && box.w > 0 ? +box.w : 3, h = box && box.h > 0 ? +box.h : 2, half = Math.max(w, h) / 2;
    return { w: w, h: h, half: half, a: w / 2 / half, b: h / 2 / half };
  }

  /* Rotation, shear and the two tilts, centred and with unit area scale at the centre (no aspect, no fit). Normalised coordinates. */
  function core(rot, v, h, sh, focal, a, b) {
    var F = focal / 18, r = rot * DEG, c = Math.cos(r), s = Math.sin(r), k = sh / 200;
    var A = [c + k * s, k * c - s, 0, k * c + s, c - k * s, 0, 0, 0, 1];
    var tv = v * TILT * DEG, th = h * TILT * DEG, M, n, ok, w0, x, y;
    for (n = 0; n < 60; n++) {
      M = A;
      if (tv !== 0) M = mul([F, 0, 0, 0, F * Math.cos(tv), -F * F * Math.sin(tv), 0, Math.sin(tv), F * Math.cos(tv)], M);
      if (th !== 0) M = mul([F * Math.cos(th), 0, -F * F * Math.sin(th), 0, F, 0, Math.sin(th), 0, F * Math.cos(th)], M);
      w0 = M[8]; ok = w0 > 0;
      for (x = -1; ok && x <= 1; x += 2) for (y = -1; y <= 1; y += 2) if (!((M[6] * x * a + M[7] * y * b + M[8]) / w0 >= MIN_DEPTH)) ok = false;
      if (ok) break;
      tv *= 0.9; th *= 0.9;
    }
    /* centre back to the centre, w = 1 there, unit area scale there */
    M = mul([1, 0, -M[2] / M[8], 0, 1, -M[5] / M[8], 0, 0, 1], M);
    var q = M[8], i; for (i = 0; i < 9; i++) M[i] /= q;
    var det = Math.abs(M[0] * M[4] - M[1] * M[3]), z = det > 1e-12 ? 1 / Math.sqrt(det) : 1;
    for (i = 0; i < 6; i++) M[i] *= z;
    return M;
  }
  function ptN(M, x, y) { var w = M[6] * x + M[7] * y + M[8]; return [(M[0] * x + M[1] * y + M[2]) / w, (M[3] * x + M[4] * y + M[5]) / w, w]; }

  /* The whole map for a parameter set and a box, or null when it is the identity. → { M, inv, s: shape } (normalised coordinates). */
  function plan(p0, box) {
    var p = clean(p0);
    if (p.rotate === 0 && p.vertical === 0 && p.horizontal === 0 && p.shear === 0 && p.aspect === 1) return null;
    var S = shape(box), a = S.a, b = S.b, M = core(p.rotate, p.vertical, p.horizontal, p.shear, p.focal, a, b), ar = Math.sqrt(p.aspect), i, k = 1;
    for (i = 0; i < 3; i++) { M[i] *= ar; M[3 + i] /= ar; }
    if (p.fit !== 'none') {
      var Q = [ptN(M, -a, -b), ptN(M, a, -b), ptN(M, a, b), ptN(M, -a, b)];
      if (p.fit === 'keep') {
        var mx = 0, my = 0;
        Q.forEach(function (c) { mx = Math.max(mx, Math.abs(c[0])); my = Math.max(my, Math.abs(c[1])); });
        k = Math.min(a / Math.max(mx, 1e-9), b / Math.max(my, 1e-9));
      } else {
        /* the largest t with the rectangle t * [-a, a] x [-b, b] inside the convex quad: for each edge n.x + d >= 0 (d > 0 at the centre) */
        var t = Infinity;
        for (i = 0; i < 4; i++) {
          var P0 = Q[i], P1 = Q[(i + 1) % 4], nx = -(P1[1] - P0[1]), ny = P1[0] - P0[0], d = -(nx * P0[0] + ny * P0[1]);
          if (d < 0) { nx = -nx; ny = -ny; d = -d; }
          t = Math.min(t, d / Math.max(Math.abs(nx) * a + Math.abs(ny) * b, 1e-12));
        }
        k = t > 1e-6 && isFinite(t) ? FIT_MARGIN / t : 1;
      }
      for (i = 0; i < 6; i++) M[i] *= k;
    }
    return { M: M, inv: inv(M), s: S, p: p };
  }
  /* The same in document pixels of the box (source point → output point), row-major. */
  function matrix(p, box) {
    var S = shape(box), q = plan(p, box);
    if (!q) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
    var D = [S.half, 0, S.w / 2, 0, S.half, S.h / 2, 0, 0, 1], m = mul(mul(D, q.M), inv(D)), i, z = m[8];
    for (i = 0; i < 9; i++) m[i] /= z;
    return m;
  }
  /* The furthest any output pixel reads from its own place, in normalised units: only pixels whose source is inside the picture read. */
  function reach(q) {
    var a = q.s.a, b = q.s.b, I = q.inv, N = 32, i, j, m = 0;
    for (j = 0; j <= N; j++) for (i = 0; i <= N; i++) {
      var x = -a + 2 * a * i / N, y = -b + 2 * b * j / N, w = I[6] * x + I[7] * y + I[8];
      if (!(w > 1e-6)) continue;
      var sx = Math.min(a, Math.max(-a, (I[0] * x + I[1] * y + I[2]) / w)), sy = Math.min(b, Math.max(-b, (I[3] * x + I[4] * y + I[5]) / w));
      m = Math.max(m, Math.sqrt((sx - x) * (sx - x) + (sy - y) * (sy - y)));
    }
    return m;
  }

  var GLSL = [
    'uniform mat3 u_hi; uniform vec4 u_n;',   /* u_n: half the longer side (document pixels), 1 for Catmull-Rom, unused, unused */
    'vec4 fx(){ vec2 P = docPos(); vec3 q = u_hi * vec3((P - 0.5 * u_box) / u_n.x, 1.0);',
    '  vec2 S = q.xy / max(q.z, 1e-6) * u_n.x + 0.5 * u_box; vec2 fw = max(fwidth(S), vec2(1e-4));',
    '  if (q.z <= 1e-5) return vec4(0.0);',
    '  vec2 e = clamp(S / fw + 1.0, 0.0, 1.0) * clamp((u_box - S) / fw + 1.0, 0.0, 1.0); float cov = e.x * e.y;',
    '  if (cov <= 0.0) return vec4(0.0);',
    '  vec2 uv = v_uv + docToUV(clamp(S, vec2(0.0), u_box) - P);',
    '  if (u_n.y < 0.5) return texture(u_src, uv) * cov;',
    '  vec2 rs = vec2(textureSize(u_src, 0)), t = uv * rs - 0.5, b0 = floor(t), f = t - b0, ir = 1.0 / rs;',
    '  vec4 wx = vec4(f.x * (-0.5 + f.x * (1.0 - 0.5 * f.x)), 1.0 + f.x * f.x * (-2.5 + 1.5 * f.x), f.x * (0.5 + f.x * (2.0 - 1.5 * f.x)), f.x * f.x * (-0.5 + 0.5 * f.x));',
    '  vec4 wy = vec4(f.y * (-0.5 + f.y * (1.0 - 0.5 * f.y)), 1.0 + f.y * f.y * (-2.5 + 1.5 * f.y), f.y * (0.5 + f.y * (2.0 - 1.5 * f.y)), f.y * f.y * (-0.5 + 0.5 * f.y));',
    '  vec4 acc = vec4(0.0), lo = vec4(1e30), hi = vec4(-1e30);',
    '  for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) { vec4 c = texture(u_src, (b0 + vec2(float(i), float(j)) - 0.5) * ir); acc += c * (wx[i] * wy[j]);',
    '    if (i > 0 && i < 3 && j > 0 && j < 3) { lo = min(lo, c); hi = max(hi, c); } }',
    '  return clamp(acc, lo, hi) * cov; }'
  ].join('\n');

  FX.register({
    id: 'perspective', name: 'Perspective', group: 'geometry', version: 1, space: 'linear',
    params: {
      rotate: { type: 'number', min: -45, max: 45, default: 0, step: 0.1, unit: 'deg', label: 'Rotate', help: 'Turns the picture about its centre. Positive is clockwise.' },
      vertical: { type: 'number', min: -100, max: 100, default: 0, step: 1, label: 'Vertical', help: 'Corrects vertical lines that lean together. Positive widens the top, for a building photographed from below.' },
      horizontal: { type: 'number', min: -100, max: 100, default: 0, step: 1, label: 'Horizontal', help: 'Corrects horizontal lines that run together. Positive widens the left side.' },
      shear: { type: 'number', min: -100, max: 100, default: 0, step: 1, label: 'Shear', help: 'Slants verticals and horizontals against each other, for the skew left after both corrections.' },
      focal: { type: 'number', min: 10, max: 300, default: 28, step: 1, label: 'Focal length (35 mm)', help: 'The lens the perspective model assumes, as a 35 mm equivalent. Only matters with Vertical or Horizontal.' },
      fit: { type: 'choice', options: [{ value: 'none', label: 'Off' }, { value: 'auto', label: 'Fill the frame' }, { value: 'keep', label: 'Keep the whole picture' }], default: 'none', label: 'Fit' },
      aspect: { type: 'number', min: 0.5, max: 2, default: 1, step: 0.01, label: 'Stretch', help: 'Above 1 makes the picture wider and lower, below 1 narrower and taller.' }
    },
    radius: function (p, scale, box) {
      var bx = box && box.w > 0 && box.h > 0 ? box : { w: 6000, h: 4000 }, q = plan(p, bx);
      if (!q) return 0;
      return Math.ceil(reach(q) * 1.03 * q.s.half * (scale > 0 ? scale : 1)) + 4;
    },
    passes: function (g, p) {
      var q = plan(p, g.box);
      if (!q) return;
      return g.pass(GLSL, { u_hi: q.inv, u_n: [q.s.half, g.draft ? 0 : 1, 0, 0] });
    },
    support: GPU,
    ui: {
      section: 'Geometry', order: 10, keywords: ['keystone', 'straighten', 'horizon', 'upright', 'tilt', 'rotate', 'lens shift', 'converging lines', 'skew'],
      controls: [
        { action: 'perspective.auto', label: 'Auto: vertical lines', args: { mode: 'vertical' } },
        { action: 'perspective.auto', label: 'Auto: horizontal lines', args: { mode: 'horizontal' } },
        { action: 'perspective.auto', label: 'Auto: both', args: { mode: 'full' } },
        { action: 'perspective.auto', label: 'Straighten horizon', args: { mode: 'rotate' } },
        { heading: 'Straighten' }, 'rotate',
        { heading: 'Perspective' }, 'vertical', 'horizontal', 'shear', 'focal',
        { heading: 'Frame' }, 'fit', 'aspect'
      ]
    },
    agent: {
      summary: 'Rotates the picture and corrects perspective with a camera model: converging verticals (keystone), converging horizontals, shear, with an assumed focal length. One 3x3 homography in coordinates of the layer box, so the same values give the same picture at any size. fit "auto" scales up until no empty corner is left, "keep" scales down until the whole warped picture shows. The action perspective.auto (args.mode: vertical, horizontal, full, rotate) finds straight lines in the photo and returns the values; LE.fx.perspective.analyze(image, mode) does the same for a canvas.',
      like: 'the rotate and perspective module of raw developers (Upright, keystone correction)',
      tips: [
        'Building shot from below, walls leaning inwards at the top: vertical +20 to +60, fit "auto"; set focal to the lens used (24 to 35 for a phone main camera) so the building does not look stretched, or lower aspect a little.',
        'Tilted horizon: rotate by the tilt (a horizon that drops to the right by 2 degrees needs rotate -2), fit "auto". Mode "rotate" of the action measures it.',
        'Facade or shop front shot from the side, its far end smaller: horizontal +-20 to +-60 (positive widens the left), then vertical if the camera also looked up; mode "full" fits both and shear.',
        'Document or whiteboard photographed at an angle: run the action with mode "full", fit "auto", then crop to the page; aspect corrects a page that comes out too wide or too tall.',
        'Pitfalls: strong values enlarge one side, which softens it; fit "auto" crops, so leave room around the subject when shooting; put this effect before vignettes and grain.'
      ],
      example: { type: 'perspective', p: { rotate: -0.8, vertical: 38, focal: 26, fit: 'auto' } }
    }
  });

  /* ================================================================== line segments
     A reduced grey copy (longer side about 1000 pixels), a light blur, 2x2 gradients, then regions of connected pixels whose
     gradient direction agrees within 22.5 degrees, grown from the strongest pixels first (the region-growing idea of the LSD
     detector, von Gioi et al. 2010, without its statistical validation). A region becomes a segment when its pixels lie in a long,
     thin, well-filled rectangle about their principal axis: texture gives short or fat regions, which are dropped. */
  var MAX_SIDE = 1000, GRAD_MIN = 5.2, COS_TOL = Math.cos(22.5 * DEG), MAX_SEGS = 600;

  function makeCanvas(w, h) {
    if (typeof global.OffscreenCanvas === 'function') { try { return new global.OffscreenCanvas(w, h); } catch (e) { /* fall through */ } }
    var c = global.document.createElement('canvas'); c.width = w; c.height = h; return c;
  }
  /* imageLike: a canvas, an image, an ImageBitmap, ImageData or { data (RGBA bytes), width, height }. crop: { x, y, w, h } fractions. */
  function grayOf(img, crop, maxSide) {
    var src = img, iw, ih;
    if (img && img.data && img.width > 0 && img.height > 0 && !img.getContext) {
      iw = img.width; ih = img.height;
      var id = typeof global.ImageData === 'function' && img instanceof global.ImageData ? img : new global.ImageData(new Uint8ClampedArray(img.data.buffer ? img.data : Uint8ClampedArray.from(img.data)), iw, ih);
      src = makeCanvas(iw, ih); src.getContext('2d').putImageData(id, 0, 0);
    } else { iw = img.naturalWidth || img.videoWidth || img.width; ih = img.naturalHeight || img.videoHeight || img.height; }
    if (!(iw > 0 && ih > 0)) return null;
    var cx = 0, cy = 0, cw = iw, ch = ih;
    if (crop && crop.w > 0 && crop.h > 0) { cx = num(crop.x, 0, 1, 0) * iw; cy = num(crop.y, 0, 1, 0) * ih; cw = Math.min(iw - cx, num(crop.w, 0, 1, 1) * iw); ch = Math.min(ih - cy, num(crop.h, 0, 1, 1) * ih); }
    if (!(cw >= 1 && ch >= 1)) return null;
    var k = Math.min(1, (maxSide || MAX_SIDE) / Math.max(cw, ch)), w = Math.max(1, Math.round(cw * k)), h = Math.max(1, Math.round(ch * k));
    var c = makeCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(src, cx, cy, cw, ch, 0, 0, w, h);
    var d = x.getImageData(0, 0, w, h).data, n = w * h, g = new Float32Array(n), i, o, al;
    for (i = 0, o = 0; i < n; i++, o += 4) { al = d[o + 3] / 255; g[i] = (0.299 * d[o] + 0.587 * d[o + 1] + 0.114 * d[o + 2]) * al + 128 * (1 - al); }
    return { data: g, w: w, h: h };
  }
  function blur121(g, w, h) {
    var t = new Float32Array(w * h), x, y, r, i;
    for (y = 0; y < h; y++) { r = y * w; t[r] = (3 * g[r] + g[r + (w > 1 ? 1 : 0)]) / 4; for (x = 1; x < w - 1; x++) { i = r + x; t[i] = (g[i - 1] + 2 * g[i] + g[i + 1]) / 4; } if (w > 1) t[r + w - 1] = (g[r + w - 2] + 3 * g[r + w - 1]) / 4; }
    for (x = 0; x < w; x++) { g[x] = (3 * t[x] + t[x + (h > 1 ? w : 0)]) / 4; if (h > 1) g[(h - 1) * w + x] = (t[(h - 2) * w + x] + 3 * t[(h - 1) * w + x]) / 4; }
    for (y = 1; y < h - 1; y++) { r = y * w; for (x = 0; x < w; x++) { i = r + x; g[i] = (t[i - w] + 2 * t[i] + t[i + w]) / 4; } }
  }
  /* → [{ x1, y1, x2, y2, len, width }] in pixels of the grey image (continuous coordinates), longest first. */
  function detect(gray, w, h) {
    var n = w * h, ux = new Float32Array(n), uy = new Float32Array(n), mag = new Float32Array(n), used = new Uint8Array(n);
    var x, y, i, maxM = 0, cnt = 0;
    for (y = 0; y < h - 1; y++) for (x = 0; x < w - 1; x++) {
      i = y * w + x;
      var a = gray[i], b = gray[i + 1], c = gray[i + w], d = gray[i + w + 1], gx = (b + d - a - c) * 0.5, gy = (c + d - a - b) * 0.5, m = Math.sqrt(gx * gx + gy * gy);
      if (m >= GRAD_MIN) { mag[i] = m; ux[i] = gx / m; uy[i] = gy / m; if (m > maxM) maxM = m; cnt++; }
    }
    if (!cnt) return [];
    /* strongest first: a counting sort into 512 bins */
    var NB = 512, bins = new Int32Array(NB + 1), order = new Int32Array(cnt), kb = (NB - 1) / maxM, bidx;
    for (i = 0; i < n; i++) if (mag[i] > 0) bins[NB - 1 - ((mag[i] * kb) | 0)]++;
    var acc = 0, t; for (i = 0; i < NB; i++) { t = bins[i]; bins[i] = acc; acc += t; }
    for (i = 0; i < n; i++) if (mag[i] > 0) { bidx = NB - 1 - ((mag[i] * kb) | 0); order[bins[bidx]++] = i; }
    var reg = new Int32Array(cnt), minLen = Math.max(16, 0.03 * Math.max(w, h)), out = [], DX = [-1, 0, 1, -1, 1, -1, 0, 1], DY = [-1, -1, -1, 0, 0, 1, 1, 1];
    for (var s = 0; s < cnt; s++) {
      var seed = order[s];
      if (used[seed]) continue;
      var rn = 0, sx = ux[seed], sy = uy[seed], nrm = 1, p, q, k, px, py, qx, qy;
      reg[rn++] = seed; used[seed] = 1;
      for (i = 0; i < rn; i++) {
        p = reg[i]; px = p % w; py = (p - px) / w;
        for (k = 0; k < 8; k++) {
          qx = px + DX[k]; qy = py + DY[k];
          if (qx < 0 || qy < 0 || qx >= w || qy >= h) continue;
          q = qy * w + qx;
          if (used[q] || !(mag[q] > 0)) continue;
          if (ux[q] * sx + uy[q] * sy < COS_TOL * nrm) continue;
          used[q] = 1; reg[rn++] = q; sx += ux[q]; sy += uy[q]; nrm = Math.sqrt(sx * sx + sy * sy);
        }
      }
      if (rn < minLen) continue;
      /* The line through the region: its principal axis, weighted by gradient strength, fitted three times, each time over the
         pixels within 2.5 standard deviations (+1) of the last line, so a speck that grew onto the edge does not turn or fatten it.
         Straight means a small spread across the line; filled means about as many pixels as a strip of that spread holds. */
      var band = Infinity, mx = 0, my = 0, dx = 1, dy = 0, sig = 0, pass, W, wt, ex, ey, tt, ixx, iyy, ixy, cxn, cyn;
      for (pass = 0; pass < 3; pass++) {
        W = 0; cxn = 0; cyn = 0;
        for (i = 0; i < rn; i++) { p = reg[i]; px = p % w; py = (p - px) / w; if (Math.abs((py - my) * dx - (px - mx) * dy) > band) continue; wt = mag[p]; W += wt; cxn += wt * px; cyn += wt * py; }
        if (!(W > 0)) break;
        cxn /= W; cyn /= W; ixx = 0; iyy = 0; ixy = 0;
        for (i = 0; i < rn; i++) { p = reg[i]; px = p % w; py = (p - px) / w; if (Math.abs((py - my) * dx - (px - mx) * dy) > band) continue; wt = mag[p]; ex = px - cxn; ey = py - cyn; ixx += wt * ex * ex; iyy += wt * ey * ey; ixy += wt * ex * ey; }
        var th = 0.5 * Math.atan2(2 * ixy, ixx - iyy), ndx = Math.cos(th), ndy = Math.sin(th);
        sig = Math.sqrt(Math.max(0, (ixx * ndy * ndy - 2 * ixy * ndx * ndy + iyy * ndx * ndx) / W));
        mx = cxn; my = cyn; dx = ndx; dy = ndy; band = 2.5 * sig + 1;
      }
      if (!(W > 0)) continue;
      var l0 = 1e9, l1 = -1e9, l, inb = 0;
      for (i = 0; i < rn; i++) { p = reg[i]; px = p % w; py = (p - px) / w; ex = px - mx; ey = py - my; tt = ey * dx - ex * dy; if (Math.abs(tt) > band) continue; inb++; l = ex * dx + ey * dy; if (l < l0) l0 = l; if (l > l1) l1 = l; }
      var len = l1 - l0, wid = Math.max(1, 3.4641 * sig);
      if (len < minLen || sig > 1.5 + len / 150 || inb < 0.6 * len * wid) continue;
      /* the 2x2 gradient of pixel (x, y) sits at the corner (x + 1, y + 1) in continuous coordinates */
      var X1 = mx + dx * l0 + 1, Y1 = my + dy * l0 + 1, X2 = mx + dx * l1 + 1, Y2 = my + dy * l1 + 1, B = 2.5;
      if ((X1 < B && X2 < B) || (Y1 < B && Y2 < B) || (X1 > w - B && X2 > w - B) || (Y1 > h - B && Y2 > h - B)) continue;   /* the picture's own edge, or a border */
      out.push({ x1: X1, y1: Y1, x2: X2, y2: Y2, len: len, width: wid });
    }
    out.sort(function (A, B2) { return B2.len - A.len; });
    return out.length > MAX_SEGS ? out.slice(0, MAX_SEGS) : out;
  }

  /* ================================================================== fit
     Each chosen segment should come out vertical (or horizontal). The error of one is the sine of its angle from that axis after
     the map; errors go through a robust loss e^2 / (e^2 + s^2) weighted by length, minimised with Nelder-Mead from a grid of
     starts while s shrinks from 8 to 0.4 degrees (so the largest group of agreeing lines wins and the rest stop counting), then
     plain least squares over the lines within 1.2 degrees. */
  function nelder(f, x0, step, maxIt) {
    var n = x0.length, S = [], i, j, it;
    function mk(x) { return { x: x, f: f(x) }; }
    S.push(mk(x0.slice()));
    for (i = 0; i < n; i++) { var x = x0.slice(); x[i] += step[i]; S.push(mk(x)); }
    function comb(a, A, b, B) { var o = new Array(n); for (var z = 0; z < n; z++) o[z] = a * A[z] + b * B[z]; return o; }
    for (it = 0; it < maxIt; it++) {
      S.sort(function (A, B) { return A.f - B.f; });
      if (Math.abs(S[n].f - S[0].f) < 1e-12 && it > 2 * n) break;
      var c = new Array(n); for (j = 0; j < n; j++) { c[j] = 0; for (i = 0; i < n; i++) c[j] += S[i].x[j] / n; }
      var worst = S[n], r = mk(comb(2, c, -1, worst.x));
      if (r.f < S[0].f) { var e = mk(comb(3, c, -2, worst.x)); S[n] = e.f < r.f ? e : r; }
      else if (r.f < S[n - 1].f) S[n] = r;
      else {
        var k = mk(r.f < worst.f ? comb(1.5, c, -0.5, worst.x) : comb(0.5, c, 0.5, worst.x));
        if (k.f < Math.min(r.f, worst.f)) S[n] = k;
        else for (i = 1; i <= n; i++) S[i] = mk(comb(0.5, S[0].x, 0.5, S[i].x));
      }
    }
    S.sort(function (A, B) { return A.f - B.f; });
    return S[0];
  }
  var MODES = { rotate: ['rotate'], vertical: ['rotate', 'vertical'], horizontal: ['rotate', 'horizontal'], full: ['rotate', 'vertical', 'horizontal', 'shear'] };
  var LIMIT = { rotate: 45, vertical: 100, horizontal: 100, shear: 100 }, PRIOR = { rotate: 0.08, vertical: 0.12, horizontal: 0.12, shear: 0.25 }, STEP = { rotate: 2, vertical: 12, horizontal: 12, shear: 8 };

  /* segs: [{ x1, y1, x2, y2 }] in normalised box coordinates. → { p, used, mode } or null. Marks seg.kind and seg.used. */
  function fit(segs, mode, focal, a, b) {
    var lim = mode === 'rotate' ? 20 : 35, V = [], H = [];
    segs.forEach(function (s) {
      var dx = s.x2 - s.x1, dy = s.y2 - s.y1, L = Math.sqrt(dx * dx + dy * dy), ang = Math.atan2(Math.abs(dx), Math.abs(dy)) / DEG;
      s.nlen = L; s.kind = ang < lim ? 'v' : ang > 90 - lim ? 'h' : ''; s.used = false;
      if (s.kind === 'v') V.push(s); else if (s.kind === 'h') H.push(s);
    });
    if (mode === 'full' && !H.length) mode = 'vertical';
    if (mode === 'full' && !V.length) mode = 'horizontal';
    var set = mode === 'vertical' ? V : mode === 'horizontal' ? H : V.concat(H);
    if (!set.length) return null;
    var search = set.slice().sort(function (A, B) { return B.nlen - A.nlen; }).slice(0, 240), all = 0, tol = Math.sin(1.2 * DEG);
    var SIG = [8, 3, 1, 0.4].map(function (d) { return Math.sin(d * DEG); });
    set.forEach(function (s) { all += s.nlen; });
    function errOf(M, s) {
      var w1 = M[6] * s.x1 + M[7] * s.y1 + M[8], w2 = M[6] * s.x2 + M[7] * s.y2 + M[8];
      var dx = (M[0] * s.x2 + M[1] * s.y2 + M[2]) / w2 - (M[0] * s.x1 + M[1] * s.y1 + M[2]) / w1, dy = (M[3] * s.x2 + M[4] * s.y2 + M[5]) / w2 - (M[3] * s.x1 + M[4] * s.y1 + M[5]) / w1;
      var L = Math.sqrt(dx * dx + dy * dy);
      return L > 1e-12 ? (s.kind === 'v' ? dx : dy) / L : 1;
    }
    /* one model: the parameters in keys are free, the others stay 0 */
    function solve(keys) {
      var n = keys.length;
      function vals(x) { var o = { rotate: 0, vertical: 0, horizontal: 0, shear: 0 }; keys.forEach(function (k, i) { o[k] = Math.max(-LIMIT[k], Math.min(LIMIT[k], x[i])); }); return o; }
      function mat(x) { var o = vals(x); return core(o.rotate, o.vertical, o.horizontal, o.shear, focal, a, b); }
      function cost(list, sig, plain) {
        var s2 = sig * sig;
        return function (x) {
          var M = mat(x), sum = 0, W = 0, i, e, pen = 0;
          for (i = 0; i < list.length; i++) { e = errOf(M, list[i]); e *= e; sum += list[i].nlen * (plain ? e : e / (e + s2)); W += list[i].nlen; }
          keys.forEach(function (k, j) { var ex = Math.abs(x[j]) - LIMIT[k]; if (ex > 0) pen += ex * ex; pen += (plain ? 1e-9 : PRIOR[k]) * (x[j] / LIMIT[k]) * (x[j] / LIMIT[k]); });
          return sum / W + pen;
        };
      }
      var steps = keys.map(function (k) { return STEP[k]; }), starts = [[]], T = [-40, 0, 40];
      keys.forEach(function (k) {
        var opts = k === 'rotate' ? (n === 1 ? [-10, -5, 0, 5, 10] : n === 2 ? [-6, 0, 6] : [-5, 0, 5]) : k === 'shear' ? [0] : T, next = [];
        starts.forEach(function (st) { opts.forEach(function (v) { next.push(st.concat([v])); }); });
        starts = next;
      });
      var first = starts.map(function (x0) { return nelder(cost(search, SIG[0]), x0, steps, 50 * n); }).sort(function (A, B) { return A.f - B.f; });
      var best = null;
      first.slice(0, 3).forEach(function (c) {
        var x = c.x, r = c, i;
        for (i = 1; i < SIG.length; i++) { r = nelder(cost(search, SIG[i]), x, steps.map(function (s) { return s / (i * 2); }), 70 * n); x = r.x; }
        if (!best || r.f < best.f) best = r;
      });
      var x = best.x, M = mat(x), inl = set.filter(function (s) { return Math.abs(errOf(M, s)) < tol; });
      if (inl.length > n) {
        x = nelder(cost(inl, 1, true), x, steps.map(function (s) { return s / 10; }), 90 * n).x; M = mat(x);
        inl = set.filter(function (s) { return Math.abs(errOf(M, s)) < tol; });
      }
      /* how well the lines agree: 1 when every line is within a fraction of a degree, by length */
      var score = 0, s2 = SIG[3] * SIG[3], total = 0;
      set.forEach(function (s) { var e = errOf(M, s); score += s.nlen * s2 / (e * e + s2); });
      inl.forEach(function (s) { total += s.nlen; });
      return { o: vals(x), inl: inl, score: score / all, share: total / all, total: total, n: n };
    }
    /* The simplest model that explains the lines nearly as well as the richest wins: a level horizon over a fence that runs
       away is a rotation, not a tilt. */
    var models = mode === 'rotate' ? [['rotate']] : mode === 'full' ? [['rotate'], ['rotate', 'vertical'], ['rotate', 'horizontal'], MODES.full] : [['rotate'], MODES[mode]];
    var sols = models.map(solve), top = 0, pick = null;
    sols.forEach(function (r) { top = Math.max(top, r.score); });
    sols.forEach(function (r) { if (!pick && r.score >= 0.85 * top) pick = r; });
    var nv = 0, nh = 0;
    pick.inl.forEach(function (s) { s.used = true; if (s.kind === 'v') nv++; else nh++; });
    /* enough to trust: lines that agree are a fair share of all candidates and long enough together; three lines for a tilt */
    if (pick.total < 0.3 || pick.share < (mode === 'rotate' ? 0.2 : 0.3) || (pick.n > 1 && pick.inl.length < 3) || (pick.n > 2 && (nv < 2 || nh < 2))) return null;
    var o = pick.o;
    return { p: { rotate: Math.round(o.rotate * 100) / 100, vertical: Math.round(o.vertical * 100) / 100, horizontal: Math.round(o.horizontal * 100) / 100, shear: Math.round(o.shear * 100) / 100, fit: 'auto' }, used: pick.inl.length, mode: mode, share: pick.share };
  }

  var NONE = 'No straight lines found to straighten.';
  /* LE.fx.perspective.analyze(imageLike, mode, opts) → { p, segments, used, message, ms }
       mode   'vertical' (rotation + vertical) | 'horizontal' (rotation + horizontal) | 'full' (all four) | 'rotate' (rotation only)
       opts   { box: { w, h } the layer box when its shape differs from the picture's, crop: { x, y, w, h } fractions, focal: 28, maxSide: 1000 }
       p         { rotate, vertical, horizontal, shear, fit: 'auto' }, or null when nothing usable was found (message says so)
       segments  [{ x1, y1, x2, y2 (fractions of the box), len (fraction of the longer side), kind: 'v' | 'h' | '', used }]
       used      how many segments agree with the answer */
  function analyze(img, mode, opts) {
    opts = opts || {};
    var t0 = global.performance && global.performance.now ? global.performance.now() : Date.now();
    mode = MODES[mode] ? mode : 'vertical';
    var G = img ? grayOf(img, opts.crop, opts.maxSide) : null;
    function done(r) { r.ms = Math.round(((global.performance && global.performance.now ? global.performance.now() : Date.now()) - t0) * 10) / 10; return r; }
    if (!G) return done({ p: null, segments: [], used: 0, message: 'There is no picture to read.' });
    blur121(G.data, G.w, G.h);
    var raw = detect(G.data, G.w, G.h), S = shape(opts.box && opts.box.w > 0 && opts.box.h > 0 ? opts.box : { w: G.w, h: G.h });
    var segs = raw.map(function (s) {
      var fx1 = s.x1 / G.w, fy1 = s.y1 / G.h, fx2 = s.x2 / G.w, fy2 = s.y2 / G.h;
      return { fx1: fx1, fy1: fy1, fx2: fx2, fy2: fy2, x1: (fx1 - 0.5) * 2 * S.a, y1: (fy1 - 0.5) * 2 * S.b, x2: (fx2 - 0.5) * 2 * S.a, y2: (fy2 - 0.5) * 2 * S.b };
    });
    var r = segs.length ? fit(segs, mode, num(opts.focal, 10, 300, 28), S.a, S.b) : null;
    var list = segs.map(function (s) { return { x1: s.fx1, y1: s.fy1, x2: s.fx2, y2: s.fy2, len: (s.nlen || 0) / 2, kind: s.kind || '', used: !!(r && s.used) }; });
    if (!r) return done({ p: null, segments: list, used: 0, message: NONE });
    return done({ p: r.p, segments: list, used: r.used, mode: r.mode, share: Math.round(r.share * 1000) / 1000, message: r.mode === 'rotate' ? 'Straightened with ' + r.used + (r.used === 1 ? ' line.' : ' lines.') : 'Perspective set from ' + r.used + ' lines.' });
  }

  FX.actions.register({
    id: 'perspective.auto', label: 'Auto perspective', kind: 'apply', needs: ['image'],
    summary: 'Finds straight lines in the photo and sets rotate, vertical, horizontal and shear so they stand upright or lie level.',
    args: { mode: 'vertical (rotation and vertical lines, the default), horizontal, full (both and shear) or rotate (the horizon only)' },
    run: function (ctx) {
      if (!ctx.image) return { message: 'This layer has no photo to read.' };
      var layer = ctx.layer || {}, mode = ctx.args && MODES[ctx.args.mode] ? ctx.args.mode : 'vertical';
      /* A camera RAW layer knows its lens (layer.raw.lens.focal35, read from the file): while the entry's focal length is the
         default, the auto fit uses the real one, narrowed by the crop, and stores it with the answer. */
      var focal = ctx.p && ctx.p.focal, lens = layer.raw && layer.raw.lens, f35 = lens && Number(lens.focal35), cr = layer.crop;
      if ((focal == null || focal === DEFAULTS.focal) && f35 > 0) {
        var k = cr && cr.w > 0 && cr.h > 0 ? Math.max(Math.min(1, cr.w), Math.min(1, cr.h)) : 1;
        focal = Math.round(Math.max(10, Math.min(300, f35 / Math.max(0.05, k))));
      }
      var r = analyze(ctx.image, mode, { box: layer.w > 0 && layer.h > 0 ? { w: layer.w, h: layer.h } : null, crop: cr || null, focal: focal });
      if (r.p && focal != null && focal !== (ctx.p && ctx.p.focal)) r.p.focal = focal;
      return r.p ? { p: r.p, message: r.message } : { message: r.message };
    }
  });

  FX.perspective = { matrix: matrix, analyze: analyze, defaults: function () { return Object.assign({}, DEFAULTS); } };
})(window);

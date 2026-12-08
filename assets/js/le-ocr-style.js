/* JustEdit: text style from page pixels, paragraph shape, and background rebuild under text
   (docs/superpowers/specs/2026-11-23-paddle-ocr-editable-office-design.md, sections 4.1 and 4.2; plan contract C2).
   Pure canvas-2D code with no dependencies. It reads the page once, works on typed arrays, and renders candidate fonts
   into one small reusable canvas. Fonts come from LE.fonts when the studio has them (ready() loads Arimo, Tinos and a
   monospace face); otherwise the generic serif, sans-serif and monospace stand in and the names are still Arimo, Tinos
   and Cousine, the metric-compatible families the editors retype with. No text is logged.

   LE.ocrStyle.analyze(canvas, lines, { dpi, fonts }) -> { lines:[LineStyle + words:[overrides]], page:{ family, bodySize, paper } }
     lines: [{ text, quad | bbox, words:[{ text, quad | bbox }], baseline? }] in canvas pixels.
     LineStyle.size is in points (pixels x 72 / dpi; dpi defaults to 72, so points equal pixels); sizePx is the pixel size.
   LE.ocrStyle.paragraphs(lines, styles, { width, height }) -> [{ lines, rect, align, lineHeight, indent, firstIndent, list?, heading? }]
     Line boxes, page size and style sizes share one unit. rect.x + indent is the body's left edge; the first line starts
     at rect.x + indent + firstIndent (negative for a hanging list item). lineHeight is a multiple of the size.
   LE.ocrStyle.inpaint(canvas, rects | quads, { lineHeight }) -> { changed, region }   edits the canvas in place
   LE.ocrStyle.mask(canvas, quad) -> { mask, w, h, x, y, ink, paper, threshold }      mask over the quad's bounding box
   LE.ocrStyle.ready({ fonts }) -> Promise   loads the candidate faces through LE.fonts (optional; analyze works without) */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  var doc = global.document;

  /* ---------- Colour ---------- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hex2(v) { var s = Math.round(clamp(v, 0, 255)).toString(16); return s.length < 2 ? '0' + s : s; }
  function toHex(c) { return '#' + hex2(c[0]) + hex2(c[1]) + hex2(c[2]); }
  function rgbOf(c) {
    if (Array.isArray(c) || (c && c.length === 3 && typeof c !== 'string')) return [c[0], c[1], c[2]];
    if (c && typeof c === 'object') return [c.r, c.g, c.b];
    var s = String(c || '#000').replace('#', '');
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    var n = parseInt(s, 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function lin(v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  function labOf(r, g, b) {
    var R = lin(r), G = lin(g), B = lin(b);
    var x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, y = R * 0.2126 + G * 0.7152 + B * 0.0722, z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
    var f = function (t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; };
    var fx = f(x), fy = f(y), fz = f(z);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }
  /* CIE76 difference of two colours ('#hex', [r,g,b] or {r,g,b}). */
  function deltaE(a, b) {
    a = rgbOf(a); b = rgbOf(b);
    var p = labOf(a[0], a[1], a[2]), q = labOf(b[0], b[1], b[2]);
    return Math.sqrt((p[0] - q[0]) * (p[0] - q[0]) + (p[1] - q[1]) * (p[1] - q[1]) + (p[2] - q[2]) * (p[2] - q[2]));
  }
  /* Lab of each 5-bit bucket, filled on first use (pixel-level colour tests stay cheap). */
  var BLAB = null, BDONE = null;
  function bucketLab(k) {
    if (!BLAB) { BLAB = new Float32Array(32768 * 3); BDONE = new Uint8Array(32768); }
    if (!BDONE[k]) {
      var l = labOf(((k >> 10) & 31) * 8 + 4, ((k >> 5) & 31) * 8 + 4, (k & 31) * 8 + 4);
      BLAB[k * 3] = l[0]; BLAB[k * 3 + 1] = l[1]; BLAB[k * 3 + 2] = l[2]; BDONE[k] = 1;
    }
    return k * 3;
  }
  function bkey(r, g, b) { return ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3); }
  function lumOf(r, g, b) { return (54 * r + 183 * g + 19 * b) >> 8; }

  /* ---------- Small canvases ---------- */
  function makeCanvas(w, h) {
    if (doc && doc.createElement) { var c = doc.createElement('canvas'); c.width = w; c.height = h; return c; }
    return new global.OffscreenCanvas(w, h);
  }
  function ctx2d(c) { return c.getContext('2d', { willReadFrequently: true }); }
  var WORK = null;
  function work(w, h) {
    if (!WORK || WORK.c.width < w || WORK.c.height < h) {
      var c = makeCanvas(Math.max(w, WORK ? WORK.c.width : 0, 64), Math.max(h, WORK ? WORK.c.height : 0, 32));
      WORK = { c: c, ctx: ctx2d(c) };
    }
    return WORK.ctx;
  }
  var MCTX = null, MCACHE = {}, MCOUNT = 0;
  function fontStr(fam, weight, italic, px) { return (italic ? 'italic ' : '') + (weight || 400) + ' ' + (+px).toFixed(2) + 'px ' + fam.css; }
  /* Metrics of the exact text at 100 px: advance, ink ascent and descent, ink left and right of the origin. */
  function metrics(text, fam, weight, italic) {
    var key = fam.css + '|' + weight + '|' + (italic ? 1 : 0) + '|' + text;
    var m = MCACHE[key];
    if (m) return m;
    if (MCOUNT > 6000) { MCACHE = {}; MCOUNT = 0; }
    if (!MCTX) MCTX = ctx2d(makeCanvas(8, 8));
    MCTX.font = fontStr(fam, weight, italic, 100);
    var t = MCTX.measureText(text);
    m = { w: t.width, asc: t.actualBoundingBoxAscent || 0, desc: t.actualBoundingBoxDescent || 0, l: t.actualBoundingBoxLeft || 0, r: t.actualBoundingBoxRight || 0 };
    MCACHE[key] = m; MCOUNT++;
    return m;
  }

  /* ---------- Fonts ---------- */
  var GENERIC = {
    sans: '"Arimo", Arial, "Liberation Sans", Helvetica, sans-serif',
    serif: '"Tinos", "Times New Roman", "Liberation Serif", Times, serif',
    mono: '"Cousine", "Courier New", "Liberation Mono", Courier, monospace'
  };
  var EXTRAS = { 'Lato': 'sans', 'Roboto': 'sans', 'Open Sans': 'sans', 'Montserrat': 'sans', 'Merriweather': 'serif', 'EB Garamond': 'serif' };
  function loadedFaces() {
    var out = {};
    try {
      if (doc && doc.fonts && doc.fonts.forEach) doc.fonts.forEach(function (f) { if (f.status === 'loaded') out[String(f.family).replace(/^["']|["']$/g, '')] = true; });
    } catch (e) { /* no font set */ }
    return out;
  }
  function baseFamilies(loaded) {
    var mono = loaded.Cousine ? { name: 'Cousine', css: '"Cousine", monospace' }
      : loaded['Courier Prime'] ? { name: 'Courier Prime', css: '"Courier Prime", monospace' }
        : { name: 'Cousine', css: GENERIC.mono };
    return [
      { name: 'Arimo', css: loaded.Arimo ? '"Arimo", sans-serif' : GENERIC.sans, cls: 'sans' },
      { name: 'Tinos', css: loaded.Tinos ? '"Tinos", serif' : GENERIC.serif, cls: 'serif' },
      { name: mono.name, css: mono.css, cls: 'mono', mono: true }
    ];
  }
  var readyAsked = null;
  function ready(opts) {
    var F = LE.fonts;
    if (!F || typeof F.load !== 'function') return Promise.resolve([]);
    var monoName = F.find && F.find('Cousine') ? 'Cousine' : 'Courier Prime';
    var fams = ['Arimo', 'Tinos', monoName].concat((opts && opts.fonts) || []);
    var p = Promise.all(fams.map(function (f) {
      /* upright first, then the italics (a family without italics simply has none) */
      return Promise.resolve().then(function () { return F.load(f, { weights: [400, 700] }); })
        .then(function () { return Promise.resolve(F.load(f, { weights: [400, 700], italic: true })).catch(function () {}); })
        .then(function () { return f; }, function () { return null; });
    })).then(function (r) { return r.filter(Boolean); });
    if (!opts) readyAsked = p;
    return p;
  }

  /* ---------- Reading pixels ---------- */
  function quadOf(o) {
    if (!o) return null;
    var q = o.quad;
    if (Array.isArray(o) && o.length === 4 && Array.isArray(o[0])) q = o;
    if (q && q.length === 4) return q.map(function (p) { return Array.isArray(p) ? [+p[0], +p[1]] : [+p.x, +p.y]; });
    var b = o.bbox || o;
    if (b && b.w != null) return [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]];
    if (b && b.x0 != null) return [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]];
    return null;
  }
  function boundsOf(qs) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    qs.forEach(function (q) { q.forEach(function (p) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }); });
    return { x0: x0, y0: y0, x1: x1, y1: y1 };
  }
  function sizeOfCanvas(c) { return { w: c.width | 0, h: c.height | 0 }; }
  function readRect(canvas, x, y, w, h) {
    var cs = sizeOfCanvas(canvas);
    x = clamp(Math.floor(x), 0, cs.w); y = clamp(Math.floor(y), 0, cs.h);
    w = clamp(Math.ceil(w), 0, cs.w - x); h = clamp(Math.ceil(h), 0, cs.h - y);
    if (canvas.data && !canvas.getContext) {
      if (x === 0 && y === 0 && w === cs.w && h === cs.h) return { data: canvas.data, W: w, H: h, ox: 0, oy: 0 };
      var out = new Uint8ClampedArray(w * h * 4);
      for (var r = 0; r < h; r++) out.set(canvas.data.subarray(((y + r) * cs.w + x) * 4, ((y + r) * cs.w + x + w) * 4), r * w * 4);
      return { data: out, W: w, H: h, ox: x, oy: y };
    }
    if (!w || !h) return { data: new Uint8ClampedArray(0), W: 0, H: 0, ox: x, oy: y };
    return { data: canvas.getContext('2d').getImageData(x, y, w, h).data, W: w, H: h, ox: x, oy: y };
  }

  /* A line's pixels in its own frame: x along the top edge, y down; a margin of 0.3 of the height on every side. */
  function stripOf(img, q) {
    var tl = q[0], tr = q[1], br = q[2], bl = q[3];
    var tx = (tr[0] - tl[0] + br[0] - bl[0]) / 2, ty = (tr[1] - tl[1] + br[1] - bl[1]) / 2;
    var L = Math.sqrt(tx * tx + ty * ty) || 1, ux = tx / L, uy = ty / L, vx = -uy, vy = ux;
    var Hh = ((bl[0] - tl[0]) * vx + (bl[1] - tl[1]) * vy + (br[0] - tr[0]) * vx + (br[1] - tr[1]) * vy) / 2;
    if (!(Hh >= 2)) Hh = 2;
    var p = Math.max(2, Math.round(Hh * 0.3));
    var w = Math.ceil(L) + 2 * p, h = Math.ceil(Hh) + 2 * p, n = w * h;
    var R = new Uint8Array(n), G = new Uint8Array(n), B = new Uint8Array(n), Y = new Uint8Array(n);
    var D = img.data, IW = img.W, IH = img.H, x, y, i = 0, j, cx, cy;
    var straight = Math.abs(uy) < 0.004;
    var ox = Math.round(tl[0]) - p, oy = Math.round(tl[1]) - p;
    if (straight) {
      for (y = 0; y < h; y++) {
        cy = clamp(oy + y - img.oy, 0, IH - 1);
        for (x = 0; x < w; x++, i++) {
          cx = clamp(ox + x - img.ox, 0, IW - 1);
          j = (cy * IW + cx) * 4;
          R[i] = D[j]; G[i] = D[j + 1]; B[i] = D[j + 2]; Y[i] = lumOf(D[j], D[j + 1], D[j + 2]);
        }
      }
    } else {
      for (y = 0; y < h; y++) {
        for (x = 0; x < w; x++, i++) {
          var a = x + 0.5 - p, b = y + 0.5 - p;
          var px = tl[0] + ux * a + vx * b - img.ox - 0.5, py = tl[1] + uy * a + vy * b - img.oy - 0.5;
          var x0 = Math.floor(px), y0 = Math.floor(py), fx = px - x0, fy = py - y0;
          var xa = clamp(x0, 0, IW - 1), xb = clamp(x0 + 1, 0, IW - 1), ya = clamp(y0, 0, IH - 1), yb = clamp(y0 + 1, 0, IH - 1);
          var j00 = (ya * IW + xa) * 4, j10 = (ya * IW + xb) * 4, j01 = (yb * IW + xa) * 4, j11 = (yb * IW + xb) * 4;
          var w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
          var r = D[j00] * w00 + D[j10] * w10 + D[j01] * w01 + D[j11] * w11;
          var g = D[j00 + 1] * w00 + D[j10 + 1] * w10 + D[j01 + 1] * w01 + D[j11 + 1] * w11;
          var bb = D[j00 + 2] * w00 + D[j10 + 2] * w10 + D[j01 + 2] * w01 + D[j11 + 2] * w11;
          R[i] = r + 0.5; G[i] = g + 0.5; B[i] = bb + 0.5; Y[i] = lumOf(R[i], G[i], B[i]);
        }
      }
    }
    return {
      w: w, h: h, p: p, R: R, G: G, B: B, Y: Y, L: L, Hh: Hh,
      /* a canvas point in strip coordinates (pixel edges) */
      at: straight ? function (pt) { return [pt[0] - ox, pt[1] - oy]; }
        : function (pt) { var dx = pt[0] - tl[0], dy = pt[1] - tl[1]; return [dx * ux + dy * uy + p, dx * vx + dy * vy + p]; }
    };
  }

  /* Mode of 5-bit-per-channel buckets over a set of pixels; the result is the mean colour of the winning bucket. */
  var MC = new Uint32Array(32768), MT = new Int32Array(32768);
  /* On textured paper no bucket stands out and the ink's single bucket can win; when the winner falls in the smaller of the
     two luminance classes (Otsu), the mean of the larger class is the paper instead. */
  var LH = new Uint32Array(256);
  function modeOf(R, G, B, each) {
    var mtn = 0, best = -1, bestN = 0, total = 0;
    LH.fill(0);
    each(function (i) {
      var k = bkey(R[i], G[i], B[i]);
      if (!MC[k]) MT[mtn++] = k;
      var c = ++MC[k];
      if (c > bestN) { bestN = c; best = k; }
      LH[lumOf(R[i], G[i], B[i])]++; total++;
    });
    for (var t = 0; t < mtn; t++) MC[MT[t]] = 0;
    if (best < 0) return null;
    var cut = otsu(LH), below = 0;
    for (t = 0; t <= cut; t++) below += LH[t];
    var lightMajor = below * 2 < total;
    var br = ((best >> 10) & 31) * 8 + 4, bg = ((best >> 5) & 31) * 8 + 4, bb = (best & 31) * 8 + 4;
    var modeLight = lumOf(br, bg, bb) > cut;
    var sr = 0, sg = 0, sb = 0, n = 0;
    if (mtn > 24 && modeLight !== lightMajor && Math.min(below, total - below) < 0.5 * total) {
      each(function (i) { var l = lumOf(R[i], G[i], B[i]) > cut; if (l === lightMajor) { sr += R[i]; sg += G[i]; sb += B[i]; n++; } });
      if (n) return { rgb: [sr / n, sg / n, sb / n], key: -1, share: n, textured: true };
    }
    /* the centre of the winner's colour: a trimmed mean around it, the window narrowed to the spread found (flat paper gives
       its exact colour, noisy paper the middle of its noise rather than one bucket's edge) */
    var mu = lumOf(br, bg, bb), win = 24;
    if (bestN * 2 >= total) {
      each(function (i) { if (bkey(R[i], G[i], B[i]) === best) { sr += R[i]; sg += G[i]; sb += B[i]; n++; } });
      return { rgb: [sr / n, sg / n, sb / n], key: best, share: bestN };
    }
    for (var pass = 0; pass < 2; pass++) {
      var s1 = 0, s2 = 0, c1 = 0;
      sr = 0; sg = 0; sb = 0; n = 0;
      each(function (i) { var l = lumOf(R[i], G[i], B[i]); if (Math.abs(l - mu) <= win) { sr += R[i]; sg += G[i]; sb += B[i]; n++; s1 += l; s2 += l * l; c1++; } });
      if (!n) break;
      mu = s1 / c1;
      win = Math.max(3, 2.5 * Math.sqrt(Math.max(0, s2 / c1 - mu * mu)));
    }
    if (!n) { sr = br; sg = bg; sb = bb; n = 1; }
    return { rgb: [sr / n, sg / n, sb / n], key: best, share: bestN };
  }
  /* Paper of a strip (or any { R, G, B, w, h }): the mode along the edges, two pixels deep. */
  function paperOf(S) {
    if (S && S.data && !S.R) S = planes(S);
    var w = S.w, h = S.h, bw = Math.min(2, Math.max(1, Math.floor(Math.min(w, h) / 4)));
    var m = modeOf(S.R, S.G, S.B, function (f) {
      var x, y;
      for (y = 0; y < h; y++) {
        if (y < bw || y >= h - bw) { for (x = 0; x < w; x++) f(y * w + x); }
        else { for (x = 0; x < bw; x++) { f(y * w + x); f(y * w + w - 1 - x); } }
      }
    });
    var rgb = m ? m.rgb : [255, 255, 255];
    return { rgb: rgb, hex: toHex(rgb), lum: lumOf(rgb[0], rgb[1], rgb[2]) };
  }
  function planes(imgData) {
    var w = imgData.width, h = imgData.height, n = w * h, D = imgData.data;
    var R = new Uint8Array(n), G = new Uint8Array(n), B = new Uint8Array(n), Y = new Uint8Array(n);
    for (var i = 0, j = 0; i < n; i++, j += 4) { R[i] = D[j]; G[i] = D[j + 1]; B[i] = D[j + 2]; Y[i] = lumOf(D[j], D[j + 1], D[j + 2]); }
    return { w: w, h: h, R: R, G: G, B: B, Y: Y };
  }

  /* Otsu's threshold over a 256-bin histogram. */
  function otsu(hist) {
    var total = 0, sum = 0, i;
    for (i = 0; i < 256; i++) { total += hist[i]; sum += i * hist[i]; }
    if (!total) return 128;
    var wB = 0, sumB = 0, best = 0, at = 0;
    for (i = 0; i < 256; i++) {
      wB += hist[i];
      if (!wB) continue;
      var wF = total - wB;
      if (!wF) break;
      sumB += i * hist[i];
      var mB = sumB / wB, mF = (sum - sumB) / wF, v = wB * wF * (mB - mF) * (mB - mF);
      if (v > best) { best = v; at = i; }
    }
    return at;
  }
  /* The value below which a share of the histogram's mass lies. */
  function quantile(hist, from, q) {
    var tot = 0, i;
    for (i = from; i < 256; i++) tot += hist[i];
    if (!tot) return from;
    var acc = 0, goal = tot * q;
    for (i = from; i < 256; i++) { acc += hist[i]; if (acc >= goal) return i; }
    return 255;
  }

  /* Ink of a set of pixels: the mean colour of the darkest 30% (largest distance from the background) above the threshold. */
  function inkOf(S, d, t, each) {
    var hist = new Uint32Array(256);
    each(function (i) { if (d[i] > t) hist[d[i]]++; });
    var cut = quantile(hist, t + 1, 0.7), sr = 0, sg = 0, sb = 0, n = 0, sd = 0;
    each(function (i) { if (d[i] >= cut && d[i] > t) { sr += S.R[i]; sg += S.G[i]; sb += S.B[i]; sd += d[i]; n++; } });
    if (!n) return null;
    var rgb = [sr / n, sg / n, sb / n];
    return { rgb: rgb, hex: toHex(rgb), d: sd / n, n: n };
  }

  /* ---------- Shapes ---------- */
  var SHEARS = [];
  for (var si = -7; si <= 7; si++) SHEARS.push(si * 0.05);
  /* Sum of squared column counts after shearing a word's ink by each candidate slant (x' = x - s * height above baseline). */
  function shearScores(xs, ys, vs, n, base, x0, x1, out) {
    var span = Math.max(1, x1 - x0), maxH = 0, k;
    for (k = 0; k < n; k++) { var hh = Math.abs(base - ys[k]); if (hh > maxH) maxH = hh; }
    var pad = Math.ceil(0.36 * maxH) + 2, bins = span + 2 * pad + 3;
    var hist = new Float32Array(bins);
    for (var s = 0; s < SHEARS.length; s++) {
      hist.fill(0);
      var sh = SHEARS[s];
      for (k = 0; k < n; k++) {
        var fx = xs[k] - x0 + pad - sh * (base - ys[k]);
        if (fx < 0) fx = 0; else if (fx > bins - 2) fx = bins - 2;
        var ix = fx | 0, fr = fx - ix, v = vs[k];
        hist[ix] += v * (1 - fr); hist[ix + 1] += v * fr;
      }
      var sum = 0;
      for (var b = 0; b < bins; b++) sum += hist[b] * hist[b];
      out[s] += sum;
    }
    return out;
  }
  /* The slant from shearScores (parabolic refinement around the best step). */
  function shearScore(scores) {
    var i = 0, n = SHEARS.length;
    for (var s = 1; s < n; s++) if (scores[s] > scores[i]) i = s;
    var best = SHEARS[i];
    if (i > 0 && i < n - 1) {
      var den = scores[i - 1] - 2 * scores[i] + scores[i + 1];
      if (den < 0) best += clamp(0.5 * (scores[i - 1] - scores[i + 1]) / den, -0.5, 0.5) * 0.05;
    }
    return best;
  }
  /* True when the best slant is at either end of the search: the score still rises there, so the strokes are diagonal
     letters (v, w, y) rather than a lean the whole word shares. Such a word gives no evidence of italics. */
  function shearAtEdge(scores) {
    var i = 0, n = SHEARS.length;
    for (var s = 1; s < n; s++) if (scores[s] > scores[i]) i = s;
    return i === 0 || i === n - 1;
  }
  /* Intersection over union of two masks (non-zero = ink), optionally over a column range and row range of width w. */
  function iou(a, b, w, x0, x1, y0, y1) {
    var inter = 0, uni = 0, x, y, i;
    if (w == null) {
      for (i = 0; i < a.length; i++) { var p = a[i] ? 1 : 0, q = b[i] ? 1 : 0; inter += p & q; uni += p | q; }
      return uni ? inter / uni : 0;
    }
    for (y = y0; y < y1; y++) for (x = x0, i = y * w + x0; x < x1; x++, i++) { var pa = a[i] ? 1 : 0, qb = b[i] ? 1 : 0; inter += pa & qb; uni += pa | qb; }
    return uni ? inter / uni : 0;
  }
  /* Renders words of one line into the work canvas, each stretched to its ink box (or at natural width when stretch is
     false). Returns the coverage (0-255) of a ww x wh grid at scale k of the strip, plus each word's stretch. */
  function renderLine(items, o) {
    var k = o.k || 1, ww = o.ww, wh = o.wh, S = o.size, fam = o.family;
    var ctx = work(ww, wh);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ww, wh);
    ctx.fillStyle = '#000';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    if ('letterSpacing' in ctx) ctx.letterSpacing = (o.letterSpacing || 0) + 'px';
    ctx.font = fontStr(fam, o.weight, o.italic, S);
    var sx = [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i], m = metrics(it.text, fam, o.weight, o.italic);
      var nat = (m.l + m.r) * S / 100 + (o.letterSpacing || 0) * Math.max(0, it.text.length - 1);
      if (!(nat > 0)) { sx.push(1); continue; }
      var s = o.stretch === false ? 1 : clamp((it.x1 - it.x0) / nat, 0.25, 4);
      sx.push(s);
      ctx.setTransform(k * s, 0, 0, k, 0, 0);
      ctx.fillText(it.text, it.x0 / s + m.l * S / 100, o.base);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    var D = ctx.getImageData(0, 0, ww, wh).data, out = new Uint8Array(ww * wh);
    for (var j = 0, q = 3; j < out.length; j++, q += 4) out[j] = D[q];
    return { mask: out, sx: sx, w: ww, h: wh };
  }
  /* Letter spacing (em) that makes a natural-width render match the measured ink width, clamped to +-0.15 em. */
  function fitSpacing(inkWidth, naturalWidth, gaps, size) {
    if (!(gaps > 0) || !(size > 0)) return 0;
    var em = (inkWidth - naturalWidth) / gaps / size;
    em = clamp(em, -0.15, 0.15);
    return Math.abs(em) < 0.012 ? 0 : Math.round(em * 200) / 200;
  }

  /* ---------- One line ---------- */
  var ALNUM = /[0-9A-Za-zÀ-ɏͰ-ϿЀ-ӿ]/g;
  function alnumCount(t) { var m = String(t || '').match(ALNUM); return m ? m.length : 0; }

  function measureLine(img, line) {
    var q = quadOf(line);
    if (!q) return null;
    var text = String(line.text || '').trim();
    var S = stripOf(img, q), w = S.w, h = S.h, p = S.p, n = w * h;
    var paper = paperOf(S);
    var mr = Math.round(0.2 * S.Hh);
    var r0 = Math.max(0, p - mr), r1 = Math.min(h, h - p + mr);
    var c0 = Math.max(0, p - Math.round(0.1 * S.Hh)), c1 = Math.min(w, w - p + Math.round(0.1 * S.Hh));
    /* Word column ranges from their boxes; one range for the whole line when there are none. */
    var words = (line.words || []).map(function (wd, i) {
      var wq = quadOf(wd), a = c0, b = c1;
      if (wq) { a = Infinity; b = -Infinity; wq.forEach(function (pt) { var s = S.at(pt); if (s[0] < a) a = s[0]; if (s[0] > b) b = s[0]; }); }
      return { i: i, text: String(wd.text || '').trim(), a: clamp(Math.floor(a), 0, w), b: clamp(Math.ceil(b), 0, w) };
    }).filter(function (wd) { return wd.text && wd.b - wd.a >= 1; });
    var hasWords = !!words.length;
    if (!hasWords) words = [{ i: -1, text: text, a: c0, b: c1 }];
    /* Local background: paper, or a word's own background when it differs (a highlight). */
    var colBg = new Uint8Array(w).fill(paper.lum), x, y, i, k;
    var qy0 = p, qy1 = h - p;
    words.forEach(function (wd) {
      var m = modeOf(S.R, S.G, S.B, function (f) { for (var yy = qy0; yy < qy1; yy++) for (var xx = wd.a; xx < wd.b; xx++) f(yy * w + xx); });
      wd.bg = m ? m.rgb : paper.rgb;
      wd.hl = m && deltaE(m.rgb, paper.rgb) > 15;
      if (wd.hl) { var lb = lumOf(wd.bg[0], wd.bg[1], wd.bg[2]); for (x = wd.a; x < wd.b; x++) colBg[x] = lb; }
    });
    /* Distance from the background, the noise of the paper, Otsu, ink level, coverage. */
    var d = new Uint8Array(n), hist = new Uint32Array(256);
    for (y = 0, i = 0; y < h; y++) for (x = 0; x < w; x++, i++) { var dv = S.Y[i] - colBg[x]; d[i] = dv < 0 ? -dv : dv; }
    var ehist = new Uint32Array(256);
    for (x = 0; x < w; x++) { ehist[d[x]]++; ehist[d[(h - 1) * w + x]]++; }
    var noise = Math.max(4, 2.5 * quantile(ehist, 0, 0.5));
    for (y = r0; y < r1; y++) for (x = c0, i = y * w + c0; x < c1; x++, i++) hist[d[i]]++;
    var t = Math.max(otsu(hist), Math.ceil(noise));
    var eachCore = function (f) { for (var yy = r0; yy < r1; yy++) for (var xx = c0, ii = yy * w + c0; xx < c1; xx++, ii++) f(ii); };
    var lineInk = inkOf(S, d, t, eachCore);
    var out = { strip: S, paper: paper, text: text, words: words, hasWords: hasWords, r0: r0, r1: r1, c0: c0, c1: c1, empty: true };
    if (!lineInk || lineInk.d < 18 || lineInk.n < 4) return out;
    out.empty = false;
    /* full ink level for coverage: the 98th percentile of the ink's distance (thin strokes rarely reach the mean of the
       darkest pixels' solid level, which would push the edges outward) */
    var ihist = new Uint32Array(256);
    eachCore(function (ii) { if (d[ii] > t) ihist[d[ii]]++; });
    var inkD = Math.max(quantile(ihist, t + 1, 0.98), noise + 8);
    out.inkD = inkD; out.ink = lineInk;
    /* The rest waits for the page's ink level: small type never reaches its ink's full darkness, so a line whose level is
       below its neighbours' (same paper, same hue) is measured against theirs, and its colour is extrapolated to match. */
    out.rest = function (level) { return finish(level || inkD); };
    return out;
    function finish(level) {
    var gain = clamp(level / inkD, 1, 1.67), span = Math.max(level, noise + 8) - noise;
    var deepen = function (ink, bg) {
      if (!ink || gain === 1) return ink;
      var rgb = [0, 1, 2].map(function (c) { return clamp(bg[c] + (ink.rgb[c] - bg[c]) * gain, 0, 255); });
      return { rgb: rgb, hex: toHex(rgb), d: ink.d * gain, n: ink.n };
    };
    lineInk = deepen(lineInk, paper.rgb);
    var cov = new Float32Array(n), ruleRow = new Uint8Array(h);
    for (i = 0; i < n; i++) { var cv = (d[i] - noise) / span; cov[i] = cv <= 0 ? 0 : cv >= 1 ? 1 : cv; }
    out.cov = cov; out.d = d; out.t = t;

    /* Per word: ink range, rules (underline or strike bands), ink colour, highlight share. */
    words.forEach(function (wd) {
      var a = wd.a, b = wd.b, xx, yy, ii;
      var range = function (ya, yb) {
        var lo = -1, hi = -1;
        for (xx = a; xx < b; xx++) { for (yy = ya; yy < yb; yy++) if (cov[yy * w + xx] >= 0.5) { if (lo < 0) lo = xx; hi = xx + 1; break; } }
        return [lo, hi];
      };
      var full = range(0, h);
      wd.rules = [];
      if (full[0] >= 0 && alnumCount(wd.text) >= 2) {
        var need = 0.8 * (full[1] - full[0]), maxBand = Math.max(2, Math.round(0.2 * S.Hh)), band = null;
        var flush = function () { if (band && band.n <= maxBand) wd.rules.push({ y0: band.y0, y1: band.y0 + band.n }); band = null; };
        for (yy = 0; yy < h; yy++) {
          var run = 0, best = 0;
          for (xx = full[0], ii = yy * w + full[0]; xx < full[1]; xx++, ii++) { if (cov[ii] >= 0.5) { run++; if (run > best) best = run; } else run = 0; }
          if (best >= need) { if (band) band.n++; else band = { y0: yy, n: 1 }; } else flush();
        }
        flush();
        wd.rules.forEach(function (r) {
          for (yy = Math.max(0, r.y0 - 1); yy < Math.min(h, r.y1 + 1); yy++) ruleRow[yy] = 1;
          for (yy = Math.max(0, r.y0 - 1); yy < Math.min(h, r.y1 + 1); yy++) for (xx = Math.max(0, full[0] - 1); xx < Math.min(w, full[1] + 1); xx++) cov[yy * w + xx] = 0;
        });
      }
      var core = range(r0, r1);
      wd.x0 = core[0]; wd.x1 = core[1];
      if (wd.x0 < 0) { wd.empty = true; return; }
      var each = function (f) { for (var y2 = r0; y2 < r1; y2++) for (var x2 = wd.x0, i2 = y2 * w + wd.x0; x2 < wd.x1; x2++, i2++) f(i2); };
      wd.ink = deepen(inkOf(S, d, t, each), wd.hl ? wd.bg : paper.rgb) || lineInk;
      var mass = 0;
      each(function (i2) { mass += cov[i2]; });
      wd.mass = mass;
      if (wd.hl) {
        var tot = 0, far = 0, pl = labOf(paper.rgb[0], paper.rgb[1], paper.rgb[2]);
        for (yy = qy0; yy < qy1; yy++) for (xx = wd.a, ii = yy * w + wd.a; xx < wd.b; xx++, ii++) {
          if (d[ii] > t) continue;
          tot++;
          var o3 = bucketLab(bkey(S.R[ii], S.G[ii], S.B[ii]));
          var dl = BLAB[o3] - pl[0], da = BLAB[o3 + 1] - pl[1], db = BLAB[o3 + 2] - pl[2];
          if (dl * dl + da * da + db * db > 225) far++;
        }
        wd.highlight = tot && far / tot >= 0.7 ? toHex(wd.bg) : null;
      }
    });
    var live = words.filter(function (wd) { return !wd.empty; });
    if (!live.length) { out.empty = true; return out; }
    out.live = live;

    /* Baseline: where the row mass falls through half the body level; ink top: where the row peak rises through half. */
    var rowMass = new Float32Array(h), rowMax = new Float32Array(h);
    for (y = r0; y < r1; y++) {
      var sm = 0, mx = 0;
      for (k = 0; k < live.length; k++) {
        var wd2 = live[k];
        for (x = wd2.x0, i = y * w + wd2.x0; x < wd2.x1; x++, i++) { var c2 = cov[i]; sm += c2; if (x + 1 < wd2.x1) { var pair = (c2 + cov[i + 1]) / 2; if (pair > mx) mx = pair; } }
      }
      rowMass[y] = sm; rowMax[y] = mx;
    }
    /* rows a rule was taken out of: interpolated from the rows next to them, so a strike leaves no gap */
    for (y = r0; y < r1; y++) {
      if (!ruleRow[y]) continue;
      var ya = y; while (ya >= r0 && ruleRow[ya]) ya--;
      var yb = y; while (yb < r1 && ruleRow[yb]) yb++;
      var ma = ya >= r0 ? rowMass[ya] : 0, mb = yb < r1 ? rowMass[yb] : 0, xa2 = ya >= r0 ? rowMax[ya] : 0, xb2 = yb < r1 ? rowMax[yb] : 0;
      var tt = (y - ya) / Math.max(1, yb - ya);
      if (ya < r0) { ma = mb; xa2 = xb2; } if (yb >= r1) { mb = ma; xb2 = xa2; }
      rowMass[y] = ma + (mb - ma) * tt; rowMax[y] = xa2 + (xb2 - xa2) * tt;
    }
    var peak = r0;
    for (y = r0; y < r1; y++) if (rowMass[y] > rowMass[peak]) peak = y;
    var M = rowMass[peak], body = [];
    for (y = r0; y < r1; y++) if (rowMass[y] >= 0.35 * M) body.push(rowMass[y]);
    body.sort(function (u, v) { return u - v; });
    var Bx = body[body.length >> 1] || M, half = 0.5 * Bx, rb = peak, gap = Math.max(2, Math.round(0.12 * S.Hh)), g;
    /* walk down from the peak (and up for the top) through the line's own ink; a short gap is allowed (the dot of an i, an
       accent), a longer one is a neighbouring line */
    for (y = peak + 1, g = 0; y < r1; y++) { if (rowMass[y] >= half) { rb = y; g = 0; } else if (++g > gap) break; }
    var base = rb + 0.5 + (rowMass[rb] - half) / Math.max(1e-6, rowMass[rb] - (rb + 1 < h ? rowMass[rb + 1] : 0));
    base = Math.min(base, rb + 1.5);
    var rt = peak;
    for (y = peak - 1, g = 0; y >= r0; y--) { if (rowMax[y] >= 0.2) { rt = y; g = 0; } else if (++g > gap) break; }
    /* the top edge is where the topmost feature reaches half of its own peak (a blurred serif tip never reaches 0.5) */
    var lp = 0;
    for (y = rt; y < Math.min(r1, rt + 4); y++) if (rowMax[y] > lp) lp = rowMax[y];
    var thrT = 0.5 * Math.min(1, lp), rr = rt;
    while (rr < peak && rowMax[rr] < thrT) rr++;
    var prev = rr > 0 ? rowMax[rr - 1] : 0;
    var top = (rr - 0.5) + (thrT - prev) / Math.max(1e-6, rowMax[rr] - prev);
    out.base = base; out.top = top; out.ascent = Math.max(1, base - top);
    out.ink = lineInk;

    /* Slant: per word, and summed for the line. */
    var cap = 0;
    live.forEach(function (wd) { cap += (wd.x1 - wd.x0) * (r1 - r0); });
    var xs = new Float32Array(cap), ys = new Float32Array(cap), vs = new Float32Array(cap);
    var lineScores = new Float64Array(SHEARS.length), ystep = S.Hh > 56 ? 2 : 1;
    live.forEach(function (wd) {
      var nn = 0;
      for (y = r0; y < r1; y += ystep) for (x = wd.x0, i = y * w + wd.x0; x < wd.x1; x++, i++) if (cov[i] >= 0.25) { xs[nn] = x + 0.5; ys[nn] = y + 0.5; vs[nn] = cov[i]; nn++; }
      wd.scores = shearScores(xs, ys, vs, nn, base, wd.x0, wd.x1, new Float64Array(SHEARS.length));
      for (k = 0; k < SHEARS.length; k++) lineScores[k] += wd.scores[k];
      wd.slant = shearScore(wd.scores);
      wd.slantEdge = shearAtEdge(wd.scores);
    });
    out.slant = shearScore(lineScores);
    out.italic = out.slant >= 0.08;

    /* Work grid for comparisons: about 24 px per em. */
    var est = out.ascent / 0.72;
    var kk = Math.min(1, 24 / Math.max(1, est));
    var ww = Math.max(1, Math.ceil(w * kk)), wh = Math.max(1, Math.ceil(h * kk));
    var acc = new Float32Array(ww * wh), cnt = new Float32Array(ww * wh);
    for (y = 0, i = 0; y < h; y++) { var wy = Math.min(wh - 1, (y * kk) | 0) * ww; for (x = 0; x < w; x++, i++) { var wi = wy + Math.min(ww - 1, (x * kk) | 0); acc[wi] += cov[i]; cnt[wi]++; } }
    var lm = new Uint8Array(ww * wh), ls = new Float32Array(ww * wh);
    for (i = 0; i < lm.length; i++) { ls[i] = cnt[i] ? acc[i] / cnt[i] : 0; lm[i] = ls[i] >= 0.5 ? 1 : 0; }
    out.wr0 = Math.floor(r0 * kk); out.wr1 = Math.min(wh, Math.ceil(r1 * kk));
    out.k = kk; out.ww = ww; out.wh = wh; out.lmask = lm; out.lsoft = soften(ls, ww, wh, out.wr0, out.wr1); out.lraw = ls;
    var cols = new Uint8Array(ww);
    live.forEach(function (wd) { for (x = Math.max(0, Math.floor(wd.x0 * kk) - 1); x < Math.min(ww, Math.ceil(wd.x1 * kk) + 1); x++) cols[x] = 1; });
    out.cols = cols;
    /* Monospace check: equal advance per character across words (within 6%). */
    var adv = [];
    live.forEach(function (wd) { var len = Array.from(wd.text).length; if (len >= 2 && hasWords) adv.push({ a: (wd.x1 - wd.x0) / (len - 0.35), n: len }); });
    if (adv.length >= 3) {
      var sw = 0, sa = 0;
      adv.forEach(function (o) { sw += o.n; sa += o.a * o.n; });
      var mean = sa / sw, vv = 0;
      adv.forEach(function (o) { vv += o.n * (o.a - mean) * (o.a - mean); });
      out.monoSpread = Math.sqrt(vv / sw) / mean;
    }
    return out;
    }
  }

  /* Score of one family on one line: IoU of the stretched render, less the spread of the word stretches. */
  function scoreFamily(m, fam, weight) {
    var italic = m.italic;
    var probe = m.text || m.live.map(function (wd) { return wd.text; }).join(' ');
    var asc = metrics(probe, fam, weight, italic).asc;
    var size = asc > 0 ? m.ascent / (asc / 100) : m.ascent / 0.72;
    var items = m.live.map(function (wd) { return { text: wd.text || probe, x0: wd.x0, x1: wd.x1 }; });
    var ww = m.ww, x, y, i;
    var r = renderLine(items, { family: fam, weight: weight, italic: italic, size: size, k: m.k, ww: m.ww, wh: m.wh, base: m.base });
    var rs = new Float32Array(ww * m.wh);
    for (i = 0; i < rs.length; i++) rs[i] = r.mask[i] / 255;
    /* A scan is blurred and a render is not: the render is softened until its edges are as soft as the line's (measured
       once per line, on the first family), then both get one more pass. */
    if (m.blurN == null) {
      var want = edgeShare(m.lraw, ww, m.wr0, m.wr1, m.cols), bestN = 0, bestD = Infinity, t = rs;
      for (var nb = 0; nb <= 4; nb++) {
        var dd = Math.abs(edgeShare(t, ww, m.wr0, m.wr1, m.cols) - want);
        if (dd >= bestD) break;
        bestD = dd; bestN = nb;
        t = soften(t, ww, m.wh, m.wr0, m.wr1, t === rs ? null : t);
      }
      m.blurN = bestN;
      rs = t; /* softened bestN + 1 times already */
    } else {
      var spare = null;
      for (var nb2 = 0; nb2 <= m.blurN; nb2++) { var o2 = soften(rs, ww, m.wh, m.wr0, m.wr1, spare); spare = rs; rs = o2; }
    }
    /* soft IoU (sum of minima over sum of maxima) of both shapes softened by one pixel: a scan's blur thins hairlines and
       serifs below any threshold, but their mass is still there */
    var inter = 0, uni = 0;
    for (y = m.wr0; y < m.wr1; y++) for (x = 0, i = y * ww; x < ww; x++, i++) {
      if (!m.cols[x]) continue;
      var a = m.lsoft[i], b = rs[i];
      if (a < b) { inter += a; uni += b; } else { inter += b; uni += a; }
    }
    var score = uni ? inter / uni : 0;
    /* word masses for the weight test, and the stretch spread */
    var rm = 0, lmass = 0, ls = [], k2 = m.k * m.k;
    m.live.forEach(function (wd, j) {
      var mass = 0, xa = Math.max(0, Math.floor(wd.x0 * m.k) - 1), xb = Math.min(ww, Math.ceil(wd.x1 * m.k) + 1);
      for (y = 0; y < m.wh; y++) for (x = xa, i = y * ww + xa; x < xb; x++, i++) mass += r.mask[i];
      var natural = mass / 255 / k2 / r.sx[j];
      wd.ratio = wd.ratio || {};
      wd.ratio[fam.name + weight] = natural > 0 ? wd.mass / natural : 1;
      rm += natural; lmass += wd.mass;
      var len = Array.from(wd.text).length;
      if (len >= 3) ls.push({ v: Math.log(r.sx[j]), n: len });
    });
    var spread = 0;
    if (ls.length >= 2) {
      var sn = 0, sv = 0;
      ls.forEach(function (o) { sn += o.n; sv += o.v * o.n; });
      var mu = sv / sn, va = 0;
      ls.forEach(function (o) { va += o.n * (o.v - mu) * (o.v - mu); });
      spread = Math.sqrt(va / sn);
    }
    return { score: score - 0.5 * spread, iou: score, size: size, ratio: rm > 0 ? lmass / rm : 1 };
  }

  /* Share of ink in soft edges: sum of 4c(1-c) over sum of c (0 for a hard mask, larger the blurrier). */
  function edgeShare(v, w, y0, y1, cols) {
    var e = 0, s = 0;
    for (var y = y0; y < y1; y++) for (var x = 0, i = y * w; x < w; x++, i++) { if (!cols[x]) continue; var c = v[i]; e += 4 * c * (1 - c); s += c; }
    return s ? e / s : 0;
  }
  /* 3 x 3 box blur with edge clamp. */
  var SOFT = new Float32Array(0);
  /* (into out when given; out may be v itself) */
  function soften(v, w, h, y0, y1, out) {
    y0 = Math.max(0, (y0 || 0) - 1); y1 = Math.min(h, (y1 == null ? h : y1) + 1);
    if (SOFT.length < v.length) SOFT = new Float32Array(v.length * 2);
    var t = SOFT, o = out || new Float32Array(v.length), x, y, i, ya = Math.max(0, y0 - 1), yb = Math.min(h, y1 + 1);
    for (y = ya; y < yb; y++) for (x = 0, i = y * w; x < w; x++, i++) t[i] = (v[x > 0 ? i - 1 : i] + v[i] + v[x < w - 1 ? i + 1 : i]) / 3;
    if (out) { for (i = 0; i < ya * w; i++) o[i] = 0; for (i = yb * w; i < v.length; i++) o[i] = 0; }
    for (y = y0; y < y1; y++) for (x = 0, i = y * w; x < w; x++, i++) o[i] = (t[y > 0 && y - 1 >= ya ? i - w : i] + t[i] + t[y < h - 1 && y + 1 < yb ? i + w : i]) / 3;
    if (out) { for (y = ya; y < y0; y++) for (x = 0, i = y * w; x < w; x++, i++) o[i] = 0; for (y = y1; y < yb; y++) for (x = 0, i = y * w; x < w; x++, i++) o[i] = 0; }
    return o;
  }
  function median(list) {
    if (!list.length) return 1;
    var s = list.slice().sort(function (a, b) { return a - b; });
    return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
  }
  function weightedMedian(items) {
    var s = items.filter(function (o) { return isFinite(o.v) && o.n > 0; }).sort(function (a, b) { return a.v - b.v; });
    if (!s.length) return 1;
    var tot = 0, acc = 0, i;
    for (i = 0; i < s.length; i++) tot += s[i].n;
    for (i = 0; i < s.length; i++) { acc += s[i].n; if (acc >= tot / 2) return s[i].v; }
    return s[s.length - 1].v;
  }

  /* ---------- analyze ---------- */
  function analyze(canvas, lines, opts) {
    opts = opts || {};
    lines = lines || [];
    var dpi = opts.dpi || 72, toPt = 72 / dpi;
    var loaded = loadedFaces();
    if (!readyAsked && LE.fonts && typeof LE.fonts.load === 'function' && !(loaded.Arimo && loaded.Tinos)) { try { ready(); } catch (e) { /* fonts later */ } }
    var fams = baseFamilies(loaded);
    var quads = lines.map(quadOf).filter(Boolean);
    if (!quads.length) return { lines: lines.map(function () { return null; }), page: { family: 'Arimo', bodySize: 0, paper: '#ffffff' } };
    var bb = boundsOf(quads), maxH = 0;
    quads.forEach(function (q) { var hh = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]); if (hh > maxH) maxH = hh; });
    var pad = Math.ceil(maxH * 0.5) + 2;
    var img = readRect(canvas, bb.x0 - pad, bb.y0 - pad, bb.x1 - bb.x0 + 2 * pad, bb.y1 - bb.y0 + 2 * pad);
    var ms = lines.map(function (ln) { return img.W && img.H ? measureLine(img, ln) : null; });
    var labs = ms.map(function (m) { return m && !m.empty ? { ink: labOf(m.ink.rgb[0], m.ink.rgb[1], m.ink.rgb[2]), paper: m.paper.rgb } : null; });
    ms.forEach(function (m, i) {
      if (!m || m.empty) return;
      var level = m.inkD;
      ms.forEach(function (o, j) {
        if (!o || o.empty || o.inkD <= level || m.inkD < 0.6 * o.inkD) return;
        var a = labs[i].ink, b = labs[j].ink;
        if (Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 12 && deltaE(labs[i].paper, labs[j].paper) < 10) level = o.inkD;
      });
      m.rest(level);
    });

    /* Family per line at regular weight; then the page vote. */
    var votes = {}, chars = 0;
    ms.forEach(function (m) {
      if (!m || m.empty) return;
      m.fam = {};
      fams.forEach(function (f) { m.fam[f.name] = scoreFamily(m, f, 400); });
      if (m.monoSpread != null && m.monoSpread > 0.12) m.fam[fams[2].name].score -= 0.03;
      var bestF = pick(m, fams, null, 0);
      var n = Math.max(1, m.text.length);
      votes[bestF.name] = (votes[bestF.name] || 0) + n; chars += n;
    });
    var winner = Object.keys(votes).sort(function (a, b) { return votes[b] - votes[a]; })[0] || 'Arimo';
    var bonusFor = votes[winner] >= 0.6 * chars ? winner : null;
    function pick(m, list, bonus, add) {
      var best = null, bs = -Infinity;
      list.forEach(function (f) {
        var r = m.fam[f.name];
        if (!r) return;
        var s = r.score + (bonus === f.name ? add : 0);
        if (f.mono && m.monoSpread != null && m.monoSpread <= 0.06) s += 0.03;
        if (s > bs) { bs = s; best = f; }
      });
      return best || list[0];
    }
    /* Other families of the page's kind, when their faces are loaded: tried on up to 12 of the longest lines. */
    var winFam = fams.filter(function (f) { return f.name === winner; })[0] || fams[0];
    var extraNames = (opts.fonts || Object.keys(EXTRAS)).filter(function (n) { return loaded[n] && (EXTRAS[n] || 'sans') === winFam.cls; });
    var extra = null;
    if (extraNames.length && !winFam.mono) {
      var sample = ms.filter(function (m) { return m && !m.empty; }).sort(function (a, b) { return b.text.length - a.text.length; }).slice(0, 12);
      var baseMean = 0;
      sample.forEach(function (m) { baseMean += m.fam[winFam.name].score; });
      baseMean /= Math.max(1, sample.length);
      extraNames.forEach(function (name) {
        var f = { name: name, css: '"' + name + '", ' + (winFam.cls === 'serif' ? 'serif' : 'sans-serif'), cls: winFam.cls };
        var mean = 0;
        sample.forEach(function (m) { m.fam[name] = scoreFamily(m, f, 400); mean += m.fam[name].score; });
        mean /= Math.max(1, sample.length);
        if (mean > baseMean + 0.02 && (!extra || mean > extra.mean)) extra = { f: f, mean: mean };
      });
      if (extra) {
        ms.forEach(function (m) { if (m && !m.empty && !m.fam[extra.f.name]) m.fam[extra.f.name] = scoreFamily(m, extra.f, 400); });
        fams = fams.concat([extra.f]);
        bonusFor = extra.f.name;
        winner = extra.f.name;
      }
    }
    ms.forEach(function (m) { if (m && !m.empty) m.family = pick(m, fams, bonusFor, 0.04); });

    /* Weight: ink mass against a regular render, compared with the page median (clamped, so one line or an all-bold page
       still works). */
    var ref = clamp(weightedMedian(ms.filter(function (m) { return m && !m.empty; }).map(function (m) { return { v: m.fam[m.family.name].ratio, n: m.text.length }; })), 0.95, 1.15);
    ms.forEach(function (m) {
      if (!m || m.empty) return;
      m.bold = m.fam[m.family.name].ratio > 1.25 * ref;
      if (m.bold) {
        /* re-pick the family against bold renders */
        var keep = m.fam;
        m.fam = {};
        fams.forEach(function (f) { if (keep[f.name]) m.fam[f.name] = scoreFamily(m, f, 700); });
        m.family = pick(m, fams, bonusFor, 0.04);
        m.famRegular = keep;
      }
    });

    /* Styles out. */
    var res = ms.map(function (m, li) {
      var ln = lines[li];
      if (!m) return null;
      if (m.empty) {
        var hpx = m.strip.Hh * 0.75;
        return { family: winner, weight: 400, italic: false, size: round1(hpx * toPt), sizePx: round1(hpx), color: '#000000', paper: m.paper.hex, letterSpacing: 0, mono: false, empty: true, words: (ln.words || []).map(function () { return {}; }) };
      }
      var f = m.family, weight = m.bold ? 700 : 400, italic = m.italic;
      var asc = metrics(m.text || 'x', f, weight, italic).asc;
      var sizePx = asc > 0 ? m.ascent / (asc / 100) : m.ascent / 0.72;
      /* Letter spacing from words (inter-word gaps stretch in justified text, so they are left out). */
      var inkW = 0, natW = 0, gaps = 0;
      m.live.forEach(function (wd) {
        var len = Array.from(wd.text).length;
        if (len < 2) return;
        var mt = metrics(wd.text, f, weight, italic);
        inkW += wd.x1 - wd.x0; natW += (mt.l + mt.r) * sizePx / 100; gaps += len - 1;
      });
      var spacing = fitSpacing(inkW, natW, gaps, sizePx);
      /* Ink colour: the colour most of the characters share. */
      var groups = [];
      m.live.forEach(function (wd) {
        var n = Math.max(1, wd.text.length), g = null;
        for (var j = 0; j < groups.length; j++) if (deltaE(groups[j].rgb, wd.ink.rgb) <= 12) { g = groups[j]; break; }
        if (g) g.n += n; else groups.push({ rgb: wd.ink.rgb, n: n });
      });
      groups.sort(function (a, b) { return b.n - a.n; });
      var lineColor = groups.length ? groups[0].rgb : m.ink.rgb;
      var underline = false, strike = false;
      var rulesOf = function (wd) {
        var u = false, s = false;
        wd.rules.forEach(function (r) {
          var dy = (r.y0 + r.y1) / 2 - m.base;
          if (dy >= -0.05 * sizePx && dy <= 0.45 * sizePx) u = true;
          else if (dy < -0.1 * sizePx && dy > -0.65 * sizePx) s = true;
        });
        return { u: u, s: s };
      };
      var totalChars = 0, uChars = 0, sChars = 0, hlChars = {};
      m.live.forEach(function (wd) {
        var n = Math.max(1, wd.text.length), rr = rulesOf(wd);
        wd.u = rr.u; wd.s = rr.s;
        totalChars += n; if (rr.u) uChars += n; if (rr.s) sChars += n;
        if (wd.highlight) hlChars[wd.highlight] = (hlChars[wd.highlight] || 0) + n;
      });
      underline = uChars >= 0.6 * totalChars;
      strike = sChars >= 0.6 * totalChars;
      var hlKey = Object.keys(hlChars).sort(function (a, b) { return hlChars[b] - hlChars[a]; })[0];
      var lineHl = hlKey && hlChars[hlKey] >= 0.9 * totalChars ? hlKey : null;
      var regularScores = m.famRegular || m.fam;
      var wordStyles = (ln.words || []).map(function () { return {}; });
      if (m.hasWords) m.live.forEach(function (wd) {
        var o = wordStyles[wd.i];
        if (!o) return;
        if (deltaE(wd.ink.rgb, lineColor) > 12) o.color = wd.ink.hex;
        var r = wd.ratio && wd.ratio[f.name + 400];
        if (r != null && regularScores[f.name]) {
          var wb = r > 1.25 * ref;
          if (Array.from(wd.text).length >= 2 && wb !== m.bold) o.weight = wb ? 700 : 400;
        }
        /* a word's slant is noisier than the line's: it has to differ clearly, on type big enough to measure. A slant at
           the edge of the search is diagonal strokes, not a lean; one italic word needs 0.12 or more (true italics lean
           about 0.2), and an upright word in an italic line has to stand clearly under 0.08. */
        if (alnumCount(wd.text) >= 4 && sizePx >= 16 && !wd.slantEdge) {
          var wi = italic ? wd.slant >= 0.04 : wd.slant >= 0.12;
          if (wi !== italic && Math.abs(wd.slant - m.slant) >= 0.1) o.italic = wi;
        }
        if (opts.debug) o.slant = Math.round(wd.slant * 1000) / 1000;
        if (wd.u !== underline) o.underline = wd.u;
        if (wd.s !== strike) o.strike = wd.s;
        if ((wd.highlight || null) !== lineHl) o.highlight = wd.highlight || null;
      });
      var st = {
        family: f.name, weight: weight, italic: italic, size: round1(sizePx * toPt), sizePx: round1(sizePx),
        color: toHex(lineColor), paper: m.paper.hex, letterSpacing: spacing, mono: !!f.mono, slant: Math.round(m.slant * 100) / 100,
        score: Math.round(m.fam[f.name].iou * 1000) / 1000, words: wordStyles
      };
      if (opts.debug) st.debug = { base: m.base, top: m.top, ascent: m.ascent, asc100: asc, scores: Object.keys(m.fam).map(function (k) { return k + ':' + m.fam[k].score.toFixed(3) + '/' + m.fam[k].ratio.toFixed(2); }).join(' '), ref: ref };
      if (lineHl) st.highlight = lineHl;
      if (underline) st.underline = true;
      if (strike) st.strike = true;
      return st;
    });
    /* The page: family and body size by characters, paper by lines. */
    var sizes = {}, papers = {}, famChars = {};
    res.forEach(function (st, i) {
      if (!st || st.empty) return;
      var n = Math.max(1, String(lines[i].text || '').length), key = Math.round(st.size * 2) / 2;
      sizes[key] = (sizes[key] || 0) + n;
      famChars[st.family] = (famChars[st.family] || 0) + n;
    });
    res.forEach(function (st) { if (st) papers[st.paper] = (papers[st.paper] || 0) + 1; });
    var top = function (o, dflt) { return Object.keys(o).sort(function (a, b) { return o[b] - o[a]; })[0] || dflt; };
    return { lines: res, page: { family: top(famChars, winner), bodySize: +top(sizes, 0), paper: top(papers, '#ffffff') } };
  }
  function round1(v) { return Math.round(v * 10) / 10; }

  /* ---------- paragraphs ---------- */
  var BULLET = /^([•◦▪▫■□●○◆◇►▸‣⁃∙·➢✓✔❖◘–—\-*−])(\s+|$)/;
  var NUMBER = /^(\(?)(\d{1,3}|[a-z]|[A-Z]|[ivxlcdm]{1,7}|[IVXLCDM]{1,7})([.)])(\s+|$)/;
  function markerOf(text) {
    var t = String(text || '').replace(/^\s+/, ''), m = BULLET.exec(t);
    if (m) {
      if (!m[2] || !/\S/.test(t.slice(m[0].length))) return null;
      return { marker: m[1], kind: 'bullet' };
    }
    m = NUMBER.exec(t);
    if (m && m[4]) {
      var rest = t.slice(m[0].length);
      if (!/\S/.test(rest) || (m[1] === '(' && m[3] !== ')')) return null;
      if (/^\d+$/.test(m[2]) && /^\d/.test(rest)) return null;
      if (/^[a-zA-Z]$/.test(m[2]) && m[3] === '.' && /^[a-z]/.test(rest)) return null; /* "e. g." style abbreviations */
      return { marker: m[0].trim(), kind: 'number' };
    }
    return null;
  }
  function boxOf(o) {
    var b = o.bbox || o;
    if (b && b.w != null) return { x: +b.x, y: +b.y, w: +b.w, h: +b.h };
    var q = quadOf(o);
    if (!q) return null;
    var e = boundsOf([q]);
    return { x: e.x0, y: e.y0, w: e.x1 - e.x0, h: e.y1 - e.y0 };
  }
  function paragraphs(lines, styles, opts) {
    opts = opts || {};
    var st = styles && styles.lines ? styles.lines : (styles || []);
    var L = [];
    (lines || []).forEach(function (ln, i) {
      var b = boxOf(ln);
      if (!b || !(b.h > 0)) return;
      var s = st[i] || {};
      var size = ln.size || s.size || b.h * 0.8;
      var base = ln.baseline ? (ln.baseline.y0 + ln.baseline.y1) / 2 : b.y + b.h * 0.8;
      L.push({ i: i, x0: b.x, x1: b.x + b.w, y0: b.y, y1: b.y + b.h, base: base, size: size, text: String(ln.text || ''), st: s, bold: (s.weight || 400) >= 600 });
    });
    if (!L.length) return [];
    var pageLeft = Math.min.apply(null, L.map(function (l) { return l.x0; }));
    var groups = [], cur = null;
    L.forEach(function (l) {
      var mk = markerOf(l.text);
      if (cur) {
        var prev = cur.lines[cur.lines.length - 1], em = Math.max(prev.size, l.size);
        var step = l.base - prev.base, ratio = l.size / prev.size;
        var ok = step > 0.6 * em && step < 2.3 * em && ratio > 0.85 && ratio < 1.18;
        if (ok && cur.step && Math.abs(step - cur.step) > 0.3 * cur.step) ok = false;
        if (ok && (l.x1 < prev.x0 || l.x0 > prev.x1)) ok = false;
        if (ok && mk) ok = false;
        if (ok && prev.bold !== l.bold && (cur.lines.length === 1 || prev.text.length < 80)) ok = false;
        if (ok && !!prev.st.mono !== !!l.st.mono) ok = false;
        var leftAligned = Math.abs(prev.x0 - l.x0) < 0.8 * em;
        var colRight = Math.max(cur.right, l.x1);
        /* a short line ends a left-aligned paragraph */
        if (ok && leftAligned && prev.x1 < colRight - Math.max(3 * em, 0.15 * (colRight - Math.min(cur.left, l.x0))) && Math.abs((prev.x0 + prev.x1) / 2 - (l.x0 + l.x1) / 2) > em) ok = false;
        /* a first-line indent starts a paragraph (not under a list marker, whose next lines hang) */
        if (ok && !cur.list && l.x0 - prev.x0 > 1.2 * em && Math.abs(l.x1 - prev.x1) < 1.5 * em && cur.lines.length > 1) ok = false;
        if (ok) {
          cur.lines.push(l);
          cur.steps.push(step);
          cur.step = median(cur.steps);
          cur.left = Math.min(cur.left, l.x0); cur.right = Math.max(cur.right, l.x1);
          return;
        }
      }
      cur = { lines: [l], steps: [], step: 0, list: mk, left: l.x0, right: l.x1 };
      groups.push(cur);
    });
    /* body size for headings */
    var sizes = {};
    L.forEach(function (l) { var k = Math.round((l.st.size || l.size) * 2) / 2; sizes[k] = (sizes[k] || 0) + l.text.length; });
    var body = +(Object.keys(sizes).sort(function (a, b) { return sizes[b] - sizes[a]; })[0] || 11);
    var width = opts.width || 0;
    var out = groups.map(function (g) {
      var ls = g.lines, n = ls.length, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      ls.forEach(function (l) { x0 = Math.min(x0, l.x0); y0 = Math.min(y0, l.y0); x1 = Math.max(x1, l.x1); y1 = Math.max(y1, l.y1); });
      var em = median(ls.map(function (l) { return l.size; })), tol = 0.5 * em;
      var spread = function (arr) { return arr.length ? Math.max.apply(null, arr) - Math.min.apply(null, arr) : 0; };
      var align = 'left';
      if (n >= 2) {
        var lefts = ls.slice(1).map(function (l) { return l.x0; });
        var rightsNL = ls.slice(0, -1).map(function (l) { return l.x1; });
        var rightsAll = ls.map(function (l) { return l.x1; }), centres = ls.map(function (l) { return (l.x0 + l.x1) / 2; });
        var leftOk = spread(lefts) < tol, allLeft = spread(ls.map(function (l) { return l.x0; })) < tol;
        if (spread(rightsAll) < tol && !allLeft && spread(centres) >= tol) align = 'right';
        else if (spread(centres) < tol && !allLeft) align = 'center';
        else if (leftOk && rightsNL.length >= 2 && spread(rightsNL) < tol && ls[n - 1].x1 <= Math.max.apply(null, rightsNL) + tol) align = 'justify';
        else if (spread(rightsAll) < tol && spread(centres) < tol) align = n >= 3 ? 'justify' : 'left';
      } else if (width) {
        var c = (x0 + x1) / 2;
        if (Math.abs(c - width / 2) < 0.04 * width && x0 > 0.12 * width) align = 'center';
        else if (x1 > 0.8 * width && x0 > 0.45 * width) align = 'right';
      }
      var bodyLeft = n >= 2 ? median(ls.slice(1).map(function (l) { return l.x0; })) : ls[0].x0;
      var p = {
        lines: ls.map(function (l) { return l.i; }),
        rect: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 },
        align: align,
        lineHeight: n >= 2 ? Math.round(g.step / em * 100) / 100 : 1.2,
        indent: Math.round((bodyLeft - x0) * 100) / 100,
        firstIndent: Math.round((ls[0].x0 - bodyLeft) * 100) / 100,
        size: em, left: Math.round((x0 - pageLeft) * 100) / 100
      };
      if (g.list) p.list = g.list;
      p._text = ls.map(function (l) { return l.text; }).join(' ');
      p._bold = ls.every(function (l) { return l.bold; });
      p._size = median(ls.map(function (l) { return l.st.size || l.size; }));
      return p;
    });
    /* Headings, as the converter's classify does: bigger than the body, or a short bold line. */
    var cands = [];
    out.forEach(function (p) {
      if (p.lines.length > 3 || p._text.length > 200 || !/[A-Za-zÀ-ɏͰ-ϿЀ-ӿ]/.test(p._text) || p.list) return;
      var big = p._size >= body * 1.18;
      var boldLine = p._bold && p._size >= body * 0.95 && p.lines.length <= 2 && p._text.length <= 100 && !/[.,;:]$/.test(p._text.trim());
      if (big || boldLine) cands.push({ p: p, big: big });
    });
    if (cands.filter(function (c) { return !c.big; }).length > out.length * 0.4) cands = cands.filter(function (c) { return c.big; });
    var levels = [];
    cands.forEach(function (c) { if (c.big) { var k = Math.round(c.p._size); if (levels.indexOf(k) < 0) levels.push(k); } });
    levels.sort(function (a, b) { return b - a; });
    levels = levels.slice(0, 5);
    cands.forEach(function (c) {
      var lv = c.big ? levels.indexOf(Math.round(c.p._size)) + 1 : levels.length + 1;
      c.p.heading = clamp(lv || levels.length, 1, 6);
    });
    out.forEach(function (p) { delete p._text; delete p._bold; delete p._size; });
    return out;
  }

  /* ---------- mask ---------- */
  function inQuad(q, x, y) {
    var s = 0;
    for (var i = 0; i < 4; i++) {
      var a = q[i], b = q[(i + 1) % 4], c = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
      if (c !== 0) { var sg = c > 0 ? 1 : -1; if (s && sg !== s) return false; s = sg; }
    }
    return true;
  }
  /* Glyph mask of one quad on an image block: paper by mode, distance in luminance, Otsu. */
  function quadMask(Y, R, G, B, W, H, q, ox, oy) {
    var e = boundsOf([q]);
    var x0 = clamp(Math.floor(e.x0) - ox, 0, W), y0 = clamp(Math.floor(e.y0) - oy, 0, H), x1 = clamp(Math.ceil(e.x1) - ox, 0, W), y1 = clamp(Math.ceil(e.y1) - oy, 0, H);
    var w = x1 - x0, h = y1 - y0, inside = new Uint8Array(Math.max(0, w * h)), x, y, i;
    var rect = q[0][1] === q[1][1] && q[1][0] === q[2][0];
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) inside[y * w + x] = rect || inQuad(q, x + x0 + ox + 0.5, y + y0 + oy + 0.5) ? 1 : 0;
    var each = function (f) { for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) if (inside[yy * w + xx]) f((yy + y0) * W + xx + x0); };
    var m = modeOf(R, G, B, each), paper = m ? m.rgb : [255, 255, 255], pl = lumOf(paper[0], paper[1], paper[2]);
    var hist = new Uint32Array(256), sumSigned = 0, cnt = 0;
    each(function (j) { var dv = Y[j] - pl; hist[dv < 0 ? -dv : dv]++; });
    var t = otsu(hist), noise = quantile(hist, 0, 0.5);
    var thr = Math.max(8, 3 * noise, Math.round(0.12 * t));
    var mask = new Uint8Array(Math.max(0, w * h)), sr = 0, sg = 0, sb = 0, n = 0;
    var inkHist = new Uint32Array(256);
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      if (!inside[y * w + x]) continue;
      var j = (y + y0) * W + x + x0, dv = Y[j] - pl, ad = dv < 0 ? -dv : dv;
      if (ad > thr) { mask[y * w + x] = 1; sumSigned += dv; cnt++; if (ad > t) inkHist[ad]++; }
    }
    var cut = quantile(inkHist, t + 1, 0.7);
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      var j2 = (y + y0) * W + x + x0, dv2 = Y[j2] - pl;
      if ((dv2 < 0 ? -dv2 : dv2) >= cut) { sr += R[j2]; sg += G[j2]; sb += B[j2]; n++; }
    }
    return { mask: mask, x: x0, y: y0, w: w, h: h, paper: paper, ink: n ? [sr / n, sg / n, sb / n] : paper, threshold: thr, otsu: t, noise: noise, paperLum: pl, dark: cnt ? sumSigned < 0 : true, count: cnt };
  }
  function mask(canvas, quad) {
    var q = quadOf(quad);
    if (!q) return { mask: new Uint8Array(0), w: 0, h: 0, x: 0, y: 0, ink: '#000000', paper: '#ffffff', threshold: 0 };
    var e = boundsOf([q]);
    var img = readRect(canvas, e.x0, e.y0, e.x1 - e.x0 + 1, e.y1 - e.y0 + 1);
    var P = planes({ width: img.W, height: img.H, data: img.data });
    var r = quadMask(P.Y, P.R, P.G, P.B, img.W, img.H, q, img.ox, img.oy);
    return { mask: r.mask, w: r.w, h: r.h, x: r.x + img.ox, y: r.y + img.oy, ink: toHex(r.ink), paper: toHex(r.paper), threshold: r.threshold };
  }

  /* ---------- inpaint ---------- */
  function dilate(m, W, H, r) {
    var tmp = new Uint8Array(m.length), out = new Uint8Array(m.length), x, y, i;
    for (y = 0; y < H; y++) {
      var last = -1e9;
      for (x = 0; x < W; x++) { if (m[y * W + x]) last = x; if (x - last <= r) tmp[y * W + x] = 1; }
      last = 1e9;
      for (x = W - 1; x >= 0; x--) { if (m[y * W + x]) last = x; if (last - x <= r) tmp[y * W + x] = 1; }
    }
    for (x = 0; x < W; x++) {
      var lst = -1e9;
      for (y = 0; y < H; y++) { i = y * W + x; if (tmp[i]) lst = y; if (y - lst <= r) out[i] = 1; }
      lst = 1e9;
      for (y = H - 1; y >= 0; y--) { i = y * W + x; if (tmp[i]) lst = y; if (lst - y <= r) out[i] = 1; }
    }
    return out;
  }
  /* Sliding max (or min) over 2r+1 samples along rows, then columns (monotonic queue, O(n)). */
  function extreme(src, W, H, r, isMax) {
    var tmp = new Float32Array(src.length), out = new Float32Array(src.length), q = new Int32Array(Math.max(W, H) + 2 * r + 2);
    var better = isMax ? function (a, b) { return a >= b; } : function (a, b) { return a <= b; };
    var pass = function (from, to, n, stride, base) {
      var head = 0, tail = 0;
      for (var i = 0; i < n + r; i++) {
        if (i < n) {
          var v = from[base + i * stride];
          while (tail > head && better(v, from[base + q[tail - 1] * stride])) tail--;
          q[tail++] = i;
        }
        var c = i - r;
        if (c < 0) continue;
        while (q[head] < c - r) head++;
        to[base + c * stride] = from[base + q[head] * stride];
      }
    };
    var y, x;
    for (y = 0; y < H; y++) pass(src, tmp, W, 1, y * W);
    for (x = 0; x < W; x++) pass(tmp, out, H, W, x);
    return out;
  }
  /* Box sum over (2r+1)^2 with edge clamp, separable running sums; with a weight plane it averages only weighted samples. */
  function boxMean(src, wgt, W, H, r) {
    var n = W * H, tmp = new Float32Array(n), tw = new Float32Array(n), out = new Float32Array(n), ow = new Float32Array(n), x, y;
    for (y = 0; y < H; y++) {
      var s = 0, sw = 0, row = y * W;
      for (x = -r; x <= r; x++) { var xi = clamp(x, 0, W - 1), ww = wgt ? wgt[row + xi] : 1; s += src[row + xi] * ww; sw += ww; }
      for (x = 0; x < W; x++) {
        tmp[row + x] = s; tw[row + x] = sw;
        var xa = clamp(x - r, 0, W - 1), xb = clamp(x + r + 1, 0, W - 1), wa = wgt ? wgt[row + xa] : 1, wb = wgt ? wgt[row + xb] : 1;
        s += src[row + xb] * wb - src[row + xa] * wa; sw += wb - wa;
      }
    }
    for (x = 0; x < W; x++) {
      var s2 = 0, sw2 = 0;
      for (y = -r; y <= r; y++) { var yi = clamp(y, 0, H - 1) * W + x; s2 += tmp[yi]; sw2 += tw[yi]; }
      for (y = 0; y < H; y++) {
        var ii = y * W + x;
        out[ii] = sw2 > 1e-6 ? s2 / sw2 : 0; ow[ii] = sw2;
        var ya = clamp(y - r, 0, H - 1) * W + x, yb = clamp(y + r + 1, 0, H - 1) * W + x;
        s2 += tmp[yb] - tmp[ya]; sw2 += tw[yb] - tw[ya];
      }
    }
    return { v: out, w: ow };
  }
  /* Quads in groups whose bounding boxes stay under `span` on each side (top to bottom, then left to right). */
  function regionsOf(quads, lh, span) {
    var items = quads.map(function (q) { var b = boundsOf([q]); return { q: q, b: b }; }).sort(function (a, b) { return a.b.y0 - b.b.y0 || a.b.x0 - b.b.x0; });
    var out = [], cur = null;
    items.forEach(function (it) {
      if (cur) {
        var x0 = Math.min(cur.b.x0, it.b.x0), y0 = Math.min(cur.b.y0, it.b.y0), x1 = Math.max(cur.b.x1, it.b.x1), y1 = Math.max(cur.b.y1, it.b.y1);
        var near = it.b.y0 - cur.b.y1 < 2 * lh;
        if (near && y1 - y0 <= span && (x1 - x0 <= Math.max(span, cur.b.x1 - cur.b.x0, it.b.x1 - it.b.x0))) { cur.qs.push(it.q); cur.b = { x0: x0, y0: y0, x1: x1, y1: y1 }; return; }
      }
      cur = { qs: [it.q], b: it.b };
      out.push(cur);
    });
    return out.map(function (c) { return c.qs; });
  }
  function inpaint(canvas, shapes, opts) {
    opts = opts || {};
    var quads = (shapes || []).map(quadOf).filter(function (q) { return q && q.every(function (p) { return isFinite(p[0]) && isFinite(p[1]); }); });
    var cs = sizeOfCanvas(canvas);
    var none = { changed: false, region: { x: 0, y: 0, w: 0, h: 0 } };
    if (!quads.length || !cs.w || !cs.h) return none;
    var hs = quads.map(function (q) { return Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]); });
    var lh = opts.lineHeight || median(hs) || 12;
    /* The work buffers are about 60 bytes a pixel of the region: lines far apart (two edits at the top and bottom of a
       page, every paragraph with Convert all) are cleaned in separate regions of at most about 12 line heights, so a
       full-page scan never needs the whole picture at once. */
    if (!opts.oneRegion && quads.length > 1) {
      var parts = regionsOf(quads, lh, 12 * lh);
      if (parts.length > 1) {
        var any = false, u = null;
        parts.forEach(function (qs) {
          var r = inpaint(canvas, qs, Object.assign({}, opts, { lineHeight: lh, oneRegion: true }));
          any = any || r.changed;
          if (r.region.w && r.region.h) u = u ? { x0: Math.min(u.x0, r.region.x), y0: Math.min(u.y0, r.region.y), x1: Math.max(u.x1, r.region.x + r.region.w), y1: Math.max(u.y1, r.region.y + r.region.h) } : { x0: r.region.x, y0: r.region.y, x1: r.region.x + r.region.w, y1: r.region.y + r.region.h };
        });
        return { changed: any, region: u ? { x: u.x0, y: u.y0, w: u.x1 - u.x0, h: u.y1 - u.y0 } : none.region };
      }
    }
    var e = boundsOf(quads), grow = 3;
    var rx0 = clamp(Math.floor(e.x0) - grow, 0, cs.w), ry0 = clamp(Math.floor(e.y0) - grow, 0, cs.h);
    var rx1 = clamp(Math.ceil(e.x1) + grow, 0, cs.w), ry1 = clamp(Math.ceil(e.y1) + grow, 0, cs.h);
    if (rx1 <= rx0 || ry1 <= ry0) return none;
    var rad = Math.max(2, Math.round(0.6 * lh));
    var wx0 = Math.max(0, rx0 - rad), wy0 = Math.max(0, ry0 - rad), wx1 = Math.min(cs.w, rx1 + rad), wy1 = Math.min(cs.h, ry1 + rad);
    var W = wx1 - wx0, H = wy1 - wy0, N = W * H;
    var ctx = canvas.getContext ? canvas.getContext('2d') : null;
    var imgData = ctx ? ctx.getImageData(wx0, wy0, W, H) : null;
    var D = imgData ? imgData.data : readRect(canvas, wx0, wy0, W, H).data;
    var P = planes({ width: W, height: H, data: D });
    /* Text mask: every quad's glyphs, dilated by 2 px. */
    var m0 = new Uint8Array(N), darkVotes = 0, tmax = 0, nmax = 0, ref = new Int16Array(N).fill(-1);
    var r1 = Math.max(2, Math.round(0.3 * lh));
    quads.forEach(function (q) {
      var r = quadMask(P.Y, P.R, P.G, P.B, W, H, q, wx0, wy0);
      for (var y = 0; y < r.h; y++) for (var x = 0; x < r.w; x++) if (r.mask[y * r.w + x]) m0[(y + r.y) * W + x + r.x] = 1;
      darkVotes += r.count ? (r.dark ? 1 : -1) : 0;
      if (r.count && r.otsu > tmax) tmax = r.otsu;
      if (r.noise > nmax) nmax = r.noise;
      /* the paper each box sits on, for the residual below (first box wins where boxes overlap) */
      for (var yy = Math.max(0, r.y - r1); yy < Math.min(H, r.y + r.h + r1); yy++) for (var xx = Math.max(0, r.x - r1); xx < Math.min(W, r.x + r.w + r1); xx++) if (ref[yy * W + xx] < 0) ref[yy * W + xx] = r.paperLum;
    });
    var m = dilate(m0, W, H, 2);
    /* keep the mask inside the region */
    var lx0 = rx0 - wx0, ly0 = ry0 - wy0, lx1 = rx1 - wx0, ly1 = ry1 - wy0, x, y, i;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (m[y * W + x] && (x < lx0 + 1 || x >= lx1 - 1 || y < ly0 + 1 || y >= ly1 - 1)) m[y * W + x] = 0;
    var count = 0;
    for (i = 0; i < N; i++) count += m[i];
    if (!count) return { changed: false, region: { x: rx0, y: ry0, w: rx1 - rx0, h: ry1 - ry0 } };
    /* Background: a max filter (min for light text) over about 0.6 of a line, then a box blur; then the local residual of
       the untouched pixels (a highlight, shading) is added back so the fill meets its surroundings. */
    var dark = darkVotes >= 0, chans = [new Float32Array(N), new Float32Array(N), new Float32Array(N)];
    for (i = 0; i < N; i++) { chans[0][i] = P.R[i]; chans[1][i] = P.G[i]; chans[2][i] = P.B[i]; }
    var bgs = chans.map(function (c) { return boxMean(extreme(c, W, H, rad, dark), null, W, H, Math.max(1, rad >> 1)).v; });
    /* the residual is read from untouched pixels on the box's own paper: not other words next to it, not the white page
       around a highlight */
    var keep = new Float32Array(N), cut = Math.max(10, Math.min(24, 3 * nmax)), fill = [];
    for (i = 0; i < N; i++) {
      if (m[i] || ref[i] < 0) continue;
      var dy = P.Y[i] - ref[i];
      keep[i] = (dy < 0 ? -dy : dy) < cut ? 1 : 0;
    }
    chans.forEach(function (c, ci) {
      var bg = bgs[ci];
      var res = new Float32Array(N);
      for (var j = 0; j < N; j++) res[j] = c[j] - bg[j];
      var corr = boxMean(res, keep, W, H, r1);
      var f = new Float32Array(N);
      for (j = 0; j < N; j++) f[j] = bg[j] + (corr.w[j] > 0.5 ? corr.v[j] : 0);
      fill.push(f);
    });
    /* Textured or photo backgrounds: masked diffusion (24 passes of neighbour averaging over the mask). */
    var band = dilate(m, W, H, 4), sum = 0, sum2 = 0, bn = 0;
    for (i = 0; i < N; i++) if (band[i] && !m[i]) { var yv = P.Y[i]; sum += yv; sum2 += yv * yv; bn++; }
    var sd = bn ? Math.sqrt(Math.max(0, sum2 / bn - (sum / bn) * (sum / bn))) : 0;
    var idx = new Int32Array(count), c2 = 0;
    for (i = 0; i < N; i++) if (m[i]) idx[c2++] = i;
    if (sd > 14) {
      fill.forEach(function (f, ch) {
        var orig = chans[ch], v = new Float32Array(N);
        for (var j = 0; j < N; j++) v[j] = m[j] ? f[j] : orig[j];
        for (var pass = 0; pass < 24; pass++) {
          for (var t = 0; t < count; t++) {
            var p = idx[t], px = p % W, s = 0, n = 0;
            if (px > 0) { s += v[p - 1]; n++; }
            if (px < W - 1) { s += v[p + 1]; n++; }
            if (p >= W) { s += v[p - W]; n++; }
            if (p < N - W) { s += v[p + W]; n++; }
            v[p] = s / n;
          }
        }
        fill[ch] = v;
      });
    }
    /* Write the mask, then a 1 px feather just outside it. */
    var changed = false, j4;
    for (var t2 = 0; t2 < count; t2++) {
      i = idx[t2]; j4 = i * 4;
      for (var ch = 0; ch < 3; ch++) { var nv = Math.round(clamp(fill[ch][i], 0, 255)); if (D[j4 + ch] !== nv) { D[j4 + ch] = nv; changed = true; } }
    }
    for (y = ly0; y < ly1; y++) for (x = lx0; x < lx1; x++) {
      i = y * W + x;
      if (m[i]) continue;
      if (!((x > 0 && m[i - 1]) || (x < W - 1 && m[i + 1]) || (y > 0 && m[i - W]) || (y < H - 1 && m[i + W]))) continue;
      j4 = i * 4;
      for (var c3 = 0; c3 < 3; c3++) { var fv = Math.round((chans[c3][i] + clamp(fill[c3][i], 0, 255)) / 2); if (D[j4 + c3] !== fv) { D[j4 + c3] = fv; changed = true; } }
    }
    if (changed && ctx && imgData) ctx.putImageData(imgData, wx0, wy0, lx0, ly0, lx1 - lx0, ly1 - ly0);
    else if (changed && canvas.data) {
      for (y = ly0; y < ly1; y++) for (x = lx0; x < lx1; x++) { var si2 = (y * W + x) * 4, di = ((y + wy0) * cs.w + x + wx0) * 4; canvas.data[di] = D[si2]; canvas.data[di + 1] = D[si2 + 1]; canvas.data[di + 2] = D[si2 + 2]; }
    }
    return { changed: changed, region: { x: rx0, y: ry0, w: rx1 - rx0, h: ry1 - ry0 }, textured: sd > 14 };
  }

  LE.ocrStyle = {
    analyze: analyze,
    paragraphs: paragraphs,
    inpaint: inpaint,
    mask: mask,
    ready: ready,
    markerOf: markerOf,
    _internals: {
      otsu: otsu, paperOf: paperOf, inkOf: inkOf, shearScore: shearScore, shearScores: shearScores, SHEARS: SHEARS, iou: iou,
      renderLine: renderLine, deltaE: deltaE, fitSpacing: fitSpacing, metrics: metrics, families: function () { return baseFamilies(loadedFaces()); }
    }
  };
})(typeof window !== 'undefined' ? window : self);

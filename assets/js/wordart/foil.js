/* JustEdit: Word art, "Foil and glitter" (LE.wordart style `foil`). Reference: docs/WORDART.md.

   Metallic lettering: gold, rose gold, silver, copper, holographic and two colour foils, in five finishes
   (smooth foil, crinkled foil, fine glitter, chunky glitter, brushed metal), with an embossed edge, a thin
   outline, a soft shadow and optional sparkle glints.

   How it is drawn. The words are set as a mask. Every pixel inside the letters looks a brightness up in a
   "room" profile (one period of soft reflection with a hard horizon, ROOM below) at a position that depends on
   where the pixel is along the light, and on how the surface there leans: flat for smooth foil, one lean per
   facet for crinkled foil (the leans come from an fbm height field, so neighbouring facets agree), one random
   flake per cell for glitter, fine streaks for brushed metal. The letter's own alpha, blurred, is a height map
   whose slope lights the embossed edge. Brightness then goes through the metal's colour ramp.

   The textures are worked out once per size and kept (see `texCache`), only inside the letters' box.
   Our own code and art: every texture is made here, nothing is fetched except this site's own fonts. */
(function () {
  'use strict';
  var W = window.LE && window.LE.wordart;
  if (!W) return;
  var clamp = W.clamp, lerp = W.lerp;

  /* ---------- Metals: a ramp from deep shadow to hot highlight, an outline tone, and flake tints for glitter ---------- */
  var METALS = {
    gold: { name: 'Gold', stops: ['#2A1703', '#6A400C', '#A97313', '#D9A32A', '#F2CC5A', '#F9E28C', '#FFF8D8'], edge: '#3B2305', tints: ['#FF9A4D', '#FFF3B8', '#FFC2D1'] },
    rose: { name: 'Rose gold', stops: ['#33110F', '#73322E', '#B26055', '#D98C7C', '#F0B6A5', '#F8CFC0', '#FFF4EE'], edge: '#40171A', tints: ['#FFD9A8', '#FF8FA3', '#FFFFFF'] },
    silver: { name: 'Silver', stops: ['#181B21', '#434A55', '#808995', '#B4BCC6', '#DADFE6', '#F1F4F7', '#FFFFFF'], edge: '#20242B', tints: ['#BFD9FF', '#FFE9C4', '#E3CCFF'] },
    copper: { name: 'Copper', stops: ['#270D05', '#66260F', '#A34A1C', '#CF7437', '#EBA066', '#F6C494', '#FFF0DE'], edge: '#34130A', tints: ['#FFD08A', '#FF7A59', '#FFE8D6'] },
    holo: { name: 'Holographic', holo: true, stops: ['#1A1538', '#3B3876', '#7882C6', '#B2C0EC', '#DBE4FA', '#F3F6FF', '#FFFFFF'], edge: '#2B215A', tints: [] },
    emerald: { name: 'Emerald', stops: ['#021C14', '#07402E', '#0E6E51', '#23A078', '#63CEA2', '#A5E8C8', '#ECFFF6'], edge: '#03261B', tints: ['#C9FF9E', '#8CF5E6', '#FFF3B8'] },
    royal: { name: 'Royal blue', stops: ['#060C2B', '#11206E', '#1F3DB3', '#4169E1', '#7FA2F6', '#B3C9FD', '#F0F5FF'], edge: '#0A1238', tints: ['#9EE8FF', '#C9B8FF', '#FFFFFF'] }
  };
  var RAINBOW = ['#FF7AC4', '#B58BFF', '#6CA6FF', '#5FE3DE', '#8AF3A6', '#F6F185', '#FFAE6B', '#FF7AC4'];
  var luts = {};
  function lutOf(stops, key) {
    if (luts[key]) return luts[key];
    var n = 1024, out = new Uint8Array(n * 3);
    for (var i = 0; i < n; i++) { var c = W.rgb(W.ramp(stops, i / (n - 1))); out[i * 3] = c[0]; out[i * 3 + 1] = c[1]; out[i * 3 + 2] = c[2]; }
    luts[key] = out;
    return out;
  }

  /* ---------- The room the metal reflects: one period, 0..1 bright. A slow climb, a bright plateau, a hard drop. ---------- */
  var ROOM_STOPS = [[0, 0.33], [0.16, 0.47], [0.34, 0.74], [0.47, 0.90], [0.53, 0.87], [0.585, 0.36], [0.70, 0.17], [0.85, 0.25], [1, 0.33]];
  var ROOM = (function () {
    var n = 1024, out = new Float32Array(n + 2), k = 0;
    for (var i = 0; i <= n + 1; i++) {
      var u = (i % n) / n;
      if (i % n === 0) k = 0;
      while (k < ROOM_STOPS.length - 2 && u > ROOM_STOPS[k + 1][0]) k++;
      var a = ROOM_STOPS[k], b = ROOM_STOPS[k + 1], t = clamp((u - a[0]) / (b[0] - a[0]), 0, 1);
      t = t * t * (3 - 2 * t);
      out[i] = lerp(a[1], b[1], t);
    }
    return out;
  })();

  /* ---------- Lettering ---------- */
  var FONTS = {
    'Playfair Display': { w: 900, kind: 'serif', bold: true },
    'Abril Fatface': { w: 400, kind: 'serif', bold: true },
    'Cinzel': { w: 900, kind: 'serif', bold: true, caps: true },
    'Great Vibes': { w: 400, kind: 'script', script: true, thin: true },
    'Dancing Script': { w: 700, kind: 'script', script: true },
    'Pacifico': { w: 400, kind: 'script', script: true, bold: true },
    'Anton': { w: 400, kind: 'sans', bold: true },
    'Montserrat': { w: 900, kind: 'sans', bold: true }
  };
  var FONT_NAMES = Object.keys(FONTS), FONT_DEFAULT = 'Playfair Display';
  /* Any family in the font library: the faces above keep their tuned settings; any other is described from the library
     (its boldest cut; a handwriting face counts as a script, so it is not spaced out). */
  var faceCache = {};
  function faceOf(family) {
    if (FONTS[family]) return FONTS[family];
    if (faceCache[family]) return faceCache[family];
    var f = W.face(family, FONTS, FONT_DEFAULT, 'heavy');
    if (FONTS[f.family]) return FONTS[f.family];
    return (faceCache[family] = { w: f.w, kind: f.kind, script: f.script, bold: f.w >= 600 });
  }
  function familyOf(name) { return W.face(name, FONTS, FONT_DEFAULT, 'heavy').family; }

  var GROUNDS = { navy: '#0B1533', black: '#0D0D10', green: '#0B3B2E', wine: '#4A0F1E', plum: '#2A1238', blush: '#F8DDD9', ivory: '#FBF5E8' };
  var GROUND_LIST = Object.keys(GROUNDS).map(function (k) { return GROUNDS[k]; });

  function h2(ix, iy, s) {
    var h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ s;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  var probe = null;
  function probeCtx() { if (!probe) probe = W.canvas(8, 8).getContext('2d'); return probe; }
  var LS_OK = (function () { try { return 'letterSpacing' in probeCtx(); } catch (e) { return false; } })();
  function simple(text) { return !/[^\u0020-\u024F]/.test(text); }
  /* The canvas font string, with the library's stand-in families for scripts the chosen face cannot draw. */
  function fontCss(px, family, f) {
    var str = W.css(px, family, f.w, false, f.kind), extra = [];
    try { extra = (window.LE.fonts && window.LE.fonts.fallbacks && window.LE.fonts.fallbacks(family)) || []; } catch (e) { extra = []; }
    if (!extra.length) return str;
    return str.replace('"' + family + '", ', '"' + family + '", ' + extra.map(function (x) { return '"' + x + '"'; }).join(', ') + ', ');
  }

  /* Long lines are broken at spaces into a block that is roughly square; a word with no spaces is cut. */
  function wrapText(text) {
    var out = [];
    String(text == null ? '' : text).replace(/\r/g, '').split('\n').forEach(function (ln) {
      ln = ln.replace(/\s+/g, ' ').trim();
      if (!ln) return;
      var len = Array.from(ln).length;
      if (len <= 22) { out.push(ln); return; }
      var target = clamp(Math.ceil(Math.sqrt(len * 2.6)), 10, 26), words = [], cur = '';
      ln.split(' ').forEach(function (w) {
        var a = Array.from(w);
        while (a.length > 28) words.push(a.splice(0, 24).join(''));
        if (a.length) words.push(a.join(''));
      });
      words.forEach(function (w) {
        if (cur && Array.from(cur).length + 1 + Array.from(w).length > target) { out.push(cur); cur = w; }
        else cur = cur ? cur + ' ' + w : w;
      });
      if (cur) out.push(cur);
    });
    return out.slice(0, 24);
  }
  function setSpacing(ctx, px) { if (LS_OK) ctx.letterSpacing = (Math.round(px * 100) / 100) + 'px'; }
  /* The ink of one line at the context's font: l and r are how far it reaches left and right of the pen, a and d above and below the baseline. */
  function measure(ctx, text, ls, px) {
    setSpacing(ctx, ls);
    var m = ctx.measureText(text), l = m.actualBoundingBoxLeft, r = m.actualBoundingBoxRight, a = m.actualBoundingBoxAscent, d = m.actualBoundingBoxDescent;
    if (!isFinite(l) || !isFinite(r)) { l = 0; r = m.width; }
    if (!isFinite(a) || !isFinite(d)) { a = px * 0.75; d = px * 0.2; }
    if (!LS_OK && ls && simple(text)) r += ls * Math.max(0, Array.from(text).length - 1);
    return { l: l, r: r, a: a, d: d };
  }
  function drawLine(ctx, text, x, y, ls, stroke) {
    if (LS_OK || !ls || !simple(text)) {
      setSpacing(ctx, ls);
      if (stroke) ctx.strokeText(text, x, y);
      ctx.fillText(text, x, y);
      return;
    }
    var chars = Array.from(text), pre = '';
    for (var i = 0; i < chars.length; i++) {
      var cx = x + ctx.measureText(pre).width + ls * i;
      if (stroke) ctx.strokeText(chars[i], cx, y);
      ctx.fillText(chars[i], cx, y);
      pre += chars[i];
    }
  }

  /* Where every line goes on a canvas whose long edge is `size`. */
  function layoutOf(spec, family, size) {
    var f = faceOf(family), lines = wrapText(spec.text), ctx = probeCtx(), B = 200, sp = spec.spacing / 100, rows = [];
    ctx.font = fontCss(B, family, f);
    lines.forEach(function (t) {
      var m = measure(ctx, t, sp * B, B), w = m.l + m.r;
      if (!(w > 0.5)) return;
      rows.push({ text: t, m: m, w: w, k: 1 });
    });
    if (!rows.length) return null;
    var wref = 0;
    rows.forEach(function (r) { if (r.w > wref) wref = r.w; });
    if (spec.layout === 'fit' && rows.length > 1) rows.forEach(function (r) { r.k = Math.min(wref / r.w, rows.length > 4 ? 1.7 : 2.3); });
    var gap = (spec.gap / 100) * 0.55 * B, y = 0, bw = 0, kSum = 0;
    rows.forEach(function (r, i) {
      var a = Math.max(r.m.a, B * 0.3) * r.k, d = Math.max(r.m.d, 0) * r.k;
      if (i) y += gap * (r.k + rows[i - 1].k) / 2;
      r.base = y + a;
      y += a + d;
      if (r.w * r.k > bw) bw = r.w * r.k;
      kSum += r.k;
    });
    var bh = y, emB = B * kSum / rows.length;
    emB = Math.min(emB, Math.max(bw, bh) * 0.9);
    var mar = emB * 0.11 + (spec.bgOn ? Math.max(bw, bh) * 0.085 + emB * 0.1 : 0);
    var fw = bw + mar * 2, fh = bh + mar * 2;
    if (spec.bgOn) { fh = Math.max(fh, fw * 0.46); fw = Math.max(fw, fh * 0.46); }   /* a backdrop is a card, never a thin strip */
    var z = size / Math.max(fw, fh), top = (fh - bh) / 2;
    var cw = Math.max(8, Math.round(fw * z)), ch = Math.max(8, Math.round(fh * z));
    var out = { w: cw, h: ch, em: emB * z, family: family, weight: f.w, kind: f.kind, lines: [], chars: 0 };
    rows.forEach(function (r) {
      var px = B * r.k * z, cx = cw / 2;
      out.lines.push({ text: r.text, px: px, ls: sp * px, x: cx - (r.m.r - r.m.l) * r.k * z / 2, y: (top + r.base) * z });
      out.chars += Array.from(r.text.replace(/\s/g, '')).length;
    });
    return out;
  }
  function paintText(ctx, L, stroke) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    L.lines.forEach(function (ln) {
      ctx.font = fontCss(ln.px, L.family, faceOf(L.family));
      drawLine(ctx, ln.text, ln.x, ln.y, ln.ls, stroke);
    });
    setSpacing(ctx, 0);
  }

  /* ---------- Blur (three box passes come close to a Gaussian); the outside counts as empty ---------- */
  function boxH(src, dst, w, h, r) {
    var inv = 1 / (2 * r + 1);
    for (var y = 0; y < h; y++) {
      var row = y * w, acc = 0, x;
      for (x = 0; x <= r && x < w; x++) acc += src[row + x];
      for (x = 0; x < w; x++) {
        dst[row + x] = acc * inv;
        var add = x + r + 1, sub = x - r;
        if (add < w) acc += src[row + add];
        if (sub >= 0) acc -= src[row + sub];
      }
    }
  }
  function boxV(src, dst, w, h, r) {
    var inv = 1 / (2 * r + 1), acc = new Float32Array(w), x, y;
    for (y = 0; y <= r && y < h; y++) for (x = 0; x < w; x++) acc[x] += src[y * w + x];
    for (y = 0; y < h; y++) {
      var row = y * w, add = y + r + 1, sub = y - r;
      for (x = 0; x < w; x++) dst[row + x] = acc[x] * inv;
      if (add < h) { var ra = add * w; for (x = 0; x < w; x++) acc[x] += src[ra + x]; }
      if (sub >= 0) { var rs = sub * w; for (x = 0; x < w; x++) acc[x] -= src[rs + x]; }
    }
  }
  function blur(src, w, h, r, passes) {
    r = Math.max(1, Math.round(r));
    var a = new Float32Array(src), b = new Float32Array(src.length);
    for (var p = 0; p < passes; p++) { boxH(a, b, w, h, r); boxV(b, a, w, h, r); }
    return a;
  }

  /* ---------- The mask: the words as alpha, cut to their box. Kept between frames. ---------- */
  var maskCache = [], texCache = [];
  function keep(list, item, max) { list.unshift(item); while (list.length > max) list.pop(); return item; }
  function find(list, key) { for (var i = 0; i < list.length; i++) if (list[i].key === key) return list[i]; return null; }

  function maskOf(spec, family, size) {
    var key = [fontCss(1, family, faceOf(family)), spec.layout, spec.spacing, spec.gap, spec.bgOn ? 1 : 0, size, spec.text].join('|');
    var hit = find(maskCache, key);
    if (hit) return hit;
    var L = layoutOf(spec, family, size);
    if (!L) return keep(maskCache, { key: key, empty: true }, 3);
    var cv = W.canvas(L.w, L.h), ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff';
    paintText(ctx, L, false);
    var w = cv.width, h = cv.height, d = ctx.getImageData(0, 0, w, h).data;
    var x0 = w, y0 = h, x1 = -1, y1 = -1, x, y;
    for (y = 0; y < h; y++) {
      var row = y * w * 4 + 3;
      for (x = 0; x < w; x++) if (d[row + x * 4] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < 0) return keep(maskCache, { key: key, empty: true, L: L }, 3);
    var pad = Math.ceil(L.em * 0.07) + 3;
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
    var bw = x1 - x0 + 1, bh = y1 - y0 + 1, A = new Uint8Array(bw * bh);
    for (y = 0; y < bh; y++) { var src = ((y + y0) * w + x0) * 4 + 3, dst = y * bw; for (x = 0; x < bw; x++) A[dst + x] = d[src + x * 4]; }
    return keep(maskCache, { key: key, L: L, w: w, h: h, pad: pad, em: L.em, bx: x0, by: y0, bw: bw, bh: bh, A: A, heights: {} }, 3);
  }
  /* The letter's alpha blurred by r pixels: the height map the embossed edge is lit from. */
  function heightOf(M, r, passes) {
    r = Math.max(1, Math.round(r));
    var key = r + ':' + passes;
    if (!M.heights[key]) {
      var keys = Object.keys(M.heights);
      if (keys.length > 5) delete M.heights[keys[0]];
      var f = new Float32Array(M.A.length);
      for (var i = 0; i < f.length; i++) f[i] = M.A[i] / 255;
      M.heights[key] = blur(f, M.bw, M.bh, r, passes);
    }
    return M.heights[key];
  }

  /* ---------- Textures: T (brightness 0..1), HOT (extra white), PH (rainbow position, holographic only), TINT (glitter flakes) ---------- */
  function cellsOf(M, c, s) {
    var cx0 = Math.floor(M.bx / c) - 1, cy0 = Math.floor(M.by / c) - 1;
    var cols = Math.floor((M.bx + M.bw) / c) - cx0 + 2, rows = Math.floor((M.by + M.bh) / c) - cy0 + 2, n = cols * rows;
    var PX = new Float32Array(n), PY = new Float32Array(n);
    for (var j = 0; j < rows; j++) for (var i = 0; i < cols; i++) {
      var k = j * cols + i;
      PX[k] = (cx0 + i + 0.08 + 0.84 * h2(cx0 + i, cy0 + j, s)) * c;
      PY[k] = (cy0 + j + 0.08 + 0.84 * h2(cx0 + i, cy0 + j, s ^ 0x5bd1e995)) * c;
    }
    return { cx0: cx0, cy0: cy0, cols: cols, n: n, PX: PX, PY: PY };
  }

  function textureOf(M, spec, Lx, Ly, holo, fast) {
    var key = [M.key, spec.finish, spec.grain, spec.seed, spec.angle, holo ? 1 : 0, fast ? 1 : 0].join('|');
    var hit = find(texCache, key);
    if (hit) return hit;
    var w = M.bw, h = M.bh, n = w * h, A = M.A, em = M.em, bx = M.bx, by = M.by;
    var s = (Math.round(spec.seed) | 0) || 1, g = clamp(spec.grain / 100, 0, 1), finish = spec.finish;
    var T = new Float32Array(n), HOT = new Float32Array(n), PH = holo ? new Float32Array(n) : null, TINT = null, BLOOM = null;
    var rnd = W.rng(s * 7919 + 17), period = Math.min(em * 1.6, Math.max(em * 0.5, (Math.abs((w - 2 * M.pad) * Lx) + Math.abs((h - 2 * M.pad) * Ly)) / 2.3)), ph0 = rnd(), hph0 = rnd();
    var wn = W.noise(s + 101), ws = 1 / (em * 1.5);
    var ha = Math.atan2(Ly, Lx) + 0.7, hx = Math.cos(ha) / (em * 2.6), hy = Math.sin(ha) / (em * 2.6);
    var ipx = Lx / period, ipy = Ly / period;
    var x, y, i, ax, ay, wv, q, u, f, k, e;
    function room(v) { v -= Math.floor(v); var ff = v * 1024, kk = ff | 0; return ROOM[kk] + (ROOM[kk + 1] - ROOM[kk]) * (ff - kk); }

    if (finish === 'fine' || finish === 'chunky') {
      /* glitter: a bed of small flakes with bigger ones lying over about half of it. Every flake has its own brightness;
         a share are blown out to white (more of them where the light band falls) and a few carry a tint. */
      var cA = Math.max(1.4, em * lerp(0.010, 0.026, g) * (finish === 'chunky' ? 1.7 : 1)), cB = cA * 1.9;
      var CA = cellsOf(M, cA, s), CB = cellsOf(M, cB, s + 977), cj, ci, L2, kk2, ddx, ddy, dd, dy, dx, rowk, fx1 = 0, fy1 = 0;
      var layers = [CA, CB];
      for (L2 = 0; L2 < 2; L2++) {
        var CC = layers[L2];
        CC.R1 = new Float32Array(CC.n); CC.R2 = new Float32Array(CC.n); CC.TI = new Uint8Array(CC.n); CC.HJ = new Float32Array(CC.n); CC.ON = new Uint8Array(CC.n); CC.GX = new Float32Array(CC.n); CC.GY = new Float32Array(CC.n);
        for (k = 0; k < CC.n; k++) {
          ci = k % CC.cols + CC.cx0; cj = Math.floor(k / CC.cols) + CC.cy0;
          var a1 = h2(ci, cj, s + 11 + L2), a2 = h2(ci, cj, s + 23 + L2), a3 = h2(ci, cj, s + 37 + L2);
          CC.R1[k] = 0.08 + 0.9 * Math.pow(a1, 1.7);
          CC.R2[k] = a2;
          CC.TI[k] = a3 < 0.066 ? 1 + Math.floor(a3 / 0.022) : 0;
          CC.HJ[k] = h2(ci, cj, s + 51 + L2) - 0.5;
          CC.ON[k] = L2 === 0 || h2(ci, cj, s + 67) < 0.46 ? 1 : 0;
          var ga = h2(ci, cj, s + 83 + L2) * 6.2832, gm = 0.55 / (L2 ? cB : cA);
          CC.GX[k] = Math.cos(ga) * gm; CC.GY[k] = Math.sin(ga) * gm;
        }
      }
      TINT = new Uint8Array(n);
      var icA = 1 / cA, icB = 1 / cB;
      for (y = 0; y < h; y++) {
        ay = by + y;
        var gyA = Math.floor(ay * icA) - CA.cy0, gyB = Math.floor(ay * icB) - CB.cy0;
        for (x = 0; x < w; x++) {
          i = y * w + x;
          if (!A[i]) continue;
          ax = bx + x;
          wv = wn(ax * ws, ay * ws) - 0.5;
          q = ax * ipx + ay * ipy + ph0 + wv * 0.45;
          e = room(q);
          var lit = 0.4 + 0.92 * e, cut = 0.028 + 0.13 * e * e;
          /* the bed */
          var gxc = Math.floor(ax * icA) - CA.cx0, d1 = 1e12, d2 = 1e12, b1 = 0, b2 = 0;
          for (dy = -1; dy <= 1; dy++) {
            rowk = (gyA + dy) * CA.cols + gxc;
            for (dx = -1; dx <= 1; dx++) {
              kk2 = rowk + dx; ddx = CA.PX[kk2] - ax; ddy = CA.PY[kk2] - ay; dd = ddx * ddx + ddy * ddy;
              if (dd < d1) { d2 = d1; b2 = b1; d1 = dd; b1 = kk2; fx1 = ddx; fy1 = ddy; } else if (dd < d2) { d2 = dd; b2 = kk2; }
            }
          }
          var mw = 0.5 + 0.5 * Math.min(1, (Math.sqrt(d2) - Math.sqrt(d1)) * 0.45);
          var h1 = CA.R2[b1] < cut ? 1 : 0, hh2 = CA.R2[b2] < cut ? 1 : 0;
          var tv = (h1 ? 1 : CA.R1[b1] * lit * (1 + fx1 * CA.GX[b1] + fy1 * CA.GY[b1])) * mw + (hh2 ? 1 : CA.R1[b2] * lit) * (1 - mw), hv = h1 * mw + hh2 * (1 - mw);
          var ti = h1 ? 0 : CA.TI[b1], hj = CA.HJ[b1];
          /* the bigger flakes on top */
          gxc = Math.floor(ax * icB) - CB.cx0; d1 = 1e12; d2 = 1e12; b1 = 0; b2 = 0;
          for (dy = -1; dy <= 1; dy++) {
            rowk = (gyB + dy) * CB.cols + gxc;
            for (dx = -1; dx <= 1; dx++) {
              kk2 = rowk + dx; ddx = CB.PX[kk2] - ax; ddy = CB.PY[kk2] - ay; dd = ddx * ddx + ddy * ddy;
              if (dd < d1) { d2 = d1; b2 = b1; d1 = dd; b1 = kk2; fx1 = ddx; fy1 = ddy; } else if (dd < d2) { d2 = dd; b2 = kk2; }
            }
          }
          if (CB.ON[b1] || CB.ON[b2]) {
            mw = 0.5 + 0.5 * Math.min(1, (Math.sqrt(d2) - Math.sqrt(d1)) * 0.45);
            var t1 = tv, t2 = tv, o1 = hv, o2 = hv;
            if (CB.ON[b1]) { h1 = CB.R2[b1] < cut ? 1 : 0; t1 = h1 ? 1 : CB.R1[b1] * lit * (1 + fx1 * CB.GX[b1] + fy1 * CB.GY[b1]); o1 = h1; ti = h1 ? 0 : CB.TI[b1]; hj = CB.HJ[b1]; }
            if (CB.ON[b2]) { hh2 = CB.R2[b2] < cut ? 1 : 0; t2 = hh2 ? 1 : CB.R1[b2] * lit; o2 = hh2; }
            tv = t1 * mw + t2 * (1 - mw); hv = o1 * mw + o2 * (1 - mw);
          }
          T[i] = tv; HOT[i] = hv; TINT[i] = ti;
          if (PH) PH[i] = ax * hx + ay * hy + hph0 + wv * 0.5 + hj * 0.42;
        }
      }
      if (!fast) BLOOM = blur(HOT, w, h, Math.max(1, cA * 0.9), 2);
    } else if (finish === 'crinkled') {
      /* crinkled foil: a height field of flat triangles at three sizes and turns (straight creases, facets of every shape)
         on a slow fbm swell. Its slope bends where each facet looks into the room, so facets catch the light one by one. */
      var c = Math.max(4, em * lerp(0.14, 0.44, g)), HF = new Float32Array(n), fb = W.fbm(s + 7, 3), fbs = 1 / (c * 2.6);
      var wa = W.noise(s + 211), wb = W.noise(s + 223), wf = 1 / (c * 2.2), bend = c * 0.9;
      var OCT = [[1, 1, 0.35 + rnd() * 0.5], [0.46, 0.62, 1.6 + rnd() * 0.5], [0.21, 0.3, 2.9 + rnd() * 0.5]];
      var F2 = 0.3660254, oi;
      for (y = 0; y < h; y++) {
        ay = by + y;
        for (x = 0; x < w; x++) {
          i = y * w + x;
          if (!A[i] && !(x > 0 && A[i - 1]) && !(x < w - 1 && A[i + 1]) && !(y > 0 && A[i - w]) && !(y < h - 1 && A[i + w])) continue;
          ax = bx + x;
          var hsum = (fb(ax * fbs, ay * fbs) - 0.5) * c * 1.5;
          var px = ax + (wa(ax * wf, ay * wf) - 0.5) * bend, py = ay + (wb(ax * wf, ay * wf) - 0.5) * bend;
          for (oi = 0; oi < 3; oi++) {
            var oc = OCT[oi], sz = c * oc[0], cs = Math.cos(oc[2]) / sz, sn = Math.sin(oc[2]) / sz;
            var rx = px * cs - py * sn + oi * 17.3, ry = px * sn + py * cs + oi * 9.1, sk = (rx + ry) * F2;
            var xs = rx + sk, ys = ry + sk, ii = Math.floor(xs), jj = Math.floor(ys), fu = xs - ii, fv = ys - jj, so = s + oi * 101;
            var hv0 = h2(ii, jj, so), hv2 = h2(ii + 1, jj + 1, so);
            hsum += sz * oc[1] * (fu > fv ? hv0 * (1 - fu) + h2(ii + 1, jj, so) * (fu - fv) + hv2 * fv : hv0 * (1 - fv) + h2(ii, jj + 1, so) * (fv - fu) + hv2 * fu);
          }
          HF[i] = hsum;
        }
      }
      for (y = 1; y < h - 1; y++) {
        ay = by + y;
        for (x = 1; x < w - 1; x++) {
          i = y * w + x;
          if (!A[i]) continue;
          ax = bx + x;
          var gx = (HF[i + 1] - HF[i - 1]) * 0.5, gy = (HF[i + w] - HF[i - w]) * 0.5;
          var lap = (HF[i + 1] + HF[i - 1] + HF[i + w] + HF[i - w] - 4 * HF[i]);
          wv = wn(ax * ws, ay * ws) - 0.5;
          var lean = -(gx * Lx + gy * Ly);
          q = ax * ipx + ay * ipy + ph0 + wv * 0.4 + lean * 0.5;
          e = room(q);
          var ridge = lap < 0 ? Math.min(1, -lap * 0.9) : -Math.min(1, lap * 0.9) * 0.6;
          T[i] = e + ridge * 0.07 + lean * 0.10;
          HOT[i] = (e > 0.9 ? (e - 0.9) * 4 : 0) + (ridge > 0.4 ? (ridge - 0.4) * 0.22 * e : 0);
          if (PH) PH[i] = ax * hx + ay * hy + hph0 + wv * 0.5 + (gx * Ly - gy * Lx) * 0.2 + lean * 0.1;
        }
      }
    } else if (finish === 'brushed') {
      var n1 = W.noise(s + 31), n2 = W.noise(s + 47), n3 = W.noise(s + 59);
      var sx = 0.9986, sy = -0.0523, w1 = em * lerp(0.004, 0.017, g);
      var ul = 1 / (em * 2.4), vl = 1 / w1;
      for (y = 0; y < h; y++) {
        ay = by + y;
        for (x = 0; x < w; x++) {
          i = y * w + x;
          if (!A[i]) continue;
          ax = bx + x;
          var uu = ax * sx + ay * sy, vv = ay * sx - ax * sy;
          var st = 0.42 * n1(uu * ul, vv * vl) + 0.33 * n2(uu * ul * 2.3, vv * vl * 2.2) + 0.25 * n3(uu * ul * 5.1, vv * vl * 4.6);
          wv = wn(ax * ws, ay * ws) - 0.5;
          q = ax * ipx + ay * ipy + ph0 + wv * 0.3 + (st - 0.5) * 0.1;
          e = (room(q - 0.07) + room(q - 0.025) + room(q + 0.025) + room(q + 0.07)) * 0.25;   /* a brushed face blurs what it reflects */
          T[i] = 0.5 + (e - 0.5) * 0.85 + (st - 0.5) * 0.42;
          HOT[i] = st > 0.76 ? (st - 0.76) * 1.1 * e : 0;
          if (PH) PH[i] = ax * hx + ay * hy + hph0 + wv * 0.4 + (st - 0.5) * 0.25;
        }
      }
    } else {
      /* smooth foil: the room, gently bent, with three thin streaks of glare */
      var streaks = [[0.485, 0.012, 0.55], [0.20 + rnd() * 0.1, 0.008, 0.3], [0.80 + rnd() * 0.1, 0.007, 0.22]];
      for (y = 0; y < h; y++) {
        ay = by + y;
        for (x = 0; x < w; x++) {
          i = y * w + x;
          if (!A[i]) continue;
          ax = bx + x;
          wv = wn(ax * ws, ay * ws) - 0.5;
          q = ax * ipx + ay * ipy + ph0 + wv * 0.5;
          var q2 = q * 2.3 + 0.37 + (wn(ax * ws * 2.3 + 31.7, ay * ws * 2.3 + 7.3) - 0.5) * 0.9;
          u = q - Math.floor(q); f = u * 1024; k = f | 0;
          e = (ROOM[k] + (ROOM[k + 1] - ROOM[k]) * (f - k)) * 0.8 + room(q2) * 0.2;
          var hot = 0;
          for (var si = 0; si < 3; si++) { var sd = u - streaks[si][0]; sd -= Math.round(sd); sd /= streaks[si][1]; if (sd > -3 && sd < 3) hot += streaks[si][2] * Math.exp(-sd * sd); }
          T[i] = e + (h2(ax, ay, s) - 0.5) * 0.02;
          HOT[i] = hot;
          if (PH) PH[i] = ax * hx + ay * hy + hph0 + wv * 0.7;
        }
      }
    }
    return keep(texCache, { key: key, T: T, HOT: HOT, PH: PH, TINT: TINT, BLOOM: BLOOM }, 2);
  }

  /* ---------- Colour: brightness through the metal's ramp, the embossed edge from the height map ---------- */
  function foilLayer(M, tex, spec, metal, Lx, Ly, fast, bias) {
    var w = M.bw, h = M.bh, A = M.A, em = M.em, T = tex.T, HOT = tex.HOT, PH = tex.PH, TINT = tex.TINT, BLOOM = tex.BLOOM;
    var cv = W.canvas(w, h), ctx = cv.getContext('2d'), img = ctx.createImageData(w, h), D = img.data, BRT = new Uint8Array(w * h);
    var lut = lutOf(metal.stops, spec.metal), rb = metal.holo ? lutOf(RAINBOW, 'rainbow') : null;
    var shine = clamp(spec.shine / 100, 0, 1), emb = clamp(spec.emboss / 100, 0, 1);
    var ks = lerp(0.5, 1.12, shine), kh = lerp(0.25, 1.1, shine), mid = 0.52;
    var r1 = Math.max(1, em * 0.011), r2 = Math.max(1.5, em * lerp(0.018, 0.046, emb));
    var H1 = emb > 0 ? heightOf(M, r1, fast ? 2 : 3) : null, H2 = emb > 0 ? heightOf(M, r2, fast ? 2 : 3) : null;
    var soft = spec.finish === 'fine' || spec.finish === 'chunky' ? 0.5 : spec.finish === 'crinkled' ? 0.75 : 1;
    var k1 = Math.round(r1) * 1.5 * emb * soft, k2 = Math.round(r2) * 2.1 * emb * soft;
    var tints = (metal.tints || []).map(W.rgb), seed = (Math.round(spec.seed) | 0) || 1;
    for (var y = 1; y < h - 1; y++) {
      for (var x = 1; x < w - 1; x++) {
        var i = y * w + x, a = A[i];
        if (!a) continue;
        var bev = 0;
        if (H1) {
          bev = -((H1[i + 1] - H1[i - 1]) * Lx + (H1[i + w] - H1[i - w]) * Ly) * k1 - ((H2[i + 1] - H2[i - 1]) * Lx + (H2[i + w] - H2[i - w]) * Ly) * k2;
          if (bev > 1) bev = 1; else if (bev < -1) bev = -1;
        }
        var t = mid + (T[i] - mid) * ks + bias + bev * 0.34;
        var hot = HOT[i] * kh + (BLOOM ? BLOOM[i] * 0.55 * kh : 0) + (bev > 0.45 ? (bev - 0.45) * 0.9 : 0);
        t += (h2(x, y, 977) - 0.5) * 0.004;
        if (t < 0) t = 0; else if (t > 1) t = 1;
        var li = ((t * 1023) | 0) * 3, r = lut[li], g = lut[li + 1], b = lut[li + 2];
        if (rb) {
          var p = PH[i] + bev * 0.12;
          p -= Math.floor(p);
          var ri = ((p * 1023) | 0) * 3, sh = t < 0.62 ? 0.36 + 0.64 * (t / 0.62) : 1, wt = t > 0.62 ? (t - 0.62) / 0.38 * 0.9 : 0;
          var dk = (1 - sh) * 0.85;
          r = (rb[ri] * 0.82 + r * 0.18) * sh + 46 * dk; g = (rb[ri + 1] * 0.82 + g * 0.18) * sh + 38 * dk; b = (rb[ri + 2] * 0.82 + b * 0.18) * sh + 104 * dk;
          r += (255 - r) * wt; g += (255 - g) * wt; b += (255 - b) * wt;
        } else if (TINT && TINT[i] && tints.length) {
          var tc = tints[(TINT[i] - 1) % tints.length], tm = 0.3 + 0.5 * t;
          r = r * (1 - tm) + tc[0] * tm * (0.45 + 0.6 * t); g = g * (1 - tm) + tc[1] * tm * (0.45 + 0.6 * t); b = b * (1 - tm) + tc[2] * tm * (0.45 + 0.6 * t);
        }
        if (hot > 0) { if (hot > 1) hot = 1; r += (255 - r) * hot; g += (255 - g) * hot; b += (255 - b) * hot; }
        var o = i * 4;
        D[o] = r; D[o + 1] = g; D[o + 2] = b; D[o + 3] = a;
        var br = (t + hot * 0.5) * 255;
        BRT[i] = br > 255 ? 255 : br;
      }
    }
    ctx.putImageData(img, 0, 0);
    return { cv: cv, BRT: BRT, seed: seed };
  }

  /* ---------- Sparkles: four-point glints with a soft bloom, on the brightest places ---------- */
  function star(ctx, x, y, s, rot, tint) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    var g = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 0.55);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.22, W.alpha(tint, 0.38));
    g.addColorStop(1, W.alpha(tint, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, s * 0.55, 0, Math.PI * 2); ctx.fill();
    var a = ctx.createRadialGradient(0, 0, 0, 0, 0, s);
    a.addColorStop(0, 'rgba(255,255,255,1)');
    a.addColorStop(0.35, 'rgba(255,255,255,0.95)');
    a.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = a;
    var c = s * 0.04, sx = s * 0.78;
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.quadraticCurveTo(c, -c, sx, 0);
    ctx.quadraticCurveTo(c, c, 0, s);
    ctx.quadraticCurveTo(-c, c, -sx, 0);
    ctx.quadraticCurveTo(-c, -c, 0, -s);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(0, 0, Math.max(0.6, s * 0.06), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  function sparkle(ctx, M, layer, spec, metal) {
    var amt = clamp(spec.sparkles / 100, 0, 1);
    if (amt <= 0) return;
    var want = Math.max(1, Math.round(amt * clamp(4 + M.L.chars * 0.9, 4, 22))), rnd = W.rng(layer.seed * 131 + 555);
    var em = M.em, placed = [], tint = metal.holo ? '#E7DBFF' : W.ramp(metal.stops, 0.86), minD = em * 0.32;
    for (var pass = 0; pass < 2 && placed.length < want; pass++) {
      var need = pass ? 150 : 208;
      for (var tries = 0; tries < 5000 && placed.length < want; tries++) {
        var x = Math.floor(rnd() * M.bw), y = Math.floor(rnd() * M.bh), i = y * M.bw + x, rr = rnd();
        if (M.A[i] < 220 || layer.BRT[i] < need) continue;
        var s = em * lerp(0.07, 0.2, rr * rr) * (placed.length === 0 ? 1.25 : 1), cx = M.bx + x, cy = M.by + y, ok = cx - s > 1 && cy - s > 1 && cx + s < M.w - 1 && cy + s < M.h - 1;
        for (var j = 0; ok && j < placed.length; j++) { var dx = placed[j][0] - cx, dy = placed[j][1] - cy; if (dx * dx + dy * dy < minD * minD) ok = false; }
        if (ok) placed.push([cx, cy, s, (rnd() - 0.5) * 0.3]);
      }
    }
    placed.forEach(function (p) { star(ctx, p[0], p[1], p[2], p[3], tint); });
  }

  function backdrop(ctx, w, h, bg) {
    var light = W.lum(bg) > 0.35, r = Math.sqrt(w * w + h * h) / 2;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    var g = ctx.createRadialGradient(w / 2, h * 0.46, 0, w / 2, h * 0.46, r);
    g.addColorStop(0, W.alpha(W.lighten(bg, light ? 0.6 : 0.16), light ? 0.7 : 0.75));
    g.addColorStop(0.55, W.alpha(W.lighten(bg, light ? 0.6 : 0.16), 0));
    g.addColorStop(1, W.alpha(W.darken(bg, light ? 0.5 : 0.75), light ? 0.1 : 0.5));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  function paint(spec, size, fast, family) {
    var metal = METALS[spec.metal] || METALS.gold, M = maskOf(spec, family, size);
    var out, ctx;
    if (M.empty) {
      out = W.canvas(size, Math.round(size * 0.5));
      if (spec.bgOn) backdrop(out.getContext('2d'), out.width, out.height, spec.bg);
      return out;
    }
    var ang = spec.angle * Math.PI / 180, Lx = Math.sin(ang), Ly = -Math.cos(ang), em = M.em;
    var bgLum = spec.bgOn ? W.lum(spec.bg) : -1, bias = bgLum < 0 ? -0.03 : bgLum > 0.35 ? -0.055 : 0.02;
    var tex = textureOf(M, spec, Lx, Ly, !!metal.holo, fast);
    var layer = foilLayer(M, tex, spec, metal, Lx, Ly, fast, bias);
    out = W.canvas(M.w, M.h);
    ctx = out.getContext('2d');
    if (spec.bgOn) backdrop(ctx, out.width, out.height, spec.bg);
    /* under the foil: the same letters in the metal's deep tone, a little wider (the outline), casting the shadow */
    var base = W.canvas(M.w, M.h), bc = base.getContext('2d'), ol = clamp(spec.outline / 100, 0, 1) * em * 0.045, sh = clamp(spec.shadow / 100, 0, 1);
    bc.fillStyle = metal.edge;
    bc.strokeStyle = metal.edge;
    bc.lineJoin = 'round';
    bc.lineWidth = Math.max(0.01, ol);
    paintText(bc, M.L, ol > 0.2);
    ctx.save();
    if (sh > 0) {
      ctx.shadowColor = bgLum > 0.35 ? W.alpha(W.mix(metal.edge, '#000000', 0.35), 0.2 + 0.25 * sh) : bgLum < 0 ? 'rgba(18,12,10,' + (0.22 + 0.26 * sh) + ')' : 'rgba(0,0,0,' + (0.4 + 0.3 * sh) + ')';
      ctx.shadowBlur = em * 0.075 * sh;
      ctx.shadowOffsetX = -Lx * em * 0.04 * sh;
      ctx.shadowOffsetY = -Ly * em * 0.04 * sh;
    }
    ctx.drawImage(base, 0, 0);
    ctx.restore();
    ctx.drawImage(layer.cv, M.bx, M.by);
    sparkle(ctx, M, layer, spec, metal);
    return out;
  }

  function render(spec, env) {
    var family = familyOf(spec.font), f = faceOf(family);
    return W.font(family, f.w).then(function () {
      /* accents and other scripts: fetch the slices of the face these words need, and a stand-in face where it has none */
      var F = window.LE.fonts, text = String(spec.text || '');
      if (!F || typeof F.prepare !== 'function' || !/[^\u0000-\u007F]/.test(text)) return null;
      return F.prepare(family, text, { weight: f.w }).then(function () {
        return document.fonts && document.fonts.load ? document.fonts.load(fontCss(48, family, f), text) : null;
      }).catch(function () { return null; });
    }).then(function () {
      var size = env.size, inner = env.fast && size >= 320 ? Math.round(size * 0.6) : size;
      var cv = paint(spec, inner, !!env.fast, family);
      if (inner === size) return cv;
      var z = size / Math.max(cv.width, cv.height), up = W.canvas(cv.width * z, cv.height * z), c = up.getContext('2d');
      c.imageSmoothingQuality = 'high';
      c.drawImage(cv, 0, 0, up.width, up.height);
      return up;
    });
  }

  /* ---------- Shuffle: designed pairings only ---------- */
  var PAIR = {
    gold: ['navy', 'black', 'green', 'wine', 'plum', 'ivory'],
    rose: ['navy', 'black', 'plum', 'wine', 'ivory'],
    silver: ['navy', 'black', 'plum', 'green'],
    copper: ['black', 'navy', 'green', 'ivory'],
    holo: ['black', 'navy', 'plum'],
    emerald: ['ivory', 'blush', 'black'],
    royal: ['ivory', 'blush', 'black']
  };
  function randomise(spec, rnd) {
    function pick(a) { return a[Math.floor(rnd() * a.length) % a.length]; }
    var metal = pick(['gold', 'gold', 'gold', 'rose', 'rose', 'silver', 'silver', 'copper', 'holo', 'holo', 'emerald', 'royal']);
    var finish = pick(['smooth', 'smooth', 'crinkled', 'crinkled', 'fine', 'chunky', 'brushed']);
    var rough = finish === 'fine' || finish === 'chunky' || finish === 'crinkled';
    var fonts = FONT_NAMES.filter(function (n) { return rough ? FONTS[n].bold : true; });
    var font = pick(fonts), f = FONTS[font], body = W.ramp(METALS[metal].stops, 0.4);
    var grounds = PAIR[metal].map(function (k) { return GROUNDS[k]; }).filter(function (c) { return W.contrast(body, c) >= 3 || W.contrast(W.ramp(METALS[metal].stops, 0.55), c) >= 3; });
    var bgOn = grounds.length > 0 && rnd() < 0.62;
    return {
      metal: metal, finish: finish, font: font,
      bgOn: bgOn, bg: bgOn ? pick(grounds) : spec.bg,
      angle: pick([300, 315, 320, 330, 345, 20, 35, 45]),
      shine: Math.round(62 + rnd() * 33),
      grain: Math.round(30 + rnd() * 45),
      emboss: Math.round(45 + rnd() * 35),
      sparkles: pick([0, 0, 30, 45, 60]),
      outline: Math.round(25 + rnd() * 25),
      shadow: Math.round(30 + rnd() * 35),
      spacing: f.script ? 0 : f.caps ? Math.round(3 + rnd() * 6) : Math.round(rnd() * 4),
      seed: 1 + Math.floor(rnd() * 999998)
    };
  }

  W.define({
    id: 'foil',
    defaults: {
      text: 'Happy\nBirthday', seed: 7, font: FONT_DEFAULT, layout: 'fit', spacing: 0, gap: 18,
      metal: 'gold', finish: 'smooth', angle: 320, shine: 75, grain: 45, emboss: 60, sparkles: 40, outline: 35, shadow: 45,
      bgOn: false, bg: GROUNDS.navy
    },
    controls: [
      { id: 'text', type: 'text', label: 'Words', group: 'Words', rows: 3, max: 200, placeholder: 'Type your words', help: 'Press Enter to start a new line.' },
      { id: 'font', type: 'font', label: 'Lettering', group: 'Letters', options: FONT_NAMES, help: 'Any font works. Bold letters and flowing scripts take the shine best.' },
      { id: 'layout', type: 'select', label: 'Lines', group: 'Letters', options: [['fit', 'Fill the width'], ['stack', 'Same size']], when: function (s) { return wrapText(s.text).length > 1; } },
      { id: 'spacing', type: 'range', label: 'Letter spacing', group: 'Letters', min: -4, max: 30, step: 1, unit: '%' },
      { id: 'gap', type: 'range', label: 'Line gap', group: 'Letters', min: 0, max: 100, step: 1, unit: '%', when: function (s) { return wrapText(s.text).length > 1; } },
      { id: 'metal', type: 'select', label: 'Metal', group: 'Look', options: Object.keys(METALS).map(function (k) { return [k, METALS[k].name]; }) },
      { id: 'finish', type: 'select', label: 'Finish', group: 'Look', options: [['smooth', 'Smooth foil'], ['crinkled', 'Crinkled foil'], ['fine', 'Fine glitter'], ['chunky', 'Chunky glitter'], ['brushed', 'Brushed metal']] },
      { id: 'angle', type: 'range', label: 'Shine angle', group: 'Look', min: 0, max: 360, step: 5, unit: '°', help: 'Where the light comes from.' },
      { id: 'shine', type: 'range', label: 'Shine strength', group: 'Look', min: 0, max: 100, step: 1, unit: '%' },
      { id: 'grain', type: 'range', label: 'Grain size', group: 'Look', min: 0, max: 100, step: 1, unit: '%', help: 'Bigger flakes, folds or streaks.', when: function (s) { return s.finish !== 'smooth'; } },
      { id: 'emboss', type: 'range', label: 'Embossed edge', group: 'Look', min: 0, max: 100, step: 1, unit: '%' },
      { id: 'sparkles', type: 'range', label: 'Sparkles', group: 'Look', min: 0, max: 100, step: 1, unit: '%' },
      { id: 'outline', type: 'range', label: 'Outline', group: 'Look', min: 0, max: 100, step: 1, unit: '%' },
      { id: 'shadow', type: 'range', label: 'Shadow', group: 'Look', min: 0, max: 100, step: 1, unit: '%' },
      { id: 'seed', type: 'seed', label: 'Shuffle the shine', group: 'Look' },
      { id: 'bgOn', type: 'toggle', label: 'Backdrop', group: 'Backdrop' },
      { id: 'bg', type: 'color', label: 'Backdrop colour', group: 'Backdrop', swatches: GROUND_LIST, when: function (s) { return !!s.bgOn; } }
    ],
    presets: [
      { id: 'gold-foil', name: 'Gold foil', spec: {} },
      { id: 'gold-navy', name: 'Gold on navy', spec: { font: 'Great Vibes', bgOn: true, bg: GROUNDS.navy, sparkles: 50, outline: 25 } },
      { id: 'gold-glitter', name: 'Gold glitter', spec: { font: 'Pacifico', finish: 'chunky', grain: 40, bgOn: true, bg: GROUNDS.black, sparkles: 55 } },
      { id: 'rose-wedding', name: 'Rose gold wedding', spec: { font: 'Dancing Script', metal: 'rose', bgOn: true, bg: GROUNDS.ivory, sparkles: 30, angle: 330 } },
      { id: 'crinkled-gold', name: 'Crinkled gold', spec: { font: 'Abril Fatface', finish: 'crinkled', grain: 50, bgOn: true, bg: GROUNDS.green, sparkles: 25 } },
      { id: 'brushed-silver', name: 'Brushed silver', spec: { font: 'Montserrat', metal: 'silver', finish: 'brushed', bgOn: true, bg: GROUNDS.navy, sparkles: 0, spacing: 2 } },
      { id: 'holographic', name: 'Holographic', spec: { font: 'Anton', metal: 'holo', finish: 'crinkled', grain: 60, bgOn: true, bg: GROUNDS.black, sparkles: 45, spacing: 2 } },
      { id: 'rose-glitter', name: 'Rose glitter', spec: { font: 'Pacifico', metal: 'rose', finish: 'fine', grain: 50, sparkles: 50 } },
      { id: 'copper-plate', name: 'Copper plate', spec: { font: 'Cinzel', metal: 'copper', finish: 'brushed', grain: 35, spacing: 5, sparkles: 0, emboss: 75 } },
      { id: 'emerald-foil', name: 'Emerald foil', spec: { font: 'Playfair Display', metal: 'emerald', bgOn: true, bg: GROUNDS.ivory, sparkles: 30, angle: 35 } },
      { id: 'royal-seal', name: 'Royal blue', spec: { font: 'Cinzel', metal: 'royal', finish: 'smooth', spacing: 5, bgOn: true, bg: GROUNDS.blush, sparkles: 20 } },
      { id: 'party-holo', name: 'Party glitter', spec: { font: 'Montserrat', metal: 'holo', finish: 'chunky', grain: 45, bgOn: true, bg: GROUNDS.plum, sparkles: 60 } }
    ],
    randomise: randomise,
    render: render
  });
})();

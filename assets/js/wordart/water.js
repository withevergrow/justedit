/* JustEdit: Word art style "water" (Water and glass). Contract: docs/WORDART.md.

   Glass drops, gel drops and a capsule that bend the words under them. It is a small refraction renderer, not an overlay:
     1. the words are drawn once to a one-channel mask (plus smaller, softer copies of it);
     2. every drop is a smooth field q(x, y): 0 in the middle, 1 on the outline (an ellipse times a few slow waves, or a
        capsule). Its slope gives the push for each pixel: a gentle magnifier in the middle, a hard bend near the rim;
     3. each pixel inside a drop looks the mask up through that push with a short row of taps at slightly different
        strengths (red at the weak end, blue at the strong end), which gives the rainbow fringe and keeps the squeezed
        picture near the rim free of sparkle; where the glass magnifies, edges are rebuilt from a softened mask;
     4. rim light, two highlights, an inner shade and a soft shadow come from the same field.
   While a slider moves (env.fast) the drops are worked out at half size and scaled up; the words outside stay sharp.
   Gel drops fill with a soft blend of the chosen colours and melt the letters (a blurred mask cut at a level).
   The mask and the fields are kept between frames while their inputs stay the same. Our own code and art. */
(function () {
  'use strict';
  var W = window.LE && window.LE.wordart;
  if (!W) return;

  var EM = 100;                       /* the layout works in units: letters are 100 units tall */
  var LX = -0.6, LY = -0.8;           /* the way to the light, on the page (up and to the left) */
  var TAU = Math.PI * 2;

  /* family → [weight, fallback kind]. All in the font library (scripts/fonts/families.js). */
  var FONTS = {
    'Archivo Black': [400, 'sans'], 'Abril Fatface': [400, 'serif'], 'Anton': [400, 'sans'], 'Bodoni Moda': [900, 'serif'],
    'Unbounded': [900, 'sans'], 'Playfair Display': [900, 'serif'], 'Montserrat': [900, 'sans'], 'Alfa Slab One': [400, 'serif']
  };
  var FONT_LIST = Object.keys(FONTS);

  var PALETTES = [
    { id: 'sherbet', name: 'Sherbet', colors: ['#FFE14D', '#FF8AD1', '#B6F23C', '#FF6A2B', '#B9A6FF'] },
    { id: 'ocean', name: 'Ocean', colors: ['#38BDF8', '#5EEAD4', '#818CF8', '#BAE6FD', '#3B82F6'] },
    { id: 'sunset', name: 'Sunset', colors: ['#FDBA74', '#FB7185', '#F9A8D4', '#FACC15', '#C4B5FD'] },
    { id: 'garden', name: 'Garden', colors: ['#BEF264', '#34D399', '#FDE047', '#5EEAD4', '#F9A8D4'] },
    { id: 'berry', name: 'Berry', colors: ['#F0ABFC', '#C084FC', '#FB7185', '#A5B4FC', '#FDA4AF'] },
    { id: 'candy', name: 'Candy', colors: ['#FF9EC7', '#9BE7FF', '#FFF08A', '#B4F8C8', '#CDB4FF'] },
    { id: 'deep', name: 'Deep sea', colors: ['#1D4ED8', '#7C3AED', '#DB2777', '#0891B2', '#4338CA'] }
  ];
  function pal(id) { return PALETTES.filter(function (p) { return p.id === id; })[0].colors.slice(); }

  /* how big each drop is next to the biggest one */
  var SIZES = [1, 0.74, 0.86, 0.56, 0.66, 0.46, 0.8, 0.38, 0.52, 0.32, 0.6, 0.42];

  /* what each look does to the light: m magnifies the middle, e bends at the rim (that bend grows as q to the power p),
     k is the most bend, c the most colour split */
  var LOOKS = {
    glass: { m: 0.22, e: 0.4, p: 4, k: 1.2, c: 0.07 },
    gel: { m: 0.2, e: 0.1, p: 3, k: 1, c: 0.05 },
    capsule: { m: 0.5, e: 0.9, p: 2, k: 1.9, c: 0.2 }
  };

  var cache = { lay: null, place: null, mask: [null, null], q: [null, null] };

  function smooth(a, b, x) { x = (x - a) / (b - a); return x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x); }
  /* any family in the font library: the faces above keep their tuned weight, any other is drawn in its boldest */
  function famOf(name) { return W.face(name, FONTS, 'Archivo Black', 'heavy').family; }
  function fontOf(fam) { var f = W.face(fam, FONTS, 'Archivo Black', 'heavy'); return [f.w, f.kind]; }
  function setFont(ctx, fam) { var f = fontOf(fam); ctx.font = W.css(EM, fam, f[0], false, f[1]); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; }

  /* ---------- The words: lines, their places, and a small map of where the ink is ---------- */
  function wordsOf(par) {
    var out = [];
    par.split(' ').forEach(function (w) {
      if (!w) return;
      var a = Array.from(w);
      if (a.length <= 14) { out.push(w); return; }
      for (var i = 0; i < a.length; i += 12) out.push(a.slice(i, i + 12).join(''));
    });
    return out;
  }
  function layoutOf(text, fam) {
    var key = fam + '\n' + text;
    if (cache.lay && cache.lay.key === key) return cache.lay;
    var mc = W.canvas(4, 4).getContext('2d');
    setFont(mc, fam);
    var spaceW = mc.measureText(' ').width || EM * 0.25;
    var pars = String(text || '').replace(/\r/g, '').split('\n').map(function (p) { return p.replace(/\s+/g, ' ').trim(); }).filter(Boolean).slice(0, 40)
      .map(function (p) { return wordsOf(p).map(function (w) { return { s: w, w: mc.measureText(w).width }; }); });
    function wrap(lim) {
      var lines = [], maxW = 0;
      pars.forEach(function (ws) {
        var cur = [], cw = 0;
        ws.forEach(function (o) {
          var nw = cur.length ? cw + spaceW + o.w : o.w;
          if (cur.length && nw > lim) { lines.push(cur.join(' ')); if (cw > maxW) maxW = cw; cur = [o.s]; cw = o.w; } else { cur.push(o.s); cw = nw; }
        });
        if (cur.length) { lines.push(cur.join(' ')); if (cw > maxW) maxW = cw; }
      });
      return { lines: lines, maxW: maxW };
    }
    var lo = 0, hi = 0;
    pars.forEach(function (ws) { var t = 0; ws.forEach(function (o, i) { if (o.w > lo) lo = o.w; t += o.w + (i ? spaceW : 0); }); if (t > hi) hi = t; });
    var best = wrap(1e9), bestScore = 1e9;
    if (pars.length) {
      for (var i = 0; i <= 22; i++) {
        var lim = hi <= lo ? hi : lo * Math.pow(hi / lo, i / 22), r = wrap(lim + 0.01);
        var score = Math.abs(Math.log((r.maxW / (r.lines.length * EM * 0.9)) / 1.7)) + r.lines.length * 0.01;
        if (score < bestScore - 1e-6) { bestScore = score; best = r; }
        if (hi <= lo) break;
      }
    }
    var asc = 0, desc = 0, bw = 0;
    var lines = best.lines.slice(0, 60).map(function (s) {
      var m = mc.measureText(s), l = m.actualBoundingBoxLeft, r = m.actualBoundingBoxRight, a = m.actualBoundingBoxAscent, d = m.actualBoundingBoxDescent;
      if (!isFinite(l) || !isFinite(r) || l + r <= 0) { l = 0; r = m.width || EM * 0.5; }
      if (!isFinite(a)) a = EM * 0.72;
      if (!isFinite(d)) d = EM * 0.1;
      asc = Math.max(asc, a); desc = Math.max(desc, d); bw = Math.max(bw, l + r);
      return { s: s, l: l, r: r };
    });
    asc = Math.max(asc, EM * 0.3); desc = Math.max(desc, 0);
    var pitch = asc + desc + EM * 0.13, bh = lines.length ? asc + (lines.length - 1) * pitch + desc : EM * 1.2;
    if (!lines.length) bw = EM * 3;
    lines.forEach(function (ln, i) { ln.x = bw / 2 - (ln.r - ln.l) / 2; ln.y = asc + i * pitch; });
    /* the ink map: a summed table, so "how much ink is under this box" is four lookups */
    var g = 150 / Math.max(bw, bh), gw = Math.max(2, Math.ceil(bw * g)), gh = Math.max(2, Math.ceil(bh * g));
    var gc = W.canvas(gw, gh), gx = gc.getContext('2d');
    gx.setTransform(g, 0, 0, g, 0, 0); setFont(gx, fam); gx.fillStyle = '#000';
    lines.forEach(function (ln) { gx.fillText(ln.s, ln.x, ln.y); });
    var d = gx.getImageData(0, 0, gw, gh).data, sw = gw + 1, sat = new Float32Array(sw * (gh + 1));
    for (var y = 0; y < gh; y++) for (var x = 0; x < gw; x++) sat[(y + 1) * sw + x + 1] = d[(y * gw + x) * 4 + 3] / 255 + sat[y * sw + x + 1] + sat[(y + 1) * sw + x] - sat[y * sw + x];
    var lay = { key: key, fam: fam, lines: lines, bw: bw, bh: bh, empty: !lines.length };
    /* the share of a box (block units) that is ink; the part of the box off the block counts as empty */
    lay.ink = function (x0, y0, x1, y1) {
      var area = (x1 - x0) * (y1 - y0) * g * g;
      var a = W.clamp(Math.round(x0 * g), 0, gw), b = W.clamp(Math.round(x1 * g), 0, gw), c = W.clamp(Math.round(y0 * g), 0, gh), e = W.clamp(Math.round(y1 * g), 0, gh);
      if (area <= 0 || b <= a || e <= c) return 0;
      return (sat[e * sw + b] - sat[c * sw + b] - sat[e * sw + a] + sat[c * sw + a]) / area;
    };
    cache.lay = lay;
    return lay;
  }
  function drawWords(ctx, lay, s, ox, oy, colour) {
    ctx.save();
    ctx.setTransform(s, 0, 0, s, ox * s, oy * s);
    setFont(ctx, lay.fam);
    ctx.fillStyle = colour;
    lay.lines.forEach(function (ln) { ctx.fillText(ln.s, ln.x, ln.y); });
    ctx.restore();
  }

  /* ---------- Where the drops sit (units; the canvas is cw by ch, the words start at ox, oy) ---------- */
  function placeOf(lay, spec) {
    var look = LOOKS[spec.look] ? spec.look : 'glass';
    var key = [lay.key, look, spec.count, spec.size, spec.wobble, spec.tilt, spec.seed].join('|');
    if (cache.place && cache.place.key === key) return cache.place;
    var rnd = W.rng((spec.seed | 0) * 2654435761 + 97), bw = lay.bw, bh = lay.bh, size = W.clamp(spec.size / 100, 0, 1), wob = W.clamp(spec.wobble / 100, 0, 1);
    var pl = { key: key, drops: [] }, mx, my;
    if (look === 'capsule') {
      var r = (0.15 + 0.3 * size) * Math.min(bh, 0.6 * bw), len = Math.min(Math.max(0.86 * bw, 3.1 * r), 6.6 * r), L = Math.max(0, len / 2 - r);
      var rot = -W.clamp(spec.tilt, -80, 80) * Math.PI / 180, co = Math.abs(Math.cos(rot)), si = Math.abs(Math.sin(rot));
      var jx = 0.07 * bw, jy = 0.08 * bh;
      mx = Math.max(EM * 0.24, L * co + r * 1.34 + jx - bw / 2);
      my = Math.max(EM * 0.24, L * si + r * 1.34 + jy - bh / 2);
      pl.drops.push({ kind: 'capsule', cx: mx + bw / 2 + (rnd() * 2 - 1) * jx, cy: my + bh / 2 + (rnd() * 2 - 1) * jy, L: L, r: r, R: r, s2: r * r, rot: rot, ext: 1, seed: 1 + Math.floor(rnd() * 1e6) });
    } else {
      var n = W.clamp(Math.round(spec.count), 1, 12), sum = 0, i;
      for (i = 0; i < n; i++) sum += SIZES[i] * SIZES[i];
      var share = look === 'gel' ? W.lerp(0.14, 0.66, size) : W.lerp(0.16, 0.8, size);
      var Rb = Math.min(Math.sqrt(share * bw * bh / (Math.PI * sum)), 0.85 * Math.min(bw, bh));
      mx = my = Math.max(EM * 0.22, Rb * (0.78 * (1 + 0.3 * wob) + 0.24));
      var cw0 = bw + 2 * mx, ch0 = bh + 2 * my;
      for (i = 0; i < n; i++) {
        var R = Rb * SIZES[i], asp = 1 + wob * (0.12 + 0.5 * rnd()), amp = [], ph = [], as = 0;
        var top = [0.09, 0.05, 0.11, 0.05, 0.03];
        for (var k = 0; k < 5; k++) { amp[k] = wob * top[k] * (0.35 + 0.65 * rnd()); ph[k] = rnd() * TAU; as += amp[k]; }
        var d = { kind: 'pebble', R: R, rx: R * Math.sqrt(asp), ry: R / Math.sqrt(asp), s2: R * R, rot: rnd() * Math.PI, amp: amp, ph: ph, seed: 1 + Math.floor(rnd() * 1e6) };
        d.ext = (1 + as) * Math.sqrt(asp);
        var eR = R * d.ext, x0 = Math.max(eR + R * 0.08, mx - R * 0.55), x1 = Math.min(cw0 - eR - R * 0.3, mx + bw + R * 0.55);
        var y0 = Math.max(eR + R * 0.08, my - R * 0.55), y1 = Math.min(ch0 - eR - R * 0.3, my + bh + R * 0.55);
        if (x1 < x0) x0 = x1 = cw0 / 2;
        if (y1 < y0) y0 = y1 = ch0 / 2;
        var bestC = null, bestS = -1, loose = null, looseS = -1;
        for (var t = 0; t < 90; t++) {
          var cx = W.lerp(x0, x1, rnd()), cy = W.lerp(y0, y1, rnd()), jit = rnd();
          var ink = lay.empty ? 0.3 : lay.ink(cx - mx - R * 0.75, cy - my - R * 0.75, cx - mx + R * 0.75, cy - my + R * 0.75);
          var gap = 9;
          for (var j = 0; j < pl.drops.length; j++) { var o = pl.drops[j], dd = Math.sqrt((cx - o.cx) * (cx - o.cx) + (cy - o.cy) * (cy - o.cy)) / (eR + o.R * o.ext); if (dd < gap) gap = dd; }
          var sc = 1 - Math.abs(ink - 0.3) * 2.2 + 0.3 * jit;
          if (ink >= 0.15 && gap >= 0.97) { if (sc > bestS) { bestS = sc; bestC = [cx, cy]; } }
          else if (ink >= 0.08 && gap >= 0.72) { sc += gap; if (sc > looseS) { looseS = sc; loose = [cx, cy]; } }
        }
        bestC = bestC || loose;
        if (!bestC) continue;
        d.cx = bestC[0]; d.cy = bestC[1];
        pl.drops.push(d);
      }
    }
    pl.ox = mx; pl.oy = my; pl.cw = bw + 2 * mx; pl.ch = bh + 2 * my;
    cache.place = pl;
    return pl;
  }

  /* ---------- The word mask, its smaller copies, and the soft copy the gel melts ---------- */
  function alphaOf(lay, s, ox, oy, w, h) {
    var c = W.canvas(w, h), x = c.getContext('2d');
    drawWords(x, lay, s, ox, oy, '#000');
    var d = x.getImageData(0, 0, c.width, c.height).data, n = c.width * c.height, m = new Uint8Array(n);
    for (var i = 0; i < n; i++) m[i] = d[i * 4 + 3];
    return { m: m, w: c.width, h: c.height };
  }
  function halve(src) {
    var w = Math.max(1, src.w >> 1), h = Math.max(1, src.h >> 1), m = new Uint8Array(w * h), s = src.m, sw = src.w;
    if (src.w < 2 || src.h < 2) return { m: m, w: w, h: h };
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) { var i = (y * 2) * sw + x * 2; m[y * w + x] = (s[i] + s[i + 1] + s[i + sw] + s[i + sw + 1] + 2) >> 2; }
    return { m: m, w: w, h: h };
  }
  function boxBlur(m, w, h, r) {
    var t = new Float32Array(w * h), o = new Float32Array(w * h), i, x, y, acc, n = 2 * r + 1, p;
    for (i = 0; i < w * h; i++) o[i] = m[i];
    for (p = 0; p < 3; p++) {
      for (y = 0; y < h; y++) {
        acc = 0;
        for (x = -r; x <= r; x++) acc += o[y * w + W.clamp(x, 0, w - 1)];
        for (x = 0; x < w; x++) { t[y * w + x] = acc / n; acc += o[y * w + Math.min(w - 1, x + r + 1)] - o[y * w + Math.max(0, x - r)]; }
      }
      for (x = 0; x < w; x++) {
        acc = 0;
        for (y = -r; y <= r; y++) acc += t[W.clamp(y, 0, h - 1) * w + x];
        for (y = 0; y < h; y++) { o[y * w + x] = acc / n; acc += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; }
      }
    }
    var out = new Uint8Array(w * h);
    for (i = 0; i < w * h; i++) out[i] = o[i] + 0.5;
    return out;
  }
  function maskOf(lay, pl, si, iw, ih, slot) {
    var key = lay.key + '|' + pl.ox + '|' + pl.oy + '|' + si + '|' + iw + 'x' + ih, T = cache.mask[slot];
    if (T && T.key === key) return T;
    var a = alphaOf(lay, si, pl.ox, pl.oy, iw, ih);
    T = { key: key, lay: lay, pl: pl, si: si, w0: a.w, h0: a.h, mips: [a], goo: null };
    for (var l = 1; l <= MIPS; l++) T.mips.push(halve(T.mips[l - 1]));
    cache.mask[slot] = iw * ih <= 3.2e6 ? T : null;
    return T;
  }
  var GOO = 4.2;                      /* how far the gel softens the letters before cutting them, in units */
  function gooOf(T) {
    if (T.goo) return T.goo;
    var sp = GOO * T.si, f = Math.min(1, 2.45 / sp), r = Math.max(1, Math.round(sp * f - 0.5));
    var a = alphaOf(T.lay, T.si * f, T.pl.ox, T.pl.oy, Math.ceil(T.w0 * f) + 1, Math.ceil(T.h0 * f) + 1);
    T.goo = { m: boxBlur(a.m, a.w, a.h, r), w: a.w, h: a.h, f: f, edge: W.clamp(0.11 * f * 2.45 / (r + 0.5), 0.01, 0.2) };
    return T.goo;
  }
  function tap(M, w, h, x, y) {
    if (x < 0 || y < 0 || x >= w - 1 || y >= h - 1) return 0;
    var ix = x | 0, iy = y | 0, fx = x - ix, fy = y - iy, i = iy * w + ix, a = M[i], b = M[i + 1], c = M[i + w], d = M[i + w + 1];
    return (a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy) * 0.00392156862745098;
  }
  /* the mask at a pixel place; lod picks a softer copy where the picture is squeezed or the colours are pulled far apart, so
     the rim does not sparkle and the rainbow has no steps */
  var MIPS = 6, INV = [1, 0.5, 0.25, 0.125, 0.0625, 0.03125, 0.015625];
  function sharp(T, x, y, lod) {
    var M = T.mips[0];
    if (lod <= 0) return tap(M.m, M.w, M.h, x - 0.5, y - 0.5);
    if (lod >= MIPS) { M = T.mips[MIPS]; return tap(M.m, M.w, M.h, x * INV[MIPS] - 0.5, y * INV[MIPS] - 0.5); }
    var l = lod | 0, N = T.mips[l + 1], k = INV[l], k2 = INV[l + 1];
    M = T.mips[l];
    var a = tap(M.m, M.w, M.h, x * k - 0.5, y * k - 0.5), b = tap(N.m, N.w, N.h, x * k2 - 0.5, y * k2 - 0.5);
    return a + (b - a) * (lod - l);
  }

  /* a lightly softened copy of the mask. Where the glass magnifies, edges are rebuilt from it (soften, then steepen), so
     enlarged letters keep smooth outlines and never show the pixel grid */
  function softOf(T) {
    if (!T.soft) { var M = T.mips[0]; T.soft = { m: boxBlur(M.m, M.w, M.h, 1), w: M.w, h: M.h }; }
    return T.soft;
  }
  function peek(T, S, x, y, lod, mg, gain) {
    if (mg <= 0) return sharp(T, x, y, lod);
    var v = (tap(S.m, S.w, S.h, x - 0.5, y - 0.5) - 0.5) * gain + 0.5;
    v = v < 0 ? 0 : v > 1 ? 1 : v;
    return mg >= 1 ? v : v * mg + sharp(T, x, y, lod) * (1 - mg);
  }

  /* ---------- A drop's field: q is 0 in the middle and 1 on the outline ---------- */
  function fieldOf(d, si, iw, ih) {
    var eR = d.kind === 'capsule' ? (d.L + d.r) : d.R * d.ext, cx = d.cx * si, cy = d.cy * si;
    var x0 = Math.max(0, Math.floor(cx - eR * si - 2)), y0 = Math.max(0, Math.floor(cy - eR * si - 2));
    var x1 = Math.min(iw, Math.ceil(cx + eR * si + 2)), y1 = Math.min(ih, Math.ceil(cy + eR * si + 2));
    var pw = Math.max(1, x1 - x0), ph = Math.max(1, y1 - y0), st = pw + 2, Q = new Float32Array(st * (ph + 2));
    var co = Math.cos(d.rot), sn = Math.sin(d.rot), x, y, px, py, u, v, i = 0;
    if (d.kind === 'capsule') {
      /* the ends ease in (a soft "more than zero"), so the bend has no crease where the straight part meets them */
      var L = d.L * si, ir2 = 1 / (d.r * si * d.r * si), ee = 0.3 * d.r * si; ee *= ee;
      for (y = -1; y <= ph; y++) for (x = -1; x <= pw; x++) {
        px = x0 + x + 0.5 - cx; py = y0 + y + 0.5 - cy; u = px * co + py * sn; v = -px * sn + py * co;
        u = Math.sqrt(u * u + ee) - L; u = 0.5 * (u + Math.sqrt(u * u + ee));
        Q[i++] = (u * u + v * v) * ir2;
      }
    } else {
      var ia = 1 / (d.rx * si * d.rx * si), ib = 1 / (d.ry * si * d.ry * si), A = d.amp, P = d.ph, c1 = [], s1 = [];
      for (var k = 0; k < 5; k++) { c1[k] = A[k] * Math.cos(P[k]); s1[k] = A[k] * Math.sin(P[k]); }
      for (y = -1; y <= ph; y++) for (x = -1; x <= pw; x++) {
        px = x0 + x + 0.5 - cx; py = y0 + y + 0.5 - cy; u = px * co + py * sn; v = -px * sn + py * co;
        var r2 = u * u + v * v, wv = 1;
        if (r2 > 1e-9) {
          var ir = 1 / Math.sqrt(r2), c = u * ir, s = v * ir, ck = c, sk = s, tt;
          wv += c1[0] * ck - s1[0] * sk;
          tt = ck * c - sk * s; sk = sk * c + ck * s; ck = tt; wv += c1[1] * ck - s1[1] * sk;
          tt = ck * c - sk * s; sk = sk * c + ck * s; ck = tt; wv += c1[2] * ck - s1[2] * sk;
          tt = ck * c - sk * s; sk = sk * c + ck * s; ck = tt; wv += c1[3] * ck - s1[3] * sk;
          tt = ck * c - sk * s; sk = sk * c + ck * s; ck = tt; wv += c1[4] * ck - s1[4] * sk;
        }
        Q[i++] = (u * u * ia + v * v * ib) / (wv * wv);
      }
    }
    return { x0: x0, y0: y0, pw: pw, ph: ph, Q: Q };
  }
  function fieldsOf(pl, si, iw, ih, slot) {
    var key = pl.key + '|' + si + '|' + iw + 'x' + ih, F = cache.q[slot];
    if (F && F.key === key) return F.list;
    var list = pl.drops.map(function (d) { return fieldOf(d, si, iw, ih); });
    cache.q[slot] = iw * ih <= 3.2e6 ? { key: key, list: list } : null;
    return list;
  }
  /* the outline as a path, for the shadow */
  function outline(ctx, d, s, dx, dy) {
    var co = Math.cos(d.rot), sn = Math.sin(d.rot), cx = d.cx * s + dx, cy = d.cy * s + dy;
    ctx.beginPath();
    if (d.kind === 'capsule') {
      var L = d.L * s, r = d.r * s;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(d.rot);
      ctx.moveTo(-L, -r); ctx.lineTo(L, -r); ctx.arc(L, 0, r, -Math.PI / 2, Math.PI / 2); ctx.lineTo(-L, r); ctx.arc(-L, 0, r, Math.PI / 2, Math.PI * 1.5);
      ctx.restore();
    } else {
      for (var i = 0; i < 96; i++) {
        var th = i / 96 * TAU, c = Math.cos(th), sv = Math.sin(th), wv = 1;
        for (var k = 0; k < 5; k++) wv += d.amp[k] * Math.cos((k + 1) * th + d.ph[k]);
        var rr = wv / Math.sqrt(c * c / (d.rx * d.rx) + sv * sv / (d.ry * d.ry)) * s, u = rr * c, v = rr * sv;
        var X = cx + u * co - v * sn, Y = cy + u * sn + v * co;
        if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
      }
    }
    ctx.closePath();
  }

  /* ---------- One drop's pixels: C is its colour (alpha times cover), K is its cover alone ---------- */
  function shade(d, F, T, P, si, index) {
    var pw = F.pw, ph = F.ph, st = pw + 2, Q = F.Q;
    var C = new Uint8ClampedArray(pw * ph * 4), K = new Uint8ClampedArray(pw * ph * 4);
    var look = P.look, gel = look === 'gel', caps = d.kind === 'capsule', lk = LOOKS[look];
    var Rpx = d.R * si, s2h = d.s2 * si * si * 0.5, cxp = d.cx * si, cyp = d.cy * si, iR = 1 / Rpx;
    /* a drop much bigger than the letters bends less, so long text under big drops stays readable */
    var big = caps ? 1 : Math.pow(Math.min(1, 0.85 * EM / d.R), 0.8);
    var bend = lk.k * P.bend * big, m = lk.m, e = lk.e, pw2 = lk.p, chroma = lk.c * P.rainbow, maxTaps = P.taps, rain = P.rainbow;
    var wR = Math.max(1.15, Rpx * 0.021);
    var tr = P.text[0], tg = P.text[1], tb = P.text[2], br = P.body[0], bg = P.body[1], bb = P.body[2], opaque = P.opaque || gel;
    var dark = P.bodyLum < 0.2;
    var goo = gel ? gooOf(T) : null, soft = gel ? null : softOf(T), gth = 0.5, ge = goo ? goo.edge : 0;
    var rnd = W.rng(d.seed), i, k;
    /* gel: the colour patches and the slow waves that melt the letters */
    var an = [], cols = P.colors;
    if (gel) {
      var a0 = rnd() * TAU, off = Math.floor(rnd() * cols.length) + index;
      for (k = 0; k < 4; k++) {
        var ang = a0 + k * TAU / 4 + (rnd() - 0.5) * 0.9, rad = 0.35 + 0.4 * rnd(), cc = W.rgb(cols[(off + k) % cols.length]);
        an.push(Math.cos(ang) * rad, Math.sin(ang) * rad, cc[0], cc[1], cc[2]);
      }
    }
    var melt = Math.min(Rpx, 0.8 * EM * si), wf = TAU / (melt * 1.05), w1 = rnd() * TAU, w2 = rnd() * TAU, w3 = rnd() * TAU, w4 = rnd() * TAU, wa = melt * 0.085 * P.bend;
    var wc = Math.cos(d.seed % 7), ws = Math.sin(d.seed % 7);
    /* light: the main one up and to the left, a weaker one opposite */
    var h1x = LX * 0.74, h1y = LY * 0.74, h1z = 0.67 + 1, hn = 1 / Math.sqrt(h1x * h1x + h1y * h1y + h1z * h1z);
    h1x *= hn; h1y *= hn; h1z *= hn;
    var h2x = -LX * 0.8, h2y = -LY * 0.8, h2z = 0.6 + 1; hn = 1 / Math.sqrt(h2x * h2x + h2y * h2y + h2z * h2z);
    h2x *= hn; h2y *= hn; h2z *= hn;
    var ip = rnd() * TAU, ic = Math.cos(ip), is = Math.sin(ip);

    for (var y = 0; y < ph; y++) {
      var row = (y + 1) * st + 1, o = y * pw * 4, py = F.y0 + y + 0.5;
      for (var x = 0; x < pw; x++, o += 4) {
        i = row + x;
        var q = Q[i];
        if (q > 1.5) continue;
        var gx = (Q[i + 1] - Q[i - 1]) * 0.5, gy = (Q[i + st] - Q[i - st]) * 0.5, gm = Math.sqrt(gx * gx + gy * gy), rho = Math.sqrt(q), dist = 1e3, cov = 1;
        if (q > 0.3) { dist = (1 - rho) * 2 * rho / (gm + 1e-9); cov = dist + 0.5; if (cov <= 0) continue; if (cov > 1) cov = 1; }
        var px = F.x0 + x + 0.5, rc = rho > 1 ? 1 : rho, qc = rc * rc, q3 = pw2 === 4 ? qc * qc * qc * qc : pw2 === 3 ? qc * qc * qc : qc * qc;
        var ux = 0, uy = 0;
        if (gm > 1e-9) { ux = gx / gm; uy = gy / gm; }
        var face = ux * LX + uy * LY;                     /* 1 on the side that looks at the light, -1 on the far side */

        /* the push */
        var f = bend * s2h * (m + e * q3), kx = -f * gx, ky = -f * gy;
        var squeeze = Math.abs(1 - bend * (m + (2 * pw2 + 1) * e * q3));
        if (gel) {
          var ax = px * wf, ay = py * wf;
          kx += wa * (Math.sin(ax * wc + ay * ws + w1) + 0.5 * Math.sin(1.9 * (ay * wc - ax * ws) + w2));
          ky += wa * 1.7 * (Math.sin(ax * ws - ay * wc * 0.8 + w3) + 0.5 * Math.sin(2.3 * (ax * wc + ay * ws) + w4));
        }
        /* look the words up along the push: a row of taps wide enough for the colour split and for the squeeze near the
           rim. Red sits at the weak end, blue at the strong end, so edges pick up a smooth rainbow with no steps. */
        var kl = Math.sqrt(kx * kx + ky * ky), spl = kl * chroma, foot = squeeze > 1 ? squeeze * 0.5 : 0, half = spl + foot, ar, ag, ab, v;
        var mg = squeeze < 0.78 ? (squeeze < 0.5 ? 1 : (0.78 - squeeze) * 3.5714) : 0, gain = mg > 0 ? 3.2 / (squeeze < 0.25 ? 0.25 : squeeze) : 1;
        if (half < 0.55 || kl < 1e-6) {
          ar = ag = ab = gel ? smooth(gth - ge, gth + ge, tap(goo.m, goo.w, goo.h, (px + kx) * goo.f - 0.5, (py + ky) * goo.f - 0.5)) : peek(T, soft, px + kx, py + ky, 0, mg, gain);
        } else {
          var n = Math.ceil(half * 1.8) + 1;
          if (n < 3) n = 3; else if (n > maxTaps) n = maxTaps;
          var step = 2 * half / (n - 1), lod = step > 1.25 ? Math.log(step / 1.25) * 1.4427 : 0, xc = 0.67 * spl, hw = Math.max(xc, foot, step), ihw = 1 / hw, ikl = 1 / kl;
          var sr = 0, sg = 0, sb = 0, nr = 0, ng = 0, nb = 0, wt;
          if (gain * step > 3.5) gain = 3.5 / step;        /* each tap's edge at least as wide as the gap to the next: no steps */
          for (var j = 0; j < n; j++) {
            var xo = -half + j * step, sc = 1 + xo * ikl, sx = px + kx * sc, sy = py + ky * sc;
            v = gel ? smooth(gth - ge, gth + ge, tap(goo.m, goo.w, goo.h, sx * goo.f - 0.5, sy * goo.f - 0.5)) : peek(T, soft, sx, sy, lod, lod > 0.5 ? 0 : mg, gain);
            wt = 1 - (xo + xc < 0 ? -xo - xc : xo + xc) * ihw; if (wt > 0) { sr += wt * v; nr += wt; }
            wt = 1 - (xo < 0 ? -xo : xo) * ihw; if (wt > 0) { sg += wt * v; ng += wt; }
            wt = 1 - (xo - xc < 0 ? xc - xo : xo - xc) * ihw; if (wt > 0) { sb += wt * v; nb += wt; }
          }
          ar = nr > 0 ? sr / nr : 0; ag = ng > 0 ? sg / ng : 0; ab = nb > 0 ? sb / nb : 0;
        }

        /* what is under the glass */
        var r, g, b, a = 1, Br = br, Bg = bg, Bb = bb;
        if (gel) {
          var lx = (px - cxp) * iR, ly = (py - cyp) * iR, sw = 0;
          Br = Bg = Bb = 0;
          for (k = 0; k < 20; k += 5) { var dd = (lx - an[k]) * (lx - an[k]) + (ly - an[k + 1]) * (ly - an[k + 1]) + 0.07, wgt = 1 / (dd * dd); sw += wgt; Br += an[k + 2] * wgt; Bg += an[k + 3] * wgt; Bb += an[k + 4] * wgt; }
          Br /= sw; Bg /= sw; Bb /= sw;
        }
        if (opaque) { r = Br + (tr - Br) * ar; g = Bg + (tg - Bg) * ag; b = Bb + (tb - Bb) * ab; }
        else {
          a = ar > ag ? (ar > ab ? ar : ab) : (ag > ab ? ag : ab);
          if (a > 0.002) { r = (Br * (a - ar) + tr * ar) / a; g = (Bg * (a - ag) + tg * ag) / a; b = (Bb * (a - ab) + tb * ab) / a; } else { r = tr; g = tg; b = tb; a = 0; }
        }

        /* the surface: its lean gives the highlights */
        var tl = caps ? rc / Math.sqrt(1.03 - qc) : (qc * rc) / Math.sqrt(1.05 - qc), nz = 1 / Math.sqrt(1 + tl * tl), nx = tl * ux * nz, ny = tl * uy * nz;
        var sp1 = nx * h1x + ny * h1y + nz * h1z, sp2 = nx * h2x + ny * h2y + nz * h2z;
        var edge = 1 - smooth(0, wR, dist), line2 = smooth(wR * 0.7, wR * 1.7, dist) * (1 - smooth(wR * 1.7, wR * 5, dist));
        var fp = face > 0 ? face : 0, fn = face < 0 ? -face : 0;
        var sh, hl, tint = 0;
        if (gel) {
          sh = 0.1 * smooth(0.6, 1, rc) * (0.4 + 0.6 * fp) + 0.05 * line2;
          hl = 0.5 * smooth(0.9, 0.995, sp1) * (0.6 + 0.4 * smooth(0.2, 0.7, rc))
            + 0.55 * smooth(wR * 0.8, wR * 2.2, dist) * (1 - smooth(wR * 2.2, wR * 7, dist)) * smooth(0.15, 0.85, fn)
            + 0.22 * smooth(0.985, 0.999, sp2);
        } else if (caps) {
          sh = 0.16 * line2 * (0.5 + 0.5 * fp) + 0.08 * smooth(0.7, 1, rc);
          hl = 0.5 * edge * (0.35 + 0.65 * (fn > fp ? fn : fp))
            + 0.75 * smooth(0.972, 0.992, sp1) + 0.18 * smooth(0.93, 0.99, sp1)
            + 0.3 * smooth(0.985, 0.998, sp2)
            + 0.12 * smooth(0.45, 0.95, rc) * smooth(0.1, 0.9, fn) * (1 - smooth(0.93, 1, rc));
          tint = 0.05;
        } else {
          sh = line2 * (0.2 + 0.2 * fp) + 0.13 * smooth(0.5, 1, rc) * (0.35 + 0.65 * fp) * (1 - edge);
          hl = edge * (0.55 + 0.4 * (fn > fp ? fn : fp))
            + 0.9 * smooth(0.965, 0.985, sp1) + 0.16 * smooth(0.9, 0.985, sp1)
            + 0.4 * smooth(0.984, 0.997, sp2)
            + 0.26 * smooth(0.4, 0.92, rc) * smooth(0.05, 0.9, fn) * (1 - smooth(0.9, 1, rc));
          tint = 0.07;
        }
        if (dark && !gel) { sh *= 0.5; hl *= 0.85; }
        if (hl > 1) hl = 1;

        /* a thin band of colour near the rim, the way real glass splits the light */
        var iri = 0, ir = 0, ig = 0, ib2 = 0;
        if (rain > 0.01 && !gel) {
          var c2 = ux * ux - uy * uy, s2 = 2 * ux * uy, hc = c2 * ic - s2 * is, hs = s2 * ic + c2 * is;
          iri = rain * (caps ? 0.3 : 0.28) * smooth(0.78, 0.97, rc) * (1 - 0.6 * edge) * (0.45 + 0.55 * smooth(-0.6, 0.8, hc * 0.8 + ux * is));
          ir = 255 * (0.5 + 0.5 * hc); ig = 255 * (0.5 + 0.5 * (hc * -0.5 - hs * 0.866)); ib2 = 255 * (0.5 + 0.5 * (hc * -0.5 + hs * 0.866));
        }

        if (opaque) {
          if (iri > 0) { r += (ir - r) * iri; g += (ig - g) * iri; b += (ib2 - b) * iri; }
          r *= 1 - sh; g *= 1 - sh; b *= 1 - sh;
          r += (255 - r) * hl; g += (255 - g) * hl; b += (255 - b) * hl;
        } else {
          /* no backdrop: each layer goes over the last with its own alpha, so the glass shows on a clear page */
          var la, na;
          if (iri > 0) { la = iri * 0.8; na = la + a * (1 - la); r = (ir * la + r * a * (1 - la)) / na; g = (ig * la + g * a * (1 - la)) / na; b = (ib2 * la + b * a * (1 - la)) / na; a = na; }
          la = sh; na = la + a * (1 - la); if (na > 0.001) { r = r * a * (1 - la) / na; g = g * a * (1 - la) / na; b = b * a * (1 - la) / na; } a = na;
          la = hl + tint * (1 - hl); na = la + a * (1 - la); if (na > 0.001) { r = (255 * la + r * a * (1 - la)) / na; g = (255 * la + g * a * (1 - la)) / na; b = (255 * la + b * a * (1 - la)) / na; } a = na;
        }
        C[o] = r; C[o + 1] = g; C[o + 2] = b; C[o + 3] = a * cov * 255 + 0.5;
        K[o + 3] = cov * 255 + 0.5;
      }
    }
    return { C: C, K: K };
  }

  /* ---------- Putting it together ---------- */
  function draw(spec, env) {
    var look = LOOKS[spec.look] ? spec.look : 'glass', fam = famOf(spec.font);
    var lay = layoutOf(spec.text, fam), pl = placeOf(lay, spec);
    var s = env.size / Math.max(pl.cw, pl.ch), fast = !!env.fast, kq = fast ? 0.5 : 1, si = s * kq;
    var out = W.canvas(pl.cw * s, pl.ch * s), ctx = out.getContext('2d');
    var iw = Math.max(2, Math.ceil(out.width * kq)), ih = Math.max(2, Math.ceil(out.height * kq)), slot = fast ? 1 : 0;
    var bgOn = !!spec.bgOn, bgc = W.hex(spec.bg) || '#FFFFFF', tc = W.hex(spec.color) || '#111111';

    if (bgOn) { ctx.fillStyle = bgc; ctx.fillRect(0, 0, out.width, out.height); }
    /* shadows: a tight one where the drop touches the page, a wide soft one away from the light */
    var shCol = bgOn ? W.darken(bgc, 0.72) : '#0B1220', shA = bgOn ? (W.lum(bgc) < 0.08 ? 0.5 : 0.3) : 0.22, FAR = 20000;
    pl.drops.forEach(function (d) {
      var R = d.R * s;
      ctx.save();
      ctx.fillStyle = '#000';
      ctx.shadowColor = W.alpha(shCol, shA); ctx.shadowBlur = R * 0.3; ctx.shadowOffsetX = FAR - LX * R * 0.16; ctx.shadowOffsetY = -LY * R * 0.16;
      outline(ctx, d, s, -FAR, 0); ctx.fill();
      ctx.shadowColor = W.alpha(shCol, shA * 0.8); ctx.shadowBlur = Math.max(1, R * 0.07); ctx.shadowOffsetX = FAR - LX * R * 0.035; ctx.shadowOffsetY = -LY * R * 0.035;
      outline(ctx, d, s, -FAR, 0); ctx.fill();
      ctx.restore();
    });
    drawWords(ctx, lay, s, pl.ox, pl.oy, tc);
    if (!pl.drops.length) return out;

    var T = maskOf(lay, pl, si, iw, ih, slot), fields = fieldsOf(pl, si, iw, ih, slot);
    var darkText = W.lum(tc) < 0.35, body = bgOn ? W.rgb(bgc) : (darkText ? [255, 255, 255] : [12, 14, 20]);
    var P = {
      look: look, bend: W.clamp(spec.bend / 100, 0, 1), rainbow: W.clamp(spec.rainbow / 100, 0, 1), taps: fast ? 6 : 24,
      text: W.rgb(tc), body: body, bodyLum: bgOn ? W.lum(bgc) : (darkText ? 1 : 0), opaque: bgOn,
      colors: (spec.colors && spec.colors.length ? spec.colors : PALETTES[0].colors)
    };
    var pc = null, px = null, kc = null, kx = null;
    pl.drops.forEach(function (d, idx) {
      var F = fields[idx], res = shade(d, F, T, P, si, idx);
      if (!pc || pc.width < F.pw || pc.height < F.ph) {
        pc = W.canvas(Math.max(F.pw, pc ? pc.width : 0), Math.max(F.ph, pc ? pc.height : 0)); px = pc.getContext('2d');
        kc = W.canvas(pc.width, pc.height); kx = kc.getContext('2d');
      }
      px.putImageData(new ImageData(res.C, F.pw, F.ph), 0, 0);
      kx.putImageData(new ImageData(res.K, F.pw, F.ph), 0, 0);
      var dx = F.x0 / kq, dy = F.y0 / kq, dw = F.pw / kq, dh = F.ph / kq;
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.globalCompositeOperation = 'destination-out';
      ctx.drawImage(kc, 0, 0, F.pw, F.ph, dx, dy, dw, dh);
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(pc, 0, 0, F.pw, F.ph, dx, dy, dw, dh);
      ctx.globalCompositeOperation = 'source-over';
    });
    return out;
  }

  /* designed pairs: [letters, backdrop], each with a contrast of 3 or more */
  var PAIRS_LIGHT = [['#111111', '#F7F5F0'], ['#0B2545', '#DCEBFA'], ['#3B1D0E', '#F6E8D8'], ['#0F3D2E', '#DDF3E7'], ['#2A1B4A', '#ECE6FB'], ['#111111', '#FFFFFF']];
  var PAIRS_BOLD = [['#FFFFFF', '#0E0F13'], ['#FFFFFF', '#1D4ED8'], ['#FFFFFF', '#D8432B'], ['#111111', '#FFD23F'], ['#FFFFFF', '#0F766E'], ['#F8F4E9', '#16233B']];
  var PAIRS_CAPSULE = [['#F5F2EA', '#0A0A0C'], ['#FFFFFF', '#1D4ED8'], ['#FFFFFF', '#D8432B'], ['#FFFFFF', '#0F766E'], ['#F8F4E9', '#16233B'], ['#111111', '#F7F5F0']];
  var GEL_LIGHT = ['sherbet', 'sunset', 'garden', 'candy', 'berry', 'ocean'];

  W.define({
    id: 'water',
    defaults: {
      text: 'FRESH\nSTART', font: 'Abril Fatface', look: 'glass', count: 8, size: 68, wobble: 60, tilt: 24, bend: 62, rainbow: 50,
      seed: 12, colors: pal('sherbet'), color: '#111111', bgOn: true, bg: '#F7F5F0'
    },
    controls: [
      { id: 'text', type: 'text', label: 'Words', group: 'Words', rows: 3, max: 200, placeholder: 'Type your words' },
      { id: 'font', type: 'font', label: 'Lettering', group: 'Letters', options: FONT_LIST, help: 'Any font works. Heavy letters show the bend best.' },
      { id: 'look', type: 'select', label: 'Look', group: 'Look', options: [['glass', 'Clear glass'], ['gel', 'Gel drops'], ['capsule', 'Capsule']] },
      { id: 'count', type: 'range', label: 'How many drops', group: 'Look', min: 1, max: 12, step: 1, when: function (s) { return s.look !== 'capsule'; } },
      { id: 'size', type: 'range', label: 'Drop size', group: 'Look', min: 10, max: 100, step: 1, unit: '%' },
      { id: 'wobble', type: 'range', label: 'How wobbly', group: 'Look', min: 0, max: 100, step: 1, unit: '%', help: 'Low gives round drops, high gives pebble shapes.', when: function (s) { return s.look !== 'capsule'; } },
      { id: 'tilt', type: 'range', label: 'Tilt', group: 'Look', min: -60, max: 60, step: 1, unit: '°', when: function (s) { return s.look === 'capsule'; } },
      { id: 'bend', type: 'range', label: 'Bend strength', group: 'Look', min: 0, max: 100, step: 1, unit: '%', help: 'How much the drops bend the letters under them.' },
      { id: 'rainbow', type: 'range', label: 'Rainbow edge', group: 'Look', min: 0, max: 100, step: 1, unit: '%' },
      { id: 'seed', type: 'seed', label: 'Where the drops sit', group: 'Look' },
      { id: 'colors', type: 'palette', label: 'Gel colours', group: 'Colours', options: PALETTES, when: function (s) { return s.look === 'gel'; } },
      { id: 'color', type: 'color', label: 'Letter colour', group: 'Colours' },
      { id: 'bgOn', type: 'toggle', label: 'Backdrop', group: 'Backdrop', help: 'Turn off to place the words and drops on your own design.' },
      { id: 'bg', type: 'color', label: 'Backdrop colour', group: 'Backdrop', when: function (s) { return !!s.bgOn; } }
    ],
    presets: [
      { id: 'clear-glass', name: 'Clear glass', spec: { look: 'glass', font: 'Abril Fatface', count: 8, size: 68, wobble: 60, bend: 62, rainbow: 50, seed: 12, color: '#111111', bg: '#F7F5F0', bgOn: true } },
      { id: 'sherbet-gel', name: 'Sherbet gel', spec: { look: 'gel', font: 'Archivo Black', count: 4, size: 62, wobble: 55, bend: 60, rainbow: 0, seed: 31, colors: pal('sherbet'), color: '#111111', bg: '#F4F7EE', bgOn: true } },
      { id: 'night-capsule', name: 'Night capsule', spec: { look: 'capsule', font: 'Archivo Black', size: 55, tilt: 24, bend: 66, rainbow: 85, seed: 5, color: '#F5F2EA', bg: '#0A0A0C', bgOn: true } },
      { id: 'sea-glass', name: 'Sea glass', spec: { look: 'glass', font: 'Archivo Black', count: 6, size: 60, wobble: 45, bend: 70, rainbow: 45, seed: 44, color: '#0B2545', bg: '#D5E9F7', bgOn: true } },
      { id: 'berry-gel', name: 'Berry gel', spec: { look: 'gel', font: 'Unbounded', count: 3, size: 70, wobble: 70, bend: 55, rainbow: 0, seed: 8, colors: pal('berry'), color: '#2A1B4A', bg: '#F1EAFB', bgOn: true } },
      { id: 'rain-drops', name: 'Rain drops', spec: { look: 'glass', font: 'Anton', count: 12, size: 48, wobble: 30, bend: 75, rainbow: 35, seed: 77, color: '#FFFFFF', bg: '#1D4ED8', bgOn: true } },
      { id: 'red-capsule', name: 'Red capsule', spec: { look: 'capsule', font: 'Anton', size: 50, tilt: -16, bend: 60, rainbow: 70, seed: 3, color: '#FFFFFF', bg: '#D8432B', bgOn: true } },
      { id: 'deep-gel', name: 'Deep sea gel', spec: { look: 'gel', font: 'Montserrat', count: 5, size: 58, wobble: 60, bend: 62, rainbow: 0, seed: 19, colors: pal('deep'), color: '#FFFFFF', bg: '#0E1020', bgOn: true } },
      { id: 'no-backdrop', name: 'Drops only', spec: { look: 'glass', font: 'Bodoni Moda', count: 5, size: 62, wobble: 65, bend: 60, rainbow: 70, seed: 23, color: '#111111', bgOn: false } }
    ],
    randomise: function (spec, rnd) {
      function pick(a) { return a[Math.floor(rnd() * a.length) % a.length]; }
      var look = pick(['glass', 'glass', 'gel', 'gel', 'capsule']), o = { look: look, seed: 1 + Math.floor(rnd() * 999998) }, pair;
      if (look === 'gel') {
        if (rnd() < 0.75) { pair = pick(PAIRS_LIGHT); o.colors = pal(pick(GEL_LIGHT)); } else { pair = ['#FFFFFF', pick(['#0E1020', '#111827', '#1B1033'])]; o.colors = pal('deep'); }
        o.count = 3 + Math.floor(rnd() * 3); o.size = Math.round(74 - o.count * 4 + rnd() * 8); o.wobble = Math.round(40 + rnd() * 40); o.bend = Math.round(48 + rnd() * 22); o.rainbow = 0;
        o.font = pick(['Archivo Black', 'Unbounded', 'Montserrat', 'Anton', 'Alfa Slab One']);
      } else if (look === 'capsule') {
        pair = pick(PAIRS_CAPSULE);
        o.size = Math.round(45 + rnd() * 25); o.tilt = Math.round((rnd() < 0.5 ? -1 : 1) * (12 + rnd() * 20)); o.bend = Math.round(52 + rnd() * 22); o.rainbow = Math.round(55 + rnd() * 40);
        o.font = pick(['Archivo Black', 'Anton', 'Montserrat', 'Unbounded']);
      } else {
        pair = pick(rnd() < 0.65 ? PAIRS_LIGHT : PAIRS_BOLD);
        o.count = 4 + Math.floor(rnd() * 7); o.size = Math.round(70 - o.count * 2 + rnd() * 10); o.wobble = Math.round(30 + rnd() * 50); o.bend = Math.round(50 + rnd() * 30); o.rainbow = Math.round(35 + rnd() * 45);
        o.font = pick(FONT_LIST);
      }
      o.color = pair[0]; o.bg = pair[1];
      return o;
    },
    render: function (spec, env) {
      var fam = famOf(spec.font), f = fontOf(fam);
      return W.font(fam, f[0]).then(function () { return draw(spec, env); });
    }
  });
})();

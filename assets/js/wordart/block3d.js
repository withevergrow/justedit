/* JustEdit: Word art style "3D block letters" (block3d). Reference: docs/WORDART.md.

   Solid letters with real-looking depth. How the depth is built, so it stays smooth at any size:
     1. The letter faces are drawn once to a mask and their edges are traced to sub-pixel polygons (marching squares on
        the anti-aliased alpha, then a tight simplify).
     2. Every edge piece that faces the depth direction becomes one four-sided side wall, from the face edge to the back.
        Each wall is one anti-aliased fill with its own gradient: a shade from its angle to the light (top left), and a
        blend from the face edge to the back. Walls are painted back to front, so nearer walls hide farther ones.
        Nothing is stacked copy on copy, so there is no stair-stepping and no rough edge.
     3. The same sweep, of the letters grown by the outline, gives the outline around the whole block; a sweep of the
        whole block gives the long shadow.
   The faces are drawn as real text on top (flat, blends, a chrome split, halftone dots, stripes, an edge shine).
   Our own code. No network requests other than this site's fonts through LE.wordart.font. */
(function () {
  'use strict';
  var W = window.LE && window.LE.wordart;
  if (!W) return;
  var doc = window.document;

  /* ---------- Fonts: heavy faces from the library and the originals, each with the weight to draw it in ---------- */
  var FONTS = [['Archivo Black', 400], ['Anton', 400], ['Titan One', 400], ['Alfa Slab One', 400], ['Bangers', 400],
    ['Bungee', 400], ['Luckiest Guy', 400], ['Headbrick', 700]];
  var FONT_W = {};
  FONTS.forEach(function (f) { FONT_W[f[0]] = f[1]; });

  /* ---------- Colour sets: [face, second face colour, accent, sides, outline, shadow] and a backdrop that suits them ---------- */
  var PALS = [
    { id: 'comic', name: 'Comic pop', colors: ['#FFD93D', '#FF8A00', '#22C1F1', '#E5283C', '#1A1A2E', '#1A1A2E'], bg: '#22B8F0' },
    { id: 'arcade', name: 'Arcade 80s', colors: ['#27E0F2', '#FF3EB5', '#FFE45C', '#7A2FE0', '#12042E', '#05010F'], bg: '#1B0B45' },
    { id: 'candy', name: 'Candy', colors: ['#FF7EB6', '#FFC2DD', '#7CE3D2', '#C2378A', '#FFFFFF', '#8E2A68'], bg: '#FFE3EF' },
    { id: 'vintage', name: 'Vintage sign', colors: ['#F6E7C6', '#EDBE72', '#E0A23B', '#B4432F', '#2A1B12', '#150D08'], bg: '#1F5E5A' },
    { id: 'mono', name: 'Clean mono', colors: ['#FFFFFF', '#E3E5E8', '#8A9099', '#16181D', '#16181D', '#16181D'], bg: '#ECEBE7' },
    { id: 'sport', name: 'Sport', colors: ['#FFFFFF', '#D5E2F7', '#FFC629', '#D0112B', '#0A1E4A', '#06122E'], bg: '#1C4FA1' },
    { id: 'festive', name: 'Festive', colors: ['#FFF0C2', '#F6C445', '#1E9A6B', '#C4161C', '#4A0A10', '#2A0509'], bg: '#0E5A3C' },
    { id: 'sunset', name: 'Sunset', colors: ['#FFD166', '#FF7B54', '#F0437D', '#7B2CBF', '#2A0A4A', '#2A0A4A'], bg: '#FFF1DA' },
    { id: 'ocean', name: 'Ocean', colors: ['#EAFBFF', '#7FE0F5', '#FFD23F', '#0E76BC', '#06304F', '#06304F'], bg: '#0B4F7A' },
    { id: 'jungle', name: 'Jungle', colors: ['#D9F99D', '#84CC16', '#FDE047', '#15803D', '#0B2A16', '#0B2A16'], bg: '#FEF6DC' }
  ];
  var PAL = {};
  PALS.forEach(function (p) { PAL[p.id] = p; });

  var DIRS = { dr: [0.7071, 0.7071], d: [0, 1], dl: [-0.7071, 0.7071], ur: [0.7071, -0.7071], u: [0, -1], ul: [-0.7071, -0.7071] };
  var SIDES = { solid: 1, twotone: 1, stripes: 1, layers: 1, fade: 1 };
  var FACES = { flat: 1, blend: 1, blend3: 1, split: 1, dots: 1, stripes: 1 };
  /* scripts that must be shaped as a whole line (joining and conjunct forms): drawn in one piece, without the arch */
  var COMPLEX = /[֐-ࣿऀ-෿฀-࿿က-႟ក-៿יִ-﷿ﹰ-﻿]/;
  var LX = -0.45, LY = -0.893;   /* the way to the light: up and a little left */

  /* ---------- Words: lines, wrapping, letters ---------- */
  var segmenter = null;
  try { if (window.Intl && Intl.Segmenter) segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' }); } catch (e) { segmenter = null; }
  function clusters(str) {
    var out = [];
    if (segmenter) { try { var it = segmenter.segment(str)[Symbol.iterator](), s; while (!(s = it.next()).done) out.push(s.value.segment); return out; } catch (e) { out = []; } }
    Array.from(str).forEach(function (ch) { if (out.length && /[̀-ͯ‍︎️]/.test(ch)) out[out.length - 1] += ch; else out.push(ch); });
    return out;
  }
  /* Break one long line into balanced lines: the fewest lines of about `per` letters, with the shortest longest line. */
  function wrap(str) {
    var len = Array.from(str).length, words = str.split(' ');
    if (len <= 11 || words.length < 2) return [str];
    var per = W.clamp(Math.sqrt(len) * 1.9, 7, 30), want = Math.ceil(len / per), best = null;
    var longest = words.reduce(function (m, w) { return Math.max(m, Array.from(w).length); }, 0);
    for (var lim = Math.max(longest, Math.floor(len / want)); lim <= len; lim++) {
      var lines = [], cur = '', cl = 0;
      for (var i = 0; i < words.length; i++) {
        var wl = Array.from(words[i]).length;
        if (cur && cl + 1 + wl > lim) { lines.push(cur); cur = words[i]; cl = wl; } else { cur = cur ? cur + ' ' + words[i] : words[i]; cl = cur === words[i] ? wl : cl + 1 + wl; }
      }
      if (cur) lines.push(cur);
      best = lines;
      if (lines.length <= want) break;
    }
    return best || [str];
  }
  function prepLines(text, upper) {
    var raw = String(text == null ? '' : text).replace(/\r/g, '').slice(0, 600).split('\n').map(function (s) { return s.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    if (upper) raw = raw.map(function (s) { return s.toUpperCase(); });
    if (raw.length > 10) raw = [raw.join(' ')];
    var out = [];
    raw.forEach(function (ln) { wrap(ln).forEach(function (l) { out.push(l); }); });
    return out;
  }

  /* ---------- Small matrix helpers: [a, b, c, d, e, f] as the canvas uses them ---------- */
  function mul(A, B) {
    return [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3],
      A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
  }
  function box() { return { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; }
  function grow(b, x, y) { if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y; }
  function growBox(b, m, x0, y0, x1, y1) {
    grow(b, m[0] * x0 + m[2] * y0 + m[4], m[1] * x0 + m[3] * y0 + m[5]); grow(b, m[0] * x1 + m[2] * y0 + m[4], m[1] * x1 + m[3] * y0 + m[5]);
    grow(b, m[0] * x1 + m[2] * y1 + m[4], m[1] * x1 + m[3] * y1 + m[5]); grow(b, m[0] * x0 + m[2] * y1 + m[4], m[1] * x0 + m[3] * y1 + m[5]);
  }

  /* ---------- Layout: where every letter sits, in design units (the smallest line is set at 100 px) ---------- */
  var measureCv = null;
  function layout(spec, family, weight) {
    var lines = prepLines(spec.text, spec.upper);
    if (!lines.length) return null;
    if (!measureCv) measureCv = doc.createElement('canvas');
    var mc = measureCv.getContext('2d');
    mc.font = W.css(100, family, weight);
    var sp = W.clamp(spec.spacing, -8, 60);
    var L = lines.map(function (str) {
      var whole = COMPLEX.test(str), cl = whole ? [str] : clusters(str), xs = [0], acc = '', i;
      for (i = 0; i < cl.length; i++) { acc += cl[i]; xs.push(mc.measureText(acc).width); }
      var gl = [], asc = 0, desc = 0;
      for (i = 0; i < cl.length; i++) {
        var m = mc.measureText(cl[i]), adv = xs[i + 1] - xs[i], ink = /\S/.test(cl[i]);
        var g = { str: cl[i], x: xs[i] + i * sp, adv: adv, ink: ink, bl: W.num(m.actualBoundingBoxLeft, 0), br: W.num(m.actualBoundingBoxRight, adv), ba: W.num(m.actualBoundingBoxAscent, 72), bd: W.num(m.actualBoundingBoxDescent, 2) };
        if (ink) { asc = Math.max(asc, g.ba); desc = Math.max(desc, g.bd); }
        gl.push(g);
      }
      return { gl: gl, w: Math.max(12, xs[cl.length] + (cl.length - 1) * sp), asc: Math.max(asc, 24), desc: Math.max(desc, 0) };
    });
    var wmax = L.reduce(function (m, l) { return Math.max(m, l.w); }, 0), cap = L.length > 5 ? 1.5 : 2.6, U = 0;
    L.forEach(function (l) { l.sc = spec.fit && L.length > 1 ? Math.min(wmax / l.w, cap) : 1; U += 100 * l.sc; });
    U /= L.length;

    var dv = DIRS[spec.dir] || DIRS.dr, dl = spec.depth / 100 * 0.36 * U, D = [dv[0] * dl, dv[1] * dl];
    var ow = spec.outline === 'none' ? 0 : W.clamp(spec.outlineW, 5, 100) / 100 * 0.1 * U;
    var sl = W.clamp(spec.shadowLen, 0, 100) / 100, sx = dv[0] < 0 ? -1 : 1, S = [0, 0];
    if (spec.shadow === 'long') S = [sx * 0.7071 * (0.35 + sl * 1.9) * U, 0.7071 * (0.35 + sl * 1.9) * U];
    else if (spec.shadow === 'hard') S = [sx * 0.7071 * (0.05 + sl * 0.3) * U, 0.7071 * (0.05 + sl * 0.3) * U];

    /* stack the lines on their ink, leaving room for the depth and the outline between them */
    var gap = W.clamp(spec.lineGap, -20, 100) / 100 * 0.5 * U + Math.abs(D[1]) * 0.9 + ow * 1.6, y = 0;
    L.forEach(function (l) { l.base = y + l.asc * l.sc; y = l.base + l.desc * l.sc + gap; });
    var W0 = L.reduce(function (m, l) { return Math.max(m, l.w * l.sc); }, 0);
    var theta = W.clamp(spec.arch, -100, 100) / 100 * 1.25, R = Math.abs(theta) > 0.004 ? W0 / theta : 0;
    var a = -W.clamp(spec.tilt, -30, 30) * Math.PI / 180, r = W.clamp(spec.rise, -100, 100) / 100 * 0.36;
    var T = mul([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0], [1, -r, 0, 1, 0, 0]);

    var G = [], B = box(), Bd = box();
    L.forEach(function (l, li) {
      var sc = l.sc, lx = -l.w * sc / 2, font = W.css(100 * sc, family, weight);
      l.gl.forEach(function (g) {
        if (!g.ink) return;
        var cx = lx + (g.x + g.adv / 2) * sc, px = cx, py = l.base, rot = 0;
        if (R) { rot = cx / R; px = R * Math.sin(rot); py = l.base + R * (1 - Math.cos(rot)); }
        var loc = [Math.cos(rot), Math.sin(rot), -Math.sin(rot), Math.cos(rot), px, py], m = mul(T, loc);
        var hx = g.adv * sc / 2, x0 = -hx - g.bl * sc, x1 = -hx + g.br * sc, y0 = -g.ba * sc, y1 = g.bd * sc;
        growBox(B, m, x0, y0, x1, y1); growBox(Bd, loc, x0, y0, x1, y1);
        G.push({ str: g.str, font: font, dx: -hx, m: m, hw: hx, asc: l.asc * sc, desc: l.desc * sc, size: 100 * sc, line: li });
      });
    });
    if (!G.length) return null;
    return { G: G, B: B, Bd: Bd, T: T, U: U, D: D, S: S, ow: ow, sl: sl, dv: dv };
  }

  /* ---------- Edges: trace the mask's alpha to closed polygons (inside on the left as you walk them on screen) ---------- */
  function trace(cx, w, h) {
    var d = cx.getImageData(0, 0, w, h).data, PW = w + 2, PH = h + 2, A = new Uint8Array(PW * PH), x, y, i;
    for (y = 0; y < h; y++) { i = (y + 1) * PW + 1; for (var s = y * w * 4 + 3, e = s + w * 4; s < e; s += 4) A[i++] = d[s]; }
    var next = new Map(), TH = 127.5;
    for (y = 0; y < PH - 1; y++) {
      var r0 = y * PW, r1 = r0 + PW, tl = A[r0] > TH ? 1 : 0, bl = A[r1] > TH ? 1 : 0;
      for (x = 0; x < PW - 1; x++) {
        var tr = A[r0 + x + 1] > TH ? 1 : 0, br = A[r1 + x + 1] > TH ? 1 : 0, c = tl | (tr << 1) | (br << 2) | (bl << 3);
        tl = tr; bl = br;
        if (c === 0 || c === 15) continue;
        var Te = (r0 + x) * 2, Le = Te + 1, Be = (r1 + x) * 2, Re = (r0 + x + 1) * 2 + 1;
        switch (c) {
          case 1: next.set(Le, Te); break;
          case 2: next.set(Te, Re); break;
          case 3: next.set(Le, Re); break;
          case 4: next.set(Re, Be); break;
          case 6: next.set(Te, Be); break;
          case 7: next.set(Le, Be); break;
          case 8: next.set(Be, Le); break;
          case 9: next.set(Be, Te); break;
          case 11: next.set(Be, Re); break;
          case 12: next.set(Re, Le); break;
          case 13: next.set(Re, Te); break;
          case 14: next.set(Te, Le); break;
          case 5:
            if (A[r0 + x] + A[r0 + x + 1] + A[r1 + x] + A[r1 + x + 1] > TH * 4) { next.set(Re, Te); next.set(Le, Be); } else { next.set(Le, Te); next.set(Re, Be); }
            break;
          case 10:
            if (A[r0 + x] + A[r0 + x + 1] + A[r1 + x] + A[r1 + x + 1] > TH * 4) { next.set(Te, Le); next.set(Be, Re); } else { next.set(Te, Re); next.set(Be, Le); }
            break;
        }
      }
    }
    var loops = [];
    next.forEach(function (_, start) {
      if (!next.has(start)) return;
      var loop = [], k = start;
      while (next.has(k)) {
        var v = k & 1, idx = k >> 1, px = idx % PW, py = (idx - px) / PW, a = A[idx], b = v ? A[idx + PW] : A[idx + 1], t = (TH - a) / (b - a);
        if (v) loop.push(px - 0.5, py - 0.5 + t); else loop.push(px - 0.5 + t, py - 0.5);
        var n = next.get(k); next.delete(k); k = n;
      }
      if (loop.length >= 8) loops.push(loop);
    });
    return loops;
  }
  /* Drop the points a straight run does not need (within eps of the line). Keeps corners. */
  function simplify(P, eps) {
    var n = P.length / 2;
    if (n < 6) return P;
    var far = 0, fd = -1, i, x0 = P[0], y0 = P[1];
    for (i = 1; i < n; i++) { var q = (P[i * 2] - x0) * (P[i * 2] - x0) + (P[i * 2 + 1] - y0) * (P[i * 2 + 1] - y0); if (q > fd) { fd = q; far = i; } }
    var keep = new Uint8Array(n + 1), stack = [0, far, far, n];
    keep[0] = keep[far] = 1;
    while (stack.length) {
      var b = stack.pop(), a = stack.pop();
      if (b - a < 2) continue;
      var ax = P[a * 2], ay = P[a * 2 + 1], bi = b % n, bx = P[bi * 2], by = P[bi * 2 + 1], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, md = -1, mi = -1;
      for (i = a + 1; i < b; i++) {
        var px = P[i * 2] - ax, py = P[i * 2 + 1] - ay, dd;
        if (l2 < 1e-9) dd = px * px + py * py; else { var cr = px * dy - py * dx; dd = cr * cr / l2; }
        if (dd > md) { md = dd; mi = i; }
      }
      if (md > eps * eps) { keep[mi] = 1; stack.push(a, mi, mi, b); }
    }
    var out = [];
    for (i = 0; i < n; i++) if (keep[i]) out.push(P[i * 2], P[i * 2 + 1]);
    return out.length >= 6 ? out : P;
  }
  function area(P) { var s = 0, n = P.length / 2; for (var i = 0; i < n; i++) { var j = (i + 1) % n; s += P[i * 2] * P[j * 2 + 1] - P[j * 2] * P[i * 2 + 1]; } return s / 2; }

  /* ---------- The sweep: side walls from every edge piece that faces the depth ----------
     far(x, y) gives where a face point ends up at the back. Returns the walls, each { q: its four corners, g: its gradient
     line (face edge to back, square to the edge), s: its angle to the light -1..1, key: paint order, hatch }. */
  function sweep(loops, far, ux, uy, o) {
    var out = [], EXT = 0.6, lmax = o.lmax, tuck = o.tuck, hs = o.hatch || 0, hx = -uy, hy = ux;
    for (var li = 0; li < loops.length; li++) {
      var P = loops[li], n = P.length / 2, front = new Uint8Array(n), NX = new Float32Array(n), NY = new Float32Array(n), VS = new Float32Array(n), i;
      for (i = 0; i < n; i++) {
        var j = (i + 1) % n, x0 = P[i * 2], y0 = P[i * 2 + 1], x1 = P[j * 2], y1 = P[j * 2 + 1], dx = x1 - x0, dy = y1 - y0, len = Math.sqrt(dx * dx + dy * dy);
        if (len < 1e-5) continue;
        NX[i] = -dy / len; NY[i] = dx / len;
        var f = far((x0 + x1) / 2, (y0 + y1) / 2);
        if ((-dy * (f[0] - (x0 + x1) / 2) + dx * (f[1] - (y0 + y1) / 2)) / len > 0.01) front[i] = 1;
      }
      /* the light at each corner point: where the edge only bends gently the two sides share it, so curves shade smoothly */
      for (i = 0; i < n; i++) {
        var pv = (i - 1 + n) % n, sxn = NX[pv] + NX[i], syn = NY[pv] + NY[i], sl2 = Math.sqrt(sxn * sxn + syn * syn);
        VS[i] = (NX[pv] * NX[i] + NY[pv] * NY[i] > 0.8 && sl2 > 1e-6) ? (sxn * LX + syn * LY) / sl2 : 2;
      }
      for (i = 0; i < n; i++) {
        if (!front[i]) continue;
        var k = (i + 1) % n, ax0 = P[i * 2], ay0 = P[i * 2 + 1], ex = P[k * 2] - ax0, ey = P[k * 2 + 1] - ay0, el = Math.sqrt(ex * ex + ey * ey);
        var tx = ex / el, ty = ey / el, nx = -ty, ny = tx, own = nx * LX + ny * LY, s0 = VS[i] > 1 ? own : VS[i], s1 = VS[k] > 1 ? own : VS[k], pieces = Math.max(1, Math.ceil(el / lmax)), prevF = front[(i - 1 + n) % n], nextF = front[k];
        for (var p = 0; p < pieces; p++) {
          var ta = p / pieces, tb = (p + 1) / pieces, ax = ax0 + ex * ta, ay = ay0 + ey * ta, bx = ax0 + ex * tb, by = ay0 + ey * tb;
          var fa0 = far(ax, ay), h = (fa0[0] - ax) * nx + (fa0[1] - ay) * ny;
          if (h < 0.01) continue;
          var ea = (p > 0 || prevF) ? EXT : 0, eb = (p < pieces - 1 || nextF) ? EXT : 0;
          var ax2 = ax - tx * ea, ay2 = ay - ty * ea, bx2 = bx + tx * eb, by2 = by + ty * eb, fa = far(ax2, ay2), fb = far(bx2, by2);
          var va = Math.sqrt((fa[0] - ax2) * (fa[0] - ax2) + (fa[1] - ay2) * (fa[1] - ay2)) || 1, vb = Math.sqrt((fb[0] - bx2) * (fb[0] - bx2) + (fb[1] - by2) * (fb[1] - by2)) || 1;
          var w = { q: [ax2 - (fa[0] - ax2) / va * tuck, ay2 - (fa[1] - ay2) / va * tuck, bx2 - (fb[0] - bx2) / vb * tuck, by2 - (fb[1] - by2) / vb * tuck, fb[0], fb[1], fa[0], fa[1]],
            g: [ax, ay, ax + nx * h, ay + ny * h], h: h, s: s0 + (s1 - s0) * (ta + tb) / 2, key: (ax + bx) / 2 * ux + (ay + by) / 2 * uy, hatch: null };
          /* a side seen almost edge-on (under about 15 degrees) carries no stripes: one long stripe alone on a sliver of a
             side read as a stray line beside the letter */
          if (hs && Math.abs(tx * (fa[1] - ay2) - ty * (fa[0] - ax2)) / va > 0.26) {
            /* The stripes of a side stay on that side. A side seen almost edge-on is thinner than one stripe, so its stripe
               used to lie along the outline of the block as a stray line. Where the next piece of the same side follows,
               the stripe may reach over the join by its own width (c), so no stripe is cut in half there. */
            var ca = ea ? hs * 0.4 : 0, cb = eb ? hs * 0.4 : 0, cax = ax - tx * ca, cay = ay - ty * ca, cbx = bx + tx * cb, cby = by + ty * cb, cfa = far(cax, cay), cfb = far(cbx, cby);
            w.clip = [cax - (cfa[0] - cax) / va * tuck, cay - (cfa[1] - cay) / va * tuck, cbx - (cfb[0] - cbx) / vb * tuck, cby - (cfb[1] - cby) / vb * tuck, cfb[0], cfb[1], cfa[0], cfa[1]];
            var ua = ax * hx + ay * hy, ub = bx * hx + by * hy, lo = Math.min(ua, ub), hi = Math.max(ua, ub);
            for (var q = Math.ceil(lo / hs); q * hs < hi; q++) {
              if ((!ea && Math.abs(q * hs - ua) < hs * 0.24) || (!eb && Math.abs(q * hs - ub) < hs * 0.24)) continue;   /* not on the very end of a side */
              var tt = (q * hs - ua) / (ub - ua), qx = ax + (bx - ax) * tt, qy = ay + (by - ay) * tt, fq = far(qx, qy);
              (w.hatch || (w.hatch = [])).push(qx, qy, fq[0], fq[1]);
            }
          }
          out.push(w);
        }
      }
    }
    return out;
  }
  /* One path for the whole swept shape (the letters and every wall), wound one way so a single fill joins them. */
  function unionPath(loops, walls) {
    var p = new Path2D(), big = 0, sign = 1, i, j;
    loops.forEach(function (P) { var a = area(P); if (Math.abs(a) > big) { big = Math.abs(a); sign = a < 0 ? -1 : 1; } });
    for (i = 0; i < loops.length; i++) {
      var P = loops[i];
      p.moveTo(P[0], P[1]);
      for (j = 2; j < P.length; j += 2) p.lineTo(P[j], P[j + 1]);
      p.closePath();
    }
    for (i = 0; i < walls.length; i++) {
      var q = walls[i].q, a2 = (q[0] * q[3] - q[2] * q[1]) + (q[2] * q[5] - q[4] * q[3]) + (q[4] * q[7] - q[6] * q[5]) + (q[6] * q[1] - q[0] * q[7]);
      if ((a2 < 0 ? -1 : 1) === sign) { p.moveTo(q[0], q[1]); p.lineTo(q[2], q[3]); p.lineTo(q[4], q[5]); p.lineTo(q[6], q[7]); }
      else { p.moveTo(q[6], q[7]); p.lineTo(q[4], q[5]); p.lineTo(q[2], q[3]); p.lineTo(q[0], q[1]); }
      p.closePath();
    }
    return p;
  }
  /* Paint the walls back to front. stops(level 0..64, length) gives the gradient stops for a light level and a wall that
     is `length` pixels deep. With `replace` a wall first clears what is under it and is then added, so see-through walls
     never show the hidden ones behind them and leave no seam. */
  function paintWalls(cx, walls, stops, replace, hatchCol, hatchW) {
    walls.sort(function (a, b) { return a.key - b.key; });
    cx.lineCap = 'butt';
    for (var i = 0; i < walls.length; i++) {
      var w = walls[i], q = w.q, lv = Math.round((W.clamp(w.s, -1, 1) + 1) * 32), st = stops(lv, w.h);
      cx.beginPath(); cx.moveTo(q[0], q[1]); cx.lineTo(q[2], q[3]); cx.lineTo(q[4], q[5]); cx.lineTo(q[6], q[7]); cx.closePath();
      if (replace) { cx.globalCompositeOperation = 'destination-out'; cx.fillStyle = '#000'; cx.fill(); cx.globalCompositeOperation = 'lighter'; }
      var g = cx.createLinearGradient(w.g[0], w.g[1], w.g[2], w.g[3]);
      for (var k = 0; k < st.length; k += 2) g.addColorStop(st[k], st[k + 1]);
      cx.fillStyle = g; cx.fill();
      if (replace) cx.globalCompositeOperation = 'source-over';
      if (w.hatch && hatchCol) {
        var cq = w.clip || q;
        cx.save();
        cx.beginPath(); cx.moveTo(cq[0], cq[1]); cx.lineTo(cq[2], cq[3]); cx.lineTo(cq[4], cq[5]); cx.lineTo(cq[6], cq[7]); cx.closePath(); cx.clip();
        cx.strokeStyle = hatchCol(lv); cx.lineWidth = hatchW; cx.beginPath();
        for (var hI = 0; hI < w.hatch.length; hI += 4) { cx.moveTo(w.hatch[hI], w.hatch[hI + 1]); cx.lineTo(w.hatch[hI + 2], w.hatch[hI + 3]); }
        cx.stroke();
        cx.restore();
      }
    }
  }
  function lit(c, lv) { var s = lv / 32 - 1; return s >= 0 ? W.lighten(c, 0.24 * s) : W.darken(c, 0.36 * -s); }

  /* ---------- Drawing the letters ---------- */
  function drawText(cx, G, mode, ox, oy, lw) {
    var last = '';
    for (var i = 0; i < G.length; i++) {
      var g = G[i], m = g.fm;
      if (g.font !== last) { cx.font = g.font; last = g.font; }
      cx.setTransform(m[0], m[1], m[2], m[3], m[4] + ox, m[5] + oy);
      if (mode !== 'fill') { cx.lineWidth = lw; cx.strokeText(g.str, g.dx, 0); }
      if (mode !== 'stroke') cx.fillText(g.str, g.dx, 0);
    }
    cx.setTransform(1, 0, 0, 1, 0, 0);
  }
  function clear(cv) { var x = cv.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.clearRect(0, 0, cv.width, cv.height); return x; }

  /* The face colours: text is already filled with the first colour; everything here lands only on the letters. */
  function paintFace(fx, lay, spec, C, k, DT) {
    var G = lay.G, face = spec.face, i, gr, lastLine = -1;
    fx.globalCompositeOperation = 'source-atop';
    if (face === 'blend' || face === 'blend3' || face === 'split') {
      for (i = 0; i < G.length; i++) {
        var g = G[i], m = g.fm, top = -g.asc, bot = g.desc, pad = g.size * 0.14;
        fx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
        if (g.line !== lastLine || !gr) {
          lastLine = g.line;
          gr = fx.createLinearGradient(0, top, 0, bot);
          if (face === 'blend') { gr.addColorStop(0.04, C[0]); gr.addColorStop(0.96, C[1]); }
          else if (face === 'blend3') { gr.addColorStop(0.03, C[0]); gr.addColorStop(0.5, C[1]); gr.addColorStop(0.97, C[2]); }
          else {
            var band = g.asc + g.desc, hz = g.asc * 0.53 / band, ln = 0.03 * g.asc / band, e = 0.6 / Math.max(4, band * k);
            gr.addColorStop(0, W.mix(C[0], C[4], 0.28)); gr.addColorStop(hz * 0.45, C[0]); gr.addColorStop(hz - ln - e, W.lighten(C[0], 0.78));
            gr.addColorStop(hz - ln + e, '#FFFFFF'); gr.addColorStop(hz - e, '#FFFFFF');
            gr.addColorStop(hz + e, W.mix(C[1], C[4], 0.5)); gr.addColorStop(hz + (1 - hz) * 0.55, C[1]); gr.addColorStop(1, W.lighten(C[1], 0.55));
          }
        }
        fx.fillStyle = gr;
        fx.fillRect(-g.hw - pad, top - pad, g.hw * 2 + pad * 2, bot - top + pad * 2);
      }
    } else if (face === 'dots' || face === 'stripes') {
      var B = lay.Bd, U = lay.U, x, y;
      fx.setTransform(DT[0], DT[1], DT[2], DT[3], DT[4], DT[5]);
      fx.fillStyle = C[1];
      if (face === 'dots') {
        var st = U * 0.062, hgt = Math.max(1, B.y1 - B.y0), row = 0;
        fx.beginPath();
        for (y = B.y0 - st; y < B.y1 + st; y += st * 0.7071, row++) {
          var v = W.clamp((y - B.y0) / hgt, 0, 1), rad = st * (0.1 + 0.36 * v * v * (3 - 2 * v));
          for (x = B.x0 - st + (row % 2) * st * 0.7071; x < B.x1 + st; x += st * 1.4142) { fx.moveTo(x + rad, y); fx.arc(x, y, rad, 0, 6.2832); }
        }
        fx.fill();
      } else {
        var pw = U * 0.15, hh = B.y1 - B.y0 + pw * 2;
        fx.beginPath();
        for (x = B.x0 - hh - pw; x < B.x1 + pw; x += pw * 2) { fx.moveTo(x, B.y1 + pw); fx.lineTo(x + pw, B.y1 + pw); fx.lineTo(x + pw + hh, B.y0 - pw); fx.lineTo(x + hh, B.y0 - pw); fx.closePath(); }
        fx.fill();
      }
    }
    fx.setTransform(1, 0, 0, 1, 0, 0);
    fx.globalCompositeOperation = 'source-over';
  }
  /* A thin line of light just inside the top-left edges (and a soft shade inside the bottom-right ones). */
  function edgeLine(fx, tmp, G, inset, wide, col, a) {
    var t = clear(tmp);
    t.fillStyle = col; drawText(t, G, 'fill', inset, inset, 0);
    t.globalCompositeOperation = 'destination-out'; drawText(t, G, 'fill', inset + wide, inset + wide, 0);
    t.globalCompositeOperation = 'source-over';
    fx.globalCompositeOperation = 'source-atop'; fx.globalAlpha = a; fx.drawImage(tmp, 0, 0); fx.globalAlpha = 1; fx.globalCompositeOperation = 'source-over';
  }

  /* ---------- render ---------- */
  function colours(list) {
    var c = (list || []).map(W.hex).filter(Boolean), d = PALS[0].colors;
    if (!c.length) c = d.slice();
    if (c.length < 2) c[1] = c[0];
    if (c.length < 3) c[2] = W.mix(c[0], c[1], 0.5);
    if (c.length < 4) c[3] = W.darken(c[0], 0.45);
    if (c.length < 5) c[4] = W.lum(c[0]) > 0.4 ? '#17171F' : '#FFFFFF';
    if (c.length < 6) c[5] = W.darken(c[3], 0.6);
    return c;
  }
  function blank(spec, size) {
    var cv = W.canvas(size, Math.round(size * 0.5));
    if (spec.bgOn) { var x = cv.getContext('2d'); x.fillStyle = W.hex(spec.bg) || '#FFFFFF'; x.fillRect(0, 0, cv.width, cv.height); }
    return cv;
  }
  function draw(spec, env, family, weight) {
    var size = env.size, fast = !!env.fast, lay = layout(spec, family, weight);
    if (!lay) return blank(spec, size);
    var C = colours(spec.colors), U = lay.U, D = lay.D, S = lay.S, ow = lay.ow, sl = lay.sl;
    var side = SIDES[spec.side] ? spec.side : 'solid', face = FACES[spec.face] ? spec.face : 'flat', shadow = spec.shadow, depth = Math.sqrt(D[0] * D[0] + D[1] * D[1]);
    var blockOut = spec.outline === 'block' && side !== 'fade';

    /* the whole picture's box, in design units: faces, outline, depth, shadow */
    var B = lay.B, T = { x0: B.x0 - ow, y0: B.y0 - ow, x1: B.x1 + ow, y1: B.y1 + ow };
    var blk = { x0: T.x0 + Math.min(0, D[0]), y0: T.y0 + Math.min(0, D[1]), x1: T.x1 + Math.max(0, D[0]), y1: T.y1 + Math.max(0, D[1]) };
    T = { x0: blk.x0 + Math.min(0, S[0]), y0: blk.y0 + Math.min(0, S[1]), x1: blk.x1 + Math.max(0, S[0]), y1: blk.y1 + Math.max(0, S[1]) };
    var flBlur = (0.035 + 0.06 * sl) * U, flOff = (0.03 + 0.07 * sl) * U, flThick = (0.1 + 0.12 * sl) * U;
    if (shadow === 'floor') { T.y1 = blk.y1 + flOff + flThick / 2 + flBlur * 1.6; T.x0 -= flBlur * 0.8; T.x1 += flBlur * 0.8; }
    var bw = T.x1 - T.x0, bh = T.y1 - T.y0, pad = Math.round(size * (spec.bgOn ? 0.075 : 0.014));
    var k = (size - pad * 2) / Math.max(bw, bh), cw = Math.round(bw * k + pad * 2), ch = Math.round(bh * k + pad * 2), ox = pad - T.x0 * k, oy = pad - T.y0 * k;
    var DT = [lay.T[0] * k, lay.T[1] * k, lay.T[2] * k, lay.T[3] * k, lay.T[4] * k + ox, lay.T[5] * k + oy];
    lay.G.forEach(function (g) { var m = g.m; g.fm = [m[0] * k, m[1] * k, m[2] * k, m[3] * k, m[4] * k + ox, m[5] * k + oy]; });
    var G = lay.G, Up = U * k, Dx = D[0] * k, Dy = D[1] * k, owp = ow * k, dpx = depth * k, lwText = ow * 2;   /* stroke widths are in the letters' own units */

    var cv = W.canvas(cw, ch), cx = cv.getContext('2d');
    cw = cv.width; ch = cv.height;
    if (spec.bgOn) { cx.fillStyle = W.hex(spec.bg) || '#FFFFFF'; cx.fillRect(0, 0, cw, ch); }
    var maskCv = W.canvas(cw, ch), mk = maskCv.getContext('2d', { willReadFrequently: true });
    var tmp = W.canvas(cw, ch), faceCv = W.canvas(cw, ch);
    var eps = fast ? 0.3 : 0.2, lmax = Math.max(5, size * (fast ? 0.012 : 0.006));
    function outlines(strokeToo) {
      mk.setTransform(1, 0, 0, 1, 0, 0); mk.clearRect(0, 0, cw, ch);
      mk.fillStyle = '#000'; mk.strokeStyle = '#000'; mk.lineJoin = 'round';
      drawText(mk, G, strokeToo ? 'both' : 'fill', 0, 0, lwText);
      return trace(mk, cw, ch).map(function (l) { return simplify(l, eps); });
    }

    /* where a face point ends up at the back: pushed along the depth, and pulled a little to the middle for the squeeze */
    var mx = ((B.x0 + B.x1) / 2) * k + ox, my = ((B.y0 + B.y1) / 2) * k + oy, kq = 1 - W.clamp(spec.squeeze, 0, 100) / 100 * 0.42;
    function far(x, y) { return [mx + (x - mx) * kq + Dx, my + (y - my) * kq + Dy]; }
    var ux = lay.dv[0], uy = lay.dv[1], hasDepth = dpx > 0.75, needBlock = shadow === 'long' || shadow === 'hard' || shadow === 'floor';
    var hatchSp = side === 'stripes' ? Math.max(3, Up * 0.036) : 0;
    var loops = (hasDepth || (needBlock && !blockOut)) ? outlines(false) : null;
    var walls = hasDepth ? sweep(loops, far, ux, uy, { lmax: lmax, tuck: 1.5, hatch: hatchSp }) : [];
    var facePath = loops ? unionPath(loops, side === 'fade' ? [] : walls) : null;
    var fatPath = null;
    if (blockOut) { var fl = outlines(true); fatPath = unionPath(fl, hasDepth ? sweep(fl, far, ux, uy, { lmax: lmax * 2, tuck: 1.5 }) : []); }
    var blockPath = fatPath || facePath;

    /* ---- shadow ---- */
    if (blockPath && shadow === 'hard') {
      cx.setTransform(1, 0, 0, 1, S[0] * k, S[1] * k); cx.fillStyle = C[5]; cx.fill(blockPath); cx.setTransform(1, 0, 0, 1, 0, 0);
    } else if (blockPath && shadow === 'floor') {
      /* the block's shape pressed flat under it (a few copies side by side close the gaps between letters), then blurred */
      var yb = blk.y1 * k + oy, yt = blk.y0 * k + oy, sq = flThick * k / Math.max(1, yb - yt), OFF = cw + 64, ft = clear(tmp);
      ft.fillStyle = '#000';
      for (var fi = -2; fi <= 2; fi++) { ft.setTransform(1, 0, 0, sq, fi * Up * 0.09, yb + flOff * k + flThick * k / 2 - yb * sq); ft.fill(blockPath); }
      ft.setTransform(1, 0, 0, 1, 0, 0);
      cx.save();
      cx.shadowColor = W.alpha(C[5], 0.5); cx.shadowBlur = flBlur * k * 1.6; cx.shadowOffsetX = OFF; cx.shadowOffsetY = 0;
      cx.drawImage(tmp, -OFF, 0);
      cx.restore();
    } else if (blockPath && shadow === 'long') {
      mk.setTransform(1, 0, 0, 1, 0, 0); mk.clearRect(0, 0, cw, ch); mk.fillStyle = '#000'; mk.fill(blockPath);
      if (spec.outline === 'face' || (spec.outline === 'block' && !blockOut)) { mk.strokeStyle = '#000'; mk.lineJoin = 'round'; drawText(mk, G, 'stroke', 0, 0, lwText); }
      var sLoops = trace(mk, cw, ch).map(function (l) { return simplify(l, eps); }), Sx = S[0] * k, Sy = S[1] * k, sLen = Math.sqrt(Sx * Sx + Sy * Sy);
      var sWalls = sweep(sLoops, function (x, y) { return [x + Sx, y + Sy]; }, Sx / sLen, Sy / sLen, { lmax: lmax * 2, tuck: 1.5 });
      var sStops = [0, W.alpha(C[5], 0.5), 0.45, W.alpha(C[5], 0.2), 1, W.alpha(C[5], 0)];
      paintWalls(clear(tmp), sWalls, function () { return sStops; }, true, null, 0);
      cx.drawImage(tmp, 0, 0);
    }

    /* ---- the outline around the whole block, then the sides ---- */
    if (fatPath) { cx.fillStyle = C[4]; cx.fill(fatPath); }
    if (hasDepth) {
      var sx2 = clear(tmp), cache = {}, sideC = C[3], acc = C[2];
      var bands = dpx < Up * 0.09 ? 3 : 5;
      /* hard colour steps get a soft pixel (e) so they do not stair-step; h is the wall's depth in pixels */
      var stops = function (lv, h) {
        var c = cache[lv], e = Math.min(0.2, 0.55 / Math.max(1, h)), st, i;
        if (!c) {
          var a = lit(sideC, lv), b = lit(acc, lv);
          if (side === 'twotone') c = [a, W.darken(a, 0.1), b, W.darken(b, 0.2)];
          else if (side === 'layers') { c = []; for (i = 0; i < bands; i++) c.push(W.darken(i % 2 ? b : a, 0.18 * i / bands)); }
          else if (side === 'fade') c = [0, W.alpha(a, 1), 0.5, W.alpha(W.mix(a, b, 0.35), 0.42), 1, W.alpha(W.mix(a, b, 0.6), 0)];
          else c = [0, a, 1, W.darken(a, 0.3)];
          cache[lv] = c;
        }
        if (side === 'twotone') return [0, c[0], 0.5 - e, c[1], 0.5 + e, c[2], 1, c[3]];
        if (side === 'layers') { st = [0, c[0]]; for (i = 1; i < bands; i++) st.push(i / bands - e, c[i - 1], i / bands + e, c[i]); st.push(1, c[bands - 1]); return st; }
        return c;
      };
      if (side !== 'fade') { sx2.fillStyle = W.darken(sideC, 0.25); sx2.fill(unionPath([], walls)); }   /* so no seam can show the page */
      paintWalls(sx2, walls, stops, side === 'fade', side === 'stripes' ? function (lv) { return lit(acc, lv); } : null, hatchSp * 0.4);
      if (side === 'stripes') { sx2.globalCompositeOperation = 'destination-in'; sx2.fill(facePath); sx2.globalCompositeOperation = 'source-over'; }
      cx.drawImage(tmp, 0, 0);
    }

    /* ---- the faces ---- */
    if (ow > 0) { cx.strokeStyle = C[4]; cx.lineJoin = 'round'; drawText(cx, G, 'stroke', 0, 0, lwText); }
    var fx = faceCv.getContext('2d');
    fx.fillStyle = C[0]; drawText(fx, G, 'fill', 0, 0, 0);
    paintFace(fx, lay, spec, C, k, DT);
    if (spec.bevel) {
      edgeLine(fx, tmp, G, Up * 0.009, Up * 0.017, '#FFFFFF', 0.62);
      if (!fast) edgeLine(fx, tmp, G, -Up * 0.006, -Up * 0.02, W.mix(C[3], '#000000', 0.6), 0.1);
    }
    cx.drawImage(faceCv, 0, 0);
    return cv;
  }

  /* ---------- presets, shuffle, controls ---------- */
  function pal(id, extra) { var p = PAL[id]; return Object.assign({ colors: p.colors.slice(), bg: p.bg }, extra || {}); }
  var DEFAULTS = {
    text: 'BIG\nSALE', font: 'Archivo Black', upper: true,
    tilt: 4, arch: 0, spacing: 2, lineGap: 16, fit: true, rise: 0,
    depth: 46, dir: 'dr', side: 'solid', face: 'dots', outline: 'block', shadow: 'none', shadowLen: 45,
    squeeze: 0, bevel: true, outlineW: 34, more: false,
    colors: PAL.comic.colors.slice(), bgOn: false, bg: PAL.comic.bg
  };
  var PRESETS = [
    { id: 'comic', name: 'Comic pop', spec: pal('comic', { font: 'Archivo Black', face: 'dots', side: 'solid', outline: 'block', depth: 46, dir: 'dr', tilt: 4, shadow: 'none' }) },
    { id: 'arcade', name: 'Arcade night', spec: pal('arcade', { font: 'Bungee', face: 'split', side: 'stripes', outline: 'face', outlineW: 18, depth: 60, dir: 'd', squeeze: 45, tilt: 0, shadow: 'none', bgOn: true, bevel: false }) },
    { id: 'candy', name: 'Candy shop', spec: pal('candy', { font: 'Titan One', face: 'blend', side: 'twotone', outline: 'block', outlineW: 40, depth: 50, dir: 'd', tilt: -3, shadow: 'floor', shadowLen: 50, bgOn: true }) },
    { id: 'vintage', name: 'Vintage sign', spec: pal('vintage', { font: 'Alfa Slab One', face: 'flat', side: 'stripes', outline: 'face', outlineW: 22, depth: 55, dir: 'dr', tilt: 0, arch: 28, shadow: 'none', bgOn: true }) },
    { id: 'longshadow', name: 'Long shadow', spec: pal('mono', { font: 'Anton', face: 'flat', side: 'solid', outline: 'none', depth: 0, tilt: 0, shadow: 'long', shadowLen: 55, bgOn: true, bg: '#F2545B', bevel: false, colors: ['#FFFFFF', '#FFE9D6', '#FFD166', '#B3202A', '#7A0F1C', '#5A0A14'] }) },
    { id: 'matchday', name: 'Match day', spec: pal('sport', { font: 'Anton', face: 'blend', side: 'twotone', outline: 'block', outlineW: 30, depth: 55, dir: 'dr', tilt: 6, rise: 0, shadow: 'hard', shadowLen: 30, bgOn: true }) },
    { id: 'festive', name: 'Festive gold', spec: pal('festive', { font: 'Headbrick', face: 'blend', side: 'solid', outline: 'block', outlineW: 26, depth: 48, dir: 'dl', tilt: 0, arch: 18, shadow: 'none', bgOn: true }) },
    { id: 'mono', name: 'Clean mono', spec: pal('mono', { font: 'Archivo Black', face: 'flat', side: 'solid', outline: 'block', outlineW: 16, depth: 70, dir: 'dr', tilt: 0, shadow: 'none', bevel: false, bgOn: true }) },
    { id: 'sunset', name: 'Sunset fade', spec: pal('sunset', { font: 'Titan One', face: 'blend3', side: 'fade', outline: 'none', depth: 90, dir: 'd', tilt: 0, shadow: 'none' }) },
    { id: 'layers', name: 'Retro layers', spec: pal('ocean', { font: 'Anton', face: 'flat', side: 'layers', outline: 'face', outlineW: 16, depth: 75, dir: 'dl', tilt: 0, shadow: 'none', bgOn: true, bevel: false }) }
  ];

  function pick(rnd, list) { return list[Math.min(list.length - 1, Math.floor(rnd() * list.length))]; }
  function randomise(spec, rnd) {
    var p = pick(rnd, PALS), c = p.colors.slice(), out = { colors: c, bg: p.bg };
    out.font = pick(rnd, FONTS)[0];
    out.dir = pick(rnd, ['dr', 'dr', 'dr', 'd', 'd', 'dl', 'dl', 'ur', 'u']);
    out.side = pick(rnd, ['solid', 'solid', 'solid', 'twotone', 'twotone', 'stripes', 'stripes', 'layers', 'fade']);
    out.face = pick(rnd, ['flat', 'flat', 'blend', 'blend', 'blend', 'blend3', 'split', 'dots', 'dots', 'stripes']);
    out.shadow = pick(rnd, ['none', 'none', 'none', 'hard', 'floor', 'long']);
    out.shadowLen = Math.round(30 + rnd() * 40);
    out.depth = Math.round(out.shadow === 'long' ? 12 + rnd() * 22 : out.side === 'fade' ? 60 + rnd() * 35 : 34 + rnd() * 44);
    out.squeeze = rnd() < 0.3 ? Math.round(20 + rnd() * 40) : 0;
    out.outline = out.side === 'fade' ? pick(rnd, ['none', 'face']) : pick(rnd, ['block', 'block', 'block', 'face', 'none']);
    out.outlineW = Math.round(16 + rnd() * 26);
    out.bevel = rnd() < 0.65;
    out.tilt = pick(rnd, [0, 0, 0, 3, 5, 7, -3, -5]);
    out.arch = rnd() < 0.2 ? pick(rnd, [16, 24, -14]) : 0;
    out.rise = 0;
    out.bgOn = rnd() < 0.6;
    /* keep it readable: the face must stand off its backdrop and its sides, or carry an outline */
    var back = out.bgOn ? p.bg : '#FAF9F6';
    if (out.outline === 'none' && (W.contrast(c[0], back) < 3 || W.contrast(c[0], c[3]) < 1.7 || !out.bgOn)) out.outline = out.side === 'fade' ? 'face' : 'block';
    if (out.face !== 'flat' && W.contrast(c[0], c[1]) < 1.25) out.face = 'flat';
    if (out.face === 'split' && W.contrast(c[0], c[1]) < 1.6) out.face = 'blend';
    return out;
  }

  function controls(spec) {
    var more = !!spec.more, multi = prepLines(spec.text, false).length > 1;
    return [
      { id: 'text', type: 'text', label: 'Words', group: 'Words', rows: 3, max: 160, placeholder: 'BIG SALE', help: 'Press Enter for a new line.' },
      { id: 'font', type: 'font', label: 'Font', group: 'Words', options: FONTS.map(function (f) { return f[0]; }), help: 'Any font works. Heavy letters show the depth best.' },
      { id: 'upper', type: 'toggle', label: 'Capital letters', group: 'Words' },
      { id: 'tilt', type: 'range', label: 'Tilt', group: 'Letters', min: -20, max: 20, step: 1, unit: '°' },
      { id: 'arch', type: 'range', label: 'Arch', group: 'Letters', min: -100, max: 100, step: 2, help: 'Right for an arch, left for a dip.' },
      more && { id: 'rise', type: 'range', label: 'Rise', group: 'Letters', min: -100, max: 100, step: 2, help: 'Slopes the line while the letters stay upright.' },
      more && { id: 'spacing', type: 'range', label: 'Letter spacing', group: 'Letters', min: -6, max: 40, step: 1 },
      more && multi && { id: 'lineGap', type: 'range', label: 'Line gap', group: 'Letters', min: -10, max: 100, step: 2 },
      more && multi && { id: 'fit', type: 'toggle', label: 'Lines the same width', group: 'Letters' },
      { id: 'depth', type: 'range', label: 'Depth', group: 'Look', min: 0, max: 100, step: 1 },
      { id: 'dir', type: 'select', label: 'Depth goes', group: 'Look', options: [['dr', 'Down right'], ['d', 'Down'], ['dl', 'Down left'], ['ur', 'Up right'], ['u', 'Up'], ['ul', 'Up left']] },
      { id: 'side', type: 'select', label: 'Sides', group: 'Look', options: [['solid', 'Solid'], ['twotone', 'Two-tone'], ['stripes', 'Stripes'], ['layers', 'Layers'], ['fade', 'Fade out']] },
      { id: 'face', type: 'select', label: 'Front', group: 'Look', options: [['flat', 'Flat'], ['blend', 'Blend'], ['blend3', 'Three colours'], ['split', 'Split'], ['dots', 'Dots'], ['stripes', 'Stripes']] },
      { id: 'outline', type: 'select', label: 'Outline', group: 'Look', options: [['none', 'None'], ['face', 'Letters'], ['block', 'Whole block']] },
      more && spec.outline !== 'none' && { id: 'outlineW', type: 'range', label: 'Outline thickness', group: 'Look', min: 5, max: 100, step: 1 },
      { id: 'shadow', type: 'select', label: 'Shadow', group: 'Look', options: [['none', 'None'], ['long', 'Long'], ['floor', 'Floor'], ['hard', 'Hard']] },
      spec.shadow !== 'none' && { id: 'shadowLen', type: 'range', label: 'Shadow length', group: 'Look', min: 0, max: 100, step: 1 },
      more && { id: 'squeeze', type: 'range', label: 'Smaller at the back', group: 'Look', min: 0, max: 100, step: 1, help: 'Makes the back of the block a little smaller, like looking down a street.' },
      more && { id: 'bevel', type: 'toggle', label: 'Edge shine', group: 'Look' },
      { id: 'more', type: 'toggle', label: 'More settings', group: 'Look', help: 'Spacing, rise, outline thickness and more.' },
      { id: 'colors', type: 'palette', label: 'Colours', group: 'Colours', help: 'In order: front, second front colour, accent, sides, outline, shadow.',
        options: PALS.map(function (p) { return { id: p.id, name: p.name, colors: p.colors.slice(), bg: p.bg }; }) },
      { id: 'bgOn', type: 'toggle', label: 'Backdrop', group: 'Backdrop' },
      spec.bgOn && { id: 'bg', type: 'color', label: 'Backdrop colour', group: 'Backdrop' }
    ];
  }

  W.define({
    id: 'block3d',
    defaults: DEFAULTS,
    controls: controls,
    presets: PRESETS,
    randomise: randomise,
    render: function (spec, env) {
      /* any family in the font library: the faces above keep their tuned weight, any other is drawn in its boldest */
      var f = W.face(spec.font, FONT_W, DEFAULTS.font, 'heavy');
      return W.font(f.family, f.w).then(function () { return draw(spec, env, f.family, f.w); });
    }
  });
})();

/* JustEdit word art: Sticker letters. Bubble letters with a die-cut edge, for name labels, party invitations, classroom
   displays, planner pages and posts. Reference: docs/WORDART.md.

   Every letter is placed on its own (a small seeded turn, bounce and size change, a slight overlap with its neighbour), then
   the sticker is built from the back: a soft shadow of the whole shape, the die-cut border around the merged silhouette (thick
   round strokes, inside corners softened, counters filled, so it is one sticker), an outline round each letter, the fill, an
   optional pattern, a darker lower edge and a glossy streak near the top. Small stars, hearts, sparkles and dots are built the
   same way and are only ever placed where they do not touch a letter. Our own code and art; nothing is fetched but the fonts. */
(function () {
  'use strict';
  var W = window.LE && window.LE.wordart;
  if (!W) return;
  var clamp = W.clamp, lerp = W.lerp;

  /* ---------- Designed lists ---------- */
  /* [family, weight, extra fattening in ems, how much of the puff it can take before its counters close]: fat, round faces from the library and the originals */
  var FONTS = [['Fredoka', 600, 0.014, 1], ['Titan One', 400, 0, 0.6], ['Baloo 2', 700, 0.01, 1], ['Chewy', 400, 0.004, 0.8], ['Lilita One', 400, 0, 0.65], ['Puffpop', 700, 0.016, 1], ['Blimpwell', 700, 0, 0.4], ['Jollyhop', 400, 0.012, 0.9]];
  /* colours, the outline that suits them, and backdrops they sit well on */
  var PALETTES = [
    { id: 'rainbow', name: 'Rainbow bright', colors: ['#FF4D6D', '#FF9F1C', '#FFD23F', '#3DDC84', '#3A86FF', '#9B5DE5'], outline: '#2B1A4F', bgs: ['#FFF1BF', '#D9F0FF', '#2B1A4F'] },
    { id: 'pastel', name: 'Pastel', colors: ['#FF9EBB', '#FFC998', '#FBE88A', '#A5E3C9', '#9CCBFA', '#C9ADFA'], outline: '#4B3B7C', bgs: ['#FFF6EC', '#EFE6FF', '#E3F6EE'] },
    { id: 'candy', name: 'Candy', colors: ['#FF5FA2', '#B76CFD', '#5CD9E6', '#FFD166', '#FF8A5C'], outline: '#4A1D6E', bgs: ['#FFE0EF', '#E9DDFF', '#3B1E5A'] },
    { id: 'school', name: 'Primary school', colors: ['#E63946', '#FFB703', '#2A9D8F', '#2563EB', '#F77F00'], outline: '#1B1B3A', bgs: ['#FEF3C7', '#DCEEFF', '#E7F5E4'] },
    { id: 'ocean', name: 'Ocean', colors: ['#0EA5E9', '#22D3EE', '#14B8A6', '#3B82F6', '#6366F1'], outline: '#0B2545', bgs: ['#DDF5FA', '#FFF4D6', '#0B2545'] },
    { id: 'sunset', name: 'Sunset', colors: ['#FFC93C', '#FF8E3C', '#FF5D5D', '#E84393', '#8E44AD'], outline: '#3D1438', bgs: ['#FFEEDD', '#FFE1EA', '#2A1438'] },
    { id: 'mono', name: 'Mono', colors: ['#20242F', '#4A5060', '#8A91A3', '#343946'], outline: '#12141B', bgs: ['#F1F2F5', '#FFD23F', '#FFC2D4'] }
  ];
  function paletteOf(id) { for (var i = 0; i < PALETTES.length; i++) if (PALETTES[i].id === id) return PALETTES[i]; return PALETTES[0]; }
  /* any family in the font library: the faces above are tuned, any other is drawn in its boldest cut */
  function fontOf(name) { for (var i = 0; i < FONTS.length; i++) if (FONTS[i][0] === name) return FONTS[i]; var f = W.face(name, null, 'Fredoka', 'heavy'); if (f.family === 'Fredoka') return FONTS[0]; return [f.family, f.w, 0.006, 0.8]; }

  /* ---------- Words: lines, letters ---------- */
  var VIRAMA = /[्্੍્୍்్್്‍]$/;
  var JOINED = /[؀-ۿ܀-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿᠀-᢯]/;   /* scripts whose letters join: kept as whole words */
  var RTL = /[֐-ࣿיִ-﷿ﹰ-﻿]/;
  var MARK = /^[̀-ͯ҃-҉֑-ׇؐ-ًؚ-ٟऀ-ःऺ-ॏ॑-ॗॢॣঁ-ঃ়-ৗਁ-ਃ਼-ੑઁ-ઃ઼-્ଁ-ଃ଼-ୗஂா-்ఀ-ఄా-ౖಁ-ಃ಼-ೖഀ-ഃാ-്ัิ-ฺ็-๎᪰-᫿᷀-᷿‌‍⃐-⃿︀-️︠-︯]/;
  var segmenter = null;
  try { if (typeof Intl !== 'undefined' && Intl.Segmenter) segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' }); } catch (e) { segmenter = null; }
  /* the letters of a string as a person counts them (an accent or a joined pair stays with its letter) */
  function graphemes(s) {
    var raw = [], out = [], i;
    if (segmenter) { try { raw = Array.from(segmenter.segment(s), function (x) { return x.segment; }); } catch (e) { raw = []; } }
    if (!raw.length) raw = Array.from(s);
    for (i = 0; i < raw.length; i++) {
      if (out.length && (MARK.test(raw[i]) || VIRAMA.test(out[out.length - 1]))) out[out.length - 1] += raw[i];
      else out.push(raw[i]);
    }
    return out;
  }
  function wrapWords(words, target) {
    var lines = [], cur = [], len = 0;
    words.forEach(function (w) {
      if (cur.length && len + 1 + w.length > target) { lines.push(cur); cur = []; len = 0; }
      if (cur.length) { cur.push(' '); len++; }
      cur = cur.concat(w); len += w.length;
    });
    if (cur.length) lines.push(cur);
    return lines;
  }
  function linesOf(spec) {
    var t = String(spec.text == null ? '' : spec.text).replace(/\r/g, '');
    if (spec.upper) t = t.toUpperCase();
    var out = [];
    t.split('\n').forEach(function (raw) {
      var s = raw.replace(/\s+/g, ' ').trim();
      if (!s) return;
      var g = graphemes(s);
      if (!spec.wrap || g.length <= 13) { out.push(g); return; }
      var target = Math.max(9, Math.ceil(Math.sqrt(g.length * 3))), words = [], cur = [];
      g.forEach(function (ch) { if (ch === ' ') { if (cur.length) words.push(cur); cur = []; } else cur.push(ch); });
      if (cur.length) words.push(cur);
      var split = [];
      words.forEach(function (w) { while (w.length > target * 1.5) { split.push(w.slice(0, target)); w = w.slice(target); } split.push(w); });
      var first = wrapWords(split, target), best = first;
      /* the same number of lines, as even as they will go */
      for (var tg = Math.max(4, Math.ceil(g.length / first.length)); tg < target; tg++) {
        var tryL = wrapWords(split, tg);
        if (tryL.length <= first.length) { best = tryL; break; }
      }
      best.forEach(function (l) { out.push(l); });
    });
    return out.slice(0, 60);
  }
  function tokens(g) {
    var out = [], buf = '';
    function flush() { if (buf) { out.push({ ch: buf }); buf = ''; } }
    g.forEach(function (ch) {
      if (ch === ' ') { flush(); out.push({ sp: true }); }
      else if (JOINED.test(ch)) buf += ch;
      else { flush(); out.push({ ch: ch }); }
    });
    flush();
    return out;
  }

  /* ---------- Measuring ---------- */
  var mctx = null, mcache = {}, mcount = 0;
  function meas(fam, ch) {
    var key = fam[0] + '|' + fam[1] + '|' + ch, m = mcache[key];
    if (m) return m;
    if (!mctx) mctx = W.canvas(8, 8).getContext('2d');
    mctx.font = W.css(100, fam[0], fam[1]);
    var t = mctx.measureText(ch);
    m = { adv: t.width || 0, l: W.num(t.actualBoundingBoxLeft, 0), r: W.num(t.actualBoundingBoxRight, t.width || 0), a: W.num(t.actualBoundingBoxAscent, 72), d: W.num(t.actualBoundingBoxDescent, 0) };
    if (++mcount > 4000) { mcache = {}; mcount = 0; }
    mcache[key] = m;
    return m;
  }

  /* ---------- Shapes: a letter or a decoration, drawn in its own frame ---------- */
  function decoPath(kind) {
    var p = new Path2D(), i, a;
    if (kind === 'heart') {
      p.moveTo(0, 0.82);
      p.bezierCurveTo(-0.22, 0.6, -0.98, 0.16, -0.98, -0.34);
      p.bezierCurveTo(-0.98, -0.78, -0.36, -0.96, 0, -0.5);
      p.bezierCurveTo(0.36, -0.96, 0.98, -0.78, 0.98, -0.34);
      p.bezierCurveTo(0.98, 0.16, 0.22, 0.6, 0, 0.82);
    } else if (kind === 'sparkle') {
      p.moveTo(0, -1);
      p.quadraticCurveTo(0.2, -0.2, 1, 0); p.quadraticCurveTo(0.2, 0.2, 0, 1);
      p.quadraticCurveTo(-0.2, 0.2, -1, 0); p.quadraticCurveTo(-0.2, -0.2, 0, -1);
    } else if (kind === 'dot') {
      p.arc(0, 0, 0.62, 0, Math.PI * 2);
    } else {
      for (i = 0; i < 10; i++) { a = -Math.PI / 2 + i * Math.PI / 5; var r = i % 2 ? 0.44 : 0.92; if (i) p.lineTo(Math.cos(a) * r, Math.sin(a) * r); else p.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    }
    p.closePath();
    return p;
  }
  var paths = {};
  function pathOf(kind) { return paths[kind] || (paths[kind] = decoPath(kind)); }

  function frame(c, it, k, ox, oy) {
    var s = it.d ? k * it.size : k, cs = Math.cos(it.rot) * s, sn = Math.sin(it.rot) * s;
    c.setTransform(cs, sn, -sn, cs, ox + it.x * k, oy + it.y * k);
  }
  /* the shape, grown by `grow` units all round (round joins), in the context's fill and stroke colour */
  function shape(c, it, k, ox, oy, grow) {
    frame(c, it, k, ox, oy);
    c.lineJoin = 'round'; c.lineCap = 'round';
    if (it.d) {
      c.fill(it.path);
      if (grow > 0) { c.lineWidth = 2 * grow / it.size; c.stroke(it.path); }
    } else {
      c.font = it.font; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
      c.fillText(it.ch, it.lx, it.ly);
      if (grow > 0) { c.lineWidth = 2 * grow; c.strokeText(it.ch, it.lx, it.ly); }
    }
  }
  /* the box of an item grown by `grow`, in layout units */
  function aabb(it, grow) {
    var cs = Math.cos(it.rot), sn = Math.sin(it.rot), xs = [it.bx0, it.bx1, it.bx1, it.bx0], ys = [it.by0, it.by0, it.by1, it.by1];
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (var i = 0; i < 4; i++) {
      var x = it.x + xs[i] * cs - ys[i] * sn, y = it.y + xs[i] * sn + ys[i] * cs;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return { x0: x0 - grow, y0: y0 - grow, x1: x1 + grow, y1: y1 + grow };
  }
  function union(a, b) { return a ? { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) } : b; }

  /* ---------- Small raster tools ---------- */
  /* which clear pixels can be reached from the edge: 1 = outside. A is alpha, 0..255. */
  function floodOutside(A, w, h) {
    var mark = new Uint8Array(w * h), stack = [], x, y, p;
    function seed(q) { if (!mark[q] && A[q] < 128) stack.push(q); }
    for (x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
    for (y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
    while (stack.length) {
      p = stack.pop();
      if (mark[p]) continue;
      y = (p / w) | 0;
      var row = y * w, a = p - row, b = a;
      while (a > 0 && !mark[row + a - 1] && A[row + a - 1] < 128) a--;
      while (b < w - 1 && !mark[row + b + 1] && A[row + b + 1] < 128) b++;
      for (x = a; x <= b; x++) mark[row + x] = 1;
      for (var dy = -1; dy <= 1; dy += 2) {
        var yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        var r2 = yy * w, run = false;
        for (x = a; x <= b; x++) {
          var q = r2 + x;
          if (!mark[q] && A[q] < 128) { if (!run) { stack.push(q); run = true; } } else run = false;
        }
      }
    }
    return mark;
  }
  function reset(c, w, h) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    c.shadowColor = 'rgba(0,0,0,0)'; c.shadowBlur = 0; c.shadowOffsetX = 0; c.shadowOffsetY = 0;
    c.clearRect(0, 0, w + 2, h + 2);
  }
  /* The die-cut shape of some items on canvas `a` (size w x h used): every item grown by growOf(it), counters filled, inside
     corners softened by `sigma` pixels (a blurred copy, cut back to a hard edge, joined to the sharp one), in colour `col`. */
  function buildSil(a, b, items, k, ox, oy, w, h, growOf, col, sigma) {
    var c = a.getContext('2d'), i, p, n = w * h;
    reset(c, w, h);
    c.fillStyle = c.strokeStyle = '#000';
    for (i = 0; i < items.length; i++) shape(c, items[i], k, ox, oy, growOf(items[i]));
    c.setTransform(1, 0, 0, 1, 0, 0);
    var id = c.getImageData(0, 0, w, h), d = id.data, A = new Uint8Array(n);
    for (p = 0; p < n; p++) A[p] = d[p * 4 + 3];
    if (sigma > 0.7 && b) {
      var bc = b.getContext('2d'), far = w + 60;
      reset(bc, w, h);
      bc.shadowColor = '#000'; bc.shadowBlur = sigma * 2; bc.shadowOffsetX = far; bc.shadowOffsetY = 0;
      bc.drawImage(a, 0, 0, w, h, -far, 0, w, h);
      bc.shadowColor = 'rgba(0,0,0,0)';
      var g = bc.getImageData(0, 0, w, h).data, gain = Math.max(1.5, sigma * 2.5 / 1.3), v;
      for (p = 0; p < n; p++) {
        v = (g[p * 4 + 3] - 134) * gain + 128;
        if (v > A[p]) A[p] = v > 255 ? 255 : v;
      }
    }
    var mark = floodOutside(A, w, h), holes = [];
    for (p = 0; p < n; p++) if (!mark[p] && A[p] < 128) holes.push(p);
    for (i = 0; i < holes.length; i++) {
      p = holes[i];
      var py = (p / w) | 0, px = p - py * w;
      A[p] = 255;
      if (px > 1 && px < w - 2 && py > 1 && py < h - 2 && (A[p - 1] < 255 || A[p + 1] < 255 || A[p - w] < 255 || A[p + w] < 255)) {
        for (var yy = -2; yy <= 2; yy++) for (var xx = -2; xx <= 2; xx++) { var q = p + yy * w + xx; if (!mark[q] && A[q] >= 128) A[q] = 255; }
      }
    }
    var rgb = W.rgb(col);
    for (p = 0; p < n; p++) { var o = p * 4; d[o] = rgb[0]; d[o + 1] = rgb[1]; d[o + 2] = rgb[2]; d[o + 3] = A[p]; }
    c.putImageData(id, 0, 0);
  }
  /* only the shadow of a picture (the picture itself is drawn off the canvas) */
  function shadowOnly(c, img, sw, sh, dx, dy, blur, offX, offY, color) {
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    var far = c.canvas.width + sw + 80;
    c.shadowColor = color; c.shadowBlur = blur; c.shadowOffsetX = offX + far; c.shadowOffsetY = offY;
    c.drawImage(img, 0, 0, sw, sh, dx - far, dy, sw, sh);
    c.restore();
  }
  /* a small alpha picture of items in layout units: { A, w, h, m, x0, y0 } (pixel px is unit (px + 0.5) / m + x0) */
  var lowCv = null;
  function lowMask(items, growOf, box, maxPx) {
    var bw = box.x1 - box.x0, bh = box.y1 - box.y0, m = maxPx / Math.max(bw, bh, 1);
    var w = Math.max(4, Math.ceil(bw * m)), h = Math.max(4, Math.ceil(bh * m));
    if (!lowCv) lowCv = W.canvas(8, 8);
    lowCv.width = w; lowCv.height = h;
    var c = lowCv.getContext('2d', { willReadFrequently: true });
    c.fillStyle = c.strokeStyle = '#000';
    for (var i = 0; i < items.length; i++) shape(c, items[i], m, -box.x0 * m, -box.y0 * m, growOf(items[i]));
    c.setTransform(1, 0, 0, 1, 0, 0);
    var d = c.getImageData(0, 0, w, h).data, A = new Uint8Array(w * h);
    for (var p = 0; p < w * h; p++) A[p] = d[p * 4 + 3];
    return { A: A, w: w, h: h, m: m, x0: box.x0, y0: box.y0 };
  }
  /* distance, in pixels, from every pixel to the nearest inked one: an exact transform, one pass down the columns and one
     along the rows, each keeping the lower edge of a row of parabolas */
  function distances(A, w, h) {
    var n = Math.max(w, h), INF = 1e12, D = new Float32Array(w * h);
    var f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1), x, y;
    function pass(len) {
      var k = 0, q, r, s2;
      v[0] = 0; z[0] = -INF; z[1] = INF;
      for (q = 1; q < len; q++) {
        for (;;) {
          r = v[k];
          s2 = ((f[q] + q * q) - (f[r] + r * r)) / (2 * q - 2 * r);
          if (s2 <= z[k] && k > 0) k--; else break;
        }
        k++; v[k] = q; z[k] = s2; z[k + 1] = INF;
      }
      k = 0;
      for (q = 0; q < len; q++) { while (z[k + 1] < q) k++; r = v[k]; d[q] = (q - r) * (q - r) + f[r]; }
    }
    for (x = 0; x < w; x++) {
      for (y = 0; y < h; y++) f[y] = A[y * w + x] > 110 ? 0 : INF;
      pass(h);
      for (y = 0; y < h; y++) D[y * w + x] = d[y];
    }
    for (y = 0; y < h; y++) {
      for (x = 0; x < w; x++) f[x] = D[y * w + x];
      pass(w);
      for (x = 0; x < w; x++) D[y * w + x] = Math.sqrt(d[x]);
    }
    return D;
  }
  /* the outlines of an alpha picture as closed loops of [x, y] in pixel positions (marching squares, edges found by blending) */
  function contours(A, w, h) {
    var T = 128, links = new Map(), x, y;
    function add(a, b) { var l = links.get(a); if (l) l.push(b); else links.set(a, [b]); }
    function link(a, b) { add(a, b); add(b, a); }
    for (y = 0; y < h - 1; y++) for (x = 0; x < w - 1; x++) {
      var p = y * w + x, idx = (A[p] >= T ? 8 : 0) | (A[p + 1] >= T ? 4 : 0) | (A[p + w + 1] >= T ? 2 : 0) | (A[p + w] >= T ? 1 : 0);
      if (idx === 0 || idx === 15) continue;
      var top = 2 * p, bottom = 2 * (p + w), left = 2 * p + 1, right = 2 * (p + 1) + 1;
      switch (idx) {
        case 1: case 14: link(left, bottom); break;
        case 2: case 13: link(bottom, right); break;
        case 3: case 12: link(left, right); break;
        case 4: case 11: link(top, right); break;
        case 6: case 9: link(top, bottom); break;
        case 7: case 8: link(top, left); break;
        case 5: link(top, left); link(bottom, right); break;
        default: link(top, right); link(left, bottom);
      }
    }
    function point(key) {
      var q = key >> 1, qy = (q / w) | 0, qx = q - qy * w, v0 = A[q], v1, f;
      if (key & 1) { v1 = A[q + w]; f = v1 === v0 ? 0.5 : (T - v0) / (v1 - v0); return [qx, qy + clamp(f, 0, 1)]; }
      v1 = A[q + 1]; f = v1 === v0 ? 0.5 : (T - v0) / (v1 - v0);
      return [qx + clamp(f, 0, 1), qy];
    }
    var seen = new Set(), loops = [];
    links.forEach(function (_, start) {
      if (seen.has(start)) return;
      var loop = [], prev = -1, cur = start, guard = 0;
      while (cur != null && !seen.has(cur) && guard++ < 400000) {
        seen.add(cur); loop.push(point(cur));
        var l = links.get(cur) || [], next = null;
        for (var i = 0; i < l.length; i++) if (l[i] !== prev && !seen.has(l[i])) { next = l[i]; break; }
        prev = cur; cur = next;
      }
      if (loop.length > 8) loops.push(loop);
    });
    return loops;
  }
  function smoothLoop(loop, passes) {
    var n = loop.length, a = loop, b, i;
    for (var s = 0; s < passes; s++) {
      b = new Array(n);
      for (i = 0; i < n; i++) { var p = a[(i + n - 1) % n], q = a[i], r = a[(i + 1) % n]; b[i] = [(p[0] + 2 * q[0] + r[0]) / 4, (p[1] + 2 * q[1] + r[1]) / 4]; }
      a = b;
    }
    return a;
  }

  /* The outline of items grown by growOf(it), as smooth closed loops in layout units: counters filled, and gaps and inside
     corners narrower than about twice closeR filled in (grow, then shrink back), the way a die cutter rounds them. */
  function closedLoops(items, growOf, box, closeR, maxPx, passes) {
    var lm = lowMask(items, growOf, box, maxPx), w = lm.w, h = lm.h, A = lm.A, n = w * h, p, c = closeR * lm.m;
    if (c > 0.8) {
      var D1 = distances(A, w, h), inv = new Uint8Array(n);
      for (p = 0; p < n; p++) inv[p] = D1[p] <= c ? 0 : 255;
      var D2 = distances(inv, w, h), v;
      for (p = 0; p < n; p++) { v = 128 + (D2[p] - c - 0.4) * 128; if (v > A[p]) A[p] = v > 255 ? 255 : v; }
    }
    var mk = floodOutside(A, w, h);
    for (p = 0; p < n; p++) if (!mk[p] && A[p] < 128) A[p] = 255;
    return contours(A, w, h).map(function (loop) {
      return smoothLoop(loop, passes).map(function (q) { return [(q[0] + 0.5) / lm.m + lm.x0, (q[1] + 0.5) / lm.m + lm.y0]; });
    });
  }
  function grown(b, g) { return { x0: b.x0 - g, y0: b.y0 - g, x1: b.x1 + g, y1: b.y1 + g }; }
  function tracePath(c, loops) {
    c.beginPath();
    loops.forEach(function (loop) {
      var n = loop.length, i;
      c.moveTo((loop[n - 1][0] + loop[0][0]) / 2, (loop[n - 1][1] + loop[0][1]) / 2);
      for (i = 0; i < n; i++) { var q = loop[i], r = loop[(i + 1) % n]; c.quadraticCurveTo(q[0], q[1], (q[0] + r[0]) / 2, (q[1] + r[1]) / 2); }
      c.closePath();
    });
  }

  /* ---------- Layout, in units where the plain letter size is 100 ---------- */
  var lastKey = '', lastLayout = null;
  var LAYOUT_KEYS = ['text', 'seed', 'upper', 'wrap', 'font', 'puff', 'play', 'overlap', 'fit', 'gap', 'mode', 'border', 'outline', 'decor', 'decorKind', 'cut'];
  function layout(spec) {
    var key = LAYOUT_KEYS.map(function (k) { return String(spec[k]); }).join('\u0001');
    if (key === lastKey && lastLayout) return lastLayout;
    var fam = fontOf(spec.font), rnd = W.rng((spec.seed | 0) * 7919 + 13);
    var ov = spec.overlap / 100, play = spec.play / 100, each = spec.mode === 'each';
    var puffF = spec.puff / 100 * 0.05 * (fam[3] || 1) + (fam[2] || 0);
    var capH = clamp(meas(fam, 'H').a / 100, 0.45, 0.95);
    var spF = Math.max(0.26, meas(fam, ' ').adv / 100 * 0.85);
    var tf = lerp(0.085, -0.15, ov) + 2 * puffF * 0.85;
    var lines = linesOf(spec).map(function (g) { return { tok: tokens(g), rtl: RTL.test(g.join('')) }; }).filter(function (l) { return l.tok.some(function (t) { return !t.sp; }); });
    /* width of a line at size s is s * a + b */
    function ab(line, c) {
      var a = 0, b = 0, t = line.tok;
      for (var j = 0; j < t.length; j++) {
        if (t[j].sp) { a += spF; continue; }
        a += meas(fam, t[j].ch).adv / 100;
        if (j < t.length - 1 && !t[j + 1].sp) { a += tf; b += c; }
      }
      line.a = Math.max(0.05, a); line.b = b;
    }
    function sizes(c) {
      lines.forEach(function (l) { ab(l, c); l.s = 100; });
      if (spec.fit === 'fill' && lines.length > 1) {
        var target = 0;
        lines.forEach(function (l) { target = Math.max(target, 100 * l.a + l.b); });
        lines.forEach(function (l) { l.s = clamp((target - l.b) / l.a, 100, 250); });
      }
      var lo = 1e9, hi = 0;
      lines.forEach(function (l) { lo = Math.min(lo, l.s); hi = Math.max(hi, l.s); });
      return lines.length ? Math.sqrt(lo * hi) : 100;
    }
    var R = sizes(0);
    var outlineU = spec.outline / 100 * 0.075 * R, borderU = spec.border / 100 * 0.17 * R;
    var cEach = each ? borderU * 0.95 + outlineU * 0.6 : 0;
    R = sizes(cEach);
    outlineU = spec.outline / 100 * 0.075 * R; borderU = spec.border / 100 * 0.17 * R;

    var items = [], li = 0, wi = 0, base = 0, dir = rnd() < 0.5 ? 1 : -1;
    lines.forEach(function (l, n) {
      var s = l.s, width = s * l.a + l.b, t = l.rtl ? l.tok.slice().reverse() : l.tok;
      if (n > 0) {
        var prev = lines[n - 1];
        base += prev.s * 0.1 + s * capH + lerp(-0.08, 0.6, spec.gap / 100) * R + 2 * puffF * s + 2 * outlineU + (each ? borderU * 1.2 : 0);
      }
      var x = -width / 2;
      for (var j = 0; j < t.length; j++) {
        if (t[j].sp) { x += s * spF; wi++; continue; }
        var m = meas(fam, t[j].ch), adv = m.adv * s / 100;
        var turn = play * 0.2 * (0.35 + 0.65 * rnd()) * dir;
        if (rnd() < 0.78) dir = -dir;
        var bounce = (rnd() - 0.5) * 2 * play * 0.085 * s, scl = 1 + (rnd() - 0.5) * 2 * play * 0.075;
        if (t[j].ch.length > 3 && JOINED.test(t[j].ch)) { turn *= 0.35; scl = 1; }
        var size = s * scl, f = size / 100;
        var it = { ch: t[j].ch, x: x + adv / 2, y: base - capH * s / 2 + bounce, rot: turn, size: size, font: W.css(size, fam[0], fam[1]), puff: puffF * size, li: li++, wi: wi, n: items.length };
        it.lx = -m.adv * f / 2; it.ly = capH * size / 2;
        it.bx0 = it.lx - m.l * f; it.bx1 = it.lx + m.r * f; it.by0 = it.ly - m.a * f; it.by1 = it.ly + m.d * f;
        items.push(it);
        x += adv;
        if (j < t.length - 1 && !t[j + 1].sp) x += s * tf + cEach;
      }
      wi++;
    });

    var inkBox = null, box = null;
    items.forEach(function (it) { inkBox = union(inkBox, aabb(it, it.puff + outlineU)); box = union(box, aabb(it, it.puff + outlineU + borderU)); });
    var decos = [];
    if (items.length && spec.decor !== 'none') decos = placeDecos(spec, items, inkBox, R, outlineU, borderU, rnd);
    decos.forEach(function (d) { box = union(box, aabb(d, d.puff + outlineU + borderU)); });
    var all = decos.concat(items), dieLoops = null, cutLoops = null, cutGap = 0.075 * R;
    if (items.length && !each && borderU > 0) {
      var dieR = borderU * 0.6 + 0.04 * R;
      dieLoops = closedLoops(all, function (it) { return it.puff + outlineU + borderU; }, grown(box, dieR + 0.04 * R), dieR, 800, 5);
    }
    if (items.length && spec.cut) {
      var cutR = 0.34 * R;
      cutLoops = closedLoops(all, function (it) { return it.puff + outlineU + borderU + cutGap; }, grown(box, cutGap + cutR + 0.04 * R), cutR, 420, 10);
      box = grown(box, cutGap * 1.3);
    }
    lastKey = key;
    lastLayout = { items: items, decos: decos, box: box, R: R, outlineU: outlineU, borderU: borderU, dieLoops: dieLoops, cutLoops: cutLoops };
    return lastLayout;
  }

  /* Small stars, hearts, sparkles and dots round the word: only where they clear every letter, close enough to belong,
     and spread out (each new one goes where it is furthest from the others). */
  function placeDecos(spec, items, inkBox, R, outlineU, borderU, rnd) {
    var many = spec.decor === 'many', ext = 0.5 * R + borderU;
    var region = { x0: inkBox.x0 - ext, y0: inkBox.y0 - ext, x1: inkBox.x1 + ext, y1: inkBox.y1 + ext };
    var lm = lowMask(items, function (it) { return it.puff + outlineU; }, region, 200), D = distances(lm.A, lm.w, lm.h);
    var kinds = spec.decorKind === 'mix' ? ['star', 'heart', 'sparkle', 'dot'] : [spec.decorKind === 'hearts' ? 'heart' : spec.decorKind === 'sparkles' ? 'sparkle' : spec.decorKind === 'dots' ? 'dot' : 'star'];
    var peri = 2 * ((inkBox.x1 - inkBox.x0) + (inkBox.y1 - inkBox.y0));
    var count = many ? clamp(Math.round(peri / (1.5 * R)), 6, 14) : clamp(Math.round(peri / (3.4 * R)), 3, 6);
    var cands = [], i, j;
    for (i = 0; i < 1400; i++) {
      var x = lerp(region.x0, region.x1, rnd()), y = lerp(region.y0, region.y1, rnd());
      var big = rnd(), r = R * (many ? lerp(0.075, 0.2, big * big) : lerp(0.12, 0.215, big));
      var px = Math.floor((x - lm.x0) * lm.m), py = Math.floor((y - lm.y0) * lm.m);
      if (px < 0 || py < 0 || px >= lm.w || py >= lm.h) continue;
      var dist = D[py * lm.w + px] / lm.m, need = r * 1.12 + outlineU + 0.035 * R;
      if (dist < need || dist > need + borderU * 0.5 + 0.07 * R) continue;
      /* how far it would stick out of the block of words: the further, the less welcome */
      var out = Math.max(0, inkBox.x0 - (x - r), (x + r) - inkBox.x1, inkBox.y0 - (y - r), (y + r) - inkBox.y1);
      cands.push({ x: x, y: y, r: r, j: rnd(), out: out });
    }
    var chosen = [];
    while (chosen.length < count && cands.length) {
      var best = -1, bestScore = -1e9;
      for (i = 0; i < cands.length; i++) {
        var c = cands[i], score = 1e6;
        for (j = 0; j < chosen.length; j++) {
          var d = Math.sqrt((c.x - chosen[j].x) * (c.x - chosen[j].x) + (c.y - chosen[j].y) * (c.y - chosen[j].y)) - c.r - chosen[j].r;
          if (d < score) score = d;
        }
        if (chosen.length && score < borderU + 2 * outlineU + 0.16 * R) continue;
        score = (chosen.length ? Math.min(score, 2.5 * R) : 0) + c.j * 0.3 * R - c.out * 1.6;
        if (score > bestScore) { bestScore = score; best = i; }
      }
      if (best < 0) break;
      chosen.push(cands[best]);
      cands.splice(best, 1);
    }
    return chosen.map(function (c, n) {
      var kind = kinds[(n + (spec.seed | 0)) % kinds.length];
      var it = { d: kind, path: pathOf(kind), x: c.x, y: c.y, size: c.r, rot: (c.j - 0.5) * (kind === 'heart' ? 0.7 : kind === 'sparkle' ? 0.5 : 0.9), puff: kind === 'dot' ? 0 : c.r * (kind === 'sparkle' ? 0.16 : 0.12), di: n, n: n };
      it.bx0 = it.by0 = -c.r * 1.02; it.bx1 = it.by1 = c.r * 1.02;
      return it;
    });
  }

  /* ---------- Painting one letter or decoration ---------- */
  var DIRS = [[1, 0], [0.707, 0.707], [0, 1], [-0.707, 0.707], [-1, 0], [-0.707, -0.707], [0, -1], [0.707, -0.707]];
  function drawPattern(T, it, st, k, fx, fy, fill) {
    var kind = st.pattern;
    if (kind === 'none' || it.d) return;
    var u = st.R, hw = Math.max(it.bx1 - it.bx0, it.by1 - it.by0) * 0.75 + it.puff, i, j, x, y;
    frame(T, it, k, fx, fy);
    T.globalAlpha = 1;
    var cx = (it.bx0 + it.bx1) / 2, cy = (it.by0 + it.by1) / 2;
    if (kind === 'dots') {
      var step = u * 0.2, rad = u * 0.052;
      T.fillStyle = 'rgba(255,255,255,0.42)';
      T.beginPath();
      for (j = -Math.ceil(hw / step); j <= Math.ceil(hw / step); j++) for (i = -Math.ceil(hw / step) - 1; i <= Math.ceil(hw / step); i++) {
        x = cx + (i + (j & 1 ? 0.5 : 0)) * step; y = cy + j * step * 0.87;
        T.moveTo(x + rad, y); T.arc(x, y, rad, 0, Math.PI * 2);
      }
      T.fill();
    } else if (kind === 'stripes') {
      var per = u * 0.2;
      T.translate(cx, cy); T.rotate(-0.62);
      T.fillStyle = 'rgba(255,255,255,0.34)';
      for (i = -Math.ceil(hw * 1.5 / per); i <= Math.ceil(hw * 1.5 / per); i++) T.fillRect(i * per, -hw * 1.6, per * 0.44, hw * 3.2);
    } else if (kind === 'checks') {
      var sq = u * 0.15, n = Math.ceil(hw / sq);
      T.fillStyle = 'rgba(255,255,255,0.3)';
      for (j = -n; j <= n; j++) for (i = -n; i <= n; i++) if ((i + j) & 1) T.fillRect(cx + i * sq, cy + j * sq, sq, sq);
    } else if (kind === 'confetti') {
      var r = W.rng(st.seed * 131 + it.n * 977 + 5), pal = st.pal, area = (it.bx1 - it.bx0 + 2 * it.puff) * (it.by1 - it.by0 + 2 * it.puff), pieces = clamp(Math.round(area / (u * u * 0.014)), 6, 160);
      for (i = 0; i < pieces; i++) {
        x = lerp(it.bx0 - it.puff, it.bx1 + it.puff, r()); y = lerp(it.by0 - it.puff, it.by1 + it.puff, r());
        var col = r() < 0.3 ? '#FFFFFF' : pal[Math.floor(r() * pal.length) % pal.length];
        if (W.contrast(col, fill) < 1.25) col = '#FFFFFF';
        T.fillStyle = col;
        T.save(); T.translate(x, y); T.rotate(r() * Math.PI);
        if (r() < 0.45) { T.beginPath(); T.arc(0, 0, u * 0.026, 0, Math.PI * 2); T.fill(); }
        else T.fillRect(-u * 0.04, -u * 0.016, u * 0.08, u * 0.032);
        T.restore();
      }
    }
    T.setTransform(1, 0, 0, 1, 0, 0);
  }
  function paint(main, it, st, k, ox, oy, sc, col) {
    var b = aabb(it, it.puff), tx = Math.floor(ox + b.x0 * k) - 3, ty = Math.floor(oy + b.y0 * k) - 3;
    var tw = Math.min(sc.w, Math.ceil((b.x1 - b.x0) * k) + 6), th = Math.min(sc.h, Math.ceil((b.y1 - b.y0) * k) + 6);
    var S = sc.S, T = sc.T, U = sc.U, fx = ox - tx, fy = oy - ty, g, i;
    var unit = (it.d ? Math.max(it.size * 2.2, st.R * 0.5) : it.size) * k, shine = st.shine;
    /* S: the shape */
    reset(S, tw, th); S.fillStyle = S.strokeStyle = '#000';
    shape(S, it, k, fx, fy, it.puff);
    S.setTransform(1, 0, 0, 1, 0, 0);
    /* T: its colour */
    reset(T, tw, th);
    T.drawImage(S.canvas, 0, 0, tw, th, 0, 0, tw, th);
    T.globalCompositeOperation = 'source-in';
    if (col.b) { g = T.createLinearGradient(0, th * 0.12, 0, th * 0.88); g.addColorStop(0, col.a); g.addColorStop(1, col.b); T.fillStyle = g; } else T.fillStyle = col.a;
    T.fillRect(0, 0, tw, th);
    T.globalCompositeOperation = 'source-atop';
    drawPattern(T, it, st, k, fx, fy, col.a);
    /* a little roundness: lighter at the top, deeper at the foot */
    if (shine > 0) {
      g = T.createLinearGradient(0, 0, 0, th);
      g.addColorStop(0, 'rgba(255,255,255,' + (0.2 * shine) + ')'); g.addColorStop(0.5, 'rgba(255,255,255,0)');
      g.addColorStop(0.55, W.alpha(col.deep, 0)); g.addColorStop(1, W.alpha(col.deep, 0.2 * shine));
      T.globalAlpha = 1; T.fillStyle = g; T.fillRect(0, 0, tw, th);
      /* the darker lower edge */
      var sd = unit * 0.05;
      reset(U, tw, th);
      U.drawImage(S.canvas, 0, 0, tw, th, 0, 0, tw, th);
      U.globalCompositeOperation = 'destination-out';
      U.drawImage(S.canvas, 0, 0, tw, th, -sd * 0.32, -sd, tw, th);
      U.globalCompositeOperation = 'source-in'; U.fillStyle = col.deep; U.fillRect(0, 0, tw, th);
      T.globalAlpha = 0.12 + 0.26 * shine;
      T.drawImage(U.canvas, 0, 0, tw, th, 0, 0, tw, th);
      /* the glossy streak: a band a little inside the top and left edges, fading out lower down */
      var e = unit * 0.042 + 0.8, t = unit * (0.034 + 0.03 * shine);
      reset(U, tw, th);
      U.drawImage(S.canvas, 0, 0, tw, th, 0, 0, tw, th);
      U.globalCompositeOperation = 'destination-in';
      for (i = 0; i < 8; i++) U.drawImage(S.canvas, 0, 0, tw, th, DIRS[i][0] * e, DIRS[i][1] * e, tw, th);
      U.globalCompositeOperation = 'destination-out';
      U.drawImage(S.canvas, 0, 0, tw, th, (e + t) * 0.34, (e + t) * 0.94, tw, th);
      U.globalCompositeOperation = 'destination-in';
      g = U.createLinearGradient(0, 0, 0, th);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.34, 'rgba(0,0,0,1)'); g.addColorStop(0.64, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      U.fillStyle = g; U.fillRect(0, 0, tw, th);
      U.globalCompositeOperation = 'source-in'; U.fillStyle = '#FFFFFF'; U.fillRect(0, 0, tw, th);
      T.globalAlpha = clamp(0.3 + 0.62 * shine, 0, 0.95);
      T.drawImage(U.canvas, 0, 0, tw, th, 0, 0, tw, th);
    }
    T.globalAlpha = 1;
    main.setTransform(1, 0, 0, 1, 0, 0);
    main.drawImage(T.canvas, 0, 0, tw, th, tx, ty, tw, th);
  }

  /* ---------- Colours ---------- */
  var DEEP = '#170F30';
  function colourOf(it, spec, pal) {
    var n = pal.length, a, b = null;
    if (it.d) a = n > 1 ? pal[1 + (it.di + (spec.fillMode === 'blend' ? 1 : 0)) % (n - 1)] : pal[0];
    else if (spec.fillMode === 'letter') a = pal[it.li % n];
    else if (spec.fillMode === 'word') a = pal[it.wi % n];
    else if (spec.fillMode === 'blend') { a = pal[0]; b = pal[1 % n]; }
    else a = pal[0];
    var low = b || a;
    return { a: a, b: b, deep: W.mix(low, DEEP, 0.62), line: spec.outlineStyle === 'shade' ? W.mix(low, DEEP, 0.66) : spec.outlineCol };
  }

  /* ---------- The picture ---------- */
  /* Scratch canvases, kept between frames: three small ones the size of the biggest letter (shape, colour, work), two
     more for a letter's own border, and two the size of the picture for the one-piece border. The border ones are read
     back pixel by pixel, so they are kept in memory rather than on the graphics card. */
  var tileSet = null, layerSet = null;
  function readable(w, h) { var cv = W.canvas(w, h); cv.getContext('2d', { willReadFrequently: true }); return cv; }
  function tilesFor(w, h) {
    if (!tileSet || tileSet.w < w || tileSet.h < h || tileSet.w > w * 1.6 + 64 || tileSet.h > h * 1.6 + 64) {
      w = Math.min(W.MAX_SIDE, w); h = Math.min(W.MAX_SIDE, h);
      tileSet = { w: w, h: h, a: readable(w, h), b: readable(w, h), S: W.canvas(w, h).getContext('2d'), T: W.canvas(w, h).getContext('2d'), U: W.canvas(w, h).getContext('2d') };
    }
    return tileSet;
  }
  function layerFor(w, h) {
    if (!layerSet || layerSet.w !== w || layerSet.h !== h) { layerSet = { w: w, h: h, cv: W.canvas(w, h) }; layerSet.c = layerSet.cv.getContext('2d'); }
    return layerSet;
  }
  function draw(spec, env) {
    var L = layout(spec), size = env.size, R = L.R, each = spec.mode === 'each';
    var pal = spec.colors && spec.colors.length ? spec.colors : PALETTES[0].colors;
    if (!L.items.length) {
      var blank = W.canvas(size, Math.round(size * 0.5));
      if (spec.bgOn) { var bx = blank.getContext('2d'); bx.fillStyle = spec.bg; bx.fillRect(0, 0, blank.width, blank.height); }
      return blank;
    }
    var sh = spec.shadow / 100, shBlur = R * 0.13 * sh, shOff = R * 0.065 * sh;
    var pad = 0.03 * R + (sh > 0 ? shBlur * 1.25 + shOff : 0) + (spec.bgOn ? 0.3 * R : 0);
    var x0 = L.box.x0 - pad, y0 = L.box.y0 - pad, bw = L.box.x1 - L.box.x0 + 2 * pad, bh = L.box.y1 - L.box.y0 + 2 * pad;
    var k = size / Math.max(bw, bh), w = Math.max(1, Math.round(bw * k)), h = Math.max(1, Math.round(bh * k)), ox = -x0 * k, oy = -y0 * k;
    var cv = W.canvas(w, h), c = cv.getContext('2d');
    if (spec.bgOn) { c.fillStyle = spec.bg; c.fillRect(0, 0, w, h); }
    var all = L.decos.concat(L.items), outU = L.outlineU, borU = L.borderU;
    var st = { pattern: spec.pattern, shine: spec.shine / 100, R: R, seed: spec.seed | 0, pal: pal };
    var shadowCol = 'rgba(24,16,48,' + (0.16 + 0.3 * sh) + ')';
    function grow(it) { return it.puff + outU + borU; }
    function cutLine() {
      if (!L.cutLoops) return;
      c.save();
      c.setTransform(k, 0, 0, k, ox, oy);
      c.lineWidth = Math.max(1.2 / k, R * 0.011); c.lineJoin = 'round'; c.lineCap = 'butt';
      c.setLineDash([R * 0.075, R * 0.05]);
      c.strokeStyle = spec.bgOn && W.lum(spec.bg) < 0.2 ? 'rgba(255,255,255,0.75)' : '#8A90A0';
      tracePath(c, L.cutLoops); c.stroke();
      c.restore();
    }
    /* scratch canvases: the biggest single item, or the whole picture for the one-piece border */
    var mw = 8, mh = 8;
    all.forEach(function (it) { var b = aabb(it, grow(it)); mw = Math.max(mw, Math.ceil((b.x1 - b.x0) * k) + 12); mh = Math.max(mh, Math.ceil((b.y1 - b.y0) * k) + 12); });
    var sc = tilesFor(mw, mh), ly = each ? null : layerFor(w, h);
    var sigma = env.fast ? 0 : (borU + outU) * k * 0.3;
    function face(it) {
      var col = colourOf(it, spec, pal);
      if (outU > 0) { c.fillStyle = c.strokeStyle = col.line; shape(c, it, k, ox, oy, it.puff + outU); c.setTransform(1, 0, 0, 1, 0, 0); }
      paint(c, it, st, k, ox, oy, sc, col);
    }
    if (!each) {
      /* one sticker: every shape grown by the border, plus the die-cut outline that fills counters and tight corners */
      var lc = ly.c;
      reset(lc, w, h);
      lc.fillStyle = lc.strokeStyle = spec.borderCol;
      all.forEach(function (it) { shape(lc, it, k, ox, oy, borU > 0 ? grow(it) : it.puff + outU); });
      if (L.dieLoops) { lc.setTransform(k, 0, 0, k, ox, oy); tracePath(lc, L.dieLoops); lc.fill(); }
      lc.setTransform(1, 0, 0, 1, 0, 0);
      if (sh > 0) shadowOnly(c, ly.cv, w, h, 0, 0, shBlur * k, 0, shOff * k, shadowCol);
      cutLine();
      if (borU > 0) c.drawImage(ly.cv, 0, 0, w, h, 0, 0, w, h);
      all.forEach(face);
    } else {
      cutLine();
      all.forEach(function (it) {
        var b = aabb(it, grow(it)), tx = Math.floor(ox + b.x0 * k) - 4, ty = Math.floor(oy + b.y0 * k) - 4;
        var tw = Math.min(sc.w, Math.ceil((b.x1 - b.x0) * k) + 8), th = Math.min(sc.h, Math.ceil((b.y1 - b.y0) * k) + 8);
        buildSil(sc.a, sc.b, [it], k, ox - tx, oy - ty, tw, th, borU > 0 ? grow : function (q) { return q.puff + outU; }, spec.borderCol, borU > 0 ? sigma : 0);
        if (sh > 0) shadowOnly(c, sc.a, tw, th, tx, ty, shBlur * k * 0.6, 0, shOff * k * 0.6, shadowCol);
        if (borU > 0) c.drawImage(sc.a, 0, 0, tw, th, tx, ty, tw, th);
        face(it);
      });
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    return cv;
  }

  /* ---------- The style ---------- */
  function multi(s) { return /\n/.test(s.text || '') || String(s.text || '').length > 13; }
  function more(s) { return !!s.more; }
  W.define({
    id: 'sticker',
    defaults: {
      text: 'Super\nStar', seed: 7, upper: false, wrap: true,
      font: 'Fredoka', puff: 30, play: 50, overlap: 45, fit: 'fill', gap: 35,
      mode: 'one', border: 55, borderCol: '#FFFFFF', outline: 45, outlineStyle: 'colour', outlineCol: '#2B1A4F',
      shine: 65, pattern: 'none', decor: 'few', decorKind: 'stars', cut: false, shadow: 55,
      fillMode: 'letter', colors: PALETTES[0].colors.slice(),
      bgOn: false, bg: '#FFF1BF', more: false
    },
    controls: [
      { id: 'text', type: 'text', label: 'Words', group: 'Words', rows: 3, max: 200, placeholder: 'Type a name or a few words', help: 'Press Enter to start a new line.' },
      { id: 'upper', type: 'toggle', label: 'Capital letters', group: 'Words' },
      { id: 'font', type: 'font', label: 'Letter shape', group: 'Letters', options: FONTS.map(function (f) { return f[0]; }), help: 'Any font works. Round, heavy letters puff up best.' },
      { id: 'puff', type: 'range', label: 'Puff', group: 'Letters', min: 0, max: 100, step: 1, unit: '%', help: 'How fat the letters are.' },
      { id: 'play', type: 'range', label: 'Playfulness', group: 'Letters', min: 0, max: 100, step: 1, unit: '%', help: 'How much each letter turns and bounces.' },
      { id: 'overlap', type: 'range', label: 'Overlap', group: 'Letters', min: 0, max: 100, step: 1, unit: '%', help: 'How far each letter sits over the one before it.' },
      { id: 'fit', type: 'select', label: 'Line size', group: 'Letters', options: [['fill', 'Fill the width'], ['same', 'Same size']], when: multi },
      { id: 'gap', type: 'range', label: 'Line gap', group: 'Letters', min: 0, max: 100, step: 1, unit: '%', when: function (s) { return multi(s) && more(s); } },
      { id: 'mode', type: 'select', label: 'Sticker', group: 'Look', options: [['one', 'One sticker'], ['each', 'A sticker for each letter']] },
      { id: 'border', type: 'range', label: 'Border thickness', group: 'Look', min: 0, max: 100, step: 1, unit: '%' },
      { id: 'shine', type: 'range', label: 'Shine', group: 'Look', min: 0, max: 100, step: 1, unit: '%' },
      { id: 'pattern', type: 'select', label: 'Pattern in the letters', group: 'Look', options: [['none', 'None'], ['dots', 'Dots'], ['stripes', 'Stripes'], ['confetti', 'Confetti'], ['checks', 'Checks']] },
      { id: 'decor', type: 'select', label: 'Decorations', group: 'Look', options: [['none', 'None'], ['few', 'A few'], ['many', 'Lots']] },
      { id: 'decorKind', type: 'select', label: 'Decoration shape', group: 'Look', options: [['stars', 'Stars'], ['hearts', 'Hearts'], ['sparkles', 'Sparkles'], ['dots', 'Dots'], ['mix', 'A mix']], when: function (s) { return s.decor !== 'none'; } },
      { id: 'fillMode', type: 'select', label: 'Colour the letters', group: 'Colours', options: [['letter', 'Each letter'], ['word', 'Each word'], ['one', 'One colour'], ['blend', 'Top to bottom']] },
      { id: 'colors', type: 'palette', label: 'Colours', group: 'Colours', options: PALETTES.map(function (p) { return { id: p.id, name: p.name, colors: p.colors.slice() }; }) },
      { id: 'bgOn', type: 'toggle', label: 'Backdrop', group: 'Backdrop' },
      { id: 'bg', type: 'color', label: 'Backdrop colour', group: 'Backdrop', when: function (s) { return !!s.bgOn; } },
      { id: 'seed', type: 'seed', label: 'Arrangement', group: 'Look' },
      { id: 'more', type: 'toggle', label: 'More settings', group: 'Look' },
      { id: 'outline', type: 'range', label: 'Outline thickness', group: 'Look', min: 0, max: 100, step: 1, unit: '%', when: more },
      { id: 'outlineStyle', type: 'select', label: 'Outline colour', group: 'Look', options: [['colour', 'One colour'], ['shade', 'A darker shade of each letter']], when: more },
      { id: 'outlineCol', type: 'color', label: 'Outline', group: 'Look', when: function (s) { return more(s) && s.outlineStyle !== 'shade'; } },
      { id: 'borderCol', type: 'color', label: 'Border colour', group: 'Look', when: more },
      { id: 'shadow', type: 'range', label: 'Shadow', group: 'Look', min: 0, max: 100, step: 1, unit: '%', when: more },
      { id: 'cut', type: 'toggle', label: 'Dashed cut line', group: 'Look', help: 'A guide for scissors when you print.', when: more },
      { id: 'wrap', type: 'toggle', label: 'Wrap long lines', group: 'Look', when: more }
    ],
    presets: [
      { id: 'rainbow', name: 'Rainbow bubble', spec: {} },
      { id: 'pastel', name: 'Pastel party', spec: { font: 'Baloo 2', colors: paletteOf('pastel').colors, outlineCol: paletteOf('pastel').outline, mode: 'each', decorKind: 'hearts', play: 60, border: 45, puff: 50, outline: 55 } },
      { id: 'candy', name: 'Candy pop', spec: { font: 'Titan One', colors: ['#FF5FA2', '#FF8A5C', '#B76CFD', '#5CD9E6', '#FFD166'], outlineCol: '#4A1D6E', fillMode: 'blend', pattern: 'dots', decorKind: 'sparkles', bgOn: true, bg: '#FFE0EF' } },
      { id: 'school', name: 'Class label', spec: { font: 'Titan One', colors: paletteOf('school').colors, outlineCol: '#1B1B3A', fillMode: 'word', decor: 'none', cut: true, play: 30, shadow: 25, more: true } },
      { id: 'ocean', name: 'Ocean wave', spec: { font: 'Puffpop', colors: paletteOf('ocean').colors, outlineCol: '#0B2545', pattern: 'stripes', decorKind: 'dots', decor: 'many', play: 65 } },
      { id: 'sunset', name: 'Sunset glow', spec: { font: 'Chewy', colors: paletteOf('sunset').colors, outlineCol: '#3D1438', fillMode: 'blend', decorKind: 'stars', bgOn: true, bg: '#2A1438', puff: 45 } },
      { id: 'mono', name: 'Ink and paper', spec: { font: 'Lilita One', colors: paletteOf('mono').colors, outlineCol: '#12141B', fillMode: 'one', decorKind: 'sparkles', shine: 80, play: 40 } },
      { id: 'confetti', name: 'Confetti cake', spec: { font: 'Titan One', colors: ['#FFF4D6', '#FF5FA2', '#5CD9E6', '#FFD166', '#B76CFD'], outlineStyle: 'colour', outlineCol: '#4A1D6E', fillMode: 'one', pattern: 'confetti', decorKind: 'mix', decor: 'many', shine: 45 } }
    ],
    randomise: function (spec, rnd) {
      function pick(a) { return a[Math.floor(rnd() * a.length) % a.length]; }
      var p = pick(PALETTES), cols = p.colors.slice(), start = Math.floor(rnd() * cols.length);
      cols = cols.slice(start).concat(cols.slice(0, start));
      var fillMode = pick(['letter', 'letter', 'letter', 'word', 'one', 'blend', 'blend']);
      var bgOn = rnd() < 0.35, pattern = rnd() < 0.55 ? 'none' : pick(['dots', 'stripes', 'checks', 'confetti']);
      /* black and grey: one dark colour, a plain or dotted face, and often a bright page behind it */
      if (p.id === 'mono') { cols = p.colors.slice(); fillMode = 'one'; if (pattern !== 'dots') pattern = 'none'; bgOn = rnd() < 0.6; }
      var out = {
        seed: 1 + Math.floor(rnd() * 999998), font: pick(FONTS)[0], colors: cols, fillMode: fillMode,
        outlineStyle: rnd() < 0.2 && p.id !== 'mono' ? 'shade' : 'colour', outlineCol: p.outline, borderCol: '#FFFFFF',
        puff: Math.round(lerp(20, 60, rnd())), play: Math.round(lerp(30, 75, rnd())), overlap: Math.round(lerp(30, 62, rnd())),
        border: Math.round(lerp(40, 72, rnd())), outline: Math.round(lerp(32, 58, rnd())), shine: Math.round(lerp(45, 85, rnd())),
        mode: rnd() < 0.28 ? 'each' : 'one', pattern: pattern,
        decor: pick(['none', 'few', 'few', 'few', 'many']), decorKind: pick(['stars', 'hearts', 'sparkles', 'dots', 'mix']),
        shadow: Math.round(lerp(40, 70, rnd())), bgOn: bgOn, bg: pick(p.bgs)
      };
      /* every letter colour must stand off its outline or its border */
      out.colors = out.colors.filter(function (col) { return Math.max(W.contrast(col, out.outlineCol), W.contrast(col, out.borderCol)) >= 3; });
      if (!out.colors.length) out.colors = PALETTES[0].colors.slice();
      return out;
    },
    render: function (spec, env) {
      var f = fontOf(spec.font);
      return W.font(f[0], f[1]).then(function () { return draw(spec, env); });
    }
  });
})();

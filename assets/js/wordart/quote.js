/* JustEdit word art: Poster quote (LE.wordart style "quote"). Reference: docs/WORDART.md.

   A lettered slogan: big words in a fat script, short joining words (or, and, the, your...) set small in spaced
   capitals and tucked into the pockets between the big lines, our own curls and swashes joined to the first and
   last letters, one thick outline around the whole lockup and a block shadow swept behind it.

   How it is drawn:
   1. Layout, in "units" (a big line is about 100 units tall), independent of the picture size, so every size shows
      the same picture. Lines are packed by their real ink (a low-resolution mask of each line), so descenders nest
      between ascenders, and small words go where the gap between two lines is deepest.
   2. Swashes are thick-thin ribbons traced along curves whose bend tightens smoothly (a spiral), ending in a ball.
      Each is tested against the ink mask and only kept when it touches nothing but its own letter.
   3. The face (letters and swashes in their colours) and the silhouette (the same shapes stroked with round joins)
      are drawn as vectors at the final size. Small gaps in the silhouette are closed so it reads as one shape. The
      block shadow is the silhouette swept along the shadow direction (by doubling, so it is smooth and cheap).

   Our own code and shapes. Fonts are this site's own files, loaded through LE.wordart.font. */
(function () {
  'use strict';
  var W = window.LE && window.LE.wordart;
  if (!W) return;
  var PI = Math.PI, clamp = W.clamp;

  /* ---------- Lettering ---------- */
  /* fat: extra weight, in units, stroked on in the fill colour so the lighter scripts hold a thick outline */
  var FACES = {
    'Pacifico': { w: 400, fat: 0.4 },
    'Lobster': { w: 400, fat: 0.7 },
    'Shrikhand': { w: 400, fat: 0 },
    'Galada': { w: 400, fat: 0.7 },
    'Kaushan Script': { w: 400, fat: 1.9 },
    'Yellowtail': { w: 400, fat: 2.3 },
    'Gildmore': { w: 700, italic: true, fat: 0 }
  };
  var FONTS = Object.keys(FACES);
  var SMALL_FACE = { family: 'Montserrat', w: 800, italic: true }, SMALL = SMALL_FACE;
  /* Any family in the font library. The scripts above are tuned; any other is drawn in its boldest cut with a middling
     outline weight. The small joining words take any family too (Montserrat, heavy and slanted, unless changed). */
  function faceOf(name) {
    var f = W.face(name, FACES, 'Pacifico', 'heavy');
    return Object.assign({ family: f.family }, FACES[f.family] || { w: f.w, fat: f.script ? 0.7 : 0.3, italic: false });
  }
  function smallFaceOf(name) {
    if (!name || name === SMALL_FACE.family) return SMALL_FACE;
    var f = W.face(name, null, SMALL_FACE.family, 800), info = W.fontInfo(f.family);
    return { family: f.family, w: f.w, italic: !!(info && info.italic) };
  }
  var JOINERS = {};
  'a an and or the to of is in on at for by with your my our from but are be it as & +'.split(' ').forEach(function (w) { JOINERS[w] = 1; });

  /* ---------- Colour sets: backdrop, letters, second colour, outline, shadow ---------- */
  var SETS = [
    { id: 'orange', name: 'Orange pop', bg: '#FF6A13', fill: '#FFFFFF', fill2: '#FFD9A0', outline: '#141210', shadow: '#141210' },
    { id: 'coral', name: 'Coral and navy', bg: '#FF6557', fill: '#F3EAD3', fill2: '#F6B89A', outline: '#0D1030', shadow: '#0D1030' },
    { id: 'mint', name: 'Mint diner', bg: '#BDE7D3', fill: '#FF5470', fill2: '#FFB23F', outline: '#1D2742', shadow: '#1D2742' },
    { id: 'sunny', name: 'Sunny side', bg: '#FFCF3F', fill: '#FFFFFF', fill2: '#FFE9A6', outline: '#2A1A66', shadow: '#F0503F' },
    { id: 'night', name: 'Late show', bg: '#1A1440', fill: '#FFD84A', fill2: '#FF8A3C', outline: '#09071C', shadow: '#FF4C9E' },
    { id: 'gum', name: 'Bubblegum', bg: '#FFC4DC', fill: '#FFFFFF', fill2: '#FFD4E5', outline: '#C81E66', shadow: '#6E1B70' },
    { id: 'camp', name: 'Camp fire', bg: '#1E4B39', fill: '#F6E6BE', fill2: '#EFB45A', outline: '#0C241B', shadow: '#E29A33' },
    { id: 'sky', name: 'Blue sky', bg: '#3A78FF', fill: '#FFFFFF', fill2: '#BCD6FF', outline: '#0A1C58', shadow: '#0A1C58' },
    { id: 'paper', name: 'Red ink', bg: '#F2ECE0', fill: '#F04A32', fill2: '#FF9A5C', outline: '#1B1917', shadow: '#1B1917' },
    { id: 'grape', name: 'Grape soda', bg: '#6A39CF', fill: '#FFE668', fill2: '#FFB13D', outline: '#200E4B', shadow: '#FF74B4' },
    { id: 'sea', name: 'Sea side', bg: '#0E9E9E', fill: '#FFF3D4', fill2: '#FFD27A', outline: '#06323F', shadow: '#FF7B4A' },
    { id: 'mono', name: 'Black and white', bg: '#E9E6E1', fill: '#FFFFFF', fill2: '#D8D4CE', outline: '#121212', shadow: '#121212' }
  ];
  function setPatch(p) { return { bg: p.bg, fill: p.fill, fill2: p.fill2, outline: p.outline, shadow: p.shadow }; }
  function setById(id) { for (var i = 0; i < SETS.length; i++) if (SETS[i].id === id) return SETS[i]; return SETS[0]; }

  /* ---------- Measuring ---------- */
  var MS = 0.8;                       /* mask pixels per unit */
  var mctx = null, lsOK = null, widths = {};
  function M() { if (!mctx) mctx = W.canvas(4, 4).getContext('2d'); return mctx; }
  function hasLS(ctx) { if (lsOK == null) lsOK = 'letterSpacing' in ctx; return lsOK; }
  function setType(ctx, run) { ctx.font = run.font; if (hasLS(ctx)) ctx.letterSpacing = (run.ls || 0) + 'px'; }
  function chars(s) { return Array.from(s); }
  function runWidth(run) {
    var key = run.font + '|' + (run.ls || 0) + '|' + run.text;
    if (widths[key] != null) return widths[key];
    var x = M();
    setType(x, run);
    var w = x.measureText(run.text).width;
    if (!hasLS(x) && run.ls) w += run.ls * chars(run.text).length;
    w -= run.ls || 0;
    widths[key] = w;
    return w;
  }
  function drawRun(ctx, run, x, y, stroke) {
    setType(ctx, run);
    if (hasLS(ctx) || !run.ls) { if (stroke) ctx.strokeText(run.text, x, y); else ctx.fillText(run.text, x, y); return; }
    var pre = '';
    chars(run.text).forEach(function (ch, i) {
      var cx = x + ctx.measureText(pre).width + run.ls * i;
      if (stroke) ctx.strokeText(ch, cx, y); else ctx.fillText(ch, cx, y);
      pre += ch;
    });
  }
  function bigFont(face, size) { return W.css(size, face.family, face.w, face.italic, 'script'); }
  function smallFont(size) { return W.css(size, SMALL.family, SMALL.w, SMALL.italic, 'sans'); }
  function inkAscent(font, ch) { var x = M(); x.font = font; if (hasLS(x)) x.letterSpacing = '0px'; var m = x.measureText(ch); return m.actualBoundingBoxAscent || 0; }

  /* ---------- Words into lines ---------- */
  function joinerKey(w) { return w.toLowerCase().replace(/^[^a-z0-9&+]+|[^a-z0-9&+]+$/g, ''); }
  function titleCase(w) { var c = chars(w); return c.length ? c[0].toUpperCase() + c.slice(1).join('').toLowerCase() : w; }
  /* Each line of the text becomes rows: { big: true, parts: [{ t, small }] } or { big: false, t }. */
  function plan(spec, face, smallSize) {
    var raw = String(spec.text == null ? '' : spec.text).replace(/\r/g, '').slice(0, 400);
    if (!raw.trim()) raw = DEFAULTS.text;
    var lines = raw.split('\n').map(function (l) { return l.trim().split(/\s+/).filter(Boolean); }).filter(function (l) { return l.length; }).slice(0, 24);
    var allCaps = raw === raw.toUpperCase() && raw !== raw.toLowerCase();
    var anyBig = false, useSmall = !!spec.smallWords;
    var segs = lines.map(function (ws) {
      return ws.map(function (w) { var s = useSmall && JOINERS[joinerKey(w)] === 1 && chars(w).length <= 6; if (!s) anyBig = true; return { t: w, small: s }; });
    });
    if (!anyBig) segs.forEach(function (s) { s.forEach(function (w) { w.small = false; }); });
    segs.forEach(function (s) { s.forEach(function (w) { w.t = w.small ? w.t.toUpperCase() : (allCaps ? titleCase(w.t) : w.t); }); });
    var total = 0;
    segs.forEach(function (s) { total += s.length; });
    if (total === 1) segs[0][0].small = false;
    var f100 = bigFont(face, 100), spaceW = runWidth({ font: f100, text: 'n n' }) - runWidth({ font: f100, text: 'nn' });
    function bw(t) { return runWidth({ font: f100, text: t }); }
    function sw(t) { return runWidth({ font: smallFont(smallSize), text: t, ls: smallSize * 0.1 }) + smallSize * 0.5; }
    var explicit = segs.length > 1, rows = [];
    segs.forEach(function (words) {
      /* bigs with the small runs around them */
      var bigs = [], between = [], lead = '', cur = '';
      words.forEach(function (w) {
        if (w.small) cur = cur ? cur + ' ' + w.t : w.t;
        else { if (!bigs.length) lead = cur; else between.push(cur); cur = ''; bigs.push(w.t); }
      });
      var trail = cur;
      if (!bigs.length) { rows.push({ big: false, t: lead || trail }); return; }
      var n = bigs.length, wd = bigs.map(bw), len = bigs.join(' ').length;
      function build(breaks) {
        var out = [], parts = [{ t: bigs[0], small: false }];
        if (lead) out.push({ big: false, t: lead });
        for (var k = 0; k < n - 1; k++) {
          if (breaks[k]) {
            out.push({ big: true, parts: parts });
            if (between[k]) out.push({ big: false, t: between[k] });
            parts = [{ t: bigs[k + 1], small: false }];
          } else {
            if (between[k]) { parts.push({ t: between[k], small: true }); parts.push({ t: bigs[k + 1], small: false }); }
            else parts[parts.length - 1].t += ' ' + bigs[k + 1];
          }
        }
        out.push({ big: true, parts: parts });
        if (trail) out.push({ big: false, t: trail });
        return out;
      }
      function rowW(r) { var w = 0; r.parts.forEach(function (p) { w += p.small ? sw(p.t) : bw(p.t); }); return w; }
      function cost(list) {
        var ws = [], smalls = 0, inl = 0;
        list.forEach(function (r) { if (r.big) { ws.push(rowW(r)); r.parts.forEach(function (p) { if (p.small) inl++; }); } else smalls++; });
        var mx = Math.max.apply(null, ws), mean = ws.reduce(function (a, b) { return a + b; }, 0) / ws.length, v = 0;
        ws.forEach(function (w) { v += (w - mean) * (w - mean); });
        v = Math.sqrt(v / ws.length) / mean;
        var h = ws.length * 80 + smalls * smallSize * 1.15, asp = ((mx + mean) / 2) / h, la = Math.log(asp / 1.25);
        return 1.2 * la * la + 0.6 * v * v + 0.3 * inl + 0.015 * ws.length;
      }
      var best = null, bc = Infinity, breaks, k;
      if (explicit && len <= 18) best = build([]);
      else if (n <= 9) {
        for (var m = 0; m < (1 << (n - 1)); m++) {
          breaks = [];
          for (k = 0; k < n - 1; k++) breaks.push((m >> k) & 1);
          var cand = build(breaks), c = cost(cand);
          if (c < bc) { bc = c; best = cand; }
        }
      } else {
        var sum = wd.reduce(function (a, b) { return a + b; }, 0) + spaceW * (n - 1), target = Math.sqrt(sum * 80 * 1.15), acc = wd[0];
        breaks = [];
        for (k = 0; k < n - 1; k++) {
          var add = spaceW + wd[k + 1] + (between[k] ? sw(between[k]) : 0);
          if (acc + add > target * 1.08) { breaks.push(1); acc = wd[k + 1]; } else { breaks.push(0); acc += add; }
        }
        best = build(breaks);
      }
      best.forEach(function (r) { rows.push(r); });
    });
    /* two small rows in a row become one */
    var merged = [];
    rows.forEach(function (r) { var p = merged[merged.length - 1]; if (!r.big && p && !p.big) p.t += ' ' + r.t; else merged.push(r); });
    return merged.slice(0, 40);
  }

  /* ---------- Rows: runs, sizes, ink profiles ---------- */
  function makeRows(spec, face) {
    var smallSize = clamp(W.num(spec.smallSize, 30), 12, 60), list = plan(spec, face, smallSize);
    var f100 = bigFont(face, 100), gapS = smallSize * 0.3;
    function natural(r) { var w = 0; r.parts.forEach(function (p) { w += p.small ? runWidth({ font: smallFont(smallSize), text: p.t, ls: smallSize * 0.1 }) + gapS * 2 : runWidth({ font: f100, text: p.t, ls: spec.spacing }); }); return w; }
    var nat = list.map(function (r) { return r.big ? natural(r) : 0; }), widest = Math.max.apply(null, nat.concat([1]));
    var xh100 = inkAscent(f100, 'x') || 45, capS = inkAscent(smallFont(100), 'H') / 100 || 0.7;
    return list.map(function (r, i) {
      var row = { big: r.big, runs: [], w: 0 };
      if (r.big) {
        var f = clamp(Math.pow(widest / Math.max(1, nat[i]), 0.5), 1, 1.34), S = 100 * f, x = 0, sS = smallSize * (0.85 + 0.15 * f);
        row.size = S; row.xh = xh100 * f; row.fat = (face.fat || 0) * f;
        r.parts.forEach(function (p) {
          var run;
          if (p.small) {
            run = { text: p.t, small: true, size: sS, font: smallFont(sS), ls: sS * 0.1, fat: 0 };
            run.w = runWidth(run); run.x = x + gapS * f; run.dy = -(row.xh - sS * capS) / 2;
            x += run.w + gapS * 2 * f;
          } else {
            run = { text: p.t, small: false, size: S, font: bigFont(face, S), ls: spec.spacing * f, fat: row.fat };
            run.w = runWidth(run); run.x = x; run.dy = 0;
            x += run.w;
          }
          row.runs.push(run);
        });
        row.w = x;
      } else {
        var run = { text: r.t, small: true, size: smallSize, font: smallFont(smallSize), ls: smallSize * 0.12, fat: 0, x: 0, dy: 0 };
        run.w = runWidth(run);
        row.runs.push(run); row.w = run.w; row.size = smallSize; row.xh = smallSize * capS; row.capH = smallSize * capS; row.fat = 0;
      }
      profile(row);
      return row;
    });
  }
  function paintRow(ctx, row, ox, oy, extra) {
    row.runs.forEach(function (run) {
      var lw = 2 * ((extra || 0) + run.fat);
      if (lw > 0.01) { ctx.lineWidth = lw; drawRun(ctx, run, ox + run.x, oy + run.dy, true); }
      drawRun(ctx, run, ox + run.x, oy + run.dy, false);
    });
  }
  /* The ink of one row, per mask column: top[] and bot[] in units from the baseline (NaN where there is none). */
  function profile(row) {
    var S = row.big ? row.size : row.size * 2.2, pad = Math.ceil(S * 0.6), base = S * 1.5;
    var cv = W.canvas((row.w + pad * 2) * MS, S * 2.5 * MS), x = cv.getContext('2d');
    x.setTransform(MS, 0, 0, MS, pad * MS, base * MS);
    x.fillStyle = '#000'; x.strokeStyle = '#000'; x.lineJoin = 'round';
    paintRow(x, row, 0, 0, 0);
    var w = cv.width, h = cv.height, d = x.getImageData(0, 0, w, h).data;
    var top = new Float32Array(w), bot = new Float32Array(w), c, r, l = -1, rr = -1;
    for (c = 0; c < w; c++) {
      top[c] = NaN; bot[c] = NaN;
      for (r = 0; r < h; r++) if (d[(r * w + c) * 4 + 3] > 70) { top[c] = r / MS - base; break; }
      if (top[c] === top[c]) { for (r = h - 1; r >= 0; r--) if (d[(r * w + c) * 4 + 3] > 70) { bot[c] = (r + 1) / MS - base; break; } if (l < 0) l = c; rr = c; }
    }
    row.p0 = -pad; row.top = top; row.bot = bot;
    row.inkL = l < 0 ? 0 : l / MS - pad; row.inkR = rr < 0 ? row.w : (rr + 1) / MS - pad;
    var lo = 0, hi = 0;
    for (c = 0; c < w; c++) { if (top[c] < lo) lo = top[c]; if (bot[c] > hi) hi = bot[c]; }
    row.asc = -lo; row.desc = hi;
  }
  function col(row, gx) { return Math.round((gx - row.X - row.p0) * MS); }
  /* the lowest ink of a row over [x0, x1] (global), `none` where the row has no ink there */
  function maxBot(row, x0, x1, none) { var a = col(row, x0), b = col(row, x1), m = -1e9, v; for (var c = a; c <= b; c++) { v = c >= 0 && c < row.bot.length ? row.bot[c] : NaN; if (v !== v) v = none; if (v > m) m = v; } return m; }
  function minTop(row, x0, x1, none) { var a = col(row, x0), b = col(row, x1), m = 1e9, v; for (var c = a; c <= b; c++) { v = c >= 0 && c < row.top.length ? row.top[c] : NaN; if (v !== v) v = none; if (v < m) m = v; } return m; }
  /* how far below row a's baseline row b's baseline must sit so their ink keeps `gap` apart */
  function need(a, b, gap) {
    var x0 = Math.max(a.X + a.inkL, b.X + b.inkL) - 3, x1 = Math.min(a.X + a.inkR, b.X + b.inkR) + 3, m = -1e9, x, d;
    for (x = x0; x <= x1; x += 2.5) { d = maxBot(a, x - 3, x + 3, -1e6) - minTop(b, x - 3, x + 3, 1e6); if (d > m && d < 1e5) m = d; }
    return m + gap;
  }
  /* Lines sit on a leaning stack, like the letters: each line starts a little to the right of the one under it. */
  var LEAN = 0.15;
  function stack(rows, spec) {
    rows.forEach(function (r) { r.cx = 0; });
    var placed = stackOnce(rows, spec), ys = placed.filter(function (r) { return r.big; }).map(function (r) { return r.Y; });
    if (ys.length < 2) return placed;
    var mid = (Math.min.apply(null, ys) + Math.max.apply(null, ys)) / 2;
    rows.forEach(function (r) { if (r.big) r.cx = -(r.Y - mid) * LEAN; });
    return stackOnce(rows, spec);
  }
  function stackOnce(rows, spec) {
    var gap = 2.5 + W.num(spec.lineGap, 0), placed = [], pending = null, prevBig = null;
    function setX(r) { r.X = r.cx - (r.inkL + r.inkR) / 2; }
    function bigY(r) {
      var y = -1e9;
      placed.forEach(function (q) { var d = need(q, r, gap * (q.big ? 1 : 0.6)); if (d > -1e8) y = Math.max(y, q.Y + d); });
      if (prevBig) y = Math.max(y, prevBig.Y + (prevBig.size + r.size) * (0.27 + gap * 0.004));
      return y < -1e8 ? 0 : y;
    }
    rows.forEach(function (r) {
      if (!r.big) { pending = r; return; }
      setX(r);
      if (!pending) { r.Y = placed.length ? bigY(r) : 0; placed.push(r); prevBig = r; return; }
      /* a small row goes into the deepest pocket between the line above and this one */
      var s = pending, i = prevBig, p = Math.max(3, s.size * 0.24) + gap * 0.3, sw = s.inkR - s.inkL, baseY = placed.length ? bigY(r) : -1e9;
      var lo = Math.min(i ? i.X + i.inkL : 1e9, r.X + r.inkL), hi = Math.max(i ? i.X + i.inkR : -1e9, r.X + r.inkR) - sw, best = null, x;
      if (hi < lo) lo = hi = -sw / 2;
      for (x = lo; x <= hi + 0.01; x += 3) {
        var topLim = i ? i.Y + maxBot(i, x - 2, x + sw + 2, -i.xh * 0.55) + p : 0;
        var sTop = topLim, sBase = sTop + s.capH, jy = Math.max(baseY, sBase + p - minTop(r, x - 2, x + sw + 2, -r.xh * 0.5));
        var score = jy + 0.035 * Math.abs(x + sw / 2 - r.cx);
        if (!best || score < best.score) best = { score: score, x: x, jy: jy, topLim: topLim };
      }
      r.Y = best.jy;
      var pocketBot = r.Y + minTop(r, best.x - 2, best.x + sw + 2, -r.xh * 0.5) - p;
      s.X = best.x - s.inkL;
      s.Y = (i ? (best.topLim + pocketBot) / 2 + s.capH / 2 : pocketBot);
      placed.push(s); placed.push(r); prevBig = r; pending = null;
    });
    if (pending) {
      var s = pending, i = prevBig, p = Math.max(3, s.size * 0.24), sw = s.inkR - s.inkL, best = null, x;
      for (x = i.X + i.inkL; x <= i.X + i.inkR - sw + 0.01; x += 3) {
        var t = i.Y + maxBot(i, x - 2, x + sw + 2, -i.xh * 0.4) + p, sc = t + 0.035 * Math.abs(x + sw / 2);
        if (!best || sc < best.sc) best = { sc: sc, x: x, t: t };
      }
      if (!best) best = { x: -sw / 2, t: i.Y + i.desc + p };
      s.X = best.x - s.inkL; s.Y = best.t + s.capH;
      placed.push(s);
    }
    return placed;
  }

  /* ---------- The ink mask of the whole lockup: anchors for swashes, and what they must not touch ---------- */
  function inkMask(rows) {
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, P = 150;
    rows.forEach(function (r) { x0 = Math.min(x0, r.X + r.inkL); x1 = Math.max(x1, r.X + r.inkR); y0 = Math.min(y0, r.Y - (r.big ? r.asc : r.capH)); y1 = Math.max(y1, r.Y + (r.big ? r.desc : 0)); });
    x0 -= P; y0 -= P; x1 += P; y1 += P;
    var cv = W.canvas((x1 - x0) * MS, (y1 - y0) * MS), x = cv.getContext('2d');
    x.setTransform(MS, 0, 0, MS, -x0 * MS, -y0 * MS);
    x.fillStyle = '#000'; x.strokeStyle = '#000'; x.lineJoin = 'round';
    rows.forEach(function (r) { paintRow(x, r, r.X, r.Y, 0); });
    var w = cv.width, h = cv.height, d = x.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h);
    for (var i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] > 70 ? 1 : 0;
    return { x0: x0, y0: y0, w: w, h: h, a: a, ink: { x0: x0 + P, y0: y0 + P, x1: x1 - P, y1: y1 - P } };
  }
  function at(m, x, y) { var c = Math.round((x - m.x0) * MS), r = Math.round((y - m.y0) * MS); return c < 0 || r < 0 || c >= m.w || r >= m.h ? 2 : m.a[r * m.w + c]; }
  function stamp(m, x, y, rad) {
    var c0 = Math.floor((x - rad - m.x0) * MS), c1 = Math.ceil((x + rad - m.x0) * MS), r0 = Math.floor((y - rad - m.y0) * MS), r1 = Math.ceil((y + rad - m.y0) * MS), rr = rad * MS * rad * MS;
    for (var r = Math.max(0, r0); r <= Math.min(m.h - 1, r1); r++) for (var c = Math.max(0, c0); c <= Math.min(m.w - 1, c1); c++) { var dx = c - (x - m.x0) * MS, dy = r - (y - m.y0) * MS; if (dx * dx + dy * dy <= rr) m.a[r * m.w + c] = 1; }
  }
  /* the width of a letter stroke: the middle run of ink along the middle of the x-height */
  function stemOf(m, row) {
    var runs = [], n = 0, x, y;
    [0.35, 0.5, 0.65].forEach(function (f) {
      y = row.Y - row.xh * f; n = 0;
      for (x = row.X + row.inkL - 2; x <= row.X + row.inkR + 2; x += 1 / MS) { if (at(m, x, y) === 1) n++; else { if (n > 1) runs.push(n / MS); n = 0; } }
    });
    runs.sort(function (a, b) { return a - b; });
    var s = runs.length ? runs[Math.floor(runs.length * 0.4)] : row.size * 0.12;
    return clamp(s, row.size * 0.07, row.size * 0.17);
  }

  /* ---------- Swashes: ribbons along curves whose bend changes smoothly ---------- */
  function sm(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  /* trace(x, y, heading, [[length, bend at start, bend at end], ...]): points { x, y, a, k, s } about a unit apart */
  function trace(x, y, a, segs) {
    var P = [{ x: x, y: y, a: a, k: segs[0][1], s: 0 }], s = 0;
    segs.forEach(function (g) {
      var n = Math.max(2, Math.ceil(g[0] / 1.1)), ds = g[0] / n;
      for (var i = 0; i < n; i++) { var k = g[1] + (g[2] - g[1]) * ((i + 0.5) / n); a += k * ds; x += Math.cos(a) * ds; y += Math.sin(a) * ds; s += ds; P.push({ x: x, y: y, a: a, k: k, s: s }); }
    });
    return P;
  }
  /* give each point its width, then the outline of the ribbon as a path; ball: a round end on the inside of the curl */
  function ribbon(P, widthAt, ballR) {
    var n = P.length, L = P[n - 1].s, i, p, path = new Path2D(), pts = [], t, ang, m = 8;
    for (i = 0; i < n; i++) { p = P[i]; p.w = Math.max(0.9, widthAt(p.s / L, p.a, p.s, L)); if (p.k) p.w = Math.min(p.w, 1.7 / Math.abs(p.k)); }
    function add(x, y, first) { if (first) path.moveTo(x, y); else path.lineTo(x, y); pts.push(x, y); }
    for (i = 0; i < n; i++) { p = P[i]; add(p.x - Math.sin(p.a) * p.w / 2, p.y + Math.cos(p.a) * p.w / 2, i === 0); }
    p = P[n - 1];
    for (t = 1; t < m; t++) { ang = p.a + PI / 2 - PI * t / m; add(p.x + Math.cos(ang) * p.w / 2, p.y + Math.sin(ang) * p.w / 2); }
    for (i = n - 1; i >= 0; i--) { p = P[i]; add(p.x + Math.sin(p.a) * p.w / 2, p.y - Math.cos(p.a) * p.w / 2); }
    p = P[0];
    for (t = 1; t < m; t++) { ang = p.a - PI / 2 - PI * t / m; add(p.x + Math.cos(ang) * p.w / 2, p.y + Math.sin(ang) * p.w / 2); }
    path.closePath();
    var out = { paths: [path], pts: pts, P: P, ball: null };
    if (ballR) {
      p = P[n - 1];
      var sgn = p.k < 0 ? -1 : 1, off = Math.max(0, ballR - p.w / 2) * 0.92, cx = p.x - Math.sin(p.a) * sgn * off, cy = p.y + Math.cos(p.a) * sgn * off, b = new Path2D();
      b.arc(cx, cy, ballR, 0, PI * 2);
      out.paths.push(b); out.ball = { x: cx, y: cy, r: ballR };
      pts.push(cx - ballR, cy - ballR, cx + ballR, cy + ballR);
    }
    return out;
  }
  /* A curl: leaves the letter thin, swells on the upright part of the loop, winds in and ends in a ball. */
  function curl(x, y, a, dir, R, w, turns) {
    var th = turns * 2 * PI, L1 = 1.15 * R, t1 = L1 / (2 * R), kEnd = 1 / (0.44 * R), L2 = (th - t1) / ((1 / R + kEnd) / 2);
    var P = trace(x, y, a, [[L1, 0, dir / R], [L2, dir / R, dir * kEnd]]);
    return ribbon(P, function (u, h) { return w * (0.36 + 0.64 * Math.pow(Math.abs(Math.sin(h + 0.12)), 1.2)) * (0.78 + 0.22 * sm(u / 0.22)) * (1 - 0.2 * sm((u - 0.5) / 0.5)); }, w * 0.56);
  }
  /* A swoosh that leaves the last letter, turns back under the word and thins to a point. */
  function swoosh(x, y, Rh, span, w) {
    var P = trace(x, y, 0.09, [[0.5 * Rh, 0, 1 / Rh], [2.5 * Rh, 1 / Rh, 1 / Rh], [0.6 * Rh, 1 / Rh, 0], [span, 0, -0.1 / span]]), s0 = 3.6 * Rh;
    return ribbon(P, function (u, h, s) {
      if (s < s0) return w * (0.34 + 0.3 * Math.abs(Math.sin(h)) * sm(s / (Rh * 0.8)) * (1 - sm((s - s0 * 0.75) / (s0 * 0.25))));
      var v = (s - s0) / span;
      return Math.max(0.9, w * (0.34 + 0.6 * Math.sin(PI * Math.pow(v, 0.72))) * (1 - sm((v - 0.5) / 0.5)));
    }, 0);
  }
  /* A loose underline: a long lens with a slight wave. */
  function underline(x, y, span, w) {
    var P = trace(x, y, -0.05, [[span * 0.5, 0.0009, 0.0003], [span * 0.5, 0.0003, -0.0012]]);
    return ribbon(P, function (u) { return w * 0.85 * Math.pow(Math.sin(PI * Math.pow(u, 0.75)), 0.8) + 0.9; }, 0);
  }
  function fits(m, sw, free, clear) {
    var P = sw.P, i, p, rad, k, ang;
    for (i = 0; i < P.length; i += 2) {
      p = P[i];
      if (p.s < free) continue;
      rad = p.w / 2 + clear;
      if (at(m, p.x, p.y)) return false;
      for (k = 0; k < 8; k++) { ang = k * PI / 4; if (at(m, p.x + Math.cos(ang) * rad, p.y + Math.sin(ang) * rad)) return false; }
    }
    if (sw.ball) { rad = sw.ball.r + clear; for (k = 0; k < 12; k++) { ang = k * PI / 6; if (at(m, sw.ball.x + Math.cos(ang) * rad, sw.ball.y + Math.sin(ang) * rad)) return false; } }
    return true;
  }
  function keep(m, sw, list, row) {
    sw.P.forEach(function (p) { stamp(m, p.x, p.y, p.w / 2 + 1); });
    if (sw.ball) stamp(m, sw.ball.x, sw.ball.y, sw.ball.r + 1);
    sw.row = row;
    list.push(sw);
  }
  var LETTER = /[A-Za-zÀ-ɏ]/;
  function swashes(rows, m, spec) {
    var out = [], level = spec.swash;
    if (level !== 'some' && level !== 'lots') return out;
    var bigs = rows.filter(function (r) { return r.big; });
    if (!bigs.length) return out;
    var rnd = W.rng((spec.seed | 0) * 7919 + 101), lots = level === 'lots';
    var first = bigs[0], last = bigs[bigs.length - 1];
    var mults = lots ? [2.35, 2.05, 1.8, 1.55] : [1.75, 1.5, 1.3];
    var doStart = true, doEnd = true, r0 = rnd();
    if (!lots) { if (r0 < 0.3) doEnd = false; else if (r0 < 0.6) doStart = false; }
    var flipS = rnd() < 0.35, endOrder = rnd(), extra = rnd() < 0.55, step = 1 / MS, clear = 3.2;

    /* the start of the first big word */
    var fr = first.runs[0], fc = chars(fr.text)[0] || '';
    if (doStart && !fr.small && LETTER.test(fc)) {
      var stem = stemOf(m, first), w = stem * 0.98, adv = runWidth({ font: fr.font, text: fc });
      var gx0 = first.X + first.inkL - 1, gx1 = first.X + fr.x + Math.max(adv * 0.7, first.size * 0.22), H = -minTop(first, gx0, gx1, 0);
      var find = function (f0, f1) {
        var best = null, y, x;
        for (y = first.Y - H * f0; y <= first.Y - H * f1; y += step) {
          for (x = gx0; x <= gx1; x += step) if (at(m, x, y) === 1) { if (!best || x < best.x - 0.01) best = { x: x, y: y }; break; }
        }
        return best;
      };
      var top = find(0.93, 0.56), low = find(0.4, 0.05), order = [];
      if (top) order.push({ p: top, a: PI + 0.14, dir: -1 });
      if (low) order.push({ p: low, a: PI - 0.14, dir: 1 });
      if (order.length === 2 && ((low.x < top.x - 4) !== flipS)) order.reverse();
      var done = false;
      order.forEach(function (o) {
        if (done) return;
        mults.forEach(function (mu) {
          if (done) return;
          var inset = Math.min(stem * 0.55, 6), sw = curl(o.p.x + inset, o.p.y, o.a, o.dir, mu * w, w, 1.1);
          if (fits(m, sw, inset + stem * 0.5, clear)) { keep(m, sw, out, first); done = true; }
        });
      });
    }

    /* the end of the last big word, and under it */
    var lr = last.runs[last.runs.length - 1], lcs = chars(lr.text), lc = lcs[lcs.length - 1] || '';
    var stemL = stemOf(m, last), wl = stemL * 0.98, ended = false;
    if (doEnd && !lr.small && LETTER.test(lc)) {
      var advL = runWidth({ font: lr.font, text: lc }), ex1 = last.X + last.inkR + 1, ex0 = last.X + lr.x + lr.w - Math.max(advL * 0.8, last.size * 0.2), tip = null, y, x;
      for (y = last.Y - last.xh * 0.8; y <= last.Y + 1; y += step) {
        for (x = ex1; x >= ex0; x -= step) if (at(m, x, y) === 1) { if (!tip || x > tip.x + 0.01) tip = { x: x, y: y }; break; }
      }
      if (tip) {
        var inset = Math.min(stemL * 0.55, 6), kinds = endOrder < 0.6 ? ['under', 'hook'] : ['hook', 'under'];
        kinds.forEach(function (kind) {
          if (ended) return;
          if (kind === 'under') {
            var inkW = last.inkR - last.inkL;
            (lots ? [1.02, 0.8, 0.58] : [0.62, 0.45]).forEach(function (f) {
              if (ended) return;
              var span = inkW * f, xa = tip.x - span, deep = Math.max(0, maxBot(last, xa, tip.x + 4, 0));
              var Rh = clamp((deep + clear + wl * 0.6 + (tip.y - last.Y < 0 ? last.Y - tip.y : 0)) / 2, last.size * 0.1, last.size * 0.3);
              var sw = swoosh(tip.x - inset, tip.y, Rh, span, wl * (lots ? 1 : 0.85));
              if (fits(m, sw, inset + stemL * 0.6, clear * 0.8)) { keep(m, sw, out, last); ended = true; }
            });
          } else {
            mults.forEach(function (mu) {
              if (ended) return;
              var sw = curl(tip.x - inset, tip.y, -0.22, 1, mu * wl, wl, 1.04);
              if (fits(m, sw, inset + stemL * 0.5, clear)) { keep(m, sw, out, last); ended = kind; }
            });
          }
        });
      }
    }
    /* a loose underline when the end did not already run under the word */
    if (ended !== true && ((lots && extra) || (!lots && !doEnd)) && last.inkR - last.inkL > last.size * 1.2) {
      var xa = last.X + last.inkL + last.size * 0.1, xb = last.X + last.inkR - last.size * 0.12, deepU = Math.max(0, maxBot(last, xa, xb, 0));
      [0, 5].forEach(function (more) {
        if (ended === true) return;
        var sw = underline(xa, last.Y + deepU + clear + wl * 0.5 + more + (xb - xa) * 0.02, xb - xa, wl * 0.8);
        if (fits(m, sw, -1, clear * 0.8)) { keep(m, sw, out, last); ended = true; }
      });
    }
    return out;
  }

  /* ---------- Layout (kept for the last few sets of words, so colour and shadow changes are quick) ---------- */
  var cache = [], LAYOUT_KEYS = ['text', 'font', 'smallWords', 'smallSize', 'spacing', 'lineGap', 'swash', 'seed'];
  function layout(spec, face) {
    var key = LAYOUT_KEYS.map(function (k) { return spec[k]; }).join('\u0001');
    for (var i = 0; i < cache.length; i++) if (cache[i].key === key) return cache[i].L;
    var sp = { text: spec.text, smallWords: spec.smallWords, smallSize: spec.smallSize, spacing: clamp(W.num(spec.spacing, 0), -6, 20), lineGap: clamp(W.num(spec.lineGap, 0), -12, 40), swash: spec.swash, seed: spec.seed };
    var rows = stack(makeRows(sp, face), sp), m = inkMask(rows), sws = swashes(rows, m, sp), pts = [], r, c, a, b;
    /* the outermost ink of every mask row is enough to box the lockup at any tilt */
    for (r = 0; r < m.h; r++) {
      a = -1; b = -1;
      for (c = 0; c < m.w; c++) if (m.a[r * m.w + c]) { a = c; break; }
      if (a < 0) continue;
      for (c = m.w - 1; c >= 0; c--) if (m.a[r * m.w + c]) { b = c; break; }
      pts.push(m.x0 + (a - 1) / MS, m.y0 + (r - 1) / MS, m.x0 + (b + 2) / MS, m.y0 + (r + 2) / MS, m.x0 + (a - 1) / MS, m.y0 + (r + 2) / MS, m.x0 + (b + 2) / MS, m.y0 + (r - 1) / MS);
    }
    var L = { rows: rows, swashes: sws, pts: pts };
    cache.unshift({ key: key, L: L });
    if (cache.length > 8) cache.pop();
    return L;
  }

  /* ---------- Raster helpers (all at the final size) ---------- */
  /* Whole-pixel moves only: a copy moved by part of a pixel is resampled, which is many times slower without a graphics card. */
  function ring(n, r, fn) {
    var seen = {};
    for (var i = 0; i < n; i++) {
      var a = (i + 0.5) * 2 * PI / n, dx = Math.round(Math.cos(a) * r), dy = Math.round(Math.sin(a) * r), key = dx + ',' + dy;
      if (seen[key] || (!dx && !dy)) continue;
      seen[key] = 1; fn(dx, dy);
    }
  }
  function copy(src) { var c = W.canvas(src.width, src.height); c.getContext('2d').drawImage(src, 0, 0); return c; }
  function grow(src, r, n) { var c = copy(src), x = c.getContext('2d'); ring(n, r, function (dx, dy) { x.drawImage(src, dx, dy); }); return c; }
  /* shrink: grow what is not the shape, then take that away (quicker than keeping only the overlap of moved copies) */
  function shrink(src, r, n) {
    var inv = W.canvas(src.width, src.height), ix = inv.getContext('2d'), c = copy(src), x = c.getContext('2d');
    ix.fillStyle = '#000'; ix.fillRect(0, 0, inv.width, inv.height);
    ix.globalCompositeOperation = 'destination-out'; ix.drawImage(src, 0, 0); ix.globalCompositeOperation = 'source-over';
    var g = grow(inv, r, n);
    x.globalCompositeOperation = 'destination-out'; x.drawImage(g, 0, 0); x.globalCompositeOperation = 'source-over';
    return c;
  }
  function tint(cv, colour) { var x = cv.getContext('2d'); x.globalCompositeOperation = 'source-in'; x.fillStyle = colour; x.fillRect(0, 0, cv.width, cv.height); x.globalCompositeOperation = 'source-over'; return cv; }
  /* The shape swept from where it is to (dx, dy). Straight and 45 degree sweeps double up (about ten copies). Any other
     direction steps a pixel at a time along its long side; the short side moves in quarter pixels, from four copies
     made once, so the walls of the block stay smooth. */
  function sweep(src, dx, dy, fast) {
    dx = Math.round(dx); dy = Math.round(dy);
    var ax = Math.abs(dx), ay = Math.abs(dy), c = copy(src), x = c.getContext('2d'), n = Math.max(ax, ay), i;
    if (!n) return c;
    if (!ax || !ay || ax === ay) {
      var ux = dx > 0 ? 1 : dx < 0 ? -1 : 0, uy = dy > 0 ? 1 : dy < 0 ? -1 : 0, have = 1;
      while (have < n + 1) { var k = Math.min(have, n + 1 - have); x.drawImage(c, ux * k, uy * k); have += k; }
      return c;
    }
    var Q = fast ? 1 : 4, wide = ax >= ay, slope = wide ? dy / ax : dx / ay, sg = wide ? (dx > 0 ? 1 : -1) : (dy > 0 ? 1 : -1), phases = [src];
    for (i = 1; i < Q; i++) { var pc = W.canvas(src.width, src.height); pc.getContext('2d').drawImage(src, wide ? 0 : i / Q, wide ? i / Q : 0); phases.push(pc); }
    for (i = 1; i <= n; i++) {
      var m = Math.round(i * slope * Q), whole = Math.floor(m / Q), ph = m - whole * Q;
      x.drawImage(phases[ph], wide ? sg * i : whole, wide ? whole : sg * i);
    }
    return c;
  }
  /* Bend the picture: every column moves up or down by dyAt(x), part pixels blended. Done on the pixels directly:
     thousands of one-pixel-wide copies are far slower. */
  function bend(src, outH, dyAt) {
    var w = src.width, h = src.height, sd = src.getContext('2d').getImageData(0, 0, w, h).data, out = W.canvas(w, outH), ox = out.getContext('2d');
    var img = ox.createImageData(w, outH), d = img.data, x, y, i0, f, a0, a1, a, p, q, o, sy;
    for (x = 0; x < w; x++) {
      var dy = dyAt(x + 0.5), whole = Math.floor(dy);
      f = 1 - (dy - whole);                       /* how much of the lower source pixel */
      if (f >= 1) { f = 0; } else whole += 1;
      for (y = 0; y < outH; y++) {
        sy = y - whole; o = (y * w + x) * 4;
        p = sy >= 0 && sy < h ? (sy * w + x) * 4 : -1; q = sy + 1 >= 0 && sy + 1 < h ? ((sy + 1) * w + x) * 4 : -1;
        a0 = p < 0 ? 0 : sd[p + 3] * (1 - f); a1 = q < 0 || !f ? 0 : sd[q + 3] * f; a = a0 + a1;
        if (a < 0.5) continue;
        if (!a1) { d[o] = sd[p]; d[o + 1] = sd[p + 1]; d[o + 2] = sd[p + 2]; }
        else if (!a0) { d[o] = sd[q]; d[o + 1] = sd[q + 1]; d[o + 2] = sd[q + 2]; }
        else { d[o] = (sd[p] * a0 + sd[q] * a1) / a; d[o + 1] = (sd[p + 1] * a0 + sd[q + 1] * a1) / a; d[o + 2] = (sd[p + 2] * a0 + sd[q + 2] * a1) / a; }
        d[o + 3] = a;
      }
    }
    ox.putImageData(img, 0, 0);
    return out;
  }
  /* fill the small gaps the outline closes off, so the silhouette is one shape */
  function fillHoles(sil, colour, reach, fast) {
    var s = Math.min(1, (fast ? 320 : 760) / Math.max(sil.width, sil.height)), w = Math.max(2, Math.round(sil.width * s)), h = Math.max(2, Math.round(sil.height * s));
    var sc = W.canvas(w, h), sx = sc.getContext('2d');
    sx.drawImage(sil, 0, 0, w, h);
    var img = sx.getImageData(0, 0, w, h), d = img.data, n = w * h, solid = new Uint8Array(n), lab = new Int32Array(n), i, q = new Int32Array(n), qh, qt, p, c, r;
    for (i = 0; i < n; i++) solid[i] = d[i * 4 + 3] >= 128 ? 1 : 0;
    function flood(start, id) {
      var count = 0; qh = 0; qt = 0; q[qt++] = start; lab[start] = id;
      while (qh < qt) {
        p = q[qh++]; count++; c = p % w; r = (p - c) / w;
        if (c > 0 && !solid[p - 1] && !lab[p - 1]) { lab[p - 1] = id; q[qt++] = p - 1; }
        if (c < w - 1 && !solid[p + 1] && !lab[p + 1]) { lab[p + 1] = id; q[qt++] = p + 1; }
        if (r > 0 && !solid[p - w] && !lab[p - w]) { lab[p - w] = id; q[qt++] = p - w; }
        if (r < h - 1 && !solid[p + w] && !lab[p + w]) { lab[p + w] = id; q[qt++] = p + w; }
      }
      return count;
    }
    for (c = 0; c < w; c++) { if (!solid[c] && !lab[c]) flood(c, 1); i = (h - 1) * w + c; if (!solid[i] && !lab[i]) flood(i, 1); }
    for (r = 0; r < h; r++) { i = r * w; if (!solid[i] && !lab[i]) flood(i, 1); i = r * w + w - 1; if (!solid[i] && !lab[i]) flood(i, 1); }
    /* distance to the nearest solid pixel (two passes), to tell a narrow gap from an open counter */
    var dist = new Float32Array(n), big = 1e6;
    for (i = 0; i < n; i++) dist[i] = solid[i] ? 0 : big;
    for (r = 0; r < h; r++) for (c = 0; c < w; c++) { i = r * w + c; if (!dist[i]) continue; if (c > 0) dist[i] = Math.min(dist[i], dist[i - 1] + 1); if (r > 0) { dist[i] = Math.min(dist[i], dist[i - w] + 1); if (c > 0) dist[i] = Math.min(dist[i], dist[i - w - 1] + 1.414); if (c < w - 1) dist[i] = Math.min(dist[i], dist[i - w + 1] + 1.414); } }
    for (r = h - 1; r >= 0; r--) for (c = w - 1; c >= 0; c--) { i = r * w + c; if (!dist[i]) continue; if (c < w - 1) dist[i] = Math.min(dist[i], dist[i + 1] + 1); if (r < h - 1) { dist[i] = Math.min(dist[i], dist[i + w] + 1); if (c < w - 1) dist[i] = Math.min(dist[i], dist[i + w + 1] + 1.414); if (c > 0) dist[i] = Math.min(dist[i], dist[i + w - 1] + 1.414); } }
    var id = 2, fill = new Uint8Array(n), any = false, lim = reach * s + 1, j;
    for (i = 0; i < n; i++) {
      if (solid[i] || lab[i]) continue;
      var cnt = flood(i, id), mx = 0;
      for (j = 0; j < cnt; j++) if (dist[q[j]] > mx) mx = dist[q[j]];
      if (mx <= lim) { for (j = 0; j < cnt; j++) fill[q[j]] = 1; any = true; }
      id++;
    }
    if (!any) return;
    var rgb = W.rgb(colour);
    for (i = 0; i < n; i++) {
      c = i % w; r = (i - c) / w;
      var on = fill[i] || (c > 0 && fill[i - 1]) || (c < w - 1 && fill[i + 1]) || (r > 0 && fill[i - w]) || (r < h - 1 && fill[i + w]);
      d[i * 4] = rgb[0]; d[i * 4 + 1] = rgb[1]; d[i * 4 + 2] = rgb[2]; d[i * 4 + 3] = on ? 255 : 0;
    }
    sx.putImageData(img, 0, 0);
    var x = sil.getContext('2d');
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-over'; x.imageSmoothingEnabled = true;
    x.drawImage(sc, 0, 0, sil.width, sil.height);
    x.restore();
  }

  /* ---------- Drawing ---------- */
  function draw(spec, env, face) {
    var T0 = performance.now(), TT = []; function tick(n) { TT.push(n + ':' + Math.round(performance.now() - T0)); T0 = performance.now(); }
    var L = layout(spec, face), fast = !!env.fast, size = env.size; tick('layout');
    var tilt = clamp(W.num(spec.tilt, 0), -20, 20), rho = -tilt * PI / 180, cs = Math.cos(rho), sn = Math.sin(rho);
    var t = clamp(W.num(spec.outlineW, 5), 0, 12), style = spec.shadowStyle, depth = clamp(W.num(spec.depth, 12), 0, 40);
    if (style !== 'solid' && style !== 'gap' && style !== 'soft') { style = 'none'; depth = 0; }
    var ang = W.num(spec.angle, 45) * PI / 180, sx = Math.cos(ang) * depth, sy = Math.sin(ang) * depth;
    var gapW = style === 'gap' ? Math.max(1.4, t * 0.4 + 0.9) : 0;
    if (style === 'gap') { var dd = Math.max(depth, gapW * 2.2); sx = Math.cos(ang) * dd; sy = Math.sin(ang) * dd; }
    var blur = style === 'soft' ? depth * 0.45 + 1 : 0;
    var block = style === 'solid' || style === 'gap', ground = spec.bgOn && block ? Math.min(depth * 0.3, 5) : 0;
    var gx = Math.cos(ang) * ground, gy = Math.sin(ang) * ground;

    /* the box of the tilted (and bent) ink */
    var pts = L.pts, i, x, y, rx0 = 1e9, rx1 = -1e9, all = [pts];
    L.swashes.forEach(function (s) { all.push(s.pts); });
    all.forEach(function (a) { for (i = 0; i < a.length; i += 2) { x = a[i] * cs - a[i + 1] * sn; if (x < rx0) rx0 = x; if (x > rx1) rx1 = x; } });
    if (rx1 < rx0) { rx0 = -50; rx1 = 50; all = [[-50, -40, 50, 10]]; }
    var xc = (rx0 + rx1) / 2, hw = Math.max(1, (rx1 - rx0) / 2), A = clamp(W.num(spec.arch, 0), -60, 60) / 100 * 0.22 * hw * 2;
    function dyU(xr) { var u = clamp((xr - xc) / hw, -1.1, 1.1); return -A * (1 - u * u); }
    var bx0 = 1e9, bx1 = -1e9, by0 = 1e9, by1 = -1e9;
    all.forEach(function (a) { for (i = 0; i < a.length; i += 2) { x = a[i] * cs - a[i + 1] * sn; y = a[i] * sn + a[i + 1] * cs + dyU(x); if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; } });
    var e = t + 1 + Math.abs(A) * 0.06, mL = e + Math.max(0, -(sx + gx)) + blur * 1.6, mR = e + Math.max(0, sx + gx) + blur * 1.6, mT = e + Math.max(0, -(sy + gy)) + blur * 1.6, mB = e + Math.max(0, sy + gy) + blur * 1.6;
    var cwU = bx1 - bx0 + mL + mR, chU = by1 - by0 + mT + mB;
    var pad = Math.round(size * (spec.bgOn ? 0.075 : 0.012)), k = (size - pad * 2) / Math.max(cwU, chU);
    var cw = Math.round(cwU * k + pad * 2), ch = Math.round(chU * k + pad * 2);
    var Apx = A * k, off = Math.max(0, -Apx), preH = A ? Math.ceil(ch + Math.abs(Apx)) : ch;
    var tx = (mL - bx0) * k + pad, ty = (mT - by0) * k + pad + off;
    function prep(cv) { var c = cv.getContext('2d'); c.setTransform(k * cs, k * sn, -k * sn, k * cs, tx, ty); c.lineJoin = 'round'; c.lineCap = 'round'; c.textBaseline = 'alphabetic'; return c; }

    /* the face: letters and swashes in their colours */
    var fill = spec.fill, fill2 = spec.fill2, fs = spec.fillStyle;
    var face1 = W.canvas(cw, preH), fx = prep(face1);
    function paintOf(c, row) {
      if (fs !== 'blend') return fill;
      var g = row.big ? c.createLinearGradient(0, row.Y - row.size * 0.74, 0, row.Y + row.size * 0.1) : c.createLinearGradient(0, row.Y - row.capH, 0, row.Y);
      g.addColorStop(0, fill); g.addColorStop(0.42, fill); g.addColorStop(1, fill2);
      return g;
    }
    L.rows.forEach(function (row) { var p = paintOf(fx, row); fx.fillStyle = p; fx.strokeStyle = p; paintRow(fx, row, row.X, row.Y, 0); });
    L.swashes.forEach(function (s) { fx.fillStyle = paintOf(fx, s.row); s.paths.forEach(function (p) { fx.fill(p); }); });

    tick('face');
    /* the silhouette: the same shapes with the outline stroked on, round joins */
    var sil = W.canvas(cw, preH), sx2 = prep(sil);
    sx2.fillStyle = spec.outline; sx2.strokeStyle = spec.outline;
    L.rows.forEach(function (row) { paintRow(sx2, row, row.X, row.Y, t); });
    L.swashes.forEach(function (s) { sx2.lineWidth = 2 * t; s.paths.forEach(function (p) { if (t > 0.01) sx2.stroke(p); sx2.fill(p); }); });

    tick('sil');
    if (A) {
      var xcP = (xc - bx0 + mL) * k + pad, hwP = hw * k, dyP = function (px) { var u = clamp((px - xcP) / hwP, -1.1, 1.1); return -Apx * (1 - u * u) - off; };
      face1 = bend(face1, ch, dyP);
      sil = bend(sil, ch, dyP);
    }
    tick('bend'); var nDir = fast ? 8 : 16;
    /* close the narrow gaps between letters and lines, then fill what the outline shuts in */
    if (t >= 1.5) {
      var rc = Math.min(t * 0.9, 7) * k;
      if (rc >= 1.5) { var closed = shrink(grow(sil, rc, nDir), rc, nDir), cx2 = closed.getContext('2d'); cx2.drawImage(sil, 0, 0); sil = closed; } tick('close');
      fillHoles(sil, spec.outline, t * 2.1 * k, fast); tick('holes');
    }

    /* inside the letters: a highlight on the lit side, or a line all the way round */
    if (fs === 'shine' || fs === 'inline') {
      var e1 = (fs === 'shine' ? 1.7 : 2.3) * k, lw = (fs === 'shine' ? 2.1 : 1.35) * k, inner = shrink(face1, e1, fast ? 8 : 12), ix = inner.getContext('2d');
      ix.globalCompositeOperation = 'destination-out';
      if (fs === 'shine') ix.drawImage(inner, Math.max(1, Math.round(lw * 0.8)), Math.max(1, Math.round(lw)));
      else ix.drawImage(shrink(inner, lw, fast ? 8 : 12), 0, 0);
      tint(inner, fill2);
      var f2 = face1.getContext('2d');
      f2.setTransform(1, 0, 0, 1, 0, 0); f2.globalCompositeOperation = 'source-atop'; f2.drawImage(inner, 0, 0); f2.globalCompositeOperation = 'source-over';
    }

    tick('inner'); var out = W.canvas(cw, ch), o = out.getContext('2d');
    if (spec.bgOn) { o.fillStyle = spec.bg; o.fillRect(0, 0, cw, ch); }
    if (block && depth > 0.2) {
      var dxp = Math.round(sx * k), dyp = Math.round(sy * k), sh = tint(sweep(sil, dxp, dyp, fast), spec.shadow), hx = sh.getContext('2d');
      tick('sweep'); if (!gapW && t >= 1.5) fillHoles(sh, spec.shadow, t * 1.6 * k, fast);
      if (gapW) {
        var g = gapW * k;
        hx.globalCompositeOperation = 'destination-out';
        hx.drawImage(sil, 0, 0);
        ring(nDir, g, function (dx, dy) { hx.drawImage(sil, dx, dy); });
        hx.globalCompositeOperation = 'source-over';
      }
      if (ground > 0.3) { o.save(); o.shadowColor = W.alpha(W.darken(spec.bg, 0.55), 0.3); o.shadowBlur = 0; o.shadowOffsetX = Math.round(gx * k); o.shadowOffsetY = Math.round(gy * k); o.drawImage(sh, 0, 0); o.restore(); }
      else o.drawImage(sh, 0, 0);
    } else if (style === 'soft' && depth > 0.2) {
      o.save(); o.shadowColor = W.alpha(spec.shadow, 0.5); o.shadowBlur = blur * k; o.shadowOffsetX = sx * k; o.shadowOffsetY = sy * k; o.drawImage(sil, 0, 0); o.restore();
    }
    o.drawImage(sil, 0, 0);
    o.drawImage(face1, 0, 0); tick('compose'); if (window.__waq) console.log(TT.join(' '));
    return out;
  }

  /* ---------- The colour sets control: one press sets letters, outline, shadow and backdrop together ---------- */
  function mountSets(host, api) {
    var d = host.ownerDocument || document, box = d.createElement('div'), btns = [];
    box.className = 'wa-strips';
    SETS.forEach(function (p) {
      var b = d.createElement('button'), bar = d.createElement('span'), nm = d.createElement('span'), cols = [p.bg, p.fill, p.outline, p.shadow];
      b.type = 'button'; b.className = 'wa-strip'; b.title = p.name;
      bar.className = 'wa-strip-bar';
      bar.style.background = 'linear-gradient(90deg, ' + cols.map(function (c, i) { return c + ' ' + (i * 25) + '% ' + ((i + 1) * 25) + '%'; }).join(', ') + ')';
      nm.className = 'wa-strip-name'; nm.textContent = p.name;
      b.appendChild(bar); b.appendChild(nm);
      b.onclick = function () { api.set(setPatch(p), true); };
      box.appendChild(b); btns.push(b);
    });
    host.appendChild(box);
    function update(s) { SETS.forEach(function (p, i) { var on = s.bg === p.bg && s.fill === p.fill && s.outline === p.outline && s.shadow === p.shadow; btns[i].classList.toggle('is-on', on); btns[i].setAttribute('aria-pressed', on ? 'true' : 'false'); }); }
    update(api.spec());
    return { update: update, destroy: function () { box.remove(); } };
  }

  var DEFAULTS = {
    text: 'Made with love', seed: 7, font: 'Pacifico', smallFont: 'Montserrat', smallWords: true, smallSize: 30, swash: 'lots', tilt: 8, more: false, spacing: 0, lineGap: 0, arch: 0,
    fillStyle: 'flat', outlineW: 6, shadowStyle: 'solid', depth: 13, angle: 45,
    fill: '#FFFFFF', fill2: '#FFD9A0', outline: '#141210', shadow: '#141210', bgOn: true, bg: '#FF6A13'
  };
  function shadowOn(s) { return s.shadowStyle !== 'none'; }

  W.define({
    id: 'quote',
    defaults: DEFAULTS,
    controls: [
      { id: 'text', type: 'text', label: 'Words', group: 'Words', rows: 3, max: 200, placeholder: 'Type a few words', help: 'Press Enter to start a new line.' },
      { id: 'smallWords', type: 'toggle', label: 'Small joining words', group: 'Words', help: 'Sets words like and, or, the and your small, between the big lines.' },
      { id: 'font', type: 'font', label: 'Lettering', group: 'Letters', options: FONTS, help: 'Any font works. Chunky scripts look most like a poster.' },
      { id: 'smallFont', type: 'font', label: 'Small words font', group: 'Letters', options: ['Montserrat', 'Bebas Neue', 'Oswald', 'Archivo Black', 'Loudline'], when: function (s) { return s.smallWords; } },
      { id: 'swash', type: 'select', label: 'Curls and swashes', group: 'Letters', options: [['none', 'None'], ['some', 'A little'], ['lots', 'Lots']] },
      { id: 'seed', type: 'seed', label: 'Shuffle the curls', group: 'Letters', when: function (s) { return s.swash !== 'none'; } },
      { id: 'tilt', type: 'range', label: 'Tilt', group: 'Letters', min: -15, max: 15, step: 1, unit: '°' },
      { id: 'more', type: 'toggle', label: 'More settings', group: 'Letters', help: 'Spacing, line gap, arch, small word size and shadow direction.' },
      { id: 'spacing', type: 'range', label: 'Letter spacing', group: 'Letters', min: -4, max: 12, step: 0.5, when: function (s) { return s.more; } },
      { id: 'lineGap', type: 'range', label: 'Line gap', group: 'Letters', min: -10, max: 30, step: 1, when: function (s) { return s.more; } },
      { id: 'arch', type: 'range', label: 'Arch', group: 'Letters', min: -50, max: 50, step: 1, when: function (s) { return s.more; } },
      { id: 'smallSize', type: 'range', label: 'Small word size', group: 'Letters', min: 18, max: 46, step: 1, when: function (s) { return s.more && s.smallWords; } },
      { id: 'fillStyle', type: 'select', label: 'Letter fill', group: 'Look', options: [['flat', 'Flat'], ['blend', 'Blend'], ['shine', 'Shine'], ['inline', 'Inner line']] },
      { id: 'outlineW', type: 'range', label: 'Outline thickness', group: 'Look', min: 0, max: 10, step: 0.5 },
      { id: 'shadowStyle', type: 'select', label: 'Shadow', group: 'Look', options: [['solid', 'Block'], ['gap', 'With a gap'], ['soft', 'Soft'], ['none', 'None']] },
      { id: 'depth', type: 'range', label: 'Shadow depth', group: 'Look', min: 2, max: 30, step: 1, when: shadowOn },
      { id: 'angle', type: 'range', label: 'Shadow direction', group: 'Look', min: 0, max: 360, step: 5, unit: '°', when: function (s) { return s.more && shadowOn(s); } },
      { id: 'colourSet', type: 'custom', label: 'Colour set', group: 'Colours', help: 'Sets the letters, outline, shadow and backdrop together.', mount: mountSets },
      { id: 'fill', type: 'color', label: 'Letters', group: 'Colours' },
      { id: 'fill2', type: 'color', label: 'Second colour', group: 'Colours', when: function (s) { return s.fillStyle !== 'flat'; } },
      { id: 'outline', type: 'color', label: 'Outline', group: 'Colours' },
      { id: 'shadow', type: 'color', label: 'Shadow', group: 'Colours', when: shadowOn },
      { id: 'bgOn', type: 'toggle', label: 'Backdrop', group: 'Backdrop' },
      { id: 'bg', type: 'color', label: 'Backdrop colour', group: 'Backdrop', when: function (s) { return s.bgOn; } }
    ],
    presets: [
      { id: 'orange', name: 'Orange pop', spec: Object.assign({ font: 'Pacifico', swash: 'lots', seed: 7 }, setPatch(setById('orange'))) },
      { id: 'coral', name: 'Coral and navy', spec: Object.assign({ font: 'Lobster', swash: 'lots', seed: 12, depth: 17, outlineW: 6.5, tilt: 7 }, setPatch(setById('coral'))) },
      { id: 'mint', name: 'Mint diner', spec: Object.assign({ font: 'Shrikhand', swash: 'some', seed: 3, fillStyle: 'blend', shadowStyle: 'gap', depth: 11, tilt: 5 }, setPatch(setById('mint'))) },
      { id: 'sunny', name: 'Sunny side', spec: Object.assign({ font: 'Galada', swash: 'lots', seed: 21, depth: 12, tilt: 9 }, setPatch(setById('sunny'))) },
      { id: 'night', name: 'Late show', spec: Object.assign({ font: 'Kaushan Script', swash: 'lots', seed: 5, fillStyle: 'blend', depth: 10, tilt: 8 }, setPatch(setById('night'))) },
      { id: 'gum', name: 'Bubblegum', spec: Object.assign({ font: 'Pacifico', swash: 'some', seed: 9, fillStyle: 'inline', depth: 10, tilt: 4 }, setPatch(setById('gum'), { fill2: '#F0559A' })) },
      { id: 'camp', name: 'Camp fire', spec: Object.assign({ font: 'Gildmore', swash: 'some', seed: 4, tilt: 0, arch: 22, depth: 9, outlineW: 5 }, setPatch(setById('camp'))) },
      { id: 'sea', name: 'Sea side', spec: Object.assign({ font: 'Yellowtail', swash: 'lots', seed: 15, depth: 11, tilt: 10 }, setPatch(setById('sea'))) },
      { id: 'sticker', name: 'Clear sticker', spec: Object.assign({ font: 'Lobster', swash: 'some', seed: 8, fillStyle: 'shine', shadowStyle: 'soft', depth: 8, tilt: 6 }, setPatch(setById('paper')), { bgOn: false, fill2: '#FFD0C2' }) }
    ],
    randomise: function (spec, rnd) {
      function pick(a) { return a[Math.floor(rnd() * a.length) % a.length]; }
      var set = pick(SETS), fs = pick(['flat', 'flat', 'flat', 'blend', 'blend', 'shine', 'inline']), sh = pick(['solid', 'solid', 'solid', 'solid', 'gap', 'soft']);
      var p = setPatch(set);
      /* a line inside the letters has to show on them */
      if ((fs === 'shine' || fs === 'inline') && W.contrast(p.fill, p.fill2) < 1.6) p.fill2 = W.contrast(p.fill, p.outline) > 6 ? W.mix(p.fill, p.outline, 0.45) : W.lighten(p.fill, 0.6);
      if (sh === 'gap' && p.shadow === p.outline && !spec.bgOn) sh = 'solid';
      return Object.assign(p, {
        font: pick(FONTS), swash: pick(['lots', 'lots', 'some', 'some', 'none']), seed: 1 + Math.floor(rnd() * 9000), fillStyle: fs, shadowStyle: sh,
        tilt: pick([0, 4, 6, 8, 8, 10, -4]), arch: pick([0, 0, 0, 0, 14, -10]), outlineW: pick([4.5, 5, 6, 6, 7]), depth: sh === 'soft' ? pick([6, 8, 10]) : pick([8, 10, 12, 14, 17]),
        angle: pick([45, 45, 50, 60, 90, 135])
      });
    },
    render: function (spec, env) {
      var face = faceOf(spec.font), small = smallFaceOf(spec.smallFont);
      return Promise.all([W.font(face.family, face.w, face.italic), W.font(small.family, small.w, small.italic)]).then(function () { SMALL = small; try { return draw(spec, env, face); } finally { SMALL = SMALL_FACE; } });
    }
  });
})();

/* JustEdit: Combine shapes, the geometry (docs/VECTOR.md). Unite, Subtract, Intersect and Exclude on vector paths.
   Loaded on demand (module 'vectorbool' in le-studio-lazy.js); le-studio-combine.js is the studio side. No DOM, nothing
   stored or fetched, no library: it runs the same in a page, a worker or Node.

   Public: window.LE.vector.boolean(op, shapes, opts) → paths
     op      'unite' | 'subtract' | 'intersect' | 'exclude'
     shapes  [paths, paths, …] bottom to top; each is the working form of le-vector.js (a list of { closed, pts: [{ x, y,
             hi, ho }] }) in page coordinates and is one filled region. An open path counts as closed by a straight side.
             subtract removes every later shape from the first; intersect keeps what all share; exclude keeps what an odd
             number of shapes cover.
     opts    { rules: ['evenodd' | 'nonzero', …] per shape (default even-odd), tolerance (how closely curves are followed
             while finding crossings, default scaled to the shapes' size), maxEdges (default 12000), stats: {} to fill in }
     returns closed paths in the same form, ready for LE.vector.toLayer (even-odd: holes are their own loops, wound the
             other way), or [] when nothing is left.
   LE.vector.boolean.area(paths, tol) → the area of a result (its loops are wound so that signed areas add up).

   How it works
   1. Every side of every shape is cut into short straight pieces (curves within `tolerance`); each piece remembers the side
      it came from and where along it (t), so the answer is built from the original curves, not from the pieces.
   2. Points snap to a fine whole-number grid (the shapes' size / 2^22), which makes "on this line" an exact test.
   3. Pieces are split wherever they cross, touch or overlap (sorted by x so only neighbours are compared), and wherever a
      corner sits within half a grid cell of another piece. This repeats until nothing splits, so afterwards two pieces are
      either the same piece or stay at least half a cell apart.
   4. Equal pieces merge into one that knows how often each shape runs along it, and in which direction.
   5. For each piece, a point one eighth of a cell to its left is tested against every shape (a ray to the right, counted
      per shape). The right side differs by exactly the piece's own counts. The piece is kept only when the answer to
      "is this in the result?" differs between its sides, turned so the result is on its left.
   6. Kept pieces chain into closed loops (at a meeting point the loop keeps the same region on its left); loops that touch
      themselves are cut into simple ones; slivers thinner than the curve tolerance go.
   7. Each loop is written back as anchors: a run of pieces from one original side becomes that side's exact sub-curve
      (pinned to the loop's corners), and straight runs in one line become one straight side.
   A huge input is followed more coarsely (and, past that, simplified and refitted) rather than freezing the page. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  var V = LE.vector = LE.vector || {};   /* le-vector.js may load before or after this file */
  if (V.boolean) return;

  var CELLS = 4194304;            /* 2^22 grid cells across the shapes */
  var VKEY = 8388608;             /* 2^23: a vertex key is x * VKEY + y */
  var EKEY = 67108864;            /* 2^26: an edge key is lowId * EKEY + highId */
  var MAX_EDGES = 12000, MAX_PASSES = 10;
  var OPS = { unite: 1, subtract: 1, intersect: 1, exclude: 1 };
  function now() { return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now(); }
  function fin(v) { return typeof v === 'number' && isFinite(v); }

  /* ---------- 1. Shapes → sides ---------- */
  function sides(shapes) {
    var paths = [], x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, count = 0;
    function see(x, y) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    (shapes || []).forEach(function (shape, k) {
      (Array.isArray(shape) ? shape : []).forEach(function (p) {
        var pts = p && p.pts, i, ok = true;
        if (!pts || !pts.length) return;
        for (i = 0; i < pts.length && ok; i++) {
          var q = pts[i];
          ok = !!q && fin(q.x) && fin(q.y) && (!q.hi || (fin(q.hi[0]) && fin(q.hi[1]))) && (!q.ho || (fin(q.ho[0]) && fin(q.ho[1])));
        }
        if (!ok) return;
        var n = pts.length, closed = !!p.closed, list = [];
        if (n === 1 && !(closed && (pts[0].hi || pts[0].ho))) return;
        for (i = 0; i < n; i++) {
          var a = pts[i], b = pts[(i + 1) % n];
          var gap = !closed && i === n - 1;   /* the straight side that closes an open path */
          var c1 = !gap && a.ho ? a.ho : null, c2 = !gap && b.hi ? b.hi : null;
          var s = { k: k, line: !c1 && !c2, n: 1, x0: a.x, y0: a.y, x1: c1 ? c1[0] : a.x, y1: c1 ? c1[1] : a.y, x2: c2 ? c2[0] : b.x, y2: c2 ? c2[1] : b.y, x3: b.x, y3: b.y };
          see(s.x0, s.y0); see(s.x3, s.y3);
          if (!s.line) { see(s.x1, s.y1); see(s.x2, s.y2); }
          list.push(s);
        }
        count += list.length;
        paths.push(list);
      });
    });
    return { paths: paths, count: count, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  function pieces(s, tol) {
    if (s.line) return 1;
    var ax = s.x0 - 2 * s.x1 + s.x2, ay = s.y0 - 2 * s.y1 + s.y2, bx = s.x1 - 2 * s.x2 + s.x3, by = s.y1 - 2 * s.y2 + s.y3;
    var worst = Math.sqrt(Math.max(ax * ax + ay * ay, bx * bx + by * by));
    return Math.min(400, Math.max(1, Math.ceil(Math.sqrt(0.75 * worst / tol))));
  }
  /* Fewer points on a closed line (Ramer-Douglas-Peucker), for inputs too large to follow side by side. */
  function thin(pts, eps) {
    var n = pts.length;
    if (n < 4) return pts;
    var far = 0, best = -1, i;
    for (i = 1; i < n; i++) { var d0 = (pts[i][0] - pts[0][0]) * (pts[i][0] - pts[0][0]) + (pts[i][1] - pts[0][1]) * (pts[i][1] - pts[0][1]); if (d0 > best) { best = d0; far = i; } }
    var ring = pts.concat([pts[0]]), keep = new Uint8Array(n + 1), stack = [[0, far], [far, n]], e2 = eps * eps;
    keep[0] = keep[far] = keep[n] = 1;
    while (stack.length) {
      var r = stack.pop(), a = ring[r[0]], b = ring[r[1]], dx = b[0] - a[0], dy = b[1] - a[1], len = dx * dx + dy * dy, worst = e2, at = -1;
      for (i = r[0] + 1; i < r[1]; i++) {
        var t = len ? Math.max(0, Math.min(1, ((ring[i][0] - a[0]) * dx + (ring[i][1] - a[1]) * dy) / len)) : 0;
        var ex = a[0] + t * dx - ring[i][0], ey = a[1] + t * dy - ring[i][1], dd = ex * ex + ey * ey;
        if (dd > worst) { worst = dd; at = i; }
      }
      if (at > 0) { keep[at] = 1; stack.push([r[0], at], [at, r[1]]); }
    }
    return pts.filter(function (_, j) { return keep[j]; });
  }

  /* ---------- 3. Split where pieces cross, touch or overlap ---------- */
  function splitPass(E) {
    var n = E.ax.length, i, j, ii, jj;
    var lox = new Int32Array(n), hix = new Int32Array(n), loy = new Int32Array(n), hiy = new Int32Array(n), order = new Array(n);
    var AX = E.ax, AY = E.ay, BX = E.bx, BY = E.by;
    for (i = 0; i < n; i++) {
      lox[i] = AX[i] < BX[i] ? AX[i] : BX[i]; hix[i] = AX[i] < BX[i] ? BX[i] : AX[i];
      loy[i] = AY[i] < BY[i] ? AY[i] : BY[i]; hiy[i] = AY[i] < BY[i] ? BY[i] : AY[i];
      order[i] = i;
    }
    order.sort(function (p, q) { return lox[p] - lox[q]; });
    var cuts = new Array(n), any = false;
    function cut(e, x, y) { (cuts[e] || (cuts[e] = [])).push(x, y); any = true; }
    for (ii = 0; ii < n; ii++) {
      i = order[ii];
      var ax = AX[i], ay = AY[i], bx = BX[i], by = BY[i], ex = bx - ax, ey = by - ay, le = ex * ex + ey * ey, top = hix[i], lo = loy[i], hi = hiy[i];
      for (jj = ii + 1; jj < n; jj++) {
        j = order[jj];
        if (lox[j] > top) break;
        if (loy[j] > hi || hiy[j] < lo) continue;
        var cx = AX[j], cy = AY[j], dx = BX[j], dy = BY[j], fx = dx - cx, fy = dy - cy, lf = fx * fx + fy * fy;
        var d1 = ex * (cy - ay) - ey * (cx - ax), d2 = ex * (dy - ay) - ey * (dx - ax);
        var d3 = fx * (ay - cy) - fy * (ax - cx), d4 = fx * (by - cy) - fy * (bx - cx);
        var hit = false, t;
        /* a corner on (or within half a cell of) the other piece: that piece gets a corner there too */
        if (4 * d1 * d1 < le) { t = (cx - ax) * ex + (cy - ay) * ey; if (t > 0 && t < le) { cut(i, cx, cy); hit = true; } }
        if (4 * d2 * d2 < le) { t = (dx - ax) * ex + (dy - ay) * ey; if (t > 0 && t < le) { cut(i, dx, dy); hit = true; } }
        if (4 * d3 * d3 < lf) { t = (ax - cx) * fx + (ay - cy) * fy; if (t > 0 && t < lf) { cut(j, ax, ay); hit = true; } }
        if (4 * d4 * d4 < lf) { t = (bx - cx) * fx + (by - cy) * fy; if (t > 0 && t < lf) { cut(j, bx, by); hit = true; } }
        if (hit) continue;
        if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
          var s = ((cx - ax) * fy - (cy - ay) * fx) / (ex * fy - ey * fx);
          var px = Math.round(ax + s * ex), py = Math.round(ay + s * ey);
          if (!((px === ax && py === ay) || (px === bx && py === by))) cut(i, px, py);
          if (!((px === cx && py === cy) || (px === dx && py === dy))) cut(j, px, py);
        }
      }
    }
    if (!any) return null;
    var out = { ax: [], ay: [], bx: [], by: [], s: [], ta: [], tb: [] };
    function put(x0, y0, x1, y1, src, t0, t1) {
      if (x0 === x1 && y0 === y1) return;
      out.ax.push(x0); out.ay.push(y0); out.bx.push(x1); out.by.push(y1); out.s.push(src); out.ta.push(t0); out.tb.push(t1);
    }
    for (i = 0; i < n; i++) {
      var c = cuts[i];
      if (!c) { put(AX[i], AY[i], BX[i], BY[i], E.s[i], E.ta[i], E.tb[i]); continue; }
      var x0 = AX[i], y0 = AY[i], vx = BX[i] - x0, vy = BY[i] - y0, len = vx * vx + vy * vy, list = [];
      for (j = 0; j < c.length; j += 2) list.push([((c[j] - x0) * vx + (c[j + 1] - y0) * vy) / len, c[j], c[j + 1]]);
      list.sort(function (p, q) { return p[0] - q[0] || p[1] - q[1] || p[2] - q[2]; });
      var lx = x0, ly = y0, lt = E.ta[i], span = E.tb[i] - E.ta[i];
      for (j = 0; j < list.length; j++) {
        var m = list[j];
        if (m[1] === lx && m[2] === ly) continue;
        var tt = E.ta[i] + Math.max(0, Math.min(1, m[0])) * span;
        put(lx, ly, m[1], m[2], E.s[i], lt, tt);
        lx = m[1]; ly = m[2]; lt = tt;
      }
      put(lx, ly, BX[i], BY[i], E.s[i], lt, E.tb[i]);
    }
    return out;
  }

  /* ---------- 7. Curves ---------- */
  function lerp(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  function halves(p, t) {
    var a = lerp(p[0], p[1], t), b = lerp(p[1], p[2], t), c = lerp(p[2], p[3], t), d = lerp(a, b, t), e = lerp(b, c, t), f = lerp(d, e, t);
    return [[p[0], a, d, f], [f, e, c, p[3]]];
  }
  /* The part of a side from t0 to t1 (backwards when t0 > t1) as a cubic. */
  function part(s, t0, t1) {
    var rev = t0 > t1, a = rev ? t1 : t0, b = rev ? t0 : t1;
    var p = [[s.x0, s.y0], [s.x1, s.y1], [s.x2, s.y2], [s.x3, s.y3]];
    if (b < 1) p = halves(p, b)[0];
    if (a > 0 && b > 0) p = halves(p, a / b)[1];
    return rev ? [p[3], p[2], p[1], p[0]] : p;
  }

  function inResult(op, wind, rules, n) {
    var k, c = 0, on;
    for (k = 0; k < n; k++) {
      on = rules[k] ? wind[k] !== 0 : (wind[k] & 1) !== 0;
      if (op === 'unite') { if (on) return true; }
      else if (op === 'intersect') { if (!on) return false; }
      else if (op === 'subtract') { if (k === 0) { if (!on) return false; } else if (on) return false; }
      else if (on) c++;
    }
    return op === 'unite' ? false : op === 'exclude' ? (c & 1) === 1 : n > 0;
  }

  function boolean(op, shapes, opts) {
    opts = opts || {};
    if (!OPS[op]) op = 'unite';
    var t0 = now(), stats = opts.stats || {};
    shapes = Array.isArray(shapes) ? shapes : [];
    var nk = shapes.length, i, j, k;
    stats.edges = 0; stats.passes = 0; stats.loops = 0; stats.coarse = false; stats.ms = 0;
    if (!nk) return [];
    var rules = new Uint8Array(nk);
    for (k = 0; k < nk; k++) rules[k] = opts.rules && opts.rules[k] === 'nonzero' ? 1 : 0;

    /* 1. sides, and how finely to follow the curves */
    var src = sides(shapes);
    if (!src.count || !(src.w > 0 || src.h > 0)) return [];
    var D = Math.max(src.w, src.h);
    var tol = fin(opts.tolerance) && opts.tolerance > 0 ? opts.tolerance : Math.min(0.1, D / 8000);   /* a tenth of a pixel at most, finer for small shapes */
    var cap = Math.max(64, Math.min(60000, Math.round(fin(opts.maxEdges) ? opts.maxEdges : MAX_EDGES)));
    var flatTol = tol, refit = 0, total = 0, guard = 0;
    var S = [];
    src.paths.forEach(function (list) { list.forEach(function (s) { S.push(s); }); });
    function count() { total = 0; for (var q = 0; q < S.length; q++) { S[q].n = pieces(S[q], flatTol); total += S[q].n; } return total; }
    while (count() > cap && S.length <= cap && guard++ < 40) { flatTol *= 2; stats.coarse = true; }
    if (S.length > cap) {
      /* more sides than the budget: each path becomes a plainer polygon, and the answer is fitted back to curves */
      var eps = tol;
      stats.coarse = true;
      for (guard = 0; guard < 40; guard++) {
        var next = [];
        src.paths.forEach(function (list) {
          var ring = thin(list.map(function (s) { return [s.x0, s.y0]; }), eps);
          if (ring.length < 3) return;
          for (var q = 0; q < ring.length; q++) { var a = ring[q], b = ring[(q + 1) % ring.length]; next.push({ k: list[0].k, line: true, n: 1, x0: a[0], y0: a[1], x1: a[0], y1: a[1], x2: b[0], y2: b[1], x3: b[0], y3: b[1] }); }
        });
        S = next;
        if (S.length <= cap) break;
        eps *= 2;
      }
      refit = eps;
      if (!S.length) return [];
    }

    /* 2. the grid */
    var g = Math.pow(2, Math.ceil(Math.log(D / CELLS) / Math.LN2));
    var ox = Math.floor(src.x / (g * 1024)) * g * 1024, oy = Math.floor(src.y / (g * 1024)) * g * 1024;
    var E = { ax: [], ay: [], bx: [], by: [], s: [], ta: [], tb: [] };
    for (i = 0; i < S.length; i++) {
      var sd = S[i], n = sd.n, px = Math.round((sd.x0 - ox) / g), py = Math.round((sd.y0 - oy) / g), pt = 0;
      for (j = 1; j <= n; j++) {
        var t = j / n, u = 1 - t, qx, qy;
        if (j === n) { qx = sd.x3; qy = sd.y3; }
        else { var w0 = u * u * u, w1 = 3 * u * u * t, w2 = 3 * u * t * t, w3 = t * t * t; qx = w0 * sd.x0 + w1 * sd.x1 + w2 * sd.x2 + w3 * sd.x3; qy = w0 * sd.y0 + w1 * sd.y1 + w2 * sd.y2 + w3 * sd.y3; }
        var gx = Math.round((qx - ox) / g), gy = Math.round((qy - oy) / g);
        if (gx !== px || gy !== py) { E.ax.push(px); E.ay.push(py); E.bx.push(gx); E.by.push(gy); E.s.push(i); E.ta.push(pt); E.tb.push(t); px = gx; py = gy; pt = t; }
      }
    }

    /* 3. split until nothing crosses */
    for (var pass = 0; pass < MAX_PASSES; pass++) {
      var split = splitPass(E);
      stats.passes = pass + 1;
      if (!split) break;
      E = split;
    }

    /* 4. one record per distinct piece: its two corners, the side it came from, and each shape's count along it */
    var vid = new Map(), VX = [], VY = [];
    function vertex(x, y) { var key = x * VKEY + y, id = vid.get(key); if (id === undefined) { id = VX.length; vid.set(key, id); VX.push(x); VY.push(y); } return id; }
    var uniq = new Map(), U = [];
    for (i = 0; i < E.ax.length; i++) {
      var va = vertex(E.ax[i], E.ay[i]), vb = vertex(E.bx[i], E.by[i]);
      if (va === vb) continue;
      var sign = 1, ta = E.ta[i], tb = E.tb[i];
      if (va > vb) { var sw = va; va = vb; vb = sw; sign = -1; sw = ta; ta = tb; tb = sw; }
      var key = va * EKEY + vb, rec = uniq.get(key), shape = S[E.s[i]].k;
      if (!rec) { rec = { a: va, b: vb, s: E.s[i], ta: ta, tb: tb, ks: [shape], ws: [sign], dir: 0, used: false }; uniq.set(key, rec); U.push(rec); }
      else { var at = rec.ks.indexOf(shape); if (at < 0) { rec.ks.push(shape); rec.ws.push(sign); } else rec.ws[at] += sign; }
    }
    U = U.filter(function (e) { for (var q = 0; q < e.ws.length; q++) if (e.ws[q]) return true; return false; });
    stats.edges = U.length;
    if (!U.length) return [];

    /* 5. which pieces bound the result */
    var maxY = 0;
    for (i = 0; i < VY.length; i++) if (VY[i] > maxY) maxY = VY[i];
    var rowsN = Math.max(1, Math.min(2048, Math.ceil(Math.sqrt(U.length) * 2))), rowH, rows, load;
    for (;;) {
      rowH = (maxY + 1) / rowsN; load = 0;
      for (i = 0; i < U.length; i++) { var e0 = U[i]; if (VY[e0.a] !== VY[e0.b]) load += Math.abs(Math.floor(VY[e0.a] / rowH) - Math.floor(VY[e0.b] / rowH)) + 1; }
      if (load <= 3000000 || rowsN === 1) break;
      rowsN = Math.max(1, rowsN >> 1);
    }
    rows = new Array(rowsN);
    for (i = 0; i < rowsN; i++) rows[i] = [];
    for (i = 0; i < U.length; i++) {
      var eu = U[i];
      if (VY[eu.a] === VY[eu.b]) continue;   /* a level piece never crosses a level ray */
      var r0 = Math.floor(Math.min(VY[eu.a], VY[eu.b]) / rowH), r1 = Math.min(rowsN - 1, Math.floor(Math.max(VY[eu.a], VY[eu.b]) / rowH));
      for (j = r0; j <= r1; j++) rows[j].push(eu);
    }
    var wind = new Int32Array(nk), kept = [];
    for (i = 0; i < U.length; i++) {
      var e = U[i], x1 = VX[e.a], y1 = VY[e.a], x2 = VX[e.b], y2 = VY[e.b], ddx = x2 - x1, ddy = y2 - y1, len = Math.sqrt(ddx * ddx + ddy * ddy);
      var sx = (x1 + x2) / 2 - ddy / len * 0.125, sy = (y1 + y2) / 2 + ddx / len * 0.125;   /* just to the left of the piece */
      for (k = 0; k < nk; k++) wind[k] = 0;
      var row = rows[Math.max(0, Math.min(rowsN - 1, Math.floor(sy / rowH)))];
      for (j = 0; j < row.length; j++) {
        var f = row[j], fy1 = VY[f.a], fy2 = VY[f.b];
        if ((fy1 > sy) === (fy2 > sy)) continue;
        var fx1 = VX[f.a];
        if (fx1 + (sy - fy1) / (fy2 - fy1) * (VX[f.b] - fx1) <= sx) continue;
        var up = fy2 > fy1 ? 1 : -1;
        for (k = 0; k < f.ks.length; k++) wind[f.ks[k]] += up * f.ws[k];
      }
      var left = inResult(op, wind, rules, nk);
      for (k = 0; k < e.ks.length; k++) wind[e.ks[k]] -= e.ws[k];
      var right = inResult(op, wind, rules, nk);
      if (left === right) continue;
      e.dir = left ? 1 : -1;   /* 1: a → b has the result on its left */
      kept.push(e);
    }
    if (!kept.length) { stats.ms = now() - t0; return []; }

    /* 6. loops */
    var outs = new Map();
    function from(e) { return e.dir > 0 ? e.a : e.b; }
    function to(e) { return e.dir > 0 ? e.b : e.a; }
    kept.forEach(function (e) { var v = from(e), l = outs.get(v); if (!l) outs.set(v, l = []); l.push(e); });
    var loops = [];
    kept.forEach(function (first) {
      if (first.used) return;
      var chain = [], cur = first, home = from(first), closed = false, steps = 0;
      while (steps++ <= kept.length) {
        cur.used = true;
        chain.push(cur);
        var v = to(cur), f0 = from(cur), rx = VX[f0] - VX[v], ry = VY[f0] - VY[v];
        var cand = outs.get(v) || [], best = null, bestA = Infinity;
        for (var c = 0; c < cand.length; c++) {
          var o = cand[c];
          if (o.used && o !== first) continue;
          var w = to(o), qx = VX[w] - VX[v], qy = VY[w] - VY[v];
          var th = Math.atan2(rx * qy - ry * qx, rx * qx + ry * qy);
          var cw = th < 0 ? -th : 2 * Math.PI - th;   /* clockwise from the way back: the first one bounds the same region */
          if (cw < bestA) { bestA = cw; best = o; }
        }
        if (!best) break;
        if (best === first) { closed = v === home; break; }
        cur = best;
      }
      if (chain.length < (closed ? 2 : 3)) return;
      /* a chain that does not close (only possible if a piece was misjudged) is closed by a straight side */
      if (!closed) chain.push({ a: to(chain[chain.length - 1]), b: home, dir: 1, s: -1, ta: 0, tb: 1 });
      /* cut a loop that passes through one point twice into simple loops */
      var stack = [], seat = new Map();
      chain.forEach(function (ed) {
        var v0 = from(ed), p = seat.get(v0);
        if (p !== undefined) {
          var loop = stack.splice(p);
          loop.forEach(function (x) { seat.delete(from(x)); });
          loops.push(loop);
        }
        seat.set(v0, stack.length);
        stack.push(ed);
      });
      if (stack.length) loops.push(stack);
    });

    /* 7. loops → anchors */
    var sliver = fin(opts.sliver) ? Math.max(0, opts.sliver) : 2 * tol, flat = 3 * g, out = [];
    function X(v) { return ox + VX[v] * g; }
    function Y(v) { return oy + VY[v] * g; }
    loops.forEach(function (loop) {
      var m = loop.length, q, area = 0, peri = 0;
      if (m < 2) return;
      for (q = 0; q < m; q++) {
        var a = from(loop[q]), b = to(loop[q]);
        area += VX[a] * VY[b] - VX[b] * VY[a];
        peri += Math.sqrt((VX[b] - VX[a]) * (VX[b] - VX[a]) + (VY[b] - VY[a]) * (VY[b] - VY[a]));
      }
      area = Math.abs(area) / 2 * g * g; peri *= g;
      if (!(area > 0) || 2 * area / peri < sliver) return;
      stats.loops++;
      if (refit) {
        var ring = loop.map(function (ed) { return [X(from(ed)), Y(from(ed))]; });
        if (V.fit) { var fitted = V.fit(ring, { closed: true, tolerance: Math.max(refit, 0.05), corner: 40 }); if (fitted && fitted.pts && fitted.pts.length > 1) { out.push({ closed: true, pts: fitted.pts }); return; } }
        out.push({ closed: true, pts: ring.map(function (p) { return { x: p[0], y: p[1], hi: null, ho: null }; }) });
        return;
      }
      /* where along its side each piece starts and ends, in the direction the loop runs */
      function t0of(ed) { return ed.dir > 0 ? ed.ta : ed.tb; }
      function t1of(ed) { return ed.dir > 0 ? ed.tb : ed.ta; }
      function joins(p, n2) {
        if (p.s < 0 || p.s !== n2.s) return false;
        var d0 = t1of(p) - t0of(p), d1 = t1of(n2) - t0of(n2);
        if ((d0 > 0) !== (d1 > 0)) return false;
        var gap = (t0of(n2) - t1of(p)) * (d0 > 0 ? 1 : -1);
        return gap > -1e-9 && gap < 1.01 / S[p.s].n;
      }
      var start = 0;
      for (q = 0; q < m; q++) if (!joins(loop[(q + m - 1) % m], loop[q])) { start = q; break; }
      var segs = [], run = null;
      for (q = 0; q < m; q++) {
        var ed = loop[(start + q) % m];
        if (run && joins(run.last, ed)) { run.last = ed; run.t1 = t1of(ed); run.b = to(ed); }
        else { run = { s: ed.s, t0: t0of(ed), t1: t1of(ed), a: from(ed), b: to(ed), last: ed }; segs.push(run); }
      }
      var parts = segs.map(function (r) {
        var p0 = [X(r.a), Y(r.a)], p3 = [X(r.b), Y(r.b)], sd2 = r.s >= 0 ? S[r.s] : null;
        if (!sd2 || sd2.line || Math.abs(r.t1 - r.t0) < 1e-12) return { p0: p0, p3: p3, c1: null, c2: null };
        var cb = part(sd2, r.t0, r.t1);
        /* pinned to the loop's own corners (they sit on the straight pieces, a hair off the curve) */
        var c1 = [cb[1][0] + p0[0] - cb[0][0], cb[1][1] + p0[1] - cb[0][1]], c2 = [cb[2][0] + p3[0] - cb[3][0], cb[2][1] + p3[1] - cb[3][1]];
        var tiny = 1e-9 * (1 + D);
        if (Math.abs(c1[0] - p0[0]) < tiny && Math.abs(c1[1] - p0[1]) < tiny && Math.abs(c2[0] - p3[0]) < tiny && Math.abs(c2[1] - p3[1]) < tiny) return { p0: p0, p3: p3, c1: null, c2: null };
        return { p0: p0, p3: p3, c1: c1, c2: c2 };
      });
      /* straight sides in one line are one side */
      var changed = true;
      while (changed && parts.length > 2) {
        changed = false;
        for (q = 0; q < parts.length && parts.length > 2; q++) {
          var A = parts[q], B = parts[(q + 1) % parts.length];
          if (A.c1 || B.c1) continue;
          var ux = B.p3[0] - A.p0[0], uy = B.p3[1] - A.p0[1], ul = Math.sqrt(ux * ux + uy * uy);
          var mx = A.p3[0] - A.p0[0], my = A.p3[1] - A.p0[1];
          if (ul < flat) continue;
          if (Math.abs(ux * my - uy * mx) / ul > flat) continue;
          if (mx * ux + my * uy <= 0 || (B.p3[0] - A.p3[0]) * ux + (B.p3[1] - A.p3[1]) * uy <= 0) continue;
          A.p3 = B.p3;
          parts.splice((q + 1) % parts.length, 1);
          changed = true;
          q--;
        }
      }
      if (parts.length < 2 || (parts.length === 2 && !parts[0].c1 && !parts[1].c1)) return;
      var pts = parts.map(function (p, ix) {
        var before = parts[(ix + parts.length - 1) % parts.length];
        return { x: p.p0[0], y: p.p0[1], hi: before.c2 ? before.c2 : null, ho: p.c1 ? p.c1 : null };
      });
      out.push({ closed: true, pts: pts });
    });
    stats.ms = now() - t0;
    return out;
  }

  /* The area of a result: its loops are wound so that outlines and holes carry opposite signs. */
  function straight(paths, tol) {
    if (V.flatten) return V.flatten(paths, tol);
    return (paths || []).map(function (p) {
      var pts = [];
      p.pts.forEach(function (a, i) {
        var b = p.pts[(i + 1) % p.pts.length];
        pts.push([a.x, a.y]);
        if (!a.ho && !b.hi) return;
        var c1 = a.ho || [a.x, a.y], c2 = b.hi || [b.x, b.y];
        for (var j = 1; j < 64; j++) { var t = j / 64, u = 1 - t; pts.push([u * u * u * a.x + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * b.x, u * u * u * a.y + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * b.y]); }
      });
      return { closed: true, pts: pts };
    });
  }
  boolean.area = function (paths, tol) {
    var sum = 0;
    straight(paths, tol || 0.02).forEach(function (p) {
      var pts = p.pts, s = 0;
      for (var i = 0, n = pts.length; i < n; i++) { var a = pts[i], b = pts[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; }
      sum += s / 2;
    });
    return Math.abs(sum);
  };
  boolean.OPS = ['unite', 'subtract', 'intersect', 'exclude'];

  V.boolean = boolean;
})();

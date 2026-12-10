/* JustEdit object remover: the pixel work around the AI model (no model, no DOM).  self.LEInpaintCore / module.exports
 *
 * Used by le-inpaint-worker.js (importScripts), le-inpaint.js (regions) and tests/inpaint.test.js (node). Everything is plain
 * typed arrays. A mask is one byte per pixel: above 127 means "remove this".
 *
 *   regions(mask, w, h, o)      groups the painted parts and gives each the square of photo the model should look at
 *   grow(mask, w, h, r)         the mask made r pixels bigger all round
 *   edge(mask, w, h, r)         0..1 blend weights: 0 outside the mask, rising to 1 over r pixels inside it
 *   resample(src, sw, sh, dw, dh, ch)   smooth resize (averages when it shrinks), Float32 out
 *   square(src, w, h, side, ch) fits a picture in the top left of a side x side square, mirrored into the rest
 *   membrane(val, w, h, ch, hole, known)   fills the hole with the smoothest surface that meets its edge (known pixels)
 *   roughness(val, w, h, hole, r)          how busy the picture is within r pixels of the hole: the strongest fine step
 *   detail(o)                   puts the photo's own fine texture and grain back into an enlarged fill
 */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.LEInpaintCore = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- masks ---------- */
  /* A pixel is on when any pixel within r of it (a square, then trimmed to a circle by a second, diagonal-free pass) is on. */
  function grow(mask, w, h, r) {
    r = Math.max(0, Math.round(r));
    var a = new Uint8Array(w * h), b = new Uint8Array(w * h), x, y, n, i;
    for (i = 0; i < a.length; i++) a[i] = mask[i] > 127 ? 255 : 0;
    if (!r) return a;
    for (y = 0; y < h; y++) {
      n = 0;
      for (x = 0; x < Math.min(r, w); x++) if (a[y * w + x]) n++;
      for (x = 0; x < w; x++) {
        if (x + r < w && a[y * w + x + r]) n++;
        if (x - r - 1 >= 0 && a[y * w + x - r - 1]) n--;
        b[y * w + x] = n ? 255 : 0;
      }
    }
    var c = new Uint8Array(w * h);
    for (x = 0; x < w; x++) {
      n = 0;
      for (y = 0; y < Math.min(r, h); y++) if (b[y * w + x]) n++;
      for (y = 0; y < h; y++) {
        if (y + r < h && b[(y + r) * w + x]) n++;
        if (y - r - 1 >= 0 && b[(y - r - 1) * w + x]) n--;
        c[y * w + x] = n ? 255 : 0;
      }
    }
    return c;
  }
  /* City-block distance to the nearest pixel outside the mask, capped at r, as 0..1. The photo's border is not "outside". */
  function edge(mask, w, h, r) {
    var out = new Float32Array(w * h), x, y, i, v;
    r = Math.max(1, Math.round(r));
    var far = r + 1;
    for (i = 0; i < out.length; i++) out[i] = mask[i] > 127 ? far : 0;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x; v = out[i];
      if (!v) continue;
      if (x > 0) v = Math.min(v, out[i - 1] + 1);
      if (y > 0) v = Math.min(v, out[i - w] + 1);
      out[i] = v;
    }
    for (y = h - 1; y >= 0; y--) for (x = w - 1; x >= 0; x--) {
      i = y * w + x; v = out[i];
      if (!v) continue;
      if (x < w - 1) v = Math.min(v, out[i + 1] + 1);
      if (y < h - 1) v = Math.min(v, out[i + w] + 1);
      out[i] = v;
    }
    for (i = 0; i < out.length; i++) out[i] = Math.min(1, out[i] / far);
    return out;
  }

  /* The painted parts, joined when they are close, each with its bounding box. */
  function parts(mask, w, h, gap) {
    var step = Math.max(1, Math.round(gap / 2)), gw = Math.ceil(w / step), gh = Math.ceil(h / step);
    var grid = new Uint8Array(gw * gh), x, y, i;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (mask[y * w + x] > 127) grid[Math.floor(y / step) * gw + Math.floor(x / step)] = 1;
    var seen = new Uint8Array(gw * gh), list = [], stack = [];
    for (i = 0; i < grid.length; i++) {
      if (!grid[i] || seen[i]) continue;
      var bx0 = gw, by0 = gh, bx1 = -1, by1 = -1;
      stack.push(i); seen[i] = 1;
      while (stack.length) {
        var p = stack.pop(), px = p % gw, py = (p - px) / gw;
        if (px < bx0) bx0 = px; if (px > bx1) bx1 = px; if (py < by0) by0 = py; if (py > by1) by1 = py;
        for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
          var nx = px + dx, ny = py + dy;
          if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
          var q = ny * gw + nx;
          if (grid[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
        }
      }
      /* the box in mask pixels, tight */
      var X0 = bx0 * step, Y0 = by0 * step, X1 = Math.min(w, (bx1 + 1) * step), Y1 = Math.min(h, (by1 + 1) * step);
      var tx0 = X1, ty0 = Y1, tx1 = X0, ty1 = Y0;
      for (y = Y0; y < Y1; y++) for (x = X0; x < X1; x++) if (mask[y * w + x] > 127) { if (x < tx0) tx0 = x; if (x + 1 > tx1) tx1 = x + 1; if (y < ty0) ty0 = y; if (y + 1 > ty1) ty1 = y + 1; }
      list.push({ x: tx0, y: ty0, w: tx1 - tx0, h: ty1 - ty0 });
    }
    return list;
  }
  function span(lo, size, want, max) {   /* a run of `want` around lo..lo+size, kept inside 0..max */
    if (want >= max) return [0, max];
    var s = Math.round(lo + size / 2 - want / 2);
    if (s < 0) s = 0;
    if (s + want > max) s = max - want;
    return [s, want];
  }
  function over(a, b) { return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h; }
  function union(a, b) { var x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x: x, y: y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }; }
  /* mask: w x h, over a photo of W x H (the mask may be smaller). Boxes out are in photo pixels.
     o.min: the smallest square to look at (the model's own size). Returns [{ hole, view }], largest first last. */
  function regions(mask, w, h, o) {
    o = o || {};
    var W = o.W || w, H = o.H || h, min = o.min || 512, kx = W / w, ky = H / h;
    var pad = o.grow || 0;
    var holes = parts(mask, w, h, Math.max(2, Math.round(Math.min(w, h) * 0.012))).map(function (b) {
      var x = Math.max(0, Math.floor(b.x * kx) - pad), y = Math.max(0, Math.floor(b.y * ky) - pad);
      return { x: x, y: y, w: Math.min(W, Math.ceil((b.x + b.w) * kx) + pad) - x, h: Math.min(H, Math.ceil((b.y + b.h) * ky) + pad) - y };
    });
    function look(b) {
      var side = Math.max(min, Math.round(Math.max(b.w, b.h) * 2.2));
      var sx = span(b.x, b.w, side, W), sy = span(b.y, b.h, side, H);
      return { x: sx[0], y: sy[0], w: sx[1], h: sy[1] };
    }
    /* Two holes whose squares see each other's hole are filled together when that does not make the square much bigger. */
    var again = true;
    while (again && holes.length > 1) {
      again = false;
      for (var i = 0; i < holes.length && !again; i++) for (var j = i + 1; j < holes.length && !again; j++) {
        var a = look(holes[i]), b = look(holes[j]), u = union(holes[i], holes[j]), lu = look(u);
        if ((over(a, holes[j]) || over(b, holes[i])) && Math.max(lu.w, lu.h) <= Math.max(a.w, a.h, b.w, b.h) * 1.35) { holes[i] = u; holes.splice(j, 1); again = true; }
      }
    }
    holes.sort(function (p, q) { return p.w * p.h - q.w * q.h; });
    return holes.map(function (b) { return { hole: b, view: look(b) }; });
  }

  /* ---------- resizing ---------- */
  function cubic(d) { return d < 1 ? (1.5 * d - 2.5) * d * d + 1 : d < 2 ? ((-0.5 * d + 2.5) * d - 4) * d + 2 : 0; }   /* Catmull-Rom: smooth when it enlarges */
  function weights(sn, dn) {
    var k = sn / dn, up = k < 1, sup = up ? 2 : k, n = Math.ceil(sup) * 2 + 1, at = new Int32Array(dn), ws = new Float32Array(dn * n);
    for (var i = 0; i < dn; i++) {
      var c = (i + 0.5) * k - 0.5, s = Math.floor(c - sup) + 1, sum = 0, j;
      at[i] = s;
      for (j = 0; j < n; j++) { var d = Math.abs(s + j - c), v = up ? cubic(d) : d < sup ? 1 - d / sup : 0; ws[i * n + j] = v; sum += v; }
      for (j = 0; j < n; j++) ws[i * n + j] /= sum || 1;
    }
    return { at: at, w: ws, n: n };
  }
  function resample(src, sw, sh, dw, dh, ch) {
    var tx = weights(sw, dw), ty = weights(sh, dh), mid = new Float32Array(dw * sh * ch), out = new Float32Array(dw * dh * ch);
    var x, y, c, k, s, v, o;
    for (y = 0; y < sh; y++) for (x = 0; x < dw; x++) for (k = 0; k < tx.n; k++) {
      v = tx.w[x * tx.n + k]; if (!v) continue;
      s = tx.at[x] + k; s = s < 0 ? 0 : s >= sw ? sw - 1 : s;
      for (c = 0; c < ch; c++) mid[(y * dw + x) * ch + c] += src[(y * sw + s) * ch + c] * v;
    }
    for (y = 0; y < dh; y++) for (k = 0; k < ty.n; k++) {
      v = ty.w[y * ty.n + k]; if (!v) continue;
      s = ty.at[y] + k; s = s < 0 ? 0 : s >= sh ? sh - 1 : s;
      var from = s * dw * ch, to = y * dw * ch;
      for (x = 0, o = dw * ch; x < o; x++) out[to + x] += mid[from + x] * v;
    }
    return out;
  }
  /* val: Float32 (ch per pixel), changed inside the hole only. First a guess from coarse to fine, then Laplace's equation
     solved over the hole by relaxation: no bumps, no texture, and no step at the edge. */
  function relax(g, ch, todo, times, hole, known) {
    var w = g.w, h = g.h, v = g.v, t, i, x, y, c, k;
    function may(q) { return !hole || hole[q] > 127 || known[q]; }   /* at full size the photo outside the known ring has no say */
    var nb = new Int32Array(todo.length * 4).fill(-1), cnt = new Uint8Array(todo.length);
    for (t = 0; t < todo.length; t++) {
      i = todo[t]; x = i % w; y = (i - x) / w; k = t * 4;
      if (x > 0 && may(i - 1)) nb[k + cnt[t]++] = i - 1;
      if (x < w - 1 && may(i + 1)) nb[k + cnt[t]++] = i + 1;
      if (y > 0 && may(i - w)) nb[k + cnt[t]++] = i - w;
      if (y < h - 1 && may(i + w)) nb[k + cnt[t]++] = i + w;
    }
    for (var it = 0; it < times; it++) for (t = 0; t < todo.length; t++) {
      if (!cnt[t]) continue;
      i = todo[t];
      for (c = 0; c < ch; c++) { var s = 0; for (k = 0; k < cnt[t]; k++) s += v[nb[t * 4 + k] * ch + c]; v[i * ch + c] += 1.5 * (s / cnt[t] - v[i * ch + c]); }
    }
  }
  function membrane(val, w, h, ch, hole, known) {
    var levels = [], lv = { w: w, h: h, v: new Float32Array(w * h * ch), k: new Float32Array(w * h) }, i, c, x, y, p;
    for (i = 0; i < w * h; i++) if (known[i] && hole[i] <= 127) { lv.k[i] = 1; for (c = 0; c < ch; c++) lv.v[i * ch + c] = val[i * ch + c]; }
    levels.push(lv);
    while (lv.w > 1 || lv.h > 1) {
      var up = { w: (lv.w + 1) >> 1, h: (lv.h + 1) >> 1 };
      up.v = new Float32Array(up.w * up.h * ch); up.k = new Float32Array(up.w * up.h);
      for (y = 0; y < lv.h; y++) for (x = 0; x < lv.w; x++) { i = y * lv.w + x; p = (y >> 1) * up.w + (x >> 1); if (lv.k[i]) { up.k[p] += lv.k[i]; for (c = 0; c < ch; c++) up.v[p * ch + c] += lv.v[i * ch + c] * lv.k[i]; } }
      for (i = 0; i < up.k.length; i++) if (up.k[i]) { for (c = 0; c < ch; c++) up.v[i * ch + c] /= up.k[i]; up.k[i] = Math.min(1, up.k[i]); }
      levels.push(up); lv = up;
    }
    for (var l = levels.length - 2; l >= 0; l--) {
      var a = levels[l], b = levels[l + 1], todo = [];
      for (y = 0; y < a.h; y++) for (x = 0; x < a.w; x++) {
        i = y * a.w + x;
        if (a.k[i]) continue;
        if (l || hole[i] > 127) todo.push(i);
        var fx = Math.max(0, Math.min(b.w - 1, (x + 0.5) / 2 - 0.5)), fy = Math.max(0, Math.min(b.h - 1, (y + 0.5) / 2 - 0.5)), x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(b.w - 1, x0 + 1), y1 = Math.min(b.h - 1, y0 + 1);
        fx -= x0; fy -= y0;
        for (c = 0; c < ch; c++) a.v[i * ch + c] = (b.v[(y0 * b.w + x0) * ch + c] * (1 - fx) + b.v[(y0 * b.w + x1) * ch + c] * fx) * (1 - fy) + (b.v[(y1 * b.w + x0) * ch + c] * (1 - fx) + b.v[(y1 * b.w + x1) * ch + c] * fx) * fy;
      }
      relax(a, ch, todo, l ? 24 : 14, l ? null : hole, l ? null : known);
    }
    for (i = 0; i < w * h; i++) if (hole[i] > 127) for (c = 0; c < ch; c++) val[i * ch + c] = levels[0].v[i * ch + c];
    return val;
  }
  /* The strongest fine step (0..255) in a ring around the hole, leaving out the top half percent. A horizon or a wall's edge
     that runs into the hole shows up here; grain, a sky's own gradient and soft cloud do not. */
  function roughness(val, w, h, hole, r) {
    var near = grow(hole, w, h, r), list = [], x, y, c;
    for (y = 2; y < h - 2; y++) for (x = 2; x < w - 2; x++) {
      var i = y * w + x;
      if (near[i] <= 127 || hole[i] > 127) continue;
      var m = [0, 0, 0], n = 0, yy, xx;
      for (yy = -2; yy <= 2; yy++) for (xx = -2; xx <= 2; xx++) { var q = i + yy * w + xx; if (hole[q] > 127) continue; n++; for (c = 0; c < 3; c++) m[c] += val[q * 3 + c]; }
      var d = 0;
      for (c = 0; c < 3; c++) d = Math.max(d, Math.abs(val[i * 3 + c] - m[c] / n));
      list.push(d);
    }
    if (!list.length) return 255;
    list = Float32Array.from(list).sort();
    return list[Math.min(list.length - 1, Math.floor(list.length * 0.995))];
  }

  function mirror(i, n) { if (n === 1) return 0; var p = 2 * (n - 1); i = i % p; return i < n ? i : p - i; }
  function square(src, w, h, side, ch) {
    var out = new Float32Array(side * side * ch);
    for (var y = 0; y < side; y++) for (var x = 0; x < side; x++) { var s = (mirror(y, h) * w + mirror(x, w)) * ch, d = (y * side + x) * ch; for (var c = 0; c < ch; c++) out[d + c] = src[s + c]; }
    return out;
  }

  /* ---------- fine texture ----------
     The model paints at 512 pixels, so on a bigger photo its fill is soft. Every small patch of the fill is matched to the
     most similar patch of real photo around it (PatchMatch, on the small picture), and what the real patch loses when it is
     shrunk (its fine texture and grain) is added to the fill.
       o: { rgb (Uint8 RGBA, w x h, the real photo), w, h, hole (Uint8, w x h), low (Float32 RGB 0..255, lw x lh, the fill),
            lw, lh, lowHole (Uint8, lw x lh) }
     Returns a Float32 RGB w x h picture of the detail to add (zero outside the hole). */
  var PR = 3;   /* patch radius */
  function detail(o) {
    var w = o.w, h = o.h, lw = o.lw, lh = o.lh, low = o.low, lowHole = o.lowHole, n = lw * lh, out = new Float32Array(w * h * 3);
    if (w <= lw * 1.15 && h <= lh * 1.15) return out;
    var ok = new Uint8Array(n), list = [], x, y, i, c;   /* ok: a whole known patch is centred here */
    var bad = grow(lowHole, lw, lh, PR + 1);
    for (y = PR; y < lh - PR; y++) for (x = PR; x < lw - PR; x++) if (!bad[y * lw + x]) ok[y * lw + x] = 1;
    for (i = 0; i < n; i++) if (ok[i]) list.push(i);
    if (list.length < 64) return out;
    var todo = [];
    for (i = 0; i < n; i++) if (lowHole[i] > 127) todo.push(i);
    if (!todo.length) return out;
    var seed = 12345;
    function rnd(m) { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return Math.floor(seed / 0x80000000 * m); }
    var nn = new Int32Array(n).fill(-1), dist = new Float32Array(n).fill(Infinity);
    function cost(p, q, best) {
      var px = p % lw, py = (p - px) / lw, qx = q % lw, qy = (q - qx) / lw, s = 0;
      for (var dy = -PR; dy <= PR; dy++) {
        for (var dx = -PR; dx <= PR; dx++) {
          var ax = px + dx, ay = py + dy; ax = ax < 0 ? 0 : ax >= lw ? lw - 1 : ax; ay = ay < 0 ? 0 : ay >= lh ? lh - 1 : ay;
          var A = (ay * lw + ax) * 3, B = ((qy + dy) * lw + qx + dx) * 3;
          var r = low[A] - low[B], g = low[A + 1] - low[B + 1], b = low[A + 2] - low[B + 2];
          s += r * r + g * g + b * b;
        }
        if (s >= best) return s;
      }
      return s;
    }
    function tryAt(p, q) { if (q < 0 || q >= n || !ok[q]) return; var d = cost(p, q, dist[p]); if (d < dist[p]) { dist[p] = d; nn[p] = q; } }
    todo.forEach(function (p) { for (var t = 0; t < 4; t++) tryAt(p, list[rnd(list.length)]); });
    for (var it = 0; it < 5; it++) {
      var back = it & 1;
      for (var k = 0; k < todo.length; k++) {
        var p = todo[back ? todo.length - 1 - k : k], px = p % lw, s = back ? 1 : -1;
        if (px + s >= 0 && px + s < lw && nn[p + s] >= 0) tryAt(p, nn[p + s] - s);
        var v = p + s * lw;
        if (v >= 0 && v < n && nn[v] >= 0) tryAt(p, nn[v] - s * lw);
        for (var rad = Math.max(lw, lh); rad >= 2; rad >>= 1) {
          if (nn[p] < 0) break;
          var bx = nn[p] % lw, by = (nn[p] - bx) / lw, qx = bx + rnd(2 * rad + 1) - rad, qy = by + rnd(2 * rad + 1) - rad;
          if (qx >= 0 && qy >= 0 && qx < lw && qy < lh) tryAt(p, qy * lw + qx);
        }
      }
    }
    /* what the real photo loses at the model's size */
    var known = new Float32Array(w * h * 3);
    for (i = 0; i < w * h; i++) for (c = 0; c < 3; c++) known[i * 3 + c] = o.rgb[i * 4 + c];
    var soft = resample(resample(known, w, h, lw, lh, 3), lw, lh, w, h, 3);
    for (i = 0; i < known.length; i++) known[i] -= soft[i];
    soft = null;
    var kx = w / lw, ky = h / lh, area = (2 * PR + 1) * (2 * PR + 1) * 3;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x;
      if (o.hole[i] <= 127) continue;
      var fx = (x + 0.5) / kx - 0.5, fy = (y + 0.5) / ky - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), sumW = 0, sr = 0, sg = 0, sb = 0;
      for (var j = 0; j < 4; j++) {
        var lx = x0 + (j & 1), ly = y0 + (j >> 1);
        if (lx < 0 || ly < 0 || lx >= lw || ly >= lh) continue;
        var lp = ly * lw + lx, q2 = nn[lp];
        if (q2 < 0) continue;
        var wt = (1 - Math.abs(fx - lx)) * (1 - Math.abs(fy - ly));
        if (wt <= 0) continue;
        var ox = (q2 % lw) - lx, oy = Math.floor(q2 / lw) - ly, X = x + Math.round(ox * kx), Y = y + Math.round(oy * ky);
        if (X < 0 || Y < 0 || X >= w || Y >= h || o.hole[Y * w + X] > 127) continue;
        var m = wt * Math.exp(-(dist[lp] / area) / 900), B2 = (Y * w + X) * 3;   /* a poor match adds little */
        sr += known[B2] * m; sg += known[B2 + 1] * m; sb += known[B2 + 2] * m; sumW += wt;
      }
      if (sumW > 0) { out[i * 3] = sr / sumW; out[i * 3 + 1] = sg / sumW; out[i * 3 + 2] = sb / sumW; }
    }
    return out;
  }

  return { grow: grow, edge: edge, parts: parts, regions: regions, resample: resample, square: square, membrane: membrane, roughness: roughness, detail: detail };
});

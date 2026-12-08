/* JustEdit background looks: glass and light (LE.bgfx). Reeded glass, Fluted glass, Sliced glow and Pixel stretch.
   Each look draws from colours alone or refracts / stretches a photo (env.src). The heavy lifting happens in a "frame":
   a small work canvas turned to the strip angle, so s runs across the strips and t along them. The source (a photo or
   shapes drawn from the colours) is drawn into that frame, blurred along t with plain box passes, then every output pixel
   maps to (s, t), finds its strip, bends s through the strip's lens and samples the frame bilinearly. Strip edges are
   anti-aliased by blending the neighbouring strip's sample over the last half pixel. See docs/BGFX.md for the contract. */
(function () {
  'use strict';
  var B = window.LE && window.LE.bgfx;
  if (!B) return;
  var U = B.U, clamp = U.clamp, lerp = U.lerp, smooth = U.smooth;
  var TAU = Math.PI * 2;
  /* one period of 0.5 + 0.5 sin, as a table */
  var SIN = new Float32Array(1025);
  for (var si0 = 0; si0 <= 1024; si0++) SIN[si0] = 0.5 + 0.5 * Math.sin(TAU * si0 / 1024);

  /* ------------------------------------------------------------------ shared helpers (local to this file) */

  /* A frame turned by deg degrees. s across the strips, t along them, both in frame pixels (k output pixels each).
     mg: extra margin around the visible area (share of each extent) so bent samples still find content. */
  function frame(env, deg, maxSide, mg, ktMul) {
    var a = deg * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a), w = env.w, h = env.h;
    if (Math.abs(cs) < 1e-9) cs = 0;
    if (Math.abs(sn) < 1e-9) sn = 0;
    var ex = Math.abs(w * cs) + Math.abs(h * sn), ey = Math.abs(w * sn) + Math.abs(h * cs);
    mg = mg == null ? 0.12 : mg;
    var Ex = ex * (1 + 2 * mg), Ey = ey * (1 + 2 * mg);
    var k = Math.max(1, Math.max(Ex, Ey) / maxSide);
    /* kt: coarser steps along t when the content is blurred along t anyway (smear), which saves most of the work */
    var kt = k * Math.max(1, ktMul || 1);
    var Rw = Math.max(4, Math.ceil(Ex / k)), Rh = Math.max(4, Math.ceil(Ey / kt));
    var c = U.canvas(Rw, Rh), g = U.ctx2d(c);
    return { cs: cs, sn: sn, k: k, kt: kt, Rw: Rw, Rh: Rh, ex: ex, ey: ey, w: w, h: h, c: c, g: g, s0: Rw / 2 - ex / (2 * k) };
  }
  /* Draw in output coordinates onto the frame canvas. */
  function toOut(F) {
    var k = F.k, kt = F.kt, cs = F.cs, sn = F.sn;
    F.g.setTransform(cs / k, -sn / kt, sn / k, cs / kt, F.Rw / 2 - (cs * F.w / 2 + sn * F.h / 2) / k, F.Rh / 2 - (-sn * F.w / 2 + cs * F.h / 2) / kt);
  }
  /* Frame pixel (s, t) to output coordinates into o[0], o[1]. */
  function outOf(F, s, t, o) {
    var dx = (s - F.Rw / 2) * F.k, dy = (t - F.Rh / 2) * F.kt;
    o[0] = F.w / 2 + dx * F.cs - dy * F.sn; o[1] = F.h / 2 + dx * F.sn + dy * F.cs;
    return o;
  }
  /* The photo into the frame, with an enlarged copy underneath so bent samples past the edges find similar colour. */
  function drawPhoto(F, src) {
    var g = F.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#808080'; g.fillRect(0, 0, F.Rw, F.Rh);
    toOut(F);
    g.imageSmoothingEnabled = true;
    try { g.imageSmoothingQuality = 'high'; } catch (e) {}
    g.drawImage(src, -F.w * 0.6, -F.h * 0.6, F.w * 2.2, F.h * 2.2);
    g.drawImage(src, 0, 0, F.w, F.h);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  /* A field computed per frame pixel from output coordinates: fn(x, y, out rgb). Into planes. */
  function fieldPlanes(F, fn) {
    var P = U.blank(F.Rw, F.Rh), o = [0, 0], c = [0, 0, 0], i = 0;
    for (var t = 0; t < F.Rh; t++) {
      for (var s = 0; s < F.Rw; s++, i++) {
        outOf(F, s + 0.5, t + 0.5, o);
        fn(o[0], o[1], c);
        P.r[i] = c[0]; P.g[i] = c[1]; P.b[i] = c[2];
      }
    }
    return P;
  }
  function cols(p) { return (p.colors || []).map(function (c) { return U.hex(c); }); }
  /* Keep custom colours apart enough to draw something: when every colour sits within a narrow band of brightness, the
     one farthest from the middle is pushed out (lighter on a dark set, darker on a light set). Gentle; palettes pass. */
  function spread(cs, need) {
    need = need || 70;
    var Ls = cs.map(U.luma), lo = Math.min.apply(null, Ls), hi = Math.max.apply(null, Ls);
    if (hi - lo >= need || cs.length < 2) return cs;
    var out = cs.map(function (c) { return c.slice(); });
    var mean = (lo + hi) / 2;
    /* index of the colour that is not the background (0) and farthest from the set's brightness */
    var j = 1, best = -1;
    for (var i = 1; i < cs.length; i++) { var dd = Math.abs(Ls[i] - Ls[0]); if (dd > best) { best = dd; j = i; } }
    var target = mean < 128 ? [255, 255, 255] : [0, 0, 0];
    for (var n = 1; n <= 20; n++) {
      var c2 = U.mix(cs[j], target, n * 0.05);
      out[j] = c2;
      if (Math.abs(U.luma(c2) - Ls[0]) >= need) break;
    }
    return out;
  }
  /* Grain in units: amount 0..100 (look-scaled by k), size in units. */
  /* Film grain straight into our own ImageData (no extra read back): amount 0..1 (about +-60 levels at 1), size in
     units, mono or colour. Same response as U.grain: strongest in the mid tones. Per-cell integer hash, so no tiling. */
  function grainData(d, env, amount, size, colour) {
    if (!(amount > 0)) return;
    var w = env.w, h = env.h, amp = amount * 60, sz = Math.max(1, Math.round(size * env.u)), seed = ((env.seed | 0) * 2654435761 + 101) | 0;
    function hv(a, b, c) {
      var q = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + c) | 0;
      q = Math.imul(q ^ (q >>> 13), 1274126177); q ^= q >>> 16;
      return q >>> 0;
    }
    var i1023 = 1 / 1023;
    for (var y = 0; y < h; y++) {
      var cy = (y / sz) | 0, j = y * w * 4, lastCx = -1, n1 = 0, n2 = 0, n3 = 0;
      for (var x = 0; x < w; x++, j += 4) {
        var cx = (x / sz) | 0;
        if (cx !== lastCx) {
          lastCx = cx;
          /* three 10-bit fields of one hash summed: a near-Gaussian value in about -2..2 */
          var hA = hv(cx, cy, seed);
          n1 = (((hA & 1023) + ((hA >>> 10) & 1023) + ((hA >>> 20) & 1023)) * i1023 - 1.5) * 1.414;
          if (colour) { var hB = hv(cx, cy, seed + 3001); n2 = (hB & 1023) * i1023 * 2 - 1; n3 = ((hB >>> 12) & 1023) * i1023 * 2 - 1; }
        }
        var L = (d[j] * 0.3 + d[j + 1] * 0.59 + d[j + 2] * 0.11) / 255, m = amp * (0.45 + 2.2 * L * (1 - L));
        if (colour) { d[j] += (n1 * 0.75 + n2 * 0.3) * m; d[j + 1] += (n1 * 0.75 + n3 * 0.3) * m; d[j + 2] += (n1 * 0.75 - n2 * 0.3) * m; }
        else { var v = n1 * m; d[j] += v; d[j + 1] += v; d[j + 2] += v; }
      }
    }
  }


  /* Shared check: a frame that is both very dark or very pale and flat reads as an empty background. */
  function flatCheck(p, m) {
    if (m.meanL < 45 && m.lumaStd < 18) return 'dark and flat';
    if (m.meanL > 212 && m.lumaStd < 16) return 'pale and flat';
    return '';
  }
  /* Background first, then the lightest-to-deepest end of the set, so a short pick keeps contrast with the ground. */
  function pickColours(R, c, lo, hi) {
    var n = Math.min(c.length, R.int(lo, hi));
    return [c[0]].concat(c.slice(c.length - (n - 1)));
  }

  /* Strips across the frame: starts and widths (frame px), optional width variation and per-strip offset. */
  function strips(F, n, vary, r) {
    var Wf = F.ex / Math.max(1, n) / F.k, st = [], wd = [], off = [], s = F.s0 - Wf * (0.5 + r() * 0.5);
    while (s > -Wf) s -= Wf;
    while (s < F.Rw + Wf) {
      var w0 = Wf * (1 + vary * (r() * 2 - 1) * 0.5);
      w0 = Math.max(Wf * 0.35, w0);
      st.push(s); wd.push(w0); off.push((r() * 2 - 1));
      s += w0;
    }
    var tab = new Int32Array(F.Rw + 2), j = 0;
    for (var i = 0; i < tab.length; i++) { while (j < st.length - 1 && st[j] + wd[j] <= i) j++; tab[i] = j; }
    return { st: st, wd: wd, off: off, tab: tab, n: st.length, W: Wf };
  }
  function stripAt(S, s) {
    var i = S.tab[clamp(s | 0, 0, S.tab.length - 1)];
    while (i > 0 && s < S.st[i]) i--;
    while (i < S.n - 1 && s >= S.st[i] + S.wd[i]) i++;
    return i;
  }

  /* Lens profiles: displacement across the strip (in strip widths) for x2 in -1..1. */
  function lensD(prof, x2) {
    if (x2 > 1) x2 = 1; else if (x2 < -1) x2 = -1;
    if (prof === 0) return x2 * (1.9 + 0.5 / Math.sqrt(1.12 - x2 * x2));      /* convex rod: compresses, pulls at the edges */
    if (prof === 1) return -x2 * (0.4 - 0.08 * x2 * x2);                       /* concave: magnifies the middle */
    if (prof === 2) return 2.2 * x2 + 1.0;                                    /* prism: a skewed, shifted copy per strip */
    return 0.9 * Math.sin(Math.PI * x2);                                      /* wave: a soft ripple inside each strip */
  }
  var PROF = { convex: 0, concave: 1, prism: 2, wave: 3 };

  /* ------------------------------------------------------------------ shapes for Reeded glass (drawn in output coords) */
  function drawShapes(F, kind, cs, r) {
    var g = F.g, w = F.w, h = F.h, S = Math.min(w, h), L = Math.max(w, h);
    var bg = cs[0], fg = cs.length > 1 ? cs.slice(1) : [U.luma(bg) > 128 ? [40, 30, 30] : [250, 240, 230]];
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = U.rgba(bg); g.fillRect(0, 0, F.Rw, F.Rh);
    toOut(F);
    function col(i) { return U.rgba(fg[((i % fg.length) + fg.length) % fg.length]); }
    function disc(x, y, rad, c) { g.beginPath(); g.arc(x, y, Math.max(1, rad), 0, TAU); g.fillStyle = c; g.fill(); }
    var i, n, x, y, rad;
    if (kind === 'circles') {
      n = 2 + Math.floor(r() * 3);
      var vert = h >= w;
      for (i = 0; i < n; i++) {
        var a = (i + 0.5 + (r() - 0.5) * 0.5) / n;
        x = vert ? w * (0.2 + r() * 0.6) : w * a; y = vert ? h * a : h * (0.2 + r() * 0.6);
        rad = S * (0.22 + r() * 0.2);
        disc(x, y, rad, col(i));
        if (r() < 0.45) disc(x + (r() - 0.5) * rad * 0.5, y + (r() - 0.5) * rad * 0.5, rad * (0.35 + r() * 0.25), U.rgba(i % 2 ? bg : fg[(i + 1) % fg.length]));
      }
    } else if (kind === 'rings') {
      n = 2 + Math.floor(r() * 2);
      for (i = 0; i < n; i++) {
        x = w * (0.2 + r() * 0.6); y = h * ((i + 0.5) / n + (r() - 0.5) * 0.15);
        rad = S * (0.2 + r() * 0.2);
        g.beginPath(); g.arc(x, y, rad, 0, TAU); g.lineWidth = S * (0.07 + r() * 0.08); g.strokeStyle = col(i); g.stroke();
      }
    } else if (kind === 'blobs') {
      n = 4 + Math.floor(r() * 4);
      for (i = 0; i < n; i++) {
        g.save();
        g.translate(w * (-0.05 + r() * 1.1), h * (-0.05 + r() * 1.1));
        g.rotate(r() * Math.PI);
        g.scale(1, 0.45 + r() * 0.5);
        disc(0, 0, S * (0.16 + r() * 0.22), col(i));
        g.restore();
      }
    } else if (kind === 'stripes') {
      n = 3 + Math.floor(r() * 4);
      var ang = (F.cs === 1 ? 0 : Math.atan2(F.sn, F.cs)) + (r() - 0.5) * 0.7;
      g.save();
      g.translate(w / 2, h / 2); g.rotate(ang);
      var span = L * 1.3, gap = span / n, th = gap * (0.35 + r() * 0.3);
      for (i = 0; i < n; i++) { g.fillStyle = col(i); g.fillRect(-L, -span / 2 + i * gap + (gap - th) / 2, L * 2, th); }
      g.restore();
    } else if (kind === 'sun') {
      var hy = h * (0.55 + r() * 0.2);
      rad = S * (0.28 + r() * 0.14);
      disc(w * (0.3 + r() * 0.4), hy - rad * (0.1 + r() * 0.4), rad, col(0));
      g.fillStyle = col(fg.length > 1 ? 1 : 0);
      g.fillRect(-w, hy, w * 3, h * 2);
      if (fg.length > 2) { g.fillStyle = col(2); g.fillRect(-w, hy + (h - hy) * (0.45 + r() * 0.2), w * 3, h * 2); }
    } else { /* arches */
      n = 3 + Math.floor(r() * 3);
      x = w * (0.35 + r() * 0.3); y = h * (0.62 + r() * 0.2);
      var R0 = S * (0.42 + r() * 0.14);
      for (i = 0; i < n; i++) {
        rad = R0 * (1 - i / (n + 0.6));
        g.beginPath(); g.arc(x, y, rad, Math.PI, 0); g.lineTo(x + rad, h * 2); g.lineTo(x - rad, h * 2); g.closePath();
        g.fillStyle = i % 2 && fg.length < 3 ? U.rgba(bg) : col(i);
        g.fill();
      }
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  /* ------------------------------------------------------------------ the strip renderer shared by Reeded and Fluted */
  /* o: { P, F, S (strips), str, prof, edge (-1..1), lineW px, shade, hl (fluted highlight opts or null), weave, u } */
  function stripPass(ctx, env, o) {
    var w = env.w, h = env.h, F = o.F, P = o.P, Sg = o.S, k = F.k, ik = 1 / k, ikt = 1 / F.kt;
    var cs = F.cs, sn = F.sn, cx = w / 2, cy = h / 2, hw = F.Rw / 2, hh = F.Rh / 2;
    var im = ctx.createImageData(w, h), d = im.data;
    var smp = [0, 0, 0], smp2 = [0, 0, 0];
    var str = o.str, prof = o.prof, edge = o.edge, ilw = 1 / Math.max(0.6, o.lineW);
    var shade = o.shade || 0, H = o.hl;
    var Pw = P.w, Ph = P.h, PR = P.r, PG = P.g, PB = P.b;
    /* weave tables (output space, not turned) */
    var wv = o.weave || 0, wx1, wy1, wx2, wy2;
    if (wv > 0) {
      var per = Math.max(3, 6 * env.u);
      wx1 = new Float32Array(w); wy1 = new Float32Array(h); wx2 = new Float32Array(w); wy2 = new Float32Array(h);
      for (var a = 0; a < w; a++) { wx1[a] = Math.sin(TAU * (a + 0.5) / per); wx2[a] = Math.cos(TAU * (a + 0.5) / per); }
      for (a = 0; a < h; a++) { wy1[a] = Math.sin(TAU * (a + 0.5) / per); wy2[a] = Math.cos(TAU * (a + 0.5) / per); }
    }
    var hlCol = H ? H.col : null, hlAmt = H ? H.amt : 0, hlW = H ? 1 / Math.max(0.7, H.width) : 0, curve = H ? H.curve : 0, lean = H ? H.lean : 0;
    var trough = H ? H.trough : 0, hSide = H && H.side < 0 ? -1 : 1;
    /* coverage: ribs only over part of the frame (from one side), plain glass elsewhere, with a short soft join */
    var cov = o.cover, cA = 0, cB = 0;
    if (cov) { cA = cov.s; cB = 1 / Math.max(1, cov.fade); }
    var iex = 2 * k / F.ex, iey = 2 * F.kt / F.ey;
    /* lens as a table over x2 in -1..1 (no sqrt per pixel) */
    var LN = 512, lut = new Float32Array(LN + 1);
    for (var li = 0; li <= LN; li++) lut[li] = lensD(prof, li / LN * 2 - 1);
    var jit = o.jit || 0;
    function gauss(q2) { if (q2 >= 4) return 0; var z = 1 - q2 * 0.25; z *= z; return z * z; }
    function samp(sp, t, out) {
      /* bilinear, clamped */
      var x = sp < 0 ? 0 : sp > Pw - 1.001 ? Pw - 1.001 : sp, y = t < 0 ? 0 : t > Ph - 1.001 ? Ph - 1.001 : t;
      var xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, i = yi * Pw + xi;
      var A = (1 - fx) * (1 - fy), Bq = fx * (1 - fy), C = (1 - fx) * fy, D = fx * fy;
      out[0] = PR[i] * A + PR[i + 1] * Bq + PR[i + Pw] * C + PR[i + Pw + 1] * D;
      out[1] = PG[i] * A + PG[i + 1] * Bq + PG[i + Pw] * C + PG[i + Pw + 1] * D;
      out[2] = PB[i] * A + PB[i + 1] * Bq + PB[i + Pw] * C + PB[i + Pw + 1] * D;
    }
    function strip(idx, s, t, out) {
      var st = Sg.st[idx], wd = Sg.wd[idx], f = (s - st) / wd, x2 = 2 * f - 1;
      var li2 = (x2 + 1) * 0.5 * LN; li2 = li2 < 0 ? 0 : li2 > LN ? LN : li2;
      var sp = s + wd * (str * lut[li2 | 0] + Sg.off[idx] * jit);
      samp(sp, t, out);
      if (shade) { var m = 1 + shade * (0.6 * x2 - 0.4 * x2 * x2); out[0] *= m; out[1] *= m; out[2] *= m; }
      if (H) {
        var tn = (t - hh) * iey, sn2 = (s - hw) * iex;
        var hv = curve * (tn * tn - 0.4) + lean * sn2;
        if (hv > 1) hv = 1; else if (hv < -1) hv = -1;
        var hp = 0.5 + 0.34 * hv * hSide;
        /* the glass cylinder: brightness of the glow behind decides how hard the crest shines */
        var L = (out[0] * 0.3 + out[1] * 0.55 + out[2] * 0.15) / 255, uu = f - hp, au = uu < 0 ? -uu : uu;
        /* trough: darker away from the crest, darkest on the far side of the rib */
        var tz = au * 1.7; if (tz > 1) tz = 1;
        var sh = 1 - trough * tz * tz * (3 - 2 * tz) * (uu * hSide > 0 ? 1 : 0.55);
        out[0] *= sh; out[1] *= sh; out[2] *= sh;
        /* crest: a narrow bright core plus a soft sheen, screened on so it lifts without washing out */
        var dd = uu * wd * k * hlW, dg = uu * 2.6;
        var e = 0.75 * gauss(dd * dd) + 0.45 * gauss(dg * dg);
        e *= hlAmt * (0.22 + 0.78 * L * (0.4 + 0.6 * L));
        if (e > 1) e = 1;
        out[0] += (255 - out[0]) * e * hlCol[0] / 255; out[1] += (255 - out[1]) * e * hlCol[1] / 255; out[2] += (255 - out[2]) * e * hlCol[2] / 255;
      }
      return f;
    }
    for (var y = 0; y < h; y++) {
      var dy = y + 0.5 - cy, dx0 = 0.5 - cx;
      var s = (dx0 * cs + dy * sn) * ik + hw, t = (-dx0 * sn + dy * cs) * ikt + hh;
      var ds = cs * ik, dt = -sn * ikt, j = y * w * 4;
      for (var x = 0; x < w; x++, j += 4, s += ds, t += dt) {
        var ca = 1;
        if (cov) {
          ca = (cov.dir > 0 ? s - cA : cA - s) * cB; ca = ca < 0 ? 0 : ca > 1 ? 1 : ca * ca * (3 - 2 * ca);
          if (ca === 0) { samp(s, t, smp); d[j] = smp[0]; d[j + 1] = smp[1]; d[j + 2] = smp[2]; d[j + 3] = 255; continue; }
        }
        var idx = stripAt(Sg, s);
        var f = strip(idx, s, t, smp);
        var wdpx = Sg.wd[idx] * k, dpx = (f < 0.5 ? f : 1 - f) * wdpx;
        var r = smp[0], g = smp[1], b = smp[2];
        if (dpx < 0.5) {
          var nb = f < 0.5 ? idx - 1 : idx + 1;
          if (nb >= 0 && nb < Sg.n) {
            strip(nb, s, t, smp2);
            var wn = 0.5 - dpx;
            r += (smp2[0] - r) * wn; g += (smp2[1] - g) * wn; b += (smp2[2] - b) * wn;
          }
        }
        if (edge) {
          var q = dpx * ilw, e = gauss(q * q) * edge;
          if (e < 0) { var mm = 1 + e * 0.62; r *= mm; g *= mm; b *= mm; }
          else { r += (255 - r) * e * 0.7; g += (255 - g) * e * 0.7; b += (255 - b) * e * 0.7; }
        }
        if (ca < 1) { samp(s, t, smp2); r = smp2[0] + (r - smp2[0]) * ca; g = smp2[1] + (g - smp2[1]) * ca; b = smp2[2] + (b - smp2[2]) * ca; }
        if (wv > 0) {
          var tx = 1 + wv * (0.1 * wx1[x] * wy1[y] + 0.045 * (wx2[x] * wy2[y]));
          r *= tx; g *= tx; b *= tx;
        }
        d[j] = r; d[j + 1] = g; d[j + 2] = b; d[j + 3] = 255;
      }
    }
    if (o.grain) grainData(d, env, o.grain, o.grainSize || 1, false);
    ctx.putImageData(im, 0, 0);
  }

  /* ------------------------------------------------------------------ 1. Reeded glass */
  B.add({
    id: 'reeded', name: 'Reeded glass', desc: 'Soft shapes seen through vertical reeded glass', words: 'reeded ribbed glass strips lens refraction blur shapes canvas',
    mode: 'both',
    palettes: ['tangerine', 'sunset', 'citrus', 'sakura', 'ocean', 'lagoon', 'lilac', 'mint', 'rose', 'ember', 'berry', 'aurora'],
    params: [
      { key: 'colors', label: 'Colours', type: 'colors', def: ['#FFF7E6', '#FF7A2F', '#F04A0A'], min: 2, max: 5 },
      { key: 'shape', label: 'Shapes', type: 'select', def: 'circles', options: [['circles', 'Circles'], ['rings', 'Rings'], ['blobs', 'Blobs'], ['stripes', 'Stripes'], ['sun', 'Sun and horizon'], ['arches', 'Arches']], photo: false },
      { key: 'strips', label: 'Strips', type: 'range', min: 4, max: 70, step: 1, def: 14 },
      { key: 'angle', label: 'Angle', type: 'range', min: -90, max: 90, step: 1, def: 0, unit: '°' },
      { key: 'lens', label: 'Lens', type: 'select', def: 'convex', options: [['convex', 'Convex'], ['concave', 'Concave'], ['prism', 'Prism'], ['wave', 'Wave']] },
      { key: 'refract', label: 'Refraction', type: 'range', min: 0, max: 100, step: 1, def: 55 },
      { key: 'vary', label: 'Strip variation', type: 'range', min: 0, max: 100, step: 1, def: 35 },
      { key: 'smear', label: 'Smear', type: 'range', min: 0, max: 200, step: 1, def: 50 },
      { key: 'soft', label: 'Shape softness', type: 'range', min: 4, max: 120, step: 1, def: 34 },
      { key: 'edge', label: 'Edge line (dark to light)', type: 'range', min: -100, max: 100, step: 1, def: -35 },
      { key: 'weave', label: 'Canvas texture', type: 'range', min: 0, max: 100, step: 1, def: 35 },
      { key: 'grain', label: 'Grain', type: 'range', min: 0, max: 100, step: 1, def: 12 }
    ],
    presets: [
      { name: 'Tangerine reeds', p: { colors: ['#FFF7E6', '#FF7A2F', '#F04A0A'], shape: 'circles', strips: 14, angle: 0, lens: 'convex', refract: 55, vary: 35, smear: 50, soft: 34, edge: -35, weave: 35, grain: 12, seed: 7 } },
      { name: 'Sunset arches', p: { colors: ['#FFF4E2', '#FFB000', '#FF5A1F', '#E0151B'], shape: 'arches', strips: 22, angle: 0, lens: 'convex', refract: 45, vary: 20, smear: 30, soft: 22, edge: -25, weave: 20, grain: 10, seed: 3 } },
      { name: 'Ocean rings', p: { colors: ['#03122B', '#2F7BEA', '#9CC9FF', '#EEF6FF'], shape: 'rings', strips: 18, angle: 0, lens: 'concave', refract: 60, vary: 30, smear: 60, soft: 30, edge: 30, weave: 0, grain: 14, seed: 11 } },
      { name: 'Sakura blobs', p: { colors: ['#FAF1F5', '#FFB3E6', '#FF4F9A', '#C4004F'], shape: 'blobs', strips: 10, angle: 0, lens: 'wave', refract: 70, vary: 45, smear: 40, soft: 46, edge: -20, weave: 25, grain: 10, seed: 21 } },
      { name: 'Citrus horizon', p: { colors: ['#FFFBE8', '#FFB21E', '#FF6A00', '#7A2600'], shape: 'sun', strips: 26, angle: 0, lens: 'convex', refract: 50, vary: 25, smear: 70, soft: 26, edge: -30, weave: 15, grain: 14, seed: 5 } },
      { name: 'Lilac stripes', p: { colors: ['#F4F0FA', '#C9B8F0', '#8B6CE0', '#4B2A9E'], shape: 'stripes', strips: 12, angle: 20, lens: 'prism', refract: 45, vary: 30, smear: 30, soft: 24, edge: -40, weave: 0, grain: 10, seed: 9 } },
      { name: 'Ember glow', p: { colors: ['#2A0606', '#D9480F', '#FF8A3D', '#FFD9A8'], shape: 'circles', strips: 30, angle: 0, lens: 'convex', refract: 40, vary: 20, smear: 80, soft: 50, edge: 25, weave: 0, grain: 16, seed: 13 } },
      { name: 'Lagoon tilt', p: { colors: ['#F2FBFB', '#9EE3E0', '#22A6B3', '#0B5F78'], shape: 'blobs', strips: 16, angle: -30, lens: 'convex', refract: 60, vary: 40, smear: 50, soft: 40, edge: -30, weave: 20, grain: 10, seed: 17 } },
      { name: 'Mint arches sideways', p: { colors: ['#F3FBF6', '#B9EBCF', '#4CC38A', '#137A52'], shape: 'arches', strips: 20, angle: 90, lens: 'concave', refract: 55, vary: 25, smear: 40, soft: 22, edge: -30, weave: 30, grain: 10, seed: 19 } },
      { name: 'Berry fine reeds', p: { colors: ['#14031F', '#B0127A', '#FF5E8E', '#FFD0C2'], shape: 'rings', strips: 44, angle: 0, lens: 'convex', refract: 35, vary: 15, smear: 90, soft: 40, edge: 20, weave: 0, grain: 14, seed: 23 } }
    ],
    rand: function (R, env) {
      var n = R.wpick([[R.int(6, 12), 3], [R.int(12, 26), 5], [R.int(26, 48), 2]]);
      var lens = R.wpick([['convex', 5], ['concave', 2], ['prism', 1.5], ['wave', 2]]);
      /* many thin strips get gentler refraction and more smear; few wide strips can bend hard */
      var refract = n > 26 ? R.int(25, 50) : n > 12 ? R.int(35, 70) : R.int(45, 85);
      if (lens === 'prism') refract = Math.min(refract, 60);
      var shape = R.wpick([['circles', 4], ['rings', 2], ['blobs', 3], ['stripes', 2], ['sun', 2], ['arches', 2]]);
      var soft = shape === 'rings' || shape === 'stripes' || shape === 'arches' ? R.int(14, 40) : R.int(22, 70);
      var angle = R.wpick([[0, 6], [90, 1], [R.int(-35, 35), 2], [R.pick([-45, 45]), 1]]);
      var o = {
        strips: n, lens: lens, refract: refract, shape: shape, soft: env.src ? R.int(4, 14) : soft, angle: angle,
        vary: R.int(5, 60), smear: n > 26 ? R.int(50, 130) : R.int(10, 90),
        weave: R.chance(0.5) ? R.int(15, 55) : 0, grain: R.int(4, 22)
      };
      var c = R.palette(this && this.palettes ? this.palettes : null);
      o.colors = pickColours(R, c, 3, 5);
      /* stripes run across the strips, so a long smear would wipe them out */
      if (shape === 'stripes') o.smear = Math.min(o.smear, R.int(5, 30));
      /* dark grounds get light edge lines, light grounds dark ones */
      var dark = U.luma(U.hex(o.colors[0])) < 110;
      o.edge = (dark ? 1 : -1) * R.int(10, 55);
      if (R.chance(0.15)) o.edge = 0;
      return o;
    },
    render: function (ctx, p, env) {
      var u = env.u, cs = spread(cols(p), 70);
      var F = frame(env, p.angle, env.src ? Math.max(env.w, env.h) : 340, 0.14, env.src ? clamp(p.smear * u / 8, 1, 4) : 1);
      if (env.src) drawPhoto(F, env.src); else drawShapes(F, p.shape, cs, env.rng);
      var P = U.planes(F.c, F.Rw, F.Rh);
      var soft = (env.src ? p.soft * 0.35 : p.soft) * u, smear = p.smear * u;
      U.blurPlanes(P, soft * 0.9 / F.k, (soft * 0.9 + smear) / F.kt);
      var S = strips(F, p.strips, p.vary / 100, env.rng);
      stripPass(ctx, env, { F: F, P: P, S: S, str: p.refract / 100 * 1.1, prof: PROF[p.lens] || 0, jit: p.vary / 100 * (0.4 + p.refract / 100 * (p.lens === 'concave' ? 2.4 : 1)),
        edge: p.edge / 100, lineW: Math.max(0.7, 1.6 * u * Math.min(1, S.W * F.k / (12 * u))), shade: 0.05 * p.refract / 100, weave: p.weave / 100, grain: p.grain / 100 * 0.45, grainSize: 1.1 });
    },
    /* smeared photos and soft glows are calm on purpose; flatness is caught by lumaStd, range and flatCheck */
    q: { edges: [0.003, 0.62], photo: { sim: 0.12, edges: [0.001, 0.62] } },
    check: function (p, m, withPhoto) { return withPhoto ? '' : flatCheck(p, m); }
  });

  /* ------------------------------------------------------------------ 2. Fluted glass */
  /* gradient value 0..1 for the generated source */
  function gradField(p, w, h) {
    var S = Math.min(w, h), ga = p.gangle * Math.PI / 180, gx = Math.cos(ga), gy = Math.sin(ga);
    var cx = p.gx / 100 * w, cy = p.gy / 100 * h, soft = p.glow / 100;
    var ext = Math.abs(w * gx) + Math.abs(h * gy);
    var gam = lerp(2.2, 0.55, soft);
    var type = p.gradient;
    /* second glow mirrored through the centre */
    var c2x = w - cx, c2y = h - cy;
    var rad = S * lerp(0.55, 1.25, soft);
    return function (x, y) {
      var v;
      if (type === 'linear') v = smooth(0, 1, ((x - w / 2) * gx + (y - h / 2) * gy) / ext + 0.5);
      else if (type === 'radial') { var dx = x - cx, dy = y - cy; v = smooth(0, 1, 1 - Math.sqrt(dx * dx + dy * dy) / rad); }
      else if (type === 'corner') {
        var kx = lerp(cx, cx < w / 2 ? 0 : w, 0.6), ky = lerp(cy, cy < h / 2 ? 0 : h, 0.6), ex = x - kx, ey = y - ky;
        v = smooth(0, 1, 1 - Math.sqrt(ex * ex + ey * ey) / (rad * 1.35));
      } else {
        var ax = x - cx, ay = y - cy, bx = x - c2x, by = y - c2y;
        var v1 = smooth(0, 1, 1 - Math.sqrt(ax * ax + ay * ay) / (rad * 0.85)), v2 = smooth(0, 1, 1 - Math.sqrt(bx * bx + by * by) / (rad * 0.85)) * 0.9;
        v = 1 - (1 - v1) * (1 - v2);
      }
      return Math.pow(v, gam);
    };
  }
  B.add({
    id: 'fluted', name: 'Fluted glass', desc: 'Thin glass ribs over a warm glow, with bright curved highlights', words: 'fluted ribbed glass ribs highlight gradient glow lines',
    mode: 'both', colorsOnPhoto: true,
    palettes: ['ember', 'plum', 'berry', 'ocean', 'aurora', 'rose', 'lilac', 'mono', 'spectrum'],
    params: [
      { key: 'colors', label: 'Colours', type: 'colors', def: ['#2A0606', '#7A1607', '#D9480F', '#FF8A3D', '#FFD9A8'], min: 2, max: 6 },
      { key: 'ribs', label: 'Ribs', type: 'range', min: 8, max: 140, step: 1, def: 44 },
      { key: 'angle', label: 'Angle', type: 'range', min: -90, max: 90, step: 1, def: 0, unit: '°' },
      { key: 'hl', label: 'Highlight', type: 'range', min: 0, max: 100, step: 1, def: 60 },
      { key: 'curve', label: 'Curve', type: 'range', min: 0, max: 100, step: 1, def: 55 },
      { key: 'depth', label: 'Rib depth', type: 'range', min: 0, max: 100, step: 1, def: 45 },
      { key: 'cover', label: 'Rib cover', type: 'range', min: 30, max: 100, step: 1, def: 100 },
      { key: 'gradient', label: 'Gradient', type: 'select', def: 'corner', options: [['linear', 'Linear'], ['radial', 'Radial'], ['corner', 'Corner glow'], ['twin', 'Two glows']], photo: false },
      { key: 'gangle', label: 'Gradient angle', type: 'range', min: -180, max: 180, step: 1, def: 60, unit: '°', photo: false },
      { key: 'gx', label: 'Glow across', type: 'range', min: 0, max: 100, step: 1, def: 85, photo: false },
      { key: 'gy', label: 'Glow down', type: 'range', min: 0, max: 100, step: 1, def: 90, photo: false },
      { key: 'glow', label: 'Glow softness', type: 'range', min: 0, max: 100, step: 1, def: 60, photo: false },
      { key: 'grain', label: 'Grain', type: 'range', min: 0, max: 100, step: 1, def: 8 }
    ],
    presets: [
      { name: 'Ember flutes', p: { colors: ['#2A0606', '#7A1607', '#D9480F', '#FF8A3D', '#FFD9A8'], ribs: 34, angle: 0, hl: 80, curve: 60, depth: 55, cover: 78, gradient: 'corner', gangle: 60, gx: 85, gy: 90, glow: 60, grain: 8, seed: 3 } },
      { name: 'Plum twin glow', p: { colors: ['#3D0020', '#8C0A3E', '#E8336D', '#FF9BC8', '#FFF0F6'], ribs: 50, angle: 0, hl: 70, curve: 40, depth: 50, gradient: 'twin', gangle: 0, gx: 25, gy: 30, glow: 55, grain: 8, seed: 5 } },
      { name: 'Ocean radial', p: { colors: ['#03122B', '#0B3D91', '#2F7BEA', '#9CC9FF', '#EEF6FF'], ribs: 36, angle: 0, hl: 75, curve: 70, depth: 55, gradient: 'radial', gangle: 0, gx: 50, gy: 60, glow: 55, grain: 8, seed: 7 } },
      { name: 'Aurora sweep', p: { colors: ['#06141B', '#0F5257', '#2BC48A', '#B8F2C9'], ribs: 60, angle: 0, hl: 70, curve: 35, depth: 50, cover: 70, gradient: 'linear', gangle: 20, gx: 50, gy: 50, glow: 50, grain: 8, seed: 9 } },
      { name: 'Rose wide ribs', p: { colors: ['#2B1416', '#7C3A3F', '#D88C83', '#F6C9B8', '#FFF1EA'], ribs: 18, angle: 0, hl: 80, curve: 60, depth: 60, cover: 80, gradient: 'corner', gangle: 0, gx: 15, gy: 85, glow: 65, grain: 6, seed: 11 } },
      { name: 'Berry diagonal', p: { colors: ['#14031F', '#4E0D5C', '#B0127A', '#FF5E8E', '#FFD0C2'], ribs: 22, angle: 30, hl: 70, curve: 45, depth: 50, gradient: 'radial', gangle: 0, gx: 70, gy: 40, glow: 60, grain: 8, seed: 13 } },
      { name: 'Graphite lines', p: { colors: ['#0E0F12', '#3A3D45', '#8A8F9A', '#D4D7DD', '#F6F7F9'], ribs: 64, angle: 0, hl: 70, curve: 30, depth: 50, gradient: 'linear', gangle: 75, gx: 50, gy: 50, glow: 45, grain: 10, seed: 15 } },
      { name: 'Lilac sideways', p: { colors: ['#1C0F3D', '#4B2A9E', '#8B6CE0', '#C9B8F0', '#F4F0FA'], ribs: 40, angle: 90, hl: 70, curve: 55, depth: 50, cover: 75, gradient: 'corner', gangle: 0, gx: 90, gy: 15, glow: 60, grain: 8, seed: 17 } },
      { name: 'Spectrum glow', p: { colors: ['#07080C', '#1D3FBF', '#9FD2F2', '#F3E7CF', '#E08A2E'], ribs: 46, angle: 0, hl: 70, curve: 50, depth: 50, cover: 85, gradient: 'twin', gangle: 0, gx: 20, gy: 80, glow: 60, grain: 8, seed: 19 } }
    ],
    rand: function (R, env) {
      var ribs = R.wpick([[R.int(14, 28), 2], [R.int(28, 56), 6], [R.int(56, 84), 2]]);
      /* fine ribs get a little less crest and depth, but always enough to read as glass */
      var hl = ribs > 56 ? R.int(66, 85) : ribs > 28 ? R.int(60, 90) : R.int(62, 95);
      var depth = ribs > 56 ? R.int(45, 65) : R.int(42, 72);
      var g = R.wpick([['corner', 5], ['radial', 3], ['twin', 1.5], ['linear', 2]]);
      /* the reference composition: dark on one side, the glow on the other, ribs over the bright part */
      var ref = R.chance(0.55);
      var c = R.palette(this && this.palettes ? this.palettes : null);
      /* a dark-to-light ramp reads best; flip light-first sets most of the time */
      if (U.luma(U.hex(c[0])) > U.luma(U.hex(c[c.length - 1])) && R.chance(0.8)) c = c.reverse();
      var o = {
        ribs: ribs, hl: hl, depth: depth, gradient: g, curve: R.int(25, 85),
        angle: R.wpick([[0, 7], [90, 1], [R.int(-30, 30), 2]]),
        gangle: R.int(-180, 180), gx: R.wpick([[R.int(5, 25), 1], [R.int(75, 95), 1], [R.int(30, 70), 1]]), gy: R.wpick([[R.int(5, 25), 1], [R.int(75, 95), 1], [R.int(30, 70), 1]]),
        glow: R.int(35, 80), grain: R.int(3, 14), colors: c, cover: ref ? R.int(60, 85) : R.chance(0.6) ? 100 : R.int(70, 95)
      };
      if (ref) {
        if (g === 'twin') o.gradient = 'corner';
        var right = R.chance(0.5);
        o.gx = right ? R.int(78, 96) : R.int(4, 22); o.gy = R.int(55, 95);
        o.gangle = right ? R.int(-20, 40) : R.int(140, 180);
        o.angle = R.chance(0.8) ? 0 : R.int(-12, 12);
      }
      /* slanted ribs alias into a buzz when they are fine: keep them wide */
      if (o.angle % 90) o.ribs = Math.min(o.ribs, Math.abs(o.angle) > 15 ? 24 : 34);
      return o;
    },
    render: function (ctx, p, env) {
      var u = env.u, cs = spread(cols(p), 90);
      var F = frame(env, p.angle, env.src ? 1500 : 280, 0.1, env.src ? clamp(3 * u, 1, 2) : 1), P;
      /* a photo through fluted glass softens a little along the ribs */
      if (env.src) { drawPhoto(F, env.src); P = U.planes(F.c, F.Rw, F.Rh); U.blurPlanes(P, 0, 4 * u / F.kt, 2); }
      else {
        var tab = U.ramp(cs, 256), gf = gradField(p, env.w, env.h);
        P = fieldPlanes(F, function (x, y, o) { var i = Math.round(gf(x, y) * 255) * 3; o[0] = tab[i]; o[1] = tab[i + 1]; o[2] = tab[i + 2]; });
        U.blurPlanes(P, 10 * u / F.k, 10 * u / F.k);
      }
      var S = strips(F, p.ribs, 0.04, env.rng);
      var lightest = cs.slice().sort(function (a, b) { return U.luma(b) - U.luma(a); })[0];
      var hcol = U.mix(lightest, [255, 246, 232], 0.6);
      var ribPx = S.W * F.k;
      /* which side of the frame is bright: ribs grow from there, and the crests lean toward it */
      var side = 1;
      if (!env.src) {
        if (p.gradient === 'linear') { var ga = (p.gangle - p.angle) * Math.PI / 180; side = Math.cos(ga) >= 0 ? 1 : -1; }
        else if (p.gradient !== 'twin') {
          var gxo = p.gx / 100 * env.w - env.w / 2, gyo = p.gy / 100 * env.h - env.h / 2;
          side = gxo * F.cs + gyo * F.sn >= 0 ? 1 : -1;
        }
      }
      var cover = null;
      if (p.cover < 100) {
        var vis = F.ex / F.k, edgeS = side > 0 ? F.s0 + vis * (1 - p.cover / 100) : F.s0 + vis * p.cover / 100;
        cover = { s: edgeS, dir: side, fade: Math.max(2, S.W * 1.2) };
      }
      var dp = p.depth / 100;
      stripPass(ctx, env, { F: F, P: P, S: S, str: dp * (env.src ? 1.25 : 0.8), prof: 0, jit: 0, cover: cover,
        edge: -0.3 * dp, lineW: Math.max(0.6, Math.min(1.2 * u, ribPx * 0.1)), shade: 0,
        hl: { col: hcol, amt: Math.min(1, p.hl / 100 * 1.15), width: Math.max(0.9, ribPx * 0.11), curve: 0.3 + p.curve / 100 * 2.2,
          lean: (0.3 + p.curve / 100) * 1.1, trough: 0.15 + 0.5 * dp, side: side }, grain: p.grain / 100 * 0.4, grainSize: 1 });
    },
    /* a smooth glow behind fine ribs is meant to be calm: the box-averaged gate copy sees few edges, which is fine */
    /* on a busy photo, slanted ribs over fine detail read as many edges by design; the photo must still be recognisable (sim) */
    q: { edges: [0, 0.62], photo: { sim: 0.12, edges: [0, 0.75] } },
    /* ribs must read: crest and depth together, discounted for fine ribs (thin ribs blur into hairlines at preview size) */
    check: function (p, m, withPhoto) {
      var vis = (p.hl / 100 * 0.7 + p.depth / 100 * 0.5) * Math.min(1, 64 / Math.max(8, p.ribs));
      if (vis < 0.55) return 'ribs faint';
      return withPhoto ? '' : flatCheck(p, m);
    }
  });

  /* ------------------------------------------------------------------ 3. Sliced glow (analytic, no frame canvas) */
  function glowSdf(shape, cx, cy, R, ar) {
    /* returns sdf(x, y) in short-side units; x, y in short-side units */
    if (shape === 'ellipse') return function (x, y) { var a = R * ar, b = R / Math.sqrt(ar), dx = (x - cx) / a, dy = (y - cy) / b; return (Math.sqrt(dx * dx + dy * dy) - 1) * Math.min(a, b); };
    if (shape === 'half') return function (x, y) { var dx = x - cx, dy = y - cy; return Math.max(Math.sqrt(dx * dx + dy * dy) - R, dy); };
    if (shape === 'ring') return function (x, y) { var dx = x - cx, dy = y - cy; return Math.abs(Math.sqrt(dx * dx + dy * dy) - R * 0.8) - R * 0.3; };
    if (shape === 'two') return function (x, y) {
      var dx = x - (cx - R * 0.55), dy = y - (cy - R * 0.75), ex = x - (cx + R * 0.45), ey = y - (cy + R * 0.7);
      return Math.min(Math.sqrt(dx * dx + dy * dy) - R * 0.7, Math.sqrt(ex * ex + ey * ey) - R * 0.62);
    };
    if (shape === 'square') return function (x, y) {
      var rr = R * 0.35, qx = Math.abs(x - cx) - (R * 0.9 - rr), qy = Math.abs(y - cy) - (R * 0.9 - rr);
      var ox = Math.max(qx, 0), oy = Math.max(qy, 0);
      return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - rr;
    };
    if (shape === 'sun') return function (x, y) {
      var hy = cy + R * 0.35, dx = x - cx, dy = y - (cy - R * 0.1);
      return Math.min(Math.sqrt(dx * dx + dy * dy) - R * 0.8, (hy - y) + R * 0.02) ;
    };
    return function (x, y) { var dx = x - cx, dy = y - cy; return Math.sqrt(dx * dx + dy * dy) - R; };
  }
  B.add({
    id: 'sliced', name: 'Sliced glow', desc: 'A soft glowing disc cut into shifted bands', words: 'sliced glow disc bands shifted blur grain sun gradient',
    mode: 'gen',
    palettes: ['sunset', 'tangerine', 'citrus', 'sakura', 'plum', 'berry', 'ocean', 'lagoon', 'lilac', 'ember', 'mint', 'rose'],
    params: [
      { key: 'colors', label: 'Colours', type: 'colors', def: ['#FFF4E2', '#FFB000', '#FF5A1F', '#E0151B'], min: 2, max: 5 },
      { key: 'shape', label: 'Shape', type: 'select', def: 'circle', options: [['circle', 'Circle'], ['ellipse', 'Ellipse'], ['half', 'Half disc'], ['ring', 'Ring'], ['two', 'Two discs'], ['square', 'Rounded square'], ['sun', 'Sun on horizon']] },
      { key: 'size', label: 'Size', type: 'range', min: 15, max: 80, step: 1, def: 46 },
      { key: 'px', label: 'Across', type: 'range', min: 0, max: 100, step: 1, def: 62 },
      { key: 'py', label: 'Down', type: 'range', min: 0, max: 100, step: 1, def: 50 },
      { key: 'bands', label: 'Bands', type: 'range', min: 2, max: 8, step: 1, def: 4 },
      { key: 'angle', label: 'Band angle', type: 'range', min: -90, max: 90, step: 1, def: 0, unit: '°' },
      { key: 'shift', label: 'Shift', type: 'range', min: 0, max: 100, step: 1, def: 30 },
      { key: 'pattern', label: 'Shift pattern', type: 'select', def: 'alternate', options: [['stepped', 'Stepped'], ['alternate', 'Alternating'], ['random', 'Random']] },
      { key: 'blur', label: 'Softness', type: 'range', min: 3, max: 60, step: 1, def: 22 },
      { key: 'gap', label: 'Gap line', type: 'select', def: 'none', options: [['none', 'None'], ['light', 'Light'], ['dark', 'Dark']] },
      { key: 'grain', label: 'Grain', type: 'range', min: 0, max: 100, step: 1, def: 45 }
    ],
    presets: [
      { name: 'Sunset slices', p: { colors: ['#FFF4E2', '#FFB000', '#FF5A1F', '#E0151B'], shape: 'circle', size: 46, px: 62, py: 50, bands: 4, angle: 0, shift: 30, pattern: 'alternate', blur: 22, gap: 'none', grain: 45, seed: 3 } },
      { name: 'Citrus steps', p: { colors: ['#FFFBE8', '#FFE45C', '#FFB21E', '#FF6A00'], shape: 'half', size: 52, px: 50, py: 62, bands: 5, angle: 0, shift: 35, pattern: 'stepped', blur: 20, gap: 'light', grain: 40, seed: 5 } },
      { name: 'Plum night', p: { colors: ['#3D0020', '#8C0A3E', '#E8336D', '#FF9BC8'], shape: 'circle', size: 40, px: 50, py: 45, bands: 3, angle: 0, shift: 40, pattern: 'random', blur: 26, gap: 'dark', grain: 40, seed: 7 } },
      { name: 'Ocean ellipse', p: { colors: ['#EEF6FF', '#9CC9FF', '#2F7BEA', '#0B3D91'], shape: 'ellipse', size: 42, px: 45, py: 55, bands: 5, angle: 90, shift: 30, pattern: 'alternate', blur: 24, gap: 'none', grain: 45, seed: 9 } },
      { name: 'Sakura ring', p: { colors: ['#FAF1F5', '#FFB3E6', '#FF4F9A', '#C4004F'], shape: 'ring', size: 48, px: 50, py: 50, bands: 4, angle: 0, shift: 25, pattern: 'stepped', blur: 14, gap: 'none', grain: 40, seed: 11 } },
      { name: 'Ember sun', p: { colors: ['#2A0606', '#D9480F', '#FF8A3D', '#FFD9A8'], shape: 'sun', size: 44, px: 50, py: 52, bands: 6, angle: 0, shift: 22, pattern: 'alternate', blur: 18, gap: 'dark', grain: 45, seed: 13 } },
      { name: 'Lagoon pair', p: { colors: ['#F2FBFB', '#9EE3E0', '#22A6B3', '#0B5F78'], shape: 'two', size: 36, px: 50, py: 50, bands: 4, angle: -20, shift: 30, pattern: 'random', blur: 22, gap: 'light', grain: 40, seed: 15 } },
      { name: 'Lilac block', p: { colors: ['#F4F0FA', '#C9B8F0', '#8B6CE0', '#4B2A9E'], shape: 'square', size: 44, px: 48, py: 50, bands: 3, angle: 0, shift: 45, pattern: 'stepped', blur: 18, gap: 'none', grain: 40, seed: 17 } },
      { name: 'Berry dusk', p: { colors: ['#14031F', '#B0127A', '#FF5E8E', '#FFD0C2'], shape: 'circle', size: 50, px: 40, py: 58, bands: 5, angle: 12, shift: 28, pattern: 'alternate', blur: 28, gap: 'none', grain: 50, seed: 19 } }
    ],
    rand: function (R) {
      var bands = R.wpick([[3, 3], [4, 4], [5, 3], [6, 2], [R.int(7, 8), 1]]);
      /* few bands take bigger shifts; many bands smaller ones */
      var shift = bands <= 3 ? R.int(28, 55) : bands <= 5 ? R.int(20, 42) : R.int(16, 30);
      var shape = R.wpick([['circle', 5], ['ellipse', 2], ['half', 2], ['ring', 1], ['two', 1.5], ['square', 1], ['sun', 1.5]]);
      var size = shape === 'two' ? R.int(30, 44) : shape === 'ring' ? R.int(36, 56) : R.int(34, 60);
      var c = R.palette(this && this.palettes ? this.palettes : null);
      return {
        bands: bands, shift: shift, shape: shape, size: size,
        px: R.int(30, 70), py: R.int(35, 65), angle: R.wpick([[0, 6], [90, 2], [R.int(-25, 25), 2]]),
        pattern: R.pick(['stepped', 'alternate', 'random']), blur: R.int(12, 36),
        gap: R.wpick([['none', 5], ['light', 2], ['dark', 2]]), grain: R.int(25, 60),
        colors: pickColours(R, c, 3, 5)
      };
    },
    render: function (ctx, p, env) {
      var w = env.w, h = env.h, u = env.u, S = Math.min(w, h), r = env.rng;
      var cs = spread(cols(p), 70);
      var tab = U.ramp(cs, 256);
      var a = p.angle * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
      var ex = Math.abs(w * ca) + Math.abs(h * sa);
      var n = Math.max(1, p.bands | 0), bw = ex / n;
      var soft = p.blur / 100 * 0.7 + 0.015;
      var R0 = p.size / 100 * 0.95;
      var cx = (lerp(0.08, 0.92, p.px / 100) * w) / S, cy = (lerp(0.08, 0.92, p.py / 100) * h) / S;
      var sdf = glowSdf(p.shape, cx, cy, R0, 1.45);
      var shifts = [], amt = p.shift / 100 * 0.28 * S;
      for (var i = 0; i < n; i++) {
        var v;
        if (p.pattern === 'stepped') v = n > 1 ? (i / (n - 1)) * 2 - 1 : 0;
        else if (p.pattern === 'alternate') v = (i % 2 ? 1 : -1) * (0.55 + 0.45 * r());
        else v = (r() < 0.5 ? -1 : 1) * (0.4 + 0.6 * r());
        shifts.push(v * amt);
      }
      /* keep the glow on the frame: centre the shifts */
      var mean = 0; shifts.forEach(function (x) { mean += x; }); mean /= n;
      for (i = 0; i < n; i++) shifts[i] -= mean;
      var bg = cs[0], gapC = p.gap === 'light' ? U.mix(bg, U.luma(bg) > 200 ? [255, 255, 255] : bg, 0.5) : null;
      if (p.gap === 'light') gapC = U.luma(bg) > 150 ? U.mix(bg, [255, 255, 255], 0.7) : U.mix(bg, [255, 255, 255], 0.25);
      var gapW = Math.max(0.8, 2.2 * u), igw = 1 / gapW;
      var im = ctx.createImageData(w, h), d = im.data, iS = 1 / S, soft2 = soft * 1.4;
      function col(x, y, bi, out) {
        var sh = shifts[bi], X = (x - sa * -sh) * iS, Y = (y - ca * sh) * iS;
        var dd = sdf(X, Y);
        var t = 1 - smooth(-soft2, soft, dd);
        var k = (t * 255 + 0.5) | 0;
        if (k < 0) k = 0; else if (k > 255) k = 255;
        k *= 3; out[0] = tab[k]; out[1] = tab[k + 1]; out[2] = tab[k + 2];
      }
      var c1 = [0, 0, 0], c2 = [0, 0, 0];
      for (var y = 0; y < h; y++) {
        var j = y * w * 4;
        for (var x = 0; x < w; x++, j += 4) {
          var s = (x + 0.5 - w / 2) * ca + (y + 0.5 - h / 2) * sa + ex / 2;
          var bf = s / bw, bi = Math.floor(bf);
          if (bi < 0) bi = 0; else if (bi > n - 1) bi = n - 1;
          var f = bf - bi, dpx = Math.min(f, 1 - f) * bw;
          col(x + 0.5, y + 0.5, bi, c1);
          var R1 = c1[0], G1 = c1[1], B1 = c1[2];
          if (dpx < 0.5) {
            var nb = f < 0.5 ? bi - 1 : bi + 1;
            if (nb >= 0 && nb < n) { col(x + 0.5, y + 0.5, nb, c2); var wn = 0.5 - dpx; R1 += (c2[0] - R1) * wn; G1 += (c2[1] - G1) * wn; B1 += (c2[2] - B1) * wn; }
          }
          if (p.gap !== 'none') {
            var atEdge = (f < 0.5 ? bi > 0 : bi < n - 1);
            if (atEdge) {
              var q = dpx * igw, e = Math.exp(-q * q);
              if (gapC) { R1 += (gapC[0] - R1) * e * 0.85; G1 += (gapC[1] - G1) * e * 0.85; B1 += (gapC[2] - B1) * e * 0.85; }
              else { var m = 1 - 0.38 * e; R1 *= m; G1 *= m; B1 *= m; }
            }
          }
          d[j] = R1; d[j + 1] = G1; d[j + 2] = B1; d[j + 3] = 255;
        }
      }
      grainData(d, env, p.grain / 100 * 0.7, 1.3, false);
      ctx.putImageData(im, 0, 0);
    },
    q: { edges: [0.001, 0.62] },
    check: function (p, m) { return flatCheck(p, m); }
  });

  /* ------------------------------------------------------------------ 4. Pixel stretch */
  function sweepField(p, w, h, cs) {
    /* ramp: ground, the colours spread over the middle, ground again; the ground holds a margin on both sides */
    var inner = cs.slice(1), list = [cs[0]].concat(inner, [cs[0]]), stops = [0], m = 0.22;
    for (var i = 0; i < inner.length; i++) stops.push(inner.length > 1 ? m + (1 - 2 * m) * i / (inner.length - 1) : 0.5);
    stops.push(1);
    var tab = U.ramp(list, 256, stops);
    var a = p.tilt * Math.PI / 180, gx = Math.cos(a), gy = Math.sin(a), S = Math.min(w, h);
    var width = p.width / 100, kind = p.sweep, bend = p.bend / 100;
    var ext = Math.abs(w * gx) + Math.abs(h * gy);
    return function (x, y, o) {
      var q;
      if (kind === 'glow') {
        var dx = (x - w * 0.5) / S, dy = (y - h * 0.5) / S, rr = Math.sqrt(dx * dx + dy * dy * 0.8) / (0.2 + 0.55 * width);
        q = (1 - m) * (1 - rr);           /* centre: the last colour; out to the ground */
        if (bend) q += bend * 0.12 * dx;
      } else {
        var px = x - w / 2, py = y - h / 2;
        var along = (px * gx + py * gy) / ext, across = (-px * gy + py * gx) / ext;   /* both about -0.5..0.5 */
        if (kind === 'arc') along += bend * 1.4 * across * across - bend * 0.12;
        else along += bend * 0.3 * across;
        q = along / (0.22 + 0.62 * width) + 0.5;
      }
      q = q < 0 ? 0 : q > 1 ? 1 : q;
      var k = Math.round(q * 255) * 3;
      o[0] = tab[k]; o[1] = tab[k + 1]; o[2] = tab[k + 2];
    };
  }
  B.add({
    id: 'stretch', name: 'Pixel stretch', desc: 'Bands of stretched colour, like a slit-scan photo', words: 'pixel stretch slit scan bands smear spectrum glitch scanlines',
    mode: 'both',
    palettes: ['spectrum', 'ocean', 'ember', 'aurora', 'berry', 'plum', 'lilac', 'sunset', 'citrus', 'lagoon', 'rose'],
    params: [
      { key: 'colors', label: 'Colours', type: 'colors', def: ['#07080C', '#1D3FBF', '#9FD2F2', '#F3E7CF', '#E08A2E', '#5A1C08'], min: 2, max: 6 },
      { key: 'bands', label: 'Bands', type: 'range', min: 3, max: 40, step: 1, def: 10 },
      { key: 'angle', label: 'Direction', type: 'range', min: -90, max: 90, step: 1, def: 0, unit: '°' },
      { key: 'stretch', label: 'Stretch', type: 'range', min: 0, max: 100, step: 1, def: 92 },
      { key: 'jitter', label: 'Band jitter', type: 'range', min: 0, max: 100, step: 1, def: 35 },
      { key: 'blur', label: 'Blur', type: 'range', min: 0, max: 150, step: 1, def: 40 },
      { key: 'sweep', label: 'Source', type: 'select', def: 'diagonal', options: [['diagonal', 'Diagonal sweep'], ['arc', 'Arc'], ['glow', 'Glow']], photo: false },
      { key: 'tilt', label: 'Sweep angle', type: 'range', min: -80, max: 80, step: 1, def: 55, unit: '°', photo: false },
      { key: 'width', label: 'Sweep width', type: 'range', min: 20, max: 100, step: 1, def: 70, photo: false },
      { key: 'bend', label: 'Bend', type: 'range', min: -100, max: 100, step: 1, def: 15, photo: false },
      { key: 'fall', label: 'Darkness falloff', type: 'range', min: 0, max: 100, step: 1, def: 25 },
      { key: 'scan', label: 'Scanlines', type: 'range', min: 0, max: 100, step: 1, def: 20 },
      { key: 'grain', label: 'Noise', type: 'range', min: 0, max: 100, step: 1, def: 18 }
    ],
    presets: [
      { name: 'Spectrum fall', p: { colors: ['#07080C', '#1D3FBF', '#9FD2F2', '#F3E7CF', '#E08A2E', '#5A1C08'], bands: 10, angle: 0, stretch: 92, jitter: 35, blur: 40, sweep: 'diagonal', tilt: 55, width: 70, bend: 15, fall: 25, scan: 20, grain: 18, seed: 3 } },
      { name: 'Ocean slit', p: { colors: ['#03122B', '#0B3D91', '#2F7BEA', '#9CC9FF', '#EEF6FF'], bands: 14, angle: 0, stretch: 95, jitter: 30, blur: 50, sweep: 'arc', tilt: 40, width: 60, bend: 50, fall: 30, scan: 15, grain: 16, seed: 5 } },
      { name: 'Ember steps', p: { colors: ['#2A0606', '#7A1607', '#D9480F', '#FF8A3D', '#FFD9A8'], bands: 8, angle: 0, stretch: 100, jitter: 45, blur: 35, sweep: 'diagonal', tilt: -50, width: 75, bend: -20, fall: 20, scan: 25, grain: 20, seed: 7 } },
      { name: 'Aurora sideways', p: { colors: ['#06141B', '#0F5257', '#2BC48A', '#B8F2C9', '#F2FFF7'], bands: 12, angle: 90, stretch: 90, jitter: 35, blur: 45, sweep: 'diagonal', tilt: 35, width: 65, bend: 20, fall: 25, scan: 15, grain: 16, seed: 9 } },
      { name: 'Berry glow', p: { colors: ['#14031F', '#4E0D5C', '#B0127A', '#FF5E8E', '#FFD0C2'], bands: 9, angle: 0, stretch: 95, jitter: 40, blur: 40, sweep: 'glow', tilt: 0, width: 70, bend: 0, fall: 20, scan: 20, grain: 18, seed: 11 } },
      { name: 'Sunset fine', p: { colors: ['#FFF4E2', '#FFB000', '#FF5A1F', '#E0151B'], bands: 24, angle: 0, stretch: 88, jitter: 25, blur: 30, sweep: 'diagonal', tilt: 60, width: 80, bend: 10, fall: 0, scan: 10, grain: 14, seed: 13 } },
      { name: 'Lilac tilt', p: { colors: ['#1C0F3D', '#4B2A9E', '#8B6CE0', '#C9B8F0', '#F4F0FA'], bands: 11, angle: -20, stretch: 92, jitter: 35, blur: 45, sweep: 'arc', tilt: 50, width: 70, bend: -40, fall: 30, scan: 20, grain: 18, seed: 15 } },
      { name: 'Lagoon wide', p: { colors: ['#062436', '#0B5F78', '#22A6B3', '#9EE3E0', '#F2FBFB'], bands: 6, angle: 0, stretch: 100, jitter: 50, blur: 60, sweep: 'diagonal', tilt: 45, width: 60, bend: 30, fall: 30, scan: 25, grain: 18, seed: 17 } },
      { name: 'Rose soft', p: { colors: ['#2B1416', '#7C3A3F', '#D88C83', '#F6C9B8', '#FFF1EA'], bands: 16, angle: 0, stretch: 80, jitter: 30, blur: 55, sweep: 'glow', tilt: 0, width: 80, bend: 0, fall: 20, scan: 10, grain: 16, seed: 19 } }
    ],
    rand: function (R, env) {
      var bands = R.wpick([[R.int(5, 9), 3], [R.int(9, 16), 5], [R.int(16, 30), 2]]);
      var c = R.palette(this && this.palettes ? this.palettes : null);
      var ground = U.luma(U.hex(c[0])), last = U.luma(U.hex(c[c.length - 1]));
      /* prefer a dark ground under light colours */
      if (ground > last && R.chance(0.7)) c = c.reverse();
      var sweep = R.wpick([['diagonal', 5], ['arc', 3], ['glow', 2]]);
      return {
        bands: bands, colors: c, sweep: sweep,
        angle: R.wpick([[0, 6], [90, 2], [R.int(-25, 25), 2]]),
        stretch: R.int(78, 100), jitter: bands > 16 ? R.int(10, 35) : R.int(20, 55),
        blur: R.int(20, 70), tilt: (R.chance(0.5) ? 1 : -1) * R.int(30, 65), width: R.int(50, 85),
        bend: R.int(-50, 50), fall: R.int(0, 40), scan: R.int(0, 35), grain: R.int(8, 26)
      };
    },
    render: function (ctx, p, env) {
      var w = env.w, h = env.h, u = env.u, r = env.rng;
      var cs = spread(cols(p), 80);
      var F = frame(env, p.angle, env.src ? Math.max(env.w, env.h) * 0.9 : 380, 0.1, env.src ? clamp((p.blur + 4) * u / 8, 1, 4) : 1), P;
      if (env.src) { drawPhoto(F, env.src); P = U.planes(F.c, F.Rw, F.Rh); }
      else P = fieldPlanes(F, sweepField(p, w, h, cs));
      var k = F.k, ik = 1 / k, ikt = 1 / F.kt;
      U.blurPlanes(P, 1.5 * u * ik, (p.blur + 4) * u * ikt);
      var n = Math.max(1, p.bands | 0), bw = F.ex / n * ik, s0 = F.s0;
      var jit = p.jitter / 100, st = p.stretch / 100;
      var sk = [], tk = [];
      for (var i = 0; i < n; i++) {
        sk.push(s0 + (i + 0.5 + (r() - 0.5) * jit * 0.9) * bw);
        tk.push((r() - 0.5) * jit * 0.12 * F.ey * ikt);
      }
      var Pw = P.w, Ph = P.h, PR = P.r, PG = P.g, PB = P.b;
      function samp(x, y, out) {
        x = x < 0 ? 0 : x > Pw - 1.001 ? Pw - 1.001 : x; y = y < 0 ? 0 : y > Ph - 1.001 ? Ph - 1.001 : y;
        var xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, j = yi * Pw + xi;
        var A = (1 - fx) * (1 - fy), Bq = fx * (1 - fy), C = (1 - fx) * fy, D = fx * fy;
        out[0] = PR[j] * A + PR[j + 1] * Bq + PR[j + Pw] * C + PR[j + Pw + 1] * D;
        out[1] = PG[j] * A + PG[j + 1] * Bq + PG[j + Pw] * C + PG[j + Pw + 1] * D;
        out[2] = PB[j] * A + PB[j + 1] * Bq + PB[j + Pw] * C + PB[j + Pw + 1] * D;
      }
      function band(bi, s, t, out) { samp(s + (sk[bi] - s) * st, t + tk[bi], out); }
      var cs2 = F.cs, sn = F.sn, cx = w / 2, cy = h / 2, hw = F.Rw / 2, hh = F.Rh / 2;
      var im = ctx.createImageData(w, h), d = im.data, c1 = [0, 0, 0], c2 = [0, 0, 0];
      var soft = Math.max(0.6, 1.2 * u), fall = p.fall / 100, iey = 2 * F.kt / F.ey;
      var scan = p.scan / 100, per = Math.max(2.5, 4 * u), ip = 1 / per;
      for (var y = 0; y < h; y++) {
        var dy = y + 0.5 - cy, dx0 = 0.5 - cx;
        var s = (dx0 * cs2 + dy * sn) * ik + hw, t = (-dx0 * sn + dy * cs2) * ikt + hh;
        var ds = cs2 * ik, dt = -sn * ikt, j = y * w * 4;
        for (var x = 0; x < w; x++, j += 4, s += ds, t += dt) {
          var bf = (s - s0) / bw, bi = Math.floor(bf);
          if (bi < 0) bi = 0; else if (bi > n - 1) bi = n - 1;
          var f = bf - bi, dpx = Math.min(f, 1 - f) * bw * k;
          band(bi, s, t, c1);
          var R1 = c1[0], G1 = c1[1], B1 = c1[2];
          if (dpx < soft) {
            var nb = f < 0.5 ? bi - 1 : bi + 1;
            if (nb >= 0 && nb < n) { band(nb, s, t, c2); var wn = 0.5 * (1 - dpx / soft); R1 += (c2[0] - R1) * wn; G1 += (c2[1] - G1) * wn; B1 += (c2[2] - B1) * wn; }
          }
          var m = 1;
          if (fall > 0) {
            var tn = (t - hh) * iey; if (tn < 0) tn = -tn;
            var fz = (tn - 0.35) * 1.4286; fz = fz < 0 ? 0 : fz > 1 ? 1 : fz;
            m -= fall * fz * fz * (3 - 2 * fz) * 0.85;
          }
          if (scan > 0) { var ph = (t - hh) * F.kt * ip; ph = ph - Math.floor(ph); m *= 1 - scan * 0.16 * SIN[(ph * 1024) | 0]; }
          d[j] = R1 * m; d[j + 1] = G1 * m; d[j + 2] = B1 * m; d[j + 3] = 255;
        }
      }
      grainData(d, env, p.grain / 100 * 0.5, 1.2, true);
      ctx.putImageData(im, 0, 0);
    },
    q: { edges: [0.002, 0.62], photo: { sim: 0.12, edges: [0.001, 0.62] } },
    check: function (p, m, withPhoto) { return withPhoto ? '' : flatCheck(p, m); }
  });
})();

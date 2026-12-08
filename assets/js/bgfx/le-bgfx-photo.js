/* JustEdit: texture and photo looks for LE.bgfx (assets/js/le-bgfx.js): Woven, Motion streaks and Dot lens grid.
   Each works as a photo filter (env.src) and as a background built from colours (a soft generated scene or gradient
   stands in for the photo). Lengths are in units of env.u (1/1000 of the short side), so threads, streaks and dots look
   the same in a preview and a full-size export. docs/BGFX.md is the guide. */
(function () {
  'use strict';
  var B = window.LE && window.LE.bgfx;
  if (!B) return;
  var U = B.U, clamp = U.clamp, lerp = U.lerp, smooth = U.smooth;
  var TAU = Math.PI * 2, PI = Math.PI;

  /* ------------------------------------------------------------------ local helpers */
  function rgbs(colors) { return (colors && colors.length ? colors : ['#000000', '#FFFFFF']).map(U.hex); }
  function byLuma(colors) { return rgbs(colors).sort(function (a, b) { return U.luma(a) - U.luma(b); }); }
  function sat(c) { var mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]); return mx > 0 ? (mx - mn) / mx : 0; }
  function mostSat(cs) { var b = cs[0], bs = -1; cs.forEach(function (c) { var s = sat(c) * (0.4 + U.luma(c) / 255); if (s > bs) { bs = s; b = c; } }); return b; }
  var WHITE = [255, 255, 255], BLACK = [0, 0, 0];
  function gauss(R) { return (R() + R() + R() - 1.5) * 1.1547; }
  function hiq(g) { g.imageSmoothingEnabled = true; try { g.imageSmoothingQuality = 'high'; } catch (e) {} }
  /* Draw a scene in full-size coordinates onto a canvas 1/f the size, blur it there (cheap) and scale it back up. */
  function softDraw(w, h, f, blurPx, draw) {
    var sw = Math.max(8, Math.round(w / f)), sh = Math.max(8, Math.round(h / f));
    var c = U.canvas(sw, sh), g = U.ctx2d(c);
    g.setTransform(sw / w, 0, 0, sh / h, 0, 0);
    draw(g);
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (blurPx > 0) { var P = U.planes(c); U.blurPlanes(P, blurPx * sw / w, blurPx * sh / h, 3); U.putPlanes(g, P); }
    var o = U.canvas(w, h), go = U.ctx2d(o);
    hiq(go);
    go.drawImage(c, 0, 0, w, h);
    return o;
  }
  function blob(g, x, y, r, c, a) {
    var gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, U.rgba(c, a)); gr.addColorStop(0.55, U.rgba(c, a * 0.6)); gr.addColorStop(1, U.rgba(c, 0));
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  function disc(g, x, y, r, c, a) { g.fillStyle = U.rgba(c, a); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  /* Gradient map: mix each pixel toward the colour ramp read by its brightness. */
  function tintData(d, n, colors, amt) {
    if (!(amt > 0)) return;
    var tab = U.ramp(byLuma(colors), 256);
    for (var i = 0, j = 0; i < n; i++, j += 4) {
      var L = (d[j] * 0.2126 + d[j + 1] * 0.7152 + d[j + 2] * 0.0722) | 0, k = clamp(L, 0, 255) * 3;
      d[j] += (tab[k] - d[j]) * amt; d[j + 1] += (tab[k + 1] - d[j + 1]) * amt; d[j + 2] += (tab[k + 2] - d[j + 2]) * amt;
    }
  }
  /* planes of a canvas blurred by r px; big radii are blurred on a smaller copy (same look, a fraction of the work) */
  function softPlanes(src, w, h, r) {
    var k = r >= 4 ? Math.min(4, Math.floor(r / 2)) : 1;
    if (k > 1) {
      var sw = Math.max(4, Math.round(w / k)), sh = Math.max(4, Math.round(h / k)), c = U.canvas(sw, sh), g = U.ctx2d(c);
      hiq(g); g.drawImage(src, 0, 0, sw, sh);
      var Q = U.planes(c); U.blurPlanes(Q, r / k, r / k, 3); U.putPlanes(g, Q);
      var o = U.canvas(w, h), go = U.ctx2d(o); hiq(go); go.drawImage(c, 0, 0, w, h);
      return U.planes(o);
    }
    var P = U.planes(src, w, h);
    if (r >= 0.5) U.blurPlanes(P, r, r, 3);
    return P;
  }
  function grainOf(ctx, p, env) { U.grain(ctx, env.w, env.h, (p.grain / 100) * 0.32, env.seed, Math.max(1, 0.9 * env.u)); }
  /* Low-resolution brightness (0..1) of a canvas, blurred, plus its gradient. For relief that follows the picture. */
  function lowLuma(src, w, h, f, blurLow) {
    var sw = Math.max(4, Math.round(w / f)), sh = Math.max(4, Math.round(h / f));
    var c = U.canvas(sw, sh), g = U.ctx2d(c);
    hiq(g); g.drawImage(src, 0, 0, sw, sh);
    var d = g.getImageData(0, 0, sw, sh).data, n = sw * sh, L = new Float32Array(n);
    for (var i = 0, j = 0; i < n; i++, j += 4) L[i] = (d[j] * 0.2126 + d[j + 1] * 0.7152 + d[j + 2] * 0.0722) / 255;
    U.blurChannel(L, sw, sh, blurLow, blurLow, 3);
    var gx = new Float32Array(n), gy = new Float32Array(n);
    for (var y = 0; y < sh; y++) for (var x = 0; x < sw; x++) {
      var k = y * sw + x;
      gx[k] = (L[y * sw + Math.min(sw - 1, x + 1)] - L[y * sw + Math.max(0, x - 1)]) * 0.5;
      gy[k] = (L[Math.min(sh - 1, y + 1) * sw + x] - L[Math.max(0, y - 1) * sw + x]) * 0.5;
    }
    return { w: sw, h: sh, sx: sw / w, sy: sh / h, L: L, gx: gx, gy: gy };
  }
  /* bilinear read of one channel; o.v */
  function bil(arr, W, H, x, y) {
    x = x < 0 ? 0 : x > W - 1.001 ? W - 1.001 : x; y = y < 0 ? 0 : y > H - 1.001 ? H - 1.001 : y;
    var xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, i = yi * W + xi;
    return (arr[i] * (1 - fx) + arr[i + 1] * fx) * (1 - fy) + (arr[i + W] * (1 - fx) + arr[i + W + 1] * fx) * fy;
  }

  /* ------------------------------------------------------------------ generated scenes (no photo) */
  /* Sky, cloud and a rolling hill: the woven look's default subject. cs sorted dark to light. */
  function sceneSky(g, w, h, cs, R, S) {
    var n = cs.length, dark = cs[0], light = cs[n - 1], mid = cs[Math.floor((n - 1) / 2)], acc = mostSat(cs);
    var top = U.mix(cs[Math.min(1, n - 1)], dark, 0.25), bot = U.mix(mid, light, 0.35);
    var gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, U.rgba(top)); gr.addColorStop(0.7, U.rgba(bot)); gr.addColorStop(1, U.rgba(bot));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    var cx = w * (0.3 + 0.4 * R()), cy = h * (0.28 + 0.14 * R()), cw = w * (0.6 + 0.4 * R()), k;
    var cloud = U.mix(light, WHITE, 0.25);
    /* cumulus: puffs piled up from a flat base, lit from the top */
    var shadeC = U.mix(cloud, mid, 0.35);
    for (k = 0; k < 90; k++) {
      var ox = gauss(R) * cw * 0.3, fall = 1 - Math.min(1, Math.abs(ox) / (cw * 0.62));
      var r = S * (0.04 + 0.1 * R()) * (0.35 + 0.65 * fall), oy = -R() * S * 0.2 * fall + r * 0.5;
      blob(g, cx + ox, cy + oy + r * 0.25, r, shadeC, 0.55);
      blob(g, cx + ox - r * 0.15, cy + oy - r * 0.1, r * 0.85, cloud, 0.8);
    }
    var pink = U.mix(acc, light, 0.45);
    for (k = 0; k < 7; k++) blob(g, cx + gauss(R) * cw * 0.3, cy + S * (0.02 + 0.05 * R()), S * (0.05 + 0.06 * R()), pink, 0.4);
    var y0 = h * (0.56 + 0.12 * R()), y1 = h * (0.5 + 0.25 * R()), bx = w * (0.25 + 0.5 * R());
    g.beginPath(); g.moveTo(-10, y0);
    g.bezierCurveTo(bx * 0.5, y0 - h * 0.1, bx, y1 - h * 0.08, w + 10, y1);
    g.lineTo(w + 10, h + 10); g.lineTo(-10, h + 10); g.closePath();
    var hill = U.mix(acc, mid, 0.5), hg = g.createLinearGradient(0, Math.min(y0, y1) - h * 0.1, 0, h);
    hg.addColorStop(0, U.rgba(U.mix(hill, light, 0.12))); hg.addColorStop(0.45, U.rgba(U.mix(hill, dark, 0.5))); hg.addColorStop(1, U.rgba(U.mix(hill, dark, 0.25)));
    g.fillStyle = hg; g.fill();
    blob(g, w * (0.15 + 0.3 * R()), Math.max(y0, y1) + h * 0.05, S * 0.32, dark, 0.55);
  }
  function sceneBlobs(g, w, h, cs, R, S) {
    var n = cs.length, gr = g.createLinearGradient(0, 0, w * 0.3, h);
    gr.addColorStop(0, U.rgba(cs[n - 1])); gr.addColorStop(1, U.rgba(cs[Math.floor(n / 2)]));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    var m = 7 + Math.floor(R() * 4);
    for (var k = 0; k < m; k++) {
      var c = cs[Math.floor(R() * n)];
      blob(g, w * (R() * 1.1 - 0.05), h * (R() * 1.1 - 0.05), S * (0.18 + 0.28 * R()), c, 0.9);
    }
    blob(g, w * (0.2 + 0.6 * R()), h * (0.2 + 0.6 * R()), S * 0.3, U.mix(cs[n - 1], WHITE, 0.4), 0.8);
    blob(g, w * (0.2 + 0.6 * R()), h * (0.2 + 0.6 * R()), S * 0.34, cs[0], 0.7);
  }
  function sceneDunes(g, w, h, cs, R, S) {
    var n = cs.length, gr = g.createLinearGradient(0, 0, 0, h * 0.6);
    gr.addColorStop(0, U.rgba(U.mix(cs[n - 1], cs[Math.max(0, n - 2)], 0.6))); gr.addColorStop(1, U.rgba(U.mix(cs[n - 1], WHITE, 0.3)));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    blob(g, w * (0.2 + 0.6 * R()), h * (0.12 + 0.15 * R()), S * 0.22, U.mix(cs[n - 1], WHITE, 0.6), 0.9);
    var layers = 4;
    for (var i = 0; i < layers; i++) {
      var t = i / (layers - 1), yb = h * (0.36 + 0.17 * i + 0.04 * R()), amp = h * (0.05 + 0.05 * R()), ph = R() * TAU, fr = 0.8 + R() * 1.4;
      var col = U.mix(cs[Math.max(0, n - 2 - Math.round(t * (n - 2)))], cs[0], t * 0.45);
      g.beginPath(); g.moveTo(-10, h + 10);
      for (var x = -10; x <= w + 10; x += w / 40) g.lineTo(x, yb + amp * Math.sin(ph + fr * TAU * x / w) + amp * 0.4 * Math.sin(ph * 2 + 2.7 * fr * TAU * x / w));
      g.lineTo(w + 10, h + 10); g.closePath();
      var lg = g.createLinearGradient(0, yb - amp, 0, yb + h * 0.25);
      lg.addColorStop(0, U.rgba(U.mix(col, WHITE, 0.18))); lg.addColorStop(1, U.rgba(U.mix(col, BLACK, 0.12)));
      g.fillStyle = lg; g.fill();
    }
  }
  /* Foliage clumps and highlights against a sky gradient: the motion look's default subject. */
  function sceneFoliage(g, w, h, cs, R, S) {
    var n = cs.length, light = cs[n - 1], acc = mostSat(cs);
    var gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, U.rgba(U.mix(light, cs[Math.max(0, n - 2)], 0.25))); gr.addColorStop(1, U.rgba(U.mix(cs[Math.max(0, n - 2)], cs[Math.floor(n / 2)], 0.5)));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    var y0 = h * (0.35 + 0.25 * R()), y1 = h * (0.15 + 0.3 * R()), k, m = 420;
    var darks = cs.slice(0, Math.max(2, n - 1)), mids = cs.slice(1, Math.max(2, n));
    g.fillStyle = U.rgba(U.mix(cs[0], cs[1] || cs[0], 0.5));
    g.beginPath(); g.moveTo(0, y0 + h * 0.15); g.lineTo(w, y1 + h * 0.15); g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fill();
    for (k = 0; k < m; k++) {
      var t = R(), x = w * t, edge = lerp(y0, y1, t), y = R() < 0.5 ? edge + Math.abs(gauss(R)) * h * 0.2 - h * 0.04 : edge + R() * (h - edge + 20);
      var c = (R() < 0.6 ? darks : mids)[Math.floor(R() * (R() < 0.6 ? darks : mids).length)] || darks[0], r = S * (0.006 + 0.03 * R() * R());
      disc(g, x, y, r, c, 0.85);
      if (R() < 0.45) disc(g, x + gauss(R) * r, y + gauss(R) * r, r * 0.6, U.mix(c, acc, 0.5), 0.8);
    }
    for (k = 0; k < 160; k++) {
      var t2 = R(), x2 = w * t2, y2 = lerp(y0, y1, t2) + Math.abs(gauss(R)) * h * 0.4;
      disc(g, x2, y2, S * (0.004 + 0.01 * R()), U.mix(light, acc, R() * 0.5), 0.9);
    }
  }
  function sceneLights(g, w, h, cs, R, S) {
    var n = cs.length, gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, U.rgba(U.mix(cs[0], BLACK, 0.3))); gr.addColorStop(1, U.rgba(U.mix(cs[0], cs[1] || cs[0], 0.5)));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    var k;
    for (k = 0; k < 5; k++) blob(g, w * R(), h * R(), S * (0.2 + 0.2 * R()), cs[Math.min(n - 1, 1 + Math.floor(R() * (n - 1)))], 0.35);
    g.globalCompositeOperation = 'lighter';
    var m = 90 + Math.floor(R() * 50), band = h * (0.3 + 0.4 * R());
    for (k = 0; k < m; k++) {
      var c = cs[Math.min(n - 1, 1 + Math.floor(R() * (n - 1)))];
      var y = band + gauss(R) * h * 0.4, r = S * (0.006 + 0.03 * R() * R());
      blob(g, w * R(), y, r * 2.2, c, 0.5);
      disc(g, w * R(), y + gauss(R) * h * 0.05, r * 0.5, U.mix(c, WHITE, 0.5), 0.55);
    }
    g.globalCompositeOperation = 'source-over';
  }
  function sceneField(g, w, h, cs, R, S) {
    var n = cs.length, gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, U.rgba(cs[n - 1])); gr.addColorStop(0.5, U.rgba(cs[Math.floor(n / 2)])); gr.addColorStop(1, U.rgba(cs[0]));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    var k;
    for (k = 0; k < 10; k++) blob(g, w * R(), h * R(), S * (0.15 + 0.25 * R()), cs[Math.floor(R() * n)], 0.8);
    for (k = 0; k < 320; k++) {
      var c = cs[Math.floor(R() * n)];
      disc(g, w * R(), h * R(), S * (0.003 + 0.014 * R() * R()), R() < 0.3 ? U.mix(c, WHITE, 0.6) : c, 0.8);
    }
  }
  function makeScene(kind, colors, env, f, blurUnits) {
    var w = env.w, h = env.h, S = Math.min(w, h), R = U.rng((env.seed * 31 + 17) >>> 0), cs = byLuma(colors);
    var fn = { sky: sceneSky, blobs: sceneBlobs, dunes: sceneDunes, foliage: sceneFoliage, lights: sceneLights, field: sceneField }[kind] || sceneSky;
    return softDraw(w, h, f, blurUnits * env.u, function (g) { fn(g, w, h, cs, R, S); });
  }

  /* ================================================================== Woven */
  var WEAVES = { twill: 0, plain: 1, satin: 2, basket: 3, herring: 4 };
  /* cosine of one turn: COS[(t * COSN | 0) & COSM] = cos(2 pi t) */
  var COSN = 4096, COSM = 4095, COS = new Float32Array(COSN);
  for (var ci = 0; ci < COSN; ci++) COS[ci] = Math.cos(TAU * ci / COSN);
  /* 1 where the warp (thread along b) lies on top in cell (i, j) */
  function weaveAt(wv, i, j) {
    var s;
    if (wv === 1) return ((i + j) & 1) === 0;
    if (wv === 2) return ((((2 * i + j) % 5) + 5) % 5) !== 0;
    if (wv === 3) return (((i >> 1) + (j >> 1)) & 1) === 0;
    if (wv === 4) s = (Math.floor(i / 4) & 1) ? j - i : i + j;
    else return ((i + j) & 3) !== 3;
    return (s & 3) < 2;
  }
  /* The weave as a shader in thread units (a across the warp, b across the weft). ev(a, b) writes o[0] = lit thread
     brightness (diffuse with a narrow groove) and o[1] = the sheen line along the top thread. Threads are round
     (cylinders); float ends dip where the next cell has the other thread on top. Means are measured once so the
     pattern can fade to its average when threads get too small to draw. */
  function weaveShader(wv, lxr, lyr, kpow) {
    var o = [0, 0], LZ = 0.62, LL = 0.785;
    var hx = lxr * LL, hy = lyr * LL, hz = LZ + 1, hn = Math.sqrt(hx * hx + hy * hy + hz * hz);
    hx /= hn; hy /= hn; hz /= hn;
    function ev(a, b) {
      var ia = Math.floor(a + 0.5), jb = Math.floor(b + 0.5), fa = a - ia, fb = b - jb, warp = weaveAt(wv, ia, jb);
      var q, e, sg, win = 1, la, ha, ll, hl;
      if (warp) { q = fa * 2; e = fb; sg = fb > 0 ? 1 : -1; if (!weaveAt(wv, ia, jb + sg)) win = endWin(fb * sg); la = lxr; ha = hx; ll = lyr; hl = hy; }
      else { q = fb * 2; e = fa; sg = fa > 0 ? 1 : -1; if (weaveAt(wv, ia + sg, jb)) win = endWin(fa * sg); la = lyr; ha = hy; ll = lxr; hl = hx; }
      /* normal of a round thread across q, tilted down along the thread near a float end */
      var nq = q * 0.92, tl = (1 - win) * 0.25 * sg, nz2 = 1 - nq * nq - tl * tl;
      var nz = nz2 > 0 ? Math.sqrt(nz2) : 0;
      var diff = nz * LZ + (nq * la + tl * ll) * LL;
      var q2 = q * q, ao = (1 - 0.5 * q2 * q2 * q2) * (0.92 + 0.08 * win);
      o[0] = ao * (0.42 + 0.58 * (diff > 0 ? diff : 0));
      var sp = nz * hz + nq * ha + tl * hl;
      sp = sp > 0 ? sp : 0;
      for (var k = 0; k < kpow; k++) sp *= sp;
      o[1] = sp * win * (0.35 + 1.3 * U.hash2(ia, jb, 77));
    }
    var st = 0, ss = 0, n = 0;
    for (var y = 0; y < 48; y++) for (var x = 0; x < 48; x++) { ev(x / 4 + 0.125, y / 4 + 0.125); st += o[0]; ss += o[1]; n++; }
    return { ev: ev, o: o, meanT: st / n, meanS: ss / n };
  }
  function endWin(e) { var t = e < 0.3 ? 1 : (0.5 - e) / 0.2; t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
  /* blurred brightness and its slope, scaled up to w x h: r = brightness, g and b = slope (128 = flat) */
  function reliefMap(src, w, h, u) {
    var f = Math.max(2, Math.round(4 * Math.max(1, u))), LL = lowLuma(src, w, h, f, Math.max(1, Math.round(14 * u / f)));
    var lr = 14 * u / f, n = LL.w * LL.h, c = U.canvas(LL.w, LL.h), g = U.ctx2d(c), im = g.createImageData(LL.w, LL.h), d = im.data;
    for (var i = 0, j = 0; i < n; i++, j += 4) { d[j] = LL.L[i] * 255; d[j + 1] = 128 + LL.gx[i] * lr * 300; d[j + 2] = 128 + LL.gy[i] * lr * 300; d[j + 3] = 255; }
    g.putImageData(im, 0, 0);
    var o = U.canvas(w, h), go = U.ctx2d(o);
    hiq(go); go.drawImage(c, 0, 0, w, h);
    return go.getImageData(0, 0, w, h).data;
  }
  B.add({
    id: 'woven', name: 'Woven', desc: 'A picture seen through fine woven fabric with a satin sheen', words: 'woven weave fabric cloth textile twill satin silk linen thread canvas',
    mode: 'both', colorsOnPhoto: true,
    palettes: ['ocean', 'lilac', 'aurora', 'mint', 'lagoon', 'rose', 'sakura', 'tube', 'citrus', 'tangerine', 'plum', 'spectrum'],
    params: [
      { key: 'colors', label: 'Colours', type: 'colors', def: ['#03122B', '#0B3D91', '#2F7BEA', '#9CC9FF', '#EEF6FF'], min: 2, max: 5 },
      { key: 'scene', label: 'Scene', type: 'select', options: [['sky', 'Sky and hill'], ['blobs', 'Soft blobs'], ['dunes', 'Dunes']], def: 'sky', photo: false },
      { key: 'weave', label: 'Weave', type: 'select', options: [['twill', 'Twill'], ['plain', 'Plain'], ['satin', 'Satin'], ['basket', 'Basket'], ['herring', 'Herringbone']], def: 'twill' },
      { key: 'thread', label: 'Thread size', type: 'range', min: 4, max: 20, step: 0.5, def: 6 },
      { key: 'angle', label: 'Angle', type: 'range', min: -90, max: 90, step: 1, def: 35, unit: '°' },
      { key: 'sheen', label: 'Sheen', type: 'range', min: 0, max: 100, step: 1, def: 55 },
      { key: 'relief', label: 'Depth', type: 'range', min: 10, max: 100, step: 1, def: 50 },
      { key: 'irid', label: 'Shimmer', type: 'range', min: 0, max: 100, step: 1, def: 30 },
      { key: 'soft', label: 'Softness', type: 'range', min: 0, max: 40, step: 0.5, def: 5 },
      { key: 'dye', label: 'Dye with colours', type: 'range', min: 0, max: 100, step: 1, def: 0, photo: true },
      { key: 'grain', label: 'Grain', type: 'range', min: 0, max: 100, step: 1, def: 18 }
    ],
    presets: [
      { name: 'Sky silk', p: { colors: ['#03122B', '#0B3D91', '#2F7BEA', '#9CC9FF', '#EEF6FF'], scene: 'sky', weave: 'twill', thread: 6, angle: 35, sheen: 60, relief: 50, irid: 35, soft: 5, dye: 0, grain: 18, seed: 3 } },
      { name: 'Lilac satin', p: { colors: ['#F4F0FA', '#C9B8F0', '#8B6CE0', '#4B2A9E', '#1C0F3D'], scene: 'blobs', weave: 'satin', thread: 5.5, angle: -28, sheen: 75, relief: 45, irid: 40, soft: 8, dye: 0, grain: 14, seed: 11 } },
      { name: 'Mint linen', p: { colors: ['#F3FBF6', '#B9EBCF', '#4CC38A', '#137A52', '#05301F'], scene: 'dunes', weave: 'plain', thread: 7, angle: 0, sheen: 35, relief: 60, irid: 10, soft: 4, dye: 0, grain: 22, seed: 5 } },
      { name: 'Rose basket', p: { colors: ['#2B1416', '#7C3A3F', '#D88C83', '#F6C9B8', '#FFF1EA'], scene: 'blobs', weave: 'basket', thread: 7, angle: 15, sheen: 45, relief: 55, irid: 25, soft: 6, dye: 0, grain: 18, seed: 21 } },
      { name: 'Lagoon herringbone', p: { colors: ['#F2FBFB', '#9EE3E0', '#22A6B3', '#0B5F78', '#062436'], scene: 'sky', weave: 'herring', thread: 5.5, angle: 90, sheen: 50, relief: 50, irid: 20, soft: 5, dye: 0, grain: 16, seed: 8 } },
      { name: 'Sakura twill', p: { colors: ['#FAF1F5', '#FFB3E6', '#FF4F9A', '#C4004F', '#4A0024'], scene: 'dunes', weave: 'twill', thread: 5, angle: 60, sheen: 65, relief: 45, irid: 45, soft: 6, dye: 0, grain: 14, seed: 13 } },
      { name: 'Citrus satin', p: { colors: ['#FFFBE8', '#FFE45C', '#FFB21E', '#FF6A00', '#7A2600'], scene: 'sky', weave: 'satin', thread: 6, angle: -40, sheen: 70, relief: 40, irid: 20, soft: 7, dye: 0, grain: 16, seed: 29 } },
      { name: 'Periwinkle cloth', p: { colors: ['#E9E7E3', '#1B1E6B', '#2F55E0', '#8FA4F0', '#F6CFE0'], scene: 'blobs', weave: 'plain', thread: 8.5, angle: 45, sheen: 40, relief: 65, irid: 30, soft: 5, dye: 0, grain: 20, seed: 31 } },
      { name: 'Aurora tweed', p: { colors: ['#06141B', '#0F5257', '#2BC48A', '#B8F2C9', '#F2FFF7'], scene: 'dunes', weave: 'herring', thread: 7, angle: -20, sheen: 40, relief: 60, irid: 15, soft: 4, dye: 0, grain: 24, seed: 7 } }
    ],
    rand: function (R, env) {
      var weave = R.wpick([['twill', 4], ['satin', 3], ['plain', 2], ['basket', 1.5], ['herring', 2]]);
      var o = {
        weave: weave,
        scene: R.wpick([['sky', 3], ['blobs', 2], ['dunes', 2]]),
        thread: R.wpick([[R.num(4.5, 7), 5], [R.num(7, 10), 3], [R.num(10, 14), 1]]),
        angle: R.wpick([[R.num(25, 60), 4], [R.num(-60, -25), 3], [R.pick([0, 90, 45, -45]), 2]]),
        sheen: weave === 'satin' ? R.num(55, 85) : R.num(30, 75),
        relief: R.num(35, 70),
        irid: R.wpick([[R.num(10, 30), 3], [R.num(30, 55), 2], [R.num(0, 8), 1]]),
        soft: R.wpick([[R.num(2, 8), 4], [R.num(8, 16), 2]]),
        grain: R.num(8, 28),
        dye: env.src ? R.wpick([[0, 5], [R.num(12, 35), 2]]) : 0
      };
      return o;
    },
    q: { edges: [0, 0.62], lumaStd: [10, 120], range: [34, 255], photo: { sim: 0.45, diff: 6 } },
    check: function (p, m, withPhoto) {
      if (m.meanL < 26) return 'too dark';
      if (m.meanL > 236) return 'washed out';
      return '';
    },
    render: function (ctx, p, env) {
      var w = env.w, h = env.h, u = env.u;
      var src = env.src || makeScene(p.scene, p.colors, env, 4, p.scene === 'blobs' ? 11 : p.scene === 'dunes' ? 5 : 6);
      var P = softPlanes(src, w, h, p.soft * u);
      var RM = reliefMap(src, w, h, u);
      var pitch = Math.max(1, p.thread * u), A = smooth(1.5, 3.4, pitch);
      var th = p.angle * PI / 180, c = Math.cos(th), s = Math.sin(th);
      var lx = -0.55, ly = -0.835, lxr = lx * c + ly * s, lyr = -lx * s + ly * c;
      var depth = p.relief / 100, sheen = p.sheen / 100, irid = p.irid / 100, dye = p.dye / 100;
      var wv = WEAVES[p.weave] || 0, tab = dye > 0 ? U.ramp(byLuma(p.colors), 256) : null;
      /* sheen line sharpness: as sharp as the thread width in pixels allows (no aliasing at small sizes) */
      var kpow = pitch < 3 ? 1 : pitch < 5 ? 2 : pitch < 9 ? 3 : 4;
      var W = weaveShader(wv, lxr, lyr, kpow);
      var meanT = W.meanT, meanS = W.meanS;
      var im = ctx.createImageData(w, h), d = im.data, C = COS, M = COSM;
      var inv = 1 / pitch, wf1 = 0.0042 / u / TAU, wf2 = 0.0029 / u / TAU, bandF = 0.0021 / u / TAU, iridF = 0.0011 / u;
      var ev = W.ev, o = W.o;
      for (var y = 0; y < h; y++) {
        for (var x = 0; x < w; x++) {
          var i = y * w + x, j = i * 4;
          var Lb = RM[j] / 255, gx = (RM[j + 1] - 128) / 300, gy = (RM[j + 2] - 128) / 300;
          var xr = x * c + y * s, yr = -x * s + y * c;
          var wob = 0.22 * C[((yr * wf1 + 0.207 * C[((xr * wf2) * COSN | 0) & M] - 0.25) * COSN | 0) & M];
          ev(xr * inv + wob + depth * 1.4 * (Lb - 0.5), yr * inv + 0.6 * wob - depth * 0.8 * (Lb - 0.5));
          var rel = (gx * lx + gy * ly) * 2.6 * depth;
          rel = rel < -0.3 ? -0.3 : rel > 0.3 ? 0.3 : rel;
          var shade = 0.97 - 0.03 * depth + A * depth * 0.7 * (o[0] - meanT) / meanT + rel;
          var band = 0.62 + 0.38 * C[((xr * bandF * 1.7 + yr * bandF + Lb * 0.64) * COSN | 0) & M];
          var sAmt = sheen * (0.15 + 0.85 * Lb) * band * (meanS + A * (o[1] - meanS)) * 1.7;
          var r0 = P.r[i], g0 = P.g[i], b0 = P.b[i];
          if (tab) {
            var k3 = clamp((r0 * 0.2126 + g0 * 0.7152 + b0 * 0.0722) | 0, 0, 255) * 3;
            r0 += (tab[k3] - r0) * dye; g0 += (tab[k3 + 1] - g0) * dye; b0 += (tab[k3 + 2] - b0) * dye;
          }
          var r1 = r0 * shade, g1 = g0 * shade, b1 = b0 * shade;
          r1 += sAmt * (255 - r1) * 0.85; g1 += sAmt * (255 - g1) * 0.85; b1 += sAmt * (255 - b1) * 0.85;
          if (irid > 0) {
            var ph = Lb * 1.6 + (xr - yr) * iridF + o[1] * 0.15, amp = irid * 44 * (0.2 + sAmt * 1.6) * (0.3 + 0.7 * Lb);
            var ki = (ph * COSN) | 0;
            r1 += amp * C[ki & M]; g1 += amp * 0.7 * C[(ki + 1365) & M]; b1 += amp * C[(ki + 2731) & M];
          }
          d[j] = r1; d[j + 1] = g1; d[j + 2] = b1; d[j + 3] = 255;
        }
      }
      ctx.putImageData(im, 0, 0);
      grainOf(ctx, p, env);
    }
  });

  /* ================================================================== Motion streaks */
  function boxRow(a, t, off, n, r) {
    var acc = 0, inv = 1 / (2 * r + 1), i, last = n - 1;
    for (i = -r; i <= r; i++) acc += a[off + (i < 0 ? 0 : i > last ? last : i)];
    for (i = 0; i < n; i++) {
      t[i] = acc * inv;
      var ia = i + r + 1, ib = i - r;
      acc += a[off + (ia > last ? last : ia)] - a[off + (ib < 0 ? 0 : ib)];
    }
    for (i = 0; i < n; i++) a[off + i] = t[i];
  }
  function shiftRow(a, t, off, n, sh) {
    if (!sh) return;
    var i, last = n - 1;
    for (i = 0; i < n; i++) { var k = i - sh; t[i] = a[off + (k < 0 ? 0 : k > last ? last : k)]; }
    for (i = 0; i < n; i++) a[off + i] = t[i];
  }
  B.add({
    id: 'motion', name: 'Motion streaks', desc: 'Panned-camera motion blur with long streaks and film grain', words: 'motion blur streaks speed pan panning long exposure movement grain',
    mode: 'both', colorsOnPhoto: true,
    palettes: ['aurora', 'mint', 'lagoon', 'ocean', 'citrus', 'ember', 'berry', 'sunset', 'tangerine', 'plum', 'lilac', 'rose'],
    params: [
      { key: 'colors', label: 'Colours', type: 'colors', def: ['#06141B', '#0F5257', '#2BC48A', '#B8F2C9', '#F2FFF7'], min: 2, max: 5 },
      { key: 'scene', label: 'Scene', type: 'select', options: [['foliage', 'Foliage'], ['lights', 'Lights'], ['field', 'Colour field']], def: 'foliage', photo: false },
      { key: 'angle', label: 'Angle', type: 'range', min: -90, max: 90, step: 1, def: 55, unit: '°' },
      { key: 'length', label: 'Length', type: 'range', min: 30, max: 400, step: 1, def: 150 },
      { key: 'vary', label: 'Streak variation', type: 'range', min: 0, max: 100, step: 1, def: 60 },
      { key: 'density', label: 'Streak density', type: 'range', min: 0, max: 100, step: 1, def: 55 },
      { key: 'glow', label: 'Highlight trails', type: 'range', min: 0, max: 100, step: 1, def: 45 },
      { key: 'keep', label: 'Keep detail', type: 'range', min: 0, max: 25, step: 1, def: 8 },
      { key: 'soft', label: 'Softness', type: 'range', min: 0, max: 30, step: 0.5, def: 2 },
      { key: 'tint', label: 'Tint with colours', type: 'range', min: 0, max: 100, step: 1, def: 0, photo: true },
      { key: 'grain', label: 'Grain', type: 'range', min: 0, max: 100, step: 1, def: 30 }
    ],
    presets: [
      { name: 'Forest pan', p: { colors: ['#06141B', '#0F5257', '#2BC48A', '#B8F2C9', '#F2FFF7'], scene: 'foliage', angle: 55, length: 150, vary: 60, density: 55, glow: 45, keep: 8, soft: 2, tint: 0, grain: 30, seed: 4 } },
      { name: 'Night lights', p: { colors: ['#14031F', '#4E0D5C', '#B0127A', '#FF5E8E', '#FFD0C2'], scene: 'lights', angle: 0, length: 220, vary: 70, density: 60, glow: 70, keep: 4, soft: 1.5, tint: 0, grain: 34, seed: 9 } },
      { name: 'Ocean drift', p: { colors: ['#03122B', '#0B3D91', '#2F7BEA', '#9CC9FF', '#EEF6FF'], scene: 'field', angle: -20, length: 170, vary: 55, density: 45, glow: 40, keep: 10, soft: 3, tint: 0, grain: 26, seed: 12 } },
      { name: 'Citrus rush', p: { colors: ['#FFFBE8', '#FFE45C', '#FFB21E', '#FF6A00', '#7A2600'], scene: 'foliage', angle: 90, length: 200, vary: 65, density: 65, glow: 50, keep: 6, soft: 2, tint: 0, grain: 28, seed: 6 } },
      { name: 'Ember trails', p: { colors: ['#2A0606', '#7A1607', '#D9480F', '#FF8A3D', '#FFD9A8'], scene: 'lights', angle: 30, length: 260, vary: 75, density: 70, glow: 75, keep: 3, soft: 1, tint: 0, grain: 32, seed: 15 } },
      { name: 'Mint breeze', p: { colors: ['#F3FBF6', '#B9EBCF', '#4CC38A', '#137A52', '#05301F'], scene: 'foliage', angle: -45, length: 130, vary: 55, density: 50, glow: 35, keep: 10, soft: 2.5, tint: 0, grain: 26, seed: 22 } },
      { name: 'Lagoon field', p: { colors: ['#F2FBFB', '#9EE3E0', '#22A6B3', '#0B5F78', '#062436'], scene: 'field', angle: 15, length: 190, vary: 60, density: 40, glow: 45, keep: 8, soft: 3, tint: 0, grain: 24, seed: 17 } },
      { name: 'Sunset sweep', p: { colors: ['#FFF4E2', '#FFB000', '#FF5A1F', '#E0151B'], scene: 'field', angle: 0, length: 240, vary: 65, density: 55, glow: 55, keep: 5, soft: 2, tint: 0, grain: 30, seed: 2 } },
      { name: 'Plum rain', p: { colors: ['#3D0020', '#8C0A3E', '#E8336D', '#FF9BC8', '#FFF0F6'], scene: 'lights', angle: 80, length: 180, vary: 70, density: 75, glow: 60, keep: 5, soft: 1, tint: 0, grain: 30, seed: 27 } }
    ],
    rand: function (R, env) {
      var photo = env.src;
      return {
        scene: R.wpick([['foliage', 3], ['lights', 2], ['field', 2]]),
        angle: R.wpick([[R.num(30, 65), 4], [R.num(-65, -30), 3], [R.pick([0, 0, 90, 15, -15, 75, -75]), 3]]),
        length: photo ? R.wpick([[R.num(50, 140), 5], [R.num(140, 220), 3]]) : R.wpick([[R.num(100, 200), 5], [R.num(200, 320), 3], [R.num(60, 100), 1]]),
        vary: R.num(40, 85),
        density: R.num(30, 80),
        glow: R.num(25, 75),
        keep: photo ? R.num(4, 20) : R.num(0, 12),
        soft: R.wpick([[R.num(0.5, 3), 4], [R.num(3, 8), 2]]),
        grain: R.num(15, 40),
        tint: photo ? R.wpick([[0, 5], [R.num(15, 40), 2]]) : 0
      };
    },
    q: { edges: [0.001, 0.62], photo: { sim: 0.3, diff: 6 } },
    check: function (p, m) {
      if (m.meanL < 18) return 'too dark';
      return '';
    },
    render: function (ctx, p, env) {
      var w = env.w, h = env.h, u = env.u;
      var S = env.src || makeScene(p.scene, p.colors, env, 2, 1.5);
      var th = p.angle * PI / 180, ac = Math.abs(Math.cos(th)), as = Math.abs(Math.sin(th));
      /* long streaks are smooth along their length: blur at half resolution in that direction */
      var kx = p.length * u >= 30 ? 2 : 1;
      var W2 = Math.ceil((w * ac + h * as) / kx) + 4, H2 = Math.ceil(w * as + h * ac) + 4, N = W2 * H2;
      var rc = U.canvas(W2, H2), rg = U.ctx2d(rc);
      hiq(rg);
      rg.translate(W2 / 2, H2 / 2); rg.scale(1 / kx, 1); rg.rotate(-th); rg.drawImage(S, -w / 2, -h / 2, w, h);
      rg.setTransform(1, 0, 0, 1, 0, 0);
      var im = rg.getImageData(0, 0, W2, H2), d = im.data;
      var R = new Float32Array(N), G = new Float32Array(N), Bl = new Float32Array(N), HL = new Float32Array(N);
      var x, y, i, j, valid = new Int8Array(H2);
      /* rows: fill the transparent ends with the edge colour so the blur never pulls in black */
      for (y = 0; y < H2; y++) {
        var row = y * W2, x0 = -1, x1 = -1;
        for (x = 0; x < W2; x++) if (d[(row + x) * 4 + 3] >= 128) { x0 = x; break; }
        if (x0 < 0) continue;
        for (x = W2 - 1; x >= x0; x--) if (d[(row + x) * 4 + 3] >= 128) { x1 = x; break; }
        valid[y] = 1;
        for (x = 0; x < W2; x++) {
          var xs = x < x0 ? x0 : x > x1 ? x1 : x;
          j = (row + xs) * 4; i = row + x;
          R[i] = d[j]; G[i] = d[j + 1]; Bl[i] = d[j + 2];
        }
      }
      var near = -1;
      for (y = 0; y < H2; y++) if (valid[y]) { near = y; break; }
      for (y = 0; y < H2; y++) {
        if (valid[y]) { near = y; continue; }
        if (near < 0) continue;
        R.copyWithin(y * W2, near * W2, near * W2 + W2); G.copyWithin(y * W2, near * W2, near * W2 + W2); Bl.copyWithin(y * W2, near * W2, near * W2 + W2);
      }
      /* highlights: the brightest tones, smeared longest */
      var glow = p.glow / 100, thr = 150;
      if (glow > 0) {
        var hist = new Uint32Array(256), cnt = 0;
        for (i = 0; i < N; i += 7) { hist[clamp((R[i] * 0.2126 + G[i] * 0.7152 + Bl[i] * 0.0722) | 0, 0, 255)]++; cnt++; }
        var acc = 0, p92 = 255;
        for (var k = 0; k < 256; k++) { acc += hist[k]; if (acc >= cnt * 0.92) { p92 = k; break; } }
        thr = clamp(p92 - 18, 90, 225);
        for (i = 0; i < N; i++) { var L = R[i] * 0.2126 + G[i] * 0.7152 + Bl[i] * 0.0722; HL[i] = L > thr ? (L - thr) / (256 - thr) : 0; }
      }
      var Lpx = p.length * u / kx, vary = p.vary / 100, bandW = lerp(26, 6, p.density / 100);
      var n1 = U.noise(env.seed + 101), n2 = U.noise(env.seed + 202), n3 = U.noise(env.seed + 303), n4 = U.noise(env.seed + 404);
      var tmp = new Float32Array(W2), bright = new Float32Array(H2);
      for (y = 0; y < H2; y++) {
        var yu = (y - H2 / 2) / u;
        var v = 0.62 * n1(yu / bandW, 0.5) + 0.38 * n2(yu / (bandW * 0.4), 3.5);
        v = clamp((v - 0.5) * 1.9 + 0.5, 0, 1);
        var len = 1 - vary * 0.6 * v;
        var r1 = Math.max(0, Math.round(Lpx * 0.5 * len * 0.5));
        var off = Math.round(vary * Lpx * 0.3 * (n3(yu / (bandW * 0.7), 7.5) - 0.5));
        bright[y] = 1 + vary * 0.32 * (n4(yu / (bandW * 0.5), 1.5) - 0.5);
        var o = y * W2;
        if (r1 >= 1) {
          boxRow(R, tmp, o, W2, r1); boxRow(R, tmp, o, W2, r1);
          boxRow(G, tmp, o, W2, r1); boxRow(G, tmp, o, W2, r1);
          boxRow(Bl, tmp, o, W2, r1); boxRow(Bl, tmp, o, W2, r1);
        }
        if (off) { shiftRow(R, tmp, o, W2, off); shiftRow(G, tmp, o, W2, off); shiftRow(Bl, tmp, o, W2, off); }
        if (glow > 0) {
          var rh = Math.max(1, Math.round(Lpx * 0.5 * (0.8 + 0.5 * n3(yu / bandW, 9.5)) * 0.62));
          boxRow(HL, tmp, o, W2, rh); boxRow(HL, tmp, o, W2, rh);
          if (off) shiftRow(HL, tmp, o, W2, off);
        }
      }
      var soft = p.soft * u;
      if (soft >= 0.5) {
        U.blurChannel(R, W2, H2, 0, soft, 2); U.blurChannel(G, W2, H2, 0, soft, 2); U.blurChannel(Bl, W2, H2, 0, soft, 2);
        if (glow > 0) U.blurChannel(HL, W2, H2, 0, soft, 2);
      }
      var gk = glow * 3.2;
      for (y = 0; y < H2; y++) {
        var bm = bright[y];
        for (x = 0; x < W2; x++) {
          i = y * W2 + x; j = i * 4;
          var r0 = R[i] * bm, g0 = G[i] * bm, b0 = Bl[i] * bm;
          if (gk > 0) {
            var hv = HL[i] * gk; hv = hv > 1 ? 1 : hv;
            r0 += hv * (255 - r0) * 0.85; g0 += hv * (255 - g0) * 0.85; b0 += hv * (255 - b0) * 0.85;
          }
          d[j] = r0; d[j + 1] = g0; d[j + 2] = b0; d[j + 3] = 255;
        }
      }
      tintData(d, N, p.colors, p.tint / 100);
      rg.putImageData(im, 0, 0);
      ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, w, h);
      hiq(ctx);
      ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(th); ctx.scale(kx, 1); ctx.drawImage(rc, -W2 / 2, -H2 / 2); ctx.restore();
      if (p.keep > 0) { ctx.globalAlpha = p.keep / 100; ctx.drawImage(S, 0, 0, w, h); ctx.globalAlpha = 1; }
      grainOf(ctx, p, env);
    }
  });

  /* ================================================================== Dot lens grid */
  var SHAPES = { circle: 0, squircle: 1, hex: 2, diamond: 3 };
  function boxSdf(dx, dy, half, k) {
    var qx = Math.abs(dx) - (half - k), qy = Math.abs(dy) - (half - k);
    var mx = qx > 0 ? qx : 0, my = qy > 0 ? qy : 0;
    return Math.sqrt(mx * mx + my * my) + Math.min(Math.max(qx, qy), 0) - k;
  }
  function makeSdf(shape, Rr) {
    if (shape === 1) { var k1 = Rr * 0.42; return function (dx, dy) { return boxSdf(dx, dy, Rr, k1); }; }
    if (shape === 3) { var hs = Rr * 0.74, k3 = Rr * 0.16; return function (dx, dy) { return boxSdf((dx + dy) * 0.70710678, (dy - dx) * 0.70710678, hs, k3); }; }
    return function (dx, dy) { return Math.sqrt(dx * dx + dy * dy) - Rr; };
  }
  /* The gradient the dots sit on: t = 0 at the centre(s), 1 at the spread. */
  function gradientPlanes(p, w, h, f) {
    var sw = Math.max(8, Math.round(w / f)), sh = Math.max(8, Math.round(h / f)), S = Math.min(w, h), P = U.blank(sw, sh);
    var tab = U.ramp(p.colors, 256), cx = p.cx / 100 * w, cy = p.cy / 100 * h, sp = Math.max(0.05, p.spread / 100) * S;
    var c2x = w - cx, c2y = h - cy, ga = p.gangle * PI / 180, gx = Math.cos(ga), gy = Math.sin(ga), ring = 0.32 * S;
    if (Math.abs(c2x - cx) + Math.abs(c2y - cy) < 0.3 * S) { c2x = cx + (cx < w / 2 ? 0.35 : -0.35) * w; c2y = cy + (cy < h / 2 ? 0.3 : -0.3) * h; }
    for (var y = 0; y < sh; y++) for (var x = 0; x < sw; x++) {
      var X = (x + 0.5) / sw * w, Y = (y + 0.5) / sh * h, dx = X - cx, dy = Y - cy, t;
      if (p.gtype === 'linear') t = 0.5 + (dx * gx + dy * gy) / (sp * 1.6);
      else if (p.gtype === 'ring') t = Math.abs(Math.sqrt(dx * dx + dy * dy) - ring) / (sp * 0.7);
      else if (p.gtype === 'two') {
        var d1 = Math.sqrt(dx * dx + dy * dy), ex = X - c2x, ey = Y - c2y, d2 = Math.sqrt(ex * ex + ey * ey);
        var kk = 0.15 * S, hh = clamp(0.5 + 0.5 * (d2 - d1) / kk, 0, 1);
        t = (lerp(d2, d1, hh) - kk * hh * (1 - hh)) / (sp * 0.8);
      } else t = Math.sqrt(dx * dx + dy * dy) / sp;
      t = clamp((t - 0.07) / 0.93, 0, 1);
      t = t * t * (3 - 2 * t) * 0.35 + t * 0.65;
      var k = Math.round(t * 255) * 3, i = y * sw + x;
      P.r[i] = tab[k]; P.g[i] = tab[k + 1]; P.b[i] = tab[k + 2];
    }
    return P;
  }
  B.add({
    id: 'dotlens', name: 'Dot lens grid', desc: 'A grid of embossed lens dots over a soft gradient or a photo', words: 'dot dots grid lens circles emboss halftone bubbles gradient radial',
    mode: 'both', colorsOnPhoto: true,
    palettes: ['sakura', 'plum', 'ocean', 'lilac', 'mint', 'citrus', 'lagoon', 'berry', 'ember', 'rose', 'tangerine', 'aurora', 'mono', 'sunset'],
    params: [
      { key: 'colors', label: 'Colours (centre to edge)', type: 'colors', def: ['#4A0024', '#C4004F', '#FF4F9A', '#FFB3E6', '#FAF1F5'], min: 2, max: 5 },
      { key: 'shape', label: 'Shape', type: 'select', options: [['circle', 'Circles'], ['squircle', 'Rounded squares'], ['hex', 'Circles, hex packed'], ['diamond', 'Diamonds']], def: 'circle' },
      { key: 'cell', label: 'Dot size', type: 'range', min: 20, max: 140, step: 1, def: 62 },
      { key: 'gap', label: 'Gap', type: 'range', min: 0, max: 40, step: 1, def: 6, unit: '%' },
      { key: 'gtype', label: 'Gradient', type: 'select', options: [['radial', 'Radial'], ['linear', 'Linear'], ['ring', 'Ring'], ['two', 'Two centres']], def: 'radial', photo: false },
      { key: 'cx', label: 'Centre across', type: 'range', min: 0, max: 100, step: 1, def: 50, unit: '%', photo: false },
      { key: 'cy', label: 'Centre down', type: 'range', min: 0, max: 100, step: 1, def: 45, unit: '%', photo: false },
      { key: 'spread', label: 'Spread', type: 'range', min: 30, max: 160, step: 1, def: 75, photo: false },
      { key: 'gangle', label: 'Gradient angle', type: 'range', min: -180, max: 180, step: 1, def: 90, unit: '°', photo: false },
      { key: 'depth', label: 'Emboss', type: 'range', min: 10, max: 100, step: 1, def: 50 },
      { key: 'light', label: 'Light angle', type: 'range', min: 0, max: 355, step: 5, def: 225, unit: '°' },
      { key: 'lens', label: 'Lens', type: 'range', min: 0, max: 100, step: 1, def: 35 },
      { key: 'blur', label: 'Blur under dots', type: 'range', min: 0, max: 100, step: 1, def: 35 },
      { key: 'tint', label: 'Tint with colours', type: 'range', min: 0, max: 100, step: 1, def: 0, photo: true },
      { key: 'grain', label: 'Grain', type: 'range', min: 0, max: 100, step: 1, def: 10 }
    ],
    presets: [
      { name: 'Sakura core', p: { colors: ['#4A0024', '#C4004F', '#FF4F9A', '#FFB3E6', '#FAF1F5'], shape: 'circle', cell: 62, gap: 6, gtype: 'radial', cx: 50, cy: 45, spread: 75, gangle: 90, depth: 50, light: 225, lens: 35, blur: 35, tint: 0, grain: 10, seed: 1 } },
      { name: 'Ocean ring', p: { colors: ['#EEF6FF', '#9CC9FF', '#2F7BEA', '#0B3D91', '#03122B'], shape: 'hex', cell: 48, gap: 8, gtype: 'ring', cx: 50, cy: 50, spread: 70, gangle: 90, depth: 55, light: 225, lens: 40, blur: 30, tint: 0, grain: 10, seed: 2 } },
      { name: 'Citrus glow', p: { colors: ['#FFFBE8', '#FFE45C', '#FFB21E', '#FF6A00', '#7A2600'], shape: 'squircle', cell: 70, gap: 10, gtype: 'radial', cx: 40, cy: 35, spread: 110, gangle: 90, depth: 45, light: 225, lens: 30, blur: 40, tint: 0, grain: 12, seed: 3 } },
      { name: 'Lilac drift', p: { colors: ['#1C0F3D', '#4B2A9E', '#8B6CE0', '#C9B8F0', '#F4F0FA'], shape: 'diamond', cell: 56, gap: 4, gtype: 'linear', cx: 50, cy: 50, spread: 90, gangle: 60, depth: 55, light: 200, lens: 35, blur: 35, tint: 0, grain: 10, seed: 4 } },
      { name: 'Mint pair', p: { colors: ['#05301F', '#137A52', '#4CC38A', '#B9EBCF', '#F3FBF6'], shape: 'circle', cell: 44, gap: 8, gtype: 'two', cx: 30, cy: 30, spread: 70, gangle: 90, depth: 50, light: 225, lens: 40, blur: 30, tint: 0, grain: 10, seed: 5 } },
      { name: 'Berry deep', p: { colors: ['#FFD0C2', '#FF5E8E', '#B0127A', '#4E0D5C', '#14031F'], shape: 'hex', cell: 66, gap: 6, gtype: 'radial', cx: 50, cy: 50, spread: 90, gangle: 90, depth: 60, light: 240, lens: 45, blur: 40, tint: 0, grain: 12, seed: 6 } },
      { name: 'Lagoon tide', p: { colors: ['#062436', '#0B5F78', '#22A6B3', '#9EE3E0', '#F2FBFB'], shape: 'circle', cell: 52, gap: 12, gtype: 'linear', cx: 50, cy: 50, spread: 80, gangle: -110, depth: 50, light: 225, lens: 30, blur: 30, tint: 0, grain: 10, seed: 7 } },
      { name: 'Ember bloom', p: { colors: ['#FFD9A8', '#FF8A3D', '#D9480F', '#7A1607', '#2A0606'], shape: 'squircle', cell: 60, gap: 8, gtype: 'radial', cx: 55, cy: 60, spread: 95, gangle: 90, depth: 50, light: 225, lens: 40, blur: 35, tint: 0, grain: 12, seed: 8 } },
      { name: 'Graphite rings', p: { colors: ['#F6F7F9', '#D4D7DD', '#8A8F9A', '#3A3D45', '#0E0F12'], shape: 'circle', cell: 40, gap: 10, gtype: 'ring', cx: 50, cy: 50, spread: 60, gangle: 90, depth: 60, light: 225, lens: 30, blur: 25, tint: 0, grain: 14, seed: 9 } }
    ],
    rand: function (R, env) {
      var gtype = R.wpick([['radial', 5], ['linear', 2], ['ring', 2], ['two', 2]]);
      var o = {
        shape: R.wpick([['circle', 5], ['hex', 3], ['squircle', 2], ['diamond', 1.5]]),
        cell: env.src ? R.wpick([[R.num(30, 46), 3], [R.num(46, 70), 3]]) : R.wpick([[R.num(36, 60), 4], [R.num(60, 95), 3], [R.num(32, 36), 1]]),
        gap: R.wpick([[R.num(2, 10), 5], [R.num(10, 22), 2], [0, 1]]),
        gtype: gtype,
        cx: R.wpick([[50, 3], [R.num(25, 75), 3]]),
        cy: R.wpick([[R.num(40, 55), 3], [R.num(20, 80), 2]]),
        spread: gtype === 'ring' ? R.num(45, 85) : R.num(60, 120),
        gangle: R.pick([90, -90, 45, 135, 60, -60, 0, 180]),
        depth: env.src ? R.num(45, 80) : R.num(35, 70),
        light: R.wpick([[R.num(200, 250), 4], [R.num(20, 340), 1]]),
        lens: env.src ? R.num(45, 85) : R.num(20, 55),
        blur: R.num(20, 60),
        grain: R.num(5, 20),
        tint: env.src ? R.wpick([[0, 5], [R.num(15, 40), 2]]) : 0
      };
      if (!env.keep || !env.keep.colors) {
        var pal = R.palette(['sakura', 'plum', 'ocean', 'lilac', 'mint', 'citrus', 'lagoon', 'berry', 'ember', 'rose', 'tangerine', 'aurora', 'mono', 'sunset']);
        var byL = pal.slice().sort(function (a, b) { return U.luma(U.hex(a)) - U.luma(U.hex(b)); });
        o.colors = R.chance(0.6) ? byL : byL.reverse();
      }
      return o;
    },
    q: { edges: [0.0005, 0.62], lumaStd: [10, 120], photo: { sim: 0.3, diff: 6 } },
    check: function (p, m, withPhoto) {
      if (!withPhoto && m.meanL < 22) return 'too dark';
      /* small dots on a dark ground vanish (the gate's small render aliases them into false detail) */
      if (!withPhoto && p.cell < 45 && m.meanL < 85) return 'dots lost in the dark';
      return '';
    },
    render: function (ctx, p, env) {
      var w = env.w, h = env.h, u = env.u;
      var cell = Math.max(4, p.cell * u), gap = p.gap / 100, shape = SHAPES[p.shape] || 0;
      var Rr = cell * (1 - gap) * 0.5, sdf = makeSdf(shape, Rr);
      var f, Pb;
      if (env.src) {
        f = 2;
        var sw = Math.max(8, Math.round(w / f)), sh = Math.max(8, Math.round(h / f)), lc = U.canvas(sw, sh), lg = U.ctx2d(lc);
        hiq(lg); lg.drawImage(env.src, 0, 0, sw, sh);
        if (p.tint > 0) { var tim = lg.getImageData(0, 0, sw, sh); tintData(tim.data, sw * sh, p.colors, p.tint / 100); lg.putImageData(tim, 0, 0); }
        Pb = U.planes(lc);
        U.blurPlanes(Pb, Math.max(1, (0.2 + 0.6 * p.blur / 100) * cell / f), null, 3);
      } else {
        f = Math.max(2, Math.round(3 * Math.max(1, u)));
        Pb = gradientPlanes(p, w, h, f);
        U.blurPlanes(Pb, Math.max(1, (p.blur / 100) * cell * 0.4 / f), null, 2);
      }
      /* the base scaled up to full size once (smooth), so each pixel reads it directly */
      var bc = U.canvas(Pb.w, Pb.h), bg = U.ctx2d(bc); U.putPlanes(bg, Pb);
      var uc = U.canvas(w, h), ug = U.ctx2d(uc); hiq(ug); ug.drawImage(bc, 0, 0, w, h);
      var BD = ug.getImageData(0, 0, w, h).data;
      var depth = p.depth / 100, la = p.light * PI / 180, Lx = Math.cos(la), Ly = Math.sin(la);
      var mag = 1 + 0.9 * p.lens / 100, bev = Math.max(1.3, Rr * 0.26), shOff = Math.max(0.8, cell * 0.07 * (0.4 + depth)), shSoft = Math.max(1, cell * 0.08);
      var ox = w / 2, oy = h / 2, rh = cell * 0.8660254, hex = shape === 2;
      var im = ctx.createImageData(w, h), d = im.data;
      var NX = 0, NY = 0;
      function nearest(X, Y) {
        if (!hex) { NX = ox + Math.round((X - ox) / cell) * cell; NY = oy + Math.round((Y - oy) / cell) * cell; return; }
        var ax = ox + Math.round((X - ox) / cell) * cell, ay = oy + Math.round((Y - oy) / (2 * rh)) * 2 * rh;
        var bx = ox + cell / 2 + Math.round((X - ox - cell / 2) / cell) * cell, by = oy + rh + Math.round((Y - oy - rh) / (2 * rh)) * 2 * rh;
        var da = (X - ax) * (X - ax) + (Y - ay) * (Y - ay), db = (X - bx) * (X - bx) + (Y - by) * (Y - by);
        if (da <= db) { NX = ax; NY = ay; } else { NX = bx; NY = by; }
      }
      var recess = 1 - 0.1 * depth;
      for (var y = 0; y < h; y++) {
        for (var x = 0; x < w; x++) {
          var X = x + 0.5, Y = y + 0.5;
          nearest(X, Y);
          var cxp = NX, cyp = NY, dx = X - cxp, dy = Y - cyp, dd = sdf(dx, dy);
          /* the floor between the dots, with the dots' soft shadows */
          nearest(X + Lx * shOff, Y + Ly * shOff);
          var ds = sdf(X + Lx * shOff - NX, Y + Ly * shOff - NY);
          var shd = depth * 0.42 * (1 - smooth(-shSoft, shSoft, ds));
          var ao = depth * 0.18 * (1 - smooth(0, shSoft * 1.2, dd));
          var cov = 0.5 - dd; cov = cov < 0 ? 0 : cov > 1 ? 1 : cov;
          var j = (y * w + x) * 4, r, g, b;
          var fl = recess * (1 - shd) * (1 - ao);
          r = BD[j] * fl; g = BD[j + 1] * fl; b = BD[j + 2] * fl;
          if (cov > 0) {
            var mx = (cxp + dx / mag) | 0, my = (cyp + dy / mag) | 0;
            mx = mx < 0 ? 0 : mx > w - 1 ? w - 1 : mx; my = my < 0 ? 0 : my > h - 1 ? h - 1 : my;
            var mj = (my * w + mx) * 4, s0 = BD[mj], s1 = BD[mj + 1], s2 = BD[mj + 2];
            var shade = 1 + 0.04 * depth, spec = 0;
            var e = -dd / bev;
            if (e < 1) {
              e = e < 0 ? 0 : e;
              var nx, ny;
              if (shape === 0 || hex) { var ln = Math.sqrt(dx * dx + dy * dy) || 1; nx = dx / ln; ny = dy / ln; }
              else { nx = sdf(dx + 0.5, dy) - sdf(dx - 0.5, dy); ny = sdf(dx, dy + 0.5) - sdf(dx, dy - 0.5); var l2 = Math.sqrt(nx * nx + ny * ny) || 1; nx /= l2; ny /= l2; }
              var lit = nx * Lx + ny * Ly, rim = (1 - e) * (1 - e);
              shade += depth * 0.55 * lit * rim;
              if (lit > 0) spec = depth * 0.7 * lit * lit * rim * (1 - e);
            }
            var ir = s0 * shade, ig = s1 * shade, ib = s2 * shade;
            ir += spec * (255 - ir); ig += spec * (255 - ig); ib += spec * (255 - ib);
            r += (ir - r) * cov; g += (ig - g) * cov; b += (ib - b) * cov;
          }
          d[j] = r; d[j + 1] = g; d[j + 2] = b; d[j + 3] = 255;
        }
      }
      ctx.putImageData(im, 0, 0);
      grainOf(ctx, p, env);
    }
  });
})();

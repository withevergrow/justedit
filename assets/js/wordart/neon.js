/* JustEdit word art: Neon sign (LE.wordart style "neon"). Contract: docs/WORDART.md.

   Words drawn as bent glass tubes that are switched on: a white-hot core, a saturated tube colour, a darker glass edge,
   then glow passes that spread and fade and light the wall behind. Sign furniture: a frame tube, a clear backing board,
   mounting clips, the blacked-out links between letters and a cable. Walls: dark plaster, brick, concrete, a night window,
   or none (tubes and glow on clear, for dark pages).

   How the glow is made: the lit tubes are drawn small in their colours on black, halved a few times, and each glow pass is
   a three-box (near Gaussian) blur done here in floats at the level where its radius is 3 to 6 pixels, then scaled up. So
   the cost does not grow with the picture size and nothing depends on canvas filters. The wall is "albedo x light": the
   wide passes are the light, so bricks show their texture in the tube colour.

   Our own code and art. Fonts are this site's own families through LE.wordart.font. */
(function () {
  'use strict';
  var W = window.LE && window.LE.wordart;
  if (!W) return;
  var clamp = W.clamp, lerp = W.lerp, mix = W.mix;

  /* The tube faces. tube: the weight drawn as one line of glass (its strokes are thin and even), stem: that weight's
     stroke width in em. out: the weight whose outline is bent as a tube. track: letter spacing in em. gap: line step in em. */
  var FONTS = {
    'Sacramento': { kind: 'script', tube: 400, stem: 0.04, out: 0, track: 0, gap: 1.02, soft: true },
    'Shadows Into Light': { kind: 'script', tube: 400, stem: 0.046, out: 0, track: 0.03, gap: 1.06 },
    'Quicksand': { kind: 'sans', tube: 300, stem: 0.04, out: 0, track: 0.035, gap: 1.12 },
    'Poiret One': { kind: 'sans', tube: 400, stem: 0.032, out: 0, track: 0.035, gap: 1.1 },
    'Orbitline': { kind: 'sans', tube: 100, stem: 0.022, out: 700, track: 0.045, gap: 1.1 },
    'Bebas Neue': { kind: 'sans', tube: 0, stem: 0, out: 400, track: 0.06, gap: 0.98 },
    'Righteous': { kind: 'sans', tube: 0, stem: 0, out: 400, track: 0.05, gap: 1.1 }
  };
  var FONT_NAMES = Object.keys(FONTS);

  var PALETTES = [
    { id: 'pink-cyan', name: 'Pink and cyan', colors: ['#FF3EA5', '#2BE4FF'] },
    { id: 'warm-white', name: 'Warm white', colors: ['#FFE2B8', '#FFB45C'] },
    { id: 'red-blue', name: 'Red and blue', colors: ['#FF3040', '#3D7BFF'] },
    { id: 'ice', name: 'Ice blue', colors: ['#6FD8FF', '#D6F1FF'] },
    { id: 'lime-violet', name: 'Lime and violet', colors: ['#B8FF3C', '#A45CFF'] },
    { id: 'sunset', name: 'Sunset', colors: ['#FF8A1E', '#FF2E88'] },
    { id: 'gold', name: 'Gold and red', colors: ['#FFD23F', '#FF4530'] },
    { id: 'mint', name: 'Mint and pink', colors: ['#3DFFB0', '#FF6AC2'] },
    { id: 'purple', name: 'Purple haze', colors: ['#B46BFF', '#FF5FD2'] },
    { id: 'rainbow', name: 'Rainbow', colors: ['#FF4D6D', '#FFB703', '#3DFFA2', '#3EC6FF', '#B57BFF'] }
  ];
  /* Wall colours that sit well behind a lit sign, by wall. */
  var WALLS = {
    brick: ['#4A2620', '#3B2924', '#2B2C31', '#56342A', '#232B33'],
    dark: ['#15131C', '#101820', '#1C1226', '#0F1A17', '#1E1414'],
    concrete: ['#34363A', '#2C2F33', '#3A3835'],
    window: ['#0B1220', '#0E0F1C', '#101622']
  };

  var measurer = null;
  function mctx() { if (!measurer) measurer = W.canvas(4, 4).getContext('2d'); return measurer; }
  var LS = (function () { try { return 'letterSpacing' in mctx(); } catch (e) { return false; } })();

  /* ---------- small drawing helpers ---------- */
  function rr(c, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y); c.arcTo(x + w, y, x + w, y + r, r);
    c.lineTo(x + w, y + h - r); c.arcTo(x + w, y + h, x + w - r, y + h, r);
    c.lineTo(x + r, y + h); c.arcTo(x, y + h, x, y + h - r, r);
    c.lineTo(x, y + r); c.arcTo(x, y, x + r, y, r);
    c.closePath();
  }
  function rgba(c, a) { return W.alpha(c, a); }
  /* The colour a tube throws: pale tubes (warm white, ice) throw a richer version of themselves, as real ones do. */
  function glowCol(color) {
    var c = W.rgb(color), mx = Math.max(c[0], c[1], c[2], 1), mn = Math.min(c[0], c[1], c[2]), sat = (mx - mn) / mx;
    if (sat >= 0.62) return color;
    var k = Math.min(2.6, 0.62 / Math.max(sat, 0.05));
    return W.toHex(Math.max(0, mx - (mx - c[0]) * k), Math.max(0, mx - (mx - c[1]) * k), Math.max(0, mx - (mx - c[2]) * k));
  }
  function pixHash(i, seed) { var h = Math.imul(i ^ seed, 0x9E3779B1); h ^= h >>> 15; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; return (h >>> 0) / 4294967296; }

  /* ---------- the blur: three box passes on a Float32 plane, zero outside ---------- */
  function boxSizes(sigma) {
    var wi = Math.sqrt(4 * sigma * sigma + 1), wl = Math.floor(wi);
    if (wl % 2 === 0) wl--;
    if (wl < 1) wl = 1;
    var m = Math.round((12 * sigma * sigma - 3 * wl * wl - 12 * wl - 9) / (-4 * wl - 4));
    return [0, 1, 2].map(function (i) { return ((i < m ? wl : wl + 2) - 1) / 2; });
  }
  function boxH(src, dst, w, h, r) {
    var inv = 1 / (r + r + 1);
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
    var inv = 1 / (r + r + 1);
    for (var x = 0; x < w; x++) {
      var acc = 0, y;
      for (y = 0; y <= r && y < h; y++) acc += src[y * w + x];
      for (y = 0; y < h; y++) {
        dst[y * w + x] = acc * inv;
        var add = y + r + 1, sub = y - r;
        if (add < h) acc += src[add * w + x];
        if (sub >= 0) acc -= src[sub * w + x];
      }
    }
  }
  function gauss(buf, tmp, w, h, sigma) {
    if (sigma < 0.5) return;
    boxSizes(sigma).forEach(function (r) { if (r < 1) return; boxH(buf, tmp, w, h, r); boxV(tmp, buf, w, h, r); });
  }

  /* ---------- walls ---------- */
  /* A wall is painted as its albedo (how it looks fully lit); the picture multiplies it by the light. lift() finds an
     albedo for the wall colour and the ambient light that brings it back to that colour. */
  function lift(bg) {
    var c = W.rgb(bg), mx = Math.max(c[0], c[1], c[2], 1), k = Math.min(8, 212 / mx);
    var a = c.map(function (v) { return Math.min(255, v * k * 0.86 + 34); });
    return { a: W.toHex(a[0], a[1], a[2]), amb: c.map(function (v, i) { return clamp(v / a[i], 0, 1); }) };
  }
  var grainTile = null;
  function grain() {
    if (grainTile) return grainTile;
    var n = 128, cv = W.canvas(n, n), c = cv.getContext('2d'), im = c.createImageData(n, n), d = im.data, r = W.rng(9173);
    for (var i = 0; i < n * n; i++) { var g = r() < 0.5 ? 0 : 255, a = Math.pow(r(), 2) * 70; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = g; d[i * 4 + 3] = a; }
    c.putImageData(im, 0, 0);
    grainTile = cv;
    return cv;
  }
  function addGrain(c, w, h, S, amount) {
    var gs = Math.max(1, S / 1000);
    c.save();
    c.globalAlpha = amount; c.globalCompositeOperation = 'overlay';
    c.scale(gs, gs);
    c.fillStyle = c.createPattern(grain(), 'repeat');
    c.fillRect(0, 0, w / gs + 1, h / gs + 1);
    c.restore();
  }
  /* Soft cloudy light and dark, laid over with "overlay" (mid grey changes nothing). cells: how many blotches across. */
  function mottle(c, w, h, seed, cells, strength, oct) {
    var nw = Math.max(8, Math.min(260, Math.round(cells * 9))), nh = Math.max(8, Math.round(nw * h / w));
    var cv = W.canvas(nw, nh), x = cv.getContext('2d'), im = x.createImageData(nw, nh), d = im.data, f = W.fbm(seed, oct || 4), k = cells / nw;
    for (var j = 0; j < nh; j++) for (var i = 0; i < nw; i++) {
      var v = clamp(128 + (f(i * k, j * k) - 0.5) * 2.4 * strength * 127, 0, 255), o = (j * nw + i) * 4;
      d[o] = d[o + 1] = d[o + 2] = v; d[o + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    c.save(); c.globalCompositeOperation = 'overlay'; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.drawImage(cv, 0, 0, w, h);
    c.restore();
  }
  function plasterWall(c, w, h, S, alb, seed) {
    c.fillStyle = alb; c.fillRect(0, 0, w, h);
    mottle(c, w, h, seed + 11, 3.2, 0.2, 3);
    mottle(c, w, h, seed + 12, 18, 0.11, 3);
    addGrain(c, w, h, S, 0.35);
  }
  function brickWall(c, w, h, S, alb, seed) {
    var rnd = W.rng(seed * 31 + 5), col = W.rgb(alb), mx = Math.max(col[0], col[1], col[2]), mn = Math.min(col[0], col[1], col[2]);
    var sat = mx ? (mx - mn) / mx : 0, t = clamp((sat - 0.15) / 0.3, 0, 1);
    var mortar = mix(W.darken(alb, 0.5), W.darken(mix(alb, '#B9B2A8', 0.72), 0.36), t);
    var warm = mix(alb, '#E8A070', 0.5), cool = mix(alb, '#6E6672', 0.5);
    var bw = S / 6.6, bh = bw * 0.36, joint = Math.max(1.2, bw * 0.05);
    c.fillStyle = mortar; c.fillRect(0, 0, w, h);
    var rows = Math.ceil(h / bh) + 1, y0 = -bh * (0.2 + rnd() * 0.5);
    for (var r = 0; r < rows; r++) {
      var y = y0 + r * bh, x = -bw * (r % 2 ? 0.5 : 0) - bw * 0.25 * rnd();
      for (; x < w; x += bw) {
        var len = bw, u = rnd(), sh = (rnd() - 0.5) * 0.44, b = alb;
        b = mix(b, u < 0.5 ? warm : cool, rnd() * 0.42 * (0.3 + t * 0.7));
        b = sh > 0 ? W.lighten(b, sh * 0.5) : W.darken(b, -sh);
        if (rnd() < 0.12) b = W.darken(b, 0.24 + rnd() * 0.2);
        var jx = (rnd() - 0.5) * joint * 0.5, jy = (rnd() - 0.5) * joint * 0.5;
        var X = x + joint / 2 + jx, Y = y + joint / 2 + jy, BW = len - joint, BH = bh - joint;
        c.fillStyle = b;
        c.beginPath(); rr(c, X, Y, BW, BH, joint * 0.45); c.fill();
        /* the face: lighter along the top arris, darker under it */
        c.fillStyle = 'rgba(255,255,255,0.10)'; c.fillRect(X + joint * 0.3, Y, BW - joint * 0.6, Math.max(1, joint * 0.3));
        c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(X + joint * 0.3, Y + BH - Math.max(1, joint * 0.34), BW - joint * 0.6, Math.max(1, joint * 0.34));
        c.fillStyle = 'rgba(0,0,0,0.10)'; c.fillRect(X + BW - Math.max(1, joint * 0.25), Y + joint * 0.3, Math.max(1, joint * 0.25), BH - joint * 0.6);
      }
    }
    mottle(c, w, h, seed + 21, 5, 0.22, 3);
    mottle(c, w, h, seed + 22, 28, 0.3, 3);
    addGrain(c, w, h, S * 2.8, 0.5);
    addGrain(c, w, h, S, 0.7);
  }
  function concreteWall(c, w, h, S, alb, seed) {
    var rnd = W.rng(seed * 17 + 3), i;
    c.fillStyle = alb; c.fillRect(0, 0, w, h);
    mottle(c, w, h, seed + 31, 2.6, 0.26, 4);
    mottle(c, w, h, seed + 32, 14, 0.14, 3);
    /* formwork: panel seams and the tie holes near their corners */
    var pw = S * 0.62, ph = S * 0.4, ox = w / 2 - pw * (0.5 + Math.ceil(w / pw)), oy = h / 2 - ph * (0.5 + Math.ceil(h / ph)), lw = Math.max(1, S * 0.0016);
    for (var x = ox; x < w + pw; x += pw) {
      c.fillStyle = 'rgba(0,0,0,0.26)'; c.fillRect(x, 0, lw, h);
      c.fillStyle = 'rgba(255,255,255,0.07)'; c.fillRect(x + lw, 0, lw, h);
    }
    for (var y = oy; y < h + ph; y += ph) {
      c.fillStyle = 'rgba(0,0,0,0.26)'; c.fillRect(0, y, w, lw);
      c.fillStyle = 'rgba(255,255,255,0.07)'; c.fillRect(0, y + lw, w, lw);
    }
    var hr = S * 0.011;
    for (x = ox; x < w + pw; x += pw) for (y = oy; y < h + ph; y += ph) {
      [[0.16, 0.24], [0.84, 0.24], [0.16, 0.76], [0.84, 0.76]].forEach(function (p) {
        var hx = x + pw * p[0], hy = y + ph * p[1], g = c.createRadialGradient(hx, hy - hr * 0.25, hr * 0.1, hx, hy, hr);
        g.addColorStop(0, 'rgba(0,0,0,0.6)'); g.addColorStop(0.7, 'rgba(0,0,0,0.42)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; c.beginPath(); c.arc(hx, hy, hr, 0, 6.2832); c.fill();
        c.strokeStyle = 'rgba(255,255,255,0.10)'; c.lineWidth = Math.max(1, hr * 0.14);
        c.beginPath(); c.arc(hx, hy, hr * 0.86, 0.5, 2.64); c.stroke();
      });
    }
    for (i = 0; i < 90; i++) {
      c.fillStyle = 'rgba(0,0,0,' + (0.1 + rnd() * 0.22).toFixed(3) + ')';
      c.beginPath(); c.arc(rnd() * w, rnd() * h, S * (0.0008 + rnd() * rnd() * 0.0032), 0, 6.2832); c.fill();
    }
    addGrain(c, w, h, S, 0.42);
  }
  /* The night window is a finished picture, not an albedo: dark glass, far city lights out of focus, the frame. */
  function nightWindow(c, w, h, S, bg, seed) {
    var rnd = W.rng(seed * 13 + 7), g = c.createLinearGradient(0, 0, 0, h), i;
    g.addColorStop(0, W.darken(bg, 0.45)); g.addColorStop(0.65, bg); g.addColorStop(1, W.lighten(bg, 0.07));
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    var lights = ['#FFC56B', '#FF8A3D', '#FFE9B0', '#6BC7FF', '#FF5A6A', '#9BFFD0', '#FFF4E0', '#C79BFF'];
    c.save(); c.globalCompositeOperation = 'lighter';
    for (i = 0; i < 46; i++) {
      var x = rnd() * w, y = h * (0.1 + Math.pow(rnd(), 0.75) * 0.9), r = S * (0.012 + Math.pow(rnd(), 2.4) * 0.06), col = lights[Math.floor(rnd() * lights.length)], a = (0.05 + rnd() * 0.13) * (r < S * 0.025 ? 1.7 : 1);
      var keep = rnd();
      if (Math.abs(x - w / 2) < w * 0.3 && Math.abs(y - h / 2) < h * 0.26 && keep < 0.72) continue;
      var rg = c.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, rgba(col, a * 0.8)); rg.addColorStop(0.7, rgba(col, a * 0.86)); rg.addColorStop(0.86, rgba(col, a)); rg.addColorStop(1, rgba(col, 0));
      c.fillStyle = rg; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill();
    }
    c.restore();
    /* faint streaks of sky on the glass */
    c.save(); c.translate(w / 2, h / 2); c.rotate(-0.42);
    [[-0.24, 0.09, 0.05], [0.12, 0.035, 0.035], [0.3, 0.14, 0.03]].forEach(function (s) {
      var x0 = S * s[0], bw = S * s[1], lg = c.createLinearGradient(x0, 0, x0 + bw, 0);
      lg.addColorStop(0, 'rgba(210,225,255,0)'); lg.addColorStop(0.5, 'rgba(210,225,255,' + s[2] + ')'); lg.addColorStop(1, 'rgba(210,225,255,0)');
      c.fillStyle = lg; c.fillRect(x0, -S, bw, S * 2);
    });
    c.restore();
    /* the frame: jambs, head and a deeper sill */
    var fw = S * 0.026, sill = S * SILL, fc = '#0B0B0F', sg = c.createLinearGradient(0, h - sill, 0, h);
    c.fillStyle = fc;
    c.fillRect(0, 0, fw, h); c.fillRect(w - fw, 0, fw, h); c.fillRect(0, 0, w, fw);
    sg.addColorStop(0, '#1D1E26'); sg.addColorStop(0.5, '#121218'); sg.addColorStop(1, '#07070A');
    c.fillStyle = sg; c.fillRect(0, h - sill, w, sill);
    c.fillStyle = 'rgba(255,255,255,0.07)';
    var e = Math.max(1, S * 0.0018);
    c.fillRect(fw, fw, e, h - fw - sill); c.fillRect(w - fw - e, fw, e, h - fw - sill); c.fillRect(fw, fw, w - fw * 2, e);
    c.fillStyle = 'rgba(255,255,255,0.13)'; c.fillRect(0, h - sill, w, e);
    addGrain(c, w, h, S, 0.28);
  }
  var SILL = 0.06;
  var wallCache = [];
  function wallTexture(kind, bg, seed, w, h) {
    var key = [kind, bg, seed, w, h].join('|'), i;
    for (i = 0; i < wallCache.length; i++) if (wallCache[i].key === key) return wallCache[i];
    var cv = W.canvas(w, h), c = cv.getContext('2d'), S = Math.max(w, h), L = lift(bg);
    if (kind === 'window') nightWindow(c, w, h, S, bg, seed);
    else if (kind === 'brick') brickWall(c, w, h, S, L.a, seed);
    else if (kind === 'concrete') concreteWall(c, w, h, S, L.a, seed);
    else plasterWall(c, w, h, S, L.a, seed);
    var out = { key: key, cv: cv, amb: L.amb };
    wallCache.unshift(out);
    if (wallCache.length > 3) wallCache.pop();
    return out;
  }

  /* ---------- words into lines ---------- */
  function splitAt(s, mw) {
    var mid = mw(s) / 2, best = -1, bd = 1e9, i;
    for (i = 1; i < s.length - 1; i++) if (s[i] === ' ') { var d = Math.abs(mw(s.slice(0, i)) - mid); if (d < bd) { bd = d; best = i; } }
    if (best < 0 && s.length > 16) best = Math.floor(s.length / 2);
    return best;
  }
  function wrap(raw, mw, gap) {
    var lines = raw.slice();
    for (var guard = 0; guard < 24; guard++) {
      var ws = lines.map(mw), maxW = Math.max.apply(null, ws);
      if (maxW / (lines.length * gap) <= 3.7) break;
      var i = ws.indexOf(maxW), s = lines[i], cut = splitAt(s, mw);
      if (cut < 0) break;
      var a = s.slice(0, cut).trim(), b = s.slice(cut).trim();
      if (!a || !b) break;
      lines.splice(i, 1, a, b);
    }
    return lines;
  }

  /* ---------- the frame tube: none, box, capsule, underline, brackets. Everything in em around the words' box B ---------- */
  function buildFrame(kind, B) {
    var w = B.x1 - B.x0, cx = (B.x0 + B.x1) / 2, cy = (B.y0 + B.y1) / 2, x0, y0, x1, y1, r;
    if (kind === 'box' || kind === 'pill') {
      var py = kind === 'pill' ? 0.26 : 0.3, hh = (B.y1 - B.y0) / 2 + py, px = kind === 'pill' ? 0.24 + hh * 0.5 : 0.36;
      x0 = B.x0 - px; x1 = B.x1 + px; y0 = B.y0 - py; y1 = B.y1 + py; r = kind === 'pill' ? hh : 0.2;
      return {
        ext: { x0: x0, y0: y0, x1: x1, y1: y1 }, anchor: [cx - (x1 - x0) * 0.22, y1],
        path: function (c, k) { rr(c, x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k, r * k); },
        clips: [[cx - w * 0.25, y0], [cx + w * 0.25, y0], [cx - w * 0.25, y1], [cx + w * 0.25, y1]].concat(kind === 'box' ? [[x0, cy], [x1, cy]] : [])
      };
    }
    if (kind === 'underline') {
      var y = B.y1 + 0.17, xa = B.x0 + w * 0.05, xb = B.x1 - w * 0.01;
      return {
        ext: { x0: xa, y0: y - 0.05, x1: xb, y1: y + 0.09 }, anchor: [xa + 0.02, y + 0.05],
        path: function (c, k) { c.moveTo(xa * k, (y + 0.05) * k); c.bezierCurveTo((xa + w * 0.3) * k, (y - 0.05) * k, (xb - w * 0.32) * k, (y + 0.1) * k, xb * k, (y - 0.03) * k); },
        clips: []
      };
    }
    if (kind === 'brackets') {
      x0 = B.x0 - 0.3; x1 = B.x1 + 0.3; y0 = B.y0 - 0.14; y1 = B.y1 + 0.14; r = 0.07;
      var arm = 0.2;
      return {
        ext: { x0: x0, y0: y0, x1: x1, y1: y1 }, anchor: null,
        path: function (c, k) {
          c.moveTo((x0 + arm) * k, y0 * k); c.arcTo(x0 * k, y0 * k, x0 * k, (y0 + r) * k, r * k); c.arcTo(x0 * k, y1 * k, (x0 + r) * k, y1 * k, r * k); c.lineTo((x0 + arm) * k, y1 * k);
          c.moveTo((x1 - arm) * k, y0 * k); c.arcTo(x1 * k, y0 * k, x1 * k, (y0 + r) * k, r * k); c.arcTo(x1 * k, y1 * k, (x1 - r) * k, y1 * k, r * k); c.lineTo((x1 - arm) * k, y1 * k);
        },
        clips: [[x0, cy], [x1, cy]]
      };
    }
    return null;
  }

  /* ---------- the picture ---------- */
  function draw(spec, env, fam, font, outline, weight) {
    var size = env.size, fast = !!env.fast, on = !!spec.on;
    var kindCss = font.kind === 'script' ? 'script' : 'sans', track = font.track || 0, gap = font.gap || 1.1;
    function fcss(px) { return W.css(px, fam, weight, false, kindCss); }
    var mc = mctx();
    mc.font = fcss(100);
    if (LS) mc.letterSpacing = (track * 100) + 'px';
    function mw(s) { return mc.measureText(s).width / 100; }

    /* thickness: an outline is a thin tube round the letter; a single tube is the letter's own stroke grown outwards */
    var tt = clamp((spec.tube - 20) / 80, 0, 1);
    var Tem = outline ? lerp(0.028, 0.062, tt) : Math.max(font.stem + 0.014, lerp(0.05, 0.118, tt));
    var stemEm = outline ? 0 : font.stem, dEm = outline ? Tem / 2 : (Tem - font.stem) / 2;
    var g = lerp(0.45, 1.6, clamp(spec.glow / 100, 0, 1));
    var bfac = on ? lerp(0.42, 1, clamp((spec.bright - 30) / 70, 0, 1)) : 0;
    var colors = (spec.colors && spec.colors.length ? spec.colors : ['#FF3EA5']).map(function (c) { return W.hex(c) || '#FF3EA5'; });
    var rot = clamp(spec.tilt || 0, -12, 12) * Math.PI / 180;

    /* the words */
    var raw = String(spec.text || '').replace(/\r/g, '').split('\n').map(function (s) { return s.replace(/\s+/g, ' ').trim(); }).filter(Boolean).slice(0, 14);
    if (spec.upper) raw = raw.map(function (s) { return s.toUpperCase(); });
    else if (font.soft) {
      /* a flowing script cannot be read in capitals: a word typed all in capitals keeps only its first one */
      raw = raw.map(function (s) {
        return s.split(' ').map(function (w) { return w.length > 1 && w === w.toUpperCase() && w !== w.toLowerCase() ? w.charAt(0) + w.slice(1).toLowerCase() : w; }).join(' ');
      });
    }
    var strs = raw.length ? wrap(raw, mw, gap) : [];
    var lines = strs.map(function (s, i) {
      var m = mc.measureText(s), l = (m.actualBoundingBoxLeft || 0) / 100, r = (m.actualBoundingBoxRight != null ? m.actualBoundingBoxRight : m.width) / 100;
      return { text: s, x: (l - r) / 2, y: i * gap, l: l, r: r, a: (m.actualBoundingBoxAscent != null ? m.actualBoundingBoxAscent : 70) / 100, d: (m.actualBoundingBoxDescent || 0) / 100 };
    });
    var B = { x0: -1, y0: -0.36, x1: 1, y1: 0.36 };
    if (lines.length) {
      B = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
      lines.forEach(function (ln) { B.x0 = Math.min(B.x0, ln.x - ln.l); B.x1 = Math.max(B.x1, ln.x + ln.r); B.y0 = Math.min(B.y0, ln.y - ln.a); B.y1 = Math.max(B.y1, ln.y + ln.d); });
      if (!(B.x1 - B.x0 > 0.05)) { B.x0 -= 0.2; B.x1 += 0.2; }
      if (!(B.y1 - B.y0 > 0.05)) { B.y0 -= 0.2; B.y1 += 0.2; }
    }
    var grow = outline ? Tem / 2 : dEm;
    var Bt = { x0: B.x0 - grow, y0: B.y0 - grow, x1: B.x1 + grow, y1: B.y1 + grow };
    var frame = buildFrame(spec.frame, Bt);
    var E = { x0: Bt.x0, y0: Bt.y0, x1: Bt.x1, y1: Bt.y1 };
    if (frame) { E.x0 = Math.min(E.x0, frame.ext.x0 - Tem / 2); E.y0 = Math.min(E.y0, frame.ext.y0 - Tem / 2); E.x1 = Math.max(E.x1, frame.ext.x1 + Tem / 2); E.y1 = Math.max(E.y1, frame.ext.y1 + Tem / 2); }
    var board = spec.board === 'panel' || spec.board === 'cut' ? spec.board : '', bpad = board === 'panel' ? 0.3 : 0.27;
    var P = { x0: E.x0 - bpad, y0: E.y0 - bpad, x1: E.x1 + bpad, y1: E.y1 + bpad };
    var ET = board ? P : E;
    var ox = (ET.x0 + ET.x1) / 2, oy = (ET.y0 + ET.y1) / 2, hx = (ET.x1 - ET.x0) / 2, hy = (ET.y1 - ET.y0) / 2;
    var cs = Math.abs(Math.cos(rot)), sn = Math.abs(Math.sin(rot));
    var rw = 2 * (hx * cs + hy * sn), rh = 2 * (hx * sn + hy * cs);
    var wallOn = !!spec.bgOn, wallKind = WALLS[spec.wall] ? spec.wall : 'dark';
    var mrg = wallOn ? 0.62 + 0.34 * g : 0.36 + 0.3 * g;
    var cwE = rw + 2 * mrg, chE = rh + 2 * mrg;
    if (wallOn) { if (cwE / chE > 2.25) chE = cwE / 2.25; else if (cwE / chE < 0.85) cwE = chE * 0.85; }
    var F = size / Math.max(cwE, chE), Wp = Math.max(8, Math.round(cwE * F)), Hp = Math.max(8, Math.round(chE * F));
    var cx = Wp / 2, cy = Hp / 2, Tpx = Tem * F, dPx = dEm * F, stemPx = stemEm * F, S = Math.max(Wp, Hp);

    function place(c, s) {
      c.setTransform(s, 0, 0, s, cx * s, cy * s);
      c.rotate(rot);
      c.translate(-ox * F, -oy * F);
      c.lineJoin = 'round'; c.lineCap = 'round'; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
      c.font = fcss(F);
      if (LS) c.letterSpacing = (track * F) + 'px';
    }
    /* a point of the sign (em) on the canvas (px) */
    function toCanvas(xe, ye) {
      var x = (xe - ox) * F, y = (ye - oy) * F, c = Math.cos(rot), s = Math.sin(rot);
      return [cx + x * c - y * s, cy + x * s + y * c];
    }

    /* which letters flicker: one, then a second, always the same ones for a seed */
    var nline = lines.length, letters = [];
    lines.forEach(function (ln, li) { ln.chars = Array.from(ln.text); ln.dims = []; ln.chars.forEach(function (ch, j) { if (ch !== ' ') letters.push([li, j]); }); });
    function prefix(ln, j) { return j <= 0 ? 0 : mw(ln.chars.slice(0, j).join('')); }
    var fl = clamp(spec.flicker / 100, 0, 1);
    if (on && fl > 0 && letters.length > 1) {
      var fr = W.rng((spec.seed || 1) * 131 + 977), n = letters.length, i1 = Math.floor(fr() * n), i2 = n >= 5 ? (i1 + 2 + Math.floor(fr() * (n - 3))) % n : -1;
      var v1 = 1 - clamp(fl / 0.5, 0, 1) * 0.74, v2 = 1 - clamp((fl - 0.5) / 0.5, 0, 1) * 0.62;
      [[i1, v1], [i2, v2]].forEach(function (p) {
        if (p[0] < 0 || p[1] > 0.985) return;
        var L = letters[p[0]], ln = lines[L[0]];
        ln.dims.push({ a: (ln.x + prefix(ln, L[1])) * F, b: (ln.x + prefix(ln, L[1] + 1)) * F, v: p[1] });
      });
      lines.forEach(function (ln) { ln.dims.sort(function (p, q) { return p.a - q.a; }); });
    }

    /* the elements: each line of words, then the frame */
    var els = lines.map(function (ln, i) { var c = colors[i % colors.length]; return { text: ln.text, x: ln.x * F, y: ln.y * F, color: c, glow: glowCol(c), dims: ln.dims }; });
    if (frame) { var fc = colors[(nline || 1) % colors.length]; els.push({ path: function (c) { frame.path(c, F); }, color: fc, glow: glowCol(fc), dims: [] }); }

    /* draw one element at a fraction f of the tube thickness; col(v) gives the colour for a brightness v */
    function eachPart(c, el, fn) {
      if (el.path || !el.dims.length) { fn(1); return; }
      var xs = -1e5, BIG = 2e5;
      c.save(); c.beginPath();
      el.dims.forEach(function (d) { c.rect(xs, -1e5, d.a - xs, BIG); xs = d.b; });
      c.rect(xs, -1e5, 1e5 - xs, BIG); c.clip(); fn(1); c.restore();
      el.dims.forEach(function (d) { c.save(); c.beginPath(); c.rect(d.a, -1e5, d.b - d.a, BIG); c.clip(); fn(d.v); c.restore(); });
    }
    function strokeEl(c, el, f, col, dx, dy) {
      dx = dx || 0; dy = dy || 0;
      eachPart(c, el, function (v) {
        var s = col(v, el.color, el.glow);
        if (!s) return;
        c.strokeStyle = s; c.fillStyle = s;
        if (el.path) {
          c.lineWidth = Math.max(0.01, outline ? Tpx * f : stemPx + 2 * dPx * f);
          c.save(); c.translate(dx, dy); c.beginPath(); el.path(c); c.stroke(); c.restore();
        } else if (outline) {
          c.lineWidth = Math.max(0.01, Tpx * f); c.strokeText(el.text, el.x + dx, el.y + dy);
        } else {
          if (f > 0) { c.lineWidth = 2 * dPx * f; c.strokeText(el.text, el.x + dx, el.y + dy); }
          c.fillText(el.text, el.x + dx, el.y + dy);
        }
      });
    }

    var cv = W.canvas(Wp, Hp), ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';

    /* ----- the light: lit tubes in colour on black, small, then blurred at several radii ----- */
    var sig = [0.42 * Tpx, 1.25 * Tpx, (3.2 * Tpx + 0.07 * F) * g, 0.46 * F * g, 1.25 * F * g];
    var peak = [0.7, 0.9, 0.62, 0.5, 0.42];
    var target = fast ? 2.2 : 3, bs = clamp(target / Math.max(0.01, sig[0]), 0.02, 1);
    var levels = [], glows = [];
    function level(k) {
      while (levels.length <= k) {
        var i = levels.length, lw, lh, lc, lx;
        if (!i) {
          lw = Math.max(2, Math.ceil(Wp * bs)); lh = Math.max(2, Math.ceil(Hp * bs));
          lc = W.canvas(lw, lh); lx = lc.getContext('2d');
          lx.fillStyle = '#000'; lx.fillRect(0, 0, lw, lh);
          place(lx, bs);
          els.forEach(function (el) { strokeEl(lx, el, 1, function (v, color, gc) { lx.globalAlpha = v * v; return gc; }); });
          lx.setTransform(1, 0, 0, 1, 0, 0); lx.globalAlpha = 1;
        } else {
          var p = levels[i - 1];
          lw = Math.max(2, Math.ceil(p.w / 2)); lh = Math.max(2, Math.ceil(p.h / 2));
          lc = W.canvas(lw, lh); lx = lc.getContext('2d');
          lx.imageSmoothingEnabled = true; lx.imageSmoothingQuality = 'high';
          lx.fillStyle = '#000'; lx.fillRect(0, 0, lw, lh);
          lx.drawImage(p.cv, 0, 0, p.w / 2, p.h / 2);
        }
        levels.push({ cv: lc, w: lw, h: lh, scale: bs / Math.pow(2, i), data: null });
      }
      var L = levels[k];
      if (!L.data) L.data = L.cv.getContext('2d').getImageData(0, 0, L.w, L.h).data;
      return L;
    }
    /* one glow pass as a canvas with soft alpha: { cv, up } (up: how much to scale it to the picture) */
    function glow(i, shadow) {
      var s0 = sig[i] * bs, k = Math.max(0, Math.floor(Math.log(s0 / target) / Math.LN2)), L = level(k), w = L.w, h = L.h, n = w * h, src = L.data;
      var r = new Float32Array(n), gg = new Float32Array(n), b = new Float32Array(n), tmp = new Float32Array(n), j, sg = sig[i] * L.scale;
      for (j = 0; j < n; j++) { r[j] = src[j * 4]; gg[j] = src[j * 4 + 1]; b[j] = src[j * 4 + 2]; }
      gauss(r, tmp, w, h, sg); gauss(gg, tmp, w, h, sg); gauss(b, tmp, w, h, sg);
      var mx = 1;
      for (j = 0; j < n; j++) { var m = r[j] > gg[j] ? r[j] : gg[j]; if (b[j] > m) m = b[j]; if (m > mx) mx = m; }
      var gain = (shadow ? 0.8 : peak[i] * bfac) * 255 / mx;
      var oc = W.canvas(w, h), oxx = oc.getContext('2d'), im = oxx.createImageData(w, h), d = im.data, seed = (spec.seed | 0) * 7 + i * 101;
      for (j = 0; j < n; j++) {
        var R = r[j] * gain, G = gg[j] * gain, Bv = b[j] * gain, a = R > G ? R : G;
        if (Bv > a) a = Bv;
        if (a < 0.25) continue;
        var an = Math.floor(Math.min(255, a) + pixHash(j, seed)), o = j * 4;
        if (an <= 0) continue;
        if (an > 255) an = 255;
        if (shadow) { d[o] = d[o + 1] = d[o + 2] = 0; d[o + 3] = an; continue; }
        var q = 255 / a;
        d[o] = R * q; d[o + 1] = G * q; d[o + 2] = Bv * q; d[o + 3] = an;
      }
      oxx.putImageData(im, 0, 0);
      return { cv: oc, up: 1 / L.scale };
    }
    function put(c, G, alpha, op, dx, dy) {
      if (alpha <= 0) return;
      c.save();
      c.globalAlpha = Math.min(1, alpha); c.globalCompositeOperation = op || 'lighter';
      c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
      c.drawImage(G.cv, dx || 0, dy || 0, G.cv.width * G.up, G.cv.height * G.up);
      c.restore();
    }
    if (on) for (var gi = 0; gi < 5; gi++) glows.push(glow(gi, false));

    /* ----- the wall, lit by the sign ----- */
    var isWindow = wallOn && wallKind === 'window';
    if (wallOn) {
      var wall = wallTexture(wallKind, spec.bg, spec.seed | 0, Wp, Hp);
      ctx.drawImage(wall.cv, 0, 0);
      if (!isWindow) {
        var lmW = Math.max(2, Math.ceil(Wp / 4)), lmH = Math.max(2, Math.ceil(Hp / 4)), lm = W.canvas(lmW, lmH), lc = lm.getContext('2d');
        var expo = on ? lerp(0.8, 0.46, bfac) : 1.06, amb = wall.amb;
        lc.fillStyle = W.toHex(amb[0] * expo * 255, amb[1] * expo * 255, amb[2] * expo * 255); lc.fillRect(0, 0, lmW, lmH);
        var vg = lc.createRadialGradient(lmW / 2, lmH * 0.46, 0, lmW / 2, lmH * 0.46, Math.sqrt(lmW * lmW + lmH * lmH) * 0.56);
        vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.55, 'rgba(0,0,0,0.12)'); vg.addColorStop(1, 'rgba(0,0,0,' + (on ? 0.5 : 0.34) + ')');
        lc.fillStyle = vg; lc.fillRect(0, 0, lmW, lmH);
        if (on) {
          lc.setTransform(0.25, 0, 0, 0.25, 0, 0);
          put(lc, glows[4], 0.8, 'lighter'); put(lc, glows[3], 0.6, 'lighter'); put(lc, glows[2], 0.3, 'lighter');
          lc.setTransform(1, 0, 0, 1, 0, 0);
        }
        ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(lm, 0, 0, lmW * 4, lmH * 4); ctx.restore();
      } else if (on) {
        /* the glass does not catch light; the room behind it lifts a little, and the sill mirrors the sign */
        put(ctx, glows[4], 0.5, 'lighter');
        var sy = Hp - S * SILL;
        ctx.save(); ctx.beginPath(); ctx.rect(0, sy, Wp, Hp - sy); ctx.clip();
        ctx.translate(0, sy); ctx.scale(1, -0.13); ctx.translate(0, -sy);
        put(ctx, glows[4], 0.6); put(ctx, glows[3], 0.9);
        ctx.restore();
      }
    }

    /* ----- the backing board: shape, shadow, body, rims ----- */
    var bm = null;
    if (board) {
      bm = W.canvas(Wp, Hp);
      var bx = bm.getContext('2d');
      place(bx, 1);
      bx.fillStyle = '#FFF'; bx.strokeStyle = '#FFF';
      if (board === 'panel') { bx.beginPath(); rr(bx, P.x0 * F, P.y0 * F, (P.x1 - P.x0) * F, (P.y1 - P.y0) * F, 0.12 * F); bx.fill(); }
      else {
        bx.lineWidth = (bpad * 2 + Tem) * F;
        els.forEach(function (el) {
          if (el.path) { bx.beginPath(); el.path(bx); bx.stroke(); }
          else { bx.strokeText(el.text, el.x, el.y); bx.fillText(el.text, el.x, el.y); }
        });
        if (!els.length) { bx.beginPath(); rr(bx, P.x0 * F, P.y0 * F, (P.x1 - P.x0) * F, (P.y1 - P.y0) * F, 0.2 * F); bx.fill(); }
      }
      bx.setTransform(1, 0, 0, 1, 0, 0);
      if (wallOn && !isWindow) {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,' + (on ? 0.34 : 0.5) + ')'; ctx.shadowBlur = 0.1 * F; ctx.shadowOffsetX = Wp * 2 + 0.02 * F; ctx.shadowOffsetY = 0.06 * F;
        ctx.drawImage(bm, -Wp * 2, 0);
        ctx.restore();
      }
    }

    /* ----- the glow in the air ----- */
    if (on) {
      if (wallOn) { var ob = outline ? 0.72 : 1; put(ctx, glows[3], 0.12); put(ctx, glows[2], 0.34 * ob); put(ctx, glows[1], 0.5 * ob); }
      else { put(ctx, glows[4], 0.3); put(ctx, glows[3], 0.42); put(ctx, glows[2], 0.55); put(ctx, glows[1], 0.6); }
    } else if (wallOn && !isWindow && els.length) {
      /* switched off: the tubes cast a soft shadow in the room light */
      var sh = glow(1, true);
      put(ctx, sh, 0.62, 'source-over', 0.3 * Tpx, 0.55 * Tpx);
    }

    if (bm) {
      var e = Math.max(1, 0.007 * F), tcv = W.canvas(Wp, Hp), tx = tcv.getContext('2d');
      ctx.save(); ctx.globalAlpha = wallOn ? 0.055 : 0.07; ctx.drawImage(bm, 0, 0); ctx.restore();
      [[e, e, 0.5], [-e, -e, 0.2]].forEach(function (p) {
        tx.globalCompositeOperation = 'source-over'; tx.clearRect(0, 0, Wp, Hp); tx.drawImage(bm, 0, 0);
        tx.globalCompositeOperation = 'destination-out'; tx.drawImage(bm, p[0], p[1]);
        ctx.save(); ctx.globalAlpha = p[2]; ctx.drawImage(tcv, 0, 0); ctx.restore();
      });
    }

    /* ----- clips, links and the cable need to know where the glass is: a small mask of the words ----- */
    var clips = [], links = [], anchor = board === 'panel' ? [ox - hx * 0.4, P.y1] : frame && frame.anchor ? frame.anchor : null;
    if (letters.length && letters.length <= 64) {
      var km = Math.min(40, 1500 / (Bt.x1 - Bt.x0 + 0.4), 1500 / (Bt.y1 - Bt.y0 + 0.4)), mW = Math.ceil((Bt.x1 - Bt.x0 + 0.4) * km), mH = Math.ceil((Bt.y1 - Bt.y0 + 0.4) * km);
      var mk = W.canvas(mW, mH), mx2 = mk.getContext('2d');
      mx2.setTransform(km, 0, 0, km, (0.2 - Bt.x0) * km, (0.2 - Bt.y0) * km);
      mx2.font = fcss(1 * 100); mx2.scale(0.01, 0.01);
      if (LS) mx2.letterSpacing = (track * 100) + 'px';
      mx2.lineJoin = 'round'; mx2.lineCap = 'round'; mx2.fillStyle = '#FFF'; mx2.strokeStyle = '#FFF';
      lines.forEach(function (ln) {
        if (outline) { mx2.lineWidth = Tem * 100; mx2.strokeText(ln.text, ln.x * 100, ln.y * 100); }
        else { if (dEm > 0) { mx2.lineWidth = dEm * 200; mx2.strokeText(ln.text, ln.x * 100, ln.y * 100); } mx2.fillText(ln.text, ln.x * 100, ln.y * 100); }
      });
      var md = mx2.getImageData(0, 0, mW, mH).data;
      var ink = function (xe, ye) {
        var px = Math.round((xe - Bt.x0 + 0.2) * km), py = Math.round((ye - Bt.y0 + 0.2) * km);
        return px >= 0 && py >= 0 && px < mW && py < mH && md[(py * mW + px) * 4 + 3] > 110;
      };
      var step = 1 / km, half = Tem / 2;
      lines.forEach(function (ln, li) {
        var pos = [0], j;
        for (j = 1; j <= ln.chars.length; j++) pos.push(prefix(ln, j));
        var count = 0;
        for (j = 0; j < ln.chars.length; j++) {
          if (ln.chars[j] === ' ') continue;
          var xc = ln.x + (pos[j] + pos[j + 1] - track) / 2, yb = null, yt = null, y;
          for (y = ln.y + ln.d + grow + 0.05; y > ln.y - ln.a - grow - 0.05; y -= step) if (ink(xc, y)) { yb = y; break; }
          for (y = ln.y - ln.a - grow - 0.05; y < ln.y + ln.d + grow + 0.05; y += step) if (ink(xc, y)) { yt = y; break; }
          if (yb != null && count % 2 === 0) clips.push([xc, yb - half]);
          if (yb != null && !anchor && li === lines.length - 1) anchor = [xc, yb];
          count++;
          /* the blacked-out link to the next letter, along the foot of the letters */
          if (j + 1 < ln.chars.length && ln.chars[j + 1] !== ' ') {
            var xb = ln.x + pos[j + 1] - track / 2, best = null, yr, x;
            for (yr = ln.y - half * 0.6; yr > ln.y - ln.a * 0.34; yr -= Math.max(step, 0.02)) {
              var xa = null, xz = null;
              for (x = xb; x > ln.x + pos[j]; x -= step) if (ink(x, yr)) { xa = x; break; }
              for (x = xb; x < ln.x + pos[j + 2]; x += step) if (ink(x, yr)) { xz = x; break; }
              if (xa != null && xz != null && (!best || xz - xa < best[1] - best[0] - 0.012)) best = [xa, xz, yr];
            }
            if (best && best[1] - best[0] > Math.max(0.03, step * 2.5) && best[1] - best[0] < 0.3) links.push([best[0] - half * 0.4, best[1] + half * 0.4, best[2]]);
          }
        }
      });
    }
    if (frame) frame.clips.forEach(function (p) { clips.push(p); });

    if (wallOn && !isWindow && anchor && els.length) {
      /* the cable, from the sign down the wall */
      var a0 = toCanvas(anchor[0], anchor[1] + (board ? 0 : 0)), cr = W.rng((spec.seed | 0) * 53 + 19), sway = (cr() - 0.5) * 0.3 * F, lwc = Math.max(1, 0.013 * F);
      ctx.save(); ctx.lineCap = 'round';
      [['rgba(0,0,0,0.3)', lwc * 2.2, lwc * 0.9], ['rgba(10,10,13,0.92)', lwc, 0], ['rgba(255,255,255,0.13)', lwc * 0.3, -lwc * 0.2]].forEach(function (p) {
        ctx.strokeStyle = p[0]; ctx.lineWidth = p[1];
        ctx.beginPath(); ctx.moveTo(a0[0] + p[2], a0[1]);
        ctx.bezierCurveTo(a0[0] + p[2], a0[1] + (Hp - a0[1]) * 0.45, a0[0] + sway + p[2], a0[1] + (Hp - a0[1]) * 0.5, a0[0] + sway * 0.8 + p[2], Hp + lwc * 3);
        ctx.stroke();
      });
      ctx.restore();
    }

    place(ctx, 1);
    if (links.length) {
      var lwl = Math.max(1, 0.26 * Tpx);
      ctx.lineCap = 'butt';
      links.forEach(function (l) {
        ctx.strokeStyle = 'rgba(8,8,11,0.94)'; ctx.lineWidth = lwl;
        ctx.beginPath(); ctx.moveTo(l[0] * F, l[2] * F); ctx.lineTo(l[1] * F, l[2] * F); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = Math.max(0.6, lwl * 0.22);
        ctx.beginPath(); ctx.moveTo(l[0] * F, l[2] * F - lwl * 0.28); ctx.lineTo(l[1] * F, l[2] * F - lwl * 0.28); ctx.stroke();
      });
      ctx.lineCap = 'round';
    }
    if (clips.length && Tpx > 2.2) {
      var rc = Math.max(1.5, Tpx * 0.68);
      clips.forEach(function (p) {
        var x = p[0] * F, y = p[1] * F;
        ctx.fillStyle = on ? 'rgba(14,14,19,0.6)' : 'rgba(205,209,220,0.55)'; ctx.beginPath(); ctx.arc(x, y, rc, 0, 6.2832); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,' + (on ? 0.22 : 0.6) + ')'; ctx.lineWidth = Math.max(0.6, rc * 0.12); ctx.beginPath(); ctx.arc(x, y, rc * 0.92, 0, 6.2832); ctx.stroke();
      });
    }

    /* ----- the glass ----- */
    var wb = on ? lerp(0.66, 1, bfac) : 0, vb = on ? lerp(0.6, 1, bfac) : 0;
    function tubeCol(w) {
      return function (v, color, gc) {
        var lit = mix(mix(gc, color, Math.min(1, 0.2 + w * 1.3)), '#FFFFFF', w * wb);
        var glass = mix(mix(color, '#8E8C99', 0.68), '#F4F3F8', w * 0.8);
        if (on) glass = W.darken(glass, 0.5);
        var t = clamp(v * vb, 0, 1);
        return t >= 0.999 ? lit : mix(glass, lit, t);
      };
    }
    var rim = function (v, color) { return rgba(mix(W.darken(color, on ? 0.42 : 0.6), '#14141A', on ? 1 - clamp(v, 0, 1) * 0.8 : 0.5), on ? 0.6 : 0.75); };
    var layers = outline
      ? [[1.2, rim], [1, tubeCol(0)], [0.82, tubeCol(0.1)], [0.64, tubeCol(0.28)], [0.48, tubeCol(0.52)], [0.33, tubeCol(0.8)], [0.2, tubeCol(0.97)]]
      : [[1 + 0.1 * Tem / Math.max(0.004, dEm), rim], [1, tubeCol(0)], [0.74, tubeCol(0.1)], [0.5, tubeCol(0.24)], [0.26, tubeCol(0.42)], [0, tubeCol(0.64)]];
    layers.forEach(function (ly) { els.forEach(function (el) { strokeEl(ctx, el, ly[0], ly[1]); }); });
    if (!outline && on) {
      /* the white-hot core of a single tube: the letter's own stroke, thinned from both sides */
      var kc = W.canvas(Wp, Hp), kx = kc.getContext('2d'), coreCol = tubeCol(0.97), cw = Math.max(0.5, stemPx * 0.5);
      place(kx, 1);
      els.forEach(function (el) { if (!el.path) strokeEl(kx, el, 0, coreCol); });
      kx.globalCompositeOperation = 'destination-out'; kx.strokeStyle = '#000'; kx.lineWidth = cw;
      els.forEach(function (el) { if (!el.path) kx.strokeText(el.text, el.x, el.y); });
      kx.globalCompositeOperation = 'source-over'; kx.lineWidth = cw;
      els.forEach(function (el) { if (el.path) { kx.strokeStyle = coreCol(1, el.color, el.glow); kx.beginPath(); el.path(kx); kx.stroke(); } });
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(kc, 0, 0);
      place(ctx, 1);
    }
    if (!on) {
      /* a line of room light along the top of the cold glass */
      var hl = function () { return 'rgba(255,255,255,0.5)'; };
      els.forEach(function (el) { strokeEl(ctx, el, outline ? 0.2 : 0, hl, -Tpx * 0.16, -Tpx * 0.2); });
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    if (on) {
      /* glare over the glass so its edge is never a hard line */
      put(ctx, glows[0], outline ? 0.26 : 0.32);
      put(ctx, glows[1], 0.07);
      if (isWindow) { put(ctx, glows[1], 0.14, 'lighter', 0.07 * F, 0.045 * F); put(ctx, glows[0], 0.1, 'lighter', 0.07 * F, 0.045 * F); }
    }

    if (bm && board === 'panel') {
      /* stand-off fixings at the corners of the panel */
      var inset = 0.15, rs = 0.042 * F;
      [[P.x0 + inset, P.y0 + inset], [P.x1 - inset, P.y0 + inset], [P.x0 + inset, P.y1 - inset], [P.x1 - inset, P.y1 - inset]].forEach(function (q) {
        var p = toCanvas(q[0], q[1]), sg2 = ctx.createRadialGradient(p[0] - rs * 0.35, p[1] - rs * 0.4, rs * 0.1, p[0], p[1], rs);
        sg2.addColorStop(0, on ? '#8C8E98' : '#F2F3F6'); sg2.addColorStop(0.6, on ? '#3E4048' : '#A9ACB6'); sg2.addColorStop(1, on ? '#17181D' : '#5E616B');
        ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.arc(p[0] + rs * 0.15, p[1] + rs * 0.3, rs * 1.08, 0, 6.2832); ctx.fill();
        ctx.fillStyle = sg2; ctx.beginPath(); ctx.arc(p[0], p[1], rs, 0, 6.2832); ctx.fill();
      });
    }

    if (wallOn) {
      /* the lens: darker corners */
      var fv = ctx.createRadialGradient(Wp / 2, Hp / 2, Math.min(Wp, Hp) * 0.35, Wp / 2, Hp / 2, Math.sqrt(Wp * Wp + Hp * Hp) * 0.56);
      fv.addColorStop(0, 'rgba(0,0,0,0)'); fv.addColorStop(1, 'rgba(0,0,0,' + (on ? 0.4 : 0.22) + ')');
      ctx.fillStyle = fv; ctx.fillRect(0, 0, Wp, Hp);
    } else {
      /* on clear: fade the glow out before the edge so it never ends in a straight line */
      var fd = Math.min(Wp, Hp) * 0.16;
      [[0, 0, fd, 0, Wp], [0, 0, 0, fd, Hp]].forEach(function (p, i) {
        var len = p[4], lg = ctx.createLinearGradient(0, 0, i ? 0 : len, i ? len : 0), a = fd / len;
        lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(a * 0.5, 'rgba(0,0,0,0.5)'); lg.addColorStop(a, 'rgba(0,0,0,1)');
        lg.addColorStop(1 - a, 'rgba(0,0,0,1)'); lg.addColorStop(1 - a * 0.5, 'rgba(0,0,0,0.5)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save(); ctx.globalCompositeOperation = 'destination-in'; ctx.fillStyle = lg; ctx.fillRect(0, 0, Wp, Hp); ctx.restore();
      });
    }
    return cv;
  }

  /* Any family in the font library. The faces above are tuned; any other is described from the library: its lightest cut
     is bent as one tube when that cut is thin (a light or handwriting face), and every face can be traced as an outline
     tube in its regular cut. The stroke of the light cut is measured once, so the glass sits on it. */
  var derived = {};
  function stemOf(fam, weight, kind) {
    var c = W.canvas(220, 160), x = c.getContext('2d', { willReadFrequently: true });
    x.font = W.css(100, fam, weight, false, kind); x.textBaseline = 'alphabetic'; x.fillStyle = '#000';
    x.fillText('l', 60, 120);
    var d = x.getImageData(0, 0, 220, 160).data, best = 0;
    for (var y = 70; y <= 100; y += 6) { var run = 0; for (var i = 0; i < 220; i++) if (d[(y * 220 + i) * 4 + 3] > 127) run++; if (run > best) best = run; }
    return best / 100;
  }
  function entryOf(fam) {
    if (FONTS[fam]) return FONTS[fam];
    if (derived[fam]) return derived[fam];
    var f = W.face(fam, FONTS, 'Sacramento', 'regular');
    if (FONTS[f.family]) return FONTS[f.family];
    var light = W.face(f.family, null, 'Sacramento', 'light').w, regular = f.w;
    var e = { kind: f.script ? 'script' : 'sans', tube: 0, stem: 0, out: regular, track: f.script ? 0.02 : 0.04, gap: f.script ? 1.06 : 1.08, soft: f.script, derived: true };
    if (light <= 300 || f.script) { e.tube = light; e.measure = true; }
    derived[fam] = e;
    return e;
  }
  /* the stem is read from the drawn face, so it waits until the face has loaded */
  function ready(fam) { var e = entryOf(fam); if (e.measure) { e.stem = W.clamp(stemOf(fam, e.tube, e.kind), 0.015, 0.09); if (e.stem > 0.075) e.tube = 0; e.measure = false; } return e; }
  function fontOf(spec) { return W.face(spec.font, FONTS, 'Sacramento', 'regular').family; }
  function isOutline(spec) { var f = entryOf(fontOf(spec)); return !f.tube || (!!f.out && spec.mode === 'outline'); }

  W.define({
    id: 'neon',
    defaults: {
      text: 'Good vibes', seed: 7, upper: false, font: 'Sacramento', mode: 'tube', tube: 50,
      on: true, bright: 100, glow: 55, flicker: 0, frame: 'underline', board: 'none', tilt: 0,
      colors: ['#FF3EA5', '#2BE4FF'], bgOn: true, wall: 'brick', bg: '#4A2620'
    },
    controls: function (spec) {
      var f = entryOf(fontOf(spec || {})), both = !!(f.tube && f.out);
      var isOn = function (s) { return !!s.on; }, hasWall = function (s) { return !!s.bgOn; };
      return [
        { id: 'text', type: 'text', label: 'Words', group: 'Words', rows: 3, max: 200, placeholder: 'Good vibes', help: 'Press Enter to start a new line.' },
        { id: 'upper', type: 'toggle', label: 'Capital letters', group: 'Words' },
        { id: 'font', type: 'font', label: 'Lettering', group: 'Letters', options: FONT_NAMES, help: 'Any font works. Thin and handwriting fonts make one tube; any other is traced round each letter.' },
        both ? { id: 'mode', type: 'select', label: 'Tube shape', group: 'Letters', options: [['tube', 'Single tube'], ['outline', 'Outline']], help: 'One line of glass, or a tube bent round each letter.' } : null,
        { id: 'tube', type: 'range', label: 'Tube thickness', group: 'Letters', min: 20, max: 100, step: 1, unit: '%' },
        { id: 'on', type: 'toggle', label: 'Switched on', group: 'Look' },
        { id: 'bright', type: 'range', label: 'Brightness', group: 'Look', min: 30, max: 100, step: 1, unit: '%', when: isOn },
        { id: 'glow', type: 'range', label: 'Glow size', group: 'Look', min: 0, max: 100, step: 1, unit: '%', when: isOn },
        { id: 'flicker', type: 'range', label: 'Flicker', group: 'Look', min: 0, max: 100, step: 1, unit: '%', help: 'Dims one or two letters, like an old sign.', when: isOn },
        { id: 'frame', type: 'select', label: 'Frame', group: 'Look', options: [['none', 'None'], ['box', 'Box'], ['pill', 'Capsule'], ['underline', 'Underline'], ['brackets', 'Brackets']] },
        { id: 'board', type: 'select', label: 'Backing', group: 'Look', options: [['none', 'None'], ['panel', 'Clear panel'], ['cut', 'Cut to shape']] },
        { id: 'tilt', type: 'range', label: 'Tilt', group: 'Look', min: -12, max: 12, step: 1, unit: '°' },
        { id: 'colors', type: 'palette', label: 'Tube colours', group: 'Colours', options: PALETTES, min: 1, max: 5, help: 'Each line takes the next colour. The frame takes the one after.' },
        { id: 'bgOn', type: 'toggle', label: 'Wall behind', group: 'Backdrop', help: 'Off gives tubes and glow on clear, best on a dark page.' },
        { id: 'wall', type: 'select', label: 'Wall', group: 'Backdrop', options: [['dark', 'Dark wall'], ['brick', 'Brick wall'], ['concrete', 'Concrete'], ['window', 'Night window']], when: hasWall },
        { id: 'bg', type: 'color', label: 'Wall colour', group: 'Backdrop', when: hasWall },
        { id: 'seed', type: 'seed', label: 'Shuffle the details', group: 'Backdrop' }
      ];
    },
    presets: [
      { id: 'pink-brick', name: 'Pink on brick', spec: {} },
      { id: 'open-sign', name: 'Open sign', spec: { font: 'Bebas Neue', upper: true, colors: ['#FF3040', '#3D7BFF'], frame: 'box', wall: 'dark', bg: '#12131B', tube: 55, glow: 60 } },
      { id: 'warm-white', name: 'Warm white', spec: { font: 'Poiret One', colors: ['#FFE2B8', '#FFB45C'], frame: 'none', board: 'panel', wall: 'concrete', bg: '#34363A', tube: 45, glow: 50 } },
      { id: 'night-window', name: 'Night window', spec: { font: 'Quicksand', colors: ['#6FD8FF', '#D6F1FF'], frame: 'pill', wall: 'window', bg: '#0B1220', tube: 45 } },
      { id: 'lime-party', name: 'Lime party', spec: { font: 'Righteous', colors: ['#B8FF3C', '#A45CFF'], frame: 'brackets', wall: 'dark', bg: '#1C1226', tilt: -5, glow: 65 } },
      { id: 'sunset-bar', name: 'Sunset bar', spec: { font: 'Orbitline', mode: 'outline', upper: true, colors: ['#FF8A1E', '#FF2E88'], frame: 'underline', wall: 'brick', bg: '#2B2C31', tube: 60 } },
      { id: 'old-diner', name: 'Old diner', spec: { font: 'Shadows Into Light', colors: ['#FF3040', '#FFD23F'], frame: 'box', flicker: 80, wall: 'brick', bg: '#3B2924', bright: 90, seed: 23 } },
      { id: 'mint-cut', name: 'Mint acrylic', spec: { font: 'Sacramento', colors: ['#3DFFB0', '#FF6AC2'], frame: 'none', board: 'cut', wall: 'dark', bg: '#0F1A17', tube: 50 } },
      { id: 'switched-off', name: 'Switched off', spec: { on: false, font: 'Sacramento', colors: ['#FF3EA5', '#2BE4FF'], frame: 'underline', board: 'panel', wall: 'concrete', bg: '#3A3835' } },
      { id: 'on-clear', name: 'No wall', spec: { bgOn: false, font: 'Sacramento', colors: ['#B46BFF', '#FF5FD2'], frame: 'none', glow: 50 } }
    ],
    randomise: function (spec, rnd) {
      function pick(a) { return a[Math.floor(rnd() * a.length) % a.length]; }
      var pal = pick(PALETTES), fam = pick(FONT_NAMES), f = FONTS[fam], words = String(spec.text || ''), long = words.length > 26 || words.split('\n').length > 2;
      var wallKind = pick(['brick', 'brick', 'dark', 'dark', 'concrete', 'window']), bg = pick(WALLS[wallKind]);
      var colors = pal.colors.slice();
      if (colors.length === 2 && rnd() < 0.3) colors.reverse();
      for (var i = 0; i < 6 && W.contrast(colors[0], bg) < 3.2; i++) bg = W.darken(bg, 0.2);
      var frames = f.kind === 'script' ? ['underline', 'underline', 'none', 'none', 'pill', 'box'] : ['box', 'box', 'pill', 'brackets', 'underline', 'none'];
      if (long) frames = ['none', 'none', 'box', 'brackets'];
      var r = rnd();
      return {
        font: fam, mode: f.out && (!f.tube || rnd() < 0.5) ? 'outline' : 'tube', colors: colors,
        upper: f.kind === 'script' ? false : rnd() < 0.55,
        tube: Math.round(38 + rnd() * 30), glow: Math.round(42 + rnd() * 30), bright: Math.round(88 + rnd() * 12), on: true,
        flicker: rnd() < 0.2 ? Math.round(40 + rnd() * 45) : 0,
        frame: pick(frames), board: r < 0.14 ? 'panel' : r < 0.26 ? 'cut' : 'none',
        tilt: rnd() < 0.25 ? Math.round((rnd() < 0.5 ? -1 : 1) * (3 + rnd() * 4)) : 0,
        bgOn: rnd() < 0.88, wall: wallKind, bg: bg, seed: 1 + Math.floor(rnd() * 999998)
      };
    },
    render: function (spec, env) {
      var fam = fontOf(spec), font = entryOf(fam), outline = isOutline(spec), weight = outline ? font.out : font.tube;
      return W.font(fam, weight).then(function () {
        if (font.derived && font.measure) { font = ready(fam); outline = isOutline(spec); weight = outline ? font.out : font.tube; if (outline) return W.font(fam, weight); }
        return null;
      }).then(function () { return draw(spec, env, fam, font, outline, weight); });
    }
  });
})();

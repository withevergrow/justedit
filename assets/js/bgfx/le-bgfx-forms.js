/* JustEdit background looks (LE.bgfx): forms drawn from colours and maths.
     echo  Echo glow: a rounded motif echoed outward on a dark ground, as stepped rings, glowing rotated trails or a fan.
     tube  Soft tube: a thick shaded tube scribbling over paper, coloured along its length, with soft contact shadows.
   Registers with LE.bgfx.add (assets/js/le-bgfx.js); docs/BGFX.md is the guide. Lengths are in units of 1/1000 of the
   frame's short side (env.u pixels). */
(function () {
  'use strict';
  var B = window.LE && window.LE.bgfx;
  if (!B) return;
  var U = B.U, clamp = U.clamp, lerp = U.lerp, smooth = U.smooth, hex = U.hex, mix = U.mix, luma = U.luma, rgba = U.rgba;
  var D2R = Math.PI / 180, TAU = Math.PI * 2;

  /* ------------------------------------------------------------------ shared helpers */
  function hq(g) { g.imageSmoothingEnabled = true; try { g.imageSmoothingQuality = 'high'; } catch (e) {} }
  /* Film grain as a tiled noise pattern blended with 'overlay' (mid tones move most, as on film). Same look as U.grain
     at a fraction of the cost: U.grain reads and writes every pixel in script, about 200 ms at 1080 x 1350. */
  var GRAIN_TILES = {};
  function grainFast(g, w, h, amount, seed, size) {
    if (!(amount > 0)) return;
    size = Math.max(1, Math.round(size || 1));
    var T = 128, key = (seed % 8) + ':' + size, tile = GRAIN_TILES[key];
    if (!tile) {
      var r = U.rng(((seed % 8) + 1) * 7919 + 17), small = U.canvas(T, T), sg = U.ctx2d(small), im = sg.createImageData(T, T), d = im.data;
      for (var i = 0; i < T * T; i++) { var v = 128 + (r() + r() + r() + r() - 2) * 0.866 * 110; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
      sg.putImageData(im, 0, 0);
      if (size > 1) { tile = U.canvas(T * size, T * size); var tg = U.ctx2d(tile); tg.imageSmoothingEnabled = false; tg.drawImage(small, 0, 0, T * size, T * size); }
      else tile = small;
      GRAIN_TILES[key] = tile;
    }
    var pat = g.createPattern(tile, 'repeat');
    if (!pat) return;
    g.save();
    g.globalCompositeOperation = 'overlay';
    g.globalAlpha = clamp(amount * 1.1, 0, 1);
    var ox = (seed * 37) % (T * size), oy = (seed * 91) % (T * size);
    g.translate(-ox, -oy);
    g.fillStyle = pat; g.fillRect(0, 0, w + ox, h + oy);
    g.restore();
  }
  function darker(c, k) { return mix(c, [0, 0, 0], k); }
  function lighter(c, k) { return mix(c, [255, 255, 255], k); }
  /* Palettes listed dark first are flipped (or not) so that colours[0] is the ground the look wants. */
  function orient(cols, wantDark) {
    var a = luma(hex(cols[0])), b = luma(hex(cols[cols.length - 1]));
    if (wantDark ? a > b : a < b) cols = cols.slice().reverse();
    return cols;
  }

  /* ------------------------------------------------------------------ echo shapes (unit half-extent 1, centre 0,0) */
  function rrect(P, x, y, w, h, r) {
    var m = Math.min(w, h) / 2, tl = Math.min(r[0], m), tr = Math.min(r[1], m), br = Math.min(r[2], m), bl = Math.min(r[3], m);
    P.moveTo(x + tl, y);
    P.lineTo(x + w - tr, y);
    if (tr > 0) P.arcTo(x + w, y, x + w, y + tr, tr); else P.lineTo(x + w, y);
    P.lineTo(x + w, y + h - br);
    if (br > 0) P.arcTo(x + w, y + h, x + w - br, y + h, br); else P.lineTo(x + w, y + h);
    P.lineTo(x + bl, y + h);
    if (bl > 0) P.arcTo(x, y + h, x, y + h - bl, bl); else P.lineTo(x, y + h);
    P.lineTo(x, y + tl);
    if (tl > 0) P.arcTo(x, y, x + tl, y, tl); else P.lineTo(x, y);
    P.closePath();
  }
  function softStar(P, n, ro, ri) {
    var pts = [], i;
    for (i = 0; i < n * 2; i++) { var a = -Math.PI / 2 + i * Math.PI / n, r = i % 2 ? ri : ro; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    var L = pts.length, s = [(pts[L - 1][0] + pts[0][0]) / 2, (pts[L - 1][1] + pts[0][1]) / 2];
    P.moveTo(s[0], s[1]);
    for (i = 0; i < L; i++) { var q = pts[(i + 1) % L]; P.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + q[0]) / 2, (pts[i][1] + q[1]) / 2); }
    P.closePath();
  }
  var SHAPES = {
    rsq: function (P) { rrect(P, -0.92, -0.92, 1.84, 1.84, [0.46, 0.46, 0.46, 0.46]); },
    arch: function (P) { var r = 0.7; P.moveTo(-r, 1); P.lineTo(-r, -1 + r); P.arc(0, -1 + r, r, Math.PI, 0, false); P.lineTo(r, 1); P.closePath(); },
    pill: function (P) { rrect(P, -0.52, -1, 1.04, 2, [0.52, 0.52, 0.52, 0.52]); },
    circle: function (P) { P.arc(0, 0, 0.94, 0, TAU); P.closePath(); },
    leaf: function (P) { rrect(P, -0.86, -0.98, 1.72, 1.96, [0.82, 0.06, 0.82, 0.06]); },
    petal: function (P) { P.moveTo(0, -1.02); P.bezierCurveTo(0.78, -0.55, 0.78, 0.55, 0, 1.02); P.bezierCurveTo(-0.78, 0.55, -0.78, -0.55, 0, -1.02); P.closePath(); },
    star: function (P) { softStar(P, 5, 1.22, 0.66); },
    twin: function (P) { rrect(P, -0.98, -0.94, 0.94, 1.88, [0.66, 0.05, 0.66, 0.05]); rrect(P, 0.04, -0.94, 0.94, 1.88, [0.05, 0.66, 0.05, 0.66]); },
    drop: function (P) { P.moveTo(0, -1.02); P.bezierCurveTo(0.28, -0.58, 0.74, -0.24, 0.74, 0.26); P.arc(0, 0.26, 0.74, 0, Math.PI, false); P.bezierCurveTo(-0.74, -0.24, -0.28, -0.58, 0, -1.02); P.closePath(); }
  };
  var SHAPE_OPTS = [['rsq', 'Rounded square'], ['arch', 'Arch'], ['pill', 'Pill'], ['circle', 'Circle'], ['leaf', 'Leaf'], ['petal', 'Petal'], ['star', 'Soft star'], ['twin', 'Twin arches'], ['drop', 'Drop']];
  var PATHS = {};
  function shapePath(kind) {
    if (typeof Path2D === 'undefined') return null;
    if (!PATHS[kind]) { var P = new Path2D(); (SHAPES[kind] || SHAPES.rsq)(P); PATHS[kind] = P; }
    return PATHS[kind];
  }

  /* ------------------------------------------------------------------ echo colours */
  /* colours[0] is the ground; the rest sort by how far their brightness is from the ground: the nearest start the echo
     ramp (outer echoes melt into the ground), the farthest is the core. */
  function echoCols(p) {
    var cs = p.colors.map(hex), ground = cs[0], lg = luma(ground);
    var rest = cs.slice(1).sort(function (a, b) { return Math.abs(luma(a) - lg) - Math.abs(luma(b) - lg); });
    var core = rest[rest.length - 1], ramp = rest.slice(0, -1);
    if (!ramp.length) ramp = [mix(ground, core, 0.45)];
    var tab = U.ramp(ramp.concat([core]), 256);
    return { ground: ground, core: core, ramp: ramp, tab: tab, dark: lg < 128 };
  }
  function echoSpread(p) {
    var n = p.echoes;
    return n * (Math.abs(p.scale) / 100 + p.dist / Math.max(40, p.size) + Math.abs(p.rot) * D2R * 0.8);
  }
  /* The motif's reach from its centre, in units (for keeping it in the frame). */
  function echoBox(p) {
    var n = Math.round(p.echoes), dx = Math.cos(p.dir * D2R), dy = Math.sin(p.dir * D2R), b = p.angle * D2R, rx = 0, ry = 0;
    for (var i = 0; i <= n; i++) {
      var cx = 0, cy = 0, s = Math.max(0.2, 1 + p.scale / 100 * i) * p.size * 1.12;
      if (p.style === 'fan' && i) {
        var pvx = (Math.cos(b) * dx - Math.sin(b) * dy) * p.size, pvy = (Math.sin(b) * dx + Math.cos(b) * dy) * p.size, r = p.rot * i * D2R;
        cx = pvx + Math.cos(r) * -pvx - Math.sin(r) * -pvy; cy = pvy + Math.sin(r) * -pvx + Math.cos(r) * -pvy;
      }
      cx += dx * p.dist * i; cy += dy * p.dist * i;
      rx = Math.max(rx, Math.abs(cx) + s); ry = Math.max(ry, Math.abs(cy) + s);
    }
    return { rx: rx, ry: ry };
  }
  /* The motif's reach from its centre, in units */
  function echoReach(p) { var bx = echoBox(p); return Math.max(bx.rx, bx.ry); }
  /* how far the motif overflows its room: over 1 means it leaves the frame sideways or runs into its neighbour in a stack */
  function echoOver(p) {
    var bx = echoBox(p), k = +p.repeat || 1, roomX = 490 - Math.abs(p.x), roomY = k === 1 ? 615 - Math.abs(p.y) : p.gap * 0.5;
    return Math.max(bx.rx / Math.max(60, roomX), bx.ry / Math.max(60, roomY));
  }

  B.add({
    id: 'echo', name: 'Echo glow', desc: 'A rounded shape echoed outward: stepped rings, glowing trails or a fan',
    words: 'echo glow rings steps trail fan shape arch pill poster neon halo',
    mode: 'gen',
    palettes: ['plum', 'ember', 'berry', 'ocean', 'aurora', 'rose', 'sakura', 'lilac', 'sunset', 'citrus', 'lagoon', 'mint', 'tangerine'],
    params: [
      { key: 'colors', label: 'Colours (ground first)', type: 'colors', def: ['#3D0020', '#8C0A3E', '#E8336D', '#FF9BC8', '#FFF0F6'], min: 3, max: 6 },
      { key: 'shape', label: 'Shape', type: 'select', def: 'twin', options: SHAPE_OPTS },
      { key: 'style', label: 'Style', type: 'select', def: 'steps', options: [['steps', 'Stepped rings'], ['glow', 'Glowing trails'], ['fan', 'Fan of copies']] },
      { key: 'echoes', label: 'Echoes', type: 'range', min: 2, max: 16, step: 1, def: 6 },
      { key: 'rot', label: 'Turn per echo', type: 'range', min: -20, max: 20, step: 0.5, def: 0, unit: '°' },
      { key: 'scale', label: 'Grow per echo', type: 'range', min: -6, max: 14, step: 0.5, def: 6, unit: '%' },
      { key: 'dir', label: 'Shift direction', type: 'range', min: -180, max: 180, step: 1, def: 135, unit: '°' },
      { key: 'dist', label: 'Shift per echo', type: 'range', min: 0, max: 40, step: 1, def: 10 },
      { key: 'blur', label: 'Blur', type: 'range', min: 0, max: 100, step: 1, def: 0 },
      { key: 'glow', label: 'Glow', type: 'range', min: 0, max: 100, step: 1, def: 20 },
      { key: 'core', label: 'Core brightness', type: 'range', min: 0, max: 100, step: 1, def: 90 },
      { key: 'size', label: 'Size', type: 'range', min: 70, max: 400, step: 1, def: 190 },
      { key: 'angle', label: 'Angle', type: 'range', min: -45, max: 45, step: 1, def: 0, unit: '°' },
      { key: 'x', label: 'Move across', type: 'range', min: -300, max: 300, step: 1, def: 0 },
      { key: 'y', label: 'Move down', type: 'range', min: -400, max: 400, step: 1, def: 0 },
      { key: 'repeat', label: 'Copies', type: 'select', def: '1', options: [['1', 'One'], ['2', 'Two stacked'], ['3', 'Three stacked']] },
      { key: 'gap', label: 'Gap between copies', type: 'range', min: 250, max: 700, step: 1, def: 440 },
      { key: 'mix', label: 'Mix styles in a stack', type: 'bool', def: true },
      { key: 'grain', label: 'Grain', type: 'range', min: 0, max: 100, step: 1, def: 30 }
    ],
    presets: [
      { name: 'Plum steps', p: { colors: ['#3D0020', '#8C0A3E', '#E8336D', '#FF9BC8', '#FFF0F6'], shape: 'twin', style: 'steps', echoes: 6, rot: 0, scale: 6, dir: 135, dist: 10, blur: 0, glow: 20, core: 90, size: 276, angle: 0, x: 0, y: 0, repeat: '1', gap: 440, mix: true, grain: 30 } },
      { name: 'Hot glow', p: { colors: ['#2E0614', '#7A1607', '#D9480F', '#FF8A3D', '#FFD9A8', '#F4F1FF'], shape: 'twin', style: 'glow', echoes: 12, rot: 6, scale: 3, dir: 90, dist: 2, blur: 40, glow: 65, core: 95, size: 246, angle: 0, x: 0, y: 0, repeat: '1', gap: 440, mix: false, grain: 28 } },
      { name: 'Rose fan', p: { colors: ['#3D0020', '#B0127A', '#FF5E8E', '#FFB3D0', '#FFFFFF'], shape: 'arch', style: 'fan', echoes: 6, rot: -9, scale: 3, dir: 120, dist: 4, blur: 0, glow: 10, core: 100, size: 195, angle: 0, x: 40, y: 40, repeat: '1', gap: 440, mix: false, grain: 26 } },
      { name: 'Poster stack', p: { colors: ['#3D0020', '#8C0A3E', '#E8336D', '#FF9BC8', '#FFF0F6'], shape: 'leaf', style: 'steps', echoes: 6, rot: 3, scale: 4, dir: 135, dist: 8, blur: 55, glow: 45, core: 92, size: 160, angle: 0, x: 0, y: 0, repeat: '3', gap: 500, mix: true, grain: 30 } },
      { name: 'Ocean arches', p: { colors: ['#03122B', '#0B3D91', '#2F7BEA', '#9CC9FF', '#EEF6FF'], shape: 'arch', style: 'steps', echoes: 7, rot: 0, scale: 5, dir: 90, dist: 12, blur: 0, glow: 30, core: 85, size: 246, angle: 0, x: 0, y: -60, repeat: '1', gap: 440, mix: false, grain: 32 } },
      { name: 'Aurora star', p: { colors: ['#06141B', '#0F5257', '#2BC48A', '#B8F2C9', '#F2FFF7'], shape: 'star', style: 'glow', echoes: 12, rot: 3, scale: 3, dir: 0, dist: 0, blur: 50, glow: 60, core: 90, size: 232, angle: 0, x: 0, y: 0, repeat: '1', gap: 440, mix: false, grain: 30 } },
      { name: 'Berry pills', p: { colors: ['#14031F', '#4E0D5C', '#B0127A', '#FF5E8E', '#FFD0C2'], shape: 'pill', style: 'fan', echoes: 7, rot: 8, scale: 0, dir: 90, dist: 0, blur: 0, glow: 25, core: 95, size: 175, angle: -10, x: 0, y: 20, repeat: '2', gap: 600, mix: true, grain: 30 } },
      { name: 'Lilac drop', p: { colors: ['#1C0F3D', '#4B2A9E', '#8B6CE0', '#C9B8F0', '#F4F0FA'], shape: 'drop', style: 'steps', echoes: 8, rot: 0, scale: 7, dir: -90, dist: 6, blur: 0, glow: 35, core: 90, size: 218, angle: 0, x: 0, y: 60, repeat: '1', gap: 440, mix: false, grain: 30 } },
      { name: 'Citrus petal', p: { colors: ['#2A0F00', '#7A2600', '#FF6A00', '#FFB21E', '#FFFBE8'], shape: 'petal', style: 'glow', echoes: 9, rot: -5, scale: 3, dir: 60, dist: 3, blur: 40, glow: 55, core: 90, size: 246, angle: 15, x: 0, y: 0, repeat: '1', gap: 440, mix: false, grain: 34 } },
      { name: 'Paper rings', p: { colors: ['#FAF1F5', '#FFB3E6', '#FF4F9A', '#C4004F', '#4A0024'], shape: 'circle', style: 'steps', echoes: 6, rot: 0, scale: 8, dir: 45, dist: 9, blur: 0, glow: 0, core: 90, size: 218, angle: 0, x: 0, y: 0, repeat: '1', gap: 440, mix: false, grain: 24 } }
    ],
    rand: function (R) {
      var o = {}, cols = R.palette(this.palettes), light = R.chance(0.14);
      cols = orient(cols, !light);
      if (!light && luma(hex(cols[0])) > 48) {
        var g0 = darker(hex(cols[0]), 0.82);
        if (cols.length < 6) cols = [U.toHex(g0)].concat(cols); else cols[0] = U.toHex(g0);
      }
      o.colors = cols;
      o.style = light ? R.wpick([['steps', 0.6], ['fan', 0.4]]) : R.wpick([['steps', 0.36], ['glow', 0.36], ['fan', 0.28]]);
      o.shape = R.pick(SHAPE_OPTS)[0];
      o.angle = R.chance(0.7) ? 0 : R.int(-20, 20);
      var sgn = R.chance(0.5) ? 1 : -1;
      if (o.style === 'steps') {
        o.echoes = R.int(4, 9); o.rot = R.chance(0.7) ? 0 : sgn * R.num(1, 3); o.scale = R.num(3.5, 8);
        o.dist = R.num(4, 14); o.dir = R.pick([45, 90, 135, -45, -90, -135, 0, 180]) + R.int(-10, 10);
        o.blur = R.num(0, 30); o.glow = R.chance(0.5) ? R.num(0, 45) : 0;
      } else if (o.style === 'glow') {
        o.echoes = R.int(8, 14); o.rot = sgn * R.num(3.5, 7.5); o.scale = R.num(1.5, 5);
        o.dist = R.num(0, 5); o.dir = R.int(-180, 180); o.blur = R.num(20, 70); o.glow = R.num(40, 80);
      } else {
        o.echoes = R.int(4, 8); o.rot = sgn * R.num(6, 13); o.scale = R.num(-1.5, 4);
        o.dist = R.num(0, 6); o.dir = R.int(-180, 180); o.blur = 0; o.glow = R.num(0, 35);
      }
      o.core = R.num(70, 100);
      o.repeat = R.wpick([['1', 0.6], ['2', 0.15], ['3', 0.25]]);
      o.mix = o.repeat !== '1' && R.chance(0.6);
      if (o.repeat === '1') { o.size = R.num(220, 330); o.gap = 440; o.x = R.chance(0.7) ? 0 : R.int(-60, 60); o.y = R.chance(0.6) ? 0 : R.int(-120, 120); }
      else if (o.repeat === '2') { o.size = R.num(150, 210); o.gap = R.num(540, 620); o.x = 0; o.y = 0; }
      else { o.size = R.num(140, 185); o.gap = R.num(420, 480); o.x = 0; o.y = 0; }
      if (light) o.mix = false;
      /* keep the motif inside its share of the frame */
      for (var it = 0; it < 8 && echoOver(o) > 0.97; it++) {
        var kk = 0.97 / echoOver(o);
        /* first draw the echoes in, then trim them, and only then shrink the motif */
        o.dist *= kk; o.scale *= kk;
        if (it > 1) o.echoes = Math.max(3, o.echoes - 1);
        if (it > 2) o.size *= Math.max(0.85, kk);
      }
      o.grain = R.num(18, 42);
      return o;
    },
    render: function (g, p, env) {
      var w = env.w, h = env.h, u = env.u, C = echoCols(p), path = shapePath(p.shape);
      var k = +p.repeat || 1, motifs = [], i, j;
      var order = ['steps', 'glow', 'fan'], s0 = order.indexOf(p.style);
      /* a mixed stack: the chosen style in the middle (or first of two), the other two around it, like the poster */
      var styles = !p.mix || k === 1 ? [p.style, p.style, p.style] : k === 2 ? [p.style, order[(s0 + 1) % 3]] : [order[(s0 + 1) % 3], p.style, order[(s0 + 2) % 3]];
      for (i = 0; i < k; i++) motifs.push({ cx: w / 2 + p.x * u, cy: h / 2 + p.y * u + (i - (k - 1) / 2) * p.gap * u, style: styles[i] });
      var S = p.size * u, n = Math.round(p.echoes);
      /* ---- low-res layer: ground, blurred trails and halos */
      var ks = Math.min(1, 300 / Math.max(w, h)), lw = Math.max(8, Math.round(w * ks)), lh = Math.max(8, Math.round(h * ks));
      var bc = U.canvas(lw, lh), bg = U.ctx2d(bc);
      bg.fillStyle = rgba(C.ground); bg.fillRect(0, 0, lw, lh);
      var lift = mix(C.ground, C.ramp[0], C.dark ? 0.32 : 0.16);
      motifs.forEach(function (m) {
        var rg = bg.createRadialGradient(m.cx * ks, m.cy * ks, 0, m.cx * ks, m.cy * ks, Math.max(w, h) * ks * (k > 1 ? 0.35 : 0.6));
        rg.addColorStop(0, rgba(lift, 1)); rg.addColorStop(1, rgba(lift, 0));
        bg.fillStyle = rg; bg.fillRect(0, 0, lw, lh);
      });
      var vg = bg.createRadialGradient(lw / 2, lh / 2, Math.min(lw, lh) * 0.35, lw / 2, lh / 2, Math.max(lw, lh) * 0.75);
      var edge = C.dark ? darker(C.ground, 0.35) : mix(C.ground, C.ramp[0], 0.12);
      vg.addColorStop(0, rgba(edge, 0)); vg.addColorStop(1, rgba(edge, 0.9));
      bg.fillStyle = vg; bg.fillRect(0, 0, lw, lh);
      if (!path) { g.drawImage(bc, 0, 0, w, h); return; }

      function xf(ctx, sc, m, i2, grow) {
        var a = (p.angle + p.rot * i2) * D2R, s = Math.max(0.2, 1 + p.scale / 100 * i2) * S * (grow || 1);
        var dx = Math.cos(p.dir * D2R), dy = Math.sin(p.dir * D2R), cx = m.cx, cy = m.cy;
        if (m.style === 'fan' && i2) {
          /* fan: copies turn about a pivot on the motif's edge, like a hand of cards */
          var b = p.angle * D2R, pvx = cx + (Math.cos(b) * dx - Math.sin(b) * dy) * S, pvy = cy + (Math.sin(b) * dx + Math.cos(b) * dy) * S;
          var r = p.rot * i2 * D2R, ox = cx - pvx, oy = cy - pvy;
          cx = pvx + Math.cos(r) * ox - Math.sin(r) * oy; cy = pvy + Math.sin(r) * ox + Math.cos(r) * oy;
        }
        cx += dx * p.dist * i2 * u; cy += dy * p.dist * i2 * u;
        var c = Math.cos(a) * s * sc, sn = Math.sin(a) * s * sc;
        ctx.setTransform(c, sn, -sn, c, cx * sc, cy * sc);
      }
      function tcol(i2) { return n > 1 ? 0.86 * (1 - (i2 - 1) / (n - 1)) : 0.6; }   /* outermost 0, innermost 0.86 */
      var coreCol = mix(U.rampAt(C.tab, 0.86), C.core, 0.3 + 0.7 * p.core / 100);
      var hot = U.rampAt(C.tab, 0.72), blurPx = 0;
      motifs.forEach(function (m) {
        if (m.style === 'glow') {
          for (j = n; j >= 1; j--) { xf(bg, ks, m, j); bg.fillStyle = rgba(U.rampAt(C.tab, tcol(j)), 0.92); bg.fill(path); }
          if (p.glow > 0) { xf(bg, ks, m, 0, 1.06); bg.fillStyle = rgba(mix(hot, C.core, 0.5), 0.25 + 0.7 * p.glow / 100); bg.fill(path); }
          blurPx = Math.max(blurPx, (0.02 + 0.22 * p.blur / 100) * S * ks);
        } else if (p.glow > 0) {
          xf(bg, ks, m, m.style === 'steps' ? n : 0, m.style === 'steps' ? 1.02 : 1.15);
          bg.fillStyle = rgba(hot, 0.9 * p.glow / 100); bg.fill(path);
          blurPx = Math.max(blurPx, (0.12 + 0.3 * p.blur / 100) * S * ks);
        }
      });
      bg.setTransform(1, 0, 0, 1, 0, 0);
      if (blurPx > 0.5) { var P = U.planes(bc); U.blurPlanes(P, Math.max(2, blurPx), Math.max(2, blurPx), 3); U.putPlanes(bg, P); }
      hq(g);
      g.drawImage(bc, 0, 0, w, h);
      /* ---- crisp layer */
      motifs.forEach(function (m) {
        var aCrisp = m.style === 'glow' ? 0.9 * (1 - smooth(5, 75, p.blur)) : 1;
        if (m.style === 'steps' || (m.style === 'glow' && aCrisp > 0.02)) {
          for (j = n; j >= 1; j--) { xf(g, 1, m, j); g.fillStyle = rgba(U.rampAt(C.tab, tcol(j)), m.style === 'steps' ? 1 : aCrisp); g.fill(path); }
        } else if (m.style === 'fan') {
          for (j = n; j >= 1; j--) { var t = tcol(j); xf(g, 1, m, j); g.fillStyle = rgba(U.rampAt(C.tab, t), 0.46 + 0.36 * t); g.fill(path); }
        }
        /* the core: a soft linear sheen from the core colour into the hottest echo */
        xf(g, 1, m, 0);
        var lg = g.createLinearGradient(-1, -1, 1, 1);
        lg.addColorStop(0, rgba(lighter(coreCol, 0.12)));
        lg.addColorStop(0.55, rgba(coreCol));
        lg.addColorStop(1, rgba(mix(coreCol, hot, 0.18 + 0.25 * (1 - p.core / 100))));
        g.fillStyle = lg; g.fill(path);
      });
      g.setTransform(1, 0, 0, 1, 0, 0);
      grainFast(g, w, h, p.grain / 100 * 0.32, p.seed, Math.max(1, 1.3 * u));
    },
    q: { dominant: 0.93, clipped: 0.3, lumaStd: [8, 120] },
    check: function (p) {
      var C = echoCols(p);
      if (Math.abs(luma(C.core) - luma(C.ground)) < 70) return 'motif lost in the ground';
      if (Math.abs(luma(U.rampAt(C.tab, 0.6)) - luma(C.ground)) < 22) return 'echoes lost in the ground';
      if (echoSpread(p) < 0.12) return 'echoes hidden behind the core';
      var k = +p.repeat || 1;
      if (echoOver(p) > 1.08) return 'motif too big';
      if (k === 1 ? echoReach(p) < 170 : echoReach(p) < p.gap * 0.3) return 'motif too small';
      return '';
    }
  });

  /* ------------------------------------------------------------------ soft tube: the path */
  var PATH_OPTS = [['scribble', 'Scribble'], ['loop', 'Loops'], ['knot', 'Knot'], ['spiral', 'Spiral'], ['wave', 'Wave'], ['zigzag', 'Soft zigzag'], ['eight', 'Figure eight']];
  /* raw centre line, roughly in -1..1, as [x0, y0, x1, y1, ...] */
  function rawPath(type, T, wild, seed) {
    var r = U.rng((seed * 2654435761 + 977) >>> 0), nz = U.noise((seed + 4099) | 0), N = 1500, out = new Float64Array(N * 2);
    var ph = r() * TAU, o1 = r() * 40, o2 = 50 + r() * 40, o3 = 100 + r() * 40, sgn = r() < 0.5 ? 1 : -1, i, t, x, y;
    function nn(a, o) { return (nz(a + o, o * 0.61) - 0.5) * 2; }
    var pitch = 0.82 + r() * 0.22, back = 0.46 + r() * 0.16;
    for (i = 0; i < N; i++) {
      t = i / (N - 1);
      if (type === 'scribble') {
        /* a coil seen from the side: it swings across, and loops back over itself where it turns */
        var th = ph + t * TAU * T, A = 1 + 0.32 * wild * nn(t * 2.4, o1), Bc = back * (1 + 0.6 * wild * nn(t * 1.8, o2));
        x = A * Math.sin(th) + 0.22 * wild * nn(t * 1.3, o3);
        y = t * T * pitch + Bc * Math.cos(th);
      } else if (type === 'loop') {
        var th2 = t * TAU * T, bl = 0.5 * (1 + 0.25 * wild * nn(t * 2, o1));
        x = th2 / TAU * 1.12 - bl * Math.sin(th2) * sgn;
        y = bl * Math.cos(th2) * (1 + 0.25 * wild * nn(t * 1.7, o2));
      } else if (type === 'knot') {
        var q = T < 3.5 ? 3 : 5, f = 0.06 * TAU + t * TAU * 0.93, rk = 2.1 + Math.cos(q * f) * (1 + 0.15 * wild * nn(t * 3, o1));
        x = rk * Math.cos(2 * f) / 3.2; y = rk * Math.sin(2 * f) / 3.2;
      } else if (type === 'spiral') {
        var r0 = 0.16, th3 = ph + t * TAU * T * sgn, rs = (r0 + (1 - r0) * t) * (1 + 0.07 * wild * nn(t * 4, o1));
        x = rs * Math.cos(th3); y = rs * Math.sin(th3);
      } else if (type === 'wave') {
        var per = 0.5 + T * 0.5, aw = 0.42 * (1 + 0.45 * wild * nn(t * 2, o1));
        x = t * 2.6 - 1.3; y = aw * Math.sin(ph + TAU * per * t);
      } else if (type === 'zigzag') {
        var per2 = 0.75 + T * 0.5, s = Math.sin(ph + TAU * per2 * t), az = 0.46 * (1 + 0.35 * wild * nn(t * 2, o1));
        x = t * 2.6 - 1.3 + 0.08 * wild * nn(t * 3, o2); y = az * Math.asin(0.82 * s) / Math.asin(0.82);
      } else {   /* eight: a figure eight on end, its two ends meeting at the top of the upper lobe */
        var f2 = Math.PI / 2 + 0.22 + t * TAU * 0.93;
        x = Math.sin(f2) * Math.cos(f2) * 1.15 * (1 + 0.2 * wild * nn(t * 2, o1)); y = -Math.sin(f2) * (1 + 0.1 * wild * nn(t * 2, o2));
      }
      if (type !== 'scribble') { x += 0.06 * wild * nn(t * 3.1, o3); y += 0.06 * wild * nn(t * 3.1, o3 + 7); }
      out[i * 2] = x; out[i * 2 + 1] = y;
    }
    return out;
  }
  var STRETCH = { scribble: 1.45, loop: 1.15, wave: 1.5, zigzag: 1.5, knot: 1.08, spiral: 1.08, eight: 1.25 };
  /* geometry in pixels: { x, y, s (arc length), r (radius), n, L, R } sampled evenly along the length */
  function tubeGeom(p, w, h, u) {
    var raw = rawPath(p.path, p.turns, p.wild / 100, p.seed), N = raw.length / 2, i;
    var a = p.angle * D2R, ca = Math.cos(a), sa = Math.sin(a), x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (i = 0; i < N; i++) {
      var X = raw[i * 2] * ca - raw[i * 2 + 1] * sa, Y = raw[i * 2] * sa + raw[i * 2 + 1] * ca;
      raw[i * 2] = X; raw[i * 2 + 1] = Y;
      if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
    }
    var R = p.thick / 2 * u, pad = p.pad * u, short = Math.min(w, h);
    pad = Math.min(pad, short * 0.5 - R - short * 0.12);
    if (pad < 0) pad = 0;
    var bw = Math.max(short * 0.1, w - 2 * (pad + R)), bh = Math.max(short * 0.1, h - 2 * (pad + R));
    var sx = bw / Math.max(1e-6, x1 - x0), sy = bh / Math.max(1e-6, y1 - y0), su = Math.min(sx, sy), lim = STRETCH[p.path] || 1.2;
    sx = Math.min(sx, su * lim); sy = Math.min(sy, su * lim);
    if (p.bleed) { sx *= 1.3; sy *= 1.3; }
    var mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    var px = new Float64Array(N), py = new Float64Array(N);
    for (i = 0; i < N; i++) { px[i] = w / 2 + (raw[i * 2] - mx) * sx; py[i] = h / 2 + (raw[i * 2 + 1] - my) * sy; }
    /* resample by arc length */
    var cum = new Float64Array(N);
    for (i = 1; i < N; i++) cum[i] = cum[i - 1] + Math.hypot(px[i] - px[i - 1], py[i] - py[i - 1]);
    var L = cum[N - 1], step = Math.max(0.8, R * 0.16), n = Math.max(2, Math.ceil(L / step) + 1);
    step = L / (n - 1);
    var X2 = new Float64Array(n), Y2 = new Float64Array(n), S2 = new Float64Array(n), Rr = new Float64Array(n), k = 0;
    var taper = p.taper / 100, endF = 1 - 0.6 * taper, tl = Math.min(L * 0.3, R * (2 + 4 * taper));
    for (i = 0; i < n; i++) {
      var s = i * step;
      while (k < N - 2 && cum[k + 1] < s) k++;
      var f = clamp((s - cum[k]) / Math.max(1e-9, cum[k + 1] - cum[k]), 0, 1);
      X2[i] = lerp(px[k], px[k + 1], f); Y2[i] = lerp(py[k], py[k + 1], f);
    }
    /* round off bends tighter than the tube's own radius (they would fold the tube): smooth the centre line along its
       length until the tightest bend is about the radius, a few passes at most */
    var rs = Math.max(1, Math.round(R * 0.6 / step)), tmp = new Float64Array(n);
    for (var pass = 0; pass < 8 && minBend(X2, Y2, n, Math.max(1, Math.round(R * 0.5 / step))) < R * 0.95; pass++) {
      boxAlong(X2, tmp, n, rs); boxAlong(Y2, tmp, n, rs);
    }
    L = 0;
    for (i = 0; i < n; i++) { if (i) L += Math.hypot(X2[i] - X2[i - 1], Y2[i] - Y2[i - 1]); S2[i] = L; }
    tl = Math.min(L * 0.3, R * (2 + 4 * taper));
    for (i = 0; i < n; i++) Rr[i] = R * (endF + (1 - endF) * smooth(0, tl, Math.min(S2[i], L - S2[i])));
    return { x: X2, y: Y2, s: S2, r: Rr, n: n, L: L, R: R, step: L / Math.max(1, n - 1) };
  }
  /* box filter along the line, ends held */
  function boxAlong(a, t, n, r) {
    var acc = 0, i, inv = 1 / (2 * r + 1);
    function at(j) { return j < 0 ? 2 * a[0] - a[-j] : j >= n ? 2 * a[n - 1] - a[2 * (n - 1) - j] : a[j]; }
    for (i = -r; i <= r; i++) acc += at(i);
    for (i = 0; i < n; i++) { t[i] = acc * inv; acc += at(i + r + 1) - at(i - r); }
    a.set(t);
  }
  /* tightest bend radius (circumradius of points `gap` samples apart) */
  function minBend(x, y, n, gap) {
    var best = 1e9;
    for (var i = gap; i < n - gap; i += Math.max(1, gap >> 1)) {
      var ax = x[i - gap], ay = y[i - gap], bx = x[i], by = y[i], cx = x[i + gap], cy = y[i + gap];
      var area2 = Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
      if (area2 > 1e-9) best = Math.min(best, Math.hypot(bx - ax, by - ay) * Math.hypot(cx - bx, cy - by) * Math.hypot(cx - ax, cy - ay) / (2 * area2));
    }
    return best;
  }
  /* How the tube sits in a 1000 x 1250 frame: hidden share of its centre line, coverage, tightest bend. */
  function tubeStats(p) {
    var G = tubeGeom(p, 1000, 1250, 1), R = G.R, every = Math.max(1, Math.round(R * 0.4 / G.step)), xs = [], ys = [], ss = [], i, j;
    for (i = 0; i < G.n; i += every) { xs.push(G.x[i]); ys.push(G.y[i]); ss.push(G.s[i]); }
    var m = xs.length, hidden = 0, crowd = 0;
    for (i = 0; i < m; i++) {
      var hid = false, near = false;
      for (j = 0; j < m; j++) {
        var ds = ss[j] - ss[i];
        if (Math.abs(ds) < R * 3.2) continue;
        var d = Math.hypot(xs[j] - xs[i], ys[j] - ys[i]);
        if (ds > 0 && d < R * 0.95) hid = true;
        if (d < R * 2.1) near = true;
      }
      if (hid) hidden++;
      if (near) crowd++;
    }
    var kink = minBend(G.x, G.y, G.n, Math.max(1, Math.round(R * 0.5 / G.step)));
    return { hidden: hidden / Math.max(1, m), crowd: crowd / Math.max(1, m), cover: G.L * 2 * R / (1000 * 1250), kink: kink / R, R: R };
  }

  /* ------------------------------------------------------------------ soft tube: max filter for the shadow (van Herk) */
  function maxLines(a, w, h, r, out) {
    if (r < 1) { out.set(a); return out; }
    var k = 2 * r + 1, n = Math.max(w, h) + 2 * r, buf = new Float32Array(n), G = new Float32Array(n), H = new Float32Array(n), tmp = new Float32Array(a.length);
    function line(src, dst, len, stride, off) {
      var m = len + 2 * r, i;
      for (i = 0; i < m; i++) { var q = i - r; buf[i] = q < 0 || q >= len ? -1e9 : src[off + q * stride]; }
      for (i = 0; i < m; i++) G[i] = i % k === 0 ? buf[i] : Math.max(G[i - 1], buf[i]);
      for (i = m - 1; i >= 0; i--) H[i] = (i === m - 1 || (i + 1) % k === 0) ? buf[i] : Math.max(H[i + 1], buf[i]);
      for (i = 0; i < len; i++) { var lo = i, hi = i + 2 * r; dst[off + i * stride] = lo % k === 0 ? G[hi] : Math.max(H[lo], G[hi]); }
    }
    var y, x;
    for (y = 0; y < h; y++) line(a, tmp, w, 1, y * w);
    for (x = 0; x < w; x++) line(tmp, out, h, w, x);
    return out;
  }

  B.add({
    id: 'tube', name: 'Soft tube', desc: 'A thick shaded tube scribbling over paper, coloured along its length',
    words: 'tube soft 3d scribble loop knot spiral wave squiggle noodle ribbon gradient paper',
    mode: 'gen',
    palettes: ['tube', 'sakura', 'lilac', 'ocean', 'sunset', 'tangerine', 'lagoon', 'mint', 'citrus', 'plum', 'berry', 'rose', 'aurora'],
    params: [
      { key: 'colors', label: 'Colours (paper first)', type: 'colors', def: ['#E9E7E3', '#1B1E6B', '#2F55E0', '#8FA4F0', '#F6CFE0'], min: 3, max: 6 },
      { key: 'path', label: 'Path', type: 'select', def: 'scribble', options: PATH_OPTS },
      { key: 'wild', label: 'Randomness', type: 'range', min: 0, max: 100, step: 1, def: 40 },
      { key: 'turns', label: 'Turns', type: 'range', min: 1, max: 6, step: 0.25, def: 2.5 },
      { key: 'thick', label: 'Thickness', type: 'range', min: 40, max: 320, step: 1, def: 190 },
      { key: 'taper', label: 'Taper ends', type: 'range', min: 0, max: 100, step: 1, def: 0 },
      { key: 'flow', label: 'Colour passes', type: 'range', min: 0.5, max: 3, step: 0.25, def: 1.5 },
      { key: 'light', label: 'Light from', type: 'range', min: -180, max: 180, step: 1, def: -120, unit: '°' },
      { key: 'shade', label: 'Shading', type: 'range', min: 0, max: 100, step: 1, def: 70 },
      { key: 'shadow', label: 'Shadow', type: 'range', min: 0, max: 100, step: 1, def: 55 },
      { key: 'soft', label: 'Shadow softness', type: 'range', min: 0, max: 100, step: 1, def: 55 },
      { key: 'lift', label: 'Shadow on paper', type: 'range', min: 0, max: 100, step: 1, def: 15 },
      { key: 'pad', label: 'Margin', type: 'range', min: 0, max: 250, step: 1, def: 70 },
      { key: 'angle', label: 'Angle', type: 'range', min: -90, max: 90, step: 1, def: 0, unit: '°' },
      { key: 'bleed', label: 'Let it leave the frame', type: 'bool', def: false },
      { key: 'grain', label: 'Paper grain', type: 'range', min: 0, max: 100, step: 1, def: 35 }
    ],
    presets: [
      { name: 'Periwinkle', p: { colors: ['#E9E7E3', '#1B1E6B', '#2F55E0', '#8FA4F0', '#F6CFE0'], path: 'scribble', wild: 40, turns: 2.5, thick: 190, taper: 0, flow: 1.5, light: -120, shade: 70, shadow: 55, soft: 55, lift: 15, pad: 70, angle: 0, bleed: false, grain: 35 } },
      { name: 'Sunset loops', p: { colors: ['#FFF4E2', '#E0151B', '#FF5A1F', '#FFB000'], path: 'loop', wild: 30, turns: 3, thick: 115, taper: 0, flow: 1, light: -135, shade: 65, shadow: 50, soft: 50, lift: 15, pad: 70, angle: 90, bleed: false, grain: 32 } },
      { name: 'Lilac spiral', p: { colors: ['#F4F0FA', '#1C0F3D', '#4B2A9E', '#8B6CE0', '#C9B8F0'], path: 'spiral', wild: 25, turns: 2, thick: 120, taper: 30, flow: 1, light: -110, shade: 75, shadow: 60, soft: 50, lift: 20, pad: 80, angle: 0, bleed: false, grain: 30 } },
      { name: 'Mint wave', p: { colors: ['#F3FBF6', '#05301F', '#137A52', '#4CC38A', '#B9EBCF'], path: 'wave', wild: 40, turns: 3, thick: 170, taper: 0, flow: 1, light: -100, shade: 70, shadow: 50, soft: 55, lift: 25, pad: 70, angle: -70, bleed: false, grain: 34 } },
      { name: 'Sakura knot', p: { colors: ['#FAF1F5', '#4A0024', '#C4004F', '#FF4F9A', '#FFB3E6'], path: 'knot', wild: 20, turns: 2, thick: 130, taper: 0, flow: 1.5, light: -130, shade: 70, shadow: 65, soft: 45, lift: 15, pad: 80, angle: 0, bleed: false, grain: 32 } },
      { name: 'Lagoon eight', p: { colors: ['#F2FBFB', '#062436', '#0B5F78', '#22A6B3', '#9EE3E0'], path: 'eight', wild: 25, turns: 1, thick: 170, taper: 0, flow: 1, light: -120, shade: 70, shadow: 60, soft: 55, lift: 20, pad: 80, angle: 0, bleed: false, grain: 32 } },
      { name: 'Citrus zigzag', p: { colors: ['#FFFBE8', '#7A2600', '#FF6A00', '#FFB21E', '#FFE45C'], path: 'zigzag', wild: 30, turns: 3, thick: 130, taper: 0, flow: 1, light: -120, shade: 65, shadow: 50, soft: 50, lift: 20, pad: 70, angle: 70, bleed: false, grain: 34 } },
      { name: 'Ocean coil', p: { colors: ['#EEF6FF', '#03122B', '#0B3D91', '#2F7BEA', '#9CC9FF'], path: 'scribble', wild: 55, turns: 3, thick: 165, taper: 20, flow: 1, light: -60, shade: 75, shadow: 60, soft: 50, lift: 15, pad: 70, angle: 0, bleed: false, grain: 36 } },
      { name: 'Berry on ink', p: { colors: ['#14031F', '#4E0D5C', '#B0127A', '#FF5E8E', '#FFD0C2'], path: 'scribble', wild: 35, turns: 2.25, thick: 200, taper: 0, flow: 1, light: -120, shade: 70, shadow: 70, soft: 55, lift: 30, pad: 70, angle: 0, bleed: false, grain: 30 } }
    ],
    rand: function (R) {
      var o = {}, cols = R.palette(this.palettes), dark = R.chance(0.12);
      cols = orient(cols, dark);
      if (dark && luma(hex(cols[0])) > 40) cols = orient(cols, false);
      if (cols.length > 4 && R.chance(0.3)) cols = [cols[0]].concat(cols.slice(2));   /* sometimes a shorter ramp */
      o.colors = cols;
      o.path = R.wpick([['scribble', 0.32], ['loop', 0.14], ['knot', 0.09], ['spiral', 0.11], ['wave', 0.13], ['zigzag', 0.1], ['eight', 0.11]]);
      var t = o.path;
      /* thickness falls as the path gets busier */
      if (t === 'scribble') { o.turns = R.num(1.75, 3.5); o.thick = R.num(150, 230) * 2.5 / Math.max(2, o.turns); o.wild = R.num(15, 70); o.angle = R.chance(0.7) ? R.int(-12, 12) : R.pick([-90, 90]) + R.int(-10, 10); }
      else if (t === 'loop') { o.turns = R.num(2, 3.5); o.thick = R.num(95, 135) * 3 / o.turns; o.wild = R.num(10, 50); o.angle = R.pick([90, -90, 75, -75, 60, -60]); }
      else if (t === 'knot') { o.turns = R.chance(0.75) ? R.num(1, 3) : R.num(4, 5); o.thick = o.turns < 3.5 ? R.num(100, 150) : R.num(70, 95); o.wild = R.num(0, 35); o.angle = R.int(-30, 30); }
      else if (t === 'spiral') { o.turns = R.num(1.25, 2.75); o.thick = R.num(150, 200) / o.turns; o.wild = R.num(0, 40); o.angle = R.int(-90, 90); }
      else if (t === 'wave') { o.turns = R.num(1.5, 4); o.thick = R.num(130, 210) * 2.5 / Math.max(2.5, o.turns); o.wild = R.num(10, 60); o.angle = R.pick([-90, 90, -70, 70, -55, 55]) + R.int(-8, 8); }
      else if (t === 'zigzag') { o.turns = R.num(2, 4); o.thick = R.num(120, 180) * 2.5 / Math.max(2.5, o.turns); o.wild = R.num(10, 50); o.angle = R.pick([-90, 90, -70, 70, -55, 55]) + R.int(-8, 8); }
      else { o.turns = 1; o.thick = R.num(130, 200); o.wild = R.num(0, 45); o.angle = R.int(-20, 20); }
      o.taper = R.chance(0.65) ? 0 : R.num(10, 55);
      o.flow = R.pick([1, 1, 1.25, 1.5, 1.5, 2]);
      o.light = R.pick([-135, -120, -100, -60, -45]) + R.int(-12, 12);
      o.shade = R.num(55, 85); o.shadow = R.num(40, 75); o.soft = R.num(35, 70); o.lift = R.num(5, 35);
      o.pad = R.num(50, 110); o.bleed = R.chance(0.08); o.grain = R.num(22, 45);
      return o;
    },
    render: function (g, p, env) {
      var w = env.w, h = env.h, u = env.u, cs = p.colors.map(hex), paper = cs[0], rampCols = cs.slice(1), i, j;
      if (rampCols.length < 2) rampCols = [rampCols[0] || [40, 40, 120], lighter(rampCols[0] || [40, 40, 120], 0.5)];
      var tab = U.ramp(rampCols, 256);
      /* ---- paper: a soft wash brighter towards the light, and slow mottling */
      var la = p.light * D2R, ldx = Math.cos(la), ldy = Math.sin(la);
      g.fillStyle = rgba(paper); g.fillRect(0, 0, w, h);
      var pl = luma(paper) > 128, wash = g.createLinearGradient(w / 2 + ldx * w * 0.6, h / 2 + ldy * h * 0.6, w / 2 - ldx * w * 0.6, h / 2 - ldy * h * 0.6);
      wash.addColorStop(0, rgba(lighter(paper, pl ? 0.35 : 0.08), 0.8)); wash.addColorStop(0.5, rgba(paper, 0)); wash.addColorStop(1, rgba(darker(paper, pl ? 0.06 : 0.25), 0.9));
      g.fillStyle = wash; g.fillRect(0, 0, w, h);
      var mwN = 40, mhN = Math.max(8, Math.round(40 * h / w)), mc = U.canvas(mwN, mhN), mg = U.ctx2d(mc), im = mg.createImageData(mwN, mhN), fb = U.fbm(p.seed + 31, 3);
      for (j = 0; j < mhN; j++) for (i = 0; i < mwN; i++) { var v = fb(i * 0.12, j * 0.12), q4 = (j * mwN + i) * 4, c = v > 0.5 ? 255 : 0; im.data[q4] = im.data[q4 + 1] = im.data[q4 + 2] = c; im.data[q4 + 3] = Math.round(Math.abs(v - 0.5) * 2 * 9); }
      mg.putImageData(im, 0, 0); hq(g); g.drawImage(mc, 0, 0, w, h);

      var G = tubeGeom(p, w, h, u), n = G.n, L = G.L;
      /* rings: centre, unit tangent, radius, colour position, cap tilt (tangent part of the surface normal) */
      var rings = [];
      function tang(k) { var a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1), dx = G.x[b] - G.x[a], dy = G.y[b] - G.y[a], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; }
      function flowT(s) { var x = clamp(s / L, 0, 1) * p.flow, f = x - Math.floor(x); return Math.floor(x) % 2 ? 1 - f : f; }
      var CAP = 30, t0 = tang(0), t1 = tang(n - 1), r0 = G.r[0], r1 = G.r[n - 1];
      for (i = 0; i < CAP; i++) {   /* start cap, tip first */
        var ph = i / CAP * Math.PI / 2, d = r0 * Math.cos(ph);
        rings.push({ x: G.x[0] - t0[0] * d, y: G.y[0] - t0[1] * d, tx: t0[0], ty: t0[1], r: r0 * Math.sin(ph), s: -d, c: -Math.cos(ph) });
      }
      /* on a bend tighter than the radius, the inner edge stops at the bend's centre: a clean crease, not a fold */
      var cg = Math.max(1, Math.round(G.R * 0.4 / G.step));
      for (i = 0; i < n; i++) {
        var tg = tang(i), rI = G.r[i], ring = { x: G.x[i], y: G.y[i], tx: tg[0], ty: tg[1], r: rI, s: G.s[i], c: 0, rp: rI, rn: rI };
        var ia = Math.max(0, i - cg), ib = Math.min(n - 1, i + cg);
        if (ib - ia >= 2) {
          var ax = G.x[ia], ay = G.y[ia], bx0 = G.x[i], by0 = G.y[i], cx0 = G.x[ib], cy0 = G.y[ib];
          var ar2 = Math.abs((bx0 - ax) * (cy0 - ay) - (by0 - ay) * (cx0 - ax));
          if (ar2 > 1e-9) {
            var rho = Math.hypot(bx0 - ax, by0 - ay) * Math.hypot(cx0 - bx0, cy0 - by0) * Math.hypot(cx0 - ax, cy0 - ay) / (2 * ar2);
            if (rho < rI * 1.15) {
              var side = ((ax + cx0) / 2 - bx0) * -tg[1] + ((ay + cy0) / 2 - by0) * tg[0], lim = Math.max(rI * 0.15, rho * 0.9);
              if (side > 0) ring.rp = Math.min(rI, lim); else ring.rn = Math.min(rI, lim);
            }
          }
        }
        rings.push(ring);
      }
      for (i = 1; i <= CAP; i++) {   /* end cap, tip last */
        var ph2 = i / CAP * Math.PI / 2, d2 = r1 * Math.sin(ph2);
        rings.push({ x: G.x[n - 1] + t1[0] * d2, y: G.y[n - 1] + t1[1] * d2, tx: t1[0], ty: t1[1], r: r1 * Math.cos(ph2), s: L + d2, c: Math.sin(ph2) });
      }
      /* light: from angle `light` in the picture plane, raised 38 degrees off the paper */
      var el = 38 * D2R, Lx = ldx * Math.cos(el), Ly = ldy * Math.cos(el), Lz = Math.sin(el), ks = p.shade / 100;
      var NV = 9, vs = [], lin = [0, 0, 0], col = [0, 0, 0];
      for (i = 0; i < NV; i++) vs.push(-1 + 2 * i / (NV - 1));
      var tabLin = new Float32Array(256 * 3);
      for (i = 0; i < 256 * 3; i++) tabLin[i] = U.toLin(tab[i]);
      function shadeStr(ti, nx, ny, tx, ty, v, cz) {
        var k3 = Math.round(clamp(ti, 0, 1) * 255) * 3, br = tabLin[k3], bgc = tabLin[k3 + 1], bb = tabLin[k3 + 2];
        var sz = Math.sqrt(Math.max(0, 1 - cz * cz)), vz = Math.sqrt(Math.max(0, 1 - v * v));
        var Nx = sz * v * nx + cz * tx, Ny = sz * v * ny + cz * ty, Nz = sz * vz;
        var dd = Nx * Lx + Ny * Ly + Nz * Lz;
        var wrap = clamp((dd + 0.3) / 1.3, 0, 1), dif = wrap * wrap * (3 - 2 * wrap);
        var lit = 0.5 + 0.78 * dif;
        var rim = Math.pow(Math.abs(v) * sz, 5) * clamp(-(v * nx * ldx + v * ny * ldy), 0, 1) * 0.55;
        var sheen = Math.pow(Math.max(0, dd), 6) * 0.22;
        lin[0] = br * lit + br * rim + (Math.min(1, br * 2.5 + 0.12) - br) * sheen; lin[1] = bgc * lit + bgc * rim + (Math.min(1, bgc * 2.5 + 0.12) - bgc) * sheen; lin[2] = bb * lit + bb * rim + (Math.min(1, bb * 2.5 + 0.12) - bb) * sheen;
        col[0] = U.fromLin(lerp(br, lin[0], ks)); col[1] = U.fromLin(lerp(bgc, lin[1], ks)); col[2] = U.fromLin(lerp(bb, lin[2], ks));
        return 'rgb(' + Math.round(col[0]) + ',' + Math.round(col[1]) + ',' + Math.round(col[2]) + ')';
      }
      /* ---- the tube, ring to ring in path order, so later parts lie on top */
      var ov = Math.max(0.6, G.step * 0.12);
      for (i = 0; i < rings.length - 1; i++) {
        var A = rings[i], Bq = rings[i + 1];
        if (A.r < 0.05 && Bq.r < 0.05) continue;
        var nax = -A.ty, nay = A.tx, nbx = -Bq.ty, nby = Bq.tx;
        var bx = Bq.x + Bq.tx * ov, by = Bq.y + Bq.ty * ov;
        var mx = (A.x + bx) / 2, my = (A.y + by) / 2, nmx = nax + nbx, nmy = nay + nby, nl = Math.hypot(nmx, nmy) || 1;
        nmx /= nl; nmy /= nl;
        var rm = Math.max(0.5, (A.r + Bq.r) / 2), tmx = (A.tx + Bq.tx) / 2, tmy = (A.ty + Bq.ty) / 2, cz = (A.c + Bq.c) / 2;
        var ti = flowT((A.s + Bq.s) / 2);
        var grd = g.createLinearGradient(mx - nmx * rm, my - nmy * rm, mx + nmx * rm, my + nmy * rm);
        for (j = 0; j < NV; j++) grd.addColorStop(j / (NV - 1), shadeStr(ti, nmx, nmy, tmx, tmy, vs[j], cz));
        g.fillStyle = grd;
        g.beginPath();
        g.moveTo(A.x + nax * (A.rp == null ? A.r : A.rp), A.y + nay * (A.rp == null ? A.r : A.rp));
        g.lineTo(bx + nbx * (Bq.rp == null ? Bq.r : Bq.rp), by + nby * (Bq.rp == null ? Bq.r : Bq.rp));
        g.lineTo(bx - nbx * (Bq.rn == null ? Bq.r : Bq.rn), by - nby * (Bq.rn == null ? Bq.r : Bq.rn));
        g.lineTo(A.x - nax * (A.rn == null ? A.r : A.rn), A.y - nay * (A.rn == null ? A.r : A.rn));
        g.closePath();
        g.fill();
      }
      /* ---- contact shadows: an order map (arc length of the topmost tube per pixel) at low resolution. A pixel is in
         shade when a part of the tube that comes much later lies just towards the light. */
      if (p.shadow > 0) {
        var ms = Math.min(0.55, 520 / Math.max(w, h)), mw = Math.max(4, Math.ceil(w * ms)), mh = Math.max(4, Math.ceil(h * ms)), NM = mw * mh;
        var Z = new Float32Array(NM).fill(-1e9), x, y;
        var every = Math.max(1, Math.floor(rings.length / Math.max(1, L * ms / 1.2)));
        for (i = 0; i < rings.length; i += 1) {
          var rg = rings[i], rr = rg.r * ms * 0.97;
          if (rr < 0.3) continue;
          if (i % every && i !== rings.length - 1) continue;
          var cx = rg.x * ms, cy = rg.y * ms, xa = Math.max(0, Math.floor(cx - rr)), xb = Math.min(mw - 1, Math.ceil(cx + rr)), ya = Math.max(0, Math.floor(cy - rr)), yb = Math.min(mh - 1, Math.ceil(cy + rr)), r2 = rr * rr;
          for (y = ya; y <= yb; y++) { var dy = y + 0.5 - cy, row = y * mw; for (x = xa; x <= xb; x++) { var dx = x + 0.5 - cx; if (dx * dx + dy * dy <= r2) Z[row + x] = rg.s; } }
        }
        var Rm = G.R * ms, soft = p.soft / 100;
        var reach = Math.max(1, Math.round(Rm * (0.18 + 0.3 * soft))), off = Rm * (0.12 + 0.25 * soft), blurR = Math.max(1, Math.round(Rm * (0.08 + 0.42 * soft)));
        var D1 = maxLines(Z, mw, mh, reach, new Float32Array(NM)), D2 = maxLines(Z, mw, mh, reach + blurR + Math.ceil(off), new Float32Array(NM));
        var gapS = G.R * 2.6, rampS = G.R * 0.8, Mk = new Float32Array(NM), ox = Math.round(ldx * off), oy = Math.round(ldy * off), lift = p.lift / 100 * 0.55;
        for (y = 0; y < mh; y++) {
          var yy = clamp(y + oy, 0, mh - 1);
          for (x = 0; x < mw; x++) {
            var o = y * mw + x, z = Z[o], dz = D1[yy * mw + clamp(x + ox, 0, mw - 1)];
            if (z > -1e8) Mk[o] = smooth(gapS, gapS + rampS, dz - z);
            else Mk[o] = dz > -1e8 ? lift : 0;
          }
        }
        U.blurChannel(Mk, mw, mh, blurR, blurR, 3);
        var sc = U.canvas(mw, mh), sg = U.ctx2d(sc), sim = sg.createImageData(mw, mh), sd = sim.data;
        var shCol = darker(mix(U.rampAt(tab, 0), [60, 60, 90], 0.5), 0.55), str = p.shadow / 100 * 0.85;
        for (i = 0; i < NM; i++) { var zz = Z[i]; Mk[i] *= zz > -1e8 ? smooth(gapS * 0.6, gapS, D2[i] - zz) : 1; }
        U.blurChannel(Mk, mw, mh, 1, 1, 1);   /* soften the stair steps of the order map */
        for (i = 0; i < NM; i++) { sd[i * 4] = shCol[0]; sd[i * 4 + 1] = shCol[1]; sd[i * 4 + 2] = shCol[2]; sd[i * 4 + 3] = clamp(Mk[i] * str, 0, 1) * 255; }
        sg.putImageData(sim, 0, 0);
        g.globalCompositeOperation = 'multiply';
        hq(g); g.drawImage(sc, 0, 0, w, h);
        g.globalCompositeOperation = 'source-over';
      }
      grainFast(g, w, h, p.grain / 100 * 0.3, p.seed, Math.max(1, 1.4 * u));
    },
    q: { lumaStd: [10, 120], dominant: 0.84 },
    /* how the tube sits in the frame (hidden share, coverage, tightest bend over radius); used by check and the tests */
    stats: function (p) { return tubeStats(B.clean('tube', p)); },
    check: function (p) {
      var cs = p.colors.map(hex), lp = luma(cs[0]), far = 0;
      for (var i = 1; i < cs.length; i++) far = Math.max(far, Math.abs(luma(cs[i]) - lp));
      if (far < 45) return 'tube lost on the paper';
      var st = tubeStats(p);
      if (st.R * 2 < 45) return 'tube too thin';
      if (st.cover < 0.14) return 'tube too small in the frame';
      if (st.cover > 0.95) return 'tube fills the frame';
      if (st.hidden > 0.42) return 'tube buried in itself';
      if (st.kink < 0.32 || (st.kink < 0.45 && st.crowd > 0.95)) return 'tube kinks';
      return '';
    }
  });
})();

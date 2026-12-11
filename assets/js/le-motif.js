/* JustEdit motif patterns: icons and emoji arranged into a pattern (grid, brick, half-drop, diagonal, scatter,
   radial, wave, honeycomb, spiral). Draws a page background or the inside of a shape; also draws letter and number
   shapes ("glyph"). Loaded by LE.motifBoot (le-objects.js) the first time a document uses one. The data shape is
   LE.Scene.motifOf (docs/FORMAT-DESIGN.md "Motif patterns"); nothing here is stored. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  if (LE.motif) return;

  var PERIODIC = { grid: 1, brick: 1, halfdrop: 1, diagonal: 1, diamond: 1, scatter: 1, wave: 1, honeycomb: 1, poisson: 1, slant: 1, concentric: 1 };
  /* The arrangements the pattern maker offers: every one repeats seamlessly. radial and spiral (laid out once over the
     page, centred) stay readable for older patterns, and are not in this list. */
  var LAYOUTS = [
    ['grid', 'Grid'], ['halfdrop', 'Half-drop'], ['brick', 'Brick'], ['diamond', 'Diamond'], ['poisson', 'Scatter'], ['scatter', 'Random'],
    ['slant', 'Diagonal rows'], ['wave', 'Wave rows'], ['concentric', 'Concentric'], ['honeycomb', 'Honeycomb']
  ];
  var GLYPH_FONTS = [['"Plus Jakarta Sans", system-ui, sans-serif', 800], ['"Instrument Serif", Georgia, serif', 400]];
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + s.length.toString(36); }
  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gcd(a, b) { while (b) { var t = b; b = a % b; a = t; } return a; }
  function clean(spec) { return LE.Scene && LE.Scene.motifOf ? LE.Scene.motifOf(spec) : spec; }

  /* ---------- Motif pictures: each SVG decoded once; tinted copies made per colour and size ---------- */
  var PICS = {};
  var waiting = [];
  function sized(svg) {
    var m = /viewBox\s*=\s*["']\s*([-\d.]+)[\s,]+([-\d.]+)[\s,]+([-\d.]+)[\s,]+([-\d.]+)/i.exec(svg);
    var w = m ? num(m[3], 24) : 24, h = m ? num(m[4], 24) : 24;
    var k = 256 / Math.max(w, h, 1);
    var W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k));
    var open = /^\s*<svg\b[^>]*>/i.exec(svg);
    if (!open) return null;
    var tag = open[0].replace(/\s(width|height)\s*=\s*("[^"]*"|'[^']*')/gi, '');
    if (!/xmlns=/.test(tag)) tag = tag.replace(/^(\s*<svg)/i, '$1 xmlns="http://www.w3.org/2000/svg"');
    tag = tag.replace(/^(\s*<svg)/i, '$1 width="' + W + '" height="' + H + '"');
    return { markup: tag + svg.slice(open[0].length), w: W, h: H };
  }
  function pic(svg) {
    var key = hash(svg);
    var p = PICS[key];
    if (p) return p;
    var s = sized(svg);
    p = PICS[key] = { key: key, ready: false, failed: !s, w: s ? s.w : 1, h: s ? s.h : 1, img: null, sprites: {}, n: 0 };
    if (!s) return p;
    p.done = new Promise(function (resolve) {
      var img = new Image();
      var url = URL.createObjectURL(new Blob([s.markup], { type: 'image/svg+xml;charset=utf-8' }));
      img.onload = function () { URL.revokeObjectURL(url); p.img = img; p.ready = true; resolve(p); notify(); };
      img.onerror = function () { URL.revokeObjectURL(url); p.failed = true; resolve(p); notify(); };
      img.src = url;
    });
    return p;
  }
  var notifyT = 0;
  function notify() {
    clearTimeout(notifyT);
    notifyT = setTimeout(function () {
      var list = (LE.motifBoot && LE.motifBoot.scenes ? LE.motifBoot.scenes() : []).concat(waiting.splice(0));
      list.forEach(function (s) { if (s && !s._dead && s._mark) s._mark(); else if (typeof s === 'function') s(); });
    }, 16);
  }
  function picsOf(spec) { return spec.motifs.map(function (m) { return pic(m.svg); }); }
  function allReady(pics) { return pics.every(function (p) { return p.ready || p.failed; }); }
  /* What to draw for one motif in one colour at about px pixels: the SVG itself, or a tinted bitmap. */
  function sprite(p, m, color, tint, px) {
    if (!p.ready) return null;
    if (!(m.mono || tint)) return p.img;
    var b = Math.pow(2, Math.ceil(Math.log(clamp(px, 16, 1024)) / Math.LN2));
    var key = color + '|' + b;
    var hit = p.sprites[key];
    if (hit) return hit;
    if (++p.n > 48) { p.sprites = {}; p.n = 1; }
    var k = b / Math.max(p.w, p.h);
    var cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(p.w * k));
    cv.height = Math.max(1, Math.round(p.h * k));
    var x = cv.getContext('2d');
    x.drawImage(p.img, 0, 0, cv.width, cv.height);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color;
    x.fillRect(0, 0, cv.width, cv.height);
    return (p.sprites[key] = cv);
  }

  /* ---------- Where the motifs go ----------
     Periodic layouts return one repeating tile (pw × ph) whose items wrap at its edges, so the fill is seamless;
     radial and spiral are laid out over the whole area, centred. Sizes are in the area's own units. */
  function block(spec) {
    var n = spec.motifs.length, m = spec.colors.length;
    var l = n / gcd(n, m) * m;
    var B = l > 12 ? 12 : l;
    while (B < 4) B *= 2;
    if (spec.layout === 'wave' && B < 6) B = B * Math.ceil(6 / B);
    if ((spec.layout === 'brick' || spec.layout === 'halfdrop' || spec.layout === 'honeycomb') && B % 2) B *= 2;
    if (spec.layout === 'diagonal') B *= 2;   /* every other cell: B / 2 motifs a row, still a whole number of cycles */
    return B;
  }
  function plan(spec, W, H) {
    var S = Math.max(1, spec.size * Math.min(W, H));
    var cell = S * (1 + spec.spacing);
    var r = rng(spec.seed * 7919 + 17);
    var nM = spec.motifs.length, nC = spec.colors.length;
    var items = [];
    function put(x, y, i, row, col, rot) {
      var a = r(), b = r(), c = r(), d = r();
      var mi, ci;
      if (spec.cycle === 'random') { mi = Math.floor(c * nM) % nM; ci = Math.floor(d * nC) % nC; }
      else {
        mi = (row + col) % nM;
        ci = nC === 2 ? (nM === 2 ? row % 2 : (row + col) % 2) : (row * 2 + col) % nC;
      }
      var sc = 1 + (a * 2 - 1) * spec.jitter.scale;
      items.push({ x: x, y: y, s: S * Math.max(0.15, sc), rot: (spec.rotation + (rot || 0) + (b * 2 - 1) * spec.jitter.rotate) * Math.PI / 180, mi: mi, ci: ci, i: i, flip: !!spec.flip && (row + col) % 2 === 1 });
    }
    var L = spec.layout, B = block(spec), rr, cc, i = 0;
    if (L === 'diamond') L = 'diagonal';
    if (L === 'poisson') return poisson(spec, S, cell, r, put, items);
    if (L === 'concentric') return concentric(spec, S, cell, put, items);
    if (L === 'slant') B = Math.min(12, Math.ceil(B / 3) * 3);
    if (PERIODIC[L]) {
      var pw = B * cell, ph = B * cell;
      if (L === 'honeycomb') ph = B * cell * 0.8660254;
      if (L === 'diagonal') { pw = B * cell * 0.7071068; ph = pw; }
      for (rr = 0; rr < B; rr++) {
        for (cc = 0; cc < B; cc++, i++) {
          if (L === 'grid') put((cc + 0.5) * cell, (rr + 0.5) * cell, i, rr, cc);
          else if (L === 'slant') put((cc + 0.5 + (rr % 3) / 3) * cell, (rr + 0.5) * cell, i, rr, cc);
          else if (L === 'brick') put((cc + 0.5 + (rr % 2) * 0.5) * cell, (rr + 0.5) * cell, i, rr, cc);
          else if (L === 'halfdrop') put((cc + 0.5) * cell, (rr + 0.5 + (cc % 2) * 0.5) * cell, i, rr, cc);
          else if (L === 'honeycomb') put((cc + 0.5 + (rr % 2) * 0.5) * cell, (rr + 0.5) * cell * 0.8660254, i, rr, cc);
          else if (L === 'diagonal') { var g = cell * 0.7071068; if ((rr + cc) % 2 === 0) put((cc + 0.5) * g, (rr + 0.5) * g, i, rr, cc >> 1); }
          else if (L === 'wave') {
            var x = (cc + 0.5) * cell, amp = cell * 0.32, k = Math.PI * 2 / pw;
            put(x, (rr + 0.5) * cell + amp * Math.sin(x * k), i, rr, cc, Math.atan(amp * k * Math.cos(x * k)) * 180 / Math.PI);
          } else if (L === 'scatter') {
            var jx = r(), jy = r();
            put((cc + 0.5 + (jx - 0.5) * 0.82) * cell, (rr + 0.5 + (jy - 0.5) * 0.82) * cell, i, rr, cc);
          }
        }
      }
      return { tile: true, pw: pw, ph: ph, S: S, items: items };
    }
    var cx = W / 2, cy = H / 2, reach = Math.hypot(W, H) / 2 + S;
    if (L === 'radial') {
      put(cx, cy, i++, 0, 0);
      for (var ring = 1; ring * cell < reach && items.length < 6000; ring++) {
        var count = Math.max(6, Math.round(Math.PI * 2 * ring));
        for (var q = 0; q < count; q++) {
          var t = q / count * Math.PI * 2 + (ring % 2) * Math.PI / count;
          put(cx + Math.cos(t) * ring * cell, cy + Math.sin(t) * ring * cell, i++, ring, q, t * 180 / Math.PI + 90);
        }
      }
    } else {
      var c0 = cell * 0.52;
      for (var n = 0; items.length < 6000; n++) {
        var rad = c0 * Math.sqrt(n + 0.5);
        if (rad > reach) break;
        var th = n * 2.399963;
        put(cx + Math.cos(th) * rad, cy + Math.sin(th) * rad, n, n, 0, th * 180 / Math.PI + 90);
      }
    }
    return { tile: false, S: S, items: items.filter(function (it) { return it.x > -S && it.y > -S && it.x < W + S && it.y < H + S; }) };
  }

  /* Poisson-disc on a torus: random places no two motifs overlap, and the tile wraps at every edge. Dart throwing with a
     seeded generator, so the same seed gives the same tile. */
  function poisson(spec, S, cell, r, put, items) {
    var nM = spec.motifs.length;
    var T = cell * (nM > 8 ? 9 : 8);
    var jit = spec.jitter.scale;
    var gap = Math.max(0, spec.spacing) * S * 0.5;
    var pts = [], fails = 0, guard = 0;
    var cs = cell, gn = Math.max(1, Math.floor(T / cs)), grid = {};
    function key(a, b) { return ((a % gn) + gn) % gn + ',' + (((b % gn) + gn) % gn); }
    while (fails < 260 && guard++ < 6000) {
      var x = r() * T, y = r() * T, sc = 1 + (r() * 2 - 1) * jit, rad = S * Math.max(0.15, sc) * 0.5, ok = true;
      var gx = Math.floor(x / cs), gy = Math.floor(y / cs);
      for (var dx = -2; dx <= 2 && ok; dx++) for (var dy = -2; dy <= 2 && ok; dy++) {
        var list = grid[key(gx + dx, gy + dy)];
        if (!list) continue;
        for (var q = 0; q < list.length; q++) {
          var o = pts[list[q]];
          var ddx = Math.abs(x - o.x), ddy = Math.abs(y - o.y);
          if (ddx > T / 2) ddx = T - ddx;
          if (ddy > T / 2) ddy = T - ddy;
          if (Math.hypot(ddx, ddy) < (rad + o.r) * 1.04 + gap) { ok = false; break; }
        }
      }
      if (!ok) { fails++; continue; }
      fails = 0;
      pts.push({ x: x, y: y, r: rad });
      var k = key(gx, gy);
      (grid[k] = grid[k] || []).push(pts.length - 1);
    }
    pts.sort(function (a, b) { return a.y - b.y || a.x - b.x; });
    pts.forEach(function (p, n) { put(p.x, p.y, n, n, 0); });
    /* The motif's own random size would be drawn again: use the size the place was found for. */
    items.forEach(function (it, n) { it.s = pts[n].r * 2; });
    return { tile: true, pw: T, ph: T, S: S, items: items };
  }
  /* One rosette per tile: a centre motif, rings around it, and the corner (wrapped, so also the four edges' middles). */
  function concentric(spec, S, cell, put, items) {
    /* A centre motif and rings around it; the outer ring reaches the tile's edges (those motifs are shared with the neighbouring
       rosette, so they are made once), and one motif sits at the corner between four rosettes. */
    var R = 4, T = 2 * R * cell, c = T / 2, n = 0, eps = 1e-6;
    put(c, c, n++, 0, 0);
    for (var ring = 1; ring <= R; ring++) {
      var count = Math.max(6, Math.round(Math.PI * 2 * ring * 0.96));
      for (var q = 0; q < count; q++) {
        var t = q / count * Math.PI * 2 + (ring % 2) * Math.PI / count;
        var px = c + Math.cos(t) * ring * cell, py = c + Math.sin(t) * ring * cell;
        if (px > T - eps || py > T - eps) continue;
        put(px, py, n++, ring, q, t * 180 / Math.PI + 90);
      }
    }
    put(0, 0, n++, R + 1, 0);
    return { tile: true, pw: T, ph: T, S: S, items: items };
  }

  function drawItems(x, spec, pl, pics, res, wrap) {
    var reach = pl.S * 0.75;
    pl.items.forEach(function (it) {
      var m = spec.motifs[it.mi], p = pics[it.mi];
      var img = sprite(p, m, spec.colors[it.ci], spec.tint, it.s * res);
      if (!img) return;
      var a = p.w / Math.max(p.w, p.h), b = p.h / Math.max(p.w, p.h);
      var dw = it.s * a, dh = it.s * b, half = reach * Math.max(1, it.s / pl.S);
      var offs = [[0, 0]];
      if (wrap) {
        offs = [];
        for (var ox = -1; ox <= 1; ox++) for (var oy = -1; oy <= 1; oy++) {
          var px = it.x + ox * pl.pw, py = it.y + oy * pl.ph;
          if (px + half > 0 && px - half < pl.pw && py + half > 0 && py - half < pl.ph) offs.push([ox * pl.pw, oy * pl.ph]);
        }
      }
      offs.forEach(function (o) {
        x.save();
        x.translate(it.x + o[0], it.y + o[1]);
        if (it.rot) x.rotate(it.rot);
        if (it.flip) x.scale(-1, 1);
        x.drawImage(img, -dw / 2, -dh / 2, dw, dh);
        x.restore();
      });
    });
  }

  /* ---------- Painting, with a small cache of tiles (preview) ---------- */
  var CACHE = [];
  function cacheGet(key) {
    for (var i = 0; i < CACHE.length; i++) if (CACHE[i].key === key) { var hit = CACHE.splice(i, 1)[0]; CACHE.unshift(hit); return hit; }
    return null;
  }
  function cachePut(e) {
    CACHE.unshift(e);
    while (CACHE.length > 18) { var old = CACHE.pop(); if (old.canvas) { old.canvas.width = 1; old.canvas.height = 1; } }
  }
  function ctxScale(ctx) { try { var m = ctx.getTransform(); return Math.hypot(m.a, m.b) || 1; } catch (e) { return 1; } }
  function specKey(spec) {
    return JSON.stringify([spec.layout, spec.size, spec.spacing, spec.rotation, spec.jitter, spec.seed, spec.colors, spec.cycle, spec.tint, spec.flip, spec.motifs.map(function (m) { return hash(m.svg) + (m.mono ? 1 : 0); })]);
  }
  function makeTile(spec, pl, pics, res) {
    var k = res;
    var big = Math.max(pl.pw, pl.ph) * k;
    if (big > 4096) k = 4096 / Math.max(pl.pw, pl.ph);
    var cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(pl.pw * k));
    cv.height = Math.max(1, Math.round(pl.ph * k));
    var x = cv.getContext('2d');
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = 'high';
    x.scale(cv.width / pl.pw, cv.height / pl.ph);
    drawItems(x, spec, pl, pics, k, true);
    return cv;
  }
  function fillTile(ctx, cv, pl, W, H) {
    var ox = ((W / 2 - pl.pw / 2) % pl.pw) - pl.pw, oy = ((H / 2 - pl.ph / 2) % pl.ph) - pl.ph;
    var pat = ctx.createPattern(cv, 'repeat');
    if (pat && typeof pat.setTransform === 'function' && typeof DOMMatrix === 'function') {
      pat.setTransform(new DOMMatrix([pl.pw / cv.width, 0, 0, pl.ph / cv.height, ox, oy]));
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, W, H);
      return;
    }
    for (var y = oy; y < H; y += pl.ph) for (var x = ox; x < W; x += pl.pw) ctx.drawImage(cv, x, y, pl.pw, pl.ph);
  }
  /* The ground: a colour, or a soft two-colour gradient (bg to bg2 at bgAngle degrees). */
  function bgFill(ctx, spec, W, H) {
    if (!spec.bg2) return spec.bg;
    var a = (num(spec.bgAngle, 135) - 90) * Math.PI / 180, cx = W / 2, cy = H / 2, r = Math.abs(Math.cos(a)) * W / 2 + Math.abs(Math.sin(a)) * H / 2;
    var g = ctx.createLinearGradient(cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    g.addColorStop(0, spec.bg); g.addColorStop(1, spec.bg2);
    return g;
  }
  /* paint(ctx, spec, w, h, { scene, export, noBg }): true when every motif was drawn. */
  function paint(ctx, spec, W, H, o) {
    o = o || {};
    if (!spec || !spec.motifs || !spec.motifs.length || !(W > 0) || !(H > 0)) return false;
    if (!o.noBg && spec.bg) { ctx.fillStyle = bgFill(ctx, spec, W, H); ctx.fillRect(0, 0, W, H); }
    var pics = picsOf(spec);
    var ready = allReady(pics);
    if (!ready && o.scene && waiting.indexOf(o.scene) < 0 && !(LE.motifBoot && LE.motifBoot.scenes && LE.motifBoot.scenes().indexOf(o.scene) >= 0)) waiting.push(o.scene);
    if (!ready && !o.partial) return false;
    var res = ctxScale(ctx);
    var bucket = o.export ? res : Math.pow(2, Math.round(Math.log(Math.max(res, 0.05)) / Math.LN2 * 2) / 2);
    var pl = plan(spec, W, H);
    ctx.save();
    ctx.globalAlpha *= spec.opacity;
    /* Padding keeps the pattern off the edges of the area (a clear margin all round). */
    if (spec.pad > 0) { var pd = spec.pad * Math.min(W, H); ctx.beginPath(); ctx.rect(pd, pd, Math.max(0, W - 2 * pd), Math.max(0, H - 2 * pd)); ctx.clip(); }
    if (pl.tile) {
      var key = specKey(spec) + '|' + Math.round(pl.pw * 100) + '|' + Math.round(pl.ph * 100) + '|' + bucket;
      var hit = !o.export && cacheGet(key);
      var cv = hit ? hit.canvas : makeTile(spec, pl, pics, bucket);
      if (!hit && !o.export && ready) cachePut({ key: key, canvas: cv });
      fillTile(ctx, cv, pl, W, H);
      if (o.export || !ready) { cv.width = 1; cv.height = 1; }
    } else if (o.export) {
      drawItems(ctx, spec, pl, pics, res, false);
    } else {
      var akey = specKey(spec) + '|' + Math.round(W) + 'x' + Math.round(H) + '|' + bucket;
      var ah = cacheGet(akey);
      if (!ah) {
        var k = Math.min(bucket, 3072 / Math.max(W, H));
        var c2 = document.createElement('canvas');
        c2.width = Math.max(1, Math.round(W * k)); c2.height = Math.max(1, Math.round(H * k));
        var x2 = c2.getContext('2d');
        x2.scale(c2.width / W, c2.height / H);
        drawItems(x2, spec, pl, pics, k, false);
        ah = { key: akey, canvas: c2 };
        if (ready) cachePut(ah);
      }
      ctx.drawImage(ah.canvas, 0, 0, W, H);
    }
    ctx.restore();
    return ready;
  }

  /* ---------- Letter and number shapes ---------- */
  function glyphText(layer) {
    var p = layer.params || {};
    var cp = Math.round(num(p.char, 65));
    if (!(cp >= 33 && cp <= 0x2FFFF)) cp = 65;
    var s = String.fromCodePoint ? String.fromCodePoint(cp) : String.fromCharCode(cp);
    var f = GLYPH_FONTS[clamp(Math.round(num(p.font, 0)), 0, GLYPH_FONTS.length - 1)];
    return { text: s, family: f[0], weight: f[1] };
  }
  var measureCv = null;
  function glyphBox(g) {
    measureCv = measureCv || document.createElement('canvas');
    var x = measureCv.getContext('2d');
    x.font = g.weight + ' 200px ' + g.family;
    var m = x.measureText(g.text);
    var l = num(m.actualBoundingBoxLeft, 0), r = num(m.actualBoundingBoxRight, m.width), a = num(m.actualBoundingBoxAscent, 150), d = num(m.actualBoundingBoxDescent, 0);
    return { w: Math.max(1, l + r), h: Math.max(1, a + d), l: l, a: a };
  }
  function glyphDraw(x, g, w, h) {
    var b = glyphBox(g);
    var k = Math.min(w / b.w, h / b.h) * 200;
    x.font = g.weight + ' ' + k + 'px ' + g.family;
    x.textBaseline = 'alphabetic';
    x.textAlign = 'left';
    var s = k / 200;
    return { x: (w - b.w * s) / 2 + b.l * s, y: (h - b.h * s) / 2 + b.a * s };
  }
  function glyph(ctx, layer, fillStyle, o) {
    o = o || {};
    var g = glyphText(layer);
    var w = layer.w, h = layer.h;
    var pat = layer.fill && layer.fill.type === 'pattern' ? layer.fill.pattern : null;
    var at;
    if (pat) {
      var res = Math.min(ctxScale(ctx), 4096 / Math.max(w, h));
      var cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(w * res)); cv.height = Math.max(1, Math.round(h * res));
      var x = cv.getContext('2d');
      x.scale(cv.width / w, cv.height / h);
      paint(x, pat, w, h, { scene: o.scene, export: o.export });
      at = glyphDraw(x, g, w, h);
      x.globalCompositeOperation = 'destination-in';   /* keep the pattern only inside the letter */
      x.fillStyle = '#000';
      x.fillText(g.text, at.x, at.y);
      ctx.drawImage(cv, 0, 0, w, h);
      cv.width = 1; cv.height = 1;
    } else if (fillStyle && !(layer.fill && layer.fill.type === 'none')) {
      at = glyphDraw(ctx, g, w, h);
      ctx.fillStyle = fillStyle;
      ctx.fillText(g.text, at.x, at.y);
    }
    var st = layer.stroke;
    if (st && st.width > 0) {
      at = glyphDraw(ctx, g, w, h);
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = st.width;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = st.color || '#17131F';
      ctx.strokeText(g.text, at.x, at.y);
    }
    if (o.scene && document.fonts && !fontAsked[g.family + g.weight]) {
      fontAsked[g.family + g.weight] = 1;
      var sc = o.scene;
      document.fonts.load(g.weight + ' 100px ' + g.family).then(function () { if (!sc._dead) sc._mark(); }, function () {});
    }
  }
  var fontAsked = {};

  /* Export: every picture decoded and the glyph fonts loaded before the frame is drawn. */
  function prepare(list, doc) {
    var jobs = [];
    list.forEach(function (spec) { if (spec && spec.motifs) picsOf(spec).forEach(function (p) { if (p.done) jobs.push(p.done); }); });
    ((doc && doc.layers) || []).forEach(function (l) {
      if (l && l.type === 'shape' && l.shape === 'glyph' && document.fonts) { var g = glyphText(l); jobs.push(document.fonts.load(g.weight + ' 100px ' + g.family).catch(function () {})); }
    });
    return Promise.all(jobs);
  }
  /* A finished picture of a pattern (thumbnails, previews): resolves once every motif is drawn. */
  /* Gallery pictures are drawn one to a task, so a shelf of them never holds the page up. */
  var turns = Promise.resolve();
  function turn() { return (turns = turns.then(function () { return new Promise(function (res) { setTimeout(res, 0); }); })); }
  function preview(spec, w, h, o) {
    spec = clean(spec);
    if (!spec) return Promise.resolve(null);
    var pics = picsOf(spec);
    return Promise.all(pics.map(function (p) { return p.done || p; })).then(turn).then(function () {
      var cv = (o && o.canvas) || document.createElement('canvas');
      var dpr = (o && o.dpr) || 1;
      cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(h * dpr));
      var x = cv.getContext('2d');
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      var W = (o && o.areaW) || w, H = (o && o.areaH) || h;
      if (W !== w || H !== h) { var k = Math.max(w / W, h / H); x.translate((w - W * k) / 2, (h - H * k) / 2); x.scale(k, k); }
      /* Drawn as an export is: nothing of a tile in a gallery is kept (34 of them held 150 canvases and 69 MB on an iPhone). */
      paint(x, spec, W, H, { export: true });
      pics.forEach(function (p) { Object.keys(p.sprites).forEach(function (k) { p.sprites[k].width = p.sprites[k].height = 0; }); p.sprites = {}; p.n = 0; });
      return cv;
    });
  }

  /* ---------- One repeating tile, as a picture or as SVG (for "Export the tile") ----------
     The tile is laid out for a 1080 square page, so the same spec always gives the same tile; sizes are scaled to `size`
     pixels on the longer side. A gradient ground is not part of a tile (it would not repeat): the first colour is used. */
  function tileOf(spec, o) {
    spec = clean(spec);
    if (!spec) return null;
    var ref = (o && o.ref) || 1080;
    var pl = plan(spec, ref, ref);
    return pl.tile ? { spec: spec, pl: pl } : null;
  }
  function tileCanvas(spec, o) {
    o = o || {};
    var t = tileOf(spec, o);
    if (!t) return Promise.resolve(null);
    var pics = picsOf(t.spec);
    return Promise.all(pics.map(function (p) { return p.done || p; })).then(function () {
      var size = clamp(num(o.size, 1024), 64, 4096), pl = t.pl, k = size / Math.max(pl.pw, pl.ph);
      var cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(pl.pw * k)); cv.height = Math.max(1, Math.round(pl.ph * k));
      var x = cv.getContext('2d');
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
      x.scale(cv.width / pl.pw, cv.height / pl.ph);
      if (o.bg !== false && t.spec.bg) { x.fillStyle = t.spec.bg; x.fillRect(0, 0, pl.pw, pl.ph); }
      x.globalAlpha = t.spec.opacity;
      drawItems(x, t.spec, pl, pics, k, true);
      return cv;
    });
  }
  function svgParts(svg) {
    var m = /^\s*<svg\b([^>]*)>/i.exec(svg);
    if (!m) return null;
    var vb = /viewBox\s*=\s*["']([^"']+)["']/i.exec(m[1]);
    var attrs = '', re = /\s([\w:-]+)\s*=\s*("[^"]*"|'[^']*')/g, a;
    while ((a = re.exec(m[1]))) if (!/^(xmlns|xmlns:\w+|width|height|viewBox|id|class|x|y|preserveAspectRatio|version)$/i.test(a[1])) attrs += ' ' + a[1] + '=' + a[2];
    var end = svg.lastIndexOf('</svg>');
    return { vb: vb ? vb[1].trim().split(/[\s,]+/).map(Number) : [0, 0, 24, 24], attrs: attrs, inner: svg.slice(m[0].length, end < 0 ? svg.length : end) };
  }
  function f2(v) { return String(Math.round(v * 100) / 100); }
  function tileSvg(spec, o) {
    o = o || {};
    var t = tileOf(spec, o);
    if (!t) return '';
    var sp = t.spec, pl = t.pl, defs = '', body = '', used = {};
    var tintFilters = {};
    sp.motifs.forEach(function (m, i) {
      var pt = svgParts(m.svg);
      if (!pt) return;
      var pre = 'm' + i + '-';
      var inner = pt.inner.replace(/\bid="([^"]+)"/g, 'id="' + pre + '$1"').replace(/url\(\s*#([^)\s]+)\s*\)/g, 'url(#' + pre + '$1)').replace(/((?:xlink:)?href)="#([^"]+)"/g, '$1="#' + pre + '$2"');
      used[i] = { w: pt.vb[2] || 24, h: pt.vb[3] || 24 };
      defs += '<symbol id="m' + i + '" viewBox="' + pt.vb.join(' ') + '" overflow="visible"' + pt.attrs + '>' + inner + '</symbol>';
    });
    var op = sp.opacity < 1 ? ' opacity="' + f2(sp.opacity) + '"' : '';
    pl.items.forEach(function (it) {
      var u = used[it.mi], m = sp.motifs[it.mi];
      if (!u) return;
      var col = sp.colors[it.ci] || sp.colors[0];
      var k = Math.max(u.w, u.h);
      var dw = it.s * u.w / k, dh = it.s * u.h / k, half = pl.S * 0.75 * Math.max(1, it.s / pl.S);
      var paint = '';
      if (m.mono) paint = ' color="' + col + '"';
      else if (sp.tint) { tintFilters[it.ci] = col; paint = ' filter="url(#tint' + it.ci + ')"'; }
      for (var ox = -1; ox <= 1; ox++) for (var oy = -1; oy <= 1; oy++) {
        var px = it.x + ox * pl.pw, py = it.y + oy * pl.ph;
        if (!(px + half > 0 && px - half < pl.pw && py + half > 0 && py - half < pl.ph)) continue;
        var tr = 'translate(' + f2(px) + ' ' + f2(py) + ')' + (it.rot ? ' rotate(' + f2(it.rot * 180 / Math.PI) + ')' : '') + (it.flip ? ' scale(-1 1)' : '');
        body += '<use href="#m' + it.mi + '" xlink:href="#m' + it.mi + '" x="' + f2(-dw / 2) + '" y="' + f2(-dh / 2) + '" width="' + f2(dw) + '" height="' + f2(dh) + '" transform="' + tr + '"' + paint + '/>';
      }
    });
    Object.keys(tintFilters).forEach(function (ci) {
      defs += '<filter id="tint' + ci + '" color-interpolation-filters="sRGB"><feFlood flood-color="' + tintFilters[ci] + '" result="f"/><feComposite in="f" in2="SourceAlpha" operator="in"/></filter>';
    });
    var W = f2(pl.pw), H = f2(pl.ph);
    var px = o.size ? ' width="' + Math.round(o.size * pl.pw / Math.max(pl.pw, pl.ph)) + '" height="' + Math.round(o.size * pl.ph / Math.max(pl.pw, pl.ph)) + '"' : '';
    return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ' + W + ' ' + H + '"' + px + '>' +
      '<defs>' + defs + '</defs>' + (o.bg !== false && sp.bg && !/^rgba\(0,\s*0,\s*0,\s*0\)$/.test(sp.bg) ? '<rect width="' + W + '" height="' + H + '" fill="' + sp.bg + '"/>' : '') +
      '<g' + op + '>' + body + '</g></svg>';
  }

  LE.motif = {
    layouts: LAYOUTS, clean: clean, paint: paint, plan: plan, tileCanvas: tileCanvas, tileSvg: tileSvg, tileOf: tileOf, prepare: prepare, preview: preview, glyph: glyph,
    glyphFonts: GLYPH_FONTS.map(function (f) { return f[0].split(',')[0].replace(/"/g, ''); }),
    ready: function (spec) { spec = clean(spec); return spec ? Promise.all(picsOf(spec).map(function (p) { return p.done || p; })) : Promise.resolve(); },
    drop: function () { CACHE.splice(0).forEach(function (e) { if (e.canvas) { e.canvas.width = 1; e.canvas.height = 1; } }); }
  };
})();

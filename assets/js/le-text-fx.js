/* JustEdit: poster type effects for text layers (layer.tfx), drawn for le-objects.js once loaded. It loads on the first
   draw of a text layer that has one and before any export of one (le-objects.js `part('le-text-fx.js')`).

   layer.tfx (cleaned by LE.Scene.tfxOf, docs/FORMAT-DESIGN.md "Poster type"):
     stack   true: every line is sized to fill the box width (a stacked, fit-to-width headline)
     ring    true: the words all the way round a circle in the middle of the box (badge text), evenly spaced
     warp    { kind: flag | wave | arch | valley | bulge | rise, amount -1..1, waves 0.5..6, phase 0..360 }
     skew    -40..40 degrees, horizontal lean
     rough   { amount 0..1, size 0.2..4, seed }: a worn, printed texture eaten out of the letters
     repeat  { sep, rows 1..12, gap 0..2, offset 0..1 }: the first line repeated with a separator across the box (a marquee band)
     echo    { count 1..10, dx, dy (in ems), color, outline, fade }: stepped copies behind the text

   The text is drawn once into an offscreen canvas at the device scale (stack / repeat / echo / rough), bent by column
   slices (warp) and placed with the skew. The result is cached per layer until something that changes it changes.
   The text stays live: editing the words, font or colour redraws it. Our own code, no third-party parts. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.paintTextFx) return;

  var MAX_SIDE = 8192, MAX_AREA = 40e6;

  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function canvas(w, h) {
    var c = typeof OffscreenCanvas === 'function' && !global.document ? new OffscreenCanvas(w, h) : global.document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  function measure(ctx, text, spacing) {
    if (!text) return 0;
    if (!spacing) return ctx.measureText(text).width;
    var w = 0;
    for (var i = 0; i < text.length; i++) w += ctx.measureText(text.charAt(i)).width + spacing;
    return Math.max(0, w - spacing);
  }
  function wrap(ctx, text, maxW, spacing) {
    var out = [];
    String(text).split('\n').forEach(function (para) {
      var words = para.split(/\s+/).filter(Boolean), line = '';
      if (!words.length) { out.push(''); return; }
      words.forEach(function (w) {
        var next = line ? line + ' ' + w : w;
        if (line && measure(ctx, next, spacing) > maxW) { out.push(line); line = w; } else line = next;
      });
      out.push(line);
    });
    return out;
  }
  function drawLine(ctx, line, x, y, spacing, fill, stroke, outlineOnly) {
    ctx.textAlign = 'left';
    function glyph(ch, gx) {
      if (stroke && stroke.width) {
        ctx.lineWidth = stroke.width;
        ctx.strokeStyle = stroke.color || '#17131F';
        ctx.lineJoin = 'round';
        ctx.strokeText(ch, gx, y);
      }
      if (fill && !outlineOnly) { ctx.fillStyle = fill; ctx.fillText(ch, gx, y); }
    }
    if (!spacing) { glyph(line, x); return; }
    var cx = x;
    for (var i = 0; i < line.length; i++) { glyph(line.charAt(i), cx); cx += ctx.measureText(line.charAt(i)).width + spacing; }
  }
  function alignX(align, box, tw) { return align === 'center' ? (box - tw) / 2 : align === 'right' ? box - tw : 0; }

  /* Lines to draw, in box units: [{ text, x, y (middle), size, width }]. */
  function layout(ctx, layer, text, spacing, fontCss, fx) {
    var size = layer.size || 32, lh = layer.lineHeight || 1.2, W = Math.max(1, layer.w), H = Math.max(1, layer.h);
    var style = (layer.italic ? 'italic ' : 'normal ') + (layer.weight || 400) + ' ';
    var setSize = function (s) { ctx.font = style + s + 'px ' + fontCss; };
    setSize(size);
    var out = [];
    if (fx.repeat) {
      var r = fx.repeat, base = text.replace(/\s*\n\s*/g, ' ').trim() || ' ';
      var unit = base + (r.sep || '  ');
      var uw = Math.max(1, measure(ctx, unit, spacing) + spacing);
      var n = Math.min(400, Math.ceil(W / uw) + 2);
      var rowH = size * lh * (1 + (r.gap || 0));
      for (var row = 0; row < r.rows; row++) {
        var shift = ((r.offset || 0) * (row % 2 ? 1 : 0) + (r.shift || 0)) * uw;
        var s = '';
        for (var i = 0; i < n; i++) s += unit;
        out.push({ text: s, x: -shift - uw * 0.25, y: row * rowH + size * lh / 2, size: size });
      }
      return out;
    }
    if (fx.stack) {
      var lines = text.split('\n').map(function (t) { return t.trim(); }).filter(function (t, i, a) { return t || a.length === 1; });
      var y = 0;
      lines.forEach(function (t) {
        var w0 = Math.max(1, measure(ctx, t, spacing));
        var s = size * W / w0;
        out.push({ text: t, size: s, k: W / w0, h: s * lh * 0.86 });
      });
      var total = out.reduce(function (a, l) { return a + l.h; }, 0);
      var fit = total > H ? H / total : 1;
      y = total * fit < H ? (H - total * fit) / 2 : 0;   /* a box taller than the lines: the block sits in its middle */
      out.forEach(function (l) {
        l.size *= fit; l.h *= fit;
        setSize(l.size);
        var tw = measure(ctx, l.text, spacing * l.k * fit);
        l.spacing = spacing * l.k * fit;
        l.x = alignX(layer.align, W, tw);
        l.y = y + l.h / 2;
        y += l.h;
      });
      setSize(size);
      return out;
    }
    wrap(ctx, text, W, spacing).forEach(function (t, i) {
      out.push({ text: t, x: alignX(layer.align, W, measure(ctx, t, spacing)), y: i * size * lh + size * lh / 2, size: size });
    });
    return out;
  }

  /* Ring: the words all the way round a circle in the middle of the box (badges, stamps), spaced evenly to close the
     ring; a text too long for it is made smaller. Starts at the top and runs clockwise. */
  function ring(x, layer, text, spacing, style, fontCss, dx, dy, f, stroke, outlineOnly) {
    var t = text.replace(/\s*\n\s*/g, ' ').trim();
    if (!t) return;
    var size = layer.size || 32;
    x.font = style + size + 'px ' + fontCss;
    var R = Math.max(4, Math.min(layer.w, layer.h) / 2 - size * 0.55);
    var C = Math.PI * 2 * R;
    var ws = [], tw = 0, i;
    for (i = 0; i < t.length; i++) { ws.push(x.measureText(t.charAt(i)).width); tw += ws[i]; }
    var k = tw + spacing * t.length > C * 0.98 ? C * 0.98 / (tw + spacing * t.length) : 1;
    if (k < 1) { size *= k; x.font = style + size + 'px ' + fontCss; R = Math.max(4, Math.min(layer.w, layer.h) / 2 - size * 0.55); C = Math.PI * 2 * R; ws = ws.map(function (w) { return w * k; }); tw *= k; }
    var gap = (C - tw) / t.length;
    var cx = layer.w / 2 + dx, cy = layer.h / 2 + dy, a = -Math.PI / 2;
    x.textAlign = 'center';
    for (i = 0; i < t.length; i++) {
      var step = ws[i] + gap, mid = a + (ws[i] / 2) / R;
      x.save();
      x.translate(cx + Math.cos(mid) * R, cy + Math.sin(mid) * R);
      x.rotate(mid + Math.PI / 2);
      if (stroke && stroke.width) { x.lineWidth = stroke.width; x.strokeStyle = stroke.color || '#17131F'; x.lineJoin = 'round'; x.strokeText(t.charAt(i), 0, 0); }
      if (f && !outlineOnly) { x.fillStyle = f; x.fillText(t.charAt(i), 0, 0); }
      x.restore();
      a += step / R;
    }
  }

  /* Worn print: speckles and soft blotches cut out of the letters (seeded, so it never flickers). */
  function noiseLayer(tx, w, h, cell, rand, alpha) {
    var gw = Math.max(2, Math.ceil(w / cell) + 1), gh = Math.max(2, Math.ceil(h / cell) + 1);
    var g = canvas(gw, gh), gx = g.getContext('2d');
    var img = gx.createImageData(gw, gh), d = img.data;
    for (var i = 0; i < gw * gh; i++) { var v = Math.round(rand() * 255); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
    gx.putImageData(img, 0, 0);
    tx.globalAlpha = alpha;
    tx.imageSmoothingEnabled = true;
    tx.drawImage(g, 0, 0, gw * cell, gh * cell);   /* bilinear: soft value noise */
  }
  function roughen(cv, k, fx, size) {
    var r = fx.rough, W = cv.width, H = cv.height;
    if (W * H > 24e6) return;
    var rand = rng(r.seed || 7);
    var t = canvas(W, H), tx = t.getContext('2d');
    var base = Math.max(2, size * k * 0.09 * r.size);
    noiseLayer(tx, W, H, base, rand, 1);              /* blotches */
    noiseLayer(tx, W, H, base / 3.2, rand, 0.45);     /* grain on top */
    noiseLayer(tx, W, H, Math.max(1, base / 9), rand, 0.3);
    var img = tx.getImageData(0, 0, W, H), d = img.data;
    var thr = 255 * (0.78 - r.amount * 0.3);          /* more amount, more worn */
    for (var i = 0; i < d.length; i += 4) {
      var v = d[i];
      d[i + 3] = v > thr ? Math.min(255, (v - thr) * 24) : 0;
    }
    tx.putImageData(img, 0, 0);
    var x = cv.getContext('2d');
    x.save();
    x.globalCompositeOperation = 'destination-out';
    x.drawImage(t, 0, 0);
    x.restore();
  }

  /* Column slices: a vertical offset (and for bulge a vertical scale) per column. */
  function warpOf(fx) {
    var w = fx.warp, a = w.amount, n = w.waves || 1.5, ph = (w.phase || 0) * Math.PI / 180;
    return function (u) {   /* u 0..1 → { dy (in sizes), sy } */
      var c = 2 * u - 1;
      switch (w.kind) {
        case 'flag': return { dy: a * 0.32 * Math.sin(Math.PI * 2 * n * u + ph), sy: 1 + a * 0.12 * Math.cos(Math.PI * 2 * n * u + ph) };
        case 'wave': return { dy: a * 0.45 * Math.sin(Math.PI * 2 * n * u + ph), sy: 1 };
        case 'arch': return { dy: -a * 0.9 * (1 - c * c), sy: 1 };
        case 'valley': return { dy: a * 0.9 * (1 - c * c), sy: 1 };
        case 'bulge': return { dy: 0, sy: 1 + a * 0.6 * (1 - c * c) };
        case 'rise': return { dy: -a * 0.8 * c, sy: 1 };
        default: return { dy: 0, sy: 1 };
      }
    };
  }

  /* Curve (layer.curve, degrees of sweep) on top of everything else: the finished picture is bent round an arc by
     column slices, so poster type, the highlight and echoes all follow it. Same geometry as le-text-arc.js. */
  function curveOf(src, layer, span, cw, ch, padX, padY, s, size) {
    var sweep = layer.curve * Math.PI / 180, dir = sweep > 0 ? 1 : -1;
    var r = Math.max(1, span / Math.abs(sweep));
    var halfH = ch / s / 2;
    var sag = Math.abs(sweep) >= Math.PI ? 2 * r : r * (1 - Math.cos(Math.abs(sweep) / 2));
    var halfX = (Math.abs(sweep) >= Math.PI ? r : r * Math.sin(Math.abs(sweep) / 2)) + halfH;
    var oPadX = Math.ceil(Math.max(padX, halfX - layer.w / 2));
    var oPadY = Math.ceil(halfH + sag);
    var bw = layer.w + oPadX * 2, bh = layer.h + oPadY * 2;
    var s2 = Math.min(s, MAX_SIDE / bw, MAX_SIDE / bh, Math.sqrt(MAX_AREA / (bw * bh)));
    var out = canvas(Math.max(1, Math.ceil(bw * s2)), Math.max(1, Math.ceil(bh * s2))), ox = out.getContext('2d');
    var mid = sweep > 0 ? -Math.PI / 2 : Math.PI / 2;
    var cx = layer.w / 2 - Math.cos(mid) * r, cy = layer.h / 2 - Math.sin(mid) * r;
    var srcMid = padX + span / 2;          /* the source column that lands at the top of the arc */
    var step = Math.max(1, Math.round(cw / 900));
    for (var c = 0; c < cw; c += step) {
      var d = (c + step / 2) / s - srcMid;
      var a = mid + d / r * dir;
      ox.setTransform(s2, 0, 0, s2, oPadX * s2, oPadY * s2);
      ox.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ox.rotate(a + (dir > 0 ? Math.PI / 2 : -Math.PI / 2));
      /* Each slice reaches one source pixel into the next, sampled (not stretched), so rotated slices leave no
         hairline gaps; the source width is clamped so the last slice does not read past the canvas. */
      var sw = Math.min(step + 1, cw - c);
      ox.drawImage(src, c, 0, sw, ch, -step / s / 2, -halfH, sw / s, ch / s);
    }
    return { canvas: out, padX: oPadX, padY: oPadY, s: s2 };
  }

  function build(ctx, layer, text, fill, spacing, fontCss, k) {
    var fx = layer.tfx || {}, size = layer.size || 32;
    var curved = layer.curve && Math.abs(layer.curve) >= 1 && !fx.ring;
    var box = layer;
    if (curved && !fx.stack && !fx.repeat) {   /* one line along the arc, as wide as the words */
      text = text.replace(/\s*\n\s*/g, ' ');
      ctx.font = (layer.italic ? 'italic ' : 'normal ') + (layer.weight || 400) + ' ' + size + 'px ' + fontCss;
      box = Object.assign({}, layer, { w: Math.max(1, Math.ceil(measure(ctx, text, spacing)) + 1), h: size * (layer.lineHeight || 1.2), align: 'center' });
    }
    var res = buildFlat(ctx, box, fx, text, fill, spacing, fontCss, k);
    if (!curved) return res;
    var cv = curveOf(res.canvas, layer, box.w, res.canvas.width, res.canvas.height, res.padX, res.padY, res.s, size);
    return cv;
  }

  function buildFlat(ctx, layer, fx, text, fill, spacing, fontCss, k) {
    var size = layer.size || 32;
    var lines = layout(ctx, layer, text, spacing, fontCss, fx);
    var echo = fx.echo;
    var ex = echo ? Math.abs(echo.dx) * echo.count * size : 0, ey = echo ? Math.abs(echo.dy) * echo.count * size : 0;
    var warpPad = fx.warp ? Math.abs(fx.warp.amount) * size * 1.0 : 0;
    var stackMax = lines.reduce(function (m, l) { return Math.max(m, l.size); }, size);
    var bg = layer.background;
    var bgX = bg ? (bg.padding == null ? size * 0.18 : bg.padding) + (bg.soft || 0) * 2 : 0;
    var bgY = bg ? (bg.padY || 0) + (bg.soft || 0) * 2 : 0;
    var padX = Math.ceil(stackMax * 0.35 + ex + bgX + (layer.stroke ? layer.stroke.width : 0));
    var padY = Math.ceil(stackMax * 0.45 + ey + warpPad + bgY + (layer.stroke ? layer.stroke.width : 0));
    var bw = layer.w + padX * 2, bh = layer.h + padY * 2;
    var s = Math.min(k, MAX_SIDE / bw, MAX_SIDE / bh, Math.sqrt(MAX_AREA / (bw * bh)));
    var cw = Math.max(1, Math.ceil(bw * s)), ch = Math.max(1, Math.ceil(bh * s));
    var cv = canvas(cw, ch), x = cv.getContext('2d');
    x.setTransform(s, 0, 0, s, padX * s, padY * s);
    x.textBaseline = 'middle';
    var style = (layer.italic ? 'italic ' : 'normal ') + (layer.weight || 400) + ' ';
    var paint = function (dx, dy, f, stroke, outlineOnly) {
      if (fx.ring) { ring(x, layer, text, spacing, style, fontCss, dx, dy, f, stroke, outlineOnly); return; }
      lines.forEach(function (l) {
        x.font = style + l.size + 'px ' + fontCss;
        drawLine(x, l.text, l.x + dx, l.y + dy, l.spacing != null ? l.spacing : spacing, f, stroke, outlineOnly);
      });
    };
    if (fx.repeat) {   /* the band is clipped to the box width */
      x.save();
      x.beginPath(); x.rect(0, -padY, layer.w, layer.h + padY * 2); x.clip();
    }
    if (bg && LE.paintTextBg) {   /* the highlight sits under everything and bends, wears and curves with the words */
      if (fx.ring) {
        var R = Math.max(4, Math.min(layer.w, layer.h) / 2 - size * 0.55), bandW = size * (layer.lineHeight || 1.2) * 0.76 + (bg.padY || 0) * 2;
        x.save();
        x.globalAlpha *= bg.opacity == null ? 1 : bg.opacity;
        x.strokeStyle = bg.color || 'rgba(255,255,255,.92)';
        x.lineWidth = bandW;
        if (bg.soft) { x.shadowColor = x.strokeStyle; x.shadowBlur = bg.soft * s; }
        x.beginPath(); x.arc(layer.w / 2, layer.h / 2, R, 0, Math.PI * 2); x.stroke();
        x.restore();
      } else {
        LE.paintTextBg(x, layer, lines.map(function (l) {
          x.font = style + l.size + 'px ' + fontCss;
          var sp = l.spacing != null ? l.spacing : spacing;
          return { x: fx.repeat ? 0 : l.x, y: l.y, w: fx.repeat ? layer.w : measure(x, l.text, sp), size: l.size };
        }));
      }
    }
    if (echo) {
      for (var i = echo.count; i >= 1; i--) {
        x.save();
        if (echo.fade) x.globalAlpha = Math.max(0.12, 1 - i / (echo.count + 1));
        var col = echo.color || (typeof fill === 'string' ? fill : '#17131F');
        if (echo.outline) paint(echo.dx * size * i, echo.dy * size * i, null, { width: Math.max(1, size * 0.025), color: col }, true);
        else paint(echo.dx * size * i, echo.dy * size * i, col, null, false);
        x.restore();
      }
    }
    paint(0, 0, fill, layer.stroke, false);
    if (fx.repeat) x.restore();
    if (fx.rough) { x.setTransform(1, 0, 0, 1, 0, 0); roughen(cv, s, fx, size); }
    var out = cv;
    if (fx.warp && fx.warp.amount) {
      var wv = warpOf(fx), ww = canvas(cw, ch), wx = ww.getContext('2d');
      var step = Math.max(1, Math.round(cw / 900));
      var x0 = padX * s, x1 = (padX + layer.w) * s, mid = ch / 2;
      for (var c = 0; c < cw; c += step) {
        var u = Math.max(0, Math.min(1, (c - x0) / Math.max(1, x1 - x0)));
        var o = wv(u);
        var dh = ch * o.sy;
        var sw2 = Math.min(step, cw - c);   /* whole-pixel columns side by side: no overlap, no seams */
        wx.drawImage(cv, c, 0, sw2, ch, c, mid - dh / 2 + o.dy * size * s, sw2, dh);
      }
      out = ww;
    }
    return { canvas: out, padX: padX, padY: padY, s: s };
  }

  /* fontCss: the CSS family list le-objects.js uses. Called with ctx set to the layer's box, shadow already set. */
  LE.paintTextFx = function (scene, ctx, layer, text, fill, spacing, fontCss) {
    var m = typeof ctx.getTransform === 'function' ? ctx.getTransform() : { a: 1, b: 0 };
    var k = Math.min(4, Math.max(0.05, Math.sqrt(m.a * m.a + m.b * m.b) || 1));
    k = Math.ceil(k * 8) / 8;   /* steps, so a zoom gesture does not rebuild every frame */
    var fillKey = typeof fill === 'string' ? fill : JSON.stringify(layer.fill || null);
    var key = [text, layer.font, layer.weight, layer.italic, layer.size, layer.w, layer.h, spacing, layer.lineHeight, layer.align, fillKey,
      JSON.stringify(layer.stroke || null), JSON.stringify(layer.tfx), JSON.stringify(layer.background || null), layer.curve || 0, k, scene && scene._fontEpoch].join('\u0001');
    var cache = scene ? (scene._tfxCache = scene._tfxCache || {}) : {};
    var hit = cache[layer.id];
    if (!hit || hit.key !== key) { hit = build(ctx, layer, text, fill, spacing, fontCss, k); hit.key = key; cache[layer.id] = hit; }
    var skew = layer.tfx && layer.tfx.skew ? Math.tan(layer.tfx.skew * Math.PI / 180) : 0;
    ctx.save();
    if (skew) ctx.transform(1, 0, -skew, 1, skew * layer.h / 2, 0);
    if (layer.tfx && layer.tfx.contain) {   /* opt-in: squeeze bends and curves back inside the box */
      var e = inkPad(layer), sx = layer.w / (layer.w + e.l + e.r), sy = layer.h / (layer.h + e.t + e.b);
      ctx.translate(e.l * sx, e.t * sy); ctx.scale(sx, sy);
    }
    ctx.drawImage(hit.canvas, -hit.padX, -hit.padY, layer.w + hit.padX * 2, layer.h + hit.padY * 2);
    ctx.restore();
  };
  /* The height a stacked headline needs at its box width (the studio sets the box to it when Stack is turned on). */
  function stackHeight(layer, fontCss) {
    var ctx = canvas(8, 8).getContext('2d');
    var probe = Object.assign({}, layer, { h: 1e7, tfx: { stack: true } });
    var lines = layout(ctx, probe, String(layer.uppercase ? String(layer.text || '').toUpperCase() : layer.text || ''), layer.letterSpacing || 0, fontCss, probe.tfx);
    return Math.max(1, Math.ceil(lines.reduce(function (a, l) { return a + l.h; }, 0)));
  }
  /* How far a text layer's ink spills past its box (page units): bends, curve sag and outline. Pure maths, no canvas. */
  function inkPad(layer) {
    var p = { t: 0, b: 0, l: 0, r: 0 }, size = layer.size || 48, fx = layer.tfx || {}, w = fx.warp;
    if (w && w.amount) {
      var a = w.amount, A = Math.abs(a) * size;
      switch (w.kind) {
        case 'arch': if (a > 0) p.t += 0.9 * A; else p.b += 0.9 * A; break;
        case 'valley': if (a > 0) p.b += 0.9 * A; else p.t += 0.9 * A; break;
        case 'wave': p.t += 0.45 * A; p.b += 0.45 * A; break;
        case 'flag': p.t += 0.4 * A; p.b += 0.4 * A; break;
        case 'rise': p.t += 0.8 * A; p.b += 0.8 * A; break;
        case 'bulge': p.t += Math.abs(a) * 0.3 * (layer.h || size); p.b = p.t; break;
      }
    }
    if (layer.curve && !fx.ring) {
      var sw = Math.min(Math.PI * 2, Math.abs(layer.curve) * Math.PI / 180), r = (layer.w || 1) / Math.max(0.01, sw);
      var sag = sw >= Math.PI ? 2 * r : r * (1 - Math.cos(sw / 2));
      if (layer.curve > 0) p.b += sag; else p.t += sag;
    }
    var sk = layer.stroke && layer.stroke.width ? layer.stroke.width / 2 : 0;
    p.t += sk; p.b += sk; p.l += sk; p.r += sk;
    return p;
  }
  /* The box the ink really covers (x, y, w, h); with tfx.contain it is the layer box. */
  function inkBox(layer) {
    var b = { x: layer.x || 0, y: layer.y || 0, w: layer.w || 0, h: layer.h || 0 };
    if (layer.type !== 'text' || (layer.tfx && layer.tfx.contain)) return b;
    var p = inkPad(layer);
    return { x: b.x - p.l, y: b.y - p.t, w: b.w + p.l + p.r, h: b.h + p.t + p.b };
  }
  LE.textFx = { version: 1, layout: layout, warpOf: warpOf, stackHeight: stackHeight, inkPad: inkPad, inkBox: inkBox };
})(typeof window !== 'undefined' ? window : this);

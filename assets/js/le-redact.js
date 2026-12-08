/* JustEdit: blur and pixelate redaction, drawn for le-objects.js paintRedact (see "Redaction (privacy)" there). Loaded
   on first use: until it is here a blur or pixelate redaction is drawn as a solid cover, which never hides less. Reads the
   pixels already painted on the target canvas, so the preview and every export scale match. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.redactFx) return;
  /* Block size or blur radius in document units: the layer's amount, or automatic; a floor tied to the box keeps text hidden. */
  function redactSize(layer) {
    var r = LE.Scene.redactOf(layer && layer.redact) || { mode: 'solid', amount: 0 };
    var short = Math.max(1, Math.min(Math.abs(Number(layer.w) || 1), Math.abs(Number(layer.h) || 1)));
    if (r.mode === 'blur') return Math.max(r.amount || Math.max(12, short / 4), Math.max(6, short / 8));
    return Math.max(r.amount || Math.max(12, short / 5), Math.max(4, short / 10));
  }
  if (LE.Scene) LE.Scene.redactSize = redactSize;
  function scratch(pool, i, w, h) {
    var c = pool[i] || (pool[i] = document.createElement('canvas'));
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } else c.getContext('2d').clearRect(0, 0, w, h);
    return c;
  }
  /* Box-averages a region of src down to tw × th by repeated halving, so every output pixel is a true mean. */
  function shrink(pool, src, sx, sy, sw, sh, tw, th) {
    var cur = src, cx = sx, cy = sy, cw = sw, ch = sh, slot = 0;
    while (cw / 2 >= tw * 1.5 || ch / 2 >= th * 1.5) {
      var nw = Math.max(tw, Math.ceil(cw / 2)), nh = Math.max(th, Math.ceil(ch / 2));
      var step = scratch(pool, slot, nw, nh);
      var x = step.getContext('2d');
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
      x.drawImage(cur, cx, cy, cw, ch, 0, 0, nw, nh);
      cur = step; cx = 0; cy = 0; cw = nw; ch = nh; slot = slot ? 0 : 1;
    }
    var out = scratch(pool, 2, tw, th);
    var o = out.getContext('2d');
    o.imageSmoothingEnabled = true; o.imageSmoothingQuality = 'high';
    o.drawImage(cur, cx, cy, cw, ch, 0, 0, tw, th);
    return out;
  }
  function box(t, w, h) {
    var xs = [], ys = [];
    [[0, 0], [w, 0], [w, h], [0, h]].forEach(function (p) { xs.push(t.a * p[0] + t.c * p[1] + t.e); ys.push(t.b * p[0] + t.d * p[1] + t.f); });
    return { x0: Math.min.apply(null, xs), y0: Math.min.apply(null, ys), x1: Math.max.apply(null, xs), y1: Math.max.apply(null, ys) };
  }
  /* ctx is set to the layer's box (document units); base is the page transform; r the checked redaction. */
  LE.redactFx = function (ctx, layer, r, path, base, opts) {
    var S = LE.Scene, m = ctx.getTransform(), cv = ctx.canvas;
    var W = Number(opts.pageW) || 0, H = Number(opts.pageH) || 0;
    var lim = { x0: 0, y0: 0, x1: cv.width, y1: cv.height };
    if (W > 0 && H > 0) {
      var pg = box(base, W, H);
      lim = { x0: Math.max(0, pg.x0), y0: Math.max(0, pg.y0), x1: Math.min(cv.width, pg.x1), y1: Math.min(cv.height, pg.y1) };
    }
    var b = box(m, layer.w, layer.h);
    var x0 = Math.floor(Math.max(b.x0, lim.x0)), y0 = Math.floor(Math.max(b.y0, lim.y0));
    var x1 = Math.ceil(Math.min(b.x1, lim.x1)), y1 = Math.ceil(Math.min(b.y1, lim.y1));
    if (x1 - x0 < 1 || y1 - y0 < 1) return;
    var k = Math.max(1, redactSize(layer) * (Math.hypot(base.a, base.b) || 1));
    var pool = opts.pool || [];
    ctx.clip(path);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    var bw = x1 - x0, bh = y1 - y0;
    if (r.mode === 'pixelate') {
      var cols = Math.max(1, Math.ceil(bw / k)), rows = Math.max(1, Math.ceil(bh / k));
      var gw = cols * k, gh = rows * k;
      var sw = Math.min(gw, lim.x1 - x0), sh = Math.min(gh, lim.y1 - y0);
      var tw = Math.max(1, Math.round(cols * sw / gw)), th = Math.max(1, Math.round(rows * sh / gh));
      var small = shrink(pool, cv, x0, y0, sw, sh, tw, th);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(small, 0, 0, tw, th, x0, y0, tw * k, th * k);
    } else {
      var pad = Math.ceil(k * 1.5);
      var rx0 = Math.max(lim.x0, x0 - pad), ry0 = Math.max(lim.y0, y0 - pad);
      var rx1 = Math.min(lim.x1, x1 + pad), ry1 = Math.min(lim.y1, y1 + pad);
      var rw = rx1 - rx0, rh = ry1 - ry0;
      var soft = opts.fast || !S.filterBlur();
      var f = Math.max(1, soft ? k / 1.5 : k / 4);
      var dw = Math.max(1, Math.round(rw / f)), dh = Math.max(1, Math.round(rh / f));
      var low = shrink(pool, cv, rx0, ry0, rw, rh, dw, dh);
      var out = low;
      if (!soft) {
        out = scratch(pool, 3, dw, dh);
        var ox = out.getContext('2d');
        ox.drawImage(low, 0, 0);
        ox.filter = 'blur(' + (k / f).toFixed(2) + 'px)';
        ox.drawImage(low, 0, 0);
        ox.filter = 'none';
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(out, 0, 0, dw, dh, rx0, ry0, rw, rh);
    }
    if (!opts.pool) pool.forEach(function (c) { try { c.width = 1; c.height = 1; } catch (e) {} });
  };
})(typeof window !== 'undefined' ? window : this);

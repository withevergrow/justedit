/* JustEdit: more ways to export, loaded only when someone opens "More options" in Download and uses one of them
   (module 'exportmore' in le-studio-lazy.js). The default PNG / JPG / WebP / PDF path never loads this file.

     SVG                 shapes, lines, drawings and plain text become SVG elements (text with its fonts embedded as
                         @font-face); photos and anything the browser draws with effects become a picture per layer
     PDF                 "Print quality" and "Small file": selectable text in embedded subset fonts, vector shapes and
                         paths, a picture per layer only where a layer has effects, a photo, a gradient or a shadow
     print resolution    a DPI that sets the pixel size from the physical size, written as PNG pHYs and JPEG JFIF density
     custom pixel size   a width in pixels (height keeps the ratio)
     selection only      the chosen layers, cropped to them, on a transparent page

   Public: window.LEStudioExportMore
     make(c, o, xo, name)        -> Promise<[{ name, blob }]>  (one file per page, or one for a selection)
     run(c, o, xo, name)         make + download (one file, or a zip), resolves the items
     effectiveScale(c, o, xo, d) the export scale the size options ask for on page document d
     printSize(c, d)             { w, h } in millimetres: doc.print's paper, else 96 px to the inch
     pngDpi(bytes, dpi), jpegDpi(bytes, dpi), withDpi(blob, dpi)   density metadata
     selectionDoc(c)             { doc, count } for the selected layers, or null
   o: the panel's export options; xo: { selection, customW, dpi, pdfMode: '' | 'print' | 'small', fonts: bool }. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};

  /* ---------- Small helpers ---------- */
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function r3(n) { return Math.round(n * 1000) / 1000; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function rootUrl() { var r = document.documentElement.getAttribute('data-root') || ''; if (r && r.charAt(r.length - 1) !== '/') r += '/'; return r; }
  function seq(list, fn) { var out = []; var chain = Promise.resolve(); list.forEach(function (x, i) { chain = chain.then(function () { return fn(x, i); }).then(function (r) { out.push(r); }); }); return chain.then(function () { return out; }); }
  function cancelled() { var e = new Error('Cancelled'); e.cancelled = true; return e; }

  var cctx = null;
  /* Any CSS colour -> { r, g, b (0-255), a (0-1), hex }. The canvas does the parsing. */
  function color(s) {
    if (!cctx) cctx = document.createElement('canvas').getContext('2d');
    cctx.fillStyle = '#000000';
    cctx.fillStyle = String(s || '#000000');
    var v = String(cctx.fillStyle), m = /^#([0-9a-f]{6})$/i.exec(v);
    if (m) { var n = parseInt(m[1], 16); return { r: n >> 16 & 255, g: n >> 8 & 255, b: n & 255, a: 1, hex: v.toLowerCase() }; }
    m = /^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,\/]+([\d.]+))?\s*\)$/.exec(v);
    if (!m) return { r: 0, g: 0, b: 0, a: 1, hex: '#000000' };
    var r = Math.round(+m[1]), g = Math.round(+m[2]), b = Math.round(+m[3]);
    function h2(x) { return (x < 16 ? '0' : '') + x.toString(16); }
    return { r: r, g: g, b: b, a: m[4] == null ? 1 : +m[4], hex: '#' + h2(r) + h2(g) + h2(b) };
  }

  /* ---------- Density metadata ---------- */
  var crcTable = null;
  function crc32(u8, from, to) {
    if (!crcTable) { crcTable = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); crcTable[n] = c >>> 0; } }
    var crc = 0xFFFFFFFF;
    for (var i = from; i < to; i++) crc = crcTable[(crc ^ u8[i]) & 255] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  /* PNG: a pHYs chunk (pixels per metre, unit 1) straight after IHDR; any pHYs already there is dropped. */
  function pngDpi(u8, dpi) {
    if (!(u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4E && u8[3] === 0x47) || !(dpi > 0)) return u8;
    var ppm = Math.round(dpi / 0.0254), parts = [u8.subarray(0, 8)], pos = 8, done = false;
    var chunk = new Uint8Array(21), dv = new DataView(chunk.buffer);
    dv.setUint32(0, 9); chunk.set([0x70, 0x48, 0x59, 0x73], 4); dv.setUint32(8, ppm); dv.setUint32(12, ppm); chunk[16] = 1;
    dv.setUint32(17, crc32(chunk, 4, 17));
    while (pos + 12 <= u8.length) {
      var len = new DataView(u8.buffer, u8.byteOffset + pos, 4).getUint32(0);
      var type = String.fromCharCode(u8[pos + 4], u8[pos + 5], u8[pos + 6], u8[pos + 7]);
      var end = pos + 12 + len;
      if (type !== 'pHYs') parts.push(u8.subarray(pos, end));
      if (type === 'IHDR' && !done) { parts.push(chunk); done = true; }
      pos = end;
    }
    var size = parts.reduce(function (a, p) { return a + p.length; }, 0), out = new Uint8Array(size), at = 0;
    parts.forEach(function (p) { out.set(p, at); at += p.length; });
    return out;
  }
  /* JPEG: the JFIF header's units (1 = per inch) and density; a header is added when the encoder wrote none. */
  function jpegDpi(u8, dpi) {
    if (!(u8[0] === 0xFF && u8[1] === 0xD8) || !(dpi > 0)) return u8;
    var d = Math.min(65535, Math.round(dpi));
    var has = u8[2] === 0xFF && u8[3] === 0xE0 && u8[6] === 0x4A && u8[7] === 0x46 && u8[8] === 0x49 && u8[9] === 0x46 && u8[10] === 0;
    var out;
    if (has) out = new Uint8Array(u8);
    else {
      out = new Uint8Array(u8.length + 18);
      out.set(u8.subarray(0, 2), 0);
      out.set([0xFF, 0xE0, 0, 16, 0x4A, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0], 2);
      out.set(u8.subarray(2), 20);
    }
    out[13] = 1; out[14] = d >> 8; out[15] = d & 255; out[16] = d >> 8; out[17] = d & 255;
    return out;
  }
  function withDpi(blob, dpi) {
    if (!(dpi > 0) || !blob || (blob.type !== 'image/png' && blob.type !== 'image/jpeg')) return Promise.resolve(blob);
    return blob.arrayBuffer().then(function (buf) {
      var u8 = new Uint8Array(buf);
      return new Blob([blob.type === 'image/png' ? pngDpi(u8, dpi) : jpegDpi(u8, dpi)], { type: blob.type });
    });
  }

  /* ---------- Sizes ---------- */
  function pageSizePt(d) {
    var X = window.LEStudioExport;
    if (X && X.print && X.print.pageSize) return X.print.pageSize(d);
    return { w: d.width * 0.75, h: d.height * 0.75, print: false };
  }
  function printSize(c, d) { var s = pageSizePt(d); return { w: Math.round(s.w / 72 * 25.4), h: Math.round(s.h / 72 * 25.4), print: !!s.print }; }
  function effectiveScale(c, o, xo, d) {
    d = d || c.doc();
    xo = xo || {};
    if (xo.customW > 0) return xo.customW / d.width;
    if (xo.dpi > 0) return (pageSizePt(d).w / 72 * xo.dpi) / d.width;
    return o.scale || 1;
  }

  /* ---------- A hidden scene (the same way the studio renders a page that is not open) ---------- */
  function withScene(c, d, fn) {
    var host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-10000px;top:0;width:96px;height:96px;pointer-events:none;';
    host.setAttribute('aria-hidden', 'true');
    document.body.appendChild(host);
    var sc = new LE.Scene({ el: host, width: d.width, height: d.height });
    Object.keys(c.S.mem).forEach(function (id) { sc.addAsset(id, c.S.mem[id].canvas); });
    sc.load(d);
    function done() { try { sc.destroy(); } catch (e) { /* gone already */ } host.remove(); }
    return Promise.resolve().then(function () { return fn(sc); }).then(function (r) { done(); return r; }, function (e) { done(); throw e; });
  }

  /* ---------- Geometry ---------- */
  function mul(A, B) {
    return [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
  }
  function layerMatrix(l) {
    var a = (l.rotation || 0) * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a);
    var m = [cs, sn, -sn, cs, l.x + l.w / 2, l.y + l.h / 2];
    m = mul(m, [l.flipX ? -1 : 1, 0, 0, l.flipY ? -1 : 1, 0, 0]);
    return mul(m, [1, 0, 0, 1, -l.w / 2, -l.h / 2]);
  }
  function aabb(l) {
    var m = layerMatrix(l), xs = [], ys = [];
    [[0, 0], [l.w, 0], [l.w, l.h], [0, l.h]].forEach(function (p) { xs.push(m[0] * p[0] + m[2] * p[1] + m[4]); ys.push(m[1] * p[0] + m[3] * p[1] + m[5]); });
    return { x0: Math.min.apply(null, xs), y0: Math.min.apply(null, ys), x1: Math.max.apply(null, xs), y1: Math.max.apply(null, ys) };
  }
  /* Room around a layer's box that its shadow, stroke or border can reach. */
  function pad(l) {
    var p = 2;
    if (l.shadow) p += num(l.shadow.blur, 16) * 1.6 + Math.max(Math.abs(num(l.shadow.x, 0)), Math.abs(num(l.shadow.y, 8)));
    if (l.stroke && l.stroke.width) p += l.stroke.width;
    if (l.border && l.border.width) p += l.border.width;
    if (l.type === 'path') p += (l.width || 4);
    return Math.ceil(p);
  }
  function transparentDoc(base, layers, w, h) {
    var d = Object.assign({}, base, { layers: layers, width: w, height: h, background: { type: 'color', color: '#ffffff' }, print: null });
    delete d.carousel;
    return d;
  }

  /* ---------- The selection as a page ---------- */
  function selectionDoc(c) {
    var ids = c.scene.selection();
    if (!ids.length) return null;
    var d = c.clone(c.doc());
    var byId = {};
    d.layers.forEach(function (l) { byId[l.id] = l; });
    function chosen(l) { var g = 0; while (l && g++ < 16) { if (ids.indexOf(l.id) >= 0) return true; l = l.groupId ? byId[l.groupId] : null; } return false; }
    var keep = {}, paint = [];
    d.layers.forEach(function (l) {
      if (!chosen(l)) return;
      keep[l.id] = 1;
      if (l.type !== 'group') paint.push(l);
      var up = l.groupId ? byId[l.groupId] : null, g = 0;
      while (up && g++ < 16) { keep[up.id] = 1; up = up.groupId ? byId[up.groupId] : null; }
    });
    if (!paint.length) return null;
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    paint.forEach(function (l) { var b = aabb(l), p = pad(l) - 2; x0 = Math.min(x0, b.x0 - p); y0 = Math.min(y0, b.y0 - p); x1 = Math.max(x1, b.x1 + p); y1 = Math.max(y1, b.y1 + p); });
    x0 = Math.floor(x0); y0 = Math.floor(y0);
    var layers = d.layers.filter(function (l) { return keep[l.id]; });
    layers.forEach(function (l) { l.x = r3(l.x - x0); l.y = r3(l.y - y0); });
    var out = Object.assign({}, d, { layers: layers, width: Math.max(1, Math.ceil(x1 - x0)), height: Math.max(1, Math.ceil(y1 - y0)), print: null });
    delete out.carousel;
    return { doc: out, count: paint.length };
  }

  /* ---------- Describing a page: vector ops where we can, a picture per layer where we cannot ---------- */
  function expert(l) { return !!((l.fx && l.fx.length) || l.layerMask || l.transform || l.retouch || (l.raw && l.raw.source)); }
  /* 'none' | 'solid' | 'gradient' | 'complex' for a fill value. */
  function fillKind(f) {
    if (f == null) return 'solid';
    if (typeof f === 'string') return 'solid';
    if (f.type === 'none') return 'none';
    if (f.type === 'pattern' || f.type === 'rich') return 'complex';
    if (f.type === 'linear' || f.type === 'radial') return 'gradient';
    return 'solid';
  }
  function fillSpec(f, fallback) {
    if (f == null) return { kind: 'solid', c: color(fallback) };
    if (typeof f === 'string') return { kind: 'solid', c: color(f) };
    var k = fillKind(f);
    if (k === 'none') return null;
    var cols = f.colors && f.colors.length ? f.colors : (f.color ? [f.color] : ['#7457F0', '#E0668E']);
    if (k === 'gradient') return { kind: 'gradient', type: f.type, colors: cols.map(color), angle: num(f.angle, 0) };
    return { kind: 'solid', c: color(f.color || cols[0]) };
  }
  function blendName(b) { return !b || b === 'normal' || b === 'source-over' ? '' : String(b); }
  var PDF_BLEND = { multiply: 'Multiply', screen: 'Screen', overlay: 'Overlay', darken: 'Darken', lighten: 'Lighten', 'color-dodge': 'ColorDodge', 'color-burn': 'ColorBurn', 'hard-light': 'HardLight', 'soft-light': 'SoftLight', difference: 'Difference', exclusion: 'Exclusion' };

  function shapeGeometry(L) {
    var spec = LE.Scene.shapeSpec(L.shape);
    var params = JSON.parse(JSON.stringify(L.params || {}));
    if (params.radius == null && L.radius) params.radius = L.radius;
    var strokeOnly = !!(spec && spec.strokeOnly) || L.shape === 'line';
    var evenodd = !!(spec && spec.fillRule === 'evenodd');
    var d = 'M0 0H' + L.w + 'V' + L.h + 'H0Z', ok = true;
    try { if (spec && spec.path) { var next = spec.path(L.w, L.h, params); if (next) d = next; } } catch (e) { d = 'M0 0H' + L.w + 'V' + L.h + 'H0Z'; }
    var tf = null;
    if (typeof d !== 'string') {
      var pp = L.params || {};
      if (L.shape === 'vector' && typeof pp.d === 'string' && pp.vw > 0 && pp.vh > 0 && !/[^MmLlHhVvCcSsQqTtAaZz0-9eE.,\s+-]/.test(pp.d)) { d = pp.d; tf = [L.w / pp.vw, L.h / pp.vh]; evenodd = true; }
      else ok = false;
    }
    return ok ? { d: d, evenodd: evenodd, strokeOnly: strokeOnly, tf: tf } : null;
  }
  function strokeSpec(L, geo, fill) {
    var s = L.stroke;
    if (!((s && s.width) || geo.strokeOnly)) return null;
    var base = (s && s.color) || (typeof L.fill === 'string' ? L.fill : '#17131F');
    var k = geo.tf ? (geo.tf[0] + geo.tf[1]) / 2 : 1;
    return { w: ((s && s.width) || 4) / k, c: color(base), cap: (s && s.cap) || 'round', join: (s && s.join) || 'round', dash: s && s.dash && s.dash.length ? s.dash.map(function (v) { return v / k; }) : null };
  }
  function pathGeometry(L) {
    var pts = L.points || [];
    if (!pts.length) return null;
    var width = L.width || 4, c = color(L.color || '#17131F');
    if (pts.length === 1) {
      var r = width / 2, x = pts[0][0], y = pts[0][1];
      return { d: 'M' + r3(x - r) + ' ' + r3(y) + 'a' + r3(r) + ' ' + r3(r) + ' 0 1 0 ' + r3(2 * r) + ' 0a' + r3(r) + ' ' + r3(r) + ' 0 1 0 ' + r3(-2 * r) + ' 0Z', fill: { kind: 'solid', c: c }, stroke: null };
    }
    var mode = L.mode || 'pen', w = width;
    if (mode === 'pen') {
      var pr = null, uniform = true;
      pts.forEach(function (p) { var v = p[2] == null ? 0.5 : p[2]; if (pr == null) pr = v; else if (Math.abs(pr - v) > 0.02) uniform = false; });
      if (!uniform) return null;   /* pressure changes the width along the line: left as a picture */
      w = Math.max(0.5, width * (0.3 + 0.7 * Math.max(0, Math.min(1, pr))));
    }
    var d = 'M' + r3(pts[0][0]) + ' ' + r3(pts[0][1]);
    if ((L.smoothing == null ? (mode === 'pen' ? 0.55 : 0) : L.smoothing) > 0.05 && pts.length > 2) {
      for (var q = 1; q < pts.length - 1; q++) d += 'Q' + r3(pts[q][0]) + ' ' + r3(pts[q][1]) + ' ' + r3((pts[q][0] + pts[q + 1][0]) / 2) + ' ' + r3((pts[q][1] + pts[q + 1][1]) / 2);
      d += 'L' + r3(pts[pts.length - 1][0]) + ' ' + r3(pts[pts.length - 1][1]);
    } else for (var j = 1; j < pts.length; j++) d += 'L' + r3(pts[j][0]) + ' ' + r3(pts[j][1]);
    return { d: d, fill: null, stroke: { w: w, c: c, cap: 'round', join: 'round', dash: null } };
  }

  /* What a layer becomes: 'text' | 'vec' | 'svgimg' | 'img' (a picture of it) | null (nothing to draw). */
  function classify(sc, L, target) {
    var pdf = target === 'pdf';
    if (L.type === 'image') return { kind: 'img' };
    if (expert(L) || (pdf && L.shadow)) return { kind: 'img' };
    if (L.type === 'svg') return pdf || typeof sc._svgMarkup !== 'function' ? { kind: 'img' } : { kind: 'svgimg' };
    if (L.type === 'text') {
      if (L.tfx || L.curve || L.background) return { kind: 'img' };
      var fk = fillKind(L.fill);
      if (fk === 'complex' || (pdf && (fk === 'gradient' || (L.stroke && L.stroke.width)))) return { kind: 'img' };
      return { kind: 'text' };
    }
    if (L.type === 'shape') {
      if (L.redact || L.shape === 'glyph' || L.shape === 'pathline') return { kind: 'img' };
      var fk2 = fillKind(L.fill);
      if (fk2 === 'complex' || (pdf && fk2 === 'gradient')) return { kind: 'img' };
      var geo = shapeGeometry(L);
      if (!geo) return { kind: 'img' };
      var fill = geo.strokeOnly ? null : fillSpec(L.fill, '#7457F0');
      if (pdf && geo.evenodd && fill) return { kind: 'img' };   /* pdf-lib fills non-zero only */
      return { kind: 'vec', d: geo.d, tf: geo.tf, evenodd: geo.evenodd, fill: fill, stroke: strokeSpec(L, geo, fill) };
    }
    if (L.type === 'path') {
      if (L.mode === 'pencil' || L.mode === 'calligraphy') return { kind: 'img' };
      var pg = pathGeometry(L);
      return pg ? { kind: 'vec', d: pg.d, tf: null, evenodd: false, fill: pg.fill, stroke: pg.stroke } : { kind: 'img' };
    }
    return { kind: 'img' };
  }

  /* A picture canvas -> bytes: PNG when it has any transparency, JPEG otherwise. */
  function hasAlpha(cv) {
    var k = Math.min(1, 1024 / Math.max(cv.width, cv.height)), w = Math.max(1, Math.round(cv.width * k)), h = Math.max(1, Math.round(cv.height * k));
    var t = document.createElement('canvas');
    t.width = w; t.height = h;
    var x = t.getContext('2d');
    x.drawImage(cv, 0, 0, w, h);
    var data = x.getImageData(0, 0, w, h).data, a = false;
    for (var i = 3; i < data.length; i += 4) if (data[i] < 255) { a = true; break; }
    t.width = 1; t.height = 1;
    return a;
  }
  function encode(cv, quality, forceJpeg) {
    var png = !forceJpeg && hasAlpha(cv);
    return LE.exportImage(cv, { format: png ? 'png' : 'jpeg', quality: quality }).then(function (b) { return b.arrayBuffer(); }).then(function (buf) {
      return { bytes: new Uint8Array(buf), type: png ? 'png' : 'jpeg', w: cv.width, h: cv.height };
    });
  }
  function release(cv) { if (cv && cv.getContext) { cv.width = 1; cv.height = 1; } }

  /* Everything one page needs: { W, H, bg, ops }.
     opts: { target: 'svg' | 'pdf', scale (pixels per page unit for pictures), quality, background, selection } */
  function describe(c, d0, opts) {
    var target = opts.target;
    return withScene(c, d0, function (sc) {
      var d = sc._doc, W = d.width, H = d.height, base = sc.toJSON();
      var plan = { W: W, H: H, bg: null, ops: [], faces: {} };
      var rs = Math.max(0.1, Math.min(opts.scale, c.maxScale ? Math.max(c.maxScale(), 0.5) : opts.scale));
      var rscale = target === 'pdf' ? rs : rs;
      var vars = window.LE.varBoot && LE.varBoot.needs(d) ? LE.varBoot.ready(sc).then(function (V) { return V && V.prepare ? V.prepare(sc) : null; }, function () {}) : null;
      var ctx = document.createElement('canvas').getContext('2d');
      return Promise.resolve(vars).then(function () { return sc._prepareFonts(); }).then(function () {
        if (d.layers.some(function (l) { return l.type === 'adjust' || l.clip; })) {
          /* An adjustment or clipping layer changes what lies beneath it: the page is one picture. */
          return c.hiddenRender(base, rscale, { includeBackground: opts.background !== false }).then(function (cv) {
            return encode(cv, opts.quality).then(function (img) { release(cv); plan.ops.push({ kind: 'img', x: 0, y: 0, w: W, h: H, alpha: 1, blend: '', img: img }); plan.whole = true; });
          });
        }
        var bgJob = Promise.resolve();
        var bg = d.background || { type: 'color', color: '#ffffff' };
        if (opts.background !== false) {
          if (bg.type === 'color' && !bg.spec) plan.bg = { kind: 'color', c: color(bg.color || '#ffffff') };
          else if (bg.type === 'gradient' && target === 'svg' && !(bg.spec && bg.spec.kind === 'rich')) plan.bg = { kind: 'gradient', type: bg.kind === 'radial' ? 'radial' : 'linear', colors: (bg.colors || ['#ffffff', '#E7E5EB']).map(color), angle: num(bg.angle, 0) };
          else {
            bgJob = c.hiddenRender(Object.assign({}, base, { layers: [], print: null }), rscale, { includeBackground: true }).then(function (cv) {
              return encode(cv, opts.quality).then(function (img) { release(cv); plan.bg = { kind: 'img', img: img }; });
            });
          }
        }
        return bgJob.then(function () {
          return seq(d.layers, function (l) {
            var L = sc._filled(l);
            if (!L || L.type === 'group' || L.type === 'adjust' || sc._hidden(L)) return null;
            var alpha = sc._opacity(L);
            if (!(alpha > 0)) return null;
            var kind = classify(sc, L, target);
            var common = { alpha: alpha, blend: blendName(L.blend), m: layerMatrix(L), w: L.w, h: L.h, shadow: L.shadow || null };
            if (kind.kind === 'text') return textOp(ctx, L, common, plan, target);
            if (kind.kind === 'vec') { plan.ops.push(Object.assign(common, kind, { kind: 'vec' })); return null; }
            if (kind.kind === 'svgimg') {
              var markup = '';
              try { markup = sc._svgMarkup(L) || ''; } catch (e) { markup = ''; }
              if (markup) { plan.ops.push(Object.assign(common, { kind: 'svgimg', markup: markup })); return null; }
            }
            return imgOp(c, base, l, L, common, plan, rscale, opts);
          });
        });
      }).then(function () { return plan; });
    });
  }

  function textOp(ctx, L, common, plan, target) {
    var text = String(L.text || '');
    if (L.uppercase) text = text.toUpperCase();
    var size = L.size || 32, spacing = L.letterSpacing || 0, weight = L.weight || 400, italic = !!L.italic;
    ctx.font = (italic ? 'italic ' : 'normal ') + weight + ' ' + size + 'px ' + LE.Scene.fontFamily(L.font);
    var lines = LE.Scene.wrapText(ctx, text, Math.max(1, L.w), spacing);
    var lh = (L.lineHeight || 1.2) * size;
    var out = lines.map(function (s, i) { return { s: s, w: s ? LE.Scene.textWidth(ctx, s, spacing) : 0, y: i * lh + lh / 2 }; });
    var key = (L.font || '') + '|' + weight + '|' + (italic ? 1 : 0);
    var f = plan.faces[key] = plan.faces[key] || { family: L.font || '', weight: weight, italic: italic, text: '' };
    if (f.text.length < 4000) f.text += text;
    plan.ops.push(Object.assign(common, {
      kind: 'text', lines: out, size: size, lh: lh, spacing: spacing, align: L.align, faceKey: key, css: LE.Scene.fontFamily(L.font),
      fill: L.fill ? fillSpec(L.fill, '#17131F') : { kind: 'solid', c: color(L.color || '#17131F') },
      stroke: L.stroke && L.stroke.width ? { w: L.stroke.width, c: color(L.stroke.color || '#17131F') } : null,
      lineColor: color(L.color || '#17131F'), underline: !!L.underline, strike: !!L.strike
    }));
    return null;
  }

  /* The layer on its own, in page orientation, cropped to the page: a picture the size of its reach. */
  function imgOp(c, base, l, L, common, plan, rscale, opts) {
    var b = aabb(L), p = pad(L);
    var x0 = Math.max(0, Math.floor(b.x0 - p)), y0 = Math.max(0, Math.floor(b.y0 - p));
    var x1 = Math.min(plan.W, Math.ceil(b.x1 + p)), y1 = Math.min(plan.H, Math.ceil(b.y1 + p));
    if (x1 <= x0 || y1 <= y0) return null;
    var lay = c.clone(l);
    lay.x = r3(l.x - x0); lay.y = r3(l.y - y0); lay.opacity = 1; lay.blend = 'normal'; lay.visible = true; delete lay.groupId; delete lay.locked;
    var sd = transparentDoc(base, [lay], x1 - x0, y1 - y0);
    return c.hiddenRender(sd, rscale, { includeBackground: false }).then(function (cv) {
      return encode(cv, opts.quality, opts.flat).then(function (img) {
        release(cv);
        plan.ops.push({ kind: 'img', x: x0, y: y0, w: x1 - x0, h: y1 - y0, alpha: common.alpha, blend: common.blend, img: img });
      });
    });
  }

  /* ---------- SVG ---------- */
  function b64(bytes) {
    var s = '', step = 0x8000;
    for (var i = 0; i < bytes.length; i += step) s += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
    return btoa(s);
  }
  function mtx(m) { return 'matrix(' + m.map(r3).join(' ') + ')'; }
  function fontFaces(c, plan, embed) {
    if (!embed || !LE.fonts || typeof LE.fonts.bytes !== 'function' || !LE.fonts.find) return Promise.resolve('');
    var keys = Object.keys(plan.faces);
    return seq(keys, function (k) {
      var f = plan.faces[k], entry = LE.fonts.find(f.family);
      if (!entry) return '';
      return Promise.resolve(LE.fonts.bytes(entry.family, f.weight, f.italic, f.text)).then(function (bytes) {
        var u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
        return '@font-face{font-family:"' + entry.family.replace(/"/g, '') + '";font-weight:' + f.weight + ';font-style:' + (f.italic ? 'italic' : 'normal') + ';src:url(data:font/ttf;base64,' + b64(u8) + ') format("truetype");}';
      }, function () { return ''; });
    }).then(function (list) { return list.join('\n'); });
  }
  function toSvgString(c, plan, name, embedFonts) {
    var defs = [], gid = 0, body = [];
    function paint(f, w, h) {
      if (!f) return { a: 'fill="none"' };
      if (f.kind === 'solid') return { a: 'fill="' + f.c.hex + '"' + (f.c.a < 1 ? ' fill-opacity="' + r3(f.c.a) + '"' : '') };
      var id = 'g' + (++gid), cols = f.colors;
      var stops = cols.map(function (k, i) { return '<stop offset="' + r3(cols.length === 1 ? 0 : i / (cols.length - 1)) + '" stop-color="' + k.hex + '"' + (k.a < 1 ? ' stop-opacity="' + r3(k.a) + '"' : '') + '/>'; }).join('');
      if (f.type === 'radial') defs.push('<radialGradient id="' + id + '" gradientUnits="userSpaceOnUse" cx="' + r3(w / 2) + '" cy="' + r3(h / 2) + '" r="' + r3(Math.max(w, h) / 2) + '">' + stops + '</radialGradient>');
      else {
        var ang = f.angle * Math.PI / 180, cx = w / 2, cy = h / 2, len = Math.abs(w * Math.cos(ang)) + Math.abs(h * Math.sin(ang));
        defs.push('<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + r3(cx - Math.cos(ang) * len / 2) + '" y1="' + r3(cy - Math.sin(ang) * len / 2) + '" x2="' + r3(cx + Math.cos(ang) * len / 2) + '" y2="' + r3(cy + Math.sin(ang) * len / 2) + '">' + stops + '</linearGradient>');
      }
      return { a: 'fill="url(#' + id + ')"' };
    }
    function strokeAttr(s) {
      if (!s) return '';
      return ' stroke="' + s.c.hex + '"' + (s.c.a < 1 ? ' stroke-opacity="' + r3(s.c.a) + '"' : '') + ' stroke-width="' + r3(s.w) + '"' + (s.cap ? ' stroke-linecap="' + s.cap + '"' : '') + (s.join ? ' stroke-linejoin="' + s.join + '"' : '') + (s.dash ? ' stroke-dasharray="' + s.dash.map(r3).join(' ') + '"' : '');
    }
    function wrap(op, inner, transform) {
      var outer = [];
      if (op.alpha < 1) outer.push('opacity="' + r3(op.alpha) + '"');
      if (op.blend) outer.push('style="mix-blend-mode:' + esc(op.blend) + '"');
      if (op.shadow) {
        var id = 'sh' + (++gid), sc = color(op.shadow.color || 'rgba(23,19,31,.35)');
        defs.push('<filter id="' + id + '" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB"><feDropShadow dx="' + r3(num(op.shadow.x, 0)) + '" dy="' + r3(num(op.shadow.y, 8)) + '" stdDeviation="' + r3(num(op.shadow.blur, 16) / 2) + '" flood-color="' + sc.hex + '" flood-opacity="' + r3(sc.a) + '"/></filter>');
        outer.push('filter="url(#' + id + ')"');
      }
      var g = transform ? '<g transform="' + transform + '">' + inner + '</g>' : inner;
      return outer.length ? '<g ' + outer.join(' ') + '>' + g + '</g>' : g;
    }
    if (plan.bg) {
      if (plan.bg.kind === 'color') body.push('<rect width="' + plan.W + '" height="' + plan.H + '" ' + paint({ kind: 'solid', c: plan.bg.c }).a + '/>');
      else if (plan.bg.kind === 'gradient') body.push('<rect width="' + plan.W + '" height="' + plan.H + '" ' + paint(plan.bg, plan.W, plan.H).a + '/>');
      else body.push('<image width="' + plan.W + '" height="' + plan.H + '" preserveAspectRatio="none" href="data:image/' + plan.bg.img.type + ';base64,' + b64(plan.bg.img.bytes) + '"/>');
    }
    plan.ops.forEach(function (op) {
      if (op.kind === 'img') {
        body.push(wrap(op, '<image x="' + op.x + '" y="' + op.y + '" width="' + op.w + '" height="' + op.h + '" preserveAspectRatio="none" href="data:image/' + op.img.type + ';base64,' + b64(op.img.bytes) + '"/>'));
      } else if (op.kind === 'svgimg') {
        var mk = op.markup;
        if (!/\sxmlns=/.test(mk)) mk = mk.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
        body.push(wrap(op, '<image width="' + r3(op.w) + '" height="' + r3(op.h) + '" preserveAspectRatio="none" href="data:image/svg+xml;base64,' + b64(new TextEncoder().encode(mk)) + '"/>', mtx(op.m)));
      } else if (op.kind === 'vec') {
        var pf = paint(op.fill, op.w, op.h);
        var el = '<path d="' + esc(op.d) + '" ' + pf.a + (op.evenodd && op.fill ? ' fill-rule="evenodd"' : '') + strokeAttr(op.stroke) + '/>';
        if (op.tf) el = '<g transform="scale(' + r3(op.tf[0]) + ' ' + r3(op.tf[1]) + ')">' + el + '</g>';
        body.push(wrap(op, el, mtx(op.m)));
      } else if (op.kind === 'text') {
        var pt = paint(op.fill, op.w, op.h), sa = op.stroke ? ' stroke="' + op.stroke.c.hex + '" stroke-width="' + r3(op.stroke.w) + '" stroke-linejoin="round" paint-order="stroke"' : '';
        var out = '';
        op.lines.forEach(function (ln) {
          if (!ln.s) return;
          var x = op.align === 'center' ? (op.w - ln.w) / 2 : op.align === 'right' ? op.w - ln.w : 0;
          out += '<text x="' + r3(x) + '" y="' + r3(ln.y) + '" font-family="' + esc(op.css) + '" font-size="' + r3(op.size) + '" font-weight="' + (plan.faces[op.faceKey] ? plan.faces[op.faceKey].weight : 400) + '"' + (plan.faces[op.faceKey] && plan.faces[op.faceKey].italic ? ' font-style="italic"' : '') + (op.spacing ? ' letter-spacing="' + r3(op.spacing) + '"' : '') + ' dominant-baseline="central" xml:space="preserve" ' + pt.a + sa + '>' + esc(ln.s) + '</text>';
          if (op.underline || op.strike) {
            var uy = op.strike ? ln.y : ln.y + op.size * 0.32;
            out += '<line x1="' + r3(x) + '" y1="' + r3(uy) + '" x2="' + r3(x + ln.w) + '" y2="' + r3(uy) + '" stroke="' + op.lineColor.hex + '" stroke-width="' + r3(Math.max(1, op.size / 16)) + '"/>';
          }
        });
        body.push(wrap(op, out, mtx(op.m)));
      }
    });
    return fontFaces(c, plan, embedFonts).then(function (css) {
      return '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' + plan.W + '" height="' + plan.H + '" viewBox="0 0 ' + plan.W + ' ' + plan.H + '">\n' +
        '<title>' + esc(name || 'Design') + '</title>\n' +
        '<defs>' + (css ? '<style>' + css.replace(/]]>/g, '') + '</style>' : '') + defs.join('') + '</defs>\n' + body.join('\n') + '\n</svg>\n';
    });
  }

  /* ---------- PDF ---------- */
  function pdfLibs() {
    var ready = LE.pdf && LE.pdf.ready ? LE.pdf.ready() : LE.lazy(rootUrl() + 'assets/js/le-pdf.js').then(function () { return LE.pdf.ready(); });
    return ready.then(function () { return window.PDFLib; });
  }
  /* The embedded faces for every text op: library fonts as subset TrueType (Noto Sans when a font is not in the
     library), the standard Helvetica set when no font file is to be had. */
  function pdfFaces(pdf, PL, faces) {
    var out = {};
    return seq(Object.keys(faces), function (k) {
      var f = faces[k];
      function lib(family) {
        var e = LE.fonts && LE.fonts.find ? LE.fonts.find(family) : null;
        if (!e || !LE.fonts.bytes) return Promise.reject(new Error('no file'));
        return Promise.resolve(LE.fonts.bytes(e.family, f.weight, f.italic, f.text)).then(function (bytes) {
          var u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
          var fk = window.fontkit ? window.fontkit.create(u8) : null;
          return pdf.embedFont(u8, { subset: true }).then(function (font) {
            return { font: font, asc: fk ? fk.ascent / fk.unitsPerEm : 0.95, desc: fk ? -fk.descent / fk.unitsPerEm : 0.25 };
          });
        });
      }
      function std() {
        var n = f.weight >= 600 ? (f.italic ? 'HelveticaBoldOblique' : 'HelveticaBold') : (f.italic ? 'HelveticaOblique' : 'Helvetica');
        return pdf.embedFont(PL.StandardFonts[n]).then(function (font) { return { font: font, asc: 0.905, desc: 0.212, std: true }; });
      }
      return lib(f.family).catch(function () { return std(); }).then(function (r) {
        if (r.std) {
          try { r.font.encodeText(f.text.replace(/\s+/g, ' ')); } catch (e) {
            return lib('Noto Sans').catch(function () { return r; });   /* characters Helvetica cannot write */
          }
        }
        return r;
      }).then(function (r) { out[k] = r; });
    }).then(function () { return out; });
  }
  function safeText(face, s) {
    if (!face.std) return s;
    var t = '';
    for (var i = 0; i < s.length; i++) { try { face.font.encodeText(s.charAt(i)); t += s.charAt(i); } catch (e) { t += '?'; } }
    return t;
  }

  /* plans: [{ plan, sz: { w, h } }] in page order. */
  function toPdfBytes(c, plans, o) {
    return pdfLibs().then(function (PL) {
      return PL.PDFDocument.create().then(function (pdf) {
        if (window.fontkit) pdf.registerFontkit(window.fontkit);
        var allFaces = {};
        plans.forEach(function (p) { Object.keys(p.plan.faces).forEach(function (k) { var f = p.plan.faces[k], a = allFaces[k] = allFaces[k] || { family: f.family, weight: f.weight, italic: f.italic, text: '' }; if (a.text.length < 4000) a.text += f.text; }); });
        return pdfFaces(pdf, PL, allFaces).then(function (faces) {
          return seq(plans, function (p) {
            var plan = p.plan, sx = p.sz.w / plan.W, page = pdf.addPage([p.sz.w, p.sz.h]);
            var base = [sx, 0, 0, -sx, 0, p.sz.h], up = [1, 0, 0, -1, 0, 0];
            function open(m) { var f = mul(mul(base, m), up); page.pushOperators(PL.pushGraphicsState(), PL.concatTransformationMatrix(f[0], f[1], f[2], f[3], f[4], f[5])); }
            function close() { page.pushOperators(PL.popGraphicsState()); }
            function rgb(k) { return PL.rgb(k.r / 255, k.g / 255, k.b / 255); }
            function bm(b) { return PDF_BLEND[b] ? { blendMode: PL.BlendMode[PDF_BLEND[b]] } : {}; }
            var jobs = Promise.resolve();
            if (plan.bg) {
              if (plan.bg.kind === 'color') page.drawRectangle({ x: 0, y: 0, width: p.sz.w, height: p.sz.h, color: rgb(plan.bg.c) });
              else if (plan.bg.kind === 'img') jobs = jobs.then(function () { return embedImg(pdf, plan.bg.img); }).then(function (im) { page.drawImage(im, { x: 0, y: 0, width: p.sz.w, height: p.sz.h }); });
            }
            plan.ops.forEach(function (op) {
              jobs = jobs.then(function () {
                if (op.kind === 'img') {
                  return embedImg(pdf, op.img).then(function (im) {
                    open([1, 0, 0, 1, 0, 0]);
                    page.drawImage(im, Object.assign({ x: op.x, y: -(op.y + op.h), width: op.w, height: op.h, opacity: op.alpha }, bm(op.blend)));
                    close();
                  });
                }
                if (op.kind === 'vec') {
                  open(op.tf ? mul(op.m, [op.tf[0], 0, 0, op.tf[1], 0, 0]) : op.m);
                  var o2 = Object.assign({ x: 0, y: 0, opacity: op.alpha * (op.fill ? op.fill.c.a : 1), borderOpacity: op.alpha * (op.stroke ? op.stroke.c.a : 1) }, bm(op.blend));
                  if (op.fill) o2.color = rgb(op.fill.c);
                  if (op.stroke) {
                    o2.borderColor = rgb(op.stroke.c); o2.borderWidth = op.stroke.w;
                    o2.borderLineCap = op.stroke.cap === 'butt' ? 0 : op.stroke.cap === 'square' ? 2 : 1;
                    if (op.stroke.dash) o2.borderDashArray = op.stroke.dash;
                    page.pushOperators(PL.setLineJoin(op.stroke.join === 'miter' ? 0 : op.stroke.join === 'bevel' ? 2 : 1));
                  }
                  if (op.fill || op.stroke) page.drawSvgPath(op.d, o2);
                  close();
                  return null;
                }
                if (op.kind === 'text') {
                  var face = faces[op.faceKey];
                  if (!face || !op.fill) return null;
                  open(op.m);
                  if (op.spacing) page.pushOperators(PL.setCharacterSpacing(op.spacing));
                  op.lines.forEach(function (ln) {
                    if (!ln.s) return;
                    var s = safeText(face, ln.s);
                    var tw = face.font.widthOfTextAtSize(s, op.size) + (op.spacing ? op.spacing * Math.max(0, s.length - 1) : 0);
                    var x = op.align === 'center' ? (op.w - tw) / 2 : op.align === 'right' ? op.w - tw : 0;
                    var baseY = ln.y + (face.asc - face.desc) / 2 * op.size;
                    page.drawText(s, Object.assign({ x: x, y: -baseY, size: op.size, font: face.font, color: rgb(op.fill.c), opacity: op.alpha * op.fill.c.a }, bm(op.blend)));
                    if (op.underline || op.strike) {
                      var uy = op.strike ? ln.y : ln.y + op.size * 0.32;
                      page.drawLine({ start: { x: x, y: -uy }, end: { x: x + tw, y: -uy }, thickness: Math.max(1, op.size / 16), color: rgb(op.lineColor), opacity: op.alpha });
                    }
                  });
                  close();
                }
                return null;
              });
            });
            return jobs;
          }).then(function () {
            pdf.setTitle(String((c.S.project && c.S.project.name) || 'Design').slice(0, 120));
            pdf.setCreator('JustEdit');
            pdf.setProducer('JustEdit');
            return pdf.save({ useObjectStreams: false });   // plain dictionaries: /Font and /FontFile2 stay readable by simple tools
          });
        });
      });
    });
  }
  function embedImg(pdf, img) { return img.type === 'png' ? pdf.embedPng(img.bytes) : pdf.embedJpg(img.bytes); }

  /* ---------- Putting it together ---------- */
  function pageDocs(c, o, xo) {
    var p = c.S.project;
    c.syncProject();
    if (xo.selection) {
      var s = selectionDoc(c);
      return s ? [{ d: s.doc, label: 'selection', sel: true }] : null;
    }
    var idx = o.pages === 'all' && p.pages.length > 1 ? (c.exportPages ? c.exportPages() : p.pages.map(function (x, i) { return i; })) : [p.activePage];
    return idx.map(function (i) { return { d: p.pages[i], label: idx.length > 1 ? 'page-' + (i + 1) : '', index: i }; });
  }
  function itemName(name, entry, ext) { return name + (entry.label ? '-' + entry.label : '') + '.' + ext; }

  function makeRaster(c, o, xo, name, docs) {
    var fmt = o.format;
    var items = [];
    return seq(docs, function (e) {
      var scale = effectiveScale(c, o, xo, e.d);
      var cap = Math.min(scale, c.maxScale ? c.maxScale() : scale);
      if (e.sel) cap = Math.min(scale, 8);   /* a selection is small: allow the size asked for up to 8x */
      if (cap < scale - 1e-6) c.toast('Exported at ' + Math.round(e.d.width * cap) + ' × ' + Math.round(e.d.height * cap) + ' px, the largest this device can make.');
      var transparent = !!(o.transparent || e.sel) && fmt !== 'jpeg';
      return c.hiddenRender(e.d, cap, { includeBackground: !transparent }).then(function (cv) {
        return LE.exportImage(cv, { format: fmt, quality: o.quality }).then(function (b) { release(cv); return withDpi(b, xo.dpi || 0); });
      }).then(function (blob) { items.push({ name: itemName(name, e, fmt === 'jpeg' ? 'jpg' : fmt), blob: blob }); });
    }).then(function () { return items; });
  }
  function makeSvg(c, o, xo, name, docs) {
    return seq(docs, function (e) {
      var scale = Math.max(1, Math.min(2, o.scale || 1));
      return describe(c, e.d, { target: 'svg', scale: scale, quality: 0.92, background: !e.sel && !o.transparent }).then(function (plan) {
        return toSvgString(c, plan, name, xo.fonts !== false);
      }).then(function (svg) { return { name: itemName(name, e, 'svg'), blob: new Blob([svg], { type: 'image/svg+xml' }) }; });
    });
  }
  function makePdf(c, o, xo, name, docs) {
    var small = xo.pdfMode === 'small';
    var plans = [];
    return seq(docs, function (e) {
      var sz = pageSizePt(e.d), sx = sz.w / e.d.width;
      var dpi = small ? 110 : 300;
      return describe(c, e.d, { target: 'pdf', scale: dpi / 72 * sx, quality: small ? 0.7 : 0.92, flat: small, background: !e.sel }).then(function (plan) { plans.push({ plan: plan, sz: sz }); });
    }).then(function () { return toPdfBytes(c, plans, o); }).then(function (bytes) {
      var PS = window.LEStudioPanels;   /* links on layers (le-studio-links.js): page positions only match a whole page */
      return !docs[0].sel && PS && PS._pdfLinks ? PS._pdfLinks(bytes, docs.map(function (e) { return e.d; })) : bytes;
    }).then(function (bytes) { return [{ name: name + '.pdf', blob: new Blob([bytes], { type: 'application/pdf' }) }]; });
  }

  function make(c, o, xo, name) {
    xo = xo || {};
    if (!c.S.project) return Promise.resolve([]);
    var docs = pageDocs(c, o, xo);
    if (!docs) { c.toast('Select one or more layers first.'); return Promise.resolve([]); }
    name = c.safeName(name || (c.S.project && c.S.project.name) || 'design');
    if (o.format === 'svg') return makeSvg(c, o, xo, name, docs);
    if (o.format === 'pdf') return makePdf(c, o, xo, name, docs);
    return makeRaster(c, o, xo, name, docs);
  }
  function zipOf(items) {
    var files = [];
    return seq(items, function (it) { return it.blob.arrayBuffer().then(function (buf) { files.push({ name: it.name, data: new Uint8Array(buf) }); }); }).then(function () { return LE.zip(files); });
  }
  function run(c, o, xo, name) {
    return make(c, o, xo, name).then(function (items) {
      if (!items.length) return items;
      var base = c.safeName(name || (c.S.project && c.S.project.name) || 'design');
      var done = items.length === 1 ? Promise.resolve(items[0].blob).then(function (b) { c.download(b, items[0].name); return b; }) : zipOf(items).then(function (z) { c.download(z, base + '.zip'); return z; });
      return done.then(function (b) {
        try { LE.project.log('exported', c.S.project.id, { format: o.format, pages: items.length, bytes: b.size, more: true }); } catch (e) { /* the log is optional */ }
        return items;
      });
    });
  }

  window.LEStudioExportMore = {
    make: make, run: run, effectiveScale: effectiveScale, printSize: printSize, selectionDoc: selectionDoc,
    pngDpi: pngDpi, jpegDpi: jpegDpi, withDpi: withDpi,
    describe: function (c, d, opts) { return describe(c, d, opts); },
    svg: function (c, d, o) { return describe(c, d, { target: 'svg', scale: 2, quality: 0.92 }).then(function (plan) { return toSvgString(c, plan, (o && o.name) || 'Design', !o || o.fonts !== false); }); }
  };
})();

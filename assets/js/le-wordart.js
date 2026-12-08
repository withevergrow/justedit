/* JustEdit: Word art (LE.wordart). The registry and the shared helpers; every style is its own file,
   assets/js/wordart/<id>.js, fetched the first time it is used. Reference: docs/WORDART.md.

   A piece of word art is plain data, a flat spec:
     { kind: 'wordart', style: '<id>', v: 1, text: '...', ...the style's own keys (numbers, strings, booleans, colour lists) }
   LE.wordart.render(spec, { size, fast }) draws it on a canvas (transparent where there is no art). The same spec always
   gives the same picture. Nothing is sent anywhere: fonts and sample photos are this site's own files.

   A style registers itself with LE.wordart.define({ id, defaults, controls, presets, randomise, render }) (see docs/WORDART.md
   for the contract). The catalogue below lists the styles before their code is here, so menus and search cost nothing.
   Our own code. No DOM is needed until a style draws. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.wordart && LE.wordart.version) return;
  var doc = global.document;

  /* ---------- The catalogue: [id, name, one line, search words, [light, deep] tint] ---------- */
  var CATALOG = [
    ['rebus', 'Rebus puzzle', 'Words swapped for pictures, or hidden in how they sit', 'rebus puzzle picture riddle emoji pictogram word game brain teaser i love you', ['#FDE68A', '#D97706']],
    ['water', 'Water and glass', 'Glass drops that bend the words under them', 'water glass drop droplet liquid bubble lens refraction distort magnify gel pill chrome', ['#BAE6FD', '#0284C7']],
    ['brush', 'Brush lettering', 'Painted strokes with real bristle streaks', 'brush paint painted stroke lettering calligraphy acrylic oil marker handwritten ink', ['#BFDBFE', '#1D4ED8']],
    ['cutout', 'Photo in text', 'A photo that shows through the letters', 'cutout cut out photo image inside text mask knockout fill picture letters see through clipping', ['#A7F3D0', '#059669']],
    ['quote', 'Poster quote', 'Chunky script with an outline and a deep shadow', 'poster quote retro script lettering outline shadow 70s groovy sticker slogan motivation saying', ['#FED7AA', '#EA580C']],
    ['shapefit', 'Words in a shape', 'Words stretched to fill a heart, a cup or your own shape', 'shape fit fill words text calligram word cloud typography heart mountain glass silhouette draw blob polygon', ['#DDD6FE', '#7C3AED']],
    ['neon', 'Neon sign', 'Glowing tubes on a dark wall', 'neon sign glow light tube bar night open led lamp glowing', ['#F5D0FE', '#C026D3']],
    ['block3d', '3D block letters', 'Solid letters with depth and a long shadow', '3d block letters extrude depth isometric long shadow retro bold title pop chunky', ['#FECACA', '#DC2626']],
    ['foil', 'Foil and glitter', 'Gold, rose gold and holographic shine', 'foil glitter gold silver rose gold metallic shine sparkle holographic chrome luxury wedding festive', ['#FEF3C7', '#B45309']],
    ['sticker', 'Sticker letters', 'Bubble letters with a die-cut edge', 'sticker bubble letters die cut outline cute kids label name tag puffy cartoon comic', ['#FBCFE8', '#DB2777']]
  ].map(function (r) { return { id: r[0], name: r[1], desc: r[2], words: r[3], tint: r[4] }; });
  var CAT = {};
  CATALOG.forEach(function (c) { CAT[c.id] = c; });

  /* ---------- Small maths and colour ---------- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  /* A seeded random number source: rng(seed)() gives 0..1, the same run for the same seed. */
  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function hash(str) { var h = 2166136261; str = String(str); for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  /* Smooth value noise: noise(seed)(x, y) gives 0..1, continuous; fbm(seed, octaves)(x, y) layers it. */
  function noise(seed) {
    var s = (seed >>> 0) || 1;
    function at(ix, iy) { var h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ s; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
    return function (x, y) {
      var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      var u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
      return lerp(lerp(at(ix, iy), at(ix + 1, iy), u), lerp(at(ix, iy + 1), at(ix + 1, iy + 1), u), v);
    };
  }
  function fbm(seed, octaves) {
    var n = noise(seed), o = octaves || 4;
    return function (x, y) { var t = 0, a = 0.5, f = 1, w = 0; for (var i = 0; i < o; i++) { t += a * n(x * f, y * f); w += a; a *= 0.5; f *= 2; } return t / w; };
  }
  function hex(c) {
    c = String(c == null ? '' : c).trim();
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
    if (!m) return null;
    var h = m[1].length === 3 ? m[1].split('').map(function (x) { return x + x; }).join('') : m[1];
    return '#' + h.toUpperCase();
  }
  function rgb(c) { var h = hex(c) || '#808080'; return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function toHex(r, g, b) { function p(v) { v = Math.round(clamp(v, 0, 255)).toString(16); return v.length < 2 ? '0' + v : v; } return ('#' + p(r) + p(g) + p(b)).toUpperCase(); }
  function mix(a, b, t) { var x = rgb(a), y = rgb(b); return toHex(lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t)); }
  function lighten(c, t) { return mix(c, '#FFFFFF', t); }
  function darken(c, t) { return mix(c, '#000000', t); }
  function alpha(c, a) { var x = rgb(c); return 'rgba(' + x[0] + ',' + x[1] + ',' + x[2] + ',' + clamp(a, 0, 1) + ')'; }
  function lum(c) { var x = rgb(c).map(function (v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * x[0] + 0.7152 * x[1] + 0.0722 * x[2]; }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  /* A colour along a list of stops, t 0..1. */
  function ramp(colors, t) {
    if (!colors || !colors.length) return '#808080';
    if (colors.length === 1) return hex(colors[0]) || '#808080';
    t = clamp(t, 0, 1) * (colors.length - 1);
    var i = Math.min(colors.length - 2, Math.floor(t));
    return mix(colors[i], colors[i + 1], t - i);
  }

  /* ---------- Canvas ---------- */
  var MAX_SIDE = 4096;
  function canvas(w, h) {
    var c = doc.createElement('canvas');
    c.width = Math.max(1, Math.min(MAX_SIDE, Math.round(w)));
    c.height = Math.max(1, Math.min(MAX_SIDE, Math.round(h)));
    return c;
  }
  /* The box of the pixels that are not clear: { x, y, w, h }, or null for an empty canvas. */
  function inkBox(cv, threshold) {
    var w = cv.width, h = cv.height, d = cv.getContext('2d').getImageData(0, 0, w, h).data, th = threshold == null ? 8 : threshold;
    var x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (var y = 0; y < h; y++) {
      var row = y * w * 4 + 3;
      for (var x = 0; x < w; x++) if (d[row + x * 4] > th) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
  /* A copy cut down to its ink, with `pad` clear pixels around it. An empty canvas comes back as it is. */
  function trim(cv, pad) {
    var b = inkBox(cv);
    if (!b) return cv;
    pad = Math.max(0, Math.round(pad || 0));
    var out = canvas(b.w + pad * 2, b.h + pad * 2);
    out.getContext('2d').drawImage(cv, b.x, b.y, b.w, b.h, pad, pad, b.w, b.h);
    return out;
  }
  /* Draw a picture so it covers the box (centre crop), like object-fit: cover. fx, fy 0..1 move the focus. */
  function cover(ctx, img, x, y, w, h, fx, fy) {
    var iw = img.width || img.naturalWidth, ih = img.height || img.naturalHeight;
    if (!iw || !ih) return;
    var s = Math.max(w / iw, h / ih), sw = w / s, sh = h / s;
    ctx.drawImage(img, (iw - sw) * (fx == null ? 0.5 : fx), (ih - sh) * (fy == null ? 0.5 : fy), sw, sh, x, y, w, h);
  }

  /* ---------- Fonts: the library and the originals (LE.fonts), loaded on first use ---------- */
  var FALLBACK = { sans: 'Arial, Helvetica, sans-serif', serif: 'Georgia, "Times New Roman", serif', script: '"Segoe Script", "Brush Script MT", cursive' };
  var fontJobs = {}, curText = '';
  /* The characters of `text` outside plain ASCII, sorted and unique: they decide which slices of a family are fetched. */
  function extraChars(text) {
    var seen = {}, out = [];
    Array.from(String(text || '')).forEach(function (ch) { if (ch.charCodeAt(0) > 126 && !seen[ch] && out.length < 400) { seen[ch] = 1; out.push(ch); } });
    return out.sort().join('');
  }
  /* font(family, weight, italic, text) resolves once the face can be drawn on a canvas. It never rejects: an unknown family
     or a failed download leaves the fallback in the stack, so the art still draws. With words outside plain Latin (given, or
     the words of the spec being drawn), the slices those words need are fetched, and a library family is loaded for any
     script the family does not have (LE.fonts.prepare); css() then lists it, so Hindi or Arabic words in a Latin display
     face still draw. */
  function font(family, weight, italic, text) {
    weight = weight || 400;
    var extra = extraChars(text == null ? curText : text);
    var key = family + '|' + weight + '|' + (italic ? 1 : 0) + '|' + extra;
    if (fontJobs[key]) return fontJobs[key];
    var job = Promise.resolve(), F = LE.fonts;
    if (F && typeof F.load === 'function') {
      job = job.then(function () {
        if (extra && typeof F.prepare === 'function') return F.prepare(family, 'Ag ' + extra, { weight: weight, italic: !!italic });
        return F.load(family, { weights: [weight], italic: !!italic });
      }).catch(function () {});
    }
    job = job.then(function () {
      if (!doc.fonts || !doc.fonts.load) return null;
      return doc.fonts.load((italic ? 'italic ' : '') + weight + ' 48px "' + family + '"', 'Ag' + extra.slice(0, 40)).catch(function () {});
    }).then(function () { return true; });
    fontJobs[key] = job;
    return job;
  }
  /* The canvas font string: css(96, 'Anton', 400) → '400 96px "Anton", Arial, Helvetica, sans-serif'. A library family for
     a script the face lacks (found by font() above) comes before the generic fallback. */
  function css(px, family, weight, italic, kind) {
    var extra = '';
    try { extra = (LE.fonts && LE.fonts.fallbacks ? LE.fonts.fallbacks(family) : []).map(function (f) { return '"' + f + '", '; }).join(''); } catch (e) { extra = ''; }
    return (italic ? 'italic ' : '') + (weight || 400) + ' ' + Math.round(px * 100) / 100 + 'px "' + family + '", ' + extra + (FALLBACK[kind || 'sans'] || FALLBACK.sans);
  }
  function hasFont(family) { try { return !!(LE.fonts && LE.fonts.list && LE.fonts.list().some(function (f) { return (f.family || f) === family; })); } catch (e) { return false; } }
  /* What the font library knows of a family: { family, style ('sans' | 'serif' | 'display' | 'handwriting' | 'mono'),
     weights: [..], italic } or null. Works before the library index has loaded (the family names ship with le-fonts.js). */
  function fontInfo(family) {
    var F = LE.fonts, m = null;
    if (!family || !F) return null;
    try { m = F.find ? F.find(family) : null; } catch (e) { m = null; }
    if (!m && F.list) { try { m = F.list().filter(function (f) { return f.family === family; })[0] || null; } catch (e) { m = null; } }
    if (!m) return null;
    return { family: m.family, style: m.style || m.category || 'sans', weights: (m.weights && m.weights.length ? m.weights : [400]).slice().sort(function (a, b) { return a - b; }), italic: !!m.italic };
  }
  function nearest(list, w) { var best = list[0]; list.forEach(function (x) { if (Math.abs(x - w) < Math.abs(best - w)) best = x; }); return best; }
  /* face(family, own, fallback, want): how a style draws ANY family from the font library or the JustEdit originals.
       own       the style's own table of families it is tuned for ({ family: weight | { w, kind, ... } }); a family found
                 there keeps the style's own settings (entry: own[family]).
       fallback  the family to use when `family` is empty or unknown to the library (and not in `own`).
       want      the weight to aim for with any other family: 'heavy' (its boldest, up to 900), 'bold' (nearest 700),
                 'regular' (nearest 400), 'light' (its lightest) or a number.
     → { family, w (weight to ask for), kind ('sans' | 'serif' | 'script', for the canvas fallback), style, script (a
         flowing handwriting face), italic, entry (own[family] or null), known (in the library) } */
  function face(family, own, fallback, want) {
    own = own || {};
    var fam = typeof family === 'string' && family.trim() ? family.trim() : '';
    var info = fam ? fontInfo(fam) : null, entry = fam && Object.prototype.hasOwnProperty.call(own, fam) ? own[fam] : null;
    if (!entry && !info) { fam = fallback; entry = Object.prototype.hasOwnProperty.call(own, fam) ? own[fam] : null; info = fontInfo(fam); }
    var style = info ? info.style : 'sans', ws = info ? info.weights : [400], w;
    if (entry != null) w = typeof entry === 'number' ? entry : Array.isArray(entry) ? entry[0] : (entry.w || entry.weight || 400);
    else if (typeof want === 'number') w = nearest(ws, want);
    else if (want === 'light') w = ws[0];
    else if (want === 'regular') w = nearest(ws, 400);
    else if (want === 'bold') w = nearest(ws, 700);
    else w = ws.filter(function (x) { return x <= 900; }).pop() || ws[ws.length - 1];
    var kind = style === 'handwriting' ? 'script' : style === 'serif' ? 'serif' : 'sans';
    if (entry && typeof entry === 'object' && !Array.isArray(entry) && entry.kind) kind = entry.kind;
    if (Array.isArray(entry) && entry[1] && FALLBACK[entry[1]]) kind = entry[1];
    return { family: fam, w: w || 400, kind: kind, style: style, script: style === 'handwriting' || kind === 'script', italic: !!(entry && entry.italic), entry: entry, known: !!info || entry != null };
  }

  /* ---------- Pictures a spec can use (the "image" control): sample photos by name, and photos handed in this visit ---------- */
  var ROOT = (function () {
    var s = doc && doc.currentScript && doc.currentScript.src || '';
    var i = s.indexOf('assets/js/');
    return i >= 0 ? s.slice(0, i) : '../';
  })();
  var pics = {}, picJobs = {}, picN = 0;
  function loadImage(url) {
    return new Promise(function (resolve, reject) {
      var im = new Image();
      im.decoding = 'async';
      im.onload = function () { resolve(im); };
      im.onerror = function () { reject(new Error('That picture did not load.')); };
      im.src = url;
    });
  }
  var images = {
    /* put(canvasOrImage) → key ('mem:3'): a photo chosen in this visit. It lives in memory only. */
    put: function (pic, key) { key = key || 'mem:' + (++picN); pics[key] = pic; return key; },
    get: function (key) { return pics[key] || null; },
    /* 'sample:<name>' is assets/photos/collage/<name>.jpg (the collage pool, CC0 or CC BY, credits in its photos.json). */
    url: function (key) { var m = /^sample:([a-z0-9-]{1,40})$/.exec(String(key || '')); return m ? ROOT + 'assets/photos/collage/' + m[1] + '.jpg' : ''; },
    load: function (key) {
      if (!key) return Promise.resolve(null);
      if (pics[key]) return Promise.resolve(pics[key]);
      var u = images.url(key);
      if (!u) return Promise.resolve(null);
      if (!picJobs[key]) picJobs[key] = loadImage(u).then(function (im) { pics[key] = im; return im; }, function () { delete picJobs[key]; return null; });
      return picJobs[key];
    }
  };

  /* ---------- Styles ---------- */
  var defs = {}, jobs = {};
  var BAD = { __proto__: 1, constructor: 1, prototype: 1 };
  function define(def) {
    if (!def || !CAT[def.id] || typeof def.render !== 'function' || !def.defaults) throw new Error('LE.wordart.define: not a style');
    def.name = CAT[def.id].name;
    def.presets = (def.presets || []).filter(function (p) { return p && p.id && p.name; });
    defs[def.id] = def;
    return def;
  }
  function load(id) {
    if (!CAT[id]) return Promise.reject(new Error('Unknown word art style ' + id));
    if (defs[id]) return Promise.resolve(defs[id]);
    if (!jobs[id]) {
      jobs[id] = new Promise(function (resolve, reject) {
        var s = doc.createElement('script');
        s.src = ROOT + 'assets/js/wordart/' + id + '.js';
        s.onload = function () { if (defs[id]) resolve(defs[id]); else reject(new Error('That style did not load.')); };
        s.onerror = function () { delete jobs[id]; reject(new Error('That style did not download. Check your connection and try again.')); };
        doc.head.appendChild(s);
      });
    }
    return jobs[id];
  }
  function controlsOf(def, spec) { var c = typeof def.controls === 'function' ? def.controls(spec) : def.controls; return (c || []).filter(Boolean); }
  /* A clean spec: the style's defaults with the known keys of `partial` on top, each kept to the type of its default
     (numbers clamped to their slider, colours to hex, text capped). Unknown keys are dropped. */
  function clean(def, partial) {
    var out = { kind: 'wordart', style: def.id, v: 1 }, d = def.defaults, p = partial && typeof partial === 'object' ? partial : {};
    var ranges = {};
    controlsOf(def, Object.assign({}, d, p)).forEach(function (c) { if (c.type === 'range') ranges[c.id] = c; });
    Object.keys(d).forEach(function (k) {
      if (BAD[k]) return;
      var dv = d[k], v = Object.prototype.hasOwnProperty.call(p, k) ? p[k] : dv;
      if (typeof dv === 'number') { v = num(v, dv); if (ranges[k]) v = clamp(v, ranges[k].min, ranges[k].max); }
      else if (typeof dv === 'boolean') v = !!v;
      else if (typeof dv === 'string') { v = typeof v === 'string' ? v.slice(0, 4000) : dv; if (hex(dv) && !hex(v)) v = dv; }
      else if (Array.isArray(dv)) {
        v = Array.isArray(v) ? v.slice(0, 400) : dv.slice();
        if (dv.length && typeof dv[0] === 'string' && hex(dv[0])) { v = v.map(hex).filter(Boolean).slice(0, 12); if (!v.length) v = dv.slice(); }
        else v = JSON.parse(JSON.stringify(v));
      } else v = v == null ? dv : JSON.parse(JSON.stringify(v));
      out[k] = v;
    });
    return out;
  }
  /* spec(styleId, partial) → Promise<clean spec>. */
  function spec(id, partial) { return load(id).then(function (def) { return clean(def, partial); }); }
  function presetSpec(def, presetId) {
    var p = def.presets.filter(function (x) { return x.id === presetId; })[0];
    return clean(def, p ? Object.assign({}, def.defaults, p.spec) : null);
  }
  /* randomise(spec) → Promise<spec>: the style's own designed shuffle (the words are kept). */
  function randomise(sp, seed) {
    return load(sp.style).then(function (def) {
      var r = rng(seed || (1 + Math.floor(Math.random() * 2147483646)));
      var next = def.randomise ? def.randomise(Object.assign({}, sp), r) : {};
      return clean(def, Object.assign({}, sp, next || {}));
    });
  }
  /* render(spec, { size, fast }) → Promise<canvas>. size: the long edge in pixels the picture should come to (about 900 for a
     preview, up to 2400 for the page). fast: a preview while a slider moves; a style may skip its slowest pass. */
  function render(sp, opts) {
    opts = opts || {};
    return load(sp.style).then(function (def) {
      var s = clean(def, sp);
      var ctl = controlsOf(def, Object.assign({}, s, { more: true }));
      var keys = ctl.filter(function (c) { return c.type === 'image'; }).map(function (c) { return s[c.id]; });
      /* every typed word of the spec: font() fetches the slices (and other-script fallbacks) they need */
      var words = ctl.filter(function (c) { return c.type === 'text' && typeof s[c.id] === 'string'; }).map(function (c) { return s[c.id]; }).join(' ');
      return Promise.all(keys.map(images.load)).then(function () {
        var env = { size: clamp(Math.round(opts.size || 900), 64, MAX_SIDE), fast: !!opts.fast, W: W, image: images.get };
        curText = words;
        try { return Promise.resolve(def.render(s, env)); } finally { curText = ''; }
      }).then(function (cv) {
        if (!cv || !cv.getContext) throw new Error('That style drew nothing.');
        return cv;
      });
    });
  }

  var W = LE.wordart = {
    version: 1, catalog: CATALOG, info: function (id) { return CAT[id] || null; },
    define: define, load: load, get: function (id) { return defs[id] || null; }, controls: controlsOf,
    spec: spec, clean: clean, presetSpec: presetSpec, randomise: randomise, render: render, images: images,
    /* helpers for styles */
    clamp: clamp, lerp: lerp, num: num, rng: rng, hash: hash, noise: noise, fbm: fbm,
    hex: hex, rgb: rgb, toHex: toHex, mix: mix, lighten: lighten, darken: darken, alpha: alpha, lum: lum, contrast: contrast, ramp: ramp,
    canvas: canvas, inkBox: inkBox, trim: trim, cover: cover, loadImage: loadImage,
    font: font, css: css, hasFont: hasFont, face: face, fontInfo: fontInfo, root: ROOT, MAX_SIDE: MAX_SIDE
  };
})(typeof window !== 'undefined' ? window : this);

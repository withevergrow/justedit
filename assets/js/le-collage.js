/* Collage data: the style catalogue loader plus the pure geometry the builder and agents use.
   Nothing here touches the DOM. Layouts are generated, not hard-coded, so any photo count works.

   A layout is { id, name, cells: [[x, y, w, h], ...] } in 0..1 units of the content box
   (the page minus the outer margin). rects() turns a collage meta block into page pixels:
   interior cell edges are inset by spacing / 2, so every gap is exactly `spacing`. */
(function () {
  'use strict';

  var CACHE = 'le-assets-v1';
  var DIR = 'assets/data/collages/';
  var indexData = null;
  var indexFlight = null;
  var photoData = null;
  var photoFlight = null;
  var packs = {};
  var flights = {};

  function base() {
    var root = document.documentElement.getAttribute('data-root') || '';
    if (root && root.charAt(root.length - 1) !== '/') root += '/';
    return root;
  }

  function abs(rel) {
    return new URL(base() + String(rel || '').replace(/^\//, ''), document.baseURI).href;
  }

  function readJson(rel) {
    var href = abs(rel);
    function fromNet() {
      return fetch(href).then(function (res) {
        if (!res.ok) throw new Error('Collage data failed (' + res.status + ')');
        var copy = res.clone();
        var put = window.caches
          ? caches.open(CACHE).then(function (cache) { return cache.put(href, copy); }).catch(function () {})
          : Promise.resolve();
        return put.then(function () { return res.json(); });
      });
    }
    if (!window.caches) return fromNet();
    return caches.open(CACHE).then(function (cache) {
      return cache.match(href).then(function (hit) { return hit ? hit.json() : fromNet(); });
    }).catch(fromNet);
  }

  function index() {
    if (indexData) return Promise.resolve(indexData);
    if (indexFlight) return indexFlight;
    indexFlight = readJson(DIR + 'index.json').then(function (data) {
      indexData = data;
      indexFlight = null;
      return data;
    }, function (err) {
      indexFlight = null;
      throw err;
    });
    return indexFlight;
  }

  function loadStyle(id) {
    var key = String(id || '');
    if (!/^[a-z0-9-]{1,48}$/.test(key)) return Promise.reject(new Error('Unknown collage style'));
    if (packs[key]) return Promise.resolve(packs[key]);
    if (flights[key]) return flights[key];
    flights[key] = index().then(function () {
      return readJson(DIR + key + '.json');
    }).then(function (data) {
      packs[key] = data;
      delete flights[key];
      return data;
    }, function (err) {
      delete flights[key];
      throw err;
    });
    return flights[key];
  }

  function photos() {
    if (photoData) return Promise.resolve(photoData);
    if (photoFlight) return photoFlight;
    photoFlight = readJson(DIR + 'photos.json').then(function (data) {
      photoData = data;
      photoFlight = null;
      return data;
    }, function (err) {
      photoFlight = null;
      throw err;
    });
    return photoFlight;
  }

  /* ---------- Geometry ---------- */

  var ASPECTS = [
    { id: '1:1', name: 'Square', w: 1080, h: 1080 },
    { id: '4:5', name: 'Portrait', w: 1080, h: 1350 },
    { id: '9:16', name: 'Story', w: 1080, h: 1920 },
    { id: '16:9', name: 'Wide', w: 1920, h: 1080 },
    { id: '3:2', name: 'Photo', w: 1800, h: 1200 },
    { id: '2:3', name: 'Poster', w: 1200, h: 1800 }
  ];
  var MAX_CELLS = 20;
  var DEFAULTS = { spacing: 16, margin: 24, radius: 0, border: { width: 0, color: '#FFFFFF' } };

  function r4(v) { return Math.round(v * 1e4) / 1e4; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }

  function aspectFor(w, h) {
    for (var i = 0; i < ASPECTS.length; i++) {
      if (Math.abs(ASPECTS[i].w / ASPECTS[i].h - w / h) < 0.01) return ASPECTS[i].id;
    }
    return 'custom';
  }

  /* Rows of equal height; counts[i] cells in row i. Transposed for columns. */
  function rowsCells(counts) {
    var out = [];
    var R = counts.length;
    counts.forEach(function (k, r) {
      for (var i = 0; i < k; i++) out.push([i / k, r / R, 1 / k, 1 / R]);
    });
    return out;
  }
  function transpose(cells) { return cells.map(function (c) { return [c[1], c[0], c[3], c[2]]; }); }
  function stripCells(n, x, y, w, h, along) {
    /* Fills a box with n cells in one line, or two lines when n > 3. */
    var out = [];
    var lines = n > 3 ? 2 : 1;
    var first = Math.ceil(n / lines);
    for (var l = 0; l < lines; l++) {
      var k = l === 0 ? first : n - first;
      for (var i = 0; i < k; i++) {
        if (along === 'x') out.push([x + w * i / k, y + h * l / lines, w / k, h / lines]);
        else out.push([x + w * l / lines, y + h * i / k, w / lines, h / k]);
      }
    }
    return out;
  }
  function heroCells(n, side, frac) {
    var rest = n - 1;
    if (side === 'l') return [[0, 0, frac, 1]].concat(stripCells(rest, frac, 0, 1 - frac, 1, 'y'));
    if (side === 'r') return [[1 - frac, 0, frac, 1]].concat(stripCells(rest, 0, 0, 1 - frac, 1, 'y'));
    if (side === 't') return [[0, 0, 1, frac]].concat(stripCells(rest, 0, frac, 1, 1 - frac, 'x'));
    return [[0, 1 - frac, 1, frac]].concat(stripCells(rest, 0, 0, 1, 1 - frac, 'x'));
  }
  function seeded(seed) {
    var a = (seed * 2654435761) >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /* Guillotine mosaic: split the longer side, with a seeded ratio wobble. */
  function mosaicCells(n, seed, ar) {
    var rnd = seeded(seed + n * 31);
    var out = [];
    (function split(x, y, w, h, k) {
      if (k <= 1) { out.push([x, y, w, h]); return; }
      var a = Math.floor(k / 2);
      if (k > 2 && rnd() < 0.5) a = Math.ceil(k / 2);
      if (k === 3 && rnd() < 0.6) a = 1;
      var t = a / k + (rnd() - 0.5) * 0.18;
      t = clamp(t, 0.28, 0.72);
      if (w * ar >= h) { split(x, y, w * t, h, a); split(x + w * t, y, w * (1 - t), h, k - a); }
      else { split(x, y, w, h * t, a); split(x, y + h * t, w, h * (1 - t), k - a); }
    })(0, 0, 1, 1, n);
    return out;
  }
  function balanced(n, r, extraLast) {
    var b = Math.floor(n / r), e = n % r;
    var out = [];
    for (var i = 0; i < r; i++) out.push(b + ((extraLast ? i >= r - e : i < e) ? 1 : 0));
    return out;
  }
  function clean(cells) { return cells.map(function (c) { return [r4(c[0]), r4(c[1]), r4(c[2]), r4(c[3])]; }); }
  function sig(cells) {
    return cells.map(function (c) { return c.map(function (v) { return Math.round(v * 200); }).join(','); }).sort().join('|');
  }
  /* Lower is better: cells close to the photos' usual 4:3..3:4 shapes, and similar sizes. */
  function score(cells, ar) {
    var s = 0, areas = [];
    cells.forEach(function (c) {
      var a = (c[2] * ar) / c[3];
      s += Math.abs(Math.log(a));
      areas.push(c[2] * c[3]);
    });
    var mean = areas.reduce(function (p, v) { return p + v; }, 0) / areas.length;
    var dev = areas.reduce(function (p, v) { return p + Math.abs(v - mean); }, 0) / areas.length / mean;
    return s / cells.length + dev * 0.25;
  }

  /* Parses a layout id back into cells, so a document (or an agent) can name a layout only. */
  function fromId(id, n, ar) {
    var m = /^(r|c)-([\d.]+)$/.exec(id || '');
    if (m) {
      var counts = m[2].split('.').map(Number).filter(function (v) { return v > 0 && v <= 8; });
      var total = counts.reduce(function (p, v) { return p + v; }, 0);
      if (!counts.length || (n && total !== n)) return null;
      var cells = rowsCells(counts);
      return m[1] === 'c' ? transpose(cells) : cells;
    }
    m = /^h-([lrtb])-(\d+)$/.exec(id || '');
    if (m && n >= 2) return heroCells(n, m[1], clamp(Number(m[2]) / 100, 0.4, 0.8));
    m = /^m-(\d+)$/.exec(id || '');
    if (m && n >= 2) return mosaicCells(n, Number(m[1]), ar || 1);
    return null;
  }

  function layoutName(id) {
    var m = /^(r|c)-([\d.]+)$/.exec(id);
    if (m) {
      var parts = m[2].split('.');
      if (parts.length === 1) return m[1] === 'r' ? (parts[0] === '1' ? 'Single' : 'One row') : 'One column';
      var even = parts.every(function (p) { return p === parts[0]; });
      if (even) return (m[1] === 'r' ? parts.length + ' × ' + parts[0] : parts[0] + ' × ' + parts.length) + ' grid';
      return (m[1] === 'r' ? 'Rows ' : 'Columns ') + parts.join('·');
    }
    m = /^h-([lrtb])/.exec(id);
    if (m) return 'Hero ' + ({ l: 'left', r: 'right', t: 'top', b: 'bottom' })[m[1]];
    if (/^m-/.test(id)) return 'Mosaic ' + id.slice(2);
    return 'Layout';
  }

  /* Every sensible layout for n photos on a page of aspect ar (= width / height), best first. */
  function layouts(n, ar) {
    n = clamp(Math.round(num(n, 1)), 1, MAX_CELLS);
    ar = num(ar, 1) || 1;
    var cand = [];
    function add(id, cells) { if (cells && cells.length === n) cand.push({ id: id, cells: clean(cells) }); }
    if (n === 1) return [{ id: 'r-1', name: 'Single', cells: [[0, 0, 1, 1]] }];
    for (var r = 1; r <= Math.min(n, 6); r++) {
      [false, true].forEach(function (last) {
        var counts = balanced(n, r, last);
        if (counts.some(function (k) { return k > 6; })) return;
        add('r-' + counts.join('.'), rowsCells(counts));
        add('c-' + counts.join('.'), transpose(rowsCells(counts)));
      });
    }
    if (n >= 3 && n <= 9) {
      ['l', 'r', 't', 'b'].forEach(function (s) { add('h-' + s + '-62', heroCells(n, s, 0.62)); });
    }
    if (n === 2) { add('h-l-62', heroCells(2, 'l', 0.62)); add('h-t-62', heroCells(2, 't', 0.62)); }
    if (n >= 3) for (var sd = 1; sd <= 4; sd++) add('m-' + sd, mosaicCells(n, sd, ar));
    var seen = {};
    var uniq = cand.filter(function (c) { var k = sig(c.cells); if (seen[k]) return false; seen[k] = 1; return true; });
    uniq.forEach(function (c) { c.score = score(c.cells, ar); c.name = layoutName(c.id); });
    var grids = uniq.filter(function (c) { return /^[rc]-/.test(c.id); }).sort(function (a, b) { return a.score - b.score; });
    var heroes = uniq.filter(function (c) { return /^h-/.test(c.id); }).sort(function (a, b) { return a.score - b.score; });
    var mosaics = uniq.filter(function (c) { return /^m-/.test(c.id); }).sort(function (a, b) { return a.score - b.score; });
    /* Best grid first, then interleave families so the first row of the chooser shows variety. */
    var out = [];
    var lists = [grids, heroes, mosaics];
    var guard = 0;
    while (out.length < 16 && guard++ < 40) {
      var took = false;
      lists.forEach(function (l) { if (l.length && out.length < 16) { out.push(l.shift()); took = true; } });
      if (!took) break;
    }
    return out.map(function (c) { return { id: c.id, name: c.name, cells: c.cells }; });
  }

  function layoutFor(id, n, ar) {
    var list = layouts(n, ar);
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    var cells = fromId(id, n, ar);
    if (cells) return { id: id, name: layoutName(id), cells: clean(cells) };
    return list[0];
  }

  /* Meta block → page-pixel rects, one per cell. */
  function rects(meta, W, H) {
    meta = meta || {};
    var m = clamp(num(meta.margin, DEFAULTS.margin), 0, Math.min(W, H) * 0.4);
    var g = clamp(num(meta.spacing, DEFAULTS.spacing), 0, Math.min(W, H) * 0.3);
    var cw = W - m * 2, ch = H - m * 2;
    var cells = meta.cells || [];
    var e = 1e-3;
    return cells.map(function (c) {
      var x0 = m + c[0] * cw + (c[0] > e ? g / 2 : 0);
      var y0 = m + c[1] * ch + (c[1] > e ? g / 2 : 0);
      var x1 = m + (c[0] + c[2]) * cw - (c[0] + c[2] < 1 - e ? g / 2 : 0);
      var y1 = m + (c[1] + c[3]) * ch - (c[1] + c[3] < 1 - e ? g / 2 : 0);
      return { x: Math.round(x0 * 100) / 100, y: Math.round(y0 * 100) / 100, w: Math.max(8, Math.round((x1 - x0) * 100) / 100), h: Math.max(8, Math.round((y1 - y0) * 100) / 100) };
    });
  }

  /* Cover crop of an iw×ih image into a W×H frame, centred on focal (0..1). */
  function coverCrop(iw, ih, W, H, focal) {
    focal = focal || { x: 0.5, y: 0.5 };
    var A = iw / ih, T = W / H;
    var c = { x: 0, y: 0, w: 1, h: 1 };
    if (A > T) { c.w = T / A; c.x = clamp(focal.x - c.w / 2, 0, 1 - c.w); }
    else { c.h = A / T; c.y = clamp(focal.y - c.h / 2, 0, 1 - c.h); }
    return { x: r6(c.x), y: r6(c.y), w: r6(c.w), h: r6(c.h) };
  }
  function r6(n) { return Math.round(n * 1e6) / 1e6; }
  /* Keeps a crop's centre and zoom when its frame changes shape (layout, spacing, replace). */
  function refitCrop(crop, iw, ih, W, H) {
    crop = crop || { x: 0, y: 0, w: 1, h: 1 };
    if (!iw || !ih || !W || !H) return { x: crop.x, y: crop.y, w: crop.w, h: crop.h };
    var oldA = (crop.w * iw) / (crop.h * ih);
    var oldCover = coverCrop(iw, ih, oldA, 1);
    var zoom = Math.max(1, Math.min(oldCover.w / crop.w, oldCover.h / crop.h) || 1);
    var cover = coverCrop(iw, ih, W, H);
    var w = cover.w / zoom, h = cover.h / zoom;
    var cx = crop.x + crop.w / 2, cy = crop.y + crop.h / 2;
    return { x: r6(clamp(cx - w / 2, 0, 1 - w)), y: r6(clamp(cy - h / 2, 0, 1 - h)), w: r6(w), h: r6(h) };
  }

  /* Template (catalogue style) → ordered placement list in page pixels. Pure: no scene calls. */
  function templateItems(tpl, W, H) {
    var sx = W / (tpl.w || W), sy = H / (tpl.h || H);
    var smin = Math.min(sx, sy) || 1;
    var items = [];
    (tpl.slots || []).forEach(function (slot, i) {
      var z = slot.z == null ? i : slot.z;
      var box = { x: (slot.x || 0) * sx, y: (slot.y || 0) * sy, w: Math.max(8, (slot.w || 100) * sx), h: Math.max(8, (slot.h || 100) * sy) };
      items.push({ z: z, kind: 'slot', slot: slot, i: i, box: box, k: smin });
      if (typeof slot.caption === 'string' && slot.caption) {
        var size = Math.max(16, Math.min(box.h * 0.09, 46));
        items.push({ z: z + 0.4, kind: 'decor', spec: {
          type: 'text', text: String(slot.caption), font: 'Caveat', weight: 700, size: size, align: 'center', color: '#2A1F0A',
          name: 'Caption', x: box.x, y: box.y + box.h - size * 1.45, w: box.w, h: size * 1.5
        } });
      } else if (slot.caption && typeof slot.caption === 'object') items.push({ z: z + 0.4, kind: 'decor', spec: scaleDecor(slot.caption, tpl, sx, sy) });
    });
    (tpl.decor || []).forEach(function (spec, i) { items.push({ z: spec.z == null ? 80 + i : spec.z, kind: 'decor', spec: scaleDecor(spec, tpl, sx, sy) }); });
    items.sort(function (a, b) { return a.z - b.z; });
    return items;
  }
  function scaleDecor(spec, tpl, sx, sy) {
    var o = JSON.parse(JSON.stringify(spec || {}));
    var smin = Math.min(sx, sy) || 1;
    if (o.type === 'text') {
      if (o.w == null) o.w = Math.min(tpl.w * 0.84, (o.size || 48) * String(o.text || 'Text').length * 0.62);
      var lines = String(o.text || ' ').split('\n').length;
      if (o.h == null) o.h = Math.ceil(lines * (o.size || 32) * (o.lineHeight || 1.2) * 1.15);
      if (o.x == null && o.abs) o.x = o.abs.x;
      if (o.y == null && o.abs) o.y = o.abs.y;
      if (o.x == null) o.x = (tpl.w - o.w) / 2 + (o.dx || 0);
      if (o.y == null) o.y = (tpl.h - o.h) / 2 + (o.dy || 0);
    }
    delete o.abs; delete o.dx; delete o.dy; delete o.z; delete o.build;
    if (typeof o.x === 'number') o.x *= sx;
    if (typeof o.y === 'number') o.y *= sy;
    if (typeof o.w === 'number') o.w = Math.max(4, o.w * sx);
    if (typeof o.h === 'number') o.h = Math.max(4, o.h * sy);
    if (typeof o.size === 'number') o.size = Math.max(8, o.size * smin);
    if (typeof o.radius === 'number') o.radius *= smin;
    if (typeof o.letterSpacing === 'number') o.letterSpacing *= smin;
    if (o.stroke && o.stroke.width) o.stroke = Object.assign({}, o.stroke, { width: o.stroke.width * smin });
    if (o.border && o.border.width) o.border = Object.assign({}, o.border, { width: o.border.width * smin });
    if (o.shadow) o.shadow = Object.assign({}, o.shadow, { blur: (o.shadow.blur || 0) * smin, x: (o.shadow.x || 0) * smin, y: (o.shadow.y || 0) * smin });
    if (o.background && o.background.padding) o.background = Object.assign({}, o.background, { padding: o.background.padding * smin });
    if (o.params && typeof o.params.radius === 'number') o.params = Object.assign({}, o.params, { radius: o.params.radius * smin });
    return o;
  }

  /* Decodes the compact slot art the index carries: "x,y,w,h[,rot][,m]" in % of the page, ';'-joined. */
  function artSlots(str) {
    if (typeof str !== 'string' || !str) return [];
    return str.split(';').slice(0, 40).map(function (p) {
      var a = p.split(',');
      return { x: num(a[0], 0) / 100, y: num(a[1], 0) / 100, w: num(a[2], 10) / 100, h: num(a[3], 10) / 100, rot: num(a[4], 0), mask: a[5] || '' };
    });
  }

  /* ---------- Styles ----------
     A style is a look plus a layout function that takes any photo count in min..max. place(meta, W, H, opts) turns a
     collage meta block into page-pixel frames for the photos (with rotation, mask paths, borders, shadows) and the
     style's own decor layers (print cards, film bands, tape, titles). Pure: the studio applies the result. */
  function r2(v) { return Math.round(v * 100) / 100; }
  function pathOf(pts, ox, oy) {
    if (!pts || pts.length < 3) return '';
    return pts.map(function (p, i) { return (i ? 'L' : 'M') + r2(p[0] - ox) + ' ' + r2(p[1] - oy); }).join('') + 'Z';
  }
  /* Sutherland–Hodgman: any polygon against an axis-aligned box. */
  function clipPoly(pts, x0, y0, x1, y1) {
    function edge(list, inside, cross) {
      var out = [];
      for (var i = 0; i < list.length; i++) {
        var cur = list[i], prev = list[(i + list.length - 1) % list.length];
        var ci = inside(cur), pi = inside(prev);
        if (ci) { if (!pi) out.push(cross(prev, cur)); out.push(cur); } else if (pi) out.push(cross(prev, cur));
      }
      return out;
    }
    function atX(x) { return function (a, b) { var t = (x - a[0]) / ((b[0] - a[0]) || 1e-9); return [x, a[1] + (b[1] - a[1]) * t]; }; }
    function atY(y) { return function (a, b) { var t = (y - a[1]) / ((b[1] - a[1]) || 1e-9); return [a[0] + (b[0] - a[0]) * t, y]; }; }
    var o = pts;
    o = edge(o, function (p) { return p[0] >= x0; }, atX(x0)); if (!o.length) return o;
    o = edge(o, function (p) { return p[0] <= x1; }, atX(x1)); if (!o.length) return o;
    o = edge(o, function (p) { return p[1] >= y0; }, atY(y0)); if (!o.length) return o;
    return edge(o, function (p) { return p[1] <= y1; }, atY(y1));
  }
  function bboxOf(pts) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    pts.forEach(function (p) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); });
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  function areaOf(pts) {
    var a = 0;
    for (var i = 0; i < pts.length; i++) { var p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }
    return Math.abs(a / 2);
  }
  function heartPoly(x, y, w, h) {
    var raw = [];
    for (var i = 0; i < 96; i++) {
      var t = i / 96 * Math.PI * 2;
      raw.push([16 * Math.pow(Math.sin(t), 3), -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]);
    }
    var b = bboxOf(raw);
    return raw.map(function (p) { return [x + (p[0] - b.x) / b.w * w, y + (p[1] - b.y) / b.h * h]; });
  }
  /* Horizontal extent of a polygon at height yy (outermost crossings). */
  function spanAt(pts, yy) {
    var lo = 1e9, hi = -1e9;
    for (var i = 0; i < pts.length; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length];
      if ((a[1] - yy) * (b[1] - yy) > 0 || a[1] === b[1]) continue;
      var x = a[0] + (b[0] - a[0]) * (yy - a[1]) / (b[1] - a[1]);
      lo = Math.min(lo, x); hi = Math.max(hi, x);
    }
    return hi > lo ? [lo, hi] : null;
  }
  function hexPoly(x, y, w, h) { return [[x + w / 2, y], [x + w, y + h / 4], [x + w, y + h * 3 / 4], [x + w / 2, y + h], [x, y + h * 3 / 4], [x, y + h / 4]]; }
  function shrinkPoly(pts, d) {
    var b = bboxOf(pts), cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    var s = Math.max(0.05, 1 - (2 * d) / Math.max(1, Math.min(b.w, b.h)));
    return pts.map(function (p) { return [cx + (p[0] - cx) * s, cy + (p[1] - cy) * s]; });
  }
  function rotPt(dx, dy, deg) {
    var a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return [dx * c - dy * s, dx * s + dy * c];
  }
  /* Cells in 0..1 of a box → pixel rects with every interior gap exactly g (the rects() rule, for any box). */
  function tiledBox(cells, box, g) {
    var e = 1e-3;
    return cells.map(function (c) {
      var x0 = box.x + c[0] * box.w + (c[0] > e ? g / 2 : 0);
      var y0 = box.y + c[1] * box.h + (c[1] > e ? g / 2 : 0);
      var x1 = box.x + (c[0] + c[2]) * box.w - (c[0] + c[2] < 1 - e ? g / 2 : 0);
      var y1 = box.y + (c[1] + c[3]) * box.h - (c[1] + c[3] < 1 - e ? g / 2 : 0);
      return { x: x0, y: y0, w: Math.max(8, x1 - x0), h: Math.max(8, y1 - y0) };
    });
  }
  function seedOf(variant) { var m = /(\d+)$/.exec(variant || ''); return m ? Number(m[1]) : 1; }
  /* Free (overlapping, rotated) items: scale and centre the group so its rotated bounds fill the content box. */
  function fitFree(items, C, grow) {
    if (!items.length) return items;
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    items.forEach(function (it) {
      var a = Math.abs(it.rot * Math.PI / 180);
      var hw = (it.w * Math.cos(a) + it.h * Math.sin(a)) / 2, hh = (it.w * Math.sin(a) + it.h * Math.cos(a)) / 2;
      x0 = Math.min(x0, it.cx - hw); x1 = Math.max(x1, it.cx + hw); y0 = Math.min(y0, it.cy - hh); y1 = Math.max(y1, it.cy + hh);
    });
    var s = Math.min(C.w / (x1 - x0), C.h / (y1 - y0));
    if (!grow) s = Math.min(1, s);
    var bx = (x0 + x1) / 2, by = (y0 + y1) / 2, ox = C.x + C.w / 2, oy = C.y + C.h / 2;
    return items.map(function (it) {
      var o = Object.assign({}, it, { cx: ox + (it.cx - bx) * s, cy: oy + (it.cy - by) * s, w: it.w * s, h: it.h * s });
      if (it.inner) o.inner = { dx: it.inner.dx * s, dy: it.inner.dy * s, w: it.inner.w * s, h: it.inner.h * s };
      return o;
    });
  }
  function bestRows(n, cw, ch, cellAr) {
    /* Rows × columns for n items of aspect cellAr (w/h) in a cw × ch box: the biggest item size wins. */
    var best = { R: 1, size: 0 };
    for (var R = 1; R <= n; R++) {
      var cols = Math.ceil(n / R);
      var hh = Math.min(ch / R, cw / cols / cellAr);
      if (hh > best.size + 0.5) best = { R: R, size: hh };
    }
    return best;
  }
  function v(list) { return list.map(function (p) { return { id: p[0], name: p[1] }; }); }
  function gridVariants(n, ar) { return layouts(n, ar).map(function (l) { return { id: l.id, name: l.name }; }); }
  function shadowFor(s, k) {
    s = num(s, 0);
    if (!(s > 0)) return null;
    return { color: 'rgba(28,20,12,' + r2(0.16 + 0.24 * s) + ')', blur: r2((10 + 34 * s) * k), x: 0, y: r2((3 + 14 * s) * k) };
  }

  var PAPER = '#F4EFE7';
  var STYLES = [];
  var STYLE_MAP = {};
  function def(s) {
    s.hide = s.hide || {};
    STYLES.push(s);
    STYLE_MAP[s.id] = s;
  }
  function gridLike(ctx) {
    var lay = layoutFor(ctx.variant, ctx.n, ctx.ar);
    return { cells: lay.cells, layout: lay.id, photos: tiledBox(lay.cells, ctx.C, ctx.g) };
  }

  def({ id: 'grid', name: 'Classic', group: 'Grids', min: 1, max: 20, tiled: true,
    look: { spacing: 16, margin: 24, radius: 0, bg: '#FFFFFF' },
    variants: gridVariants, layout: gridLike });
  def({ id: 'seamless', name: 'Seamless', group: 'Grids', min: 2, max: 20, tiled: true,
    look: { spacing: 0, margin: 0, radius: 0, bg: '#FFFFFF' },
    variants: gridVariants, layout: gridLike });
  def({ id: 'soft', name: 'Soft tiles', group: 'Grids', min: 1, max: 16, tiled: true,
    look: { spacing: 18, margin: 18, radius: 28, bg: '#F2EEE8' },
    variants: gridVariants, layout: gridLike });
  def({ id: 'mosaic', name: 'Mosaic', group: 'Grids', min: 3, max: 20, tiled: true,
    look: { spacing: 10, margin: 10, radius: 6, bg: '#FFFFFF' },
    variants: function (n) {
      var out = [], seen = {};
      for (var s = 1; s <= 8 && out.length < 6; s++) { var k = sig(mosaicCells(n, s, 1)); if (!seen[k]) { seen[k] = 1; out.push({ id: 'm-' + s, name: 'Mosaic ' + (out.length + 1) }); } }
      return out;
    },
    layout: function (ctx) {
      var cells = clean(mosaicCells(ctx.n, seedOf(ctx.variant), ctx.C.w / ctx.C.h));
      return { cells: cells, photos: tiledBox(cells, ctx.C, ctx.g) };
    } });

  function justifiedCells(n, R, aspects) {
    var counts = balanced(n, R), idx = 0, rows = [];
    counts.forEach(function (k) { var row = []; for (var i = 0; i < k; i++) row.push(clamp(num(aspects[idx++], 1.33), 0.3, 4)); rows.push(row); });
    var hs = rows.map(function (row) { return 1 / row.reduce(function (p, a) { return p + a; }, 0); });
    var tot = hs.reduce(function (p, q) { return p + q; }, 0);
    var out = [], y = 0;
    rows.forEach(function (row, r) {
      var sum = row.reduce(function (p, a) { return p + a; }, 0), x = 0, h = hs[r] / tot;
      row.forEach(function (a) { out.push([x, y, a / sum, h]); x += a / sum; });
      y += h;
    });
    return { cells: clean(out) };
  }
  def({ id: 'justified', name: 'Justified', group: 'Grids', min: 2, max: 20, tiled: true,
    look: { spacing: 8, margin: 8, radius: 4, bg: '#FFFFFF' },
    variants: function (n, ar, aspects) {
      /* Best first: the row count whose natural height (photos at their own shapes) is closest to the page's. */
      var list = [], car = ar || 1;
      for (var R = 1; R <= Math.min(n, 7); R++) {
        var counts = balanced(n, R), idx = 0, tot = 0;
        counts.forEach(function (k) { var sum = 0; for (var i = 0; i < k; i++) sum += clamp(num((aspects || [])[idx++], 1.33), 0.3, 4); tot += 1 / sum; });
        list.push({ id: 'j-' + R, name: R + (R === 1 ? ' row' : ' rows'), s: Math.abs(Math.log(tot * car)) });
      }
      list.sort(function (a, b) { return a.s - b.s; });
      return list.map(function (it) { return { id: it.id, name: it.name }; });
    },
    layout: function (ctx) {
      var R = clamp(seedOf(ctx.variant), 1, ctx.n);
      var cells = justifiedCells(ctx.n, R, ctx.aspects).cells;
      return { cells: cells, photos: tiledBox(cells, ctx.C, ctx.g) };
    } });

  function masonryCells(n, k, aspects) {
    var cols = [], hs = [];
    for (var i = 0; i < k; i++) { cols.push([]); hs.push(0); }
    for (var j = 0; j < n; j++) {
      var a = clamp(num(aspects[j], 1.33), 0.4, 2.6), c = 0;
      for (var q = 1; q < k; q++) if (hs[q] < hs[c] - 1e-9) c = q;
      cols[c].push(1 / a); hs[c] += 1 / a;
    }
    var out = [], natural = [];
    cols.forEach(function (col, ci) {
      var y = 0, tot = hs[ci] || 1;
      natural.push(tot);
      col.forEach(function (h) { out.push({ c: [ci / k, y / tot, 1 / k, h / tot] }); y += h; });
    });
    /* Photos keep their order: the i-th photo gets the i-th placed cell. */
    var order = [], ptr = cols.map(function () { return 0; });
    var starts = [], acc = 0;
    cols.forEach(function (col) { starts.push(acc); acc += col.length; });
    var hs2 = cols.map(function () { return 0; });
    for (var p = 0; p < n; p++) {
      var a2 = clamp(num(aspects[p], 1.33), 0.4, 2.6), cc = 0;
      for (var q2 = 1; q2 < k; q2++) if (hs2[q2] < hs2[cc] - 1e-9) cc = q2;
      hs2[cc] += 1 / a2;
      order.push(out[starts[cc] + ptr[cc]].c);
      ptr[cc]++;
    }
    return { cells: clean(order), natural: natural };
  }
  def({ id: 'masonry', name: 'Masonry', group: 'Grids', min: 3, max: 20, tiled: true,
    look: { spacing: 12, margin: 12, radius: 12, bg: '#F5F4F1' },
    variants: function (n, ar, aspects) {
      var list = [];
      for (var k = 2; k <= Math.min(5, n - 1); k++) {
        var mc = masonryCells(n, k, aspects || []);
        var want = k / (ar || 1);
        var s = mc.natural.reduce(function (p, h) { return p + Math.abs(Math.log(h / want)); }, 0) / k;
        list.push({ id: 'k-' + k, name: k + ' columns', s: s });
      }
      list.sort(function (a, b) { return a.s - b.s; });
      return list.map(function (it) { return { id: it.id, name: it.name }; });
    },
    layout: function (ctx) {
      var k = clamp(seedOf(ctx.variant), 2, Math.max(2, ctx.n - 1));
      var cells = masonryCells(ctx.n, k, ctx.aspects).cells;
      return { cells: cells, photos: tiledBox(cells, ctx.C, ctx.g) };
    } });

  def({ id: 'hero', name: 'Hero', group: 'Layouts', min: 2, max: 10, tiled: true,
    look: { spacing: 12, margin: 12, radius: 10, bg: '#FFFFFF' },
    variants: function (n, ar) {
      var sides = ar >= 1.15 ? ['l', 'r', 't', 'b'] : ['t', 'b', 'l', 'r'];
      var names = { l: 'Hero left', r: 'Hero right', t: 'Hero top', b: 'Hero bottom' };
      return sides.map(function (s) { return { id: 'h-' + s + '-64', name: names[s] }; });
    },
    layout: function (ctx) {
      var m = /^h-([lrtb])-(\d+)$/.exec(ctx.variant || '') || [0, 't', 64];
      var cells = clean(heroCells(ctx.n, m[1], clamp(Number(m[2]) / 100, 0.4, 0.8)));
      return { cells: cells, photos: tiledBox(cells, ctx.C, ctx.g) };
    } });

  function lineCells(k, x, y, w, h, vertical) {
    var out = [];
    for (var i = 0; i < k; i++) out.push(vertical ? [x, y + h * i / k, w, h / k] : [x + w * i / k, y, w / k, h]);
    return out;
  }
  def({ id: 'spotlight', name: 'Centre stage', group: 'Layouts', min: 3, max: 9, tiled: true,
    look: { spacing: 10, margin: 10, radius: 8, bg: '#FFFFFF' },
    variants: function (n, ar) { var a = [['s-1', 'Sides'], ['s-2', 'Above and below']]; return v(ar >= 0.95 ? a : a.reverse()); },
    layout: function (ctx) {
      var rest = ctx.n - 1, a = Math.ceil(rest / 2), b = rest - a, f = ctx.n === 3 ? 0.46 : ctx.n <= 5 ? 0.5 : 0.52, side = (1 - f) / 2;
      var cells;
      if (seedOf(ctx.variant) === 1) cells = [[side, 0, f, 1]].concat(lineCells(a, 0, 0, side, 1, true), lineCells(b, 1 - side, 0, side, 1, true));
      else cells = [[0, side, 1, f]].concat(lineCells(a, 0, 0, 1, side, false), lineCells(b, 0, 1 - side, 1, side, false));
      cells = clean(cells);
      return { cells: cells, photos: tiledBox(cells, ctx.C, ctx.g) };
    } });

  function bentoCells(n, alt, cols) {
    var R = n <= 4 ? 2 : n <= 7 ? 3 : 4;
    var counts = balanced(n, R, true);
    var hw = counts.map(function (k, r) { return r === 0 ? 1.5 : 1; });
    var totH = hw.reduce(function (p, q) { return p + q; }, 0);
    var out = [], y = 0;
    counts.forEach(function (k, r) {
      var ws;
      if (k === 1) ws = [1];
      else if (k === 2) ws = (r + alt) % 2 ? [1, 1.7] : [1.7, 1];
      else if (k === 3) ws = (r + alt) % 2 ? [1, 1, 1.6] : [1.6, 1, 1];
      else { ws = []; for (var i = 0; i < k; i++) ws.push(i === (r + alt) % k ? 1.5 : 1); }
      var tw = ws.reduce(function (p, q) { return p + q; }, 0), x = 0, h = hw[r] / totH;
      ws.forEach(function (w) { out.push([x, y, w / tw, h]); x += w / tw; });
      y += h;
    });
    return clean(cols ? transpose(out) : out);
  }
  def({ id: 'bento', name: 'Bento', group: 'Layouts', min: 3, max: 12, tiled: true,
    look: { spacing: 16, margin: 16, radius: 30, bg: '#EDEBE7' },
    variants: function (n, ar) {
      var a = [['b-1', 'Rows'], ['b-2', 'Rows, mirrored'], ['b-3', 'Columns'], ['b-4', 'Columns, mirrored']];
      return v(ar > 1.2 ? [a[2], a[3], a[0], a[1]] : a);
    },
    layout: function (ctx) {
      var s = seedOf(ctx.variant);
      var cells = bentoCells(ctx.n, (s - 1) % 2, s >= 3);
      return { cells: cells, photos: tiledBox(cells, ctx.C, ctx.g) };
    } });

  def({ id: 'diagonal', name: 'Diagonal', group: 'Layouts', min: 2, max: 6,
    look: { spacing: 12, margin: 0, radius: 0, bg: '#FFFFFF' }, hide: { radius: 1 },
    variants: function () { return v([['d-1', 'Lean right'], ['d-2', 'Lean left']]); },
    layout: function (ctx) {
      var C = ctx.C, n = ctx.n, along = ctx.ar >= 0.8;
      var A = along ? C.w : C.h, B = along ? C.h : C.w;
      var s = Math.min(A / n * 0.9, B * 0.22) * (seedOf(ctx.variant) === 2 ? -1 : 1);
      var half = ctx.g / 2 * Math.sqrt(1 + (s * s) / (B * B));
      var photos = [];
      for (var i = 0; i < n; i++) {
        var l = i === 0 ? null : A * i / n, r = i === n - 1 ? null : A * (i + 1) / n;
        var lt = l == null ? 0 : l + s / 2 + half, lb = l == null ? 0 : l - s / 2 + half;
        var rt = r == null ? A : r + s / 2 - half, rb = r == null ? A : r - s / 2 - half;
        var pts = [[lt, 0], [rt, 0], [rb, B], [lb, B]].map(function (p) { return along ? [C.x + p[0], C.y + p[1]] : [C.x + p[1], C.y + p[0]]; });
        pts = clipPoly(pts, C.x, C.y, C.x + C.w, C.y + C.h);
        var bb = bboxOf(pts);
        photos.push({ x: bb.x, y: bb.y, w: bb.w, h: bb.h, poly: pts });
      }
      return { photos: photos };
    } });

  def({ id: 'magazine', name: 'Magazine', group: 'Editorial', min: 1, max: 8,
    look: { spacing: 10, margin: 44, radius: 0, bg: '#F6F2EA' },
    variants: function (n) { return n === 1 ? v([['g-1', 'Cover']]) : v([['g-1', 'Feature'], ['g-2', 'Feature, side']]); },
    layout: function (ctx) {
      var C = ctx.C, k = ctx.k;
      var band = Math.round(C.h * (ctx.ar > 1.2 ? 0.24 : ctx.ar < 0.8 ? 0.15 : 0.19));
      var size = Math.round(band * 0.5), sub = Math.max(12 * k, Math.round(band * 0.1));
      var box = { x: C.x, y: C.y + band, w: C.w, h: C.h - band };
      var cells = ctx.n === 1 ? [[0, 0, 1, 1]] : heroCells(ctx.n, seedOf(ctx.variant) === 2 ? 'l' : 't', ctx.n <= 3 ? 0.62 : 0.66);
      var photos = tiledBox(clean(cells), box, ctx.g);
      var front = [
        { type: 'text', role: 'title', name: 'Collage title', text: 'Summer Notes', font: 'Instrument Serif', weight: 400, size: size, lineHeight: 1.05,
          color: '#1B1712', align: 'left', x: C.x, y: C.y - size * 0.06, w: C.w * 0.78, h: Math.ceil(size * 1.16) },
        { type: 'text', role: 'subtitle', name: 'Collage subtitle', text: 'Vol. 01 | A collection', font: 'Plus Jakarta Sans', weight: 700, size: sub, uppercase: true,
          letterSpacing: r2(sub * 0.16), lineHeight: 1.2, color: '#6B6157', align: 'left', x: C.x, y: C.y + size * 1.12, w: C.w * 0.78, h: Math.ceil(sub * 1.5) }
      ];
      return { photos: photos, front: front };
    } });

  function filmLayout(ctx) {
    var C = ctx.C, k = ctx.k, n = ctx.n;
    var vertical = seedOf(ctx.variant) === 2;
    var A = vertical ? C.h : C.w, B = vertical ? C.w : C.h;
    var L = n > 4 ? 2 : 1;
    var per = Math.ceil(n / L);
    var gap = Math.max(6 * k, ctx.g);
    var pad = A * 0.035;
    var fw = (A - 2 * pad - (per - 1) * gap) / per;
    var fh = fw / 1.3;
    var bandGap = 34 * k;
    var bandH = fh * 1.46;
    var maxBand = (B - (L - 1) * bandGap) / L;
    if (bandH > maxBand) { bandH = maxBand; fh = bandH / 1.46; }
    var hole = (bandH - fh) / 2;
    var b0 = (B - (L * bandH + (L - 1) * bandGap)) / 2;
    function px(a, b, w, h) { return vertical ? { x: C.x + b, y: C.y + a, w: h, h: w } : { x: C.x + a, y: C.y + b, w: w, h: h }; }
    var photos = [], back = [];
    var paper = ctx.paper || PAPER;
    for (var l = 0, idx = 0; l < L; l++) {
      var kl = l === 0 ? per : n - per;
      var by = b0 + l * (bandH + bandGap);
      var band = px(0, by, A, bandH);
      back.push({ type: 'shape', shape: 'rect', name: 'Film band', x: band.x, y: band.y, w: band.w, h: band.h, radius: r2(3 * k), fill: { type: 'solid', color: '#17130F' } });
      [by + hole / 2, by + bandH - hole / 2].forEach(function (cy) {
        var hl = Math.max(4, hole * 0.4), len = A - pad;
        var ln = vertical ? { x: C.x + cy - len / 2, y: C.y + A / 2 - hl / 2, w: len, h: hl, rotation: 90 } : { x: C.x + pad / 2, y: C.y + cy - hl / 2, w: len, h: hl, rotation: 0 };
        back.push({ type: 'shape', shape: 'line', name: 'Film holes', x: ln.x, y: ln.y, w: ln.w, h: ln.h, rotation: ln.rotation, fill: { type: 'solid', color: paper },
          stroke: { width: r2(hl), color: paper, dash: [r2(hl * 1.3), r2(hl * 1.5)], cap: 'butt', join: 'miter' } });
      });
      var used = kl * fw + (kl - 1) * gap, a0 = (A - used) / 2;
      for (var i = 0; i < kl; i++, idx++) photos.push(px(a0 + i * (fw + gap), by + hole, fw, fh));
    }
    return { photos: photos, back: back };
  }
  def({ id: 'film', name: 'Film strip', group: 'Prints', min: 2, max: 8,
    look: { spacing: 10, margin: 40, radius: 2, bg: PAPER },
    variants: function (n, ar) { var a = [['f-1', 'Across'], ['f-2', 'Down']]; return v(ar >= 0.8 ? a : a.reverse()); },
    layout: filmLayout });

  function printItems(ctx, opts) {
    /* Instant prints on a jittered grid: a white card with a deeper chin, the photo square inside it. */
    var C = ctx.C, n = ctx.n, rnd = seeded(seedOf(ctx.variant) * 7 + n);
    var cardAr = 0.82;
    var best = bestRows(n, C.w, C.h, cardAr);
    var R = best.R, counts = balanced(n, R);
    /* Cards a touch bigger than their cell, so neighbours overlap a little the way real prints do. */
    var cardH = best.size * (n === 1 ? 0.84 : 1.04), cardW = cardH * cardAr;
    var items = [], idx = 0;
    counts.forEach(function (cnt, r) {
      for (var i = 0; i < cnt; i++, idx++) {
        var cw = C.w / cnt, ch = C.h / R;
        var cx = C.x + (i + 0.5) * cw + (rnd() - 0.5) * Math.max(0, cw - cardW) * 0.7;
        var cy = C.y + (r + 0.5) * ch + (rnd() - 0.5) * Math.max(0, ch - cardH) * 0.7;
        var rot = n === 1 ? -2.5 : (rnd() - 0.5) * (opts.tilt || 11);
        var p = cardW * 0.055, pw = cardW - 2 * p;
        items.push({ cx: cx, cy: cy, w: cardW, h: cardH, rot: r2(rot), inner: { dx: 0, dy: -cardH / 2 + p + pw / 2, w: pw, h: pw } });
      }
    });
    return items;
  }
  function freeOut(items, card) {
    var photos = [], cards = [];
    items.forEach(function (it) {
      if (it.inner) {
        var o = rotPt(it.inner.dx, it.inner.dy, it.rot);
        photos.push({ x: it.cx + o[0] - it.inner.w / 2, y: it.cy + o[1] - it.inner.h / 2, w: it.inner.w, h: it.inner.h, rot: it.rot });
        cards.push(Object.assign({ x: it.cx - it.w / 2, y: it.cy - it.h / 2, w: it.w, h: it.h, rot: it.rot }, card || {}));
      } else photos.push({ x: it.cx - it.w / 2, y: it.cy - it.h / 2, w: it.w, h: it.h, rot: it.rot });
    });
    return cards.length ? { photos: photos, cards: cards } : { photos: photos };
  }
  def({ id: 'prints', name: 'Instant prints', group: 'Prints', min: 1, max: 12,
    look: { spacing: 0, margin: 56, radius: 0, shadow: 0.55, bg: '#E9E3D8' }, hide: { spacing: 1 }, cards: true,
    variants: function (n) { return n === 1 ? v([['p-1', 'Single print']]) : v([['p-1', 'Scatter 1'], ['p-2', 'Scatter 2'], ['p-3', 'Scatter 3'], ['p-4', 'Scatter 4']]); },
    layout: function (ctx) { return freeOut(fitFree(printItems(ctx, {}), ctx.C, true), { color: '#FFFFFF', radius: 3 * ctx.k }); } });

  def({ id: 'fan', name: 'Fanned', group: 'Prints', min: 2, max: 8,
    look: { spacing: 0, margin: 60, radius: 4, shadow: 0.6, border: { width: 14, color: '#FFFFFF' }, bg: '#E7EBEE' }, hide: { spacing: 1 },
    variants: function () { return v([['a-1', 'Arc'], ['a-2', 'Wide arc']]); },
    layout: function (ctx) {
      var C = ctx.C, n = ctx.n, wide = seedOf(ctx.variant) === 2;
      /* Tall pages get two fans, one above the other, so the prints stay large. */
      var rows = ctx.ar < 0.8 && n > 3 ? 2 : 1;
      var counts = balanced(n, rows);
      var w = C.w * (n / rows <= 3 ? 0.5 : 0.42), h = w / 0.8;
      var items = [];
      counts.forEach(function (k, r) {
        var spread = Math.min(wide ? 80 : 60, (wide ? 16 : 12) * (k - 1));
        var R = h * (wide ? 1.4 : 2.1), px = C.x + C.w / 2, py = C.y + r * h * 1.25 + R;
        for (var i = 0; i < k; i++) {
          var a = k === 1 ? 0 : -spread / 2 + i * spread / (k - 1);
          var o = rotPt(0, -R, a);
          items.push({ cx: px + o[0], cy: py + o[1], w: w, h: h, rot: r2(a) });
        }
      });
      return freeOut(fitFree(items, C, true));
    } });

  def({ id: 'cascade', name: 'Cascade', group: 'Prints', min: 2, max: 7,
    look: { spacing: 0, margin: 48, radius: 6, shadow: 0.7, border: { width: 10, color: '#FFFFFF' }, bg: '#EEE9E2' }, hide: { spacing: 1 },
    variants: function () { return v([['c-1', 'Down right'], ['c-2', 'Down left']]); },
    layout: function (ctx) {
      var C = ctx.C, n = ctx.n, left = seedOf(ctx.variant) === 2;
      var f = n <= 2 ? 0.66 : n <= 4 ? 0.58 : 0.5;
      var w = C.w * f, h = C.h * f, items = [];
      for (var i = 0; i < n; i++) {
        var t = n === 1 ? 0.5 : i / (n - 1);
        var cx = left ? C.x + C.w - w / 2 - t * (C.w - w) : C.x + w / 2 + t * (C.w - w);
        items.push({ cx: cx, cy: C.y + h / 2 + t * (C.h - h), w: w, h: h, rot: i % 2 ? 2 : -2 });
      }
      return freeOut(fitFree(items, C));
    } });

  var TAPES = ['rgba(233,205,160,.86)', 'rgba(196,214,203,.86)', 'rgba(234,196,196,.86)', 'rgba(210,203,232,.86)'];
  def({ id: 'taped', name: 'Taped prints', group: 'Prints', min: 2, max: 12,
    look: { spacing: 40, margin: 44, radius: 0, shadow: 0.35, border: { width: 12, color: '#FFFFFF' }, bg: '#EAE4DA' },
    variants: function (n, ar) { return gridVariants(n, ar).slice(0, 6); },
    layout: function (ctx) {
      var lay = layoutFor(ctx.variant, ctx.n, ctx.ar);
      var rnd = seeded(ctx.n * 13 + 5);
      var rects2 = tiledBox(lay.cells, ctx.C, ctx.g);
      var photos = [], front = [], k = ctx.k;
      rects2.forEach(function (r, i) {
        var ins = Math.min(r.w, r.h) * 0.05;
        var p = { x: r.x + ins, y: r.y + ins, w: r.w - 2 * ins, h: r.h - 2 * ins, rot: r2((rnd() - 0.5) * 6) };
        photos.push(p);
        var tw = Math.max(60 * k, p.w * 0.3), th = Math.max(22 * k, Math.min(40 * k, p.w * 0.08));
        var o = rotPt(0, -p.h / 2, p.rot);
        var cx = p.x + p.w / 2 + o[0], cy = p.y + p.h / 2 + o[1];
        front.push({ type: 'shape', shape: 'rect', name: 'Tape', x: cx - tw / 2, y: cy - th / 2, w: tw, h: th, rotation: r2(p.rot + (rnd() - 0.5) * 12),
          fill: { type: 'solid', color: TAPES[i % TAPES.length] } });
      });
      return { photos: photos, front: front, layout: lay.id };
    } });

  def({ id: 'circles', name: 'Circles', group: 'Shapes', min: 1, max: 12,
    look: { spacing: 18, margin: 36, radius: 0, bg: '#F5F1EB' }, hide: { radius: 1 },
    variants: function (n) { return n >= 4 ? v([['o-1', 'Rows'], ['o-2', 'Ring']]) : v([['o-1', 'Rows']]); },
    layout: function (ctx) {
      var C = ctx.C, n = ctx.n, g = ctx.g, photos = [];
      function circle(cx, cy, d) { d = Math.max(8, d - g); photos.push({ x: cx - d / 2, y: cy - d / 2, w: d, h: d, mask: 'ellipse' }); }
      if (seedOf(ctx.variant) === 2 && n >= 4) {
        var S = Math.min(C.w, C.h), D = S * 0.5, m = n - 1, d = S * 0.3, rho;
        for (var t = 0; t < 60; t++) {
          rho = (D + d) / 2;
          if (d <= 2 * rho * Math.sin(Math.PI / m) * 0.98 && rho + d / 2 <= S / 2) break;
          d *= 0.96;
        }
        var cx = C.x + C.w / 2, cy = C.y + C.h / 2;
        var scale = (S / 2) / (rho + d / 2);
        circle(cx, cy, D * Math.min(1.15, scale));
        for (var i = 0; i < m; i++) { var a = -90 + i * 360 / m; var o = rotPt(rho * Math.min(1.15, scale), 0, a); circle(cx + o[0], cy + o[1], d * Math.min(1.15, scale)); }
        return { photos: photos };
      }
      var best = bestRows(n, C.w, C.h, 1), R = best.R, dd = best.size, counts = balanced(n, R);
      var y0 = C.y + (C.h - R * dd) / 2;
      counts.forEach(function (cnt, r) {
        var x0 = C.x + (C.w - cnt * dd) / 2;
        for (var i = 0; i < cnt; i++) circle(x0 + (i + 0.5) * dd, y0 + (r + 0.5) * dd, dd);
      });
      return { photos: photos };
    } });

  def({ id: 'honeycomb', name: 'Honeycomb', group: 'Shapes', min: 3, max: 19,
    look: { spacing: 10, margin: 30, radius: 0, bg: '#F7F4EE' }, hide: { radius: 1 },
    variants: function () { return v([['x-1', 'Honeycomb']]); },
    layout: function (ctx) {
      var C = ctx.C, n = ctx.n, best = null;
      function consider(R, counts) {
        var mx = Math.max.apply(null, counts);
        var shift = counts.some(function (c, i) { return i && c === counts[i - 1]; });
        var w = Math.min(C.w / (mx + (shift ? 0.5 : 0)), C.h / ((R - 1) * 0.75 * 2 / Math.sqrt(3) + 2 / Math.sqrt(3)));
        /* A true honeycomb (rows of a, a-1, a…) wins a near tie: it reads as one shape. */
        var score = w * (shift ? 0.94 : 1);
        if (!best || score > best.score + 0.5) best = { R: R, w: w, counts: counts, shift: shift, score: score };
      }
      for (var R = 1; R <= n; R++) {
        consider(R, balanced(n, R));
        for (var a = 2; a <= n; a++) {
          [0, 1].forEach(function (start) {
            var cs = [];
            for (var r = 0; r < R; r++) cs.push((r + start) % 2 ? a - 1 : a);
            if (cs.reduce(function (p, q) { return p + q; }, 0) === n && cs.every(function (x) { return x > 0; })) consider(R, cs);
          });
        }
      }
      var hw = best.w, hh = hw * 2 / Math.sqrt(3), photos = [];
      var totalH = (best.R - 1) * hh * 0.75 + hh, y0 = C.y + (C.h - totalH) / 2;
      var rows = best.counts.map(function (cnt, r) {
        var off = best.shift && r % 2 ? hw / 4 : best.shift ? -hw / 4 : 0;
        return { cnt: cnt, x0: C.x + (C.w - cnt * hw) / 2 + off };
      });
      rows.forEach(function (row, r) {
        for (var i = 0; i < row.cnt; i++) {
          var pts = shrinkPoly(hexPoly(row.x0 + i * hw, y0 + r * hh * 0.75, hw, hh), ctx.g / 2);
          var bb = bboxOf(pts);
          photos.push({ x: bb.x, y: bb.y, w: bb.w, h: bb.h, poly: pts });
        }
      });
      return { photos: photos };
    } });

  def({ id: 'heart', name: 'Heart', group: 'Shapes', min: 4, max: 20,
    look: { spacing: 6, margin: 40, radius: 0, bg: '#FBEFF0' }, hide: { radius: 1 },
    variants: function () { return v([['e-1', 'Heart']]); },
    layout: function (ctx) {
      var C = ctx.C, n = ctx.n, g = ctx.g;
      var S = Math.min(C.w, C.h / 0.92);
      var hb = { x: C.x + (C.w - S) / 2, y: C.y + (C.h - S * 0.92) / 2, w: S, h: S * 0.92 };
      var heart = heartPoly(hb.x, hb.y, hb.w, hb.h);
      var R = clamp(Math.round(Math.sqrt(n) * 1.05), 2, 6);
      var bandH = hb.h / R, widths = [];
      for (var r = 0; r < R; r++) {
        var lo = 1e9, hi = -1e9;
        [0.08, 0.5, 0.92].forEach(function (f) { var sp = spanAt(heart, hb.y + (r + f) * bandH); if (sp) { lo = Math.min(lo, sp[0]); hi = Math.max(hi, sp[1]); } });
        widths.push(hi > lo ? [lo, hi] : [hb.x + hb.w * 0.45, hb.x + hb.w * 0.55]);
      }
      /* Photos per row by width (largest remainder), at least one; the top row splits evenly across the two lobes. */
      var wsum = widths.reduce(function (p, s) { return p + (s[1] - s[0]); }, 0);
      var counts = widths.map(function (s) { return Math.max(1, Math.floor(n * (s[1] - s[0]) / wsum)); });
      var used = counts.reduce(function (p, q) { return p + q; }, 0);
      while (used > n) { var big = counts.indexOf(Math.max.apply(null, counts)); counts[big]--; used--; }
      while (used < n) {
        var bi = 0, bv = -1;
        widths.forEach(function (s, i) { var vv = (s[1] - s[0]) / (counts[i] + 1); if (vv > bv) { bv = vv; bi = i; } });
        counts[bi]++; used++;
      }
      if (counts[0] % 2 && R > 1 && counts[0] > 1) { counts[0]--; counts[1]++; }
      var photos = [];
      counts.forEach(function (cnt, r) {
        var s = widths[r], y0 = hb.y + r * bandH, cw = (s[1] - s[0]) / cnt;
        for (var i = 0; i < cnt; i++) {
          var x0 = s[0] + i * cw + (i ? g / 2 : 0), x1 = s[0] + (i + 1) * cw - (i < cnt - 1 ? g / 2 : 0);
          var y1 = y0 + bandH - (r < R - 1 ? g / 2 : 0), yy = y0 + (r ? g / 2 : 0);
          var pts = clipPoly(heart, x0, yy, x1, y1);
          if (pts.length < 3 || areaOf(pts) < 16) pts = [[x0, yy], [x1, yy], [x1, y1], [x0, y1]];
          var bb = bboxOf(pts);
          photos.push({ x: bb.x, y: bb.y, w: Math.max(8, bb.w), h: Math.max(8, bb.h), poly: pts });
        }
      });
      return { photos: photos };
    } });

  function framedOut(rects, ctx, frameColors, frameK, matW) {
    var photos = [], cards = [];
    rects.forEach(function (r, i) {
      var fw = Math.max(4 * ctx.k, Math.min(r.w, r.h) * frameK);
      var out = fw + matW / 2;
      photos.push({ x: r.x + out, y: r.y + out, w: Math.max(8, r.w - 2 * out), h: Math.max(8, r.h - 2 * out) });
      cards.push({ x: r.x, y: r.y, w: r.w, h: r.h, rot: 0, color: frameColors[i % frameColors.length], radius: 1.5 * ctx.k });
    });
    return { photos: photos, cards: cards };
  }
  def({ id: 'gallery', name: 'Gallery', group: 'Editorial', min: 1, max: 6,
    look: { spacing: 64, margin: 96, radius: 0, shadow: 0.45, border: { width: 26, color: '#FFFFFF' }, bg: '#EFECE6' }, cards: true,
    variants: function (n, ar, aspects) {
      var a = [['w-1', 'In a line'], ['w-2', 'Two rows']];
      if (n < 2) return v([a[0]]);
      /* The hang that gives the bigger frames for these photos on this page comes first. */
      var W = 1080 * Math.max(1, ar), H = W / ar, m = 96 * Math.min(W, H) / 1080, gg = 64 * Math.min(W, H) / 1080;
      var cx = { n: n, ar: ar, aspects: aspects || [], g: gg, C: { x: m, y: m, w: W - 2 * m, h: H - 2 * m } };
      return v(galleryHang(cx, 2).size * 1.1 > galleryHang(cx, 1).size ? [a[1], a[0]] : a);
    },
    layout: function (ctx) {
      var bw = ctx.border ? ctx.border.width : 0;
      return framedOut(galleryHang(ctx, seedOf(ctx.variant) === 2 && ctx.n > 1 ? 2 : 1).rs, ctx, ['#1F1B18'], 0.022, bw);
    } });
  function galleryHang(ctx, lines) {
      var n = ctx.n, C = ctx.C, g = ctx.g;
      var vert = ctx.ar < 0.8;
      /* A museum hang: each frame at its photo's own shape (the whole picture shows), the frames of a line sharing one
         height (or width, on tall pages), every line centred. */
      var counts = balanced(n, lines), idx = 0, rs = [];
      var A = vert ? C.h : C.w, B = vert ? C.w : C.h;
      var lineB = (B - (lines - 1) * g) / lines;
      var specs = counts.map(function (k) {
        var as = [];
        for (var i = 0; i < k; i++) { var a = clamp(num(ctx.aspects[idx++], 0.8), 0.5, 2); as.push(vert ? 1 / a : a); }
        var sum = as.reduce(function (p, q) { return p + q; }, 0);
        return { as: as, size: Math.min(lineB, (A - (k - 1) * g) / sum) };
      });
      var size = Math.min.apply(null, specs.map(function (s) { return s.size; }));
      var totB = lines * size + (lines - 1) * g, b0 = (B - totB) / 2;
      specs.forEach(function (s, l) {
        var len = s.as.reduce(function (p, q) { return p + q * size; }, 0) + (s.as.length - 1) * g, a0 = (A - len) / 2;
        s.as.forEach(function (a) {
          var along = a * size, bb = b0 + l * (size + g);
          rs.push(vert ? { x: C.x + bb, y: C.y + a0, w: size, h: along } : { x: C.x + a0, y: C.y + bb, w: along, h: size });
          a0 += along + g;
        });
      });
      return { rs: rs, size: size };
  }
  def({ id: 'salon', name: 'Salon wall', group: 'Editorial', min: 1, max: 9,
    look: { spacing: 46, margin: 70, radius: 0, shadow: 0.5, border: { width: 16, color: '#FBF8F2' }, bg: '#D9DED5' }, cards: true,
    variants: function (n) {
      if (n < 3) return v([['l-1', 'Salon']]);
      return [1, 2, 3, 4].map(function (s) { return { id: 'l-' + s, name: 'Hang ' + s }; });
    },
    layout: function (ctx) {
      var cells = ctx.n < 3 ? rowsCells(balanced(ctx.n, ctx.ar < 0.8 ? ctx.n : 1)) : mosaicCells(ctx.n, seedOf(ctx.variant) + 10, ctx.C.w / ctx.C.h);
      if (ctx.n === 2 && ctx.ar < 0.8) cells = transpose(rowsCells([2]));
      var bw = ctx.border ? ctx.border.width : 0;
      return framedOut(tiledBox(clean(cells), ctx.C, ctx.g), ctx, ['#3B2E22', '#1E1C1A', '#8C7150', '#2F3A34'], 0.045, bw);
    } });

  function styleOf(id) { return STYLE_MAP[id] || STYLE_MAP.grid; }
  function stylesFor(n) { return STYLES.filter(function (s) { return n >= s.min && n <= s.max; }); }
  function lookFor(id, W, H) {
    var s = styleOf(id), L = s.look, k = Math.min(W, H) / 1080;
    return {
      spacing: Math.round(L.spacing * k), margin: Math.round(L.margin * k), radius: Math.round((L.radius || 0) * k),
      border: L.border ? { width: r2(L.border.width * k), color: L.border.color } : { width: 0, color: '#FFFFFF' },
      shadow: L.shadow || 0, bg: L.bg
    };
  }
  function variantsOf(id, n, ar, aspects) {
    var s = styleOf(id);
    try { return s.variants(clamp(n, 1, MAX_CELLS), ar || 1, aspects || []) || []; } catch (e) { return []; }
  }
  /* Meta → frames. opts: { aspects: [w/h per photo in order], paper: page colour for cut-outs }. */
  function place(meta, W, H, opts) {
    meta = meta || {};
    opts = opts || {};
    var s = styleOf(meta.style);
    var n = clamp((meta.order && meta.order.length) || (meta.cells && meta.cells.length) || 1, 1, MAX_CELLS);
    var k = Math.min(W, H) / 1080;
    var look = lookFor(s.id, W, H);
    var m = clamp(num(meta.margin, look.margin), 0, Math.min(W, H) * 0.4);
    var g = clamp(num(meta.spacing, look.spacing), 0, Math.min(W, H) * 0.3);
    var border = meta.border && meta.border.width > 0 ? { width: meta.border.width, color: meta.border.color || '#FFFFFF' } : null;
    var vs = variantsOf(s.id, n, W / H, opts.aspects);
    var variant = meta.layout || '';
    var known = vs.some(function (x) { return x.id === variant; });
    if (!known && !(s.tiled && /^(r|c|h|m)-/.test(variant) && s.variants === gridVariants && fromId(variant, n, W / H))) variant = vs.length ? vs[0].id : '';
    var ctx = { n: n, W: W, H: H, k: k, m: m, g: g, ar: W / H, C: { x: m, y: m, w: W - 2 * m, h: H - 2 * m },
      aspects: opts.aspects || [], variant: variant, border: border, paper: opts.paper || '' };
    var out = s.layout(ctx) || { photos: [] };
    if (out.layout) variant = out.layout;
    var radius = s.hide.radius ? 0 : num(meta.radius, look.radius);
    var shadow = shadowFor(meta.shadow == null ? look.shadow : meta.shadow, k);
    var hasCards = !!(out.cards && out.cards.length);
    var photos = (out.photos || []).slice(0, n).map(function (p) {
      var o = {
        x: r2(p.x), y: r2(p.y), w: r2(Math.max(8, p.w)), h: r2(Math.max(8, p.h)), rotation: r2(p.rot || 0),
        mask: p.mask || 'none', maskPath: p.poly ? pathOf(p.poly, p.x, p.y) : '',
        radius: p.poly || p.mask ? 0 : r2(Math.min(radius, Math.min(p.w, p.h) / 2)),
        border: border ? { width: border.width, color: border.color } : null,
        shadow: hasCards ? null : shadow
      };
      return o;
    });
    var decor = [];
    (out.back || []).forEach(function (spec) { decor.push({ at: 'back', spec: spec }); });
    (out.cards || []).forEach(function (cd, i) {
      decor.push({ at: 'card', i: i, spec: { type: 'shape', shape: 'rect', name: 'Print ' + (i + 1), x: r2(cd.x), y: r2(cd.y), w: r2(cd.w), h: r2(cd.h), rotation: r2(cd.rot || 0),
        radius: r2(cd.radius || 0), fill: { type: 'solid', color: cd.color || '#FFFFFF' }, shadow: shadow } });
    });
    (out.front || []).forEach(function (spec) { decor.push({ at: 'front', spec: spec }); });
    var cells = s.tiled && out.cells ? out.cells : photos.map(function (p) { return [r4(p.x / W), r4(p.y / H), r4(p.w / W), r4(p.h / H), r2(p.rotation)]; });
    return { style: s.id, layout: variant, tiled: !!(s.tiled && out.cells), cells: cells, photos: photos, decor: decor };
  }
  /* The frames a meta block says the photos should be in (no recomputation): for drift checks. */
  function frames(meta, W, H) {
    var s = styleOf(meta && meta.style);
    if (!meta || !meta.cells) return [];
    if (s.tiled) return rects(meta, W, H).map(function (r) { return { x: r.x, y: r.y, w: r.w, h: r.h, rotation: 0 }; });
    return meta.cells.map(function (c) { return { x: c[0] * W, y: c[1] * H, w: c[2] * W, h: c[3] * H, rotation: c[4] || 0 }; });
  }

  window.LE = window.LE || {};
  window.LE.collage = {
    index: index, loadStyle: loadStyle, photos: photos,
    ASPECTS: ASPECTS, DEFAULTS: DEFAULTS, MAX_CELLS: MAX_CELLS,
    aspectFor: aspectFor, layouts: layouts, layoutFor: layoutFor, layoutName: layoutName, rects: rects,
    coverCrop: coverCrop, refitCrop: refitCrop, templateItems: templateItems, scaleDecor: scaleDecor, artSlots: artSlots,
    STYLES: STYLES, styleOf: styleOf, stylesFor: stylesFor, lookFor: lookFor, variantsOf: variantsOf, place: place, frames: frames
  };
})();

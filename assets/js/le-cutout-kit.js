/* JustEdit: precise manual cut-out engine (loaded on first use).
 *
 * One engine for three callers, so agents and people get the same results:
 *   - agent mode (le-agent.js): image.crop, cutout.shape, cutout.brush, cutout.points, cutout.color, cutout.refine and
 *     the read-only cutout.preview query; every batch is one undo step;
 *   - design files (le-link.js, the command line, MCP): the operations that need no photo pixels (image.crop,
 *     cutout.shape, cutout.brush, cutout.refine shift/smooth), with a pure-JS rasteriser and PNG codec;
 *   - the studio's "Precise tools" (outline / lasso, click hints, pick a colour, edges, brush, crop) for people.
 *
 * Masks are stored like the background remover's: a white PNG whose alpha is the mask, in the coordinates of the whole
 * original photo (the crop is applied after). Masks are made at the photo's own resolution (up to 4096 px a side), so a
 * fix is never blurred by an upscaled low-resolution mask. Anti-aliased polygons (8 sub-rows, exact horizontal coverage),
 * soft or hard round brushes, colour-model edge matting (trimap band, local foreground / background colour estimate and a
 * guided filter), edge shift / smooth and colour decontamination are all plain array maths here.
 *
 * Units: "page" (default: design units, the layer's rotation and flips are undone), "photo" (0…1 over the whole original
 * photo) or "layer" (0…1 over the visible frame as shown). Sizes (brush size, feather, shift) are page units.
 */
(function (root, factory) {
  'use strict';
  var K = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = K;
  if (root && root.document) { var LE = root.LE = root.LE || {}; LE.cutoutKit = K; }
  else if (root && typeof root.importScripts === 'function') root.LECutoutKit = K;   /* the background remover's worker */
})(typeof window !== 'undefined' ? window : this, function (root) {
  'use strict';
  var MAX_SIDE = 4096, FILE_SIDE = 2048;
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function num(v) { return typeof v === 'number' && isFinite(v); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function r4(v) { return Math.round(v * 10000) / 10000; }
  function r2(v) { return Math.round(v * 100) / 100; }
  function q(s) { return '"' + String(s).slice(0, 40) + '"'; }

  /* ================================================================ geometry */
  function frame(l, box) {
    box = box || l;
    var cr = isObj(l.crop) ? l.crop : { x: 0, y: 0, w: 1, h: 1 };
    var w = Math.max(1e-6, Number(box.w) || 0), h = Math.max(1e-6, Number(box.h) || 0);
    return { x: Number(box.x) || 0, y: Number(box.y) || 0, w: w, h: h, a: (Number(l.rotation) || 0) * Math.PI / 180, fx: !!l.flipX, fy: !!l.flipY,
      cr: { x: Number(cr.x) || 0, y: Number(cr.y) || 0, w: Number(cr.w) || 1, h: Number(cr.h) || 1 }, pw: w / (Number(cr.w) || 1), ph: h / (Number(cr.h) || 1) };
  }
  /* A page point → the whole photo, 0…1. */
  function pageToN(f, px, py) {
    var dx = px - (f.x + f.w / 2), dy = py - (f.y + f.h / 2), c = Math.cos(f.a), s = Math.sin(f.a);
    var u = (dx * c + dy * s) / f.w + 0.5, v = (-dx * s + dy * c) / f.h + 0.5;
    if (f.fx) u = 1 - u;
    if (f.fy) v = 1 - v;
    return [f.cr.x + u * f.cr.w, f.cr.y + v * f.cr.h];
  }
  function nToPage(f, nx, ny) {
    var u = (nx - f.cr.x) / f.cr.w, v = (ny - f.cr.y) / f.cr.h;
    if (f.fx) u = 1 - u;
    if (f.fy) v = 1 - v;
    var lx = (u - 0.5) * f.w, ly = (v - 0.5) * f.h, c = Math.cos(f.a), s = Math.sin(f.a);
    return [f.x + f.w / 2 + lx * c - ly * s, f.y + f.h / 2 + lx * s + ly * c];
  }
  function toN(f, p, units) {
    if (units === 'photo') return [p[0], p[1]];
    if (units === 'layer') { var u = f.fx ? 1 - p[0] : p[0], v = f.fy ? 1 - p[1] : p[1]; return [f.cr.x + u * f.cr.w, f.cr.y + v * f.cr.h]; }
    return pageToN(f, p[0], p[1]);
  }
  /* Page units → mask pixels (the mask spans the whole photo). */
  function pxPer(f, MW) { return MW / f.pw; }

  /* ================================================================ validation */
  function units(op, path, E) {
    var u = op.units == null ? 'page' : op.units;
    if (u !== 'page' && u !== 'photo' && u !== 'layer') throw E('invalid', '"units" is "page" (design units, the default), "photo" (0…1 over the whole photo) or "layer" (0…1 over the frame as shown).', path + '/units');
    return u;
  }
  function point(v, path, E) {
    if (Array.isArray(v) && v.length === 2 && num(v[0]) && num(v[1])) return [v[0], v[1]];
    if (isObj(v) && num(v.x) && num(v.y)) return [v.x, v.y];
    throw E('invalid', 'A point is [x, y] (two numbers), for example [540, 320].', path);
  }
  function points(v, path, E, min, max) {
    if (!Array.isArray(v)) throw E('invalid', 'Give a list of points: [[x, y], [x, y], …].', path);
    if (v.length < min) throw E('invalid', 'Give at least ' + min + ' points (got ' + v.length + ').', path);
    if (v.length > max) throw E('too-large', 'At most ' + max + ' points.', path);
    return v.map(function (p, i) { return point(p, path + '/' + i, E); });
  }
  function nonNeg(v, path, E, name, max, def) {
    if (v == null) return def;
    if (!num(v) || v < 0) throw E('invalid', '"' + name + '" is a number ≥ 0' + (max ? ' (up to ' + max + ')' : '') + '.', path);
    return max ? Math.min(v, max) : v;
  }
  /* SVG path data → polygons (M L H V C S Q T Z, absolute or relative; arcs are not taken). */
  function parsePath(d, path, E) {
    if (typeof d !== 'string' || !d.trim()) throw E('invalid', '"path" is SVG path data, for example "M 100 80 L 400 90 C 420 300 380 500 120 480 Z".', path);
    if (d.length > 200000) throw E('too-large', 'The path is too long (200 000 characters at most).', path);
    var toks = d.match(/[MmLlHhVvCcSsQqTtZzAa]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) || [], i = 0, cmd = null, polys = [], cur = null;
    var x = 0, y = 0, sx = 0, sy = 0, px = 0, py = 0, prev = '';
    function n() { if (i >= toks.length || /[a-z]/i.test(toks[i])) throw E('invalid', 'The path ends early or a number is missing after "' + cmd + '".', path); return Number(toks[i++]); }
    function add(nx, ny) { cur.push([nx, ny]); x = nx; y = ny; }
    function curve(pts) { var steps = 16; for (var k = 1; k <= steps; k++) { var t = k / steps, mt = 1 - t; if (pts.length === 3) add(mt * mt * x0 + 2 * mt * t * pts[0][0] + t * t * pts[1][0], mt * mt * y0 + 2 * mt * t * pts[0][1] + t * t * pts[1][1]); else add(mt * mt * mt * x0 + 3 * mt * mt * t * pts[0][0] + 3 * mt * t * t * pts[1][0] + t * t * t * pts[2][0], mt * mt * mt * y0 + 3 * mt * mt * t * pts[0][1] + 3 * mt * t * t * pts[1][1] + t * t * t * pts[2][1]); } }
    var x0, y0;
    while (i < toks.length) {
      if (/[a-z]/i.test(toks[i])) cmd = toks[i++];
      else if (!cmd) throw E('invalid', 'The path must start with M.', path);
      var rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase(), ox = rel ? x : 0, oy = rel ? y : 0;
      if (C === 'A') throw E('invalid', 'Arcs (A) are not taken in a cut-out path. Use L, C or Q segments.', path);
      if (C !== 'M' && C !== 'Z' && !cur) throw E('invalid', 'The path must start with M.', path);
      if (C === 'M') { var mx = n() + ox, my = n() + oy; cur = []; polys.push(cur); add(mx, my); sx = mx; sy = my; cmd = rel ? 'l' : 'L'; prev = 'M'; continue; }
      if (C === 'Z') { x = sx; y = sy; cur = null; prev = 'Z'; continue; }
      x0 = x; y0 = y;
      if (C === 'L') add(n() + ox, n() + oy);
      else if (C === 'H') add(n() + ox, y);
      else if (C === 'V') add(x, n() + oy);
      else if (C === 'C') { var c1 = [n() + ox, n() + oy], c2 = [n() + ox, n() + oy], e = [n() + ox, n() + oy]; px = c2[0]; py = c2[1]; curve([c1, c2, e]); }
      else if (C === 'S') { var r1 = /[CS]/.test(prev) ? [2 * x - px, 2 * y - py] : [x, y], s2 = [n() + ox, n() + oy], se = [n() + ox, n() + oy]; px = s2[0]; py = s2[1]; curve([r1, s2, se]); }
      else if (C === 'Q') { var qc = [n() + ox, n() + oy], qe = [n() + ox, n() + oy]; px = qc[0]; py = qc[1]; curve([qc, qe]); }
      else if (C === 'T') { var tc = /[QT]/.test(prev) ? [2 * x - px, 2 * y - py] : [x, y], te = [n() + ox, n() + oy]; px = tc[0]; py = tc[1]; curve([tc, te]); }
      prev = C;
    }
    polys = polys.filter(function (p) { return p.length >= 3; });
    if (!polys.length) throw E('invalid', 'The path has no closed outline with at least 3 points.', path);
    return polys;
  }
  var MODES = { keep: 1, remove: 1 }, COMBINE = { replace: 1, add: 1, subtract: 1, intersect: 1 };
  function shapeSpec(op, path, E) {
    var u = units(op, path, E), polys;
    if (op.points != null && op.path != null) throw E('invalid', 'Give "points" or "path", not both.', path + '/path');
    if (op.points != null) {
      var pts = op.points;
      polys = Array.isArray(pts) && pts.length && Array.isArray(pts[0]) && Array.isArray(pts[0][0]) ? pts.map(function (p, i) { return points(p, path + '/points/' + i, E, 3, 20000); }) : [points(pts, path + '/points', E, 3, 20000)];
    } else if (op.path != null) polys = parsePath(op.path, path + '/path', E);
    else throw E('invalid', 'cutout.shape needs the outline: "points": [[x, y], …] (3 or more) or "path": SVG path data. Add "units": "photo" for 0…1 photo coordinates.', path + '/points');
    if (op.mode != null && !MODES[op.mode]) throw E('invalid', '"mode" is "keep" (the outline is the subject) or "remove" (cut the outline away).', path + '/mode');
    if (op.combine != null && !COMBINE[op.combine]) throw E('invalid', '"combine" is "replace" (default), "add" (to the current cut-out), "subtract" or "intersect" (keep only the current cut-out inside the outline: trace loosely around the subject to drop what the model kept around it).', path + '/combine');
    var mode = op.mode || (op.combine === 'subtract' ? 'remove' : 'keep'), combine = op.combine || 'replace';
    if ((combine === 'add' && mode === 'remove') || (combine === 'subtract' && mode === 'keep' && op.mode != null)) throw E('invalid', '"combine": "' + combine + '" with "mode": "' + mode + '" contradict each other. Use combine "add" to keep more, "subtract" to remove more (mode can be left out).', path + '/mode');
    return { polys: polys, units: u, feather: nonNeg(op.feather, path + '/feather', E, 'feather', 200, 0), mode: mode, combine: combine };
  }
  function brushSpec(op, path, E) {
    var u = units(op, path, E), list = op.strokes;
    if (list == null && op.points != null) list = [{ mode: op.mode, size: op.size, hard: op.hard, points: op.points }];
    if (!Array.isArray(list) || !list.length) throw E('invalid', 'cutout.brush needs "strokes": [{ "mode": "keep" | "erase", "size": 24, "hard": false, "points": [[x, y], …] }].', path + '/strokes');
    if (list.length > 500) throw E('too-large', 'At most 500 strokes in one operation.', path + '/strokes');
    return { units: u, strokes: list.map(function (s, i) {
      var p = path + '/strokes/' + i;
      if (!isObj(s)) throw E('invalid', 'Each stroke is { "mode", "size", "points" }.', p);
      var m = s.mode == null ? 'erase' : s.mode === 'restore' ? 'keep' : s.mode;
      if (m !== 'keep' && m !== 'erase') throw E('invalid', '"mode" is "keep" (paint the subject back) or "erase".', p + '/mode');
      if (s.size == null || !num(s.size) || s.size <= 0) throw E('invalid', '"size" is the brush diameter in page units (a number > 0), for example 24. With units "photo" it is a share of the photo width.', p + '/size');
      return { mode: m, size: s.size, hard: s.hard === true, points: points(s.points, p + '/points', E, 1, 20000) };
    }) };
  }
  function colorSpec(op, path, E) {
    var u = units(op, path, E), at = op.at != null ? op.at : op.point;
    if (at == null && op.color == null) throw E('invalid', 'cutout.color needs "at": [x, y] (a point on the backdrop to sample) or "color": "#RRGGBB".', path + '/at');
    var col = null;
    if (op.color != null) {
      var m = /^#?([0-9a-f]{6})$/i.exec(String(op.color));
      if (!m) throw E('invalid', '"color" is a hex colour like "#E8F1F2".', path + '/color');
      col = [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4), 16)];
    }
    var tol = op.tolerance == null ? 12 : op.tolerance;
    if (!num(tol) || tol < 0 || tol > 100) throw E('invalid', '"tolerance" is 0…100 (how different a colour may be and still go; 12 by default).', path + '/tolerance');
    if (op.contiguous != null && typeof op.contiguous !== 'boolean') throw E('invalid', '"contiguous" is true (only the area joined to "at") or false (that colour everywhere).', path + '/contiguous');
    var contiguous = op.contiguous == null ? at != null : op.contiguous;
    if (contiguous && at == null) throw E('invalid', '"contiguous": true needs "at": the point the flood starts from.', path + '/at');
    return { units: u, at: at != null ? point(at, path + '/at', E) : null, color: col, tolerance: tol, contiguous: contiguous, softness: nonNeg(op.softness, path + '/softness', E, 'softness', 100, 30) / 100, feather: nonNeg(op.feather, path + '/feather', E, 'feather', 200, 0) };
  }
  /* "box": { x, y, w, h } around the subject, in the op's units. → the same box over the whole photo, 0…1 (clipped). */
  function boxSpec(v, path, E) {
    if (!isObj(v) || !num(v.x) || !num(v.y) || !num(v.w) || !num(v.h) || v.w <= 0 || v.h <= 0) throw E('invalid', '"box" is { "x", "y", "w", "h" } around the subject (w and h above 0), in the op\'s "units".', path);
    return { x: v.x, y: v.y, w: v.w, h: v.h };
  }
  function boxToPhoto(f, b, u, path, E) {
    var c = [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]].map(function (p) { return toN(f, p, u); });
    var xs = c.map(function (p) { return p[0]; }), ys = c.map(function (p) { return p[1]; });
    var x0 = clamp(Math.min.apply(null, xs), 0, 1), y0 = clamp(Math.min.apply(null, ys), 0, 1), x1 = clamp(Math.max.apply(null, xs), 0, 1), y1 = clamp(Math.max.apply(null, ys), 0, 1);
    if (x1 - x0 < 0.01 || y1 - y0 < 0.01) { if (E) throw E('invalid', 'The box is outside the photo (or under 1 % of it). Check "units": "page" (the default), "photo" or "layer".', path); return null; }
    return { x: r4(x0), y: r4(y0), w: r4(x1 - x0), h: r4(y1 - y0) };
  }
  function pointsSpec(op, path, E) {
    var u = units(op, path, E);
    var pos = op.positive != null ? points(op.positive, path + '/positive', E, 1, 200) : [];
    var neg = op.negative != null ? points(op.negative, path + '/negative', E, 1, 200) : [];
    var box = op.box != null ? boxSpec(op.box, path + '/box', E) : null;
    if (!pos.length && !neg.length && !box) throw E('invalid', 'cutout.points needs "positive": [[x, y], …] (on the subject), "negative": [[x, y], …] (on things that are not the subject) and/or "box": { x, y, w, h } around the subject.', path + '/positive');
    return { units: u, positive: pos, negative: neg, box: box, radius: nonNeg(op.radius, path + '/radius', E, 'radius', 400, 16), rerun: op.rerun === true || !!box, model: typeof op.model === 'string' ? op.model : null,
      matte: op.matte !== false };
  }
  function refineSpec(op, path, E) {
    var s = { matte: op.matte === true || op.hair === true, radius: nonNeg(op.radius, path + '/radius', E, 'radius', 80, null), shift: 0, smooth: nonNeg(op.smooth, path + '/smooth', E, 'smooth', 50, 0),
      feather: nonNeg(op.feather, path + '/feather', E, 'feather', 50, 0), decontaminate: op.decontaminate === true };
    if (op.shift != null) { if (!num(op.shift) || Math.abs(op.shift) > 100) throw E('invalid', '"shift" moves the edge in page units: negative contracts, positive expands (−100…100).', path + '/shift'); s.shift = op.shift; }
    if (!s.matte && !s.shift && !s.smooth && !s.feather && !s.decontaminate) throw E('invalid', 'cutout.refine needs something to do: "matte": true (soft edges and hair), "shift" (−contract / +expand), "smooth", "feather" or "decontaminate": true.', path);
    return s;
  }
  /* cutout.clean: the tedious last polish in one step. Drop loose specks away from the subject, fill pinholes inside it,
     clear a faint haze. Sizes are shares of the whole photo (0.002 = 0.2 %). */
  function cleanSpec(op, path, E) {
    function flag(v, key, def, max) {
      if (v == null) return def;
      if (v === false) return 0;
      if (v === true) return def || max / 10;
      if (!num(v) || v < 0 || v > max) throw E('invalid', '"' + key + '" is true, false or a share of the photo from 0 to ' + max + ' (0.002 = 0.2 %).', path + '/' + key);
      return v;
    }
    var s = { islands: flag(op.islands, 'islands', 0.004, 0.5), holes: flag(op.holes, 'holes', 0.0015, 0.1), faint: 0, keep: 0, gaps: op.gaps === true };
    if (op.faint != null) {
      if (op.faint === true) s.faint = 0.1;
      else if (op.faint !== false && (!num(op.faint) || op.faint < 0 || op.faint > 0.6)) throw E('invalid', '"faint" is true (clear alpha under 0.1) or an alpha from 0 to 0.6: pixels fainter than it are cleared, a hazy ghost of the backdrop.', path + '/faint');
      else if (op.faint !== false) s.faint = op.faint;
    }
    if (op.keep != null) {
      if (op.keep === 'largest') s.keep = 1;
      else if (num(op.keep) && op.keep >= 1 && op.keep <= 50 && Math.round(op.keep) === op.keep) s.keep = op.keep;
      else throw E('invalid', '"keep" is "largest" (only the biggest part stays) or a whole number 1 to 50 (the n biggest parts stay).', path + '/keep');
    }
    if (!s.islands && !s.holes && !s.faint && !s.keep) throw E('invalid', 'cutout.clean has nothing to do: leave "islands", "holes" or "faint" on, or give "keep".', path);
    return s;
  }
  function parseRatio(v, path, E) {
    if (num(v) && v > 0) return v;
    var m = /^\s*(\d+(?:\.\d+)?)\s*[:x\/]\s*(\d+(?:\.\d+)?)\s*$/.exec(String(v));
    if (m && +m[1] > 0 && +m[2] > 0) return +m[1] / +m[2];
    throw E('invalid', '"ratio" is "W:H" (like "4:5" or "16:9") or a number (width / height).', path);
  }
  /* image.crop: the new crop (0…1 of the whole photo) and frame (page units, same scale, the content stays put). */
  function cropCompute(l, box, op, path, E) {
    var f = frame(l, box), u = units(op, path, E), R;
    if (op.box != null && op.ratio != null) throw E('invalid', 'Give "box" or "ratio", not both.', path + '/ratio');
    if (op.box != null) {
      var b = op.box;
      if (!isObj(b) || !num(b.x) || !num(b.y) || !num(b.w) || !num(b.h) || b.w <= 0 || b.h <= 0) throw E('invalid', '"box" is { "x", "y", "w", "h" } (numbers, w and h > 0) in "units" (page by default).', path + '/box');
      var cs = [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]].map(function (p) { return toN(f, p, u); });
      var xs = cs.map(function (p) { return p[0]; }), ys = cs.map(function (p) { return p[1]; });
      R = { x: Math.min.apply(null, xs), y: Math.min.apply(null, ys) };
      R.w = Math.max.apply(null, xs) - R.x; R.h = Math.max.apply(null, ys) - R.y;
      var tol = 1e-3;
      if (R.x < -tol || R.y < -tol || R.x + R.w > 1 + tol || R.y + R.h > 1 + tol) {
        var p0 = nToPage(f, 0, 0), p1 = nToPage(f, 1, 1);
        throw E('invalid', 'The box goes outside the photo. The whole photo covers page x ' + r2(Math.min(p0[0], p1[0])) + '…' + r2(Math.max(p0[0], p1[0])) + ', y ' + r2(Math.min(p0[1], p1[1])) + '…' + r2(Math.max(p0[1], p1[1])) + ' (or use "units": "photo" with 0…1).', path + '/box');
      }
      R.x = clamp(R.x, 0, 1); R.y = clamp(R.y, 0, 1); R.w = Math.min(R.w, 1 - R.x); R.h = Math.min(R.h, 1 - R.y);
    } else if (op.ratio != null) {
      var ratio = parseRatio(op.ratio, path + '/ratio', E), zoom = op.zoom == null ? 1 : op.zoom;
      if (!num(zoom) || zoom < 1 || zoom > 20) throw E('invalid', '"zoom" is 1…20: 1 keeps as much as fits, 2 crops twice as tight.', path + '/zoom');
      var within = op.within || 'frame';
      if (within !== 'frame' && within !== 'photo') throw E('invalid', '"within" is "frame" (inside what shows now, the default) or "photo" (anywhere in the whole photo).', path + '/within');
      var A = within === 'photo' ? { x: 0, y: 0, w: 1, h: 1 } : f.cr, aw = A.w * f.pw, ah = A.h * f.ph;   /* page units */
      var w = aw, h = w / ratio;
      if (h > ah) { h = ah; w = h * ratio; }
      w /= zoom; h /= zoom;
      var fc = op.focus != null ? toN(f, point(op.focus, path + '/focus', E), u) : [A.x + A.w / 2, A.y + A.h / 2];
      var nw = w / f.pw, nh = h / f.ph;
      R = { x: clamp(fc[0] - nw / 2, A.x, A.x + A.w - nw), y: clamp(fc[1] - nh / 2, A.y, A.y + A.h - nh), w: nw, h: nh };
    } else throw E('invalid', 'image.crop needs "box": { "x", "y", "w", "h" } or "ratio": "4:5" (with "focus": [x, y] to centre on).', path + '/box');
    if (R.w * f.pw < 1 || R.h * f.ph < 1) throw E('invalid', 'The crop is smaller than 1 page unit. Give a bigger box.', path + '/box');
    var c = nToPage(f, R.x + R.w / 2, R.y + R.h / 2), W2 = R.w * f.pw, H2 = R.h * f.ph;
    return { x: r2(c[0] - W2 / 2), y: r2(c[1] - H2 / 2), w: r2(W2), h: r2(H2), crop: { x: r4(R.x), y: r4(R.y), w: r4(R.w), h: r4(R.h) } };
  }

  /* ================================================================ planes (Float32 0…1, w × h) */
  function boxBlur(src, w, h, r, dst) {
    /* separable box mean, radius r (clamped edges) */
    r = Math.max(1, Math.round(r));
    var tmp = new Float32Array(w * h), x, y, s, i, inv = 1 / (2 * r + 1);
    dst = dst || new Float32Array(w * h);
    for (y = 0; y < h; y++) {
      var o = y * w; s = 0;
      for (x = -r; x <= r; x++) s += src[o + clamp(x, 0, w - 1)];
      for (x = 0; x < w; x++) { tmp[o + x] = s * inv; s += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)]; }
    }
    for (x = 0; x < w; x++) {
      s = 0;
      for (y = -r; y <= r; y++) s += tmp[clamp(y, 0, h - 1) * w + x];
      for (y = 0; y < h; y++) { dst[y * w + x] = s * inv; s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; }
    }
    return dst;
  }
  /* Gaussian-like blur (three box passes) of sigma px. */
  function blur(a, w, h, sigma) {
    if (!(sigma >= 0.35)) return a;
    var r = Math.max(1, Math.round(Math.sqrt(12 * sigma * sigma / 3 + 1) / 2));
    var o = boxBlur(a, w, h, r); o = boxBlur(o, w, h, r, o); return boxBlur(o, w, h, r, o);
  }
  /* Max / min filter over a (2r+1)² square (van Herk / Gil-Werman, O(n)). */
  function morph(a, w, h, r, isMax) {
    r = Math.round(r);
    if (r < 1) return a;
    var out = new Float32Array(w * h), tmp = new Float32Array(w * h), k = 2 * r + 1, L = Math.max(w, h) + k, g = new Float32Array(L), hh = new Float32Array(L);
    var pick = isMax ? Math.max : Math.min, fill = isMax ? -Infinity : Infinity;
    function line(get, set, n) {
      var m = Math.ceil((n + 2 * r) / k) * k, i;
      for (i = 0; i < m; i++) { var j = i - r, v = j >= 0 && j < n ? get(j) : fill; g[i] = i % k === 0 ? v : pick(g[i - 1], v); }
      for (i = m - 1; i >= 0; i--) { var j2 = i - r, v2 = j2 >= 0 && j2 < n ? get(j2) : fill; hh[i] = (i + 1) % k === 0 || i === m - 1 ? v2 : pick(hh[i + 1], v2); }
      for (i = 0; i < n; i++) set(i, pick(hh[i], g[i + 2 * r]));
    }
    var y, x;
    for (y = 0; y < h; y++) { var o = y * w; line(function (j) { return a[o + j]; }, function (j, v) { tmp[o + j] = v; }, w); }
    for (x = 0; x < w; x++) line(function (j) { return tmp[j * w + x]; }, function (j, v) { out[j * w + x] = v; }, h);
    return out;
  }
  /* Anti-aliased fill of polygons (nonzero winding), coordinates in pixels. → coverage 0…1. */
  function rasterPolys(polys, w, h, S) {
    S = S || 8;
    var cov = new Float32Array(w * h), edges = [], ymin = Infinity, ymax = -Infinity, k = 1 / S;
    polys.forEach(function (p) {
      for (var i = 0; i < p.length; i++) {
        var a = p[i], b = p[(i + 1) % p.length];
        if (a[1] === b[1]) continue;
        edges.push(a[0], a[1], b[0], b[1]);
        ymin = Math.min(ymin, a[1], b[1]); ymax = Math.max(ymax, a[1], b[1]);
      }
    });
    if (!edges.length) return cov;
    var y0 = Math.max(0, Math.floor(ymin)), y1 = Math.min(h, Math.ceil(ymax)), xs = [], E = edges.length;
    for (var y = y0; y < y1; y++) {
      var row = y * w;
      for (var s = 0; s < S; s++) {
        var sy = y + (s + 0.5) * k;
        xs.length = 0;
        for (var e = 0; e < E; e += 4) {
          var ay = edges[e + 1], by = edges[e + 3];
          if ((sy >= ay && sy < by) || (sy >= by && sy < ay)) xs.push({ x: edges[e] + (sy - ay) * (edges[e + 2] - edges[e]) / (by - ay), d: by > ay ? 1 : -1 });
        }
        if (xs.length < 2) continue;
        xs.sort(function (m, n) { return m.x - n.x; });
        var wind = 0, start = 0;
        for (var j = 0; j < xs.length; j++) {
          var before = wind;
          wind += xs[j].d;
          if (before === 0 && wind !== 0) start = xs[j].x;
          else if (before !== 0 && wind === 0) span(cov, row, w, start, xs[j].x, k);
        }
      }
    }
    for (var i2 = 0; i2 < cov.length; i2++) if (cov[i2] > 1) cov[i2] = 1;
    return cov;
  }
  function span(cov, row, w, xa, xb, k) {
    xa = clamp(xa, 0, w); xb = clamp(xb, 0, w);
    if (xb <= xa) return;
    var ia = Math.floor(xa), ib = Math.floor(xb);
    if (ia === ib) { cov[row + Math.min(ia, w - 1)] += (xb - xa) * k; return; }
    cov[row + ia] += (ia + 1 - xa) * k;
    for (var i = ia + 1; i < ib; i++) cov[row + i] += k;
    if (ib < w) cov[row + ib] += (xb - ib) * k;
  }
  /* Shape onto the current mask. base null = no cut-out yet (everything kept). */
  function combineShape(base, cov, w, h, mode, combine) {
    var n = w * h, out = new Float32Array(n), i;
    if (combine === 'replace') { for (i = 0; i < n; i++) out[i] = mode === 'keep' ? cov[i] : 1 - cov[i]; return out; }
    for (i = 0; i < n; i++) {
      var a = base ? base[i] : 1;
      out[i] = combine === 'add' ? a + cov[i] * (1 - a) : combine === 'intersect' ? a * (mode === 'remove' ? 1 - cov[i] : cov[i]) : a * (1 - cov[i]);
    }
    return out;
  }
  /* Round brush strokes (pixels): hard = anti-aliased disc, soft = full to 45 % of the radius then a linear falloff. */
  function paintStroke(a, w, h, st) {
    var r = Math.max(0.5, st.r), pts = st.pts, cov = new Float32Array(0), bx0 = w, by0 = h, bx1 = 0, by1 = 0, i;
    pts.forEach(function (p) { bx0 = Math.min(bx0, p[0]); by0 = Math.min(by0, p[1]); bx1 = Math.max(bx1, p[0]); by1 = Math.max(by1, p[1]); });
    var x0 = Math.max(0, Math.floor(bx0 - r - 1)), y0 = Math.max(0, Math.floor(by0 - r - 1)), x1 = Math.min(w, Math.ceil(bx1 + r + 1)), y1 = Math.min(h, Math.ceil(by1 + r + 1));
    if (x1 <= x0 || y1 <= y0) return a;
    var bw = x1 - x0, bh = y1 - y0;
    cov = new Float32Array(bw * bh);
    function stamp(cx, cy) {
      var sx0 = Math.max(x0, Math.floor(cx - r - 1)), sy0 = Math.max(y0, Math.floor(cy - r - 1)), sx1 = Math.min(x1, Math.ceil(cx + r + 1)), sy1 = Math.min(y1, Math.ceil(cy + r + 1));
      for (var y = sy0; y < sy1; y++) for (var x = sx0; x < sx1; x++) {
        var d = Math.sqrt((x + 0.5 - cx) * (x + 0.5 - cx) + (y + 0.5 - cy) * (y + 0.5 - cy));
        var c = st.hard ? clamp(r + 0.5 - d, 0, 1) : d <= r * 0.45 ? 1 : d >= r ? 0 : (r - d) / (r * 0.55);
        var j = (y - y0) * bw + (x - x0);
        if (c > cov[j]) cov[j] = c;
      }
    }
    var step = Math.max(0.35, r * 0.25);
    stamp(pts[0][0], pts[0][1]);
    for (i = 1; i < pts.length; i++) {
      var ax = pts[i - 1][0], ay = pts[i - 1][1], dx = pts[i][0] - ax, dy = pts[i][1] - ay, d = Math.sqrt(dx * dx + dy * dy);
      for (var t = step; t < d; t += step) stamp(ax + dx * t / d, ay + dy * t / d);
      stamp(pts[i][0], pts[i][1]);
    }
    for (var y = 0; y < bh; y++) for (var x = 0; x < bw; x++) {
      var c2 = cov[y * bw + x];
      if (!c2) continue;
      var k = (y + y0) * w + x + x0;
      a[k] = st.mode === 'keep' ? a[k] + c2 * (1 - a[k]) : a[k] * (1 - c2);
    }
    return a;
  }
  function full(w, h) { var a = new Float32Array(w * h); a.fill(1); return a; }
  /* Edge shift (contract < 0 < expand, pixels), smooth (pixels), feather (pixels). */
  function shiftEdge(a, w, h, px) { return px ? morph(a, w, h, Math.abs(px), px > 0) : a; }
  function smoothEdge(a, w, h, px) {
    if (!(px >= 0.5)) return a;
    var b = blur(a, w, h, px), n = w * h;
    for (var i = 0; i < n; i++) { var t = clamp((b[i] - 0.5) * 2.2 + 0.5, 0, 1); b[i] = t * t * (3 - 2 * t); }
    return b;
  }
  /* Luminance guided filter (He et al.) at full resolution. */
  function guided(I, p, w, h, r, eps) {
    var n = w * h, i, II = new Float32Array(n), Ip = new Float32Array(n);
    var mI = boxBlur(I, w, h, r), mp = boxBlur(p, w, h, r);
    for (i = 0; i < n; i++) { II[i] = I[i] * I[i]; Ip[i] = I[i] * p[i]; }
    var mII = boxBlur(II, w, h, r, II), mIp = boxBlur(Ip, w, h, r, Ip), A = new Float32Array(n), B = new Float32Array(n);
    for (i = 0; i < n; i++) { var v = mII[i] - mI[i] * mI[i], cv = mIp[i] - mI[i] * mp[i]; A[i] = cv / (v + eps); B[i] = mp[i] - A[i] * mI[i]; }
    var mA = boxBlur(A, w, h, r, A), mB = boxBlur(B, w, h, r, B), out = new Float32Array(n);
    for (i = 0; i < n; i++) out[i] = clamp(mA[i] * I[i] + mB[i], 0, 1);
    return out;
  }
  /* Local colour estimates: the mean colour of definite foreground (weight wF) and background (wB) around each pixel. */
  function localMeans(rgb, wt, w, h, r) {
    var n = w * h, ws = boxBlur(wt, w, h, r), out = [], plane = new Float32Array(n);
    for (var c = 0; c < 3; c++) {
      for (var i = 0; i < n; i++) plane[i] = rgb[i * 4 + c] * wt[i];
      var s = boxBlur(plane, w, h, r), m = new Float32Array(n);
      for (var j = 0; j < n; j++) m[j] = ws[j] > 1e-4 ? s[j] / ws[j] : -1;
      out.push(m);
    }
    out.push(ws);
    return out;
  }
  /* Edge matting: in a band of ±r px around the current edge, alpha = the projection of the pixel's colour between the
     local foreground and background colours (where they differ), blended with a guided filter where they do not.
     Inside the band's inner side stays 1, outside 0. Gives true partial alpha for hair and soft edges. */
  function matte(rgb, a, w, h, r) {
    var n = w * h, i, bin = new Float32Array(n);
    for (i = 0; i < n; i++) bin[i] = a[i] >= 0.5 ? 1 : 0;
    var inner = morph(bin, w, h, r, false), outer = morph(bin, w, h, r, true);
    var wF = new Float32Array(n), wB = new Float32Array(n), lum = new Float32Array(n);
    for (i = 0; i < n; i++) { wF[i] = inner[i]; wB[i] = 1 - outer[i]; lum[i] = (0.299 * rgb[i * 4] + 0.587 * rgb[i * 4 + 1] + 0.114 * rgb[i * 4 + 2]) / 255; }
    var R2 = Math.max(2, r * 2), F = localMeans(rgb, wF, w, h, R2), B = localMeans(rgb, wB, w, h, R2);
    var g = guided(lum, a, w, h, Math.max(1, Math.round(r / 2)), 1e-3), out = new Float32Array(n), thr = 40 * 40 * 3;
    for (i = 0; i < n; i++) {
      if (inner[i] >= 1) { out[i] = 1; continue; }
      if (outer[i] <= 0) { out[i] = 0; continue; }
      var ok = F[0][i] >= 0 && B[0][i] >= 0, dot = 0, den = 0;
      if (ok) for (var c = 0; c < 3; c++) { var d = F[c][i] - B[c][i]; dot += (rgb[i * 4 + c] - B[c][i]) * d; den += d * d; }
      var conf = ok ? Math.min(1, den / thr) : 0, pr = den > 0 ? clamp(dot / den, 0, 1) : g[i];
      out[i] = conf * pr + (1 - conf) * g[i];
    }
    return out;
  }
  /* Automatic edge matting after the model (le-bgremove-worker.js). soft = the model's mask (0…1, upscaled), hard = the
     same mask hardened (and despeckled). Confident inside / outside keep the hard value; the uncertain band (±r px around
     the hard edge, plus every pixel the model was unsure about) gets alpha from the local foreground / background colour
     model, blended with the model's own soft mask where those colours are too close to tell apart. */
  function autoMatte(rgb, soft, hard, w, h, r) {
    /* Memory (this runs in the remover's worker, on phones too): one plane in and one out for the box means, reused,
       and the band as bytes. The band is where the box mean of the hard mask is neither all inside (erode) nor all
       outside (dilate), plus a dilation of the pixels the model was unsure about; binary erode / dilate through a box
       mean is a square window, several times faster than the min / max filter. */
    var n = w * h, i, src = new Float32Array(n), mean = new Float32Array(n), band = new Uint8Array(n), nb = 0;
    for (i = 0; i < n; i++) src[i] = hard[i] > 0.002 && soft[i] > 0.06 && soft[i] < 0.94 ? 1 : 0;
    boxBlur(src, w, h, Math.max(1, Math.round(r / 2)), mean);
    for (i = 0; i < n; i++) band[i] = mean[i] > 1e-4 ? 1 : 0;
    for (i = 0; i < n; i++) src[i] = hard[i] >= 0.5 ? 1 : 0;
    boxBlur(src, w, h, r, mean);
    for (i = 0; i < n; i++) { if (!(mean[i] > 1 - 1e-4) && mean[i] > 1e-4) band[i] = 1; nb += band[i]; }
    src = mean = null;
    /* The local colour means are smooth (radius 3r): work them out on a grid f times coarser, then read per pixel.
       The weights are 1 for every confident pixel on that side of the hard mask (outside the band), 0 elsewhere. */
    var R2 = Math.max(3, r * 3), f = clamp(Math.round(R2 / 8), 1, 4), cw = Math.ceil(w / f), ch = Math.ceil(h / f);
    function coarse(fg) {
      var cn = cw * ch, sw = new Float32Array(cn), pl = [new Float32Array(cn), new Float32Array(cn), new Float32Array(cn)], x, y, j;
      for (y = 0; y < h; y++) { var row = ((y / f) | 0) * cw; for (x = 0; x < w; x++) { j = y * w + x; if (band[j] || (hard[j] >= 0.5) !== fg) continue; var q2 = row + ((x / f) | 0); sw[q2] += 1; pl[0][q2] += rgb[j * 4]; pl[1][q2] += rgb[j * 4 + 1]; pl[2][q2] += rgb[j * 4 + 2]; } }
      var rr = Math.max(1, Math.round(R2 / f)), bw = boxBlur(sw, cw, ch, rr), out2 = [];
      for (var c2 = 0; c2 < 3; c2++) { var bp = boxBlur(pl[c2], cw, ch, rr); for (j = 0; j < cn; j++) bp[j] = bw[j] > 1e-4 ? bp[j] / bw[j] : -1; out2.push(bp); }
      return out2;
    }
    var F = coarse(true), B = coarse(false);
    var g = soft, out = new Float32Array(n), thr = 40 * 40 * 3;
    for (i = 0; i < n; i++) {
      if (!band[i]) { out[i] = hard[i] >= 0.5 ? 1 : hard[i] <= 0.002 ? 0 : hard[i]; continue; }
      var ci = (((i / w) | 0) / f | 0) * cw + (((i % w) / f) | 0);
      var ok = F[0][ci] >= 0 && B[0][ci] >= 0, dot = 0, den = 0;
      if (ok) for (var c = 0; c < 3; c++) { var d = F[c][ci] - B[c][ci]; dot += (rgb[i * 4 + c] - B[c][ci]) * d; den += d * d; }
      var conf = ok ? Math.min(1, den / thr) : 0, pr = den > 0 ? clamp(dot / den, 0, 1) : g[i];
      var v = conf * pr + (1 - conf) * g[i];
      /* where the model was fairly sure of the subject, colour alone may not punch it through: a skin highlight or a
         white shirt next to a light backdrop projects onto the backdrop colour and would turn half-transparent */
      if (g[i] > 0.5) v = Math.max(v, Math.min(1, (g[i] - 0.5) * 2));
      out[i] = v < 0.03 ? 0 : v > 0.97 ? 1 : v;
    }
    return { a: out, band: nb / n };
  }
  /* Colour decontamination (blur-fusion foreground estimate): removes the old backdrop colour from edge pixels. → new RGBA. */
  function decontaminate(rgb, a, w, h, r) {
    var n = w * h, inv = new Float32Array(n), i;
    for (i = 0; i < n; i++) inv[i] = 1 - a[i];
    var F = localMeans(rgb, a, w, h, r), B = localMeans(rgb, inv, w, h, r), out = new Uint8ClampedArray(rgb);
    for (i = 0; i < n; i++) {
      var al = a[i];
      if (al >= 0.995 || al <= 0.005) continue;
      for (var c = 0; c < 3; c++) {
        var f = F[c][i] < 0 ? rgb[i * 4 + c] : F[c][i], b = B[c][i] < 0 ? rgb[i * 4 + c] : B[c][i];
        out[i * 4 + c] = clamp(Math.round(f + al * (rgb[i * 4 + c] - al * f - (1 - al) * b)), 0, 255);
      }
    }
    return out;
  }
  /* Backdrop colour → removal 0…1 (1 = goes). Soft ramp from tolerance to tolerance × (1 + softness). */
  function colorRemoval(rgb, w, h, col, tol, soft, seeds) {
    var n = w * h, lim = tol / 100 * 441.7, lim2 = Math.max(lim * (1 + soft), lim + 1), rem = new Float32Array(n), i;
    function score(j) {
      var dr = rgb[j * 4] - col[0], dg = rgb[j * 4 + 1] - col[1], db = rgb[j * 4 + 2] - col[2], d = Math.sqrt(dr * dr + dg * dg + db * db);
      return d <= lim ? 1 : d >= lim2 ? 0 : (lim2 - d) / (lim2 - lim);
    }
    if (!seeds) { for (i = 0; i < n; i++) rem[i] = score(i); return rem; }
    var seen = new Uint8Array(n), stack = new Int32Array(n), sp = 0;
    seeds.forEach(function (s) { var j = s[1] * w + s[0]; if (s[0] >= 0 && s[1] >= 0 && s[0] < w && s[1] < h && !seen[j]) { seen[j] = 1; stack[sp++] = j; } });
    while (sp) {
      var j = stack[--sp], v = score(j);
      rem[j] = v;
      if (v <= 0) continue;
      var x = j % w, y = (j - x) / w;
      if (x > 0 && !seen[j - 1]) { seen[j - 1] = 1; stack[sp++] = j - 1; }
      if (x < w - 1 && !seen[j + 1]) { seen[j + 1] = 1; stack[sp++] = j + 1; }
      if (y > 0 && !seen[j - w]) { seen[j - w] = 1; stack[sp++] = j - w; }
      if (y < h - 1 && !seen[j + w]) { seen[j + w] = 1; stack[sp++] = j + w; }
    }
    return rem;
  }
  /* 8-connected components of alpha ≥ 0.5. */
  function components(a, w, h) {
    var n = w * h, lab = new Int32Array(n), stack = new Int32Array(n), next = 0;
    for (var s = 0; s < n; s++) {
      if (lab[s] || a[s] < 0.5) continue;
      next++; var sp = 0; stack[sp++] = s; lab[s] = next;
      while (sp) {
        var j = stack[--sp], x = j % w, y = (j - x) / w;
        for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
          var X = x + dx, Y = y + dy;
          if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
          var k = Y * w + X;
          if (!lab[k] && a[k] >= 0.5) { lab[k] = next; stack[sp++] = k; }
        }
      }
    }
    return { lab: lab, count: next };
  }
  /* Click hints on a mask: keep the parts that hold a positive point, drop the parts that hold only negative points,
     and erase a small disc around negatives that sit on a kept part. Soft edges follow their part. */
  function applyHints(a, w, h, pos, neg, rad) {
    var C = components(a, w, h), lab = C.lab, keep = {}, drop = {}, missed = [], i;
    /* soft pixels belong to the nearest labelled part: grow the labels 2 px into the soft edge */
    function at(p) { var x = clamp(Math.floor(p[0]), 0, w - 1), y = clamp(Math.floor(p[1]), 0, h - 1); return lab[y * w + x]; }
    pos.forEach(function (p, k) { var L = at(p); if (L) keep[L] = 1; else missed.push(k); });
    neg.forEach(function (p) { var L = at(p); if (L && !keep[L]) drop[L] = 1; });
    var out = new Float32Array(a), anyKeep = pos.length > 0 && Object.keys(keep).length > 0;
    var grown = morph(new Float32Array(lab), w, h, 3, true);
    for (i = 0; i < w * h; i++) {
      var L2 = lab[i] || grown[i];
      if (!L2) { if (anyKeep) out[i] = 0; continue; }   /* faint haze away from every part */
      if (drop[L2] || (anyKeep && !keep[L2])) out[i] = 0;
    }
    neg.forEach(function (p) { var L = at(p); if (!L || keep[L]) paintStroke(out, w, h, { mode: 'erase', r: rad, hard: false, pts: [p] }); });
    return { a: out, parts: C.count, kept: Object.keys(keep).length, dropped: Object.keys(drop).length, missed: missed };
  }

  /* ================================================================ PNG (Node: zlib; the studio uses canvas) */
  var CRC = null;
  function crc32(buf, s, e) {
    if (!CRC) { CRC = new Int32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c; } }
    var x = -1;
    for (var i = s; i < e; i++) x = CRC[(x ^ buf[i]) & 255] ^ (x >>> 8);
    return (x ^ -1) >>> 0;
  }
  function zlib() { try { return typeof require === 'function' ? require('zlib') : null; } catch (e) { return null; } }
  /* K.codec { encode(a, w, h) → data URI, decode(uri) → { w, h, a } | null }: a PNG codec for a browser page that runs file
     operations (the command line's engine sets one; it decodes the masks it needs before a batch). Node uses zlib. */
  function pngEncode(a, w, h) {
    var Z = zlib();
    if (!Z) return K.codec ? K.codec.encode(a, w, h) : null;
    var raw = Buffer.alloc((w * 4 + 1) * h);
    for (var y = 0; y < h; y++) {
      var o = y * (w * 4 + 1);
      raw[o] = 0;
      for (var x = 0; x < w; x++) { var p = o + 1 + x * 4; raw[p] = raw[p + 1] = raw[p + 2] = 255; raw[p + 3] = Math.round(clamp(a[y * w + x], 0, 1) * 255); }
    }
    function chunk(type, data) {
      var b = Buffer.alloc(12 + data.length);
      b.writeUInt32BE(data.length, 0); b.write(type, 4, 'ascii'); data.copy(b, 8);
      b.writeUInt32BE(crc32(b, 4, 8 + data.length), 8 + data.length);
      return b;
    }
    var ih = Buffer.alloc(13);
    ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6; ih[10] = 0; ih[11] = 0; ih[12] = 0;
    var png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', Z.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
    return 'data:image/png;base64,' + png.toString('base64');
  }
  /* A PNG data: URI → mask plane (alpha, or luminance when fully opaque). Non-interlaced 8-bit only. */
  function pngDecode(uri) {
    var Z = zlib(), m = /^data:image\/png;base64,(.+)$/i.exec(String(uri || '').replace(/\s+/g, ''));
    if (!Z && m && K.codec) return K.codec.decode(uri) || null;
    if (!Z || !m) return null;
    var b = Buffer.from(m[1], 'base64');
    if (b.length < 33 || b.readUInt32BE(0) !== 0x89504E47) return null;
    var p = 8, w = 0, h = 0, depth = 0, ct = 0, il = 0, idat = [], pal = null, trns = null;
    while (p + 8 <= b.length) {
      var len = b.readUInt32BE(p), type = b.toString('ascii', p + 4, p + 8), d = b.slice(p + 8, p + 8 + len);
      if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; ct = d[9]; il = d[12]; }
      else if (type === 'PLTE') pal = d; else if (type === 'tRNS') trns = d; else if (type === 'IDAT') idat.push(d); else if (type === 'IEND') break;
      p += 12 + len;
    }
    if (depth !== 8 || il || !w || !h || w * h > MAX_SIDE * MAX_SIDE) return null;
    var ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct];
    if (!ch) return null;
    var raw = Z.inflateSync(Buffer.concat(idat)), stride = w * ch, cur = new Uint8Array(stride), prev = new Uint8Array(stride), a = new Float32Array(w * h), lum = new Float32Array(w * h), opaque = true;
    for (var y = 0; y < h; y++) {
      var f = raw[y * (stride + 1)], o = y * (stride + 1) + 1;
      for (var i = 0; i < stride; i++) {
        var x = raw[o + i], L = i >= ch ? cur[i - ch] : 0, U = prev[i], UL = i >= ch ? prev[i - ch] : 0;
        if (f === 1) x += L; else if (f === 2) x += U; else if (f === 3) x += (L + U) >> 1;
        else if (f === 4) { var pp = L + U - UL, pa = Math.abs(pp - L), pb = Math.abs(pp - U), pc = Math.abs(pp - UL); x += pa <= pb && pa <= pc ? L : pb <= pc ? U : UL; }
        cur[i] = x & 255;
      }
      for (var xx = 0; xx < w; xx++) {
        var q0 = xx * ch, r, g, bb, al = 255;
        if (ct === 0 || ct === 4) { r = g = bb = cur[q0]; if (ct === 4) al = cur[q0 + 1]; }
        else if (ct === 3) { var k = cur[q0] * 3; r = pal ? pal[k] : 0; g = pal ? pal[k + 1] : 0; bb = pal ? pal[k + 2] : 0; al = trns && cur[q0] < trns.length ? trns[cur[q0]] : 255; }
        else { r = cur[q0]; g = cur[q0 + 1]; bb = cur[q0 + 2]; if (ct === 6) al = cur[q0 + 3]; }
        if (al < 255) opaque = false;
        a[y * w + xx] = al / 255; lum[y * w + xx] = (0.299 * r + 0.587 * g + 0.114 * bb) / 255;
      }
      var t = prev; prev = cur; cur = t;
    }
    return { w: w, h: h, a: opaque ? lum : a };
  }
  function resample(a, w, h, W, H) {
    if (w === W && h === H) return a;
    var out = new Float32Array(W * H), sx = w / W, sy = h / H;
    for (var y = 0; y < H; y++) {
      var fy = clamp((y + 0.5) * sy - 0.5, 0, h - 1), y0 = Math.floor(fy), y1 = Math.min(h - 1, y0 + 1), ty = fy - y0;
      for (var x = 0; x < W; x++) {
        var fx = clamp((x + 0.5) * sx - 0.5, 0, w - 1), x0 = Math.floor(fx), x1 = Math.min(w - 1, x0 + 1), tx = fx - x0;
        out[y * W + x] = (a[y0 * w + x0] * (1 - tx) + a[y0 * w + x1] * tx) * (1 - ty) + (a[y1 * w + x0] * (1 - tx) + a[y1 * w + x1] * tx) * ty;
      }
    }
    return out;
  }
  /* Photo size from a data: URI header (PNG, JPEG), for the mask's resolution in a file. */
  function imageSize(uri) {
    var m = /^data:image\/(png|jpeg|jpg);base64,(.+)$/i.exec(String(uri || '').slice(0, 200000).replace(/\s+/g, ''));
    if (!m || typeof Buffer === 'undefined') return null;
    var b = Buffer.from(m[2].slice(0, 87380 - (87380 % 4)), 'base64');
    if (/png/i.test(m[1])) return b.length > 24 ? { w: b.readUInt32BE(16), h: b.readUInt32BE(20) } : null;
    for (var p = 2; p + 9 < b.length;) {
      if (b[p] !== 0xFF) { p++; continue; }
      var mk = b[p + 1];
      if (mk >= 0xC0 && mk <= 0xCF && mk !== 0xC4 && mk !== 0xC8 && mk !== 0xCC) return { w: b.readUInt16BE(p + 7), h: b.readUInt16BE(p + 5) };
      p += 2 + b.readUInt16BE(p + 2);
    }
    return null;
  }
  function maskDims(f, photo) {
    var pw = photo ? photo.w : f.pw, ph = photo ? photo.h : f.ph, cap = photo ? MAX_SIDE : FILE_SIDE, s = Math.min(photo ? 1 : 1e9, cap / Math.max(pw, ph));
    return { w: Math.max(1, Math.round(pw * s)), h: Math.max(1, Math.round(ph * s)) };
  }

  /* ================================================================ the mask operations, on planes */
  /* ctx: { f, w, h, base (Float32 | null), rgb () → RGBA bytes at w × h (studio only) } → { a, info } */
  function polysPx(ctx, polys, u) { return polys.map(function (p) { return p.map(function (pt) { var n = toN(ctx.f, pt, u); return [n[0] * ctx.w, n[1] * ctx.h]; }); }); }
  function sizePx(ctx, v, u) { return u === 'page' ? v * pxPer(ctx.f, ctx.w) : u === 'layer' ? v * ctx.f.cr.w * ctx.w : v * ctx.w; }
  var CORE = {
    'cutout.shape': function (ctx, s) {
      var cov = rasterPolys(polysPx(ctx, s.polys, s.units), ctx.w, ctx.h, 8);
      if (s.feather) cov = blur(cov, ctx.w, ctx.h, sizePx(ctx, s.feather, s.units === 'photo' ? 'page' : s.units) / 2);
      var cv = 0; for (var i = 0; i < cov.length; i++) cv += cov[i];
      return { a: combineShape(ctx.base, cov, ctx.w, ctx.h, s.mode, s.combine), info: { area: r4(cv / cov.length), combine: s.combine, mode: s.mode } };
    },
    'cutout.brush': function (ctx, s) {
      var a = ctx.base ? new Float32Array(ctx.base) : full(ctx.w, ctx.h);
      s.strokes.forEach(function (st) {
        var pts = st.points.map(function (pt) { var n = toN(ctx.f, pt, s.units); return [n[0] * ctx.w, n[1] * ctx.h]; });
        paintStroke(a, ctx.w, ctx.h, { mode: st.mode, hard: st.hard, r: sizePx(ctx, st.size, s.units) / 2, pts: pts });
      });
      return { a: a, info: { strokes: s.strokes.length } };
    },
    'cutout.color': function (ctx, s) {
      var rgb = ctx.rgb(), col = s.color, seed = null;
      if (s.at) { var n = toN(ctx.f, s.at, s.units); seed = [clamp(Math.floor(n[0] * ctx.w), 0, ctx.w - 1), clamp(Math.floor(n[1] * ctx.h), 0, ctx.h - 1)]; }
      if (!col) {   /* the median of a 5 × 5 patch, so one noisy pixel does not decide */
        var rs = [], gs = [], bs = [];
        for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) { var X = clamp(seed[0] + dx, 0, ctx.w - 1), Y = clamp(seed[1] + dy, 0, ctx.h - 1), j = (Y * ctx.w + X) * 4; rs.push(rgb[j]); gs.push(rgb[j + 1]); bs.push(rgb[j + 2]); }
        var med = function (v) { v.sort(function (m, k) { return m - k; }); return v[12]; };
        col = [med(rs), med(gs), med(bs)];
      }
      var rem = colorRemoval(rgb, ctx.w, ctx.h, col, s.tolerance, s.softness, s.contiguous ? [seed] : null);
      if (s.feather) rem = blur(rem, ctx.w, ctx.h, sizePx(ctx, s.feather, 'page') / 2);
      var a = ctx.base ? new Float32Array(ctx.base) : full(ctx.w, ctx.h), gone = 0;
      for (var i = 0; i < a.length; i++) { a[i] *= 1 - rem[i]; if (rem[i] > 0.5) gone++; }
      return { a: a, info: { color: '#' + col.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('').toUpperCase(), removed: r4(gone / a.length) } };
    },
    'cutout.points': function (ctx, s) {
      if (!ctx.base) return null;
      var px = function (pt) { var n = toN(ctx.f, pt, s.units); return [n[0] * ctx.w, n[1] * ctx.h]; };
      var r = applyHints(ctx.base, ctx.w, ctx.h, s.positive.map(px), s.negative.map(px), sizePx(ctx, s.radius, 'page'));
      return { a: r.a, info: { parts: r.parts, partsKept: r.kept, partsDropped: r.dropped, missed: r.missed.length ? r.missed : undefined } };
    },
    'cutout.refine': function (ctx, s) {
      var a = ctx.base ? new Float32Array(ctx.base) : null, w = ctx.w, h = ctx.h, info = {};
      if (!a) return null;
      var k = pxPer(ctx.f, w);
      if (s.shift) a = shiftEdge(a, w, h, s.shift * k);
      if (s.smooth) a = smoothEdge(a, w, h, s.smooth * k);
      if (s.matte) { var rad = s.radius != null ? s.radius * k : Math.max(3, Math.round(Math.max(w, h) * 0.006)); a = matte(ctx.rgb(), a, w, h, Math.max(2, Math.round(rad))); info.band = Math.round(rad); }
      if (s.feather) a = blur(a, w, h, s.feather * k / 2);
      if (s.decontaminate) info.photo = decontaminate(ctx.rgb(), a, w, h, Math.max(3, Math.round(Math.max(w, h) * 0.008)));
      return { a: a, info: info };
    },
    'cutout.clean': function (ctx, s) {
      if (!ctx.base) return null;
      var a = new Float32Array(ctx.base), w = ctx.w, h = ctx.h, n = w * h, i, L, info = { removedParts: 0, removedArea: 0, filledHoles: 0, filledArea: 0, keptGaps: 0, clearedFaint: 0 };
      if (s.faint) for (i = 0; i < n; i++) if (a[i] > 0 && a[i] < s.faint) { a[i] = 0; info.clearedFaint++; }
      info.clearedFaint = r4(info.clearedFaint / n);
      if (s.islands || s.keep) {
        var C = components(a, w, h), NC = C.count + 1, size = new Int32Array(NC);
        for (i = 0; i < n; i++) if (C.lab[i]) size[C.lab[i]]++;
        var order = []; for (L = 1; L < NC; L++) order.push(L);
        order.sort(function (p, q) { return size[q] - size[p]; });
        var big = order.length ? size[order[0]] : 0, drop = new Uint8Array(NC), gone = 0;
        order.forEach(function (Lb, rank) {
          var small = s.keep ? rank >= s.keep : rank > 0 && size[Lb] < s.islands * n && size[Lb] < big * 0.15;
          if (small) { drop[Lb] = 1; info.removedParts++; gone += size[Lb]; }
        });
        if (info.removedParts) {
          /* the dropped part's soft rim (alpha under 0.5, not labelled) goes with it: grow the drop 2 px into soft pixels
             that touch no kept part */
          var near = new Int8Array(n);   /* 1 = next to a dropped part, 2 = next to a kept part */
          for (i = 0; i < n; i++) {
            L = C.lab[i];
            if (L && drop[L]) { a[i] = 0; continue; }
            if (L || a[i] <= 0) continue;
            var x = i % w, y = (i - x) / w, dk = 0, kk = 0;
            for (var dy = -2; dy <= 2 && !kk; dy++) for (var dx = -2; dx <= 2; dx++) {
              var X = x + dx, Y = y + dy;
              if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
              var M = C.lab[Y * w + X];
              if (M) { if (drop[M]) dk = 1; else { kk = 1; break; } }
            }
            near[i] = kk ? 2 : dk ? 1 : 0;
          }
          for (i = 0; i < n; i++) if (near[i] === 1) a[i] = 0;
        }
        info.removedArea = r4(gone / n);
      }
      if (s.holes) {
        var inv = new Float32Array(n); for (i = 0; i < n; i++) inv[i] = 1 - a[i];
        var Ci = components(inv, w, h), NI = Ci.count + 1, hs = new Int32Array(NI), edge = new Uint8Array(NI), sr = ctx.rgb ? new Float64Array(NI * 3) : null, rgb = ctx.rgb ? ctx.rgb() : null;
        for (i = 0; i < n; i++) {
          L = Ci.lab[i]; if (!L) continue;
          hs[L]++;
          var xx = i % w, yy = (i - xx) / w;
          if (xx === 0 || yy === 0 || xx === w - 1 || yy === h - 1) edge[L] = 1;
          if (sr) { sr[L * 3] += rgb[i * 4]; sr[L * 3 + 1] += rgb[i * 4 + 1]; sr[L * 3 + 2] += rgb[i * 4 + 2]; }
        }
        /* with the photo's pixels, a hole the colour of the backdrop is a real gap (between an arm and the body): kept open */
        var bg = null;
        if (sr && !s.gaps) {
          var bn = 0, bs = [0, 0, 0];
          for (L = 1; L < NI; L++) if (edge[L]) { bn += hs[L]; bs[0] += sr[L * 3]; bs[1] += sr[L * 3 + 1]; bs[2] += sr[L * 3 + 2]; }
          if (bn) bg = [bs[0] / bn, bs[1] / bn, bs[2] / bn];
        }
        var fill = new Uint8Array(NI), filled = 0;
        for (L = 1; L < NI; L++) {
          if (edge[L] || hs[L] > s.holes * n) continue;
          if (bg) {
            var m = [sr[L * 3] / hs[L], sr[L * 3 + 1] / hs[L], sr[L * 3 + 2] / hs[L]];
            if (Math.sqrt(Math.pow(m[0] - bg[0], 2) + Math.pow(m[1] - bg[1], 2) + Math.pow(m[2] - bg[2], 2)) < 30) { info.keptGaps++; continue; }
          }
          fill[L] = 1; info.filledHoles++; filled += hs[L];
        }
        if (filled) for (i = 0; i < n; i++) if (fill[Ci.lab[i]]) a[i] = 1;
        info.filledArea = r4(filled / n);
      }
      return { a: a, info: info };
    }
  };
  function stats(a) {
    var kept = 0, soft = 0;
    for (var i = 0; i < a.length; i++) { if (a[i] >= 0.5) kept++; if (a[i] > 0.02 && a[i] < 0.98) soft++; }
    return { kept: r4(kept / a.length), soft: r4(soft / a.length) };
  }
  var SPEC = { 'cutout.shape': shapeSpec, 'cutout.brush': brushSpec, 'cutout.color': colorSpec, 'cutout.points': pointsSpec, 'cutout.refine': refineSpec, 'cutout.clean': cleanSpec };

  /* ================================================================ design files (le-link) */
  /* name, the layer, its numeric box, op, path, E(code, message, path) → result. Changes the layer in place. */
  function fileOp(name, layer, box, op, path, E) {
    if (!layer || layer.type !== 'image') throw E('invalid', (layer ? '"' + layer.id + '" is a ' + layer.type + ' layer' : 'That layer') + '; ' + name + ' needs a photo layer.', path + '/id');
    if (!layer.src) throw E('invalid', 'The photo slot "' + layer.id + '" is empty. Fill it first (image.fill).', path + '/id');
    if (name === 'image.crop') { var r = cropCompute(layer, box, op, path, E); layer.x = r.x; layer.y = r.y; layer.w = r.w; layer.h = r.h; layer.crop = r.crop; return { updated: [layer.id], crop: r.crop, box: { x: r.x, y: r.y, w: r.w, h: r.h } }; }
    /* The photo's pixels, when the reader has them (K.pixels: the justedit engine, which has the photo open). Without
       them the operations that look at colours are refused. */
    var px = K.pixels ? K.pixels(layer.src) : null;
    var noPixels = ' needs the photo\'s pixels, which this reader does not have. justedit (apply, cutout, batch) and MCP (design_apply, photos_cutout) open the photo and run it; so does agent mode in the app.';
    if (!px && (name === 'cutout.color' || name === 'cutout.points')) throw E('unsupported', name + noPixels + ' cutout.shape and cutout.brush work here.', path + '/op');
    var s = SPEC[name](op, path, E);
    if (!px && name === 'cutout.refine' && (s.matte || s.decontaminate)) throw E('unsupported', '"' + (s.matte ? 'matte' : 'decontaminate') + '"' + noPixels + ' "shift", "smooth" and "feather" work here.', path + (s.matte ? '/matte' : '/decontaminate'));
    if (name === 'cutout.points' && s.rerun) throw E('unsupported', 'cutout.points with "box" or "rerun" runs the cut-out model again. Here use image.cutout with "box" (justedit and MCP run the model), then cutout.points with the hints.', path + (s.box ? '/box' : '/rerun'));
    if (!zlib() && !K.codec) throw E('unsupported', name + ' in a file needs the command line (Node). In the app use agent mode (window.LEAgent).', path + '/op');
    var f = frame(layer, box), cur = layer.cutout && layer.cutout.src, base = null, dims;
    var needBase = name !== 'cutout.shape' || s.combine !== 'replace';
    if (cur && needBase) {
      var d = pngDecode(cur);
      if (!d) throw E('unsupported', 'The current cut-out mask is not a PNG data: URI, so it cannot be changed here. Use "combine": "replace", or agent mode.', path + '/combine');
      base = d.a; dims = { w: d.w, h: d.h };
    }
    if ((name === 'cutout.refine' || name === 'cutout.clean' || name === 'cutout.points') && !base) throw E('invalid', '"' + layer.id + '" has no cut-out to ' + (name === 'cutout.clean' ? 'clean' : name === 'cutout.points' ? 'steer' : 'refine') + '. Make one first (image.cutout, earlier in the same batch or before, or cutout.shape).', path + '/id');
    if (!dims) dims = maskDims(f, px ? { w: px.w, h: px.h } : imageSize(layer.src));
    var ctx = { f: f, w: dims.w, h: dims.h, base: base };
    if (px) { var rgbCache = null; ctx.rgb = function () { return rgbCache || (rgbCache = px.rgb(dims.w, dims.h)); }; }
    var out = CORE[name](ctx, s);
    var newPhoto = out.info.photo;
    delete out.info.photo;
    var old = isObj(layer.cutout) ? layer.cutout : {};
    layer.cutout = Object.assign({}, old, { src: pngEncode(out.a, dims.w, dims.h) });
    if (!old.model) layer.cutout.model = 'manual';
    var res = Object.assign({ updated: [layer.id], mask: { width: dims.w, height: dims.h } }, out.info, stats(out.a));
    /* decontaminate: the edge colours are baked into a copy of the photo, which takes the layer's place */
    if (newPhoto && px && px.photo) { res.original = layer.src; layer.src = px.photo(newPhoto, dims.w, dims.h); res.photo = 'decontaminated'; }
    if (!(op && op.feedback === false)) res.feedback = fileFeedback(out.a, dims.w, dims.h, layer);
    return res;
  }
  /* Files have no photo pixels here: the shape of the mask only (loose parts → brush strokes that erase them). */
  function fileFeedback(a, w, h, layer) {
    var C = components(a, w, h), NC = C.count + 1, size = new Int32Array(NC), sx = new Float64Array(NC), sy = new Float64Array(NC), i, L, n = w * h;
    for (i = 0; i < n; i++) { L = C.lab[i]; if (L) { size[L]++; sx[L] += i % w; sy[L] += Math.floor(i / w); } }
    var parts = []; for (L = 1; L < NC; L++) parts.push({ L: L, size: size[L] });
    parts.sort(function (p, q) { return q.size - p.size; });
    var big = parts.length ? parts[0].size : 0, min = Math.max(3, n * 0.00005);
    var isl = parts.slice(1).filter(function (p) { return p.size >= min && p.size < big * 0.15; });
    var st = stats(a), issues = [];
    if (st.kept < 0.01) issues.push({ issue: 'empty', severity: 'high', why: 'Almost nothing is kept.', op: null });
    if (isl.length > 3) issues.push({ issue: 'islands', severity: 'medium', why: isl.length + ' loose parts away from the main shape.', op: { op: 'cutout.clean', id: layer.id } });
    else if (isl.length) issues.push({ issue: 'islands', severity: 'medium', why: isl.length + ' loose part(s) away from the main shape.', op: { op: 'cutout.brush', id: layer.id, units: 'photo', strokes: isl.slice(0, 8).map(function (p) { return { mode: 'erase', size: r4(Math.max(0.01, 2.4 * Math.sqrt(p.size / Math.PI) / w)), points: [[r4((sx[p.L] / p.size + 0.5) / w), r4((sy[p.L] / p.size + 0.5) / h)]] }; }) } });
    return { verdict: issues.length ? (issues[0].severity === 'high' ? 'fix' : 'check') : 'good', metrics: { kept: st.kept, band: st.soft, parts: parts.length, islands: { count: isl.length } }, issues: issues,
      next: 'In a file only the shape of the mask is checked. Open the design in the app (agent mode) for cutout.inspect: a picture, halo and hole checks.' };
  }

  /* ================================================================ studio (agent mode and the people's tools) */
  var API = null;
  function bind(api) { API = api; return K; }
  function studio() { return root.LEStudio || null; }
  function memOf(c) { return (c && c.S && c.S.mem) || (c && c.mem) || {}; }
  function toCanvas(src, w, h, smooth) {
    var cv = root.document.createElement('canvas');
    cv.width = w || src.width; cv.height = h || src.height;
    var x = cv.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingEnabled = smooth !== false; x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, cv.width, cv.height);
    return cv;
  }
  function canvasOf(c, W, id) {
    if (!id) return Promise.resolve(null);
    var m = memOf(c)[id];
    if (m && m.canvas) return Promise.resolve(m.canvas);
    if (W && W.blobs && W.blobs[id]) return root.createImageBitmap(W.blobs[id]).then(function (b) { var cv = toCanvas(b); if (b.close) b.close(); return cv; });
    var rec = c && c.scene && c.scene._assets ? c.scene._assets[id] : null;
    return Promise.resolve(rec && rec.ready).then(function () { return rec ? rec.canvas || rec.image || rec.img || null : null; }, function () { return null; });
  }
  function alphaPlane(cv, w, h) {
    var d = toCanvas(cv, w, h).getContext('2d').getImageData(0, 0, w, h).data, n = w * h, a = new Float32Array(n), opaque = true, i;
    for (i = 3; i < d.length; i += 4) if (d[i] < 255) { opaque = false; break; }
    for (i = 0; i < n; i++) a[i] = opaque ? (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255 : d[i * 4 + 3] / 255;
    return a;
  }
  function planeCanvas(a, w, h) {
    var cv = root.document.createElement('canvas'); cv.width = w; cv.height = h;
    var x = cv.getContext('2d'), img = x.createImageData(w, h), d = img.data;
    for (var i = 0; i < a.length; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; d[i * 4 + 3] = Math.round(clamp(a[i], 0, 1) * 255); }
    x.putImageData(img, 0, 0);
    return cv;
  }
  function rgbaCanvas(rgb, w, h) {
    var cv = root.document.createElement('canvas'); cv.width = w; cv.height = h;
    var x = cv.getContext('2d'); x.putImageData(new ImageData(new Uint8ClampedArray(rgb), w, h), 0, 0);
    return cv;
  }
  /* The working planes of a photo layer: mask at the photo's resolution (≤ 4096), the existing mask resampled onto it. */
  function planes(c, W, layer) {
    return canvasOf(c, W, layer.src).then(function (photo) {
      if (!photo) return null;
      var s = Math.min(1, MAX_SIDE / Math.max(photo.width, photo.height)), w = Math.max(1, Math.round(photo.width * s)), h = Math.max(1, Math.round(photo.height * s));
      var cut = layer.cutout && layer.cutout.asset ? layer.cutout : null;
      return canvasOf(c, W, cut ? cut.asset : null).then(function (mk) {
        var rgbCache = null;
        return { photo: photo, w: w, h: h, base: mk ? alphaPlane(mk, w, h) : null, maskRes: mk ? { w: mk.width, h: mk.height } : null,
          rgb: function () { return rgbCache || (rgbCache = toCanvas(photo, w, h).getContext('2d').getImageData(0, 0, w, h).data); } };
      });
    });
  }
  function cutSpec(old, patch) { return Object.assign({ asset: '', enabled: true, model: 'manual', feather: 0, refine: 'none', version: 1, outline: null }, old || {}, patch || {}); }
  function blobOf(cv) { return new Promise(function (res) { cv.toBlob(res, 'image/png'); }); }

  /* ---------- agent operations (W = the batch's working copy) ---------- */
  function photoHit(W, op, path, B) {
    var E = API.err, ref = op.id != null ? op.id : op.layer;
    if (ref == null) throw E('invalid', 'Give "id": the photo layer.', path + '/id');
    var h = API.findLayer(W, ref, op.page, path + '/id', B);
    if (h.layer.type !== 'image') throw E('invalid', API.quote(h.layer.id) + ' is a ' + h.layer.type + ' layer; this needs a photo layer.', path + '/id');
    if (!h.layer.src) throw E('invalid', 'The photo slot ' + API.quote(h.layer.id) + ' is empty. Fill it first (image.fill), in an earlier batch.', path + '/id');
    return h;
  }
  function store(W, cv, name) {
    return blobOf(cv).then(function (blob) {
      return root.LE.project.hash(blob).then(function (id) { W.blobs[id] = blob; W.assets[id] = { id: id, type: 'image/png', name: name, width: cv.width, height: cv.height, bytes: blob.size }; return id; });
    });
  }
  function agentOp(name) {
    return function (W, op, path, B) {
      var E = API.err, c = API.C(), h = photoHit(W, op, path, B), l = h.layer;
      if (name === 'image.crop') {
        var r = cropCompute(l, l, op, path, E);
        l.x = r.x; l.y = r.y; l.w = r.w; l.h = r.h; l.crop = r.crop;
        API.touch(W, h.page, l.id);
        return Promise.resolve({ updated: [l.id], crop: r.crop, box: { x: r.x, y: r.y, w: r.w, h: r.h } });
      }
      var s = SPEC[name](op, path, E);
      if (!c) throw E('unsupported', 'The studio is not ready.', path);
      return planes(c, W, l).then(function (P) {
        if (!P) throw E('invalid', 'The photo of ' + API.quote(l.id) + ' is not loaded yet. Try again in a moment.', path + '/id');
        var ctx = { f: frame(l), w: P.w, h: P.h, base: P.base, rgb: P.rgb };
        if ((name === 'cutout.refine' || name === 'cutout.clean') && !P.base) throw E('invalid', API.quote(l.id) + ' has no cut-out to ' + (name === 'cutout.clean' ? 'clean' : 'refine') + '. Make one first (image.cutout, cutout.shape or cutout.color).', path + '/id');
        if (name === 'cutout.points' && s.box) boxToPhoto(ctx.f, s.box, s.units, path + '/box', E);
        if (name === 'cutout.points' && (!P.base || s.rerun)) {
          if (API.HEADLESS) throw E('unsupported', 'Here cutout.points needs a cut-out to steer: run image.cutout (or cutout.shape) in an earlier batch, then cutout.points.', path);
          (W.after = W.after || []).push({ kind: 'cutout-points', id: l.id, page: h.page, run: function (out) { return pointsAfter(l.id, s, out); } });
          return { updated: [l.id], cutout: 'after-commit', message: 'The model runs after this batch, then the hints are applied; "followUp" in the answer says how it went (the model and the hints are their own undo steps).' };
        }
        var out = CORE[name](ctx, s);
        var jobs = [store(W, planeCanvas(out.a, P.w, P.h), 'background-removal-mask.png')];
        if (out.info.photo) jobs.push(store(W, rgbaCanvas(out.info.photo, P.w, P.h), 'photo-decontaminated.png'));
        return Promise.all(jobs).then(function (ids) {
          var old = l.cutout || null;
          l.cutout = cutSpec(old, { asset: ids[0], enabled: true, model: old && old.model ? old.model : 'manual' });
          var res = Object.assign({ updated: [l.id], mask: { width: P.w, height: P.h } }, out.info, stats(out.a));
          if (ids[1]) { res.original = l.src; l.src = ids[1]; res.photo = 'decontaminated'; }
          if (P.maskRes && (P.maskRes.w < P.w * 0.75)) res.note = 'The earlier mask was ' + P.maskRes.w + ' px wide; it was resampled to the photo\'s ' + P.w + ' px. cutout.refine { "matte": true } rebuilds its edge from the photo.';
          API.touch(W, h.page, l.id);
          if (wantFeedback(op)) res.feedback = feedbackOf(l, out.info.photo ? rgbaCanvas(out.info.photo, P.w, P.h) : P.photo, out.a, P.w, P.h, fbOpts(op));
          return res;
        });
      });
    };
  }
  /* cutout.points without a mask: run the model on the committed design, then apply the hints (studio). */
  function pointsAfter(id, s, out) {
    var c = studio(), M = root.LE.modules;
    var need = root.LEStudioCutout ? Promise.resolve() : (M && M.need ? M.need('cutout') : Promise.reject(new Error('The background remover is not available.')));
    var ro = { quiet: true, matte: s.matte !== false };
    if (s.model) ro.model = s.model;
    if (s.box) { var lb = c.L(id); ro.box = boxToPhoto(frame(lb), s.box, s.units, '', function (code, m) { return new Error(m); }); }
    return need.then(function () { return root.LEStudioCutout.run(id, ro); }).then(function (res) {
      if (!res) throw new Error('The cut-out did not finish.');
      var l = c.L(id);
      var extra = { matte: !!res.matte, box: res.box || undefined, mask: res.mask };
      if (!s.positive.length && !s.negative.length) { out.followUp.push(Object.assign({ kind: 'cutout-points', id: id, ok: true, message: 'Cut out inside the box.' }, extra)); return; }
      return applyHintsLive(c, l, s).then(function (info) { out.followUp.push(Object.assign({ kind: 'cutout-points', id: id, ok: true, message: 'Cut out' + (s.box ? ' inside the box' : '') + ', then the hints were applied.' }, extra, info)); });
    }).catch(function (e) { out.followUp.push({ kind: 'cutout-points', id: id, ok: false, message: 'The hints could not be applied: ' + String(e && e.message || e).slice(0, 160) }); });
  }
  function applyHintsLive(c, l, s) {
    return live(c, l.id, 'cutout.points', s).then(function (r) { return r ? r.info : {}; });
  }

  /* ---------- the same engine on the committed design (people's tools) → one undo step ---------- */
  function live(c, id, name, s) {
    var l = c.L(id);
    if (!l || l.type !== 'image') return Promise.resolve(null);
    if (name === 'image.crop') { var r = cropCompute(l, l, s, '', function (code, m) { return new Error(m); }); c.patch(id, { x: r.x, y: r.y, w: r.w, h: r.h, crop: r.crop }); return Promise.resolve({ info: r }); }
    return planes(c, null, l).then(function (P) {
      if (!P) return null;
      var out = CORE[name]({ f: frame(l), w: P.w, h: P.h, base: P.base, rgb: P.rgb }, s);
      if (!out) return null;
      var C = root.LEStudioCutout;
      return C.storeMask(planeCanvas(out.a, P.w, P.h)).then(function (assetId) {
        var patch = { cutout: cutSpec(l.cutout, { asset: assetId, enabled: true, model: l.cutout && l.cutout.model ? l.cutout.model : 'manual' }) };
        if (!out.info.photo) return patch;
        var cv = rgbaCanvas(out.info.photo, P.w, P.h);
        return blobOf(cv).then(function (blob) { return root.LE.project.putAsset({ blob: blob, name: 'photo-decontaminated.png', type: 'image/png', width: cv.width, height: cv.height }); }).then(function (meta) {
          memOf(c)[meta.id] = { meta: meta, canvas: cv }; c.scene.addAsset(meta.id, cv); if (c.S.project) c.S.project.assets[meta.id] = meta;
          patch.src = meta.id; patch.crop = l.crop;
          return patch;
        });
      }).then(function (patch) { c.patch(id, patch); delete out.info.photo; return { info: Object.assign(out.info, stats(out.a)) }; });
    });
  }

  /* ---------- cutout.preview: the photo with removed areas tinted red and the edge outlined ---------- */
  function preview(o) {
    o = o || {};
    var c = studio(), E = function (code, m, p) { return { ok: false, code: code, message: m, path: p || '' }; };
    if (!c) return Promise.resolve(E('unsupported', 'The studio is not ready.'));
    var ref = o.id != null ? o.id : o.layer;
    if (typeof ref !== 'string') return Promise.resolve(E('invalid', 'Give "id": the photo layer to preview.', '/id'));
    var l = c.L(ref) || (c.scene.layers ? c.scene.layers().filter(function (x) { return x.name === ref; })[0] : null);
    if (!l) return Promise.resolve(E('invalid', 'No layer "' + ref + '" on the current page (cutout.preview reads the page that is open; page.select first).', '/id'));
    if (l.type !== 'image' || !l.src) return Promise.resolve(E('invalid', '"' + l.id + '" is not a photo layer with a photo.', '/id'));
    var show = o.show || 'tint';
    if (['tint', 'checker', 'mask'].indexOf(show) < 0) return Promise.resolve(E('invalid', '"show" is "tint" (removed areas red, the default), "checker" or "mask".', '/show'));
    var max = o.max == null ? 1024 : o.max, zoom = o.zoom == null ? 0 : o.zoom;
    if (typeof max !== 'number' || max < 64 || max > 2048) return Promise.resolve(E('invalid', '"max" is the longest side of the answer, 64…2048 px (1024 by default).', '/max'));
    if (typeof zoom !== 'number' || zoom < 0 || zoom > 16) return Promise.resolve(E('invalid', '"zoom" is 1…16 (photo pixels shown as zoom × zoom blocks, for a pixel-level look); left out, a small region is shown at its native 1:1 resolution.', '/zoom'));
    var f = frame(l), R;
    try {
      if (o.region != null) {
        var u = units(o, '', function (code, m, p) { return { code: code, message: m, path: p }; });
        var b = o.region;
        if (!isObj(b) || !num(b.x) || !num(b.y) || !num(b.w) || !num(b.h) || b.w <= 0 || b.h <= 0) return Promise.resolve(E('invalid', '"region" is { "x", "y", "w", "h" } in "units" (page by default).', '/region'));
        var cs = [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]].map(function (p) { return toN(f, p, u); });
        var xs = cs.map(function (p) { return p[0]; }), ys = cs.map(function (p) { return p[1]; });
        R = { x: clamp(Math.min.apply(null, xs), 0, 1), y: clamp(Math.min.apply(null, ys), 0, 1) };
        R.w = clamp(Math.max.apply(null, xs), 0, 1) - R.x; R.h = clamp(Math.max.apply(null, ys), 0, 1) - R.y;
        if (R.w <= 0 || R.h <= 0) return Promise.resolve(E('invalid', 'The region is outside the photo.', '/region'));
      } else R = { x: f.cr.x, y: f.cr.y, w: f.cr.w, h: f.cr.h };
    } catch (e) { return Promise.resolve(E(e.code || 'invalid', e.message, e.path)); }
    return Promise.all([canvasOf(c, null, l.src), canvasOf(c, null, l.cutout && l.cutout.asset)]).then(function (got) {
      var photo = got[0], mk = got[1];
      if (!photo) return E('invalid', 'The photo is not loaded yet. Try again in a moment.', '/id');
      var sx = R.x * photo.width, sy = R.y * photo.height, sw = Math.max(1, R.w * photo.width), sh = Math.max(1, R.h * photo.height);
      var scale = zoom ? zoom : Math.min(1, max / Math.max(sw, sh));
      if (Math.max(sw, sh) * scale > max) scale = max / Math.max(sw, sh);
      var W2 = Math.max(1, Math.round(sw * scale)), H2 = Math.max(1, Math.round(sh * scale));
      var cv = root.document.createElement('canvas'); cv.width = W2; cv.height = H2;
      var x = cv.getContext('2d', { willReadFrequently: true });
      x.imageSmoothingEnabled = scale < 1; x.imageSmoothingQuality = 'high';
      x.drawImage(photo, sx, sy, sw, sh, 0, 0, W2, H2);
      var img = x.getImageData(0, 0, W2, H2), d = img.data, n = W2 * H2, a = new Float32Array(n), i;
      if (mk) {
        var mc = root.document.createElement('canvas'); mc.width = W2; mc.height = H2;
        var mx = mc.getContext('2d', { willReadFrequently: true });
        mx.imageSmoothingEnabled = scale * mk.width / photo.width < 1; mx.imageSmoothingQuality = 'high';
        mx.drawImage(mk, R.x * mk.width, R.y * mk.height, Math.max(1e-3, R.w * mk.width), Math.max(1e-3, R.h * mk.height), 0, 0, W2, H2);
        var md = mx.getImageData(0, 0, W2, H2).data, opaque = true;
        for (i = 3; i < md.length; i += 4) if (md[i] < 255) { opaque = false; break; }
        for (i = 0; i < n; i++) a[i] = opaque ? (0.299 * md[i * 4] + 0.587 * md[i * 4 + 1] + 0.114 * md[i * 4 + 2]) / 255 : md[i * 4 + 3] / 255;
      } else a.fill(1);
      var cell = Math.max(4, Math.round(8 * Math.max(1, scale) / 2) * 2), edge = 0;
      for (var y = 0; y < H2; y++) for (var xx = 0; xx < W2; xx++) {
        i = y * W2 + xx; var al = a[i], j = i * 4;
        if (show === 'mask') { d[j] = d[j + 1] = d[j + 2] = Math.round(al * 255); }
        else if (show === 'checker') { var bg = ((Math.floor(xx / cell) + Math.floor(y / cell)) % 2) ? 204 : 255; for (var k = 0; k < 3; k++) d[j + k] = Math.round(d[j + k] * al + bg * (1 - al)); }
        else { var t = 0.62 * (1 - al); d[j] = Math.round(d[j] * (1 - t) + 255 * t); d[j + 1] = Math.round(d[j + 1] * (1 - t) + 36 * t); d[j + 2] = Math.round(d[j + 2] * (1 - t) + 48 * t); }
        if (show !== 'mask') {
          var on = al >= 0.5, nb = (xx + 1 < W2 && (a[i + 1] >= 0.5) !== on) || (y + 1 < H2 && (a[i + W2] >= 0.5) !== on);
          if (nb) { edge++; d[j] = 0; d[j + 1] = 229; d[j + 2] = 255; }
        }
        d[j + 3] = 255;
      }
      x.putImageData(img, 0, 0);
      var subs = l.cutout && Array.isArray(l.cutout.subjects) && l.cutout.subjects.length ? l.cutout.subjects : null;
      if (subs && o.subjects) {   /* numbered boxes: green = kept, red dashed = erased */
        var lw = Math.max(2, Math.round(Math.max(W2, H2) / 400)), fs = Math.max(12, Math.round(Math.max(W2, H2) / 40));
        x.font = 'bold ' + fs + 'px sans-serif'; x.textBaseline = 'top';
        subs.forEach(function (q) {
          var bx = (q.box.x - R.x) / R.w * W2, by = (q.box.y - R.y) / R.h * H2, bw = q.box.w / R.w * W2, bh = q.box.h / R.h * H2, on = q.keep !== false;
          x.lineWidth = lw; x.strokeStyle = on ? '#22DD55' : '#FF3344'; x.setLineDash(on ? [] : [lw * 4, lw * 3]); x.strokeRect(bx, by, bw, bh); x.setLineDash([]);
          var t = q.id + ' ' + q.label + (on ? '' : ' (erased)'), tw = x.measureText(t).width + fs * 0.6;
          x.fillStyle = on ? '#22DD55' : '#FF3344'; x.fillRect(Math.max(0, bx), Math.max(0, by), tw, fs * 1.3); x.fillStyle = '#000'; x.fillText(t, Math.max(0, bx) + fs * 0.3, Math.max(0, by) + fs * 0.15);
        });
      }
      var st = stats(a);
      return { ok: true, id: l.id, image: cv.toDataURL('image/png'), width: W2, height: H2, scale: r4(scale), native: Math.abs(scale - 1) < 1e-6,
        region: { units: 'photo', x: r4(R.x), y: r4(R.y), w: r4(R.w), h: r4(R.h) }, photo: { width: photo.width, height: photo.height }, mask: mk ? { width: mk.width, height: mk.height } : null,
        kept: st.kept, soft: st.soft, edgePixels: edge, subjects: subs ? subjectsOut(subs) : undefined, legend: show === 'tint' ? 'Red tint = removed, cyan line = the edge (alpha 0.5).' : show === 'checker' ? 'The subject on a checkerboard; cyan line = the edge.' : 'White = kept, black = removed.' };
    });
  }

  /* ================================================================ several subjects: keep / erase per subject */
  /* The model's full mask is kept as layer.cutout.base; layer.cutout.subjects lists [{ id, label, box (photo 0…1), area,
     score, from, keep }]. Each pixel of the base belongs to one subject (its owner): solid parts (alpha ≥ 0.5) inside a
     box go to the box whose centre is nearest (relative to the box size, so a person in front of another keeps their
     own pixels), parts outside every box go to the subject that owns most of their joined part, and soft edge pixels
     (hair) take the owner of the nearest solid pixel. A part no box touches becomes its own subject when it is big
     enough. Toggling re-composes from the base: no model run, and manual edits elsewhere stay. */
  var CARRIED = { handbag: 1, backpack: 1, umbrella: 1, tie: 1, 'cell phone': 1, 'wine glass': 1, cup: 1, bottle: 1, 'sports ball': 1, frisbee: 1, 'tennis racket': 1, 'baseball bat': 1, 'baseball glove': 1, skateboard: 1, surfboard: 1, skis: 1, snowboard: 1, kite: 1, book: 1, remote: 1, 'teddy bear': 1 };
  var ANIMAL_LABELS = { bird: 1, cat: 1, dog: 1, horse: 1, sheep: 1, cow: 1, elephant: 1, bear: 1, zebra: 1, giraffe: 1 };
  var SCENERY = { bench: 1, chair: 1, couch: 1, bed: 1, 'dining table': 1, toilet: 1, sink: 1, refrigerator: 1, oven: 1, tv: 1, car: 1, bus: 1, train: 1, truck: 1, boat: 1, airplane: 1, 'traffic light': 1, 'potted plant': 1 };
  function inter(a, b) { return Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)); }
  /* LE.detect's answer → candidate boxes: every person and animal, and objects that are not furniture and not mostly
     inside a person (a cup in a hand goes with its person). */
  function candidates(det) {
    var out = [], people = (det && det.people) || [];
    people.forEach(function (p) { out.push({ label: 'person', box: p.box, score: p.score, from: p.from || 'detector' }); });
    ((det && det.animals) || []).forEach(function (a) { out.push({ label: a.label, box: a.box, score: a.score, from: 'detector' }); });
    ((det && det.objects) || []).forEach(function (o) {
      if (SCENERY[o.label]) { if (o.box.w * o.box.h > 0.02 && o.score >= 0.6) out.push({ label: o.label, box: o.box, score: o.score, from: 'detector', scenery: true }); return; }
      var a = o.box.w * o.box.h || 1e-9, held = people.some(function (p) { return inter(o.box, p.box) / a > (CARRIED[o.label] ? 0.4 : 0.7); });
      if (!held) out.push({ label: o.label, box: o.box, score: o.score, from: 'detector' });
    });
    return out;
  }
  /* Detected people and animals the mask hardly holds are "missing" (the model dropped them), not subjects: a subject
     made from such a box only collects a neighbour's pixels (a sleeve called "person"). After the split, a subject that
     owns under 15 % of its box is such a fragment too: it is dropped and the split is run again without it. */
  function boxFill(base, w, h, b) {
    var x0 = Math.max(0, Math.floor(b.x * w)), y0 = Math.max(0, Math.floor(b.y * h)), x1 = Math.min(w, Math.ceil((b.x + b.w) * w)), y1 = Math.min(h, Math.ceil((b.y + b.h) * h)), s = 0, nn = 0;
    for (var y = y0; y < y1; y++) for (var x = x0; x < x1; x++) { s += base[y * w + x]; nn++; }
    return nn ? s / nn : 0;
  }
  function ownership(base, w, h, cands, minArea, rgbOf) {
    var missing = [], live = [];
    cands.forEach(function (c) {
      var living = c.label === 'person' || ANIMAL_LABELS[c.label];
      if (living && c.from !== 'mask' && boxFill(base, w, h, c.box) < 0.25) missing.push(c); else live.push(c);
    });
    var O = ownCore(base, w, h, live, minArea, rgbOf);
    var frag = O.subjects.filter(function (s) { return (s.label === 'person' || ANIMAL_LABELS[s.label]) && s.from !== 'mask' && s.area / Math.max(1e-6, s.box.w * s.box.h) < 0.15; });
    if (frag.length && O.subjects.length > frag.length) {
      var gone = frag.map(function (s) { return JSON.stringify(s.box); });
      live = live.filter(function (c) { var bx = { x: r4(c.box.x), y: r4(c.box.y), w: r4(c.box.w), h: r4(c.box.h) }; if (gone.indexOf(JSON.stringify(bx)) >= 0) { missing.push(c); return false; } return true; });
      O = ownCore(base, w, h, live, minArea, rgbOf);
    }
    O.missing = missing.map(function (c) { return { label: c.label, box: { units: 'photo', x: r4(c.box.x), y: r4(c.box.y), w: r4(c.box.w), h: r4(c.box.h) }, score: r4(c.score || 0) }; });
    return O;
  }
  /* base (Float32 w × h), cands [{ label, box, score, from }] → { owner: Int16Array (0 = nobody, k = subjects[k-1]), subjects } */
  function ownCore(base, w, h, cands, minArea, rgbOf) {
    var n = w * h, C = components(base, w, h), lab = C.lab, nb = cands.length, i, k, L;
    var px = cands.map(function (c) { var b = c.box; return { x0: b.x * w, y0: b.y * h, x1: (b.x + b.w) * w, y1: (b.y + b.h) * h, cx: (b.x + b.w / 2) * w, cy: (b.y + b.h / 2) * h, hw: Math.max(1, b.w * w / 2), hh: Math.max(1, b.h * h / 2), f: c.label === 'person' ? 1 : 0.9 }; });
    var NC = C.count + 1, own = new Int16Array(n), vote = new Float64Array(NC * (nb + 1)), size = new Int32Array(NC);
    var minX = new Int32Array(NC).fill(w), minY = new Int32Array(NC).fill(h), maxX = new Int32Array(NC).fill(-1), maxY = new Int32Array(NC).fill(-1);
    /* Solid pixels: a race from each subject's core (the middle of its box, where no other box's middle is) through the
       solid mask, slower across colour edges, each subject staying inside its own box (or where no box is). Where two
       people touch, the boundary follows the photo's edges instead of a straight line between the boxes. */
    var inB = function (k, x, y) { var p = px[k]; return x >= p.x0 - p.hw * 0.06 && x < p.x1 + p.hw * 0.06 && y >= p.y0 - p.hh * 0.04 && y < p.y1 + p.hh * 0.04; };
    var INF = 0x7fffffff, dist = new Int32Array(n).fill(INF), MAXC = 48, ring = [], bucketN = MAXC + 2, pending = 0;
    for (k = 0; k < bucketN; k++) ring.push([]);
    for (i = 0; i < n; i++) {
      L = lab[i]; if (!L) continue;
      var x = i % w, y = (i - x) / w, seed = 0, seeds = 0;
      size[L]++; if (x < minX[L]) minX[L] = x; if (x > maxX[L]) maxX[L] = x; if (y < minY[L]) minY[L] = y; if (y > maxY[L]) maxY[L] = y;
      for (k = 0; k < nb; k++) { var p = px[k]; if (Math.abs(x - p.cx) <= p.hw * 0.4 && Math.abs(y - p.cy) <= p.hh * 0.75) { seeds++; seed = k + 1; } }
      if (seeds === 1) { own[i] = seed; dist[i] = 0; ring[0].push(i); pending++; }
    }
    var rgb = rgbOf ? rgbOf() : null, cur = 0;
    var relax = function (j, m, d) {
      if (!lab[m]) return;
      var o = own[j], mx = m % w, my = (m - mx) / w, ok = inB(o - 1, mx, my);
      if (!ok) { ok = true; for (var q2 = 0; q2 < nb; q2++) if (inB(q2, mx, my)) { ok = false; break; } }
      if (!ok) return;
      var c = 1;
      if (rgb) { var a4 = j * 4, b4 = m * 4; c += Math.min(MAXC - 1, (Math.abs(rgb[a4] - rgb[b4]) + Math.abs(rgb[a4 + 1] - rgb[b4 + 1]) + Math.abs(rgb[a4 + 2] - rgb[b4 + 2])) >> 3); }
      var nd = d + c;
      if (nd < dist[m]) { dist[m] = nd; own[m] = o; ring[nd % bucketN].push(m); pending++; }
    };
    while (pending > 0) {
      var bk = ring[cur % bucketN];
      if (!bk.length) { cur++; continue; }
      var jj = bk.pop(); pending--;
      if (dist[jj] !== cur) continue;
      var jx2 = jj % w;
      if (jx2 > 0) relax(jj, jj - 1, cur);
      if (jx2 < w - 1) relax(jj, jj + 1, cur);
      if (jj >= w) relax(jj, jj - w, cur);
      if (jj + w < n) relax(jj, jj + w, cur);
    }
    for (i = 0; i < n; i++) if (lab[i]) vote[lab[i] * (nb + 1) + own[i]]++;
    /* parts outside every box follow the subject that owns most of their part; big parts no box touches become subjects */
    var compOwner = new Int32Array(NC), extra = [];
    for (L = 1; L < NC; L++) {
      var bo = 0, bv = 0;
      for (k = 1; k <= nb; k++) if (vote[L * (nb + 1) + k] > bv) { bv = vote[L * (nb + 1) + k]; bo = k; }
      if (!bo && size[L] >= minArea * n * 2) { extra.push({ label: 'object', from: 'mask', score: 0, box: { x: minX[L] / w, y: minY[L] / h, w: (maxX[L] - minX[L] + 1) / w, h: (maxY[L] - minY[L] + 1) / h } }); bo = nb + extra.length; }
      compOwner[L] = bo;
    }
    for (i = 0; i < n; i++) if (lab[i] && !own[i]) own[i] = compOwner[lab[i]];
    /* soft edges: breadth-first from the owned solid pixels through every pixel the base keeps at all */
    var q = new Int32Array(n), qh = 0, qt = 0;
    for (i = 0; i < n; i++) if (own[i]) q[qt++] = i;
    while (qh < qt) {
      var j = q[qh++], o = own[j], jx = j % w;
      if (jx > 0 && !own[j - 1] && base[j - 1] > 0.004) { own[j - 1] = o; q[qt++] = j - 1; }
      if (jx < w - 1 && !own[j + 1] && base[j + 1] > 0.004) { own[j + 1] = o; q[qt++] = j + 1; }
      if (j >= w && !own[j - w] && base[j - w] > 0.004) { own[j - w] = o; q[qt++] = j - w; }
      if (j + w < n && !own[j + w] && base[j + w] > 0.004) { own[j + w] = o; q[qt++] = j + w; }
    }
    /* faint rims the soft pass could not reach (a thin halo past a gap): the nearest owner within ~1.5 % of the photo */
    var D = Math.max(3, Math.round(Math.max(w, h) * 0.015)), dd = new Int16Array(n);
    qh = 0; qt = 0;
    for (i = 0; i < n; i++) if (own[i]) q[qt++] = i;
    while (qh < qt) {
      var r0 = q[qh++], ro = own[r0], rx = r0 % w, rd = dd[r0] + 1;
      if (rd > D) continue;
      if (rx > 0 && !own[r0 - 1]) { own[r0 - 1] = ro; dd[r0 - 1] = rd; q[qt++] = r0 - 1; }
      if (rx < w - 1 && !own[r0 + 1]) { own[r0 + 1] = ro; dd[r0 + 1] = rd; q[qt++] = r0 + 1; }
      if (r0 >= w && !own[r0 - w]) { own[r0 - w] = ro; dd[r0 - w] = rd; q[qt++] = r0 - w; }
      if (r0 + w < n && !own[r0 + w]) { own[r0 + w] = ro; dd[r0 + w] = rd; q[qt++] = r0 + w; }
    }
    for (i = 0; i < n; i++) if (dd[i] && base[i] <= 0.0005) { /* only pixels that hold some mask matter; empty ones stay free for edits */ own[i] = dd[i] <= 2 ? own[i] : 0; }
    var all = cands.concat(extra), mass = new Float64Array(all.length + 1);
    for (i = 0; i < n; i++) if (own[i]) mass[own[i]] += base[i];
    /* boxes the mask hardly fills are not subjects of this cut-out: their pixels go to nobody (kept only with "all") */
    var remap = new Int16Array(all.length + 1), subjects = [];
    all.forEach(function (c, idx) {
      var area = mass[idx + 1] / n;
      if (area < minArea) return;
      subjects.push({ label: c.label, box: { x: r4(c.box.x), y: r4(c.box.y), w: r4(c.box.w), h: r4(c.box.h) }, area: r4(area), score: r4(c.score || 0), from: c.from, keep: true, _k: idx + 1 });
    });
    subjects.sort(function (a, b) { return (a.box.x + a.box.w / 2) - (b.box.x + b.box.w / 2) || a.box.y - b.box.y; });
    subjects.forEach(function (s, idx) { s.id = 's' + (idx + 1); remap[s._k] = idx + 1; delete s._k; });
    for (i = 0; i < n; i++) own[i] = remap[own[i]];
    return { owner: own, subjects: subjects };
  }
  /* How much of each pixel's owner is kept, softened over ~1.5 px where two subjects meet. */
  /* Pixels no subject owns (small loose parts, manual additions) stay unless the choice was "keep only these" (rest false). */
  function keepPlane(owner, w, h, subjects, rest) {
    var keep = subjects.map(function (s) { return s.keep !== false; }), allKept = keep.every(Boolean), k = new Float32Array(w * h), r0 = allKept || rest !== false ? 1 : 0;
    for (var i = 0; i < k.length; i++) { var o = owner[i]; k[i] = o ? (keep[o - 1] ? 1 : 0) : r0; }
    return blur(k, w, h, Math.max(0.8, Math.max(w, h) / 1600));
  }
  /* cur: the current mask. Only the change from the old choice to the new one is applied, so manual edits elsewhere stay. */
  function recompose(cur, base, owner, w, h, before, after) {
    var k0 = before ? keepPlane(owner, w, h, before, before.rest) : null, k1 = keepPlane(owner, w, h, after, after.rest), a = new Float32Array(w * h);
    for (var i = 0; i < a.length; i++) {
      var o = k0 ? k0[i] : 1, nw = k1[i], c = cur ? cur[i] : base[i];
      a[i] = nw < o - 1e-4 ? c * (nw / (o || 1)) : nw > o + 1e-4 ? Math.max(c, base[i] * nw) : c;
    }
    return a;
  }
  function subjectsOut(list) { return list.map(function (s) { return { id: s.id, label: s.label, box: Object.assign({ units: 'photo' }, s.box), area: s.area, score: s.score, from: s.from, keep: s.keep !== false }; }); }
  function plainSubjects(list) { return list.map(function (s) { return { id: s.id, label: s.label, box: s.box, area: s.area, score: s.score, from: s.from, keep: s.keep !== false }; }); }
  var DETECT_URL = (function () {
    try { var el = root.document && root.document.querySelector('script[src*="le-cutout-kit.js"]'); return el ? el.src.replace(/le-cutout-kit\.js.*$/, 'le-detect.js') : '/assets/js/le-detect.js'; } catch (e) { return '/assets/js/le-detect.js'; }
  })();
  function detector() {
    var LE = root.LE || {};
    if (LE.detect) return Promise.resolve(LE.detect);
    if (!LE.lazy) return Promise.reject(new Error('The object finder is not available here.'));
    return LE.lazy(DETECT_URL).then(function () { return root.LE.detect; });
  }
  /* The subjects of a layer: the stored ones (owner map rebuilt from the base), or found now on the current mask. */
  function subjectsOf(c, W, layer, o) {
    o = o || {};
    var cut = layer.cutout || null;
    if (!cut || !cut.asset) return Promise.resolve(null);
    return planes(c, W, layer).then(function (P) {
      if (!P || !P.base) return null;
      var stored = !!(Array.isArray(cut.subjects) && cut.subjects.length && cut.base) && !o.redetect;
      var baseP = stored ? (cut.base === cut.asset ? Promise.resolve(P.base) : canvasOf(c, W, cut.base).then(function (cv) { return cv ? alphaPlane(cv, P.w, P.h) : null; })) : Promise.resolve(null);
      return baseP.then(function (base) {
        var useStored = !!(stored && base), b = useStored ? base : P.base;
        if (!useStored && stored && cut.base) b = P.base;
        var detP = useStored ? Promise.resolve(null) : detector().then(function (D) { return D.analyze(P.photo, { quiet: true, faces: o.faces !== false }); });
        return detP.then(function (det) {
          var cands = useStored ? cut.subjects.map(function (s) { return { label: s.label, box: s.box, score: s.score, from: s.from }; }) : candidates(det);
          var t0 = Date.now(), O = ownership(b, P.w, P.h, cands, o.minArea || 0.002, P.rgb);
          if (useStored) {   /* the same boxes give the same subjects: keep their ids and choices */
            var byBox = {}; cut.subjects.forEach(function (s) { byBox[JSON.stringify([s.label, s.box])] = s; });
            O.subjects.forEach(function (s) { var old = byBox[JSON.stringify([s.label, s.box])]; if (old) { s.keep = old.keep !== false; s.id = old.id; } });
          }
          if (useStored) O.subjects.rest = cut.rest !== false;
          return { P: P, base: b, baseAsset: useStored ? cut.base : cut.asset, cur: P.base, owner: O.owner, subjects: O.subjects, missing: useStored ? [] : O.missing, stored: useStored, kind: det ? det.kind : null, ms: Date.now() - t0 };
        });
      });
    });
  }
  /* sel { keep: 'all' | [ids or labels] } | { erase: [...] } | { all: true } → a copy of subjects with "keep" set */
  function choose(subjects, sel, E, path) {
    var pick = function (list, field) {
      if (!Array.isArray(list) || !list.length || list.some(function (v) { return typeof v !== 'string' && typeof v !== 'number'; })) throw E('invalid', '"' + field + '" is a list of subject ids ("s1") or labels ("person", "dog"); cutout.subjects lists them.', path + '/' + field);
      var hit = {}, bad = [];
      list.forEach(function (v) {
        var t = String(v).toLowerCase(), m = subjects.filter(function (s) { return s.id === t || s.label === t || ('s' + t) === s.id; });
        if (!m.length) bad.push(String(v)); m.forEach(function (s) { hit[s.id] = 1; });
      });
      if (bad.length) throw E('invalid', 'No subject ' + bad.map(function (b) { return '"' + b + '"'; }).join(', ') + ' on this photo. Subjects: ' + (subjects.map(function (s) { return s.id + ' (' + s.label + ')'; }).join(', ') || 'none') + '.', path + '/' + field);
      return hit;
    };
    var keys = ['keep', 'erase', 'all'].filter(function (k) { return sel[k] != null; });
    if (keys.length !== 1) throw E('invalid', 'Give one of "keep": ["s1", "person", …] (keep only those), "erase": ["s2", …] (remove those, keep the rest) or "all": true.', path + '/keep');
    var out = subjects.map(function (s) { return Object.assign({}, s); });
    out.rest = sel.keep == null || sel.keep === 'all';
    if (sel.all != null) { if (sel.all !== true) throw E('invalid', '"all" is true (keep every subject).', path + '/all'); out.forEach(function (s) { s.keep = true; }); }
    else if (sel.keep != null) { if (sel.keep === 'all') out.forEach(function (s) { s.keep = true; }); else { var hk = pick(sel.keep, 'keep'); out.forEach(function (s) { s.keep = !!hk[s.id]; }); } }
    else { var he = pick(sel.erase, 'erase'); out.forEach(function (s) { if (he[s.id]) s.keep = false; }); }
    return out;
  }
  function subjectHint(subjects) {
    var kept = subjects.filter(function (s) { return s.keep; });
    if (subjects.length < 2) return subjects.length ? 'One subject: nothing to choose.' : 'No separate subjects found; cutout.points or cutout.shape pick parts by hand.';
    return kept.length + ' of ' + subjects.length + ' subjects kept. cutout.keep { "keep": ["s1"] } keeps only some, { "erase": ["s2"] } removes some, { "all": true } brings them all back; cutout.preview with "subjects": true numbers them on the photo.';
  }
  /* cutout.keep in a batch: the subjects (stored, or found now) and the choice applied to the mask; one undo step. */
  function keepOp(W, op, path, B) {
    var E = API.err, c = API.C(), h = photoHit(W, op, path, B), l = h.layer;
    var sel = { keep: op.keep, erase: op.erase != null ? op.erase : op.drop, all: op.all };
    if (['keep', 'erase', 'all'].filter(function (k) { return sel[k] != null; }).length !== 1) throw E('invalid', 'cutout.keep needs one of "keep": ["s1", "person", …] (keep only those), "erase": ["s2", …] (remove those, keep the rest) or "all": true.', path + '/keep');
    if (!c) throw E('unsupported', 'The studio is not ready.', path);
    if (!l.cutout || !l.cutout.asset) throw E('invalid', API.quote(l.id) + ' has no cut-out yet. Run image.cutout in an earlier batch (with "subjects" to choose at once), then cutout.keep.', path + '/id');
    return subjectsOf(c, W, l, { faces: op.faces }).then(function (S) {
      if (!S) throw E('invalid', 'The photo or mask of ' + API.quote(l.id) + ' is not loaded yet. Try again in a moment.', path + '/id');
      if (!S.subjects.length) throw E('invalid', 'No separate subjects were found on ' + API.quote(l.id) + '. Use cutout.points or cutout.shape to pick parts by hand.', path + '/id');
      var before = S.stored ? S.subjects : null, after = choose(S.subjects, sel, E, path);
      var a = recompose(S.cur, S.base, S.owner, S.P.w, S.P.h, before, after);
      return store(W, planeCanvas(a, S.P.w, S.P.h), 'background-removal-mask.png').then(function (id) {
        l.cutout = cutSpec(l.cutout, { asset: id, enabled: true, base: S.baseAsset, subjects: plainSubjects(after), rest: after.rest !== false });
        API.touch(W, h.page, l.id);
        var res = Object.assign({ updated: [l.id], subjects: subjectsOut(after), keptSubjects: after.filter(function (s) { return s.keep; }).map(function (s) { return s.id; }), next: subjectHint(after) }, stats(a));
        if (S.missing && S.missing.length) res.missing = S.missing;
        var keptS = after.filter(function (s) { return s.keep; });
        if (keptS.length && keptS.every(function (s) { return s.area / Math.max(1e-6, s.box.w * s.box.h) < 0.15 || s.area < 0.01; })) res.warning = { code: 'fragment', severity: 'high', message: 'What is kept is only a small part of the photo (' + keptS.map(function (s) { return s.id + ' ' + Math.round(s.area * 1000) / 10 + ' %'; }).join(', ') + '): check the preview; the subject may be missing from the model mask.' };
        if (wantFeedback(op)) res.feedback = withMissing(feedbackOf(l, S.P.photo, a, S.P.w, S.P.h, fbOpts(op)), l.id, S.missing);
        return res;
      });
    });
  }
  function layerRef(c, o, name) {
    var E = function (code, m, p) { return { ok: false, code: code, message: m, path: p || '' }; };
    if (!c) return E('unsupported', 'The studio is not ready.');
    var ref = o.id != null ? o.id : o.layer;
    if (typeof ref !== 'string') return E('invalid', 'Give "id": the photo layer.', '/id');
    var l = c.L(ref) || (c.scene.layers ? c.scene.layers().filter(function (x) { return x.name === ref; })[0] : null);
    if (!l) return E('invalid', 'No layer "' + ref + '" on the current page (' + name + ' reads the page that is open; page.select first).', '/id');
    if (l.type !== 'image' || !l.src) return E('invalid', '"' + l.id + '" is not a photo layer with a photo.', '/id');
    return l;
  }
  /* cutout.subjects (a query): the subjects of a photo layer on the open page, without changing anything. */
  function subjectsQuery(o) {
    o = o || {};
    var c = studio(), l = layerRef(c, o, 'cutout.subjects');
    if (l.ok === false) return Promise.resolve(l);
    if (!l.cutout || !l.cutout.asset) return Promise.resolve({ ok: false, code: 'invalid', message: '"' + l.id + '" has no cut-out yet. Run image.cutout first (with "subjects": "all" its followUp lists them).', path: '/id' });
    return subjectsOf(c, null, l, o).then(function (S) {
      if (!S) return { ok: false, code: 'invalid', message: 'The photo or mask is not loaded yet. Try again in a moment.', path: '/id' };
      return { ok: true, id: l.id, stored: S.stored, subjects: subjectsOut(S.subjects), kind: S.kind || undefined, next: subjectHint(S.subjects) };
    });
  }
  /* After a model run in the studio (image.cutout with "subjects"): find the subjects on the fresh mask, store them with
     that mask as the base and apply the choice (its own undo step, like cutout.points after a model run). */
  function subjectsLive(c, id, sel, o) {
    var l = c.L(id);
    if (!l || !l.cutout || !l.cutout.asset) return Promise.resolve(null);
    return subjectsOf(c, null, l, Object.assign({ redetect: true }, o || {})).then(function (S) {
      if (!S) return null;
      var E = function (code, m) { var e = new Error(m); e.code = code; return e; };
      var after = sel === 'all' || sel == null ? S.subjects : choose(S.subjects, { keep: sel }, E, '');
      var a = after.some(function (s) { return !s.keep; }) ? recompose(S.cur, S.base, S.owner, S.P.w, S.P.h, null, after) : null;
      var put = a ? root.LEStudioCutout.storeMask(planeCanvas(a, S.P.w, S.P.h)) : Promise.resolve(l.cutout.asset);
      return put.then(function (assetId) {
        c.patch(id, { cutout: cutSpec(c.L(id).cutout, { asset: assetId, base: S.baseAsset, subjects: plainSubjects(after), rest: after.rest !== false }) });
        return { subjects: subjectsOut(after), missing: S.missing && S.missing.length ? S.missing : undefined, kind: S.kind || undefined, next: subjectHint(after) };
      });
    });
  }
  /* A detected person or animal the model left out: a high issue with a box re-run that keeps it. */
  function missingIssues(id, missing) {
    return (missing || []).map(function (m) {
      return { issue: 'missing-subject', severity: 'high', why: 'A ' + m.label + ' was found at x ' + m.box.x + ', y ' + m.box.y + ' (photo units) but the model left it out of the cut-out. Re-run with a "box" around everyone to keep, or another "model".',
        op: { op: 'image.cutout', id: id, units: 'photo', box: { x: m.box.x, y: m.box.y, w: m.box.w, h: m.box.h }, subjects: 'all' } };
    });
  }
  function withMissing(fb, id, missing) {
    if (!fb || !missing || !missing.length) return fb;
    fb.issues = missingIssues(id, missing).concat(fb.issues || []);
    fb.verdict = 'fix';
    fb.next = 'Send issues[0].op (or fix it your way), then look at the new feedback.';
    return fb;
  }
  /* People's toggles (the studio): the same choice on the committed design; one undo step. */
  function keepLive(c, id, sel) {
    var l = c.L(id);
    if (!l || !l.cutout || !l.cutout.asset) return Promise.resolve(null);
    return subjectsOf(c, null, l, {}).then(function (S) {
      if (!S || !S.subjects.length) return null;
      var E = function (code, m) { var e = new Error(m); e.code = code; return e; };
      var after = choose(S.subjects, sel, E, ''), a = recompose(S.cur, S.base, S.owner, S.P.w, S.P.h, S.stored ? S.subjects : null, after);
      return root.LEStudioCutout.storeMask(planeCanvas(a, S.P.w, S.P.h)).then(function (assetId) {
        c.patch(id, { cutout: cutSpec(c.L(id).cutout, { asset: assetId, enabled: true, base: S.baseAsset, subjects: plainSubjects(after), rest: after.rest !== false }) });
        return { subjects: subjectsOut(after) };
      });
    });
  }

  /* ================================================================ the agent's cut-out loop: look, judge, fix
     analyse() measures a mask against its photo (at most 640 px for speed): what share is kept, how wide the soft edge
     is, loose islands, holes inside the subject (told apart from real gaps by their colour), and halo (edge pixels that
     look like the backdrop). suggestions() turns that into ready-to-send operations; feedbackOf() adds a small picture
     with the problems circled and numbered. cutout.inspect, cutout.compare / cutout.choose build on the same parts. */
  function dist3(d, i, j) { var r = d[i] - d[j], g = d[i + 1] - d[j + 1], b = d[i + 2] - d[j + 2]; return Math.sqrt(r * r + g * g + b * b); }
  function analyse(a, w, h, photo, o) {
    o = o || {};
    var s = Math.min(1, 640 / Math.max(w, h)), dw = Math.max(1, Math.round(w * s)), dh = Math.max(1, Math.round(h * s)), n = dw * dh;
    var A = s === 1 ? a : alphaPlane(toCanvas(planeCanvas(a, w, h), dw, dh), dw, dh);
    var rgb = toCanvas(photo, dw, dh).getContext('2d', { willReadFrequently: true }).getImageData(0, 0, dw, dh).data;
    var i, x, y, kept = 0, soft = 0, bl = 0, G = 6, tileHalo = new Int32Array(G * G), tileSoft = new Int32Array(G * G);
    var tileOf = function (j) { var X = j % dw, Y = (j - X) / dw; return Math.min(G - 1, Math.floor(Y / dh * G)) * G + Math.min(G - 1, Math.floor(X / dw * G)); };
    for (i = 0; i < n; i++) { if (A[i] >= 0.5) kept++; if (A[i] > 0.02 && A[i] < 0.98) { soft++; tileSoft[tileOf(i)]++; } }
    /* halo: at each edge pixel look 3 px out (backdrop) and 3 px in (subject); an edge that matches the backdrop is a halo */
    var halo = 0, tested = 0, D = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (y = 0; y < dh; y++) for (x = 0; x < dw; x++) {
      i = y * dw + x;
      if (A[i] < 0.5) continue;
      for (var k = 0; k < 4; k++) {
        var X1 = x + D[k][0], Y1 = y + D[k][1];
        if (X1 < 0 || Y1 < 0 || X1 >= dw || Y1 >= dh || A[Y1 * dw + X1] >= 0.5) continue;
        bl++;
        var bxx = x + D[k][0] * 3, byy = y + D[k][1] * 3, fxx = x - D[k][0] * 3, fyy = y - D[k][1] * 3;
        if (bxx >= 0 && byy >= 0 && bxx < dw && byy < dh && fxx >= 0 && fyy >= 0 && fxx < dw && fyy < dh) {
          var bi = byy * dw + bxx, fi = fyy * dw + fxx;
          if (A[bi] < 0.1 && A[fi] > 0.9 && dist3(rgb, fi * 4, bi * 4) > 40) {
            tested++;
            if (dist3(rgb, i * 4, bi * 4) + 8 < dist3(rgb, i * 4, fi * 4)) { halo++; tileHalo[tileOf(i)]++; }
          }
        }
        break;
      }
    }
    var px = function (j) { var X = j % dw; return [r4((X + 0.5) / dw), r4(((j - X) / dw + 0.5) / dh)]; };
    /* parts of the kept mask, and parts of the removed area (holes = not joined to the photo's border) */
    function parts(P, minPx) {
      var NC = P.count + 1, size = new Int32Array(NC), x0 = new Int32Array(NC).fill(dw), y0 = new Int32Array(NC).fill(dh), x1 = new Int32Array(NC).fill(-1), y1 = new Int32Array(NC).fill(-1), sr = new Float64Array(NC * 3), list = [], L, j;
      for (j = 0; j < n; j++) { L = P.lab[j]; if (!L) continue; size[L]++; var X = j % dw, Y = (j - X) / dw; if (X < x0[L]) x0[L] = X; if (X > x1[L]) x1[L] = X; if (Y < y0[L]) y0[L] = Y; if (Y > y1[L]) y1[L] = Y; sr[L * 3] += rgb[j * 4]; sr[L * 3 + 1] += rgb[j * 4 + 1]; sr[L * 3 + 2] += rgb[j * 4 + 2]; }
      for (L = 1; L < NC; L++) if (size[L] >= minPx) list.push({ L: L, size: size[L], x0: x0[L], y0: y0[L], x1: x1[L], y1: y1[L], border: x0[L] === 0 || y0[L] === 0 || x1[L] === dw - 1 || y1[L] === dh - 1, rgb: [sr[L * 3] / size[L], sr[L * 3 + 1] / size[L], sr[L * 3 + 2] / size[L]] });
      /* a point that is surely inside each part: its pixel nearest the box centre */
      var best = {}, bd = {};
      list.forEach(function (p) { best[p.L] = -1; bd[p.L] = 1e18; p.cx = (p.x0 + p.x1) / 2; p.cy = (p.y0 + p.y1) / 2; });
      var byL = {}; list.forEach(function (p) { byL[p.L] = p; });
      for (j = 0; j < n; j++) { var q = byL[P.lab[j]]; if (!q) continue; var X2 = j % dw, Y2 = (j - X2) / dw, dd = (X2 - q.cx) * (X2 - q.cx) + (Y2 - q.cy) * (Y2 - q.cy); if (dd < bd[q.L]) { bd[q.L] = dd; best[q.L] = j; } }
      list.forEach(function (p) { p.at = px(best[p.L]); p.box = { x: r4(p.x0 / dw), y: r4(p.y0 / dh), w: r4((p.x1 - p.x0 + 1) / dw), h: r4((p.y1 - p.y0 + 1) / dh) }; });
      return list.sort(function (m, k2) { return k2.size - m.size; });
    }
    /* backdrop kept: solid pixels well inside the mask whose colour is far more common in the removed backdrop than in the
       subject (a model that kept a patch of sky or wall). Located on an 8 × 8 grid for the suggestion. */
    var bgH = new Float64Array(4096), fgH = new Float64Array(4096), bgC = 0, fgC = 0, binOf = function (j) { return ((rgb[j * 4] >> 4) << 8) | ((rgb[j * 4 + 1] >> 4) << 4) | (rgb[j * 4 + 2] >> 4); };
    for (i = 0; i < n; i++) { if (A[i] < 0.05) { bgH[binOf(i)]++; bgC++; } else if (A[i] > 0.95) { fgH[binOf(i)]++; fgC++; } }
    var GB = 8, bTile = new Int32Array(GB * GB), bSum = new Float64Array(GB * GB * 2), likeN = 0, solidN = 0, deep = 3;
    if (bgC > n * 0.05 && fgC > 50) for (y = deep; y < dh - deep; y++) for (x = deep; x < dw - deep; x++) {
      i = y * dw + x;
      if (A[i] <= 0.95 || A[i - deep] <= 0.95 || A[i + deep] <= 0.95 || A[i - deep * dw] <= 0.95 || A[i + deep * dw] <= 0.95) continue;
      solidN++;
      var bb = binOf(i), pb = bgH[bb] / bgC, pf = fgH[bb] / fgC;
      if (pb > 0.0005 && pb > 4 * pf) { likeN++; var tt = Math.min(GB - 1, Math.floor(y / dh * GB)) * GB + Math.min(GB - 1, Math.floor(x / dw * GB)); bTile[tt]++; bSum[tt * 2] += x; bSum[tt * 2 + 1] += y; }
    }
    var bestT = -1; for (var t2 = 0; t2 < GB * GB; t2++) if (bTile[t2] && (bestT < 0 || bTile[t2] > bTile[bestT])) bestT = t2;
    var backdrop = { share: solidN ? r4(likeN / solidN) : 0 };
    if (bestT >= 0) {
      var mx = bSum[bestT * 2] / bTile[bestT], my = bSum[bestT * 2 + 1] / bTile[bestT], bj = -1, bd2 = 1e18;
      for (y = 0; y < dh; y++) for (x = 0; x < dw; x++) { i = y * dw + x; if (A[i] > 0.95) { var bb2 = binOf(i); if (bgH[bb2] / bgC > 4 * fgH[bb2] / fgC) { var dd2 = (x - mx) * (x - mx) + (y - my) * (y - my); if (dd2 < bd2) { bd2 = dd2; bj = i; } } } }
      var tx2 = bestT % GB, ty2 = (bestT - tx2) / GB;
      if (bj >= 0) { backdrop.at = px(bj); backdrop.box = { units: 'photo', x: r4(tx2 / GB), y: r4(ty2 / GB), w: r4(1 / GB), h: r4(1 / GB) }; var bjx = bj % dw, bjy = (bj - bjx) / dw; backdrop.color = '#' + [rgb[bj * 4], rgb[bj * 4 + 1], rgb[bj * 4 + 2]].map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('').toUpperCase(); void bjy; }
    }
    var minPx = Math.max(3, Math.round(n * 0.00005));
    var Cp = components(A, dw, dh), on = parts(Cp, 1), big = on.length ? on[0].size : 0;
    var keptBoxes = (o.subjects || []).filter(function (q) { return q.keep !== false && q.box; }).map(function (q) { return q.box; });
    var inBox = function (p) { return keptBoxes.some(function (b) { return p.at[0] >= b.x && p.at[0] <= b.x + b.w && p.at[1] >= b.y && p.at[1] <= b.y + b.h; }); };
    var mainL = {}; on.forEach(function (p, idx) { if (idx === 0 || p.size >= big * 0.15 || (inBox(p) && p.size >= big * 0.02)) mainL[p.L] = 1; });
    var reach = Math.max(2, Math.round(Math.max(dw, dh) * 0.015));
    var nearMain = function (p) {
      for (var yy = Math.max(0, p.y0 - reach); yy <= Math.min(dh - 1, p.y1 + reach); yy++) for (var xq = Math.max(0, p.x0 - reach); xq <= Math.min(dw - 1, p.x1 + reach); xq++) if (mainL[Cp.lab[yy * dw + xq]]) return true;
      return false;
    };
    var islands = on.filter(function (p) { return !mainL[p.L] && p.size >= minPx && !nearMain(p); });
    var inv = new Float32Array(n); for (i = 0; i < n; i++) inv[i] = 1 - A[i];
    var Ci = components(inv, dw, dh), off = parts(Ci, minPx);
    var bgN = 0, bgS = [0, 0, 0], border = {};
    off.forEach(function (p) { if (p.border) { border[p.L] = 1; bgN += p.size; bgS[0] += p.rgb[0] * p.size; bgS[1] += p.rgb[1] * p.size; bgS[2] += p.rgb[2] * p.size; } });
    var bgMean = bgN ? [bgS[0] / bgN, bgS[1] / bgN, bgS[2] / bgN] : null;
    var holes = [], gaps = [];
    off.forEach(function (p) {
      if (p.border) return;
      if (p.size > n * 0.004 || Math.max(p.x1 - p.x0, p.y1 - p.y0) > Math.max(dw, dh) * 0.08) { gaps.push(p); return; }
      /* the backdrop near the hole: removed pixels joined to the border in a window three times the hole's size */
      var gx0 = Math.max(0, p.x0 - (p.x1 - p.x0 + 4)), gx1 = Math.min(dw - 1, p.x1 + (p.x1 - p.x0 + 4)), gy0 = Math.max(0, p.y0 - (p.y1 - p.y0 + 4)), gy1 = Math.min(dh - 1, p.y1 + (p.y1 - p.y0 + 4)), m = 0, sm = [0, 0, 0];
      for (var yy = gy0; yy <= gy1; yy += 2) for (var xq = gx0; xq <= gx1; xq += 2) { var j = yy * dw + xq; if (border[Ci.lab[j]]) { m++; sm[0] += rgb[j * 4]; sm[1] += rgb[j * 4 + 1]; sm[2] += rgb[j * 4 + 2]; } }
      var ref = m >= 6 ? [sm[0] / m, sm[1] / m, sm[2] / m] : bgMean;
      var dc = ref ? Math.sqrt(Math.pow(p.rgb[0] - ref[0], 2) + Math.pow(p.rgb[1] - ref[1], 2) + Math.pow(p.rgb[2] - ref[2], 2)) : 999;
      var rs = 0, rn = 0;
      for (var ry = Math.max(0, p.y0 - 2); ry <= Math.min(dh - 1, p.y1 + 2); ry++) for (var rx = Math.max(0, p.x0 - 2); rx <= Math.min(dw - 1, p.x1 + 2); rx++) { var rj = ry * dw + rx; if (A[rj] >= 0.5 && Ci.lab[rj] !== p.L) { rs += A[rj]; rn++; } }
      var ringSoft = rn ? rs / rn < 0.85 : false;
      (dc < 30 || ringSoft ? gaps : holes).push(p);
    });
    /* see-through patches: partial alpha with solid subject all around (a model unsure about a shiny cheek or a white shirt) */
    var ST = new Float32Array(n), dd3 = 4;
    for (y = dd3; y < dh - dd3; y++) for (x = dd3; x < dw - dd3; x++) { i = y * dw + x; if (A[i] < 0.92 && A[i] > 0.02 && A[i - dd3] > 0.97 && A[i + dd3] > 0.97 && A[i - dd3 * dw] > 0.97 && A[i + dd3 * dw] > 0.97) ST[i] = 1; }
    var see = parts(components(ST, dw, dh), minPx);
    /* soft inside a person: half-transparent pixels in a kept person's box where the photo is smooth (skin, cloth, not
       hair) and the mask 3 px away is still partly there in at least three directions (a wide translucent area, not the
       thin outer fringe). The jaw against a bright sky is the usual case. */
    var personBoxes = (o.subjects || []).filter(function (q) { return q.keep !== false && q.label === 'person' && q.box; }).map(function (q) { return { x0: q.box.x * dw, y0: q.box.y * dh, x1: (q.box.x + q.box.w) * dw, y1: (q.box.y + q.box.h) * dh }; });
    var SI = new Float32Array(n), d3 = 3, lum = function (j) { return rgb[j * 4] * 0.3 + rgb[j * 4 + 1] * 0.59 + rgb[j * 4 + 2] * 0.11; };
    if (personBoxes.length) for (y = d3; y < dh - d3; y++) for (x = d3; x < dw - d3; x++) {
      i = y * dw + x;
      if (A[i] <= 0.2 || A[i] >= 0.85 || ST[i]) continue;
      var inP = false; for (var pb2 = 0; pb2 < personBoxes.length; pb2++) { var B2 = personBoxes[pb2]; if (x >= B2.x0 && x < B2.x1 && y >= B2.y0 && y < B2.y1) { inP = true; break; } }
      if (!inP) continue;
      var Li = lum(i);
      if (Math.abs(Li - lum(i - 2)) > 10 || Math.abs(Li - lum(i + 2)) > 10 || Math.abs(Li - lum(i - 2 * dw)) > 10 || Math.abs(Li - lum(i + 2 * dw)) > 10) continue;
      var held = (A[i - d3] > 0.15) + (A[i + d3] > 0.15) + (A[i - d3 * dw] > 0.15) + (A[i + d3 * dw] > 0.15);
      if (held >= 3) SI[i] = 1;
    }
    var softIn = personBoxes.length ? parts(components(SI, dw, dh), Math.max(minPx * 6, 24)) : [];
    var area = function (list) { var t = 0; list.forEach(function (p) { t += p.size; }); return r4(t / n); };
    var out = function (p) { return { box: Object.assign({ units: 'photo' }, p.box), area: r4(p.size / n), at: p.at }; };
    var subs = o.subjects || [];
    var tiles = function (T) { var arr = []; for (var t = 0; t < G * G; t++) if (T[t]) arr.push({ t: t, v: T[t] }); arr.sort(function (m, k2) { return k2.v - m.v; }); return arr.slice(0, 3).map(function (q) { var tx = q.t % G, ty = (q.t - tx) / G; return { x: r4(tx / G), y: r4(ty / G), w: r4(1 / G), h: r4(1 / G), count: q.v }; }); };
    return {
      kept: r4(kept / n), band: r4(soft / n), edgeWidth: r2(soft / Math.max(1, bl) / s), edgePixels: Math.round(bl / s),
      parts: on.length, islands: { count: islands.length, area: area(islands), list: islands.slice(0, 8).map(out) },
      holes: { count: holes.length, area: area(holes), list: holes.slice(0, 8).map(out) }, seeThrough: { count: see.length, area: area(see), list: see.slice(0, 8).map(out) }, softInside: { count: softIn.length, area: area(softIn), list: softIn.slice(0, 6).map(out) }, gaps: gaps.length, gapList: gaps.slice(0, 3).map(out),
      halo: tested >= 30 ? r4(halo / tested) : 0, haloTested: tested, backdrop: backdrop,
      mask: { width: w, height: h }, photo: { width: photo.width, height: photo.height }, maskScale: r2(w / photo.width),
      subjects: subs.length ? { total: subs.length, kept: subs.filter(function (q) { return q.keep !== false; }).map(function (q) { return q.id; }), erased: subs.filter(function (q) { return q.keep === false; }).map(function (q) { return q.id; }) } : undefined,
      _tiles: { halo: tiles(tileHalo), soft: tiles(tileSoft) }
    };
  }
  var PRO_MODELS = { ben2: 1, birefnet: 1, 'birefnet-lite': 1 };
  /* metrics + the layer → { verdict, issues: [{ issue, severity, why, op }] }; op is ready to send (photo units). */
  function suggestions(M, l, o) {
    o = o || {};
    var id = l.id, list = [], f = frame(l), pg = function (maskPx) { return r2(maskPx / pxPer(f, M.mask.width)); };
    var model = o.model || (l.cutout && l.cutout.model) || null, people = !!(o.people || (M.subjects && (l.cutout.subjects || []).some(function (q) { return q.label === 'person' && q.keep !== false; })));
    var gpu = !!(root.navigator && root.navigator.gpu);
    function add(issue, severity, why, op) { list.push({ issue: issue, severity: severity, why: why, op: op || null }); }
    if (M.kept < 0.01) add('empty', 'high', 'Almost nothing is kept (' + Math.round(M.kept * 1000) / 10 + ' %).', { op: 'image.cutout', id: id, model: gpu ? 'birefnet' : 'u2net-int8' });
    else if (M.kept > 0.92) add('backdrop-kept', 'high', 'Almost the whole photo is kept: the backdrop was not removed.', { op: 'cutout.color', id: id, units: 'photo', at: [0.02, 0.02], tolerance: 14 });
    if (M.backdrop && M.backdrop.share > 0.04 && M.backdrop.at && M.kept <= 0.92) {
      var bsev = M.backdrop.share > 0.1 ? 'high' : 'medium', better = gpu ? (model === 'ben2' ? 'birefnet' : 'ben2') : (model === 'u2net-int8' ? 'u2net_human_seg-int8' : 'u2net-int8');
      add('backdrop-kept', bsev, Math.round(M.backdrop.share * 100) + ' % of the solid subject has the colours of the removed backdrop (around ' + M.backdrop.color + ', circled B): a patch of background was probably kept.',
        model && !PRO_MODELS[model] && gpu && people ? { op: 'image.cutout', id: id, model: better } : { op: 'cutout.color', id: id, units: 'photo', at: M.backdrop.at, tolerance: 10, contiguous: true });
    }
    if (M.islands.count) {
      var sev = M.islands.area > 0.002 ? 'high' : 'medium';
      add('islands', sev, M.islands.count + ' loose part' + (M.islands.count > 1 ? 's' : '') + ' away from the subject (' + r2(M.islands.area * 100) + ' % of the photo), circled I1… on the preview.',
        M.islands.count > 8 ? { op: 'cutout.clean', id: id, holes: false } : { op: 'cutout.points', id: id, units: 'photo', negative: M.islands.list.map(function (p) { return p.at; }) });
    }
    if (M.holes.count) {
      add('holes', M.holes.area > 0.001 ? 'high' : 'medium', M.holes.count + ' hole' + (M.holes.count > 1 ? 's' : '') + ' inside the subject whose colour is not the backdrop\'s (circled H1…). Real gaps (backdrop showing through) are not counted' + (M.gaps ? ' (' + M.gaps + ' found)' : '') + '.',
        M.holes.count > 8 ? { op: 'cutout.clean', id: id, islands: false } : { op: 'cutout.brush', id: id, units: 'photo', strokes: M.holes.list.map(function (p) { return { mode: 'keep', size: r4(Math.min(0.06, Math.max(2.6 * Math.sqrt(p.area * M.photo.height / M.photo.width / Math.PI), 1.7 * Math.sqrt(p.box.w * p.box.w + Math.pow(p.box.h * M.photo.height / M.photo.width, 2))))), points: [p.at] }; }) });
    }
    if (M.seeThrough && M.seeThrough.count) add('see-through', M.seeThrough.area > 0.0005 ? 'high' : 'medium', M.seeThrough.count + ' half-transparent patch' + (M.seeThrough.count > 1 ? 'es' : '') + ' inside the subject (circled T…): the backdrop will show through (skin highlights, white clothes).',
      { op: 'cutout.brush', id: id, units: 'photo', strokes: M.seeThrough.list.map(function (p) { return { mode: 'keep', size: r4(Math.min(0.08, 1.4 * Math.sqrt(p.box.w * p.box.w + Math.pow(p.box.h * M.photo.height / M.photo.width, 2)))), points: [p.at] }; }) });
    if (M.softInside && M.softInside.count) {
      var big2 = M.softInside.area > 0.003;
      add('soft-inside', M.softInside.area > 0.0008 ? 'high' : 'medium', M.softInside.count + ' smooth, half-transparent patch' + (M.softInside.count > 1 ? 'es' : '') + ' inside a person (skin or clothes, not hair; circled S...): the backdrop shows through. ' + (big2 ? 'cutout.refine { "matte": false } makes the whole edge solid (hair gets harder);' : 'A keep brush fills them;') + ' check the preview after.',
        big2 ? { op: 'cutout.refine', id: id, matte: false } : { op: 'cutout.brush', id: id, units: 'photo', strokes: M.softInside.list.map(function (p) { return { mode: 'keep', size: r4(Math.min(0.05, 1.1 * Math.sqrt(p.box.w * p.box.w + Math.pow(p.box.h * M.photo.height / M.photo.width, 2)))), points: [p.at] }; }) });
    }
    if (M.halo > 0.22) add('halo', M.halo > 0.4 ? 'high' : 'medium', Math.round(M.halo * 100) + ' % of the edge still looks like the backdrop (a light or dark rim).', { op: 'cutout.refine', id: id, shift: -pg(Math.max(1.5, M.maskScale * 2)), decontaminate: true });
    if (people && M.edgeWidth < 1.2 && M.kept > 0.01) add('hard-edge', 'medium', 'A person with a hard edge (soft band ' + M.edgeWidth + ' px): hair will look cut with scissors.', { op: 'cutout.refine', id: id, matte: true });
    if (people && gpu && model && !PRO_MODELS[model]) add('model', 'medium', 'This device can run "ben2", which keeps hair much better than "' + model + '".', { op: 'image.cutout', id: id, model: 'ben2', subjects: 'all' });
    if (M.maskScale < 0.6 && M.kept > 0.01) add('low-resolution', 'low', 'The mask is ' + M.mask.width + ' px wide for a ' + M.photo.width + ' px photo, so the edge is blurry at full size.', { op: 'cutout.refine', id: id, matte: true });
    var odd = (l.cutout && l.cutout.subjects || []).filter(function (q) { return q.keep !== false && (SCENERY[q.label] || q.label === 'object'); });
    if (odd.length) add('scenery-kept', 'medium', 'Kept: ' + odd.map(function (q) { return q.id + ' (' + q.label + ')'; }).join(', ') + '. Furniture, vehicles and unnamed parts are usually backdrop; erase them unless they belong.', { op: 'cutout.keep', id: id, erase: odd.map(function (q) { return q.id; }) });
    else if (M.subjects && M.subjects.total > 1 && !M.subjects.erased.length) add('subjects', 'info', M.subjects.total + ' subjects, all kept. Erase any that do not belong.', { op: 'cutout.keep', id: id, erase: [M.subjects.kept[M.subjects.kept.length - 1]] });
    var rank = { high: 0, medium: 1, low: 2, info: 3 };
    list.sort(function (m, k) { return rank[m.severity] - rank[k.severity]; });
    var verdict = list.some(function (q) { return q.severity === 'high'; }) ? 'fix' : list.some(function (q) { return q.severity === 'medium'; }) ? 'check' : 'good';
    return { verdict: verdict, issues: list, next: verdict === 'good' ? 'The cut-out looks clean. Done, or look closer with cutout.inspect.' : 'Send issues[0].op (or fix it your way), then look at the new feedback.' };
  }
  function checker(x, W2, H2, bg) {
    if (bg && bg !== 'checker') { x.fillStyle = bg; x.fillRect(0, 0, W2, H2); return; }
    var cell = 8; x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, W2, H2); x.fillStyle = '#CCCCCC';
    for (var yy = 0; yy < H2; yy += cell) for (var xx = (yy / cell) % 2 ? cell : 0; xx < W2; xx += cell * 2) x.fillRect(xx, yy, cell, cell);
  }
  /* The cut-out on a backdrop (checker or a colour), subjects boxed, problems circled. → { image (webp/png data: URI), width, height } */
  function quickPreview(photo, a, w, h, o) {
    o = o || {};
    var max = clamp(o.max || 384, 64, 2048), sc = Math.min(1, max / Math.max(photo.width, photo.height)), W2 = Math.max(1, Math.round(photo.width * sc)), H2 = Math.max(1, Math.round(photo.height * sc));
    var cv = root.document.createElement('canvas'); cv.width = W2; cv.height = H2;
    var x = cv.getContext('2d');
    checker(x, W2, H2, o.bg);
    var t = toCanvas(photo, W2, H2), tx = t.getContext('2d');
    tx.globalCompositeOperation = 'destination-in'; tx.drawImage(planeCanvas(a, w, h), 0, 0, W2, H2);
    x.drawImage(t, 0, 0);
    var lw = Math.max(1.5, W2 / 300), fs = Math.max(11, Math.round(Math.max(W2, H2) / 34));
    x.font = 'bold ' + fs + 'px sans-serif'; x.textBaseline = 'top';
    (o.subjects || []).forEach(function (q) {
      var on = q.keep !== false; x.lineWidth = lw; x.strokeStyle = on ? '#22DD55' : '#FF3344'; x.setLineDash(on ? [] : [lw * 4, lw * 3]);
      x.strokeRect(q.box.x * W2, q.box.y * H2, q.box.w * W2, q.box.h * H2); x.setLineDash([]);
      var label = q.id + (on ? '' : ' erased'), tw = x.measureText(label).width + fs * 0.5;
      x.fillStyle = on ? '#22DD55' : '#FF3344'; x.fillRect(q.box.x * W2, q.box.y * H2, tw, fs * 1.25); x.fillStyle = '#000'; x.fillText(label, q.box.x * W2 + fs * 0.25, q.box.y * H2 + fs * 0.12);
    });
    (o.marks || []).forEach(function (m) {
      var cx = (m.box.x + m.box.w / 2) * W2, cy = (m.box.y + m.box.h / 2) * H2, r = Math.max(fs * 0.7, Math.max(m.box.w * W2, m.box.h * H2) / 2 + lw * 3);
      x.lineWidth = lw * 1.4; x.strokeStyle = '#FF00CC'; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.stroke();
      x.fillStyle = '#FF00CC'; var tw2 = x.measureText(m.label).width + fs * 0.4; x.fillRect(cx + r * 0.7, cy - r - fs * 0.6, tw2, fs * 1.2); x.fillStyle = '#FFF'; x.fillText(m.label, cx + r * 0.7 + fs * 0.2, cy - r - fs * 0.5);
    });
    var url = cv.toDataURL('image/webp', 0.85);
    if (!/^data:image\/webp/.test(url)) url = cv.toDataURL('image/png');
    return { image: url, width: W2, height: H2 };
  }
  function marksOf(M) {
    var m = [];
    M.islands.list.forEach(function (p, i) { m.push({ label: 'I' + (i + 1), box: p.box }); });
    M.holes.list.forEach(function (p, i) { m.push({ label: 'H' + (i + 1), box: p.box }); });
    if (M.backdrop && M.backdrop.box && M.backdrop.share > 0.04) m.push({ label: 'B', box: M.backdrop.box });
    (M.seeThrough ? M.seeThrough.list : []).forEach(function (p, i) { m.push({ label: 'T' + (i + 1), box: p.box }); });
    (M.softInside ? M.softInside.list : []).forEach(function (p, i) { m.push({ label: 'S' + (i + 1), box: p.box }); });
    return m;
  }
  /* photo canvas, mask plane, layer → the feedback block every cut-out answer carries (o.preview false: no picture). */
  function feedbackOf(l, photo, a, w, h, o) {
    o = o || {};
    var subs = l.cutout && Array.isArray(l.cutout.subjects) ? l.cutout.subjects : [];
    var t0 = Date.now(), M = analyse(a, w, h, photo, { subjects: subs }), S = suggestions(M, l, o);
    var fb = { verdict: S.verdict, metrics: Object.assign({}, M), issues: S.issues, next: S.next };
    delete fb.metrics._tiles;
    if (o.preview !== false) {
      var po = isObj(o.preview) ? o.preview : {};
      var p = quickPreview(photo, a, w, h, { max: po.max || 384, bg: po.bg, subjects: subs, marks: marksOf(M) });
      fb.preview = { image: p.image, width: p.width, height: p.height, legend: 'The cut-out on ' + (po.bg || 'a checkerboard') + '. Green boxes = kept subjects, red dashed = erased, magenta circles = problems (I = loose part, H = hole, T = half-transparent patch, S = see-through skin or cloth, B = backdrop kept).' };
    }
    fb.ms = Date.now() - t0;
    Object.defineProperty(fb, '_M', { value: M, enumerable: false });
    return fb;
  }
  function wantFeedback(op) { return !(op && op.feedback === false); }
  function fbOpts(op) { return { preview: op && op.preview != null ? op.preview : true }; }
  /* The committed layer → its feedback (after image.cutout, cutout.points after a model run, cutout.inspect). */
  function feedbackLive(c, l, o) {
    return planes(c, null, l).then(function (P) {
      if (!P || !P.base) return null;
      return feedbackOf(l, P.photo, P.base, P.w, P.h, o);
    });
  }

  /* cutout.inspect (a query): the feedback block on demand, plus native-resolution close-ups of the worst places. */
  function inspect(o) {
    o = o || {};
    var c = studio(), l = layerRef(c, o, 'cutout.inspect');
    if (l.ok === false) return Promise.resolve(l);
    if (!l.cutout || !l.cutout.asset) return Promise.resolve({ ok: false, code: 'invalid', message: '"' + l.id + '" has no cut-out yet. Run image.cutout first.', path: '/id' });
    var nReg = o.regions == null ? 3 : o.regions;
    if (!num(nReg) || nReg < 0 || nReg > 6) return Promise.resolve({ ok: false, code: 'invalid', message: '"regions" is 0…6 (close-ups of the worst places; 3 by default).', path: '/regions' });
    if (o.bg != null && !(o.bg === 'checker' || /^#[0-9a-f]{6}$/i.test(o.bg))) return Promise.resolve({ ok: false, code: 'invalid', message: '"bg" is "checker" or a colour like "#00FF66".', path: '/bg' });
    return feedbackLive(c, l, { people: o.people === true, preview: { max: num(o.max) ? clamp(o.max, 64, 2048) : 768, bg: o.bg } }).then(function (fb) {
      if (!fb) return { ok: false, code: 'invalid', message: 'The photo or mask is not loaded yet. Try again in a moment.', path: '/id' };
      var M = fb._M, picks = [], side = 0.14;
      var around = function (pt, why) { var hw = side * Math.max(1, M.photo.height / M.photo.width) / 2, hh = side * Math.max(1, M.photo.width / M.photo.height) / 2; return { x: clamp(pt[0] - hw, 0, 1 - hw * 2), y: clamp(pt[1] - hh, 0, 1 - hh * 2), w: hw * 2, h: hh * 2, why: why }; };
      M.islands.list.slice(0, 2).forEach(function (p, i) { picks.push(around(p.at, 'I' + (i + 1) + ': loose part')); });
      M.holes.list.slice(0, 2).forEach(function (p, i) { picks.push(around(p.at, 'H' + (i + 1) + ': hole')); });
      M.seeThrough.list.slice(0, 2).forEach(function (p, i) { picks.push(around(p.at, 'T' + (i + 1) + ': half-transparent patch')); });
      (M.gapList || []).slice(0, 1).forEach(function (p) { picks.push(Object.assign({}, p.box, { why: 'an enclosed removed area: check it is backdrop (a gap), not part of the subject' })); });
      if (M.backdrop && M.backdrop.box && M.backdrop.share > 0.04) picks.unshift(Object.assign({}, M.backdrop.box, { why: 'B: kept area with the colours of the backdrop' }));
      M._tiles.halo.forEach(function (t) { picks.push(Object.assign({}, t, { why: 'halo: ' + t.count + ' edge pixels look like the backdrop' })); });
      M._tiles.soft.forEach(function (t) { picks.push(Object.assign({}, t, { why: 'the softest edge (hair, fur, blur)' })); });
      var seen = [], regs = [];
      picks.forEach(function (r) { if (regs.length >= nReg) return; if (seen.some(function (q) { return inter(q, r) > 0.5 * r.w * r.h; })) return; seen.push(r); regs.push(r); });
      return regs.reduce(function (p, r) {
        return p.then(function (acc) {
          return preview({ id: l.id, units: 'photo', region: { x: r.x, y: r.y, w: r.w, h: r.h }, show: o.show || 'tint', max: 512 }).then(function (pv) {
            if (pv && pv.ok) acc.push({ why: r.why, region: pv.region, image: pv.image, width: pv.width, height: pv.height, scale: pv.scale, native: pv.native });
            return acc;
          });
        });
      }, Promise.resolve([])).then(function (regions) {
        return Object.assign({ ok: true, id: l.id, model: l.cutout.model || undefined }, fb, { regions: regions, regionsLegend: regions.length ? 'Close-ups at up to 1:1: ' + ((o.show || 'tint') === 'tint' ? 'red tint = removed, cyan line = the edge.' : 'cyan line = the edge.') : undefined });
      });
    });
  }

  /* cutout.compare (a query): run 2…3 models or settings on the photo without changing the design, and answer with a
     picture and the metrics of each; cutout.choose { "id", "pick": n } then applies one (one undo step, no re-run). */
  var TRIED = {};   /* layer id → { src, at, list: [{ n, model, matte, mask canvas, w, h }] } (this page session only) */
  var BG_URL = (function () {
    try { var el = root.document && root.document.querySelector('script[src*="le-cutout-kit.js"]'); return el ? el.src.replace(/le-cutout-kit\.js.*$/, '') : '/assets/js/'; } catch (e) { return '/assets/js/'; }
  })();
  function remover() {
    var LE = root.LE || {};
    var p = LE.bgRemove ? Promise.resolve() : LE.lazy ? LE.lazy(BG_URL + 'le-bgremove.js') : Promise.reject(new Error('The background remover is not available here.'));
    return p.then(function () { if (root.navigator && root.navigator.gpu && !root.LE.bgRemovePro && root.LE.lazy) return root.LE.lazy(BG_URL + 'le-bgremove-pro.js').catch(function () { /* no pro models */ }); })
      .then(function () { return root.LE.bgRemove; });
  }
  function compare(o) {
    o = o || {};
    var c = studio(), l = layerRef(c, o, 'cutout.compare');
    if (l.ok === false) return Promise.resolve(l);
    var bad = function (m, p) { return Promise.resolve({ ok: false, code: 'invalid', message: m, path: p }); };
    var tries = o.try;
    if (tries != null && (!Array.isArray(tries) || tries.length < 1 || tries.length > 3 || tries.some(function (t) { return !(typeof t === 'string' || (isObj(t) && typeof t.model === 'string')); })))
      return bad('"try" is 1…3 options: model ids ("u2netp", "ben2") or { "model", "matte": true | false }.', '/try');
    if (o.bg != null && !(o.bg === 'checker' || /^#[0-9a-f]{6}$/i.test(o.bg))) return bad('"bg" is "checker" or a colour like "#00FF66".', '/bg');
    var t0 = Date.now();
    return Promise.all([remover(), canvasOf(c, null, l.src)]).then(function (got) {
      var bg = got[0], photo = got[1];
      if (!photo) return { ok: false, code: 'invalid', message: 'The photo is not loaded yet. Try again in a moment.', path: '/id' };
      var allow = o.download === true;
      var listP = tries ? Promise.resolve(tries.map(function (t) { return typeof t === 'string' ? { model: t } : t; })) : Promise.all(bg.models().filter(function (m) { return m.listed !== false; }).map(function (m) {
        return Promise.all([bg.support(m.id).catch(function () { return { status: 'unsupported' }; }), bg.isCached(m.id).catch(function () { return false; })]).then(function (r) { return { m: m, ok: r[0].status === 'ok', cached: r[1] }; });
      })).then(function (rows) {
        rows = rows.filter(function (r) { return r.ok && (r.cached || r.m.id === 'u2netp'); }).sort(function (p, q) { return (q.m.quality || 0) - (p.m.quality || 0); });
        var pick = rows.slice(0, 2).map(function (r) { return { model: r.m.id, matte: true }; });
        if (pick.length < 2 && pick.length) pick.push({ model: pick[0].model, matte: false });
        return pick;
      });
      return listP.then(function (list) {
        if (!list.length) return { ok: false, code: 'unsupported', message: 'No background-removal model can run on this device.', path: '/try' };
        var known = {}; bg.models().forEach(function (m) { known[m.id] = m; });
        var unknown = list.filter(function (t) { return !known[t.model]; })[0];
        if (unknown) return { ok: false, code: 'invalid', message: 'No model "' + unknown.model + '". Models: ' + Object.keys(known).join(', ') + '.', path: '/try' };
        var rec = TRIED[l.id] = { src: l.src, at: Date.now(), list: [] };
        var SK = Math.min(1, 256 / Math.max(photo.width, photo.height)), SW = Math.max(1, Math.round(photo.width * SK)), SH = Math.max(1, Math.round(photo.height * SK));
        var subs = l.cutout && Array.isArray(l.cutout.subjects) ? l.cutout.subjects.map(function (q) { return Object.assign({}, q, { keep: true }); }) : [];
        return list.reduce(function (p, t, idx) {
          return p.then(function (acc) {
            var row = { n: idx + 1, model: t.model, matte: t.matte !== false };
            return bg.isCached(t.model).catch(function () { return false; }).then(function (have) {
              var m = known[t.model];
              if (!have && !allow && t.model !== 'u2netp' && (m.bytes || 0) > 12e6) { row.ok = false; row.message = 'Not on this device yet (' + Math.round((m.bytes || 0) / 1e6) + ' MB download). Add "download": true to fetch it.'; acc.push(row); return acc; }
              var s0 = Date.now();
              return bg.cutout(photo, { model: t.model, matte: row.matte, box: o.box || undefined }).then(function (res) {
                var w = res.width, h = res.height, a = alphaPlane(res.mask, w, h);
                rec.list.push({ n: row.n, model: t.model, matte: row.matte, mask: res.mask, w: w, h: h });
                var fake = Object.assign({}, l, { cutout: Object.assign({}, l.cutout || {}, { model: t.model, subjects: subs }) });
                var fb = feedbackOf(fake, photo, a, w, h, { preview: { max: num(o.max) ? clamp(o.max, 64, 1024) : 384, bg: o.bg }, model: t.model, people: o.people === true });
                row.ok = true; row.ms = Date.now() - s0; row.verdict = fb.verdict; row.metrics = fb.metrics; row.issues = fb.issues.map(function (q) { return { issue: q.issue, severity: q.severity, why: q.why }; }); row.preview = fb.preview;
                /* the metrics cannot see hair quality well, so a model's own quality breaks near-ties */
                row.score = scoreOf(fb) + (m.quality || 1) * 2 + (PRO_MODELS[t.model] ? 3 : 0) + (row.matte ? 1 : 0);
                Object.defineProperty(row, '_a', { value: alphaPlane(res.mask, SW, SH), enumerable: false });
                Object.defineProperty(row, '_q', { value: (m.quality || 1) + (PRO_MODELS[t.model] ? 1 : 0), enumerable: false });
                acc.push(row); return acc;
              }, function (e) { row.ok = false; row.message = String(e && e.message || e).slice(0, 160); acc.push(row); return acc; });
            });
          });
        }, Promise.resolve([])).then(function (rows) {
          /* the models check each other: what a row keeps that the strongest model removed (a kept patch of backdrop),
             and what it drops that the strongest kept (a missing hand) */
          var okRows = rows.filter(function (r) { return r.ok && r._a; }), ref = okRows.slice().sort(function (p, q) { return q._q - p._q; })[0];
          if (ref && okRows.length > 1) okRows.forEach(function (r) {
            if (r === ref) return;
            var ex = 0, mi = 0, sr = 0, sf = 0;
            for (var j = 0; j < r._a.length; j++) { var d = r._a[j] - ref._a[j]; if (d > 0.5) ex += d; else if (d < -0.5) mi -= d; sr += r._a[j]; sf += ref._a[j]; }
            r.vs = { model: ref.model, extra: r4(ex / Math.max(1, sr)), missing: r4(mi / Math.max(1, sf)) };
            r.score -= Math.round(Math.min(30, r.vs.extra * 200) + Math.min(20, r.vs.missing * 100));
            if (r.vs.extra > 0.05) r.issues.push({ issue: 'extra', severity: r.vs.extra > 0.12 ? 'high' : 'medium', why: Math.round(r.vs.extra * 100) + ' % of what this keeps was removed by "' + ref.model + '" (probably backdrop).' });
            if (r.vs.missing > 0.05) r.issues.push({ issue: 'missing', severity: r.vs.missing > 0.12 ? 'high' : 'medium', why: Math.round(r.vs.missing * 100) + ' % of what "' + ref.model + '" keeps is missing here.' });
          });
          var good = okRows.sort(function (p, q) { return q.score - p.score || q._q - p._q; });
          return { ok: true, id: l.id, tried: rows, best: good.length ? good[0].n : null, ms: Date.now() - t0,
            next: good.length ? 'Apply one: { "op": "cutout.choose", "id": "' + l.id + '", "pick": ' + good[0].n + ' } (the highest score; look at the previews and pick another if it looks better). Nothing changed yet.' : 'None of the options worked here.' };
        });
      });
    }).then(null, function (e) { return { ok: false, code: e.code === 'offline' || e.code === 'download' ? 'unsupported' : 'invalid', message: String(e && e.message || e).slice(0, 200) }; });
  }
  /* A rough 0…100 for ranking compare rows: problems cost points, a soft (hair-friendly) edge earns a few. */
  function scoreOf(fb) {
    var M = fb.metrics, s = 100;
    fb.issues.forEach(function (q) { s -= q.severity === 'high' ? 30 : q.severity === 'medium' ? 12 : q.severity === 'low' ? 4 : 0; });
    s -= Math.min(25, (M.backdrop ? M.backdrop.share : 0) * 150);
    s -= Math.min(15, M.seeThrough.area * 4000);
    s -= Math.min(15, M.islands.area * 3000) + Math.min(10, M.holes.area * 3000) + Math.min(15, M.halo * 30);
    s += Math.min(6, M.edgeWidth * 2);
    return Math.round(clamp(s, 0, 100));
  }
  /* cutout.choose in a batch: one of the last cutout.compare results becomes the cut-out (no model run). */
  function chooseOp(W, op, path, B) {
    var E = API.err, h = photoHit(W, op, path, B), l = h.layer, rec = TRIED[l.id];
    if (!rec || !rec.list.length) throw E('invalid', 'Run cutout.compare on ' + API.quote(l.id) + ' first (in this session); cutout.choose applies one of its results.', path + '/id');
    if (rec.src !== l.src) throw E('conflict', 'The photo of ' + API.quote(l.id) + ' changed since cutout.compare. Compare again.', path + '/id');
    var hit = rec.list.filter(function (r) { return r.n === op.pick; })[0];
    if (!hit) throw E('invalid', '"pick" is the number of a cutout.compare result that worked: ' + rec.list.map(function (r) { return r.n; }).join(', ') + '.', path + '/pick');
    return store(W, hit.mask, 'background-removal-mask.png').then(function (asset) {
      l.cutout = { asset: asset, enabled: true, model: hit.model, feather: 0, refine: 'guided', version: 1, outline: l.cutout && l.cutout.outline || null };
      API.touch(W, h.page, l.id);
      var res = { updated: [l.id], cutout: 'chosen', model: hit.model, matte: hit.matte, mask: { width: hit.w, height: hit.h } };
      if (!wantFeedback(op)) return res;
      return canvasOf(API.C(), W, l.src).then(function (photo) {
        if (photo) res.feedback = feedbackOf(l, photo, alphaPlane(hit.mask, hit.w, hit.h), hit.w, hit.h, fbOpts(op));
        return res;
      });
    });
  }

  var K = {
    VERSION: 1, MAX_SIDE: MAX_SIDE, OPS: ['image.crop', 'cutout.shape', 'cutout.brush', 'cutout.points', 'cutout.color', 'cutout.refine', 'cutout.clean'],
    frame: frame, pageToN: pageToN, nToPage: nToPage, toN: toN, cropCompute: cropCompute, parsePath: parsePath, specs: SPEC, core: CORE,
    raster: rasterPolys, blur: blur, morph: morph, matte: matte, autoMatte: autoMatte, boxSpec: boxSpec, boxToPhoto: boxToPhoto, decontaminate: decontaminate, guided: guided, resample: resample, components: components, colorRemoval: colorRemoval, stats: stats,
    pngEncode: pngEncode, pngDecode: pngDecode, imageSize: imageSize, fileOp: fileOp, codec: null, pixels: null,
    analyse: analyse, suggestions: suggestions, feedbackOf: feedbackOf, feedbackLive: feedbackLive, quickPreview: quickPreview, inspect: inspect, compare: compare, chooseOp: chooseOp,
    bind: bind, agentOp: agentOp, live: live, preview: preview, keepOp: keepOp, subjectsQuery: subjectsQuery, subjectsLive: subjectsLive, withMissing: withMissing, keepLive: keepLive, ownership: ownership, recompose: recompose, candidates: candidates, photoCanvas: function (id) { return canvasOf(studio(), null, id); }, planes: planes, planeCanvas: planeCanvas, frameOf: frame,
    ui: null
  };
  return K;
});

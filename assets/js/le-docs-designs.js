/* JustEdit documents: premium designs (LE.docsDesigns), loaded on demand by le-docs-render.js.
   What a top agency, a luxury boutique, a SaaS company, a chartered accountant, an architect or a creative studio would
   actually send. Each design is still data on the shared layout engine, so every legal field, tax table and total is
   exactly where the other designs put it. This file adds the media:
   - vector art (arcs, rings, rays, waves, blocks, grids, dots, halftone, crop marks, line leaves, art-deco corners),
     always clipped to its zone and drawn under the text;
   - a line icon set (Lucide, ISC licence, assets/data/lucide.json) for section labels and contact lines;
   - header photos and textures from the app's own stock library (full-size JPEG when present) and rich gradient bands
     (le-gradients.js), prepared on a canvas as one small JPEG per zone, darkened or lightened until the text on it
     passes WCAG AA, and measured so the tests can check that;
   - sticker treatments for the payment code (ring, corners, tab, plate) around the code's own white tile.
   Text stays vector in embedded fonts; photos are the only raster and stay small (≈ 2 px per point). */
(function (global) {
  'use strict';

  var LE = global.LE = global.LE || {};
  var R = LE.docsRender;
  if (!R || LE.docsDesigns) return;
  var d = global.document;
  var n2 = function (v) { return Math.round(v * 100) / 100; };

  /* ---------------------------------------------------------------------------------------------------------------
     Icons: Lucide (ISC). Paths in a 24 × 24 box; circles, rects and lines were turned into path data at build time.
     --------------------------------------------------------------------------------------------------------------- */
  var ICONS = {"mail":"M22 7l-8.991 5.727a2 2 0 0 1-2.009 0L2 7M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-16a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2Z","phone":"M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233a14 14 0 0 0 6.392 6.384","globe":"M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0M12 2a14.5 14.5 0 0 0 0 20a14.5 14.5 0 0 0 0-20M2 12h20","map-pin":"M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0M9 10a3 3 0 1 0 6 0a3 3 0 1 0 -6 0","calendar":"M8 2v3m8-3v3M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2ZM3 9h18","calendar-clock":"M16 14v2.2l1.6 1M16 2v3m5 2.338V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h2.338M3 9h5.859M8 2v3M10 16a6 6 0 1 0 12 0a6 6 0 1 0 -12 0","hash":"M4 9h16M4 15h16M10 3L8 21m8-18l-2 18","landmark":"M10 18v-7m1.119-8.795a2 2 0 0 1 1.762 0l7.84 3.846A.5.5 0 0 1 20.5 7h-17a.5.5 0 0 1-.22-.949zM14 18v-7m4 7v-7M3 22h18M6 18v-7","credit-card":"M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-16a2 2 0 0 1 -2 -2v-10a2 2 0 0 1 2 -2ZM2 10h20M6 14h2","user":"M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M8 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0","building-2":"M10 12h4m-4-4h4m0 13v-3a2 2 0 0 0-4 0v3M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16","file-text":"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2zM14 2v5a1 1 0 0 0 1 1h5M10 9H8m8 4H8m8 4H8","receipt":"M12 17V7m4 1h-6a2 2 0 0 0 0 4h4a2 2 0 0 1 0 4H8M4 3a1 1 0 0 1 1-1a1.3 1.3 0 0 1 .7.2l.933.6a1.3 1.3 0 0 0 1.4 0l.934-.6a1.3 1.3 0 0 1 1.4 0l.933.6a1.3 1.3 0 0 0 1.4 0l.933-.6a1.3 1.3 0 0 1 1.4 0l.934.6a1.3 1.3 0 0 0 1.4 0l.933-.6A1.3 1.3 0 0 1 19 2a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1a1.3 1.3 0 0 1-.7-.2l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.934.6a1.3 1.3 0 0 1-1.4 0l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-1.4 0l-.934-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-.7.2a1 1 0 0 1-1-1z","wallet":"M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4","truck":"M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2m10 0H9m10 0h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14M15 18a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M5 18a2 2 0 1 0 4 0a2 2 0 1 0 -4 0","package":"M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73zm1 .27V12M3.29 7L12 12l8.71-5M7.5 4.27l9 5.15","clock":"M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0M12 6v6l4 2","message-square":"M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z","scan-line":"M3 7V5a2 2 0 0 1 2-2h2m10 0h2a2 2 0 0 1 2 2v2m0 10v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2m4-5h10","info":"M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0M12 16v-4m0-4h.01","banknote":"M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-16a2 2 0 0 1 -2 -2v-8a2 2 0 0 1 2 -2ZM10 12a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M6 12h.01M18 12h.01","store":"M15 21v-5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5m8.774-10.69a1.12 1.12 0 0 0-1.549 0a2.5 2.5 0 0 1-3.451 0a1.12 1.12 0 0 0-1.548 0a2.5 2.5 0 0 1-3.452 0a1.12 1.12 0 0 0-1.549 0a2.5 2.5 0 0 1-3.77-3.248l2.889-4.184A2 2 0 0 1 7 2h10a2 2 0 0 1 1.653.873l2.895 4.192a2.5 2.5 0 0 1-3.774 3.244M4 10.95V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8.05","leaf":"M11 20a10 10 0 0 0 10-10a25.9 25.9 0 0 0-1.04-7.281a1 1 0 0 0-1.755-.325C15.833 5.5 13 5.5 9.8 6.1A7 7 0 0 0 11 20M2 21a5 5 0 0 1 2.911-4.544C7.613 15.212 8.351 15.24 11 13","gem":"M10.5 3L8 9l4 13l4-13l-2.5-6M17 3a2 2 0 0 1 1.6.8l3 4a2 2 0 0 1 .013 2.382l-7.99 10.986a2 2 0 0 1-3.247 0l-7.99-10.986A2 2 0 0 1 2.4 7.8l2.998-3.997A2 2 0 0 1 7 3zM2 9h20","ruler":"M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Zm-6.8-2.8l2-2m-5-1l2-2m-5-1l2-2m7 11l2-2","compass":"M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0m16.24 7.76l-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z","sparkles":"M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594zM20 2v4m2-2h-4M2 20a2 2 0 1 0 4 0a2 2 0 1 0 -4 0","star":"M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z","shield-check":"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1zm-11 -1l2 2l4-4"};

  /* Path data → absolute commands, scaled, rotated about the icon's centre and moved (arcs keep their flags). */
  function tokens(dstr) { return String(dstr).match(/[MmLlHhVvCcSsQqTtAaZz]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) || []; }
  function xform(dstr, tx, ty, s, rotDeg, cx, cy) {
    var t = tokens(dstr), i = 0, out = [], cmd = '', x = 0, y = 0, sx = 0, sy = 0;
    var th = (rotDeg || 0) * Math.PI / 180, ca = Math.cos(th), sa = Math.sin(th);
    cx = cx == null ? 12 : cx; cy = cy == null ? 12 : cy;
    function P(px, py) { var dx = px - cx, dy = py - cy; return n2(tx + s * (cx + dx * ca - dy * sa)) + ' ' + n2(ty + s * (cy + dx * sa + dy * ca)); }
    function num() { return parseFloat(t[i++]); }
    while (i < t.length) {
      if (/[A-Za-z]/.test(t[i])) cmd = t[i++];
      var rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
      if (C === 'Z') { out.push('Z'); x = sx; y = sy; continue; }
      if (i >= t.length || /[A-Za-z]/.test(t[i])) { if (C !== 'Z') i++; continue; }
      if (C === 'M') { var mx = num(), my = num(); if (rel) { mx += x; my += y; } x = sx = mx; y = sy = my; out.push('M' + P(x, y)); cmd = rel ? 'l' : 'L'; }
      else if (C === 'L') { var lx = num(), ly = num(); if (rel) { lx += x; ly += y; } x = lx; y = ly; out.push('L' + P(x, y)); }
      else if (C === 'H') { var hx = num(); x = rel ? x + hx : hx; out.push('L' + P(x, y)); }
      else if (C === 'V') { var vy = num(); y = rel ? y + vy : vy; out.push('L' + P(x, y)); }
      else if (C === 'C') { var c1 = [num(), num()], c2 = [num(), num()], e = [num(), num()]; if (rel) { c1[0] += x; c1[1] += y; c2[0] += x; c2[1] += y; e[0] += x; e[1] += y; } out.push('C' + P(c1[0], c1[1]) + ' ' + P(c2[0], c2[1]) + ' ' + P(e[0], e[1])); x = e[0]; y = e[1]; }
      else if (C === 'S' || C === 'Q') { var q1 = [num(), num()], qe = [num(), num()]; if (rel) { q1[0] += x; q1[1] += y; qe[0] += x; qe[1] += y; } out.push(C + P(q1[0], q1[1]) + ' ' + P(qe[0], qe[1])); x = qe[0]; y = qe[1]; }
      else if (C === 'T') { var tx2 = num(), ty2 = num(); if (rel) { tx2 += x; ty2 += y; } x = tx2; y = ty2; out.push('T' + P(x, y)); }
      else if (C === 'A') {
        var rx = num(), ry = num(), phi = num(), la = num(), sw = num(), ax = num(), ay = num();
        if (rel) { ax += x; ay += y; }
        out.push('A' + n2(rx * s) + ' ' + n2(ry * s) + ' ' + n2(phi + (rotDeg || 0)) + ' ' + (la ? 1 : 0) + ' ' + (sw ? 1 : 0) + ' ' + P(ax, ay));
        x = ax; y = ay;
      } else i++;
    }
    return out.join('');
  }
  function iconPath(name, x, y, size, rot) { var p = ICONS[name]; return p ? xform(p, x, y, size / 24, rot || 0) : ''; }

  /* ---------------------------------------------------------------------------------------------------------------
     Geometry: polygons and polylines clipped to a zone (Sutherland–Hodgman, Liang–Barsky)
     --------------------------------------------------------------------------------------------------------------- */
  function clipPoly(pts, b) {
    var edges = [
      function (p) { return p[0] >= b.x; }, function (p) { return p[0] <= b.x + b.w; },
      function (p) { return p[1] >= b.y; }, function (p) { return p[1] <= b.y + b.h; }];
    var cut = [
      function (a, c) { var t = (b.x - a[0]) / (c[0] - a[0]); return [b.x, a[1] + t * (c[1] - a[1])]; },
      function (a, c) { var t = (b.x + b.w - a[0]) / (c[0] - a[0]); return [b.x + b.w, a[1] + t * (c[1] - a[1])]; },
      function (a, c) { var t = (b.y - a[1]) / (c[1] - a[1]); return [a[0] + t * (c[0] - a[0]), b.y]; },
      function (a, c) { var t = (b.y + b.h - a[1]) / (c[1] - a[1]); return [a[0] + t * (c[0] - a[0]), b.y + b.h]; }];
    var out = pts;
    for (var e = 0; e < 4 && out.length; e++) {
      var inp = out, inside = edges[e];
      out = [];
      for (var i = 0; i < inp.length; i++) {
        var cur = inp[i], prev = inp[(i + inp.length - 1) % inp.length];
        if (inside(cur)) { if (!inside(prev)) out.push(cut[e](prev, cur)); out.push(cur); }
        else if (inside(prev)) out.push(cut[e](prev, cur));
      }
    }
    return out;
  }
  function clipSeg(a, c, b) {
    var t0 = 0, t1 = 1, dx = c[0] - a[0], dy = c[1] - a[1];
    var p = [-dx, dx, -dy, dy], q = [a[0] - b.x, b.x + b.w - a[0], a[1] - b.y, b.y + b.h - a[1]];
    for (var i = 0; i < 4; i++) {
      if (p[i] === 0) { if (q[i] < 0) return null; continue; }
      var r = q[i] / p[i];
      if (p[i] < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
    }
    return [[a[0] + t0 * dx, a[1] + t0 * dy], [a[0] + t1 * dx, a[1] + t1 * dy]];
  }
  function bbox(pts) { var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; pts.forEach(function (p) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }); return [x0, y0, x1, y1]; }
  function polyD(pts, close) { return pts.map(function (p, i) { return (i ? 'L' : 'M') + n2(p[0]) + ' ' + n2(p[1]); }).join('') + (close ? 'Z' : ''); }
  function fillPoly(ctx, pts, b, color, alpha) {
    var c = clipPoly(pts, b);
    if (c.length < 3) return;
    var o = { t: 'path', d: polyD(c, true), fill: color, stroke: null, sw: 0, box: bbox(c) };
    if (alpha != null && alpha < 1) o.alpha = alpha;
    ctx.op(o);
  }
  function strokeLine(ctx, pts, b, color, sw, alpha) {
    var runs = [], cur = null;
    for (var i = 1; i < pts.length; i++) {
      var s = clipSeg(pts[i - 1], pts[i], b);
      if (!s) { cur = null; continue; }
      if (cur && Math.abs(cur[cur.length - 1][0] - s[0][0]) < 0.01 && Math.abs(cur[cur.length - 1][1] - s[0][1]) < 0.01) cur.push(s[1]);
      else { cur = [s[0], s[1]]; runs.push(cur); }
    }
    runs.forEach(function (r) {
      var o = { t: 'path', d: polyD(r, false), fill: null, stroke: color, sw: sw || 0.6, box: bbox(r) };
      if (alpha != null && alpha < 1) o.alpha = alpha;
      ctx.op(o);
    });
  }
  function circlePts(cx, cy, r, n) { var o = []; n = n || 96; for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return o; }
  function arcPts(cx, cy, r, a0, a1, n) { var o = []; n = n || 64; for (var i = 0; i <= n; i++) { var a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return o; }

  /* colours: '@a' the accent, a palette key (band, bandInk, gilt, soft, rule…) or #RRGGBB; tint mixes toward the paper */
  function col(ctx, v, tint) {
    var c = ctx.col, out = !v || v === '@a' ? c.accent : v.charAt(0) === '#' ? v : (c[v] || c.accent);
    if (tint) out = R.mix(out, c.paper || '#FFFFFF', tint);
    return out;
  }
  /* a point in a zone: fractions of the zone (fx, fy), or absolute points from an edge (ax/ay; negative = from the far edge) */
  function at(ctx, it, b, fx, fy) {
    var x = it.ax != null ? (it.ax < 0 ? b.x + b.w + it.ax : b.x + it.ax) : b.x + (fx == null ? 0.5 : fx) * b.w;
    var y = it.ay != null ? (it.ay < 0 ? b.y + b.h + it.ay : b.y + it.ay) : b.y + (fy == null ? 0.5 : fy) * b.h;
    return [x, y];
  }
  function zone(it, b) {
    if (!it.area) return b;
    var a = it.area;
    return { x: b.x + a[0] * b.w, y: b.y + a[1] * b.h, w: (a[2] - a[0]) * b.w, h: (a[3] - a[1]) * b.h };
  }

  /* ---------------------------------------------------------------------------------------------------------------
     Art painters: fn(ctx, item, zone box, first page?)
     --------------------------------------------------------------------------------------------------------------- */
  var ART = {
    /* a filled disc (clipped to the zone) */
    disc: function (ctx, it, b) {
      var c = at(ctx, it, b, it.cx, it.cy);
      fillPoly(ctx, circlePts(c[0], c[1], it.r || 60, 120), zone(it, b), col(ctx, it.color, it.tint), it.alpha);
    },
    /* concentric rings */
    rings: function (ctx, it, b) {
      var c = at(ctx, it, b, it.cx, it.cy), z = zone(it, b);
      for (var k = 0; k < (it.n || 5); k++) strokeLine(ctx, circlePts(c[0], c[1], (it.r0 || 40) + k * (it.step || 14), 160).concat([circlePts(c[0], c[1], (it.r0 || 40) + k * (it.step || 14), 160)[0]]), z, col(ctx, it.color, it.tint), it.sw || 0.7, it.alpha);
    },
    /* sunburst rays from a point */
    rays: function (ctx, it, b) {
      var c = at(ctx, it, b, it.cx, it.cy), z = zone(it, b), n = it.n || 18, a0 = it.a0 == null ? 0 : it.a0, a1 = it.a1 == null ? 360 : it.a1, L = it.len || 200, w = (it.w || 3) / 2;
      for (var k = 0; k < n; k++) {
        var a = a0 + (a1 - a0) * (n === 1 ? 0.5 : k / (n - 1));
        var p1 = (a - w) * Math.PI / 180, p2 = (a + w) * Math.PI / 180, r0 = it.r0 || 0;
        fillPoly(ctx, [[c[0] + Math.cos(p1) * r0, c[1] + Math.sin(p1) * r0], [c[0] + Math.cos(p1) * L, c[1] + Math.sin(p1) * L], [c[0] + Math.cos(p2) * L, c[1] + Math.sin(p2) * L], [c[0] + Math.cos(p2) * r0, c[1] + Math.sin(p2) * r0]], z, col(ctx, it.color, it.tint), it.alpha);
      }
    },
    /* layered waves from the top or bottom edge of the zone */
    waves: function (ctx, it, b) {
      var z = zone(it, b), bottom = it.edge !== 'top';
      (it.layers || []).forEach(function (L) {
        var pts = [], step = 5, base = bottom ? z.y + z.h - L.d : z.y + L.d;
        for (var x = z.x - step; x <= z.x + z.w + step; x += step) {
          var yv = base + Math.sin((x - z.x) / (L.len || 180) * Math.PI * 2 + (L.ph || 0)) * (L.amp || 8) + Math.sin((x - z.x) / ((L.len || 180) * 0.47) * Math.PI * 2 + (L.ph || 0) * 1.7) * (L.amp || 8) * 0.28;
          pts.push([x, yv]);
        }
        if (bottom) { pts.push([z.x + z.w + step, z.y + z.h + 1]); pts.push([z.x - step, z.y + z.h + 1]); }
        else { pts.push([z.x + z.w + step, z.y - 1]); pts.push([z.x - step, z.y - 1]); }
        fillPoly(ctx, pts, z, col(ctx, L.color, L.tint), L.alpha);
      });
    },
    /* any polygon, in fractions of the zone */
    poly: function (ctx, it, b) {
      var z = zone(it, b);
      var pts = it.pts.map(function (p) { return [b.x + p[0] * b.w, b.y + p[1] * b.h]; });
      if (it.stroke) strokeLine(ctx, pts.concat([pts[0]]), z, col(ctx, it.color, it.tint), it.sw || 0.8, it.alpha);
      else fillPoly(ctx, pts, z, col(ctx, it.color, it.tint), it.alpha);
    },
    /* a straight hairline: fractions, or absolute ax1/ay1/ax2/ay2 */
    line: function (ctx, it, b) {
      var X = function (f, a) { return a != null ? (a < 0 ? b.x + b.w + a : b.x + a) : b.x + f * b.w; };
      var Y = function (f, a) { return a != null ? (a < 0 ? b.y + b.h + a : b.y + a) : b.y + f * b.h; };
      var p = [[X(it.x1, it.ax1), Y(it.y1, it.ay1)], [X(it.x2, it.ax2), Y(it.y2, it.ay2)]];
      strokeLine(ctx, p, { x: b.x - 0.01, y: b.y - 0.01, w: b.w + 0.02, h: b.h + 0.02 }, col(ctx, it.color, it.tint), it.sw || 0.6, it.alpha);
      if (it.double) { var o = it.double; strokeLine(ctx, [[p[0][0] + (it.dx || 0) * o, p[0][1] + (it.dy == null ? 1 : it.dy) * o], [p[1][0] + (it.dx || 0) * o, p[1][1] + (it.dy == null ? 1 : it.dy) * o]], { x: b.x - 0.01, y: b.y - 0.01, w: b.w + 0.02, h: b.h + 0.02 }, col(ctx, it.color, it.tint), (it.sw || 0.6) * 0.5, it.alpha); }
    },
    /* a vertical bar in the margin, all the way down the page */
    bar: function (ctx, it, b) {
      ctx.op({ t: 'rect', x: b.x + (it.x || 18), y: b.y + (it.top || 0), w: it.w || 4, h: b.h - (it.top || 0) - (it.bottom || 0), fill: col(ctx, it.color, it.tint), stroke: null, sw: 0, r: 0 });
    },
    /* a technical grid (blueprint) */
    grid: function (ctx, it, b) {
      var z = zone(it, b), st = it.step || 12, c = col(ctx, it.color, it.tint), k = 0, x, y;
      for (x = z.x + st; x < z.x + z.w; x += st) { k++; strokeLine(ctx, [[x, z.y], [x, z.y + z.h]], z, c, it.major && k % it.major === 0 ? (it.sw || 0.3) * 2.2 : it.sw || 0.3, it.alpha); }
      k = 0;
      for (y = z.y + st; y < z.y + z.h; y += st) { k++; strokeLine(ctx, [[z.x, y], [z.x + z.w, y]], z, c, it.major && k % it.major === 0 ? (it.sw || 0.3) * 2.2 : it.sw || 0.3, it.alpha); }
    },
    /* a dimension line with end ticks and a centre mark (architects) */
    dim: function (ctx, it, b) {
      var y = it.ay != null ? (it.ay < 0 ? b.y + b.h + it.ay : b.y + it.ay) : b.y + (it.y || 0.9) * b.h, x0 = b.x + (it.x0 == null ? 0.06 : it.x0) * b.w, x1 = b.x + (it.x1 == null ? 0.94 : it.x1) * b.w, c = col(ctx, it.color, it.tint), sw = it.sw || 0.6;
      strokeLine(ctx, [[x0, y], [x1, y]], b, c, sw, it.alpha);
      [x0, x1].forEach(function (x) { strokeLine(ctx, [[x, y - 5], [x, y + 5]], b, c, sw, it.alpha); strokeLine(ctx, [[x - 3, y + 3], [x + 3, y - 3]], b, c, sw, it.alpha); });
      for (var i = 1; i < 10; i++) { var xx = x0 + (x1 - x0) * i / 10; strokeLine(ctx, [[xx, y - (i === 5 ? 4 : 2)], [xx, y]], b, c, sw * 0.7, it.alpha); }
    },
    /* a dot matrix */
    dots: function (ctx, it, b) {
      var z = zone(it, b), st = it.step || 10, r = it.r || 1.2, c = col(ctx, it.color, it.tint);
      for (var y = z.y + st / 2; y < z.y + z.h; y += st) for (var x = z.x + st / 2; x < z.x + z.w; x += st) {
        if (x - r < z.x || x + r > z.x + z.w || y - r < z.y || y + r > z.y + z.h) continue;
        var o = { t: 'circle', cx: n2(x), cy: n2(y), r: r, fill: c, stroke: null, sw: 0 };
        if (it.alpha != null) o.alpha = it.alpha;
        ctx.op(o);
      }
    },
    /* halftone: dots that shrink away from a corner */
    halftone: function (ctx, it, b) {
      var z = zone(it, b), st = it.step || 9, rmax = it.rmax || st * 0.46, c = col(ctx, it.color, it.tint);
      var cx = /l$/.test(it.corner || 'tr') ? z.x : z.x + z.w, cy = /^t/.test(it.corner || 'tr') ? z.y : z.y + z.h, reach = it.reach || Math.max(z.w, z.h);
      for (var y = z.y + st / 2; y < z.y + z.h; y += st) for (var x = z.x + st / 2; x < z.x + z.w; x += st) {
        var dd = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) / reach, r = rmax * (1 - dd);
        if (r < 0.35 || x - r < z.x || x + r > z.x + z.w || y - r < z.y || y + r > z.y + z.h) continue;
        var o = { t: 'circle', cx: n2(x), cy: n2(y), r: n2(r), fill: c, stroke: null, sw: 0 };
        if (it.alpha != null) o.alpha = it.alpha;
        ctx.op(o);
      }
    },
    /* printer's marks: crop marks in the four corners and a registration target at the top */
    crop: function (ctx, it, b) {
      var c = col(ctx, it.color || 'muted'), W = b.w, H = b.h, o = it.off || 14, L = it.len || 14, sw = 0.5, z = { x: -1, y: -1, w: W + 2, h: H + 2 };
      [[o, o, 1, 1], [W - o, o, -1, 1], [o, H - o, 1, -1], [W - o, H - o, -1, -1]].forEach(function (p) {
        strokeLine(ctx, [[p[0] - p[2] * 4, p[1] + p[3] * 6], [p[0] - p[2] * 4, p[1] + p[3] * (6 + L)]], z, c, sw);
        strokeLine(ctx, [[p[0] + p[2] * 6, p[1] - p[3] * 4], [p[0] + p[2] * (6 + L), p[1] - p[3] * 4]], z, c, sw);
      });
      if (it.target !== false) {
        var tx = W / 2, ty = it.ty || 17, r = 5.5;
        strokeLine(ctx, circlePts(tx, ty, r, 48).concat([circlePts(tx, ty, r, 48)[0]]), z, c, sw);
        strokeLine(ctx, [[tx - r - 4, ty], [tx + r + 4, ty]], z, c, sw);
        strokeLine(ctx, [[tx, ty - r - 4], [tx, ty + r + 4]], z, c, sw);
        ctx.op({ t: 'circle', cx: tx, cy: ty, r: 2.2, fill: c, stroke: null, sw: 0 });
      }
    },
    /* a row of process-colour swatches (creative studios), in the bottom margin */
    swatches: function (ctx, it, b) {
      var list = it.colors || ['#00A3E0', '#E5007E', '#FFD400', '#1A1A1A'], s = it.s || 7, x = b.x + (it.ax != null ? it.ax : 48), y = b.y + b.h - (it.ay || 22);
      list.forEach(function (c, i) { ctx.op({ t: 'rect', x: x + i * (s + 3), y: y, w: s, h: s, fill: c, stroke: null, sw: 0, r: it.round ? s / 2 : 0 }); });
    },
    /* a Lucide icon as big line art (leaves, sparkles…) */
    icon: function (ctx, it, b) {
      var p = at(ctx, it, b, it.x, it.y), s = it.size || 80, dd = iconPath(it.name || 'leaf', p[0] - s / 2, p[1] - s / 2, s, it.rot || 0);
      if (!dd) return;
      var o = { t: 'path', d: dd, fill: null, stroke: col(ctx, it.color, it.tint), sw: it.sw || s / 24 * 0.9, box: [p[0] - s * 0.72, p[1] - s * 0.72, p[0] + s * 0.72, p[1] + s * 0.72] };
      if (it.alpha != null) o.alpha = it.alpha;
      ctx.op(o);
    },
    /* art-deco corners: stepped brackets, a fan of fine lines and a diamond, inside the page margins */
    deco: function (ctx, it, b) {
      var c = col(ctx, it.color || 'gilt'), W = b.w, H = b.h, i0 = it.inset || 16, L = it.len || 46, z = { x: -1, y: -1, w: W + 2, h: H + 2 };
      [[i0, i0, 1, 1], [W - i0, i0, -1, 1], [i0, H - i0, 1, -1], [W - i0, H - i0, -1, -1]].forEach(function (p) {
        var x = p[0], y = p[1], sx = p[2], sy = p[3];
        strokeLine(ctx, [[x, y + sy * L], [x, y], [x + sx * L, y]], z, c, 0.9);
        strokeLine(ctx, [[x + sx * 5, y + sy * (L - 12)], [x + sx * 5, y + sy * 5], [x + sx * (L - 12), y + sy * 5]], z, c, 0.4);
        strokeLine(ctx, [[x + sx * 10, y + sy * 22], [x + sx * 10, y + sy * 10], [x + sx * 22, y + sy * 10]], z, c, 0.4);
        for (var k = 0; k < 4; k++) { var a = (k + 0.5) / 4 * Math.PI / 2; strokeLine(ctx, [[x + sx * 10, y + sy * 10], [x + sx * (10 + Math.cos(a) * 12), y + sy * (10 + Math.sin(a) * 12)]], z, c, 0.3); }
        var dx = x + sx * (L + 6), dy = y;
        ctx.op({ t: 'diamond', cx: n2(dx), cy: n2(dy), r: 2.2, fill: c, box: [dx - 2.2, dy - 2.2, dx + 2.2, dy + 2.2] });
        ctx.op({ t: 'diamond', cx: n2(x), cy: n2(y + sy * (L + 6)), r: 2.2, fill: c, box: [x - 2.2, y + sy * (L + 6) - 2.2, x + 2.2, y + sy * (L + 6) + 2.2] });
      });
    },
    /* twelve-column ticks along the top and bottom margins and an accent square (Swiss grid) */
    ticks: function (ctx, it, b) {
      var c = col(ctx, it.color || 'rule'), x0 = ctx.x0, x1 = ctx.x1, n = it.n || 12, z = { x: -1, y: -1, w: b.w + 2, h: b.h + 2 };
      for (var k = 0; k <= n; k++) { var x = x0 + (x1 - x0) * k / n; strokeLine(ctx, [[x, 18], [x, k % 3 ? 22 : 26]], z, c, 0.5); strokeLine(ctx, [[x, b.h - 18], [x, b.h - (k % 3 ? 22 : 26)]], z, c, 0.5); }
      if (it.square !== false) ctx.op({ t: 'rect', x: x0, y: 30, w: 9, h: 9, fill: ctx.col.accent, stroke: null, sw: 0, r: 0 });
    },
    /* a photo, texture or gradient band prepared by prepare() (ctx.media[slot]); stretched to the zone */
    photo: function (ctx, it, b) {
      var m = ctx.media && ctx.media[it.slot || it.on];
      if (!m || !m.src) return;
      var h = it.h || b.h;
      ctx.op({ t: 'img', src: m.src, x: b.x, y: b.y, w: b.w, h: h, fit: 'fill', tone: m.tone, media: it.slot || it.on, box: [b.x, b.y, b.x + b.w, b.y + h] });
    }
  };

  /* ---------------------------------------------------------------------------------------------------------------
     Payment code stickers (the QR sticker system's rule: the code keeps its own white tile and quiet zone; the
     treatment only surrounds it): ring, corners, tab (a coloured tab with the title) and plate (a soft tinted plate).
     --------------------------------------------------------------------------------------------------------------- */
  function qrFrame(ctx, x, y, S, style, p) {
    var c = ctx.col, acc = c.accentText || c.accent;
    if (style === 'ring') {
      ctx.op({ t: 'rect', x: x - 4, y: y - 4, w: S + 8, h: S + 8, fill: null, stroke: acc, sw: 1.2, r: 8 });
    } else if (style === 'corners') {
      var L = 11, o = 4, z = { x: x - 10, y: y - 10, w: S + 20, h: S + 20 };
      [[x - o, y - o, 1, 1], [x + S + o, y - o, -1, 1], [x - o, y + S + o, 1, -1], [x + S + o, y + S + o, -1, -1]].forEach(function (q) {
        strokeLine(ctx, [[q[0], q[1] + q[3] * L], [q[0], q[1]], [q[0] + q[2] * L, q[1]]], z, acc, 1.5);
      });
    } else if (style === 'tab') {
      var th = 15, fill = c.accent, ink = c.accentInk || R.inkOn(fill);
      ctx.op({ t: 'rect', x: x - 4, y: y - 4, w: S + 8, h: S + 8 + th - 2, fill: fill, stroke: null, sw: 0, r: 7 });
      var label = String((p && p.title) || 'Scan to pay').toUpperCase();
      var size = 5.6, w = ctx.width(label, { f: 'bold', size: size, ls: 0.9 });
      if (w > S + 2) size = Math.max(4.6, size * (S + 2) / w);
      ctx.text(x + S / 2, y + S + 10.5, label, { f: 'bold', size: size, ls: 0.9, align: 'center', color: ink });
    } else if (style === 'plate') {
      ctx.op({ t: 'rect', x: x - 6, y: y - 6, w: S + 12, h: S + 12, fill: c.soft || R.mix(c.accent, '#FFFFFF', 0.9), stroke: null, sw: 0, r: 10 });
    }
  }

  /* ---------------------------------------------------------------------------------------------------------------
     Media: photos, textures and gradient bands → one JPEG per zone, contrast-safe for the text that sits on it.
     mode 'dark': mixed toward a dark tint until the brightest pixels stay under maxLum (white text ≥ 4.5:1);
     mode 'light': mixed toward a light tint until the darkest pixels stay over minLum (dark text ≥ 4.5:1);
     mode 'none': decorative strips with no text on them. tone = the worst-case colour, kept for the checks.
     --------------------------------------------------------------------------------------------------------------- */
  function root() { var r = ''; try { r = d.documentElement.getAttribute('data-root') || ''; } catch (e) { r = ''; } if (r && r.charAt(r.length - 1) !== '/') r += '/'; return r; }
  function lazy(path) { return LE.lazy ? Promise.resolve(LE.lazy(root() + path)) : Promise.reject(new Error('loader missing')); }
  var cache = {}, LIN = [];
  for (var li = 0; li < 256; li++) { var v0 = li / 255; LIN[li] = v0 <= 0.03928 ? v0 / 12.92 : Math.pow((v0 + 0.055) / 1.055, 2.4); }
  function lumOf(r, g, b) { return 0.2126 * LIN[r] + 0.7152 * LIN[g] + 0.0722 * LIN[b]; }
  function hexOf(r, g, b) { return '#' + [r, g, b].map(function (v) { return ('0' + Math.round(v).toString(16)).slice(-2); }).join('').toUpperCase(); }
  function rgbOf(h) { h = String(h || '#000000'); return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function loadImg(url) {
    return new Promise(function (ok, no) {
      var im = new Image();
      im.decoding = 'async';
      im.onload = function () { ok(im); };
      im.onerror = function () { no(new Error('image')); };
      im.src = url;
    });
  }
  function stockSource(ref) {
    return (LE.stockLocal ? Promise.resolve() : lazy('assets/js/le-stock-local.js')).then(function () {
      var S = LE.stockLocal;
      if (!S) throw new Error('stock');
      return S.load().then(function () {
        var p = S.parse(ref);
        if (!p) throw new Error('ref');
        var im = S.pick(p.cat, p.n);
        /* the 1400 px library file (≈ 170 dpi across a full-width band); it is re-encoded as one JPEG for the PDF. The
           manifest's optional full-size JPEG is used when the page says it is deployed (LE_STOCK_FULL), so a copy
           without those files never requests a missing one. */
        var urls = [];
        if (im.full && global.LE_STOCK_FULL) urls.push(root() + im.full);
        urls.push(im.url);
        var tryNext = function (i) { return loadImg(urls[i]).catch(function (e) { if (i + 1 < urls.length) return tryNext(i + 1); throw e; }); };
        return tryNext(0);
      });
    });
  }
  function gradSource(spec, fw, fh) {
    return (LE.grad && LE.grad.pixels ? Promise.resolve() : lazy('assets/js/le-gradients.js')).then(function () {
      var G = LE.grad, s = typeof spec === 'string' ? (G.preset(spec) || {}).spec : spec;
      if (!s) throw new Error('gradient');
      var w = Math.max(16, Math.round(fw)), h = Math.max(16, Math.round(fh));
      var px = G.pixels(s, w, h);
      var c = d.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px.buffer ? px.buffer : px), w, h), 0, 0);
      return c;
    });
  }
  /* stats on a sample of the pixels after mixing a fraction a of the tint in */
  function sampleOf(data) {
    var out = [], step = Math.max(4, Math.floor(data.length / 4 / 6000) * 4);
    for (var i = 0; i < data.length; i += step) out.push([data[i], data[i + 1], data[i + 2]]);
    return out;
  }
  function pct(sample, tint, a, q) {
    var ls = sample.map(function (p) { return lumOf(Math.round(p[0] * (1 - a) + tint[0] * a), Math.round(p[1] * (1 - a) + tint[1] * a), Math.round(p[2] * (1 - a) + tint[2] * a)); }).sort(function (x, y) { return x - y; });
    return ls[Math.min(ls.length - 1, Math.max(0, Math.floor(ls.length * q)))];
  }
  function finish(c, m) {
    var x = c.getContext('2d'), w = c.width, h = c.height, img = x.getImageData(0, 0, w, h), data = img.data, s = sampleOf(data);
    var mode = m.mode || 'dark', tint = rgbOf(m.tint || (mode === 'light' ? '#FFFFFF' : '#000000')), a = m.amount || 0;
    if (mode === 'dark') { var maxL = m.maxLum || 0.09; while (a < 1 && pct(s, tint, a, 0.9995) > maxL) a = Math.min(1, a + 0.03); }
    if (mode === 'light') { var minL = m.minLum || 0.6; while (a < 1 && pct(s, tint, a, 0.0005) < minL) a = Math.min(1, a + 0.03); }
    if (a > 0) {
      for (var i = 0; i < data.length; i += 4) { data[i] = data[i] * (1 - a) + tint[0] * a; data[i + 1] = data[i + 1] * (1 - a) + tint[1] * a; data[i + 2] = data[i + 2] * (1 - a) + tint[2] * a; }
      x.putImageData(img, 0, 0);
    }
    /* the worst case for the text on it: the brightest pixel (dark mode) or the darkest (light mode) */
    var best = null, bl = mode === 'light' ? 2 : -1;
    for (var k = 0; k < data.length; k += 16) { var L = lumOf(data[k], data[k + 1], data[k + 2]); if (mode === 'light' ? L < bl : L > bl) { bl = L; best = [data[k], data[k + 1], data[k + 2]]; } }
    var src = c.toDataURL('image/jpeg', m.q || 0.8);
    return { src: src, tone: best ? hexOf(best[0], best[1], best[2]) : null, mode: mode, mixed: Math.round(a * 100) / 100, px: [w, h], bytes: Math.round(src.length * 0.75) };
  }
  function cover(im, w, h, focus) {
    var c = d.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d'), iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
    var k = Math.max(w / iw, h / ih), sw = w / k, sh = h / k, fx = focus && focus[0] != null ? focus[0] : 0.5, fy = focus && focus[1] != null ? focus[1] : 0.5;
    x.imageSmoothingQuality = 'high';
    x.drawImage(im, (iw - sw) * fx, (ih - sh) * fy, sw, sh, 0, 0, w, h);
    return c;
  }
  /* zone sizes in points for a design on a paper size */
  function slotSize(des, doc, slot, m) {
    var pg = doc.paper === 'Letter' ? [612, 792] : [595.28, 841.89], mg = des.margin || 48;
    if (m.w && m.h) return [m.w, m.h];
    if (slot === 'side') return [des.sideW || 176, pg[1]];
    if (slot === 'page') return [pg[0], pg[1]];
    if (slot === 'strip') return [pg[0], m.h || 30];
    if (des.header === 'split') return [pg[0] * 0.46, m.h || 160];
    if (des.header === 'card') return [pg[0] - 2 * mg, m.h || 130];
    return [pg[0], des.bandH || 130];
  }
  function prepareOne(des, doc, m) {
    var slot = m.slot || 'band', sz = slotSize(des, doc, slot, m);
    var src = m.src, grad = m.grad;
    if (doc.media && /^stock:/.test(doc.media) && !m.fixed) { src = doc.media; grad = null; }
    var k = Math.min(m.k || 2.1, 1700 / Math.max(sz[0], sz[1])), w = Math.max(32, Math.round(sz[0] * k)), h = Math.max(16, Math.round(sz[1] * k));
    var key = [des.id, slot, src || '', typeof grad === 'string' ? grad : JSON.stringify(grad || ''), w, h, m.mode, m.tint, m.maxLum, m.minLum].join('|');
    if (cache[key]) return cache[key];
    var job = (grad ? gradSource(grad, w, h) : stockSource(src).then(function (im) { return cover(im, w, h, m.focus); }))
      .then(function (c) { return finish(c, m); })
      .catch(function () { delete cache[key]; return null; });
    cache[key] = job;
    return job;
  }
  function prepare(des, doc) {
    var list = des.media ? (Array.isArray(des.media) ? des.media : [des.media]) : [];
    if (!list.length || doc.media === 'none' || !d || !d.createElement) return Promise.resolve({});
    var out = {};
    return Promise.all(list.map(function (m) {
      if (m.slot === 'page' && doc.printSafe) return null;
      return prepareOne(des, doc, m).then(function (r) { if (r) out[m.slot || 'band'] = r; });
    })).then(function () { return out; });
  }

  /* ---------------------------------------------------------------------------------------------------------------
     The designs. Colours are chosen so body text passes 4.5:1 and labels at least 4.5:1 on the page; photos and
     gradients are darkened or lightened by prepare() for the text on them.
     --------------------------------------------------------------------------------------------------------------- */
  function F(display, dw, body, bw, strong, sw, label, lw) {
    return { display: [display, dw || 400], body: [body, bw || 400], bold: [strong || body, sw || 600], label: [label || strong || body, lw || sw || 600] };
  }
  var NEW = [
    /* ---- Luxury ---- */
    { id: 'marbre', name: 'Marbre', group: 'Luxury', premium: true, persona: ['boutique', 'jewellery', 'interiors', 'fashion'], fonts: F('Cormorant Garamond', 600, 'Jost', 400, 'Jost', 500, 'Jost', 500),
      c: { ink: '#1E1A15', muted: '#5C544A', faint: '#6E665B', accent: '#7E6129', rule: '#DED5C4', soft: '#F4EFE6', band: '#ECE7DF', bandInk: '#1E1A15', bandMuted: '#57492F', gilt: '#B89B5E', iconC: '#8A6D33', sideMuted: '#3E3830' },
      header: 'side', sideW: 184, table: 'rule', totals: 'double', title: { size: 36, ls: 3, caps: true }, label: { caps: true, ls: 1.6, size: 6.4 }, body: 8.5, icons: true, qr: 'ring',
      media: { slot: 'side', src: 'stock:texture-paper-marble#0', mode: 'light', tint: '#F6F2EA', minLum: 0.6 },
      art: [{ t: 'photo', on: 'side', all: true }, { t: 'line', on: 'side', all: true, x1: 1, y1: 0, x2: 1, y2: 1, ax1: -1.2, ax2: -1.2, color: 'gilt', sw: 1.4 }, { t: 'line', on: 'side', all: true, ax1: -5, ax2: -5, y1: 0, y2: 1, color: 'gilt', sw: 0.4 }] },
    { id: 'onyx', name: 'Onyx', group: 'Luxury', premium: true, persona: ['boutique', 'jewellery', 'hospitality', 'fashion'], fonts: F('Playfair Display', 500, 'Inter', 400, 'Inter', 600, 'Inter', 600),
      c: { ink: '#141414', muted: '#545454', faint: '#6B6B6B', accent: '#8A6A2C', rule: '#E2DDD3', soft: '#F5F1EA', band: '#121212', bandInk: '#F6EFE2', bandMuted: '#DCCFB4', gilt: '#C2A267', iconC: '#8A6A2C' },
      header: 'band', bandH: 150, table: 'rule', totals: 'box', boxFill: 'band', title: { size: 34, ls: 2, caps: false }, label: { caps: true, ls: 1.4, size: 6.4 }, body: 8.5, icons: true, qr: 'corners',
      media: { slot: 'band', src: 'stock:texture-paper-marble#1', mode: 'dark', tint: '#0C0B09', maxLum: 0.075 },
      art: [{ t: 'photo', on: 'band' }, { t: 'line', on: 'band', x1: 0, x2: 1, ay1: -3, ay2: -3, color: 'gilt', sw: 1.6 }, { t: 'line', on: 'band', x1: 0, x2: 1, ay1: -0.4, ay2: -0.4, color: 'gilt', sw: 0.5 }] },
    { id: 'velours', name: 'Velours', group: 'Luxury', premium: true, persona: ['hospitality', 'events', 'boutique', 'wedding'], fonts: F('Bodoni Moda', 500, 'Lato', 400, 'Lato', 700, 'Lato', 700),
      c: { ink: '#13251E', muted: '#4D5C55', faint: '#5F6E67', accent: '#1D5B45', rule: '#D9DFD9', soft: '#EEF3EF', band: '#0E2B21', bandInk: '#F5EFDF', bandMuted: '#DED3B2', gilt: '#BFA06A', iconC: '#1D5B45' },
      header: 'band', bandH: 146, table: 'open', totals: 'double', title: { size: 32, ls: 4, caps: true }, label: { caps: true, ls: 1.5, size: 6.4 }, body: 8.6, icons: true, qr: 'tab',
      media: { slot: 'band', src: 'stock:texture-paper-marble#11', mode: 'dark', tint: '#06140F', maxLum: 0.075 },
      art: [{ t: 'photo', on: 'band' }, { t: 'line', on: 'band', x1: 0, x2: 1, ay1: -1.2, ay2: -1.2, color: 'gilt', sw: 2.4 }] },
    { id: 'champagne', name: 'Champagne', group: 'Luxury', premium: true, persona: ['wedding', 'events', 'beauty', 'boutique'], fonts: F('Italiana', 400, 'Jost', 400, 'Jost', 500, 'Jost', 500),
      c: { ink: '#231C14', muted: '#5A4E40', faint: '#6B5F50', accent: '#7A5A26', rule: '#E6DCCB', soft: '#F6F0E5', band: '#EADCC2', bandInk: '#231C14', bandMuted: '#4E3E26', iconC: '#7A5A26' },
      header: 'card', radius: 0.01, table: 'soft', totals: 'stack', title: { size: 40, ls: 4, caps: true }, label: { caps: true, ls: 1.6, size: 6.4 }, body: 8.6, margin: 50, icons: true, qr: 'plate',
      media: { slot: 'band', grad: 'silk-champagne', mode: 'light', tint: '#FBF6EC', minLum: 0.52, h: 140 },
      art: [{ t: 'photo', on: 'band' }] },
    { id: 'gatsby', name: 'Gatsby', group: 'Luxury', premium: true, persona: ['hospitality', 'events', 'law', 'consulting'], fonts: F('Cinzel', 600, 'Montserrat', 400, 'Montserrat', 600, 'Montserrat', 600),
      c: { ink: '#14213D', muted: '#4A5470', faint: '#5E6880', accent: '#7D6229', rule: '#DCD4C0', soft: '#F3EEE2', paper: '#FCFAF4', gilt: '#B7974F', iconC: '#7D6229' },
      header: 'center', monogram: true, ornament: true, table: 'rule', totals: 'double', title: { size: 25, ls: 6, caps: true }, label: { caps: true, ls: 1.6, size: 6.2 }, body: 8.2, margin: 60, icons: true, qr: 'ring',
      art: [{ t: 'rays', on: 'page', cx: 0.5, cy: -0.05, n: 25, a0: 25, a1: 155, len: 260, r0: 70, w: 2.6, color: 'gilt', alpha: 0.085, area: [0, 0, 1, 0.32] }, { t: 'deco', on: 'page', all: true, color: 'gilt' }] },
    { id: 'gallery', name: 'Gallery', group: 'Luxury', premium: true, persona: ['creative', 'art', 'photography', 'interiors'], fonts: F('Syne', 700, 'Inter', 400, 'Inter', 600, 'Inter', 600),
      c: { ink: '#121214', muted: '#515158', faint: '#66666E', accent: '#3E3A8C', rule: '#E3E3E8', soft: '#F2F2F6', band: '#16141F', bandInk: '#FFFFFF', bandMuted: '#E2DFF2', iconC: '#3E3A8C', sideMuted: '#ECEAF4' },
      header: 'side', sideW: 188, table: 'rule', totals: 'box', boxFill: 'band', title: { size: 34, ls: -0.8, caps: false }, label: { caps: true, ls: 1.2, size: 6.2 }, body: 8.4, icons: true, qr: 'corners',
      media: { slot: 'side', src: 'stock:abstract-gradient#2', mode: 'dark', tint: '#0D0B16', maxLum: 0.075 },
      art: [{ t: 'photo', on: 'side', all: true }] },
    /* ---- Corporate ---- */
    { id: 'chartered', name: 'Chartered', group: 'Corporate', premium: true, persona: ['accountant', 'law', 'consulting', 'finance'], fonts: F('Libre Caslon Text', 700, 'Source Sans 3', 400, 'Source Sans 3', 600, 'Source Sans 3', 600),
      c: { ink: '#0E1B2C', muted: '#46546A', faint: '#5A677B', accent: '#1F3B63', rule: '#C9D1DC', soft: '#EEF2F7', iconC: '#1F3B63' },
      header: 'letter', doubleRule: true, table: 'grid', totals: 'grid', title: { size: 22, ls: 1.2, caps: true }, label: { caps: true, ls: 0.9, size: 6.6 }, body: 8.8, margin: 52, icons: true, qr: 'corners',
      art: [{ t: 'bar', on: 'page', all: true, x: 20, w: 4.5, color: '@a' }, { t: 'bar', on: 'page', all: true, x: 27, w: 1, color: '@a', tint: 0.45 }] },
    { id: 'atlas', name: 'Atlas', group: 'Corporate', premium: true, persona: ['consulting', 'saas', 'finance', 'logistics'], fonts: F('Inter', 700, 'Inter', 400, 'Inter', 600, 'Inter', 600),
      c: { ink: '#0B1631', muted: '#475269', faint: '#5B667C', accent: '#1F4FD1', rule: '#DFE5F0', soft: '#EEF2FB', band: '#0A1A45', bandInk: '#FFFFFF', bandMuted: '#D4DDF6', head: '#0A1A45', headInk: '#FFFFFF', iconC: '#1F4FD1' },
      header: 'band', bandH: 132, table: 'fill', totals: 'box', boxFill: 'accent', title: { size: 30, ls: -0.4, caps: false }, label: { caps: true, ls: 0.9, size: 6.4 }, body: 8.5, icons: true, qr: 'tab', radius: 4,
      media: { slot: 'band', grad: 'mesh-sapphire', mode: 'dark', tint: '#06102E', maxLum: 0.09 },
      art: [{ t: 'photo', on: 'band' }, { t: 'rings', on: 'band', cx: 0.86, cy: 1.15, r0: 70, step: 16, n: 7, color: 'bandInk', sw: 0.7, alpha: 0.14 }] },
    { id: 'orbit', name: 'Orbit', group: 'Corporate', premium: true, persona: ['saas', 'tech', 'startup', 'agency'], fonts: F('Plus Jakarta Sans', 800, 'Plus Jakarta Sans', 400, 'Plus Jakarta Sans', 600, 'Plus Jakarta Sans', 600),
      c: { ink: '#14112A', muted: '#4F4B66', faint: '#625E78', accent: '#5B2BD9', rule: '#E6E3F2', soft: '#F3F0FD', band: '#1F1147', bandInk: '#FFFFFF', bandMuted: '#E2DAFF', iconC: '#5B2BD9' },
      header: 'split', table: 'soft', totals: 'box', boxFill: 'accent', title: { size: 34, ls: -1, caps: false }, label: { caps: true, ls: 0.8, size: 6.4 }, body: 8.5, radius: 8, icons: true, qr: 'tab',
      media: { slot: 'band', grad: 'aurora-uv', mode: 'dark', tint: '#120A2E', maxLum: 0.085, h: 170 },
      art: [{ t: 'photo', on: 'band' }, { t: 'rings', on: 'band', cx: 0.0, cy: 1.0, r0: 30, step: 14, n: 6, color: 'bandInk', sw: 0.6, alpha: 0.16 }, { t: 'dots', on: 'page', area: [0.86, 0.0, 1.0, 0.036], step: 8, r: 1.1, color: '@a', tint: 0.55 }] },
    { id: 'capital', name: 'Capital', group: 'Corporate', premium: true, persona: ['finance', 'consulting', 'construction', 'logistics'], fonts: F('Manrope', 800, 'Manrope', 400, 'Manrope', 600, 'Manrope', 700),
      c: { ink: '#0C1F1E', muted: '#45605E', faint: '#566F6D', accent: '#0F6B62', rule: '#D6E3E1', soft: '#ECF4F3', band: '#0C2B29', bandInk: '#FFFFFF', bandMuted: '#BFD9D6', iconC: '#0F6B62' },
      header: 'title', meta: 'strip', table: 'rule', totals: 'box', boxFill: 'band', title: { size: 44, ls: -1.6, caps: false }, label: { caps: true, ls: 0.9, size: 6.4 }, body: 8.6, icons: true, qr: 'corners',
      art: [{ t: 'poly', on: 'page', pts: [[0, 0], [0.5, 0], [0.47, 0.03], [0, 0.03]], color: 'band' }, { t: 'poly', on: 'page', pts: [[0.505, 0], [1, 0], [1, 0.009], [0.497, 0.009]], color: '@a' }] },
    { id: 'harbour', name: 'Harbour', group: 'Corporate', premium: true, persona: ['logistics', 'travel', 'consulting', 'health'], fonts: F('Figtree', 700, 'Figtree', 400, 'Figtree', 600, 'Figtree', 600),
      c: { ink: '#0D2230', muted: '#456070', faint: '#557080', accent: '#0B6E8C', rule: '#D8E5EC', soft: '#EBF4F8', band: '#0B4A5E', bandInk: '#FFFFFF', bandMuted: '#CBE6EF', iconC: '#0B6E8C' },
      header: 'letter', footBand: true, meta: 'strip', table: 'zebra', totals: 'stack', accentTotal: true, title: { size: 30, ls: -0.6, caps: false }, label: { caps: true, ls: 0.9, size: 6.5 }, body: 8.7, icons: true, qr: 'ring',
      art: [{ t: 'waves', on: 'page', all: true, area: [0, 0.905, 1, 1], edge: 'bottom', layers: [{ d: 52, amp: 6, len: 260, ph: 0.4, color: '@a', tint: 0.82 }, { d: 42, amp: 7, len: 210, ph: 2.1, color: '@a', tint: 0.6 }, { d: 34, amp: 5, len: 300, ph: 4.2, color: 'band' }] }] },
    /* ---- Minimal ---- */
    { id: 'nordic', name: 'Nordic', group: 'Minimal', premium: true, persona: ['design', 'consulting', 'freelance', 'tech'], fonts: F('Inter Tight', 600, 'Inter Tight', 400, 'Inter Tight', 600, 'Inter Tight', 500),
      c: { ink: '#111315', muted: '#4E5358', faint: '#62676C', accent: '#2C5A73', rule: '#E3E6E8', soft: '#F2F4F5', iconC: '#62676C' },
      header: 'title', meta: 'strip', table: 'open', totals: 'stack', accentTotal: true, title: { size: 46, ls: -2, caps: false }, label: { caps: false, ls: 0, size: 7.3, color: 'faint' }, body: 8.8, margin: 56, icons: true, qr: 'plate',
      art: [{ t: 'disc', on: 'page', ax: -10, ay: 10, r: 170, color: '@a', tint: 0.955, area: [0.55, 0, 1, 0.2] }, { t: 'rings', on: 'page', ax: -10, ay: 10, r0: 120, step: 22, n: 3, color: '@a', tint: 0.8, sw: 0.5, area: [0.55, 0, 1, 0.2] }] },
    { id: 'kumo', name: 'Kumo', group: 'Minimal', premium: true, persona: ['design', 'food', 'wellness', 'craft'], fonts: F('Fraunces', 400, 'DM Sans', 400, 'DM Sans', 600, 'DM Sans', 600),
      c: { ink: '#1C1A18', muted: '#58534D', faint: '#6B655E', accent: '#A8361C', rule: '#E6E1DA', soft: '#F6F2EC', paper: '#FDFBF7', iconC: '#A8361C' },
      header: 'letter', noRule: true, table: 'open', totals: 'stack', title: { size: 30, ls: 0, caps: false }, label: { caps: true, ls: 1.4, size: 6.2 }, body: 8.8, margin: 60, icons: true, qr: 'plate',
      art: [{ t: 'disc', on: 'page', all: true, ax: 31, ay: 66, r: 8, color: '@a' }, { t: 'line', on: 'page', all: true, ax1: 31, ax2: 31, ay1: 86, ay2: -70, color: 'rule', sw: 0.6 }] },
    { id: 'linen', name: 'Linen', group: 'Minimal', premium: true, persona: ['craft', 'wellness', 'wedding', 'food'], fonts: F('Lora', 500, 'Work Sans', 400, 'Work Sans', 600, 'Work Sans', 500),
      c: { ink: '#2A241D', muted: '#5C5348', faint: '#6C6257', accent: '#6A4B33', rule: '#E2D8CA', soft: '#F3EDE3', iconC: '#6A4B33' },
      header: 'center', ornament: true, table: 'open', totals: 'double', title: { size: 28, ls: 3, caps: true }, label: { caps: true, ls: 1.4, size: 6.4 }, body: 8.7, margin: 56, icons: true, qr: 'ring',
      media: { slot: 'page', src: 'stock:texture-paper-marble#2', mode: 'light', tint: '#FFFFFF', minLum: 0.8, k: 1.25, q: 0.72 },
      art: [{ t: 'photo', on: 'page', all: true }] },
    { id: 'raster', name: 'Raster', group: 'Minimal', premium: true, persona: ['design', 'architecture', 'agency', 'tech'], fonts: F('Inter Tight', 700, 'Inter Tight', 400, 'Inter Tight', 600, 'Inter Tight', 600),
      c: { ink: '#0A0A0A', muted: '#4F4F4F', faint: '#616161', accent: '#C8281C', rule: '#DADADA', soft: '#F3F3F3' },
      header: 'title', meta: 'strip', table: 'rule', totals: 'stack', title: { size: 48, ls: -2, caps: false }, label: { caps: false, ls: 0, size: 7.4, color: 'faint' }, body: 8.8, qr: 'corners',
      art: [{ t: 'ticks', on: 'page', all: true, color: 'rule' }] },
    /* ---- Creative ---- */
    { id: 'blueprint', name: 'Blueprint', group: 'Creative', premium: true, persona: ['architecture', 'engineering', 'construction', 'interiors'], fonts: F('IBM Plex Sans', 600, 'IBM Plex Sans', 400, 'IBM Plex Sans', 600, 'IBM Plex Mono', 500),
      c: { ink: '#0F1E33', muted: '#465569', faint: '#59687C', accent: '#1D4E89', rule: '#D5DEE9', soft: '#EDF2F8', band: '#123563', bandInk: '#FFFFFF', bandMuted: '#D3E0F2', iconC: '#1D4E89' },
      header: 'band', bandH: 140, table: 'grid', totals: 'grid', title: { size: 28, ls: 1.5, caps: true }, label: { caps: true, ls: 1, size: 6.3 }, body: 8.4, icons: true, qr: 'corners',
      art: [{ t: 'grid', on: 'band', step: 11.5, major: 5, color: 'bandInk', sw: 0.35, alpha: 0.11 }, { t: 'dim', on: 'band', ay: -11, x0: 0.08, x1: 0.92, color: 'bandMuted', sw: 0.5, alpha: 0.75 }, { t: 'rings', on: 'band', cx: 0.97, cy: 0.06, r0: 26, step: 13, n: 3, color: 'bandInk', sw: 0.5, alpha: 0.18 }] },
    { id: 'proof', name: 'Proof', group: 'Creative', premium: true, persona: ['agency', 'print', 'design', 'creative'], fonts: F('Space Grotesk', 700, 'Space Grotesk', 400, 'Space Grotesk', 600, 'Space Grotesk', 600),
      c: { ink: '#121212', muted: '#4D4D4D', faint: '#606060', accent: '#C2361A', rule: '#DEDEDE', soft: '#F6F1EF', iconC: '#C2361A' },
      header: 'title', dot: true, meta: 'strip', table: 'rule', totals: 'box', boxFill: 'accent', title: { size: 46, ls: -1.8, caps: false }, label: { caps: true, ls: 0.9, size: 6.3 }, body: 8.6, margin: 52, icons: true, qr: 'corners',
      art: [{ t: 'crop', on: 'page', all: true, color: 'faint' }, { t: 'swatches', on: 'page', ax: 52, ay: 24, s: 6 }] },
    { id: 'terrazzo', name: 'Terrazzo', group: 'Creative', premium: true, persona: ['interiors', 'architecture', 'food', 'design'], fonts: F('Fraunces', 600, 'Karla', 400, 'Karla', 700, 'Karla', 700),
      c: { ink: '#24201C', muted: '#5C544C', faint: '#6C635A', accent: '#9A462B', rule: '#E6DDD3', soft: '#F6EFE8', iconC: '#9A462B' },
      header: 'letter', table: 'zebra', totals: 'box', boxFill: 'accent', title: { size: 34, ls: -0.6, caps: false }, label: { caps: true, ls: 1, size: 6.5 }, body: 8.8, radius: 6, icons: true, qr: 'plate',
      media: { slot: 'strip', src: 'stock:texture-paper-marble#8', mode: 'none', h: 30 },
      art: [{ t: 'photo', on: 'page', slot: 'strip', h: 30 }, { t: 'poly', on: 'page', pts: [[0, 0.0356], [1, 0.0356], [1, 0.0392], [0, 0.0392]], color: '@a' }] },
    { id: 'bloom', name: 'Bloom', group: 'Creative', premium: true, persona: ['wellness', 'florist', 'beauty', 'food', 'wedding'], fonts: F('Lora', 500, 'Work Sans', 400, 'Work Sans', 600, 'Work Sans', 500),
      c: { ink: '#22281D', muted: '#525C48', faint: '#636D58', accent: '#4E6A33', rule: '#E0E5D6', soft: '#F1F4EA', paper: '#FCFCF7', iconC: '#4E6A33' },
      header: 'center', ornament: true, table: 'soft', totals: 'stack', accentTotal: true, title: { size: 30, ls: 2, caps: false }, label: { caps: true, ls: 1.3, size: 6.4 }, body: 8.7, margin: 56, radius: 6, icons: true, qr: 'plate',
      art: [{ t: 'disc', on: 'page', ax: 8, ay: 6, r: 74, color: '@a', tint: 0.9, area: [0, 0, 0.3, 0.12] }, { t: 'icon', on: 'page', name: 'leaf', ax: 50, ay: 47, size: 64, rot: -20, color: '@a', tint: 0.45, sw: 1.2 }, { t: 'icon', on: 'page', name: 'leaf', ax: 30, ay: 84, size: 34, rot: 55, color: '@a', tint: 0.6, sw: 0.9 },
        { t: 'disc', on: 'page', ax: -8, ay: -8, r: 70, color: '#C9A15C', tint: 0.88, area: [0.75, 0.9, 1, 1] }, { t: 'icon', on: 'page', name: 'leaf', ax: -44, ay: -44, size: 54, rot: 160, color: '@a', tint: 0.5, sw: 1.1 }] },
    /* ---- Bold ---- */
    { id: 'halftone', name: 'Halftone', group: 'Bold', premium: true, persona: ['agency', 'events', 'music', 'retail'], fonts: F('Bricolage Grotesque', 800, 'Bricolage Grotesque', 400, 'Bricolage Grotesque', 600, 'Bricolage Grotesque', 700),
      c: { ink: '#16121A', muted: '#4F4A55', faint: '#625D68', accent: '#C8173F', rule: '#E8E2E6', soft: '#FCEFF2', iconC: '#C8173F' },
      header: 'title', bigNumber: true, table: 'rule', totals: 'band', title: { size: 54, ls: -2, caps: false }, label: { caps: true, ls: 0.8, size: 6.5 }, body: 8.8, icons: true, qr: 'tab',
      art: [{ t: 'halftone', on: 'page', area: [0.62, 0, 1, 0.052], corner: 'tr', step: 7, rmax: 3.1, color: '@a' }, { t: 'halftone', on: 'page', all: true, area: [0, 0.955, 0.4, 1], corner: 'bl', step: 7, rmax: 2.8, color: '@a', tint: 0.4 }] },
    { id: 'volt', name: 'Volt', group: 'Bold', premium: true, persona: ['fitness', 'tech', 'events', 'startup'], fonts: F('Archivo Black', 400, 'Archivo', 400, 'Archivo', 700, 'Archivo', 700),
      c: { ink: '#0B0B0B', muted: '#4A4A4A', faint: '#5E5E5E', accent: '#C6F135', accentInk: '#0B0B0B', rule: '#DCDCDC', soft: '#F2F7E1', band: '#0B0B0B', bandInk: '#FFFFFF', bandMuted: '#D6F57A', iconC: '#0B0B0B' },
      header: 'block', table: 'rule', totals: 'band', title: { size: 24, ls: 0.2, caps: true }, label: { caps: true, ls: 0.7, size: 6.5 }, body: 8.6, radius: 2, icons: true, qr: 'tab',
      art: [{ t: 'poly', on: 'page', pts: [[0, 0], [1, 0], [1, 0.012], [0, 0.012]], color: '@a' }, { t: 'poly', on: 'block', pts: [[0.72, 0], [1, 0], [1, 0.07], [0.69, 0.07]], color: '@a' }] },
    { id: 'riviera', name: 'Riviera', group: 'Bold', premium: true, persona: ['travel', 'hospitality', 'beauty', 'events'], fonts: F('Unbounded', 700, 'Manrope', 400, 'Manrope', 600, 'Manrope', 700),
      c: { ink: '#1A1420', muted: '#544B5A', faint: '#665D6C', accent: '#B4235A', rule: '#EEE3E8', soft: '#FCF0F4', band: '#3A1230', bandInk: '#FFFFFF', bandMuted: '#FFDCEB', iconC: '#B4235A' },
      header: 'band', bandH: 160, table: 'zebra', totals: 'box', boxFill: 'accent', title: { size: 30, ls: -0.8, caps: true }, label: { caps: true, ls: 0.9, size: 6.4 }, body: 8.6, radius: 6, icons: true, qr: 'tab',
      media: { slot: 'band', grad: 'liquid-horizon', mode: 'dark', tint: '#1E0818', maxLum: 0.09 },
      art: [{ t: 'photo', on: 'band' }] },
    { id: 'marquee', name: 'Marquee', group: 'Bold', premium: true, persona: ['events', 'music', 'food', 'retail'], fonts: F('Bebas Neue', 400, 'Inter', 400, 'Inter', 700, 'Inter', 700),
      c: { ink: '#121212', muted: '#4D4D4D', faint: '#616161', accent: '#C43A12', rule: '#E2E2E2', soft: '#FDF0EB', band: '#121212', bandInk: '#FFFFFF', bandMuted: '#FFD7C8', iconC: '#B83A13' },
      header: 'split', table: 'fill', totals: 'box', boxFill: 'accent', title: { size: 64, ls: 1, caps: true }, label: { caps: true, ls: 0.9, size: 6.4 }, body: 8.6, icons: true, qr: 'corners',
      art: [{ t: 'halftone', on: 'band', area: [0.55, 0.5, 1, 1], corner: 'br', step: 8, rmax: 3.4, color: '@a' }, { t: 'poly', on: 'page', pts: [[0.46, 0], [1, 0], [1, 0.008], [0.46, 0.008]], color: '@a' }] },
    { id: 'tide', name: 'Tide', group: 'Bold', premium: true, persona: ['travel', 'wellness', 'health', 'logistics'], fonts: F('Sora', 700, 'Sora', 400, 'Sora', 600, 'Sora', 600),
      c: { ink: '#0D1E26', muted: '#455A64', faint: '#576B75', accent: '#0A6E82', rule: '#DCE8EC', soft: '#EBF5F7', band: '#0A3A48', bandInk: '#FFFFFF', bandMuted: '#C9E8EF', iconC: '#0A6E82' },
      header: 'band', bandH: 150, table: 'soft', totals: 'box', boxFill: 'accent', title: { size: 30, ls: -0.8, caps: false }, label: { caps: true, ls: 0.9, size: 6.3 }, body: 8.5, radius: 6, icons: true, qr: 'ring',
      art: [{ t: 'waves', on: 'band', edge: 'bottom', area: [0.45, 0, 1, 1], layers: [{ d: 70, amp: 9, len: 220, ph: 1, color: 'band', tint: 0.12 }, { d: 48, amp: 8, len: 170, ph: 2.6, color: 'band', tint: 0.2 }] }] }
  ];

  /* Upgrades for the best of the original designs: icons, a payment-code treatment and a touch of art. */
  var UPGRADES = [
    { id: 'aurum', icons: true, qr: 'ring', c: Object.assign({}, R.design('aurum').c, { accent: '#86682E', iconC: '#86682E', faint: '#6F675B' }) },
    { id: 'sovereign', icons: true, qr: 'corners', c: Object.assign({}, R.design('sovereign').c, { accent: '#86693A' }), art: [{ t: 'rings', on: 'band', cx: 1.02, cy: -0.1, r0: 40, step: 15, n: 6, color: 'bandMuted', sw: 0.6, alpha: 0.35 }] },
    { id: 'noir', icons: true, qr: 'corners', art: [{ t: 'line', on: 'band', x1: 0, x2: 1, ay1: -2.5, ay2: -2.5, color: 'accent', sw: 1.4 }] },
    { id: 'meridian', icons: true, qr: 'tab', art: [{ t: 'rings', on: 'band', cx: 0.95, cy: 1.2, r0: 50, step: 14, n: 6, color: 'bandInk', sw: 0.6, alpha: 0.16 }] },
    { id: 'studio', icons: true, qr: 'tab', art: [{ t: 'dots', on: 'page', area: [0, 0, 0.3, 0.05], step: 8, r: 1.1, color: '@a', tint: 0.6 }] },
    { id: 'horizon', icons: true, qr: 'tab', c: Object.assign({}, R.design('horizon').c, { accent: '#B23E22', band: '#B23E22', bandMuted: '#FFE6DE' }), art: [{ t: 'rings', on: 'band', cx: 0.6, cy: 1.3, r0: 60, step: 12, n: 5, color: 'bandInk', sw: 0.6, alpha: 0.18 }] },
    { id: 'botanica', icons: true, qr: 'plate' },
    { id: 'lumiere', icons: true, qr: 'plate' }
  ];

  /* What a kind of business tends to choose first (the wizard's design step and the gallery's "For you"). */
  var PERSONA = {
    agency: ['proof', 'orbit', 'halftone', 'nordic'], saas: ['orbit', 'atlas', 'nordic', 'studio'], tech: ['orbit', 'atlas', 'raster', 'volt'],
    accountant: ['chartered', 'capital', 'meridian', 'ledger'], finance: ['chartered', 'capital', 'atlas', 'pinnacle'], law: ['chartered', 'gatsby', 'heritage', 'sovereign'],
    consulting: ['atlas', 'chartered', 'nordic', 'capital'], architecture: ['blueprint', 'raster', 'terrazzo', 'nordic'], construction: ['blueprint', 'capital', 'harbour', 'keystone'],
    boutique: ['marbre', 'onyx', 'champagne', 'aurum'], fashion: ['onyx', 'marbre', 'maison', 'gallery'], jewellery: ['onyx', 'marbre', 'gatsby', 'aurum'],
    hospitality: ['velours', 'gatsby', 'riviera', 'onyx'], events: ['velours', 'marquee', 'champagne', 'halftone'], wedding: ['champagne', 'bloom', 'linen', 'velours'],
    design: ['nordic', 'kumo', 'raster', 'proof'], creative: ['proof', 'gallery', 'halftone', 'terrazzo'], freelance: ['nordic', 'kumo', 'proof', 'studio'],
    retail: ['marquee', 'volt', 'halftone', 'tide'], food: ['kumo', 'terrazzo', 'bloom', 'linen'], wellness: ['bloom', 'linen', 'tide', 'kumo'],
    travel: ['riviera', 'tide', 'harbour', 'atlas'], logistics: ['harbour', 'capital', 'atlas', 'tide'], health: ['tide', 'harbour', 'nordic', 'bloom'],
    default: ['marbre', 'atlas', 'nordic', 'proof', 'chartered', 'onyx', 'tide', 'bloom']
  };
  function suggest(kind) {
    var k = String(kind || '').toLowerCase(), list = null;
    Object.keys(PERSONA).forEach(function (p) { if (!list && k && (k === p || k.indexOf(p) >= 0)) list = PERSONA[p]; });
    var out = (list || []).concat(PERSONA.default);
    return out.filter(function (x, i) { return out.indexOf(x) === i && R.design(x).id === x; }).slice(0, 8);
  }

  R.addDesigns(NEW);
  R.addDesigns(UPGRADES);

  LE.docsDesigns = {
    version: 1, ICONS: ICONS, iconPath: iconPath, xform: xform, art: ART, qrFrame: qrFrame, prepare: prepare, suggest: suggest,
    ids: NEW.map(function (x) { return x.id; }), upgraded: UPGRADES.map(function (x) { return x.id; }), _cache: cache, clipPoly: clipPoly
  };
})(typeof window !== 'undefined' ? window : globalThis);

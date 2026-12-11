/* JustEdit: PDF to Word (.docx), Excel (.xlsx) and PowerPoint (.pptx), on this device (docs/LOADING.md, "to-office").
   Part 1 is LE.pdfToOffice. It reads every page with pdf.js: the text with its font, size, colour, render mode and links
   (text content matched to the operator list), ruled lines and filled boxes, and the pictures with where they are drawn.
   It then rebuilds the layout: rows and fragments, side-by-side text columns, paragraphs (baseline gaps, indents, short
   last lines), headings (by size and weight, across the whole file), bullet and numbered lists, ruled tables (with merged
   cells, borders and shading) and borderless tables (LE.pdfDocs, the D18 table finder), and writes real Office Open XML
   with the vendored JSZip. The options (contract C4 in docs/superpowers/plans/2026-11-23-paddle-ocr-editable-office.md) pick the
   Word layout (editable, exact frames, pictures), fonts, header and footer parts, PowerPoint slides (editable, fully editable with
   real tables, bullets and shapes, picture with selectable text, pictures), slide sizes and notes, and Excel sheets, styles, filters,
   number style, CSV and form fields. detect() lists the tables for a preview; convertMany() makes one ZIP. Part 2 is the PDF Studio panel "Word, Excel & PowerPoint" (PS.panels['export-office']).
   Best effort by nature: a PDF stores glyph positions, not paragraphs. Nothing leaves the device; pdf.js is always opened
   with isEvalSupported: false. */
(function (global) {
  'use strict';

  var LE = global.LE = global.LE || {};
  var d = global.document;

  function asset(path) {
    var root = '';
    try { root = d.documentElement.getAttribute('data-root') || ''; } catch (e) { root = ''; }
    if (root && root.charAt(root.length - 1) !== '/') root += '/';
    return root + path;
  }
  function lazy(path) { return LE.lazy ? Promise.resolve(LE.lazy(asset(path))) : Promise.reject(new Error('loader missing')); }
  function u8(b) { return b instanceof Uint8Array ? b : new Uint8Array(b); }
  function pdfjs() {
    if (global.pdfjsLib && global.pdfjsLib.getDocument) return Promise.resolve(global.pdfjsLib);
    if (LE.pdf && LE.pdf.ready) return LE.pdf.ready().then(function () { return global.pdfjsLib; });
    return lazy('assets/vendor/pdf.min.js').then(function () {
      global.pdfjsLib.GlobalWorkerOptions.workerSrc = asset('assets/vendor/pdf.worker.min.js');
      return global.pdfjsLib;
    });
  }
  function zipLib() { return global.JSZip ? Promise.resolve(global.JSZip) : lazy('assets/vendor/jszip.min.js').then(function () { return global.JSZip; }); }
  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }
  function cancelErr() { var e = new Error('Cancelled'); e.cancelled = true; return e; }
  function median(a) { var s = a.filter(function (x) { return x > 0 && isFinite(x); }).sort(function (x, y) { return x - y; }); return s.length ? s[Math.floor(s.length / 2)] : 0; }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function mul(a, b) {
    return [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
      a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  }
  function ap(m, x, y) { return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
  var ID = [1, 0, 0, 1, 0, 0];

  /* XML text: escaped, with characters XML 1.0 does not allow (and lone surrogates) removed */
  function xe(s) {
    return String(s == null ? '' : s)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
      .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/g, '').replace(/(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '$1')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  /* symbol-font bullets live in the private use area: show them as a plain bullet */
  function cleanText(s) { return String(s).replace(/[]/g, '•').replace(/[-]/g, ''); }

  /* ---------- fonts ---------- */
  var STD = {
    helvetica: 'Arial', arial: 'Arial', arialmt: 'Arial', helveticaneue: 'Helvetica Neue', times: 'Times New Roman', timesroman: 'Times New Roman',
    timesnewroman: 'Times New Roman', timesnewromanps: 'Times New Roman', courier: 'Courier New', couriernew: 'Courier New', couriernewps: 'Courier New',
    symbol: 'Symbol', zapfdingbats: 'Wingdings', symbolmt: 'Symbol', arialunicodems: 'Arial Unicode MS', liberationsans: 'Arial', liberationserif: 'Times New Roman',
    liberationmono: 'Courier New', dejavusans: 'DejaVu Sans', nimbussans: 'Arial', nimbusroman: 'Times New Roman', nimbusmono: 'Courier New'
  };
  function cleanFamily(raw, f) {
    var n = String(raw || '').replace(/^[A-Z]{6}\+/, '');
    var base = n.split(/[-,_]/)[0].replace(/(PSMT|PS|MT)$/, '');
    base = base.replace(/(BoldItalic|BoldOblique|Bold|Italic|Oblique|Regular|Roman|Book|Black|Heavy|Semibold|SemiBold|Demi|Medium|Light)+$/, '') || base;
    var key = base.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (STD[key]) return STD[key];
    if (/glyphless/i.test(n) || !/[a-z]{3}/i.test(base) || /^(F|T|TT|C|R|G|Font)\d+$/i.test(base) || /^g_d\d/.test(base)) {
      return f && f.isMonospace ? 'Courier New' : f && f.isSerifFont ? 'Times New Roman' : null;
    }
    return base.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').replace(/\s+/g, ' ').trim().slice(0, 31) || null;
  }
  function fontInfo(page, id, cache) {
    if (!id) return { family: null, bold: false, italic: false, fm: [0.001, 0, 0, 0.001, 0, 0] };
    if (cache[id]) return cache[id];
    var f = null;
    try { if (page.commonObjs.has(id)) f = page.commonObjs.get(id); } catch (e) { f = null; }
    var raw = (f && f.name) || '';
    var info = {
      raw: raw,
      family: cleanFamily(raw, f || {}),
      bold: !!(f && (f.bold || f.black)) || /bold|black|heavy|semibold|demi/i.test(raw),
      italic: !!(f && f.italic) || /italic|oblique/i.test(raw),
      fm: (f && f.fontMatrix && f.fontMatrix.length === 6) ? f.fontMatrix : [0.001, 0, 0, 0.001, 0, 0],
      mono: !!(f && f.isMonospace),
      serif: !!(f && f.isSerifFont)
    };
    cache[id] = info;
    return info;
  }

  function hexOf(a) {
    if (!a || !a.length) return '000000';
    if (typeof a[0] === 'string') return String(a[0]).replace('#', '').slice(0, 6).toUpperCase();
    return [a[0], a[1], a[2]].map(function (v) { return ('0' + clamp(Math.round(+v || 0), 0, 255).toString(16)).slice(-2); }).join('').toUpperCase();
  }

  /* =====================================================================
     1. Reading a page: text runs from the operator list, text items, lines, fills, pictures, links
     ===================================================================== */

  function objGet(page, id) {
    var store = /^g_/.test(id) ? page.commonObjs : page.objs;
    return new Promise(function (res) {
      var done = false;
      var t = setTimeout(function () { if (!done) { done = true; res(null); } }, 30000);   /* a busy computer needs time; giving up leaves the picture out */
      try {
        store.get(id, function (o) { if (!done) { done = true; clearTimeout(t); res(o); } });
      } catch (e) { if (!done) { done = true; clearTimeout(t); res(null); } }
    });
  }

  function walkOps(lib, page, opl, vt, fcache) {
    var O = lib.OPS;
    var st = { ctm: vt.slice(), fill: '000000', stroke: '000000', lw: 1, tm: ID.slice(), tlm: ID.slice(), font: null, fsize: 0, leading: 0, cs: 0, ws: 0, hs: 1, rise: 0, mode: 0 };
    var stack = [];
    var runs = [], hl = [], vl = [], fills = [], images = [], vecBoxes = [];
    var pending = null;
    function copy(s) { return { ctm: s.ctm.slice(), fill: s.fill, stroke: s.stroke, lw: s.lw, tm: s.tm.slice(), tlm: s.tlm.slice(), font: s.font, fsize: s.fsize, leading: s.leading, cs: s.cs, ws: s.ws, hs: s.hs, rise: s.rise, mode: s.mode }; }
    function moveText(x, y) { st.tlm = mul(st.tlm, [1, 0, 0, 1, x, y]); st.tm = st.tlm.slice(); }
    function show(glyphs) {
      if (!glyphs || !glyphs.length) return;
      var fi = fontInfo(page, st.font, fcache);
      var fm0 = fi.fm[0] || 0.001;
      var trm = mul(st.ctm, mul(st.tm, [st.fsize * st.hs, 0, 0, st.fsize, 0, st.rise]));
      var adv = 0, text = '', chars = 0;
      for (var i = 0; i < glyphs.length; i++) {
        var g = glyphs[i];
        if (typeof g === 'number') { adv += -g * st.fsize / 1000; continue; }
        if (!g) continue;
        adv += (g.width || 0) * st.fsize * fm0 + st.cs + (g.isSpace ? st.ws : 0);
        if (g.unicode) { text += g.unicode; chars++; }
      }
      adv *= st.hs;
      var end = ap(mul(st.ctm, st.tm), adv, st.rise);
      st.tm = mul(st.tm, [1, 0, 0, 1, adv, 0]);
      var size = Math.hypot(trm[2], trm[3]);
      var rot = Math.abs(trm[1]) > 0.02 * Math.abs(trm[0]) + 0.01;
      var mode = st.mode & 3;
      /* character spacing (Tc) in page points, for Word's expanded or condensed text */
      var sp = st.fsize ? st.cs * st.hs * size / Math.abs(st.fsize) : 0;
      runs.push({ x0: Math.min(trm[4], end[0]), x1: Math.max(trm[4], end[0]), y: trm[5], size: size, font: st.font, color: mode === 1 ? st.stroke : st.fill, mode: mode, chars: chars, text: text, rot: rot, sp: Math.abs(sp) >= 0.05 ? Math.round(sp * 100) / 100 : 0 });
    }
    function pathFrom(ops, co) {
      var m = st.ctm, k = 0, cur = null, start = null, segs = [], rects = [], curves = false;
      var bb = [Infinity, Infinity, -Infinity, -Infinity];
      function grow(p) { if (p[0] < bb[0]) bb[0] = p[0]; if (p[1] < bb[1]) bb[1] = p[1]; if (p[0] > bb[2]) bb[2] = p[0]; if (p[1] > bb[3]) bb[3] = p[1]; }
      var axis = Math.abs(m[1]) < 1e-6 && Math.abs(m[2]) < 1e-6 || Math.abs(m[0]) < 1e-6 && Math.abs(m[3]) < 1e-6;
      /* a closed four-corner outline with straight sides (how many writers draw boxes) counts as a rectangle */
      var sub = [], subSeg = 0, subCurve = false;
      function endSub() {
        var pts = sub.filter(function (p, i) { return !i || Math.abs(p[0] - sub[i - 1][0]) > 0.01 || Math.abs(p[1] - sub[i - 1][1]) > 0.01; });
        if (pts.length === 5 && Math.abs(pts[4][0] - pts[0][0]) < 0.01 && Math.abs(pts[4][1] - pts[0][1]) < 0.01) pts.pop();
        if (!subCurve && pts.length === 4) {
          var ok = true;
          for (var q = 0; q < 4; q++) { var a = pts[q], b = pts[(q + 1) % 4]; if (!(Math.abs(a[0] - b[0]) < 0.5 || Math.abs(a[1] - b[1]) < 0.5)) ok = false; }
          if (ok) {
            var xs0 = pts.map(function (p) { return p[0]; }), ys0 = pts.map(function (p) { return p[1]; });
            segs.splice(subSeg);
            rects.push({ x0: Math.min.apply(null, xs0), y0: Math.min.apply(null, ys0), x1: Math.max.apply(null, xs0), y1: Math.max.apply(null, ys0) });
          }
        }
        sub = []; subSeg = segs.length; subCurve = false;
      }
      for (var i = 0; i < ops.length; i++) {
        var op = ops[i] | 0;
        if (op === O.moveTo || op === O.rectangle) endSub();
        if (op === O.lineTo && !sub.length && cur) sub.push(cur);
        if (op === O.rectangle) {
          var x = co[k++], y = co[k++], w = co[k++], h = co[k++];
          var p1 = ap(m, x, y), p2 = ap(m, x + w, y), p3 = ap(m, x + w, y + h), p4 = ap(m, x, y + h);
          [p1, p2, p3, p4].forEach(grow);
          if (axis) rects.push({ x0: Math.min(p1[0], p3[0]), y0: Math.min(p1[1], p3[1]), x1: Math.max(p1[0], p3[0]), y1: Math.max(p1[1], p3[1]) });
          else { segs.push([p1, p2], [p2, p3], [p3, p4], [p4, p1]); }
          cur = start = p1;
        } else if (op === O.moveTo) { cur = start = ap(m, co[k], co[k + 1]); k += 2; grow(cur); sub = [cur]; subSeg = segs.length; }
        else if (op === O.lineTo) { var p = ap(m, co[k], co[k + 1]); k += 2; if (cur) segs.push([cur, p]); cur = p; grow(p); sub.push(p); }
        else if (op === O.curveTo) { k += 6; cur = ap(m, co[k - 2], co[k - 1]); grow(cur); curves = true; subCurve = true; }
        else if (op === O.curveTo2 || op === O.curveTo3) { k += 4; cur = ap(m, co[k - 2], co[k - 1]); grow(cur); curves = true; subCurve = true; }
        else if (op === O.closePath) { if (cur && start) { segs.push([cur, start]); sub.push(start); } cur = start; }
      }
      endSub();
      var sc = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1;
      return { segs: segs, rects: rects, bb: bb, curves: curves, sc: sc };
    }
    function addLine(list, p, s, e, w, c) { if (e - s > 2) list.push({ p: p, s: s, e: e, w: w, c: c }); }
    function paint(stroke, fill) {
      var P = pending;
      pending = null;
      if (!P) return;
      var axisOnly = !P.curves && P.segs.every(function (sg) { return Math.abs(sg[0][0] - sg[1][0]) < 1 || Math.abs(sg[0][1] - sg[1][1]) < 1; });
      if (isFinite(P.bb[0])) vecBoxes.push({ x0: P.bb[0], y0: P.bb[1], x1: P.bb[2], y1: P.bb[3], rect: !P.curves && !P.segs.length && P.rects.length > 0, fill: fill ? st.fill : null, stroke: !!stroke, curves: P.curves, axis: axisOnly });
      if (stroke) {
        var lw = Math.max(0.3, (st.lw || 0) * P.sc);
        P.segs.forEach(function (sg) {
          var a = sg[0], b = sg[1];
          if (Math.abs(a[1] - b[1]) < 1 && Math.abs(a[0] - b[0]) > 2) addLine(hl, (a[1] + b[1]) / 2, Math.min(a[0], b[0]), Math.max(a[0], b[0]), lw, st.stroke);
          else if (Math.abs(a[0] - b[0]) < 1 && Math.abs(a[1] - b[1]) > 2) addLine(vl, (a[0] + b[0]) / 2, Math.min(a[1], b[1]), Math.max(a[1], b[1]), lw, st.stroke);
        });
        P.rects.forEach(function (r) {
          addLine(hl, r.y0, r.x0, r.x1, lw, st.stroke); addLine(hl, r.y1, r.x0, r.x1, lw, st.stroke);
          addLine(vl, r.x0, r.y0, r.y1, lw, st.stroke); addLine(vl, r.x1, r.y0, r.y1, lw, st.stroke);
        });
      }
      if (fill && st.fill !== 'pattern') {
        P.rects.forEach(function (r) {
          var w = r.x1 - r.x0, h = r.y1 - r.y0;
          if (h <= 2.5 && w > 3) addLine(hl, (r.y0 + r.y1) / 2, r.x0, r.x1, Math.max(0.3, h), st.fill);
          else if (w <= 2.5 && h > 3) addLine(vl, (r.x0 + r.x1) / 2, r.y0, r.y1, Math.max(0.3, w), st.fill);
          else if (w > 2.5 && h > 2.5) fills.push({ x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1, c: st.fill });
        });
      }
    }
    function unitBox(m) {
      var ps = [ap(m, 0, 0), ap(m, 1, 0), ap(m, 0, 1), ap(m, 1, 1)];
      return { x0: Math.min.apply(null, ps.map(function (p) { return p[0]; })), y0: Math.min.apply(null, ps.map(function (p) { return p[1]; })),
        x1: Math.max.apply(null, ps.map(function (p) { return p[0]; })), y1: Math.max.apply(null, ps.map(function (p) { return p[1]; })) };
    }
    var fn = opl.fnArray, args = opl.argsArray;
    for (var i = 0; i < fn.length; i++) {
      var f = fn[i], a = args[i] || [];
      switch (f) {
        case O.save: stack.push(copy(st)); break;
        case O.restore: if (stack.length) st = stack.pop(); break;
        case O.transform: st.ctm = mul(st.ctm, a); break;
        case O.paintFormXObjectBegin: stack.push(copy(st)); if (a[0] && a[0].length === 6) st.ctm = mul(st.ctm, a[0]); break;
        case O.paintFormXObjectEnd: if (stack.length) st = stack.pop(); break;
        case O.setFillRGBColor: st.fill = hexOf(a); break;
        case O.setStrokeRGBColor: st.stroke = hexOf(a); break;
        case O.setFillColorN: if (a && a[0] === 'Shading' || typeof a[0] === 'string' && !/^#/.test(a[0])) st.fill = 'pattern'; else if (a && a.length >= 3) st.fill = hexOf(a); break;
        case O.setLineWidth: st.lw = a[0]; break;
        case O.beginText: st.tm = ID.slice(); st.tlm = ID.slice(); break;
        case O.setFont: st.font = a[0]; st.fsize = a[1]; break;
        case O.setTextMatrix: st.tm = a.slice(0, 6); st.tlm = a.slice(0, 6); break;
        case O.moveText: moveText(a[0], a[1]); break;
        case O.setLeadingMoveText: st.leading = -a[1]; moveText(a[0], a[1]); break;
        case O.setLeading: st.leading = a[0]; break;
        case O.nextLine: moveText(0, -st.leading); break;
        case O.setCharSpacing: st.cs = a[0]; break;
        case O.setWordSpacing: st.ws = a[0]; break;
        case O.setHScale: st.hs = (a[0] || 100) / 100; break;
        case O.setTextRise: st.rise = a[0]; break;
        case O.setTextRenderingMode: st.mode = a[0]; break;
        case O.showText: case O.showSpacedText: show(a[0]); break;
        case O.nextLineShowText: moveText(0, -st.leading); show(a[0]); break;
        case O.nextLineSetSpacingShowText: st.ws = a[0]; st.cs = a[1]; moveText(0, -st.leading); show(a[2]); break;
        case O.constructPath: pending = pathFrom(a[0] || [], a[1] || []); break;
        case O.stroke: case O.closeStroke: paint(true, false); break;
        case O.fill: case O.eoFill: paint(false, true); break;
        case O.fillStroke: case O.eoFillStroke: case O.closeFillStroke: case O.closeEOFillStroke: paint(true, true); break;
        case O.endPath: pending = null; break;
        case O.paintImageXObject: case O.paintImageXObjectRepeat:
          images.push({ id: a[0], ctm: st.ctm.slice(), box: unitBox(st.ctm) }); break;
        case O.paintInlineImageXObject:
          images.push({ inline: a[0], ctm: st.ctm.slice(), box: unitBox(st.ctm) }); break;
        case O.paintImageMaskXObject: case O.paintImageMaskXObjectGroup: case O.paintSolidColorImageMask: case O.shadingFill:
          var ub = unitBox(st.ctm); vecBoxes.push({ x0: ub.x0, y0: ub.y0, x1: ub.x1, y1: ub.y1, rect: false, fill: 'pattern', stroke: false, curves: true, axis: false }); break;
        default: break;
      }
    }
    return { runs: runs, hl: hl, vl: vl, fills: fills, images: images, vecBoxes: vecBoxes };
  }

  /* text items, each with the style of the operator-list run(s) drawn at its position */
  function textItems(lib, page, tc, vt, ops, fcache) {
    var buckets = {};
    ops.runs.forEach(function (r) { if (r.rot || !r.chars) return; var k = Math.round(r.y / 4); (buckets[k] = buckets[k] || []).push(r); });
    var out = [];
    tc.items.forEach(function (it) {
      if (!it.str || !/\S/.test(it.str)) return;
      var m = lib.Util.transform(vt, it.transform);
      var size = Math.hypot(m[2], m[3]) || it.height || 10;
      var rot = Math.abs(m[1]) > 0.02 * Math.abs(m[0]) + 0.01 || m[0] < 0;
      var x0 = m[4], y = m[5], w = Math.abs(it.width || 0);
      var x1 = x0 + w;
      var stl = (tc.styles && tc.styles[it.fontName]) || {};
      var asc = stl.ascent > 0.4 && stl.ascent < 1.3 ? stl.ascent : 0.8;
      var dsc = stl.descent < 0 && stl.descent > -0.6 ? -stl.descent : 0.2;
      var fi = fontInfo(page, it.fontName, fcache);
      var base = { x0: x0, x1: x1, y: y, top: y - size * asc, bottom: y + size * dsc, size: size, fam: fi.family, bold: fi.bold, italic: fi.italic, color: '000000', inv: false, rot: rot, font: it.fontName, mono: fi.mono, serif: fi.serif, sp: 0 };
      if (rot) {
        /* rotated text keeps its reading order but loses its angle; it is placed where it starts */
        var bx = x0, by = y;
        out.push(Object.assign({}, base, { str: cleanText(it.str).trim(), x0: bx, x1: bx + Math.max(w, size * it.str.length * 0.5), y: by, top: by - size, bottom: by + size * 0.2 }));
        return;
      }
      var cands = [];
      for (var k = Math.round((y - size * 0.4) / 4); k <= Math.round((y + size * 0.4) / 4); k++) (buckets[k] || []).forEach(function (r) {
        if (Math.abs(r.y - y) <= Math.max(1, size * 0.3) && r.x1 > x0 - 0.5 && r.x0 < x1 + 0.5 && cands.indexOf(r) < 0) cands.push(r);
      });
      cands.sort(function (a, b) { return a.x0 - b.x0; });
      var str = cleanText(it.str);
      function styled(r) {
        var rf = r ? fontInfo(page, r.font, fcache) : fi;
        return { color: r ? (r.color === 'pattern' ? '000000' : r.color) : '000000', inv: r ? r.mode === 3 : false, bold: rf.bold || (r && r.mode === 2) || fi.bold, italic: rf.italic || fi.italic, fam: rf.family || fi.family, sp: r ? r.sp || 0 : 0 };
      }
      var keyOf = function (s) { return s.color + '|' + s.inv + '|' + s.bold + '|' + s.italic + '|' + s.fam + '|' + s.sp; };
      /* letter-spaced text: pdf.js puts a space between letters the PDF drew without one; the spacing is kept as spacing */
      if (cands.length && cands.every(function (r) { return r.sp > 0 && !/\s/.test(r.text || ''); }) && /^(\S\s)+\S$/.test(str)) str = str.replace(/\s/g, '');
      if (cands.length <= 1 || cands.every(function (r) { return keyOf(styled(r)) === keyOf(styled(cands[0])); })) {
        out.push(Object.assign({}, base, styled(cands[0] || null), { str: str }));
        return;
      }
      /* several styles inside one item: split it where each run starts */
      var L = str.length, pieces = [], lastKey = null, pos = 0;
      cands.forEach(function (r) {
        var s = styled(r), kk = keyOf(s);
        var at = w > 0 ? Math.round(clamp((r.x0 - x0) / w, 0, 1) * L) : 0;
        /* where the run's own characters start in the item, when they can be found near there */
        var rt = cleanText(String(r.text || '').normalize ? String(r.text || '').normalize('NFKC') : r.text || '').replace(/^\s+/, '').slice(0, 5);
        if (rt) {
          var idx = str.indexOf(rt, Math.max(pos, at - 4));
          if (idx < 0 || idx > at + 4) idx = str.lastIndexOf(rt, at + 4);
          if (idx >= pos && Math.abs(idx - at) <= 4) at = idx;
        }
        pos = Math.max(pos, at);
        if (kk === lastKey) return;
        if (pieces.length && at <= pieces[pieces.length - 1].at) { pieces[pieces.length - 1].s = s; lastKey = kk; return; }
        pieces.push({ at: pieces.length ? at : 0, s: s });
        lastKey = kk;
      });
      pieces.forEach(function (p, i) {
        var end = i + 1 < pieces.length ? pieces[i + 1].at : L;
        var sub = str.slice(p.at, end);
        if (!/\S/.test(sub)) return;
        var px0 = x0 + (L ? p.at / L : 0) * w, px1 = x0 + (L ? end / L : 1) * w;
        out.push(Object.assign({}, base, p.s, { str: sub, x0: px0, x1: px1 }));
      });
    });
    return out;
  }

  /* underlines and strike-throughs are short rules under or through text: they style the text and are not table rules */
  function decorate(items, hl) {
    var used = [];
    hl.forEach(function (l, li) {
      if (l.w > 3) return;
      items.forEach(function (it) {
        if (it.rot) return;
        var ov = Math.min(l.e, it.x1) - Math.max(l.s, it.x0);
        if (ov < (it.x1 - it.x0) * 0.6 || l.e - l.s > (it.x1 - it.x0) * 4 + 20) return;
        if (l.p >= it.y - 0.5 && l.p <= it.y + it.size * 0.3) { it.u = true; used[li] = 1; }
        else if (l.p < it.y - it.size * 0.15 && l.p > it.y - it.size * 0.45) { it.strike = true; used[li] = 1; }
      });
    });
    return hl.filter(function (_, i) { return !used[i]; });
  }

  function safeUrl(u) {
    u = String(u || '').trim();
    if (u.length > 2000 || !/^(https?:\/\/|mailto:)/i.test(u) || /[\u0000-\u001F\s"<>]/.test(u)) return null;
    return u;
  }

  async function readPage(lib, pdf, pi, opts) {
    var page = await pdf.getPage(pi + 1);
    var vp = page.getViewport({ scale: 1 });
    var vt = vp.transform;
    var opl = await page.getOperatorList();
    var tc = await page.getTextContent();
    var annots = [];
    try { annots = await page.getAnnotations(); } catch (e) { annots = []; }
    var fcache = {};
    var ops = walkOps(lib, page, opl, vt, fcache);
    var items = textItems(lib, page, tc, vt, ops, fcache);
    var hl = decorate(items, ops.hl);
    var links = [], fields = [];
    annots.forEach(function (an) {
      if (an.subtype === 'Widget' && an.fieldName) { fields.push(fieldOf(an)); return; }
      if (an.subtype !== 'Link' || !an.rect) return;
      var url = safeUrl(an.url || an.unsafeUrl);
      if (!url) return;
      var r = vp.convertToViewportRectangle(an.rect);
      links.push({ x0: Math.min(r[0], r[2]), y0: Math.min(r[1], r[3]), x1: Math.max(r[0], r[2]), y1: Math.max(r[1], r[3]), url: url });
    });
    items.forEach(function (it) {
      var cx = (it.x0 + it.x1) / 2, cy = (it.top + it.bottom) / 2;
      for (var i = 0; i < links.length; i++) { var L = links[i]; if (cx >= L.x0 - 1 && cx <= L.x1 + 1 && cy >= L.y0 - 2 && cy <= L.y1 + 2) { it.link = L.url; break; } }
    });
    /* pictures: keep the ones that show on the page; their pixels are read once */
    var W = vp.width, H = vp.height;
    var pics = [];
    var seen = {};
    ops.images.forEach(function (im) {
      var b = im.box;
      var x0 = Math.max(0, b.x0), y0 = Math.max(0, b.y0), x1 = Math.min(W, b.x1), y1 = Math.min(H, b.y1);
      if (x1 - x0 < 3 || y1 - y0 < 3) return;
      var key = (im.id || 'inline') + '@' + Math.round(b.x0) + ',' + Math.round(b.y0) + ',' + Math.round(b.x1) + ',' + Math.round(b.y1);
      if (seen[key]) return;
      seen[key] = 1;
      pics.push({ id: im.id, inline: im.inline, ctm: im.ctm, x0: b.x0, top: b.y0, x1: b.x1, bottom: b.y1, area: (x1 - x0) * (y1 - y0) });
    });
    return { page: page, index: pi, w: W, h: H, items: items, hl: hl, vl: ops.vl, fills: ops.fills, pics: pics, vecBoxes: ops.vecBoxes, links: links, fields: fields };
  }
  /* a form field (widget annotation): its name, kind, value and the label the PDF gives it */
  function fieldOf(an) {
    var type = an.fieldType === 'Tx' ? 'Text' : an.fieldType === 'Ch' ? (an.combo ? 'Drop-down' : 'List') : an.fieldType === 'Sig' ? 'Signature' :
      an.fieldType === 'Btn' ? (an.checkBox ? 'Checkbox' : an.radioButton ? 'Radio' : 'Button') : String(an.fieldType || 'Field');
    var v = an.fieldValue;
    if (an.checkBox) v = v && v !== 'Off' && (an.exportValue == null || v === an.exportValue) ? 'Yes' : 'No';
    else if (an.radioButton) v = v && v !== 'Off' ? String(v) : '';
    else if (Array.isArray(v)) v = v.join(', ');
    else if (type === 'Button' || type === 'Signature') v = v ? String(v) : '';
    return { name: String(an.fieldName).slice(0, 500), type: type, value: v == null ? '' : String(v).slice(0, 32000), label: String(an.alternativeText || '').slice(0, 500) };
  }

  /* ---------- pixels ---------- */
  function canvas(w, h) { var c = d.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function release(c) { if (c) { c.width = 1; c.height = 1; } }
  function imgCanvas(o) {
    if (!o) return null;
    var src = o.bitmap || (typeof ImageBitmap !== 'undefined' && o instanceof ImageBitmap ? o : null) || (o.tagName === 'IMG' || o.tagName === 'CANVAS' ? o : null);
    if (src) {
      var c0 = canvas(src.width, src.height);
      c0.getContext('2d').drawImage(src, 0, 0);
      return c0;
    }
    var w = o.width | 0, h = o.height | 0;
    if (!o.data || w < 1 || h < 1 || w * h > 50e6) return null;
    var c = canvas(w, h), ctx = c.getContext('2d');
    var id = ctx.createImageData(w, h), dst = id.data, s = o.data, n = w * h, i, j;
    if (o.kind === 3) dst.set(s.subarray(0, n * 4));
    else if (o.kind === 2) { for (i = 0, j = 0; i < n; i++, j += 3) { dst[i * 4] = s[j]; dst[i * 4 + 1] = s[j + 1]; dst[i * 4 + 2] = s[j + 2]; dst[i * 4 + 3] = 255; } }
    else if (o.kind === 1) {
      var rb = (w + 7) >> 3;
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) { var v = (s[y * rb + (x >> 3)] >> (7 - (x & 7))) & 1 ? 255 : 0; var q = (y * w + x) * 4; dst[q] = dst[q + 1] = dst[q + 2] = v; dst[q + 3] = 255; }
    } else return null;
    ctx.putImageData(id, 0, 0);
    return c;
  }
  /* the picture as it shows on the page (rotation and mirroring applied), at about its own resolution */
  function placed(src, ctm, box, maxSide) {
    var bw = box.x1 - box.x0, bh = box.y1 - box.y0;
    var k = Math.sqrt((src.width * src.height) / Math.max(1, bw * bh));
    k = clamp(k, 1, 8);
    var side = Math.max(bw, bh) * k;
    if (side > maxSide) k *= maxSide / side;
    var out = canvas(bw * k, bh * k), ctx = out.getContext('2d');
    var a = ctm[0], b = ctm[1], c = ctm[2], dd = ctm[3], e = ctm[4], f = ctm[5], w = src.width, h = src.height;
    ctx.setTransform(k * a / w, k * b / w, -k * c / h, -k * dd / h, k * (c + e - box.x0), k * (dd + f - box.y0));
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0);
    return out;
  }
  function encode(c, prefer, quality) {
    var ctx = c.getContext('2d');
    var type = prefer || 'image/jpeg';
    if (!prefer) {
      /* PNG when the picture has transparency or few colours (a chart, a logo), JPEG for photos */
      var sw = Math.min(c.width, 64), sh = Math.min(c.height, 64);
      var t = canvas(sw, sh), tx = t.getContext('2d');
      tx.drawImage(c, 0, 0, sw, sh);
      var px = tx.getImageData(0, 0, sw, sh).data, cols = {}, nc = 0, alpha = false;
      for (var i = 0; i < px.length; i += 4) {
        if (px[i + 3] < 250) alpha = true;
        var key = (px[i] >> 3) + ',' + (px[i + 1] >> 3) + ',' + (px[i + 2] >> 3);
        if (!cols[key]) { cols[key] = 1; nc++; }
      }
      release(t);
      if (alpha || nc < 180) type = 'image/png';
    }
    void ctx;
    return new Promise(function (res, rej) {
      c.toBlob(function (b) {
        if (!b) { rej(new Error('Could not encode a picture')); return; }
        b.arrayBuffer().then(function (buf) { res({ bytes: new Uint8Array(buf), ext: type === 'image/png' ? 'png' : 'jpeg', w: c.width, h: c.height }); }, rej);
      }, type, quality || 0.9);
    });
  }
  async function picBytes(an, pic, maxSide) {
    if (pic.raster) {
      /* a drawing made of shapes (a chart, a logo): that part of the page as a picture */
      var key = pic.raster.text ? 'withText' : 'noText';
      an.renders = an.renders || {};
      var sc = pageScale(an.w, an.h, 3000, 2.5);
      if (!an.renders[key]) an.renders[key] = await renderPage(an.page, sc, { noText: !pic.raster.text });
      var R = an.renders[key];
      var bw = Math.max(1, Math.round((pic.x1 - pic.x0) * sc)), bh = Math.max(1, Math.round((pic.bottom - pic.top) * sc));
      var cut = canvas(bw, bh);
      cut.getContext('2d').drawImage(R, Math.round(pic.x0 * sc), Math.round(pic.top * sc), bw, bh, 0, 0, bw, bh);
      try { return await encode(cut); } finally { release(cut); }
    }
    var o = pic.inline || (pic.id ? await objGet(an.page, pic.id) : null);
    var src = imgCanvas(o);
    if (!src) return null;
    var out = placed(src, pic.ctm, { x0: pic.x0, y0: pic.top, x1: pic.x1, y1: pic.bottom }, maxSide || 3000);
    release(src);
    try { return await encode(out); } finally { release(out); }
  }
  /* renders the page; noText leaves the text out (it becomes editable text on top), transparent leaves the paper out */
  async function renderPage(page, scale, o) {
    o = o || {};
    var vp = page.getViewport({ scale: scale });
    var c = canvas(vp.width, vp.height), ctx = c.getContext('2d');
    if (o.noText) { ctx.fillText = function () {}; ctx.strokeText = function () {}; }
    await page.render({ canvasContext: ctx, viewport: vp, background: o.transparent ? 'rgba(0,0,0,0)' : '#ffffff' }).promise;
    return c;
  }
  function pageScale(w, h, maxPx, base) {
    var s = base || 2;
    var side = Math.max(w, h) * s;
    if (side > maxPx) s *= maxPx / side;
    if (w * h * s * s > 12e6) s = Math.sqrt(12e6 / (w * h));
    return s;
  }

  /* =====================================================================
     2. Layout: rows, fragments, ruled tables, columns, paragraphs, lists, borderless tables
     ===================================================================== */

  /* right-to-left scripts (Hebrew, Arabic, Persian, Urdu, Syriac, Thaana, N'Ko) */
  var RTL_CH = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/g, LTR_CH = /[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF\u0900-\u0DFF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/g;
  function isRtl(s) { s = String(s || ''); var r = (s.match(RTL_CH) || []).length; return r > 0 && r >= (s.match(LTR_CH) || []).length; }
  /* items of one line in reading order: right to left when most of the line is a right-to-left script */
  function ordered(items) { return items.length > 1 && isRtl(items.map(function (i) { return i.str; }).join('')) ? items.slice().sort(function (a, b) { return b.x1 - a.x1; }) : items; }
  /* the space between two neighbours on a line, whichever side the second one is on */
  function gapOf(p, it) { return Math.max(it.x0 - p.x1, p.x0 - it.x1); }
  function textOf(items) {
    var s = '';
    items = ordered(items);
    items.forEach(function (it, i) {
      if (i) {
        var p = items[i - 1], gap = gapOf(p, it);
        if (gap > Math.min(p.size, it.size) * 0.15 && !/\s$/.test(s) && !/^\s/.test(it.str)) s += ' ';
      }
      s += it.str;
    });
    return s;
  }
  function rowsOf(items) {
    var sorted = items.slice().sort(function (a, b) { return a.y - b.y || a.x0 - b.x0; });
    var rows = [];
    sorted.forEach(function (it) {
      for (var j = rows.length - 1; j >= Math.max(0, rows.length - 4); j--) {
        var r = rows[j];
        if (Math.abs(r.y - it.y) <= 0.35 * Math.max(r.size, it.size)) { r.items.push(it); if (it.size > r.size) { r.size = it.size; } return; }
      }
      rows.push({ y: it.y, size: it.size, items: [it] });
    });
    rows.forEach(function (r) {
      r.items.sort(function (a, b) { return a.x0 - b.x0; });
      /* the baseline is the one carrying the most text at the largest size */
      var best = null, bestN = -1;
      r.items.forEach(function (it) { var n = it.str.length * (it.size >= r.size * 0.85 ? 2 : 1); if (n > bestN) { bestN = n; best = it; } });
      r.y = best.y;
      r.items.forEach(function (it) { if (it.size < r.size * 0.85) { if (it.y < r.y - it.size * 0.2) it.sup = true; else if (it.y > r.y + it.size * 0.15) it.sub = true; } });
      r.top = Math.min.apply(null, r.items.map(function (i) { return i.top; }));
      r.bottom = Math.max.apply(null, r.items.map(function (i) { return i.bottom; }));
    });
    rows.sort(function (a, b) { return a.y - b.y; });
    return rows;
  }
  function fragsOf(row) {
    var out = [], f = null;
    row.items.forEach(function (it) {
      var em = Math.max(f ? f.size : 0, it.size);
      var gap = f ? it.x0 - f.x1 : Infinity;
      if (f && gap < Math.max(0.8 * em, 4)) { f.items.push(it); f.x1 = Math.max(f.x1, it.x1); f.size = Math.max(f.size, it.size); f.top = Math.min(f.top, it.top); f.bottom = Math.max(f.bottom, it.bottom); }
      else { f = { items: [it], x0: it.x0, x1: it.x1, size: it.size, y: row.y, top: it.top, bottom: it.bottom }; out.push(f); }
    });
    out.forEach(function (fr) { fr.text = textOf(fr.items); });
    return out;
  }

  /* ---------- ruled tables ---------- */
  function mergeLines(ls) {
    ls = ls.slice().sort(function (a, b) { return a.p - b.p || a.s - b.s; });
    var out = [];
    ls.forEach(function (l) {
      for (var i = out.length - 1; i >= 0 && out[i].p >= l.p - 1.6; i--) {
        var o = out[i];
        if (Math.abs(o.p - l.p) <= 1.6 && l.s <= o.e + 2 && l.e >= o.s - 2) { o.s = Math.min(o.s, l.s); o.e = Math.max(o.e, l.e); o.w = Math.max(o.w, l.w); return; }
      }
      out.push({ p: l.p, s: l.s, e: l.e, w: l.w, c: l.c });
    });
    return out;
  }
  function cluster(vals, tol) {
    var s = vals.slice().sort(function (a, b) { return a - b; }), out = [];
    s.forEach(function (v) { if (out.length && v - out[out.length - 1].last <= tol) { var c = out[out.length - 1]; c.sum += v; c.n++; c.last = v; } else out.push({ sum: v, n: 1, last: v }); });
    return out.map(function (c) { return c.sum / c.n; });
  }
  function gridsOf(an) {
    var H = mergeLines(an.hl).slice(0, 3000), V = mergeLines(an.vl).slice(0, 3000);
    if (!H.length || !V.length) return [];
    var parent = [];
    var n = H.length + V.length;
    for (var i = 0; i < n; i++) parent[i] = i;
    function find(x) { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; }
    function join(a, b) { a = find(a); b = find(b); if (a !== b) parent[a] = b; }
    H.forEach(function (h, hi) {
      V.forEach(function (v, vi) {
        if (v.p >= h.s - 3 && v.p <= h.e + 3 && h.p >= v.s - 3 && h.p <= v.e + 3) join(hi, H.length + vi);
      });
    });
    var comps = {};
    H.forEach(function (h, hi) { var r = find(hi); (comps[r] = comps[r] || { h: [], v: [] }).h.push(h); });
    V.forEach(function (v, vi) { var r = find(H.length + vi); (comps[r] = comps[r] || { h: [], v: [] }).v.push(v); });
    var grids = [];
    Object.keys(comps).forEach(function (k) {
      var c = comps[k];
      if (c.h.length < 2 || c.v.length < 2) return;
      var xs = cluster(c.v.map(function (v) { return v.p; }), 3.5);
      var ys = cluster(c.h.map(function (h) { return h.p; }), 3.5);
      if (xs.length < 2 || ys.length < 2) return;
      var x0 = xs[0], x1 = xs[xs.length - 1], y0 = ys[0], y1 = ys[ys.length - 1];
      if (x1 - x0 < 20 || y1 - y0 < 8) return;
      if ((x1 - x0) > an.w * 0.97 && (y1 - y0) > an.h * 0.9) return; /* a frame round the page */
      grids.push({ xs: xs, ys: ys, h: c.h, v: c.v, virtual: [] });
    });
    return grids;
  }
  function hasV(g, x, y0, y1) {
    if (g.virtual.some(function (vx) { return Math.abs(vx - x) <= 0.5; })) return { virtual: true };
    var ym = (y0 + y1) / 2;
    for (var i = 0; i < g.v.length; i++) { var v = g.v[i]; if (Math.abs(v.p - x) <= 3 && v.s - 2 <= ym && v.e + 2 >= ym) return v; }
    return null;
  }
  function hasH(g, y, x0, x1) {
    var xm = (x0 + x1) / 2;
    for (var i = 0; i < g.h.length; i++) { var h = g.h[i]; if (Math.abs(h.p - y) <= 3 && h.s - 2 <= xm && h.e + 2 >= xm) return h; }
    return null;
  }
  function idxIn(edges, v) { for (var i = 0; i < edges.length - 1; i++) if (v < edges[i + 1]) return i; return edges.length - 2; }
  function buildTable(an, g, items, D) {
    var inside = items.filter(function (it) { var cx = (it.x0 + it.x1) / 2, cy = it.y - it.size * 0.3; return cx > g.xs[0] && cx < g.xs[g.xs.length - 1] && cy > g.ys[0] && cy < g.ys[g.ys.length - 1]; });
    /* one ruled column: the columns come from where the text sits (D18) and are drawn without lines */
    if (g.xs.length === 2 && D && D._internals && inside.length) {
      var rows = D._internals.toRows(inside.map(function (it) { return { x0: it.x0, x1: it.x1, y: it.y, size: it.size, str: it.str, bold: it.bold }; }));
      var cols = D._internals.columnsOf(rows);
      if (cols && cols.length >= 2) {
        var inner = [];
        for (var ci = 1; ci < cols.length; ci++) inner.push((cols[ci - 1][1] + cols[ci][0]) / 2);
        g.xs = [g.xs[0]].concat(inner, [g.xs[1]]);
        g.virtual = inner;
      }
    }
    var nR = g.ys.length - 1, nC = g.xs.length - 1;
    if (nR * nC < 2) return null;
    var owner = [], cells = [];
    for (var r = 0; r < nR; r++) {
      owner[r] = [];
      var c = 0;
      while (c < nC) {
        var span = 1;
        while (c + span < nC && !hasV(g, g.xs[c + span], g.ys[r], g.ys[r + 1])) span++;
        var above = r > 0 ? owner[r - 1][c] : null;
        if (above && above.c === c && above.span === span && !hasH(g, g.ys[r], g.xs[c], g.xs[c + span])) {
          above.rowSpan++;
          for (var k = 0; k < span; k++) owner[r][c + k] = above;
        } else {
          var cell = { r: r, c: c, span: span, rowSpan: 1, items: [] };
          cells.push(cell);
          for (var k2 = 0; k2 < span; k2++) owner[r][c + k2] = cell;
        }
        c += span;
      }
    }
    inside.forEach(function (it) {
      var cx = (it.x0 + it.x1) / 2, cy = it.y - it.size * 0.3;
      var rr = idxIn(g.ys, cy), cc = idxIn(g.xs, cx);
      owner[rr][cc].items.push(it);
      it.inTable = true;
    });
    cells.forEach(function (cell) {
      var x0 = g.xs[cell.c], x1 = g.xs[cell.c + cell.span], y0 = g.ys[cell.r], y1 = g.ys[cell.r + cell.rowSpan];
      cell.box = { x0: x0, x1: x1, y0: y0, y1: y1 };
      var side = function (l) { return l && !l.virtual ? { w: l.w, c: l.c } : null; };
      cell.border = { top: side(hasH(g, y0, x0, x1)), bottom: side(hasH(g, y1, x0, x1)), left: side(hasV(g, x0, y0, y1)), right: side(hasV(g, x1, y0, y1)) };
      /* shading: the smallest coloured box inside the table that covers the cell's middle (a band, a cell or the table) */
      var cxm = (x0 + x1) / 2, cym = (y0 + y1) / 2, best = Infinity;
      var T0 = g.xs[0] - 3, T1 = g.xs[g.xs.length - 1] + 3, U0 = g.ys[0] - 3, U1 = g.ys[g.ys.length - 1] + 3;
      an.fills.forEach(function (f) {
        var fa = (f.x1 - f.x0) * (f.y1 - f.y0);
        if (f.c !== 'FFFFFF' && f.x0 >= T0 && f.x1 <= T1 && f.y0 >= U0 && f.y1 <= U1 && cxm > f.x0 && cxm < f.x1 && cym > f.y0 && cym < f.y1 && fa < best) { best = fa; cell.fill = f.c; }
      });
      cell.lines = linesOf(cell.items);
      cell.text = cell.lines.map(function (l) { return l.text; }).join('\n');
      cell.bold = cell.items.length > 0 && cell.items.every(function (i) { return i.bold; });
    });
    var head = cells.filter(function (c) { return c.r === 0; });
    var header = head.length > 0 && nR > 1 && head.every(function (c) { return !c.items.length || c.bold || c.fill; }) && head.some(function (c) { return c.items.length; });
    /* header rows: the first row, and the rows its merged cells reach into while they stay bold or shaded */
    var headerRows = 0;
    if (header) {
      headerRows = 1;
      head.forEach(function (c) { headerRows = Math.max(headerRows, c.rowSpan); });
      for (var hr = 1; hr < headerRows; hr++) {
        if (!cells.filter(function (c) { return c.r === hr; }).every(function (c) { return !c.items.length || c.bold || c.fill; })) { headerRows = hr; break; }
      }
      headerRows = Math.min(headerRows, nR - 1);
    }
    return { type: 'table', ruled: true, xs: g.xs, ys: g.ys, cells: cells, owner: owner, nR: nR, nC: nC, header: header, headerRows: headerRows, x0: g.xs[0], x1: g.xs[nC], top: g.ys[0], bottom: g.ys[nR] };
  }

  /* lines from items (inside a cell or a column): rows, each one line */
  function lineFrom(items, y) {
    items = ordered(items);
    var main = items.filter(function (i) { return !i.sup && !i.sub; });
    var ws = {};
    (main.length ? main : items).forEach(function (i) { var k = Math.round(i.size * 2) / 2; ws[k] = (ws[k] || 0) + i.str.length; });
    var size = +Object.keys(ws).sort(function (a, b) { return ws[b] - ws[a]; })[0];
    return {
      items: items, x0: Math.min.apply(null, items.map(function (i) { return i.x0; })), x1: Math.max.apply(null, items.map(function (i) { return i.x1; })),
      y: y, top: Math.min.apply(null, items.map(function (i) { return i.top; })), bottom: Math.max.apply(null, items.map(function (i) { return i.bottom; })),
      size: size, text: textOf(items), bold: items.every(function (i) { return i.bold || !/\S/.test(i.str); }), rtl: isRtl(items.map(function (i) { return i.str; }).join(''))
    };
  }
  function linesOf(items) { return rowsOf(items).map(function (r) { return lineFrom(r.items, r.y); }); }

  /* ---------- lists ---------- */
  var BULLET = /^([•◦▪▫■□●○◆◇►▸‣⁃∙·➢✓✔❖◘–—\-\*−])(\s+|$)/;
  var NUMBER = /^(\(?)(\d{1,3}|[a-z]|[A-Z]|[ivxlcdm]{1,7}|[IVXLCDM]{1,7})([.)])(\s+|$)/;
  function romanVal(s) {
    var m = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 }, t = 0, p = 0;
    s = s.toLowerCase();
    for (var i = s.length - 1; i >= 0; i--) { var v = m[s.charAt(i)] || 0; if (v < p) t -= v; else { t += v; p = v; } }
    return t;
  }
  function markerOf(line) {
    var first = line.items[0];
    if (!first) return null;
    var t = line.text.replace(/^\s+/, '');
    var m = BULLET.exec(t);
    if (m) {
      if (!m[2] && line.items.length < 2) return null;
      var rest = t.slice(m[0].length);
      if (!/\S/.test(rest)) return null;
      if ((m[1] === '-' || m[1] === '*' || m[1] === '−') && !m[2]) return null;
      return { kind: 'bullet', ch: m[1] === '-' || m[1] === '−' ? '–' : m[1] === '*' ? '•' : m[1], len: m[0].length, core: m[1].length, x: first.x0 };
    }
    m = NUMBER.exec(t);
    if (m && (m[4] || line.items.length > 1)) {
      var rest2 = t.slice(m[0].length);
      if (!/\S/.test(rest2) || (m[1] === '(' && m[3] !== ')')) return null;
      if (/^\d+$/.test(m[2]) && /^\d/.test(rest2)) return null; /* "1. 2" is a number, not a list */
      var tok = m[2], fmt, val;
      if (/^\d+$/.test(tok)) { fmt = 'decimal'; val = +tok; }
      else if (/^[ivxlcdm]+$/.test(tok) && (tok.length > 1 || tok === 'i')) { fmt = 'lowerRoman'; val = romanVal(tok); }
      else if (/^[IVXLCDM]+$/.test(tok) && (tok.length > 1 || tok === 'I')) { fmt = 'upperRoman'; val = romanVal(tok); }
      else if (/^[a-z]$/.test(tok)) { fmt = 'lowerLetter'; val = tok.charCodeAt(0) - 96; }
      else if (/^[A-Z]$/.test(tok)) { fmt = 'upperLetter'; val = tok.charCodeAt(0) - 64; }
      else return null;
      return { kind: 'number', fmt: fmt, val: val, text: (m[1] ? '(' : '') + '%1' + m[3], len: m[0].length, core: m[1].length + m[2].length + m[3].length, x: first.x0 };
    }
    return null;
  }

  /* ---------- paragraphs ---------- */
  function paragraphs(lines, colX0, colX1, ctx) {
    var out = [], cur = null, prev = null;
    var ratio = ctx.leadRatio || 1.2;
    function finish() {
      if (!cur) return;
      var p = cur, L = p.lines;
      var gaps = [];
      for (var i = 1; i < L.length; i++) gaps.push(L[i].y - L[i - 1].y);
      p.leading = gaps.length ? median(gaps) : L[0].size * ratio;
      p.x0 = Math.min.apply(null, L.map(function (l) { return l.x0; }));
      p.x1 = Math.max.apply(null, L.map(function (l) { return l.x1; }));
      p.top = L[0].top; p.bottom = L[L.length - 1].bottom; p.y = L[0].y;
      p.size = L[0].size;
      p.bold = L.every(function (l) { return l.bold; });
      p.text = L.map(function (l) { return l.text; }).join(' ');
      p.rtl = isRtl(p.text);
      var colW = colX1 - colX0, mid = (colX0 + colX1) / 2;
      var centred = L.every(function (l) { return Math.abs((l.x0 + l.x1) / 2 - mid) < Math.max(3, colW * 0.025) && l.x0 - colX0 > l.size * 1.2; });
      var right = !centred && L.every(function (l) { return Math.abs(l.x1 - colX1) < 3 && l.x0 - colX0 > l.size * 2; });
      var just = !centred && !right && L.length >= 2 && L.slice(0, -1).every(function (l) { return l.x1 > colX1 - 3; }) && L[L.length - 1].x1 < colX1 - 3;
      p.align = p.tabs ? 'left' : centred ? 'center' : right ? 'right' : just ? 'both' : 'left';
      if (p.align === 'left' || p.align === 'both') {
        var left = p.marker ? p.textX : (L.length > 1 ? Math.min.apply(null, L.slice(1).map(function (l) { return l.x0; })) : L[0].x0);
        p.indL = Math.max(0, left - colX0);
        p.first = (p.marker ? p.marker.x : L[0].x0) - left;
      } else { p.indL = 0; p.first = 0; }
      out.push(p);
      cur = null;
    }
    function start(l) {
      var mk = l.tabs ? null : markerOf(l);
      cur = { type: 'p', lines: [l], marker: mk, tabs: l.tabs || null };
      if (mk) {
        /* where the text after the marker starts: the next item when the marker is its own item */
        var it0 = l.items[0];
        cur.textX = (it0.str.trim().length <= mk.len && l.items[1]) ? l.items[1].x0 : it0.x0 + (it0.x1 - it0.x0) * Math.min(1, (mk.len) / Math.max(1, it0.str.length));
      }
    }
    lines.forEach(function (l) {
      if (!cur) { start(l); prev = l; return; }
      var A = prev, B = l, sz = Math.max(A.size, B.size);
      var gap = B.y - A.y;
      var lead = cur.lines.length > 1 ? median(cur.lines.slice(1).map(function (x, i) { return x.y - cur.lines[i].y; })) : sz * ratio;
      var brk = false;
      if (gap <= 0 || gap > Math.max(lead * 1.3, sz * 1.05) || gap > sz * 2.6) brk = true;
      else if (Math.abs(A.size - B.size) > 0.12 * sz) brk = true;
      else if (A.bold !== B.bold && (A.items.length < 8 || B.items.length < 8)) brk = true;
      else if (A.tabs || B.tabs) brk = true;
      else if (markerOf(B)) brk = true;
      else {
        var shortA = A.x1 < colX1 - Math.max(2 * sz, (colX1 - colX0) * 0.12);
        var left = cur.marker ? cur.textX : (cur.lines.length > 1 ? cur.lines[1].x0 : null);
        if (cur.marker && Math.abs(B.x0 - cur.textX) > 3 && B.x0 < cur.textX - 3) brk = true;
        else if (shortA && /[.!?:;"”’)\]]$/.test(A.text.trim())) brk = true;
        else if (left != null && B.x0 > left + 0.9 * sz) brk = true;
        else if (left == null && !cur.marker && B.x0 > A.x0 + 0.9 * sz) brk = true;
        else if (shortA && left != null && Math.abs(B.x0 - left) > 2) brk = true;
        else {
          var mid = (colX0 + colX1) / 2, tol = Math.max(3, (colX1 - colX0) * 0.025);
          var cA = Math.abs((A.x0 + A.x1) / 2 - mid) < tol && A.x0 - colX0 > A.size * 1.2;
          var cB = Math.abs((B.x0 + B.x1) / 2 - mid) < tol && B.x0 - colX0 > B.size * 1.2;
          if (cA !== cB && shortA) brk = true;
        }
      }
      if (brk) { finish(); start(l); } else cur.lines.push(l);
      prev = l;
    });
    finish();
    /* the space above each paragraph, from the baseline gap */
    out.forEach(function (p, i) {
      if (!i) { p.spaceBefore = 0; return; }
      var q = out[i - 1];
      var lastQ = q.lines[q.lines.length - 1];
      var line = p.lines.length > 1 ? p.leading : p.size * ratio;
      p.spaceBefore = Math.max(0, (p.lines[0].y - lastQ.y) - line);
    });
    return out;
  }

  /* ---------- sections: runs of rows with the same side-by-side columns ---------- */
  function overlaps(f, c) { return f.x1 > c.x0 + 1 && f.x0 < c.x1 - 1; }
  function sectionsOf(bands, minGutter) {
    var out = [], cur = null;
    function fresh(b) {
      var cols = [];
      b.frags.forEach(function (f) { cols.push({ x0: f.x0, x1: f.x1 }); });
      cols.sort(function (a, c) { return a.x0 - c.x0; });
      for (var i = 1; i < cols.length; i++) if (cols[i].x0 - cols[i - 1].x1 < minGutter) { cols[i - 1].x1 = Math.max(cols[i - 1].x1, cols[i].x1); cols.splice(i, 1); i--; }
      cur = { cols: cols, bands: [b] };
      out.push(cur);
    }
    bands.forEach(function (b) {
      if (!cur) { fresh(b); return; }
      var counts = cur.cols.map(function () { return 0; }), adds = [], ok = true;
      b.frags.forEach(function (f) {
        if (!ok) return;
        var ov = [];
        cur.cols.forEach(function (c, i) { if (overlaps(f, c)) ov.push(i); });
        if (ov.length > 1) { ok = false; return; }
        if (ov.length === 1) { counts[ov[0]]++; if (counts[ov[0]] > 1) ok = false; return; }
        var room = cur.cols.every(function (c) { return f.x0 > c.x1 + minGutter || f.x1 < c.x0 - minGutter; });
        if (!room) ok = false; else adds.push(f);
      });
      if (ok && b.pseudo && cur.cols.length > 1 && !b.frags.every(function (f) { return cur.cols.some(function (c) { return f.x0 >= c.x0 - 6 && f.x1 <= c.x1 + 6; }); })) ok = false;
      if (!ok) { fresh(b); return; }
      b.frags.forEach(function (f) { cur.cols.forEach(function (c) { if (overlaps(f, c)) { c.x0 = Math.min(c.x0, f.x0); c.x1 = Math.max(c.x1, f.x1); } }); });
      adds.forEach(function (f) { cur.cols.push({ x0: f.x0, x1: f.x1 }); });
      cur.cols.sort(function (a, c) { return a.x0 - c.x0; });
      cur.bands.push(b);
    });
    return out;
  }
  function isNum(s) { return /^[-+(]?[$€£¥₹]?\s?\d[\d,.\s]*%?\)?$/.test(String(s).trim()); }
  function colFrags(sec, i) {
    var c = sec.cols[i], out = [];
    sec.bands.forEach(function (b) { if (!b.pseudo) b.frags.forEach(function (f) { if (overlaps(f, c)) out.push(f); }); });
    return out;
  }
  function isProse(sec) {
    if (sec.cols.length < 2 || sec.cols.length > 4) return false;
    var multi = sec.bands.filter(function (b) { return !b.pseudo && b.frags.length >= 2; }).length;
    if (multi < 3) return false;
    var any = false, nums = 0, all = 0;
    var ok = sec.cols.every(function (c, i) {
      var fr = colFrags(sec, i);
      all += fr.length;
      fr.forEach(function (f) { if (isNum(f.text)) nums++; });
      if (fr.length < 3) return true;
      any = true;
      var wid = median(fr.map(function (f) { return f.x1 - f.x0; }));
      var chars = fr.reduce(function (s, f) { return s + f.text.length; }, 0) / fr.length;
      return wid >= 0.6 * (c.x1 - c.x0) && chars >= 14;
    });
    return ok && any && nums <= all * 0.3;
  }

  /* borderless tables in a run of rows that line up in columns (the D18 finder) */
  function alignedTables(bands, D, pageNo) {
    if (!D || !D._internals) return { tables: [], used: [] };
    var items = [];
    bands.forEach(function (b) { if (!b.pseudo) b.frags.forEach(function (f) { f.items.forEach(function (it) { items.push(it); }); }); });
    if (!items.length) return { tables: [], used: [] };
    var rows = D._internals.toRows(items.map(function (it) { return { x0: it.x0, x1: it.x1, y: it.y, size: it.size, str: it.str, bold: it.bold, src: it }; }));
    var blocks = D._internals.detect(rows, null);
    var tables = [], used = [];
    blocks.forEach(function (b) {
      var t = D._internals.tableFromBlock(b, pageNo);
      if (!t || t.rows.length < 2 || (t.rows[0] || []).length < 2) return;
      var y0 = b.rows[0].y, y1 = b.rows[b.rows.length - 1].y;
      var size = median(b.rows.map(function (r) { return r.size; })) || 10;
      /* column edges for the grid, and a header cell that spans columns */
      var cols = t.columns;
      var xs = [cols[0].x0 - 2];
      for (var i = 1; i < cols.length; i++) xs.push((cols[i - 1].x1 + cols[i].x0) / 2);
      xs.push(cols[cols.length - 1].x1 + 2);
      var merges = [];
      if (t.header) {
        b.rows[0].chunks.forEach(function (ch) {
          var cov = [];
          cols.forEach(function (c, ci) { if (Math.min(c.x1, ch.x1) - Math.max(c.x0, ch.x0) > 1) cov.push(ci); });
          if (cov.length > 1) merges.push({ r: 0, c: cov[0], span: cov[cov.length - 1] - cov[0] + 1 });
        });
      }
      var styleItem = items.filter(function (it) { return it.y >= y0 - 1 && it.y <= y1 + 1; });
      var fam = styleItem.length ? styleItem[0].fam : null;
      tables.push({ type: 'table', ruled: false, page: pageNo, pages: [pageNo], header: t.header, rows: t.rows, bold: null, columns: t.columns, xs: xs, merges: merges,
        x0: xs[0], x1: xs[xs.length - 1], top: y0 - size, bottom: y1 + size * 0.3, size: size, fam: fam, rowY: null, items: styleItem });
      bands.forEach(function (bd) { if (!bd.pseudo && bd.y >= y0 - 0.5 && bd.y <= y1 + 0.5) used.push(bd); });
    });
    return { tables: tables, used: used };
  }

  function lineOfBand(b) {
    var items = [];
    b.frags.forEach(function (f) { items = items.concat(f.items); });
    var l = lineFrom(items, b.y);
    if (b.frags.length > 1) {
      /* a prose line set justified can show wide word gaps: it is still one line, not tab stops */
      var words = l.text.split(/\s+/).length;
      var maxGap = 0;
      for (var i = 1; i < b.frags.length; i++) maxGap = Math.max(maxGap, b.frags[i].x0 - b.frags[i - 1].x1);
      if (!(words >= 8 && maxGap < l.size * 2)) l.tabs = b.frags.map(function (f) { return { x0: f.x0, x1: f.x1, items: f.items, num: isNum(f.text) }; });
    }
    return l;
  }

  /* a coloured box just round a piece of text (a marker pen, a shaded word) is that text's highlight */
  function highlights(an, items) {
    var fills = (an.fills || []).filter(function (f) { return f.c !== 'FFFFFF' && f.c !== 'pattern' && f.y1 - f.y0 < 140 && f.x1 - f.x0 <= an.w * 0.95; });
    if (!fills.length) return;
    items.forEach(function (it) {
      if (it.rot || it.highlight) return;
      var w = it.x1 - it.x0, mid = it.y - it.size * 0.33, best = null;
      fills.forEach(function (f) {
        var fh = f.y1 - f.y0;
        if (fh < it.size * 0.6 || fh > it.size * 1.9 || f.x1 - f.x0 > an.w * 0.95) return;
        if (mid < f.y0 || mid > f.y1 || Math.min(f.x1, it.x1) - Math.max(f.x0, it.x0) < w * 0.7) return;
        if (!best || (f.x1 - f.x0) * fh < (best.x1 - best.x0) * (best.y1 - best.y0)) best = f;
      });
      if (best) { it.highlight = best.c; best.hl = true; }
    });
  }

  /* one page → blocks of flowing text and blocks of side-by-side columns, each holding paragraphs, tables and pictures */
  function layoutPage(an, opts, D, ctx) {
    var W = an.w, Hh = an.h;
    var items = an.items.filter(function (it) { return it.str && it.x1 > -5 && it.x0 < W + 5 && it.y > -5 && it.top < Hh + 5; });
    /* text read from a scan (opts.itemsFor) counts like the invisible words of a searchable scan */
    var visible = items.filter(function (it) { return !it.inv && !it.ocr; });
    /* scans: a picture over most of the page and no visible text */
    var big = an.pics.filter(function (p) { return p.area > W * Hh * 0.6; });
    var chars = function (l) { return l.reduce(function (s, it) { return s + it.str.trim().length; }, 0); };
    var scan = big.length > 0 && chars(visible) < 12;
    var model = { w: W, h: Hh, index: an.index, blocks: [], floats: [], tables: [], scan: scan, ocrText: scan && chars(items) >= 3, pics: 0 };
    if (scan && (chars(items) < 3 || !opts.ocr)) { model.ocrText = false; model.margin = { l: 18, r: 18, t: 18, b: 18 }; return model; }
    /* invisible text over a scan is its words; anywhere else it is hidden on purpose and stays out */
    if (!scan) items = items.filter(function (it) { return !it.inv; });

    /* ruled tables */
    var tables = [];
    if (opts.tables !== false) gridsOf(an).forEach(function (g) {
      var t = buildTable(an, g, items.filter(function (it) { return !it.inTable; }), D);
      if (t && t.cells.some(function (c) { return c.items.length; })) tables.push(t);
      else if (t) t.cells.forEach(function (c) { c.items.forEach(function (it) { it.inTable = false; }); });
    });
    var flowItems = items.filter(function (it) { return !it.inTable; });
    highlights(an, flowItems);
    /* with tables off, a table's rules are still not a drawing: its cells stay text */
    var ruledBoxes = opts.tables === false ? gridsOf(an).map(function (g) { return { x0: g.xs[0], x1: g.xs[g.xs.length - 1], top: g.ys[0], bottom: g.ys[g.ys.length - 1] }; }) : [];
    var inTables = function (b) { return tables.concat(ruledBoxes).some(function (t) { return b.x1 > t.x0 - 2 && b.x0 < t.x1 + 2 && b.y1 > t.top - 2 && b.y0 < t.bottom + 2; }); };

    /* bullets drawn as small shapes (browsers print list bullets that way): a bullet character where the shape was */
    var used = [];
    an.vecBoxes.forEach(function (b, bi) {
      var w = b.x1 - b.x0, hh = b.y1 - b.y0;
      if (!b.fill && !b.stroke || w < 1.5 || w > 9 || hh < 1.5 || hh > 9 || Math.abs(w - hh) > Math.max(w, hh) * 0.35) return;
      var cy = (b.y0 + b.y1) / 2, best = null;
      flowItems.forEach(function (it) {
        if (it.rot || it.x0 < b.x1 || it.x0 - b.x1 > it.size * 2.5 || Math.abs((it.y - it.size * 0.33) - cy) > it.size * 0.35 || w > it.size * 0.75) return;
        if (!best || it.x0 < best.x0) best = it;
      });
      if (!best) return;
      var between = flowItems.some(function (it) { return it !== best && Math.abs(it.y - best.y) < best.size * 0.4 && it.x1 > b.x0 - 1 && it.x0 < best.x0 - 0.5; });
      if (between) return;
      used[bi] = 1;
      flowItems.push(Object.assign({}, best, { str: b.stroke && !b.fill ? '◦' : b.rect ? '▪' : '•', x0: b.x0, x1: b.x1, link: null, u: false, strike: false, bold: false, italic: false, color: b.fill && b.fill !== 'pattern' ? b.fill : '000000' }));
    });

    /* drawings made of shapes (charts, logos, diagrams): kept as pictures of that part of the page. Plain boxes round text
       (shading, frames) stay text; a chart's labels go into its picture */
    if (opts.drawings) {
      var em0 = median(flowItems.map(function (i) { return i.size; })) || 10;
      var seeds =an.vecBoxes.filter(function (b, bi) {
        var w = b.x1 - b.x0, hh = b.y1 - b.y0;
        if (used[bi] || w < 2.5 || hh < 2.5 || w * hh > W * Hh * 0.7 || b.fill === 'FFFFFF' && !b.stroke || inTables(b)) return false;
        if (b.rect) {
          var holds = flowItems.some(function (it) { var cx = (it.x0 + it.x1) / 2, cy = (it.top + it.bottom) / 2; return cx > b.x0 && cx < b.x1 && cy > b.y0 && cy < b.y1; });
          if (holds) return false;
        }
        return true;
      });
      var regs = [];
      seeds.forEach(function (b) {
        var r = { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, n: 1, curves: !b.rect };
        for (var i = regs.length - 1; i >= 0; i--) {
          var q = regs[i];
          if (r.x1 > q.x0 - 6 && r.x0 < q.x1 + 6 && r.y1 > q.y0 - 6 && r.y0 < q.y1 + 6) { r = { x0: Math.min(r.x0, q.x0), y0: Math.min(r.y0, q.y0), x1: Math.max(r.x1, q.x1), y1: Math.max(r.y1, q.y1), n: r.n + q.n, curves: r.curves || q.curves }; regs.splice(i, 1); }
        }
        regs.push(r);
      });
      regs.forEach(function (r) {
        if (r.x1 - r.x0 < 8 || r.y1 - r.y0 < 8 || (r.x1 - r.x0) * (r.y1 - r.y0) < 150) return;
        if (an.pics.some(function (p) { return p.x0 <= r.x0 + 2 && p.x1 >= r.x1 - 2 && p.top <= r.y0 + 2 && p.bottom >= r.y1 - 2; })) return;
        var inside = flowItems.filter(function (it) { var cx = (it.x0 + it.x1) / 2, cy = (it.top + it.bottom) / 2; return cx > r.x0 && cx < r.x1 && cy > r.y0 && cy < r.y1; });
        var chars = inside.reduce(function (s, it) { return s + it.str.length; }, 0);
        var box = { x0: Math.max(0, r.x0 - 1), top: Math.max(0, r.y0 - 1), x1: Math.min(W, r.x1 + 1), bottom: Math.min(Hh, r.y1 + 1), area: (r.x1 - r.x0) * (r.y1 - r.y0) };
        if (chars > 160 || inside.some(function (it) { return it.size > em0 * 1.15; })) {
          /* shapes behind real text (a banner under a title, a panel under a paragraph): the shapes go behind, the words stay */
          if (!r.curves && chars > 160) return;
          an.pics.push(Object.assign(box, { raster: { text: false }, behind: true }));
          return;
        }
        /* a chart or diagram with small labels: the labels are part of the picture */
        inside.forEach(function (it) { it.inPic = true; });
        an.pics.push(Object.assign(box, { raster: { text: inside.length > 0 } }));
      });
      flowItems = flowItems.filter(function (it) { return !it.inPic; });
    }

    /* pictures: in the flow, beside text (floating), or under text (behind) */
    var pics = [];
    an.pics.forEach(function (p) {
      if (scan) return; /* the scan picture itself is handled by the writer options */
      if (opts.pictures === false) return;
      if (p.area > W * Hh * 0.85 && !opts.keepBackground) return;
      /* words read inside the picture itself do not move it */
      var over = flowItems.filter(function (it) { var cx = (it.x0 + it.x1) / 2, cy = (it.top + it.bottom) / 2; return !it.picText && cx > p.x0 && cx < p.x1 && cy > p.top && cy < p.bottom; });
      var beside = flowItems.some(function (it) { return !it.picText && it.bottom > p.top + 2 && it.top < p.bottom - 2 && (it.x1 < p.x0 - 2 || it.x0 > p.x1 + 2); });
      var el = { type: 'img', pic: p, x0: Math.max(0, p.x0), x1: Math.min(W, p.x1), top: Math.max(0, p.top), bottom: Math.min(Hh, p.bottom) };
      if (p.behind || over.length > 2) { el.float = 'behind'; model.floats.push(el); }
      else if (beside) { el.float = 'square'; model.floats.push(el); }
      else pics.push(el);
      model.pics++;
    });

    /* words read inside a picture (opts.picTextAfter, Word): a block of their own paragraphs right after their picture, in
       reading order, so they never wrap round it or mix with the text beside it */
    var after = [];
    if (opts.picTextAfter) {
      var byPic = [];
      flowItems = flowItems.filter(function (it) {
        if (!it.picText) return true;
        var cx = (it.x0 + it.x1) / 2, cy = (it.top + it.bottom) / 2, best = null;
        an.pics.forEach(function (p) { if (cx >= p.x0 && cx <= p.x1 && cy >= p.top && cy <= p.bottom && (!best || p.area < best.area)) best = p; });
        if (!best) return true;
        var g = byPic.filter(function (x) { return x.p === best; })[0];
        if (!g) { g = { p: best, items: [] }; byPic.push(g); }
        g.items.push(it);
        return false;
      });
      byPic.forEach(function (g) {
        var x0 = Math.max(0, g.p.x0), x1 = Math.min(W, g.p.x1), y = Math.min(Hh, g.p.bottom) + 0.01;
        var paras = paragraphs(linesOf(g.items), x0, x1, ctx);
        paras.forEach(function (p) { p.picText = true; p.spaceBefore = 0; });
        if (paras.length) after.push({ type: 'group', els: paras, x0: x0, x1: x1, top: y, bottom: y });
      });
    }

    /* bands: one per text row (cut into fragments), and one per table or in-flow picture */
    var rows = rowsOf(flowItems);
    var bands = rows.map(function (r) { return { y: r.y, top: r.top, bottom: r.bottom, frags: fragsOf(r) }; });
    tables.concat(pics, after).forEach(function (el) { bands.push({ pseudo: el, y: el.top, top: el.top, bottom: el.bottom, frags: [{ x0: el.x0, x1: el.x1, top: el.top, bottom: el.bottom, pseudo: el }] }); });
    bands.sort(function (a, b) { return a.top - b.top || a.y - b.y; });
    var em = median(flowItems.map(function (i) { return i.size; })) || 10;
    var secs = sectionsOf(bands, Math.max(em * 1.2, 9));

    /* content edges: the page margins in Word */
    var all = flowItems.map(function (i) { return [i.x0, i.x1, i.top, i.bottom]; })
      .concat(tables.map(function (t) { return [t.x0, t.x1, t.top, t.bottom]; }))
      .concat(pics.map(function (p) { return [p.x0, p.x1, p.top, p.bottom]; }));
    var mx0 = all.length ? Math.min.apply(null, all.map(function (a) { return a[0]; })) : 72;
    var mx1 = all.length ? Math.max.apply(null, all.map(function (a) { return a[1]; })) : W - 72;
    var my0 = all.length ? Math.min.apply(null, all.map(function (a) { return a[2]; })) : 72;
    var my1 = all.length ? Math.max.apply(null, all.map(function (a) { return a[3]; })) : Hh - 72;
    model.margin = { l: clamp(mx0, 14, W / 3), r: clamp(W - mx1, 14, W / 3), t: clamp(my0 - 2, 14, Hh / 3), b: clamp((Hh - my1) * 0.5, 10, 54) };
    var X0 = model.margin.l, X1 = W - model.margin.r;

    var flow = null;
    function flowBlock() { if (!flow) { flow = { kind: 'flow', bands: [], cands: [] }; model.blocks.push(flow); } return flow; }
    secs.forEach(function (s) {
      if (opts.columns !== false && isProse(s)) { flow = null; model.blocks.push({ kind: 'cols', sec: s }); return; }
      var f = flowBlock();
      f.bands = f.bands.concat(s.bands);
      if (s.cols.length >= 2 && s.bands.filter(function (b) { return !b.pseudo && b.frags.length >= 2; }).length >= 2) f.cands.push(s);
    });

    function elementsOf(bandsIn, cx0, cx1) {
      var els = [], run = [];
      function flush() { if (run.length) { els = els.concat(paragraphs(run, cx0, cx1, ctx)); run = []; } }
      bandsIn.forEach(function (b) {
        if (b.pseudo) { flush(); if (b.pseudo.type === 'group') els = els.concat(b.pseudo.els); else els.push(b.pseudo); return; }
        if (b.table) { if (b.table.first) { flush(); els.push(b.table.t); } return; }
        run.push(b.line || lineOfBand(b));
      });
      flush();
      return els;
    }
    model.blocks.forEach(function (bl) {
      if (bl.kind === 'flow') {
        if (opts.alignedTables !== false && opts.tables !== false) bl.cands.forEach(function (s) {
          var res = alignedTables(s.bands, D, an.index);
          res.tables.forEach(function (t) {
            var first = true;
            res.used.forEach(function (bd) { if (bd.y >= t.top && bd.y <= t.bottom + t.size) { bd.table = { t: t, first: first }; first = false; } });
            if (!first) model.tables.push(t);
          });
        });
        bl.els = elementsOf(bl.bands, X0, X1);
      } else {
        var s = bl.sec;
        bl.cols = s.cols.map(function (c) {
          var bs = [];
          s.bands.forEach(function (b) {
            if (b.pseudo) { if (overlaps(b.frags[0], c)) bs.push(b); return; }
            var fr = b.frags.filter(function (f) { return overlaps(f, c); });
            if (fr.length) bs.push({ y: b.y, top: b.top, bottom: b.bottom, frags: fr, line: lineFrom([].concat.apply([], fr.map(function (f) { return f.items; })), b.y) });
          });
          return { x0: c.x0, x1: c.x1, els: elementsOf(bs, c.x0, c.x1) };
        });
      }
    });
    tables.forEach(function (t) { model.tables.push(t); });
    model.tables.sort(function (a, b) { return a.top - b.top; });
    return model;
  }

  /* headings across the whole file: larger than the body text, or bold, short and on their own */
  function eachPara(models, fn) {
    models.forEach(function (m) {
      m.blocks.forEach(function (bl) {
        var lists = bl.kind === 'flow' ? [bl.els || []] : bl.cols.map(function (c) { return c.els; });
        lists.forEach(function (els) { els.forEach(function (el) { if (el.type === 'p') fn(el, els); }); });
      });
    });
  }
  function classify(models) {
    var sizes = {}, fams = {}, chars = 0;
    eachPara(models, function (p) {
      if (p.picText) return;   /* words inside a picture never set the body size nor become headings */
      p.lines.forEach(function (l) { l.items.forEach(function (it) { var k = Math.round(it.size * 2) / 2; sizes[k] = (sizes[k] || 0) + it.str.length; if (it.fam) fams[it.fam] = (fams[it.fam] || 0) + it.str.length; chars += it.str.length; }); });
    });
    var body = +(Object.keys(sizes).sort(function (a, b) { return sizes[b] - sizes[a]; })[0] || 11);
    var family = Object.keys(fams).sort(function (a, b) { return fams[b] - fams[a]; })[0] || null;
    var cands = [], count = 0;
    eachPara(models, function (p) {
      count++;
      if (p.picText || p.tabs || p.lines.length > 3 || p.text.length > 200 || !/[A-Za-zÀ-ɏͰ-ϿЀ-ӿ]/.test(p.text)) return;
      var big = p.size >= body * 1.18;
      var boldLine = p.bold && p.size >= body * 0.95 && p.lines.length <= 2 && p.text.length <= 100 && !/[.,;:]$/.test(p.text.trim());
      if (big || boldLine) cands.push({ p: p, big: big });
    });
    var boldOnly = cands.filter(function (c) { return !c.big; }).length;
    if (boldOnly > count * 0.4) cands = cands.filter(function (c) { return c.big; });
    var levels = [];
    cands.forEach(function (c) { if (c.big) { var k = Math.round(c.p.size); if (levels.indexOf(k) < 0) levels.push(k); } });
    levels.sort(function (a, b) { return b - a; });
    levels = levels.slice(0, 5);
    cands.forEach(function (c) {
      var lv = c.big ? levels.indexOf(Math.round(c.p.size)) + 1 : levels.length + 1;
      if (lv <= 0) lv = levels.length;
      c.p.heading = clamp(lv, 1, 6);
      c.p.marker = null;
    });
    /* lists: neighbouring list paragraphs form one list; a lone letter or roman "list" is ordinary text */
    eachPara(models, function (p, els) {
      if (!p.marker || p.listId != null) return;
      var i = els.indexOf(p), group = [];
      /* one list: neighbours of the same kind at the first level (bullets then numbers are two lists) */
      for (var j = i; j < els.length && els[j].type === 'p' && els[j].marker && !els[j].heading && els[j].listId == null; j++) {
        if (j > i && Math.abs(els[j].marker.x - p.marker.x) < 4 && els[j].marker.kind !== p.marker.kind) break;
        group.push(els[j]);
      }
      var nums = group.filter(function (g) { return g.marker.kind === 'number'; });
      if (group.length === 1 && nums.length === 1 && nums[0].marker.fmt !== 'decimal') { p.marker = null; return; }
      var xs = [];
      group.forEach(function (g) { if (!xs.some(function (x) { return Math.abs(x - g.marker.x) < 4; })) xs.push(g.marker.x); });
      xs.sort(function (a, b) { return a - b; });
      var id = (classify.lists = (classify.lists || 0) + 1);
      group.forEach(function (g) { g.listId = id; g.level = clamp(xs.findIndex(function (x) { return Math.abs(x - g.marker.x) < 4; }), 0, 8); });
    });
    return { body: body, family: family };
  }

  /* =====================================================================
     3. Word (.docx)
     ===================================================================== */
  var NS_W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  var XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  function tw(pt) { return Math.round(pt * 20); }
  function emu(pt) { return Math.round(pt * 12700); }

  /* Word's own highlight colours; a colour too far from all of them becomes shading behind the run */
  var HIGHLIGHT = { yellow: 'FFFF00', green: '00FF00', cyan: '00FFFF', magenta: 'FF00FF', blue: '0000FF', red: 'FF0000', darkBlue: '000080', darkCyan: '008080',
    darkGreen: '008000', darkMagenta: '800080', darkRed: '800000', darkYellow: '808000', darkGray: '808080', lightGray: 'C0C0C0', black: '000000' };
  function rgbOf(hex) { var n = parseInt(String(hex || '000000').replace('#', '').slice(0, 6), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function highlightName(hex) {
    var c = rgbOf(hex), best = null, bd = 40;
    Object.keys(HIGHLIGHT).forEach(function (k) {
      var h = rgbOf(HIGHLIGHT[k]), dd = Math.sqrt((c[0] - h[0]) * (c[0] - h[0]) + (c[1] - h[1]) * (c[1] - h[1]) + (c[2] - h[2]) * (c[2] - h[2]));
      if (dd < bd) { bd = dd; best = k; }
    });
    return best;
  }

  function runKey(it) { return [it.fam, it.bold, it.italic, it.color, Math.round(it.size * 2), it.sup, it.sub, it.u, it.strike, it.link, it.highlight, it.sp].join('|'); }
  /* one run; dx (optional) carries the font scale of the page (Exact layout on another paper size) */
  function wRun(text, it, dx) {
    var fk = dx && dx.fk || 1;
    var p = '';
    if (it.fam) p += '<w:rFonts w:ascii="' + xe(it.fam) + '" w:hAnsi="' + xe(it.fam) + '" w:cs="' + xe(it.fam) + '" w:eastAsia="' + xe(it.fam) + '"/>';
    if (it.bold) p += '<w:b/><w:bCs/>';
    if (it.italic) p += '<w:i/><w:iCs/>';
    if (it.strike) p += '<w:strike/>';
    if (it.color && it.color !== '000000') p += '<w:color w:val="' + it.color + '"/>';
    if (it.sp) p += '<w:spacing w:val="' + clamp(tw(it.sp * fk), -1584, 1584) + '"/>';
    /* Word draws superscript at about two thirds of the size it is given */
    var hp = Math.max(2, Math.round((it.sup || it.sub ? it.size / 0.65 : it.size) * fk * 2));
    p += '<w:sz w:val="' + hp + '"/><w:szCs w:val="' + hp + '"/>';
    var hlName = it.highlight ? highlightName(it.highlight) : null;
    if (hlName) p += '<w:highlight w:val="' + hlName + '"/>';
    if (it.u || it.link) p += '<w:u w:val="single"/>';
    if (it.highlight && !hlName) p += '<w:shd w:val="clear" w:color="auto" w:fill="' + hexOf([it.highlight]) + '"/>';
    if (it.sup) p += '<w:vertAlign w:val="superscript"/>';
    else if (it.sub) p += '<w:vertAlign w:val="subscript"/>';
    if (isRtl(text)) p += '<w:rtl/>';
    var parts = String(text).split(/(\t|\n)/), body = '';
    parts.forEach(function (s) { if (s === '\t') body += '<w:tab/>'; else if (s === '\n') body += '<w:br/>'; else if (s) body += '<w:t xml:space="preserve">' + xe(s) + '</w:t>'; });
    return '<w:r>' + (p ? '<w:rPr>' + p + '</w:rPr>' : '') + body + '</w:r>';
  }
  /* runs for a list of items, merging neighbours with the same look; links become hyperlinks, page numbers fields */
  function wRuns(segs, dx) {
    var out = '', cur = null;
    function flush() {
      if (!cur) return;
      var r = wRun(cur.text, cur.it, dx);
      if (cur.it.link && dx.links !== false) { var id = dx.rel('http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink', cur.it.link, true); out += '<w:hyperlink r:id="' + id + '" w:history="1">' + r + '</w:hyperlink>'; }
      else out += r;
      cur = null;
    }
    segs.forEach(function (s) {
      if (s.field) { flush(); out += '<w:fldSimple w:instr=" ' + s.field + ' ">' + wRun(s.text, Object.assign({}, s.it, { link: null }), dx) + '</w:fldSimple>'; return; }
      var it = dx.links === false && s.it.link ? Object.assign({}, s.it, { link: null }) : s.it;
      var k = runKey(it);
      if (cur && cur.key === k) cur.text += s.text;
      else { flush(); cur = { key: k, text: s.text, it: it }; }
    });
    flush();
    return out;
  }
  /* the numbers of a running line that are page numbers: { k (k-th run of digits): 'PAGE' | 'NUMPAGES' } */
  function fieldSegs(segs, fields) {
    var out = [], k = 0;
    segs.forEach(function (s) {
      var re = /\d+/g, m, at = 0;
      while ((m = re.exec(s.text))) {
        var f = fields[k++];
        if (!f) continue;
        if (m.index > at) out.push({ text: s.text.slice(at, m.index), it: s.it });
        out.push({ text: m[0], it: s.it, field: f });
        at = m.index + m[0].length;
      }
      if (at < s.text.length) out.push({ text: s.text.slice(at), it: s.it });
    });
    return out;
  }
  /* the text pieces of a paragraph. o: { hyphens (rejoin words split at line ends), lines: 'join' | 'keep', fields } */
  function paraSegs(p, o) {
    o = o || {};
    var segs = [];
    p.lines.forEach(function (l, li) {
      var its = l.items;
      if (li === 0 && p.marker && !p.tabs) {
        /* the marker becomes Word numbering; it is taken off the text */
        var cut = p.marker.core, k = 0;
        its = its.map(function (x) { return Object.assign({}, x); });
        while (cut > 0 && k < its.length) {
          var s = its[k].str.replace(/^\s+/, '');
          var take = Math.min(cut, s.length);
          its[k].str = s.slice(take);
          cut -= take;
          if (!its[k].str.trim()) { its[k].str = ''; k++; }
          else break;
        }
        its = its.filter(function (x) { return x.str; });
        if (its.length) its[0].str = its[0].str.replace(/^\s+/, '');
      }
      if (li > 0 && segs.length) {
        var last = segs[segs.length - 1];
        if (o.lines === 'keep') segs.push({ text: '\n', it: last.it });
        else if (o.hyphens !== false && /[A-Za-z\u00C0-\u024F][-\u00AD\u2010]$/.test(last.text) && its[0] && /^[a-z\u00DF-\u024F]/.test(its[0].str)) last.text = last.text.slice(0, -1);
        else if (!/\s$/.test(last.text)) last.text += ' ';
      }
      if (l.tabs) {
        l.tabs.forEach(function (t, ti) {
          if (ti) segs.push({ text: '\t', it: t.items[0] });
          var ti2 = ordered(t.items);
          ti2.forEach(function (it, i) {
            var gap = i ? gapOf(ti2[i - 1], it) : 0;
            segs.push({ text: (i && gap > Math.min(it.size, ti2[i - 1].size) * 0.15 && !/^\s/.test(it.str) && !/\s$/.test(ti2[i - 1].str) ? ' ' : '') + it.str, it: it });
          });
        });
        return;
      }
      its.forEach(function (it, i) {
        var gap = i ? gapOf(its[i - 1], it) : 0;
        segs.push({ text: (i && gap > Math.min(it.size, its[i - 1].size) * 0.15 && !/^\s/.test(it.str) && !/\s$/.test(its[i - 1].str) ? ' ' : '') + it.str, it: it });
      });
    });
    return o.fields ? fieldSegs(segs, o.fields) : segs;
  }
  function wPara(p, dx, cx0, opts) {
    opts = opts || {};
    var K = dx.k || 1;
    var ppr = '';
    if (p.heading) ppr += '<w:pStyle w:val="Heading' + p.heading + '"/>';
    else if (p.listId != null) ppr += '<w:pStyle w:val="ListParagraph"/>';
    if (p.heading) ppr += '<w:keepNext/>';
    if (opts.frame) ppr += '<w:framePr w:w="' + tw(opts.frame.w) + '" w:hSpace="0" w:wrap="around" w:hAnchor="page" w:vAnchor="page" w:x="' + tw(opts.frame.x) + '" w:y="' + tw(opts.frame.y) + '"/>';
    if (p.listId != null && !p.heading) ppr += '<w:numPr><w:ilvl w:val="' + (p.level || 0) + '"/><w:numId w:val="' + dx.listNum(p) + '"/></w:numPr>';
    if (p.tabs) {
      var tabs = '';
      p.lines[0].tabs.forEach(function (t, i) {
        if (!i) return;
        var right = t.num || (i === p.lines[0].tabs.length - 1 && Math.abs(t.x1 - (opts.x1 || 0)) < 4);
        var pos = right ? t.x1 - cx0 : t.x0 - cx0;
        if (pos > 0) tabs += '<w:tab w:val="' + (right ? 'right' : 'left') + '" w:pos="' + tw(pos * K) + '"/>';
      });
      if (tabs) ppr += '<w:tabs>' + tabs + '</w:tabs>';
    }
    if (p.rtl) ppr += '<w:bidi/>';
    var line = lineOf(p, dx);
    var exact = line >= p.size * 0.95 && line <= p.size * 3 && !opts.cell && !opts.hdr;
    var before = opts.frame || opts.hdr ? 0 : opts.space != null ? opts.space : opts.cell ? clamp(p.spaceBefore || 0, 0, 24) : clamp(p.spaceBefore || 0, 0, 200);
    ppr += '<w:spacing w:before="' + tw(clamp(before, 0, 400)) + '" w:after="0"' + (exact ? ' w:line="' + tw(line * (dx.fk || 1)) + '" w:lineRule="exact"' : ' w:line="240" w:lineRule="auto"') + '/>';
    var indL = p.tabs ? 0 : Math.round(p.indL || 0), first = p.tabs ? 0 : Math.round(p.first || 0);
    if (opts.frame) { indL = opts.frameInd ? opts.frameInd.l : 0; first = opts.frameInd ? opts.frameInd.first : 0; }
    if (p.tabs) { indL = Math.max(0, p.lines[0].tabs[0].x0 - cx0); }
    /* a right-to-left paragraph starts at the right: its left indent and physical alignment do not carry over */
    if (p.rtl) { indL = 0; first = 0; }
    if (indL || first) ppr += '<w:ind w:left="' + tw(indL * K) + '"' + (first > 0 ? ' w:firstLine="' + tw(first * K) + '"' : first < 0 ? ' w:hanging="' + tw(-first * K) + '"' : '') + '/>';
    var jc = p.align && p.align !== 'left' ? p.align : null;
    if (p.rtl && (jc === 'right' || jc === 'left')) jc = null;
    if (jc) ppr += '<w:jc w:val="' + jc + '"/>';
    var body = (opts.lead || '') + wRuns(paraSegs(p, { hyphens: dx.hyphens, lines: dx.lines, fields: opts.fields }), dx);
    /* SECT_MARK: where a section break can join this paragraph (so a page never ends with an extra empty one) */
    return '<w:p><w:pPr>' + ppr + (opts.cell || opts.frame || opts.hdr ? '' : SECT_MARK) + '</w:pPr>' + body + '</w:p>';
  }
  var SECT_MARK = '<!--sect-->';
  function lineOf(p, dx) { return p.lines.length > 1 ? p.leading : p.size * ((dx && dx.ratio) || 1.2); }
  /* where a paragraph sits in Word's terms: lines of the exact height, the first baseline a descent above its foot */
  function wBox(p, dx) {
    var line = lineOf(p, dx);
    var top = p.lines[0].y - Math.max(p.size * 0.75, line - p.size * 0.22);
    return { top: top, bottom: top + p.lines.length * line };
  }
  function graphicXml(id, rId, cx, cy) {
    return '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="' + id + '" name="Picture ' + id + '"/><pic:cNvPicPr/></pic:nvPicPr>' +
      '<pic:blipFill><a:blip r:embed="' + rId + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>';
  }
  /* anchor: { x, y (page points), behind, wrap: 'none' } places the picture on the page; without it the picture is in the line */
  function wDrawing(img, dx, wPt, hPt, anchor) {
    var rId = dx.image(img);
    var id = ++dx.drawId, cx = emu(wPt), cy = emu(hPt);
    var g = graphicXml(id, rId, cx, cy);
    if (!anchor) {
      return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="' + id + '" name="Picture ' + id + '"/>' +
        '<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>' + g + '</wp:inline></w:drawing></w:r>';
    }
    var behind = anchor.behind, none = behind || anchor.wrap === 'none';
    return '<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="' + (none ? 0 : 57150) + '" distR="' + (none ? 0 : 57150) + '" simplePos="0" relativeHeight="' + (behind ? 0 : 251658240 + id) + '" behindDoc="' + (behind ? 1 : 0) + '" locked="0" layoutInCell="1" allowOverlap="1">' +
      '<wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>' + emu(anchor.x) + '</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>' + emu(anchor.y) + '</wp:posOffset></wp:positionV>' +
      '<wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:effectExtent l="0" t="0" r="0" b="0"/>' + (none ? '<wp:wrapNone/>' : '<wp:wrapSquare wrapText="bothSides"/>') +
      '<wp:docPr id="' + id + '" name="Picture ' + id + '"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>' + g + '</wp:anchor></w:drawing></w:r>';
  }
  function borderXml(tag, b) {
    if (!b) return '<w:' + tag + ' w:val="nil"/>';
    return '<w:' + tag + ' w:val="single" w:sz="' + clamp(Math.round(b.w * 8), 2, 96) + '" w:space="0" w:color="' + (b.c && b.c !== 'pattern' ? b.c : '000000') + '"/>';
  }
  /* o.float: { x, y } in page points, for Exact layout: the table is placed on the page and does not move */
  function wTable(t, dx, cx0, o) {
    o = o || {};
    var K = dx.k || 1;
    var xs = t.xs, widths = [];
    for (var i = 0; i < xs.length - 1; i++) widths.push(Math.max(tw(6), tw((xs[i + 1] - xs[i]) * K)));
    var total = widths.reduce(function (s, w) { return s + w; }, 0);
    var x = '<w:tbl><w:tblPr>' + (o.float ? '<w:tblpPr w:leftFromText="0" w:rightFromText="0" w:vertAnchor="page" w:horzAnchor="page" w:tblpX="' + tw(o.float.x) + '" w:tblpY="' + tw(o.float.y) + '"/><w:tblOverlap w:val="overlap"/>' : '') +
      '<w:tblW w:w="' + total + '" w:type="dxa"/><w:tblInd w:w="' + (o.float ? 0 : tw(Math.max(-30, t.x0 - cx0) * K)) + '" w:type="dxa"/>' +
      (t.ruled ? '' : '<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>') +
      '<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="57" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="57" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid>';
    widths.forEach(function (w) { x += '<w:gridCol w:w="' + w + '"/>'; });
    x += '</w:tblGrid>';
    function cellW(c, span) { var s = 0; for (var k = 0; k < span; k++) s += widths[c + k]; return s; }
    if (t.ruled) {
      for (var r = 0; r < t.nR; r++) {
        x += '<w:tr><w:trPr><w:trHeight w:val="' + tw(Math.max(4, t.ys[r + 1] - t.ys[r]) * K) + '" w:hRule="atLeast"/>' + (r < (t.headerRows || 0) ? '<w:tblHeader/>' : '') + '</w:trPr>';
        var c = 0;
        while (c < t.nC) {
          var cell = t.owner[r][c];
          var cont = cell.r !== r;
          var tcpr = '<w:tcW w:w="' + cellW(cell.c, cell.span) + '" w:type="dxa"/>' + (cell.span > 1 ? '<w:gridSpan w:val="' + cell.span + '"/>' : '') +
            (cell.rowSpan > 1 ? (cont ? '<w:vMerge/>' : '<w:vMerge w:val="restart"/>') : '') +
            '<w:tcBorders>' + borderXml('top', cell.border.top) + borderXml('left', cell.border.left) + borderXml('bottom', cell.border.bottom) + borderXml('right', cell.border.right) + '</w:tcBorders>' +
            (cell.fill ? '<w:shd w:val="clear" w:color="auto" w:fill="' + cell.fill + '"/>' : '');
          var inner = '';
          if (!cont && cell.lines.length) {
            var ps = paragraphs(cell.lines, cell.box.x0 + 2, cell.box.x1 - 2, dx);
            inner = ps.map(function (p) { return wPara(p, dx, cell.box.x0 + 2, { cell: true }); }).join('');
          }
          x += '<w:tc><w:tcPr>' + tcpr + '</w:tcPr>' + (inner || '<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr></w:p>') + '</w:tc>';
          c += cell.span;
        }
        x += '</w:tr>';
      }
    } else {
      var nC = xs.length - 1;
      t.rows.forEach(function (row, ri) {
        x += '<w:tr>' + (ri === 0 && t.header ? '<w:trPr><w:tblHeader/></w:trPr>' : '');
        var c = 0;
        while (c < nC) {
          var m = ri === 0 ? (t.merges || []).filter(function (g) { return g.c === c; })[0] : null;
          var span = m ? m.span : 1;
          var v = row[c] || '';
          var it = { fam: t.fam, size: t.size, bold: ri === 0 && t.header, color: '000000' };
          var bottom = ri === 0 && t.header ? '<w:tcBorders><w:bottom w:val="single" w:sz="4" w:space="0" w:color="808080"/></w:tcBorders>' : '';
          var num = isNum(v);
          x += '<w:tc><w:tcPr><w:tcW w:w="' + cellW(c, span) + '" w:type="dxa"/>' + (span > 1 ? '<w:gridSpan w:val="' + span + '"/>' : '') + bottom + '</w:tcPr><w:p><w:pPr><w:spacing w:before="0" w:after="0"/>' + (num && !(ri === 0 && t.header) ? '<w:jc w:val="right"/>' : span > 1 ? '<w:jc w:val="center"/>' : '') + '</w:pPr>' + (v ? wRun(v, it, dx) : '') + '</w:p></w:tc>';
          c += span;
        }
        x += '</w:tr>';
      });
    }
    return x + '</w:tbl>';
  }

  /* paper: the PDF page's own size, or A4 / Letter (turned like the page). k scales the page onto the paper, ox/oy centre it */
  var PAPER = { a4: [595.28, 841.89], letter: [612, 792] };
  function geometry(m, paper, centreV) {
    var P = PAPER[paper];
    if (!P) return { W: m.w, H: m.h, k: 1, ox: 0, oy: 0 };
    var W = m.w > m.h ? P[1] : P[0], H = m.w > m.h ? P[0] : P[1];
    var k = Math.min(W / m.w, H / m.h);
    return { W: W, H: H, k: k, ox: (W - m.w * k) / 2, oy: centreV ? (H - m.h * k) / 2 : 0 };
  }
  /* x: { refs (header and footer references), pgStart, titlePg, header, footer (distances in page points) } */
  function sectXml(m, cols, type, x) {
    x = x || {};
    var G = m.G || { W: m.w, H: m.h, k: 1, ox: 0, oy: 0 }, M = m.margin, K = G.k;
    var W = G.W, H = G.H;
    var L = G.ox + M.l * K, R = Math.max(0, W - G.ox - (m.w - M.r) * K), T = G.oy + M.t * K, B = Math.max(0, H - G.oy - (m.h - M.b) * K);
    var colsX = '<w:cols w:space="' + tw(18) + '"/>';
    if (cols && cols.length > 1) {
      var tot = (m.w - M.l - M.r);
      var spec = '', used = 0;
      cols.forEach(function (c, i) {
        var w = c.x1 - c.x0, sp = i + 1 < cols.length ? Math.max(6, cols[i + 1].x0 - c.x1) : 0;
        if (i + 1 === cols.length) w = Math.max(36, tot - used);
        used += w + sp;
        spec += '<w:col w:w="' + tw(w * K) + '"' + (sp ? ' w:space="' + tw(sp * K) + '"' : '') + '/>';
      });
      colsX = '<w:cols w:num="' + cols.length + '" w:equalWidth="0">' + spec + '</w:cols>';
    }
    var land = W > H;
    var hd = x.header != null ? clamp(x.header * K + G.oy, 4, T) : Math.min(36, T / 2), fd = x.footer != null ? clamp(x.footer * K, 4, Math.max(4, B)) : Math.min(36, B / 2);
    return '<w:sectPr>' + (x.refs || '') + (type ? '<w:type w:val="' + type + '"/>' : '') + '<w:pgSz w:w="' + tw(W) + '" w:h="' + tw(H) + '"' + (land ? ' w:orient="landscape"' : '') + '/>' +
      '<w:pgMar w:top="' + tw(T) + '" w:right="' + tw(R) + '" w:bottom="' + tw(B) + '" w:left="' + tw(L) + '" w:header="' + tw(hd) + '" w:footer="' + tw(fd) + '" w:gutter="0"/>' +
      (x.pgStart ? '<w:pgNumType w:start="' + x.pgStart + '"/>' : '') + colsX + (x.titlePg ? '<w:titlePg/>' : '') + '<w:docGrid w:linePitch="360"/></w:sectPr>';
  }
  var SECT_P = function (sect) { return '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr>' + sect + '</w:pPr></w:p>'; };
  var ANCHOR_P = function (runs) { return '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr>' + runs + '</w:p>'; };

  /* every element of a page, with the list it sits in */
  function pageEls(m) {
    var out = [];
    m.blocks.forEach(function (bl) {
      var lists = bl.kind === 'flow' ? [bl.els || []] : bl.cols.map(function (c) { return c.els; });
      lists.forEach(function (els) { els.forEach(function (el) { out.push({ el: el, els: els, flow: bl.kind === 'flow' }); }); });
    });
    return out;
  }
  /* headers and footers: short lines at the very top or foot of most pages, the same apart from their numbers, and set
     apart from the body. They are taken out of the pages; a number that follows the page number becomes a PAGE field */
  function runningLines(models, total) {
    if (models.length < 2) return null;
    var sizes = [];
    eachPara(models, function (p) { sizes.push(p.size); });
    var body = median(sizes) || 11;
    var groups = {}, order = [];
    models.forEach(function (m, mi) {
      var boxes = pageEls(m);
      boxes.forEach(function (b) {
        var el = b.el;
        if (!b.flow || el.type !== 'p' || el.lines.length > 2 || el.text.length > 160 || el.size > body * 1.15 || el.marker) return;
        var zone = el.bottom < m.h * 0.12 ? 'head' : el.top > m.h * 0.88 ? 'foot' : null;
        if (!zone) return;
        var gap = Math.max(6, el.size * 0.8);
        var apart = boxes.every(function (o) {
          if (o === b) return true;
          var q = o.el;
          if (zone === 'head') return q.top >= el.bottom + gap || (q.type === 'p' && q.bottom < m.h * 0.12);
          return q.bottom <= el.top - gap || (q.type === 'p' && q.top > m.h * 0.88);
        });
        if (!apart) return;
        var norm = el.text.replace(/\d+/g, '#').replace(/\s+/g, ' ').trim().toLowerCase();
        if (!norm) return;
        var key = zone + '|' + norm;
        if (!groups[key]) { groups[key] = { zone: zone, hits: [] }; order.push(key); }
        if (!groups[key].hits.some(function (h) { return h.mi === mi; })) groups[key].hits.push({ mi: mi, m: m, el: el, els: b.els });
      });
    });
    var need = Math.max(2, Math.ceil(models.length * 0.5));
    var out = { head: [], foot: [], start: null };
    order.forEach(function (key) {
      var g = groups[key];
      if (g.hits.length < need) return;
      var first = g.hits[0], fields = {};
      var nums = g.hits.map(function (h) { return (h.el.text.match(/\d+/g) || []).map(Number); });
      if (nums.every(function (a) { return a.length === nums[0].length; })) {
        var re = /\d+/g, mt, t = 0;
        while ((mt = re.exec(first.el.text))) {
          var vals = nums.map(function (a) { return a[t]; });
          var offs = g.hits.map(function (h, i) { return vals[i] - (models[h.mi].index + 1); });
          if (vals.every(function (v) { return v === vals[0]; })) {
            /* the page count as a field only when every page is in the document (pages 6 to 10 of 10 would say "of 5") */
            if (total && vals[0] === total && models.length === total && /(\bof|\/|\bvon|\bde|\bsur)\s*$/i.test(first.el.text.slice(0, mt.index))) fields[t] = 'NUMPAGES';
          } else if (offs.every(function (o) { return o === offs[0]; })) {
            fields[t] = 'PAGE';
            /* Word counts pages from the start of the document: the numbering restarts at the first page that shows a
               number (front pages without one, or a page range that does not start at 1) */
            var h0 = g.hits[0], st0 = models[h0.mi].index + 1 + offs[0];
            if (st0 >= 1 && out.start == null && st0 !== h0.mi + 1) { out.start = st0; out.startAt = h0.mi; }
          }
          t++;
        }
      }
      out[g.zone].push({ el: first.el, m: first.m, fields: fields, top: first.el.top, hits: g.hits, page0: g.hits.some(function (h) { return h.mi === 0; }) });
    });
    if (!out.head.length && !out.foot.length) return null;
    ['head', 'foot'].forEach(function (z) {
      out[z].sort(function (a, b) { return a.top - b.top; });
      out[z].forEach(function (g) {
        g.hits.forEach(function (h) {
          var i = h.els.indexOf(h.el);
          if (i >= 0) h.els.splice(i, 1);
          var hf = h.m.hf = h.m.hf || {};
          if (z === 'head') hf.head = Math.min(hf.head == null ? Infinity : hf.head, h.el.top);
          else hf.foot = Math.max(hf.foot || 0, h.el.bottom);
        });
      });
    });
    /* the page margins now start at the body */
    models.forEach(function (m) {
      if (!m.hf || !m.margin) return;
      var rest = pageEls(m).map(function (b) { return b.el; });
      if (!rest.length) return;
      var top = Math.min.apply(null, rest.map(function (e) { return e.top; })), bottom = Math.max.apply(null, rest.map(function (e) { return e.bottom; }));
      if (m.hf.head != null) m.margin.t = clamp(Math.max(top - 2, m.hf.head + 12), 14, m.h / 3);
      if (m.hf.foot != null) m.margin.b = clamp(Math.max((m.h - bottom) * 0.5, m.h - m.hf.foot + 10), 10, m.h / 4);
    });
    return out;
  }

  async function buildDocx(models, meta, opts, report) {
    var wo = opts.word || {};
    var mode = wo.layout === 'exact' || wo.layout === 'picture' ? wo.layout : 'editable';
    report.mode = mode;
    var hf = mode !== 'picture' && wo.headersFooters !== false ? runningLines(models, opts.numPages) : null;
    var info = mode === 'picture' ? { body: 11, family: null } : classify(models);
    if (wo.fonts === 'one') info.family = wo.oneFont || 'Arial';
    var files = {}, rels = [], imgN = 0, partCT = '';
    var dx = {
      drawId: 0, ratio: 1.2, lists: {}, numXml: [], absXml: [], k: 1, fk: 1,
      hyphens: wo.hyphens !== false, lines: wo.lines === 'keep' ? 'keep' : 'join', links: wo.links !== false,
      rel: function (type, target, external) { var id = 'rId' + (rels.length + 10); rels.push('<Relationship Id="' + id + '" Type="' + type + '" Target="' + xe(target) + '"' + (external ? ' TargetMode="External"' : '') + '/>'); return id; },
      image: function (img) { imgN++; var n = 'media/image' + imgN + '.' + img.ext; files['word/' + n] = img.bytes; return dx.rel('http://schemas.openxmlformats.org/officeDocument/2006/relationships/image', n); },
      listNum: function (p) {
        if (dx.lists[p.listId]) return dx.lists[p.listId].num;
        var id = Object.keys(dx.lists).length + 1;
        dx.lists[p.listId] = { num: id, levels: {} };
        return id;
      },
      listLevel: function (p, cx0) { dx.listNum(p); var L = dx.lists[p.listId]; if (L && !L.levels[p.level || 0]) L.levels[p.level || 0] = { marker: p.marker, left: Math.max(0, p.indL || 0), hang: Math.max(0, -(p.first || 0)) }; void cx0; }
    };
    var ratios = [];
    eachPara(models, function (p) { if (p.lines.length > 1 && p.size) ratios.push(p.leading / p.size); });
    dx.ratio = clamp(median(ratios) || 1.2, 1, 1.8);
    models.forEach(function (m) { if (!m.margin) m.margin = { l: 54, r: 54, t: 54, b: 36 }; m.G = geometry(m, wo.pageSize, mode !== 'editable'); });

    /* header and footer parts (their text has no links: a part has its own relationships) */
    var refs = '', firstRefs = '', titlePg = false;
    if (hf) {
      var needFirst = (hf.head.length && !hf.head.some(function (g) { return g.page0; })) || (hf.foot.length && !hf.foot.some(function (g) { return g.page0; }));
      [['head', 'hdr', 'header'], ['foot', 'ftr', 'footer']].forEach(function (z) {
        var groups = hf[z[0]];
        if (!groups.length) return;
        var hx = Object.assign({}, dx, { links: false, k: groups[0].m.G.k, fk: mode === 'editable' ? 1 : groups[0].m.G.k });
        var xml = groups.map(function (g) {
          var p = Object.assign({}, g.el, { heading: null, listId: null, marker: null, spaceBefore: 0 });
          return wPara(p, hx, g.m.margin.l, { hdr: true, fields: g.fields, x1: g.m.w - g.m.margin.r });
        }).join('');
        var type = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/' + z[2];
        var ctype = 'application/vnd.openxmlformats-officedocument.wordprocessingml.' + z[2] + '+xml';
        files['word/' + z[2] + '1.xml'] = XML + '<w:' + z[1] + ' ' + NS_W + '>' + xml + '</w:' + z[1] + '>';
        var id = dx.rel(type, z[2] + '1.xml');
        partCT += '<Override PartName="/word/' + z[2] + '1.xml" ContentType="' + ctype + '"/>';
        refs += '<w:' + z[2] + 'Reference w:type="default" r:id="' + id + '"/>';
        if (needFirst) {
          var firstId = id;
          if (!groups.some(function (g) { return g.page0; })) {
            files['word/' + z[2] + '2.xml'] = XML + '<w:' + z[1] + ' ' + NS_W + '><w:p/></w:' + z[1] + '>';
            firstId = dx.rel(type, z[2] + '2.xml');
            partCT += '<Override PartName="/word/' + z[2] + '2.xml" ContentType="' + ctype + '"/>';
          }
          firstRefs += '<w:' + z[2] + 'Reference w:type="first" r:id="' + firstId + '"/>';
          titlePg = true;
        }
        report[z[2] + 's'] = groups.length;
      });
    }
    var firstSect = true;
    var startPut = false;
    function sectFor(m, cols, type) {
      var x = { refs: refs, header: m.hf && m.hf.head != null && isFinite(m.hf.head) ? m.hf.head : null, footer: m.hf && m.hf.foot ? m.h - m.hf.foot : null };
      if (firstSect) { x.refs = refs + firstRefs; x.titlePg = titlePg; firstSect = false; }
      /* the restart goes on the first section of the page where the numbers begin */
      if (hf && hf.start != null && !startPut && m === models[hf.startAt || 0]) { x.pgStart = hf.start; startPut = true; }
      return sectXml(m, cols, type, x);
    }

    var body = '';
    var lastSect = '';
    for (var mi = 0; mi < models.length; mi++) {
      var m = models[mi];
      if (opts.onStep) await opts.onStep(mi, models.length);
      var G = m.G;
      dx.k = G.k;
      dx.fk = mode === 'editable' ? 1 : G.k;
      var X = function (v) { return G.ox + v * G.k; }, Y = function (v) { return G.oy + v * G.k; };
      var X0 = m.margin.l, X1 = m.w - m.margin.r;
      var isLast = mi === models.length - 1;

      if (mode === 'picture') {
        /* the page as a picture behind an empty page */
        var pic = m.pageImage ? wDrawing(m.pageImage, dx, m.w * G.k, m.h * G.k, { x: G.ox, y: G.oy, behind: true }) : '';
        if (pic) report.images++;
        var sectP = sectFor(m, null, mi ? 'nextPage' : null);
        if (isLast) { lastSect = sectP; body += ANCHOR_P(pic); }
        else body += '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>' + sectP + '</w:pPr>' + pic + '</w:p>';
        m.pageImage = null;
        continue;
      }

      /* pictures beside or under text: anchored to the page */
      var floats = '';
      for (var fi = 0; fi < m.floats.length; fi++) {
        var fl = m.floats[fi];
        var img = await picBytes(m.an, fl.pic);
        if (img) { floats += wDrawing(img, dx, (fl.x1 - fl.x0) * G.k, (fl.bottom - fl.top) * G.k, { x: X(fl.x0), y: Y(fl.top), behind: fl.float === 'behind', wrap: mode === 'exact' ? 'none' : null }); report.images++; }
      }

      if (mode === 'exact') {
        /* every block where it was on the page: paragraphs in frames, tables placed on the page, pictures anchored */
        if (m.scan && m.scanImage) floats += wDrawing(m.scanImage, dx, m.w * G.k, m.h * G.k, { x: X(0), y: Y(0), behind: !(m.ocrText && wo.scanPicture === 'page'), wrap: 'none' });
        var frames = '';
        var emitExact = async function (els, cx0, cx1) {
          for (var ei = 0; ei < els.length; ei++) {
            var el = els[ei];
            if (el.type === 'p') {
              if (el.listId != null) dx.listLevel(el, cx0);
              var fw = (el.x1 - el.x0) * 1.04 + 4;
              var fx0 = el.align === 'center' ? (el.x0 + el.x1) / 2 - fw / 2 : el.align === 'right' ? el.x1 - fw : el.x0;
              var left = cx0 + (el.indL || 0);
              var fp = Object.assign({}, el, { align: el.align === 'both' && el.lines.length < 2 ? 'left' : el.align });
              frames += wPara(fp, dx, cx0, { x1: cx1, frame: { x: X(Math.max(0, fx0)), y: Y(wBox(el, dx).top), w: fw * G.k }, frameInd: el.listId != null || el.align === 'center' || el.align === 'right' ? null : { l: Math.max(0, left - fx0), first: Math.round(el.first || 0) } });
            } else if (el.type === 'table') {
              frames += wTable(el, dx, cx0, { float: { x: X(el.x0), y: Y(el.top) } }) + '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p>';
              report.tables++;
            } else if (el.type === 'img') {
              var ie = await picBytes(m.an, el.pic);
              if (!ie) continue;
              floats += wDrawing(ie, dx, (el.x1 - el.x0) * G.k, (el.bottom - el.top) * G.k, { x: X(el.x0), y: Y(el.top), wrap: 'none' });
              report.images++;
            }
          }
        };
        for (var xb = 0; xb < m.blocks.length; xb++) {
          var blx = m.blocks[xb];
          if (blx.kind === 'flow') await emitExact(blx.els || [], X0, X1);
          else { for (var xc = 0; xc < blx.cols.length; xc++) await emitExact(blx.cols[xc].els, blx.cols[xc].x0, blx.cols[xc].x1); report.columns++; }
        }
        var pageX = (floats ? ANCHOR_P(floats) : '') + frames;
        var sx = sectFor(m, null, mi ? 'nextPage' : null);
        if (isLast) { lastSect = sx; body += pageX || '<w:p/>'; }
        else body += (pageX || '') + SECT_P(sx);
        if (m.an && m.an.renders) Object.keys(m.an.renders).forEach(function (k) { release(m.an.renders[k]); });
        if (m.an && m.an.page) { try { m.an.page.cleanup(); } catch (e) {} }
        m.an = null;
        continue;
      }

      var firstOnPage = true;
      var sections = [];
      var pageXml = '';
      if (m.scan && m.scanImage) {
        var sw = m.w - m.margin.l - m.margin.r, sh = m.h - m.margin.t - m.margin.b - 4;
        var k = Math.min(sw / m.scanImage.w, sh / m.scanImage.h);
        if (m.ocrText && wo.scanPicture === 'behind') floats += wDrawing(m.scanImage, dx, m.w * G.k, m.h * G.k, { x: X(0), y: Y(0), behind: true });
        else pageXml += '<w:p><w:pPr><w:spacing w:before="0" w:after="0"/><w:jc w:val="center"/></w:pPr>' + wDrawing(m.scanImage, dx, m.scanImage.w * k * G.k, m.scanImage.h * k * G.k) + '</w:p>';
      }
      var leadUsed = false;
      /* each element is spaced from the foot of the one above, so the page keeps its vertical layout */
      var cursor = m.margin.t;
      var emitEls = async function (els, cx0, cx1, start) {
        var x = '', prevTable = false, cur = start;
        for (var ei = 0; ei < els.length; ei++) {
          var el = els[ei];
          if (el.type === 'p') {
            if (el.listId != null) dx.listLevel(el, cx0);
            /* a short line at the foot of the page (a page number, a footer) is placed where it was, out of the flow */
            var foot = el.lines.length <= 2 && el.top > m.h * 0.9 && !el.listId && !el.heading;
            if (foot) {
              var fw = (el.x1 - el.x0) * 1.12 + 8, fx0 = el.align === 'center' ? (el.x0 + el.x1) / 2 - fw / 2 : el.align === 'right' ? el.x1 - fw : el.x0;
              var fp = Object.assign({}, el, { align: el.align === 'both' ? 'left' : el.align });
              x += wPara(fp, dx, cx0, { x1: cx1, frame: { x: X(Math.max(0, fx0)), y: Y(wBox(el, dx).top), w: fw * G.k } });
              continue;
            }
            var bx = wBox(el, dx);
            x += wPara(el, dx, cx0, { x1: cx1, lead: !leadUsed ? floats : '', space: Math.max(0, bx.top - cur) });
            cur = Math.max(cur, bx.bottom);
            leadUsed = true;
            prevTable = false;
          } else if (el.type === 'table') {
            var gap = el.top - cur;
            if (prevTable || gap > 3) x += '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="' + tw(clamp(gap, 1, 200)) + '" w:lineRule="exact"/></w:pPr></w:p>';
            x += wTable(el, dx, cx0);
            cur = Math.max(cur, el.bottom);
            prevTable = true;
            report.tables++;
          } else if (el.type === 'img') {
            var im = await picBytes(m.an, el.pic);
            if (!im) continue;
            var w = el.x1 - el.x0, h = el.bottom - el.top;
            var maxW = cx1 - cx0;
            if (w > maxW) { h *= maxW / w; w = maxW; }
            var mid = (el.x0 + el.x1) / 2, centred = Math.abs(mid - (cx0 + cx1) / 2) < (cx1 - cx0) * 0.06;
            x += '<w:p><w:pPr><w:spacing w:before="' + tw(clamp(el.top - cur, 0, 400)) + '" w:after="0"/>' + (centred ? '<w:jc w:val="center"/>' : el.x0 - cx0 > 2 ? '<w:ind w:left="' + tw(Math.min(el.x0 - cx0, Math.max(0, maxW - w)) * G.k) + '"/>' : '') + SECT_MARK + '</w:pPr>' + (!leadUsed ? floats : '') + wDrawing(im, dx, w * G.k, h * G.k) + '</w:p>';
            cur = Math.max(cur, el.top + h);
            leadUsed = true;
            prevTable = false;
            report.images++;
          }
        }
        return { xml: x, end: cur };
      };
      for (var bi = 0; bi < m.blocks.length; bi++) {
        var bl = m.blocks[bi];
        if (bl.kind === 'flow') {
          var fr = await emitEls(bl.els || [], X0, X1, cursor);
          if (!fr.xml) continue;
          cursor = fr.end;
          sections.push({ xml: pageXml + fr.xml, cols: null });
          pageXml = '';
        } else {
          var cx = '', end = cursor;
          for (var ci = 0; ci < bl.cols.length; ci++) {
            var col = bl.cols[ci];
            var cr = await emitEls(col.els, col.x0, col.x1, cursor);
            var cxml = cr.xml || '<w:p/>';
            end = Math.max(end, cr.end);
            if (ci + 1 < bl.cols.length) cxml += '<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr><w:r><w:br w:type="column"/></w:r></w:p>';
            cx += cxml;
          }
          cursor = end;
          sections.push({ xml: pageXml + cx, cols: bl.cols });
          pageXml = '';
          report.columns++;
        }
      }
      if (pageXml || !sections.length) sections.push({ xml: pageXml + (leadUsed || !floats ? '' : '<w:p>' + floats + '</w:p>') || '<w:p/>', cols: null });
      else if (!leadUsed && floats) sections[0].xml = '<w:p>' + floats + '</w:p>' + sections[0].xml;
      sections.forEach(function (s, si) {
        var type = firstOnPage ? (mi ? 'nextPage' : null) : 'continuous';
        firstOnPage = false;
        var sect = sectFor(m, s.cols, type);
        var lastOfDoc = isLast && si === sections.length - 1;
        var xml = s.xml;
        if (lastOfDoc) lastSect = sect;
        else {
          /* the break joins the section's last paragraph when nothing follows it; otherwise a tiny paragraph carries it */
          var at = xml.lastIndexOf(SECT_MARK);
          var tail = at >= 0 ? xml.slice(at) : '';
          if (at >= 0 && tail.indexOf('<w:p>') < 0 && tail.indexOf('<w:p/>') < 0 && tail.indexOf('<w:tbl>') < 0 && !/<w:br w:type="column"\/>/.test(tail)) xml = xml.slice(0, at) + sect + xml.slice(at + SECT_MARK.length);
          else xml += SECT_P(sect);
        }
        body += xml.split(SECT_MARK).join('');
      });
      if (m.an && m.an.renders) Object.keys(m.an.renders).forEach(function (k) { release(m.an.renders[k]); });
      if (m.an && m.an.page) { try { m.an.page.cleanup(); } catch (e) {} }
      m.an = null;
    }
    /* numbering: one list definition per list, levels from what the PDF showed */
    var abs = '', nums = '';
    Object.keys(dx.lists).forEach(function (k) {
      var L = dx.lists[k], n = L.num;
      var lv = '';
      for (var i = 0; i < 9; i++) {
        var spec = L.levels[i];
        var mk = spec && spec.marker;
        var left = spec ? tw(spec.left) : 720 + 360 * i, hang = spec ? tw(spec.hang || 18) : 360;
        if (mk && mk.kind === 'number') lv += '<w:lvl w:ilvl="' + i + '"><w:start w:val="' + Math.max(1, mk.val | 0) + '"/><w:numFmt w:val="' + mk.fmt + '"/><w:lvlText w:val="' + xe(mk.text.replace('%1', '%' + (i + 1))) + '"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="' + left + '" w:hanging="' + hang + '"/></w:pPr></w:lvl>';
        else lv += '<w:lvl w:ilvl="' + i + '"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="' + xe(mk ? mk.ch : ['\u2022', '\u25E6', '\u25AA'][i % 3]) + '"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="' + left + '" w:hanging="' + hang + '"/></w:pPr><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/></w:rPr></w:lvl>';
      }
      abs += '<w:abstractNum w:abstractNumId="' + n + '"><w:multiLevelType w:val="hybridMultilevel"/>' + lv + '</w:abstractNum>';
      nums += '<w:num w:numId="' + n + '"><w:abstractNumId w:val="' + n + '"/></w:num>';
      report.lists++;
    });
    var doc = XML + '<w:document ' + NS_W + '><w:body>' + body + (lastSect || sectXml({ w: 612, h: 792, margin: { l: 72, r: 72, t: 72, b: 72 } }, null, null)) + '</w:body></w:document>';
    var fam = xe(info.family || 'Arial');
    var lang = langOf(opts.lang);
    var hs = '';
    for (var hl = 1; hl <= 6; hl++) hs += '<w:style w:type="paragraph" w:styleId="Heading' + hl + '"><w:name w:val="heading ' + hl + '"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:outlineLvl w:val="' + (hl - 1) + '"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>';
    var styles = XML + '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="' + fam + '" w:hAnsi="' + fam + '" w:cs="' + fam + '" w:eastAsia="' + fam + '"/><w:sz w:val="' + Math.round(info.body * 2) + '"/><w:szCs w:val="' + Math.round(info.body * 2) + '"/>' +
      '<w:lang w:val="' + lang.val + '"' + (lang.eastAsia ? ' w:eastAsia="' + lang.eastAsia + '"' : '') + (lang.bidi ? ' w:bidi="' + lang.bidi + '"' : '') + '/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' + hs +
      '<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:uiPriority w:val="34"/><w:qFormat/></w:style>' +
      '<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/></w:style>' +
      '<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:basedOn w:val="DefaultParagraphFont"/><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style>' +
      '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>' +
      '<w:style w:type="numbering" w:default="1" w:styleId="NoList"><w:name w:val="No List"/><w:uiPriority w:val="99"/><w:semiHidden/></w:style></w:styles>';
    var numbering = XML + '<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' + abs + nums + '</w:numbering>';
    var settings = XML + '<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:zoom w:percent="100"/><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>';
    var docRels = XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>' + rels.join('') + '</Relationships>';
    var ct = XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>' + partCT + PROPS_CT + '</Types>';
    var pkgRels = XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' + PROPS_RELS + '</Relationships>';
    files['[Content_Types].xml'] = ct;
    files['_rels/.rels'] = pkgRels;
    files['word/document.xml'] = doc;
    files['word/styles.xml'] = styles;
    files['word/numbering.xml'] = numbering;
    files['word/settings.xml'] = settings;
    files['word/_rels/document.xml.rels'] = docRels;
    props(files, meta, 'Microsoft Office Word');
    report.headings = 0;
    eachPara(models, function (p) { if (p.heading) report.headings++; });
    return zipUp(files, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  }
  var PROPS_CT = '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>';
  var PROPS_RELS = '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>';
  function props(files, meta, app) {
    var now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    files['docProps/core.xml'] = XML + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      '<dc:title>' + xe((meta.title || '').slice(0, 200)) + '</dc:title>' + (meta.author ? '<dc:creator>' + xe(String(meta.author).slice(0, 200)) + '</dc:creator>' : '') +
      '<dcterms:created xsi:type="dcterms:W3CDTF">' + now + '</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">' + now + '</dcterms:modified></cp:coreProperties>';
    files['docProps/app.xml'] = XML + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>' + app + '</Application></Properties>';
  }
  function zipUp(files, mime) {
    return zipLib().then(function (Z) {
      var z = new Z();
      Object.keys(files).forEach(function (k) { z.file(k, files[k], { binary: typeof files[k] !== 'string' }); });
      return z.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 }, mimeType: mime });
    });
  }

  /* =====================================================================
     4. Excel (.xlsx) and CSV: typed cells, formats, fonts, alignment, borders, merged headers, widths, frozen header row and filter
     ===================================================================== */
  var MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  function serial(y, m, dd) {
    if (m < 1 || m > 12 || dd < 1 || dd > 31 || y < 1900 || y > 9999) return null;
    var t = Date.UTC(y, m - 1, dd);
    var back = new Date(t);
    if (back.getUTCDate() !== dd || back.getUTCMonth() !== m - 1) return null;
    return (t - Date.UTC(1899, 11, 30)) / 86400000;
  }
  function yr(s) { var y = +s; return s.length === 2 ? (y < 50 ? 2000 + y : 1900 + y) : y; }
  var CUR = { '$': '"$"', '€': '"€"', '£': '"£"', '¥': '"¥"', '₹': '"₹"', 'USD': '"USD "', 'EUR': '"EUR "', 'GBP': '"GBP "', 'INR': '"INR "', 'RS': '"Rs "', 'RS.': '"Rs "' };
  /* one column's conventions: decimal comma, and day-first or month-first dates. loc: { numberStyle, dateOrder } set by the
     person overrides the guess ('1,234.56' | '1.234,56' | '1 234,56', 'dmy' | 'mdy') */
  function columnStyle(vals, loc) {
    var comma = 0, dot = 0, dmy = 0, mdy = 0, amb = 0, space = 0;
    vals.forEach(function (v) {
      v = String(v || '').trim();
      if (/^[-+(]?\D{0,4}\d{1,3}(\.\d{3})+,\d+\D{0,4}$|^[-+(]?\D{0,4}\d+,\d{1,2}\D{0,4}$/.test(v)) comma++;
      /* "1.250" is a thousand and a quarter in German and one and a quarter in English: no vote either way */
      if (/^[-+(]?\D{0,4}\d{1,3}(\.\d{3})+\D{0,4}$/.test(v)) amb++;
      else if (/^[-+(]?\D{0,4}\d{1,3}(,\d{3})+(\.\d+)?\D{0,4}$|^[-+(]?\D{0,4}\d+\.\d+\D{0,4}$/.test(v)) dot++;
      if (/^[-+(]?\D{0,4}\d{1,3}( \d{3})+(,\d+)?\D{0,4}$/.test(v)) space++;
      var m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2}|\d{4})$/.exec(v);
      if (m) { if (+m[1] > 12) dmy++; else if (+m[2] > 12) mdy++; }
    });
    var lang = (global.navigator && navigator.language) || 'en-GB';
    var cs = { comma: comma > dot, dmy: dmy > mdy || (dmy === mdy && !/^en-US/i.test(lang)) };
    /* French and Swiss amounts: "1 234,56" */
    if (space && space >= dot) { cs.comma = true; cs.space = true; }
    /* only dotted thousands in the column: the device's own decimal sign decides, and with a decimal point they stay text
       (a wrong value hidden behind a 0.000 format is worse than text) */
    else if (amb && !comma && !dot) {
      var decComma = false;
      try { decComma = (1.5).toLocaleString(lang).indexOf(',') >= 0; } catch (e) { /* keep the point */ }
      if (decComma) cs.comma = true; else cs.ambDot = true;
    }
    loc = loc || {};
    if (/^1/.test(loc.numberStyle || '')) cs.ambDot = false;   /* the person said which style */
    if (loc.numberStyle === '1,234.56') { cs.comma = false; cs.space = false; }
    else if (loc.numberStyle === '1.234,56') { cs.comma = true; cs.space = false; }
    else if (loc.numberStyle === '1 234,56') { cs.comma = true; cs.space = true; }
    if (loc.dateOrder === 'dmy' || loc.dateOrder === 'mdy') { cs.dmy = loc.dateOrder === 'dmy'; cs.fixedDates = true; }
    return cs;
  }
  function typeCell(raw, cs) {
    var s = String(raw == null ? '' : raw).replace(/[  ]/g, ' ').trim();
    if (!s) return null;
    var m;
    /* dates */
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) { var v1 = serial(+m[1], +m[2], +m[3]); if (v1 != null) return { t: 'n', v: v1, fmt: 'yyyy-mm-dd' }; }
    if ((m = /^(\d{1,2})([\/.\-])(\d{1,2})\2(\d{2}|\d{4})$/.exec(s))) {
      var a = +m[1], b = +m[3], y = yr(m[4]);
      var v2 = cs.dmy ? serial(y, b, a) : serial(y, a, b);
      if (v2 == null && !cs.fixedDates) v2 = cs.dmy ? serial(y, a, b) : serial(y, b, a);
      var sep = m[2] === '.' ? '.' : m[2] === '-' ? '-' : '/';
      if (v2 != null) return { t: 'n', v: v2, fmt: (cs.dmy ? 'dd' + sep + 'mm' : 'mm' + sep + 'dd') + sep + (m[4].length === 2 ? 'yy' : 'yyyy') };
    }
    if ((m = /^(\d{1,2})[\s\-]([A-Za-z]{3,9})\.?[\s\-,]+(\d{4})$/.exec(s))) { var mo = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()); if (mo >= 0) { var v3 = serial(+m[3], mo + 1, +m[1]); if (v3 != null) return { t: 'n', v: v3, fmt: 'd mmm yyyy' }; } }
    if ((m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/.exec(s))) { var mo2 = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()); if (mo2 >= 0) { var v4 = serial(+m[3], mo2 + 1, +m[2]); if (v4 != null) return { t: 'n', v: v4, fmt: 'mmm d, yyyy' }; } }
    /* numbers: currency, percent, negatives in brackets */
    var neg = false, cur = null, pct = false, t = s;
    if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1).trim(); }
    if (/^[-−]/.test(t)) { neg = !neg; t = t.slice(1).trim(); }
    var cm = /^([$€£¥₹]|USD|EUR|GBP|INR|Rs\.?)\s?/i.exec(t) || null;
    if (cm) { cur = cm[1].toUpperCase(); t = t.slice(cm[0].length); }
    else { var cm2 = /\s?([$€£¥₹]|USD|EUR|GBP|INR)$/i.exec(t); if (cm2) { cur = cm2[1].toUpperCase(); t = t.slice(0, -cm2[0].length); } }
    if (/^[-−]/.test(t)) { neg = !neg; t = t.slice(1).trim(); }
    if (/%$/.test(t)) { pct = true; t = t.slice(0, -1).trim(); }
    if (cs.ambDot && /^\d{1,3}(\.\d{3})+$/.test(t)) return { t: 's', v: s };
    var grp = cs.space ? ' ' : cs.comma ? '.' : ',', dec = cs.comma ? ',' : '.';
    var re = cs.space ? /^(\d{1,3}( \d{3})+|\d+)(,\d+)?$/ : cs.comma ? /^(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/ : /^(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/;
    if (!re.test(t)) return { t: 's', v: s };
    var intPart = t.split(dec)[0];
    if (/^0\d/.test(intPart) && !cur && !pct) return { t: 's', v: s }; /* an ID with leading zeros */
    if (intPart.replace(/\D/g, '').length > 15) return { t: 's', v: s };
    var hasGrp = intPart.indexOf(grp) >= 0;
    var decs = t.indexOf(dec) >= 0 ? t.split(dec)[1].length : 0;
    var n = Number(t.split(grp).join('').replace(dec, '.'));
    if (!isFinite(n)) return { t: 's', v: s };
    if (neg) n = -n;
    var base = (hasGrp || cur ? '#,##0' : '0') + (decs ? '.' + new Array(decs + 1).join('0') : '');
    if (pct) return { t: 'n', v: n / 100, fmt: base.replace('#,##', '') + '%' };
    if (cur) { var sym = CUR[cur] || CUR[cur.replace('.', '')] || ''; return { t: 'n', v: n, fmt: sym + base + (/\(/.test(s) ? ';(' + sym + base + ')' : '') }; }
    return { t: 'n', v: n, fmt: base === '0' ? null : base + (/^\(.*\)$/.test(s) ? ';(' + base + ')' : '') };
  }
  function colName(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }

  /* the look of most of the text in a set of items: family, size, bold, italic, colour */
  function mainStyle(items) {
    var w = {}, best = null, n = -1;
    items.forEach(function (it) {
      if (!it.str || !/\S/.test(it.str)) return;
      var k = [it.fam, Math.round(it.size * 2) / 2, !!it.bold, !!it.italic, it.color].join('|');
      w[k] = (w[k] || 0) + it.str.length;
      if (w[k] > n) { n = w[k]; best = it; }
    });
    return best ? { fam: best.fam || null, size: Math.round(best.size * 2) / 2, bold: !!best.bold, italic: !!best.italic, color: best.color && best.color !== 'pattern' ? best.color : '000000' } : null;
  }
  /* where text sits across a cell: left, centred or right */
  function alignIn(lines, x0, x1) {
    if (!lines.length) return null;
    var w = x1 - x0, mid = (x0 + x1) / 2;
    if (lines.every(function (l) { return Math.abs((l.x0 + l.x1) / 2 - mid) < Math.max(2, w * 0.06); }) && lines.some(function (l) { return l.x0 - x0 > 4; })) return 'center';
    if (lines.every(function (l) { return x1 - l.x1 < Math.max(4, w * 0.08) && l.x0 - x0 > Math.max(6, w * 0.15); })) return 'right';
    return 'left';
  }

  /* a table (ruled or borderless) → rows of cells with merges, styles and borders */
  function tableGrid(t) {
    var rows = [], merges = [], widthsPt = [];
    if (t.ruled) {
      for (var r = 0; r < t.nR; r++) rows.push(new Array(t.nC).fill(null));
      t.cells.forEach(function (c) {
        var b = c.border || {};
        rows[c.r][c.c] = { text: c.lines.map(function (l) { return l.text; }).join('\n'), bold: c.bold || (c.r < (t.headerRows || 0)), fill: c.fill || null, wrap: c.lines.length > 1, border: true,
          sides: { top: b.top, bottom: b.bottom, left: b.left, right: b.right }, font: mainStyle(c.items), align: alignIn(c.lines, c.box.x0, c.box.x1) };
        if (c.span > 1 || c.rowSpan > 1) {
          merges.push({ r: c.r, c: c.c, r2: c.r + c.rowSpan - 1, c2: c.c + c.span - 1 });
          /* the covered cells carry the outer borders and shading of the merged cell */
          for (var rr = c.r; rr < c.r + c.rowSpan; rr++) for (var cc = c.c; cc < c.c + c.span; cc++) {
            if (rr === c.r && cc === c.c) continue;
            rows[rr][cc] = { text: '', blank: true, fill: c.fill || null, border: true, sides: { top: rr === c.r ? b.top : null, bottom: rr === c.r + c.rowSpan - 1 ? b.bottom : null, left: cc === c.c ? b.left : null, right: cc === c.c + c.span - 1 ? b.right : null } };
          }
        }
      });
      for (var i = 0; i < t.nC; i++) widthsPt.push(t.xs[i + 1] - t.xs[i]);
    } else {
      t.rows.forEach(function (row, ri) { rows.push(row.map(function (v) { return v ? { text: v, bold: t.header && ri === 0, border: false } : null; })); });
      (t.merges || []).forEach(function (g) {
        merges.push({ r: g.r, c: g.c, r2: g.r, c2: g.c + g.span - 1 });
        if (rows[g.r] && rows[g.r][g.c]) rows[g.r][g.c].align = 'center';
      });
      for (var j = 0; j < t.xs.length - 1; j++) widthsPt.push(t.xs[j + 1] - t.xs[j]);
      /* each cell's look: the first unused item of its column whose text starts the cell */
      var its = (t.items || []).slice().sort(function (a, b) { return a.y - b.y || a.x0 - b.x0; });
      (t.columns || []).forEach(function (col, ci) {
        var inCol = its.filter(function (it) { var cx = (it.x0 + it.x1) / 2; return cx >= col.x0 - 2 && cx <= col.x1 + 2; });
        var at = 0;
        rows.forEach(function (row) {
          var cell = row[ci];
          if (!cell) return;
          for (var k = at; k < Math.min(inCol.length, at + 8); k++) {
            var s = inCol[k].str.trim();
            if (s && cell.text.indexOf(s) === 0) {
              var it = inCol[k];
              cell.font = mainStyle([it]);
              if (!cell.align) cell.align = Math.abs(it.x1 - col.x1) < 2 && it.x0 - col.x0 > 2 ? 'right' : Math.abs((it.x0 + it.x1) / 2 - (col.x0 + col.x1) / 2) < 2 && it.x0 - col.x0 > 2 ? 'center' : 'left';
              at = k + 1;
              break;
            }
          }
        });
      });
    }
    var cols = t.ruled ? t.xs.slice(0, -1).map(function (x, i) { return { x0: x, x1: t.xs[i + 1] }; }) : (t.columns || []);
    return { rows: rows, merges: merges, widthsPt: widthsPt, header: !!t.header, hrows: t.ruled ? (t.headerRows || 0) : (t.header ? 1 : 0), cols: cols };
  }
  function cellFonts(o) { return o && (o.fam || o.size || o.italic || (o.color && o.color !== '000000')); }
  /* sheets → .xlsx. xo: { formatting } */
  function buildXlsx(sheets, meta, xo) {
    xo = xo || {};
    var formatting = xo.formatting !== false;
    var strings = [], sIdx = {};
    function si(s) { if (sIdx[s] == null) { sIdx[s] = strings.length; strings.push(s); } return sIdx[s]; }
    var fmts = [], fmtId = {};
    function nf(code) { if (!code) return 0; if (fmtId[code] == null) { fmtId[code] = 164 + fmts.length; fmts.push(code); } return fmtId[code]; }
    var fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'], fillId = {};
    function fl(c) { if (!c) return 0; if (fillId[c] == null) { fillId[c] = fills.length; fills.push('<fill><patternFill patternType="solid"><fgColor rgb="FF' + c + '"/><bgColor indexed="64"/></patternFill></fill>'); } return fillId[c]; }
    var fonts = ['<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>', '<font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font>'], fontId = {};
    function fo(f, bold) {
      if (!cellFonts(f)) return bold || (f && f.bold) ? 1 : 0;
      var b = !!(bold || f.bold), sz = clamp(Math.round((f.size || 11) * 2) / 2, 6, 72);
      var key = [f.fam || 'Calibri', sz, b, !!f.italic, f.color || '000000'].join('|');
      if (fontId[key] == null) {
        fontId[key] = fonts.length;
        fonts.push('<font>' + (b ? '<b/>' : '') + (f.italic ? '<i/>' : '') + '<sz val="' + sz + '"/>' + (f.color && f.color !== '000000' ? '<color rgb="FF' + f.color + '"/>' : '') + '<name val="' + xe(f.fam || 'Calibri') + '"/><family val="2"/></font>');
      }
      return fontId[key];
    }
    var borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>', '<border><left style="thin"><color rgb="FFBFBFBF"/></left><right style="thin"><color rgb="FFBFBFBF"/></right><top style="thin"><color rgb="FFBFBFBF"/></top><bottom style="thin"><color rgb="FFBFBFBF"/></bottom><diagonal/></border>'], borderId = {};
    function side(tag, b) {
      if (!b) return '<' + tag + '/>';
      var st = b.w > 2 ? 'thick' : b.w > 1.1 ? 'medium' : 'thin';
      return '<' + tag + ' style="' + st + '"><color rgb="FF' + (b.c && b.c !== 'pattern' ? b.c : '000000') + '"/></' + tag + '>';
    }
    function bo(cell) {
      if (!cell.sides) return cell.border ? 1 : 0;
      var S = cell.sides, x = '<border>' + side('left', S.left) + side('right', S.right) + side('top', S.top) + side('bottom', S.bottom) + '<diagonal/></border>';
      if (x === borders[0]) return 0;
      if (borderId[x] == null) { borderId[x] = borders.length; borders.push(x); }
      return borderId[x];
    }
    var xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'], xfId = {};
    function xf(o) {
      var key = [o.num || 0, o.font || 0, o.fill || 0, o.border || 0, o.wrap ? 1 : 0, o.align || ''].join('|');
      if (xfId[key] == null) {
        xfId[key] = xfs.length;
        var al = o.wrap || o.align ? '<alignment' + (o.align ? ' horizontal="' + o.align + '"' : '') + (o.wrap ? ' vertical="top" wrapText="1"' : '') + '/>' : '';
        xfs.push('<xf numFmtId="' + (o.num || 0) + '" fontId="' + (o.font || 0) + '" fillId="' + (o.fill || 0) + '" borderId="' + (o.border || 0) + '" xfId="0"' +
          (o.num ? ' applyNumberFormat="1"' : '') + (o.font ? ' applyFont="1"' : '') + (o.fill ? ' applyFill="1"' : '') + (o.border ? ' applyBorder="1"' : '') +
          (al ? ' applyAlignment="1">' + al + '</xf>' : '/>'));
      }
      return xfId[key];
    }
    var files = {};
    var used = {};
    var names = [];
    var sheetXml = sheets.map(function (sh, n) {
      var name = String(sh.name || ('Sheet ' + (n + 1))).replace(/[\\\/?*\[\]:]/g, ' ').replace(/^'|'$/g, '').slice(0, 31).trim() || 'Sheet';
      var base = name, k = 2;
      while (used[name.toLowerCase()]) { name = base.slice(0, 27) + ' (' + (k++) + ')'; }
      used[name.toLowerCase()] = 1;
      sh.finalName = name;
      var rowsX = '', maxC = 0, widths = [];
      sh.rows.forEach(function (row, r) {
        if (!row) return;
        var cx = '';
        row.forEach(function (cell, c) {
          if (!cell) return;
          var ref = colName(c) + (r + 1);
          maxC = Math.max(maxC, c + 1);
          var ty = cell.typed;
          var isN = ty && ty.t === 'n';
          var style = formatting ? { font: fo(cell.font, cell.bold), fill: fl(cell.fill), border: bo(cell), wrap: cell.wrap,
            align: cell.align && cell.align !== (isN ? 'right' : 'left') ? cell.align : null } : { wrap: cell.wrap };
          if (cell.blank) { var bs = xf(style); if (bs) cx += '<c r="' + ref + '" s="' + bs + '"/>'; return; }
          var len = String(cell.text || '').split('\n').reduce(function (a, l) { return Math.max(a, l.length); }, 0);
          widths[c] = Math.max(widths[c] || 0, Math.min(60, len + 2));
          if (isN) { style.num = nf(ty.fmt); cx += '<c r="' + ref + '" s="' + xf(style) + '"><v>' + ty.v + '</v></c>'; }
          else cx += '<c r="' + ref + '" s="' + xf(style) + '" t="s"><v>' + si(String(cell.text)) + '</v></c>';
        });
        rowsX += '<row r="' + (r + 1) + '">' + cx + '</row>';
      });
      (sh.widthsPt || []).forEach(function (w, c) { if (w) widths[c] = Math.max(widths[c] || 0, Math.min(80, w / 5.6)); });
      var cols = widths.map(function (w, c) { return w ? '<col min="' + (c + 1) + '" max="' + (c + 1) + '" width="' + Math.max(6, Math.round(w * 10) / 10) + '" customWidth="1"/>' : ''; }).join('');
      var view = sh.freeze ? '<sheetViews><sheetView workbookViewId="0"' + (n === 0 ? ' tabSelected="1"' : '') + '><pane ySplit="' + sh.freeze + '" topLeftCell="A' + (sh.freeze + 1) + '" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A' + (sh.freeze + 1) + '" sqref="A' + (sh.freeze + 1) + '"/></sheetView></sheetViews>'
        : '<sheetViews><sheetView workbookViewId="0"' + (n === 0 ? ' tabSelected="1"' : '') + '/></sheetViews>';
      var merges = (sh.merges || []).map(function (g) { return '<mergeCell ref="' + colName(g.c) + (g.r + 1) + ':' + colName(g.c2) + (g.r2 + 1) + '"/>'; });
      var dim = maxC ? '<dimension ref="A1:' + colName(maxC - 1) + Math.max(1, sh.rows.length) + '"/>' : '';
      var F = sh.filter && sh.filter.r1 > sh.filter.r0 ? sh.filter : null;
      var fref = F ? colName(F.c0) + (F.r0 + 1) + ':' + colName(F.c1) + (F.r1 + 1) : '';
      if (F) names.push('<definedName name="_xlnm._FilterDatabase" localSheetId="' + n + '" hidden="1">' + xe("'" + name.replace(/'/g, "''") + "'!$" + colName(F.c0) + '$' + (F.r0 + 1) + ':$' + colName(F.c1) + '$' + (F.r1 + 1)) + '</definedName>');
      return XML + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' + dim + view +
        '<sheetFormatPr defaultRowHeight="15"/>' + (cols ? '<cols>' + cols + '</cols>' : '') + '<sheetData>' + rowsX + '</sheetData>' + (F ? '<autoFilter ref="' + fref + '"/>' : '') +
        (merges.length ? '<mergeCells count="' + merges.length + '">' + merges.join('') + '</mergeCells>' : '') + '<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/></worksheet>';
    });
    if (!sheets.length) return Promise.reject(new Error('Nothing to put in a spreadsheet'));
    sheetXml.forEach(function (x, i) { files['xl/worksheets/sheet' + (i + 1) + '.xml'] = x; });
    files['xl/workbook.xml'] = XML + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="16000" windowHeight="9000"/></bookViews><sheets>' +
      sheets.map(function (sh, i) { return '<sheet name="' + xe(sh.finalName) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets>' + (names.length ? '<definedNames>' + names.join('') + '</definedNames>' : '') + '</workbook>';
    files['xl/_rels/workbook.xml.rels'] = XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      sheets.map(function (_, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') +
      '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId' + (sheets.length + 2) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>';
    files['xl/sharedStrings.xml'] = XML + '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="' + strings.length + '" uniqueCount="' + strings.length + '">' +
      strings.map(function (s) { return '<si><t xml:space="preserve">' + xe(s) + '</t></si>'; }).join('') + '</sst>';
    files['xl/styles.xml'] = XML + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      (fmts.length ? '<numFmts count="' + fmts.length + '">' + fmts.map(function (f, i) { return '<numFmt numFmtId="' + (164 + i) + '" formatCode="' + xe(f) + '"/>'; }).join('') + '</numFmts>' : '') +
      '<fonts count="' + fonts.length + '">' + fonts.join('') + '</fonts>' +
      '<fills count="' + fills.length + '">' + fills.join('') + '</fills>' +
      '<borders count="' + borders.length + '">' + borders.join('') + '</borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="' + xfs.length + '">' + xfs.join('') + '</cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    files['[Content_Types].xml'] = XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      sheets.map(function (_, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>' + PROPS_CT + '</Types>';
    files['_rels/.rels'] = XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' + PROPS_RELS + '</Relationships>';
    props(files, meta, 'Microsoft Excel');
    return zipUp(files, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }
  /* typed cells: each column's conventions decide decimal commas and date order (unless the person chose them) */
  function typeGrid(g, typed, loc) {
    var nC = g.rows.reduce(function (m, r) { return Math.max(m, r ? r.length : 0); }, 0);
    for (var c = 0; c < nC; c++) {
      var vals = g.rows.slice(g.hrows || 0).map(function (r) { return r && r[c] && !r[c].blank && r[c].text; }).filter(Boolean);
      var cs = columnStyle(vals, loc);
      g.rows.forEach(function (r, ri) {
        var cell = r && r[c];
        if (!cell || cell.blank) return;
        if (!typed || ri < (g.hrows || 0) || /\n/.test(cell.text)) { cell.typed = { t: 's', v: cell.text }; return; }
        cell.typed = typeCell(cell.text, cs) || { t: 's', v: cell.text };
      });
    }
    return g;
  }

  /* the person's choices from the table preview: { include, header (index of the last header row, -1 for none), cells: [[text]] } */
  function editGrid(g, sel) {
    if (sel.cells && Array.isArray(sel.cells)) {
      var nR = sel.cells.length, nC = sel.cells.reduce(function (m, r) { return Math.max(m, (r || []).length); }, 0);
      var same = nR === g.rows.length && g.rows.every(function (r) { return r && r.length === nC; });
      var rows = [];
      for (var r = 0; r < nR; r++) {
        rows.push([]);
        for (var c = 0; c < nC; c++) {
          var v = sel.cells[r] && sel.cells[r][c] != null ? String(sel.cells[r][c]).slice(0, 32000) : '';
          var old = g.rows[r] && g.rows[r][c];
          if (old && old.blank && same) { rows[r].push(old); continue; }
          rows[r].push(v ? Object.assign({}, old && !old.blank ? old : { border: false }, { text: v, wrap: /\n/.test(v), blank: false, typed: null }) : (old && same ? Object.assign({}, old, { text: '', blank: true }) : null));
        }
      }
      g.rows = rows;
      if (!same) g.merges = [];
    }
    if (sel.header != null) {
      var h = sel.header === true ? 0 : sel.header === false ? -1 : +sel.header;
      if (!isFinite(h)) h = -1;
      h = clamp(Math.round(h), -1, Math.max(-1, g.rows.length - 2));
      g.hrows = h + 1;
      g.header = h >= 0;
      g.rows.forEach(function (row, ri) { (row || []).forEach(function (cell) { if (cell) cell.bold = ri <= h ? true : !!(cell.font && cell.font.bold); }); });
    }
    return g;
  }
  /* a table that carries on over the next page with the same columns (its header repeated) is one table */
  function joinGrids(list) {
    var out = [];
    list.forEach(function (e) {
      var prev = out[out.length - 1];
      var same = prev && e.page === prev.pages[prev.pages.length - 1] + 1 && prev.g.cols.length && prev.g.cols.length === e.g.cols.length &&
        prev.g.cols.every(function (c, i) { return Math.abs(c.x0 - e.g.cols[i].x0) < 8 || Math.abs(c.x1 - e.g.cols[i].x1) < 8; });
      if (!same) { out.push(Object.assign({}, e, { pages: [e.page] })); return; }
      var key = function (r) { return (r || []).map(function (c) { return c && !c.blank ? c.text : ''; }).join('\u0001'); };
      var rows = e.g.rows, skip = 0, hr = prev.g.hrows || 0;
      if (prev.g.header && hr && rows.length > hr) {
        var rep = true;
        for (var i = 0; i < hr; i++) if (key(rows[i]) !== key(prev.g.rows[i])) rep = false;
        if (rep) skip = hr;
      }
      var off = prev.g.rows.length - skip;
      prev.g.rows = prev.g.rows.concat(rows.slice(skip));
      e.g.merges.forEach(function (m) { if (m.r >= skip) prev.g.merges.push({ r: m.r + off, c: m.c, r2: m.r2 + off, c2: m.c2 }); });
      prev.pages.push(e.page);
    });
    return out;
  }
  /* the page's lines that are not in a table, each one row of text pieces */
  function outsideRows(m) {
    var its = (m.allItems || []).filter(function (i) {
      if (i.rot || i.inv) return false;
      var cx = (i.x0 + i.x1) / 2, cy = i.y - i.size * 0.3;
      return !m.tables.some(function (t) { return cx > t.x0 - 1 && cx < t.x1 + 1 && cy > t.top - 1 && cy < t.bottom + 1; });
    });
    return rowsOf(its).map(function (r) { return { y: r.y, cells: fragsOf(r).map(function (f) { return { text: f.text }; }) }; });
  }
  function stack(parts) {
    var rows = [], merges = [], widths = [], n = 0;
    parts.forEach(function (p) {
      if (p.g) {
        if (rows.length) rows.push(null);
        var off = rows.length;
        p.g.rows.forEach(function (r) { rows.push(r); });
        p.g.merges.forEach(function (mg) { merges.push({ r: mg.r + off, c: mg.c, r2: mg.r2 + off, c2: mg.c2 }); });
        p.g.widthsPt.forEach(function (w, c) { widths[c] = Math.max(widths[c] || 0, w); });
        p.off = off;
        n++;
      } else rows.push(p.cells);
    });
    return { rows: rows, merges: merges, widthsPt: widths, tables: n };
  }
  /* the frozen header and filter of a sheet that holds one table */
  function headOf(e, off, xo) {
    var g = e.g, hr = g.header ? g.hrows || 0 : 0;
    if (!hr || xo.freeze === false) return { freeze: 0, filter: null };
    var nC = g.rows.reduce(function (m, r) { return Math.max(m, r ? r.length : 0); }, 0);
    return { freeze: off ? 0 : hr, filter: g.rows.length > hr ? { r0: off + hr - 1, r1: off + g.rows.length - 1, c0: 0, c1: Math.max(0, nC - 1) } : null };
  }
  function sheetsFrom(models, xo, report) {
    xo = xo || {};
    var loc = { numberStyle: xo.numberStyle, dateOrder: xo.dateOrder };
    var sel = {}, chosen = (Array.isArray(xo.tables) ? xo.tables : []).filter(function (s) { return s && s.id; });
    chosen.forEach(function (s) { sel[s.id] = s; });
    /* a choice made in the preview finds its table by page and place (words read inside a picture at export time can add
       a table above it and shift the numbers); by number when the choice has no place */
    var overlap = function (a, t) { var w = Math.min(a.x + a.w, t.x1) - Math.max(a.x, t.x0), hh = Math.min(a.y + a.h, t.bottom) - Math.max(a.y, t.top); return w > 0 && hh > 0 ? w * hh / Math.max(1e-6, Math.min(a.w * a.h, (t.x1 - t.x0) * (t.bottom - t.top))) : 0; };
    var choiceFor = function (m, t) {
      var placed = chosen.filter(function (s) { return s.box && s.page === m.index; });
      if (!placed.length) return sel[t.id];
      var best = null, bo = 0.5;
      placed.forEach(function (s) { var o = overlap(s.box, t); if (o > bo) { bo = o; best = s; } });
      return best;
    };
    var list = [];
    models.forEach(function (m) {
      m.tables.forEach(function (t) {
        var s = choiceFor(m, t);
        if (s && s.include === false) return;
        var g = tableGrid(t);
        if (s) editGrid(g, s);
        list.push({ t: t, g: g, page: m.index, id: t.id });
      });
    });
    var total = models.reduce(function (n, m) { return n + m.tables.length; }, 0);
    if (Array.isArray(xo.tables) && total && !list.length) { var e0 = new Error('Choose a table to export'); e0.code = 'none-chosen'; throw e0; }
    list.sort(function (a, b) { return a.page - b.page || a.t.top - b.t.top; });
    if (xo.joinPages !== false) list = joinGrids(list);
    else list.forEach(function (e) { e.pages = [e.page]; });
    list.forEach(function (e) { typeGrid(e.g, xo.typed !== false, loc); });
    report.tables = list.length;
    var text = xo.textOutside ? models.map(function (m) { return { page: m.index, rows: outsideRows(m) }; }) : [];
    var sheets = [];
    if (xo.sheets === 'page' || xo.sheets === 'one') {
      var groups = [];
      var byPage = {};
      list.forEach(function (e) { (byPage[e.page] = byPage[e.page] || []).push(e); });
      models.forEach(function (m) {
        var parts = (byPage[m.index] || []).map(function (e) { return { y: e.t.top, g: e.g, e: e }; });
        var tx = text.filter(function (x) { return x.page === m.index; })[0];
        if (tx) tx.rows.forEach(function (r) { parts.push({ y: r.y, cells: typeGrid({ rows: [r.cells], hrows: 0 }, xo.typed !== false, loc).rows[0] }); });
        parts.sort(function (a, b) { return a.y - b.y; });
        if (parts.length) groups.push({ page: m.index, parts: parts });
      });
      var emit = function (name, parts) {
        var st = stack(parts);
        var tabs = parts.filter(function (p) { return p.g; });
        var hd = tabs.length === 1 ? headOf(tabs[0].e, tabs[0].off, xo) : { freeze: 0, filter: null };
        sheets.push({ name: name, rows: st.rows, merges: st.merges, widthsPt: st.widthsPt, freeze: hd.freeze, filter: hd.filter });
      };
      if (xo.sheets === 'page') groups.forEach(function (g) { emit('Page ' + (g.page + 1), g.parts); });
      else if (groups.length) emit('Tables', [].concat.apply([], groups.map(function (g) { return g.parts; })));
    } else {
      var perPage = {};
      list.forEach(function (e) {
        perPage[e.page] = (perPage[e.page] || 0) + 1;
        var pages = e.pages && e.pages.length > 1 ? 'Pages ' + (e.pages[0] + 1) + '-' + (e.pages[e.pages.length - 1] + 1) : 'Page ' + (e.page + 1);
        var hd = headOf(e, 0, xo);
        sheets.push({ name: pages + ' table ' + perPage[e.page], rows: e.g.rows, merges: e.g.merges, widthsPt: e.g.widthsPt, freeze: hd.freeze, filter: hd.filter, id: e.id });
      });
      var other = [];
      text.forEach(function (x) { x.rows.forEach(function (r) { other.push([{ text: 'Page ' + (x.page + 1), bold: true }].concat(r.cells)); }); });
      if (other.length && sheets.length) sheets.push({ name: 'Other text', rows: typeGrid({ rows: other, hrows: 0 }, xo.typed !== false, loc).rows, merges: [], widthsPt: [], freeze: 0 });
    }
    if (!sheets.length) {
      /* no tables: each page's text, one row per line and one cell per block of text */
      models.forEach(function (m) {
        var rows = [];
        rowsOf((m.allItems || []).filter(function (i) { return !i.rot; })).forEach(function (r) {
          rows.push(fragsOf(r).map(function (f) { return { text: f.text }; }));
        });
        if (rows.length) sheets.push(typeGrid({ rows: rows, header: false, merges: [] }, xo.typed !== false, loc) && { name: 'Page ' + (m.index + 1) + ' text', rows: rows, merges: [], widthsPt: [], freeze: 0 });
      });
      /* everything on one sheet: the pages one after another */
      if (xo.sheets === 'one' && sheets.length > 1) sheets = [{ name: 'Text', rows: sheets.reduce(function (a, s) { return a.concat(s.rows); }, []), merges: [], widthsPt: [], freeze: 0 }];
      report.textOnly = sheets.length > 0;
    }
    /* the form's fields: one row each */
    var fields = [];
    models.forEach(function (m) { (m.fields || []).forEach(function (f) { fields.push([{ text: String(m.index + 1) }, { text: f.name }, { text: f.type }, f.value ? { text: f.value } : null, f.label ? { text: f.label } : null]); }); });
    report.fields = fields.length;
    if (fields.length && xo.formFields !== false) {
      var head = ['Page', 'Field', 'Type', 'Value', 'Label'].map(function (t) { return { text: t, bold: true, fill: 'E7E6E6' }; });
      var frows = [head].concat(fields);
      frows.forEach(function (r, ri) { r.forEach(function (c) { if (c) c.typed = ri && c === r[0] ? { t: 'n', v: +c.text } : { t: 's', v: c.text }; }); });
      sheets.push({ name: 'Form fields', rows: frows, merges: [], widthsPt: [], freeze: xo.freeze === false ? 0 : 1, filter: xo.freeze === false ? null : { r0: 0, r1: frows.length - 1, c0: 0, c1: 4 }, fields: true });
    }
    return sheets;
  }

  /* CSV (RFC 4180): UTF-8 with a byte order mark so Excel reads it right, CRLF line ends, fields quoted when they need it.
     A cell that a spreadsheet would run as a formula starts with an apostrophe */
  function csvCell(v, sep) {
    v = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(v) && !/^[-+]?[\d.,\s]+%?$/.test(v)) v = "'" + v;
    return v.indexOf(sep) >= 0 || /["\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  function csvBytes(rows, sep) {
    var nC = rows.reduce(function (m, r) { return Math.max(m, r ? r.length : 0); }, 0);
    var lines = rows.map(function (r) {
      var out = [];
      for (var c = 0; c < nC; c++) { var cell = r && r[c]; out.push(csvCell(cell && !cell.blank ? cell.text : '', sep)); }
      return out.join(sep);
    });
    return new TextEncoder().encode(String.fromCharCode(0xFEFF) + lines.join('\r\n') + '\r\n');
  }
  function slug(s) { return String(s || 'table').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'table'; }
  /* sheets → one CSV, or a ZIP of one CSV per sheet */
  function buildCsv(sheets, xo, base) {
    var sep = xo.csvSep === ';' || xo.csvSep === '\t' ? xo.csvSep : ',';
    if (sheets.length === 1) return Promise.resolve({ bytes: csvBytes(sheets[0].rows, sep), ext: 'csv', mime: 'text/csv', files: [slug(sheets[0].name) + '.csv'] });
    var files = {}, names = [], used = {};
    sheets.forEach(function (sh) {
      var n = (base ? slug(base) + '-' : '') + slug(sh.name), k = 2, name = n;
      while (used[name]) name = n + '-' + (k++);
      used[name] = 1;
      files[name + '.csv'] = csvBytes(sh.rows, sep);
      names.push(name + '.csv');
    });
    return zipUp(files, 'application/zip').then(function (bytes) { return { bytes: bytes, ext: 'zip', mime: 'application/zip', files: names }; });
  }

  /* =====================================================================
     5. PowerPoint (.pptx): a slide per page, editable text boxes over pictures and the page's drawings
     ===================================================================== */
  var NS_P = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  var GRP = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
  var THEME = XML + '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office Theme"><a:themeElements><a:clrScheme name="Office"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="44546A"/></a:dk2><a:lt2><a:srgbClr val="E7E6E6"/></a:lt2><a:accent1><a:srgbClr val="4472C4"/></a:accent1><a:accent2><a:srgbClr val="ED7D31"/></a:accent2><a:accent3><a:srgbClr val="A5A5A5"/></a:accent3><a:accent4><a:srgbClr val="FFC000"/></a:accent4><a:accent5><a:srgbClr val="5B9BD5"/></a:accent5><a:accent6><a:srgbClr val="70AD47"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme>' +
    '<a:fontScheme name="Office"><a:majorFont><a:latin typeface="Calibri Light"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>' +
    '<a:fmtScheme name="Office"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>' +
    '<a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst>' +
    '<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>' +
    '<a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>';

  /* one run. o: { lang, clear: invisible (selectable text over a picture of the page) }; it.picText (read inside a picture) is invisible too */
  function pRun(seg, rels, o) {
    o = o || {};
    var it = seg.it;
    var sz = clamp(Math.round(it.size * 100), 100, 400000);
    var a = ' lang="' + (o.lang || 'en-US') + '" sz="' + sz + '"' + (it.bold ? ' b="1"' : '') + (it.italic ? ' i="1"' : '') + (it.u ? ' u="sng"' : '') + (it.strike ? ' strike="sngStrike"' : '') +
      (it.sp ? ' spc="' + clamp(Math.round(it.sp * 100), -400000, 400000) + '"' : '') + (it.sup ? ' baseline="30000"' : it.sub ? ' baseline="-25000"' : '') + ' dirty="0"';
    var col = it.color && it.color !== 'pattern' ? it.color : '000000';
    /* words read inside a picture sit over that picture: selectable, not drawn twice */
    var inner = '<a:solidFill>' + (o.clear || it.picText ? '<a:srgbClr val="' + col + '"><a:alpha val="0"/></a:srgbClr>' : '<a:srgbClr val="' + col + '"/>') + '</a:solidFill>' + (it.fam ? '<a:latin typeface="' + xe(it.fam) + '"/><a:cs typeface="' + xe(it.fam) + '"/>' : '');
    if (it.link) inner += '<a:hlinkClick r:id="' + rels.add('http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink', it.link, true) + '"/>';
    return '<a:r><a:rPr' + a + '>' + inner + '</a:rPr><a:t>' + xe(seg.text) + '</a:t></a:r>';
  }
  function pRuns(segs, rels, o) {
    var out = '', cur = null;
    segs.forEach(function (s) {
      var k = runKey(s.it);
      if (cur && cur.k === k) cur.text += s.text;
      else { if (cur) out += pRun(cur, rels, o); cur = { k: k, text: s.text, it: s.it }; }
    });
    if (cur) out += pRun(cur, rels, o);
    return out;
  }
  function textBox(id, x, y, w, h, parasXml) {
    return '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="Text ' + id + '"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="' + emu(x) + '" y="' + emu(y) + '"/><a:ext cx="' + Math.max(12700, emu(w)) + '" cy="' + Math.max(12700, emu(h)) + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>' +
      '<p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" rtlCol="0" anchor="t"><a:noAutofit/></a:bodyPr><a:lstStyle/>' + parasXml + '</p:txBody></p:sp>';
  }
  function picShape(id, rId, x, y, w, h, name) {
    return '<p:pic><p:nvPicPr><p:cNvPr id="' + id + '" name="' + xe(name || 'Picture ' + id) + '"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="' + rId + '"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>' +
      '<p:spPr><a:xfrm><a:off x="' + emu(x) + '" y="' + emu(y) + '"/><a:ext cx="' + Math.max(12700, emu(w)) + '" cy="' + Math.max(12700, emu(h)) + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>';
  }
  /* a filled box as a rectangle shape, a rule as a line shape (Fully editable) */
  function rectShape(id, x, y, w, h, fill) {
    return '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="Rectangle ' + id + '"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="' + emu(x) + '" y="' + emu(y) + '"/><a:ext cx="' + Math.max(1, emu(w)) + '" cy="' + Math.max(1, emu(h)) + '"/></a:xfrm>' +
      '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="' + fill + '"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>';
  }
  function lineShape(id, x0, y0, x1, y1, w, color) {
    return '<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="' + id + '" name="Line ' + id + '"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr><a:xfrm><a:off x="' + emu(Math.min(x0, x1)) + '" y="' + emu(Math.min(y0, y1)) + '"/><a:ext cx="' + emu(Math.abs(x1 - x0)) + '" cy="' + emu(Math.abs(y1 - y0)) + '"/></a:xfrm>' +
      '<a:prstGeom prst="line"><a:avLst/></a:prstGeom><a:ln w="' + Math.max(3175, emu(w)) + '"><a:solidFill><a:srgbClr val="' + (color && color !== 'pattern' ? color : '000000') + '"/></a:solidFill></a:ln></p:spPr></p:cxnSp>';
  }
  /* list markers as PowerPoint bullets and numbering */
  function bulletXml(mk) {
    if (mk.kind === 'bullet') return '<a:buFont typeface="Arial"/><a:buChar char="' + xe(mk.ch) + '"/>';
    var base = { decimal: 'arabic', lowerLetter: 'alphaLc', upperLetter: 'alphaUc', lowerRoman: 'romanLc', upperRoman: 'romanUc' }[mk.fmt] || 'arabic';
    var tail = /^\(/.test(mk.text) ? 'ParenBoth' : /\)$/.test(mk.text) ? 'ParenR' : 'Period';
    return '<a:buAutoNum type="' + base + tail + '"' + (mk.val > 1 ? ' startAt="' + Math.min(32767, mk.val | 0) + '"' : '') + '/>';
  }
  function paraXml(p, T, rels, o) {
    var marL = 0, indent = 0;
    if (p.bullet) { marL = emu(T(Math.max(6, p.textX || 0))); indent = -marL; }
    else if (p.indL) { marL = emu(T(p.indL)); indent = emu(T(p.first)); }
    var ppr = '<a:pPr algn="' + p.align + '"' + (marL ? ' marL="' + marL + '" indent="' + indent + '"' : '') + (p.rtl ? ' rtl="1"' : '') + '>' +
      (p.lead ? '<a:lnSpc><a:spcPts val="' + clamp(Math.round(T(p.lead) * 100), 100, 158400) + '"/></a:lnSpc>' : '') + '<a:spcBef><a:spcPts val="0"/></a:spcBef>' + (p.bullet ? bulletXml(p.bullet) : '') + '</a:pPr>';
    var scaled = p.segs.map(function (s) { return { text: s.text.replace(/[\t\n]/g, ' '), it: Object.assign({}, s.it, { size: T(s.it.size), sp: s.it.sp ? T(s.it.sp) : 0 }) }; });
    return '<a:p>' + ppr + pRuns(scaled, rels, o) + '</a:p>';
  }
  /* a ruled or borderless table as a real PowerPoint table, with merged cells, borders and shading */
  function tableFrame(id, t, T, ox, oy, rels, o) {
    var xs = t.xs, nC = xs.length - 1;
    var grid = '';
    for (var i = 0; i < nC; i++) grid += '<a:gridCol w="' + Math.max(12700, emu(T(xs[i + 1] - xs[i]))) + '"/>';
    function ln(tag, b) { return b ? '<a:' + tag + ' w="' + Math.max(3175, emu(T(Math.max(0.25, b.w)))) + '"><a:solidFill><a:srgbClr val="' + (b.c && b.c !== 'pattern' ? b.c : '000000') + '"/></a:solidFill></a:' + tag + '>' : '<a:' + tag + ' w="0"><a:noFill/></a:' + tag + '>'; }
    function tcPr(b, fill) { b = b || {}; return '<a:tcPr marL="25400" marR="25400" marT="12700" marB="12700" anchor="ctr">' + ln('lnL', b.left) + ln('lnR', b.right) + ln('lnT', b.top) + ln('lnB', b.bottom) + (fill ? '<a:solidFill><a:srgbClr val="' + fill + '"/></a:solidFill>' : '<a:noFill/>') + '</a:tcPr>'; }
    var empty = '<a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="' + (o.lang || 'en-US') + '" dirty="0"/></a:p></a:txBody>';
    var rows = '', H = 0;
    if (t.ruled) {
      for (var r = 0; r < t.nR; r++) {
        var rh = Math.max(12700, emu(T(t.ys[r + 1] - t.ys[r])));
        H += rh;
        rows += '<a:tr h="' + rh + '">';
        for (var c = 0; c < nC; c++) {
          var cell = t.owner[r][c];
          if (cell.r !== r || cell.c !== c) { rows += '<a:tc' + (cell.c !== c ? ' hMerge="1"' : '') + (cell.r !== r ? ' vMerge="1"' : '') + '>' + empty + '<a:tcPr/></a:tc>'; continue; }
          var paras = cell.lines.length ? paragraphs(cell.lines, cell.box.x0 + 2, cell.box.x1 - 2, {}).map(function (p) {
            return paraXml({ align: { left: 'l', center: 'ctr', right: 'r', both: 'just' }[p.align] || 'l', segs: paraSegs(p), rtl: p.rtl }, T, rels, o);
          }).join('') : '';
          rows += '<a:tc' + (cell.span > 1 ? ' gridSpan="' + cell.span + '"' : '') + (cell.rowSpan > 1 ? ' rowSpan="' + cell.rowSpan + '"' : '') + '>' +
            (paras ? '<a:txBody><a:bodyPr/><a:lstStyle/>' + paras + '</a:txBody>' : empty) + tcPr(cell.border, cell.fill) + '</a:tc>';
        }
        rows += '</a:tr>';
      }
    } else {
      var rhb = Math.max(12700, emu(T((t.bottom - t.top) / Math.max(1, t.rows.length))));
      t.rows.forEach(function (row, ri) {
        H += rhb;
        rows += '<a:tr h="' + rhb + '">';
        var covered = 0;
        for (var c2 = 0; c2 < nC; c2++) {
          if (covered > 0) { covered--; rows += '<a:tc hMerge="1">' + empty + '<a:tcPr/></a:tc>'; continue; }
          var mg = ri === 0 ? (t.merges || []).filter(function (g) { return g.c === c2; })[0] : null;
          var v = row[c2] || '';
          var it = { fam: t.fam, size: t.size, bold: ri === 0 && t.header, color: '000000' };
          var al = mg ? 'ctr' : isNum(v) && !(ri === 0 && t.header) ? 'r' : 'l';
          var body = v ? '<a:txBody><a:bodyPr/><a:lstStyle/>' + paraXml({ align: al, segs: [{ text: v, it: it }], rtl: isRtl(v) }, T, rels, o) + '</a:txBody>' : empty;
          rows += '<a:tc' + (mg && mg.span > 1 ? ' gridSpan="' + mg.span + '"' : '') + '>' + body + tcPr(ri === 0 && t.header ? { bottom: { w: 0.5, c: '808080' } } : null, null) + '</a:tc>';
          if (mg && mg.span > 1) covered = mg.span - 1;
        }
        rows += '</a:tr>';
      });
    }
    var W = 0;
    for (var j = 0; j < nC; j++) W += Math.max(12700, emu(T(xs[j + 1] - xs[j])));
    return '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="' + id + '" name="Table ' + id + '"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>' +
      '<p:xfrm><a:off x="' + emu(ox + T(t.x0)) + '" y="' + emu(oy + T(t.top)) + '"/><a:ext cx="' + W + '" cy="' + H + '"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table">' +
      '<a:tbl><a:tblPr firstRow="' + (t.header ? 1 : 0) + '" bandRow="0"/><a:tblGrid>' + grid + '</a:tblGrid>' + rows + '</a:tbl></a:graphicData></a:graphic></p:graphicFrame>';
  }
  /* the drawings under the text, cut down to the part of the page that has any, with pictures (placed separately) and
     the areas in clear (real tables) left out */
  async function backgroundOf(an, picsPlaced, scale, clearRects) {
    var c = await renderPage(an.page, scale, { noText: true, transparent: true });
    var ctx = c.getContext('2d');
    picsPlaced.forEach(function (p) {
      var covered = an.vecBoxes.some(function (b) { return b.x1 > p.x0 + 1 && b.x0 < p.x1 - 1 && b.y1 > p.top + 1 && b.y0 < p.bottom - 1 && (b.x1 - b.x0) * (b.y1 - b.y0) < (p.x1 - p.x0) * (p.bottom - p.top) * 4; });
      if (!covered) ctx.clearRect(Math.floor(p.x0 * scale) - 1, Math.floor(p.top * scale) - 1, Math.ceil((p.x1 - p.x0) * scale) + 2, Math.ceil((p.bottom - p.top) * scale) + 2);
      else p.keepInBackground = true;
    });
    (clearRects || []).forEach(function (r) { ctx.clearRect(Math.floor((r.x0 - 3) * scale), Math.floor((r.top - 3) * scale), Math.ceil((r.x1 - r.x0 + 6) * scale), Math.ceil((r.bottom - r.top + 6) * scale)); });
    var W = c.width, H = c.height;
    var data = ctx.getImageData(0, 0, W, H), px = data.data;
    var x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        var i = (y * W + x) * 4;
        if (px[i + 3] && px[i] >= 252 && px[i + 1] >= 252 && px[i + 2] >= 252) px[i + 3] = 0; /* white paper is the slide itself */
        if (px[i + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
    }
    if (x1 < 0 || (x1 - x0 + 1) * (y1 - y0 + 1) < 16) { release(c); return null; }
    ctx.putImageData(data, 0, 0);
    var out = canvas(x1 - x0 + 1, y1 - y0 + 1);
    out.getContext('2d').drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
    release(c);
    var enc = await encode(out, 'image/png');
    release(out);
    return { img: enc, x: x0 / scale, y: y0 / scale, w: (x1 - x0 + 1) / scale, h: (y1 - y0 + 1) / scale };
  }
  /* every paragraph, cell paragraph and tab-separated piece as a positioned text box.
     o: { lines: one box per line, full: bullets as PowerPoint bullets and tables left to tableFrame } */
  function slideParas(m, o) {
    o = o || {};
    var boxes = [];
    var AL = { left: 'l', center: 'ctr', right: 'r', both: 'just' };
    function addPara(p, cx0, cx1) {
      if (p.tabs) {
        p.lines[0].tabs.forEach(function (t) {
          var l = lineFrom(t.items, p.lines[0].y);
          boxes.push({ x: l.x0, y: l.top, w: (l.x1 - l.x0) * 1.04 + 2, h: l.bottom - l.top, paras: [{ align: l.rtl ? 'r' : 'l', lead: null, segs: paraSegs({ lines: [l] }), rtl: l.rtl }] });
        });
        return;
      }
      if (o.lines && p.lines.length > 1) {
        p.lines.forEach(function (l) {
          boxes.push({ x: l.x0, y: l.top, w: (l.x1 - l.x0) * 1.04 + 3, h: Math.max(l.bottom - l.top, l.size * 1.2) + l.size * 0.3, paras: [{ align: l.rtl ? 'r' : 'l', lead: null, segs: paraSegs({ lines: [l] }), rtl: l.rtl }] });
        });
        return;
      }
      var bullet = o.full && p.marker ? p.marker : null;
      var segs = paraSegs(Object.assign({}, p, { marker: bullet }));
      var w = p.x1 - p.x0;
      var x = p.x0;
      if (p.align === 'center') { var mid = (p.x0 + p.x1) / 2; w = (p.x1 - p.x0) * 1.06 + 4; x = mid - w / 2; }
      else if (p.align === 'right') { w = (p.x1 - p.x0) * 1.06 + 4; x = p.x1 - w; }
      else w = w * 1.04 + 3;
      boxes.push({ x: x, y: p.top, w: w, h: Math.max(p.bottom - p.top, p.size * 1.2) + p.size * 0.3, paras: [{ align: AL[p.align] || 'l', lead: p.lines.length > 1 ? p.leading : null, segs: segs, indL: !bullet && p.lines.length > 1 && p.first ? Math.max(0, -p.first) : 0, first: p.first || 0, bullet: bullet, textX: bullet ? p.textX - x : 0, rtl: p.rtl }] });
    }
    function walk(els, cx0, cx1) {
      els.forEach(function (el) {
        if (el.type === 'p') addPara(el, cx0, cx1);
        else if (el.type === 'table' && o.full) return;
        else if (el.type === 'table' && el.ruled) {
          el.cells.forEach(function (c) {
            if (!c.lines.length) return;
            paragraphs(c.lines, c.box.x0 + 2, c.box.x1 - 2, {}).forEach(function (p) { addPara(p, c.box.x0 + 2, c.box.x1 - 2); });
          });
        } else if (el.type === 'table') {
          /* borderless tables: the rows as they were (the D18 grid has the text, the items give the look) */
          (el.rowsLines || []).forEach(function (l) { addPara(l, cx0, cx1); });
        }
      });
    }
    m.blocks.forEach(function (bl) {
      if (bl.kind === 'flow') walk(bl.els || [], m.margin.l, m.w - m.margin.r);
      else bl.cols.forEach(function (c) { walk(c.els, c.x0, c.x1); });
    });
    return boxes;
  }
  /* the page's text for the speaker notes, in reading order */
  function notesText(m) {
    var out = [];
    pageEls(m).forEach(function (b) {
      var el = b.el;
      if (el.type === 'p') out.push(el.text);
      else if (el.type === 'table' && el.ruled) for (var r = 0; r < el.nR; r++) {
        var row = [];
        el.cells.forEach(function (c) { if (c.r === r && c.text) row.push(c.text.replace(/\n/g, ' ')); });
        if (row.length) out.push(row.join('\t'));
      } else if (el.type === 'table') el.rows.forEach(function (row) { out.push(row.join('\t')); });
    });
    return out.join('\n').slice(0, 30000);
  }
  /* a page with only straight boxes and rules can be rebuilt from shapes; curves, shadings and masks need a picture */
  function plainDrawing(an) {
    return an.vecBoxes.every(function (b) { return !b.curves && b.fill !== 'pattern' && (b.rect || (!b.fill && b.axis)); });
  }
  var SLIDE = { '16:9': [960, 540], '4:3': [720, 540], a4p: [595.28, 841.89], a4l: [841.89, 595.28] };
  var BGQ = { balanced: [2000, 1.5, 0.82], high: [3000, 2, 0.9], max: [4000, 3, 0.95] };
  async function buildPptx(models, meta, opts, report) {
    var po = opts.ppt || {};
    var files = {}, imgN = 0;
    var mode = ['editable', 'full', 'picture-text', 'pictures'].indexOf(po.slides) >= 0 ? po.slides : 'editable';
    report.mode = mode;
    var q = BGQ[po.bgQuality] || BGQ.high;
    var lang = langOf(opts.lang), runLang = lang.bidi || lang.eastAsia || lang.val;
    var W = models[0] ? models[0].w : 720, H = models[0] ? models[0].h : 540, SW, SH;
    if (SLIDE[po.slideSize]) { SW = SLIDE[po.slideSize][0]; SH = SLIDE[po.slideSize][1]; }
    else {
      /* PowerPoint takes slides from 1 to 56 inches; a larger page is scaled to fit */
      var fit = Math.min(1, 4032 / Math.max(W, H));
      if (Math.min(W, H) * fit < 72) fit = 72 / Math.min(W, H);
      SW = W * fit; SH = H * fit;
    }
    var slideIds = '', presRels = '', ct = '';
    var notes = !!po.notes;
    for (var si = 0; si < models.length; si++) {
      var m = models[si];
      if (opts.onStep) await opts.onStep(si, models.length);
      var k = po.fit === 'fill' ? Math.max(SW / m.w, SH / m.h) : Math.min(SW / m.w, SH / m.h), ox = (SW - m.w * k) / 2, oy = (SH - m.h * k) / 2;
      var n = si + 1;
      var relList = ['<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>'];
      var rels = {
        add: function (type, target, external) { var id = 'rId' + (relList.length + 1); relList.push('<Relationship Id="' + id + '" Type="' + type + '" Target="' + xe(target) + '"' + (external ? ' TargetMode="External"' : '') + '/>'); return id; },
        image: function (img) { imgN++; var nm = 'image' + imgN + '.' + img.ext; files['ppt/media/' + nm] = img.bytes; return rels.add('http://schemas.openxmlformats.org/officeDocument/2006/relationships/image', '../media/' + nm); }
      };
      var shapes = '', sid = 1;
      var T = function (v) { return v * k; };
      /* scans: a picture of the page, with its read text over it (selectable) unless the person wants text only */
      var sm = mode;
      if (m.scan && (sm === 'editable' || sm === 'full')) sm = m.ocrText && opts.ocr !== false ? (po.scan === 'text' ? sm : 'picture-text') : 'pictures';
      if (sm === 'picture-text' && !(m.blocks && m.blocks.length)) sm = 'pictures';
      var ro = { lang: runLang };
      var textBoxes = function (o2) {
        slideParas(m, o2).forEach(function (b) {
          var parasXml = b.paras.map(function (p) { return paraXml(p, T, rels, Object.assign({}, ro, o2)); }).join('');
          shapes += textBox(++sid, ox + T(b.x), oy + T(b.y), T(b.w), T(b.h), parasXml);
          report.textBoxes++;
        });
      };
      if (sm === 'pictures' || sm === 'picture-text') {
        var full = await renderPage(m.an.page, pageScale(m.w, m.h, models.length > 100 ? Math.min(q[0], 2000) : q[0], q[1]), {});
        var enc = await encode(full, 'image/jpeg', q[2]);
        release(full);
        shapes += picShape(++sid, rels.image(enc), ox, oy, T(m.w), T(m.h), 'Page ' + (m.index + 1));
        report.images++;
        if (sm === 'picture-text') textBoxes({ clear: true, lines: po.boxes === 'line' });
      } else {
        var fullMode = sm === 'full';
        var placedPics = m.floats.concat([]);
        pageEls(m).forEach(function (b) { if (b.el.type === 'img') placedPics.push(b.el); });
        var tablesHere = fullMode ? pageEls(m).map(function (b) { return b.el; }).filter(function (el) { return el.type === 'table'; }) : [];
        var picsInfo = placedPics.map(function (el) { return { el: el, x0: el.x0, x1: el.x1, top: el.top, bottom: el.bottom }; });
        var asShapes = fullMode && plainDrawing(m.an);
        var needBg = !asShapes && (m.an.vecBoxes.length > 0 || (m.scan && opts.scanPicture === 'behind'));
        var bg = needBg ? await backgroundOf(m.an, m.scan ? [] : picsInfo, pageScale(m.w, m.h, q[0], q[1]), tablesHere) : null;
        var behind = picsInfo.filter(function (p) { return p.el.float === 'behind' && !p.keepInBackground; });
        var front = picsInfo.filter(function (p) { return p.el.float !== 'behind' && !p.keepInBackground; });
        for (var bi = 0; bi < behind.length; bi++) { var im0 = await picBytes(m.an, behind[bi].el.pic); if (im0) { shapes += picShape(++sid, rels.image(im0), ox + T(behind[bi].x0), oy + T(behind[bi].top), T(behind[bi].x1 - behind[bi].x0), T(behind[bi].bottom - behind[bi].top)); report.images++; } }
        if (bg) shapes += picShape(++sid, rels.image(bg.img), ox + T(bg.x), oy + T(bg.y), T(bg.w), T(bg.h), 'Page drawing');
        if (asShapes) {
          var inTab = function (x0, y0, x1, y1) { return tablesHere.some(function (t) { return t.ruled && x0 >= t.x0 - 3 && x1 <= t.x1 + 3 && y0 >= t.top - 3 && y1 <= t.bottom + 3; }); };
          m.an.fills.forEach(function (f) { if (!inTab(f.x0, f.y0, f.x1, f.y1)) { shapes += rectShape(++sid, ox + T(f.x0), oy + T(f.y0), T(f.x1 - f.x0), T(f.y1 - f.y0), f.c); report.shapes = (report.shapes || 0) + 1; } });
          mergeLines(m.an.hl).forEach(function (l) { if (!inTab(l.s, l.p, l.e, l.p)) { shapes += lineShape(++sid, ox + T(l.s), oy + T(l.p), ox + T(l.e), oy + T(l.p), T(l.w), l.c); report.shapes = (report.shapes || 0) + 1; } });
          mergeLines(m.an.vl).forEach(function (l) { if (!inTab(l.p, l.s, l.p, l.e)) { shapes += lineShape(++sid, ox + T(l.p), oy + T(l.s), ox + T(l.p), oy + T(l.e), T(l.w), l.c); report.shapes = (report.shapes || 0) + 1; } });
        }
        for (var fi = 0; fi < front.length; fi++) { var im1 = await picBytes(m.an, front[fi].el.pic); if (im1) { shapes += picShape(++sid, rels.image(im1), ox + T(front[fi].x0), oy + T(front[fi].top), T(front[fi].x1 - front[fi].x0), T(front[fi].bottom - front[fi].top)); report.images++; } }
        tablesHere.forEach(function (t) { shapes += tableFrame(++sid, t, T, ox, oy, rels, ro); report.tables++; });
        textBoxes({ full: fullMode, lines: po.boxes === 'line' });
      }
      if (notes) {
        rels.add('http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide', '../notesSlides/notesSlide' + n + '.xml');
        var nt = notesText(m);
        var np = (nt ? nt.split('\n') : ['']).map(function (line) { return line ? '<a:p><a:r><a:rPr lang="' + runLang + '" dirty="0"/><a:t>' + xe(line.replace(/\t/g, '  ')) + '</a:t></a:r></a:p>' : '<a:p><a:endParaRPr lang="' + runLang + '" dirty="0"/></a:p>'; }).join('');
        files['ppt/notesSlides/notesSlide' + n + '.xml'] = XML + '<p:notes ' + NS_P + '><p:cSld><p:spTree>' + GRP +
          '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image Placeholder 1"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp>' +
          '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes Placeholder 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>' + np + '</p:txBody></p:sp>' +
          '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>';
        files['ppt/notesSlides/_rels/notesSlide' + n + '.xml.rels'] = XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesMaster" Target="../notesMasters/notesMaster1.xml"/>' +
          '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="../slides/slide' + n + '.xml"/></Relationships>';
        ct += '<Override PartName="/ppt/notesSlides/notesSlide' + n + '.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>';
        report.notes = (report.notes || 0) + 1;
      }
      files['ppt/slides/slide' + n + '.xml'] = XML + '<p:sld ' + NS_P + '><p:cSld><p:spTree>' + GRP + shapes + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
      files['ppt/slides/_rels/slide' + n + '.xml.rels'] = XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + relList.join('') + '</Relationships>';
      slideIds += '<p:sldId id="' + (255 + n) + '" r:id="rId' + (n + 1) + '"/>';
      presRels += '<Relationship Id="rId' + (n + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide' + n + '.xml"/>';
      ct += '<Override PartName="/ppt/slides/slide' + n + '.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>';
      if (m.an && m.an.renders) Object.keys(m.an.renders).forEach(function (kk) { release(m.an.renders[kk]); });
      if (m.an && m.an.page) { try { m.an.page.cleanup(); } catch (e) {} }
      m.an = null;
      report.slides++;
    }
    var N = models.length;
    var CLRMAP = '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';
    files['ppt/presentation.xml'] = XML + '<p:presentation ' + NS_P + ' saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>' +
      (notes ? '<p:notesMasterIdLst><p:notesMasterId r:id="rId' + (N + 6) + '"/></p:notesMasterIdLst>' : '') + '<p:sldIdLst>' + slideIds + '</p:sldIdLst>' +
      '<p:sldSz cx="' + emu(SW) + '" cy="' + emu(SH) + '"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle><a:defPPr><a:defRPr lang="' + runLang + '"/></a:defPPr></p:defaultTextStyle></p:presentation>';
    files['ppt/_rels/presentation.xml.rels'] = XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>' + presRels +
      '<Relationship Id="rId' + (N + 2) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/presProps" Target="presProps.xml"/><Relationship Id="rId' + (N + 3) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/viewProps" Target="viewProps.xml"/>' +
      '<Relationship Id="rId' + (N + 4) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/><Relationship Id="rId' + (N + 5) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/tableStyles" Target="tableStyles.xml"/>' +
      (notes ? '<Relationship Id="rId' + (N + 6) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesMaster" Target="notesMasters/notesMaster1.xml"/>' : '') + '</Relationships>';
    files['ppt/slideMasters/slideMaster1.xml'] = XML + '<p:sldMaster ' + NS_P + '><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>' + GRP + '</p:spTree></p:cSld>' + CLRMAP +
      '<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle><a:lvl1pPr><a:defRPr sz="4400"/></a:lvl1pPr></p:titleStyle><p:bodyStyle><a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr></p:bodyStyle><p:otherStyle><a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr></p:otherStyle></p:txStyles></p:sldMaster>';
    files['ppt/slideMasters/_rels/slideMaster1.xml.rels'] = XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>';
    files['ppt/slideLayouts/slideLayout1.xml'] = XML + '<p:sldLayout ' + NS_P + ' type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>' + GRP + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>';
    files['ppt/slideLayouts/_rels/slideLayout1.xml.rels'] = XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>';
    files['ppt/theme/theme1.xml'] = THEME;
    if (notes) {
      files['ppt/theme/theme2.xml'] = THEME;
      files['ppt/notesMasters/notesMaster1.xml'] = XML + '<p:notesMaster ' + NS_P + '><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>' + GRP +
        '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image Placeholder 1"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="1143000" y="685800"/><a:ext cx="4572000" cy="3429000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln w="12700"><a:solidFill><a:prstClr val="black"/></a:solidFill></a:ln></p:spPr></p:sp>' +
        '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes Placeholder 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" sz="quarter" idx="3"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="4343400"/><a:ext cx="5486400" cy="4114800"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>' +
        '<p:txBody><a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0"/><a:lstStyle/><a:p><a:pPr lvl="0"/><a:endParaRPr lang="' + runLang + '" dirty="0"/></a:p></p:txBody></p:sp></p:spTree></p:cSld>' + CLRMAP +
        '<p:notesStyle><a:lvl1pPr marL="0" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:defRPr sz="1200" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl1pPr></p:notesStyle></p:notesMaster>';
      files['ppt/notesMasters/_rels/notesMaster1.xml.rels'] = XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme2.xml"/></Relationships>';
      ct += '<Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml"/><Override PartName="/ppt/theme/theme2.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>';
    }
    files['ppt/presProps.xml'] = XML + '<p:presentationPr ' + NS_P + '/>';
    files['ppt/viewProps.xml'] = XML + '<p:viewPr ' + NS_P + '><p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr><p:gridSpacing cx="76200" cy="76200"/></p:viewPr>';
    files['ppt/tableStyles.xml'] = XML + '<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>';
    files['[Content_Types].xml'] = XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>' +
      '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>' +
      '<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>' + ct +
      '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/ppt/presProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presProps+xml"/>' +
      '<Override PartName="/ppt/viewProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.viewProps+xml"/><Override PartName="/ppt/tableStyles.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml"/>' + PROPS_CT + '</Types>';
    files['_rels/.rels'] = XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>' + PROPS_RELS + '</Relationships>';
    props(files, meta, 'Microsoft Office PowerPoint');
    return zipUp(files, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
  }

  /* =====================================================================
     6. convert(source, opts)
     ===================================================================== */
  var MIME = {
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    csv: 'text/csv',
    zip: 'application/zip'
  };
  function openPdf(lib, src, opts) {
    if (src && typeof src.getPage === 'function' && src.numPages) return Promise.resolve({ pdf: src, own: false });
    return new Promise(function (resolve, reject) {
      var params = { data: u8(src).slice(0), isEvalSupported: false, isOffscreenCanvasSupported: false };
      if (opts.password != null) params.password = opts.password;
      var task = lib.getDocument(params);
      if (opts.askPassword) {
        task.onPassword = function (update, reason) {
          Promise.resolve(opts.askPassword(reason === (lib.PasswordResponses && lib.PasswordResponses.INCORRECT_PASSWORD) ? 'incorrect' : 'required')).then(function (pw) {
            if (pw == null || pw === false) { var e = new Error('A password is needed to open this PDF'); e.code = 'password'; e.cancelled = true; reject(e); try { task.destroy(); } catch (x) {} }
            else update(String(pw));
          }, function (e) { reject(e); try { task.destroy(); } catch (x) {} });
        };
      }
      task.promise.then(function (pdf) { resolve({ pdf: pdf, own: true }); }, function (e) {
        if (e && (e.name === 'PasswordException' || /password/i.test((e && e.message) || ''))) { var pe = new Error(e.code === 2 ? 'Incorrect password' : 'Password required'); pe.code = 'password'; pe.reason = e.code === 2 ? 'incorrect' : 'required'; reject(pe); }
        else reject(e);
      });
    });
  }
  function pageList(spec, n) {
    if (Array.isArray(spec)) return spec.filter(function (i) { return i >= 0 && i < n; });
    if (typeof spec === 'string' && spec.trim()) {
      var out = [];
      spec.split(/[,;\s]+/).forEach(function (part) {
        var m = /^(\d+)(?:-(\d+))?$/.exec(part.trim());
        if (!m) return;
        var a = +m[1], b = m[2] ? +m[2] : a;
        for (var i = Math.min(a, b); i <= Math.max(a, b) && i <= n; i++) if (i >= 1 && out.indexOf(i - 1) < 0) out.push(i - 1);
      });
      return out;
    }
    var all = [];
    for (var j = 0; j < n; j++) all.push(j);
    return all;
  }

  /* ---------- fonts in the Word file ---------- */
  var OFFICE_FONTS = ['Arial', 'Arial Black', 'Arial Narrow', 'Arial Unicode MS', 'Aptos', 'Book Antiqua', 'Bookman Old Style', 'Calibri', 'Calibri Light', 'Cambria', 'Candara', 'Century',
    'Century Gothic', 'Comic Sans MS', 'Consolas', 'Constantia', 'Corbel', 'Courier New', 'Franklin Gothic Medium', 'Garamond', 'Georgia', 'Gill Sans MT', 'Impact', 'Lucida Console',
    'Lucida Sans Unicode', 'Palatino Linotype', 'Segoe UI', 'Symbol', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Verdana', 'Webdings', 'Wingdings'];
  var OFFICE_LIKE = [
    [/mono|code|courier|consol|menlo|cousine|inconsolata|monaco|typewriter/, 'Courier New'],
    [/narrow|condensed|compressed/, 'Arial Narrow'],
    [/garamond|garamont/, 'Garamond'], [/georgia/, 'Georgia'], [/palatino|palladio|pala\b|book ?antiqua/, 'Palatino Linotype'], [/bookman/, 'Bookman Old Style'],
    [/century gothic|futura|avant ?garde|gothic/, 'Century Gothic'], [/gill ?sans/, 'Gill Sans MT'], [/verdana|dejavu sans|bitstream vera sans/, 'Verdana'], [/tahoma/, 'Tahoma'],
    [/trebuchet/, 'Trebuchet MS'], [/segoe/, 'Segoe UI'], [/calibri|carlito/, 'Calibri'], [/cambria|caladea/, 'Cambria'], [/impact|haettenschweiler/, 'Impact'],
    [/franklin/, 'Franklin Gothic Medium'], [/comic|chalk|marker felt/, 'Comic Sans MS'],
    [/serif|times|roman|tinos|minion|caslon|baskerville|merriweather|playfair|lora|crimson|charter|bodoni|didot|utopia|plantin|sabon|bembo|cormorant|spectral|ruhl|cmr\d|computer modern|libre|antiqua|tiempos|freight|mercury/, 'Times New Roman']
  ];
  /* the closest font every copy of Office has; generic names and the PDF's own hints decide when the name says nothing */
  function officeFont(fam, it) {
    if (!fam) return it && it.mono ? 'Courier New' : it && it.serif ? 'Times New Roman' : null;
    var low = String(fam).toLowerCase();
    for (var i = 0; i < OFFICE_FONTS.length; i++) if (OFFICE_FONTS[i].toLowerCase() === low) return OFFICE_FONTS[i];
    if (/sans/.test(low) && !/mono/.test(low)) return /narrow|condensed/.test(low) ? 'Arial Narrow' : /dejavu|vera/.test(low) ? 'Verdana' : 'Arial';
    for (var j = 0; j < OFFICE_LIKE.length; j++) if (OFFICE_LIKE[j][0].test(low)) return OFFICE_LIKE[j][1];
    return it && it.mono ? 'Courier New' : it && it.serif ? 'Times New Roman' : 'Arial';
  }
  /* the font policy on the page's items: 'office' (closest Office font), 'keep' (the PDF's names) or 'one' (one font) */
  function applyFonts(items, wo, log) {
    var policy = wo.fonts === 'keep' || wo.fonts === 'one' ? wo.fonts : 'office';
    if (policy === 'keep') return;
    var one = String(wo.oneFont || 'Arial').replace(/[<>&"]/g, '').slice(0, 31) || 'Arial';
    items.forEach(function (it) {
      var to = policy === 'one' ? one : officeFont(it.fam, it);
      if (to === it.fam || !to) return;
      if (it.fam) { var k = it.fam + '\u0001' + to; log[k] = (log[k] || 0) + (it.str || '').length; }
      it.fam = to;
    });
  }

  /* ---------- languages: Word's language tags, and which ones read right to left ---------- */
  var LANG_TAGS = { eng: 'en-US', en: 'en-US', ara: 'ar-SA', ar: 'ar-SA', fas: 'fa-IR', per: 'fa-IR', fa: 'fa-IR', urd: 'ur-PK', ur: 'ur-PK', heb: 'he-IL', he: 'he-IL', yid: 'yi-001',
    hin: 'hi-IN', hi: 'hi-IN', mar: 'mr-IN', ben: 'bn-IN', tam: 'ta-IN', tel: 'te-IN', guj: 'gu-IN', pan: 'pa-IN', kan: 'kn-IN', mal: 'ml-IN', nep: 'ne-NP', fra: 'fr-FR', fr: 'fr-FR',
    deu: 'de-DE', de: 'de-DE', spa: 'es-ES', es: 'es-ES', ita: 'it-IT', it: 'it-IT', por: 'pt-PT', pt: 'pt-PT', nld: 'nl-NL', nl: 'nl-NL', rus: 'ru-RU', ru: 'ru-RU', ukr: 'uk-UA',
    pol: 'pl-PL', ces: 'cs-CZ', tur: 'tr-TR', ell: 'el-GR', swe: 'sv-SE', dan: 'da-DK', nor: 'nb-NO', fin: 'fi-FI', hun: 'hu-HU', ron: 'ro-RO', vie: 'vi-VN', tha: 'th-TH',
    ind: 'id-ID', msa: 'ms-MY', chi_sim: 'zh-CN', chi_tra: 'zh-TW', zh: 'zh-CN', jpn: 'ja-JP', ja: 'ja-JP', kor: 'ko-KR', ko: 'ko-KR' };
  var RTL_LANGS = ['ar', 'fa', 'ur', 'he', 'yi', 'ps', 'sd', 'ug', 'ckb', 'dv', 'syr'];
  function langOf(code) {
    var c = String(code || '').trim();
    var tag = LANG_TAGS[c.toLowerCase()] || (/^[a-z]{2,3}(-[A-Za-z0-9]{2,8}){0,3}$/i.test(c) ? c : 'en-US');
    var p = tag.split('-')[0].toLowerCase();
    var rtl = RTL_LANGS.indexOf(p) >= 0, cjk = ['zh', 'ja', 'ko'].indexOf(p) >= 0;
    return { tag: tag, rtl: rtl, val: rtl || cjk ? 'en-US' : tag, eastAsia: cjk ? tag : null, bidi: rtl ? tag : null };
  }

  /* text items handed in by opts.itemsFor (read from a scan): the fields layoutPage needs, with safe values */
  function colourOf(v) {
    if (Array.isArray(v)) return hexOf(v);
    var s = String(v || '').replace('#', '');
    if (/^[0-9a-f]{3}$/i.test(s)) s = s.charAt(0) + s.charAt(0) + s.charAt(1) + s.charAt(1) + s.charAt(2) + s.charAt(2);
    return /^[0-9a-f]{6}$/i.test(s) ? s.toUpperCase() : null;
  }
  function normItems(list) {
    var out = [];
    list.forEach(function (it) {
      if (!it || it.str == null) return;
      var str = cleanText(String(it.str)).slice(0, 5000);
      if (!/\S/.test(str) || !isFinite(it.x0) || !isFinite(it.y)) return;
      var size = +it.size > 0 ? +it.size : Math.max(4, (+it.bottom - +it.top) || 10);
      var o = { str: str, x0: +it.x0, y: +it.y, size: size, x1: isFinite(it.x1) ? +it.x1 : +it.x0 + size * 0.5 * str.length,
        top: isFinite(it.top) ? +it.top : +it.y - size * 0.8, bottom: isFinite(it.bottom) ? +it.bottom : +it.y + size * 0.2,
        fam: it.fam ? String(it.fam).replace(/[<>&"]/g, '').slice(0, 31) : null, bold: !!it.bold, italic: !!it.italic, color: colourOf(it.color) || '000000',
        inv: !!it.inv, rot: !!it.rot, u: !!it.u, strike: !!it.strike, link: it.link ? safeUrl(it.link) : null, ocr: !!it.ocr, conf: isFinite(it.conf) ? +it.conf : null,
        mono: !!it.mono, serif: !!it.serif, sp: isFinite(it.sp) ? clamp(+it.sp, -20, 50) : 0 };
      if (it.picText) o.picText = true;
      var hl = it.highlight ? colourOf(it.highlight) : null;
      if (hl) o.highlight = hl;
      if (o.x1 < o.x0) { var t = o.x0; o.x0 = o.x1; o.x1 = t; }
      out.push(o);
    });
    return out;
  }

  /* ---------- text read from a scan: LE.ocr.pageModel (contract C1) → converter items (spec 5.1) ----------
     Lines and words in PDF points (top-left, the page's unrotated viewport) become runs of words that share a style, in the
     same shape readPage gives, so layoutPage finds headings, lists, columns and tables in them as in real text. */
  var OCR_FAMS = [[/^(arimo|liberation sans|helvetica|arial)/i, 'Arial', false, false], [/^(tinos|liberation serif|times)/i, 'Times New Roman', true, false],
    [/^(cousine|courier|liberation mono)/i, 'Courier New', false, true], [/^(eb garamond|garamond)/i, 'Garamond', true, false], [/^merriweather/i, 'Georgia', true, false]];
  function ocrFamily(f, st) {
    var s = String(f || '').trim();
    for (var i = 0; i < OCR_FAMS.length; i++) if (OCR_FAMS[i][0].test(s)) return { fam: OCR_FAMS[i][1], serif: OCR_FAMS[i][2], mono: OCR_FAMS[i][3] || !!(st && st.mono) };
    if (!s) return { fam: null, serif: false, mono: !!(st && st.mono) };
    return { fam: s.replace(/[<>&"]/g, '').slice(0, 31), serif: /serif|garamond|merriweather/i.test(s) && !/sans/i.test(s), mono: !!(st && st.mono) };
  }
  /* ink read from pixels is never quite black: near-black and near-grey dark ink is plain text colour */
  function ocrColour(c) {
    var h = colourOf(c);
    if (!h) return '000000';
    var r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    return mx < 90 && mx - mn < 40 ? '000000' : h;
  }
  /* The font size when no style was measured (LE.ocrStyle not here). The reader's line size is the ink height above the
     baseline: the cap and ascender height (about 0.72 em in Arial and Times; 0.72 measured on the scanned letter in the
     tests) when the line has a capital, a digit or a tall letter, the x-height (about 0.5 em) when it has none. Without a
     size, the line box (ascender to descender plus a little room, about 1.28 em measured) stands in. */
  var INK_CAP = 0.72, INK_X = 0.5, INK_BOX = 1.28;
  var TALL = /[A-Z0-9bdfhijklt!?%&#@$\/\\()\[\]{}|]|[^\x00-\x7F]/;
  function inkSize(text, ink, boxH) {
    if (ink > 0) return ink / (TALL.test(String(text || '')) ? INK_CAP : INK_X);
    return boxH > 0 ? boxH / INK_BOX : 10;
  }
  var OCR_MARK = /^([•◦▪▫■□●○◆◇►▸‣⁃∙·➢✓✔❖–—\-\*−]|\(?(\d{1,3}|[a-zA-Z]|[ivxlcdm]{1,7}|[IVXLCDM]{1,7})[.)])$/;
  /* model: a PageModel. o: { minConfidence (0-100: words under it are left out), keep(bbox) → bool (only these lines), map(x, y) → [x, y]
     (page points to the converter's page frame, for pages with /Rotate), picText (flag the items as words inside a picture) } */
  function ocrItems(model, o) {
    o = o || {};
    var minC = +o.minConfidence || 0, map = o.map || null, out = [];
    if (!model || !Array.isArray(model.lines)) return out;
    var mb = function (b) {
      if (!map) return { x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h };
      var p = [map(b.x, b.y), map(b.x + b.w, b.y), map(b.x + b.w, b.y + b.h), map(b.x, b.y + b.h)];
      var xs = p.map(function (q) { return q[0]; }), ys = p.map(function (q) { return q[1]; });
      return { x0: Math.min.apply(null, xs), y0: Math.min.apply(null, ys), x1: Math.max.apply(null, xs), y1: Math.max.apply(null, ys) };
    };
    model.lines.forEach(function (ln) {
      if (!ln || !ln.bbox || !Array.isArray(ln.words)) return;
      var lb = mb(ln.bbox);
      if (o.keep && !o.keep({ x0: lb.x0, top: lb.y0, x1: lb.x1, bottom: lb.y1 })) return;
      var ls = ln.style || {};
      var words = ln.words.filter(function (w) { return w && w.bbox && /\S/.test(String(w.text || '')) && !(minC && +w.confidence < minC); });
      if (!words.length) return;
      var lineSize = +ls.size > 0 ? +ls.size : inkSize(ln.text || words.map(function (w) { return w.text; }).join(' '), +ln.size, lb.y1 - lb.y0);
      lineSize = clamp(lineSize, 3, 400);
      /* the baseline, in the converter's frame: one y for a level line, so its runs stay one row */
      var bl = ln.baseline || { x0: ln.bbox.x, y0: ln.bbox.y + ln.bbox.h, x1: ln.bbox.x + ln.bbox.w, y1: ln.bbox.y + ln.bbox.h };
      var b0 = map ? map(bl.x0, bl.y0) : [bl.x0, bl.y0], b1 = map ? map(bl.x1, bl.y1) : [bl.x1, bl.y1];
      var ang = Math.atan2(b1[1] - b0[1], b1[0] - b0[0]) * 180 / Math.PI;
      var rot = Math.abs(ang) > 30;
      var level = Math.abs(ang) < 4;
      var yAt = function (x) {
        if (level || rot || Math.abs(b1[0] - b0[0]) < 1) return (b0[1] + b1[1]) / 2;
        return b0[1] + (b1[1] - b0[1]) * clamp((x - b0[0]) / (b1[0] - b0[0]), 0, 1);
      };
      var run = null, marker = null;
      var flush = function () { if (run) { out.push(run.it); run = null; } };
      words.forEach(function (w, wi) {
        /* a list marker read as its own word ("•", "1.", "a)") joins the first word: one run, so the line is a list item */
        if (wi === 0 && words.length > 1 && OCR_MARK.test(String(w.text).trim())) { marker = w; return; }
        var st = Object.assign({}, ls, w.style || {});
        var wb = mb(w.bbox);
        if (marker) {
          var mbx = mb(marker.bbox);
          wb = { x0: Math.min(mbx.x0, wb.x0), y0: Math.min(mbx.y0, wb.y0), x1: wb.x1, y1: Math.max(mbx.y1, wb.y1) };
          w = { text: String(marker.text).trim() + ' ' + String(w.text).trim(), confidence: w.confidence };
          marker = null;
        }
        var size = +st.size > 0 && Math.abs(+st.size - lineSize) > lineSize * 0.12 ? clamp(+st.size, 3, 400) : lineSize;
        var f = ocrFamily(st.family, st);
        var bold = +st.weight >= 600 || st.weight === 'bold', italic = !!st.italic, color = ocrColour(st.color);
        var hl = st.highlight ? colourOf(st.highlight) : null;
        var conf = isFinite(+w.confidence) ? +w.confidence : null;
        var unsure = conf != null && conf < 60;
        var key = [f.fam, bold, italic, color, !!st.underline, !!st.strike, hl, size, unsure].join('|');
        var gap = run ? wb.x0 - run.it.x1 : 0;
        if (run && run.key === key && gap < lineSize * 1.2 && gap > -lineSize) {
          run.it.str += ' ' + String(w.text).trim();
          run.it.x1 = Math.max(run.it.x1, wb.x1);
          if (conf != null) run.it.conf = run.it.conf == null ? conf : Math.min(run.it.conf, conf);
          return;
        }
        flush();
        var y = yAt((wb.x0 + wb.x1) / 2);
        var it = { str: String(w.text).trim(), x0: wb.x0, x1: wb.x1, y: y, top: Math.min(wb.y0, y - size * 0.8), bottom: Math.max(Math.min(wb.y1, y + size * 0.3), y + size * 0.2), size: size,
          fam: f.fam, serif: f.serif, mono: f.mono, bold: bold, italic: italic, color: color, u: !!st.underline, strike: !!st.strike, link: null, ocr: true, conf: conf, rot: rot,
          sp: isFinite(+st.letterSpacing) && Math.abs(+st.letterSpacing) >= 0.02 ? +st.letterSpacing * size : 0 };
        if (hl) it.highlight = hl;
        if (o.picText) it.picText = true;
        run = { key: key, it: it };
      });
      flush();
    });
    return out;
  }

  /* which pages are read (opts.ocr.pages), from the same rule LE.ocr.status uses: little text (25 letters or fewer, invisible text
     counts) and a picture is a scan. 'all' also reads pages with no text and no picture (text drawn as shapes). With
     insidePictures, a normal page with pictures has the words inside them read ('pictures'). */
  var SCAN_CHARS = 25;
  /* A whole page read: the page's own visible words stay, and only read lines over none of them are added. */
  function withRead(items, read) {
    var real = items.filter(function (it) { return !it.inv && String(it.str || '').trim(); });
    if (!real.length) return read;
    return real.concat(read.filter(function (b) {
      return !real.some(function (it) { return Math.min(it.x1, b.x1) - Math.max(it.x0, b.x0) > 0 && Math.min(it.bottom, b.bottom) - Math.max(it.top, b.top) > (b.bottom - b.top) * 0.4; });
    }));
  }
  function ocrWhich(an, pageIndex, oc) {
    var chars = an.items.reduce(function (s, it) { return s + String(it.str || '').replace(/\s/g, '').length; }, 0);
    var visible = an.items.reduce(function (s, it) { return s + (it.inv ? 0 : String(it.str || '').replace(/\s/g, '').length); }, 0);
    /* a scan, as layoutPage calls it: a picture over most of the page and almost no visible text. A cover with a small
       logo and a title is not one: its real text stays, and only its pictures are read (when asked) */
    var big = an.pics.some(function (p) { return p.area > an.w * an.h * 0.6; });
    var listed = Array.isArray(oc.pages) ? oc.pages.indexOf(pageIndex) >= 0 : true;
    if (!listed) return null;
    if (chars <= SCAN_CHARS && visible < 12 && (big || oc.pages === 'all' || Array.isArray(oc.pages))) return 'page';
    if (oc.insidePictures && an.pics.some(function (p) { return (p.x1 - p.x0) >= 36 && (p.bottom - p.top) >= 18 && p.area >= an.w * an.h * 0.01; })) return 'pictures';
    return null;
  }
  /* The text styles (LE.ocrStyle, module 'ocrstyle') are loaded before the first page is read, so the sizes, weights and
     families are measured and not guessed from the ink (inkSize). The module is small code with local faces, never a
     model; when it cannot load, reading goes on without it. */
  var styleTry = null;
  function styleModule() {
    var ready = function () { return LE.ocrStyle && typeof LE.ocrStyle.ready === 'function' ? Promise.resolve(LE.ocrStyle.ready()).catch(function () {}) : null; };
    if (LE.ocrStyle && typeof LE.ocrStyle.analyze === 'function') return Promise.resolve(ready());
    if (!styleTry) {
      styleTry = (LE.modules && typeof LE.modules.need === 'function' ? Promise.resolve(LE.modules.need('ocrstyle')) : Promise.reject(new Error('no loader')))
        .then(ready, function () { styleTry = null; });
    }
    return styleTry;
  }
  /* reads one page with LE.ocr.pageModel and returns its items; the report row goes in report.ocr.pages. hold (optional):
     the page's render is handed over in hold.canvas (with hold.scale, pixels per point, and hold.release()) instead of being
     released, so a Word scan that keeps its picture does not render the page a second time */
  async function ocrPage(pdf, an, pageIndex, how, oc, report, hold) {
    var O = LE.ocr;
    var aborted = function () { return oc.signal && oc.signal.aborted; };
    var model = null;
    try {
      model = await O.pageModel(pdf, { page: pageIndex, langs: oc.langs, tier: oc.tier, dpi: oc.dpi, signal: oc.signal, onProgress: oc.onProgress,
        confirmed: !!oc.confirmed, quiet: !!oc.quiet, minConfidence: oc.minConfidence, styles: oc.styles !== false });
    } catch (e) {
      if (aborted() || (e && (e.name === 'AbortError' || e.cancelled))) throw cancelErr();
      if (oc.strict) throw e;
      report.ocr.failed.push({ page: pageIndex, error: String(e && e.message || e).slice(0, 300), code: e && e.code || null });
      return null;
    }
    try {
      var map = null;
      if (model.rotate) {
        var v0 = an.page.getViewport({ scale: 1, rotation: 0 }), vr = an.page.getViewport({ scale: 1 });
        map = function (x, y) { var p = v0.convertToPdfPoint(x, y); return vr.convertToViewportPoint(p[0], p[1]); };
      }
      var keep = null;
      if (how === 'pictures') {
        /* only lines inside a picture, and not over the page's own text */
        var boxes = an.pics.map(function (p) { return { x0: Math.max(0, p.x0), top: Math.max(0, p.top), x1: Math.min(an.w, p.x1), bottom: Math.min(an.h, p.bottom) }; });
        var real = an.items.filter(function (it) { return !it.inv; });
        keep = function (b) {
          var cx = (b.x0 + b.x1) / 2, cy = (b.top + b.bottom) / 2;
          if (!boxes.some(function (p) { return cx >= p.x0 && cx <= p.x1 && cy >= p.top && cy <= p.bottom; })) return false;
          return !real.some(function (it) { return Math.min(it.x1, b.x1) - Math.max(it.x0, b.x0) > 0 && Math.min(it.bottom, b.bottom) - Math.max(it.top, b.top) > (b.bottom - b.top) * 0.4; });
        };
      }
      var items = ocrItems(model, { minConfidence: oc.minConfidence, map: map, keep: keep, picText: how === 'pictures' });
      var words = 0, unsure = 0;
      /* runs never mix sure and unsure words, so an unsure run's words are all unsure */
      items.forEach(function (it) { var n = it.str.split(/\s+/).filter(Boolean).length; words += n; if (it.conf != null && it.conf < 60) unsure += n; });
      var row = { page: pageIndex, how: how === 'pictures' ? 'pictures' : 'page', engine: model.engine || null, tier: model.tier || null, words: words, uncertain: unsure,
        confidence: Math.round(model.confidence || 0), ms: model.ms || 0, weak: how === 'page' && (words < 5 || (model.confidence || 0) < 50) };
      if (model.fallback) { row.fallback = model.fallback; if (!report.ocr.fallback) report.ocr.fallback = model.fallback; }
      report.ocr.pages.push(row);
      if (row.engine && report.ocr.engines.indexOf(row.engine) < 0) report.ocr.engines.push(row.engine);
      if (row.tier && report.ocr.tiers.indexOf(row.tier) < 0) report.ocr.tiers.push(row.tier);
      report.ocr.words += words; report.ocr.uncertain += row.uncertain;
      if (row.weak) report.ocr.weak.push(pageIndex);
      return items;
    } finally {
      if (hold && how === 'page' && model && model.canvas && model.canvas.width > 1 && typeof model.release === 'function') {
        hold.canvas = model.canvas; hold.scale = +model.scale || model.canvas.width / Math.max(1, an.w);
        hold.release = function () { try { model.release(); } catch (e) {} hold.canvas = null; };
      } else { try { if (model && model.release) model.release(); } catch (e) {} }
    }
  }
  /* opts.ocr as an object turns on reading (C4); itemsFor, when given, is the caller's own reader and wins */
  function ocrSetup(opts) {
    var oc = opts.ocr;
    if (!oc || typeof oc !== 'object' || typeof opts.itemsFor === 'function') return null;
    oc = Object.assign({ pages: 'auto', insidePictures: false, minConfidence: 0 }, oc);
    oc.langs = Array.isArray(oc.langs) && oc.langs.length ? oc.langs.slice(0, 3) : [opts.lang || 'eng'];
    oc.minConfidence = clamp(+oc.minConfidence || 0, 0, 100);
    return oc;
  }
  function ocrReport(oc) {
    return { langs: oc.langs.slice(), tier: oc.tier || 'auto', pages: [], words: 0, uncertain: 0, weak: [], engines: [], tiers: [], failed: [], available: !!(LE.ocr && typeof LE.ocr.pageModel === 'function') };
  }

  /* ---------- options: the panel's groups (C4), with the older flat options still read ---------- */
  function optionsOf(opts) {
    var w = Object.assign({ layout: 'editable', fonts: 'office', oneFont: 'Arial', pictures: true, tables: true, headersFooters: true, columns: true, drawings: true,
      lines: 'join', hyphens: true, pageSize: 'pdf', links: true, imageQuality: 'balanced', scanPicture: null }, opts.word || {});
    if (!w.scanPicture) w.scanPicture = opts.scanPicture || (w.layout === 'exact' ? 'behind' : 'none');
    var p = Object.assign({ slides: opts.pictures ? 'pictures' : 'editable', slideSize: 'pdf', fit: 'fit', boxes: 'paragraph', notes: false, bgQuality: 'high', scan: 'picture-text' }, opts.ppt || {});
    var x = Object.assign({ format: opts.format === 'csv' ? 'csv' : 'xlsx', csvSep: ',', csvFiles: 'per-table', sheets: opts.sheets || 'table', textOutside: false, typed: opts.typed !== false,
      numberStyle: 'auto', dateOrder: 'auto', formatting: true, freeze: true, joinPages: true, formFields: true, tables: null }, opts.excel || {});
    /* CSV has no form-fields or other-text sheet (the panel does not offer them): one file means one file */
    if (x.format === 'csv') { x.formFields = false; x.textOutside = false; }
    if (x.format === 'csv' && x.csvFiles === 'one') x.sheets = 'one';
    else if (x.format === 'csv' && x.sheets === 'page') x.sheets = 'table';
    return { word: w, ppt: p, excel: x };
  }
  var IMGQ = { balanced: [2400, 2, 0.88], high: [3200, 2.6, 0.92], max: [4200, 3.2, 0.95] };

  /* convert(bytes | pdf.js document, opts) → { bytes, mime, ext, report }
     opts: { format: 'docx'|'xlsx'|'pptx'|'csv', pages, password, askPassword(reason) → Promise<string|null>,
       ocr: false (no text from scans) | true (the text a scan already carries, nothing read) |
            { langs, tier, pages: 'auto'|'all'|[0-based], insidePictures, minConfidence (0-100), dpi, confirmed, quiet, signal, onProgress, strict }
            (scans read on this device with LE.ocr.pageModel, straight into the layout; the caller asks about the download first and
            passes confirmed: true. A page that cannot be read is listed in report.ocr.failed and kept as a picture, unless strict),
       onProgress(done, total, label), signal: { aborted } | AbortSignal, title, lang (an OCR language or a BCP 47 tag),
       itemsFor: async (pdf.js page, 0-based index) → text items | null (text read from a scan, used as the page's text),
       word: { layout: 'editable'|'exact'|'picture', fonts: 'office'|'keep'|'one', oneFont, pictures, tables, headersFooters, columns, drawings,
               lines: 'join'|'keep', hyphens, pageSize: 'pdf'|'a4'|'letter', links, imageQuality: 'balanced'|'high'|'max', scanPicture: 'page'|'behind'|'none' },
       ppt: { slides: 'editable'|'full'|'picture-text'|'pictures', slideSize: 'pdf'|'16:9'|'4:3'|'a4p'|'a4l', fit: 'fit'|'fill', boxes: 'paragraph'|'line', notes,
              bgQuality: 'balanced'|'high'|'max', scan: 'picture-text'|'text' },
       excel: { format: 'xlsx'|'csv', csvSep: ','|';'|'\t', csvFiles: 'per-table'|'one', sheets: 'table'|'page'|'one', textOutside, typed,
                numberStyle: 'auto'|'1,234.56'|'1.234,56'|'1 234,56', dateOrder: 'auto'|'dmy'|'mdy', formatting, freeze, joinPages, formFields,
                tables: [{ id (from detect), include, header (index of the last header row, -1 none), cells: [[text]] }] },
       older flat options: scanPicture, pictures (pptx pictures only), sheets, typed }
     report: { pages, tables, images, headings, lists, columns, slides, textBoxes, scanned: [0-based], textOnly, fonts: [{ from, to, chars }], mode, headers, footers, fields, files, ms,
       reusedRenders (Word scan pictures taken from the reader's own render, not rendered again),
       perPage: [{ page (0-based), picture, scan, read (text found on a scan), tables, pictures, words (read from a scan), uncertain }],
       ocr (with opts.ocr as an object): { langs, tier, pages: [{ page, how: 'page'|'pictures', engine, tier, words, uncertain, confidence, ms, weak, fallback? }],
         words, uncertain, weak: [page], engines, tiers, failed: [{ page, error, code }], available (false: the text reader is not loaded), fallback? } } */
  async function convert(src, opts) {
    opts = Object.assign({ format: 'docx' }, opts || {});
    var fmt = { word: 'docx', excel: 'xlsx', ppt: 'pptx', powerpoint: 'pptx', csv: 'xlsx' }[opts.format] || opts.format;
    if (!MIME[fmt] || fmt === 'csv' || fmt === 'zip') throw new Error('Unknown format ' + opts.format);
    var O = optionsOf(opts);
    var csv = fmt === 'xlsx' && O.excel.format === 'csv';
    var picture = fmt === 'docx' && O.word.layout === 'picture';
    var lang = opts.lang || O.word.lang || (opts.ocr && opts.ocr.langs && opts.ocr.langs[0]) || null;
    var t0 = Date.now();
    var lib = await pdfjs();
    var D = LE.pdfDocs || null;
    var opened = await openPdf(lib, src, opts);
    var pdf = opened.pdf;
    var report = { format: csv ? 'csv' : fmt, pages: 0, tables: 0, images: 0, headings: 0, lists: 0, columns: 0, slides: 0, textBoxes: 0, scanned: [], textOnly: false, warnings: [], fonts: [], perPage: [] };
    var oc = ocrSetup(opts);
    if (oc) report.ocr = ocrReport(oc);
    var meta = { title: opts.title || '' };
    var fontLog = {};
    try {
      if (!meta.title) { try { var md = await pdf.getMetadata(); meta.title = (md && md.info && md.info.Title) || ''; meta.author = md && md.info && md.info.Author; } catch (e) {} }
      var pages = pageList(opts.pages, pdf.numPages).slice(0, 2000);
      if (!pages.length) throw new Error('No pages to convert');
      var stopped = function () { return opts.signal && opts.signal.aborted || (opts.isCancelled && opts.isCancelled()); };
      var progress = function (done, total, label) { if (stopped()) throw cancelErr(); if (opts.onProgress) opts.onProgress(done, total, label); };
      var steps = pages.length * 2;
      var models = [];
      var ctx = { leadRatio: 1.2 };
      var IQ = IMGQ[O.word.imageQuality] || IMGQ.balanced;
      for (var i = 0; i < pages.length; i++) {
        progress(i, steps, 'Reading page ' + (i + 1) + ' of ' + pages.length);
        if (picture) {
          /* Picture perfect: each page as a picture, nothing else read */
          var pg = await pdf.getPage(pages[i] + 1);
          var vp = pg.getViewport({ scale: 1 });
          var pc = await renderPage(pg, pageScale(vp.width, vp.height, IQ[0], IQ[1]), {});
          var pimg = await encode(pc, 'image/jpeg', IQ[2]);
          release(pc);
          try { pg.cleanup(); } catch (e) {}
          models.push({ w: vp.width, h: vp.height, index: pages[i], blocks: [], floats: [], tables: [], margin: { l: 18, r: 18, t: 18, b: 18 }, pageImage: pimg });
          report.perPage.push({ page: pages[i], picture: true, scan: false, read: false, tables: 0, pictures: 1, words: 0, uncertain: 0 });
          if (i % 2 === 1) await tick();
          continue;
        }
        var an = await readPage(lib, pdf, pages[i], opts);
        /* a Word scan that keeps its picture takes it from the render the reader made (no second render) */
        var hold = fmt === 'docx' ? {} : null;
        try {
        if (typeof opts.itemsFor === 'function') {
          var inj = await opts.itemsFor(an.page, pages[i]);
          if (Array.isArray(inj) && inj.length) an.items = normItems(inj);
          if (stopped()) throw cancelErr();
        } else if (oc && report.ocr.available) {
          /* scans (and, when asked, the pictures on normal pages) read on this device, straight into the layout (spec 5.1) */
          var how = ocrWhich(an, pages[i], oc);
          if (how) {
            progress(i, steps, 'Reading the text on page ' + (i + 1) + ' of ' + pages.length);
            if (oc.styles !== false) await styleModule();
            var got = await ocrPage(pdf, an, pages[i], how, Object.assign({}, oc, { signal: oc.signal || opts.signal }), report, hold);
            if (stopped()) throw cancelErr();
            if (got && got.length) { var ni = normItems(got); an.items = how === 'page' ? withRead(an.items, ni) : an.items.concat(ni); }
          }
        }
        if (fmt === 'docx') applyFonts(an.items, O.word, fontLog);
        var lo = fmt === 'docx' ? { ocr: opts.ocr !== false, keepBackground: false, drawings: O.word.drawings !== false, pictures: O.word.pictures !== false, tables: O.word.tables !== false, columns: O.word.columns !== false,
          picTextAfter: O.word.layout !== 'exact' }
          : fmt === 'pptx' ? { ocr: opts.ocr !== false, keepBackground: true, drawings: false } : { ocr: opts.ocr !== false, keepBackground: false, drawings: false };
        var m = layoutPage(an, lo, fmt === 'pptx' && O.ppt.slides !== 'full' ? null : D, ctx);
        m.an = an;
        m.tables.forEach(function (t, k) { t.id = 'p' + (m.index + 1) + 't' + (k + 1); });
        if (fmt === 'xlsx') { m.allItems = an.items; m.fields = an.fields; }
        if (m.scan) report.scanned.push(pages[i]);
        /* what this page became, for the panel's page-by-page report: words read from a scan, and how many of them are uncertain */
        var readW = 0, unsure = 0;
        an.items.forEach(function (it) { if (it.ocr || (m.scan && it.inv)) { var n = String(it.str).split(/\s+/).filter(Boolean).length; readW += n; if (it.conf != null && it.conf < 60) unsure += n; } });
        report.perPage.push({ page: pages[i], picture: false, scan: !!m.scan, read: !!m.ocrText, tables: m.tables.length, pictures: m.pics || 0, words: readW, uncertain: unsure });
        var sp = O.word.scanPicture;
        if (m.scan && fmt === 'docx' && (!m.ocrText || sp === 'behind' || sp === 'page')) {
          var want = pageScale(an.w, an.h, IQ[0], IQ[1]), full = null;
          if (hold && hold.canvas && hold.scale >= want * 0.9) {
            /* the reader's render is sharp enough for the chosen image quality: scaled down to it, not rendered again */
            var kq = Math.min(1, want / hold.scale);
            if (kq >= 0.999) full = hold.canvas;   /* released after encoding, below */
            else {
              full = canvas(hold.canvas.width * kq, hold.canvas.height * kq);
              var fx = full.getContext('2d');
              fx.imageSmoothingQuality = 'high';
              fx.drawImage(hold.canvas, 0, 0, full.width, full.height);
              hold.release();
            }
            report.reusedRenders = (report.reusedRenders || 0) + 1;
          }
          if (!full) full = await renderPage(an.page, want, {});
          m.scanImage = await encode(full, 'image/jpeg', IQ[2]);
          m.scanImage.w = an.w; m.scanImage.h = an.h;
          release(full);
          report.images++;
        }
        } finally { if (hold && hold.release) hold.release(); }
        models.push(m);
        if (fmt === 'xlsx') { an.page.cleanup(); m.an = null; }
        if (i % 2 === 1) await tick();
      }
      report.pages = pages.length;
      var stepFn = async function (k, n) { progress(pages.length + k, steps, (fmt === 'pptx' ? 'Making slide ' : 'Writing page ') + (k + 1) + ' of ' + n); await tick(); };
      var bytes, mime = MIME[fmt], ext = fmt;
      if (fmt === 'docx') bytes = await buildDocx(models, meta, Object.assign({}, opts, { word: O.word, numPages: pdf.numPages, lang: lang, onStep: stepFn }), report);
      else if (fmt === 'pptx') bytes = await buildPptx(models, meta, Object.assign({}, opts, { ppt: O.ppt, lang: lang, onStep: stepFn }), report);
      else {
        progress(pages.length, steps, csv ? 'Writing the CSV' : 'Writing the spreadsheet');
        var sheets = sheetsFrom(models, Object.assign({}, O.excel, csv ? { formatting: false } : {}), report);
        if (!sheets.length) { var e0 = new Error(report.scanned.length === pages.length ? 'These pages are scans with no text to read. Read the text in them first.' : 'No tables or text found on these pages.'); e0.code = 'empty'; throw e0; }
        if (csv) {
          var out = await buildCsv(sheets, O.excel);
          bytes = out.bytes; mime = out.mime; ext = out.ext;
          report.files = out.files;
        } else bytes = await buildXlsx(sheets, meta, O.excel);
        report.sheets = sheets.map(function (s) { return s.finalName || s.name; });
      }
      models.forEach(function (mm) { if (mm.an && mm.an.page) { try { mm.an.page.cleanup(); } catch (e) {} } });
      Object.keys(fontLog).forEach(function (k) { var p = k.split('\u0001'); report.fonts.push({ from: p[0], to: p[1], chars: fontLog[k] }); });
      report.fonts.sort(function (a, b) { return b.chars - a.chars; });
      progress(steps, steps, 'Done');
      report.ms = Date.now() - t0;
      return { bytes: bytes, mime: mime, ext: ext, report: report };
    } finally {
      if (opened.own) { try { pdf.destroy(); } catch (e) {} }
    }
  }

  /* detect(src, { pages, password, askPassword, itemsFor, onProgress, signal }) → the tables the Excel export would find, for its preview:
     { pages: [{ index (0-based), scan, fields, tables: [{ id, page, rows, cols, preview: [[text]], header (index of the last header row, -1 none), ruled, box }] }], numPages } */
  async function detect(src, opts) {
    opts = opts || {};
    var lib = await pdfjs();
    var D = LE.pdfDocs || null;
    var opened = await openPdf(lib, src, opts);
    var pdf = opened.pdf;
    try {
      var pages = pageList(opts.pages, pdf.numPages).slice(0, 2000);
      var stopped = function () { return opts.signal && opts.signal.aborted || (opts.isCancelled && opts.isCancelled()); };
      var ctx = { leadRatio: 1.2 }, out = [];
      var oc = ocrSetup(opts), rep = { ocr: oc ? ocrReport(oc) : null };
      for (var i = 0; i < pages.length; i++) {
        if (stopped()) throw cancelErr();
        if (opts.onProgress) opts.onProgress(i, pages.length, 'Looking for tables on page ' + (i + 1) + ' of ' + pages.length);
        var an = await readPage(lib, pdf, pages[i], opts);
        if (typeof opts.itemsFor === 'function') {
          var inj = await opts.itemsFor(an.page, pages[i]);
          if (Array.isArray(inj) && inj.length) an.items = normItems(inj);
        } else if (oc && rep.ocr.available) {
          var how = ocrWhich(an, pages[i], oc);
          if (how) {
            if (oc.styles !== false) await styleModule();
            var got = await ocrPage(pdf, an, pages[i], how, Object.assign({}, oc, { signal: oc.signal || opts.signal }), rep);
            if (stopped()) throw cancelErr();
            if (got && got.length) { var ni = normItems(got); an.items = how === 'page' ? withRead(an.items, ni) : an.items.concat(ni); }
          }
        }
        var m = layoutPage(an, { ocr: opts.ocr !== false, keepBackground: false, drawings: false }, D, ctx);
        var tables = m.tables.map(function (t, k) {
          var g = tableGrid(t);
          var rows = g.rows.map(function (r) { return (r || []).map(function (c) { return c && !c.blank ? c.text : ''; }); });
          return { id: 'p' + (m.index + 1) + 't' + (k + 1), page: m.index, rows: rows.length, cols: rows.reduce(function (n, r) { return Math.max(n, r.length); }, 0),
            preview: rows.slice(0, 1000), header: g.header ? Math.max(0, (g.hrows || 1) - 1) : -1, ruled: !!t.ruled,
            box: { x: t.x0, y: t.top, w: t.x1 - t.x0, h: t.bottom - t.top } };
        });
        out.push({ index: pages[i], scan: !!m.scan, fields: an.fields.length, tables: tables });
        try { an.page.cleanup(); } catch (e) {}
        if (i % 2 === 1) await tick();
      }
      if (opts.onProgress) opts.onProgress(pages.length, pages.length, 'Done');
      var res = { pages: out, numPages: pdf.numPages };
      if (rep.ocr) res.ocr = rep.ocr;
      return res;
    } finally {
      if (opened.own) { try { pdf.destroy(); } catch (e) {} }
    }
  }

  /* convertMany([{ name, bytes, password? }], opts) → one ZIP of the converted files, with a report for each
     ({ name, file, ok, report } or { name, ok: false, error, code }); a file that fails does not stop the others */
  async function convertMany(list, opts) {
    opts = opts || {};
    if (!Array.isArray(list) || !list.length) throw new Error('No files to convert');
    var Z = await zipLib();
    var z = new Z(), reports = [], used = {}, ok = 0;
    function unique(n) { var base = n, k = 2, dot = n.lastIndexOf('.'); while (used[n.toLowerCase()]) n = (dot > 0 ? base.slice(0, dot) : base) + ' (' + (k++) + ')' + (dot > 0 ? base.slice(dot) : ''); used[n.toLowerCase()] = 1; return n; }
    for (var i = 0; i < list.length; i++) {
      var f = list[i] || {};
      var base = String(f.name || '').replace(/\.pdf$/i, '').split('').filter(function (ch) { return ch.charCodeAt(0) >= 32; }).join('').replace(/[\\\/:*?"<>|]+/g, ' ').replace(/^\.+/, '').trim().slice(0, 120) || 'document ' + (i + 1);
      var idx = i;
      var o = Object.assign({}, opts, {
        title: base, password: f.password != null ? f.password : opts.password,
        onProgress: opts.onProgress ? function (dn, tt, label) { opts.onProgress(idx * 1000 + Math.round(dn / Math.max(1, tt) * 1000), list.length * 1000, (list.length > 1 ? 'File ' + (idx + 1) + ' of ' + list.length + ': ' : '') + label); } : null
      });
      try {
        var res = await convert(f.bytes, o);
        var name;
        if (res.ext === 'zip') {
          /* several CSV files: a folder for this PDF */
          var inner = await Z.loadAsync(res.bytes);
          var folder = unique(base);
          var names = Object.keys(inner.files).filter(function (n) { return !inner.files[n].dir; });
          for (var j = 0; j < names.length; j++) z.file(folder + '/' + names[j], await inner.file(names[j]).async('uint8array'), { binary: true });
          name = folder + '/';
        } else {
          name = unique(base + '.' + res.ext);
          z.file(name, res.bytes, { binary: true });
        }
        reports.push({ name: f.name || base, file: name, ok: true, ext: res.ext, size: res.bytes.length, report: res.report });
        ok++;
      } catch (e) {
        if (e && e.cancelled && e.code !== 'password') throw e;
        reports.push({ name: f.name || base, ok: false, error: String(e && e.message || e), code: e && e.code || null });
      }
      await tick();
    }
    if (!ok) { var err = new Error(reports[0].error || 'Nothing could be converted'); err.code = 'none-converted'; err.reports = reports; throw err; }
    var bytes = await z.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 }, mimeType: 'application/zip' });
    return { bytes: bytes, mime: 'application/zip', ext: 'zip', reports: reports };
  }

  /* scanned pages (pictures with little or no text) of a file, 0-based. One rule for the whole studio: LE.ocr.status (the
     Scan & read text module) when it is here; otherwise the same rule here (25 letters or fewer, invisible text counted, and a
     picture painted). opts: { maxPages, password, askPassword } */
  async function scannedPages(src, opts) {
    opts = opts || {};
    var lib = await pdfjs();
    var opened = await openPdf(lib, src, opts);
    var out = [];
    try {
      if (LE.ocr && typeof LE.ocr.status === 'function') {
        var st = await LE.ocr.status(opened.pdf, { maxPages: opts.maxPages || 2000 });
        return (st && st.scans || []).slice();
      }
      var n = Math.min(opened.pdf.numPages, opts.maxPages || 2000);
      var O = lib.OPS;
      for (var i = 0; i < n; i++) {
        var page = await opened.pdf.getPage(i + 1);
        var tc = await page.getTextContent();
        var chars = tc.items.reduce(function (s, it) { return s + String(it.str || '').replace(/\s/g, '').length; }, 0);
        if (chars <= SCAN_CHARS) {
          var opl = await page.getOperatorList();
          if (opl.fnArray.some(function (f) { return f === O.paintImageXObject || f === O.paintInlineImageXObject || f === O.paintJpegXObject || f === O.paintImageXObjectRepeat; })) out.push(i);
        }
        page.cleanup();
        if (i % 8 === 7) await tick();
      }
    } finally { if (opened.own) { try { opened.pdf.destroy(); } catch (e) {} } }
    return out;
  }

  LE.pdfToOffice = {
    convert: convert,
    detect: detect,
    convertMany: convertMany,
    scannedPages: scannedPages,
    formats: { word: 'docx', excel: 'xlsx', ppt: 'pptx', csv: 'csv' },
    mime: MIME,
    _internals: { readPage: function (pdf, i) { return pdfjs().then(function (lib) { return readPage(lib, pdf, i, {}); }); }, layoutPage: layoutPage, typeCell: typeCell, columnStyle: columnStyle, cleanFamily: cleanFamily, markerOf: markerOf, paragraphs: paragraphs, buildXlsx: buildXlsx, serial: serial,
      officeFont: officeFont, langOf: langOf, csvCell: csvCell, normItems: normItems, ocrItems: ocrItems, ocrWhich: ocrWhich, inkSize: inkSize, highlightName: highlightName, optionsOf: optionsOf, isRtl: isRtl }
  };
})(typeof window !== 'undefined' ? window : globalThis);

/* =====================================================================
   Part 2 — the PDF Studio panel "Word, Excel & PowerPoint" (PS.panels['export-office']; styles in pdf-to-office.css).
   Reached from Save & export, from Add & convert, and by ?panel=export-office&job=word|excel|ppt.
   Options per format (spec 5.2) remembered in localStorage 'le-pto-<job>'; pages chosen from thumbnails or a range;
   scanned pages read on this device; several PDFs at once into one ZIP; a preview before download (Word and PowerPoint
   page by page against the PDF, Excel as the tables found, each one editable); a page-by-page report after.
   ===================================================================== */
(function (global) {
  'use strict';

  var LE = global.LE || {};
  var PS = global.PS;
  var X = LE.pdfToOffice;
  var d = global.document;
  if (!PS || !PS.panels || !X || !d) return;
  var S = PS.S;

  var JOBS = {
    word: { title: 'Word', long: 'Word document', ext: 'docx', slug: 'word', note: 'Real, editable text: paragraphs, headings, lists, tables and pictures in place, with the page size and breaks of the PDF.' },
    excel: { title: 'Excel', long: 'Excel spreadsheet', ext: 'xlsx', slug: 'excel', note: 'Every table becomes a sheet, with numbers, money and dates as real values, merged headings, column widths and a frozen header row.' },
    ppt: { title: 'PowerPoint', long: 'PowerPoint presentation', ext: 'pptx', slug: 'powerpoint', note: 'A slide per page at the page’s shape, with text you can edit where it was, pictures you can move, and the page’s drawings underneath.' }
  };
  var MAX_FILES = 50, BIG_PDF = 150;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function h(tag, cls, html, attrs) {
    var n = d.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    Object.keys(attrs || {}).forEach(function (k) { if (attrs[k] != null) n.setAttribute(k, attrs[k]); });
    return n;
  }
  function btn(cls, html, onClick, attrs) { var b = h('button', cls, html, Object.assign({ type: 'button' }, attrs || {})); if (onClick) b.addEventListener('click', onClick); return b; }
  function $(s, r) { return (r || d).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || d).querySelectorAll(s)); }
  function say(m, ms) { if (PS.say) PS.say(m, ms); }
  function plural(n, w, many) { return n + ' ' + (n === 1 ? w : many || w + 's'); }
  function bytesText(n) { return global.IT && IT.formatBytes ? IT.formatBytes(n) : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function icon(n) { return PS.icon ? PS.icon(n) : ''; }
  function section(title, help, cls) {
    var s = h('section', 'ps-sec' + (cls ? ' ' + cls : ''));
    if (title) s.appendChild(h('h3', 'ps-sec-title', esc(title), help ? { 'data-le-help': help } : null));
    return s;
  }
  function fold(title, id, help) {
    if (PS.fold) return PS.fold(title, id, { help: help });
    var f = h('details', 'le-fold ps-sec', null, { 'data-le-fold': id });
    f.appendChild(h('summary', null, '<span class="le-fold-t">' + esc(title) + '</span>', help ? { 'data-le-help': help } : null));
    return f;
  }
  function toggle(label, checked, onChange, hint) {
    var w = h('label', 'ps-toggle');
    var i = h('input', 'native', null, { type: 'checkbox', role: 'switch' }); /* .native: the studio's own switch drawing, not the site-wide one */
    i.checked = !!checked;
    w.appendChild(i);
    w.appendChild(h('span', 'ps-toggle-ui'));
    w.appendChild(h('span', 'ps-toggle-text', esc(label) + (hint ? '<small>' + esc(hint) + '</small>' : '')));
    i.addEventListener('change', function () { onChange(i.checked); });
    w.input = i;
    return w;
  }
  function seg(options, value, onPick, label, cls) {
    var s = h('div', 'seg ps-seg pto-seg' + (cls ? ' ' + cls : ''), null, { role: 'group', 'aria-label': label || '' });
    options.forEach(function (o) {
      s.appendChild(btn('', esc(o[1]), function () {
        $$('button', s).forEach(function (x) { x.setAttribute('aria-pressed', String(x.getAttribute('data-v') === o[0])); });
        onPick(o[0]);
      }, { 'data-v': o[0], 'aria-pressed': String(o[0] === value), disabled: o[3] ? '' : null }));
    });
    return s;
  }

  /* ---------- small pictures for the mode cards (drawn in currentColor, so both themes) ---------- */
  var PIC = {
    page: '<rect x="3" y="2" width="34" height="44" rx="3" fill="none" stroke="currentColor" stroke-width="1.6" opacity=".55"/>',
    flow: '<path d="M9 10h22M9 15h22M9 20h16M9 27h22M9 32h22M9 37h12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    frames: '<rect x="8" y="8" width="16" height="8" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2 2"/><path d="M11 12h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><rect x="18" y="21" width="15" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2 2"/><path d="M21 25h9M21 28h6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><rect x="8" y="35" width="13" height="6" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2 2"/>',
    photo: '<rect x="8" y="8" width="24" height="32" rx="2" fill="currentColor" opacity=".16"/><circle cx="15" cy="16" r="3" fill="currentColor" opacity=".6"/><path d="m8 36 9-10 6 6 4-4 5 6v2H8z" fill="currentColor" opacity=".6"/>',
    slide: '<rect x="2" y="7" width="40" height="28" rx="3" fill="none" stroke="currentColor" stroke-width="1.6" opacity=".55"/>',
    boxes: '<rect x="7" y="11" width="18" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2 2"/><path d="M10 14.5h12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><rect x="28" y="11" width="9" height="17" rx="1.5" fill="currentColor" opacity=".3"/><path d="M8 23h16M8 27h12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    full: '<rect x="7" y="11" width="18" height="12" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M7 15h18M7 19h18M13 11v12M19 11v12" stroke="currentColor" stroke-width="1.1"/><circle cx="30" cy="13" r="1.5" fill="currentColor"/><path d="M33 13h4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="30" cy="18" r="1.5" fill="currentColor"/><path d="M33 18h4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M8 29h28" stroke="currentColor" stroke-width="1.6"/>',
    textover: '<rect x="5" y="10" width="34" height="22" rx="1.5" fill="currentColor" opacity=".16"/><path d="M9 16h20M9 21h24M9 26h14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity=".75"/><path d="M33 23v8M31 23h4M31 31h4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
    slidephoto: '<rect x="5" y="10" width="34" height="22" rx="1.5" fill="currentColor" opacity=".16"/><circle cx="12" cy="16" r="2.6" fill="currentColor" opacity=".6"/><path d="m5 30 10-9 7 6 5-4 12 7v2H5z" fill="currentColor" opacity=".6"/>'
  };
  function pic(kind, parts) { return '<svg viewBox="0 0 ' + (kind === 'slide' ? '44 42' : '40 48') + '" aria-hidden="true" focusable="false">' + PIC[kind] + parts.map(function (p) { return PIC[p]; }).join('') + '</svg>'; }

  /* ---------- options: defaults (default first, spec 5.2), the choices offered, remembered per format ---------- */
  var DEF = {
    word: { layout: 'editable', imageQuality: 'balanced', fonts: 'office', oneFont: 'Arial', lines: 'join', hyphens: true, pictures: true, tables: true, headersFooters: true,
      columns: true, drawings: true, links: true, pageSize: 'pdf', scanPicture: null },
    ppt: { slides: 'editable', slideSize: 'pdf', fit: 'fit', boxes: 'paragraph', notes: false, bgQuality: 'high', scan: 'picture-text' },
    excel: { format: 'xlsx', csvSep: ',', csvFiles: 'per-table', sheets: 'table', textOutside: null, typed: true, numberStyle: 'auto', dateOrder: 'auto', formatting: true,
      freeze: true, joinPages: true, formFields: true }
  };
  /* langs (up to 3) and tier: null until chosen in this panel, when the Scan & read text choice stands */
  var SHARED = { ocr: null, lang: 'eng', langs: null, tier: null, insidePictures: false };
  var FONTS = ['Arial', 'Calibri', 'Cambria', 'Georgia', 'Garamond', 'Times New Roman', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Segoe UI', 'Century Gothic', 'Courier New', 'Aptos'];
  var Q3 = function (what) {
    return [['balanced', 'Balanced', 'Smaller files that still look sharp on screen.'], ['high', 'High', 'Sharper ' + what + ', a bigger file.'], ['max', 'Maximum', 'The sharpest ' + what + ', the biggest file.']];
  };
  /* each option: key, kind (cards | seg | chips | toggle | select), label, the choices [value, label, why] or a hint, when(options) */
  var SPEC = {
    word: [
      { title: 'Layout', help: 'pdf.tooffice.layout', items: [
        { key: 'layout', kind: 'cards', label: 'Layout', choices: [
          ['editable', 'Editable', 'Flowing paragraphs, headings, lists, tables and columns, ready to rewrite.', pic('page', ['flow'])],
          ['exact', 'Exact layout', 'Every block stays where it was on the page, and its text is still editable.', pic('page', ['frames'])],
          ['picture', 'Picture perfect', 'Each page is a picture, so it looks exactly the same. The text cannot be edited.', pic('page', ['photo'])]] },
        { key: 'imageQuality', kind: 'seg', label: 'Image quality', help: 'pdf.tooffice.quality', when: function (o) { return o.layout === 'picture'; }, choices: Q3('pages') }] },
      { title: 'Text', fold: 'pto.word.text', help: 'pdf.tooffice.fonts', when: function (o) { return o.layout !== 'picture'; }, items: [
        { key: 'fonts', kind: 'seg', label: 'Fonts', choices: [
          ['office', 'Closest Office font', 'Each font becomes the closest one every copy of Office has, so it looks the same on any computer.'],
          ['keep', 'Keep the PDF’s fonts', 'Uses the font names in the PDF. Best when whoever opens it has those fonts.'],
          ['one', 'One font', 'Sets all the text in the one font you pick.']] },
        { key: 'oneFont', kind: 'select', label: 'Font for everything', when: function (o) { return o.fonts === 'one'; }, choices: FONTS.map(function (f) { return [f, f]; }) },
        { key: 'lines', kind: 'seg', label: 'Lines', choices: [
          ['join', 'Join lines into paragraphs', 'Text rewraps as you edit, like any document.'],
          ['keep', 'Keep line breaks', 'Every line ends where it did in the PDF.']] },
        { key: 'hyphens', kind: 'toggle', label: 'Rejoin split words', hint: 'Words split with a hyphen at the end of a line become whole again.' },
        { key: 'links', kind: 'toggle', label: 'Links', hint: 'Web links stay clickable.' }] },
      { title: 'What to keep', fold: 'pto.word.keep', help: 'pdf.tooffice.keep', when: function (o) { return o.layout !== 'picture'; }, items: [
        { key: 'pictures', kind: 'toggle', label: 'Pictures', hint: 'Photos and images come across at their full sharpness.' },
        { key: 'tables', kind: 'toggle', label: 'Tables', hint: 'Ruled and lined-up tables become real Word tables you can sort and resize.' },
        { key: 'headersFooters', kind: 'toggle', label: 'Headers and footers', hint: 'Lines repeated at the top and foot of the pages become a real header and footer, with live page numbers.' },
        { key: 'columns', kind: 'toggle', label: 'Columns', hint: 'Newspaper and magazine columns stay as columns.' },
        { key: 'drawings', kind: 'toggle', label: 'Drawings', hint: 'Charts and shapes are kept, as pictures.' }] },
      { title: 'Page size', fold: 'pto.word.page', help: 'pdf.tooffice.pagesize', items: [
        { key: 'pageSize', kind: 'seg', label: 'Page size', choices: [
          ['pdf', 'As in the PDF', 'Each page keeps the size it has in the PDF.'], ['a4', 'A4', 'Every page on A4 paper.'], ['letter', 'Letter', 'Every page on US Letter paper.']] }] }
    ],
    ppt: [
      { title: 'Slides', help: 'pdf.tooffice.slides', items: [
        { key: 'slides', kind: 'cards', label: 'Slides', choices: [
          ['editable', 'Editable', 'Text boxes and pictures you can move, with the page’s drawings underneath only where needed.', pic('slide', ['boxes'])],
          ['full', 'Fully editable', 'Also real tables, bullet lists, and boxes and lines as shapes you can change.', pic('slide', ['full'])],
          ['picture-text', 'Picture with selectable text', 'Each slide looks exactly like its page, with text you can select and search.', pic('slide', ['textover'])],
          ['pictures', 'Pictures only', 'Each slide is a picture of its page. Nothing moves, nothing to edit.', pic('slide', ['slidephoto'])]] }] },
      { title: 'Slide size', fold: 'pto.ppt.size', help: 'pdf.tooffice.slidesize', items: [
        { key: 'slideSize', kind: 'chips', label: 'Slide size', choices: [
          ['pdf', 'Match the PDF', 'Slides take the shape of the pages.'], ['16:9', '16:9', 'Widescreen, for most screens and projectors.'], ['4:3', '4:3', 'The older, squarer shape.'],
          ['a4p', 'A4 portrait', 'Upright A4, for printing.'], ['a4l', 'A4 landscape', 'Sideways A4, for printing.']] },
        { key: 'fit', kind: 'seg', label: 'Pages of another shape', when: function (o) { return o.slideSize !== 'pdf'; }, choices: [
          ['fit', 'Fit', 'The whole page shows, with space around it.'], ['fill', 'Fill', 'The page fills the slide; its edges may be cut off.']] }] },
      { title: 'More', fold: 'pto.ppt.more', help: 'pdf.tooffice.boxes', items: [
        { key: 'boxes', kind: 'seg', label: 'Text boxes', when: function (o) { return o.slides === 'editable' || o.slides === 'full'; }, choices: [
          ['paragraph', 'One per paragraph', 'Easier to edit: text rewraps inside each box.'], ['line', 'One per line', 'Each line stays exactly where it was.']] },
        { key: 'notes', kind: 'toggle', label: 'Speaker notes', hint: 'Each page’s text goes in its slide’s notes, to read while you present.' },
        { key: 'bgQuality', kind: 'seg', label: 'Background quality', choices: Q3('backgrounds') }] }
    ],
    excel: [
      { title: 'File', help: 'pdf.tooffice.excelformat', items: [
        { key: 'format', kind: 'seg', label: 'Format', choices: [['xlsx', 'Excel (.xlsx)', 'A workbook with real numbers, formatting and a sheet per table.'], ['csv', 'CSV', 'Plain text tables that any app can open.']] },
        { key: 'csvSep', kind: 'seg', label: 'Separator', when: function (o) { return o.format === 'csv'; }, choices: [
          [',', 'Comma', 'The usual choice.'], [';', 'Semicolon', 'For apps that write numbers with a decimal comma, as in much of Europe.'], ['\t', 'Tab', 'Pastes cleanly into other apps.']] },
        { key: 'csvFiles', kind: 'seg', label: 'Files', when: function (o) { return o.format === 'csv'; }, choices: [
          ['per-table', 'One file per table', 'A ZIP with a file for each table.'], ['one', 'All in one file', 'Every table in one file, a blank line between them.']] },
        { key: 'sheets', kind: 'seg', label: 'Sheets', when: function (o) { return o.format !== 'csv'; }, choices: [
          ['table', 'One per table', 'Each table on its own sheet.'], ['page', 'One per page', 'The tables of a page share its sheet.'], ['one', 'All on one sheet', 'Every table on one sheet, one under the other.']] }] },
      { title: 'Values', fold: 'pto.excel.values', help: 'pdf.tooffice.values', items: [
        { key: 'typed', kind: 'toggle', label: 'Numbers and dates as values', when: function (o) { return o.format !== 'csv'; }, hint: 'Money, percentages and dates become real numbers you can add up. Off keeps every cell as text.' },
        { key: 'numberStyle', kind: 'chips', label: 'Number style', when: function (o) { return o.format !== 'csv' && o.typed; }   /* CSV keeps the PDF's own text */, choices: [
          ['auto', 'Automatic', 'Works out the style from the numbers themselves.'], ['1,234.56', '1,234.56', 'A comma between thousands, a point before decimals.'],
          ['1.234,56', '1.234,56', 'A point between thousands, a comma before decimals.'], ['1 234,56', '1 234,56', 'A space between thousands, a comma before decimals.']] },
        { key: 'dateOrder', kind: 'seg', label: 'Date order', when: function (o) { return o.format !== 'csv' && o.typed; }, choices: [
          ['auto', 'Automatic', 'Works out the order from the dates themselves.'], ['dmy', 'Day-month', '03/04 is the 3rd of April.'], ['mdy', 'Month-day', '03/04 is March the 4th.']] }] },
      { title: 'More', fold: 'pto.excel.more', help: 'pdf.tooffice.excelmore', items: [
        { key: 'textOutside', kind: 'toggle', label: 'Text outside tables', when: function (o) { return o.format !== 'csv'; }, hint: 'Headings and notes around the tables go on a sheet of their own.' },
        { key: 'formatting', kind: 'toggle', label: 'Formatting', when: function (o) { return o.format !== 'csv'; }, hint: 'Fonts, bold, colours, fills, borders and alignment come across.' },
        { key: 'freeze', kind: 'toggle', label: 'Freeze header and filter', when: function (o) { return o.format !== 'csv'; }, hint: 'The header row stays in view as you scroll, with a filter on each column.' },
        { key: 'joinPages', kind: 'toggle', label: 'Join tables across pages', hint: 'A table that runs onto the next page becomes one table, its header once.' },
        { key: 'formFields', kind: 'toggle', label: 'Form fields sheet', when: function (o) { return o.format !== 'csv'; }, hint: 'When the PDF is a form, its fields and answers go on a sheet of their own.' }] }
    ]
  };
  function specOf(job, key) {
    var out = null;
    SPEC[job].forEach(function (g) { g.items.forEach(function (it) { if (it.key === key) out = it; }); });
    return out;
  }
  /* the value an option has when nothing was chosen (some depend on another option) */
  function resolved(job, key, o) {
    var v = o[key];
    if (v != null) return v;
    if (job === 'word' && key === 'scanPicture') return o.layout === 'exact' ? 'behind' : 'none';
    if (job === 'excel' && key === 'textOutside') return o.format !== 'csv';
    return DEF[job][key];
  }
  function defaultOf(job, key, o) {
    if (job === 'word' && key === 'scanPicture') return o.layout === 'exact' ? 'behind' : 'none';
    return DEF[job] && key in DEF[job] ? DEF[job][key] : SHARED[key];
  }
  function valid(job, key, v) {
    if (v === null) return key === 'ocr' || key === 'scanPicture' || key === 'textOutside' || key === 'langs' || key === 'tier';
    if (key === 'ocr' || key === 'insidePictures') return typeof v === 'boolean';
    if (key === 'lang') return typeof v === 'string' && /^[A-Za-z0-9_+-]{2,40}$/.test(v);
    if (key === 'langs') return Array.isArray(v) && v.length >= 1 && v.length <= 3 && v.every(function (x) { return typeof x === 'string' && /^[A-Za-z0-9_+-]{2,40}$/.test(x); });
    if (key === 'tier') return typeof v === 'string' && /^[a-z0-9-]{2,16}$/.test(v);
    if (job === 'word' && key === 'scanPicture') return ['page', 'behind', 'none'].indexOf(v) >= 0;
    if (job === 'ppt' && key === 'scan') return ['picture-text', 'text'].indexOf(v) >= 0;
    var sp = specOf(job, key), dv = DEF[job][key];
    if (sp && sp.choices) return sp.choices.some(function (c) { return c[0] === v; });
    return typeof v === typeof (dv == null ? true : dv);
  }
  function load(job) {
    var o = Object.assign({}, DEF[job], SHARED), raw = null;
    try { raw = JSON.parse(global.localStorage.getItem('le-pto-' + job) || 'null'); } catch (e) { raw = null; }
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      Object.keys(o).forEach(function (k) { if (Object.prototype.hasOwnProperty.call(raw, k) && valid(job, k, raw[k])) o[k] = raw[k]; });
    }
    return o;
  }
  function save(job) {
    try { global.localStorage.setItem('le-pto-' + job, JSON.stringify(st.o[job])); } catch (e) { /* private mode: the choices last for this visit */ }
  }

  function firstJob() {
    try {
      var q = new URLSearchParams(location.search);
      if (q.get('panel') === 'export-office' && JOBS[q.get('job')]) return q.get('job');
    } catch (e) {}
    return 'word';
  }
  var st = {
    job: PS.toOfficeJob && JOBS[PS.toOfficeJob] ? PS.toOfficeJob : firstJob(),
    o: { word: load('word'), excel: load('excel'), ppt: load('ppt') },
    pages: 'all', range: '', anchor: null,
    files: [], includeOpen: true,
    scans: null, scanKey: '', scanBusy: null,
    tables: null,
    busy: false, last: null
  };
  /* the older flat names (tests and other modules set these) read and write the current format's options */
  Object.defineProperty(st, 'ocr', { enumerable: true, get: function () { return st.o[st.job].ocr; }, set: function (v) { st.o[st.job].ocr = v == null ? null : !!v; } });
  Object.defineProperty(st, 'scanPicture', { enumerable: true, get: function () { return resolved('word', 'scanPicture', st.o.word); }, set: function (v) { st.o.word.scanPicture = v; } });
  Object.defineProperty(st, 'sheets', { enumerable: true, get: function () { return st.o.excel.sheets; }, set: function (v) { st.o.excel.sheets = v; } });
  Object.defineProperty(st, 'typed', { enumerable: true, get: function () { return st.o.excel.typed; }, set: function (v) { st.o.excel.typed = !!v; } });
  Object.defineProperty(st, 'pictures', { enumerable: true, get: function () { return st.o.ppt.slides === 'pictures'; }, set: function (v) { st.o.ppt.slides = v ? 'pictures' : 'editable'; } });
  PS.toOfficeJob = null;

  /* ---------- pages: a range like "1-3, 5" and the thumbnail picker share one choice ---------- */
  function parseRange(spec, n) {
    var out = [];
    String(spec || '').split(/[,;\s]+/).forEach(function (part) {
      var m = /^(\d+)(?:-(\d+))?$/.exec(part.trim());
      if (!m) return;
      var a = +m[1], b = m[2] ? +m[2] : a;
      for (var i = Math.min(a, b); i <= Math.max(a, b) && i <= n; i++) if (i >= 1 && out.indexOf(i - 1) < 0) out.push(i - 1);
    });
    return out.sort(function (x, y) { return x - y; });
  }
  function rangeOf(list) {
    var s = list.slice().sort(function (a, b) { return a - b; }), out = [];
    for (var i = 0; i < s.length; i++) {
      var j = i;
      while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
      out.push(j > i ? (s[i] + 1) + '-' + (s[j] + 1) : String(s[i] + 1));
      i = j;
    }
    return out.join(', ');
  }
  /* the studio pages (0-based) that a conversion uses */
  function chosen() {
    var n = S.pages.length, all = [];
    if (st.pages !== 'some') { for (var i = 0; i < n; i++) all.push(i); return all; }
    return parseRange(st.range, n);
  }

  /* ---------- the source: the open document as it is when nothing was changed (its own pdf.js handle, already unlocked),
     otherwise the studio's saved PDF with every edit in it ---------- */
  function plainDoc() {
    var ids = {};
    S.pages.forEach(function (r) { if (r.docId) ids[r.docId] = 1; });
    var keys = Object.keys(ids);
    if (keys.length !== 1) return null;
    var doc = S.docs[keys[0]];
    if (!doc || S.pages.length !== doc.pageCount) return null;
    var same = S.pages.every(function (r, i) { return r.docId === keys[0] && r.pageIndex === i && !((r.rotation || 0) % 360) && !(r.scene && r.scene.layers && r.scene.layers.length); });
    return same ? doc : null;
  }
  async function source(pr) {
    var doc = plainDoc();
    if (doc && doc._pdfjs) return { src: doc._pdfjs, bytes: function () { return doc.bytes(); }, encrypted: doc.encrypted };
    var enc = Object.keys(S.docs).filter(function (id) { return S.docs[id] && S.docs[id].encrypted && S.pages.some(function (r) { return r.docId === id; }); });
    if (enc.length) {
      /* edits to a locked PDF would turn its pages into pictures: convert the document as it was opened */
      var d0 = S.docs[enc[0]];
      return { src: d0._pdfjs, bytes: function () { return d0.bytes(); }, encrypted: true, note: 'This PDF is locked, so it was converted as it was opened, without your edits.' };
    }
    var bytes = await PS.buildPdf({ progress: pr });
    return { src: bytes, bytes: function () { return bytes; } };
  }
  function docKey() { return S.pages.map(function (r) { return (r.docId || 'b') + ':' + r.pageIndex; }).join(','); }
  function baseName() { return PS.baseName(PS.outName ? PS.outName() : (S.name || 'document.pdf')); }

  /* ---------- scanned pages in the open document: counted once per document, from each file's own pages ---------- */
  var scanCache = {};
  function countScans() {
    var key = docKey();
    if (st.scanKey === key && (st.scans || st.scanBusy)) return st.scanBusy || Promise.resolve(st.scans);
    st.scanKey = key; st.scans = null;
    var ids = {};
    S.pages.forEach(function (r) { if (r.docId && S.docs[r.docId] && S.docs[r.docId]._pdfjs) ids[r.docId] = 1; });
    var p = Promise.all(Object.keys(ids).map(function (id) {
      if (!scanCache[id]) scanCache[id] = X.scannedPages(S.docs[id]._pdfjs).catch(function () { return []; });
      return scanCache[id].then(function (list) { return [id, list]; });
    })).then(function (rows) {
      var by = {};
      rows.forEach(function (r) { by[r[0]] = r[1]; });
      var out = [];
      S.pages.forEach(function (r, i) { if (r.docId && by[r.docId] && by[r.docId].indexOf(r.pageIndex) >= 0) out.push(i); });
      if (st.scanKey === key) { st.scans = out; st.scanBusy = null; }
      return out;
    });
    st.scanBusy = p;
    return p;
  }
  function readOn(job) {
    var o = st.o[job];
    if (job === 'word' && o.layout === 'picture') return false;
    if (job === 'ppt' && o.slides === 'pictures') return false;
    if (o.ocr != null) return o.ocr;
    if (st.files.length) return true;
    return !!(st.scans && st.scans.length);
  }

  /* ---------- the options handed to LE.pdfToOffice (contract C4) ---------- */
  function optsFor(job, extra) {
    var o = st.o[job], J = JOBS[job];
    var opts = { format: J.ext, title: baseName(), lang: readLangs(o)[0] };
    if (job === 'word') {
      opts.word = { layout: o.layout, fonts: o.fonts, oneFont: o.oneFont, pictures: o.pictures, tables: o.tables, headersFooters: o.headersFooters, columns: o.columns,
        drawings: o.drawings, lines: o.lines, hyphens: o.hyphens, pageSize: o.pageSize, links: o.links, imageQuality: o.imageQuality, scanPicture: resolved('word', 'scanPicture', o), lang: readLangs(o)[0] };
    } else if (job === 'ppt') {
      opts.ppt = { slides: o.slides, slideSize: o.slideSize, fit: o.fit, boxes: o.boxes, notes: o.notes, bgQuality: o.bgQuality, scan: o.scan };
      if (o.slides === 'pictures') opts.pictures = true;
    } else {
      opts.excel = { format: o.format, csvSep: o.csvSep, csvFiles: o.csvFiles, sheets: o.format === 'csv' ? (o.csvFiles === 'one' ? 'one' : 'table') : o.sheets, textOutside: resolved('excel', 'textOutside', o),
        typed: o.typed, numberStyle: o.numberStyle, dateOrder: o.dateOrder, formatting: o.formatting, freeze: o.freeze, joinPages: o.joinPages, formFields: o.formFields };
      var T = tablesFor();
      if (T) opts.excel.tables = T;
    }
    opts.ocr = readOn(job) ? { langs: readLangs(o), tier: readTier(o), pages: 'auto', insidePictures: !!o.insidePictures, minConfidence: 0 } : true;
    return Object.assign(opts, extra || {});
  }

  /* ---------- the reading languages (up to 3) and quality: the Scan & read text pickers (PS.ocr.mountPickers), kept with
     this panel's options in le-pto-<job>. Until they are chosen here, the shared Scan & read text choice stands. ---------- */
  var DETECT = 'detect';
  function chosenLangs(o) {
    if (Array.isArray(o.langs) && o.langs.length) return o.langs.slice(0, 3);
    if (PS.ocr && PS.ocr.state && Array.isArray(PS.ocr.state.langs) && PS.ocr.state.langs.length) return PS.ocr.state.langs.slice(0, 3);
    return [o.lang || 'eng'];
  }
  /* what is read: "Detect the language" reads as English here, as in Make text editable */
  function readLangs(o) {
    var l = chosenLangs(o).filter(function (x) { return x !== DETECT; });
    return l.length ? l : ['eng'];
  }
  /* an option id (quick, balanced, best); a stored old id (auto, small, medium, better, fast) is moved over */
  function readTier(o) {
    var t = o.tier || (PS.ocr && typeof PS.ocr.tier === 'function' ? PS.ocr.tier() : 'balanced') || 'balanced';
    return LE.ocr && typeof LE.ocr.choiceId === 'function' ? LE.ocr.choiceId(t) : t;
  }
  /* the pickers draw the shared choice: this panel's own choice is put there first */
  function seedPickers(o) {
    var P = PS.ocr;
    if (Array.isArray(o.langs) && o.langs.length && P.state && JSON.stringify(P.state.langs) !== JSON.stringify(o.langs) && typeof P.setLangs === 'function') P.setLangs(o.langs.slice(0, 3));
    if (o.tier && typeof P.tier === 'function' && P.tier() !== readTier(o) && typeof P.setTier === 'function') P.setTier(readTier(o));
  }
  function keepReader(job, c) {
    var o = st.o[job], raw = PS.ocr && PS.ocr.state && Array.isArray(PS.ocr.state.langs) ? PS.ocr.state.langs : c && c.langs;
    if (Array.isArray(raw) && raw.length) o.langs = raw.slice(0, 3);
    o.lang = readLangs(o)[0];
    if (c && c.tier) o.tier = c.tier;
    save(job);
  }

  /* ---------- ETA: from the pace so far, shown once there is enough of it to go on ---------- */
  function eta(t0, done, total) {
    var el = Date.now() - t0;
    if (el < 1500 || !done || done >= total || done / total < 0.04) return '';
    var left = el * (total - done) / done / 1000;
    return ' · about ' + (left < 60 ? Math.max(1, Math.round(left)) + ' s' : Math.round(left / 60) + ' min') + ' left';
  }

  /* ---------- reading scans: one plan with the chosen language and quality, one download question, then the converter reads
     each scanned page straight into the layout (spec 5.1). Nothing open is changed. The preview never downloads: when the
     reader is not on this device yet, scanned pages show as pictures and their text is read on the real export. ---------- */
  async function readerModule() {
    if (LE.modules && LE.modules.need) {
      try { await LE.modules.need('ocr'); } catch (e) { return null; }
      try { await LE.modules.need('ocrstyle'); } catch (e) { /* styles are an extra */ }
    }
    if (LE.ocrStyle && typeof LE.ocrStyle.ready === 'function') { try { await LE.ocrStyle.ready(); } catch (e) { /* generic faces stand in */ } }
    return LE.ocr && typeof LE.ocr.plan === 'function' && typeof LE.ocr.pageModel === 'function' ? LE.ocr : null;
  }
  /* -> { plan } ready to read, or { off: 'missing'|'preview'|'declined'|'space', plan? } */
  async function readerPlan(o, preview) {
    var O = await readerModule();
    if (!O) return { off: 'missing' };
    var p = await O.plan({ langs: readLangs(o), tier: readTier(o), prefetch: !preview });
    if (!p.notCached) return { plan: p };
    if (preview) return { off: 'preview', plan: p };
    /* the one download question Scan & read text and Make text editable ask (the same id, so one yes counts for all) */
    if (PS.ocr && typeof PS.ocr.allowPlan === 'function') {
      var a = await PS.ocr.allowPlan(p);
      return a && a.ok ? { plan: p } : { off: a && a.why === 'space' ? 'space' : 'declined', plan: p };
    }
    var D = LE.downloads;
    try { if (D && D.used) D.used('ocr'); } catch (e) { /* ignore */ }
    if (!D || !D.request) return p.notCached > 60e6 ? { off: 'declined', plan: p } : { plan: p };   /* 60 MB or less without asking (docs/DOWNLOADS.md) */
    var r = await D.request({ id: 'ocr-' + p.tier + '-' + p.langs.join('+'), name: 'Text reader', bytes: p.notCached, kind: 'model', reason: 'Reads the text in scanned pages on this device' });
    return r && r.ok ? { plan: p } : { off: r && r.why === 'space' ? 'space' : 'declined', plan: p };
  }
  /* the opts.ocr object for the converter, with the download shown on the progress card and the shared chip */
  function readerOpts(o, rp, box, ctrl) {
    var p = rp.plan, D = LE.downloads, chip = null, got = {};
    if (p.notCached && D && D.track) chip = D.track('ocr-' + p.tier + '-' + p.langs.join('+'), { name: 'Text reader', bytes: p.notCached, cancel: function () { ctrl.abort(); } });
    var oc = { langs: p.langs, tier: p.tier, pages: 'auto', insidePictures: !!o.insidePictures, minConfidence: +o.minConfidence || 0, confirmed: true, signal: ctrl.signal,
      onProgress: function (e) {
        if (!e || (e.stage !== 'engine' && e.stage !== 'language' && e.stage !== 'download')) {
          if (e && (e.stage === 'starting' || e.stage === 'start') && chip) { chip.done(); chip = null; }
          return;
        }
        got[e.stage + (e.lang || '') + (e.data || '') + (e.file || e.id || '')] = e.cached ? 0 : e.loaded || 0;
        var n = 0;
        Object.keys(got).forEach(function (k) { n += got[k]; });
        n = Math.min(n, p.notCached || n);
        if (chip) chip.progress(n, p.notCached);
        if (p.notCached && n && box.cur) { try { box.cur.set(n, p.notCached, 'Getting the text reader ready (first time only) · ' + bytesText(n) + ' of ' + bytesText(p.notCached)); } catch (x) { /* cancelled */ } }
      } };
    oc.finish = function (err) { if (chip) { if (err && !err.cancelled) chip.fail(err); else chip.done(); chip = null; } };
    return oc;
  }
  function readerRefused(rp) {
    if (rp.off === 'space') return 'There is not enough space on this device for the text reader.';
    if (rp.off === 'missing') return 'The text reader is not available on this device.';
    return 'Text reading needs a one-time download of ' + bytesText(rp.plan && rp.plan.notCached || 0) + '. Press the button again when you are ready.';
  }
  var TIER_NAMES = { small: 'Balanced', 'small-best': 'Balanced', medium: 'Most accurate', 'medium-best': 'Most accurate', better: 'Quick', fast: 'Quick' };
  /* what the result says about reading */
  function readerNotes(rep, notes) {
    var R = rep && rep.ocr;
    if (!R) return;
    var read = R.pages.filter(function (x) { return x.how === 'page'; }).length, inPics = R.pages.filter(function (x) { return x.how === 'pictures' && x.words; }).length;
    if (read) notes.push('Text on ' + plural(read, 'scanned page') + ' was read on this device. Check it: reading can get words wrong.');
    if (inPics) notes.push('Words inside the pictures on ' + plural(inPics, 'page') + ' were read on this device.');
    if (R.failed && R.failed.length) notes.push(plural(R.failed.length, 'page') + ' could not be read, so ' + (R.failed.length === 1 ? 'it was' : 'they were') + ' kept as a picture.');
    if (R.fallback && R.fallback.to) notes.push('The text was read with ' + (TIER_NAMES[R.fallback.to] || 'another reader') + ', because the chosen option did not run here.');
  }
  /* hooks the progress card's Cancel to the reader, which stops at once */
  function cancelHook(ctrl) {
    var cb = d.querySelector('#ps-progress .ps-prog-cancel');
    var on = function () { ctrl.abort(); };
    if (cb) cb.addEventListener('click', on);
    return function () { if (cb) cb.removeEventListener('click', on); };
  }
  function freeReader() { try { if (LE.ocr && LE.ocr.unload) LE.ocr.unload(); } catch (e) { /* ignore */ } }
  function cancelled() { var c0 = new Error('Cancelled'); c0.cancelled = true; return c0; }

  async function run(job, extra) {
    job = JOBS[job] ? job : st.job;
    extra = extra || {};
    if (!S.pages.length && !st.files.length) { say('Open a PDF first.', 3000); return null; }
    if (st.busy) return null;
    if (st.files.length && !extra.single) return runMany(job, extra);
    var pages = chosen();
    if (!pages.length) { say('Choose at least one page.', 3000); return null; }
    if (job === 'excel' && st.tables && tablesFor() && !tablesFor().some(function (t) { return t.include; })) { say('Choose a table to export.', 3000); return null; }
    st.busy = true;
    var J = JOBS[job], o = st.o[job];
    var pr = null, ctrl = new AbortController(), unhook = null, oc = null, used = false, box = { cur: null };
    try {
      pr = box.cur = PS.progress('Converting to ' + J.title, true);
      unhook = cancelHook(ctrl);
      pr.set(0, 1, 'Getting the pages ready');
      var s = await source(pr);
      var src = s.src;
      /* reading is on by itself when scans are found: a click before the panel's count has finished waits for it */
      if (o.ocr == null && !st.files.length) { try { await countScans(); } catch (e) { /* counted as none */ } }
      var opts = optsFor(job, null);
      opts.pages = st.pages === 'some' ? rangeOf(pages) : null;
      ['noDownload', 'preview', 'single'].forEach(function (k) { delete opts[k]; });
      Object.keys(extra).forEach(function (k) { if (['noDownload', 'preview', 'single'].indexOf(k) < 0) opts[k] = extra[k]; });
      var notes = s.note ? [s.note] : [];
      if (opts.ocr && typeof opts.ocr === 'object') {
        var scans = [];
        if (!s.encrypted) {
          pr.set(0, 1, 'Looking for scanned pages');
          scans = (await X.scannedPages(src)).filter(function (i) { return pages.indexOf(i) >= 0; });
        }
        if (!s.encrypted && (scans.length || o.insidePictures)) {
          var rp = await readerPlan(o, !!extra.preview);
          if (pr.cancelled()) throw cancelled();
          if (rp.plan && !rp.off) { oc = readerOpts(o, rp, box, ctrl); opts.ocr = oc; used = true; }
          else if (rp.off === 'preview') {
            opts.ocr = true;
            if (scans.length) notes.push('Scanned pages show as pictures in this preview. Their text is read when you convert, after a one-time download of ' + bytesText(rp.plan.notCached) + '.');
          } else { var e1 = new Error(readerRefused(rp)); e1.code = 'download'; throw e1; }
        } else opts.ocr = true;
      }
      var t0 = Date.now();
      opts.onProgress = function (done, total, label) { pr.set(done, total, (label || '') + eta(t0, done, total)); };
      opts.isCancelled = function () { return pr.cancelled() || ctrl.signal.aborted; };
      var res = await X.convert(src, opts);
      if (oc) oc.finish();
      pr.end(); pr = null;
      readerNotes(res.report, notes);
      var name = res.ext === 'zip' ? baseName() + '-csv.zip' : baseName() + '.' + res.ext;
      st.last = { job: job, name: name, size: res.bytes.length, report: res.report, notes: notes, bytes: res.bytes, mime: res.mime, ext: res.ext, pages: pages, ocr: readOn(job), preview: !!extra.preview };
      if (!extra.noDownload && !extra.preview && global.IT && IT.download) IT.download(new Blob([res.bytes], { type: res.mime }), name);
      showResult();
      return st.last;
    } catch (e) {
      if (ctrl.signal.aborted && !(e && e.cancelled)) e = cancelled();
      if (oc) oc.finish(e);
      if (pr) pr.end();
      if (e && e.code === 'none-chosen') say('Choose a table to export.', 4000);
      else if (e && e.code === 'download') say(e.message, 6000);
      else if (!e.cancelled) say('Could not convert: ' + ((e && e.message) || e), 5000);
      else say('Stopped. Nothing was saved.', 2500);
      return null;
    } finally {
      if (unhook) unhook();
      if (used) freeReader();
      st.busy = false;
    }
  }

  /* several PDFs: the open one (unless left out) and the ones added, the same options, one ZIP */
  async function runMany(job, extra) {
    st.busy = true;
    var J = JOBS[job], o = st.o[job], pr = null, ctrl = new AbortController(), unhook = null, oc = null, used = false, box = { cur: null };
    try {
      pr = box.cur = PS.progress('Converting to ' + J.title, true);
      unhook = cancelHook(ctrl);
      pr.set(0, 1, 'Getting the files ready');
      var list = [];
      if (st.includeOpen && S.pages.length) {
        var s = await source(pr);
        /* a locked PDF is already unlocked here: its open reader goes in, not its still-locked bytes */
        list.push({ name: S.name || 'document.pdf', bytes: s.encrypted && s.src && typeof s.src.getPage === 'function' ? s.src : await s.bytes() });
      }
      for (var i = 0; i < st.files.length; i++) list.push({ name: st.files[i].name, bytes: new Uint8Array(await st.files[i].file.arrayBuffer()) });
      if (!list.length) throw new Error('Add a PDF first.');
      var opts = optsFor(job, null);
      delete opts.title;
      if (opts.excel) delete opts.excel.tables;
      var notes = [];
      if (opts.ocr && typeof opts.ocr === 'object') {
        /* one plan and one download question for every file */
        pr.set(0, 1, 'Looking for scanned pages');
        var any = !!o.insidePictures;
        for (var k = 0; k < list.length && !any; k++) {
          var sc = [];
          try { sc = await X.scannedPages(list[k].bytes.slice(0)); } catch (e) { sc = []; }
          if (sc.length) any = true;
        }
        if (any) {
          var rp = await readerPlan(o, false);
          if (pr.cancelled()) throw cancelled();
          if (rp.off) { var e1 = new Error(readerRefused(rp)); e1.code = 'download'; throw e1; }
          oc = readerOpts(o, rp, box, ctrl); opts.ocr = oc; used = true;
        } else opts.ocr = true;
      }
      var t0 = Date.now();
      opts.onProgress = function (done, total, label) { pr.set(done, total, (label || '') + eta(t0, done, total)); };
      opts.isCancelled = function () { return pr.cancelled() || ctrl.signal.aborted; };
      var res = await X.convertMany(list, opts);
      if (oc) oc.finish();
      pr.end(); pr = null;
      var readFiles = res.reports.filter(function (r) { return r.ok && r.report && r.report.ocr && r.report.ocr.pages.some(function (x) { return x.how === 'page'; }); }).length;
      if (readFiles) notes.push('Text on the scanned pages of ' + plural(readFiles, 'file') + ' was read on this device. Check it: reading can get words wrong.');
      var name = (st.includeOpen && S.pages.length ? baseName() : 'documents') + '-' + J.slug + '.zip';
      st.last = { job: job, name: name, size: res.bytes.length, report: null, batch: res.reports, notes: notes, bytes: res.bytes, mime: res.mime, ext: 'zip', pages: [] };
      if (!extra.noDownload && global.IT && IT.download) IT.download(new Blob([res.bytes], { type: res.mime }), name);
      showResult();
      return st.last;
    } catch (e) {
      if (ctrl.signal.aborted && !(e && e.cancelled)) e = cancelled();
      if (oc) oc.finish(e);
      if (pr) pr.end();
      if (e && e.code === 'download') say(e.message, 6000);
      else if (!e.cancelled) say('Could not convert: ' + ((e && e.message) || e), 5000);
      else say('Stopped. Nothing was saved.', 2500);
      return null;
    } finally {
      if (unhook) unhook();
      if (used) freeReader();
      st.busy = false;
    }
  }

  /* ---------- Excel: the tables found, to choose, edit and give a header row before the export ---------- */
  function tablesFor() {
    if (!st.tables || st.tables.key !== docKey() + '|' + rangeOf(chosen())) return null;
    return st.tables.list.map(function (t) {
      var e = { id: t.id, include: t.include, header: t.header, page: t.page, box: t.box };
      if (t.cells && t.rows <= t.preview.length) e.cells = t.cells;
      return e;
    });
  }
  async function detectTables() {
    if (!S.pages.length || st.busy) return null;
    var pages = chosen();
    if (!pages.length) { say('Choose at least one page.', 3000); return null; }
    st.busy = true;
    var pr = null, o = st.o.excel, ctrl = new AbortController(), unhook = null, used = false, box = { cur: null }, unread = false;
    try {
      pr = box.cur = PS.progress('Looking for tables', true);
      unhook = cancelHook(ctrl);
      var s = await source(pr);
      /* a preview: scans are read here only when the text reader is already on this device; otherwise on the export */
      var ocr = true;
      if (readOn('excel') && !s.encrypted) {
        var scans = (await X.scannedPages(s.src)).filter(function (i) { return pages.indexOf(i) >= 0; });
        if (scans.length) {
          var rp = await readerPlan(o, true);
          if (rp.plan && !rp.off) { ocr = readerOpts(o, rp, box, ctrl); used = true; } else unread = true;
        }
      }
      var t0 = Date.now();
      var res = await X.detect(s.src, { pages: st.pages === 'some' ? rangeOf(pages) : null, ocr: ocr,
        onProgress: function (done, total, label) { pr.set(done, total, (label || '') + eta(t0, done, total)); }, isCancelled: function () { return pr.cancelled() || ctrl.signal.aborted; } });
      pr.end(); pr = null;
      var list = [];
      res.pages.forEach(function (p) { p.tables.forEach(function (t) { list.push(Object.assign({}, t, { pageIndex: p.index, include: true, cells: null, all: false })); }); });
      st.tables = { key: docKey() + '|' + rangeOf(pages), list: list, scans: res.pages.filter(function (p) { return p.scan; }).length, unread: unread };
      if (curWork && curWork.getAttribute('data-job') === 'excel') renderOptions(curWork);
      return st.tables;
    } catch (e) {
      if (pr) pr.end();
      if (ctrl.signal.aborted && !(e && e.cancelled)) e = cancelled();
      if (!e.cancelled) say('Could not look for tables: ' + ((e && e.message) || e), 5000);
      return null;
    } finally {
      if (unhook) unhook();
      if (used) freeReader();
      st.busy = false;
    }
  }
  function renderTables() {
    var box = (curWork && $('.pto-tables', curWork));
    if (!box) return;
    box.innerHTML = '';
    var T = st.tables;
    if (!T || st.job !== 'excel' || st.files.length || T.key !== docKey() + '|' + rangeOf(chosen())) { box.hidden = true; return; }
    box.hidden = false;
    box.appendChild(h('h3', 'ps-sec-title', 'Tables found', { 'data-le-help': 'pdf.tooffice.tables' }));
    if (T.unread) box.appendChild(h('p', 'ps-note pto-unread', 'Scanned pages are not read in this preview. Their text and tables are read when you export, after a one-time download.'));
    if (!T.list.length) {
      if (!T.unread) box.appendChild(h('p', 'ps-note', T.scans ? 'No tables found. Some pages are scans: turn on “Read text in scanned pages” and convert, and their text goes on a sheet.' : 'No tables found on these pages. Converting puts each page’s text on a sheet instead.'));
      return;
    }
    var bar = h('div', 'pto-tables-bar');
    var count = h('span', 'pto-count', null, { 'aria-live': 'polite' });
    function recount() { var n = T.list.filter(function (t) { return t.include; }).length; count.textContent = n + ' of ' + plural(T.list.length, 'table') + ' chosen'; updateGo(); }
    bar.appendChild(btn('btn btn-sm btn-ghost', 'Select all', function () { T.list.forEach(function (t) { t.include = true; }); $$('.pto-tbl-pick input', box).forEach(function (i) { i.checked = true; }); recount(); }, { 'data-act': 'pto-tables-all' }));
    bar.appendChild(btn('btn btn-sm btn-ghost', 'Clear', function () { T.list.forEach(function (t) { t.include = false; }); $$('.pto-tbl-pick input', box).forEach(function (i) { i.checked = false; }); recount(); }, { 'data-act': 'pto-tables-none' }));
    bar.appendChild(count);
    box.appendChild(bar);
    T.list.forEach(function (t) { box.appendChild(tableCard(t, recount)); });
    recount();
  }
  function tableCard(t, recount) {
    var card = h('div', 'pto-tbl', null, { 'data-table': t.id });
    var head = h('div', 'pto-tbl-head');
    var pick = h('label', 'pto-tbl-pick');
    var cb = h('input', null, null, { type: 'checkbox', 'aria-label': 'Export the table on page ' + (t.pageIndex + 1) });
    cb.checked = t.include;
    cb.addEventListener('change', function () { t.include = cb.checked; recount(); });
    pick.appendChild(cb);
    pick.appendChild(h('span', null, '<strong>Page ' + (t.pageIndex + 1) + '</strong> · ' + esc(plural(t.rows, 'row') + ' × ' + plural(t.cols, 'column'))));
    head.appendChild(pick);
    var hs = h('select', 'input pto-tbl-header', null, { 'aria-label': 'Header rows of the table on page ' + (t.pageIndex + 1) });
    var maxH = Math.min(5, Math.max(0, t.rows - 1));
    [[-1, 'No header row']].concat(Array.apply(null, Array(maxH)).map(function (x, i) { return [i, i ? 'Rows 1-' + (i + 1) + ' are the header' : 'Row 1 is the header']; })).forEach(function (c) {
      var op = h('option', null, esc(c[1]), { value: String(c[0]) });
      if (c[0] === t.header) op.selected = true;
      hs.appendChild(op);
    });
    hs.addEventListener('change', function () { t.header = +hs.value; paint(); });
    head.appendChild(hs);
    card.appendChild(head);
    var wrap = h('div', 'pto-tbl-wrap', null, { tabindex: '0', role: 'region', 'aria-label': 'Table on page ' + (t.pageIndex + 1) });
    card.appendChild(wrap);
    var more = null;
    var editable = t.rows <= t.preview.length;
    function cellsOf() { return t.cells || t.preview; }
    function paint() {
      wrap.innerHTML = '';
      var tb = h('table', 'pto-grid');
      var rows = cellsOf().slice(0, t.all ? cellsOf().length : 8);
      rows.forEach(function (row, ri) {
        var tr = h('tr', ri <= t.header ? 'is-head' : null);
        for (var ci = 0; ci < t.cols; ci++) {
          var td = h(ri <= t.header ? 'th' : 'td', null, null, editable ? { contenteditable: 'true', spellcheck: 'false', 'data-r': ri, 'data-c': ci } : null);
          td.textContent = row[ci] == null ? '' : row[ci];
          tr.appendChild(td);
        }
        tb.appendChild(tr);
      });
      wrap.appendChild(tb);
      if (more) more.textContent = t.all ? 'Show fewer rows' : 'Show all ' + plural(t.rows, 'row');
    }
    wrap.addEventListener('input', function (e) {
      var td = e.target.closest && e.target.closest('[data-r]');
      if (!td) return;
      if (!t.cells) t.cells = t.preview.map(function (r) { var c = r.slice(); while (c.length < t.cols) c.push(''); return c; });
      t.cells[+td.getAttribute('data-r')][+td.getAttribute('data-c')] = td.textContent.replace(/ /g, ' ');
    });
    /* pasted cells are plain text */
    wrap.addEventListener('paste', function (e) {
      if (!(e.target.closest && e.target.closest('[data-r]')) || !e.clipboardData) return;
      e.preventDefault();
      var txt = e.clipboardData.getData('text/plain').replace(/[\r\n]+/g, ' ');
      if (!d.execCommand || !d.execCommand('insertText', false, txt)) { e.target.textContent += txt; e.target.dispatchEvent(new Event('input', { bubbles: true })); }
    });
    wrap.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.closest && e.target.closest('[data-r]')) { e.preventDefault(); e.target.blur(); } });
    if (t.rows > 8) {
      more = btn('btn btn-sm btn-ghost pto-tbl-more', '', function () { t.all = !t.all; paint(); }, { 'data-act': 'pto-tbl-more' });
      card.appendChild(more);
    }
    paint();
    if (!editable) card.appendChild(h('p', 'ps-note', 'This table is too long to edit here; it is exported as it was found.'));
    return card;
  }

  /* ---------- the result: what was made, page by page, and Download again ---------- */
  var MODE = { editable: 'Editable', exact: 'Exact layout', picture: 'Picture perfect', full: 'Fully editable', 'picture-text': 'Picture with selectable text', pictures: 'Pictures only' };
  function showResult() {
    var box = (curPane && $('.pto-result', curPane));
    if (!box) return;
    box.innerHTML = '';
    var L = st.last;
    if (!L) return;
    var p = h('p', 'pto-result-head', '<strong></strong> · ' + esc(bytesText(L.size)));
    $('strong', p).textContent = L.name;
    box.appendChild(p);
    if (L.batch) {
      var ul = h('ul', 'pto-batch-out');
      L.batch.forEach(function (r) {
        var li = h('li', r.ok ? null : 'is-bad');
        li.textContent = r.name + ': ' + (r.ok ? 'converted' + (r.report && r.report.pages ? ', ' + plural(r.report.pages, 'page') : '') : r.code === 'password' ? 'locked with a password, so it was left out' : 'could not be converted, so it was left out');
        ul.appendChild(li);
      });
      box.appendChild(ul);
    } else {
      var r = L.report, bits = [plural(r.pages, 'page')];
      if (L.job === 'word') { if (r.headings) bits.push(plural(r.headings, 'heading')); if (r.lists) bits.push(plural(r.lists, 'list')); if (r.tables) bits.push(plural(r.tables, 'table')); if (r.images) bits.push(plural(r.images, 'picture')); if (r.columns) bits.push(plural(r.columns, 'column section')); if (r.headers || r.footers) bits.push('a header and footer'); }
      if (L.job === 'excel') {
        var sheets = (r.sheets || []).filter(function (n) { return n !== 'Other text' && n !== 'Form fields'; });
        bits.push(r.textOnly ? 'no tables found, so each page’s text is a sheet' : plural(r.tables, 'table') + ' in ' + plural(L.ext === 'xlsx' ? sheets.length : (r.files || sheets).length, L.ext === 'xlsx' ? 'sheet' : 'file'));
        if ((r.sheets || []).indexOf('Other text') >= 0) bits.push('the other text on a sheet of its own');
        if ((r.sheets || []).indexOf('Form fields') >= 0) bits.push('a form fields sheet');
      }
      if (L.job === 'ppt') { bits.push(plural(r.slides, 'slide')); if (r.textBoxes) bits.push(plural(r.textBoxes, 'text box', 'text boxes')); if (r.images) bits.push(plural(r.images, 'picture')); }
      box.appendChild(h('p', 'pto-result-bits', esc(bits.join(' · '))));
      if (r.scanned && r.scanned.length && !L.ocr) box.appendChild(h('p', 'ps-note ps-warn', esc(plural(r.scanned.length, 'page') + ' ' + (r.scanned.length === 1 ? 'is a scan' : 'are scans') + ' with no text, so ' + (r.scanned.length === 1 ? 'it was' : 'they were') + ' kept as a picture. Turn on “Read text in scanned pages” to get their words.')));
      box.appendChild(pageReport(L));
    }
    L.notes.forEach(function (n) { box.appendChild(h('p', 'ps-note', esc(n))); });
    if (!L.batch && L.job !== 'excel') box.appendChild(h('p', 'ps-note', 'Rebuilt from the PDF, so check it: fonts that are not on this computer are swapped for similar ones, and unusual layouts can come out differently.'));
    var row = h('div', 'pto-result-acts');
    row.appendChild(btn('btn btn-sm', icon('download') + '<span>Download again</span>', function () { if (global.IT && IT.download) IT.download(new Blob([L.bytes], { type: L.mime || X.mime[JOBS[L.job].ext] }), L.name); }, { 'data-act': 'pto-again' }));
    if (!L.batch && L.job !== 'excel') row.appendChild(btn('btn btn-sm btn-ghost', 'Preview', function () { openPreview(L); }, { 'data-act': 'pto-preview-last' }));
    box.appendChild(row);
  }
  /* page by page: the mode used, text read on this device (and words it was unsure of), tables and pictures, with a way to each page */
  function pageReport(L) {
    var r = L.report, per = r.perPage || [], ocrBy = {};
    ((r.ocr && r.ocr.pages) || []).forEach(function (p) { ocrBy[p.page] = p; });
    var det = h('details', 'pto-report', null, { 'data-le-help': 'pdf.tooffice.report' });
    var flagged = per.filter(function (p) { var o = ocrBy[p.page]; return p.scan && (!p.read || p.uncertain > 0 || (o && o.uncertain > 0)); });
    det.appendChild(h('summary', null, '<span>Page by page</span>' + (flagged.length ? '<span class="pto-flag">' + esc('Check ' + plural(flagged.length, 'page')) + '</span>' : '')));
    if (r.fonts && r.fonts.length) {
      var f = r.fonts.slice(0, 4).map(function (x) { return x.from + ' → ' + x.to; }).join(', ') + (r.fonts.length > 4 ? ' and ' + (r.fonts.length - 4) + ' more' : '');
      det.appendChild(h('p', 'ps-note', esc('Fonts swapped for ones Office has: ' + f + '.')));
    }
    var ul = h('ul', 'pto-pages');
    per.forEach(function (p) {
      var o = ocrBy[p.page] || {}, bits = [];
      if (p.picture) bits.push(MODE.picture);
      else if (p.scan) bits.push(p.read ? 'Scan, text read on this device' : 'Scan with no text, kept as a picture');
      else if (r.mode && L.job !== 'excel') bits.push(MODE[r.mode] || r.mode);
      var words = o.words != null ? o.words : p.words, unsure = o.uncertain != null ? o.uncertain : p.uncertain;
      if (p.scan && p.read && words) bits.push(plural(words, 'word') + (o.confidence != null ? ', ' + Math.round(o.confidence) + '% sure' : ''));
      if (unsure) bits.push(plural(unsure, 'uncertain word'));
      if (p.tables) bits.push(plural(p.tables, 'table'));
      if (p.pictures && !p.picture) bits.push(plural(p.pictures, 'picture'));
      if (!bits.length) bits.push(L.job === 'excel' ? 'no tables' : 'text');
      var li = h('li', p.scan && (!p.read || unsure) ? 'is-check' : null);
      var at = L.pages && L.pages.indexOf(p.page) >= 0 ? p.page : (L.pages && L.pages[per.indexOf(p)] != null ? L.pages[per.indexOf(p)] : p.page);
      li.appendChild(btn('pto-goto', 'Page ' + (p.page + 1), function () { if (PS.goTo) PS.goTo(at); if (PS.isPhone && PS.isPhone() && PS.setSheet) PS.setSheet('peek'); }, { 'data-act': 'pto-goto', 'data-page': String(at), 'aria-label': 'Go to page ' + (p.page + 1) }));
      li.appendChild(h('span', 'pto-page-bits', esc(bits.join(' · '))));
      if (li.classList.contains('is-check')) li.appendChild(h('span', 'pto-flag', 'Check'));
      ul.appendChild(li);
    });
    det.appendChild(ul);
    if (flagged.length) det.open = true;
    return det;
  }

  /* ---------- preview: the Word or PowerPoint file as it reads back, page by page, against the PDF page ---------- */
  var DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  var W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  /* the Word file ends every PDF page with a section break: a copy with just one of those sections is that page */
  async function wordPager(bytes) {
    if (!global.JSZip) await LE.lazy((d.documentElement.getAttribute('data-root') || '../') + 'assets/vendor/jszip.min.js');
    var z = await global.JSZip.loadAsync(bytes);
    var xml = await z.file('word/document.xml').async('string');
    var doc = new DOMParser().parseFromString(xml, 'application/xml');
    var body = doc.getElementsByTagNameNS(W_NS, 'body')[0];
    var kids = [].filter.call(body.childNodes, function (n) { return n.nodeType === 1; });
    var groups = [[]];
    /* a section's w:type says how that section starts. The sections in order: each paragraph sectPr ends one, the body's
       sectPr is the last. A page ends after a section when the next one does not start "continuous" (columns changing) */
    var ends = [];
    kids.forEach(function (n, i) {
      var sp = n.localName === 'sectPr' ? n : n.localName === 'p' ? n.getElementsByTagNameNS(W_NS, 'sectPr')[0] : null;
      if (sp) ends.push({ at: i, sp: sp });
    });
    var startsPage = function (sp) { var ty = sp && sp.getElementsByTagNameNS(W_NS, 'type')[0]; return !(ty && ty.getAttributeNS(W_NS, 'val') === 'continuous'); };
    kids.forEach(function (n, i) {
      if (n.localName === 'sectPr') return;
      groups[groups.length - 1].push(i);
      var e = n.localName === 'p' ? ends.findIndex(function (x) { return x.at === i; }) : -1;
      if (e >= 0 && ends[e + 1] && startsPage(ends[e + 1].sp)) groups.push([]);
    });
    if (!groups[groups.length - 1].length) groups.pop();
    var ser = new XMLSerializer();
    return {
      count: groups.length,
      page: async function (i) {
        var keep = groups[i] || [];
        var copy = doc.cloneNode(true), b = copy.getElementsByTagNameNS(W_NS, 'body')[0];
        var ks = [].filter.call(b.childNodes, function (n) { return n.nodeType === 1; });
        ks.forEach(function (n, k) { if (n.localName !== 'sectPr' && keep.indexOf(k) < 0) b.removeChild(n); });
        z.file('word/document.xml', ser.serializeToString(copy));
        return z.generateAsync({ type: 'uint8array' });
      }
    };
  }
  var pv = null, pvSeq = 0, curWork = null, curPane = null;
  async function openPreview(L) {
    if (!L || L.batch || L.job === 'excel') return;
    closePreview();
    pvSeq++;   /* the reader keeps what it read by file name and size: each preview gets names of its own */
    var C = await (PS.convertLib ? PS.convertLib() : Promise.resolve(LE.convert));
    if (!C || !C.toHTML) { say('The preview is not available on this device.', 4000); return; }
    var J = JOBS[L.job];
    var box = h('div', 'pto-pv', null, { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Preview of the ' + J.long });
    var head = h('div', 'pto-pv-head');
    var close = btn('ps-ib pto-pv-close', icon('close') || '×', closePreview, { 'aria-label': 'Close the preview', 'data-act': 'pto-pv-close' });
    head.appendChild(close);
    head.appendChild(h('div', 'pto-pv-title', '<strong>' + esc(L.name) + '</strong><small>Drag the slider to compare the PDF page with the ' + esc(J.title) + ' page.</small>'));
    box.appendChild(head);
    var body = h('div', 'pto-pv-body');
    var cmp = h('div', 'pto-cmp');
    var before = h('div', 'pto-cmp-before');
    var after = h('div', 'pto-cmp-after');
    var frame = h('iframe', 'pto-cmp-frame', null, { sandbox: 'allow-same-origin', title: J.title + ' page', tabindex: '-1' });
    after.appendChild(frame);
    var line = h('div', 'pto-cmp-line', null, { 'aria-hidden': 'true' });
    cmp.appendChild(before); cmp.appendChild(after); cmp.appendChild(line);
    cmp.appendChild(h('span', 'pto-cmp-tag is-l', 'PDF', { 'aria-hidden': 'true' }));
    cmp.appendChild(h('span', 'pto-cmp-tag is-r', esc(J.title), { 'aria-hidden': 'true' }));
    body.appendChild(cmp);
    var slider = h('input', 'pto-cmp-range', null, { type: 'range', min: '0', max: '100', value: '50', 'aria-label': 'Compare the PDF and the ' + J.title + ' page', 'data-act': 'pto-cmp' });
    body.appendChild(slider);
    var status = h('p', 'ps-note pto-pv-note', null, { 'aria-live': 'polite' });
    body.appendChild(status);
    box.appendChild(body);
    var foot = h('div', 'pto-pv-foot');
    var prev = btn('btn btn-sm btn-ghost', 'Previous', function () { go(at - 1); }, { 'data-act': 'pto-pv-prev' });
    var where = h('span', 'pto-pv-where', null, { 'aria-live': 'polite' });
    var next = btn('btn btn-sm btn-ghost', 'Next', function () { go(at + 1); }, { 'data-act': 'pto-pv-next' });
    var dl = btn('btn btn-primary btn-sm', icon('download') + '<span>Download</span>', function () { if (global.IT && IT.download) IT.download(new Blob([L.bytes], { type: L.mime }), L.name); }, { 'data-act': 'pto-pv-download' });
    foot.appendChild(prev); foot.appendChild(where); foot.appendChild(next); foot.appendChild(dl);
    box.appendChild(foot);
    d.body.appendChild(box);
    d.body.classList.add('pto-pv-open');
    var lastFocus = d.activeElement;
    pv = { box: box, lastFocus: lastFocus, opener: lastFocus && lastFocus.getAttribute ? lastFocus.getAttribute('data-act') : null, cache: {} };
    close.focus();
    function clip() { var v = +slider.value; after.style.clipPath = 'inset(0 0 0 ' + v + '%)'; line.style.left = v + '%'; }
    slider.addEventListener('input', clip);
    clip();
    /* on the document while the preview is open: a key still reaches it when the focus fell outside the box */
    var onKey = function (e) {
      if (!pv || pv.box !== box) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePreview(); return; }
      if (e.key === 'Tab') {
        var f = $$('button:not([disabled]), input', box).filter(function (n) { return n.offsetParent; });
        if (!f.length) return;
        var inside = box.contains(d.activeElement);
        if (!inside) { e.preventDefault(); (e.shiftKey ? f[f.length - 1] : f[0]).focus(); }
        else if (e.shiftKey && d.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && d.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    d.addEventListener('keydown', onKey, true);
    pv.unkey = function () { d.removeEventListener('keydown', onKey, true); };
    /* the pages of the made file, read back by the site's own reader */
    var pager;
    try {
      status.textContent = 'Opening the ' + J.title + ' file…';
      if (L.job === 'word') {
        pager = await wordPager(L.bytes);
      } else {
        var view = await C.toHTML(new File([L.bytes], 'preview-' + pvSeq + '.pptx', { type: PPTX_MIME }));
        var list = view.pages && view.pages.length ? view.pages : [view.html || ''];
        pager = { count: list.length, view: function (i) { return Promise.resolve({ html: list[i] || '', css: view.css || '' }); } };
      }
    } catch (e) {
      status.textContent = 'The preview could not be made: ' + ((e && e.message) || e);
      return;
    }
    if (!pv || pv.box !== box) return;
    var total = Math.max(1, pager.count);
    var at = 0;
    async function viewOf(i) {
      if (pv.cache[i]) return pv.cache[i];
      var v;
      if (pager.view) v = await pager.view(i);
      else { var one = await pager.page(i); var r = await C.toHTML(new File([one], 'preview-' + pvSeq + '-page-' + (i + 1) + '.docx', { type: DOCX_MIME })); v = { html: r.html || '', css: r.css || '' }; }
      pv.cache[i] = v;
      return v;
    }
    async function go(i) {
      at = Math.max(0, Math.min(total - 1, i));
      /* a button that is about to be turned off hands the focus to the other one first */
      var willPrev = at === 0, willNext = at >= total - 1, fa = d.activeElement;
      if ((fa === prev && willPrev) || (fa === next && willNext)) ((fa === prev ? !willNext && next : !willPrev && prev) || close).focus();
      prev.disabled = willPrev; next.disabled = willNext;
      where.textContent = 'Page ' + (at + 1) + ' of ' + total;
      status.textContent = '';
      var ref = S.pages[L.pages && L.pages[at] != null ? L.pages[at] : at];
      var ratio = 1.294;
      before.innerHTML = '';
      if (ref && PS.thumbFor) {
        try {
          var c = await PS.thumbFor(ref, 900);
          var cv = h('canvas');
          cv.width = c.width; cv.height = c.height;
          cv.getContext('2d').drawImage(c, 0, 0);
          before.appendChild(cv);
          ratio = c.height / Math.max(1, c.width);
        } catch (e) { /* the PDF page did not draw: the made page still shows */ }
      }
      cmp.style.aspectRatio = (1 / ratio).toFixed(4);
      var v = await viewOf(at);
      if (!pv || pv.box !== box) return;
      var css = String(v.css || '').replace(/<\/\s*style/gi, '');
      frame.onload = function () { fit(); };
      frame.srcdoc = '<!DOCTYPE html><html><head><meta charset="utf-8"><style>' + css + 'html,body{background:#fff!important;}body{margin:0 auto!important;padding:24px!important;}.le-slide{margin:0!important;box-shadow:none!important;}</style></head><body>' + (v.html || '') + '</body></html>';
    }
    function fit() {
      try {
        var doc = frame.contentDocument;
        if (!doc || !doc.documentElement) return;
        var w = Math.max(320, doc.documentElement.scrollWidth, doc.body ? doc.body.scrollWidth : 0);
        var cw = cmp.clientWidth || 1, k = cw / w;
        frame.style.width = w + 'px';
        frame.style.height = Math.ceil(cmp.clientHeight / k) + 'px';
        frame.style.transform = 'scale(' + k + ')';
      } catch (e) { /* a frame that cannot be measured keeps its size */ }
    }
    pv.fit = fit;
    global.addEventListener('resize', fit);
    var unkey = pv.unkey;
    pv.unbind = function () { global.removeEventListener('resize', fit); if (unkey) unkey(); };
    await go(0);
  }
  function closePreview() {
    if (!pv) return;
    if (pv.unbind) pv.unbind(); else if (pv.unkey) pv.unkey();
    if (pv.box.parentNode) pv.box.parentNode.removeChild(pv.box);
    d.body.classList.remove('pto-pv-open');
    var f = pv.lastFocus, op = pv.opener;
    pv = null;
    /* the panel may have been drawn again while the preview was open: the same button, found again */
    if ((!f || !f.isConnected || f === d.body) && op && curWork) f = curWork.querySelector('[data-act="' + op + '"]');
    if (f && f.focus && f.isConnected) f.focus();
  }
  async function preview(job) {
    job = JOBS[job] ? job : st.job;
    if (job === 'excel') return detectTables();
    var L = await run(job, { preview: true, noDownload: true });
    if (L && !L.batch) await openPreview(L);
    return L;
  }

  /* ---------- the panel ---------- */
  function setOpt(job, key, v) {
    st.o[job][key] = v;
    save(job);
    var work = curWork;
    if (!work) return;
    var f = d.activeElement, sel = null;
    if (f && work.contains(f)) {
      var opt = f.closest('[data-opt]');
      if (opt) sel = '[data-opt="' + opt.getAttribute('data-opt') + '"] ' + (f.getAttribute('data-v') != null ? '[data-v="' + (global.CSS && CSS.escape ? CSS.escape(f.getAttribute('data-v')) : f.getAttribute('data-v')) + '"]' : f.tagName.toLowerCase());
    }
    renderOptions(work);
    if (sel) { var n = $(sel, work); if (n) n.focus(); }
  }
  function choiceEl(job, sp, o) {
    var cur = resolved(job, sp.key, o), def = defaultOf(job, sp.key, o);
    var wrap = h('div', 'pto-opt', null, { 'data-opt': sp.key, 'data-le-help': sp.help || null });
    if (sp.kind !== 'cards' && sp.label) wrap.appendChild(h('div', 'pto-opt-label', esc(sp.label)));
    var find = function (v) { return sp.choices.filter(function (c) { return c[0] === v; })[0] || sp.choices[0]; };
    if (sp.kind === 'cards') {
      var g = h('div', 'pto-cards', null, { role: 'radiogroup', 'aria-label': sp.label });
      sp.choices.forEach(function (c) {
        var on = c[0] === cur;
        var b = btn('pto-card', (c[3] ? '<span class="pto-card-pic">' + c[3] + '</span>' : '') + '<span class="pto-card-t"><strong>' + esc(c[1]) + (c[0] === def ? ' <span class="pto-rec">Recommended</span>' : '') + '</strong><small>' + esc(c[2]) + '</small></span>',
          function () { if (c[0] !== resolved(job, sp.key, st.o[job])) setOpt(job, sp.key, c[0]); }, { role: 'radio', 'aria-checked': String(on), tabindex: on ? '0' : '-1', 'data-v': c[0] });
        g.appendChild(b);
      });
      g.addEventListener('keydown', function (e) {
        var keys = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
        if (!keys[e.key]) return;
        e.preventDefault();
        var bs = $$('.pto-card', g), i = bs.indexOf(d.activeElement);
        var n = bs[(i + keys[e.key] + bs.length) % bs.length];
        if (n) { n.focus(); n.click(); }
      });
      wrap.appendChild(g);
      return wrap;
    }
    if (sp.kind === 'select') {
      var s = h('select', 'input pto-select', null, { 'aria-label': sp.label });
      sp.choices.forEach(function (c) { var op = h('option', null, esc(c[1]), { value: c[0] }); if (c[0] === cur) op.selected = true; s.appendChild(op); });
      s.addEventListener('change', function () { setOpt(job, sp.key, s.value); });
      wrap.appendChild(s);
      return wrap;
    }
    wrap.appendChild(seg(sp.choices.map(function (c) { return [c[0], c[1]]; }), cur, function (v) { setOpt(job, sp.key, v); }, sp.label, sp.kind === 'chips' ? 'pto-chips' : null));
    var c0 = find(cur);
    wrap.appendChild(h('p', 'pto-why', (cur === def ? '<span class="pto-rec">Recommended</span> ' : '') + esc(c0[2] || '') + (cur !== def ? ' <span class="pto-rec-alt">' + esc('Recommended: ' + find(def)[1] + '.') + '</span>' : '')));
    return wrap;
  }
  function optionEl(job, sp, o) {
    if (sp.kind === 'toggle') {
      var t = toggle(sp.label, resolved(job, sp.key, o), function (v) { setOpt(job, sp.key, v); }, sp.hint);
      t.setAttribute('data-opt', sp.key);
      if (sp.help) t.setAttribute('data-le-help', sp.help);
      return t;
    }
    return choiceEl(job, sp, o);
  }
  function formatSections(work, job) {
    var o = st.o[job];
    SPEC[job].forEach(function (g) {
      if (g.when && !g.when(o)) return;
      var items = g.items.filter(function (it) { return !it.when || it.when(o); });
      if (!items.length) return;
      var sec = g.fold ? fold(g.title, g.fold, g.help) : section(g.title, g.help);
      sec.classList.add('pto-group');
      items.forEach(function (it) { sec.appendChild(optionEl(job, it, o)); });
      work.appendChild(sec);
    });
  }

  /* several PDFs: added by picking or dropping; the open one is in the ZIP too unless left out */
  function addFiles(files) {
    var added = 0, skipped = 0;
    [].slice.call(files || []).forEach(function (f) {
      if (!f || !(/\.pdf$/i.test(f.name || '') || f.type === 'application/pdf')) { skipped++; return; }
      if (st.files.length >= MAX_FILES) { skipped++; return; }
      st.files.push({ name: f.name || 'document.pdf', size: f.size || 0, file: f });
      added++;
    });
    if (skipped) say(skipped === 1 ? 'One file was left out: only PDFs, up to ' + MAX_FILES + ' at a time.' : skipped + ' files were left out: only PDFs, up to ' + MAX_FILES + ' at a time.', 4000);
    var work = curWork;
    if (work && added) renderOptions(work);
    return added;
  }
  function filesSection() {
    var sec = section('Several PDFs', 'pdf.tooffice.batch', 'pto-files');
    var drop = h('div', 'pto-drop');
    drop.appendChild(h('p', 'ps-note', st.files.length ? 'These go in one ZIP, converted with the same options.' : 'Convert more PDFs with the same options, into one ZIP. Drop them here or add them.'));
    drop.appendChild(btn('btn btn-sm', icon('plus') + '<span>Add PDFs</span>', function () {
      PS.pickFiles('.pdf,application/pdf', true).then(function (f) { if (f.length) addFiles(f); });
    }, { 'data-act': 'pto-add' }));
    ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); e.stopPropagation(); drop.classList.add('is-over'); }); });
    drop.addEventListener('dragleave', function () { drop.classList.remove('is-over'); });
    drop.addEventListener('drop', function (e) { e.preventDefault(); e.stopPropagation(); drop.classList.remove('is-over'); if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files); });
    sec.appendChild(drop);
    if (st.files.length) {
      var ul = h('ul', 'pto-file-list');
      if (S.pages.length) {
        var li0 = h('li', 'pto-file is-open');
        var t = toggle(S.name || 'This PDF', st.includeOpen, function (v) { st.includeOpen = v; }, 'The open PDF, with your edits');
        t.setAttribute('data-act', 'pto-include-open');
        li0.appendChild(t);
        ul.appendChild(li0);
      }
      st.files.forEach(function (f, i) {
        var li = h('li', 'pto-file');
        li.appendChild(h('span', 'pto-file-name', '<strong></strong><small>' + esc(bytesText(f.size)) + '</small>'));
        $('strong', li).textContent = f.name;
        li.appendChild(btn('ps-ib pto-file-x', icon('close') || '×', function () { st.files.splice(i, 1); renderOptions(curWork); }, { 'aria-label': 'Remove ' + f.name, 'data-act': 'pto-remove' }));
        ul.appendChild(li);
      });
      sec.appendChild(ul);
      sec.appendChild(btn('btn btn-sm btn-ghost', 'Remove all', function () { st.files = []; renderOptions(curWork); }, { 'data-act': 'pto-remove-all' }));
    }
    return sec;
  }

  function pagesSection() {
    var n = S.pages.length;
    var sec = section('Pages', 'pdf.tooffice.pages', 'pto-pages-sec');
    if (st.files.length) { sec.appendChild(h('p', 'ps-note', 'With several PDFs, every page of each one is converted.')); return sec; }
    var range = h('input', 'input pto-range', null, { type: 'text', inputmode: 'numeric', placeholder: 'e.g. 1-3, 5', 'aria-label': 'Pages to convert', autocomplete: 'off' });
    range.value = st.range;
    var picker = h('div', 'pto-picker');
    var holder = h('div', 'pto-choose');
    holder.hidden = st.pages !== 'some';
    sec.appendChild(seg([['all', 'All pages'], ['some', 'Choose pages']], st.pages, function (v) {
      st.pages = v; holder.hidden = v !== 'some';
      if (v === 'some' && !parseRange(st.range, n).length && S.pages.length) { st.range = rangeOf([S.current || 0]); range.value = st.range; }
      if (v === 'some') { paintPicker(picker); }
      warn.hidden = !(n > BIG_PDF && v === 'all');
      renderTables(); updateGo();
    }, 'Pages', 'pto-pages-seg'));
    var warn = h('p', 'ps-note ps-warn pto-big', esc('This PDF has ' + n + ' pages. Converting them all can take several minutes; choosing the pages you need is quicker.'));
    warn.hidden = !(n > BIG_PDF && st.pages === 'all');
    sec.appendChild(warn);
    range.addEventListener('input', function () { st.range = range.value; syncPicker(picker); renderTables(); updateGo(); });
    holder.appendChild(range);
    var tools = h('div', 'pto-picker-bar');
    tools.appendChild(btn('btn btn-sm btn-ghost', 'Select all', function () { st.range = n ? '1-' + n : ''; range.value = st.range; syncPicker(picker); renderTables(); updateGo(); }, { 'data-act': 'pto-pages-all' }));
    tools.appendChild(btn('btn btn-sm btn-ghost', 'Clear', function () { st.range = ''; range.value = ''; syncPicker(picker); renderTables(); updateGo(); }, { 'data-act': 'pto-pages-none' }));
    tools.appendChild(h('span', 'pto-count pto-picked', null, { 'aria-live': 'polite' }));
    holder.appendChild(tools);
    holder.appendChild(picker);
    holder.appendChild(h('p', 'ps-note', 'Tap pages to choose them. Shift-click picks every page in between; arrow keys and Space work too.'));
    sec.appendChild(holder);
    picker.range = range;
    if (st.pages === 'some') paintPicker(picker);
    return sec;
  }
  function syncPicker(picker) {
    var set = parseRange(st.range, S.pages.length);
    $$('.pto-thumb', picker).forEach(function (b) { b.setAttribute('aria-checked', String(set.indexOf(+b.getAttribute('data-i')) >= 0)); });
    var c = picker.parentNode && $('.pto-picked', picker.parentNode);
    if (c) c.textContent = set.length + ' of ' + plural(S.pages.length, 'page') + ' chosen';
  }
  function paintPicker(picker) {
    if (picker.__painted === docKey()) { syncPicker(picker); return; }
    picker.__painted = docKey();
    picker.innerHTML = '';
    picker.setAttribute('role', 'group');
    picker.setAttribute('aria-label', 'Pages');
    var obs = global.IntersectionObserver ? new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { obs.unobserve(e.target); drawThumb(e.target); } });
    }, { root: null, rootMargin: '200px' }) : null;
    S.pages.forEach(function (r, i) {
      var b = h('button', 'pto-thumb', '<span class="pto-thumb-img"></span><span class="pto-thumb-n">' + (i + 1) + '</span>', { type: 'button', role: 'checkbox', 'aria-checked': 'false', 'aria-label': 'Page ' + (i + 1), 'data-i': String(i), tabindex: i ? '-1' : '0' });
      picker.appendChild(b);
      if (obs) obs.observe(b); else drawThumb(b);
    });
    picker.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.pto-thumb');
      if (!b) return;   /* a tap, Space or Enter (the button's own click) picks or drops the page */
      pickPage(picker, +b.getAttribute('data-i'), e.shiftKey);
    });
    picker.addEventListener('keydown', function (e) {
      var b = e.target.closest && e.target.closest('.pto-thumb');
      if (!b) return;
      var i = +b.getAttribute('data-i'), cols = colsOf(picker), to = null;
      if (e.key === 'ArrowRight') to = i + 1; else if (e.key === 'ArrowLeft') to = i - 1;
      else if (e.key === 'ArrowDown') to = i + cols; else if (e.key === 'ArrowUp') to = i - cols;
      else if (e.key === 'Home') to = 0; else if (e.key === 'End') to = S.pages.length - 1;
      else if ((e.key === 'a' || e.key === 'A') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); st.range = '1-' + S.pages.length; picker.range.value = st.range; syncPicker(picker); renderTables(); updateGo(); return; }
      if (to == null) return;
      e.preventDefault();
      to = Math.max(0, Math.min(S.pages.length - 1, to));
      var nb = $('.pto-thumb[data-i="' + to + '"]', picker);
      if (!nb) return;
      b.setAttribute('tabindex', '-1'); nb.setAttribute('tabindex', '0'); nb.focus();
      if (e.shiftKey) pickPage(picker, to, true);
    });
    syncPicker(picker);
  }
  function colsOf(picker) {
    var bs = $$('.pto-thumb', picker);
    if (bs.length < 2) return 1;
    var top = bs[0].offsetTop, n = 0;
    while (n < bs.length && bs[n].offsetTop === top) n++;
    return Math.max(1, n);
  }
  /* a click picks or drops one page; with Shift, every page from the last one clicked takes that page's new state */
  function pickPage(picker, i, shift) {
    var n = S.pages.length, set = parseRange(st.range, n);
    var on = set.indexOf(i) < 0;
    if (shift && st.anchor != null && st.anchor !== i) {
      var want = set.indexOf(st.anchor) >= 0;
      for (var k = Math.min(st.anchor, i); k <= Math.max(st.anchor, i); k++) {
        var at = set.indexOf(k);
        if (want && at < 0) set.push(k);
        else if (!want && at >= 0) set.splice(at, 1);
      }
    } else {
      if (on) set.push(i); else set.splice(set.indexOf(i), 1);
      st.anchor = i;
    }
    st.range = rangeOf(set);
    picker.range.value = st.range;
    $$('.pto-thumb', picker).forEach(function (b) { b.setAttribute('tabindex', +b.getAttribute('data-i') === i ? '0' : '-1'); });
    syncPicker(picker);
    renderTables(); updateGo();
  }
  function drawThumb(b) {
    var i = +b.getAttribute('data-i'), ref = S.pages[i];
    if (!ref || !PS.thumbFor) return;
    PS.thumbFor(ref, 140).then(function (c) {
      var slot = $('.pto-thumb-img', b);
      if (!slot || slot.firstChild) return;
      var k = Math.min(1, 140 / Math.max(c.width, c.height));
      var cv = h('canvas', null, null, { 'aria-hidden': 'true' });
      cv.width = Math.max(1, Math.round(c.width * k)); cv.height = Math.max(1, Math.round(c.height * k));
      cv.getContext('2d').drawImage(c, 0, 0, cv.width, cv.height);
      slot.appendChild(cv);
    }, function () { /* a page that cannot draw keeps its number */ });
  }

  function scansSection(job) {
    var o = st.o[job];
    var sec = section('Scanned pages', 'pdf.tooffice.scans', 'pto-scans');
    var found = h('p', 'ps-note pto-scan-count', null, { 'aria-live': 'polite' });
    function sayFound() {
      if (st.files.length) found.textContent = 'Scanned pages in each PDF are found when you convert.';
      else if (st.scans == null) found.textContent = 'Looking for scanned pages…';
      else if (!st.scans.length) found.textContent = 'No scanned pages found in this PDF.';
      else found.textContent = 'Found ' + plural(st.scans.length, 'scanned page') + ' (' + (st.scans.length > 8 ? 'pages ' + st.scans.slice(0, 8).map(function (i) { return i + 1; }).join(', ') + ' and more' : (st.scans.length === 1 ? 'page ' : 'pages ') + st.scans.map(function (i) { return i + 1; }).join(', ')) + ').';
    }
    sayFound();
    sec.appendChild(found);
    var on = readOn(job);
    var rt = toggle('Read text in scanned pages', on, function (v) { setOpt(job, 'ocr', v); }, 'Pages that are pictures of paper get real words you can edit and search. It runs on this device.');
    rt.setAttribute('data-opt', 'ocr');
    rt.setAttribute('data-le-help', 'pdf.tooffice.read');
    sec.appendChild(rt);
    if (on) {
      sec.appendChild(readerChoices(job, o));
      if (job === 'word') sec.appendChild(choiceEl('word', { key: 'scanPicture', kind: 'seg', label: 'The picture of each scanned page', choices: [
        ['none', 'Text only', 'Just the words, ready to edit.'], ['page', 'Keep picture', 'The picture of the page, then its words.'], ['behind', 'Behind text', 'The words over the picture, so the page looks the same.']] }, o));
      if (job === 'ppt') sec.appendChild(choiceEl('ppt', { key: 'scan', kind: 'seg', label: 'Scanned slides', choices: [
        ['picture-text', 'Picture with selectable text', 'The slide looks like the scan, and its words can be selected and searched.'], ['text', 'Editable text only', 'Just the words, as text boxes you can change.']] }, o));
      if (job === 'excel') sec.appendChild(h('p', 'ps-note', 'Tables in scans become cells; other words go on the text sheet.'));
    }
    var ins = toggle('Also read text inside pictures', !!o.insidePictures, function (v) { setOpt(job, 'insidePictures', v); }, 'Words in photos and diagrams on normal pages are read too. Slower; most PDFs do not need it.');
    ins.setAttribute('data-opt', 'insidePictures');
    ins.setAttribute('data-le-help', 'pdf.tooffice.inside');
    sec.appendChild(ins);
    if (S.pages.length && st.scans == null) countScans().then(function (list) {
      if (!curWork || !curWork.contains(found)) return;
      sayFound();
      /* reading is on by itself when scans are found and nothing was chosen */
      if (list.length && st.o[st.job].ocr == null) { var work = curWork; if (work) renderOptions(work); }
    });
    return sec;
  }
  /* the languages (up to 3) and the reading quality: the Scan & read text pickers, drawn here once that code is loaded
     (it is small and holds no reading data; the data downloads only when the person converts, after one question) */
  function readerChoices(job, o) {
    var box = h('div', 'pto-reader');
    var host = h('div', 'pto-opt pto-reader-pick', null, { 'data-opt': 'reader', 'data-le-help': 'pdf.tooffice.language' });
    box.appendChild(host);
    if (PS.ocr && typeof PS.ocr.mountPickers === 'function') {
      try {
        seedPickers(o);
        PS.ocr.mountPickers(host, function (c) { keepReader(job, c); });
      } catch (e) { host.innerHTML = ''; host.appendChild(h('p', 'ps-note', 'The text is read as ' + esc(readLangs(o).join(', ')) + '.')); }
      box.appendChild(h('p', 'pto-why', 'Pick the language first (up to 3 when the pages mix them), then how to read it. The reading data downloads once, when you convert, and stays on this device.'));
    } else {
      host.appendChild(h('p', 'ps-note', 'The language and the reading options show here in a moment.'));
      if (LE.modules && typeof LE.modules.need === 'function') {
        Promise.resolve(LE.modules.need('ocr')).then(function () {
          var work = curWork;
          if (work && work.contains(host) && PS.ocr && PS.ocr.mountPickers) renderOptions(work);
        }, function () { host.innerHTML = ''; host.appendChild(h('p', 'ps-note', 'The text is read as English.')); });
      }
    }
    return box;
  }

  function goLabel() {
    var J = JOBS[st.job];
    if (st.files.length) return 'Convert ' + plural(st.files.length + (st.includeOpen && S.pages.length ? 1 : 0), 'PDF') + ' to ' + J.title;
    if (st.job === 'excel') {
      var T = tablesFor();
      if (T) { var n = T.filter(function (t) { return t.include; }).length; if (T.length && !n) return 'Choose a table to export'; if (T.length) return 'Export ' + plural(n, 'table') + ' to ' + (st.o.excel.format === 'csv' ? 'CSV' : 'Excel'); }
      if (st.o.excel.format === 'csv') return 'Convert to CSV';
    }
    return 'Convert to ' + J.title;
  }
  function updateGo() {
    var go = (curWork && $('[data-act="pto-go"]', curWork));
    if (!go) return;
    var label = goLabel();
    $('span', go).textContent = label;
    var none = label === 'Choose a table to export' || (st.pages === 'some' && !st.files.length && !chosen().length);
    go.disabled = none;
    go.setAttribute('aria-disabled', String(none));
  }

  function renderOptions(work) {
    if (!work) return;
    curWork = work;
    work.innerHTML = '';
    work.setAttribute('data-job', st.job);
    var J = JOBS[st.job], job = st.job;
    work.appendChild(h('p', 'ps-note', esc(J.note)));
    work.appendChild(pagesSection());
    formatSections(work, job);
    if (!(job === 'word' && st.o.word.layout === 'picture') && !(job === 'ppt' && st.o.ppt.slides === 'pictures')) work.appendChild(scansSection(job));
    work.appendChild(filesSection());
    var acts = h('div', 'pto-acts');
    var go = btn('btn btn-primary btn-block', icon('download') + '<span></span>', function () { run(st.job); }, { 'data-act': 'pto-go' });
    acts.appendChild(go);
    if (!st.files.length) {
      if (job === 'excel') acts.appendChild(btn('btn btn-block pto-second', icon('grid') + '<span>' + (st.tables && tablesFor() ? 'Look for tables again' : 'Choose tables first') + '</span>', function () { detectTables(); }, { 'data-act': 'pto-detect', 'data-le-help': 'pdf.tooffice.tables' }));
      else acts.appendChild(btn('btn btn-block pto-second', icon('compare') + '<span>Preview before download</span>', function () { preview(job); }, { 'data-act': 'pto-preview', 'data-le-help': 'pdf.tooffice.preview' }));
    }
    work.appendChild(acts);
    var tb = h('div', 'pto-tables', null, { hidden: '' });
    work.appendChild(tb);
    renderTables();
    updateGo();
  }

  function build(pane) {
    curPane = pane;
    pane.innerHTML = '';
    pane.appendChild(h('p', 'ps-note ps-lead', 'Turn this PDF into a file you can edit in Word, Excel or PowerPoint. It is rebuilt on this device; nothing is uploaded.'));
    var tabs = seg([['word', 'Word'], ['excel', 'Excel'], ['ppt', 'PowerPoint']], st.job, function (v) { st.job = v; renderOptions(work); }, 'Format');
    tabs.classList.add('pto-tabs');
    pane.appendChild(tabs);
    var work = h('div', 'pto-work', null, { 'data-job': st.job });
    pane.appendChild(work);
    renderOptions(work);
    pane.appendChild(h('div', 'pto-result', null, { role: 'status', 'aria-live': 'polite' }));
    showResult();
  }
  function pick(job) {
    if (!JOBS[job]) return;
    st.job = job;
    var pane = $('.ps-pane[data-pane="export-office"]');
    if (!pane) return;
    $$('.pto-tabs button', pane).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === job)); });
    var work = $('.pto-work', pane);
    if (work) renderOptions(work);
  }
  /* the text reader arriving (its languages and qualities) or the document changing redraws the options */
  global.addEventListener('le-load', function (e) {
    if (!e.detail || e.detail.id !== 'ocr' || e.detail.state !== 'loaded') return;
    var work = curWork;
    if (work && $('.pto-reader', work)) renderOptions(work);
  });

  PS.panels['export-office'] = {
    title: 'Word, Excel & PowerPoint', icon: 'convert', tone: 'sapphire', snap: 'half',
    build: function (pane) { build(pane); },
    show: function () {
      if (PS.toOfficeJob && JOBS[PS.toOfficeJob]) { pick(PS.toOfficeJob); PS.toOfficeJob = null; }
      else {
        var work = curWork, picker = work && $('.pto-picker', work);
        if (work && (st.scanKey !== docKey() || (picker && picker.__painted && picker.__painted !== docKey()))) { st.scans = null; st.scanBusy = null; renderOptions(work); }
      }
      showResult();
    }
  };
  PS.toOffice = { run: run, pick: pick, preview: preview, openPreview: openPreview, closePreview: closePreview, detect: detectTables, addFiles: addFiles, countScans: countScans, state: st, jobs: Object.keys(JOBS), defaults: DEF, _wordPager: wordPager };
})(window);

/* JustEdit PDF Studio: Make text editable (spec docs/superpowers/specs/2026-11-23-paddle-ocr-editable-office-design.md,
   sections 4.3 to 4.5; plan unit U5). Loaded after Edit text (le-pdf-studio-lazy.js, module 'editable').

   A page is read into paragraphs that Edit text shows and opens like its own (PS.editText.registerProvider):
     - a scanned page (a picture over the page, no visible text): read on this device (LE.ocr.pageModel with styles), grouped
       into paragraphs (LE.ocrStyle.paragraphs), each with the look that was found (font, size, weight, slant, colour, paper);
     - a page that already has text, when "Use the modern text reader" is on: paragraphs, list items and table cells from the
       office converter's reading model (LE.pdfToOffice._internals.readPage + layoutPage), with the file's own run styles;
     - pictures inside an ordinary page, when "Also read text inside pictures" is on.
   The PDF stays exactly as it is until a paragraph is changed.

   Changing a paragraph read from a picture (PS.editText.onVirtualApply('ocr')), rebuildScanPage():
     1. the words are erased from the picture itself (LE.ocrStyle.inpaint on the image at its own resolution) and the image is
        replaced in the file, so the old words are gone, not covered;
     2. the page's old invisible text layer (from Make searchable) and this module's previous layer are taken out;
     3. a new layer is written: invisible text for every paragraph not changed (the page stays searchable), and for each
        changed paragraph a stand-in line per original line;
     4. LE.pdfEditText.apply retypes each stand-in with the new text and its spans in the detected style (project fonts,
        embedded as subsets), which removes the stand-in.
   The rebuild always starts from the current file and writes every changed paragraph again, so a second edit of the same
   paragraph, undo and redo all stay consistent. Edits of the modern reader's paragraphs go through LE.pdfEditText.apply
   as normal edits (the paragraph's lines are its rects).

   LE.pdfEditable = { scanParagraphs, modernParagraphs, classify, rebuildScanPage, editFor, _internals }
   PS.editable = { makePage(uid), run(opts), state, provider, hook }
   No document text is logged. pdf.js always runs with isEvalSupported: false. Nothing is downloaded before the person
   starts a read (one question for the whole download, LE.downloads through PS.ocr.allowPlan). */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  var d = global.document;
  var MB = 1048576;
  var MARK = 'LeEditable';            /* marked content around this module's layer, so a later rebuild finds it */
  var F_OCR = 'LeOcrText', F_HOLD = 'LeHold';

  /* ---------- small helpers ---------- */
  function L() { return global.PDFLib; }
  function N(n) { return L().PDFName.of(n); }
  function fmt(n) { var r = Math.round(n * 1000) / 1000; return String(Object.is(r, -0) || !isFinite(r) ? 0 : r); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function te(s) { return new TextEncoder().encode(s); }
  function concat(parts) { var n = 0, i; for (i = 0; i < parts.length; i++) n += parts[i].length; var out = new Uint8Array(n), o = 0; for (i = 0; i < parts.length; i++) { out.set(parts[i], o); o += parts[i].length; } return out; }
  function rgbOf(c, dflt) {
    if (Array.isArray(c) && c.length === 3) { var big = c.some(function (x) { return x > 1; }); return c.map(function (x) { return clamp(big ? x / 255 : +x || 0, 0, 1); }); }
    var m = /^#?([0-9a-f]{6})$/i.exec(String(c || ''));
    if (!m) return dflt || [0, 0, 0];
    var n = parseInt(m[1], 16);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }
  function median(a) { if (!a.length) return 0; var s = a.slice().sort(function (x, y) { return x - y; }); return s[s.length >> 1]; }
  function bboxOf(pts) {
    var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
    var x = Math.min.apply(null, xs), y = Math.min.apply(null, ys);
    return { x: x, y: y, w: Math.max.apply(null, xs) - x, h: Math.max.apply(null, ys) - y };
  }
  function union(a, b) {
    if (!a) return b; if (!b) return a;
    var x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    return { x: x, y: y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
  }
  function quadOfBox(b) { return [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]]; }
  function isAbort(e) { return e && (e.name === 'AbortError' || e.cancelled); }
  function checkSignal(s) { if (s && s.aborted) { var e = new Error('Stopped'); e.name = 'AbortError'; throw e; } }
  /* 2D affine [a b c d e f] (PDF order): mul(m, n) applies m first, then n */
  function mul(m, n) { return [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]]; }
  function inv(m) { var det = m[0] * m[3] - m[1] * m[2]; if (Math.abs(det) < 1e-12) return null; return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det]; }
  function apply(m, x, y) { return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }

  function openJs(bytes) {
    var pj = global.pdfjsLib;
    return pj.getDocument({ data: bytes.slice(0), isEvalSupported: false, enableXfa: false, disableAutoFetch: true, disableStream: true, verbosity: 0 }).promise;   /* never without isEvalSupported: false */
  }
  /* Page geometry: "view" points are the scale-1 viewport with the page's own rotation (what Edit text uses, text upright);
     "user" points are PDF user space (content streams). */
  async function geoOf(pdf, pageIndex) {
    var pg = await pdf.getPage(pageIndex + 1);
    var vR = pg.getViewport({ scale: 1 }), v0 = pg.getViewport({ scale: 1, rotation: 0 });
    return {
      page: pg, width: vR.width, height: vR.height, rotate: pg.rotate || 0,
      toUser: function (x, y) { return vR.convertToPdfPoint(x, y); },
      toView: function (ux, uy) { return vR.convertToViewportPoint(ux, uy); },
      fromUnrotated: function (x, y) { var u = v0.convertToPdfPoint(x, y); return vR.convertToViewportPoint(u[0], u[1]); }
    };
  }

  /* ---------- scripts the retype cannot draw ----------
     Edit text's engine writes one glyph per character, left to right, with no shaping. Scripts that join letters, reorder
     vowel signs or run right to left (Arabic, Hebrew, the Indic scripts, Thai, Tibetan, Myanmar, Khmer ...) would come out
     as broken or missing letters, so their lines keep the scanned picture (still searchable) and the editor says so. */
  var SHAPED = /[֐-ࣿऀ-෿฀-࿿က-႟ក-᢯ᤀ-᪯ᬀ-ᱏꠀ-꯿יִ-﷿ﹰ-﻿]|\uD802[\uDE00-\uDE5F]|\uD804[\uDC00-\uDFFF]|\uD805[\uDC00-\uDDFF]/;
  function needsShaping(text) { return SHAPED.test(String(text || '')); }
  var RTL_CH = /[֐-ࣿיִ-﷿ﹰ-﻿]/;
  var NOTE_SCRIPT = 'Letters in this script can’t be typed again here yet, so these lines keep their scanned look. You can still search and copy them.';
  var ERR_SCRIPT = 'Letters in this script can’t be typed again here yet. The page is unchanged.';
  function scriptError() { var e = new Error(ERR_SCRIPT); e.code = 'script'; return e; }

  /* ---------- fonts for retyping ---------- */
  var SCRIPT_FONT = { Devanagari: 'Noto Sans Devanagari', Arabic: 'Noto Naskh Arabic', Han: 'Noto Sans SC', Japanese: 'Noto Sans JP', Hangul: 'Noto Sans KR',
    Hebrew: 'Noto Sans Hebrew', Thai: 'Noto Sans Thai', Bengali: 'Noto Sans Bengali', Tamil: 'Noto Sans Tamil', Telugu: 'Noto Sans Telugu', Kannada: 'Noto Sans Kannada',
    Malayalam: 'Noto Sans Malayalam', Gujarati: 'Noto Sans Gujarati', Gurmukhi: 'Noto Sans Gurmukhi' };
  function familyFor(style, script) {
    var f = style && style.family ? String(style.family) : 'Arimo';
    if (/^cousine$/i.test(f)) f = 'Courier Prime';
    if (script && SCRIPT_FONT[script]) {
      var serif = /tinos|garamond|merriweather|baskerville|serif/i.test(f) && !/sans/i.test(f);
      var s = SCRIPT_FONT[script];
      if (serif && /^Noto Sans (Devanagari|Hebrew|Thai|Bengali|Tamil|Telugu|Kannada|Malayalam|Gujarati|Gurmukhi)$/.test(s)) s = s.replace('Noto Sans', 'Noto Serif');
      return s;
    }
    return f;
  }

  /* ---------- scanned pages: the page model -> paragraphs (view points) ---------- */
  /* model: LE.ocr.pageModel output (unrotated points) or { lines } already in view points when opts.view is set.
     opts: { geo, idPrefix, offset:{x,y} (lines relative to a crop), view (lines already in view points), image (crop origin) } */
  function scanParagraphs(model, opts) {
    opts = opts || {};
    var geo = opts.geo, off = opts.offset || { x: 0, y: 0 };
    var toView = opts.view ? function (x, y) { return [x + off.x, y + off.y]; } : function (x, y) { return geo.fromUnrotated(x, y); };
    /* a style's size in points: from its pixel size and the render's scale when both are known */
    var pts = function (s) {
      if (!s) return null;
      var o = Object.assign({}, s);
      if (o.sizePx && model.scale > 0) o.size = Math.round(o.sizePx / model.scale * 10) / 10;
      return o;
    };
    var lines = (model.lines || []).map(function (ln, i) {
      var lst = pts(ln.style);
      var q = (ln.quad || quadOfBox(ln.bbox)).map(function (p) { return toView(p[0], p[1]); });
      var bl = ln.baseline || { x0: ln.bbox.x, y0: ln.bbox.y + ln.bbox.h, x1: ln.bbox.x + ln.bbox.w, y1: ln.bbox.y + ln.bbox.h };
      var b0 = toView(bl.x0, bl.y0), b1 = toView(bl.x1, bl.y1);
      var words = (ln.words || []).filter(function (w) { return w && String(w.text || '').trim(); }).map(function (w) {
        var wq = (w.quad || quadOfBox(w.bbox)).map(function (p) { return toView(p[0], p[1]); });
        return { text: String(w.text), confidence: w.confidence, quad: wq, bbox: bboxOf(wq), style: pts(w.style) };
      });
      var text = words.length ? words.map(function (w) { return w.text; }).join(' ') : String(ln.text || '').trim();
      return { i: i, text: text, confidence: ln.confidence, quad: q, bbox: bboxOf(q), baseline: { x0: b0[0], y0: b0[1], x1: b1[0], y1: b1[1] }, size: (lst && lst.size) || ln.size || bboxOf(q).h * 0.75, script: ln.script || null, dir: ln.dir || 'ltr', style: lst, words: words };
    }).filter(function (l) { return l.text; });
    if (!lines.length) return [];
    var groups;
    if (LE.ocrStyle && LE.ocrStyle.paragraphs) {
      try { groups = LE.ocrStyle.paragraphs(lines.map(function (l) { return { bbox: l.bbox, text: l.text, size: l.size, baseline: l.baseline }; }), lines.map(function (l) { return l.style || {}; }), { width: geo ? geo.width : 0, height: geo ? geo.height : 0 }); }
      catch (e) { groups = null; }
    }
    if (!groups || !groups.length) groups = lines.map(function (l, k) { return { lines: [k], rect: l.bbox, align: 'left', lineHeight: 1.2 }; });
    var pre = opts.idPrefix || 'ocr';
    return groups.map(function (g, k) {
      var ls = g.lines.map(function (i) { return lines[i]; }).filter(Boolean);
      if (!ls.length) return null;
      /* the paragraph's look: the line with the most letters */
      var main = ls.slice().sort(function (a, b) { return b.text.length - a.text.length; })[0];
      var st = Object.assign({}, main.style || {});
      if (!st.size) st.size = Math.round(main.size * 10) / 10;
      st.family = familyFor(st, main.script);
      delete st.words; delete st.debug;
      var text = ls.map(function (l) { return l.text; }).join(' ');
      /* runs: words whose look differs from the paragraph's */
      var spans = [], any = false;
      ls.forEach(function (l, li) {
        l.words.forEach(function (w, wi) {
          var o = {}, ws = Object.assign({}, l.style || {}, w.style || {});
          if (ws.weight != null && ((ws.weight >= 600) !== ((st.weight || 400) >= 600))) o.weight = ws.weight;
          if (ws.italic != null && !!ws.italic !== !!st.italic) o.italic = !!ws.italic;
          if (ws.color && st.color && ws.color !== st.color) o.color = ws.color;
          if (ws.highlight && ws.highlight !== st.highlight) o.highlight = ws.highlight;
          if (ws.underline && !st.underline) o.underline = true;
          if (ws.strike && !st.strike) o.strike = true;
          if (Object.keys(o).length) any = true;
          var last = li === ls.length - 1 && wi === l.words.length - 1;
          spans.push(Object.assign({ text: w.text + (last ? '' : ' ') }, o));
        });
      });
      var words = [];
      ls.forEach(function (l) { l.words.forEach(function (w) { words.push({ text: w.text, bbox: w.bbox, confidence: w.confidence }); }); });
      var rects = ls.map(function (l) { return l.bbox; });
      var para = {
        id: pre + '-' + k, source: 'ocr', text: text, rect: rects.reduce(union, null), rects: rects,
        lines: ls.map(function (l) { return { text: l.text, rect: l.bbox }; }),
        size: st.size, family: st.family, style: st, words: words, align: g.align || 'left', lineHeight: g.lineHeight || 1.2,
        confidence: Math.round(median(ls.map(function (l) { return l.confidence || 0; }))),
        _lines: ls.map(function (l) { return { text: l.text, quad: l.quad, baseline: l.baseline, size: l.size, dir: l.dir, words: l.words.map(function (w) { return { text: w.text, quad: w.quad }; }) }; })
      };
      if (para.text.join) para.text = String(para.text);
      if (spans.length && any && spans.map(function (s) { return s.text; }).join('') === text) para.spans = mergeSpans(spans);
      if (g.list) para.list = { marker: g.list.marker };
      if (g.heading) para.heading = g.heading;
      if (main.script) para.script = main.script;
      if (main.dir === 'rtl' || ls.some(function (l) { return l.dir === 'rtl'; })) para.dir = 'rtl';
      if (needsShaping(text)) { para.keepScan = true; para.note = NOTE_SCRIPT; }
      return para;
    }).filter(Boolean);
  }
  function mergeSpans(spans) {
    var out = [];
    spans.forEach(function (s) {
      var l = out[out.length - 1], k = JSON.stringify(Object.assign({}, s, { text: '' }));
      if (l && l._k === k) l.text += s.text; else out.push(Object.assign({ _k: k }, s));
    });
    return out.map(function (s) { var o = Object.assign({}, s); delete o._k; return o; });
  }

  /* ---------- pages that already have text: the modern reader's paragraphs ---------- */
  function hexColor(c) { return c && /^[0-9a-f]{6}$/i.test(c) ? '#' + c.toLowerCase() : null; }
  function itemSpans(items) {
    var out = [];
    items.forEach(function (it, i) {
      var t = String(it.str || '');
      if (!t) return;
      var o = { text: (i && !/^\s/.test(t) && out.length && !/\s$/.test(out[out.length - 1].text) ? ' ' : '') + t };
      if (it.bold) o.weight = 700;
      if (it.italic) o.italic = true;
      var c = hexColor(it.color); if (c && c !== '#000000') o.color = c;
      if (it.u) o.underline = true;
      if (it.strike) o.strike = true;
      if (it.highlight) o.highlight = hexColor(it.highlight);
      if (it.sup) o.sup = true;
      if (it.sub) o.sub = true;
      if (it.link) o.link = it.link;
      if (it.fam) o.family = it.fam;
      if (it.size) o.size = Math.round(it.size * 10) / 10;
      out.push(o);
    });
    return out;
  }
  function lineBox(l) { return { x: l.x0, y: l.top, w: Math.max(1, l.x1 - l.x0), h: Math.max(1, l.bottom - l.top) }; }
  function rowsOfItems(items) {
    var rows = [];
    items.slice().sort(function (a, b) { return a.y - b.y || a.x0 - b.x0; }).forEach(function (it) {
      var r = rows[rows.length - 1];
      if (r && Math.abs(it.y - r.y) < Math.max(2, it.size * 0.5)) r.items.push(it); else rows.push({ y: it.y, items: [it] });
    });
    return rows.map(function (r) {
      var its = r.items.sort(function (a, b) { return a.x0 - b.x0; });
      return { items: its, x0: Math.min.apply(null, its.map(function (i) { return i.x0; })), x1: Math.max.apply(null, its.map(function (i) { return i.x1; })), top: Math.min.apply(null, its.map(function (i) { return i.top; })), bottom: Math.max.apply(null, its.map(function (i) { return i.bottom; })), y: r.y, size: its[0].size, text: its.map(function (i) { return i.str; }).join(' ') };
    });
  }
  /* an: readPage output; model: layoutPage output. -> paragraphs in view points, source 'modern' */
  function modernFrom(model, pageIndex) {
    var out = [], k = 0, body = [];
    function add(lines, kind, extra) {
      lines = lines.filter(function (l) { return l && l.items && l.items.length && String(l.text || '').trim(); });
      if (!lines.length) return;
      var rects = lines.map(lineBox), items = [].concat.apply([], lines.map(function (l) { return l.items; }));
      var spans = itemSpans(items);
      var text = spans.map(function (s) { return s.text; }).join('');
      var sizes = items.map(function (i) { return i.size; }).filter(Boolean);
      var main = items.slice().sort(function (a, b) { return String(b.str).length - String(a.str).length; })[0];
      var p = Object.assign({
        id: 'mod-' + pageIndex + '-' + (k++), source: 'modern', kind: kind, text: text, rect: rects.reduce(union, null), rects: rects,
        lines: lines.map(function (l) { return { text: l.text, rect: lineBox(l) }; }), size: median(sizes) || 11,
        family: main && main.fam ? main.fam : 'sans-serif',
        style: { family: main && main.fam || '', size: median(sizes) || 11, weight: main && main.bold ? 700 : 400, italic: !!(main && main.italic), color: hexColor(main && main.color) || '#000000' },
        spans: spans
      }, extra || {});
      out.push(p);
      if (kind === 'p') body.push(p);
    }
    function els(list) {
      (list || []).forEach(function (el) {
        if (el.type === 'p') add(el.lines, 'p', { align: el.align === 'both' ? 'justify' : el.align, list: el.marker ? { marker: el.marker.kind === 'bullet' ? el.marker.ch : String(el.marker.val) + '.' } : undefined });
        else if (el.type === 'table') table(el);
      });
    }
    function table(t) {
      if (t.cells) { t.cells.forEach(function (c) { if (c.items && c.items.length) add(c.lines || rowsOfItems(c.items), 'cell', { cell: { r: c.r, c: c.c } }); }); return; }
      /* a table found from aligned text: one paragraph per cell (row by column) */
      var xs = t.xs || [], items = t.items || [];
      if (!xs.length || !items.length) return;
      var byCell = {};
      rowsOfItems(items).forEach(function (row, ri) {
        row.items.forEach(function (it) {
          var cx = (it.x0 + it.x1) / 2, ci = 0;
          for (var j = 1; j < xs.length; j++) if (cx >= xs[j]) ci = j;
          var key = ri + ':' + ci;
          (byCell[key] = byCell[key] || []).push(it);
        });
      });
      Object.keys(byCell).forEach(function (key) { var rc = key.split(':'); add(rowsOfItems(byCell[key]), 'cell', { cell: { r: +rc[0], c: +rc[1] } }); });
    }
    (model.blocks || []).forEach(function (bl) {
      if (bl.kind === 'flow') els(bl.els);
      else (bl.cols || []).forEach(function (c) { els(c.els); });
    });
    var seen = {};
    (model.tables || []).forEach(function (t) { if (!seen[t.top + ':' + t.x0] && !out.some(function (p) { return p.kind === 'cell' && p.rect.y >= t.top - 1 && p.rect.y <= t.bottom; })) { seen[t.top + ':' + t.x0] = 1; table(t); } });
    /* headings: bigger than the body text */
    var bodySize = median(out.map(function (p) { return p.size; })) || 11;
    body.forEach(function (p) { if (p.size >= bodySize * 1.18 && p.text.length < 200) p.heading = p.size >= bodySize * 1.6 ? 1 : 2; });
    return out;
  }
  async function modernParagraphs(pdf, pageIndex) {
    var X = LE.pdfToOffice && LE.pdfToOffice._internals;
    if (!X || !X.readPage || !X.layoutPage) throw new Error('The reader is not loaded');
    var an = await X.readPage(pdf, pageIndex);
    var model = X.layoutPage(an, { ocr: false, tables: true, columns: true, pictures: false, drawings: false, alignedTables: true }, LE.pdfDocs || null, { leadRatio: 1.2 });
    return { an: an, model: model, paragraphs: model.scan ? [] : modernFrom(model, pageIndex) };
  }
  /* What a page is: a scan (a picture over most of the page and almost no visible text), or text, with its pictures.
     libDoc (pdf-lib, optional): its content says which text is drawn invisible (a searchable scan's layer), which pdf.js
     alone does not always tell. */
  async function classify(pdf, pageIndex, libDoc) {
    var X = LE.pdfToOffice && LE.pdfToOffice._internals;
    if (!X || !X.readPage) throw new Error('The reader is not loaded');
    var an = await X.readPage(pdf, pageIndex);
    var W = an.w, H = an.h;
    var visible = an.items.filter(function (it) { return it.str && !it.inv && !it.ocr; }).reduce(function (s, it) { return s + String(it.str).trim().length; }, 0);
    var invisible = an.items.filter(function (it) { return it.str && it.inv; }).reduce(function (s, it) { return s + String(it.str).trim().length; }, 0);
    var big = an.pics.filter(function (p) { return p.area > W * H * 0.6; });
    if (big.length && visible >= 12 && libDoc) { try { if (!visibleShows(libDoc, pageIndex)) { invisible += visible; visible = 0; } } catch (e) { /* keep what pdf.js said */ } }
    var scan = big.length > 0 && visible < 12;
    var pics = an.pics.filter(function (p) { return p.area < W * H * 0.6 && p.area > W * H * 0.02 && p.x1 - p.x0 > 40 && p.bottom - p.top > 16; })
      .map(function (p) { return { x: Math.max(0, p.x0), y: Math.max(0, p.top), w: Math.min(W, p.x1) - Math.max(0, p.x0), h: Math.min(H, p.bottom) - Math.max(0, p.top) }; });
    try { an.page.cleanup(); } catch (e) { /* ignore */ }
    return { scan: scan, text: visible, invisible: invisible, pictures: pics, width: W, height: H };
  }

  /* ---------- the file: one page's content, its pictures and its text objects ---------- */
  function lexer() {
    var X = LE.pdfEditText && LE.pdfEditText._internal;
    if (!X || !X.lex) throw new Error('Edit text is not loaded');
    return X.lex;
  }
  function decode(s) {
    var P = L();
    if (s instanceof P.PDFRawStream) { var f = s.dict.get(N('Filter')); return f ? P.decodePDFRawStream(s).decode() : s.getContents(); }
    if (s && typeof s.getUnencodedContents === 'function') return s.getUnencodedContents();
    return s && s.getContents ? s.getContents() : new Uint8Array(0);
  }
  function contentOf(doc, page) {
    var P = L(), ctx = doc.context, c = page.node.get(N('Contents'));
    var obj = c ? ctx.lookup(c) : null, refs = [];
    if (obj instanceof P.PDFArray) { for (var i = 0; i < obj.size(); i++) refs.push(obj.get(i)); }
    else if (c) refs.push(c);
    var parts = [];
    refs.forEach(function (r) { var s = ctx.lookup(r); if (s) { parts.push(decode(s)); parts.push(te('\n')); } });
    return { bytes: concat(parts), refs: refs.filter(function (r) { return r instanceof P.PDFRef; }), arrayRef: c instanceof P.PDFRef && obj instanceof P.PDFArray ? c : null };
  }
  /* The page's own Resources (inherited ones are copied onto the page first, so other pages never change). */
  function ownResources(doc, page, old) {
    var P = L(), ctx = doc.context;
    var res = page.node.Resources ? page.node.Resources() : null, was = page.node.get(N('Resources'));
    var own = res ? res.clone(ctx) : ctx.obj({});
    page.node.set(N('Resources'), own);
    if (old && was instanceof P.PDFRef) old.push(was);
    return own;
  }
  /* old: collects the replaced dictionaries that were objects of their own (deleted when nothing names them) */
  function subDict(doc, res, key, old) {
    var P = L(), ctx = doc.context;
    var cur = res.get(N(key)), d0 = cur ? ctx.lookup(cur) : null;
    var nd = d0 instanceof P.PDFDict ? d0.clone(ctx) : ctx.obj({});
    res.set(N(key), nd);
    if (old && cur instanceof P.PDFRef) old.push(cur);
    return nd;
  }
  /* Walk the operators: pictures drawn on the page (name, object, placement) and what to take out. */
  function walk(doc, page, ops, opts) {
    var P = L(), ctx = doc.context;
    var res = page.node.Resources ? page.node.Resources() : null;
    var xo = res && res.get(N('XObject')) ? ctx.lookup(res.get(N('XObject'))) : null;
    var ctm = [1, 0, 0, 1, 0, 0], tr = 0, stack = [], images = [], cut = [], bt = null, mc = [], depth = 0;
    for (var i = 0; i < ops.length; i++) {
      var o = ops[i], a = o.args;
      switch (o.op) {
        case 'q': stack.push([ctm, tr]); break;
        case 'Q': if (stack.length) { var s0 = stack.pop(); ctm = s0[0]; tr = s0[1]; } break;
        case 'cm': if (a.length === 6 && a.every(function (x) { return x.t === 'n'; })) ctm = mul(a.map(function (x) { return x.v; }), ctm); break;
        case 'Tr': if (a[0] && a[0].t === 'n') tr = a[0].v; break;
        case 'BT': bt = { start: o.start, text: false, inv: true }; break;
        case 'Tj': case 'TJ': case '\'': case '"': if (bt) { bt.text = true; if (tr !== 3 && tr !== 7) bt.inv = false; } break;
        case 'ET':
          if (bt && bt.text && bt.inv && opts.stripInvisible) cut.push({ start: bt.start, end: o.end });
          bt = null; break;
        case 'BMC': case 'BDC':
          depth++;
          mc.push({ ours: o.op === 'BMC' && a[0] && a[0].t === 'name' && a[0].v === MARK, start: o.start, depth: depth });
          break;
        case 'EMC':
          var m = mc.pop(); depth = Math.max(0, depth - 1);
          if (m && m.ours) cut.push({ start: m.start, end: o.end });
          break;
        case 'Do':
          if (a[0] && a[0].t === 'name' && xo instanceof P.PDFDict) {
            var ref = xo.get(N(a[0].v)), x = ref ? ctx.lookup(ref) : null, sub = x && x.dict ? x.dict.get(N('Subtype')) : null;
            if (sub === N('Image')) images.push({ name: a[0].v, ref: ref, ctm: ctm.slice(), op: i, w: num(ctx, x.dict.get(N('Width'))), h: num(ctx, x.dict.get(N('Height'))), masked: maskedImage(ctx, x) });
            /* a picture drawn through one form (as many scanners save a page) */
            else if (sub === N('Form') && opts.forms !== false) formImages(doc, x, ref, a[0].v, ctm, xo, images);
          }
          break;
        default: break;
      }
    }
    /* overlapping cuts (an invisible block inside our marked layer) become one */
    cut.sort(function (x, y) { return x.start - y.start; });
    var merged = [];
    cut.forEach(function (c) { var l = merged[merged.length - 1]; if (l && c.start <= l.end) l.end = Math.max(l.end, c.end); else merged.push({ start: c.start, end: c.end }); });
    return { images: images, cut: merged };
  }
  /* A stencil mask (/ImageMask true, the text layer of many compressed scans) or a picture with a soft or colour-key
     mask: drawn through its mask, so an opaque copy would hide everything under it. Never rewritten; covered instead. */
  function maskedImage(ctx, x) {
    var d0 = x && x.dict;
    if (!d0) return false;
    var im = d0.get(N('ImageMask')), v = im ? ctx.lookup(im) : null;
    if (v && (v === true || (v.asBoolean && v.asBoolean()) || String(v) === 'true')) return true;
    return !!(d0.get(N('SMask')) || d0.get(N('Mask')) || d0.get(N('SMaskInData')));
  }
  function matrixOf(ctx, o) {
    var P = L(), a = o ? ctx.lookup(o) : null;
    if (!(a instanceof P.PDFArray) || a.size() !== 6) return null;
    var m = [];
    for (var i = 0; i < 6; i++) { var v = num(ctx, a.get(i)); if (!isFinite(v)) return null; m.push(v); }
    return m;
  }
  /* Pictures a form draws (one level: forms inside it are not opened). Each gets its placement on the page and the form it
     is named in, so the picture can be replaced in a copy of that form (other pages that draw the form keep it). A form
     without its own Resources names its pictures in the page's (form: null, replaced there). */
  function formImages(doc, form, fref, fname, ctm, pageXo, images) {
    var P = L(), ctx = doc.context;
    var base = mul(matrixOf(ctx, form.dict.get(N('Matrix'))) || [1, 0, 0, 1, 0, 0], ctm);
    var r0 = form.dict.get(N('Resources')), fres = r0 ? ctx.lookup(r0) : null, own = fres instanceof P.PDFDict;
    var fxo = own ? (fres.get(N('XObject')) ? ctx.lookup(fres.get(N('XObject'))) : null) : pageXo;
    if (!(fxo instanceof P.PDFDict)) return;
    var ops;
    try { ops = lexer()(decode(form)); } catch (e) { return; }
    var c = base, st = [];
    ops.forEach(function (o) {
      var a = o.args;
      if (o.op === 'q') st.push(c);
      else if (o.op === 'Q') { if (st.length) c = st.pop(); }
      else if (o.op === 'cm' && a.length === 6 && a.every(function (x) { return x.t === 'n'; })) c = mul(a.map(function (x) { return x.v; }), c);
      else if (o.op === 'Do' && a[0] && a[0].t === 'name') {
        var r = fxo.get(N(a[0].v)), x = r ? ctx.lookup(r) : null;
        if (x && x.dict && x.dict.get(N('Subtype')) === N('Image')) images.push({ name: a[0].v, ref: r, ctm: c.slice(), w: num(ctx, x.dict.get(N('Width'))), h: num(ctx, x.dict.get(N('Height'))), form: own ? { name: fname, ref: fref } : null, masked: maskedImage(ctx, x) });
      }
    });
  }
  /* A copy of a form for this page, with its own Resources and XObject names, put in the page's XObject dictionary. */
  function cloneForm(doc, pageXo, f, old) {
    var P = L(), ctx = doc.context;
    var src = ctx.lookup(f.ref);
    var copy = typeof src.clone === 'function' ? src.clone(ctx) : P.PDFRawStream.of(src.dict.clone(ctx), src.getContents().slice());
    var r0 = copy.dict.get(N('Resources')), rd = r0 ? ctx.lookup(r0) : null;
    var nres = rd instanceof P.PDFDict ? rd.clone(ctx) : ctx.obj({});
    copy.dict.set(N('Resources'), nres);
    var x0 = nres.get(N('XObject')), xd = x0 ? ctx.lookup(x0) : null;
    var nx = xd instanceof P.PDFDict ? xd.clone(ctx) : ctx.obj({});
    nres.set(N('XObject'), nx);
    if (old) { if (r0 instanceof P.PDFRef) old.push(r0); if (x0 instanceof P.PDFRef) old.push(x0); }
    var ref = ctx.register(copy);
    pageXo.set(N(f.name), ref);
    return { xo: nx, ref: ref };
  }
  /* how many text-showing operators on the page draw visible text (render mode other than 3 or 7) */
  function visibleShows(doc, pageIndex) {
    var page = doc.getPage(pageIndex), ops = lexer()(contentOf(doc, page).bytes), tr = 0, stack = [], n = 0;
    ops.forEach(function (o) {
      if (o.op === 'q') stack.push(tr);
      else if (o.op === 'Q') { if (stack.length) tr = stack.pop(); }
      else if (o.op === 'Tr' && o.args[0] && o.args[0].t === 'n') tr = o.args[0].v;
      else if ((o.op === 'Tj' || o.op === 'TJ' || o.op === '\'' || o.op === '"') && tr !== 3 && tr !== 7) n++;
    });
    return n;
  }
  function num(ctx, o) { o = o && ctx.lookup ? ctx.lookup(o) || o : o; return o && o.asNumber ? o.asNumber() : 0; }
  function keptBytes(bytes, cut) {
    var parts = [], at = 0;
    cut.forEach(function (c) { if (c.start > at) parts.push(bytes.subarray(at, c.start)); parts.push(te(' ')); at = Math.max(at, c.end); });
    parts.push(bytes.subarray(at));
    return concat(parts);
  }
  function qDepth(ops) { var dpt = 0; ops.forEach(function (o) { if (o.op === 'q') dpt++; else if (o.op === 'Q' && dpt > 0) dpt--; }); return dpt; }
  /* Is an object still named anywhere in the file (pages, forms, annotations)? */
  function referenced(ctx, ref, skip) {
    var P = L(), key = ref.toString(), hit = false;
    function seen(v) {
      if (hit || !v) return;
      if (v instanceof P.PDFRef) { if (v.toString() === key) hit = true; return; }
      if (v instanceof P.PDFArray) { for (var i = 0; i < v.size(); i++) seen(v.get(i)); return; }
      if (v instanceof P.PDFDict) { v.entries().forEach(function (e) { seen(e[1]); }); }
    }
    ctx.enumerateIndirectObjects().forEach(function (pair) {
      if (hit || (skip && skip.indexOf(pair[0].toString()) >= 0)) return;
      var o = pair[1];
      if (o instanceof P.PDFStream) seen(o.dict); else seen(o);
    });
    return hit;
  }

  /* The picture at its own resolution, as pixels: a one-page copy that only draws it, read by pdf.js. */
  async function imageCanvas(doc, img, maxPx) {
    var P = L();
    var W = Math.max(1, Math.round(img.w)), H = Math.max(1, Math.round(img.h));
    var tmp = await P.PDFDocument.create();
    var nref = P.PDFObjectCopier.for(doc.context, tmp.context).copy(img.ref);
    var pg = tmp.addPage([W, H]);
    pg.node.setXObject(N('Im0'), nref);
    pg.pushOperators(P.pushGraphicsState(), P.concatTransformationMatrix(W, 0, 0, H, 0, 0), P.drawObject('Im0'), P.popGraphicsState());
    var bytes = await tmp.save({ useObjectStreams: false });
    var js = await openJs(bytes);
    try {
      var page = await js.getPage(1);
      var s = Math.min(1, Math.sqrt((maxPx || 24e6) / (W * H)));
      var vp = page.getViewport({ scale: s });
      var c = d.createElement('canvas');
      c.width = Math.max(1, Math.round(vp.width)); c.height = Math.max(1, Math.round(vp.height));
      var cx = c.getContext('2d', { willReadFrequently: true });
      cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: cx, viewport: vp }).promise;
      page.cleanup();
      return c;
    } finally { try { js.destroy(); } catch (e) { /* ignore */ } }
  }
  /* JPEG 0.9, or PNG when the picture has fewer than 256 colours */
  function encodeCanvas(c) {
    var cx = c.getContext('2d', { willReadFrequently: true });
    var px = cx.getImageData(0, 0, c.width, c.height).data, seen = new Set(), few = true;
    for (var i = 0; i < px.length; i += 4) { seen.add((px[i] << 16) | (px[i + 1] << 8) | px[i + 2]); if (seen.size > 256) { few = false; break; } }
    var type = few ? 'image/png' : 'image/jpeg';
    return new Promise(function (res, rej) {
      c.toBlob(function (b) {
        if (!b) { rej(new Error('The picture could not be saved.')); return; }
        b.arrayBuffer().then(function (buf) { res({ bytes: new Uint8Array(buf), png: few }); }, rej);
      }, type, 0.9);
    });
  }
  function centreOf(q) { return [(q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4]; }
  /* the picture a paragraph sits on: the last one drawn whose square holds the paragraph's middle */
  function imageUnder(images, para, geo) { return imageAt(images, centreOf(quadOfBox(para.rect)), geo); }
  function imageAt(images, pt, geo) {
    var u = geo.toUser(pt[0], pt[1]), best = null;
    images.forEach(function (im) {
      var iv = inv(im.ctm);
      if (!iv) return;
      var p = apply(iv, u[0], u[1]);
      if (p[0] >= -0.001 && p[0] <= 1.001 && p[1] >= -0.001 && p[1] <= 1.001) best = im;
    });
    return best;
  }
  /* Where a line's old words can be erased: for each point along it (its corners, middle and quarter points), the picture
     drawn on top there. -> [images] or null when a point lies on no picture or on a masked one (the line is covered). A
     page saved as strips gives the strips each part of the line falls on. */
  function imagesForLine(images, quad, geo) {
    var pts = [], out = [];
    [0.02, 0.25, 0.5, 0.75, 0.98].forEach(function (t) {
      var top = [quad[0][0] + (quad[1][0] - quad[0][0]) * t, quad[0][1] + (quad[1][1] - quad[0][1]) * t];
      var bot = [quad[3][0] + (quad[2][0] - quad[3][0]) * t, quad[3][1] + (quad[2][1] - quad[3][1]) * t];
      var inset = function (a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
      pts.push(inset(top, bot, 0.15), inset(top, bot, 0.5), inset(top, bot, 0.85));
    });
    for (var i = 0; i < pts.length; i++) {
      var im = imageAt(images, pts[i], geo);
      if (!im || im.masked) return null;
      if (out.indexOf(im) < 0) out.push(im);
    }
    return out;
  }

  /* ---------- the layer this module writes ---------- */
  function dirOf(bl, geo, level) {
    var b0 = geo.toUser(bl.x0, bl.y0), b1 = geo.toUser(bl.x1, bl.y1);
    var dx = b1[0] - b0[0], dy = b1[1] - b0[1], len = Math.hypot(dx, dy) || 1;
    var ang = Math.atan2(dy, dx);
    if (Math.abs(ang) < (level || 1.5) * Math.PI / 180) { ang = 0; dx = len; dy = 0; }
    return { o: b0, c: Math.cos(ang), s: Math.sin(ang) };
  }
  function along(D, q, geo) {
    var ts = q.map(function (p) { var u = geo.toUser(p[0], p[1]); return (u[0] - D.o[0]) * D.c + (u[1] - D.o[1]) * D.s; });
    return [Math.min.apply(null, ts), Math.max.apply(null, ts)];
  }
  function tm(D, t) { var x = D.o[0] + D.c * t, y = D.o[1] + D.s * t; return [D.c, D.s, -D.s, D.c, x, y].map(fmt).join(' ') + ' Tm'; }
  /* invisible text for a paragraph left as it is (GlyphLessFont: every glyph advances half the size) */
  function invisibleOps(para, geo, hexOf) {
    var out = [];
    (para._lines || []).forEach(function (ln) {
      /* drawn the way text extractors read (as Make searchable does): one angle and size per line, a level line within
         1.5 degrees, each word stretched to its width, word gaps of 0.25 to 0.5 em; the size is the ascender height */
      var D = dirOf(ln.baseline, geo);
      var src = ln.words && ln.words.length ? ln.words : [{ text: ln.text, quad: ln.quad }];
      var hs = src.map(function (w) { var a = geo.toUser(w.quad[0][0], w.quad[0][1]), b = geo.toUser(w.quad[3][0], w.quad[3][1]); return Math.hypot(b[0] - a[0], b[1] - a[1]); });
      var size = Math.max(1, median(hs) * 0.72 || (ln.size || 10) * 0.72);
      var ws = src.map(function (w) { var r = along(D, w.quad, geo); return { text: String(w.text).replace(/[\u0000-\u001f\u007f]/g, ''), t0: r[0], t1: r[1] }; }).filter(function (w) { return w.text; });
      if (!ws.length) return;
      ws.forEach(function (w, i) {
        var nx = ws[i + 1];
        w.wPt = Math.max(1, w.t1 - w.t0);
        if (nx) { var dist = nx.t0 - w.t0, gap = dist - w.wPt; if (gap <= 2 * size) w.wPt = Math.max(w.wPt * 0.5, Math.min(dist - 0.25 * size, Math.max(dist - 0.5 * size, w.wPt))); }
      });
      var tilted = D.s !== 0, k = 1;
      out.push('/' + F_OCR + ' ' + fmt(size) + ' Tf');
      if (tilted) {
        k = clamp(median(ws.map(function (w) { return w.wPt / (Array.from(w.text).length * 0.5 * size); })), 0.1, 10);
        out.push(fmt(k * 100) + ' Tz');
      }
      ws.forEach(function (w, i) {
        var nx = ws[i + 1], n = Array.from(w.text).length, tc = 0;
        if (tilted) tc = clamp(w.wPt / (n * k) - 0.5 * size, -0.18 * size / k, 0.09 * size / k);
        else out.push(fmt(clamp(w.wPt / (n * 0.5 * size) * 100, 10, 1000)) + ' Tz');
        out.push(fmt(tc) + ' Tc');
        out.push(tm(D, w.t0));
        /* right-to-left words are written in the order they are seen (as PDF text is), so readers that turn them back
           (pdf.js, copy and paste) give the words as they are read */
        if (RTL_CH.test(w.text)) out.push('<' + hexOf((nx ? ' ' : '') + Array.from(w.text).reverse().join('')) + '> Tj');
        else out.push('<' + hexOf(w.text + (nx ? ' ' : '')) + '> Tj');
      });
    });
    return out.length ? 'BT\n3 Tr\n' + out.join('\n') + '\nET\n' : '';
  }
  /* a stand-in for a changed paragraph: one line of x per original line, in the detected size and colour, that the
     retype replaces; returns the ops and the line rects (view points) the retype selects them by */
  function holderOps(para, geo, look) {
    var st = para.style || {}, ink = look ? rgbOf(st.color, [0, 0, 0]) : [0, 0, 0];
    var ops = ['BT', '0 Tr', ink.map(fmt).join(' ') + ' rg'], rects = [];
    (para._lines || []).forEach(function (ln) {
      /* the retyped line follows the scan's own slant (a tilted page stays tilted) */
      var D = dirOf(ln.baseline, geo, 0.25), size = Math.max(2, (look && st.size) || ln.size || 10);
      var r = along(D, ln.quad, geo), w = Math.max(size, r[1] - r[0]);
      var n = Math.max(2, Math.round(w / (size * 0.5)));
      ops.push('/' + F_HOLD + ' ' + fmt(size) + ' Tf');
      ops.push(fmt(clamp(w / (n * 0.5 * size) * 100, 10, 1000)) + ' Tz');
      ops.push(tm(D, r[0]));
      ops.push('(' + new Array(n + 1).join('x') + ') Tj');
      /* the line in view points: from the baseline to one size above it, along the stand-in */
      var corners = [[r[0], -size * 0.25], [r[0] + w, -size * 0.25], [r[0] + w, size * 0.9], [r[0], size * 0.9]].map(function (p) {
        var ux = D.o[0] + D.c * p[0] - D.s * p[1], uy = D.o[1] + D.s * p[0] + D.c * p[1];
        return geo.toView(ux, uy);
      });
      rects.push(bboxOf(corners));
    });
    ops.push('ET');
    return { ops: ops.join('\n') + '\n', rects: rects };
  }
  /* a box in the paper colour over the old words (only when "Clean background behind edits" is off) */
  function paperOps(para, geo) {
    var c = rgbOf((para.style || {}).paper, [1, 1, 1]), out = [];
    (para._lines || []).forEach(function (ln) {
      var q = ln.quad.map(function (p) { return geo.toUser(p[0], p[1]); });
      out.push(fmt(q[0][0]) + ' ' + fmt(q[0][1]) + ' m ' + fmt(q[1][0]) + ' ' + fmt(q[1][1]) + ' l ' + fmt(q[2][0]) + ' ' + fmt(q[2][1]) + ' l ' + fmt(q[3][0]) + ' ' + fmt(q[3][1]) + ' l h f');
    });
    return out.length ? 'q ' + c.map(fmt).join(' ') + ' rg\n' + out.join('\n') + '\nQ\n' : '';
  }

  /* The edit spec Edit text's engine gets for a changed paragraph read from a picture: the person's choices over the look
     that was found. spec: the editor's spec (text, spans and the fields the person changed). opts: { look } */
  function editFor(para, spec, opts) {
    opts = opts || {};
    var st = para.style || {}, look = opts.look !== false;
    var e = { page: spec.page != null ? spec.page : para.page, text: String(spec.text == null ? '' : spec.text), method: 'chosen' };
    e.family = spec.family || (look ? familyFor(st, para.script) : 'Arimo');
    e.weight = spec.weight != null ? spec.weight : (look ? (st.weight || 400) : 400);
    e.italic = spec.italic != null ? !!spec.italic : (look ? !!st.italic : false);
    e.color = spec.color || (look && st.color ? st.color : '#000000');
    ['underline', 'strike', 'highlight', 'align', 'lineHeight', 'letterSpacing', 'case', 'list', 'size'].forEach(function (k) { if (spec[k] !== undefined && spec[k] !== null && spec[k] !== '') e[k] = spec[k]; });
    if (spec.highlight === null) e.highlight = null;
    if (look && e.letterSpacing === undefined && st.letterSpacing && Math.abs(st.letterSpacing) > 0.02) e.letterSpacing = st.letterSpacing;
    if (Array.isArray(spec.spans) && spec.spans.length && spec.spans.map(function (s) { return String(s.text); }).join('') === e.text) e.spans = spec.spans.map(function (s) { var o = Object.assign({}, s); delete o.link; return o; });
    return e;
  }

  /* Rebuild one page read from pictures with its changed paragraphs.
     st: { kind, paras }, edits: { paraId: spec }, opts: { geo, fresh:[paraId] (newly changed: their words are erased from
     the picture), clean (default true), look (default true), stripInvisible (default st.kind === 'scan'), first: paraId }
     -> Uint8Array with .report { edits:[rep, ...] } (the first paragraph's report first) */
  async function rebuildScanPage(bytes, pageIndex, st, edits, opts) {
    opts = opts || {};
    var P = L(), geo = opts.geo;
    if (!P || !geo) throw new Error('PDF tools are not ready');
    var doc = await P.PDFDocument.load(bytes.slice(0), { updateMetadata: false });
    var page = doc.getPage(pageIndex), ctx = doc.context;
    var clean = opts.clean !== false, look = opts.look !== false;
    var byId = {};
    st.paras.forEach(function (p) { byId[p.id] = p; });
    var dirty = Object.keys(edits).filter(function (id) { return byId[id]; });
    /* letters the retype cannot draw: nothing changes (the caller says why) */
    if (dirty.some(function (id) { return needsShaping(edits[id] && edits[id].text); })) throw scriptError();
    var content = contentOf(doc, page), lex = lexer();
    var ops = lex(content.bytes);
    var w = walk(doc, page, ops, { stripInvisible: opts.stripInvisible != null ? opts.stripInvisible : st.kind === 'scan' });
    var warnings = [], coverNow = [];
    /* 1. erase the newly changed words from the pictures they sit on */
    var fresh = (opts.fresh || []).filter(function (id) { return byId[id]; });
    if (clean && fresh.length) {
      if (!LE.ocrStyle || !LE.ocrStyle.inpaint) throw new Error('Text styles are not loaded');
      /* each line goes to every picture it lies on (a page saved as strips); a line partly on no picture, or under a masked
         one (the text layer of a compressed scan), keeps the picture and its paragraph is covered in the paper colour */
      var groups = new Map();
      fresh.forEach(function (id) {
        var p = byId[id], per = [];
        var ok = (p._lines || []).every(function (ln) { var ims = imagesForLine(w.images, ln.quad, geo); if (!ims) return false; per.push([ln, ims]); return true; });
        if (!ok || !per.length) {
          var wn = 'This text is not on a picture that can be cleaned, so its old words were covered in the paper colour instead.';
          if (warnings.indexOf(wn) < 0) warnings.push(wn);
          coverNow.push(id);
          return;
        }
        per.forEach(function (x) { x[1].forEach(function (im) { if (!groups.has(im)) groups.set(im, []); groups.get(im).push(x[0]); }); });
      });
      var res = null, xo = null, oldRefs = [], oldForms = [], forms = {}, oldDicts = [];
      for (var entry of groups) {
        var im = entry[0], lines = entry[1];
        var cv = await imageCanvas(doc, im, opts.maxPx);
        var iv = inv(im.ctm), sx = cv.width, sy = cv.height;
        var toPx = function (x, y) { var u = geo.toUser(x, y), p = apply(iv, u[0], u[1]); return [p[0] * sx, (1 - p[1]) * sy]; };
        var quads = [], hs = [];
        lines.forEach(function (ln) {
          var q = ln.quad.map(function (pt) { return toPx(pt[0], pt[1]); });
          quads.push(q);
          hs.push(Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]));
        });
        LE.ocrStyle.inpaint(cv, quads, { lineHeight: median(hs) || undefined });
        var enc = await encodeCanvas(cv);
        cv.width = cv.height = 1;
        var img = enc.png ? await doc.embedPng(enc.bytes) : await doc.embedJpg(enc.bytes);
        if (!res) { res = ownResources(doc, page, oldDicts); xo = subDict(doc, res, 'XObject', oldDicts); }
        if (im.form) {
          /* inside a form: the page gets its own copy of the form, naming the new picture */
          if (!forms[im.form.name]) { forms[im.form.name] = cloneForm(doc, xo, im.form, oldDicts); if (im.form.ref instanceof P.PDFRef) oldForms.push(im.form.ref); }
          forms[im.form.name].xo.set(N(im.name), img.ref);
        } else xo.set(N(im.name), img.ref);
        oldRefs.push(im.ref);
      }
      /* the old form and the old picture leave the file when nothing else draws them */
      var skipKeys = [];
      oldForms.forEach(function (r) { if (!referenced(ctx, r)) ctx.delete(r); });
      /* the page's (or the form's) old Resources and XObject dictionaries, when they were objects of their own: copies
         replaced them, and an orphan left in the file would still name the old picture and keep it */
      for (var pass = 0; pass < 3; pass++) oldDicts.forEach(function (r) { if (ctx.lookup(r) && !referenced(ctx, r)) ctx.delete(r); });
      oldRefs.forEach(function (r) {
        if (!(r instanceof P.PDFRef) || referenced(ctx, r, skipKeys)) return;
        var o = ctx.lookup(r), sm = o && o.dict ? o.dict.get(N('SMask')) : null;
        ctx.delete(r);
        if (sm instanceof P.PDFRef && !referenced(ctx, sm)) ctx.delete(sm);
      });
    }
    /* 2 and 3. the page content without the old layers, then this module's layer */
    var keep = keptBytes(content.bytes, w.cut);
    var depth = qDepth(lex(keep));
    var hexOf = LE.ocr && LE.ocr._internals && LE.ocr._internals.hexOf;
    var addFont = LE.ocr && LE.ocr._internals && LE.ocr._internals.addGlyphlessFont;
    var resF = ownResources(doc, page), fonts = subDict(doc, resF, 'Font');
    var layer = '/' + MARK + ' BMC\nq\n';
    var cleanParas = st.paras.filter(function (p) { return dirty.indexOf(p.id) < 0 && p.source === 'ocr' && (p._lines || []).length; });
    if (cleanParas.length && hexOf && addFont) {
      fonts.set(N(F_OCR), addFont(doc));
      cleanParas.forEach(function (p) { layer += invisibleOps(p, geo, hexOf); });
    }
    var holders = {};
    if (dirty.length) {
      var helv = await doc.embedFont(P.StandardFonts.Helvetica);
      fonts.set(N(F_HOLD), helv.ref);
      dirty.forEach(function (id) {
        var p = byId[id];
        if (!clean || coverNow.indexOf(id) >= 0 || (opts.covered && opts.covered.indexOf(id) >= 0)) layer += paperOps(p, geo);
        var h = holderOps(p, geo, look);
        holders[id] = h.rects;
        layer += h.ops;
      });
    }
    layer += 'Q\nEMC\n';
    var full = concat([te('q\n'), keep, te('\n' + 'Q\n'.repeat(depth) + 'Q\n' + layer)]);
    var oldStreams = content.refs.slice();
    page.node.set(N('Contents'), ctx.register(ctx.flateStream(full)));
    oldStreams.forEach(function (r) { if (!referenced(ctx, r)) { try { ctx.delete(r); } catch (e) { /* ignore */ } } });
    if (content.arrayRef && !referenced(ctx, content.arrayRef)) { try { ctx.delete(content.arrayRef); } catch (e) { /* ignore */ } }
    var mid = await doc.save({ useObjectStreams: false });
    /* 4. retype every changed paragraph in its style; the stand-ins go */
    var order = dirty.slice();
    if (opts.first && order.indexOf(opts.first) > 0) { order.splice(order.indexOf(opts.first), 1); order.unshift(opts.first); }
    var list = order.map(function (id) { var e = editFor(byId[id], Object.assign({ page: pageIndex }, edits[id]), { look: look }); e.page = pageIndex; e.rects = holders[id]; return e; });
    if (!list.length) { mid.report = { edits: [], warnings: warnings, covered: coverNow }; return mid; }
    var out = await LE.pdfEditText.apply(mid, list);
    var reps = (out.report && out.report.edits) || [];
    /* a paragraph the engine could not retype would leave its visible stand-in on the page, its words already erased:
       nothing changes and the reason is shown */
    var failed = order.filter(function (id, i) { var r = reps[i]; return !r || r.method === 'none' || r.error; });
    if (failed.length) {
      var fr = reps[order.indexOf(failed[0])];
      var fe = new Error((fr && fr.error) || 'This paragraph could not be typed again here. Nothing was changed.');
      fe.code = 'retype';
      throw fe;
    }
    reps.forEach(function (r, i) {
      var p = byId[order[i]];
      if (!r || !p) return;
      r.oldText = p.origText != null ? p.origText : p.text;
      if (r.method === 'inplace' || r.method === 'cover' || !r.method) r.method = 'retype';
      r.reason = clean ? 'The old words were taken out of the picture and the text was typed again in the look that was found.' : 'The old words were covered and the text was typed again in the look that was found.';
      if (warnings.length) r.warnings = (r.warnings || []).concat(warnings);
      if (!r.box) r.box = p.rect;
      r.paraId = p.id;
    });
    out.report = Object.assign({}, out.report, { edits: reps, scan: true, covered: coverNow });
    return out;
  }

  LE.pdfEditable = {
    scanParagraphs: scanParagraphs, modernParagraphs: modernParagraphs, modernFrom: modernFrom, classify: classify,
    rebuildScanPage: rebuildScanPage, editFor: editFor, geoOf: geoOf, familyFor: familyFor,
    _internals: { walk: walk, contentOf: contentOf, holderOps: holderOps, invisibleOps: invisibleOps, imageCanvas: imageCanvas, imageUnder: imageUnder, imagesForLine: imagesForLine, mul: mul, inv: inv, MARK: MARK }
  };

  /* =====================================================================
     Studio: the provider, the scan-edit hook, the "Make text editable" section, the page reader
     ===================================================================== */
  var PS = global.PS;
  if (!PS || !PS.S || !PS.editText || PS.editText.__leStub || (PS.editable && !PS.editable.__leStub)) return;
  var S = PS.S, ETP = PS.editText, ETS = ETP.state, M = LE.modules;
  var esc = PS.esc;
  function el(tag, cls, html, attrs) { var n = PS.el(tag, cls, html); Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); }); return n; }
  function say(m, ms) { if (PS.say) PS.say(m, ms); }
  function btn(cls, html, attrs) { var b = el('button', cls, html); b.type = 'button'; Object.keys(attrs || {}).forEach(function (k) { b.setAttribute(k, attrs[k]); }); return b; }
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  var STROKE = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var IC = { read: '<path d="M4 7V5h4M20 7V5h-4M4 17v2h4M20 17v2h-4"/><path d="M8 10h8M8 14h5"/>', check: '<path d="M5 12.5l4.5 4.5L19.5 7"/>', alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>' };
  function ic(n) { return STROKE + (IC[n] || '') + '</svg>'; }

  var saved = lsGet('le-pet-editable') || {};
  var ST = {
    pages: {},                /* docId:page -> { kind:'scan'|'modern'|'mixed', paras, at } (never changed once made) */
    pending: [],              /* a scan edit's state, until the new document it made is asked for */
    modern: {},               /* docId:page -> Promise (the modern reader's paragraphs, while "Use the modern text reader" is on) */
    scope: /^(page|scans|choose)$/.test(saved.scope) ? saved.scope : 'page', range: '',
    look: saved.look !== false, clean: saved.clean !== false, useModern: !!saved.useModern, pictures: !!saved.pictures, convertAll: false,
    busy: false, status: null, ctrl: null, plan: null, planKey: ''
  };
  function save() { lsSet('le-pet-editable', { scope: ST.scope, look: ST.look, clean: ST.clean, useModern: ST.useModern, pictures: ST.pictures }); }
  function key(docId, page) { return docId + ':' + page; }
  function refOf(uid) { return typeof uid === 'string' ? PS.refByUid(uid) : uid && uid.uid ? PS.refByUid(uid.uid) || uid : null; }

  /* A page's paragraphs for a document: its own, or those of the document it was made from (a scan edit made it, or an
     edit on another page). An edit of other kinds on the same page means the page has to be read again. */
  function stateFor(docId, page, guard) {
    var k = key(docId, page);
    if (ST.pages[k]) return ST.pages[k];
    if ((guard || 0) > 400) return null;
    var meta = ETS.meta[docId];
    if (!meta || !meta.parent) return null;
    for (var i = 0; i < ST.pending.length; i++) {
      var pd = ST.pending[i];
      if (pd.parent === meta.parent && pd.page === page && meta.virtual && meta.page === page && meta.spec && meta.spec.paraId === pd.paraId) {
        ST.pending.splice(i, 1);
        ST.pages[k] = pd.state;
        return pd.state;
      }
    }
    /* Replace all: its pages this module rewrote were adopted when it finished (ST.pages); a page the engine changed is
       read again; the other pages are as they were */
    if (meta.findReplace) { if (((meta.report && meta.report.edits) || []).some(function (e) { return e.page === page; })) return null; }
    else if (meta.page === page) return null;
    var ps = stateFor(meta.parent, page, (guard || 0) + 1);
    if (ps) ST.pages[k] = ps;
    return ps;
  }
  function visible(p) { return p && String(p.text || '').trim(); }
  /* the share of the smaller of two boxes ({ x, y, w, h }) the other covers */
  function overlapShare(a, b) {
    if (!a || !b) return 0;
    var w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (w <= 0 || h <= 0) return 0;
    return w * h / Math.max(1e-6, Math.min(a.w * a.h, b.w * b.h));
  }
  /* a page read with the modern reader is read again after an edit there (no download, a moment's work) */
  function wasModern(docId, page) {
    var cur = docId, g = 0;
    while (cur && g++ < 400) {
      var s = ST.pages[key(cur, page)];
      if (s) return s.kind === 'modern' || s.kind === 'mixed';
      var m = ETS.meta[cur];
      cur = m && m.parent;
    }
    return false;
  }

  /* Edit text asks for paragraphs of every page it draws: what was read already, and the modern reader when it is on.
     Nothing is read from a picture here; that waits for the person (Make editable). */
  function provider(docId, page) {
    var st = stateFor(docId, page);
    if (st) return Promise.resolve(st.paras.filter(visible).map(function (p) { return Object.assign({}, p, { page: page }); }));
    if (!ST.useModern && !wasModern(docId, page)) return null;
    var doc = S.docs[docId];
    if (!doc || !doc._pdfjs) return null;
    var k = key(docId, page);
    if (!ST.modern[k]) {
      ST.modern[k] = needReader().then(function () { return modernParagraphs(doc._pdfjs, page); }).then(function (r) { return r.paragraphs; }, function () { return null; });
    }
    return ST.modern[k];
  }

  function needReader() { return M ? M.needAll(['tooffice']) : Promise.resolve(); }
  function needScan() { return M ? M.needAll(['ocr', 'ocrstyle', 'tooffice']) : Promise.resolve(); }

  /* The scan edit (onVirtualApply 'ocr'): rebuild the page with this paragraph changed. */
  async function hook(ref, para, spec) {
    var doc = S.docs[ref.docId];
    if (!doc) return null;
    if (needsShaping(spec && spec.text)) throw scriptError();
    var st = stateFor(ref.docId, ref.pageIndex);
    if (!st) {
      /* a provider other than this one (or a page read before this module): edit it as a one-paragraph state */
      st = { kind: 'scan', paras: [Object.assign({ origText: para.text }, para)] };
      if (!para._lines) throw new Error('This text was read without its position. Make the page editable again, then change it.');
    }
    await needScan();
    if (LE.ocrStyle && LE.ocrStyle.ready) { try { await LE.ocrStyle.ready(); } catch (e) { /* fonts are an extra */ } }
    var prevEdits = st.edits || {};
    var clean = spec.clean != null ? spec.clean : ST.clean;
    var edits = Object.assign({}, prevEdits);
    edits[para.id] = specOf(spec);
    var fresh = prevEdits[para.id] ? [] : [para.id];
    var geo = await geoOf(doc._pdfjs, ref.pageIndex);
    var out = await rebuildScanPage(doc._bytes, ref.pageIndex, st, edits, { geo: geo, fresh: fresh, clean: clean, look: ST.look, first: para.id, covered: st.covered });
    var rep = (out.report.edits || [])[0] || {};
    var next = nextState(st, edits, para.id, spec, rep, (clean ? [] : [para.id]).concat(out.report.covered || []));
    ST.pending = ST.pending.filter(function (x) { return !(x.parent === ref.docId && x.page === ref.pageIndex); });
    ST.pending.push({ parent: ref.docId, page: ref.pageIndex, paraId: para.id, state: next });
    return out;
  }
  /* what an edit keeps of the editor's spec */
  function specOf(spec) {
    var o = {};
    ['text', 'spans', 'family', 'weight', 'italic', 'underline', 'strike', 'highlight', 'color', 'size', 'align', 'lineHeight', 'letterSpacing', 'case', 'list'].forEach(function (k) { if (spec[k] !== undefined) o[k] = spec[k]; });
    if (Array.isArray(o.color)) o.color = '#' + o.color.map(function (v) { var h = Math.round(clamp(v > 1 ? v / 255 : v, 0, 1) * 255).toString(16); return h.length < 2 ? '0' + h : h; }).join('');
    return o;
  }
  function nextState(st, edits, id, spec, rep, coveredIds) {
    var paras = st.paras.map(function (p) {
      if (p.id !== id) return p;
      var np = Object.assign({}, p, { text: String(spec.text == null ? '' : spec.text), origText: p.origText != null ? p.origText : p.text });
      if (Array.isArray(spec.spans) && spec.spans.length) np.spans = spec.spans; else delete np.spans;
      var s2 = Object.assign({}, p.style || {});
      ['family', 'weight', 'italic', 'size', 'underline', 'strike', 'highlight', 'color'].forEach(function (k) { if (spec[k] !== undefined) s2[k] = spec[k]; });
      np.style = s2;
      if (spec.align) np.align = spec.align;
      if (rep && rep.box) np.rect = union(p.rect, rep.box);
      delete np.words;     /* the words are typed now, not read */
      if (!needsShaping(np.text)) { delete np.keepScan; delete np.note; }
      return np;
    });
    var covered = (st.covered || []).slice();
    (coveredIds || []).forEach(function (c) { if (c && covered.indexOf(c) < 0) covered.push(c); });
    return { kind: st.kind, paras: paras, edits: edits, covered: covered, at: Date.now() };
  }

  /* ---------- reading pages ---------- */
  function pagesFor(scope, uid) {
    var refs = S.pages.filter(function (r) { return r.docId && S.docs[r.docId]; });
    if (scope === 'page') { var cur = uid ? refOf(uid) : S.pages[S.current]; return cur && cur.docId ? [cur] : []; }
    if (scope === 'choose') {
      var want = {};
      String(ST.range || '').split(',').forEach(function (part) {
        var m = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(part);
        if (!m) return;
        var a = +m[1], b = m[2] ? +m[2] : a;
        for (var i = Math.min(a, b); i <= Math.max(a, b) && i <= refs.length + 1; i++) want[i] = 1;
      });
      return S.pages.filter(function (r, i) { return want[i + 1] && r.docId; });
    }
    return refs;   /* 'scans': every page, the scans are picked after reading what each page is */
  }
  function langsNow() { return PS.ocr && PS.ocr.langs ? PS.ocr.langs() : ['eng']; }
  function tierNow() { return PS.ocr && PS.ocr.tier ? PS.ocr.tier() : 'balanced'; }

  function setStatus(s) { ST.status = s; ETP.addSection && renderSoon(); }
  var rT = null;
  function renderSoon() { clearTimeout(rT); rT = setTimeout(function () { if (PS.editText && PS.editText.state && ETS.pane && !ETS.pane.hidden && ETS.pane.isConnected) { redrawSection(); } }, 0); }

  /* opts: { scope, uid, convertAll } */
  async function run(opts) {
    opts = opts || {};
    if (ST.busy) return null;
    var scope = opts.scope || ST.scope;
    var refs = pagesFor(scope, opts.uid);
    if (!refs.length) { setStatus({ error: scope === 'choose' ? 'Type the pages to read, for example 1-3, 5.' : 'Open a PDF first.' }); return null; }
    if (refs.some(function (r) { return S.docs[r.docId].encrypted; })) { setStatus({ error: 'This PDF is locked with a password. Remove the lock first (Protect), then edit its text.' }); return null; }
    ST.busy = true; ST.ctrl = new AbortController();
    var ctrl = ST.ctrl, card = PS.progress('Making text editable', true), done = 0, read = 0, paras = 0, modern = 0, skipped = 0, weak = [];
    var cancel = d.querySelector('#ps-progress .ps-prog-cancel');
    var onCancel = function () { ctrl.abort(); };
    if (cancel) cancel.addEventListener('click', onCancel);
    setStatus({ busy: true, text: 'Getting ready' });
    var convertAll = opts.convertAll != null ? opts.convertAll : ST.convertAll;
    var made = [];
    try {
      card.set(0, refs.length, 'Getting ready');
      await needScan();
      /* what each page is, before anything is downloaded */
      var jobs = [], libs = {};
      for (var i = 0; i < refs.length; i++) {
        checkSignal(ctrl.signal);
        var r = refs[i], doc = S.docs[r.docId];
        card.set(i, refs.length, 'Looking at page ' + (S.pages.indexOf(r) + 1));
        if (!libs[r.docId]) { try { libs[r.docId] = await L().PDFDocument.load(doc._bytes.slice(0), { updateMetadata: false }); } catch (e) { libs[r.docId] = null; } }
        var c = await classify(doc._pdfjs, r.pageIndex, libs[r.docId]);
        if (c.scan) jobs.push({ ref: r, kind: 'scan', c: c });
        else if (scope !== 'scans' && (ST.useModern || scope === 'page' || scope === 'choose')) jobs.push({ ref: r, kind: 'modern', c: c });
        else skipped++;
        if (ST.pictures && !c.scan && c.pictures.length) jobs.push({ ref: r, kind: 'pictures', c: c });
      }
      if (!jobs.length) { setStatus({ ok: true, text: 'No scanned pages to read.', none: true }); return ST.status; }
      var needRead = jobs.some(function (j) { return j.kind !== 'modern'; });
      var plan = null;
      if (needRead) {
        plan = await LE.ocr.plan({ langs: langsNow(), tier: tierNow() });
        /* no question available: nothing over 60 MB comes down unasked (docs/DOWNLOADS.md) */
        var allow = PS.ocr && PS.ocr.allowPlan ? await PS.ocr.allowPlan(plan) : { ok: !(plan.notCached > 60e6), bytes: plan.notCached };
        if (!allow.ok) {
          var e1 = new Error(allow.why === 'space' ? 'There is not enough space on this device for the text reader.' : 'Text reading needs a one-time download of ' + ((allow.bytes || 0) / MB).toFixed(1) + ' MB. Press Make editable again when you are ready.');
          e1.code = 'download'; throw e1;
        }
        if (LE.ocrStyle && LE.ocrStyle.ready) { try { await LE.ocrStyle.ready(); } catch (e) { /* fonts are an extra */ } }
      }
      for (var j = 0; j < jobs.length; j++) {
        checkSignal(ctrl.signal);
        var jb = jobs[j], ref = jb.ref, d0 = S.docs[ref.docId], label = 'Page ' + (S.pages.indexOf(ref) + 1);
        var k = key(ref.docId, ref.pageIndex);
        var geo = await geoOf(d0._pdfjs, ref.pageIndex);
        var step = function (t) { card.set(done, jobs.length, label + ' · ' + t); setStatus({ busy: true, text: label + ': ' + t.toLowerCase() }); };
        if (jb.kind === 'modern') {
          step('Reading the paragraphs');
          var mp = await modernParagraphs(d0._pdfjs, ref.pageIndex);
          var prev0 = ST.pages[k];
          var keepOcr = prev0 ? prev0.paras.filter(function (p) { return p.source === 'ocr'; }) : [];
          ST.pages[k] = { kind: keepOcr.length ? 'mixed' : 'modern', paras: mp.paragraphs.concat(keepOcr), edits: prev0 && prev0.edits, covered: prev0 && prev0.covered, at: Date.now() };
          modern += mp.paragraphs.length;
          paras += mp.paragraphs.length;
        } else {
          step('Rendering the page');
          var found = [];
          var onProgress = function (p) {
            if (p && (p.stage === 'download' || p.stage === 'engine' || p.stage === 'language') && p.total) step('Getting the text reader ready (first time only) · ' + ((p.loaded || 0) / MB).toFixed(1) + ' of ' + (p.total / MB).toFixed(1) + ' MB');
            else if (p && (p.stage === 'start' || p.stage === 'page')) step('Reading the words');
          };
          if (jb.kind === 'scan') {
            step('Reading the words');
            var model = await LE.ocr.pageModel(d0._pdfjs, { page: ref.pageIndex, langs: plan.langs, tier: plan.tier, signal: ctrl.signal, styles: ST.look, confirmed: true, onProgress: onProgress });
            try {
              step('Matching the look');
              step('Grouping paragraphs');
              found = scanParagraphs(model, { geo: geo, idPrefix: 'ocr-' + ref.pageIndex });
              if (model.confidence < 50 || found.length === 0) weak.push(S.pages.indexOf(ref) + 1);
            } finally { if (model.release) model.release(); }
          } else {
            /* pictures inside an ordinary page: each read on its own */
            for (var pi = 0; pi < jb.c.pictures.length; pi++) {
              checkSignal(ctrl.signal);
              step('Reading the text in picture ' + (pi + 1));
              var box = jb.c.pictures[pi];
              var crop = await renderRegion(geo.page, box, plan.tier === 'medium' ? 200 : 200);
              try {
                var mm = await LE.ocr.pageModel({ canvas: crop, width: box.w, height: box.h }, { langs: plan.langs, tier: plan.tier, signal: ctrl.signal, styles: ST.look, confirmed: true, onProgress: onProgress });
                found = found.concat(scanParagraphs(mm, { geo: geo, view: true, offset: { x: box.x, y: box.y }, idPrefix: 'pic-' + ref.pageIndex + '-' + pi }));
                if (mm.release) mm.release();
              } finally { crop.width = crop.height = 1; }
            }
          }
          var prev = ST.pages[k];
          var keep = prev ? prev.paras.filter(function (p) { return jb.kind === 'pictures' ? p.source === 'modern' : false; }) : [];
          var fresh = found.map(function (p) { return Object.assign(p, { page: ref.pageIndex, origText: p.text }); });
          /* a page changed here before: its retyped paragraphs stay as they are (their old words are already erased from
             the picture, and the next rebuild writes them again from these edits); what the new read found over them goes */
          var was = stateFor(ref.docId, ref.pageIndex), edited = [], carry = null;
          if (was && was.edits && Object.keys(was.edits).length) {
            edited = was.paras.filter(function (p) { return was.edits[p.id]; });
            var taken = {};
            edited.forEach(function (p) { taken[p.id] = 1; });
            fresh = fresh.filter(function (p) { return !edited.some(function (e) { return overlapShare(p.rect, e.rect) > 0.4; }); });
            fresh.forEach(function (p) { var id = p.id, n = 1; while (taken[id]) id = p.id + '-' + (++n); p.id = id; taken[id] = 1; });
            carry = { edits: was.edits, covered: (was.covered || []).slice() };
          }
          ST.pages[k] = { kind: jb.kind === 'scan' ? 'scan' : 'mixed', paras: keep.concat(edited, fresh), edits: carry ? carry.edits : null, covered: carry ? carry.covered : [], at: Date.now() };
          read++;
          paras += found.length;
        }
        made.push(ref);
        ETP.refreshVirtual(ref.docId, ref.pageIndex);
        done++;
        card.set(done, jobs.length, label + ' ready');
      }
      if (convertAll) {
        card.set(done, jobs.length, 'Typing every paragraph again');
        await convertPages(made.filter(function (r) { var s = ST.pages[key(r.docId, r.pageIndex)]; return s && s.paras.some(function (p) { return p.source === 'ocr'; }); }));
      }
      if (!ETP.isOn()) ETP.start(false);
      var pagesDone = made.filter(function (r, i) { return made.indexOf(r) === i; }).length;
      var t = paras ? plural(paras, 'paragraph') + ' ready to change on ' + plural(pagesDone, 'page') + '. ' + (PS.isPhone() ? 'Tap' : 'Click') + ' one to change it.' : 'No text was found on ' + (made.length === 1 ? 'this page' : 'these pages') + '.';
      setStatus({ ok: true, text: t, weak: weak, read: read, modern: modern, skipped: skipped, converted: convertAll });
      say(t, 5000);
      return ST.status;
    } catch (e) {
      if (isAbort(e)) {
        /* pages read before the stop stay ready to change (reading never changes the document) */
        var nRead = made.filter(function (r, i) { return made.indexOf(r) === i; }).length;
        var ts = 'Stopped. The document is unchanged.' + (nRead ? ' ' + plural(nRead, 'page') + ' read before the stop ' + (nRead === 1 ? 'is' : 'are') + ' ready to change.' : '');
        setStatus({ stopped: true, text: ts, read: read });
        say(ts);
      }
      else setStatus({ error: e && e.message ? e.message : 'The page could not be read.' });
      return ST.status;
    } finally {
      if (cancel) cancel.removeEventListener('click', onCancel);
      card.end();
      ST.busy = false; ST.ctrl = null;
      if (LE.ocr && LE.ocr.unload) { try { LE.ocr.unload(); } catch (e) { /* ignore */ } }
      PS.refreshOverlays();
      renderSoon();
    }
  }
  function plural(n, a) { return n + ' ' + a + (n === 1 ? '' : 's'); }
  /* a part of a page (view points) rendered at dpi */
  async function renderRegion(page, box, dpi) {
    var s = (dpi || 200) / 72;
    s = Math.min(s, Math.sqrt(16e6 / Math.max(1, box.w * box.h * s * s)) * s);
    var vp = page.getViewport({ scale: s });
    var c = d.createElement('canvas');
    c.width = Math.max(1, Math.round(box.w * s)); c.height = Math.max(1, Math.round(box.h * s));
    var cx = c.getContext('2d', { willReadFrequently: true });
    cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: cx, viewport: vp, transform: [1, 0, 0, 1, -box.x * s, -box.y * s] }).promise;
    return c;
  }

  /* "Convert all now": every paragraph read from a picture on these pages is typed again, in one undo step. */
  async function convertPages(refs) {
    var byDoc = {};
    refs.forEach(function (r) { (byDoc[r.docId] = byDoc[r.docId] || []).push(r.pageIndex); });
    var pairs = [];
    for (var docId in byDoc) {
      var doc = S.docs[docId], bytes = doc._bytes, pages = byDoc[docId].filter(function (p, i, a) { return a.indexOf(p) === i; }), states = {};
      for (var i = 0; i < pages.length; i++) {
        var pg = pages[i], st = ST.pages[key(docId, pg)];
        var edits = Object.assign({}, st.edits || {}), fresh = [];
        st.paras.forEach(function (p) {
          /* letters the retype cannot draw keep their scanned look */
          if (p.source !== 'ocr' || edits[p.id] || needsShaping(p.text)) return;
          var s0 = p.style || {};
          edits[p.id] = { text: p.text, spans: p.spans, underline: s0.underline || undefined, strike: s0.strike || undefined, highlight: s0.highlight || undefined };
          fresh.push(p.id);
        });
        if (!fresh.length) continue;
        var geo = await geoOf(doc._pdfjs, pg);
        bytes = await rebuildScanPage(bytes, pg, st, edits, { geo: geo, fresh: fresh, clean: ST.clean, look: ST.look, covered: st.covered });
        var next = st;
        fresh.forEach(function (id) { next = nextState(next, edits, id, edits[id], null, (ST.clean ? [] : [id]).concat(bytes.report && bytes.report.covered || [])); });
        states[pg] = next;
      }
      if (bytes === doc._bytes) continue;
      var nd = await LE.pdf.open(bytes, { name: doc.name });
      Object.keys(states).forEach(function (pg) { ST.pages[key(nd.id, +pg)] = states[pg]; });
      ETS.meta[nd.id] = { parent: doc.id, spec: { kind: 'ocr-convert', page: pages[0], pages: pages }, report: { method: 'retype', oldText: '', newText: '', warnings: ['Fonts may be substituted: every paragraph was typed again in the closest matching font.'], box: null }, label: 'Convert all to editable text', page: pages[0], at: Date.now(), virtual: true, convertAll: true };
      pairs.push([doc.id, nd]);
    }
    if (!pairs.length) return;
    swapDocs(pairs, 'Convert all to editable text');
  }
  /* ---------- Replace all on pages read from pictures ----------
     Their searchable text is this module's invisible layer, which the engine would only cover. The replacement is made in
     the paragraphs instead (runs kept when no match crosses two), and each page is rebuilt like an edit: its words are
     erased from the picture and typed again, and the new document gets the changed paragraphs (adopt). */
  function spanStyle(s) {
    var o = {};
    if (!s) return o;
    if (s.weight != null) o.weight = +s.weight >= 600 ? 700 : 400;
    ['italic', 'underline', 'strike'].forEach(function (k) { if (s[k] != null) o[k] = !!s[k]; });
    if (s.color) o.color = specOf({ color: s.color }).color;
    if (s.highlight) o.highlight = specOf({ color: s.highlight }).color;
    return o;
  }
  function replaceIn(para, query, repl, fo) {
    var X = LE.pdfEditText._internal, ro = { caseSensitive: !!fo.caseSensitive, wholeWord: !!fo.wholeWord };
    var text = String(para.text || ''), n = 0;
    var out = text.replace(X.findRe(query, ro), function () { n++; return repl; });
    if (!n) return null;
    var style = fo.style ? spanStyle(fo.style) : null;
    var spans = Array.isArray(para.spans) && para.spans.length && para.spans.map(function (s) { return String(s.text); }).join('') === text ? para.spans : (style ? [{ text: text }] : null);
    var ns = null;
    if (spans) {
      var m = 0;
      ns = [];
      spans.forEach(function (s) {
        var t = String(s.text), base = Object.assign({}, s), re = X.findRe(query, ro), last = 0, mm;
        delete base.text;
        while ((mm = re.exec(t))) {
          if (!mm[0].length) { re.lastIndex++; continue; }
          if (mm.index > last) ns.push(Object.assign({}, base, { text: t.slice(last, mm.index) }));
          if (repl) ns.push(Object.assign({}, base, style || {}, { text: repl }));
          last = mm.index + mm[0].length; m++;
        }
        if (last < t.length) ns.push(Object.assign({}, base, { text: t.slice(last) }));
      });
      ns = ns.filter(function (s) { return s.text; });
      /* a match across two runs: the runs go, the text stays right */
      if (m !== n || ns.map(function (s) { return s.text; }).join('') !== out) ns = null;
      else ns = mergeSpans(ns);
    }
    return { text: out, spans: ns, n: n };
  }
  async function replaceHook(doc, query, repl, fo) {
    var X = LE.pdfEditText && LE.pdfEditText._internal;
    if (!doc || !X || !X.findRe || !String(query || '').trim()) return null;
    var n = doc.pages ? doc.pages.length : 0, want = fo.pages || Array.from({ length: n }, function (v, i) { return i; });
    var pages = [], bytes = doc._bytes, count = 0, edits = [], warnings = [], states = {};
    for (var i = 0; i < want.length; i++) {
      var pg = want[i], st = stateFor(doc.id, pg);
      if (!st || !st.paras.some(function (p) { return p.source === 'ocr'; })) continue;
      /* a page that is all picture: the engine stays off it; a page that also has its own text: the engine does that text */
      if (st.kind === 'scan') pages.push(pg);
      var ed = Object.assign({}, st.edits || {}), fresh = [], changed = [];
      st.paras.forEach(function (p) {
        if (p.source !== 'ocr') return;
        var r = replaceIn(p, query, String(repl == null ? '' : repl), fo);
        if (!r) return;
        if (needsShaping(r.text)) { if (warnings.indexOf(ERR_SCRIPT) < 0) warnings.push(ERR_SCRIPT.replace(' The page is unchanged.', ' Those matches were left as they are.')); return; }
        var e0 = Object.assign({}, ed[p.id] || {}, { text: r.text });
        if (r.spans) e0.spans = r.spans; else delete e0.spans;
        if (!ed[p.id]) fresh.push(p.id);
        ed[p.id] = e0;
        changed.push({ id: p.id, old: p.text, text: r.text, n: r.n });
        count += r.n;
      });
      if (!changed.length) continue;
      if (st.kind !== 'scan' && X.findRe(query, { caseSensitive: !!fo.caseSensitive, wholeWord: !!fo.wholeWord }).test(String(repl || ''))) pages.push(pg);
      await needScan();
      if (LE.ocrStyle && LE.ocrStyle.ready) { try { await LE.ocrStyle.ready(); } catch (e) { /* fonts are an extra */ } }
      var geo = await geoOf(doc._pdfjs, pg);
      bytes = await rebuildScanPage(bytes, pg, st, ed, { geo: geo, fresh: fresh, clean: ST.clean, look: ST.look, covered: st.covered });
      var reps = {};
      (bytes.report.edits || []).forEach(function (r) { if (r && r.paraId) reps[r.paraId] = r; });
      (bytes.report.warnings || []).forEach(function (w) { if (warnings.indexOf(w) < 0) warnings.push(w); });
      var next = st;
      changed.forEach(function (c) {
        next = nextState(next, ed, c.id, ed[c.id], reps[c.id], (ST.clean ? [] : [c.id]).concat(bytes.report.covered || []));
        edits.push({ page: pg, method: 'retype', box: (reps[c.id] && reps[c.id].box) || null, oldText: c.old, newText: c.text, n: c.n });
        (reps[c.id] && reps[c.id].warnings || []).forEach(function (w) { if (warnings.indexOf(w) < 0) warnings.push(w); });
      });
      states[pg] = next;
    }
    if (!count && !pages.length) return null;
    return { bytes: count ? bytes : null, count: count, pages: pages, edits: edits, warnings: warnings,
      adopt: function (ndId) { Object.keys(states).forEach(function (p) { ST.pages[key(ndId, +p)] = states[p]; }); } };
  }

  /* Replace a source document by its edited copy (as Edit text does); Undo brings the old one back. */
  function swapDocs(pairs, label) {
    pairs.forEach(function (pr) {
      var oldId = pr[0], doc = pr[1];
      S.docs[doc.id] = doc;
      S.docNames[doc.id] = S.docNames[oldId] || doc.name;
      if (S.formValues && S.formValues[oldId]) S.formValues[doc.id] = JSON.parse(JSON.stringify(S.formValues[oldId]));
      if (S.fields && S.fields.some(function (f) { return f.docId === oldId; })) S.fields = S.fields.concat(S.fields.filter(function (f) { return f.docId === oldId; }).map(function (f) { return Object.assign({}, f, { docId: doc.id, key: doc.id + '|' + f.name }); }));
    });
    PS.commitPages(function () { S.pages.forEach(function (r) { pairs.forEach(function (pr) { if (r.docId === pr[0]) r.docId = pr[1].id; }); }); }, label);
    if (PS.find && PS.find.reset) PS.find.reset();
  }

  /* One page, from the "no text here" offer, Scan & read text's "Edit this text", or a test. */
  function makePage(uid) {
    var ref = refOf(uid) || S.pages[S.current];
    if (!ref || !ref.docId) { say('Open a PDF first, then make its pages editable.'); return Promise.resolve(null); }
    ST.scope = 'page';
    if (ETP.openJob) ETP.openJob('editable');
    if (!ETP.isOn()) ETP.start(false);
    return run({ scope: 'page', uid: ref.uid });
  }

  /* ---------- the panel section ---------- */
  /* pickUi: the language list's open state and search, kept across this section's redraws. awake: the person reached
     the section; only then is the plan worked out (it loads the standard reader's table). */
  var sectionNode = null, pickers = null, pickUi = { picker: false, query: '' }, awake = false;
  function wakeSection() { if (awake) return; awake = true; refreshPlan(); }
  function planKey() { return langsNow().join('+') + '|' + tierNow(); }
  function refreshPlan() {
    if (!awake || !LE.ocr || !LE.ocr.plan) return;
    var k = planKey();
    if (ST.planKey === k && ST.plan) return;
    ST.planKey = k;
    LE.ocr.plan({ langs: langsNow(), tier: tierNow() }).then(function (p) { if (ST.planKey !== k) return; ST.plan = p; renderSoon(); }, function () {});
  }
  function toggle(label, hint, on, onChange, attr) {
    var w = el('label', 'ps-toggle ped-toggle', null, { 'data-ped-t': attr, 'data-le-help': 'edittext-editable-' + attr, 'data-le-help-at': 'none' });
    var i = d.createElement('input'); i.type = 'checkbox'; i.setAttribute('role', 'switch'); i.checked = !!on;
    i.setAttribute('data-ped', attr);
    w.appendChild(i);
    w.appendChild(el('span', 'ps-toggle-ui'));
    w.appendChild(el('span', 'ps-toggle-text', esc(label) + (hint ? '<small>' + esc(hint) + '</small>' : '')));
    i.addEventListener('change', function () { onChange(i.checked); });
    return w;
  }
  function section() {
    var s = el('section', 'ps-sec ped');
    s.setAttribute('data-pet-job', 'editable');
    s.setAttribute('data-le-help', 'edittext-editable');
    s.appendChild(el('h3', 'ps-sec-title', 'Make text editable'));
    s.appendChild(el('p', 'ps-note ped-lead', 'Reads the words on scanned pages on this device, with their look, so you can change them like normal text. The PDF stays as it is until you change a paragraph.'));
    /* pages */
    var pg = el('div', 'ped-field');
    pg.appendChild(el('p', 'ps-label', 'Pages', { id: 'ped-pages-l' }));
    var seg = el('div', 'seg ps-seg ped-seg');
    seg.setAttribute('role', 'group'); seg.setAttribute('aria-labelledby', 'ped-pages-l');
    [['page', 'This page'], ['scans', 'All scanned pages'], ['choose', 'Choose pages']].forEach(function (o) {
      var b = btn('', esc(o[1]), { 'data-ped-scope': o[0], 'aria-pressed': String(ST.scope === o[0]) });
      b.addEventListener('click', function () { ST.scope = o[0]; save(); redrawSection(); });
      seg.appendChild(b);
    });
    pg.appendChild(seg);
    if (ST.scope === 'choose') {
      var rng = d.createElement('input');
      rng.className = 'input ped-range'; rng.type = 'text'; rng.inputMode = 'numeric'; rng.autocomplete = 'off'; rng.placeholder = '1-3, 5';
      rng.setAttribute('aria-label', 'Page numbers, for example 1-3, 5'); rng.setAttribute('data-ped', 'range');
      rng.value = ST.range;
      rng.addEventListener('input', function () { ST.range = rng.value; });
      pg.appendChild(rng);
    }
    s.appendChild(pg);
    /* language and quality: the Scan & read text choices */
    var host = el('div', 'ped-read');
    if (PS.ocr && PS.ocr.mountPickers) {
      pickers = PS.ocr.mountPickers(host, function () { refreshPlan(); }, { pfx: 'pet-ocr', ui: pickUi, deferReader: true });
      refreshPlan();
    } else {
      /* the Scan module (small, and warmed when a PDF opens anyway) draws the pickers; the standard reader's table and
         the plan wait until the person reaches this section */
      host.appendChild(el('p', 'ps-note', 'The language and the reading options appear once the text reader is ready.'));
      if (M) M.need('ocr').then(function () { renderSoon(); }, function () {});
    }
    s.appendChild(host);
    /* options */
    var opts = el('div', 'ped-opts');
    opts.appendChild(toggle('Match the look', 'Font, size, weight, slant and colour as found on the page.', ST.look, function (v) { ST.look = v; save(); }, 'look'));
    opts.appendChild(toggle('Clean background behind edits', 'The old words are taken out of the picture, not covered.', ST.clean, function (v) { ST.clean = v; save(); }, 'clean'));
    opts.appendChild(toggle('Use the modern text reader', 'For pages that already have text: columns, lists and table cells become their own paragraphs.', ST.useModern, function (v) { ST.useModern = v; ST.modern = {}; save(); ETP.refreshVirtual(); redrawSection(); }, 'modern'));
    opts.appendChild(toggle('Also read text inside pictures', 'Logos, screenshots and photos of text on ordinary pages.', ST.pictures, function (v) { ST.pictures = v; save(); }, 'pictures'));
    opts.appendChild(toggle('Convert all now', 'Types every paragraph again at once, in one undo step. Fonts may be substituted.', ST.convertAll, function (v) { ST.convertAll = v; redrawSection(); }, 'convert'));
    s.appendChild(opts);
    if (ST.convertAll) s.appendChild(el('p', 'ps-note ps-warn ped-warn', ic('alert') + '<span>Every paragraph is typed again in the closest matching font. Some fonts may be substituted.</span>'));
    var go = btn('btn btn-primary btn-block ped-go', ic('read') + '<span>' + (ST.busy ? 'Reading…' : 'Make editable') + '</span>', { 'data-ped': 'go' });
    go.disabled = ST.busy || !S.pages.length;
    go.addEventListener('click', function () { run({}); });
    s.appendChild(go);
    var P = ST.plan;
    if (P && P.notCached && !ST.status) s.appendChild(el('p', 'ps-note ped-first', 'The first time, the text reader is downloaded once (about ' + Math.max(1, Math.round(P.notCached / MB)) + ' MB) and kept on this device.'));
    var stt = ST.status;
    if (stt) {
      var cls = stt.error ? 'ps-bad' : stt.ok ? 'ped-ok' : '';
      var p = el('p', 'ps-note ped-status ' + cls, (stt.ok ? ic('check') : '') + '<span>' + esc(stt.error || stt.text || '') + '</span>', { 'aria-live': 'polite', 'data-ped': 'status' });
      if (stt.error) p.setAttribute('role', 'alert');
      s.appendChild(p);
      if (stt.weak && stt.weak.length) {
        var wl = stt.weak.length === 1 ? 'page ' + stt.weak[0] : 'pages ' + stt.weak.slice(0, -1).join(', ') + ' and ' + stt.weak[stt.weak.length - 1];
        s.appendChild(el('p', 'ps-note ped-weak', esc('Couldn’t read ' + wl + ' well. Try Most accurate or another language above.')));
      }
    }
    s.appendChild(el('p', 'ps-note ped-private', 'Read on this device. Nothing is uploaded.'));
    s.addEventListener('focusin', wakeSection);
    s.addEventListener('pointerenter', wakeSection);
    sectionNode = s;
    return s;
  }
  function redrawSection() {
    var old = sectionNode;
    if (!old || !old.parentNode) return;
    /* the focus goes back to the same control: one of this section's, a language, the search box or a quality choice */
    var a = d.activeElement, sel = null;
    if (a && old.contains(a)) {
      var attr = ['data-ped', 'data-ped-scope', 'data-lang', 'data-por-tier', 'data-por'].filter(function (x) { return a.hasAttribute(x); })[0];
      sel = a.id ? '#' + a.id : attr ? '[' + attr + '="' + a.getAttribute(attr) + '"]' : null;
    }
    pickers = null;
    var n = section();
    old.parentNode.replaceChild(n, old);
    if (sel) { var k = n.querySelector(sel); if (k && !k.disabled) { try { k.focus({ preventScroll: true }); } catch (e) { /* ignore */ } } }
  }

  /* ---------- wiring ---------- */
  ETP.registerProvider(provider);
  ETP.onVirtualApply('ocr', hook);
  if (ETP.onReplace) ETP.onReplace(replaceHook);
  ETP.addSection({ order: 1.5, job: 'editable', render: function () { pickers = null; return section(); } });
  /* the modern reader's paragraphs go through Edit text's own engine (no hook): their lines are the rects */

  PS.editable = { makePage: makePage, run: run, state: ST, provider: provider, hook: hook, stateFor: stateFor, replace: replaceHook,
    /* "Convert all now" on pages already read (uids or refs) */
    convert: function (uids) { return convertPages((uids || []).map(refOf).filter(function (r) { return r && ST.pages[key(r.docId, r.pageIndex)]; })); } };
})(window);

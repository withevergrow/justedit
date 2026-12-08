/* JustEdit PDF Studio: the Legal pack engine (docs/research/ICP-AND-ROADMAP-2026-11.md, item 18, ICP 7).
   LE.pdfLegal holds byte-level functions that any page or test can call; the studio panels are in le-pdf-legal-studio.js.
   - bates(files, opts): Bates numbers on one or many PDFs (per-file or continuous), with an index (CSV, Excel-ready).
   - exhibits(plan): exhibit stamps, slip-sheets, and a bundle with an index (table of contents) and bookmarks.
   - redaction log: CSV and a PDF table, built from the entries le-pdf-legal-hooks.js records when redactions are applied.
   - pdfa.check(bytes) / pdfa.fix(bytes): a best-effort PDF/A-2b check and in-browser repairs (XMP, sRGB output
     intent, actions, annotation flags, fonts by re-rendering the pages that use fonts that are not embedded).
   Everything runs on this device. pdf.js is always opened with isEvalSupported: false (CVE-2024-4367). */
(function (global) {
  'use strict';

  var LE = global.LE = global.LE || {};
  var VERSION = 1;

  /* ---------- small helpers ---------- */
  function PL() { return global.PDFLib; }
  function N(n) { return PL().PDFName.of(n); }
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function str(v) { return v == null ? '' : String(v); }
  function u8(b) { return b instanceof Uint8Array ? b : new Uint8Array(b); }
  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }
  function baseName(n) { return str(n || 'document').replace(/\.[^.\\/]+$/, ''); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function isoDate(dt) { dt = dt || new Date(); return dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate()); }
  function ready() { return LE.pdf && LE.pdf.ready ? LE.pdf.ready() : Promise.reject(new Error('The PDF engine is not loaded')); }
  function toBytes(input) {
    if (input == null) return Promise.reject(new Error('No file'));
    if (input instanceof Uint8Array) return Promise.resolve(input);
    if (input instanceof ArrayBuffer) return Promise.resolve(new Uint8Array(input));
    if (ArrayBuffer.isView(input)) return Promise.resolve(new Uint8Array(input.buffer, input.byteOffset, input.byteLength));
    if (typeof Blob !== 'undefined' && input instanceof Blob) return input.arrayBuffer().then(function (b) { return new Uint8Array(b); });
    if (input && input._bytes) return Promise.resolve(input._bytes);
    return Promise.reject(new Error('Expected a PDF file or bytes'));
  }
  function withReport(bytes, report) {
    var out = u8(bytes);
    try { Object.defineProperty(out, 'report', { value: report, enumerable: false, configurable: true, writable: true }); } catch (e) { out.report = report; }
    return out;
  }
  function lockedError(name) {
    var e = new Error((name ? name + ' is' : 'This PDF is') + ' locked with a password. Unlock it first (Bulk, then Password-protect or unlock).');
    e.code = 'password';
    return e;
  }
  async function loadPL(bytes, name, opts) {
    await ready();
    try { return await PL().PDFDocument.load(u8(bytes).slice(0), Object.assign({ updateMetadata: false }, opts || {})); }
    catch (e) {
      if (/encrypt/i.test(str(e && e.message))) throw lockedError(name);
      throw new Error((name ? name + ' could' : 'This file could') + ' not be read as a PDF.');
    }
  }
  /* pdf.js, always with isEvalSupported: false (CVE-2024-4367). */
  async function pdfjsOpen(bytes) {
    await ready();
    return global.pdfjsLib.getDocument({ data: u8(bytes).slice(0), isEvalSupported: false, enableXfa: false }).promise;
  }
  function hexRgb(hex, fallback) {
    var m = /^#?([0-9a-f]{6})$/i.exec(str(hex)) || /^#?([0-9a-f]{6})$/i.exec(fallback || '#000000');
    var n = parseInt(m[1], 16);
    return PL().rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  }
  function luminance(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(str(hex)); if (!m) return 1;
    var n = parseInt(m[1], 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }

  /* Fonts: library fonts are embedded and subset (LE.pdf.embedFont); "Helvetica", "Times" and "Courier" are the
     built-in PDF fonts, which are not embedded (a PDF/A blocker), so the panels steer people to embedded ones. */
  var FONTS = [
    { id: 'Inter', label: 'Inter (sans, embedded)' },
    { id: 'IBM Plex Mono', label: 'IBM Plex Mono (mono, embedded)' },
    { id: 'Source Serif 4', label: 'Source Serif (serif, embedded)' },
    { id: 'Roboto', label: 'Roboto (sans, embedded)' },
    { id: 'Helvetica', label: 'Helvetica (built-in, not embedded)' },
    { id: 'Courier', label: 'Courier (built-in, not embedded)' },
    { id: 'Times', label: 'Times (built-in, not embedded)' }
  ];
  async function font(doc, family, bold, report) {
    var weight = bold ? 700 : 400;
    if (LE.pdf && LE.pdf.embedFont) return LE.pdf.embedFont(doc, family || 'Inter', weight, false, report || { warnings: [] });
    return doc.embedFont(PL().StandardFonts[bold ? 'HelveticaBold' : 'Helvetica']);
  }
  /* Text that the font cannot encode (a built-in font and a non-Latin letter) is replaced, never dropped silently. */
  function safeText(f, text) {
    text = str(text);
    try { f.encodeText(text); return text; } catch (e) { return text.replace(/[^\x20-\x7e -ÿ]/g, '?'); }
  }
  function widthOf(f, text, size, spacing) {
    var w = 0;
    try { w = f.widthOfTextAtSize(text, size); } catch (e) { w = text.length * size * 0.55; }
    return w + (spacing && text.length > 1 ? spacing * (text.length - 1) : 0);
  }
  function ascentOf(f, size) { try { return f.heightAtSize(size, { descender: false }); } catch (e) { return size * 0.72; } }
  function wrap(f, text, size, max) {
    var out = [];
    str(text).replace(/\r\n?/g, '\n').split('\n').forEach(function (para) {
      var words = para.split(/\s+/).filter(Boolean), line = '';
      if (!words.length) { out.push(''); return; }
      words.forEach(function (w) {
        var t = line ? line + ' ' + w : w;
        if (widthOf(f, t, size) <= max || !line) {
          if (!line && widthOf(f, w, size) > max) {   /* one long word: break it */
            var part = '';
            for (var i = 0; i < w.length; i++) { if (widthOf(f, part + w[i], size) > max && part) { out.push(part); part = ''; } part += w[i]; }
            line = part;
          } else line = t;
        } else { out.push(line); line = w; }
      });
      if (line) out.push(line);
    });
    return out;
  }

  /* ---------- page geometry: visual coordinates (top-left origin, as the page is shown) to PDF space ---------- */
  function geomOf(page) {
    var box = page.getCropBox();
    var rot = ((Math.round(num(page.getRotation().angle, 0) / 90) * 90) % 360 + 360) % 360;
    var w = box.width, h = box.height, x0 = box.x, y0 = box.y;
    return {
      w: rot % 180 ? h : w, h: rot % 180 ? w : h, rot: rot,
      pt: function (vx, vy) {
        if (rot === 90) return { x: x0 + vy, y: y0 + vx };
        if (rot === 180) return { x: x0 + w - vx, y: y0 + vy };
        if (rot === 270) return { x: x0 + w - vy, y: y0 + h - vx };
        return { x: x0 + vx, y: y0 + h - vy };
      }
    };
  }
  function text(page, g, f, t, vx, baseline, size, color, spacing) {
    var p = g.pt(vx, baseline);
    var o = { x: p.x, y: p.y, size: size, font: f, color: color, rotate: PL().degrees(g.rot) };
    if (spacing) page.pushOperators(PL().setCharacterSpacing(spacing));
    try { page.drawText(safeText(f, t), o); }
    finally { if (spacing) page.pushOperators(PL().setCharacterSpacing(0)); }
  }
  function rect(page, g, vx, vy, w, h, opts) {
    var p = g.pt(vx, vy + h);
    page.drawRectangle(Object.assign({ x: p.x, y: p.y, width: w, height: h, rotate: PL().degrees(g.rot) }, opts));
  }
  function roundRect(page, g, vx, vy, w, h, r, opts) {
    r = Math.min(r, w / 2, h / 2);
    var k = 0.5523 * r;
    var d = 'M ' + r + ' 0 L ' + (w - r) + ' 0 C ' + (w - r + k) + ' 0 ' + w + ' ' + (r - k) + ' ' + w + ' ' + r + ' L ' + w + ' ' + (h - r) +
      ' C ' + w + ' ' + (h - r + k) + ' ' + (w - r + k) + ' ' + h + ' ' + (w - r) + ' ' + h + ' L ' + r + ' ' + h + ' C ' + (r - k) + ' ' + h + ' 0 ' + (h - r + k) + ' 0 ' + (h - r) +
      ' L 0 ' + r + ' C 0 ' + (r - k) + ' ' + (r - k) + ' 0 ' + r + ' 0 Z';
    var p = g.pt(vx, vy);
    page.drawSvgPath(d, Object.assign({ x: p.x, y: p.y, rotate: PL().degrees(g.rot) }, opts));
  }
  var POSITIONS = ['tl', 'tc', 'tr', 'bl', 'bc', 'br', 'custom'];
  /* Where a block of w x h (visual points) goes: one of six positions with margins, or custom (centre at x%, y%). */
  function place(g, pos, w, h, mx, my, cx, cy) {
    if (pos === 'custom') {
      var x = num(cx, 50) / 100 * g.w - w / 2, y = num(cy, 95) / 100 * g.h - h / 2;
      return { x: clamp(x, 0, Math.max(0, g.w - w)), y: clamp(y, 0, Math.max(0, g.h - h)) };
    }
    pos = POSITIONS.indexOf(pos) >= 0 ? pos : 'br';
    var col = pos.charAt(1), row = pos.charAt(0);
    return { x: col === 'l' ? mx : col === 'c' ? (g.w - w) / 2 : g.w - mx - w, y: row === 't' ? my : g.h - my - h };
  }

  /* ---------- CSV (Excel-ready: UTF-8 with a byte-order mark, CRLF; formula-looking cells are quoted with ') ---------- */
  function csvCell(v) {
    v = str(v);
    if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;
    return /[",\r\n]/.test(v) || v !== v.trim() ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  function toCsv(rows) { return '﻿' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n'; }

  /* =====================================================================
     Bates numbering
     ===================================================================== */
  function batesOpts(o) {
    o = o || {};
    return {
      prefix: str(o.prefix).slice(0, 40), suffix: str(o.suffix).slice(0, 40),
      start: Math.max(0, Math.floor(num(o.start, 1))), digits: clamp(Math.floor(num(o.digits, 6)), 1, 12),
      position: POSITIONS.indexOf(o.position) >= 0 ? o.position : 'br', x: clamp(num(o.x, 50), 0, 100), y: clamp(num(o.y, 96), 0, 100),
      font: str(o.font || 'Inter'), bold: o.bold !== false, size: clamp(num(o.size, 10), 5, 36), color: /^#[0-9a-f]{6}$/i.test(o.color || '') ? o.color : '#111111',
      marginX: clamp(num(o.marginX != null ? o.marginX : o.margin, 28), 0, 200), marginY: clamp(num(o.marginY != null ? o.marginY : o.margin, 20), 0, 200),
      box: o.box !== false, boxColor: /^#[0-9a-f]{6}$/i.test(o.boxColor || '') ? o.boxColor : '#ffffff', boxPad: clamp(num(o.boxPad, 3), 0, 12),
      continuous: o.continuous !== false
    };
  }
  function batesLabel(n, o) {
    o = batesOpts(o);
    var body = String(Math.floor(n));
    while (body.length < o.digits) body = '0' + body;
    return o.prefix + body + o.suffix;
  }
  async function stampBates(doc, page, label, o, f) {
    var g = geomOf(page);
    var tw = widthOf(f, label, o.size), asc = ascentOf(f, o.size), desc = o.size * 0.22, pad = o.box ? o.boxPad : 0;
    var bw = tw + pad * 2, bh = asc + desc + pad * 2;
    var at = place(g, o.position, bw, bh, o.marginX, o.marginY, o.x, o.y);
    if (o.box) rect(page, g, at.x, at.y, bw, bh, { color: hexRgb(o.boxColor), borderWidth: 0 });
    text(page, g, f, label, at.x + pad, at.y + pad + asc, o.size, hexRgb(o.color));
    return { x: at.x, y: at.y, w: bw, h: bh };
  }
  /* bates(files, opts) → { files: [{ name, bytes, pages, first, last, firstNumber, lastNumber }], next, report }
     files: [{ name, bytes }]. opts: prefix, suffix, start, digits, position (tl tc tr bl bc br custom), x, y (custom, %),
     font, bold, size, color, marginX, marginY, box, boxColor, boxPad, continuous (default true), onProgress. */
  async function bates(files, opts) {
    opts = opts || {};
    var o = batesOpts(opts);
    var list = (files || []).filter(function (f) { return f && f.bytes; });
    if (!list.length) throw new Error('Add at least one PDF to number.');
    var n = o.start, out = [], report = { warnings: [] };
    var total = 0, done = 0;
    var docs = [];
    for (var i = 0; i < list.length; i++) {
      var doc = await loadPL(await toBytes(list[i].bytes), list[i].name);
      docs.push(doc); total += doc.getPageCount();
    }
    for (i = 0; i < list.length; i++) {
      if (!o.continuous) n = o.start;
      var d = docs[i], pages = d.getPages(), f = await font(d, o.font, o.bold, report);
      var firstN = n, labels = [];
      for (var p = 0; p < pages.length; p++) {
        var label = batesLabel(n, o);
        await stampBates(d, pages[p], label, o, f);
        labels.push(label);
        n++; done++;
        if (opts.onProgress) opts.onProgress(done, total, list[i].name);
        if (p % 25 === 24) await tick();
      }
      var bytes = await d.save();
      out.push({ name: list[i].name || 'document.pdf', bytes: bytes, pages: pages.length, first: labels[0] || '', last: labels[labels.length - 1] || '', firstNumber: firstN, lastNumber: n - 1, labels: labels });
    }
    return { files: out, next: n, options: o, report: report };
  }
  /* The production index: one row per file. */
  function batesIndex(result) {
    var rows = [['File', 'First Bates', 'Last Bates', 'Pages']];
    (result.files || []).forEach(function (f) { rows.push([f.name, f.first, f.last, String(f.pages)]); });
    return rows;
  }
  function batesIndexCsv(result) { return toCsv(batesIndex(result)); }
  /* Output names: "<name> <first>-<last>.pdf". */
  function batesName(f) { return baseName(f.name) + ' ' + f.first + (f.last && f.last !== f.first ? '-' + f.last : '') + '.pdf'; }

  /* =====================================================================
     Exhibits: labels, stamps, slip-sheets, bundle
     ===================================================================== */
  function letters(i) { var s = ''; i = Math.floor(i); do { s = String.fromCharCode(65 + (i % 26)) + s; i = Math.floor(i / 26) - 1; } while (i >= 0); return s; }
  function letterIndex(s) { s = str(s).toUpperCase().replace(/[^A-Z]/g, ''); if (!s) return 0; var n = 0; for (var i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64); return n - 1; }
  /* exhibitLabel(i, { scheme: 'letters' | 'numbers', start: 'A' | 1, prefix }) */
  function exhibitLabel(i, o) {
    o = o || {};
    var core = o.scheme === 'numbers' ? String(Math.max(0, Math.floor(num(o.start, 1))) + i) : letters(letterIndex(o.start || 'A') + i);
    return str(o.prefix).slice(0, 12) + core;
  }
  var PARTIES = { none: '', plaintiff: "PLAINTIFF'S", defendant: "DEFENDANT'S", joint: 'JOINT', petitioner: "PETITIONER'S", respondent: "RESPONDENT'S", government: "GOVERNMENT'S", claimant: "CLAIMANT'S" };
  function partyText(plan) {
    if (plan.party === 'custom') return str(plan.partyText).toUpperCase().slice(0, 40);
    return PARTIES[plan.party] != null ? PARTIES[plan.party] : '';
  }
  var STICKER = { yellow: '#F6E27A', blue: '#BFD9F2', white: '#FFFFFF', green: '#CDEBD3', pink: '#F5D0D0', lilac: '#DCD3F2' };
  function stickerColor(c) { return STICKER[c] || (/^#[0-9a-f]{6}$/i.test(c || '') ? c : STICKER.yellow); }

  /* The exhibit sticker, drawn where a court clerk would put one: party line, the label, case number and date. */
  async function stampExhibit(doc, page, spec, F) {
    var g = geomOf(page), k = clamp(num(spec.scale, 1), 0.6, 1.8);
    var party = spec.party ? spec.party + ' EXHIBIT' : 'EXHIBIT';
    var lines = [];
    if (spec.caseNo) lines.push('Case No. ' + spec.caseNo);
    if (spec.date) lines.push(spec.date);
    var W = 116 * k, top = 9 * k, sp = 0.4 * k;
    var partySize = 6.6 * k, labelSize = (spec.label.length > 3 ? 18 : 26) * k, metaSize = 6.2 * k;
    var H = top + partySize + 5 * k + labelSize + (lines.length ? 7 * k + lines.length * (metaSize + 2.6 * k) : 4 * k) + 6 * k;
    W = Math.max(W, widthOf(F.bold, party, partySize, sp) + 16 * k, widthOf(F.bold, spec.label, labelSize) + 24 * k);
    lines.forEach(function (l) { W = Math.max(W, widthOf(F.sans, l, metaSize) + 16 * k); });
    var at = place(g, spec.position || 'br', W, H, num(spec.marginX, 24), num(spec.marginY, 24), spec.x, spec.y);
    var fill = stickerColor(spec.color), ink = hexRgb(luminance(fill) < 0.25 ? '#FFFFFF' : '#16141C');
    roundRect(page, g, at.x, at.y, W, H, 5 * k, { color: hexRgb(fill), borderColor: hexRgb('#16141C'), borderWidth: 0.9 * k });
    var y = at.y + top + ascentOf(F.bold, partySize);
    text(page, g, F.bold, party, at.x + (W - widthOf(F.bold, party, partySize, sp)) / 2, y, partySize, ink, sp);
    y += 5 * k + ascentOf(F.bold, labelSize);
    text(page, g, F.bold, spec.label, at.x + (W - widthOf(F.bold, spec.label, labelSize)) / 2, y, labelSize, ink);
    if (lines.length) {
      y += 5 * k;
      rect(page, g, at.x + 10 * k, y, W - 20 * k, 0.6 * k, { color: ink, borderWidth: 0, opacity: 1 });
      lines.forEach(function (l) {
        y += 2.6 * k + metaSize;
        text(page, g, F.sans, l, at.x + (W - widthOf(F.sans, l, metaSize)) / 2, y, metaSize, ink);
      });
    }
    return { x: at.x, y: at.y, w: W, h: H };
  }

  /* A slip-sheet: a page that only says which exhibit follows. Same size as the exhibit's first page. */
  function drawSlip(page, spec, F) {
    var g = geomOf(page), ink = hexRgb('#16141C'), muted = hexRgb('#5E5A66');
    var cx = g.w / 2, s = Math.min(g.w / 612, g.h / 792);
    var caption = spec.caseNo ? 'Case No. ' + spec.caseNo : '';
    if (spec.caption) caption = spec.caption + (caption ? '  ·  ' + caption : '');
    if (caption) { var cs = 9 * s; text(page, g, F.sans, caption, cx - widthOf(F.sans, caption, cs) / 2, 64 * s, cs, muted); }
    var y = g.h * 0.36;
    if (spec.party) {
      var ps = 11 * s, psp = 0.6 * s;
      text(page, g, F.bold, spec.party, cx - widthOf(F.bold, spec.party, ps, psp) / 2, y, ps, muted, psp);
      y += 30 * s;
    }
    var es = 15 * s, esp = 0.9 * s;
    text(page, g, F.bold, 'EXHIBIT', cx - widthOf(F.bold, 'EXHIBIT', es, esp) / 2 + esp / 2, y, es, ink, esp);
    var ls = (spec.label.length > 3 ? 72 : 110) * s;
    y += 18 * s + ascentOf(F.serif, ls);
    text(page, g, F.serif, spec.label, cx - widthOf(F.serif, spec.label, ls) / 2, y, ls, ink);
    y += 34 * s;
    rect(page, g, cx - 24 * s, y, 48 * s, 1 * s, { color: ink, borderWidth: 0 });
    if (spec.title) {
      y += 30 * s;
      var ts = 13 * s;
      wrap(F.sans, spec.title, ts, g.w * 0.62).slice(0, 4).forEach(function (ln) {
        text(page, g, F.sans, ln, cx - widthOf(F.sans, ln, ts) / 2, y, ts, ink); y += ts * 1.45;
      });
    }
    if (spec.date) { var ds = 9 * s; text(page, g, F.sans, spec.date, cx - widthOf(F.sans, spec.date, ds) / 2, g.h - 60 * s, ds, muted); }
  }
  function visualSize(page) { var g = geomOf(page); return [g.w, g.h]; }

  /* Bookmarks: nodes = [{ title, page: PDFPage }] (one level). */
  function setOutline(doc, nodes) {
    var lib = PL(), ctx = doc.context;
    if (!nodes.length) return 0;
    var root = ctx.nextRef(), refs = nodes.map(function () { return ctx.nextRef(); });
    nodes.forEach(function (n, i) {
      var dict = ctx.obj({ Title: lib.PDFHexString.fromText(str(n.title).slice(0, 200) || 'Untitled'), Parent: root, Dest: [n.page.ref, 'Fit'] });
      if (i > 0) dict.set(N('Prev'), refs[i - 1]);
      if (i < nodes.length - 1) dict.set(N('Next'), refs[i + 1]);
      ctx.assign(refs[i], dict);
    });
    ctx.assign(root, ctx.obj({ Type: 'Outlines', First: refs[0], Last: refs[refs.length - 1], Count: lib.PDFNumber.of(nodes.length) }));
    doc.catalog.set(N('Outlines'), root);
    doc.catalog.set(N('PageMode'), N('UseOutlines'));
    return nodes.length;
  }
  function addLink(doc, page, g, vx, vy, w, h, target) {
    var a = g.pt(vx, vy + h), b = g.pt(vx + w, vy);
    var r = [Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y)];
    var ctx = doc.context;
    var ref = ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Link', Rect: r, Border: [0, 0, 0], F: 4, Dest: [target.ref, 'Fit'] }));
    var annots = page.node.lookup(N('Annots'));
    if (annots instanceof PL().PDFArray) annots.push(ref); else page.node.set(N('Annots'), ctx.obj([ref]));
  }
  var PAPER = { letter: [612, 792], a4: [595.28, 841.89], legal: [612, 1008] };
  async function exhibitFonts(doc, report) {
    return { sans: await font(doc, 'Inter', false, report), bold: await font(doc, 'Inter', true, report), serif: await font(doc, 'Source Serif 4', true, report) };
  }
  function exhibitSpec(plan, i, it) {
    return {
      label: it.label || exhibitLabel(i, { scheme: plan.scheme, start: plan.start, prefix: plan.prefix }),
      party: partyText(plan), caseNo: str(plan.caseNo).slice(0, 60), caption: str(plan.caption).slice(0, 90), date: str(plan.date).slice(0, 40),
      color: plan.color, title: str(it.title).slice(0, 240), position: plan.position || 'br', scale: plan.scale, x: plan.x, y: plan.y, marginX: plan.marginX, marginY: plan.marginY
    };
  }
  /* The index (table of contents) of a bundle: rows of exhibit, description and page, each a link. */
  var TOC_ROWS = 22;
  function drawToc(doc, tocPages, rows, plan, F, targets) {
    var ink = hexRgb('#16141C'), muted = hexRgb('#5E5A66'), rule = hexRgb('#D8D4DD');
    rows.forEach(function (r, k) {
      var page = tocPages[Math.floor(k / TOC_ROWS)], g = geomOf(page), row = k % TOC_ROWS, M = 64;
      if (row === 0) {
        var title = str(plan.title) || 'Index of Exhibits';
        text(page, g, F.serif, k ? title + ' (continued)' : title, M, 92, 22, ink);
        var sub = [str(plan.caption), plan.caseNo ? 'Case No. ' + plan.caseNo : ''].filter(Boolean).join('  ·  ');
        if (sub) text(page, g, F.sans, sub, M, 112, 10, muted);
        text(page, g, F.bold, 'EXHIBIT', M, 150, 7.5, muted, 0.4);
        text(page, g, F.bold, 'DESCRIPTION', M + 86, 150, 7.5, muted, 0.4);
        var pl = 'PAGE';
        text(page, g, F.bold, pl, g.w - M - widthOf(F.bold, pl, 7.5, 0.4), 150, 7.5, muted, 0.4);
        rect(page, g, M, 158, g.w - 2 * M, 0.8, { color: ink, borderWidth: 0 });
      }
      var y = 182 + row * 26;
      text(page, g, F.bold, r.label, M, y, 11, ink);
      var label = String(r.page), lw = widthOf(F.sans, label, 11);
      var maxT = g.w - 2 * M - 86 - lw - 18, t = r.title || r.name || '';
      t = safeText(F.sans, t);
      if (widthOf(F.sans, t, 11) > maxT) { while (t.length > 4 && widthOf(F.sans, t + '…', 11) > maxT) t = t.slice(0, -1); t += '…'; }
      text(page, g, F.sans, t, M + 86, y, 11, ink);
      text(page, g, F.sans, label, g.w - M - lw, y, 11, ink);
      rect(page, g, M, y + 9, g.w - 2 * M, 0.4, { color: rule, borderWidth: 0 });
      addLink(doc, page, g, M - 2, y - 15, g.w - 2 * M + 4, 22, targets[k]);
    });
  }
  /* exhibits(plan, opts) → { mode: 'bundle', bytes (with .report { toc, outline, pages, bates }) } | { mode: 'separate', files: [{ name, label, bytes }] }
     plan: { items: [{ name, bytes, title?, label? }], scheme: 'letters' | 'numbers', start, prefix, party, partyText, caseNo, caption, date,
             color, stamp: 'first' | 'every' | 'none', position, scale, x, y, slips: true, mode: 'bundle' | 'separate',
             toc: true, title, paper: 'letter' | 'a4' | 'legal', bates: { prefix, start, digits, ... } | null } */
  async function exhibits(plan, opts) {
    plan = plan || {}; opts = opts || {};
    var items = (plan.items || []).filter(function (it) { return it && it.bytes; });
    if (!items.length) throw new Error('Add at least one exhibit.');
    var report = { warnings: [], toc: [], outline: [] };
    var srcs = [];
    for (var i = 0; i < items.length; i++) srcs.push(await loadPL(await toBytes(items[i].bytes), items[i].name));
    var stampMode = plan.stamp === 'every' || plan.stamp === 'none' ? plan.stamp : 'first';
    var slips = plan.slips !== false;
    async function addExhibit(out, i, F) {
      var it = items[i], spec = exhibitSpec(plan, i, it), src = srcs[i];
      var idx = src.getPageIndices(), copied = await out.copyPages(src, idx);
      var first = null;
      if (slips) {
        var size = copied.length ? visualSize(copied[0]) : (PAPER[plan.paper] || PAPER.letter);
        first = out.addPage(size.slice());
        drawSlip(first, spec, F);
      }
      copied.forEach(function (p) { out.addPage(p); });
      for (var k = 0; k < copied.length; k++) {
        if (stampMode === 'every' || (stampMode === 'first' && k === 0)) await stampExhibit(out, copied[k], spec, F);
      }
      return { spec: spec, first: first || copied[0], pages: copied.length + (slips ? 1 : 0), docPages: copied.length };
    }
    if (plan.mode === 'separate') {
      var files = [];
      for (i = 0; i < items.length; i++) {
        var one = await PL().PDFDocument.create();
        var F1 = await exhibitFonts(one, report);
        var r1 = await addExhibit(one, i, F1);
        setOutline(one, [{ title: 'Exhibit ' + r1.spec.label + (r1.spec.title ? ': ' + r1.spec.title : ''), page: r1.first }]);
        one.setTitle('Exhibit ' + r1.spec.label + (r1.spec.title ? ': ' + r1.spec.title : ''));
        one.setProducer('JustEdit'); one.setCreator('JustEdit');
        files.push({ name: 'Exhibit ' + r1.spec.label + ' - ' + baseName(items[i].name) + '.pdf', label: r1.spec.label, bytes: await one.save() });
        if (opts.onProgress) opts.onProgress(i + 1, items.length);
      }
      return { mode: 'separate', files: files, report: report };
    }
    var out = await PL().PDFDocument.create();
    var F = await exhibitFonts(out, report);
    var tocOn = plan.toc !== false;
    var paper = PAPER[plan.paper] || PAPER.letter;
    var tocPages = [];
    if (tocOn) for (i = 0; i < Math.ceil(items.length / TOC_ROWS); i++) tocPages.push(out.addPage(paper.slice()));
    var nodes = [], targets = [];
    if (tocOn) nodes.push({ title: str(plan.title) || 'Index of Exhibits', page: tocPages[0] });
    for (i = 0; i < items.length; i++) {
      var at = out.getPageCount();
      var r = await addExhibit(out, i, F);
      var row = { label: 'Exhibit ' + r.spec.label, exhibit: r.spec.label, title: r.spec.title || baseName(items[i].name), name: items[i].name, page: at + 1, pages: r.pages, docPages: r.docPages };
      report.toc.push(row);
      targets.push(r.first);
      nodes.push({ title: row.label + (row.title ? ': ' + row.title : ''), page: r.first });
      if (opts.onProgress) opts.onProgress(i + 1, items.length);
      if (i % 4 === 3) await tick();
    }
    if (tocOn) drawToc(out, tocPages, report.toc.map(function (x) { return { label: x.exhibit, title: x.title, name: x.name, page: x.page }; }), plan, F, targets);
    if (plan.bates) {
      var bo = batesOpts(plan.bates), bf = await font(out, bo.font, bo.bold, report), all = out.getPages(), n = bo.start;
      report.bates = [];
      for (i = tocPages.length; i < all.length; i++) { var lab = batesLabel(n++, bo); await stampBates(out, all[i], lab, bo, bf); report.bates.push(lab); }
      report.toc.forEach(function (x) { x.batesFirst = report.bates[x.page - 1 - tocPages.length]; x.batesLast = report.bates[x.page - 1 - tocPages.length + x.pages - 1]; });
    }
    report.outline = nodes.map(function (nd) { return { title: nd.title, page: out.getPages().indexOf(nd.page) + 1 }; });
    if (plan.bookmarks !== false) setOutline(out, nodes);
    out.setTitle(str(plan.title) || 'Index of Exhibits');
    out.setProducer('JustEdit'); out.setCreator('JustEdit');
    report.pages = out.getPageCount();
    report.indexPages = tocPages.length;
    return { mode: 'bundle', bytes: withReport(await out.save(), report), report: report };
  }
  /* One stamped page (or slip) for previews: the first page of an exhibit with its sticker, or the slip-sheet. */
  async function exhibitPreview(item, plan, which) {
    var src = await loadPL(await toBytes(item.bytes), item.name);
    var out = await PL().PDFDocument.create();
    var F = await exhibitFonts(out, { warnings: [] });
    var spec = exhibitSpec(plan, num(item.index, 0), item);
    if (which === 'slip') { var pg = out.addPage(visualSize(src.getPage(0))); drawSlip(pg, spec, F); }
    else { var cp = (await out.copyPages(src, [0]))[0]; out.addPage(cp); if (plan.stamp !== 'none') await stampExhibit(out, cp, spec, F); }
    return out.save();
  }
  async function batesPreview(bytes, opts, pageIndex) {
    var src = await loadPL(await toBytes(bytes));
    var out = await PL().PDFDocument.create();
    var o = batesOpts(opts);
    var cp = (await out.copyPages(src, [clamp(pageIndex | 0, 0, src.getPageCount() - 1)]))[0];
    out.addPage(cp);
    await stampBates(out, cp, batesLabel(num(opts && opts.number, o.start), o), o, await font(out, o.font, o.bold, { warnings: [] }));
    return out.save();
  }

  /* =====================================================================
     Redaction log (entries are recorded by le-pdf-legal-hooks.js where redactions are applied)
     ===================================================================== */
  var REASONS = [
    { code: 'AC', label: 'Attorney-client privilege' },
    { code: 'WP', label: 'Attorney work product' },
    { code: 'PII', label: 'Personal information' },
    { code: 'CONF', label: 'Confidential' },
    { code: 'TS', label: 'Trade secret' },
    { code: 'PHI', label: 'Health information' },
    { code: 'FIN', label: 'Financial account' },
    { code: 'NR', label: 'Not relevant' }
  ];
  /* Where on the page, in words: "top left", "middle", "bottom right". */
  function region(area, size) {
    if (!area || !size || !size.w || !size.h) return '';
    var cx = (area.x + area.w / 2) / size.w, cy = (area.y + area.h / 2) / size.h;
    var v = cy < 1 / 3 ? 'top' : cy < 2 / 3 ? 'middle' : 'bottom', hz = cx < 1 / 3 ? 'left' : cx < 2 / 3 ? 'centre' : 'right';
    return v === 'middle' && hz === 'centre' ? 'middle' : v + ' ' + hz;
  }
  function r1(v) { return Math.round(num(v, 0) * 10) / 10; }
  function areaText(a) { return a ? 'x ' + r1(a.x) + ', y ' + r1(a.y) + ', ' + r1(a.w) + ' × ' + r1(a.h) + ' pt' : ''; }
  function reasonText(e, reasons) {
    var list = reasons || REASONS, code = str(e.reason);
    for (var i = 0; i < list.length; i++) if (list[i].code === code) return list[i].code + ' – ' + list[i].label;
    return code;
  }
  function logRows(log) {
    log = log || {};
    var h = log.header || {};
    var rows = [['#', 'Page', 'Location', 'Area (points from top-left: x, y, width × height)', 'Reason code', 'Reason', 'Note', 'Method', 'Verified', 'Prepared by', 'Date']];
    (log.entries || []).forEach(function (e, i) {
      var reason = null;
      (log.reasons || REASONS).forEach(function (r) { if (r.code === e.reason) reason = r; });
      rows.push([String(i + 1), String(e.page), e.location || region(e.area, e.size), areaText(e.area), str(e.reason), reason ? reason.label : '', str(e.note), str(e.method), e.verified === true ? 'Yes' : e.verified === false ? 'No' : '', str(h.preparedBy), str(h.date)]);
    });
    return rows;
  }
  function logCsv(log) { return toCsv(logRows(log)); }
  /* The log as a PDF table, landscape, with the header block and a footer on every page. */
  async function logPdf(log) {
    log = log || {};
    await ready();
    var h = log.header || {}, entries = log.entries || [];
    var doc = await PL().PDFDocument.create();
    var report = { warnings: [] };
    var F = { sans: await font(doc, 'Inter', false, report), bold: await font(doc, 'Inter', true, report), serif: await font(doc, 'Source Serif 4', true, report) };
    var paper = log.paper === 'a4' ? [841.89, 595.28] : [792, 612];
    var ink = hexRgb('#16141C'), muted = hexRgb('#5E5A66'), rule = hexRgb('#D8D4DD'), band = hexRgb('#F3F1F6');
    var M = 40, W = paper[0] - 2 * M;
    var cols = [{ t: '#', w: 26 }, { t: 'PAGE', w: 40 }, { t: 'LOCATION', w: 84 }, { t: 'AREA (PT)', w: 128 }, { t: 'REASON', w: 150 }, { t: 'NOTE', w: 0 }, { t: 'METHOD', w: 120 }];
    var fixed = cols.reduce(function (s, c) { return s + c.w; }, 0);
    cols[5].w = W - fixed;
    var pages = [], page, g, y;
    function newPage() {
      page = doc.addPage(paper.slice()); g = geomOf(page); pages.push(page);
      y = M + 4;
      if (pages.length === 1) {
        text(page, g, F.serif, 'Redaction log', M, y + 20, 22, ink);
        y += 40;
        var meta = [['Document', h.document], ['Prepared by', h.preparedBy], ['Date', h.date], ['Redactions', String(entries.length)]].filter(function (m) { return str(m[1]); });
        var mx = M;
        meta.forEach(function (m) {
          text(page, g, F.bold, m[0].toUpperCase(), mx, y, 7, muted, 0.4);
          var v = safeText(F.sans, str(m[1]));
          var mw = Math.min(Math.max(widthOf(F.sans, v, 10.5), widthOf(F.bold, m[0].toUpperCase(), 7, 0.4)) + 28, 300);
          while (widthOf(F.sans, v, 10.5) > mw - 28 && v.length > 4) v = v.slice(0, -2) + '…';
          text(page, g, F.sans, v, mx, y + 15, 10.5, ink);
          mx += mw;
        });
        y += 34;
      }
      rect(page, g, M, y, W, 22, { color: band, borderWidth: 0 });
      var cx = M;
      cols.forEach(function (c) { text(page, g, F.bold, c.t, cx + 6, y + 14.5, 6.8, muted, 0.4); cx += c.w; });
      y += 22;
    }
    newPage();
    var rows = logRows(log).slice(1);
    if (!rows.length) { text(page, g, F.sans, 'No redactions were recorded.', M + 6, y + 20, 10, muted); }
    rows.forEach(function (r) {
      var cells = [r[0], r[1], r[2], r[3], r[4] ? r[4] + (r[5] ? ' – ' + r[5] : '') : '', r[6], r[7] + (r[8] ? (r[8] === 'Yes' ? ' · verified' : ' · not verified') : '')];
      var wrapped = cells.map(function (c, i) { return wrap(F.sans, safeText(F.sans, c), 8.6, cols[i].w - 12).slice(0, 8); });
      var lines = Math.max.apply(null, wrapped.map(function (w) { return Math.max(1, w.length); }));
      var rh = lines * 11.5 + 10;
      if (y + rh > paper[1] - M - 20) newPage();
      var cx = M;
      wrapped.forEach(function (w, i) { w.forEach(function (ln, k) { text(page, g, i === 4 ? F.bold : F.sans, ln, cx + 6, y + 15 + k * 11.5, 8.6, ink); }); cx += cols[i].w; });
      y += rh;
      rect(page, g, M, y, W, 0.5, { color: rule, borderWidth: 0 });
    });
    pages.forEach(function (p, i) {
      var pg = geomOf(p);
      var foot = 'Made on this device with JustEdit. The log records where and why content was removed; it never contains the removed content.';
      text(p, pg, F.sans, foot, M, paper[1] - 24, 7.2, muted);
      var pn = 'Page ' + (i + 1) + ' of ' + pages.length;
      text(p, pg, F.sans, pn, paper[0] - M - widthOf(F.sans, pn, 7.2), paper[1] - 24, 7.2, muted);
    });
    doc.setTitle('Redaction log' + (h.document ? ': ' + h.document : ''));
    doc.setProducer('JustEdit'); doc.setCreator('JustEdit');
    if (h.preparedBy) doc.setAuthor(str(h.preparedBy));
    return withReport(await doc.save(), { pages: pages.length, rows: rows.length, warnings: report.warnings });
  }

  /* =====================================================================
     PDF/A-2b: a best-effort check and in-browser repairs. Not a certified validator.
     ===================================================================== */
  var FORBIDDEN_ACTIONS = { JavaScript: 1, Launch: 1, Sound: 1, Movie: 1, ResetForm: 1, ImportData: 1, Hide: 1, Rendition: 1, Trans: 1, GoTo3DView: 1, SetOCGState: 1 };
  var MAX_OBJECTS = 400000;
  function isA(v, cls) { var c = PL()[cls]; return !!c && v instanceof c; }
  function dictOf(v) { return isA(v, 'PDFDict') ? v : (v && v.dict && isA(v.dict, 'PDFDict') ? v.dict : null); }
  function nameOf(v) { return v && isA(v, 'PDFName') ? v.decodeText ? v.decodeText() : String(v).replace(/^\//, '') : null; }
  function get(ctx, dict, key) { if (!dict) return undefined; var v = dict.get(N(key)); return v && isA(v, 'PDFRef') ? ctx.lookup(v) : v; }
  function numVal(v) { return v && isA(v, 'PDFNumber') ? v.asNumber() : null; }
  function filtersOf(ctx, d) {
    var f = get(ctx, d, 'Filter'), out = [];
    if (!f) return out;
    if (isA(f, 'PDFArray')) f.asArray().forEach(function (x) { var n = nameOf(isA(x, 'PDFRef') ? ctx.lookup(x) : x); if (n) out.push(n); });
    else { var n = nameOf(f); if (n) out.push(n); }
    return out;
  }
  /* Everything reachable from the trailer, each object once. fn(value, ownerDict, key). */
  function walk(ctx, roots, fn) {
    var seen = new Set(), stack = roots.slice(), count = 0;
    while (stack.length) {
      var v = stack.pop();
      if (!v) continue;
      if (isA(v, 'PDFRef')) { var key = v.toString(); if (seen.has(key)) continue; seen.add(key); v = ctx.lookup(v); if (!v) continue; }
      if (++count > MAX_OBJECTS) throw new Error('This file has too many objects to check.');
      var d = dictOf(v);
      if (d) { fn(v, d); d.entries().forEach(function (e) { if (!/^\/(Parent|P)$/.test(e[0].toString())) stack.push(e[1]); }); }
      else if (isA(v, 'PDFArray')) v.asArray().forEach(function (x) { stack.push(x); });
    }
  }
  function fontEmbedded(ctx, f) {
    var sub = nameOf(get(ctx, f, 'Subtype'));
    if (sub === 'Type3') return true;
    if (sub === 'Type0') {
      var desc = get(ctx, f, 'DescendantFonts');
      var cid = desc && isA(desc, 'PDFArray') ? desc.asArray()[0] : null;
      cid = cid && isA(cid, 'PDFRef') ? ctx.lookup(cid) : cid;
      return cid ? fontEmbedded(ctx, cid) : false;
    }
    var fd = get(ctx, f, 'FontDescriptor');
    if (!fd || !isA(fd, 'PDFDict')) return false;
    return !!(fd.get(N('FontFile')) || fd.get(N('FontFile2')) || fd.get(N('FontFile3')));
  }
  function fontName(ctx, f) { var b = get(ctx, f, 'BaseFont'); return nameOf(b) || 'Unnamed font'; }
  /* Fonts a page draws with: its resources, form XObjects, patterns and annotation appearances (not other pages). */
  function pageFonts(ctx, page) {
    var found = [], seen = new Set();
    function res(r) {
      r = r && isA(r, 'PDFRef') ? ctx.lookup(r) : r;
      if (!r || !isA(r, 'PDFDict')) return;
      var fonts = get(ctx, r, 'Font');
      if (fonts && isA(fonts, 'PDFDict')) fonts.entries().forEach(function (e) {
        var key = isA(e[1], 'PDFRef') ? e[1].toString() : null;
        if (key && seen.has(key)) return; if (key) seen.add(key);
        var f = isA(e[1], 'PDFRef') ? ctx.lookup(e[1]) : e[1];
        if (f && isA(f, 'PDFDict')) found.push(f);
      });
      ['XObject', 'Pattern'].forEach(function (k) {
        var x = get(ctx, r, k);
        if (x && isA(x, 'PDFDict')) x.entries().forEach(function (e) {
          var key = isA(e[1], 'PDFRef') ? e[1].toString() : null;
          if (key && seen.has(key)) return; if (key) seen.add(key);
          var o = isA(e[1], 'PDFRef') ? ctx.lookup(e[1]) : e[1], dd = dictOf(o);
          if (dd) res(dd.get(N('Resources')));
        });
      });
    }
    res(page.node.Resources());
    var annots = get(ctx, page.node, 'Annots');
    if (annots && isA(annots, 'PDFArray')) annots.asArray().forEach(function (a) {
      a = isA(a, 'PDFRef') ? ctx.lookup(a) : a;
      var ap = a && isA(a, 'PDFDict') ? get(ctx, a, 'AP') : null;
      var nn = ap && isA(ap, 'PDFDict') ? get(ctx, ap, 'N') : null;
      if (!nn) return;
      var streams = dictOf(nn) && !isA(nn, 'PDFDict') ? [nn] : (isA(nn, 'PDFDict') ? nn.entries().map(function (e) { return isA(e[1], 'PDFRef') ? ctx.lookup(e[1]) : e[1]; }) : []);
      streams.forEach(function (s) { var dd = dictOf(s); if (dd) res(dd.get(N('Resources'))); });
    });
    return found;
  }
  function decodeStream(s) {
    try {
      if (PL().decodePDFRawStream && isA(s, 'PDFRawStream')) return PL().decodePDFRawStream(s).decode();
      if (s.getContents) return s.getContents();
    } catch (e) {}
    return null;
  }
  function xmpInfo(ctx, catalog) {
    var m = get(ctx, catalog, 'Metadata');
    if (!m || !dictOf(m) || isA(m, 'PDFDict')) return { present: false };
    var bytes = decodeStream(m), txt = '';
    if (bytes) try { txt = new TextDecoder('utf-8').decode(bytes); } catch (e) { txt = ''; }
    var part = /pdfaid:part(?:="|>)\s*(\d)/.exec(txt), conf = /pdfaid:conformance(?:="|>)\s*([ABUabu])/.exec(txt);
    return { present: true, part: part ? +part[1] : null, conformance: conf ? conf[1].toUpperCase() : null, filtered: filtersOf(ctx, dictOf(m)).length > 0 };
  }
  function outputIntentInfo(ctx, catalog) {
    var oi = get(ctx, catalog, 'OutputIntents');
    if (!oi || !isA(oi, 'PDFArray')) return { present: false };
    var ok = oi.asArray().some(function (x) {
      x = isA(x, 'PDFRef') ? ctx.lookup(x) : x;
      return x && isA(x, 'PDFDict') && nameOf(get(ctx, x, 'S')) === 'GTS_PDFA1' && !!x.get(N('DestOutputProfile'));
    });
    return { present: ok };
  }
  function encryptedBytes(bytes) {
    var tail = '', b = u8(bytes), from = Math.max(0, b.length - 4096);
    for (var i = from; i < b.length; i++) tail += String.fromCharCode(b[i]);
    return /\/Encrypt\s/.test(tail);
  }
  function item(id, severity, title, detail, fixable, extra) { return Object.assign({ id: id, severity: severity, title: title, detail: detail || '', fixable: !!fixable }, extra || {}); }

  /* check(bytes) → { ok, target: 'PDF/A-2b', blockers, warnings, items: [{ id, severity: 'blocker' | 'warning' | 'pass', title, detail, fixable, pages? }],
     claims: { part, conformance } | null, pages, best: 'best-effort' } */
  async function pdfaCheck(input) {
    var bytes = await toBytes(input);
    await ready();
    var doc;
    try { doc = await PL().PDFDocument.load(u8(bytes).slice(0), { updateMetadata: false, ignoreEncryption: true }); }
    catch (e) { throw new Error('This file could not be read as a PDF.'); }
    var items = [];
    var encrypted = !!doc.isEncrypted || encryptedBytes(bytes);
    if (encrypted) {
      items.push(item('encryption', 'blocker', 'The file is encrypted', 'PDF/A does not allow encryption or passwords. Remove the password first (Bulk, then Password-protect or unlock); then check again.', false));
      return { ok: false, target: 'PDF/A-2b', items: items, blockers: 1, warnings: 0, claims: null, pages: doc.getPageCount(), encrypted: true };
    }
    var ctx = doc.context, catalog = doc.catalog;
    var js = 0, actions = {}, aa = 0, lzw = 0, transp = { alpha: 0, smask: 0, blend: 0, group: 0 }, embeddedFiles = 0, appearance = 0, flags = 0;
    var fontsAll = new Map();
    walk(ctx, [ctx.trailerInfo.Root], function (v, d) {
      var s = nameOf(d.get(N('S')));
      if (s === 'JavaScript' || d.has(N('JS'))) js++;
      else if (s && FORBIDDEN_ACTIONS[s] && nameOf(d.get(N('Type'))) !== 'OutputIntent' && (d.has(N('Type')) ? nameOf(d.get(N('Type'))) === 'Action' : true) && !d.has(N('Subtype'))) actions[s] = (actions[s] || 0) + 1;
      if (d.has(N('AA'))) aa++;
      if (dictOf(v) && !isA(v, 'PDFDict') && filtersOf(ctx, d).indexOf('LZWDecode') >= 0) lzw++;
      var type = nameOf(d.get(N('Type')));
      if (type === 'Font') { var key = d; if (!fontsAll.has(key)) fontsAll.set(key, { name: fontName(ctx, d), embedded: fontEmbedded(ctx, d) }); }
      if (type === 'ExtGState' || d.has(N('CA')) || d.has(N('ca'))) {
        var CA = numVal(get(ctx, d, 'CA')), ca = numVal(get(ctx, d, 'ca'));
        if ((CA != null && CA < 1) || (ca != null && ca < 1)) transp.alpha++;
        var sm = d.get(N('SMask'));
        if (sm && !(isA(sm, 'PDFName') && nameOf(sm) === 'None')) transp.smask++;
        var bm = nameOf(d.get(N('BM')));
        if (bm && bm !== 'Normal' && bm !== 'Compatible') transp.blend++;
      }
      if (nameOf(d.get(N('Subtype'))) === 'Image' && (d.has(N('SMask')) || d.has(N('SMaskInData')))) transp.smask++;
      var grp = get(ctx, d, 'Group');
      if (grp && isA(grp, 'PDFDict') && nameOf(get(ctx, grp, 'S')) === 'Transparency') transp.group++;
      var st = nameOf(d.get(N('Subtype')));
      if (type === 'Annot' || (st && /^(Text|Link|FreeText|Line|Square|Circle|Polygon|PolyLine|Highlight|Underline|Squiggly|StrikeOut|Stamp|Caret|Ink|Popup|FileAttachment|Widget|Redact)$/.test(st) && d.has(N('Rect')))) {
        if (st === 'FileAttachment') embeddedFiles++;
        var F = numVal(get(ctx, d, 'F')) || 0;
        if (st !== 'Popup' && (!(F & 4) || (F & (1 | 2 | 32 | 256)))) flags++;
        if (st !== 'Popup' && st !== 'Link' && !d.has(N('AP'))) appearance++;
      }
    });
    var names = get(ctx, catalog, 'Names');
    if (names && isA(names, 'PDFDict')) {
      if (names.has(N('JavaScript'))) js++;
      if (names.has(N('EmbeddedFiles'))) embeddedFiles++;
    }
    var unembedded = [], pagesWith = [];
    doc.getPages().forEach(function (p, i) {
      var bad = pageFonts(ctx, p).filter(function (f) { return !fontEmbedded(ctx, f); });
      if (bad.length) { pagesWith.push(i); bad.forEach(function (f) { var n = fontName(ctx, f); if (unembedded.indexOf(n) < 0) unembedded.push(n); }); }
    });
    fontsAll.forEach(function (f) { if (!f.embedded && unembedded.indexOf(f.name) < 0) unembedded.push(f.name); });
    var af = get(ctx, catalog, 'AcroForm');
    var xfa = af && isA(af, 'PDFDict') && af.has(N('XFA'));
    var needApp = af && isA(af, 'PDFDict') && get(ctx, af, 'NeedAppearances') && String(get(ctx, af, 'NeedAppearances')) === 'true';
    var xmp = xmpInfo(ctx, catalog), oi = outputIntentInfo(ctx, catalog);
    var id = ctx.trailerInfo.ID;
    var actionNames = Object.keys(actions);

    items.push(js ? item('javascript', 'blocker', 'JavaScript in the file', js + ' script' + (js === 1 ? '' : 's') + ' found. PDF/A forbids JavaScript.', true) : item('javascript', 'pass', 'No JavaScript'));
    if (actionNames.length || aa) items.push(item('actions', 'blocker', 'Actions PDF/A does not allow', (actionNames.length ? actionNames.join(', ') + ' action' + (actionNames.length === 1 ? '' : 's') : '') + (actionNames.length && aa ? '; ' : '') + (aa ? aa + ' automatic action trigger' + (aa === 1 ? '' : 's') + ' (open, close, page events)' : '') + '.', true));
    else items.push(item('actions', 'pass', 'No forbidden actions'));
    items.push(unembedded.length ? item('fonts', 'blocker', 'Fonts not embedded', unembedded.slice(0, 8).join(', ') + (unembedded.length > 8 ? ' and ' + (unembedded.length - 8) + ' more' : '') + (pagesWith.length ? ', used on ' + pagesWith.length + ' page' + (pagesWith.length === 1 ? '' : 's') : '') + '. Every font must be inside the file.', pagesWith.length > 0, { pages: pagesWith, fonts: unembedded }) : item('fonts', 'pass', 'All fonts are embedded'));
    var tCount = transp.alpha + transp.smask + transp.blend + transp.group;
    items.push(tCount ? item('transparency', oi.present ? 'pass' : 'warning', 'Transparency', 'Soft masks, see-through fills or page groups found (' + tCount + '). PDF/A-2b allows transparency when the file has an output intent' + (oi.present ? ', which it has.' : '; adding one resolves this.') + ' PDF/A-1 would not allow it.', !oi.present, { count: tCount }) : item('transparency', 'pass', 'No transparency'));
    items.push(xmp.present && xmp.part ? item('xmp', 'pass', 'XMP metadata says PDF/A-' + xmp.part + (xmp.conformance ? xmp.conformance.toLowerCase() : ''), xmp.filtered ? 'The metadata stream is compressed; PDF/A asks for it uncompressed. Fixing rewrites it.' : '') :
      item('xmp', 'blocker', xmp.present ? 'XMP metadata does not claim PDF/A' : 'No XMP metadata', 'PDF/A needs an XMP metadata stream that names the PDF/A part and conformance level, matching the document information.', true));
    items.push(oi.present ? item('outputIntent', 'pass', 'Output intent present') : item('outputIntent', 'blocker', 'No output intent', 'PDF/A needs an embedded colour profile (output intent) so colours print and display the same everywhere. Fixing adds sRGB.', true));
    items.push(id ? item('id', 'pass', 'File identifier present') : item('id', 'blocker', 'No file identifier', 'PDF/A needs an ID in the file trailer.', true));
    if (xfa) items.push(item('xfa', 'blocker', 'XFA form', 'PDF/A does not allow XFA forms. Fixing keeps the ordinary form fields and removes the XFA part.', true));
    if (needApp) items.push(item('needAppearances', 'blocker', 'Form asks viewers to redraw fields', 'NeedAppearances is not allowed. Fixing removes the flag.', true));
    if (lzw) items.push(item('lzw', 'blocker', 'LZW compression', lzw + ' stream' + (lzw === 1 ? '' : 's') + ' use LZW, which PDF/A-2 forbids. Re-save the file from its original program.', false));
    if (embeddedFiles) items.push(item('attachments', 'warning', 'Attached files', 'PDF/A-2b allows attachments only when they are PDF/A files too; this check cannot confirm that. Fixing can remove them.', true));
    if (flags) items.push(item('annotFlags', 'blocker', 'Comments or fields not set to print', flags + ' annotation' + (flags === 1 ? '' : 's') + ' are hidden or not set to print. Fixing sets them to print.', true));
    if (appearance) items.push(item('appearance', 'warning', 'Comments without a drawn appearance', appearance + ' annotation' + (appearance === 1 ? '' : 's') + ' have no appearance stream. A strict validator rejects these; pages that are re-rendered lose them.', false));
    var blockers = items.filter(function (x) { return x.severity === 'blocker'; }).length;
    return { ok: blockers === 0, target: 'PDF/A-2b', items: items, blockers: blockers, warnings: items.filter(function (x) { return x.severity === 'warning'; }).length, claims: xmp.part ? { part: xmp.part, conformance: xmp.conformance } : null, pages: doc.getPageCount(), encrypted: false, fontPages: pagesWith };
  }

  /* An sRGB ICC profile (version 2.1, display class, matrix and tone curves), built here from the published sRGB
     primaries (IEC 61966-2-1) adapted to D50. Own work: no third-party profile file is shipped (assets/vendor/LICENSES.md). */
  var iccCache = null;
  function srgbIcc() {
    if (iccCache) return iccCache.slice();
    function s15(v) { var n = Math.round(v * 65536); return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]; }
    function u32(n) { return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]; }
    function asc(s) { return s.split('').map(function (c) { return c.charCodeAt(0) & 255; }); }
    function xyz(x, y, z) { return asc('XYZ ').concat([0, 0, 0, 0], s15(x), s15(y), s15(z)); }
    var desc = 'sRGB IEC61966-2.1';
    var descTag = asc('desc').concat([0, 0, 0, 0], u32(desc.length + 1), asc(desc), [0], u32(0), u32(0), [0, 0], [0], new Array(67).fill(0));
    var cprt = 'No copyright. Built by JustEdit from the published sRGB primaries; free to use.';
    var cprtTag = asc('text').concat([0, 0, 0, 0], asc(cprt), [0]);
    var n = 1024, curve = asc('curv').concat([0, 0, 0, 0], u32(n));
    for (var i = 0; i < n; i++) {
      var v = i / (n - 1), lin = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4), q = Math.round(lin * 65535);
      curve.push((q >>> 8) & 255, q & 255);
    }
    var tags = [['desc', descTag], ['cprt', cprtTag], ['wtpt', xyz(0.9642, 1.0, 0.8249)], ['rXYZ', xyz(0.4360747, 0.2225045, 0.0139322)],
      ['gXYZ', xyz(0.3850649, 0.7168786, 0.0971045)], ['bXYZ', xyz(0.1430804, 0.0606169, 0.7141733)], ['rTRC', curve], ['gTRC', curve], ['bTRC', curve]];
    var tableLen = 4 + tags.length * 12, offset = 128 + tableLen, body = [], table = u32(tags.length), placed = new Map();
    tags.forEach(function (t) {
      var at;
      if (placed.has(t[1])) at = placed.get(t[1]);
      else {
        while ((offset + body.length) % 4) body.push(0);
        at = offset + body.length; placed.set(t[1], at);
        Array.prototype.push.apply(body, t[1]);
      }
      table = table.concat(asc(t[0]), u32(at), u32(t[1].length));
    });
    while (body.length % 4) body.push(0);
    var size = 128 + tableLen + body.length;
    var header = u32(size).concat([0, 0, 0, 0], [0x02, 0x10, 0, 0], asc('mntr'), asc('RGB '), asc('XYZ '),
      [0x07, 0xEA, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0], asc('acsp'), [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0],
      s15(0.9642), s15(1.0), s15(0.8249), [0, 0, 0, 0]);
    while (header.length < 128) header.push(0);
    iccCache = new Uint8Array(header.concat(table, body));
    return iccCache.slice();
  }
  function xmlEsc(s) { return str(s).replace(/[<>&"']/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]; }); }
  function xmpDate(dt) {
    var off = -dt.getTimezoneOffset(), sign = off >= 0 ? '+' : '-';
    off = Math.abs(off);
    return dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate()) + 'T' + pad2(dt.getHours()) + ':' + pad2(dt.getMinutes()) + ':' + pad2(dt.getSeconds()) + sign + pad2(Math.floor(off / 60)) + ':' + pad2(off % 60);
  }
  function xmpPacket(meta) {
    var x = '<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>\n<x:xmpmeta xmlns:x="adobe:ns:meta/">\n <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">\n' +
      '  <rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/">\n' +
      '   <pdfaid:part>2</pdfaid:part>\n   <pdfaid:conformance>B</pdfaid:conformance>\n' +
      (meta.title ? '   <dc:title><rdf:Alt><rdf:li xml:lang="x-default">' + xmlEsc(meta.title) + '</rdf:li></rdf:Alt></dc:title>\n' : '') +
      (meta.author ? '   <dc:creator><rdf:Seq><rdf:li>' + xmlEsc(meta.author) + '</rdf:li></rdf:Seq></dc:creator>\n' : '') +
      (meta.subject ? '   <dc:description><rdf:Alt><rdf:li xml:lang="x-default">' + xmlEsc(meta.subject) + '</rdf:li></rdf:Alt></dc:description>\n' : '') +
      (meta.keywords ? '   <pdf:Keywords>' + xmlEsc(meta.keywords) + '</pdf:Keywords>\n' : '') +
      '   <pdf:Producer>' + xmlEsc(meta.producer) + '</pdf:Producer>\n' +
      (meta.creator ? '   <xmp:CreatorTool>' + xmlEsc(meta.creator) + '</xmp:CreatorTool>\n' : '') +
      '   <xmp:CreateDate>' + meta.created + '</xmp:CreateDate>\n   <xmp:ModifyDate>' + meta.modified + '</xmp:ModifyDate>\n   <xmp:MetadataDate>' + meta.modified + '</xmp:MetadataDate>\n' +
      '  </rdf:Description>\n </rdf:RDF>\n</x:xmpmeta>\n' + new Array(20).join('                                                                                \n') + '<?xpacket end="w"?>';
    return new TextEncoder().encode(x);
  }
  async function renderJpeg(pdf, index, dpi) {
    var p = await pdf.getPage(index + 1);
    var scale = dpi / 72, vp = p.getViewport({ scale: scale });
    var edge = 8000;
    if (Math.max(vp.width, vp.height) > edge) { scale *= edge / Math.max(vp.width, vp.height); vp = p.getViewport({ scale: scale }); }
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(vp.width)); c.height = Math.max(1, Math.round(vp.height));
    var g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
    var AM = global.pdfjsLib.AnnotationMode || {};
    await p.render({ canvasContext: g, viewport: vp, annotationMode: AM.ENABLE }).promise;
    var base = p.getViewport({ scale: 1 });
    p.cleanup();
    var bytes = await new Promise(function (res, rej) { c.toBlob(function (b) { if (!b) { rej(new Error('Could not encode the page')); return; } b.arrayBuffer().then(function (a) { res(new Uint8Array(a)); }, rej); }, 'image/jpeg', 0.9); });
    c.width = c.height = 1;
    return { bytes: bytes, w: base.width, h: base.height };
  }
  /* fix(bytes, { rerender: true, removeAttachments: true, dpi: 200, title }) → Uint8Array with .report { fixed: [ids], rerendered: [page indexes], before, after } */
  async function pdfaFix(input, opts) {
    opts = opts || {};
    var bytes = await toBytes(input);
    var before = await pdfaCheck(bytes);
    if (before.encrypted) { var e = new Error('This PDF is locked with a password. Unlock it first, then check again.'); e.code = 'password'; throw e; }
    var doc = await loadPL(bytes);
    var ctx = doc.context, catalog = doc.catalog, fixed = [], rerendered = [];
    var has = function (id) { return before.items.some(function (x) { return x.id === id && x.severity !== 'pass'; }); };
    /* 1. Fonts that are not embedded: those pages become a picture of the page (pdf.js draws them with its own fonts). */
    var fontPages = before.fontPages || [];
    if (fontPages.length && opts.rerender !== false) {
      var pdf = await pdfjsOpen(bytes), pages = doc.getPages(), removedWidgets = new Set();
      try {
        for (var k = 0; k < fontPages.length; k++) {
          var i = fontPages[k], pg = pages[i], turned = !!(num(pg.getRotation().angle, 0) % 360);
          var r = await renderJpeg(pdf, i, clamp(num(opts.dpi, 200), 96, 300));
          var img = await doc.embedJpg(r.bytes);
          var keep = [];
          var annots = get(ctx, pg.node, 'Annots');
          if (annots && isA(annots, 'PDFArray')) annots.asArray().forEach(function (ar) {
            var a = isA(ar, 'PDFRef') ? ctx.lookup(ar) : ar;
            if (a && isA(a, 'PDFDict') && nameOf(get(ctx, a, 'Subtype')) === 'Link') keep.push(ar);
            else if (a && isA(a, 'PDFDict') && nameOf(get(ctx, a, 'Subtype')) === 'Widget') removedWidgets.add(ar.toString());
          });
          ['Contents', 'Resources', 'Annots', 'Group', 'Thumb', 'PieceInfo', 'AA', 'CropBox', 'BleedBox', 'TrimBox', 'ArtBox'].forEach(function (key) { pg.node.delete(N(key)); });
          var vp = r;
          pg.node.set(N('MediaBox'), ctx.obj([0, 0, vp.w, vp.h]));
          pg.node.set(N('Rotate'), ctx.obj(0));
          var xo = ctx.obj({}); xo.set(N('LePage'), img.ref);
          var res = ctx.obj({}); res.set(N('XObject'), xo);
          pg.node.set(N('Resources'), res);
          pg.node.set(N('Contents'), ctx.register(ctx.flateStream('q ' + vp.w + ' 0 0 ' + vp.h + ' 0 0 cm /LePage Do Q')));
          /* Links keep working only when the page did not turn; the geometry of a turned page changed, so they go. */
          if (keep.length && !turned) pg.node.set(N('Annots'), ctx.obj(keep));
          rerendered.push(i);
          if (opts.onProgress) opts.onProgress(k + 1, fontPages.length);
          await tick();
        }
      } finally { try { pdf.destroy(); } catch (e2) {} }
      if (removedWidgets.size) {
        var af0 = get(ctx, catalog, 'AcroForm');
        var fl = af0 && isA(af0, 'PDFDict') ? get(ctx, af0, 'Fields') : null;
        if (fl && isA(fl, 'PDFArray')) {
          var left = fl.asArray().filter(function (x) { return !removedWidgets.has(x.toString()); });
          if (left.length) af0.set(N('Fields'), ctx.obj(left)); else catalog.delete(N('AcroForm'));
        }
      }
      fixed.push('fonts');
    }
    /* 2. Scripts and forbidden actions. */
    if (has('javascript') || has('actions')) {
      var names = get(ctx, catalog, 'Names');
      if (names && isA(names, 'PDFDict')) names.delete(N('JavaScript'));
      var bad = function (v) { v = v && isA(v, 'PDFRef') ? ctx.lookup(v) : v; var dd = v && isA(v, 'PDFDict') ? v : null; if (!dd) return false; var s = nameOf(dd.get(N('S'))); return !!(s && FORBIDDEN_ACTIONS[s]) || dd.has(N('JS')); };
      walk(ctx, [ctx.trailerInfo.Root], function (v, d) {
        d.delete(N('AA'));
        ['A', 'OpenAction', 'Next'].forEach(function (key) {
          var val = d.get(N(key));
          if (!val) return;
          var dv = isA(val, 'PDFRef') ? ctx.lookup(val) : val;
          if (isA(dv, 'PDFArray')) { var kept = dv.asArray().filter(function (x) { return !bad(x); }); if (kept.length !== dv.size()) d.set(N(key), ctx.obj(kept)); }
          else if (bad(dv)) d.delete(N(key));
        });
      });
      fixed.push('javascript', 'actions');
    }
    /* 3. Forms. */
    var af = get(ctx, catalog, 'AcroForm');
    if (af && isA(af, 'PDFDict')) {
      if (af.has(N('XFA'))) { af.delete(N('XFA')); fixed.push('xfa'); }
      if (af.has(N('NeedAppearances'))) { af.delete(N('NeedAppearances')); fixed.push('needAppearances'); }
    }
    /* 4. Attachments. */
    if (has('attachments') && opts.removeAttachments !== false) {
      var nm = get(ctx, catalog, 'Names');
      if (nm && isA(nm, 'PDFDict')) nm.delete(N('EmbeddedFiles'));
      doc.getPages().forEach(function (p) {
        var an = get(ctx, p.node, 'Annots');
        if (!an || !isA(an, 'PDFArray')) return;
        var kept = an.asArray().filter(function (ar) { var a = isA(ar, 'PDFRef') ? ctx.lookup(ar) : ar; return !(a && isA(a, 'PDFDict') && nameOf(get(ctx, a, 'Subtype')) === 'FileAttachment'); });
        if (kept.length !== an.size()) p.node.set(N('Annots'), ctx.obj(kept));
      });
      catalog.delete(N('AF'));
      fixed.push('attachments');
    }
    /* 5. Annotation flags: Print on; Invisible, Hidden, NoView, ToggleNoView off. */
    doc.getPages().forEach(function (p) {
      var an = get(ctx, p.node, 'Annots');
      if (!an || !isA(an, 'PDFArray')) return;
      an.asArray().forEach(function (ar) {
        var a = isA(ar, 'PDFRef') ? ctx.lookup(ar) : ar;
        if (!a || !isA(a, 'PDFDict') || nameOf(get(ctx, a, 'Subtype')) === 'Popup') return;
        var F = numVal(get(ctx, a, 'F')) || 0, nf = (F | 4) & ~(1 | 2 | 32 | 256);
        if (nf !== F) a.set(N('F'), PL().PDFNumber.of(nf));
      });
    });
    if (has('annotFlags')) fixed.push('annotFlags');
    /* 6. Output intent (sRGB). */
    if (!outputIntentInfo(ctx, catalog).present) {
      var icc = ctx.register(ctx.flateStream(srgbIcc(), { N: 3 }));
      var oi = ctx.obj({ Type: 'OutputIntent', S: 'GTS_PDFA1', OutputConditionIdentifier: PL().PDFString.of('sRGB IEC61966-2.1'), RegistryName: PL().PDFString.of('http://www.color.org'), Info: PL().PDFString.of('sRGB IEC61966-2.1'), DestOutputProfile: icc });
      catalog.set(N('OutputIntents'), ctx.obj([ctx.register(oi)]));
      fixed.push('outputIntent');
      if (has('transparency')) fixed.push('transparency');
    }
    /* 7. Document information and matching XMP metadata (uncompressed). */
    var now = new Date(), created = now;
    try { var cd = doc.getCreationDate(); if (cd && !isNaN(cd)) created = cd; } catch (e3) {}
    var meta = {
      title: str(opts.title != null ? opts.title : (doc.getTitle() || '')), author: str(doc.getAuthor() || ''), subject: str(doc.getSubject() || ''), keywords: str(doc.getKeywords() || ''),
      creator: str(doc.getCreator() || 'JustEdit'), producer: 'JustEdit', created: xmpDate(created), modified: xmpDate(now)
    };
    if (meta.title) doc.setTitle(meta.title);
    doc.setCreator(meta.creator); doc.setProducer(meta.producer);
    doc.setCreationDate(created); doc.setModificationDate(now);
    var xmp = ctx.register(ctx.stream(xmpPacket(meta), { Type: 'Metadata', Subtype: 'XML' }));
    catalog.set(N('Metadata'), xmp);
    fixed.push('xmp');
    /* 8. File identifier. */
    if (!ctx.trailerInfo.ID) {
      var rnd = new Uint8Array(16);
      if (global.crypto && crypto.getRandomValues) crypto.getRandomValues(rnd); else for (var q = 0; q < 16; q++) rnd[q] = Math.floor(Math.random() * 256);
      var hex = Array.prototype.map.call(rnd, function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join('').toUpperCase();
      ctx.trailerInfo.ID = ctx.obj([PL().PDFHexString.of(hex), PL().PDFHexString.of(hex)]);
      fixed.push('id');
    }
    var out = await doc.save({ useObjectStreams: false });
    var after = await pdfaCheck(out);
    return withReport(out, { fixed: fixed.filter(function (x, i, a) { return a.indexOf(x) === i; }), rerendered: rerendered, before: before, after: after, ok: after.ok });
  }

  LE.pdfLegal = {
    version: VERSION,
    fonts: FONTS, positions: POSITIONS, reasons: REASONS, stickerColors: STICKER, parties: PARTIES,
    bates: bates, batesLabel: batesLabel, batesIndex: batesIndex, batesIndexCsv: batesIndexCsv, batesName: batesName, batesPreview: batesPreview,
    exhibitLabel: exhibitLabel, exhibits: exhibits, exhibitPreview: exhibitPreview,
    log: { rows: logRows, csv: logCsv, pdf: logPdf, region: region, areaText: areaText, reasonText: reasonText },
    pdfa: { check: pdfaCheck, fix: pdfaFix, icc: srgbIcc, xmp: xmpPacket },
    csv: toCsv, isoDate: isoDate
  };
})(typeof window !== 'undefined' ? window : globalThis);

/* JustEdit PDF Studio: edit the existing text of a PDF (roadmap item 14, ICP 1 and 7).
   Loaded on demand by le-pdf-studio-lazy.js (panel "edittext", ?panel=edittext, the "Edit text" quick tool, an inspector card).

   The engine (LE.pdfEditText, pure functions on bytes) works in three tiers, best first:
   1. In place: the run's own font is used (embedded, or one of the standard 14), every glyph the new text needs is in it
      and the content stream can be read. The old glyphs are taken out of their Tj/TJ operators (the advance they had is
      kept, so nothing else on the line moves) and the new text is drawn with the same font resource, size, colour,
      spacing and direction. Only the part of a paragraph that changed is laid out again; untouched lines stay byte for byte.
   2. Retyped: the old glyphs can be removed, but the font lacks a letter. The old text is removed the same way and the
      paragraph is typed again in the closest project font (serif, sans or mono, weight and italic from the font name,
      flags and weight), a subset embedded with fontkit.
   3. Covered and retyped: the old text cannot be taken out (inside a shared drawing, a Type 3 font, an unreadable
      stream). A rectangle in the background colour hides it and the text is typed on top. The old text stays in the file,
      and the result says so; removeOld() then runs the redaction pipeline (LE.pdfSecurity.redact) to truly remove it.
   Lines reflow inside the original box; text that does not fit is reported as overflow.
   pdf.js always runs with isEvalSupported: false. Nothing here runs content from a PDF. Every output is reloaded with
   pdf-lib and pdf.js before it is returned. */
(function (global) {
  'use strict';

  var LE = global.LE = global.LE || {};
  var VERSION = '1.0';
  var MAX_BYTES = 200 * 1024 * 1024;
  var MAX_OPS = 1500000;

  /* ---------- small helpers ---------- */

  function P() { return global.PDFLib; }
  function te(s) { return new TextEncoder().encode(s); }
  function latin1(b, from, to) {
    var out = '';
    from = from || 0; to = to == null ? b.length : Math.min(to, b.length);
    for (var i = from; i < to; i += 8192) out += String.fromCharCode.apply(null, b.subarray(i, Math.min(to, i + 8192)));
    return out;
  }
  function concat(parts) {
    var n = 0, i;
    for (i = 0; i < parts.length; i++) n += parts[i].length;
    var out = new Uint8Array(n), o = 0;
    for (i = 0; i < parts.length; i++) { out.set(parts[i], o); o += parts[i].length; }
    return out;
  }
  function fmt(n) { var r = Math.round(n * 10000) / 10000; return String(Object.is(r, -0) || !isFinite(r) ? 0 : r); }
  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }
  function clip(s, n) { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; }

  function isRef(o) { return o instanceof P().PDFRef; }
  function isDict(o) { return o instanceof P().PDFDict; }
  function isArr(o) { return o instanceof P().PDFArray; }
  function isStream(o) { return o instanceof P().PDFStream; }
  function isName(o) { return o instanceof P().PDFName; }
  function isNum(o) { return o instanceof P().PDFNumber; }
  function N(n) { return P().PDFName.of(n); }
  function nameOf(o) { return isName(o) ? o.decodeText() : null; }
  function dictOf(o) { return isStream(o) ? o.dict : isDict(o) ? o : null; }
  function deref(ctx, o) { var g = 0; while (isRef(o) && g++ < 32) o = ctx.lookup(o); return o; }
  function getRaw(d, key) { d = dictOf(d); if (!d) return undefined; try { return d.get(N(key)); } catch (e) { return undefined; } }
  function get(ctx, d, key) { return deref(ctx, getRaw(deref(ctx, d), key)); }
  function numOf(o, dflt) { return isNum(o) ? o.asNumber() : dflt; }
  function arr(ctx, o) { o = deref(ctx, o); if (!isArr(o)) return []; var out = []; for (var i = 0; i < o.size(); i++) out.push(o.get(i)); return out; }
  function nums(ctx, o) { return arr(ctx, o).map(function (x) { return numOf(deref(ctx, x), 0); }); }

  function toBytes(input) {
    if (input == null) return Promise.reject(new Error('No file'));
    if (input instanceof Uint8Array) return Promise.resolve(input.slice(0));
    if (input instanceof ArrayBuffer) return Promise.resolve(new Uint8Array(input.slice(0)));
    if (ArrayBuffer.isView(input)) return Promise.resolve(new Uint8Array(input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength)));
    if (input && input._bytes instanceof Uint8Array) return Promise.resolve(input._bytes.slice(0));
    if (typeof Blob !== 'undefined' && input instanceof Blob) return input.arrayBuffer().then(function (b) { return new Uint8Array(b); });
    return Promise.reject(new Error('Expected PDF bytes'));
  }
  function ready() {
    if (LE.pdf && LE.pdf.ready) return LE.pdf.ready();
    if (global.PDFLib && global.pdfjsLib) return Promise.resolve();
    return Promise.reject(new Error('PDF libraries are not loaded'));
  }
  /* pdf.js: always isEvalSupported: false (CVE-2024-4367), no scripting, no XFA. */
  function openJs(bytes) {
    var task = global.pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false, enableXfa: false, disableAutoFetch: true, disableStream: true, useSystemFonts: false, stopAtErrors: false, verbosity: 0 });
    return task.promise;
  }
  async function loadLib(bytes) {
    if (!bytes || !bytes.length) throw new Error('The file is empty');
    if (bytes.length > MAX_BYTES) throw new Error('The file is larger than 200 MB');
    var doc;
    try { doc = await P().PDFDocument.load(bytes.slice(0), { updateMetadata: false, throwOnInvalidObject: false }); }
    catch (e) {
      if (/encrypt/i.test(String(e && e.message))) { var err = new Error('This PDF is locked with a password. Remove the lock first, then edit its text.'); err.code = 'encrypted'; throw err; }
      throw e;
    }
    if (doc.isEncrypted) { var er2 = new Error('This PDF is locked with a password. Remove the lock first, then edit its text.'); er2.code = 'encrypted'; throw er2; }
    return doc;
  }

  /* ---------- streams ---------- */

  function decodeStream(s) {
    if (!isStream(s)) return null;
    try {
      if (s instanceof P().PDFRawStream) {
        var f = s.dict.get(N('Filter'));
        if (!f) return s.getContents();
        return P().decodePDFRawStream(s).decode();
      }
      if (typeof s.getUnencodedContents === 'function') return s.getUnencodedContents();
      return s.getContents();
    } catch (e) { return null; }
  }

  /* ---------- content stream lexer: [{ op, args, start, end }] ---------- */

  var WS = new Uint8Array(256); [0, 9, 10, 12, 13, 32].forEach(function (c) { WS[c] = 1; });
  var DL = new Uint8Array(256); '()<>[]{}/%'.split('').forEach(function (c) { DL[c.charCodeAt(0)] = 1; });
  function lex(b) {
    var n = b.length, i = 0, ops = [], args = [], argStart = -1;
    function skip() { while (i < n) { var c = b[i]; if (WS[c]) { i++; continue; } if (c === 37) { while (i < n && b[i] !== 10 && b[i] !== 13) i++; continue; } break; } }
    function val(depth) {
      if (depth > 48) throw new Error('Content nested too deeply');
      skip();
      if (i >= n) return null;
      var c = b[i], s = i;
      if (c === 47) { i++; while (i < n && !WS[b[i]] && !DL[b[i]]) i++; var raw = latin1(b, s + 1, i); return { t: 'name', v: raw.indexOf('#') >= 0 ? raw.replace(/#([0-9A-Fa-f]{2})/g, function (_, h) { return String.fromCharCode(parseInt(h, 16)); }) : raw }; }
      if (c === 40) {
        i++; var dp = 1, out = [];
        while (i < n) {
          c = b[i++];
          if (c === 92) {
            if (i >= n) break;
            var e = b[i++];
            if (e === 110) out.push(10); else if (e === 114) out.push(13); else if (e === 116) out.push(9);
            else if (e === 98) out.push(8); else if (e === 102) out.push(12);
            else if (e === 13) { if (b[i] === 10) i++; }
            else if (e === 10) { /* continuation */ }
            else if (e >= 48 && e <= 55) { var v = e - 48; for (var k = 0; k < 2 && b[i] >= 48 && b[i] <= 55; k++) v = v * 8 + (b[i++] - 48); out.push(v & 255); }
            else out.push(e);
          } else if (c === 40) { dp++; out.push(c); }
          else if (c === 41) { if (--dp === 0) break; out.push(c); }
          else out.push(c);
        }
        return { t: 's', v: new Uint8Array(out) };
      }
      if (c === 60) {
        if (b[i + 1] === 60) {
          i += 2; var d = {};
          for (var g = 0; g < 100000; g++) { skip(); if (i >= n) break; if (b[i] === 62 && b[i + 1] === 62) { i += 2; break; } var key = val(depth + 1); if (!key) break; var vv = val(depth + 1); if (key.t === 'name') d[key.v] = vv; }
          return { t: 'd', v: d };
        }
        i++; var hx = '';
        while (i < n && b[i] !== 62) { var ch = b[i++]; if (!WS[ch]) hx += String.fromCharCode(ch); }
        i++;
        if (hx.length % 2) hx += '0';
        var hb = new Uint8Array(hx.length / 2);
        for (var h = 0; h < hb.length; h++) hb[h] = parseInt(hx.substr(h * 2, 2), 16) || 0;
        return { t: 's', v: hb, hex: true };
      }
      if (c === 91) {
        i++; var a = [];
        for (var g2 = 0; g2 < 1000000; g2++) { skip(); if (i >= n) break; if (b[i] === 93) { i++; break; } var x = val(depth + 1); if (!x) break; a.push(x); }
        return { t: 'a', v: a };
      }
      if (c === 93 || c === 62 || c === 41 || c === 123 || c === 125) { i++; return { t: 'junk' }; }
      while (i < n && !WS[b[i]] && !DL[b[i]]) i++;
      var w = latin1(b, s, i);
      if (/^[+\-]?(\d+\.?\d*|\.\d+)$/.test(w)) return { t: 'n', v: parseFloat(w) };
      if (/^[+\-]?[\d.]+/.test(w)) return { t: 'n', v: parseFloat(w) || 0 };
      if (w === 'true' || w === 'false') return { t: 'b', v: w === 'true' };
      if (w === 'null') return { t: 'null' };
      return { t: 'op', v: w };
    }
    while (i < n) {
      skip();
      if (i >= n) break;
      var at = i;
      var tok = val(0);
      if (!tok) break;
      if (tok.t !== 'op') { if (argStart < 0) argStart = at; args.push(tok); if (args.length > 4096) { args = []; argStart = -1; } continue; }
      var op = { op: tok.v, args: args, start: argStart >= 0 ? argStart : at, end: i };
      if (tok.v === 'BI') {
        for (var g3 = 0; g3 < 1000; g3++) { var k2 = val(0); if (!k2 || (k2.t === 'op' && k2.v === 'ID')) break; val(0); }
        i++;
        var j = i;
        while (j + 2 < n && !(WS[b[j]] && b[j + 1] === 69 && b[j + 2] === 73 && (j + 3 >= n || WS[b[j + 3]] || DL[b[j + 3]]))) j++;
        i = Math.min(n, j + 3);
        op.end = i;
      }
      ops.push(op);
      if (ops.length > MAX_OPS) throw new Error('Too many drawing commands');
      args = []; argStart = -1;
    }
    return ops;
  }

  /* ---------- fonts ---------- */

  var STD14 = { 'Helvetica': 1, 'Helvetica-Bold': 1, 'Helvetica-Oblique': 1, 'Helvetica-BoldOblique': 1, 'Times-Roman': 1, 'Times-Bold': 1, 'Times-Italic': 1, 'Times-BoldItalic': 1, 'Courier': 1, 'Courier-Bold': 1, 'Courier-Oblique': 1, 'Courier-BoldOblique': 1 };
  var STD_ALIAS = { Arial: 'Helvetica', 'Arial,Bold': 'Helvetica-Bold', 'Arial-BoldMT': 'Helvetica-Bold', ArialMT: 'Helvetica', 'Arial,Italic': 'Helvetica-Oblique', 'Arial-ItalicMT': 'Helvetica-Oblique', 'Arial,BoldItalic': 'Helvetica-BoldOblique', 'Arial-BoldItalicMT': 'Helvetica-BoldOblique', TimesNewRoman: 'Times-Roman', TimesNewRomanPSMT: 'Times-Roman', 'TimesNewRoman,Bold': 'Times-Bold', 'TimesNewRomanPS-BoldMT': 'Times-Bold', 'TimesNewRoman,Italic': 'Times-Italic', 'TimesNewRomanPS-ItalicMT': 'Times-Italic', CourierNew: 'Courier', CourierNewPSMT: 'Courier' };
  var WIN = null;
  var EXTRA_NAMES = { fi: 'fi', fl: 'fl', ff: 'ff', ffi: 'ffi', ffl: 'ffl', dotlessi: 'ı', minus: '−', nbspace: ' ', nonbreakingspace: ' ', sfthyphen: '­', softhyphen: '­', hyphen: '-', middot: '·', Delta: '∆', Omega: 'Ω', mu: 'µ', fraction: '⁄', periodcentered: '·', apostrophe: '\'' };
  function win() {
    if (WIN) return WIN;
    WIN = { c2u: {}, n2u: {}, u2c: {}, c2n: {} };
    var um = P().StandardFontEmbedder.for('Helvetica').encoding.unicodeMappings;
    Object.keys(um).forEach(function (cp) { var m = um[cp]; var ch = String.fromCodePoint(+cp); WIN.c2u[m[0]] = ch; WIN.n2u[m[1]] = ch; WIN.u2c[ch] = m[0]; WIN.c2n[m[0]] = m[1]; });
    Object.keys(EXTRA_NAMES).forEach(function (k) { if (!WIN.n2u[k]) WIN.n2u[k] = EXTRA_NAMES[k]; });
    return WIN;
  }
  function glyphNameUni(name) {
    if (!name) return '';
    var W = win();
    if (W.n2u[name] != null) return W.n2u[name];
    var base = name.split('.')[0];
    if (W.n2u[base] != null) return W.n2u[base];
    var m = /^uni((?:[0-9A-Fa-f]{4})+)$/.exec(base);
    if (m) { var out = ''; for (var i = 0; i < m[1].length; i += 4) out += String.fromCharCode(parseInt(m[1].substr(i, 4), 16)); return out; }
    m = /^u([0-9A-Fa-f]{4,6})$/.exec(base);
    if (m) { try { return String.fromCodePoint(parseInt(m[1], 16)); } catch (e) { return ''; } }
    if (base.indexOf('_') > 0) return base.split('_').map(glyphNameUni).join('');
    if (/^[A-Za-z]$/.test(base)) return base;
    return '';
  }
  function parseToUnicode(bytes) {
    if (!bytes) return null;
    var map = Object.create(null);
    var s = latin1(bytes, 0, Math.min(bytes.length, 2 * 1024 * 1024));
    function hexStr(h) {
      h = h.replace(/\s+/g, '');
      if (h.length <= 2) return h ? String.fromCharCode(parseInt(h, 16)) : '';
      var out = '';
      for (var i = 0; i + 4 <= h.length; i += 4) out += String.fromCharCode(parseInt(h.substr(i, 4), 16));
      return out;
    }
    var m, bc = /beginbfchar([\s\S]*?)endbfchar/g;
    while ((m = bc.exec(s))) { var re = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]*)>/g, x; while ((x = re.exec(m[1]))) map[parseInt(x[1], 16)] = hexStr(x[2]); }
    var br = /beginbfrange([\s\S]*?)endbfrange/g;
    while ((m = br.exec(s))) {
      var re2 = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(<[0-9A-Fa-f]*>|\[[^\]]*\])/g, y;
      while ((y = re2.exec(m[1]))) {
        var lo = parseInt(y[1], 16), hi = parseInt(y[2], 16);
        if (!(hi >= lo) || hi - lo > 65535) continue;
        if (y[3].charAt(0) === '[') {
          var items = y[3].match(/<([0-9A-Fa-f]*)>/g) || [];
          for (var k = 0; k < items.length && lo + k <= hi; k++) map[lo + k] = hexStr(items[k].slice(1, -1));
        } else {
          var base = y[3].slice(1, -1).replace(/\s+/g, '');
          var head = hexStr(base.slice(0, -4)), first = parseInt(base.slice(-4), 16);
          if (base.length <= 2) { head = ''; first = parseInt(base, 16); }
          for (var c = lo; c <= hi && c - lo < 65536; c++) map[c] = head + String.fromCharCode(first + (c - lo));
        }
      }
    }
    return map;
  }

  /* Style hints from a font's name and descriptor, for matching a project font. */
  function styleOf(info) {
    var n = (info.clean || '').replace(/[-_,]/g, ' ');
    var low = n.toLowerCase();
    var mono = /courier|mono|consol|code|menlo|monaco|typewriter|lucida console|fixed/.test(low) || !!(info.flags & 1);
    var serif = !mono && (/times|serif|roman|georgia|garamond|cambria|minion|book antiqua|palatino|baskerville|bodoni|caslon|didot|century|charter|cochin|constantia|merriweather|tinos|lora|caladea|libertine|source serif|noto serif|pt serif|crimson|playfair|spectral|literata/.test(low) || ((info.flags & 2) && !/sans|gothic|grotesk|arial|helvet|verdana|tahoma|calibri|segoe|roboto|inter|lato/.test(low)));
    if (/sans/.test(low)) serif = false;
    var w = info.weight || 400;
    if (/black|heavy|ultra ?bold|extra ?bold/.test(low)) w = Math.max(w, 800);
    else if (/semi ?bold|demi/.test(low)) w = Math.max(w, 600);
    else if (/bold/.test(low) || (info.flags & 262144)) w = Math.max(w, 700);
    else if (/light|thin/.test(low)) w = Math.min(w, 300);
    else if (/medium/.test(low)) w = Math.max(w, 500);
    var italic = /italic|oblique|ital\b|slanted/.test(low) || !!(info.flags & 64) || Math.abs(info.italicAngle || 0) > 3;
    var condensed = /condensed|narrow|compressed/.test(low);
    return { family: mono ? 'mono' : serif ? 'serif' : 'sans', weight: w, bold: w >= 600, italic: italic, condensed: condensed };
  }
  /* The project font that stands in for a PDF font (families from le-fonts.js; metric-compatible where there is one). */
  function matchFont(info) {
    var st = styleOf(info);
    var low = (info.clean || '').toLowerCase();
    var fam;
    if (st.family === 'mono') fam = 'Courier Prime';
    else if (st.family === 'serif') fam = /garamond/.test(low) ? 'EB Garamond' : /georgia|merriweather/.test(low) ? 'Merriweather' : /baskerville/.test(low) ? 'Libre Baskerville' : 'Tinos';
    else fam = /calibri|carlito|lato/.test(low) ? 'Lato' : /roboto/.test(low) ? 'Roboto' : /inter\b/.test(low) ? 'Inter' : /open ?sans/.test(low) ? 'Open Sans' : /montserrat/.test(low) ? 'Montserrat' : 'Arimo';
    return { family: fam, weight: st.bold ? 700 : 400, italic: st.italic, style: st };
  }

  async function fontInfo(ctx, ref, cache) {
    var key = isRef(ref) ? ref.toString() : null;
    if (key && cache.has(key)) return cache.get(key);
    var f = deref(ctx, ref);
    var info = { name: '', clean: '', subtype: '', subset: false, codeLen: 1, widths: new Map(), dw: 1000, missing: 0, std: null, toU: null, c2u: Object.create(null), u2c: Object.create(null),
      embedded: false, editable: false, type3: false, vertical: false, flags: 0, weight: 400, italicAngle: 0, ascent: 0.8, descent: -0.2, used: new Set(), id: key || ('d' + Math.random()) };
    if (isDict(f)) {
      info.subtype = nameOf(get(ctx, f, 'Subtype')) || '';
      info.name = nameOf(get(ctx, f, 'BaseFont')) || '';
      info.subset = /^[A-Z]{6}\+/.test(info.name);
      info.clean = info.name.replace(/^[A-Z]{6}\+/, '');
      var tu = get(ctx, f, 'ToUnicode');
      if (isStream(tu)) { try { info.toU = parseToUnicode(decodeStream(tu)); } catch (e) { info.toU = null; } }
      var desc = null;
      if (info.subtype === 'Type0') {
        var enc = nameOf(get(ctx, f, 'Encoding'));
        var df = deref(ctx, arr(ctx, get(ctx, f, 'DescendantFonts'))[0]);
        info.codeLen = 2;
        info.vertical = enc === 'Identity-V';
        if (isDict(df)) {
          desc = get(ctx, df, 'FontDescriptor');
          info.dw = numOf(get(ctx, df, 'DW'), 1000);
          var w = arr(ctx, get(ctx, df, 'W')).map(function (x) { return deref(ctx, x); });
          for (var i = 0; i < w.length && info.widths.size < 200000;) {
            var a = numOf(w[i], NaN);
            if (!isFinite(a)) break;
            if (isArr(w[i + 1])) { var list = nums(ctx, w[i + 1]); for (var k = 0; k < list.length; k++) info.widths.set(a + k, list[k]); i += 2; }
            else { var b2 = numOf(w[i + 1], NaN), wv = numOf(w[i + 2], 0); if (isFinite(b2) && b2 - a < 70000) for (var c = a; c <= b2; c++) info.widths.set(c, wv); i += 3; }
          }
        }
        info.editable = enc === 'Identity-H' && isDict(df);
        if (info.toU) Object.keys(info.toU).forEach(function (code) { info.c2u[code] = info.toU[code]; });
      } else {
        info.type3 = info.subtype === 'Type3';
        desc = get(ctx, f, 'FontDescriptor');
        var first = numOf(get(ctx, f, 'FirstChar'), 0);
        var ws = nums(ctx, get(ctx, f, 'Widths'));
        info.missing = numOf(get(ctx, desc, 'MissingWidth'), 0);
        var stdName = STD14[info.clean] ? info.clean : STD_ALIAS[info.clean] || null;
        if (ws.length) { for (var j = 0; j < ws.length; j++) info.widths.set(first + j, ws[j]); }
        else if (stdName) { try { info.std = P().StandardFontEmbedder.for(stdName); } catch (e) { info.std = null; } }
        if (info.type3) {
          var fm = nums(ctx, get(ctx, f, 'FontMatrix'));
          if (fm.length === 6 && ws.length) { info.widths.forEach(function (v, k2) { info.widths.set(k2, v * fm[0] * 1000); }); }
        }
        info.editable = !info.type3 && (ws.length > 0 || !!info.std);
        /* code -> Unicode: base encoding, then Differences, then ToUnicode */
        var W = win();
        var encObj = get(ctx, f, 'Encoding');
        var baseName = isName(encObj) ? nameOf(encObj) : isDict(encObj) ? nameOf(get(ctx, encObj, 'BaseEncoding')) : null;
        var flags = numOf(get(ctx, desc, 'Flags'), 0);
        var symbolic = (flags & 4) && !(flags & 32);
        if (!symbolic || baseName || info.std) {
          for (var code = 0; code < 256; code++) {
            if (W.c2u[code] == null) continue;
            if (baseName === 'MacRomanEncoding' && code > 126) continue;
            info.c2u[code] = W.c2u[code];
          }
        }
        if (isDict(encObj)) {
          var diffs = arr(ctx, get(ctx, encObj, 'Differences')).map(function (x) { return deref(ctx, x); });
          var cur = 0;
          if (diffs.length) info.diffs = true;
          diffs.forEach(function (x) { if (isNum(x)) cur = x.asNumber(); else if (isName(x)) { var u = glyphNameUni(nameOf(x)); if (u) info.c2u[cur] = u; else delete info.c2u[cur]; cur++; } });
        }
        if (info.toU) Object.keys(info.toU).forEach(function (code2) { info.c2u[code2] = info.toU[code2]; });
      }
      if (isDict(desc)) {
        info.embedded = !!(getRaw(desc, 'FontFile') || getRaw(desc, 'FontFile2') || getRaw(desc, 'FontFile3'));
        var ff2 = get(ctx, desc, 'FontFile2');
        if (isStream(ff2)) info.ff2 = ff2;
        if (info.subtype === 'Type0') {
          var dfd = deref(ctx, arr(ctx, get(ctx, f, 'DescendantFonts'))[0]);
          var c2g = get(ctx, dfd, 'CIDToGIDMap');
          if (isStream(c2g)) { var gb = decodeStream(c2g); if (gb) info.cid2gid = gb; }
        }
        info.flags = numOf(get(ctx, desc, 'Flags'), 0);
        info.weight = numOf(get(ctx, desc, 'FontWeight'), 400);
        info.italicAngle = numOf(get(ctx, desc, 'ItalicAngle'), 0);
        var asc = numOf(get(ctx, desc, 'Ascent'), 0), dsc = numOf(get(ctx, desc, 'Descent'), 0);
        if (asc > 300 && asc < 1500) info.ascent = asc / 1000;
        if (dsc < -50 && dsc > -800) info.descent = dsc / 1000;
      }
      if (info.std) info.embedded = false;
      /* Unicode -> code: prefer codes that have a glyph */
      Object.keys(info.c2u).forEach(function (code) {
        var u = info.c2u[code];
        if (!u) return;
        var prev = info.u2c[u];
        if (prev == null || (!hasGlyph(info, +prev) && hasGlyph(info, +code))) info.u2c[u] = +code;
      });
    }
    if (key) cache.set(key, info);
    return info;
  }
  function glyphWidth(info, code) {
    if (info.widths.has(code)) return info.widths.get(code);
    if (info.std) { var nm = win().c2n[code]; if (nm) { try { return info.std.font.getWidthOfGlyph(nm) || 0; } catch (e) { return 500; } } return 0; }
    if (info.codeLen === 2) return info.dw;
    return info.missing || 0;
  }
  /* Is there a glyph for this code we may draw? Subset fonts only carry the glyphs the document used. */
  function hasGlyph(info, code) {
    if (info.std) return win().c2n[code] != null;
    if (info.used.has(code)) return true;
    if (info.codeLen === 2) {
      if (!(info.toU && info.toU[code] != null)) return false;
      var fk2 = program(info);
      if (fk2) { var gid = info.cid2gid ? (info.cid2gid[code * 2] << 8 | info.cid2gid[code * 2 + 1]) : code; return gid > 0 && gid < fk2.numGlyphs && drawable(fk2, gid, info.c2u[code]); }
      return true;
    }
    var w = info.widths.get(code);
    if (!(w > 0)) return false;
    var fk = program(info);
    if (fk) {
      var u = info.c2u[code], g = null;
      try { if (u) g = fk.glyphForCodePoint(u.codePointAt(0)); if ((!g || !g.id) && code < 256) g = fk.glyphForCodePoint(0xF000 + code); } catch (e) { g = null; }
      return !!(g && g.id) && drawable(fk, g.id, u);
    }
    if (info.subset) return !!(info.toU && info.toU[code] != null);
    return true;
  }
  /* The embedded TrueType program, parsed once with fontkit (only for subset fonts, where a glyph may be absent). */
  function program(info) {
    if (info.fk !== undefined) return info.fk;
    info.fk = null;
    if (!info.subset || !info.ff2 || !global.fontkit) return null;
    try { var b = decodeStream(info.ff2); if (b && b.length < 30 * 1024 * 1024) info.fk = global.fontkit.create(b); } catch (e) { info.fk = null; }
    return info.fk;
  }
  function drawable(fk, gid, u) {
    if (u === ' ' || u === ' ') return true;
    try { var gl = fk.getGlyph(gid); return !!(gl && gl.path && gl.path.commands && gl.path.commands.length); } catch (e) { return true; }
  }
  function uniOf(info, code) { var u = info.c2u[code]; return u == null ? '' : u; }
  function codesOf(info, bytes) {
    var out = [];
    if (info.codeLen === 2) { for (var i = 0; i + 1 < bytes.length; i += 2) out.push(bytes[i] * 256 + bytes[i + 1]); }
    else for (var j = 0; j < bytes.length; j++) out.push(bytes[j]);
    return out;
  }
  function hexCodes(codes, len) {
    var s = '<';
    for (var i = 0; i < codes.length; i++) { var h = codes[i].toString(16); while (h.length < len * 2) h = '0' + h; s += h; }
    return s + '>';
  }
  /* Codes for a string in this font (greedy, ligatures from ToUnicode allowed), or null when a glyph is missing. */
  function encodeIn(info, text) {
    var out = [];
    var chars = Array.from(text);
    for (var i = 0; i < chars.length;) {
      var done = false;
      for (var L = 3; L >= 1 && !done; L--) {
        if (i + L > chars.length) continue;
        var s = chars.slice(i, i + L).join('');
        var c = info.u2c[s];
        if (c != null && hasGlyph(info, c)) { out.push({ ch: s, code: c }); i += L; done = true; }
      }
      if (!done) {
        if (chars[i] === ' ' || chars[i] === ' ') { out.push({ ch: ' ', code: null }); i++; continue; }
        return null;
      }
    }
    return out;
  }

  /* ---------- geometry ---------- */

  function mul(m, n) { return [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]]; }
  function apply(m, x, y) { return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
  function argNums(args) { return args.map(function (a) { return a && a.t === 'n' ? a.v : 0; }); }

  /* The page's view box and the pdf.js viewport transform at scale 1 (user space -> top-left points, rotation applied). */
  function viewOf(ctx, node) {
    function inh(key) { var n = node, g = 0; while (n && g++ < 64) { var v = n.get(N(key)); if (v) return deref(ctx, v); n = deref(ctx, n.get(N('Parent'))); } return undefined; }
    var mb = nums(ctx, inh('MediaBox')); if (mb.length !== 4) mb = [0, 0, 612, 792];
    mb = [Math.min(mb[0], mb[2]), Math.min(mb[1], mb[3]), Math.max(mb[0], mb[2]), Math.max(mb[1], mb[3])];
    var cb = nums(ctx, inh('CropBox')), box = mb;
    if (cb.length === 4) {
      cb = [Math.min(cb[0], cb[2]), Math.min(cb[1], cb[3]), Math.max(cb[0], cb[2]), Math.max(cb[1], cb[3])];
      var ib = [Math.max(cb[0], mb[0]), Math.max(cb[1], mb[1]), Math.min(cb[2], mb[2]), Math.min(cb[3], mb[3])];
      if (ib[2] > ib[0] && ib[3] > ib[1]) box = ib;
    }
    var rot = numOf(inh('Rotate'), 0);
    rot = ((Math.round(rot / 90) * 90) % 360 + 360) % 360;
    var cx = (box[2] + box[0]) / 2, cy = (box[3] + box[1]) / 2, A, B, C, D;
    if (rot === 90) { A = 0; B = 1; C = 1; D = 0; } else if (rot === 180) { A = -1; B = 0; C = 0; D = 1; } else if (rot === 270) { A = 0; B = -1; C = -1; D = 0; } else { A = 1; B = 0; C = 0; D = -1; }
    var ox, oy, w, h;
    if (A === 0) { ox = Math.abs(cy - box[1]); oy = Math.abs(cx - box[0]); w = box[3] - box[1]; h = box[2] - box[0]; }
    else { ox = Math.abs(cx - box[0]); oy = Math.abs(cy - box[1]); w = box[2] - box[0]; h = box[3] - box[1]; }
    var t = [A, B, C, D, ox - A * cx - C * cy, oy - B * cx - D * cy];
    var det = t[0] * t[3] - t[1] * t[2];
    var inv = [t[3] / det, -t[1] / det, -t[2] / det, t[0] / det, (t[2] * t[5] - t[3] * t[4]) / det, (t[1] * t[4] - t[0] * t[5]) / det];
    return { box: box, rot: rot, w: w, h: h, t: t, inv: inv };
  }

  /* ---------- reading a page: every glyph with its operator, position and style ---------- */

  function freshState() { return { ctm: [1, 0, 0, 1, 0, 0], fill: { op: 'g', v: [0] }, stroke: { op: 'G', v: [0] }, lw: 1, font: null, fontName: null, size: 0, tc: 0, tw: 0, th: 1, tl: 0, rise: 0, tr: 0 }; }
  function copyState(s) { var o = Object.assign({}, s); o.ctm = s.ctm.slice(); return o; }

  async function readPage(ctx, node, fontCache) {
    var env = { ctx: ctx, fonts: fontCache, glyphs: [], ops: null, bytes: null, problems: [], streamRefs: [], formUse: 0 };
    var contents = node.get(N('Contents'));
    var c = deref(ctx, contents);
    var list = [];
    if (isArr(c)) { for (var i = 0; i < c.size(); i++) { list.push(c.get(i)); } }
    else if (contents) list.push(contents);
    var parts = [];
    for (var k = 0; k < list.length; k++) {
      var s = deref(ctx, list[k]);
      if (isRef(list[k])) env.streamRefs.push(list[k]);
      if (!isStream(s)) continue;
      var b = decodeStream(s);
      if (b == null) { env.problems.push('A drawing stream could not be read'); env.unreadable = true; continue; }
      parts.push(b); parts.push(te('\n'));
    }
    env.bytes = concat(parts);
    env.res = deref(ctx, node.Resources ? node.Resources() : get(ctx, node, 'Resources'));
    await interpret(env, env.bytes, env.res, freshState(), 0, false);
    return env;
  }

  async function interpret(env, bytes, res, st, depth, inForm) {
    var ctx = env.ctx, ops;
    try { ops = lex(bytes); } catch (e) { env.problems.push(e.message); env.unreadable = true; return; }
    if (!inForm) env.ops = ops;
    var stack = [], tm = [1, 0, 0, 1, 0, 0], tlm = [1, 0, 0, 1, 0, 0];
    for (var oi = 0; oi < ops.length; oi++) {
      if ((oi & 8191) === 8191) await tick();
      var o = ops[oi], a = o.args, op = o.op, v;
      switch (op) {
        case 'q': if (stack.length < 256) stack.push(copyState(st)); break;
        case 'Q': if (stack.length) st = stack.pop(); break;
        case 'cm': v = argNums(a); if (v.length === 6) st.ctm = mul(v, st.ctm); break;
        case 'w': st.lw = argNums(a)[0] || 0; break;
        case 'g': st.fill = { op: 'g', v: argNums(a) }; break;
        case 'rg': st.fill = { op: 'rg', v: argNums(a) }; break;
        case 'k': st.fill = { op: 'k', v: argNums(a) }; break;
        case 'G': st.stroke = { op: 'G', v: argNums(a) }; break;
        case 'RG': st.stroke = { op: 'RG', v: argNums(a) }; break;
        case 'K': st.stroke = { op: 'K', v: argNums(a) }; break;
        case 'cs': st.fill = { op: 'cs', cs: a[0] && a[0].t === 'name' ? a[0].v : 'DeviceGray', v: [0] }; break;
        case 'CS': st.stroke = { op: 'CS', cs: a[0] && a[0].t === 'name' ? a[0].v : 'DeviceGray', v: [0] }; break;
        case 'sc': case 'scn':
          st.fill = { op: st.fill.op === 'cs' ? 'cs' : st.fill.op, cs: st.fill.cs, v: argNums(a.filter(function (x) { return x.t === 'n'; })), pat: (a.length && a[a.length - 1].t === 'name') ? a[a.length - 1].v : null, scn: true };
          if (st.fill.op !== 'cs') st.fill.op = st.fill.v.length === 4 ? 'k' : st.fill.v.length === 3 ? 'rg' : 'g';
          break;
        case 'SC': case 'SCN': st.stroke = { op: st.stroke.op, cs: st.stroke.cs, v: argNums(a.filter(function (x) { return x.t === 'n'; })), pat: (a.length && a[a.length - 1].t === 'name') ? a[a.length - 1].v : null, scn: true }; break;
        case 'gs':
          if (a[0] && a[0].t === 'name') {
            var gsd = get(ctx, get(ctx, res, 'ExtGState'), a[0].v);
            var gf = get(ctx, gsd, 'Font');
            if (isArr(gf)) { st.font = await fontInfo(ctx, gf.get(0), env.fonts); st.fontName = null; st.size = numOf(deref(ctx, gf.get(1)), st.size); }
            var lw = get(ctx, gsd, 'LW'); if (isNum(lw)) st.lw = lw.asNumber();
          }
          break;
        case 'BT': tm = [1, 0, 0, 1, 0, 0]; tlm = [1, 0, 0, 1, 0, 0]; break;
        case 'Tf':
          if (a[0] && a[0].t === 'name') {
            var fr = getRaw(get(ctx, res, 'Font'), a[0].v);
            st.font = fr ? await fontInfo(ctx, fr, env.fonts) : null;
            st.fontName = a[0].v;
          }
          st.size = a[1] && a[1].t === 'n' ? a[1].v : 0;
          break;
        case 'Tc': st.tc = argNums(a)[0] || 0; break;
        case 'Tw': st.tw = argNums(a)[0] || 0; break;
        case 'Tz': st.th = (a[0] && a[0].t === 'n' ? a[0].v : 100) / 100; break;
        case 'TL': st.tl = argNums(a)[0] || 0; break;
        case 'Ts': st.rise = argNums(a)[0] || 0; break;
        case 'Tr': st.tr = argNums(a)[0] || 0; break;
        case 'Td': v = argNums(a); tlm = mul([1, 0, 0, 1, v[0] || 0, v[1] || 0], tlm); tm = tlm.slice(); break;
        case 'TD': v = argNums(a); st.tl = -(v[1] || 0); tlm = mul([1, 0, 0, 1, v[0] || 0, v[1] || 0], tlm); tm = tlm.slice(); break;
        case 'Tm': v = argNums(a); if (v.length === 6) { tlm = v.slice(); tm = v.slice(); } break;
        case 'T*': tlm = mul([1, 0, 0, 1, 0, -st.tl], tlm); tm = tlm.slice(); break;
        case 'Tj': case 'TJ': case '\'': case '"':
          if (op === '\'' || op === '"') {
            if (op === '"') { var aw = argNums(a); st.tw = aw[0] || 0; st.tc = aw[1] || 0; }
            tlm = mul([1, 0, 0, 1, 0, -st.tl], tlm); tm = tlm.slice();
          }
          tm = show(env, oi, op, a, st, tm, inForm);
          break;
        case 'Do':
          if (a[0] && a[0].t === 'name' && depth < 6) {
            var xr = getRaw(get(ctx, res, 'XObject'), a[0].v);
            var xo = deref(ctx, xr);
            if (isStream(xo) && nameOf(get(ctx, xo, 'Subtype')) === 'Form') {
              var fbytes = decodeStream(xo);
              if (fbytes) {
                var inner = copyState(st);
                var fm2 = nums(ctx, get(ctx, xo, 'Matrix'));
                if (fm2.length === 6) inner.ctm = mul(fm2, st.ctm);
                await interpret(env, fbytes, get(ctx, xo, 'Resources') || res, inner, depth + 1, true);
              }
            }
          }
          break;
        default: break;
      }
    }
  }

  /* One text-showing operator: a record per glyph with its code, text, advance and style. */
  function show(env, oi, op, a, st, tm, inForm) {
    var info = st.font;
    var parts = [];
    if (op === 'TJ') { var list = a[0] && a[0].t === 'a' ? a[0].v : []; list.forEach(function (x) { if (x.t === 's') parts.push(x.v); else if (x.t === 'n') parts.push(x.v); }); }
    else { var s = a[a.length - 1]; if (s && s.t === 's') parts.push(s.v); }
    if (!info) { return tm; }
    var M = mul(tm, st.ctm);
    var tfs = st.size, th = st.th, x = 0, k = 0;
    var style = { info: info, fontName: st.fontName, tfs: tfs, th: th, tc: st.tc, tw: st.tw, rise: st.rise, tr: st.tr, fill: st.fill, stroke: st.stroke, lw: st.lw, ctm: st.ctm, M: M };
    var scale = 1;
    for (var p = 0; p < parts.length; p++) {
      var part = parts[p];
      if (typeof part === 'number') { x -= part / 1000 * tfs * th; continue; }
      var codes = codesOf(info, part);
      for (var c = 0; c < codes.length; c++) {
        var code = codes[c];
        var w = glyphWidth(info, code) / 1000 * scale;
        var adv = (w * tfs + st.tc + (info.codeLen === 1 && code === 32 ? st.tw : 0)) * th;
        info.used.add(code);
        env.glyphs.push({ op: oi, k: k++, code: code, uni: uniOf(info, code), w: w, x: x, adv: adv, s: style, inForm: inForm, opName: op });
        x += adv;
      }
    }
    return mul([1, 0, 0, 1, x, 0], tm);
  }

  /* User-space metrics of a glyph. */
  function gm(g) {
    if (g._m) return g._m;
    var M = g.s.M;
    var kx = Math.hypot(M[0], M[1]) || 1, ky = Math.hypot(M[2], M[3]) || 1;
    var ux = [M[0] / kx, M[1] / kx];
    var det = M[0] * M[3] - M[1] * M[2];
    var uy = det >= 0 ? [-ux[1], ux[0]] : [ux[1], -ux[0]];
    var o = apply(M, g.x, 0);
    var size = Math.abs(g.s.tfs) * ky;
    var wUser = g.w * g.s.tfs * g.s.th * kx;
    var advUser = g.adv * kx;
    var rise = g.s.rise * ky;
    g._m = { o: o, ux: ux, uy: uy, kx: kx, ky: ky, size: size, wUser: wUser, advUser: advUser, rise: rise, angle: Math.atan2(ux[1], ux[0]) };
    return g._m;
  }
  function glyphCenter(g) {
    var m = gm(g);
    var w = Math.max(m.wUser, m.size * 0.2);
    return [m.o[0] + m.ux[0] * w / 2 + m.uy[0] * (m.size * 0.3 + m.rise), m.o[1] + m.ux[1] * w / 2 + m.uy[1] * (m.size * 0.3 + m.rise)];
  }
  function inRects(rects, x, y) {
    for (var i = 0; i < rects.length; i++) { var r = rects[i]; if (x >= r.x - 0.75 && x <= r.x + r.w + 0.75 && y >= r.y - 0.75 && y <= r.y + r.h + 0.75) return true; }
    return false;
  }

  /* ---------- a paragraph as tokens: glyphs, gaps that read as spaces, and line joins ---------- */

  function buildPara(glyphs) {
    if (!glyphs.length) return null;
    /* the largest group with one direction */
    var byAngle = {};
    glyphs.forEach(function (g) { var a = Math.round(gm(g).angle * 180 / Math.PI * 2) / 2; (byAngle[a] = byAngle[a] || []).push(g); });
    var best = Object.keys(byAngle).sort(function (a, b) { return byAngle[b].length - byAngle[a].length; })[0];
    var gs = byAngle[best];
    var ref = gm(gs[0]);
    var ux = ref.ux, uy = ref.uy;
    function along(p) { return p[0] * ux[0] + p[1] * ux[1]; }
    function across(p) { return p[0] * uy[0] + p[1] * uy[1]; }
    var lines = [];
    gs.forEach(function (g) {
      var m = gm(g);
      var c = across(m.o), aStart = along(m.o);
      g._a = aStart; g._c = c;
      var line = null;
      for (var i = 0; i < lines.length; i++) if (Math.abs(lines[i].c - c) < Math.max(0.35 * m.size, 0.5)) { line = lines[i]; break; }
      if (!line) { line = { c: c, glyphs: [], size: m.size }; lines.push(line); }
      line.glyphs.push(g);
      line.size = Math.max(line.size, m.size);
    });
    lines.sort(function (a, b) { return b.c - a.c; });
    var tokens = [];
    lines.forEach(function (L, li) {
      L.glyphs.sort(function (a, b) { return a._a - b._a || a.op - b.op || a.k - b.k; });
      L.start = L.glyphs[0]._a;
      var last = L.glyphs[L.glyphs.length - 1];
      L.end = last._a + Math.max(gm(last).advUser, gm(last).wUser);
      L.first = tokens.length;
      var prevEnd = null, prevCh = '';
      L.glyphs.forEach(function (g) {
        var m = gm(g);
        if (prevEnd != null) {
          var gap = g._a - prevEnd;
          if (gap > 0.2 * m.size && prevCh !== ' ' && g.uni !== ' ') tokens.push({ kind: 'gap', ch: ' ', width: gap, line: li, a: prevEnd });
        }
        tokens.push({ kind: 'glyph', ch: g.uni || '�', g: g, width: m.advUser, line: li, a: g._a });
        prevEnd = g._a + m.advUser; prevCh = g.uni;
      });
      L.last = tokens.length - 1;
      if (li < lines.length - 1) {
        var endCh = tokens[tokens.length - 1].ch;
        tokens.push({ kind: 'break', ch: /[-­\s]$/.test(endCh) ? '' : ' ', width: 0, line: li, a: L.end });
      }
    });
    var text = '', offs = [];
    tokens.forEach(function (t) { offs.push(text.length); text += t.ch; });
    /* alignment and box */
    var left = Math.min.apply(null, lines.map(function (l) { return l.start; }));
    var right = Math.max.apply(null, lines.map(function (l) { return l.end; }));
    var align = 'left';
    if (lines.length > 1) {
      var tol = Math.max(1, ref.size * 0.15);
      var starts = lines.map(function (l) { return l.start; }), ends = lines.map(function (l) { return l.end; });
      var sameStart = starts.slice(1).every(function (s) { return Math.abs(s - starts[1]) < tol; }) && Math.abs(starts[0] - starts[1]) < ref.size * 3;
      var sameEnd = ends.slice(0, -1).every(function (e) { return Math.abs(e - right) < tol; });
      var mids = lines.map(function (l) { return (l.start + l.end) / 2; });
      var sameMid = mids.every(function (m) { return Math.abs(m - mids[0]) < tol; });
      if (sameStart && sameEnd && lines.length > 2) align = 'justify';
      else if (sameStart) align = 'left';
      else if (sameMid) align = 'center';
      else if (lines.every(function (l) { return Math.abs(l.end - right) < tol; })) align = 'right';
    }
    var leading = lines.length > 1 ? (lines[0].c - lines[lines.length - 1].c) / (lines.length - 1) : ref.size * 1.2;
    return { glyphs: gs, lines: lines, tokens: tokens, text: text, offs: offs, ux: ux, uy: uy, left: left, right: right, align: align, leading: leading, size: ref.size, along: along, across: across, ref: gs[0] };
  }

  /* The style most of the paragraph uses. */
  function dominant(para) {
    var count = new Map();
    para.glyphs.forEach(function (g) { if (g.uni === ' ') return; var k = g.s; count.set(k, (count.get(k) || 0) + 1); });
    var best = null, n = -1;
    count.forEach(function (v, k) { if (v > n) { n = v; best = k; } });
    return best || para.glyphs[0].s;
  }
  function colorOf(fill) {
    if (!fill) return [0, 0, 0];
    var v = fill.v || [0];
    if (fill.op === 'rg' || (fill.op === 'cs' && v.length === 3)) return [v[0], v[1], v[2]].map(function (x) { return Math.max(0, Math.min(1, x || 0)); });
    if (fill.op === 'k' || (fill.op === 'cs' && v.length === 4)) return [(1 - v[0]) * (1 - v[3]), (1 - v[1]) * (1 - v[3]), (1 - v[2]) * (1 - v[3])];
    var g = Math.max(0, Math.min(1, v[0] || 0));
    return [g, g, g];
  }
  function colorOps(fill, stroke) {
    var out = '';
    function one(c, isStroke) {
      if (!c) return '';
      if (c.op === 'cs' || c.op === 'CS') return '/' + c.cs + (isStroke ? ' CS ' : ' cs ') + c.v.map(fmt).join(' ') + (c.pat ? ' /' + c.pat : '') + (isStroke ? ' SCN ' : ' scn ');
      var v = (c.v || [0]).map(fmt).join(' ');
      if (c.op === 'rg' || c.op === 'RG') return v + (isStroke ? ' RG ' : ' rg ');
      if (c.op === 'k' || c.op === 'K') return v + (isStroke ? ' K ' : ' k ');
      return v + (isStroke ? ' G ' : ' g ');
    }
    out += one(fill, false);
    if (stroke) out += one(stroke, true);
    return out;
  }
  function rgbOps(rgb) { return rgb.map(fmt).join(' ') + ' rg '; }

  /* ---------- removing glyphs: the operator is rewritten, advances kept ---------- */

  function rewriteOp(env, oi, glyphs, removed) {
    var o = env.ops[oi];
    var gl = glyphs.filter(function (g) { return g.op === oi && !g.inForm; }).sort(function (a, b) { return a.k - b.k; });
    if (!gl.length) return null;
    var info = gl[0].s.info, len = info.codeLen, tfs = gl[0].s.tfs, th = gl[0].s.th;
    if (!tfs || !th) return null;
    var prefix = '';
    if (o.op === '\'') prefix = 'T* ';
    if (o.op === '"') { var aw = argNums(o.args); prefix = fmt(aw[0] || 0) + ' Tw ' + fmt(aw[1] || 0) + ' Tc T* '; }
    var parts = o.op === 'TJ' ? (o.args[0] && o.args[0].t === 'a' ? o.args[0].v : []) : [o.args[o.args.length - 1]];
    var outArr = [], pending = [], gap = 0, gi = 0;
    function flush() { if (pending.length) { outArr.push(hexCodes(pending, len)); pending = []; } }
    for (var p = 0; p < parts.length; p++) {
      var part = parts[p];
      if (!part) continue;
      if (part.t === 'n') { flush(); gap += part.v; continue; }
      if (part.t !== 's') continue;
      var codes = codesOf(info, part.v);
      for (var c = 0; c < codes.length; c++) {
        var g = gl[gi++];
        if (!g) return null;
        if (!removed.has(g)) { if (gap) { flush(); outArr.push(fmt(gap)); gap = 0; } pending.push(codes[c]); }
        else { flush(); gap -= g.adv * 1000 / (tfs * th); }
      }
    }
    flush();
    if (gap) outArr.push(fmt(gap));
    return { start: o.start, end: o.end, text: outArr.length ? prefix + '[' + outArr.join(' ') + '] TJ' : prefix.trim() };
  }

  /* ---------- layout ---------- */

  /* A run style for new text: either the PDF's own font (orig) or an embedded project font (proj). */
  function origStyle(s, over) {
    var m = gm({ s: s, x: 0, w: 0, adv: 0 });
    return { kind: 'orig', s: s, info: s.info, fontName: s.fontName, size: (over && over.size) || m.size, scale: (over && over.size) ? over.size / m.size : 1, kx: m.kx, ky: m.ky, th: s.th, tc: s.tc, tw: s.tw, rise: s.rise * m.ky, tr: s.tr, color: over && over.color ? over.color : null, fill: s.fill, stroke: s.stroke, lw: s.lw };
  }
  function measureNew(style, unit) {
    /* unit: { ch, code } for orig; { ch } for proj. Returns the user-space advance. */
    if (style.kind === 'proj') {
      if (unit.ch === ' ' && style.spaceW != null) return style.spaceW;
      try { return style.font.widthOfTextAtSize(unit.ch, style.size); } catch (e) { return style.size * 0.5; }
    }
    if (unit.code == null) return style.size * 0.25 * style.th * style.kx / style.ky;
    var w = glyphWidth(style.info, unit.code) / 1000;
    var sp = style.info.codeLen === 1 && unit.code === 32 ? style.tw : 0;
    return (w * style.size / style.ky * style.th + (style.tc + sp) * style.th * style.scale) * style.kx;
  }

  /* Lays out units [{ ch, code, adv, style, kept, g, gap, hard }] from a start position on line slots. */
  function layout(para, units, opts) {
    var lines = para.lines;
    var startLine = opts.startLine, startA = opts.startA;
    var single = lines.length === 1 && !opts.wrapAlways;
    var right = opts.right != null ? opts.right : para.right;
    var out = [], cur = null, li = startLine;
    function slot(i) {
      if (i < lines.length) return { c: lines[i].c, start: i === startLine ? startA : (opts.keepIndent ? lines[i].start : (para.align === 'left' || para.align === 'justify' ? lines[Math.min(i, lines.length - 1)].start : para.left)) };
      var lastC = lines[lines.length - 1].c;
      return { c: lastC - para.leading * (i - lines.length + 1), start: para.align === 'left' || para.align === 'justify' ? lines[lines.length - 1].start : para.left, extra: true };
    }
    function newLine() { var s = slot(li); cur = { index: li, c: s.c, start: s.start, units: [], width: 0, extra: !!s.extra }; out.push(cur); li++; }
    newLine();
    /* a list item's wrapped lines hang under its text, not under its marker (opts.hang: the marker's width) */
    var itemStart = cur.start;
    /* words: runs of non-space units; spaces attach after */
    var i = 0;
    while (i < units.length) {
      var u = units[i];
      if (u.hard) { newLine(); itemStart = cur.start; i++; continue; }
      if (u.space) { cur.units.push(u); cur.width += u.adv; i++; continue; }
      var j = i, ww = 0;
      while (j < units.length && !units[j].space && !units[j].hard) { ww += units[j].adv; j++; }
      var limit = right - cur.start + 0.5;
      if (!single && cur.units.length && cur.width + ww > limit) {
        /* drop trailing spaces of the line */
        while (cur.units.length && cur.units[cur.units.length - 1].space) { var sp = cur.units.pop(); cur.width -= sp.adv; sp.dropped = true; }
        newLine();
        if (opts.hang > 0) cur.start = Math.max(cur.start, itemStart + opts.hang);
      }
      for (var k = i; k < j; k++) { cur.units.push(units[k]); cur.width += units[k].adv; }
      i = j;
    }
    while (cur.units.length && cur.units[cur.units.length - 1].space) { var sp2 = cur.units.pop(); cur.width -= sp2.adv; sp2.dropped = true; }
    return out;
  }

  /* Content to draw the laid-out lines. fontRes(style) gives the resource name for a proj font. */
  function emitLines(para, laid, opts) {
    var ux = para.ux, uy = para.uy, s = '';
    var lastLine = laid.length - 1;
    laid.forEach(function (L, idx) {
      if (!L.units.length) return;
      var startA = L.start;
      var width = L.width;
      var align = opts.align || para.align;
      var avail = (opts.right != null ? opts.right : para.right) - (L.index === opts.startLine ? opts.lineLeft : L.start);
      var extraPerSpace = 0;
      if (align === 'center' && opts.relayFromLineStart) startA = para.left + ((para.right - para.left) - width) / 2;
      else if (align === 'right' && opts.relayFromLineStart) startA = para.right - width;
      else if (align === 'justify' && idx < lastLine && !L.extra) {
        var spaces = L.units.filter(function (u) { return u.space; }).length;
        var gapW = avail - width;
        if (spaces && gapW > 0 && gapW < para.size * 3 * spaces) extraPerSpace = gapW / spaces;
      }
      var org = [ux[0] * startA + uy[0] * L.c, ux[1] * startA + uy[1] * L.c];
      /* the line's text matrix: the first unit's skew, normalised to its vertical scale */
      var first = L.units[0].style;
      var Tm;
      if (first.kind === 'orig') { var M = first.s.M; Tm = [M[0] / first.ky, M[1] / first.ky, M[2] / first.ky, M[3] / first.ky, org[0], org[1]]; }
      else Tm = [ux[0], ux[1], uy[0], uy[1], org[0], org[1]];
      var tmx = Math.hypot(Tm[0], Tm[1]) || 1;
      s += 'BT\n' + Tm.map(fmt).join(' ') + ' Tm\n';
      var curKey = null, arrParts = [], pend = [], len = 1, curSize = 1, curTh = 1;
      /* where each unit lands along the line (user space), for underline, strike and highlight */
      var pos = startA;
      function flushHex() { if (pend.length) { arrParts.push(pend.join('')); pend = []; } }
      function flushTJ() { flushHex(); if (arrParts.length) s += '[' + arrParts.join(' ') + '] TJ\n'; arrParts = []; }
      L.units.forEach(function (u) {
        var st = u.style;
        /* letter spacing (lsUser, user space per glyph) is carried by Tc */
        var ls = st.lsUser || 0;
        var key = st.kind === 'orig' ? ['o', st.info.std && !st.info.toU && !st.info.diffs ? 'std:' + st.info.name : st.info.id, fmt(st.size), fmt(st.th), fmt(st.rise), st.tr, JSON.stringify(st.color || st.fill), JSON.stringify(st.stroke), fmt(ls)].join('|') : ['p', st.res, fmt(st.size), JSON.stringify(st.color), fmt(st.rise || 0), fmt(ls)].join('|');
        if (u.code != null || u.hex) {
          if (key !== curKey) {
            flushTJ();
            curKey = key;
            if (st.kind === 'orig') {
              curSize = st.size; curTh = st.th; len = st.info.codeLen;
              s += '/' + st.fontName + ' ' + fmt(st.size) + ' Tf ' + fmt(st.th * 100) + ' Tz ' + fmt(st.rise) + ' Ts ' + st.tr + ' Tr ' + fmt(ls / ((st.th || 1) * tmx)) + ' Tc 0 Tw ';
              s += st.color ? rgbOps(st.color) : colorOps(st.fill, st.tr && st.tr !== 3 && st.tr !== 7 ? st.stroke : null);
              if (st.tr === 1 || st.tr === 2 || st.tr === 5 || st.tr === 6) s += fmt(st.lw || 1) + ' w ';
              s += '\n';
            } else {
              curSize = st.size; curTh = 1; len = 2;
              s += '/' + st.res + ' ' + fmt(st.size) + ' Tf 100 Tz ' + fmt(st.rise || 0) + ' Ts 0 Tr ' + fmt(ls / tmx) + ' Tc 0 Tw ' + rgbOps(st.color) + '\n';
            }
          }
          var natural;
          if (u.hex) { pend.push(u.hex); natural = u.natural * tmx + ls; }
          else { pend.push(hexCodes([u.code], len)); natural = glyphWidth(st.info, u.code) / 1000 * curSize * curTh * tmx + ls; }
          var want = u.adv + (u.space ? extraPerSpace : 0);
          var d = want - natural;
          if (Math.abs(d) > 0.001) { flushHex(); arrParts.push(fmt(-d * 1000 / (curSize * curTh * tmx))); }
          u._a0 = pos; pos += want; u._a1 = pos; u._c = L.c;
        } else {
          /* a gap without a glyph */
          var w2 = u.adv + (u.space ? extraPerSpace : 0);
          u._a0 = pos; pos += w2; u._a1 = pos; u._c = L.c;
          if (curKey == null) { s += fmt(w2 / tmx) + ' 0 Td\n'; return; }
          flushHex();
          arrParts.push(fmt(-w2 * 1000 / (curSize * curTh * tmx)));
        }
      });
      flushTJ();
      s += 'ET\n';
    });
    return s;
  }

  /* ---------- planning one edit on a read page ---------- */

  function plan(env, vt, edit, taken) {
    var rects = (edit.rects || []).filter(function (r) { return r && isFinite(r.x) && isFinite(r.y) && r.w > 0 && r.h > 0; });
    var sel = env.glyphs.filter(function (g) {
      if (taken.has(g)) return false;
      var c = glyphCenter(g);
      var v = apply(vt.t, c[0], c[1]);
      return inRects(rects, v[0], v[1]);
    });
    if (!sel.length) return { ok: false, reason: 'No text was found in that place.', empty: true };
    var para = buildPara(sel);
    if (!para) return { ok: false, reason: 'No text was found in that place.', empty: true };
    var removable = !env.unreadable && para.glyphs.every(function (g) { return !g.inForm && g.s.info && g.s.info.editable && !g.s.info.vertical && g.s.fontName && g.s.tfs; });
    var why = '';
    if (!removable) {
      if (para.glyphs.some(function (g) { return g.inForm; })) why = 'The text is inside a drawing the page shares, so it cannot be taken out here.';
      else if (para.glyphs.some(function (g) { return g.s.info && g.s.info.type3; })) why = 'The text uses a drawn (Type 3) font.';
      else if (env.unreadable) why = 'Part of the page could not be read.';
      else why = 'The text uses a font whose letter widths are not known.';
    }
    return { ok: true, para: para, removable: removable, why: why };
  }

  function styleSummary(s) {
    var info = s.info, m = gm({ s: s, x: 0, w: 0, adv: 0 });
    return { name: info.clean || info.name || 'Unnamed font', embedded: info.embedded, subset: info.subset, standard: !!info.std, type: info.subtype, size: Math.round(m.size * 10) / 10, color: colorOf(s.fill), style: styleOf(info) };
  }

  /* Units for new text in a style: null when the PDF font lacks a glyph. */
  function unitsFor(text, style) {
    var out = [];
    var parts = String(text).split('\n');
    for (var pi = 0; pi < parts.length; pi++) {
      if (pi) out.push({ hard: true, ch: '\n', adv: 0 });
      if (style.kind === 'orig') {
        var enc = encodeIn(style.info, parts[pi]);
        if (!enc) return null;
        for (var i = 0; i < enc.length; i++) {
          var e = enc[i];
          var u = { ch: e.ch, code: e.code, style: style, space: e.ch === ' ', fresh: true };
          u.adv = measureNew(style, u);
          out.push(u);
        }
      } else {
        Array.from(parts[pi]).forEach(function (ch) {
          var u2 = { ch: ch, style: style, space: ch === ' ' || ch === ' ', fresh: true };
          u2.adv = measureNew(style, u2);
          if (!u2.space) { try { u2.hex = style.font.encodeText(ch).toString(); } catch (e2) { u2.hex = null; u2.bad = true; } u2.natural = u2.adv; }
          out.push(u2);
        });
      }
    }
    return out;
  }

  /* ---------- the edit itself ---------- */

  async function projStyle(doc, page, info, over, size, rgb) {
    var mf = matchFont(info || { clean: '', flags: 0 });
    var font, family = mf.family, rpt = { warnings: [] };
    var stdFam = mf.style.family === 'serif' ? 'Times' : mf.style.family === 'mono' ? 'Courier' : 'Helvetica';
    try {
      font = LE.pdf && LE.pdf.embedFont ? await LE.pdf.embedFont(doc, mf.family, mf.weight, mf.italic, rpt) : null;
      if (!font) throw new Error('no embedder');
      if (rpt.warnings.length) family = stdFam;
    } catch (e) { font = await doc.embedFont(P().StandardFonts[stdFam === 'Times' ? 'TimesRoman' : stdFam]); family = stdFam; }
    var res = page.node.newFontDictionary('LeEdit', font.ref).decodeText();
    var sp = 0;
    try { sp = font.widthOfTextAtSize(' ', size); } catch (e2) { sp = size * 0.25; }
    return { kind: 'proj', font: font, res: res, size: (over && over.size) || size, color: (over && over.color) || rgb, family: family, weight: mf.weight, italic: mf.italic, spaceW: sp * ((over && over.size) ? over.size / size : 1), th: 1, kx: 1, ky: 1 };
  }

  function bgOf(edit) {
    var b = edit.bg;
    if (Array.isArray(b) && b.length === 3 && b.every(function (x) { return isFinite(x); })) return b.map(function (x) { return Math.max(0, Math.min(1, x > 1 ? x / 255 : x)); });
    return [1, 1, 1];
  }

  /* Applies the edits of one page. Returns { additions, edits: [{ start, end, text }], reports }. */
  async function editPage(doc, page, env, vt, edits, opts) {
    var taken = new Set();
    var removed = new Set();
    var additions = '';
    var inserts = [];
    var reports = [];
    var faces = new Map();
    /* New text goes straight after the text block it replaces (so copy, search and screen readers read it in order),
       under the inverse of the page's transform there; with nothing removed, it goes at the end of the page. */
    function place(gone, draw) {
      if (!draw) return;
      var last = null;
      gone.forEach(function (g) { if (!last || g.op > last.op) last = g; });
      if (last) {
        for (var j = last.op + 1; j < env.ops.length; j++) {
          if (env.ops[j].op === 'ET') {
            var c = last.s.ctm, det = c[0] * c[3] - c[1] * c[2];
            if (Math.abs(det) < 1e-9) break;
            var inv = [c[3] / det, -c[1] / det, -c[2] / det, c[0] / det, (c[2] * c[5] - c[3] * c[4]) / det, (c[1] * c[4] - c[0] * c[5]) / det];
            inserts.push({ start: env.ops[j].end, end: env.ops[j].end, text: '\nq ' + inv.map(fmt).join(' ') + ' cm\n' + draw + 'Q\n' });
            return;
          }
          if (env.ops[j].op === 'BT') break;
        }
      }
      additions += draw;
    }
    for (var ei = 0; ei < edits.length; ei++) {
      var edit = edits[ei];
      var rep = { page: edit.page, method: null, warnings: [], oldText: '', newText: edit.text == null ? '' : String(edit.text) };
      reports.push(rep);
      if (edit.add) { await addOne(doc, page, env, vt, edit, rep, faces); additions += rep._draw || ''; continue; }
      var pl = plan(env, vt, edit, taken);
      if (!pl.ok) { rep.method = 'none'; rep.error = pl.reason; continue; }
      var para = pl.para;
      para.glyphs.forEach(function (g) { taken.add(g); });
      rep.oldText = para.text;
      var dom = dominant(para);
      rep.font = styleSummary(dom);
      var over = {};
      if (edit.size && isFinite(edit.size) && Math.abs(edit.size - rep.font.size) > 0.05) over.size = Math.max(2, Math.min(400, +edit.size));
      if (Array.isArray(edit.color) && edit.color.length === 3) { var col = edit.color.map(function (x) { return Math.max(0, Math.min(1, x > 1 ? x / 255 : +x || 0)); }); if (col.some(function (x, i) { return Math.abs(x - rep.font.color[i]) > 0.004; })) over.color = col; }
      var restyle = !!(over.size || over.color);
      var newText = rep.newText.replace(/\r\n?/g, '\n').replace(/\t/g, ' ');
      if (edit.replace) {
        var n = 0, repl = String(edit.replace.with == null ? '' : edit.replace.with), pieces = [], lastAt = 0;
        newText = para.text.replace(findRe(edit.replace.find, edit.replace), function (m0) {
          var at = arguments[arguments.length - 2];
          n++;
          pieces.push({ text: para.text.slice(lastAt, at) }, { text: repl, styled: true });
          lastAt = at + m0.length;
          return repl;
        });
        pieces.push({ text: para.text.slice(lastAt) });
        rep.n = n; rep.newText = newText;
        if (!n) { rep.method = 'unchanged'; para.glyphs.forEach(function (g) { taken.delete(g); }); continue; }
        /* "Replace with style": the replacements carry the style, the rest of the paragraph keeps its own */
        var rstyle = edit.replace.style && typeof edit.replace.style === 'object' ? edit.replace.style : null;
        if (rstyle) edit = Object.assign({}, edit, { spans: pieces.filter(function (x) { return x.text; }).map(function (x) { return x.styled ? Object.assign({}, rstyle, { text: x.text }) : { text: x.text }; }) });
      }
      var rich = isRich(edit);
      if (!rich && newText === para.text && !restyle) { rep.method = 'unchanged'; continue; }
      rep.box = boxOf(para, vt);
      rep.layoutInfo = { ux: para.ux, uy: para.uy, lines: para.lines.map(function (l) { return { c: l.c, start: l.start, end: l.end }; }), left: para.left, right: para.right, align: para.align, leading: para.leading, size: para.size, ascent: dom.info.ascent, descent: dom.info.descent,
        color: rep.font.color, font: { clean: dom.info.clean, flags: dom.info.flags, weight: dom.info.weight, italicAngle: dom.info.italicAngle } };
      if (rich) {
        var rr = await richEdit(doc, page, pl, dom, edit, newText, rep, faces, opts);
        if (rr.unchanged) { rep.method = 'unchanged'; delete rep.box; delete rep.layoutInfo; continue; }
        if (rr.cover) {
          additions += coverOps(para, dom, bgOf(edit)) + rr.draw;
          rep.coverBg = bgOf(edit);
          if (rr.invisible && pl.removable) para.glyphs.forEach(function (g) { removed.add(g); });
        } else {
          para.glyphs.forEach(function (g) { removed.add(g); });
          place(para.glyphs, rr.draw);
        }
        continue;
      }
      var forceMethod = opts.force || edit.force || null;
      /* Invisible text (a scan's text layer) sits over a picture: changing it would change nothing anyone sees. */
      var invisible = dom.tr === 3 || dom.tr === 7;
      var result = null;
      if (pl.removable && !invisible && forceMethod !== 'cover' && forceMethod !== 'retype') result = inPlace(para, newText, over, restyle, rep);
      if (result) {
        rep.method = 'inplace';
        result.remove.forEach(function (g) { removed.add(g); });
        place(result.remove, result.draw);
        continue;
      }
      /* Retype in a project font (old glyphs removed when possible, else covered). */
      var cover = !pl.removable || invisible || forceMethod === 'cover';
      if (!cover) rep.reason = rep.missing ? 'The font in this file does not have ' + (rep.missing.length === 1 ? 'the letter “' + rep.missing + '”' : 'these letters: ' + rep.missing.split('').join(' ')) + '.' : 'The font does not have every letter of the new text.';
      else rep.reason = invisible ? 'This text is part of a scanned picture.' : (pl.why || 'The old text cannot be taken out of this file safely.');
      var draw = '';
      if (cover) {
        draw += coverOps(para, dom, bgOf(edit));
        rep.coverBg = bgOf(edit);
        if (invisible && pl.removable) para.glyphs.forEach(function (g) { removed.add(g); });
      } else para.glyphs.forEach(function (g) { removed.add(g); });
      if (newText.trim()) {
        var ps = await projStyle(doc, page, dom.info, over, rep.font.size, over.color || (invisible ? [0, 0, 0] : rep.font.color));
        draw += retypeOps(para, newText, ps, rep);
        rep.retypeFont = ps.family + (ps.weight >= 600 ? ' Bold' : '') + (ps.italic ? ' Italic' : '');
      }
      if (cover) additions += draw; else place(para.glyphs, draw);
      rep.method = cover ? 'cover' : 'retype';
    }
    /* rewrite operators that lost glyphs */
    var opEdits = [];
    var byOp = new Map();
    removed.forEach(function (g) { if (!byOp.has(g.op)) byOp.set(g.op, true); });
    byOp.forEach(function (_, oi) {
      var r = rewriteOp(env, oi, env.glyphs, removed);
      if (r) opEdits.push(r);
    });
    return { additions: additions, opEdits: opEdits.concat(inserts), reports: reports, removedCount: removed.size };
  }

  function boxOf(para, vt) {
    var lo = para.lines[para.lines.length - 1].c - para.size * 0.25, hi = para.lines[0].c + para.size * 0.85;
    var pts = [[para.left, lo], [para.right, lo], [para.left, hi], [para.right, hi]].map(function (p) { var u = [para.ux[0] * p[0] + para.uy[0] * p[1], para.ux[1] * p[0] + para.uy[1] * p[1]]; return apply(vt.t, u[0], u[1]); });
    var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
    return { x: Math.min.apply(null, xs), y: Math.min.apply(null, ys), w: Math.max.apply(null, xs) - Math.min.apply(null, xs), h: Math.max.apply(null, ys) - Math.min.apply(null, ys) };
  }

  /* In place: same font resources. Returns { remove: [glyphs], draw } or null when a glyph is missing. */
  function inPlace(para, newText, over, restyle, rep) {
    var tokens = para.tokens, O = para.text, Nn = newText;
    var p = 0, s = 0;
    var maxP = Math.min(O.length, Nn.length);
    while (p < maxP && O.charCodeAt(p) === Nn.charCodeAt(p)) p++;
    while (s < maxP - p && O.charCodeAt(O.length - 1 - s) === Nn.charCodeAt(Nn.length - 1 - s)) s++;
    /* snap to token boundaries */
    function tokAt(ch) { var lo = 0, hi = tokens.length - 1, ans = tokens.length; while (lo <= hi) { var mid = (lo + hi) >> 1; if (para.offs[mid] + tokens[mid].ch.length > ch) { ans = mid; hi = mid - 1; } else lo = mid + 1; } return ans; }
    var tp = tokAt(p);
    while (tp < tokens.length && tokens[tp].ch === '' && para.offs[tp] < p) tp++;
    if (tp < tokens.length) p = Math.min(p, para.offs[tp]);
    var sufStartChar = O.length - s;
    var ts = tokAt(sufStartChar);
    if (ts < tokens.length && para.offs[ts] < sufStartChar) { ts++; }
    s = ts < tokens.length ? O.length - para.offs[ts] : 0;
    if (ts < tp) ts = tp;
    var middle = Nn.slice(p, Nn.length - s);
    var relayFromLineStart = restyle || para.align === 'center' || para.align === 'right';
    var startTok = tp;
    var startLine;
    if (restyle) startLine = 0;
    else if (tp >= tokens.length) startLine = para.lines.length - 1;
    else startLine = tokens[tp].line;
    if (relayFromLineStart) startTok = para.lines[startLine].first;
    else {
      /* whole words: a changed word is written again from its first letter, so it stays one word for search and copy */
      var ln = startTok < tokens.length ? tokens[startTok].line : startLine;
      while (startTok > 0 && tokens[startTok - 1].kind === 'glyph' && tokens[startTok - 1].ch !== ' ' && tokens[startTok - 1].line === ln) startTok--;
    }
    /* style for new characters: the glyph before the change, else the one after */
    var inh = null;
    for (var b = tp - 1; b >= 0 && !inh; b--) if (tokens[b].g && tokens[b].ch !== ' ') inh = tokens[b].g.s;
    for (var a = ts; a < tokens.length && !inh; a++) if (tokens[a].g) inh = tokens[a].g.s;
    if (!inh) inh = dominant(para);
    var cacheStyles = new Map();
    function styleFor(s0) { if (!cacheStyles.has(s0)) cacheStyles.set(s0, origStyle(s0, over)); return cacheStyles.get(s0); }
    var nstyle = styleFor(inh);
    var fresh = unitsFor(middle, nstyle);
    if (!fresh) { rep.missing = missingChars(nstyle.info, middle); return null; }
    if (fresh.some(function (u) { return u.code == null && !u.space && !u.hard; })) return null;
    function keptUnit(t) {
      if (t.kind === 'glyph') {
        var st = styleFor(t.g.s);
        var u = { ch: t.ch, code: t.g.code, style: st, space: t.ch === ' ', kept: t, adv: restyle && over.size ? measureNew(st, { code: t.g.code }) : t.width };
        return u;
      }
      if (t.kind === 'gap') return { ch: ' ', code: null, style: null, space: true, kept: t, adv: restyle && over.size ? t.width * (over.size / para.size) : t.width };
      if (t.kind === 'break') { if (!t.ch) return null; var st2 = styleFor(inh); return { ch: ' ', code: st2.info.u2c[' '] != null && hasGlyph(st2.info, st2.info.u2c[' ']) ? st2.info.u2c[' '] : null, style: st2, space: true, kept: t, adv: 0, isBreak: true }; }
      return null;
    }
    var units = [];
    for (var i = startTok; i < tp; i++) { var ku = keptUnit(tokens[i]); if (ku) units.push(ku); }
    fresh.forEach(function (u) { units.push(u); });
    var sufFrom = units.length;
    for (var j = ts; j < tokens.length; j++) { var ku2 = keptUnit(tokens[j]); if (ku2) units.push(ku2); }
    /* line joins that become ordinary spaces get a real width */
    units.forEach(function (u) { if (u.isBreak || (u.space && u.code == null && !u.kept)) u.adv = u.code != null ? measureNew(u.style, u) : (u.style || nstyle).size * 0.25; });
    units.forEach(function (u) { if (u.space && u.code == null && u.style == null) u.style = nstyle; });
    var startA;
    if (startTok >= tokens.length) { var lastL = para.lines[para.lines.length - 1]; startA = lastL.end; }
    else if (tokens[startTok].kind === 'break') startA = para.lines[startLine].end;
    else startA = tokens[startTok].a;
    if (relayFromLineStart) startA = para.lines[startLine].start;
    var laid = layout(para, units, { startLine: startLine, startA: startA, right: para.right });
    /* early stop: a later line that starts exactly as before is left untouched */
    var stopLine = laid.length;
    if (!restyle) {
      for (var li = 1; li < laid.length; li++) {
        var L = laid[li];
        if (L.index >= para.lines.length || !L.units.length) continue;
        var u0 = L.units[0];
        var orig = para.lines[L.index];
        if (u0.kept && u0.kept.kind === 'glyph' && tokens.indexOf(u0.kept) === orig.first && units.indexOf(u0) >= sufFrom) { stopLine = li; break; }
      }
    }
    var keptLaid = laid.slice(0, stopLine);
    /* glyphs to remove: every original glyph token from startTok up to where the untouched part begins */
    var stopTok = stopLine < laid.length ? tokens.indexOf(laid[stopLine].units[0].kept) : tokens.length;
    var remove = [];
    for (var r = startTok; r < stopTok; r++) if (tokens[r].kind === 'glyph') remove.push(tokens[r].g);
    var lastOrig = para.lines.length - 1;
    var over2 = keptLaid.filter(function (l) { return l.index > lastOrig; }).length;
    if (over2) rep.warnings.push('The text runs ' + over2 + ' line' + (over2 === 1 ? '' : 's') + ' past the original box.');
    if (para.lines.length === 1 && keptLaid.length === 1 && keptLaid[0].start + keptLaid[0].width > para.right + para.size * 0.5) rep.warnings.push('The new line is longer than the old one by ' + Math.round(keptLaid[0].start + keptLaid[0].width - para.right) + ' pt. Check it does not run into anything beside it.');
    rep.overflow = over2 || (rep.warnings.length ? 1 : 0);
    var draw = 'q\n' + emitLines(para, keptLaid, { startLine: startLine, lineLeft: startA, relayFromLineStart: relayFromLineStart, right: para.right }) + 'Q\n';
    rep.changedLines = keptLaid.length;
    return { remove: remove, draw: remove.length || fresh.length ? draw : '' };
  }
  function missingChars(info, text) {
    var miss = [];
    Array.from(text).forEach(function (ch) { if (ch === ' ' || ch === '\n') return; var c = info.u2c[ch]; if (c == null || !hasGlyph(info, c)) { if (miss.indexOf(ch) < 0) miss.push(ch); } });
    return miss.join('');
  }

  function coverOps(para, dom, bg) {
    var asc = (dom.info && dom.info.ascent) || 0.8, dsc = (dom.info && dom.info.descent) || -0.2;
    var pad = para.size * 0.08;
    var lo = para.lines[para.lines.length - 1].c + dsc * para.size - pad, hi = para.lines[0].c + asc * para.size + pad;
    var a0 = para.left - pad, a1 = para.right + pad;
    var ux = para.ux, uy = para.uy;
    function pt(a, c) { return [ux[0] * a + uy[0] * c, ux[1] * a + uy[1] * c]; }
    var p1 = pt(a0, lo), p2 = pt(a1, lo), p3 = pt(a1, hi), p4 = pt(a0, hi);
    return 'q ' + rgbOps(bg) + fmt(p1[0]) + ' ' + fmt(p1[1]) + ' m ' + fmt(p2[0]) + ' ' + fmt(p2[1]) + ' l ' + fmt(p3[0]) + ' ' + fmt(p3[1]) + ' l ' + fmt(p4[0]) + ' ' + fmt(p4[1]) + ' l h f Q\n';
  }

  /* Retype a whole paragraph in a project font, on the original line slots. */
  function retypeOps(para, text, ps, rep) {
    var units = unitsFor(text, ps);
    var bad = units.filter(function (u) { return u.bad; });
    if (bad.length) rep.warnings.push('Some characters are not in the replacement font: ' + bad.map(function (u) { return u.ch; }).join(''));
    units = units.filter(function (u) { return !u.bad; });
    units.forEach(function (u) { if (u.space) { u.code = null; } });
    var laid = layout(para, units, { startLine: 0, startA: para.lines[0].start, right: para.right });
    var over = laid.filter(function (l) { return l.index > para.lines.length - 1; }).length;
    if (over) rep.warnings.push('The text runs ' + over + ' line' + (over === 1 ? '' : 's') + ' past the original box.');
    if (para.lines.length === 1 && laid.length === 1 && laid[0].start + laid[0].width > para.right + para.size * 0.5) rep.warnings.push('The new line is longer than the old one by ' + Math.round(laid[0].start + laid[0].width - para.right) + ' pt. Check it does not run into anything beside it.');
    rep.overflow = over || 0;
    return 'q\n' + emitLines(para, laid, { startLine: 0, lineLeft: para.lines[0].start, relayFromLineStart: true, right: para.right }) + 'Q\n';
  }

  /* ---------- rich edits: styled runs (spans), paragraph styles and the method ----------
     An edit is rich when it carries spans or any paragraph style; old specs never reach this code. The whole paragraph
     is laid out again on its own line slots. Each character keeps the style of the original glyph it stands for (so a
     bold word stays bold), with the span's overrides on top. A character is drawn with the file's own font when no new
     face is asked for and every letter is in it ("orig"), otherwise with an embedded project font subset ("proj"):
     - auto: mixed styles force the retype path; a uniform style stays in place when the font allows it.
     - original: in place wherever the character needs no new face; only the characters that do are retyped.
     - chosen: always retyped, in the family given (or the closest match).
     Highlights are filled under the glyphs, underline and strike rules drawn over them. Tc carries letter spacing. */

  var RICH_KEYS = ['spans', 'family', 'weight', 'italic', 'underline', 'strike', 'highlight', 'align', 'lineHeight', 'letterSpacing'];
  function isRich(edit) {
    if (!edit) return false;
    for (var i = 0; i < RICH_KEYS.length; i++) { var v = edit[RICH_KEYS[i]]; if (v != null && v !== '' && !(Array.isArray(v) && !v.length && RICH_KEYS[i] === 'spans')) return true; }
    if (edit.case && edit.case !== 'none') return true;
    if (edit.list !== undefined) return true;
    if (edit.method === 'chosen') return true;
    if (edit.replace && edit.replace.style && typeof edit.replace.style === 'object') return true;
    return false;
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  /* [r,g,b] (0-1 or 0-255) or '#rrggbb' -> [r,g,b] in 0-1, or null */
  function rgbIn(c) {
    if (Array.isArray(c) && c.length === 3 && c.every(function (x) { return isFinite(x); })) { var big = c.some(function (x) { return x > 1; }); return c.map(function (x) { return clamp(big ? x / 255 : +x, 0, 1); }); }
    var m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(c == null ? '' : c).trim());
    if (!m) return null;
    var h = m[1].length === 3 ? m[1].replace(/./g, function (x) { return x + x; }) : m[1];
    var n = parseInt(h, 16);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }
  function weightIn(w) { if (w === 'bold') return 700; if (w === 'normal') return 400; var n = +w; return isFinite(n) && n > 0 ? clamp(Math.round(n), 100, 900) : null; }
  /* One style record: only the fields that are set. family '' means "match the original". */
  function styleIn(src, into) {
    var st = into || {};
    if (!src) return st;
    if (src.family != null) { var f = String(src.family).trim(); if (!f || /^(original|match|match original)$/i.test(f)) delete st.family; else st.family = f.slice(0, 80); }
    if (src.weight != null) { var w = weightIn(src.weight); if (w) st.weight = w; }
    ['italic', 'underline', 'strike', 'sup', 'sub'].forEach(function (k) { if (src[k] != null) st[k] = !!src[k]; });
    if (src.size != null && isFinite(src.size) && +src.size > 0) st.size = clamp(+src.size, 2, 400);
    if (src.color != null) { var c = rgbIn(src.color); if (c) st.color = c; }
    if (src.highlight !== undefined) { if (src.highlight === null || src.highlight === '' || src.highlight === 'none') st.highlight = null; else { var hl = rgbIn(src.highlight); if (hl) st.highlight = hl; } }
    if (st.sup && st.sub) st.sub = false;
    return st;
  }
  function hasStyle(st) { return Object.keys(st).some(function (k) { return st[k] != null && st[k] !== false; }); }
  function styleKey(st) { return JSON.stringify(['family', 'weight', 'italic', 'underline', 'strike', 'sup', 'sub', 'size', 'color', 'highlight'].map(function (k) { return st[k] == null ? null : st[k]; })); }
  /* Paragraph fields are the defaults; each span's own fields override them. */
  function normSpans(edit, text) {
    var base = styleIn({ family: edit.family, weight: edit.weight, italic: edit.italic, underline: edit.underline, strike: edit.strike, highlight: edit.highlight, color: edit.color, size: edit.size });
    function clean(t) { return String(t == null ? '' : t).replace(/\r\n?/g, '\n').replace(/\t/g, ' '); }
    var list = Array.isArray(edit.spans) ? edit.spans.filter(function (s) { return s && s.text != null && String(s.text).length; }) : [];
    if (!list.length) return [{ text: clean(text), st: Object.assign({}, base) }];
    return list.map(function (s) { return { text: clean(s.text), st: styleIn(s, Object.assign({}, base)) }; });
  }
  function joinSpans(spans) { return spans.map(function (s) { return s.text; }).join(''); }
  function caseSpans(spans, mode) {
    if (!mode || mode === 'none') return spans;
    var prevLetter = false, letter = /[\p{L}\p{N}'’]/u;
    return spans.map(function (s) {
      var t = s.text;
      if (mode === 'upper') t = t.toUpperCase();
      else if (mode === 'lower') t = t.toLowerCase();
      else if (mode === 'title') {
        var out = '';
        Array.from(t).forEach(function (ch) { var isL = letter.test(ch); out += isL ? (prevLetter ? ch.toLowerCase() : ch.toUpperCase()) : ch; prevLetter = isL; });
        t = out;
      }
      return { text: t, st: s.st };
    });
  }
  /* Inserts and removes text in spans; inserted text takes the style of the character it goes in front of. */
  function spliceSpans(spans, at, del, ins) {
    var flat = [];
    spans.forEach(function (s) { for (var i = 0; i < s.text.length; i++) flat.push({ c: s.text.charAt(i), st: s.st }); });
    var st = (flat[at] || flat[at - 1] || { st: {} }).st;
    var add = String(ins || '').split('').map(function (c) { return { c: c, st: st }; });
    Array.prototype.splice.apply(flat, [at, del].concat(add));
    var out = [];
    flat.forEach(function (x) { var l = out[out.length - 1]; if (l && l.st === x.st) l.text += x.c; else out.push({ text: x.c, st: x.st }); });
    return out;
  }
  var MARK_RE = /^[ \t]*(?:[•·▪‣◦●○■□\-–—*]|\(?\d{1,3}[.)]|\(?[a-zA-Z][.)])[ \t]+/;
  /* list: { marker } puts the marker (numbers count up) at the start of each line that has none; list: null takes markers off. */
  function listSpans(spans, list) {
    if (list === undefined) return { spans: spans, marker: 0 };
    var text = joinSpans(spans);
    var starts = [0];
    for (var i = 0; i < text.length; i++) if (text.charAt(i) === '\n') starts.push(i + 1);
    var marker = list && list.marker != null ? String(list.marker).trim().slice(0, 8) : null;
    if (list && !marker) marker = '•';
    var num = marker ? /^(\(?)(\d{1,3})([.)])$/.exec(marker) : null;
    var ops = [];
    starts.forEach(function (st, k) {
      var line = text.slice(st, text.indexOf('\n', st) < 0 ? text.length : text.indexOf('\n', st));
      var m = MARK_RE.exec(line);
      if (list === null) { if (m) ops.push({ at: st, del: m[0].length, ins: '' }); }
      else if (!m && line.trim()) ops.push({ at: st, del: 0, ins: (num ? num[1] + (+num[2] + k) + num[3] : marker) + ' ' });
    });
    for (var j = ops.length - 1; j >= 0; j--) spans = spliceSpans(spans, ops[j].at, ops[j].del, ops[j].ins);
    var first = list ? MARK_RE.exec(joinSpans(spans)) : null;
    return { spans: spans, marker: first ? Array.from(first[0]).length : 0 };
  }

  /* An embedded project font (subset), once per document and page. */
  function stdFontFor(family, bold, italic) {
    var low = String(family || '').toLowerCase();
    var fam = /mono|courier|cousine|code/.test(low) ? 'Courier' : (/serif|times|tinos|roman|garamond|georgia|baskerville|merriweather|lora|playfair/.test(low) && !/sans/.test(low)) ? 'TimesRoman' : 'Helvetica';
    var tail = fam === 'TimesRoman' ? (bold && italic ? 'BoldItalic' : bold ? 'Bold' : italic ? 'Italic' : '') : (bold && italic ? 'BoldOblique' : bold ? 'Bold' : italic ? 'Oblique' : '');
    return { key: fam + tail, label: fam === 'TimesRoman' ? 'Times' : fam };
  }
  async function projFace(doc, page, family, weight, italic, cache) {
    var key = family + '|' + weight + '|' + (italic ? 1 : 0);
    if (cache.has(key)) return cache.get(key);
    var rpt = { warnings: [] }, font = null, label = family;
    var std = stdFontFor(family, weight >= 600, italic);
    try {
      font = LE.pdf && LE.pdf.embedFont ? await LE.pdf.embedFont(doc, family, weight, italic, rpt) : null;
      if (!font) throw new Error('no embedder');
      if (rpt.warnings.length) label = std.label;
    } catch (e) { font = await doc.embedFont(P().StandardFonts[std.key]); label = std.label; }
    var refKey = font.ref.toString();
    var resCache = cache.res || (cache.res = new Map());
    var res = resCache.get(refKey);
    if (!res) { res = page.node.newFontDictionary('LeEdit', font.ref).decodeText(); resCache.set(refKey, res); }
    var face = { font: font, res: res, family: label, weight: weight, italic: !!italic, label: label + (weight >= 600 ? ' Bold' : '') + (italic ? ' Italic' : ''), warned: rpt.warnings.length > 0 };
    cache.set(key, face);
    return face;
  }

  /* Align and line-height overrides on a copy of the paragraph's line slots. */
  function overridePara(para, edit, refSize) {
    var p2 = Object.assign({}, para);
    p2.lines = para.lines.map(function (l) { return Object.assign({}, l); });
    if (edit.align && /^(left|center|right|justify)$/.test(edit.align)) {
      if ((edit.align === 'left' || edit.align === 'justify') && para.align !== 'left' && para.align !== 'justify') p2.lines.forEach(function (l) { l.start = para.left; });
      p2.align = edit.align;
    }
    if (edit.lineHeight != null && isFinite(edit.lineHeight) && +edit.lineHeight > 0) {
      var lead = clamp(+edit.lineHeight, 0.5, 5) * refSize;
      var c0 = para.lines[0].c;
      p2.leading = lead;
      p2.lines.forEach(function (l, i) { l.c = c0 - lead * i; });
    }
    return p2;
  }

  /* Underline and strike rules (over the glyphs) and highlights (under them), from where emitLines put each unit. */
  function decoOps(para, laid) {
    var ux = para.ux, uy = para.uy, under = '', over = '', count = { highlight: 0, underline: 0, strike: 0 };
    function quad(a0, a1, c0, c1, rgb) {
      function pt(a, c) { return [ux[0] * a + uy[0] * c, ux[1] * a + uy[1] * c]; }
      var p1 = pt(a0, c0), p2 = pt(a1, c0), p3 = pt(a1, c1), p4 = pt(a0, c1);
      return 'q ' + rgbOps(rgb) + fmt(p1[0]) + ' ' + fmt(p1[1]) + ' m ' + fmt(p2[0]) + ' ' + fmt(p2[1]) + ' l ' + fmt(p3[0]) + ' ' + fmt(p3[1]) + ' l ' + fmt(p4[0]) + ' ' + fmt(p4[1]) + ' l h f Q\n';
    }
    laid.forEach(function (L) {
      var open = { highlight: null, underline: null, strike: null };
      function close(kind) {
        var g = open[kind];
        open[kind] = null;
        if (!g || g.a1 - g.a0 < 0.05) return;
        count[kind]++;
        if (kind === 'highlight') under += quad(g.a0, g.a1, g.lo, g.hi, g.rgb);
        else over += quad(g.a0, g.a1, g.y - g.t / 2, g.y + g.t / 2, g.rgb);
      }
      L.units.forEach(function (u) {
        if (u._a0 == null) return;
        var d = u.deco || {}, st = u.style || {};
        var size = st.size || para.size, rise = st.rise || 0;
        var asc = st.kind === 'orig' && st.info ? st.info.ascent : 0.86, dsc = st.kind === 'orig' && st.info ? st.info.descent : -0.22;
        var ink = st.kind === 'orig' ? (st.color || colorOf(st.fill)) : (st.color || [0, 0, 0]);
        var want = {
          highlight: d.highlight ? { key: d.highlight.join(','), rgb: d.highlight, lo: L.c + rise + dsc * size, hi: L.c + rise + asc * size } : null,
          underline: d.underline ? { key: ink.join(','), rgb: ink, y: L.c + rise - 0.11 * size, t: Math.max(0.35, 0.055 * size) } : null,
          strike: d.strike ? { key: ink.join(','), rgb: ink, y: L.c + rise + 0.27 * size, t: Math.max(0.35, 0.05 * size) } : null
        };
        Object.keys(want).forEach(function (kind) {
          var w = want[kind], g = open[kind];
          if (!w) { close(kind); return; }
          if (g && g.key === w.key && Math.abs(g.a1 - u._a0) < 0.75 && (kind === 'highlight' || Math.abs(g.y - w.y) < 0.75)) {
            g.a1 = u._a1;
            if (kind === 'highlight') { g.lo = Math.min(g.lo, w.lo); g.hi = Math.max(g.hi, w.hi); } else g.t = Math.max(g.t, w.t);
            return;
          }
          close(kind);
          open[kind] = Object.assign({ a0: u._a0, a1: u._a1 }, w);
        });
      });
      close('highlight'); close('underline'); close('strike');
    });
    return { under: under, over: over, count: count };
  }

  /* Draws spans on a paragraph's slots. ctx: { mode, forceProj, inh, invisible, faces, letterSpacing, edit }.
     → { draw, allOrig, spans:[...], fonts:[...], decor, warnings, retry?, missing? } */
  async function richDraw(doc, page, para, spans, ctx) {
    var edit = ctx.edit || {};
    var N = joinSpans(spans), O = para.text || '';
    /* old characters that are still there: a common start and end, as in place does */
    var p = 0, s = 0, maxP = Math.min(O.length, N.length);
    while (p < maxP && O.charCodeAt(p) === N.charCodeAt(p)) p++;
    while (s < maxP - p && O.charCodeAt(O.length - 1 - s) === N.charCodeAt(N.length - 1 - s)) s++;
    var tokAt = {};
    (para.tokens || []).forEach(function (t, i) { if (t.kind === 'glyph' || t.kind === 'gap') tokAt[para.offs[i]] = t; });
    function tokFor(i) { var oi = i < p ? i : (i >= N.length - s ? i - (N.length - O.length) : -1); return oi >= 0 ? tokAt[oi] || null : null; }
    var mixedKeys = {};
    spans.forEach(function (sp) { if (sp.text.replace(/\s+/g, '')) mixedKeys[styleKey(sp.st)] = 1; });
    var mixed = Object.keys(mixedKeys).length > 1;
    var cps = [], idx = 0;
    spans.forEach(function (sp) { Array.from(sp.text).forEach(function (ch) { var t = tokFor(idx); cps.push({ ch: ch, st: sp.st, tok: t, s: t && t.g ? t.g.s : null }); idx += ch.length; }); });
    /* new characters take the style of the glyph before them, else the one after, else the paragraph's */
    var last = null;
    cps.forEach(function (c) { if (c.s) last = c.s; else c.s = last; });
    last = null;
    for (var b = cps.length - 1; b >= 0; b--) { if (cps[b].tok && cps[b].tok.g) last = cps[b].tok.g.s; else if (!cps[b].s) cps[b].s = last; }
    cps.forEach(function (c) { if (!c.s) c.s = ctx.inh || null; });
    function usable(s0) { return !!(s0 && s0.info && s0.info.editable && !s0.info.vertical && s0.fontName && s0.tfs); }
    function faceChange(c) {
      if (!c.s) return true;
      var so = styleOf(c.s.info);
      if (c.st.family) return true;
      if (c.st.weight != null && (c.st.weight >= 600) !== so.bold) return true;
      if (c.st.italic != null && !!c.st.italic !== so.italic) return true;
      return false;
    }
    var mode = ctx.mode || 'auto';
    var allProj = !!ctx.forceProj || mode === 'chosen' || (mode === 'auto' && mixed);
    if (!allProj && mode === 'auto' && cps.some(faceChange)) allProj = true;
    cps.forEach(function (c) { c.proj = allProj || !usable(c.s) || faceChange(c); });
    var lsEm = edit.letterSpacing != null && isFinite(edit.letterSpacing) ? clamp(+edit.letterSpacing, -0.1, 0.5) : 0;
    var styles = new Map(), sid = 0;
    async function styleOfCp(c) {
      var st = c.st, s0 = c.s;
      if (s0 && !s0._sid) s0._sid = ++sid + '-' + Math.random().toString(36).slice(2, 6);
      var baseSize = s0 ? gm({ s: s0, x: 0, w: 0, adv: 0 }).size : (ctx.size || para.size || 12);
      var size = st.size || baseSize;
      var dsize = size, rise = 0;
      if (st.sup || st.sub) { dsize = size * 0.62; rise = st.sup ? size * 0.36 : -size * 0.14; }
      var ls = lsEm * dsize;
      var color = st.color || null;
      var key;
      if (!c.proj) {
        key = ['o', s0._sid, fmt(dsize), color ? color.join(',') : '', fmt(rise), fmt(ls)].join('|');
        if (styles.has(key)) return styles.get(key);
        var os = origStyle(s0, { size: Math.abs(dsize - baseSize) > 0.01 ? dsize : null, color: color });
        os.rise += rise; os.lsUser = ls; os.key = key; os.natural = Math.abs(dsize - baseSize) <= 0.01 && !ls;
        styles.set(key, os);
        return os;
      }
      var mf = matchFont(s0 ? s0.info : { clean: '', flags: 0 });
      var family = st.family || mf.family;
      var weight = st.weight != null ? st.weight : mf.weight;
      var italic = st.italic != null ? st.italic : mf.italic;
      var ink = color || (s0 && !ctx.invisible ? colorOf(s0.fill) : [0, 0, 0]);
      key = ['p', family, weight, italic ? 1 : 0, fmt(dsize), ink.join(','), fmt(rise), fmt(ls)].join('|');
      if (styles.has(key)) return styles.get(key);
      var face = await projFace(doc, page, family, weight, italic, ctx.faces);
      var sp = 0;
      try { sp = face.font.widthOfTextAtSize(' ', dsize); } catch (e) { sp = dsize * 0.25; }
      var ps = { kind: 'proj', font: face.font, res: face.res, size: dsize, color: ink, family: face.family, weight: weight, italic: !!italic, label: face.label, spaceW: sp, th: 1, kx: 1, ky: 1, rise: rise, lsUser: ls, key: key };
      styles.set(key, ps);
      return ps;
    }
    for (var i = 0; i < cps.length; i++) cps[i].style = cps[i].ch === '\n' ? null : await styleOfCp(cps[i]);
    function decoOf(c) { return { underline: !!c.st.underline, strike: !!c.st.strike, highlight: c.st.highlight || null }; }
    /* segments of one style and one decoration -> units */
    var units = [], warnings = [], segs = [];
    cps.forEach(function (c, k) {
      var dk = c.style ? c.style.key + '#' + JSON.stringify(decoOf(c)) : '\n';
      var g = segs[segs.length - 1];
      if (g && g.dk === dk && c.ch !== '\n') { g.cps.push(c); g.text += c.ch; }
      else segs.push({ dk: dk, cps: [c], text: c.ch, style: c.style, deco: decoOf(c) });
    });
    for (var gi = 0; gi < segs.length; gi++) {
      var g = segs[gi];
      if (g.text === '\n') { units.push({ hard: true, ch: '\n', adv: 0 }); continue; }
      var us = unitsFor(g.text, g.style);
      if (!us) return { retry: true, missing: missingChars(g.style.info, g.text) };
      var ci = 0;
      us.forEach(function (u) {
        var c = g.cps[ci] || g.cps[g.cps.length - 1];
        ci += Array.from(u.ch).length;
        if (u.bad) { warnings.push(u.ch); return; }
        /* spaces are real space glyphs when the font has one, so copy and search read the words apart */
        if (g.style.kind === 'proj' && u.space) {
          u.code = null;
          try { var sh = g.style.font.encodeText(' ').toString(); if (sh && sh !== '<>') { u.hex = sh; u.natural = g.style.spaceW; } } catch (e) { u.hex = null; }
        }
        /* an unchanged character in its own style keeps its exact advance (kerning, gaps) */
        if (g.style.kind === 'orig' && g.style.natural && c.tok && c.tok.g ? (u.code === c.tok.g.code && c.tok.g.s === c.s) : false) u.adv = c.tok.width;
        else if (g.style.kind === 'orig' && g.style.natural && c.tok && c.tok.kind === 'gap' && u.space) u.adv = c.tok.width;
        u.adv += g.style.lsUser || 0;
        u.deco = g.deco;
        units.push(u);
      });
    }
    var refSize = (spans[0] && spans[0].st.size) || para.size;
    var p2 = overridePara(para, edit, refSize);
    var hang = 0;
    if (ctx.marker) { var mk = 0; for (var h = 0; h < units.length && mk < ctx.marker; h++) { if (units[h].hard) break; hang += units[h].adv; mk += Array.from(units[h].ch).length; } }
    var laid = layout(p2, units, { startLine: 0, startA: p2.lines[0].start, right: para.right, hang: hang });
    var over = laid.filter(function (l) { return l.index > para.lines.length - 1; }).length;
    var text = 'q\n' + emitLines(p2, laid, { startLine: 0, lineLeft: p2.lines[0].start, relayFromLineStart: true, right: para.right }) + 'Q\n';
    var deco = decoOps(p2, laid);
    var draw = units.some(function (u) { return !u.hard && !u.space; }) ? 'q\n' + deco.under + text + deco.over + 'Q\n' : '';
    /* the report: runs by font, and every font used */
    var runs = [], fonts = [];
    cps.forEach(function (c) {
      if (!c.style) { if (runs.length) runs[runs.length - 1].text += c.ch; return; }
      var name = c.style.kind === 'orig' ? (c.style.info.clean || c.style.info.name || 'Unnamed font') : c.style.label;
      var r = runs[runs.length - 1];
      var wt = c.style.kind === 'orig' ? styleOf(c.style.info).weight : c.style.weight;
      var it = c.style.kind === 'orig' ? styleOf(c.style.info).italic : c.style.italic;
      if (r && r.font === name && r.size === Math.round(c.style.size * 10) / 10) { r.text += c.ch; return; }
      runs.push({ text: c.ch, font: name, original: c.style.kind === 'orig', weight: wt, italic: !!it, size: Math.round(c.style.size * 10) / 10, underline: !!c.st.underline, strike: !!c.st.strike, highlight: !!c.st.highlight });
      if (fonts.indexOf(name) < 0) fonts.push(name);
    });
    var projRun = runs.filter(function (r) { return !r.original; })[0];
    return { draw: draw, allOrig: cps.every(function (c) { return !c.style || c.style.kind === 'orig'; }), mixed: mixed, spans: runs, fonts: fonts, decor: deco.count, overflow: over, warnings: warnings, projLabel: projRun ? projRun.font : '', laid: laid, para: p2 };
  }

  /* A rich edit on a paragraph read from the page. → { remove:[glyphs], draw, cover } and the report filled in. */
  async function richEdit(doc, page, pl, dom, edit, newText, rep, faces, opts) {
    var para = pl.para;
    var spans = normSpans(edit, newText);
    spans = caseSpans(spans, edit.case);
    var lst = listSpans(spans, edit.list);
    spans = lst.spans;
    var joined = joinSpans(spans);
    rep.newText = joined;
    var styled = spans.some(function (sp) { return hasStyle(sp.st); }) || edit.align || edit.lineHeight != null || edit.letterSpacing || edit.list !== undefined || edit.method === 'chosen';
    if (joined === para.text && !styled) return { unchanged: true };
    var forceMethod = opts.force || edit.force || null;
    var invisible = dom.tr === 3 || dom.tr === 7;
    var cover = !pl.removable || invisible || forceMethod === 'cover';
    var mode = edit.method === 'chosen' ? 'chosen' : edit.method === 'original' ? 'original' : 'auto';
    var ctx = { mode: mode, forceProj: cover || forceMethod === 'retype', inh: dom, invisible: invisible, faces: faces, edit: edit, marker: lst.marker };
    var r = joined.trim() ? await richDraw(doc, page, para, spans, ctx) : { draw: '', allOrig: true, spans: [], fonts: [], decor: { highlight: 0, underline: 0, strike: 0 }, overflow: 0, warnings: [] };
    if (r.retry) { rep.missing = r.missing; ctx.forceProj = true; r = await richDraw(doc, page, para, spans, ctx); }
    if (r.warnings.length) rep.warnings.push('Some characters are not in the replacement font: ' + r.warnings.join(''));
    if (r.overflow) rep.warnings.push('The text runs ' + r.overflow + ' line' + (r.overflow === 1 ? '' : 's') + ' past the original box.');
    rep.overflow = r.overflow || 0;
    rep.spans = r.spans; rep.fonts = r.fonts; rep.decorations = r.decor; rep.mixed = !!r.mixed;
    rep.styleMethod = mode;
    if (r.projLabel) rep.retypeFont = r.projLabel;
    rep.method = cover ? 'cover' : r.allOrig ? 'inplace' : 'retype';
    if (cover) rep.reason = invisible ? 'This text is part of a scanned picture.' : (pl.why || 'The old text cannot be taken out of this file safely.');
    else if (rep.method === 'retype') {
      if (mode === 'chosen') rep.reason = 'You chose to type edits in ' + (edit.family || 'a chosen font') + '.';
      else if (rep.missing) rep.reason = 'The font in this file does not have ' + (rep.missing.length === 1 ? 'the letter “' + rep.missing + '”' : 'these letters: ' + rep.missing.split('').join(' ')) + '.';
      else if (r.mixed && mode === 'auto') rep.reason = 'Text with mixed styles is typed again in matching fonts.';
      else rep.reason = 'A different font, weight or slant was chosen.';
    }
    return { remove: para.glyphs, draw: r.draw, cover: cover, invisible: invisible };
  }

  /* Add a new line of text, styled like the nearest text on the page. */
  async function addOne(doc, page, env, vt, edit, rep, faces) {
    var pt = apply(vt.inv, edit.x, edit.y);
    var best = null, bd = Infinity;
    env.glyphs.forEach(function (g) {
      if (g.uni === ' ' || !g.uni) return;
      var c = glyphCenter(g), d = Math.hypot(c[0] - pt[0], c[1] - pt[1]);
      if (d < bd) { bd = d; best = g; }
    });
    var text = String(edit.text || '');
    rep.oldText = '';
    if (!text.trim()) { rep.method = 'none'; rep.error = 'There is no text to add.'; return; }
    var s = best ? best.s : null;
    var m = best ? gm(best) : { ux: [1, 0], uy: [0, 1], size: 12 };
    var size = edit.size || m.size || 12;
    var ux = m.ux, uy = m.uy;
    /* the click is the top-left of the new text: baseline one ascent below */
    var asc = s ? s.info.ascent : 0.8;
    var base = [pt[0] - uy[0] * size * asc, pt[1] - uy[1] * size * asc];
    var a = base[0] * ux[0] + base[1] * ux[1], c = base[0] * uy[0] + base[1] * uy[1];
    var para = { lines: [{ c: c, start: a, end: a, first: 0 }], left: a, right: a + 1e6, align: 'left', leading: size * 1.2, size: size, ux: ux, uy: uy };
    var over = { size: edit.size && s ? edit.size : null, color: Array.isArray(edit.color) ? edit.color.map(function (x) { return x > 1 ? x / 255 : x; }) : null };
    rep.font = s ? styleSummary(s) : null;
    if (isRich(edit)) {
      /* styled new text: the same runs as an edit, on one open-ended line */
      var spans = caseSpans(normSpans(edit, text), edit.case);
      var lst = listSpans(spans, edit.list);
      para.text = ''; para.tokens = []; para.offs = []; para.glyphs = [];
      var origOk = !!(s && s.info.editable && !best.inForm && s.fontName);
      var mode = edit.method === 'chosen' ? 'chosen' : edit.method === 'original' ? 'original' : 'auto';
      var ctx = { mode: mode, forceProj: !origOk, inh: s, faces: faces || new Map(), edit: edit, marker: lst.marker, size: size };
      var r = await richDraw(doc, page, para, lst.spans, ctx);
      if (r.retry) { ctx.forceProj = true; r = await richDraw(doc, page, para, lst.spans, ctx); }
      if (r.warnings.length) rep.warnings.push('Some characters are not in the replacement font: ' + r.warnings.join(''));
      rep._draw = r.draw;
      rep.method = r.allOrig ? 'inplace' : 'retype';
      if (r.projLabel) rep.retypeFont = r.projLabel;
      rep.spans = r.spans; rep.fonts = r.fonts; rep.decorations = r.decor;
      rep.newText = joinSpans(lst.spans);
      rep.box = { x: edit.x, y: edit.y, w: size * rep.newText.length * 0.5, h: size * 1.2 };
      return;
    }
    var units = null, style = null;
    if (s && s.info.editable && !best.inForm && s.fontName) {
      style = origStyle(s, over.size || over.color ? over : null);
      units = unitsFor(text, style);
    }
    rep.font = s ? styleSummary(s) : null;
    if (units) {
      rep.method = 'inplace';
      para.lines[0].first = 0;
      var laid = layout(para, units, { startLine: 0, startA: a, right: a + 1e6, wrapAlways: false });
      rep._draw = 'q\n' + emitLines(para, laid, { startLine: 0, lineLeft: a, right: a + 1e6 }) + 'Q\n';
    } else {
      var ps = await projStyle(doc, page, s ? s.info : null, over.size ? over : null, size, over.color || (s ? colorOf(s.fill) : [0, 0, 0]));
      var u2 = unitsFor(text, ps).filter(function (u) { return !u.bad; });
      var laid2 = layout(para, u2, { startLine: 0, startA: a, right: a + 1e6 });
      rep._draw = 'q\n' + emitLines(para, laid2, { startLine: 0, lineLeft: a, right: a + 1e6, relayFromLineStart: false }) + 'Q\n';
      rep.method = 'retype';
      rep.retypeFont = ps.family + (ps.weight >= 600 ? ' Bold' : '') + (ps.italic ? ' Italic' : '');
    }
    rep.newText = text;
    rep.box = { x: edit.x, y: edit.y, w: size * text.length * 0.5, h: size * 1.2 };
  }

  /* Writes a page's new content: the old streams, edited, then the additions in a clean state. */
  function commitPage(doc, node, env, res) {
    var ctx = doc.context;
    if (!res.opEdits.length && !res.additions) return false;
    var edits = res.opEdits.slice().sort(function (a, b) { return a.start - b.start; });
    var parts = [], at = 0;
    edits.forEach(function (e) { if (e.start < at) return; parts.push(env.bytes.subarray(at, e.start)); parts.push(te(' ' + e.text + ' ')); at = e.end; });
    parts.push(env.bytes.subarray(at));
    var body = concat(parts);
    var depth = 0;
    env.ops.forEach(function (o) { if (o.op === 'q') depth++; else if (o.op === 'Q' && depth > 0) depth--; });
    var tail = '\n' + 'Q\n'.repeat(depth) + 'Q\n' + (res.additions || '');
    var full = concat([te('q\n'), body, te(tail)]);
    /* streams only this page uses are dropped, so the old text does not stay in the file */
    var old = env.streamRefs.slice();
    node.set(N('Contents'), ctx.register(ctx.flateStream(full)));
    var shared = new Set();
    doc.getPages().forEach(function (pg) {
      if (pg.node === node) return;
      var c = pg.node.get(N('Contents'));
      var list = isArr(deref(ctx, c)) ? arr(ctx, c) : [c];
      if (isRef(c)) shared.add(c.toString());
      list.forEach(function (r) { if (isRef(r)) shared.add(r.toString()); });
    });
    old.forEach(function (r) { if (!shared.has(r.toString())) { try { ctx.delete(r); } catch (e) {} } });
    return true;
  }

  /* Every output is checked: it opens in pdf-lib and pdf.js with the same number of pages. */
  async function verifyOut(bytes, pageCount) {
    var d2 = await P().PDFDocument.load(bytes.slice(0), { updateMetadata: false });
    if (d2.getPageCount() !== pageCount) throw new Error('The edited file lost pages.');
    var js = await openJs(bytes);
    try {
      if (js.numPages !== pageCount) throw new Error('The edited file does not open with all its pages.');
      var pg = await js.getPage(1); await pg.getTextContent(); pg.cleanup();
    } finally { try { js.destroy(); } catch (e) {} }
  }

  /* A page's drawing instructions as text, and the fonts it names (for checks; nothing here is run). */
  async function pageContent(input, pageIndex) {
    await ready();
    var doc = await loadLib(await toBytes(input));
    var page = doc.getPages()[pageIndex || 0];
    if (!page) throw new Error('Page out of range');
    var ctx = doc.context, c = deref(ctx, page.node.get(N('Contents')));
    var list = isArr(c) ? arr(ctx, c) : [page.node.get(N('Contents'))];
    var text = list.map(function (r) { var b = decodeStream(deref(ctx, r)); return b ? latin1(b) : ''; }).join('\n');
    var fonts = {};
    var fd = get(ctx, deref(ctx, page.node.Resources ? page.node.Resources() : get(ctx, page.node, 'Resources')), 'Font');
    if (isDict(fd)) fd.entries().forEach(function (e) { var f = deref(ctx, e[1]); fonts[e[0].decodeText()] = nameOf(get(ctx, f, 'BaseFont')) || ''; });
    return { text: text, fonts: fonts };
  }

  async function saveDoc(doc) {
    return await doc.save({ useObjectStreams: true, addDefaultPage: false, updateFieldAppearances: false });
  }

  /* edits: [{ page, rects:[{ x, y, w, h }] (points, top-left, as pdf.js shows the page at scale 1), text, size?, color?, bg?, force? }]
     or { page, add: true, x, y, text } to add a line. → Uint8Array with .report { ok, edits:[...], warnings } */
  async function applyEdits(input, edits, opts) {
    opts = opts || {};
    await ready();
    var bytes = await toBytes(input);
    var doc = await loadLib(bytes);
    var pages = doc.getPages();
    var fonts = new Map();
    var byPage = {};
    (edits || []).forEach(function (e, i) { if (e && isFinite(e.page) && e.page >= 0 && e.page < pages.length) { e._i = i; (byPage[e.page | 0] = byPage[e.page | 0] || []).push(e); } });
    var reports = [], changed = 0;
    var keys = Object.keys(byPage).map(Number).sort(function (a, b) { return a - b; });
    for (var k = 0; k < keys.length; k++) {
      var pi = keys[k];
      var page = pages[pi];
      if (opts.onProgress) opts.onProgress(k, keys.length);
      var env = await readPage(doc.context, page.node, fonts);
      var vt = viewOf(doc.context, page.node);
      var res = await editPage(doc, page, env, vt, byPage[pi], opts);
      if (commitPage(doc, page.node, env, res)) changed++;
      res.reports.forEach(function (r, i) { r._i = byPage[pi][i]._i; reports.push(r); });
      await tick();
    }
    reports.sort(function (a, b) { return a._i - b._i; });
    reports.forEach(function (r) { delete r._i; delete r._draw; });
    var out = changed ? await saveDoc(doc) : bytes;
    if (changed) await verifyOut(out, pages.length);
    var report = { ok: true, edits: reports, changed: changed, warnings: [] };
    reports.forEach(function (r) { r.warnings.forEach(function (w) { if (report.warnings.indexOf(w) < 0) report.warnings.push(w); }); });
    out = out instanceof Uint8Array ? out : new Uint8Array(out);
    out.report = report;
    return out;
  }

  /* What the engine sees under the boxes: the text, its font, and how an edit would be made. */
  async function inspect(input, pageIndex, rects) {
    await ready();
    var bytes = await toBytes(input);
    var doc = await loadLib(bytes);
    var page = doc.getPages()[pageIndex];
    if (!page) throw new Error('Page out of range');
    var env = await readPage(doc.context, page.node, new Map());
    var vt = viewOf(doc.context, page.node);
    var pl = plan(env, vt, { rects: rects }, new Set());
    if (!pl.ok) return { ok: false, reason: pl.reason };
    var dom = dominant(pl.para);
    var info = dom.info;
    /* invisible text (a scan's text layer) is never edited in place: the change would not show */
    var invisible = dom.tr === 3 || dom.tr === 7;
    var avail = '';
    if (pl.removable && !invisible) {
      var seen = {};
      Object.keys(info.u2c).forEach(function (u) { if (u.length === 1 && hasGlyph(info, info.u2c[u]) && !seen[u]) { seen[u] = 1; avail += u; } });
    }
    var mf = matchFont(info);
    var mk = MARK_RE.exec(pl.para.text);
    return { ok: true, text: pl.para.text, lines: pl.para.lines.length, align: pl.para.align, removable: pl.removable, invisible: invisible, why: invisible ? 'This text is part of a scanned picture.' : pl.why, method: pl.removable && !invisible ? 'inplace' : 'cover', font: styleSummary(dom), available: avail, retypeFont: mf.family + (mf.weight >= 600 ? ' Bold' : '') + (mf.italic ? ' Italic' : ''), match: { family: mf.family, weight: mf.weight, italic: mf.italic }, box: boxOf(pl.para, vt), fonts: uniqueFonts(pl.para), leading: pl.para.leading, marker: mk ? mk[0].trim() : null };
  }
  function uniqueFonts(para) { var seen = {}, out = []; para.glyphs.forEach(function (g) { var n = g.s.info.clean || g.s.info.name; if (!seen[n]) { seen[n] = 1; out.push(n); } }); return out; }

  /* ---------- paragraphs from pdf.js text content (for clicking and the overlay) ---------- */

  async function paragraphs(input, pageIndex) {
    await ready();
    var own = false, pdf;
    if (input && input._pdfjs) pdf = input._pdfjs;
    else { pdf = await openJs(await toBytes(input)); own = true; }
    try {
      var page = await pdf.getPage(pageIndex + 1);
      var vp = page.getViewport({ scale: 1 });
      var tc = await page.getTextContent();
      var items = [];
      (tc.items || []).forEach(function (it) {
        if (!it || typeof it.str !== 'string' || !it.str.length) return;
        var t = global.pdfjsLib.Util.transform(vp.transform, it.transform);
        var size = Math.hypot(t[2], t[3]);
        var len = Math.hypot(t[0], t[1]) || 1;
        if (!(size > 0.5)) return;
        var ux = [t[0] / len, t[1] / len];
        var up = [t[2] / size, t[3] / size];
        var st = (tc.styles && tc.styles[it.fontName]) || {};
        var asc = isFinite(st.ascent) && st.ascent > 0.3 ? st.ascent : 0.8, dsc = isFinite(st.descent) && st.descent < 0 ? st.descent : -0.2;
        var o = [t[4], t[5]];
        var along = o[0] * ux[0] + o[1] * ux[1], across = o[0] * up[0] + o[1] * up[1];
        var w = it.width || 0;
        if (Math.abs(ux[0]) < 0.5 && st.vertical) w = it.height || w;
        items.push({ str: it.str, o: o, ux: ux, up: up, size: size, along: along, across: across, end: along + w, w: w, asc: asc, dsc: dsc, font: it.fontName, family: st.fontFamily || 'sans-serif', angle: Math.round(Math.atan2(ux[1], ux[0]) * 180 / Math.PI) });
      });
      /* lines */
      items.sort(function (a, b) { return a.angle - b.angle || b.across - a.across || a.along - b.along; });
      var lines = [];
      items.forEach(function (it) {
        var best = null;
        for (var i = lines.length - 1; i >= 0 && i >= lines.length - 30; i--) {
          var L = lines[i];
          if (L.angle !== it.angle) continue;
          if (Math.abs(L.across - it.across) > Math.max(0.35 * Math.min(L.size, it.size), 0.6)) continue;
          var gap = it.along - L.end;
          if (gap < -0.6 * it.size || gap > 1.25 * Math.max(it.size, L.size)) continue;
          best = L; break;
        }
        if (!best) { best = { angle: it.angle, across: it.across, start: it.along, end: it.end, size: it.size, items: [], ux: it.ux, up: it.up }; lines.push(best); }
        best.items.push(it);
        best.end = Math.max(best.end, it.end);
        best.start = Math.min(best.start, it.along);
        best.size = Math.max(best.size, it.size);
      });
      lines.forEach(function (L) {
        L.items.sort(function (a, b) { return a.along - b.along; });
        var text = '', prevEnd = null, prev = null;
        L.items.forEach(function (it) {
          if (prevEnd != null && it.along - prevEnd > 0.15 * it.size && !/\s$/.test(text) && !/^\s/.test(it.str)) text += ' ';
          text += it.str; prevEnd = it.end; prev = it;
        });
        L.text = text.replace(/\s+$/, '');
        var counts = {};
        L.items.forEach(function (it) { counts[it.font] = (counts[it.font] || 0) + it.str.length; });
        L.font = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; })[0];
        var it0 = L.items.filter(function (x) { return x.font === L.font; })[0] || L.items[0];
        L.family = it0.family; L.asc = it0.asc; L.dsc = it0.dsc;
        /* the axis-aligned box of the line, from descent to ascent */
        var ux = L.ux, up = L.up;
        function pt(a, c) { return [ux[0] * a + up[0] * c, ux[1] * a + up[1] * c]; }
        /* along = dot(o, ux), across = dot(o, up): across grows towards the top of the glyphs */
        var hiC = L.across + L.asc * L.size, loC = L.across + L.dsc * L.size;
        var ps = [pt(L.start, hiC), pt(L.end, hiC), pt(L.start, loC), pt(L.end, loC)];
        var xs = ps.map(function (p) { return p[0]; }), ys = ps.map(function (p) { return p[1]; });
        L.rect = { x: Math.min.apply(null, xs), y: Math.min.apply(null, ys), w: Math.max.apply(null, xs) - Math.min.apply(null, xs), h: Math.max.apply(null, ys) - Math.min.apply(null, ys) };
      });
      lines = lines.filter(function (L) { return L.text.replace(/\s+/g, '').length; });
      /* paragraphs */
      lines.sort(function (a, b) { return a.angle - b.angle || b.across - a.across || a.start - b.start; });
      var paras = [];
      lines.forEach(function (L) {
        var best = null;
        for (var i = paras.length - 1; i >= 0 && i >= paras.length - 40; i--) {
          var Pp = paras[i], last = Pp.lines[Pp.lines.length - 1];
          if (Pp.angle !== L.angle) continue;
          if (Math.abs(last.size - L.size) > 0.2 * Math.max(last.size, L.size)) continue;
          var gap = last.across - L.across;
          if (gap < 0.6 * L.size || gap > 1.75 * L.size) continue;
          if (Pp.lines.length > 1 && Math.abs(gap - Pp.leading) > 0.3 * L.size) continue;
          var overlap = Math.min(last.end, L.end) - Math.max(last.start, L.start);
          if (overlap < Math.min(last.end - last.start, L.end - L.start) * 0.3 && Math.abs(last.start - L.start) > 2 * L.size) continue;
          if (Pp.lines.length === 1 && last.font !== L.font && (last.items.length === 1 || /:$/.test(last.text))) continue;
          if (/[.:!?]$/.test(last.text) && L.start - Pp.left > 0.8 * L.size && Pp.lines.length > 1) continue;
          best = Pp; break;
        }
        if (!best) { best = { angle: L.angle, lines: [], leading: 0, left: L.start }; paras.push(best); }
        if (best.lines.length) best.leading = (best.lines[0].across - L.across) / best.lines.length;
        best.lines.push(L);
        best.left = Math.min(best.left, L.start);
      });
      var out = paras.map(function (Pp, i) {
        var text = '';
        Pp.lines.forEach(function (L, k) { if (k) text += /[-­]$/.test(text) ? '' : ' '; text += L.text; });
        var r = Pp.lines.reduce(function (acc, L) {
          if (!acc) return Object.assign({}, L.rect);
          var x0 = Math.min(acc.x, L.rect.x), y0 = Math.min(acc.y, L.rect.y);
          return { x: x0, y: y0, w: Math.max(acc.x + acc.w, L.rect.x + L.rect.w) - x0, h: Math.max(acc.y + acc.h, L.rect.y + L.rect.h) - y0 };
        }, null);
        var L0 = Pp.lines[0];
        return { id: 'p' + pageIndex + '-' + i, page: pageIndex, text: text, rect: r, rects: Pp.lines.map(function (L) { return L.rect; }), lines: Pp.lines.map(function (L) { return { text: L.text, rect: L.rect }; }), size: Math.round(L0.size * 10) / 10, angle: L0.angle, family: L0.family, fontId: L0.font, leading: Pp.leading || L0.size * 1.2 };
      });
      page.cleanup();
      return { page: pageIndex, width: vp.width, height: vp.height, paragraphs: out };
    } finally { if (own) { try { pdf.destroy(); } catch (e) {} } }
  }

  /* ---------- find and replace ---------- */

  function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function findRe(query, opts) {
    var pat = escRe(query).replace(/\s+/g, '\\s+');
    if (opts.wholeWord) pat = (/^\w/.test(query) ? '(?<![\\w])' : '') + pat + (/\w$/.test(query) ? '(?![\\w])' : '');
    return new RegExp(pat, opts.caseSensitive ? 'g' : 'gi');
  }
  /* Matches per page, as line edits. → { count, pages:[{ page, edits:[{ page, rects, text, from }] }] } */
  async function findLines(input, query, opts) {
    opts = opts || {};
    var q = String(query || '');
    if (!q.trim()) return { count: 0, pages: [] };
    var bytes = await toBytes(input);
    var pdf = input && input._pdfjs ? input._pdfjs : await openJs(bytes);
    var own = !(input && input._pdfjs);
    var out = { count: 0, pages: [] };
    try {
      for (var p = 0; p < pdf.numPages; p++) {
        if (opts.pages && opts.pages.indexOf(p) < 0) continue;
        var pr = await paragraphs({ _pdfjs: pdf }, p);
        var edits = [];
        pr.paragraphs.forEach(function (para) {
          para.lines.forEach(function (L) {
            var re = findRe(q, opts), m, n = 0, txt = L.text;
            var replaced = txt.replace(re, function () { n++; return opts.replacement == null ? '' : String(opts.replacement); });
            if (!n) return;
            out.count += n;
            edits.push({ page: p, rects: [L.rect], text: replaced, from: txt, n: n });
          });
        });
        if (edits.length) out.pages.push({ page: p, edits: edits });
        if (p % 4 === 3) await tick();
      }
    } finally { if (own) { try { pdf.destroy(); } catch (e) {} } }
    return out;
  }
  async function findReplace(input, query, replacement, opts) {
    opts = Object.assign({}, opts || {}, { replacement: replacement == null ? '' : String(replacement) });
    var bytes = await toBytes(input);
    var found = await findLines(bytes, query, opts);
    var edits = [];
    found.pages.forEach(function (pg) { pg.edits.forEach(function (e) { edits.push(e); }); });
    if (!edits.length) { var same = bytes.slice(0); same.report = { ok: true, count: 0, edits: [], methods: {}, warnings: [] }; return same; }
    var spec = { find: String(query), with: opts.replacement, caseSensitive: !!opts.caseSensitive, wholeWord: !!opts.wholeWord };
    /* opts.style: "Replace with style" (the replacements get it); opts.method / opts.family: how edits are made */
    if (opts.style && typeof opts.style === 'object' && hasStyle(styleIn(opts.style))) spec.style = opts.style;
    var out = await applyEdits(bytes, edits.map(function (e) {
      var ed = { page: e.page, rects: e.rects, text: e.text, replace: spec, bg: opts.bg };
      if (opts.method === 'chosen') { ed.method = 'chosen'; if (opts.family) ed.family = opts.family; }
      else if (opts.method === 'original') ed.method = 'original';
      return ed;
    }), opts);
    var methods = {};
    var count = 0;
    out.report.edits.forEach(function (r) { if (r.method && r.method !== 'none' && r.method !== 'unchanged') { methods[r.method] = (methods[r.method] || 0) + (r.n || 1); count += (r.n || 1); } });
    out.report.count = count;
    out.report.found = found.count;
    out.report.methods = methods;
    return out;
  }

  /* ---------- remove the old text completely (the redaction pipeline), then type the new text again ---------- */

  async function removeOld(parentInput, edit, opts) {
    opts = opts || {};
    await ready();
    if (!LE.pdfSecurity || !LE.pdfSecurity.redact) throw new Error('The redaction tools are not loaded.');
    var bytes = await toBytes(parentInput);
    var bg = bgOf(edit);
    var marks = [{ page: edit.page, rects: (edit.rects || []).map(function (r) { var pad = 0.6; return { x: r.x - pad, y: r.y - pad, w: r.w + pad * 2, h: r.h + pad * 2 }; }) }];
    var red = await LE.pdfSecurity.redact(bytes, marks, { mode: 'searchable', removeMetadata: false, label: '', boxColor: bg, keepAnnots: true, dpi: opts.dpi || 200 });
    if (!red || !red.length || !red.report || red.report.error) throw new Error((red && red.report && red.report.error) || 'The old text could not be removed.');
    var pageMode = red.report.pageModes ? red.report.pageModes[edit.page] : null;
    /* type the new text on the cleaned page, in the font the cover used */
    var out = red;
    if (String(edit.text || '').trim() && opts.layout) out = await drawLayout(red, edit, opts.layout, opts.font || opts.layout.font);
    var rep = { ok: !!(red.report.verify && red.report.verify.ok), method: 'removed', pageMode: pageMode || 'searchable', verify: red.report.verify, warnings: [] };
    if (pageMode === 'image') rep.warnings.push('To remove it for good, page ' + (edit.page + 1) + ' was rebuilt as a picture. Its other text can no longer be selected or searched.');
    out = out instanceof Uint8Array ? out : new Uint8Array(out);
    out.report = rep;
    return out;
  }
  async function drawLayout(bytes, edit, lay, fontInfoLike) {
    var doc = await loadLib(bytes);
    var page = doc.getPages()[edit.page];
    var para = { lines: lay.lines.map(function (l, i) { return { c: l.c, start: l.start, end: l.end, first: i }; }), left: lay.left, right: lay.right, align: lay.align, leading: lay.leading, size: lay.size, ux: lay.ux, uy: lay.uy };
    var size = edit.size || lay.size;
    var ps = await projStyle(doc, page, fontInfoLike || { clean: '', flags: 0 }, edit.size ? { size: edit.size } : null, lay.size, edit.color || lay.color || [0, 0, 0]);
    var rep = { warnings: [] };
    var draw = retypeOps(para, String(edit.text), ps, rep);
    var ctx = doc.context;
    var s = ctx.register(ctx.flateStream('q\n' + draw + 'Q\n'));
    var c = page.node.get(N('Contents'));
    var list = isArr(deref(ctx, c)) ? arr(ctx, c) : c ? [c] : [];
    list.push(s);
    page.node.set(N('Contents'), ctx.obj(list));
    var out = await saveDoc(doc);
    await verifyOut(out, doc.getPageCount());
    return out;
  }

  /* ---------- public API ---------- */

  LE.pdfEditText = {
    version: VERSION,
    ready: ready,
    /* pdf.js text grouped into lines and paragraphs, in points with a top-left origin as the page is shown. */
    paragraphs: paragraphs,
    /* The engine's reading of the text under rects: text, font, whether it can be edited in place. */
    inspect: inspect,
    /* Applies edits (replace, delete with text '', restyle with size/color, add with { add: true, x, y }). */
    apply: applyEdits,
    /* Find (count and line edits) and replace across the document with the same strategies. */
    find: function (input, query, opts) { return findLines(input, query, opts).then(function (f) { return { count: f.count, pages: f.pages.map(function (p) { return { page: p.page, lines: p.edits.map(function (e) { return { text: e.from, rects: e.rects, n: e.n }; }) }; }) }; }); },
    findReplace: findReplace,
    addText: function (input, spec, opts) { return applyEdits(input, [Object.assign({ add: true }, spec)], opts); },
    deleteText: function (input, spec, opts) { return applyEdits(input, [Object.assign({}, spec, { text: '' })], opts); },
    /* After "Covered and retyped": the redaction pipeline takes the old text out of the parent file, then the new text is typed again. */
    removeOld: removeOld,
    matchFont: function (name, flags) { return matchFont({ clean: String(name || '').replace(/^[A-Z]{6}\+/, ''), flags: flags || 0 }); },
    styleOf: function (name, flags) { return styleOf({ clean: String(name || '').replace(/^[A-Z]{6}\+/, ''), flags: flags || 0 }); },
    /* The marker a paragraph's text starts with ("•", "1.", "a)"), or null. */
    listMarker: function (text) { var m = MARK_RE.exec(String(text || '')); return m ? m[0].trim() : null; },
    _internal: { lex: lex, findRe: findRe, parseToUnicode: parseToUnicode, viewOf: viewOf, isRich: isRich, normSpans: normSpans, caseSpans: caseSpans, listSpans: listSpans, pageContent: pageContent }
  };
})(window);

/* =====================================================================
   Studio: the "Edit text" mode, the inline rich editor on the page, the panel (how edits are made, find and replace,
   add text, the edits with before/after), the overlay and the history. Registered through PS.panels / PS.overlays /
   PS.placers only.
   The editor is a sanitised contenteditable: plain text and our own styled spans (span.pet-s with data-st), nothing
   else. Text from a PDF is set with text nodes, never as HTML. Other modules can supply paragraphs for pages the file
   has no usable text for (PS.editText.registerProvider), handle their edits (onVirtualApply) and add panel sections
   (addSection).
   ===================================================================== */
(function (global) {
  'use strict';
  var LE = global.LE, PS = global.PS, d = document;
  if (!LE || !LE.pdfEditText || !PS || !PS.panels || !PS.S || PS.editText && !PS.editText.__leStub) return;
  var S = PS.S, API = LE.pdfEditText;
  var el = PS.el, esc = PS.esc;
  var TOOL = 'edittext';
  var STUB = PS.editText && PS.editText.__leStub ? PS.editText : null;
  var STROKE = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var I = {
    edittext: '<path d="M4 7V5h11v2M9.5 5v14M7.5 19h4"/><path d="M18 8v11M16 8h4M16 19h4"/>',
    check: '<path d="M5 12.5l4.5 4.5L19.5 7"/>',
    swap: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
    cover: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 12h10"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6"/><path d="M6 7l1 12.5A1.5 1.5 0 0 0 8.5 21h7a1.5 1.5 0 0 0 1.5-1.5L18 7M9 7V4h6v3"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    minus: '<path d="M6 12h12"/>',
    plus: '<path d="M12 6v12M6 12h12"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    shield: '<path d="M12 3 5 6v5c0 4.5 3 8.2 7 10 4-1.8 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>',
    add: '<path d="M4 7V5h11v2M9.5 5v14M7.5 19h4"/><path d="M18 12v8M14 16h8"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    bold: '<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z"/>',
    italic: '<path d="M10 5h8M6 19h8M14 5l-4 14"/>',
    underline: '<path d="M7 4v7a5 5 0 0 0 10 0V4M5 20h14"/>',
    strike: '<path d="M4 12h16"/><path d="M16 6.8A4.5 3.6 0 0 0 12 5c-2.4 0-4 1.3-4 3 0 1.3.8 2.2 2.4 2.8M8 17.2A4.6 3.6 0 0 0 12 19c2.6 0 4.2-1.3 4.2-3.1 0-.6-.2-1.2-.6-1.7"/>',
    sup: '<path d="M4 9l7 9M11 9l-7 9"/><path d="M15 5.2a2 2 0 0 1 3.8.8c0 1.7-3.8 2.4-3.8 4.5h4"/>',
    sub: '<path d="M4 6l7 9M11 6l-7 9"/><path d="M15 14.2a2 2 0 0 1 3.8.8c0 1.7-3.8 2.4-3.8 4.5h4"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
    clear: '<path d="M5 5h11M10.5 5 8 19M14 14l6 6M20 14l-6 6"/>',
    lines: '<path d="M9 6h11M9 12h11M9 18h11M4 4v16M2.5 6 4 4l1.5 2M2.5 18 4 20l1.5-2"/>',
    spacing: '<path d="M4 18 8 6l4 12M5.5 14h5M14 18l3-8 3 8"/>',
    read: '<path d="M4 7V5h4M20 7V5h-4M4 17v2h4M20 17v2h-4"/><path d="M8 10h8M8 14h5"/>'
  };
  function ic(n) { return STROKE + (I[n] || '') + '</svg>'; }
  function btn(cls, html, attrs) { var b = el('button', cls, html); b.type = 'button'; Object.keys(attrs || {}).forEach(function (k) { b.setAttribute(k, attrs[k]); }); return b; }
  function say(m, ms) { if (PS.say) PS.say(m, ms); }
  function q(s, r) { return (r || d).querySelector(s); }
  function plural(n, a, b) { return n + ' ' + (n === 1 ? a : (b || a + 's')); }
  function clip(s, n) { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function clampN(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function geom() { return PS.geom || { rotateBox: function (b) { return b; }, baseSize: function (ref) { return PS.refSize(ref); }, pct: function (b, s) { return 'left:' + (b.x / s.w * 100) + '%;top:' + (b.y / s.h * 100) + '%;width:' + (b.w / s.w * 100) + '%;height:' + (b.h / s.h * 100) + '%;'; } }; }
  function hex(rgb) { return '#' + rgb.map(function (v) { var h = Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16); return h.length < 2 ? '0' + h : h; }).join(''); }
  function rgbOf(hx) { var m = /^#?([0-9a-f]{6})$/i.exec(String(hx || '')); if (!m) return null; var n = parseInt(m[1], 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
  function store(key, val) { try { if (val === undefined) return JSON.parse(localStorage.getItem(key) || 'null'); localStorage.setItem(key, JSON.stringify(val)); } catch (e) { return null; } return val; }

  var METHOD = {
    inplace: { label: 'Edited in place', short: 'In place', tone: 'ok', icon: 'check', note: 'Same font, size and colour. The old words are gone from the file.' },
    retype: { label: 'Retyped in a matching font', short: 'Retyped', tone: 'info', icon: 'swap', note: 'The old words were taken out and the text was typed again in the closest font, because the file’s own font lacked a letter or a new style was chosen.' },
    cover: { label: 'Covered and retyped', short: 'Covered', tone: 'warn', icon: 'cover', note: 'The old words are still in the file, under a box in the background colour. Remove them completely before you share it.' },
    removed: { label: 'Old text removed completely', short: 'Removed', tone: 'ok', icon: 'shield', note: 'The old words were taken out with the redaction tools and checked.' }
  };
  /* "How edits are made" (persisted per device) */
  var STYLE_METHODS = [
    { id: 'auto', label: 'Automatic', note: 'In place when the file’s font allows it. Mixed styles are typed again in matching fonts.' },
    { id: 'original', label: 'Keep the original font where possible', note: 'Only the words that need a new font, weight or slant are typed again.' },
    { id: 'chosen', label: 'Always use a chosen font', note: 'Every edit is typed again in the font you pick.' }
  ];
  var HIGHLIGHTS = [['', 'None'], ['#fff176', 'Yellow'], ['#b9f6ca', 'Green'], ['#b3e5fc', 'Blue'], ['#f8bbd0', 'Pink'], ['#ffcc80', 'Orange'], ['#e0e0e0', 'Grey']];
  var CASES = [['none', 'As typed'], ['upper', 'UPPER'], ['lower', 'lower'], ['title', 'Title']];
  var ALIGNS = [['', 'Align: as it is'], ['left', 'Left'], ['center', 'Centre'], ['right', 'Right'], ['justify', 'Justify']];
  var KEYS = ['family', 'weight', 'italic', 'underline', 'strike', 'color', 'highlight', 'size', 'sup', 'sub'];

  var saved = store('le-pet-method') || {};
  var ET = { meta: {}, paras: {}, open: null, busy: false, adding: false, pane: null,
    find: { q: '', r: '', cs: false, ww: false, count: null, pending: 0, pages: 'all', range: '', withStyle: false, style: { weight: 700 } },
    preview: null, method: /^(auto|original|chosen)$/.test(saved.method) ? saved.method : 'auto', chosenFamily: saved.family || 'Arimo',
    toolStyle: {}, virtual: {}, vpend: {}, providers: [], vhooks: {}, rhook: null, sections: [], job: null, offer: null };
  /* a stand-in may have collected providers, hooks and sections before this module arrived */
  if (STUB) {
    (STUB._providers || []).forEach(function (fn) { if (typeof fn === 'function') ET.providers.push(fn); });
    (STUB._sections || []).forEach(function (s) { if (s && typeof s.render === 'function') ET.sections.push(s); });
    var sh = STUB._vhooks || {}; Object.keys(sh).forEach(function (k) { if (typeof sh[k] === 'function') ET.vhooks[k] = sh[k]; });
  }
  (function () { try { var qp = new URLSearchParams(global.location.search); if (qp.get('panel') === TOOL && qp.get('job')) ET.job = qp.get('job'); } catch (e) {} })();

  /* ---------- page text (pdf.js), cached per document page ---------- */
  function parasFor(ref) {
    if (!ref || !ref.docId || !S.docs[ref.docId]) return null;
    var key = ref.docId + ':' + ref.pageIndex;
    var c = ET.paras[key];
    if (c && c.done) return c.value;
    if (!c) {
      c = ET.paras[key] = { done: false };
      API.paragraphs(S.docs[ref.docId], ref.pageIndex).then(function (v) { c.done = true; c.value = v; PS.refreshOverlays(); }, function () { c.done = true; c.value = { paragraphs: [] }; });
    }
    return null;
  }
  function parasAsync(ref) {
    var v = parasFor(ref);
    if (v) return Promise.resolve(v);
    return API.paragraphs(S.docs[ref.docId], ref.pageIndex).then(function (x) { ET.paras[ref.docId + ':' + ref.pageIndex] = { done: true, value: x }; return x; });
  }

  /* ---------- virtual paragraphs: text other modules read for a page (a scan, the modern reader) ---------- */
  function vkey(ref) { return ref.docId + ':' + ref.pageIndex; }
  function normVirtual(pp, ref, k, j) {
    var st = pp.style || {};
    var rect = pp.rect || (pp.rects && pp.rects[0]);
    var out = Object.assign({}, pp, {
      id: String(pp.id != null ? pp.id : 'v' + (k || 0) + '-' + (j || 0)),
      page: ref ? ref.pageIndex : pp.page,
      rect: rect,
      rects: Array.isArray(pp.rects) && pp.rects.length ? pp.rects : [rect],
      text: String(pp.text == null ? '' : pp.text),
      size: +pp.size || +st.size || 11,
      family: pp.family || st.family || 'sans-serif',
      source: pp.source || 'ocr',
      virtual: true
    });
    out.leading = +pp.leading || (pp.lineHeight ? pp.lineHeight * out.size : out.size * 1.2);
    return out;
  }
  function okRect(r) { return r && isFinite(r.x) && isFinite(r.y) && r.w > 0 && r.h > 0; }
  function askProviders(ref, force) {
    var key = vkey(ref);
    if (ET.vpend[key] && !force) return ET.vpend[key];
    var docId = ref.docId, page = ref.pageIndex;
    var p = Promise.all(ET.providers.map(function (fn) {
      try { return Promise.resolve(fn(docId, page)).catch(function () { return null; }); } catch (e) { return Promise.resolve(null); }
    })).then(function (lists) {
      var paras = [];
      lists.forEach(function (l, k) { if (Array.isArray(l)) l.forEach(function (pp, j) { if (pp && okRect(pp.rect || (pp.rects && pp.rects[0]))) paras.push(normVirtual(pp, ref, k, j)); }); });
      ET.virtual[key] = { paragraphs: paras, at: Date.now() };
      PS.refreshOverlays();
      return ET.virtual[key];
    });
    ET.vpend[key] = p;
    return p;
  }
  function virtualFor(ref) {
    if (!ref || !ref.docId) return null;
    var v = ET.virtual[vkey(ref)];
    if (v) return v;
    if (ET.providers.length) askProviders(ref);
    return null;
  }
  function virtualList(ref) { var v = virtualFor(ref); return v && Array.isArray(v.paragraphs) ? v.paragraphs : []; }
  /* normal paragraphs a virtual one stands for are not drawn twice */
  function visibleParas(list, vl) {
    if (!vl.length) return list;
    return list.filter(function (p) {
      var cx = p.rect.x + p.rect.w / 2, cy = p.rect.y + p.rect.h / 2;
      return !vl.some(function (v) { var r = v.rect; return cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h; });
    });
  }
  function wordsOf(para) {
    if (Array.isArray(para.words)) return para.words;
    var out = [];
    (para.lines || []).forEach(function (l) { if (l && Array.isArray(l.words)) out = out.concat(l.words); });
    return out;
  }

  function baseSize(ref) { return geom().baseSize(ref); }
  function toBase(pt, ref) {
    var b = baseSize(ref), rot = ((ref.rotation || 0) % 360 + 360) % 360;
    if (rot === 90) return { x: pt.y, y: b.h - pt.x };
    if (rot === 180) return { x: b.w - pt.x, y: b.h - pt.y };
    if (rot === 270) return { x: b.w - pt.y, y: pt.x };
    return { x: pt.x, y: pt.y };
  }
  function paraAt(list, pt) {
    var best = null, ba = Infinity;
    list.forEach(function (p) {
      var r = p.rect, pad = 3;
      if (!r || pt.x < r.x - pad || pt.x > r.x + r.w + pad || pt.y < r.y - pad || pt.y > r.y + r.h + pad) return;
      var a = r.w * r.h;
      if (a < ba) { ba = a; best = p; }
    });
    return best;
  }

  /* ---------- the chain of edits behind a document ---------- */
  function chainOf(docId) {
    var out = [], cur = docId, guard = 0;
    while (cur && ET.meta[cur] && guard++ < 500) { out.unshift(Object.assign({ id: cur }, ET.meta[cur])); cur = ET.meta[cur].parent; }
    return out;
  }
  function currentDocId() { var r = S.pages[S.current]; return (r && r.docId) || (S.pages.filter(function (x) { return x.docId; })[0] || {}).docId || null; }
  function docIdsInUse() { var ids = []; S.pages.forEach(function (r) { if (r.docId && ids.indexOf(r.docId) < 0) ids.push(r.docId); }); return ids; }

  /* Replace a source document by its edited copy. Refs keep rotation, order and annotations; Undo brings the old one back. */
  function swapDocs(pairs, label) {
    pairs.forEach(function (pr) {
      var oldId = pr[0], doc = pr[1];
      S.docs[doc.id] = doc;
      S.docNames[doc.id] = S.docNames[oldId] || doc.name;
      if (S.formValues && S.formValues[oldId]) S.formValues[doc.id] = JSON.parse(JSON.stringify(S.formValues[oldId]));
      if (S.fields && S.fields.some(function (f) { return f.docId === oldId; })) S.fields = S.fields.concat(S.fields.filter(function (f) { return f.docId === oldId; }).map(function (f) { return Object.assign({}, f, { docId: doc.id, key: doc.id + '|' + f.name }); }));
    });
    PS.commitPages(function () { S.pages.forEach(function (r) { pairs.forEach(function (pr) { if (r.docId === pr[0]) r.docId = pr[1].id; }); }); }, label || 'Edit text');
    if (PS.find && PS.find.reset) PS.find.reset();
  }

  /* ---------- background colour under a box, from the rendered page ---------- */
  function sampleBg(ref, box) {
    try {
      var p = PS.pageEls[ref.uid];
      var c = p && p._canvas;
      if (!c || c.width < 4) return [1, 1, 1];
      var size = p._size || PS.refSize(ref);
      var b = geom().rotateBox(box, ref, baseSize(ref));
      var sx = c.width / size.w, sy = c.height / size.h;
      var g = c.getContext('2d');
      var pts = [], m = 2.5;
      for (var i = 0; i <= 8; i++) {
        var fx = b.x + b.w * i / 8;
        pts.push([fx, b.y - m], [fx, b.y + b.h + m]);
        var fy = b.y + b.h * i / 8;
        pts.push([b.x - m, fy], [b.x + b.w + m, fy]);
      }
      var rs = [], gs = [], bs = [];
      pts.forEach(function (pt) {
        var x = Math.round(pt[0] * sx), y = Math.round(pt[1] * sy);
        if (x < 0 || y < 0 || x >= c.width || y >= c.height) return;
        var px = g.getImageData(x, y, 1, 1).data;
        rs.push(px[0]); gs.push(px[1]); bs.push(px[2]);
      });
      if (!rs.length) return [1, 1, 1];
      function med(a) { a.sort(function (x, y) { return x - y; }); return a[a.length >> 1] / 255; }
      return [med(rs), med(gs), med(bs)];
    } catch (e) { return [1, 1, 1]; }
  }

  /* ---------- mode ---------- */
  function isOn() { return S.tool === TOOL; }
  function start(withPanel) {
    if (!S.pages.length) { say('Open a PDF first, then click any text to change it.'); return; }
    if (withPanel && !PS.isPhone() && S.panel !== 'edittext') PS.openPanel('edittext');
    setTimeout(function () { if (S.tool !== TOOL) PS.setTool(TOOL); }, 0);
  }
  function stop() { closeEditor(); closeOffer(); ET.adding = false; if (S.tool === TOOL) PS.setTool('select'); }
  function toggle() { if (isOn()) stop(); else start(!PS.isPhone() && global.matchMedia && global.matchMedia('(min-width: 1024px)').matches); }

  var prevHint = PS.toolHint;
  PS.toolHint = function (tool) {
    if (tool === TOOL) return ET.adding ? (PS.isPhone() ? 'Tap' : 'Click') + ' where the new text should start' : (PS.isPhone() ? 'Tap any text to change it' : 'Click any text to change it · Esc to stop');
    return prevHint ? prevHint(tool) : '';
  };
  function refreshHint() { if (PS.E && PS.E.hint && isOn()) { PS.E.hint.hidden = false; PS.E.hint.textContent = PS.toolHint(TOOL); } }

  /* The mode follows the tool: leaving it closes the editor. */
  if (global.MutationObserver) new MutationObserver(function () {
    var on = d.body.getAttribute('data-tool') === TOOL;
    d.body.classList.toggle('pet-on', on);
    if (!on) { closeEditor(); closeOffer(); ET.adding = false; }
    PS.refreshOverlays();
    renderPanel();
  }).observe(d.body, { attributes: true, attributeFilter: ['data-tool'] });

  /* ---------- overlay: what can be clicked, what was read from a picture, and what was edited ---------- */
  PS.overlays.edittext = function (slot, ref, i, p) {
    var on = isOn();
    var pr = on ? parasFor(ref) : null;
    var vl = on ? virtualList(ref) : [];
    var size = p._size || PS.refSize(ref), base = baseSize(ref);
    var edits = on ? chainOf(ref.docId).filter(function (m) { return m.page === ref.pageIndex && m.report && m.report.box; }) : [];
    var key = [on, ref.docId, ref.rotation, pr ? pr.paragraphs.length : -1, vl.length, (ET.virtual[vkey(ref)] || {}).at || 0, edits.length, ET.open && ET.open.uid === ref.uid ? ET.open.para.id : '', size.w, size.h].join('|');
    if (slot._petKey === key) return;
    slot._petKey = key;
    slot.innerHTML = '';
    if (!on) return;
    var G = geom();
    function boxFor(para, virtual) {
      var b = G.rotateBox(para.rect, ref, base);
      var n = el('i', 'pet-box' + (virtual ? ' is-virtual' : '') + (ET.open && ET.open.uid === ref.uid && ET.open.para.id === para.id ? ' is-active' : ''));
      n.setAttribute('style', G.pct({ x: b.x - 2, y: b.y - 1.5, w: b.w + 4, h: b.h + 3 }, size));
      n.setAttribute(virtual ? 'data-pet-vpara' : 'data-pet-para', para.id);
      slot.appendChild(n);
    }
    if (pr) visibleParas(pr.paragraphs, vl).forEach(function (para) { boxFor(para, false); });
    vl.forEach(function (para) {
      boxFor(para, true);
      /* words read with low confidence get a dotted underline, so they are checked first */
      wordsOf(para).forEach(function (w) {
        var bb = w && (w.bbox || w.rect);
        if (!w || !okRect(bb) || !(w.confidence < 60)) return;
        var b = G.rotateBox({ x: bb.x, y: bb.y + bb.h - 1, w: bb.w, h: 2 }, ref, base);
        var u = el('i', 'pet-unsure');
        u.setAttribute('style', G.pct(b, size));
        u.setAttribute('aria-hidden', 'true');
        slot.appendChild(u);
      });
    });
    edits.forEach(function (m) {
      var M = METHOD[m.report.method] || METHOD.inplace;
      var b = G.rotateBox(m.report.box, ref, base);
      var t = el('span', 'pet-badge is-' + M.tone, ic(M.icon) + '<span>' + esc(M.short) + '</span>');
      t.setAttribute('style', 'left:' + ((b.x + b.w) / size.w * 100) + '%;top:' + (b.y / size.h * 100) + '%;');
      t.setAttribute('title', M.label);
      slot.appendChild(t);
    });
  };

  /* ---------- clicking on a page ---------- */
  PS.placers[TOOL] = function (pt, ref) {
    if (ET.busy) return null;
    closeOffer();
    if (!ref.docId || !S.docs[ref.docId]) { say('This page has no text from a file. Add text with the Text tool.'); return null; }
    var bp = toBase(pt, ref);
    parasAsync(ref).then(function (pr) {
      if (ET.adding) { openAdd(ref, bp, pr); return; }
      var vl = virtualList(ref);
      var vpara = paraAt(vl, bp);
      if (vpara) {
        if (ET.open && ET.open.uid === ref.uid && ET.open.para.id === vpara.id) return;
        commitOrClose().then(function () { openEditor(ref, vpara, { virtual: true }); });
        return;
      }
      var para = paraAt(visibleParas(pr.paragraphs, vl), bp);
      if (!para) {
        if (ET.open) { commitOrClose(); return; }
        if (!pr.paragraphs.length && !vl.length) { noText(ref, bp); return; }
        say('Click on a line of text to change it, or use Add text for new words.', 4200);
        return;
      }
      if (ET.open && ET.open.uid === ref.uid && ET.open.para.id === para.id) return;
      commitOrClose().then(function () { openEditor(ref, para); });
    }, function () { say('The text on this page could not be read.'); });
    return null;
  };

  /* A page with no text to change: ask the providers (a scan reader), else offer to read the page. */
  function noText(ref, bp) {
    if (ET.providers.length) {
      /* providers answer with what was read already; reading a page waits for the person (the offer below) */
      askProviders(ref, true).then(function (v) {
        var vp = v.paragraphs.length ? paraAt(v.paragraphs, bp) : null;
        if (vp) openEditor(ref, vp, { virtual: true });
        else if (v.paragraphs.length) say((PS.isPhone() ? 'Tap' : 'Click') + ' the words you want to change.', 4000);
        else offerEditable(ref, bp);
      });
      return;
    }
    offerEditable(ref, bp);
  }
  /* back: put the focus back where it was before the offer took it (only when it is still in the offer) */
  function closeOffer(back) {
    var o = ET.offer; ET.offer = null;
    var had = o && o.contains(document.activeElement), to = o && o._from;
    if (o && o.parentNode) o.parentNode.removeChild(o);
    if (back && had && to && to.isConnected && to !== document.body) { try { to.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  function offerEditable(ref, bp) {
    closeOffer();
    var p = PS.pageEls[ref.uid];
    say('This page is a picture of text. Read it first to change its words.', 5000);
    if (!p) return;
    var size = p._size || PS.refSize(ref), base = baseSize(ref);
    var b = geom().rotateBox({ x: bp.x, y: bp.y, w: 1, h: 1 }, ref, base);
    var card = el('div', 'pet-offer');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', 'Read and make editable');
    card._from = document.activeElement;
    card.style.left = clampN(b.x / size.w * 100, 2, 70) + '%';
    card.style.top = clampN(b.y / size.h * 100, 2, 88) + '%';
    card.appendChild(el('p', 'pet-offer-t', '<strong>No text to change here yet</strong><span>This page looks like a picture of text. Read it on this device, then change the words like normal text.</span>'));
    var go = btn('btn btn-primary btn-sm pet-offer-go', ic('read') + '<span>' + offerLabel() + '</span>', { 'data-pet-act': 'editable', 'data-le-help': 'edittext-editable' });
    var x = btn('pet-ib', ic('close'), { 'aria-label': 'Close', title: 'Close' });
    var row = el('div', 'pet-offer-a');
    row.appendChild(go); row.appendChild(x);
    card.appendChild(row);
    ['pointerdown', 'mousedown', 'click'].forEach(function (ev) { card.addEventListener(ev, function (e) { e.stopPropagation(); }); });
    go.addEventListener('click', function () { closeOffer(); makeEditable(ref); });
    x.addEventListener('click', function () { closeOffer(true); });
    card.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeOffer(true); } });
    p.appendChild(card);
    ET.offer = card;
    setTimeout(function () { try { go.focus({ preventScroll: true }); } catch (e) {} }, 30);
  }
  /* Make text editable (le-pdf-editable.js) reads this page at once when it is here; else the panel opens at its job. */
  function offerLabel() { return PS.editable && PS.editable.makePage ? 'Make this page editable' : 'Read and make editable'; }
  function makeEditable(ref) {
    if (PS.editable && PS.editable.makePage && ref) PS.editable.makePage(ref.uid);
    else openJob('editable');
  }
  /* ?panel=edittext&job=<job>: opens the panel at the section that does the job (a module adds it with addSection). */
  function openJob(job) {
    ET.job = job || null;
    try { var u = new URL(global.location.href); u.searchParams.set('panel', TOOL); if (job) u.searchParams.set('job', job); else u.searchParams.delete('job'); global.history.replaceState(global.history.state, '', u.toString()); } catch (e) {}
    if (S.panel !== 'edittext') PS.openPanel('edittext'); else renderPanel();
    setTimeout(focusJob, 40);
    try { global.dispatchEvent(new CustomEvent('le-edittext-job', { detail: { job: job } })); } catch (e) {}
  }
  function focusJob() {
    var pane = ET.pane;
    if (!pane || !ET.job) return;
    var n = q('[data-pet-job="' + ET.job + '"]', pane);
    if (!n) return;
    if (n.tagName === 'DETAILS') n.open = true;
    try { n.scrollIntoView({ block: 'nearest' }); } catch (e) {}
  }

  /* ---------- the rich editor: runs <-> DOM ---------- */
  function cleanSt(st) {
    var o = {};
    KEYS.forEach(function (k) { var v = st && st[k]; if (v != null && v !== '') o[k] = v; });
    return o;
  }
  function sameSt(a, b) { return JSON.stringify(cleanSt(a)) === JSON.stringify(cleanSt(b)); }
  function lastLeaf(n) { while (n && n.lastChild) n = n.lastChild; return n; }
  /* The editor's content as runs [{ text, st }]; bad: something other than our spans got in (a paste, the browser). */
  function readRuns(ed) {
    var runs = [], bad = false, tail = lastLeaf(ed);
    function push(t, st) { if (!t) return; var l = runs[runs.length - 1]; if (l && sameSt(l.st, st)) l.text += t; else runs.push({ text: t, st: st }); }
    function walk(node, st, depth) {
      for (var c = node.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3) push(c.nodeValue.replace(/\r/g, '').replace(/\u00a0/g, ' '), st);
        else if (c.nodeType === 1) {
          var tag = c.tagName;
          if (tag === 'BR') { if (c !== tail) push('\n', st); }
          else if (tag === 'SPAN' && c.classList.contains('pet-s')) {
            if (depth > 0) bad = true;
            var own = {};
            try { own = JSON.parse(c.getAttribute('data-st') || '{}') || {}; } catch (e) { own = {}; bad = true; }
            walk(c, Object.assign({}, st, cleanSt(own)), depth + 1);
          } else {
            bad = true;
            if ((tag === 'DIV' || tag === 'P' || tag === 'LI') && runs.length && !/\n$/.test(runs[runs.length - 1].text)) push('\n', st);
            walk(c, st, depth + 1);
          }
        } else bad = true;
      }
    }
    walk(ed, {}, 0);
    return { runs: runs, bad: bad, text: runs.map(function (r) { return r.text; }).join('') };
  }
  function fontCss(family) {
    var f = String(family || '');
    var style = '';
    try { var m = LE.fonts && LE.fonts.list ? LE.fonts.list({ families: [f] })[0] : null; style = m ? m.style : ''; } catch (e) { style = ''; }
    return '"' + f.replace(/["\\]/g, '') + '", ' + (style === 'serif' ? 'Georgia, serif' : style === 'mono' ? 'ui-monospace, monospace' : 'Helvetica, Arial, sans-serif');
  }
  var loadedFonts = {};
  function loadFont(family) {
    if (!family || loadedFonts[family] || !LE.fonts || !LE.fonts.load) return;
    loadedFonts[family] = true;
    try { LE.fonts.load(family).catch(function () {}); } catch (e) {}
  }
  function cssFor(n, st) {
    if (st.family) { n.style.fontFamily = fontCss(st.family); loadFont(st.family); }
    if (st.weight != null) n.style.fontWeight = String(st.weight);
    if (st.italic != null) n.style.fontStyle = st.italic ? 'italic' : 'normal';
    var dec = [];
    if (st.underline) dec.push('underline');
    if (st.strike) dec.push('line-through');
    if (st.underline != null || st.strike != null) n.style.textDecorationLine = dec.length ? dec.join(' ') : 'none';
    if (st.color) n.style.color = st.color;
    if (st.highlight) n.style.backgroundColor = st.highlight === 'none' ? 'transparent' : st.highlight;
    var sz = st.size ? st.size : null;
    if (st.sup || st.sub) { n.style.verticalAlign = st.sup ? 'super' : 'sub'; n.style.fontSize = sz ? 'calc(' + (sz * 0.62) + 'px * var(--z, 1))' : '0.62em'; }
    else if (sz) n.style.fontSize = 'calc(' + sz + 'px * var(--z, 1))';
  }
  function writeRuns(ed, runs, wrapAll) {
    ed.textContent = '';
    runs.forEach(function (r) {
      if (!r.text) return;
      var st = cleanSt(r.st), host = ed;
      if (Object.keys(st).length || wrapAll) {
        host = d.createElement('span');
        host.className = 'pet-s';
        host.setAttribute('data-st', JSON.stringify(st));
        cssFor(host, st);
        ed.appendChild(host);
      }
      r.text.split('\n').forEach(function (part, i) {
        if (i) host.appendChild(d.createElement('br'));
        if (part) host.appendChild(d.createTextNode(part));
      });
    });
    var all = runs.map(function (r) { return r.text; }).join('');
    if (/\n$/.test(all)) ed.appendChild(d.createElement('br'));
  }
  function textLen(node) {
    var n = 0;
    (function walk(x) { for (var c = x.firstChild; c; c = c.nextSibling) { if (c.nodeType === 3) n += c.nodeValue.length; else if (c.nodeType === 1) { if (c.tagName === 'BR') n += 1; else walk(c); } } })(node);
    return n;
  }
  function offsetIn(ed, node, off) {
    try { var r = d.createRange(); r.setStart(ed, 0); r.setEnd(node, off); return textLen(r.cloneContents()); } catch (e) { return 0; }
  }
  function selOffsets(ed) {
    var s = global.getSelection ? global.getSelection() : null;
    if (!s || !s.rangeCount) return null;
    var r = s.getRangeAt(0);
    if (!ed.contains(r.startContainer) || !ed.contains(r.endContainer)) return null;
    var a = offsetIn(ed, r.startContainer, r.startOffset), b = offsetIn(ed, r.endContainer, r.endOffset);
    return { a: Math.min(a, b), b: Math.max(a, b) };
  }
  function pointAt(ed, target) {
    var pos = 0, found = null, tail = lastLeaf(ed);
    (function walk(x) {
      for (var c = x.firstChild; c && !found; c = c.nextSibling) {
        if (c.nodeType === 3) { var L = c.nodeValue.length; if (pos + L >= target) { found = { n: c, o: target - pos }; return; } pos += L; }
        else if (c.nodeType === 1) {
          if (c.tagName === 'BR') { if (pos === target || c === tail) { found = { n: c.parentNode, o: Array.prototype.indexOf.call(c.parentNode.childNodes, c) }; return; } pos += 1; }
          else walk(c);
        }
      }
    })(ed);
    return found || { n: ed, o: ed.childNodes.length };
  }
  function setSel(ed, a, b) {
    try {
      var s = global.getSelection(), r = d.createRange();
      var p1 = pointAt(ed, a), p2 = pointAt(ed, b == null ? a : b);
      r.setStart(p1.n, p1.o); r.setEnd(p2.n, p2.o);
      s.removeAllRanges(); s.addRange(r);
    } catch (e) {}
  }
  /* styles of runs in [a, b): set key to value (null clears the override) */
  function styleRange(runs, a, b, key, value) {
    var out = [], pos = 0;
    runs.forEach(function (r) {
      var s0 = pos, s1 = pos + r.text.length;
      pos = s1;
      var cuts = [s0, Math.max(s0, Math.min(s1, a)), Math.max(s0, Math.min(s1, b)), s1];
      for (var k = 0; k < 3; k++) {
        if (cuts[k + 1] <= cuts[k]) continue;
        var st = Object.assign({}, r.st);
        if (k === 1) {
          if (value == null) delete st[key]; else st[key] = value;
          if (key === 'sup' && value) delete st.sub;
          if (key === 'sub' && value) delete st.sup;
        }
        out.push({ text: r.text.slice(cuts[k] - s0, cuts[k + 1] - s0), st: st });
      }
    });
    return mergeRuns(out);
  }
  function mergeRuns(runs) {
    var out = [];
    runs.forEach(function (r) { if (!r.text) return; var l = out[out.length - 1]; if (l && sameSt(l.st, r.st)) l.text += r.text; else out.push({ text: r.text, st: cleanSt(r.st) }); });
    return out;
  }

  /* ---------- the inline editor ---------- */
  function closeEditor() {
    var o = ET.open;
    if (!o) return;
    ET.open = null;
    if (o.el && o.el.parentNode) o.el.parentNode.removeChild(o.el);
    PS.refreshOverlays();
    renderPanel();
  }
  function commitOrClose() {
    var o = ET.open;
    if (!o) return Promise.resolve();
    if (o.dirty() && !ET.busy) return applyOpen();
    closeEditor();
    return Promise.resolve();
  }
  function familyCss(fam, style) {
    var f = String(fam || '').toLowerCase();
    if (style && style.family === 'mono' || /mono/.test(f)) return 'ui-monospace, "Courier New", monospace';
    if (style && style.family === 'serif' || (/serif/.test(f) && !/sans/.test(f))) return '"Times New Roman", Georgia, serif';
    return 'Helvetica, Arial, sans-serif';
  }
  /* The font picker: "Match original" first, then the project's families grouped by kind. */
  var FONT_GROUPS = [['sans', 'Sans'], ['serif', 'Serif'], ['display', 'Display'], ['handwriting', 'Handwriting'], ['mono', 'Monospace']];
  function fontSelect(cls, label, first) {
    var s = d.createElement('select');
    s.className = cls;
    s.setAttribute('aria-label', label);
    s.title = label;
    var o0 = d.createElement('option'); o0.value = ''; o0.textContent = first || 'Match original'; s.appendChild(o0);
    var list = [];
    try { list = LE.fonts && LE.fonts.list ? LE.fonts.list() : []; } catch (e) { list = []; }
    if (!list.length) list = [{ family: 'Arimo', style: 'sans' }, { family: 'Tinos', style: 'serif' }, { family: 'Cousine', style: 'mono' }];
    FONT_GROUPS.forEach(function (g) {
      var fams = list.filter(function (f) { return (f.style || 'sans') === g[0] && !f.cjk; });
      if (!fams.length) return;
      var og = d.createElement('optgroup'); og.label = g[1];
      fams.forEach(function (f) { var op = d.createElement('option'); op.value = f.family; op.textContent = f.family; og.appendChild(op); });
      s.appendChild(og);
    });
    return s;
  }
  function selectOf(cls, label, options, help) {
    var s = d.createElement('select');
    s.className = cls;
    s.setAttribute('aria-label', label);
    s.title = label;
    if (help) s.setAttribute('data-le-help', help);
    options.forEach(function (x) { var op = d.createElement('option'); op.value = x[0]; op.textContent = x[1]; s.appendChild(op); });
    return s;
  }
  function numField(cls, label, iconName, attrs, help) {
    var w = el('label', 'pet-num ' + cls, '<span class="pet-sr">' + esc(label) + '</span>' + ic(iconName));
    w.title = label;
    if (help) w.setAttribute('data-le-help', help);
    var n = d.createElement('input');
    n.type = 'number'; n.inputMode = 'decimal';
    Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    n.setAttribute('aria-label', label);
    w.appendChild(n);
    return { wrap: w, input: n };
  }
  function predict(o, text, rich) {
    var info = o.info;
    if (!info || !info.ok) return { method: null };
    if (info.virtual && info.source !== 'modern') return { method: 'retype' };
    if (!info.removable || info.invisible) return { method: 'cover' };
    if (rich && rich.retype) return { method: 'retype', why: rich.why };
    var miss = '';
    Array.from(text).forEach(function (ch) { if (/\s/.test(ch)) return; if ((info.available || '').indexOf(ch) < 0 && miss.indexOf(ch) < 0) miss += ch; });
    return miss ? { method: 'retype', missing: miss } : { method: 'inplace' };
  }

  function openEditor(ref, para, opts) {
    opts = opts || {};
    closeEditor();
    closeOffer();
    var p = PS.pageEls[ref.uid];
    if (!p) return;
    var virtual = !!(opts.virtual || para.virtual);
    var size = p._size || PS.refSize(ref), base = baseSize(ref);
    var G = geom();
    var box = G.rotateBox(para.rect, ref, base);
    var wrap = el('div', 'pet-ed');
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', opts.add ? 'Add text' : 'Edit text');
    var near = (box.y / size.h) < 0.18;
    wrap.classList.toggle('is-below', near);
    wrap.style.left = (box.x / size.w * 100) + '%';
    wrap.style.top = (box.y / size.h * 100) + '%';
    wrap.style.width = 'max(' + (Math.max(box.w + 8, 60) / size.w * 100) + '%, 12rem)';
    wrap.style.setProperty('--pet-fs', para.size || 11);
    wrap.style.setProperty('--pet-lh', Math.max(1, (para.leading || para.size * 1.2) / (para.size || 11)).toFixed(3));
    /* the toolbar: a head (what will happen, delete, cancel, apply) and two rows of styles */
    var bar = el('div', 'pet-bar');
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Text options');
    var head = el('div', 'pet-head');
    var chip = el('span', 'pet-chip', '<span class="pet-dot" aria-hidden="true"></span><span class="pet-chip-t">Reading the font…</span>');
    chip.setAttribute('data-le-help', 'edittext-method');
    chip.setAttribute('aria-live', 'polite');
    var del = btn('pet-ib', ic('trash'), { 'aria-label': opts.add ? 'Discard' : 'Delete this text', title: opts.add ? 'Discard' : 'Delete this text', 'data-pet': 'delete', 'data-le-help': 'edittext-delete' });
    var cancel = btn('pet-ib pet-cancel', ic('close'), { 'aria-label': 'Cancel (Esc)', title: 'Cancel (Esc)', 'data-pet': 'cancel' });
    var apply = btn('btn btn-primary btn-sm pet-apply', '<span>' + (opts.add ? 'Add' : 'Apply') + '</span>', { 'data-pet': 'apply', title: 'Apply (Ctrl+Enter)', 'data-le-help': 'edittext-apply' });
    head.appendChild(chip);
    var acts = el('span', 'pet-grp pet-acts');
    [del, cancel, apply].forEach(function (n) { acts.appendChild(n); });
    head.appendChild(acts);
    bar.appendChild(head);
    var row1 = el('div', 'pet-row');
    row1.setAttribute('role', 'group'); row1.setAttribute('aria-label', 'Character style');
    var font = fontSelect('pet-sel pet-font', 'Font');
    font.setAttribute('data-pet', 'font'); font.setAttribute('data-le-help', 'edittext-font');
    var sizeGrp = el('span', 'pet-grp pet-sizes');
    sizeGrp.setAttribute('data-le-help', 'edittext-size');
    var smaller = btn('pet-ib', ic('minus'), { 'aria-label': 'Smaller text', title: 'Smaller', 'data-pet': 'smaller' });
    var sizeIn = d.createElement('input');
    sizeIn.type = 'number'; sizeIn.className = 'pet-size-in'; sizeIn.min = '4'; sizeIn.max = '400'; sizeIn.step = '0.5'; sizeIn.inputMode = 'decimal';
    sizeIn.setAttribute('aria-label', 'Text size in points'); sizeIn.title = 'Text size in points'; sizeIn.setAttribute('data-pet', 'size');
    var bigger = btn('pet-ib', ic('plus'), { 'aria-label': 'Bigger text', title: 'Bigger', 'data-pet': 'bigger' });
    [smaller, sizeIn, bigger].forEach(function (n) { sizeGrp.appendChild(n); });
    var styleGrp = el('span', 'pet-grp');
    var bB = btn('pet-ib pet-tg', ic('bold'), { 'aria-label': 'Bold (Ctrl+B)', title: 'Bold (Ctrl+B)', 'aria-pressed': 'false', 'data-pet': 'bold', 'data-le-help': 'edittext-bold' });
    var bI = btn('pet-ib pet-tg', ic('italic'), { 'aria-label': 'Italic (Ctrl+I)', title: 'Italic (Ctrl+I)', 'aria-pressed': 'false', 'data-pet': 'italic', 'data-le-help': 'edittext-italic' });
    var bU = btn('pet-ib pet-tg', ic('underline'), { 'aria-label': 'Underline (Ctrl+U)', title: 'Underline (Ctrl+U)', 'aria-pressed': 'false', 'data-pet': 'underline', 'data-le-help': 'edittext-underline' });
    var bS = btn('pet-ib pet-tg', ic('strike'), { 'aria-label': 'Strikethrough (Ctrl+Shift+X)', title: 'Strikethrough (Ctrl+Shift+X)', 'aria-pressed': 'false', 'data-pet': 'strike', 'data-le-help': 'edittext-strike' });
    [bB, bI, bU, bS].forEach(function (n) { styleGrp.appendChild(n); });
    var colorWrap = el('label', 'pet-color', '<span class="pet-sr">Text colour</span>');
    colorWrap.setAttribute('data-le-help', 'edittext-color');
    colorWrap.title = 'Text colour';
    var color = d.createElement('input'); color.type = 'color'; color.setAttribute('aria-label', 'Text colour'); color.setAttribute('data-pet', 'color');
    colorWrap.appendChild(color);
    var hl = selectOf('pet-sel pet-hl', 'Highlight', HIGHLIGHTS.map(function (x) { return [x[0], x[0] ? 'Highlight: ' + x[1] : 'No highlight']; }), 'edittext-highlight');
    hl.setAttribute('data-pet', 'highlight');
    var scriptGrp = el('span', 'pet-grp');
    var bSup = btn('pet-ib pet-tg', ic('sup'), { 'aria-label': 'Superscript', title: 'Superscript', 'aria-pressed': 'false', 'data-pet': 'sup', 'data-le-help': 'edittext-script' });
    var bSub = btn('pet-ib pet-tg', ic('sub'), { 'aria-label': 'Subscript', title: 'Subscript', 'aria-pressed': 'false', 'data-pet': 'sub', 'data-le-help': 'edittext-script' });
    scriptGrp.appendChild(bSup); scriptGrp.appendChild(bSub);
    [font, sizeGrp, styleGrp, colorWrap, hl, scriptGrp].forEach(function (n) { row1.appendChild(n); });
    var row2 = el('div', 'pet-row');
    row2.setAttribute('role', 'group'); row2.setAttribute('aria-label', 'Paragraph style');
    var align = selectOf('pet-sel pet-align', 'Alignment', ALIGNS, 'edittext-align');
    align.setAttribute('data-pet', 'align');
    var lh = numField('pet-lh', 'Line height (1 to 3 times the size)', 'lines', { min: '1', max: '3', step: '0.1', placeholder: 'Auto', 'data-pet': 'line-height' }, 'edittext-line-height');
    var ls = numField('pet-ls', 'Letter spacing in em (-0.1 to 0.5)', 'spacing', { min: '-0.1', max: '0.5', step: '0.01', placeholder: '0', 'data-pet': 'letter-spacing' }, 'edittext-letter-spacing');
    var cs = selectOf('pet-sel pet-case', 'Letter case', CASES, 'edittext-case-style');
    cs.setAttribute('data-pet', 'case');
    var paraGrp = el('span', 'pet-grp');
    var bList = btn('pet-ib pet-tg', ic('list'), { 'aria-label': 'Bullets or numbering', title: 'Bullets or numbering', 'aria-pressed': 'false', 'data-pet': 'list', 'data-le-help': 'edittext-list' });
    var bClear = btn('pet-ib', ic('clear'), { 'aria-label': 'Clear formatting', title: 'Clear formatting', 'data-pet': 'clear', 'data-le-help': 'edittext-clear' });
    paraGrp.appendChild(bList); paraGrp.appendChild(bClear);
    [align, lh.wrap, ls.wrap, cs, paraGrp].forEach(function (n) { row2.appendChild(n); });
    var tools = el('div', 'pet-tools');
    tools.appendChild(row1); tools.appendChild(row2);
    bar.appendChild(tools);
    /* a dense tool strip: no visible "i" on the controls (it would take their clicks); a pause, ? or F1 explains them */
    [].forEach.call(bar.querySelectorAll('[data-le-help]'), function (n) { n.setAttribute('data-le-help-at', 'none'); });
    /* the text: a contenteditable that only ever holds text, line breaks and our spans */
    var ta = d.createElement('div');
    ta.className = 'pet-ta';
    ta.contentEditable = 'true';
    ta.setAttribute('role', 'textbox');
    ta.setAttribute('aria-multiline', 'true');
    ta.setAttribute('aria-label', opts.add ? 'New text' : 'Text on the page');
    ta.setAttribute('data-placeholder', opts.add ? 'Type the new text' : '');
    ta.spellcheck = true;
    ta.style.fontFamily = familyCss(para.family);
    var msg = el('p', 'pet-msg', '');
    msg.setAttribute('aria-live', 'polite');
    wrap.appendChild(bar);
    wrap.appendChild(ta);
    wrap.appendChild(msg);
    p.appendChild(wrap);
    ['pointerdown', 'mousedown', 'click', 'dblclick', 'wheel'].forEach(function (ev) { wrap.addEventListener(ev, function (e) { e.stopPropagation(); }, ev === 'wheel' ? { passive: true } : false); });
    /* toolbar buttons keep the focus (and the selection) in the text */
    bar.addEventListener('mousedown', function (e) { if (e.target.closest('button')) e.preventDefault(); });

    var o = { uid: ref.uid, ref: ref, para: para, el: wrap, ta: ta, info: null, orig: opts.add ? '' : para.text, size: para.size, color: null, origColor: null, add: !!opts.add, at: opts.at || null, virtual: virtual,
      base: { family: '', weight: 400, italic: false, underline: false, strike: false, highlight: '' },
      pst: { family: '', weight: 400, italic: false, underline: false, strike: false, highlight: '', align: '', lineHeight: null, letterSpacing: null, case: 'none', list: undefined },
      marker: null, lastSel: null, sig0: '' };
    ET.open = o;
    /* the old textarea's value, for callers that set the text directly */
    Object.defineProperty(ta, 'value', { configurable: true, get: function () { return readRuns(ta).text; }, set: function (v) { writeRuns(ta, [{ text: String(v == null ? '' : v), st: {} }], !!o.pst.highlight); } });
    writeRuns(ta, [{ text: o.orig, st: {} }]);

    function runs() { return readRuns(ta).runs; }
    function paraPreview() {
      var P0 = o.pst;
      if (P0.family) { ta.style.fontFamily = fontCss(P0.family); loadFont(P0.family); }
      else ta.style.fontFamily = familyCss(para.family, o.info && o.info.font ? o.info.font.style : null);
      ta.style.fontWeight = String(P0.weight || 400);
      ta.style.fontStyle = P0.italic ? 'italic' : 'normal';
      var dec = []; if (P0.underline) dec.push('underline'); if (P0.strike) dec.push('line-through');
      ta.style.textDecorationLine = dec.length ? dec.join(' ') : 'none';
      ta.style.textAlign = P0.align || '';
      ta.style.letterSpacing = P0.letterSpacing ? P0.letterSpacing + 'em' : '';
      ta.style.textTransform = P0.case === 'upper' ? 'uppercase' : P0.case === 'lower' ? 'lowercase' : P0.case === 'title' ? 'capitalize' : '';
      if (P0.lineHeight) ta.style.lineHeight = String(P0.lineHeight); else ta.style.lineHeight = '';
      ta.classList.toggle('has-hl', !!P0.highlight);
      ta.style.setProperty('--pet-hl', P0.highlight || 'transparent');
      if (o.color) ta.style.color = o.color;
    }
    function rewrite(list, sel) {
      writeRuns(ta, mergeRuns(list), !!o.pst.highlight);
      if (sel) setSel(ta, sel.a, sel.b);
      paraPreview();
      changed();
    }
    function effective(st) { return Object.assign({ weight: o.pst.weight, italic: o.pst.italic, underline: o.pst.underline, strike: o.pst.strike }, cleanSt(st)); }
    function liveSel() { var s = selOffsets(ta); if (s) o.lastSel = s; return o.lastSel && o.lastSel.b > o.lastSel.a ? o.lastSel : null; }
    function charsIn(list, sel) {
      var out = [], pos = 0;
      list.forEach(function (r) { for (var i = 0; i < r.text.length; i++, pos++) if (pos >= sel.a && pos < sel.b && !/\s/.test(r.text.charAt(i))) out.push(effective(r.st)); });
      return out;
    }
    function isOnFor(key) {
      var sel = liveSel();
      var test = function (e) { return key === 'weight' ? (e.weight || 400) >= 600 : !!e[key]; };
      if (sel) { var cs0 = charsIn(runs(), sel); return cs0.length > 0 && cs0.every(test); }
      var all = runs().filter(function (r) { return r.text.trim(); });
      return all.length ? all.every(function (r) { return test(effective(r.st)); }) : test(effective({}));
    }
    /* a style for the selection, or for the whole paragraph when nothing is selected */
    function setStyle(key, value) {
      var sel = liveSel();
      ET.toolStyle[key] = value;
      if (sel) {
        /* the same as the paragraph: no override */
        var pv = paraVal(key);
        if (value === pv || (value === false && !pv) || (key === 'highlight' && value === 'none' && !pv)) value = null;
        rewrite(styleRange(runs(), sel.a, sel.b, key, value), sel);
        return;
      }
      if (key === 'size') { o.size = value; showSize(); }
      else if (key === 'color') { o.color = value; }
      else if (key === 'sup' || key === 'sub') { var l0 = runs().map(function (r) { var st = Object.assign({}, r.st); delete st.sup; delete st.sub; if (value) st[key] = true; return { text: r.text, st: st }; }); rewrite(l0); return; }
      else o.pst[key] = value == null ? o.base[key] : value;
      /* a paragraph-wide style replaces the same style on parts of it */
      rewrite(runs().map(function (r) { var st = Object.assign({}, r.st); delete st[key]; return { text: r.text, st: st }; }));
    }
    function paraVal(key) {
      if (key === 'size') return o.size;
      if (key === 'color') return o.color || o.origColor;
      if (key === 'sup' || key === 'sub') return false;
      if (key === 'weight') return o.pst.weight || 400;
      if (key === 'family' || key === 'highlight') return o.pst[key] || '';
      return !!o.pst[key];
    }
    function toggleStyle(key) {
      var on = isOnFor(key);
      if (key === 'weight') setStyle('weight', on ? 400 : 700);
      else setStyle(key, !on);
      sync();
    }
    function toggleList() {
      var on = o.pst.list === undefined ? !!o.marker : !!o.pst.list;
      var mk = o.marker || '\u2022';
      o.pst.list = on ? null : { marker: mk };
      var r = API._internal.listSpans(runs(), o.pst.list);
      rewrite(r.spans);
      sync();
    }
    function clearFormatting() {
      var sel = liveSel();
      if (sel) {
        var l1 = runs();
        KEYS.forEach(function (k) { l1 = styleRange(l1, sel.a, sel.b, k, null); });
        rewrite(l1, sel);
      } else {
        o.pst = Object.assign({}, o.base, { align: '', lineHeight: null, letterSpacing: null, case: 'none', list: undefined });
        if (o.info && o.info.font) o.size = o.info.font.size;
        o.color = o.origColor;
        if (o.origColor) color.value = o.origColor;
        ta.style.color = o.origColor || '';
        showSize();
        rewrite(runs().map(function (r) { return { text: r.text, st: {} }; }));
      }
      sync();
    }
    function sig() { return JSON.stringify([runs().map(function (r) { return [r.text.length, cleanSt(r.st)]; }), o.pst]); }
    /* what the editor holds, as an engine edit spec (old fields only when nothing new is used) */
    function richFields() {
      var out = {}, R = runs();
      if (R.some(function (r) { return Object.keys(cleanSt(r.st)).length; })) {
        out.spans = R.map(function (r) {
          var st = cleanSt(r.st), sp = { text: r.text };
          Object.keys(st).forEach(function (k) { sp[k] = k === 'highlight' && st[k] === 'none' ? null : st[k]; });
          return sp;
        });
      }
      var P0 = o.pst, B = o.base;
      if (P0.family) out.family = P0.family;
      if (P0.weight !== B.weight) out.weight = P0.weight;
      if (!!P0.italic !== !!B.italic) out.italic = !!P0.italic;
      if (P0.underline) out.underline = true;
      if (P0.strike) out.strike = true;
      if (P0.highlight) out.highlight = P0.highlight;
      if (P0.align) out.align = P0.align;
      if (P0.lineHeight) out.lineHeight = P0.lineHeight;
      if (P0.letterSpacing) out.letterSpacing = P0.letterSpacing;
      if (P0.case && P0.case !== 'none') out.case = P0.case;
      if (P0.list !== undefined) out.list = P0.list;
      return out;
    }
    o.richFields = richFields;
    o.dirty = function () {
      var text = readRuns(ta).text;
      if (o.add) return !!text.trim();
      if (text !== o.orig || sig() !== o.sig0) return true;
      if (o.size != null && o.info && o.info.font && Math.abs(o.size - o.info.font.size) > 0.05) return true;
      return !!(o.color && o.origColor && o.color !== o.origColor);
    };
    function showSize() { var v = Math.round((o.size || para.size) * 10) / 10; if (d.activeElement !== sizeIn) sizeIn.value = String(v); ta.style.setProperty('--pet-fs', o.size || para.size); }
    function richNeeds() {
      var rf = richFields();
      if (ET.method === 'chosen') return { retype: true, why: 'chosen' };
      var faces = {};
      var faceChange = !!rf.family || rf.weight != null || rf.italic != null || (rf.spans || []).some(function (s) { return s.family || (s.weight != null && (s.weight >= 600) !== ((o.base.weight || 400) >= 600)) || (s.italic != null && !!s.italic !== !!o.base.italic); });
      (rf.spans || []).forEach(function (s) { if (String(s.text).trim()) { var c = Object.assign({}, s); delete c.text; faces[JSON.stringify(c)] = 1; } });
      var mixed = Object.keys(faces).length > 1;
      if (faceChange && ET.method !== 'original') return { retype: true, why: 'style' };
      if (faceChange) return { retype: true, why: 'some' };
      if (mixed && ET.method === 'auto') return { retype: true, why: 'mixed' };
      return null;
    }
    function refreshChip() {
      var pr = o.add ? { method: o.info && o.info.method } : predict(o, readRuns(ta).text, richNeeds());
      var M = pr.method ? METHOD[pr.method] : null;
      chip.className = 'pet-chip' + (M ? ' is-' + M.tone : '');
      var fontName = o.info && o.info.font ? String(o.info.font.name || '').replace(/[-_]/g, ' ').replace(/(MT|PS)$/, '') : '';
      var retypeIn = ET.method === 'chosen' ? ET.chosenFamily : (o.pst.family || (o.info && o.info.retypeFont) || 'a matching font');
      var t;
      if (!o.info) t = 'Reading the font…';
      else if (!o.info.ok) t = o.info.reason || 'This text cannot be read';
      else if (o.info.virtual && o.para && o.para.keepScan && /[֐-෿฀-࿿က-႟ក-᢯יִ-﷿ﹰ-﻿]/.test(readRuns(ta).text)) t = 'Stays as scanned';
      else if (o.info.virtual && o.info.source !== 'modern') t = 'Typed again in ' + clip(retypeIn, 24);
      else if (pr.method === 'inplace') t = 'In place · ' + clip(fontName, 26);
      else if (pr.method === 'retype') t = (pr.why === 'some' ? 'Partly retyped in ' : 'Retype in ') + clip(retypeIn, 24) + (pr.missing ? ' · “' + clip(pr.missing, 6) + '” not in the font' : pr.why === 'mixed' ? ' · mixed styles' : '');
      else t = 'Cover and retype';
      q('.pet-chip-t', chip).textContent = t;
      chip.title = M ? M.note : '';
    }
    function sync() {
      bB.setAttribute('aria-pressed', String(isOnFor('weight')));
      bI.setAttribute('aria-pressed', String(isOnFor('italic')));
      bU.setAttribute('aria-pressed', String(isOnFor('underline')));
      bS.setAttribute('aria-pressed', String(isOnFor('strike')));
      bSup.setAttribute('aria-pressed', String(isOnFor('sup')));
      bSub.setAttribute('aria-pressed', String(isOnFor('sub')));
      bList.setAttribute('aria-pressed', String(o.pst.list === undefined ? !!o.marker : !!o.pst.list));
      var sel = liveSel();
      var fam = o.pst.family;
      if (sel) { var cs1 = charsIn(runs(), sel); var fs = cs1.map(function (e) { return e.family || ''; }); if (fs.length && fs.every(function (f) { return f === fs[0]; })) fam = fs[0] || o.pst.family; }
      if (d.activeElement !== font) font.value = fam || '';
      if (font.value !== (fam || '')) font.value = '';
      align.value = o.pst.align || '';
      cs.value = o.pst.case || 'none';
      if (d.activeElement !== lh.input) lh.input.value = o.pst.lineHeight ? String(o.pst.lineHeight) : '';
      if (d.activeElement !== ls.input) ls.input.value = o.pst.letterSpacing ? String(o.pst.letterSpacing) : '';
      hl.value = o.pst.highlight || '';
    }
    function changed() { refreshChip(); }
    showSize();
    paraPreview();

    /* typing: only text and line breaks; anything else that gets in is turned back into runs */
    ta.addEventListener('beforeinput', function (e) {
      var t = e.inputType || '';
      if (/^format/.test(t)) { e.preventDefault(); return; }
      if (t === 'insertParagraph') { e.preventDefault(); insertText('\n'); }
    });
    function insertText(text) {
      var s = global.getSelection();
      if (!s || !s.rangeCount) return;
      var sel = selOffsets(ta) || { a: readRuns(ta).text.length, b: readRuns(ta).text.length };
      var R = readRuns(ta).runs, at = sel.a;
      var flat = [];
      R.forEach(function (r) { for (var i = 0; i < r.text.length; i++) flat.push({ c: r.text.charAt(i), st: r.st }); });
      var st = (flat[at - 1] || flat[at] || { st: {} }).st;
      flat.splice(sel.a, sel.b - sel.a);
      var add = String(text).split('').map(function (c) { return { c: c, st: st }; });
      Array.prototype.splice.apply(flat, [at, 0].concat(add));
      var list = [];
      flat.forEach(function (x) { var l = list[list.length - 1]; if (l && l.st === x.st) l.text += x.c; else list.push({ text: x.c, st: x.st }); });
      rewrite(list, { a: at + text.length, b: at + text.length });
    }
    ta.addEventListener('paste', function (e) {
      e.preventDefault();
      var t = '';
      try { t = (e.clipboardData || global.clipboardData).getData('text/plain') || ''; } catch (x) { t = ''; }
      insertText(t.replace(/\r\n?/g, '\n').replace(/\t/g, ' '));
    });
    ta.addEventListener('drop', function (e) {
      e.preventDefault();
      var t = '';
      try { t = e.dataTransfer.getData('text/plain') || ''; } catch (x) { t = ''; }
      if (t) insertText(t.replace(/\r\n?/g, '\n'));
    });
    ta.addEventListener('input', function () {
      var R = readRuns(ta);
      if (R.bad) { var sel = selOffsets(ta); writeRuns(ta, mergeRuns(R.runs), !!o.pst.highlight); if (sel) setSel(ta, sel.a, sel.b); }
      changed();
    });
    o.onSel = function () { var s = selOffsets(ta); if (s) { o.lastSel = s; sync(); } };
    /* shortcuts: in the text and in the toolbar */
    wrap.addEventListener('keydown', function (e) {
      var mod = e.ctrlKey || e.metaKey;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeEditor(); return; }
      if (e.key === 'Enter' && mod) { e.preventDefault(); e.stopPropagation(); applyOpen(); return; }
      var k = String(e.key || '').toLowerCase();
      if (mod && !e.altKey) {
        if (k === 'b' && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); toggleStyle('weight'); return; }
        if (k === 'i' && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); toggleStyle('italic'); return; }
        if (k === 'u' && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); toggleStyle('underline'); return; }
        if ((k === 'x' || e.code === 'KeyX') && e.shiftKey) { e.preventDefault(); e.stopPropagation(); toggleStyle('strike'); return; }
      }
      if (e.key === 'Enter' && e.target === ta && !e.shiftKey && !mod) { e.preventDefault(); insertText('\n'); return; }
      if (e.key === 'Enter' && e.target === ta && e.shiftKey) { e.preventDefault(); insertText('\n'); }
    });
    font.addEventListener('change', function () { setStyle('family', font.value || (liveSel() ? null : '')); paraPreview(); sync(); changed(); });
    function setSize(v) {
      if (!isFinite(v)) return;
      v = clampN(Math.round(v * 2) / 2, 4, 400);
      var sel = liveSel();
      if (sel) { setStyle('size', v); sizeIn.value = String(v); }
      else { o.size = v; showSize(); changed(); }
    }
    smaller.addEventListener('click', function () { setSize((+sizeIn.value || o.size || para.size) - 0.5); });
    bigger.addEventListener('click', function () { setSize((+sizeIn.value || o.size || para.size) + 0.5); });
    sizeIn.addEventListener('change', function () { setSize(parseFloat(sizeIn.value)); });
    sizeIn.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !(e.ctrlKey || e.metaKey)) { e.preventDefault(); setSize(parseFloat(sizeIn.value)); } });
    color.addEventListener('input', function () { if (liveSel()) setStyle('color', color.value); else { o.color = color.value; ta.style.color = color.value; ET.toolStyle.color = color.value; changed(); } });
    hl.addEventListener('change', function () { setStyle('highlight', liveSel() ? (hl.value || 'none') : (hl.value || '')); sync(); });
    bB.addEventListener('click', function () { toggleStyle('weight'); });
    bI.addEventListener('click', function () { toggleStyle('italic'); });
    bU.addEventListener('click', function () { toggleStyle('underline'); });
    bS.addEventListener('click', function () { toggleStyle('strike'); });
    bSup.addEventListener('click', function () { var on = isOnFor('sup'); setStyle('sup', on ? null : true); sync(); });
    bSub.addEventListener('click', function () { var on = isOnFor('sub'); setStyle('sub', on ? null : true); sync(); });
    align.addEventListener('change', function () { o.pst.align = align.value; paraPreview(); changed(); });
    cs.addEventListener('change', function () { o.pst.case = cs.value; paraPreview(); changed(); });
    lh.input.addEventListener('change', function () { var v = parseFloat(lh.input.value); o.pst.lineHeight = isFinite(v) ? clampN(Math.round(v * 100) / 100, 1, 3) : null; lh.input.value = o.pst.lineHeight ? String(o.pst.lineHeight) : ''; paraPreview(); changed(); });
    ls.input.addEventListener('change', function () { var v = parseFloat(ls.input.value); o.pst.letterSpacing = isFinite(v) && v !== 0 ? clampN(Math.round(v * 1000) / 1000, -0.1, 0.5) : null; ls.input.value = o.pst.letterSpacing ? String(o.pst.letterSpacing) : ''; paraPreview(); changed(); });
    bList.addEventListener('click', toggleList);
    bClear.addEventListener('click', clearFormatting);
    del.addEventListener('click', function () { if (o.add) { closeEditor(); return; } writeRuns(ta, []); applyOpen({ del: true }); });
    cancel.addEventListener('click', function () { closeEditor(); });
    apply.addEventListener('click', function () { applyOpen(); });
    PS.refreshOverlays();
    setTimeout(function () {
      placeBar(o);
      try { ta.focus({ preventScroll: true }); if (!o.add) { var n = readRuns(ta).text.length; setSel(ta, n, n); } } catch (e) {}
    }, 20);
    renderPanel();
    /* the paragraph's own look, once known */
    function adopt(info, stylePara) {
      o.info = info;
      if (!info.ok) { msg.textContent = info.reason || ''; refreshChip(); return; }
      var st = info.font.style || {};
      o.size = info.font.size;
      o.origColor = hex(info.font.color);
      color.value = o.origColor;
      ta.style.color = o.origColor;
      o.base = { family: '', weight: st.bold ? 700 : 400, italic: !!st.italic, underline: !!(stylePara && stylePara.underline), strike: !!(stylePara && stylePara.strike), highlight: stylePara && stylePara.highlight ? stylePara.highlight : '' };
      o.pst = Object.assign({}, o.base, { align: '', lineHeight: null, letterSpacing: null, case: 'none', list: undefined });
      o.marker = info.marker || (API.listMarker ? API.listMarker(o.orig) : null);
      showSize(); paraPreview(); sync();
      o.sig0 = sig();
      if (info.invisible) { msg.textContent = info.why || ''; offerInMsg(); }
      else if (!info.removable && !info.virtual) msg.textContent = info.why || '';
      refreshChip();
    }
    function offerInMsg() {
      var b = btn('pet-msg-act', ic('read') + '<span>' + offerLabel() + '</span>', { 'data-pet-act': 'editable', 'data-le-help': 'edittext-editable' });
      b.addEventListener('click', function () { var r0 = o.ref; closeEditor(); makeEditable(r0); });
      msg.appendChild(d.createTextNode(' '));
      msg.appendChild(b);
    }
    var doc = S.docs[ref.docId];
    if (o.add) {
      o.info = { ok: true, method: 'inplace', font: null, retypeFont: '' };
      apply.disabled = false;
      o.sig0 = sig();
      refreshChip(); sync();
      return o;
    }
    if (virtual && para.source !== 'modern') {
      /* read from a picture: the style the reader found, and its runs */
      var vs = para.style || {};
      var spanRuns = Array.isArray(para.spans) && para.spans.length && para.spans.map(function (s) { return String(s.text == null ? '' : s.text); }).join('') === para.text ? para.spans : null;
      adopt({ ok: true, virtual: true, source: para.source, removable: false, method: 'retype', retypeFont: vs.family || 'a matching font', font: { name: vs.family || '', size: +vs.size || para.size || 11, color: rgbOf(vs.color) || [0, 0, 0], style: { bold: (+vs.weight || 400) >= 600, italic: !!vs.italic, family: vs.mono ? 'mono' : '' } }, marker: para.list && para.list.marker ? para.list.marker : null }, { underline: vs.underline, strike: vs.strike, highlight: vs.highlight });
      if (spanRuns) {
        writeRuns(ta, mergeRuns(spanRuns.map(function (s) {
          var st = {};
          if (s.family && s.family !== vs.family) st.family = s.family;
          if (s.weight != null && (+s.weight >= 600) !== (o.base.weight >= 600)) st.weight = +s.weight;
          if (s.italic != null && !!s.italic !== o.base.italic) st.italic = !!s.italic;
          ['underline', 'strike', 'sup', 'sub'].forEach(function (k) { if (s[k]) st[k] = true; });
          if (s.color && s.color !== vs.color) st.color = typeof s.color === 'string' ? s.color : hex(s.color);
          if (s.highlight) st.highlight = s.highlight;
          if (s.size && Math.abs(s.size - (+vs.size || para.size)) > 0.4) st.size = +s.size;
          return { text: String(s.text), st: st };
        })), !!o.pst.highlight);
        o.sig0 = sig();
      }
      /* a short note from the provider (letters that cannot be typed again keep their scanned look) */
      if (para.note) { msg.textContent = String(para.note); msg.setAttribute('data-pet-note', ''); }
      apply.disabled = false;
      return o;
    }
    API.inspect(doc, ref.pageIndex, para.rects).then(function (info) {
      if (ET.open !== o) return;
      if (info.ok) {
        var cur = readRuns(ta).text;
        if (info.text && (cur === o.orig || cur === para.text) && info.text !== cur) writeRuns(ta, [{ text: info.text, st: {} }]);
        o.orig = info.text != null ? info.text : o.orig;
      }
      if (virtual) { info.virtual = true; info.source = para.source; }
      adopt(info, para.style);
    }, function (e) { if (ET.open !== o) return; o.info = { ok: false, reason: e && e.message ? e.message : 'The text could not be read.' }; refreshChip(); msg.textContent = o.info.reason; });
    return o;
  }
  /* keep the toolbar on screen beside a box near the edge of the page */
  function placeBar(o) {
    try {
      if (PS.isPhone()) return;
      var bar = q('.pet-bar', o.el);
      if (!bar) return;
      bar.style.transform = '';
      var r = bar.getBoundingClientRect(), vw = global.innerWidth || d.documentElement.clientWidth;
      var dx = 0;
      if (r.right > vw - 8) dx = vw - 8 - r.right;
      if (r.left + dx < 8) dx = 8 - r.left;
      if (dx) bar.style.transform = 'translateX(' + Math.round(dx) + 'px)';
    } catch (e) {}
  }
  d.addEventListener('selectionchange', function () { var o = ET.open; if (o && o.onSel) o.onSel(); });
  /* The viewer routes every press on a page to the tool's placer (capture phase) and cancels it. Presses in the editor
     and the offer card are theirs: picking a font, placing the caret, selecting words with the mouse. */
  global.addEventListener('pointerdown', function (e) {
    var t = e.target;
    if (t && t.closest && t.closest('.pet-ed, .pet-offer')) e.stopPropagation();
  }, true);

  function openAdd(ref, bp, pr) {
    ET.adding = false;
    refreshHint();
    /* style like the nearest paragraph */
    var near = null, nd = Infinity;
    (pr.paragraphs || []).forEach(function (p) { var r = p.rect; var dx = Math.max(r.x - bp.x, 0, bp.x - (r.x + r.w)), dy = Math.max(r.y - bp.y, 0, bp.y - (r.y + r.h)); var dd = Math.hypot(dx, dy); if (dd < nd) { nd = dd; near = p; } });
    var sz = near ? near.size : 12;
    var para = { id: 'add', rect: { x: bp.x, y: bp.y, w: Math.max(120, sz * 12), h: sz * 1.25 }, rects: [], size: sz, leading: sz * 1.2, family: near ? near.family : 'sans-serif', text: '' };
    var o = openEditor(ref, para, { add: true, at: bp });
    if (o && near) {
      API.inspect(S.docs[ref.docId], ref.pageIndex, near.rects).then(function (info) {
        if (ET.open !== o || !info.ok) return;
        o.info = { ok: true, method: info.removable && !info.invisible ? 'inplace' : 'retype', font: info.font, retypeFont: info.retypeFont, available: info.available, removable: info.removable };
        o.size = info.font.size; o.origColor = hex(info.font.color);
        var st = info.font.style || {};
        o.base = Object.assign({}, o.base, { weight: st.bold ? 700 : 400, italic: !!st.italic });
        o.pst = Object.assign({}, o.pst, { weight: o.base.weight, italic: o.base.italic });
        var c = q('input[type="color"]', o.el); if (c) c.value = o.origColor;
        o.ta.style.color = o.origColor; o.ta.style.fontWeight = st.bold ? '700' : '400'; o.ta.style.fontStyle = st.italic ? 'italic' : 'normal';
        o.ta.style.fontFamily = familyCss(near.family, st);
        var so = q('.pet-size-in', o.el); if (so) so.value = String(Math.round(o.size * 10) / 10);
        o.ta.style.setProperty('--pet-fs', o.size);
        var chipT = q('.pet-chip-t', o.el); if (chipT) chipT.textContent = 'Styled like ' + clip(info.font.name.replace(/[-_]/g, ' '), 22);
      }).catch(function () {});
    }
  }

  /* ---------- running an edit ---------- */
  function setBusy(on, text) {
    ET.busy = !!on;
    var o = ET.open;
    if (o && o.el) {
      o.el.classList.toggle('is-busy', !!on);
      var a = q('.pet-apply', o.el); if (a) { a.disabled = !!on; a.setAttribute('aria-busy', String(!!on)); }
      if (text != null) { var m = q('.pet-msg', o.el); if (m) m.textContent = text; }
    }
    renderPanel();
  }
  /* "How edits are made" goes into every edit spec that needs it */
  function withMethod(spec) {
    if (ET.method === 'chosen') { spec.method = 'chosen'; if (!spec.family) spec.family = ET.chosenFamily; }
    else if (ET.method === 'original' && (spec.spans || spec.family || spec.weight != null || spec.italic != null)) spec.method = 'original';
    return spec;
  }
  /* The spec the open editor stands for. */
  function specOf(o, flags) {
    flags = flags || {};
    var ref = o.ref;
    var text = readRuns(o.ta).text.replace(/\r\n?/g, '\n');
    var spec;
    if (o.add) spec = { kind: 'add', page: ref.pageIndex, add: true, x: o.at.x, y: o.at.y, text: text };
    else spec = { kind: flags.del ? 'delete' : 'replace', page: ref.pageIndex, rects: o.para.rects && o.para.rects.length ? o.para.rects : [o.para.rect], text: flags.del ? '' : text, bg: sampleBg(ref, o.para.rect) };
    if (o.info && o.info.font && o.size != null && Math.abs(o.size - o.info.font.size) > 0.05) spec.size = o.size;
    if (o.color && o.origColor && o.color !== o.origColor) spec.color = rgbOf(o.color);
    if (!flags.del) Object.assign(spec, o.richFields());
    if (o.virtual) {
      spec.paraId = o.para.id;
      spec.source = o.para.source;
      if (o.para.style) spec.style = o.para.style;
      if (o.para.source === 'ocr' && spec.kind === 'replace') spec.kind = 'ocr-edit';
    }
    return withMethod(spec);
  }
  function applyOpen(flags) {
    var o = ET.open;
    if (!o || ET.busy) return Promise.resolve();
    flags = flags || {};
    var ref = o.ref;
    if (o.add) { if (!readRuns(o.ta).text.trim()) { closeEditor(); return Promise.resolve(); } }
    else if (!o.dirty() && !flags.del) { closeEditor(); return Promise.resolve(); }
    var spec = specOf(o, flags);
    var label = spec.kind === 'add' ? 'Add text' : spec.kind === 'delete' ? 'Delete text' : 'Edit text';
    var run = o.virtual ? runVirtual(ref, o.para, spec, label, o) : runOne(ref, spec, label, o);
    return run.then(function (ok) { if (ok && ET.open === o) closeEditor(); });
  }

  function runOne(ref, spec, label, o) {
    var doc = S.docs[ref.docId];
    if (!doc) return Promise.resolve(false);
    if (doc.encrypted) { say('This PDF is locked with a password. Remove the lock first (Protect), then edit its text.', 5000); return Promise.resolve(false); }
    setBusy(true, 'Saving the change…');
    return API.apply(doc._bytes, [spec]).then(function (out) {
      var r = out.report.edits[0] || {};
      if (r.method === 'none' || r.method === 'unchanged' || !out.report.changed) {
        setBusy(false, r.error || 'Nothing changed.');
        if (r.method === 'unchanged' && o) closeEditor();
        return false;
      }
      return LE.pdf.open(out, { name: doc.name }).then(function (nd) {
        ET.meta[nd.id] = { parent: doc.id, spec: spec, report: r, label: label, page: ref.pageIndex, at: Date.now() };
        swapDocs([[doc.id, nd]], label);
        setBusy(false, '');
        announce(r, spec);
        return true;
      });
    }).catch(function (e) {
      setBusy(false, e && e.message ? e.message : 'The change could not be made.');
      say(e && e.message ? e.message : 'The change could not be made.', 5000);
      return false;
    });
  }
  /* A paragraph a provider supplied: its own hook makes the edit (a scan: clean the picture, then retype), else the engine. */
  function runVirtual(ref, para, spec, label, o) {
    var hook = ET.vhooks[para.source] || ET.vhooks['*'];
    if (!hook) return runOne(ref, spec, label, o);
    var doc = S.docs[ref.docId];
    if (!doc) return Promise.resolve(false);
    if (doc.encrypted) { say('This PDF is locked with a password. Remove the lock first (Protect), then edit its text.', 5000); return Promise.resolve(false); }
    setBusy(true, 'Saving the change…');
    return Promise.resolve().then(function () { return hook(ref, para, spec); }).then(function (bytes) {
      if (!bytes || !bytes.length) { setBusy(false, 'Nothing changed.'); return false; }
      var rr = bytes.report && bytes.report.edits ? bytes.report.edits[0] : bytes.report;
      if (rr && rr.method === 'none') { setBusy(false, rr.error || 'Nothing changed.'); return false; }
      var r = Object.assign({ method: 'retype', oldText: para.text, newText: spec.text, warnings: [] }, rr || {});
      if (!r.box) r.box = para.rect;
      if (!Array.isArray(r.warnings)) r.warnings = [];
      return LE.pdf.open(bytes, { name: doc.name }).then(function (nd) {
        var rec = { kind: spec.kind === 'ocr-edit' ? 'ocr-edit' : spec.kind, page: ref.pageIndex, paraId: para.id, style: para.style || null, spans: spec.spans || null };
        ET.meta[nd.id] = { parent: doc.id, spec: Object.assign({}, spec, rec), report: r, label: label, page: ref.pageIndex, at: Date.now(), virtual: true };
        /* the old document's page is asked again if Undo brings it back */
        delete ET.virtual[ref.docId + ':' + ref.pageIndex];
        delete ET.vpend[ref.docId + ':' + ref.pageIndex];
        swapDocs([[doc.id, nd]], label);
        setBusy(false, '');
        announce(r, spec);
        return true;
      });
    }).catch(function (e) {
      setBusy(false, e && e.message ? e.message : 'The change could not be made.');
      say(e && e.message ? e.message : 'The change could not be made.', 5000);
      return false;
    });
  }
  function announce(r, spec) {
    var M = METHOD[r.method] || METHOD.inplace;
    var warn = r.warnings && r.warnings.length ? ' ' + r.warnings[0] : '';
    if (spec.kind === 'delete') say(r.method === 'cover' ? 'Covered. The old words are still in the file; see Edit text to remove them completely.' : 'Text deleted.' + warn, 5200);
    else if (r.method === 'cover') say('Covered and retyped. The old words are still in the file: use “Remove the old text completely” in Edit text.' + warn, 6500);
    else if (r.method === 'retype') say('Retyped in ' + (r.retypeFont || 'a matching font') + '. ' + (r.reason || '') + warn, 6000);
    else say(M.label + '.' + warn, 4200);
  }

  /* ---------- remove completely (redaction pipeline) ---------- */
  /* A later change made by a page reader's own hook (an edit on a scanned page, Convert all, a Replace all that reached a
     scan) cannot be made again on top by the engine: its picture cleaning lives in that hook. */
  function hookMade(m) { var s = m.spec || {}; return !!(m.virtual || s.virtual || /^ocr-/.test(s.kind || '')); }
  function laterHookEdits(chain, idx) { return chain.slice(idx + 1).some(hookMade); }
  var REMOVE_LATER = 'Undo the later changes on scanned pages first, then remove the old text. They cannot be made again on top.';
  function removeCompletely(entryId) {
    var chain = chainOf(currentDocId());
    var idx = -1;
    chain.forEach(function (m, i) { if (m.id === entryId) idx = i; });
    if (idx < 0) return;
    if (laterHookEdits(chain, idx)) { say(REMOVE_LATER, 6500); return; }
    var m = chain[idx];
    var parent = S.docs[m.parent];
    if (!parent || ET.busy) return;
    var M = LE.modules;
    setBusy(true);
    var pr = PS.progress ? PS.progress('Removing the old text', false) : null;
    var go = function () {
      return API.removeOld(parent._bytes, Object.assign({}, m.spec, { rects: m.spec.rects || [m.report.box] }), { layout: m.report.layoutInfo }).then(async function (bytes) {
        /* later edits are made again on top */
        var later = chain.slice(idx + 1);
        var rep = bytes.report, cur = bytes;
        for (var i = 0; i < later.length; i++) cur = await replay(cur, later[i]);
        var nd = await LE.pdf.open(cur, { name: parent.name });
        var top = chain[chain.length - 1];
        ET.meta[nd.id] = { parent: top.id, spec: { kind: 'remove', of: entryId, page: m.page }, report: Object.assign({ box: m.report.box, oldText: m.report.oldText, newText: m.report.newText, method: 'removed' }, rep), label: 'Remove old text', page: m.page, at: Date.now(), removes: entryId };
        ET.meta[m.id] = Object.assign({}, ET.meta[m.id], { resolved: true });
        swapDocs([[top.id, nd]], 'Remove old text');
        say(rep.ok ? 'The old text is gone. Checked: it cannot be found in the file.' + (rep.warnings[0] ? ' ' + rep.warnings[0] : '') : 'Removed, but the check found a problem: ' + ((rep.verify && rep.verify.problems && rep.verify.problems[0]) || 'see Edit text.'), 7000);
      });
    };
    var ready = LE.pdfSecurity && LE.pdfSecurity.redact ? Promise.resolve() : (M && M.need ? M.need('security') : Promise.reject(new Error('The redaction tools are not on this copy.')));
    return ready.then(go).catch(function (e) { say(e && e.message ? e.message : 'The old text could not be removed.', 6000); }).then(function () { if (pr) pr.end(); setBusy(false); renderPanel(); });
  }
  function replay(bytes, m) {
    var s = m.spec || {};
    if (s.kind === 'findreplace') return API.findReplace(bytes, s.find, s.with, { caseSensitive: s.caseSensitive, wholeWord: s.wholeWord, style: s.style, pages: s.pages, method: s.method, family: s.family });
    if (s.kind === 'remove') return Promise.resolve(bytes);
    return API.apply(bytes, [s]);
  }

  /* ---------- find and replace ---------- */
  /* Pages to search: null for all, else { docId: [pageIndex] } from "This page" or a range of studio page numbers. */
  function parseRange(txt, max) {
    var out = [];
    String(txt || '').split(/[,;]+/).forEach(function (part) {
      var m = /^\s*(\d+)\s*(?:[-\u2013]\s*(\d+))?\s*$/.exec(part);
      if (!m) return;
      var a = +m[1], b = m[2] ? +m[2] : a;
      if (a > b) { var t = a; a = b; b = t; }
      for (var i = Math.max(1, a); i <= Math.min(max, b); i++) if (out.indexOf(i - 1) < 0) out.push(i - 1);
    });
    return out;
  }
  function pageScope() {
    var F = ET.find;
    if (F.pages === 'this') { var r = S.pages[S.current] || S.pages[0]; if (!r || !r.docId) return {}; var o = {}; o[r.docId] = [r.pageIndex]; return o; }
    if (F.pages === 'range') {
      var idx = parseRange(F.range, S.pages.length), out = {};
      idx.forEach(function (i) { var ref = S.pages[i]; if (ref && ref.docId) (out[ref.docId] = out[ref.docId] || []).push(ref.pageIndex); });
      return out;
    }
    return null;
  }
  function findOpts(docId) {
    var F = ET.find, scope = pageScope();
    var o = { caseSensitive: F.cs, wholeWord: F.ww };
    if (scope) o.pages = scope[docId] || [];
    if (F.withStyle) o.style = Object.assign({}, F.style);
    if (ET.method === 'chosen') { o.method = 'chosen'; o.family = ET.chosenFamily; }
    else if (ET.method === 'original') o.method = 'original';
    return o;
  }
  var findTimer = 0;
  function countMatches() {
    var F = ET.find;
    clearTimeout(findTimer);
    if (!F.q.trim()) { F.count = null; renderFindCount(); return; }
    var tok = ++F.pending;
    findTimer = setTimeout(function () {
      var ids = docIdsInUse();
      Promise.all(ids.map(function (id) { var fo = findOpts(id); if (fo.pages && !fo.pages.length) return { count: 0, pages: [] }; return API.find(S.docs[id], F.q, fo); })).then(function (res) {
        if (tok !== F.pending) return;
        F.count = res.reduce(function (a, r) { return a + r.count; }, 0);
        F.pageCount = res.reduce(function (a, r) { return a + r.pages.length; }, 0);
        renderFindCount();
      }, function () { if (tok === F.pending) { F.count = null; renderFindCount(); } });
    }, 260);
  }
  function renderFindCount() {
    var n = ET.pane && q('[data-pet-count]', ET.pane);
    if (!n) return;
    var F = ET.find;
    n.textContent = F.count == null ? '' : F.count ? plural(F.count, 'match', 'matches') + ' on ' + plural(F.pageCount || 0, 'page') : 'No matches';
    var go = q('[data-pet-act="replace-all"]', ET.pane);
    if (go) go.disabled = !F.count || ET.busy;
  }
  function replaceAll() {
    var F = ET.find;
    if (!F.q.trim() || ET.busy) return;
    var ids = docIdsInUse();
    setBusy(true);
    var pr = PS.progress ? PS.progress('Replacing “' + clip(F.q, 30) + '”', false) : null;
    var pairs = [], total = 0, methods = {}, warn = [];
    var chain = Promise.resolve();
    ids.forEach(function (id, k) {
      chain = chain.then(function () {
        if (pr) pr.set(k, ids.length);
        var doc = S.docs[id];
        if (doc.encrypted) return null;
        var fo = findOpts(id);
        if (fo.pages && !fo.pages.length) return null;
        var spec = { kind: 'findreplace', find: F.q, with: F.r, caseSensitive: F.cs, wholeWord: F.ww, style: fo.style || null, pages: fo.pages || null, method: fo.method || null, family: fo.family || null };
        /* pages whose text a provider read (a scan made editable) are replaced by its hook, in its own paragraphs; the
           engine then replaces on the other pages (and never on the pages the hook took) */
        var vr = null;
        return Promise.resolve(ET.rhook ? ET.rhook(doc, F.q, F.r, fo) : null).then(function (v) {
          vr = v && (v.count || (v.pages && v.pages.length)) ? v : null;
          var base = vr && vr.bytes ? vr.bytes : doc._bytes, fo2 = fo;
          if (vr && vr.pages && vr.pages.length) {
            var all = fo.pages || doc.pages.map(function (p, i) { return i; });
            fo2 = Object.assign({}, fo, { pages: all.filter(function (p) { return vr.pages.indexOf(p) < 0; }) });
          }
          if (fo2.pages && !fo2.pages.length) { var same = base.slice(0); same.report = { ok: true, count: 0, edits: [], methods: {}, warnings: [] }; return same; }
          return API.findReplace(base, F.q, F.r, Object.assign({ bg: [1, 1, 1] }, fo2));
        }).then(function (out) {
          var rep = out.report;
          if (vr && vr.count) {
            if (!rep.count) out = vr.bytes;
            rep = Object.assign({}, rep, { count: rep.count + vr.count, methods: Object.assign({}, rep.methods), edits: vr.edits.concat(rep.edits), warnings: (vr.warnings || []).concat(rep.warnings || []) });
            rep.methods.retype = (rep.methods.retype || 0) + vr.count;
            out.report = rep;
            spec.virtual = true;
          }
          if (!rep.count) return null;
          total += rep.count;
          Object.keys(rep.methods).forEach(function (mk) { methods[mk] = (methods[mk] || 0) + rep.methods[mk]; });
          rep.warnings.forEach(function (w) { if (warn.indexOf(w) < 0) warn.push(w); });
          return LE.pdf.open(out, { name: doc.name }).then(function (nd) {
            if (vr && vr.adopt) vr.adopt(nd.id);
            var first = rep.edits.filter(function (e) { return e.box; })[0];
            ET.meta[nd.id] = { parent: id, spec: spec, report: { method: methods.cover ? 'cover' : methods.retype ? 'retype' : 'inplace', count: rep.count, methods: rep.methods, edits: rep.edits.filter(function (e) { return e.method !== 'unchanged' && e.method !== 'none'; }).map(function (e) { return { page: e.page, method: e.method, box: e.box, oldText: e.oldText, newText: e.newText, layoutInfo: e.layoutInfo }; }), box: first ? first.box : null }, label: 'Replace all', page: first ? first.page : 0, at: Date.now(), findReplace: true };
            pairs.push([id, nd]);
          });
        });
      });
    });
    return chain.then(function () {
      if (pr) pr.end();
      setBusy(false);
      if (!pairs.length) { say('Nothing was replaced.'); return; }
      swapDocs(pairs, 'Replace all');
      var parts = [];
      if (methods.inplace) parts.push(methods.inplace + ' in place');
      if (methods.retype) parts.push(methods.retype + ' retyped');
      if (methods.cover) parts.push(methods.cover + ' covered');
      say('Replaced ' + plural(total, 'match', 'matches') + (parts.length ? ' (' + parts.join(', ') + ')' : '') + '.' + (warn[0] ? ' ' + warn[0] : ''), 6000);
      F.count = 0;
      countMatches();
    }).catch(function (e) { if (pr) pr.end(); setBusy(false); say(e && e.message ? e.message : 'Replace did not finish.', 5000); });
  }

  /* ---------- before / after ---------- */
  function cropOf(doc, pageIndex, box, maxW) {
    var pad = 10;
    var r = { x: Math.max(0, box.x - pad), y: Math.max(0, box.y - pad), w: box.w + pad * 2, h: box.h + pad * 2 };
    var pg = doc.pages[pageIndex];
    if (!pg) return Promise.reject(new Error('page'));
    var scale = Math.min(3, Math.max(1, (maxW || 560) / Math.max(40, r.w)));
    return doc.render(pageIndex, scale).then(function (cv) {
      var s = cv.width / pg.width;
      var c = d.createElement('canvas');
      c.width = Math.max(1, Math.round(r.w * s)); c.height = Math.max(1, Math.round(r.h * s));
      c.getContext('2d').drawImage(cv, Math.round(r.x * s), Math.round(r.y * s), c.width, c.height, 0, 0, c.width, c.height);
      return c;
    });
  }
  function showPreview(host, m) {
    host.innerHTML = '<div class="pet-cmp" role="group" aria-label="Before and after"><div class="pet-cmp-s seg ps-seg" role="group"><button type="button" data-pet-cmp="before" aria-pressed="false">Before</button><button type="button" data-pet-cmp="after" aria-pressed="true">After</button></div><div class="pet-cmp-v"><span class="pet-cmp-load">Drawing…</span></div></div>';
    var box = m.report.box || (m.report.edits && m.report.edits[0] && m.report.edits[0].box);
    var page = m.report.edits && m.report.edits[0] ? m.report.edits[0].page : m.page;
    var before = S.docs[m.parent], after = S.docs[m.id];
    if (!box || !before || !after) { q('.pet-cmp-v', host).textContent = 'No preview for this edit.'; return; }
    Promise.all([cropOf(before, page, box), cropOf(after, page, box)]).then(function (cs) {
      var v = q('.pet-cmp-v', host);
      v.innerHTML = '';
      cs[0].className = 'pet-cmp-img is-before'; cs[1].className = 'pet-cmp-img is-after';
      cs[0].setAttribute('role', 'img'); cs[0].setAttribute('aria-label', 'Before: ' + clip(m.report.oldText || '', 80));
      cs[1].setAttribute('role', 'img'); cs[1].setAttribute('aria-label', 'After: ' + clip(m.report.newText || '', 80));
      v.appendChild(cs[0]); v.appendChild(cs[1]);
      v.setAttribute('data-show', 'after');
    }).catch(function () { q('.pet-cmp-v', host).textContent = 'The preview could not be drawn.'; });
    host.addEventListener('click', function (e) {
      var b = e.target.closest('[data-pet-cmp]');
      if (!b) return;
      var w = b.getAttribute('data-pet-cmp');
      host.querySelectorAll('[data-pet-cmp]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      var v = q('.pet-cmp-v', host); if (v) v.setAttribute('data-show', w);
    });
  }

  /* ---------- the panel ---------- */
  function styleToggle(key, label, iconName, on) {
    return btn('pet-ib pet-tg', ic(iconName), { 'aria-label': label, title: label, 'aria-pressed': String(!!on), 'data-pet-fstyle': key });
  }
  function renderPanel() {
    var pane = ET.pane;
    if (!pane || pane.hidden) return;
    var keep = d.activeElement && pane.contains(d.activeElement) ? d.activeElement.getAttribute('data-pet-keep') : null;
    var on = isOn();
    pane.innerHTML = '';
    var parts = [];
    var lead = el('div', 'pet-lead');
    lead.appendChild(el('p', null, 'Change the words already in this PDF: fix a typo, update a date or a name, restyle a line, or replace a word everywhere.'));
    parts.push({ order: 0, node: lead });
    var modeBtn = btn('pet-mode' + (on ? ' is-on' : ''), '<span class="pet-mode-ic">' + ic('edittext') + '</span><span class="pet-mode-t"><strong>' + (on ? 'Editing text' : 'Edit text on the page') + '</strong><small>' + (on ? (PS.isPhone() ? 'Tap' : 'Click') + ' any text to change it' : 'Turn on, then ' + (PS.isPhone() ? 'tap' : 'click') + ' the words to change') + '</small></span><span class="pet-switch" aria-hidden="true"><i></i></span>', { 'aria-pressed': String(on), 'data-pet-act': 'mode', 'data-le-help': 'edittext-mode', 'data-pet-keep': 'mode' });
    parts.push({ order: 1, node: modeBtn });
    /* how edits are made: the method, then what each result means */
    var how = PS.ui && PS.ui.fold ? PS.ui.fold('How edits are made', 'pet-how', { help: 'edittext-method-choice' }) : el('details', 'le-fold');
    var mbox = el('div', 'pet-methods');
    mbox.setAttribute('role', 'radiogroup');
    mbox.setAttribute('aria-label', 'How edits are made');
    STYLE_METHODS.forEach(function (m) {
      var lab = el('label', 'pet-method' + (ET.method === m.id ? ' is-on' : ''));
      lab.setAttribute('data-le-help', 'edittext-method-' + m.id);
      lab.setAttribute('data-le-help-at', 'none');
      var r = d.createElement('input');
      r.type = 'radio'; r.name = 'pet-method'; r.value = m.id; r.checked = ET.method === m.id;
      r.setAttribute('data-pet-method', m.id); r.setAttribute('data-pet-keep', 'method-' + m.id);
      lab.appendChild(r);
      lab.appendChild(el('span', 'pet-method-t', '<strong>' + esc(m.label) + '</strong><small>' + esc(m.note) + '</small>'));
      mbox.appendChild(lab);
    });
    if (ET.method === 'chosen') {
      var fw = el('div', 'ps-field pet-chosen');
      fw.setAttribute('data-le-help', 'edittext-chosen-font');
      fw.appendChild(el('label', null, 'Font for edits'));
      var fs = fontSelect('input pet-chosen-font', 'Font for edits', 'Closest to the original');
      fs.setAttribute('data-pet-keep', 'chosen');
      fs.value = ET.chosenFamily || '';
      if (fs.value !== (ET.chosenFamily || '')) fs.value = '';
      fw.appendChild(fs);
      mbox.appendChild(fw);
    }
    how.appendChild(mbox);
    var list = el('ul', 'pet-how');
    ['inplace', 'retype', 'cover'].forEach(function (k) {
      var M = METHOD[k];
      var li = el('li', 'is-' + M.tone, '<span class="pet-how-ic">' + ic(M.icon) + '</span><span><strong>' + esc(M.label) + '</strong><small>' + esc(M.note) + '</small></span>');
      li.setAttribute('data-le-help', 'edittext-' + k);
      list.appendChild(li);
    });
    how.appendChild(list);
    parts.push({ order: 2, node: how });
    /* find and replace */
    var fr = PS.ui && PS.ui.fold ? PS.ui.fold('Find and replace', 'pet-find', { open: true, help: 'edittext-find' }) : el('details', 'le-fold');
    var F = ET.find;
    var body = el('div', 'pet-find');
    body.innerHTML = '<div class="ps-field"><label for="pet-q">Find</label><input class="input" id="pet-q" type="search" autocomplete="off" spellcheck="false" data-pet-keep="q"></div>' +
      '<div class="ps-field"><label for="pet-r">Replace with</label><input class="input" id="pet-r" type="text" autocomplete="off" data-pet-keep="r"></div>' +
      '<div class="pet-opts"><label class="pet-check" data-le-help="edittext-case"><input type="checkbox" data-pet-opt="cs" data-pet-keep="cs"><span>Match case</span></label><label class="pet-check" data-le-help="edittext-whole"><input type="checkbox" data-pet-opt="ww" data-pet-keep="ww"><span>Whole words</span></label><label class="pet-check" data-le-help="edittext-replace-style"><input type="checkbox" data-pet-opt="withStyle" data-pet-keep="ws"><span>Replace with style</span></label></div>' +
      '<div class="pet-fstyle" data-pet-fstyle-row></div>' +
      '<div class="ps-field pet-pages" data-le-help="edittext-pages"><label for="pet-pg">Pages</label><div class="pet-pages-row"><select class="input" id="pet-pg" data-pet-keep="pg"><option value="all">All pages</option><option value="this">This page</option><option value="range">Choose pages</option></select><input class="input" id="pet-pg-r" type="text" inputmode="numeric" autocomplete="off" placeholder="1-3, 5" aria-label="Page numbers, for example 1-3, 5" data-pet-keep="pgr"></div></div>' +
      '<div class="pet-find-foot" data-le-help="edittext-replace-all"><span class="pet-count" data-pet-count aria-live="polite"></span><button type="button" class="btn btn-primary btn-sm" data-pet-act="replace-all" data-pet-keep="go">Replace all</button></div>';
    q('#pet-q', body).value = F.q; q('#pet-r', body).value = F.r;
    q('[data-pet-opt="cs"]', body).checked = F.cs; q('[data-pet-opt="ww"]', body).checked = F.ww; q('[data-pet-opt="withStyle"]', body).checked = F.withStyle;
    q('#pet-pg', body).value = F.pages;
    var rng = q('#pet-pg-r', body); rng.value = F.range; rng.hidden = F.pages !== 'range';
    var srow = q('[data-pet-fstyle-row]', body);
    srow.hidden = !F.withStyle;
    if (F.withStyle) {
      srow.setAttribute('role', 'group');
      srow.setAttribute('aria-label', 'Style for the replacements');
      srow.appendChild(styleToggle('weight', 'Bold', 'bold', (F.style.weight || 400) >= 600));
      srow.appendChild(styleToggle('italic', 'Italic', 'italic', F.style.italic));
      srow.appendChild(styleToggle('underline', 'Underline', 'underline', F.style.underline));
      srow.appendChild(styleToggle('strike', 'Strikethrough', 'strike', F.style.strike));
      var cw = el('label', 'pet-color', '<span class="pet-sr">Colour of the replacements</span>');
      cw.title = 'Colour of the replacements';
      var ci = d.createElement('input'); ci.type = 'color'; ci.value = F.style.color || '#000000'; ci.setAttribute('aria-label', 'Colour of the replacements'); ci.setAttribute('data-pet-fcolor', ''); ci.setAttribute('data-pet-keep', 'fcolor');
      cw.appendChild(ci);
      srow.appendChild(cw);
      var hs = selectOf('pet-sel', 'Highlight for the replacements', HIGHLIGHTS.map(function (x) { return [x[0], x[0] ? 'Highlight: ' + x[1] : 'No highlight']; }));
      hs.setAttribute('data-pet-fhl', ''); hs.setAttribute('data-pet-keep', 'fhl');
      hs.value = F.style.highlight || '';
      srow.appendChild(hs);
    }
    fr.appendChild(body);
    parts.push({ order: 3, node: fr });
    /* add text */
    var addB = btn('pet-row-btn', '<span class="pet-row-ic">' + ic('add') + '</span><span class="pet-row-t"><strong>Add text</strong><small>Styled like the text next to it</small></span>', { 'data-pet-act': 'add', 'aria-pressed': String(!!ET.adding), 'data-le-help': 'edittext-add', 'data-pet-keep': 'add' });
    parts.push({ order: 4, node: addB });
    /* sections other modules add (Make text editable), and a note when a job has no section in this copy */
    var jobFound = false;
    ET.sections.forEach(function (sec) {
      try {
        var n = sec.render(pane, ET);
        if (!n) return;
        if (sec.job && !n.getAttribute('data-pet-job')) n.setAttribute('data-pet-job', sec.job);
        if (ET.job && n.getAttribute('data-pet-job') === ET.job) jobFound = true;
        parts.push({ order: sec.order != null ? +sec.order : 4.5, node: n });
      } catch (e) { /* a broken section must not break the panel */ }
    });
    if (ET.job === 'editable' && !jobFound) {
      var jn = el('section', 'pet-job');
      jn.setAttribute('data-pet-job', 'editable');
      jn.setAttribute('data-le-help', 'edittext-editable');
      jn.innerHTML = '<h3 class="ps-sec-title">Make text editable</h3><p class="ps-note">Reads the words on a scanned page, on this device, so you can change them like normal text. This copy cannot read pages yet: it arrives with an update.</p>';
      parts.push({ order: 1.5, node: jn });
    }
    /* edits */
    var sec = el('section', 'pet-edits');
    var head = el('div', 'pet-edits-head');
    head.appendChild(el('h3', 'ps-sec-title', 'Edits'));
    var hb = el('span', 'pet-hist');
    hb.appendChild(btn('pet-ib', ic('undo'), { 'aria-label': 'Undo', title: 'Undo (Ctrl+Z)', 'data-pet-act': 'undo' }));
    hb.appendChild(btn('pet-ib', ic('redo'), { 'aria-label': 'Redo', title: 'Redo (Ctrl+Y)', 'data-pet-act': 'redo' }));
    head.appendChild(hb);
    sec.appendChild(head);
    var chain = chainOf(currentDocId());
    if (!chain.length) sec.appendChild(el('p', 'ps-note pet-empty', 'Nothing changed yet. Each change is listed here with how it was made, and Undo takes it back.'));
    var ul = el('ol', 'pet-list');
    chain.slice().reverse().forEach(function (m) {
      var r = m.report || {};
      var M = METHOD[r.method] || METHOD.inplace;
      var li = el('li', 'pet-item is-' + M.tone);
      var title = m.findReplace ? 'Replaced ' + plural(r.count || 0, 'match', 'matches') : m.label;
      var detail = m.findReplace ? Object.keys(r.methods || {}).map(function (k) { return r.methods[k] + ' ' + (METHOD[k] ? METHOD[k].short.toLowerCase() : k); }).join(' · ') : (r.oldText || r.newText ? '“' + clip(r.oldText || '', 34) + '” → “' + clip(r.newText || '', 34) + '”' : '');
      li.innerHTML = '<div class="pet-item-h"><span class="pet-tag is-' + M.tone + '">' + ic(M.icon) + '<span>' + esc(M.label) + '</span></span><span class="pet-item-p">Page ' + ((m.page || 0) + 1) + '</span></div>' +
        '<p class="pet-item-t"><strong>' + esc(title) + '</strong>' + (detail ? '<span>' + esc(detail) + '</span>' : '') + '</p>' +
        (r.warnings && r.warnings.length ? '<p class="pet-item-w">' + ic('alert') + '<span>' + esc(r.warnings[0]) + '</span></p>' : '') +
        (r.method === 'retype' && r.retypeFont ? '<p class="pet-item-n">' + esc((r.reason ? r.reason + ' ' : '') + 'Typed in ' + (r.fonts && r.fonts.length > 1 ? r.fonts.join(', ') : r.retypeFont) + '.') + '</p>' : '') +
        (r.method === 'cover' ? '<p class="pet-item-n">' + esc(r.reason ? r.reason + ' ' : '') + 'The old words are still in the file under the box.</p>' : '');
      var acts = el('div', 'pet-item-a');
      acts.appendChild(btn('btn btn-sm btn-ghost', ic('eye') + '<span>Before / after</span>', { 'data-pet-prev': m.id, 'aria-expanded': String(ET.preview === m.id), 'data-le-help': 'edittext-preview' }));
      if (r.method === 'cover' && !m.resolved) {
        var later = laterHookEdits(chain, chain.indexOf(m));
        var rb = btn('btn btn-sm pet-remove', ic('shield') + '<span>Remove the old text completely</span>', { 'data-pet-remove': m.id, 'data-le-help': 'edittext-remove-old' });
        if (later) { rb.disabled = true; rb.removeAttribute('data-le-help'); rb.setAttribute('aria-describedby', 'pet-rmw-' + m.id); }   /* the help mark would take over the description */
        acts.appendChild(rb);
        if (later) { var rw = el('p', 'pet-item-n', esc(REMOVE_LATER)); rw.id = 'pet-rmw-' + m.id; acts.appendChild(rw); }
      }
      li.appendChild(acts);
      if (ET.preview === m.id) { var pv = el('div', 'pet-prev'); li.appendChild(pv); showPreview(pv, m); }
      ul.appendChild(li);
    });
    sec.appendChild(ul);
    parts.push({ order: 5, node: sec });
    parts.push({ order: 9, node: el('p', 'pet-private', ic('shield') + '<span>Edited on this device. Nothing is uploaded.</span>') });
    parts.sort(function (a, b) { return a.order - b.order; }).forEach(function (pp) { pane.appendChild(pp.node); });
    var ub = q('[data-pet-act="undo"]', pane), rb = q('[data-pet-act="redo"]', pane);
    if (ub) ub.disabled = !(PS.H && PS.H.undo.length) || ET.busy;
    if (rb) rb.disabled = !(PS.H && PS.H.redo.length) || ET.busy;
    renderFindCount();
    if (keep) { var k = q('[data-pet-keep="' + keep + '"]', pane); if (k) { try { k.focus({ preventScroll: true }); if (k.setSelectionRange && /^(text|search)$/.test(k.type)) k.setSelectionRange(k.value.length, k.value.length); } catch (e) {} } }
  }

  function saveMethod() { store('le-pet-method', { method: ET.method, family: ET.chosenFamily }); }
  function bindPane(pane) {
    pane.addEventListener('click', function (e) {
      var a = e.target.closest('[data-pet-act]');
      if (a) {
        var act = a.getAttribute('data-pet-act');
        if (act === 'mode') { if (isOn()) stop(); else start(false); }
        else if (act === 'add') { ET.adding = !ET.adding; if (ET.adding) { closeEditor(); if (!isOn()) start(false); setTimeout(refreshHint, 10); if (PS.isPhone() && PS.setSheet) PS.setSheet('closed'); } refreshHint(); renderPanel(); }
        else if (act === 'undo') { closeEditor(); PS.undo(); }
        else if (act === 'redo') { closeEditor(); PS.redo(); }
        else if (act === 'replace-all') replaceAll();
        return;
      }
      var fsb = e.target.closest('[data-pet-fstyle]');
      if (fsb) {
        var k = fsb.getAttribute('data-pet-fstyle'), st = ET.find.style;
        if (k === 'weight') st.weight = (st.weight || 400) >= 600 ? 400 : 700; else st[k] = !st[k];
        renderPanel(); countMatches();
        return;
      }
      var pv = e.target.closest('[data-pet-prev]');
      if (pv) { var id = pv.getAttribute('data-pet-prev'); ET.preview = ET.preview === id ? null : id; renderPanel(); return; }
      var rm = e.target.closest('[data-pet-remove]');
      if (rm) { removeCompletely(rm.getAttribute('data-pet-remove')); }
    });
    pane.addEventListener('input', function (e) {
      var t = e.target;
      if (t.id === 'pet-q') { ET.find.q = t.value; countMatches(); }
      else if (t.id === 'pet-r') ET.find.r = t.value;
      else if (t.id === 'pet-pg-r') { ET.find.range = t.value; countMatches(); }
      else if (t.hasAttribute && t.hasAttribute('data-pet-fcolor')) ET.find.style.color = t.value;
    });
    pane.addEventListener('change', function (e) {
      var t = e.target, o = t.getAttribute && t.getAttribute('data-pet-opt');
      if (o) {
        ET.find[o] = !!t.checked;
        if (o === 'withStyle' && t.checked) { var ts = ET.toolStyle, st = ET.find.style; if (Object.keys(ts).length) ['weight', 'italic', 'underline', 'strike', 'color', 'highlight'].forEach(function (k2) { if (ts[k2] != null && ts[k2] !== 'none') st[k2] = ts[k2]; }); }
        if (o === 'withStyle') renderPanel();
        countMatches();
        return;
      }
      if (t.id === 'pet-pg') { ET.find.pages = t.value; renderPanel(); countMatches(); return; }
      if (t.hasAttribute('data-pet-fhl')) { ET.find.style.highlight = t.value || null; return; }
      var m = t.getAttribute('data-pet-method');
      if (m) { ET.method = m; saveMethod(); renderPanel(); var op = ET.open; if (op) op.ta.dispatchEvent(new Event('input')); return; }
      if (t.classList && t.classList.contains('pet-chosen-font')) { ET.chosenFamily = t.value || ''; saveMethod(); }
    });
    pane.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.target.id === 'pet-r' || e.target.id === 'pet-q') && ET.find.count) { e.preventDefault(); replaceAll(); }
    });
  }

  PS.panels.edittext = {
    title: 'Edit text', icon: 'text', tone: 'violet', snap: 'half',
    desc: 'Change the words already in the PDF.',
    init: function () {},
    build: function (pane) {
      pane.classList.add('pet-pane');
      ET.pane = pane;
      bindPane(pane);
      renderPanel();
      if (ET.job) setTimeout(focusJob, 60);
    },
    show: function (pane) {
      ET.pane = pane;
      if (PS.pendingPanel === 'edittext' && PS.pendingJob) ET.job = PS.pendingJob;
      renderPanel();
      if (ET.job) setTimeout(focusJob, 60);
      setTimeout(function () { if (S.pages.length && S.tool !== TOOL) PS.setTool(TOOL); renderPanel(); }, 0);
    },
    hide: function () { closeEditor(); closeOffer(); ET.adding = false; }
  };

  /* history: the editor closes, the panel and overlay follow */
  var prevAfter = PS.onAfterHistory;
  PS.onAfterHistory = function () { if (prevAfter) { try { prevAfter(); } catch (e) {} } closeEditor(); renderPanel(); PS.refreshOverlays(); };
  var prevPages = PS.onPagesChanged;
  PS.onPagesChanged = function () { if (prevPages) { try { prevPages(); } catch (e) {} } if (ET.open && !PS.refByUid(ET.open.uid)) closeEditor(); renderPanel(); };

  /* Escape anywhere (not in a field) leaves the add mode or the offer. */
  global.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isOn() && !ET.open && ET.adding) { ET.adding = false; refreshHint(); renderPanel(); e.stopPropagation(); }
    else if (e.key === 'Escape' && ET.offer) { closeOffer(true); e.stopPropagation(); }
  }, true);

  function refOf(r) { return typeof r === 'string' ? PS.refByUid(r) : r && r.uid ? (PS.refByUid(r.uid) || r) : null; }
  PS.editText = { start: start, stop: stop, toggle: toggle, isOn: isOn, state: ET, apply: runOne, removeCompletely: removeCompletely, replaceAll: replaceAll,
    open: function (uid, paraId) {
      var ref = PS.refByUid(uid); if (!ref) return Promise.resolve(null);
      return parasAsync(ref).then(function (pr) { var para = pr.paragraphs.filter(function (p) { return p.id === paraId; })[0]; return para ? openEditor(ref, para) : null; });
    },
    /* Opens a provider's paragraph ({ id, rect, rects, lines, text, style, spans, source, words }) in the rich editor. */
    openVirtual: function (ref, para) {
      var r = refOf(ref);
      if (!r || !para) return null;
      if (!isOn()) { try { PS.setTool(TOOL); } catch (e) {} }
      return openEditor(r, para.virtual ? para : normVirtual(para, r, 0, 0), { virtual: true });
    },
    /* fn(docId, pageIndex) -> Promise<[para]> | null. Returns a function that takes the provider away. */
    registerProvider: function (fn) {
      if (typeof fn !== 'function') return function () {};
      if (ET.providers.indexOf(fn) < 0) ET.providers.push(fn);
      /* pages asked before this provider came are asked again */
      ET.virtual = {}; ET.vpend = {};
      PS.refreshOverlays();
      return function () { var i = ET.providers.indexOf(fn); if (i >= 0) ET.providers.splice(i, 1); ET.virtual = {}; ET.vpend = {}; PS.refreshOverlays(); };
    },
    /* fn(ref, para, spec) -> Promise<bytes>, for paragraphs of one source ('ocr', 'modern') or all ('*', the default). */
    onVirtualApply: function (a, b) {
      var fn = typeof a === 'function' ? a : b, src = typeof a === 'string' ? a : typeof b === 'string' ? b : '*';
      if (typeof fn === 'function') ET.vhooks[src] = fn;
    },
    /* fn(doc, query, replacement, findOpts) -> Promise<null | { bytes, count, pages:[pageIndex the engine must skip], edits:[{ page,
       method, box, oldText, newText }], warnings, adopt(newDocId) }>: Replace all on pages a provider read (their text is its
       paragraphs, not the file's invisible layer). */
    onReplace: function (fn) { ET.rhook = typeof fn === 'function' ? fn : null; },
    /* Ask the providers again for a page (after they have read it). */
    refreshVirtual: function (docId, pageIndex) {
      Object.keys(ET.virtual).forEach(function (k) { if (!docId || k === docId + ':' + pageIndex || (pageIndex == null && k.indexOf(docId + ':') === 0)) { delete ET.virtual[k]; delete ET.vpend[k]; } });
      if (!docId) ET.vpend = {};
      PS.refreshOverlays();
    },
    /* A panel section: { order, render(pane, state) -> Node, job? }. Built-in order: lead 0, switch 1, method 2, find 3, add 4, edits 5. */
    addSection: function (sec) { if (sec && typeof sec.render === 'function') { ET.sections.push(sec); renderPanel(); if (ET.job) setTimeout(focusJob, 40); } },
    openJob: openJob,
    spec: function () { return ET.open ? specOf(ET.open) : null; }
  };
  /* a stand-in (le-pdf-studio-lazy.js) may have queued a start */
  if (PS.__petPending) { var pend = PS.__petPending; PS.__petPending = null; if (pend === 'start') start(true); else if (pend === 'toggle') toggle(); }
  if (S.panel === 'edittext' && ET.pane == null) { /* the placeholder pane is rebuilt by the loader */ }
})(window);

/* JustEdit: the file gate. One table of our file names and format ids (old names are read for ever, new files get the new
   ones) and one set of safe readers: JSON, zip, picture headers, SVG and names. Every reader of a file that came from
   somewhere else goes through here. No DOM in the core, so the command line loads the same file. */
(function (root) {
  'use strict';
  var MB = 1024 * 1024;
  /* ext: new files. old: still opened. id / oldIds: the "format" value. bytes: largest file. depth: deepest nesting (the root is 0). */
  var KINDS = {
    design: { ext: '.jedesign.json', old: ['.ledesign.json'], id: 'justedit-design', oldIds: ['localeditor-design'], json: true, bytes: 12 * MB, depth: 40, label: 'Design file' },
    pack: { ext: '.jepack', old: ['.leproject'], zip: true, mime: 'application/vnd.justedit.pack+zip', bytes: 600 * MB, label: 'Design pack' },
    brand: { ext: '.jebrand.json', old: ['.lebrand.json'], id: 'justedit-brand', oldIds: ['localeditor-brand'], json: true, bytes: 2 * MB, depth: 12, label: 'Brand file' },
    recipe: { ext: '.jerecipe', old: ['.leworkflow'], id: 'justedit-recipe', oldIds: ['localeditor-workflow'], json: true, mime: 'application/vnd.justedit.recipe+json', bytes: 2000000, depth: 12, label: 'Recipe' },
    flow: { ext: '.jeflow', old: ['.lepdfworkflow'], id: 'justedit-flow', oldIds: ['localeditor-pdf-workflow'], json: true, mime: 'application/vnd.justedit.flow+json', bytes: 200000, depth: 8, label: 'PDF workflow' },
    kit: { ext: '.jekit', old: ['.lekit'], id: 'justedit-kit', oldIds: ['localeditor-kit'], json: true, bytes: 600000, depth: 6, label: 'Sneak peek kit' },
    profile: { ext: '.jeprofile.json', old: ['.profile.json'], id: 'justedit-profile', oldIds: ['localeditor-business-profile'], json: true, bytes: 2000000, depth: 8, label: 'Business profile' },
    details: { ext: '.jedetails.json', old: [], id: 'justedit-details', oldIds: ['localeditor-details'], json: true, bytes: 200000, depth: 8, label: 'My details' },
    clients: { ext: '.jeclients.json', old: [], id: 'justedit-clients', oldIds: ['localeditor-clients'], json: true, bytes: 5000000, depth: 8, label: 'Client list' }
  };
  /* nodes: a brush point is four values, so a 12 MB drawing can hold about 2.5 million. */
  var LIMITS = {
    nodes: 3000000, zipEntries: 1200, entryBytes: 80 * MB, zipBytes: 600 * MB, pathChars: 200,
    side: 40000, pixels: 268435456, svg: 200000, remoteBytes: 80 * MB, remoteMs: 20000
  };
  var NAMES = Object.keys(KINDS);
  var BAD_KEY = /^(?:__proto__|constructor|prototype)$/;

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function kindOf(kind) { if (!has(KINDS, kind)) throw new Error('Unknown file kind: ' + kind); return KINDS[kind]; }
  function listOf(v) { return v == null ? [] : Array.isArray(v) ? v : [v]; }
  function fail(code, message) { var e = new Error(message); e.code = code; return e; }
  function sizeText(n) { return n < 1000000 ? Math.round(n / 1000) + ' KB' : Math.round(n / MB) + ' MB'; }
  function u8of(v) {
    if (ArrayBuffer.isView(v)) return new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
    return new Uint8Array(v && typeof v === 'object' && typeof v.byteLength === 'number' ? v : 0);
  }

  /* ---------- names and format ids ---------- */
  function bySuffix(name) {
    var best = null, n = 0;
    NAMES.forEach(function (kind) {
      [KINDS[kind].ext].concat(KINDS[kind].old).forEach(function (x, i) {
        if (x.length > n && name.slice(-x.length) === x) { n = x.length; best = { kind: kind, legacy: i > 0, ext: x }; }
      });
    });
    return best;
  }
  /* A second download or a copy is numbered before the last dot: "poster.jedesign (1).json", "poster.jedesign - Copy.json". */
  var COPY = /(?: ?\(\d{1,4}\)|-\d{1,4}| (?:- )?copy(?: ?\(?\d{1,4}\)?)?)(\.[a-z]+)$/;
  /* → { kind, legacy } | null. A plain .json (clients.json, my-details.json) is null: look inside with sniff. */
  function kindOfName(name) {
    var s = String(name == null ? '' : name).toLowerCase(), r = bySuffix(s) || bySuffix(s.slice(-60).replace(COPY, '$1'));
    return r && { kind: r.kind, legacy: r.legacy };
  }
  function kindOfId(format) {
    for (var i = 0; typeof format === 'string' && i < NAMES.length; i++) {
      var k = KINDS[NAMES[i]];
      if (k.id && (k.id === format || k.oldIds.indexOf(format) >= 0)) return { kind: NAMES[i], legacy: k.id !== format };
    }
    return null;
  }
  function canon(format) { var r = kindOfId(format); return r ? KINDS[r.kind].id : null; }
  function is(doc, kind) { var r = doc && typeof doc === 'object' && has(doc, 'format') ? kindOfId(doc.format) : null; return !!r && r.kind === kind; }
  /* The first known "format" near the start of the text ("export": { "format": "jpeg" } is passed over). → kind | null */
  function sniff(text) {
    var re = /"format"\s*:\s*"([\w.-]{1,60})"/g, head = String(text == null ? '' : text).slice(0, 4000), m, r;
    while ((m = re.exec(head))) if ((r = kindOfId(m[1]))) return r.kind;
    return null;
  }
  /* The name of a new file: always the new ending, whatever ending the base had, and nothing a file system refuses. */
  function nameFor(base, kind) {
    var k = kindOf(kind), s = name(base, 400).replace(/[\\\/:*?"|]+/g, '-'), old = bySuffix(s.toLowerCase());
    if (old) s = s.slice(0, -old.ext.length);
    return (cut(s, 120).replace(/^[. ]+|[. ]+$/g, '') || kind) + k.ext;
  }
  /* For <input accept>. The plain types stay in the list because iOS greys out endings it does not know. */
  function accept(kinds, extra) {
    var out = [], list = listOf(kinds).map(kindOf);
    var add = function (x) { if (x && out.indexOf(x) < 0) out.push(x); };
    list.forEach(function (k) { [k.ext].concat(k.old).forEach(add); });
    if (list.some(function (k) { return k.zip; })) add('application/zip');
    if (list.some(function (k) { return k.json; })) { add('.json'); add('application/json'); }
    listOf(extra).join(',').split(',').forEach(function (x) { add(x.trim()); });
    return out.join(',');
  }
  /* The feedback folder next to a design. exists(name) → is there a folder with that name? */
  function statusDirName(fileName, exists) {
    var s = String(fileName), m = /\.(je|le)design\.json$/i.exec(s);
    var base = m ? s.slice(0, m.index) : s.replace(/\.json$/i, '');
    var now = base + '.jestatus', old = base + '.le';
    if (m) return m[1].toLowerCase() === 'le' ? old : now;
    return exists && exists(old) && !exists(now) ? old : now;
  }
  /* A file that had the old id keeps it when it is edited in place. */
  function idForWrite(kind, legacy) { var k = kindOf(kind); return (legacy && k.oldIds ? k.oldIds[0] : k.id) || null; }

  /* ---------- text ---------- */
  function cut(s, max) {
    if (max == null || s.length <= max) return s;
    return s.slice(0, max).replace(/[\ud800-\udbff]$/, '');   /* never half an emoji */
  }
  /* Layer text and notes: control characters and direction overrides go. Joiners, marks and isolates stay (Hindi, Arabic, emoji). */
  function text(s, max) {
    return cut(String(s == null ? '' : s).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202d\u202e\ufeff]/g, ''), max);
  }
  /* Names and labels: one line, no < >, no direction controls at all. */
  function name(s, max) {
    return cut(text(s).replace(/[<>\u202a-\u202e\u2066-\u2069]/g, '').replace(/[\t\n\u2028\u2029]+/g, ' ').trim(), max == null ? 160 : max);
  }

  /* ---------- JSON ---------- */
  /* One pass without recursion, so nesting cannot exhaust the stack. → the first problem | null */
  function walk(data, depth, nodes) {
    var stack = [], count = 1;
    var push = function (v) { var keys = Array.isArray(v) ? null : Object.keys(v); stack.push({ v: v, keys: keys, n: keys ? keys.length : v.length, i: 0, at: '' }); };
    var bad = function (message) { return { path: stack.map(function (f) { return '/' + String(f.at).slice(0, 80).replace(/~/g, '~0').replace(/\//g, '~1'); }).join(''), message: message }; };
    if (data && typeof data === 'object') push(data);
    while (stack.length) {
      var f = stack[stack.length - 1];
      if (f.i >= f.n) { stack.pop(); continue; }
      f.at = f.keys ? f.keys[f.i] : f.i;
      f.i++;
      if (f.keys && BAD_KEY.test(f.at)) return bad('Keys named __proto__, constructor or prototype are not allowed.');
      if (++count > nodes) return bad('This file has too many parts.');
      if (stack.length > depth) return bad('This file is nested too deeply.');
      var c = f.v[f.at];
      if (c && typeof c === 'object') push(c);
    }
    return null;
  }
  function parse(input, bytes) {
    var no = function (message) { return { ok: false, data: null, errors: [{ path: '', message: message }] }; };
    var s = input;
    if (typeof s !== 'string') { try { s = JSON.stringify(s); } catch (e) { s = null; } }
    if (typeof s !== 'string') return no('This file could not be read.');
    if (s.length > bytes) return no('This file is larger than ' + sizeText(bytes) + '.');
    try { return { ok: true, data: JSON.parse(s.charCodeAt(0) === 0xfeff ? s.slice(1) : s), errors: [] }; }
    catch (e2) { return no('This is not valid JSON: ' + name(e2 && e2.message, 160)); }
  }
  /* Safe JSON with no "format" of ours (project.json in a pack, shipped data). opts: bytes, depth, nodes. → { ok, data, errors }
     Takes text or an object (which is copied). Never throws. Sizes are counted in characters, as the readers always did. */
  function parseJson(input, opts) {
    opts = opts || {};
    var r = parse(input, opts.bytes || KINDS.design.bytes);
    var bad = r.ok && walk(r.data, opts.depth || 64, opts.nodes || LIMITS.nodes);
    return bad ? { ok: false, data: null, errors: [bad] } : r;
  }
  /* One of our JSON files. kinds: 'design' or ['design', 'recipe']. → { ok, kind, legacy, bare, data, errors: [{ path, message }] }
     data.format is always the new id; legacy says the file had the old one. Never throws on file content.
     opts.bare: a file without "format" is fine too (an inline brand, a bare list) and comes back unchanged, bare: true.
     opts.bytes: another size cap. */
  function readJson(input, kinds, opts) {
    opts = opts || {};
    var list = listOf(kinds).filter(function (k) { return kindOf(k).json; }), specs = list.map(kindOf);
    var out = { ok: false, kind: null, legacy: false, bare: false, data: null, errors: [] };
    var no = function (path, message) { out.errors.push({ path: path, message: message }); return out; };
    var most = function (key) { return Math.max.apply(null, specs.map(function (k) { return k[key]; })); };
    var r = parse(input, opts.bytes || most('bytes')), data = r.data;
    if (!r.ok) { out.errors = r.errors; return out; }
    if (!data || typeof data !== 'object' || (Array.isArray(data) && !opts.bare)) return no('', 'This is not a JustEdit file.');
    var format = !Array.isArray(data) && has(data, 'format') ? data.format : null;
    if (format == null || format === '') {
      if (!opts.bare) return no('/format', 'This is not a JustEdit file. It has no "format": "' + specs.map(function (k) { return k.id; }).join('" or "') + '".');
      out.bare = true;
      if (list.length === 1) out.kind = list[0];
    } else {
      var id = kindOfId(format);
      if (!id) return no('/format', 'This is not a JustEdit file.');
      out.kind = id.kind; out.legacy = id.legacy;
      if (list.indexOf(id.kind) < 0) return no('/format', 'This file holds something else (' + KINDS[id.kind].label + '), so it was not opened here.');
      if (!opts.bytes && typeof input === 'string' && input.length > KINDS[id.kind].bytes) return no('', 'This file is larger than ' + sizeText(KINDS[id.kind].bytes) + '.');
    }
    var bad = walk(data, out.kind ? KINDS[out.kind].depth : most('depth'), LIMITS.nodes);
    if (bad) return no(bad.path, bad.message);
    if (!out.bare) data.format = KINDS[out.kind].id;
    out.ok = true; out.data = data;
    return out;
  }

  /* ---------- SVG ---------- */
  var SVG_TAGS = {};
  ('svg g path rect circle ellipse line polyline polygon text tspan textpath defs lineargradient radialgradient stop clippath mask pattern symbol use ' +
    'title desc image style marker switch filter feblend fecolormatrix fecomponenttransfer fecomposite feconvolvematrix fediffuselighting ' +
    'fedisplacementmap fedistantlight fedropshadow feflood fefunca fefuncb fefuncg fefuncr fegaussianblur femerge femergenode femorphology ' +
    'feoffset fepointlight fespecularlighting fespotlight fetile feturbulence').split(' ').forEach(function (t) { SVG_TAGS[t] = 1; });
  var SAFE_DATA_IMAGE = /^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[a-z0-9+\/=\s]+$/i;

  /* Catches the plain forms only: a CSS escape such as \75rl( gets past it. The wall for those is that SVG is always drawn
     as an <img>, where nothing outside the file loads. Never put this markup into the page itself. */
  function cleanCss(css) {
    return String(css || '')
      .replace(/<\/?\s*/g, '')
      .replace(/@import\b[^;]*;?/gi, '')
      .replace(/expression\s*\([^)]*\)/gi, '')
      .replace(/javascript\s*:/gi, '')
      .replace(/url\(\s*(['"]?)([\s\S]*?)\1\s*\)/gi, function (_, q, u) {
        u = String(u || '').trim();
        if (u.charAt(0) === '#') return 'url(#' + u.slice(1).replace(/[^A-Za-z0-9_.:-]/g, '') + ')';
        return 'none';
      });
  }
  function canSvg() { return typeof DOMParser !== 'undefined' && typeof XMLSerializer !== 'undefined'; }
  /* → clean markup, or '' when it is not a safe SVG. Needs a page: in Node and workers it throws (code 'unavailable'),
     so "cannot check" is never mistaken for an answer. Ask canSvg() first. */
  function svg(markup) {
    if (!canSvg()) throw fail('unavailable', 'SVG can only be checked in a browser page. It is not available here.');
    markup = String(markup || '').slice(0, LIMITS.svg);
    if (!/<svg[\s>]/i.test(markup) || /<!(?:DOCTYPE|ENTITY)/i.test(markup)) return '';
    var doc;
    try { doc = new DOMParser().parseFromString(markup, 'image/svg+xml'); } catch (e) { return ''; }
    var top = doc && doc.documentElement;
    if (!top || String(top.localName || '').toLowerCase() !== 'svg' || doc.getElementsByTagName('parsererror').length) return '';
    var all = [top].concat([].slice.call(top.getElementsByTagName('*')));
    for (var i = all.length - 1; i >= 0; i--) {
      var n = all[i];
      var tag = String(n.localName || '').toLowerCase();
      if (!SVG_TAGS[tag] || (n.namespaceURI && n.namespaceURI !== 'http://www.w3.org/2000/svg')) {
        if (n !== top && n.parentNode) n.parentNode.removeChild(n);
        continue;
      }
      if (tag === 'style') { n.textContent = cleanCss(n.textContent); continue; }
      var attrs = [].slice.call(n.attributes || []);
      for (var a = 0; a < attrs.length; a++) {
        var an = String(attrs[a].name || '');
        var nm = an.toLowerCase();
        var val = String(attrs[a].value || '');
        if (nm.indexOf('on') === 0 || BAD_KEY.test(nm) || /^(?:xmlns:(?!xlink$)|xml:base)/.test(nm)) { n.removeAttribute(an); continue; }
        if (nm === 'style') {
          var css = cleanCss(val);
          if (css.trim()) n.setAttribute(an, css); else n.removeAttribute(an);
          continue;
        }
        if (nm === 'href' || nm === 'xlink:href' || nm.slice(-5) === ':href') {
          var u = val.trim();
          if (!(u.charAt(0) === '#' || (tag === 'image' && SAFE_DATA_IMAGE.test(u)))) n.removeAttribute(an);
          continue;
        }
        if (/javascript\s*:|data\s*:|@import|expression\s*\(/i.test(val)) { n.removeAttribute(an); continue; }
        if (/url\s*\(/i.test(val)) {
          var fixed = cleanCss(val);
          if (fixed !== val) n.setAttribute(an, fixed);
        }
      }
    }
    var out = '';
    try { out = new XMLSerializer().serializeToString(top); } catch (e2) { return ''; }
    return out.length > LIMITS.svg ? '' : out;
  }

  /* ---------- picture headers ---------- */
  function ascii(b, at, n) { return String.fromCharCode.apply(null, b.subarray(at, at + n)); }
  function jpegSize(b, dv) {
    for (var p = 2; p + 9 <= b.length;) {
      var m = b[p + 1];
      if (b[p] !== 0xff || m === 0xff) { p++; continue; }
      if (m < 2 || (m >= 0xd0 && m <= 0xd8)) { p += 2; continue; }
      if (m === 0xd9 || m === 0xda) return null;   /* picture data before any size */
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [dv.getUint16(p + 7), dv.getUint16(p + 5)];
      p += 2 + Math.max(2, dv.getUint16(p + 2));
    }
    return null;
  }
  /* Browsers grow the canvas to fit a first frame that is larger than the screen size in the header. */
  function gifSize(b, dv) {
    var w = dv.getUint16(6, true), h = dv.getUint16(8, true);
    var p = 13 + (b[10] & 0x80 ? 3 << ((b[10] & 7) + 1) : 0);
    while (b[p] === 0x21) { p += 2; while (b[p]) p += b[p] + 1; p++; }
    if (b[p] === 0x2c && p + 9 <= b.length) {
      w = Math.max(w, dv.getUint16(p + 1, true) + dv.getUint16(p + 5, true));
      h = Math.max(h, dv.getUint16(p + 3, true) + dv.getUint16(p + 7, true));
    }
    return [w, h];
  }
  function webpSize(b, dv) {
    var c = ascii(b, 12, 4);
    if (c === 'VP8X') return [1 + (dv.getUint32(24, true) & 0xffffff), 1 + (dv.getUint32(26, true) >>> 8)];
    if (c === 'VP8L' && b[20] === 0x2f) { var v = dv.getUint32(21, true); return [(v & 0x3fff) + 1, ((v >>> 14) & 0x3fff) + 1]; }
    if (c === 'VP8 ' && b[23] === 0x9d && b[24] === 1 && b[25] === 0x2a) return [dv.getUint16(26, true) & 0x3fff, dv.getUint16(28, true) & 0x3fff];
    return null;
  }
  function isAvif(b, dv) {
    if (ascii(b, 4, 4) !== 'ftyp') return false;
    for (var p = 8, end = Math.min(dv.getUint32(0), b.length, 512); p + 4 <= end; p += 4) if (/^avi[fs]$/.test(ascii(b, p, 4))) return true;
    return false;
  }
  /* AVIF: the largest size any part declares (a big photo is a grid of tiles). */
  function avifSize(b, dv) {
    var best = null, inside = { meta: 12, iprp: 8, ipco: 8 };
    (function boxes(p, end, level) {
      while (p + 8 <= end) {
        var n = dv.getUint32(p), t = ascii(b, p + 4, 4);
        if (n === 1) n = dv.getUint32(p + 8) * 4294967296 + dv.getUint32(p + 12);
        else if (n === 0) n = end - p;
        if (n < 8) return;
        if (t === 'ispe' && n >= 20) {
          var w = dv.getUint32(p + 12), h = dv.getUint32(p + 16);
          if (!best || w * h > best[0] * best[1]) best = [w, h];
        } else if (level < 3 && has(inside, t)) boxes(p + inside[t], Math.min(end, p + n), level + 1);
        p += n;
      }
    })(0, b.length, 0);
    return best;
  }
  /* What the bytes are, whatever the name says. Reads the header only, decodes nothing. → { type, width, height } | null */
  function imageInfo(data) {
    try {
      var b = u8of(data), dv = new DataView(b.buffer, b.byteOffset, b.byteLength), type = '', s = null;
      if (dv.getUint32(0) === 0x89504e47 && dv.getUint32(4) === 0x0d0a1a0a) { type = 'png'; if (ascii(b, 12, 4) === 'IHDR') s = [dv.getUint32(16), dv.getUint32(20)]; }
      else if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) { type = 'jpeg'; s = jpegSize(b, dv); }
      else if (/^GIF8[79]a/.test(ascii(b, 0, 6))) { type = 'gif'; s = gifSize(b, dv); }
      else if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') { type = 'webp'; s = webpSize(b, dv); }
      else if (isAvif(b, dv)) { type = 'avif'; s = avifSize(b, dv); }
      else if (b[0] === 0x42 && b[1] === 0x4d) {
        type = 'bmp';
        var head = dv.getUint32(14, true);
        if (head === 12) s = [dv.getUint16(18, true), dv.getUint16(20, true)];
        else if (head >= 16 && head <= 124) s = [dv.getInt32(18, true), Math.abs(dv.getInt32(22, true))];
      }
      return s && s[0] > 0 && s[1] > 0 ? { type: 'image/' + type, width: s[0], height: s[1] } : null;
    } catch (e) { return null; }   /* cut short */
  }
  /* Before decoding. type is the real one: use it, not the declared one. A photo saved under the wrong ending is common and
     harmless, so that only sets matches: false. → { ok, type, width, height, matches, message } */
  function checkImage(data, declaredType) {
    var i = imageInfo(data), want = String(declaredType || '').toLowerCase().split(';')[0].trim().replace('image/jpg', 'image/jpeg');
    if (!i) return { ok: false, type: '', width: 0, height: 0, matches: false, message: 'A photo in this file is not a picture, so it was left out.' };
    var message = i.width * i.height > LIMITS.pixels ? 'A photo in this file is too large to open safely (more than 268 million pixels).'
      : Math.max(i.width, i.height) > LIMITS.side ? 'A photo in this file is too large to open safely (more than 40,000 pixels on one side).' : '';
    return { ok: !message, type: i.type, width: i.width, height: i.height, matches: !want || want === i.type, message: message };
  }

  /* ---------- zip ---------- */
  /* Deflate grows at most 1,032 times, and a stream unpacks all of a slice before anyone can stop it. So slices
     are small: 16 MB each at the very worst, with one or two on their way when the cap is passed. */
  var SLICE = 16384;
  async function pump(data, stream, cap) {
    var at = 0, total = 0, chunks = [];
    var src = new ReadableStream({
      pull: function (c) {
        if (at < data.length) { c.enqueue(data.subarray(at, at + SLICE)); at += SLICE; } else c.close();
      }
    }, { highWaterMark: 0 });
    var reader = src.pipeThrough(stream).getReader();
    for (;;) {
      var r = await reader.read();
      if (r.done) break;
      total += r.value.length;
      if (total > cap) { reader.cancel().catch(function () {}); throw fail('bomb', ''); }
      chunks.push(r.value);
    }
    var out = new Uint8Array(total), p = 0;
    chunks.forEach(function (c) { out.set(c, p); p += c.length; });
    return out;
  }
  /* Node before 20.12 has the stream but not its raw form. */
  function nodeInflate() {
    if (typeof module === 'undefined' || !module.exports || typeof require !== 'function') return null;
    return function (data, cap) { return require('zlib').inflateRawSync(data, { maxOutputLength: Math.max(1, cap) }); };
  }
  async function inflate(data, cap, own) {
    var stream = null;
    try { stream = new DecompressionStream('deflate-raw'); } catch (e) { /* not in this browser */ }
    if (stream) return pump(data, stream, cap);
    own = own || nodeInflate();
    if (!own) throw fail('unavailable', 'This browser cannot unpack compressed files. Update the browser, then open the file again.');
    try { return u8of(await own(data, cap)); }
    catch (e2) { throw e2 && e2.code === 'ERR_BUFFER_TOO_LARGE' ? fail('bomb', '') : e2; }
  }
  /* unzip(ArrayBuffer | Uint8Array, opts) → Promise<{ [name]: Uint8Array }> (no prototype; stored entries are views, not copies).
     The whole list is checked first, then entries are unpacked one at a time and stopped the moment they pass the size they
     declared. Fails with an Error written for people and a code: not-zip, damaged, unsafe, unsupported, too-many, too-large,
     bomb, unavailable.
     opts.only(name) → false leaves an entry packed.   opts.what: the words in messages (default "design pack").
     opts.limits: { zipEntries, entryBytes, zipBytes } in place of LIMITS.
     opts.inflate(data, cap) → Uint8Array or a promise, used only where DecompressionStream is missing. It must stop by itself
     once it has made more than cap bytes. */
  async function unzip(buf, opts) {
    opts = opts || {};
    var what = opts.what || 'design pack', max = Object.assign({}, LIMITS, opts.limits);
    var damaged = function () { return fail('damaged', 'This ' + what + ' is damaged, so it was not opened.'); };
    var unsupported = function (why) { return fail('unsupported', 'This ' + what + ' ' + why + ', so it was not opened.'); };
    var bomb = function () { return fail('bomb', 'This ' + what + ' unpacks to more than it says, so it was not opened.'); };
    var b = u8of(buf), dv = new DataView(b.buffer, b.byteOffset, b.byteLength), end = -1;
    for (var i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
      if (b[i] === 0x50 && dv.getUint32(i, true) === 0x06054b50 && i + 22 + dv.getUint16(i + 20, true) <= b.length) { end = i; break; }
    }
    if (end < 0) {
      if (b.length >= 4 && dv.getUint32(0, true) === 0x04034b50) throw damaged();   /* starts like a zip: cut short */
      throw fail('not-zip', 'This is not a ' + what + '.');
    }
    var count = dv.getUint16(end + 10, true), dirSize = dv.getUint32(end + 12, true), dir = dv.getUint32(end + 16, true);
    if (count === 0xffff || dirSize === 0xffffffff || dir === 0xffffffff || (end >= 20 && dv.getUint32(end - 20, true) === 0x07064b50)) throw unsupported('uses a zip type for very large files');
    if (dv.getUint16(end + 4, true) || dv.getUint16(end + 6, true) || dv.getUint16(end + 8, true) !== count) throw unsupported('is split into several files');
    if (count > max.zipEntries) throw fail('too-many', 'This ' + what + ' has too many parts.');
    if (dir + dirSize > end) throw damaged();

    var dec = new TextDecoder(), seen = Object.create(null), list = [], total = 0, off = dir, stop = dir + dirSize;
    for (var n = 0; n < count; n++) {
      if (off + 46 > stop || dv.getUint32(off, true) !== 0x02014b50) throw damaged();
      var flags = dv.getUint16(off + 8, true), method = dv.getUint16(off + 10, true);
      var packed = dv.getUint32(off + 20, true), size = dv.getUint32(off + 24, true), local = dv.getUint32(off + 42, true);
      var nameEnd = off + 46 + dv.getUint16(off + 28, true);
      var next = nameEnd + dv.getUint16(off + 30, true) + dv.getUint16(off + 32, true);
      if (next > stop) throw damaged();
      var nm = dec.decode(b.subarray(off + 46, nameEnd));
      off = next;
      if (!nm || nm.length > max.pathChars || /(?:^|\/)\.\.(?:\/|$)|^\/|[\\:\u0000-\u001f\u007f]/.test(nm)) throw fail('unsafe', 'This ' + what + ' has an unsafe file name inside, so it was not opened.');
      if (seen[nm]) throw damaged();
      seen[nm] = true;
      if (flags & 0x2041) throw unsupported('is locked with a password');
      if (method !== 0 && method !== 8) throw unsupported('is packed in a way JustEdit cannot read');
      if (method === 0 && packed !== size) throw damaged();
      total += size;
      if (size > max.entryBytes) throw fail('too-large', 'A file inside this ' + what + ' is larger than ' + sizeText(max.entryBytes) + '.');
      if (total > max.zipBytes) throw fail('too-large', 'This ' + what + ' is larger than ' + sizeText(max.zipBytes) + '.');
      if (local + 30 > dir || dv.getUint32(local, true) !== 0x04034b50) throw damaged();
      var start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
      if (start + packed > dir) throw damaged();
      if (/\/$/.test(nm) || (opts.only && !opts.only(nm))) continue;
      list.push({ name: nm, method: method, size: size, data: b.subarray(start, start + packed) });
    }
    var out = Object.create(null);
    for (var j = 0; j < list.length; j++) {
      var e = list[j], d = e.data;
      if (e.method === 8) {
        try { d = await inflate(e.data, e.size, opts.inflate); }
        catch (err) { throw err && err.code === 'bomb' ? bomb() : err && err.code === 'unavailable' ? err : damaged(); }
        if (d.length > e.size) throw bomb();
        if (d.length !== e.size) throw damaged();
      }
      out[e.name] = d;
    }
    return out;
  }

  var api = {
    KINDS: KINDS, LIMITS: LIMITS,
    kindOfName: kindOfName, kindOfId: kindOfId, canon: canon, is: is, sniff: sniff, nameFor: nameFor, accept: accept, statusDirName: statusDirName, idForWrite: idForWrite,
    readJson: readJson, parseJson: parseJson, text: text, name: name, svg: svg, canSvg: canSvg, imageInfo: imageInfo, checkImage: checkImage, unzip: unzip
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root && root.document) { root.LE = root.LE || {}; root.LE.files = api; }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

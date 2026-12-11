/* JustEdit: live link between a design file on disk and an open studio tab.
   Two halves in one file:
   1. LE.link core (pure, no DOM): applyOps / diff / merge on open-format documents (.jedesign.json). The command-line
      tools (tools/le-cli) load the same file in Node, so the tab, the CLI, the MCP server and the local API share one
      operation vocabulary.
   2. The tab client: when the studio is opened with ?link=<id> by `justedit link` or `justedit serve --open`,
      it loads the file, follows changes over Server-Sent Events and writes the person's edits back. */
(function (root, factory) {
  'use strict';
  var core = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = core;
  if (root && root.document) {
    var LE = root.LE = root.LE || {};
    LE.link = core;
    core._client(root);
  }
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  /* ------------------------------------------------------------------ helpers */
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function canon(v) {
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    if (isObj(v)) return '{' + Object.keys(v).sort().filter(function (k) { return v[k] !== undefined; }).map(function (k) { return JSON.stringify(k) + ':' + canon(v[k]); }).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
  }
  function same(a, b) { return canon(a) === canon(b); }
  /* The file gate (le-files.js): on the page in the studio, next to this file in Node. */
  function gate() {
    if (typeof window !== 'undefined' && window.LE && window.LE.files) return window.LE.files;
    return typeof require === 'function' ? require('./le-files.js') : null;
  }
  /* The old and the new "format" id mean the same, and a file keeps the one it has. keepIds(doc, file) → doc with the ids
     of file (the design's, and an inline brand's) wherever the two differ only in that. Never changes its input. */
  function keepId(v, like) {
    if (!isObj(v) || !isObj(like) || v.format === like.format || !gate()) return v;
    var a = gate().canon(v.format);
    return a && a === gate().canon(like.format) ? Object.assign({}, v, { format: like.format }) : v;
  }
  function keepIds(doc, file) {
    var out = keepId(doc, file), brand = isObj(out) && isObj(file) ? keepId(out.brand, file.brand) : null;
    return brand && brand !== out.brand ? Object.assign({}, out, { brand: brand }) : out;
  }
  var BAD_KEYS = { __proto__: 1, constructor: 1, prototype: 1 };
  var ID_RE = /^[\w:.-]{1,48}$/;
  var PAGE_KEYS = ['id', 'name', 'width', 'height', 'background', 'collage'];
  var DOC_KEYS = ['name', 'variables', 'remix', 'notes', 'brand'];

  function OpError(code, message, path) { this.code = code; this.message = message; this.path = path || ''; }
  /* The closest word in a list (a typo of an id, an op or a field), or null: at most 1 edit for short words, 2 for longer. */
  function closest(word, list) {
    word = String(word == null ? '' : word);
    if (!word || word.length > 64) return null;
    var lw = word.toLowerCase(), best = null, bd = word.length <= 4 ? 1 : 2;
    (list || []).forEach(function (c) {
      c = String(c); if (!c || c === word || Math.abs(c.length - word.length) > bd) return;
      var lc = c.toLowerCase(), d = dist(lw, lc);
      if (d <= bd && (best == null || d < best.d)) best = { c: c, d: d };
    });
    return best ? best.c : null;
  }
  function dist(a, b) {
    var m = a.length, n = b.length, prev = [], cur = [], prev2 = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur = [i];
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
      }
      prev2 = prev; prev = cur;
    }
    return prev[n];
  }
  function didYouMean(word, list) { var c = closest(word, list); return c ? ' Did you mean "' + c + '"?' : ''; }

  /* A page reference is an index (number) or a page id (string). */
  function pageAt(doc, ref, path) {
    var pages = doc.pages || [];
    if (ref == null) return 0;
    if (typeof ref === 'number') {
      if (ref >= 0 && ref < pages.length && Math.floor(ref) === ref) return ref;
      throw new OpError('not-found', 'There is no page ' + ref + ' (the design has ' + pages.length + ' page' + (pages.length === 1 ? '' : 's') + ', counted from 0).', path);
    }
    if (typeof ref === 'string') {
      for (var i = 0; i < pages.length; i++) if (pages[i] && pages[i].id === ref) return i;
      if (/^\d+$/.test(ref) && Number(ref) < pages.length) return Number(ref);
      throw new OpError('not-found', 'There is no page with the id "' + String(ref).slice(0, 48) + '".', path);
    }
    throw new OpError('invalid', '"page" is a page id or a page number.', path);
  }
  function findLayer(doc, id) {
    var pages = doc.pages || [];
    for (var p = 0; p < pages.length; p++) {
      var ls = (pages[p] && pages[p].layers) || [];
      for (var i = 0; i < ls.length; i++) if (ls[i] && ls[i].id === id) return { page: p, index: i, layer: ls[i] };
    }
    return null;
  }
  function layerOrFail(doc, id, path) {
    if (typeof id !== 'string' || !id) throw new OpError('invalid', 'Name the layer with "id".', path + '/id');
    var f = findLayer(doc, id);
    if (!f) throw new OpError('not-found', 'There is no layer with the id "' + id.slice(0, 48) + '".' + (didYouMean(id, Object.keys(allIds(doc))) || ' Use find or show to list ids.'), path + '/id');
    return f;
  }
  function allIds(doc) {
    var ids = {};
    (doc.pages || []).forEach(function (p) { ((p && p.layers) || []).forEach(function (l) { if (l && l.id) ids[l.id] = 1; }); });
    return ids;
  }
  function freshId(doc, type) {
    var ids = allIds(doc);
    var base = String(type || 'layer').replace(/[^\w-]/g, '') || 'layer';
    for (var n = 1; n < 100000; n++) if (!ids[base + '-' + n]) return base + '-' + n;
    return base + '-' + Date.now();
  }
  function checkKeys(o, path) {
    if (Array.isArray(o)) { o.forEach(function (v, i) { checkKeys(v, path + '/' + i); }); return; }
    if (!isObj(o)) return;
    Object.keys(o).forEach(function (k) {
      if (BAD_KEYS[k]) throw new OpError('invalid', 'The key "' + k + '" is not allowed.', path + '/' + k);
      checkKeys(o[k], path + '/' + k);
    });
  }
  function setProps(target, set, path, protect) {
    if (!isObj(set)) throw new OpError('invalid', '"set" is an object of the fields to change; null removes a field.', path);
    Object.keys(set).forEach(function (k) {
      if (protect && protect.indexOf(k) >= 0) throw new OpError('invalid', 'The field "' + k + '" cannot be changed with this operation.', path + '/' + k);
      if (set[k] === null) delete target[k];
      else target[k] = clone(set[k]);
    });
  }

  var NOTE_KEYS = ['id', 'text', 'layer', 'page', 'x', 'y', 'status', 'by', 'at', 'reply'];
  function cleanNote(n, path) {
    if (!isObj(n)) throw new OpError('invalid', 'A note is an object { id, text, layer?, status }.', path);
    var o = {};
    Object.keys(n).forEach(function (k) { if (NOTE_KEYS.indexOf(k) < 0) throw new OpError('invalid', 'Notes have no field "' + String(k).slice(0, 32) + '".', path + '/' + k); });
    if (typeof n.id !== 'string' || !ID_RE.test(n.id)) throw new OpError('invalid', 'A note id uses letters, digits, "-", "_", "." or ":".', path + '/id');
    o.id = n.id;
    ['text', 'reply'].forEach(function (k) {
      if (n[k] == null) return;
      var s = String(n[k]);
      if (/<\s*\/?\s*[a-z!]/i.test(s) || /(javascript|vbscript)\s*:/i.test(s)) throw new OpError('invalid', 'Notes are plain text: no HTML and no script URLs.', path + '/' + k);
      o[k] = s.replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').slice(0, 2000);
    });
    if (!o.text) throw new OpError('invalid', 'A note needs "text".', path + '/text');
    if (n.layer != null) { if (typeof n.layer !== 'string' || !ID_RE.test(n.layer)) throw new OpError('invalid', 'note.layer is a layer id.', path + '/layer'); o.layer = n.layer; }
    if (n.page != null) { if (!(typeof n.page === 'number' || (typeof n.page === 'string' && ID_RE.test(n.page)))) throw new OpError('invalid', 'note.page is a page id or number.', path + '/page'); o.page = n.page; }
    ['x', 'y'].forEach(function (k) { if (n[k] != null) { if (typeof n[k] !== 'number' || !isFinite(n[k])) throw new OpError('invalid', 'note.' + k + ' is a number.', path + '/' + k); o[k] = Math.round(n[k] * 100) / 100; } });
    o.status = n.status === 'done' ? 'done' : 'open';
    if (n.by != null) o.by = n.by === 'agent' ? 'agent' : 'person';
    if (n.at != null) o.at = String(n.at).replace(/[^\dTZ:.+-]/g, '').slice(0, 40);
    return o;
  }
  function cleanNotes(list, path) {
    if (list == null) return null;
    if (!Array.isArray(list)) throw new OpError('invalid', '"notes" is a list.', path);
    if (list.length > 200) throw new OpError('too-large', 'A design keeps up to 200 notes.', path);
    var seen = {};
    return list.map(function (n, i) {
      var c = cleanNote(n, path + '/' + i);
      if (seen[c.id]) throw new OpError('invalid', 'The note id "' + c.id + '" is used twice.', path + '/' + i + '/id');
      seen[c.id] = 1;
      return c;
    });
  }

  /* ------------------------------------------------------------------ applyOps
     The operation vocabulary of agent mode (LEAgent.apply), applied to an open-format document. Ids are unique in
     the whole file, so a layer is found on any page; "page" (an index from 0 or a page id) narrows it. Operations
     that need the browser (make) are expanded by the caller before they reach here. */
  function pageOf(doc, op, path, ctx) { return op.page == null || op.page === 'current' || op.page === '' ? Math.min(ctx.active, doc.pages.length - 1) : pageAt(doc, op.page, path + '/page'); }
  function layerIn(doc, id, op, path, ctx) {
    var f = layerOrFail(doc, id, path);
    if (op.page != null && op.page !== 'current' && f.page !== pageAt(doc, op.page, path + '/page')) throw new OpError('not-found', 'The layer "' + id + '" is on page ' + f.page + ', not on page ' + op.page + '.', path);
    return f;
  }
  function idList(op, path) {
    var ids = Array.isArray(op.ids) ? op.ids : (op.id != null ? [op.id] : null);
    if (!ids || !ids.length) throw new OpError('invalid', 'Name the layer with "id" (or several with "ids").', path + '/id');
    return ids;
  }
  function pos(at, list, path) {
    /* "at": "back" | "front" | index | { above: id } | { below: id } */
    if (at == null || at === 'front') return list.length;
    if (at === 'back') return 0;
    if (typeof at === 'number') return Math.max(0, Math.min(list.length, Math.round(at)));
    if (isObj(at) && (at.above || at.below)) {
      var ref = at.above || at.below, j = -1;
      for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === ref) j = i;
      if (j < 0) throw new OpError('not-found', 'No layer "' + String(ref).slice(0, 48) + '" on that page to place next to.', path);
      return at.above ? j + 1 : j;
    }
    throw new OpError('invalid', '"at" is "front", "back", an index, or { "above": id } / { "below": id }.', path);
  }
  function placeOf(op) {
    if (op.at != null) return op.at;
    if (op.index != null) return op.index;
    if (op.before != null) return { below: op.before };
    if (op.after != null) return { above: op.after };
    if (op.to != null && op.to !== 'forward' && op.to !== 'backward') return op.to;
    return null;
  }
  function box(l) { return { x: Number(l.x) || 0, y: Number(l.y) || 0, w: Number(l.w) || 0, h: Number(l.h) || 0 }; }
  function numeric(l, path) { ['x', 'y', 'w', 'h'].forEach(function (k) { if (typeof l[k] !== 'number') throw new OpError('invalid', 'This operation needs numeric x, y, w and h on "' + l.id + '" (read the design again after it was normalised).', path); }); }
  function r2(v) { return Math.round(v * 100) / 100; }
  /* shape.generate: the Shape studio's generator (le-shapes.js, shapes from equations) as an svg layer. One of: "mix" (a
     ready poster from catalog shapegen), "preset" (a starting point), or "family" with "p" (its controls), "seed" and
     "palette"; "random": a number shuffles the controls inside their ranges, the same number giving the same shape. */
  function shapeGenLayer(S, op, path, E) {
    if (!S || !S.svg) throw E('unsupported', 'The shape generator is not loaded here.', path + '/op');
    var svg, name, list = function (a) { return a.slice(0, 12).map(function (x) { return x.id; }).join(', '); };
    var near = function (a, v) { var k = String(v).toLowerCase(); return a.filter(function (x) { return x.id.indexOf(k) >= 0 || k.indexOf(x.id) >= 0; })[0]; };
    if (op.mix != null) {
      var m = S.mixes.filter(function (x) { return x.id === op.mix; })[0];
      if (!m) { var nm = near(S.mixes, op.mix); throw E('invalid', 'No shape poster "' + String(op.mix).slice(0, 40) + '".' + (nm ? ' Did you mean "' + nm.id + '"?' : '') + ' Mixes: ' + list(S.mixes) + ' (catalog shapegen).', path + '/mix'); }
      svg = S.compose(m.mix || m); name = m.name;   /* a catalog entry holds its poster in .mix: passing the entry drew one default shape */
    } else {
      var spec;
      if (op.preset != null) {
        var pr = S.presets.filter(function (x) { return x.id === op.preset; })[0];
        if (!pr) { var np = near(S.presets, op.preset); throw E('invalid', 'No shape preset "' + String(op.preset).slice(0, 40) + '".' + (np ? ' Did you mean "' + np.id + '"?' : '') + ' catalog shapegen lists them.', path + '/preset'); }
        spec = S.presetSpec(pr); name = pr.name;
      } else if (op.family != null) {
        if (!S.byId[op.family]) { var nf = near(S.families, op.family); throw E('invalid', 'No shape family "' + String(op.family).slice(0, 40) + '".' + (nf ? ' Did you mean "' + nf.id + '"?' : '') + ' Families: ' + S.families.map(function (x) { return x.id; }).join(', ') + '.', path + '/family'); }
        spec = S.spec(op.family, { p: op.p, seed: typeof op.seed === 'number' ? op.seed : undefined, style: op.style }); name = S.byId[op.family].name;
      } else throw E('invalid', 'shape.generate needs "mix" (a ready poster), "preset", or "family" (with "p", "seed", "palette"). catalog shapegen lists them.', path + '/family');
      if (op.palette != null) {
        var pal = S.palettes.filter(function (x) { return x.id === op.palette; })[0];
        if (!pal) throw E('invalid', 'No palette "' + String(op.palette).slice(0, 40) + '". Palettes: ' + S.palettes.map(function (x) { return x.id; }).join(', ') + '.', path + '/palette');
        spec = S.clean(Object.assign({}, spec, { style: Object.assign({}, spec.style, { palette: pal.id }) }));
      }
      if (typeof op.random === 'number') spec = S.random(spec, S.rng(Math.abs(Math.round(op.random)) || 1));
      svg = S.svg(spec);
    }
    if (svg.length > 200000) throw E('too-large', 'That shape draws over 200 KB of SVG; choose fewer repeats or another family.', path);
    var vb = /viewBox="([\d.\-]+) ([\d.\-]+) ([\d.]+) ([\d.]+)"/.exec(svg), ar = vb ? +vb[3] / +vb[4] : 1;
    var w = typeof op.w === 'number' ? op.w : null, h = typeof op.h === 'number' ? op.h : null;
    var layer = { type: 'svg', svg: svg, name: op.name || name };
    if (op.id != null) layer.id = op.id;
    if (w == null && h == null && op.mix != null) { layer.x = 0; layer.y = 0; layer.w = '100%'; layer.h = '100%'; }
    else { layer.w = w != null ? w : h != null ? Math.round(h * ar) : '60%'; if (h != null) layer.h = h; else if (w != null) layer.h = Math.round(w / ar); layer.x = op.x != null ? op.x : 'center'; layer.y = op.y != null ? op.y : 'center'; }
    if (layer.h == null) layer.aspect = ar;
    return layer;
  }
  /* catalog shapegen: the generator's ready posters (mixes), presets, families with their controls, palettes. */
  function shapeGenCatalog(S, q) {
    var k = String(q || '').toLowerCase(), hit = function (s) { return !k || s.toLowerCase().indexOf(k) >= 0; };
    return {
      mixes: S.mixes.filter(function (m) { return hit(m.id + ' ' + m.name + ' ' + (m.tags || '')); }).map(function (m) { var cm = S.cleanMix(m); return { id: m.id, name: m.name, size: cm.w + 'x' + cm.h, use: { op: 'shape.generate', mix: m.id } }; }),
      presets: S.presets.filter(function (p) { return hit(p.id + ' ' + p.name + ' ' + p.family + ' ' + [].concat(p.tags || []).join(' ')); }).map(function (p) { return { id: p.id, name: p.name, family: p.family, use: { op: 'shape.generate', preset: p.id } }; }),
      families: S.families.filter(function (f) { return hit(f.id + ' ' + f.name + ' ' + f.group); }).map(function (f) { return { id: f.id, name: f.name, group: f.group, params: (f.params || []).map(function (x) { return x.options ? { id: x.id, options: x.options.map(function (o) { return o[0]; }), def: x.def } : { id: x.id, min: x.min, max: x.max, def: x.def }; }) }; }),
      palettes: S.palettes.map(function (p) { return { id: p.id, name: p.name, bg: p.bg, colors: p.colors }; })
    };
  }
  function shapesLib() {
    var G = typeof window !== 'undefined' ? window : null;
    if (G && G.LE && G.LE.shapes) return G.LE.shapes;
    try { if (typeof module === 'object' && module && module.exports && typeof require === 'function' && typeof __dirname === 'string') { var P = require('path'); require(P.join(__dirname, 'le-shapes-cool.js')); return require(P.join(__dirname, 'le-shapes.js')).LE.shapes; } } catch (e) { /* not in Node */ }
    return null;
  }
  function qrLayer(op, path, E) {
    var text = op.text != null ? op.text : op.url;
    if (typeof text !== 'string' || !text.trim()) throw E('invalid', '"qr.add" needs "text": what the code holds (a link, plain text, a phone number), e.g. "https://example.com".', path + '/text');
    if (text.length > 1200) throw E('too-large', 'A QR code holds up to 1200 characters here; use a shorter link.', path + '/text');
    if (op.ec != null && ['L', 'M', 'Q', 'H'].indexOf(op.ec) < 0) throw E('invalid', '"ec" (error correction) is L, M, Q or H; H when a picture sits in the middle.', path + '/ec');
    var size = op.size != null ? op.size : op.w != null ? op.w : 300;
    if (typeof size !== 'number' || size < 48 || size > 4000) throw E('invalid', '"size" is the side in page units, 48 to 4000 (a code under about 200 is hard to scan when printed small).', path + '/size');
    var qr = { text: text };
    ['fg', 'bg', 'ec', 'shape', 'eye', 'quiet', 'radius'].forEach(function (k) { if (op[k] != null) qr[k] = op[k]; });
    var layer = { type: 'svg', qr: qr, x: op.x != null ? op.x : 'center', y: op.y != null ? op.y : 'center', w: size, h: size };
    if (op.id != null) layer.id = op.id;
    if (op.name != null) layer.name = op.name;
    return layer;
  }
  /* sizes for page.sizes: preset ids or names (catalog sizes), "WxH", or { w, h, name } / { width, height, name }. */
  function sizeList(v, path) {
    var list = Array.isArray(v) ? v : v != null ? [v] : [];
    if (!list.length) throw new OpError('invalid', '"sizes" lists the sizes to copy the page to: preset ids from catalog sizes ("story-reel", "youtube-thumbnail"), "1200x628", or { "w": 1200, "h": 628, "name": "Link preview" }.', path);
    if (list.length > 40) throw new OpError('too-large', 'At most 40 sizes at a time.', path);
    var G = typeof window !== 'undefined' ? window : null, table = (G && G.LEStudio && G.LEStudio.SIZES) || [];
    var slug = function (s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); };
    return list.map(function (z, i) {
      var w, h, name = null;
      if (isObj(z)) { w = z.w != null ? z.w : z.width; h = z.h != null ? z.h : z.height; name = typeof z.name === 'string' ? z.name.slice(0, 60) : null; }
      else if (typeof z === 'string') {
        var m = /^\s*(\d{2,5})\s*[x×]\s*(\d{2,5})\s*$/i.exec(z);
        if (m) { w = +m[1]; h = +m[2]; }
        else {
          var k = slug(z), hit = table.filter(function (s) { return s.id === z || slug(s.name) === k || s.id === k; })[0];
          if (!hit) {
            var near = table.filter(function (s) { return slug(s.name).indexOf(k) >= 0 || k.indexOf(s.id) >= 0; })[0];
            throw new OpError('invalid', 'No size "' + String(z).slice(0, 40) + '".' + (near ? ' Did you mean "' + slug(near.name) + '"?' : '') + (table.length ? ' Sizes: catalog sizes.' : ' Give "WxH" here (preset names need the studio engine).'), path + '/' + i);
          }
          w = hit.w; h = hit.h; name = hit.name;
        }
      }
      if (typeof w !== 'number' || typeof h !== 'number' || w < 16 || h < 16 || w > 20000 || h > 20000) throw new OpError('invalid', 'A size is 16 to 20000 pixels a side: "1080x1920", a preset id, or { "w", "h" }.', path + '/' + i);
      return { w: Math.round(w), h: Math.round(h), name: name };
    });
  }
  /* After a resize: a layer that touched page edges stays on them (a bottom band stays at the bottom, a full-width strip
     stays full width). o: the layer before (page w0 × h0); l: after (page W × H). Text keeps its width. */
  function pinEdges(o, l, w0, h0, W, H) {
    if (typeof o.x !== 'number' || typeof o.y !== 'number' || typeof o.w !== 'number' || typeof o.h !== 'number' || typeof l.w !== 'number' || typeof l.h !== 'number') return;
    var ex = w0 * 0.01, ey = h0 * 0.01, L = o.x <= ex, R = o.x + o.w >= w0 - ex, T = o.y <= ey, B = o.y + o.h >= h0 - ey, wide = l.type !== 'text' && l.type !== 'icon';
    if (L && R && wide) { l.x = 0; l.w = W; } else if (L && !R) l.x = Math.round(o.x / w0 * W * 100) / 100; else if (R && !L) l.x = Math.round((W - l.w - (w0 - o.x - o.w) / w0 * W) * 100) / 100;
    if (T && B && wide) { l.y = 0; l.h = H; } else if (T && !B) l.y = Math.round(o.y / h0 * H * 100) / 100; else if (B && !T) l.y = Math.round((H - l.h - (h0 - o.y - o.h) / h0 * H) * 100) / 100;
  }
  /* The studio's Resize rules on an open-format page (numbers only; "center", "50%" and similar already adapt). */
  function adaptPage(src, W, H) {
    var pg = clone(src), w0 = pg.width || 1080, h0 = pg.height || 1080, s = Math.min(W / w0, H / h0);
    var num = function (v) { return typeof v === 'number'; };
    var groups = [];
    (pg.layers || []).forEach(function (l, li) {
      if (l.type === 'group') { groups.push(l); return; }
      var o0 = src.layers[li];
      var full = num(l.x) && num(l.y) && num(l.w) && num(l.h) && l.x <= w0 * 0.02 && l.y <= h0 * 0.02 && l.x + l.w >= w0 * 0.98 && l.y + l.h >= h0 * 0.98;
      if (full && (l.type === 'image' || l.type === 'shape')) {   /* covers the page: cover the new one */
        l.x = 0; l.y = 0; l.w = W; l.h = H;
        if (l.type === 'image') { delete l.crop; if (!l.fit) l.fit = 'cover'; }
        return;
      }
      /* text on a page that gets wider for its height re-flows (the studio's textReflow in le-studio.js) */
      var sxr = W / w0, syr = H / h0, rf = l.type === 'text' && sxr > syr * 1.05, s0 = s;
      if (rf) s = Math.min(Math.sqrt(sxr * syr), syr * 1.3, sxr);
      if (num(l.x) && num(l.w)) { var cx = (l.x + l.w / 2) / w0 * W; l.w = r2(l.w * (rf ? sxr : s)); l.x = r2(cx - l.w / 2); }
      else if (num(l.x)) l.x = r2(l.x / w0 * W);
      if (num(l.y) && num(l.h)) { var cy = (l.y + l.h / 2) / h0 * H; l.h = r2(l.h * s); l.y = r2(cy - l.h / 2); }
      else if (num(l.y)) l.y = r2(l.y / h0 * H);
      if (l.type === 'text') { if (num(l.size)) l.size = r2(l.size * s); if (num(l.letterSpacing)) l.letterSpacing = r2(l.letterSpacing * s); if (isObj(l.stroke) && num(l.stroke.width)) l.stroke.width = r2(l.stroke.width * s); }
      if (num(l.radius)) l.radius = r2(l.radius * s);
      if (isObj(l.shadow)) ['blur', 'x', 'y'].forEach(function (k) { if (num(l.shadow[k])) l.shadow[k] = r2(l.shadow[k] * s); });
      if (l.type === 'path' && Array.isArray(l.points)) l.points.forEach(function (pt) { var X = pt[0] / w0 * W, Y = pt[1] / h0 * H; pt[0] = r2(X); pt[1] = r2(Y); });
      else pinEdges(o0, l, w0, h0, W, H);
      s = s0;
    });
    groups.forEach(function (g) {
      var kids = pg.layers.filter(function (l) { return l.groupId === g.id && l.type !== 'group' && num(l.x) && num(l.y) && num(l.w) && num(l.h); });
      if (!kids.length) return;
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      kids.forEach(function (k) { x0 = Math.min(x0, k.x); y0 = Math.min(y0, k.y); x1 = Math.max(x1, k.x + k.w); y1 = Math.max(y1, k.y + k.h); });
      g.x = r2(x0); g.y = r2(y0); g.w = r2(x1 - x0); g.h = r2(y1 - y0);
    });
    pg.width = Math.round(W); pg.height = Math.round(H);
    return pg;
  }

  var OPS = {
    'shape.generate': function (doc, op, path, ctx) {
      var l = shapeGenLayer(shapesLib(), op, path, function (c, m, p) { return new OpError(c, m, p); });
      if (l.aspect) { var pg = doc.pages[pageOf(doc, op, path, ctx)], wv = typeof l.w === 'string' ? parseFloat(l.w) / 100 * (pg.width || 1080) : l.w; l.w = Math.round(wv); l.h = Math.round(wv / l.aspect); delete l.aspect; }
      return OPS.add(doc, { op: 'add', layer: l, page: op.page, at: op.at }, path, ctx);
    },
    /* A QR code (docs/QR.md): an svg layer drawn from its settings. */
    'qr.add': function (doc, op, path, ctx) {
      var l = qrLayer(op, path, function (c, m, p) { return new OpError(c, m, p); });
      return OPS.add(doc, { op: 'add', layer: l, page: op.page, at: op.at }, path, ctx);
    },
    add: function (doc, op, path, ctx) {
      var list = Array.isArray(op.layers) ? op.layers : (isObj(op.layer) ? [op.layer] : null);
      if (!list && typeof op.type === 'string') { var one = clone(op); ['op', 'page', 'at', 'index', 'before', 'after'].forEach(function (k) { delete one[k]; }); list = [one]; }
      if (!list || !list.length) throw new OpError('invalid', '"add" needs "layer": { "id", "type", … } (or "layers": [ … ]).', path + '/layer');
      if (list.length > 600) throw new OpError('too-large', 'Add at most 600 layers in one operation.', path + '/layers');
      var p = pageOf(doc, op, path, ctx);
      var page = doc.pages[p];
      page.layers = page.layers || [];
      var at = pos(placeOf(op), page.layers, path + '/at');
      var made = list.map(function (src, i) {
        var lp = op.layers ? path + '/layers/' + i : path + '/layer';
        if (!isObj(src)) throw new OpError('invalid', 'A layer is an object with a "type".', lp);
        var l = clone(src);
        if (typeof l.type !== 'string') throw new OpError('invalid', 'The new layer needs a "type" (text, image, shape, icon, svg, path, group).', lp + '/type');
        if (l.id == null) l.id = freshId(doc, l.type);
        if (typeof l.id !== 'string' || !ID_RE.test(l.id)) throw new OpError('invalid', 'Layer ids use 1–48 letters, digits, "-", "_", "." or ":".', lp + '/id');
        if (findLayer(doc, l.id)) throw new OpError('invalid', 'The id "' + l.id + '" is already used. Use {"op":"update","id":"' + l.id + '","set":{…}} to change it, or choose a new id.', lp + '/id');
        page.layers.splice(at + i, 0, l);
        return l.id;
      });
      return { added: made, page: p };
    },
    update: function (doc, op, path, ctx) {   /* a text box whose height fitted its text (opts.measure) fits the new text too */
      var set = op.set != null ? op.set : (op.patch != null ? op.patch : op.props);
      if (set == null) { set = clone(op); ['op', 'id', 'ids', 'page'].forEach(function (k) { delete set[k]; }); }
      var ids = idList(op, path), auto = [];
      ids.forEach(function (id, i) {
        var f = layerIn(doc, id, op, Array.isArray(op.ids) ? path + '/ids/' + i : path, ctx);
        if (isObj(set) && own(set, 'id') && set.id !== id) {
          if (ids.length > 1) throw new OpError('invalid', 'Rename one layer at a time.', path + '/set/id');
          if (typeof set.id !== 'string' || !ID_RE.test(set.id)) throw new OpError('invalid', 'Layer ids use 1–48 letters, digits, "-", "_", "." or ":".', path + '/set/id');
          if (findLayer(doc, set.id)) throw new OpError('invalid', 'The id "' + set.id + '" is already used.', path + '/set/id');
        }
        var refit = autoHeight(f.layer, set, ctx);
        setProps(f.layer, set, path + '/set');
        if (refit) { delete f.layer.h; auto.push(f.layer.id || id); }
        if (!f.layer.id) f.layer.id = id;
      });
      return auto.length ? { updated: ids.length, autoHeight: auto } : { updated: ids.length };
    },
    remove: function (doc, op, path, ctx) {
      var ids = idList(op, path);
      ids.forEach(function (id, i) {
        var f = layerIn(doc, id, op, Array.isArray(op.ids) ? path + '/ids/' + i : path, ctx);
        var page = doc.pages[f.page];
        var drop = {}; drop[id] = 1;
        var grew = true;
        while (grew) { grew = false; page.layers.forEach(function (l) { if (l.groupId && drop[l.groupId] && !drop[l.id]) { drop[l.id] = 1; grew = true; } }); }
        page.layers = page.layers.filter(function (l) { return !drop[l.id]; });
      });
      return { removed: ids };
    },
    reorder: function (doc, op, path, ctx) {
      var f = layerIn(doc, op.id, op, path, ctx);
      var target = op.toPage != null ? pageAt(doc, op.toPage, path + '/toPage') : f.page;
      doc.pages[f.page].layers.splice(f.index, 1);
      var list = doc.pages[target].layers = doc.pages[target].layers || [];
      var to = op.to != null ? op.to : op.position;
      var at;
      if (to === 'forward') at = Math.min(list.length, f.index + 1);
      else if (to === 'backward') at = Math.max(0, f.index - 1);
      else {
        var where = placeOf(op);
        if (where == null && target === f.page) { list.splice(f.index, 0, f.layer); throw new OpError('invalid', '"to" is front, back, forward, backward, an index, or { "above": id } / { "below": id }.', path + '/to'); }
        try { at = pos(where, list, path + '/to'); } catch (e) { doc.pages[f.page].layers.splice(f.index, 0, f.layer); throw e; }
      }
      list.splice(at, 0, f.layer);
      return { id: f.layer.id, page: target, index: at };
    },
    group: function (doc, op, path, ctx) {
      var ids = idList(op, path);
      if (ids.length < 2) throw new OpError('invalid', 'Group at least two layers.', path + '/ids');
      var hits = ids.map(function (id, i) { return layerIn(doc, id, op, path + '/ids/' + i, ctx); });
      var p = hits[0].page;
      if (hits.some(function (h) { return h.page !== p; })) throw new OpError('invalid', 'All layers in a group must be on the same page.', path + '/ids');
      hits.forEach(function (h) { numeric(h.layer, path); });
      var gid = op.groupId || op.as || freshId(doc, 'group');
      if (!ID_RE.test(gid) || findLayer(doc, gid)) throw new OpError('invalid', 'The group id "' + gid + '" is used or not valid.', path + '/groupId');
      var b = hits.map(function (h) { return box(h.layer); });
      var x0 = Math.min.apply(null, b.map(function (q) { return q.x; })), y0 = Math.min.apply(null, b.map(function (q) { return q.y; }));
      var x1 = Math.max.apply(null, b.map(function (q) { return q.x + q.w; })), y1 = Math.max.apply(null, b.map(function (q) { return q.y + q.h; }));
      var page = doc.pages[p];
      var first = Math.min.apply(null, hits.map(function (h) { return page.layers.indexOf(h.layer); }));
      page.layers.splice(first, 0, { id: gid, name: String(op.name || 'Group').slice(0, 120), type: 'group', x: r2(x0), y: r2(y0), w: r2(x1 - x0), h: r2(y1 - y0) });
      hits.forEach(function (h) { h.layer.groupId = gid; });
      return { group: gid };
    },
    ungroup: function (doc, op, path, ctx) {
      var f = layerIn(doc, op.id, op, path, ctx);
      if (f.layer.type !== 'group') throw new OpError('invalid', '"' + f.layer.id + '" is not a group.', path + '/id');
      var page = doc.pages[f.page];
      page.layers.forEach(function (l) { if (l.groupId === f.layer.id) { if (f.layer.groupId) l.groupId = f.layer.groupId; else delete l.groupId; } });
      page.layers.splice(page.layers.indexOf(f.layer), 1);
      return {};
    },
    align: function (doc, op, path, ctx) {
      var ids = idList(op, path);
      var hits = ids.map(function (id, i) { return layerIn(doc, id, op, path + '/ids/' + i, ctx); });
      var edge = op.edge || op.to;
      if (['left', 'center', 'right', 'top', 'middle', 'bottom'].indexOf(edge) < 0) throw new OpError('invalid', '"edge" is left, center, right, top, middle or bottom.', path + '/edge');
      hits.forEach(function (h) { numeric(h.layer, path); });
      var page = doc.pages[hits[0].page];
      var rel = op.relativeTo || op.within || (hits.length < 2 ? 'page' : 'selection');
      var bs = hits.map(function (h) { return box(h.layer); });
      var B = rel === 'page' ? { x: 0, y: 0, w: page.width || 1080, h: page.height || 1080 } : (function () {
        var x0 = Math.min.apply(null, bs.map(function (q) { return q.x; })), y0 = Math.min.apply(null, bs.map(function (q) { return q.y; }));
        return { x: x0, y: y0, w: Math.max.apply(null, bs.map(function (q) { return q.x + q.w; })) - x0, h: Math.max.apply(null, bs.map(function (q) { return q.y + q.h; })) - y0 };
      })();
      hits.forEach(function (h, i) {
        var b = bs[i], l = h.layer;
        if (edge === 'left') l.x = r2(B.x); else if (edge === 'center') l.x = r2(B.x + (B.w - b.w) / 2); else if (edge === 'right') l.x = r2(B.x + B.w - b.w);
        else if (edge === 'top') l.y = r2(B.y); else if (edge === 'middle') l.y = r2(B.y + (B.h - b.h) / 2); else l.y = r2(B.y + B.h - b.h);
      });
      return {};
    },
    distribute: function (doc, op, path, ctx) {
      var ids = idList(op, path);
      if (ids.length < 3) throw new OpError('invalid', 'Distribute needs at least three layers.', path + '/ids');
      var v = op.axis === 'v' || op.axis === 'vertical' || op.axis === 'y';
      var items = ids.map(function (id, i) { var h = layerIn(doc, id, op, path + '/ids/' + i, ctx); numeric(h.layer, path); return h.layer; })
        .sort(function (a, b) { return v ? a.y - b.y : a.x - b.x; });
      var first = items[0], last = items[items.length - 1];
      var span = v ? last.y + last.h - first.y : last.x + last.w - first.x;
      var size = items.reduce(function (s, l) { return s + (v ? l.h : l.w); }, 0);
      var gap = (span - size) / (items.length - 1);
      var at = v ? first.y : first.x;
      items.forEach(function (l) { if (v) l.y = r2(at); else l.x = r2(at); at += (v ? l.h : l.w) + gap; });
      return {};
    },
    select: function () { return { ignored: 'selection has no meaning without a screen' }; },
    'page.select': function (doc, op, path, ctx) { ctx.active = pageAt(doc, op.page, path + '/page'); return { page: ctx.active }; },
    'page.add': function (doc, op, path, ctx) {
      if (doc.pages.length >= 50) throw new OpError('too-large', 'A design can have up to 50 pages.', path);
      var cur = doc.pages[Math.min(ctx.active, doc.pages.length - 1)] || {};
      var pg;
      if (op.duplicate != null) {
        pg = clone(doc.pages[pageAt(doc, op.duplicate, path + '/duplicate')]);
        delete pg.id;
        var taken = allIds(doc);
        (pg.layers || []).forEach(function (l) { var base = l.id, n = 2; while (taken[base + '-' + n]) n++; var nid = (base + '-' + n).slice(0, 48); taken[nid] = 1; (pg.layers || []).forEach(function (m) { if (m.groupId === l.id) m.groupId = nid; }); l.id = nid; });
      } else if (isObj(op.page)) pg = clone(op.page);
      else {
        pg = { width: op.width || cur.width || 1080, height: op.height || cur.height || 1080, background: op.background != null ? clone(op.background) : (typeof cur.background === 'string' ? cur.background : '#ffffff'), layers: clone(op.layers || []) };
      }
      var pid = op.id != null ? op.id : pg.id;
      if (pid != null) {
        if (typeof pid !== 'string' || !ID_RE.test(pid)) throw new OpError('invalid', 'Page ids use letters, digits, "-", "_", "." or ":".', path + '/id');
        if (doc.pages.some(function (p) { return p.id === pid; })) throw new OpError('invalid', 'The page id "' + pid + '" is already used.', path + '/id');
        pg = Object.assign({ id: pid }, pg); pg.id = pid;
      }
      var ids = allIds(doc);
      (pg.layers || []).forEach(function (l, i) { if (l && l.id && ids[l.id]) throw new OpError('invalid', 'The id "' + l.id + '" is already used.', path + '/layers/' + i + '/id'); });
      var where = op.at != null ? op.at : op.index;
      var at = where == null ? Math.min(doc.pages.length, ctx.active + 1) : Math.max(0, Math.min(doc.pages.length, Math.floor(Number(where) || 0)));
      doc.pages.splice(at, 0, pg);
      ctx.active = at;
      return { page: at };
    },
    'page.update': function (doc, op, path, ctx) {
      var p = pageOf(doc, op, path, ctx);
      var set = op.set != null ? op.set : op.props;
      if (isObj(set)) Object.keys(set).forEach(function (k) { if (PAGE_KEYS.indexOf(k) < 0) throw new OpError('invalid', 'Pages have no field "' + String(k).slice(0, 32) + '" (use ' + PAGE_KEYS.join(', ') + ').', path + '/set/' + k); });
      if (isObj(set) && own(set, 'id') && set.id !== null && set.id !== doc.pages[p].id && doc.pages.some(function (q) { return q.id === set.id; })) throw new OpError('invalid', 'The page id "' + set.id + '" is already used.', path + '/set/id');
      setProps(doc.pages[p], set, path + '/set');
      return { page: p };
    },
    'page.remove': function (doc, op, path, ctx) {
      if (doc.pages.length < 2) throw new OpError('invalid', 'A design needs at least one page.', path);
      var p = pageOf(doc, op, path, ctx);
      doc.pages.splice(p, 1);
      ctx.active = Math.min(ctx.active > p ? ctx.active - 1 : ctx.active, doc.pages.length - 1);
      return { page: p };
    },
    'page.move': function (doc, op, path, ctx) {
      var p = pageOf(doc, op, path, ctx);
      var to = op.index != null ? op.index : op.to;
      if (typeof to !== 'number') throw new OpError('invalid', '"page.move" needs "index".', path + '/index');
      var pg = doc.pages.splice(p, 1)[0];
      var at = Math.max(0, Math.min(doc.pages.length, Math.floor(to)));
      doc.pages.splice(at, 0, pg);
      return { page: at };
    },
    'page.resize': function (doc, op, path, ctx) {
      var p = pageOf(doc, op, path, ctx);
      var page = doc.pages[p];
      ['width', 'height'].forEach(function (k) { if (typeof op[k] !== 'number' || op[k] < 16 || op[k] > 20000) throw new OpError('invalid', k + ' must be a number of pixels from 16 to 20000.', path + '/' + k); });
      var W0 = page.width || 1080, H0 = page.height || 1080;
      var sx = op.width / W0, sy = op.height / H0, k = (Math.abs(sx) + Math.abs(sy)) / 2;
      var unscaled = 0;
      if (op.scaleContent !== false) {
        /* Expert effects: lengths in document pixels (unit: 'px' parameters, mask blurs) follow the content, as the studio's
           resize does. Which parameters those are is the effect registry's knowledge, so it has to be loaded (LE.fxBoot.load()). */
        var G = typeof window !== 'undefined' ? window : null, rescale = G && G.LE && G.LE.fx && typeof G.LE.fx.rescale === 'function' ? G.LE.fx.rescale : null;
        (page.layers || []).forEach(function (l) {
          if ((Array.isArray(l.fx) && l.fx.length) || l.layerMask) { if (rescale) rescale(l, k); else unscaled++; }
          ['x', 'w'].forEach(function (q) { if (typeof l[q] === 'number') l[q] = r2(l[q] * sx); });
          ['y', 'h'].forEach(function (q) { if (typeof l[q] === 'number') l[q] = r2(l[q] * sy); });
          if (l.type === 'text' && typeof l.size === 'number') l.size = Math.max(1, r2(l.size * k));
          if (l.type === 'path' && Array.isArray(l.points)) { l.points.forEach(function (pt) { pt[0] = r2(pt[0] * sx); pt[1] = r2(pt[1] * sy); }); if (typeof l.width === 'number') l.width = r2(l.width * k); }
        });
      }
      page.width = Math.round(op.width); page.height = Math.round(op.height);
      return unscaled ? { page: p, unscaled: unscaled, note: 'Effect lengths on ' + unscaled + ' layer' + (unscaled > 1 ? 's were' : ' was') + ' not rescaled: the effect registry is not loaded here.' } : { page: p };
    },
    /* Copy to more sizes: one adapted copy of a page per size, after it (the studio's Resize rules: one scale for the
       content, centres kept in proportion, a photo that covers the page reframed to cover the new one). */
    'page.sizes': function (doc, op, path, ctx) {
      var p = pageOf(doc, op, path, ctx), src = doc.pages[p];
      var sizes = sizeList(op.sizes, path + '/sizes');
      if (doc.pages.length + sizes.length > 50) throw new OpError('too-large', 'A design can have up to 50 pages; there is room for ' + (50 - doc.pages.length) + ' more.', path + '/sizes');
      var taken = allIds(doc), made = [];
      sizes.forEach(function (z, i) {
        var pg = adaptPage(src, z.w, z.h);
        delete pg.id;
        pg.name = z.name ? z.name + ' · ' + z.w + ' × ' + z.h : z.w + ' × ' + z.h;
        var map = {};
        (pg.layers || []).forEach(function (l) { if (!l.id) return; var n = 2; while (taken[l.id + '-' + n]) n++; var nid = (l.id + '-' + n).slice(0, 48); taken[nid] = 1; map[l.id] = nid; });
        (pg.layers || []).forEach(function (l) { if (map[l.id]) l.id = map[l.id]; if (l.groupId && map[l.groupId]) l.groupId = map[l.groupId]; });
        doc.pages.splice(p + 1 + i, 0, pg);
        made.push({ page: p + 1 + i, width: z.w, height: z.h, name: z.name || null, ids: map });
      });
      ctx.active = p + 1;
      return { page: p + 1, pages: made, note: 'Layer ids on the new pages end in -2, -3 …; "ids" maps each original id to its copy.' };
    },
    'page.background': function (doc, op, path, ctx) {
      var p = pageOf(doc, op, path, ctx);
      var bg = op.background != null ? op.background : op.color;
      if (bg == null) throw new OpError('invalid', 'Give "background": a colour like "#14213D", or a gradient / pattern / image object.', path + '/background');
      doc.pages[p].background = clone(bg);
      return { page: p };
    },
    replace: function (doc, op, path, ctx) {
      var d = op.design != null ? op.design : op.document;
      if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { throw new OpError('invalid', '"design" is not valid JSON.', path + '/design'); } }
      if (!isObj(d)) throw new OpError('invalid', '"replace" needs "design": an open-format document { "format": "justedit-design", "version": 1, "pages": [ … ] }.', path + '/design');
      if (op.page != null) {
        var p = pageAt(doc, op.page, path + '/page');
        var pg = Array.isArray(d.pages) ? d.pages[0] : d;
        if (!isObj(pg)) throw new OpError('invalid', 'Replacing one page needs a design with one page (or a page object).', path + '/design');
        var others = allIds({ pages: doc.pages.filter(function (x, i) { return i !== p; }) });
        (pg.layers || []).forEach(function (l, i) { if (l && others[l.id]) throw new OpError('invalid', 'The id "' + l.id + '" is used on another page.', path + '/design/pages/0/layers/' + i + '/id'); });
        var keep = doc.pages[p].id;
        doc.pages[p] = clone(pg);
        if (keep && doc.pages[p].id == null) doc.pages[p].id = keep;
        return { page: p };
      }
      /* New content, same file: it keeps its "format" id. */
      var had = { format: doc.format || gate().KINDS.design.id, brand: doc.brand };
      if (!d.format) d = Object.assign({ format: had.format }, d, { format: had.format });
      d = keepIds(d, had);
      Object.keys(doc).forEach(function (k) { delete doc[k]; });
      Object.keys(d).forEach(function (k) { doc[k] = clone(d[k]); });
      if (doc.version == null) doc.version = 1;
      if (!Array.isArray(doc.pages)) doc.pages = [];
      ctx.active = 0;
      return {};
    },
    rename: function (doc, op, path) {
      var n = String(op.name == null ? '' : op.name).replace(/[<>]/g, '').trim().slice(0, 160);
      if (!n) throw new OpError('invalid', '"name" is the design name (plain text).', path + '/name');
      doc.name = n;
      return {};
    },
    'text.replace': function (doc, op, path, ctx) {
      if (typeof op.find !== 'string' || !op.find) throw new OpError('invalid', '"find" is the text to look for.', path + '/find');
      if (typeof op.replace !== 'string') throw new OpError('invalid', '"replace" is the new text (it can be "").', path + '/replace');
      var pages = op.page === 'all' ? doc.pages.map(function (x, i) { return i; }) : [pageOf(doc, op, path, ctx)];
      var only = op.ids ? (Array.isArray(op.ids) ? op.ids : [op.ids]) : null;
      var rx = new RegExp(op.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), op.matchCase ? 'g' : 'gi');
      var hit = [];
      pages.forEach(function (p) {
        (doc.pages[p].layers || []).forEach(function (l) {
          if (l.type !== 'text' || (only && only.indexOf(l.id) < 0 && only.indexOf(l.name) < 0)) return;
          var t = String(l.text || '');
          var n = t.replace(rx, function () { return op.replace; });
          if (n !== t) { l.text = n; hit.push(l.id); }
        });
      });
      if (!hit.length) throw new OpError('invalid', 'No text contains "' + op.find.slice(0, 60) + '".', path + '/find');
      return { replaced: hit.length, ids: hit };
    },
    'image.fill': function (doc, op, path, ctx) {
      var f = layerIn(doc, op.id, op, path, ctx);
      if (f.layer.type !== 'image') throw new OpError('invalid', '"' + f.layer.id + '" is a ' + f.layer.type + ' layer; image.fill needs an image layer or photo slot.', path + '/id');
      if (typeof op.src !== 'string' || !op.src) throw new OpError('invalid', '"src" is a data:image/… URI, an https:// URL, or a path relative to the design file.', path + '/src');
      f.layer.src = op.src;
      delete f.layer.crop;
      if (op.fit) f.layer.fit = op.fit;
      return { id: f.layer.id };
    },
    recipe: function (doc, op, path, ctx) {
      var f = layerIn(doc, op.id, op, path, ctx);
      if (f.layer.type !== 'image') throw new OpError('invalid', 'Recipes apply to image layers.', path + '/id');
      if (op.recipe === null) { delete f.layer.recipe; return {}; }
      if (typeof op.recipe !== 'string') throw new OpError('invalid', '"recipe" is a recipe id (see catalog recipes).', path + '/recipe');
      f.layer.recipe = op.strength != null ? { id: op.recipe, strength: op.strength } : op.recipe;
      return { id: f.layer.id };
    },
    collage: function (doc, op, path, ctx) {
      var p = pageOf(doc, op, path, ctx);
      var page = doc.pages[p];
      var meta = {};
      ['layout', 'template', 'count', 'spacing', 'margin', 'radius', 'border', 'aspect'].forEach(function (k) { if (op[k] != null) meta[k] = clone(op[k]); });
      if (!meta.layout && !meta.template && !meta.count) throw new OpError('invalid', '"collage" needs "layout" (e.g. "r-2.3"), "template" or "count".', path);
      page.collage = meta;
      page.layers = (page.layers || []).filter(function (l) { return !(meta.template && l.type === 'image' && l.slot); }).map(function (l) {
        if (l.type === 'image' && l.slot) { delete l.x; delete l.y; delete l.w; delete l.h; delete l.crop; }
        return l;
      });
      return { page: p };
    },
    'doc.update': function (doc, op, path) {
      var set = op.set != null ? op.set : op.props;
      if (isObj(set)) Object.keys(set).forEach(function (k) { if (DOC_KEYS.indexOf(k) < 0) throw new OpError('invalid', 'The document has no field "' + String(k).slice(0, 32) + '" here (use ' + DOC_KEYS.join(', ') + ').', path + '/set/' + k); });
      if (isObj(set) && own(set, 'notes') && set.notes !== null) set = Object.assign({}, set, { notes: cleanNotes(set.notes, path + '/set/notes') });
      setProps(doc, set, path + '/set');
      return {};
    },
    'note.add': function (doc, op, path) {
      var n = Object.assign({ status: 'open', by: 'agent' }, isObj(op.note) ? op.note : { text: op.text, layer: op.layer, page: op.page });
      Object.keys(n).forEach(function (k) { if (n[k] === undefined) delete n[k]; });
      doc.notes = doc.notes || [];
      if (n.id == null) { var k = 1; while (doc.notes.some(function (x) { return x.id === 'note-' + k; })) k++; n.id = 'note-' + k; }
      if (doc.notes.some(function (x) { return x.id === n.id; })) throw new OpError('invalid', 'The note id "' + n.id + '" is already used.', path + '/note/id');
      if (doc.notes.length >= 200) throw new OpError('too-large', 'A design keeps up to 200 notes.', path);
      doc.notes.push(cleanNote(n, path + '/note'));
      return { note: n.id };
    },
    'note.resolve': function (doc, op, path) {
      var list = doc.notes || [];
      var n = list.filter(function (x) { return x.id === op.id; })[0];
      if (!n) throw new OpError('not-found', 'There is no note "' + String(op.id).slice(0, 48) + '".', path + '/id');
      n.status = op.status === 'open' ? 'open' : 'done';
      if (op.reply != null) n.reply = cleanNote({ id: n.id, text: 'x', reply: op.reply }, path).reply;
      return { note: n.id };
    }
  };
  /* Expert effects: LE.fx.ops on the open-format page, so the command line, MCP and the live link take the operations
     agent mode takes. The renderer must be loaded by the caller first (LE.fxBoot.load()); "layer" is a layer id. */
  ['fx.add', 'fx.update', 'fx.remove', 'fx.reorder', 'mask.set', 'transform.set', 'adjust.add'].forEach(function (name) {
    OPS[name] = function (doc, op, path, ctx) {
      var W = typeof window !== 'undefined' ? window : null, fx = W && W.LE && W.LE.fx && W.LE.fx.ops;
      if (!fx) throw new OpError('unsupported', 'Expert effects need the app page (they are not loaded here).', path + '/op');
      var key = name === 'adjust.add' ? 'above' : 'layer', o = clone(op), p;
      delete o.page;
      if (o[key] != null) p = layerIn(doc, String(o[key]), op, path + '/' + key, ctx).page;
      else if (name === 'adjust.add') p = pageOf(doc, op, path, ctx);
      else throw new OpError('invalid', '"' + name + '" needs "layer": a layer id.', path + '/layer');
      var r = fx.apply(doc.pages[p], o);
      if (!r.ok) throw new OpError('invalid', r.errors[0].message, path + (r.errors[0].path || ''));
      doc.pages[p] = r.doc;
      return { id: r.id, page: p };
    };
  });
  /* Charts (docs/CHARTS.md): LE.charts.ops on the open-format page. In a design file a chart is one group layer with its
     data ({ "type": "group", "chart": { … } }); these operations change that data and drop the drawn layers, and whoever
     reads the file next (build, render, check, the studio) draws them again with the real fonts. */
  ['chart.add', 'chart.update', 'chart.data'].forEach(function (name) {
    OPS[name] = function (doc, op, path, ctx) {
      var W = typeof window !== 'undefined' ? window : null, ch = W && W.LE && W.LE.charts;
      if (!ch) throw new OpError('unsupported', 'Charts need the app page (the chart maker is not loaded here).', path + '/op');
      var o = clone(op), p = name !== 'chart.add' && op.layer != null ? layerIn(doc, String(op.layer), op, path + '/layer', ctx).page : pageOf(doc, op, path, ctx);
      delete o.page;
      var r = ch.ops.apply(doc.pages[p], o, { defer: true });
      if (!r.ok) throw new OpError('invalid', r.errors[0].message, path + (r.errors[0].path || ''));
      doc.pages[p] = r.doc;
      return { id: r.id, page: p, summary: r.summary };
    };
  });
  /* Poster helpers (docs/AGENT-GUIDE.md "Posters"): text.fx, layer.echo, text.behind, art.add, badge.add, features.add,
     layout.stack, layout.safe and poster.make on the open-format document. The builders are agent mode's own
     (LE.posterKit, from le-agent.js), so a file gets the same layers the studio does. */
  function posterKit(path) {
    var G = typeof window !== 'undefined' ? window : null, K = G && G.LE && G.LE.posterKit;
    if (!K) throw new OpError('unsupported', 'Poster operations need the app page (agent mode is not loaded here). Run them with the justedit command or in the studio.', path + '/op');
    return K;
  }
  function viaKit(fn) {
    try { return fn(); } catch (e) {
      if (e instanceof OpError) throw e;
      if (e && typeof e.code === 'string' && typeof e.message === 'string') throw new OpError(e.code, e.message, e.path || '');
      throw e;
    }
  }
  /* A layer's box in page units: "center" / "50%" positions resolved; a text box without "h" gets its estimated height;
     a group spans its members. */
  function ibox(page, l) { var b = pbox(page, l), G = typeof window !== 'undefined' ? window : null, T = G && G.LE && G.LE.textFx; if (l.type !== 'text' || !T || !T.inkPad || (l.tfx && l.tfx.contain)) return b; var e = T.inkPad(l); return { x: b.x - e.l, y: b.y - e.t, w: b.w + e.l + e.r, h: b.h + e.t + e.b }; }
  function pbox(page, l) {
    if (l.type === 'group') {
      var kids = (page.layers || []).filter(function (m) { return m.groupId === l.id; });
      if (kids.length) {
        var bs = kids.map(function (m) { return pbox(page, m); });
        var x0 = Math.min.apply(null, bs.map(function (q) { return q.x; })), y0 = Math.min.apply(null, bs.map(function (q) { return q.y; }));
        return { x: x0, y: y0, w: Math.max.apply(null, bs.map(function (q) { return q.x + q.w; })) - x0, h: Math.max.apply(null, bs.map(function (q) { return q.y + q.h; })) - y0 };
      }
    }
    var W0 = page.width || 1080, H0 = page.height || 1080, w = Number(l.w) || 0, h = typeof l.h === 'number' ? l.h : 0;
    if (!h && l.type === 'text') h = (Number(l.size) || 48) * (Number(l.lineHeight) || 1.2) * String(l.text || '').split('\n').length;
    function at(v, total, size) {
      if (typeof v === 'number') return v;
      if (v == null || v === 'left' || v === 'top') return 0;
      if (v === 'center' || v === 'middle') return (total - size) / 2;
      if (v === 'right' || v === 'bottom') return total - size;
      var m = /^(-?\d+(?:\.\d+)?)%$/.exec(String(v));
      return m ? total * Number(m[1]) / 100 : 0;
    }
    return { x: at(l.x, W0, w), y: at(l.y, H0, h), w: w, h: h };
  }
  function shiftTree(page, l, dx, dy) {
    var b = pbox(page, l);
    if (l.type === 'group') (page.layers || []).forEach(function (m) { if (m.groupId === l.id) shiftTree(page, m, dx, dy); });
    l.x = r2(b.x + dx); l.y = r2(b.y + dy);
  }
  function fitGroups(page) {
    (page.layers || []).forEach(function (g) { if (g.type === 'group') { var b = pbox(page, g); g.x = r2(b.x); g.y = r2(b.y); g.w = r2(b.w); g.h = r2(b.h); } });
  }
  function addGrouped(doc, op, path, ctx, g) {
    var p = pageOf(doc, op, path, ctx), page = doc.pages[p];
    if (findLayer(doc, g.id)) throw new OpError('invalid', 'The id "' + g.id + '" is already used. Choose another "id".', path + '/id');
    var r = OPS.add(doc, { op: 'add', page: p, layers: g.layers }, path, ctx);
    var first = Math.min.apply(null, r.added.map(function (id) { return page.layers.indexOf(findLayer(doc, id).layer); }));
    page.layers.splice(first, 0, { id: g.id, name: String(g.name).slice(0, 120), type: 'group', x: 0, y: 0, w: 1, h: 1 });
    r.added.forEach(function (id) { findLayer(doc, id).layer.groupId = g.id; });
    fitGroups(page);
    return { added: r.added, group: g.id, page: p };
  }
  function overlap(a, b) { return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h; }
  Object.assign(OPS, {
    'text.fx': function (doc, op, path, ctx) {
      var K = posterKit(path), ids = idList(op, path);
      viaKit(function () { K.textFxCheck(op, path); });
      ids.forEach(function (id, i) {
        var f = layerIn(doc, id, op, Array.isArray(op.ids) ? path + '/ids/' + i : path, ctx);
        if (f.layer.type !== 'text') throw new OpError('invalid', '"' + f.layer.id + '" is a ' + f.layer.type + ' layer; text.fx needs a text layer.', path + '/id');
        setProps(f.layer, viaKit(function () { return K.textFxSet(f.layer, f.layer, op, path); }), path);
      });
      return { updated: ids.length };
    },
    'layer.echo': function (doc, op, path, ctx) {
      var K = posterKit(path), f = layerIn(doc, op.id || op.layer, op, path, ctx), page = doc.pages[f.page], b = pbox(page, f.layer);
      var src = Object.assign({}, f.layer, b), list = viaKit(function () { return K.echoLayers(src, f.layer, page, op, path); });
      var r = OPS.add(doc, { op: 'add', page: f.page, layers: list, at: { below: f.layer.id } }, path, ctx);
      return { added: r.added, echo: f.layer.id, page: f.page };
    },
    'text.behind': function (doc, op, path, ctx) {
      var refs = op.text != null ? (Array.isArray(op.text) ? op.text : [op.text]) : op.ids || (op.id ? [op.id] : null);
      if (!refs || !refs.length) throw new OpError('invalid', 'Give "text": the headline id (or a list of ids) to put behind the subject.', path + '/text');
      var hits = refs.map(function (id, i) {
        var h = layerIn(doc, id, op, path + '/text' + (refs.length > 1 ? '/' + i : ''), ctx);
        if (h.layer.type !== 'text') throw new OpError('invalid', '"' + h.layer.id + '" is not a text layer.', path + '/text');
        return h;
      });
      var p = hits[0].page, page = doc.pages[p], top = hits.reduce(function (a, h) { return h.index > a.index ? h : a; }, hits[0]), ph = null;
      if (op.photo != null) {
        ph = layerIn(doc, op.photo, op, path + '/photo', ctx);
        if (ph.layer.type !== 'image') throw new OpError('invalid', '"' + ph.layer.id + '" is not a photo layer.', path + '/photo');
      } else {
        for (var j = Math.min.apply(null, hits.map(function (h) { return h.index; })) - 1; j >= 0 && !ph; j--) {
          var l = page.layers[j];
          if (l.type === 'image' && hits.some(function (h) { return overlap(pbox(page, l), pbox(page, h.layer)); })) ph = { page: p, index: j, layer: l };
        }
        if (!ph) throw new OpError('invalid', 'No photo under "' + hits[0].layer.id + '". Put the photo below the text (reorder) or pass "photo": its id.', path + '/photo');
      }
      if (ph.index > top.index) throw new OpError('invalid', 'The photo "' + ph.layer.id + '" is above the text. Move the text above it first: { "op": "reorder", "id": "' + top.layer.id + '", "to": { "above": "' + ph.layer.id + '" } }.', path + '/photo');
      if (!ph.layer.src) throw new OpError('invalid', 'The photo slot "' + ph.layer.id + '" is empty. Fill it first (image.fill).', path + '/photo');
      if (typeof op.mask !== 'string' || !/^data:image\//.test(op.mask)) throw new OpError('invalid', 'In a file, text.behind needs "mask": a data:image/… URI of a black-and-white subject mask (white = subject). The automatic cut-out runs in the studio (agent mode, window.LEAgent) and in the justedit command line and MCP, which make the mask themselves.', path + '/mask');
      var c = clone(ph.layer);
      delete c.slot; delete c.cutout; delete c.groupId; delete c.link;
      c.id = op.as || (findLayer(doc, ph.layer.id + '-front') ? freshId(doc, ph.layer.id + '-front') : ph.layer.id + '-front');
      c.name = 'Subject (in front of the text)';
      c.cutout = { src: op.mask };
      OPS.add(doc, { op: 'add', page: p, layer: c, at: { above: top.layer.id } }, path, ctx);
      return { added: [c.id], copy: c.id, photo: ph.layer.id, cutout: 'mask', page: p };
    },
    'image.cutout': function (doc, op, path, ctx) {
      if (op.id == null) throw new OpError('invalid', 'Give "id": the photo layer to cut out.', path + '/id');
      var h = layerIn(doc, op.id, op, path + '/id', ctx);
      if (h.layer.type !== 'image') throw new OpError('invalid', '"' + h.layer.id + '" is not a photo layer.', path + '/id');
      if (!h.layer.src) throw new OpError('invalid', 'The photo slot "' + h.layer.id + '" is empty. Fill it first (image.fill).', path + '/id');
      if (typeof op.mask !== 'string' || !/^data:image\//.test(op.mask)) throw new OpError('invalid', 'In a file, image.cutout needs "mask": a data:image/… URI of a black-and-white subject mask (white = subject). The automatic background remover runs in the studio (agent mode, window.LEAgent) and in the justedit command line and MCP, which make the mask themselves.', path + '/mask');
      h.layer.cutout = { src: op.mask };
      return { updated: [h.layer.id], cutout: 'mask', page: h.page };
    },
    'art.add': function (doc, op, path, ctx) {
      var K = posterKit(path), p = pageOf(doc, op, path, ctx), a = viaKit(function () { return K.artLayer(op, doc.pages[p], path); });
      return OPS.add(doc, { op: 'add', page: p, layer: a.layer, at: op.at != null ? op.at : (a.full ? 'back' : undefined) }, path, ctx);
    },
    'badge.add': function (doc, op, path, ctx) {
      var K = posterKit(path), p = pageOf(doc, op, path, ctx);
      return addGrouped(doc, op, path, ctx, viaKit(function () { return K.badgeLayers(op, doc.pages[p], path); }));
    },
    'features.add': function (doc, op, path, ctx) {
      var K = posterKit(path), p = pageOf(doc, op, path, ctx);
      return addGrouped(doc, op, path, ctx, viaKit(function () { return K.featureLayers(op, doc.pages[p], path); }));
    },
    'layout.stack': function (doc, op, path, ctx) {
      var K = posterKit(path), ids = idList(op, path), hits = ids.map(function (id, i) { return layerIn(doc, id, op, path + '/ids/' + i, ctx); }), p = hits[0].page, page = doc.pages[p];
      if (hits.some(function (h) { return h.page !== p; })) throw new OpError('invalid', 'All layers must be on the same page.', path + '/ids');
      var side = op.align || op.side || 'left';
      if (['left', 'right', 'center'].indexOf(side) < 0) throw new OpError('invalid', '"align" is left, right or center.', path + '/align');
      var num = function (v, total, size, k) { return viaKit(function () { return K.resolveNum(v, total, size, path + '/' + k); }); };
      if (op.gap != null && !isFinite(Number(op.gap))) throw new OpError('invalid', '"gap" is a number of page units (negative overlaps).', path + '/gap');
      var margin = op.margin != null ? num(op.margin, page.width, 0, 'margin') : r2(page.width * 0.07);
      var gap = op.gap != null ? Number(op.gap) : r2(page.width * 0.012);
      var boxes = hits.map(function (h) { return ibox(page, h.layer); });
      var total = boxes.reduce(function (s, b) { return s + b.h; }, 0) + gap * (hits.length - 1);
      var y = op.y == null || op.y === 'top' ? margin : op.y === 'bottom' ? page.height - margin - total : op.y === 'center' || op.y === 'middle' ? (page.height - total) / 2 : num(op.y, page.height, total, 'y');
      var right = op.right != null ? num(op.right, page.width, 0, 'right') : page.width - margin, left = op.left != null ? num(op.left, page.width, 0, 'left') : margin;
      hits.forEach(function (h, i) {
        var bx = boxes[i], nx = side === 'left' ? left : side === 'right' ? right - bx.w : left + (right - left - bx.w) / 2;
        shiftTree(page, h.layer, nx - bx.x, y - bx.y);
        y += bx.h + gap;
        if (h.layer.type === 'text' && op.textAlign !== false) h.layer.align = side;
      });
      fitGroups(page);
      return { stacked: ids.length, bottom: r2(y - gap), page: p };
    },
    'layout.safe': function (doc, op, path, ctx) {
      var K = posterKit(path), p = pageOf(doc, op, path, ctx), page = doc.pages[p];
      var m = op.margin != null ? viaKit(function () { return K.resolveNum(op.margin, page.width, 0, path + '/margin'); }) : r2(page.width * 0.05);
      var list = op.ids || op.id ? idList(op, path).map(function (id, i) { return layerIn(doc, id, op, path + '/ids/' + i, ctx).layer; }) : (page.layers || []).filter(function (l) { return !l.groupId && !l.locked; });
      var moved = [];
      list.forEach(function (l) {
        var b = ibox(page, l);
        if (b.w > page.width - 2 * m || b.h > page.height - 2 * m) return;
        var dx = b.x < m ? m - b.x : b.x + b.w > page.width - m ? page.width - m - b.x - b.w : 0;
        var dy = b.y < m ? m - b.y : b.y + b.h > page.height - m ? page.height - m - b.y - b.h : 0;
        if (dx || dy) { shiftTree(page, l, dx, dy); moved.push(l.id); }
      });
      fitGroups(page);
      return { moved: moved, margin: m, page: p };
    },
    'poster.make': function (doc, op, path, ctx) {
      var K = posterKit(path), R = viaKit(function () { return K.posterOps(op, path); });
      if (op.expand) return { recipe: R.recipe, ops: R.ops };
      var p = pageOf(doc, op, path, ctx);
      ctx.active = p;
      doc.pages[p].layers = [];
      R.ops.forEach(function (o, i) {
        var name = ALIASES[o.op] || o.op;
        OPS[name](doc, Object.assign({ page: p }, o), path + '/recipe/' + i, ctx);
      });
      return { recipe: R.recipe, page: p, layers: doc.pages[p].layers.map(function (l) { return l.id; }) };
    }
  });
  /* Precise manual cut-out (assets/js/le-cutout-kit.js): image.crop and the mask operations that need no photo pixels;
     cutout.color / cutout.points answer why they need the app. */
  function cutKit() {
    try { if (typeof module === 'object' && module && module.exports && typeof require === 'function' && typeof __dirname === 'string') return require(require('path').join(__dirname, 'le-cutout-kit.js')); } catch (e) { /* not in Node */ }
    return typeof window !== 'undefined' && window.LE && window.LE.cutoutKit ? window.LE.cutoutKit : null;
  }
  ['image.crop', 'cutout.shape', 'cutout.brush', 'cutout.points', 'cutout.color', 'cutout.refine', 'cutout.clean'].forEach(function (name) {
    OPS[name] = function (doc, op, path, ctx) {
      var K = cutKit();
      if (!K) throw new OpError('unsupported', '"' + name + '" needs the cut-out tools (le-cutout-kit.js): use agent mode (window.LEAgent) or the command line.', path + '/op');
      if (op.id == null && op.layer == null) throw new OpError('invalid', 'Give "id": the photo layer.', path + '/id');
      var f = layerIn(doc, String(op.id != null ? op.id : op.layer), op, path + '/id', ctx), r = K.fileOp(name, f.layer, pbox(doc.pages[f.page], f.layer), op, path, function (code, m, p) { return new OpError(code, m, p); });
      r.page = f.page;
      return r;
    };
  });
  /* Operations that need the open app (a model, a decoder, the picture's pixels): named here so a file-only caller gets a reason. */
  ['fx.call', 'map.generate', 'raw.open', 'hdr.merge', 'raw.settings', 'raw.autoTone', 'cutout.keep', 'cutout.choose'].forEach(function (name) {
    OPS[name] = function (doc, op, path) { throw new OpError('unsupported', '"' + name + '" works on a design that is open in the app: use agent mode (window.LEAgent) in the studio.', path + '/op'); };
  });
  var ALIASES = { 'add-layer': 'add', set: 'update', patch: 'update', delete: 'remove', move: 'reorder', order: 'reorder', background: 'page.background',
    'replace-text': 'text.replace', fill: 'image.fill', 'add-page': 'page.add', 'update-page': 'page.update', 'remove-page': 'page.remove', 'resolve-note': 'note.resolve' };

  /* applyOps(doc, ops, { partial }) → { ok, doc, results: [{ index, op, ok, id?, page?, code?, message?, path? }], errors, applied }
     Atomic by default: any failure leaves the input untouched and ok false. Every operation is still checked, so one
     answer lists every failing operation (later failures may follow from an earlier one: "after" names it). With
     partial: true the operations that work are kept and the failures are listed. The input document is never mutated. */
  /* A text layer's "h" that was fitted to its text (it equals the measured height, within 4 %) is fitted again when the text,
     the width or the type changes and the batch does not set "h": the reader measures it anew. opts.measure(layer) → the
     text's height in px, from the page (Node has none: the height is kept, and check reports an overflow). */
  var REFIT = ['text', 'w', 'size', 'font', 'weight', 'lineHeight', 'letterSpacing', 'uppercase', 'italic'];
  function autoHeight(l, set, ctx) {
    if (!ctx.measure || !isObj(l) || l.type !== 'text' || !isObj(set) || own(set, 'h') || typeof l.h !== 'number') return false;
    if (l.fit === 'shrink' || set.fit === 'shrink' || l.curve) return false;
    if (!REFIT.some(function (k) { return own(set, k); })) return false;
    var m = null;
    try { m = ctx.measure(l); } catch (e) { m = null; }
    return typeof m === 'number' && m > 0 && Math.abs(m - l.h) <= Math.max(2, l.h * 0.04);
  }
  function applyOps(doc, ops, opts) {
    opts = opts || {};
    if (isObj(ops) && Array.isArray(ops.ops)) ops = ops.ops;
    if (isObj(ops) && typeof ops.op === 'string') ops = [ops];
    var out = { ok: true, doc: null, results: [], errors: [], applied: 0 };
    if (!Array.isArray(ops)) { out.ok = false; out.errors.push({ index: -1, code: 'invalid', message: 'Operations are a JSON list: [ { "op": "add", … }, … ].', path: '' }); return out; }
    if (ops.length > 2000) { out.ok = false; out.errors.push({ index: -1, code: 'too-large', message: 'Up to 2000 operations per batch.', path: '' }); return out; }
    if (!isObj(doc)) doc = { pages: [] };
    var work = clone(doc);
    if (!Array.isArray(work.pages)) work.pages = [];
    var ctx = { active: Math.max(0, Number(opts.page) || 0), measure: typeof opts.measure === 'function' ? opts.measure : null };
    var firstBad = -1;
    ops.forEach(function (op, i) {
      if (out.errors.length >= 25) return;
      var path = '/ops/' + i;
      var name = isObj(op) && typeof op.op === 'string' ? (ALIASES[op.op] || op.op) : null;
      /* A copy to fall back to: every operation in partial mode, and in an atomic batch only once one has failed. */
      var before = opts.partial || firstBad >= 0 ? JSON.stringify(work) : null;
      try {
        if (!name) throw new OpError('invalid', 'Each operation is an object with "op".', path);
        if (name === 'image.detect' || name === 'cutout.preview' || name === 'cutout.subjects' || name === 'cutout.inspect' || name === 'cutout.compare') throw new OpError('unsupported', '"' + name + '" is a studio query (it runs on-device models and reads pixels): call it through LEAgent.command in the studio. It does not change a file, so it is not an operation here.', path + '/op');
        if (!own(OPS, name)) throw new OpError('invalid', 'Unknown operation "' + String(op.op).slice(0, 32) + '".' + (didYouMean(op.op, Object.keys(OPS).concat(Object.keys(ALIASES))) || ' Use one of: ' + Object.keys(OPS).join(', ') + '.'), path + '/op');
        checkKeys(op, path);
        var r = OPS[name](work, op, path, ctx) || {};
        r.index = i; r.op = name; r.ok = true;
        out.results.push(r);
        out.applied++;
      } catch (e) {
        var err = e instanceof OpError ? e : new OpError('invalid', String((e && e.message) || e), path);
        var rec = { index: i, op: name || null, ok: false, code: err.code, message: err.message, path: err.path };
        if (!opts.partial && firstBad >= 0) rec.after = firstBad;
        out.results.push(rec);
        out.errors.push(rec);
        if (before) work = JSON.parse(before);
        else {
          /* The first failure of an atomic batch: rebuild from the operations that worked, then keep checking the rest. */
          work = clone(doc); if (!Array.isArray(work.pages)) work.pages = [];
          ctx.active = Math.max(0, Number(opts.page) || 0);
          out.results.forEach(function (x) { if (x.ok) { try { OPS[x.op](work, ops[x.index], '/ops/' + x.index, ctx); } catch (e2) { /* it worked the first time */ } } });
        }
        if (firstBad < 0) firstBad = i;
      }
    });
    if (out.errors.length && !opts.partial) out.results.forEach(function (r) { if (r.ok) { r.ok = false; r.code = 'not-applied'; r.message = 'Not applied: the batch is all or nothing and another operation failed.'; } });
    /* checked: the document with only the operations that worked, so a caller can still check those (field values,
       sizes) and report everything in one answer. Never written. */
    if (out.errors.length && !opts.partial) { out.ok = false; out.doc = null; out.checked = work; out.applied = 0; return out; }
    out.ok = !out.errors.length;
    out.doc = work;
    return out;
  }

  /* ------------------------------------------------------------------ diff */
  function pageKey(p, i) { return p && p.id ? 'id:' + p.id : '#' + i; }
  function layerSet(a, b) {
    var set = {};
    Object.keys(b).forEach(function (k) { if (k !== 'id' && !same(a[k], b[k])) set[k] = clone(b[k]); });
    Object.keys(a).forEach(function (k) { if (k !== 'id' && !own(b, k)) set[k] = null; });
    return set;
  }
  /* diff(a, b) → the operations that turn document a into b, addressed by page and layer id. */
  function diff(a, b) {
    var ops = [];
    a = a || { pages: [] }; b = keepIds(b || { pages: [] }, a);
    var dset = {};
    DOC_KEYS.forEach(function (k) { if (!same(a[k], b[k])) dset[k] = b[k] === undefined ? null : clone(b[k]); });
    if (Object.keys(dset).length) ops.push({ op: 'doc.update', set: dset });
    var ap = a.pages || [], bp = b.pages || [];
    var bKeys = bp.map(pageKey), aKeys = ap.map(pageKey);
    /* Without page ids, pages are matched by position. */
    var cur = ap.map(function (p, i) { return { key: aKeys[i], page: p }; });
    for (var i = cur.length - 1; i >= 0; i--) {
      if (bKeys.indexOf(cur[i].key) < 0) { ops.push({ op: 'page.remove', page: cur[i].page.id || i }); cur.splice(i, 1); }
    }
    /* After removals, indexes of later pages shift; emit page refs by id when there is one. */
    bp.forEach(function (pb, j) {
      var k = bKeys[j];
      var at = -1;
      for (var x = 0; x < cur.length; x++) if (cur[x].key === k) at = x;
      if (at < 0) {
        ops.push({ op: 'page.add', index: j, page: clone(pb) });
        cur.splice(j, 0, { key: k, page: clone(pb), fresh: true });
        return;
      }
      if (at !== j) { ops.push({ op: 'page.move', page: cur[at].page.id || at, index: j }); var mv = cur.splice(at, 1)[0]; cur.splice(j, 0, mv); }
    });
    cur.forEach(function (c, j) {
      if (c.fresh) return;
      var pa = c.page, pb = bp[j];
      var ref = pb.id || j;
      var pset = {};
      PAGE_KEYS.forEach(function (k) { if (k !== 'id' && !same(pa[k], pb[k])) pset[k] = pb[k] === undefined ? null : clone(pb[k]); });
      if (Object.keys(pset).length) ops.push({ op: 'page.update', page: ref, set: pset });
      var la = (pa.layers || []).slice(), lb = pb.layers || [];
      var bIds = lb.map(function (l) { return l.id; });
      var aById = {};
      la.forEach(function (l) { aById[l.id] = l; });
      for (var r = la.length - 1; r >= 0; r--) if (bIds.indexOf(la[r].id) < 0) { ops.push({ op: 'remove', id: la[r].id }); la.splice(r, 1); }
      lb.forEach(function (l, idx) {
        if (!aById[l.id]) {
          var elsewhere = null;
          (a.pages || []).forEach(function (pp, pi) { if (pi !== j || true) ((pp && pp.layers) || []).forEach(function (x) { if (x.id === l.id && pp !== pa) elsewhere = x; }); });
          if (elsewhere) ops.push({ op: 'remove', id: l.id });
          ops.push({ op: 'add', page: ref, index: idx, layer: clone(l) });
          la.splice(idx, 0, l);
        }
      });
      lb.forEach(function (l, idx) {
        var at = -1;
        for (var q = 0; q < la.length; q++) if (la[q].id === l.id) at = q;
        if (at !== idx) { ops.push({ op: 'move', id: l.id, index: idx }); var m = la.splice(at, 1)[0]; la.splice(idx, 0, m); }
        var old = aById[l.id];
        if (old) { var s = layerSet(old, l); if (Object.keys(s).length) ops.push({ op: 'update', id: l.id, set: s }); }
      });
    });
    return ops;
  }

  /* ------------------------------------------------------------------ merge */
  function byId(list) { var m = {}; (list || []).forEach(function (l) { if (l && l.id) m[l.id] = l; }); return m; }
  function mergeOrder(base, ours, theirs) {
    var bo = base.map(function (l) { return l.id; }), oo = ours.map(function (l) { return l.id; }), to = theirs.map(function (l) { return l.id; });
    var primary = same(oo.filter(function (x) { return bo.indexOf(x) >= 0; }), bo.filter(function (x) { return oo.indexOf(x) >= 0; })) && !same(to, bo) ? to : oo;
    var secondary = primary === to ? oo : to;
    var out = primary.slice();
    secondary.forEach(function (id, i) {
      if (out.indexOf(id) >= 0) return;
      var prev = null;
      for (var k = i - 1; k >= 0; k--) if (out.indexOf(secondary[k]) >= 0) { prev = secondary[k]; break; }
      out.splice(prev == null ? 0 : out.indexOf(prev) + 1, 0, id);
    });
    return out;
  }
  /* merge(base, ours, theirs) — three-way, per layer. "ours" is the person (the tab), "theirs" the agent (the file).
     Different layers merge; when both sides changed the same layer the person's version wins and the agent's is
     returned in conflicts so it can be reported. → { doc, conflicts: [{ page, layer, kind, agent, person }] } */
  function merge(base, ours, theirs) {
    /* The file ("theirs") decides the ids; an old or new id is never a change or a conflict. */
    base = keepIds(base || { pages: [] }, theirs); ours = keepIds(ours, theirs);
    if (same(ours, theirs)) return { doc: clone(ours), conflicts: [] };
    if (same(base, ours)) return { doc: clone(theirs), conflicts: [] };
    if (same(base, theirs)) return { doc: clone(ours), conflicts: [] };
    var conflicts = [];
    var doc = {};
    var keys = {};
    [base, ours, theirs].forEach(function (d) { Object.keys(d || {}).forEach(function (k) { keys[k] = 1; }); });
    Object.keys(keys).forEach(function (k) {
      if (k === 'pages' || k === 'notes') return;
      var v = !same(base[k], ours[k]) ? ours[k] : theirs[k];
      if (v !== undefined) doc[k] = clone(v);
    });
    /* Notes: union by id; "done" wins. */
    var notes = {}, order = [];
    [base.notes, theirs.notes, ours.notes].forEach(function (list) { (list || []).forEach(function (n) { if (!notes[n.id]) order.push(n.id); var prev = notes[n.id]; notes[n.id] = clone(n); if (prev && prev.status === 'done') notes[n.id].status = 'done'; if (prev && prev.reply && !notes[n.id].reply) notes[n.id].reply = prev.reply; }); });
    var removedNotes = {};
    (base.notes || []).forEach(function (n) {
      var inO = (ours.notes || []).some(function (x) { return x.id === n.id; }), inT = (theirs.notes || []).some(function (x) { return x.id === n.id; });
      if (!inO || !inT) removedNotes[n.id] = 1;
    });
    var nl = order.filter(function (id) { return !removedNotes[id]; }).map(function (id) { return notes[id]; });
    if (nl.length) doc.notes = nl;

    var bp = base.pages || [], op = ours.pages || [], tp = theirs.pages || [];
    var bk = bp.map(pageKey), ok = op.map(pageKey), tk = tp.map(pageKey);
    var pageKeys = mergeOrder(bk.map(function (k) { return { id: k }; }), ok.map(function (k) { return { id: k }; }), tk.map(function (k) { return { id: k }; }));
    doc.pages = [];
    pageKeys.forEach(function (k) {
      var b = bp[bk.indexOf(k)], o = op[ok.indexOf(k)], t = tp[tk.indexOf(k)];
      if (b && (!o || !t)) {
        /* Removed on one side: kept only if the other side changed it. */
        var survivor = o || t;
        if (!survivor || same(survivor, b)) return;
        if (!o) { conflicts.push({ page: k, layer: null, kind: 'page-removed-by-person', agent: clone(t) }); return; }
      }
      if (!b) { doc.pages.push(clone(o || t)); return; }
      var page = {};
      var pk = {};
      [b, o, t].forEach(function (x) { Object.keys(x || {}).forEach(function (kk) { pk[kk] = 1; }); });
      Object.keys(pk).forEach(function (kk) {
        if (kk === 'layers') return;
        var v = !same(b[kk], o[kk]) ? o[kk] : t[kk];
        if (!same(b[kk], o[kk]) && !same(b[kk], t[kk]) && !same(o[kk], t[kk])) conflicts.push({ page: k, layer: null, field: kk, kind: 'both-changed', agent: clone(t[kk]), person: clone(o[kk]) });
        if (v !== undefined) page[kk] = clone(v);
      });
      var bl = b.layers || [], ol = o.layers || [], tl = t.layers || [];
      var B = byId(bl), O = byId(ol), T = byId(tl);
      var ids = mergeOrder(bl, ol, tl);
      page.layers = [];
      ids.forEach(function (id) {
        var lb = B[id], lo = O[id], lt = T[id];
        var pick;
        if (!lb) {
          if (lo && lt && !same(lo, lt)) conflicts.push({ page: k, layer: id, kind: 'both-added', agent: clone(lt), person: clone(lo) });
          pick = lo || lt;
        } else if (!lo && !lt) pick = null;
        else if (!lo) { pick = null; if (!same(lt, lb)) conflicts.push({ page: k, layer: id, kind: 'removed-by-person', agent: clone(lt) }); }
        else if (!lt) pick = same(lo, lb) ? null : lo;
        else if (same(lo, lb)) pick = lt;
        else if (same(lt, lb) || same(lo, lt)) pick = lo;
        else { pick = lo; conflicts.push({ page: k, layer: id, kind: 'both-changed', agent: clone(lt), person: clone(lo) }); }
        if (pick) page.layers.push(clone(pick));
      });
      doc.pages.push(page);
    });
    /* Key order of the document follows ours, so the written file stays stable. */
    var ordered = {};
    Object.keys(ours).concat(Object.keys(doc)).forEach(function (k) { if (own(doc, k) && !own(ordered, k)) ordered[k] = doc[k]; });
    return { doc: ordered, conflicts: conflicts };
  }

  /* An outline of a document for people and agents: pages, layers with ids, types, text and boxes. */
  function outline(doc) {
    return {
      name: doc.name || '',
      pages: (doc.pages || []).map(function (p, i) {
        return {
          index: i, id: p.id || null, width: p.width, height: p.height,
          background: typeof p.background === 'string' ? p.background : p.background && (p.background.color || p.background.type) || null,
          layers: (p.layers || []).map(function (l) {
            var o = { id: l.id, type: l.type };
            if (l.name && l.name !== l.id) o.name = l.name;
            ['x', 'y', 'w', 'h'].forEach(function (k) { if (l[k] != null) o[k] = l[k]; });
            if (l.type === 'text') { o.text = String(l.text || '').slice(0, 200); if (l.font) o.font = l.font; if (l.size) o.size = l.size; }
            if (l.type === 'image') { o.photo = l.src ? (String(l.src).indexOf('data:') === 0 ? 'embedded' : String(l.src).slice(0, 120)) : (l.slot ? 'empty slot' : 'empty'); }
            if (l.type === 'shape') o.shape = l.shape || 'rectangle';
            if (l.assetId || l.icon) o.icon = l.assetId || l.icon;
            if (l.visible === false) o.hidden = true;
            if (l.locked) o.locked = true;
            return o;
          })
        };
      }),
      notes: (doc.notes || []).map(function (n) { return { id: n.id, text: n.text, layer: n.layer || null, status: n.status }; })
    };
  }

  var core = { applyOps: applyOps, diff: diff, merge: merge, outline: outline, keepIds: keepIds, canon: canon, same: same, findLayer: findLayer, closest: closest, canonical: function (name) { return ALIASES[name] || name; }, FILE_OPS: ['note.add', 'note.resolve', 'doc.update', 'page.update', 'page.move'], cleanNotes: function (l) { try { return { ok: true, notes: cleanNotes(l, '/notes') }; } catch (e) { return { ok: false, error: { path: e.path, message: e.message } }; } }, OPS: Object.keys(OPS), VERSION: 1 };

  /* ================================================================== the tab client */
  /* The fragment a link URL carries. Local: #lt=<serve token>. Hosted (tools/le-cli/lib/serve.js urlFor):
     #lt=<link token>&la=127.0.0.1:<port>&ln=<server nonce>&lo=<one-time "the CLI opened it" nonce>.
     → { lt, la, ln, lo, hosted, bad }. la is only ever 127.0.0.1 with a port of 1024-65535; anything else is "bad"
     (no request is sent at all). */
  core.PROTOCOL = 1;
  core.parseFragment = function (hash) {
    var out = { lt: null, la: null, ln: null, lo: null, hosted: false, bad: false };
    String(hash || '').replace(/^#/, '').split('&').forEach(function (kv) {
      var i = kv.indexOf('='); if (i < 1) return;
      var k = kv.slice(0, i), v = kv.slice(i + 1);
      if (k === 'lt' && /^[\w-]{16,64}$/.test(v)) out.lt = v;
      else if (k === 'la') { out.hosted = true; var mm = /^127\.0\.0\.1:(\d{4,5})$/.exec(v), p = mm ? Number(mm[1]) : 0; if (p >= 1024 && p <= 65535) out.la = '127.0.0.1:' + p; else out.bad = true; }
      else if (k === 'ln') { if (/^[\w-]{8,128}$/.test(v)) out.ln = v; else out.bad = true; }
      else if (k === 'lo') { if (/^[\w-]{8,64}$/.test(v)) out.lo = v; }
    });
    if (out.hosted && (!out.la || !out.ln)) out.bad = true;
    return out;
  };
  core._client = function (win) {
    var params;
    try { params = new URLSearchParams(win.location.search); } catch (e) { return; }
    var linkId = params.get('link');
    if (!linkId || !/^[\w-]{4,64}$/.test(linkId)) return;
    /* First: read the fragment and take it out of the address bar and history, before anything else runs. */
    var hash = win.location.hash || '';
    if (hash) { try { win.history.replaceState(null, '', win.location.pathname + win.location.search); } catch (e) {} }
    var f = core.parseFragment(hash);
    /* Frame-bust: a link tab never runs inside another page. */
    var framed = true; try { framed = win.top !== win; } catch (e) { framed = true; }
    if (framed) return;
    var tok = f.lt;
    var ready = function (fn) { if (win.document.readyState === 'loading') win.document.addEventListener('DOMContentLoaded', function () { setTimeout(fn, 0); }); else setTimeout(fn, 0); };
    if (f.hosted) {
      /* Hosted studio: the token lives in this closure only (never stored, never in the address). */
      if (f.bad || !tok) { ready(function () { notice(win, f.bad ? 'This link is not valid. Open it again from the terminal.' : 'Reopen this design from the terminal (justedit link).'); }); return; }
      var hc = new Client(win, linkId, tok, f);
      core.client = hc;
      ready(function () { hc.start(); });
      return;
    }
    /* Local studio (served by the CLI itself, same origin as the API): a reload keeps working, as before. */
    try { if (tok) win.sessionStorage.setItem('le-link-' + linkId, tok); else tok = win.sessionStorage.getItem('le-link-' + linkId); } catch (e) {}
    if (!tok) return;
    var client = new Client(win, linkId, tok);
    core.client = client;
    ready(function () { client.start(); });
  };
  /* A plain message in the link chip's place, for a link page that has no live link (no token, ended, refused). */
  function notice(win, msg, link) {
    var doc = win.document;
    var el = doc.getElementById('le-link-notice');
    if (!el) {
      el = doc.createElement('div');
      el.id = 'le-link-notice';
      el.setAttribute('role', 'status');
      el.style.cssText = 'position:fixed;left:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:62;max-width:calc(100vw - 24px);box-sizing:border-box;' +
        'background:var(--surface,#fff);color:var(--ink,#141414);border:1px solid var(--line,rgba(0,0,0,.15));border-radius:14px;padding:10px 14px;font:600 13px/1.4 system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.12)';
      (doc.body || doc.documentElement).appendChild(el);
    }
    el.textContent = msg;
    if (link) {
      var a = doc.createElement('a');
      a.href = link.href; a.textContent = link.text; a.rel = 'noreferrer noopener'; a.setAttribute('data-act', link.act || 'open-local');
      a.style.cssText = 'display:inline-block;margin-left:8px;min-height:36px;line-height:36px;color:var(--primary,#3F67D9)';
      el.appendChild(doc.createTextNode(' ')); el.appendChild(a);
    }
    return el;
  }
  core._notice = notice;

  function Client(win, id, tok, frag) {
    this.win = win; this.id = id; this.tok = tok;
    this.frag = frag || null;
    this.origin = frag && frag.la ? 'http://' + frag.la : '';
    this.api = this.origin + '/api/' + tok + '/link/' + id;
    this.cid = Math.random().toString(36).slice(2, 12);
    this.base = null; /* last synced document (open format, image references as in the file) */
    this.rev = null;
    this.seq = 0; /* the server numbers every version; older ones are ignored */
    this.knownSrc = {};
    this.applying = 0;
    this.timer = 0;
    this.q = Promise.resolve(); /* one sync step at a time: incoming changes and outgoing edits never interleave */
    this.state = 'connecting';
    this.dead = false;
    this.notes = null;
  }
  Client.prototype.c = function () { return this.win.LEStudio; };
  Client.prototype.serial = function (fn) { var p = this.q.then(fn, fn); this.q = p.catch(function () {}); return p; };
  Client.prototype.req = function (method, path, body) {
    var self = this;
    if (this.frag && !this.tok) return Promise.reject(Object.assign(new Error('This link has ended.'), { status: 401 }));
    return this.win.fetch(this.api + path + (path.indexOf('?') < 0 ? '?' : '&') + 'client=' + this.cid, {
      method: method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, cache: 'no-store', credentials: 'same-origin'
    }).then(function (r) {
      if (r.status === 401 && self.frag) self.ended_();
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.message || ('HTTP ' + r.status)); e.status = r.status; e.body = j; throw e; } return j; });
    });
  };
  /* Hosted studio: before the token goes anywhere, the server at la must prove it is the one the CLI named
     (GET /api/health answers its nonce, tokenless). Then /hello: protocol skew and the one-time "CLI opened it"
     answer; a pasted link (no or used lo) asks the person first. A failure within 3 s offers the local studio. */
  Client.prototype.handshake = function () {
    var self = this, win = this.win, f = this.frag;
    var fallback = function () {
      if (self.connected || self.ended) return;
      self.fellBack = true;
      notice(win, 'Could not reach JustEdit on this computer from this page.', { href: self.origin + '/studio/?link=' + encodeURIComponent(self.id) + '#lt=' + self.tok, text: 'Open on this computer', act: 'open-local' });
    };
    var t = setTimeout(fallback, 3000);
    var fail = function (msg) { clearTimeout(t); self.ended = true; self.wipe(); notice(win, msg); };
    return win.fetch(self.origin + '/api/health', { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (h) {
      if (!h || (h.name !== 'justedit' && h.name !== 'localeditor') || String(h.id) !== f.ln) { fail('The program at ' + f.la + ' is not the JustEdit that made this link, so nothing was sent to it. Open the link again from the terminal.'); return false; }
      return win.fetch(self.origin + '/api/' + self.tok + '/hello' + (f.lo ? '?lo=' + f.lo : ''), { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }).then(function (r) {
        if (r.status === 401) { fail('This link has ended. Open it again from the terminal.'); return false; }
        return r.json().then(function (j) {
          clearTimeout(t);
          self.connected = true;
          var nb = win.document.getElementById('le-link-notice'); if (nb && self.fellBack) nb.remove();
          self.hello = j;
          if (j.protocol !== core.PROTOCOL) self.skew = notice(win, 'This page and your JustEdit command line are different versions (' + j.protocol + ' vs ' + core.PROTOCOL + '). Update the command line, or use the local studio.', { href: self.origin + '/studio/?link=' + encodeURIComponent(self.id) + '#lt=' + self.tok, text: 'Open on this computer', act: 'open-local' });
          if (self.skew) self.skew.setAttribute('data-kind', 'skew');
          if (j.cliOpened === true) return true;
          return self.askConnect();
        });
      });
    }, function () { /* unreachable: the 3 s fallback shows the local link */ setTimeout(fallback, 0); return false; });
  };
  /* The consent prompt for a pasted link: connect this page to the program on this computer? */
  Client.prototype.askConnect = function () {
    var self = this, doc = this.win.document;
    return new Promise(function (resolve) {
      var el = doc.createElement('div');
      el.id = 'le-link-consent';
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Connect to this computer');
      el.style.cssText = 'position:fixed;left:50%;top:20%;transform:translateX(-50%);z-index:70;width:min(420px,calc(100vw - 32px));box-sizing:border-box;background:var(--surface,#fff);color:var(--ink,#141414);' +
        'border:1px solid var(--line,rgba(0,0,0,.15));border-radius:16px;padding:16px;font:14px/1.45 system-ui,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.22)';
      var p = doc.createElement('p'); p.style.margin = '0 0 12px';
      p.textContent = 'This page wants to open a design from JustEdit on this computer (' + self.frag.la + '). Connect only if you just ran justedit link.';
      var row = doc.createElement('div'); row.style.cssText = 'display:flex;gap:8px;justify-content:flex-end';
      var mk = function (txt, act, primary) { var b = doc.createElement('button'); b.type = 'button'; b.textContent = txt; b.setAttribute('data-act', act); b.style.cssText = 'min-height:44px;padding:0 16px;border-radius:999px;font:600 14px system-ui,sans-serif;cursor:pointer;border:1px solid var(--line,rgba(0,0,0,.2));' + (primary ? 'background:var(--primary,#3F67D9);color:#fff' : 'background:transparent;color:inherit'); return b; };
      var no = mk('Cancel', 'refuse'), yes = mk('Connect', 'connect', true);
      row.appendChild(no); row.appendChild(yes); el.appendChild(p); el.appendChild(row);
      (doc.body || doc.documentElement).appendChild(el);
      no.addEventListener('click', function () { el.remove(); self.ended = true; self.wipe(); notice(self.win, 'Not connected. Nothing was opened.'); resolve(false); });
      yes.addEventListener('click', function () { el.remove(); resolve(true); });
    });
  };
  /* Forget the token (link ended, refused, 401, or the server said goodbye). */
  Client.prototype.wipe = function () {
    if (!this.frag) return;
    this.tok = null; this.api = this.origin + '/api/-/link/' + this.id;
    if (this.es) { try { this.es.close(); } catch (e) {} }
  };
  Client.prototype.ended_ = function () {
    if (!this.frag) return;
    this.dead = true; this.ended = true; this.wipe();
    this.show('off', 'This link has ended. Your edits stay in this tab; open it again from the terminal.');
  };
  Client.prototype.start = function () {
    var self = this;
    if (this.frag && !this.connected) {
      return this.handshake().then(function (ok) { if (ok) { self.connected = true; return self.start(); } });
    }
    var tries = 0;
    (function wait() {
      var c = self.c();
      if (c && c.S && self.win.LE && self.win.LE.design && typeof c.startProject === 'function' && self.win.LEStudioPanels) return self.boot();
      if (++tries > 600) return;
      setTimeout(wait, 50);
    })();
  };
  Client.prototype.resolver = function () {
    var self = this;
    self.missingSrc = self.missingSrc || {};
    return function (p) {
      return self.win.fetch(self.api + '/file?path=' + encodeURIComponent(p), { cache: 'no-store' }).then(function (r) {
        if (!r.ok) { self.missingSrc[p] = true; throw new Error('missing'); }
        delete self.missingSrc[p];
        return r.blob();
      });
    };
  };
  Client.prototype.boot = function () {
    var self = this;
    this.chip();
    this.show('sync', 'Opening…');
    return this.req('GET', '/doc').then(function (j) {
      self.name = j.file || 'design';
      return self.win.LE.design.parse(j.text, { resolve: self.resolver() }).then(function (res) {
        if (!res.ok) { self.fileError = true; self.show('error', 'The file has errors; fix it and save again.'); return null; }
        self.base = JSON.parse(j.text);
        self.notes = self.base.notes || null;
        self.rev = j.rev;
        self.seq = j.seq || 0;
        self.knownSrc = j.srcOf || {};
        return self.openFresh(res);
      });
    }).then(function () {
      self.listen();
      self.hook();
      self.show('ok', 'Linked');
      self.ready = true;
    }).catch(function (e) { self.show('error', 'Link failed: ' + (e && e.message || e)); });
  };
  Client.prototype.storeAssets = function (res) {
    var LE = this.win.LE;
    var ids = Object.keys(res.assets || {});
    return Promise.all(ids.map(function (aid) {
      var m = res.project.assets[aid] || {};
      return LE.project.putAsset({ blob: res.assets[aid], name: m.name, type: m.type, width: m.width, height: m.height, source: m.source });
    }));
  };
  Client.prototype.openFresh = function (res) {
    var c = this.c(), self = this;
    self.applying++;
    return this.storeAssets(res).then(function () {
      return c.startProject(res.project, { toast: 'Linked to ' + self.name + '. Changes to the file appear here' });
    }).then(function () { self.projectId = c.S.project && c.S.project.id; return c.saveNow ? c.saveNow({ created: true }) : null; })
      .then(function () { self.applying--; }, function (e) { self.applying--; throw e; });
  };
  Client.prototype.listen = function () {
    var self = this;
    if (!this.win.EventSource) return;
    var es = this.es = new this.win.EventSource(this.api + '/events?client=' + this.cid);
    es.addEventListener('doc', function (ev) { var j; try { j = JSON.parse(ev.data); } catch (e) { return; } self.serial(function () { return self.incoming(j); }); });
    es.addEventListener('status', function (ev) {
      var j; try { j = JSON.parse(ev.data); } catch (e) { return; }
      if (j.ok === false) self.fileError = true;
      if (j.ok === false) {
        var e0 = j.errors && j.errors[0], raw = (e0 && e0.message) || '';
        /* The parser's own words ("Expected property name or '}' in JSON at position 1") mean little to most people. */
        if (/not valid JSON/i.test(raw)) self.show('error', 'The file has a typo and cannot be read. Your last good version is still showing.', raw);
        else self.show('error', 'The file has errors; the last good version stays. ' + (e0 ? (e0.path ? e0.path + ': ' : '') + raw : ''), raw);
      }
      /* The file is valid again (fixed, or put back as it was): the error must not stay on screen. */
      else if (self.state === 'error' && self.fileError) { self.fileError = false; self.show('ok', j.recovered ? 'The file is fine again' : 'Linked'); }
    });
    es.addEventListener('gone', function () { self.show('error', 'The file was deleted. Your design stays here.'); });
    es.addEventListener('attach', function (ev) { var j; try { j = JSON.parse(ev.data); } catch (e) { return; } self.onAttach(j); });
    es.addEventListener('attach-done', function (ev) { var j; try { j = JSON.parse(ev.data); } catch (e) { return; } self.attachDone(j); });
    es.addEventListener('bye', function () { self.dead = true; es.close(); self.wipe(); self.show('off', 'The local server stopped. Your edits stay in this tab.'); });
    var fails = 0;
    es.onerror = function () {
      if (self.dead) return;
      fails++;
      /* Hosted: a closed stream (the link ended: 401, or the server went away) forgets the token. */
      if (self.frag && es.readyState === 2) {
        var tk = self.tok;
        self.wipe();
        self.win.fetch(self.origin + '/api/' + tk + '/hello', { cache: 'no-store', credentials: 'omit' }).then(function (r) { if (r.status === 401) self.ended_(); else { self.dead = true; self.show('off', 'The local server is not reachable. Your edits stay in this tab.'); } }, function () { self.dead = true; self.show('off', 'The local server is not reachable. Your edits stay in this tab.'); });
        return;
      }
      if (fails >= 4 || es.readyState === 2) self.show('off', 'The local server is not reachable. Your edits stay in this tab.');
      else if (self.state !== 'error') self.show('off', 'Reconnecting…');
    };
    es.onopen = function () { fails = 0; if (self.state === 'off') self.show('ok', 'Linked'); };
  };
  /* ---------- consent: a local tool asks to show another design in this tab (tools/le-cli/lib/serve.js, "attach") ----------
     The tab the command opened is paired by the token in its address. Switching an open tab to another file is asked
     first: Allow once, Allow for this session, or Refuse. Until the person answers nothing changes here; what the tool
     writes meanwhile stays in the file and is shown once allowed. */
  core.pending = [];   /* requests waiting for an answer: { rid, tool, folder, file, link } */
  var allowed = {};    /* server run (its token) → true after "Allow for this session". Memory only: never stored, gone with the tab or a reload. */
  function tidy(s, max) { return String(s == null ? '' : s).replace(/[<>\u0000-\u001f]/g, ' ').trim().slice(0, max); }
  function linkUi(win) { return (win.LE && win.LE.linkUi) || null; }
  function unpend(win, req) {
    var i = core.pending.indexOf(req);
    if (i >= 0) core.pending.splice(i, 1);
    var ui = linkUi(win);
    if (ui && ui.changed) ui.changed();
  }
  Client.prototype.onAttach = function (j) {
    if (this.dead || !j || !j.rid || !/^[\w-]{4,64}$/.test(String(j.link || '')) || core.pending.some(function (p) { return p.rid === j.rid; })) return;
    var req = { rid: String(j.rid), tool: tidy(j.tool, 60) || 'A program on this computer', folder: tidy(j.folder, 300), file: tidy(j.file, 200), link: String(j.link) };
    /* Already on that design (the request crossed a switch that was under way), or allowed for the session: no question. */
    if (req.link === this.id) { this.answer(req, allowed[this.tok] ? 'session' : 'once'); return; }
    if (allowed[this.tok]) { this.answer(req, 'session'); return; }
    core.pending.push(req);
    var ui = linkUi(this.win);
    if (ui && ui.changed) ui.changed();
    this.review(req);
  };
  /* Shows the sheet for one request (again, when the person closed it without answering). */
  Client.prototype.review = function (req) {
    var self = this, ui = linkUi(this.win);
    if (!ui || !ui.askAttach || req.asking) return;
    req.asking = true;
    ui.askAttach(req).then(function (a) { req.asking = false; if (a && core.pending.indexOf(req) >= 0) self.answer(req, a); }, function () { req.asking = false; });
  };
  Client.prototype.answer = function (req, a) {
    var self = this, c = this.c();
    unpend(this.win, req);
    if (a === 'session') allowed[this.tok] = true;
    return this.req('POST', '/consent', { rid: req.rid, answer: a }).then(function () {
      if (a === 'once' || a === 'session') return req.link === self.id ? null : self.handOver(req.link);
      if (c && c.toast) c.toast(a === 'refuse' ? 'Refused. ' + req.tool + ' was told.' : 'Request cancelled. ' + req.tool + ' was told.');
      return null;
    }, function () { if (c && c.toast) c.toast('That request is no longer waiting.'); });
  };
  /* The server withdrew a request: answered in another tab, timed out, or the tool stopped waiting. */
  Client.prototype.attachDone = function (j) {
    var req = core.pending.filter(function (p) { return p.rid === (j && j.rid); })[0];
    if (!req) return;
    unpend(this.win, req);
    var ui = linkUi(this.win), c = this.c();
    if (ui && ui.closeAttach) ui.closeAttach(req);
    if (c && c.toast) c.toast(j.reason === 'consent-timeout' ? 'The request from ' + req.tool + ' ran out of time.' : j.reason === 'allowed' ? 'Answered in another tab.' : 'The request from ' + req.tool + ' was withdrawn.');
  };
  /* For the banner: answer or reopen a waiting request by id. */
  core.answerPending = function (rid, a) { var req = core.pending.filter(function (p) { return p.rid === rid; })[0]; if (req && core.client) core.client.answer(req, a); };
  core.reviewPending = function (rid) { var req = core.pending.filter(function (p) { return p.rid === rid; })[0]; if (req && core.client) core.client.review(req); };
  /* Hands this tab to another design of the same server: the person's last edits go to the old file first, then a new
     client takes over under the same tab id. The design that was open stays in Your designs. */
  Client.prototype.handOver = function (id) {
    var self = this, win = this.win;
    return this.serial(function () { clearTimeout(self.timer); self.timer = 0; return self.push(); }).then(function () {
      self.dead = true; self.byeShown = true;
      if (self.es) self.es.close();
      ['le-link-chip', 'le-link-notes'].forEach(function (i) { var el = win.document.getElementById(i); if (el) el.remove(); });
      try { if (!self.frag) win.sessionStorage.setItem('le-link-' + id, self.tok); win.history.replaceState(null, '', win.location.pathname + '?link=' + id); } catch (e) {}
      var next = new Client(win, id, self.tok, self.frag);
      next.connected = true;
      next.cid = self.cid;
      core.client = next;
      return next.boot();
    });
  };
  /* The studio document as open-format JSON, with image references written the way the file writes them. */
  Client.prototype.current = function () {
    var c = this.c();
    if (!c.S.project) return null;
    c.syncProject();
    var r = this.win.LE.design.stringify(c.S.project, { images: 'ids' });
    var d = JSON.parse(r.text);
    var src = this.knownSrc || {};
    var unknown = [];
    (function fix(o) {
      if (Array.isArray(o)) { o.forEach(fix); return; }
      if (!isObj(o)) return;
      Object.keys(o).forEach(function (k) {
        if (k === 'src' && typeof o[k] === 'string' && /^[0-9a-f]{64}$/.test(o[k])) { if (src[o[k]]) o[k] = src[o[k]]; else if (unknown.indexOf(o[k]) < 0) unknown.push(o[k]); }
        else fix(o[k]);
      });
    })(d);
    keepMissing(d, this.base, this.missingSrc || {});
    if (this.notes && this.notes.length) d.notes = clone(this.notes);
    d = keepIds(d, this.base);   /* an old file keeps its old "format" */
    return { doc: d, unknown: unknown };
  };
  Client.prototype.mine = function () {
    var c = this.c();
    return !!(c.S.project && (!this.projectId || c.S.project.id === this.projectId));
  };
  Client.prototype.dirty = function () {
    if (!this.base || !this.mine()) return false;
    var cur = this.current();
    return !!cur && !same(stripNotes(cur.doc), stripNotes(this.base));
  };
  /* A new version from the file. Unsaved edits in the tab go to the server first; it merges and answers with the result. */
  Client.prototype.incoming = function (j) {
    var self = this;
    if (j && j.rev === this.rev && this.state === 'error' && this.fileError) { this.fileError = false; this.show('ok', 'The file is fine again'); }
    if (!j || !j.text || (j.seq != null && j.seq <= this.seq) || j.rev === this.rev || !this.mine()) return Promise.resolve();
    if (this.timer || this.dirty()) {
      clearTimeout(this.timer); this.timer = 0;
      /* Our edits go first (the server merges them with this version and answers with the result). When there was
         nothing to send after all (a save was only scheduled), the new version is still shown. */
      return this.push().then(function (sent) {
        /* A save that failed keeps the person's edits and its error on screen: the file version does not replace them. */
        if (sent === 'failed') return;
        if ((j.seq == null || j.seq > self.seq) && j.rev !== self.rev && self.mine()) return self.show_(j.text, j.rev, j.srcOf, j.seq);
      });
    }
    return this.show_(j.text, j.rev, j.srcOf, j.seq);
  };
  Client.prototype.show_ = function (text, rev, srcOf, seq) {
    var self = this, c = this.c(), LE = this.win.LE;
    return LE.design.parse(text, { resolve: this.resolver(), assets: c.S.project.assets }).then(function (res) {
      if (!res.ok) { self.fileError = true; self.show('error', 'The file has errors; the last good version stays.'); return null; }
      var next = JSON.parse(text);
      self.knownSrc = Object.assign(self.knownSrc || {}, srcOf || {});
      return self.storeAssets(res).then(function () { return self.applyProject(res, next); }).then(function (shown) {
        /* Held back (agent mode paused while the person edits): the screen still shows the old version, so the base stays
           the old one too. Otherwise the person's next save would read as undoing the file's change, and the merge on
           the server would drop it. */
        if (shown === false) return false;
        self.base = next; self.rev = rev; if (seq != null) self.seq = Math.max(self.seq, seq); self.notes = next.notes || null; self.renderNotes();
        return true;
      });
    }).catch(function (e) { self.show('error', String(e && e.message || e)); });
  };
  /* Puts the new document on screen: through agent mode when it exists (animated, in the activity feed, obeys pause),
     otherwise as one undo step on the open page. */
  Client.prototype.applyProject = function (res, next) {
    var self = this, c = this.c(), LE = this.win.LE;
    var cur = this.current();
    var ops = cur ? diff(stripNotes(cur.doc), stripNotes(next)) : [];
    if (!ops.length) { self.show('ok', 'Up to date'); return Promise.resolve(); }
    var A = this.win.LEAgent;
    self.applying++;
    var done = function () { self.applying--; };
    /* The brand a design names (docs/FORMAT-BRAND.md) is document data with nothing to draw: it follows the file at once. */
    var theirs = (res.project.meta && res.project.meta.studio) || {}, ours = c.S.project && c.S.project.meta && c.S.project.meta.studio;
    if (ours) { if (theirs.brand) ours.brand = clone(theirs.brand); else delete ours.brand; }
    if (A && typeof A.applyExternal === 'function') {
      /* Agent mode applies the whole new version as one batch (replace), animated and listed in the activity feed. */
      return Promise.resolve(A.applyExternal(withIds(stripNotes(next), self.knownSrc || {}, res.project.assets || {}), { source: 'le-link', name: self.name, label: 'Changed ' + self.name + ' (' + ops.length + ' change' + (ops.length > 1 ? 's' : '') + ')' }))
        .then(function (r) {
          var held = r && (r.ok === false || r.queued || r.code === 'paused');
          if (held) self.show('warn', r.code === 'paused' ? 'Paused: the change from the file waits until you resume' : 'Agent mode did not apply the change: ' + (r.message || r.code));
          else self.show('ok', 'Updated from the file');
          return !held;
        }, function (e) { self.show('error', 'Agent mode refused the change: ' + (e && ((e && e.message) || e.code) || e)); return false; })
        .then(function (v) { done(); return v; }, function () { done(); return false; });
    }
    var p = c.S.project;
    var incoming = res.project;
    return Promise.resolve().then(function () {
      Object.keys(incoming.assets || {}).forEach(function (aid) { p.assets[aid] = incoming.assets[aid]; });
      p.name = incoming.name;
      p.meta = p.meta || {};
      p.meta.studio = Object.assign({}, p.meta.studio || {}, (incoming.meta && incoming.meta.studio) || {});
      if (incoming.pages.length !== p.pages.length) {
        p.pages = incoming.pages;
        p.activePage = Math.min(p.activePage || 0, p.pages.length - 1);
        return c.startProject(p, { toast: 'Updated from ' + self.name });
      }
      var active = p.activePage || 0;
      incoming.pages.forEach(function (pg, i) { if (i !== active) p.pages[i] = pg; });
      return self.ensure(incoming).then(function () {
        c.replaceDoc(incoming.pages[active], true);
        if (c.renderHead) c.renderHead();
        if (c.renderFoot) c.renderFoot();
        if (c.S.panel && c.renderPanel) c.renderPanel(true);
        if (c.toast) c.toast('The agent changed ' + ops.length + ' thing' + (ops.length > 1 ? 's' : '') + ' · Undo takes it back');
        if (c.markDirty) c.markDirty();
      });
    }).then(function () { self.show('ok', 'Updated from the file'); done(); }, function (e) { done(); self.show('error', String(e && e.message || e)); });
  };
  /* Decodes any new photos into the studio's scene before the page is swapped in. */
  Client.prototype.ensure = function (project) {
    var c = this.c(), LE = this.win.LE, doc = this.win.document;
    var ids = LE.project.assetIds(project).filter(function (aid) { return !(c.mem && c.mem[aid]); });
    return Promise.all(ids.map(function (aid) {
      return LE.project.assetRecord(aid).then(function (rec) {
        if (!rec) return null;
        return createImageBitmap(rec.blob).then(function (bmp) {
          var cv = doc.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height; cv.getContext('2d').drawImage(bmp, 0, 0);
          if (bmp.close) bmp.close();
          c.mem[aid] = { meta: project.assets[aid] || { id: aid, width: cv.width, height: cv.height }, canvas: cv };
          c.scene.addAsset(aid, cv);
        });
      }).catch(function () {});
    }));
  };
  function stripNotes(d) { var o = clone(d); delete o.notes; delete o.$schema; return o; }
  /* Agent mode is handed pictures by the ids this tab already loaded and stored (a relative path would make it ask the
     person for the file). A path that could not be loaded becomes an empty frame on screen; the file keeps it. */
  function withIds(doc, srcOf, assets) {
    var idOf = {};
    Object.keys(srcOf).forEach(function (id) { if (assets[id]) idOf[srcOf[id]] = id; });
    var plain = function (s) { return typeof s === 'string' && !/^[0-9a-f]{64}$/.test(s) && !/^data:/i.test(s); };
    (doc.pages || []).forEach(function (pg) {
      if (!isObj(pg)) return;
      (pg.layers || []).forEach(function (l) {
        if (!isObj(l) || !plain(l.src)) return;
        if (idOf[l.src]) l.src = idOf[l.src]; else { delete l.src; delete l.crop; }
      });
      var bg = pg.background;
      if (isObj(bg) && plain(bg.src)) { if (idOf[bg.src]) bg.src = idOf[bg.src]; else pg.background = { type: 'color', color: bg.color || '#ffffff' }; }
    });
    return doc;
  }
  /* A picture the file names but the tab could not load (not there yet) shows as an empty frame here. That is not an
     edit: the path from the file is kept, so a save from the tab never takes it out. */
  function keepMissing(d, base, missing) {
    if (!base || !Array.isArray(base.pages) || !Array.isArray(d.pages)) return;
    d.pages.forEach(function (pg, pi) {
      var bp = base.pages[pi];
      if (!isObj(pg) || !isObj(bp)) return;
      var by = {};
      (bp.layers || []).forEach(function (l) { if (isObj(l) && l.id != null) by[l.id] = l; });
      (pg.layers || []).forEach(function (l) {
        var b = isObj(l) ? by[l.id] : null;
        if (b && l.type === 'image' && !l.src && typeof b.src === 'string' && missing[b.src]) { l.src = b.src; if (b.crop && !l.crop) l.crop = clone(b.crop); }
      });
      if (isObj(bp.background) && typeof bp.background.src === 'string' && missing[bp.background.src] && !(isObj(pg.background) && pg.background.src)) pg.background = clone(bp.background);
    });
  }
  Client.prototype.hook = function () {
    var self = this;
    var P = this.win.LEStudioPanels;
    if (!P) return;
    var H = P._hooks = P._hooks || {};
    var on = function () { if (!self.applying && !self.dead) self.schedule(); };
    (H.history = H.history || []).push(on);
    (H.change = H.change || []).push(on);
    /* What the person points at (selection, open page) goes to status.json, so a file-only agent knows what "this" is. */
    var point = function () {
      clearTimeout(self.pointT);
      self.pointT = setTimeout(function () {
        var c = self.c();
        if (self.dead || !c || !c.S.project || !self.mine()) return;
        var sel = [];
        try { sel = c.scene.selection().map(function (id) { var l = c.scene.layer(id); return l ? l.id : id; }); } catch (e) { sel = []; }
        var key = JSON.stringify([sel, c.S.project.activePage || 0]);
        if (key === self.pointKey) return;
        self.pointKey = key;
        self.report({ selection: sel.slice(0, 50), page: c.S.project.activePage || 0 });
      }, 250);
    };
    (H.select = H.select || []).push(point);
    (H.page = H.page || []).push(point);
    this.win.addEventListener('pagehide', function () { self.beacon(); });
  };
  Client.prototype.schedule = function () {
    var self = this;
    clearTimeout(this.timer);
    this.timer = setTimeout(function () { self.timer = 0; self.serial(function () { return self.push(); }); }, 600);
  };
  Client.prototype.body = function () {
    var self = this, LE = this.win.LE;
    var cur = this.current();
    if (!cur) return Promise.resolve(null);
    return Promise.all(cur.unknown.map(function (aid) {
      return LE.project.getAsset(aid).then(function (blob) {
        if (!blob) return null;
        return new Promise(function (res) { var fr = new FileReader(); fr.onload = function () { res([aid, fr.result]); }; fr.onerror = function () { res(null); }; fr.readAsDataURL(blob); });
      }).catch(function () { return null; });
    })).then(function (pairs) {
      var assets = {};
      pairs.forEach(function (p) { if (p) assets[p[0]] = p[1]; });
      return { baseRev: self.rev, doc: cur.doc, assets: assets };
    });
  };
  /* Sends the person's edits; the server merges with any newer file version and answers with the result. */
  Client.prototype.push = function () {
    var self = this;
    if (this.dead || !this.base || !this.mine()) return Promise.resolve('nothing');
    if (!this.dirty()) return Promise.resolve('nothing');
    this.show('sync', 'Saving to the file…');
    return this.body().then(function (body) {
      if (!body) return 'nothing';
      return self.req('POST', '/edit', body).then(function (j) {
        self.knownSrc = Object.assign(self.knownSrc || {}, j.srcOf || {});
        var after = function () {
          self.base = JSON.parse(j.text); self.rev = j.rev; self.seq = Math.max(self.seq, j.seq || 0); self.notes = self.base.notes || null;
          var n = (j.conflicts || []).filter(function (x) { return x.layer; }).length;
          self.show(n ? 'warn' : 'ok', n ? 'Saved · your edit was kept over the agent\'s on ' + n + ' layer' + (n > 1 ? 's' : '') : 'Saved to the file');
        };
        /* Held back on screen (agent mode paused): keep the old base, so the next save merges against what is shown. */
        if (j.merged) return self.show_(j.text, j.rev, j.srcOf, j.seq).then(function (shown) { if (shown !== false) after(); return 'sent'; });
        after();
        return 'sent';
      });
    }).catch(function (e) { self.show('error', 'Could not save to the file: ' + (e && e.message || e)); return 'failed'; });
  };
  Client.prototype.beacon = function () {
    var self = this;
    if (this.dead || !this.base || !this.mine() || !this.dirty() || !navigator.sendBeacon) return;
    var cur = this.current();
    try { navigator.sendBeacon(self.api + '/edit?client=' + self.cid, new Blob([JSON.stringify({ baseRev: self.rev, doc: cur.doc, assets: {} })], { type: 'application/json' })); } catch (e) {}
  };
  Client.prototype.report = function (st) { return this.req('POST', '/status', st).catch(function () {}); };
  Client.prototype.addNote = function (text, layer) {
    var self = this;
    return this.serial(function () {
      return self.push().then(function () {
        return self.req('POST', '/note', { text: text, layer: layer || null, page: self.c().S.project ? self.c().S.project.activePage || 0 : 0 });
      }).then(function (j) {
        self.notes = j.notes; if (self.base) self.base.notes = j.notes; self.rev = j.rev || self.rev; self.seq = Math.max(self.seq, j.seq || 0); self.renderNotes(); return j;
      });
    });
  };

  /* ---------- the link chip (status + notes) ---------- */
  Client.prototype.chip = function () {
    var doc = this.win.document, self = this;
    if (doc.getElementById('le-link-chip')) return;
    var st = doc.createElement('style');
    st.textContent = '#le-link-chip{position:fixed;left:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:60;display:flex;gap:6px;align-items:center;' +
      'background:var(--surface,#fff);color:var(--ink,#141414);border:1px solid var(--line,rgba(0,0,0,.15));border-radius:999px;padding:4px 6px 4px 12px;' +
      'font:600 13px/1.2 system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.12);max-width:calc(100vw - 24px)}' +
      '#le-link-chip .dot{width:8px;height:8px;border-radius:50%;background:#8a8a8a;flex:none}#le-link-chip[data-s=ok] .dot{background:#2f9e5b}' +
      '#le-link-chip[data-s=error] .dot{background:#c0392b}#le-link-chip[data-s=warn] .dot{background:#D89C3F}#le-link-chip[data-s=sync] .dot{background:#5884F8}' +
      '#le-link-chip .msg{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;max-width:60vw;transition:max-width .25s ease,opacity .2s ease}' +
      '#le-link-chip.is-quiet .msg{max-width:0;opacity:0}#le-link-chip.is-quiet{padding-left:14px}' +
      '#le-link-chip button{min-height:36px;min-width:44px;border-radius:999px;border:1px solid var(--line,rgba(0,0,0,.15));background:transparent;color:inherit;font:inherit;cursor:pointer;padding:0 12px}' +
      '#le-link-chip .lc-name{display:none}' +
      '#le-link-chip.is-full{border-radius:18px}#le-link-chip.is-full .msg{white-space:normal;max-width:none}' +
      '@media (max-width:767px){#le-link-chip{left:8px;max-width:calc(100vw - 112px);min-height:44px;box-sizing:border-box;bottom:var(--le-link-bottom,calc(126px + env(safe-area-inset-bottom)))}#le-link-chip.is-full{max-width:calc(100vw - 16px)}' +
      '#le-link-chip button{min-height:44px}#le-link-notes{left:8px;bottom:calc(var(--le-link-bottom,126px) + 56px)}}' +
      '@media (prefers-reduced-motion:reduce){#le-link-chip .msg{transition:none}}' +
      '#le-link-notes{position:fixed;left:12px;bottom:calc(64px + env(safe-area-inset-bottom));z-index:61;width:min(340px,calc(100vw - 24px));background:var(--surface,#fff);color:var(--ink,#141414);' +
      'border:1px solid var(--line,rgba(0,0,0,.15));border-radius:14px;padding:12px;box-shadow:0 8px 28px rgba(0,0,0,.18);font:14px/1.4 system-ui,sans-serif}' +
      '#le-link-notes textarea{width:100%;box-sizing:border-box;min-height:64px;border-radius:10px;border:1px solid var(--line,rgba(0,0,0,.2));padding:8px;font:inherit;background:transparent;color:inherit}' +
      '#le-link-notes ul{list-style:none;margin:0 0 8px;padding:0;max-height:40vh;overflow:auto}#le-link-notes li{padding:6px 0;border-bottom:1px solid var(--line,rgba(0,0,0,.1))}' +
      '#le-link-notes li.done{opacity:.55;text-decoration:line-through}#le-link-notes .row{display:flex;gap:8px;justify-content:flex-end;margin-top:8px}' +
      '#le-link-notes button{min-height:44px;padding:0 14px;border-radius:999px;border:1px solid var(--line,rgba(0,0,0,.2));background:transparent;color:inherit;font:600 14px system-ui,sans-serif;cursor:pointer}' +
      '#le-link-notes button.primary{background:var(--primary,#3F67D9);color:var(--on-primary,#fff);border-color:var(--primary,#3F67D9)}';
    doc.head.appendChild(st);
    var el = doc.createElement('div');
    el.id = 'le-link-chip';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.innerHTML = '<span class="dot" aria-hidden="true"></span><span class="msg">Linking…</span><button type="button" data-act="notes" aria-label="Notes for the agent">Notes</button>';
    doc.body.appendChild(el);
    el.querySelector('[data-act=notes]').addEventListener('click', function (e) { e.stopPropagation(); self.toggleNotes(); });
    /* A quiet chip (only the dot) opens again on a tap, so the last message can always be read. */
    /* A tap on a long message shows all of it (a phone has no hover for the title). */
    el.addEventListener('click', function () {
      if (el.classList.contains('is-quiet')) { el.classList.remove('is-quiet'); self.quietSoon(); return; }
      el.classList.toggle('is-full');
    });
    this.el = el;
    this.place();
    var w = this.win, place = function () { self.place(); };
    w.addEventListener('resize', place);
    var main = doc.querySelector('.sx-main');
    if (main && w.ResizeObserver) { try { new w.ResizeObserver(place).observe(main); } catch (e) { /* older browser */ } }
  };
  /* On a phone the chip sits just above whatever is at the bottom (the toolbar, the tabs, an open sheet), never on it. */
  Client.prototype.place = function () {
    var el = this.el, w = this.win, doc = w.document;
    if (!el) return;
    var phone = false;
    try { phone = w.matchMedia('(max-width: 767px)').matches; } catch (e) {}
    if (!phone) { el.style.removeProperty('--le-link-bottom'); return; }
    var top = w.innerHeight;
    ['.sx-tabs', '.sx-tool', '.sx-panel'].forEach(function (q) {
      var n = doc.querySelector(q);
      if (!n || n.hidden || !n.offsetHeight) return;
      var r = n.getBoundingClientRect();
      /* Docked at the bottom (the tabs, the toolbar above them, an open sheet above those): stay above its top. */
      if (r.bottom >= w.innerHeight - 140 && r.top > w.innerHeight * 0.15) top = Math.min(top, r.top);
    });
    el.style.setProperty('--le-link-bottom', Math.max(8, Math.round(w.innerHeight - top + 8)) + 'px');
  };
  Client.prototype.quietSoon = function () {
    var el = this.el, self = this;
    clearTimeout(this.quietT);
    if (!el) return;
    if (this.state !== 'ok') { el.classList.remove('is-quiet'); return; }
    this.quietT = setTimeout(function () { if (self.state === 'ok' && !self.win.document.getElementById('le-link-notes')) el.classList.add('is-quiet'); }, 4000);
  };
  Client.prototype.show = function (state, msg, detail) {
    /* Once the server has said goodbye nothing may write over that message (an update still being applied finishes after it). */
    if (this.dead && this.byeShown) return;
    if (this.dead) this.byeShown = true;
    this.state = state;
    if (!this.el) return;
    this.el.setAttribute('data-s', state);
    this.el.classList.remove('is-quiet', 'is-full');
    /* On a phone the message is what matters in an error or warning: the file name would take its room (it stays in the tooltip). */
    var narrow = false;
    try { narrow = this.win.innerWidth < 768 && (state === 'error' || state === 'warn'); } catch (e) {}
    this.el.querySelector('.msg').textContent = (this.name && !narrow ? this.name + ' · ' : '') + msg;
    this.el.title = (this.name ? this.name + ' · ' : '') + (detail || msg);
    this.place();
    this.quietSoon();
  };
  Client.prototype.toggleNotes = function () {
    var doc = this.win.document, self = this;
    var box = doc.getElementById('le-link-notes');
    if (box) { box.remove(); return; }
    box = doc.createElement('div');
    box.id = 'le-link-notes';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Notes for the agent');
    box.innerHTML = '<ul></ul><label for="le-link-note-text" style="font-weight:600">Note for the agent</label><textarea id="le-link-note-text" maxlength="2000" placeholder="e.g. make this warmer"></textarea>' +
      '<div class="row"><button type="button" data-act="close">Close</button><button type="button" class="primary" data-act="pin">Pin note</button></div>';
    doc.body.appendChild(box);
    this.renderNotes();
    box.querySelector('[data-act=close]').onclick = function () { box.remove(); };
    box.querySelector('[data-act=pin]').onclick = function () {
      var ta = box.querySelector('textarea');
      var t = ta.value.trim();
      if (!t) { ta.focus(); return; }
      var c = self.c();
      var sel = c.scene && c.scene.selection ? c.scene.selection() : [];
      self.addNote(t, sel && sel[0]).then(function () { ta.value = ''; }, function (e) { self.show('error', 'Could not pin the note: ' + (e && e.message || e)); });
    };
    box.querySelector('textarea').focus();
  };
  Client.prototype.renderNotes = function () {
    var box = this.win.document.getElementById('le-link-notes');
    if (!box) return;
    var ul = box.querySelector('ul');
    ul.textContent = '';
    (this.notes || (this.base && this.base.notes) || []).forEach(function (n) {
      var li = document.createElement('li');
      if (n.status === 'done') li.className = 'done';
      li.textContent = (n.layer ? '[' + n.layer + '] ' : '') + n.text + (n.reply ? '. Reply: ' + n.reply : '');
      ul.appendChild(li);
    });
  };

  return core;
});

/* JustEdit mini apps: the shared core (docs/MINIAPPS.md).
   A mini app makes printable pages from a few settings: a calendar, a worksheet, a question paper. Each app is one file
   under assets/js/mini/<id>.js that calls LE.mini.define({ id, defaults, templates, controls, render }). Its render()
   returns real page elements sized in millimetres (ordinary HTML and CSS, so every script and language sets correctly and
   the browser prints sharp text). The studio (le-mini-studio.js) draws the library, the settings and the downloads from
   the definition, so an app file has no interface code of its own.
   No network beyond this site's own files. Nothing leaves the device. ES2018. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.mini) return;
  var doc = global.document;

  var ROOT = (function () {
    var s = doc && doc.currentScript && doc.currentScript.src || '';
    var i = s.indexOf('assets/js/');
    return i >= 0 ? s.slice(0, i) : '../';
  })();

  /* The catalogue. `slug` is the page (/<slug>/). Keep in step with scripts/build-mini.js, which reads this list. */
  var APPS = [
    { id: 'calendar', slug: 'calendar-maker', name: 'Calendar maker', line: 'Monthly, yearly and photo calendars to print', keywords: 'calendar maker printable monthly yearly photo wall desk 2027 holidays planner' },
    { id: 'worksheet', slug: 'worksheet-maker', name: 'Worksheet maker', line: 'Maths, handwriting and practice sheets with answer keys', keywords: 'worksheet maker maths addition subtraction multiplication tables handwriting tracing practice answer key teacher homework' },
    { id: 'questionpaper', slug: 'question-paper-maker', name: 'Question paper maker', line: 'Exam and test papers with sections, marks and an answer key', keywords: 'question paper maker exam test paper generator school format marks sections mcq answer key unit test' },
    { id: 'timetable', slug: 'timetable-maker', name: 'Timetable maker', line: 'Class timetables, weekly schedules and exam date sheets', keywords: 'timetable maker class schedule school weekly routine exam date sheet study time table periods' },
    { id: 'flashcards', slug: 'flashcard-maker', name: 'Flashcard maker', line: 'Print-and-cut flashcards with a front and a back', keywords: 'flashcard maker flash cards printable vocabulary revision study cards double sided alphabet numbers' },
    { id: 'puzzle', slug: 'word-search-maker', name: 'Word search and puzzle maker', line: 'Word searches, crosswords, sudoku and mazes with solutions', keywords: 'word search maker puzzle crossword sudoku maze word scramble generator printable solution' },
    { id: 'bingo', slug: 'bingo-card-maker', name: 'Bingo card maker', line: 'A different card for every player, from your own words', keywords: 'bingo card maker generator printable classroom bingo cards custom words numbers tambola housie call sheet' },
    { id: 'planner', slug: 'planner-maker', name: 'Planner maker', line: 'Daily, weekly and habit planners to print', keywords: 'planner maker daily weekly monthly habit tracker to do list meal planner study planner printable' },
    { id: 'reportcard', slug: 'report-card-maker', name: 'Report card maker', line: 'Report cards with grades, attendance and remarks', keywords: 'report card maker progress report marksheet grades school student result card template' }
  ];
  function app(key) { for (var i = 0; i < APPS.length; i++) if (APPS[i].id === key || APPS[i].slug === key) return APPS[i]; return null; }

  /* ---------- small helpers ---------- */
  function el(tag, cls, text) { var n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = String(text); return n; }
  var SVGNS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, kids) {
    var n = doc.createElementNS(SVGNS, tag), k;
    if (attrs) for (k in attrs) if (Object.prototype.hasOwnProperty.call(attrs, k) && attrs[k] != null) n.setAttribute(k, String(attrs[k]));
    if (kids) kids.forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function hash(s) { s = String(s == null ? '' : s); var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  /* rng(seed) → a function giving the same 0..1 sequence for the same seed. Never use Math.random() in render. */
  function rng(seed) {
    var a = (num(seed, 1) >>> 0) || 1;
    return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function shuffle(list, rnd) { var a = list.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function pick(list, rnd) { return list[Math.floor(rnd() * list.length) % list.length]; }

  /* ---------- colour ---------- */
  function hex(c) { var m = /^#?([0-9a-f]{6})$/i.exec(String(c == null ? '' : c).trim()); return m ? '#' + m[1].toUpperCase() : null; }
  function rgb(c) { c = hex(c) || '#000000'; return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
  function toHex(r, g, b) { function h(v) { v = Math.round(clamp(v, 0, 255)).toString(16); return v.length < 2 ? '0' + v : v; } return ('#' + h(r) + h(g) + h(b)).toUpperCase(); }
  function mix(a, b, t) { var x = rgb(a), y = rgb(b); return toHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t); }
  function lighten(c, t) { return mix(c, '#FFFFFF', t); }
  function darken(c, t) { return mix(c, '#000000', t); }
  function lum(c) { var v = rgb(c).map(function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  /* readable(bg) → the ink that reads best on it (dark ink unless the backdrop is dark). */
  function readable(bg, dark, light) { dark = dark || '#16131C'; light = light || '#FFFFFF'; return contrast(bg, dark) >= contrast(bg, light) ? dark : light; }

  /* ---------- dates (local time, no time zones) ---------- */
  function date(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? d : null;
  }
  function iso(d) { function p(v) { return v < 10 ? '0' + v : '' + v; } return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
  function today() { return iso(new Date()); }
  function locale(l) { try { return Intl.DateTimeFormat.supportedLocalesOf([l || 'en']).length ? (l || 'en') : 'en'; } catch (e) { return 'en'; } }
  /* monthNames('en', 'long' | 'short') → 12 names. dayNames('en', 'long' | 'short' | 'narrow', weekStart 0 = Sunday … 6) → 7 names from weekStart. */
  function monthNames(l, style) { var f = new Intl.DateTimeFormat(locale(l), { month: style || 'long' }), out = []; for (var i = 0; i < 12; i++) out.push(f.format(new Date(2024, i, 1))); return out; }
  function dayNames(l, style, weekStart) { var f = new Intl.DateTimeFormat(locale(l), { weekday: style || 'short' }), out = []; for (var i = 0; i < 7; i++) out.push(f.format(new Date(2024, 0, 7 + ((weekStart || 0) + i) % 7))); return out; }

  /* ---------- paper ---------- */
  var PAPERS = {
    a4: { name: 'A4', w: 210, h: 297 },
    letter: { name: 'US Letter', w: 215.9, h: 279.4 },
    a5: { name: 'A5', w: 148, h: 210 },
    a3: { name: 'A3', w: 297, h: 420 },
    legal: { name: 'US Legal', w: 215.9, h: 355.6 }
  };
  /* paper(spec) → { id, name, w, h, landscape } in millimetres, from spec.paper and spec.orientation. */
  function paper(spec) {
    var id = spec && PAPERS[spec.paper] ? spec.paper : 'a4', p = PAPERS[id], land = !!spec && spec.orientation === 'landscape';
    return { id: id, name: p.name, w: land ? p.h : p.w, h: land ? p.w : p.h, landscape: land };
  }
  function page(pp, o) {
    o = o || {};
    var n = el('section', 'mp-page' + (o.cls ? ' ' + o.cls : ''));
    n.style.setProperty('--mp-w', String(pp.w));
    n.style.setProperty('--mp-h', String(pp.h));
    n.setAttribute('data-paper', pp.id);
    if (o.pad != null) n.style.setProperty('--mp-pad', (Array.isArray(o.pad) ? o.pad : [o.pad]).map(function (v) { return num(v, 12) + 'mm'; }).join(' '));
    if (hex(o.bg)) n.style.setProperty('--mp-paper', hex(o.bg));
    if (hex(o.accent)) n.style.setProperty('--mp-accent', hex(o.accent));
    if (o.label) n.setAttribute('aria-label', String(o.label));
    return n;
  }

  /* ---------- measuring: pages are laid out off screen at their real size ---------- */
  var box = null;
  function sandbox() {
    if (!box || !box.isConnected) {
      box = el('div', 'mp-sandbox');
      box.setAttribute('aria-hidden', 'true');
      box.style.cssText = 'position:absolute;left:-100000px;top:0;visibility:hidden;pointer-events:none;contain:layout style;';
      doc.body.appendChild(box);
    }
    return box;
  }
  function over(b) { return b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1; }
  /* flow({ blocks, make, max }) → pages. Puts each block (an element that must not be split) into the current page's body
     and starts a new page when the body overflows. make(n) → { page, body } builds page n (0-based); the body needs a fixed
     height (in a .mp-page it is the flex child with class mp-body). A block with data-keep-next stays with the block after
     it (headings); data-break="before" starts a new page. Returns the page elements; `.truncated` is true when max was hit. */
  function flow(o) {
    var host = sandbox(), made = [], cur = null, max = clamp(num(o.max, 60), 1, 200), cut = false;
    function next() { cur = o.make(made.length); made.push(cur); if (cur.page.parentNode !== host) host.appendChild(cur.page); }
    /* max counts pages, not make() calls: a two-column page is made twice. */
    function full() { var seen = []; made.forEach(function (m) { if (seen.indexOf(m.page) < 0) seen.push(m.page); }); return seen.length >= max && (!o.columns || made.length >= max * o.columns); }
    function onlyKeeps(b) { for (var i = 0; i < b.children.length; i++) if (!b.children[i].hasAttribute('data-keep-next')) return false; return true; }
    next();
    var blocks = o.blocks || [];
    for (var i = 0; i < blocks.length; i++) {
      var blk = blocks[i];
      if (!blk) continue;
      if (blk.getAttribute('data-break') === 'before' && cur.body.children.length) { if (full()) { cut = true; break; } next(); }
      cur.body.appendChild(blk);
      if (!over(cur.body) || cur.body.children.length < 2) continue;
      cur.body.removeChild(blk);
      if (onlyKeeps(cur.body)) { cur.body.appendChild(blk); continue; }       /* a heading and one block too tall for a page: keep them together */
      if (full()) { cut = true; break; }
      var carry = [blk], last;
      while ((last = cur.body.lastElementChild) && last.hasAttribute('data-keep-next')) { cur.body.removeChild(last); carry.unshift(last); }
      next();
      for (var k = 0; k < carry.length; k++) cur.body.appendChild(carry[k]);
    }
    /* make(n) may hand out a second body on the page it made last (two columns), so each page is listed once. */
    var pages = [];
    made.forEach(function (m) { if (pages.indexOf(m.page) < 0) pages.push(m.page); });
    pages.truncated = cut;
    return pages;
  }
  /* fitText(node, maxPt, minPt) → the size used. Shrinks the font of a mounted node until it fits its own box. */
  function fitText(node, maxPt, minPt) {
    var hi = num(maxPt, 24), lo = num(minPt, 6), s = hi;
    node.style.fontSize = s + 'pt';
    for (var i = 0; i < 40 && s > lo && over(node); i++) { s = Math.max(lo, Math.round((s - Math.max(0.5, s * 0.06)) * 10) / 10); node.style.fontSize = s + 'pt'; }
    return s;
  }

  /* ---------- fonts ---------- */
  var fontJobs = {};
  /* font(family, weight, italic) resolves once the face can be measured and drawn. It never rejects: an unknown family or a
     failed load leaves the fallback in the stack, so the page still draws. */
  function font(family, weight, italic) {
    weight = weight || 400;
    var key = family + '|' + weight + '|' + (italic ? 1 : 0);
    if (fontJobs[key]) return fontJobs[key];
    var job = Promise.resolve();
    if (LE.fonts && typeof LE.fonts.load === 'function') job = job.then(function () { return LE.fonts.load(family, { weights: [weight], italic: !!italic }); }).catch(function () {});
    job = job.then(function () {
      if (!doc.fonts || !doc.fonts.load) return null;
      return doc.fonts.load((italic ? 'italic ' : '') + weight + ' 24px "' + family + '"', 'Ag').catch(function () {});
    }).then(function () { return true; });
    fontJobs[key] = job;
    return job;
  }

  /* ---------- pictures a spec can use (the "image" control) ----------
     A spec holds a key, never the picture: 'sample:<name>' (assets/photos/collage/<name>.jpg) or 'pic:<id>' for a photo the
     person chose. The studio keeps chosen photos on this device and hands their URLs to images.set(). */
  var pics = {}, picN = 0;
  var images = {
    put: function (url, key) { key = key || 'pic:' + Date.now().toString(36) + (++picN); pics[key] = String(url); return key; },
    set: function (key, url) { if (url) pics[key] = String(url); else delete pics[key]; },
    url: function (key) {
      key = String(key || '');
      var m = /^sample:([a-z0-9-]{1,40})$/.exec(key);
      if (m) return ROOT + 'assets/photos/collage/' + m[1] + '.jpg';
      return pics[key] || null;
    },
    keys: function () { return Object.keys(pics); }
  };

  /* ---------- registry ---------- */
  var defs = {}, jobs = {}, cssJobs = {};
  function ensureCss(path) {
    if (cssJobs[path]) return cssJobs[path];
    cssJobs[path] = new Promise(function (resolve) {
      var have = doc.querySelector('link[rel="stylesheet"][href$="' + path + '"]');
      if (have) { if (have.sheet) resolve(); else { have.addEventListener('load', resolve); have.addEventListener('error', resolve); } return; }
      var l = el('link'); l.rel = 'stylesheet'; l.href = ROOT + path;
      l.onload = resolve; l.onerror = resolve;
      doc.head.appendChild(l);
    });
    return cssJobs[path];
  }
  function define(def) {
    /* dev: true lets a test fixture register under an id that is not in the catalogue. */
    if (!def || !(app(def.id) || (def.dev && /^[a-z][a-z0-9-]{1,39}$/.test(def.id || '')))) throw new Error('LE.mini.define: unknown app id ' + (def && def.id));
    if (!def.defaults || typeof def.render !== 'function' || !def.controls || !Array.isArray(def.templates)) throw new Error('LE.mini.define(' + def.id + '): needs defaults, templates, controls and render');
    def.name = def.name || (app(def.id) || { name: def.id }).name;
    defs[def.id] = def;
    return def;
  }
  function get(id) { return defs[id] || null; }
  /* load(id) → Promise<def>: the app's file and its stylesheet, once. */
  function load(id) {
    if (jobs[id]) return jobs[id];
    if (!app(id) && !defs[id]) return Promise.reject(new Error('There is no mini app called ' + id));
    jobs[id] = ensureCss('assets/css/mini-pages.css').then(function () {
      if (defs[id]) return null;
      return new Promise(function (resolve, reject) {
        var s = el('script'); s.src = ROOT + 'assets/js/mini/' + id + '.js'; s.async = true;
        s.onload = resolve; s.onerror = function () { reject(new Error('That mini app did not load.')); };
        doc.head.appendChild(s);
      });
    }).then(function () {
      var def = defs[id];
      if (!def) throw new Error('assets/js/mini/' + id + '.js did not call LE.mini.define');
      return def.css ? ensureCss(def.css).then(function () { return def; }) : def;
    });
    jobs[id].catch(function () { delete jobs[id]; });
    return jobs[id];
  }

  /* ---------- the spec: plain JSON, kept to the shape of the defaults ---------- */
  var MAX_TEXT = 6000, MAX_ITEMS = 400;
  function str(v, cap) { return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F‪-‮⁦-⁩]/g, '').slice(0, cap || MAX_TEXT); }
  function shape(def, path, dflt) { return def.shapes && def.shapes[path] !== undefined ? def.shapes[path] : (Array.isArray(dflt) && dflt.length ? dflt[0] : undefined); }
  function cleanValue(def, path, dflt, v) {
    if (Array.isArray(dflt)) {
      var tpl = shape(def, path, dflt), list = Array.isArray(v) ? v : dflt, cap = (def.maxItems && def.maxItems[path]) || MAX_ITEMS;
      if (tpl === undefined) tpl = '';
      return list.slice(0, cap).map(function (item) { return cleanValue(def, path + '[]', tpl, item === undefined ? tpl : item); })
        .filter(function (item) { return item !== undefined; });
    }
    if (dflt && typeof dflt === 'object') {
      var out = {}, src = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
      Object.keys(dflt).forEach(function (k) { out[k] = cleanValue(def, path ? path + '.' + k : k, dflt[k], Object.prototype.hasOwnProperty.call(src, k) ? src[k] : dflt[k]); });
      return out;
    }
    if (typeof dflt === 'number') return num(v, dflt);
    if (typeof dflt === 'boolean') return v === true || v === false ? v : dflt;
    if (typeof dflt === 'string') {
      if (hex(dflt) && dflt.charAt(0) === '#') return hex(v) || dflt;
      return typeof v === 'string' || typeof v === 'number' ? str(v) : dflt;
    }
    return dflt;
  }
  function controls(def, spec) { try { return (typeof def.controls === 'function' ? def.controls(spec) : def.controls) || []; } catch (e) { return []; } }
  /* clean(def, spec) → a full, safe spec: only the keys in defaults, each of its default's type; numbers held to their
     control's range, choices to their options; then the app's own clean(spec) for anything that depends on two keys. */
  function clean(def, spec) {
    var s = cleanValue(def, '', clone(def.defaults), spec && typeof spec === 'object' ? spec : {});
    controls(def, s).forEach(function (c) {
      if (!c || !Object.prototype.hasOwnProperty.call(s, c.id)) return;
      if ((c.type === 'range' || c.type === 'number') && typeof s[c.id] === 'number') s[c.id] = clamp(s[c.id], num(c.min, -1e9), num(c.max, 1e9));
      if (c.type === 'select' && Array.isArray(c.options) && !c.options.some(function (o) { return o[0] === s[c.id]; })) s[c.id] = def.defaults[c.id];
    });
    if (Object.prototype.hasOwnProperty.call(s, 'paper') && !PAPERS[s.paper]) s.paper = PAPERS[def.defaults.paper] ? def.defaults.paper : 'a4';
    if (typeof def.clean === 'function') s = def.clean(s) || s;
    return s;
  }
  function templateSpec(def, id) {
    var t = (def.templates || []).filter(function (x) { return x.id === id; })[0];
    var s = clone(def.defaults);
    if (t && t.spec) Object.keys(t.spec).forEach(function (k) { if (Object.prototype.hasOwnProperty.call(s, k)) s[k] = clone(t.spec[k]); });
    return clean(def, s);
  }

  /* ---------- render ---------- */
  /* render(id, spec, opts) → Promise<{ def, spec, paper, pages, truncated }>. pages are detached .mp-page elements, ready to
     be shown, printed or drawn to a picture. opts.fast: a slider is being dragged. opts.thumb: only the first page is wanted. */
  function render(id, spec, opts) {
    opts = opts || {};
    return load(id).then(function (def) {
      var s = clean(def, spec), pp = paper(s), cut = false;
      var cls = 'mp-' + def.id;
      var env = {
        paper: pp, fast: !!opts.fast, thumb: !!opts.thumb, maxPages: opts.thumb ? 1 : clamp(num(def.maxPages, 60), 1, 200), M: api, el: el, svg: svg,
        page: function (o) { o = o || {}; var n = page(pp, { cls: cls + (o.cls ? ' ' + o.cls : ''), pad: o.pad, bg: o.bg, accent: o.accent || s.accent, label: o.label }); return n; },
        /* body(page) → the page's flowing area (a flex child that takes the room left by what was added before it). */
        body: function (pg, c) { var b = el('div', 'mp-body' + (c ? ' ' + c : '')); pg.appendChild(b); return b; },
        flow: function (o) { var r = flow({ blocks: o.blocks, make: o.make, max: Math.min(num(o.max, env.maxPages), env.maxPages) }); if (r.truncated) cut = true; return r; },
        mount: function (node) { sandbox().appendChild(node); return node; },
        fit: fitText,
        image: function (key) { return images.url(key); },
        rng: function (salt) { return rng((num(s.seed, 1) + hash(salt == null ? '' : salt)) >>> 0); }
      };
      var faces = (typeof def.fonts === 'function' ? def.fonts(s) : def.fonts) || [];
      return Promise.all(faces.map(function (f) { return font(f[0], f[1], f[2]); })).then(function () {
        return def.render(s, env);
      }).then(function (pages) {
        pages = (pages || []).filter(function (p) { return p && p.nodeType === 1; });
        if (pages.length > env.maxPages) {
          pages.slice(env.maxPages).forEach(function (p) { if (p.parentNode) p.parentNode.removeChild(p); });   /* never left behind in the measuring area */
          pages = pages.slice(0, env.maxPages); cut = true;
        }
        pages.forEach(function (p, i) { if (p.parentNode) p.parentNode.removeChild(p); p.setAttribute('data-page', String(i + 1)); });
        return { def: def, spec: s, paper: pp, pages: pages, truncated: cut };
      });
    });
  }

  var api = LE.mini = {
    APPS: APPS, app: app, root: ROOT, PAPERS: PAPERS,
    define: define, get: get, load: load, controls: controls, clean: clean, templateSpec: templateSpec, render: render,
    paper: paper, page: page, flow: flow, fitText: fitText, sandbox: sandbox, over: over, font: font, images: images, ensureCss: ensureCss,
    el: el, svg: svg, clamp: clamp, num: num, clone: clone, hash: hash, rng: rng, shuffle: shuffle, pick: pick, str: str,
    hex: hex, rgb: rgb, toHex: toHex, mix: mix, lighten: lighten, darken: darken, lum: lum, contrast: contrast, readable: readable,
    date: date, iso: iso, today: today, monthNames: monthNames, dayNames: dayNames
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

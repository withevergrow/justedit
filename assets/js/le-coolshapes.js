/* JustEdit: Cool shapes (Elements → "Cool shapes — Grainy" and "Cool shapes — Solid"). Loads on demand through le-studio-lazy.js
   (id "coolshapes"); nothing here runs on first paint and none of the data is precached. Licence: MIT, docs/licenses/illustrations.md.
   The files are Coolshapes by Vijay Verma as published (blurred colour blobs behind an alpha mask; the Grainy set adds an feTurbulence
   film-grain overlay). tools/coolshapes/build.js writes the manifest, assets/data/illustrations/coolshapes/sets.json.

   LE.coolshapes.list({ set, fam, q, limit }) → Promise<items>     set: 'grainy' | 'solid'; fam: ellipse, flower, ...
   LE.coolshapes.load(id)                       → Promise<svg text>  colours tagged: data-c="n" on each part, data-cs="#a #b ..." on the root
   LE.coolshapes.colors(svg)                    → ['#rrggbb', ...]   the distinct editable colours, in order
   LE.coolshapes.recolor(svg, { 0: '#hex' })    → svg text           by colour number; the grain, mask and blur are never touched
   LE.coolshapes.applyPalette(svg, palette)     → svg text           lightest to lightest, darkest to darkest, so the shape keeps its depth
   LE.coolshapes.palettes                       → 10 curated palettes ({ id, name, colors: [5 hex, dark to light] })

   The art is a few coloured blobs; "editable colours" are the distinct fills and gradient stops that paint them. White backdrop,
   mask, clip and the grey grain layer are not colours the person edits, so recolouring never removes the grain. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  if (LE.coolshapes && LE.coolshapes.__ready) return;
  var BASE = 'assets/data/illustrations/coolshapes/';
  var PREFIX = 'cshape:';

  function root() { return document.documentElement.getAttribute('data-root') || ''; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- Manifest ---------- */
  var manifestP = null, manifest = null, byId = {};
  function loadManifest() {
    if (manifestP) return manifestP;
    manifestP = fetch(root() + BASE + 'sets.json').then(function (r) {
      if (!r.ok) throw new Error('cool shapes index ' + r.status);
      return r.json();
    }).then(function (m) {
      manifest = m; byId = {};
      m.items.forEach(function (it) { byId[it.id] = it; it._w = it.tags.concat(tokens(it.title)); });
      return m;
    }).catch(function (e) { manifestP = null; throw e; });
    return manifestP;
  }
  function tokens(s) { return String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean); }
  function matches(it, qw) {
    return qw.every(function (w) { return it._w.some(function (t) { return t === w || (w.length > 1 && t.indexOf(w) === 0); }); });
  }
  function list(o) {
    o = o || {};
    return loadManifest().then(function (m) {
      var qw = tokens(o.q);
      var items = m.items.filter(function (it) { return (!o.set || it.set === o.set) && (!o.fam || it.fam === o.fam) && (!qw.length || matches(it, qw)); });
      items.sort(function (a, b) { return (a.set === b.set ? 0 : a.set < b.set ? -1 : 1) || (a.fam === b.fam ? a.n - b.n : (a.fam < b.fam ? -1 : 1)); });
      return o.limit ? items.slice(0, o.limit) : items;
    });
  }

  /* ---------- Files and colour tagging ---------- */
  function hex6(v) {
    v = String(v || '').trim().toLowerCase();
    if (/^#[0-9a-f]{3}$/.test(v)) return '#' + v.slice(1).split('').map(function (c) { return c + c; }).join('');
    return /^#[0-9a-f]{6}([0-9a-f]{2})?$/.test(v) ? v.slice(0, 7) : '';
  }
  function lum(h) { return 0.2126 * parseInt(h.slice(1, 3), 16) + 0.7152 * parseInt(h.slice(3, 5), 16) + 0.0722 * parseInt(h.slice(5, 7), 16); }
  function parse(svg) {
    var doc;
    try { doc = new DOMParser().parseFromString(String(svg || ''), 'image/svg+xml'); } catch (e) { return null; }
    var r = doc.documentElement;
    return r && !/parsererror/i.test(r.nodeName) ? doc : null;
  }
  function ser(doc) { try { return new XMLSerializer().serializeToString(doc); } catch (e) { return ''; } }
  function paintAttr(el) { return el.localName === 'stop' ? 'stop-color' : 'fill'; }
  /* Is this node one of the colours that paint the shape? Not the mask, the clip, the white backdrop or the grey grain layer. */
  function editable(el) {
    var n = el.localName;
    if (n === 'svg' || n === 'mask' || n === 'clipPath') return '';
    var h = hex6(el.getAttribute(paintAttr(el)));
    if (!h) return '';
    for (var p = el.parentNode; p && p.nodeType === 1; p = p.parentNode) {
      var pn = p.localName;
      if (pn === 'mask' || pn === 'clipPath') return '';
      if (/mix-blend-mode/.test(p.getAttribute('style') || '')) return '';
    }
    var par = el.parentNode;
    if (n === 'path' && h === '#ffffff' && par && par.getAttribute && par.getAttribute('mask') && par.firstElementChild === el) return '';
    return h;
  }
  function tag(svg) {
    var doc = parse(svg);
    if (!doc) return svg;
    var seen = {}, order = [];
    Array.prototype.forEach.call(doc.getElementsByTagName('*'), function (el) {
      var h = editable(el);
      if (!h) return;
      if (seen[h] == null) { seen[h] = order.length; order.push(h); }
      el.setAttribute('data-c', String(seen[h]));
    });
    doc.documentElement.setAttribute('data-cs', order.join(' '));
    return ser(doc) || svg;
  }
  function colors(svg) {
    var m = /\sdata-cs="([^"]*)"/.exec(String(svg || '').slice(0, 1200));
    return m && m[1] ? m[1].split(' ').filter(Boolean) : [];
  }
  function recolor(svg, map) {
    var want = {}, any = false;
    Object.keys(map || {}).forEach(function (k) { var h = hex6(map[k]); if (h && /^\d+$/.test(k)) { want[k] = h; any = true; } });
    if (!any) return String(svg || '');
    var doc = parse(svg);
    if (!doc) return String(svg || '');
    var cur = colors(svg);
    Array.prototype.forEach.call(doc.querySelectorAll('[data-c]'), function (el) {
      var k = el.getAttribute('data-c');
      if (want[k]) el.setAttribute(paintAttr(el), want[k]);
    });
    Object.keys(want).forEach(function (k) { if (cur[k] != null) cur[k] = want[k]; });
    doc.documentElement.setAttribute('data-cs', cur.join(' '));
    return ser(doc) || String(svg || '');
  }
  /* Palette → colour map: the shape's colours ranked dark to light take the palette's colours ranked the same way. */
  function paletteMap(svg, pal) {
    var cur = colors(svg), pc = pal.colors.slice().sort(function (a, b) { return lum(a) - lum(b); });
    var idx = cur.map(function (_, i) { return i; }).sort(function (a, b) { return lum(cur[a]) - lum(cur[b]); });
    var map = {};
    idx.forEach(function (ci, rank) { map[ci] = pc[idx.length === 1 ? Math.floor(pc.length / 2) : Math.round(rank * (pc.length - 1) / (idx.length - 1))]; });
    return map;
  }
  function applyPalette(svg, pal) { return recolor(svg, paletteMap(svg, pal)); }

  var cache = {}, cacheKeys = [];
  function urlOf(it) { return root() + BASE + it.file; }
  function load(id) {
    id = String(id || '').replace(PREFIX, '');
    if (cache[id]) return Promise.resolve(cache[id]);
    return loadManifest().then(function () {
      var it = byId[id];
      if (!it) throw new Error('Unknown cool shape ' + id);
      return fetch(urlOf(it)).then(function (r) { if (!r.ok) throw new Error('cool shape ' + r.status); return r.text(); });
    }).then(function (t) {
      t = tag(t.replace(/\swidth="400"\s+height="400"/, ''));
      cache[id] = t; cacheKeys.push(id);
      if (cacheKeys.length > 30) delete cache[cacheKeys.shift()];
      return t;
    });
  }

  /* ---------- Palettes: five colours, dark to light ---------- */
  var PALETTES = [
    ['ocean', 'Ocean', '#0b2e6b', '#1565c0', '#1fa2d6', '#4dd0c8', '#c7f2ee'], ['sunset', 'Sunset', '#5b1a4a', '#c2306b', '#ff6a3d', '#ffb347', '#ffe9a8'],
    ['candy', 'Candy', '#ff5fa2', '#b28dff', '#7fd8ff', '#ff9ccf', '#fff0f7'], ['forest', 'Forest', '#0e3b2b', '#1f6f4a', '#4fa66a', '#a8d672', '#eef7c9'],
    ['mono', 'Mono', '#111111', '#3a3a3a', '#7a7a7a', '#bdbdbd', '#f2f2f2'], ['neon', 'Neon', '#12002b', '#7a00ff', '#ff00c8', '#00f0ff', '#c6ff00'],
    ['pastel', 'Pastel', '#cdb4ff', '#ffc8dd', '#bde0fe', '#b9f3d0', '#fff1b8'], ['earth', 'Earth', '#3d2b1f', '#8a5a35', '#c68b59', '#a3a380', '#efe3cc'],
    ['berry', 'Berry', '#3b0a45', '#8e1b6e', '#d62f85', '#ff7aa8', '#ffd1e0'], ['citrus', 'Citrus', '#ff8a00', '#ffc400', '#d4e157', '#66bb6a', '#fff9c4']
  ].map(function (p) { return { id: p[0], name: p[1], colors: p.slice(2) }; });

  var api = {
    __ready: true, PREFIX: PREFIX, palettes: PALETTES,
    list: list, load: load, ready: loadManifest, colors: colors, recolor: recolor, applyPalette: applyPalette, paletteMap: paletteMap,
    item: function (id) { return byId[String(id || '').replace(PREFIX, '')] || null; },
    url: urlOf, families: function () { return manifest ? manifest.families : []; }, sets: function () { return manifest ? manifest.sets : []; },
    credit: function () { return manifest ? manifest.credit : 'Coolshapes by Vijay Verma, MIT licence.'; }
  };
  LE.coolshapes = api;

  /* ===================================================================================================================
     Studio UI. Everything below needs the studio's panels; headless callers stop here.
     =================================================================================================================== */
  var P = window.LEStudioPanels;
  if (!P) return;
  var H = P._hooks = P._hooks || {};
  var ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.2c3.4 0 4.6 2.6 6.6 4.4 2 1.8 2.8 4.4 1.2 7.2-1.6 2.8-4.4 5.6-8 5.6s-6.8-2.4-7.6-6S5.6 7 8.4 5C9.6 4.1 10.6 3.2 12 3.2z"/><path d="M9 11c1.6-1.4 3.6-1.4 6 .4"/></svg>';

  function isCS(l) { return !!l && l.type === 'svg' && String(l.assetId || '').indexOf(PREFIX) === 0; }

  function addShape(c, it) {
    return load(it.id).then(function (svg) {
      var id = c.addSvg(PREFIX + it.id, null, { markup: svg, name: it.title, size: 360 });
      if (id) c.toast('Added “' + it.title + '”.', { action: { label: 'Colours', fn: function () { c.openPanel('edit'); } } });
      return id;
    }).catch(function () { c.toast('That shape did not download. Check your connection and try again.'); return null; });
  }

  /* The browser for one set: search, a chip per family, a lazy grid. */
  function browser(c, host, setId) {
    var st = { fam: '', q: '', items: [], shown: 0, token: 0 };
    var wrap = c.h('<div class="il-browser cg-browser"></div>');
    var search = c.h('<div class="sx-search il-search"><span class="il-search-ic">' + c.ic('search') + '</span><input type="search" data-le-help="cshape.search" placeholder="Search shapes: star, flower, moon" aria-label="Search cool shapes" autocomplete="off" spellcheck="false"></div>');
    var input = search.querySelector('input');
    var chips = c.h('<div class="il-chips" role="group" aria-label="Shape families"></div>');
    var note = c.h('<p class="il-credit" role="note"></p>');
    var count = c.h('<p class="il-count" aria-live="polite"></p>');
    var grid = c.h('<div class="il-grid cg-grid" role="list"></div>');
    var sentinel = c.h('<div class="il-more" aria-hidden="true"></div>');
    [search, chips, note, count, grid, sentinel].forEach(function (n) { wrap.appendChild(n); });
    host.appendChild(wrap);
    var io = null;
    note.textContent = 'Pick a shape, then change its colours in one tap. ';
    var a = document.createElement('a'); a.href = 'https://github.com/realvjy/coolshap.es'; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = 'Coolshapes, MIT';
    note.appendChild(a);

    function chip(id, label) {
      var b = c.h('<button type="button" class="il-chip" aria-pressed="false" data-fam="' + esc(id) + '">' + esc(label) + '</button>');
      b.onclick = function () { st.fam = id; sync(); run(); };
      return b;
    }
    function sync() { Array.prototype.forEach.call(chips.querySelectorAll('.il-chip'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-fam') === st.fam ? 'true' : 'false'); }); }
    function tile(it) {
      var b = c.h('<button type="button" class="il-tile cg-tile is-skel" role="listitem" aria-label="' + esc(it.title) + '" title="' + esc(it.title) + '"><img alt="" decoding="async"></button>');
      b._it = it; b.draggable = false;
      b.onclick = function () { addShape(c, it); };
      return b;
    }
    function show(t) {
      var img = t.querySelector('img');
      if (!img || img.getAttribute('src')) return;
      img.onload = function () { t.classList.remove('is-skel'); };
      img.onerror = function () { t.classList.remove('is-skel'); t.classList.add('is-bad'); };
      img.src = urlOf(t._it);
    }
    function ensureIO() {
      if (io || !('IntersectionObserver' in window)) return;
      io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (!e.isIntersecting) return;
          if (e.target === sentinel) { more(); return; }
          io.unobserve(e.target); show(e.target);
        });
      }, { root: null, rootMargin: '240px 0px' });
    }
    function more() {
      var end = Math.min(st.items.length, st.shown + 24);
      ensureIO();
      for (var i = st.shown; i < end; i++) { var t = tile(st.items[i]); grid.appendChild(t); if (io) io.observe(t); else show(t); }
      st.shown = end;
      sentinel.hidden = st.shown >= st.items.length;
      if (io) { io.unobserve(sentinel); if (!sentinel.hidden) io.observe(sentinel); }
    }
    function run() {
      var token = ++st.token;
      list({ set: setId, fam: st.fam, q: st.q }).then(function (items) {
        if (token !== st.token || !wrap.isConnected) return;
        st.items = items; st.shown = 0; grid.innerHTML = '';
        if (!items.length) {
          count.textContent = '';
          var none = c.h('<div class="il-none"><strong>Nothing for “' + esc(st.q) + '”</strong><p>Try star, flower, moon, circle or triangle.</p></div>');
          grid.appendChild(none); sentinel.hidden = true;
          return;
        }
        count.textContent = items.length + (items.length === 1 ? ' shape' : ' shapes');
        more();
      }).catch(function () {
        if (token !== st.token) return;
        grid.innerHTML = '';
        var bad = c.h('<div class="il-none"><strong>This did not download</strong><p>Check your connection and try again.</p></div>');
        var retry = c.h('<button type="button" class="btn btn-ghost btn-sm">Try again</button>');
        retry.onclick = function () { run(); };
        bad.appendChild(retry); grid.appendChild(bad);
      });
    }
    input.addEventListener('input', c.debounce(function () { st.q = input.value.trim(); run(); }, 140));
    chips.appendChild(chip('', 'All'));
    sync(); chips.firstChild.setAttribute('aria-pressed', 'true');
    loadManifest().then(function (m) {
      var have = {};
      m.items.forEach(function (it) { if (it.set === setId) have[it.fam] = (have[it.fam] || 0) + 1; });
      m.families.forEach(function (f) { if (have[f[0]]) chips.appendChild(chip(f[0], f[1])); });
      sync();
    }).catch(function () { /* the grid shows the error */ });
    run();
    return { input: input, destroy: function () { st.token++; if (io) io.disconnect(); } };
  }

  /* ---------- Elements categories (the landing screen reads LE.elementsCategories; le-studio-lazy.js registers the tiles) ---------- */
  var cats = LE.elementsCategories = LE.elementsCategories || [];
  [['coolshapes-grainy', 'grainy', 'Cool shapes: Grainy'], ['coolshapes-solid', 'solid', 'Cool shapes: Solid']].forEach(function (d) {
    var entry = {
      id: d[0], title: d[2], icon: ICON,
      open: function (c, host) { return browser(c, host, d[1]); },
      owns: function (assetId) { return String(assetId || '').indexOf(PREFIX + d[1] + '-') === 0; },
      thumb: function (assetId) { return loadManifest().then(function () { var it = api.item(assetId); return it ? urlOf(it) : ''; }); },
      insert: function (c, assetId) { return loadManifest().then(function () { var it = api.item(assetId); return it ? addShape(c, it) : null; }); },
      search: function (q, n) {
        return list({ set: d[1], q: q, limit: n || 12 }).then(function (items) {
          return items.map(function (it) { return { id: PREFIX + it.id, name: it.title, thumb: urlOf(it), insert: function (c) { return addShape(c, it); } }; });
        });
      }
    };
    var mine = cats.filter(function (x) { return x && x.id === d[0]; })[0];
    if (mine) Object.keys(entry).forEach(function (k) { mine[k] = entry[k]; });
    else cats.push(entry);
  });
  api.open = function (c, host, setId) { return browser(c, host, setId || 'grainy'); };

  /* ---------- The Edit panel: palettes, each colour, original colours (hook "editSvg" in le-studio-panels.js) ---------- */
  function previewUrl(svg) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); }
  function editSection(c, body, l, ids) {
    if (!isCS(l)) return;
    var itemId = l.assetId.slice(PREFIX.length);
    var sec = c.ui.section('Colours');
    var sb = sec.querySelector('.sx-sec-body');
    sb.classList.add('il-colours', 'cg-colours');
    function current() { return c.L(l.id) || l; }
    var cur = colors(l.svg);
    if (!cur.length) sb.appendChild(c.h('<p class="sx-note is-muted">This shape has no colours to change. Use Effects for shadows and transparency.</p>'));

    var swatches = c.h('<div class="il-roles cg-colour-list"></div>');
    var strip = c.h('<div class="il-pals cg-pals" role="group" aria-label="Colour palettes" data-le-help="cshape.palette"></div>');
    function markPal(id) { Array.prototype.forEach.call(strip.querySelectorAll('.cg-pal'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-pal') === id ? 'true' : 'false'); }); }
    function paintAll() {
      var now = colors(current().svg);
      Array.prototype.forEach.call(swatches.querySelectorAll('.sx-swatch-btn'), function (b, i) { if (now[i]) c.paintSwatch(b.querySelector('i'), now[i]); });
    }
    cur.forEach(function (hex, i) {
      var label = 'Colour ' + (i + 1);
      var btn = c.ui.swatchBtn(hex, label, function (b) {
        c.colorPop(b, { value: colors(current().svg)[i], title: label, onChange: function (v, k) {
          var h = hex6(v);
          if (!h) return;
          var m = {}; m[i] = h;
          c.patch(ids, { svg: recolor(current().svg, m) }, k);
          c.paintSwatch(b.querySelector('i'), h);
          markPal(null);
        } });
      });
      btn.setAttribute('data-le-help', 'cshape.colours');
      swatches.appendChild(btn);
    });
    if (cur.length) sb.appendChild(swatches);

    if (cur.length) {
      /* Each palette button shows this shape painted in that palette. */
      load(itemId).then(function (orig) {
        var base = current().svg || orig;
        PALETTES.forEach(function (p) {
          var b = c.h('<button type="button" class="il-pal cg-pal" aria-pressed="false" data-pal="' + esc(p.id) + '" title="' + esc(p.name) + '" aria-label="' + esc(p.name) + '"><img alt="" width="48" height="48" src="' + esc(previewUrl(applyPalette(orig, p))) + '"><small>' + esc(p.name) + '</small></button>');
          b.onclick = function () {
            c.patch(ids, { svg: applyPalette(current().svg || base, p) });
            paintAll(); markPal(p.id);
          };
          strip.appendChild(b);
        });
      }).catch(function () { /* offline and not cached: the colour swatches still work */ });
      sb.appendChild(strip);
      var reset = c.h('<button type="button" class="btn btn-ghost btn-sm il-reset" data-le-help="cshape.reset">' + c.ic('reset') + '<span>Original colours</span></button>');
      reset.onclick = function () {
        load(itemId).then(function (svg) { c.patch(ids, { svg: svg }); if (c.S.panel === 'edit') c.renderPanel(true); });
      };
      sb.appendChild(reset);
    }
    body.appendChild(sec);

    loadManifest().then(function () {
      var it = byId[itemId];
      if (!it || !body.isConnected) return;
      body.appendChild(c.h('<p class="sx-note is-muted cg-from">' + esc(it.title) + ' · ' + esc(api.credit()) + ' Free to use, no credit needed.</p>'));
    }).catch(function () { /* offline: the rest still works */ });
  }
  (H.editSvg = H.editSvg || []).push(editSection);
})();

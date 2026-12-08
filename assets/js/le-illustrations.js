/* JustEdit: vector illustrations (Elements → Illustrations). Loads on demand through le-studio-lazy.js (id "illus"); nothing here
   runs on first paint. The packs and their licences: docs/licenses/illustrations.md. The files are built by tools/illustrations/build.js.

   LE.illus.list({ pack, group, q, tag, limit }) → Promise<items>      search by title and tags, forgives typos, knows synonyms
   LE.illus.load(id)                              → Promise<svg text>
   LE.illus.ensure(id)                            → Promise<item|null>  also for items of a lazy pack (CocoMaterial, Flowbite, Transhumans)
   LE.illus.loadPack(packId)                      → Promise<manifest>   fetches a lazy pack's own manifest once
   LE.illus.roles(idOrSvg)                        → { primary, ink, ... } the colours now (or by default)
   LE.illus.recolor(svgText, { primary: '#…' })   → svg text
   LE.illus.palettes                              → 12 curated palettes, plus "Use my brand colours" when a brand kit has colours

   A file names its colour roles itself: each shape that takes part has class="f3" (fill) or "s1" (stroke); the root's data-k lists
   key:role:shade (the lightness offset, in percent, from the role's base colour) and data-roles lists role:#base. Recolouring keeps the
   picked colour's hue and saturation and the original shade, so one tap recolours shadows and highlights too. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  if (LE.illus && LE.illus.__ready) return;
  var BASE = 'assets/data/illustrations/';
  var ROLE_LABEL = { primary: 'Main colour', accent: 'Accent', ink: 'Outlines', skin: 'Skin', leaf: 'Leaves and stems' };
  var ROLE_ORDER = ['primary', 'accent', 'leaf', 'skin', 'ink'];

  function root() { return document.documentElement.getAttribute('data-root') || ''; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- Manifest ---------- */
  var manifestP = null, manifest = null, byId = {};
  function loadManifest() {
    if (manifestP) return manifestP;
    manifestP = fetch(root() + BASE + 'index.json').then(function (r) {
      if (!r.ok) throw new Error('illustrations index ' + r.status);
      return r.json();
    }).then(function (m) {
      manifest = m;
      byId = {};
      packP = {};
      m.items.forEach(prep);
      return m;
    }).catch(function (e) { manifestP = null; throw e; });
    return manifestP;
  }
  function prep(it) {
    byId[it.id] = it;
    it._t = tokens(it.title);
    it._g = {};
    it.tags.forEach(function (t) { it._g[t] = 1; });
  }
  /* Lazy packs (CocoMaterial, Flowbite, Transhumans; tools/illustrations/build-packs.js): the main index has the pack and a few
     previews; the rest of the pack is its own small manifest, fetched only when the pack is opened, a search is typed or one of
     its items is asked for. Light on phones with little memory: nothing is fetched or kept until it is needed. */
  var packP = {};
  function loadPack(id) {
    return loadManifest().then(function (m) {
      var p = m.packs.filter(function (x) { return x.id === id; })[0];
      if (!p || !p.lazy || p._loaded) return m;
      if (!packP[id]) {
        packP[id] = fetch(root() + BASE + p.lazy).then(function (r) {
          if (!r.ok) throw new Error('illustrations pack ' + id + ' ' + r.status);
          return r.json();
        }).then(function (pm) {
          (pm.items || []).forEach(function (it) { if (!byId[it.id]) { prep(it); m.items.push(it); } });
          p._loaded = true;
          return m;
        }).catch(function (e) { delete packP[id]; throw e; });
      }
      return packP[id];
    });
  }
  function loadAllPacks() {
    return loadManifest().then(function (m) {
      return Promise.all(m.packs.filter(function (p) { return p.lazy; }).map(function (p) { return loadPack(p.id).catch(function () { return m; }); })).then(function () { return m; });
    });
  }
  /* → Promise of the item (loading its pack when it lives in a lazy one), or null */
  function ensure(id) {
    id = String(id || '').replace(/^illus:/, '');
    return loadManifest().then(function (m) {
      if (byId[id]) return byId[id];
      var p = m.packs.filter(function (x) { return x.lazy && x.prefix && id.indexOf(x.prefix) === 0; })[0];
      return p ? loadPack(p.id).then(function () { return byId[id] || null; }) : null;
    });
  }

  /* ---------- Search: title and tags, typos, synonyms ---------- */
  var SYN_GROUPS = [
    'work office job business corporate career professional meeting desk', 'celebrate party celebration birthday festive congrats confetti fireworks', 'education school learn study student teach class classroom',
    'health medical doctor wellness hospital covid fitness hygiene', 'travel trip holiday vacation journey tourism adventure', 'food meal eat cooking restaurant lunch dinner snack',
    'tech technology computer laptop software digital code coding developer', 'people person human character avatar portrait', 'love heart romance valentine romantic',
    'music audio sound song listen', 'shape geometric abstract blob form', 'doodle sketch hand drawn drawing', 'home house room interior living', 'money finance bank payment cash wallet',
    'nature plant leaf green garden', 'sport exercise gym workout fitness run', 'christmas xmas winter santa festive', 'halloween spooky scary monster', 'game gaming play video',
    'phone mobile smartphone app', 'social community followers friends audience', 'security privacy lock safe password protect', 'relax calm rest chill meditate', 'run sprint jog race fast',
    'animal pet dog cat', 'flower floral bloom blossom petal petals bouquet garden botanical', 'wedding bride bridal bouquet floral romantic', 'spring easter mothers blossom seasonal', 'sakura cherry blossom japanese', 'sunflower summer yellow', 'tulip dutch spring', 'rose romantic love valentine', 'camera photo photography picture', 'idea startup rocket launch growth', 'team group together',
    'shop store retail boutique market sale offer discount deal', 'banner ribbon header title strip', 'badge seal stamp emblem sticker award', 'frame border corner ornament divider', 'garland bunting toran festoon decoration',
    'teacher school classroom education student kids', 'diwali deepavali diya lamp festival lights', 'eid ramadan ramzan crescent lantern', 'menu cafe restaurant food bakery', 'delivery shipping courier parcel package', 'price tag label cost', 'callout bubble speech chat quote', 'balloon balloons party birthday'
  ];
  var SYN = {};
  SYN_GROUPS.forEach(function (g) {
    var w = g.split(' ');
    w.forEach(function (a) { (SYN[a] = SYN[a] || {}); w.forEach(function (b) { if (a !== b) SYN[a][b] = 1; }); });
  });
  function tokens(s) { return String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean); }
  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var prev = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      var cur = [i], best = i;
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
        if (cur[j] < best) best = cur[j];
      }
      if (best > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }
  function stem(w) { return w.length > 4 ? w.replace(/(ing|es|s)$/, '') : w; }
  /* The best score one query word earns on one item (0 = no match). */
  function wordScore(it, w, fuzzy) {
    var best = 0, i, t;
    for (i = 0; i < it._t.length; i++) {
      t = it._t[i];
      if (t === w) best = Math.max(best, 6);
      else if (t.indexOf(w) === 0 || (w.length > 3 && w.indexOf(t) === 0 && t.length > 3)) best = Math.max(best, 4);
    }
    if (it._g[w]) best = Math.max(best, 3);
    else if (w.length > 2) { for (t in it._g) { if (t.indexOf(w) === 0) { best = Math.max(best, 2); break; } } }
    if (!best && fuzzy && w.length >= 4) {
      var max = w.length >= 7 ? 2 : 1;
      for (i = 0; i < it._t.length; i++) if (lev(w, it._t[i], max) <= max) best = Math.max(best, 2.4);
      if (!best) for (t in it._g) if (lev(w, t, max) <= max) { best = 1.4; break; }
    }
    return best;
  }
  function scoreItem(it, qw) {
    var total = 0;
    for (var i = 0; i < qw.length; i++) {
      var w = qw[i], s = wordScore(it, w, false);
      if (!s) {
        var sy = SYN[w] || SYN[stem(w)];
        if (sy) for (var k in sy) { var v = wordScore(it, k, false) * 0.5; if (v > s) s = v; }
      }
      if (!s) s = wordScore(it, w, true);
      if (!s) return 0;
      total += s;
    }
    return total;
  }
  function interleave(items) {
    var by = {}, order = [];
    items.forEach(function (it) { if (!by[it.pack]) { by[it.pack] = []; order.push(it.pack); } by[it.pack].push(it); });
    var out = [], i = 0, left = items.length;
    while (left) { order.forEach(function (p) { if (by[p][i]) { out.push(by[p][i]); left--; } }); i++; }
    return out;
  }
  function list(o) {
    o = o || {};
    /* a pack of its own loads that pack; a typed search or a tag looks in every pack (o.loaded: only in what is already loaded,
       for automatic searches such as recommendations, so they never fetch a lazy pack) */
    var ready = o.pack ? loadPack(o.pack) : (!o.loaded && (tokens(o.q).length || o.tag)) ? loadAllPacks() : loadManifest();
    return ready.then(function (m) {
      var items = m.items;
      if (o.pack) items = items.filter(function (it) { return it.pack === o.pack; });
      if (o.group) items = items.filter(function (it) { return it.group === o.group; });
      if (o.kind) items = items.filter(function (it) { return it.kind === o.kind; });
      if (o.vector) items = items.filter(function (it) { return !it.raster; });   /* Swap works on vector pictures only */
      if (o.notGroup) items = items.filter(function (it) { return it.group !== o.notGroup; });
      if (o.tag) { var tg = String(o.tag).toLowerCase(); items = items.filter(function (it) { return it._g[tg]; }); }
      var qw = tokens(o.q);
      if (qw.length) {
        items = items.map(function (it) { return { it: it, s: scoreItem(it, qw) }; }).filter(function (x) { return x.s > 0; })
          .sort(function (a, b) { return b.s - a.s || (a.it.title < b.it.title ? -1 : 1); }).map(function (x) { return x.it; });
      } else if (!o.pack && !o.group) items = interleave(items);
      return o.limit ? items.slice(0, o.limit) : items.slice();
    });
  }

  /* ---------- Files ---------- */
  var cache = {}, cacheKeys = [];
  /* Raster items (the Watercolour flowers, WebP with a transparent background): url() is the small tile picture, fullUrl() the picture that goes on the canvas.
     A heavy drawing (it.tile) also has a small WebP tile, so a grid never decodes the full SVG; load() fetches the SVG itself. */
  function urlOf(it) { return root() + BASE + it.pack + '/' + it.id + (it.raster || it.tile ? '-t.webp' : '.svg'); }
  function fullUrl(it) { return root() + BASE + it.pack + '/' + it.id + '.webp'; }
  function svgUrl(it) { return it.raster ? urlOf(it) : root() + BASE + it.pack + '/' + it.id + '.svg'; }
  function load(id) {
    id = String(id || '').replace(/^illus:/, '');
    if (cache[id]) return Promise.resolve(cache[id]);
    return ensure(id).then(function (it) {
      if (!it) throw new Error('Unknown illustration ' + id);
      return fetch(svgUrl(it)).then(function (r) { if (!r.ok) throw new Error('illustration ' + r.status); return r.text(); });
    }).then(function (t) {
      cache[id] = t; cacheKeys.push(id);
      if (cacheKeys.length > 40) delete cache[cacheKeys.shift()];
      return t;
    });
  }

  /* ---------- Colour roles ---------- */
  function hexToHsl(hex) {
    var r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, h = 0, s = 0;
    if (d) {
      s = d / (1 - Math.abs(2 * l - 1));
      h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h *= 60;
    }
    return { h: h, s: s, l: l };
  }
  function hslToHex(h, s, l) {
    var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2, r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; } else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
    return '#' + [r, g, b].map(function (v) { return Math.max(0, Math.min(255, Math.round((v + m) * 255))).toString(16).padStart(2, '0'); }).join('');
  }
  function normHex(v) {
    v = String(v || '').trim().toLowerCase();
    if (/^#[0-9a-f]{3}$/.test(v)) v = '#' + v.slice(1).split('').map(function (c) { return c + c; }).join('');
    return /^#[0-9a-f]{6}$/.test(v) ? v : '';
  }
  function shaded(hex, shade) {
    if (!shade) return hex;
    var c = hexToHsl(hex);
    return hslToHex(c.h, c.s, Math.max(0.02, Math.min(0.98, c.l + shade / 100)));
  }
  function parseRoles(svg) {
    var m = /data-roles="([^"]*)"/.exec(svg || ''), o = {};
    if (m) m[1].split(' ').forEach(function (p) { var i = p.indexOf(':'); if (i > 0) o[p.slice(0, i)] = p.slice(i + 1); });
    return o;
  }
  function roles(x) {
    if (typeof x === 'string' && x.indexOf('<') >= 0) return parseRoles(x);
    var it = byId[String(x || '').replace(/^illus:/, '')];
    return it ? Object.assign({}, it.roles) : {};
  }
  function recolor(svg, map) {
    svg = String(svg || '');
    var want = {};
    Object.keys(map || {}).forEach(function (r) { var h = normHex(map[r]); if (h) want[r] = h; });
    if (!Object.keys(want).length || svg.indexOf('data-k=') < 0) return svg;
    var doc;
    try { doc = new DOMParser().parseFromString(svg, 'image/svg+xml'); } catch (e) { return svg; }
    var rootEl = doc.documentElement;
    if (!rootEl || /parsererror/i.test(rootEl.nodeName)) return svg;
    var keys = {};
    (rootEl.getAttribute('data-k') || '').split(' ').forEach(function (p) { var a = p.split(':'); if (a.length === 3) keys[a[0]] = { role: a[1], shade: Number(a[2]) || 0 }; });
    var now = parseRoles(svg);
    Array.prototype.forEach.call(doc.querySelectorAll('[class]'), function (el) {
      (el.getAttribute('class') || '').split(/\s+/).forEach(function (cl) {
        var m = /^([fs])(\d+)$/.exec(cl), k = m && keys[m[2]];
        if (!k || !want[k.role]) return;
        var col = shaded(want[k.role], k.shade);
        if (m[1] === 's') el.setAttribute('stroke', col);
        else el.setAttribute(el.localName === 'stop' ? 'stop-color' : 'fill', col);
      });
    });
    Object.keys(want).forEach(function (r) { if (now[r]) now[r] = want[r]; });
    rootEl.setAttribute('data-roles', Object.keys(now).map(function (r) { return r + ':' + now[r]; }).join(' '));
    try { return new XMLSerializer().serializeToString(doc); } catch (e2) { return svg; }
  }

  /* ---------- Palettes ---------- */
  var PALETTES = [
    ['studio', 'Studio violet', '#7457f0', '#e0668e', '#17131f'], ['ocean', 'Ocean', '#0f7ac4', '#26c6b0', '#0b2540'], ['sunset', 'Sunset', '#f2603c', '#ffb347', '#3a1c2b'],
    ['forest', 'Forest', '#2f8f5b', '#c8a24a', '#14281d'], ['berry', 'Berry', '#b5179e', '#f72585', '#2a0a3a'], ['mono', 'Mono', '#333b4d', '#8a94a8', '#11141a'],
    ['candy', 'Candy', '#ff6b9a', '#6bcbff', '#2b2d42'], ['earth', 'Earth', '#b5651d', '#6b8f71', '#2d2318'], ['midnight', 'Midnight', '#3a3f9e', '#f5c542', '#0d0f24'],
    ['mint', 'Mint', '#1fb6a6', '#ffd166', '#12363a'], ['coral', 'Coral', '#ff5a5f', '#00a699', '#222222'], ['lavender', 'Lavender', '#9b87f5', '#ffc8dd', '#2d2250']
  ].map(function (p) { return { id: p[0], name: p[1], colors: { primary: p[2], accent: p[3], ink: p[4] } }; });
  function brandColors() {
    var out = [];
    try { var C = window.LEStudioColor; var k = C && C.kit && C.kit(); if (k && k.colors) out = k.colors.slice(); } catch (e) { /* no kit */ }
    try { if (!out.length && LE.brand && LE.brand.kit) { var k2 = LE.brand.kit(); if (k2 && k2.colors) out = k2.colors.slice(); } } catch (e2) { /* none */ }
    return out.map(normHex).filter(Boolean);
  }
  function brandPalette() {
    var cols = brandColors();
    if (!cols.length) return null;
    var byL = cols.slice().sort(function (a, b) { return hexToHsl(a).l - hexToHsl(b).l; });
    var chroma = cols.filter(function (c) { return hexToHsl(c).s > 0.25; });
    var primary = chroma[0] || cols[0], accent = chroma[1] || cols[1] || primary;
    var ink = byL[0] && hexToHsl(byL[0]).l < 0.35 ? byL[0] : '#17131f';
    return { id: 'brand', name: 'Use my brand colours', brand: true, colors: { primary: primary, accent: accent, ink: ink } };
  }

  /* ---------- API ---------- */
  var api = {
    __ready: true,
    list: list, load: load, recolor: recolor, roles: roles, ready: loadManifest, ensure: ensure, loadPack: loadPack,
    item: function (id) { return byId[String(id || '').replace(/^illus:/, '')] || null; },
    add: function (c, it) { return addIllustration(c, typeof it === 'string' ? byId[it] : it); },
    pack: function (id) { return manifest && manifest.packs.filter(function (p) { return p.id === id; })[0] || null; },
    url: urlOf, fullUrl: fullUrl, packs: function () { return manifest ? manifest.packs : []; },
    brandPalette: brandPalette
  };
  Object.defineProperty(api, 'palettes', { enumerable: true, get: function () { var b = brandPalette(); return b ? PALETTES.concat([b]) : PALETTES.slice(); } });
  LE.illus = api;

  /* ===================================================================================================================
     Studio UI. Everything below needs the studio's panels; headless callers stop here.
     =================================================================================================================== */
  var P = window.LEStudioPanels;
  if (!P) return;
  var H = P._hooks = P._hooks || {};

  var ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8.5" cy="8" r="2.6"/><path d="M3.5 19.5c.4-3.2 2.4-5 5-5s4.6 1.8 5 5"/><path d="M15 6.5h5.5M15 10.5h5.5M16.5 14.5h4"/></svg>';

  /* The illustration browser: search, pack chips, a lazy grid. o.onPick(item, tile) is called for a tap. */
  function browser(c, host, o) {
    o = o || {};
    var st = { pack: '', kind: '', q: '', items: [], shown: 0, token: 0 };
    var wrap = c.h('<div class="il-browser"></div>');
    var search = c.h('<div class="sx-search il-search"><span class="il-search-ic">' + c.ic('search') + '</span><input type="search" data-le-help="illus.search" placeholder="' + esc(o.placeholder || 'Search graphics: work, party, school') + '" aria-label="' + esc(o.label || 'Search illustrations') + '" autocomplete="off" spellcheck="false"></div>');
    var input = search.querySelector('input');
    var chips = c.h('<div class="il-chips" role="group" aria-label="Illustration packs"></div>');
    var credit = c.h('<p class="il-credit" role="note" hidden></p>');
    var count = c.h('<p class="il-count" aria-live="polite"></p>');
    var grid = c.h('<div class="il-grid" role="list"></div>');
    var sentinel = c.h('<div class="il-more" aria-hidden="true"></div>');
    wrap.appendChild(search); wrap.appendChild(chips); wrap.appendChild(credit); wrap.appendChild(count); wrap.appendChild(grid); wrap.appendChild(sentinel);
    /* After ours: free vectors from online libraries for a typed search (LE.illusOnline, le-studio-lazy.js → le-studio-photos.js). */
    var online = c.h('<div class="il-online"></div>');
    if (o.online) wrap.appendChild(online);
    host.appendChild(wrap);
    var io = null;

    /* o.group set (the Flowers category): the chips are the kinds of that group instead of the packs, and only that group is listed. */
    var byKind = !!o.group;
    function packChip(id, label) {
      var b = c.h('<button type="button" class="il-chip" aria-pressed="false" data-pack="' + esc(id) + '">' + esc(label) + '</button>');
      b.onclick = function () { if (byKind) st.kind = id; else st.pack = id; syncChips(); run(); };
      return b;
    }
    function syncChips() {
      var cur = byKind ? st.kind : st.pack;
      Array.prototype.forEach.call(chips.querySelectorAll('.il-chip'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-pack') === cur ? 'true' : 'false'); });
      var p = !byKind && st.pack ? api.pack(st.pack) : (byKind && st.kind === 'watercolour' ? api.pack('flowers-watercolour') : null);   /* the Watercolour shelf names its source */
      if (p) {
        credit.hidden = false;
        credit.innerHTML = '';
        credit.appendChild(document.createTextNode(p.credit + ' Free to use, no credit needed. '));
        var a = document.createElement('a');
        a.href = p.source; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = 'Source';
        credit.appendChild(a);
      } else credit.hidden = true;
    }
    function tile(it) {
      var b = c.h('<button type="button" class="il-tile is-skel" role="listitem" aria-label="' + esc(it.title) + '" title="' + esc(it.title + ' · ' + (api.pack(it.pack) || {}).title) + '"><img alt="" decoding="async"></button>');
      b._it = it;
      b.onclick = function () { if (o.onPick) o.onPick(it, b); };
      b.draggable = false;
      return b;
    }
    function ensureIO() {
      if (io || !('IntersectionObserver' in window)) return;
      io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (!e.isIntersecting) return;
          var t = e.target;
          if (t === sentinel) { more(); return; }
          io.unobserve(t); show(t);
        });
      }, { root: null, rootMargin: '240px 0px' });
    }
    function show(t) {
      var img = t.querySelector('img');
      if (!img || img.getAttribute('src')) return;
      img.onload = function () { t.classList.remove('is-skel'); };
      img.onerror = function () { t.classList.remove('is-skel'); t.classList.add('is-bad'); };
      img.src = api.url(t._it);
    }
    function more() {
      var end = Math.min(st.items.length, st.shown + 36);
      ensureIO();
      for (var i = st.shown; i < end; i++) {
        var t = tile(st.items[i]);
        grid.appendChild(t);
        if (io) io.observe(t); else show(t);
      }
      st.shown = end;
      sentinel.hidden = st.shown >= st.items.length;
      if (io) { io.unobserve(sentinel); if (!sentinel.hidden) io.observe(sentinel); }
    }
    function skeletons() {
      grid.innerHTML = '';
      for (var i = 0; i < 12; i++) grid.appendChild(c.h('<span class="il-tile is-skel" aria-hidden="true"></span>'));
    }
    function run() {
      var token = ++st.token;
      if (o.online && typeof LE.illusOnline === 'function') LE.illusOnline(c, online, st.pack ? '' : st.q);
      var first = !st.items.length;
      if (first) skeletons();
      list({ pack: st.pack, kind: st.kind, group: o.group, vector: o.vector, notGroup: o.group || st.q || st.pack ? '' : 'flowers', q: st.q }).then(function (items) {
        if (token !== st.token || !wrap.isConnected) return;
        st.items = items; st.shown = 0;
        grid.innerHTML = '';
        grid.scrollTop = 0;
        if (!items.length) {
          count.textContent = '';
          var none = c.h('<div class="il-none"><strong>Nothing for “' + esc(st.q) + '”</strong><p>' + esc(o.hint || 'Try a simpler word, like work, party, school, health or travel.') + '</p></div>');
          if (st.q) { var clr = c.h('<button type="button" class="btn btn-ghost btn-sm">Clear search</button>'); clr.onclick = function () { input.value = ''; st.q = ''; run(); input.focus(); }; none.appendChild(clr); }
          grid.appendChild(none);
          sentinel.hidden = true;
          return;
        }
        count.textContent = items.length + ' ' + (items.length === 1 ? (o.noun || 'illustration') : (o.nouns || 'illustrations'));
        more();
      }).catch(function () {
        if (token !== st.token) return;
        grid.innerHTML = '';
        var bad = c.h('<div class="il-none"><strong>This did not download</strong><p>Check your connection and try again.</p></div>');
        var retry = c.h('<button type="button" class="btn btn-ghost btn-sm">Try again</button>');
        retry.onclick = function () { st.items = []; run(); };
        bad.appendChild(retry); grid.appendChild(bad);
      });
    }
    input.addEventListener('input', c.debounce(function () { st.q = input.value.trim(); run(); }, 140));
    chips.appendChild(packChip('', 'All'));
    loadManifest().then(function (m) {
      if (byKind) (m.kinds || []).forEach(function (k) { chips.appendChild(packChip(k[0], k[1])); });
      else m.packs.forEach(function (p) { if (!p.group) chips.appendChild(packChip(p.id, p.title)); });
      syncChips();
    }).catch(function () { /* the grid shows the error */ });
    chips.firstChild.setAttribute('aria-pressed', 'true');
    run();
    return { input: input, destroy: function () { st.token++; if (io) io.disconnect(); } };
  }

  /* ---------- Add to the canvas ---------- */
  /* A raster picture (Watercolour flowers): fetched, stored like any photo (the transparency is kept), placed as an image layer. */
  function addRaster(c, it) {
    if (!c.S.project) c.newDesign(1080, 1080, 'Untitled design');
    return fetch(fullUrl(it)).then(function (r) { if (!r.ok) throw new Error('illustration ' + r.status); return r.blob(); }).then(function (blob) {
      return c.ingest(new File([blob], it.id + '.webp', { type: 'image/webp' }));
    }).then(function (meta) {
      var id = c.batch(function () {   /* one undo step */
        var nid = c.placeImage(meta.id, null);
        if (!nid) return null;
        var l = c.L(nid), d = c.doc(), s = Math.min(1, (Math.min(d.width, d.height) * 0.5) / Math.max(l.w, l.h));
        c.patch(nid, { name: it.title, w: l.w * s, h: l.h * s, x: l.x + l.w * (1 - s) / 2, y: l.y + l.h * (1 - s) / 2 });
        return nid;
      });
      if (!id) throw new Error('not placed');
      if (c.scene.select) c.scene.select([id]);
      c.rememberEl({ kind: 'illus', id: it.id });
      if (c.markDirty) c.markDirty();
      c.toast('Added “' + it.title + '”.');
      return id;
    }).catch(function () { c.toast('That flower did not download. Check your connection and try again.'); return null; });
  }
  function addIllustration(c, it) {
    if (it.raster) return addRaster(c, it);
    return load(it.id).then(function (svg) {
      var id = c.addSvg('illus:' + it.id, null, { markup: svg, noRecent: true, name: it.title, size: it.group === 'shapes' ? 360 : it.group === 'flowers' ? 420 : 520 });
      if (id) c.toast('Added “' + it.title + '”.', { action: { label: 'Colours', fn: function () { c.openPanel('edit'); } } });
      return id;
    }).catch(function () { c.toast('That illustration did not download. Check your connection and try again.'); return null; });
  }

  /* ---------- The Elements category (the landing screen reads LE.elementsCategories) ---------- */
  function open(c, host) {
    var ctl = browser(c, host, { online: true, onPick: function (it) { addIllustration(c, it); } });
    return ctl;
  }
  var cats = LE.elementsCategories = LE.elementsCategories || [];
  var mine = cats.filter(function (x) { return x && x.id === 'illustrations'; })[0];
  if (mine) { mine.open = open; mine.icon = mine.icon || ICON; }
  else cats.push({ id: 'illustrations', title: 'Graphics', icon: ICON, open: open });
  LE.illus.open = open;

  /* Flowers: the same files and the same Edit > Colours, in their own Elements category (items with group "flowers"). */
  var FLOWER_ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2.4"/><path d="M12 9.6C10.6 7.8 10.8 4.4 12 3c1.2 1.4 1.4 4.8 0 6.6zM14.4 12c1.8-1.4 5.2-1.2 6.6 0-1.4 1.2-4.8 1.4-6.6 0zM12 14.4c1.4 1.8 1.2 5.2 0 6.6-1.2-1.4-1.4-4.8 0-6.6zM9.6 12C7.8 13.4 4.4 13.2 3 12c1.4-1.2 4.8-1.4 6.6 0z"/></svg>';
  function openFlowers(c, host) {
    return browser(c, host, { group: 'flowers', placeholder: 'Search flowers: rose, tulip, wedding, spring', label: 'Search flowers', hint: 'Try rose, tulip, daisy, lily, cherry blossom, wedding or mother\u2019s day.', noun: 'flower', nouns: 'flowers', onPick: function (it) { addIllustration(c, it); } });
  }
  var mineF = cats.filter(function (x) { return x && x.id === 'flowers'; })[0];
  if (mineF) { mineF.open = openFlowers; mineF.icon = mineF.icon || FLOWER_ICON; }
  else cats.push({ id: 'flowers', title: 'Flowers', icon: FLOWER_ICON, open: openFlowers });
  LE.illus.openFlowers = openFlowers;

  /* ---------- The Edit panel: Colours, palettes, Swap (hook "editSvg" in le-studio-panels.js) ---------- */
  function isIllus(l) { return !!l && l.type === 'svg' && /^illus:/.test(l.assetId || ''); }
  function palDots(p) {
    return '<span class="il-pal-dots">' + ['primary', 'accent', 'ink'].map(function (r) { return '<i style="background:' + esc(p.colors[r]) + '"></i>'; }).join('') + '</span>';
  }
  function editSection(c, body, l, ids) {
    if (!isIllus(l)) return;
    var itemId = l.assetId.slice(6);
    var sec = c.ui.section('Colours');
    var sb = sec.querySelector('.sx-sec-body');
    sb.classList.add('il-colours');
    var now = parseRoles(l.svg);
    var present = ROLE_ORDER.filter(function (r) { return now[r]; });
    var key = null;
    function current() { return c.L(l.id) || l; }

    if (!present.length) sb.appendChild(c.h('<p class="sx-note is-muted">This illustration has no colour groups to change. Use Effects for shadows and transparency.</p>'));
    var swatches = c.h('<div class="il-roles"></div>');
    present.forEach(function (r) {
      var btn = c.ui.swatchBtn(now[r], ROLE_LABEL[r] || r, function (b) {
        c.colorPop(b, { value: parseRoles(current().svg)[r], title: ROLE_LABEL[r] || r, onChange: function (v, k) {
          var hex = normHex(v);
          if (!hex) return;
          c.patch(ids, { svg: recolor(current().svg, (function () { var o = {}; o[r] = hex; return o; })()) }, k);
          c.paintSwatch(b.querySelector('i'), hex);
          markPal(null);
        } });
      });
      btn.setAttribute('data-le-help', 'illus.colours');
      swatches.appendChild(btn);
    });
    if (present.length) sb.appendChild(swatches);

    /* Palette strip: one tap recolours every role. Roles a palette does not name stay as they are. */
    var strip = c.h('<div class="il-pals" role="group" aria-label="Colour palettes" data-le-help="illus.palette"></div>');
    function markPal(id) { Array.prototype.forEach.call(strip.querySelectorAll('.il-pal'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-pal') === id ? 'true' : 'false'); }); }
    function applyPalette(p) {
      var map = {};
      present.forEach(function (r) { if (p.colors[r]) map[r] = p.colors[r]; });
      c.patch(ids, { svg: recolor(current().svg, map) });
      var after = parseRoles(current().svg);
      Array.prototype.forEach.call(swatches.querySelectorAll('.sx-swatch-btn'), function (b, i) { var r = present[i]; if (r && after[r]) c.paintSwatch(b.querySelector('i'), after[r]); });
      markPal(p.id);
    }
    if (present.length) {
      api.palettes.forEach(function (p) {
        var b = c.h('<button type="button" class="il-pal' + (p.brand ? ' is-brand' : '') + '" aria-pressed="false" data-pal="' + esc(p.id) + '" title="' + esc(p.name) + '" aria-label="' + esc(p.name) + '">' + palDots(p) + '<small>' + esc(p.brand ? 'Brand' : p.name) + '</small></button>');
        b.onclick = function () { applyPalette(p); };
        strip.appendChild(b);
      });
      sb.appendChild(strip);
      if (!brandPalette()) sb.appendChild(c.h('<p class="sx-note is-muted il-brandnote">Add colours to your brand kit and “Use my brand colours” shows up here.</p>'));
      var reset = c.h('<button type="button" class="btn btn-ghost btn-sm il-reset" data-le-help="illus.reset">' + c.ic('reset') + '<span>Original colours</span></button>');
      reset.onclick = function () {
        load(itemId).then(function (svg) {
          c.patch(ids, { svg: svg });
          if (c.S.panel === 'edit') c.renderPanel(true);
        });
      };
      sb.appendChild(reset);
    }
    body.appendChild(sec);

    /* Swap illustration: the same size and place, a different picture. */
    var swap = c.h('<button type="button" class="btn btn-ghost sx-block il-swap" data-le-help="illus.swap">' + c.ic('swap') + '<span>Swap illustration</span></button>');
    swap.onclick = function () { openSwap(c, swap, l.id); };
    body.appendChild(swap);

    /* Where it came from: shown for every pack, even those that need no credit. */
    ensure(itemId).then(function (it) {
      var pk = it && api.pack(it.pack);
      if (!pk || !body.isConnected) return;
      var cr = it.author ? esc(it.title) + ' by ' + esc(it.author) + ', ' + (it.licence === 'CC0-1.0' ? 'public domain (CC0)' : esc(it.licence)) + '. ' : esc(pk.credit) + ' ';
      var info = c.h('<div class="il-from"><button type="button" class="il-info" aria-expanded="false" aria-label="About this illustration" title="' + esc(pk.credit) + '">' + c.ic('info') + '</button><span>' + esc(it.title) + ' · ' + esc(pk.title) + '</span></div>');
      var note = c.h('<p class="sx-note is-muted il-credit" hidden>' + cr + 'Free to use, no credit needed.</p>');
      info.querySelector('button').onclick = function (e) { var on = note.hidden; note.hidden = !on; e.currentTarget.setAttribute('aria-expanded', on ? 'true' : 'false'); };
      body.appendChild(info); body.appendChild(note);
    }).catch(function () { /* offline: the rest still works */ });
  }
  (H.editSvg = H.editSvg || []).push(editSection);

  function openSwap(c, anchor, layerId) {
    var box = c.h('<div class="il-swap-pop"></div>');
    var ctl = browser(c, box, { vector: true, onPick: function (it) {
      var cur = c.L(layerId);
      if (!cur) return;
      Promise.all([load(it.id), loadManifest()]).then(function (r) {
        var svg = r[0];
        cur = c.L(layerId);
        if (!cur) return;
        var want = {}, mine = parseRoles(cur.svg);
        Object.keys(mine).forEach(function (k) { want[k] = mine[k]; });
        /* Keep the colours the person chose (a role the new picture has but the old one did not keeps its own). */
        var nextRoles = parseRoles(svg);
        var carry = {};
        Object.keys(want).forEach(function (k) { if (nextRoles[k]) carry[k] = want[k]; });
        var out = recolor(svg, carry);
        var m = /viewBox="\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)/.exec(out), a = m ? Number(m[1]) / Number(m[2]) : 1;
        var cx = cur.x + cur.w / 2, cy = cur.y + cur.h / 2, box0 = Math.max(cur.w, cur.h);
        var w = a >= 1 ? box0 : box0 * a, h = a >= 1 ? box0 / a : box0;
        c.patch(layerId, { assetId: 'illus:' + it.id, svg: out, name: it.title, w: w, h: h, x: cx - w / 2, y: cy - h / 2 });
        c.closePop();
        if (c.S.panel === 'edit') c.renderPanel(true);
        c.toast('Swapped. Same size and place.');
      }).catch(function () { c.toast('That illustration did not download. Check your connection and try again.'); });
    } });
    c.openPop(anchor, box, { title: 'Swap illustration', cls: 'il-pop' });
    setTimeout(function () { if (ctl.input && !c.isPhone()) ctl.input.focus(); }, 60);
  }
  LE.illus.swap = openSwap;
})();

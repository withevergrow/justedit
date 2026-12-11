/* JustEdit studio: the pattern maker (3.0). Repeating backgrounds and shape fills built from the icon packs and their
   34 styles, in the shared studio dialog (LE.lab, docs/STUDIO-LAB.md): a library (ready-made patterns, icon sets, icons),
   a live stage (Shuffle, Undo, Redo, zoom) and settings (Your icons, Layout, Spacing, Size, Rotation, Colours, More).
   Everything it makes is the plain motif pattern (LE.Scene.motifOf, docs/FORMAT-DESIGN.md "Motif patterns") plus a small
   `maker` block that remembers how it was made, so the maker reopens exactly as it was left.
   Loaded on demand by le-studio-patterns.js (the first time the maker or the ready-made gallery is shown). */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels;
  if (!LE || !LE.Scene || !LE.Scene.motifOf || LE.patternMaker) return;
  function U() { return (P && P._u) || {}; }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function root() { var r = document.documentElement.getAttribute('data-root') || ''; if (r && r.charAt(r.length - 1) !== '/') r += '/'; return r; }
  function clean(s) { return LE.Scene.motifOf(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function hash(str) { var h = 2166136261; str = String(str); for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function nice(name) { return String(name || '').replace(/^[\w-]+:/, '').replace(/^.*\//, '').replace(/-/g, ' '); }

  var MAX_MOTIFS = 24, LIGHT_PACK = 1600000;
  var PALETTES = [
    ['Ink', ['#17131F']], ['Blush', ['#D94A6E', '#F2A08F', '#A8324F']], ['Sage', ['#3F6B4E', '#86A57F', '#B99A6B']], ['Midnight', ['#F3D98B', '#FFFFFF', '#BFAEFF']],
    ['Coast', ['#1E4E79', '#5B8DB8', '#E7C8A0']], ['Citrus', ['#F28C28', '#F5C242', '#7FB069']], ['Play', ['#FF6B6B', '#FFC93D', '#4CBB6E', '#4D8DFF']], ['Champagne', ['#C8A96A', '#E9DCC0']],
    ['Berry', ['#7B2CBF', '#F72585', '#4CC9F0']], ['Forest', ['#2D6A4F', '#52B788', '#D8F3DC']], ['Sunset', ['#F94144', '#F8961E', '#F9C74F']], ['Mono', ['#111111', '#777777', '#BBBBBB']]
  ];
  var BGS = ['#FFFFFF', '#F6F1E4', '#FFF6F3', '#F3EFE6', '#E8F3F1', '#F0F7FF', '#121A3A', '#14161C', '#1F3B57', '#2B1E36', 'rgba(0,0,0,0)'];
  var COLOUR_MODES = [
    ['one', 'One colour', 'Every motif in the same colour'], ['palette', 'Palette', 'Colours take turns across the motifs'], ['random', 'Random', 'Each motif picks a colour from the palette'],
    ['duotone', 'Duotone', 'Silhouettes in one colour on another'], ['original', 'Original', 'Each style’s own colours'], ['brand', 'Brand kit', 'Your brand colours']
  ];
  var DEFAULTS = {
    emoji: 'red-heart sparkles star glowing-star sun rainbow cloud snowflake blossom tulip rose sunflower hibiscus lotus four-leaf-clover cactus mushroom evergreen-tree lemon cherries strawberry watermelon peach pineapple avocado coconut croissant doughnut cupcake birthday-cake balloon party-popper confetti-ball gem-stone crown ring butterfly honeybee cat-face dog-face unicorn christmas-tree snowman jack-o-lantern ghost airplane camera musical-note fire droplet comet rocket'.split(' '),
    lucide: 'heart star sparkles sun moon cloud snowflake leaf flower flower-2 sprout clover cherry citrus apple coffee croissant cake gift party-popper gem crown diamond anchor shell fish bird cat dog paw-print bone plane map-pin compass camera music zap droplet mountain tent palmtree trees umbrella rocket key circle square triangle hexagon asterisk smile feather scissors lightbulb book mail home shopping-bag'.split(' '),
    phosphor: 'heart star sparkle sun moon leaf cloud diamond crown flower-tulip butterfly cat dog bird fish coffee cake gift confetti balloon airplane camera music-notes'.split(' ')
  };
  /* Icon categories left out of "Surprise me: anything" (interface symbols make dull patterns). */
  var DULL = { text: 1, layout: 1, arrows: 1, navigation: 1, actions: 1, files: 1, development: 1, ai: 1, charts: 1, status: 1, security: 1 };
  var TOPICS = [['Hearts', 'heart'], ['Food', 'food'], ['Plants', 'flower'], ['Animals', 'paw'], ['Travel', 'plane'], ['Party', 'party'], ['Weather', 'cloud'], ['Music', 'music'], ['Money', 'coin'], ['Home', 'house']];
  var SHAPE_MOTIFS = [
    ['circle', 'Circle', '<circle cx="12" cy="12" r="9"/>'], ['ring', 'Ring', '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="3"/>'],
    ['square', 'Square', '<rect x="4" y="4" width="16" height="16" rx="3"/>'], ['triangle', 'Triangle', '<path d="M12 3.5 22 20.5H2z" stroke-linejoin="round"/>'],
    ['diamond', 'Diamond', '<path d="M12 2 21 12 12 22 3 12z"/>'], ['star', 'Star', '<path d="m12 2.5 2.9 6.2 6.8.8-5 4.6 1.4 6.7L12 17.4 5.9 20.8l1.4-6.7-5-4.6 6.8-.8z"/>'],
    ['sparkle', 'Sparkle', '<path d="M12 2c.8 5.2 4.8 9.2 10 10-5.2.8-9.2 4.8-10 10-.8-5.2-4.8-9.2-10-10 5.2-.8 9.2-4.8 10-10z"/>'], ['heart', 'Heart', '<path d="M12 21C5 15.5 2 12 2 8.4A5.2 5.2 0 0 1 7.2 3c2 0 3.6.9 4.8 2.7C13.2 3.9 14.800 3 16.800 3A5.200 5.200 0 0 1 22 8.400C22 12 19 15.500 12 21z"/>'],
    ['hexagon', 'Hexagon', '<path d="M12 2.5 20.5 7.250v9.500L12 21.500 3.500 16.750V7.250z"/>'], ['plus', 'Plus', '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>'],
    ['leaf', 'Leaf', '<path d="M20 3C9 3 4 8 4 15c0 2.500 1 4.500 1 4.500S7 21 9.500 21C16.500 21 21 16 20 3zM4 21c3-6 6-9 11-12"/>'], ['drop', 'Drop', '<path d="M12 2.500C8 8 5.500 11.500 5.500 15a6.500 6.500 0 0 0 13 0c0-3.500-2.500-7-6.500-12.500z"/>'],
    ['arch', 'Arch', '<path d="M5 21V11a7 7 0 0 1 14 0v10z"/>'], ['squiggle', 'Squiggle', '<path d="M2 14c3-8 5-8 7 0s4 8 7 0 4-8 6-4" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>'],
    ['dots', 'Dots', '<circle cx="6" cy="6" r="2.500"/><circle cx="18" cy="6" r="2.500"/><circle cx="12" cy="12" r="2.500"/><circle cx="6" cy="18" r="2.500"/><circle cx="18" cy="18" r="2.500"/>'], ['cross', 'Cross', '<path d="M5 8 8 5l4 4 4-4 3 3-4 4 4 4-3 3-4-4-4 4-3-3 4-4z"/>']
  ];
  var LAYOUT_DOTS = {
    grid: [[5, 5], [12, 5], [19, 5], [5, 12], [12, 12], [19, 12], [5, 19], [12, 19], [19, 19]],
    halfdrop: [[5, 4], [5, 12], [5, 20], [12, 8], [12, 16], [19, 4], [19, 12], [19, 20]],
    brick: [[5, 5], [12, 5], [19, 5], [8.5, 12], [15.5, 12], [5, 19], [12, 19], [19, 19]],
    diamond: [[5, 5], [19, 5], [12, 12], [5, 19], [19, 19]],
    poisson: [[4, 6], [11, 3], [18, 7], [7, 13], [15, 12], [20, 17], [5, 20], [12, 19]],
    scatter: [[5, 4], [13, 6], [20, 4], [4, 12], [11, 11], [19, 13], [6, 19], [14, 20]],
    slant: [[4, 5], [11, 5], [18, 5], [7, 12], [14, 12], [21, 12], [10, 19], [17, 19]],
    wave: [[3, 9], [8, 6], [13, 9], [18, 12], [3, 17], [8, 14], [13, 17], [18, 20]],
    concentric: [[12, 12], [12, 6], [17, 9], [17, 15], [12, 18], [7, 15], [7, 9], [3, 3], [21, 3], [3, 21], [21, 21]],
    honeycomb: [[5, 5], [12, 5], [19, 5], [8.5, 11], [15.5, 11], [5, 17], [12, 17], [19, 17]]
  };

  /* ---------- Data: the sets file, the icon index, icons per style ---------- */
  var setsJob = null;
  function loadSets() {
    if (!setsJob) {
      setsJob = fetch(root() + 'assets/data/pattern-sets.json').then(function (r) { if (!r.ok) throw new Error('missing'); return r.json(); }).then(function (j) {
        return { sets: (j.sets || []).filter(function (s) { return s && s.id && Array.isArray(s.icons); }), gallery: j.gallery || [], categories: j.categories || [] };
      });
      setsJob.catch(function () { setsJob = null; });
    }
    return setsJob;
  }
  function A() { return LE.assets; }
  var indexJob = null;
  function loadIndex() {
    if (!A()) return Promise.reject(new Error('no assets'));
    if (!indexJob) { indexJob = Promise.resolve(A().load('withicons')); indexJob.catch(function () { indexJob = null; }); }
    return indexJob;
  }
  function styleList() { try { return A().iconStyles() || []; } catch (e) { return []; } }
  function styleById(id) { return styleList().filter(function (s) { return s.id === id; })[0] || null; }
  function hasData(style, name) { try { return !!A().hasIconStyle(style, name); } catch (e) { return false; } }
  /* At most six icon files at a time, so a long grid never floods the connection. */
  var jobs = [], running = 0;
  function queued(fn) { return new Promise(function (res, rej) { jobs.push([fn, res, rej]); pump(); }); }
  function pump() {
    while (running < 6 && jobs.length) {
      var j = jobs.shift();
      running++;
      Promise.resolve().then(j[0]).then(j[1], j[2]).then(function () { running--; pump(); });
    }
  }
  var packJobs = {};
  function loadPack(style) {
    if (!packJobs[style]) packJobs[style] = Promise.resolve(A().loadStyle(style)).catch(function (e) { delete packJobs[style]; throw e; });
    return packJobs[style];
  }
  /* The icon in every style is one small file: after it arrives, any style of that icon draws at once. */
  function loadAcross(name) {
    if (!A().loadIconAcross) return Promise.reject(new Error('no across'));
    return Promise.resolve(A().loadIconAcross(name));
  }
  /* Ready for style/name: its pack (small styles, for previews) or its all-styles file. */
  function need(style, name, wantAll) {
    if (hasData(style, name) && !wantAll) return Promise.resolve();
    return loadIndex().then(function () {
      var st = styleById(style);
      if (!wantAll && st && st.bytes && st.bytes <= LIGHT_PACK && !st.loaded) return queued(function () { return loadPack(style); });
      return queued(function () { return loadAcross(name); }).then(function () { if (!hasData(style, name)) return loadPack(style); }, function () { return loadPack(style); });
    });
  }
  function allStylesReady(name) { return styleList().length > 0 && styleList().every(function (s) { return hasData(s.id, name); }); }
  function wiSvg(style, name, o) { return A().svg('withicons:' + style + '/' + name, o || {}); }

  /* ---------- Colours ---------- */
  /* Six digits first: with the three-digit form first, #7B2CBF would read as #77BB22. */
  function hex6(c) { var m = /^#([0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-f])/i.exec(String(c || '')); if (!m) return null; var h = m[1]; if (h.length === 3) h = h.replace(/./g, '$&$&'); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  function mix(a, b, t) {
    var x = hex6(a) || [23, 19, 31], y = hex6(b) || [255, 255, 255];
    return '#' + [0, 1, 2].map(function (i) { var v = Math.round(x[i] + (y[i] - x[i]) * t).toString(16); return v.length < 2 ? '0' + v : v; }).join('');
  }
  /* The dark or light ink that reads on a ground (colourful styles draw their outlines in it). */
  function inkOn(bg) {
    var c = hex6(bg);
    if (!c) return '#24202C';
    return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) < 120 ? '#F4F0FA' : '#24202C';
  }
  /* The ten colour roles of a withicons style, made from one base colour. */
  function roles(base) {
    return [mix(base, '#000000', 0.72), base, mix(base, '#ffffff', 0.35), mix(base, '#000000', 0.25), mix(base, '#ffffff', 0.6), mix(base, '#ffffff', 0.82), base, mix(base, '#000000', 0.85), '#FFFFFF', mix(base, '#ffffff', 0.7)];
  }
  function ink() {
    try { var v = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim(); if (/^#[0-9a-f]{6}$/i.test(v)) return v; } catch (e) { /* no theme */ }
    return '#17131F';
  }
  var brandJob = null;
  function brandColours() {
    if (!brandJob) brandJob = (LE.project && LE.project.brandKit ? Promise.resolve(LE.project.brandKit()) : Promise.resolve(null)).then(function (k) { return k && k.colors && k.colors.length ? k.colors.slice(0, 8) : []; }, function () { return []; });
    return brandJob;
  }

  /* ---------- Items: what a pattern is made of ("kind:name"), and how each becomes a motif ----------
     wi:heart (a withicons icon, drawn in the chosen style) | emoji:lemon | lucide:heart | phosphor:heart | shape:star |
     up:<id> (an uploaded SVG, kept in the pattern) | anything else (kept exactly as it is in the pattern). */
  function itemOfRef(ref) {
    var m = /^withicons:[\w-]+\/([\w-]+)$/.exec(ref || '');
    if (m) return 'wi:' + m[1];
    if (/^upload:/.test(ref || '')) return 'up:' + ref.slice(7);
    return ref || '';
  }
  function kindOf(item) { return String(item).split(':')[0]; }
  function nameOf(item) { return String(item).slice(String(item).indexOf(':') + 1); }
  function refOf(item, style) { return kindOf(item) === 'wi' ? 'withicons:' + style + '/' + nameOf(item) : kindOf(item) === 'up' ? 'upload:' + nameOf(item) : item; }
  function mixStyle(seed, i) { var l = styleList(); return l.length ? l[hash(seed + ':' + i) % l.length].id : 'line'; }
  function baseOf(spec, i) {
    var mk = spec.maker || {}, cs = spec.colors || ['#17131F'];
    if (mk.colorMode === 'one') return cs[0];
    if (mk.colorMode === 'random') return cs[hash(spec.seed + ':c:' + i) % cs.length];
    return cs[i % cs.length];
  }
  /* One item as a motif, or null when its data is not here yet. */
  function motifFor(spec, item, i, prev) {
    var mk = spec.maker, kind = kindOf(item), name = nameOf(item);
    if (kind === 'wi') {
      var style = mk.style === 'mix' ? mixStyle(spec.seed, i) : mk.style;
      var st = styleById(style);
      if (!st || !hasData(style, name)) return null;
      var o = {};
      var recolour = st.colorful && (mk.colorMode === 'one' || mk.colorMode === 'palette' || mk.colorMode === 'random' || mk.colorMode === 'brand');
      if (recolour) o.colors = roles(baseOf(spec, i)); else if (st.colorful) { o.color = inkOn(spec.bg); o.colors = { ink: o.color, edge: o.color }; }
      var svg;
      try { svg = wiSvg(style, name, o); } catch (e) { return null; }
      return { ref: 'withicons:' + style + '/' + name, svg: svg, mono: !st.colorful };
    }
    if (kind === 'emoji' || kind === 'lucide' || kind === 'phosphor') {
      try { return { ref: item, svg: A().svg(item), mono: kind !== 'emoji' }; } catch (e) { return keep(item, prev); }
    }
    if (kind === 'shape') {
      var sh = SHAPE_MOTIFS.filter(function (s) { return s[0] === name; })[0];
      if (!sh) return null;
      return { ref: item, svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">' + sh[2] + '</svg>', mono: true };
    }
    return keep(item, prev);
  }
  function keep(item, prev) {
    var ref = refOf(item, 'line'), hit = null;
    (prev || []).forEach(function (m) { if (m && m.ref === ref) hit = m; });
    return hit ? { ref: hit.ref, svg: hit.svg, mono: !!hit.mono } : null;
  }
  /* Rebuilds spec.motifs from spec.maker.items. Items whose data is missing are left out and listed. */
  function resolve(spec) {
    var mk = spec.maker, prev = spec.motifs || [], out = [], missing = [], refs = [];
    mk.items.forEach(function (item, i) {
      var m = motifFor(spec, item, i, prev);
      if (m) { out.push(m); refs.push(item); } else missing.push(item);
    });
    if (out.length) spec.motifs = out;
    return { missing: missing, ok: out.length > 0 };
  }
  /* The data every item needs is on its way (all 34 styles for icons, so switching style is instant). */
  function ensure(spec) {
    var mk = spec.maker, jobs2 = [];
    mk.items.forEach(function (item) {
      var kind = kindOf(item), name = nameOf(item);
      if (kind === 'wi') {
        var wantStyles = mk.style === 'mix' ? styleList().map(function (s) { return s.id; }) : [mk.style];
        var miss = wantStyles.some(function (s) { return !hasData(s, name); });
        if (miss || !allStylesReady(name)) jobs2.push(need(mk.style === 'mix' ? 'line' : mk.style, name, true).catch(function () {}));
      } else if (kind === 'emoji' || kind === 'lucide' || kind === 'phosphor') jobs2.push(Promise.resolve(A().load(kind)).catch(function () {}));
    });
    return Promise.all(jobs2);
  }
  function build(spec) {
    return loadIndex().then(function () { return ensure(spec); }).then(function () { return resolve(spec); });
  }

  /* ---------- Specs ---------- */
  function blankSpec() {
    return {
      kind: 'motif', id: 'custom', name: '', layout: 'halfdrop', size: 0.08, spacing: 0.7, rotation: 0, jitter: { rotate: 0, scale: 0 }, seed: 1, colors: ['#D94A6E', '#F2A08F', '#A8324F'], cycle: 'sequence',
      bg: '#FFF6F3', opacity: 1, tint: false, flip: false, pad: 0, motifs: [],
      maker: { v: 1, mode: 'set', set: '', cat: '', style: 'line', items: [], n: 8, colorMode: 'palette', palette: 'Blush' }
    };
  }
  /* Any pattern (a classic preset, a saved one, one with no maker block) into the maker's shape. */
  function adopt(s0) {
    var s = clone(s0) || blankSpec();
    s.jitter = s.jitter || { rotate: 0, scale: 0 };
    if (!s.maker) {
      var first = (s.motifs || []).map(function (m) { return /^withicons:([\w-]+)\//.exec(m.ref || ''); }).filter(Boolean)[0];
      s.maker = {
        v: 1, mode: 'own', set: '', cat: '', style: first ? first[1] : 'line', items: (s.motifs || []).map(function (m) { return itemOfRef(m.ref); }).filter(Boolean), n: Math.min(24, (s.motifs || []).length || 8),
        colorMode: s.tint ? 'duotone' : s.cycle === 'random' ? 'random' : (s.colors || []).length > 1 ? 'palette' : 'one', palette: ''
      };
      (s.motifs || []).forEach(function (m, i) { if (!m.ref) { m.ref = 'upload:k' + i; s.maker.items[i] = 'up:k' + i; } });
    }
    var styleSet = {};
    styleList().forEach(function (x) { styleSet[x.id] = 1; });
    if (s.maker.style !== 'mix' && styleList().length && !styleSet[s.maker.style]) s.maker.style = 'line';
    if (s.layout === 'radial' || s.layout === 'spiral') s.layout = 'concentric';
    s.layout = s.layout === 'diagonal' ? 'diamond' : s.layout;
    return s;
  }
  /* Engine fields that follow from the colour mode. */
  function applyColourMode(spec) {
    var m = spec.maker.colorMode;
    spec.tint = m === 'duotone';
    spec.cycle = m === 'random' ? 'random' : 'sequence';
    if (m === 'one' || m === 'duotone') spec.colors = [spec.colors[0] || '#17131F'];
    else if (spec.colors.length < 2 && (m === 'palette' || m === 'random')) spec.colors = PALETTES[1][1].slice();
  }
  /* A ready-made look (gallery item) as a complete pattern. */
  function specOfLook(g, sets) {
    var set = (sets || []).filter(function (x) { return x.id === g.set; })[0];
    var spec = blankSpec();
    spec.id = g.id; spec.name = g.name; spec.layout = g.layout; spec.size = g.size; spec.spacing = g.spacing; spec.rotation = g.rot || 0;
    spec.jitter = { rotate: g.rotJ || 0, scale: g.sizeJ || 0 }; spec.flip = !!g.flip; spec.colors = g.colors.slice(); spec.bg = g.bg; spec.seed = g.seed || 7;
    var n = Math.min(g.n || 6, set ? set.icons.length : 6);
    spec.maker = { v: 1, mode: 'set', set: g.set, cat: '', style: g.style, items: (set ? set.icons : []).slice(0, n).map(function (x) { return 'wi:' + x; }), n: n, colorMode: g.mode || 'palette', palette: '' };
    applyColourMode(spec);
    return spec;
  }

  /* ---------- Pictures of patterns (thumbnails) ---------- */
  var thumbs = {};
  function thumbSpec(s) { var t = clone(s); t.size = Math.min(0.42, Math.max(0.2, t.size * 3.6)); return t; }
  function paintThumb(c, node, spec, w, h) {
    var key = JSON.stringify([spec.layout, spec.size, spec.spacing, spec.rotation, spec.jitter, spec.seed, spec.colors, spec.bg, spec.cycle, spec.tint, spec.flip, spec.motifs.map(function (m) { return m.svg.length + m.svg.slice(-40); }), w, h]);
    var art = node.querySelector('i') || node;
    if (thumbs[key]) { art.style.backgroundImage = 'url("' + thumbs[key] + '")'; art.classList.add('is-in'); return Promise.resolve(); }
    return LE.motifBoot.load(c && c.scene).then(function (M) { return M.preview(thumbSpec(spec), w, h, { dpr: Math.min(2, window.devicePixelRatio || 1) }); }).then(function (cv) {
      if (!cv) return;
      try { thumbs[key] = cv.toDataURL('image/png'); cv.width = cv.height = 0; } catch (e) { return; }   /* iPhones count every canvas until it is collected */
      art.style.backgroundImage = 'url("' + thumbs[key] + '")';
      art.classList.add('is-in');
    }).catch(function () {});
  }
  /* A gallery or set tile: the icons it needs first (small styles in one pack, others one file each), then the picture. */
  function paintLook(c, node, spec0, w, h) {
    var spec = clone(spec0);
    var names = spec.maker.items.filter(function (x) { return kindOf(x) === 'wi'; });
    return Promise.all(names.map(function (x) { return need(spec.maker.style === 'mix' ? 'line' : spec.maker.style, nameOf(x)).catch(function () {}); })).then(function () {
      if (spec.maker.style === 'mix') return Promise.all(names.map(function (x) { return need('line', nameOf(x)); }));
    }).then(function () {
      var r = resolve(spec);
      if (!r.ok) { node.classList.add('is-missing'); return; }
      return paintThumb(c, node, spec, w, h);
    }).catch(function () { node.classList.add('is-missing'); });
  }
  /* Lazy painting for tiles in any scroller (the panel body or the maker dialog). */
  function lazyIn(rootEl, container, fn) {
    var nodes = [].slice.call(container.querySelectorAll('[data-lazy]'));
    if (!('IntersectionObserver' in window)) { nodes.forEach(fn); return null; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { io.unobserve(en.target); fn(en.target); } });
    }, { root: rootEl || null, rootMargin: '160px 0px' });
    nodes.forEach(function (n) { io.observe(n); });
    return io;
  }

  /* ---------- Gallery (the Patterns tab): ready-made patterns rendered from the real sets ---------- */
  function gallery(c, host, o) {
    o = o || {};
    var grid = c.h('<div class="sx-pat-grid sxp-grid sxp-gallery" role="list"></div>');
    host.appendChild(grid);
    loadSets().then(function (d) {
      d.gallery.forEach(function (g) {
        var t = c.h('<div class="sxp-tile-wrap" role="listitem"><button type="button" class="sx-pat sxp-tile sxp-gtile" aria-pressed="' + (!!o.currentId && o.currentId === g.id) + '"><i></i><span></span></button></div>');
        var b = t.querySelector('button');
        b.querySelector('span').textContent = g.name;
        b.setAttribute('aria-label', g.name + ' pattern, ' + (styleById(g.style) ? styleById(g.style).name : g.style) + ' icons');
        b.setAttribute('data-id', g.id);
        b.setAttribute('data-lazy', g.id);
        b.onclick = function () {
          b.classList.add('is-busy');
          var spec = specOfLook(g, d.sets);
          build(spec).then(function (r) {
            b.classList.remove('is-busy');
            if (!r.ok) { c.toast('That pattern needs icons that are not on this device yet. Check your connection.'); return; }
            if (o.onPick) o.onPick(spec);
          }, function () { b.classList.remove('is-busy'); c.toast('That pattern needs icons that are not on this device yet. Check your connection.'); });
        };
        grid.appendChild(t);
      });
      var paint = function (n) {
        var g = d.gallery.filter(function (x) { return x.id === n.getAttribute('data-id'); })[0];
        if (g) paintLook(c, n, specOfLook(g, d.sets), 160, 120);
      };
      if (c.ui && c.ui.lazy) c.ui.lazy(grid, paint); else lazyIn(null, grid, paint);
      if (o.onReady) o.onReady(d);
    }, function () { grid.innerHTML = '<p class="sx-note">Ready-made patterns did not load.</p>'; });
    return grid;
  }

  /* ---------- Layout pictograms ---------- */
  function layoutIcon(id) {
    var dots = LAYOUT_DOTS[id] || [];
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + dots.map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="1.9"/>'; }).join('') + '</svg>';
  }
  var LAYOUT_NAMES = { grid: 'Grid', halfdrop: 'Half-drop', brick: 'Brick', diamond: 'Diamond', poisson: 'Scatter', scatter: 'Random', slant: 'Diagonal rows', wave: 'Wave rows', concentric: 'Concentric', honeycomb: 'Honeycomb' };
  var MAIN_LAYOUTS = ['grid', 'brick', 'halfdrop', 'poisson'];

  /* ---------- Designed shuffle: a new look (layout, palette, ground, size, spacing, turns) that passes simple quality checks ---------- */
  function lum(col) { var r = hex6(col); if (!r) return 1; var a = r.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  var SHUF = [['halfdrop', 0.06, 0.11], ['grid', 0.05, 0.09], ['brick', 0.05, 0.09], ['diamond', 0.05, 0.09], ['poisson', 0.05, 0.1], ['honeycomb', 0.045, 0.08], ['slant', 0.05, 0.09], ['wave', 0.05, 0.08], ['scatter', 0.05, 0.09]];
  function anyOf(list) { return list[Math.floor(Math.random() * list.length)]; }
  function designedLook(s) {
    var mode = s.maker.colorMode, keep = mode === 'brand' || mode === 'original', grounds = BGS.filter(function (b) { return b.charAt(0) === '#'; });
    for (var t = 0; t < 80; t++) {
      var L = anyOf(SHUF), P = keep ? ['', s.colors.slice()] : anyOf(PALETTES), bg = anyOf(grounds);
      if (t < 40 && L[0] === s.layout) continue;
      var cols = P[1].slice();
      if (mode === 'one' || mode === 'duotone') cols = [cols[0]];
      var ink2 = mode === 'original' ? [inkOn(bg)] : cols;
      /* Quality: the main colour reads clearly on the ground, no colour vanishes into it, and something visibly changes. */
      if (contrast(ink2[0], bg) < 3 || ink2.some(function (x) { return contrast(x, bg) < 1.8; })) continue;
      if (!keep && t < 60 && cols.join() === s.colors.join() && bg === s.bg) continue;
      var size = L[1] + Math.random() * (L[2] - L[1]);
      var loose = L[0] === 'poisson' || L[0] === 'scatter';
      return {
        layout: L[0], size: Math.round(size * 1000) / 1000, spacing: Math.round(clamp((0.45 + Math.random() * 0.5) * Math.sqrt(0.08 / size), 0.3, 1.3) * 20) / 20,
        rotation: loose ? 0 : anyOf([0, 0, 0, -12, 12]), jitter: { rotate: loose ? anyOf([0, 15, 30]) : 0, scale: loose ? anyOf([0, 0.2, 0.35]) : 0 },
        flip: Math.random() < 0.2, colors: cols, bg: bg, palette: P[0]
      };
    }
    return null;
  }

  /* ---------- The maker: a studio dialog on the shared shell (LE.lab, docs/STUDIO-LAB.md) ----------
     Library (ready-made patterns, icon sets, icons) | Stage (the live repeat, Shuffle, Undo, Redo, zoom) | Settings (Your icons,
     Layout, Spacing, Size, Rotation, Colours, More settings) | Footer (Download; Use as background, Add to design). */
  var MK = null;
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function help(n, id, none) { n.setAttribute('data-le-help', id); if (none) n.setAttribute('data-le-help-at', 'none'); return n; }

  /* Opens at once on a finished pattern: the one being edited, or the first ready-made look as soon as the sets arrive. */
  function open(c, o) {
    o = o || {};
    var layer = o.layer ? c.L(o.layer) : null;
    var start = layer && layer.fill && layer.fill.type === 'pattern' ? layer.fill.pattern : (o.spec || null);
    return begin(c, o, layer, start);
  }
  function begin(c, o, layer, start) {
    var st = MK = {
      c: c, layer: layer ? layer.id : null, spec: adopt(start || blankSpec()), glyph: layer && layer.shape === 'glyph' ? clone(layer.params || {}) : null, touched: !!start,
      src: 'wi', q: '', cat: '', tok: 0, sets: [], looks: [], uploads: 0, undo: [], redo: [], hk: null, ht: 0, zoom: 'page', styleOpen: false, open: {}, libTab: 'looks', lookFilter: 'icons', setGroup: ''
    };
    st.libTab = !start ? 'looks' : st.spec.maker.mode === 'set' ? 'sets' : st.spec.maker.mode === 'own' ? 'icons' : 'looks';
    st.first = clone(st.spec.maker);
    function spec() { return st.spec; }
    function mk() { return st.spec.maker; }
    var murls = {}, ios = [];
    var asLayer = !!st.layer;

    var lab = LE.lab.open(c, {
      title: 'Pattern maker', sub: asLayer ? 'The pattern inside your shape. Every change shows at once.' : 'A seamless repeat from icons in 34 styles. Every change shows at once.',
      cls: 'sxpm-card', libLabel: 'Library', inspLabel: 'Settings', startTab: start ? 'settings' : 'library',
      actions: asLayer ? [] : [{ label: 'Use as background', icon: 'image', run: function () { useBg(); } }],
      primary: asLayer ? { label: 'Apply to shape', icon: 'plus', run: function () { applyShape(); } } : { label: 'Add to design', icon: 'plus', run: function () { addToDesign(); } }
    });
    lab.root.classList.add('sxpm');
    var card = lab.card;

    /* ====================== Stage ====================== */
    var cv = el('canvas', 'sx-lab-art sxpm-cv');
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Pattern preview');
    lab.canvas.appendChild(cv);
    var note = el('div', 'sx-lab-stage-note sxpm-note'); note.setAttribute('role', 'status');
    lab.stage.appendChild(note);
    var libBtn = LE.lab.btn('Library', { icon: 'library', kind: 'ghost', run: function () { lab.openLib(!lab.root.classList.contains('lib-open')); } });
    libBtn.classList.add('sxpm-libbtn');
    var shuf = LE.lab.btn('Shuffle', { icon: 'shuffle', kind: 'ghost', run: function () { shuffleLook(); } });
    shuf.title = 'Shuffle the look: layout, colours and spacing. Your icons stay.';
    help(shuf, 'pattern.shuffle', true); shuf.classList.add('sxp-shuf');
    var bUndo = LE.lab.btn('Undo', { icon: 'undo', kind: 'ghost', run: function () { undo(); } }); bUndo.title = 'Undo (Ctrl+Z)'; bUndo.classList.add('sxpm-undo');
    var bRedo = LE.lab.btn('Redo', { icon: 'redo', kind: 'ghost', run: function () { redo(); } }); bRedo.title = 'Redo (Ctrl+Shift+Z)'; bRedo.classList.add('sxpm-redo');
    [libBtn, shuf, bUndo, bRedo].forEach(function (b) { lab.stagebar.appendChild(b); });
    lab.stagebar.appendChild(el('span', 'sx-lab-sep'));
    /* One button that says what it does: Zoom in, then Zoom out to the whole page (or shape). */
    var zoomBtn = LE.lab.btn('Zoom in', { icon: 'search', kind: 'ghost', run: function () {
      st.zoom = st.zoom === 'close' ? 'page' : 'close';
      zoomBtn.lastChild.textContent = st.zoom === 'close' ? 'Zoom out' : 'Zoom in';
      zoomBtn.setAttribute('aria-pressed', String(st.zoom === 'close'));
      preview();
    } });
    zoomBtn.classList.add('sxpm-zoom'); zoomBtn.setAttribute('aria-pressed', 'false');
    lab.stagebar.appendChild(zoomBtn);

    var raf = 0;
    function preview() { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; drawPreview(); }); }
    function drawPreview() {
      if (MK !== st || !cv.isConnected) return;
      var s = clean(spec());
      var box = lab.canvas, cs = getComputedStyle(box);
      var bw = Math.max(120, box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
      var bh = Math.max(100, box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom));
      var l = st.layer ? c.L(st.layer) : null, d = c.doc();
      var W = l ? l.w : d.width, Hh = l ? l.h : d.height;
      var k = Math.min(bw / W, bh / Hh), z = st.zoom === 'close' ? 2.5 : 1;
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.max(1, Math.round(W * k * dpr)); cv.height = Math.max(1, Math.round(Hh * k * dpr));
      cv.style.width = Math.round(W * k) + 'px'; cv.style.height = Math.round(Hh * k) + 'px';
      var x = cv.getContext('2d'), a = k * dpr * z;
      function frame() { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height); x.setTransform(a, 0, 0, a, -a * (W - W / z) / 2, -a * (Hh - Hh / z) / 2); }
      frame();
      note.textContent = !s ? 'Pick a set or a few icons to begin' : l ? 'Inside “' + (l.name || 'shape') + '”' : st.zoom === 'close' ? 'Close up, 2.5 times' : 'Repeats seamlessly across the ' + d.width + ' × ' + d.height + ' page';
      if (!s) return;
      LE.motifBoot.load(c.scene).then(function (M) {
        var go = function () {
          if (MK !== st) return;
          frame();
          if (l && l.shape === 'glyph') M.glyph(x, { w: W, h: Hh, params: st.glyph || l.params, fill: { type: 'pattern', pattern: s } }, null, {});
          else if (l) {
            var sp = (A() && A().shapes ? A().shapes() : []).filter(function (q) { return q.id === l.shape; })[0];
            var path = null;
            try { path = new Path2D(sp && sp.path ? sp.path(W, Hh, Object.assign({ radius: l.radius || 0 }, l.params || {})) : 'M0 0H' + W + 'V' + Hh + 'H0Z'); } catch (e) { path = new Path2D('M0 0H' + W + 'V' + Hh + 'H0Z'); }
            x.save(); x.clip(path); M.paint(x, s, W, Hh, {}); x.restore();
          } else M.paint(x, s, W, Hh, {});
        };
        go();
        M.ready(s).then(go);
      });
    }
    function changed() { preview(); syncActions(); }

    /* A change to what the motifs are (set, picks, style, colours baked into colourful icons): rebuild them, then redraw. */
    var busy = 0, busyT = 0;
    function setBusy(on) {
      if (on) { busy++; if (!busyT) busyT = setTimeout(function () { busyT = 0; if (busy) { if (LE.fb) LE.fb.work(cv, true); else cv.classList.add('is-busy'); } }, 1); return; }
      busy = Math.max(0, busy - 1);
      if (!busy) { clearTimeout(busyT); busyT = 0; cv.classList.remove('is-busy'); if (LE.fb) LE.fb.work(cv, false); }
    }
    function refresh() {
      var my = ++st.tok, s = spec();
      if (!s.maker.items.length) { s.motifs = []; changed(); drawTray(); return Promise.resolve(); }
      var styleNow = s.maker.style === 'mix' ? 'line' : s.maker.style;
      var allIn = s.maker.items.every(function (it) { return kindOf(it) !== 'wi' || allStylesReady(nameOf(it)); });
      var fast = s.maker.items.every(function (it) { return kindOf(it) !== 'wi' || hasData(styleNow, nameOf(it)); }) && (s.maker.style !== 'mix' || allIn);
      if (fast) {
        var r0 = resolve(s);
        drawTray(); changed(); paintStyleArt();
        if (!allIn) ensure(s).then(function () { if (MK === st) paintStyleArt(); }, function () {});
        return Promise.resolve(r0);
      }
      setBusy(true);
      var job = build(s), me;
      st.pending = me = job.then(function () {}, function () {});
      return job.then(function (r) {
        setBusy(false);
        if (st.pending === me) st.pending = null;
        if (MK !== st || my !== st.tok) return r;
        if (r.missing.length && !r.ok) c.toast('These icons are not on this device yet. Check your connection.');
        else if (r.missing.length) c.toast(r.missing.length + (r.missing.length === 1 ? ' icon is' : ' icons are') + ' not on this device yet.');
        drawTray(); changed(); paintStyleArt();
        return r;
      }, function () { setBusy(false); if (st.pending === me) st.pending = null; c.toast('Icons did not load. Check your connection.'); });
    }
    function setItems(list) { mk().items = list.slice(0, MAX_MOTIFS); return refresh(); }

    /* ====================== Undo and redo inside the dialog ====================== */
    /* One step per action; a slider drag (key "sl:<what>:<gesture>") is one step however long it lasts. */
    function hist(key) {
      var now = Date.now();
      if (key && /^sl:/.test(key) && key === st.hk && now - st.ht < 900) { st.ht = now; return; }
      st.hk = key || null; st.ht = now;
      st.undo.push(clone(st.spec));
      if (st.undo.length > 80) st.undo.shift();
      st.redo = [];
      syncUndo();
    }
    function jump(from, to) {
      if (!from.length) return;
      to.push(clone(st.spec));
      st.spec = from.pop(); st.hk = null;
      refresh(); buildInsp(); syncLib(); syncUndo();
    }
    function undo() { jump(st.undo, st.redo); }
    function redo() { jump(st.redo, st.undo); }
    function syncUndo() { bUndo.disabled = !st.undo.length; bRedo.disabled = !st.redo.length; }
    /* On the document, so the keys still work when the focused button (Undo at the end of the history) turns itself off. */
    function onKey(e) {
      if (MK !== st || !card.isConnected) return;
      var k = e.key, mod = e.ctrlKey || e.metaKey, t = e.target;
      if (k === 'Escape' && !menu.hidden) { e.preventDefault(); e.stopPropagation(); showMenu(false); dl.focus(); return; }
      if (!mod || e.altKey) return;
      var typing = t && (t.tagName === 'TEXTAREA' || t.isContentEditable || (t.tagName === 'INPUT' && /^(text|search|number)$/.test(t.type)));
      if (typing) return;
      if (k === 'z' || k === 'Z') { e.preventDefault(); e.stopPropagation(); if (e.shiftKey) redo(); else undo(); }
      else if (k === 'y' || k === 'Y') { e.preventDefault(); e.stopPropagation(); redo(); }
    }
    document.addEventListener('keydown', onKey, true);

    /* ====================== Library ====================== */
    var libTop = el('div', 'sx-lab-pane-top sxpm-libtop');
    lab.lib.appendChild(libTop);
    var libClose = LE.lab.btn('Close library', { size: 'sm', run: function () { lab.openLib(false); } });
    libClose.classList.add('sxpm-libclose');
    libTop.appendChild(libClose);
    var libSeg = LE.lab.seg(libTop, [['looks', 'Patterns'], ['sets', 'Icon sets'], ['icons', 'Icons']], st.libTab, function (v) { showLib(v); });
    help(libSeg.el, 'pattern.modes'); libSeg.el.classList.add('sxp-modes');
    var tops = { looks: el('div', 'sxpm-subtop'), sets: el('div', 'sxpm-subtop'), icons: el('div', 'sxpm-subtop') };
    var bodies = { looks: el('div', 'sxpm-lp'), sets: el('div', 'sxpm-lp'), icons: el('div', 'sxpm-lp') };
    Object.keys(tops).forEach(function (k) { libTop.appendChild(tops[k]); lab.lib.appendChild(bodies[k]); bodies[k].dataset.lib = k; });
    var built = {};
    function showLib(v) {
      st.libTab = v; libSeg.set(v);
      Object.keys(tops).forEach(function (k) { tops[k].hidden = k !== v; bodies[k].hidden = k !== v; });
      if (!built[v]) { built[v] = true; ({ looks: buildLooks, sets: buildSets, icons: buildIcons })[v](); }
      lab.lib.scrollTop = 0;
    }
    /* Pictures draw as they scroll into view (the library pane is the scroller). */
    function lazy(nodes, fn) {
      if (!('IntersectionObserver' in window)) { nodes.forEach(fn); return; }
      var io = new IntersectionObserver(function (ents) { ents.forEach(function (en) { if (en.isIntersecting) { io.unobserve(en.target); fn(en.target); } }); }, { root: lab.lib, rootMargin: '200px 0px' });
      nodes.forEach(function (n) { io.observe(n); });
      ios.push(io);
    }
    function picTile(item) { var i = el('i', 'sxpm-pic'); i._item = item; return i; }
    function chipsRow(parent, opts, cur, onPick, label) {
      var row = el('div', 'sx-lab-chips'); row.setAttribute('role', 'group'); if (label) row.setAttribute('aria-label', label);
      function mark(v) { Array.prototype.forEach.call(row.children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === String(v))); }); }
      opts.forEach(function (op) {
        var b = el('button', 'sx-lab-chip', op[1]); b.type = 'button'; b.dataset.v = op[0];
        b.addEventListener('click', function () { mark(op[0]); onPick(op[0]); });
        row.appendChild(b);
      });
      mark(cur);
      parent.appendChild(row);
      return { el: row, mark: mark };
    }
    function group(parent, title, small) {
      var g = el('section', 'sx-lab-group'), h = el('h3', null, title);
      if (small) h.appendChild(el('small', null, small));
      g.appendChild(h); parent.appendChild(g);
      return g;
    }

    /* Ready-made: looks made from our icons, the classic patterns, and My patterns. */
    var lookTiles = [];
    function buildLooks() {
      var mineN = (window.LEStudioPatterns && LEStudioPatterns.mine ? LEStudioPatterns.mine() : []).length;
      chipsRow(tops.looks, [['icons', 'Our icons'], ['classic', 'Classic'], ['mine', 'My patterns' + (mineN ? ' (' + mineN + ')' : '')]], st.lookFilter, function (v) { st.lookFilter = v; drawLooks(); }, 'Kind of pattern');
      drawLooks();
    }
    function lookPick(sp, id) {
      hist('look');
      var s = adopt(sp);
      if (id) s.id = id;
      st.spec = s; st.touched = true;
      refresh(); buildInsp(); syncLib();
    }
    function drawLooks() {
      var b = bodies.looks;
      b.innerHTML = ''; lookTiles = [];
      var f = st.lookFilter;
      if (f === 'icons') {
        b.appendChild(el('p', 'sxpm-lead', 'Ready-made patterns. Tap one, then change anything.'));
        Promise.all([loadIndex(), loadSets()]).then(function (r) {
          var d = r[1];
          if (st.lookFilter !== 'icons') return;
          var g = group(b, 'Made from our icons', String(d.gallery.length));
          help(g, 'pattern.gallery', true);
          var items = d.gallery.map(function (x) { var sty = styleById(x.style); return { id: x.id, name: x.name, sub: (sty ? sty.name : x.style) + ' icons', pic: picTile(x) }; });
          var t = LE.lab.tiles(g, items, { current: spec().id, onPick: function (it) {
            var look = d.gallery.filter(function (x) { return x.id === it.id; })[0];
            if (look) lookPick(specOfLook(look, d.sets), look.id);
          } });
          t.el.classList.add('sxpm-looks');
          lookTiles.push(t);
          lazy([].slice.call(t.el.querySelectorAll('.sxpm-pic')), function (n) { paintLook(c, n, specOfLook(n._item, d.sets), 240, 180); });
        }, function () { b.appendChild(el('p', 'sx-lab-empty', 'Ready-made patterns did not load. Check your connection.')); });
        return;
      }
      if (f === 'mine') {
        var list = window.LEStudioPatterns && LEStudioPatterns.mine ? LEStudioPatterns.mine() : [];
        if (!list.length) { b.appendChild(el('p', 'sx-lab-empty', 'Patterns you save live here, on this device. Use Save to My patterns under More settings.')); return; }
        drawSpecTiles(group(b, 'My patterns', list.length + ' saved'), list);
        return;
      }
      var wait = el('p', 'sx-lab-empty', 'Loading the classic patterns…');
      b.appendChild(wait);
      (window.LEStudioPatterns && LEStudioPatterns.presets ? LEStudioPatterns.presets() : Promise.reject(new Error('none'))).then(function (list) {
        if (st.lookFilter !== 'classic') return;
        wait.remove();
        var groups = [];
        list.forEach(function (p) { if (groups.indexOf(p.group || 'More') < 0) groups.push(p.group || 'More'); });
        groups.forEach(function (gname) { drawSpecTiles(group(b, gname), list.filter(function (p) { return (p.group || 'More') === gname; })); });
      }, function () { wait.textContent = 'Classic patterns did not load. Check your connection.'; });
    }
    function drawSpecTiles(parent, list) {
      var t = LE.lab.tiles(parent, list.map(function (p) { return { id: p.id, name: p.name, pic: picTile(p) }; }), { current: spec().id, onPick: function (it) {
        var p = list.filter(function (x) { return x.id === it.id; })[0];
        if (p) lookPick(p.spec, p.id);
      } });
      t.el.classList.add('sxpm-looks');
      lookTiles.push(t);
      lazy([].slice.call(t.el.querySelectorAll('.sxpm-pic')), function (n) { var s0 = clean(n._item.spec); if (s0) paintThumb(c, n, s0, 240, 180); });
    }

    /* Icon sets: themed sets as pictures, and Surprise me. */
    var setTiles = null;
    function buildSets() {
      var b = bodies.sets;
      var sur = el('section', 'sxpm-surprise');
      help(sur, 'pattern.surprise');
      sur.appendChild(el('h3', null, 'Surprise me'));
      sur.appendChild(el('p', 'sx-lab-hint', 'Random icons from one topic. Tap again for a new roll.'));
      var topic = el('select', 'sx-lab-select'); topic.id = 'sxpm-topic';
      topic.appendChild(new Option('Any topic', ''));
      topic.addEventListener('change', function () { mk().cat = topic.value; });
      LE.lab.field(sur, 'Topic', topic);
      var cnt = c.ui.slider({ label: 'How many icons', min: 3, max: 16, value: clamp(mk().n || 8, 3, 16), reset: 8, fmt: String, onInput: function (v) { mk().n = v; } });
      help(cnt, 'pattern.count');
      sur.appendChild(cnt);
      var go = LE.lab.btn('Surprise me', { icon: 'shuffle', kind: 'primary', run: function () { surprise(); } });
      go.classList.add('sxp-surprise');
      sur.appendChild(go);
      b.appendChild(sur);
      loadIndex().then(function () {
        A().withiconsCategories().filter(function (x) { return !DULL[x.id]; }).forEach(function (x) { topic.appendChild(new Option(x.id.replace(/-/g, ' ').replace(/^./, function (m) { return m.toUpperCase(); }), x.id)); });
        topic.value = mk().cat || '';
      }, function () {});
      var grid = el('div');
      b.appendChild(grid);
      loadSets().then(function (d) {
        st.sets = d.sets;
        var groups = [];
        d.sets.forEach(function (s) { if (groups.indexOf(s.group) < 0) groups.push(s.group); });
        chipsRow(tops.sets, [['', 'All']].concat(groups.map(function (g) { return [g, g]; })), st.setGroup, function (v) { st.setGroup = v; drawSetTiles(grid); }, 'Set topics');
        drawSetTiles(grid);
      }, function () { grid.appendChild(el('p', 'sx-lab-empty', 'Icon sets did not load. Check your connection.')); });
    }
    function drawSetTiles(grid) {
      grid.innerHTML = '';
      var list = st.sets.filter(function (s) { return !st.setGroup || s.group === st.setGroup; });
      var g = group(grid, st.setGroup || 'All icon sets', list.length + ' sets');
      setTiles = LE.lab.tiles(g, list.map(function (s) { return { id: s.id, name: s.name, sub: s.icons.length + ' icons', pic: picTile(s) }; }), { current: mk().mode === 'set' ? mk().set : null, onPick: function (it) {
        var s = st.sets.filter(function (x) { return x.id === it.id; })[0];
        if (s) pickSet(s);
      } });
      setTiles.el.classList.add('sxpm-sets');
      Array.prototype.forEach.call(setTiles.el.children, function (t) { t.classList.add('sxp-set'); t.dataset.set = t.dataset.id; });
      lazy([].slice.call(setTiles.el.querySelectorAll('.sxpm-pic')), function (n) {
        var s = n._item, sp = blankSpec();
        sp.layout = 'halfdrop'; sp.size = 0.06; sp.spacing = 0.45; sp.colors = s.look.colors.slice(); sp.bg = s.look.bg; sp.maker.style = mk().style === 'mix' ? 'line' : mk().style; sp.maker.colorMode = 'palette';
        sp.maker.items = s.icons.slice(0, 4).map(function (x) { return 'wi:' + x; });
        paintLook(c, n, sp, 240, 180);
      });
    }
    function pickSet(s) {
      hist('set');
      var m = mk();
      m.mode = 'set'; m.set = s.id;
      m.n = Math.min(Math.max(Math.min(8, s.icons.length), m.n || 8), s.icons.length, MAX_MOTIFS);
      /* A fresh pattern takes the set's own look; colours you chose yourself stay. */
      if (!st.touched) {
        spec().colors = s.look.colors.slice(); spec().bg = s.look.bg; m.palette = '';
        if (m.colorMode === 'one' || m.colorMode === 'duotone') m.colorMode = 'palette';
        applyColourMode(spec()); drawColours();
      }
      syncLib();
      var r = setItems(s.icons.slice(0, m.n).map(function (x) { return 'wi:' + x; }));
      drawSetNote();
      return r;
    }
    function surprise() {
      return loadIndex().then(function () {
        hist('surprise');
        var cat = mk().cat, names = A().withiconsNames(cat || '').filter(function (n) { return cat || !DULL[A().withiconsCategory(n)]; });
        var n = clamp(mk().n || 8, 3, 16), pick = [], pool = names.slice();
        while (pick.length < n && pool.length) pick.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
        mk().mode = 'surprise'; mk().set = '';
        spec().seed = 1 + Math.floor(Math.random() * 99998);
        syncLib(); drawSetNote();
        return setItems(pick.map(function (x) { return 'wi:' + x; }));
      });
    }

    /* Icons: search our 1,000 icons, shapes, emoji, line and solid icons, or add your own SVGs. */
    var pickGrid, pickInput, catRow, upPane, pickTok = 0, srcRow;
    var SOURCES = [['wi', 'Our icons'], ['shape', 'Shapes'], ['emoji', 'Emoji'], ['lucide', 'Line icons'], ['phosphor', 'Solid icons'], ['up', 'Your SVGs']];
    function buildIcons() {
      var sb = el('div', 'sx-lab-search'); sb.innerHTML = LE.lab.icon('search');
      pickInput = el('input'); pickInput.type = 'search'; pickInput.placeholder = 'Search 1,000 icons'; pickInput.setAttribute('aria-label', 'Search icons');
      sb.appendChild(pickInput); tops.icons.appendChild(sb);
      var t = 0;
      pickInput.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { st.q = pickInput.value.trim(); loadPicks(); }, 120); });
      srcRow = chipsRow(tops.icons, SOURCES, st.src, function (v) { st.src = v; st.q = ''; st.cat = ''; pickInput.value = ''; drawCats(); loadPicks(); }, 'Where icons come from');
      Array.prototype.forEach.call(srcRow.el.children, function (b) { b.dataset.set = b.dataset.v; });
      srcRow.el.classList.add('sxp-sets');
      var b = bodies.icons;
      b.appendChild(el('p', 'sxpm-lead', 'Tap icons to add them to your pattern. Tap again to take one out.'));
      catRow = el('div', 'sx-lab-chips sxpm-cats'); b.appendChild(catRow);
      pickGrid = el('div', 'sxpm-picks'); pickGrid.setAttribute('role', 'group'); pickGrid.setAttribute('aria-label', 'Icons');
      b.appendChild(pickGrid);
      upPane = el('div', 'sxpm-up'); upPane.hidden = true; b.appendChild(upPane);
      drawCats(); loadPicks();
    }
    function drawCats() {
      catRow.innerHTML = '';
      pickInput.parentNode.hidden = st.src === 'shape' || st.src === 'up';
      catRow.hidden = st.src === 'shape' || st.src === 'up';
      pickInput.placeholder = st.src === 'wi' ? 'Search 1,000 icons' : st.src === 'emoji' ? 'Search emoji' : 'Search icons';
      var chip = function (v, label, on, fn) { var x = el('button', 'sx-lab-chip', label); x.type = 'button'; x.setAttribute('aria-pressed', String(!!on)); x.addEventListener('click', function () { Array.prototype.forEach.call(catRow.children, function (y) { y.setAttribute('aria-pressed', String(y === x)); }); fn(); }); catRow.appendChild(x); };
      if (st.src === 'wi') {
        loadIndex().then(function () {
          if (st.src !== 'wi') return;
          /* Topics that make good patterns first, interface symbols last. */
          var cats = A().withiconsCategories().slice().sort(function (p, q) { return (DULL[p.id] ? 1 : 0) - (DULL[q.id] ? 1 : 0); });
          [['', 'All']].concat(cats.map(function (x) { return [x.id, x.id.replace(/-/g, ' ').replace(/^./, function (m) { return m.toUpperCase(); })]; })).forEach(function (cat) {
            chip(cat[0], cat[1], st.cat === cat[0], function () { st.cat = cat[0]; st.q = ''; pickInput.value = ''; loadPicks(); });
          });
        }, function () {});
      } else TOPICS.forEach(function (tp) { chip(tp[1], tp[0], false, function () { st.q = tp[1]; pickInput.value = tp[1]; loadPicks(); }); });
    }
    function itemFor(id) { return st.src === 'wi' ? 'wi:' + id : id; }
    function markPicked() {
      var have = mk().items;
      [pickGrid, upPane].forEach(function (g) { if (g) g.querySelectorAll('.sxp-pick').forEach(function (n) { n.setAttribute('aria-pressed', String(have.indexOf(n.getAttribute('data-item')) >= 0)); }); });
    }
    function toggleItem(item) {
      var l = mk().items.slice(), at = l.indexOf(item);
      if (at < 0 && l.length >= MAX_MOTIFS) { c.toast('Up to ' + MAX_MOTIFS + ' icons in one pattern.'); return; }
      hist('items');
      st.touched = true;
      if (at >= 0) l.splice(at, 1); else l.push(item);
      mk().mode = 'own'; mk().set = '';
      syncLib(); drawSetNote();
      setItems(l); markPicked();
    }
    function pickTile(id, label, imgSrc) {
      var n = el('button', 'sxp-pick sxpm-pick'); n.type = 'button';
      n.appendChild(el('img')).alt = '';
      n.setAttribute('aria-label', label); n.title = label;
      n.setAttribute('data-ref', id); n.setAttribute('data-item', itemFor(id)); n.setAttribute('aria-pressed', 'false');
      n.addEventListener('click', function () { toggleItem(n.getAttribute('data-item')); });
      if (imgSrc) n.firstChild.src = imgSrc;
      return n;
    }
    function loadPicks() {
      var my = ++pickTok, src = st.src;
      upPane.hidden = src !== 'up'; pickGrid.hidden = src === 'up';
      if (src === 'up') { drawUploads(); return; }
      pickGrid.innerHTML = '';
      if (src === 'shape') {
        SHAPE_MOTIFS.forEach(function (s) {
          var url = URL.createObjectURL(new Blob(['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="' + ink() + '" color="' + ink() + '">' + s[2].split('currentColor').join(ink()) + '</svg>'], { type: 'image/svg+xml' }));
          murls['shape:' + s[0]] = url;
          pickGrid.appendChild(pickTile('shape:' + s[0], s[1], url));
        });
        markPicked();
        return;
      }
      if (src === 'wi') {
        loadIndex().then(function () {
          if (my !== pickTok) return;
          var names = st.q ? (A().search(st.q, { set: 'withicons', style: 'line', limit: 96 }) || []).map(function (r) { return r.name; })
            : A().withiconsNames(st.cat || '').filter(function (n) { return st.cat || !DULL[A().withiconsCategory(n)]; }).slice(0, 160);
          if (!names.length) { pickGrid.appendChild(el('p', 'sx-lab-empty', 'No matches. Try a simpler word like heart, cake or plane.')); return; }
          var tiles = names.map(function (n) { var t = pickTile(n, nice(n)); pickGrid.appendChild(t); return t; });
          markPicked();
          lazy(tiles, function (n) {
            var name = n.getAttribute('data-ref');
            need('line', name).then(function () { try { n.firstChild.src = U().svgUrl('withicons:line/' + name, ink()); } catch (e) { n.remove(); } }, function () { n.classList.add('is-missing'); });
          });
        }, function () { if (my === pickTok) pickGrid.appendChild(el('p', 'sx-lab-empty', 'Icons did not load. Check your connection.')); });
        return;
      }
      Promise.resolve(A().load(src)).then(function () {
        if (my !== pickTok) return;
        var ids = st.q ? A().search(st.q, { set: src, limit: 72 }).map(function (r) { return r.id; })
          : DEFAULTS[src].map(function (n) { return src + ':' + n; }).filter(function (id) { try { A().svg(id); return true; } catch (e) { return false; } });
        if (!ids.length) { pickGrid.appendChild(el('p', 'sx-lab-empty', 'No matches. Try another word, or another source.')); return; }
        ids.forEach(function (id) { try { pickGrid.appendChild(pickTile(id, nice(id), U().svgUrl(id, src === 'emoji' ? null : ink()))); } catch (e) { /* skip */ } });
        markPicked();
      }, function () { if (my === pickTok) pickGrid.appendChild(el('p', 'sx-lab-empty', 'This library did not load. Check your connection.')); });
    }
    function drawUploads() {
      upPane.innerHTML = '';
      var drop = el('label', 'sxpm-upload sxp-upload');
      help(drop, 'pattern.upload');
      drop.innerHTML = '<input type="file" accept=".svg,image/svg+xml" multiple hidden><span>' + c.ic('upload') + '<b>Add SVG files</b><small>Your own icons, logos or doodles. They stay in the pattern.</small></span>';
      var inp = drop.querySelector('input');
      inp.onchange = function () {
        [].slice.call(inp.files || []).slice(0, 6).forEach(function (f) {
          if (f.size > 120000) { c.toast(f.name + ' is too big for a pattern (120 KB at most).'); return; }
          f.text().then(function (txt) {
            var ok = clean({ motifs: [{ svg: txt.trim() }] });
            if (!ok) { c.toast(f.name + ' could not be used. It may be too detailed, or not a plain SVG.'); return; }
            var id = 'u' + Date.now().toString(36) + (st.uploads++);
            spec().motifs.push({ ref: 'upload:' + id, svg: ok.motifs[0].svg, mono: /currentColor/.test(ok.motifs[0].svg) });
            toggleItem('up:' + id);
            drawUploads();
          });
        });
        inp.value = '';
      };
      upPane.appendChild(drop);
      var mine = spec().motifs.filter(function (m) { return /^upload:/.test(m.ref || ''); });
      if (mine.length) {
        upPane.appendChild(el('p', 'sxpm-lead', 'Your SVGs. Tap to use or take out.'));
        var g = el('div', 'sxpm-picks');
        mine.forEach(function (m) { var t = pickTile(m.ref, 'Your SVG', motifUrl(m)); t.setAttribute('data-item', itemOfRef(m.ref)); g.appendChild(t); });
        upPane.appendChild(g);
        markPicked();
      }
    }
    function syncLib() {
      lookTiles.forEach(function (t) { t.set(spec().id); });
      if (setTiles) setTiles.set(mk().mode === 'set' ? mk().set : null);
      markPicked();
    }
    function motifUrl(m) {
      var key = m.svg.length + m.svg.slice(0, 50) + m.svg.slice(-50) + (m.mono ? 1 : 0);
      if (murls[key]) return murls[key];
      return (murls[key] = URL.createObjectURL(new Blob([m.mono ? m.svg.split('currentColor').join(ink()) : m.svg], { type: 'image/svg+xml' })));
    }

    /* ====================== Settings ====================== */
    var trayEl, countEl, setBox, styleBox, colourBox;
    function remember() { lab.insp.querySelectorAll('details.sx-lab-sec').forEach(function (d) { st.open[d.dataset.sec] = d.open; }); }
    function sec(title, id, o) {
      var b = LE.lab.section(lab.insp, title, o);
      var d = b.parentNode; d.dataset.sec = id;
      if (d.tagName === 'DETAILS' && st.open[id] != null) d.open = st.open[id];
      return b;
    }
    function slider(key, label, o, helpId) {
      var s = c.ui.slider(Object.assign({ label: label, onInput: function (v, g) { hist('sl:' + key + ':' + g); o.set(v); changed(); } }, o));
      s.classList.add('sxpm-slider'); s.dataset.key = key;
      if (helpId) help(s, helpId);
      return s;
    }
    function switchRow(label, sub, on, fn, helpId) {
      var r = el('label', 'sxpm-switch sxp-check');
      r.innerHTML = '<input type="checkbox" role="switch"><span><b></b><small></small></span>';
      r.querySelector('b').textContent = label; r.querySelector('small').textContent = sub;
      var i = r.querySelector('input'); i.checked = !!on;
      i.addEventListener('change', function () { fn(i.checked); });
      if (helpId) help(r, helpId, true);
      return r;
    }
    function resetSec(fn) { return function () { hist('reset'); fn(spec()); buildInsp(); refresh(); syncLib(); }; }
    function buildInsp() {
      var keep = lab.insp.scrollTop;
      remember();
      lab.insp.innerHTML = '';
      var s = spec();
      /* Your icons (the key section) */
      var key = sec('Your icons', 'icons', { key: true, reset: resetSec(function (x) { x.maker = clone(st.first); }) });
      if (st.glyph) {
        var gin = el('input', 'sx-lab-input'); gin.type = 'text'; gin.maxLength = 2; gin.autocomplete = 'off'; gin.spellcheck = false; gin.id = 'sxpm-glyph';
        gin.value = String.fromCodePoint(Math.round(st.glyph.char || 65));
        gin.addEventListener('input', function () { var ch = Array.from(gin.value.trim())[0]; if (!ch) return; st.glyph.char = ch.codePointAt(0); preview(); });
        help(LE.lab.field(key, 'Letter or number', gin).el, 'background.maker.glyph');
      }
      var tray = el('div', 'sxpm-tray');
      help(tray, 'pattern.tray');
      var th = el('div', 'sxpm-tray-h');
      th.appendChild(el('span', null, 'In your pattern'));
      countEl = el('output', 'sxp-count'); countEl.setAttribute('aria-live', 'polite');
      th.appendChild(countEl);
      tray.appendChild(th);
      trayEl = el('div', 'sxpm-chips sxp-chosen'); trayEl.setAttribute('aria-label', 'Icons in your pattern');
      tray.appendChild(trayEl);
      var add = LE.lab.btn('Add icons', { icon: 'plus', size: 'sm', run: function () { showLib('icons'); lab.tab('library'); lab.openLib(true); setTimeout(function () { if (pickInput && !pickInput.parentNode.hidden) pickInput.focus(); }, 60); } });
      add.classList.add('sxpm-addicons');
      tray.appendChild(add);
      key.appendChild(tray);
      setBox = el('div', 'sxpm-setbox'); key.appendChild(setBox);
      styleBox = el('div', 'sxpm-stylebox'); key.appendChild(styleBox);
      drawTray(); drawSetNote(); drawStyle();

      /* Layout */
      var lay = sec('Layout', 'layout', { reset: resetSec(function (x) { x.layout = 'halfdrop'; }) });
      var segL = LE.lab.seg(null, MAIN_LAYOUTS.map(function (id) { return [id, LAYOUT_NAMES[id]]; }), s.layout, function (v) { setLayout(v); });
      Array.prototype.forEach.call(segL.el.children, function (b) { b.classList.add('sxp-layout'); b.dataset.layout = b.dataset.v; help(b, 'pattern.layout.' + b.dataset.v, true); b.setAttribute('aria-label', LAYOUT_NAMES[b.dataset.v] + ' layout'); });
      help(LE.lab.field(lay, 'Arrangement', segL.el).el, 'background.maker.layout');
      var more = el('div', 'sxpm-layouts'); more.setAttribute('role', 'group'); more.setAttribute('aria-label', 'More arrangements');
      Object.keys(LAYOUT_NAMES).filter(function (id) { return MAIN_LAYOUTS.indexOf(id) < 0; }).forEach(function (id) {
        var t = el('button', 'sxpm-layout sxp-layout'); t.type = 'button'; t.dataset.layout = id;
        t.innerHTML = layoutIcon(id); t.appendChild(el('span', null, LAYOUT_NAMES[id]));
        help(t, 'pattern.layout.' + id, true);
        t.addEventListener('click', function () { setLayout(id); });
        more.appendChild(t);
      });
      LE.lab.field(lay, 'More arrangements', more);
      function markLayout() {
        segL.set(spec().layout);
        more.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.layout === spec().layout)); });
      }
      function setLayout(v) { hist('layout'); spec().layout = v; st.touched = true; markLayout(); changed(); }
      markLayout();
      var arr = LE.lab.btn('New arrangement', { icon: 'shuffle', size: 'sm', run: function () { hist('seed'); spec().seed = 1 + Math.floor(Math.random() * 99998); if (mk().style === 'mix' || mk().colorMode === 'random') refresh(); else changed(); } });
      arr.classList.add('sxpm-arrange');
      help(arr, 'pattern.arrange');
      lay.appendChild(arr);
      lay.appendChild(el('p', 'sx-lab-hint', 'Moves only the random parts: where icons land, their turns and sizes.'));

      /* Spacing */
      var sp = sec('Spacing', 'spacing', { reset: resetSec(function (x) { x.spacing = 0.7; x.pad = 0; }) });
      sp.appendChild(slider('spacing', 'Space between icons', { min: 0, max: 300, step: 5, value: Math.round(s.spacing * 100), reset: 70, fmt: function (v) { return v + '%'; }, set: function (v) { spec().spacing = v / 100; } }, 'background.patterns.spacing'));
      sp.appendChild(slider('pad', 'Margin at the edges', { min: 0, max: 30, value: Math.round((s.pad || 0) * 100), reset: 0, fmt: function (v) { return v ? v + '%' : 'None'; }, set: function (v) { spec().pad = v / 100; } }, 'pattern.padding'));

      /* Size */
      var sz = sec('Size', 'size', { reset: resetSec(function (x) { x.size = 0.08; x.jitter.scale = 0; }) });
      sz.appendChild(slider('size', 'Icon size', { min: 2, max: 40, value: Math.round(s.size * 100), reset: 8, fmt: function (v) { return v + '%'; }, set: function (v) { spec().size = v / 100; } }, 'background.patterns.size'));
      sz.appendChild(slider('sizeVar', 'Size variety', { min: 0, max: 90, value: Math.round(s.jitter.scale * 100), reset: 0, fmt: function (v) { return v ? '±' + v + '%' : 'Off'; }, set: function (v) { spec().jitter.scale = v / 100; } }, 'pattern.sizevar'));

      /* Rotation */
      var rt = sec('Rotation', 'rotation', { reset: resetSec(function (x) { x.rotation = 0; x.jitter.rotate = 0; x.flip = false; }) });
      var rmode = s.jitter.rotate > 0 && !s.rotation ? 'random' : 'fixed';
      var rseg = LE.lab.seg(null, [['fixed', 'Same angle'], ['random', 'Random turns']], rmode, function (v) { showRot(v); });
      help(LE.lab.field(rt, 'How icons turn', rseg.el).el, 'pattern.rotation');
      var fixed = slider('rot', 'Angle', { min: -180, max: 180, value: Math.round(s.rotation), reset: 0, fmt: function (v) { return v + '°'; }, set: function (v) { spec().rotation = v; } });
      var rnd = slider('rotJ', 'Turn up to', { min: 0, max: 180, value: Math.round(s.jitter.rotate), reset: 0, fmt: function (v) { return v ? '±' + v + '°' : 'Off'; }, set: function (v) { spec().jitter.rotate = v; } });
      rt.appendChild(fixed); rt.appendChild(rnd);
      function showRot(v) { fixed.hidden = v !== 'fixed'; rnd.hidden = v !== 'random'; }
      showRot(rmode);
      rt.appendChild(switchRow('Alternate flip', 'Every other icon is mirrored', s.flip, function (on) { hist('flip'); spec().flip = on; changed(); }, 'pattern.flip'));

      /* Colours */
      colourBox = sec('Colours', 'colours', { reset: resetSec(function (x) { x.maker.colorMode = 'palette'; x.maker.palette = 'Blush'; x.colors = PALETTES[1][1].slice(); x.bg = '#FFF6F3'; delete x.bg2; delete x.bgAngle; applyColourMode(x); }) });
      drawColours();

      /* More settings */
      var ms = sec('More settings', 'more', { open: false, reset: resetSec(function (x) { x.opacity = 1; }) });
      ms.appendChild(slider('opacity', 'Pattern opacity', { min: 5, max: 100, value: Math.round(s.opacity * 100), reset: 100, fmt: function (v) { return v + '%'; }, set: function (v) { spec().opacity = v / 100; } }));
      var nameIn = el('input', 'sx-lab-input'); nameIn.type = 'text'; nameIn.maxLength = 60; nameIn.placeholder = 'My pattern'; nameIn.autocomplete = 'off'; nameIn.id = 'sxpm-name';
      nameIn.value = /^my-/.test(s.id) ? (s.name || '') : (st.nameIn ? st.nameIn.value : '');
      st.nameIn = nameIn;
      var nf = LE.lab.field(ms, 'Pattern name', nameIn, { hint: 'Used for My patterns and for downloads.' });
      help(nf.el, 'background.maker.save');
      var save = LE.lab.btn('Save to My patterns', { icon: 'plus', run: function () {
        var sp2 = clean(spec());
        if (!sp2) { c.toast('Pick a set or a few icons first.'); return; }
        var saved = LEStudioPatterns.addMine(c, sp2, nameIn.value || sp2.name);
        if (saved) { st.spec.id = saved.id; st.spec.name = saved.name; status('Saved to My patterns on this device'); }
      } });
      save.classList.add('sxp-save'); help(save, 'background.maker.save');
      ms.appendChild(save);
      if (!asLayer) {
        var shp = LE.lab.btn('Add as a heart shape', { icon: 'plus', run: function () {
          var s3 = clean(spec());
          if (!s3) { c.toast('Pick a set or a few icons first.'); return; }
          MK = null; c.closeModal();
          LEStudioPatterns.addShape(c, 'heart', s3);
        } });
        shp.classList.add('sxp-asshape'); help(shp, 'background.patterns.shapes', true);
        ms.appendChild(shp);
      }
      lab.insp.scrollTop = keep;
      syncActions();
    }
    function drawTray() {
      if (!trayEl) return;
      trayEl.innerHTML = '';
      var list = mk().items;
      countEl.textContent = list.length + ' of ' + MAX_MOTIFS;
      if (!list.length) trayEl.appendChild(el('p', 'sxpm-empty', 'Nothing yet. Pick a set or a ready-made pattern, or add icons.'));
      list.forEach(function (it) {
        var m = spec().motifs.filter(function (x) { return x.ref === refOf(it, mk().style) || (kindOf(it) === 'wi' && x.ref && x.ref.indexOf('/' + nameOf(it)) > 0); })[0];
        var t = el('button', 'sxpm-chip sxp-chip-motif'); t.type = 'button';
        t.innerHTML = '<img alt=""><span class="sxpm-x" aria-hidden="true">' + c.ic('x') + '</span>';
        t.setAttribute('aria-label', 'Take ' + nice(it) + ' out'); t.title = 'Take ' + nice(it) + ' out';
        if (m) t.firstChild.src = motifUrl(m); else t.classList.add('is-wait');
        t.addEventListener('click', function () {
          var l = mk().items.slice(), at = l.indexOf(it);
          if (at < 0) return;
          hist('items'); l.splice(at, 1); st.touched = true; t.remove();
          setItems(l).then(markPicked); markPicked();
        });
        trayEl.appendChild(t);
      });
      syncActions();
    }
    function drawSetNote() {
      if (!setBox) return;
      setBox.innerHTML = '';
      var s = mk().mode === 'set' ? st.sets.filter(function (x) { return x.id === mk().set; })[0] : null;
      if (!s && mk().mode === 'set' && mk().set && !st.sets.length) loadSets().then(function (d) { st.sets = d.sets; drawSetNote(); }, function () {});
      if (!s) return;
      var cap = Math.min(s.icons.length, MAX_MOTIFS);
      if (cap <= 4) return;
      var sl = c.ui.slider({ label: 'Icons from the ' + s.name + ' set', min: 3, max: cap, value: clamp(mk().n, 3, cap), reset: Math.min(8, cap), fmt: function (v) { return v + ' of ' + s.icons.length; }, onInput: function (v, g) {
        hist('sl:n:' + g); mk().n = v; mk().mode = 'set'; setItems(s.icons.slice(0, v).map(function (x) { return 'wi:' + x; }));
      } });
      help(sl, 'pattern.count');
      setBox.appendChild(sl);
    }

    /* Style: the current style shown with your icons; Change opens all 34 styles and Mix. */
    var styleGrid = null, styleCur = null;
    function drawStyle() {
      styleBox.innerHTML = '';
      var f = el('div', 'sx-lab-field');
      f.appendChild(el('div', 'sx-lab-label', 'Icon style'));
      styleCur = el('button', 'sxpm-stylecur'); styleCur.type = 'button'; styleCur.setAttribute('aria-expanded', String(st.styleOpen));
      styleCur.innerHTML = '<span class="sxpm-st-art"><img alt=""><img alt=""></span><span class="sxpm-st-txt"><b></b><small></small></span><span class="sxpm-st-go">' + (st.styleOpen ? 'Done' : 'Change') + '</span>';
      styleCur.addEventListener('click', function () { st.styleOpen = !st.styleOpen; drawStyle(); });
      help(styleCur, 'pattern.styles');
      f.appendChild(styleCur);
      styleBox.appendChild(f);
      styleGrid = el('div', 'sxpm-styles sxp-styles'); styleGrid.setAttribute('role', 'listbox'); styleGrid.setAttribute('aria-label', 'Icon style');
      styleGrid.hidden = !st.styleOpen;
      styleBox.appendChild(styleGrid);
      loadIndex().then(function () {
        var cur = styleById(mk().style);
        styleCur.querySelector('b').textContent = mk().style === 'mix' ? 'Mix styles' : cur ? cur.name : mk().style;
        styleCur.querySelector('small').textContent = mk().items.some(function (x) { return kindOf(x) === 'wi'; }) ? (mk().style === 'mix' ? 'A different style for each icon' : 'Changes all our icons at once') : 'Styles change our icons only';
        if (st.styleOpen) {
          var mixT = el('button', 'sxpm-style sxp-style is-mix'); mixT.type = 'button'; mixT.dataset.style = 'mix'; mixT.setAttribute('role', 'option');
          mixT.innerHTML = '<span class="sxpm-st-art sxp-mixart"></span><b>Mix styles</b>';
          help(mixT, 'pattern.mix');
          mixT.addEventListener('click', function () { pickStyle('mix'); });
          styleGrid.appendChild(mixT);
          var g0 = '';
          styleList().forEach(function (s) {
            if (s.group !== g0) { g0 = s.group; styleGrid.appendChild(el('h4', 'sxpm-sgroup', g0.replace(/-/g, ' '))); }
            var t = el('button', 'sxpm-style sxp-style'); t.type = 'button'; t.dataset.style = s.id; t.setAttribute('role', 'option'); t.setAttribute('aria-label', s.name + ' style');
            t.innerHTML = '<span class="sxpm-st-art"><img alt=""><img alt=""></span><b></b>';
            t.querySelector('b').textContent = s.name;
            t.addEventListener('click', function () { pickStyle(s.id); });
            styleGrid.appendChild(t);
          });
        }
        markStyle(); paintStyleArt();
      }, function () { styleCur.querySelector('b').textContent = 'Styles did not load'; });
    }
    function markStyle() {
      if (!styleGrid) return;
      styleGrid.querySelectorAll('.sxpm-style').forEach(function (n) { var on = n.dataset.style === mk().style; n.setAttribute('aria-selected', String(on)); n.classList.toggle('is-on', on); });
    }
    function pickStyle(id) {
      if (mk().style === id) return;
      hist('style');
      mk().style = id; st.touched = true;
      markStyle();
      var cur = styleById(id);
      if (styleCur) styleCur.querySelector('b').textContent = id === 'mix' ? 'Mix styles' : cur ? cur.name : id;
      refresh();
    }
    /* Each style tile shows your first two icons in that style (one small file holds every style of an icon). */
    function paintStyleArt() {
      if (!styleCur) return;
      var wis = mk().items.filter(function (x) { return kindOf(x) === 'wi'; }).slice(0, 2).map(nameOf);
      var imgsOf = function (n) { return n ? n.querySelectorAll('img') : []; };
      if (!wis.length) { [].slice.call(imgsOf(styleCur)).forEach(function (i) { i.removeAttribute('src'); }); return; }
      Promise.all(wis.map(function (n) { return need('line', n, true).catch(function () {}); })).then(function () {
        if (MK !== st) return;
        var colours = [baseOf(spec(), 0), baseOf(spec(), 1)];
        var paint = function (node, sid) {
          var s = styleById(sid), imgs = imgsOf(node);
          wis.forEach(function (n, i) { if (!imgs[i]) return; try { imgs[i].src = U().svgUrl('withicons:' + sid + '/' + n, s && s.colorful ? '#24202C' : colours[i]); } catch (e) { /* not ready */ } });
        };
        paint(styleCur, mk().style === 'mix' ? 'line' : mk().style);
        if (!styleGrid || styleGrid.hidden) return;
        styleGrid.querySelectorAll('.sxpm-style:not(.is-mix)').forEach(function (t) { paint(t, t.dataset.style); });
        var mixArt = styleGrid.querySelector('.sxp-mixart');
        if (mixArt && !mixArt.firstChild) ['kawaii', 'clay', 'line', 'pixel'].forEach(function (sid, i) { try { var im = el('img'); im.alt = ''; im.src = U().svgUrl('withicons:' + sid + '/' + wis[i % wis.length], sid === 'line' ? ink() : '#24202C'); mixArt.appendChild(im); } catch (e) { /* skip */ } });
      });
    }

    /* Colours: how icons are coloured, colour sets, your colours, the background and its gradient. */
    function bgChanged() {
      var s0 = styleById(mk().style);
      if (mk().colorMode === 'original' && mk().items.some(function (it) { return kindOf(it) === 'wi'; }) && (mk().style === 'mix' || (s0 && s0.colorful))) refresh(); else changed();
    }
    /* Colours are baked into colourful icons, so those rebuild; plain icons redraw. */
    function recolour() {
      applyColourMode(spec());
      var st0 = styleById(mk().style);
      if (mk().items.some(function (it) { return kindOf(it) === 'wi'; }) && (mk().style === 'mix' || (st0 && st0.colorful))) refresh(); else changed();
      paintStyleArt();
    }
    function drawColours() {
      var b = colourBox;
      if (!b) return;
      b.innerHTML = '';
      var s = spec(), m = mk().colorMode;
      var modes = el('div', 'sxpm-modes sxp-modechips'); modes.setAttribute('role', 'group');
      COLOUR_MODES.forEach(function (x) {
        var t = el('button', null, x[1]); t.type = 'button'; t.dataset.cmode = x[0]; t.title = x[2]; t.setAttribute('aria-pressed', String(m === x[0]));
        t.addEventListener('click', function () { setMode(x[0]); });
        modes.appendChild(t);
      });
      help(LE.lab.field(b, 'How icons are coloured', modes, { hint: { one: 'All icons share one colour.', palette: 'Colours take turns across the icons.', random: 'Each icon picks one of these colours at random.', duotone: 'Every icon becomes a silhouette on the background colour.', original: 'Each style keeps its own colours. Line styles use the first colour.', brand: 'Your Brand kit colours.' }[m] }).el, 'pattern.colourmode');
      if (m !== 'original') {
        var pals = el('div', 'sxpm-pals'); pals.setAttribute('role', 'group');
        PALETTES.forEach(function (p) {
          var t = el('button', 'sxpm-pal sxp-palchip'); t.type = 'button'; t.setAttribute('aria-pressed', String(mk().palette === p[0]));
          var bars = el('span', 'sxpm-bars'); bars.setAttribute('aria-hidden', 'true');
          p[1].forEach(function (col) { bars.appendChild(el('i')).style.background = col; });
          t.appendChild(bars); t.appendChild(el('span', null, p[0]));
          t.addEventListener('click', function () {
            hist('palette');
            spec().colors = p[1].slice(); mk().palette = p[0]; st.touched = true;
            /* A set of several colours means to use them: leave One colour, Original or Brand kit for Palette. */
            if (p[1].length > 1 && (mk().colorMode === 'one' || mk().colorMode === 'original' || mk().colorMode === 'brand')) mk().colorMode = 'palette';
            drawColours(); recolour();
          });
          pals.appendChild(t);
        });
        help(LE.lab.field(b, 'Colour sets', pals).el, 'pattern.palettes');
        var multi = m === 'palette' || m === 'random' || m === 'brand';
        var sw = el('div', 'sx-lab-swatches sxpm-pal-own');
        s.colors.forEach(function (col, i) {
          if (!multi && i > 0) return;
          var t = el('button', 'sx-lab-swatch'); t.type = 'button'; t.style.background = col;
          t.setAttribute('aria-label', 'Icon colour ' + (i + 1) + ', ' + col + '. Change');
          t.addEventListener('click', function () { c.colorPop(t, { value: col, title: 'Icon colour ' + (i + 1), onChange: function (v) { if (typeof v !== 'string') return; hist('col' + i); spec().colors[i] = v; st.touched = true; mk().palette = ''; t.style.background = v; recolour(); } }); });
          sw.appendChild(t);
        });
        if (multi && s.colors.length < 8) { var ad = LE.lab.btn('Add', { icon: 'plus', size: 'sm', run: function () { hist('cols'); var l = spec().colors; l.push(l[l.length - 1] || '#17131F'); mk().palette = ''; drawColours(); recolour(); } }); ad.setAttribute('aria-label', 'Add a colour'); sw.appendChild(ad); }
        if (multi && s.colors.length > 1) { var rm = LE.lab.btn('Remove', { size: 'sm', run: function () { hist('cols'); spec().colors.pop(); mk().palette = ''; drawColours(); recolour(); } }); rm.setAttribute('aria-label', 'Remove the last colour'); sw.appendChild(rm); }
        LE.lab.field(b, m === 'duotone' ? 'Icon colour' : multi ? 'Your colours' : 'Icon colour', sw, { hint: 'Tap a colour to change it.' });
      }
      var bgs = el('div', 'sx-lab-swatches sxpm-bgs');
      BGS.forEach(function (col) {
        var t = el('button', 'sx-lab-swatch' + (col.charAt(0) === '#' ? '' : ' is-clear')); t.type = 'button';
        if (col.charAt(0) === '#') t.style.background = col;
        t.setAttribute('aria-label', col.charAt(0) === '#' ? 'Background ' + col : 'Transparent background');
        t.setAttribute('aria-pressed', String(String(s.bg).toLowerCase() === col.toLowerCase()));
        t.addEventListener('click', function () { hist('bg'); spec().bg = col; st.touched = true; if (col.charAt(0) !== '#') { delete spec().bg2; delete spec().bgAngle; } drawColours(); bgChanged(); });
        bgs.appendChild(t);
      });
      var own = LE.lab.btn('Custom', { size: 'sm', run: function () { c.colorPop(own, { value: spec().bg, title: 'Pattern background', onChange: function (v) { if (typeof v !== 'string') return; hist('bgc'); spec().bg = v; st.touched = true; bgChanged(); } }); } });
      own.setAttribute('aria-label', 'Pick any background colour');
      bgs.appendChild(own);
      help(LE.lab.field(b, 'Background', bgs).el, 'pattern.bg');
      b.appendChild(switchRow('Gradient background', 'Fades into a second colour (not part of a downloaded tile)', !!s.bg2, function (on) {
        hist('grad');
        if (on) { spec().bg2 = spec().bg2 || '#FFD9E0'; spec().bgAngle = spec().bgAngle || 135; if (spec().bg.charAt(0) !== '#') spec().bg = '#FFFFFF'; } else { delete spec().bg2; delete spec().bgAngle; }
        st.touched = true; drawColours(); changed();
      }, 'pattern.gradient'));
      if (s.bg2) {
        var g2 = el('button', 'sx-lab-swatch'); g2.type = 'button'; g2.style.background = s.bg2; g2.setAttribute('aria-label', 'Second background colour, ' + s.bg2 + '. Change');
        g2.addEventListener('click', function () { c.colorPop(g2, { value: spec().bg2, title: 'Second background colour', onChange: function (v) { if (typeof v !== 'string') return; hist('bg2'); spec().bg2 = v; g2.style.background = v; changed(); } }); });
        var gw = el('div', 'sx-lab-swatches'); gw.appendChild(g2);
        LE.lab.field(b, 'Second colour', gw);
        b.appendChild(slider('bgAngle', 'Gradient angle', { min: 0, max: 360, value: Math.round(s.bgAngle || 135), reset: 135, fmt: function (v) { return v + '°'; }, set: function (v) { spec().bgAngle = v; } }));
      }
    }
    function setMode(m) {
      hist('mode');
      mk().colorMode = m; st.touched = true;
      if (m === 'brand') {
        brandColours().then(function (cols) {
          if (cols.length) spec().colors = cols; else { spec().colors = ['#2A2154', '#7457F0', '#A894F6', '#E2B15A']; c.toast('Your Brand kit has no colours yet, so these are stand-ins. Add some in Brand kit.'); }
          applyColourMode(spec()); drawColours(); recolour();
        });
        return;
      }
      applyColourMode(spec());
      if (m === 'duotone' && String(spec().bg).toLowerCase() === String(spec().colors[0]).toLowerCase()) spec().bg = mix(spec().colors[0], '#ffffff', 0.9);
      drawColours(); recolour();
    }

    /* Shuffle: a new designed look; your icons and their style stay. */
    function shuffleLook() {
      var L = designedLook(spec());
      if (!L) return;
      hist('shuffle');
      var s = spec();
      s.layout = L.layout; s.size = L.size; s.spacing = L.spacing; s.rotation = L.rotation; s.jitter = L.jitter; s.flip = L.flip;
      s.colors = L.colors; s.bg = L.bg; delete s.bg2; delete s.bgAngle;
      if (L.palette) s.maker.palette = L.palette;
      s.seed = 1 + Math.floor(Math.random() * 99998);
      st.touched = true;
      applyColourMode(s);
      buildInsp(); refresh(); syncLib();
    }

    /* ====================== Footer: Download | Use as background, Add to design ====================== */
    var stat = el('span', 'sx-lab-status sxpm-status'); stat.setAttribute('role', 'status');
    var dl = LE.lab.btn('Download', { icon: 'download', run: function () { showMenu(menu.hidden); } });
    dl.setAttribute('aria-haspopup', 'menu'); dl.setAttribute('aria-expanded', 'false'); dl.classList.add('sxpm-dl');
    help(dl, 'pattern.export', true);
    var menu = el('div', 'sxpm-menu'); menu.setAttribute('role', 'menu'); menu.hidden = true;
    [['png', 'Picture (PNG)', 'A 1024 px tile that repeats'], ['svg', 'Vector (SVG)', 'Sharp at any size']].forEach(function (f) {
      var b = el('button', 'sxp-export'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.dataset.export = f[0];
      b.appendChild(el('b', null, f[1])); b.appendChild(el('small', null, f[2]));
      b.addEventListener('click', function () { showMenu(false); exportTile(f[0]); });
      menu.appendChild(b);
    });
    function showMenu(on) {
      menu.hidden = !on; dl.setAttribute('aria-expanded', String(on));
      if (on) setTimeout(function () { if (menu.firstChild) menu.firstChild.focus(); }, 0);
    }
    function outside(e) { if (!menu.hidden && !menu.contains(e.target) && !dl.contains(e.target)) showMenu(false); }
    document.addEventListener('pointerdown', outside, true);
    lab.footLeft.classList.add('sxpm-footl');
    lab.footLeft.appendChild(dl); lab.footLeft.appendChild(menu); lab.footLeft.appendChild(stat);
    var stT = 0;
    function status(t) { stat.textContent = t; clearTimeout(stT); stT = setTimeout(function () { stat.textContent = ''; }, 4000); }
    var acts = [];
    if (!asLayer) {
      var bgBtn = LE.lab.btn('Use as background', { icon: 'image', run: function () { useBg(); } });
      bgBtn.classList.add('sxp-apply'); bgBtn.dataset.act = 'bg'; help(bgBtn, 'background.maker.apply', true);
      lab.footRight.appendChild(bgBtn); acts.push(bgBtn);
      var addBtn = LE.lab.btn('Add to design', { icon: 'plus', kind: 'primary', run: function () { addToDesign(); } });
      addBtn.classList.add('sxpm-add'); addBtn.dataset.act = 'add'; help(addBtn, 'pattern.add', true);
      lab.footRight.appendChild(addBtn); acts.push(addBtn);
    } else {
      var shBtn = LE.lab.btn('Apply to shape', { icon: 'plus', kind: 'primary', run: function () { applyShape(); } });
      shBtn.classList.add('sxp-apply'); shBtn.dataset.act = 'shape'; help(shBtn, 'background.maker.applyShape', true);
      lab.footRight.appendChild(shBtn); acts.push(shBtn);
    }
    if (lab.primary) acts.push(lab.primary);
    lab.actions.querySelectorAll('.sx-lab-btn').forEach(function (b) { if (acts.indexOf(b) < 0) acts.push(b); });
    function syncActions() { var none = !mk().items.length; acts.forEach(function (b) { b.disabled = none; }); dl.disabled = none; }

    function download(name, blob) {
      var a = document.createElement('a'), url = URL.createObjectURL(blob);
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    }
    function exportTile(kind) {
      var sp = clean(spec());
      if (!sp) { c.toast('Pick a set or a few icons first.'); return; }
      LE.motifBoot.load(c.scene).then(function (M) { return M.ready(sp).then(function () { return M; }); }).then(function (M) {
        var base = String(st.nameIn && st.nameIn.value || sp.name || 'pattern').trim().replace(/[^\w -]+/g, '').replace(/\s+/g, '-').toLowerCase() || 'pattern';
        if (kind === 'svg') { download(base + '-tile.svg', new Blob([M.tileSvg(sp, {})], { type: 'image/svg+xml' })); status('Saved to Downloads as SVG. It repeats seamlessly.'); return; }
        return M.tileCanvas(sp, { size: 1024 }).then(function (pc) {
          if (!pc) { status('This arrangement has no tile.'); return; }
          pc.toBlob(function (bl) { if (bl) { download(base + '-tile.png', bl); status('Saved to Downloads as PNG. It repeats seamlessly.'); } }, 'image/png');
        });
      });
    }
    /* Each action waits for icons still arriving. */
    function ready(fn) {
      if (st.pending) { var w = st.pending; st.pending = null; w.then(fn, function () {}); return; }
      fn();
    }
    function finalSpec() {
      var s = clean(spec());
      if (!s) { c.toast('Pick a set or a few icons first.'); return null; }
      var nm = st.nameIn ? st.nameIn.value.trim() : '';
      if (nm) s.name = nm.replace(/[<>]/g, '').slice(0, 60);
      else if (!s.name) s.name = s.maker && s.maker.set ? (st.sets.filter(function (x) { return x.id === s.maker.set; })[0] || { name: 'My pattern' }).name + ' pattern' : 'My pattern';
      return s;
    }
    function done() { MK = null; c.closeModal(); if (c.S.panel === 'background') c.renderPanel(true); }
    function useBg() {
      ready(function () {
        var s = finalSpec(); if (!s) return;
        LEStudioPatterns.apply(c, s);
        c.toast('Pattern set as the background', { action: { label: 'Undo', fn: function () { c.scene.undo(); } } });
        LEStudioPatterns.remember(s); done();
      });
    }
    function addToDesign() {
      ready(function () {
        var s = finalSpec(); if (!s) return;
        LEStudioPatterns.addElement(c, s, s.name);
        done();
      });
    }
    function applyShape() {
      ready(function () {
        var s = finalSpec(); if (!s) return;
        var l = st.layer && c.L(st.layer);
        if (l) {
          var fill = { type: 'pattern', color: s.colors[0], pattern: s };
          if (st.glyph && l.shape === 'glyph') c.scene.update(st.layer, { fill: fill, params: Object.assign({}, l.params || {}, st.glyph) });
          else c.scene.update(st.layer, { fill: fill });
          c.toast('Pattern applied to the shape');
        }
        LEStudioPatterns.remember(s); done();
      });
    }

    /* ====================== Go ====================== */
    buildInsp();
    showLib(st.libTab);
    syncUndo();
    if (start) refresh();
    else {
      setBusy(true);
      Promise.all([loadIndex(), loadSets()]).then(function (r) {
        setBusy(false);
        if (MK !== st) return;
        var d = r[1];
        st.sets = d.sets;
        var s = specOfLook(d.gallery[0], d.sets);
        s.id = 'custom'; s.name = '';
        st.spec = s; st.first = clone(s.maker);
        refresh(); buildInsp(); syncLib();
      }, function () { setBusy(false); refresh(); });
    }
    var ro = window.ResizeObserver ? new ResizeObserver(function () { preview(); }) : null;
    if (ro) ro.observe(lab.canvas);
    c.S.onModalClose = function () {
      if (ro) ro.disconnect();
      ios.forEach(function (io) { io.disconnect(); });
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', onKey, true);
      if (MK === st) MK = null;
      /* A little later, so pictures still loading when the dialog closes do not fail. */
      setTimeout(function () { Object.keys(murls).forEach(function (k) { try { URL.revokeObjectURL(murls[k]); } catch (e) { /* gone */ } }); }, 3000);
    };
    st.undoDialog = undo; st.redoDialog = redo; st.lab = lab;
    return st;
  }

  var LEStudioPatterns = window.LEStudioPatterns || {};
  LE.patternMaker = {
    open: open, gallery: gallery, sets: loadSets, build: build, resolve: resolve, adopt: adopt, blank: blankSpec, specOfLook: specOfLook, paintLook: paintLook, current: function () { return MK; },
    shapes: SHAPE_MOTIFS.map(function (s) { return s[0]; }), layouts: Object.keys(LAYOUT_DOTS), colourModes: COLOUR_MODES.map(function (m) { return m[0]; }), itemOfRef: itemOfRef
  };
  /* The patterns module (le-studio-patterns.js) is waiting for this file. */
  if (typeof LE.patternMakerReady === 'function') LE.patternMakerReady();
})();

/* JustEdit studio: icon and emoji patterns. The Patterns tab of the Background panel (ready-made patterns, My
   patterns, the pattern maker, patterned shapes) and "Edit pattern" for a shape filled with one. The pattern is plain
   data (LE.Scene.motifOf, le-objects.js) drawn by le-motif.js; see docs/FORMAT-DESIGN.md "Motif patterns". */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var H = P._hooks = P._hooks || {};
  var CMDS = P._cmds = P._cmds || {};
  if (!LE || !LE.Scene || !LE.Scene.motifOf) return;
  function hook(n, f) { (H[n] = H[n] || []).push(f); }
  function U() { return P._u || {}; }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function root() { var r = document.documentElement.getAttribute('data-root') || ''; if (r && r.charAt(r.length - 1) !== '/') r += '/'; return r; }
  function clean(s) { return LE.Scene.motifOf(s); }
  var MY_KEY = 'le-my-patterns', MY_MAX = 60;
  var LAYOUT_NAMES = [['grid', 'Grid'], ['halfdrop', 'Half-drop'], ['brick', 'Brick'], ['diamond', 'Diamond'], ['poisson', 'Scatter'], ['scatter', 'Random'], ['slant', 'Diagonal rows'], ['wave', 'Wave rows'], ['concentric', 'Concentric'], ['honeycomb', 'Honeycomb'], ['diagonal', 'Diagonal'], ['radial', 'Radial'], ['spiral', 'Spiral']];
  var SHAPES = [
    ['ellipse', 'Circle', 1, 1, 0, 'Circle'], ['rounded-rectangle', 'Rounded square', 1, 1, 0, 'Square'], ['heart', 'Heart', 1, 1, 0, 'Heart'], ['star', 'Star', 1, 1, 0, 'Star'], ['blob', 'Blob', 1, 1, 0, 'Blob'],
    ['arch', 'Arch', 0.78, 1, 0, 'Arch'], ['hexagon', 'Hexagon', 1, 0.9, 0, 'Hexagon'], ['speech-round', 'Speech bubble', 1.25, 1, 0, 'Bubble'], ['glyph', 'Letter', 0.8, 1, 65, 'Letter'], ['glyph', 'Number', 0.8, 1, 49, 'Number']
  ];

  /* ---------- Data: ready-made patterns, My patterns, the engine ---------- */
  var presetJob = null;
  function presets() {
    if (!presetJob) {
      presetJob = fetch(root() + 'assets/data/motif-presets.json').then(function (r) { if (!r.ok) throw new Error('missing'); return r.json(); }).then(function (j) {
        return ((j && j.presets) || []).map(function (p) { var s = clean(p.spec); return s ? { id: String(p.id), name: String(p.name || s.name || ''), group: String(p.group || ''), spec: s } : null; }).filter(Boolean);
      });
      presetJob.catch(function () { presetJob = null; });
    }
    return presetJob;
  }
  function mine() {
    var list = [];
    try { list = JSON.parse(localStorage.getItem(MY_KEY) || '[]'); } catch (e) { list = []; }
    return (Array.isArray(list) ? list : []).map(function (x) { var s = x && clean(x.spec); return s ? { id: String(x.id || ''), name: String(x.name || s.name || 'My pattern').slice(0, 60), spec: s } : null; }).filter(Boolean).slice(0, MY_MAX);
  }
  function saveMine(list) {
    try { localStorage.setItem(MY_KEY, JSON.stringify(list.slice(0, MY_MAX))); return true; } catch (e) { return false; }
  }
  function addMine(c, spec, name) {
    var s = clean(spec);
    if (!s) return null;
    var nm = String(name || s.name || 'My pattern').replace(/[<>]/g, '').trim().slice(0, 60) || 'My pattern';
    s.name = nm;
    s.id = 'my-' + Date.now().toString(36);
    var list = mine();
    list.unshift({ id: s.id, name: nm, spec: s });
    if (!saveMine(list)) { c.toast('There is no room left to save patterns on this device.'); return null; }
    c.toast('Saved to My patterns');
    return s;
  }
  function engine(c) { return LE.motifBoot.load(c && c.scene); }
  function thumbSpec(s) { var t = clone(s); t.size = Math.min(0.42, Math.max(0.2, t.size * 3.6)); return t; }
  /* Draws a pattern into a tile's <i> as a picture; tiles further down wait until they scroll into view. */
  var thumbs = {};
  function paintThumb(c, node, spec, w, h) {
    var key = JSON.stringify([spec.layout, spec.size, spec.spacing, spec.rotation, spec.jitter, spec.seed, spec.colors, spec.bg, spec.cycle, spec.tint, spec.opacity, spec.motifs.map(function (m) { return m.svg.length + m.svg.slice(-40); }), w, h]);
    var art = node.querySelector('i') || node;
    if (thumbs[key]) { art.style.backgroundImage = 'url("' + thumbs[key] + '")'; return; }
    engine(c).then(function (M) {
      return M.preview(thumbSpec(spec), w, h, { dpr: Math.min(2, window.devicePixelRatio || 1) });
    }).then(function (cv) {
      if (!cv) return;
      try { thumbs[key] = cv.toDataURL('image/png'); cv.width = cv.height = 0; } catch (e) { return; }   /* iPhones count every canvas until it is collected */
      art.style.backgroundImage = 'url("' + thumbs[key] + '")';
    }).catch(function () {});
  }

  /* ---------- Applying ---------- */
  function setBg(c, spec, key) {
    var s = clean(spec);
    if (!s) return null;
    c.scene.setBackground({ type: 'color', color: s.bg, spec: s }, key ? { coalesce: key } : null);
    if (c.renderToolbar) c.renderToolbar();
    return s;
  }
  function setLayer(c, id, spec, key) {
    var s = clean(spec);
    var l = c.L(id);
    if (!s || !l) return null;
    c.scene.update(id, { fill: { type: 'pattern', color: s.colors[0], pattern: s } }, key ? { coalesce: key } : null);
    return s;
  }
  function currentSpec(c) {
    var bg = c.doc().background;
    if (bg && bg.spec && bg.spec.kind === 'motif') return clone(bg.spec);
    var l = c.one && c.one();
    if (l && l.fill && l.fill.type === 'pattern') return clone(l.fill.pattern);
    return LAST ? clone(LAST) : null;
  }
  var LAST = null;
  function remember(s) { if (s) LAST = clone(s); }
  /* A shape filled with the pattern, as an editable layer in the middle of the page. */
  function addShape(c, sh, spec, ch) {
    var s = clean(spec);
    if (!s) return null;
    var d = c.doc();
    var side = Math.min(d.width, d.height) * 0.46;
    var w = side * sh[2], h = side * sh[3];
    var shapeSize = Math.min(w, h);
    /* The same pattern as the page behind it would vanish: the shape gets it in reverse (motif colour as its ground). */
    var pbg = d.background && d.background.spec && d.background.spec.kind === 'motif' ? d.background.spec : null;
    if (pbg && pbg.bg === s.bg && JSON.stringify(pbg.colors) === JSON.stringify(s.colors)) {
      var ground = s.colors[0];
      s.colors = [s.bg && !/^rgba\(0,\s*0,\s*0,\s*0\)$/.test(s.bg) ? s.bg : '#FFFFFF'].concat(s.colors.slice(1));
      s.bg = ground;
    }
    var layer = {
      type: 'shape', shape: sh[0], name: sh[1] === 'Letter' || sh[1] === 'Number' ? 'Pattern ' + String.fromCodePoint(ch || sh[4]) : 'Pattern ' + sh[1].toLowerCase(),
      x: (d.width - w) / 2, y: (d.height - h) / 2, w: w, h: h, params: {}, fill: { type: 'pattern', color: s.colors[0], pattern: s }
    };
    /* The motif size is a share of the shape, so a pattern sized for a page stays legible inside a shape. */
    layer.fill.pattern.size = clamp(s.size * Math.min(d.width, d.height) / shapeSize, 0.04, 0.4);
    if (sh[0] === 'glyph') layer.params = { char: ch || sh[4], font: 0 };
    if (sh[0] === 'rounded-rectangle') layer.params = { radius: Math.round(side * 0.16) };
    if (sh[0] === 'star') layer.params = { points: 5, innerRatio: 0.45 };
    var id = c.scene.add(layer);
    c.scene.select([id]);
    remember(s);
    c.toast('Patterned ' + (sh[0] === 'glyph' ? (sh[1] === 'Number' ? 'number' : 'letter') : sh[1].toLowerCase()) + ' added', { action: { label: 'Edit pattern', fn: function () { openMaker(c, { layer: id }); } } });
    return id;
  }

  /* A pattern as an element: a rectangle filled with it, 60 % of the page's shorter side, in the middle. An ordinary
     shape layer (move, resize, turn, opacity, blend); "Edit pattern" on its toolbar. */
  function addElement(c, spec, name) {
    var s = clean(spec);
    if (!s) return null;
    var d = c.doc();
    var side = Math.round(Math.min(d.width, d.height) * 0.6);
    var layer = { type: 'shape', shape: 'rectangle', name: name ? 'Pattern · ' + String(name).slice(0, 40) : 'Pattern', x: Math.round((d.width - side) / 2), y: Math.round((d.height - side) / 2), w: side, h: side, params: {}, fill: { type: 'pattern', color: s.colors[0], pattern: s } };
    layer.fill.pattern.size = clamp(s.size * Math.min(d.width, d.height) / side, 0.04, 0.4);
    var id = c.scene.add(layer);
    c.scene.select([id]);
    remember(s);
    c.toast('Pattern added as an element: move, resize and turn it like any layer', { action: { label: 'Edit pattern', fn: function () { openMaker(c, { layer: id }); } } });
    return id;
  }
  /* A picture of a pattern (a data URL), for tiles elsewhere (Elements). */
  function thumbUrl(c, spec, w, h) {
    var s = clean(spec);
    if (!s) return Promise.resolve('');
    return engine(c).then(function (M) { return M.preview(thumbSpec(s), w, h, { dpr: Math.min(2, window.devicePixelRatio || 1) }); }).then(function (cv) { try { var u = cv ? cv.toDataURL('image/png') : ''; if (cv) cv.width = cv.height = 0; return u; } catch (e) { return ''; } }).catch(function () { return ''; });
  }
  /* What a tap on a pattern does here: the page background (as before) or a patterned element. */
  var TAP = 'bg';
  function tapSeg(c, host) {
    if (!LE.pk || !LE.pk.seg) return;
    var wrap = c.h('<div class="sxp-tap" data-le-help="background.patterns.presets" data-le-help-at="none"><span class="sxp-tap-l">A tap adds it</span></div>');
    host.appendChild(wrap);
    LE.pk.seg(wrap, [{ id: 'bg', label: 'As the background' }, { id: 'el', label: 'As an element' }], { value: TAP, label: 'What a tap does', onChange: function (v) { TAP = v; } });
  }
  function pick(c, spec, name) {
    if (TAP === 'el') return addElement(c, spec, name);
    remember(setBg(c, spec));
    return null;
  }

  /* ---------- The Patterns tab ---------- */
  var presetGroup = '';
  P._bgMotifs = function (c, host, bg, view) {
    var cur = bg && bg.spec && bg.spec.kind === 'motif' ? bg.spec : null;
    /* Maker entry */
    var hero = c.h('<div class="sx-card sxp-hero" data-le-help="background.patterns.maker"><div class="sxp-hero-art" aria-hidden="true"><i></i></div><div><strong>Pattern maker</strong><p>Build one from our icon sets in any of 34 styles, or pick your own. It repeats seamlessly.</p></div></div>');
    var mk = U().btn(c, cur ? 'Edit this pattern' : 'Create a pattern', 'sparkle', 'btn btn-gold btn-sm sxp-make', function () { openMaker(c, { spec: currentSpec(c) }); });
    hero.appendChild(mk);
    host.appendChild(hero);
    tapSeg(c, host);
    presets().then(function (list) { var p = list.filter(function (x) { return x.id === 'kids-doodle'; })[0] || list[0]; if (p) paintThumb(c, hero.querySelector('.sxp-hero-art'), p.spec, 64, 64); }, function () {});
    if (cur) currentCard(c, host, cur, view);
    gallerySection(c, host, cur);
    presetSection(c, host, cur);
    mySection(c, host, cur);
    shapeSection(c, host);
  };
  /* Ready-made patterns drawn from the real icon sets (le-pattern-maker.js, fetched when this tab opens). Tap one to use it. */
  function gallerySection(c, host, cur) {
    var s = c.ui.section('Made from our icons', '<span class="sx-count">24</span>');
    s.classList.add('sxp-gal-sec');
    s.setAttribute('data-le-help', 'pattern.gallery');
    var body = s.querySelector('.sx-sec-body');
    body.appendChild(c.h('<p class="sx-note is-muted">Real icons from our 34 styles. Tap one to use it, then change anything.</p>'));
    host.appendChild(s);
    makerLib().then(function (PM) {
      PM.gallery(c, body, { currentId: cur && cur.id, onPick: function (spec) { pick(c, spec, spec && spec.name); } });
    }, function () { body.appendChild(c.h('<p class="sx-note">Ready-made patterns did not load. Check your connection.</p>')); });
  }
  function currentCard(c, host, cur, view) {
    var card = c.h('<div class="sx-card sxp-cur"><div class="sxp-cur-top"><span class="sxp-cur-art" aria-hidden="true"><i></i></span><span class="sxp-cur-txt"><span class="sx-eyebrow">Current pattern</span><strong></strong><small></small></span></div></div>');
    function info(s) {
      card.querySelector('strong').textContent = s.name || 'Custom pattern';
      card.querySelector('small').textContent = (LAYOUT_NAMES.filter(function (x) { return x[0] === s.layout; })[0] || ['', 'Grid'])[1] + ' · ' + s.motifs.length + (s.motifs.length === 1 ? ' motif' : ' motifs');
      paintThumb(c, card.querySelector('.sxp-cur-art'), s, 72, 72);
    }
    info(cur);
    var live = clone(cur);
    function put(patch, key) { live = Object.assign(clean(c.doc().background.spec) || live, patch); setBg(c, live, key); }
    var sz = c.ui.slider({ label: 'Size', min: 2, max: 40, value: Math.round(cur.size * 100), reset: 8, fmt: function (v) { return v + '%'; }, onInput: function (v, key) { put({ size: v / 100 }, key); } });
    var sp = c.ui.slider({ label: 'Spacing', min: 0, max: 300, step: 5, value: Math.round(cur.spacing * 100), reset: 80, fmt: function (v) { return v + '%'; }, onInput: function (v, key) { put({ spacing: v / 100 }, key); } });
    var rt = c.ui.slider({ label: 'Rotation', min: -180, max: 180, value: Math.round(cur.rotation), reset: 0, fmt: function (v) { return v + '°'; }, onInput: function (v, key) { put({ rotation: v }, key); } });
    [sz, sp, rt].forEach(function (n, i) { n.setAttribute('data-le-help', ['background.patterns.size', 'background.patterns.spacing', 'background.patterns.rotation'][i]); card.appendChild(n); });
    var row = c.h('<div class="sxb-row2"></div>');
    row.appendChild(U().btn(c, 'Save to My patterns', 'plus', 'btn btn-ghost btn-sm', function () { addMine(c, c.doc().background.spec, cur.name); c.renderPanel(true); }));
    row.appendChild(U().btn(c, 'Remove pattern', 'trash', 'btn btn-ghost btn-sm', function () { var b = c.doc().background; c.scene.setBackground({ type: 'color', color: (b.spec && b.spec.bg) || '#ffffff' }); }));
    card.appendChild(row);
    host.appendChild(card);
    var t = 0;
    view.sync.push(function (b) {
      if (!b || !b.spec || b.spec.kind !== 'motif') return;
      sz.set(Math.round(b.spec.size * 100)); sp.set(Math.round(b.spec.spacing * 100)); rt.set(Math.round(b.spec.rotation));
      clearTimeout(t);
      t = setTimeout(function () { info(b.spec); }, 120);
    });
  }
  function tileFor(c, item, on, onPick, onDelete) {
    var t = c.h('<div class="sxp-tile-wrap"><button type="button" class="sx-pat sxp-tile" aria-pressed="' + !!on + '"><i></i><span></span></button></div>');
    var b = t.querySelector('button');
    b.querySelector('span').textContent = item.name;
    b.setAttribute('aria-label', item.name + ' pattern');
    b.setAttribute('data-id', item.id);
    b.setAttribute('data-lazy', item.id);
    b.onclick = function () { onPick(item); };
    if (onDelete) {
      var x = c.h('<button type="button" class="sxp-del" aria-label="Delete ' + c.esc(item.name) + ' from My patterns" title="Delete">' + c.ic('x') + '</button>');
      x.onclick = function (e) { e.stopPropagation(); onDelete(item); };
      t.appendChild(x);
    }
    t._item = item;
    return t;
  }
  function lazyThumbs(c, grid) {
    var tiles = [].slice.call(grid.querySelectorAll('.sxp-tile'));
    var paint = function (n) { var w = n.closest('.sxp-tile-wrap'); if (w && w._item) paintThumb(c, n, w._item.spec, 96, 72); };
    if (c.ui.lazy) c.ui.lazy(grid, paint); else tiles.forEach(paint);
  }
  function presetSection(c, host, cur) {
    var s = c.ui.section('Ready-made', '<span class="sx-count"></span>');
    s.setAttribute('data-le-help', 'background.patterns.presets');
    var body = s.querySelector('.sx-sec-body');
    var chips = c.h('<div class="sx-chips is-scroll sxp-groups" role="toolbar" aria-label="Pattern themes"></div>');
    var grid = c.h('<div class="sx-pat-grid sxp-grid"><span class="skel skel-cards"></span></div>');
    body.appendChild(chips);
    body.appendChild(grid);
    host.appendChild(s);
    presets().then(function (list) {
      s.querySelector('.sx-count').textContent = String(list.length);
      var groups = [];
      list.forEach(function (p) { if (p.group && groups.indexOf(p.group) < 0) groups.push(p.group); });
      [''].concat(groups).forEach(function (g) {
        var ch = c.h('<button type="button" class="sx-chip" aria-pressed="' + (g === presetGroup) + '">' + c.esc(g || 'All') + '</button>');
        ch.onclick = function () { presetGroup = g; chips.querySelectorAll('.sx-chip').forEach(function (x) { x.setAttribute('aria-pressed', String(x === ch)); }); draw(); };
        chips.appendChild(ch);
      });
      function draw() {
        grid.innerHTML = '';
        list.forEach(function (p) {
          if (presetGroup && p.group !== presetGroup) return;
          grid.appendChild(tileFor(c, p, cur && cur.id === p.id, function (it) { pick(c, it.spec, it.name); }));
        });
        lazyThumbs(c, grid);
      }
      draw();
    }, function () { grid.innerHTML = '<p class="sx-note">Ready-made patterns did not load.</p>'; });
  }
  function mySection(c, host, cur) {
    var list = mine();
    var s = c.ui.section('My patterns', list.length ? '<span class="sx-count">' + list.length + '</span>' : '');
    s.classList.add('sxp-mine');
    s.setAttribute('data-le-help', 'background.patterns.mine');
    var body = s.querySelector('.sx-sec-body');
    if (!list.length) body.appendChild(c.h('<p class="sx-note is-muted">Patterns you save from the maker live here, on this device.</p>'));
    else {
      var grid = c.h('<div class="sx-pat-grid sxp-grid"></div>');
      list.forEach(function (p) {
        grid.appendChild(tileFor(c, p, cur && cur.id === p.id, function (it) { pick(c, it.spec, it.name); }, function (it) {
          saveMine(mine().filter(function (x) { return x.id !== it.id; }));
          c.toast('Deleted “' + it.name + '”', { action: { label: 'Undo', fn: function () { var l2 = mine(); l2.unshift(it); saveMine(l2); c.renderPanel(true); } } });
          c.renderPanel(true);
        }));
      });
      body.appendChild(grid);
      lazyThumbs(c, grid);
    }
    host.appendChild(s);
  }
  function shapeSection(c, host) {
    var s = c.ui.section('Patterned shapes');
    s.classList.add('sxp-shapes-sec');
    s.setAttribute('data-le-help', 'background.patterns.shapes');
    var body = s.querySelector('.sx-sec-body');
    body.appendChild(c.h('<p class="sx-note is-muted">Adds a shape filled with the current pattern. Its pattern stays editable.</p>'));
    var grid = c.h('<div class="sxp-shapes"></div>');
    var list = (LE.assets && LE.assets.shapes) ? LE.assets.shapes() : [];
    SHAPES.forEach(function (sh) {
      var art = '';
      if (sh[0] === 'glyph') art = '<b class="sxp-glyph">' + (sh[1] === 'Number' ? '1' : 'A') + '</b>';
      else {
        var sp = list.filter(function (x) { return x.id === sh[0]; })[0];
        var d = '';
        try { d = sp ? sp.path(40 * sh[2], 40 * sh[3], sh[0] === 'rounded-rectangle' ? { radius: 9 } : sh[0] === 'star' ? { points: 5, innerRatio: 0.45 } : {}) : ''; } catch (e) { d = ''; }
        art = '<svg viewBox="0 0 ' + (40 * sh[2]) + ' ' + (40 * sh[3]) + '" aria-hidden="true"><path d="' + c.esc(d) + '" fill="currentColor"/></svg>';
      }
      var b = c.h('<button type="button" class="sxp-shape" data-shape="' + sh[0] + '">' + art + '<span>' + c.esc(sh[5] || sh[1]) + '</span></button>');
      b.setAttribute('aria-label', 'Add a patterned ' + sh[1].toLowerCase());
      b.setAttribute('data-le-help', 'background.patterns.shape.' + (sh[0] === 'glyph' ? sh[1].toLowerCase() : sh[0]));
      b.onclick = function () {
        var spec = currentSpec(c);
        if (spec) { addShape(c, sh, spec); return; }
        presets().then(function (pl) { var p = pl.filter(function (x) { return x.id === 'heart-confetti'; })[0] || pl[0]; if (p) addShape(c, sh, p.spec); });
      };
      grid.appendChild(b);
    });
    body.appendChild(grid);
    /* Any letter or number */
    var row = c.h('<div class="sxp-letter"><label><span>Letter or number</span><input type="text" maxlength="2" value="A" autocomplete="off" spellcheck="false" aria-label="Letter or number to add"></label></div>');
    var input = row.querySelector('input');
    var add = U().btn(c, 'Add', 'plus', 'btn btn-ghost btn-sm', function () {
      var ch = Array.from(input.value.trim())[0];
      if (!ch || /\s/.test(ch)) { c.toast('Type a letter or number first.'); return; }
      var cp = ch.codePointAt(0);
      var spec = currentSpec(c);
      var go = function (sp) { addShape(c, ['glyph', /\d/.test(ch) ? 'Number' : 'Letter', 0.8, 1, cp], sp, cp); };
      if (spec) go(spec); else presets().then(function (pl) { if (pl[0]) go(pl[0].spec); });
    });
    add.setAttribute('data-le-help', 'background.patterns.shape.letter');
    row.appendChild(add);
    body.appendChild(row);
    host.appendChild(s);
  }

  /* ---------- The pattern maker ----------
     The maker (steps: Motifs, Style, Layout, Colours) and the gallery of ready-made patterns live in le-pattern-maker.js, which
     loads the first time either is shown. Nothing of it is in the first load. */
  var MK = null, makerJob = null;
  function makerLib() {
    if (LE.patternMaker) return Promise.resolve(LE.patternMaker);
    if (!makerJob) {
      var M = LE.modules;
      makerJob = (M && M.need ? M.need('patternmaker') : LE.lazy(root() + 'assets/js/le-pattern-maker.js')).then(function () { return LE.patternMaker; });
      makerJob.catch(function () { makerJob = null; });
    }
    return makerJob;
  }
  function openMaker(c, o) {
    return makerLib().then(function (PM) { return Promise.resolve(PM.open(c, o || {})).then(function (st) { MK = st; return st; }); }, function () { c.toast('The pattern maker did not download. Check your connection and try again.'); return null; });
  }

  /* ---------- A shape filled with a pattern: "Edit pattern" on its toolbar ---------- */
  hook('toolbar-add', function (c, kind, l) {
    if (kind !== 'shape' || !l || !((l.fill && l.fill.type === 'pattern') || l.shape === 'glyph')) return '';
    return '<button type="button" class="sx-tb has-text sxp-tb" data-cmd="patternEdit" data-pri="1" aria-label="Edit pattern" title="Edit the pattern inside this shape">' + c.ic('sparkle') + '<span>Edit pattern</span></button>';
  });
  CMDS.patternEdit = function (c) { var l = c.one(); if (l && l.type === 'shape') openMaker(c, { layer: l.id, spec: currentSpec(c) }); };
  CMDS.patternMaker = function (c) { openMaker(c, { spec: currentSpec(c) }); };

  /* Elements: a "Patterns" category (the Elements panel lists LE.elementsCategories); it opens Background → Patterns. */
  LE.elementsCategories = LE.elementsCategories || [];
  if (!LE.elementsCategories.some(function (x) { return x && x.id === 'patterns'; })) {
    LE.elementsCategories.push({ id: 'patterns', title: 'Patterns', icon: 'sparkle', open: function (c) { c = c || window.LEStudio; if (c && c.openPanel) c.openPanel('background', { tab: 'patterns', back: 'elements' }); } });
  }

  window.LEStudioPatterns = {
    presets: presets, mine: mine, addMine: function (c, s, n) { return addMine(c || window.LEStudio, s, n); },
    open: function (c, o) { return openMaker(c || window.LEStudio, o); },
    maker: function () { return LE.patternMaker && LE.patternMaker.current() || MK; },
    remember: remember,
    apply: function (c, s) { return setBg(c || window.LEStudio, s); },
    addElement: function (c, s, name) { return addElement(c || window.LEStudio, s, name); },
    thumbUrl: function (s, w, h, c) { return thumbUrl(c || window.LEStudio, s, w || 160, h || 160); },   /* a data URL (Elements tiles) */
    tap: function (v) { if (v === 'bg' || v === 'el') TAP = v; return TAP; },
    fillLayer: function (c, id, s) { return setLayer(c || window.LEStudio, id, s); },
    /* A small picture of a pattern into node (its <i>, or itself); the shape Fill control's presets use it. */
    thumb: function (c, node, spec, w, h) { paintThumb(c || window.LEStudio, node, spec, w, h); },
    gallery: function (c, host, o) { return makerLib().then(function (PM) { return PM.gallery(c || window.LEStudio, host, o || {}); }); },
    addShape: function (c, shapeId, s, ch) { var sh = SHAPES.filter(function (x) { return x[0] === shapeId; })[0] || SHAPES[0]; return addShape(c || window.LEStudio, ch ? ['glyph', /\d/.test(String.fromCodePoint(ch)) ? 'Number' : 'Letter', 0.8, 1, ch] : sh, s, ch); },
    shapes: function () { return SHAPES.map(function (s) { return s[0] === 'glyph' ? s[1].toLowerCase() : s[0]; }); }
  };
})();

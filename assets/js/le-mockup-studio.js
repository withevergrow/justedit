/* JustEdit Mockup studio (docs/MOCKUPS.md): pick a scene photo, put a design on its screen, poster or card, download.
   Built on the shared studio-dialog shell (LE.lab, le-studio-lab.js and studio-lab.css; docs/STUDIO-LAB.md): scenes in
   the library on the left, the picture on the stage, settings on the right, actions in the head and the footer.

   - The page /mockup-generator/studio/ mounts itself on #mu and draws the same three panes with its own top bar.
   - The Design Studio (le-studio-mockuplab.js) opens LE.lab and passes it in, so the panes live in its big dialog.

   LEMockupStudio.mount(host, { lab, onAdd(blob, meta), getPage() -> Promise<canvas>, getSelection() -> Promise<canvas>,
                                selectionNote, start: 'page' | 'selection', scene })
     -> { ready, state(), setScene(id), setDesign(index, image, name), setLook({...}), useSource(src), sample(), shuffle(),
          undo(), redo(), render(scale) -> canvas, blob(scale, fmt), download(btn), copy(btn), add(btn),
          collection() -> Promise<{ name, count, failed, blob }>, destroy() }

   The look (st.look) is one flat record: the scene's light (mode 'base' | 'auto' | 'colour', color, strength), the
   light on the design (glare, glow, shade, light), the grade (LE.mockup.GRADE), the effects (grain and LE.mockup.FX)
   and the mood last pressed. Settings, in order: Your design (key), Placement, Scene lighting, Mood (with the grade),
   Light on your design, Effects (closed), Shape, More settings (closed); each with its Reset.

   Needs LE.mockup (le-mockup.js) and LE.lab. Storage: localStorage "le-mockup-studio" (the last scene and settings, never
   a picture). Network: the scene files only, same origin. */
(function (global) {
  'use strict';
  var doc = global.document, M = global.LE && global.LE.mockup;
  if (!M) return;
  var KEY = 'le-mockup-studio', seq = 0;
  var DEVICES = [['all', 'All'], ['laptop', 'Laptops'], ['smartphone', 'Phones'], ['tablet', 'Tablets'], ['monitor', 'Monitors'], ['poster', 'Posters'], ['business card', 'Cards'], ['paper', 'Paper']];
  var DEVICE_WORD = { laptop: 'Laptop', smartphone: 'Phone', tablet: 'Tablet', monitor: 'Monitor', poster: 'Poster', 'business card': 'Card', paper: 'Paper' };
  /* every slider of the look: [key, label, what it does, least, most], grouped by the section it sits in */
  var SLIDERS = {
    design: [
      ['glare', 'Reflection', 'A soft shine across the glass', 0, 1],
      ['glow', 'Screen glow', 'Light from the screen spills onto what is around it', 0, 1],
      ['shade', 'Scene light', 'Your design takes the light and colour of the scene around it', 0, 1],
      ['light', 'Brightness', 'Make your design brighter or dimmer', -1, 1]
    ],
    grade: [
      ['exposure', 'Exposure', 'Make the whole picture brighter or darker', -1, 1],
      ['contrast', 'Contrast', 'Push light and dark further apart', -1, 1],
      ['saturation', 'Saturation', 'Stronger or weaker colours, down to black and white', -1, 1],
      ['temperature', 'Warmth', 'Warmer towards orange, cooler towards blue', -1, 1],
      ['tint', 'Tint', 'Towards pink or towards green', -1, 1],
      ['highlights', 'Highlights', 'Lift or tame the bright parts', -1, 1],
      ['shadows', 'Shadows', 'Lift or deepen the dark parts', -1, 1]
    ],
    fx: [
      ['grain', 'Film grain', 'A fine grain over the whole picture', 0, 1],
      ['vignette', 'Vignette', 'Darker corners that draw the eye to the middle', 0, 1],
      ['fringe', 'Colour fringe', 'Colours pull apart towards the edges, as through an old lens', 0, 1],
      ['pixels', 'Pixelate', 'Big square pixels', 0, 1],
      ['dots', 'Halftone dots', 'A printed dot pattern', 0, 1],
      ['dither', 'Dither', 'Few colours and a fine checker pattern, as on an old screen', 0, 1],
      ['glitch', 'Glitch', 'Bands knocked sideways with split colours', 0, 1]
    ]
  };
  /* one-press looks: each sets the grade, the grain and the vignette (what a mood leaves out goes back to zero) */
  var MOODS = [
    ['natural', 'Natural', {}],
    ['bright', 'Bright', { exposure: 0.18, contrast: 0.06, shadows: 0.35, saturation: 0.06 }],
    ['moody', 'Moody', { exposure: -0.22, contrast: 0.28, saturation: -0.15, shadows: -0.25, vignette: 0.5 }],
    ['warm', 'Warm', { temperature: 0.5, tint: 0.05, saturation: 0.08, highlights: -0.1 }],
    ['cool', 'Cool', { temperature: -0.5, contrast: 0.08 }],
    ['film', 'Film', { contrast: -0.12, saturation: -0.2, shadows: 0.4, highlights: -0.3, temperature: 0.18, grain: 0.3, vignette: 0.3 }],
    ['mono', 'Black and white', { saturation: -1, contrast: 0.22, grain: 0.15 }]
  ];
  var MOOD_KEYS = M.GRADE.concat(['grain', 'vignette']);
  var PER_KIND = ['glare', 'glow', 'shade', 'light'];   /* start from what suits a screen or a print until moved */
  var LIGHTS = [['#ff5a36', 'Ember'], ['#ffb020', 'Amber'], ['#3ddc84', 'Green'], ['#12d6df', 'Aqua'], ['#3b82ff', 'Blue'], ['#8b5cf6', 'Violet'], ['#ff2d95', 'Pink'], ['#ffffff', 'White']];
  /* shapes: short labels for the segmented control, the long name as its hint */
  var SHORT = { original: 'Original', '1:1': 'Square' };
  var SHAPES = M.ASPECTS.map(function (a) { return [a.id, SHORT[a.id] || a.id, a.id === 'original' ? 'The whole scene' : a.name]; });
  function svg(inner) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>'; }
  var ICON = {
    page: svg('<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M9 8h6M9 12h6M9 16h3.5"/>'),
    selection: svg('<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><rect x="8.5" y="8.5" width="7" height="7" rx="1.5"/>'),
    picture: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="m5 18 5-4.5 3.5 3 2.5-2 3.5 3.5"/>'),
    sample: svg('<path d="M12 3.5 13.8 9l5.7 1.8-5.7 1.8L12 18l-1.8-5.4-5.7-1.8L10.2 9z"/>'),
    turn: svg('<path d="M19 12a7 7 0 1 1-2.5-5.4M19 4v4h-4"/>'),
    open: svg('<path d="M14 5h5v5M19 5l-8 8M11 6H7a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-4"/>'),
    theme: svg('<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>'),
    zoomin: svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4M11 8v6M8 11h6"/>'),
    fit: svg('<path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4"/>'),
    paste: svg('<rect x="6" y="4.5" width="12" height="16" rx="2"/><path d="M9.5 4.5V3.8a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v.7M9.5 11h5M9.5 15h3"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>')
  };

  function load() { try { var v = JSON.parse(localStorage.getItem(KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
  function save(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }
  function num(v, lo, hi, def) { if (v == null || v === '') return def; v = +v; return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : def; }
  /* The look, from what was saved (only a look saved by this version: older ones meant something else by the same
     words). The four design sliders stay null until a person moves them, so each kind of surface keeps its own start. */
  function readLook(sv) {
    var L = { v: 2, glare: null, glow: null, shade: null, light: null, grain: 0, mode: 'base', color: '#6f86ff', strength: 0.8, mood: 'natural' };
    M.GRADE.concat(M.FX).forEach(function (k) { L[k] = 0; });
    if (!sv || typeof sv !== 'object' || sv.v !== 2) return L;
    ['glare', 'glow', 'shade'].forEach(function (k) { L[k] = num(sv[k], 0, 1, null); });
    L.light = num(sv.light, -1, 1, null);
    L.grain = num(sv.grain, 0, 1, 0); L.strength = num(sv.strength, 0, 1, 0.8);
    M.GRADE.forEach(function (k) { L[k] = num(sv[k], -1, 1, 0); });
    M.FX.forEach(function (k) { L[k] = num(sv[k], 0, 1, 0); });
    if (/^(base|auto|colour)$/.test(sv.mode)) L.mode = sv.mode;
    if (/^#[0-9a-f]{6}$/i.test(sv.color)) L.color = sv.color.toLowerCase();
    L.mood = MOODS.some(function (m) { return m[0] === sv.mood; }) ? sv.mood : '';
    return L;
  }
  function root() { return doc.documentElement.getAttribute('data-root') || ''; }
  function sizeOf(im) { return { w: im.naturalWidth || im.width || 1, h: im.naturalHeight || im.height || 1 }; }
  function aspectOf(im) { var s = sizeOf(im); return s.w / s.h; }
  function ratio(a, b) { return a > b ? a / b : b / a; }

  function mount(host, opts) {
    opts = opts || {};
    var LAB = global.LE && global.LE.lab;
    var lab = opts.lab || null, embed = !!(opts.embed || lab), saved = load();
    if (!LAB || (!host && !lab)) return null;
    var el = LAB.el, uid = 'mu' + (++seq);
    var ui = lab ? fromLab(lab) : buildPage(host);
    var scope = ui.scope, stateEl = ui.stateEl;
    stateEl.setAttribute('data-state', 'loading');
    function $(n) { return scope.querySelector('[data-mu="' + n + '"]'); }

    var st = {
      manifest: null, scene: null, loaded: null, sel: 0, which: 'all', designs: [], q: '', device: 'all', zoom: 1, recent: [],
      aspect: M.ASPECTS.some(function (a) { return a.id === saved.aspect; }) ? saved.aspect : 'original',
      fmt: /^(png|jpg|webp)$/.test(saved.fmt) ? saved.fmt : 'png', scale: saved.scale === 2 ? 2 : 1,
      look: readLook(saved.look), auto: null, autoFor: null,
      cache: {}, start: 'sample'
    };
    var dead = false, raf = 0, timer = 0, cost = 0, lastDraw = 0, quickUntil = 0, settleT = 0, token = 0, cleanups = [], busyT = 0;
    function on(t, ev, fn, o) { if (!t) return; t.addEventListener(ev, fn, o); cleanups.push(function () { t.removeEventListener(ev, fn, o); }); }
    function say(t) { var n = $('say'); if (n) n.textContent = t; }
    function persist() { save({ scene: st.scene && st.scene.id, aspect: st.aspect, fmt: st.fmt, scale: st.scale, look: st.look }); }
    function morph(btn, text) {
      if (!btn) return;
      var s = btn.querySelector('span') || btn, was = s.getAttribute('data-was') || s.textContent;
      s.setAttribute('data-was', was); s.textContent = text;
      clearTimeout(btn._t); btn._t = setTimeout(function () { s.textContent = was; }, 1500);
    }
    function mbtn(label, icon, o) {
      o = o || {};
      var labIcons = /^(search|shuffle|undo|redo|download|plus|copy|reset|library|image)$/;
      var b = LAB.btn(label, { icon: labIcons.test(icon) ? icon : null, kind: o.kind, size: o.size, run: o.run });
      if (ICON[icon] && !labIcons.test(icon)) b.insertAdjacentHTML('afterbegin', ICON[icon]);
      if (o.mu) b.setAttribute('data-mu', o.mu);
      if (o.title) b.title = o.title;
      return b;
    }

    /* ---------- the shell: the Design Studio's dialog, or the page's own frame ---------- */
    function fromLab(L) {
      L.root.classList.add('mu', 'is-embed', 'sxml-host');
      return { scope: L.card, stateEl: L.root, root: L.root, lib: L.lib, stage: L.stage, canvas: L.canvas, stagebar: L.stagebar, insp: L.insp,
        footLeft: L.footLeft, footRight: L.footRight, headActs: L.actions, setSub: L.setSub, tab: L.tab, openLib: L.openLib };
    }
    function buildPage(h) {
      h.classList.add('mu', 'mu-page');
      h.innerHTML = '';
      var top = el('header', 'mu-top');
      top.innerHTML = '<a class="mu-brand" href="' + root() + '" aria-label="JustEdit home"><img src="' + root() + 'assets/icons/icon.svg" alt="" width="28" height="28"></a>' +
        '<nav class="mu-crumb" aria-label="You are here"><a href="' + root() + 'mockup-generator/">Mockup generator</a><span aria-hidden="true">/</span><strong>Mockup studio</strong></nav>' +
        '<p class="mu-scene-name" data-mu="scene-name" aria-live="polite"></p><span class="mu-grow"></span>';
      var acts = el('div', 'mu-acts'); top.appendChild(acts);
      var r = el('div', 'sx-lab'), tabs = el('div', 'sx-lab-tabs'); tabs.setAttribute('role', 'tablist');
      var lib = el('aside', 'sx-lab-lib'); lib.setAttribute('aria-label', 'Library');
      var stage = el('section', 'sx-lab-stage'); stage.setAttribute('aria-label', 'Preview');
      var canvas = el('div', 'sx-lab-stage-canvas'), bar = el('div', 'sx-lab-stagebar');
      var insp = el('aside', 'sx-lab-insp'); insp.setAttribute('aria-label', 'Settings');
      stage.appendChild(canvas); stage.appendChild(bar);
      r.appendChild(lib); r.appendChild(stage); r.appendChild(tabs); r.appendChild(insp);
      function tab(name) {
        r.dataset.tab = name;
        Array.prototype.forEach.call(tabs.children, function (b) { b.setAttribute('aria-selected', String(b.dataset.tab === name)); });
      }
      [['library', 'Library'], ['settings', 'Settings']].forEach(function (t) {
        var b = el('button', null, t[1]); b.type = 'button'; b.dataset.tab = t[0]; b.setAttribute('role', 'tab');
        b.addEventListener('click', function () { tab(t[0]); });
        tabs.appendChild(b);
      });
      tab('library');
      var foot = el('footer', 'mu-foot'), fl = el('div', 'sx-lab-foot-left'), fr = el('div', 'sx-lab-foot-right');
      foot.appendChild(fl); foot.appendChild(fr);
      h.appendChild(top); h.appendChild(r); h.appendChild(foot);
      return { scope: h, stateEl: h, root: r, lib: lib, stage: stage, canvas: canvas, stagebar: bar, insp: insp, footLeft: fl, footRight: fr, headActs: acts,
        setSub: function (t) { var n = h.querySelector('[data-mu="scene-name"]'); if (n) n.textContent = t || ''; }, tab: tab,
        openLib: function (v) { r.classList.toggle('lib-open', v !== false); } };
    }

    /* ---------- library: search, device chips, scene groups as picture tiles ---------- */
    var libTop = el('div', 'sx-lab-pane-top');
    var search = el('div', 'sx-lab-search'); search.innerHTML = LAB.icon('search');
    var q = el('input'); q.type = 'search'; q.placeholder = 'Search scenes'; q.autocomplete = 'off'; q.setAttribute('aria-label', 'Search scenes'); q.setAttribute('data-mu', 'q');
    search.appendChild(q); libTop.appendChild(search);
    var chips = el('div', 'sx-lab-chips'); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Show'); chips.setAttribute('data-mu', 'devices');
    DEVICES.forEach(function (d) {
      var b = el('button', 'sx-lab-chip', d[1]); b.type = 'button'; b.setAttribute('data-v', d[0]); b.setAttribute('aria-pressed', String(d[0] === st.device));
      chips.appendChild(b);
    });
    libTop.appendChild(chips);
    var libList = el('div', 'mu-lib'); libList.setAttribute('data-mu', 'lib');
    ui.lib.appendChild(libTop); ui.lib.appendChild(libList);

    /* ---------- stage: the picture, the hot spots over each surface, the floating bar ---------- */
    var view = ui.canvas; view.setAttribute('data-mu', 'view');
    var wrap = el('div', 'mu-wrap'); wrap.setAttribute('data-mu', 'wrap');
    var cv = el('canvas', 'mu-canvas'); cv.setAttribute('data-mu', 'canvas'); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Mockup preview');
    var hotLayer = el('div', 'mu-hot'); hotLayer.setAttribute('data-mu', 'hot');
    wrap.appendChild(cv); wrap.appendChild(hotLayer); view.appendChild(wrap);
    var drop = el('div', 'mu-drop'); drop.hidden = true; drop.setAttribute('data-mu', 'drop'); drop.appendChild(el('p', null, 'Drop your picture to put it on the scene'));
    ui.stage.appendChild(drop);
    var file = el('input'); file.type = 'file'; file.accept = 'image/*,.heic,.heif'; file.multiple = true; file.hidden = true; file.setAttribute('data-mu', 'file');
    ui.root.appendChild(file);
    var bar = ui.stagebar;
    bar.appendChild(mbtn('Scenes', 'library', { kind: 'ghost', mu: 'libbtn', run: function () { ui.openLib(!ui.root.classList.contains('lib-open')); } }));
    bar.lastChild.classList.add('mu-libbtn');
    bar.appendChild(mbtn('Shuffle scene', 'shuffle', { kind: 'ghost', mu: 'shuffle', title: 'Another scene that suits your design', run: function () { shuffle(); } }));
    var sep = el('span', 'sx-lab-sep'); bar.appendChild(sep);
    bar.appendChild(mbtn('Undo', 'undo', { kind: 'ghost', mu: 'undo', title: 'Undo (Ctrl+Z)', run: function () { undo(); } }));
    bar.appendChild(mbtn('Redo', 'redo', { kind: 'ghost', mu: 'redo', title: 'Redo (Ctrl+Shift+Z)', run: function () { redo(); } }));
    bar.appendChild(el('span', 'sx-lab-sep'));
    bar.appendChild(mbtn('Zoom in', 'zoomin', { kind: 'ghost', mu: 'zoom-stage', run: function () { zoomStage(st.zoom === 1 ? 2 : 1); } }));

    /* ---------- settings ---------- */
    var getPage = opts.getPage || opts.getDesign || null, getSel = opts.getSelection || null;
    var SRC = [];
    if (getPage) SRC.push(['page', 'This page', 'The whole page']);
    if (getPage || getSel) SRC.push(['selection', 'Selection', getSel ? (opts.selectionNote || 'What you selected') : 'Nothing selected', !getSel]);
    SRC.push(['picture', 'A picture', 'Choose or paste']);
    SRC.push(['sample', 'Sample', 'Ready-made']);

    var insp = ui.insp, fields = {};
    function idOf(n) { return uid + '-' + n; }
    function range(name, min, max, step, bi) {
      var i = el('input', 'native mu-range'); i.type = 'range'; i.min = min; i.max = max; i.step = step; i.id = idOf(name); i.setAttribute('data-mu', name);
      return i;
    }
    function rangeField(parent, name, label, min, max, step, o) {
      o = o || {};
      var i = range(name, min, max, step);
      var f = LAB.field(parent, label, i, { value: '0', hint: o.hint });
      if (o.bi) f.el.classList.add('mu-bi');
      if (o.title) f.el.title = o.title;
      fields[name] = f;
      return i;
    }

    /* Your design (the key section): where the design comes from, and which surface it goes on */
    var keyB = LAB.section(insp, 'Your design', { key: true, reset: function () { useSource(st.start, 'all'); say('Back to how it started.'); } });
    var whichBox = el('div', 'sx-lab-field'); whichBox.setAttribute('data-mu', 'surfaces'); whichBox.hidden = true; keyB.appendChild(whichBox);
    var srcBox = el('div', 'mu-src'); srcBox.setAttribute('role', 'group'); srcBox.setAttribute('aria-label', 'Where your design comes from'); srcBox.setAttribute('data-mu', 'src');
    SRC.forEach(function (s) {
      var b = el('button', 'mu-src-opt'); b.type = 'button'; b.setAttribute('data-v', s[0]); b.setAttribute('aria-pressed', 'false'); b.setAttribute('data-mu', s[0] === 'sample' ? 'sample' : 'src-' + s[0]);
      b.innerHTML = ICON[s[0]];
      b.appendChild(el('strong', null, s[1])); b.appendChild(el('small', null, s[2]));
      if (s[3]) { b.disabled = true; b.setAttribute('aria-disabled', 'true'); }
      srcBox.appendChild(b);
    });
    keyB.appendChild(srcBox);
    var cur = el('div', 'mu-cur'); cur.setAttribute('data-mu', 'current');
    var curPic = el('canvas', 'mu-cur-pic'); curPic.width = 128; curPic.height = 96;
    var curTxt = el('div', 'mu-cur-txt'), curName = el('strong', null, ''), curMeta = el('small', null, '');
    curTxt.appendChild(curName); curTxt.appendChild(curMeta); cur.appendChild(curPic); cur.appendChild(curTxt);
    keyB.appendChild(cur);
    var pickRow = el('div', 'mu-row');
    pickRow.appendChild(mbtn('Choose a picture', 'picture', { size: 'sm', mu: 'choose', run: function () { pick(target()); } }));
    pickRow.appendChild(mbtn('Paste', 'paste', { size: 'sm', mu: 'paste', run: function () { pasteButton(); } }));
    keyB.appendChild(pickRow);
    keyB.appendChild(el('p', 'sx-lab-hint', 'You can also drop or paste a picture anywhere here. Drag it on the scene to move it.'));

    /* Placement: how the design sits on the surface */
    var placeB = LAB.section(insp, 'Placement', { reset: function () { resetPlacement(); } });
    var fitSeg = LAB.seg(null, [['cover', 'Fill'], ['contain', 'Fit inside'], ['stretch', 'Stretch']], 'cover', function (v) { editDesigns(function (d) { d.fit = v; if (v === 'contain' && !d.bg) d.bg = null; }); });
    fitSeg.el.setAttribute('data-mu', 'fit'); fitSeg.el.setAttribute('aria-label', 'How it fills the surface');
    LAB.field(placeB, 'How it fills the surface', fitSeg.el);
    rangeField(placeB, 'zoom', 'Zoom', 1, 4, 0.01);
    rangeField(placeB, 'x', 'Left and right', -1, 1, 0.01, { bi: true });
    rangeField(placeB, 'y', 'Up and down', -1, 1, 0.01, { bi: true });
    var turnRow = el('div', 'mu-row');
    turnRow.appendChild(mbtn('Turn a quarter', 'turn', { size: 'sm', mu: 'turn', run: function () { editDesigns(function (d) { d.turn = ((d.turn || 0) + 90) % 360; }); } }));
    var bgLab = el('label', 'mu-color'); bgLab.setAttribute('data-mu', 'bg-row'); bgLab.hidden = true;
    var bgIn = el('input'); bgIn.type = 'color'; bgIn.value = '#0b0b0d'; bgIn.setAttribute('data-mu', 'bg');
    bgLab.appendChild(el('span', null, 'Colour behind')); bgLab.appendChild(bgIn); turnRow.appendChild(bgLab);
    placeB.appendChild(turnRow);

    /* the look's sliders: built the same way in every section, each with its value shown */
    function lookSliders(parent, group) {
      SLIDERS[group].forEach(function (L) {
        var i = rangeField(parent, 'look-' + L[0], L[1], L[3], L[4], 0.01, { bi: L[3] < 0, title: L[2] });
        i.setAttribute('data-look', L[0]);
      });
    }
    function lookChange(fn, msg) { remember(); fn(); relook(); if (msg) say(msg); }

    /* Scene lighting: the scene's own light, as shot, matched to the design, or a colour */
    var lightB = LAB.section(insp, 'Scene lighting', { reset: function () { lookChange(function () { st.look.mode = 'base'; st.look.color = '#6f86ff'; st.look.strength = 0.8; }, 'The scene is lit as it was shot.'); } });
    var modeSeg = LAB.seg(null, [['base', 'Original'], ['auto', 'Match design'], ['colour', 'Colour']], st.look.mode, function (v) {
      lookChange(function () { st.look.mode = v; });
      if (v !== 'base') say(lightHint.textContent);
    });
    modeSeg.el.setAttribute('data-mu', 'light-mode'); modeSeg.el.setAttribute('aria-label', 'Scene lighting');
    lightB.appendChild(modeSeg.el);
    var lightCol = el('div', 'mu-light'); lightCol.setAttribute('data-mu', 'light-colour'); lightCol.hidden = true;
    var sw = el('div', 'sx-lab-swatches mu-swatches'); sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', 'Light colour'); sw.setAttribute('data-mu', 'swatches');
    LIGHTS.forEach(function (c) {
      var b = el('button', 'sx-lab-swatch'); b.type = 'button'; b.setAttribute('data-v', c[0]); b.setAttribute('aria-label', c[1]); b.title = c[1];
      b.style.background = c[0]; b.setAttribute('aria-pressed', 'false');
      sw.appendChild(b);
    });
    lightCol.appendChild(sw);
    var pickLab = el('label', 'mu-color mu-color-wide'); pickLab.appendChild(el('span', null, 'Your own colour'));
    var lightPick = el('input'); lightPick.type = 'color'; lightPick.value = st.look.color; lightPick.setAttribute('data-mu', 'light-pick');
    pickLab.appendChild(lightPick); lightCol.appendChild(pickLab);
    lightB.appendChild(lightCol);
    var strengthIn = rangeField(lightB, 'look-strength', 'Strength', 0, 1, 0.01, { title: 'How much of the new light shows' });
    strengthIn.setAttribute('data-look', 'strength');
    fields['look-strength'].el.setAttribute('data-mu', 'strength-row');
    var lightHint = el('p', 'sx-lab-hint', ''); lightHint.setAttribute('data-mu', 'light-hint'); lightB.appendChild(lightHint);

    /* Mood: one press sets the grade; the seven grade sliders fine-tune it */
    var moodB = LAB.section(insp, 'Mood', { reset: function () { lookChange(function () { setMood('natural'); }, 'Back to the natural look.'); } });
    var moods = el('div', 'sx-lab-chips mu-moods'); moods.setAttribute('role', 'group'); moods.setAttribute('aria-label', 'Mood'); moods.setAttribute('data-mu', 'moods');
    MOODS.forEach(function (m) {
      var b = el('button', 'sx-lab-chip', m[1]); b.type = 'button'; b.setAttribute('data-v', m[0]); b.setAttribute('aria-pressed', 'false');
      moods.appendChild(b);
    });
    moodB.appendChild(moods);
    var gradeH = el('p', 'mu-subhead', 'Light and colour'); moodB.appendChild(gradeH);
    lookSliders(moodB, 'grade');

    /* Light on your design */
    var lookB = LAB.section(insp, 'Light on your design', { reset: function () { lookChange(function () { PER_KIND.forEach(function (k) { st.look[k] = null; }); }, 'The light on your design is back to its start.'); } });
    lookB.setAttribute('data-mu', 'look');
    lookSliders(lookB, 'design');

    /* Effects (closed: most people never need them) */
    var fxB = LAB.section(insp, 'Effects', { open: false, reset: function () {
      lookChange(function () {
        var m = MOODS.filter(function (x) { return x[0] === st.look.mood; })[0];
        st.look.grain = 0; M.FX.forEach(function (k) { st.look[k] = 0; });
        if (m && ((m[2].grain || 0) || (m[2].vignette || 0))) st.look.mood = '';
      }, 'No effects.');
    } });
    fxB.parentNode.setAttribute('data-mu', 'fold-fx');
    lookSliders(fxB, 'fx');
    var resetAll = el('div', 'mu-lookreset');
    resetAll.appendChild(mbtn('Reset the whole look', 'reset', { kind: 'ghost', size: 'sm', mu: 'reset', run: function () { lookChange(function () { st.look = readLook(null); }, 'The look is back to how the scene was shot.'); } }));
    insp.appendChild(resetAll);

    /* Shape */
    var shapeB = LAB.section(insp, 'Shape', { reset: function () { setAspect('original'); } });
    var shapeSeg = LAB.seg(shapeB, SHAPES, st.aspect, function (v) { setAspect(v); });
    shapeSeg.el.classList.add('mu-shapes');
    Array.prototype.forEach.call(shapeSeg.el.children, function (b, i) { b.title = SHAPES[i][2]; b.setAttribute('aria-label', SHAPES[i][2]); });
    shapeSeg.el.setAttribute('data-mu', 'aspects'); shapeSeg.el.setAttribute('aria-label', 'Shape of the picture');
    var shapeHint = el('p', 'sx-lab-hint', ''); shapeB.appendChild(shapeHint);

    /* More settings: the download */
    var moreB = LAB.section(insp, 'More settings', { open: false, reset: function () { st.fmt = 'png'; st.scale = 1; sync(); persist(); } });
    moreB.parentNode.classList.add('mu-more');
    var fmtSeg = LAB.seg(null, [['png', 'PNG'], ['jpg', 'JPG'], ['webp', 'WebP']], st.fmt, function (v) { st.fmt = v; sync(); persist(); });
    fmtSeg.el.setAttribute('data-mu', 'fmt'); fmtSeg.el.setAttribute('aria-label', 'File type');
    LAB.field(moreB, 'File type', fmtSeg.el, { hint: 'PNG keeps every detail. JPG and WebP make smaller files.' });
    var scaleSeg = LAB.seg(null, [['1', 'Standard'], ['2', 'Large']], String(st.scale), function (v) { st.scale = +v; sync(); persist(); });
    scaleSeg.el.setAttribute('data-mu', 'scale'); scaleSeg.el.setAttribute('aria-label', 'Size');
    var sizeF = LAB.field(moreB, 'Size', scaleSeg.el, { hint: ' ' });
    var sizeHint = sizeF.el.querySelector('.sx-lab-hint'); sizeHint.setAttribute('data-mu', 'size-hint');
    var colRow = el('div', 'mu-collection');
    colRow.appendChild(mbtn('Download the whole collection', 'download', { mu: 'collection', run: function (e, b) { collection(b); } }));
    var colHint = el('p', 'sx-lab-hint', ''); colHint.setAttribute('data-mu', 'collection-hint'); colRow.appendChild(colHint);
    moreB.appendChild(colRow);
    if (!embed) { var stB = mbtn('Open in the Design Studio', 'open', { mu: 'studio2', run: function (e, b) { toStudio(b); } }); stB.classList.add('mu-show-s'); moreB.appendChild(stB); }
    moreB.appendChild(el('p', 'mu-privacy', 'Works offline. Your bills, IDs, and photos never leave your device.'));

    /* ---------- actions: the head and the footer ---------- */
    var say0 = el('p', 'sx-lab-status mu-say'); say0.setAttribute('data-mu', 'say'); say0.setAttribute('role', 'status'); say0.setAttribute('aria-live', 'polite');
    if (embed) {
      ui.headActs.appendChild(mbtn('Copy picture', 'copy', { mu: 'copy-head', run: function (e, b) { copy(b); } }));
      ui.headActs.appendChild(mbtn('Download', 'download', { mu: 'download-head', run: function (e, b) { download(b); } }));
      ui.headActs.appendChild(mbtn('Add to design', 'plus', { kind: 'primary', mu: 'add-head', run: function (e, b) { add(b); } }));
      ui.footLeft.appendChild(mbtn('Copy picture', 'copy', { mu: 'copy', run: function (e, b) { copy(b); } }));
      ui.footLeft.appendChild(mbtn('Download', 'download', { mu: 'download', run: function (e, b) { download(b); } }));
      ui.footLeft.appendChild(say0);
      ui.footRight.appendChild(mbtn('Add to design', 'plus', { kind: 'primary', size: 'lg', mu: 'add', run: function (e, b) { add(b); } }));
    } else {
      ui.headActs.appendChild(mbtn('Light or dark', 'theme', { kind: 'ghost', mu: 'theme', run: function () { theme(); } }));
      ui.headActs.appendChild(mbtn('Copy picture', 'copy', { mu: 'copy-head', run: function (e, b) { copy(b); } }));
      ui.headActs.appendChild(mbtn('Download', 'download', { kind: 'primary', mu: 'download-head', run: function (e, b) { download(b); } }));
      ui.footLeft.appendChild(mbtn('Copy picture', 'copy', { mu: 'copy', run: function (e, b) { copy(b); } }));
      ui.footLeft.appendChild(mbtn('Open in the Design Studio', 'open', { mu: 'studio', run: function (e, b) { toStudio(b); } }));
      ui.footLeft.appendChild(say0);
      ui.footRight.appendChild(mbtn('Download', 'download', { kind: 'primary', size: 'lg', mu: 'download', run: function (e, b) { download(b); } }));
    }

    /* ---------- state helpers ---------- */
    function n() { return st.scene ? st.scene.surfaces.length : 0; }
    function surface(i) { return st.scene ? st.scene.surfaces[Math.min(i == null ? st.sel : i, n() - 1)] : null; }
    function design(i) { return st.designs[i == null ? st.sel : i] || null; }
    function target() { return st.which === 'all' ? 'all' : st.which; }
    function targets() { var t = []; for (var i = 0; i < n(); i++) if (st.which === 'all' || st.which === i) t.push(i); return t; }
    function fills() {
      var f = {};
      if (st.scene) st.scene.surfaces.forEach(function (su, i) { if (st.designs[i]) f[su.id] = st.designs[i]; });
      return f;
    }
    function lookValue(k) {
      if (st.look[k] != null) return st.look[k];
      if (PER_KIND.indexOf(k) < 0) return 0;
      var any = st.scene && st.scene.surfaces.some(function (s) { return s.kind === 'screen'; }) ? 'screen' : 'print';
      return M.DEFAULTS[any][k];
    }
    /* the colour "Match design" takes: the strongest colour of the selected design (or the first one placed) */
    function autoColor() {
      var d = design() || st.designs.filter(Boolean)[0] || null, im = d ? d.image : null;
      if (st.autoFor !== im) { st.autoFor = im; st.auto = im ? M.dominant(im) : null; }
      return st.auto;
    }
    function lightColor() { return st.look.mode === 'colour' ? st.look.color : st.look.mode === 'auto' ? autoColor() : null; }
    function renderOpts(scale, scene) {
      var L = st.look, o = { scale: scale, frame: M.frame(scene || st.scene, st.aspect), grain: L.grain, grade: {}, fx: {} }, c = lightColor();
      PER_KIND.forEach(function (k) { if (L[k] != null) o[k] = L[k]; });
      M.GRADE.forEach(function (k) { o.grade[k] = L[k] || 0; });
      M.FX.forEach(function (k) { o.fx[k] = L[k] || 0; });
      if (c) o.relight = { color: c, amount: L.strength };
      return o;
    }
    function setMood(id) {
      var m = MOODS.filter(function (x) { return x[0] === id; })[0];
      if (!m) return;
      MOOD_KEYS.forEach(function (k) { st.look[k] = m[2][k] || 0; });
      st.look.mood = id;
    }
    function relook() { sync(); schedule(); persist(); }
    function surfaceName(su, i, count) {
      var word = su.kind === 'print' ? (st.scene.device === 'business card' ? 'Card' : st.scene.device === 'paper' ? 'Page' : 'Poster') : 'Screen';
      return count > 1 ? word + ' ' + (i + 1) : word;
    }
    function findScene(id) { return st.manifest ? st.manifest.scenes.filter(function (x) { return x.id === id; })[0] : null; }

    /* ---------- undo: every change is one step; a slider drag or a picture drag is one step ---------- */
    var hist = { undo: [], redo: [] }, gest = false, lastWheel = 0;
    function copyD(d) { return d ? Object.assign({}, d) : null; }
    function snap() { return { scene: st.scene && st.scene.id, sel: st.sel, which: st.which, aspect: st.aspect, look: Object.assign({}, st.look), designs: st.designs.map(copyD) }; }
    function remember() { if (!st.scene) return; hist.undo.push(snap()); if (hist.undo.length > 80) hist.undo.shift(); hist.redo.length = 0; histUi(); }
    function restore(s) {
      st.sel = s.sel; st.which = s.which; st.aspect = s.aspect; st.look = Object.assign({}, s.look); st.designs = s.designs.map(copyD);
      if (s.scene && (!st.scene || s.scene !== st.scene.id)) setScene(s.scene, { keep: true, quiet: true, noHist: true });
      else { sync(); schedule(); }
      persist();
    }
    function undo() { if (!hist.undo.length) { say('Nothing to undo.'); return; } hist.redo.push(snap()); restore(hist.undo.pop()); histUi(); say('Undone.'); }
    function redo() { if (!hist.redo.length) { say('Nothing to redo.'); return; } hist.undo.push(snap()); restore(hist.redo.pop()); histUi(); say('Redone.'); }
    function histUi() { var u = $('undo'), r = $('redo'); if (u) u.disabled = !hist.undo.length; if (r) r.disabled = !hist.redo.length; }

    /* ---------- drawing: one redraw per frame; a slow device redraws a little less often ---------- */
    function fitView() {
      if (!st.scene) return null;
      var fr = M.frame(st.scene, st.aspect), s = M.size(st.scene, fr, 1), cs = global.getComputedStyle(view);
      var bw = view.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), bh = view.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      if (bw < 20 || bh < 20) return null;
      var k = Math.min(bw / s.w, bh / s.h) * st.zoom, w = Math.max(40, Math.floor(s.w * k)), h = Math.max(40, Math.floor(s.h * k));
      wrap.style.width = w + 'px'; wrap.style.height = h + 'px';
      return { w: w, h: h, fr: fr, s: s };
    }
    function draw() {
      raf = 0;
      if (dead || !st.loaded || st.loaded.scene !== st.scene) return;
      var v = fitView();
      if (!v) return;
      var dpr = Math.min(2, global.devicePixelRatio || 1), scale = Math.min(1.5, v.w * dpr / v.s.w) * (Date.now() < quickUntil ? 0.6 : 1), t0 = Date.now();
      try { M.render(st.loaded, fills(), Object.assign(renderOpts(scale), { into: cv })); }
      catch (e) { say('This scene could not be drawn. Try another one.'); }
      lastDraw = Date.now(); cost = lastDraw - t0;
      hot();
    }
    /* while a slider or the picture is being dragged, redraw at a lighter size, then once sharp when it rests */
    function quick() {
      quickUntil = Date.now() + 140;
      clearTimeout(settleT); settleT = setTimeout(function () { quickUntil = 0; schedule(); }, 160);
    }
    /* the next frame; a slow device (a redraw over 45 ms) redraws at most every 120 ms, at once when it has been idle */
    function schedule() {
      if (dead || raf || timer) return;
      var wait = cost > 45 ? Math.min(120, cost) - (Date.now() - lastDraw) : 0, FB = global.LE && global.LE.fb;
      /* a redraw of over 150 ms: the last picture lies under the sweep meanwhile */
      if (cost > 150 && FB && Date.now() >= quickUntil) { timer = setTimeout(function () { timer = 0; FB.redraw(cv, draw); }, Math.max(0, wait)); return; }
      if (wait > 4) timer = setTimeout(function () { timer = 0; raf = global.requestAnimationFrame(draw); }, wait);
      else raf = global.requestAnimationFrame(draw);
    }
    function zoomStage(z) {
      st.zoom = z;
      view.classList.toggle('is-zoomed', z > 1);
      var b = $('zoom-stage');
      if (b) { b.querySelector('span').textContent = z > 1 ? 'Zoom to fit' : 'Zoom in'; b.querySelector('svg').outerHTML = z > 1 ? ICON.fit : ICON.zoomin; }
      if (raf) { global.cancelAnimationFrame(raf); raf = 0; }
      draw();
      if (z > 1) { view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2; view.scrollTop = (view.scrollHeight - view.clientHeight) / 2; }
    }

    /* the click and drag targets over each surface */
    function hot() {
      var lay = M.layout(st.scene, M.frame(st.scene, st.aspect)), count = lay.length;
      if (hotLayer.childElementCount !== count || hotLayer.getAttribute('data-scene') !== st.scene.id) {
        hotLayer.innerHTML = ''; hotLayer.setAttribute('data-scene', st.scene.id);
        lay.forEach(function (_, i) {
          var b = doc.createElement('button');
          b.type = 'button'; b.className = 'mu-spot' + (count > 1 ? ' is-multi' : ''); b.setAttribute('data-i', i);
          b.innerHTML = '<span class="mu-pill">' + ICON.plus + '<span>Add your design</span></span>';
          hotLayer.appendChild(b);
        });
      }
      lay.forEach(function (su, i) {
        var b = hotLayer.children[i], qd = su.quad, xs = qd.map(function (p) { return p[0]; }), ys = qd.map(function (p) { return p[1]; });
        var x0 = Math.min.apply(0, xs), x1 = Math.max.apply(0, xs), y0 = Math.min.apply(0, ys), y1 = Math.max.apply(0, ys);
        b.style.left = (x0 * 100) + '%'; b.style.top = (y0 * 100) + '%'; b.style.width = ((x1 - x0) * 100) + '%'; b.style.height = ((y1 - y0) * 100) + '%';
        b.style.clipPath = 'polygon(' + qd.map(function (p) { return ((p[0] - x0) / (x1 - x0) * 100).toFixed(2) + '% ' + ((p[1] - y0) / (y1 - y0) * 100).toFixed(2) + '%'; }).join(',') + ')';
        var has = !!st.designs[i], name = surfaceName(st.scene.surfaces[i], i, count);
        b.classList.toggle('is-filled', has);
        b.setAttribute('aria-label', has ? name + ': drag to move your design, or press Enter to choose a picture for it' : name + ': add your design');
      });
    }

    /* ---------- the settings, kept in step with the state ---------- */
    var curShown = null, whichFor = null;
    function drawThumb(d) {
      var x = curPic.getContext('2d');
      x.clearRect(0, 0, curPic.width, curPic.height);
      if (!d || !d.image) return;
      var s = sizeOf(d.image), k = Math.min(curPic.width / s.w, curPic.height / s.h), w = s.w * k, h = s.h * k;
      try { x.drawImage(d.image, (curPic.width - w) / 2, (curPic.height - h) / 2, w, h); } catch (e) {}
    }
    function setV(name, v, text) { var i = $(name); if (i) { i.value = v; track(i); } if (fields[name]) fields[name].setValue(text); }
    function sync() {
      if (!st.scene) return;
      var count = n(), d = design(), su = surface();
      ui.setSub(st.scene.name + ', ' + (DEVICE_WORD[st.scene.device] || 'Scene').toLowerCase() + (count > 1 ? ' with ' + count + ' surfaces' : ''));
      /* which surface: All, or one of them */
      whichBox.hidden = count < 2;
      if (count > 1 && whichFor !== st.scene.id + ':' + st.which) {
        whichFor = st.scene.id + ':' + st.which;
        whichBox.innerHTML = '';
        var opts2 = [['all', 'All']].concat(st.scene.surfaces.map(function (s, i) { return [String(i), surfaceName(s, i, count)]; }));
        var sg = LAB.seg(null, opts2, String(st.which), function (v) { st.which = v === 'all' ? 'all' : +v; if (v !== 'all') st.sel = +v; sync(); });
        sg.el.setAttribute('aria-label', 'Which surface');
        var lab2 = el('label', null); lab2.appendChild(el('span', null, 'Put it on'));
        whichBox.appendChild(lab2); whichBox.appendChild(sg.el);
      }
      var src = d ? d.source : null;
      Array.prototype.forEach.call(srcBox.children, function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === src)); });
      if (curShown !== (d && d.image)) { curShown = d && d.image; drawThumb(d); }
      curName.textContent = d ? d.name : 'Nothing yet';
      if (d) { var sz = sizeOf(d.image); curMeta.textContent = sz.w + ' × ' + sz.h + ' px, on the ' + (st.which === 'all' && count > 1 ? 'whole scene' : surfaceName(su, st.sel, 1).toLowerCase()); }
      else curMeta.textContent = 'Choose a picture or try the sample.';
      /* placement */
      var fit = d ? d.fit || 'cover' : 'cover';
      fitSeg.set(fit);
      setV('zoom', d ? d.zoom || 1 : 1, Math.round((d ? d.zoom || 1 : 1) * 100) + '%');
      setV('x', d ? d.x || 0 : 0, String(Math.round((d ? d.x || 0 : 0) * 100)));
      setV('y', d ? d.y || 0 : 0, String(Math.round((d ? d.y || 0 : 0) * 100)));
      bgLab.hidden = fit !== 'contain';
      bgIn.value = (d && d.bg) || (su && su.kind === 'print' ? '#ffffff' : '#0b0b0d');
      Array.prototype.forEach.call(placeB.querySelectorAll('input, button'), function (x) { x.disabled = !d; });
      ['design', 'grade', 'fx'].forEach(function (g) { SLIDERS[g].forEach(function (L) { var v = lookValue(L[0]); setV('look-' + L[0], v, String(Math.round(v * 100))); }); });
      setV('look-strength', st.look.strength, String(Math.round(st.look.strength * 100)));
      var mode = st.look.mode, auto = mode === 'auto' ? autoColor() : null;
      modeSeg.set(mode);
      lightCol.hidden = mode !== 'colour';
      fields['look-strength'].el.hidden = mode === 'base';
      lightPick.value = st.look.color;
      Array.prototype.forEach.call(sw.children, function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === st.look.color)); });
      lightHint.textContent = mode === 'auto'
        ? (!st.designs.some(Boolean) ? 'Add your design and the light takes its colour.' : auto ? 'The light takes the strongest colour of your design.' : 'Your design has no strong colour, so the light stays as it is.')
        : st.scene.glow != null ? (mode === 'colour' ? 'This scene has coloured light of its own. It now glows in your colour.' : 'This scene has coloured light of its own. Pick a colour to change it.')
        : (mode === 'colour' ? 'This scene is washed in your colour, as if the lamps had changed.' : 'Pick a colour to wash this scene in coloured light.');
      Array.prototype.forEach.call(moods.children, function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === st.look.mood)); });
      shapeSeg.set(st.aspect);
      var fr = M.frame(st.scene, st.aspect), s1 = M.size(st.scene, fr, 1), s2 = M.size(st.scene, fr, 2);
      shapeHint.textContent = (SHAPES.filter(function (s) { return s[0] === st.aspect; })[0] || SHAPES[0])[2] + '. ' + s1.w + ' × ' + s1.h + ' pixels.';
      fmtSeg.set(st.fmt); scaleSeg.set(String(st.scale));
      sizeHint.textContent = 'Standard is ' + s1.w + ' × ' + s1.h + ' pixels. Large is ' + s2.w + ' × ' + s2.h + ', for print.';
      var cs = collectionScenes(), cname = collectionName();
      colHint.textContent = 'Your design and look on ' + (cs.length === 1 ? 'the one scene' : 'all ' + cs.length + ' scenes') + ' of ' + cname + ': ' + (cs.length === 1 ? 'one ' + st.fmt.toUpperCase() + ' picture' : cs.length + ' ' + st.fmt.toUpperCase() + ' pictures') + ' in one ZIP file.' +
        (st.fmt === 'png' && st.scale === 2 ? ' PNG pictures are saved at Standard size here. Choose JPG or WebP for Large.' : '');
      histUi();
    }
    /* how far along a slider is, for the filled part of its track */
    function track(inp) { if (window.LE && window.LE.rangeFill) { window.LE.rangeFill(inp); return; } var lo = +inp.min, hi = +inp.max; inp.style.setProperty('--t', (hi > lo ? (inp.value - lo) / (hi - lo) * 100 : 0) + '%'); }

    /* change the placement on every surface the settings apply to */
    function editDesigns(fn, noHist) {
      var list = targets().filter(function (i) { return st.designs[i]; });
      if (!list.length) return;
      if (!noHist) remember();
      list.forEach(function (i) { fn(st.designs[i], i); });
      sync(); schedule();
    }
    function resetPlacement() {
      editDesigns(function (d, i) { var p = defaults(d.image, d.source, st.scene.surfaces[i]); d.fit = p.fit; d.zoom = 1; d.x = 0; d.y = p.y; d.turn = 0; d.bg = p.bg; });
      say('Placement is back to how it started.');
    }
    function setAspect(v) { if (v === st.aspect) { shapeSeg.set(v); return; } remember(); st.aspect = v; sync(); schedule(); persist(); }

    /* ---------- the library ---------- */
    function matches(s) {
      if (st.device !== 'all' && s.device !== st.device) return false;
      if (!st.q) return true;
      var col = st.manifest.collections.filter(function (c) { return c.id === s.collection; })[0];
      var hay = (s.name + ' ' + s.device + ' ' + (DEVICE_WORD[s.device] || '') + ' ' + s.tags.join(' ') + ' ' + (col ? col.name : '')).toLowerCase();
      return st.q.toLowerCase().split(/\s+/).every(function (w) { return !w || hay.indexOf(w) >= 0; });
    }
    function library() {
      var any = false;
      libList.innerHTML = '';
      st.manifest.collections.forEach(function (c) {
        var list = st.manifest.scenes.filter(function (s) { return s.collection === c.id && matches(s); });
        if (!list.length) return;
        any = true;
        var g = el('section', 'sx-lab-group'), hd = el('h3', null, c.name);
        hd.appendChild(el('small', null, list.length === 1 ? '1 scene' : list.length + ' scenes'));
        g.appendChild(hd);
        if (c.note) g.appendChild(el('p', 'mu-col-note', c.note));
        var t = LAB.tiles(g, list.map(function (s) {
          return { id: s.id, name: s.name, sub: (DEVICE_WORD[s.device] || 'Scene') + (s.surfaces.length > 1 ? ', ' + s.surfaces.length + ' surfaces' : ''), pic: M.url(s, 'thumb') };
        }), { onPick: function (it) { pickScene(it.id); } });
        Array.prototype.forEach.call(t.el.children, function (b) { b.setAttribute('data-scene', b.dataset.id); b.classList.add('mu-card'); });
        libList.appendChild(g);
      });
      if (!any) {
        var e = el('div', 'sx-lab-empty');
        e.appendChild(el('p', null, 'No scene matches. Try another word.'));
        e.appendChild(mbtn('Show all scenes', 'library', { size: 'sm', run: function () { q.value = ''; st.q = ''; st.device = 'all'; chipsSync(); library(); } }));
        libList.appendChild(e);
      }
      markScene();
    }
    function markScene() {
      Array.prototype.forEach.call(libList.querySelectorAll('.sx-lab-tile'), function (b) { b.setAttribute('aria-pressed', String(!!st.scene && b.dataset.id === st.scene.id)); });
    }
    function chipsSync() { Array.prototype.forEach.call(chips.children, function (c) { c.setAttribute('aria-pressed', String(c.getAttribute('data-v') === st.device)); }); }
    function pickScene(id) {
      ui.openLib(false);
      if (st.scene && id === st.scene.id) { markScene(); return; }
      setScene(id);
    }

    /* ---------- designs: where they come from ---------- */
    var samples = {};
    function loadImg(url) {
      if (!samples[url]) samples[url] = new Promise(function (res, rej) { var im = new Image(); im.decoding = 'async'; im.onload = function () { res(im); }; im.onerror = function () { delete samples[url]; rej(new Error('The sample could not be loaded.')); }; im.src = url; });
      return samples[url];
    }
    function sampleUrl(su) { return root() + 'assets/photos/mockups/samples/' + M.sampleFor(st.scene, su) + '.webp'; }
    /* how a design sits at first: a tall page shows its top on a wide screen; a selection fits inside on a plain colour */
    function defaults(image, src, su) {
      var a = aspectOf(image), p = { fit: 'cover', y: 0, bg: null };
      if (src === 'sample') { p.y = su.kind === 'screen' ? -1 : 0; return p; }
      if (src === 'selection' && ratio(a, su.aspect) > 1.3) { p.fit = 'contain'; p.bg = '#ffffff'; return p; }
      if (a < su.aspect / 1.15) p.y = -1;
      return p;
    }
    function place(i, r, src) {
      var su = st.scene.surfaces[i], p = defaults(r.image, src, su);
      st.designs[i] = { image: r.image, name: r.name, source: src, fit: p.fit, zoom: 1, x: 0, y: p.y, turn: 0, bg: p.bg, isSample: src === 'sample', sampleUrl: r.sampleUrl || null };
    }
    function fromSource(src, su) {
      if (src === 'page' || src === 'selection') {
        var fn = src === 'page' ? getPage : getSel;
        if (!fn) return Promise.resolve(null);
        if (!st.cache[src]) {
          st.cache[src] = Promise.resolve().then(fn).then(function (im) { return im ? { image: tame(im), name: src === 'page' ? 'This page' : 'Your selection' } : null; });
          st.cache[src].catch(function () { st.cache[src] = null; });
        }
        return st.cache[src];
      }
      if (src === 'picture') return Promise.resolve(st.cache.picture || null);
      var url = sampleUrl(su);
      return loadImg(url).then(function (im) { return { image: im, name: 'Sample design', sampleUrl: url }; });
    }
    function useSource(src, which, noHist) {
      if (!st.scene) return Promise.resolve(false);
      if (src === 'picture' && !st.cache.picture) { pick(which); return Promise.resolve(false); }
      var idx = [];
      for (var i = 0; i < n(); i++) if (which === 'all' || which === i) idx.push(i);
      if (!noHist) remember();
      var my = st.scene;
      return Promise.all(idx.map(function (i) {
        return fromSource(src, st.scene.surfaces[i]).then(function (r) { if (!r || st.scene !== my) return 0; place(i, r, src); return 1; }, function () { return 0; });
      })).then(function (a) {
        var done = a.reduce(function (s, x) { return s + x; }, 0);
        sync(); schedule();
        if (!done) say(src === 'sample' ? 'The sample could not be loaded.' : 'That design could not be used here.');
        else say(src === 'sample' ? 'This is a sample. Choose a picture to use your own.' : src === 'page' ? 'Your page is on it.' : src === 'selection' ? 'Your selection is on it.' : 'Your picture is on it.');
        return done > 0;
      });
    }
    /* a new scene: samples follow its shapes, and an empty surface gets your design (or a sample) so nothing is blank */
    function fillEmpty() {
      var count = n(), own = null, waits = [], my = st.scene;
      for (var j = 0; j < st.designs.length; j++) if (st.designs[j] && !st.designs[j].isSample) { own = st.designs[j]; break; }
      st.scene.surfaces.forEach(function (su, i) {
        var d = st.designs[i];
        if (!d && own) { place(i, { image: own.image, name: own.name }, own.source); return; }
        if (!d || (d.isSample && d.sampleUrl !== sampleUrl(su))) {
          var url = sampleUrl(su);
          waits.push(loadImg(url).then(function (im) {
            if (dead || st.scene !== my || (st.designs[i] && !st.designs[i].isSample)) return;
            place(i, { image: im, name: 'Sample design', sampleUrl: url }, 'sample');
            sync(); schedule();
          }, function () {}));
        }
      });
      for (var k = count; k < st.designs.length; k++) if (st.designs[k] && st.designs[k].isSample) st.designs[k] = null;
      return Promise.all(waits);
    }
    function setScene(id, o) {
      o = o || {};
      var s = findScene(id);
      if (!s) return Promise.resolve(false);
      var my = ++token;
      if (!o.noHist && st.scene) remember();
      st.scene = s; st.sel = Math.min(st.sel, s.surfaces.length - 1);
      if (typeof st.which === 'number' && st.which >= s.surfaces.length) st.which = 'all';
      st.recent = [s.id].concat(st.recent.filter(function (x) { return x !== s.id; })).slice(0, 10);
      clearTimeout(busyT); busyT = setTimeout(function () { stateEl.setAttribute('data-busy', 'true'); }, 250);
      stateEl.setAttribute('data-loading', 'true');
      var filled = o.keep ? Promise.resolve() : fillEmpty();
      markScene(); sync(); persist();
      return Promise.all([M.load(s), filled]).then(function (r) {
        if (dead || my !== token) return false;
        st.loaded = r[0];
        clearTimeout(busyT); stateEl.removeAttribute('data-busy'); stateEl.removeAttribute('data-loading');
        stateEl.setAttribute('data-state', 'ready');
        sync(); schedule();
        if (!o.quiet) say(s.name + '. Your design is on it.');
        return true;
      }, function (e) {
        if (dead || my !== token) return false;
        clearTimeout(busyT); stateEl.removeAttribute('data-busy'); stateEl.removeAttribute('data-loading');
        say(e && e.message ? e.message : 'This scene could not be loaded.');
        return false;
      });
    }
    /* Shuffle: another scene that suits the design (its main surface has about the design's proportions), from the device
       chosen in the library, not one of the last few, and from another collection when there are enough to choose from */
    function shuffle() {
      if (!st.manifest || !st.scene) return Promise.resolve(false);
      var own = st.designs.filter(function (d) { return d && !d.isSample; })[0], a = own ? aspectOf(own.image) : null;
      var all = st.manifest.scenes.filter(function (s) { return s.id !== st.scene.id; });
      var pool = all.filter(function (s) { return st.device === 'all' || s.device === st.device; });
      if (!pool.length) pool = all;
      var good = a ? pool.filter(function (s) { return ratio(s.surfaces[0].aspect, a) <= 1.45; }) : pool;
      if (good.length) pool = good;
      var fresh = pool.filter(function (s) { return st.recent.indexOf(s.id) < 0; });
      if (fresh.length) pool = fresh;
      var other = pool.filter(function (s) { return s.collection !== st.scene.collection; });
      if (other.length >= 3) pool = other;
      var s = pool[Math.floor(Math.random() * pool.length)];
      var tile = libList.querySelector('[data-scene="' + s.id + '"]');
      if (tile && tile.scrollIntoView) try { tile.scrollIntoView({ block: 'nearest' }); } catch (e) {}
      return setScene(s.id);
    }
    function bestScene(a) {
      var list = st.manifest.scenes.slice().sort(function (x, y) { return ratio(x.surfaces[0].aspect, a) - ratio(y.surfaces[0].aspect, a); });
      var near = list.filter(function (s) { return ratio(s.surfaces[0].aspect, a) <= 1.2; });
      return near.length ? st.manifest.scenes.filter(function (s) { return near.indexOf(s) >= 0; })[0] : list[0];
    }

    function setDesign(i, image, name, extra) {
      if (!st.scene) return;
      place(i, { image: image, name: name || 'Your design' }, (extra && extra.source) || 'picture');
      Object.assign(st.designs[i], extra || {});
      sync(); schedule();
    }
    function toImage(f) {
      if (global.IT && global.IT.loadImage) return global.IT.loadImage(f);
      return new Promise(function (res, rej) {
        var url = URL.createObjectURL(f), im = new Image();
        im.onload = function () { res(im); }; im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('That file is not a picture this browser can open.')); };
        im.src = url;
      });
    }
    /* very large pictures are drawn smaller once, so every later redraw stays quick */
    function tame(im) {
      var s = sizeOf(im), max = 4096;
      if (!s.w || !s.h) throw new Error('That picture is empty.');
      if (Math.max(s.w, s.h) <= max) return im;
      var k = max / Math.max(s.w, s.h), c = doc.createElement('canvas');
      c.width = Math.round(s.w * k); c.height = Math.round(s.h * k);
      var x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
      return c;
    }
    function addFiles(files, at) {
      files = Array.prototype.filter.call(files || [], function (f) { return /^image\//.test(f.type) || /\.(heic|heif|png|jpe?g|webp|gif|avif|bmp|svg)$/i.test(f.name || ''); });
      if (!files.length) { say('That is not a picture. Choose a PNG, JPG or WebP file.'); return Promise.resolve(0); }
      if (!st.scene) return Promise.resolve(0);
      var count = n(), all = at === 'all' || (at == null && st.which === 'all'), start = typeof at === 'number' ? at : st.sel, done = 0, first = true;
      return files.slice(0, count).reduce(function (p, f, k) {
        return p.then(function () {
          return toImage(f).then(function (im) {
            var r = { image: tame(im), name: f.name || 'Your picture' };
            if (first) { remember(); first = false; st.cache.picture = r; }
            if (all && files.length === 1) st.scene.surfaces.forEach(function (_, i) { place(i, r, 'picture'); });
            else place((start + k) % count, r, 'picture');
            done++;
          });
        });
      }, Promise.resolve()).then(function () {
        sync(); schedule();
        if (done) say(done > 1 ? done + ' pictures placed.' : 'Placed. Drag it on the scene to move it.');
        return done;
      }, function (e) { sync(); schedule(); say(e && e.message ? e.message : 'That picture could not be opened.'); return done; });
    }
    var pickAt = null;
    function pick(i) { pickAt = i == null ? target() : i; file.value = ''; file.click(); }
    function pasteButton() {
      var cb = global.navigator && navigator.clipboard;
      if (!cb || !cb.read) { say('Press Ctrl+V (or Cmd+V on a Mac) to paste a picture.'); return; }
      cb.read().then(function (items) {
        var found = null;
        items.forEach(function (it) { if (!found) it.types.forEach(function (t) { if (!found && /^image\//.test(t)) found = { it: it, t: t }; }); });
        if (!found) { say('There is no picture to paste. Copy one first.'); return; }
        return found.it.getType(found.t).then(function (b) { return addFiles([new File([b], 'Pasted picture.' + (found.t.split('/')[1] || 'png'), { type: found.t })], target()); });
      }).catch(function () { say('Pasting was not allowed here. Press Ctrl+V (or Cmd+V) instead.'); });
    }

    /* ---------- output ---------- */
    function renderFull(scale) { return M.render(st.loaded, fills(), renderOpts(scale || st.scale)); }
    function blobOf(scale, fmt) {
      if (!st.loaded) return Promise.reject(new Error('The scene is still loading.'));
      var c;
      try { c = renderFull(scale); } catch (e) { return Promise.reject(new Error('This size is too large for this device. Choose Standard in More settings.')); }
      fmt = fmt || st.fmt;
      return M.toBlob(c, fmt === 'jpg' ? 'image/jpeg' : fmt === 'webp' ? 'image/webp' : 'image/png', 0.92).then(function (b) { return { blob: b, w: c.width, h: c.height }; });
    }
    function fileName(fmt) { return 'mockup-' + (st.scene ? st.scene.id : 'scene') + '.' + (fmt || st.fmt); }
    function saveBlob(blob, name) {
      if (global.IT && global.IT.download) global.IT.download(blob, name, { quiet: true });
      else { var a = doc.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; doc.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000); }
    }
    function download(btn) {
      return blobOf().then(function (r) {
        saveBlob(r.blob, fileName());
        morph(btn, 'Saved'); say('Saved to Downloads, ' + r.w + ' × ' + r.h + ' pixels.');
      }, function (e) { say((e && e.message) || 'That did not work. Try again.'); });
    }

    /* ---------- the whole collection: this design and this look on every scene of the collection, in one ZIP ---------- */
    var batch = null;
    function collectionScenes() { return st.manifest && st.scene ? st.manifest.scenes.filter(function (s) { return s.collection === st.scene.collection; }) : []; }
    function collectionName() { var c = st.manifest && st.scene ? st.manifest.collections.filter(function (x) { return x.id === st.scene.collection; })[0] : null; return c ? c.name : 'this collection'; }
    /* PNG at twice the size is 15 to 25 MB a picture, too much to hold ten of in memory: PNG is made at Standard size */
    function batchPlan() { return { fmt: st.fmt, scale: st.fmt === 'png' ? 1 : st.scale, mime: st.fmt === 'jpg' ? 'image/jpeg' : st.fmt === 'webp' ? 'image/webp' : 'image/png' }; }
    /* The designs as the studio itself would put them on that scene (the rules of fillEmpty): a surface keeps its design,
       an empty one takes your first picture, and a sample follows the surface's shape. */
    function fillsFor(scene) {
      if (scene === st.scene) return Promise.resolve(fills());
      var own = st.designs.filter(function (d) { return d && !d.isSample; })[0] || null, out = {};
      return Promise.all(scene.surfaces.map(function (su, i) {
        var d = st.designs[i];
        if (d && !d.isSample) { out[su.id] = d; return null; }
        if (!d && own) { var p = defaults(own.image, own.source, su); out[su.id] = { image: own.image, fit: p.fit, zoom: 1, x: 0, y: p.y, turn: 0, bg: p.bg }; return null; }
        return loadImg(root() + 'assets/photos/mockups/samples/' + M.sampleFor(scene, su) + '.webp').then(function (im) {
          out[su.id] = { image: im, fit: 'cover', zoom: 1, x: 0, y: su.kind === 'screen' ? -1 : 0, turn: 0 };
        }, function () {});
      })).then(function () { return out; });
    }
    /* A ZIP with the files stored as they are (pictures are already compressed). files: [{ name, data: Uint8Array }] */
    function zipStore(files) {
      var table = zipStore.table, i, k;
      if (!table) { table = zipStore.table = new Uint32Array(256); for (i = 0; i < 256; i++) { var c = i; for (k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); table[i] = c >>> 0; } }
      var enc = new TextEncoder(), now = new Date(), parts = [], central = [], offset = 0, csize = 0;
      var time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), date = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
      files.forEach(function (f) {
        var name = enc.encode(f.name), data = f.data, crc = 0xFFFFFFFF, j;
        for (j = 0; j < data.length; j++) crc = table[(crc ^ data[j]) & 255] ^ (crc >>> 8);
        crc = (crc ^ 0xFFFFFFFF) >>> 0;
        var lo = new DataView(new ArrayBuffer(30)), ce = new DataView(new ArrayBuffer(46));
        lo.setUint32(0, 0x04034b50, true); lo.setUint16(4, 20, true); lo.setUint16(6, 0x0800, true); lo.setUint16(10, time, true); lo.setUint16(12, date, true);
        lo.setUint32(14, crc, true); lo.setUint32(18, data.length, true); lo.setUint32(22, data.length, true); lo.setUint16(26, name.length, true);
        ce.setUint32(0, 0x02014b50, true); ce.setUint16(4, 20, true); ce.setUint16(6, 20, true); ce.setUint16(8, 0x0800, true); ce.setUint16(12, time, true); ce.setUint16(14, date, true);
        ce.setUint32(16, crc, true); ce.setUint32(20, data.length, true); ce.setUint32(24, data.length, true); ce.setUint16(28, name.length, true); ce.setUint32(42, offset, true);
        parts.push(new Uint8Array(lo.buffer), name, data);
        central.push(new Uint8Array(ce.buffer), name);
        offset += 30 + name.length + data.length; csize += 46 + name.length;
      });
      var end = new DataView(new ArrayBuffer(22));
      end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, csize, true); end.setUint32(16, offset, true);
      return new Blob(parts.concat(central, [new Uint8Array(end.buffer)]), { type: 'application/zip' });
    }
    /* One scene after another, so the page stays alive and the words say how far it is. A second press stops it. */
    function collection(btn) {
      if (batch) { batch.stop = true; return batch.done; }
      var list = collectionScenes(), plan = batchPlan(), colId = st.scene ? st.scene.collection : '', cname = collectionName();
      if (!list.length || !st.loaded) { say('The scene is still loading.'); return Promise.resolve(null); }
      var label = btn ? (btn.querySelector('span') || btn) : null, was = label ? label.textContent : '', files = [], failed = 0, job = batch = { stop: false, done: null };
      function step(i) {
        if (dead || job.stop || i >= list.length) return Promise.resolve();
        var s = list[i];
        if (label) label.textContent = 'Stop (' + (i + 1) + ' of ' + list.length + ')';
        say('Making ' + s.name + ', ' + (i + 1) + ' of ' + list.length + '.');
        return new Promise(function (res) { setTimeout(res, 30); })   /* a breath, so the words show before the work */
          .then(function () { return Promise.all([s === st.scene ? st.loaded : M.load(s), fillsFor(s)]); })
          .then(function (r) {
            var c = M.render(r[0], r[1], renderOpts(plan.scale, s));
            return M.toBlob(c, plan.mime, 0.92).then(function (b) { c.width = c.height = 1; return new Response(b).arrayBuffer(); });
          })
          .then(function (buf) { files.push({ name: 'mockup-' + s.id + '.' + plan.fmt, data: new Uint8Array(buf) }); }, function () { failed++; })
          .then(function () { return step(i + 1); });
      }
      job.done = step(0).then(function () {
        batch = null;
        if (label) label.textContent = was;
        if (dead) return null;
        if (job.stop) { say('Stopped. Nothing was saved.'); return null; }
        if (!files.length) { say('None of the scenes could be made. Check your connection and try again.'); return null; }
        var name = 'mockups-' + colId + '.zip', blob = zipStore(files);
        saveBlob(blob, name);
        say((files.length === 1 ? 'One picture' : files.length + ' pictures') + ' of ' + cname + ' saved to Downloads in ' + name + '.' + (failed ? ' ' + failed + ' could not be made. Check your connection and try again.' : ''));
        return { name: name, count: files.length, failed: failed, blob: blob };
      });
      return job.done;
    }
    function copy(btn) {
      if (!(global.ClipboardItem && navigator.clipboard && navigator.clipboard.write)) { say('This browser cannot copy pictures. Use Download.'); return Promise.resolve(); }
      return blobOf(1, 'png').then(function (r) { return navigator.clipboard.write([new global.ClipboardItem({ 'image/png': r.blob })]); })
        .then(function () { morph(btn, 'Copied'); say('Copied. Paste it anywhere.'); }, function () { say('Copying was not allowed here. Use Download.'); });
    }
    function add(btn) {
      if (!opts.onAdd) return Promise.resolve();
      if (btn) btn.disabled = true;
      return blobOf(st.scale, 'png').then(function (r) {
        if (btn) btn.disabled = false;
        opts.onAdd(r.blob, { name: st.scene.name + ' mockup', w: r.w, h: r.h, scene: st.scene.id });
      }, function (e) { if (btn) btn.disabled = false; say((e && e.message) || 'That did not work. Try again.'); });
    }
    function toStudio(btn) {
      btn.disabled = true;
      blobOf(st.scale, 'png').then(function (r) {
        var rec = { blob: r.blob, meta: { name: fileName('png') }, at: Date.now() };
        var kv = global.LE && global.LE.safe && global.LE.safe.kv;
        if (kv) return kv.set('handoff', rec).then(function () { try { localStorage.setItem('le-handoff-at', String(Date.now())); } catch (e) {} }, function () { throw new Error('This browser cannot pass the picture on. Download it instead.'); });
        return new Promise(function (ok, bad) {
          if (!global.indexedDB) return bad(new Error('This browser cannot pass the picture on. Download it instead.'));
          var req = indexedDB.open('localeditor', 1);
          req.onupgradeneeded = function () { if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv'); };
          req.onerror = function () { bad(req.error); };
          req.onsuccess = function () {
            try {
              var db = req.result, tx = db.transaction('kv', 'readwrite');
              tx.objectStore('kv').put(rec, 'handoff');
              tx.oncomplete = function () { db.close(); try { localStorage.setItem('le-handoff-at', String(Date.now())); } catch (e) {} ok(); };
              tx.onerror = function () { bad(tx.error); };
            } catch (e) { bad(e); }
          };
        });
      }).then(function () { location.assign(root() + 'studio/?from=mockup'); }, function (e) { btn.disabled = false; say(e && e.message ? e.message : 'That could not be passed to the studio.'); });
    }
    function theme() {
      var r = doc.documentElement, dark = r.getAttribute('data-theme') === 'dark';
      r.setAttribute('data-theme', dark ? 'light' : 'dark');
      try { localStorage.setItem('le-theme', dark ? 'light' : 'dark'); } catch (e) {}
    }

    /* ---------- events ---------- */
    var qT = 0;
    on(q, 'input', function () { clearTimeout(qT); qT = setTimeout(function () { st.q = q.value.trim(); library(); }, 80); });
    on(q, 'keydown', function (e) { if (e.key === 'Escape' && q.value) { e.preventDefault(); e.stopPropagation(); q.value = ''; st.q = ''; library(); } });
    on(chips, 'click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      st.device = b.getAttribute('data-v'); chipsSync(); library();
      libList.scrollTop = 0; ui.lib.scrollTop = 0;
    });
    on(srcBox, 'click', function (e) {
      var b = e.target.closest('.mu-src-opt'); if (!b || b.disabled) return;
      useSource(b.getAttribute('data-v'), target());
    });
    on(file, 'change', function () { addFiles(this.files, pickAt); });
    on(bgIn, 'input', function () { var v = this.value; if (!gest) { remember(); gest = true; } editDesigns(function (d) { d.bg = v; }, true); });
    on(bgIn, 'change', function () { gest = false; });
    on(ui.insp, 'input', function (e) {
      var t = e.target; if (!t || t.type !== 'range') return;
      track(t); quick();
      var name = t.getAttribute('data-mu'), v = +t.value;
      if (!gest) { remember(); gest = true; }
      if (name === 'zoom' || name === 'x' || name === 'y') {
        editDesigns(function (d) { d[name] = v; }, true);
      } else if (t.hasAttribute('data-look')) {
        var k = t.getAttribute('data-look'); st.look[k] = v;
        if (fields[name]) fields[name].setValue(String(Math.round(v * 100)));
        if (MOOD_KEYS.indexOf(k) >= 0 && st.look.mood) { st.look.mood = ''; sync(); }   /* a mood moved by hand is no longer that mood */
        schedule(); persist();
      }
    });
    on(sw, 'click', function (e) { var b = e.target.closest('button'); if (!b) return; lookChange(function () { st.look.color = b.getAttribute('data-v'); }); });
    on(lightPick, 'input', function () { var v = this.value.toLowerCase(); if (!gest) { remember(); gest = true; } st.look.color = v; relook(); });
    on(lightPick, 'change', function () { gest = false; });
    on(moods, 'click', function (e) { var b = e.target.closest('button'); if (!b) return; var id = b.getAttribute('data-v'); lookChange(function () { setMood(id); }); say(id === 'natural' ? 'The natural look.' : b.textContent + ' look. Fine-tune it with the sliders under it.'); });
    on(ui.insp, 'change', function (e) { if (e.target && e.target.type === 'range') gest = false; });
    on(ui.insp, 'pointerup', function () { gest = false; });

    /* the picture itself: click an empty surface to add, drag a filled one to move, wheel to zoom */
    var drag = null;
    on(hotLayer, 'pointerdown', function (e) {
      var b = e.target.closest('.mu-spot'); if (!b || e.button) return;
      var i = +b.getAttribute('data-i'), d = st.designs[i];
      if (st.sel !== i) { st.sel = i; if (st.which !== 'all') st.which = i; sync(); }
      if (!d) return;
      var su = st.scene.surfaces[i], lay = M.layout(st.scene, M.frame(st.scene, st.aspect))[i].quad, r = wrap.getBoundingClientRect();
      var px = lay.map(function (p) { return [p[0] * r.width, p[1] * r.height]; });
      drag = { i: i, d: d, x0: e.clientX, y0: e.clientY, sx: d.x || 0, sy: d.y || 0, moved: false,
        ux: [px[1][0] - px[0][0], px[1][1] - px[0][1]], uy: [px[3][0] - px[0][0], px[3][1] - px[0][1]], su: su };
      try { b.setPointerCapture(e.pointerId); } catch (err) {}
    });
    on(hotLayer, 'pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
      if (!drag.moved) { remember(); drag.moved = true; }
      quick();
      var lu = drag.ux[0] * drag.ux[0] + drag.ux[1] * drag.ux[1], lv = drag.uy[0] * drag.uy[0] + drag.uy[1] * drag.uy[1];
      var fu = (dx * drag.ux[0] + dy * drag.ux[1]) / lu, fv = (dx * drag.uy[0] + dy * drag.uy[1]) / lv;   /* fractions of the surface */
      var d = st.designs[drag.i] || drag.d, s = sizeOf(d.image), iw = s.w, ih = s.h, turn = (Math.round((d.turn || 0) / 90) % 2) !== 0;
      if (turn) { var tt = iw; iw = ih; ih = tt; }
      var a = drag.su.aspect, vw = a >= 1 ? 1 : a, vh = a >= 1 ? 1 / a : 1, zoom = d.zoom || 1, dw, dh;
      if (d.fit === 'stretch') { dw = vw * zoom; dh = vh * zoom; }
      else { var k = (d.fit === 'contain' ? Math.min(vw / iw, vh / ih) : Math.max(vw / iw, vh / ih)) * zoom; dw = iw * k; dh = ih * k; }
      var rx = Math.abs(vw - dw) / 2, ry = Math.abs(vh - dh) / 2;
      if (rx > 1e-4) d.x = Math.max(-1, Math.min(1, drag.sx + fu * vw / rx));
      if (ry > 1e-4) d.y = Math.max(-1, Math.min(1, drag.sy + fv * vh / ry));
      sync(); schedule();
    });
    function endDrag() { drag = null; }
    on(hotLayer, 'pointerup', endDrag);
    on(hotLayer, 'pointercancel', endDrag);
    on(hotLayer, 'click', function (e) {
      var b = e.target.closest('.mu-spot'); if (!b) return;
      var i = +b.getAttribute('data-i');
      if (!st.designs[i] || e.detail === 0) pick(i);   /* Enter or Space on a surface chooses a picture for it */
    });
    on(hotLayer, 'wheel', function (e) {
      var b = e.target.closest('.mu-spot'); if (!b) return;
      var d = st.designs[+b.getAttribute('data-i')]; if (!d) return;
      e.preventDefault();
      if (Date.now() - lastWheel > 700) remember();
      lastWheel = Date.now(); quick();
      d.zoom = Math.max(1, Math.min(4, (d.zoom || 1) * (e.deltaY < 0 ? 1.06 : 1 / 1.06)));
      sync(); schedule();
    }, { passive: false });

    /* drop and paste */
    var depth = 0, dropZone = ui.root;
    on(dropZone, 'dragenter', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { depth++; drop.hidden = false; e.preventDefault(); } });
    on(dropZone, 'dragover', function (e) { if (!drop.hidden) e.preventDefault(); });
    on(dropZone, 'dragleave', function () { depth = Math.max(0, depth - 1); if (!depth) drop.hidden = true; });
    on(dropZone, 'drop', function (e) {
      depth = 0; drop.hidden = true;
      if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
      e.preventDefault(); e.stopPropagation();
      var spot = e.target.closest && e.target.closest('.mu-spot');
      addFiles(e.dataTransfer.files, spot ? +spot.getAttribute('data-i') : null);
    });
    /* in the dialog the paste is caught before the Design Studio sees it, so the picture goes on the mockup, not the page */
    on(global, 'paste', function (e) {
      if (dead || !stateEl.isConnected) return;
      var a = doc.activeElement;
      if (embed && a && a !== doc.body && !scope.contains(a)) return;
      var files = e.clipboardData && e.clipboardData.files;
      if (!files || !files.length) return;
      var t = e.target;
      if (t && (t.tagName === 'TEXTAREA' || t.isContentEditable || (t.tagName === 'INPUT' && t.type !== 'range' && t.type !== 'search'))) return;
      e.preventDefault(); e.stopPropagation();
      addFiles(files);
    }, true);
    /* Ctrl/Cmd+Z and Shift+Ctrl/Cmd+Z (or Ctrl+Y) inside the studio; a search box keeps its own text undo */
    on(doc, 'keydown', function (e) {
      if (dead || !stateEl.isConnected) return;
      var t = e.target, mod = e.ctrlKey || e.metaKey, k = (e.key || '').toLowerCase();
      if (!mod || (k !== 'z' && k !== 'y') || e.altKey) return;
      if (embed && t && t !== doc.body && !scope.contains(t)) return;
      if (t && (t.tagName === 'TEXTAREA' || t.isContentEditable || (t.tagName === 'INPUT' && /^(text|search)$/.test(t.type)))) return;
      e.preventDefault(); e.stopPropagation();
      if (k === 'y' || e.shiftKey) redo(); else undo();
    });
    /* the library as a slide-over (medium widths): a press on the picture closes it */
    on(ui.stage, 'pointerdown', function (e) { if (ui.root.classList.contains('lib-open') && !e.target.closest('[data-mu="libbtn"]')) ui.openLib(false); });
    var ro = global.ResizeObserver ? new ResizeObserver(function () { schedule(); }) : null;
    if (ro) ro.observe(view); else on(global, 'resize', schedule);

    /* ---------- start: the person's design (or the sample) already on a scene that suits it ---------- */
    var startSrc = opts.start === 'selection' && getSel ? 'selection' : opts.start && getPage ? 'page' : null;
    var firstP = startSrc ? fromSource(startSrc).catch(function () { return null; }) : Promise.resolve(null);
    var ready = Promise.all([M.manifest(), firstP]).then(function (res) {
      if (dead) return false;
      var m = res[0], d = res[1];
      st.manifest = m;
      if (!m.scenes.length) throw new Error('No scenes are installed.');
      library();
      var qs = new URLSearchParams(embed ? '' : location.search), want = opts.scene || qs.get('scene'), sc = findScene(want);
      if (!sc) {
        sc = findScene(saved.scene);
        if (d && (!sc || ratio(sc.surfaces[0].aspect, aspectOf(d.image)) > 1.6)) sc = bestScene(aspectOf(d.image));
      }
      sc = sc || m.scenes[0];
      st.scene = sc;
      if (d) { st.start = startSrc; place(0, d, startSrc); }
      return setScene(sc.id, { quiet: true, noHist: true }).then(function (ok) {
        if (ok) say(d ? (startSrc === 'selection' ? 'Your selection is on it. Pick any scene, or Shuffle.' : 'Your page is on it. Pick any scene, or Shuffle.') : 'This is a sample. Choose, drop or paste a picture to use your own.');
        return ok;
      });
    }).catch(function (e) {
      stateEl.setAttribute('data-state', 'error');
      say(e && e.message ? e.message : 'The mockup scenes could not be loaded. Check your connection and try again.');
      return false;
    });
    histUi();

    var api = {
      ready: ready,
      state: function () {
        return { scene: st.scene && st.scene.id, sel: st.sel, which: st.which, designs: st.designs.map(function (d) { return d ? { name: d.name, source: d.source, fit: d.fit, zoom: d.zoom, x: d.x, y: d.y, turn: d.turn } : null; }),
          aspect: st.aspect, fmt: st.fmt, scale: st.scale, look: Object.assign({}, st.look), scenes: st.manifest ? st.manifest.scenes.length : 0, undo: hist.undo.length, redo: hist.redo.length, device: st.device, drawMs: cost, light: st.scene ? lightColor() : null };
      },
      setScene: function (id) { return setScene(id); },
      /* change parts of the look by name ({ mode: 'colour', color: '#3b82ff', exposure: 0.2, mood: 'film', ... }) */
      setLook: function (o) {
        o = o || {};
        remember();
        if (o.mood != null) setMood(o.mood);   /* the mood first, then anything else named on top of it */
        var next = readLook(Object.assign({}, st.look, o, { v: 2, mood: st.look.mood }));
        if (o.mood == null && MOOD_KEYS.some(function (k) { return o[k] != null; })) next.mood = '';
        st.look = next;
        relook();
      },
      say: say,
      setDesign: function (i, image, name) { remember(); setDesign(i, tame(image), name); },
      useSource: function (src, which) { return useSource(src, which == null ? 'all' : which); },
      addFiles: addFiles,
      sample: function () { return useSource('sample', 'all'); },
      shuffle: shuffle, undo: undo, redo: redo,
      render: function (scale) { return renderFull(scale); },
      blob: blobOf, download: download, copy: copy, add: add,
      /* every scene of this scene's collection with the same design and look, as one ZIP -> { name, count, failed, blob } */
      collection: function (btn) { return collection(btn || $('collection')); },
      destroy: function () {
        dead = true; if (raf) global.cancelAnimationFrame(raf); clearTimeout(timer); clearTimeout(settleT); clearTimeout(busyT); if (ro) ro.disconnect();
        cleanups.forEach(function (f) { f(); });
        if (!lab && host) { host.innerHTML = ''; host.classList.remove('mu', 'mu-page'); }
      }
    };
    if (!embed) global.LEMockupLab = api;
    return api;
  }

  global.LEMockupStudio = { mount: mount };
  function auto() { var e = doc.getElementById('mu'); if (e && !e.hasAttribute('data-mounted')) { e.setAttribute('data-mounted', ''); mount(e, {}); } }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', auto); else auto();
})(window);

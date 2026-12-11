/* JustEdit studio: Gradient Studio. Background → Gradient opens on "Gradients & generators": 47 grainy looks (mesh,
   blurred blobs, aurora, liquid swirl, chroma stripes, glow on dark, linear, radial, conic), the Waves & shapes generators
   (le-studio-generators.js), then the 134 earlier styles (12 featured, every shape in its own fold) and the classic
   gradients. The editor: shape, a dropdown of 100 palettes plus the brand kit, colours you can add, remove, reorder or take
   from a photo, the shape's controls, warp, grain (amount, size, mono or colour), vignette, mesh points dragged on the
   page, and the outputs (page, layer, fill, PNG, JPG, CSS). Live previews are drawn by the real engine in a worker. A
   gradient is plain data (LE.Scene.richOf, le-objects.js) drawn by le-gradients.js; see docs/FORMAT-DESIGN.md.
   The editor's controls come from le-grad-editor.js (shared with the /gradient-maker/ page): a Linear · Radial · Conic ·
   Mesh switch above every other shape, a stop bar (click to add, drag to move, pull off to remove, keys and touch),
   swatches from the design and the brand kit, an angle dial, and a line that says whether text on it will read well.
   Background → Gradient opened with { edit: true } (studio/?tool=gradient-maker) goes straight to the editor. */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var H = P._hooks = P._hooks || {};
  var CMDS = P._cmds = P._cmds || {};
  if (!LE || !LE.Scene || !LE.Scene.richOf || !LE.gradBoot) return;
  function hook(n, f) { (H[n] = H[n] || []).push(f); }
  function U() { return P._u || {}; }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function clean(s) { return LE.Scene.richOf(s); }
  function engine() { return LE.grad ? Promise.resolve(LE.grad) : LE.gradBoot.load(null); }
  var ICONS = {
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/>',
    shuffle: '<path d="M3 7h3.5c2 0 3.2 1 4.3 2.6l2.4 4.8C14.3 16 15.5 17 17.5 17H21"/><path d="M3 17h3.5c1.4 0 2.4-.5 3.3-1.4"/><path d="M14.2 8.4C15 7.5 16 7 17.5 7H21"/><path d="M18.5 4.5L21 7l-2.5 2.5M18.5 14.5L21 17l-2.5 2.5"/>',
    move: '<path d="M12 3v18M3 12h18"/><path d="M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>',
    chevDown: '<path d="M6 9l6 6 6-6"/>',
    chevLeft: '<path d="M15 6l-6 6 6 6"/>',
    fill: '<path d="M5 11l7-7 7 7-7 7z"/><path d="M19 15s2 2.2 2 3.5a2 2 0 0 1-4 0c0-1.3 2-3.5 2-3.5z"/>',
    dice: '<rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="15" cy="9" r="1.2" fill="currentColor"/><circle cx="9" cy="15" r="1.2" fill="currentColor"/>',
    layer: '<path d="M12 4 3 9l9 5 9-5z"/><path d="m3 14 9 5 9-5"/>',
    code: '<path d="m9 8-4 4 4 4M15 8l4 4-4 4"/>',
    photo: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-4.5 3.5 3 3-2.5 4.5 4"/>'
  };
  function icons(c) { if (c && c.I) Object.keys(ICONS).forEach(function (k) { if (!c.I[k]) c.I[k] = ICONS[k]; }); }
  function reduced() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function rnd() { return 1 + Math.floor(Math.random() * 999998); }

  /* view: the gallery or the editor; mode: what the editor edits (the page, or the fill of ids); target: what a tile tap
     applies to when shapes or text are selected; stype: the studio looks' filter. */
  var ST = { view: 'gallery', mode: 'page', ids: null, target: 'page', palOpen: false, palCat: '', palQ: '', points: false, stype: '', allStudio: false, shapesOpen: false };

  /* ---------- Applying ---------- */
  function fillable(l) { return !!l && !l.locked && ((l.type === 'shape' && l.shape !== 'line' && l.shape !== 'dashed-line') || l.type === 'text'); }
  function selFillable(c) { return (c.sel ? c.sel() : []).map(function (id) { return c.L(id); }).filter(fillable); }
  function bgOf(s) { return { type: 'gradient', kind: 'linear', colors: s.colors.slice(0, 8), angle: Math.round(s.angle), color: s.colors[0], spec: s }; }
  /* The toolbar's colour swatch follows the picture: a tap on a gradient shows the gradient first. */
  var tbDue = false;
  function toolbarSoon(c) {
    if (tbDue) return;
    tbDue = true;
    requestAnimationFrame(function () { setTimeout(function () { tbDue = false; c.renderToolbar(); }, 0); });
  }
  function setPage(c, spec, key) {
    var s = clean(spec);
    if (!s) return null;
    c.scene.setBackground(bgOf(s), key ? { coalesce: key } : null);
    if (!key && c.renderToolbar) toolbarSoon(c);
    return s;
  }
  function setFill(c, ids, spec, key) {
    var s = clean(spec);
    if (!s || !ids || !ids.length) return null;
    var f = { type: 'rich', color: s.colors[0], gradient: s };
    var run = function () { ids.forEach(function (id) { if (c.L(id)) c.scene.update(id, { fill: clone(f) }, key ? { coalesce: key } : null); }); };
    if (c.batch) c.batch(run); else run();
    return s;
  }
  function pageSpec(c) { var bg = c.doc().background; return bg && bg.spec && bg.spec.kind === 'rich' ? bg.spec : null; }
  function fillSpecOf(c) {
    var ids = (ST.ids || []).filter(function (id) { return !!c.L(id); });
    var l = ids.length ? c.L(ids[0]) : null;
    return l && l.fill && l.fill.type === 'rich' ? l.fill.gradient : null;
  }
  function current(c) { return ST.mode === 'fill' ? fillSpecOf(c) : pageSpec(c); }
  function put(c, spec, key) { return ST.mode === 'fill' ? setFill(c, ST.ids, spec, key) : setPage(c, spec, key); }
  function typeName(G, id) { var t = G.type(id); return t ? t.name : 'Gradient'; }
  function paletteName(G, s) { var p = s && s.palette ? G.palette(s.palette) : null; return p ? p.name : 'Custom colours'; }
  /* The size a picture of the gradient is made at: the page, or the layer it fills. */
  function outSize(c) {
    if (ST.mode === 'fill') { var l = (ST.ids || []).map(function (id) { return c.L(id); }).filter(Boolean)[0]; if (l) return { w: Math.round(l.w), h: Math.round(l.h) }; }
    var d = c.doc();
    return { w: Math.round(d.width), h: Math.round(d.height) };
  }

  /* ---------- Pictures: the real engine, in its worker, turned into small cached images ---------- */
  var urls = P._urlCache ? P._urlCache('gradients', 360) : null, memo = {};
  function pic(spec, w, h, wanted) {
    var G = LE.grad, k = G.key(spec) + '|' + [spec.grain, spec.grainSize, spec.noise].join(',') + '|' + w + 'x' + h;
    var hit = urls ? urls.get(k) : memo[k];
    if (hit) return Promise.resolve(hit);
    return G.pixelsAsync(spec, w, h, { wanted: wanted }).then(function (px) {
      return px ? G.pictureUrl(px, w, h).then(function (u) { return u && urls ? urls.set(k, u) : (memo[k] = u); }) : null;
    });
  }
  /* A tile whose turn came after it scrolled away is drawn when it is back on screen. */
  function near(n) { var r = n.getBoundingClientRect(), H = window.innerHeight; return r.width > 0 && r.bottom > -H && r.top < 2 * H; }
  var back = null;
  function again(n, fn) {
    if (!('IntersectionObserver' in window)) { n._now = true; fn(); return; }
    if (!n.isConnected) return;
    if (!back) back = new IntersectionObserver(function (es) { es.forEach(function (e) { if (!e.isIntersecting) return; back.unobserve(e.target); var f = e.target._again; e.target._again = null; if (f) f(); }); });
    n._again = fn;
    back.observe(n);
  }
  function paintArt(node, spec, w, h) {
    if (!node || !spec) return;
    node.classList.add('is-wait');
    pic(spec, w, h, function () { return node._keep || node._now || (node.isConnected && near(node)); }).then(function (u) {
      if (!node.isConnected && !node._keep) return;
      if (u === null) { again(node, function () { paintArt(node, spec, w, h); }); return; }
      node.style.backgroundImage = 'url("' + u + '")';
      node.classList.remove('is-wait');
    }, function () { node.classList.remove('is-wait'); });
  }
  function dpr() { return Math.min(2, window.devicePixelRatio || 1); }
  function aspect(c) { var d = c.doc(); return clamp(d.height / Math.max(1, d.width), 0.5, 1.6); }

  /* ---------- The gallery ---------- */
  P._bgGradients = function (c, host, bg, view, o) {
    icons(c);
    /* studio/?tool=gradient-maker (and the /gradient-maker/ page's hand-off): the editor for the page's gradient, once. */
    if (o && o.edit && !o._editTaken) { o._editTaken = true; if (pageSpec(c)) { ST.view = 'edit'; ST.mode = 'page'; ST.ids = null; } }
    host.appendChild(c.h('<div class="le-load-wait" aria-busy="true"><span class="skel skel-cards"></span></div>'));
    engine().then(function (G) {
      if (!host.isConnected) return;
      host.innerHTML = '';
      if (ST.view === 'edit' && current(c)) editor(c, host, view, G);
      else { ST.view = 'gallery'; gallery(c, host, view, G); }
    }, function () { host.innerHTML = '<p class="sx-note">Gradients did not load. Check your connection and open the tab again.</p>'; });
  };
  function redraw(c) { if (c.S.panel === 'background') c.renderPanel(true); else if (c.S.panel === 'edit') c.renderPanel(true); }
  function openEditor(c, mode, ids) {
    ST.view = 'edit';
    if (mode) { ST.mode = mode; ST.ids = ids || null; }
    if (c.S.panel === 'background' && c.S.panelOpts && c.S.panelOpts.tab === 'gradients') c.renderPanel(true);
    else c.openPanel('background', { tab: 'gradients' });
  }
  function gallery(c, host, view, G) {
    var sel = selFillable(c);
    if (!sel.length) ST.target = 'page';
    if (sel.length) {
      var bar = c.h('<div class="sxg-target" data-le-help="gradients.target"><span class="sxg-target-l">Apply to</span></div>');
      bar.appendChild(c.ui.seg([['page', 'Page', 'background'], ['fill', sel.length > 1 ? sel.length + ' selected' : (sel[0].type === 'text' ? 'Selected text' : 'Selected shape')]], ST.target, function (v) { ST.target = v; }, 'sx-seg-sm sx-seg-fill'));
      host.appendChild(bar);
    }
    var cur = pageSpec(c);
    if (cur) currentCard(c, host, view, G, cur);
    else host.appendChild(c.h('<div class="sxg-intro"><strong>Gradients &amp; generators</strong><p>Grainy gradients, waves and shapes, drawn live at any size. Tap one for the page, tap it again to fine-tune.</p></div>'));
    studioLooks(c, host, view, G);
    if (P._genSection) P._genSection(c, host, view);
    else genStub(c, host, view);
    var feat = c.ui.section('More styles', '<span class="sx-count">' + G.featured.length + '</span>');
    feat.classList.add('sxg-featured');
    feat.setAttribute('data-le-help', 'gradients.featured');
    var fg = c.h('<div class="sxg-grid is-featured" role="list"></div>');
    G.featured.forEach(function (id) { var p = G.preset(id); if (p) fg.appendChild(tile(c, G, p, true)); });
    feat.querySelector('.sx-sec-body').appendChild(fg);
    host.appendChild(feat);
    /* Twelve tiles: drawn straight after the looks above, not when scrolled to, so they are ready on arrival. */
    setTimeout(function () { if (fg.isConnected) lazy(c, fg, true); }, 60);
    var byType = {};
    G.presets.forEach(function (p) { (byType[p.type] = byType[p.type] || []).push(p); });
    var folds = c.h('<div class="sxg-folds"></div>');
    G.types.forEach(function (t) {
      var list = byType[t.id] || [];
      if (!list.length) return;
      var d = c.h('<details class="le-fold sxg-fold" data-le-fold="gradients-' + t.id + '" data-le-count="' + list.length + '" data-le-help="gradients.type.' + t.id + '"><summary><span class="le-fold-t">' + c.esc(t.name) + '</span></summary><div class="sxg-grid" role="list"></div></details>');
      var g = d.querySelector('.sxg-grid');
      if (cur && cur.type === t.id && !/^st-/.test(cur.id || '')) d.open = true;
      d.addEventListener('toggle', function () { if (d.open && !g.children.length) fillFold(); });
      function fillFold() { list.forEach(function (p) { g.appendChild(tile(c, G, p, false)); }); lazy(c, g); }
      if (d.open) fillFold();
      folds.appendChild(d);
    });
    host.appendChild(folds);
    view.sync.push(function () { markOn(c, host); });
    markOn(c, host);
  }
  /* The grainy looks: filter chips by shape, eight to start with, all of them a tap away. */
  function studioLooks(c, host, view, G) {
    var list = G.studioPresets || [];
    var sec = c.ui.section('Grainy gradients', '<span class="sx-count">' + list.length + '</span>');
    sec.classList.add('sxs-looks');
    sec.setAttribute('data-le-help', 'gradients.studio');
    var body = sec.querySelector('.sx-sec-body');
    var chips = c.h('<div class="sx-chips is-scroll sxs-chips" role="toolbar" aria-label="Gradient shapes" data-le-help="gradients.studio.filter"></div>');
    var kinds = [['', 'All']].concat(G.studioTypes.map(function (t) { return [t.id, ({ mesh: 'Mesh', blobs: 'Blobs', aurora: 'Aurora', swirl: 'Swirl', stripes: 'Stripes', spot: 'Glow', linear: 'Linear', radial: 'Radial', conic: 'Conic' })[t.id] || t.name]; }));
    kinds.forEach(function (k) {
      var b = c.h('<button type="button" class="sx-chip" aria-pressed="' + (k[0] === ST.stype) + '">' + c.esc(k[1]) + '</button>');
      b.onclick = function () { ST.stype = k[0]; chips.querySelectorAll('.sx-chip').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); draw(); };
      chips.appendChild(b);
    });
    body.appendChild(chips);
    /* A phone has no right-click: there it is press and hold (the tiles listen for it, below). */
    var touchy = (c.isPhone && c.isPhone()) || (window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches);
    body.appendChild(c.h('<p class="sxg-hint">' + (touchy ? 'Press and hold a gradient to add it as a shape.' : 'Right-click a gradient, or press the menu key, to add it as a shape.') + '</p>'));
    var grid = c.h('<div class="sxs-grid" role="list"></div>');
    body.appendChild(grid);
    var more = c.h('<button type="button" class="btn btn-ghost btn-sm sxs-more" data-le-help="gradients.studio"></button>');
    body.appendChild(more);
    function draw() {
      grid.innerHTML = '';
      var items = list.filter(function (p) { return !ST.stype || p.type === ST.stype; });
      if (!ST.stype && !ST.allStudio && !(c.isPhone && c.isPhone())) {
        var feat = items.filter(function (p) { return p.featured; });
        items = feat.concat(items.filter(function (p) { return !p.featured; })).slice(0, 9);
      }
      items.forEach(function (p) { var t = tile(c, G, p, false, true); grid.appendChild(t); });
      more.hidden = !!ST.stype;
      more.textContent = ST.allStudio ? 'Show fewer' : 'Show all ' + list.length;
      lazy(c, grid);
      markOn(c, host);
    }
    more.onclick = function () { ST.allStudio = !ST.allStudio; draw(); };
    draw();
    host.appendChild(sec);
  }
  /* Until the generators arrive: a skeleton row that fills itself. */
  function genStub(c, host, view) {
    var M = LE.modules;
    var box = c.h('<div class="sxs-gen-wait"><div class="le-load-wait" aria-busy="true"><span class="skel skel-cards"></span></div></div>');
    host.appendChild(box);
    if (!M || !M.need) { box.remove(); return; }
    M.need('generators').then(function () {
      if (!box.isConnected || !P._genSection) return;
      var tmp = document.createElement('div');
      P._genSection(c, tmp, view);
      while (tmp.firstChild) box.parentNode.insertBefore(tmp.firstChild, box);
      box.remove();
    }, function () { box.innerHTML = '<p class="sx-note">Waves &amp; shapes did not load. Check your connection and open the tab again.</p>'; });
  }
  function tile(c, G, p, big, studio) {
    var tname = typeName(G, p.type);
    var t = c.h('<button type="button" class="sxg-tile' + (big ? ' is-big' : '') + (studio ? ' is-studio' : '') + '" role="listitem" data-id="' + c.esc(p.id) + '" data-lazy="1" data-le-help="gradients.type.' + p.type + '" data-le-help-at="none"><i class="sxg-art" aria-hidden="true"></i><span class="sxg-meta"><span class="sxg-name"></span><small></small></span><span class="sxg-edit" aria-hidden="true">' + c.ic('edit') + '<span>Edit</span></span></button>');
    t.querySelector('.sxg-name').textContent = p.name;
    t.querySelector('small').textContent = tname;
    t.setAttribute('aria-label', p.name + ', ' + tname + ' gradient');
    t._p = p;
    t._big = big;
    t._studio = !!studio;
    /* Press and hold opens the same menu as right-click. iPhone Safari sends no contextmenu for a long press, so a held
       finger is timed here; where the browser does send one (Android), whichever comes first opens it and the other is dropped. */
    var hold = 0, held = 0, hx = 0, hy = 0;
    var drop = function () { clearTimeout(hold); hold = 0; };
    t.onclick = function (e) { if (Date.now() - held < 900) { if (e) e.preventDefault(); return; } pick(c, G, p); };
    t.addEventListener('contextmenu', function (e) { e.preventDefault(); drop(); if (Date.now() - held < 900) return; held = e.pointerType === 'touch' || e.button === 0 ? Date.now() : 0; presetMenu(c, G, p, t); });
    t.addEventListener('touchstart', function (e) {
      drop(); if (e.touches.length !== 1) return;
      hx = e.touches[0].clientX; hy = e.touches[0].clientY;
      hold = setTimeout(function () { hold = 0; if (!t.isConnected || Date.now() - held < 900) return; held = Date.now(); presetMenu(c, G, p, t); }, 550);
    }, { passive: true });
    t.addEventListener('touchmove', function (e) { var p0 = e.touches[0]; if (p0 && Math.abs(p0.clientX - hx) + Math.abs(p0.clientY - hy) > 12) drop(); }, { passive: true });
    t.addEventListener('touchend', drop); t.addEventListener('touchcancel', drop);
    return t;
  }
  function lazy(c, grid, now) {
    var paint = function (n) {
      if (!n._p) return;
      var r = n.querySelector('.sxg-art'), k = dpr(), w = n._big ? 168 : 150, hh = n._studio ? w * aspect(c) : w * 0.75;
      if (n._studio) r.style.aspectRatio = '1 / ' + aspect(c).toFixed(3);
      /* No more pixels than the tile shows. */
      var cw = r.clientWidth;
      if (cw && cw < w) { hh = hh * cw / w; w = cw; }
      if (now) r._now = true;
      paintArt(r, n._p.spec, Math.round(w * k), Math.round(hh * k));
    };
    if (c.ui.lazy && !now) c.ui.lazy(grid, paint); else [].forEach.call(grid.querySelectorAll('[data-lazy]'), paint);
  }
  function markOn(c, host) {
    var cur = pageSpec(c);
    var id = ST.target === 'fill' ? null : cur && cur.id;
    host.querySelectorAll('.sxg-tile').forEach(function (t) { t.setAttribute('aria-pressed', String(!!id && t.getAttribute('data-id') === id)); });
  }
  function pick(c, G, p, page) {
    var sel = selFillable(c);
    if (!page && ST.target === 'fill' && sel.length) {
      var ids = sel.map(function (l) { return l.id; });
      var was = (sel[0].fill && sel[0].fill.type === 'rich' && sel[0].fill.gradient && sel[0].fill.gradient.id) || '';
      if (was === p.id) { openEditor(c, 'fill', ids); return; }
      setFill(c, ids, p.spec);
      ST.mode = 'fill'; ST.ids = ids;
      c.toast(p.name + ' fills ' + (ids.length > 1 ? ids.length + ' layers' : 'the ' + (sel[0].type === 'text' ? 'text' : 'shape')), { action: { label: 'Edit', fn: function () { openEditor(c, 'fill', ids); } } });
      return;
    }
    var cur = pageSpec(c);
    if (!page && cur && cur.id === p.id) { openEditor(c, 'page'); return; }
    ST.mode = 'page'; ST.ids = null;
    setPage(c, p.spec);
    document.querySelectorAll('#sx-panel-body .sxg-tile').forEach(function (t) { t.setAttribute('aria-pressed', String(t.getAttribute('data-id') === p.id)); });
  }
  function currentCard(c, host, view, G, cur) {
    var card = c.h('<div class="sx-card sxg-cur"><span class="sxg-cur-art" aria-hidden="true"></span><span class="sxg-cur-txt"><span class="sx-eyebrow">On the page</span><strong></strong><small></small></span></div>');
    var ed = U().btn(c, 'Edit', 'edit', 'btn btn-gold btn-sm sxg-cur-edit', function () { openEditor(c, 'page'); });
    ed.setAttribute('data-le-help', 'gradients.edit');
    card.appendChild(ed);
    var sh = U().btn(c, 'Add as a shape', 'plus', 'btn btn-ghost btn-sm sxg-cur-shape', function () { var s = pageSpec(c); if (s) addShape(c, s, {}); });
    sh.setAttribute('data-le-help', 'gradients.asShape');
    card.appendChild(sh);
    function info(s) {
      card.querySelector('strong').textContent = s.name || typeName(G, s.type);
      card.querySelector('small').textContent = typeName(G, s.type) + ' · ' + paletteName(G, s);
      paintArt(card.querySelector('.sxg-cur-art'), s, 112, 112);
    }
    info(cur);
    host.appendChild(card);
    var t = 0;
    view.sync.push(function (bg) { if (!bg || !bg.spec || bg.spec.kind !== 'rich') return; clearTimeout(t); t = setTimeout(function () { if (card.isConnected) info(bg.spec); }, 160); });
  }

  /* ---------- Colours: a row of swatches to change, drag to reorder, remove, add; shared with the generators ---------- */
  /* o: { get() → colours, set(colours, key), min, max, first (label of colour 1, e.g. "Backdrop"), help, drag(on) } */
  P._colorRow = function (c, o) {
    icons(c);
    var row = c.h('<div class="sxc-row" role="list"></div>');
    if (o.help) row.setAttribute('data-le-help', o.help);
    var min = o.min || 2, max = o.max || 6;
    function label(i, col) { return (i === 0 && o.first ? o.first : 'Colour ' + (i + 1)) + ', ' + col; }
    function draw() {
      var cols = o.get() || [];
      row.innerHTML = '';
      cols.forEach(function (col, i) {
        var chip = c.h('<span class="sxc-chip" role="listitem"><button type="button" class="sxg-col sxc-sw"><i></i></button>' + (cols.length > min ? '<button type="button" class="sxc-x" tabindex="-1">' + c.ic('x') + '</button>' : '') + '</span>');
        var sw = chip.querySelector('.sxc-sw');
        sw.querySelector('i').style.background = col;
        sw.setAttribute('aria-label', label(i, col) + '. Enter to change, Alt and arrow keys to move, Delete to remove.');
        if (i === 0 && o.first) chip.classList.add('is-first');
        var x = chip.querySelector('.sxc-x');
        if (x) { x.setAttribute('aria-label', 'Remove ' + label(i, col)); x.onclick = function (e) { e.stopPropagation(); remove(i); }; }
        sw.onclick = function () { if (sw._dragged) { sw._dragged = false; return; } edit(i, sw); };
        sw.addEventListener('keydown', function (e) {
          if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); move(i, i + (e.key === 'ArrowLeft' ? -1 : 1), true); }
          else if ((e.key === 'Delete' || e.key === 'Backspace') && cols.length > min) { e.preventDefault(); remove(i); }
        });
        dragger(sw, chip, i);
        row.appendChild(chip);
      });
      if (cols.length < max) {
        var add = c.h('<button type="button" class="sxc-add" aria-label="Add a colour" title="Add a colour">' + c.ic('plus') + '</button>');
        add.onclick = function () {
          var cur = (o.get() || []).slice(), a = cur[cur.length - 1] || '#ffffff', b = cur[Math.max(0, cur.length - 2)] || a;
          var mixed = LE.gen && LE.gen.mix ? LE.gen.mix(a, b === a ? '#ffffff' : b, 0.5) : a;
          cur.push(mixed);
          o.set(cur, null);
          draw();
          var last = row.querySelectorAll('.sxc-sw');
          if (last.length) { var n = last[last.length - 1]; try { n.focus({ preventScroll: true }); } catch (e) {} edit(cur.length - 1, n); }
        };
        row.appendChild(add);
      }
    }
    function remove(i) { var cur = (o.get() || []).slice(); if (cur.length <= min) return; cur.splice(i, 1); o.set(cur, null); draw(); }
    function move(i, j, focus) {
      var cur = (o.get() || []).slice();
      if (j < 0 || j >= cur.length || i === j) return;
      var x = cur.splice(i, 1)[0]; cur.splice(j, 0, x);
      o.set(cur, null); draw();
      if (focus) { var n = row.querySelectorAll('.sxc-sw')[j]; if (n) n.focus(); }
    }
    function edit(i, anchor) {
      var cur = (o.get() || []).slice(), pop = P._colorPop || function (cc, a, oo) { cc.colorPop(a, oo); };
      pop(c, anchor, { value: cur[i], title: i === 0 && o.first ? o.first : 'Colour ' + (i + 1), onChange: function (v, key) {
        if (typeof v !== 'string') return;
        var now = (o.get() || []).slice();
        now[i] = v;
        anchor.querySelector('i').style.background = v;
        o.set(now, key || null);
      } });
    }
    /* Drag a swatch sideways to reorder (one undo step); a tap without moving opens the colour picker. */
    function dragger(sw, chip, i) {
      var st = null;
      sw.addEventListener('pointerdown', function (e) {
        if (e.button) return;
        st = { x: e.clientX, id: e.pointerId, on: false, to: i, mids: [].map.call(row.querySelectorAll('.sxc-chip'), function (n) { var r = n.getBoundingClientRect(); return r.left + r.width / 2; }) };
      });
      sw.addEventListener('pointermove', function (e) {
        if (!st || e.pointerId !== st.id) return;
        var dx = e.clientX - st.x;
        if (!st.on && Math.abs(dx) < 7) return;
        if (!st.on) { st.on = true; try { sw.setPointerCapture(e.pointerId); } catch (err) {} chip.classList.add('is-drag'); }
        chip.style.transform = 'translateX(' + dx + 'px)';
        var x = st.mids[i] + dx;
        st.to = clamp(st.mids.filter(function (m, k) { return k !== i && x > m; }).length, 0, st.mids.length - 1);
      });
      function up() {
        if (!st) return;
        var s = st; st = null;
        chip.style.transform = ''; chip.classList.remove('is-drag');
        if (s.on) { sw._dragged = true; setTimeout(function () { sw._dragged = false; }, 0); if (s.to !== i) move(i, s.to); }
      }
      sw.addEventListener('pointerup', up);
      sw.addEventListener('pointercancel', up);
    }
    row._sync = draw;
    draw();
    return row;
  };

  /* Colours from a photo: the selected or first photo on the page (or the page's photo), else one picked from this device
     (read here, never uploaded). Clustered in OKLab-ish RGB, darkest first. */
  function photoSource(c) {
    var sel = (c.sel ? c.sel() : []).map(function (id) { return c.L(id); }).filter(function (l) { return l && l.type === 'image' && l.src; });
    var any = c.doc().layers.filter(function (l) { return l.type === 'image' && l.src; });
    var bg = c.doc().background;
    return (sel[0] && sel[0].src) || (any[0] && any[0].src) || (bg && bg.type === 'image' && bg.src) || null;
  }
  function loadImg(url) { return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = rej; im.src = url; }); }
  function cluster(img, n) {
    var S = 56, cv = document.createElement('canvas'), w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = S / Math.max(w, h);
    cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
    var x = cv.getContext('2d');
    x.drawImage(img, 0, 0, cv.width, cv.height);
    var d = x.getImageData(0, 0, cv.width, cv.height).data, px = [];
    for (var i = 0; i < d.length; i += 4) if (d[i + 3] > 200) px.push([d[i], d[i + 1], d[i + 2]]);
    if (!px.length) return [];
    function dist(a, b) { var r = a[0] - b[0], g = a[1] - b[1], bl = a[2] - b[2]; return r * r * 0.3 + g * g * 0.59 + bl * bl * 0.11; }
    var C = [px[Math.floor(px.length / 2)].slice()];
    while (C.length < n) {
      var best = null, bd = -1;
      for (var p = 0; p < px.length; p += 3) { var m = Infinity; C.forEach(function (cc) { m = Math.min(m, dist(px[p], cc)); }); if (m > bd) { bd = m; best = px[p]; } }
      C.push(best.slice());
    }
    for (var it = 0; it < 8; it++) {
      var acc = C.map(function () { return [0, 0, 0, 0]; });
      px.forEach(function (q) { var bi = 0, b = Infinity; C.forEach(function (cc, j) { var dd = dist(q, cc); if (dd < b) { b = dd; bi = j; } }); acc[bi][0] += q[0]; acc[bi][1] += q[1]; acc[bi][2] += q[2]; acc[bi][3]++; });
      C = acc.map(function (a, j) { return a[3] ? [a[0] / a[3], a[1] / a[3], a[2] / a[3]] : C[j]; });
    }
    function hx(v) { return ('0' + Math.round(clamp(v, 0, 255)).toString(16)).slice(-2); }
    return C.sort(function (a, b) { return (a[0] * 0.3 + a[1] * 0.59 + a[2] * 0.11) - (b[0] * 0.3 + b[1] * 0.59 + b[2] * 0.11); }).map(function (q) { return '#' + hx(q[0]) + hx(q[1]) + hx(q[2]); });
  }
  P._photoColors = function (c, n) {
    var src = photoSource(c);
    var from = src ? (c.thumbUrl ? c.thumbUrl(src) : Promise.resolve('')).then(function (u) { if (!u) throw new Error('no photo'); return loadImg(u); }) : new Promise(function (res, rej) {
      var inp = document.createElement('input');
      inp.type = 'file'; inp.accept = 'image/*';
      inp.onchange = function () { var f = inp.files && inp.files[0]; if (!f) { rej(new Error('none')); return; } var u = URL.createObjectURL(f); loadImg(u).then(function (im) { setTimeout(function () { URL.revokeObjectURL(u); }, 1000); res(im); }, rej); };
      inp.click();
    });
    return from.then(function (img) { return cluster(img, clamp(n || 5, 2, 6)); });
  };
  var kitCache = null;
  function kitColors() {
    if (kitCache) return Promise.resolve(kitCache);
    var p = LE.project && LE.project.brandKit ? LE.project.brandKit() : Promise.resolve(null);
    return Promise.resolve(p).then(function (k) { kitCache = (k && Array.isArray(k.colors) ? k.colors : []).filter(function (x) { return typeof x === 'string'; }).slice(0, 9); return kitCache; }, function () { return []; });
  }
  P._kitColors = function () { kitCache = null; return kitColors(); };
  /* Swatches for the stop bar: the colours already in the design (layers, text, a plain page colour), the brand kit,
     then recently used colours. Hex only, no repeats, 16 at most. */
  function designColors(c) {
    var out = [], seen = {};
    function add(v) {
      if (typeof v !== 'string') return;
      var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v.trim());
      if (!m) return;
      var x = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
      x = '#' + x.toUpperCase();
      if (!seen[x]) { seen[x] = 1; out.push(x); }
    }
    var d = c.doc();
    (d.layers || []).forEach(function (l) {
      if (!l || l.hidden) return;
      var f = l.fill;
      if (typeof f === 'string') add(f);
      else if (f && f.type !== 'rich') { add(f.color); if (Array.isArray(f.colors)) f.colors.forEach(add); }
      add(l.color);
      if (l.stroke) add(typeof l.stroke === 'string' ? l.stroke : l.stroke.color);
    });
    var bg = d.background;
    if (bg && !bg.spec) add(bg.color);
    return kitColors().then(function (kit) { return kit; }, function () { return []; }).then(function (kit) {
      kit.forEach(add);
      ((c.S && c.S.recentColors) || []).forEach(add);
      return out.slice(0, 16);
    });
  }

  /* ---------- The editor ---------- */
  var SL = {
    angle: [0, 360, 1, '°', 1], spread: [0, 100, 1, '%', 100], soft: [0, 100, 1, '%', 100], scale: [25, 400, 5, '%', 100],
    warp: [0, 100, 1, '%', 100], grain: [0, 100, 1, '%', 100], grainSize: [50, 400, 10, '%', 100], vignette: [0, 100, 1, '%', 100]
  };
  function valOf(G, x, k) {
    var t = G.type(x.type) || { defaults: {} }, d = t.defaults;
    if (k === 'angle') return ((Math.round(x.angle == null ? d.angle || 0 : x.angle) % 360) + 360) % 360;
    var v = x[k] != null ? x[k] : k === 'grainSize' ? 1 : d[k] != null ? d[k] : 0;
    return Math.round(v * SL[k][4]);
  }
  function editor(c, host, view, G, inEdit) {
    var top = c.h('<div class="sxg-ed-top"><button type="button" class="sxg-back" data-le-help="gradients.back" data-le-help-at="none">' + c.ic('chevLeft') + '<span>All gradients</span></button><span class="sxg-ed-what"></span></div>');
    top.querySelector('.sxg-ed-what').textContent = ST.mode === 'fill' ? (ST.ids && ST.ids.length > 1 ? ST.ids.length + ' layers' : 'Layer fill') : 'Page background';
    top.querySelector('.sxg-back').onclick = function () { ST.view = 'gallery'; points(c, false); if (inEdit) c.openPanel('background', { tab: 'gradients' }); else redraw(c); };
    host.appendChild(top);
    var s = clone(current(c));
    var head = c.h('<div class="sx-card sxg-head"><span class="sxg-cur-art" aria-hidden="true"></span><span class="sxg-cur-txt"><strong></strong><small></small></span></div>');
    var shuffle = c.h('<button type="button" class="sx-iconbtn sxg-shuffle has-label" aria-label="Shuffle: a new look" title="Shuffle: a new look" data-le-help="gradients.shuffle" data-le-help-at="none">' + c.ic('shuffle') + '<span>Shuffle</span></button>');
    shuffle.onclick = function () {
      var n = G.shuffle(current(c), rnd());
      if (ST.mode === 'fill') n.name = 'Shuffled';
      put(c, n);
    };
    head.appendChild(shuffle);
    host.appendChild(head);
    function headInfo(x) {
      head.querySelector('strong').textContent = x.name || typeName(G, x.type);
      head.querySelector('small').textContent = typeName(G, x.type) + ' · ' + paletteName(G, x);
      paintArt(head.querySelector('.sxg-cur-art'), x, 112, 112);
    }
    headInfo(s);
    var GE = window.LEGradEditor;
    /* Will text on it read well? Worked out on the real render, said in plain words, with "Aa" samples on the gradient. */
    var read = GE ? GE.readable({ G: G }) : null;
    if (read) { read.el.classList.add('sxg-read'); read.el.setAttribute('data-le-help', 'gradients.readable'); host.appendChild(read.el); read.update(s); }

    /* Shape: Linear · Radial · Conic · Mesh as a switch; every shape (the studio's nine, then the earlier styles, each drawn
       in the current colours) in a fold below it, open when the gradient is one of those. */
    var MAIN = [['linear', 'Linear'], ['radial', 'Radial'], ['conic', 'Conic'], ['mesh', 'Mesh']];
    function isMain(id) { return MAIN.some(function (m) { return m[0] === id; }); }
    var shapeSec = c.ui.section('Shape');
    shapeSec.setAttribute('data-le-help', 'gradients.shape');
    var sbody = shapeSec.querySelector('.sx-sec-body');
    var tsw = GE ? GE.typeSwitch({ value: s.type, items: MAIN, label: 'Gradient type', onChange: function (id) { var cur = current(c); if (cur && cur.type !== id) put(c, G.withType(cur, id)); } }) : null;
    if (tsw) { tsw.el.classList.add('sxg-switch'); sbody.appendChild(tsw.el); }
    var fold = c.h('<details class="sxg-shapes"><summary><span>All shapes</span><span class="sx-count"></span>' + c.ic('chevDown') + '</summary></details>');
    var types = c.h('<div class="sxg-types" role="radiogroup" aria-label="Gradient shape"></div>');
    var studioIds = (G.studioTypes || []).map(function (t) { return t.id; });
    var order = (G.studioTypes || []).concat(G.types.filter(function (t) { return studioIds.indexOf(t.id) < 0; }));
    order.forEach(function (t, i) {
      if (i === studioIds.length && studioIds.length) types.appendChild(c.h('<span class="sxg-types-sep" aria-hidden="true"></span>'));
      var b = c.h('<button type="button" class="sxg-type" role="radio" data-type="' + t.id + '" data-le-help="gradients.type.' + t.id + '" data-le-help-at="none"><i class="sxg-art" aria-hidden="true"></i><span></span></button>');
      b.querySelector('span').textContent = t.name;
      b.setAttribute('aria-label', t.name);
      b.onclick = function () { var cur = current(c); if (cur.type === t.id) return; put(c, G.withType(cur, t.id)); };
      types.appendChild(b);
    });
    fold.querySelector('.sx-count').textContent = order.length;
    fold.appendChild(types);
    var arrange = c.h('<button type="button" class="sx-chip sxg-rearrange" data-le-help="gradients.rearrange">' + c.ic('dice') + '<span>New arrangement</span></button>');
    arrange.onclick = function () { var n = clone(current(c)); n.seed = rnd(); delete n.points; delete n.id; put(c, n); };
    sbody.appendChild(fold);
    sbody.appendChild(arrange);
    host.appendChild(shapeSec);
    function paintTypes(x) {
      types.querySelectorAll('.sxg-type').forEach(function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-type') === x.type)); });
      if (!fold.open) return;
      var k = dpr();
      types.querySelectorAll('.sxg-type').forEach(function (b) {
        var id = b.getAttribute('data-type');
        var v = G.withType(x, id);
        if (id === x.type) v = x;
        paintArt(b.querySelector('.sxg-art'), v, Math.round(76 * k), Math.round(57 * k));
      });
      /* The chosen shape is in view in the row (a hand-over or a preset can pick one far along it), without moving the panel. */
      requestAnimationFrame(function () {
        var on = types.querySelector('.sxg-type[aria-checked="true"]');
        if (!on || types.scrollWidth <= types.clientWidth) return;
        var r = on.getBoundingClientRect(), box = types.getBoundingClientRect();
        if (r.left < box.left || r.right > box.right) types.scrollLeft += (r.left + r.width / 2) - (box.left + box.width / 2);
      });
    }
    fold.open = !tsw || ST.shapesOpen || !isMain(s.type);
    fold.addEventListener('toggle', function () { ST.shapesOpen = fold.open; if (fold.open) paintTypes(current(c) || s); });
    paintTypes(s);

    /* Colours: the stop bar (click to add the colour under the pointer, drag to move, pull off to remove; the shapes that
       ignore positions keep even slots and drag to reorder), swatches from the design, then the quick actions. */
    var colSec = c.ui.section('Colours');
    colSec.setAttribute('data-le-help', 'gradients.colors');
    var cols = c.h('<div class="sxg-cols"></div>');
    var SLOTS = ['mesh', 'aurora', 'liquid', 'orbs', 'ribbons', 'blobs', 'stripes', 'spot'];
    var gk = 0, live = false, pk = null, bar = null, row = null;
    /* The bar's colours and stops on top of the gradient as it is now (an angle or slider change since is kept). */
    function merged(x) {
      var now = current(c), cur = clone(now);
      if (!cur || !x || !x.colors) return null;
      cur.colors = x.colors.slice();
      if (Array.isArray(x.stops)) cur.stops = x.stops.slice(); else delete cur.stops;
      if (Array.isArray(cur.points)) cur.points.forEach(function (q, k) { q.color = cur.colors[k % cur.colors.length]; });
      if (cur.colors.join() !== now.colors.join()) delete cur.palette;
      return cur;
    }
    function makeBar(x) {
      return GE.stopBar({
        G: G, spec: x, max: 9, slots: SLOTS.indexOf(x.type) >= 0,
        onInput: function (n) { if (!live) { live = true; gk++; } G.drag(true); put(c, merged(n), 'gstop' + gk); },
        onCommit: function (n) { var k = pk ? 'gpick' + pk : live ? 'gstop' + gk : null; live = false; pk = null; G.drag(false); put(c, merged(n), k); },
        pickColor: function (anchor, value, cb) {
          var pop = P._colorPop || function (cc, a, oo) { cc.colorPop(a, oo); };
          pop(c, anchor, { value: value, title: 'Colour', onChange: function (v, key) { if (typeof v !== 'string') return; pk = key || null; cb(v, false); } });
        }
      });
    }
    var sw = null;
    if (GE) {
      bar = makeBar(s);
      bar.el.setAttribute('data-le-help', 'gradients.stops');
      cols.appendChild(bar.el);
      sw = GE.swatches({ label: 'From your design: tap for the selected colour, or drag onto the bar', colors: [], onPick: function (col) { if (bar) bar.apply(col); }, dropTarget: function () { return bar; } });
      sw.el.hidden = true;
      cols.appendChild(sw.el);
      /* A design with no colours of its own yet gets a few basics, so a swatch is always one tap away. */
      designColors(c).then(function (list) {
        var basics = !list.length;
        if (basics) list = ['#FFFFFF', '#111113', '#FF5E7E', '#FFB36B', '#FFE27A', '#6EE7B7', '#38BDF8', '#7A3CFF'];
        sw.el.querySelector('.lge-sw-l').textContent = basics ? 'Tap a colour for the selected stop, or drag it onto the bar' : 'From your design: tap for the selected colour, or drag onto the bar';
        sw.set(list); sw.el.hidden = false;
      });
    } else {
      row = P._colorRow(c, {
        get: function () { var x = current(c); return x ? x.colors.slice() : []; }, min: 2, max: 6, help: 'gradients.colors',
        set: function (list, key) { put(c, G.withPalette(current(c), list, null), key ? 'gcol' + key : null); }
      });
      cols.appendChild(row);
    }
    var acts = c.h('<div class="sx-chips sxg-col-acts"></div>');
    function act(label, icon, help, fn) { var b = c.h('<button type="button" class="sx-chip" data-le-help="' + help + '" data-le-help-at="none">' + c.ic(icon) + '<span>' + c.esc(label) + '</span></button>'); b.onclick = fn; acts.appendChild(b); return b; }
    act('Random colours', 'dice', 'gradients.randomColors', function () { put(c, G.randomColors(current(c), rnd())); });
    act('From my photo', 'photo', 'gradients.fromPhoto', function () {
      P._photoColors(c, clamp(current(c).colors.length, 3, 6)).then(function (list) { if (list.length >= 2) { put(c, G.withPalette(current(c), list, null)); c.toast('Colours taken from your photo'); } }, function () { c.toast('Add a photo to the page first, or pick one from this device.'); });
    });
    act('Brand colours', 'brand', 'gradients.brand', function () {
      P._kitColors().then(function (kit) {
        if (kit.length < 2) { c.toast('Add two or more colours to your brand kit first.', { action: { label: 'Brand kit', fn: function () { c.openPanel('brand'); } } }); return; }
        put(c, G.withPalette(current(c), kit.slice(0, 6), null));
      });
    });
    /* Reverse: the colours run the other way, their stops mirrored (a stop at 20% moves to 80%). */
    act('Reverse', 'swap', 'gradients.reverse', function () {
      var cur = current(c);
      if (G.reverse) { put(c, G.reverse(cur)); return; }
      var n = clone(cur); n.colors.reverse(); if (Array.isArray(n.points)) n.points.forEach(function (p, j) { p.color = n.colors[j % n.colors.length]; }); delete n.palette; put(c, n);
    });
    cols.appendChild(acts);
    colSec.querySelector('.sx-sec-body').appendChild(cols);
    host.appendChild(colSec);
    function drawCols(x) {
      if (row) { row._sync(); return; }
      if (!bar) return;
      var slots = SLOTS.indexOf(x.type) >= 0;
      if (slots !== bar.el.classList.contains('is-slots')) {
        var keep = bar.selected(), nb = makeBar(x);
        nb.el.setAttribute('data-le-help', 'gradients.stops');
        bar.el.replaceWith(nb.el); bar = nb;
        bar.select(Math.min(keep, x.colors.length - 1));
      } else bar.set(x);
    }

    /* Palette: the dropdown. */
    var palSec = c.ui.section('Palette', '<span class="sx-count">' + G.palettes.length + '</span>');
    var pal = palettePicker(c, G, function () { return current(c); }, function (colors, id) { put(c, G.withPalette(current(c), colors, id)); });
    palSec.querySelector('.sx-sec-body').appendChild(pal);
    host.appendChild(palSec);

    /* Controls: the type's own names for them, then warp. */
    var adj = c.ui.section('Adjust');
    var ab = adj.querySelector('.sx-sec-body');
    host.appendChild(adj);
    var fin = c.ui.section('Grain & finish');
    fin.setAttribute('data-le-help', 'gradients.grain');
    var fb = fin.querySelector('.sx-sec-body');
    host.appendChild(fin);
    var sliders = {};
    var ak = 0, alive = false;
    function slider(k, label, parent) {
      var d = SL[k], x = current(c), t = G.type(x.type);
      /* The angle: a dial you drag round (snaps to the 45 degree marks), quick directions, or a number. */
      if (k === 'angle' && GE) {
        var wrap = c.h('<div class="sxg-dial" data-le-help="gradients.control.angle"></div>');
        var dl = GE.angleDial({ value: valOf(G, x, 'angle'), label: label,
          onInput: function (v) { if (!alive) { alive = true; ak++; } var cur = clone(current(c)); cur.angle = v; G.drag(true); put(c, cur, 'gangle' + ak); },
          onCommit: function (v) { var cur = clone(current(c)); cur.angle = v; G.drag(false); put(c, cur, alive ? 'gangle' + ak : null); alive = false; } });
        wrap.appendChild(dl.el);
        parent.appendChild(wrap);
        sliders[k] = { set: dl.set };
        return;
      }
      var dflt = k === 'angle' ? (t.defaults.angle || 0) : k === 'grainSize' ? 100 : k === 'grain' ? Math.round((t.defaults.grain || 0) * 100) : Math.round((t.defaults[k] || 0) * d[4]);
      var n = c.ui.slider({
        label: label, min: d[0], max: d[1], step: d[2], value: valOf(G, x, k), reset: dflt, fmt: function (v) { return v + d[3]; },
        onInput: function (v, key) { var cur = clone(current(c)); cur[k] = k === 'angle' ? v : v / d[4]; if (k === 'grainSize' && cur.grain == null) cur.grain = 0.3; G.drag(true); put(c, cur, 'g' + k + key); },
        onEnd: function () { G.drag(false); }
      });
      n.setAttribute('data-le-help', 'gradients.control.' + k);
      sliders[k] = n;
      parent.appendChild(n);
    }
    var noiseSeg = null;
    function drawSliders(x) {
      ab.innerHTML = ''; fb.innerHTML = '';
      sliders = {};
      var t = G.type(x.type);
      ['angle', 'spread', 'soft', 'scale'].forEach(function (k) { if (t.labels[k]) slider(k, t.labels[k], ab); });
      slider('warp', 'Warp', ab);
      slider('grain', 'Grain', fb);
      slider('grainSize', 'Grain size', fb);
      noiseSeg = c.ui.seg([['mono', 'Mono grain'], ['color', 'Colour grain']], x.noise === 'color' ? 'color' : 'mono', function (v) { var cur = clone(current(c)); cur.noise = v; if (cur.grainSize == null) cur.grainSize = 1; put(c, cur); }, 'sx-seg-sm sx-seg-fill sxg-noise');
      noiseSeg.setAttribute('data-le-help', 'gradients.control.noise');
      fb.appendChild(noiseSeg);
      slider('vignette', 'Vignette', fb);
    }
    drawSliders(s);

    /* Mesh points: drag them on the page. */
    var meshBox = c.h('<div class="sxg-mesh"></div>');
    host.appendChild(meshBox);
    var MAXP = G.maxPoints || 9;
    function drawMesh(x) {
      meshBox.innerHTML = '';
      if (x.type !== 'mesh' || ST.mode !== 'page') { points(c, false); return; }
      var row2 = c.h('<div class="sxg-mesh-row"></div>');
      var tog = U().btn(c, ST.points ? 'Done moving points' : 'Move colour points', 'move', 'btn btn-ghost btn-sm sxg-pts', function () { points(c, !ST.points); drawMesh(current(c)); });
      tog.setAttribute('aria-pressed', String(!!ST.points));
      tog.setAttribute('data-le-help', 'gradients.points');
      row2.appendChild(tog);
      var n = (x.points || G.meshPoints(x)).length;
      var add = U().btn(c, 'Add', 'plus', 'btn btn-ghost btn-sm', function () {
        var cur = clone(current(c)), pts = cur.points || G.meshPoints(cur);
        if (pts.length >= MAXP) return;
        pts.push({ x: 0.5, y: 0.5, color: cur.colors[pts.length % cur.colors.length] });
        cur.points = pts; put(c, cur);
      });
      add.disabled = n >= MAXP;
      add.setAttribute('data-le-help', 'gradients.points.add');
      var rm = U().btn(c, 'Remove', 'minus', 'btn btn-ghost btn-sm', function () {
        var cur = clone(current(c)), pts = cur.points || G.meshPoints(cur);
        if (pts.length <= 4) return;
        pts.pop(); cur.points = pts; put(c, cur);
      });
      rm.disabled = n <= 4;
      rm.setAttribute('data-le-help', 'gradients.points.remove');
      row2.appendChild(add); row2.appendChild(rm);
      meshBox.appendChild(row2);
      meshBox.appendChild(c.h('<p class="sx-note is-muted">' + n + ' of ' + MAXP + ' points. ' + (ST.points ? 'Drag the dots on the page; each drag is one undo step.' : 'Each point carries one colour.') + '</p>'));
      if (ST.points) points(c, true);
    }
    drawMesh(s);

    /* Use it elsewhere, and take it away. */
    var useSec = c.ui.section('Use it');
    useSec.setAttribute('data-le-help', 'gradients.output');
    var use = c.h('<div class="sxg-use"></div>');
    useSec.querySelector('.sx-sec-body').appendChild(use);
    host.appendChild(useSec);
    function drawUse() {
      use.innerHTML = '';
      var sel = selFillable(c);
      if (ST.mode === 'page') {
        var lb = U().btn(c, 'Add as a layer', 'layer', 'btn btn-ghost btn-sm sxg-addlayer', function () { addLayer(c, current(c)); });
        lb.setAttribute('data-le-help', 'gradients.addLayer');
        use.appendChild(lb);
        var b = U().btn(c, sel.length ? 'Use as fill for ' + (sel.length > 1 ? sel.length + ' layers' : sel[0].type === 'text' ? 'the text' : 'the shape') : 'Use as fill', 'fill', 'btn btn-ghost btn-sm sxg-usefill', function () {
          var now = selFillable(c);
          if (!now.length) { c.toast('Select a shape or text first, then use the gradient as its fill.'); return; }
          setFill(c, now.map(function (l) { return l.id; }), current(c));
          c.toast('Gradient used as fill');
        });
        b.setAttribute('data-le-help', 'gradients.useAsFill');
        if (!sel.length) b.setAttribute('aria-disabled', 'true');
        use.appendChild(b);
      } else {
        var pg = U().btn(c, 'Use on the page too', 'background', 'btn btn-ghost btn-sm sxg-usepage', function () { setPage(c, current(c)); c.toast('Gradient set as the page background'); });
        pg.setAttribute('data-le-help', 'gradients.usePage');
        use.appendChild(pg);
      }
      var png = U().btn(c, 'PNG', 'download', 'btn btn-ghost btn-sm sxg-png', function () { save(c, 'png'); });
      png.setAttribute('data-le-help', 'gradients.download');
      png.setAttribute('aria-label', 'Download this gradient as a PNG');
      var jpg = U().btn(c, 'JPG', 'download', 'btn btn-ghost btn-sm sxg-jpg', function () { save(c, 'jpg'); });
      jpg.setAttribute('data-le-help', 'gradients.download');
      jpg.setAttribute('aria-label', 'Download this gradient as a JPG');
      var cs = U().btn(c, 'Copy CSS', 'code', 'btn btn-ghost btn-sm sxg-css', function () { copyCss(c, G); });
      cs.setAttribute('data-le-help', 'gradients.css');
      var x = current(c);
      if (x && !G.css(x)) { cs.setAttribute('aria-disabled', 'true'); cs.title = 'CSS cannot draw this shape; download a PNG instead.'; }
      [png, jpg, cs].forEach(function (n) { use.appendChild(n); });
    }
    drawUse();

    var lastType = s.type, lastPal = s.palette + '|' + s.colors.join() + '|' + (s.stops || []).join(), lastNoise = s.noise, t1 = 0;
    view.sync.push(function () {
      var x = current(c);
      if (!x) { ST.view = 'gallery'; points(c, false); redraw(c); return; }
      if (x.type !== lastType) {
        lastType = x.type; drawSliders(x); drawMesh(x); drawUse();
        if (tsw) tsw.set(x.type);
        if (!isMain(x.type) && !fold.open) fold.open = true;
        paintTypes(x);
      }
      else {
        Object.keys(sliders).forEach(function (k) { sliders[k].set(valOf(G, x, k)); });
        if (x.noise !== lastNoise) { lastNoise = x.noise; drawSliders(x); }
        if (ST.points) placePoints(c);
      }
      var pkey = x.palette + '|' + x.colors.join() + '|' + (x.stops || []).join();
      if (pkey !== lastPal) { lastPal = pkey; pal._sync(); clearTimeout(t1); t1 = setTimeout(function () { if (types.isConnected) paintTypes(current(c) || x); }, 200); }
      drawCols(x);
      clearTimeout(headInfo._t);
      headInfo._t = setTimeout(function () { var y = current(c); if (y && head.isConnected) { headInfo(y); if (read) read.update(y); } }, 180);
    });
  }
  /* The gradient as a layer of its own (a page-sized shape filled with it): selecting it later reopens this editor. */
  function addLayer(c, spec) {
    var s = clean(spec);
    if (!s) return null;
    var d = c.doc();
    var id = c.scene.add({ type: 'shape', shape: 'rect', name: 'Gradient · ' + (s.name || (LE.grad && LE.grad.type(s.type) ? LE.grad.type(s.type).name : 'Gradient')), x: 0, y: 0, w: d.width, h: d.height, fill: { type: 'rich', color: s.colors[0], gradient: s } });
    ST.mode = 'fill'; ST.ids = [id]; ST.view = 'edit';
    c.toast('Added as a layer. Select it any time to edit the gradient.');
    return id;
  }
  function save(c, fmt) {
    var spec = current(c), G = LE.grad, sz = outSize(c);
    if (!spec || !G) return;
    c.toast('Preparing your ' + fmt.toUpperCase() + '…');
    G.renderCanvas(spec, sz.w, sz.h).then(function (cv) {
      return new Promise(function (res) { cv.toBlob(res, fmt === 'jpg' ? 'image/jpeg' : 'image/png', 0.93); });
    }).then(function (blob) {
      if (!blob) throw new Error('empty');
      var name = (c.safeName ? c.safeName(spec.name || 'gradient') : 'gradient') + '-' + sz.w + 'x' + sz.h + '.' + fmt;
      c.download(blob, name);
    }).catch(function () { c.toast('That picture could not be made. Try a smaller page size.'); });
  }
  function copyCss(c, G) {
    var spec = current(c), css = spec && G.css(spec);
    if (!css) { c.toast('CSS cannot draw this shape. Download a PNG instead.'); return; }
    var done = function () { c.toast('CSS copied' + (spec.grain > 0.05 ? ' (CSS has no grain; the PNG keeps it)' : '')); };
    var fallback = function () {
      var ta = document.createElement('textarea');
      ta.value = css; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { c.toast('Copy did not work here.'); }
      ta.remove();
    };
    P._lastCss = css;
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(css).then(done, fallback); else fallback();
  }

  /* ---------- The palette dropdown: 100 palettes in 12 categories, the brand kit, search ---------- */
  function strip(c, colors) {
    var s = c.h('<span class="sxg-strip" aria-hidden="true"></span>');
    colors.forEach(function (col) { var i = document.createElement('i'); i.style.background = col; s.appendChild(i); });
    return s;
  }
  function palettePicker(c, G, get, onPick) {
    var uid = 'sxg-pal-' + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
    var box = c.h('<div class="sxg-pal" data-le-help="gradients.palette"><button type="button" class="sxg-pal-btn" aria-haspopup="listbox" aria-controls="' + uid + '"><span class="sxg-pal-cur"></span><span class="sxg-pal-name"><strong></strong><small></small></span>' + c.ic('chevDown') + '</button><div class="sxg-pal-pop" id="' + uid + '"></div></div>');
    var btn = box.querySelector('.sxg-pal-btn'), pop = box.querySelector('.sxg-pal-pop');
    function curInfo() {
      var s = get() || {};
      var p = s.palette ? G.palette(s.palette) : null;
      var holder = box.querySelector('.sxg-pal-cur');
      holder.innerHTML = '';
      holder.appendChild(strip(c, s.colors || []));
      box.querySelector('strong').textContent = p ? p.name : 'Custom colours';
      box.querySelector('small').textContent = p ? (G.categories.filter(function (x) { return x[0] === p.cat; })[0] || ['', ''])[1] : 'Your own';
      pop.querySelectorAll('.sxg-pal-opt').forEach(function (o) { o.setAttribute('aria-selected', String(!!p && o.getAttribute('data-id') === p.id)); });
    }
    function setOpen(on) {
      ST.palOpen = !!on;
      btn.setAttribute('aria-expanded', String(ST.palOpen));
      pop.hidden = !ST.palOpen;
      box.classList.toggle('is-open', ST.palOpen);
      if (ST.palOpen && !pop.children.length) build();
      if (ST.palOpen) curInfo();
    }
    btn.onclick = function () { setOpen(!ST.palOpen); if (ST.palOpen) { var q = pop.querySelector('input'); if (q && !c.isPhone()) try { q.focus({ preventScroll: true }); } catch (e) {} } };
    function build() {
      var search = c.h('<div class="sxg-pal-search"></div>');
      pop.appendChild(search);
      if (U().searchBox) U().searchBox(c, search, 'Search 100 palettes', ST.palQ, function (v) { ST.palQ = v.toLowerCase(); if (pop._list) pop._list(); });
      var chips = c.h('<div class="sx-chips is-scroll sxg-pal-cats" role="toolbar" aria-label="Palette categories" data-le-help="gradients.palette.categories"></div>');
      pop.appendChild(chips);
      var listEl = c.h('<div class="sxg-pal-list" role="listbox" aria-label="Palettes"></div>');
      pop.appendChild(listEl);
      kitColors().then(function (kit) {
        var cats = [['', 'All']].concat(kit.length >= 2 ? [['kit', 'Brand kit']] : []).concat(G.categories);
        cats.forEach(function (ct) {
          var ch = c.h('<button type="button" class="sx-chip" aria-pressed="' + (ct[0] === ST.palCat) + '" data-cat="' + ct[0] + '">' + c.esc(ct[1]) + '</button>');
          ch.onclick = function () { ST.palCat = ct[0]; chips.querySelectorAll('.sx-chip').forEach(function (x) { x.setAttribute('aria-pressed', String(x === ch)); }); list(); };
          chips.appendChild(ch);
        });
        list();
        function list() {
          listEl.innerHTML = '';
          var items = [];
          if (kit.length >= 2 && (ST.palCat === '' || ST.palCat === 'kit')) items.push({ id: 'brand-kit', name: 'Your brand kit', cat: 'kit', colors: kit });
          G.palettes.forEach(function (p) {
            if (ST.palCat && ST.palCat !== 'kit' && p.cat !== ST.palCat) return;
            if (ST.palCat === 'kit') return;
            items.push(p);
          });
          var q = ST.palQ;
          if (q) items = items.filter(function (p) { var cn = (G.categories.filter(function (x) { return x[0] === p.cat; })[0] || ['', ''])[1]; return (p.name + ' ' + cn + ' ' + p.colors.join(' ')).toLowerCase().indexOf(q) >= 0; });
          items.forEach(function (p) {
            var o = c.h('<button type="button" class="sxg-pal-opt" role="option" data-id="' + c.esc(p.id) + '"><span class="sxg-pal-n"></span></button>');
            o.insertBefore(strip(c, p.colors), o.firstChild);
            o.querySelector('.sxg-pal-n').textContent = p.name;
            o.setAttribute('aria-label', p.name + ' palette');
            o.onclick = function () { onPick(p.colors.slice(), p.id === 'brand-kit' ? null : p.id); listEl.querySelectorAll('.sxg-pal-opt').forEach(function (x) { x.setAttribute('aria-selected', String(x === o)); }); };
            listEl.appendChild(o);
          });
          if (!items.length) listEl.appendChild(c.h('<p class="sx-note">No palettes match “' + c.esc(q) + '”.</p>'));
          curInfo();
        }
        pop._list = list;
      });
      listEl.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        var all = [].slice.call(listEl.querySelectorAll('.sxg-pal-opt')), i = all.indexOf(document.activeElement);
        if (i < 0) return;
        e.preventDefault();
        var n = all[clamp(i + (e.key === 'ArrowDown' ? 1 : -1), 0, all.length - 1)];
        if (n) n.focus();
      });
    }
    box._sync = curInfo;
    curInfo();
    setOpen(ST.palOpen);
    box.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ST.palOpen) { e.stopPropagation(); setOpen(false); btn.focus(); } });
    return box;
  }
  /* For the generators: the same dropdown, over any { colors, palette } getter. */
  P._gradPalettePicker = function (c, get, onPick) { return engine().then(function (G) { icons(c); return palettePicker(c, G, get, onPick); }); };

  /* ---------- Mesh points on the page ---------- */
  var PT = null;
  function points(c, on) {
    ST.points = !!on;
    if (!on) { if (PT) { cancelAnimationFrame(PT.raf); if (PT.el.parentNode) PT.el.parentNode.removeChild(PT.el); PT = null; } return; }
    if (PT) { placePoints(c); return; }
    var el = document.createElement('div');
    el.className = 'sxg-pts-layer';
    (c.E && c.E.sceneEl ? c.E.sceneEl : document.body).appendChild(el);
    PT = { el: el, raf: 0, key: '' };
    placePoints(c);
    (function loop() {
      if (!PT) return;
      var spec = pageSpec(c);
      if (!spec || spec.type !== 'mesh' || c.S.panel !== 'background' || ST.view !== 'edit') { points(c, false); return; }
      var r = c.scene.pageRect(), k = [r.left, r.top, r.width, r.height].map(Math.round).join(',');
      if (k !== PT.key) placePoints(c);
      PT.raf = requestAnimationFrame(loop);
    })();
  }
  function placePoints(c) {
    if (!PT) return;
    var spec = pageSpec(c);
    if (!spec) return;
    var G = LE.grad, pts = spec.points || (G ? G.meshPoints(spec) : []);
    var host = PT.el.parentNode, hr = host.getBoundingClientRect(), r = c.scene.pageRect();
    PT.key = [r.left, r.top, r.width, r.height].map(Math.round).join(',');
    while (PT.el.children.length > pts.length) PT.el.removeChild(PT.el.lastChild);
    pts.forEach(function (p, i) {
      var b = PT.el.children[i];
      if (!b) { b = handle(c, i); PT.el.appendChild(b); }
      if (b._drag) return;
      b.style.left = (r.left - hr.left + p.x * r.width) + 'px';
      b.style.top = (r.top - hr.top + p.y * r.height) + 'px';
      b.querySelector('i').style.background = p.color || spec.colors[i % spec.colors.length];
    });
  }
  function handle(c, i) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'sxg-pt';
    b.setAttribute('aria-label', 'Colour point ' + (i + 1) + '. Drag, or use the arrow keys, to move it.');
    b.innerHTML = '<i></i>';
    var key = null;
    function move(nx, ny, k) {
      var spec = clone(pageSpec(c));
      if (!spec) return;
      var pts = spec.points || LE.grad.meshPoints(spec);
      if (!pts[i]) return;
      pts[i].x = Math.round(clamp(nx, 0, 1) * 1000) / 1000; pts[i].y = Math.round(clamp(ny, 0, 1) * 1000) / 1000;
      spec.points = pts;
      setPage(c, spec, k);
    }
    b.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      try { b.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events */ }
      key = 'gpt' + i + '-' + Date.now();
      b._drag = true;
      b.classList.add('is-drag');
      LE.grad.drag(true);
    });
    b.addEventListener('pointermove', function (e) {
      if (!b._drag) return;
      e.preventDefault();
      var r = c.scene.pageRect(), hr = b.parentNode.getBoundingClientRect();
      b.style.left = (e.clientX - hr.left) + 'px'; b.style.top = (e.clientY - hr.top) + 'px';
      move((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, key);
    });
    function up() { if (!b._drag) return; b._drag = false; b.classList.remove('is-drag'); LE.grad.drag(false); key = null; placePoints(c); }
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('keydown', function (e) {
      var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d) return;
      e.preventDefault(); e.stopPropagation();
      var spec = pageSpec(c), pts = spec && (spec.points || LE.grad.meshPoints(spec));
      if (!pts || !pts[i]) return;
      var step = e.shiftKey ? 0.05 : 0.01;
      move(pts[i].x + d[0] * step, pts[i].y + d[1] * step, null);
    });
    return b;
  }

  /* ---------- A shape or text with a rich fill: "Edit gradient" on its toolbar; the Edit panel opens on the editor ---------- */
  hook('toolbar-add', function (c, kind, l) {
    icons(c);
    if (!l || !l.fill || l.fill.type !== 'rich' || (kind !== 'shape' && kind !== 'text')) return '';
    return '<button type="button" class="sx-tb has-text sxg-tb" data-cmd="gradientEdit" data-pri="1" aria-label="Edit gradient" title="Edit the gradient inside this layer">' + c.ic('sparkle') + '<span>Edit gradient</span></button>';
  });
  CMDS.gradientEdit = function (c) {
    var sel = selFillable(c).filter(function (l) { return l.fill && l.fill.type === 'rich'; });
    if (sel.length) openEditor(c, 'fill', sel.map(function (l) { return l.id; }));
    else openEditor(c, 'page');
  };
  hook('select', function (c) { if (ST.mode === 'fill' && ST.view === 'edit' && !fillSpecOf(c)) { ST.view = 'gallery'; } });
  /* A gradient layer (a page-filling shape, or any shape) selected: the Edit panel shows the gradient editor first. */
  var EV = null;
  var edit0 = P.edit && P.edit.render;
  if (edit0 && !P.edit._gradWrapped) {
    P.edit._gradWrapped = true;
    P.edit.render = function (c, body) {
      EV = null;
      var l = c.one && c.one();
      if (!(l && l.type === 'shape' && l.fill && l.fill.type === 'rich' && !l.locked)) return edit0.apply(this, arguments);
      icons(c);
      var host = c.h('<div class="sxg-in-edit"></div>');
      body.appendChild(host);
      var view = { sync: [] };
      EV = { id: l.id, view: view };
      ST.mode = 'fill'; ST.ids = [l.id]; ST.view = 'edit';
      engine().then(function (G) { if (host.isConnected && EV && EV.view === view) editor(c, host, view, G, true); });
      var rest = document.createElement('div');
      edit0.call(this, c, rest);
      /* The shape's own fill switcher would replace the gradient; its border and corner options stay. The Fill control
         (le-studio-shapefill.js: Solid · Gradient · Pattern and the presets) stays on top, the editor follows it. */
      [].slice.call(rest.children).forEach(function (n) {
        if (n.classList && n.classList.contains('sxf-fill')) { body.insertBefore(n, host); return; }
        if (n.getAttribute && n.getAttribute('data-le-help') === 'edit.fill') return;
        body.appendChild(n);
      });
    };
    var editDoc0 = P.edit.doc;
    P.edit.doc = function (c, body) {
      if (EV) { var l = c.L(EV.id); if (l && l.fill && l.fill.type === 'rich') { EV.view.sync.forEach(function (f) { try { f(); } catch (e) { /* stale node */ } }); return; } }
      if (typeof editDoc0 === 'function') return editDoc0.apply(this, arguments);
    };
  }

  /* ---------- Gradients as shapes: any preset becomes a shape layer filled with it (Elements → Gradients, and "Add as a shape" on a
     preset in Background → Gradient). One undo step; the fill is the ordinary { type: 'rich' } fill, so the shape can change to any
     other shape and the gradient stays, and Edit shape → Fill edits it. */
  var SHAPE_KEY = 'le-gradshape';
  var SHAPE_CHOICES = [['rounded-rectangle', 'Rectangle'], ['ellipse', 'Circle'], ['blob', 'Blob'], ['arch', 'Arch'], ['star', 'Star']];
  /* Width and height as a share of the page's shorter side. */
  var SHAPE_SIZE = { 'rounded-rectangle': [0.72, 0.5], ellipse: [0.55, 0.55], blob: [0.62, 0.62], arch: [0.46, 0.64], star: [0.58, 0.58] };
  function shapeChoice() {
    var v = null;
    try { v = JSON.parse(localStorage.getItem(SHAPE_KEY) || 'null'); } catch (e) { v = null; }
    return SHAPE_SIZE[v] ? v : 'rounded-rectangle';
  }
  function setShapeChoice(id) { if (SHAPE_SIZE[id]) try { localStorage.setItem(SHAPE_KEY, JSON.stringify(id)); } catch (e) { /* private mode: lasts this visit only */ } }
  function addShape(c, spec, o) {
    o = o || {};
    var s = clean(spec);
    if (!s) return null;
    if (!c.S.project) c.newDesign(1080, 1080, 'Untitled design');
    var shape = SHAPE_SIZE[o.shape] ? o.shape : shapeChoice();
    var d = c.doc(), m = Math.min(d.width, d.height), z = SHAPE_SIZE[shape];
    var w = Math.round(m * z[0]), h = Math.round(m * z[1]);
    var at = o.at || { x: d.width / 2, y: d.height / 2 };
    var nm = 'Gradient · ' + (s.name || o.name || typeName(LE.grad, s.type));
    var id = null;
    var run = function () {
      id = c.addShape(shape, at);
      if (!id) return;
      c.scene.update(id, { x: Math.round(at.x - w / 2), y: Math.round(at.y - h / 2), w: w, h: h, name: nm });
      setFill(c, [id], s);
    };
    if (c.batch) c.batch(run); else run();
    if (!id) return null;
    c.scene.select([id]);
    ST.mode = 'fill'; ST.ids = [id];
    c.toast('Gradient added as a shape: change the shape or the gradient any time', { action: { label: 'Edit', fn: function () { openEditor(c, 'fill', [id]); } } });
    return id;
  }
  /* The classic gradients (LE.assets.gradients: linear, radial, conic and mesh, the ones in Background → Gradient → Classic) as the
     same kind of spec, so they become shapes the same way. Even colours; a linear angle is turned from the CSS one. */
  function classicList() {
    var l = null;
    try { l = LE.assets && LE.assets.gradients ? LE.assets.gradients() : null; } catch (e) { l = null; }
    return (Array.isArray(l) ? l : []).filter(function (g) { return g && g.id && Array.isArray(g.stops) && g.stops.length > 1; });
  }
  function classicSpec(g) {
    if (!g || !Array.isArray(g.stops) || g.stops.length < 2) return null;
    var cols = g.stops.map(function (x) { return x.color; });
    var o = { kind: 'rich', id: 'classic-' + String(g.id).replace(/[^\w-]/g, '').slice(0, 50), name: g.name, colors: cols, grain: 0, spread: 0, soft: 0.5 };
    if (g.type === 'mesh') {
      o.type = 'mesh';
      o.points = g.stops.map(function (x) { return { x: x.x == null ? 0.5 : x.x, y: x.y == null ? 0.5 : x.y, color: x.color }; });
      o.spread = 0.5;
    } else if (g.type === 'conic') { o.type = 'conic'; o.angle = -90; }
    else if (g.type === 'radial') { o.type = 'radial'; o.angle = 0; }
    else { o.type = 'linear'; o.angle = (g.angle == null ? 180 : g.angle) - 90; }
    return clean(o);
  }
  /* Dropped from the Elements panel: where it lands. */
  hook('drop', function (c, d) {
    if (!d || !d.el) return false;
    var item;
    try { item = JSON.parse(d.el); } catch (e) { return false; }
    if (!item || item.kind !== 'gradshape' || typeof item.id !== 'string') return false;
    if (item.classic) {
      var cg = classicList().filter(function (x) { return x.id === item.id; })[0], cs = cg && classicSpec(cg);
      if (cs) addShape(c, cs, { at: d.at, name: cg.name });
      return true;
    }
    engine().then(function (G) {
      var p = G.preset(item.id) || (G.studioPresets || []).filter(function (x) { return x.id === item.id; })[0];
      if (p) addShape(c, p.spec, { at: d.at, name: p.name });
    });
    return true;
  });
  /* The menu on a preset (right-click, the menu key, a long press where the browser sends one). */
  function presetMenu(c, G, p, anchor) {
    if (!LE.pk || !LE.pk.menu || !LE.pk.popover) return;
    LE.pk.popover(anchor, LE.pk.menu([
      { label: 'Add as a shape', icon: 'plus', onClick: function () { addShape(c, p.spec, { name: p.name }); } },
      { label: 'Use as the page background', icon: c.ic ? c.ic('background') : 'plus', onClick: function () { pick(c, G, p, true); } }
    ]), { title: p.name });
  }

  window.LEStudioGradients = {
    classicList: classicList,
    classicSpec: classicSpec,
    addShape: function (spec, o, c) { return addShape(c || window.LEStudio, spec, o); },
    shapeChoices: function () { return SHAPE_CHOICES.map(function (x) { return x.slice(); }); },
    shapeChoice: shapeChoice,
    setShapeChoice: setShapeChoice,
    state: function () { return clone(ST); },
    applyPage: function (spec, c) { return setPage(c || window.LEStudio, spec); },
    applyFill: function (ids, spec, c) { return setFill(c || window.LEStudio, ids, spec); },
    addLayer: function (spec, c) { return addLayer(c || window.LEStudio, spec); },
    edit: function (mode, ids, c) { openEditor(c || window.LEStudio, mode || 'page', ids); },
    points: function (on, c) { points(c || window.LEStudio, on); },
    css: function () { return P._lastCss || null; },
    /* A small cached picture of a gradient into node's background (the shape Fill control's presets use it). */
    paint: function (node, spec, w, h) { return engine().then(function () { paintArt(node, spec, Math.round(w), Math.round(h)); }); },
    reduced: reduced
  };
})();

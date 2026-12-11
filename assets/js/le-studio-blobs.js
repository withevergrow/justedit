/* JustEdit studio: Blurry blobs (le-blobs.js draws). The "blobs" panel: 275 presets (search by name, colour or look,
   grouped), a big Randomise (keep colours, keep the shape family), a shape-only shuffle, Undo, and the creator: a family
   picker (organic and classic), per-family sliders (lobes, corners, points...), 2–4 colours with twelve one-tap sets and the
   document's colours, linear / radial / mesh glow, blur, fade, film grain or stipple noise, Layers (echo outlines, contour
   ripples, glitch outline, satellites, outline accents), the layer's opacity and blend mode, and an SVG download.
   A blob is an ordinary SVG layer carrying its settings (layer.gen, kind 'blob'): move, resize and rotate it like any
   graphic; selecting it reopens the creator. "Use as background" makes it page-sized, at the back and locked. The same
   markup draws the preview, the exports and a reopened file. Elements → Blurry blobs lists the presets (le-studio-lazy.js
   registers the category and loads this module on first use). */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var H = P._hooks = P._hooks || {};
  var CMDS = P._cmds = P._cmds || {};
  if (!LE || !LE.blobs) return;
  var B = LE.blobs;
  function hook(n, f) { (H[n] = H[n] || []).push(f); }
  function U() { return P._u || {}; }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function rnd() { return 1 + Math.floor(Math.random() * 999998); }
  var ICONS = {
    shuffle: '<path d="M3 7h3.5c2 0 3.2 1 4.3 2.6l2.4 4.8C14.3 16 15.5 17 17.5 17H21"/><path d="M3 17h3.5c1.4 0 2.4-.5 3.3-1.4"/><path d="M14.2 8.4C15 7.5 16 7 17.5 7H21"/><path d="M18.5 4.5L21 7l-2.5 2.5M18.5 14.5L21 17l-2.5 2.5"/>',
    chevLeft: '<path d="M15 6l-6 6 6 6"/>',
    dice: '<rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="15" cy="9" r="1.2" fill="currentColor"/><circle cx="9" cy="15" r="1.2" fill="currentColor"/>',
    layer: '<path d="M12 4 3 9l9 5 9-5z"/><path d="m3 14 9 5 9-5"/>',
    blob: '<path d="M12 3.5c3.6 0 7.8 2.2 7.8 6.4 0 4.6-3.5 9.6-8.3 9.6-4.1 0-7.3-2.8-7.3-6.6 0-4.6 3.4-9.4 7.8-9.4z"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/>'
  };
  function icons(c) { if (c && c.I) Object.keys(ICONS).forEach(function (k) { if (!c.I[k]) c.I[k] = ICONS[k]; }); }
  /* Group ids: the Elements category's filter chips (le-studio-lazy.js lists the same ids before this module loads). */
  var GID = { 'Fluid layers': 'fluid', Grainy: 'grainy', 'Lobes & peanuts': 'lobes', Beans: 'beans', 'Drops & hearts': 'drops', Commas: 'commas', Pebbles: 'pebbles', 'Puffy clouds': 'puffy',
    'Soft stars': 'stars', 'Arches & L shapes': 'arches', Duotone: 'duotone', 'Poster glows': 'posterglows',
    'Soft clouds': 'clouds', Swooshes: 'swooshes', Rings: 'rings', Glows: 'glows', 'Mesh orbs': 'orbs', Wisps: 'wisps', Blobs: 'blobs', Pastel: 'pastel', Vivid: 'vivid', 'Dark mode': 'dark' };
  var BLENDS = [['source-over', 'Normal'], ['multiply', 'Multiply'], ['screen', 'Screen'], ['overlay', 'Overlay'], ['soft-light', 'Soft light'], ['hard-light', 'Hard light'], ['lighten', 'Lighten'], ['darken', 'Darken'], ['color-dodge', 'Colour dodge'], ['color', 'Colour'], ['luminosity', 'Luminosity']];
  var ST = { id: null, view: 'gallery', keep: false, keepShape: true, q: '', group: 'all', pq: '', pgroup: 'all', grain: 25 };
  function isV2(s) { var sh = B.shape(s && s.shape); return !!(sh && sh.v2); }
  /* Thumbnails draw when they scroll near (a full grid is 275 tiles). */
  var IO = null;
  /* On a phone a tile is a picture of the blob, not the blob: a browser draws an SVG's blur again on every paint, and a
     screen of them held an iPhone for seconds. Made one at a time through one small canvas. */
  var COARSE = window.matchMedia && matchMedia('(pointer: coarse)').matches, flat = [], flatOn = false, flatCv = null, FLAT = {};
  function setSrc(img, src) {
    if (!COARSE || !/^data:image\/svg/.test(src)) { img.src = src; return; }
    if (FLAT[src]) { img.src = FLAT[src]; return; }
    flat.push([img, src]);
    flatNext();
  }
  function flatNext() {
    if (flatOn) return;
    var job = flat.shift();
    if (!job) return;
    flatOn = true;
    var img = job[0], src = job[1], im = new Image();
    var end = function (u) { if (u && u !== src) FLAT[src] = u; img.src = u || src; setTimeout(function () { flatOn = false; flatNext(); }, 16); };
    if (!img.isConnected) { flatOn = false; img.src = src; flatNext(); return; }
    im.onload = function () {
      try {
        var k = Math.min(2, window.devicePixelRatio || 1) * Math.max(64, Math.min(200, img.clientWidth || 120)) / Math.max(im.naturalWidth, im.naturalHeight);
        flatCv = flatCv || document.createElement('canvas');
        flatCv.width = Math.max(1, Math.round(im.naturalWidth * k)); flatCv.height = Math.max(1, Math.round(im.naturalHeight * k));
        flatCv.getContext('2d').drawImage(im, 0, 0, flatCv.width, flatCv.height);
        flatCv.toBlob(function (b) { end(b && URL.createObjectURL(b)); });
      } catch (e) { end(src); }
    };
    im.onerror = function () { end(src); };
    im.src = src;
  }
  function lazySrc(img, fn) {
    if (typeof IntersectionObserver === 'undefined') { setSrc(img, fn()); return; }
    img.__src = fn;
    if (!IO) IO = new IntersectionObserver(function (es) { es.forEach(function (e) { if (!e.isIntersecting) return; IO.unobserve(e.target); var f = e.target.__src; e.target.__src = null; if (f) setSrc(e.target, f()); }); }, { rootMargin: '320px 0px' });
    IO.observe(img);
    ioWatched.push(img);
    /* Thumbnails of a grid that was drawn again or closed are no longer watched (the observer kept them alive). */
    if (!ioSweep) ioSweep = setTimeout(function () {
      ioSweep = 0;
      ioWatched = ioWatched.filter(function (n) { if (n.isConnected && n.__src) return true; if (n.__src) { IO.unobserve(n); n.__src = null; } return false; });
    }, 1000);
  }
  var ioWatched = [], ioSweep = 0;

  /* ---------- Layers ---------- */
  var isBlob = B.isBlob;
  function bgLayer(c) { var L = c.doc().layers; for (var i = 0; i < L.length; i++) { if (isBlob(L[i]) && L[i].gen.role === 'bg') return L[i]; } return null; }
  function target(c) { var l = ST.id ? c.L(ST.id) : null; return isBlob(l) ? l : null; }
  function specOf(l) { return B.clean(l.gen) || B.defaults('blob'); }
  function svgFile(spec, w, h) { return B.svg(spec).replace('<svg ', '<svg width="' + Math.round(w) + '" height="' + Math.round(h) + '" '); }
  function nameOf(s) { return s.name || (B.shape(s.shape) || {}).name || 'Blob'; }
  function layerName(s) { return (s.role === 'bg' ? 'Background · ' : '') + nameOf(s) + (s.name ? '' : ' (blurry)'); }
  /* Settings in, picture out: one undo step per gesture key. A new aspect (another shape or preset) keeps the centre and area. */
  function write(c, id, spec, key, extra) {
    var l = c.L(id);
    if (!l) return;
    var s = B.clean(spec), patch = { gen: s, svg: B.svg(s), name: layerName(s) };
    if (s.role === 'bg') { var d = c.doc(); s.ar = Math.round(d.width / d.height * 1000) / 1000; patch.svg = B.svg(s); patch.gen = s; }
    else if (l.w > 0 && l.h > 0 && Math.abs(l.w / l.h - s.ar) > 0.02) {
      var area = l.w * l.h, w = Math.sqrt(area * s.ar), h = w / s.ar;
      patch.x = Math.round(l.x + l.w / 2 - w / 2); patch.y = Math.round(l.y + l.h / 2 - h / 2); patch.w = Math.round(w); patch.h = Math.round(h);
    }
    if (extra) Object.keys(extra).forEach(function (k) { patch[k] = extra[k]; });
    /* The scene merges objects key by key, so a setting that is gone is written as "off" (B.clean reads it as absent). */
    var old = l.gen || {}, g = clone(patch.gen);
    ['name', 'preset'].forEach(function (k) { if (old[k] != null && g[k] == null) g[k] = ''; });
    if (old.noise && !g.noise) g.noise = 'film';
    if (old.fx || g.fx) g.fx = Object.assign({ echo: 0, ripple: 0, glitch: 0, sats: 0, geo: 0 }, g.fx || {});
    patch.gen = g;
    c.scene.update(id, patch, key ? { coalesce: key } : null);
  }
  /* A light page: Screen would make a dark-mode preset vanish, so it arrives with the Normal blend there. */
  function pageLight(c) {
    var bg = c.doc().background || {}, m = /^#([0-9a-f]{6})$/i.exec(B.hex(bg.color) || '');
    if (bg.type && bg.type !== 'color') return false;
    if (!m) return true;
    var n = parseInt(m[1], 16);
    return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255 > 0.55;
  }
  function layerProps(p, c) {
    if (!p || !p.layer) return null;
    var blend = p.layer.blend;
    if (c && /screen|lighten|color-dodge/.test(blend) && pageLight(c)) blend = 'source-over';
    return { opacity: p.layer.opacity, blend: blend };
  }
  function addElement(c, spec, extra) {
    var d = c.doc(), s = B.clean(spec);
    s.role = 'el';
    var box = B.boxFor(s, d.width, d.height);
    var l = { type: 'svg', name: layerName(s), x: Math.round((d.width - box.w) / 2), y: Math.round((d.height - box.h) / 2), w: box.w, h: box.h, svg: B.svg(s), gen: s };
    if (extra) Object.keys(extra).forEach(function (k) { if (extra[k] != null) l[k] = extra[k]; });
    var id = c.scene.add(l);
    ST.id = id;
    return id;
  }
  function useAsBackground(c, spec) {
    var d = c.doc(), s = B.clean(spec);
    s.role = 'bg'; s.ar = Math.round(d.width / d.height * 1000) / 1000;
    var cur = target(c), ex = bgLayer(c), id = null;
    c.batch(function () {
      if (cur && cur.gen.role !== 'bg') {
        if (ex) c.scene.remove([ex.id]);
        c.scene.update(cur.id, { x: 0, y: 0, w: d.width, h: d.height, rotation: 0 });
        c.scene.order(cur.id, 'back');
        write(c, cur.id, s);
        c.scene.lock(cur.id, true);
        id = cur.id;
      } else if (ex) { write(c, ex.id, s); id = ex.id; }
      else {
        id = c.scene.add({ type: 'svg', name: layerName(s), x: 0, y: 0, w: d.width, h: d.height, svg: B.svg(s), gen: s });
        c.scene.order(id, 'back');
        c.scene.lock(id, true);
      }
    });
    if (c.scene.select) c.scene.select([]);
    ST.id = id;
    return id;
  }
  /* A preset: onto the selected (or edited) blob, or a new element. */
  function insertPreset(c, p, onto) {
    p = typeof p === 'string' ? B.preset(p) : p;
    if (!p) return null;
    var s = B.presetSpec(p);
    var cur = onto ? target(c) : null;
    if (cur) { s.role = cur.gen.role; write(c, cur.id, s, null, layerProps(p, c)); return cur.id; }
    return addElement(c, s, layerProps(p, c));
  }
  /* Randomise: a whole new look (colours kept when asked), or only a new arrangement of the same shape. */
  function randomise(c, id, mode) {
    var l = c.L(id);
    if (!isBlob(l)) return;
    var s0 = specOf(l), s;
    if (mode === 'shape') { s = B.reseed(s0, rnd()); if (isV2(s) && s.role !== 'bg') s = B.autoAr(s); }
    else { s = B.random(rnd(), s0, { colors: ST.keep, shape: ST.keepShape ? s0.shape : null }); delete s.name; delete s.preset; }
    s.role = s0.role;
    write(c, id, s, null, mode === 'shape' ? null : { opacity: 1, blend: 'source-over' });
  }

  /* ---------- Tiles ---------- */
  var THUMBS = {};
  function thumb(p) { return THUMBS[p.id] || (THUMBS[p.id] = B.svgUrl(B.presetSpec(p), { thumb: true })); }
  function tile(c, p, onPick) {
    var b = c.h('<button type="button" class="sxb-tile' + (p.dark ? ' is-dark' : '') + '" role="listitem" data-blob="' + p.id + '" data-le-help="blobs.preset" data-le-help-at="none"><span class="sxb-art"><img alt="" decoding="async"></span><span class="sxb-name"></span></button>');
    b.querySelector('.sxb-name').textContent = p.name;
    b.setAttribute('aria-label', p.name + ', ' + p.colors.join(' and ') + ' ' + (B.shape(p.spec.shape) || {}).name.toLowerCase());
    var im = b.querySelector('img');
    if (THUMBS[p.id] && !COARSE) im.src = THUMBS[p.id]; else lazySrc(im, function () { return thumb(p); });
    b.onclick = function () { onPick(p, b); };
    return b;
  }
  function filtered(q, group) {
    var list = q ? B.find(q) : B.presets;
    return group && group !== 'all' ? list.filter(function (p) { return GID[p.group] === group; }) : list;
  }
  function grid(c, list, onPick) {
    var g = c.h('<div class="sxb-grid" role="list"></div>');
    list.forEach(function (p) { g.appendChild(tile(c, p, onPick)); });
    return g;
  }
  function noneFound(c, q) {
    return c.h('<p class="sx-note sxb-none">No blobs for “' + c.esc(q) + '”. Try a colour (blue, pink, gold), a shape (cloud, bean, star, arch) or a look (grain, glitch, fluid).</p>');
  }
  /* Search and group chips over a grid that refills itself. */
  function browser(c, host, o) {
    var pk = LE.pk, box = c.h('<div class="sxb-browse"></div>'), out = c.h('<div class="sxb-results"></div>');
    function fill() {
      out.innerHTML = '';
      var list = filtered(ST[o.q], ST[o.g]);
      if (!list.length) { out.appendChild(noneFound(c, ST[o.q])); return; }
      out.appendChild(grid(c, list, o.onPick));
    }
    var bar = o.sticky && pk ? pk.sticky(o.sticky) : box;
    if (pk) {
      pk.search(bar, { placeholder: 'Search blobs by colour or name', label: 'Search blurry blobs', help: 'blobs.search', value: ST[o.q], onInput: function (v) { ST[o.q] = v; fill(); } });
      pk.chips(bar, [{ id: 'all', label: 'All' }].concat(B.groups.map(function (g) { return { id: GID[g], label: g }; })), { value: ST[o.g], label: 'Blob groups', onChange: function (v) { ST[o.g] = v || 'all'; fill(); } });
    }
    box.appendChild(out);
    host.appendChild(box);
    fill();
    return box;
  }

  /* ---------- The panel ---------- */
  var VIEW = null;
  P.blobs = {
    title: 'Blurry blobs', eyebrow: 'Elements', select: true,
    /* Which view shows follows the page:
       - a blob is selected: its editor, unless "All blobs" was pressed while it was selected (the list then stays until
         something else is selected);
       - the blob being edited stops being the selection (a click on the empty page, Escape, another layer, Delete, Undo
         of adding it): back to the list, at the place it was scrolled to;
       - a blob opened by a button (the page background's Edit, "Edit blob") stays open though it is not the selection. */
    render: function (c, body) {
      icons(c);
      if (U().needProject && U().needProject(c, body)) return;
      var sel = c.one && c.one(), selId = isBlob(sel) ? sel.id : null;
      if (selId !== ST.left) ST.left = null;   /* a different selection: "All blobs" no longer holds the list */
      if (ST.force) { ST.byButton = ST.view === 'edit' && ST.id !== selId; }
      else if (selId) { if (ST.left !== selId) { ST.id = selId; ST.view = 'edit'; ST.byButton = false; } }
      else if (ST.view === 'edit' && !ST.byButton) ST.view = 'gallery';
      ST.force = false;
      var host = c.h('<div class="sxb-panel"></div>');
      body.appendChild(host);
      var was = ST.shown;
      if (ST.view === 'edit' && target(c)) editor(c, host, body, false);
      else { ST.view = 'gallery'; gallery(c, host, body); }
      ST.shown = ST.view + (ST.view === 'edit' ? ':' + ST.id : '');
      /* an editor just opened starts at its top (the panel is drawn again in place, which keeps the list's scroll) */
      if (ST.view === 'edit' && was !== ST.shown && body) { var shownNow = ST.shown, up = function () { if (ST.shown === shownNow) body.scrollTop = 0; }; up(); setTimeout(up, 0); }
    },
    doc: function () { if (VIEW && VIEW.sync) VIEW.sync(); }
  };
  /* The Blurry blobs panel always has Back to Elements in its header, wherever it was opened from. */
  function openBlobs(c) { c.openPanel('blobs', { back: 'elements', backOpts: { tab: 'blurry-blobs' } }); }
  var scrollOf = null;
  function gallery(c, host, body) {
    VIEW = null;
    /* the list comes back where it was left */
    if (body && body.addEventListener) {
      if (scrollOf) scrollOf.el.removeEventListener('scroll', scrollOf.fn);
      /* the place in the gallery is for a redraw; opened anew (a tab, or closed and opened again) it starts at its top */
      if (c.S && c.S.freshAt && Date.now() - c.S.freshAt < 600) ST.scroll = 0;
      var want = ST.scroll || 0;
      scrollOf = { el: body, fn: function () { if (ST.view === 'gallery' && host.isConnected) ST.scroll = body.scrollTop; } };
      body.addEventListener('scroll', scrollOf.fn, { passive: true });
      if (want) { var back = function () { if (host.isConnected && ST.view === 'gallery') body.scrollTop = want; }; setTimeout(back, 0); (window.requestAnimationFrame || setTimeout)(back); }
    }
    var bg = bgLayer(c);
    var top = c.h('<div class="sx-card sxb-intro"><span class="sxb-intro-t"><strong>Blurry gradient blobs</strong><small>Soft shapes that melt into the page. Tap one to add it, then make it yours.</small></span></div>');
    var go = U().btn(c, 'Randomise a blob', 'dice', 'btn btn-gold sxb-rand-new', function () {
      var id = addElement(c, B.random(rnd(), null, {}));
      ST.view = 'edit'; ST.id = id; ST.force = true; c.renderPanel(true);
    });
    go.setAttribute('data-le-help', 'blobs.randomise');
    top.appendChild(go);
    host.appendChild(top);
    if (bg) {
      var card = c.h('<div class="sx-card sxb-cur"><span class="sxb-cur-art"><img alt=""></span><span class="sxb-cur-txt"><small>On the page · background</small><strong></strong></span></div>');
      card.querySelector('strong').textContent = nameOf(bg.gen);
      card.querySelector('img').src = B.svgUrl(bg.gen, { thumb: true });
      var ed = U().btn(c, 'Edit', 'edit', 'btn btn-ghost btn-sm sxb-cur-edit', function () { ST.id = bg.id; ST.view = 'edit'; ST.force = true; c.renderPanel(true); });
      ed.setAttribute('data-le-help', 'blobs.edit');
      card.appendChild(ed);
      var rm = U().btn(c, 'Remove', 'trash', 'btn btn-ghost btn-sm sxb-cur-rm', function () { if (c.removeBackground && c.removeBackground()) { ST.id = null; c.renderPanel(true); } });
      rm.setAttribute('aria-label', 'Remove background');
      rm.title = 'Remove background';
      card.appendChild(rm);
      host.appendChild(card);
    }
    browser(c, host, { q: 'q', g: 'group', sticky: body, onPick: function (p) {
      insertPreset(c, p, false);
      ST.view = 'edit'; ST.force = true;
      c.renderPanel(true);
    } });
  }

  function editor(c, host, body, inEdit) {
    var l = target(c);
    if (!l) { gallery(c, host, body); return; }
    var id = l.id, s0 = specOf(l);
    function cur() { var x = c.L(id); return isBlob(x) ? specOf(x) : clone(s0); }
    function set(patch, key, extra) { var s = cur(); Object.keys(patch).forEach(function (k) { s[k] = patch[k]; }); write(c, id, s, key, extra); }
    var top = c.h('<div class="sxb-ed-top"><button type="button" class="sxb-back" data-le-help="blobs.back" data-le-help-at="none">' + c.ic('chevLeft') + '<span>All blobs</span></button><span class="sxb-ed-what"></span></div>');
    top.querySelector('.sxb-ed-what').textContent = s0.role === 'bg' ? 'Page background' : 'Element';
    top.querySelector('.sxb-back').onclick = function () {
      /* the list, and it stays the list while this blob is still the selection (it used to open the editor again at once) */
      var one = c.one && c.one();
      ST.view = 'gallery'; ST.byButton = false; ST.left = isBlob(one) ? one.id : null;
      if (inEdit) { if (c.scene.select) c.scene.select([]); ST.left = null; openBlobs(c); } else c.renderPanel(true);
    };
    host.appendChild(top);

    /* Preview and the big Randomise. */
    var head = c.h('<div class="sx-card sxb-head"><span class="sxb-prev" role="img"><img alt=""></span><div class="sxb-head-t"><strong></strong><small></small></div><div class="sxb-rand"></div></div>');
    var rand = head.querySelector('.sxb-rand');
    var rb = U().btn(c, 'Randomise', 'dice', 'btn btn-gold sxb-randomise', function () { randomise(c, id, 'all'); });
    rb.setAttribute('data-le-help', 'blobs.randomise');
    var sb = c.h('<button type="button" class="sx-iconbtn sxb-shape-shuffle has-label" aria-label="New shape, same settings" title="New shape, same settings" data-le-help="blobs.newShape" data-le-help-at="none">' + c.ic('shuffle') + '<span>New shape</span></button>');
    sb.onclick = function () { randomise(c, id, 'shape'); };
    var ub = c.h('<button type="button" class="sx-iconbtn sxb-undo has-label" aria-label="Undo" title="Undo (Ctrl+Z)" data-le-help="blobs.undo" data-le-help-at="none">' + c.ic('undo') + '<span>Undo</span></button>');
    ub.onclick = function () { c.scene.undo(); };
    rand.appendChild(rb); rand.appendChild(sb); rand.appendChild(ub);
    var keep = c.ui.toggle('Keep colours', ST.keep, function (on) { ST.keep = !!on; }, 'Randomise changes only the shape and softness');
    keep.classList.add('sxb-keep');
    keep.setAttribute('data-le-help', 'blobs.keepColors');
    var keepSh = c.ui.toggle('Keep shape family', ST.keepShape, function (on) { ST.keepShape = !!on; }, 'Randomise stays in the same family: a bean, a star or a cloud');
    keepSh.classList.add('sxb-keep', 'sxb-keep-shape');
    keepSh.setAttribute('data-le-help', 'blobs.keepShape');
    var keeps = c.h('<div class="sxb-keeps"></div>');
    keeps.appendChild(keep); keeps.appendChild(keepSh);
    head.appendChild(keeps);
    host.appendChild(head);
    function headInfo() {
      var s = cur(), x = c.L(id);
      head.querySelector('strong').textContent = nameOf(s);
      head.querySelector('small').textContent = (s.role === 'bg' ? 'Background' : 'Element') + ' · ' + (B.shape(s.shape) || {}).name + ' · ' + s.colors.length + ' colours';
      var im = head.querySelector('img');
      im.src = B.svgUrl(s);
      head.querySelector('.sxb-prev').setAttribute('aria-label', 'Preview: ' + nameOf(s));
      head.querySelector('.sxb-prev').classList.toggle('is-dark', !!(x && /screen|lighten|color-dodge/.test(x.blend || '')));
      head.querySelector('.sxb-prev').style.aspectRatio = String(s.ar);
    }
    headInfo();

    /* Shape */
    var shapeSec = c.ui.section('Shape');
    shapeSec.setAttribute('data-le-help', 'blobs.shape');
    var sbody = shapeSec.querySelector('.sx-sec-body');
    /* The family picker: organic families first (one smooth outline, checked against thinning and kinks), then the classics. */
    var shapes = c.h('<div class="sxb-shapes-wrap" role="radiogroup" aria-label="Shape"></div>');
    [['Organic', B.shapes.filter(function (x) { return x.v2; })], ['Classic', B.shapes.filter(function (x) { return !x.v2; })]].forEach(function (grp) {
      shapes.appendChild(c.h('<p class="sxb-shapes-h">' + grp[0] + '</p>'));
      var row = c.h('<div class="sxb-shapes"></div>');
      grp[1].forEach(function (sh) {
        var b = c.h('<button type="button" class="sxb-shape" role="radio" data-shape="' + sh.id + '" data-le-help="blobs.family" data-le-help-at="none"><span class="sxb-shape-art"><img alt=""></span><span></span></button>');
        b.lastChild.textContent = sh.name;
        b.onclick = function () {
          var s = cur(), d = B.shape(sh.id).d;
          if (s.shape === sh.id) return;
          s.shape = sh.id; s.ar = d.ar; s.grad = d.grad; delete s.name; delete s.preset;
          if (sh.lobes) s.lobes = d.lobes;
          if (sh.v2) { s.blur = Math.min(s.blur, 40); if (s.role !== 'bg') s = B.autoAr(s); } else delete s.fx;
          write(c, id, s);
          drawControls(); drawLayers();
        };
        row.appendChild(b);
      });
      shapes.appendChild(row);
    });
    var artKey = '';
    function shapeArt() {
      var s = cur(), key = s.colors.join() + s.shape;
      shapes.querySelectorAll('.sxb-shape').forEach(function (b) {
        var sh = b.getAttribute('data-shape'), on = sh === s.shape;
        b.setAttribute('aria-checked', String(on));
        b.tabIndex = on ? 0 : -1;
      });
      if (key === artKey) return;
      artKey = key;
      shapes.querySelectorAll('.sxb-shape').forEach(function (b) {
        var sh = b.getAttribute('data-shape'), d = B.shape(sh).d, im = b.querySelector('img');
        var spec = { shape: sh, colors: s.colors, seed: 5, grad: d.grad === 'radial' ? 'radial' : 'linear', blur: Math.min(d.blur, 18), grain: 0 };
        lazySrc(im, function () { return B.svgUrl(B.shape(sh).v2 ? B.autoAr(spec) : spec, { thumb: true }); });
      });
    }
    shapes.addEventListener('keydown', function (e) {
      var k = e.key, list = [].slice.call(shapes.querySelectorAll('.sxb-shape')), i = list.indexOf(document.activeElement);
      if (i < 0 || ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].indexOf(k) < 0) return;
      e.preventDefault();
      var j = (i + (k === 'ArrowRight' || k === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
      list[j].focus(); list[j].click();
    });
    sbody.appendChild(shapes);
    var ctlHost = c.h('<div class="sxb-ctl"></div>');
    sbody.appendChild(ctlHost);
    host.appendChild(shapeSec);
    var sliders = {};
    function slider(hostN, key, label, o) {
      var k = B.controls[key];
      o = o || {};
      var n = c.ui.slider({
        label: label || k[1], min: o.min != null ? o.min : k[2], max: o.max != null ? o.max : k[3], step: k[4], value: cur()[key], reset: o.reset != null ? o.reset : B.shape(cur().shape).d[key],
        fmt: o.fmt || function (v) { return k[4] < 1 ? (Math.round(v * 10) / 10) + '' : String(Math.round(v)); },
        onInput: function (v, gk) { var p = {}; p[key] = v; if (o.onInput) o.onInput(v); set(p, 'blob' + key + gk); }
      });
      n.setAttribute('data-le-help', 'blobs.control.' + key);
      sliders[key] = n;
      hostN.appendChild(n);
      return n;
    }
    /* Words per family: the same sliders mean slightly different things on each outline. */
    var LABELS = { bean: { bend: 'Curve', thick: 'Plumpness' }, drop: { thick: 'Plumpness' }, comma: { bend: 'Curl', thick: 'Head size' }, poly: { smooth: 'Corner radius', bend: 'Bowed edges' },
      star: { thick: 'Fullness', smooth: 'Soft tips' }, arch: { thick: 'Thickness', bend: 'Span' }, lobed: { smooth: 'Blend' }, bumpy: { smooth: 'Blend' } };
    function drawControls() {
      ctlHost.innerHTML = '';
      ['complexity', 'smooth', 'size', 'thick', 'bend', 'lobes'].forEach(function (k) { delete sliders[k]; });
      var sh = B.shape(cur().shape), lab = LABELS[sh.id] || {};
      (B.uses[cur().shape] || []).forEach(function (k) {
        if (k === 'lobes' && sh.lobes) {
          var names = sh.lobes[3];
          slider(ctlHost, 'lobes', sh.lobes[2], { min: sh.lobes[0], max: sh.lobes[1], reset: sh.d.lobes, fmt: function (v) { return names ? names[Math.round(v)] || String(Math.round(v)) : String(Math.round(v)); } });
        } else slider(ctlHost, k, k === 'complexity' && sh.v2 ? 'Irregularity' : lab[k]);
      });
      shapeArt();
    }
    drawControls();

    /* Colours */
    var colSec = c.ui.section('Colours');
    colSec.setAttribute('data-le-help', 'blobs.colors');
    var cb = colSec.querySelector('.sx-sec-body');
    var row = P._colorRow ? P._colorRow(c, {
      get: function () { return cur().colors.slice(); }, min: 2, max: 4, help: 'blobs.colors',
      set: function (list, key) { set({ colors: list }, key ? 'blobcol' + key : null); }
    }) : c.h('<div></div>');
    cb.appendChild(row);
    /* Twelve one-tap colour sets, and the document's own colours when it has two or more. */
    var pals = c.h('<div class="sxb-pals" role="list" aria-label="Colour suggestions" data-le-help="blobs.palettes"></div>');
    /* (The page's own background colour is left out: a blob in it would vanish.) */
    var pageCol = B.hex(((c.doc().background || {}).color) || '');
    var docCols = (c.docColors ? c.docColors() : []).map(function (x) { return B.hex(x); }).filter(function (x, i, a) { return x && x !== pageCol && a.indexOf(x) === i; }).slice(0, 4);
    if (docCols.length >= 2) {
      var db = c.h('<button type="button" class="sxb-pal sxb-pal-doc" role="listitem" data-le-help="blobs.docColors" data-le-help-at="none"><i></i><span>Document</span></button>');
      db.setAttribute('aria-label', 'Use the document colours');
      db.title = 'Document colours';
      db.querySelector('i').style.background = 'linear-gradient(90deg,' + docCols.join(',') + ')';
      db.onclick = function () { set({ colors: docCols.slice() }); if (row._sync) row._sync(); };
      pals.appendChild(db);
    }
    B.chips.forEach(function (p) {
      var b = c.h('<button type="button" class="sxb-pal" role="listitem"><i></i></button>');
      b.setAttribute('aria-label', 'Use ' + p.name + ' colours');
      b.title = p.name;
      b.querySelector('i').style.background = 'linear-gradient(90deg,' + p.colors.join(',') + ')';
      b.onclick = function () { set({ colors: p.colors.slice(0, 4) }); if (row._sync) row._sync(); };
      pals.appendChild(b);
    });
    cb.appendChild(pals);
    var GRADS = [['linear', 'Linear'], ['radial', 'Radial'], ['mesh', 'Mesh glow'], ['pieces', 'Patches']];
    var gradSeg = c.ui.seg(GRADS, s0.grad, function (v) { set({ grad: v }); }, 'sx-seg-sm sxb-grad');
    function gradButtons() {
      var s = cur(), patches = !isV2(s) && /cloud|wisp|orb/.test(s.shape);
      [].forEach.call(gradSeg.querySelectorAll('button'), function (b, i) { b.hidden = GRADS[i][0] === 'pieces' && !patches; b.setAttribute('aria-pressed', String(GRADS[i][0] === s.grad)); });
    }
    gradButtons();
    gradSeg.setAttribute('data-le-help', 'blobs.grad');
    gradSeg.setAttribute('aria-label', 'Gradient type');
    cb.appendChild(gradSeg);
    slider(cb, 'angle', 'Direction', { reset: 90, fmt: function (v) { return Math.round(v) + '°'; } });
    host.appendChild(colSec);

    /* Softness */
    var softSec = c.ui.section('Softness');
    softSec.setAttribute('data-le-help', 'blobs.softness');
    var fb = softSec.querySelector('.sx-sec-body');
    slider(fb, 'blur');
    slider(fb, 'fade');
    host.appendChild(softSec);

    /* Grain */
    var grSec = c.ui.section('Grain & noise');
    grSec.setAttribute('data-le-help', 'blobs.grainSection');
    var gb = grSec.querySelector('.sx-sec-body');
    var grainOn = c.ui.toggle('Grain', s0.grain > 0, function (on) {
      var s = cur();
      if (!on && s.grain > 0) ST.grain = s.grain;
      set({ grain: on ? (ST.grain || 25) : 0 });
      grainCtl.hidden = !on;
    }, 'Film grain over the colour, or a stippled noise gradient');
    grainOn.classList.add('sxb-grain-on');
    grainOn.setAttribute('data-le-help', 'blobs.grainToggle');
    gb.appendChild(grainOn);
    var grainCtl = c.h('<div class="sxb-grain"></div>');
    /* Film: fine noise inside the colour. Stipple: the edge breaks into grains, a dithered noise gradient (Blur sets how far). */
    var noiseSeg = c.ui.seg([['film', 'Film grain'], ['stipple', 'Stipple']], s0.noise === 'stipple' ? 'stipple' : 'film', function (v) {
      var s = cur(), p = { noise: v };
      if (v === 'stipple') { if (s.grain < 50) p.grain = 75; if (s.blur < 30) p.blur = 42; }
      set(p);
    }, 'sx-seg-sm sxb-noise');
    noiseSeg.setAttribute('data-le-help', 'blobs.noise');
    noiseSeg.setAttribute('aria-label', 'Noise type');
    grainCtl.appendChild(noiseSeg);
    slider(grainCtl, 'grain', 'Amount', { min: 1, reset: 25 });
    slider(grainCtl, 'grainSize', 'Grain size', { reset: 1.4 });
    grainCtl.hidden = !(s0.grain > 0);
    gb.appendChild(grainCtl);
    host.appendChild(grSec);

    /* Layers: echo outlines, contour ripples, a glitch outline, satellites and outline accents, all in this one blob layer
       (organic shapes). Quick looks first, then each part. */
    var fxSec = c.ui.section('Layers');
    fxSec.classList.add('sxb-fx');
    fxSec.setAttribute('data-le-help', 'blobs.layers');
    var fxBody = fxSec.querySelector('.sx-sec-body'), fxSliders = {};
    var LOOKS = [['none', 'None', {}], ['echo', 'Echo', { echo: 3, gap: 12 }], ['ripple', 'Ripples', { ripple: 6, gap: 10, lw: 2 }], ['glitch', 'Glitch', { glitch: 1, lw: 3 }],
      ['orbit', 'Orbit', { sats: 3, geo: 2 }], ['poster', 'Poster', { ripple: 4, sats: 2, geo: 2, glitch: 1, lw: 2 }]];
    var FXS = [['echo', 'Echo outlines'], ['ripple', 'Contour ripples'], ['sats', 'Satellites'], ['geo', 'Outline accents'], ['gap', 'Spacing'], ['lw', 'Line width']];
    function setFx(patch, key) { var s = cur(); s.fx = Object.assign({}, s.fx || {}, patch); write(c, id, s, key); }
    function drawLayers() {
      fxBody.innerHTML = ''; fxSliders = {};
      var s = cur();
      if (!isV2(s)) { fxBody.appendChild(c.h('<p class="sx-note sxb-fx-note">Layers work with the organic shapes: Lobes, Bean, Drop, Comma, Pebble, Puffy, Soft star and Arch.</p>')); return; }
      var looks = c.h('<div class="sxb-looks" role="group" aria-label="Layer looks" data-le-help="blobs.layers.looks"></div>');
      LOOKS.forEach(function (lk) {
        var b = c.h('<button type="button" class="pk-chip sxb-look" data-look="' + lk[0] + '"></button>');
        b.textContent = lk[1];
        b.onclick = function () { var s1 = cur(), keep = s1.fx || {}, fx = Object.assign({ lc: keep.lc, gc: keep.gc }, lk[2]); if (!fx.lc) delete fx.lc; if (!fx.gc) delete fx.gc; s1.fx = fx; write(c, id, s1); };
        looks.appendChild(b);
      });
      fxBody.appendChild(looks);
      FXS.forEach(function (f) {
        var lim = B.fx[f[0]], fx0 = s.fx || {}, dflt = B.fxDefaults[f[0]] || 0;
        var n = c.ui.slider({ label: f[1], min: lim[0], max: lim[1], step: 1, value: fx0[f[0]] != null ? fx0[f[0]] : dflt, reset: dflt, fmt: function (v) { return String(Math.round(v)); },
          onInput: function (v, gk) { var p = {}; p[f[0]] = Math.round(v); setFx(p, 'blobfx' + f[0] + gk); } });
        n.setAttribute('data-le-help', 'blobs.layers.' + f[0]);
        fxSliders[f[0]] = n;
        fxBody.appendChild(n);
      });
      var gl = c.ui.toggle('Glitch outline', !!(s.fx && s.fx.glitch), function (on) { setFx({ glitch: on ? 1 : 0 }); }, 'Two offset coloured outlines');
      gl.classList.add('sxb-glitch-on');
      gl.setAttribute('data-le-help', 'blobs.layers.glitch');
      fxBody.appendChild(gl);
      var lcRow = c.h('<div class="sxb-lc" role="radiogroup" aria-label="Line colour" data-le-help="blobs.layers.lineColor"><span class="sxb-lc-l">Lines</span></div>');
      var opts = s.colors.concat(['#1E293B', '#FFFFFF']).filter(function (x, i, a) { return a.indexOf(x) === i; }), curLc = (s.fx && s.fx.lc) || s.colors[s.colors.length - 1];
      opts.forEach(function (col) {
        var b = c.h('<button type="button" class="sxb-lc-sw" role="radio"><i></i></button>');
        b.querySelector('i').style.background = col;
        b.setAttribute('aria-label', 'Line colour ' + col);
        b.setAttribute('aria-checked', String(col === curLc));
        b.onclick = function () { setFx({ lc: col }); drawLayers(); };
        lcRow.appendChild(b);
      });
      fxBody.appendChild(lcRow);
    }
    drawLayers();
    host.appendChild(fxSec);

    /* Layer: opacity and blend */
    var laySec = c.ui.section('Opacity & blend');
    laySec.setAttribute('data-le-help', 'blobs.layer');
    var lb = laySec.querySelector('.sx-sec-body');
    var op = c.ui.slider({ label: 'Opacity', min: 0, max: 100, step: 1, value: Math.round((l.opacity == null ? 1 : l.opacity) * 100), reset: 100, fmt: function (v) { return Math.round(v) + '%'; },
      onInput: function (v, gk) { c.scene.update(id, { opacity: Math.max(0, Math.min(1, v / 100)) }, { coalesce: 'blobop' + gk }); } });
    op.setAttribute('data-le-help', 'blobs.opacity');
    lb.appendChild(op);
    var bsel = c.h('<label class="sx-select sxb-blend" data-le-help="blobs.blend"><span>Blend</span><select class="sx-input"></select></label>');
    var sel = bsel.querySelector('select');
    BLENDS.forEach(function (b) { var o = document.createElement('option'); o.value = b[0]; o.textContent = b[1]; sel.appendChild(o); });
    sel.value = l.blend && l.blend !== 'normal' ? l.blend : 'source-over';
    sel.onchange = function () { c.scene.update(id, { blend: sel.value }); headInfo(); };
    lb.appendChild(bsel);
    host.appendChild(laySec);

    /* Presets inside the creator: apply onto this blob (its place and size stay). */
    var fold = P._fold ? P._fold(c, 'Presets', 'blobs.presets', { help: 'blobs.presets' }) : c.ui.section('Presets');
    fold.classList.add('sxb-presets');
    fold.setAttribute('data-le-count', String(B.presets.length));
    fold.setAttribute('data-le-fold-preview', 'none');
    var pbody = fold.querySelector('.sx-sec-body') || fold;
    browser(c, pbody, { q: 'pq', g: 'pgroup', onPick: function (p) { insertPreset(c, p, true); c.toast(p.name + ' applied', { action: { label: 'Undo', fn: function () { c.scene.undo(); } } }); } });
    host.appendChild(fold);

    /* Use it */
    var useSec = c.ui.section('Use it');
    useSec.setAttribute('data-le-help', 'blobs.output');
    var use = c.h('<div class="sxb-use"></div>');
    /* As the background, the first button takes it away again (the page keeps its plain colour), one undo step. */
    var asBg = U().btn(c, s0.role === 'bg' ? 'Remove background' : 'Use as background', s0.role === 'bg' ? 'trash' : 'background', 'btn btn-sm btn-ghost sxb-asbg' + (s0.role === 'bg' ? ' sxb-rmbg' : ''), function () {
      if (cur().role === 'bg') { if (c.removeBackground && c.removeBackground()) { ST.id = null; ST.view = 'gallery'; if (c.S.panel === 'blobs') c.renderPanel(true); } return; }
      useAsBackground(c, cur()); c.toast('Set as the page background'); ST.view = 'edit'; ST.force = true;
      if (inEdit) openBlobs(c); else c.renderPanel(true);
    });
    asBg.setAttribute('data-le-help', 'blobs.asBackground');
    var asEl = U().btn(c, s0.role === 'bg' ? 'Add as element' : 'Add a copy', 'layer', 'btn btn-sm btn-ghost sxb-asel', function () {
      var x = c.L(id), nid = addElement(c, cur(), x ? { opacity: x.opacity, blend: x.blend } : null);
      if (c.scene.select) c.scene.select([nid]);
      c.toast(s0.role === 'bg' ? 'Added as an element: move and resize it like any graphic' : 'A copy is on the page');
    });
    asEl.setAttribute('data-le-help', 'blobs.asElement');
    /* The blob as a vector file: the same markup the page draws (blur, grain and stipple are SVG filters), at the layer's size. */
    var svgDl = U().btn(c, 'SVG', 'download', 'btn btn-sm btn-ghost sxb-svg', function () {
      var x = c.L(id);
      if (!x) return;
      var markup = svgFile(cur(), x.w, x.h);
      if (c.download) c.download(new Blob([markup], { type: 'image/svg+xml' }), (c.safeName ? c.safeName(nameOf(cur())) : 'blob') + '.svg');
    });
    svgDl.setAttribute('aria-label', 'Download as SVG');
    svgDl.setAttribute('data-le-help', 'blobs.svg');
    use.appendChild(asBg); use.appendChild(asEl); use.appendChild(svgDl);
    useSec.querySelector('.sx-sec-body').appendChild(use);
    host.appendChild(useSec);

    var t1 = 0, drawn = s0.shape;
    VIEW = { sync: function () {
      var x = c.L(id);
      if (!isBlob(x)) { ST.view = 'gallery'; if (VIEW && VIEW._inEdit) return; c.renderPanel(true); return; }
      var s = specOf(x);
      if (s.role !== s0.role) { s0 = s; c.renderPanel(true); return; }
      if ((B.uses[s.shape] || []).some(function (k) { return !sliders[k]; }) || drawn !== s.shape) { drawn = s.shape; drawControls(); drawLayers(); } else shapeArt();
      Object.keys(sliders).forEach(function (k) { if (sliders[k].isConnected && !sliders[k].contains(document.activeElement)) sliders[k].set(s[k]); });
      Object.keys(fxSliders).forEach(function (k) { var n = fxSliders[k], fx = s.fx || {}; if (n.isConnected && !n.contains(document.activeElement)) n.set(fx[k] != null ? fx[k] : (B.fxDefaults[k] || 0)); });
      var gt = fxBody.querySelector('.sxb-glitch-on input');
      if (gt) gt.checked = !!(s.fx && s.fx.glitch);
      gradButtons();
      [].forEach.call(noiseSeg.querySelectorAll('button'), function (b, i) { b.setAttribute('aria-pressed', String((i ? 'stipple' : 'film') === (s.noise === 'stipple' ? 'stipple' : 'film'))); });
      grainOn.querySelector('input').checked = s.grain > 0; grainCtl.hidden = !(s.grain > 0);
      if (!op.contains(document.activeElement)) op.set(Math.round((x.opacity == null ? 1 : x.opacity) * 100));
      sel.value = x.blend && x.blend !== 'normal' ? x.blend : 'source-over';
      if (row._sync && !row.contains(document.activeElement)) row._sync();
      clearTimeout(t1); t1 = setTimeout(function () { if (head.isConnected) headInfo(); }, 90);
    } };
  }

  /* ---------- Selected blob: the Edit panel opens on its creator; a toolbar button too ---------- */
  var edit0 = P.edit && P.edit.render;
  if (edit0 && !P.edit._blobWrapped) {
    P.edit._blobWrapped = true;
    P.edit.render = function (c, body) {
      var l = c.one && c.one();
      if (!isBlob(l)) { if (VIEW && VIEW._inEdit) VIEW = null; return edit0.apply(this, arguments); }
      icons(c);
      ST.id = l.id; ST.view = 'edit';
      var host = c.h('<div class="sxb-panel"></div>');
      body.appendChild(host);
      editor(c, host, body, true);
      if (VIEW) VIEW._inEdit = true;
    };
    var doc0 = P.edit.doc;
    P.edit.doc = function (c) {
      var l = c.one && c.one();
      if (isBlob(l) && VIEW && VIEW._inEdit) { VIEW.sync(); return; }
      if (typeof doc0 === 'function') return doc0.apply(this, arguments);
    };
    var t0 = P.edit.title;
    P.edit.title = function (c) { var l = c.one && c.one(); return isBlob(l) ? 'Blurry blob' : (typeof t0 === 'function' ? t0.apply(this, arguments) : t0); };
  }
  hook('toolbar-add', function (c, kind, l) {
    icons(c);
    if (kind !== 'svg' || !isBlob(l)) return '';
    return '<button type="button" class="sx-tb has-text sxb-tb" data-cmd="blobEdit" data-pri="1" aria-label="Edit blob: shape, colours, blur and grain" title="Edit its shape, colours, blur and grain">' + c.ic('blob') + '<span>Edit blob</span></button>';
  });
  CMDS.blobEdit = function (c) {
    var l = c.one && c.one();
    if (isBlob(l)) ST.id = l.id; else { var b = bgLayer(c); if (b) ST.id = b.id; }
    ST.view = target(c) ? 'edit' : 'gallery'; ST.force = true;
    openBlobs(c);
  };

  /* ---------- Elements → Blurry blobs (the category le-studio-lazy.js registers calls these) ---------- */
  function openCategory(c, host, opts) {
    icons(c);
    opts = opts || {};
    var list = filtered(opts.q || '', opts.filter || 'all');
    var head = c.h('<div class="sxb-cat-head"></div>');
    var go = U().btn(c, 'Randomise a blob', 'dice', 'btn btn-ghost btn-sm sxb-cat-rand', function () {
      var id = addElement(c, B.random(rnd(), null, {}));
      if (c.scene.select) c.scene.select([id]);
      ST.id = id; ST.view = 'edit'; ST.force = true;
      openBlobs(c);
    });
    go.setAttribute('data-le-help', 'blobs.randomise');
    var cr = U().btn(c, 'Open the creator', 'blob', 'btn btn-ghost btn-sm sxb-cat-open', function () { ST.view = 'gallery'; openBlobs(c); });
    cr.setAttribute('data-le-help', 'blobs.panel');
    head.appendChild(go); head.appendChild(cr);
    host.appendChild(head);
    if (!list.length) { host.appendChild(noneFound(c, opts.q || '')); return; }
    var pick = function (p) { addFromElements(c, p); };
    /* A search or one group: the grid. Otherwise one shelf per group (3 or 4 real blobs and See all), new looks first. */
    if (opts.q || (opts.filter && opts.filter !== 'all') || !LE.pk || !LE.pk.shelf) { host.appendChild(grid(c, list, pick)); return; }
    B.groups.forEach(function (g) {
      var items = B.presets.filter(function (p) { return p.group === g; });
      if (!items.length) return;
      var gid = GID[g];
      var sh = LE.pk.shelf(host, { id: 'blobs-' + gid, title: g, count: items.length,
        preview: function (box, max) { items.slice(0, max).forEach(function (p) { box.appendChild(tile(c, p, pick)); }); },
        more: function () {
          if (opts.push) opts.push({ id: 'blobs-' + gid, title: g, render: function (pg) { var h = c.h('<div class="el-view sxb-page" data-el-cat="blurry-blobs"></div>'); pg.appendChild(h); h.appendChild(grid(c, items, pick)); } });
          else if (opts.setFilter) opts.setFilter(gid);
        } });
      if (sh && sh.el) { sh.el.classList.add('sxb-shelf'); sh.el.setAttribute('data-blob-group', gid); }
    });
  }
  function addFromElements(c, p) {
    var id = insertPreset(c, p, false);
    if (c.scene.select) c.scene.select([id]);
    c.toast(p.name + ' added', { action: { label: 'Edit blob', fn: function () { ST.id = id; ST.view = 'edit'; ST.force = true; openBlobs(c); } } });
    return id;
  }
  function search(q, limit) {
    var c = window.LEStudio;
    /* No words (the Elements home row): one from each group, the new looks first. */
    var list = String(q || '').trim() ? B.find(q, limit || 24) : B.groups.map(function (g) { return B.presets.filter(function (p) { return p.group === g; })[0]; }).filter(Boolean).slice(0, limit || 24);
    return list.map(function (p) { return { id: 'blob:' + p.id, name: p.name, thumb: thumb(p), insert: function (cc) { return addFromElements(cc || c, p); } }; });
  }
  P._blobsCategory = openCategory;

  window.LEStudioBlobs = {
    state: function () { return clone(ST); },
    insert: function (preset, c) { c = c || window.LEStudio; return typeof preset === 'string' || (preset && preset.spec) ? insertPreset(c, preset, false) : addElement(c, preset); },
    apply: function (preset, id, c) { c = c || window.LEStudio; if (id) ST.id = id; return insertPreset(c, preset, true); },
    randomise: function (id, mode, c) { randomise(c || window.LEStudio, id || ST.id, mode || 'all'); },
    /* id: an element on the page that becomes the background itself (Set as background on it) */
    useAsBackground: function (spec, c, id) { c = c || window.LEStudio; if (id && isBlob(c.L(id))) ST.id = id; return useAsBackground(c, spec); },
    write: function (id, spec, key, c) { write(c || window.LEStudio, id, spec, key); },
    edit: function (id, c) { c = c || window.LEStudio; ST.id = id || (bgLayer(c) || {}).id || null; ST.view = 'edit'; ST.force = true; if (c.S.panel === 'blobs') c.renderPanel(true); else openBlobs(c); },
    background: function (c) { var b = bgLayer(c || window.LEStudio); return b ? b.id : null; },
    search: search, open: openCategory, groups: GID, svgFile: function (id, c) { c = c || window.LEStudio; var l = c.L(id); return isBlob(l) ? svgFile(specOf(l), l.w, l.h) : null; }
  };
})();

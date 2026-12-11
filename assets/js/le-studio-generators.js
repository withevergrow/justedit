/* JustEdit studio: Waves & shapes. Thirteen generators (le-generators.js) as live tiles in Background → Gradient and
   in their own panel; a tap puts one on the page with good defaults, the editor fine-tunes it: three to five sliders, the
   colours (palette dropdown, brand kit, a photo, random), flat or gradient fills, a seed to shuffle, and "Use as
   background" or "Add as element". The graphic is an SVG layer carrying its settings (layer.gen), so selecting it later
   reopens the editor. As a background it is the bottom layer, locked, so taps on the page go to what is on top. */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var H = P._hooks = P._hooks || {};
  var CMDS = P._cmds = P._cmds || {};
  if (!LE || !LE.gen) return;
  var G = LE.gen;
  function hook(n, f) { (H[n] = H[n] || []).push(f); }
  function U() { return P._u || {}; }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function rnd() { return 1 + Math.floor(Math.random() * 999998); }
  var ICONS = {
    shuffle: '<path d="M3 7h3.5c2 0 3.2 1 4.3 2.6l2.4 4.8C14.3 16 15.5 17 17.5 17H21"/><path d="M3 17h3.5c1.4 0 2.4-.5 3.3-1.4"/><path d="M14.2 8.4C15 7.5 16 7 17.5 7H21"/><path d="M18.5 4.5L21 7l-2.5 2.5M18.5 14.5L21 17l-2.5 2.5"/>',
    chevLeft: '<path d="M15 6l-6 6 6 6"/>',
    waves: '<path d="M3 9c2.5-2 4.5-2 7 0s4.5 2 7 0 3-1.5 4-1"/><path d="M3 15c2.5-2 4.5-2 7 0s4.5 2 7 0 3-1.5 4-1"/>',
    dice: '<rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="15" cy="9" r="1.2" fill="currentColor"/><circle cx="9" cy="15" r="1.2" fill="currentColor"/>',
    photo: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-4.5 3.5 3 3-2.5 4.5 4"/>',
    layer: '<path d="M12 4 3 9l9 5 9-5z"/><path d="m3 14 9 5 9-5"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/>'
  };
  function icons(c) { if (c && c.I) Object.keys(ICONS).forEach(function (k) { if (!c.I[k]) c.I[k] = ICONS[k]; }); }
  var ST = { id: null, view: 'gallery' };

  /* ---------- Layers ---------- */
  function isGen(l) { return !!(l && l.type === 'svg' && l.gen && l.gen.kind === 'gen'); }
  function bgLayer(c) { var L = c.doc().layers; for (var i = 0; i < L.length; i++) { if (isGen(L[i]) && L[i].gen.role === 'bg') return L[i]; } return null; }
  function target(c) { var l = ST.id ? c.L(ST.id) : null; return isGen(l) ? l : null; }
  function specOf(l) { return G.clean(l.gen) || G.defaults('waves'); }
  function nameOf(s) { var t = G.type(s.type); return t ? t.name : 'Graphic'; }
  /* Settings in, picture out: the layer keeps both (one undo step per gesture key). */
  function write(c, id, spec, key) {
    var l = c.L(id);
    if (!l) return;
    var s = G.clean(spec), opts = key ? { coalesce: key } : null;
    c.scene.update(id, { gen: s, svg: G.svg(s, l.w, l.h), name: (s.role === 'bg' ? 'Background · ' : '') + nameOf(s) }, opts);
    /* As the background, the page colour is its backdrop: no other colour can show at the page's edges. */
    if (s.role === 'bg') { var bg = c.doc().background || {}; if (bg.type !== 'color' || String(bg.color).toUpperCase() !== s.colors[0] || bg.spec) c.scene.setBackground({ type: 'color', color: s.colors[0] }, opts); }
  }
  function useAsBackground(c, spec) {
    var d = c.doc(), s = G.clean(spec);
    s.role = 'bg'; s.clear = false;
    var cur = target(c), ex = bgLayer(c), id = null;
    c.batch(function () {
      if (cur && cur.gen.role !== 'bg') {
        /* The element becomes the background: page-sized, at the back, locked. */
        if (ex) c.scene.remove([ex.id]);
        c.scene.update(cur.id, { x: 0, y: 0, w: d.width, h: d.height, rotation: 0, opacity: 1 });
        c.scene.order(cur.id, 'back');
        write(c, cur.id, s);
        c.scene.lock(cur.id, true);
        id = cur.id;
      } else if (ex) { write(c, ex.id, s); id = ex.id; }
      else {
        id = c.scene.add({ type: 'svg', name: 'Background · ' + nameOf(s), x: 0, y: 0, w: d.width, h: d.height, svg: G.svg(s, d.width, d.height), gen: s });
        c.scene.order(id, 'back');
        c.scene.lock(id, true);
        c.scene.setBackground({ type: 'color', color: s.colors[0] });
      }
    });
    if (c.scene.select) c.scene.select([]);
    ST.id = id;
    return id;
  }
  function addElement(c, spec) {
    var d = c.doc(), s = G.clean(spec), t = G.type(s.type);
    s.role = 'el';
    var w, h;
    if (t.el) { w = h = Math.round(Math.min(d.width, d.height) * 0.5); if (s.type === 'squiggle') { w = Math.round(d.width * 0.7); h = Math.round(w * 0.42); } }
    else { w = Math.round(d.width * 0.6); h = Math.round(w * d.height / d.width); }
    var id = c.scene.add({ type: 'svg', name: nameOf(s), x: Math.round((d.width - w) / 2), y: Math.round((d.height - h) / 2), w: w, h: h, svg: G.svg(s, w, h), gen: s });
    ST.id = id;
    return id;
  }
  /* A tile: onto the page as the background (or into the selected generated element), good defaults. */
  function applyType(c, type) {
    var cur = target(c) || bgLayer(c);
    var s = G.defaults(type);
    if (cur && cur.gen.role === 'el' && cur.gen.type !== type) { s.role = 'el'; s.clear = !!G.type(type).el; write(c, cur.id, s); ST.id = cur.id; return cur.id; }
    if (cur && cur.gen.role === 'bg' && cur.gen.type === type) { ST.id = cur.id; return cur.id; }
    return useAsBackground(c, s);
  }

  /* Another background chosen (a gradient, a photo, another colour) replaces a generated one: the layer goes in the same
     undo step, so nothing is left covering the new background. */
  var SP = LE.Scene && LE.Scene.prototype;
  if (SP && SP.setBackground && !SP.setBackground._gen) {
    var sb0 = SP.setBackground;
    SP.setBackground = function (bg, opts) {
      var L = this._doc && this._doc.layers || [], gl = null;
      for (var i = 0; i < L.length; i++) if (isGen(L[i]) && L[i].gen.role === 'bg') { gl = L[i]; break; }
      var ours = gl && bg && bg.type === 'color' && !bg.spec && String(bg.color || '').toUpperCase() === String(gl.gen.colors[0] || '').toUpperCase();
      if (!gl || ours || (opts && opts.history === false) || typeof this._removeIds !== 'function') return sb0.apply(this, arguments);
      this._before(opts && opts.coalesce ? String(opts.coalesce) : null);
      this._removeIds([gl.id]);
      this._doc.background = clone(bg || { type: 'color', color: '#ffffff' });
      this._after();
      if (this._emitSelect) this._emitSelect();
    };
    SP.setBackground._gen = true;
  }

  /* What a tile tap does: the page background (as before) or an element (only the shapes, the page shows behind). */
  var TAP = 'bg';
  function tapSeg(c, host) {
    if (!LE.pk || !LE.pk.seg) return;
    var wrap = c.h('<div class="sxw-tap" data-le-help="gen.asElement" data-le-help-at="none"><span class="sxw-tap-l">A tap adds it</span></div>');
    host.appendChild(wrap);
    LE.pk.seg(wrap, [{ id: 'bg', label: 'As the background' }, { id: 'el', label: 'As an element' }], { value: TAP, label: 'What a tap does', onChange: function (v) { TAP = v; } });
  }
  function tapEl(c, type) {
    var s = G.defaults(type);
    if (!G.type(type).el) s.clear = true;
    var id = addElement(c, s);
    if (c.scene.select) c.scene.select([id]);
    c.toast(nameOf(s) + ' added as an element: move, resize and turn it like any layer');
    return id;
  }

  /* ---------- Tiles: Background → Gradient's section and the panel's gallery ---------- */
  function tileArt(c, type) {
    var d = c.doc(), k = 260 / Math.max(d.width, d.height);
    return G.svgUrl(G.defaults(type), Math.round(d.width * k), Math.round(d.height * k));
  }
  function tile(c, t, onPick) {
    var b = c.h('<button type="button" class="sxw-tile" role="listitem" data-gen="' + t.id + '" data-le-help="gen.type.' + t.id + '" data-le-help-at="none"><span class="sxw-art"><img alt="" decoding="async"></span><span class="sxw-name"></span></button>');
    b.querySelector('.sxw-name').textContent = t.name;
    b.setAttribute('aria-label', t.name);
    var img = b.querySelector('img');
    img.src = tileArt(c, t.id);
    var d = c.doc();
    b.querySelector('.sxw-art').style.aspectRatio = d.width + ' / ' + d.height;
    b.onclick = function () { onPick(t, b); };
    return b;
  }
  function mark(c, host) {
    var bg = bgLayer(c), cur = target(c) || bg;
    host.querySelectorAll('.sxw-tile').forEach(function (b) { b.setAttribute('aria-pressed', String(!!cur && b.getAttribute('data-gen') === cur.gen.type)); });
  }
  P._genSection = function (c, host, view) {
    icons(c);
    var sec = c.ui.section('Waves & shapes', '<span class="sx-count">' + G.types.length + '</span>');
    sec.classList.add('sxw-sec');
    sec.setAttribute('data-le-help', 'gen.section');
    tapSeg(c, sec.querySelector('.sx-sec-body'));
    var grid = c.h('<div class="sxw-grid" role="list"></div>');
    G.types.forEach(function (t) {
      grid.appendChild(tile(c, t, function (tt) {
        if (TAP === 'el') { tapEl(c, tt.id); mark(c, sec); return; }
        var cur = bgLayer(c);
        if (cur && cur.gen.type === tt.id) { ST.id = cur.id; ST.view = 'edit'; ST.force = true; openGen(c); return; }
        applyType(c, tt.id);
        mark(c, sec);
        c.toast(tt.name + ' is on the page', { action: { label: 'Fine-tune', fn: function () { ST.view = 'edit'; ST.force = true; openGen(c); } } });
      }));
    });
    sec.querySelector('.sx-sec-body').appendChild(grid);
    var open = U().btn ? U().btn(c, 'Open Waves & shapes', 'waves', 'btn btn-ghost btn-sm sxw-open', function () { ST.view = 'gallery'; openGen(c); }) : null;
    if (open) { open.setAttribute('data-le-help', 'gen.panel'); sec.querySelector('.sx-sec-body').appendChild(open); }
    host.appendChild(sec);
    mark(c, sec);
    if (view && view.sync) view.sync.push(function () { mark(c, sec); });
  };

  /* ---------- The panel ---------- */
  P.generate = {
    title: 'Waves & shapes', eyebrow: 'Generators', select: true,
    render: function (c, body) {
      icons(c);
      if (U().needProject && U().needProject(c, body)) return;
      /* Which view shows follows the page (the same rules as Blurry blobs, le-studio-blobs.js): the selected one's editor,
         unless "All waves & shapes" was pressed while it was selected; back to the list when the one being edited stops being
         the selection; one opened by a button (the page background) stays open though it is not selected. */
      var sel = c.one && c.one(), selId = isGen(sel) ? sel.id : null;
      if (selId !== ST.left) ST.left = null;
      if (ST.force) ST.byButton = ST.view === 'edit' && ST.id !== selId;
      else if (selId) { if (ST.left !== selId) { ST.id = selId; ST.view = 'edit'; ST.byButton = false; } }
      else if (ST.view === 'edit' && !ST.byButton) ST.view = 'gallery';
      ST.force = false;
      var host = c.h('<div class="sxw-panel"></div>');
      body.appendChild(host);
      var was = ST.shown;
      if (ST.view === 'edit' && (target(c) || bgLayer(c))) { if (!target(c)) ST.id = bgLayer(c).id; editor(c, host, false); }
      else { ST.view = 'gallery'; gallery(c, host); }
      ST.shown = ST.view + (ST.view === 'edit' ? ':' + ST.id : '');
      /* an editor just opened starts at its top; the list comes back where it was left */
      if (body && body.addEventListener) {
        var now = ST.shown, to = ST.view === 'edit' ? (was !== now ? 0 : null) : (was && was !== now ? ST.scroll || 0 : null);
        if (to != null) { var put = function () { if (ST.shown === now) body.scrollTop = to; }; put(); setTimeout(put, 0); }
        if (!body.__sxwScroll) { body.__sxwScroll = true; body.addEventListener('scroll', function () { if (ST.view === 'gallery' && c.S.panel === 'generate' && body.querySelector('.sxw-panel')) ST.scroll = body.scrollTop; }, { passive: true }); }
      }
    },
    doc: function (c) { if (VIEW && VIEW.sync) VIEW.sync(); }
  };
  var VIEW = null;
  /* Waves & shapes always has Back to Elements in its header. */
  function openGen(c) { c.openPanel('generate', { back: 'elements', backOpts: { tab: 'waves' } }); }
  function gallery(c, host) {
    VIEW = { sync: function () { mark(c, host); } };
    var bg = bgLayer(c);
    if (bg) {
      var s = specOf(bg);
      var card = c.h('<div class="sx-card sxw-cur"><span class="sxw-cur-art"><img alt=""></span><span class="sxg-cur-txt"><span class="sx-eyebrow">On the page</span><strong></strong><small>Background</small></span></div>');
      card.querySelector('strong').textContent = nameOf(s);
      card.querySelector('img').src = G.svgUrl(s, 120, 120);
      var ed = U().btn(c, 'Edit', 'edit', 'btn btn-gold btn-sm sxw-cur-edit', function () { ST.id = bg.id; ST.view = 'edit'; ST.force = true; c.renderPanel(true); });
      ed.setAttribute('data-le-help', 'gen.edit');
      card.appendChild(ed);
      var rm = U().btn(c, 'Remove', 'trash', 'btn btn-ghost btn-sm sxw-cur-rm', function () { if (c.removeBackground && c.removeBackground()) { ST.id = null; c.renderPanel(true); } });
      rm.setAttribute('aria-label', 'Remove background');
      rm.title = 'Remove background';
      card.appendChild(rm);
      host.appendChild(card);
    } else host.appendChild(c.h('<div class="sxg-intro"><strong>Waves &amp; shapes</strong><p>Thirteen generators for backgrounds and graphics. Tap one to put it on the page, then shape it with a few sliders.</p></div>'));
    tapSeg(c, host);
    var groups = {};
    G.types.forEach(function (t) { (groups[t.group] = groups[t.group] || []).push(t); });
    Object.keys(groups).forEach(function (g) {
      var sec = c.ui.section(g);
      var grid = c.h('<div class="sxw-grid" role="list"></div>');
      groups[g].forEach(function (t) {
        grid.appendChild(tile(c, t, function (tt) {
          if (TAP === 'el') { tapEl(c, tt.id); ST.view = 'edit'; ST.force = true; c.renderPanel(true); return; }
          var cur = bgLayer(c);
          if (cur && cur.gen.type === tt.id) { ST.id = cur.id; ST.view = 'edit'; ST.force = true; c.renderPanel(true); return; }
          applyType(c, tt.id);
          ST.view = 'edit'; ST.force = true;
          c.renderPanel(true);
        }));
      });
      sec.querySelector('.sx-sec-body').appendChild(grid);
      host.appendChild(sec);
    });
    mark(c, host);
  }

  /* ---------- The editor ---------- */
  function editor(c, host, inEdit) {
    var l = target(c);
    if (!l) { gallery(c, host); return; }
    var id = l.id, s0 = specOf(l), t = G.type(s0.type);
    var top = c.h('<div class="sxg-ed-top sxw-ed-top"><button type="button" class="sxg-back" data-le-help="gen.back" data-le-help-at="none">' + c.ic('chevLeft') + '<span>All waves &amp; shapes</span></button><span class="sxg-ed-what"></span></div>');
    top.querySelector('.sxg-ed-what').textContent = s0.role === 'bg' ? 'Page background' : 'Element';
    top.querySelector('.sxg-back').onclick = function () {
      var one = c.one && c.one();
      ST.view = 'gallery'; ST.byButton = false; ST.left = isGen(one) ? one.id : null;   /* the list stays while this one is still selected */
      if (inEdit) { if (c.scene.select) c.scene.select([]); ST.left = null; openGen(c); } else c.renderPanel(true);
    };
    host.appendChild(top);
    var head = c.h('<div class="sx-card sxg-head sxw-head"><span class="sxw-cur-art"><img alt=""></span><span class="sxg-cur-txt"><strong></strong><small></small></span></div>');
    var sh = c.h('<button type="button" class="sx-iconbtn sxw-shuffle has-label" aria-label="Shuffle: a new arrangement" title="Shuffle: a new arrangement" data-le-help="gen.shuffle" data-le-help-at="none">' + c.ic('shuffle') + '<span>Shuffle</span></button>');
    sh.onclick = function () { var s = cur(); s.seed = rnd(); write(c, id, s); };
    head.appendChild(sh);
    host.appendChild(head);
    function cur() { var x = c.L(id); return x && isGen(x) ? specOf(x) : clone(s0); }
    function headInfo() {
      var s = cur();
      head.querySelector('strong').textContent = nameOf(s);
      head.querySelector('small').textContent = (s.role === 'bg' ? 'Background' : 'Element') + ' · seed ' + s.seed;
      head.querySelector('img').src = G.svgUrl(s, 120, Math.round(120 * (c.L(id) ? c.L(id).h / c.L(id).w : 1)));
    }
    headInfo();

    /* Three to five sliders: each shows its value and resets on double-click. */
    var adj = c.ui.section('Adjust');
    adj.setAttribute('data-le-help', 'gen.controls');
    var ab = adj.querySelector('.sx-sec-body'), sliders = {};
    t.controls.forEach(function (k) {
      var key = k[0], step = k[4];
      var n = c.ui.slider({
        label: k[1], min: k[2], max: k[3], step: step, value: s0.p[key], reset: k[5],
        fmt: function (v) { return step < 1 ? (Math.round(v * 10) / 10) + '' : String(Math.round(v)); },
        onInput: function (v, gk) { var s = cur(); s.p[key] = v; write(c, id, s, 'gen' + key + gk); }
      });
      n.setAttribute('data-le-help', 'gen.control.' + key);
      sliders[key] = n;
      ab.appendChild(n);
    });
    host.appendChild(adj);

    /* Colours */
    var colSec = c.ui.section('Colours');
    colSec.setAttribute('data-le-help', 'gen.colors');
    var cb = colSec.querySelector('.sx-sec-body');
    var palHost = c.h('<div class="sxw-pal"></div>');
    cb.appendChild(palHost);
    var palNode = null;
    if (P._gradPalettePicker) {
      P._gradPalettePicker(c, function () { var s = cur(); return { colors: s.colors, palette: s.palette }; }, function (colors) {
        var s = cur(), list = colors.slice(0, 6);
        /* A pale palette keeps a pale backdrop: the lightest colour goes first when the old backdrop was light. */
        if (LE.grad && LE.grad.lab) { var light = LE.grad.lab(s.colors[0])[0] > 0.6; list.sort(function (a, b) { return light ? LE.grad.lab(b)[0] - LE.grad.lab(a)[0] : LE.grad.lab(a)[0] - LE.grad.lab(b)[0]; }); }
        s.colors = list; write(c, id, s);
      }).then(function (n) { palNode = n; if (palHost.isConnected) palHost.appendChild(n); }, function () {});
    }
    var row = P._colorRow ? P._colorRow(c, {
      get: function () { return cur().colors.slice(); }, min: 2, max: 6, first: 'Backdrop', help: 'gen.colors',
      set: function (list, key) { var s = cur(); s.colors = list; write(c, id, s, key ? 'gencol' + key : null); }
    }) : c.h('<div></div>');
    cb.appendChild(row);
    var acts = c.h('<div class="sx-chips sxg-col-acts"></div>');
    function act(label, icon, help, fn) { var b = c.h('<button type="button" class="sx-chip" data-le-help="' + help + '" data-le-help-at="none">' + c.ic(icon) + '<span>' + c.esc(label) + '</span></button>'); b.onclick = fn; acts.appendChild(b); return b; }
    act('Random colours', 'dice', 'gen.randomColors', function () {
      var s = cur(), n = s.colors.length;
      var go = function (Gr) { var lum = Gr.lab(s.colors[0])[0]; s.colors = Gr.harmonyColors(n, rnd(), lum < 0.3 ? 'dark' : lum > 0.88 ? 'light' : 'vivid'); write(c, id, s); };
      if (LE.grad) go(LE.grad); else LE.gradBoot.load(null).then(go);
    });
    act('From my photo', 'photo', 'gen.fromPhoto', function () {
      if (!P._photoColors) return;
      P._photoColors(c, Math.max(3, cur().colors.length)).then(function (list) { if (list.length >= 2) { var s = cur(); s.colors = list.reverse(); write(c, id, s); c.toast('Colours taken from your photo'); } }, function () { c.toast('Add a photo to the page first, or pick one from this device.'); });
    });
    act('Brand colours', 'brand', 'gen.brand', function () {
      (P._kitColors ? P._kitColors() : Promise.resolve([])).then(function (kit) {
        if (kit.length < 2) { c.toast('Add two or more colours to your brand kit first.', { action: { label: 'Brand kit', fn: function () { c.openPanel('brand'); } } }); return; }
        var s = cur(); s.colors = kit.slice(0, 6); write(c, id, s);
      });
    });
    act('Reverse', 'swap', 'gen.reverse', function () { var s = cur(); s.colors = s.colors.slice(1).reverse().concat([]); s.colors.unshift(cur().colors[0]); write(c, id, s); });
    cb.appendChild(acts);
    var fillSeg = c.ui.seg([['flat', 'Flat colour'], ['gradient', 'Gradient']], s0.fill, function (v) { var s = cur(); s.fill = v; write(c, id, s); }, 'sx-seg-sm sx-seg-fill sxw-fill');
    fillSeg.setAttribute('data-le-help', 'gen.fill');
    cb.appendChild(fillSeg);
    var clear = c.ui.toggle('See-through backdrop', !!s0.clear, function (on) { var s = cur(); s.clear = !!on; write(c, id, s); }, 'Only the shapes; the page shows behind');
    clear.setAttribute('data-le-help', 'gen.clear');
    if (s0.role === 'bg') clear.hidden = true;
    cb.appendChild(clear);
    host.appendChild(colSec);

    /* Use it */
    var useSec = c.ui.section('Use it');
    useSec.setAttribute('data-le-help', 'gen.output');
    var use = c.h('<div class="sxg-use sxw-use"></div>');
    /* As the background, the first button takes it away again (the page keeps its plain colour), one undo step. */
    var asBg = s0.role === 'bg'
      ? U().btn(c, 'Remove background', 'trash', 'btn btn-sm btn-ghost sxw-asbg sxw-rmbg', function () { if (c.removeBackground && c.removeBackground()) { ST.id = null; ST.view = 'gallery'; if (c.S.panel === 'generate') c.renderPanel(true); } })
      : U().btn(c, 'Use as background', 'background', 'btn btn-sm btn-gold sxw-asbg', function () { useAsBackground(c, cur()); c.toast('Set as the page background'); ST.view = 'edit'; ST.force = true; openGen(c); });
    asBg.setAttribute('data-le-help', 'gen.asBackground');
    var asEl = U().btn(c, 'Add as element', 'layer', 'btn btn-sm ' + (s0.role === 'bg' ? 'btn-gold' : 'btn-ghost') + ' sxw-asel', function () { addElement(c, cur()); c.toast('Added as an element: move and resize it like any graphic'); });
    asEl.setAttribute('data-le-help', 'gen.asElement');
    var svgDl = U().btn(c, 'SVG', 'download', 'btn btn-ghost btn-sm sxw-svg', function () {
      var x = c.L(id); if (!x) return;
      c.download(new Blob([G.svg(cur(), x.w, x.h)], { type: 'image/svg+xml' }), (c.safeName ? c.safeName(nameOf(cur())) : 'shape') + '.svg');
    });
    svgDl.setAttribute('aria-label', 'Download as SVG');
    svgDl.setAttribute('data-le-help', 'gen.svg');
    [asBg, asEl, svgDl].forEach(function (n) { use.appendChild(n); });
    useSec.querySelector('.sx-sec-body').appendChild(use);
    host.appendChild(useSec);

    var t1 = 0;
    VIEW = { sync: function () {
      var x = c.L(id);
      if (!isGen(x)) { ST.view = 'gallery'; c.renderPanel(true); return; }
      var s = specOf(x);
      if (s.type !== s0.type || s.role !== s0.role) { s0 = s; c.renderPanel(true); return; }
      Object.keys(sliders).forEach(function (k) { sliders[k].set(s.p[k]); });
      if (row._sync && !row.contains(document.activeElement)) row._sync();
      if (palNode && palNode._sync) palNode._sync();
      clearTimeout(t1); t1 = setTimeout(function () { if (head.isConnected) headInfo(); }, 120);
    } };
  }

  /* ---------- Selected generated layer: the Edit panel opens on its editor; a toolbar button too ---------- */
  var edit0 = P.edit && P.edit.render;
  if (edit0 && !P.edit._genWrapped) {
    P.edit._genWrapped = true;
    P.edit.render = function (c, body) {
      var l = c.one && c.one();
      if (!isGen(l)) { if (VIEW && VIEW._inEdit) VIEW = null; return edit0.apply(this, arguments); }
      icons(c);
      ST.id = l.id; ST.view = 'edit';
      var host = c.h('<div class="sxw-panel"></div>');
      body.appendChild(host);
      editor(c, host, true);
      if (VIEW) VIEW._inEdit = true;
    };
    var doc0 = P.edit.doc;
    P.edit.doc = function (c) {
      var l = c.one && c.one();
      if (isGen(l) && VIEW && VIEW._inEdit) { VIEW.sync(); return; }
      if (typeof doc0 === 'function') return doc0.apply(this, arguments);
    };
  }
  hook('toolbar-add', function (c, kind, l) {
    icons(c);
    if (kind !== 'svg' || !isGen(l)) return '';
    return '<button type="button" class="sx-tb has-text sxw-tb" data-cmd="genEdit" data-pri="1" aria-label="Edit ' + c.esc(nameOf(l.gen)) + '" title="Edit its waves, shapes and colours">' + c.ic('waves') + '<span>Edit shapes</span></button>';
  });
  CMDS.genEdit = function (c) {
    var l = c.one && c.one();
    if (isGen(l)) ST.id = l.id; else { var b = bgLayer(c); if (b) ST.id = b.id; }
    ST.view = target(c) ? 'edit' : 'gallery'; ST.force = true;
    openGen(c);
  };

  window.LEStudioGenerators = {
    state: function () { return clone(ST); },
    apply: function (type, c) { return applyType(c || window.LEStudio, type); },
    /* id: an element on the page that becomes the background itself (Set as background on it) */
    useAsBackground: function (spec, c, id) { c = c || window.LEStudio; if (id && isGen(c.L(id))) ST.id = id; return useAsBackground(c, spec); },
    addElement: function (spec, c) { return addElement(c || window.LEStudio, spec); },
    tap: function (v) { if (v === 'bg' || v === 'el') TAP = v; return TAP; },
    write: function (id, spec, key, c) { write(c || window.LEStudio, id, spec, key); },
    edit: function (id, c) { c = c || window.LEStudio; ST.id = id || (bgLayer(c) || {}).id || null; ST.view = 'edit'; ST.force = true; if (c.S.panel === 'generate') c.renderPanel(true); else openGen(c); },
    background: function (c) { var b = bgLayer(c || window.LEStudio); return b ? b.id : null; }
  };
})();

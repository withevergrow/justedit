/* JustEdit Design Studio: the Fill control of a selected shape (Edit shape → Fill). Tabs Solid · Gradient · Pattern · Photo,
   presets first, then the editors that already exist for the advanced part:
   - Solid: the live colour, document colours and the palette, the full picker, no fill.
   - Gradient: simple two- and three-colour blends (linear, radial: drawn as vectors), then the Gradient Studio's grainy, mesh,
     aurora, conic… looks (le-gradients.js, a { type: 'rich' } fill). A rich fill's full editor follows this control
     (le-studio-gradients.js puts it under it).
   - Pattern: ready-made icon and emoji patterns, the ones made from our icon packs, and the pattern maker for this shape
     ({ type: 'pattern' } fill, drawn by le-motif.js).
   - Photo: one of the design's photos inside this shape (the shape becomes a framed photo with the same outline).
   Every fill is plain data on the layer (docs/FORMAT-DESIGN.md "Fills"), so the canvas, PNG / JPG / PDF and the design file draw
   the same thing. Loaded by le-studio-lazy.js before the Edit panel draws a shape. */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  if (!LE) return;
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function need(id) { return LE.modules && LE.modules.need ? LE.modules.need(id) : Promise.reject(new Error('no loader')); }
  function U() { return P._u || {}; }
  function kindOf(f) {
    if (!f || typeof f === 'string' || f.type === 'solid' || f.type === 'none') return 'solid';
    if (f.type === 'pattern') return 'pattern';
    return 'gradient';
  }
  /* The tab a person chose stays while the same shape is selected (choosing Pattern on a solid shape shows the patterns). */
  var VIEW = { id: null, tab: null, gtype: '', gall: false, pgroup: '' };
  var LAST_FILL = {};   /* the fill before No fill, per layer, so turning it back on restores it */
  var TYPE_NAMES = { mesh: 'Mesh', blobs: 'Blobs', aurora: 'Aurora', swirl: 'Swirl', stripes: 'Stripes', spot: 'Glow', linear: 'Linear', radial: 'Radial', conic: 'Conic' };

  function shapesOf(c, ids) { return ids.map(function (id) { return c.L(id); }).filter(function (x) { return x && x.type === 'shape'; }); }
  function put(c, ids, fill, key) {
    var run = function () { ids.forEach(function (id) { if (c.L(id)) c.scene.update(id, { fill: clone(fill) }, key ? { coalesce: key } : null); }); };
    if (c.batch) c.batch(run); else run();
  }
  /* Redraws the panel (a new kind of fill brings its own controls) and puts focus back on the control that was used. */
  function redraw(c, sel) {
    c.renderPanel(true);
    if (!sel) return;
    var n = c.E.panelBody.querySelector(sel);
    if (n) try { n.focus({ preventScroll: true }); } catch (e) {}
  }
  function tileEl(c, id, label, pressed, cls) {
    var t = c.h('<button type="button" class="sxf-tile' + (cls ? ' ' + cls : '') + '" data-id="' + c.esc(id) + '" data-lazy="1" aria-pressed="' + !!pressed + '"><i class="sxf-art" aria-hidden="true"></i><span class="sxf-name"></span></button>');
    t.querySelector('.sxf-name').textContent = label;
    t.setAttribute('aria-label', label);
    return t;
  }
  function wait(c, host) { var n = c.h('<div class="le-load-wait" aria-busy="true"><span class="skel skel-cards"></span></div>'); host.appendChild(n); return n; }
  function fail(c, host, what) { host.innerHTML = ''; host.appendChild(c.h('<p class="sx-note">' + c.esc(what) + ' did not load. Check your connection and open this tab again.</p>')); }

  /* ---------- Solid ---------- */
  function solidTab(c, host, l, ids) {
    var cur = function () { var x = c.L(l.id); return x && x.fill && x.fill.type === 'solid' ? x.fill.color : (x && x.fill && x.fill.type === 'none' ? 'transparent' : null); };
    var row = c.h('<div class="sxf-solid-row"></div>');
    var sw = c.ui.swatchBtn(function () { var x = c.L(l.id); return x ? x.fill : null; }, 'Fill colour', function (b) {
      var x = c.L(l.id);
      c.colorPop(b, { value: x && x.fill && x.fill.type === 'solid' ? x.fill.color : '#7457F0', title: 'Fill colour', onChange: function (v, key) {
        if (typeof v === 'string') put(c, ids, { type: 'solid', color: v }, key);
      } });
    });
    sw.setAttribute('data-le-help', 'edit.fill.solid');
    row.appendChild(sw);
    var none = c.h('<button type="button" class="btn btn-ghost btn-sm sxf-none" aria-pressed="false">' + c.ic('x') + '<span>No fill</span></button>');
    none.setAttribute('data-le-help', 'edit.fill.none');
    none.onclick = function () {
      var x = c.L(l.id);
      if (!x) return;
      var off = x.fill && x.fill.type === 'none';
      if (!off) LAST_FILL[l.id] = clone(x.fill);
      put(c, ids, off ? (LAST_FILL[l.id] || { type: 'solid', color: '#7457F0' }) : { type: 'none' });
      if (!off && !(x.stroke && x.stroke.width)) c.toast('No fill: give it a border to see its outline.', { action: { label: 'Add border', fn: function () { ids.forEach(function (id) { c.scene.update(id, { stroke: { width: Math.max(2, Math.round(Math.min(x.w, x.h) * 0.03)), color: '#17131F', cap: 'round', join: 'round' } }); }); } } });
    };
    row.appendChild(none);
    host.appendChild(row);
    var colors = [];
    (c.docColors ? c.docColors() : []).concat(c.PALETTE || []).forEach(function (v) { if (typeof v === 'string' && /^#/.test(v) && colors.map(function (x) { return x.toLowerCase(); }).indexOf(v.toLowerCase()) < 0) colors.push(v); });
    var pal = LE.pk && LE.pk.swatches ? LE.pk.swatches(host, colors.slice(0, 31), { label: 'Fill colours', value: cur(), max: 16, onPick: function (v) { put(c, ids, { type: 'solid', color: v }); c.addRecent && c.addRecent(v); },
      picker: function () { sw.click(); } }) : null;
    /* Pressed swatch and the No fill toggle follow the layer (syncSwatches in le-studio.js). */
    var live = c.h('<span hidden data-live></span>');
    live._live = function () { var x = c.L(l.id); return x ? x.fill : null; };
    live._paint = function () { var v = cur(); if (pal) pal.set(v); none.setAttribute('aria-pressed', String(v === 'transparent')); };
    host.appendChild(live);
    live._paint();
  }

  /* ---------- Gradient ---------- */
  function gradientTab(c, host, l, ids) {
    var f0 = c.L(l.id).fill || {};
    /* Simple blends: vector gradients (they stay sharp in a PDF). */
    var simple = c.h('<div class="sxf-sub"><div class="sxf-sub-h"><span>Simple</span></div><div class="sxf-chips" role="group" aria-label="Simple gradients"></div></div>');
    simple.setAttribute('data-le-help', 'edit.fill.simple');
    var chips = simple.querySelector('.sxf-chips');
    (c.GRADIENTS || []).forEach(function (g, i) {
      ['linear', 'radial'].forEach(function (t) {
        if (t === 'radial' && i > 5) return;
        var on = (f0.type === t) && JSON.stringify(f0.colors) === JSON.stringify(g);
        var b = c.h('<button type="button" class="sxf-chip" aria-pressed="' + on + '" data-g="' + t + i + '"></button>');
        b.setAttribute('aria-label', (t === 'radial' ? 'Radial' : 'Linear') + ' gradient ' + g.join(' to '));
        b.style.background = t === 'radial' ? 'radial-gradient(circle,' + g.join(',') + ')' : 'linear-gradient(135deg,' + g.join(',') + ')';
        b.onclick = function () { var cur = c.L(l.id).fill || {}; put(c, ids, { type: t, colors: g.slice(), angle: cur.type === 'linear' ? (cur.angle || 45) : 45 }); VIEW.tab = 'gradient'; redraw(c, '[data-g="' + t + i + '"]'); };
        chips.appendChild(b);
      });
    });
    host.appendChild(simple);
    if (f0.type === 'linear' || f0.type === 'radial') host.appendChild(simpleEditor(c, l, ids, f0));
    /* Gradient Studio looks */
    var sec = c.h('<div class="sxf-sub"><div class="sxf-sub-h"><span>Grainy, mesh &amp; more</span><small class="sxf-count"></small></div></div>');
    sec.setAttribute('data-le-help', 'gradients.studio');
    host.appendChild(sec);
    var w8 = wait(c, sec);
    need('gradients').then(function () { return LE.grad || LE.gradBoot.load(c.scene); }).then(function (G) {
      w8.remove();
      if (!sec.isConnected && !host.isConnected) return;
      var list = (G.studioPresets || []).concat((G.featured || []).map(function (id) { return G.preset(id); }).filter(Boolean));
      sec.querySelector('.sxf-count').textContent = String(list.length);
      var types = [''];
      list.forEach(function (p) { if (p.type && types.indexOf(p.type) < 0 && TYPE_NAMES[p.type]) types.push(p.type); });
      var row = LE.pk && LE.pk.chips ? LE.pk.chips(sec, types.map(function (t) { return { id: t || 'all', label: t ? TYPE_NAMES[t] : 'All' }; }), { value: VIEW.gtype || 'all', label: 'Gradient kinds', onChange: function (id) { VIEW.gtype = id === 'all' ? '' : id; draw(); } }) : null;
      void row;
      var grid = c.h('<div class="sxf-grid" role="list"></div>');
      sec.appendChild(grid);
      var more = c.h('<button type="button" class="pk-more sxf-more"></button>');
      sec.appendChild(more);
      more.onclick = function () { VIEW.gall = !VIEW.gall; draw(); };
      function curId() { var x = c.L(l.id); return x && x.fill && x.fill.type === 'rich' && x.fill.gradient ? x.fill.gradient.id : null; }
      function draw() {
        grid.innerHTML = '';
        var items = list.filter(function (p) { return !VIEW.gtype || p.type === VIEW.gtype; });
        var cap = VIEW.gtype || VIEW.gall ? items.length : 9;
        items.slice(0, cap).forEach(function (p) {
          var t = tileEl(c, p.id, p.name, curId() === p.id);
          t.setAttribute('role', 'listitem');
          t.setAttribute('aria-label', p.name + ', ' + (TYPE_NAMES[p.type] || 'gradient'));
          t._p = p;
          t.onclick = function () {
            var spec = clone(p.spec);
            if (window.LEStudioGradients && LEStudioGradients.applyFill) LEStudioGradients.applyFill(ids, spec, c);
            else put(c, ids, { type: 'rich', color: spec.colors[0], gradient: spec });
            VIEW.tab = 'gradient';
            redraw(c, '.sxf-tile[data-id="' + p.id + '"]');
          };
          grid.appendChild(t);
        });
        more.hidden = items.length <= 9 || !!VIEW.gtype;
        more.textContent = VIEW.gall ? 'Show fewer' : 'Show all ' + items.length;
        var paint = function (n) { if (n._p && window.LEStudioGradients && LEStudioGradients.paint) { var k = Math.min(2, window.devicePixelRatio || 1); LEStudioGradients.paint(n.querySelector('.sxf-art'), n._p.spec, 96 * k, 72 * k); } };
        if (c.ui.lazy) c.ui.lazy(grid, paint); else [].forEach.call(grid.children, paint);
      }
      draw();
    }, function () { fail(c, sec, 'Gradients'); });
  }
  /* A linear or radial fill: its colours, its angle and the kind. */
  function simpleEditor(c, l, ids, f) {
    var box = c.h('<div class="sxf-simple"></div>');
    var stops = c.h('<div class="sx-stops"></div>');
    (f.colors || []).forEach(function (col, i) {
      var live = function () { var x = c.L(l.id); return x && x.fill && x.fill.colors ? x.fill.colors[i] : col; };
      stops.appendChild(c.ui.swatchBtn(live, 'Colour ' + (i + 1), function (b) {
        c.colorPop(b, { value: live(), title: 'Gradient colour', onChange: function (v, key) { var cur = c.L(l.id).fill; if (!cur || !cur.colors) return; var cols = cur.colors.slice(); cols[i] = v; put(c, ids, Object.assign({}, cur, { colors: cols }), key); } });
      }));
    });
    if ((f.colors || []).length < 5) {
      var add = c.h('<button type="button" class="sx-iconbtn has-label" aria-label="Add a colour" title="Add a colour">' + c.ic('plus') + '<span>Add</span></button>');
      add.onclick = function () { var cur = c.L(l.id).fill; put(c, ids, Object.assign({}, cur, { colors: cur.colors.concat([cur.colors[cur.colors.length - 1] || '#F2D594']) })); redraw(c, '.sxf-simple .sx-iconbtn'); };
      stops.appendChild(add);
    }
    box.appendChild(stops);
    box.appendChild(c.ui.seg([['linear', 'Linear'], ['radial', 'Radial']], f.type, function (t) { var cur = c.L(l.id).fill; put(c, ids, Object.assign({}, cur, { type: t })); redraw(c); }, 'sx-seg-sm'));
    if (f.type === 'linear') box.appendChild(c.ui.slider({ label: 'Angle', min: 0, max: 360, value: f.angle || 0, reset: 45, fmt: function (v) { return v + '°'; }, onInput: function (v, key) { var cur = c.L(l.id).fill; put(c, ids, Object.assign({}, cur, { angle: v }), key); } }));
    return box;
  }

  /* ---------- Pattern ---------- */
  /* Motif sizes are a share of what they fill: a pattern made for the page keeps its motif size inside a smaller shape. */
  function forShape(c, spec, l) {
    var s = LE.Scene && LE.Scene.motifOf ? LE.Scene.motifOf(spec) : clone(spec);
    if (!s) return null;
    var d = c.doc();
    if (!spec._forShape) s.size = clamp(s.size * Math.min(d.width, d.height) / Math.max(1, Math.min(l.w, l.h)), 0.04, 0.4);
    return s;
  }
  function putPattern(c, ids, spec, key) {
    var run = function () {
      ids.forEach(function (id) {
        var x = c.L(id);
        var s = x && forShape(c, spec, x);
        if (s) c.scene.update(id, { fill: { type: 'pattern', color: s.colors[0], pattern: s } }, key ? { coalesce: key } : null);
      });
    };
    if (c.batch) c.batch(run); else run();
  }
  function patternTab(c, host, l, ids) {
    var f0 = c.L(l.id).fill || {};
    var top = c.h('<div class="sxf-pat-top"></div>');
    host.appendChild(top);
    var make = U().btn ? U().btn(c, f0.type === 'pattern' ? 'Edit pattern' : 'Make your own', 'sparkle', 'btn btn-ghost btn-sm sxf-make', function () { c.cmd('patternEdit'); }) : null;
    if (make) { make.setAttribute('data-le-help', 'background.maker.applyShape'); top.appendChild(make); }
    if (f0.type === 'pattern' && f0.pattern) {
      var sz = c.ui.slider({ label: 'Motif size', min: 4, max: 40, value: Math.round(f0.pattern.size * 100), reset: Math.round(f0.pattern.size * 100), fmt: function (v) { return v + '%'; }, onInput: function (v, key) {
        var x = c.L(l.id);
        if (!x || !x.fill || x.fill.type !== 'pattern') return;
        var s = clone(x.fill.pattern); s.size = v / 100; s._forShape = true;
        putPattern(c, ids, s, key);
      } });
      sz.setAttribute('data-le-help', 'background.patterns.size');
      host.appendChild(sz);
      var sp = c.ui.slider({ label: 'Spacing', min: 0, max: 300, step: 5, value: Math.round(f0.pattern.spacing * 100), reset: 60, fmt: function (v) { return v + '%'; }, onInput: function (v, key) {
        var x = c.L(l.id);
        if (!x || !x.fill || x.fill.type !== 'pattern') return;
        var s = clone(x.fill.pattern); s.spacing = v / 100; s._forShape = true;
        putPattern(c, ids, s, key);
      } });
      sp.setAttribute('data-le-help', 'background.patterns.spacing');
      host.appendChild(sp);
    }
    var sec = c.h('<div class="sxf-sub"><div class="sxf-sub-h"><span>Ready-made</span><small class="sxf-count"></small></div></div>');
    sec.setAttribute('data-le-help', 'background.patterns.presets');
    host.appendChild(sec);
    var w8 = wait(c, sec);
    need('patterns').then(function () {
      if (!window.LEStudioPatterns) throw new Error('patterns');
      return LEStudioPatterns.presets();
    }).then(function (list) {
      w8.remove();
      sec.querySelector('.sxf-count').textContent = String(list.length);
      var groups = [''];
      list.forEach(function (p) { if (p.group && groups.indexOf(p.group) < 0) groups.push(p.group); });
      if (LE.pk && LE.pk.chips && groups.length > 2) LE.pk.chips(sec, groups.map(function (g) { return { id: g || 'all', label: g || 'All' }; }), { value: VIEW.pgroup || 'all', label: 'Pattern themes', onChange: function (id) { VIEW.pgroup = id === 'all' ? '' : id; draw(); } });
      var grid = c.h('<div class="sxf-grid" role="list"></div>');
      sec.appendChild(grid);
      function curId() { var x = c.L(l.id); return x && x.fill && x.fill.type === 'pattern' && x.fill.pattern ? x.fill.pattern.id : null; }
      function draw() {
        grid.innerHTML = '';
        list.forEach(function (p) {
          if (VIEW.pgroup && p.group !== VIEW.pgroup) return;
          var t = tileEl(c, p.id, p.name, curId() === p.id, 'is-pattern');
          t.setAttribute('role', 'listitem');
          t.setAttribute('aria-label', p.name + ' pattern');
          t._p = p;
          t.onclick = function () { putPattern(c, ids, p.spec); if (LEStudioPatterns.remember) LEStudioPatterns.remember(p.spec); VIEW.tab = 'pattern'; redraw(c, '.sxf-tile[data-id="' + p.id + '"]'); };
          grid.appendChild(t);
        });
        var paint = function (n) { if (n._p) LEStudioPatterns.thumb(c, n.querySelector('.sxf-art'), n._p.spec, 96, 72); };
        if (c.ui.lazy) c.ui.lazy(grid, paint); else [].forEach.call(grid.children, paint);
      }
      draw();
      /* Patterns made from our icon packs: the pattern maker's gallery, fetched when this fold is first opened. */
      var fold = P._fold ? P._fold(c, 'Made from our icons', 'edit.fill.icons', { help: 'pattern.gallery' }) : null;
      if (fold) {
        host.appendChild(fold);
        var fb = fold.querySelector('.sx-sec-body') || fold;
        var go = function () {
          if (fold._done) return;
          fold._done = true;
          LEStudioPatterns.gallery(c, fb, { onPick: function (spec) { putPattern(c, ids, spec); VIEW.tab = 'pattern'; redraw(c); } }).catch(function () { fail(c, fb, 'Icon patterns'); });
        };
        fold.addEventListener('toggle', function () { if (fold.open) go(); });
        if (fold.open) go();
      }
    }).catch(function () { fail(c, sec, 'Patterns'); });
  }

  /* ---------- Photo: the shape becomes a framed photo with the same outline ---------- */
  function photoTab(c, host, l, ids) {
    var p = c.S.project;
    var list = Object.keys((p && p.assets) || {}).filter(function (id) { return c.isUserPhoto ? c.isUserPhoto(id) : true; }).filter(function (id) { return c.mem && c.mem[id] && c.mem[id].canvas; }).reverse().slice(0, 12);
    host.appendChild(c.h('<p class="sx-note is-muted">Puts a photo inside this outline. It becomes a framed photo: drag to move it, double-click to crop.</p>'));
    var grid = c.h('<div class="sxf-grid is-photos" role="list"></div>');
    list.forEach(function (id) {
      var t = tileEl(c, id, 'Photo', false, 'is-photo');
      t.setAttribute('role', 'listitem');
      t.setAttribute('aria-label', 'Put this photo in the shape');
      c.thumbUrl(id).then(function (u) { if (u) t.querySelector('.sxf-art').style.backgroundImage = 'url("' + u + '")'; });
      t.onclick = function () { toPhoto(c, l.id, id); };
      grid.appendChild(t);
    });
    if (list.length) host.appendChild(grid);
    var add = U().btn ? U().btn(c, list.length ? 'Upload another photo' : 'Upload a photo', 'upload', 'btn btn-ghost btn-sm sxf-upload', function () {
      VIEW.tab = 'photo';
      c.pickFiles('add');
    }) : null;
    if (add) host.appendChild(add);
  }
  function toPhoto(c, shapeId, assetId) {
    var l = c.L(shapeId), m = c.mem && c.mem[assetId];
    if (!l || !m || !m.canvas) return;
    var crop = c.coverCrop(m.canvas.width, m.canvas.height, null, l.w, l.h, null);
    var st = l.stroke && l.stroke.width ? { width: l.stroke.width, color: l.stroke.color } : null;
    var id = null;
    c.batch(function () {
      id = c.scene.add({ type: 'image', src: assetId, name: (l.name || 'Shape') + ' photo', x: l.x, y: l.y, w: l.w, h: l.h, rotation: l.rotation || 0, opacity: l.opacity, shadow: l.shadow, flipX: l.flipX, flipY: l.flipY,
        crop: crop, mask: l.shape, radius: l.radius || (l.params && l.params.radius) || 0, border: st });
      /* the photo takes the shape's place in the stack */
      var to = c.scene.layers().map(function (x) { return x.id; }).indexOf(shapeId);
      if (to >= 0) c.scene.order(id, to);
      c.scene.remove([shapeId]);
    });
    if (id) c.scene.select([id]);
    c.toast('Photo placed in the shape', { action: { label: 'Undo', fn: function () { c.scene.undo(); } } });
  }

  /* ---------- The control ---------- */
  P._shapeFill = function (c, body, l, ids) {
    if (c.isOpenShape(l.shape)) return;   /* a line is all border */
    var pk = LE.pk;
    ids = shapesOf(c, ids).map(function (x) { return x.id; });
    var sec = c.ui.section('Fill');
    sec.classList.add('sxf-fill');
    sec.setAttribute('data-le-help', 'edit.fill');
    var sb = sec.querySelector('.sx-sec-body');
    if (VIEW.id !== l.id) { VIEW.id = l.id; VIEW.tab = null; }
    var tab = VIEW.tab || kindOf(l.fill);
    var panes = {};
    ['solid', 'gradient', 'pattern', 'photo'].forEach(function (k) { panes[k] = c.h('<div class="sxf-pane" data-pane="' + k + '"></div>'); });
    var items = [
      { id: 'solid', label: 'Solid', panel: panes.solid, help: 'edit.fill.solid' },
      { id: 'gradient', label: 'Gradient', panel: panes.gradient, help: 'edit.fill.gradient' },
      { id: 'pattern', label: 'Pattern', panel: panes.pattern, help: 'edit.fill.pattern' },
      { id: 'photo', label: 'Photo', panel: panes.photo, help: 'edit.fill.photo' }
    ];
    var drawn = {};
    function draw(t) {
      if (drawn[t]) return;
      drawn[t] = true;
      try {
        if (t === 'solid') solidTab(c, panes.solid, l, ids);
        else if (t === 'gradient') gradientTab(c, panes.gradient, l, ids);
        else if (t === 'pattern') patternTab(c, panes.pattern, l, ids);
        else photoTab(c, panes.photo, l, ids);
      } catch (e) { console.error(e); }
    }
    if (pk && pk.seg) {
      var sg = pk.seg(sb, items, { value: tab, label: 'Fill type', onChange: function (t) { VIEW.tab = t; draw(t); } });
      /* tabs are tight: their explainers show on a pause or ? / F1, without an "i" inside the tab */
      [].forEach.call(sg.el.querySelectorAll('[role="tab"]'), function (b) { b.setAttribute('data-le-help-at', 'none'); });
    }
    else sb.appendChild(c.ui.seg(items.map(function (x) { return [x.id, x.label]; }), tab, function (t) { VIEW.tab = t; items.forEach(function (x) { x.panel.hidden = x.id !== t; }); draw(t); }, 'sx-seg-sm'));
    items.forEach(function (x) { x.panel.hidden = x.id !== tab; sb.appendChild(x.panel); });
    draw(tab);
    body.appendChild(sec);
  };
  /* Re-selecting another shape starts from its own kind of fill. */
  (P._hooks = P._hooks || {}).select = P._hooks.select || [];
  P._hooks.select.push(function () { VIEW.tab = null; VIEW.id = null; });

  window.LEStudioShapeFill = { kindOf: kindOf, view: function () { return clone(VIEW); }, toPhoto: function (shapeId, assetId, c) { return toPhoto(c || window.LEStudio, shapeId, assetId); } };
})();

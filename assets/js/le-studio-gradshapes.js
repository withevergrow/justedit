/* JustEdit studio: Elements → Gradients, "Gradient shapes". Every background gradient (the 134 earlier styles and the 47 grainy
   looks of Background → Gradient) as a real thumbnail. A tap adds it as a shape filled with it, in the middle of the page; a
   drag puts it where it is dropped. A row of chips above the grid chooses the shape the next one becomes (Rectangle, Circle,
   Blob, Arch, Star: remembered). The shape is drawn and filled by the existing code (le-studio-gradients.js addShape, a
   { type: 'rich' } fill), so it can be turned into any other shape later and its gradient edited in Edit shape → Fill.
   After them, the classic gradients (the plain linear, radial, conic and mesh ones of Background → Gradient → Classic) are their own
   shelf with the same tap, drag and right-click.
   Loaded by le-studio-lazy.js ("gradshapes") when Elements opens Gradients; Elements calls P._gradShapes(c, host, opts). */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  if (!LE) return;
  var KINDS = { mesh: 'Mesh', blobs: 'Blobs', aurora: 'Aurora', swirl: 'Swirl', stripes: 'Stripes', spot: 'Glow', linear: 'Linear', radial: 'Radial', conic: 'Conic' };
  var VIEW = { kind: '', all: false, classicAll: false };
  function GS() { return window.LEStudioGradients; }
  function engine() { return LE.grad ? Promise.resolve(LE.grad) : LE.gradBoot.load(null); }
  /* One list: the grainy looks first (the newer, richer ones), then the earlier styles. */
  function listOf(G) {
    var seen = {}, out = [];
    (G.studioPresets || []).concat(G.presets || []).forEach(function (p) { if (p && !seen[p.id]) { seen[p.id] = 1; out.push(p); } });
    return out;
  }
  function kindName(G, p) {
    if (KINDS[p.type]) return KINDS[p.type];
    var t = G.type ? G.type(p.type) : null;
    return t ? t.name : 'Gradient';
  }
  function paint(n) {
    if (!n._p || n._done) return;
    n._done = true;
    var k = Math.min(2, window.devicePixelRatio || 1);
    GS().paint(n.querySelector('.gs-art'), n._p.spec, Math.round(120 * k), Math.round(120 * k));
  }
  function tile(c, G, p) {
    var kn = kindName(G, p);
    var b = c.h('<button type="button" class="sx-tile gs-tile" data-id="' + c.esc(p.id) + '"><i class="gs-art" aria-hidden="true"></i></button>');
    b.setAttribute('aria-label', 'Add ' + p.name + ' (' + kn + ' gradient) as a shape');
    b.title = p.name + ' · ' + kn;
    b._p = p;
    b.onclick = function () { GS().addShape(p.spec, { name: p.name }, c); };
    if (P._u && P._u.draggable) P._u.draggable(b, { kind: 'gradshape', id: p.id });
    b.addEventListener('contextmenu', function (e) {
      e.preventDefault();
      if (!LE.pk || !LE.pk.menu) return;
      LE.pk.popover(b, LE.pk.menu([
        { label: 'Add as a shape', icon: 'plus', onClick: function () { GS().addShape(p.spec, { name: p.name }, c); } },
        { label: 'Use as the page background', onClick: function () { GS().applyPage(p.spec, c); } }
      ]), { title: p.name });
    });
    return b;
  }
  /* The few shown on the Elements home row: featured gradients, as small pictures drawn by the same engine. */
  /* The classic gradients: their own shelf under the rich ones. */
  function classicShelf(c, host, o) {
    var list = GS().classicList ? GS().classicList() : [];
    if (!list.length) return;
    var q = (o.q || '').toLowerCase();
    var sec = c.h('<section class="el-sec gs-sec gs-classic" data-le-help="gradients.shapes"><div class="el-sec-h"><h3>Classic gradients</h3><span class="gs-count">' + list.length + '</span></div><div class="el-sec-b"></div></section>');
    var body = sec.querySelector('.el-sec-b');
    var grid = c.h('<div class="sx-grid sx-grid-3 gs-grid gs-cgrid" role="list"></div>');
    var more = c.h('<button type="button" class="pk-more gs-cmore"></button>');
    body.appendChild(grid); body.appendChild(more);
    var io = null;
    function add(g) { var s = GS().classicSpec(g); if (s) GS().addShape(s, { name: g.name }, c); }
    function ctile(g) {
      var s = GS().classicSpec(g);
      var b = c.h('<button type="button" class="sx-tile gs-tile gs-ctile" role="listitem" data-id="classic:' + c.esc(g.id) + '"><i class="gs-art" aria-hidden="true"></i></button>');
      b.setAttribute('aria-label', 'Add ' + g.name + ' (classic ' + g.type + ' gradient) as a shape');
      b.title = g.name + ' · ' + g.type;
      b._p = { spec: s };
      b.onclick = function () { add(g); };
      if (P._u && P._u.draggable) P._u.draggable(b, { kind: 'gradshape', classic: true, id: g.id });
      b.addEventListener('contextmenu', function (e) {
        e.preventDefault();
        if (!LE.pk || !LE.pk.menu) return;
        LE.pk.popover(b, LE.pk.menu([
          { label: 'Add as a shape', icon: 'plus', onClick: function () { add(g); } },
          { label: 'Use as the page background', onClick: function () { if (s) GS().applyPage(s, c); } }
        ]), { title: g.name });
      });
      return b;
    }
    function draw() {
      if (io) { io.disconnect(); io = null; }
      grid.innerHTML = '';
      var items = list.filter(function (g) { return !q || (g.name + ' ' + g.group + ' ' + g.type + ' classic gradient').toLowerCase().indexOf(q) >= 0; });
      var cap = q || VIEW.classicAll ? items.length : 12;
      items.slice(0, cap).forEach(function (g) { grid.appendChild(ctile(g)); });
      more.hidden = !!q || items.length <= 12;
      more.textContent = VIEW.classicAll ? 'Show fewer' : 'Show all ' + items.length;
      var tiles = [].slice.call(grid.querySelectorAll('.gs-tile'));
      if ('IntersectionObserver' in window) {
        io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); paint(e.target); } }); }, { root: c.E && c.E.panelBody, rootMargin: '240px 0px' });
        tiles.forEach(function (t) { io.observe(t); });
      } else tiles.forEach(paint);
      sec.hidden = !items.length;
    }
    more.onclick = function () { VIEW.classicAll = !VIEW.classicAll; draw(); };
    host.appendChild(sec);
    draw();
  }
  /* Small pictures for the Elements home row and search: drawn by the worker, once each. */
  var SMALL = {};
  P._gradShapeItems = function (c, n) {
    return window.LE.modules.need('gradients').then(engine).then(function (G) {
      var feat = (G.studioPresets || []).filter(function (p) { return p.featured; }).concat((G.featured || []).map(function (id) { return G.preset(id); }).filter(Boolean));
      var step = Math.max(1, Math.floor(feat.length / Math.max(1, n))), jobs = [];
      for (var i = 0; i < feat.length && jobs.length < n; i += step) jobs.push(feat[i]);
      return Promise.all(jobs.map(function (p) {
        return (SMALL[p.id] || (SMALL[p.id] = G.pixelsAsync(p.spec, 72, 72).then(function (px) { return G.pictureUrl(px, 72, 72); }))).then(function (url) {
          return url ? { kind: 'gradshape', id: p.id, name: p.name, thumb: url, insert: function (cc) { return GS().addShape(p.spec, { name: p.name }, cc); } } : null;
        }, function () { delete SMALL[p.id]; return null; });
      })).then(function (out) { return out.filter(Boolean); });
    });
  };
  P._gradShapes = function (c, host, o) {
    o = o || {};
    var sec = c.h('<section class="el-sec gs-sec" data-le-help="gradients.shapes"><div class="el-sec-h"><h3>Gradient shapes</h3><span class="gs-count"></span></div><div class="el-sec-b"></div></section>');
    host.appendChild(sec);
    var body = sec.querySelector('.el-sec-b');
    var wait = c.h('<div class="le-load-wait" aria-busy="true"><span class="skel skel-cards"></span></div>');
    body.appendChild(wait);
    var q = (o.q || '').toLowerCase();
    return window.LE.modules.need('gradients').then(engine).then(function (G) {
      wait.remove();
      if (!GS() || !GS().addShape) throw new Error('no gradients');
      var list = listOf(G);
      sec.querySelector('.gs-count').textContent = String(list.length);
      /* The shape the next gradient becomes. */
      var pick = c.h('<div class="gs-shape" data-le-help="gradients.shapes" data-le-help-at="none"><span class="gs-shape-l">Shape</span></div>');
      body.appendChild(pick);
      if (LE.pk && LE.pk.chips) LE.pk.chips(pick, GS().shapeChoices().map(function (s) { return { id: s[0], label: s[1] }; }), { value: GS().shapeChoice(), label: 'Shape for the next gradient', scroll: false, onChange: function (id) { GS().setShapeChoice(id); } });
      var kinds = [''];
      list.forEach(function (p) { if (kinds.indexOf(p.type) < 0 && KINDS[p.type]) kinds.push(p.type); });
      if (!q && LE.pk && LE.pk.chips) LE.pk.chips(body, kinds.map(function (k) { return { id: k || 'all', label: k ? KINDS[k] : 'All' }; }), { value: VIEW.kind || 'all', label: 'Gradient kinds', onChange: function (id) { VIEW.kind = id === 'all' ? '' : id; draw(); } });
      var grid = c.h('<div class="sx-grid sx-grid-3 gs-grid" role="list"></div>');
      body.appendChild(grid);
      var more = c.h('<button type="button" class="pk-more gs-more"></button>');
      body.appendChild(more);
      more.onclick = function () { VIEW.all = !VIEW.all; draw(); };
      var io = null;
      function draw() {
        if (io) { io.disconnect(); io = null; }
        grid.innerHTML = '';
        var items = list.filter(function (p) {
          if (q) return (p.name + ' ' + kindName(G, p) + ' ' + p.type + ' gradient').toLowerCase().indexOf(q) >= 0;
          return !VIEW.kind || p.type === VIEW.kind;
        });
        var cap = q || VIEW.kind || VIEW.all ? items.length : 24;
        items.slice(0, cap).forEach(function (p) { var t = tile(c, G, p); t.setAttribute('role', 'listitem'); grid.appendChild(t); });
        more.hidden = !!(q || VIEW.kind) || items.length <= 24;
        more.textContent = VIEW.all ? 'Show fewer' : 'Show all ' + items.length;
        if (!items.length) grid.appendChild(c.h('<p class="sx-note">No gradients match “' + c.esc(o.q) + '”.</p>'));
        var tiles = [].slice.call(grid.querySelectorAll('.gs-tile'));
        if ('IntersectionObserver' in window) {
          io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); paint(e.target); } }); }, { root: c.E && c.E.panelBody, rootMargin: '240px 0px' });
          tiles.forEach(function (t) { io.observe(t); });
        } else tiles.forEach(paint);
      }
      draw();
      classicShelf(c, host, o);
    }).catch(function () { wait.remove(); body.appendChild(c.h('<p class="sx-note">Gradients did not download. Check your connection and try again.</p>')); });
  };
})();

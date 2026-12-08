/* JustEdit Design Studio: the Shape studio inside the editor (module "shapelab", loaded by le-studio-lazy.js).
   - cmd shapeLab           opens the Shape studio (le-shape-studio.js, the same studio as /svg-shape-generator/studio/) in the shared
                            dialog shell (LE.lab.open, docs/STUDIO-LAB.md): library, stage, settings, footer, phone tabs.
     Its Add to design puts the drawing on the page as one svg layer (assetId "shapegen:<family>" or "shapegen:mix"), sanitised first.
   - cmd shapeLab:edit      with a generated shape selected: reopens it with its settings and replaces it in place (same position and width).
   - Elements › Shapes › Shapes from maths, See all: every preset and style mix as a tile; a tap adds it.
   The settings behind each generated layer are kept on this device (localStorage "le-shapelab-layers", newest 150), so Edit shape
   reopens them; a design opened elsewhere still shows the shape and opens the studio at its last settings. */
(function () {
  'use strict';
  var LE = window.LE, P = window.LEStudioPanels = window.LEStudioPanels || {};
  var CMDS = P._cmds = P._cmds || {};
  if (!LE || !LE.shapes || !window.LEShapeStudio) return;
  var S = LE.shapes, KEY = 'le-shapelab-layers';

  function specs() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function remember(id, data) {
    if (!id || !data) return;
    var m = specs();
    m[id] = { d: data, t: Date.now() };
    var keys = Object.keys(m).sort(function (a, b) { return m[b].t - m[a].t; });
    keys.slice(150).forEach(function (k) { delete m[k]; });
    try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) {}
  }
  function assetOf(meta) { return 'shapegen:' + String(meta.family || 'shape').replace(/[^\w-]/g, '').slice(0, 40); }

  /* the drawing on the page: a new layer in the middle at 60% of the short side, or the selected one replaced in place */
  function place(c, svg, meta, replaceId) {
    var markup = LE.project && LE.project.sanitizeSvg ? LE.project.sanitizeSvg(svg) : '';
    if (!markup) { c.toast('That shape could not be added.'); return null; }
    var d = c.doc(), a = meta.w > 0 && meta.h > 0 ? meta.w / meta.h : 1, name = String(meta.name || 'Shape').slice(0, 60), id;
    var old = replaceId ? c.L(replaceId) : null;
    if (old) {
      var h = Math.round(old.w / a);
      c.scene.update(old.id, { svg: markup, name: name, assetId: assetOf(meta), h: h, y: Math.round(old.y + (old.h - h) / 2) });
      id = old.id;
    } else {
      var side = Math.min(d.width, d.height) * 0.6, w = Math.round(a >= 1 ? side : side * a), hh = Math.round(a >= 1 ? side / a : side);
      id = c.scene.add({ type: 'svg', assetId: assetOf(meta), name: name, svg: markup, x: Math.round((d.width - w) / 2), y: Math.round((d.height - hh) / 2), w: w, h: hh });
    }
    if (c.scene.select) c.scene.select([id]);
    remember(id, meta.data);
    return id;
  }

  /* ---------- The dialog ---------- */
  var live = null;
  function open(c, o) {
    o = o || {};
    if (!c.S || !c.S.project) { if (c.newDesign) c.newDesign(1080, 1080, 'Shapes'); else if (c.cmd) c.cmd('newDesign'); }
    if (!LE.lab) { c.toast('The Shape studio did not load. Check your connection and try again.'); return null; }
    var addLabel = o.replace ? 'Replace shape' : 'Add to design';
    /* the shared dialog shell (le-studio-lab.js): library, stage with its bar, settings, footer, phone tabs */
    var lab = LE.lab.open(c, {
      title: o.replace ? 'Edit <em>shape</em>' : 'Shape <em>studio</em>',
      sub: o.replace ? 'Change any setting, then Replace shape. It keeps its place on the page.' : 'Shapes made from maths. Pick one, change it, then add it to your design.',
      primary: { label: addLabel, icon: 'plus', run: function () { if (live) live.add(); } },
      checker: true, cls: 'sxsl-card', libLabel: 'Library', inspLabel: 'Settings'
    });
    live = window.LEShapeStudio.mount(null, {
      lab: lab, embed: true, initial: o.initial || null, title: o.title, addLabel: addLabel,
      onAdd: function (svg, meta) {
        var id = place(c, svg, meta, o.replace);
        if (!id) return;
        c.closeModal();
        c.toast(o.replace ? meta.name + ' updated' : meta.name + ' added as a vector layer');
      }
    });
    if (!live) { lab.root.innerHTML = '<p class="sx-note">The Shape studio did not load. Check your connection and try again.</p>'; }
    return live;
  }
  CMDS.shapeLab = function (c, arg) {
    var l = c.one && c.one();
    if (arg === 'edit' && l && /^shapegen:/.test(l.assetId || '')) {
      var m = specs()[l.id];
      return open(c, { replace: l.id, initial: m ? m.d : null, title: l.name });
    }
    return open(c, {});
  };

  /* ---------- Presets and mixes straight onto the page ---------- */
  function insertPreset(c, id) {
    var pr = S.presets.filter(function (p) { return p.id === id; })[0], mx = S.mixes.filter(function (m) { return m.id === id; })[0];
    if (!pr && !mx) return null;
    var data = mx ? mx.mix : S.presetSpec(pr), name = mx ? mx.name : pr.name;
    var box = mx ? { w: data.w, h: data.h } : S.build(data).box;
    var lid = place(c, S.svg(data, { title: name }), { name: name, w: box.w, h: box.h, data: data, family: mx ? 'mix' : data.family }, null);
    if (lid) c.toast(name + ' added. Edit shape changes every setting.');
    return lid;
  }
  function thumb(x) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(S.svg(x, { fast: true, size: 200 })); }

  /* Elements › Shapes › Shapes from maths › See all: the studio's own library, as tiles grouped by family group, then the mixes */
  function openCategory(c, host, opts) {
    opts = opts || {};
    var q = String(opts.q || '').toLowerCase().trim();
    var lead = c.h('<div class="sxsl-lead"><button type="button" class="btn btn-primary sxsl-open">Open the Shape studio</button><p>Every setting of all 24 families, style mixes in layers, then Add to design.</p></div>');
    lead.querySelector('button').onclick = function () { open(c, {}); };
    host.appendChild(lead);
    var groups = [], by = {};
    S.presets.forEach(function (p) {
      var F = S.byId[p.family], hay = (p.name + ' ' + F.name + ' ' + F.group + ' ' + (p.tags || '')).toLowerCase();
      if (q && hay.indexOf(q) < 0) return;
      if (!by[F.group]) { by[F.group] = []; groups.push(F.group); }
      by[F.group].push({ id: p.id, name: p.name, data: S.presetSpec(p) });
    });
    var mixes = S.mixes.filter(function (m) { return !q || (m.name + ' ' + m.tags + ' mix').toLowerCase().indexOf(q) >= 0; }).map(function (m) { return { id: m.id, name: m.name, data: m.mix }; });
    if (mixes.length) { groups.unshift('Style mixes'); by['Style mixes'] = mixes; }
    if (!groups.length) { host.appendChild(c.h('<p class="sx-note">No shape matches “' + c.esc(q) + '”. Try “tiles”, “star” or “spiral”.</p>')); return; }
    groups.forEach(function (g) {
      host.appendChild(c.h('<h4 class="el-gh">' + c.esc(g) + '</h4>'));
      var grid = c.h('<div class="sxsl-grid' + (g === 'Style mixes' ? ' is-mix' : '') + '"></div>');
      by[g].forEach(function (it) {
        var b = c.h('<button type="button" class="sxsl-tile" title="' + c.esc(it.name) + '" aria-label="Add ' + c.esc(it.name) + '"><img alt="" width="200" height="200" decoding="async"><span>' + c.esc(it.name) + '</span></button>');
        b.onclick = function () { insertPreset(c, it.id); };
        b._data = it.data;
        grid.appendChild(b);
      });
      host.appendChild(grid);
      lazy(grid);
    });
  }
  function lazy(grid) {
    var tiles = [].slice.call(grid.querySelectorAll('.sxsl-tile'));
    function paint(b) { if (b._done) return; b._done = true; try { var im = b.querySelector('img'); im.src = thumb(b._data); im.classList.add('is-in'); } catch (e) {} }
    if (!('IntersectionObserver' in window)) { tiles.forEach(paint); return; }
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); (window.requestIdleCallback || setTimeout)(function () { paint(e.target); }); } }); }, { rootMargin: '200px' });
    tiles.forEach(function (t) { io.observe(t); });
  }
  (LE.elementsCategories = LE.elementsCategories || []).push({ id: 'mathshapes', open: openCategory });

  P._shapelab = { open: open, insertPreset: insertPreset, place: place, specs: specs, live: function () { return live; } };
})();

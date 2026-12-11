/* JustEdit studio: backgrounds stay editable (window.LEStudioBgKeep).
   Whatever becomes the page background keeps what it was made from, so picking the background (a click on the empty page,
   the Background panel, the Layers list's page row) offers "Edit map", "Edit gradient", "Edit pattern" and so on, and
   "Take off the background" turns it back into an ordinary element. One undo step each.

   What is kept, by kind:
   - a map, a 3D object, a drawing (icon, illustration, sticker, QR code): background.from = { layer } beside the picture
     that fills the page. LE.project.bgFrom is the one gate for it (le-project.js; schema/design-1.json "background.from").
     A map is edited in place (the map maker draws the background again); a 3D object or a drawing comes off the
     background while it is edited and goes back with "Back to background".
   - a gradient, a pattern, a texture: the background's own colours and spec; the Background panel edits them.
   - waves, shapes and blurry blobs: a page-sized layer with its settings (gen.role 'bg'); their own panels edit them.
   - a photo: the background's own framing, look and filter (le-studio-background.js).
   A background set before this was kept (a map picture with no "from") says so plainly and offers Replace. */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var H = P._hooks = P._hooks || {};
  var CMDS = P._cmds = P._cmds || {};
  if (!LE || !LE.Scene) return;
  function hook(n, f) { (H[n] = H[n] || []).push(f); }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  function clear(v) { return !v || v === 'transparent' || /^rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)$/.test(String(v)); }
  function need(id) { var M = LE.modules; return M && M.need ? M.need(id) : Promise.resolve(); }
  function bgOf(c) { var d = c.doc && c.doc(); return (d && d.background) || { type: 'color', color: '#ffffff' }; }
  function fromOf(bg) { return bg && bg.type === 'image' && bg.src && bg.from && bg.from.layer && typeof bg.from.layer === 'object' ? bg.from.layer : null; }
  function artLayer(c) { var d = c.doc && c.doc(); return d ? (d.layers || []).filter(function (l) { return c.isBgLayer && c.isBgLayer(l); })[0] || null : null; }
  function assetOf(c, id) { return (c.S.project && c.S.project.assets && c.S.project.assets[id]) || null; }
  function drawingName(l) {
    var a = String(l.assetId || '');
    if (/^qr:/.test(a)) return ['QR code', 'Edit QR code'];
    if (/^(lucide|phosphor|ph|withicons):/.test(a)) return ['Icon', 'Edit icon'];
    if (/^(sticker|emoji)/.test(a)) return ['Sticker', 'Edit sticker'];
    if (/^(illustration|undraw|opendoodles|xmas|flowers?)/.test(a)) return ['Illustration', 'Edit illustration'];
    return ['Graphic', 'Edit graphic'];
  }

  /* What a layer keeps when it becomes the background (null: nothing beyond the picture, as for a plain photo). */
  function keepOf(layer) {
    if (!layer || !LE.project || !LE.project.bgFrom) return null;
    try { return LE.project.bgFrom({ layer: clone(layer) }); } catch (e) { return null; }
  }

  /* ---------- What the background is now ---------- */
  function describe(c) {
    c = c || window.LEStudio;
    if (!c || !c.S || !c.S.project) return null;
    var bg = bgOf(c), art = artLayer(c), fl = fromOf(bg), sp = bg.spec && bg.spec.kind;
    if (art) {
      var blob = art.gen && art.gen.kind === 'blob';
      return { kind: blob ? 'blobs' : 'waves', name: blob ? 'Blurry blobs' : 'Waves and shapes', editLabel: blob ? 'Edit blobs' : 'Edit waves', editable: true, off: true, layerId: art.id };
    }
    if (fl) {
      if (fl.geomap) return { kind: 'map', name: 'Map', editLabel: 'Edit map', editable: true, off: true, place: fl.geomap.place || '' };
      if (fl.model3d) return { kind: '3d', name: '3D object', editLabel: 'Edit 3D object', editable: true, off: true, viaElement: true };
      var dn = drawingName(fl);
      return { kind: 'graphic', name: dn[0], editLabel: dn[1], editable: true, off: true, viaElement: true };
    }
    if (bg.type === 'image' && bg.src) {
      if (sp === 'texture') return { kind: 'texture', name: 'Texture', editLabel: 'Edit texture', editable: true, off: true };
      if (sp === 'pattern') return { kind: 'pattern', name: 'Pattern', editLabel: 'Edit pattern', editable: true, off: true };
      var meta = assetOf(c, bg.src) || {}, nm = String(meta.name || '');
      if ((meta.source && meta.source.provider === 'openstreetmap') || /^map-[a-z0-9-]+\.png$/i.test(nm)) {
        return { kind: 'photo', name: 'Map picture', editLabel: 'Edit photo', editable: true, off: true, lost: 'map',
          lostText: 'This background was a map. Its place and colours were not kept with it, so it is a plain picture now. Replace it with a new map to change them.', replaceLabel: 'Replace with a new map' };
      }
      if (/^background-graphic\b/i.test(nm)) {
        return { kind: 'photo', name: 'Picture of a graphic', editLabel: 'Edit photo', editable: true, off: true, lost: 'graphic',
          lostText: 'This background was a graphic. What it was made from was not kept, so it is a plain picture now. Replace it: add the graphic again and set it as the background.', replaceLabel: 'Replace from Elements' };
      }
      return { kind: 'photo', name: 'Photo', editLabel: 'Edit photo', editable: true, off: true };
    }
    if (sp === 'motif' || sp === 'pattern') return { kind: 'pattern', name: 'Pattern', editLabel: 'Edit pattern', editable: true, off: sp === 'motif' };
    if (sp === 'texture') return { kind: 'texture', name: 'Texture', editLabel: 'Edit texture', editable: true, off: false };
    if (bg.type === 'gradient' || sp) return { kind: 'gradient', name: 'Gradient', editLabel: 'Edit gradient', editable: true, off: true };
    return { kind: 'colour', name: 'Plain colour', editLabel: 'Edit colour', editable: true, off: false };
  }

  /* ---------- Edit ---------- */
  function edit(c) {
    c = c || window.LEStudio;
    var d = describe(c);
    if (!d) return;
    if (d.kind === 'map') { c.cmd('geomap:background'); return; }
    if (d.kind === 'waves' || d.kind === 'blobs') {
      need(d.kind === 'blobs' ? 'blobs' : 'generators').then(function () {
        var A = d.kind === 'blobs' ? window.LEStudioBlobs : window.LEStudioGenerators;
        if (A && A.edit && !A.__leStub) A.edit(d.layerId, c); else c.openPanel(d.kind === 'blobs' ? 'blobs' : 'generate');
      }, function () { c.toast('That did not load. Check your connection and try again.'); });
      return;
    }
    if (d.viaElement) { editAsElement(c); return; }
    if (d.kind === 'photo') { if (window.LEStudioBackground && LEStudioBackground.enter && !LEStudioBackground.__leStub) LEStudioBackground.enter(c); else c.cmd('bgEdit'); return; }
    c.openPanel('background', { tab: d.kind === 'gradient' ? 'gradients' : d.kind === 'pattern' ? 'patterns' : d.kind === 'texture' ? 'textures' : 'solid' });
  }
  function replace(c) {
    c = c || window.LEStudio;
    var d = describe(c);
    if (d && d.lost === 'map') { c.cmd('geomap:background'); return; }
    c.openPanel('elements');
  }

  /* ---------- Take off the background: it becomes an ordinary element again ---------- */
  function picSize(c, id) {
    var m = c.mem && c.mem[id], cv = m && m.canvas, meta = assetOf(c, id) || (m && m.meta) || {};
    var w = cv ? cv.width : num(meta.width, 0), h = cv ? cv.height : num(meta.height, 0);
    return w > 0 && h > 0 ? { w: w, h: h } : null;
  }
  /* Where it lands: its old place when that still fits the page, else centred at 70% of the page. */
  function fitBox(d, w, h, x, y) {
    var W = d.width, Hh = d.height;
    if (w > 0 && h > 0 && isFinite(x) && isFinite(y) && x > -w * 0.5 && y > -h * 0.5 && x + w * 0.5 < W && y + h * 0.5 < Hh && w <= W * 1.05 && h <= Hh * 1.05) return { x: x, y: y, w: w, h: h };
    var ar = w > 0 && h > 0 ? w / h : 1;
    var nw = Math.min(W * 0.7, Hh * 0.7 * ar), nh = nw / ar;
    return { x: (W - nw) / 2, y: (Hh - nh) / 2, w: nw, h: nh };
  }
  function rectOver(c, fill, name) {
    var d = c.doc(), id = null;
    c.batch(function () {
      c.scene.setBackground({ type: 'color', color: '#ffffff' });
      id = c.scene.add({ type: 'shape', shape: 'rect', name: name, x: 0, y: 0, w: d.width, h: d.height, fill: fill });
      c.scene.order(id, 'back');
    });
    return id;
  }
  function takeOff(c, opts) {
    c = c || window.LEStudio;
    opts = opts || {};
    var d = describe(c);
    if (!d || !d.off) return null;
    var bg = clone(bgOf(c)), doc = c.doc(), id = null, fl = fromOf(bg);
    if (d.kind === 'waves' || d.kind === 'blobs') {
      var a = c.L(d.layerId);
      if (!a) return null;
      c.batch(function () {
        c.scene.lock(a.id, false);
        c.scene.update(a.id, { name: String(a.name || '').replace(/^Background\s*·\s*/, '') || d.name, gen: Object.assign({}, a.gen, { role: 'el' }) });
      });
      id = a.id;
    } else if (d.kind === 'gradient') {
      var fill = bg.spec && bg.spec.kind === 'rich' ? { type: 'rich', gradient: clone(bg.spec) } : { type: bg.kind === 'radial' ? 'radial' : 'linear', colors: (bg.colors || ['#ffffff', '#E7E5EB']).slice(0, 8), angle: num(bg.angle, 0) };
      id = rectOver(c, fill, 'Gradient');
    } else if (d.kind === 'pattern' && bg.type !== 'image') {
      var s = clone(bg.spec);
      id = rectOver(c, { type: 'pattern', pattern: s }, 'Pattern');
    } else if (d.kind === 'photo' && !fl && !bg.spec) {
      if (!window.LEStudioBackground || !LEStudioBackground.detach) return null;
      id = LEStudioBackground.detach(c, { plain: true });
      if (!id) return null;
      opts.quiet = true;   /* detach has said so */
    } else if (bg.type === 'image' && bg.src) {
      var plain = clear(bg.color) ? '#ffffff' : bg.color;
      var layer;
      if (fl && fl.type === 'svg') {
        layer = clone(fl);
        var bx = fitBox(doc, num(layer.w, 0), num(layer.h, 0), num(layer.x, NaN), num(layer.y, NaN));
        layer.x = bx.x; layer.y = bx.y; layer.w = bx.w; layer.h = bx.h;
      } else {
        var ps = picSize(c, bg.src) || { w: doc.width, h: doc.height };
        var same = fl && fl.w > 0 && fl.h > 0 && Math.abs(fl.w / fl.h - ps.w / ps.h) < 0.03;
        var b2 = same || (fl && fl.model3d) ? fitBox(doc, num(fl.w, 0), num(fl.h, 0), num(fl.x, NaN), num(fl.y, NaN)) : fitBox(doc, ps.w, ps.h, NaN, NaN);
        if (!fl) b2 = { x: 0, y: 0, w: doc.width, h: doc.height };   /* a texture or pattern picture keeps covering the page */
        layer = { type: 'image', src: bg.src, name: (fl && fl.name) || d.name, x: b2.x, y: b2.y, w: b2.w, h: b2.h, crop: fl ? { x: 0, y: 0, w: 1, h: 1 } : (c.coverCrop ? c.coverCrop(ps.w, ps.h, null, b2.w, b2.h, null) : { x: 0, y: 0, w: 1, h: 1 }),
          rotation: fl ? num(fl.rotation, 0) : 0, opacity: bg.opacity == null ? 1 : bg.opacity, adjust: clone(bg.adjust || {}), filter: bg.filter && bg.filter.name ? clone(bg.filter) : null };
        if (fl && fl.mask && fl.mask !== 'none') { layer.mask = fl.mask; layer.radius = fl.mask === 'rounded-rectangle' ? Math.min(b2.w, b2.h) * 0.12 : 0; }
        if (fl && fl.geomap) layer.geomap = clone(fl.geomap);
        if (fl && fl.model3d) layer.model3d = clone(fl.model3d);
      }
      delete layer.id; layer.locked = false; layer.groupId = null;
      c.batch(function () {
        c.scene.setBackground({ type: 'color', color: plain });
        id = c.scene.add(layer);
        c.scene.order(id, 'back');
      });
    } else return null;
    if (id && c.scene.select) c.scene.select([id]);
    if (!opts.quiet) c.toast(d.name + ' is an element again. Move and resize it like any other.', { action: { label: 'Undo', fn: function () { c.scene.undo(); } } });
    if (c.S.panel === 'background' || c.S.panel === 'layers') c.renderPanel(true);
    return id;
  }

  /* ---------- A 3D object or a drawing: edited as an element, then back ---------- */
  var RETURN = {};   /* layer ids that came off the background to be edited (this session only) */
  function editAsElement(c) {
    var d = describe(c);
    var id = takeOff(c, { quiet: true });
    if (!id) return null;
    RETURN[id] = (d && d.name) || 'Element';
    c.toast('The background is on the page as an element so you can change it. When you are done, press Back to background.', { ms: 7000, action: { label: 'Back to background', fn: function () { back(c, id); } } });
    if (c.renderToolbar) c.renderToolbar();
    setTimeout(function () { var l = c.one && c.one(); if (l && l.id === id) { try { c.cmd('edit'); } catch (e) { /* its toolbar is enough */ } } }, 60);
    return id;
  }
  function back(c, id) {
    c = c || window.LEStudio;
    var l = id ? c.L(id) : c.one && c.one();
    if (!l) return null;
    delete RETURN[l.id];
    if (l.locked) c.scene.lock(l.id, false);
    return c.setAsBackground(l.id);
  }

  /* ---------- The Background panel: "On the page now" ---------- */
  function panel(c, host, bg, row) {
    var d = describe(c);
    if (!d || !host) return;
    if (row && (d.kind === 'map' || d.kind === '3d' || d.kind === 'graphic' || d.lost)) {
      var nm = row.querySelector('.pk-row-name, .pk-name, b, strong');
      if (nm) nm.textContent = d.name;
      var mt = row.querySelector('.pk-row-meta, .pk-meta, small');
      if (mt) mt.textContent = d.kind === 'map' ? (d.place ? d.place + ' · fills the page' : 'Fills the page') : d.lost ? 'A plain picture' : 'Fills the page';
    }
    if (d.lostText) {
      var note = c.h('<p class="sx-note bgk-lost" role="note"></p>');
      note.textContent = d.lostText;
      host.appendChild(note);
    }
    if (d.kind === 'colour') return;
    var acts = c.h('<div class="sxb-row2 bgk-acts"></div>');
    function btn(label, cls, fn) { var b = c.h('<button type="button" class="btn btn-sm ' + cls + '"><span></span></button>'); b.querySelector('span').textContent = label; b.onclick = fn; acts.appendChild(b); return b; }
    if (d.lost) btn(d.replaceLabel, 'btn-secondary bgk-replace', function () { replace(c); });
    if (d.editable) btn(d.editLabel, (d.lost ? 'btn-ghost' : 'btn-secondary') + ' bgk-edit', function () { edit(c); });
    if (d.off) btn('Take off the background', 'btn-ghost bgk-off', function () { takeOff(c); }).title = 'It becomes an ordinary element again: move it, resize it, edit it';
    host.appendChild(acts);
  }

  /* ---------- Commands, toolbar, entry ---------- */
  CMDS.bgkeep = function (c, arg) {
    if (arg === 'off') takeOff(c);
    else if (arg === 'back') back(c);
    else if (arg === 'replace') replace(c);
    else edit(c);
  };
  function chip(cmd, label, title, pri, gold) {
    return '<button type="button" class="sx-tb sx-tb-chip has-text bgk-tb' + (gold ? ' is-on' : '') + '" data-cmd="bgkeep:' + cmd + '" data-pri="' + pri + '" aria-label="' + esc(label) + '" title="' + esc(title) + '">' + esc(label) + '</button>';
  }
  hook('toolbar-add', function (c, kind, l) {
    if (!c.S.project) return '';
    if (kind !== 'page') {
      /* an element that came off the background to be edited, or the waves / blobs background layer itself */
      if (l && RETURN[l.id] && c.bgSource && c.bgSource(l)) return chip('back', 'Back to background', 'Make this the page background again', 1, true);
      if (l && c.isBgLayer && c.isBgLayer(l)) return chip('off', 'Take off the background', 'It becomes an ordinary element again', 2);
      return '';
    }
    var d = describe(c);
    if (!d || d.kind === 'colour') return '';
    var out = '';
    if (d.lost) out += chip('replace', d.lost === 'map' ? 'Replace map' : 'Replace', d.lostText, 2);
    /* a photo has its own Edit background button (le-studio-background.js) */
    if (d.kind !== 'photo') out += chip('edit', d.editLabel, d.editLabel + ': the background changes as you go', 1);
    if (d.off) out += chip('off', 'Take off the background', 'It becomes an ordinary element again: move it, resize it, edit it', 3);
    return out;
  });
  /* A toolbar a module draws itself (a 3D object's) still gets the way back. */
  hook('toolbar-keep', function (c, kind, l) {
    return l && kind !== 'page' && RETURN[l.id] && c.bgSource && c.bgSource(l) ? chip('back', 'Back to background', 'Make this the page background again', 1, true) : '';
  });
  /* A double click (or double tap) on the empty page opens the editor of a background that is not a photo: a photo keeps
     its own framing mode (le-studio-background.js). */
  function emptyPageAt(c, x, y) {
    if (!c.S.project || c.S.tool !== 'select' || c.S.editing || c.S.preview || c.S.pick) return false;
    if (window.LEStudioBackground && LEStudioBackground.editing && LEStudioBackground.editing()) return false;
    var r = c.scene.pageRect();
    if (!r || x < r.left || y < r.top || x > r.right || y > r.bottom) return false;
    var z = c.scene.zoom();
    return !c.scene.hitTest((x - r.left) / z, (y - r.top) / z);
  }
  function wants(c) { var d = describe(c); return !!d && (d.kind === 'gradient' || d.kind === 'pattern' || d.kind === 'texture') && bgOf(c).type !== 'image'; }
  hook('init', function (c) {
    var el = c.E && c.E.sceneEl;
    if (!el) return;
    el.addEventListener('dblclick', function (e) { if (wants(c) && emptyPageAt(c, e.clientX, e.clientY)) edit(c); });
    var last = null;
    el.addEventListener('pointerup', function (e) {
      if (e.pointerType !== 'touch') return;
      var now = Date.now();
      if (last && now - last.t < 320 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 28 && wants(c) && emptyPageAt(c, e.clientX, e.clientY)) { last = null; setTimeout(function () { edit(c); }, 0); return; }
      last = { t: now, x: e.clientX, y: e.clientY };
    });
  });

  window.LEStudioBgKeep = {
    describe: describe, edit: edit, takeOff: takeOff, back: back, replace: replace, panel: panel, keepOf: keepOf,
    returning: function () { return Object.keys(RETURN); }
  };
})();

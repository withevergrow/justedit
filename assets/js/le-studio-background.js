/* JustEdit studio: background module. Photo backgrounds that can be framed, fitted, flipped, blurred, dimmed and
   colour-adjusted on the canvas. Registers window.LEStudioPanels.background (replacing the colour module's panel, whose
   Solid / Gradients / Patterns tabs it reuses) and window.LEStudioBackground. The data lives in doc.background; see
   "Photo backgrounds" in le-objects.js for the shape. */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var H = P._hooks = P._hooks || {};
  var CMDS = P._cmds = P._cmds || {};
  var OLD = P.background || null;
  if (!LE || !LE.Scene) return;
  function hook(n, f) { (H[n] = H[n] || []).push(f); }
  function U() { return P._u || {}; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function r4(n) { return Math.round(n * 10000) / 10000; }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }

  var FITS = [['cover', 'Fill'], ['contain', 'Fit'], ['fill', 'Stretch'], ['tile', 'Tile']];
  var FIT_NAMES = { cover: 'Fill', contain: 'Fit', fill: 'Stretch', tile: 'Tile' };
  var FILTER_NAMES = { vivid: 'Vivid', warm: 'Warm', cool: 'Cool', cinematic: 'Cinematic', mono: 'Mono', film: 'Film', fade: 'Fade', golden: 'Golden', noir: 'Noir', portrait: 'Portrait', vintage: 'Vintage' };
  var LOOK = [['brightness', 'Brightness', -100, 100], ['contrast', 'Contrast', -100, 100], ['saturation', 'Saturation', -100, 100], ['warmth', 'Warmth', -60, 60]];
  var ICONS = {
    rotateL: '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8"/><path d="M3.5 3.5V8H8"/>',
    detach: '<rect x="3" y="3" width="18" height="18" rx="3" stroke-dasharray="3 2.6"/><rect x="8" y="8" width="10" height="10" rx="2"/><path d="M12 11.5v3M10.5 13h3"/>',
    move: '<path d="M12 3v18M3 12h18"/><path d="M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>'
  };

  function isPhoto(bg) { return !!(bg && bg.type === 'image' && bg.src && !bg.spec); }
  function curBg(c) { return c.scene.background ? c.scene.background() : clone(c.doc().background); }
  function spec(bg) { return LE.Scene.backgroundSpec(bg); }
  function srcSize(c, bg) {
    var m = c.mem[bg.src];
    var cv = m && m.canvas;
    if (!cv) { var info = c.scene.backgroundInfo && c.scene.backgroundInfo(); return info ? { iw: info.width, ih: info.height } : null; }
    return { iw: cv.width, ih: cv.height };
  }
  function cropSize(c, bg) {
    var z = srcSize(c, bg);
    if (!z) return null;
    var s = spec(bg);
    return { sw: Math.max(1, z.iw * s.crop.w), sh: Math.max(1, z.ih * s.crop.h) };
  }
  function right(rot) { return Math.abs(((num(rot, 0) % 90) + 90) % 90) < 0.01; }
  function photoName(c, id) {
    var meta = c.S.project && c.S.project.assets ? c.S.project.assets[id] : null;
    return String((meta && meta.name) || 'Photo').replace(/\.[^.]+$/, '');
  }

  /* Keeps the framing sensible: Fill never shows a gap, the other fits keep the photo on the page. */
  function settle(c, bg) {
    var d = c.doc();
    var W = d.width, H = d.height;
    var s = spec(bg);
    var sz = cropSize(c, bg);
    if (s.fit === 'tile') {
      bg.tile = { size: r4(s.tile.size), gap: r4(s.tile.gap) };
      bg.x = r4(clamp(num(bg.x, 0), -1, 1));
      bg.y = r4(clamp(num(bg.y, 0), -1, 1));
      return bg;
    }
    if (s.fit === 'cover') bg.scale = Math.max(1, s.scale);
    else bg.scale = clamp(s.scale, 0.1, 10);
    if (sz) {
      var p = LE.Scene.backgroundPlacement(bg, W, H, sz.sw, sz.sh);
      var mx, my;
      if (s.fit === 'cover' && right(s.rotation)) { mx = Math.max(0, (p.dw - W) / 2) / W; my = Math.max(0, (p.dh - H) / 2) / H; }
      else { mx = (W + p.dw) / 2 / W * 0.92; my = (H + p.dh) / 2 / H * 0.92; }
      bg.x = clamp(num(bg.x, 0), -mx, mx);
      bg.y = clamp(num(bg.y, 0), -my, my);
    }
    bg.x = r4(num(bg.x, 0));
    bg.y = r4(num(bg.y, 0));
    bg.scale = r4(bg.scale);
    return bg;
  }

  /* ---------- Commands ---------- */
  function commit(c, patch, key) {
    var bg = curBg(c);
    if (!isPhoto(bg)) return;
    var next = Object.assign(bg, clone(patch));
    if (patch.fit || patch.scale != null || patch.x != null || patch.y != null || patch.rotation != null || patch.tile) settle(c, next);
    c.scene.setBackground(next, key ? { coalesce: key } : null);
  }
  function setPhoto(c, id, opts) {
    opts = opts || {};
    var prev = curBg(c);
    var base = isPhoto(prev) ? prev : null;
    var next = { type: 'image', src: id, color: base ? (base.color || '#ffffff') : (prev.type === 'color' && prev.color ? prev.color : '#ffffff'), fit: base ? (base.fit || 'cover') : 'cover' };
    if (base) ['opacity', 'blur', 'dim', 'adjust', 'filter', 'tile'].forEach(function (k) { if (base[k] != null) next[k] = clone(base[k]); });
    c.scene.setBackground(next);
    if (!opts.quiet) c.toast('Photo set as the background', { action: { label: 'Adjust position', fn: function () { enter(c); } } });
    return next;
  }
  function metaFor(c, input) {
    if (!input) return Promise.reject(new Error('Choose a photo.'));
    if (typeof input === 'string') {
      if (c.mem[input] && c.mem[input].meta) return Promise.resolve(c.mem[input].meta);
      return LE.project.assetRecord(input).then(function (rec) {
        if (!rec || !rec.blob) throw new Error('That photo is not on this device.');
        return c.ingest(new File([rec.blob], rec.name || 'photo.jpg', { type: rec.blob.type || 'image/jpeg' }));
      });
    }
    var blob = (typeof Blob !== 'undefined' && input instanceof Blob) ? input : (input.file || input.blob);
    if (!(typeof Blob !== 'undefined' && blob instanceof Blob)) {
      if (input.id) return metaFor(c, input.id);
      return Promise.reject(new Error('Could not read that image.'));
    }
    var file = blob instanceof File ? blob : new File([blob], input.name || 'photo.jpg', { type: blob.type || 'image/jpeg' });
    if (input.source && !file.source) file.source = input.source;
    return c.ingest(file);
  }
  function usePhoto(c, input) {
    return metaFor(c, input).then(function (meta) {
      if (!meta || !meta.id) throw new Error('Could not read that image.');
      setPhoto(c, meta.id);
      if (c.S.panel === 'background') c.renderPanel(true);
      return meta;
    }).catch(function (err) { c.toast((err && err.message) || 'Could not use that photo.'); return null; });
  }
  function openSources(c) {
    if (!c.S.project) return;
    var host = document.createElement('div');
    var C = window.LEStudioCollage;
    if (!C || typeof C.renderReplaceSheet !== 'function') { pickDevice(c); return; }
    var w = Object.create(c);
    w.replaceImage = function (input) { return usePhoto(c, input); };
    var body = c.openModal('Background <em>photo</em>', host);
    var card = body && body.parentElement;
    if (card) card.classList.add('sx-rep-card', 'sxb-sources');
    C.renderReplaceSheet(w, host);
    var p = host.querySelector('.sx-rep-device p');
    if (p) p.textContent = 'The photo fills the page. Your fit, blur, dim and colour settings stay.';
  }
  /* Stock search: the stock gallery module (stockui, le-studio-stock.js) in pick mode when this copy has it — the picked
     photo becomes the background with this panel's look kept — else the shared photo sheet above. */
  function openStock(c) {
    var M = LE.modules;
    if (!M || !M.has || !M.has('stockui')) { openSources(c); return; }
    M.need('stockui').then(function () {
      var S = window.LEStudioStock;
      if (!S || typeof S.open !== 'function') throw new Error('no stock gallery');
      S.open({ c: c, mode: 'pick', pickLabel: 'Set as background', onPick: function (id) { if (id) { setPhoto(c, id); if (S.close) S.close(); if (c.S.panel === 'background') c.renderPanel(true); } } });
    }).catch(function () { openSources(c); });
  }
  var fileIn = null;
  function pickDevice(c) {
    if (!fileIn) {
      fileIn = document.createElement('input');
      fileIn.type = 'file';
      fileIn.accept = 'image/*';
      fileIn.hidden = true;
      document.body.appendChild(fileIn);
    }
    fileIn.onchange = function () {
      var f = fileIn.files && fileIn.files[0];
      fileIn.value = '';
      if (f) usePhoto(c, f);
    };
    fileIn.click();
  }
  function removePhoto(c) {
    var bg = curBg(c);
    if (!isPhoto(bg)) return;
    var col = bg.color && bg.color !== 'rgba(0,0,0,0)' ? bg.color : '#ffffff';
    c.scene.setBackground({ type: 'color', color: col });
    c.toast('Background photo removed', { action: { label: 'Undo', fn: function () { c.scene.undo(); } } });
  }
  /* A layer → the page background, in one undo step (the layer goes in the same step). A photo keeps its crop, adjustments,
     filter, flips, rotation and opacity; a patterned shape gives its pattern; a gradient fill its gradient; waves and blobs
     become the background layer their own panels make; any other drawing (icons, illustrations, stickers) is drawn into a
     picture that fills the page, so Fit, Tile, blur and dim work on it like on a photo. Locked layers stay as they are. */
  function sourceOf(c, l) {
    if (!l || l.locked) return null;
    if (c.bgSource) return c.bgSource(l);
    return l.type === 'image' && l.src ? 'photo' : null;
  }
  function swapIn(c, id, bg, msg, action) {
    c.batch(function () {
      c.scene.setBackground(bg);
      c.scene.remove([id]);
    });
    if (c.S.baseId === id) c.S.baseId = null;
    c.toast(msg, action ? { action: action } : undefined);
    if (c.S.panel === 'background') c.renderPanel(true);
    return bg;
  }
  /* The colour a new background sits on: the page's own plain colour (white when it had none). */
  function baseColour(c) {
    var prev = curBg(c);
    var v = prev.spec && prev.spec.kind === 'motif' ? prev.spec.bg : prev.type === 'gradient' ? '' : prev.color;
    return v && !/^rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)$/.test(v) ? v : '#ffffff';
  }
  function fromPattern(c, l) {
    var d = c.doc();
    var s = LE.Scene.motifOf ? LE.Scene.motifOf(clone(l.fill.pattern)) : null;
    if (!s) return null;
    /* In a shape the motif size is a share of the shape's shorter side; on the page, of the page's. */
    s.size = r4(clamp(s.size * Math.min(l.w, l.h) / Math.min(d.width, d.height), 0.02, 0.6));
    return swapIn(c, l.id, { type: 'color', color: s.bg, spec: s }, 'Pattern is now the background', { label: 'Edit pattern', fn: function () { c.openPanel('background', { tab: 'patterns' }); } });
  }
  function fromGradient(c, l) {
    var f = l.fill, bg;
    if (f.type === 'rich') {
      var g = clone(f.gradient);
      if (!g || !g.colors || g.colors.length < 2) return null;
      bg = { type: 'gradient', kind: 'linear', colors: g.colors.slice(0, 8), angle: Math.round(num(g.angle, 0)), color: g.colors[0], spec: g };
    } else bg = { type: 'gradient', kind: f.type === 'radial' ? 'radial' : 'linear', colors: f.colors.slice(0, 8), angle: num(f.angle, 0), color: f.colors[0] };
    return swapIn(c, l.id, bg, 'Gradient is now the background', { label: 'Edit gradient', fn: function () { c.openPanel('background', { tab: 'gradients' }); } });
  }
  function fromArt(c, l) {
    var blob = l.gen.kind === 'blob', M = LE.modules;
    var mod = blob ? 'blobs' : 'generators';
    return Promise.resolve(M && M.need ? M.need(mod) : null).then(function () {
      var A = blob ? window.LEStudioBlobs : window.LEStudioGenerators;
      if (!A || !A.useAsBackground || A.__leStub || !c.L(l.id)) return null;
      var id = A.useAsBackground(clone(l.gen), c, l.id);
      c.toast('Set as the page background', { action: { label: 'Fine-tune', fn: function () { if (A.edit) A.edit(id, c); } } });
      return id;
    }).catch(function () { c.toast('That did not load. Check your connection and try again.'); return null; });
  }
  function fromGraphic(c, l) {
    var d = c.doc();
    var k = Math.max(d.width / Math.max(1, l.w), d.height / Math.max(1, l.h)) * 1.5;
    k = Math.max(0.05, Math.min(k, 4096 / Math.max(1, l.w, l.h)));
    var id = l.id, rot = num(l.rotation, 0);
    /* What it was made from stays with the background (le-studio-bgkeep.js), so it can be edited or taken off again. */
    var keep = window.LEStudioBgKeep ? window.LEStudioBgKeep.keepOf(l) : null, is3d = !!l.model3d;
    return c.scene.exportLayer(id, k).then(function (cv) {
      if (!cv) throw new Error('empty');
      return LE.toBlob(cv, 'image/png');
    }).then(function (b) {
      return c.ingest(new File([b], 'background-graphic.png', { type: 'image/png' }));
    }).then(function (meta) {
      if (!meta || !meta.id || !c.L(id)) return null;
      var next = { type: 'image', src: meta.id, fit: 'cover', color: baseColour(c), x: 0, y: 0, scale: 1, rotation: rot };
      if (keep) next.from = keep;
      return swapIn(c, id, next, (is3d ? '3D object' : 'Graphic') + ' is now the background', keep && window.LEStudioBgKeep ? { label: 'Edit it', fn: function () { window.LEStudioBgKeep.edit(c); } } : { label: 'Adjust position', fn: function () { enter(c); } });
    }).catch(function () { c.toast('Could not turn that graphic into a background.'); return null; });
  }
  function fromLayer(c, id) {
    var l = c.L(id);
    var kind = sourceOf(c, l);
    if (kind === 'pattern') return fromPattern(c, l);
    if (kind === 'gradient') return fromGradient(c, l);
    if (kind === 'art') return fromArt(c, l);
    if (kind === 'graphic') return fromGraphic(c, l);
    if (kind !== 'photo') return null;
    if (l.model3d) return fromGraphic(c, l);   /* a 3D object is drawn live: its picture is taken as it looks now */
    var prev = curBg(c);
    var next = {
      type: 'image', src: l.src, fit: 'cover',
      color: prev.type === 'color' && prev.color ? prev.color : (prev.color || '#ffffff'),
      crop: clone(l.crop || { x: 0, y: 0, w: 1, h: 1 }), x: 0, y: 0, scale: 1,
      rotation: num(l.rotation, 0), flipX: !!l.flipX, flipY: !!l.flipY, opacity: l.opacity == null ? 1 : l.opacity,
      adjust: clone(l.adjust || {}), filter: l.filter && l.filter.name ? clone(l.filter) : null
    };
    /* A map keeps its place, theme and colours (background.from), so Edit map opens it again on the background. */
    var kept = l.geomap && window.LEStudioBgKeep ? window.LEStudioBgKeep.keepOf(l) : null;
    if (kept) next.from = kept;
    c.batch(function () {
      c.scene.setBackground(next);
      c.scene.remove([id]);
    });
    if (c.S.baseId === id) c.S.baseId = null;
    if (kept) c.toast('Map is now the background', { action: { label: 'Edit map', fn: function () { window.LEStudioBgKeep.edit(c); } } });
    else c.toast('Photo is now the background', { action: { label: 'Adjust position', fn: function () { enter(c); } } });
    if (c.S.panel === 'background') c.renderPanel(true);
    return next;
  }
  /* Background → image layer at the back with the same look. Dim becomes a colour layer above it. */
  function detach(c) {
    var bg = curBg(c);
    if (!isPhoto(bg)) return null;
    if (bg.from && window.LEStudioBgKeep) return window.LEStudioBgKeep.takeOff(c);   /* a map or a drawing comes back as what it was */
    var info = c.scene.backgroundInfo && c.scene.backgroundInfo();
    if (!info) { c.toast('The background photo is still loading.'); return null; }
    var s = info.spec, p = info.place, d = c.doc();
    var turned = Math.abs(Math.sin(p.rad)) > 0.5;
    var w = info.sw * (turned ? p.ky : p.kx), h = info.sh * (turned ? p.kx : p.ky);
    var adjust = clone(bg.adjust || {});
    if (s.blur > 0) adjust.blur = Math.min(40, Math.max(num(adjust.blur, 0), Math.round(s.blur)));
    var layer = {
      type: 'image', name: 'Background photo', src: bg.src, crop: clone(s.crop),
      x: r4(p.cx - w / 2), y: r4(p.cy - h / 2), w: r4(w), h: r4(h), rotation: s.rotation, flipX: s.flipX, flipY: s.flipY,
      opacity: s.opacity, adjust: adjust, filter: bg.filter && bg.filter.name ? clone(bg.filter) : null
    };
    var col = bg.color || '#ffffff';
    var photoId = null;
    c.batch(function () {
      c.scene.setBackground({ type: 'color', color: col });
      if (s.dim && s.dim.amount > 0) {
        var dimId = c.scene.add({ type: 'shape', shape: 'rect', name: 'Background dim', x: 0, y: 0, w: d.width, h: d.height, fill: { type: 'solid', color: s.dim.color }, opacity: s.dim.amount });
        c.scene.order(dimId, 'back');
      }
      photoId = c.scene.add(layer);
      c.scene.order(photoId, 'back');
    });
    if (photoId) c.scene.select([photoId]);
    c.toast(s.fit === 'tile' ? 'Detached one tile as a photo layer' : 'Background detached. It is now a photo layer at the back');
    return photoId;
  }

  /* ---------- Edit background mode ---------- */
  var ED = null;
  function editing() { return !!ED; }
  function enter(c) {
    if (ED) return true;
    if (!c.S.project) return false;
    var bg = curBg(c);
    if (!isPhoto(bg)) { c.toast('Pick a photo background first.'); c.openPanel('background', { tab: 'photos' }); return false; }
    if (c.S.tool && c.S.tool !== 'select') c.scene.setTool('select');
    c.closePop();
    c.scene.select([]);
    var phonePanel = c.isPhone() && c.S.panel ? c.S.panel : null;
    if (phonePanel) c.closePanel();
    var sz = cropSize(c, bg);
    ED = { c: c, start: clone(bg), cur: settle(c, clone(bg)), undo: [], redo: [], gkey: null, sz: sz, phonePanel: phonePanel, ptrs: {}, peek: false };
    c.scene.editBackground({});
    var root = document.getElementById('sx');
    if (root) root.classList.add('is-bgedit');
    buildOverlay(c);
    buildBar(c);
    /* A studio mode with its own bar (Done, Cancel, Esc, Enter are its own): starting another mode finishes this one. */
    if (c.modes) c.modes.enter('bgedit', { label: 'Edit background', bar: false, enter: false, keepSheet: true, done: function () { finish(true); }, cancel: function () { finish(false); } });
    c.renderToolbar();
    ED.view = { prev: c.scene.view ? c.scene.view() : null, auto: !!c.S.autoFit };
    frameView(c);
    var session = ED;
    /* The phone sheet slides away first; frame again once the stage has its full size. */
    [80, 360].forEach(function (ms) { setTimeout(function () { if (ED === session && !ED.gkey && !Object.keys(ED.ptrs).length) frameView(c); }, ms); });
    return true;
  }
  /* Show the page and as much of the photo's overflow as fits above the edit bar. */
  function frameView(c) {
    if (!c.scene.setView) return;
    var el = c.E.sceneEl;
    var sw = el.clientWidth, sh = el.clientHeight;
    var barH = ED.bar ? ED.bar.offsetHeight + (c.isPhone() ? 16 : 36) : 0;
    var d = c.doc();
    var W = d.width, Hh = d.height;
    var hx = W / 2, hy = Hh / 2;
    var info = c.scene.backgroundInfo && c.scene.backgroundInfo();
    if (info && info.spec.fit !== 'tile') {
      hx = Math.max(hx, Math.abs(info.place.cx - W / 2) + info.place.dw / 2);
      hy = Math.max(hy, Math.abs(info.place.cy - Hh / 2) + info.place.dh / 2);
    }
    var pad = c.isPhone() ? 14 : 28;
    var aw = sw - pad * 2, ah = sh - barH - pad * 2;
    if (aw < 40 || ah < 40) return;
    var zPage = Math.min(aw / W, ah / Hh);
    var z = Math.min(zPage, Math.max(Math.min(aw / (2 * hx), ah / (2 * hy)), zPage * 0.6));
    c.scene.setView(z, sw / 2 - (W / 2) * z, pad + ah / 2 - (Hh / 2) * z);
  }
  function restoreView(c, view) {
    if (!view || !c.scene.setView) return;
    if (view.auto) c.fit();
    else if (view.prev) c.scene.setView(view.prev.zoom, view.prev.panX, view.prev.panY);
  }
  function apply(next) {
    ED.cur = next;
    ED.c.scene.setBackground(next, { history: false });
    syncBar();
  }
  function begin(kind) {
    if (ED.gkey === kind) return;
    ED.undo.push(clone(ED.cur));
    if (ED.undo.length > 60) ED.undo.shift();
    ED.redo = [];
    ED.gkey = kind;
  }
  function end() { if (ED) ED.gkey = null; }
  function localUndo(redo) {
    var from = redo ? ED.redo : ED.undo, to = redo ? ED.undo : ED.redo;
    if (!from.length) return;
    to.push(clone(ED.cur));
    ED.gkey = null;
    apply(from.pop());
  }
  function finish(keep) {
    if (!ED) return;
    var c = ED.c, start = ED.start, cur = ED.cur, phonePanel = ED.phonePanel, view = ED.view;
    teardown();
    restoreView(c, view);
    c.scene.setBackground(start, { history: false });
    if (keep && JSON.stringify(start) !== JSON.stringify(cur)) c.scene.setBackground(cur);
    c.renderToolbar();
    if (phonePanel) c.openPanel(phonePanel, phonePanel === 'background' ? { tab: 'photos' } : {});
    else if (c.S.panel === 'background') c.renderPanel(true);
  }
  function teardown() {
    if (!ED) return;
    var c = ED.c;
    if (ED.overlay && ED.overlay.parentNode) ED.overlay.parentNode.removeChild(ED.overlay);
    if (ED.bar && ED.bar.parentNode) ED.bar.parentNode.removeChild(ED.bar);
    c.scene.editBackground(null);
    var root = document.getElementById('sx');
    if (root) root.classList.remove('is-bgedit');
    ED = null;
    if (c.modes) c.modes.ended('bgedit');
  }
  function pageSize() { var d = ED.c.doc(); return { W: d.width, H: d.height }; }
  function docPoint(e) {
    var r = ED.c.scene.pageRect();
    var z = ED.c.scene.zoom();
    return { x: (e.clientX - r.left) / z, y: (e.clientY - r.top) / z };
  }
  /* Zoom the photo by factor f about a page point (document units). */
  function zoomed(base, f, pt) {
    var ps = pageSize();
    var next = clone(base);
    var s = spec(base);
    var cx = ps.W / 2 + s.x * ps.W, cy = ps.H / 2 + s.y * ps.H;
    var real;
    if (s.fit === 'tile') {
      var size = clamp(s.tile.size * f, 0.03, 2);
      real = size / s.tile.size;
      next.tile = { size: size, gap: s.tile.gap };
    } else {
      var lo = s.fit === 'cover' ? 1 : 0.1;
      var sc = clamp(s.scale * f, lo, 10);
      real = sc / s.scale;
      next.scale = sc;
    }
    pt = pt || { x: ps.W / 2, y: ps.H / 2 };
    next.x = (pt.x + (cx - pt.x) * real - ps.W / 2) / ps.W;
    next.y = (pt.y + (cy - pt.y) * real - ps.H / 2) / ps.H;
    return settle(ED.c, next);
  }
  function moved(base, dx, dy) {
    var ps = pageSize();
    var s = spec(base);
    var next = clone(base);
    next.x = s.x + dx / ps.W;
    next.y = s.y + dy / ps.H;
    return settle(ED.c, next);
  }
  function resetFrame() {
    begin('reset');
    var next = clone(ED.cur);
    next.x = 0; next.y = 0; next.scale = 1;
    if (spec(next).fit === 'tile') next.tile = { size: 0.25, gap: spec(next).tile.gap };
    apply(settle(ED.c, next));
    end();
  }
  function setPeek(on) {
    if (!ED) return;
    ED.peek = !!on;
    ED.c.scene.editBackground({ peek: ED.peek });
    if (ED.bar) {
      var b = ED.bar.querySelector('[data-bgx="peek"]');
      if (b) { b.setAttribute('aria-pressed', String(ED.peek)); b.innerHTML = ED.c.ic(ED.peek ? 'eyeOff' : 'eye') + '<span>' + (ED.peek ? 'Show design' : 'Hide design') + '</span>'; }
    }
  }

  function buildOverlay(c) {
    var ov = document.createElement('div');
    ov.className = 'sxb-edit';
    ov.setAttribute('aria-hidden', 'true');
    c.E.sceneEl.appendChild(ov);
    ED.overlay = ov;
    var g = null;
    function stop(e) { e.stopPropagation(); }
    function startGesture() {
      var ids = Object.keys(ED.ptrs);
      if (ids.length >= 2) {
        var a = ED.ptrs[ids[0]], b = ED.ptrs[ids[1]];
        g = { type: 'pinch', base: clone(ED.cur), dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid: docPoint({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }), key: 'pinch' + Date.now() };
      } else if (ids.length === 1) {
        var p = ED.ptrs[ids[0]];
        g = { type: 'pan', base: clone(ED.cur), x: p.x, y: p.y, key: 'pan' + Date.now() };
      } else g = null;
    }
    ov.addEventListener('pointerdown', function (e) {
      stop(e);
      e.preventDefault();
      if (!ED) return;
      try { ov.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events */ }
      ED.ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
      ov.classList.add('is-dragging');
      startGesture();
    });
    ov.addEventListener('pointermove', function (e) {
      stop(e);
      if (!ED || !ED.ptrs[e.pointerId]) return;
      ED.ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (!g) return;
      var z = ED.c.scene.zoom();
      if (g.type === 'pan') {
        var dx = (e.clientX - g.x) / z, dy = (e.clientY - g.y) / z;
        if (Math.abs(dx) + Math.abs(dy) < 0.01) return;
        begin(g.key);
        apply(moved(g.base, dx, dy));
      } else {
        var ids = Object.keys(ED.ptrs);
        if (ids.length < 2) return;
        var a = ED.ptrs[ids[0]], b = ED.ptrs[ids[1]];
        var dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        var mid = docPoint({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 });
        begin(g.key);
        var next = zoomed(g.base, dist / g.dist, g.mid);
        apply(moved(next, mid.x - g.mid.x, mid.y - g.mid.y));
      }
    });
    function up(e) {
      stop(e);
      if (!ED) return;
      delete ED.ptrs[e.pointerId];
      if (!Object.keys(ED.ptrs).length) { ov.classList.remove('is-dragging'); g = null; end(); }
      else { end(); startGesture(); }
    }
    ov.addEventListener('pointerup', up);
    ov.addEventListener('pointercancel', up);
    ov.addEventListener('wheel', function (e) {
      stop(e);
      e.preventDefault();
      if (!ED) return;
      var dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 16;
      if (e.deltaMode === 2) dy *= 400;
      begin('wheel');
      clearTimeout(ED.wheelT);
      ED.wheelT = setTimeout(end, 350);
      apply(zoomed(ED.cur, Math.exp(-dy * 0.0015), docPoint(e)));
    }, { passive: false });
    ov.addEventListener('dblclick', function (e) { stop(e); e.preventDefault(); finish(true); });
    ov.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  function zoomValue() {
    var s = spec(ED.cur);
    return Math.round((s.fit === 'tile' ? s.tile.size : s.scale) * 100);
  }
  function buildBar(c) {
    var touch = c.isPhone() || (window.matchMedia && matchMedia('(pointer: coarse)').matches);
    var bar = c.h('<div class="sxb-bar" role="toolbar" aria-label="Edit background">' +
      '<div class="sxb-bar-info"><span class="sxb-bar-ic">' + c.ic('move') + '</span><span><strong>Edit background</strong><small>' + (touch ? 'Drag to move · pinch to zoom' : 'Drag to move · scroll to zoom · arrows nudge') + '</small></span></div>' +
      '<div class="sxb-bar-zoom"><button type="button" class="sx-iconbtn" data-bgx="out" aria-label="Zoom out">' + c.ic('minus') + '</button><span class="sxb-zoom-host"></span><button type="button" class="sx-iconbtn" data-bgx="in" aria-label="Zoom in">' + c.ic('plus') + '</button></div>' +
      '<div class="sxb-bar-act">' +
      '<button type="button" class="sxb-btn" data-bgx="reset" title="Reset position and zoom (0)">' + c.ic('reset') + '<span>Reset</span></button>' +
      '<button type="button" class="sxb-btn" data-bgx="peek" aria-pressed="false" title="Hide the design to see the whole photo">' + c.ic('eye') + '<span>Hide design</span></button>' +
      '<button type="button" class="sxb-btn" data-bgx="cancel" title="Cancel (Esc)">' + c.ic('x') + '<span>Cancel</span></button>' +
      '<button type="button" class="btn btn-gold sxb-done" data-bgx="done" title="Done (Enter)">' + c.ic('check') + '<span>Done</span></button>' +
      '</div></div>');
    var s = spec(ED.cur);
    var tile = s.fit === 'tile';
    var slider = c.ui.slider({
      label: tile ? 'Tile size' : 'Zoom', min: tile ? 3 : (s.fit === 'cover' ? 100 : 10), max: tile ? 200 : 1000, step: 1, value: zoomValue(), reset: tile ? 25 : 100,
      fmt: function (v) { return v + '%'; },
      onInput: function (v, key) {
        if (!ED) return;
        begin('slider' + key);
        var cur = spec(ED.cur);
        apply(zoomed(ED.cur, (v / 100) / (tile ? cur.tile.size : cur.scale), null));
      },
      onEnd: end
    });
    slider.classList.add('sxb-zoom');
    bar.querySelector('.sxb-zoom-host').appendChild(slider);
    ED.slider = slider;
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-bgx]');
      if (!b || !ED) return;
      var k = b.getAttribute('data-bgx');
      if (k === 'done') finish(true);
      else if (k === 'cancel') finish(false);
      else if (k === 'reset') resetFrame();
      else if (k === 'peek') setPeek(!ED.peek);
      else if (k === 'in' || k === 'out') { begin('btn' + Date.now()); apply(zoomed(ED.cur, k === 'in' ? 1.15 : 1 / 1.15, null)); end(); }
    });
    c.E.stage.appendChild(bar);
    ED.bar = bar;
    syncBar();
    var done = bar.querySelector('[data-bgx="done"]');
    if (done && !touch) setTimeout(function () { try { done.focus({ preventScroll: true }); } catch (e) { /* old browsers */ } }, 30);
  }
  function syncBar() {
    if (!ED || !ED.slider) return;
    ED.slider.set(zoomValue());
  }
  function typingTarget(t) { return t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable); }
  function onKey(e) {
    if (!ED || document.documentElement.classList.contains('sxpr-open')) return;   /* Present (le-studio-present.js) has the keys */
    var k = e.key;
    var mod = e.ctrlKey || e.metaKey;
    var modal = document.getElementById('sx-modal');
    if (modal && !modal.hidden) return;
    if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); return; }
    if (typingTarget(e.target)) return;
    if (ED.bar && ED.bar.contains(e.target) && (k === 'Enter' || k === ' ') && e.target.tagName === 'BUTTON') return;
    var ps = pageSize();
    var step = e.shiftKey ? 0.1 : 0.01;
    var handled = true;
    if (k === 'Enter') finish(true);
    else if (mod && (k === 'z' || k === 'Z')) localUndo(e.shiftKey);
    else if (mod && (k === 'y' || k === 'Y')) localUndo(true);
    else if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') {
      begin('nudge');
      clearTimeout(ED.nudgeT);
      ED.nudgeT = setTimeout(end, 700);
      var dx = k === 'ArrowLeft' ? -1 : k === 'ArrowRight' ? 1 : 0;
      var dy = k === 'ArrowUp' ? -1 : k === 'ArrowDown' ? 1 : 0;
      apply(moved(ED.cur, dx * step * ps.W, dy * step * ps.H));
    } else if (!mod && (k === '+' || k === '=' || k === '-' || k === '_')) {
      begin('key' + Date.now());
      apply(zoomed(ED.cur, (k === '-' || k === '_') ? 1 / 1.1 : 1.1, null));
      end();
    } else if (!mod && (k === '0' || k === 'r' || k === 'R')) resetFrame();
    else if (!mod && (k === 'h' || k === 'H')) setPeek(!ED.peek);
    else if (mod) handled = false;
    else if (k === 'Tab') handled = false;
    if (handled) { e.preventDefault(); e.stopPropagation(); }
  }
  window.addEventListener('keydown', onKey, true);
  /* Header undo / redo act on the edit session while it is open. */
  document.addEventListener('click', function (e) {
    if (!ED) return;
    var b = e.target.closest && e.target.closest('[data-cmd="undo"],[data-cmd="redo"]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    localUndo(b.getAttribute('data-cmd') === 'redo');
  }, true);

  /* Entering: double-click (or double-tap) empty page area when the background is a photo. */
  function emptyPageAt(c, clientX, clientY) {
    if (!c.S.project || ED || c.S.tool !== 'select' || c.S.editing || c.S.preview || c.S.pick) return false;
    if (!isPhoto(c.doc().background)) return false;
    var r = c.scene.pageRect();
    if (!r || clientX < r.left || clientY < r.top || clientX > r.right || clientY > r.bottom) return false;
    var z = c.scene.zoom();
    return !c.scene.hitTest((clientX - r.left) / z, (clientY - r.top) / z);
  }
  function bindEntry(c) {
    var el = c.E.sceneEl;
    el.addEventListener('dblclick', function (e) {
      if (e.target && e.target.closest && e.target.closest('.sxb-edit')) return;
      if (!emptyPageAt(c, e.clientX, e.clientY)) return;
      e.stopPropagation();
      e.preventDefault();
      enter(c);
    }, true);
    var lastTap = null;
    el.addEventListener('pointerup', function (e) {
      if (e.pointerType !== 'touch' || ED) return;
      var now = Date.now();
      if (lastTap && now - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 28 && emptyPageAt(c, e.clientX, e.clientY)) {
        lastTap = null;
        setTimeout(function () { enter(c); }, 0);
        return;
      }
      lastTap = { t: now, x: e.clientX, y: e.clientY };
    }, true);
  }

  /* ---------- Mini preview of the background ---------- */
  function drawOne(x, img, s, p, sx, sy, sw, sh) {
    x.save();
    x.translate(p.cx, p.cy);
    x.scale(p.kx, p.ky);
    x.rotate(p.rad);
    if (s.flipX || s.flipY) x.scale(s.flipX ? -1 : 1, s.flipY ? -1 : 1);
    x.drawImage(img, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
    x.restore();
  }
  function cssLook(bg, k) {
    var a = bg.adjust || {};
    var f = [];
    var s = spec(bg);
    if (s.blur > 0) f.push('blur(' + Math.max(0.3, s.blur * k).toFixed(2) + 'px)');
    if (a.brightness) f.push('brightness(' + (1 + a.brightness / 200).toFixed(3) + ')');
    if (a.contrast) f.push('contrast(' + (1 + a.contrast / 150).toFixed(3) + ')');
    if (a.saturation) f.push('saturate(' + Math.max(0, 1 + a.saturation / 100).toFixed(3) + ')');
    if (a.warmth > 0) f.push('sepia(' + (a.warmth / 150).toFixed(3) + ')');
    if (bg.filter && /mono|noir/.test(bg.filter.name)) f.push('grayscale(' + ((bg.filter.intensity == null ? 100 : bg.filter.intensity) / 100) + ')');
    return f.join(' ');
  }
  function paintMini(c, cv, bg, box) {
    var d = c.doc();
    var W = d.width, Hh = d.height;
    var k = Math.min(box / W, box / Hh);
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.max(1, Math.round(W * k * dpr));
    cv.height = Math.max(1, Math.round(Hh * k * dpr));
    cv.style.width = Math.round(W * k) + 'px';
    cv.style.height = Math.round(Hh * k) + 'px';
    var x = cv.getContext('2d');
    x.setTransform(k * dpr, 0, 0, k * dpr, 0, 0);
    x.fillStyle = bg.color || '#ffffff';
    x.fillRect(0, 0, W, Hh);
    var m = c.mem[bg.src];
    if (!m || !m.canvas) return;
    var s = spec(bg);
    var iw = m.canvas.width, ih = m.canvas.height;
    var sx = iw * s.crop.x, sy = ih * s.crop.y, sw = Math.max(1, iw * s.crop.w), sh = Math.max(1, ih * s.crop.h);
    var p = LE.Scene.backgroundPlacement(bg, W, Hh, sw, sh);
    x.save();
    x.beginPath();
    x.rect(0, 0, W, Hh);
    x.clip();
    x.globalAlpha = s.opacity;
    var look = cssLook(bg, k * dpr);
    if (look && 'filter' in x) x.filter = look;
    if (s.fit === 'tile') {
      var gap = s.tile.gap * W, cw = p.dw + gap, ch = p.dh + gap;
      var x0 = p.cx - Math.ceil((p.cx + cw / 2) / cw) * cw, y0 = p.cy - Math.ceil((p.cy + ch / 2) / ch) * ch;
      var n = 0;
      for (var ty = y0; ty < Hh + ch && n < 900; ty += ch) for (var tx = x0; tx < W + cw && n < 900; tx += cw, n++) drawOne(x, m.canvas, s, { cx: tx, cy: ty, kx: p.kx, ky: p.ky, rad: p.rad }, sx, sy, sw, sh);
    } else drawOne(x, m.canvas, s, p, sx, sy, sw, sh);
    x.restore();
    if (s.dim && s.dim.amount > 0) {
      x.globalAlpha = s.dim.amount;
      x.fillStyle = s.dim.color;
      x.fillRect(0, 0, W, Hh);
      x.globalAlpha = 1;
    }
  }

  /* ---------- Panel ----------
     The panel always opens on Photos (the JustEdit collection, your uploads, stock search), then Colour, Gradient,
     Patterns (icon and emoji patterns, le-studio-patterns.js, plus the geometric ones) and Textures. */
  var TABS = [['photos', 'Photos'], ['solid', 'Colour'], ['gradients', 'Gradient'], ['patterns', 'Patterns'], ['textures', 'Textures']];
  var VIEW = null;
  function isMotif(bg) { return !!(bg && bg.spec && bg.spec.kind === 'motif'); }
  function viewKey(bg) {
    if (VIEW && VIEW.tab === 'patterns') return 'pat|' + (isMotif(bg) ? bg.spec.id + '|' + bg.spec.motifs.length : bg && bg.spec ? bg.spec.kind + bg.spec.id : 'none');
    if (VIEW && VIEW.tab === 'textures') return 'tex';
    if (VIEW && VIEW.tab === 'gradients') return 'grad';   /* the gradients view keeps itself in step (le-studio-gradients.js) */
    if (!isPhoto(bg)) return 'none|' + (bg && bg.spec ? JSON.stringify(bg.spec) : bg && bg.type);
    var s = spec(bg);
    return [bg.src, s.fit, !!(bg.filter && bg.filter.name), bg.filter && bg.filter.name].join('|');
  }
  function tabBar(c, tab) {
    var holder = document.createElement('div');
    var row = U().tabs(c, holder, TABS, tab, function (t) { c.S.panelOpts.tab = t; c.S.panelOpts.section = null; c.renderPanel(true); });
    row.classList.add('is-fill', 'sxb-tabs');
    row.setAttribute('aria-label', 'Background type');
    row.querySelectorAll('button').forEach(function (b, i) { b.setAttribute('data-le-help', 'background.tab.' + TABS[i][0]); b.setAttribute('data-bg-tab', TABS[i][0]); });
    return row;
  }

  /* ---------- The root page: the current background and five tiles ---------- */
  var ROOT = null, LAST_TILE = '';
  var TYPE_NAMES = { photos: 'Photo', solid: 'Colour', gradients: 'Gradient', patterns: 'Pattern', textures: 'Texture' };
  function kindOf(bg) {
    if (isPhoto(bg)) return 'photos';
    var k = bg && bg.spec && bg.spec.kind;
    if (k === 'motif' || k === 'pattern') return 'patterns';
    if (k === 'texture') return 'textures';
    if (k || (bg && bg.type === 'gradient')) return 'gradients';
    return 'solid';
  }
  function rootSig(bg) { try { return JSON.stringify(bg || null); } catch (e) { return String(Math.random()); } }
  /* The root page also changes when a waves or blobs background comes or goes (its Remove background button). */
  function rootKey(c, bg) { return rootSig(bg) + (c.bgRemovable && c.bgRemovable() ? '+' : ''); }
  function sw(css) { var n = document.createElement('span'); n.className = 'bgp'; n.style.background = css; return n; }
  function swImg(url) { var n = document.createElement('span'); n.className = 'bgp'; n.style.background = 'center / cover no-repeat url("' + url + '")'; return n; }
  function colorPreviews(c) {
    var have = (c.docColors ? c.docColors() : []).filter(function (x) { return /^#/.test(x); });
    var fill = ['#F2D594', '#E0668E', '#7457F0', '#2F7D6B'];
    return have.concat(fill).slice(0, 3).map(sw);
  }
  function gradientPreviews() {
    var COLOR = window.LEStudioColor, out = [];
    try { var list = COLOR && COLOR.gradients ? COLOR.gradients() : []; [0, 5, 11].forEach(function (i) { if (list[i]) out.push(sw(COLOR.gradCss(list[i]))); }); } catch (e) { /* previews are optional */ }
    return out.length ? out : [sw('linear-gradient(135deg,#E0668E,#D07A45)'), sw('linear-gradient(135deg,#06B6D4,#8B5CF6)'), sw('linear-gradient(135deg,#43E97B,#38F9D7)')];
  }
  function patternPreviews() {
    var COLOR = window.LEStudioColor, out = [];
    try {
      var list = COLOR && COLOR.patterns ? COLOR.patterns() : [];
      [0, 4, 9].forEach(function (i) {
        var p = list[i];
        if (!p) return;
        var m = p.svg(40, '#7457f0', '#ffffff');
        out.push(swImg('data:image/svg+xml,' + encodeURIComponent(LE.project && LE.project.sanitizeSvg ? (LE.project.sanitizeSvg(m) || m) : m)));
      });
    } catch (e) { /* previews are optional */ }
    return out;
  }
  var GLASS_PV = [
    '<span class="bgx-pv" style="display:block;width:100%;height:48px;border-radius:6px;background:repeating-linear-gradient(90deg,rgba(255,255,255,.35) 0 1px,rgba(255,255,255,0) 2px 9px),radial-gradient(circle at 30% 40%,#FF7A2F 0 22%,#FFF4E2 46%)"></span>',
    '<span class="bgx-pv" style="display:block;width:100%;height:48px;border-radius:6px;background:linear-gradient(90deg,transparent 0 33%,#FFF4E2 33% 34%,transparent 34% 66%,#FFF4E2 66% 67%,transparent 67%),radial-gradient(circle at 60% 50%,#E0151B 0 20%,#FFB000 38%,#FFF4E2 58%)"></span>',
    '<span class="bgx-pv" style="display:block;width:100%;height:48px;border-radius:6px;background:radial-gradient(circle,rgba(255,255,255,.45) 0 34%,transparent 36%) 0 0/8px 8px,radial-gradient(circle,#4A0024 0 18%,#FF4F9A 48%,#FAF1F5 80%)"></span>'
  ];
  function texturePreviews() {
    var COLOR = window.LEStudioColor, out = [];
    try {
      var list = COLOR && COLOR.textures ? COLOR.textures() : [];
      [0, 1, 2].forEach(function (i) { if (list[i]) out.push(swImg(texThumb(list[i], '#3b2f63', '#f6efe1'))); });
    } catch (e) { /* previews are optional */ }
    return out;
  }
  function photoPreviews(c) {
    var ids = c.S.project ? Object.keys(c.S.project.assets || {}).filter(function (id) { return !/^background-removal-mask/.test((c.S.project.assets[id] || {}).name || ''); }).slice(0, 3) : [];
    var fallback = ['arch-01', 'nature-02', 'travel-05'].map(function (n) { return swImg('../assets/photos/collage/' + n + '.jpg'); });
    if (!ids.length) return fallback;
    return Promise.all(ids.map(function (id) { return c.thumbUrl(id); })).then(function (urls) { var ok = urls.filter(Boolean).map(swImg); return ok.length ? ok : fallback; });
  }
  function rowThumb(c, bg, kind) {
    var n = document.createElement('span');
    n.className = 'bgp';
    var COLOR = window.LEStudioColor, css = '';
    try {
      if (kind === 'solid') css = bg && bg.color ? bg.color : '#ffffff';
      else if (kind === 'gradients') css = bg.spec && COLOR ? COLOR.gradCss(bg.spec) : c.cssFill(bg);
      else if (kind === 'patterns' || kind === 'textures') css = (bg.spec && (bg.spec.bg || bg.spec.base)) || '#f6efe1';
    } catch (e) { css = 'var(--surface-2)'; }
    if (kind === 'photos') c.thumbUrl(bg.src).then(function (u) { if (u) n.style.background = 'center / cover no-repeat url("' + u + '")'; });
    else n.style.background = css || 'var(--surface-2)';
    return n;
  }
  function goPage(c, tab) { LAST_TILE = tab; c.S.panelOpts = { tab: tab }; c.renderPanel(); }
  /* A type's page: the Back chevron and the type as the title (the shell builds the header before the page draws). */
  function pageHeader(c, body, tab) {
    if (!LE.pk) return;
    var head = LE.pk.header(body, { title: TYPE_NAMES[tab] || 'Background', back: function () { c.S.panelOpts = {}; c.renderPanel(); }, backLabel: 'Back to Background' });
    var b = head && head.querySelector('.pk-back');
    if (b) { try { b.focus({ preventScroll: true }); } catch (e) { /* focus is a courtesy */ } }
  }
  function rootPage(c, body, bg) {
    var pk = LE.pk;
    var host = c.h('<div class="sxb-root"></div>');
    body.appendChild(host);
    var kind = kindOf(bg);
    var meta = kind === 'solid' ? String((bg && bg.color) || '#ffffff').toUpperCase() : kind === 'photos' ? 'Fills the page' : kind === 'patterns' ? (bg.spec && bg.spec.name) || 'Repeats across the page' : kind === 'textures' ? 'Paper and texture' : 'Blends across the page';
    var now = pk.section(host, { title: 'On the page now' });
    /* A design opened from a photo: the photo covers the page, so it is what people see as the background. Say so (with the
       way to edit it) before the colour under it, which otherwise read as "Colour #FFFFFF" over a page full of photo. */
    var base = c.baseLayer && c.baseLayer(), d0 = c.doc();
    var covers = !!(base && base.src && d0 && base.x <= 1 && base.y <= 1 && base.x + base.w >= d0.width - 1 && base.y + base.h >= d0.height - 1);
    if (covers) {
      var bth = document.createElement('span');
      bth.className = 'bgp';
      c.thumbUrl(base.src).then(function (u) { if (u) bth.style.background = 'center / cover no-repeat url("' + u + '")'; });
      var pr = pk.row(now, { thumb: bth, name: 'Your photo', meta: 'Covers the page · Edit photo', help: 'background.current', onClick: function () { if (c.editPhoto) c.editPhoto(base.id); } });
      pr.classList.add('sxb-basephoto');
      if (kind === 'solid') meta += ' · under your photo';
    }
    var rowEl = pk.row(now, { thumb: rowThumb(c, bg, kind), name: TYPE_NAMES[kind], meta: meta, help: 'background.current', onClick: function () { goPage(c, kind); } });
    rowEl.classList.add('sxb-now');
    /* Edit map / Edit gradient / …, Make it an element, and a plain note where a recipe was not kept (le-studio-bgkeep.js). */
    if (window.LEStudioBgKeep) window.LEStudioBgKeep.panel(c, now, bg, rowEl);
    /* A photo, texture, pattern, gradient or background layer can be taken away: the plain colour stays. */
    if (c.bgRemovable && c.bgRemovable()) {
      var rmRow = c.h('<div class="sxb-row2 sxb-remove-row"></div>');
      var rmBtn = U().btn(c, 'Remove background', 'trash', 'btn btn-ghost btn-sm sxb-remove', function () { c.removeBackground(); });
      rmBtn.setAttribute('data-le-help', 'background.current');
      rmRow.appendChild(rmBtn);
      now.appendChild(rmRow);
    }
    var browse = pk.section(host, { title: 'Choose a type' });
    var tiles = [
      { id: 'solid', label: 'Colour', previews: function () { return colorPreviews(c); }, help: 'background.tab.solid' },
      { id: 'gradients', label: 'Gradient', previews: function () { return gradientPreviews(); }, help: 'background.tab.gradients' },
      { id: 'photos', label: 'Photo', previews: function () { return photoPreviews(c); }, help: 'background.tab.photos' },
      { id: 'patterns', label: 'Pattern', previews: function () { return patternPreviews(); }, help: 'background.tab.patterns' },
      { id: 'textures', label: 'Texture', previews: function () { return texturePreviews(); }, help: 'background.tab.textures' },   /* six even tiles, two by three */
      /* Glass and light (le-studio-bgfx.js, docs/BGFX.md): its own panel; drawn previews here so nothing downloads until it opens. */
      { id: 'bgfx', label: 'Glass and light', previews: GLASS_PV, onClick: function () { c.openPanel('bgfx'); } }
    ];
    tiles.forEach(function (t) { t.selected = t.id === kind; });
    var grid = pk.tiles(browse, tiles, { onPick: function (it) { goPage(c, it.id); } });
    grid.classList.add('sxb-types');
    var back = LAST_TILE && grid.querySelector('[data-id="' + LAST_TILE + '"]');
    if (back) { LAST_TILE = ''; setTimeout(function () { try { back.focus({ preventScroll: true }); } catch (e) { /* focus is a courtesy */ } }, 0); }
    host.appendChild(c.h('<p class="sx-note sxb-hint">Pick a type, then tap a choice. It lands on the page at once; Undo is one tap away.</p>'));
  }

  P.background = {
    title: 'Background', eyebrow: 'Photo, colour, gradient, pattern', select: true,
    render: function (c, body, o) {
      o = o || {};
      VIEW = null;
      var u = U();
      if (u.needProject && u.needProject(c, body)) return;
      var bg = c.doc().background || { type: 'color', color: '#ffffff' };
      /* No type asked for: the panel opens on the current background and five tiles. A type opens its page, with Back. */
      if (!o.tab && o.section !== 'remove') { ROOT = rootKey(c, bg); rootPage(c, body, bg); return; }
      ROOT = null;
      var tab = o.section === 'remove' ? 'photos' : (o.tab === 'solid' || o.tab === 'gradients' || o.tab === 'patterns' || o.tab === 'textures' ? o.tab : 'photos');
      pageHeader(c, body, tab);
      if (tab === 'solid' && OLD && OLD.render) {
        /* The colour module's Solid view; its own tab row gives way to the Back chevron. */
        OLD.render(c, body, Object.assign({}, o, { tab: tab }));
        var old = body.querySelector('.sx-sticky .sx-tabs-row');
        if (old) { var st = old.parentNode; old.remove(); if (st.classList.contains('sx-sticky') && !st.children.length) st.remove(); }
        return;
      }
      var host = c.h('<div class="sx-bg-host sxb-panel"></div>');
      body.appendChild(host);
      VIEW = { tab: tab, sync: [], mini: null };
      VIEW.key = viewKey(bg);
      if (tab === 'patterns') { patternsTab(c, host, bg, o); return; }
      if (tab === 'gradients') { gradientsTab(c, host, bg, o); return; }
      if (tab === 'textures') { textures(c, host, bg); return; }
      if (isPhoto(bg)) photoControls(c, host, bg);
      else photoEmpty(c, host, bg);
      collection(c, host, bg);
      sources(c, host, bg);
      if (u.removeBg) u.removeBg(c, host, o);
    },
    doc: function (c) {
      if (!VIEW) { if (ROOT && ROOT !== rootKey(c, c.doc().background)) c.renderPanel(true); return; }
      var bg = c.doc().background;
      if (viewKey(bg) !== VIEW.key) { c.renderPanel(true); return; }
      if (VIEW.tab === 'patterns' || VIEW.tab === 'gradients') { VIEW.sync.forEach(function (f) { try { f(bg); } catch (e) { /* stale node */ } }); return; }
      if (!isPhoto(bg)) return;
      VIEW.sync.forEach(function (f) { try { f(bg); } catch (e) { /* stale node */ } });
    }
  };
  /* Patterns: the icon & emoji maker (its own module) above the geometric patterns of the colour module. */
  function patternsTab(c, host, bg, o) {
    var M = LE.modules;
    var mine = c.h('<div class="sxb-motifs"></div>');
    host.appendChild(mine);
    var geo = c.h('<details class="le-fold sxb-geo" data-le-fold="background-geometric" data-le-help="background.geometric"><summary>Geometric patterns</summary><div class="sxb-geo-body"></div></details>');
    host.appendChild(geo);
    if (bg.spec && bg.spec.kind === 'pattern') geo.open = true;
    if (OLD && OLD.render) {
      var tmp = document.createElement('div');
      OLD.render(c, tmp, Object.assign({}, o, { tab: 'patterns' }));
      var inner = tmp.querySelector('.sx-bg-host');
      if (inner) geo.querySelector('.sxb-geo-body').appendChild(inner);
    }
    var view = VIEW;
    function draw() {
      if (VIEW !== view || !mine.isConnected) return;
      mine.innerHTML = '';
      if (P._bgMotifs) P._bgMotifs(c, mine, c.doc().background, view);
    }
    if (P._bgMotifs) draw();
    else if (M && M.need) {
      mine.appendChild(c.h('<div class="le-load-wait" aria-busy="true"><span class="skel skel-cards"></span></div>'));
      M.need('patterns').then(draw, function () { mine.innerHTML = '<p class="sx-note">Patterns did not load. Check your connection and open the tab again.</p>'; });
    }
  }

  /* Gradient: the rich gradients gallery and editor (their own module) above the classic gradients of the colour module. */
  function gradientsTab(c, host, bg, o) {
    var M = LE.modules;
    var mine = c.h('<div class="sxb-grads"></div>');
    host.appendChild(mine);
    var old = c.h('<details class="le-fold sxb-classic" data-le-fold="background-classic-gradients" data-le-help="gradients.classic"><summary>Classic gradients</summary><div class="sxb-classic-body"></div></details>');
    host.appendChild(old);
    if (bg && (bg.type === 'gradient' || (bg.spec && bg.spec.kind === 'gradient')) && !(bg.spec && bg.spec.kind === 'rich')) old.open = true;
    if (OLD && OLD.render) {
      var tmp = document.createElement('div');
      OLD.render(c, tmp, Object.assign({}, o, { tab: 'gradients' }));
      var inner = tmp.querySelector('.sx-bg-host');
      if (inner) old.querySelector('.sxb-classic-body').appendChild(inner);
    }
    var view = VIEW;
    function draw() {
      if (VIEW !== view || !mine.isConnected) return;
      mine.innerHTML = '';
      if (P._bgGradients) P._bgGradients(c, mine, c.doc().background, view, o);
    }
    if (P._bgGradients) draw();
    else if (M && M.need) {
      mine.appendChild(c.h('<div class="le-load-wait" aria-busy="true"><span class="skel skel-cards"></span></div>'));
      M.need('gradients').then(draw, function () { mine.innerHTML = '<p class="sx-note">Gradients did not load. Check your connection and open the tab again.</p>'; });
    }
  }

  function sec(c, title, extra) { return c.ui.section(title, extra); }
  function secBody(s) { return s.querySelector('.sx-sec-body'); }
  function slider(c, o, read) {
    var n = c.ui.slider(o);
    VIEW.sync.push(function (bg) { n.set(read(bg)); });
    return n;
  }

  function photoEmpty(c, host, bg) {
    var card = c.h('<div class="sx-card sxb-empty"><div class="sxb-empty-art">' + c.ic('image') + '</div><div><strong>Fill the page with a photo</strong><p>Pick one below, then frame it, blur it or tint it, right on the canvas.</p></div></div>');
    var one = c.one();
    if (one && one.type === 'image' && one.src) {
      var row = c.h('<div class="sxb-row2"></div>');
      var b = U().btn(c, 'Use selected photo', 'background', 'btn btn-gold btn-sm', function () { fromLayer(c, one.id); });
      b.setAttribute('data-le-help', 'background.photo.fromLayer');
      row.appendChild(b);
      card.appendChild(row);
    }
    host.appendChild(card);
  }

  /* ---------- The JustEdit collection (generated library, docs: brief contract 1) ----------
     LE.stockLocal when present, else the manifest itself, else the bundled collage photos for each category. */
  function root() { var r = document.documentElement.getAttribute('data-root') || ''; if (r && r.charAt(r.length - 1) !== '/') r += '/'; return r; }
  var CATS = [
    ['luxury-backdrop', 'Luxury'], ['texture-paper-marble', 'Paper & marble'], ['abstract-gradient', 'Abstract'], ['nature-botanical', 'Botanical'],
    ['travel-landscape', 'Landscapes'], ['interiors', 'Interiors'], ['architecture', 'Architecture'], ['seasonal-holiday', 'Seasonal'], ['wedding', 'Wedding'], ['events-celebration', 'Celebration']
  ];
  var POOL = {
    'luxury-backdrop': ['soft-02', 'still-01', 'arch-01', 'still-02', 'arch-02', 'sky-03'],
    'texture-paper-marble': ['arch-01', 'arch-02', 'sky-01', 'still-02', 'sky-02', 'soft-02'],
    'abstract-gradient': ['sky-03', 'sky-04', 'soft-02', 'sky-01', 'sky-02', 'soft-01'],
    'nature-botanical': ['garden-01', 'garden-02', 'garden-03', 'garden-04', 'garden-05', 'garden-06', 'nature-01', 'nature-02'],
    'travel-landscape': ['travel-01', 'travel-02', 'travel-03', 'travel-04', 'travel-05', 'travel-06', 'travel-07', 'travel-08'],
    interiors: ['books-01', 'books-02', 'books-03', 'books-04', 'still-03', 'still-04'],
    architecture: ['arch-01', 'arch-02', 'arch-03', 'arch-04', 'street-01', 'street-02', 'street-03', 'street-04'],
    'seasonal-holiday': ['garden-02', 'still-02', 'soft-02', 'sky-02'],
    wedding: ['soft-01', 'still-01', 'garden-03', 'paper-01'],
    'events-celebration': ['still-02', 'street-03', 'soft-02', 'sky-03']
  };
  var libJob = null;
  function stockLib() {
    if (libJob) return libJob;
    function manifest() {
      if (LE.stockLocal && typeof LE.stockLocal.load === 'function') return Promise.resolve(LE.stockLocal.load());
      return fetch(root() + 'assets/data/stock-local.json').then(function (r) { if (!r.ok) throw new Error('none'); return r.json(); });
    }
    var lib = Promise.resolve().then(manifest).then(function (m) { return m && Array.isArray(m.images) ? m.images : []; }, function () { return []; });
    var pool = fetch(root() + 'assets/data/collages/photos.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { return (j && j.photos) || []; }, function () { return []; });
    libJob = Promise.all([lib, pool]).then(function (a) {
      var by = {};
      a[0].forEach(function (im) {
        if (!im || typeof im.file !== 'string' || !/^assets\/photos\/[\w\/.-]+$/.test(im.file)) return;
        (by[im.cat] = by[im.cat] || []).push({ id: String(im.id || im.file), file: im.file, thumb: typeof im.thumb === 'string' && /^assets\/photos\/[\w\/.-]+$/.test(im.thumb) ? im.thumb : im.file, alt: String(im.alt || ''), w: im.w, h: im.h, source: { provider: 'JustEdit collection', license: 'Included with JustEdit' } });
      });
      var pics = {};
      a[1].forEach(function (p) { if (p && p.id) pics[p.id] = p; });
      CATS.forEach(function (ct) {
        if (by[ct[0]] && by[ct[0]].length) return;
        by[ct[0]] = (POOL[ct[0]] || []).map(function (id) {
          var p = pics[id] || {};
          return { id: id, file: 'assets/photos/collage/' + id + '.jpg', thumb: 'assets/photos/collage/' + id + '.jpg', alt: String(p.query || id.replace(/-\d+$/, '')), pool: true,
            source: p.license ? { provider: String(p.source || 'Openverse'), photographer: p.photographer, pageUrl: p.url, license: p.license, attribution: p.attribution } : null };
        });
      });
      return by;
    });
    libJob.catch(function () { libJob = null; });
    return libJob;
  }
  var collCat = null;
  function collection(c, host, bg) {
    var s = sec(c, 'JustEdit collection');
    s.classList.add('sxb-coll');
    s.setAttribute('data-le-help', 'background.collection');
    var b = secBody(s);
    var chips = c.h('<div class="sx-chips is-scroll sxb-cats" role="toolbar" aria-label="Photo categories"></div>');
    var grid = c.h('<div class="sxb-coll-grid" aria-live="polite"><span class="skel skel-cards"></span></div>');
    b.appendChild(chips);
    b.appendChild(grid);
    host.appendChild(s);
    var cat = collCat || CATS[0][0];
    CATS.forEach(function (ct) {
      var ch = c.h('<button type="button" class="sx-chip" data-cat="' + ct[0] + '" aria-pressed="' + (ct[0] === cat) + '">' + c.esc(ct[1]) + '</button>');
      ch.setAttribute('data-le-help', 'background.collection.' + ct[0]);
      ch.onclick = function () { cat = collCat = ct[0]; chips.querySelectorAll('.sx-chip').forEach(function (x) { x.setAttribute('aria-pressed', String(x === ch)); }); show(); };
      chips.appendChild(ch);
    });
    var lib = null;
    function show() {
      if (!lib) return;
      grid.innerHTML = '';
      var list = lib[cat] || [];
      if (!list.length) { grid.appendChild(c.h('<p class="sx-note is-muted">Nothing here yet.</p>')); return; }
      list.slice(0, 36).forEach(function (im) {
        var t = c.h('<button type="button" class="sxb-coll-pic"><img alt="" loading="lazy" decoding="async"></button>');
        t.setAttribute('aria-label', 'Use ' + (im.alt || 'this photo') + ' as the background');
        t.title = im.alt || '';
        t.setAttribute('data-file', im.file);
        t.querySelector('img').src = root() + im.thumb;
        t.onclick = function () { useStock(c, im, t); };
        grid.appendChild(t);
      });
    }
    stockLib().then(function (by) { lib = by; if (grid.isConnected) show(); }, function () { grid.innerHTML = '<p class="sx-note">The collection did not load.</p>'; });
  }
  function useStock(c, im, btn) {
    if (btn) { btn.setAttribute('aria-busy', 'true'); btn.classList.add('is-busy'); }
    return fetch(root() + im.file).then(function (r) { if (!r.ok) throw new Error('That photo is not on this copy.'); return r.blob(); }).then(function (blob) {
      var name = im.file.split('/').pop();
      var f = new File([blob], name, { type: blob.type || (/\.webp$/.test(name) ? 'image/webp' : 'image/jpeg') });
      return usePhoto(c, im.source ? { file: f, name: name, source: im.source } : f);
    }).catch(function (err) { c.toast((err && err.message) || 'Could not use that photo.'); return null; }).then(function (m) {
      if (btn) { btn.removeAttribute('aria-busy'); btn.classList.remove('is-busy'); }
      return m;
    });
  }

  /* Focal point: the part of the photo that stays in the middle when Fill crops it. */
  function focalOf(c, bg, sz) {
    var d = c.doc();
    var s = spec(bg), p = LE.Scene.backgroundPlacement(bg, d.width, d.height, sz.sw, sz.sh);
    var ox = -s.x * d.width, oy = -s.y * d.height;
    var c0 = Math.cos(p.rad), s0 = Math.sin(p.rad);
    var ux = ox / p.kx, uy = oy / p.ky;
    var lx = c0 * ux + s0 * uy, ly = -s0 * ux + c0 * uy;
    if (s.flipX) lx = -lx;
    if (s.flipY) ly = -ly;
    return { x: clamp(lx / sz.sw + 0.5, 0, 1), y: clamp(ly / sz.sh + 0.5, 0, 1) };
  }
  function focalPatch(c, bg, fx, fy, sz) {
    var d = c.doc(), W = d.width, Hh = d.height;
    var s = spec(bg), p = LE.Scene.backgroundPlacement(bg, W, Hh, sz.sw, sz.sh);
    var lx = (fx - 0.5) * sz.sw, ly = (fy - 0.5) * sz.sh;
    if (s.flipX) lx = -lx;
    if (s.flipY) ly = -ly;
    var c0 = Math.cos(p.rad), s0 = Math.sin(p.rad);
    var offx = p.kx * (c0 * lx - s0 * ly), offy = p.ky * (s0 * lx + c0 * ly);
    return { x: -offx / W, y: -offy / Hh };
  }
  function focal(c, host, bg) {
    var sz = cropSize(c, bg);
    var m = c.mem[bg.src];
    if (!sz || !m || !m.canvas) return;
    var s0 = sec(c, 'Focal point', '<button type="button" class="sx-link sxb-focal-reset">Centre</button>');
    s0.setAttribute('data-le-help', 'background.photo.focal');
    var b = secBody(s0);
    var box = c.h('<div class="sxb-focal" role="slider" tabindex="0" aria-label="Focal point: the part of the photo kept in view" aria-valuemin="0" aria-valuemax="100"><canvas></canvas><span class="sxb-focal-dot" aria-hidden="true"></span></div>');
    b.appendChild(box);
    b.appendChild(c.h('<p class="sx-note is-muted">Tap or drag on the person or product you want kept in view. Arrow keys nudge it.</p>'));
    host.appendChild(s0);
    var cv = box.querySelector('canvas'), dot = box.querySelector('.sxb-focal-dot');
    var s = spec(bg);
    var iw = m.canvas.width, ih = m.canvas.height;
    var k = Math.min(280 / sz.sw, 170 / sz.sh);
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var tw = Math.max(1, Math.round(sz.sw * k)), th = Math.max(1, Math.round(sz.sh * k));
    cv.width = Math.round(tw * dpr); cv.height = Math.round(th * dpr);
    cv.style.width = tw + 'px'; cv.style.height = th + 'px';
    var x = cv.getContext('2d');
    x.drawImage(m.canvas, iw * s.crop.x, ih * s.crop.y, sz.sw, sz.sh, 0, 0, cv.width, cv.height);
    var pic = document.createElement('canvas');
    pic.width = cv.width; pic.height = cv.height;
    pic.getContext('2d').drawImage(cv, 0, 0);
    /* The part of the photo the page shows, outlined; the rest dimmed. */
    function frame(b2) {
      var d = c.doc(), W = d.width, Hh = d.height;
      var s2 = spec(b2), p = LE.Scene.backgroundPlacement(b2, W, Hh, sz.sw, sz.sh);
      var c0 = Math.cos(p.rad), sn = Math.sin(p.rad);
      var pts = [[0, 0], [W, 0], [W, Hh], [0, Hh]].map(function (q) {
        var ux = (q[0] - p.cx) / p.kx, uy = (q[1] - p.cy) / p.ky;
        var lx = c0 * ux + sn * uy, ly = -sn * ux + c0 * uy;
        if (s2.flipX) lx = -lx;
        if (s2.flipY) ly = -ly;
        return [(lx / sz.sw + 0.5) * cv.width, (ly / sz.sh + 0.5) * cv.height];
      });
      x.clearRect(0, 0, cv.width, cv.height);
      x.drawImage(pic, 0, 0);
      x.save();
      x.fillStyle = 'rgba(12, 12, 16, 0.5)';
      x.beginPath();
      x.rect(0, 0, cv.width, cv.height);
      pts.forEach(function (q, i) { if (i) x.lineTo(q[0], q[1]); else x.moveTo(q[0], q[1]); });
      x.closePath();
      x.fill('evenodd');
      x.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      x.lineWidth = 1.5 * dpr;
      x.beginPath();
      pts.forEach(function (q, i) { if (i) x.lineTo(q[0], q[1]); else x.moveTo(q[0], q[1]); });
      x.closePath();
      x.stroke();
      x.restore();
      var f = focalOf(c, b2, sz);
      dot.style.left = (f.x * 100) + '%';
      dot.style.top = (f.y * 100) + '%';
      box.setAttribute('aria-valuenow', String(Math.round(f.x * 100)));
      box.setAttribute('aria-valuetext', Math.round(f.x * 100) + '% across, ' + Math.round(f.y * 100) + '% down');
    }
    frame(bg);
    VIEW.sync.push(frame);
    var key = null;
    function setAt(fx, fy, k2) { var cur = curBg(c); commit(c, focalPatch(c, cur, clamp(fx, 0, 1), clamp(fy, 0, 1), sz), k2); }
    function at(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; }
    box.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      key = 'focal' + Date.now();
      try { box.setPointerCapture(e.pointerId); } catch (err) { /* synthetic */ }
      var q = at(e); setAt(q.x, q.y, key);
    });
    box.addEventListener('pointermove', function (e) { if (!key) return; var q = at(e); setAt(q.x, q.y, key); });
    function up() { key = null; }
    box.addEventListener('pointerup', up);
    box.addEventListener('pointercancel', up);
    box.addEventListener('keydown', function (e) {
      var dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
      if (!dx && !dy) return;
      e.preventDefault();
      var f = focalOf(c, curBg(c), sz), st = e.shiftKey ? 0.1 : 0.02;
      setAt(f.x + dx * st, f.y + dy * st, 'focalkey');
    });
    s0.querySelector('.sxb-focal-reset').onclick = function () { commit(c, { x: 0, y: 0 }); };
  }
  var TINTS = [['#000000', 'Black'], ['#ffffff', 'White'], ['#14213d', 'Midnight navy'], ['#3b1f4a', 'Plum'], ['#1f3a2e', 'Forest'], ['#8c4a2f', 'Terracotta'], ['#e8b4a8', 'Blush'], ['#b08d57', 'Champagne']];

  function photoControls(c, host, bg) {
    var s = spec(bg);
    var meta = c.S.project.assets && c.S.project.assets[bg.src];
    var dims = meta && meta.width ? meta.width + ' × ' + meta.height : '';
    /* Current background card */
    var card = c.h('<div class="sx-card sxb-hero">' +
      '<button type="button" class="sxb-mini" aria-label="Edit background position"><canvas></canvas><span class="sxb-mini-hint">' + c.ic('move') + '</span></button>' +
      '<div class="sxb-hero-txt"><span class="sx-eyebrow">Current background</span><strong></strong><small></small></div>' +
      '<div class="sxb-hero-act"></div></div>');
    card.querySelector('strong').textContent = photoName(c, bg.src);
    var small = card.querySelector('small');
    function info(b) { small.textContent = [FIT_NAMES[spec(b).fit], dims].filter(Boolean).join(' · '); }
    info(bg);
    var cv = card.querySelector('canvas');
    function mini(b) { paintMini(c, cv, b, 92); }
    mini(bg);
    VIEW.sync.push(function (b) { mini(b); info(b); });
    card.querySelector('.sxb-mini').onclick = function () { enter(c); };
    var act = card.querySelector('.sxb-hero-act');
    act.appendChild(U().btn(c, 'Adjust position & zoom', 'move', 'btn btn-gold btn-sm sxb-edit-btn', function () { enter(c); }));
    act.appendChild(U().btn(c, 'Replace', 'replace', 'btn btn-ghost btn-sm', function () { openSources(c); }));
    act.appendChild(U().btn(c, 'Detach', 'detach', 'btn btn-ghost btn-sm', function () { detach(c); }));
    var rm = c.h('<button type="button" class="sx-iconbtn sxb-rm has-label" aria-label="Remove background photo" title="Remove background photo">' + c.ic('trash') + '<span>Remove</span></button>');
    rm.onclick = function () { removePhoto(c); };
    act.appendChild(rm);
    host.appendChild(card);
    host.appendChild(c.h('<p class="sx-note is-muted sxb-tip">Tip: double-click an empty part of the page to reposition the photo.</p>'));

    /* Fit */
    var sf = sec(c, 'Fit');
    var fb = secBody(sf);
    sf.setAttribute('data-le-help', 'background.photo.fit');
    fb.appendChild(c.ui.seg(FITS, s.fit, function (v) { commit(c, { fit: v, x: 0, y: 0, scale: 1 }); }, 'sx-seg-sm sx-seg-fill sxb-fits'));
    fb.querySelectorAll('.sxb-fits button').forEach(function (b, i) { if (FITS[i]) b.setAttribute('data-le-help', 'background.photo.fit.' + FITS[i][0]); });
    var fitNote = { cover: 'Fills the page; the edges that do not fit are cropped.', contain: 'Shows the whole photo; the base colour fills the rest.', fill: 'Stretches the photo to the page shape.', tile: 'Repeats the photo across the page.' }[s.fit];
    fb.appendChild(c.h('<p class="sx-note is-muted">' + c.esc(fitNote) + '</p>'));
    if (s.fit === 'tile') {
      fb.appendChild(slider(c, { label: 'Tile size', min: 3, max: 100, value: Math.round(s.tile.size * 100), reset: 25, fmt: function (v) { return v + '%'; }, onInput: function (v, key) { var t = spec(curBg(c)).tile; commit(c, { tile: { size: v / 100, gap: t.gap } }, key); } }, function (b) { return Math.round(spec(b).tile.size * 100); }));
      fb.appendChild(slider(c, { label: 'Spacing', min: 0, max: 25, value: Math.round(s.tile.gap * 100), reset: 0, fmt: function (v) { return v + '%'; }, onInput: function (v, key) { var t = spec(curBg(c)).tile; commit(c, { tile: { size: t.size, gap: v / 100 } }, key); } }, function (b) { return Math.round(spec(b).tile.gap * 100); }));
    } else {
      fb.appendChild(slider(c, { label: 'Zoom', min: s.fit === 'cover' ? 100 : 10, max: 500, value: Math.round(s.scale * 100), reset: 100, fmt: function (v) { return v + '%'; }, onInput: function (v, key) { commit(c, { scale: v / 100 }, key); } }, function (b) { return Math.round(spec(b).scale * 100); }));
    }
    host.appendChild(sf);
    if (s.fit === 'cover') focal(c, host, bg);

    /* Rotate & flip */
    var sr = sec(c, 'Rotate & flip');
    var q = c.h('<div class="sxb-quick"></div>');
    [['rotateL', 'Rotate left', function () { var b = spec(curBg(c)); commit(c, { rotation: (((b.rotation - 90) % 360) + 360) % 360 }); }],
      ['rotate', 'Rotate right', function () { var b = spec(curBg(c)); commit(c, { rotation: (b.rotation + 90) % 360 }); }],
      ['flip', 'Flip horizontal', function () { commit(c, { flipX: !spec(curBg(c)).flipX }); }],
      ['flipV', 'Flip vertical', function () { commit(c, { flipY: !spec(curBg(c)).flipY }); }]].forEach(function (x, i) {
      var b = c.h('<button type="button" class="sx-quick-btn" data-bgq="' + i + '" title="' + x[1] + '">' + c.ic(x[0]) + '<span>' + ['Left', 'Right', 'Mirror', 'Flip'][i] + '</span></button>');
      b.setAttribute('aria-label', x[1]);
      b.onclick = x[2];
      if (i === 2) VIEW.sync.push(function (bb) { b.setAttribute('aria-pressed', String(!!bb.flipX)); });
      if (i === 3) VIEW.sync.push(function (bb) { b.setAttribute('aria-pressed', String(!!bb.flipY)); });
      if (i === 2) b.setAttribute('aria-pressed', String(s.flipX));
      if (i === 3) b.setAttribute('aria-pressed', String(s.flipY));
      q.appendChild(b);
    });
    secBody(sr).appendChild(q);

    /* Look: blur, dim and tint, transparency, base colour */
    var sl = sec(c, 'Blur, dim & tint');
    sl.setAttribute('data-le-help', 'background.photo.look');
    var lb = secBody(sl);
    lb.appendChild(slider(c, { label: 'Blur', min: 0, max: 60, value: Math.round(s.blur), reset: 0, onInput: function (v, key) { commit(c, { blur: v }, key); } }, function (b) { return Math.round(spec(b).blur); }));
    var dimRow = c.h('<div class="sxb-dim"></div>');
    var dimCol = (s.dim && s.dim.color) || '#000000';
    var dimSl = slider(c, { label: 'Dim', min: 0, max: 90, value: Math.round((s.dim ? s.dim.amount : 0) * 100), reset: 0, fmt: function (v) { return v + '%'; }, onInput: function (v, key) { var d0 = spec(curBg(c)).dim; commit(c, { dim: { color: (d0 && d0.color) || dimCol, amount: v / 100 } }, key); } }, function (b) { var d0 = spec(b).dim; return Math.round((d0 ? d0.amount : 0) * 100); });
    var dimBtn = c.h('<button type="button" class="sxb-dim-col" aria-label="Dim colour" title="Dim colour"><i></i></button>');
    dimBtn.querySelector('i').style.background = dimCol;
    VIEW.sync.push(function (b) { var d0 = spec(b).dim; dimBtn.querySelector('i').style.background = (d0 && d0.color) || '#000000'; });
    dimBtn.onclick = function () {
      var d0 = spec(curBg(c)).dim;
      c.colorPop(dimBtn, { value: (d0 && d0.color) || '#000000', title: 'Dim colour', onChange: function (v, key) {
        var cur = spec(curBg(c)).dim;
        if (typeof v !== 'string') return;
        commit(c, { dim: { color: v, amount: cur && cur.amount > 0 ? cur.amount : 0.35 } }, key || 'dimcol');
      } });
    };
    dimRow.appendChild(dimSl);
    dimRow.appendChild(dimBtn);
    lb.appendChild(dimRow);
    /* Tint: a colour wash over the photo (the same dim layer, in a colour); picking one with Dim at 0 starts at 35%. */
    var tints = c.h('<div class="sxb-tints" role="group" aria-label="Tint colour"></div>');
    TINTS.forEach(function (t) {
      var b = c.h('<button type="button" class="sxb-tint" aria-pressed="false"><i></i></button>');
      b.setAttribute('aria-label', t[1] + ' tint');
      b.title = t[1];
      b.setAttribute('data-tint', t[0]);
      b.setAttribute('data-le-help', 'background.photo.tint');
      b.querySelector('i').style.background = t[0];
      b.onclick = function () { var d0 = spec(curBg(c)).dim; commit(c, { dim: { color: t[0], amount: d0 && d0.amount > 0 ? d0.amount : 0.35 } }); markTint(curBg(c)); };
      tints.appendChild(b);
    });
    function markTint(b2) { var d0 = spec(b2).dim; var col = d0 && d0.amount > 0 ? String(d0.color).toLowerCase() : ''; tints.querySelectorAll('.sxb-tint').forEach(function (x) { x.setAttribute('aria-pressed', String(x.getAttribute('data-tint') === col)); }); }
    markTint(bg);
    VIEW.sync.push(markTint);
    lb.appendChild(tints);
    lb.appendChild(slider(c, { label: 'Transparency', min: 0, max: 100, value: Math.round((1 - s.opacity) * 100), reset: 0, fmt: function (v) { return v + '%'; }, onInput: function (v, key) { commit(c, { opacity: r4(1 - v / 100) }, key); } }, function (b) { return Math.round((1 - spec(b).opacity) * 100); }));
    var baseRow = c.h('<div class="sx-row-between sxb-base"><span><b>Base colour</b><small>Shows through gaps, Fit and transparency</small></span></div>');
    var baseBtn = c.ui.swatchBtn(bg.color || '#ffffff', 'Colour', function (b) {
      c.colorPop(b, { value: curBg(c).color || '#ffffff', title: 'Base colour', onChange: function (v, key) { if (typeof v === 'string') commit(c, { color: v }, key || 'basecol'); } });
    });
    VIEW.sync.push(function (b) { c.paintSwatch(baseBtn.querySelector('i'), b.color || '#ffffff'); });
    baseRow.appendChild(baseBtn);
    lb.appendChild(baseRow);
    host.appendChild(sl);

    /* Adjust */
    var adjOn = LOOK.some(function (x) { return bg.adjust && bg.adjust[x[0]]; });
    var sa = sec(c, 'Adjust', '<button type="button" class="sx-link sxb-adj-reset"' + (adjOn ? '' : ' hidden') + '>Reset</button>');
    var ab = secBody(sa);
    var resetBtn = sa.querySelector('.sxb-adj-reset');
    resetBtn.onclick = function () {
      var b = curBg(c);
      var a = clone(b.adjust || {});
      LOOK.forEach(function (x) { delete a[x[0]]; });
      b.adjust = a;
      c.scene.setBackground(b);
    };
    VIEW.sync.push(function (b) { resetBtn.hidden = !LOOK.some(function (x) { return b.adjust && b.adjust[x[0]]; }); });
    LOOK.forEach(function (x) {
      ab.appendChild(slider(c, { label: x[1], min: x[2], max: x[3], value: num(bg.adjust && bg.adjust[x[0]], 0), reset: 0, onInput: function (v, key) {
        var a = clone(curBg(c).adjust || {});
        a[x[0]] = v;
        var b = curBg(c);
        b.adjust = a;
        c.scene.setBackground(b, { coalesce: key });
      } }, function (b) { return num(b.adjust && b.adjust[x[0]], 0); }));
    });
    /* Most-used visible; rotate, colour adjustments and filters fold away (open while they are in use). */
    var turned = s.rotation || s.flipX || s.flipY;
    fold(c, host, 'background-rotate', 'Rotate & flip', 'background.photo.rotate', turned).appendChild(sr);
    fold(c, host, 'background-adjust', 'Adjust colour', 'background.photo.adjust', adjOn).appendChild(sa);
    if (LE.presets && LE.presets.filters) filters(c, fold(c, host, 'background-filter', 'Filter', 'background.photo.filter', !!(bg.filter && bg.filter.name)), bg);
  }
  function fold(c, host, id, title, help, open) {
    var d = c.h('<details class="le-fold sxb-fold" data-le-fold="' + id + '"><summary>' + c.esc(title) + '</summary><div class="sxb-fold-body"></div></details>');
    d.setAttribute('data-le-help', help);
    if (open) d.open = true;
    host.appendChild(d);
    return d.querySelector('.sxb-fold-body');
  }

  var thumbCache = {};
  function filters(c, host, bg) {
    var sfl = sec(c, 'Filter');
    var b = secBody(sfl);
    var f = bg.filter && bg.filter.name ? bg.filter : null;
    var row = c.h('<div class="sxb-filters"></div>');
    var m = c.mem[bg.src];
    var src = null;
    if (m && m.canvas) {
      var s = spec(bg);
      var sw = m.canvas.width * s.crop.w, sh = m.canvas.height * s.crop.h;
      var k = Math.min(1, 160 / Math.max(sw, sh));
      src = document.createElement('canvas');
      src.width = Math.max(1, Math.round(sw * k));
      src.height = Math.max(1, Math.round(sh * k));
      src.getContext('2d').drawImage(m.canvas, m.canvas.width * s.crop.x, m.canvas.height * s.crop.y, sw, sh, 0, 0, src.width, src.height);
    }
    var key0 = bg.src + '|' + JSON.stringify(bg.crop || null);
    [['', 'Original']].concat(Object.keys(LE.presets.filters).map(function (n) { return [n, FILTER_NAMES[n] || n]; })).forEach(function (fl) {
      var on = (f && f.name) === fl[0] || (!f && !fl[0]);
      var t = c.h('<button type="button" class="sx-filter" aria-pressed="' + on + '" data-lazy="' + fl[0] + '"><span class="sx-filter-art"></span><small>' + c.esc(fl[1]) + '</small></button>');
      t.onclick = function () {
        var cur = curBg(c);
        var it = cur.filter && cur.filter.intensity != null ? cur.filter.intensity : 100;
        commit(c, { filter: fl[0] ? { name: fl[0], intensity: it } : null });
      };
      row.appendChild(t);
    });
    b.appendChild(row);
    if (f) b.appendChild(slider(c, { label: 'Filter strength', min: 0, max: 100, value: f.intensity == null ? 100 : f.intensity, reset: 100, fmt: function (v) { return v + '%'; }, onInput: function (v, key) { var cur = curBg(c); if (cur.filter) commit(c, { filter: { name: cur.filter.name, intensity: v } }, key); } }, function (bb) { return bb.filter && bb.filter.intensity != null ? bb.filter.intensity : 100; }));
    host.appendChild(sfl);
    function paint(n) {
      var name = n.getAttribute('data-lazy');
      var art = n.querySelector('.sx-filter-art');
      if (!src) return;
      var ck = key0 + '|' + name;
      function show(url) { art.style.backgroundImage = 'url(' + url + ')'; }
      if (thumbCache[ck]) { show(thumbCache[ck]); return; }
      if (!name) { thumbCache[ck] = src.toDataURL('image/jpeg', 0.8); show(thumbCache[ck]); return; }
      LE.applySteps(src, [{ operation: 'filter', parameters: { name: name, intensity: 100 } }]).then(function (r) {
        thumbCache[ck] = r.canvas.toDataURL('image/jpeg', 0.8);
        show(thumbCache[ck]);
      }).catch(function () {});
    }
    if (c.ui.lazy) c.ui.lazy(row, paint); else row.querySelectorAll('[data-lazy]').forEach(paint);
  }

  function sources(c, host, bg) {
    var s = sec(c, 'Your photos & stock');
    s.classList.add('sxb-yours');
    s.setAttribute('data-le-help', 'background.photo.yours');
    var b = secBody(s);
    var g = c.h('<div class="sx-grid sx-grid-4 sx-thumbs sxb-thumbs"></div>');
    var assets = c.S.project.assets || {};
    var none = c.h('<p class="sx-note is-muted">Photos you add to this design show here.</p>');
    b.appendChild(g); b.appendChild(none);
    function fillMine() {
    assets = c.S.project.assets || {};
    g.textContent = '';
    bg = c.doc().background || bg;
    Object.keys(assets).reverse().forEach(function (id) {   /* the latest first */
      var meta = assets[id];
      if (meta && /^background-/.test(meta.name || '')) return;
      var t = c.h('<button type="button" class="sx-thumb" aria-pressed="' + (isPhoto(bg) && bg.src === id) + '"><img alt=""></button>');
      t.setAttribute('aria-label', 'Use ' + photoName(c, id) + ' as the background');
      c.thumbUrl(id).then(function (u) { if (u) t.querySelector('img').src = u; });
      t.onclick = function () { setPhoto(c, id); c.renderPanel(true); };
      g.appendChild(t);
    });
    g.style.display = g.children.length ? '' : 'none'; none.style.display = g.children.length ? 'none' : '';
    }
    fillMine();
    var seen = Object.keys(assets).length;
    /* (let go once the panel is closed: s is marked when it is on the page, and a node never shown goes after 5 s) */
    var born = Date.now();
    setTimeout(function () { if (s.isConnected) s._was = true; }, 0);
    window.addEventListener('le-photos', function on() {
      if (!s.isConnected) { if (s._was || Date.now() - born > 5000) window.removeEventListener('le-photos', on); return; }
      s._was = true;
      setTimeout(function () { var k = c.S.project ? Object.keys(c.S.project.assets || {}).length : seen; if (s.isConnected && k !== seen) { seen = k; fillMine(); } }, 60);
    });
    var row = c.h('<div class="sxb-row2"></div>');
    var up = U().btn(c, 'Upload', 'uploads', 'btn btn-ghost btn-sm', function () { pickDevice(c); });
    up.setAttribute('data-le-help', 'background.photo.upload');
    var st = U().btn(c, 'Search stock photos', 'search', 'btn btn-ghost btn-sm sxb-stock', function () { openStock(c); });
    st.setAttribute('data-le-help', 'background.photo.stock');
    row.appendChild(up);
    row.appendChild(st);
    b.appendChild(row);
    var one = c.one();
    if (isPhoto(bg) && one && one.type === 'image' && one.src) b.appendChild(U().btn(c, 'Use selected photo as background', 'background', 'btn btn-ghost btn-sm sx-block', function () { fromLayer(c, one.id); }));
    host.appendChild(s);
  }

  /* Paper textures (moved here from the colour module's Photos tab). */
  var texUrls = {};
  function texThumb(t, fg, bg) {
    var key = t.id + fg + bg;
    if (texUrls[key]) return texUrls[key];
    var cv = document.createElement('canvas');
    cv.width = 160; cv.height = 120;
    var x = cv.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, 160, 120);
    try {
      window.LEStudioColor.paintTexture(t, x, 160, 120, fg, bg, 1);
    } catch (e) { /* a broken texture keeps its base colour */ }
    texUrls[key] = cv.toDataURL('image/png');
    return texUrls[key];
  }
  function textures(c, host, bg) {
    var COLOR = window.LEStudioColor;
    if (!COLOR || !COLOR.textures || !COLOR.specToBg) return;
    var list = COLOR.textures();
    if (!list.length) return;
    var hex = COLOR.hex || function (v) { return v; };
    var cur = bg.spec && bg.spec.kind === 'texture' ? clone(bg.spec) : { kind: 'texture', id: '', fg: '#3b2f63', bg: '#f6efe1', scale: 1 };
    var s0 = sec(c, 'Paper & textures');
    s0.setAttribute('data-le-help', 'background.textures');
    var b0 = secBody(s0);
    var cols = c.h('<div class="sx-row"></div>');
    var fgB = c.ui.swatchBtn(cur.fg, 'Ink', function (b) { c.colorPop(b, { value: cur.fg, title: 'Texture ink', onChange: function (v) { if (typeof v !== 'string') return; cur.fg = v; fgB.querySelector('i').style.background = v; again(); } }); });
    var bgB = c.ui.swatchBtn(cur.bg, 'Paper', function (b) { c.colorPop(b, { value: cur.bg, title: 'Texture base', onChange: function (v) { if (typeof v !== 'string') return; cur.bg = v; bgB.querySelector('i').style.background = v; again(); } }); });
    cols.appendChild(fgB); cols.appendChild(bgB);
    b0.appendChild(cols);
    var tg = c.h('<div class="sx-pat-grid"></div>');
    var tok = 0;
    function apply2() {
      var my = ++tok;
      COLOR.specToBg(c, clone(cur), c.doc()).then(function (nb) { if (my === tok) COLOR.bgCommit(c, nb); }).catch(function (err) { c.toast((err && err.message) || 'Could not set that texture.'); });
    }
    function again() {
      tg.querySelectorAll('.sx-pat').forEach(function (t) { var tx = list.filter(function (q) { return q.id === t.getAttribute('data-id'); })[0]; if (tx) t.querySelector('i').style.backgroundImage = 'url("' + texThumb(tx, hex(cur.fg), hex(cur.bg)) + '")'; });
      if (!cur.id) return;
      clearTimeout(again._t);
      again._t = setTimeout(apply2, 350);
    }
    list.forEach(function (t) {
      var b = c.h('<button type="button" class="sx-pat" data-id="' + c.esc(t.id) + '" aria-label="' + c.esc(t.name + ' texture') + '" aria-pressed="' + (t.id === cur.id) + '"><i></i><span>' + c.esc(t.name) + '</span></button>');
      b.onclick = function () { cur.id = t.id; tg.querySelectorAll('.sx-pat').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); apply2(); };
      tg.appendChild(b);
    });
    b0.appendChild(tg);
    again();
    host.appendChild(s0);
  }

  /* ---------- Hooks ---------- */
  CMDS.bgEdit = function (c) { enter(c); };
  CMDS.bgDetach = function (c) { detach(c); };
  CMDS.bgPanel = function (c) { c.openPanel('background', { tab: 'photos' }); };
  hook('init', function (c) {
    Object.keys(ICONS).forEach(function (k) { if (c.I && !c.I[k]) c.I[k] = ICONS[k]; });
    bindEntry(c);
  });
  /* Added to the page toolbar (toolbar-add), so Resize, the background colour and Remove background stay beside it. */
  hook('toolbar-add', function (c, kind) {
    if (kind !== 'page' || !c.S.project || !isPhoto(c.doc().background)) return '';
    return '<button type="button" class="sx-tb has-text sxb-tb" data-cmd="bgEdit" aria-label="Edit background photo" title="Edit background, or double-click the page"' + (ED ? ' aria-pressed="true"' : '') + '>' + c.ic('move') + '<span>Edit background</span></button>';
  });
  hook('page', function () { if (ED) teardown(); });
  hook('select', function (c, ids) { if (ED && ids && ids.length) finish(true); });

  window.LEStudioBackground = {
    enter: function (c) { return enter(c || window.LEStudio); },
    done: function () { finish(true); },
    cancel: function () { finish(false); },
    editing: editing,
    session: function () { return ED ? { start: clone(ED.start), current: clone(ED.cur), undo: ED.undo.length, redo: ED.redo.length } : null; },
    fromLayer: function (c, id) { return fromLayer(c || window.LEStudio, id); },
    detach: function (c) { return detach(c || window.LEStudio); },
    setPhoto: function (c, id, opts) { return setPhoto(c || window.LEStudio, id, opts); },
    update: function (c, patch, key) { commit(c || window.LEStudio, patch || {}, key); },
    useStock: function (c, im) { return useStock(c || window.LEStudio, im, null); },
    library: stockLib,
    tabs: function () { return TABS.map(function (t) { return t[0]; }); },
    isPhoto: isPhoto, isMotif: isMotif
  };
})();

/* Collage builder, style catalogue, photo slots on the canvas, attribution, and the stock / replace sheets.
   Collage state lives in the page document as doc.collage (see LE.collage in le-collage.js):
   { v, layout, cells, order, spacing, margin, radius, border, aspect } for a builder grid,
   or { v, template, order } for a catalogue style. Every cell is its own image layer with slot {id,label,photo}. */
(function () {
  'use strict';
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var H = P._hooks = P._hooks || {};
  var CMDS = P._cmds = P._cmds || {};
  function hook(name, fn) { (H[name] = H[name] || []).push(fn); }

  var CLASSIC = {
    'grid-2': 1, 'grid-3': 1, 'grid-4': 1, masonry: 1, mosaic: 1, 'polaroid-wall': 1, 'polaroid-scatter': 1,
    'film-strip': 1, lookbook: 1, moodboard: 1, yearbook: 1, 'family-cluster': 1, honeycomb: 1, 'diamond-grid': 1,
    timeline: 1, 'map-travel': 1, postcard: 1, 'instant-camera': 1, 'torn-paper': 1, 'comic-pop': 1, 'heart-shape': 1,
    'circle-crop': 1, 'star-mask': 1, 'overlapping-cascade': 1, 'bento-grid': 1, 'magazine-cover': 1, 'typography-poster': 1,
    'editorial-spread': 1, 'circular-mosaic': 1
  };
  var FILLS = [
    'linear-gradient(150deg,#d9c3a8,#8d6b4f)',
    'linear-gradient(160deg,#b7c6d6,#5d7590)',
    'linear-gradient(145deg,#e0b7ae,#8f5d5a)',
    'linear-gradient(155deg,#c9d2b4,#6d7b55)',
    'linear-gradient(150deg,#e6d3b0,#a68455)'
  ];
  var SWATCHES = ['#FFFFFF', '#F6F1E8', '#EFE4D6', '#F8E6EA', '#E6EEF0', '#DCE6D5', '#17131F', '#2A1F0A', '#E2B15A', '#7457F0'];
  var SVG = {
    shuffle: '<path d="M3.5 7h3.2c2.3 0 3.6 1.2 4.8 3.4l1 1.8c1.2 2.2 2.5 3.3 4.8 3.3h3.2M17.5 13.5l3 3-3 3M3.5 17h3.2c1.6 0 2.7-.6 3.6-1.7M14.6 8.7c.9-1.1 2-1.7 3.6-1.7h2.3M17.5 4l3 3-3 3"/>',
    next: '<rect x="3.5" y="4.5" width="7" height="15" rx="1.5"/><rect x="13.5" y="4.5" width="7" height="6.5" rx="1.5"/><rect x="13.5" y="13" width="7" height="6.5" rx="1.5"/>',
    cells: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><path d="M17 14v6M14 17h6"/>',
    hand: '<path d="M8 13V6.5a1.5 1.5 0 013 0V12M11 11V5a1.5 1.5 0 013 0v6M14 11V6.5a1.5 1.5 0 013 0V14c0 4-2.5 6.5-6 6.5-2.6 0-4-1.3-5.4-3.4L4 14.5a1.5 1.5 0 012.4-1.8L8 15"/>',
    credit: '<circle cx="12" cy="12" r="8.5"/><path d="M14.6 9.6a3.5 3.5 0 100 4.8"/>',
    zoomIn: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5M11 8v6M8 11h6"/>',
    zoomOut: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5M8 11h6"/>',
    offline: '<path d="M3 3l18 18M8.5 16.5a5 5 0 017 0M5 13a10 10 0 015-2.7M19 13a10 10 0 00-3.2-2.2M2 9.5a15 15 0 015.2-3M22 9.5A15 15 0 0011 5"/><circle cx="12" cy="20" r=".8"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'
  };
  function svg(name) {
    return '<svg class="sx-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + SVG[name] + '</svg>';
  }

  var studio = null;
  var indexCache = null;
  var styleCache = {};
  var photoCache = null;
  var catState = { design: { chip: 'classic', q: '' }, apps: { q: '', count: 'any', orient: 'any', style: '' } };
  var build = { view: 'build', pick: [], empty: 4, aspect: '1:1', picked: false };
  var repTab = 'uploads';
  var hoverId = null;
  var chipEl = null;
  var attrEl = null;
  var bound = false;
  var sliding = false;

  /* ---------- Small helpers ---------- */
  function rootPath() {
    var r = document.documentElement.getAttribute('data-root') || '';
    if (r && r.charAt(r.length - 1) !== '/') r += '/';
    return r;
  }
  function G() { return window.LE && LE.collage; }
  function stockApi() { return window.LE && LE.stock; }
  function nice(id) { return String(id || '').replace(/[-_]+/g, ' ').replace(/\b\w/g, function (ch) { return ch.toUpperCase(); }); }
  function isClassic(t) {
    if (!t) return false;
    if (t.group === 'classic') return true;
    if (t.group === 'style') return false;
    return !!CLASSIC[t.style];
  }
  /* Photos the person added: never a cut-out mask or another working image (c.isUserPhoto, shared by every picker;
     the name test is the fallback when the studio is older than the helper). */
  var MANY_PHOTOS = 10;
  function isMaskName(a) { return /^background-/.test((a && a.name) || ''); }
  /* An entry from the device-wide photo list: never a mask by name, nor one this design uses as a mask. */
  function pickable(c, a) {
    if (!a || isMaskName(a)) return false;
    var mine = c.S.project && c.S.project.assets && c.S.project.assets[a.id];
    return !(mine && typeof c.isUserPhoto === 'function' && !c.isUserPhoto(a.id));
  }
  function uploadIds(c) {
    var assets = c.S.project && c.S.project.assets;
    if (!assets) return [];
    return Object.keys(assets).filter(function (id) {
      if (!/^[a-f0-9]{64}$/.test(id)) return false;
      return typeof c.isUserPhoto === 'function' ? c.isUserPhoto(id) : !isMaskName(assets[id]);
    });
  }
  function shuffled(list, avoidSame) {
    var out = list.slice();
    for (var tries = 0; tries < 6; tries++) {
      for (var i = out.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = out[i]; out[i] = out[j]; out[j] = t; }
      if (!avoidSame || out.length < 2 || out.some(function (v, k) { return v !== list[k]; })) break;
    }
    return out;
  }
  function k1080(c) { var d = c.doc(); return Math.min(d.width, d.height) / 1080; }
  function inApp(c) { return c.S.panel === 'apps' && c.S.panelOpts && c.S.panelOpts.app === 'collage'; }

  /* ---------- Catalogue data ---------- */
  function loadIndex() {
    var C = G();
    if (!C || typeof C.index !== 'function') return Promise.resolve(null);
    if (indexCache) return Promise.resolve(indexCache);
    return C.index().then(function (idx) { indexCache = idx || null; return indexCache; }).catch(function () { return null; });
  }
  function loadStyle(id) {
    var C = G();
    if (!C || !id) return Promise.resolve(null);
    if (styleCache[id]) return Promise.resolve(styleCache[id]);
    return C.loadStyle(id).then(function (pack) { styleCache[id] = pack; return pack; }).catch(function () { return null; });
  }
  function loadPhotos() {
    if (photoCache) return Promise.resolve(photoCache);
    var C = G();
    if (!C) { photoCache = []; return Promise.resolve(photoCache); }
    return C.photos().then(function (data) {
      photoCache = ((data && data.photos) || []).filter(function (p) { return p && p.file; });
      return photoCache;
    }).catch(function () { photoCache = []; return photoCache; });
  }
  function resolveFull(t) {
    if (t && t.slots && t.slots.length) return Promise.resolve(t);
    return loadStyle(t.style).then(function (pack) {
      var list = (pack && pack.templates) || [];
      var found = list.filter(function (x) { return x.id === t.id; })[0];
      if (!found) throw new Error('That collage is not on this device yet.');
      return found;
    });
  }
  function sourceFromPhoto(photo) {
    var who = photo.photographer || '';
    var license = photo.license || '';
    return {
      provider: 'pool',
      photographer: who,
      pageUrl: photo.url || '',
      license: license,
      attribution: photo.attribution || (who ? 'Photo by ' + who + (license ? ' (' + license + ')' : '') : (license || 'Collage sample photo'))
    };
  }
  function photoFileUrl(file) {
    var name = String(file || '').split('/').pop().replace(/[^a-zA-Z0-9._-]/g, '');
    return name ? rootPath() + 'assets/photos/collage/' + name : '';
  }
  var poolIds = {};
  function ingestPool(c, photo) {
    var url = photoFileUrl(photo.file);
    if (!url) return Promise.resolve('');
    if (poolIds[photo.id] && c.mem[poolIds[photo.id]]) return Promise.resolve(poolIds[photo.id]);
    return fetch(url).then(function (r) { return r.ok ? r.blob() : null; }).then(function (blob) {
      if (!blob) return '';
      var file = new File([blob], photo.id + '.jpg', { type: blob.type || 'image/jpeg' });
      file.source = sourceFromPhoto(photo);
      return c.ingest(file).then(function (meta) { if (meta) poolIds[photo.id] = meta.id; return meta ? meta.id : ''; });
    }).catch(function () { return ''; });
  }
  /* Loads stored uploads into memory so they can fill cells. */
  function ensureUploads(c, ids) {
    return Promise.all(ids.map(function (id) {
      if (c.mem[id] && c.mem[id].canvas) return id;
      return LE.project.assetRecord(id).then(function (rec) {
        if (!rec || !rec.blob) return '';
        var file = new File([rec.blob], rec.name || 'photo', { type: rec.type || 'image/jpeg' });
        if (rec.source) file.source = rec.source;
        return c.ingest(file).then(function (meta) { return meta ? meta.id : ''; });
      }).catch(function () { return ''; });
    })).then(function (list) { return list.filter(Boolean); });
  }
  function samplePhotos(c, n) {
    return loadPhotos().then(function (all) {
      if (!all.length) return [];
      var pick = shuffled(all).slice(0, n);
      var out = [];
      var chain = Promise.resolve();
      pick.forEach(function (p) { chain = chain.then(function () { return ingestPool(c, p).then(function (id) { if (id) out.push(id); }); }); });
      return chain.then(function () { return out; });
    });
  }

  /* ---------- Page targeting ---------- */
  /* A collage goes on the current page when it is empty; otherwise on a new page right after it. */
  function targetPage(c, w, h, name) {
    if (!c.S.project) { c.newDesign(w, h, name || 'Collage'); return 'new'; }
    if (c.scene.layers().length) { c.addPage(false); c.toast('Collage added on a new page'); }
    return 'page';
  }

  /* ---------- Builder: document model ---------- */
  /* doc.collage for a builder collage: { v, style, layout, cells, order, spacing, margin, radius, border, shadow, aspect, decor }.
     style + layout (the style's variant) + the photo count decide the frames (LE.collage.place); cells keep what was
     placed so hand edits can be noticed. decor lists the layers the style drew (cards, film, tape, titles): a style
     switch replaces only those, so the person's own text and stickers stay. */
  function meta(c) { return c.scene && c.scene.collage ? c.scene.collage() : null; }
  function isGrid(m) { return !!(m && m.cells && m.cells.length && m.order && m.order.length && !m.template); }
  function slotMap(c) {
    var map = {};
    c.scene.layers().forEach(function (l) { if (l.type === 'image' && l.slot && l.slot.id && !map[l.slot.id]) map[l.slot.id] = l; });
    return map;
  }
  function slotList(c) {
    return c.scene.layers().filter(function (l) { return l.type === 'image' && l.slot; });
  }
  function freshSlotId(c, taken) {
    var used = Object.assign({}, slotMap(c), taken || {});
    for (var i = 1; i < 999; i++) if (!used['cell' + i]) return 'cell' + i;
    return 'cell' + Date.now().toString(36);
  }
  function pageAr(c) { var d = c.doc(); return d.width / d.height; }
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function withDefaults(m, c) {
    var d = c.doc();
    if (!m.style) m.style = 'grid';
    var L = G().lookFor(m.style, d.width, d.height);
    if (m.spacing == null) m.spacing = L.spacing;
    if (m.margin == null) m.margin = L.margin;
    if (m.radius == null) m.radius = L.radius;
    if (!m.border) m.border = clone(L.border);
    if (m.shadow == null) m.shadow = L.shadow;
    if (!m.decor) m.decor = [];
    return m;
  }
  /* A style that takes n photos: the one asked for, or Classic. */
  function fitStyle(id, n) {
    var st = G().styleOf(id);
    return n >= st.min && n <= st.max ? st.id : 'grid';
  }
  function aspectsOf(c, m) {
    var map = slotMap(c);
    return m.order.map(function (sid) {
      var l = map[sid], cv = l && l.src && c.mem[l.src] && c.mem[l.src].canvas;
      return cv && cv.width && cv.height ? cv.width / cv.height : 4 / 3;
    });
  }
  function paperOf(d) { return d && d.background && d.background.type === 'color' && d.background.color ? d.background.color : ''; }
  function bgSpec(bg) {
    if (!bg) return null;
    if (typeof bg === 'string') return { type: 'color', color: bg };
    return clone(bg);
  }
  function sameBg(bg, look) {
    if (!look) return false;
    if (typeof look === 'string') return !!(bg && bg.type === 'color' && String(bg.color || '').toUpperCase() === look.toUpperCase());
    return JSON.stringify(bg) === JSON.stringify(look);
  }
  /* Cells that no longer match the frames the style placed (moved, resized, rotated or deleted by hand). */
  function drift(c, m) {
    if (!isGrid(m)) return 0;
    var d = c.doc();
    var F = G().frames(withDefaults(clone(m), c), d.width, d.height);
    var map = slotMap(c);
    var bad = 0;
    m.order.forEach(function (sid, i) {
      var l = map[sid], r = F[i];
      if (!l || !r) { bad++; return; }
      if (Math.abs(l.x - r.x) > 1.5 || Math.abs(l.y - r.y) > 1.5 || Math.abs(l.w - r.w) > 1.5 || Math.abs(l.h - r.h) > 1.5 || Math.abs((l.rotation || 0) - (r.rotation || 0)) > 0.5) bad++;
    });
    if (m.order.length !== m.cells.length) bad++;
    return bad;
  }
  function differs(l, p) {
    return Object.keys(p).some(function (k) {
      var a = l[k], b = p[k];
      if (k === 'maskPath') return (a || '') !== (b || '');
      if (typeof b === 'number') return Math.abs((a || 0) - b) > 0.005;
      return JSON.stringify(a == null ? null : a) !== JSON.stringify(b == null ? null : b);
    });
  }
  /* The style's own layers: updated in place when the set is the same kind (a slider drag), else replaced.
     A title the person retyped keeps its words. */
  function syncDecor(c, m, list, opt) {
    var old = (m.decor || []).map(function (id) { return c.L(id); }).filter(Boolean);
    var same = old.length === list.length && old.every(function (l, i) { var s = list[i].spec; return l.type === s.type && (l.type !== 'shape' || l.shape === s.shape); });
    if (same) {
      list.forEach(function (it, i) {
        var s = it.spec, l = old[i];
        var p = { x: s.x, y: s.y, w: s.w, h: s.h, rotation: s.rotation || 0 };
        if (s.type === 'text') { p.size = s.size; if (s.letterSpacing != null) p.letterSpacing = s.letterSpacing; }
        else { p.radius = s.radius || 0; p.fill = s.fill || null; p.stroke = s.stroke || null; p.shadow = s.shadow || null; }
        if (differs(l, p)) c.scene.update(l.id, p, opt);
      });
      return old.map(function (l) { return l.id; });
    }
    var words = {};
    old.forEach(function (l) { if (l.type === 'text') words[l.name] = l.text; });
    if (old.length) c.scene.remove(old.map(function (l) { return l.id; }));
    return list.map(function (it) {
      var s = clone(it.spec);
      delete s.role;
      if (s.type === 'text' && words[s.name] != null) s.text = words[s.name];
      return c.scene.add(s);
    });
  }
  /* Paint order: back decor, then each photo above its own card, then front decor. The stack sits where the
     collage already sat among the person's other layers. */
  function ensureOrder(c, m, P) {
    var ids = c.scene.layers().map(function (l) { return l.id; });
    var map = slotMap(c);
    var stack = [];
    P.decor.forEach(function (it, i) { if (it.at === 'back') stack.push(m.decor[i]); });
    m.order.forEach(function (sid, i) {
      P.decor.forEach(function (it, j) { if (it.at === 'card' && it.i === i) stack.push(m.decor[j]); });
      if (map[sid]) stack.push(map[sid].id);
    });
    P.decor.forEach(function (it, i) { if (it.at === 'front') stack.push(m.decor[i]); });
    stack = stack.filter(function (id) { return id && ids.indexOf(id) >= 0; });
    var inStack = {};
    stack.forEach(function (id) { inStack[id] = 1; });
    var first = -1;
    for (var i = 0; i < ids.length; i++) if (inStack[ids[i]]) { first = i; break; }
    var others = ids.filter(function (id) { return !inStack[id]; });
    var before = first < 0 ? others.length : ids.slice(0, first).filter(function (id) { return !inStack[id]; }).length;
    var target = others.slice(0, before).concat(stack, others.slice(before));
    if (target.join() === ids.join()) return;
    target.forEach(function (id, idx) {
      var now = c.scene.layers().map(function (l) { return l.id; });
      if (now[idx] !== id) c.scene.order(id, idx);
    });
  }
  /* Puts every photo where its style says. key → coalesced live preview (slider drag); no key → caller batches. */
  function relayout(c, m, key) {
    var d = c.doc();
    withDefaults(m, c);
    var P = G().place(m, d.width, d.height, { aspects: aspectsOf(c, m), paper: paperOf(d) });
    var opt = key ? { coalesce: key } : null;
    var map = slotMap(c);
    m.style = P.style;
    m.layout = P.layout;
    m.cells = P.cells;
    m.order.forEach(function (sid, i) {
      var l = map[sid], p = P.photos[i];
      if (!l || !p) return;
      var patch = { x: p.x, y: p.y, w: p.w, h: p.h, rotation: p.rotation, radius: p.radius, border: p.border, shadow: p.shadow, mask: p.mask, maskPath: p.maskPath || '' };
      var cv = l.src && c.mem[l.src] && c.mem[l.src].canvas;
      if (cv && (Math.abs(l.w - p.w) > 0.01 || Math.abs(l.h - p.h) > 0.01)) patch.crop = LE.Scene.refitCrop(l.crop, cv.width, cv.height, p.w, p.h);
      if (differs(l, patch)) c.scene.update(l.id, patch, opt);
    });
    m.decor = syncDecor(c, m, P.decor, opt);
    if (!key) ensureOrder(c, m, P);
    c.scene.setCollage(m, opt);
    return P;
  }
  function commit(c, fn) {
    var keep = c.scene.selection();
    c.batch(fn);
    if (keep.length) c.scene.select(keep.filter(function (id) { return c.L(id); }));
    else c.scene.select([]);
    c.markDirty();
    refreshSoon(c);
  }
  function cellLayer(c, id, src, r, i, sid) {
    var mem = src && c.mem[src];
    return {
      type: 'image', name: 'Photo ' + (i + 1), src: src || '',
      x: r.x, y: r.y, w: r.w, h: r.h,
      crop: mem && mem.canvas ? G().coverCrop(mem.canvas.width, mem.canvas.height, r.w, r.h) : { x: 0, y: 0, w: 1, h: 1 },
      slot: { id: sid, label: 'Photo ' + (i + 1), photo: '' }
    };
  }
  /* Creates a builder collage from asset ids ('' = empty cell). One undo step on the target page. */
  function createGrid(c, ids, opts) {
    opts = opts || {};
    var A = G().ASPECTS.filter(function (a) { return a.id === (opts.aspect || build.aspect); })[0] || G().ASPECTS[0];
    targetPage(c, A.w, A.h, 'Collage');
    var n = Math.max(1, Math.min(G().MAX_CELLS, ids.length));
    var style = fitStyle(opts.style || 'grid', n);
    var L = G().lookFor(style, A.w, A.h);
    var m = { v: 1, style: style, layout: opts.layout || '', cells: [], order: [], aspect: A.id,
      spacing: L.spacing, margin: L.margin, radius: L.radius, border: clone(L.border), shadow: L.shadow, decor: [] };
    c.batch(function () {
      var d = c.doc();
      if (d.width !== A.w || d.height !== A.h) c.scene.resizePage(A.w, A.h);
      if (opts.bg) c.scene.setBackground({ type: 'color', color: opts.bg });
      else if (style !== 'grid') c.scene.setBackground(bgSpec(L.bg));
      var taken = {};
      for (var i = 0; i < n; i++) {
        var sid = freshSlotId(c, taken);
        taken[sid] = 1;
        m.order.push(sid);
        c.scene.add(cellLayer(c, null, ids[i], { x: 0, y: 0, w: 100, h: 100 }, i, sid));
      }
      relayout(c, m);
    });
    c.fit();
    c.markDirty();
    c.scene.select([]);
    return m;
  }
  function setLayout(c, m, lay) {
    m.layout = lay.id;
    commit(c, function () { relayout(c, m); });
  }
  /* The photo count changed: keep the style when it still fits, else Classic (said once). */
  function restyleFor(c, m, n) {
    var want = fitStyle(m.style, n);
    if (want !== m.style) {
      var name = G().styleOf(m.style).name;
      c.toast(name + ' takes ' + G().styleOf(m.style).min + '–' + G().styleOf(m.style).max + ' photos · switched to Classic');
      adoptLook(c, m, want);
    }
    m.layout = '';
  }
  function adoptLook(c, m, style) {
    var d = c.doc();
    var oldL = G().lookFor(m.style || 'grid', d.width, d.height), newL = G().lookFor(style, d.width, d.height);
    ['spacing', 'margin', 'radius', 'shadow'].forEach(function (k) { if (m[k] == null || Math.abs(Number(m[k]) - Number(oldL[k])) < 0.6) m[k] = newL[k]; });
    var ob = m.border || { width: 0 }, lb = oldL.border;
    if (Math.abs((ob.width || 0) - (lb.width || 0)) < 0.6 && (!(ob.width > 0) || String(ob.color).toUpperCase() === String(lb.color).toUpperCase())) m.border = clone(newL.border);
    var bgAuto = sameBg(d.background, oldL.bg) || !d.background;
    m.style = style;
    return bgAuto ? bgSpec(newL.bg) : null;
  }
  function setCount(c, m, n) {
    n = Math.max(1, Math.min(G().MAX_CELLS, n));
    var map = slotMap(c);
    var order = m.order.filter(function (sid) { return map[sid]; });
    if (n === order.length) return;
    commit(c, function () {
      if (n > order.length) {
        var taken = {};
        for (var i = order.length; i < n; i++) {
          var sid = freshSlotId(c, taken);
          taken[sid] = 1;
          order.push(sid);
          c.scene.add(cellLayer(c, null, '', { x: 0, y: 0, w: 100, h: 100 }, i, sid));
        }
      } else {
        while (order.length > n) {
          var drop = -1;
          for (var j = order.length - 1; j >= 0; j--) if (!map[order[j]].src) { drop = j; break; }
          if (drop < 0) drop = order.length - 1;
          c.scene.remove([map[order[drop]].id]);
          order.splice(drop, 1);
        }
      }
      m.order = order;
      var bg = null;
      if (fitStyle(m.style, n) !== m.style) { c.toast(G().styleOf(m.style).name + ' takes ' + G().styleOf(m.style).min + '–' + G().styleOf(m.style).max + ' photos · switched to Classic'); bg = adoptLook(c, m, 'grid'); }
      m.layout = '';
      relayout(c, m);
      if (bg) c.scene.setBackground(bg);
    });
  }
  /* Removes one photo (and its cell); the layout re-flows. One undo step. */
  function removePhoto(c, sid) {
    var m = meta(c);
    if (!isGrid(m)) return;
    m = withDefaults(m, c);
    var map = slotMap(c);
    var order = m.order.filter(function (s) { return map[s]; });
    if (!map[sid] || order.length <= 1) { c.toast('A collage needs at least one cell.'); return; }
    commit(c, function () {
      c.scene.remove([map[sid].id]);
      m.order = order.filter(function (s) { return s !== sid; });
      var bg = null;
      if (fitStyle(m.style, m.order.length) !== m.style) { c.toast(G().styleOf(m.style).name + ' takes ' + G().styleOf(m.style).min + '–' + G().styleOf(m.style).max + ' photos · switched to Classic'); bg = adoptLook(c, m, 'grid'); }
      m.layout = '';
      relayout(c, m);
      if (bg) c.scene.setBackground(bg);
    });
  }
  /* Switching style: same photos in the same order (each keeps its crop centre, zoom, filters and edits), the
     person's own layers untouched, the style's look only where the person had not tuned it. One undo step. */
  function switchStyle(c, id) {
    var m = meta(c);
    if (!isGrid(m)) return false;
    m = withDefaults(m, c);
    var st = G().styleOf(id);
    var n = m.order.length;
    if (st.id !== id) return false;
    if (n < st.min || n > st.max) { c.toast(st.name + ' takes ' + st.min + '–' + st.max + ' photos.'); return false; }
    if (m.style === st.id) return true;
    crossfade(c);
    commit(c, function () {
      var bg = adoptLook(c, m, st.id);
      m.layout = '';
      relayout(c, m);
      if (bg) c.scene.setBackground(bg);
    });
    return true;
  }
  function crossfade(c) {
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var cv = c.E && c.E.sceneEl && c.E.sceneEl.querySelector('canvas.le-view');
    if (reduce || !cv || !cv.width || !cv.parentNode) return;
    try {
      var copy = document.createElement('canvas');
      copy.width = cv.width;
      copy.height = cv.height;
      copy.getContext('2d').drawImage(cv, 0, 0);
      copy.className = 'sx-cl-fade';
      copy.setAttribute('aria-hidden', 'true');
      copy.style.left = cv.offsetLeft + 'px';
      copy.style.top = cv.offsetTop + 'px';
      copy.style.width = cv.offsetWidth + 'px';
      copy.style.height = cv.offsetHeight + 'px';
      cv.parentNode.insertBefore(copy, cv.nextSibling);
      requestAnimationFrame(function () { requestAnimationFrame(function () { copy.classList.add('is-out'); }); });
      setTimeout(function () { if (copy.parentNode) copy.parentNode.removeChild(copy); }, 520);
    } catch (e) { /* a tainted or lost canvas: switch without the fade */ }
  }
  var PHOTO_KEYS = ['src', 'adjust', 'filter', 'removeBg'];
  function shufflePhotos(c, ids) {
    var layers = ids.map(function (id) { return c.L(id); }).filter(Boolean);
    if (layers.length < 2) { c.toast('Add another photo to shuffle.'); return; }
    var photos = layers.map(function (l) { var o = {}; PHOTO_KEYS.forEach(function (k) { o[k] = l[k] == null ? null : l[k]; }); return o; });
    var order = shuffled(photos.map(function (p, i) { return i; }), true);
    commit(c, function () {
      layers.forEach(function (l, i) {
        var ph = photos[order[i]];
        var p = Object.assign({}, ph);
        p.src = ph.src || '';
        var mem = p.src && c.mem[p.src] && c.mem[p.src].canvas;
        p.crop = mem ? G().coverCrop(mem.width, mem.height, l.w, l.h) : { x: 0, y: 0, w: 1, h: 1 };
        c.scene.update(l.id, p);
      });
    });
  }
  function orderedIds(c, m) {
    var map = slotMap(c);
    if (m && m.order) return m.order.map(function (sid) { return map[sid] && map[sid].id; }).filter(Boolean);
    return slotList(c).map(function (l) { return l.id; });
  }
  function reapply(c, m) {
    var map = slotMap(c);
    var order = m.order.filter(function (sid) { return map[sid]; });
    Object.keys(map).forEach(function (sid) { if (order.indexOf(sid) < 0) order.push(sid); });
    if (!order.length) { c.scene.setCollage(null); refreshSoon(c); return; }
    var changed = order.length !== m.order.length;
    m.order = order;
    commit(c, function () {
      var bg = null;
      if (changed) { if (fitStyle(m.style, order.length) !== m.style) bg = adoptLook(c, m, 'grid'); m.layout = ''; }
      relayout(c, m);
      if (bg) c.scene.setBackground(bg);
    });
  }
  /* Turns the slot layers already on the page (from a catalogue template, or made by hand) into a builder collage
     in the given style. The template's own decor goes when the page knows which layers it was. */
  function adoptAsGrid(c, style) {
    var slots = slotList(c);
    if (!slots.length) return;
    var old = meta(c);
    if (old && old.order && old.order.length) {
      var pos = {};
      old.order.forEach(function (sid, i) { pos[sid] = i; });
      slots.sort(function (a, b) { return (pos[a.slot.id] == null ? 99 : pos[a.slot.id]) - (pos[b.slot.id] == null ? 99 : pos[b.slot.id]); });
    }
    var n = Math.min(G().MAX_CELLS, slots.length);
    var d = c.doc();
    var st = fitStyle(style || 'grid', n);
    var L = G().lookFor(st, d.width, d.height);
    var m = { v: 1, style: st, layout: '', cells: [], order: [], aspect: G().aspectFor(d.width, d.height),
      spacing: L.spacing, margin: L.margin, radius: L.radius, border: clone(L.border), shadow: L.shadow, decor: [] };
    crossfade(c);
    commit(c, function () {
      var drop = ((old && old.decor) || []).filter(function (id) { return c.L(id); });
      if (drop.length) c.scene.remove(drop);
      var taken = {};
      slots.slice(0, n).forEach(function (l, i) {
        var sid = l.slot.id || freshSlotId(c, taken);
        if (m.order.indexOf(sid) >= 0) { sid = freshSlotId(c, taken); c.scene.update(l.id, { slot: { id: sid, label: l.slot.label || 'Photo ' + (i + 1), photo: l.slot.photo || '' } }); }
        taken[sid] = 1;
        m.order.push(sid);
        c.scene.update(l.id, { mask: 'none', maskPath: '', shadow: null });
      });
      relayout(c, m);
      if (st !== 'grid') c.scene.setBackground(bgSpec(L.bg));
    });
  }
  /* Fills empty cells first, then grows the collage (the style re-flows for the new count). */
  function addToCells(c, ids) {
    var m = meta(c);
    if (!ids.length) return;
    if (!isGrid(m)) { createGrid(c, ids); refreshSoon(c); return; }
    m = withDefaults(m, c);
    var map = slotMap(c);
    var queue = ids.slice();
    commit(c, function () {
      m.order.forEach(function (sid) {
        var l = map[sid];
        if (!l || l.src || !queue.length) return;
        var src = queue.shift();
        var mem = c.mem[src] && c.mem[src].canvas;
        c.scene.update(l.id, { src: src, crop: mem ? G().coverCrop(mem.width, mem.height, l.w, l.h) : l.crop });
      });
      var bg = null;
      if (queue.length) {
        var taken = {};
        queue.slice(0, G().MAX_CELLS - m.order.length).forEach(function (src) {
          var sid = freshSlotId(c, taken);
          taken[sid] = 1;
          c.scene.add(cellLayer(c, null, src, { x: 0, y: 0, w: 100, h: 100 }, m.order.length, sid));
          m.order.push(sid);
        });
        if (fitStyle(m.style, m.order.length) !== m.style) { c.toast(G().styleOf(m.style).name + ' takes up to ' + G().styleOf(m.style).max + ' photos · switched to Classic'); bg = adoptLook(c, m, 'grid'); }
        m.layout = '';
      }
      relayout(c, m);
      if (bg) c.scene.setBackground(bg);
    });
  }
  function setAspect(c, m, id) {
    var A = G().ASPECTS.filter(function (a) { return a.id === id; })[0];
    if (!A) return;
    m.aspect = A.id;
    var d = c.doc();
    var k = Math.min(A.w, A.h) / Math.min(d.width, d.height);
    m.spacing = Math.round(m.spacing * k * 100) / 100;
    m.margin = Math.round(m.margin * k * 100) / 100;
    m.radius = Math.round((m.radius || 0) * k * 100) / 100;
    if (m.border) m.border.width = Math.round(m.border.width * k * 100) / 100;
    /* A variant is chosen for a page shape: keep it only when the new shape still offers it. */
    var vs = G().variantsOf(m.style, m.order.length, A.w / A.h, aspectsOf(c, m));
    if (!vs.some(function (x) { return x.id === m.layout; }) && !(G().styleOf(m.style).tiled && G().layoutFor(m.layout, m.order.length, A.w / A.h).id === m.layout)) m.layout = '';
    commit(c, function () {
      c.scene.resizePage(A.w, A.h);
      relayout(c, m);
    });
    c.fit();
  }

  /* ---------- Builder: UI ---------- */
  var refreshSoon = (function () {
    var t = 0;
    return function (c) {
      clearTimeout(t);
      t = setTimeout(function () { if (inApp(c) && !sliding && !c.S.pointer) c.renderPanel(true); }, 60);
    };
  })();
  function cellArt(cells, ar, extra) {
    var R = G().rects({ cells: cells, spacing: 5, margin: 5 }, ar * 100, 100);
    var html = '<span class="sx-cl-art" style="aspect-ratio:' + ar + '" aria-hidden="true">';
    R.forEach(function (r) {
      html += '<i style="left:' + (r.x / ar) + '%;top:' + r.y + '%;width:' + (r.w / ar) + '%;height:' + r.h + '%"></i>';
    });
    return html + (extra || '') + '</span>';
  }
  function iconBtn(c, label, icon, cls, fn) {
    var b = c.h('<button type="button" class="sx-cl-act' + (cls ? ' ' + cls : '') + '">' + (SVG[icon] ? svg(icon) : c.ic(icon)) + '<span>' + c.esc(label) + '</span></button>');
    b.onclick = fn;
    return b;
  }
  function section(c, title, extra) {
    var s = c.ui.section(title, extra);
    return { el: s, body: s.querySelector('.sx-sec-body') };
  }
  function swatchRow(c, current, onPick, label) {
    var row = c.h('<div class="sx-cl-swatches" role="group" aria-label="' + c.esc(label) + '"></div>');
    SWATCHES.forEach(function (col) {
      var b = c.h('<button type="button" class="sx-cl-sw" aria-label="' + col + '" aria-pressed="' + (String(current).toUpperCase() === col) + '"><i style="background:' + col + '"></i></button>');
      b.onclick = function () { onPick(col, null, true); };
      row.appendChild(b);
    });
    var more = c.h('<button type="button" class="sx-cl-sw sx-cl-sw-more" aria-label="More colours">' + c.ic('plus') + '</button>');
    more.onclick = function () {
      c.colorPop(more, { value: current || '#FFFFFF', title: label, onChange: function (v, key) { if (typeof v === 'string') onPick(v, key, false); } });
    };
    row.appendChild(more);
    return row;
  }
  function segTabs(c, body, view) {
    var seg = c.ui.seg([['build', 'Builder'], ['styles', 'Templates']], view, function (v) { build.view = v; c.renderPanel(); }, 'sx-cl-tabs');
    seg.setAttribute('data-le-help', 'collage-tabs');
    body.appendChild(seg);
  }

  function renderApp(c, body) {
    var C = G();
    var root = c.h('<div class="sx-cl-root"></div>');
    body.appendChild(root);
    if (!C || !C.layouts) { root.appendChild(c.ui.empty('Collage is not available', 'Reload the studio to try again.', [])); return; }
    segTabs(c, root, build.view);
    if (build.view === 'styles') { renderCatalog(c, root, { surface: 'apps' }); return; }
    var m = c.S.project ? meta(c) : null;
    var map = c.S.project ? slotMap(c) : {};
    if (isGrid(m) && m.order.some(function (sid) { return map[sid]; }) && !build.picking) return renderTune(c, root, m);
    if (m && m.template && Object.keys(map).length && !build.picking) return renderStyleInfo(c, root, m);
    renderStart(c, root);
  }

  function renderStart(c, root) {
    var hasSlots = c.S.project && slotList(c).length > 0;
    root.appendChild(c.h('<p class="sx-cl-lede">Pick photos, then choose a style. Every cell stays its own photo you can swap, reframe or replace.</p>'));
    if (hasSlots && !build.picking) {
      var adopt = c.h('<div class="sx-cl-banner"><span>This page has ' + slotList(c).length + ' photo cells.</span></div>');
      var ab = c.h('<button type="button" class="btn btn-ghost btn-sm">Make them a tidy grid</button>');
      ab.onclick = function () { adoptAsGrid(c); };
      adopt.appendChild(ab);
      root.appendChild(adopt);
    }
    if (build.picking) {
      var back = c.h('<button type="button" class="sx-link sx-cl-back">' + c.ic('back') + '<span>Back to the collage</span></button>');
      back.onclick = function () { build.picking = false; c.renderPanel(true); };
      root.appendChild(back);
    }
    var src = section(c, 'Add photos');
    var row = c.h('<div class="sx-cl-sources"></div>');
    var file = c.h('<input type="file" accept="image/*" multiple hidden>');
    row.appendChild(file);
    row.appendChild(iconBtn(c, 'This device', 'uploads', '', function () { file.click(); }));
    row.appendChild(iconBtn(c, 'Stock', 'search', '', function () { openStockPick(c); }));
    row.appendChild(iconBtn(c, 'Samples', 'image', '', function (e) {
      var b = e.currentTarget;
      b.disabled = true;
      samplePhotos(c, Math.max(4, Math.min(9, build.empty))).then(function (ids) {
        ids.forEach(function (id) { if (build.pick.indexOf(id) < 0) build.pick.push(id); });
        if (!ids.length) c.toast('Sample photos could not load.');
        c.renderPanel(true);
      });
    }));
    file.onchange = function () {
      var files = [].slice.call(file.files || []);
      file.value = '';
      var chain = Promise.resolve();
      files.forEach(function (f) {
        chain = chain.then(function () { return c.ingest(f).then(function (meta2) { if (meta2 && build.pick.indexOf(meta2.id) < 0) build.pick.push(meta2.id); }); }).catch(function (err) { c.toast((err && err.message) || 'Could not read that photo.'); });
      });
      chain.then(function () { c.renderPanel(true); });
    };
    src.body.appendChild(row);
    src.el.setAttribute('data-le-help', 'collage-add');
    root.appendChild(src.el);

    var mine = section(c, 'Your photos', '<span class="sx-cl-count" data-count></span>');
    var grid = c.h('<div class="sx-cl-pick"></div>');
    mine.body.appendChild(grid);
    root.appendChild(mine.el);
    var countEl = mine.el.querySelector('[data-count]');
    function paintCount() { countEl.textContent = build.pick.length ? build.pick.length + ' selected' : ''; paintGo(); }
    function tile(id, name) {
      var on = build.pick.indexOf(id);
      var t = c.h('<button type="button" class="sx-cl-ptile" aria-pressed="' + (on >= 0) + '" aria-label="' + c.esc(name || 'Photo') + '"><img alt=""><b>' + (on >= 0 ? on + 1 : '') + '</b></button>');
      c.thumbUrl(id).then(function (u) { if (u) t.querySelector('img').src = u; });
      t.onclick = function () {
        var i = build.pick.indexOf(id);
        if (i >= 0) build.pick.splice(i, 1); else if (build.pick.length < G().MAX_CELLS) build.pick.push(id);
        grid.querySelectorAll('.sx-cl-ptile').forEach(function (n) {
          var k = build.pick.indexOf(n.getAttribute('data-id'));
          n.setAttribute('aria-pressed', k >= 0 ? 'true' : 'false');
          n.querySelector('b').textContent = k >= 0 ? k + 1 : '';
        });
        paintCount();
      };
      t.setAttribute('data-id', id);
      return t;
    }
    var shown = {};
    var inDesign = uploadIds(c);
    if (!build.picked && !build.pick.length && !build.picking) {
      build.pick = inDesign.filter(function (id) { return c.mem[id]; }).slice(0, 9);
      build.picked = true;
    }
    build.pick.concat(inDesign).forEach(function (id) {
      if (shown[id]) return;
      shown[id] = 1;
      var a = (c.S.project && c.S.project.assets[id]) || (c.mem[id] && c.mem[id].meta) || {};
      grid.appendChild(tile(id, a.name));
    });
    if (LE.project && LE.project.assets) {
      LE.project.assets().then(function (list) {
        (list || []).filter(function (a) { return pickable(c, a); }).slice(0, 60).forEach(function (a) {
          if (shown[a.id] || !grid.isConnected) return;
          shown[a.id] = 1;
          grid.appendChild(tile(a.id, a.name));
        });
        if (!grid.children.length && grid.isConnected) grid.appendChild(c.h('<p class="sx-note sx-cl-wide">No photos yet. Add some from this device, stock, or the samples.</p>'));
      }).catch(function () {});
    }

    if (!build.picking) {
      var sz = section(c, 'Size');
      sz.body.appendChild(aspectChips(c, build.aspect, function (id) { build.aspect = id; c.renderPanel(true); }));
      root.appendChild(sz.el);
      var em = section(c, 'Or start with empty cells');
      em.body.appendChild(stepper(c, build.empty, 1, G().MAX_CELLS, function (v) { build.empty = v; paintGo(); }));
      root.appendChild(em.el);
    }
    var foot = c.h('<div class="sx-cl-foot"></div>');
    var go = c.h('<button type="button" class="btn btn-gold sx-block sx-cl-go"></button>');
    foot.appendChild(go);
    root.appendChild(foot);
    function paintGo() {
      if (build.picking) go.textContent = build.pick.length ? 'Add ' + build.pick.length + ' photo' + (build.pick.length === 1 ? '' : 's') : 'Pick photos to add';
      else go.textContent = build.pick.length ? 'Make collage · ' + build.pick.length + ' photo' + (build.pick.length === 1 ? '' : 's') : 'Make the collage grid';
      go.disabled = !!build.picking && !build.pick.length;
      /* empty cells are the other way in: with photos picked, a "4" there only raises the question of which count wins */
      if (em && em.el) em.el.style.display = build.pick.length ? 'none' : '';
    }
    function make() {
      go.disabled = true;
      var many = build.pick.length >= MANY_PHOTOS;
      return ensureUploads(c, build.pick.slice()).then(function (ready) {
        if (build.picking) {
          build.picking = false;
          addToCells(c, ready);
        } else {
          var ids = ready.length ? ready : new Array(build.empty).join(',').split(',').map(function () { return ''; });
          createGrid(c, ids);
          c.toast(ready.length ? 'Pick a style · drag a photo onto another to swap' : 'Tap a cell to add a photo');
        }
        build.pick = [];
        build.picked = true;
        c.renderPanel();
        if (many && window.LE && LE.support) LE.support.reportSuccess('studio.collage');
      });
    }
    /* Many photos at once is where a phone runs short of memory: LE.support explains first when the verdict is not ok. */
    go.onclick = function () {
      if (build.pick.length < MANY_PHOTOS || !(window.LE && LE.support && LE.support.gate)) { make(); return; }
      LE.support.gate('studio.collage', { title: 'Collage with ' + build.pick.length + ' photos', run: make }).catch(function (err) { go.disabled = false; c.toast((err && err.message) || 'The collage could not be made.'); });
    };
    paintCount();
  }
  function aspectChips(c, current, onPick) {
    var row = c.h('<div class="sx-cl-aspects" role="group" aria-label="Page size" data-le-help="collage-size"></div>');
    G().ASPECTS.forEach(function (a) {
      var ar = a.w / a.h;
      var b = c.h('<button type="button" class="sx-cl-asp" aria-pressed="' + (a.id === current) + '"><i style="aspect-ratio:' + ar + ';' + (ar >= 1 ? 'width:22px' : 'height:22px') + '"></i><span>' + c.esc(a.name) + '</span><small>' + a.id + '</small></button>');
      b.onclick = function () { onPick(a.id); };
      row.appendChild(b);
    });
    return row;
  }
  function stepper(c, value, min, max, onSet) {
    var n = c.h('<div class="sx-cl-step"><button type="button" aria-label="Fewer">' + c.ic('minus') + '</button><output aria-live="polite">' + value + '</output><button type="button" aria-label="More">' + c.ic('plus') + '</button></div>');
    var out = n.querySelector('output');
    var bs = n.querySelectorAll('button');
    function set(v) { v = Math.max(min, Math.min(max, v)); value = v; out.textContent = v; onSet(v); }
    bs[0].onclick = function () { set(value - 1); };
    bs[1].onclick = function () { set(value + 1); };
    return n;
  }

  /* ---------- Live previews: the person's own photos in every style that fits ---------- */
  var thumbs = {};
  var thumbFlights = {};
  function thumbOf(c, src) {
    if (!src) return Promise.resolve('');
    if (thumbs[src]) return Promise.resolve(thumbs[src]);
    if (thumbFlights[src]) return thumbFlights[src];
    var cv = c.mem[src] && c.mem[src].canvas;
    var p;
    if (cv && cv.width && typeof cv.getContext === 'function') {
      p = new Promise(function (ok) {
        try {
          var s = Math.min(1, 240 / Math.max(cv.width, cv.height));
          var t = document.createElement('canvas');
          t.width = Math.max(1, Math.round(cv.width * s));
          t.height = Math.max(1, Math.round(cv.height * s));
          t.getContext('2d').drawImage(cv, 0, 0, t.width, t.height);
          t.toBlob(function (b) { ok(b ? URL.createObjectURL(b) : ''); }, 'image/jpeg', 0.78);
        } catch (e) { ok(''); }
      });
    } else p = c.thumbUrl(src);
    thumbFlights[src] = p.then(function (u) { delete thumbFlights[src]; if (u) thumbs[src] = u; return u || ''; }, function () { delete thumbFlights[src]; return ''; });
    return thumbFlights[src];
  }
  var svgSeq = 0;
  function attr(v) { return String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }
  function rotAttr(o) { return o.rotation ? ' transform="rotate(' + o.rotation + ' ' + (o.x + o.w / 2) + ' ' + (o.y + o.h / 2) + ')"' : ''; }
  function fillOf(f) { return f && f.color ? f.color : '#FFFFFF'; }
  /* Renders place() output as a small inline SVG: what the page will look like, from the person's thumbnails. */
  function previewSvg(P, W, H, bg, urls, label) {
    var id = 'sxp' + (++svgSeq);
    var out = '<svg viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + attr(label) + '" preserveAspectRatio="xMidYMid meet"><defs>';
    var body = '';
    var bgc = typeof bg === 'string' ? bg : bg && bg.colors ? bg.colors[0] : (bg && bg.color) || '#FFFFFF';
    if (bg && typeof bg === 'object' && bg.type === 'gradient' && bg.colors && bg.colors.length > 1) {
      out += '<linearGradient id="' + id + 'g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + attr(bg.colors[0]) + '"/><stop offset="1" stop-color="' + attr(bg.colors[bg.colors.length - 1]) + '"/></linearGradient>';
      bgc = 'url(#' + id + 'g)';
    }
    body += '<rect width="' + W + '" height="' + H + '" fill="' + attr(bgc) + '"/>';
    function shape(s) {
      if (s.type === 'text') {
        var txt = String(s.text || '');
        if (s.uppercase) txt = txt.toUpperCase();
        var x = s.align === 'center' ? s.x + s.w / 2 : s.align === 'right' ? s.x + s.w : s.x;
        return '<text x="' + x + '" y="' + (s.y + s.size * 0.92) + '" font-size="' + s.size + '" font-family="' + attr(s.font || 'sans-serif') + '" font-weight="' + (s.weight || 400) + '" fill="' + attr(s.color || '#17131F') + '" text-anchor="' + (s.align === 'center' ? 'middle' : s.align === 'right' ? 'end' : 'start') + '"' + (s.letterSpacing ? ' letter-spacing="' + s.letterSpacing + '"' : '') + '>' + attr(txt) + '</text>';
      }
      if (s.shape === 'line') {
        var st = s.stroke || {};
        return '<line x1="' + s.x + '" y1="' + (s.y + s.h / 2) + '" x2="' + (s.x + s.w) + '" y2="' + (s.y + s.h / 2) + '" stroke="' + attr(st.color || '#000') + '" stroke-width="' + (st.width || 1) + '"' + (st.dash ? ' stroke-dasharray="' + st.dash.join(' ') + '"' : '') + rotAttr({ x: s.x, y: s.y, w: s.w, h: s.h, rotation: s.rotation }) + '/>';
      }
      var sh = s.shadow ? '<rect x="' + s.x + '" y="' + (s.y + (s.shadow.y || 4)) + '" width="' + s.w + '" height="' + s.h + '" rx="' + (s.radius || 0) + '" fill="rgba(28,20,12,.16)"' + rotAttr({ x: s.x, y: s.y + (s.shadow.y || 4), w: s.w, h: s.h, rotation: s.rotation }) + '/>' : '';
      return sh + '<rect x="' + s.x + '" y="' + s.y + '" width="' + s.w + '" height="' + s.h + '" rx="' + (s.radius || 0) + '" fill="' + attr(fillOf(s.fill)) + '"' + rotAttr({ x: s.x, y: s.y, w: s.w, h: s.h, rotation: s.rotation }) + '/>';
    }
    P.decor.forEach(function (it) { if (it.at === 'back') body += shape(it.spec); });
    P.photos.forEach(function (p, i) {
      P.decor.forEach(function (it) { if (it.at === 'card' && it.i === i) body += shape(it.spec); });
      var cid = id + 'c' + i;
      var d;
      if (p.maskPath) d = '<path d="' + p.maskPath + '" transform="translate(' + p.x + ' ' + p.y + ')"/>';
      else if (p.mask === 'ellipse') d = '<ellipse cx="' + (p.x + p.w / 2) + '" cy="' + (p.y + p.h / 2) + '" rx="' + p.w / 2 + '" ry="' + p.h / 2 + '"/>';
      else d = '<rect x="' + p.x + '" y="' + p.y + '" width="' + p.w + '" height="' + p.h + '" rx="' + (p.radius || 0) + '"/>';
      out += '<clipPath id="' + cid + '">' + d + '</clipPath>';
      var g = '<g' + rotAttr(p) + '>';
      if (p.shadow) g += '<g opacity=".18" transform="translate(0 ' + (p.shadow.y || 4) + ')"><g clip-path="url(#' + cid + ')"><rect x="' + p.x + '" y="' + p.y + '" width="' + p.w + '" height="' + p.h + '" fill="#1C140C"/></g></g>';
      g += '<g clip-path="url(#' + cid + ')"><rect x="' + p.x + '" y="' + p.y + '" width="' + p.w + '" height="' + p.h + '" fill="#CFC8BD"/>';
      if (urls[i]) g += '<image href="' + attr(urls[i]) + '" x="' + p.x + '" y="' + p.y + '" width="' + p.w + '" height="' + p.h + '" preserveAspectRatio="xMidYMid slice"/>';
      g += '</g>';
      if (p.border && p.border.width > 0) g += d.replace(/\/>$/, ' fill="none" stroke="' + attr(p.border.color) + '" stroke-width="' + p.border.width + '"/>');
      body += g + '</g>';
    });
    P.decor.forEach(function (it) { if (it.at === 'front') body += shape(it.spec); });
    return out + '</defs>' + body + '</svg>';
  }
  /* What a style would look like for this page: the current meta for the current style (so tweaks show), the style's
     own look for the others (the look a switch would bring, minus anything the person tuned). */
  function previewFor(c, m, styleId, d, aspects) {
    var pm = clone(m);
    if (styleId !== m.style) { pm.layout = ''; adoptLookPure(pm, styleId, d); }
    pm.style = styleId;
    var bg = styleId === m.style ? d.background : (sameBg(d.background, G().lookFor(m.style, d.width, d.height).bg) ? bgSpec(G().lookFor(styleId, d.width, d.height).bg) : d.background);
    var P = G().place(pm, d.width, d.height, { aspects: aspects, paper: paperOf({ background: bg }) });
    return { P: P, bg: bg && bg.type === 'color' ? bg.color : bg && bg.type === 'gradient' ? bg : (typeof bg === 'string' ? bg : '#FFFFFF') };
  }
  function adoptLookPure(m, style, d) {
    var oldL = G().lookFor(m.style || 'grid', d.width, d.height), newL = G().lookFor(style, d.width, d.height);
    ['spacing', 'margin', 'radius', 'shadow'].forEach(function (k) { if (m[k] == null || Math.abs(Number(m[k]) - Number(oldL[k])) < 0.6) m[k] = newL[k]; });
    var ob = m.border || { width: 0 }, lb = oldL.border;
    if (Math.abs((ob.width || 0) - (lb.width || 0)) < 0.6 && (!(ob.width > 0) || String(ob.color).toUpperCase() === String(lb.color).toUpperCase())) m.border = clone(newL.border);
  }
  function styleCarousel(c, m, onPick) {
    var d = c.doc();
    var n = m.order.length;
    var fits = G().stylesFor(n);
    var wrap = c.h('<div class="sx-cl-styles" data-le-help="collage-style"></div>');
    var head = c.h('<div class="sx-cl-styles-h"><h3>Style</h3><span class="sx-cl-fitnote">' + fits.length + ' styles fit ' + n + ' photo' + (n === 1 ? '' : 's') + '</span>' +
      '<span class="sx-cl-nav"><button type="button" class="sx-cl-navb" data-dir="-1" aria-label="Previous styles">' + c.ic('back') + '</button><button type="button" class="sx-cl-navb is-next" data-dir="1" aria-label="More styles">' + c.ic('back') + '</button></span></div>');
    var row = c.h('<div class="sx-cl-carousel" role="listbox" aria-label="Collage styles" aria-orientation="horizontal"></div>');
    wrap.appendChild(head);
    wrap.appendChild(row);
    var map = slotMap(c);
    var srcs = m.order.map(function (sid) { return (map[sid] && map[sid].src) || ''; });
    var aspects = aspectsOf(c, m);
    var cards = fits.map(function (st) {
      var on = st.id === m.style;
      var b = c.h('<button type="button" class="sx-cl-style" role="option" aria-selected="' + on + '" data-style="' + st.id + '" data-le-help="collage-style-' + st.id + '" tabindex="' + (on ? 0 : -1) + '"><span class="sx-cl-prev"></span><b>' + c.esc(st.name) + '</b></button>');
      b.onclick = function () { if (!on) onPick(st.id); };
      row.appendChild(b);
      return { el: b, st: st };
    });
    if (!cards.some(function (x) { return x.st.id === m.style; }) && cards[0]) cards[0].el.setAttribute('tabindex', '0');
    row.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return;
      var list = [].slice.call(row.querySelectorAll('.sx-cl-style'));
      var i = list.indexOf(document.activeElement);
      var j = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : Math.max(0, Math.min(list.length - 1, i + (e.key === 'ArrowRight' ? 1 : -1)));
      if (list[j]) { e.preventDefault(); list.forEach(function (x) { x.setAttribute('tabindex', '-1'); }); list[j].setAttribute('tabindex', '0'); list[j].focus(); }
    });
    head.querySelectorAll('.sx-cl-navb').forEach(function (nb) {
      nb.onclick = function () { row.scrollBy({ left: Number(nb.getAttribute('data-dir')) * row.clientWidth * 0.8, behavior: 'smooth' }); };
    });
    function paint(urls) {
      cards.forEach(function (it) {
        var pv = previewFor(c, m, it.st.id, d, aspects);
        it.el.querySelector('.sx-cl-prev').innerHTML = previewSvg(pv.P, d.width, d.height, pv.bg, urls, it.st.name + ' preview');
      });
    }
    var ready = srcs.map(function (s) { return thumbs[s] || ''; });
    paint(ready);
    if (srcs.some(function (s, i) { return s && !ready[i]; })) {
      Promise.all(srcs.map(function (s) { return thumbOf(c, s); })).then(function (urls) { if (row.isConnected) paint(urls); });
    }
    /* Keep the chosen style in view without animating the panel. */
    requestAnimationFrame(function () {
      var sel = row.querySelector('[aria-selected="true"]');
      if (sel && row.isConnected) row.scrollLeft = Math.max(0, sel.offsetLeft - row.clientWidth / 2 + sel.offsetWidth / 2);
    });
    return wrap;
  }
  function photoStrip(c, m) {
    var map = slotMap(c);
    var box = c.h('<div class="sx-cl-strip" role="list" aria-label="Photos in this collage" data-le-help="collage-photos"></div>');
    m.order.forEach(function (sid, i) {
      var l = map[sid];
      if (!l) return;
      var it = c.h('<div class="sx-cl-thumb" role="listitem"><button type="button" class="sx-cl-thumb-pick" aria-label="Select photo ' + (i + 1) + '">' + (l.src ? '<img alt="">' : '<span class="sx-cl-thumb-empty">' + c.ic('plus') + '</span>') + '</button>' +
        '<button type="button" class="sx-cl-thumb-x" aria-label="Remove photo ' + (i + 1) + '">' + c.ic('x') + '</button></div>');
      if (l.src) thumbOf(c, l.src).then(function (u) { var img = it.querySelector('img'); if (u && img) img.src = u; });
      it.querySelector('.sx-cl-thumb-pick').onclick = function () {
        c.scene.select([l.id]);
        if (!l.src) openReplace(c);
      };
      if (m.order.length < 2) it.querySelector('.sx-cl-thumb-x').remove();
      else it.querySelector('.sx-cl-thumb-x').onclick = function () { removePhoto(c, sid); };
      box.appendChild(it);
    });
    var add = c.h('<button type="button" class="sx-cl-thumb sx-cl-thumb-add" aria-label="Add photos">' + c.ic('plus') + '<span>Add</span></button>');
    add.onclick = function () { build.picking = true; build.pick = []; c.renderPanel(); };
    if (m.order.length < G().MAX_CELLS) box.appendChild(add);
    return box;
  }

  function renderTune(c, root, m) {
    m = withDefaults(m, c);
    var d = c.doc();
    var ar = d.width / d.height;
    var n = m.order.length;
    var st = G().styleOf(m.style);
    var moved = drift(c, m);
    if (moved) {
      var ban = c.h('<div class="sx-cl-banner is-warn"><span>' + (moved === 1 ? 'A cell was' : 'Some cells were') + ' moved by hand. Tuning puts them back into the layout.</span></div>');
      var rb = c.h('<button type="button" class="btn btn-ghost btn-sm">Re-apply layout</button>');
      rb.onclick = function () { reapply(c, m); };
      ban.appendChild(rb);
      root.appendChild(ban);
    }
    root.appendChild(styleCarousel(c, m, function (id) { switchStyle(c, id); }));

    var acts = c.h('<div class="sx-cl-acts"></div>');
    var shuf = iconBtn(c, 'Shuffle', 'shuffle', '', function () { shufflePhotos(c, orderedIds(c, m)); });
    shuf.setAttribute('data-le-help', 'collage-shuffle');
    acts.appendChild(shuf);
    var variants = G().variantsOf(m.style, n, ar, aspectsOf(c, m));
    var nx = iconBtn(c, 'Next layout', 'next', '', function () {
      var now = withDefaults(meta(c) || m, c);
      var list = G().variantsOf(now.style, now.order.length, pageAr(c), aspectsOf(c, now));
      if (list.length < 2) { c.toast(G().styleOf(now.style).name + ' has one layout for ' + now.order.length + ' photos.'); return; }
      var i = 0;
      for (var j = 0; j < list.length; j++) if (list[j].id === now.layout) i = j;
      crossfade(c);
      setLayout(c, now, list[(i + 1) % list.length]);
    });
    nx.setAttribute('data-le-help', 'collage-next-layout');
    acts.appendChild(nx);
    var addb = iconBtn(c, 'Add photos', 'cells', '', function () { build.picking = true; build.pick = []; c.renderPanel(); });
    addb.setAttribute('data-le-help', 'collage-add');
    acts.appendChild(addb);
    var nw = iconBtn(c, 'New collage', 'plus', '', function () { build.picking = false; build.pick = []; build.picked = false; build.forceStart = true; startFresh(c); });
    nw.setAttribute('data-le-help', 'collage-new');
    acts.appendChild(nw);
    root.appendChild(acts);

    var ps = section(c, 'Photos', '<span class="sx-cl-countrow" data-step></span>');
    ps.el.querySelector('[data-step]').appendChild(stepper(c, n, 1, G().MAX_CELLS, function (v) { setCount(c, withDefaults(meta(c) || m, c), v); }));
    ps.body.appendChild(photoStrip(c, m));
    root.appendChild(ps.el);

    if (variants.length > 1) {
      var ls = section(c, 'Layout');
      var lg = c.h('<div class="sx-cl-layouts" role="listbox" aria-label="Layouts" data-le-help="collage-layout"></div>');
      var tiledGrid = st.tiled;
      /* The person's own photos in each layout (their thumbnails, as in the style carousel), not empty cells. */
      var lmap = slotMap(c);
      var lurls = m.order.map(function (sid) { var s = lmap[sid] && lmap[sid].src; return (s && thumbs[s]) || ''; });
      variants.slice(0, 16).forEach(function (lay) {
        var art;
        if (tiledGrid) {
          var vm = clone(m); vm.layout = lay.id;
          var P = G().place(vm, d.width, d.height, { aspects: aspectsOf(c, m) });
          art = cellArt(P.cells, ar);
        } else {
          var vm2 = clone(m); vm2.layout = lay.id;
          var P2 = G().place(vm2, d.width, d.height, { aspects: aspectsOf(c, m), paper: paperOf(d) });
          art = '<span class="sx-cl-art sx-cl-art-svg" style="aspect-ratio:' + ar + '" aria-hidden="true">' + previewSvg(P2, d.width, d.height, 'transparent', lurls, '') + '</span>';
        }
        var b = c.h('<button type="button" class="sx-cl-lay" role="option" aria-selected="' + (lay.id === m.layout) + '" aria-label="' + c.esc(lay.name) + '" title="' + c.esc(lay.name) + '">' + art + '</button>');
        b.onclick = function () { var now = withDefaults(meta(c) || m, c); if (now.layout === lay.id) return; crossfade(c); setLayout(c, now, lay); };
        lg.appendChild(b);
      });
      ls.body.appendChild(lg);
      root.appendChild(ls.el);
    }

    var k = Math.min(d.width, d.height) / 1080;
    var L = G().lookFor(m.style, d.width, d.height);
    function live(prop, max, help, mul) {
      var s = c.ui.slider({
        label: prop[1], min: 0, max: max, value: Math.round(prop[2]() / k * (mul || 1)), reset: prop[3],
        onInput: function (v, key) {
          /* At the start of a drag, take the settings from the document as it is now: after undo or redo the panel may not
             have been redrawn yet, and writing its older copy back would undo the other settings. */
          if (!sliding) { var now = meta(c); if (now) ['style', 'spacing', 'margin', 'radius', 'border', 'shadow', 'layout', 'cells', 'order', 'aspect', 'decor'].forEach(function (f) { if (now[f] !== undefined) m[f] = now[f]; }); }
          sliding = true; prop[0](v * k / (mul || 1)); relayout(c, m, key);
        },
        onEnd: function () { sliding = false; c.scene._endHist && c.scene._endHist(); c.markDirty(); }
      });
      if (help) s.setAttribute('data-le-help', help);
      return s;
    }
    var look = section(c, 'Look');
    if (!st.hide.spacing) look.body.appendChild(live([function (v) { m.spacing = v; }, 'Between photos', function () { return m.spacing; }, Math.round(L.spacing / k)], 80, 'collage-spacing'));
    if (!st.hide.radius) look.body.appendChild(live([function (v) { m.radius = v; }, 'Corner radius', function () { return m.radius || 0; }, Math.round(L.radius / k)], 200, 'collage-corners'));
    var bgHead = c.h('<p class="sx-cl-sub">Background</p>');
    look.body.appendChild(bgHead);
    var curBg = (d.background && d.background.type === 'color' && d.background.color) || '';
    var bgRow = swatchRow(c, curBg, function (col, key) {
      if (key) { c.scene.setBackground({ type: 'color', color: col }, { coalesce: key }); return; }
      commit(c, function () {
        c.setBackground({ type: 'color', color: col });
        /* Film holes are cut in the page colour. */
        var now = meta(c);
        if (now && now.style === 'film') relayout(c, withDefaults(now, c));
      });
    }, 'Background colour');
    bgRow.setAttribute('data-le-help', 'collage-background');
    look.body.appendChild(bgRow);
    root.appendChild(look.el);

    var ss = section(c, 'Size');
    ss.body.appendChild(aspectChips(c, m.aspect || G().aspectFor(d.width, d.height), function (id) { setAspect(c, withDefaults(meta(c) || m, c), id); }));
    root.appendChild(ss.el);

    var fold = c.h('<details class="le-fold sx-cl-fold" data-le-fold="collage-more"><summary>Margin, border and shadow</summary><div class="sx-cl-foldbody"></div></details>');
    var fb = fold.querySelector('.sx-cl-foldbody');
    fb.appendChild(live([function (v) { m.margin = v; }, 'Outer margin', function () { return m.margin; }, Math.round(L.margin / k)], 160, 'collage-margin'));
    fb.appendChild(live([function (v) { m.border = { width: v, color: (m.border && m.border.color) || '#FFFFFF' }; }, 'Width', function () { return (m.border && m.border.width) || 0; }, Math.round(L.border.width / k)], 40, 'collage-border'));
    var bRow = swatchRow(c, (m.border && m.border.color) || '#FFFFFF', function (col, key) {
      m.border = { width: (m.border && m.border.width) || Math.round(8 * k), color: col };
      if (key) relayout(c, m, key); else commit(c, function () { relayout(c, m); });
    }, 'Border colour');
    bRow.setAttribute('data-le-help', 'collage-border-colour');
    fb.appendChild(bRow);
    fb.appendChild(live([function (v) { m.shadow = Math.round(v / k) / 100; }, 'Shadow', function () { return (m.shadow || 0) * 100 * k; }, Math.round((L.shadow || 0) * 100)], 100, 'collage-shadow'));
    root.appendChild(fold);

    root.appendChild(c.h('<p class="sx-note sx-cl-tip">' + (c.isPhone() ? 'Tap a photo for Replace. Double-tap to move or pinch-zoom it in its frame. Long-press and drag onto another photo to swap.' : 'Double-click a photo to move or zoom it in its frame (scroll to zoom). Drag a photo onto another to swap. Drop a file on a photo to replace it.') + '</p>'));
  }
  function startFresh(c) {
    build.view = 'build';
    build.forceStart = false;
    if (c.S.project && c.scene.layers().length) { c.addPage(false); }
    c.renderPanel();
  }
  function renderStyleInfo(c, root, m) {
    var name = nice(m.template || 'style');
    if (indexCache && indexCache.templates) {
      var t = indexCache.templates.filter(function (x) { return x.id === m.template; })[0];
      if (t) name = t.name;
    }
    root.appendChild(c.h('<div class="sx-cl-banner"><span>This page uses the <b>' + c.esc(name) + '</b> template. Tap a photo to replace it, or pick a style below to re-flow the same photos.</span></div>'));
    var n = Math.min(G().MAX_CELLS, slotList(c).length);
    if (n) {
      var pseudo = { v: 1, style: '', layout: '', order: [], cells: [] };
      var map = slotMap(c);
      pseudo.order = (m.order || []).filter(function (sid) { return map[sid]; });
      Object.keys(map).forEach(function (sid) { if (pseudo.order.indexOf(sid) < 0) pseudo.order.push(sid); });
      pseudo.order = pseudo.order.slice(0, n);
      pseudo = withDefaults(pseudo, c);
      pseudo.style = '__none';
      var car = styleCarousel(c, pseudo, function (id) { adoptAsGrid(c, id); });
      root.appendChild(car);
    }
    var acts = c.h('<div class="sx-cl-acts"></div>');
    acts.appendChild(iconBtn(c, 'Shuffle', 'shuffle', '', function () { shufflePhotos(c, orderedIds(c, m)); }));
    acts.appendChild(iconBtn(c, 'Fill from uploads', 'uploads', '', function () { build.picking = true; build.pick = []; c.renderPanel(); }));
    acts.appendChild(iconBtn(c, 'Make a grid', 'next', '', function () { adoptAsGrid(c); }));
    acts.appendChild(iconBtn(c, 'Other templates', 'grid', '', function () { build.view = 'styles'; c.renderPanel(); }));
    root.appendChild(acts);
    if (build.picking) renderStart(c, root);
  }

  /* ---------- Catalogue (styles) ---------- */
  /* Catalogue cards show each layout with real photos: the CC0 part of the sample pool (assets/photos/collage, no credit
     needed), started at a different photo per card so neighbours differ. The colour under each photo stays as the
     fallback while a photo loads or when it is not on this device. On hover (a slow swap on touch screens) the card
     turns into a finished post: the collage set on a page with a title. */
  var EXAMPLES = ['people-08', 'still-01', 'nature-01', 'people-03', 'books-02', 'sky-04', 'people-07', 'books-04', 'people-02', 'people-04'];
  var POST_TITLES = [['weekend, slowly', 'June'], ['Our summer', 'The trip'], ['Field notes', 'Walks'], ['Hello, autumn', 'Favourites'], ['Little moments', 'Saved'], ['Road trip', 'Five days']];
  function seedOf(s) { var n = 0; s = String(s || ''); for (var i = 0; i < s.length; i++) n = (n * 31 + s.charCodeAt(i)) % 9973; return n; }
  function exampleUrl(i) { return rootPath() + 'assets/photos/collage/' + EXAMPLES[i % EXAMPLES.length] + '.jpg'; }
  function slotArt(c, t, bg) {
    var w = t.w || 1080, h = t.h || 1080;
    var seed = seedOf(t.id || t.style || t.name);
    var slots = t.slots && t.slots.length ? t.slots.map(function (s) { return { x: s.x / w, y: s.y / h, w: s.w / w, h: s.h / h, rot: s.rot || 0, mask: s.mask || (s.maskPath ? 'p' : '') }; }) : G().artSlots(t.art);
    if (!slots.length) {
      var n = t.slots || t.slotCount || 4;
      var lay = G().layouts(typeof n === 'number' ? n : 4, w / h)[0];
      slots = lay.cells.map(function (cl) { return { x: cl[0] * 0.92 + 0.04, y: cl[1] * 0.92 + 0.04, w: cl[2] * 0.92 - 0.02, h: cl[3] * 0.92 - 0.02 }; });
    }
    var post = POST_TITLES[seed % POST_TITLES.length];
    var html = '<span class="sx-cg-fin" aria-hidden="true"><span class="sx-cg-fin-t">' + c.esc(post[0]) + '</span><span class="sx-cg-fin-c">' + c.esc(post[1]) + '</span></span>' +
      '<span class="sx-cg-art ' + (w >= h ? 'is-wide' : 'is-tall') + '" style="--sx-ar:' + (w / h) + (bg ? ';background:' + c.esc(bg) : '') + '">';
    slots.forEach(function (s, i) {
      var shape = s.mask === 'ellipse' || s.mask === 'circle' ? 'border-radius:50%;' : s.mask === 'heart' || s.mask === 'star' || s.mask === 'p' ? 'border-radius:40%;' : '';
      html += '<i class="sx-cg-slot" style="left:' + (s.x * 100).toFixed(2) + '%;top:' + (s.y * 100).toFixed(2) + '%;width:' + (s.w * 100).toFixed(2) + '%;height:' + (s.h * 100).toFixed(2) + '%;background:url(' + exampleUrl(seed + i) + ') center / cover no-repeat,' + FILLS[i % FILLS.length] + ';' + shape + (s.rot ? 'transform:rotate(' + s.rot + 'deg)' : '') + '"></i>';
    });
    return html + '</span>';
  }
  function orientOf(t) { var r = (t.w || 1) / (t.h || 1); return r > 1.05 ? 'landscape' : r < 0.95 ? 'portrait' : 'square'; }
  function countBand(n) { return n <= 3 ? '1-3' : n <= 6 ? '4-6' : n <= 9 ? '7-9' : '10+'; }
  function templateCard(c, t, onDone) {
    var count = (t.slots && t.slots.length) || t.slots || 0;
    if (typeof count !== 'number') count = t.slotCount || 0;
    var b = c.h('<button type="button" class="sx-cg-card"><span class="sx-cg-artwrap">' + slotArt(c, t, t.bgc || (t.bg && (t.bg.color || (t.bg.colors && t.bg.colors[0])))) + '</span><b>' + c.esc(t.name || nice(t.id)) + '</b><small>' + (count ? count + ' photo' + (count === 1 ? '' : 's') : '') + ' · ' + (t.w || 1080) + '×' + (t.h || 1080) + '</small></button>');
    b.onclick = function () {
      if (b.disabled) return;
      b.disabled = true;
      b.classList.add('is-busy');
      resolveFull(t).then(function (full) { return applyTemplate(c, full, {}); }).catch(function (err) { c.toast((err && err.message) || 'Could not add that collage.'); })
        .then(function () { b.disabled = false; b.classList.remove('is-busy'); if (onDone) onDone(); });
    };
    return b;
  }
  function renderCatalog(c, body, opts) {
    opts = opts || {};
    var surface = opts.surface === 'apps' ? 'apps' : 'design';
    var state = catState[surface];
    var wrap = c.h('<div class="sx-cg-root"></div>');
    body.appendChild(wrap);
    var search = c.h('<div class="sx-search sx-cg-search">' + c.ic('search') + '<input type="search" placeholder="Search styles, e.g. polaroid, heart, travel" aria-label="Search collage styles" value="' + c.esc(state.q) + '"></div>');
    var input = search.querySelector('input');
    wrap.appendChild(search);
    var chips = c.h('<div class="sx-cg-filters"></div>');
    wrap.appendChild(chips);
    var list = c.h('<div class="sx-cg-list"></div>');
    wrap.appendChild(list);
    var idx = null;
    /* With photos on the page, templates default to the ones that take exactly that many. */
    var fitN = surface === 'apps' && c.S.project ? currentPhotos(c).length : 0;
    if (fitN && !state.countTouched) state.count = 'fit';
    if (!fitN && state.count === 'fit') state.count = 'any';
    function chipRow(label, set, value, onPick) {
      var row = c.h('<div class="sx-cg-chips" role="group" aria-label="' + c.esc(label) + '"></div>');
      set.forEach(function (p) {
        var b = c.h('<button type="button" class="sx-cg-chip" aria-pressed="' + (value === p[0]) + '">' + c.esc(p[1]) + '</button>');
        b.onclick = function () { onPick(p[0]); drawChips(); draw(); };
        row.appendChild(b);
      });
      return row;
    }
    function drawChips() {
      chips.innerHTML = '';
      if (surface === 'design') {
        chips.appendChild(chipRow('Template type', [['classic', 'Classic'], ['collage', 'Collage styles'], ['text', 'Text layouts'], ['new', 'New design']], state.chip, function (v) { state.chip = v; }));
        return;
      }
      var countSet = [['any', 'Any count'], ['1-3', '1–3'], ['4-6', '4–6'], ['7-9', '7–9'], ['10+', '10+']];
      if (fitN) countSet.unshift(['fit', 'Fits your ' + fitN]);
      chips.appendChild(chipRow('Photos', countSet, state.count, function (v) { state.count = v; state.countTouched = true; }));
      chips.appendChild(chipRow('Orientation', [['any', 'Any shape'], ['square', 'Square'], ['portrait', 'Portrait'], ['landscape', 'Landscape']], state.orient, function (v) { state.orient = v; }));
    }
    function all() {
      if (!idx) return [];
      var bgOf = {};
      return (idx.templates || []).map(function (t) { var o = Object.assign({}, t); void bgOf; return o; });
    }
    function matches(t, q) {
      if (!q) return true;
      var style = (idx.styles || []).filter(function (s) { return s.id === t.style; })[0] || {};
      return ((t.name || '') + ' ' + (t.style || '') + ' ' + (style.name || '') + ' ' + (style.tags || []).join(' ')).toLowerCase().indexOf(q) >= 0;
    }
    function grid(items, fn) {
      var g = c.h('<div class="sx-cg-grid"></div>');
      items.forEach(function (t) { g.appendChild(fn(t)); });
      return g;
    }
    function drawText() {
      list.innerHTML = '';
      var q = state.q.toLowerCase();
      var g = c.h('<div class="sx-grid sx-grid-2 sx-cg-grid"></div>');
      (opts.textTemplates || []).forEach(function (t) {
        if (q && t.name.toLowerCase().indexOf(q) < 0) return;
        var b = c.h('<button type="button" class="sx-tpl sx-tpl-' + t.id + '"><span class="sx-tpl-art" aria-hidden="true"><i></i><i></i><i></i></span><b>' + c.esc(t.name) + '</b></button>');
        b.onclick = function () {
          if (!opts.applyText) return;
          if (!c.S.project) { c.useSample().then(function () { opts.applyText(c, t); }); return; }
          opts.applyText(c, t);
        };
        g.appendChild(b);
      });
      list.appendChild(g);
      if (!g.children.length) list.appendChild(c.ui.empty('No text layouts', 'Try another search.', []));
    }
    function drawSizes() {
      list.innerHTML = '';
      var g = c.h('<div class="sx-grid sx-grid-2"></div>');
      c.SIZES.forEach(function (s) {
        var q = state.q.toLowerCase();
        if (q && s.name.toLowerCase().indexOf(q) < 0) return;
        var b = c.h('<button type="button" class="sx-size-mini"><span class="sx-size-art"><i style="width:28px;height:28px"></i></span><span><b>' + c.esc(s.name) + '</b><small>' + s.w + ' × ' + s.h + '</small></span></button>');
        b.onclick = function () { c.newDesign(s.w, s.h, s.name); };
        g.appendChild(b);
      });
      list.appendChild(g);
    }
    function drawStyleVariations(styleId) {
      list.innerHTML = '';
      var st = (idx.styles || []).filter(function (s) { return s.id === styleId; })[0] || { id: styleId, name: nice(styleId) };
      var head = c.h('<div class="sx-cg-head"><button type="button" class="sx-link sx-cl-back">' + c.ic('back') + '<span>All styles</span></button><b>' + c.esc(st.name) + '</b></div>');
      head.querySelector('button').onclick = function () { state.style = ''; draw(); };
      list.appendChild(head);
      var g = c.h('<div class="sx-cg-grid"><p class="sx-note">Loading…</p></div>');
      list.appendChild(g);
      loadStyle(styleId).then(function (pack) {
        g.innerHTML = '';
        ((pack && pack.templates) || []).forEach(function (t) { g.appendChild(templateCard(c, t)); });
        if (!g.children.length) g.appendChild(c.ui.empty('Style not on this device', 'Connect once to download it, then it works offline.', []));
      });
    }
    function draw() {
      if (surface === 'design' && state.chip === 'text') return drawText();
      if (surface === 'design' && state.chip === 'new') return drawSizes();
      list.innerHTML = '';
      if (!idx) { list.appendChild(c.h('<div class="sx-cg-grid">' + new Array(7).join('<span class="sx-skel sx-cg-skel"></span>') + '</div>')); return; }
      var q = state.q.toLowerCase();
      if (surface === 'design') {
        var featured = all().filter(function (t) { return t.featured && (state.chip === 'classic' ? isClassic(t) : !isClassic(t)) && matches(t, q); });
        if (!featured.length) { list.appendChild(c.ui.empty('No templates match', 'Try another word.', [])); return; }
        list.appendChild(grid(featured, function (t) { return templateCard(c, t); }));
        list.appendChild(c.h('<p class="sx-note">More variations of every style are in Apps → Collage → Styles.</p>'));
        return;
      }
      if (state.style) return drawStyleVariations(state.style);
      var filtered = state.count !== 'any' || state.orient !== 'any' || q;
      if (filtered) {
        var hits = all().filter(function (t) {
          if (state.count === 'fit') { if (t.slots !== fitN) return false; } else if (state.count !== 'any' && countBand(t.slots) !== state.count) return false;
          if (state.orient !== 'any' && orientOf(t) !== state.orient) return false;
          return matches(t, q);
        });
        list.appendChild(c.h('<p class="sx-cg-meta">' + hits.length + ' collage' + (hits.length === 1 ? '' : 's') + '</p>'));
        if (!hits.length) { list.appendChild(c.ui.empty('Nothing matches', 'Try fewer filters, or build your own in Builder.', [{ label: 'Clear filters', fn: function () { state.q = ''; state.count = 'any'; state.orient = 'any'; input.value = ''; drawChips(); draw(); } }])); return; }
        var shown = 24;
        var g2 = grid(hits.slice(0, shown), function (t) { return templateCard(c, t); });
        list.appendChild(g2);
        if (hits.length > shown) {
          var more = c.h('<button type="button" class="btn btn-ghost btn-sm sx-block">Show more</button>');
          more.onclick = function () { hits.slice(shown, shown + 24).forEach(function (t) { g2.appendChild(templateCard(c, t)); }); shown += 24; if (shown >= hits.length) more.remove(); };
          list.appendChild(more);
        }
        return;
      }
      [['Trending styles', function (s) { return s.group === 'style'; }], ['Classics', function (s) { return s.group !== 'style'; }]].forEach(function (grp) {
        var styles = (idx.styles || []).filter(grp[1]);
        if (!styles.length) return;
        list.appendChild(c.h('<h3 class="sx-cg-h">' + grp[0] + '</h3>'));
        list.appendChild(grid(styles, function (s) {
          var feat = (idx.templates || []).filter(function (t) { return t.style === s.id && t.featured; })[0] || { w: 1080, h: 1080, slots: s.slotCount };
          var b = c.h('<button type="button" class="sx-cg-card"><span class="sx-cg-artwrap">' + slotArt(c, feat, feat.bgc) + '</span><b>' + c.esc(s.name) + '</b><small>' + s.count + ' variation' + (s.count === 1 ? '' : 's') + '</small></button>');
          b.onclick = function () {
            if (s.count <= 1) { b.disabled = true; resolveFull(feat).then(function (full) { return applyTemplate(c, full, {}); }).catch(function (err) { c.toast(err.message); }).then(function () { b.disabled = false; }); return; }
            state.style = s.id;
            draw();
            c.E.panelBody.scrollTop = 0;
          };
          return b;
        }));
      });
    }
    input.addEventListener('input', c.debounce(function () { state.q = input.value.trim(); if (state.q) state.style = ''; draw(); }, 140));
    drawChips();
    draw();
    loadIndex().then(function (data) {
      idx = data;
      if (!idx) { list.innerHTML = ''; list.appendChild(c.ui.empty('Styles are not on this device', 'Connect once to download the style list. The Builder works offline.', [])); return; }
      draw();
    });
  }

  /* ---------- Template apply (catalogue styles) ---------- */
  /* The person's own photos: uploads in this design that did not come from the sample pool. */
  function ownUploads(c) {
    return uploadIds(c).filter(function (id) {
      var a = c.S.project.assets[id] || {};
      return !(a.source && a.source.provider === 'pool') && !/^Sample scene/.test(a.name || '');
    });
  }
  /* The photos of the collage on this page, in cell order (with each layer, so its edits can travel). */
  function currentPhotos(c) {
    if (!c.S.project) return [];
    var m = meta(c);
    var map = slotMap(c);
    var order = m && m.order ? m.order.filter(function (sid) { return map[sid]; }) : [];
    Object.keys(map).forEach(function (sid) { if (order.indexOf(sid) < 0) order.push(sid); });
    return order.map(function (sid) { return map[sid]; }).filter(function (l) { return l && l.src; });
  }
  function chooseFill(c, tpl, mode) {
    var n = tpl.slots.length;
    var uploads = ownUploads(c);
    var mine = currentPhotos(c);
    /* The person's photos always win over samples: the collage on this page first (in order), then their uploads.
       Sample photos only fill a template when the person has none of their own. */
    if (!mode) mode = mine.length ? 'mine' : uploads.length ? 'uploads' : 'pool';
    if (mode === 'empty') return Promise.resolve(tpl.slots.map(function () { return ''; }));
    if (mode === 'mine') {
      var srcs = mine.map(function (l) { return l.src; });
      uploads.forEach(function (id) { if (srcs.indexOf(id) < 0 && srcs.length < n && c.mem[id]) srcs.push(id); });
      return Promise.resolve(tpl.slots.map(function (s, i) { return srcs[i] || ''; }));
    }
    if (mode === 'uploads') {
      return ensureUploads(c, uploads).then(function (ready) {
        /* Enough photos: one each. Fewer: the rest stay empty cells to fill (no repeats, no samples). */
        return tpl.slots.map(function (s, i) { return ready.length >= n ? ready[i % ready.length] : (ready[i] || ''); });
      });
    }
    return loadPhotos().then(function (photos) {
      if (!photos.length) return tpl.slots.map(function () { return ''; });
      var ids = tpl.slots.map(function () { return ''; });
      var byId = {};
      photos.forEach(function (p) { byId[p.id] = p; });
      var done = {};
      var chain = Promise.resolve();
      tpl.slots.forEach(function (slot, i) {
        chain = chain.then(function () {
          var photo = byId[slot.photo] || photos[i % photos.length];
          if (done[photo.id]) { ids[i] = done[photo.id]; return null; }
          return ingestPool(c, photo).then(function (id) { ids[i] = id; done[photo.id] = id; });
        });
      });
      return chain.then(function () { return ids; });
    });
  }
  function mount(c, tpl, ids) {
    var w = Math.max(16, Math.round(tpl.w || 1080));
    var h = Math.max(16, Math.round(tpl.h || 1080));
    /* A collage already on this page is replaced where it is (one undo step, history kept, the person's other layers
       stay). Only a page with other content and no collage gets a new page. */
    var was = c.S.project ? meta(c) : null;
    var inPlace = !!(was && (was.template || was.order) && slotList(c).length);
    if (!inPlace) targetPage(c, w, h, tpl.name || 'Collage');
    var first = null;
    var order = [];
    var edits = {};
    c.batch(function () {
      if (inPlace) {
        var olds = slotList(c);
        olds.forEach(function (l) { if (l.src && !edits[l.src]) edits[l.src] = { adjust: l.adjust || {}, filter: l.filter || null, removeBg: l.removeBg || null, crop: l.crop, w: l.w, h: l.h }; });
        var drop = olds.map(function (l) { return l.id; }).concat((was.decor || []).filter(function (id) { return c.L(id); }));
        if (drop.length) c.scene.remove(drop);
      }
      var d = c.doc();
      if (d.width !== w || d.height !== h) c.scene.resizePage(w, h);
      applyBg(c, tpl.bg);
      var decorIds = [];
      G().templateItems(tpl, w, h).forEach(function (item) {
        if (item.kind === 'slot') {
          var slot = item.slot, box = item.box, k = item.k;
          var src = ids[item.i] || '';
          var mem = src && c.mem[src];
          var layer = {
            type: 'image', name: slot.label || ('Photo ' + (item.i + 1)), src: src,
            x: box.x, y: box.y, w: box.w, h: box.h,
            rotation: Number(slot.rot || 0) || 0,
            radius: Math.max(0, Number(slot.radius || 0) * k),
            mask: slot.mask && slot.mask !== 'none' ? String(slot.mask).slice(0, 40) : 'none',
            crop: mem && mem.canvas ? G().coverCrop(mem.canvas.width, mem.canvas.height, box.w, box.h) : { x: 0, y: 0, w: 1, h: 1 },
            slot: { id: String(slot.id || ('p' + (item.i + 1))).slice(0, 40), label: String(slot.label || ('Photo ' + (item.i + 1))).slice(0, 80), photo: String(slot.photo || '').slice(0, 80) }
          };
          if (slot.border && Number(slot.border.width) > 0) layer.border = { width: Number(slot.border.width) * k, color: slot.border.color || '#FBF8F3' };
          if (slot.shadow) layer.shadow = { color: slot.shadow.color || 'rgba(42,31,10,.28)', blur: (slot.shadow.blur || 16) * k, x: (slot.shadow.x || 0) * k, y: (slot.shadow.y || 0) * k };
          if (slot.maskPath) layer.maskPath = slot.maskPath;
          /* The photo brings its edits (filters, adjustments) and its framing centre from the cell it left. */
          var ed = src && edits[src];
          if (ed) {
            layer.adjust = clone(ed.adjust);
            if (ed.filter) layer.filter = clone(ed.filter);
            if (ed.removeBg) layer.removeBg = clone(ed.removeBg);
            if (mem && mem.canvas && ed.crop) layer.crop = LE.Scene.refitCrop(ed.crop, mem.canvas.width, mem.canvas.height, box.w, box.h);
          }
          var id = c.scene.add(layer);
          order.push(layer.slot.id);
          if (!first) first = id;
        } else if (item.spec) decorIds.push(c.scene.add(item.spec));
      });
      var keepIds = decorIds.slice();
      if (decorIds.length > 1) {
        var gid = c.scene.group(decorIds);
        if (gid) { c.patch(gid, { name: (tpl.name || 'Collage') + ' details' }); keepIds.unshift(gid); }
      }
      c.scene.setCollage({ v: 1, template: tpl.id, order: order, decor: keepIds });
      c.scene.select([]);
    });
    c.fit();
    c.markDirty();
    return inPlace;
  }
  function applyBg(c, bg) {
    if (!bg) return;
    if (typeof bg === 'string') { c.scene.setBackground({ type: 'color', color: bg }); return; }
    if (bg.type === 'linear' || bg.type === 'gradient' || (bg.colors && bg.colors.length)) {
      c.scene.setBackground({ type: 'gradient', kind: bg.kind === 'radial' ? 'radial' : 'linear', colors: bg.colors || ['#ffffff', '#E7E5EB'], angle: bg.angle || 0, color: bg.color || (bg.colors && bg.colors[0]) || '#ffffff' });
      return;
    }
    if (bg.color) c.scene.setBackground({ type: 'color', color: bg.color });
  }
  function applyTemplate(c, tpl, opts) {
    opts = opts || {};
    if (!tpl || !tpl.slots || !tpl.slots.length) { c.toast('That collage has no photo slots.'); return Promise.resolve(); }
    return chooseFill(c, tpl, opts.fill).then(function (ids) {
      mount(c, tpl, ids);
      c.toast(c.isPhone() ? 'Tap a photo to replace it' : 'Click a photo to replace it · drag onto another to swap');
      refreshSoon(c);
    }).catch(function (err) { c.toast((err && err.message) || 'Could not add that collage.'); });
  }

  /* ---------- Stock photos (data-driven from LE.stock.providers()) ---------- */
  function providers() {
    var api = stockApi();
    var list = api && typeof api.providers === 'function' ? api.providers() : [];
    return (list || []).filter(function (p) { return p && p.id; });
  }
  /* (any library, the vector-only ones too: credits name Iconify) */
  function provider(id) {
    var api = stockApi();
    var all = api && typeof api.providers === 'function' ? api.providers({ kind: 'all' }) || [] : [];
    return all.filter(function (p) { return p && p.id === id; })[0] || null;
  }
  /* The gallery (le-studio-stock.js, module "stockui") draws every stock view: Uploads → Stock photos, the replace sheet,
     the background photo sheet and the collage picker. It loads on first use. */
  function renderStock(c, host, opts) {
    var S = window.LEStudioStock;
    if (S && typeof S.render === 'function') return S.render(c, host, opts);
    host.innerHTML = '<div class="le-load-wait" aria-busy="true"><span class="skel skel-cards"></span></div>';
    var M = window.LE && LE.modules;
    if (!M) { host.innerHTML = '<p class="sx-note">Stock photos are not available in this build.</p>'; return null; }
    M.need('stockui').then(function () { if (host.isConnected && window.LEStudioStock) LEStudioStock.render(c, host, opts); },
      function () { if (host.isConnected) host.innerHTML = '<p class="sx-note">Stock photos did not download. Check your connection and try again.</p>'; });
    return null;
  }
  function openStockPick(c) {
    var host = document.createElement('div');
    var body = c.openModal('Stock photos', host);
    var card = body && body.parentElement;
    if (card) card.classList.add('sx-rep-card');
    renderStock(c, host, { mode: 'pick', onPick: function (id) {
      if (build.pick.indexOf(id) < 0) build.pick.push(id);
      c.toast(build.pick.length + ' photo' + (build.pick.length === 1 ? '' : 's') + ' selected');
      c.renderPanel(true);
    } });
  }

  /* ---------- Replace sheet ---------- */
  function renderReplaceSheet(c, host) {
    host.innerHTML = '';
    var root = c.h('<div class="sx-rep-root"></div>');
    host.appendChild(root);
    var tabs = c.h('<div class="sx-rep-tabs" role="tablist"></div>');
    var body = c.h('<div class="sx-rep-body"></div>');
    root.appendChild(tabs);
    root.appendChild(body);
    function paintTabs() {
      tabs.innerHTML = '';
      [['uploads', 'Uploads'], ['device', 'This device'], ['stock', 'Stock photos']].forEach(function (pair) {
        var b = c.h('<button type="button" role="tab" aria-selected="' + (repTab === pair[0]) + '">' + pair[1] + '</button>');
        b.onclick = function () { repTab = pair[0]; paintTabs(); paint(); };
        tabs.appendChild(b);
      });
    }
    function useUpload(id) { c.replaceImage(id).then(function (meta2) { if (meta2) c.closeModal(); }); }
    function paintUploads() {
      body.innerHTML = '';
      var mine = uploadIds(c).reverse();   /* the latest first */
      var g = c.h('<div class="sx-rep-grid"></div>');
      mine.forEach(function (id) {
        var name = (c.S.project.assets[id] && c.S.project.assets[id].name) || 'Photo';
        var b = c.h('<button type="button" class="sx-thumb" aria-label="Use ' + c.esc(name) + '"><img alt=""></button>');
        c.thumbUrl(id).then(function (u) { if (u) b.querySelector('img').src = u; });
        b.onclick = function () { useUpload(id); };
        g.appendChild(b);
      });
      if (mine.length) body.appendChild(g);
      var all = c.h('<div class="sx-rep-grid sx-rep-all"></div>');
      var sub = c.h('<h3 class="sx-sub">Other photos on this device</h3>');
      body.appendChild(sub);
      body.appendChild(all);
      LE.project.assets().then(function (list) {
        list = (list || []).filter(function (a) { return mine.indexOf(a.id) < 0 && pickable(c, a); });
        if (!list.length) {
          sub.remove();
          if (!mine.length) body.appendChild(c.ui.empty('No uploads yet', 'Choose a photo from this device, or search stock.', [{ label: 'This device', gold: true, fn: function () { repTab = 'device'; paintTabs(); paint(); } }]));
          return;
        }
        list.slice(0, 60).forEach(function (a) {
          var b = c.h('<button type="button" class="sx-thumb" aria-label="Use ' + c.esc(a.name || 'photo') + '"><img alt=""></button>');
          c.thumbUrl(a.id).then(function (u) { if (u) b.querySelector('img').src = u; });
          b.onclick = function () { useUpload(a.id); };
          all.appendChild(b);
        });
      }).catch(function () {});
    }
    function paintDevice() {
      body.innerHTML = '';
      var box = c.h('<div class="sx-rep-device"><p>The frame, mask, border, rotation and shadow stay. Only the picture changes.</p><button type="button" class="btn btn-gold sx-block">Choose a photo</button><input type="file" accept="image/*" hidden></div>');
      var input = box.querySelector('input');
      box.querySelector('button').onclick = function () { input.click(); };
      input.onchange = function () {
        var file = input.files && input.files[0];
        input.value = '';
        if (file) c.replaceImage(file).then(function (meta2) { if (meta2) c.closeModal(); });
      };
      body.appendChild(box);
    }
    function paint() {
      if (repTab === 'device') return paintDevice();
      if (repTab === 'stock') { body.innerHTML = ''; renderStock(c, body, { mode: 'replace' }); return; }
      paintUploads();
    }
    paintTabs();
    paint();
    var t = 0;
    window.addEventListener('le-photos', function on(e) {
      if (!root.isConnected) { window.removeEventListener('le-photos', on); return; }
      if (repTab !== 'uploads' || !e.detail || !(e.detail.id || e.detail.removed)) return;
      clearTimeout(t);
      t = setTimeout(function () { if (root.isConnected && repTab === 'uploads') paintUploads(); }, 60);
    });
  }
  function openReplace(c) {
    var l = c.one();
    if (!l || l.type !== 'image') { c.toast('Select a photo to replace.'); return; }
    repTab = uploadIds(c).length ? 'uploads' : 'device';
    var host = document.createElement('div');
    var sheet = c.openModal(l.src ? 'Replace photo' : 'Add a photo', host);
    var card = sheet && sheet.parentElement;
    if (card) card.classList.add('sx-rep-card');
    renderReplaceSheet(c, host);
  }

  /* ---------- Attribution and credits ---------- */
  function sourceOf(c, src) {
    if (!src) return null;
    var a = (c.S.project && c.S.project.assets[src]) || (c.mem[src] && c.mem[src].meta) || null;
    var s = a && a.source;
    if (!s || typeof s !== 'object') return null;
    if (!s.photographer && !s.attribution && !s.license) return null;
    return s;
  }
  function svgSource(l) {
    var s = l && l.type === 'svg' ? l.source : null;
    return s && typeof s === 'object' && (s.photographer || s.attribution || s.license) ? s : null;
  }
  function safeUrl(u) { return typeof u === 'string' && /^https?:\/\/[^\s<>"']+$/i.test(u) ? u : ''; }
  function providerName(id) {
    var p = provider(id);
    if (p) return p.name;
    if (id === 'pool') return 'JustEdit samples';
    return nice(id || '');
  }
  function creditText(s) {
    var line = s.attribution || ((s.photographer ? 'Photo by ' + s.photographer : 'Photo') + (s.provider && s.provider !== 'pool' ? ' on ' + providerName(s.provider) : '') + (s.license ? ' (' + s.license + ')' : ''));
    var url = safeUrl(s.pageUrl);
    if (url && line.indexOf(url) < 0) line += ' ' + url;
    return line;
  }
  function allCredits(c) {
    if (!c.S.project) return [];
    try { c.syncProject(); } catch (e) {}
    var seen = {};
    var out = [];
    (c.S.project.pages || []).forEach(function (pg) {
      var srcs = (pg.layers || []).filter(function (l) { return l.type === 'image' && l.src; }).map(function (l) { return l.src; });
      if (pg.background && pg.background.src) srcs.push(pg.background.src);
      srcs.forEach(function (src) {
        if (seen[src]) return;
        seen[src] = 1;
        var s = sourceOf(c, src);
        if (s) out.push({ src: src, source: s, text: creditText(s) });
      });
      /* SVG layers from an online library (vectors, icons) carry their credit on the layer itself. */
      (pg.layers || []).forEach(function (l) {
        var s = svgSource(l);
        if (!s) return;
        var key = 'svg|' + (s.pageUrl || s.attribution || l.id);
        if (seen[key]) return;
        seen[key] = 1;
        out.push({ src: '', svg: l.svg, source: s, text: creditText(s) });
      });
    });
    return out;
  }
  function copyText(c, text) {
    var done = function () { c.toast('Credits copied'); };
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(done, fallback); return; }
    fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { c.toast('Select the text and copy it.'); }
      ta.remove();
    }
  }
  function openCredits(c) {
    var list = allCredits(c);
    var host = c.h('<div class="sx-credits"></div>');
    if (!list.length) host.appendChild(c.ui.empty('No credits needed', 'Nothing in this design came from stock or the sample pool.', []));
    else {
      host.appendChild(c.h('<p class="sx-note">CC BY and stock licences ask you to credit the photographer when you share. Paste these lines next to your post or under the image.</p>'));
      var ul = c.h('<ol class="sx-credits-list"></ol>');
      list.forEach(function (it) {
        var s = it.source;
        var li = c.h('<li><span class="sx-credits-thumb"><img alt=""></span><span><b></b><small></small></span></li>');
        li.querySelector('b').textContent = s.photographer || providerName(s.provider);
        li.querySelector('small').textContent = [s.license, providerName(s.provider)].filter(Boolean).join(' · ');
        if (it.src) c.thumbUrl(it.src).then(function (u) { if (u) li.querySelector('img').src = u; });
        else if (it.svg) { try { li.querySelector('img').src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(it.svg); } catch (e) {} }
        ul.appendChild(li);
      });
      host.appendChild(ul);
      var text = list.map(function (it) { return it.text; }).join('\n');
      var ta = c.h('<textarea class="sx-input sx-credits-text" readonly rows="4" aria-label="Credits text"></textarea>');
      ta.value = text;
      host.appendChild(ta);
      var cp = c.h('<button type="button" class="btn btn-gold sx-block">' + c.ic('copy') + '<span>Copy credits</span></button>');
      cp.onclick = function () { copyText(c, text); };
      host.appendChild(cp);
    }
    var body = c.openModal('Photo credits', host);
    if (body && body.parentElement) body.parentElement.classList.add('sx-rep-card');
  }
  function placeAttr(c) {
    if (!attrEl) return;
    var l = c.one();
    var s = l && l.type === 'image' && c.S.tool !== 'crop' && !c.S.preview ? sourceOf(c, l.src)
      : l && l.type === 'svg' && !c.S.preview ? svgSource(l) : null;
    if (!s) { attrEl.hidden = true; return; }
    var who = s.photographer ? c.esc(s.photographer) : (l.type === 'svg' ? 'Vector' : 'Photo');
    var whoUrl = safeUrl(s.photographerUrl);
    var pageUrl = safeUrl(s.pageUrl);
    var html = '<span class="sx-attr-txt">' + svg('credit') + '<span>' + (whoUrl ? '<a href="' + c.esc(whoUrl) + '" target="_blank" rel="noopener noreferrer">' + who + '</a>' : who) +
      (s.provider ? ' · ' + (pageUrl ? '<a href="' + c.esc(pageUrl) + '" target="_blank" rel="noopener noreferrer">' + c.esc(providerName(s.provider)) + '</a>' : c.esc(providerName(s.provider))) : '') +
      (s.license ? ' · <em>' + c.esc(s.license) + '</em>' : '') + '</span></span><button type="button" class="sx-attr-btn">Credits</button>';
    attrEl.innerHTML = html;
    attrEl.hidden = false;
    attrEl.querySelector('.sx-attr-btn').onclick = function () { openCredits(c); };
  }

  /* ---------- Canvas chrome: replace chip, empty-cell tap, drops, crop toolbar ---------- */
  function coarse() { return window.matchMedia && window.matchMedia('(pointer: coarse)').matches; }
  /* Zooming reports every wheel and pinch step, twice (the scene and the studio): the chip is placed once per frame
     (placing it reads layout). */
  var chipRaf = 0;
  function placeChipSoon(c) { if (chipRaf) return; chipRaf = requestAnimationFrame(function () { chipRaf = 0; placeChip(c); }); }
  function placeChip(c) {
    if (!chipEl || !c || !c.E) return;
    var show = null, mode = 'hover';
    if (c.S.project && c.S.tool === 'select' && !c.S.preview && !c.S.editing && !c.S.pointer) {
      var cur = c.one();
      if ((c.isPhone() || coarse()) && cur && cur.type === 'image' && cur.slot) { if (!(c.isPhone() && c.S.panel)) { show = cur.id; mode = 'touch'; } }
      else if (hoverId) {
        var hv = c.L(hoverId);
        if (hv && hv.type === 'image' && hv.slot) show = hoverId;
      }
    }
    if (!show) { chipEl.hidden = true; return; }
    var rect = c.scene.screenRect(show);
    var stage = c.E.stage.getBoundingClientRect();
    if (!rect || rect.width < 12 || rect.height < 12) { chipEl.hidden = true; return; }
    var layer = c.L(show);
    chipEl.setAttribute('data-id', show);
    chipEl.setAttribute('data-mode', mode);
    chipEl.querySelector('[data-act="move"]').hidden = mode !== 'touch' || !layer.src;
    chipEl.querySelector('[data-act="replace"] span').textContent = layer.src ? 'Replace' : 'Add photo';
    chipEl.hidden = false;
    var w = chipEl.offsetWidth || 96, h = chipEl.offsetHeight || 32;
    var x = rect.left + rect.width / 2 - stage.left - w / 2;
    /* Centred in the cell (hover and touch alike): clear of the selection handles, the rotate handle and the mini toolbar. */
    var y = rect.top + rect.height / 2 - stage.top - h / 2;
    x = Math.max(8, Math.min(x, stage.width - w - 8));
    y = Math.max(8, Math.min(y, stage.height - h - 8));
    chipEl.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
  }
  function bindChrome(c) {
    if (bound || !c.E || !c.E.stage) return;
    bound = true;
    chipEl = c.h('<div class="sx-rep-chip" hidden role="group" aria-label="Photo cell"><button type="button" data-act="replace">' + c.ic('replace') + '<span>Replace</span></button><button type="button" data-act="move" hidden>' + svg('hand') + '<span>Reframe</span></button></div>');
    c.E.stage.appendChild(chipEl);
    chipEl.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    chipEl.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      var b = e.target.closest('button');
      var id = chipEl.getAttribute('data-id');
      if (!b || !id) return;
      c.scene.select([id]);
      if (b.getAttribute('data-act') === 'move') { chipEl.hidden = true; c.startCrop(id); return; }
      openReplace(c);
    });
    attrEl = c.h('<div class="sx-attr" hidden></div>');
    c.E.stage.appendChild(attrEl);
    if (c.scene && c.scene.on) {
      c.scene.on('hover', function (e) { hoverId = e && e.id; placeChip(c); });
      c.scene.on('zoom', function () { placeChipSoon(c); });
      c.scene.on('tool', function () { setTimeout(function () { placeChip(c); placeAttr(c); }, 0); });
      c.scene.on('slot-swap', function () { c.toast('Photos swapped'); refreshSoon(c); });
    }
    /* A tap on an empty cell opens the picker; drags and double-taps are left to the engine. */
    var down = null;
    c.E.sceneEl.addEventListener('pointerdown', function (e) {
      down = null;
      if (!c.S.project || c.S.tool !== 'select' || e.button > 0) return;
      var pt = c.docPoint(e.clientX, e.clientY);
      var id = pt && c.scene.hitTest(pt.x, pt.y);
      var l = id && c.L(id);
      if (l && l.type === 'image' && l.slot && !l.src) down = { id: id, x: e.clientX, y: e.clientY, t: Date.now() };
    }, true);
    window.addEventListener('pointerup', function (e) {
      var d = down;
      down = null;
      setTimeout(function () { placeChip(c); placeAttr(c); }, 0);
      if (!d || Math.abs(e.clientX - d.x) > 8 || Math.abs(e.clientY - d.y) > 8 || Date.now() - d.t > 600) return;
      setTimeout(function () {
        if (c.S.tool !== 'select') return;
        c.scene.select([d.id]);
        openReplace(c);
      }, 0);
    });
  }
  function slotUnder(c, at) {
    var id = at && c.scene.hitTest(at.x, at.y);
    var l = id && c.L(id);
    /* (a template's photo that fills the page is its background: a drop there adds a picture) */
    return l && l.type === 'image' && l.slot && !(l.src && c.coversPage && c.coversPage(l)) ? l : null;
  }

  hook('init', function (c) { studio = c; bindChrome(c); });
  hook('select', function (c) { placeChip(c); placeAttr(c); });
  hook('zoom', function (c) { placeChipSoon(c); });
  hook('change', function (c) { placeAttr(c); });
  hook('history', function (c) { if (inApp(c) && !sliding) refreshSoon(c); });
  hook('page', function (c) { if (inApp(c)) refreshSoon(c); placeAttr(c); });
  hook('drop', function (c, d) {
    var l = slotUnder(c, d.at);
    if (!l) return false;
    var pics = (d.files || []).filter(function (f) { return !f.type || /^image\//.test(f.type); }), file = pics[0];
    if (!file && !d.asset) return false;
    c.scene.select([l.id]);
    c.replaceImage(file || d.asset).then(function () { if (pics.length > 1) c.addFiles(pics.slice(1), { at: d.at }); });   /* the rest are added */
    return true;
  });
  hook('toolbar', function (c, kind, l) {
    if (kind !== 'crop' || !l || !l.slot) return null;
    function tb(cmd, icon, label, cls) {
      return '<button type="button" class="sx-tb has-text' + (cls ? ' ' + cls : '') + '" data-cmd="' + cmd + '" aria-label="' + c.esc(label) + '" title="' + c.esc(label) + '">' + icon + '<span>' + c.esc(label) + '</span></button>';
    }
    var cell = c.scene._isCollageCell && c.scene._isCollageCell(l);   /* template photo slots also have handles that resize the frame */
    return '<span class="sx-tb-label">' + svg('hand') + (c.isPhone() ? (cell ? 'Drag · pinch' : 'Drag · pinch · handles resize') : (cell ? 'Drag to move · scroll to zoom' : 'Drag to move · scroll to zoom · handles resize')) + '</span>' +
      tb('cellZoom:out', svg('zoomOut'), 'Zoom out') + tb('cellZoom:in', svg('zoomIn'), 'Zoom in') + tb('cellZoom:fit', c.ic('fit'), 'Fill cell');   /* Done and Cancel are on the mode bar */
  });
  CMDS.cellZoom = function (c, arg) {
    var l = c.one();
    if (!l) return;
    c.scene.zoomSlot(l.id, arg === 'in' ? 1.2 : arg === 'out' ? 1 / 1.2 : 0.001);
  };
  CMDS.collageCredits = function (c) { openCredits(c); };

  /* ---------- Public ---------- */
  window.LEStudioCollage = {
    renderApp: renderApp,
    renderCatalog: renderCatalog,
    renderReplaceSheet: renderReplaceSheet,
    renderStock: renderStock,
    applyTemplate: function (c, tpl, opts) { return resolveFull(tpl).then(function (full) { return applyTemplate(c, full, opts); }); },
    openReplace: openReplace,
    openCredits: openCredits,
    credits: function (c) { return allCredits(c || studio).map(function (x) { return x.text; }); },
    createGrid: function (c, ids, opts) { var m = createGrid(c, ids, opts); refreshSoon(c); return m; },
    meta: function (c) { return meta(c || studio); },
    setLayout: function (c, id) { var m = withDefaults(meta(c), c); setLayout(c, m, { id: String(id || '') }); },
    tune: function (c, patch) {
      var m = withDefaults(meta(c), c);
      Object.keys(patch || {}).forEach(function (k) { if (/^(spacing|margin|radius|border|shadow)$/.test(k)) m[k] = patch[k]; });
      commit(c, function () { relayout(c, m); });
    },
    /* Styles: the ones that take n photos, and a switch that keeps photos, edits and history (one undo step). */
    styles: function (n) { return G().stylesFor(n).map(function (s) { return { id: s.id, name: s.name, group: s.group, min: s.min, max: s.max }; }); },
    setStyle: function (c, id) { return switchStyle(c || studio, id); },
    adoptStyle: function (c, id) { adoptAsGrid(c || studio, id); },
    removePhoto: function (c, sid) { removePhoto(c || studio, sid); },
    variants: function (c) { var m = withDefaults(meta(c || studio), c || studio); return G().variantsOf(m.style, m.order.length, pageAr(c || studio), aspectsOf(c || studio, m)); },
    setCount: function (c, n) { setCount(c, withDefaults(meta(c), c), n); },
    setAspect: function (c, id) { setAspect(c, withDefaults(meta(c), c), id); },
    shuffle: function (c) { shufflePhotos(c, orderedIds(c, meta(c))); },
    reapply: function (c) { reapply(c, withDefaults(meta(c), c)); },
    drift: function (c) { return drift(c, meta(c)); }
  };
})();

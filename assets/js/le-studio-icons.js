/* JustEdit studio icons (docs/HANDOFF.md "withicons data", docs/PANEL-UX.md "Icons"). Elements → Icons: a quick style strip
   and a grouped style picker, recently used, popular, a row per category with See all (drill-in pages), Lucide and Phosphor;
   a typo-tolerant search (this style, the same icons in other styles, Lucide, Phosphor, emoji); a larger preview on hover;
   colour and line weight for selected icons; and the style switcher: select icons, see THAT icon in all 34 styles,
   hover or arrow through them to preview on the canvas, click or Enter to apply as one undo step, Esc to go back. It works
   for several icons, for every icon on the page, for Lucide and Phosphor icons that have a withicons twin, and for
   swapping to another icon in the same style. Colours, palettes, offline packs, swap, tint. Loaded on demand. */
(function () {
  'use strict';
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var LE = window.LE;
  var U = P._u;
  var H = P._hooks = P._hooks || {};
  var CMDS = P._cmds = P._cmds || {};
  function hook(n, f) { (H[n] = H[n] || []).push(f); }
  function has(fn) { return !!(LE.assets && typeof LE.assets[fn] === 'function'); }
  function COL() { return window.LEStudioColor; }

  var GROUPS = [['', 'All'], ['essentials', 'Essentials'], ['product', 'Product'], ['3d-glass', '3D & glass'], ['playful', 'Playful'], ['artistic', 'Artistic'], ['holidays', 'Holidays']];
  /* Keep in step with POPULAR in scripts/build-withicons-across.js (one file holds these in every style). */
  var POPULAR = ['heart', 'star', 'home', 'camera', 'gift', 'sun', 'coffee', 'rocket', 'crown', 'sparkles', 'shopping-bag', 'map-pin'];
  var HERO = 'gift';
  var MONO_DEFAULT = '#17131f';
  var LIGHT_PACK = 1600000;   /* a style pack this small loads faster than icon-by-icon files */
  var CAT_NAME = { ai: 'AI', 'indian-festivals': 'Indian festivals', 'lunar-new-year': 'Lunar New Year', valentines: 'Valentine’s' };
  function catName(id) { return CAT_NAME[id] || (id.charAt(0).toUpperCase() + id.slice(1)).replace(/-/g, ' '); }
  function label(name) { return String(name || '').replace(/-/g, ' '); }
  function groupName(id) { return (GROUPS.filter(function (g) { return g[0] === id; })[0] || [0, id || ''])[1]; }
  function now() { return window.performance && performance.now ? performance.now() : Date.now(); }

  function ready() {
    if (!LE.assets || !LE.assets.load) return Promise.reject(new Error('no assets'));
    return LE.assets.load('withicons').then(function () {
      if (!has('iconStyles')) throw new Error('styles unavailable');
      var list = LE.assets.iconStyles() || [];
      if (!list.length) throw new Error('styles unavailable');
      STYLES = list;
      return list;
    });
  }
  var STYLES = [];
  function styleById(list, id) { return (list || STYLES).filter(function (s) { return s.id === id; })[0] || null; }
  function palettesFor(styleId) {
    if (!has('iconPalettes')) return [];
    try { return LE.assets.iconPalettes(styleId) || []; } catch (e) { return []; }
  }
  function brandIds() { try { return (LE.assets.iconPalettes() || []).map(function (x) { return x.id; }); } catch (e) { return []; } }
  function prefs(c) {
    var p = c.lsGet('le-studio-wi', null) || {};
    p.style = p.style || 'line';
    p.pal = p.pal || {};
    p.color = p.color || MONO_DEFAULT;
    p.custom = p.custom || {};
    return p;
  }
  function savePrefs(c, p) { c.lsSet('le-studio-wi', p); }
  function optsFor(c, st, p) {
    if (!st) return {};
    if (st.colorful) {
      if (p.custom[st.id] && p.custom[st.id].length) return { colors: p.custom[st.id].slice() };
      return palOpts(palettesFor(st.id), p.pal[st.id] || st.defaultPalette);
    }
    return { color: p.color };
  }
  function palOpts(pals, id) {
    if (!id || id === 'default') return {};
    var pl = pals.filter(function (x) { return x.id === id; })[0];
    return pl && pl.colors && pl.colors.length ? { palette: id, colors: pl.colors.slice() } : { palette: id };
  }
  function iconName(id) { var m = /^withicons:([\w-]+)\/([\w-]+)$/.exec(id || ''); return m ? { style: m[1], name: m[2] } : null; }
  function side(c) { var s = c.studio(); s.icons = s.icons || {}; return s.icons; }
  function lookOf(style, name, o) {
    var m = { style: style, name: name, palette: o.palette || '', color: o.color || null };
    if (o.colors) m.colors = o.colors.slice();
    return m;
  }

  /* ---------- Drawing: parsed markup and object URLs are cached; nothing is parsed twice ---------- */
  var MK = new Map();
  function okey(o) { o = o || {}; return (o.color || '') + '|' + (o.palette || '') + '|' + (o.colors ? o.colors.join(',') : '') + '|' + (o.strokeWidth == null ? '' : o.strokeWidth); }
  function markup(style, name, o) {
    var k = style + '/' + name + '|' + okey(o);
    var hit = MK.get(k);
    if (hit) { MK.delete(k); MK.set(k, hit); return hit; }
    var m = LE.assets.svg('withicons:' + style + '/' + name, o || {});
    if (!m) throw new Error('missing');
    MK.set(k, m);
    if (MK.size > 900) MK.delete(MK.keys().next().value);
    return m;
  }
  var urls = P._urlCache ? P._urlCache('icons', 700) : null;
  var urlMemo = {};
  function urlOf(style, name, o) {
    var key = style + '/' + name + '|' + okey(o);
    var hit = urls ? urls.get(key) : urlMemo[key];
    if (hit) return hit;
    var u = URL.createObjectURL(new Blob([markup(style, name, o)], { type: 'image/svg+xml' }));
    return urls ? urls.set(key, u) : (urlMemo[key] = u);
  }
  function iconUrl(id, o) { var nm = iconName(id); return urlOf(nm.style, nm.name, o); }

  /* ---------- Data: the icon in every style (one small file), or the style's pack ---------- */
  var styleLoading = {};
  function loadStyle(id, onProgress) {
    if (!has('loadStyle')) return Promise.resolve();
    if (!styleLoading[id]) styleLoading[id] = Promise.resolve(LE.assets.loadStyle(id, onProgress)).catch(function (err) { delete styleLoading[id]; throw err; });
    return styleLoading[id];
  }
  function drawable(style, name) { return has('hasIconStyle') ? LE.assets.hasIconStyle(style, name) : false; }
  var acrossOff = false;
  function across(name) {
    if (acrossOff || !has('loadIconAcross')) return Promise.reject(new Error('not available'));
    return Promise.resolve(LE.assets.loadIconAcross(name)).catch(function (err) { if (typeof DecompressionStream !== 'function') acrossOff = true; throw err; });
  }
  function popularAcross() {
    if (acrossOff || !has('loadPopularAcross')) return Promise.reject(new Error('not available'));
    return Promise.resolve(LE.assets.loadPopularAcross());
  }
  function need(style, name) {
    if (drawable(style, name)) return Promise.resolve();
    var st = styleById(null, style);
    if (st && st.bytes && st.bytes <= LIGHT_PACK && !st.loaded) return loadStyle(style);
    return across(name).then(function () { if (!drawable(style, name)) return loadStyle(style); }, function () { return loadStyle(style); });
  }
  /* At most six icon files at a time, so a long grid never floods the connection. */
  var jobs = [], running = 0;
  function queued(fn) {
    return new Promise(function (res, rej) { jobs.push([fn, res, rej]); pump(); });
  }
  function pump() {
    while (running < 6 && jobs.length) {
      var j = jobs.shift();
      running++;
      Promise.resolve().then(j[0]).then(j[1], j[2]).then(function () { running--; pump(); });
    }
  }

  /* ---------- Lucide and Phosphor names → withicons ---------- */
  var PH = {
    house: 'home', 'house-line': 'home', 'house-simple': 'home', 'magnifying-glass': 'search', gear: 'settings', 'gear-six': 'settings', 'gear-fine': 'settings',
    'chat-circle': 'message-circle', 'chat-circle-dots': 'message-circle', chat: 'message-square', 'chat-centered': 'message-square', 'chat-text': 'message-square-text', envelope: 'mail', 'envelope-simple': 'mail', 'envelope-open': 'mail-open',
    airplane: 'plane', 'airplane-tilt': 'plane', 'shopping-cart-simple': 'shopping-cart', 'calendar-blank': 'calendar', 'calendar-check': 'calendar-check', lightning: 'zap', fire: 'flame',
    smiley: 'smile', 'smiley-sad': 'frown', sparkle: 'sparkles', 'share-network': 'share-2', 'wifi-high': 'wifi', 'battery-full': 'battery-full', mountains: 'mountain', tree: 'tree-pine', 'tree-evergreen': 'tree-pine',
    storefront: 'store', bicycle: 'bike', barbell: 'dumbbell', handbag: 'shopping-bag', bag: 'shopping-bag', 'bag-simple': 'shopping-bag', 'download-simple': 'download', 'upload-simple': 'upload',
    'pencil-simple': 'pencil', 'pencil-line': 'pencil-line', 'lock-simple': 'lock', 'lock-key': 'lock-keyhole', 'lock-open': 'lock-open', 'trash-simple': 'trash', 'user-circle': 'circle-user', 'users-three': 'users',
    'map-pin-line': 'map-pin', 'map-trifold': 'map', 'image-square': 'image', images: 'images', 'video-camera': 'video', 'film-strip': 'film', 'music-note': 'music', 'music-notes': 'music', microphone: 'mic',
    'game-controller': 'gamepad-2', 'paint-brush': 'paintbrush', 'paint-bucket': 'paint-bucket', 'credit-card': 'credit-card', money: 'banknote', 'currency-dollar': 'dollar-sign', 'chart-line': 'chart-line',
    'chart-bar': 'chart-bar', 'chart-pie': 'chart-pie', 'thumbs-up': 'thumbs-up', 'thumbs-down': 'thumbs-down', 'x-circle': 'circle-x', 'check-circle': 'circle-check', 'plus-circle': 'circle-plus', 'minus-circle': 'circle-minus',
    'warning-circle': 'circle-alert', warning: 'triangle-alert', info: 'info', question: 'circle-help', 'arrow-clockwise': 'rotate-cw', 'arrow-counter-clockwise': 'rotate-ccw', 'arrows-clockwise': 'refresh-cw',
    'cloud-sun': 'cloud-sun', 'cloud-rain': 'cloud-rain', 'sun-dim': 'sun-dim', 'moon-stars': 'moon-star', 'paper-plane-tilt': 'send', 'paper-plane': 'send', 'bell-ringing': 'bell-ring', 'bell-slash': 'bell-off',
    'eye-slash': 'eye-off', 'heart-straight': 'heart', 'star-four': 'sparkle', 'book-open': 'book-open', books: 'library', 'graduation-cap': 'graduation-cap', 'first-aid': 'cross', pill: 'pill', 'coffee-bean': 'coffee',
    'fork-knife': 'utensils', 'wine-glass': 'wine', 'beer-bottle': 'beer', 'ice-cream': 'ice-cream-cone', 'cooking-pot': 'cooking-pot', 'globe-hemisphere-west': 'globe', 'globe-simple': 'globe', 'compass': 'compass',
    'phone-call': 'phone-call', 'device-mobile': 'smartphone', laptop: 'laptop', desktop: 'monitor', 'television-simple': 'tv', television: 'tv', 'printer': 'printer', 'cloud-arrow-up': 'cloud-upload', 'cloud-arrow-down': 'cloud-download'
  };
  function wiName(set, name) {
    if (!has('withiconsHas')) return null;
    var hasIt = LE.assets.withiconsHas;
    var tries = [name];
    if (set === 'lucide') {
      tries.push(name.replace(/-\d+$/, ''));
      var m = /^(.+)-(circle|square)$/.exec(name);
      if (m) tries.push(m[2] + '-' + m[1]);
    } else {
      var base = name.replace(/-(fill|bold|duotone|light|thin|regular)$/, '');
      tries.push(base);
      if (PH[base]) tries.push(PH[base]);
      var plain = base.replace(/-simple$|-line$|-straight$|-bold$/, '');
      tries.push(plain);
      if (PH[plain]) tries.push(PH[plain]);
      tries.push(plain.replace(/-slash$/, '-off'));
      var mm = /^(.+)-(circle|square)$/.exec(plain);
      if (mm) tries.push(mm[2] + '-' + mm[1]);
    }
    for (var i = 0; i < tries.length; i++) if (tries[i] && hasIt(tries[i])) return tries[i];
    return null;
  }
  P._wiName = wiName;   /* for tests and the agent bridge */

  /* ---------- Targets: the icons a switch applies to ---------- */
  function isIcon(l) { return !!l && l.type === 'svg' && /^(withicons|lucide|phosphor|ph):/.test(l.assetId || ''); }
  function srcOf(c, l) {
    var id = l.assetId || '';
    var set = id.split(':')[0];
    var rest = id.slice(set.length + 1);
    if (set === 'withicons') {
      var nm = iconName(id) || { style: 'line', name: rest };
      var m = side(c)[l.id];
      return { set: 'withicons', style: nm.style, name: nm.name, wi: nm.name, look: m && m.style === nm.style && m.name === nm.name ? m : null };
    }
    if (set === 'ph') set = 'phosphor';
    return { set: set, name: rest, wi: wiName(set, rest), color: l.color || null };
  }
  function lookFor(c, src, st, p) {
    var look = src.look;
    if (!st.colorful) return { color: (look && look.color) || (src.set !== 'withicons' && src.color) || p.color || MONO_DEFAULT };
    if (look && look.colors && look.colors.length && !look.palette) return { colors: look.colors.slice() };
    if (look && look.palette && brandIds().indexOf(look.palette) >= 0) return palOpts(palettesFor(st.id), look.palette);
    return optsFor(c, st, p);
  }
  function pageIcons(c) { return c.scene.layers().filter(isIcon); }
  function selIcons(c) { return c.sel().map(c.L).filter(isIcon); }
  function selKey(c) { return selIcons(c).map(function (l) { return l.id; }).join(','); }

  /* A plan: what each target becomes. Layers whose data is not here yet, or that have no withicons twin, are left out. */
  function planFor(c, layers, fn) {
    var out = [];
    layers.forEach(function (l) {
      /* While previewing, plan from how the icon really is, not from the preview on the canvas. */
      if (PV && PV.orig[l.id]) l = Object.assign({}, l, PV.orig[l.id]);
      var x = fn(l, srcOf(c, l));
      if (x) out.push(x);
    });
    return out;
  }
  function stylePlan(c, layers, styleId, p) {
    var st = styleById(null, styleId);
    if (!st) return [];
    return planFor(c, layers, function (l, src) {
      if (!src.wi || !drawable(styleId, src.wi)) return null;
      if (src.set === 'withicons' && src.style === styleId) return null;
      var o = lookFor(c, src, st, p);
      var m;
      try { m = markup(styleId, src.wi, o); } catch (e) { return null; }
      var patch = { assetId: 'withicons:' + styleId + '/' + src.wi, svg: m };
      if (l.color != null) patch.color = null;
      if (l.strokeWidth != null) patch.strokeWidth = null;
      return { id: l.id, patch: patch, look: lookOf(styleId, src.wi, o), from: src, pic: picOf(styleId, src.wi, o) };
    });
  }
  function swapPlan(c, layers, name, fallbackStyle, p) {
    return planFor(c, layers, function (l, src) {
      var styleId = src.set === 'withicons' ? src.style : fallbackStyle;
      var st = styleById(null, styleId);
      if (!st || !drawable(styleId, name)) return null;
      if (src.set === 'withicons' && src.wi === name) return null;
      var o = lookFor(c, src, st, p);
      var m;
      try { m = markup(styleId, name, o); } catch (e) { return null; }
      var patch = { assetId: 'withicons:' + styleId + '/' + name, svg: m, name: label(name).slice(0, 40) };
      if (l.color != null) patch.color = null;
      if (l.strokeWidth != null) patch.strokeWidth = null;
      return { id: l.id, patch: patch, look: lookOf(styleId, name, o), from: src, pic: picOf(styleId, name, o) };
    });
  }

  /* ---------- Decoded pictures: the canvas shows a preview on the very next frame ----------
     Every style tile's picture is decoded ahead of time. A preview hands the matching picture to the scene's picture cache
     (same key the scene would compute), so nothing waits for a fresh raster; the scene's own raster replaces it a moment later. */
  var DEC = new Map();
  function picture(u) {
    var im = DEC.get(u);
    if (!im) {
      im = new Image();
      im.decoding = 'async';
      im.src = u;
      DEC.set(u, im);
      if (DEC.size > 900) DEC.delete(DEC.keys().next().value);
    }
    return im;
  }
  function picOf(style, name, o) { try { return picture(urlOf(style, name, o)); } catch (e) { return null; } }
  function prime(c, id, im) {
    var sc = c.scene, l = c.L(id);
    if (!im || !l || !im.complete || !im.naturalWidth || !sc._svgCache || !sc._svgKey) return;
    sc._svgCache[id] = { key: sc._svgKey(l, 2), image: im };
  }

  /* ---------- Live preview on the canvas: no undo step, nothing saved, until it is applied ---------- */
  var PV = null;
  var ORIG = {};   /* layer id → what a Lucide or Phosphor icon was before its first switch (this session) */
  function snap(l) { return { assetId: l.assetId, svg: l.svg, color: l.color == null ? null : l.color, strokeWidth: l.strokeWidth == null ? null : l.strokeWidth, name: l.name }; }
  function restore(c, orig, pics) {
    var sc = c.scene;
    sc._live(function () {
      Object.keys(orig).forEach(function (id) {
        if (!c.L(id)) return;
        sc._patch(id, orig[id]);
        /* The picture it had before the preview is still right: no fresh raster, no flash on Esc. */
        if (pics && pics[id] && sc._svgCache && sc._svgKey && pics[id].key === sc._svgKey(c.L(id), 2)) sc._svgCache[id] = pics[id];
      });
    });
  }
  function preview(c, plan) {
    if (!plan.length) { endPreview(c); return; }
    var sc = c.scene;
    if (!sc._live || !sc._patch) return;
    var t0 = now();
    if (!PV) PV = { orig: {}, pics: {} };
    c.S.silent = true;
    var ids = {};
    plan.forEach(function (x) { ids[x.id] = 1; });
    var pv = PV;
    sc._live(function () {
      Object.keys(pv.orig).forEach(function (id) {
        if (ids[id] || !c.L(id)) return;
        sc._patch(id, pv.orig[id]);
        if (pv.pics[id]) sc._svgCache[id] = pv.pics[id];
      });
      plan.forEach(function (x) {
        var l = c.L(x.id);
        if (!l) return;
        if (!pv.orig[x.id]) { pv.orig[x.id] = snap(l); if (sc._svgCache && sc._svgCache[x.id]) pv.pics[x.id] = sc._svgCache[x.id]; }
        sc._patch(x.id, x.patch);
        prime(c, x.id, x.pic);
      });
    });
    track(c, plan[0].id, t0, 'preview');
  }
  function endPreview(c) {
    if (!PV) return false;
    var pv = PV;
    PV = null;
    try { restore(c, pv.orig, pv.pics); } finally { c.S.silent = false; }
    return true;
  }
  function commit(c, plan, what) {
    if (PV) { var pv = PV; PV = null; try { restore(c, pv.orig, pv.pics); } catch (e) {} }
    c.S.silent = false;
    if (!plan.length) return 0;
    var t0 = now();
    var key = c.gesture();
    var map = side(c);
    plan.forEach(function (x) {
      var l = c.L(x.id);
      if (!l) return;
      if (x.from && x.from.set !== 'withicons' && !ORIG[x.id]) ORIG[x.id] = snap(l);
      c.patch(x.id, x.patch, key);
      prime(c, x.id, x.pic);
      if (x.look) map[x.id] = x.look;
    });
    if (c.scene._endHist) c.scene._endHist();
    track(c, plan[0].id, t0, 'commit');
    if (c.renderToolbar) setTimeout(function () { c.renderToolbar(); }, 0);
    return plan.length;
  }
  /* Timings for the record (tests read them): from the event to the new picture being ready to paint. */
  var PERF = P._iconPerf = { preview: [], commit: [] };
  function track(c, id, t0, kind) {
    var sc = c.scene, tries = 0;
    function check() {
      var l = c.L(id), hit = sc._svgCache && sc._svgCache[id];
      if (l && hit && sc._svgKey && hit.key === sc._svgKey(l, 2)) {
        requestAnimationFrame(function () { var a = PERF[kind]; a.push(Math.round(now() - t0)); if (a.length > 40) a.shift(); });
        return;
      }
      if (++tries < 180) requestAnimationFrame(check);
    }
    requestAnimationFrame(check);
  }

  /* ---------- Elements › Icons ----------
     The sticky region carries the search and a quick style strip (current style first, then the ones used lately, then the
     rest; "All 34" opens the style picker page). The body: Recently used · Popular · one row per category with "See all"
     (a drill-in page, LE.pk.drill) · Lucide and Phosphor. A search lists the current style first, then the same icons in
     other styles, then Lucide, Phosphor and emoji, each with a count and See all. Typo-tolerant, with synonyms. */
  var lastKey = null, justAdded = null, liveQuery = null;
  var STYLE_GROUPS = [
    ['mono', 'Line & solid', ['line', 'solid', 'duo', 'gloss']],
    ['drawn', 'Hand-drawn & illustrated', ['sketch', 'engrave', 'blueprint', 'anime', 'gothic']],
    ['flat', 'Flat colour', ['suite', 'pastel', 'bauhaus', 'retro', 'brutal', 'pixel']],
    ['3d', '3D & glass', ['soft-3d', 'clay', 'glass', 'liquid', 'chrome', 'luxe', 'skeuo']],
    ['tiles', 'App tiles', ['bento', 'dock']],
    ['cute', 'Cute & crafted', ['kawaii', 'sticker', 'plush', 'coquette']],
    ['holidays', 'Holidays', ['christmas', 'halloween', 'valentine', 'lunar-new-year', 'utsav', 'rangoli']]
  ];
  var SAMPLE = ['heart', 'star', 'camera', 'coffee'];   /* all in POPULAR, so the one popular file draws every picker card */
  var CHIP_ICON = 'star';
  var OTHER_DEFAULT = ['solid', 'duo', 'clay', 'sticker', 'glass', 'soft-3d', 'pastel', 'sketch'];
  var CAT_ORDER = ['communication', 'commerce', 'food', 'travel', 'weather', 'nature', 'media', 'home', 'devices', 'users', 'arrows', 'actions', 'files', 'charts', 'time', 'maps', 'education', 'health', 'sports', 'security', 'status', 'objects', 'text', 'layout', 'navigation', 'development', 'avatars', 'ai', 'christmas', 'halloween', 'valentines', 'lunar-new-year', 'indian-festivals'];
  var PACKS = [['lucide', 'Lucide', 'Line icons that take any colour'], ['phosphor', 'Phosphor', 'Icons in six weights'], ['emoji', 'Emoji', 'Full-colour emoji']];
  var GRID_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/></svg>';
  function fmtN(n) { return Number(n || 0).toLocaleString('en'); }
  function curStyle(c, list) { return styleById(list, prefs(c).style) || list[0]; }
  function groupedStyles(list) {
    var used = {}, out = [];
    STYLE_GROUPS.forEach(function (g) {
      var items = g[2].map(function (id) { return styleById(list, id); }).filter(Boolean);
      items.forEach(function (s) { used[s.id] = 1; });
      if (items.length) out.push({ id: g[0], title: g[1], items: items });
    });
    var rest = list.filter(function (s) { return !used[s.id]; });
    if (rest.length) out.push({ id: 'more', title: 'More styles', items: rest });
    return out;
  }
  /* Every view that depends on the style or the colour for new icons redraws itself through this registry. */
  var VIEWS = [];
  function onRestyle(node, fn) {
    if (VIEWS.length > 40) VIEWS = VIEWS.filter(function (v) { return v.node.isConnected; });
    VIEWS.push({ node: node, fn: fn });
  }
  function restyled(kind) {
    VIEWS = VIEWS.filter(function (v) { return v.node.isConnected; });
    VIEWS.slice().forEach(function (v) { try { v.fn(kind); } catch (e) { if (window.console) console.error(e); } });
  }
  function setStyle(c, s) {
    var p = prefs(c);
    if (p.style === s.id) return;
    p.recentStyles = [p.style].concat((p.recentStyles || []).filter(function (x) { return x !== p.style && x !== s.id; })).slice(0, 6);
    p.style = s.id;
    savePrefs(c, p);
    restyled('style');
  }
  function drill(c, page) {
    var pk = LE.pk;
    if (!pk || !pk.drill || !c.E || !c.E.panelBody) return null;
    hidePeek();
    return pk.drill(c.E.panelBody, page);
  }

  P._withIcons = function (c, host) {
    endPreview(c);
    liveQuery = null;
    lastKey = selKey(c);
    var wrap = c.h('<div class="sx-wi"><div class="sx-wi-skel">' + new Array(9).join('<i class="sx-skel"></i>') + '</div></div>');
    host.appendChild(wrap);
    peekWire(c);
    ready().then(function (list) {
      wrap.innerHTML = '';
      var po = c.S.panelOpts;
      var sel = selIcons(c);
      if (sel.length && po.wiMode !== 'browse') switcher(c, wrap, list, sel);
      browse(c, wrap, list, !!(sel.length && po.wiMode !== 'browse'));
      if (po.wiFocus) {
        po.wiFocus = false;
        requestAnimationFrame(function () {
          var t = wrap.querySelector('.sx-wis-t[tabindex="0"]');
          var pb = c.E && c.E.panelBody;
          if (!t || !pb) return;
          if (!(c.isPhone && c.isPhone())) try { t.focus({ preventScroll: true }); } catch (e) {}
          pb.scrollTop = 0;
          var g = t.parentNode;
          if (getComputedStyle(g).display === 'flex') setTimeout(function () { g.scrollLeft = Math.max(0, t.offsetLeft - (g.clientWidth - t.offsetWidth) / 2); }, 60);
          else if (!(c.isPhone && c.isPhone())) {
            var r = t.getBoundingClientRect(), pr = pb.getBoundingClientRect();
            if (r.bottom > pr.bottom - 12) pb.scrollTop += r.bottom - pr.bottom + 24;
          }
        });
      }
    }).catch(function (err) {
      if (window.console && err && err.message !== 'styles unavailable' && err.message !== 'no assets') console.error(err);
      wrap.innerHTML = '';
      wrap.appendChild(c.ui.empty('Icon styles are installing', 'The 34 icon styles will appear here once they finish downloading. Lucide and Phosphor work right now.', []));
      packSections(c, wrap, null);
    });
  };
  /* The Elements search box types into this while the Icons tab is open. */
  P._wiQuery = function (c, q) {
    if (!liveQuery || (c.E && c.E.panelBody && c.E.panelBody.querySelector('.sx-wis'))) return false;
    liveQuery(q);
    return true;
  };

  function browse(c, wrap, list, compact) {
    var po = c.S.panelOpts;
    var pb = c.E && c.E.panelBody;
    var bar = pb && pb.querySelector(':scope > .pk-page.is-top > .sx-sticky.is-icons, :scope > .sx-sticky.is-icons');
    if (bar) [].forEach.call(bar.querySelectorAll('.sx-wi-qs'), function (n) { n.remove(); });
    styleStrip(c, bar || wrap, list);
    var main = c.h('<div class="sx-wi-main"></div>');
    wrap.appendChild(main);
    function placeholder() {
      var input = pb && (pb.querySelector(':scope > .pk-page > .sx-sticky.is-icons .sx-search input') || pb.querySelector(':scope > .sx-sticky .sx-search input'));
      var st = curStyle(c, list);
      if (input) input.placeholder = 'Search ' + fmtN(st.count || 1000) + ' ' + st.name + ' icons';
    }
    function draw() {
      main.innerHTML = '';
      var q = String(po.wiQ || '').trim();
      wrap.classList.toggle('is-search', !!q);
      if (q) searchView(c, main, list, q);
      else home(c, main, list, compact);
    }
    liveQuery = function (q) { po.wiQ = q; draw(); };
    onRestyle(main, function () { placeholder(); draw(); });
    placeholder();
    draw();

    /* Secondary groups wait in folds. */
    var extra = c.h('<div class="sx-wi-extra"></div>');
    wrap.appendChild(extra);
    var fcol = P._fold(c, 'Colour for new icons', 'icons.color', { help: 'icons.color' });
    fcol.setAttribute('data-le-count', '0');
    extra.appendChild(fcol);
    var colorBody = fcol.querySelector('.sx-sec-body');
    function paintColour() { colorRow(c, colorBody, curStyle(c, list), prefs(c), function () { restyled('colour'); }); }
    onRestyle(colorBody, paintColour);
    paintColour();
    var foff = P._fold(c, 'Use offline', 'icons.offline', { help: 'icons.offline' });
    foff.setAttribute('data-le-count', '0');
    extra.appendChild(foff);
    var ob = foff.querySelector('.sx-sec-body');
    ob.appendChild(U.note(c, 'Styles download the first time you use them and stay on this device. Save them all to design with no connection.', 'is-muted'));
    var offBtn = c.h('<button type="button" class="btn btn-ghost btn-sm" data-le-help="icons.offline">' + c.ic('cloudOff') + '<span>Manage offline styles</span></button>');
    offBtn.onclick = function () { offlineModal(c, list); };
    ob.appendChild(offBtn);
    rowWatch(c);
  }

  /* ---------- The quick style strip (sticky) and the style picker page ---------- */
  function styleStrip(c, host, list) {
    var p = prefs(c), cur = curStyle(c, list);
    var box = c.h('<div class="sx-wi-qs"><div class="sx-wi-qs-row" role="listbox" aria-label="Icon style" aria-orientation="horizontal"></div>' +
      '<button type="button" class="sx-wi-qs-all" data-le-help="icons.picker" data-le-help-at="none" aria-label="See all ' + list.length + ' icon styles" title="All ' + list.length + ' styles">' + GRID_SVG + '<span>' + list.length + '</span></button></div>');
    var row = box.querySelector('.sx-wi-qs-row');
    var order = [cur.id].concat(p.recentStyles || []), seen = {};
    groupedStyles(list).forEach(function (g) { g.items.forEach(function (s) { order.push(s.id); }); });
    order.forEach(function (id) {
      var s = styleById(list, id);
      if (!s || seen[s.id]) return;
      seen[s.id] = 1;
      var on = s.id === cur.id;
      var b = c.h('<button type="button" class="sx-wi-st" role="option" data-id="' + c.esc(s.id) + '" aria-selected="' + on + '" tabindex="' + (on ? 0 : -1) + '" data-le-help="icons.style.' + c.esc(s.id) + '" data-le-help-at="none" aria-label="' + c.esc(s.name + ' style') + '"><span class="sx-wi-st-art"><img alt=""><i class="sx-skel" aria-hidden="true"></i></span><b>' + c.esc(s.name) + '</b></button>');
      b.onclick = function () { setStyle(c, s); };
      row.appendChild(b);
    });
    roving(row, '.sx-wi-st', null);
    box.querySelector('.sx-wi-qs-all').onclick = function () { openPicker(c, list); };
    function sync() {
      var id = prefs(c).style;
      [].forEach.call(row.children, function (x) { var on = x.getAttribute('data-id') === id; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; });
      var sel = row.querySelector('[aria-selected="true"]');
      if (sel && row.clientWidth) {
        var l = sel.offsetLeft, r = l + sel.offsetWidth;
        if (l < row.scrollLeft + 8) row.scrollLeft = Math.max(0, l - 24);
        else if (r > row.scrollLeft + row.clientWidth - 8) row.scrollLeft = r - row.clientWidth + 24;
      }
    }
    function paint() {
      var pp = prefs(c);
      [].forEach.call(row.children, function (b) {
        var s = styleById(list, b.getAttribute('data-id'));
        if (!drawable(s.id, CHIP_ICON)) return;
        try { b.querySelector('img').src = urlOf(s.id, CHIP_ICON, optsFor(c, s, pp)); b.classList.toggle('is-colorful', !!s.colorful); b.classList.add('is-ready'); } catch (e) { b.classList.add('is-missing'); }
      });
    }
    popularAcross().then(paint, function () {
      /* No icon-in-every-style file (an older browser, or offline): the light packs one at a time. */
      var q = Promise.resolve();
      list.forEach(function (s) { if (s.bytes && s.bytes <= LIGHT_PACK) q = q.then(function () { if (box.isConnected) return loadStyle(s.id).then(paint, function () {}); }); });
    });
    onRestyle(box, function (kind) { if (kind === 'style') sync(); paint(); });
    host.appendChild(box);
    if (window.LE.pk && LE.pk.refresh && c.E && c.E.panelBody) LE.pk.refresh(c.E.panelBody);
    return box;
  }
  function openPicker(c, list) {
    drill(c, { title: 'Icon styles', id: 'icon-styles', render: function (page) {
      var wrap = c.h('<div class="sx-wi sx-wi-picker"><p class="sx-wi-count">Every style has the same 1,000 icons. Pick one for new icons; select icons on the page to restyle them.</p></div>');
      page.appendChild(wrap);
      var lb = c.h('<div class="sx-wi-pk" role="listbox" aria-label="Icon styles"></div>');
      wrap.appendChild(lb);
      var cur = prefs(c).style;
      groupedStyles(list).forEach(function (g) {
        var sec = c.h('<section class="sx-wi-pkg" role="group" data-group="' + c.esc(g.id) + '"><div class="pk-sec-h"><h3></h3><span class="sx-wi-n">' + g.items.length + '</span></div><div class="sx-wi-pkgrid"></div></section>');
        sec.querySelector('h3').textContent = g.title;
        sec.setAttribute('aria-label', g.title);
        var grid = sec.querySelector('.sx-wi-pkgrid');
        g.items.forEach(function (s) {
          var on = s.id === cur;
          var b = c.h('<button type="button" class="sx-wi-sc" role="option" data-id="' + c.esc(s.id) + '" aria-selected="' + on + '" tabindex="' + (on ? 0 : -1) + '" aria-label="' + c.esc(s.name) + '" title="' + c.esc(s.description || s.name) + '"><span class="sx-wi-sc-art">' + new Array(SAMPLE.length + 1).join('<img alt="">') + '<i class="sx-skel" aria-hidden="true"></i></span><span class="sx-wi-sc-t"><b>' + c.esc(s.name) + '</b><small>' + (s.colorful ? 'Colour' : 'One colour') + '</small></span></button>');
          b.onclick = function () {
            [].forEach.call(lb.querySelectorAll('.sx-wi-sc'), function (x) { x.setAttribute('aria-selected', String(x === b)); });
            setStyle(c, s);
            if (LE.pk && LE.pk.back) setTimeout(function () { if (page.isConnected) LE.pk.back(c.E.panelBody); }, reducedMotion() ? 0 : 140);
          };
          grid.appendChild(b);
        });
        lb.appendChild(sec);
      });
      roving(lb, '.sx-wi-sc', null);
      function paint() {
        var pp = prefs(c);
        [].forEach.call(lb.querySelectorAll('.sx-wi-sc'), function (b) {
          var s = styleById(list, b.getAttribute('data-id'));
          var imgs = b.querySelectorAll('img'), ok = 0;
          SAMPLE.forEach(function (n, i) { if (!drawable(s.id, n)) return; try { imgs[i].src = urlOf(s.id, n, optsFor(c, s, pp)); ok++; } catch (e) {} });
          if (ok) { b.classList.toggle('is-colorful', !!s.colorful); b.classList.add('is-ready'); }
        });
      }
      popularAcross().then(paint, function () {
        var q = Promise.resolve();
        list.forEach(function (s) { q = q.then(function () { if (lb.isConnected) return loadStyle(s.id).then(paint, function () {}); }); });
      });
      onRestyle(lb, paint);
      requestAnimationFrame(function () {
        var sel = lb.querySelector('[aria-selected="true"]');
        if (!sel) return;
        try { sel.focus({ preventScroll: true }); } catch (e) {}
        sel.scrollIntoView({ block: 'nearest' });
      });
    } });
  }
  function reducedMotion() { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }

  /* ---------- Sections, grids, rows ---------- */
  function sec(c, host, o) {
    var s = c.h('<section class="pk-sec sx-wi-sec"><div class="pk-sec-h"><h3></h3></div><div class="pk-sec-b"></div></section>');
    var h = s.querySelector('.pk-sec-h');
    s.querySelector('h3').textContent = o.title;
    s.setAttribute('aria-label', o.title);
    if (o.group) s.setAttribute('data-group', o.group);
    if (o.help) s.querySelector('h3').setAttribute('data-le-help', o.help);
    var n = c.h('<span class="sx-wi-n"></span>');
    n.textContent = o.count == null ? '' : typeof o.count === 'number' ? fmtN(o.count) : String(o.count);
    h.appendChild(n);
    if (o.more) moreBtn(c, s, o.more, o.moreLabel);
    host.appendChild(s);
    return s.querySelector('.pk-sec-b');
  }
  function moreBtn(c, s, fn, lab) {
    var h = s.querySelector('.pk-sec-h');
    var m = h.querySelector('.sx-wi-more');
    if (!m) { m = c.h('<button type="button" class="pk-more sx-wi-more">See all</button>'); h.appendChild(m); }
    if (lab) m.setAttribute('aria-label', lab);
    m.onclick = fn;
    return m;
  }
  function setCount(s, n) { var x = s.querySelector('.pk-sec-h .sx-wi-n'); if (x) x.textContent = typeof n === 'number' ? fmtN(n) : String(n); }
  function tileGrid(c, host, st, names, o) {
    o = o || {};
    var p = prefs(c), lo = optsFor(c, st, p);
    var g = c.h('<div class="sx-wi-tiles' + (o.row ? ' is-row' : '') + '" role="group" aria-label="' + c.esc(o.label || st.name + ' icons') + '"></div>');
    names.forEach(function (n, i) {
      var t = addTile(c, st, n, lo, p, o.across);
      if (o.lazy !== false) t.setAttribute('data-lazy', n);
      t.tabIndex = i ? -1 : 0;
      g.appendChild(t);
    });
    host.appendChild(g);
    if (o.lazy !== false) c.ui.lazy(g, function (t) { if (t.__paint) t.__paint(); });
    roving(g, '.sx-tile', null);
    if (o.row) requestAnimationFrame(function () { oneRow(g); });
    return g;
  }
  /* A row shows as many tiles as fit on one line (the rest are hidden, so arrows and Tab never reach them). */
  function oneRow(g) {
    if (!g.isConnected || !g.offsetParent) return;
    var kids = [].slice.call(g.children);
    kids.forEach(function (k) { k.hidden = false; });
    if (!kids.length) return;
    var top = kids[0].offsetTop;
    kids.forEach(function (k) { if (k.offsetTop > top + 2) k.hidden = true; });
    var focus = kids.filter(function (k) { return !k.hidden && k.tabIndex === 0; })[0];
    if (!focus && !kids[0].hidden) kids[0].tabIndex = 0;
  }
  function rowWatch(c) {
    var pb = c.E && c.E.panelBody;
    if (!pb || pb.__wiRows || !window.ResizeObserver) return;
    pb.__wiRows = true;
    var t = 0, w = 0;
    new ResizeObserver(function () {
      if (pb.clientWidth === w) return;
      w = pb.clientWidth;
      cancelAnimationFrame(t);
      t = requestAnimationFrame(function () { [].forEach.call(pb.querySelectorAll('.sx-wi-tiles.is-row'), oneRow); });
    }).observe(pb);
  }
  function countLine(c, host, text) { var n = c.h('<p class="sx-wi-count" role="status"></p>'); n.textContent = text; host.appendChild(n); return n; }

  /* ---------- Home: recently used, popular, categories, other packs ---------- */
  function home(c, host, list, compact) {
    var st = curStyle(c, list);
    if (compact) host.appendChild(c.h('<div class="sx-wi-divider"><span>Add icons</span></div>'));
    recentSec(c, host, list);
    var pop = sec(c, host, { title: 'Popular', group: 'popular', help: 'icons.popular', count: st.name });
    var g = tileGrid(c, pop, st, POPULAR, { lazy: false, label: 'Popular ' + st.name + ' icons' });
    var o = optsFor(c, st, prefs(c));
    var fill = function () { [].forEach.call(g.children, function (t) { paintTile(t, st.id, t.getAttribute('data-name'), o); }); };
    if (POPULAR.every(function (n) { return drawable(st.id, n); })) fill();
    else popularAcross().then(fill, function () { return loadStyle(st.id).then(fill); }).catch(function () { offlineNote(c, pop, st, function () { restyled('style'); }); });
    /* Under the switcher (icons selected) the rows wait until scrolled near, so restyling stays as fast as before. */
    if (!compact) { catRows(c, host, list, st); packSections(c, host, list); return; }
    var more = c.h('<div class="sx-wi-later" aria-hidden="true"></div>');
    host.appendChild(more);
    lazyOnce(more, function () {
      if (!more.isConnected) return;
      var frag = document.createDocumentFragment();
      catRows(c, frag, list, st);
      packSections(c, frag, list);
      host.replaceChild(frag, more);
      [].forEach.call(host.querySelectorAll('.sx-wi-tiles.is-row'), function (g) { requestAnimationFrame(function () { oneRow(g); }); });
    });
  }
  function sortedCats() {
    var all = has('withiconsCategories') ? LE.assets.withiconsCategories() : [];
    var rank = function (id) { var i = CAT_ORDER.indexOf(id); return i < 0 ? 99 : i; };
    return all.slice().sort(function (a, b) { return rank(a.id) - rank(b.id); });
  }
  function catRows(c, host, list, st) {
    sortedCats().forEach(function (ct) {
      var nm = catName(ct.id);
      var b = sec(c, host, { title: nm, count: ct.count, group: 'cat', more: function () { catPage(c, list, ct); }, moreLabel: 'See all ' + ct.count + ' ' + nm + ' icons' });
      b.parentNode.setAttribute('data-cat', ct.id);
      tileGrid(c, b, st, (has('withiconsNames') ? LE.assets.withiconsNames(ct.id) : []).slice(0, 10), { row: true, label: nm + ' icons' });
    });
  }
  function catPage(c, list, ct) {
    var nm = catName(ct.id), q = '', redraw = function () {};
    drill(c, { title: nm, id: 'icons-cat', search: { placeholder: 'Search ' + ct.count + ' ' + nm.toLowerCase() + ' icons', help: 'icons.search.page', onInput: function (v) { q = v; redraw(); } }, render: function (page, api) {
      styleStrip(c, api.sticky(), list);
      var wrap = c.h('<div class="sx-wi sx-wi-page" data-cat="' + c.esc(ct.id) + '"></div>');
      page.appendChild(wrap);
      redraw = function () {
        wrap.innerHTML = '';
        var st = curStyle(c, list);
        var names = has('withiconsNames') ? LE.assets.withiconsNames(ct.id) : [];
        if (q) {
          var inCat = {};
          names.forEach(function (n) { inCat[n] = 1; });
          var r = runSearch('withicons', plan(q), { style: st.id, limit: 1000 });
          names = r.list.map(function (x) { return x.name; }).filter(function (n) { return inCat[n]; });
        }
        if (!names.length) { emptyFor(c, wrap, q, function (w) { if (api.search) api.search.set(w); }); return; }
        countLine(c, wrap, fmtN(names.length) + (names.length === 1 ? ' icon' : ' icons') + ' · ' + st.name);
        tileGrid(c, wrap, st, names, { label: nm + ' icons' });
      };
      onRestyle(wrap, function () { redraw(); });
      redraw();
    } });
  }
  function recentIcons(c) {
    var l = c.lsGet('le-studio-recent-el', []);
    return (Array.isArray(l) ? l : []).filter(function (x) { return x && x.kind === 'svg' && typeof x.id === 'string' && (/^withicons:[\w-]+\/[\w-]+$/.test(x.id) || /^(lucide|phosphor|emoji):[\w-]+$/.test(x.id)); }).slice(0, 12);
  }
  function recentSec(c, host, list) {
    var items = recentIcons(c);
    if (!items.length) return;
    var b = sec(c, host, { title: 'Recently used', group: 'recent', help: 'icons.recent' });
    var g = c.h('<div class="sx-wi-tiles is-row" role="group" aria-label="Recently used icons"></div>');
    var p = prefs(c);
    items.forEach(function (it) {
      var t = null, nm = iconName(it.id);
      if (nm) { var st = styleById(list, nm.style); if (st) t = addTile(c, st, nm.name, optsFor(c, st, p), p, true); }
      else t = packTile(c, it.id);
      if (!t) return;
      t.setAttribute('data-lazy', it.id);
      t.tabIndex = g.children.length ? -1 : 0;
      g.appendChild(t);
    });
    b.appendChild(g);
    c.ui.lazy(g, function (t) { if (t.__paint) t.__paint(); });
    roving(g, '.sx-tile', null);
    requestAnimationFrame(function () { oneRow(g); });
  }
  /* Lucide and Phosphor at the end of the home (a row each, See all → topics and a grid). */
  function packSections(c, host, list) {
    PACKS.slice(0, 2).forEach(function (pk) {
      var b = sec(c, host, { title: pk[1], group: pk[0], help: 'icons.' + pk[0], count: pk[0] === 'lucide' ? '2,100' : '1,800', more: function () { packPage(c, pk); }, moreLabel: 'See all ' + pk[1] + ' icons' });
      var s = b.parentNode;
      s.classList.add('is-pack');
      var g = c.h('<div class="sx-wi-tiles is-row" role="group" aria-label="' + pk[1] + ' icons">' + new Array(9).join('<span class="sx-tile sx-wi-tile is-ghost"><i class="sx-skel"></i></span>') + '</div>');
      b.appendChild(g);
      requestAnimationFrame(function () { oneRow(g); });
      lazyOnce(s, function () {
        LE.assets.load(pk[0]).then(function () {
          if (!g.isConnected) return;
          var ids = (LE.assets.search(pk[0] === 'lucide' ? 'star' : 'heart', { set: pk[0], limit: 4 }) || []).concat(LE.assets.search('home', { set: pk[0], limit: 3 }) || [], LE.assets.search('camera', { set: pk[0], limit: 3 }) || []).map(function (r) { return r.id; });
          g.innerHTML = '';
          packTiles(c, g, ids.filter(function (x, i, a) { return a.indexOf(x) === i; }));
          oneRow(g);
        }, function () { s.hidden = true; });
      });
    });
  }
  function packPage(c, pk) {
    drill(c, { title: pk[1] + ' icons', id: 'icons-pack', render: function (page) {
      var wrap = c.h('<div class="sx-wi sx-wi-page" data-pack="' + pk[0] + '"></div>');
      page.appendChild(wrap);
      wrap.appendChild(U.note(c, pk[2] + '. Select one on the page to change its style.', 'is-muted'));
      iconPack(c, wrap, pk[0]);
    } });
  }
  function lazyOnce(node, fn) {
    if (!('IntersectionObserver' in window)) { fn(); return; }
    var io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); fn(); } }, { rootMargin: '300px 0px' });
    io.observe(node);
  }
  /* A Lucide, Phosphor or emoji tile: same cell as a style tile, click adds, drag drops it where released. */
  function packTile(c, id) {
    var set = id.split(':')[0], name = id.slice(set.length + 1);
    var nice = label(name);
    var t = c.h('<button type="button" class="sx-tile is-icon sx-wi-tile is-pack' + (set === 'emoji' ? ' is-colorful is-emoji' : '') + '" data-id="' + c.esc(id) + '" data-sn="' + (set === 'emoji' ? 'Emoji' : set === 'lucide' ? 'Lucide' : 'Phosphor') + '" aria-label="' + c.esc(nice) + '" title="' + c.esc(nice) + '"><img alt=""><i class="sx-skel" aria-hidden="true"></i></button>');
    t.onclick = function () { LE.assets.load(set).then(function () { c.addSvg(id); }).catch(function () { c.toast('That icon set is not available offline yet.'); }); };
    if (U.draggable) U.draggable(t, { kind: 'svg', id: id });
    t.__paint = function () {
      LE.assets.load(set).then(function () {
        var img = t.querySelector('img');
        img.onload = function () { t.classList.add('is-ready'); };
        img.src = U.svgUrl(id);
      }).catch(function () { t.classList.add('is-missing'); });
    };
    return t;
  }
  function packTiles(c, g, ids) {
    ids.forEach(function (id, i) { var t = packTile(c, id); t.setAttribute('data-lazy', id); t.tabIndex = i ? -1 : 0; g.appendChild(t); });
    c.ui.lazy(g, function (t) { if (t.__paint) t.__paint(); });
    roving(g, '.sx-tile', null);
    return g;
  }

  /* ---------- Search: typo-tolerant, with synonyms ---------- */
  var SYN = {
    house: 'home', love: 'heart', like: 'thumbs up', favorite: 'star', favourite: 'star', fav: 'star', rating: 'star', email: 'mail', envelope: 'mail', letter: 'mail', inbox: 'mail',
    cart: 'shopping cart', trolley: 'shopping cart', basket: 'shopping basket', purse: 'shopping bag', shop: 'store', shopping: 'shopping bag', photo: 'camera', picture: 'image', pic: 'image', img: 'image', gallery: 'images',
    money: 'banknote', cash: 'banknote', pay: 'credit card', payment: 'credit card', card: 'credit card', price: 'tag', sale: 'tag', discount: 'percent', location: 'map pin', place: 'map pin', address: 'map pin', gps: 'navigation', directions: 'navigation',
    bin: 'trash', delete: 'trash', remove: 'trash', rubbish: 'trash', garbage: 'trash', cog: 'settings', gear: 'settings', preferences: 'settings', options: 'settings', person: 'user', profile: 'user', account: 'user', avatar: 'user', people: 'users', team: 'users', group: 'users',
    chat: 'message', comment: 'message', talk: 'message', speech: 'message', bubble: 'message', call: 'phone', telephone: 'phone', mobile: 'smartphone', cellphone: 'smartphone', find: 'search', magnify: 'search', magnifier: 'search', lookup: 'search',
    notification: 'bell', reminder: 'bell', alarm: 'alarm clock', date: 'calendar', schedule: 'calendar', appointment: 'calendar', time: 'clock', watch: 'clock', hour: 'clock', auto: 'car', vehicle: 'car', taxi: 'car', flight: 'plane', airplane: 'plane', aeroplane: 'plane', airport: 'plane', trip: 'luggage', holiday: 'palm tree', vacation: 'palm tree',
    meal: 'utensils', restaurant: 'utensils', eat: 'utensils', dinner: 'utensils', lunch: 'utensils', drink: 'cup', tea: 'cup', cafe: 'coffee', espresso: 'coffee', xmas: 'christmas', tick: 'check', done: 'check', ok: 'check', yes: 'check', close: 'x', cancel: 'x', no: 'x', add: 'plus', new: 'plus',
    edit: 'pencil', write: 'pencil', pen: 'pencil', song: 'music', audio: 'music', sound: 'volume', speaker: 'volume', movie: 'film', cinema: 'film', clip: 'video', sunny: 'sun', summer: 'sun', rainy: 'rain', snowy: 'snow', winter: 'snowflake', fire: 'flame', hot: 'flame', lightning: 'zap', bolt: 'zap', energy: 'zap', electric: 'zap',
    idea: 'lightbulb', bulb: 'lightbulb', secure: 'lock', privacy: 'lock', password: 'lock', safe: 'shield', protect: 'shield', world: 'globe', earth: 'globe', planet: 'globe', internet: 'globe', web: 'globe', website: 'globe', doc: 'file', document: 'file', paper: 'file', page: 'file',
    school: 'graduation cap', study: 'graduation cap', learn: 'graduation cap', education: 'graduation cap', present: 'gift', birthday: 'cake', party: 'party popper', celebrate: 'party popper', celebration: 'party popper', win: 'trophy', winner: 'trophy', award: 'trophy', prize: 'trophy', king: 'crown', queen: 'crown', royal: 'crown',
    launch: 'rocket', startup: 'rocket', growth: 'trending up', graph: 'chart', stats: 'chart', statistics: 'chart', analytics: 'chart', magic: 'sparkles', shine: 'sparkles', puppy: 'dog', kitty: 'cat', kitten: 'cat', plant: 'leaf', eco: 'leaf', green: 'leaf', baby: 'baby', kid: 'baby', child: 'baby',
    doctor: 'stethoscope', medical: 'stethoscope', medicine: 'pill', health: 'heart pulse', fitness: 'dumbbell', gym: 'dumbbell', workout: 'dumbbell', game: 'gamepad', gaming: 'gamepad', share: 'share', social: 'share', link: 'link', chain: 'link', power: 'power', battery: 'battery', wifi: 'wifi', signal: 'wifi',
    tv: 'tv', television: 'tv', computer: 'laptop', pc: 'monitor', screen: 'monitor', save: 'download', upload: 'upload', cloud: 'cloud', weather: 'cloud', night: 'moon', sleep: 'moon', dark: 'moon', bike: 'bike', bicycle: 'bike', run: 'footprints', walk: 'footprints', boat: 'ship', sea: 'waves', ocean: 'waves', beach: 'palm tree'
  };
  var VOCAB = null;
  function vocab() {
    if (VOCAB) return VOCAB;
    var set = {}, list = [];
    var add = function (w) { w = String(w || '').toLowerCase(); if (w.length > 2 && !set[w]) { set[w] = 1; list.push(w); } };
    if (has('withiconsWords')) LE.assets.withiconsWords().forEach(add);
    if (has('withiconsNames')) LE.assets.withiconsNames().forEach(function (n) { n.split('-').forEach(add); });
    var v = { set: set, list: list };
    if (list.length) VOCAB = v;
    return v;
  }
  /* Edit distance with an early exit once every cell of a row is over max. */
  function lev(a, b, max) {
    if (a === b) return 0;
    var prev2 = null, prev = [], cur = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      var low = i;
      for (j = 1; j <= b.length; j++) {
        var cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
        var v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
        if (i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) v = Math.min(v, prev2[j - 2] + 1);   /* a swap of two letters counts once */
        cur[j] = v;
        if (v < low) low = v;
      }
      if (low > max) return max + 1;
      prev2 = prev;
      prev = cur;
    }
    return prev[b.length];
  }
  function inOrder(a, b) { var j = 0; for (var i = 0; i < b.length && j < a.length; i++) if (b.charAt(i) === a.charAt(j)) j++; return j === a.length; }
  function nearest(word, n) {
    var V = vocab(), max = word.length <= 4 ? 1 : 2, best = [];
    V.list.forEach(function (v) {
      if (Math.abs(v.length - word.length) > max) return;
      var d = lev(word, v, max);
      /* Same first letter, and a missed letter (the most common slip: what was typed is in the word, in order) first. */
      if (d <= max) best.push([d + (v.charAt(0) === word.charAt(0) ? 0 : 0.6) + (v.length < word.length ? 0.3 : 0) - (inOrder(word, v) ? 0.4 : 0), v]);
    });
    best.sort(function (a, b) { return a[0] - b[0] || Math.abs(a[1].length - word.length) - Math.abs(b[1].length - word.length) || (a[1] < b[1] ? -1 : 1); });
    return best.slice(0, n).map(function (x) { return x[1]; });
  }
  function known(w) {
    var V = vocab();
    if (!V.list.length || w.length < 3 || V.set[w]) return true;
    for (var i = 0; i < V.list.length; i++) if (V.list[i].indexOf(w) === 0) return true;
    return false;
  }
  /* What to search for: the words as typed, their synonyms, and (only when nothing matches) the nearest spelling. */
  function plan(q) {
    q = String(q || '').toLowerCase().trim().replace(/\s+/g, ' ');
    var words = q.split(/[^a-z0-9]+/).filter(Boolean);
    var fixed = false, fix = [], syn = [];
    words.forEach(function (w) {
      var use = w;
      if (!known(w)) {
        if (/s$/.test(w) && known(w.slice(0, -1))) use = w.slice(0, -1);
        else if (!SYN[w]) { var nn = nearest(w, 1)[0]; if (nn) { use = nn; fixed = true; } }
      }
      fix.push(use);
      syn.push(SYN[w] || SYN[use] || w);
    });
    var alt = syn.join(' ');
    return { q: q, syn: alt && alt !== q ? [alt] : [], fix: fixed ? fix.join(' ') : null };
  }
  function runSearch(set, pl, opts) {
    var out = [], seen = {}, limit = opts.limit || 60;
    function take(term) {
      if (!term || out.length >= limit) return;
      var r = [];
      try { r = LE.assets.search(term, { set: set, style: opts.style, limit: limit }) || []; } catch (e) { r = []; }
      r.forEach(function (x) { if (!seen[x.id]) { seen[x.id] = 1; out.push(x); } });
    }
    /* A word that is in no icon's name or tags is most likely a typo: its nearest spelling leads, what was typed follows
       (so "hart" shows heart first, and still the charts that contain the letters). */
    var fixed = null;
    if (pl.fix) { take(pl.fix); if (out.length) fixed = pl.fix; }
    take(pl.q);
    pl.syn.forEach(take);
    return { list: out.slice(0, limit), fixed: fixed };
  }
  function suggestFor(q) {
    var w = String(q || '').toLowerCase().split(/[^a-z0-9]+/).filter(function (x) { return x.length > 2; }).pop();
    var s = w ? nearest(w, 3) : [];
    ['star', 'heart', 'home', 'gift', 'coffee'].forEach(function (x) { if (s.length < 3 && s.indexOf(x) < 0) s.push(x); });
    return s.slice(0, 3);
  }
  function emptyFor(c, host, q, onSuggest) {
    if (LE.pk && LE.pk.empty) return LE.pk.empty(host, { q: q, suggest: suggestFor(q), onSuggest: onSuggest });
    return host.appendChild(U.note(c, 'Nothing matches “' + q + '”. Try ' + suggestFor(q).join(', ') + '.', 'is-muted'));
  }
  function setQuery(c, w) {
    var inp = c.E && c.E.panelBody && (c.E.panelBody.querySelector(':scope > .pk-page > .sx-sticky.is-icons .sx-search input') || c.E.panelBody.querySelector(':scope > .sx-sticky .sx-search input'));
    if (!inp) return;
    inp.value = w;
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    try { inp.focus({ preventScroll: true }); } catch (e) {}
  }
  function otherStyleIds(c, list, all) {
    var cur = curStyle(c, list).id, seen = {}, out = [];
    seen[cur] = 1;
    (prefs(c).recentStyles || []).concat(OTHER_DEFAULT, list.map(function (s) { return s.id; })).forEach(function (id) { if (!seen[id] && styleById(list, id)) { seen[id] = 1; out.push(id); } });
    return all ? out : out.slice(0, 4);
  }
  function otherRows(c, host, list, names, all) {
    otherStyleIds(c, list, all).forEach(function (id) {
      var s = styleById(list, id);
      var row = c.h('<div class="sx-wi-orow" data-style="' + c.esc(s.id) + '"><div class="sx-wi-orow-h"><b></b><button type="button" class="pk-link sx-wi-use"></button></div></div>');
      row.querySelector('b').textContent = s.name;
      var use = row.querySelector('.sx-wi-use');
      use.textContent = 'Use ' + s.name;
      use.setAttribute('aria-label', 'Use ' + s.name + ' for new icons');
      use.onclick = function () { setStyle(c, s); };
      tileGrid(c, row, s, names.slice(0, 8), { row: true, across: true, label: s.name + ' icons' });
      host.appendChild(row);
    });
  }
  var searchSeq = 0;
  function searchView(c, host, list, q) {
    var my = ++searchSeq;
    var st = curStyle(c, list);
    var pl = plan(q);
    var r = runSearch('withicons', pl, { style: st.id, limit: 200 });
    var names = r.list.map(function (x) { return x.name; });
    var status = countLine(c, host, '');
    status.setAttribute('aria-live', 'polite');
    if (r.fixed) host.appendChild(c.h('<p class="sx-wi-fix">Showing results for <b>' + c.esc(r.fixed) + '</b>.</p>'));
    var counts = { style: names.length }, pending = PACKS.length;
    function tell() {
      if (!status.isConnected) return;
      var total = Object.keys(counts).reduce(function (a, k) { return a + (counts[k] || 0); }, 0);
      var parts = [];
      if (counts.style) parts.push(fmtN(counts.style) + ' ' + st.name);
      PACKS.forEach(function (pk) { if (counts[pk[0]]) parts.push(fmtN(counts[pk[0]]) + ' ' + pk[1]); });
      status.textContent = total ? fmtN(total) + (total === 1 ? ' result' : ' results') + ' for “' + q + '”' + (parts.length > 1 ? ' · ' + parts.join(', ') : '') : pending ? 'Searching…' : '';
      if (!pending && !total && !host.querySelector('.pk-empty, .sx-note')) emptyFor(c, host, q, function (w) { setQuery(c, w); });
    }
    if (names.length) {
      var b = sec(c, host, { title: st.name, group: 'style', help: 'icons.search.style', count: names.length >= 200 ? '200+' : names.length,
        more: names.length > 12 ? function () { resultsPage(c, list, q, 'style'); } : null, moreLabel: 'See all ' + names.length + ' ' + st.name + ' results' });
      tileGrid(c, b, st, names.slice(0, 12), { label: st.name + ' results' });
      var ob = sec(c, host, { title: 'Same icons in other styles', group: 'other-styles', help: 'icons.search.others', count: list.length - 1,
        more: function () { resultsPage(c, list, q, 'styles'); }, moreLabel: 'See these icons in all ' + (list.length - 1) + ' other styles' });
      otherRows(c, ob, list, names, false);
    }
    PACKS.forEach(function (pk) {
      var b2 = sec(c, host, { title: pk[1], group: pk[0], help: 'icons.search.' + pk[0], count: '…' });
      var s = b2.parentNode;
      s.classList.add('is-loading');
      var g = c.h('<div class="sx-wi-tiles' + (pk[0] === 'emoji' ? ' is-emoji' : '') + '" role="group" aria-label="' + pk[1] + ' results">' + new Array(7).join('<span class="sx-tile sx-wi-tile is-ghost"><i class="sx-skel"></i></span>') + '</div>');
      b2.appendChild(g);
      LE.assets.load(pk[0]).then(function () {
        if (my !== searchSeq || !s.isConnected) return;
        var rr = runSearch(pk[0], pl, { limit: 200 });
        counts[pk[0]] = rr.list.length;
        s.classList.remove('is-loading');
        if (!rr.list.length) { s.hidden = true; return; }
        setCount(s, rr.list.length >= 200 ? '200+' : rr.list.length);
        g.innerHTML = '';
        packTiles(c, g, rr.list.slice(0, 12).map(function (x) { return x.id; }));
        if (rr.list.length > 12) moreBtn(c, s, function () { resultsPage(c, list, q, pk[0]); }, 'See all ' + rr.list.length + ' ' + pk[1] + ' results');
      }, function () { counts[pk[0]] = 0; s.hidden = true; }).then(function () { if (my !== searchSeq) return; pending--; tell(); });
    });
    tell();
  }
  /* See all for one group of results: a drill-in page. */
  function resultsPage(c, list, q, kind) {
    var st = curStyle(c, list), pl = plan(q);
    var pk = PACKS.filter(function (x) { return x[0] === kind; })[0];
    var title = kind === 'style' ? st.name : kind === 'styles' ? 'Other styles' : pk[1];
    drill(c, { title: title + ' · “' + q + '”', id: 'icons-results', render: function (page) {
      var wrap = c.h('<div class="sx-wi sx-wi-page" data-kind="' + c.esc(kind) + '"></div>');
      page.appendChild(wrap);
      if (kind === 'style' || kind === 'styles') {
        var names = runSearch('withicons', pl, { style: st.id, limit: 200 }).list.map(function (x) { return x.name; });
        if (kind === 'style') { countLine(c, wrap, fmtN(names.length) + ' ' + st.name + ' icons'); tileGrid(c, wrap, st, names); }
        else { countLine(c, wrap, 'The first results in every other style. Use one to make it the style for new icons.'); otherRows(c, wrap, list, names, true); }
        return;
      }
      var g = c.h('<div class="sx-wi-tiles' + (kind === 'emoji' ? ' is-emoji' : '') + '" role="group" aria-label="' + pk[1] + ' results"></div>');
      LE.assets.load(kind).then(function () {
        var ids = runSearch(kind, pl, { limit: 200 }).list.map(function (x) { return x.id; });
        countLine(c, wrap, fmtN(ids.length) + ' ' + pk[1] + ' icons');
        wrap.appendChild(g);
        packTiles(c, g, ids);
      }, function () { wrap.appendChild(U.note(c, pk[1] + ' is not available offline yet.', 'is-muted')); });
    } });
  }

  /* ---------- A larger preview on hover (pointer only), next to the panel ---------- */
  var PEEK = null, peekT = 0;
  function hidePeek() { clearTimeout(peekT); if (PEEK) PEEK.classList.remove('is-on'); }
  function peekWire(c) {
    var pb = c.E && c.E.panelBody;
    if (!pb || pb.__wiPeek) return;
    pb.__wiPeek = true;
    pb.addEventListener('pointerover', function (e) {
      if (e.pointerType === 'touch' || !hoverable()) return;
      var t = e.target.closest && e.target.closest('.sx-wi-tile');
      if (!t || !pb.contains(t) || t.classList.contains('is-ghost')) return;
      clearTimeout(peekT);
      peekT = setTimeout(function () { showPeek(c, t); }, PEEK && PEEK.classList.contains('is-on') ? 40 : 450);
    });
    pb.addEventListener('pointerout', function (e) {
      var t = e.target.closest && e.target.closest('.sx-wi-tile');
      if (t && !(e.relatedTarget && t.contains(e.relatedTarget))) { clearTimeout(peekT); peekT = setTimeout(hidePeek, 60); }
    });
    pb.addEventListener('scroll', hidePeek, { passive: true });
    ['pointerdown', 'keydown', 'dragstart'].forEach(function (k) { pb.addEventListener(k, hidePeek, true); });
  }
  function showPeek(c, t) {
    var pb = c.E && c.E.panelBody;
    if (!t.isConnected || !pb || !t.classList.contains('is-ready') || !t.matches(':hover')) return;
    var img = t.querySelector('img');
    if (!img || !img.src) return;
    if (!PEEK) {
      PEEK = c.h('<div class="sx-wi-peek" aria-hidden="true"><span class="sx-wi-peek-art"><img alt=""></span><b></b><small></small></div>');
      document.body.appendChild(PEEK);
    }
    PEEK.querySelector('img').src = img.src;
    var nm = t.getAttribute('aria-label') || '';
    PEEK.querySelector('b').textContent = nm.charAt(0).toUpperCase() + nm.slice(1);
    PEEK.querySelector('small').textContent = (t.getAttribute('data-sn') || '') + ' · click to add, or drag onto the page';
    PEEK.classList.toggle('is-colorful', t.classList.contains('is-colorful'));
    var r = t.getBoundingClientRect(), pr = pb.getBoundingClientRect();
    var w = 200, h = 236, x = pr.right + 12;
    if (x + w > window.innerWidth - 8) x = Math.max(8, r.left - w - 12);
    var y = Math.max(8, Math.min(r.top + r.height / 2 - h / 2, window.innerHeight - h - 8));
    PEEK.style.left = Math.round(x) + 'px';
    PEEK.style.top = Math.round(y) + 'px';
    PEEK.classList.add('is-on');
  }
  P._wiPeek = { show: function (c, t) { showPeek(c, t); return !!(PEEK && PEEK.classList.contains('is-on')); }, hide: hidePeek };
  P._wiSearchPlan = function (q) { return plan(q); };

  function offlineNote(c, host, st, retry) {
    host.innerHTML = '';
    host.appendChild(c.ui.empty('Could not load ' + st.name, 'This style is not on this device yet and you appear to be offline.', [{ label: 'Try again', fn: retry }]));
  }
  function addTile(c, st, name, o, p, acrossFirst) {
    var t = c.h('<button type="button" class="sx-tile is-icon sx-wi-tile" data-name="' + c.esc(name) + '" data-style="' + c.esc(st.id) + '" data-sn="' + c.esc(st.name) + '" aria-label="' + c.esc(label(name)) + '" title="' + c.esc(label(name)) + '"><img alt=""><i class="sx-skel" aria-hidden="true"></i></button>');
    t.onclick = function () { addIcon(c, 'withicons:' + st.id + '/' + name, st, p); };
    t.draggable = true;
    t.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/x-le-el', JSON.stringify({ kind: 'wi', id: 'withicons:' + st.id + '/' + name })); e.dataTransfer.effectAllowed = 'copy'; });
    t.__paint = function () {
      if (drawable(st.id, name)) { paintTile(t, st.id, name, o); return; }
      queued(function () { return acrossFirst ? across(name).catch(function () { return need(st.id, name); }) : need(st.id, name); })
        .then(function () { paintTile(t, st.id, name, o); }, function () { t.classList.add('is-missing'); });
    };
    return t;
  }
  function paintTile(t, style, name, o) {
    try {
      var img = t.querySelector('img');
      var u = urlOf(style, name, o);
      if (img.getAttribute('src') !== u) img.src = u;
      var sd = styleById(null, style);
      t.classList.toggle('is-colorful', !!(sd && sd.colorful));   /* colour styles keep their paper in dark; one-ink styles take the theme's ink */
      t.classList.add('is-ready');
    } catch (e) { t.classList.add('is-missing'); }
  }
  function lazyPaint(c, g, style, o) {
    c.ui.lazy(g, function (n) {
      var name = n.getAttribute('data-lazy');
      if (drawable(style, name)) { paintTile(n, style, name, o); return; }
      queued(function () { return need(style, name); }).then(function () { paintTile(n, style, name, o); }, function () { n.classList.add('is-missing'); });
    });
  }
  function addIcon(c, id, st, p, at) {
    var nm = iconName(id);
    var o = optsFor(c, st, p);
    var go = function () {
      var m;
      try { m = markup(nm.style, nm.name, o); } catch (e) { c.toast('That icon is still loading.'); return null; }
      justAdded = true;
      var lid = c.addSvg(id, at || null, { svg: o, markup: m, name: label(nm.name) });
      if (lid) side(c)[lid] = lookOf(nm.style, nm.name, o);
      return lid;
    };
    return need(nm.style, nm.name).then(go).catch(function () { c.toast('That style is not available offline yet.'); });
  }

  /* Lucide or Phosphor on its page: topic chips and a grid (any colour; select one on the page to change its style). */
  var PACK_TOPICS = [['star', 'Popular'], ['arrow', 'Arrows'], ['heart', 'Love'], ['sun', 'Weather'], ['camera', 'Photo'], ['shopping', 'Shop'], ['message', 'Social'], ['coffee', 'Food'], ['plane', 'Travel'], ['chart', 'Business'], ['leaf', 'Nature'], ['music', 'Music']];
  function iconPack(c, host, set) {
    var po = c.S.panelOpts;
    var key = 'topic_' + set;
    var chips = c.h('<div class="sx-chips is-scroll"></div>');
    var body = c.h('<div></div>');
    function draw() {
      body.innerHTML = '';
      var ld = U.loading(c, body);
      LE.assets.load(set).then(function () {
        ld.remove();
        var g = U.grid('sx-grid-5 sx-pack-grid');
        U.lazyGrid(c, g, LE.assets.search(po[key] || 'star', { set: set, limit: 60 }).map(function (r) { return r.id; }), 'icon');
        body.appendChild(g);
      }).catch(function () { ld.textContent = 'Icons are not available offline yet.'; });
    }
    PACK_TOPICS.forEach(function (t) {
      var b = c.h('<button type="button" class="sx-chip" aria-pressed="' + (t[0] === (po[key] || 'star')) + '">' + c.esc(t[1]) + '</button>');
      b.onclick = function () { po[key] = t[0]; chips.querySelectorAll('.sx-chip').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); draw(); };
      chips.appendChild(b);
    });
    host.appendChild(chips);
    host.appendChild(body);
    draw();
  }
  /* Arrow keys move between the options of a strip or grid; onMove(option) previews. */
  function roving(box, sel, onMove) {
    box.addEventListener('keydown', function (e) {
      var k = e.key;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].indexOf(k) < 0) return;
      var items = [].slice.call(box.querySelectorAll(sel)).filter(function (x) { return !x.hidden; });
      var i = items.indexOf(document.activeElement);
      if (i < 0) return;
      var cols = 1;
      if (items.length > 1) { var top = items[0].offsetTop; cols = items.filter(function (x) { return x.offsetTop === top; }).length || 1; }
      var j = i;
      if (k === 'ArrowLeft') j = i - 1;
      else if (k === 'ArrowRight') j = i + 1;
      else if (k === 'ArrowUp') j = cols >= items.length ? i - 1 : i - cols;
      else if (k === 'ArrowDown') j = cols >= items.length ? i + 1 : i + cols;
      else if (k === 'Home') j = 0;
      else if (k === 'End') j = items.length - 1;
      j = Math.max(0, Math.min(items.length - 1, j));
      e.preventDefault();
      e.stopPropagation();   /* arrow keys here choose a style; they must not also nudge the selected icon on the page */
      if (j === i) return;
      items[i].tabIndex = -1;
      items[j].tabIndex = 0;
      try { items[j].focus({ preventScroll: true }); } catch (er) { items[j].focus(); }
      items[j].scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if (onMove) onMove(items[j]);
    });
  }

  /* ---------- The switcher: THIS icon in every style, previewed live on the canvas ---------- */
  function switcher(c, wrap, list, sel) {
    var po = c.S.panelOpts;
    var p = prefs(c);
    var page = pageIcons(c);
    var scope = po.wiScope === 'page' && page.length > sel.length ? 'page' : 'sel';
    var tab = po.wiTab === 'icon' ? 'icon' : 'style';
    var prim = sel[0];
    var src = srcOf(c, prim);
    function targets() { return scope === 'page' ? pageIcons(c) : selIcons(c); }
    var box = c.h('<section class="sx-wis" aria-label="Restyle icons"><div class="sx-wis-head"><span class="sx-wis-cur"><img alt=""></span><div class="sx-wis-title"><strong></strong><small></small></div><button type="button" class="btn btn-ghost btn-sm sx-wis-done" data-le-help="icons.switch.done" data-le-help-at="none">Done</button></div>' +
      '<div class="sx-wis-look"></div><div class="sx-wis-ctl"></div><div class="sx-wis-body"></div><p class="sx-wis-live" role="status" aria-live="polite"></p></section>');
    wrap.appendChild(box);
    var live = box.querySelector('.sx-wis-live');
    var body = box.querySelector('.sx-wis-body');
    function title() {
      var l = c.L(prim.id) || prim;
      var s = srcOf(c, l);
      var st = s.set === 'withicons' ? styleById(list, s.style) : null;
      box.querySelector('.sx-wis-title strong').textContent = sel.length > 1 && scope === 'sel' ? sel.length + ' icons' : scope === 'page' ? 'Every icon on this page' : (label(s.wi || s.name).charAt(0).toUpperCase() + label(s.wi || s.name).slice(1));
      box.querySelector('.sx-wis-title small').textContent = scope === 'page' ? pageIcons(c).length + ' icons' + (st ? ' · now ' + st.name : '') : st ? st.name + ' style' : (s.set === 'lucide' ? 'Lucide icon' : 'Phosphor icon') + (s.wi ? '' : ' · no withicons twin');
      var cur = box.querySelector('.sx-wis-cur img');
      try { cur.src = URL.createObjectURL(new Blob([l.svg || ''], { type: 'image/svg+xml' })); cur.onload = function () { URL.revokeObjectURL(cur.src); }; } catch (e) {}
    }
    title();
    box.querySelector('.sx-wis-done').onclick = function () { endPreview(c); po.wiMode = 'browse'; c.renderPanel(true); };
    var ctl = box.querySelector('.sx-wis-ctl');
    var tabs = c.ui.seg([['style', 'Style'], ['icon', 'Swap icon']], tab, function (v) { endPreview(c); po.wiTab = v; tab = v; draw(); }, 'sx-seg-sm sx-seg-fill sx-wis-tabs');
    tabs.setAttribute('data-le-help', 'icons.switch.tabs');
    tabs.setAttribute('data-le-help-at', 'none');
    ctl.appendChild(tabs);
    if (page.length > sel.length || scope === 'page') {
      var sc = c.ui.seg([['sel', sel.length > 1 ? 'Selected · ' + sel.length : 'This icon'], ['page', 'Whole page · ' + page.length]], scope, function (v) { endPreview(c); po.wiScope = v; scope = v; title(); warm(); draw(); }, 'sx-seg-sm sx-seg-fill sx-wis-scope');
      sc.setAttribute('data-le-help', 'icons.switch.scope');
      sc.setAttribute('data-le-help-at', 'none');
      sc.setAttribute('aria-label', 'Apply to');
      ctl.appendChild(sc);
    }
    /* Every target icon's file, so previews of the whole page are instant too. */
    function warm() {
      var names = {};
      targets().forEach(function (l) { var s = srcOf(c, l); if (s.wi) names[s.wi] = 1; });
      return Promise.all(Object.keys(names).map(function (n) { return queued(function () { return across(n).catch(function () {}); }); }));
    }
    function draw() {
      body.innerHTML = '';
      if (tab === 'icon') swapTab(c, body, list, targets, prim, p, live, title);
      else styleTab(c, body, list, targets, prim, p, live, title, warm, function () { tabs.querySelectorAll('button')[1].click(); });
    }
    draw();
    var lookBox = box.querySelector('.sx-wis-look');
    lookControls(c, lookBox, list, targets, live, function (full) { title(); if (full && tab === 'style') draw(); });
  }

  /* ---------- Colour and line weight for the selected icons (one undo step per pick or drag) ---------- */
  var STROKE = { line: 1.75, duo: 1.75, sketch: 1.3, engrave: 1.3 };
  var INKS = ['#17131f', '#ffffff', '#64748b', '#7457f0', '#2563eb', '#0f766e', '#16a34a', '#c99a45', '#f59e0b', '#ef4444', '#e0668e', '#9333ea'];
  function lookControls(c, host, list, targets, live, after) {
    host.innerHTML = '';
    var pk = LE.pk;
    var ls = targets();
    if (!ls.length || !pk || !pk.swatches) { host.hidden = true; return; }
    var srcs = ls.map(function (l) { return { l: l, s: srcOf(c, l) }; });
    function colourful(x) { var st = x.s.set === 'withicons' ? styleById(list, x.s.style) : null; return !!(st && st.colorful); }
    var mono = srcs.filter(function (x) { return !colourful(x); });
    var C = COL();
    if (mono.length) {
      var x0 = mono[0];
      var cur = String((x0.s.look && x0.s.look.color) || x0.l.color || MONO_DEFAULT).toLowerCase();
      var row = c.h('<div class="sx-wis-lrow" data-le-help="icons.look.color" data-le-help-at="none"><span class="sx-wis-lab">Colour</span></div>');
      var kit = C && C.kit ? (C.kit().colors || []) : [];
      var cols = INKS.concat(kit.map(function (k) { return String(k).toLowerCase(); })).filter(function (v, i, a) { return a.indexOf(v) === i; }).slice(0, 15);
      var sw = pk.swatches(row, cols, { value: cur, max: 12, label: 'Icon colour', onPick: function (v) { recolor(v, c.gesture(), true); },
        picker: function (anchor) { var k = c.gesture(); c.colorPop(anchor, { value: cur, alpha: false, title: 'Icon colour', onChange: function (v, kk) { recolor(v, kk || k, false); } }); } });
      host.appendChild(row);
      var recolor = function (v, key, full) {
        cur = v;
        targets().forEach(function (l) {
          var s = srcOf(c, l);
          if (s.set === 'withicons') { var st = styleById(list, s.style); if (st && !st.colorful) regen(c, l, { color: v }, key); }
          else c.patch(l.id, { color: v }, key);
        });
        sw.set(v);
        say(live, 'Colour changed. Undo brings it back.');
        after(full);
      };
    } else {
      var st0 = styleById(list, srcs[0].s.style);
      var pals = st0 ? palettesFor(st0.id) : [];
      if (pals.length) {
        var prow = c.h('<div class="sx-wis-lrow is-pal" data-le-help="icons.palette" data-le-help-at="none"><span class="sx-wis-lab">Colours</span><div class="sx-pal-row is-scroll"></div></div>');
        var curPal = (srcs[0].s.look && srcs[0].s.look.palette) || st0.defaultPalette;
        pals.slice(0, 8).forEach(function (pl) {
          var b = c.h('<button type="button" class="sx-ipal" aria-pressed="' + (pl.id === curPal) + '" title="' + c.esc(pl.name) + '"><span class="sx-ipal-dots"></span><small>' + c.esc(pl.name) + '</small></button>');
          (pl.colors || []).slice(0, 5).forEach(function (col) { var i = document.createElement('i'); i.style.background = col; b.firstChild.appendChild(i); });
          b.onclick = function () {
            var key = c.gesture();
            prow.querySelectorAll('.sx-ipal').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
            targets().forEach(function (l) { var s = srcOf(c, l); if (s.set === 'withicons' && s.style === st0.id) regen(c, l, palOpts(pals, pl.id), key); });
            say(live, pl.name + ' colours. Undo brings the last ones back.');
            after(true);
          };
          prow.querySelector('.sx-pal-row').appendChild(b);
        });
        host.appendChild(prow);
      }
    }
    var strokeable = srcs.every(function (x) { return x.s.set === 'lucide' || (x.s.set === 'withicons' && STROKE[x.s.style]); });
    if (strokeable && pk.slider) {
      var f = srcs[0], base = f.s.set === 'lucide' ? 2 : STROKE[f.s.style];
      var wkey = null;
      pk.slider(host, { label: 'Line weight', min: 0.5, max: 3.5, step: 0.25, value: f.l.strokeWidth != null ? f.l.strokeWidth : base, reset: base, help: 'icons.look.weight',
        onInput: function (v) { if (!wkey) wkey = c.gesture(); weight(v, wkey); },
        onChange: function () { wkey = null; after(true); } });
    }
    host.hidden = !host.children.length;
    function weight(v, key) {
      targets().forEach(function (l) {
        var s = srcOf(c, l);
        if (s.set === 'lucide') { c.patch(l.id, { strokeWidth: v }, key); return; }
        if (s.set !== 'withicons' || !STROKE[s.style]) return;
        var look = side(c)[l.id];
        var o = { strokeWidth: v };
        if (look && look.color) o.color = look.color;
        var m;
        try { m = LE.assets.svg(l.assetId, o); } catch (e) { return; }
        if (!m) return;
        c.patch(l.id, { svg: m, strokeWidth: v }, key);
        side(c)[l.id] = lookOf(s.style, s.name, o);
      });
      after(false);
    }
  }
  function say(live, text) { live.textContent = text; }
  function hoverable() { try { return window.matchMedia('(hover: hover)').matches; } catch (e) { return true; } }
  /* Shared behaviour of the two switcher grids: hover or arrow keys preview, click or Enter applies, Esc goes back. */
  function wire(c, grid, sel, planOf, nameOf, live, applied) {
    var pointerDown = false;
    function show(t) {
      if (!t || t.getAttribute('aria-disabled') === 'true') { endPreview(c); return; }
      var plan = planOf(t);
      if (!plan.length) { endPreview(c); say(live, t.getAttribute('data-na') || ''); return; }
      preview(c, plan);
      say(live, 'Previewing ' + nameOf(t) + (plan.length > 1 ? ' on ' + plan.length + ' icons' : '') + ' · ' + (hoverable() ? 'click or press Enter to apply, Esc to go back' : 'tap to apply'));
    }
    /* pointermove, not pointerover: a grid redrawn under a resting pointer must not start a preview by itself. */
    grid.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      grid.__kbd = false;
      var t = e.target.closest(sel);
      if (t && grid.contains(t) && t !== grid.__over) { grid.__over = t; show(t); }
    });
    grid.addEventListener('pointerleave', function () { grid.__over = null; if (!grid.__kbd && endPreview(c)) say(live, ''); });
    grid.addEventListener('pointerdown', function () { pointerDown = true; setTimeout(function () { pointerDown = false; }, 400); });
    grid.addEventListener('focusin', function (e) {
      var t = e.target.closest(sel);
      if (t && !pointerDown && grid.__kbd) show(t);
    });
    grid.addEventListener('keydown', function (e) {
      grid.__kbd = true;
      if (e.key === 'Escape' && PV) { e.preventDefault(); e.stopPropagation(); endPreview(c); say(live, 'Back to how it was'); }
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Delete' || e.key === 'Backspace') e.stopPropagation();
    });
    grid.addEventListener('focusout', function (e) { if (!grid.contains(e.relatedTarget)) { grid.__kbd = false; if (!grid.__over) endPreview(c); } });
    grid.addEventListener('click', function (e) {
      var t = e.target.closest(sel);
      if (!t || !grid.contains(t)) return;
      if (t.getAttribute('aria-disabled') === 'true') { say(live, t.getAttribute('data-na') || 'Not available'); return; }
      applied(t);
    });
    roving(grid, sel, function (t) { grid.__kbd = true; show(t); });
  }

  function styleTab(c, body, list, targets, prim, p, live, title, warm, toSwap) {
    var src = srcOf(c, c.L(prim.id) || prim);
    if (!src.wi) {
      var n = c.h('<div class="sx-wis-na"><strong></strong><p>Withicons has no icon with this name, so it cannot change style. Find a similar one and it will come in the style you pick.</p></div>');
      n.querySelector('strong').textContent = '“' + label(src.name) + '” has no other styles';
      var b = c.h('<button type="button" class="btn btn-primary btn-sm" data-le-help="icons.switch.find">' + c.ic('search') + '<span>Find a similar icon</span></button>');
      b.onclick = function () { c.S.panelOpts.wiSwapQ = label(src.name.replace(/-(fill|bold|duotone|light|thin|simple|\d+)$/g, '')); toSwap(); };
      n.appendChild(b);
      body.appendChild(n);
      return;
    }
    var hint = c.h('<p class="sx-wis-hint" data-le-help="icons.switch.grid">' + (hoverable() ? 'Point at a style to see it on the page. Click to apply.' : 'Tap a style to apply it. Undo brings the last one back.') + '</p>');
    body.appendChild(hint);
    var grid = c.h('<div class="sx-wis-grid" role="listbox" aria-label="Styles for this icon"></div>');
    body.appendChild(grid);
    var curStyle = src.set === 'withicons' ? src.style : '';
    var origSet = src.set !== 'withicons' ? src.set : (ORIG[prim.id] ? ORIG[prim.id].assetId.split(':')[0] : '');
    if (origSet) {
      var ot = c.h('<button type="button" class="sx-wis-t is-orig" role="option" data-style="" aria-selected="' + (!curStyle) + '" tabindex="' + (!curStyle ? 0 : -1) + '" title="The icon as it was before its style changed"><span class="sx-wis-art"><img alt=""></span><b>' + (origSet === 'lucide' ? 'Lucide' : 'Phosphor') + '</b><small>Original</small></button>');
      grid.appendChild(ot);
      var osvg = src.set !== 'withicons' ? (c.L(prim.id) || prim).svg : ORIG[prim.id].svg;
      try { ot.querySelector('img').src = URL.createObjectURL(new Blob([osvg || ''], { type: 'image/svg+xml' })); } catch (e) {}
    }
    list.forEach(function (s) {
      var on = s.id === curStyle;
      grid.appendChild(c.h('<button type="button" class="sx-wis-t" role="option" data-style="' + c.esc(s.id) + '" aria-selected="' + on + '" tabindex="' + (on || (!curStyle && !origSet && s === list[0]) ? 0 : -1) + '" aria-label="' + c.esc(s.name) + '"><span class="sx-wis-art"><img alt=""><i class="sx-skel" aria-hidden="true"></i></span><b>' + c.esc(s.name) + '</b></button>'));
    });
    function origPlan() {
      return targets().filter(function (l) { return ORIG[l.id] && /^withicons:/.test(l.assetId || ''); }).map(function (l) { return { id: l.id, patch: ORIG[l.id], look: null, orig: true }; });
    }
    function planOf(t) {
      var sid = t.getAttribute('data-style');
      if (!sid) return origPlan();
      return stylePlan(c, targets(), sid, p);
    }
    function paint() {
      var tiles = [].slice.call(grid.querySelectorAll('.sx-wis-t:not(.is-orig)'));
      var i = 0;
      (function chunk() {
        var end = Math.min(tiles.length, i + 12);
        for (; i < end; i++) {
          var t = tiles[i];
          var s = styleById(list, t.getAttribute('data-style'));
          if (!drawable(s.id, src.wi)) continue;
          try { var u = urlOf(s.id, src.wi, lookFor(c, src, s, p)); t.querySelector('img').src = u; picture(u); t.classList.toggle('is-colorful', !!s.colorful); t.classList.add('is-ready'); } catch (e) { t.classList.add('is-missing'); }
        }
        if (i < tiles.length) requestAnimationFrame(chunk);
        else pics();
      })();
    }
    /* The other selected icons (or the page's), decoded in every style a few at a time, so their previews are instant too. */
    function pics() {
      var seen = {}, work = [];
      targets().forEach(function (l) {
        var s = srcOf(c, l);
        if (!s.wi || seen[s.wi + '|' + okey(s.look || { color: s.color })] || Object.keys(seen).length >= 12) return;
        seen[s.wi + '|' + okey(s.look || { color: s.color })] = 1;
        list.forEach(function (st) { work.push([st, s]); });
      });
      (function step() {
        if (!grid.isConnected) return;
        var n = 0;
        while (work.length && n < 24) {
          var w = work.shift();
          if (drawable(w[0].id, w[1].wi)) { picOf(w[0].id, w[1].wi, lookFor(c, w[1], w[0], p)); n++; }
        }
        if (work.length) requestAnimationFrame(step);
      })();
    }
    across(src.wi).then(paint, function () {
      var q = Promise.resolve();
      list.forEach(function (s) { q = q.then(function () { if (grid.isConnected) return loadStyle(s.id).then(paint, function () {}); }); });
    });
    warm().then(function () { if (grid.isConnected) pics(); });
    wire(c, grid, '.sx-wis-t', planOf, function (t) { var s = styleById(list, t.getAttribute('data-style')); return s ? s.name : 'the original'; }, live, function (t) {
      var sid = t.getAttribute('data-style');
      var ls = targets();
      var go = function () {
        endPreview(c);   /* the plan is made from how the icons were, not from the preview */
        var plan = planOf(t);
        if (!plan.length) { say(live, sid ? 'Already ' + styleById(list, sid).name : 'Already the original'); return; }
        var n = commit(c, plan);
        if (!sid) plan.forEach(function (x) { delete side(c)[x.id]; delete ORIG[x.id]; });
        grid.querySelectorAll('.sx-wis-t').forEach(function (x) { x.setAttribute('aria-selected', String(x === t)); });
        var skipped = ls.length - n;
        say(live, 'Applied ' + (sid ? styleById(list, sid).name : 'the original') + ' to ' + n + (n === 1 ? ' icon' : ' icons') + (skipped > 0 ? ' · ' + skipped + ' had no withicons twin' : '') + '. Undo brings it back.');
        title();
        if (!sid) { c.renderPanel(true); }
      };
      if (!sid) return go();
      Promise.all(ls.map(function (l) { var s = srcOf(c, l); return s.wi ? need(sid, s.wi).catch(function () {}) : null; })).then(go);
    });
  }

  function swapTab(c, body, list, targets, prim, p, live, title) {
    var po = c.S.panelOpts;
    var src = srcOf(c, c.L(prim.id) || prim);
    var st = styleById(list, src.set === 'withicons' ? src.style : p.style) || list[0];
    var q = po.wiSwapQ || '';
    var bar = c.h('<div class="sx-wis-search"></div>');
    body.appendChild(bar);
    U.searchBox(c, bar, 'Search icons in ' + st.name, q, function (v) { po.wiSwapQ = v; q = v; fill(); });
    bar.setAttribute('data-le-help', 'icons.switch.search');
    bar.setAttribute('data-le-help-at', 'none');
    var headN = c.h('<p class="sx-wis-hint"></p>');
    body.appendChild(headN);
    var grid = c.h('<div class="sx-wis-grid is-icons" role="listbox" aria-label="Icons in ' + c.esc(st.name) + '"></div>');
    body.appendChild(grid);
    var o = lookFor(c, src, st, p);
    function names() {
      if (q) { try { return (LE.assets.search(q, { set: 'withicons', style: st.id, limit: 40 }) || []).map(function (r) { return r.name; }); } catch (e) { return []; } }
      var cat = src.wi && has('withiconsCategory') ? LE.assets.withiconsCategory(src.wi) : '';
      var list2 = cat && has('withiconsNames') ? LE.assets.withiconsNames(cat) : POPULAR.slice();
      return list2.filter(function (n) { return n !== src.wi; }).slice(0, 40);
    }
    function fill() {
      endPreview(c);
      grid.innerHTML = '';
      var ns = names();
      var cat = !q && src.wi && has('withiconsCategory') ? LE.assets.withiconsCategory(src.wi) : '';
      headN.textContent = ns.length ? (q ? ns.length + ' icons · ' : (cat ? catName(cat) + ' · ' : 'Popular · ')) + (hoverable() ? 'point at one to try it, click to swap' : 'tap one to swap') : 'No icons match “' + q + '”. Try a simpler word.';
      ns.forEach(function (n, i) {
        var t = c.h('<button type="button" class="sx-wis-t is-icon" role="option" data-name="' + c.esc(n) + '" data-lazy="' + c.esc(n) + '" tabindex="' + (i ? -1 : 0) + '" aria-selected="false" aria-label="' + c.esc(label(n)) + '" title="' + c.esc(label(n)) + '"><span class="sx-wis-art"><img alt=""><i class="sx-skel" aria-hidden="true"></i></span><b>' + c.esc(label(n)) + '</b></button>');
        grid.appendChild(t);
      });
      c.ui.lazy(grid, function (t) {
        var n = t.getAttribute('data-lazy');
        var put = function () { try { var u = urlOf(st.id, n, o); t.querySelector('img').src = u; picture(u); t.classList.add('is-ready'); } catch (e) { t.classList.add('is-missing'); } };
        if (drawable(st.id, n)) put(); else queued(function () { return across(n).catch(function () { return need(st.id, n); }); }).then(put, function () { t.classList.add('is-missing'); });
      });
    }
    fill();
    wire(c, grid, '.sx-wis-t', function (t) { return swapPlan(c, targets(), t.getAttribute('data-name'), st.id, p); }, function (t) { return label(t.getAttribute('data-name')); }, live, function (t) {
      var n = t.getAttribute('data-name');
      across(n).catch(function () { return need(st.id, n); }).catch(function () {}).then(function () {
        endPreview(c);
        var plan = swapPlan(c, targets(), n, st.id, p);
        if (!plan.length) { say(live, 'That icon is not available offline yet.'); return; }
        var k = commit(c, plan);
        grid.querySelectorAll('.sx-wis-t').forEach(function (x) { x.setAttribute('aria-selected', String(x === t)); });
        say(live, 'Swapped ' + k + (k === 1 ? ' icon' : ' icons') + ' to ' + label(n) + '. Undo brings it back.');
        title();
      });
    });
  }

  /* ---------- Colour for new icons (browse view) ---------- */
  function colorRow(c, host, st, p, done) {
    host.innerHTML = '';
    var C = COL();
    if (st.colorful) {
      var pals = palettesFor(st.id);
      var kit = C && C.kit ? C.kit() : { colors: [] };
      host.appendChild(c.h('<p class="sx-note is-muted">New ' + c.esc(st.name) + ' icons use this palette. To recolour an icon on the page, select it and choose Colours.</p>'));
      var row = c.h('<div class="sx-pal-row is-wrap"></div>');
      var activeCustom = p.custom[st.id] && p.custom[st.id].length;
      var curPal = p.pal[st.id] || st.defaultPalette;
      pals.forEach(function (pl) {
        var b = c.h('<button type="button" class="sx-ipal" aria-pressed="' + (!activeCustom && pl.id === curPal) + '" title="' + c.esc(pl.name) + '" data-le-help="icons.palette" data-le-help-at="none"><span class="sx-ipal-dots"></span><small>' + c.esc(pl.name) + '</small></button>');
        (pl.colors || []).slice(0, 5).forEach(function (col) { var i = document.createElement('i'); i.style.background = col; b.firstChild.appendChild(i); });
        b.onclick = function () { p.pal[st.id] = pl.id; delete p.custom[st.id]; savePrefs(c, p); done(); };
        row.appendChild(b);
      });
      if (kit.colors.length >= 2) {
        var kb = c.h('<button type="button" class="sx-ipal is-brand" aria-pressed="' + !!activeCustom + '" title="Your brand kit" data-le-help="icons.palette.brand" data-le-help-at="none"><span class="sx-ipal-dots"></span><small>My brand</small></button>');
        kit.colors.slice(0, 5).forEach(function (col) { var i = document.createElement('i'); i.style.background = col; kb.firstChild.appendChild(i); });
        kb.onclick = function () { p.custom[st.id] = kit.colors.slice(0, 6); savePrefs(c, p); done(); };
        row.appendChild(kb);
      }
      host.appendChild(row);
      if (!pals.length) host.appendChild(U.note(c, 'This style uses its built-in colours.', 'is-muted'));
    } else {
      host.appendChild(c.h('<p class="sx-note is-muted">' + c.esc(st.name) + ' is a single-colour style. New icons come in this colour.</p>'));
      var sws = c.h('<div class="sx-sws"></div>');
      var picks = ['#17131f', '#ffffff', '#7457f0', '#e0668e', '#c99a45', '#0f766e', '#2563eb', '#ef4444'];
      var kitc = C && C.kit ? C.kit().colors : [];
      picks.concat(kitc.filter(function (x) { return picks.indexOf(x) < 0; }).slice(0, 6)).forEach(function (col) {
        var s = C.swatch(c, col, col, C.hex6(p.color) === C.hex6(col), function () { p.color = col; savePrefs(c, p); done(); });
        s.setAttribute('data-le-help', 'icons.color.swatch');
        s.setAttribute('data-le-help-at', 'none');
        sws.appendChild(s);
      });
      var more = c.h('<button type="button" class="sx-sw is-add" aria-label="Custom colour" title="Custom colour" data-le-help="icons.color.custom" data-le-help-at="none">' + c.ic('plus') + '</button>');
      more.onclick = function () {
        c.colorPop(more, { value: p.color, alpha: false, title: st.name + ' colour', onChange: function (v) { p.color = v; savePrefs(c, p); } });
        var watch = new MutationObserver(function () { if (c.E.pop.hidden) { watch.disconnect(); done(); } });
        watch.observe(c.E.pop, { attributes: true, attributeFilter: ['hidden'] });
      };
      sws.appendChild(more);
      host.appendChild(sws);
    }
  }

  /* ---------- Offline packs ---------- */
  function frac(a, b) {
    if (typeof a === 'number' && typeof b === 'number' && b > 0) return a / b;
    if (a && typeof a === 'object' && a.total) return (a.loaded || a.done || 0) / a.total;
    if (typeof a === 'number' && a <= 1) return a;
    if (typeof a === 'number' && a <= 100) return a / 100;
    return null;
  }
  function offlineModal(c, list) {
    var body = c.openModal('Icon styles <em>offline</em>', '<div class="sx-wi-offline"><div class="sx-wi-off-top"></div><ol class="sx-wi-off-list"></ol></div>', { wide: true });
    var top = body.querySelector('.sx-wi-off-top'), ol = body.querySelector('.sx-wi-off-list');
    var canSave = has('saveStyleOffline');
    var total = list.reduce(function (a, s) { return a + (s.bytes || 0); }, 0);
    top.innerHTML = '<div class="sx-wi-usage"><span class="sx-eyebrow">On this device</span><strong>…</strong><small>All 34 styles: ' + c.fmtBytes(total) + '</small></div>';
    var all = c.h('<button type="button" class="btn btn-gold btn-sm">' + c.ic('download') + '<span>Save all styles</span></button>');
    var bar = c.h('<div class="sx-progress" hidden><i></i></div>');
    if (!canSave) all.disabled = true;
    all.onclick = function () {
      all.disabled = true;
      bar.hidden = false;
      all.querySelector('span').textContent = 'Saving…';
      Promise.resolve(LE.assets.saveStyleOffline('all', function (a, b) { var f = frac(a, b); if (f != null) { bar.querySelector('i').style.width = Math.round(f * 100) + '%'; all.querySelector('span').textContent = 'Saving ' + Math.round(f * 100) + '%'; } }))
        .then(function () { c.toast('All icon styles saved for offline use'); refresh(); })
        .catch(function () { c.toast('Could not save every style. Check your storage space.'); })
        .then(function () { all.disabled = false; all.querySelector('span').textContent = 'Save all styles'; bar.hidden = true; });
    };
    top.appendChild(all);
    top.appendChild(bar);
    function refresh() {
      var usage = has('styleUsage') ? Promise.resolve(LE.assets.styleUsage()).catch(function () { return {}; }) : Promise.resolve({});
      usage.then(function (u) {
        u = u || {};
        var used = Object.keys(u).reduce(function (a, k) { return a + (u[k] || 0); }, 0);
        top.querySelector('.sx-wi-usage strong').textContent = c.fmtBytes(used) + ' saved';
        ol.innerHTML = '';
        list.forEach(function (s) {
          var bytes = u[s.id] || 0;
          var li = c.h('<li class="sx-wi-off-row"><span class="sx-wi-off-name"><b>' + c.esc(s.name) + '</b><small>' + c.esc(groupName(s.group)) + ' · ' + c.fmtBytes(s.bytes || 0) + '</small></span></li>');
          var t = c.ui.toggle(bytes ? 'Saved' : 'Save for offline', !!bytes, function (on) {
            if (!canSave) return;
            var job = on ? LE.assets.saveStyleOffline(s.id) : LE.assets.removeStyleOffline(s.id);
            Promise.resolve(job).then(function () { c.toast(on ? s.name + ' saved for offline' : s.name + ' removed, ' + c.fmtBytes(bytes) + ' freed'); refresh(); }).catch(function () { c.toast('Storage action failed'); refresh(); });
          });
          t.classList.add('is-compact');
          if (!canSave) t.querySelector('input').disabled = true;
          li.appendChild(t);
          ol.appendChild(li);
        });
      });
    }
    refresh();
  }

  /* ---------- Toolbar: colours, style switcher, tint ---------- */
  function regen(c, l, o, key) {
    var nm = iconName(l.assetId);
    if (!nm) return;
    if (l.strokeWidth != null && o.strokeWidth == null && STROKE[nm.style]) o = Object.assign({}, o, { strokeWidth: l.strokeWidth });
    var m;
    try { m = LE.assets.svg(l.assetId, o); } catch (e) { return; }
    if (!m) return;
    c.patch(l.id, { svg: m }, key);
    side(c)[l.id] = lookOf(nm.style, nm.name, o);
  }
  CMDS.iconColors = function (c, arg, el) {
    var l = c.one();
    if (!l || !iconName(l.assetId)) return;
    var nm = iconName(l.assetId);
    var C = COL();
    ready().then(function (list) {
      var st = styleById(list, nm.style) || { id: nm.style, name: nm.style, colorful: false };
      var perIcon = st.colorful && has('loadIconPalettes') ? Promise.resolve(LE.assets.loadIconPalettes(nm.name)).catch(function () { return []; }) : Promise.resolve([]);
      return Promise.all([need(st.id, nm.name), perIcon]).then(function (r) { return { st: st, extra: r[1] || [] }; });
    }).then(function (got) {
      var st = got.st;
      var cur = side(c)[l.id] || {};
      var key = c.gesture();
      if (!st.colorful) {
        c.colorPop(el, { value: cur.color || MONO_DEFAULT, alpha: false, title: st.name + ' icon colour', onChange: function (v, k) { regen(c, c.L(l.id), { color: v }, k); } });
        return;
      }
      var pals = palettesFor(st.id);
      var seen = pals.map(function (x) { return x.id; });
      got.extra.forEach(function (x) { if (x && x.id && seen.indexOf(x.id) < 0 && x.colors && x.colors.length) { seen.push(x.id); pals.push(x); } });
      var colors = (cur.colors && cur.colors.slice()) || ((pals.filter(function (x) { return x.id === (cur.palette || st.defaultPalette); })[0] || pals[0] || { colors: [] }).colors || []).slice();
      var body = c.h('<div class="sx-icp"><span class="sx-eyebrow">Palettes</span><div class="sx-pal-row is-wrap"></div><span class="sx-eyebrow">Colours in this icon</span><div class="sx-sws sx-icp-slots"></div><div class="sx-icp-ed"></div></div>');
      var row = body.querySelector('.sx-pal-row');
      var kit = C.kit();
      var all = pals.slice();
      if (kit.colors.length >= 2) all.push({ id: '', name: 'My brand', colors: kit.colors.slice(0, 6) });
      all.forEach(function (pl) {
        var b = c.h('<button type="button" class="sx-ipal" aria-pressed="' + !!(pl.id && pl.id === (cur.palette || (!cur.colors && st.defaultPalette))) + '"><span class="sx-ipal-dots"></span><small>' + c.esc(pl.name) + '</small></button>');
        (pl.colors || []).slice(0, 5).forEach(function (col) { var i = document.createElement('i'); i.style.background = col; b.firstChild.appendChild(i); });
        b.onclick = function () {
          row.querySelectorAll('.sx-ipal').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
          colors = (pl.colors || []).slice();
          regen(c, c.L(l.id), pl.id ? (pl.id === 'default' ? { palette: 'default' } : { palette: pl.id, colors: colors.slice() }) : { colors: colors }, key);
          key = c.gesture();
          slots();
        };
        row.appendChild(b);
      });
      var selI = 0;
      var ed = C.solidEditor(c, colors[0] || '#7457f0', { alpha: false, onInput: function (v, commitIt) {
        colors[selI] = v;
        var s = body.querySelectorAll('.sx-icp-slots .sx-sw i')[selI];
        if (s) s.style.background = v;
        row.querySelectorAll('.sx-ipal').forEach(function (x) { x.setAttribute('aria-pressed', 'false'); });
        regen(c, c.L(l.id), { colors: colors.slice() }, key);
        if (commitIt) key = c.gesture();
      } });
      body.querySelector('.sx-icp-ed').appendChild(ed);
      function slots() {
        var host = body.querySelector('.sx-icp-slots');
        host.innerHTML = '';
        colors.forEach(function (col, i) {
          host.appendChild(C.swatch(c, col, 'Colour ' + (i + 1), i === selI, function () { selI = i; ed.set(colors[i]); slots(); }));
        });
        if (!colors.length) host.appendChild(U.note(c, 'This style has fixed colours.', 'is-muted'));
      }
      slots();
      c.openPop(el, body, { title: st.name + ' colours', cls: 'is-color' });
    }).catch(function () { c.toast('Icon styles are not available offline yet.'); });
  };
  /* "Swap style" on the toolbar (one icon, several, Lucide or Phosphor): the switcher in Elements › Icons, focused. */
  CMDS.swapStyle = function (c) {
    if (!selIcons(c).length) return;
    endPreview(c);
    var o = c.S.panel === 'elements' ? Object.assign({}, c.S.panelOpts) : {};
    Object.assign(o, { tab: 'icons', wiMode: 'switch', wiFocus: true, wiTab: 'style', q: '', wiQ: '', sheet: 'half' });
    c.openPanel('elements', o);
  };
  CMDS.tintSticker = function (c, arg, el) {
    var l = c.one();
    if (!l || l.type !== 'svg') return;
    var C = COL();
    var body = c.h('<div class="sx-icp"><button type="button" class="btn btn-ghost btn-sm sx-block">' + c.ic('reset') + '<span>Original colours</span></button><span class="sx-eyebrow">Brand tints</span><div class="sx-sws"></div><div class="sx-icp-ed"></div></div>');
    body.querySelector('.btn').onclick = function () { c.patch(l.id, { color: null }); c.closePop(); };
    var key = c.gesture();
    var kit = C.kit().colors;
    var brand = (kit.length ? kit : []).concat(['#7457f0', '#c99a45', '#e0668e', '#0f766e', '#2563eb', '#17131f', '#ffffff']).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 14);
    var ed = C.solidEditor(c, l.color || '#7457f0', { alpha: false, onInput: function (v, commitIt) { c.patch(l.id, { color: v }, key); if (commitIt) { c.addRecent(v); key = c.gesture(); } } });
    brand.forEach(function (col) { body.querySelector('.sx-sws').appendChild(C.swatch(c, col, col, l.color && C.hex6(l.color) === C.hex6(col), function () { ed.set(col); c.patch(l.id, { color: col }); })); });
    body.querySelector('.sx-icp-ed').appendChild(ed);
    body.appendChild(U.note(c, 'Tinting turns a sticker or emoji into a single brand colour. Original colours come back any time.', 'is-muted'));
    c.openPop(el, body, { title: 'Tint', cls: 'is-color' });
  };

  /* ---------- Search across styles (Elements › All) & drag drop ---------- */
  /* Elements › Stickers › Sticker styles: the withicons styles that read as stickers (all MIT), one row each, drawn from the
     icon-in-every-style file (no pack download until "See all"). Loaded on demand; nothing here is precached. */
  var STICKER_STYLES = ['sticker', 'anime', 'plush', 'clay', 'gothic', 'kawaii'];
  var STICKER_SAMPLE = ['heart', 'star', 'gift', 'crown', 'rocket', 'sparkles'];
  P._stickerStyles = function (c, host) {
    var body = U.sec(c, host, 'Sticker styles');
    var wrap = c.h('<div class="sx-wi sx-wi-stk"><div class="sx-wi-skel">' + new Array(5).join('<i class="sx-skel"></i>') + '</div></div>');
    body.appendChild(wrap);
    ready().then(function (list) {
      wrap.innerHTML = '';
      var p = prefs(c);
      STICKER_STYLES.forEach(function (id) {
        var st = styleById(list, id);
        if (!st) return;
        var row = c.h('<div class="sx-wi-srow" data-style="' + c.esc(id) + '"><div class="sx-wi-srow-h"><div><b>' + c.esc(st.name) + '</b><small>' + c.esc(String(st.description || '').split(/\.\s/)[0].replace(/\.$/, '')) + '</small></div><button type="button" class="sx-link">See all ' + (st.count || '') + '</button></div><div class="sx-wi-tiles" role="list" aria-label="' + c.esc(st.name) + ' stickers"></div></div>');
        var g = row.querySelector('.sx-wi-tiles');
        var o = optsFor(c, st, p);
        STICKER_SAMPLE.forEach(function (name) { var t = addTile(c, st, name, o, p); t.setAttribute('data-lazy', name); g.appendChild(t); });
        row.querySelector('.sx-link').setAttribute('aria-label', 'See all ' + st.name + ' icons');
        row.querySelector('.sx-link').onclick = function () { p.style = st.id; savePrefs(c, p); c.S.panelOpts.wiMode = 'browse'; c.openPanel('elements', { tab: 'icons' }); };
        wrap.appendChild(row);
        popularAcross().catch(function () {}).then(function () { lazyPaint(c, g, st.id, o); });
      });
      if (!wrap.children.length) wrap.appendChild(U.note(c, 'Sticker styles are not available yet.', 'is-muted'));
    }).catch(function () { wrap.innerHTML = ''; wrap.appendChild(U.note(c, 'Sticker styles need a connection the first time. Stickers above work offline.', 'is-muted')); });
  };
  P._withIconsSearch = function (c, host, q) {
    ready().then(function (list) {
      var p = prefs(c);
      var st = styleById(list, p.style) || list[0];
      var res = LE.assets.search(q, { set: 'withicons', style: st.id, limit: 48 }) || [];
      if (!res.length) { if (!host.children.length) host.appendChild(U.note(c, 'Nothing found for “' + q + '”. Try a simpler word like heart, star or arrow.')); return; }
      var g = c.h('<div class="sx-wi-tiles" role="list"></div>');
      var o = optsFor(c, st, p);
      res.forEach(function (r) { var t = addTile(c, st, r.name, o, p); t.setAttribute('data-lazy', r.name); g.appendChild(t); });
      var b = U.sec(c, host, 'Icons · ' + st.name);
      b.appendChild(g);
      host.insertBefore(b.parentNode, host.firstChild);
      lazyPaint(c, g, st.id, o);
    }).catch(function () { if (!host.children.length) host.appendChild(U.note(c, 'Nothing found for “' + q + '”. Try a simpler word like heart, star or arrow.')); });
  };
  hook('drop', function (c, d) {
    if (!d.el) return false;
    var item;
    try { item = JSON.parse(d.el); } catch (e) { return false; }
    if (!item || item.kind !== 'wi') return false;
    ready().then(function (list) {
      var nm = iconName(item.id);
      var st = nm && styleById(list, nm.style);
      if (st) addIcon(c, item.id, st, prefs(c), d.at);
    });
    return true;
  });

  /* ---------- Selection, Esc and undo ---------- */
  hook('select', function (c, ids) {
    endPreview(c);
    var sel = selIcons(c);
    /* Warm the selected icons' files now, so the switcher opens with every style ready. */
    if (sel.length && LE.assets && LE.assets.withiconsHas) sel.slice(0, 12).forEach(function (l) { var s = srcOf(c, l); if (s.wi) queued(function () { return across(s.wi).catch(function () {}); }); });
    if (c.S.panel !== 'elements' || c.S.panelOpts.tab !== 'icons') return;
    var key = selKey(c);
    if (key === lastKey) return;
    lastKey = key;
    if (justAdded) { justAdded = null; return; }   /* the icon just added from this tab: stay on the grid */
    c.S.panelOpts.wiMode = '';
    c.renderPanel(true);
    if (sel.length && c.E && c.E.panelBody) c.E.panelBody.scrollTop = 0;
  });
  hook('escape', function (c) { return endPreview(c); });
  hook('history', function (c) {
    if (PV) { PV = null; c.S.silent = false; }
    /* After an undo, forget colour notes that belong to a style the icon no longer has. */
    var map = c.S.project ? side(c) : null;
    if (!map) return;
    Object.keys(map).forEach(function (id) {
      var l = c.L(id), nm = l && iconName(l.assetId);
      if (!l || !nm || map[id].style !== nm.style || map[id].name !== nm.name) delete map[id];
    });
  });
  hook('panel-close', function (c) { endPreview(c); });

  /* For tests, agents and the command line: the switcher's operations without the pointer. */
  P._iconSwitch = {
    preview: function (c, styleId, scope) { var ls = scope === 'page' ? pageIcons(c) : selIcons(c); var plan = stylePlan(c, ls, styleId, prefs(c)); preview(c, plan); return plan.length; },
    commit: function (c, styleId, scope) { endPreview(c); var ls = scope === 'page' ? pageIcons(c) : selIcons(c); return commit(c, stylePlan(c, ls, styleId, prefs(c))); },
    swap: function (c, name) { endPreview(c); var p = prefs(c); return commit(c, swapPlan(c, selIcons(c), name, p.style, p)); },
    cancel: function (c) { return endPreview(c); },
    warm: function (names) { return Promise.all(names.map(function (n) { return across(n); })); },
    previewing: function () { return !!PV; }
  };
})();

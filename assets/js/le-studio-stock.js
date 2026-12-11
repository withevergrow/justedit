/* JustEdit Design Studio: the stock photo gallery (module "stockui" in le-studio-lazy.js; styles in studio-stock.css).
   - The JustEdit collection (assets/data/stock-local.json, read through LE.stockLocal when it is loaded) comes first and
     works offline with no key. Online libraries (LE.stock: Pexels, Pixabay, Unsplash, Openverse) join a search only once the
     person connected them and typed a search: nothing leaves the device before that.
   - Two layouts of one gallery: inline (Uploads → Stock photos, the replace sheet) and a wide overlay (a full-height sheet on
     phones) with collections, filters, favourites and recents. A lightbox shows a large preview with details, attribution and
     edit-before-insert (aspect crop, rotate, flip, looks from LE.presets.filters, light) and the actions Add to page, Replace
     selected image, Set as background and Download. Each insert is one undo step.
   - "Connect a photo library": a guided, numbered flow per provider; Verify makes one test request only when pressed. Keys stay
     in localStorage le-stock-keys (LE.stock.setKeys); favourites, recents and switches are per-device conveniences. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};

  /* ---------- Constants ---------- */
  var CATS = [
    ['portrait-business', 'Business portraits'], ['portrait-lifestyle', 'Lifestyle portraits'], ['product-beauty', 'Beauty products'],
    ['product-tech', 'Tech products'], ['product-luxury', 'Luxury products'], ['fashion', 'Fashion'], ['food', 'Food'],
    ['drinks-coffee', 'Drinks & coffee'], ['interiors', 'Interiors'], ['architecture', 'Architecture'], ['real-estate', 'Real estate'],
    ['travel-landscape', 'Travel & landscape'], ['nature-botanical', 'Nature & botanical'], ['wellness-fitness', 'Wellness & fitness'],
    ['events-celebration', 'Events & celebration'], ['wedding', 'Wedding'], ['kids-family', 'Kids & family'], ['education', 'Education'],
    ['business-office', 'Business & office'], ['abstract-gradient', 'Abstract & gradient'], ['texture-paper-marble', 'Paper & marble textures'],
    ['luxury-backdrop', 'Luxury backdrops'], ['seasonal-holiday', 'Seasonal & holiday'], ['automotive', 'Automotive'], ['pets', 'Pets'],
    ['people-photo', 'People photos'], ['campaign-drinks', 'Drink mockups'], ['nappy', 'Nappy']
  ];
  var CAT_NAME = {};
  CATS.forEach(function (c) { CAT_NAME[c[0]] = c[1]; });
  var COLORS = [['red', 'Red', '#D93A3A'], ['orange', 'Orange', '#EE8A2C'], ['yellow', 'Yellow', '#F2CB3A'], ['green', 'Green', '#3E9B55'],
    ['teal', 'Teal', '#2A9D9A'], ['blue', 'Blue', '#2F6BDB'], ['purple', 'Purple', '#7E55C9'], ['pink', 'Pink', '#E26AA6'],
    ['brown', 'Brown', '#8A5A3B'], ['black', 'Black', '#161616'], ['white', 'White', '#FFFFFF'], ['gray', 'Gray', '#8E8E93'], ['bw', 'Black and white', 'linear-gradient(135deg,#161616 50%,#FFFFFF 50%)']];
  var ORIENTS = [['', 'Any'], ['landscape', 'Landscape'], ['portrait', 'Portrait'], ['square', 'Square']];
  var ASPECTS = [['orig', 'Original', 0], ['1:1', 'Square', 1], ['4:5', '4:5', 0.8], ['3:2', '3:2', 1.5], ['16:9', '16:9', 16 / 9], ['9:16', '9:16', 9 / 16], ['2:3', '2:3', 2 / 3]];
  var LOOK_NAMES = { vivid: 'Vivid', warm: 'Warm', cool: 'Cool', cinematic: 'Cinematic', mono: 'Mono', film: 'Film', fade: 'Fade', golden: 'Golden', noir: 'Noir', portrait: 'Portrait', vintage: 'Vintage' };
  var LIGHT = [['brightness', 'Brightness', -100, 100], ['contrast', 'Contrast', -100, 100], ['saturation', 'Saturation', -100, 100], ['warmth', 'Warmth', -60, 60]];
  var LOCAL_LICENSE = 'JustEdit library: free to use in your designs, no credit needed';
  var PAGE_LOCAL = 48, PER_ONLINE = 24;
  var LS_FAV = 'le-stock-favs', LS_RECENT = 'le-stock-recent', LS_SOURCES = 'le-stock-sources';

  var SVG = {
    expand: '<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>',
    gallery: '<rect x="3" y="3" width="7.5" height="9" rx="1.6"/><rect x="13.5" y="3" width="7.5" height="5.5" rx="1.6"/><rect x="13.5" y="11.5" width="7.5" height="9.5" rx="1.6"/><rect x="3" y="15" width="7.5" height="6" rx="1.6"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/>',
    play: '<rect x="3" y="5" width="18" height="14" rx="3.5"/><path d="M10 9.2v5.6l4.8-2.8z"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l8.5-8.5M16 7l2.5 2.5M14 9l2 2"/>',
    left: '<path d="M15 5l-7 7 7 7"/>',
    right: '<path d="M9 5l7 7-7 7"/>',
    library: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 15l4.5-4.5 4 4 3-3 5.5 5.5"/><circle cx="15.5" cy="9" r="1.5"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.6 3.6 5.6 3.6 8.5s-1 5.9-3.6 8.5c-2.6-2.6-3.6-5.6-3.6-8.5s1-5.9 3.6-8.5z"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    offline: '<path d="M3 3l18 18M8.5 16.5a5 5 0 017 0M5 13a10 10 0 015-2.7M19 13a10 10 0 00-3.2-2.2M2 9.5a15 15 0 015.2-3M22 9.5A15 15 0 0011 5"/><circle cx="12" cy="20" r=".8"/>',
    rotL: '<path d="M4.5 9.5A8 8 0 1112 20"/><path d="M4 4.5v5h5"/>',
    rotR: '<path d="M19.5 9.5A8 8 0 1012 20"/><path d="M20 4.5v5h-5"/>',
    heartFill: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0112 7.3a4.3 4.3 0 017.5 2.5C19.5 15.4 12 20 12 20z" fill="currentColor"/>'
  };
  function svg(name) { return '<svg class="sx-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (SVG[name] || '') + '</svg>'; }

  /* ---------- Small helpers ---------- */
  var studio = null;
  function C() { return studio || window.LEStudio; }
  function api() { return LE.stock || null; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  function el(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
  function ic(name) { var c = C(); return c && c.ic ? c.ic(name) : ''; }
  function toast(msg) { var c = C(); if (c && c.toast) c.toast(msg); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rootPath() {
    var r = document.documentElement.getAttribute('data-root') || '';
    if (r && r.charAt(r.length - 1) !== '/') r += '/';
    if (!r) r = /\/(studio|pdf-studio)\//.test(location.pathname) ? '../' : '';
    return r;
  }
  function urlOf(p) {
    p = String(p || '');
    if (/^https:\/\/[^\s"'<>]+$/i.test(p)) return p;
    if (/^assets\/[\w\/.-]+$/.test(p)) return rootPath() + p;
    return '';
  }
  function safeHttps(u) { return typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : ''; }
  function tail(secret) { secret = String(secret || ''); return secret ? '••••' + secret.slice(-4) : ''; }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function reduced() { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function online() { return typeof navigator === 'undefined' || navigator.onLine !== false; }
  /* Folders on this device (le-studio-folders.js): a source like a library, src "folder:<id>"; its photos also join a typed
     search under All. Loaded on first use; window event "le-folders" says it changed. */
  function FO() { return window.LEStudioFolders || null; }
  function folderId() { return /^folder:/.test(st.src) ? st.src.slice(7) : ''; }
  function withFolders(fn) {
    if (FO()) { fn(FO()); return; }
    if (LE.modules && LE.modules.need) LE.modules.need('folders').then(function () { if (FO()) fn(FO()); }, function () {});
  }
  function canFolders() { return typeof window.showDirectoryPicker === 'function' || 'webkitdirectory' in document.createElement('input'); }
  function hadFolders() { try { return +localStorage.getItem('le-folders') > 0; } catch (e) { return false; } }
  function folderInfo() { var id = folderId(); return id && FO() && FO().info ? FO().info(id) : null; }
  /* Under All, a search shows the best folder matches first (up to FOLDER_HEAD), then the collection and online libraries;
     the count line links to the rest. */
  var FOLDER_HEAD = 24;
  function fnum(n) { try { return Number(n).toLocaleString('en-GB'); } catch (e) { return String(n); } }
  function folderSlice() {
    st.folderN = 0; st.folderTop = '';
    if (!(st.src === 'all' && st.q && st.view === 'browse' && FO())) return [];
    var all = FO().search(st.q, 5000, { fresh: true }), by = {}, top = '', n = 0;
    all.forEach(function (x) { if (x.bad) return; n++; by[x.fid] = (by[x.fid] || 0) + 1; if (!top || by[x.fid] > by[top]) top = x.fid; });
    st.folderN = n; st.folderTop = top;
    return all.slice(0, FOLDER_HEAD);
  }
  function fmtSize(w, h) { return w && h ? w + ' × ' + h + ' px' : ''; }

  /* ---------- Providers and connection ---------- */
  /* Libraries that need no key (Openverse) first, so nothing on screen leads with "get a key". */
  /* providers('vector') adds the vector-only libraries (Iconify); every other view lists the photo libraries. */
  function providers(kind) {
    var a = api();
    var list = a && a.providers ? (a.providers(kind === 'vector' ? { kind: 'vector' } : undefined) || []).filter(function (p) { return p && p.id; }) : [];
    return list.map(function (p, i) { return { p: p, i: i }; }).sort(function (x, y) { return (x.p.needsKey ? 1 : 0) - (y.p.needsKey ? 1 : 0) || x.i - y.i; }).map(function (x) { return x.p; });
  }
  function provider(id) { return providers().filter(function (p) { return p.id === id; })[0] || null; }
  function sources() { var s = lsGet(LS_SOURCES, {}); return s && typeof s === 'object' && !Array.isArray(s) ? s : {}; }
  function setSource(id, on) { var s = sources(); s[id] = !!on; lsSet(LS_SOURCES, s); try { window.dispatchEvent(new CustomEvent('le-stock-sources', { detail: { id: id, on: !!on } })); } catch (e) {} }
  /* Connected: a key is saved, or (Openverse, which needs none) on unless the person switched it off (owner decision,
     18 Nov 2026: Openverse results appear with no setup). It still joins only a typed search, never the opening view. */
  function connected(p) {
    if (!p) return false;
    if (p.needsKey) return !!p.hasKey;
    return sources()[p.id] !== false;
  }
  /* The one question for every online library (LE.stock.consent: "allow", "deny" or "" not asked yet). */
  function consent() { var a = api(); return a && a.consent ? a.consent() : 'allow'; }
  function setConsent(v) { var a = api(); if (a && a.setConsent) a.setConsent(v); }
  /* Would a typed search ask the libraries, once allowed? (kind "vector": only the libraries that have vector search) */
  function askable(kind) { return online() && providers(kind).some(function (p) { return connected(p) && p.status !== 'rate-limited' && (!kind || (p.supports && p.supports.vector)); }); }
  function providerName(id) {
    if (id === 'justedit') return 'JustEdit';
    if (id === 'pool') return 'JustEdit samples';
    if (id === 'folder') return 'Your folder';
    var p = provider(id);
    return p ? p.name : String(id || '');
  }

  /* ---------- Favourites and recents (this device only) ---------- */
  var FIELDS = ['key', 'provider', 'id', 'cat', 'file', 'thumb', 'tiny', 'preview', 'alt', 'author', 'authorUrl', 'pageUrl', 'license', 'attribution', 'color'];
  var HIT_FIELDS = ['id', 'provider', 'thumb', 'importUrl', 'photographer', 'photographerUrl', 'pageUrl', 'license', 'attribution', 'downloadLocation', 'preview', 'tiny', 'alt', 'color'];
  function snapshot(it) {
    var o = { local: !!it.local, w: Number(it.w) || 0, h: Number(it.h) || 0, at: Number(it.at) || Date.now() };
    FIELDS.forEach(function (k) { if (it[k] != null && typeof it[k] !== 'object') o[k] = String(it[k]).slice(0, 600); });
    if (it.tags) o.tags = (it.tags || []).slice(0, 12).map(String);
    if (it.hit) { o.hit = { w: Number(it.hit.w) || 0, h: Number(it.hit.h) || 0, filesize: Number(it.hit.filesize) || null }; HIT_FIELDS.forEach(function (k) { if (typeof it.hit[k] === 'string') o.hit[k] = it.hit[k].slice(0, 600); }); }
    if (it.source) o.source = it.source;
    return o;
  }
  /* Read back defensively: only our own asset paths and https links survive. */
  function revive(o) {
    if (!o || typeof o !== 'object' || typeof o.key !== 'string') return null;
    var it = snapshot(o);
    it.thumb = urlOf(o.thumb) ? o.thumb : '';
    it.file = o.file && urlOf(o.file) ? o.file : '';
    it.preview = urlOf(o.preview) ? o.preview : it.thumb;
    if (!it.thumb) return null;
    if (it.local && !it.file) return null;
    if (!it.local && (!it.hit || !(safeHttps(it.hit.importUrl) || safeHttps(it.hit.thumb)))) return null;
    ['pageUrl', 'authorUrl', 'tiny'].forEach(function (k) { if (it[k] && !safeHttps(it[k])) delete it[k]; });
    return it;
  }
  /* Pixabay's image links are valid for 24 hours and may not be kept as permanent links (pixabay.com/api/docs): a Pixabay
     favourite or recent is kept for a day, then dropped (the photo itself, once used in a design, stays there). */
  var PIXABAY_KEEP = 24 * 60 * 60 * 1000;
  function lapsed(o) { return o && o.provider === 'pixabay' && !(Date.now() - (Number(o.at) || 0) < PIXABAY_KEEP); }
  function listOf(k) { var a = lsGet(k, []); return Array.isArray(a) ? a.filter(function (o) { return !lapsed(o); }).map(revive).filter(Boolean) : []; }
  function isFav(it) { return listOf(LS_FAV).some(function (x) { return x.key === it.key; }); }
  function toggleFav(it) {
    if (it && it.provider === 'folder') return false;   /* your own photo: no favourite (it would put its path in localStorage) */
    var a = listOf(LS_FAV), i = -1;
    a.forEach(function (x, n) { if (x.key === it.key) i = n; });
    if (i >= 0) a.splice(i, 1); else a.unshift(snapshot(it));
    if (!lsSet(LS_FAV, a.slice(0, 300))) toast('This browser blocked saving favourites.');
    return i < 0;
  }
  function addRecent(it) {
    if (it && it.provider === 'folder') return;   /* file names and paths stay out of localStorage */
    var a = listOf(LS_RECENT).filter(function (x) { return x.key !== it.key; });
    a.unshift(snapshot(it));
    lsSet(LS_RECENT, a.slice(0, 60));
  }

  /* ---------- The JustEdit collection ---------- */
  function fromNappy(it) { return it && it.local && it.source && it.source.provider === 'Nappy'; }
  var libFlight = null;
  function fromLocal(m) {
    // Templates resolve the original row. Only the picker uses its replacement.
    if (m && m.picker) m = Object.assign({ cat: m.cat, tags: m.tags, featured: m.featured }, m.picker);
    if (!m || typeof m.id !== 'string' || !urlOf(m.file)) return null;
    var w = Number(m.w) || 0, h = Number(m.h) || 0;
    var nappy = m.credit && m.credit.source === 'Nappy' && /^https:\/\/nappy\.co\/photo\/[\w-]+$/.test(m.credit.url);
    var source = nappy ? { provider: 'Nappy', photographer: m.credit.author, pageUrl: m.credit.url,
      license: m.credit.license, licenseUrl: m.credit.licenseUrl } : { provider: 'justedit' };
    return {
      key: 'le:' + m.id, provider: 'justedit', local: true, id: m.id, cat: String(m.cat || ''), file: m.file,
      thumb: urlOf(m.thumb) ? m.thumb : m.file, preview: m.file, w: w || 1000, h: h || 1000, alt: String(m.alt || ''),
      tags: Array.isArray(m.tags) ? m.tags.slice(0, 20).map(String) : [], author: nappy ? m.credit.author : 'JustEdit',
      pageUrl: source.pageUrl, license: source.license || LOCAL_LICENSE,
      source: source, model: typeof m.model === 'string' ? m.model.slice(0, 120) : '',
      featured: Number(m.featured) > 0 ? Math.floor(Number(m.featured)) : 0,
      full: typeof m.full === 'string' && /\.jpe?g$/i.test(m.full) && urlOf(m.full) ? m.full : '',
      fw: Number(m.fw) || 0, fh: Number(m.fh) || 0, fbytes: Number(m.fbytes) || 0
    };
  }
  function fromPool(p) {
    if (!p || !p.id || !urlOf(p.file)) return null;
    var source = { provider: 'pool', photographer: String(p.photographer || ''), license: String(p.license || ''), attribution: String(p.attribution || ''), pageUrl: safeHttps(p.url) };
    return { key: 'pool:' + p.id, provider: 'pool', local: true, id: p.id, cat: '', file: p.file, thumb: p.file, preview: p.file, w: Number(p.w) || 640, h: Number(p.h) || 640,
      alt: String(p.query || ''), tags: String(p.query || '').split(/\s+/), author: source.photographer, license: source.license, attribution: source.attribution, pageUrl: source.pageUrl, source: source };
  }
  function getJson(path) {
    return fetch(rootPath() + path, { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  /* Manifest through LE.stockLocal when that resolver is loaded, else straight from the file; a missing or partial library
     falls back to the sample pool so the gallery is never empty offline. */
  function library() {
    if (libFlight) return libFlight;
    var SL = LE.stockLocal;
    var man = SL && typeof SL.load === 'function' ? Promise.resolve().then(function () { return SL.load(); }).catch(function () { return getJson('assets/data/stock-local.json'); }) : getJson('assets/data/stock-local.json');
    libFlight = Promise.all([man, getJson('assets/data/stock-synonyms.json')]).then(function (both) {
      var m = both[0];
      Search.words(both[1]);
      var seen = {};
      var list = (m && Array.isArray(m.images) ? m.images : []).map(fromLocal).filter(function (it) { if (!it || seen[it.key]) return false; seen[it.key] = 1; return true; });
      if (list.length) return list;
      return getJson('assets/data/collages/photos.json').then(function (d) { return ((d && d.photos) || []).map(fromPool).filter(Boolean); });
    }).then(function (list) { Search.index(list); return list; }).catch(function () { return []; });
    libFlight.then(function (list) { if (!list.length) libFlight = null; });
    return libFlight;
  }
  function catCounts(list) { var n = {}; list.forEach(function (it) { if (it.cat) n[it.cat] = (n[it.cat] || 0) + 1; }); return n; }
  function orientOf(it) { var r = (it.w || 1) / (it.h || 1); return r > 1.08 ? 'landscape' : r < 0.92 ? 'portrait' : 'square'; }
  /* ---------- Search over the JustEdit collection: offline, as you type ----------
     An inverted index of stems (light English stemming) over tags (weight 3), category names (2.5), ids (2) and alt text
     (1.5). A query word matches its stem exactly (1), a synonym from assets/data/stock-synonyms.json (0.85), a prefix while
     typing (0.75) or, failing those, a near spelling (0.6, one edit up to six letters, two from seven): "cofee" finds
     coffee and offers "Did you mean coffee?". Several words AND together; when nothing has them all, the photos with the
     most of them follow (partial). Featured and stronger-model photos get a small boost. Best-first browse order mixes
     categories so neighbours differ. */
  var Search = (function () {
    var W = { groups: [], colors: {}, people: [], peopleCats: [], stop: [], suggest: [] };
    var stop = {}, groupsOf = {}, groupStems = [], colorStems = {}, peopleStems = {}, peopleCats = {};
    var list = [], post = {}, vocab = [], surface = {}, rawWords = {}, rawList = [], stemsOf = [], hasPeople = [], order0 = null, catOrder = {};
    function norm(s) {
      s = String(s || '').toLowerCase();
      try { s = s.normalize('NFD').replace(/[̀-ͯ]/g, ''); } catch (e) {}
      return s.replace(/&/g, ' and ');
    }
    function words(s) { return norm(s).split(/[^a-z0-9]+/).filter(Boolean); }
    function stem(w) {
      if (w.length <= 3 || /^\d+$/.test(w)) return w;
      if (/ies$/.test(w) && w.length > 4) w = w.slice(0, -3) + 'y';
      else if (/(sses|xes|ches|shes|zes)$/.test(w)) w = w.slice(0, -2);
      else if (/s$/.test(w) && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
      if (/ing$/.test(w) && w.length > 5) { w = w.slice(0, -3); if (/([^aeiouls])\1$/.test(w)) w = w.slice(0, -1); }
      else if (/ed$/.test(w) && w.length > 4) { w = w.slice(0, -2); if (/([^aeiouls])\1$/.test(w)) w = w.slice(0, -1); }
      if (w.length > 3 && /e$/.test(w)) w = w.slice(0, -1);
      return w;
    }
    /* Optimal string alignment distance, stopping once it exceeds max. */
    function dist(a, b, max) {
      if (Math.abs(a.length - b.length) > max) return max + 1;
      var prev2 = null, prev = [], cur, i, j;
      for (j = 0; j <= b.length; j++) prev[j] = j;
      for (i = 1; i <= a.length; i++) {
        cur = [i];
        var low = i;
        for (j = 1; j <= b.length; j++) {
          var c = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
          var v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + c);
          if (prev2 && i > 1 && j > 1 && a.charCodeAt(i - 1) === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === b.charCodeAt(j - 1)) v = Math.min(v, prev2[j - 2] + 1);
          cur[j] = v;
          if (v < low) low = v;
        }
        if (low > max) return max + 1;
        prev2 = prev; prev = cur;
      }
      return prev[b.length];
    }
    function setWords(data) {
      if (!data || typeof data !== 'object') return;
      W = data;
      stop = {}; groupsOf = {}; groupStems = []; colorStems = {}; peopleStems = {}; peopleCats = {};
      (Array.isArray(data.stop) ? data.stop : []).forEach(function (w) { stop[norm(w)] = 1; });
      (Array.isArray(data.groups) ? data.groups : []).slice(0, 2000).forEach(function (g, gi) {
        if (!Array.isArray(g)) return;
        var stems = [];
        g.slice(0, 80).forEach(function (w) { words(w).forEach(function (x) { var s = stem(x); stems.push(s); (groupsOf[s] = groupsOf[s] || []).push(gi); }); });
        groupStems[gi] = stems;
      });
      var cols = data.colors && typeof data.colors === 'object' ? data.colors : {};
      Object.keys(cols).forEach(function (k) { if (Array.isArray(cols[k])) colorStems[k] = cols[k].map(function (w) { return stem(norm(w)); }); });
      (Array.isArray(data.people) ? data.people : []).forEach(function (w) { peopleStems[stem(norm(w))] = 1; });
      (Array.isArray(data.peopleCats) ? data.peopleCats : []).forEach(function (c) { peopleCats[c] = 1; });
      if (list.length) index(list);
    }
    function index(items) {
      list = items || [];
      post = {}; surface = {}; rawWords = {}; stemsOf = []; hasPeople = []; order0 = null; catOrder = {};
      CATS.forEach(function (c, i) { catOrder[c[0]] = i; });
      var seenCat = {};
      list.forEach(function (it, i) {
        it._i = i;
        it._pos = seenCat[it.cat] = (seenCat[it.cat] || 0) + 1;
        var mine = {};
        function add(text, w) {
          words(text).forEach(function (x) {
            var s = stem(x);
            if (!s || stop[x] || (x.length < 2 && !/\d/.test(x))) return;
            var p = post[s] || (post[s] = {});
            if (!(p[i] >= w)) p[i] = w;
            if (!surface[s] || x.length < surface[s].length) surface[s] = x;
            rawWords[x] = s;
            mine[s] = 1;
          });
        }
        add((it.tags || []).join(' '), 3);
        add((it.cat || '').replace(/-/g, ' ') + ' ' + (CAT_NAME[it.cat] || ''), 2.5);
        add(String(it.id || '').replace(/[-_]\d+$/, ''), 2);
        add(it.alt, 1.5);
        stemsOf[i] = mine;
        hasPeople[i] = !!peopleCats[it.cat] || Object.keys(mine).some(function (s) { return peopleStems[s]; });
      });
      vocab = Object.keys(post);
      rawList = Object.keys(rawWords);
    }
    function tier(it) {
      var m = String(it.model || '').toLowerCase();
      if (/flux/.test(m) && /(pro|max|ultra|flex)/.test(m)) return 0;
      if (/flux/.test(m)) return 1;
      return 2;
    }
    function quality(it) { return (it.featured ? 2 + Math.max(0, 1 - it.featured / 200) : 0) + (2 - tier(it)) * 0.15; }
    /* Best first: featured by rank, then a round-robin over categories (stronger models lead each), never the same
       category twice in a row when another is available. */
    function spread(items, keyFn, after) {
      var queues = {}, cats = [];
      items.forEach(function (it) { var c = it.cat || '_'; if (!queues[c]) { queues[c] = []; cats.push(c); } queues[c].push(it); });
      cats.forEach(function (c) { queues[c].sort(keyFn); });
      var out = [], taken = {}, last = after || '', prev = '';
      for (var n = 0; n < items.length; n++) {
        var best = null, bestKey = null;
        for (var k = 0; k < cats.length; k++) {
          var c = cats[k], q = queues[c];
          if (!q.length) continue;
          var head = q[0];
          var key = [c === last ? 2 : c === prev ? 1 : 0, taken[c] || 0, head.featured || 1e6, tier(head), catOrder[c] == null ? 99 : catOrder[c]];
          if (!bestKey || cmp(key, bestKey) < 0) { best = c; bestKey = key; }
        }
        out.push(queues[best].shift());
        taken[best] = (taken[best] || 0) + 1;
        prev = last; last = best;
      }
      return out;
    }
    function cmp(a, b) { for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1; return 0; }
    function within(a, b) { return cmp([a.featured || 1e6, tier(a), a._pos || 0], [b.featured || 1e6, tier(b), b._pos || 0]); }
    function browse(cat) {
      if (cat) return list.filter(function (it) { return it.cat === cat; }).sort(within);
      if (order0) return order0;
      var feat = list.filter(function (it) { return it.featured; }).sort(function (a, b) { return a.featured - b.featured; });
      /* Featured keep their rank, only nudged apart so neighbours differ. */
      var picks = [];
      while (feat.length) {
        var i = 0;
        while (i < feat.length && picks.length && feat[i].cat === picks[picks.length - 1].cat) i++;
        picks.push(feat.splice(i < feat.length ? i : 0, 1)[0]);
      }
      order0 = picks.concat(spread(list.filter(function (it) { return !it.featured; }), within, picks.length ? picks[picks.length - 1].cat : ''));
      return order0;
    }
    /* Candidate index terms for one query word: { stem: score }, plus how it matched. */
    function expand(raw, last) {
      var s = stem(raw), cand = {}, how = '';
      function put(t, v) { if (post[t] && !(cand[t] >= v)) cand[t] = v; }
      if (post[s]) { put(s, 1); how = 'exact'; }
      (groupsOf[s] || []).forEach(function (g) { groupStems[g].forEach(function (t) { put(t, 0.85); }); });
      if (!how && Object.keys(cand).length) how = 'synonym';
      if (last && raw.length >= 2) {
        var pre = 0;
        for (var i = 0; i < rawList.length && pre < 40; i++) {
          var rw = rawList[i];
          if (rw.length > raw.length && rw.indexOf(raw) === 0 && !(cand[rawWords[rw]] >= 0.75)) { put(rawWords[rw], 0.75); pre++; }
        }
        if (!how && pre) how = 'prefix';
      }
      var fix = '';
      /* A near spelling, unless the word is one we know (a synonym word with no photos yet is not a typo). Short
         words keep their first letter: most typos are not there. */
      if (!how && s.length >= 3 && !groupsOf[s]) {
        var max = s.length >= 7 ? 2 : s.length >= 4 ? 1 : 0, bestD = max + 1;
        if (max) vocab.forEach(function (t) {
          if (s.length < 6 && t.charAt(0) !== s.charAt(0)) return;
          var d = dist(s, t, max);
          if (d <= max) {
            put(t, 0.6 - 0.1 * (d - 1));
            (groupsOf[t] || []).forEach(function (g) { groupStems[g].forEach(function (u) { put(u, 0.5); }); });
            if (d < bestD || (d === bestD && fix && Object.keys(post[t]).length > Object.keys(post[fix]).length)) { bestD = d; fix = t; }
          }
        });
        if (fix) how = 'fuzzy';
      }
      return { raw: raw, stem: s, cand: cand, how: how, fix: fix ? surface[fix] || fix : '' };
    }
    function query(q) {
      var toks = words(q).filter(function (w) { return !stop[w]; });
      if (!toks.length) return null;
      var ex = toks.map(function (w, i) { return expand(w, i === toks.length - 1); });
      var scores = {}, hits = {}, terms = {};
      ex.forEach(function (e, ti) {
        Object.keys(e.cand).forEach(function (t) {
          var p = post[t], v = e.cand[t];
          terms[t] = 1;
          Object.keys(p).forEach(function (i) {
            var sc = v * p[i];
            var key = i + ':' + ti;
            if (!(scores[key] >= sc)) scores[key] = sc;
          });
        });
      });
      Object.keys(scores).forEach(function (k) { var i = k.split(':')[0]; hits[i] = hits[i] || { n: 0, s: 0 }; hits[i].n++; hits[i].s += scores[k]; });
      var ids = Object.keys(hits);
      var all = ids.filter(function (i) { return hits[i].n === ex.length; });
      var partial = !all.length && ids.length > 0 && ex.length > 1;
      var pick = all.length ? all : partial ? ids : [];
      pick.sort(function (a, b) {
        var A = hits[a], B = hits[b];
        if (A.n !== B.n) return B.n - A.n;
        var d = (B.s + quality(list[b])) - (A.s + quality(list[a]));
        return d || a - b;
      });
      var fixed = ex.some(function (e) { return e.how === 'fuzzy'; });
      return {
        items: pick.map(function (i) { return list[i]; }), partial: partial, terms: terms,
        suggest: fixed ? ex.map(function (e) { return e.how === 'fuzzy' ? e.fix : e.raw; }).join(' ') : '',
        missing: ex.filter(function (e) { return !e.how; }).map(function (e) { return e.raw; })
      };
    }
    function color(it, c) {
      var i = list[it._i] === it ? it._i : -1, set = colorStems[c];
      if (i < 0 || !set) return true;
      return set.some(function (s) { return stemsOf[i][s]; });
    }
    function people(it) { return list[it._i] === it ? hasPeople[it._i] : false; }
    function peopleKnown() { var y = 0; hasPeople.forEach(function (v) { if (v) y++; }); return y > 0 && y < hasPeople.length; }
    /* Suggested searches that find photos in this library. */
    function suggestions(n) {
      var out = [];
      (Array.isArray(W.suggest) ? W.suggest : []).forEach(function (w) { var r = query(w); if (r && r.items.length && out.length < n) out.push(w); });
      if (out.length < n) {
        var freq = {};
        list.forEach(function (it) { (it.tags || []).forEach(function (t) { t = norm(t); if (!stop[t]) freq[t] = (freq[t] || 0) + 1; }); });
        Object.keys(freq).sort(function (a, b) { return freq[b] - freq[a]; }).forEach(function (t) { if (out.length < n && out.indexOf(t) < 0) out.push(t); });
      }
      return out;
    }
    function mark(text, terms) {
      if (!terms) return esc(text);
      return String(text || '').split(/([A-Za-zÀ-ɏ0-9]+)/).map(function (part, i) {
        if (i % 2 === 0) return esc(part);
        return terms[stem(norm(part))] ? '<mark>' + esc(part) + '</mark>' : esc(part);
      }).join('');
    }
    return { words: setWords, index: index, query: query, browse: browse, color: color, people: people, peopleKnown: peopleKnown, suggestions: suggestions, mark: mark, stem: stem, dist: dist, tier: tier };
  })();

  /* ---------- Online hits ---------- */
  function fromHit(hit) {
    if (!hit || !hit.id || !hit.provider || !(safeHttps(hit.thumb) || safeHttps(hit.importUrl))) return null;
    return {
      key: hit.provider + ':' + hit.id, provider: hit.provider, id: String(hit.id), hit: hit, thumb: safeHttps(hit.thumb) || safeHttps(hit.importUrl),
      tiny: safeHttps(hit.tiny), preview: safeHttps(hit.preview) || safeHttps(hit.thumb), w: Number(hit.w) || 1000, h: Number(hit.h) || 1000,
      alt: String(hit.alt || ''), author: String(hit.photographer || ''), authorUrl: safeHttps(hit.photographerUrl), pageUrl: safeHttps(hit.pageUrl),
      license: String(hit.license || ''), attribution: String(hit.attribution || ''), color: /^#[0-9a-f]{6}$/i.test(hit.color || '') ? hit.color : ''
    };
  }
  function licText(it) {
    var l = it.license || '';
    if (/^(by|by-[a-z-]+|cc0)$/i.test(l)) return 'CC ' + l.toUpperCase();
    if (/^pdm$/i.test(l)) return 'Public domain';
    return l;
  }

  /* ---------- Gallery state (one per page; the inline view and the overlay share it) ---------- */
  var st = {
    q: '', src: 'all', cat: '', orient: '', color: '', people: '', view: 'browse', hl: null, fix: '', partial: false, missing: [], qAt: 0,
    lib: [], localList: [], localShown: 0, items: [], online: {}, gen: 0, notes: {}, ready: false, lastQ: '', waitOnline: false
  };
  var views = [];   /* mounted gallery views: { root, grid, wide, paint() } */
  /* (offline too: answers kept on this device still show; a search with none says it is skipped) */
  function activeOnline() {
    if (st.view !== 'browse' || st.src === 'local' || consent() !== 'allow') return [];
    return providers().filter(function (p) { return connected(p) && (st.src === 'all' ? !!st.q : st.src === p.id) && p.status !== 'rate-limited'; });
  }
  function onlineQuery() { return st.q || (st.cat ? CAT_NAME[st.cat] : '') || 'nature'; }
  function hasMore() {
    if (st.view !== 'browse') return false;
    if (st.localShown < st.localList.length) return true;
    return Object.keys(st.online).some(function (id) { var o = st.online[id]; return o.more && !o.error; });
  }
  /* The collection for the current search and filters: ranked matches for a query, else best-first. */
  function localResults() {
    var base;
    st.hl = null; st.fix = ''; st.partial = false; st.missing = [];
    var r = st.q ? Search.query(st.q) : null;
    if (r) { base = r.items; st.hl = r.terms; st.fix = r.suggest; st.partial = r.partial; st.missing = r.missing; }
    else base = Search.browse(st.cat);
    return base.filter(function (it) {
      if (st.cat && it.cat !== st.cat) return false;
      if (st.orient && orientOf(it) !== st.orient) return false;
      if (st.color && !Search.color(it, st.color)) return false;
      if (st.people === 'yes' && !Search.people(it)) return false;
      if (st.people === 'no' && Search.people(it)) return false;
      return true;
    });
  }
  var LS_SEARCHES = 'le-stock-searches';
  function recentSearches() { var a = lsGet(LS_SEARCHES, []); return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string' && x.length < 80; }).slice(0, 8) : []; }
  function rememberSearch(q) {
    q = String(q || '').trim();
    if (q.length < 2) return;
    lsSet(LS_SEARCHES, [q].concat(recentSearches().filter(function (x) { return x.toLowerCase() !== q.toLowerCase(); })).slice(0, 8));
  }
  /* Online libraries, one state each (st.online[id]: page, more, loading, error, at): a slow or failing library never holds
     back another, and a new search simply starts a new generation. Answers for an older generation are dropped here, but
     they still land in LE.stock's shared cache, so the next caller (See all, the large gallery) gets them at once. */
  var onlineTimer = 0, slowTimers = {}, restTimers = {}, tickTimer = 0;
  var SLOW_MS = 4000;
  /* A page that adds no photo (Pixabay has no "square" of its own, so a page of 3:2 photos keeps none) asks the next one at
     once, up to this many in a row; then the library is "sparse" for this search and the grid says so. */
  var DRY_PAGES = 4;
  /* Is this library one the current search should ask? */
  function wanted(id) {
    var p = provider(id);
    return !!p && connected(p) && st.view === 'browse' && st.src !== 'local' && consent() === 'allow' && (st.src === 'all' ? !!st.q : st.src === id);
  }
  function anyView() { return views.some(function (v) { return v.root.isConnected; }); }
  function optsFor(id, page) { return { provider: id, page: page, perPage: PER_ONLINE, orientation: st.orient || undefined, color: st.color || undefined }; }
  function run(reset) {
    if (reset !== false) {
      st.gen += 1;
      clearTimeout(onlineTimer);
      st.waitOnline = false;
      st.items = []; st.localShown = 0; st.online = {}; st.notes = {};
      if (st.view === 'favs' || st.view === 'recent') {
        st.items = listOf(st.view === 'favs' ? LS_FAV : LS_RECENT);
        st.localList = [];
        paintAll();
        return;
      }
      st.localList = st.src === 'all' || st.src === 'local' ? localResults() : [];
      /* A new search starts clean: an error a library had on the last one is forgotten. */
      var oq = onlineQuery().toLowerCase();
      if (oq !== st.lastQ) { st.lastQ = oq; var a0 = api(); if (a0 && a0.clearErrors) a0.clearErrors(); }
      st.folderN = 0; st.folderHead = 0;
      if (folderId()) st.localList = FO() ? FO().items(folderId(), st.q, true) : [];
      else { var fh = folderSlice(); st.folderHead = fh.length; if (fh.length) st.localList = fh.concat(st.localList); }
      activeOnline().forEach(function (p) { st.online[p.id] = { page: 0, more: true, loading: false, error: null, at: 0 }; });
      /* A library left out because it is resting rejoins by itself when its rest ends. */
      resting().forEach(function (r) { restLater(r.p.id); });
    }
    more();
  }
  /* Is any library still to answer the first page of this search? (Then the grid shows skeletons, never "No photos".) */
  function pendingOnline() {
    return Object.keys(st.online).some(function (id) { var o = st.online[id]; return o.loading || (!o.error && o.more && o.page === 0); });
  }
  /* With nothing to show yet, is a library that answered still worth asking for its next page? */
  function pagingOnline() {
    return Object.keys(st.online).some(function (id) { var o = st.online[id]; return o.more && !o.loading && !o.error && !o.sparse && o.page > 0; });
  }
  /* Still answering this search (the grid shows skeletons and the count says "Searching…" or "N+"). */
  function loadingNow() {
    return !st.ready || (st.view === 'browse' && (pendingOnline() || (!st.items.length && pagingOnline())));
  }
  /* next: the person asked for more (they scrolled this view, or a filter left nothing to show). Without it, a library
     that already shows a page asks for no other (owner, 20 Nov 2026: opening a view never sends a request on its own). */
  function canMore(next) {
    if (st.view !== 'browse') return false;
    if (st.localShown < st.localList.length) return true;
    return !st.waitOnline && Object.keys(st.online).some(function (id) { var o = st.online[id]; return o.more && !o.loading && !o.error && (next || o.page === 0); });
  }
  /* The next page: one more chunk of our collection, and (when asked) the next page of every library free to answer. */
  function more(next) {
    if (st.view !== 'browse') return;
    if (st.localShown < st.localList.length) {
      st.items = st.items.concat(st.localList.slice(st.localShown, st.localShown + PAGE_LOCAL));
      st.localShown = Math.min(st.localList.length, st.localShown + PAGE_LOCAL);
    }
    askOnline(next === true);
    paintAll();
  }
  function askOnline(next) {
    var a = api();
    if (!a) return;
    var q = onlineQuery(), gen = st.gen;
    var idle = Object.keys(st.online).filter(function (id) { var o = st.online[id]; return o.more && !o.loading && !o.error; });
    /* Already answered (the panel's search, an earlier visit): shown at once, with no request and no pause. */
    idle = idle.filter(function (id) {
      var o = st.online[id], got;
      while (a.peek && (got = a.peek(q, optsFor(id, o.page + 1)))) {
        if (!dry(id, o, take(id, o, got))) return false;
      }
      return o.more && (next || o.page === 0);
    });
    /* No gallery on screen: nothing is asked (the next view to open takes what is kept, or asks then). */
    if (!idle.length || !anyView()) return;
    /* Our collection answers every keystroke; online libraries wait until the typing pauses. */
    var wait = 450 - (Date.now() - st.qAt);
    if (wait > 0) {
      clearTimeout(onlineTimer);
      st.waitOnline = true;
      onlineTimer = setTimeout(function () { st.waitOnline = false; if (gen === st.gen) { askOnline(next); paintAll(); } }, wait);
      return;
    }
    idle.forEach(function (id) { ask(id, q, gen); });
  }
  function ask(id, q, gen) {
    var o = st.online[id], a = api(), opts = optsFor(id, o.page + 1);
    /* Joining a request already on its way (the panel asked it): its wait so far counts, so "slow" carries over at once. */
    var since = a.pending ? Number(a.pending(q, opts)) || 0 : 0;
    o.loading = true; o.at = since > 1 ? since : Date.now();
    slowLater(id, o, gen);
    a.search(q, opts).then(function (res) {
      if (gen !== st.gen || st.online[id] !== o) return;
      o.loading = false;
      delete st.notes[id];
      if (dry(id, o, take(id, o, res))) ask(id, q, gen);
      paintAll();
    }, function (err) {
      if (gen !== st.gen || st.online[id] !== o) return;
      o.loading = false;
      o.error = err || new Error('Could not search.');
      st.notes[id] = o.error;
      if (o.error.status === 429) restLater(id);
      paintAll();
    });
  }
  /* Say so when a library is slow: one timer per library, due SLOW_MS after its request started (not after the newest ask). */
  function slowLater(id, o, gen) {
    clearTimeout(slowTimers[id]);
    slowTimers[id] = setTimeout(function () {
      delete slowTimers[id];
      if (gen === st.gen && st.online[id] === o && o.loading) paintAll(true);
    }, Math.max(0, o.at + SLOW_MS - Date.now()) + 50);
  }
  /* A page that added no photo: ask the next one at once while the library has more (up to DRY_PAGES in a row). */
  function dry(id, o, kept) {
    if (kept > 0) { o.dry = 0; return false; }
    o.dry = (o.dry || 0) + 1;
    if (!o.more) return false;
    if (o.dry >= DRY_PAGES) { o.sparse = true; return false; }
    return true;
  }
  /* One page of a library's answer joins the grid (duplicates skipped); returns how many photos it added. A shape a
     library cannot filter by (Pixabay has no "square") is filtered here. */
  function take(id, o, res) {
    o.page += 1;
    var seen = {};
    st.items.forEach(function (x) { seen[x.key] = 1; });
    var raw = (res && res.hits) || [];
    var hits = raw.map(fromHit).filter(function (x) { return x && !seen[x.key] && (seen[x.key] = 1) && !(st.orient === 'square' && id === 'pixabay' && orientOf(x) !== 'square'); });
    var total = res && res.total != null ? res.total : 0;
    var per = (res && res.perPage) || PER_ONLINE;
    o.more = !(res && res.end) && raw.length > 0 && o.page * per < total;
    st.items = st.items.concat(hits);
    if (window.LE && LE.support && LE.support.reportSuccess) LE.support.reportSuccess('studio.stock');
    return hits.length;
  }
  /* Try again for one library: its error and rest are forgotten and it asks at once (pages already answered show at once). */
  function retryLib(id) {
    var a = api();
    if (a && a.clear) a.clear(id);
    delete st.notes[id];
    var o = st.online[id];
    if (!o) {
      if (!wanted(id)) { run(true); return; }
      st.online[id] = { page: 0, more: true, loading: false, error: null, at: 0 };
    } else {
      st.online[id] = { page: o.page, more: true, loading: false, error: null, at: 0 };
    }
    st.qAt = 0;
    askOnline(true);
    paintAll();
  }
  /* A library resting after too many searches comes back by itself when its rest ends, while a gallery is open: one timer
     per library, kept across new searches; when it fires, the library rejoins the search on screen then (if that search
     wants it), and its chip and line are redrawn either way. */
  function restLater(id) {
    var a = api(), left = a && a.cooldown ? a.cooldown(id) : 0;
    if (!left || left > 600) return;
    var due = Date.now() + left * 1000 + 250;
    var t = restTimers[id];
    if (t && Math.abs(t.due - due) < 1500) return;
    if (t) clearTimeout(t.id);
    restTimers[id] = { due: due, id: setTimeout(function () {
      delete restTimers[id];
      if (!views.some(function (v) { return v.root.isConnected; })) return;
      if (a.cooldown(id)) { restLater(id); return; }
      var o = st.online[id];
      if (wanted(id) && (!o || (o.error && o.error.status === 429))) retryLib(id);
      else paintAll();
    }, Math.max(0, due - Date.now())) };
  }
  /* Connected libraries this search leaves out only because they are resting: named, with when they are back. */
  function resting() {
    if (st.view !== 'browse' || st.src === 'local' || !online() || consent() !== 'allow' || (st.src === 'all' && !st.q)) return [];
    var a = api();
    return providers().filter(function (p) { return connected(p) && p.status === 'rate-limited' && !st.online[p.id] && (st.src === 'all' || st.src === p.id); })
      .map(function (p) { return { p: p, left: a && a.cooldown ? a.cooldown(p.id) : 0 }; });
  }
  /* Libraries whose saved key was refused earlier (the key is gone, so they sit out): named, with Fix key. */
  function refused() {
    var a = api();
    if (!a || !a.error || st.view !== 'browse' || st.src === 'local' || !st.q || consent() !== 'allow') return [];
    return providers().filter(function (p) { var e = a.error(p.id); return p.needsKey && !p.hasKey && !st.online[p.id] && e && e.status === 401 && (st.src === 'all' || st.src === p.id); });
  }
  function inTime(secs) {
    secs = Math.max(1, Math.round(Number(secs) || 0));
    if (secs < 60) return 'in about ' + secs + ' s';
    var m = Math.ceil(secs / 60);
    return m < 60 ? 'in about ' + m + ' min' : 'in about ' + Math.ceil(m / 60) + ' h';
  }
  function names(list) { return list.length > 1 ? list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1] : list[0] || ''; }
  /* The words for an online library's state, one set for the Photos panel, See all and the large gallery. */
  var SAY = {
    searching: function (list) { return 'Searching ' + names(list) + '…'; },
    slow: function (list) { return names(list) + (list.length > 1 ? ' are slow right now. Their photos will join here.' : ' is slow right now. Its photos will join here.'); },
    failed: function (n) { return n + ' could not be reached.'; },
    timeout: function (n) { return n + ' took too long to answer.'; },
    key: function (n) { return n + ' did not accept the saved key.'; },
    rest: function (n, secs) { return n + ' needs a short rest after many searches. Back ' + inTime(secs) + '.'; },
    offline: function (n) { return 'You are offline, so ' + n + ' is skipped.'; },
    /* "Openverse's photos may still be there" (and "Openverse's and Pixabay's" for two). */
    maybe: function (list) { return names(list.map(function (n) { return n + '’s'; })) + ' photos may still be there.'; },
    /* Openverse without an account: its budget, said plainly, and the way to a higher one. */
    budget: function (left) { return 'Openverse allows 200 searches a day without an account; ' + (left > 0 ? left + ' left today' : 'none left today') + '. Connect for faster searches and higher limits.'; },
    minute: function (secs) { return 'Openverse allows 20 searches a minute without an account. Back ' + inTime(secs) + '. Connect for higher limits.'; },
    nudge: function () { return 'Tip: a free Openverse account makes its searches faster, with higher limits.'; }
  };
  /* ---------- Openverse without an account: budget and the gentle "connect" tip ---------- */
  function ovBudget() { var a = api(); var p = provider('openverse'); return a && a.budget && p && connected(p) ? a.budget() : null; }
  function ovBudgetRest() { var a = api(); return !!(a && a.coolingBy && a.coolingBy('openverse') === 'budget'); }
  var SS_NUDGE = 'le-ov-nudge';
  function nudgeState() { try { return JSON.parse(sessionStorage.getItem(SS_NUDGE) || '{}') || {}; } catch (e) { return {}; } }
  /* Shown with the first slow anonymous Openverse search of this tab (and for that search only), never after ×. */
  function nudgeOk(q) {
    var b = ovBudget();
    if (!b || !b.anonymous) return false;
    var n = nudgeState(), k = String(q || '').toLowerCase();
    if (n.off) return false;
    if (n.q && n.q !== k) return false;
    if (!n.q) { try { sessionStorage.setItem(SS_NUDGE, JSON.stringify({ q: k })); } catch (e) {} }
    return true;
  }
  function nudgeOff() { try { sessionStorage.setItem(SS_NUDGE, JSON.stringify({ off: 1 })); } catch (e) {} }
  function connectOpenverse(v) { openConnect('openverse', v); }
  /* ---------- One search for every photo view (owner, 20 Nov 2026) ----------
     The words and filters live here (st) for the Photos panel, Elements › Photos, See all and the large gallery: a change
     in one is announced (window event "le-photo-search") so the others show the same search, and kept for this tab
     (sessionStorage le-photo-search, for 30 minutes) so a reload opens on it with the answers kept on this device. */
  var SS_SEARCH = 'le-photo-search';
  (function restore() {
    try {
      var o = JSON.parse(sessionStorage.getItem(SS_SEARCH) || 'null');
      if (o && typeof o.q === 'string' && o.q.length < 200 && Date.now() - (Number(o.at) || 0) < 30 * 60 * 1000) {
        st.q = o.q;
        ['orient', 'color'].forEach(function (k) { if (typeof o[k] === 'string' && o[k].length < 20) st[k] = o[k]; });
      }
    } catch (e) {}
  })();
  var sharedSig = '';
  function shared() {
    var sig = [st.q, st.orient, st.color].join('|');
    if (sig === sharedSig) return;
    sharedSig = sig;
    try { sessionStorage.setItem(SS_SEARCH, JSON.stringify({ q: st.q, orient: st.orient, color: st.color, at: Date.now() })); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('le-photo-search', { detail: { q: st.q, orient: st.orient, color: st.color } })); } catch (e2) {}
  }
  sharedSig = [st.q, st.orient, st.color].join('|');
  function setState(patch) {
    if ('q' in patch && patch.q !== st.q) st.qAt = Date.now();
    Object.keys(patch).forEach(function (k) { st[k] = patch[k]; });
    run(true);
    shared();
    var onlyQ = Object.keys(patch).every(function (k) { return k === 'q'; });
    views.forEach(function (v) { if (!onlyQ) v.chrome(); if (v.field && v.field !== document.activeElement && v.field.value !== st.q) v.field.value = st.q; });
  }
  /* A search field: results as you type, Enter opens the first photo, ↓ moves into the grid, Esc clears. */
  function wireSearch(form, field, v) {
    field.value = st.q;
    field.setAttribute('autocomplete', 'off');
    field.setAttribute('aria-keyshortcuts', 'Enter ArrowDown Escape');
    /* Redrawing the results must never take the caret out of the box (a clear with Esc, a suggestion taken): put it back. */
    var go = function () { var had = document.activeElement === field; var q = field.value.replace(/\s+/g, ' ').replace(/^\s/, ''); if (q.trim() !== st.q) setState({ q: q.trim(), view: 'browse' }); if (had && field.isConnected && document.activeElement !== field) field.focus({ preventScroll: true }); };
    form.onsubmit = function (e) { e.preventDefault(); };
    field.addEventListener('input', go);
    field.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        go();
        if (st.q) rememberSearch(st.q);
        st.qAt = 0;
        var first = v.grid.querySelector('.lsg-tile');
        var it = first && st.items.filter(function (x) { return x.key === first.getAttribute('data-key'); })[0];
        if (it) lightbox(it, v, first); else more();
      } else if (e.key === 'ArrowDown') {
        var t = v.grid.querySelector('.lsg-open');
        if (t) { e.preventDefault(); t.focus(); }
      } else if (e.key === 'Escape' && field.value) {
        e.preventDefault(); e.stopPropagation();
        field.value = '';
        setState({ q: '' });
      }
    });
  }

  /* ---------- Justified rows ---------- */
  function justify(items, width, target, gap, square) {
    var rows = [], row = [], sum = 0;
    items.forEach(function (it) {
      var ar = square ? 1 : clamp((it.w || 1) / (it.h || 1), 0.45, 2.6);
      row.push({ it: it, ar: ar });
      sum += ar;
      if (sum * target + gap * (row.length - 1) >= width) {
        rows.push({ cells: row, h: (width - gap * (row.length - 1)) / sum });
        row = []; sum = 0;
      }
    });
    if (row.length) rows.push({ cells: row, h: target, last: true });
    return rows;
  }

  /* ---------- One gallery view ---------- */
  function mount(host, opts) {
    opts = opts || {};
    var c = C();
    var wide = !!opts.wide;
    var mode = opts.mode || 'add';
    var root = el('<div class="lsg' + (wide ? ' is-wide' : ' is-inline') + '" data-mode="' + esc(mode) + '"></div>');
    host.appendChild(root);
    var nodes = {};
    var v = { root: root, wide: wide, mode: mode, opts: opts };
    root.innerHTML =
      (wide || (opts.search === false && opts.expand === false) ? '' : '<div class="lsg-top' + (opts.search === false ? ' is-solo' : '') + '"><span class="lsg-search-slot"></span>' +
        /* The large gallery, said in words (owner, 20 Nov 2026: the bare enlarge icon went unnoticed). It opens on the same
           search and filters. */
        (opts.expand === false ? '' : '<button type="button" class="lsg-expand lsg-gallery-btn" aria-haspopup="dialog" aria-label="Open media gallery" title="See every photo in a large gallery, with the same search and filters" data-le-help="stock-gallery-open" data-le-help-at="none">' +
          '<span class="lsg-gallery-ic" aria-hidden="true">' + svg('gallery') + '</span><span class="lsg-gallery-t">Open media gallery</span>' + svg('expand') + '</button>') + '</div>') +
      '<div class="lsg-body">' +
        (wide ? '<nav class="lsg-side" aria-label="Collections and sources"></nav>' : '') +
        '<div class="lsg-main">' +
          '<div class="lsg-chips"></div>' +
          '<div class="lsg-fohead"></div>' +
          '<div class="lsg-tools"></div>' +
          '<div class="lsg-notes" role="group" aria-label="Search status" tabindex="-1"></div>' +
          '<div class="lsg-live sr-only" role="status" aria-live="polite"></div>' +
          '<div class="lsg-grid" aria-label="Photos"></div>' +
          '<div class="lsg-sentinel" aria-hidden="true"></div>' +
          '<div class="lsg-foot"></div>' +
        '</div>' +
      '</div>';
    var grid = root.querySelector('.lsg-grid');
    var main = root.querySelector('.lsg-main');
    v.grid = grid;
    if (!wide && opts.search !== false) {
      /* The search field is the panel kit's (clear button, Esc, "/"); the gallery wires its own typing, Enter and arrows to it. */
      var form, field;
      if (LE.pk) {
        form = LE.pk.search(null, { placeholder: 'Search photos', label: 'Search photos', help: 'stock-search', debounce: 0 }).el;
        form.classList.add('lsg-search');
        root.querySelector('.lsg-search-slot').appendChild(form);
        field = form.querySelector('input');
        field.setAttribute('enterkeyhint', 'search');
      } else {
        form = el('<form class="sx-search lsg-search" role="search">' + ic('search') + '<input type="search" enterkeyhint="search" aria-label="Search photos" placeholder="Search photos" data-le-help="stock-search" data-le-help-at="none"></form>');
        root.querySelector('.lsg-search-slot').appendChild(form);
        field = form.querySelector('input');
      }
      wireSearch(form, field, v);
      v.field = field;
    }
    var expandBtn = root.querySelector('.lsg-expand');
    if (expandBtn) expandBtn.onclick = function () { open({ mode: mode, onPick: opts.onPick, pickLabel: opts.pickLabel, c: opts.c }); };

    function chip(label, on, fn, extra) {
      var b = el('<button type="button" class="lsg-chip" aria-pressed="' + !!on + '"' + (extra || '') + '>' + label + '</button>');
      b.onclick = fn;
      return b;
    }
    /* Sources, collections and filters. The wide layout puts collections in a sidebar; narrow ones use chip rows. */
    v.chrome = function () {
      var chips = root.querySelector('.lsg-chips');
      chips.innerHTML = '';
      var srcRow = el('<div class="lsg-row lsg-srcs" role="group" aria-label="Photo sources" data-le-help="stock-source-chips"></div>');
      srcRow.appendChild(chip('All', st.src === 'all' && st.view === 'browse', function () { setState({ src: 'all', view: 'browse' }); }, ' data-src="all"'));
      srcRow.appendChild(chip(svg('library') + 'JustEdit', st.src === 'local' && st.view === 'browse', function () { setState({ src: 'local', view: 'browse' }); }, ' data-src="justedit" data-le-help="stock-source-local" data-le-help-at="none"'));
      providers().forEach(function (p) {
        var on = connected(p);
        var b = chip((on ? '' : '<span class="lsg-plus" aria-hidden="true">+</span>') + esc(p.name) + (p.status === 'rate-limited' ? '<i class="lsg-dot is-rest" title="Resting"></i>' : on ? '<i class="lsg-dot"></i>' : ''),
          st.src === p.id && st.view === 'browse', function () { if (!on) { openConnect(p.id, v); return; } setState({ src: p.id, view: 'browse' }); },
          ' data-src="' + esc(p.id) + '" data-status="' + (on ? 'on' : 'off') + '"' + (on ? '' : ' aria-label="Connect ' + esc(p.name) + '"'));
        srcRow.appendChild(b);
      });
      var inFolder = !!folderId() && st.view === 'browse';
      /* Folders on this device: a chip each, then Add folder (the module loads now if this browser can open folders). */
      if (opts.sources !== false) {
        if (FO()) FO().chips(srcRow, { chosen: inFolder ? folderId() : '', choose: function (id) { setState({ src: 'folder:' + id, view: 'browse', cat: '' }); } });
        else if (canFolders() || hadFolders()) withFolders(function () { if (root.isConnected) v.chrome(); });
      }
      if (inFolder) srcRow.querySelectorAll('[data-src="all"]').forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
      if (opts.sources !== false) chips.appendChild(srcRow);
      var catRow = el('<div class="lsg-row lsg-cats" role="group" aria-label="Collections" data-le-help="stock-collections"></div>');
      var counts = catCounts(st.lib);
      /* In a folder view no collection is chosen; choosing one leaves the folder for All. */
      var out = function (patch) { if (folderId()) patch.src = 'all'; return patch; };
      catRow.appendChild(chip('Featured', !st.cat && st.view === 'browse' && !inFolder, function () { setState(out({ cat: '', view: 'browse' })); }));
      CATS.forEach(function (cat) { if (counts[cat[0]]) catRow.appendChild(chip(esc(cat[1]), st.cat === cat[0] && st.view === 'browse' && !inFolder, function () { setState(out({ cat: cat[0], view: 'browse' })); }, ' data-cat="' + cat[0] + '"')); });
      catRow.appendChild(chip(ic('heart') + 'Favourites', st.view === 'favs', function () { setState(out({ view: st.view === 'favs' ? 'browse' : 'favs' })); }, ' data-view="favs" data-le-help="stock-favs" data-le-help-at="none"'));
      catRow.appendChild(chip(svg('clock') + 'Recent', st.view === 'recent', function () { setState(out({ view: st.view === 'recent' ? 'browse' : 'recent' })); }, ' data-view="recent" data-le-help="stock-recent" data-le-help-at="none"'));
      if (opts.cats !== false) chips.appendChild(catRow);
      /* The folder being shown: its name, count, Read again and Remove; the chosen chip scrolled into view. */
      var fhead = root.querySelector('.lsg-fohead');
      fhead.innerHTML = '';
      if (inFolder && FO() && FO().head) FO().head(fhead, folderId());
      var chosenChip = inFolder ? srcRow.querySelector('.fo-chip[aria-pressed="true"]') : null;
      if (chosenChip) requestAnimationFrame(function () { if (chosenChip.isConnected && srcRow.scrollWidth > srcRow.clientWidth) srcRow.scrollLeft = Math.max(0, chosenChip.offsetLeft - srcRow.offsetLeft - 24); });
      var fi = inFolder ? folderInfo() : null;
      if (v.field) {
        var ph = fi ? 'Search “' + fi.name + '” by file name' : (wide ? 'Search portraits, food, textures…' : 'Search photos');
        if (v.field.placeholder !== ph) v.field.placeholder = ph;
      }
      var tools = root.querySelector('.lsg-tools');
      tools.innerHTML = '';
      tools.hidden = !!folderId();   /* the filters read our collection's details; a folder has only file names */
      var filters = wide ? tools : el('<details class="le-fold lsg-fold" data-le-fold="stock-filters"><summary>Filters' + (st.orient || st.color || st.people ? ' <span class="lsg-count">' + ((st.orient ? 1 : 0) + (st.color ? 1 : 0) + (st.people ? 1 : 0)) + '</span>' : '') + '</summary><div class="lsg-fold-body"></div></details>');
      var fb = wide ? tools : filters.querySelector('.lsg-fold-body');
      var seg = el('<div class="sx-seg lsg-orient" role="group" aria-label="Orientation" data-le-help="stock-filter-orient"></div>');
      ORIENTS.forEach(function (o) {
        var b = el('<button type="button" aria-pressed="' + (st.orient === o[0]) + '">' + o[1] + '</button>');
        b.onclick = function () { setState({ orient: o[0] }); };
        seg.appendChild(b);
      });
      fb.appendChild(seg);
      /* People: only when the collection has both kinds (it applies to the JustEdit collection). */
      if (Search.peopleKnown()) {
        var ps = el('<div class="sx-seg lsg-people" role="group" aria-label="People" data-le-help="stock-filter-people"></div>');
        [['', 'Anyone'], ['yes', 'With people'], ['no', 'No people']].forEach(function (o) {
          var b = el('<button type="button" aria-pressed="' + (st.people === o[0]) + '">' + o[1] + '</button>');
          b.onclick = function () { setState({ people: o[0] }); };
          ps.appendChild(b);
        });
        fb.appendChild(ps);
      }
      /* Colour: our collection by the colours named in its descriptions; online libraries by their own colour filter. */
      {
        var sw = el('<div class="lsg-colors" role="group" aria-label="Colour" data-le-help="stock-filter-color"></div>');
        var any = el('<button type="button" class="lsg-sw is-any" aria-pressed="' + !st.color + '" aria-label="Any colour" title="Any colour"></button>');
        any.onclick = function () { setState({ color: '' }); };
        sw.appendChild(any);
        COLORS.forEach(function (col) {
          var b = el('<button type="button" class="lsg-sw" aria-pressed="' + (st.color === col[0]) + '" aria-label="' + col[1] + '" title="' + col[1] + '"></button>');
          b.style.background = col[2];
          b.onclick = function () { setState({ color: st.color === col[0] ? '' : col[0] }); };
          sw.appendChild(b);
        });
        fb.appendChild(sw);
      }
      if (!wide) { if (st.orient || st.color || st.people) filters.open = true; tools.appendChild(filters); }
      if (wide) paintSide();
      paintFoot();
    };
    function paintSide() {
      var side = root.querySelector('.lsg-side');
      if (!side) return;
      side.innerHTML = '';
      function item(label, on, fn, attrs) {
        var b = el('<button type="button" class="lsg-nav" aria-pressed="' + !!on + '"' + (attrs || '') + '>' + label + '</button>');
        b.onclick = fn;
        return b;
      }
      var counts = catCounts(st.lib);
      var g1 = el('<div class="lsg-navgroup"><h3>Library</h3></div>');
      g1.appendChild(item(svg('library') + '<span>Featured</span><small>' + st.lib.length + '</small>', st.view === 'browse' && !st.cat && !folderId(), function () { setState({ view: 'browse', cat: '', src: folderId() ? 'all' : st.src }); }));
      g1.appendChild(item(ic('heart') + '<span>Favourites</span><small>' + listOf(LS_FAV).length + '</small>', st.view === 'favs', function () { setState({ view: 'favs', src: folderId() ? 'all' : st.src }); }, ' data-view="favs"'));
      g1.appendChild(item(svg('clock') + '<span>Recent</span><small>' + listOf(LS_RECENT).length + '</small>', st.view === 'recent', function () { setState({ view: 'recent', src: folderId() ? 'all' : st.src }); }, ' data-view="recent"'));
      side.appendChild(g1);
      if (canFolders() || FO()) {
        var gf = el('<div class="lsg-navgroup lsg-folders" data-le-help="photos-folders"><h3>Your folders</h3></div>');
        side.appendChild(gf);
        withFolders(function (F) { if (gf.isConnected && !gf.querySelector('.fo-add')) F.side(gf, { chosen: st.view === 'browse' ? folderId() : '', choose: function (id) { setState({ src: 'folder:' + id, view: 'browse', cat: '' }); } }); });
      }
      var g2 = el('<div class="lsg-navgroup"><h3>Collections</h3></div>');
      CATS.forEach(function (cat) { if (counts[cat[0]]) g2.appendChild(item('<span>' + esc(cat[1]) + '</span><small>' + counts[cat[0]] + '</small>', st.view === 'browse' && st.cat === cat[0] && !folderId(), function () { setState({ view: 'browse', cat: cat[0], src: folderId() ? 'all' : st.src }); }, ' data-cat="' + cat[0] + '"')); });
      if (g2.children.length > 1) side.appendChild(g2);
      var g3 = el('<div class="lsg-navgroup"><h3>Online libraries</h3></div>');
      providers().forEach(function (p) {
        var on = connected(p);
        g3.appendChild(item('<span>' + esc(p.name) + '</span><small class="' + (on ? 'is-on' : '') + '">' + (on ? 'Connected' : 'Connect') + '</small>', false, function () { openConnect(p.id, v); }, ' data-connect="' + esc(p.id) + '"'));
      });
      var cb = el('<button type="button" class="btn btn-ghost btn-sm lsg-connect-btn" data-le-help="stock-connect" data-le-help-at="none">' + svg('key') + '<span>Connect a photo library</span></button>');
      cb.onclick = function () { openConnect('', v); };
      g3.appendChild(cb);
      side.appendChild(g3);
    }
    function paintFoot() {
      var foot = root.querySelector('.lsg-foot');
      foot.innerHTML = '';
      var used = {};
      st.items.forEach(function (it) { used[it.provider] = 1; });
      var credits = providers().filter(function (p) { return used[p.id] && safeHttps(p.creditUrl); }).map(function (p) {
        return '<a href="' + esc(p.creditUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(p.creditText) + '</a>';
      });
      if (credits.length) foot.appendChild(el('<p class="lsg-credit" data-le-help="stock-attribution">' + credits.join(' · ') + '</p>'));
      if (used.openverse && provider('openverse') && provider('openverse').disclaimer) foot.appendChild(el('<p class="lsg-note lsg-ov-disclaimer">' + esc(provider('openverse').disclaimer) + '</p>'));
      if (!wide) {
        var cb = el('<button type="button" class="btn btn-ghost btn-sm lsg-connect-btn" data-le-help="stock-connect" data-le-help-at="none">' + svg('key') + '<span>Connect a photo library</span></button>');
        cb.onclick = function () { openConnect('', v); };
        foot.appendChild(cb);
      }
      if (folderId()) foot.appendChild(el('<p class="lsg-note">Photos in your folders stay on this device. Nothing is uploaded. A photo you use is copied into your design.</p>'));
      else foot.appendChild(el('<p class="lsg-note">The JustEdit collection works offline and needs no key. When you type a search, Openverse and any library you connect add their photos.</p>'));
    }

    /* Tiles. Nodes are kept by key so paging and resizing never reload pictures. */
    function tile(it) {
      if (nodes[it.key]) return nodes[it.key];
      var t = el('<div class="lsg-tile" data-key="' + esc(it.key) + '" data-provider="' + esc(it.provider) + '">' +
        '<button type="button" class="lsg-open"><span class="lsg-ph"></span><img alt="" decoding="async" loading="lazy" referrerpolicy="no-referrer"></button>' +
        '<span class="lsg-meta"><span class="lsg-by"></span></span>' +
        '<span class="lsg-acts"><button type="button" class="lsg-fav" data-le-help="stock-fav-toggle" data-le-help-at="none"></button>' +
        '<button type="button" class="lsg-quick" data-le-help="stock-quick-add" data-le-help-at="none">' + ic('plus') + '</button></span></div>');
      var openBtn = t.querySelector('.lsg-open');
      openBtn.setAttribute('aria-label', (it.alt || 'Photo') + (it.author ? ', by ' + it.author : '') + ' (opens a large preview)');
      if (it.color) t.querySelector('.lsg-ph').style.background = it.color;
      metaPaint(t, it);
      var img = t.querySelector('img');
      if (it.tiny && !reduced()) {
        var tiny = new Image();
        tiny.className = 'lsg-tiny';
        tiny.alt = '';
        tiny.referrerPolicy = 'no-referrer';
        tiny.src = it.tiny;
        openBtn.insertBefore(tiny, img);
      }
      img.onload = function () { t.classList.add('is-in'); };
      img.onerror = function () {
        if (it.provider === 'folder') { broken(); return; }
        if (it.local) { t.remove(); delete nodes[it.key]; st.items = st.items.filter(function (x) { return x.key !== it.key; }); st.lib = st.lib.filter(function (x) { return x.key !== it.key; }); layout(); count(loadingNow()); return; }
        /* Some hosts (Pixabay's pixabay.com/get/ links) refuse a plain <img> load but answer a fetch, which is how the
           large preview gets them: retry the thumbnail once that way. */
        var a = !img._viaBlob && api();
        if (a && a.fetchBlob) {
          img._viaBlob = true;
          a.fetchBlob(it.thumb, { maxBytes: 3 * 1024 * 1024 }).then(function (b) {
            if (!t.isConnected) return;
            var u = URL.createObjectURL(b);
            img.addEventListener('load', function () { URL.revokeObjectURL(u); }, { once: true });
            img.src = u;
          }).catch(function () { t.classList.add('is-broken'); });
          return;
        }
        t.classList.add('is-broken');
      };
      /* Your folder's photo that does not open (a damaged file, a format this browser cannot read): it keeps its place,
         so nothing jumps while you scroll; next time it is left out. */
      function broken() {
        if (t.classList.contains('is-broken')) return;
        t.classList.add('is-broken');
        t.querySelector('.lsg-ph').textContent = 'Can’t show this file';
        openBtn.setAttribute('aria-label', (it.name || it.alt || 'Photo') + ': this file cannot be shown');
        t.querySelector('.lsg-quick').hidden = true;
      }
      if (it.provider === 'folder' && it.bad) broken();
      if (it.provider === 'folder') { if (FO()) FO().observe(img, it); t.querySelector('.lsg-fav').hidden = true; }
      else img.src = it.local ? urlOf(it.thumb) : it.thumb;
      openBtn.onclick = function () { if (st.q) rememberSearch(st.q); lightbox(it, v, t); };
      var fav = t.querySelector('.lsg-fav');
      function favPaint() { var on = isFav(it); fav.innerHTML = on ? svg('heartFill') : ic('heart'); fav.setAttribute('aria-pressed', String(on)); fav.setAttribute('aria-label', on ? 'Remove from favourites' : 'Add to favourites'); }
      favPaint();
      fav.onclick = function (e) { e.stopPropagation(); var on = toggleFav(it); favPaint(); toast(on ? 'Added to favourites' : 'Removed from favourites'); if (st.view === 'favs') run(true); };
      var quick = t.querySelector('.lsg-quick');
      var qLabel = mode === 'replace' ? 'Use this photo' : mode === 'pick' ? (opts.pickLabel || 'Add to the collage') : 'Add to page';
      quick.setAttribute('aria-label', qLabel);
      quick.title = qLabel;
      quick.onclick = function (e) {
        e.stopPropagation();
        if (quick.disabled) return;
        quick.disabled = true; t.classList.add('is-busy');
        act(mode === 'add' ? 'add' : mode, it, null, v).then(function () { quick.disabled = false; t.classList.remove('is-busy'); });
      };
      nodes[it.key] = t;
      return t;
    }
    /* The hover line: while searching our collection, its description with the matched words marked; else its collection. */
    function metaPaint(t, it) {
      var by = t.querySelector('.lsg-by');
      var key = st.q && it.local && st.hl ? st.q : '';
      if (t._hl === key) return;
      t._hl = key;
      if (key) { by.innerHTML = Search.mark(it.alt || CAT_NAME[it.cat] || '', st.hl); t.classList.add('is-search'); }
      else if (it.provider === 'folder') { by.textContent = it.path; t.classList.remove('is-search'); }
      else { by.textContent = it.local ? (CAT_NAME[it.cat] || providerName(it.provider)) : (it.author ? it.author + ' · ' : '') + providerName(it.provider); t.classList.remove('is-search'); }
    }
    /* Arrow keys move between photos: left and right in reading order, up and down to the nearest photo in the next row. */
    grid.addEventListener('keydown', function (e) {
      var cur = e.target.closest && e.target.closest('.lsg-tile');
      if (!cur || !/^Arrow(Left|Right|Up|Down)$/.test(e.key) || !e.target.classList.contains('lsg-open')) return;
      var all = [].slice.call(grid.querySelectorAll('.lsg-tile'));
      var i = all.indexOf(cur), next = null;
      if (e.key === 'ArrowRight') next = all[i + 1];
      else if (e.key === 'ArrowLeft') next = all[i - 1];
      else {
        var r0 = cur.getBoundingClientRect(), cx = r0.left + r0.width / 2, best = 1e9;
        all.forEach(function (t) {
          var r = t.getBoundingClientRect();
          var ok = e.key === 'ArrowDown' ? r.top > r0.top + 4 : r.bottom < r0.bottom - 4;
          if (!ok) return;
          var dy = Math.abs(r.top - r0.top), dx = Math.abs(r.left + r.width / 2 - cx), score = dy * 4 + dx;
          if (score < best) { best = score; next = t; }
        });
        if (!next && e.key === 'ArrowUp' && v.field) { e.preventDefault(); v.field.focus(); return; }
      }
      if (next) { e.preventDefault(); next.querySelector('.lsg-open').focus(); next.scrollIntoView({ block: 'nearest' }); }
    });
    var lastW = 0;
    function target(w) { return w < 420 ? 104 : w < 700 ? 140 : w < 1100 ? 188 : 220; }
    function layout() {
      var w = grid.clientWidth;
      if (!w) return;
      lastW = w;
      /* Moving a focused tile into its new row drops keyboard focus: it is put back after. */
      var had = document.activeElement && grid.contains(document.activeElement) ? document.activeElement : null;
      var gap = w < 420 ? 6 : 8;
      var rows = justify(st.items, w, target(w), gap, !!folderId());
      var frag = document.createDocumentFragment();
      rows.forEach(function (r) {
        var row = document.createElement('div');
        row.className = 'lsg-r' + (r.last ? ' is-last' : '');
        row.style.gap = gap + 'px';
        r.cells.forEach(function (cell) {
          var t = tile(cell.it);
          metaPaint(t, cell.it);
          t.style.width = Math.floor(cell.ar * r.h) + 'px';
          t.style.height = Math.round(r.h) + 'px';
          if (r.last) t.style.flexGrow = '0';
          row.appendChild(t);
        });
        frag.appendChild(row);
      });
      grid.style.setProperty('--lsg-gap', gap + 'px');
      grid.innerHTML = '';
      grid.appendChild(frag);
      if (had && had.isConnected && document.activeElement !== had) try { had.focus({ preventScroll: true }); } catch (e) {}
    }
    function skeletons(n) {
      var s = '<div class="lsg-skels" aria-hidden="true">';
      for (var i = 0; i < n; i++) s += '<span class="lsg-skel" style="flex-grow:' + [3, 2, 4, 3, 2, 3][i % 6] + '"></span>';
      return s + '</div>';
    }
    function state(title, text, actions, icon) {
      var n = el('<div class="lsg-state">' + (icon ? '<span class="lsg-state-ic">' + icon + '</span>' : '') + '<strong>' + esc(title) + '</strong><p>' + esc(text) + '</p><div class="lsg-state-acts"></div></div>');
      (actions || []).forEach(function (a) {
        var b = el('<button type="button" class="btn ' + (a.primary ? 'btn-gold' : 'btn-ghost') + ' btn-sm" data-fk="state:' + esc(a.label) + '">' + esc(a.label) + '</button>');
        b.onclick = a.fn;
        n.querySelector('.lsg-state-acts').appendChild(b);
      });
      return n;
    }
    /* One line for each online library that is not simply done: still searching (said plainly once it is slow), could not
       answer, resting after many searches (with when it is back), or its key was refused; each with the one action that
       helps. Never a silent gap: a library's photos are either here, on their way, or the line says why not. */
    function libLine(p, err, slow) {
      var id = p.id, msg, act = null, cls = 'lsg-notice lsg-libnote', state;
      if (slow) { msg = SAY.slow([p.name]); cls += ' is-slow'; state = 'slow'; }
      else if (err.status === 401) { msg = SAY.key(p.name); act = ['Fix key', function () { openConnect(id, v); }]; state = 'key'; }
      else if (err.status === 429 && id === 'openverse' && (err.budget || ovBudgetRest())) {
        var a1 = api(), left1 = a1 && a1.cooldown ? a1.cooldown(id) : 0, b1 = ovBudget();
        msg = err.budget === 'minute' || (b1 && b1.day.left > 0) ? SAY.minute(left1 || err.retryAfter || 60) : SAY.budget(0);
        state = 'budget'; cls += ' is-budget';
        act = ['Connect', function () { connectOpenverse(v); }];
      }
      else if (err.status === 429) {
        var a = api(), left = a && a.cooldown ? a.cooldown(id) : 0;
        msg = SAY.rest(p.name, left || err.retryAfter || 60); state = 'rest';
        act = ['Try now', function () { retryLib(id); }];
      }
      else if (!online()) { msg = SAY.offline(p.name); state = 'error'; }
      else if (err.timeout) { msg = SAY.timeout(p.name); act = ['Try again', function () { retryLib(id); }]; state = 'error'; }
      else { msg = SAY.failed(p.name); act = ['Try again', function () { retryLib(id); }]; state = 'error'; }
      var n = el('<p class="' + cls + '" data-provider="' + esc(id) + '" data-state="' + state + '" data-k="lib:' + esc(id) + ':' + state + '">' +
        (slow ? '<i class="lsg-spin" aria-hidden="true"></i>' : '') + '<span>' + esc(msg) + '</span></p>');
      if (act) { var b = el('<button type="button" class="sx-link" data-fk="note:' + esc(id) + '"></button>'); b.textContent = act[0]; b.onclick = act[1]; n.appendChild(b); }
      return n;
    }
    /* skip: libraries the grid's own empty state already names (one Try again, not two). */
    function nudgeLine() {
      var n = el('<p class="lsg-notice is-tip lsg-nudge" data-k="nudge" data-provider="openverse"><span>' + esc(SAY.nudge()) + '</span></p>');
      var go = el('<button type="button" class="sx-link" data-fk="nudge">Connect Openverse (free)</button>');
      go.onclick = function () { connectOpenverse(v); };
      var x = el('<button type="button" class="sx-iconbtn lsg-nudge-x has-label" aria-label="Hide this tip" title="Hide this tip">' + ic('x') + '<span>Hide</span></button>');
      x.onclick = function () { nudgeOff(); paintAll(true); var nb = root.querySelector('.lsg-notes'); if (nb) try { nb.focus({ preventScroll: true }); } catch (e) {} };
      n.appendChild(go); n.appendChild(x);
      return n;
    }
    function libNotes(box, skip) {
      if (st.view !== 'browse') return;
      var now = Date.now(), searching = [];
      Object.keys(st.online).forEach(function (id) {
        var o = st.online[id], p = provider(id);
        if (!p || skip[id]) return;
        if (o.error) box.appendChild(libLine(p, o.error));
        else if (o.loading && now - o.at >= SLOW_MS) { box.appendChild(libLine(p, null, true)); if (id === 'openverse' && nudgeOk(onlineQuery())) box.appendChild(nudgeLine()); }
        else if (o.page === 0 && (o.loading || o.more)) searching.push(p.name);   /* later pages: the skeleton row says it */
      });
      resting().forEach(function (r) { if (!skip[r.p.id]) box.appendChild(libLine(r.p, { status: 429, retryAfter: r.left })); });
      /* Close to the day's limit without an account: how many are left, and Connect. */
      var b = st.online.openverse || resting().some(function (r) { return r.p.id === 'openverse'; }) ? ovBudget() : null;
      if (b && b.anonymous && b.near && !b.out && !box.querySelector('[data-state="budget"]')) {
        var bl = el('<p class="lsg-notice is-tip lsg-libnote is-budget" data-provider="openverse" data-state="near" data-k="budget-near"><span>' + esc(SAY.budget(b.day.left)) + '</span></p>');
        var bb = el('<button type="button" class="sx-link" data-fk="budget">Connect</button>');
        bb.onclick = function () { connectOpenverse(v); };
        bl.appendChild(bb);
        box.appendChild(bl);
      }
      refused().forEach(function (p) { if (!skip[p.id]) box.appendChild(libLine(p, { status: 401 })); });
      if (searching.length) box.appendChild(el('<p class="lsg-libline" data-state="searching" data-k="searching"><i class="lsg-spin" aria-hidden="true"></i><span>' + esc(SAY.searching(searching)) + '</span></p>'));
    }
    /* The notes are rebuilt off screen and only what changed is swapped in: a line that stays keeps its node (and a focused
       Try again keeps focus); a countdown changes only its words. Library-state changes are announced once, in a separate
       live region, so a screen reader is not told the same lines on every page. */
    var said = null;
    function syncNotes(box, next) {
      var old = {};
      [].slice.call(box.children).forEach(function (n) { old[n.getAttribute('data-k')] = n; });
      var want = [].slice.call(next.children);
      want.forEach(function (n, i) {
        if (!n.getAttribute('data-k')) n.setAttribute('data-k', 'n' + i + ':' + n.className);
        var k = n.getAttribute('data-k'), o = old[k], use = n;
        n._sig = n.outerHTML;   /* as built: the help layer may add attributes to a node once it is on screen */
        if (o) {
          if (o._sig === n._sig) use = o;
          else if (k.indexOf('lib:') === 0 && o.querySelector('span') && n.querySelector('span')) { o.querySelector('span').textContent = n.querySelector('span').textContent; o._sig = n._sig; use = o; }
        }
        want[i] = use;
      });
      want.forEach(function (n, i) { if (box.children[i] !== n) box.insertBefore(n, box.children[i] || null); });
      while (box.children.length > want.length) box.removeChild(box.lastElementChild);
      var lines = [].slice.call(box.querySelectorAll('.lsg-libnote, .lsg-libline'));
      var sig = lines.map(function (n) { return n.getAttribute('data-k'); }).join('|');
      if (sig !== said) {
        said = sig;
        var live = root.querySelector('.lsg-live');
        if (live) live.textContent = lines.map(function (n) { var s = n.querySelector('span'); return s ? s.textContent : ''; }).join(' ');
      }
    }
    function notes(skip) {
      var box = document.createElement('div');
      libNotes(box, skip || {});
      /* Our collection: count, "Did you mean", partial matches; with no search, recent and suggested searches. */
      if (st.view === 'browse' && st.q && st.src !== 'all' ? st.src === 'local' : st.view === 'browse' && st.q) {
        var n0 = st.localList.length;
        var line = el('<p class="lsg-count-line" data-k="count" data-le-help="stock-search" data-le-help-at="none"></p>');
        var nF = st.src === 'all' ? st.folderN || 0 : 0;
        n0 -= st.src === 'all' ? st.folderHead || 0 : 0;
        if (n0) line.innerHTML = '<b>' + n0 + '</b> photo' + (n0 === 1 ? '' : 's') + ' in the JustEdit collection for “' + esc(st.q) + '”' + (st.partial ? ' <span>(closest matches: no photo has every word)</span>' : '');
        else {
          /* None of ours, but the grid may be full of a library's photos: say where they come from, not "No photos". */
          var from = [], seen = {};
          st.items.forEach(function (it) { if (!it.local && it.provider && !seen[it.provider]) { seen[it.provider] = 1; from.push(providerName(it.provider)); } });
          line.innerHTML = 'None in the JustEdit collection for “' + esc(st.q) + '”' + (from.length ? '. Showing photos from ' + esc(names(from)) + '.' : '.');
        }
        if (nF) line.insertAdjacentHTML('beforeend', ' · <b>' + nF + '</b> in your folders');
        /* More folder photos than the first few shown: one click to see them all, in their folder, with this search. */
        var topF = nF > (st.folderHead || 0) && st.folderTop && FO() && FO().info ? FO().info(st.folderTop) : null;
        if (topF) {
          var seeF = el('<button type="button" class="sx-link lsg-seefolder"></button>');
          seeF.textContent = 'See all in “' + topF.name + '”';
          seeF.onclick = function () { setState({ src: 'folder:' + topF.id, view: 'browse', cat: '' }); };
          line.appendChild(document.createTextNode(' '));
          line.appendChild(seeF);
        }
        box.appendChild(line);
        if (st.fix && st.fix.toLowerCase() !== st.q.toLowerCase()) {
          var dym = el('<p class="lsg-notice is-tip lsg-dym" data-k="dym"><span>Did you mean <button type="button" class="sx-link" data-fk="dym"></button>?</span></p>');
          var fb2 = dym.querySelector('button');
          fb2.textContent = st.fix;
          fb2.onclick = function () { rememberSearch(st.fix); setState({ q: st.fix }); if (v.field) { v.field.value = st.q; v.field.focus(); } };
          box.appendChild(dym);
        }
      } else if (st.view === 'browse' && !st.q && (st.src === 'all' || st.src === 'local') && st.ready && st.lib.length) {
        var recent = recentSearches().slice(0, 6);
        var sugg = Search.suggestions(wide ? 10 : 6).filter(function (s) { return recent.indexOf(s) < 0; });
        var row = el('<div class="lsg-row lsg-suggest" data-k="suggest" role="group" aria-label="' + (recent.length ? 'Recent searches' : 'Suggested searches') + '"></div>');
        if (recent.length) {
          row.appendChild(el('<span class="lsg-suggest-h">Recent</span>'));
          recent.forEach(function (q) { var b = el('<button type="button" class="lsg-chip is-q">' + svg('clock') + esc(q) + '</button>'); b.onclick = function () { setState({ q: q, view: 'browse' }); if (v.field) v.field.value = q; }; row.appendChild(b); });
          var clr = el('<button type="button" class="sx-link lsg-suggest-clear">Clear</button>');
          clr.onclick = function () { lsSet(LS_SEARCHES, []); paintAll(); };
          row.appendChild(clr);
        }
        if (sugg.length) {
          row.appendChild(el('<span class="lsg-suggest-h">Try</span>'));
          sugg.slice(0, recent.length ? 4 : 10).forEach(function (q) { var b = el('<button type="button" class="lsg-chip is-q">' + ic('search') + esc(q) + '</button>'); b.onclick = function () { rememberSearch(q); setState({ q: q, view: 'browse' }); if (v.field) v.field.value = q; }; row.appendChild(b); });
        }
        if (row.children.length) box.appendChild(row);
      }
      if (folderId() && FO()) FO().notice(box, folderId());
      if (st.view === 'browse' && st.q && st.src === 'all' && consent() === '' && askable()) {
        setupLine(box, v.opts.c || C());
        if (box.lastElementChild) box.lastElementChild.setAttribute('data-k', 'setup');
      } else if (st.view === 'browse' && st.q && st.src === 'all' && consent() === 'deny' && askable()) {
        var off = el('<p class="lsg-notice is-tip lsg-libs-off" data-k="off"><span>Online libraries are off, so only the JustEdit collection is searched.</span></p>');
        var on = el('<button type="button" class="sx-link" data-fk="libs-on">Turn on</button>');
        on.onclick = function () { setConsent('allow'); run(true); };
        off.appendChild(on);
        box.appendChild(off);
      } else if (st.view === 'browse' && st.q && st.src === 'all' && !activeOnline().length && online() && providers().length) {
        var ovOff = provider('openverse') && !connected(provider('openverse'));
        var tip = el('<p class="lsg-notice is-tip" data-k="tip"><span>' + (ovOff ? 'Want more results? Turn Openverse back on (no key needed), or connect another library (optional).' : 'Want more results? Connecting a library is optional and free.') + '</span></p>');
        var go = el('<button type="button" class="sx-link" data-fk="tip">' + (ovOff ? 'Libraries' : 'Connect') + '</button>');
        go.onclick = function () { openConnect('', v); };
        tip.appendChild(go);
        box.appendChild(tip);
      }
      syncNotes(root.querySelector('.lsg-notes'), box);
    }
    /* The source chips' dots follow each library's state as it changes (a 429 or a failure mid-search, a rest that ended),
       without redrawing the chips. */
    function paintDots() {
      providers().forEach(function (p) {
        var d = root.querySelector('.lsg-srcs [data-src="' + p.id + '"] .lsg-dot');
        if (!d) return;
        var o = st.online[p.id], rest = p.status === 'rate-limited';
        var bad = !rest && (p.status === 'error' || !!(o && o.error && o.error.status !== 429 && o.error.status !== 401));
        d.classList.toggle('is-rest', rest);
        d.classList.toggle('is-err', bad);
        d.title = rest ? 'Resting' : bad ? 'Could not answer' : 'Connected';
      });
    }
    /* The large gallery's header count: honest in every state (searching, nothing, a library that failed). */
    function count(loading) {
      if (!wide) return;
      var sh = root.closest('.lsg-sheet'), cnt = sh && sh.querySelector('.lsg-count-live');
      if (!cnt) return;
      var n = st.items.length, plus = hasMore() || loading, fi = folderInfo();
      /* A folder view knows its whole list: its size and its name, not the page loaded so far (unreadable files not counted). */
      var fn = fi ? st.localList.filter(function (x) { return !x.bad; }).length : 0;
      var t = fi ? fnum(fn) + ' photo' + (fn === 1 ? '' : 's') + (st.q ? ' for “' + st.q + '”' : '') + ' in “' + fi.name + '”'
        : n ? n + (plus ? '+' : '') + (n === 1 && !plus ? ' photo' : ' photos') : loading ? 'Searching…' : '';
      if (cnt.textContent !== t) cnt.textContent = t;
      /* Said aloud once a search or a page has settled (not for every library or page that joins on the way). */
      var say = sh.querySelector('.lsg-count-say');
      if (!say) return;
      clearTimeout(say._t);
      if (loading || !t) return;
      say._t = setTimeout(function () { if (say.isConnected && say.textContent !== t) say.textContent = t; }, 700);
    }
    v.refocus = function (fk) {
      var n = fk ? root.querySelector('[data-fk="' + fk + '"]') : null;
      var nb = root.querySelector('.lsg-notes');
      if (!n && nb.children.length) n = nb;
      if (!n) n = grid.querySelector('.lsg-open') || v.field || (root.closest('.lsg-sheet') && root.closest('.lsg-sheet').querySelector('.lsg-bigsearch input'));
      if (n) try { n.focus({ preventScroll: true }); } catch (e) {}
    };
    /* light: only the words changed (a library became slow, a countdown): the grid is left as it is when it has photos. */
    v.paint = function (light) {
      if (!root.isConnected) return;
      var browse = st.view === 'browse';
      var loading = loadingNow();
      /* With nothing to show: which state the grid says (failed, a refused key, or nothing found), worked out first so the
         notes do not repeat it. */
      var kind = '', failed = [], keyed = [], restingNow = [], skip = {};
      if (!st.items.length && !loading) {
        kind = 'none';
        if (browse) {
          failed = Object.keys(st.online).filter(function (id) { var o = st.online[id]; return o.error && o.error.status !== 401 && o.error.status !== 429 && provider(id); });
          keyed = !st.localList.length ? Object.keys(st.online).filter(function (id) { var o = st.online[id]; return o.error && o.error.status === 401 && provider(id); }).map(provider).concat(refused()) : [];
          if (failed.length) kind = 'failed';
          else if (keyed.length && !Object.keys(st.online).some(function (id) { return !st.online[id].error; })) kind = 'key';
          /* A connected library that is only waiting out its limit is named, not hidden behind "Connect a photo library". */
          else restingNow = st.q && consent() === 'allow' && online() ? providers().filter(function (x) { return connected(x) && x.status === 'rate-limited'; }) : [];
        }
      }
      failed.forEach(function (id) { skip[id] = 1; });
      if (kind === 'key') skip[keyed[0].id] = 1;
      restingNow.forEach(function (x) { skip[x.id] = 1; });
      count(loading);
      notes(skip);
      paintDots();
      if (light && st.items.length) return;
      if (!st.items.length) {
        grid.innerHTML = '';
        /* Still answering: skeletons (the notes name who), never "No photos". */
        if (loading) {
          grid.innerHTML = skeletons(9);
          paintFoot();
          /* A library answered but kept nothing yet (a page of only wide photos under Square): its next page, now. */
          if (browse && !st.waitOnline && !pendingOnline() && pagingOnline()) requestAnimationFrame(function () { if (root.isConnected && !st.items.length && !pendingOnline() && pagingOnline()) more(true); });
          return;
        }
        var fe = st.view === 'browse' && folderId() && FO() ? FO().empty(folderId(), st.q) : null;
        if (fe && fe.wait) { grid.innerHTML = skeletons(9); paintFoot(); return; }
        if (fe) { grid.appendChild(state(fe.title, fe.text, fe.actions, fe.icon)); paintFoot(); return; }
        var clearAll = function () { if (v.field) v.field.value = ''; setState({ q: '', cat: '', orient: '', color: '', people: '' }); };
        if (kind === 'failed') {
          /* A library could not answer: say that, with Try again, instead of "No photos" (there may well be some). */
          var fnames = failed.map(function (id) { return provider(id).name; }), who = names(fnames);
          var off = !online();
          grid.appendChild(state(off ? 'You are offline' : (failed.length > 1 ? who + ' could not answer' : 'Could not reach ' + who),
            (st.q && st.localList.length === 0 ? 'The JustEdit collection has none for “' + st.q + '”. ' : '') + (off ? 'Connect to the internet, then try again.' : SAY.maybe(fnames) + ' Check the connection and try again.'),
            [{ label: 'Try again', primary: true, fn: function () { failed.forEach(function (id) { retryLib(id); }); } },
              { label: 'Clear search', fn: clearAll }], svg('offline')));
          grid.lastChild.setAttribute('data-state', 'failed');
          paintFoot();
          return;
        }
        /* The only other library had its key refused: that is the news, with the way to fix it. */
        if (kind === 'key') {
          var kp = keyed[0];
          grid.appendChild(state(kp.name + ' did not accept the saved key', 'Fix the key to search ' + kp.name + ' again. Nothing in the JustEdit collection matches' + (st.q ? ' “' + st.q + '”' : '') + '.',
            [{ label: 'Fix key', primary: true, fn: function () { openConnect(kp.id, v); } },
              { label: 'Clear search', fn: clearAll }], svg('key')));
          grid.lastChild.setAttribute('data-state', 'key');
          paintFoot();
          return;
        }
        if (st.view === 'favs') grid.appendChild(state('No favourites yet', 'Tap the heart on any photo to keep it here, on this device.', [], ic('heart')));
        else if (st.view === 'recent') grid.appendChild(state('Nothing used yet', 'Photos you add, replace or download from the gallery appear here.', [], svg('clock')));
        else {
          var p = provider(st.src);
          var acts = [], why, title = st.q ? 'No photos for “' + st.q + '”' : 'No photos here yet', mark = '';
          /* Pixabay cannot ask for square photos: when pages of wide ones kept none, that is said, with the way out. */
          var sparse = st.orient === 'square' ? Object.keys(st.online).filter(function (id) { return st.online[id].sparse && provider(id); }).map(function (id) { return provider(id).name; }) : [];
          if (sparse.length) {
            mark = 'sparse';
            title = st.q ? 'Few square photos for “' + st.q + '”' : 'Few square photos here';
            why = names(sparse) + (sparse.length > 1 ? ' have' : ' has') + ' few square photos for this search. Try any shape, or Landscape.';
            acts.push({ label: 'Any shape', primary: true, fn: function () { setState({ orient: '' }); } });
          } else {
            if (st.q || st.cat || st.orient || st.color || st.people) acts.push({ label: 'Clear search and filters', primary: true, fn: clearAll });
            var ovOut = restingNow.length === 1 && restingNow[0].id === 'openverse' && ovBudgetRest();
            if (ovOut) { mark = 'budget'; acts.push({ label: 'Connect Openverse', fn: function () { connectOpenverse(v); } }); }
            else if (restingNow.length) { mark = 'rest'; acts.push({ label: 'Try now', fn: function () { restingNow.forEach(function (x) { retryLib(x.id); }); } }); }
            else if (st.q && !activeOnline().length && providers().length) acts.push({ label: 'Connect a photo library', fn: function () { openConnect('', v); } });
            var ob = ovOut ? ovBudget() : null;
            why = ovOut ? (ob && ob.day.left > 0 ? SAY.minute(api().cooldown('openverse')) : SAY.budget(0)) : restingNow.length ? names(restingNow.map(function (x) { return x.name || x.id; })) + ' asked for a short break after many searches. ' + (restingNow.length > 1 ? 'They are' : 'It is') + ' back ' + inTime(Math.max.apply(null, restingNow.map(function (x) { var a = api(); return a && a.cooldown ? a.cooldown(x.id) : 60; }))) + '. Or try one of these.'
              : (p && !online() ? 'You are offline. The JustEdit collection still works.' : (st.fix ? 'Check the spelling, or try one of these.' : 'Try a simpler word, another collection, fewer filters, or one of these.'));
          }
          var empty = state(title, why, acts, ic('search'));
          if (mark) empty.setAttribute('data-state', mark);
          var tries = sparse.length ? [] : Search.suggestions(8);
          if (tries.length) {
            var tr = el('<div class="lsg-tries" role="group" aria-label="Suggested searches"></div>');
            tries.forEach(function (q) { var b = el('<button type="button" class="lsg-chip is-q">' + esc(q) + '</button>'); b.onclick = function () { rememberSearch(q); setState({ q: q, cat: '', orient: '', color: '', people: '', view: 'browse' }); if (v.field) v.field.value = q; }; tr.appendChild(b); });
            empty.appendChild(tr);
          }
          grid.appendChild(empty);
        }
        paintFoot();
        return;
      }
      layout();
      if (loading) grid.insertAdjacentHTML('beforeend', skeletons(4));
      paintFoot();
      fill();
    };
    var filling = 0;
    function scroller(n) {
      for (n = n.parentElement; n && n !== document.body; n = n.parentElement) { var o = getComputedStyle(n).overflowY; if (o === 'auto' || o === 'scroll') return n; }
      return null;
    }
    function fill() {
      if (filling || !canMore(v.scrolled)) return;
      filling = requestAnimationFrame(function () {
        filling = 0;
        if (!root.isConnected || !canMore(v.scrolled)) return;
        var s = root.querySelector('.lsg-sentinel');
        if (!s.getClientRects().length) return;   /* a hidden page of the panel never pages in */
        var sp = wide ? main : scroller(root), r = s.getBoundingClientRect();
        var bottom = sp ? sp.getBoundingClientRect().bottom : window.innerHeight;
        if (r.top < bottom + 600) more(v.scrolled);
      });
    }
    var ro = 'ResizeObserver' in window ? new ResizeObserver(function () { if (grid.clientWidth && Math.abs(grid.clientWidth - lastW) > 2 && st.items.length) layout(); }) : null;
    if (ro) ro.observe(grid);
    var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (en) {
      if (en.some(function (x) { return x.isIntersecting; }) && root.isConnected && canMore(v.scrolled)) more(v.scrolled);
    }, { root: wide ? main : null, rootMargin: '0px 0px 600px 0px' }) : null;
    if (io) io.observe(root.querySelector('.lsg-sentinel'));
    /* The person scrolls this view (wheel, touch, keys or its scrollbar): from then on its end asks for the next pages. */
    var onScroll = function (e) {
      var t = e.target === document ? document.scrollingElement : e.target;
      if (!t || !t.contains || !t.contains(root) && !(wide && t === main)) return;
      if (!v.scrolled) { v.scrolled = true; fill(); }
    };
    document.addEventListener('scroll', onScroll, true);
    v.destroy = function () { if (ro) ro.disconnect(); if (io) io.disconnect(); document.removeEventListener('scroll', onScroll, true); };
    views.push(v);
    v.chrome();
    v.paint();
    /* A view that opens on a search takes the pages already answered at once; it asks only for a first page no view has. */
    if (st.ready) { var n0 = st.items.length; askOnline(false); if (st.items.length !== n0) paintAll(); }
    return v;
  }
  function debounce(fn, ms) { var t; return function () { var a = arguments; clearTimeout(t); t = setTimeout(function () { fn.apply(null, a); }, ms); }; }
  /* light (true only): the words may have changed, not the photos. Focus is never lost: a pressed button the repaint
     removed (Try again, Try now) hands focus to its new twin, else to the notes that say what happens now. */
  function paintAll(light) {
    views = views.filter(function (v) { if (v.root.isConnected) return true; if (v.destroy) v.destroy(); return false; });
    var had = document.activeElement, home = null;
    if (had && had !== document.body) views.forEach(function (v) { if (v.root.contains(had)) home = v; });
    var fk = home && had.getAttribute ? had.getAttribute('data-fk') || '' : '';
    views.forEach(function (v) { v.paint(light === true); });
    if (home && !had.isConnected && (!document.activeElement || document.activeElement === document.body)) home.refocus(fk);
    tick();
  }
  /* While a "back in about N s" is on screen, its words are refreshed every few seconds. */
  function tick() {
    if (tickTimer) return;
    if (!views.some(function (v) { return v.root.querySelector('.lsg-libnote[data-state="rest"], .lsg-state[data-state="rest"]'); })) return;
    tickTimer = setTimeout(function () { tickTimer = 0; paintAll(true); }, 5000);
  }
  function boot() {
    if (st.ready) return Promise.resolve();
    return library().then(function (list) {
      st.lib = list;
      st.ready = true;
      run(true);
      views.forEach(function (v) { v.chrome(); });
    });
  }

  /* A folder was added, read, allowed or removed. What is shown is patched in place: the folder view keeps the pages
     already loaded and its scroll; a search under All swaps only its folder photos at the head and keeps the online
     answers it has or is waiting for (a new search would drop them). Events about another folder change only its count. */
  function patchFolders(ids) {
    if (!st.ready || st.view !== 'browse' || !FO()) return false;
    var fid = folderId();
    if (fid) {
      if (ids && ids.indexOf(fid) < 0) return false;
      var list = FO().items(fid, st.q, true);
      st.localList = list;
      st.localShown = Math.min(list.length, Math.max(st.localShown, Math.min(PAGE_LOCAL, list.length)));
      st.items = list.slice(0, st.localShown);
      return true;
    }
    if (st.src !== 'all' || !st.q) return false;
    var oldHead = st.folderHead || 0, rest = Math.max(0, st.localShown - oldHead);
    var head = folderSlice();
    st.folderHead = head.length;
    st.localList = head.concat(st.localList.slice(oldHead));
    st.localShown = Math.min(st.localList.length, head.length + rest);
    st.items = head.concat(st.items.filter(function (x) { return x.provider !== 'folder'; }));
    return true;
  }
  var leftFolder = '', leftAt = 0;   /* the folder view that closed because its folder was removed: Undo opens it again */
  window.addEventListener('le-folders', function (e) {
    views = views.filter(function (v) { return v.root.isConnected; });
    if (!views.length) return;
    var d = (e && e.detail) || {}, changed = d.changed !== false, ids = Array.isArray(d.ids) ? d.ids : null;
    /* Keyboard focus in the folder list or the folder's row: kept on the same control, or the next folder, after the redraw. */
    var a = document.activeElement, zone = a && a.closest ? a.closest('.lsg-side, .lsg-chips, .lsg-fohead') : null;
    var key = '', idx = -1, home = null;
    if (zone) {
      key = a.getAttribute('data-src') ? '[data-src="' + cssEsc(a.getAttribute('data-src')) + '"]' : a.getAttribute('aria-label') ? '[aria-label="' + cssEsc(a.getAttribute('aria-label')) + '"]' : '';
      var rowEl = a.closest('.fo-siderow, .fo-chip');
      if (rowEl) idx = [].slice.call(zone.querySelectorAll('.fo-siderow, .fo-chip:not(.fo-addchip)')).indexOf(rowEl);
      views.some(function (v) { if (v.root.contains(a)) { home = v; return true; } return false; });
    }
    var fid = folderId();
    if (fid && FO() && FO().info && !FO().info(fid)) {
      /* The folder on show was removed: back to everything (the Undo in the message brings this view back). */
      leftFolder = fid; leftAt = Date.now();
      setState({ src: 'all', view: 'browse', cat: '' });
    } else if (leftFolder && FO() && FO().info && FO().info(leftFolder) && Date.now() - leftAt < 15000 && st.src === 'all' && st.view === 'browse' && !st.cat && !st.q) {
      var back = leftFolder;
      leftFolder = '';
      setState({ src: 'folder:' + back, view: 'browse', cat: '' });
    } else {
      if (changed) patchFolders(ids);
      paintAll();
      views.forEach(function (v) { v.chrome(); });
    }
    if (zone && !(document.activeElement && document.activeElement !== document.body && document.activeElement.isConnected && document.activeElement.closest('.lsg-side, .lsg-chips, .lsg-fohead'))) {
      var root = home && home.root.isConnected ? home.root : (views[0] && views[0].root);
      if (!root) return;
      var n = key ? root.querySelector('.lsg-side ' + key + ', .lsg-chips ' + key + ', .lsg-fohead ' + key) : null;
      if (!n) {
        var rows = root.querySelectorAll('.lsg-side .fo-nav, .lsg-chips .fo-chip:not(.fo-addchip)');
        n = (idx >= 0 && rows.length ? rows[Math.min(idx, rows.length - 1)] : null) || root.querySelector('.lsg-side .fo-add, .lsg-chips .fo-addchip') || root.querySelector('.lsg-side .lsg-nav, .lsg-chips [data-src="all"]');
      }
      if (n) try { n.focus({ preventScroll: true }); } catch (err) {}
    }
  });

  /* ---------- Inline view (Uploads → Stock photos, the replace sheet, the collage picker) ---------- */
  function render(c, host, opts) {
    studio = c || studio;
    opts = Object.assign({}, opts || {});
    opts.c = c;
    host.innerHTML = '';
    var v = mount(host, opts);
    boot();
    return v;
  }

  /* ---------- Overlay ---------- */
  var ov = null;
  var layers = [];   /* open overlays, top last: [{ node, close }] */
  function top() { return layers[layers.length - 1] || null; }
  function focusables(node) {
    return [].slice.call(node.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select, textarea, summary, [tabindex]:not([tabindex="-1"])'))
      .filter(function (n) { return n.offsetParent !== null || n === document.activeElement; });
  }
  /* Tab stays inside the top layer and Escape closes it (window capture, so the studio's own dialog handlers never see
     them). Other keys reach the controls inside, then stop at the layer, so studio shortcuts do not act behind it. */
  function keyGuard(e) {
    var t = top();
    if (!t) return;
    if (e.key === 'Tab') {
      e.stopPropagation();
      var list = focusables(t.node);
      if (!list.length) { e.preventDefault(); return; }
      var i = list.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); list[list.length - 1].focus(); }
      else if (!e.shiftKey && (i < 0 || i === list.length - 1)) { e.preventDefault(); list[0].focus(); }
      return;
    }
    if (e.key === 'Escape') {
      var a = document.activeElement;
      if (a && a.classList && a.classList.contains('sx-val-in')) return;
      if (a && a.type === 'search' && a.value && t.node.contains(a)) return;   /* Esc clears the search first */
      /* (the panel kit's own Esc, on the same window, may have cleared that search already: it says so with preventDefault) */
      if (e.defaultPrevented && a && a.type === 'search' && t.node.contains(a)) return;
      e.stopPropagation(); e.preventDefault();
      if (t.escape) t.escape(); else t.close();
      return;
    }
    if (!t.node.contains(e.target)) { e.stopPropagation(); if (t.keys) t.keys(e); }
  }
  function layerKeys(e) {
    var t = top();
    if (!t || t.node !== e.currentTarget) return;
    e.stopPropagation();
    if (t.keys && !e.defaultPrevented) t.keys(e);
  }
  function pushLayer(layer) {
    layer.node.addEventListener('keydown', layerKeys);
    if (!layers.length) window.addEventListener('keydown', keyGuard, true);
    layer.back = document.activeElement;
    layers.push(layer);
    document.documentElement.classList.add('lsg-locked');
  }
  function popLayer(layer) {
    layers = layers.filter(function (x) { return x !== layer; });
    if (!layers.length) { window.removeEventListener('keydown', keyGuard, true); document.documentElement.classList.remove('lsg-locked'); }
    var back = layer.back;
    if (back && back.isConnected) try { back.focus({ preventScroll: true }); } catch (e) {}
  }
  function open(opts) {
    opts = opts || {};
    studio = opts.c || studio || window.LEStudio;
    if (ov) { if (opts.connect != null) openConnect(opts.connect, ov.view); return ov; }
    /* (from Settings: the library list in its own dialog; the gallery is not needed for it) */
    if (opts.connect === 'setup') { setup(studio, consent() === 'allow' ? { step: 'libraries' } : { step: 'welcome' }); return null; }
    var node = el('<div class="sx-modal lsg-ov" role="dialog" aria-modal="true" aria-label="Photos">' +
      '<div class="lsg-sheet">' +
        '<div class="lsg-grip" aria-hidden="true"><i></i></div>' +
        '<header class="lsg-head"><div class="lsg-title"><h2>Photos</h2><span class="lsg-count-live"></span><span class="lsg-count-say sr-only" role="status" aria-live="polite"></span></div>' +
          '<form class="sx-search lsg-search lsg-bigsearch" role="search">' + ic('search') + '<input type="search" enterkeyhint="search" aria-label="Search photos" placeholder="Search portraits, food, textures…" data-le-help="stock-search" data-le-help-at="none"></form>' +
          '<button type="button" class="btn btn-ghost btn-sm lsg-head-connect" data-le-help="stock-connect" data-le-help-at="none">' + svg('key') + '<span>Connect</span></button>' +
          '<button type="button" class="sx-iconbtn lsg-close has-label" aria-label="Close the gallery" title="Close the gallery">' + ic('x') + '<span>Close</span></button></header>' +
        '<div class="lsg-ovbody"></div>' +
      '</div></div>');
    document.body.appendChild(node);
    var body = node.querySelector('.lsg-ovbody');
    var view = mount(body, { wide: true, mode: opts.mode || 'add', onPick: opts.onPick, pickLabel: opts.pickLabel, c: studio });
    var form = node.querySelector('.lsg-bigsearch'), field = form.querySelector('input');
    view.field = field;
    wireSearch(form, field, view);


    function close() {
      if (!ov) return;
      var o = ov;
      ov = null;
      node.classList.remove('is-on');
      popLayer(o.layer);
      setTimeout(function () { if (view.destroy) view.destroy(); node.remove(); paintAll(); views.forEach(function (x) { x.chrome(); if (x.field) x.field.value = st.q; }); sharedSig = ''; shared(); }, reduced() ? 0 : 200);
    }
    node.querySelector('.lsg-close').onclick = close;
    /* Connect: the photo library setup (the first step while online libraries were never allowed). */
    node.querySelector('.lsg-head-connect').onclick = function () { setup(studio, consent() === 'allow' ? { step: 'libraries' } : { step: 'welcome' }); };
    node.addEventListener('mousedown', function (e) { if (e.target === node) close(); });
    var layer = { node: node, close: close, keys: function (e) {
      if (e.key === '/' && !/^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '')) { e.preventDefault(); field.focus(); }
    } };
    layer.escape = close;
    pushLayer(layer);
    ov = { node: node, view: view, close: close, layer: layer };
    dragSheet(node, close);
    requestAnimationFrame(function () { node.classList.add('is-on'); });
    setTimeout(function () { if (opts.connect == null && !window.__lePlsOpen) (window.matchMedia && matchMedia('(pointer: coarse)').matches ? node.querySelector('.lsg-close') : field).focus({ preventScroll: true }); }, 40);
    boot();
    if (opts.connect != null) openConnect(opts.connect, view);
    return ov;
  }

  /* On a phone the gallery is a sheet from the bottom edge. Its grip and title bar drag it, and so does the grid by the
     shared sheet rules (LE.motion.grab, le-motion.js): it opens at full height, rests at full or at a little over half
     (the page shows above it), the photos scroll at full, and pulled or flicked down it closes. */
  function dragSheet(node, close) {
    if (!LE.motion || !LE.motion.tall) return;
    var sh = node.querySelector('.lsg-sheet');
    LE.motion.tall(sh, {
      grip: sh.querySelector('.lsg-grip'), head: sh.querySelector('.lsg-head'), close: close,
      on: function () { return !!ov && ov.node === node && !sh.querySelector('.lsg-connect'); }
    });
  }

  /* ---------- Connect a photo library ----------
     The guides (one step at a time, key check, Openverse registration) live in le-studio-stock-setup.js; they open in
     their own dialog above whatever is on screen, so "Fix key" in the Photos panel no longer opens the gallery first. */
  function openConnect(id, fromView) {
    var c = (fromView && fromView.opts && fromView.opts.c) || C();
    setup(c, id ? { step: 'guide', id: id } : { step: 'libraries' });
  }

  /* ---------- Pixels: decode, edit, bake ---------- */
  function decodeBlob(blob, maxEdge) {
    var make = function (src, w, h) {
      var s = maxEdge ? Math.min(1, maxEdge / Math.max(w, h)) : 1;
      var cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(w * s)); cv.height = Math.max(1, Math.round(h * s));
      var x = cv.getContext('2d');
      x.imageSmoothingQuality = 'high';
      x.drawImage(src, 0, 0, cv.width, cv.height);
      return cv;
    };
    if (typeof createImageBitmap === 'function') {
      return createImageBitmap(blob).then(function (bmp) { var cv = make(bmp, bmp.width, bmp.height); if (bmp.close) bmp.close(); return cv; });
    }
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(blob), im = new Image();
      im.onload = function () { URL.revokeObjectURL(u); res(make(im, im.naturalWidth, im.naturalHeight)); };
      im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('Could not read that photo.')); };
      im.src = u;
    });
  }
  function fetchLocal(path) {
    return fetch(urlOf(path), { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error('That photo is not available on this copy.'); return r.blob(); });
  }
  function previewBlob(it) {
    if (it.provider === 'folder') return FO() ? FO().file(it) : Promise.reject(new Error('Folders are not ready.'));
    if (it.local) return fetchLocal(it.preview || it.file);
    var a = api();
    if (!a) return Promise.reject(new Error('Stock photos are not available.'));
    return a.fetchBlob(it.preview || it.thumb, { maxBytes: 6 * 1024 * 1024, fallback: it.thumb });
  }
  /* The full picture as a File carrying its source (provider, photographer, licence) for credits. */
  /* Size of our photos: "std" is the fast 1400 px WebP; "full" the model's own resolution as JPEG (manifest full/fw/fh/fbytes),
     loaded only when chosen. Automatic: full when the page is bigger than the standard photo would cover at 1:1 (print pages,
     posters), else standard; the person's last explicit choice wins. */
  var LS_SIZE = 'le-stock-size';
  function hasFull(it) { return !!(it && it.local && it.full); }
  function autoSize(c, it) {
    if (!hasFull(it)) return 'std';
    var mine = lsGet(LS_SIZE, '');
    if (mine === 'std' || mine === 'full') return mine;
    var d = c && c.S && c.S.project && c.doc ? c.doc() : null;
    if (!d) return 'std';
    return Math.max(d.width || 0, d.height || 0) > Math.max(it.w || 0, it.h || 0) ? 'full' : 'std';
  }
  function fmtMB(b) { return b >= 1e6 ? (Math.round(b / 1e5) / 10) + ' MB' : b ? Math.max(1, Math.round(b / 1e3)) + ' KB' : ''; }
  function fullFile(it, size) {
    if (it.provider === 'folder') return FO() ? FO().file(it) : Promise.reject(new Error('Folders are not ready.'));
    if (it.local && size === 'full' && it.full) {
      return fetchLocal(it.full).then(function (b) {
        var f = new File([b], (it.id || 'photo') + '-full.jpg', { type: 'image/jpeg' });
        f.source = it.source || { provider: 'justedit' };
        f._leResized = true;   /* the studio keeps these JPEG bytes as they are */
        return f;
      });
    }
    if (it.local) {
      return fetchLocal(it.file).then(function (b) {
        var type = b.type && /^image\//.test(b.type) ? b.type : 'image/webp';
        var f = new File([b], (it.id || 'photo') + (type === 'image/jpeg' ? '.jpg' : type === 'image/png' ? '.png' : '.webp'), { type: type });
        f.source = it.source || { provider: 'justedit' };
        return f;
      });
    }
    return api().importHit(it.hit).then(function (res) { var f = res.file || res.blob; if (res.source && !f.source) f.source = res.source; return f; });
  }
  function fresh() { return { aspect: 'orig', zoom: 1, cx: 0.5, cy: 0.5, rot: 0, fx: false, fy: false, look: '', inten: 100, adj: {}, size: '', enhance: false }; }
  function geomOn(ed) { return ed.rot % 360 !== 0 || ed.fx || ed.fy || ed.aspect !== 'orig'; }
  function lookOn(ed) { return !!ed.look || Object.keys(ed.adj).some(function (k) { return ed.adj[k]; }); }
  function aspectOf(ed) { var a = ASPECTS.filter(function (x) { return x[0] === ed.aspect; })[0]; return a ? a[2] : 0; }
  /* Crop box (0..1) in the rotated picture for the chosen aspect, zoom and centre. */
  function cropBox(ed, W, H) {
    var r = aspectOf(ed);
    if (!r) return { x: 0, y: 0, w: 1, h: 1 };
    var cw = W / H > r ? H * r : W, ch = W / H > r ? H : W / r;
    cw /= ed.zoom; ch /= ed.zoom;
    var x = clamp(ed.cx * W - cw / 2, 0, W - cw), y = clamp(ed.cy * H - ch / 2, 0, H - ch);
    return { x: x / W, y: y / H, w: cw / W, h: ch / H };
  }
  function geomSteps(ed, W, H, withCrop) {
    var s = [];
    if (ed.fx) s.push({ operation: 'flip', parameters: { axis: 'horizontal' } });
    if (ed.fy) s.push({ operation: 'flip', parameters: { axis: 'vertical' } });
    if (ed.rot % 360) s.push({ operation: 'rotate', parameters: { degrees: ed.rot % 360 } });
    if (withCrop && ed.aspect !== 'orig') { var turned = (ed.rot / 90) % 2 !== 0; s.push({ operation: 'crop', parameters: cropBox(ed, turned ? H : W, turned ? W : H) }); }
    return s;
  }
  function lookSteps(ed) {
    var s = [], pack = {};
    ['brightness', 'contrast', 'saturation'].forEach(function (k) { if (ed.adj[k]) pack[k] = ed.adj[k]; });
    if (ed.adj.warmth) pack.temperature = ed.adj.warmth;
    if (Object.keys(pack).length) s.push({ operation: 'adjust', parameters: pack });
    if (ed.look) s.push({ operation: 'filter', parameters: { name: ed.look, intensity: ed.inten } });
    return s;
  }
  function layerLook(ed) {
    var adj = {};
    LIGHT.forEach(function (d) { if (ed.adj[d[0]]) adj[d[0]] = ed.adj[d[0]]; });
    return { filter: ed.look ? { name: ed.look, intensity: ed.inten } : null, adjust: adj };
  }
  function toBlob(cv, type, q) {
    if (LE.toBlob) return LE.toBlob(cv, type, q);
    return new Promise(function (res, rej) { cv.toBlob(function (b) { if (b) res(b); else rej(new Error('Could not save that photo.')); }, type, q); });
  }
  /* Bakes the geometry (and the look when asked) into a new file at full size. Nothing to do: the same file. */
  function bake(file, ed, withLook) {
    if (!geomOn(ed) && !(withLook && lookOn(ed))) return Promise.resolve(file);
    return decodeBlob(file, 0).then(function (cv) {
      var steps = geomSteps(ed, cv.width, cv.height, true).concat(withLook ? lookSteps(ed) : []);
      return LE.applySteps(cv, steps);
    }).then(function (r) { return toBlob(r.canvas, 'image/jpeg', file._leResized ? 0.95 : 0.92); }).then(function (b) {
      var f = new File([b], String(file.name || 'photo').replace(/\.[^.]+$/, '') + '-edited.jpg', { type: 'image/jpeg' });
      if (file.source) f.source = file.source;
      if (file._leResized) f._leResized = true;
      return f;
    });
  }

  /* Only a quarter turn into the pixels (lossless in effect, and what the crop box was drawn on). Nothing to turn: the same file. */
  function bakeTurn(file, ed) {
    if (!(ed.rot % 360)) return Promise.resolve(file);
    return decodeBlob(file, 0).then(function (cv) { return LE.applySteps(cv, [{ operation: 'rotate', parameters: { degrees: ed.rot % 360 } }]); })
      .then(function (r) { return toBlob(r.canvas, 'image/jpeg', file._leResized ? 0.95 : 0.92); }).then(function (b) {
        var f = new File([b], String(file.name || 'photo').replace(/\.[^.]+$/, '') + '-edited.jpg', { type: 'image/jpeg' });
        if (file.source) f.source = file.source;
        if (file._leResized) f._leResized = true;
        return f;
      });
  }
  /* The preview's crop and flips as layer properties of the placed photo. The preview flips, then turns; on the turned picture
     a flip across one axis is the same as a flip across the other, so the flips swap for a quarter turn. The crop box was
     drawn on the flipped picture: it is mirrored back onto the turned one. The layer keeps the placed size, in the crop's shape. */
  function layerGeom(c, assetId, ed) {
    var p = {}, turned = (ed.rot / 90) % 2 !== 0;
    var fx = turned ? ed.fy : ed.fx, fy = turned ? ed.fx : ed.fy;
    if (fx) p.flipX = true;
    if (fy) p.flipY = true;
    var m = c.mem && c.mem[assetId];
    if (ed.aspect === 'orig' || !m || !m.canvas) return p;
    var W = m.canvas.width, H = m.canvas.height, b = cropBox(ed, W, H);
    if (fx) b.x = 1 - b.x - b.w;
    if (fy) b.y = 1 - b.y - b.h;
    var r6 = function (v) { return Math.round(clamp(v, 0, 1) * 1e6) / 1e6; };
    p.crop = { x: r6(b.x), y: r6(b.y), w: r6(b.w), h: r6(b.h) };
    var d = c.doc(), cw = W * b.w, ch = H * b.h, s = Math.min(d.width * 0.62 / cw, d.height * 0.62 / ch);
    p.w = cw * s; p.h = ch * s; p.x = (d.width - p.w) / 2; p.y = (d.height - p.h) / 2;
    return p;
  }

  /* ---------- Actions (each insert is one undo step) ---------- */
  function selectedImage(c) { var l = c && c.one ? c.one() : null; return l && l.type === 'image' ? l : null; }
  function act(kind, it, ed, v) {
    var c = (v && v.opts && v.opts.c) || C();
    ed = ed || fresh();
    if (!c) return Promise.resolve(null);
    var busy = kind === 'download' ? 'Preparing the download…' : 'Adding the photo…';
    if (!it.local && it.provider !== 'folder' && !online()) { toast('You are offline. Photos from online libraries need a connection.'); return Promise.resolve(null); }
    var size = ed.size || autoSize(c, it);
    var t0 = setTimeout(function () { toast(size === 'full' ? busy.replace('…', ' at full size…') : busy); }, 500);
    var done = function (out) { clearTimeout(t0); return out; };
    var enhanceId = '';
    if ((kind === 'add' || kind === 'edit') && it.hit && it.hit.svgUrl && c.S && c.S.project && c.scene && !lookOn(ed) && !geomOn(ed)) {
      return addSvgHit(c, it).then(function (id) { done(); if (id) { addRecent(it); if (kind === 'edit') closeAll(); } return id; }, function (err) {
        done();
        toast((err && err.message) || 'Could not add that vector.');
        return null;
      });
    }
    return fullFile(it, size).then(function (file) {
      if (kind === 'download') {
        return bake(file, ed, true).then(function (f) {
          var ext = /png/.test(f.type) ? '.png' : /webp/.test(f.type) ? '.webp' : '.jpg';
          var name = 'justedit-' + (it.local ? it.id : it.provider + '-' + it.id) + (size === 'full' && hasFull(it) ? '-full' : '') + (lookOn(ed) || geomOn(ed) ? '-edited' : '') + ext;
          if (c.download) c.download(f, name); else { var a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000); }
          addRecent(it);
          return true;
        });
      }
      if (kind === 'pick') {
        return bake(file, ed, true).then(function (f) { return c.ingest(f); }).then(function (meta) { addRecent(it); if (v && v.opts && v.opts.onPick) v.opts.onPick(meta.id); return meta; });
      }
      if (kind === 'replace') {
        /* The replace sheet (and the background's photo sheet, which reuses it): the look is baked in. */
        return bake(file, ed, true).then(function (f) { return c.replaceImage({ file: f, source: f.source }); }).then(function (meta) { if (meta) { addRecent(it); closeAll(); if (c.closeModal) c.closeModal(); } return meta; });
      }
      /* Added to the page: only a quarter turn is baked into the pixels; the crop, flips and look become the layer's own
         (crop, flipX / flipY, filter, adjust), so canvas Crop, Reset and Edit photo can still change or undo them. */
      var asLayer = (kind === 'add' || kind === 'edit') && !!c.S.project;
      return (asLayer ? bakeTurn(file, ed) : bake(file, ed, !c.S.project)).then(function (f) {
        if (!c.S.project) return c.newFromPhoto(f).then(function () { addRecent(it); toast('Photo opened as a new design'); closeAll(); if (kind === 'edit') editNow(c, c.S.baseId); return true; });
        return c.ingest(f).then(function (meta) {
          var look = layerLook(ed);
          var hasLook = !!look.filter || Object.keys(look.adjust).length > 0;
          if (kind === 'add' || kind === 'edit') {
            var id = c.batch(function () {
              var nid = c.placeImage(meta.id);
              if (!nid) return nid;
              var p = layerGeom(c, meta.id, ed);
              if (hasLook) { p.filter = look.filter; p.adjust = look.adjust; }
              if (Object.keys(p).length) c.patch(nid, p);
              return nid;
            });
            if (id && c.scene.select) c.scene.select([id]);
            enhanceId = id;
            if (kind === 'edit') { toast('Added to the design'); editNow(c, id); } else addedToast(c, id);
          } else if (kind === 'replace-selected') {
            var l = selectedImage(c);
            if (!l) throw new Error('Select a photo on the page first.');
            var mem = c.mem[meta.id];
            var p = { src: meta.id, crop: c.coverCrop(mem.canvas.width, mem.canvas.height, null, l.w, l.h, null), name: String(meta.name || 'Photo').replace(/\.[^.]+$/, '').slice(0, 40) };
            if (hasLook) { p.filter = look.filter; p.adjust = look.adjust; }
            c.batch(function () { c.patch(l.id, p); });
            enhanceId = l.id;
            if (l.id === c.S.baseId && c.studio) c.studio().baseRegion = { x: 0, y: 0, w: 1, h: 1 };
            toast('Photo replaced, edits kept');
          } else if (kind === 'background') {
            var prev = (c.doc() && c.doc().background) || {};
            var bg = { type: 'image', src: meta.id, fit: 'cover', color: prev.color && prev.type === 'color' ? prev.color : (prev.color || '#ffffff') };
            if (look.filter) bg.filter = look.filter;
            if (Object.keys(look.adjust).length) bg.adjust = look.adjust;
            c.batch(function () { c.scene.setBackground(bg); });
            toast('Photo set as the page background');
          }
          if (c.markDirty) c.markDirty();
          addRecent(it);
          if (enhanceId && ed.enhance && size === 'full') enhance(c, enhanceId);
          return meta;
        });
      });
    }).then(done, function (err) {
      done();
      if (err && err.cancelled) return null;
      toast((err && err.message) || 'Could not use that photo.');
      return null;
    });
  }
  /* Optional AI 2× after inserting a full-size photo: the studio's own upscaler (module upscalelib), one undo step. */
  function canEnhance() {
    var M = LE.modules;
    if (!M || !M.state || M.state('upscalelib') == null) return false;
    return !LE.capabilities || !LE.capabilities.for || LE.capabilities.for('upscale-ai') !== 'unavailable';
  }
  function enhance(c, id) {
    var l0 = c.L(id);
    if (!l0) return Promise.resolve(null);
    var src0 = l0.src;
    toast('Enhancing 2× with AI on this device…');
    return LE.modules.need('upscalelib').then(function () {
      var m = c.mem[src0];
      if (!m || !LE.upscale) throw new Error('The upscaler is not available here.');
      return LE.upscale.run(m.canvas, { factor: 2, method: 'auto' });
    }).then(function (r) {
      return toBlob(r.canvas, 'image/jpeg', 0.95).then(function (b) {
        var f = new File([b], 'photo-2x.jpg', { type: 'image/jpeg' });
        f._leResized = true;
        var meta0 = c.mem[src0] && c.mem[src0].meta;
        if (meta0 && meta0.source) f.source = meta0.source;
        return c.ingest(f);
      }).then(function (meta) {
        var cur = c.L(id);
        if (!cur || cur.src !== src0) return null;
        c.patch(id, { src: meta.id });
        toast('Enhanced to ' + r.canvas.width + ' × ' + r.canvas.height + ' px', { action: { label: 'Undo', fn: function () { c.scene.undo(); } } });
        return meta;
      });
    }).catch(function (e) { toast((e && e.message) || 'The enhancement did not work. The photo is unchanged.'); return null; });
  }
  /* ---------- Full size for a free photo already on the page ----------
     A photo from the JustEdit collection usually comes in at the standard size (1400 px). Edit photo offers its full size,
     and fetches it by itself before an edit that needs the pixels (Remove background, Upscale). The asset keeps its source,
     so the credit and licence stay with the photo. fullInfo → Promise<{ fw, fh, bytes } | null>; upgrade → Promise<boolean>
     (one undo step: the layer's picture changes, its crop, edits and size stay). */
  function fullItem(c, layerId) {
    var l = c && c.L ? c.L(layerId) : null;
    if (!l || l.type !== 'image' || !l.src || l.cutout) return Promise.resolve(null);
    var m = c.mem && c.mem[l.src], meta = (m && m.meta) || (c.S.project && c.S.project.assets && c.S.project.assets[l.src]) || null;
    var stem = meta && String(meta.name || '').replace(/\.[^.]+$/, '');
    if (!meta || !meta.source || meta.source.provider !== 'justedit' || !/^[a-z0-9][a-z0-9-]{2,80}$/.test(stem) || /-(full|edited)$/.test(stem)) return Promise.resolve(null);
    return library().then(function (list) {
      var it = list.filter(function (x) { return x.id === stem; })[0];
      var have = m && m.canvas ? Math.max(m.canvas.width, m.canvas.height) : 0;
      return it && hasFull(it) && Math.max(it.fw || 0, it.fh || 0) > have + 8 ? it : null;
    }, function () { return null; });
  }
  var upgrading = {};
  function upgrade(c, layerId, o) {
    o = o || {};
    if (upgrading[layerId]) return upgrading[layerId];
    var p = fullItem(c, layerId).then(function (it) {
      if (!it) return false;
      if (!online() && !it.local) return false;
      var src0 = c.L(layerId).src;
      var t0 = setTimeout(function () { toast('Getting the full-size photo…'); }, o.quiet ? 900 : 0);
      return fullFile(it, 'full').then(function (f) { return c.ingest(f); }).then(function (meta) {
        clearTimeout(t0);
        var cur = c.L(layerId);
        if (!meta || !cur || cur.src !== src0) return false;
        c.patch(layerId, { src: meta.id });
        if (layerId === c.S.baseId && c.studio) c.studio().baseRegion = { x: 0, y: 0, w: 1, h: 1 };
        if (c.markDirty) c.markDirty();
        if (!o.quiet) toast('Full size: ' + it.fw + ' × ' + it.fh + ' px');
        return true;
      }, function () { clearTimeout(t0); if (!o.quiet) toast('The full-size photo did not load. The photo is unchanged.'); return false; });
    });
    upgrading[layerId] = p;
    p.then(function () { delete upgrading[layerId]; }, function () { delete upgrading[layerId]; });
    return p;
  }
  function fullInfo(c, layerId) { return fullItem(c, layerId).then(function (it) { return it ? { fw: it.fw, fh: it.fh, bytes: it.fbytes || 0 } : null; }); }

  /* An SVG from an online library (Iconify, Openverse SVG files, Pixabay full-access vectors): fetched, sanitised
     (LE.stock.importHit { as: 'svg' }) and added as an editable SVG layer that keeps its credit (layer.source: the credit
     bar, Credits and saved projects show it). One-colour icons can be recoloured. */
  function addSvgHit(c, it) {
    return api().importHit(it.hit, { as: 'svg' }).then(function (res) {
      if (!res || !res.svg) throw new Error('Could not add that vector.');
      var at = c.center();
      var a = res.width > 0 && res.height > 0 ? res.width / res.height : c.svgAspect(res.svg);
      var size = at.k * (res.mono ? 240 : 420);
      var w = a >= 1 ? size : size * a, hh = a >= 1 ? size / a : size;
      var layer = { type: 'svg', assetId: '', svg: res.svg, name: String(res.name || 'Vector').slice(0, 40), x: at.x - w / 2, y: at.y - hh / 2, w: w, h: hh };
      if (res.mono) layer.color = '#17131F';
      if (res.source) layer.source = res.source;
      if (c.scene.setTool) c.scene.setTool('select');
      var id = c.batch ? c.batch(function () { return c.scene.add(layer); }) : c.scene.add(layer);
      if (id && c.scene.select) c.scene.select([id]);
      if (c.markDirty) c.markDirty();
      if (c.toast) c.toast('Added as an editable SVG');
      return id;
    });
  }

  /* After adding a photo: one tap to the full editor (Remove background, Adjust, Filters, Effects… in Edit photo). */
  function editNow(c, id) { if (c && id && typeof c.editPhoto === 'function') c.editPhoto(id); }
  function addedToast(c, id) {
    if (c && c.toast) c.toast('Added to the design', { action: { label: 'Edit photo', fn: function () { if (c.L(id)) editNow(c, id); } } });
  }

  function closeAll() {
    if (lb) lb.close(true);
    if (ov) ov.close();
  }

  /* ---------- Lightbox: large preview, details, edit before insert ---------- */
  var lb = null;
  function lightbox(it, v, fromNode, from) {
    if (lb) lb.close(true);
    var c = (v && v.opts && v.opts.c) || C();
    var mode = (v && v.mode) || 'add';
    /* (the Photos panel passes the photos it shows, so Previous and Next walk those) */
    var list = (from && from.length ? from : st.items).slice();
    if (!list.some(function (x) { return x.key === it.key; })) list.unshift(it);
    var idx = Math.max(0, list.map(function (x) { return x.key; }).indexOf(it.key));
    var node = el('<div class="sx-modal lsg-lb" role="dialog" aria-modal="true" aria-label="Photo preview">' +
      '<div class="lsg-lb-stage"><div class="lsg-lb-frame"><img class="lsg-lb-blur" alt=""><canvas class="lsg-lb-canvas" aria-hidden="true"></canvas><div class="lsg-crop" hidden><span class="lsg-crop-grid"></span></div></div>' +
        '<button type="button" class="lsg-nav-btn is-prev" aria-label="Previous photo">' + svg('left') + '</button><button type="button" class="lsg-nav-btn is-next" aria-label="Next photo">' + svg('right') + '</button>' +
        '<span class="lsg-lb-spin" aria-hidden="true"></span><span class="lsg-lb-pos"></span></div>' +
      '<aside class="lsg-lb-side"><header class="lsg-lb-head"><div class="sx-seg lsg-lb-tabs" role="tablist" aria-label="Preview panels"><button type="button" role="tab" data-tab="info" aria-selected="true">Details</button><button type="button" role="tab" data-tab="edit" aria-selected="false" data-le-help="stock-edit" data-le-help-at="none">Quick edit</button></div>' +
        '<button type="button" class="sx-iconbtn lsg-lb-fav"></button><button type="button" class="sx-iconbtn lsg-lb-close has-label" aria-label="Close the preview" title="Close the preview">' + ic('x') + '<span>Close</span></button></header>' +
        '<div class="lsg-lb-scroll"></div><footer class="lsg-lb-acts"></footer></aside></div>');
    document.body.appendChild(node);
    var stage = node.querySelector('.lsg-lb-stage'), frame = node.querySelector('.lsg-lb-frame'), canvas = node.querySelector('.lsg-lb-canvas');
    var blur = node.querySelector('.lsg-lb-blur'), cropEl = node.querySelector('.lsg-crop'), scroll = node.querySelector('.lsg-lb-scroll'), acts = node.querySelector('.lsg-lb-acts');
    var tab = 'info', ed = fresh(), base = null, small = null, token = 0, cur = it, lookThumbs = {};
    function close(quick) {
      if (!lb || lb.node !== node) return;
      lb = null;
      popLayer(layer);
      node.classList.remove('is-on');
      setTimeout(function () { node.remove(); }, quick || reduced() ? 0 : 180);
      if (fromNode && fromNode.isConnected && !quick) { var b = fromNode.querySelector('.lsg-open'); if (b) b.focus({ preventScroll: true }); }
    }
    var layer = { node: node, close: function () { close(); }, keys: function (e) {
      var tag = (document.activeElement || {}).tagName || '';
      var typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (typing) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    } };
    pushLayer(layer);
    /* Focus moves into the preview at once: an Esc pressed before the primary button takes focus closes the preview, and
       never reaches (and clears) the search box it was opened from. */
    node.tabIndex = -1;
    try { node.focus({ preventScroll: true }); } catch (e) {}
    if (document.activeElement && document.activeElement !== node && !node.contains(document.activeElement) && document.activeElement.blur) document.activeElement.blur();
    lb = { node: node, close: close };
    requestAnimationFrame(function () { node.classList.add('is-on'); });
    node.querySelector('.lsg-lb-close').onclick = function () { close(); };
    node.querySelector('.is-prev').onclick = function () { go(-1); };
    node.querySelector('.is-next').onclick = function () { go(1); };
    node.querySelectorAll('.lsg-lb-tabs button').forEach(function (b) {
      b.onclick = function () { tab = b.getAttribute('data-tab'); node.querySelectorAll('.lsg-lb-tabs button').forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); }); side(); };
    });
    var favBtn = node.querySelector('.lsg-lb-fav');
    function favPaint() { favBtn.hidden = cur.provider === 'folder'; var on = isFav(cur); favBtn.innerHTML = on ? svg('heartFill') : ic('heart'); favBtn.setAttribute('aria-pressed', String(on)); favBtn.setAttribute('aria-label', on ? 'Remove from favourites' : 'Add to favourites'); favBtn.title = favBtn.getAttribute('aria-label'); }
    favBtn.onclick = function () { var on = toggleFav(cur); favPaint(); toast(on ? 'Added to favourites' : 'Removed from favourites'); var t = document.querySelector('.lsg-tile[data-key="' + cssEsc(cur.key) + '"] .lsg-fav'); if (t) { t.innerHTML = on ? svg('heartFill') : ic('heart'); t.setAttribute('aria-pressed', String(on)); } };
    function go(d) {
      if (list.length < 2) return;
      idx = (idx + d + list.length) % list.length;
      show(list[idx]);
    }
    /* Swipe between photos (not while moving a crop). */
    var sx = null;
    stage.addEventListener('pointerdown', function (e) { if (e.target.closest('.lsg-crop') || e.target.closest('button')) return; sx = { x: e.clientX, y: e.clientY, t: Date.now() }; });
    stage.addEventListener('pointerup', function (e) {
      if (!sx) return;
      var dx = e.clientX - sx.x, dy = e.clientY - sx.y;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4 && Date.now() - sx.t < 800) go(dx < 0 ? 1 : -1);
      sx = null;
    });
    stage.addEventListener('pointercancel', function () { sx = null; });
    /* Moving the crop box. */
    cropEl.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      var r = frame.getBoundingClientRect();
      var start = { x: e.clientX, y: e.clientY, cx: ed.cx, cy: ed.cy };
      cropEl.setPointerCapture(e.pointerId);
      function mv(ev) {
        var box = curBox();
        ed.cx = clamp(start.cx + (ev.clientX - start.x) / r.width, box.w / 2, 1 - box.w / 2);
        ed.cy = clamp(start.cy + (ev.clientY - start.y) / r.height, box.h / 2, 1 - box.h / 2);
        paintCrop();
      }
      function up() { cropEl.removeEventListener('pointermove', mv); cropEl.removeEventListener('pointerup', up); cropEl.removeEventListener('pointercancel', up); }
      cropEl.addEventListener('pointermove', mv);
      cropEl.addEventListener('pointerup', up);
      cropEl.addEventListener('pointercancel', up);
    });
    cropEl.tabIndex = 0;
    cropEl.setAttribute('role', 'slider');
    cropEl.setAttribute('aria-label', 'Crop position: arrow keys move it');
    cropEl.addEventListener('keydown', function (e) {
      var d = e.shiftKey ? 0.05 : 0.01, box = curBox();
      if (e.key === 'ArrowLeft') ed.cx -= d; else if (e.key === 'ArrowRight') ed.cx += d; else if (e.key === 'ArrowUp') ed.cy -= d; else if (e.key === 'ArrowDown') ed.cy += d; else return;
      e.preventDefault(); e.stopPropagation();
      ed.cx = clamp(ed.cx, box.w / 2, 1 - box.w / 2); ed.cy = clamp(ed.cy, box.h / 2, 1 - box.h / 2);
      paintCrop();
    });
    function curBox() { return cropBox(ed, canvas.width || 1, canvas.height || 1); }
    function paintCrop() {
      if (ed.aspect === 'orig' || !canvas.width) { cropEl.hidden = true; frame.classList.remove('is-cropping'); return; }
      var b = curBox();
      cropEl.hidden = false;
      frame.classList.add('is-cropping');
      cropEl.style.left = (b.x * 100) + '%'; cropEl.style.top = (b.y * 100) + '%';
      cropEl.style.width = (b.w * 100) + '%'; cropEl.style.height = (b.h * 100) + '%';
    }
    /* The frame is sized in pixels to fit the stage, so the crop box can use percentages of it. */
    var ar0 = 1;
    function fit(ar) {
      if (ar) ar0 = ar;
      var cs = getComputedStyle(stage);
      var W = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      var H = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      if (W <= 0 || H <= 0) return;
      var w = Math.min(W, H * ar0), h = w / ar0;
      frame.style.width = Math.round(w) + 'px';
      frame.style.height = Math.round(h) + 'px';
    }
    var onResize = function () { if (node.isConnected) fit(); else window.removeEventListener('resize', onResize); };
    window.addEventListener('resize', onResize);
    var paintSoon = debounce(function () { paint(); }, 40);
    function paint() {
      if (!base) return;
      var my = ++token;
      var steps = geomSteps(ed, base.width, base.height, false).concat(lookSteps(ed));
      (steps.length ? LE.applySteps(base, steps) : Promise.resolve({ canvas: base })).then(function (r) {
        if (my !== token || !node.isConnected) return;
        canvas.width = r.canvas.width; canvas.height = r.canvas.height;
        canvas.getContext('2d').drawImage(r.canvas, 0, 0);
        fit(r.canvas.width / r.canvas.height);
        node.classList.add('is-ready');
        paintCrop();
      }).catch(function () {});
    }
    function show(item) {
      cur = item;
      ed = fresh();
      base = null; small = null; lookThumbs = {};
      token++;
      node.classList.remove('is-ready', 'is-failed');
      cropEl.hidden = true;
      frame.classList.remove('is-cropping');
      fit((item.w || 1) / (item.h || 1));
      canvas.width = 0; canvas.height = 0;
      if (item.provider === 'folder') { blur.removeAttribute('src'); if (FO()) FO().observe(blur, item, function () {}); }
      else blur.src = item.local ? urlOf(item.thumb) : (item.tiny || item.thumb);
      node.querySelector('.lsg-lb-pos').textContent = list.length > 1 ? (idx + 1) + ' of ' + list.length + (hasMore() ? '+' : '') : '';
      node.querySelectorAll('.lsg-nav-btn').forEach(function (b) { b.hidden = list.length < 2; });
      favPaint();
      side();
      var my = token, hadPx = item.pw;
      previewBlob(item).then(function (blob) { return decodeBlob(blob, c && c.isPhone && c.isPhone() ? 1000 : 1400); }).then(function (cv) {
        if (my !== token || !node.isConnected) return;
        /* Your photo's pixel size is read as it opens: the details say it. */
        if (item.provider === 'folder' && !hadPx && tab === 'info' && FO() && (FO().item(item.key) || {}).pw) side();
        base = cv;
        var s = Math.min(1, 132 / Math.max(cv.width, cv.height));
        small = document.createElement('canvas');
        small.width = Math.max(1, Math.round(cv.width * s)); small.height = Math.max(1, Math.round(cv.height * s));
        small.getContext('2d').drawImage(cv, 0, 0, small.width, small.height);
        paint();
        if (tab === 'edit') side();
      }).catch(function () {
        if (my !== token) return;
        node.classList.add('is-failed');
        if (tab === 'edit') side();
      });
    }
    function row(label, value) { return value ? '<div class="lsg-dl"><dt>' + esc(label) + '</dt><dd>' + value + '</dd></div>' : ''; }
    function link(text, href) { return safeHttps(href) ? '<a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + esc(text) + '</a>' : esc(text); }
    /* Attribution in the form each provider asks for. */
    function credit(item) {
      var who = item.author || '';
      if (item.provider === 'folder') return 'Your photo, from the folder ' + esc('“' + item.folderName + '”') + '. It stays on this device.';
      if (fromNappy(item)) return 'Photo by ' + esc(who) + ' on ' + link('Nappy', item.pageUrl);
      if (item.local) return item.provider === 'pool' ? esc(item.attribution || ('Photo by ' + who)) : (isCampaign(item) ? 'Made for JustEdit with an AI image model. Free to use in your designs, no credit needed.' : 'JustEdit collection. No credit needed.');
      var p = provider(item.provider), pn = p ? p.name : item.provider;
      var home = p && safeHttps(p.creditUrl) ? p.creditUrl : '';
      if (item.provider === 'openverse') return esc(item.attribution || ('Photo by ' + who)) + (item.pageUrl ? ' ' + link('Source', item.pageUrl) : '');
      if (item.provider === 'pixabay') return 'Image by ' + link(who || 'a contributor', item.pageUrl) + ' from ' + link('Pixabay', home);
      return 'Photo by ' + link(who || 'a photographer', item.authorUrl || item.pageUrl) + ' on ' + link(pn, home);
    }
    function side() {
      scroll.innerHTML = '';
      if (tab === 'info') info(); else edit();
      actions();
    }
    function info() {
      var item = cur;
      var p = provider(item.provider);
      var box = el('<div class="lsg-info"></div>');
      box.appendChild(el('<p class="lsg-info-alt">' + (item.local && st.q && st.hl ? Search.mark(item.alt || CAT_NAME[item.cat] || 'Photo', st.hl) : esc(item.alt || (item.local ? CAT_NAME[item.cat] || 'Photo' : 'Photo'))) + '</p>'));
      box.appendChild(el('<p class="lsg-attr" data-le-help="stock-attribution">' + credit(item) + '</p>'));
      var nappy = fromNappy(item);
      var dl = '<dl class="lsg-dls">' +
        row('Source', nappy ? link('Nappy', item.pageUrl) : item.provider === 'folder' ? esc(item.folderName + ' / ' + item.path) : item.local ? esc(providerName(item.provider)) + (item.cat ? ' · ' + esc(CAT_NAME[item.cat] || item.cat) : '') : link(p ? p.name : item.provider, item.pageUrl || (p && p.creditUrl))) +
        row('Licence', nappy ? link(licText(item), item.source.licenseUrl) : esc(licText(item)) + (p && safeHttps(p.termsUrl) ? ' · ' + link('terms', p.termsUrl) : '')) +
        row('Size', item.provider === 'folder' ? esc([fmtSize(item.pw, item.ph), fmtMB(item.bytes)].filter(Boolean).join(', ')) : esc(fmtSize(item.w, item.h)) + (hasFull(item) && item.fw ? ' <small>· full size ' + esc(fmtSize(item.fw, item.fh)) + (item.fbytes ? ', ' + esc(fmtMB(item.fbytes)) : '') + '</small>' : '') + (!item.local ? ' <small>(imported at up to ' + esc(String(maxEdge())) + ' px)</small>' : '')) +
        row('Shape', item.provider === 'folder' && item.w === item.h ? '' : esc(orientOf(item).replace(/^./, function (ch) { return ch.toUpperCase(); }))) +
        '</dl>';
      box.appendChild(el(dl));
      if (item.tags && item.tags.length) {
        var tags = el('<div class="lsg-tags" aria-label="Related searches"></div>');
        item.tags.slice(0, 8).forEach(function (t) {
          var b = el('<button type="button" class="lsg-chip">' + esc(t) + '</button>');
          b.onclick = function () { close(); setState({ q: t, view: 'browse', cat: '' }); views.forEach(function (x) { if (x.field) x.field.value = t; }); };
          tags.appendChild(b);
        });
        box.appendChild(tags);
      }
      if (!item.local && item.pageUrl) box.appendChild(el('<p><a class="lsg-extlink" href="' + esc(item.pageUrl) + '" target="_blank" rel="noopener noreferrer">View on ' + esc(providerName(item.provider)) + svg('ext') + '</a></p>'));
      if (!item.local && item.provider !== 'pixabay' && item.provider !== 'folder') box.appendChild(el('<p class="lsg-fine">Keep the credit line with the photo when you share your design. Design → Credits lists every credit in a design.</p>'));
      scroll.appendChild(box);
    }
    function edit() {
      var box = el('<div class="lsg-edit"></div>');
      if (node.classList.contains('is-failed')) { box.appendChild(el('<p class="lsg-fine">The preview did not load, so editing is off for this photo. You can still add it.</p>')); scroll.appendChild(box); return; }
      /* This tab is the quick part. Every photo tool is one tap away once the photo is in: say so, with the way there. */
      if (mode === 'add') {
        var full = el('<div class="lsg-fulledit"><p><b>Want more?</b> Remove the background, adjust light and colour, add effects, retouch or upscale in Edit photo.</p></div>');
        var go = el('<button type="button" class="btn btn-ghost btn-sm" data-act="edit-hint">' + ic('adjust') + '<span>' + (c && c.S && c.S.project ? 'Add and edit' : 'Open and edit') + '</span></button>');
        go.onclick = function () { var b = acts.querySelector('[data-act="edit"]'); if (b) b.click(); };
        full.appendChild(go);
        box.appendChild(full);
      }
      /* Crop */
      var s1 = el('<section class="lsg-ed-sec"><h3>Crop</h3><div class="lsg-aspects" role="group" aria-label="Aspect" data-le-help="stock-edit-aspect"></div></section>');
      ASPECTS.forEach(function (a) {
        var b = el('<button type="button" class="lsg-chip" aria-pressed="' + (ed.aspect === a[0]) + '">' + (a[2] ? '<i class="lsg-ar" style="aspect-ratio:' + a[2] + '"></i>' : '') + esc(a[1]) + '</button>');
        b.onclick = function () { ed.aspect = a[0]; ed.zoom = 1; ed.cx = 0.5; ed.cy = 0.5; side(); paintCrop(); };
        s1.querySelector('.lsg-aspects').appendChild(b);
      });
      if (ed.aspect !== 'orig' && c && c.ui && c.ui.slider) {
        s1.appendChild(c.ui.slider({ label: 'Zoom', min: 100, max: 300, value: Math.round(ed.zoom * 100), reset: 100, fmt: function (v) { return v + '%'; }, onInput: function (v) { ed.zoom = v / 100; var b = curBox(); ed.cx = clamp(ed.cx, b.w / 2, 1 - b.w / 2); ed.cy = clamp(ed.cy, b.h / 2, 1 - b.h / 2); paintCrop(); } }));
        s1.appendChild(el('<p class="lsg-fine">Drag the frame on the photo to choose what stays.</p>'));
      }
      box.appendChild(s1);
      /* Rotate and flip */
      var s2 = el('<section class="lsg-ed-sec"><h3>Rotate and flip</h3><div class="lsg-ed-row"></div></section>');
      [['rotL', 'Rotate left', function () { ed.rot = (ed.rot + 270) % 360; }, 'stock-edit-rotate'], ['rotR', 'Rotate right', function () { ed.rot = (ed.rot + 90) % 360; }, 'stock-edit-rotate'],
        ['flip', 'Flip horizontally', function () { ed.fx = !ed.fx; }, 'stock-edit-flip'], ['flipV', 'Flip vertically', function () { ed.fy = !ed.fy; }, 'stock-edit-flip']].forEach(function (q) {
        var on = q[0] === 'flip' ? ed.fx : q[0] === 'flipV' ? ed.fy : false;
        var b = el('<button type="button" class="lsg-tool" aria-label="' + q[1] + '" title="' + q[1] + '"' + (q[0].indexOf('flip') === 0 ? ' aria-pressed="' + on + '"' : '') + ' data-le-help="' + q[3] + '" data-le-help-at="none">' + (SVG[q[0]] ? svg(q[0]) : ic(q[0])) + '</button>');
        b.onclick = function () { q[2](); ed.cx = 0.5; ed.cy = 0.5; paint(); if (q[0].indexOf('flip') === 0) b.setAttribute('aria-pressed', String(q[0] === 'flip' ? ed.fx : ed.fy)); };
        s2.querySelector('.lsg-ed-row').appendChild(b);
      });
      box.appendChild(s2);
      /* Looks: the studio's own filter presets, with live thumbnails of this photo. */
      var names = LE.presets && LE.presets.filters ? Object.keys(LE.presets.filters) : [];
      if (names.length) {
        var s3 = el('<section class="lsg-ed-sec"><h3>Looks</h3><div class="lsg-looks" role="group" aria-label="Looks" data-le-help="stock-edit-looks"></div></section>');
        var looks = s3.querySelector('.lsg-looks');
        [''].concat(names).forEach(function (n) {
          var b = el('<button type="button" class="lsg-look" aria-pressed="' + (ed.look === n) + '"><span class="lsg-look-art"></span><small>' + esc(n ? (LOOK_NAMES[n] || n) : 'Original') + '</small></button>');
          b.onclick = function () { ed.look = n; looks.querySelectorAll('.lsg-look').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); paintSoon(); inten.hidden = !n; };
          var art = b.querySelector('.lsg-look-art');
          if (lookThumbs[n]) art.style.backgroundImage = 'url(' + lookThumbs[n] + ')';
          else if (small) {
            (n ? LE.applySteps(small, [{ operation: 'filter', parameters: { name: n, intensity: 100 } }]) : Promise.resolve({ canvas: small })).then(function (r) {
              lookThumbs[n] = r.canvas.toDataURL('image/jpeg', 0.8);
              art.style.backgroundImage = 'url(' + lookThumbs[n] + ')';
            }).catch(function () {});
          }
          looks.appendChild(b);
        });
        var inten = c && c.ui && c.ui.slider ? c.ui.slider({ label: 'Strength', min: 0, max: 100, value: ed.inten, reset: 100, fmt: function (v) { return v + '%'; }, onInput: function (v) { ed.inten = v; paintSoon(); } }) : el('<span hidden></span>');
        inten.hidden = !ed.look;
        s3.appendChild(inten);
        box.appendChild(s3);
      }
      /* Light (long list: folded) */
      if (c && c.ui && c.ui.slider) {
        var fold = el('<details class="le-fold lsg-ed-sec" data-le-fold="stock-edit-light"><summary>Light and colour</summary><div class="lsg-fold-body" data-le-help="stock-edit-light"></div></details>');
        if (Object.keys(ed.adj).some(function (k) { return ed.adj[k]; })) fold.open = true;
        LIGHT.forEach(function (d) {
          fold.querySelector('.lsg-fold-body').appendChild(c.ui.slider({ label: d[1], min: d[2], max: d[3], value: ed.adj[d[0]] || 0, onInput: function (val) { ed.adj[d[0]] = val; paintSoon(); } }));
        });
        box.appendChild(fold);
      }
      var reset = el('<button type="button" class="btn btn-ghost btn-sm lsg-ed-reset" data-le-help="stock-edit-reset">' + ic('reset') + '<span>Reset edits</span></button>');
      reset.onclick = function () { ed = fresh(); paint(); side(); };
      box.appendChild(reset);
      box.appendChild(el('<p class="lsg-fine">' + (mode === 'add' && c && c.S && c.S.project ? 'The crop, flips and look stay editable on the page: Crop, Reset and Edit photo can change them later.' : 'Crop, rotate and flip are applied as the photo comes in.') + '</p>'));
      scroll.appendChild(box);
    }
    function actions() {
      acts.innerHTML = '';
      if (hasFull(cur)) {
        if (!ed.size) ed.size = autoSize(c, cur);
        var big = Math.max(cur.w || 0, cur.h || 0);
        var sz = el('<div class="lsg-size" role="radiogroup" aria-label="Photo size" data-le-help="stock-size" data-le-help-at="none"></div>');
        [['std', 'Standard', big + ' px · fast'], ['full', 'Full size', (cur.fw ? cur.fw + '×' + cur.fh : 'original') + (cur.fbytes ? ' · ' + fmtMB(cur.fbytes) : '')]].forEach(function (o) {
          var b = el('<button type="button" role="radio" class="lsg-size-opt" data-size="' + o[0] + '" aria-checked="' + (ed.size === o[0]) + '"><b>' + o[1] + '</b><small>' + esc(o[2]) + '</small></button>');
          b.onclick = function () { ed.size = o[0]; lsSet(LS_SIZE, o[0]); actions(); var f = acts.querySelector('[data-size="' + o[0] + '"]'); if (f) f.focus(); };
          sz.appendChild(b);
        });
        acts.appendChild(sz);
        acts.appendChild(el('<p class="lsg-fine lsg-size-hint">' + (ed.size === 'full' ? 'Full size: best for print, big edits and strong filters.' : 'Standard is quick and plenty for screens. Full size is best for print, big edits and strong filters.') + '</p>'));
        if (ed.size === 'full' && canEnhance() && mode === 'add') {
          var en = el('<label class="lsg-enhance" data-le-help="stock-enhance" data-le-help-at="none"><input type="checkbox"' + (ed.enhance ? ' checked' : '') + '><span>Enhance 2× with AI after inserting</span></label>');
          en.querySelector('input').onchange = function (e) { ed.enhance = e.target.checked; };
          acts.appendChild(en);
        }
      }
      var sel = selectedImage(c);
      var hasProject = !!(c && c.S && c.S.project);
      function btn(label, icon, cls, kind, help) {
        var b = el('<button type="button" class="btn ' + cls + '" data-act="' + kind + '" data-le-help="' + help + '">' + icon + '<span>' + esc(label) + '</span></button>');
        b.onclick = function () {
          if (b.disabled) return;
          acts.querySelectorAll('button').forEach(function (x) { x.disabled = true; });
          node.classList.add('is-busy');
          act(kind, cur, ed, v).then(function (out) {
            node.classList.remove('is-busy');
            acts.querySelectorAll('button').forEach(function (x) { x.disabled = false; });
            if (out && kind !== 'download' && lb && lb.node === node) close(true);
            if (out && kind !== 'download' && kind !== 'pick' && ov && mode === 'add') ov.close();
          });
        };
        return b;
      }
      if (mode === 'replace') acts.appendChild(btn('Use this photo', ic('replace'), 'btn-gold lsg-primary', 'replace', 'stock-lb-replace'));
      else if (mode === 'pick') acts.appendChild(btn((v && v.opts && v.opts.pickLabel) || 'Add to the collage', ic('plus'), 'btn-gold lsg-primary', 'pick', 'stock-lb-add'));
      else {
        /* Add, or add and go straight to Edit photo (Remove background, Adjust, Filters, Effects, Retouch, Upscale…). */
        var addRow = el('<div class="lsg-addrow"></div>');
        addRow.appendChild(btn(hasProject ? 'Add to page' : 'Open as a new design', ic('plus'), 'btn-gold lsg-primary', 'add', 'stock-lb-add'));
        addRow.appendChild(btn(hasProject ? 'Add and edit' : 'Open and edit', ic('adjust'), 'btn-ghost lsg-addedit', 'edit', 'stock-lb-edit'));
        acts.appendChild(addRow);
      }
      var row2 = el('<div class="lsg-acts2"></div>');
      if (mode === 'add' && hasProject) {
        var ph = c && c.isPhone && c.isPhone();
        var rep = btn(ph ? 'Replace' : 'Replace selected', ic('replace'), 'btn-ghost btn-sm', 'replace-selected', 'stock-lb-replace');
        if (!sel) { rep.disabled = true; rep.title = 'Select a photo on the page first'; rep.setAttribute('aria-disabled', 'true'); }
        row2.appendChild(rep);
        row2.appendChild(btn(ph ? 'Background' : 'Set as background', ic('background'), 'btn-ghost btn-sm', 'background', 'stock-lb-background'));
      }
      if (fromNappy(cur) && safeHttps(cur.pageUrl)) {
        row2.appendChild(el('<a class="btn btn-ghost btn-sm" target="_blank" rel="noopener noreferrer" href="' +
          esc(cur.pageUrl) + '">View original on Nappy</a>'));
      } else {
        row2.appendChild(btn(hasFull(cur) ? (ed.size === 'full' ? 'Download full size' : 'Download standard') : 'Download', ic('download'), 'btn-ghost btn-sm', 'download', 'stock-lb-download'));
      }
      acts.appendChild(row2);
      if (mode === 'add' && hasProject && !sel) acts.appendChild(el('<p class="lsg-fine">To replace a photo, select it on the page, then open the gallery again.</p>'));
    }
    show(it);
    setTimeout(function () { var p = node.querySelector('.lsg-primary'); if (p) p.focus({ preventScroll: true }); }, 40);
    return lb;
  }
  function maxEdge() { try { if (LE.perf && LE.perf.level) { var l = LE.perf.level(); return l === 'high' ? 2400 : l === 'low' ? 1000 : 1600; } } catch (e) {} return 1600; }
  function cssEsc(s) { return window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&'); }

  /* ---------- One search for the Photos panel and Elements › Photos (le-studio-photos.js) ----------
     find(q, { cat, limit }) answers from the JustEdit collection at once, offline. findOnline(q, { perPage }) asks the
     libraries the person connected (Openverse unless it was switched off, a keyed library once its key is saved), and only
     for a typed search: the same rule as the gallery, so nothing leaves the device before someone types. Hits are kept by
     key, so a drag or a menu can find the photo again. */
  var known = {}, knownN = 0;
  function keep(list) {
    if (knownN > 2000) { known = {}; knownN = 0; }
    list.forEach(function (it) { if (it && it.key && !known[it.key]) { known[it.key] = it; knownN++; } });
    return list;
  }
  function find(q, o) {
    o = o || {};
    q = String(q || '').trim();
    var lim = o.limit == null ? 12 : o.limit;
    return library().then(function () {
      var r = q ? Search.query(q) : null;
      var base = r ? r.items : Search.browse(o.cat || '');
      if (o.cat) base = base.filter(function (it) { return it.cat === o.cat; });
      return { q: q, cat: o.cat || '', items: keep(base.slice(0, lim)), total: base.length, fix: r ? r.suggest : '', partial: !!(r && r.partial) };
    });
  }
  /* (offline too: answers kept on this device still show) */
  function onlineFor(kind) { return api() && consent() === 'allow' ? providers(kind).filter(function (p) { return connected(p) && p.status !== 'rate-limited' && (!kind || (p.supports && p.supports.vector)); }) : []; }
  var lastFindQ = '';
  /* Every caller goes through LE.stock.search, which asks the same search only once (in flight or answered): the panel's
     search here, See all and the large gallery (same page size, PER_ONLINE) and Elements vectors share one request. */
  function findOnline(q, o) {
    o = o || {};
    q = String(q || '').trim();
    var kind = o.kind === 'vector' ? 'vector' : '';
    var a = api();
    /* A new search starts clean: an error a library had on the last one is forgotten. */
    if (q && q.toLowerCase() !== lastFindQ) { lastFindQ = q.toLowerCase(); if (a && a.clearErrors) a.clearErrors(); }
    var list = q ? onlineFor(kind) : [];
    /* o.only: ask just these libraries (Try again for one; the others' answers stay where they are) */
    if (o.only) list = list.filter(function (p) { return o.only.indexOf(p.id) >= 0; });
    var errors = {};
    /* Connected libraries left out only because they are resting: { id: seconds until they are back }. */
    var rest = {};
    if (q && a && consent() === 'allow') providers(kind).forEach(function (p) { if (connected(p) && p.status === 'rate-limited' && (!kind || (p.supports && p.supports.vector))) rest[p.id] = a.cooldown ? a.cooldown(p.id) : 60; });
    /* Keyed libraries whose saved key was refused (the key is gone): [id]. */
    var refusedIds = q && a && a.error ? providers(kind).filter(function (p) { var e = a.error(p.id); return p.needsKey && !p.hasKey && e && e.status === 401 && (!kind || (p.supports && p.supports.vector)); }).map(function (p) { return p.id; }) : [];
    if (!list.length) return Promise.resolve({ items: [], providers: [], errors: errors, slow: [], resting: rest, refused: refusedIds });
    var per = o.perPage || (kind ? 12 : PER_ONLINE);
    /* Each library answers on its own: o.onEach(items, id) runs as soon as one replies (even after the cap below) and
       o.onFail(err, id) when one cannot, so a slow library (Openverse can take 20 s on a new word) never holds back a fast
       one. The returned promise settles by o.wait (default 12 s) at the latest; a library still busy then is listed in .slow
       and its request keeps going. */
    var slow = [];
    var wait = o.wait == null ? 12000 : o.wait;
    return Promise.all(list.map(function (p) {
      var got = a.search(q, { provider: p.id, page: 1, perPage: per, kind: kind || undefined }).then(function (res) {
        if (LE.support && LE.support.reportSuccess) LE.support.reportSuccess('studio.stock');
        var items = keep(((res && res.hits) || []).map(fromHit).filter(Boolean));
        if (typeof o.onEach === 'function') { try { o.onEach(items, p.id, res); } catch (e) {} }
        return items;
      }, function (err) {
        errors[p.id] = err || new Error('Could not search.');
        if (typeof o.onFail === 'function') { try { o.onFail(errors[p.id], p.id); } catch (e) {} }
        return [];
      });
      if (!(wait > 0)) return got;
      return Promise.race([got, new Promise(function (res) { setTimeout(function () { res(null); }, wait); })]).then(function (v) {
        if (v === null) { slow.push(p.id); return []; }
        return v;
      });
    })).then(function (lists) {
      var out = [], seen = {};
      /* Round-robin, so no single library floods the top. */
      for (var i = 0, more1 = true; more1; i++) {
        more1 = false;
        lists.forEach(function (l) { var x = l[i]; if (x) { more1 = true; if (!seen[x.key]) { seen[x.key] = 1; out.push(x); } } });
      }
      return { items: keep(out), providers: list.map(function (p) { return p.id; }), errors: errors, slow: slow, resting: rest, refused: refusedIds };
    });
  }
  /* Has every library this search would ask already answered its first page? (Then nothing waits for the typing pause.) */
  function cachedOnline(q) {
    var a = api(), list = String(q || '').trim() ? onlineFor('') : [];
    return !!a && !!a.peek && list.length > 0 && list.every(function (p) { return !!a.peek(q, { provider: p.id, page: 1, perPage: PER_ONLINE }); });
  }
  /* Warm the cache for the pages See all and the large gallery show next (pages 2..upto of each library that has more),
     without drawing anything. Only libraries whose page 1 is already answered, and never one that is resting.
     Hard hourly quotas are spent only on what the person asks for: an idle warm-up (o.idle) asks only the libraries with
     room to spare (Pixabay: 100 a minute; Openverse); Pexels (200 an hour) waits for a hover on See all; Unsplash (50 an
     hour for a demo app) is never asked ahead. Any library whose own count says it is running low is skipped. */
  /* Owner, 20 Nov 2026: no request the person did not ask for. The Photos panel no longer warms pages (neither when idle nor
     on a hover of See all); this stays for callers that do ask. Openverse without an account is never asked ahead (its
     budget is 200 a day). */
  var PREFETCH_IDLE = { pixabay: 1 }, PREFETCH_NEVER = { unsplash: 1 };
  function roomFor(a, id) {
    var qt = a.quota ? a.quota(id) : null;
    if (!qt || qt.remaining == null || !isFinite(Number(qt.remaining))) return true;
    var lim = Number(qt.limit) || 0;
    return Number(qt.remaining) > Math.max(10, lim * 0.25);
  }
  function prefetch(q, o) {
    o = o || {};
    q = String(q || '').trim();
    var a = api();
    if (!q || !a || !a.peek) return 0;
    var upto = o.upto || 2, n = 0;
    onlineFor('').forEach(function (p) {
      if (o.only && o.only.indexOf(p.id) < 0) return;
      if (PREFETCH_NEVER[p.id] || (o.idle && !PREFETCH_IDLE[p.id]) || !roomFor(a, p.id)) return;
      if (p.id === 'openverse' && a.anonymous && a.anonymous()) return;
      for (var pg = 2; pg <= upto; pg++) {
        var prev = a.peek(q, { provider: p.id, page: pg - 1, perPage: PER_ONLINE });
        if (!prev || prev.end || !(prev.hits || []).length || (pg - 1) * (prev.perPage || PER_ONLINE) >= (prev.total || 0)) return;
        if (a.peek(q, { provider: p.id, page: pg, perPage: PER_ONLINE }) || a.pending(q, { provider: p.id, page: pg, perPage: PER_ONLINE })) continue;
        n++;
        a.search(q, { provider: p.id, page: pg, perPage: PER_ONLINE }).catch(function () {});
        return;
      }
    });
    return n;
  }
  /* ---------- Set up photo libraries (le-studio-stock-setup.js, module "stocksetup") ----------
     Opened from Settings and Connect only. It never opens by itself: the one question before anything is sent is asked
     inline, above the photos already found (setupLine). */
  function withSetup(fn) {
    var M = LE.modules;
    if (window.LEStudioStockSetup) { fn(window.LEStudioStockSetup); return; }
    if (M && M.need) M.need('stocksetup').then(function () { if (window.LEStudioStockSetup) fn(window.LEStudioStockSetup); }, function () { toast('Photo library setup did not download. Check your connection and try again.'); });
  }
  /* o: { step: 'welcome' | 'libraries' | 'guide', id, c, onDone } */
  function setup(c, o) {
    o = o || {};
    studio = c || studio;
    withSetup(function (X) { X.open(Object.assign({ c: c || C() }, o)); });
  }
  /* The offer, inline above the photos already found (the words typed stay where they are): what is sent and to whom, and
     one press to say yes. Nothing is sent until then; Not now is remembered too. */
  function setupLine(box, c, kind) {
    var ps = providers(kind).filter(function (p) { return connected(p) && (kind !== 'vector' || (p.supports && p.supports.vector)); }).map(function (p) { return p.name; });
    if (!ps.length) ps = ['Openverse'];
    var list = ps.length > 1 ? ps.slice(0, -1).join(', ') + ' and ' + ps[ps.length - 1] : ps[0];
    var n = el('<div class="lsg-notice is-tip lsg-setup-line" data-k="setup" role="group" aria-label="Search online" data-le-help="stock-consent" data-le-help-at="none"><span><b>Find more free ' + (kind === 'vector' ? 'vectors' : 'photos') + ' online?</b> Your search words go to ' + esc(list) + '. Nothing else leaves this device.</span>' +
      '<span class="lsg-setup-acts"><button type="button" class="btn btn-secondary btn-sm" data-fk="setup" data-consent="allow">Search online</button><button type="button" class="btn btn-ghost btn-sm" data-fk="setup-no" data-consent="deny">Not now</button></span></div>');
    [].forEach.call(n.querySelectorAll('[data-consent]'), function (b) {
      b.onclick = function () {
        var v = b.getAttribute('data-consent');
        n.remove();
        setConsent(v);
        toast(v === 'allow' ? 'Online search is on. Change it in Settings.' : 'Only the JustEdit collection is searched. Change it in Settings.');
      };
    });
    box.appendChild(n);
    return n;
  }
  /* A change of answer or a key saved anywhere (the setup, Settings): every gallery on screen searches again (answers kept
     on this device show at once). */
  function libsChanged() { if (!st.ready || !anyView()) return; run(true); views.forEach(function (x) { if (x.root.isConnected) x.chrome(); }); }
  window.addEventListener('le-online-libs', libsChanged);
  window.addEventListener('le-stock-keys', libsChanged);
  window.addEventListener('le-stock-sources', libsChanged);
  window.addEventListener('le-openverse-budget', function () { if (anyView()) paintAll(true); });

  /* The one card that asks (Photos, Elements › Photos, Illustrations, the gallery): what is sent, to whom, Allow / Not now.
     The answer is kept on this device and changed in Settings; nothing is sent until Allow. */
  function consentCard(c, host, o) {
    o = o || {};
    var names = providers(o.kind).filter(function (p) { return connected(p) && (o.kind !== 'vector' || (p.supports && p.supports.vector)); }).map(function (p) { return p.name; });
    if (!names.length) names = ['Openverse'];
    var list = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
    /* Maps (le-studio-maps.js) ask the same question in their own words: what is sent, and to whom. */
    var map = o.kind === 'map';
    var card = el('<section class="lsg-consent' + (map ? ' gm-consent' : '') + '" role="group" aria-label="' + (map ? 'Show real maps' : 'Search online libraries') + '" data-le-help="stock-consent">' +
      '<h4>' + (map ? 'Show real maps?' : 'Search online libraries too?') + '</h4>' +
      (map ? '<p>To draw a real map, the area you look at is downloaded as map tiles from OpenFreeMap (OpenStreetMap data), and a place you search for is sent to OpenStreetMap’s place search (Nominatim). The same switch lets photo searches you type reach ' + esc(list) + '. Nothing else leaves this device.</p><p class="lsg-fine gm-odbl">Map data comes from OpenStreetMap volunteers. You can use your map in anything you make. The small “© OpenStreetMap” credit must stay visible on it. Read the <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap terms</a> and the <a href="https://openfreemap.org/tos/" target="_blank" rel="noopener noreferrer">OpenFreeMap terms</a>.</p>'
        : '<p>When you type a search, your search words are sent to ' + esc(list) + ' to find more free ' + (o.kind === 'vector' ? 'vectors' : 'photos') + '. A picture you choose is downloaded from them. Nothing else leaves this device.</p>') +
      '<div class="lsg-consent-acts"><button type="button" class="btn btn-secondary btn-sm" data-consent="allow">Allow</button><button type="button" class="btn btn-ghost btn-sm" data-consent="deny">Not now</button></div>' +
      '<p class="lsg-fine">We ask once. Change it any time in Settings.</p></section>');
    [].forEach.call(card.querySelectorAll('[data-consent]'), function (b) {
      b.onclick = function () {
        var v = b.getAttribute('data-consent');
        setConsent(v);
        card.remove();
        if (c && c.toast) c.toast(map ? (v === 'allow' ? 'Online maps and libraries are on. Change it in Settings.' : 'Maps stay off. Change it in Settings.') : v === 'allow' ? 'Online libraries are on. Change it in Settings.' : 'Only the JustEdit collection is searched. Change it in Settings.');
        if (o.onDone) o.onDone(v);
      };
    });
    host.appendChild(card);
    return card;
  }
  /* One plain line for a hover card: who made it and the licence. */
  /* The 80 campaign photos were made for JustEdit with an AI image model (GPT Image); they say so. */
  function isCampaign(it) { return !!(it && /^campaign-/.test(it.cat || '')); }
  function creditText(it) {
    if (!it) return '';
    if (it.local) {
      if (it.provider === 'pool') return (it.attribution || ('Photo by ' + (it.author || 'a photographer'))) + (it.license && !it.attribution ? ' · ' + licText(it) : '');
      if (fromNappy(it)) return 'Photo by ' + it.author + ' on Nappy · ' + licText(it);
      if (isCampaign(it)) return 'Made for JustEdit with an AI image model · free to use in your designs, no credit needed';
      return 'JustEdit collection · free to use, no credit needed';
    }
    var pn = providerName(it.provider), lic = licText(it);
    if (it.provider === 'openverse' && it.attribution) return it.attribution;
    return (it.author ? (it.provider === 'pixabay' ? 'Image by ' : 'Photo by ') + it.author + ' on ' + pn : 'From ' + pn) + (lic ? ' · ' + lic : '');
  }

  /* ---------- Wiring ---------- */
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var CMDS = P._cmds = P._cmds || {};
  CMDS.stockGallery = function (c, arg) { if (arg === 'connect' || arg === 'setup') { setup(c, consent() === 'allow' ? { step: 'libraries' } : { step: 'welcome' }); return; } open({ c: c, mode: 'add' }); };
  CMDS.photoSetup = function (c, arg) { setup(c, arg && typeof arg === 'object' ? arg : { step: consent() === 'allow' ? 'libraries' : 'welcome' }); };
  (P._hooks = P._hooks || {}).init = P._hooks.init || [];
  P._hooks.init.push(function (c) { studio = c; });
  /* The collage module's stock entry points (replace sheet, background photo sheet, collage picker) call through here. */
  if (window.LEStudioCollage && !window.LEStudioCollage.__leStub) window.LEStudioCollage.renderStock = render;

  window.LEStudioStock = {
    render: render,
    open: open,
    close: function () { closeAll(); },
    connect: function (id) { openConnect(id || ''); },
    setup: setup, setupLine: setupLine, budgetWords: SAY,
    /* For le-studio-stock-setup.js: the gallery's layers (Tab stays inside, Escape closes), icons and library state. */
    _ui: { pushLayer: function (l) { pushLayer(l); }, popLayer: function (l) { popLayer(l); }, svg: svg, ic: ic, esc: esc, el: el, providers: providers, provider: provider,
      connected: connected, sources: sources, setSource: setSource, tail: tail, consent: consent, setConsent: setConsent, toast: toast, libraryCount: function () { return st.lib.length; },
      library: function () { return library().then(function (l) { return l.length; }); } },
    lightbox: function (key) { var it = st.items.filter(function (x) { return x.key === key; })[0]; return it ? lightbox(it, views[views.length - 1]) : null; },
    /* The Photos panel's own pages: set the gallery's state (collection, query), the 25 collections with counts, and the library. */
    set: function (patch) { patch = patch || {}; if ('q' in patch && patch.q !== st.q) st.qAt = Date.now(); Object.keys(patch).forEach(function (k) { st[k] = patch[k]; }); if (st.ready) { run(true); views.forEach(function (v) { v.chrome(); if (v.field && v.field !== document.activeElement && v.field.value !== st.q) v.field.value = st.q; }); } shared(); },
    /* The shared search words (and filters), for a view that opens: { q, orient, color }. */
    shared: function () { return { q: st.q, orient: st.orient, color: st.color }; },
    collections: function () { return library().then(function (list) { var n = catCounts(list); return CATS.filter(function (x) { return n[x[0]]; }).map(function (x) { return { id: x[0], name: x[1], count: n[x[0]], items: list.filter(function (it) { return it.cat === x[0]; }).slice(0, 3) }; }); }); },
    thumbOf: function (it) { return it && (it.tiny || it.thumb) ? urlOf(it.tiny || it.thumb) : ''; },
    state: function () { return { q: st.q, src: st.src, cat: st.cat, orient: st.orient, color: st.color, view: st.view, items: st.items.length, library: st.lib.length, online: Object.keys(st.online) }; },
    search: function (q) { return Search.query(q); }, browseOrder: function (cat) { return Search.browse(cat || ''); }, ready: function () { return library().then(function (l) { return l.length; }); },
    /* The Photos panel and Elements › Photos (le-studio-photos.js): one search, the photo by key, its credit line, and the
       gallery's own actions (add, background, replace-selected, pick = bring it in and return its asset), each one undo step. */
    find: find, findOnline: findOnline, prefetch: prefetch, cached: cachedOnline, say: SAY,
    /* When the panel-size first page of this search started (ms), if it is on its way now; else 0. */
    started: function (q, id) { var a = api(); return a && a.pending ? Number(a.pending(String(q || '').trim(), { provider: id, page: 1, perPage: PER_ONLINE })) || 0 : 0; }, consent: consent, setConsent: setConsent, askable: askable, consentCard: consentCard, item: function (key) { return known[key] || null; }, credit: creditText,
    suggestions: function (n) { return Search.suggestions(n || 3); }, online: function () { return onlineFor().map(function (p) { return p.id; }); },
    use: function (kind, it, c) { studio = c || studio; return act(kind, it, null, { mode: 'add', opts: { c: c || C() } }); },
    /* Edit photo (le-studio-photo.js): a free photo's full size, offered on its home and fetched before Remove background or Upscale. */
    upgrade: function (c, layerId, o) { studio = c || studio; return upgrade(c || C(), layerId, o); },
    fullInfo: function (c, layerId) { return fullInfo(c || C(), layerId); },
    preview: function (it, c, list, fromNode) { studio = c || studio; return lightbox(it, { mode: 'add', opts: { c: c || C() } }, fromNode || null, list); },
    isFav: function (it) { return isFav(it); }, toggleFav: function (it) { return toggleFav(it); },
    /* The quick search (le-studio-search.js): the colour filter's choices and test, the same ones the gallery uses. */
    colors: function () { return COLORS.map(function (x) { return x.slice(); }); }, hasColor: function (it, color) { return !color || Search.color(it, color); },
    _justify: justify, _cropBox: cropBox, _sources: sources, _stem: Search.stem
  };
})();

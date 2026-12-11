/* JustEdit studio: the template gallery (Design → Templates), loaded on demand (module "templates" in le-studio-lazy.js).
   The list comes from LE.templateCatalog (le-template-catalog.js, docs/TEMPLATE-CATALOG.md): the published catalog, kept
   offline and checked for new templates when the gallery opens; a new version replaces the list in place ("N new templates").
   Data: assets/data/templates/gallery/index.json (the same list in one file: the fallback), t/<id>.json (one open-format
   design each, docs/FORMAT-DESIGN.md) and previews/<id>.webp (drawn by the real engine: scripts/render-template-previews.js).
   Nothing is fetched until the gallery opens; a design is fetched when it is used. Photos in a template are references to the
   generated library ("stock:<category>" or "stock:<category>#<n>"), resolved through LE.stockLocal, else the sample pool.
   Every design goes through LE.design.parse (LE.project.validate, the same gate as any imported file) before it is used. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  var P = window.LEStudioPanels;
  var BASE = 'assets/data/templates/gallery/';
  var ID = /^[a-z0-9][a-z0-9-]{1,63}$/;
  var ST = { index: null, designs: {}, live: {}, filter: { size: 'all', cat: 'all', q: '' }, scrollTop: 0, newIds: {}, fresh: 0, view: null };
  var LEAD = ['layered-designs', 'campaign', 'invitations', 'wedding', 'party'];
  var NEW_MS = 30 * 24 * 3600 * 1000;

  function root() { var r = document.documentElement.getAttribute('data-root') || '../'; return r.charAt(r.length - 1) === '/' ? r : r + '/'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  function el(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
  function getJSON(path) {
    return fetch(root() + path).then(function (r) { if (!r.ok) throw new Error('missing ' + path); return r.json(); });
  }

  /* ---------- Data ---------- */
  function clean(s, n) { return String(s == null ? '' : s).replace(/[<>]/g, '').slice(0, n || 120); }
  function catalog() { return LE.templateCatalog && typeof LE.templateCatalog.get === 'function' ? LE.templateCatalog : null; }
  /* Templates the last publish added stay under the "New" chip for 30 days. */
  function noteNews(news) {
    if (!news || !Array.isArray(news.added) || !(Date.now() - Date.parse(news.at) < NEW_MS)) return;
    news.added.forEach(function (id) { if (ID.test(id)) ST.newIds[id] = 1; });
  }
  function loadIndex() {
    if (!ST.index) {
      var cat = catalog();
      ST.index = (cat ? cat.get().then(function (c) { noteNews(c.news); return c.data; }) : getJSON(BASE + 'index.json')).then(normalize);
      ST.index.catch(function () { ST.index = null; });
    }
    return ST.index;
  }
  /* Any source (catalog, index.json) goes through the same checks: ids, sizes, lengths, no markup. */
  function normalize(j) {
    if (!j || !Array.isArray(j.templates) || !Array.isArray(j.sizes)) throw new Error('The template list is damaged.');
    var sizes = j.sizes.filter(function (s) { return s && ID.test(s.id) && s.w > 0 && s.h > 0; }).map(function (s) {
      return { id: s.id, name: clean(s.name, 60), group: clean(s.group, 40), w: Math.round(s.w), h: Math.round(s.h), note: clean(s.note, 80), plural: clean(s.plural || s.name, 60) };
    });
    var byId = {};
    sizes.forEach(function (s) { byId[s.id] = s; });
    var cats = (j.categories || []).filter(function (x) { return x && ID.test(x.id); }).map(function (x) { return { id: x.id, name: clean(x.name, 40) }; });
    var list = j.templates.filter(function (t) { return t && ID.test(t.id) && byId[t.size]; }).map(function (t) {
      return {
        id: t.id, name: clean(t.name, 80), size: t.size, w: byId[t.size].w, h: byId[t.size].h, ultra: !!t.ultra,
        style: clean(t.style, 40), cats: (t.cats || []).filter(function (x) { return ID.test(x); }), tags: (t.tags || []).map(function (x) { return clean(x, 30).toLowerCase(); }),
        rev: /^[a-f0-9]{6,16}$/.test(t.rev || '') ? t.rev : '', brand: clean(t.brand, 60), trad: ID.test(t.trad || '') ? t.trad : '',
        feat: t.feat > 0 && t.feat < 1000 ? Math.round(t.feat) : 0
      };
    });
    var md = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
    var seasons = (j.seasons || []).filter(function (s) { return s && ID.test(s.id) && ID.test(s.cat) && md.test(s.from) && md.test(s.to); })
      .map(function (s) { return { id: s.id, name: clean(s.name, 60), cat: s.cat, from: s.from, to: s.to }; });
    var traditions = (j.traditions || []).filter(function (x) { return x && ID.test(x.id); }).map(function (x) { return { id: x.id, name: clean(x.name, 40) }; });
    /* Search words published with the catalog (search shard); the built-in aliases otherwise. */
    var aliases = Object.assign({}, SIZE_ALIAS), synonyms = Object.create(null), sr = j.search || {};
    if (sr.sizeAliases) Object.keys(sr.sizeAliases).forEach(function (k) { if (byId[k] && typeof sr.sizeAliases[k] === 'string') aliases[k] = clean(sr.sizeAliases[k], 200).toLowerCase(); });
    if (sr.synonyms) Object.keys(sr.synonyms).forEach(function (k) {
      if (/^[a-z0-9-]{1,40}$/.test(k) && Array.isArray(sr.synonyms[k])) synonyms[k] = sr.synonyms[k].filter(function (w) { return typeof w === 'string'; }).map(function (w) { return clean(w, 40).toLowerCase(); }).slice(0, 10);
    });
    var lead = Array.isArray(j.lead) && j.lead.length ? j.lead.filter(function (x) { return typeof x === 'string' && ID.test(x); }).slice(0, 20) : LEAD;
    return { sizes: sizes, byId: byId, cats: cats, seasons: seasons, traditions: traditions, templates: list, count: list.length, aliases: aliases, synonyms: synonyms, lead: lead };
  }
  function loadDesign(id) {
    if (!ID.test(id)) return Promise.reject(new Error('Unknown template'));
    if (!ST.designs[id]) {
      ST.designs[id] = getJSON(BASE + 't/' + id + '.json');
      ST.designs[id].catch(function () { delete ST.designs[id]; });
    }
    return ST.designs[id].then(function (d) { return JSON.parse(JSON.stringify(d)); });
  }

  /* ---------- Photos: "stock:<category>[#n]" ---------- */
  var STOCK = /^stock:([a-z][a-z0-9-]{1,40})(?:#(\d{1,4}))?$/;
  /* When the generated library (le-stock-local.js) is not on this copy: the sample pool in assets/photos/collage/. */
  var POOL = {
    'portrait-business': ['people-03', 'people-05', 'people-01', 'people-07'], 'portrait-lifestyle': ['people-02', 'people-04', 'people-06', 'people-08'],
    'product-beauty': ['still-02', 'still-04', 'soft-01', 'still-01'], 'product-tech': ['screen-01', 'still-03', 'still-01'], 'product-luxury': ['still-04', 'still-02', 'soft-02'],
    fashion: ['people-06', 'street-02', 'people-04', 'street-04'], food: ['still-01', 'still-03', 'garden-03'], 'drinks-coffee': ['still-03', 'still-01', 'books-02'],
    interiors: ['books-01', 'arch-02', 'books-03'], architecture: ['arch-01', 'arch-03', 'arch-04', 'arch-02'], 'real-estate': ['arch-02', 'arch-04', 'arch-01'],
    'travel-landscape': ['travel-01', 'travel-03', 'travel-05', 'travel-07', 'travel-02'], 'nature-botanical': ['garden-01', 'garden-02', 'nature-01', 'garden-04', 'nature-02'],
    'wellness-fitness': ['nature-02', 'people-08', 'garden-05'], 'events-celebration': ['people-07', 'soft-02', 'street-03'], wedding: ['soft-01', 'garden-06', 'soft-02'],
    'kids-family': ['people-02', 'people-08', 'garden-02'], education: ['books-02', 'books-04', 'books-01'], 'business-office': ['screen-01', 'books-03', 'arch-03'],
    'abstract-gradient': ['sky-01', 'sky-03', 'soft-02', 'sky-02'], 'texture-paper-marble': ['paper-01', 'paper-02'], 'luxury-backdrop': ['soft-02', 'paper-02', 'sky-04'],
    'seasonal-holiday': ['soft-01', 'garden-06', 'sky-04'], automotive: ['street-01', 'street-03', 'street-02'], pets: ['garden-05', 'people-02', 'nature-01']
  };
  var libJob = null;
  function stockLib() {
    if (LE.stockLocal && typeof LE.stockLocal.resolve === 'function') return Promise.resolve(LE.stockLocal);
    if (!libJob) {
      libJob = (LE.lazy ? LE.lazy(root() + 'assets/js/le-stock-local.js') : Promise.reject(new Error('no loader')))
        .then(function () { return LE.stockLocal && typeof LE.stockLocal.resolve === 'function' ? LE.stockLocal : null; }, function () { return null; });
    }
    return libJob;
  }
  function poolUrl(cat, n) {
    var list = POOL[cat] || POOL['abstract-gradient'];
    return root() + 'assets/photos/collage/' + list[(n || 0) % list.length] + '.jpg';
  }
  /* What LE.stockLocal.resolve answers (a URL, a path, an image record) as a URL this page may fetch: same origin only. */
  function toUrl(v, cat) {
    if (!v) return null;
    if (typeof v === 'object') v = v.url || v.src || (v.file ? (/\//.test(v.file) ? v.file : 'assets/photos/stock/' + cat + '/' + v.file) : null);
    if (typeof v !== 'string' || !v) return null;
    if (/^(blob:|data:image\/)/.test(v)) return v;
    try {
      var abs = new URL(/^(https?:)?\/\//.test(v) || v.charAt(0) === '/' || /^\.\.?\//.test(v) ? v : root() + v, location.href);
      return abs.origin === location.origin ? abs.href : null;
    } catch (e) { return null; }
  }
  function stockUrl(ref) {
    var m = STOCK.exec(ref || '');
    if (!m) return Promise.resolve(null);
    var cat = m[1], n = m[2] ? Number(m[2]) : 0;
    return stockLib().then(function (lib) {
      if (!lib) return null;
      return Promise.resolve(lib.load ? lib.load() : null).then(function () { return lib.resolve(ref); }).then(function (v) { return toUrl(v, cat); }, function () { return null; });
    }).then(function (u) { return u || poolUrl(cat, n); });
  }
  /* A photo is judged by its bytes, not by the server's label: a host that does not know .webp (or .avif, .heic) sends it as
     application/octet-stream, and refusing it here used to swap every template photo for a sample. A body that is no
     picture (an HTML error page, say) is still refused. The blob comes back labelled with its real type. */
  var SIGS = [[0, [0xFF, 0xD8, 0xFF], 'image/jpeg'], [0, [0x89, 0x50, 0x4E, 0x47], 'image/png'], [0, [0x47, 0x49, 0x46, 0x38], 'image/gif']];
  function sniffBytes(u8) {
    if (LE.imageType) { var t = LE.imageType(u8); return t ? t.mime : ''; }
    for (var i = 0; i < SIGS.length; i++) {
      var s = SIGS[i], ok = true;
      for (var k = 0; k < s[1].length; k++) if (u8[s[0] + k] !== s[1][k]) { ok = false; break; }
      if (ok) return s[2];
    }
    var tag = String.fromCharCode.apply(null, Array.prototype.slice.call(u8, 0, 12));
    if (tag.slice(0, 4) === 'RIFF' && tag.slice(8, 12) === 'WEBP') return 'image/webp';
    if (tag.slice(4, 8) === 'ftyp') return /avi[fs]/.test(String.fromCharCode.apply(null, Array.prototype.slice.call(u8, 8, 40))) ? 'image/avif' : 'image/heic';
    return '';
  }
  function fetchImage(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('missing');
      return r.blob();
    }).then(function (b) {
      return b.slice(0, 1024).arrayBuffer().then(function (buf) {
        var mime = sniffBytes(new Uint8Array(buf));
        if (!mime) throw new Error('not an image');
        return b.type === mime ? b : b.slice(0, b.size, mime);
      });
    });
  }
  /* A template photo never comes in empty. An installed app can hold an older stock-local.json (data files are served
     from the cache first) that names photos a later release removed, so a photo that fails to load is looked up again in
     a freshly downloaded manifest, then another photo of the same category, then the bundled sample pool. */
  function photoBlob(ref) {
    var m = STOCK.exec(ref || '');
    var cat = m ? m[1] : '', n = m && m[2] ? Number(m[2]) : 0;
    var tried = {};
    function attempt(u) {
      if (!u || tried[u]) return Promise.reject(new Error('missing'));
      tried[u] = 1;
      return fetchImage(u);
    }
    function others(lib) {
      var list = lib && lib.list ? lib.list(cat) : [];
      var urls = list.map(function (im, i) { return toUrl(list[(n + 1 + i) % list.length], cat); }).slice(0, 4);
      return urls.reduce(function (p, u) { return p.catch(function () { return attempt(u); }); }, Promise.reject(new Error('missing')));
    }
    return stockUrl(ref).then(attempt).catch(function () {
      return stockLib().then(function (lib) {
        if (!lib || !lib.reload) throw new Error('missing');
        return lib.reload().then(function () { return toUrl(lib.resolve(ref), cat); }).then(attempt).catch(function () { return others(lib); });
      });
    }).catch(function () { return attempt(poolUrl(cat, n)); }).catch(function () { return null; });
  }
  /* The design with each stock reference swapped for a relative path the reader accepts, and the resolver for those paths. */
  function prepare(design) {
    var refs = {}, k = 0;
    function swap(o) {
      if (!o || typeof o.src !== 'string' || !STOCK.test(o.src)) return;
      var key = 'stock/p' + (k++) + '.img';
      refs[key] = o.src;
      o.src = key;
    }
    (design.pages || []).forEach(function (pg) {
      if (pg && pg.background && typeof pg.background === 'object') swap(pg.background);
      (pg && pg.layers || []).forEach(swap);
    });
    var blobs = {};
    function resolve(path) {
      if (!refs[path]) return Promise.resolve(null);
      if (!blobs[path]) blobs[path] = photoBlob(refs[path]).then(function (b) {
        if (!b) return null;
        var cat = (STOCK.exec(refs[path]) || [])[1] || 'photo';
        var ext = (/^image\/(png|gif|webp|avif|heic|heif|bmp|tiff)$/.exec(b.type) || [])[1] || (/jpe?g/.test(b.type) ? 'jpg' : /svg/.test(b.type) ? 'svg' : 'webp');
        return new File([b], cat + '.' + ext, { type: b.type || 'image/webp' });
      }).catch(function () { return null; });
      return blobs[path];
    }
    return { design: design, resolve: resolve };
  }
  function parse(id) {
    return Promise.all([loadIndex(), loadDesign(id)]).then(function (r) {
      var meta = r[0].templates.filter(function (t) { return t.id === id; })[0];
      var prep = prepare(r[1]);
      return Promise.resolve(LE.modules && LE.modules.need ? LE.modules.need('design') : null).then(function () {
        return LE.design.parse(prep.design, { resolve: prep.resolve });
      }).then(function (res) { res.meta = meta; return res; });
    });
  }

  /* ---------- Drawing a template (previews; a card whose preview file is missing) ---------- */
  function toCanvas(blob) {
    return createImageBitmap(blob).then(function (bm) {
      var cv = document.createElement('canvas');
      cv.width = bm.width; cv.height = bm.height;
      cv.getContext('2d').drawImage(bm, 0, 0);
      if (bm.close) bm.close();
      return cv;
    });
  }
  function draw(res, edge) {
    var pg = res.project.pages[0];
    var host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-10000px;top:0;width:64px;height:64px;visibility:hidden;pointer-events:none';
    document.body.appendChild(host);
    var sc = new LE.Scene({ el: host, width: pg.width, height: pg.height });
    var done = function () { try { sc.destroy(); } catch (e) {} host.remove(); };
    return Promise.all(Object.keys(res.assets || {}).map(function (aid) {
      return toCanvas(res.assets[aid]).then(function (cv) { sc.addAsset(aid, cv); }, function () {});
    })).then(function () {
      sc.load(pg);
      return sc.render(Math.min(1, (edge || 400) / Math.max(pg.width, pg.height)));
    }).then(function (cv) { done(); return cv; }, function (err) { done(); throw err; });
  }
  function render(id, edge, type, quality) {
    return parse(id).then(function (res) {
      if (!res.ok) throw new Error((res.errors[0] && res.errors[0].path + ' ' + res.errors[0].message) || 'invalid');
      return draw(res, edge);
    }).then(function (cv) { return LE.toBlob(cv, type || 'image/webp', quality == null ? 0.84 : quality); });
  }
  /* Offline before the templates were ever saved: say so once, above the cards, instead of a page of empty boxes. */
  var OFFLINE_T = 'Templates need a connection the first time. Connect once and they are saved for offline use.';
  function offlineNote(img) {
    if (navigator.onLine !== false || !img || !img.closest) return;
    var grid = img.closest('.tpg-grid');
    var host = grid && (grid.closest('#sx-panel-body') || grid.closest('.sx-modal') || grid.parentNode);
    if (!host || host.querySelector('.tpg-offline')) return;
    var n = el('<p class="sx-note tpg-offline" role="status"></p>');
    n.textContent = OFFLINE_T;
    var first = host.querySelector('.tpg-grid');
    var at = first;
    while (at && at.parentNode !== host) at = at.parentNode;
    host.insertBefore(n, at || host.firstChild);
  }
  function livePreview(t, img) {
    var key = t.id;
    if (!ST.live[key]) ST.live[key] = render(t.id, 480, 'image/jpeg', 0.86).then(function (b) { return URL.createObjectURL(b); });
    ST.live[key].then(function (u) { img.src = u; var sk = img.closest('.tpg-art').querySelector('.skel'); if (sk) sk.remove(); img.closest('.tpg-art').classList.add('is-live'); }, function () { img.closest('.tpg-art').classList.add('is-broken'); offlineNote(img); });
  }

  /* ---------- Using a template ---------- */
  function hasContent(c) {
    var d = c.scene && c.scene._doc;
    if (!d) return false;
    var bg = d.background || {};
    var plainBg = !bg.type || (bg.type === 'color' && /^#?(fff|ffffff)$/i.test(String(bg.color || '#ffffff').replace('#', '')));
    return (d.layers || []).length > 0 || !plainBg;
  }
  function showErrors(c, t, errors) {
    var first = (errors || [])[0];
    c.toast('“' + t.name + '” could not be opened' + (first ? ': ' + first.message : '.'));
    if (window.console) console.warn('template ' + t.id, errors);
  }
  function asNew(c, res, t) {
    if (c.S.dirty && c.S.project) c.saveNow();
    res.project.name = t.name;
    var ids = Object.keys(res.assets || {});
    return Promise.all(ids.map(function (aid) {
      var m = res.project.assets[aid] || {};
      return LE.project.putAsset({ blob: res.assets[aid], name: m.name, type: m.type, width: m.width, height: m.height });
    })).then(function () {
      var st = res.project.meta && res.project.meta.studio;
      if (st && !st.originalSize) { st.originalSize = { w: res.project.pages[0].width, h: res.project.pages[0].height }; st.fit = st.fit || 'cover'; st.focal = st.focal || { x: 0.5, y: 0.5 }; st.scaleContent = st.scaleContent !== false; }
      /* phone: the sheet closes and the new design fills the screen, so it is clear the pick worked */
      var phone = c.isPhone && c.isPhone();
      if (phone && c.S.panel) c.closePanel();
      return c.startProject(res.project, { toast: '“' + t.name + '” is ready. ' + (phone ? 'Tap any words or picture to change it.' : 'Everything in it can be edited.') });
    }).then(function () { return c.saveNow({ created: true }); }).then(function () { return 'new'; });
  }
  /* Into the open design: its photos go through the studio's own import (same checks and caps as a photo you add). */
  function intoProject(c, res, t, mode) {
    var ids = Object.keys(res.assets || {});
    var map = {};
    return Promise.all(ids.map(function (aid) {
      var m = res.project.assets[aid] || {};
      var f = new File([res.assets[aid]], m.name || 'photo.webp', { type: m.type || res.assets[aid].type || 'image/webp' });
      return c.ingest(f).then(function (meta) { map[aid] = meta.id; }, function () { map[aid] = null; });
    })).then(function () {
      var page = res.project.pages[0];
      delete page.id;
      page.layers = (page.layers || []).filter(function (l) {
        if (l.type !== 'image' || !l.src) return true;
        if (map[l.src]) { l.src = map[l.src]; return true; }
        delete l.src;   /* a photo that could not be imported stays as an empty frame */
        return true;
      });
      if (page.background && page.background.type === 'image') {
        if (map[page.background.src]) page.background.src = map[page.background.src];
        else page.background = { type: 'color', color: page.background.color || '#ffffff' };
      }
      if (mode === 'page') c.addPage(false);
      c.batch(function () { c.replaceDoc(page, true); });
      c.S.autoFit = true;
      c.fit();
      c.syncProject();
      c.markDirty();
      if (c.renderFoot) c.renderFoot();
      if (c.renderToolbar) c.renderToolbar();
      if (c.isPhone && c.isPhone() && c.S.panel) c.closePanel();   /* phone: show the result, not the sheet */
      c.toast(mode === 'page' ? '“' + t.name + '” added as a new page' : 'Page replaced with “' + t.name + '”', { action: { label: 'Undo', fn: function () { c.scene.undo(); } } });
      return mode;
    });
  }
  function choose(c, t) {
    return new Promise(function (resolve) {
      var d = c.doc();
      var same = d.width === t.w && d.height === t.h;
      var box = el('<div class="tpg-ask">' +
        '<div class="tpg-ask-art" style="--ar:' + t.w + '/' + t.h + '"><img alt="" src="' + esc(previewUrl(t)) + '"></div>' +
        '<p class="tpg-ask-lead"><b>' + esc(t.name) + '</b> is ' + t.w + ' × ' + t.h + ' px' + (same ? ', the same size as this page.' : '. This page is ' + d.width + ' × ' + d.height + ' px.') + '</p>' +
        '<div class="tpg-ask-acts">' +
        '<button type="button" class="btn btn-primary" data-m="page" data-le-help="tpl-apply-page">' + c.ic('plus') + '<span>Add as a new page</span></button>' +
        '<button type="button" class="btn" data-m="replace" data-le-help="tpl-apply-replace">' + c.ic('reset') + '<span>Replace this page</span></button>' +
        '<button type="button" class="btn btn-ghost" data-m="new" data-le-help="tpl-apply-new">' + c.ic('design') + '<span>Open as a new design</span></button>' +
        '</div><p class="sx-note">Adding or replacing is one step: Undo takes it back. A new design keeps this one in Your designs.</p></div>');
      var decided = false;
      c.openModal('Use this <em>template</em>', box);
      c.S.onModalClose = function () { if (!decided) { decided = true; resolve(null); } };
      [].forEach.call(box.querySelectorAll('[data-m]'), function (b) {
        b.onclick = function () { decided = true; var m = b.getAttribute('data-m'); c.closeModal(); resolve(m); };
      });
      var img = box.querySelector('img');
      img.onerror = function () { img.onerror = null; livePreview(t, img); };
      setTimeout(function () { var f = box.querySelector('[data-m="page"]'); if (f) f.focus(); }, 30);
    });
  }
  var busy = false;
  /* mode: 'new' | 'page' | 'replace'; left out: a new design when nothing is open, the empty page when it is blank, else ask. */
  function apply(c, id, mode) {
    if (busy) return Promise.resolve(null);
    return loadIndex().then(function (ix) {
      var t = ix.templates.filter(function (x) { return x.id === id; })[0];
      if (!t) throw new Error('Unknown template ' + id);
      var pick = mode ? Promise.resolve(mode) : (!c.S.project ? Promise.resolve('new') : !hasContent(c) ? Promise.resolve('replace') : choose(c, t));
      return pick.then(function (m) {
        if (!m) return null;
        busy = true;
        /* the wait says it on the canvas until the design is there (docs/FEEDBACK.md); without it, a toast */
        var said = window.LE && LE.fb && LE.fb.label && LE.fb.label('Opening “' + t.name + '”');
        var tick = said ? 0 : setTimeout(function () { c.toast('Opening “' + t.name + '”…', { ms: 1600 }); }, 250);
        return parse(id).then(function (res) {
          if (!res.ok) { showErrors(c, t, res.errors); return null; }
          if (m === 'new' || !c.S.project) return asNew(c, res, t);
          return intoProject(c, res, t, m === 'page' ? 'page' : 'replace');
        }).then(function (r) { clearTimeout(tick); busy = false; return r; }, function (err) { clearTimeout(tick); busy = false; throw err; });
      });
    }).catch(function (err) {
      busy = false;
      c.toast(navigator.onLine === false ? OFFLINE_T : (err && err.message && !/^missing/.test(err.message) ? err.message : 'This template did not download. Check your connection and try again.'));
      return null;
    });
  }
  function blank(c, s) {
    c.newDesign(s.w, s.h, s.name);
    c.toast('Blank ' + s.name + ' · ' + s.w + ' × ' + s.h + ' px');
  }

  /* ---------- The gallery ---------- */
  function previewUrl(t) { return root() + BASE + 'previews/' + t.id + '.webp' + (t.rev ? '?v=' + t.rev : ''); }
  /* Featured templates in rank order. */
  function featured(list) { return list.filter(function (t) { return t.feat; }).sort(function (a, b) { return a.feat - b.feat; }); }
  function matches(t, f, ix) {
    if (f.size !== 'all' && t.size !== f.size) return false;
    if (f.cat === 'signature' && !t.ultra) return false;
    if (f.cat === 'featured' && !t.feat) return false;
    if (f.cat === 'new' && !ST.newIds[t.id]) return false;
    if (f.cat !== 'all' && f.cat !== 'signature' && f.cat !== 'featured' && f.cat !== 'new' && t.cats.indexOf(f.cat) < 0) return false;
    /* Wedding → one tradition (the template's `trad`). */
    if (f.cat === 'wedding' && f.trad && f.trad !== 'all' && t.trad !== f.trad) return false;
    if (!f.q) return true;
    var s = ix.byId[t.size];
    var hay = [t.name, t.style, t.brand, s.name, s.group, (ix.aliases || SIZE_ALIAS)[t.size] || '', t.cats.join(' '), t.tags.join(' '), t.ultra ? 'signature luxury premium' : ''].join(' ').toLowerCase();
    var syn = ix.synonyms || {};
    return f.q.toLowerCase().split(/\s+/).every(function (w) {
      if (!w || hay.indexOf(w) >= 0) return true;
      var alt = Object.prototype.hasOwnProperty.call(syn, w) ? syn[w] : null;
      return !!alt && alt.some(function (a) { return a && hay.indexOf(a) >= 0; });
    });
  }
  /* A search that names a size ("invitation", "menu") shows that size's templates first: an invitation is a card, not a square post. */
  function sizesFirst(sizes, q) {
    var w = String(q || '').toLowerCase().split(/\s+/).map(function (x) { return x.replace(/s$/, ''); }).filter(function (x) { return x.length > 2; });
    if (!w.length) return sizes;
    var named = function (s) { var n = s.name.toLowerCase(); return w.some(function (x) { return n.indexOf(x) >= 0; }); };
    return sizes.filter(named).concat(sizes.filter(function (s) { return !named(s); }));
  }
  /* The browser's own lazy loading (no observer of our own: one that outlived a render kept every old card alive). */
  function observe(img, t) {
    img.onerror = function () { img.onerror = null; livePreview(t, img); };
    img.loading = 'lazy';
    img.src = previewUrl(t);
  }
  /* use(t, button): what a click does instead of applying at once (the full-screen view steps aside first). */
  function card(c, t, ix, use) {
    var s = ix.byId[t.size];
    var wide = t.w / t.h >= 2.4;
    var b = el('<button type="button" class="tpg-card' + (wide ? ' is-wide' : '') + (t.ultra ? ' is-ultra' : '') + '" data-tpl="' + esc(t.id) + '" data-le-help="tpl-card" aria-label="' + esc(t.name + ', ' + s.name + ' ' + t.w + ' by ' + t.h + (t.ultra ? ', signature collection' : '')) + '">' +
      '<span class="tpg-art" style="--ar:' + t.w + '/' + t.h + '"><span class="skel" aria-hidden="true"></span><img alt="" decoding="async" width="' + t.w + '" height="' + t.h + '">' + (t.ultra ? '<i class="tpg-badge">Signature</i>' : '') + '</span>' +
      '<span class="tpg-name">' + esc(t.name) + '</span></button>');
    b.onclick = function () {
      if (use) { use(t, b); return; }
      b.classList.add('is-busy');
      apply(c, t.id).then(function () { b.classList.remove('is-busy'); });
    };
    var im = b.querySelector('img'), sk = b.querySelector('.skel');
    var settle = function () { if (sk) { sk.remove(); sk = null; } };
    im.addEventListener('load', settle);
    im.addEventListener('error', function () { setTimeout(function () { if (!im.getAttribute('src') || im.complete) settle(); }, 1500); });
    observe(im, t);
    return b;
  }
  function blankCard(c, s) {
    var r = s.w / s.h, bw = r >= 1 ? 44 : Math.round(44 * r), bh = r >= 1 ? Math.max(6, Math.round(44 / r)) : 44;
    var b = el('<button type="button" class="tpg-blank" data-le-help="tpl-blank" aria-label="Blank ' + esc(s.name) + ', ' + s.w + ' by ' + s.h + '"><i style="width:' + bw + 'px;height:' + bh + 'px"></i><span><b>Blank ' + esc(s.name) + '</b><small>' + s.w + ' × ' + s.h + ' px' + (s.note ? ' · ' + esc(s.note) : '') + '</small></span></button>');
    b.onclick = function () { blank(c, s); };
    return b;
  }
  /* A section of the kit (LE.pk.section): a title, "All N" when there is more, and a 2-column grid. Returns the grid, empty:
     the pager below fills it with o.list's cards. */
  function shelf(c, host, ix, o) {
    var pk = LE.pk;
    var body = pk.section(host, { title: o.title, help: o.help, count: o.all, more: o.all > o.list.length ? o.more : null });
    body.parentNode.classList.add('tpg-sec');
    if (o.cls) o.cls.split(' ').forEach(function (k) { body.parentNode.classList.add(k); });
    if (o.size) body.parentNode.setAttribute('data-size', o.size);
    if (o.sub) body.parentNode.querySelector('.pk-sec-h h3').appendChild(el('<small></small>')).textContent = o.sub;
    if (o.size && o.blank) {
      var use = el('<button type="button" class="pk-more tpg-use" data-le-help="tpl-blank" aria-label="Blank ' + esc(o.blank.name) + '">Blank</button>');
      use.onclick = function () { blank(c, o.blank); };
      var hd = body.parentNode.querySelector('.pk-sec-h');
      hd.insertBefore(use, hd.querySelector('.pk-more'));
    }
    var g = el('<div class="tpg-grid"></div>');
    /* Pictures of different shapes sit in two even columns (no gaps under the short ones). */
    var r0 = o.list[0] ? o.list[0].w / o.list[0].h : 1;
    if (o.list.some(function (t) { return Math.abs(t.w / t.h - r0) > 0.05; })) g.classList.add('is-mixed');
    body.appendChild(g);
    return g;
  }

  /* ---------- Paging: one batch of cards on open, the next as the list scrolls near its end ----------
     A view is a list of blocks: { node: fn } (a blank card, a count) or { list, open: fn → grid } (a shelf, or the full view's
     one grid). The first batch draws at once; one observer per view watches a skeleton row after the list and draws the
     next batch when it comes within 600 px. A shelf of WHOLE cards or fewer is never split. The observer is let go when the
     view is redrawn, closed or leaves the page (an observer per card kept every old card alive, docs/LOADING.md). */
  var BATCH = { panel: 24, full: 42 }, WHOLE = 8;
  /* Low-memory devices (2 GB or less: phones up to about 8 years old). Each preview costs about 440 KB once decoded and the
     grid keeps every card it drew, so a long scroll could push an old phone into a reload. There the grid draws smaller
     batches, lets the browser skip drawing far-off cards (html.le-lowmem in studio-templates.css) and drops the picture of a
     card well out of view, loading it again on the way back. Newer devices keep the full grid as it is.
     Override for tests and support: ?lowmem=1 / ?lowmem=0, or localStorage 'le-lowmem' = '1' / '0'. */
  var LOWMEM = (function () {
    try {
      var q = new URLSearchParams(location.search).get('lowmem');
      if (q === '1' || q === '0') return q === '1';
      var ls = localStorage.getItem('le-lowmem');
      if (ls === '1' || ls === '0') return ls === '1';
    } catch (e) {}
    var n = navigator, dm = n.deviceMemory;
    if (typeof dm === 'number') return dm <= 2;
    if (n.hardwareConcurrency && n.hardwareConcurrency <= 2) return true;
    /* iOS gives no memory figure: iPhones with the 4.7" and 5.5" (or smaller) screens shipped with 1 to 3 GB. */
    var ios = /iPhone|iPod/.test(n.userAgent || '');
    return ios && Math.max(screen.width, screen.height) <= 736;
  })();
  if (LOWMEM) { BATCH = { panel: 12, full: 18 }; document.documentElement.classList.add('le-lowmem'); }
  var RELEASE = 1600;   /* px beyond the visible list after which a low-memory card lets its picture go */
  var pagers = {};
  function stopPager(key) { var p = pagers[key]; if (p) p.stop(); }
  function scrollerOf(n) {
    for (var p = n && n.parentElement; p && p !== document.body; p = p.parentElement) {
      var oy = getComputedStyle(p).overflowY;
      if (oy === 'auto' || oy === 'scroll') return p;
    }
    return null;
  }
  function pager(key, host, blocks, o) {
    stopPager(key);
    var bi = 0, ci = 0, grid = null, shown = 0, io = null, live = true, rel = null;
    var total = blocks.reduce(function (n, b) { return n + (b.list ? b.list.length : 0); }, 0);
    var tail = el('<div class="tpg-more" aria-hidden="true"><span class="skel"></span><span class="skel"></span></div>');
    var api = {
      shown: function () { return shown; }, total: total, done: function () { return bi >= blocks.length; },
      more: function (n) { step(n || o.batch); return bi < blocks.length; },
      stop: function () { live = false; if (io) io.disconnect(); io = null; if (rel) rel.disconnect(); rel = null; tail.remove(); if (pagers[key] === api) delete pagers[key]; }
    };
    /* Low memory: one observer for the whole view (not one per card) drops and restores pictures far from view. */
    if (LOWMEM && window.IntersectionObserver) {
      rel = new IntersectionObserver(function (es) {
        for (var i = 0; i < es.length; i++) {
          var im = es[i].target, keep = im.getAttribute('data-src');
          if (es[i].isIntersecting) { if (keep) { im.removeAttribute('data-src'); im.src = keep; } }
          else if (!keep && im.getAttribute('src') && im.complete) { im.setAttribute('data-src', im.getAttribute('src')); im.removeAttribute('src'); }
        }
      }, { root: o.root || scrollerOf(host), rootMargin: RELEASE + 'px 0px' });
    }
    function step(budget) {
      if (!live) return;
      while (bi < blocks.length && (budget > 0 || !blocks[bi].list)) {
        var b = blocks[bi];
        if (!b.list) { var n = b.node(); if (n) host.appendChild(n); bi++; continue; }
        if (!ci) grid = b.open();
        var left = b.list.length - ci;
        /* a short shelf comes whole; a long one is cut at the budget, unless only a card or two would be left over */
        var take = (!ci && left <= WHOLE) || left <= budget + 2 ? left : budget;
        var frag = document.createDocumentFragment();
        for (var i = 0; i < take; i++) {
          var cd = o.card(b.list[ci + i]);
          frag.appendChild(cd);
          if (rel) { var ci2 = cd.querySelector('.tpg-art img'); if (ci2) rel.observe(ci2); }
        }
        grid.appendChild(frag);
        ci += take; shown += take; budget -= take;
        if (ci >= b.list.length) { bi++; ci = 0; grid = null; }
      }
      if (bi >= blocks.length) { if (io) io.disconnect(); io = null; tail.remove(); }
      else if (io) { io.unobserve(tail); io.observe(tail); }   /* still in reach after this batch: observing again reports it */
      if (o.onStep) o.onStep(shown, total);
    }
    pagers[key] = api;
    host.parentNode.insertBefore(tail, host.nextSibling);
    step(Math.max(o.batch, o.first || 0));
    if (bi < blocks.length) {
      if (window.IntersectionObserver) {
        io = new IntersectionObserver(function (es) {
          if (!host.isConnected) { api.stop(); return; }
          for (var i = 0; i < es.length; i++) if (es[i].isIntersecting) { step(o.batch); return; }
        }, { root: o.root || scrollerOf(host), rootMargin: '0px 0px ' + (o.reach || 600) + 'px 0px' });
        io.observe(tail);
      } else step(Infinity);
    }
    return api;
  }
  /* A seasonal shelf shows while the device date is inside its window (MM-DD, the window may wrap the new year).
     window.LE_TEMPLATES_NOW (an ISO date) stands in for today in tests. */
  function today() {
    var d = window.LE_TEMPLATES_NOW ? new Date(window.LE_TEMPLATES_NOW) : new Date();
    return isNaN(d.getTime()) ? new Date() : d;
  }
  function activeSeason(ix) {
    var d = today(), n = (d.getMonth() + 1) * 100 + d.getDate();
    var num = function (s) { return Number(s.slice(0, 2)) * 100 + Number(s.slice(3)); };
    return (ix.seasons || []).filter(function (s) {
      var a = num(s.from), b = num(s.to);
      return a <= b ? n >= a && n <= b : n >= a || n <= b;
    })[0] || null;
  }
  /* ?tool=templates&cat=wedding&q=birthday&size=story (the landing pages): read once, on the first gallery. Unknown values are ignored. */
  var linkRead = false;
  function linkFilter(ix) {
    if (linkRead) return;
    linkRead = true;
    var q;
    try { q = new URLSearchParams(location.search); } catch (e) { return; }
    /* openPanel rewrites ?tool=templates to ?tool=design before the gallery draws */
    if (!/^(templates|design)$/.test(q.get('tool') || '')) return;
    var cat = q.get('cat'), size = q.get('size'), text = (q.get('q') || '').replace(/[^\w\s'-]/g, '').trim().slice(0, 60);
    if (cat && (cat === 'signature' || ix.cats.some(function (x) { return x.id === cat; }))) ST.filter.cat = cat;
    if (size && ix.byId[size]) ST.filter.size = size;
    if (text) ST.filter.q = text;
    try { var u = new URL(location.href); ['cat', 'q', 'size'].forEach(function (k) { u.searchParams.delete(k); }); history.replaceState(null, '', u.pathname + u.search); } catch (e) {}
  }
  /* Platform names people search by: a template's size answers to them too (docs/SITE.md "Platform sizes"). */
  var SIZE_ALIAS = { story: 'whatsapp status reel cover shorts', 'ig-portrait': 'linkedin carousel grid', 'fb-post': 'link preview', 'web-og': 'link preview', 'yt-thumb': 'youtube video', 'yt-banner': 'youtube channel art cover header', 'li-banner': 'linkedin cover background header profile','banner-hd': 'display ad 16:9 hero screen 1920' };
  function setFilter(c, o) {
    Object.assign(ST.filter, o);
    if (ST.filter.cat === 'new') ST.fresh = 0;
    ST.mem = null;
    /* The full-screen view, while open, is the one on screen: the panel under it follows when it closes. */
    if (FULL) { FULL.redraw(); return; }
    if (c.S.panel === 'design') c.renderPanel(true);
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function sig(f) { return [f.size, f.cat, f.trad || 'all', f.q || ''].join('|'); }
  function filtered(ix, f) { return ix.templates.filter(function (t) { return matches(t, f, ix); }); }
  /* What a screen reader hears after a search: "12 templates for “menu”". */
  function resultText(n, f) {
    if (!f.q) return plural(n, 'template', 'templates');
    return n ? plural(n, 'template', 'templates') + ' for “' + f.q + '”' : 'No templates for “' + f.q + '”';
  }
  /* Words that do find something: under the chosen size and category first, then anywhere. */
  var SUGGEST = ['birthday', 'wedding', 'menu', 'sale', 'christmas', 'poster', 'invitation', 'quote', 'party', 'business'];
  function suggestions(ix, f) {
    var words = String(f.q || '').toLowerCase().split(/\s+/);
    var pick = function (base) {
      return SUGGEST.filter(function (w) { return words.indexOf(w) < 0 && ix.templates.some(function (t) { return matches(t, Object.assign({}, base, { q: w }), ix); }); });
    };
    var out = pick(f);
    if (out.length < 3) pick({ size: 'all', cat: 'all' }).forEach(function (w) { if (out.indexOf(w) < 0) out.push(w); });
    return out.slice(0, 3);
  }
  /* Nothing matches: say so, offer words that do find templates, the same search in every size and category, and Clear. */
  function emptyInto(host, ix, f, set) {
    var box = LE.pk.empty(host, f.q ? { q: f.q, text: 'Check the spelling or try a shorter word.', suggest: suggestions(ix, f), onSuggest: function (w) { set({ q: w }); } } : { title: 'No templates here yet', text: 'Try another size or category.', icon: 'search' });
    box.classList.add('tpg-empty');
    var wide = f.q && (f.size !== 'all' || f.cat !== 'all') ? filtered(ix, { size: 'all', cat: 'all', q: f.q }).length : 0;
    var acts = el('<div class="tpg-empty-acts"></div>');
    if (wide) {
      var w = el('<button type="button" class="pk-link tpg-widen"></button>');
      w.textContent = 'Show ' + plural(wide, 'match', 'matches') + ' in every size and category';
      w.onclick = function () { set({ size: 'all', cat: 'all', trad: 'all' }); };
      acts.appendChild(w);
    }
    var clr = el('<button type="button" class="pk-link tpg-clear">Clear filters</button>');
    clr.onclick = function () { set({ size: 'all', cat: 'all', trad: 'all', q: '' }); };
    acts.appendChild(clr);
    box.appendChild(acts);
    return box;
  }
  /* The side panel: shelves and size sections, drawn a batch at a time (pager). first: draw at least this many cards (the
     panel redrawn under the same filters keeps its place). Returns the number of matches. */
  function renderResults(c, host, ix, first) {
    var f = ST.filter;
    var list = filtered(ix, f);
    stopPager('panel');
    host.innerHTML = '';
    if (!list.length) {
      emptyInto(host, ix, f, function (o) { setFilter(c, o); });
      if (f.size !== 'all') host.appendChild(blankCard(c, ix.byId[f.size]));
      return 0;
    }
    var blocks = [];
    var node = function (n) { blocks.push({ node: function () { return n; } }); };
    var put = function (o) { if (o.list.length) blocks.push({ list: o.list, open: function () { return shelf(c, host, ix, o); } }); };
    var browsing = f.cat === 'all' && !f.q;
    var season = activeSeason(ix);
    var sized = f.size !== 'all';
    var s = sized ? ix.byId[f.size] : null;
    var groupsToo = true;
    if (sized) node(blankCard(c, s));
    if (browsing) {
      /* Shelves first: this season, then the signature collection, then invitations. Each is 4 cards (6 for the season) and "All N". */
      var shown = {};
      var shelfOf = function (title, cls, help, items, cat, n, sub) {
        if (!items.length) return;
        var pick = items.slice(0, n);
        pick.forEach(function (t) { shown[t.id] = 1; });
        put({ title: title, cls: cls, help: help, list: pick, all: items.length, sub: sub, more: function () { setFilter(c, { cat: cat }); } });
      };
      /* The best of the gallery leads, in rank order. */
      shelfOf('Featured', 'tpg-feat tpg-shelf', 'tpl-signature', featured(list), 'featured', 6);
      if (season) {
        var inSeason = list.filter(function (t) { return t.cats.indexOf(season.cat) >= 0 && !shown[t.id]; });
        inSeason = featured(inSeason).concat(inSeason.filter(function (t) { return !t.feat && t.ultra; }), inSeason.filter(function (t) { return !t.feat && !t.ultra; }));
        shelfOf(season.name, 'tpg-season tpg-shelf', 'tpl-season', inSeason, season.cat, 6);
      }
      var sig2 = list.filter(function (t) { return t.ultra && !shown[t.id]; });
      shelfOf('Signature collection', 'tpg-sig tpg-shelf', 'tpl-signature', sig2, 'signature', 4);
      /* Round 5: ad and social posters with poster type, review cards and social stickers. */
      var camp = list.filter(function (t) { return t.cats.indexOf('campaign') >= 0 && !shown[t.id]; });
      shelfOf('Campaign posters', 'tpg-campaign tpg-shelf', 'tpl-campaign', camp, 'campaign', 4);
      if (!sized) {
        var inv = list.filter(function (t) { return t.cats.indexOf('invitations') >= 0 && !shown[t.id]; });
        shelfOf('Invitations', 'tpg-invites tpg-shelf', 'tpl-invitations', inv, 'invitations', 4);
        var layered = list.filter(function (t) { return t.cats.indexOf('layered-designs') >= 0 && !shown[t.id]; });
        shelfOf('Layered designs', 'tpg-shelf', 'tpl-cat', layered, 'layered-designs', 4);
      }
      if (sized) {
        var rest = list.filter(function (t) { return !shown[t.id]; });
        put({ title: 'All ' + s.plural.toLowerCase(), list: rest, all: rest.length, size: s.id });
        groupsToo = false;
      }
    } else if (sized || f.cat === 'layered-designs') {
      put({ title: plural(list.length, 'template', 'templates'), list: list, all: list.length, size: sized ? f.size : null });
      groupsToo = false;
    } else node(el('<p class="tpg-count">' + plural(list.length, 'template', 'templates') + '</p>'));
    if (groupsToo) {
      var groups = {};
      list.forEach(function (t) { (groups[t.size] = groups[t.size] || []).push(t); });
      sizesFirst(ix.sizes, f.q).forEach(function (sz) {
        var g = groups[sz.id];
        if (!g) return;
        /* the ultra pieces already lead the page: the size rows open with the others */
        var ordered = browsing ? g.filter(function (t) { return !t.ultra; }).concat(g.filter(function (t) { return t.ultra; })) : g;
        var n = browsing ? 4 : 6;
        put({ title: sz.name, sub: sz.w + ' × ' + sz.h, list: ordered.slice(0, n), all: ordered.length, size: sz.id, blank: sz, more: function () { setFilter(c, { size: sz.id }); } });
      });
    }
    pager('panel', host, blocks, { batch: BATCH.panel, first: first, card: function (t) { return card(c, t, ix); } });
    return list.length;
  }
  /* The category chips (both views): the size's counts, in season its category first, then the catalog's leading ones. */
  function catItems(ix, f) {
    var catCount = function (id) { return ix.templates.filter(function (t) { return (f.size === 'all' || t.size === f.size) && (id === 'signature' ? t.ultra : id === 'featured' ? !!t.feat : id === 'new' ? !!ST.newIds[t.id] : t.cats.indexOf(id) >= 0); }).length; };
    var season = activeSeason(ix);
    var lead = (season ? [season.cat] : []).concat(ix.lead || LEAD);
    var ordered = ix.cats.slice().sort(function (a, b) {
      var ia = lead.indexOf(a.id), ib = lead.indexOf(b.id);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    return [['all', 'For you'], ['new', 'New'], ['featured', 'Featured'], ['signature', 'Signature']].concat(ordered.map(function (x) { return [x.id, x.name]; }))
      .filter(function (x) { return x[0] === 'all' || catCount(x[0]) > 0 || f.cat === x[0]; })
      .map(function (x) { return { id: x[0], label: x[1], help: 'tpl-cat' }; });
  }
  /* Wedding → one tradition: [] unless the Wedding chip is on. */
  function tradItems(ix, f) {
    if (f.cat !== 'wedding' || !(ix.traditions || []).length) return [];
    var tradCount = function (id) { return ix.templates.filter(function (t) { return t.cats.indexOf('wedding') >= 0 && (f.size === 'all' || t.size === f.size) && t.trad === id; }).length; };
    return [{ id: 'all', label: 'All traditions', help: 'tpl-tradition' }].concat(ix.traditions.filter(function (x) { return tradCount(x.id) > 0; }).map(function (x) { return { id: x.id, label: x.name, count: tradCount(x.id), help: 'tpl-tradition' }; }));
  }
  function chipRow(host, items, o, cls) {
    var ch = LE.pk.chips(host, items, o);
    ch.el.classList.add('tpg-chips');
    if (cls) ch.el.classList.add(cls);
    [].forEach.call(ch.el.children, function (b) { b.classList.add('tpg-chip'); });
    return ch;
  }
  function revealPressed(row) {
    var on = row.querySelector('[aria-pressed="true"]');
    if (on) { var rr = on.getBoundingClientRect(), cr = row.getBoundingClientRect(); if (rr.right > cr.right - 24) row.scrollLeft += rr.right - cr.right + 40; }
  }
  /* "Choose a size": a page that slides over the gallery, sizes grouped as on the site, each with its template count. */
  function sizePage(c, ix, counts, again) {
    ST.sizeOpen = Date.now();   /* a module that loads meanwhile redraws the panel: the gallery opens this page again */
    LE.pk.drill(c.E && c.E.panelBody, {
      title: 'Choose a size', instant: !!again, onBack: function () { ST.sizeOpen = false; },
      render: function (page, api) {
        var groups = [];
        ix.sizes.forEach(function (s) {
          if (!counts[s.id]) return;
          var g = groups.filter(function (x) { return x.name === s.group; })[0];
          if (!g) groups.push(g = { name: s.group, items: [] });
          g.items.push(s);
        });
        groups.forEach(function (g) {
          var sec = LE.pk.section(page, { title: g.name });
          LE.pk.list(sec, g.items.map(function (s) {
            return {
              id: s.id, name: s.name, meta: s.w + ' × ' + s.h + ' · ' + counts[s.id], selected: ST.filter.size === s.id,
              thumb: '<span class="tpg-size-art">' + (U().sizeArt ? U().sizeArt(s.w, s.h, 28, 28) : '') + '</span>',
              onClick: function () { api.back(); setFilter(c, { size: s.id }); }
            };
          }));
        });
      }
    });
  }
  function U() { return (P && P._u) || {}; }
  /* A closed gallery is not kept alive by the pill's reference to it. */
  ((P._hooks = P._hooks || {})['panel-close'] = P._hooks['panel-close'] || []).push(function () { ST.sizeOpen = false; ST.view = null; ST.mem = null; stopPager('panel'); });
  /* "12 new templates": a publish that arrived while the gallery is open. The view under it is not redrawn; the pill opens "New". */
  function newText(n) { return n + ' new ' + (n === 1 ? 'template' : 'templates'); }
  function showPill() {
    var v = ST.view;
    if (!v || !v.holder.isConnected || ST.fresh < 1 || ST.filter.cat === 'new') return;
    var b = v.holder.querySelector('.tpg-new');
    if (!b) {
      b = el('<button type="button" class="tpg-new" data-le-help="tpl-new"></button>');
      b.onclick = function () { setFilter(v.c, { cat: 'new', size: 'all', q: '' }); };
      v.holder.insertBefore(b, v.holder.firstChild);
    }
    b.textContent = newText(ST.fresh);
    b.setAttribute('aria-label', newText(ST.fresh) + ': show them');
    var live = v.holder.querySelector('.tpg-live');
    if (live) live.textContent = newText(ST.fresh) + ' added';
  }
  if (catalog()) catalog().on(function (ev) {
    var ix;
    try { ix = normalize(ev.data); } catch (e) { return; }
    noteNews(ev.news);
    ev.added.forEach(function (id) { if (ID.test(id)) ST.newIds[id] = 1; });
    ST.index = Promise.resolve(ix);
    ST.fresh += ev.added.length;
    showPill();
  });
  P._gallery = function (c, body, o, st) {
    var pk = LE.pk;
    var wrap = el('<div class="tpg" aria-busy="true"><div class="tpg-out"><span class="skel skel-cards"></span></div></div>');
    body.appendChild(wrap);
    st = st || pk.sticky(body);
    var holder = el('<div class="tpg-top"><span class="tpg-live" role="status" aria-live="polite"></span></div>');
    st.appendChild(holder);
    ST.view = { c: c, holder: holder };
    loadIndex().then(function (ix) {
      if (!wrap.isConnected) return;
      /* Drawn from what is stored; a newer catalog, if any, arrives behind it. */
      if (catalog()) catalog().refresh({ reason: 'panel' }).catch(function () {});
      wrap.removeAttribute('aria-busy');
      var out = wrap.querySelector('.tpg-out');
      linkFilter(ix);
      var f = ST.filter;
      var live = holder.querySelector('.tpg-live');
      var srow = el('<div class="tpg-searchrow"></div>');
      holder.appendChild(srow);
      var sf = pk.search(srow, { placeholder: 'Search ' + ix.count + ' templates', label: 'Search templates', help: 'tpl-search', value: f.q, onInput: function (v) {
        v = v.slice(0, 60);
        if (v === f.q) return;
        f.q = v;
        ST.mem = null;
        var n = renderResults(c, out, ix);
        if (body.scrollTop) body.scrollTop = 0;
        live.textContent = v ? resultText(n, f) : '';
      } });
      sf.el.classList.add('tpg-search');
      /* The same gallery, full screen: the search and filters carry over both ways. */
      var full = el('<button type="button" class="sx-iconbtn tpg-full" data-le-help="tpl-full" data-le-help-at="none" aria-haspopup="dialog" aria-label="Open the full-screen template gallery" title="See every template in a large gallery, with the same search">' + EXPAND + '<span>Gallery</span></button>');
      full.onclick = function () { openFull(c); };
      srow.appendChild(full);
      var counts = {};
      ix.templates.forEach(function (t) { counts[t.size] = (counts[t.size] || 0) + 1; });
      /* One chip row: the size first (an × while one is chosen), then the categories. In season, its category leads. */
      var row = el('<div class="tpg-chiprow"></div>');
      var sz = f.size !== 'all' ? ix.byId[f.size] : null;
      var sb = el('<button type="button" class="pk-chip tpg-size" data-le-help="tpl-size" aria-pressed="' + !!sz + '"></button>');
      sb.appendChild(document.createTextNode(sz ? sz.name : 'All sizes'));
      /* The glyph is drawn by CSS (data-x), so the chip's text is the size's name alone; its name is the aria-label. */
      sb.appendChild(el('<span class="tpg-size-x" aria-hidden="true" data-x="' + (sz ? '×' : '▾') + '"></span>'));
      sb.setAttribute('aria-label', sz ? sz.name + ': show all sizes' : 'Any size: choose a size');
      sb.onclick = function () { if (sz) setFilter(c, { size: 'all' }); else sizePage(c, ix, counts); };
      row.appendChild(sb);
      var chips = chipRow(row, catItems(ix, f), { value: f.cat, label: 'Category', onChange: function (id) { setFilter(c, { cat: id }); } });
      holder.appendChild(row);
      var trads = tradItems(ix, f);
      if (trads.length) chipRow(holder, trads, { value: f.trad || 'all', label: 'Tradition', onChange: function (id) { setFilter(c, { trad: id }); } }, 'tpg-trads');
      /* Redrawn under the same filters (a module that loaded, the catalog): as many cards as before, at the same place. */
      var mem = ST.mem && ST.mem.sig === sig(f) ? ST.mem : null;
      renderResults(c, out, ix, mem ? mem.n : 0);
      if (mem) body.scrollTop = mem.top;
      showPill();
      if (ST.sizeOpen && f.size === 'all' && Date.now() - ST.sizeOpen < 15000) sizePage(c, ix, counts, true);
      else ST.sizeOpen = false;
      revealPressed(chips.el);
      pk.refresh(body);
    }, function () {
      if (!wrap.isConnected) return;
      wrap.removeAttribute('aria-busy');
      var out = wrap.querySelector('.tpg-out');
      out.innerHTML = '';
      pk.empty(out, { title: 'Templates did not download', text: 'Check your connection and open Design again. Your design is safe.', action: { label: 'Try again', onClick: function () { c.renderPanel(true); } } });
    });
  };
  /* Where the panel's list is, so a redraw under the same filters comes back to it (scroll does not bubble: listen in capture). */
  document.addEventListener('scroll', function (e) {
    var t = e.target, p = pagers.panel;
    if (!t || t.id !== 'sx-panel-body' || !p || !ST.view || !ST.view.holder.isConnected) return;
    ST.mem = { sig: sig(ST.filter), top: t.scrollTop, n: p.shown() };
  }, { capture: true, passive: true });

  /* ---------- The full-screen gallery ----------
     One large grid of every template that matches, drawn a batch at a time like the panel, with its own search field (the
     same words, aliases and synonyms: matches()), the size and the category chips. The filters are ST.filter, shared with
     the panel both ways. Esc clears the search, then closes; "/" goes to the search; Tab stays inside. Choosing a template
     steps the gallery aside for the "Use this template" choice; Cancel brings it back where it was. */
  var FULL = null;
  function reduced() { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function coarse() { try { return matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } }
  function typing(t) { return t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable); }
  function openFull(c) {
    c = c || window.LEStudio;
    if (FULL) { FULL.input.focus(); return FULL; }
    var pk = LE.pk;
    var back = document.activeElement;
    var node = el('<div class="sx-modal tpgx" role="dialog" aria-modal="true" aria-labelledby="tpgx-title">' +
      '<div class="tpgx-sheet">' +
        '<header class="tpgx-head"><div class="tpgx-title"><h2 id="tpgx-title">Templates</h2><span class="tpgx-count" aria-hidden="true"></span></div>' +
          '<div class="tpgx-search-slot"></div>' +
          '<button type="button" class="sx-iconbtn tpgx-close has-label" aria-label="Close the template gallery" title="Close the template gallery">' + (c && c.ic ? c.ic('x') : '×') + '<span>Close</span></button></header>' +
        '<div class="tpgx-filters"></div>' +
        '<div class="tpgx-body"><div class="tpgx-grid"></div></div>' +
        '<span class="tpgx-live" role="status" aria-live="polite" aria-atomic="true"></span>' +
      '</div></div>');
    document.body.appendChild(node);
    var filters = node.querySelector('.tpgx-filters'), scroller = node.querySelector('.tpgx-body'), out = node.querySelector('.tpgx-grid');
    var countEl = node.querySelector('.tpgx-count'), live = node.querySelector('.tpgx-live');
    var ix = null, liveT = 0, opened = sig(ST.filter);
    var sf = pk.search(node.querySelector('.tpgx-search-slot'), { placeholder: 'Search templates', label: 'Search templates', value: ST.filter.q, debounce: 160, onInput: function (v) {
      v = v.slice(0, 60);
      if (v === ST.filter.q) return;
      ST.filter.q = v;
      ST.mem = null;
      draw(true, true);
    } });
    sf.el.classList.add('tpgx-search');
    for (var k = 0; k < 12; k++) out.appendChild(el('<span class="tpgx-ph" aria-hidden="true"><span class="skel"></span></span>'));
    function syncInput() {
      if (sf.input.value.trim() === (ST.filter.q || '')) return;
      sf.input.value = ST.filter.q || '';
      sf.el.classList.toggle('has-value', !!sf.input.value);
    }
    function set(o) {
      Object.assign(ST.filter, o);
      if (ST.filter.cat === 'new') ST.fresh = 0;
      ST.mem = null;
      syncInput();
      draw(true);
    }
    function use(t, b) {
      var top = scroller.scrollTop;
      b.classList.add('is-busy');
      node.hidden = true;   /* the choice and the editor show; nothing in the gallery is lost */
      apply(c, t.id).then(function (r) {
        b.classList.remove('is-busy');
        if (FULL !== api) return;
        if (r) { close(true); return; }
        node.hidden = false;
        scroller.scrollTop = top;
        try { b.focus({ preventScroll: true }); } catch (e) {}
      });
    }
    function drawFilters() {
      var f = ST.filter;
      var had = filters.contains(document.activeElement) ? (document.activeElement.getAttribute('data-id') || (document.activeElement.tagName === 'SELECT' ? 'select' : '')) : '';
      filters.innerHTML = '';
      var row = el('<div class="tpg-chiprow tpgx-chiprow"></div>');
      var lab = el('<label class="tpgx-size"><span class="tpgx-size-l">Size</span></label>');
      var sel = document.createElement('select');
      sel.setAttribute('aria-label', 'Template size');
      sel.setAttribute('data-le-help', 'tpl-size');
      sel.setAttribute('data-le-help-at', 'none');
      var counts = {};
      ix.templates.forEach(function (t) { counts[t.size] = (counts[t.size] || 0) + 1; });
      var opt = function (host, v, text) { var x = document.createElement('option'); x.value = v; x.textContent = text; host.appendChild(x); return x; };
      opt(sel, 'all', 'All sizes');
      var groups = {};
      ix.sizes.forEach(function (s) {
        if (!counts[s.id]) return;
        var g = groups[s.group];
        if (!g) { g = groups[s.group] = document.createElement('optgroup'); g.label = s.group || 'Sizes'; sel.appendChild(g); }
        opt(g, s.id, s.name + ' · ' + s.w + ' × ' + s.h + ' · ' + counts[s.id]);
      });
      sel.value = ix.byId[f.size] ? f.size : 'all';
      sel.onchange = function () { set({ size: sel.value }); };
      lab.appendChild(sel);
      row.appendChild(lab);
      var chips = chipRow(row, catItems(ix, f), { value: f.cat, label: 'Category', onChange: function (id) { set({ cat: id }); } });
      filters.appendChild(row);
      var trads = tradItems(ix, f);
      if (trads.length) chipRow(filters, trads, { value: f.trad || 'all', label: 'Tradition', onChange: function (id) { set({ trad: id }); } }, 'tpg-trads');
      revealPressed(chips.el);
      if (had) { var again = had === 'select' ? sel : filters.querySelector('[data-id="' + had.replace(/[^a-z0-9-]/g, '') + '"]'); if (again) again.focus({ preventScroll: true }); }
    }
    /* keepFilters: a new search word changes the list, not the chips (and keeps focus in the field). */
    function draw(resetScroll, keepFilters) {
      if (!ix) return;
      var f = ST.filter;
      if (!keepFilters) drawFilters();
      stopPager('full');
      out.innerHTML = '';
      var list = filtered(ix, f);
      /* browsing: the featured ranking leads, then the gallery's own order */
      if (f.cat === 'all' && !f.q) { var ft = featured(list), seen = {}; ft.forEach(function (t) { seen[t.id] = 1; }); list = ft.concat(list.filter(function (t) { return !seen[t.id]; })); }
      if (f.q && f.size === 'all') { var rank = {}; sizesFirst(ix.sizes, f.q).forEach(function (s, i) { rank[s.id] = i; }); var order = sizesFirst(ix.sizes, f.q); if (order !== ix.sizes && order[0] !== ix.sizes[0]) list = list.slice().sort(function (a, b) { return rank[a.size] - rank[b.size]; }); }
      if (resetScroll) scroller.scrollTop = 0;
      countEl.textContent = resultText(list.length, f);
      out.classList.toggle('is-empty', !list.length);
      if (!list.length) emptyInto(out, ix, f, set);
      else pager('full', out, [{ list: list, open: function () { return out; } }], { batch: BATCH.full, root: scroller, reach: 400, card: function (t) { return card(c, t, ix, use); } });
      clearTimeout(liveT);
      liveT = setTimeout(function () { live.textContent = resultText(list.length, f); }, 350);
    }
    function focusables() {
      return [].filter.call(node.querySelectorAll('button, input, select, [href], [tabindex]'), function (n) { return !n.disabled && n.tabIndex >= 0 && n.getClientRects().length; });
    }
    function onKey(e) {
      if (FULL !== api || node.hidden) return;
      if (document.querySelector('.pk-pop.is-on, .le-help-modal')) return;   /* a help popover or dialog above has the keys */
      var t = e.target;
      if (e.key === 'Escape') {
        if (e.defaultPrevented) return;   /* the panel kit's Esc already cleared the search */
        e.preventDefault(); e.stopPropagation();
        if (t === sf.input && sf.input.value) { sf.input.value = ''; sf.el.classList.remove('has-value'); sf.input.dispatchEvent(new Event('input', { bubbles: true })); return; }
        close();
        return;
      }
      if (e.key === '/' && !typing(t) && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); e.stopPropagation(); sf.input.focus(); sf.input.select(); return; }
      if (e.key === 'Tab') {
        var list = focusables();
        if (!list.length) return;
        var i = list.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); list[list.length - 1].focus(); }
        else if (!e.shiftKey && (i < 0 || i === list.length - 1)) { e.preventDefault(); list[0].focus(); }
        return;
      }
      if (!node.contains(t)) e.stopPropagation();   /* the editor under the gallery does not act on keys meant for it */
    }
    /* keys inside the gallery stay inside: the studio's shortcuts listen on the window */
    node.addEventListener('keydown', function (e) { e.stopPropagation(); });
    node.addEventListener('mousedown', function (e) { if (e.target === node) close(); });
    node.querySelector('.tpgx-close').onclick = function () { close(); };
    /* a phone: a sheet with a grip that follows the finger (le-motion.js) */
    if (LE.motion && LE.motion.tall) LE.motion.tall(node.querySelector('.tpgx-sheet'), { head: node.querySelector('.tpgx-head'), on: function () { return FULL === api; }, close: function () { close(); } });
    function close(applied) {
      if (FULL !== api) return;
      FULL = null;
      window.removeEventListener('keydown', onKey, true);
      clearTimeout(liveT);
      stopPager('full');
      node.classList.remove('is-on');
      document.documentElement.classList.remove('tpgx-locked');
      setTimeout(function () { node.remove(); }, reduced() ? 0 : 180);
      /* the panel shows what the gallery was showing */
      var panel = ST.view && ST.view.holder.isConnected;
      if (panel && sig(ST.filter) !== opened) c.renderPanel(true);
      if (applied) return;
      /* after the panel's redraw (it draws once the list is in hand) */
      loadIndex().then(function () {
        var to = back && back.isConnected ? back : panel ? document.querySelector('#sx-panel-body .tpg-full') : null;
        if (to) try { to.focus({ preventScroll: true }); } catch (e) {}
      }, function () {});
    }
    var api = { node: node, input: sf.input, close: function () { close(); }, redraw: function () { syncInput(); draw(true); } };
    FULL = api;
    window.addEventListener('keydown', onKey, true);
    document.documentElement.classList.add('tpgx-locked');
    requestAnimationFrame(function () { node.classList.add('is-on'); });
    setTimeout(function () { if (FULL === api) (coarse() ? node.querySelector('.tpgx-close') : sf.input).focus(); }, 40);
    loadIndex().then(function (x) {
      if (FULL !== api) return;
      ix = x;
      if (catalog()) catalog().refresh({ reason: 'panel' }).catch(function () {});
      linkFilter(ix);
      syncInput();
      sf.input.placeholder = 'Search ' + ix.count + ' templates';
      draw(false);
    }, function () {
      if (FULL !== api) return;
      out.innerHTML = '';
      out.classList.add('is-empty');
      pk.empty(out, { title: 'Templates did not download', text: 'Check your connection and try again. Your design is safe.', action: { label: 'Try again', onClick: function () { close(); openFull(c); } } });
    });
    return api;
  }
  var EXPAND = '<svg class="sx-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg>';

  /* For agents, tests and scripts/render-template-previews.js. */
  LE.templates = {
    index: loadIndex, load: loadDesign, parse: parse, render: render, stockUrl: stockUrl,
    catalog: function () { return catalog() ? catalog().state() : { version: null, source: 'index.json' }; },
    apply: function (id, mode) { return apply(window.LEStudio, id, mode); },
    filter: function (o) { if (o) setFilter(window.LEStudio, o); return Object.assign({}, ST.filter); },
    /* The full-screen gallery; paging: how many cards each view draws per batch, and what is drawn now. */
    openGallery: function () { return !!openFull(window.LEStudio); },
    closeGallery: function () { if (FULL) FULL.close(); },
    paging: function () {
      var s = function (k) { var p = pagers[k]; return p ? { shown: p.shown(), total: p.total, done: p.done() } : null; };
      return { batch: Object.assign({}, BATCH), panel: s('panel'), full: s('full'), open: !!FULL, lowMemory: LOWMEM };
    }
  };
})();

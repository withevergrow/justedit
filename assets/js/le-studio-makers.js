/* JustEdit: quick makers in the studio (gallery, forms, live preview, edit details, ?make= links). */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var H = P._hooks = P._hooks || {};
  (window.LE_SUPPORT_DEFS = window.LE_SUPPORT_DEFS || []).push({ id: 'makers', name: 'Quick makers', needs: [], wants: [] });
  if (!LE || !LE.makers) return;
  var M = LE.makers;

  var ST = { q: '', cat: '', thumbs: {}, thumbJobs: {}, noStatic: {}, samples: {}, form: null };
  function root() { var r = document.documentElement.getAttribute('data-root') || ''; if (r && r.charAt(r.length - 1) !== '/') r += '/'; return r; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  /* A maker's name inside a sentence: "Invitation with QR" reads "invitation with QR". Only the first letter of each plain
     word drops; acronyms and names in capitals (QR, CV, ID, Wi-Fi) stay as written. */
  function lowerName(n) { return String(n || '').split(' ').map(function (w) { return /^[A-Z][a-z]/.test(w) && !/^Wi-Fi$/.test(w) ? w.charAt(0).toLowerCase() + w.slice(1) : w; }).join(' '); }
  /* An "i" badge never sits on a button corner or over a label: on a button it follows the bold title if there is one,
     else the button stays quiet (a pause, ? or F1 still explains it). Applied to everything built here. */
  function tame(n) {
    if (!n || n.nodeType !== 1) return n;
    var list = [].slice.call(n.querySelectorAll('[data-le-help]'));
    if (n.hasAttribute('data-le-help')) list.unshift(n);
    list.forEach(function (h) {
      if (h.hasAttribute('data-le-help-at')) return;
      if (/^(BUTTON|A|SUMMARY)$/.test(h.tagName) || h.getAttribute('role') === 'button') h.setAttribute('data-le-help-at', h.querySelector('b, strong') ? 'inline' : 'none');
    });
    return n;
  }
  function el(html) { var t = document.createElement('template'); t.innerHTML = String(html).trim(); return tame(t.content.firstChild); }
  /* A short help-centre clip for the first screen of a maker (fetched only when opened). */
  var CLIPS = { certificate: ['quick-makers', 'certificate'], calendar: ['print-makers', 'calendar-and-planner'], movieposter: ['print-makers', 'movie-poster'] };
  function makerClip(m) {
    var k = CLIPS[m.id] || ['quick-makers', 'quick-makers'], label = 'Watch how it works', rootp = (document.documentElement.getAttribute('data-root') || '../').replace(/\/?$/, '/');
    var d = el('<details class="mk-clip" data-clip="' + k[0] + '/' + k[1] + '"><summary>' + label + '</summary></details>');
    d.addEventListener('toggle', function () {
      if (!d.open || d.querySelector('video')) return;
      var base = rootp + 'assets/media/help/' + k[0] + '/' + k[1], calm = false;
      try { calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
      var v = document.createElement('video');
      v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'metadata'; v.controls = calm;
      v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-label', label);
      v.innerHTML = '<source src="' + base + '.webm" type="video/webm"><source src="' + base + '.mp4" type="video/mp4">';
      d.appendChild(v);
      if (!calm) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
    });
    return d;
  }
  /* Certificates and worksheets are for teachers: no business card, switcher or profile prompt in them. */
  function schoolMaker(m) { return !!m && /^(certificate|worksheet|worksheets|reportcard|award|awards)$/.test(m.id); }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }

  /* ---------- Images: the person's photos (studio memory) and sample photos (served with the app) ---------- */
  function sampleFile(id) { return root() + 'assets/photos/collage/' + id.slice(7).replace(/[^\w-]/g, '') + '.jpg'; }
  function loadSample(id) {
    if (ST.samples[id]) return ST.samples[id];
    ST.samples[id] = fetch(sampleFile(id)).then(function (r) { if (!r.ok) throw new Error('missing'); return r.blob(); })
      .then(function (b) { return createImageBitmap(b); })
      .then(function (bm) { var c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; c.getContext('2d').drawImage(bm, 0, 0); if (bm.close) bm.close(); return c; })
      .catch(function () { delete ST.samples[id]; return null; });
    return ST.samples[id];
  }
  /* Generated stock photos, "stock:<category>" or "stock:<category>#<n>" (brief contract: LE.stockLocal, loaded on
     demand). Without that library the category falls back to a photo of the bundled pool, so a sample always draws.
     Photo values may be "stock:<category>", "stock:<category>#<n>" or "stock:<category>.<n>". */
  var STOCK_FALLBACK = { portrait: 'people-03', people: 'people-07', product: 'still-02', fashion: 'people-05', food: 'still-01', drinks: 'still-03', interiors: 'arch-02',
    architecture: 'arch-01', real: 'arch-03', travel: 'travel-08', nature: 'garden-02', wellness: 'soft-01', events: 'people-08', wedding: 'soft-02', kids: 'people-06',
    education: 'books-01', business: 'screen-01', abstract: 'sky-02', texture: 'paper-01', luxury: 'still-04', seasonal: 'garden-05', automotive: 'street-02', pets: 'people-04' };
  function stockFallback(id) {
    var cat = id.slice(6).split(/[#.]/)[0], head = cat.split('-')[0];
    return STOCK_FALLBACK[head] || 'travel-08';
  }
  function stockUrl(id) {
    var src = id.replace(/^stock:([\w-]+)\.(\d+)$/, 'stock:$1#$2');  /* stock:cat.n is the same as stock:cat#n */
    var lib = LE.stockLocal ? Promise.resolve(LE.stockLocal) : (LE.lazy ? LE.lazy(root() + 'assets/js/le-stock-local.js').then(function () { return LE.stockLocal; }, function () { return null; }) : Promise.resolve(null));
    return lib.then(function (S) {
      if (!S || !S.resolve) return null;
      return Promise.resolve(S.load ? S.load() : null).then(function () { return S.resolve(src); });
    }).then(function (r) {
      var f = typeof r === 'string' ? r : r && (r.url || r.src || r.file);
      if (!f) return null;
      return /^(https?:|blob:|data:|\/)/.test(f) ? f : root() + String(f).replace(/^\.?\//, '');
    }).catch(function () { return null; }).then(function (u) { return u || sampleFile('sample:' + stockFallback(id)); });
  }
  function loadStock(id) {
    if (ST.samples[id]) return ST.samples[id];
    ST.samples[id] = stockUrl(id).then(function (u) { return fetch(u); }).then(function (r) { if (!r.ok) throw new Error('missing'); return r.blob(); })
      .then(function (b) { return createImageBitmap(b); })
      .then(function (bm) { var c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; c.getContext('2d').drawImage(bm, 0, 0); if (bm.close) bm.close(); return c; })
      .catch(function () { delete ST.samples[id]; return null; });
    return ST.samples[id];
  }
  function photoIds(m, values) {
    var out = [];
    m.inputs.forEach(function (inp) {
      var v = values[inp.key];
      if (inp.type === 'photo' && v) out.push(v);
      if (inp.type === 'photos' && Array.isArray(v)) v.forEach(function (x) { if (x) out.push(x); });
    });
    return out;
  }
  /* ---------- Business profile (assets/js/le-profile.js, loaded when a form opens) and "Your brand" ---------- */
  var PROFILE_LOGO = 'profile:logo';
  function profileReady() {
    if (LE.profile && LE.profile.__real) return Promise.resolve(LE.profile);
    var job = LE.modules && LE.modules.has && LE.modules.has('profile') ? LE.modules.need('profile') : (LE.lazy ? LE.lazy(root() + 'assets/js/le-profile.js') : Promise.reject(new Error('no loader')));
    return Promise.resolve(job).then(function () { return LE.profile && LE.profile.__real ? LE.profile : null; }, function () { return null; });
  }
  /* The brand for "Your brand": the studio's Brand kit (colours and fonts), else the profile's two colours. */
  function brandNow() {
    var kitJob = LE.project && LE.project.brandKit ? Promise.resolve(LE.project.brandKit()).catch(function () { return null; }) : Promise.resolve(null);
    return Promise.all([kitJob, profileReady()]).then(function (r) {
      var kit = r[0], prof = r[1] ? r[1].get() : null;
      return { brand: M.brandOf ? M.brandOf(kit, prof) : null, kit: !!(kit && kit.colors && kit.colors.length) };
    });
  }
  var BRAND_ALL = 'le-makers-brand-all';
  function brandAllPref(v) {
    try { if (v != null) localStorage.setItem(BRAND_ALL, v ? '1' : '0'); return localStorage.getItem(BRAND_ALL) === '1'; } catch (e) { return !!v; }
  }

  /* ---------- Guided form and full form (docs/MAKERS.md "Guided form and full form") ----------
     The mode is remembered per maker (and the last choice for makers not opened yet): 'wizard' or 'full'. */
  var MODE_KEY = 'le-makers-mode';
  function modePrefs() {
    try { var o = JSON.parse(localStorage.getItem(MODE_KEY) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; }
  }
  function modeOf(id) { var v = modePrefs()[id]; return v === 'wizard' || v === 'full' ? v : ''; }
  function rememberMode(id, mode) {
    try {
      var p = modePrefs(), keys = Object.keys(p);
      if (keys.length > 120) keys.slice(0, keys.length - 120).forEach(function (k) { if (k !== '*') delete p[k]; });
      p[id] = mode; p['*'] = mode;
      localStorage.setItem(MODE_KEY, JSON.stringify(p));
    } catch (e) {}
  }
  /* The person's last values for a maker: the business profile keeps them per business when it can
     (LE.profile.recent / remember), else this device keeps them under le-makers-recent. Photos are left out (their ids
     belong to one design), and so are values still equal to the sample or filled from the profile. */
  var RECENT_KEY = 'le-makers-recent';
  function plainValues(r) {
    if (Array.isArray(r)) r = r[0];
    if (r && typeof r === 'object' && r.values && typeof r.values === 'object') r = r.values;
    else if (r && typeof r === 'object' && r.data && typeof r.data === 'object') r = r.data;
    return r && typeof r === 'object' && !Array.isArray(r) ? r : null;
  }
  function localRecent() { try { var o = JSON.parse(localStorage.getItem(RECENT_KEY) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } }
  function recentOf(id) {
    var Pf = LE.profile, job = null;
    try { if (Pf && typeof Pf.recent === 'function') job = Pf.recent('maker.' + id); } catch (e) { job = null; }
    return Promise.resolve(job).catch(function () { return null; }).then(function (r) {
      var v = plainValues(r);
      if (v) return v;
      var mine = localRecent()[id];
      return mine ? plainValues(mine) : null;
    });
  }
  /* The values the person typed themselves and the maker accepts (a half-typed date or link is left out). */
  function typedOnly(F) {
    var out = {}, bad = {};
    (M.validate(F.m.id, clone(F.values)).errors || []).forEach(function (e) { if (!e.required) bad[e.key] = 1; });
    Object.keys(F.typed || {}).forEach(function (k) { if (!bad[k] && F.values[k] !== undefined) out[k] = F.values[k]; });
    return out;
  }
  function rememberValues(F, vals) {
    var m = F.m, out = {}, n = 0;
    m.inputs.forEach(function (inp) {
      var k = inp.key, v = vals[k];
      if (v == null || v === '' || (Array.isArray(v) && !v.length)) return;
      if (inp.type === 'photo' || inp.type === 'photos') return;
      if (F.from && F.from[k]) return;
      if (F.sample && Object.prototype.hasOwnProperty.call(F.sample, k) && JSON.stringify(F.sample[k]) === JSON.stringify(v)) return;
      if (JSON.stringify(v).length > 20000) return;
      out[k] = clone(v); n++;
    });
    if (!n) return;
    try { if (LE.profile && typeof LE.profile.remember === 'function' && LE.profile.remember('maker.' + m.id, out) !== false) return; } catch (e) {}
    try {
      var all = localRecent();
      all[m.id] = { values: out, at: Date.now() };
      var ids = Object.keys(all).sort(function (a, b) { return ((all[b] && all[b].at) || 0) - ((all[a] && all[a].at) || 0); });
      ids.slice(30).forEach(function (k) { delete all[k]; });
      localStorage.setItem(RECENT_KEY, JSON.stringify(all));
    } catch (e) {}
  }
  /* What the business needs (LE.profile.needs(key, ctx) → 'required' | 'suggested' | 'hidden'), when the profile can say. */
  function needsFn(Pf) {
    return Pf && typeof Pf.needs === 'function' ? function (k, ctx) { return Pf.needs(k, ctx); } : null;
  }
  function inputOf(m, key) { return m.inputs.filter(function (i) { return i.key === key; })[0] || null; }
  function sameVal(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  /* A value still exactly the maker's sample, not typed, not from the profile or the last make. */
  function isSample(F, k) {
    return !F.typed[k] && !(F.from && F.from[k]) && !F.prev[k] && Object.prototype.hasOwnProperty.call(F.sample, k) && F.values[k] != null && sameVal(F.values[k], F.sample[k]);
  }
  var CLEARABLE = { text: 1, longtext: 1, list: 1, table: 1, photo: 1, photos: 1, date: 1 };
  function sampleKeys(F) { return F.m.inputs.filter(function (i) { return CLEARABLE[i.type] && isSample(F, i.key); }).map(function (i) { return i.key; }); }
  /* Importance and the guided steps, again whenever the profile (and so what the business needs) changes. Hidden
     inputs that still show the sample are emptied, so the design never shows a part the form does not. */
  function plan(F) {
    F.meta = M.inputMeta ? M.inputMeta(F.m, { needs: needsFn(F.profile || null) }) : F.m.inputs.map(function (i) { return { key: i.key, input: i, priority: 'essential', hidden: false }; });
    F.plan = M.wizardPlan ? M.wizardPlan(F.m, { meta: F.meta }) : { steps: [{ id: 'look', keys: [], title: 'Pick a look', sub: '', look: true }], keys: [] };
    F.meta.forEach(function (x) { if (x.hidden && isSample(F, x.key)) delete F.values[x.key]; });
    if (F.wiz && F.wiz.i >= F.plan.steps.length) F.wiz.i = F.plan.steps.length - 1;
  }

  function images(c, m, values) {
    var ids = photoIds(m, values), map = {};
    return Promise.all(ids.map(function (id) {
      if (id === PROFILE_LOGO) return (LE.profile && LE.profile.logoCanvas ? LE.profile.logoCanvas() : Promise.resolve(null)).then(function (cv) { if (cv) map[id] = cv; });
      if (/^sample:/.test(id)) return loadSample(id).then(function (cv) { if (cv) map[id] = cv; });
      if (/^stock:/.test(id)) return loadStock(id).then(function (cv) { if (cv) map[id] = cv; });
      var mem = c && c.mem && c.mem[id];
      if (mem && mem.canvas) { map[id] = mem.canvas; return null; }
      if (!c || !LE.project || !LE.project.assetRecord) return null;
      return LE.project.assetRecord(id).then(function (rec) { return rec && rec.blob ? createImageBitmap(rec.blob) : null; }).then(function (bm) {
        if (!bm) return;
        var cv = document.createElement('canvas'); cv.width = bm.width; cv.height = bm.height; cv.getContext('2d').drawImage(bm, 0, 0);
        map[id] = cv;
      }).catch(function () {});
    })).then(function () { return map; });
  }
  /* File names of the photos, so a maker can match photos to rows by name (sample:x → x.jpg). */
  function namesOf(c, m, values) {
    var out = {};
    photoIds(m, values).forEach(function (id) {
      if (id === PROFILE_LOGO) { out[id] = 'logo.png'; return; }
      if (/^sample:/.test(id)) { out[id] = id.slice(7) + '.jpg'; return; }
      if (/^stock:/.test(id)) { out[id] = id.slice(6).replace(/[^\w-]/g, '-') + '.webp'; return; }
      var meta = (c && c.mem && c.mem[id] && c.mem[id].meta) || (c && c.S && c.S.project && c.S.project.assets && c.S.project.assets[id]);
      if (meta && meta.name) out[id] = String(meta.name).slice(0, 120);
    });
    return out;
  }
  /* Sample photos become real assets of the design when it is made. */
  function ingestSamples(c, m, values) {
    var out = clone(values), jobs = [];
    m.inputs.forEach(function (inp) {
      function one(id) {
        /* The profile's logo becomes an ordinary asset of the design, like a photo the person added. */
        if (id === PROFILE_LOGO) {
          var lf = LE.profile && LE.profile.logoFile ? LE.profile.logoFile() : null;
          return lf ? c.ingest(lf).then(function (meta) { return meta.id; }).catch(function () { return ''; }) : Promise.resolve('');
        }
        var stock = /^stock:/.test(id || '');
        if (!stock && !/^sample:/.test(id || '')) return Promise.resolve(id);
        return (stock ? stockUrl(id) : Promise.resolve(sampleFile(id))).then(function (u) { return fetch(u); }).then(function (r) { return r.blob(); }).then(function (b) {
          return c.ingest(new File([b], stock ? id.slice(6).replace(/[^\w-]/g, '-') + (/webp/.test(b.type) ? '.webp' : '.jpg') : id.slice(7) + '.jpg', { type: b.type || 'image/jpeg' }));
        }).then(function (meta) { return meta.id; }).catch(function () { return ''; });
      }
      if (inp.type === 'photo' && out[inp.key]) jobs.push(one(out[inp.key]).then(function (id) { if (id) out[inp.key] = id; else delete out[inp.key]; }));
      if (inp.type === 'photos' && Array.isArray(out[inp.key])) jobs.push(Promise.all(out[inp.key].map(one)).then(function (ids) { out[inp.key] = ids.filter(Boolean); }));
    });
    return Promise.all(jobs).then(function () { return out; });
  }

  /* A detached scene normalises a built page into exactly what LE.Scene stores. */
  function normalize(doc) {
    var host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-10000px;top:0;width:32px;height:32px;';
    document.body.appendChild(host);
    var sc = new LE.Scene({ el: host, width: doc.width, height: doc.height });
    sc.load(doc);
    var out = sc.toJSON();
    sc.destroy();
    host.remove();
    return out;
  }

  /* ---------- Gallery ---------- */
  /* Ready-made card pictures (assets/img/makers/<id>.webp) and names, written by scripts/maker-thumbs.js: a card draws
     at once, without its maker's code, fonts and sample photos (the start screen's row used to download all of them).
     A maker missing here, or a picture that does not load, is drawn live as before. Each entry is [picture hash, name,
     source hash of the maker's file and the helpers it reads]: tests/makers.test.js fails when a maker changed since its
     picture was drawn (run node scripts/maker-thumbs.js --only=<id>). */
  /* thumbs:start */
  var THUMBS = {
    "albumcover": ["648c16b3","Album cover","426898d6"],
    "appshots": ["5be15d99","App store screenshots","0ffb0fd9"],
    "beautify": ["41bf4c6f","Screenshot beautifier","4b9ec203"],
    "businesscard": ["d8711ba9","Business card","c9e129d4"],
    "calendar": ["65689e4f","Calendar and planner","856960e2"],
    "catalogue": ["a3eb7045","Catalogue, price list or menu","8a374143"],
    "certificate": ["62ef1ff1","Certificate","20f99c6c"],
    "chart": ["22cd10fc","Chore and reward chart","dcac0c96"],
    "chartposter": ["664a6587","Chart poster","2d3c84a8"],
    "eventkit": ["9488f4d6","Event kit","3d066303"],
    "film": ["e652daac","Film camera","039cef1e"],
    "flyer": ["19d7e528","Flyer","d6f16374"],
    "frontpage": ["43174910","Newspaper front page","28581317"],
    "greetingcard": ["cbdd021f","Greeting card","228d3465"],
    "idbadge": ["f6b5a104","ID badge","f832b980"],
    "labels": ["67ccd422","Labels and gift tags","5e6eec4f"],
    "letterhead": ["1cc19bae","Letterhead","c1635fbc"],
    "linkcard": ["f9e36432","Link card and banner","119c6dfb"],
    "loyaltycard": ["aba43f88","Loyalty card","10ed7fca"],
    "menu": ["14276c35","Menu and price list","1972f6f6"],
    "milestone": ["7f4ecf5a","Milestone card","958511ec"],
    "movieposter": ["7c628216","Movie poster","643b1c0c"],
    "palette": ["a892db1e","Palette poster","0bf092f7"],
    "paycounter": ["a3421101","Shop payment display","9a318797"],
    "payposter": ["f0ea96ff","Scan to pay","5a594333"],
    "photobook": ["02b44729","Photo book","5512abd5"],
    "photobooth": ["5531e2e5","Photobooth strip","89ea75e8"],
    "qrinvite": ["d7768b6e","Invitation with QR","1fd05259"],
    "quote": ["6c5a09b8","Quote card","2e9d09fc"],
    "recap": ["84bc541d","Recap collage","2aceacf0"],
    "receipt": ["a429f145","Receipt list","19db7729"],
    "resume": ["70725417","CV on one page","1571cb90"],
    "review": ["f98a71d6","Review card","d461bf62"],
    "stickers": ["397f05a9","Sticker sheet","fb1a6ce5"],
    "ticket": ["36cbd5d3","Event ticket","25e36741"],
    "voucher": ["26ad9cae","Gift voucher","e72c371a"],
    "weddingsuite": ["8716d67c","Wedding suite","63ddde84"],
    "wifisign": ["63751d37","Wi-Fi sign","82933d45"],
    "zine": ["a38e12be","Mini zine","af60c66b"]
  };
  /* thumbs:end */
  function thumbCanvas(id) {
    var m = M.get(id);
    var vals = clone(m.sample.values || {});
    return images(null, m, vals).then(function (imgs) {
      return M.build(id, vals, { images: imgs, size: 'portrait', today: '2026-11-12' }).then(function (out) {
        return M.renderPage(out.pages[0], { images: imgs, maxEdge: 360 });
      });
    });
  }
  function thumb(id, node) {
    if (ST.thumbs[id]) { paintThumb(node, ST.thumbs[id]); return; }
    if (THUMBS[id] && !ST.noStatic[id]) {
      var img = node.querySelector('img') || node.appendChild(new Image());
      img.alt = '';
      img.decoding = 'async';
      img.loading = 'lazy';
      img.onload = function () { img.onload = img.onerror = null; node.classList.add('is-ready'); };
      img.onerror = function () { img.onload = img.onerror = null; ST.noStatic[id] = 1; liveThumb(id, node); };
      img.src = root() + 'assets/img/makers/' + id + '.webp?v=' + THUMBS[id][0];
      return;
    }
    liveThumb(id, node);
  }
  function liveThumb(id, node) {
    if (ST.thumbJobs[id]) { ST.thumbJobs[id].then(function (u) { if (u) paintThumb(node, u); }); return; }
    ST.thumbJobs[id] = M.ready([id]).then(function () { return thumbCanvas(id); })
      .then(function (cv) { ST.thumbs[id] = cv.toDataURL('image/jpeg', 0.86); return ST.thumbs[id]; }).catch(function () { return ''; });
    ST.thumbJobs[id].then(function (u) { if (u) paintThumb(node, u); });
  }
  function paintThumb(node, url) {
    var img = node.querySelector('img');
    if (!img) { img = new Image(); img.alt = ''; node.appendChild(img); }
    img.src = url;
    node.classList.add('is-ready');
  }
  function lazyThumbs(container) {
    var nodes = [].slice.call(container.querySelectorAll('[data-mk-thumb]'));
    /* Ready-made pictures load lazily on their own (the browser's loading="lazy"); only live ones wait for the observer. */
    nodes = nodes.filter(function (n) { var id = n.getAttribute('data-mk-thumb'); if (!THUMBS[id] || ST.noStatic[id]) return true; thumb(id, n); return false; });
    if (!nodes.length) return;
    if (!('IntersectionObserver' in window)) { nodes.forEach(function (n) { thumb(n.getAttribute('data-mk-thumb'), n); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        io.unobserve(en.target);
        thumb(en.target.getAttribute('data-mk-thumb'), en.target);
      });
    }, { rootMargin: '200px' });
    nodes.forEach(function (n) { io.observe(n); });
  }
  function card(c, m, compact) {
    var b = el('<button type="button" class="mk-card' + (compact ? ' is-compact' : '') + '" data-maker="' + esc(m.id) + '" data-le-help="maker-' + esc(m.id) + '"><span class="mk-thumb" data-mk-thumb="' + esc(m.id) + '"></span><b>' + esc(m.name) + '</b>' + (compact ? '' : '<small>' + esc(m.summary) + '</small>') + '</button>');
    b.onclick = function () { open(c, m.id); };
    return b;
  }
  function matches(m, q) {
    if (!q) return true;
    var hay = (m.name + ' ' + m.summary + ' ' + m.category + ' ' + m.keywords.join(' ')).toLowerCase();
    return q.toLowerCase().split(/\s+/).filter(Boolean).every(function (t) { return hay.indexOf(t) >= 0; });
  }
  function renderGallery(c, body) {
    var wrap = el('<div class="mk-gallery"><p class="mk-lede">Fill in a few words, add a photo, pick a style. You get a finished design where every part stays editable.</p></div>');
    body.appendChild(wrap);
    var made = c.scene && c.scene.toJSON().maker;
    var banAt = el('<div class="mk-banner-at" hidden></div>');
    wrap.appendChild(banAt);
    function banner() {
      if (!made || !M.get(made.id) || !banAt.isConnected) return;
      var ban = el('<div class="mk-banner"><span>This page was made with <b>' + esc(M.get(made.id).name) + '</b>.</span><button type="button" class="btn btn-sm">Edit details</button></div>');
      ban.querySelector('button').onclick = function () { editDetails(c); };
      banAt.parentNode.replaceChild(ban, banAt);
    }
    if (made && M.get(made.id)) banner();
    var search = el('<label class="sx-search mk-search">' + c.ic('search') + '<input type="search" placeholder="Search makers" aria-label="Search makers"></label>');
    var input = search.querySelector('input');
    input.value = ST.q;
    wrap.appendChild(search);
    var chips = el('<div class="sx-chips is-scroll mk-cats" role="group" aria-label="Categories"></div>');
    wrap.appendChild(chips);
    var grid = el('<div class="mk-grid" aria-live="polite"></div>');
    wrap.appendChild(grid);
    /* Paperwork lives in the PDF Studio (docs/DOCUMENTS.md): one link for people who look for it here. */
    wrap.appendChild(el('<p class="sx-note mk-docs-link" data-le-help="docs-link-studio">Invoices, GST and VAT tax invoices, quotes, receipts and payslips: <a href="' + ((document.documentElement.getAttribute('data-root') || '../').replace(/\/?$/, '/')) + 'pdf-studio/?panel=documents">Business documents in the PDF Studio</a></p>'));
    /* One business profile for every maker and document (le-profile.js). */
    var prof = el('<button type="button" class="btn btn-sm btn-ghost mk-prof-open" data-le-help="profile-open">' + c.ic('brand') + '<span>Business profile</span></button>');
    prof.onclick = function () { profileReady().then(function (Pf) { if (Pf) Pf.open({ where: 'makers' }); else c.toast('The business profile is not available offline yet.'); }); };
    wrap.insertBefore(prof, search);
    M.ready().then(function (list) {
      banner();
      var cats = [];
      list.forEach(function (m) { if (cats.indexOf(m.category) < 0) cats.push(m.category); });
      [''].concat(cats).forEach(function (cat) {
        var b = el('<button type="button" class="sx-chip" aria-pressed="' + (ST.cat === cat) + '">' + esc(cat || 'All') + '</button>');
        b.onclick = function () { ST.cat = cat; chips.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); fill(); };
        chips.appendChild(b);
      });
      function fill() {
        grid.innerHTML = '';
        var shown = list.filter(function (m) { return (!ST.cat || m.category === ST.cat) && matches(m, ST.q); });
        shown.forEach(function (m) { grid.appendChild(card(c, m)); });
        if (!shown.length) grid.appendChild(el('<p class="sx-note">No maker matches “' + esc(ST.q) + '”.</p>'));
        lazyThumbs(grid);
      }
      var t = 0;
      input.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { ST.q = input.value.trim().slice(0, 60); fill(); }, 120); });
      fill();
    });
  }

  /* ---------- Form sheet ---------- */
  function today() { return M.date.today(); }
  function open(c, id, opts) {
    opts = opts || {};
    /* The profile and the brand load with the first form (never on the start screen). Either may be missing. */
    var extras = Promise.all([profileReady(), brandNow().catch(function () { return { brand: null }; })]);
    /* This maker only (and the helpers it waits for), and the maker of the page on screen (a run of its pages is kept). */
    var cur = c && c.scene && c.scene.toJSON ? c.scene.toJSON().maker : null;
    return Promise.all([M.ready(cur && cur.id && cur.id !== id ? [id, cur.id] : [id]), extras]).then(function (r) {
      var Pf = r[1][0], BR = r[1][1] || {};
      var m = M.get(id);
      if (!m) { if (c && c.toast) c.toast('That maker is not available.'); return null; }
      /* The person's last values for this maker (fresh forms only), before anything is drawn. */
      return (opts.values ? Promise.resolve(null) : recentOf(m.id)).catch(function () { return null; }).then(function (prev) { return openForm(c, m, opts, Pf, BR, prev); });
    });
  }
  /* A maker whose looks are different occasions (an invitation: wedding, birthday, baby shower) gives sample words for
     each in sample.styles, so a birthday invitation never starts with a wedding's "Dinner and dancing to follow". */
  function sampleOf(m, style) {
    var out = clone(m.sample.values || {}), by = m.sample.styles && m.sample.styles[style];
    if (by) Object.keys(by).forEach(function (k) { if (by[k] == null) delete out[k]; else out[k] = clone(by[k]); });
    return out;
  }
  /* The look changes: words that are still the old look's sample (never typed, not from the profile or last time)
     become the new look's sample. Anything the person wrote stays. */
  function swapSample(F, style) {
    var m = F.m;
    if (!m.sample.styles || !F.sample || F.edit) return;
    var next = sampleOf(m, style), keys = {};
    Object.keys(F.sample).concat(Object.keys(next)).forEach(function (k) { keys[k] = 1; });
    Object.keys(keys).forEach(function (k) {
      if (sameVal(F.sample[k], next[k])) return;
      var had = Object.prototype.hasOwnProperty.call(F.sample, k);
      var untouched = had ? isSample(F, k) : (!F.typed[k] && !(F.from && F.from[k]) && !F.prev[k] && (F.values[k] == null || F.values[k] === ''));
      if (!untouched) return;
      if (next[k] == null) delete F.values[k]; else F.values[k] = clone(next[k]);
      var node = F.node && F.node.querySelector('.mk-field[data-key="' + k + '"]'), box = node && node.querySelector('input:not([type=checkbox]):not([type=radio]):not([type=file]), textarea');
      if (box && typeof F.values[k] !== 'object') box.value = F.values[k] == null ? '' : F.values[k];
    });
    F.sample = next;
  }
  function openForm(c, m, opts, Pf, BR, prev) {
    {
      close();
      var style0 = opts.style || m.styles[0].id;
      var values = opts.values ? clone(opts.values) : sampleOf(m, style0);
      var F = ST.form = { c: c, m: m, values: values, style: style0, size: opts.size || m.sizes[0].id, edit: !!opts.edit, token: 0, timer: 0, errors: {} };
      /* Business profile: fill what is empty (or still the sample) and remember which keys came from it. */
      F.from = {}; F.typed = {}; F.prev = {}; F.sample = opts.values ? {} : sampleOf(m, style0);
      F.profile = Pf && Pf.mapsMaker(m).length ? Pf : null;
      /* Last time's values come before the sample, the profile before both (what it fills is left to it). */
      if (prev && !opts.values) {
        var fills = F.profile && F.profile.forMaker ? Object.keys(F.profile.forMaker(m) || {}) : [];
        Object.keys(prev).forEach(function (k) {
          var inp = inputOf(m, k);
          if (!inp || inp.type === 'photo' || inp.type === 'photos' || fills.indexOf(k) >= 0) return;
          F.values[k] = clone(prev[k]); F.prev[k] = 1;
        });
        /* A value the maker no longer accepts goes back to the sample. */
        (M.validate(m.id, F.values).errors || []).forEach(function (er) {
          if (!F.prev[er.key] || er.required) return;
          if (Object.prototype.hasOwnProperty.call(F.sample, er.key)) F.values[er.key] = clone(F.sample[er.key]); else delete F.values[er.key];
          delete F.prev[er.key];
        });
      }
      if (F.profile) {
        /* Values from Edit details or a link were the person's own words: they count as typed. */
        if (opts.values) Pf.mapsMaker(m).forEach(function (k) { var v = F.values[k]; if (v != null && v !== '' && !(Array.isArray(v) && !v.length)) F.typed[k] = 1; });
        var pre = Pf.prefill(m, F.values, { sample: F.sample, typed: F.typed });
        F.values = pre.values; F.from = pre.from;
      }
      /* Your brand: the kit (or profile colours) now, or the brand this page was made with. */
      F.brand = BR.brand || null; F.hasKit = !!BR.kit;
      F.brandAll = brandAllPref();
      F.brandOn = false;
      if (opts.brand && M.brandNorm(opts.brand)) { F.brand = M.brandNorm(opts.brand); F.brandOn = true; F.brandAll = F.style !== m.styles[0].id || F.brandAll; }
      else if (F.brandAll && F.brand && !F.edit) F.brandOn = true;
      /* Guided or full: what the person chose for this maker, else their last choice; the guided form starts with a
         choice of the two. Edit details and links open the full form (the values are already there). */
      plan(F);
      var asked = opts.mode === 'wizard' || opts.mode === 'full' ? opts.mode : opts.values || F.edit ? 'full' : modeOf(m.id);
      F.mode = asked || (M.fullFirst && M.fullFirst(m.id) || modePrefs()['*'] === 'full' ? 'full' : 'wizard');
      F.wiz = { i: asked ? 0 : -1 };
      if (F.plan.steps.length < 2) F.mode = 'full';
      var biz = !schoolMaker(m) && F.profile && F.profile.isBusinessMaker && F.profile.isBusinessMaker(m) && typeof F.profile.mountSwitcher === 'function';
      F.node = el('<div class="mk-sheet" role="dialog" aria-modal="true" aria-labelledby="mk-title">' +
        '<div class="mk-card-sheet">' +
        '<header class="mk-head"><div class="mk-titles"><span class="mk-eyebrow">' + (F.edit ? 'Edit details' : 'Quick maker') + '</span><h2 id="mk-title" tabindex="-1">' + esc(m.name) + '</h2></div>' +
        '<div class="mk-head-tools">' + (biz ? '<div class="mk-switch" data-le-help="maker-profile-switch"></div>' : '') + '</div>' +
        '<button type="button" class="sx-iconbtn mk-close has-label" aria-label="Close" title="Close">' + c.ic('x') + '<span>Close</span></button></header>' +
        '<div class="mk-body"><div class="mk-preview"><div class="mk-canvas" aria-label="Live preview" role="img"></div><span class="mk-busy" hidden>Updating…</span></div>' +
        '<form class="mk-form" novalidate></form></div>' +
        '<footer class="mk-foot"><p class="mk-warn" hidden></p>' +
        '<button type="button" class="btn btn-ghost mk-wback" data-le-help="maker-wizard-back">' + c.ic('back') + '<span>Back</span></button>' +
        '<button type="button" class="btn btn-ghost mk-cancel">Cancel</button>' +
        '<button type="button" class="btn btn-ghost mk-wskip" data-le-help="maker-wizard-skip">Skip</button>' +
        '<button type="button" class="btn btn-gold mk-wnext" data-le-help="maker-wizard-next"><span>Next</span>' + c.ic('right') + '</button>' +
        '<button type="submit" class="btn btn-gold mk-make">' + (F.edit ? 'Remake page' : 'Make it') + '</button></footer>' +
        '</div></div>');
      document.body.appendChild(F.node);
      document.body.classList.add('mk-open');   /* studio-makers.css: the toast rises above this sheet */
      F.form = F.node.querySelector('.mk-form');
      F.canvas = F.node.querySelector('.mk-canvas');
      if (F.plan.steps.length > 1) {
        var seg = el('<div class="sx-seg sx-seg-sm mk-modes" role="group" aria-label="How to fill it in" data-le-help="maker-mode">' +
          '<button type="button" data-v="wizard">' + c.ic('wand') + '<span>Guided</span></button><button type="button" data-v="full">' + c.ic('list') + '<span>All fields</span></button></div>');
        seg.querySelectorAll('button').forEach(function (b) { b.onclick = function () { setMode(F, b.getAttribute('data-v'), true); }; });
        F.node.querySelector('.mk-head-tools').appendChild(seg);
        F.modeSeg = seg;
      }
      /* The business this is for (several profiles): a chip in the header; switching refills the form. */
      if (biz) {
        var sw = F.node.querySelector('.mk-switch');
        try { F.switcher = F.profile.mountSwitcher(sw, { where: 'makers', compact: true }); } catch (e) { sw.remove(); }
        /* No profile yet: the chip says what it does ("Add your business details"), not a bare plus in a circle. The chip
           redraws itself on a change, so the words are put back each time while the profile is still empty. */
        var emptyWords = function () {
          var chip = sw.querySelector('.bp-chip'), b = chip && chip.querySelector('.bp-chip-txt b');
          var empty = !!(F.profile && F.profile.isEmpty && F.profile.isEmpty());
          if (chip) chip.classList.toggle('is-empty', empty);
          if (!b || !empty || b.textContent === 'Add your business details') return;
          b.textContent = 'Add your business details';
          chip.setAttribute('aria-label', 'Add your business details');
          chip.title = 'Add your business details: saved on this device, they fill in every business maker';
        };
        if (sw.isConnected || sw.parentNode) { emptyWords(); if (window.MutationObserver) new MutationObserver(emptyWords).observe(sw, { childList: true, subtree: true }); }
      }
      F.node.classList.toggle('is-wiz', F.mode === 'wizard');
      renderForm(F);
      if (F.profile) {
        /* The profile changed (edited in its sheet over this form, another business chosen, or another tab): fill
           again, typed keys kept; what the business needs may have changed too. */
        F.offProfile = F.profile.onChange(function (np, info) {
          if (ST.form !== F) return;
          /* Another profile chosen in the switcher: what the old one filled and the new one lacks goes back to the sample. */
          if (info && info.reason === 'use' && F.profile.forMaker) {
            var has = F.profile.forMaker(F.m);
            Object.keys(F.from || {}).forEach(function (k) { if (!has[k]) { F.values[k] = F.sample && F.sample[k] !== undefined ? clone(F.sample[k]) : ''; delete F.from[k]; } });
          }
          var pre = F.profile.prefill(F.m, F.values, { sample: F.sample, from: F.from, typed: F.typed });
          F.values = pre.values; F.from = pre.from;
          plan(F);
          brandNow().then(function (b) { if (ST.form !== F) return; F.brand = b.brand || (F.brandOn ? F.brand : null); F.hasKit = b.kit; renderForm(F); schedule(F, 0); });
        });
        /* First run: the first business maker someone opens offers to set the profile up (once). */
        if (!F.edit && !schoolMaker(m) && F.profile.isBusinessMaker(m) && F.profile.shouldAsk('makers')) {
          F.profile.prompt({ where: 'makers', before: F.form.querySelector('.mk-prof') || F.form.querySelector('.mk-field[data-key]'), text: 'Your logo, name, contact details, address and tax numbers fill this ' + m.name.toLowerCase() + ' and every other business maker and document from now on. Kept on this device only.' }).then(function () { setTimeout(function () { if (ST.form === F) renderForm(F); }, 220); }).catch(function () {});
        }
      }
      if (m.ui) try { F.cleanup = m.ui(F, { refresh: function () { renderForm(F); schedule(F, 0); }, schedule: function () { schedule(F, 0); }, make: function () { return make(F); } }); } catch (e) { if (window.console) console.warn(e); }
      F.node.querySelector('.mk-close').onclick = close;
      F.node.querySelector('.mk-cancel').onclick = close;
      F.node.querySelector('.mk-make').onclick = function () { make(F); };
      F.node.querySelector('.mk-wback').onclick = function () { go(F, F.wiz.i - 1); };
      F.node.querySelector('.mk-wskip').onclick = function () { go(F, F.wiz.i + 1); };
      F.node.querySelector('.mk-wnext').onclick = function () { next(F); };
      /* Enter in the guided form goes to the next question; on the last screen, and in the full form, it makes. */
      F.form.onsubmit = function (e) { e.preventDefault(); if (F.mode === 'wizard' && F.wiz.i < F.plan.steps.length - 1) next(F); else make(F); };
      F.form.addEventListener('keydown', function (e) {
        var t = e.target;
        if (e.key !== 'Enter' || F.mode !== 'wizard' || F.wiz.i < 0 || e.isComposing || !t || t.tagName !== 'INPUT' || /^(checkbox|radio|file|color|button)$/.test(t.type)) return;
        e.preventDefault();
        if (F.wiz.i < F.plan.steps.length - 1) next(F);
      });
      F.node.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
      F.node.addEventListener('click', function (e) { if (e.target === F.node) close(); });
      F.prevFocus = document.activeElement;
      F.offView = watchView(F);
      requestAnimationFrame(function () { F.node.classList.add('is-on'); focusFirst(F); });
      if (F.edit && c && c.scene) {
        var d = c.scene.toJSON();
        if (d.maker && d.maker.sig && M.signature(d.layers) !== d.maker.sig) {
          var w = F.node.querySelector('.mk-warn');
          w.hidden = false;
          w.textContent = 'You changed this page by hand. Remaking it replaces those changes (you can undo).';
        }
      }
      schedule(F, 0);
      return F;
    }
  }
  function close() {
    var F = ST.form;
    if (!F) return;
    F.token++;
    clearTimeout(F.timer);
    ST.form = null;
    document.body.classList.remove('mk-open');
    if (F.offView) F.offView();
    /* Closed without making: what was typed comes back next time ("From last time"), like after a make. */
    if (!F.made && !F.edit && F.typed && Object.keys(F.typed).length) try { rememberValues(F, typedOnly(F)); } catch (e) {}
    if (F.picker) { clearTimeout(F.picker.timer); if (F.picker.io) F.picker.io.disconnect(); F.picker.queue = []; }
    if (F.offProfile) F.offProfile();
    if (F.switcher && F.switcher.destroy) try { F.switcher.destroy(); } catch (e) {}
    var lp = document.querySelector('.bp-prompt.is-inline'); if (lp) lp.remove();
    if (typeof F.cleanup === 'function') try { F.cleanup(); } catch (e) {}
    F.node.remove();
    if (F.prevFocus && F.prevFocus.focus) try { F.prevFocus.focus({ preventScroll: true }); } catch (e) {}
  }
  function optList(inp) { return (inp.options || []).map(function (o) { return typeof o === 'object' ? { id: String(o.id), name: o.name || String(o.id) } : { id: String(o), name: String(o) }; }); }
  /* o: { solo } in the guided form (one question on the screen: the question is the label, shown to screen readers only). */
  function field(F, inp, o) {
    o = o || {};
    var c = F.c, v = F.values[inp.key], id = 'mk-' + inp.key;
    var wrap = el('<div class="mk-field" data-key="' + esc(inp.key) + '"><label for="' + id + '"' + (o.solo ? ' class="mk-sr"' : '') + '>' + esc(inp.label || inp.key) + (inp.required ? '' : ' <small>optional</small>') + '</label></div>');
    var set = function (val) {
      if (val === '' || val == null || (Array.isArray(val) && !val.length)) delete F.values[inp.key]; else F.values[inp.key] = val;
      /* What the person types is theirs: the profile never fills this key again in this form. */
      if (F.typed) { F.typed[inp.key] = 1; if (F.from && F.from[inp.key]) delete F.from[inp.key]; }
      delete F.prev[inp.key];
      [].forEach.call(wrap.querySelectorAll('.mk-from,.mk-tag'), function (n) { n.remove(); });
      fillBarUpdate(F);
      schedule(F);
    };
    /* Where the value came from: the business profile, the last make, or the maker's sample (one tap clears it). */
    var tagHost = o.solo ? null : wrap.querySelector('label');
    if (F.from && F.from[inp.key]) (tagHost || wrap).appendChild(el('<span class="mk-from" data-le-help="profile-from"> · From your business profile</span>'));
    else if (F.prev[inp.key]) (tagHost || wrap).appendChild(el('<span class="mk-from mk-from-last" data-le-help="maker-last-values"> · From last time</span>'));
    else if (CLEARABLE[inp.type] && isSample(F, inp.key)) (tagHost || wrap).appendChild(el('<span class="mk-tag" data-le-help="maker-sample-tag">Sample</span>'));
    var ctl;
    var t = inp.type;
    if (t === 'text' || t === 'longtext') {
      ctl = el(t === 'text' ? '<input class="sx-input" type="text" autocomplete="off">' : '<textarea class="sx-input mk-area" rows="3"></textarea>');
      ctl.id = id;
      ctl.maxLength = inp.max || (t === 'text' ? 80 : 600);
      ctl.placeholder = inp.placeholder || '';
      ctl.value = v == null ? '' : String(v);
      ctl.addEventListener('input', function () { set(ctl.value); });
      /* Sample words are selected on focus, so typing replaces them. */
      ctl.addEventListener('focus', function () { if (isSample(F, inp.key)) setTimeout(function () { try { if (document.activeElement === ctl) ctl.select(); } catch (e) {} }, 0); });
    } else if (t === 'date') {
      ctl = el('<input class="sx-input" type="date" min="1800-01-01" max="2300-12-31">');
      ctl.id = id; ctl.value = v || '';
      ctl.addEventListener('input', function () { set(ctl.value); });
    } else if (t === 'number') {
      ctl = el('<input class="sx-input" type="number" inputmode="decimal">');
      ctl.id = id;
      if (inp.min != null) ctl.min = inp.min;
      if (inp.max != null) ctl.max = inp.max;
      ctl.step = inp.step || 1;
      ctl.value = v == null ? (inp.default == null ? '' : inp.default) : v;
      ctl.addEventListener('input', function () { set(ctl.value === '' ? '' : Number(ctl.value)); });
    } else if (t === 'color') {
      ctl = el('<div class="mk-color"><input type="color"><span></span><button type="button" class="btn btn-sm btn-ghost">Use the style’s colour</button></div>');
      var ci = ctl.querySelector('input'), cs = ctl.querySelector('span'), cr = ctl.querySelector('button');
      ci.id = id;
      ci.value = v || '#7457F0';
      cs.textContent = v || 'The style’s own';
      cr.hidden = !v;
      ci.addEventListener('input', function () { cs.textContent = ci.value.toUpperCase(); cr.hidden = false; set(ci.value.toUpperCase()); });
      cr.onclick = function () { cs.textContent = 'The style’s own'; cr.hidden = true; set(''); };
    } else if (t === 'toggle') {
      ctl = el('<label class="mk-toggle"><input type="checkbox"><span>' + (inp.hint ? esc(inp.hint) : 'On') + '</span></label>');
      var cb = ctl.querySelector('input');
      cb.id = id;
      cb.checked = v == null ? inp.default !== false : !!v;
      cb.addEventListener('change', function () { F.values[inp.key] = cb.checked; schedule(F); });
    } else if (t === 'choice' && inp.ui === 'qrlook') {
      ctl = qrLookField(F, inp, v, set);
    } else if (t === 'choice' && o.big && optList(inp).length <= 8) {
      /* The guided form shows a short list of choices as big cards. */
      var cur = v || inp.default || optList(inp)[0].id;
      ctl = el('<div class="mk-opts" role="radiogroup"></div>');
      ctl.setAttribute('aria-label', inp.label || inp.key);
      optList(inp).forEach(function (op) {
        var b = el('<button type="button" class="mk-opt" role="radio"><span class="mk-opt-dot" aria-hidden="true"></span><span>' + esc(op.name) + '</span></button>');
        b.setAttribute('aria-checked', String(op.id === cur));
        b.setAttribute('data-v', op.id);
        b.onclick = function () { ctl.querySelectorAll('.mk-opt').forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); }); set(op.id); };
        ctl.appendChild(b);
      });
    } else if (t === 'choice') {
      var opts = optList(inp);
      if (opts.length <= 4) {
        ctl = c.ui.seg(opts.map(function (o) { return [o.id, o.name]; }), v || inp.default || opts[0].id, function (val) { set(val); }, 'sx-seg-sm');
      } else {
        ctl = el('<select class="sx-input"></select>');
        ctl.id = id;
        opts.forEach(function (o) { var op = document.createElement('option'); op.value = o.id; op.textContent = o.name; ctl.appendChild(op); });
        ctl.value = v || inp.default || opts[0].id;
        ctl.addEventListener('change', function () { set(ctl.value); });
      }
    } else if (t === 'list') {
      ctl = listField(F, inp, set);
    } else if (t === 'table') {
      ctl = tableField(F, inp, set);
    } else if (t === 'photo' || t === 'photos') {
      ctl = photoField(F, inp, set);
    }
    wrap.appendChild(ctl);
    if (inp.hint && t !== 'toggle' && o.skipHint !== inp.hint) wrap.appendChild(el('<small class="mk-hint">' + esc(inp.hint) + '</small>'));
    wrap.appendChild(el('<small class="mk-err" role="alert" hidden></small>'));
    return wrap;
  }
  /* "QR style" (docs/QR.md "In makers"): the standard code, code looks and stickers as real renders of this maker's
     code, from the QR maker's own module (loaded on first use). The form's value stays a plain id in values.qrlook. */
  function qrLookField(F, inp, v, set) {
    var box = el('<div class="mk-qrlook is-scroll" data-le-help="maker-qr-style"><p class="mk-hint">Getting the QR styles…</p></div>');
    var sample = function () { var vals = F.values || {}, keys = Object.keys(vals).filter(function (k) { return typeof vals[k] === 'string' && /^(https?:|upi:|WIFI:)/.test(vals[k]); }); return keys.length ? vals[keys[0]] : 'https://justedit.io/'; };
    LE.modules.need('qrui').then(function () { return LE.qr.ready(); }).then(function () { return LE.qr.ui.stickersReady(); }).then(function (K) {
      if (!box.isConnected && !box.parentNode) return;
      box.innerHTML = '';
      K.picker(box, { value: v || inp.default || 'standard', text: sample(), label: inp.label, onPick: function (id) { set(id === 'standard' ? '' : id); } });
    }).catch(function () { box.innerHTML = '<p class="mk-hint">The QR styles are not available offline yet.</p>'; });
    return box;
  }
  function listField(F, inp, set) {
    var cols = inp.columns || ['Item'];
    var box = el('<div class="mk-list' + (cols.length === 1 ? ' is-one' : '') + '"></div>');
    var rows = (F.values[inp.key] || []).map(function (r) { return Array.isArray(r) ? r.slice() : [r]; });
    function commit() {
      var out = rows.map(function (r) { return cols.length > 1 ? cols.map(function (_, i) { return r[i] || ''; }) : (r[0] || ''); })
        .filter(function (r) { return Array.isArray(r) ? r.some(Boolean) : !!r; });
      set(out);
    }
    function draw() {
      box.innerHTML = '';
      rows.forEach(function (r, ri) {
        var row = el('<div class="mk-row"></div>');
        cols.forEach(function (col, ci) {
          var inpt = el('<input class="sx-input" type="text" autocomplete="off">');
          inpt.maxLength = inp.cellMax || 48;
          inpt.placeholder = col;
          inpt.setAttribute('aria-label', col + ' ' + (ri + 1));
          inpt.value = r[ci] || '';
          if (ci === cols.length - 1 && cols.length > 1) inpt.classList.add('is-value');
          inpt.addEventListener('input', function () { r[ci] = inpt.value; commit(); });
          row.appendChild(inpt);
        });
        var del = el('<button type="button" class="sx-iconbtn" aria-label="Remove line ' + (ri + 1) + '">' + F.c.ic('x') + '</button>');
        del.onclick = function () { rows.splice(ri, 1); draw(); commit(); };
        row.appendChild(del);
        box.appendChild(row);
      });
      var max = inp.max || 15;
      var add = el('<button type="button" class="btn btn-sm mk-add"' + (rows.length >= max ? ' disabled' : '') + '>' + F.c.ic('plus') + '<span>Add a line</span></button>');
      add.onclick = function () { rows.push(cols.map(function () { return ''; })); draw(); var ins = box.querySelectorAll('.mk-row:last-of-type input'); if (ins[0]) ins[0].focus(); };
      box.appendChild(add);
      if (rows.length >= max) box.appendChild(el('<small class="mk-hint">That is the most lines this design holds.</small>'));
    }
    draw();
    return box;
  }
  /* A table from pasted spreadsheet cells or a CSV / Excel file, with a simple column mapping. */
  function tableField(F, inp, set) {
    var T = M.table, cols = inp.columns, max = inp.max || 300;
    var box = el('<div class="mk-table" style="display:grid;gap:8px"></div>');
    var ta = el('<textarea class="sx-input mk-area" rows="5" spellcheck="false"></textarea>');
    ta.id = 'mk-' + inp.key;
    ta.placeholder = inp.placeholder || ('Paste rows from a spreadsheet, with a header row (' + cols.map(function (c) { return c.label; }).join(', ') + ')');
    var bar = el('<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><label class="btn btn-sm mk-file">' + F.c.ic('file') + '<span>CSV or Excel file</span><input type="file" accept=".csv,.tsv,.txt,.xlsx,.xls,.ods,text/csv" hidden></label><small class="mk-hint" aria-live="polite"></small></div>');
    var note = bar.querySelector('small');
    var map = el('<div class="mk-map" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:6px"></div>');
    var st = { grid: [], match: { map: {}, header: false } };
    var cur = F.values[inp.key];
    if (cur) ta.value = [cols.map(function (c) { return c.label; })].concat(T.unpack(cur, cols.length)).map(function (r) { return r.join('\t'); }).join('\n');
    function commit() {
      var r = T.rows(cols, st.grid, st.match, max);
      var bits = [r.rows.length + (r.rows.length === 1 ? ' row' : ' rows')];
      if (r.dropped) bits.push(r.dropped + ' more than the ' + max + ' this design holds were left out');
      if (r.shortened) bits.push(r.shortened + ' long ' + (r.shortened === 1 ? 'cell was' : 'cells were') + ' shortened');
      note.textContent = st.grid.length ? bits.join(' · ') : '';
      set(r.rows);
    }
    function drawMap() {
      map.innerHTML = '';
      if (!st.grid.length) return;
      var heads = st.match.header ? st.grid[0] : st.grid[0].map(function (_, i) { return 'Column ' + (i + 1); });
      cols.forEach(function (c) {
        var lab = el('<label class="mk-hint" style="display:grid;gap:2px"><span></span><select class="sx-input"></select></label>');
        lab.querySelector('span').textContent = c.label;
        var sel = lab.querySelector('select');
        sel.setAttribute('aria-label', 'Column for ' + c.label);
        [['-1', '(none)']].concat(heads.map(function (hd, i) { return [String(i), String(hd || 'Column ' + (i + 1)).slice(0, 40)]; })).forEach(function (o) {
          var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; sel.appendChild(op);
        });
        sel.value = String(st.match.map[c.key]);
        sel.onchange = function () { st.match.map[c.key] = Number(sel.value); commit(); };
        map.appendChild(lab);
      });
    }
    function read(keepMap) {
      st.grid = T.parse(ta.value);
      if (!keepMap) st.match = T.match(cols, st.grid);
      drawMap();
      commit();
    }
    var timer = 0;
    ta.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(function () { read(false); }, 250); });
    bar.querySelector('input').onchange = function (e) {
      var f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f) return;
      note.textContent = 'Reading ' + f.name + '…';
      var sheet = /\.(xlsx|xlsm|xls|ods)$/i.test(f.name);
      var job = !sheet ? f.text().then(function (t) { return T.parse(t, /\.tsv$/i.test(f.name) ? '\t' : null); }) :
        (LE.pdfBulk && LE.pdfBulk.parseTable ? Promise.resolve() : LE.lazy(root() + 'assets/js/le-pdf-bulk.js')).then(function () {
          return LE.pdfBulk.parseTable(f);
        }).then(function (t) { return [t.columns].concat(t.rows.map(function (r) { return t.columns.map(function (k) { return r[k] == null ? '' : String(r[k]); }); })); });
      job.then(function (grid) {
        ta.value = grid.slice(0, max + 1).map(function (r) { return r.map(function (x) { return String(x).replace(/[\t\n\r]+/g, ' '); }).join('\t'); }).join('\n');
        read(false);
      }).catch(function (err) { note.textContent = (err && err.message) || 'That file could not be read.'; });
    };
    box.appendChild(ta);
    box.appendChild(bar);
    box.appendChild(map);
    if (ta.value) { st.grid = T.parse(ta.value); st.match = T.match(cols, st.grid); drawMap(); note.textContent = T.unpack(cur, cols.length).length + ' rows'; }
    return box;
  }
  function photoField(F, inp, set) {
    var c = F.c, many = inp.type === 'photos', max = many ? (inp.max || 4) : 1;
    var box = el('<div class="mk-photos"></div>');
    function list() { var v = F.values[inp.key]; return many ? (v || []).slice() : (v ? [v] : []); }
    function put(ids) { set(many ? ids.slice(0, max) : (ids[0] || '')); draw(); }
    function draw() {
      box.innerHTML = '';
      list().forEach(function (id, i) {
        var t = el('<div class="mk-ph"><span class="mk-ph-img"></span><button type="button" class="mk-ph-x" aria-label="Remove photo ' + (i + 1) + '">' + c.ic('x') + '</button></div>');
        var holder = t.querySelector('.mk-ph-img');
        if (id === PROFILE_LOGO) { var lg = new Image(); lg.alt = 'Your logo'; lg.src = (LE.profile && LE.profile.get().logo) || ''; lg.style.objectFit = 'contain'; holder.appendChild(lg); }
        else if (/^sample:/.test(id)) { var im = new Image(); im.alt = 'Sample photo'; im.src = sampleFile(id); holder.appendChild(im); }
        else if (c.thumbUrl) c.thumbUrl(id).then(function (u) { if (u) { var im2 = new Image(); im2.alt = 'Your photo'; im2.src = u; holder.appendChild(im2); } });
        t.querySelector('button').onclick = function () { var l = list(); l.splice(i, 1); put(l); };
        box.appendChild(t);
      });
      var full = list().length >= max;
      if (!full || !many) {
        var b = el('<button type="button" class="btn mk-use">' + c.ic('image') + '<span>' + (full ? 'Change photo' : list().length ? 'Add another' : 'Use my photo') + '</span></button>');
        b.onclick = function () { pickPhoto(F, inp, b, function (ids) { put(many ? list().concat(ids) : ids); }); };
        box.appendChild(b);
      }
    }
    draw();
    return box;
  }
  /* Uploads already in this design, plus a device picker. */
  function pickPhoto(F, inp, anchor, done) {
    var c = F.c;
    var menu = F.node.querySelector('.mk-picker');
    if (menu) menu.remove();
    menu = el('<div class="mk-picker" role="dialog" aria-label="Choose a photo"><div class="mk-picker-grip" aria-hidden="true"><i></i></div><div class="mk-picker-head"><b>Choose a photo</b><button type="button" class="sx-iconbtn has-label" aria-label="Close" title="Close">' + c.ic('x') + '<span>Close</span></button></div><div class="mk-picker-grid"></div>' +
      '<label class="btn btn-ink mk-device">' + c.ic('plus') + '<span>From this device</span><input type="file" accept="image/*"' + (inp.type === 'photos' ? ' multiple' : '') + ' hidden></label></div>');
    var grid = menu.querySelector('.mk-picker-grid');
    var ids = c.S && c.S.project ? Object.keys(c.S.project.assets || {}) : Object.keys(c.mem || {});
    ids.reverse();   /* the latest first */
    ids.slice(0, 40).forEach(function (id) {
      var b = el('<button type="button" class="mk-pick" aria-label="Use this photo"></button>');
      c.thumbUrl(id).then(function (u) { if (u) { var im = new Image(); im.alt = ''; im.src = u; b.appendChild(im); } });
      b.onclick = function () { menu.remove(); exifInto(F, id, null); done([id]); };
      grid.appendChild(b);
    });
    if (!ids.length) grid.appendChild(el('<p class="sx-note">No photos in this design yet.</p>'));
    menu.querySelector('.mk-picker-head button').onclick = function () { menu.remove(); anchor.focus(); };
    var file = menu.querySelector('input');
    file.onchange = function () {
      var files = [].slice.call(file.files || []).filter(function (f) { return !f.type || /^image\//.test(f.type); }).slice(0, inp.type === 'photos' ? (inp.max || 4) : 1);
      if (!files.length) return;
      menu.querySelector('.mk-device span').textContent = 'Adding…';
      var out = [];
      var chain = Promise.resolve();
      files.forEach(function (f, i) {
        chain = chain.then(function () {
          if (i === 0) exifInto(F, null, f);
          return c.ingest(f).then(function (meta) { out.push(meta.id); }).catch(function (err) { c.toast((err && err.message) || 'Could not read that photo.'); });
        });
      });
      chain.then(function () { menu.remove(); if (out.length) done(out); });
    };
    var card = F.node.querySelector('.mk-card-sheet');
    card.appendChild(menu);
    /* On a phone it is a bottom sheet: its grip and title drag it (LE.motion.drive, le-motion.js); it rests at its own
       height, goes to full for a long list of photos, and pulled down it closes. */
    if (LE.motion && LE.motion.drive && window.matchMedia) {
      var mq = window.matchMedia('(max-width: 899px)');
      LE.motion.drive(menu, {
        handle: function (t) { return !!(t.closest && t.closest('.mk-picker-grip, .mk-picker-head')); },
        on: function () { return mq.matches; },
        room: function () { return card.clientHeight - 12; },
        close: function () { menu.remove(); anchor.focus(); }
      });
    }
    var first = menu.querySelector('button');
    if (first) first.focus();
  }
  /* The photo's capture date fills an empty date field (film date stamps). */
  function exifInto(F, assetId, file) {
    var dateInp = F.m.inputs.filter(function (i) { return i.type === 'date' && (i.key === 'date'); })[0];
    if (!dateInp || F.values[dateInp.key] || !LE.exif) return;
    var get = file ? Promise.resolve(file) : (LE.project && LE.project.assetRecord ? LE.project.assetRecord(assetId).then(function (r) { return r && r.blob; }) : Promise.resolve(null));
    get.then(function (b) { return b ? LE.exif(b) : null; }).then(function (info) {
      var m = info && info.date && /^(\d{4}):(\d{2}):(\d{2})/.exec(info.date);
      if (!m || ST.form !== F) return;
      var iso = m[1] + '-' + m[2] + '-' + m[3];
      if (M.validate(F.m.id, (function () { var o = {}; o[dateInp.key] = iso; return o; })()).errors.some(function (e) { return e.key === dateInp.key && !e.required; })) return;
      F.values[dateInp.key] = iso;
      var node = F.form.querySelector('[data-key="' + dateInp.key + '"] input');
      if (node) node.value = iso;
      schedule(F);
    }).catch(function () {});
  }
  /* ---------- Style picker: a gallery of real thumbnails ----------
     Each style is drawn by the maker itself, at thumbnail size, with the person's current words and photos, one at a
     time and only when its card is on screen; results are cached by maker, style, size and values. Styles with
     group 'luxury' come first under "Luxury"; with many styles the rest sit in folds (<details class="le-fold">), one
     per other group name, ungrouped ones under "More styles". Generic: works for every maker (docs/MAKERS.md). */
  var GROUP_NAMES = { luxury: 'Luxury', essentials: 'Essentials', classic: 'Classic', modern: 'Modern', bold: 'Bold', playful: 'Playful', seasonal: 'Seasonal', minimal: 'Minimal' };
  function groupName(g) { return GROUP_NAMES[g] || (g ? g.charAt(0).toUpperCase() + g.slice(1).replace(/-/g, ' ') : 'More styles'); }
  function styleGroups(m) {
    var lux = [], named = {}, order = [], rest = [];
    m.styles.forEach(function (s) {
      if (s.group === 'luxury') lux.push(s);
      else if (s.group) { if (!named[s.group]) { named[s.group] = []; order.push(s.group); } named[s.group].push(s); }
      else rest.push(s);
    });
    var out = [];
    if (lux.length) out.push({ id: 'luxury', name: groupName('luxury'), styles: lux });
    order.forEach(function (g) { out.push({ id: g, name: groupName(g), styles: named[g] }); });
    if (rest.length) out.push({ id: 'more', name: out.length ? 'More styles' : 'Styles', styles: rest });
    return out;
  }
  var THUMB_CAP = 360;
  ST.styleThumbs = {};
  ST.styleOrder = [];
  function thumbKey(F, sid, brand) { return F.m.id + '|' + sid + '|' + F.size + '|' + JSON.stringify(F.values) + (brand ? '|brand:' + brand.key : ''); }
  /* A card draws with the brand when it is the "Your brand" card, or every card does ("Apply my brand to every style"). */
  function cardBrand(F, btn) { return F.brand && (btn.getAttribute('data-brand') === '1' || F.brandAll) ? F.brand : null; }
  function buildBrand(F) { return F.brandOn && F.brand ? F.brand : null; }
  function markPressed(F, box) {
    box.querySelectorAll('.mk-style').forEach(function (x) {
      var mine = x.getAttribute('data-brand') === '1';
      var on = x.getAttribute('data-style') === F.style && (mine ? F.brandOn && !F.brandAll : F.brandAll || !F.brandOn);
      x.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function thumbStore(key, url) {
    if (!(key in ST.styleThumbs)) ST.styleOrder.push(key);
    ST.styleThumbs[key] = url;
    while (ST.styleOrder.length > THUMB_CAP) delete ST.styleThumbs[ST.styleOrder.shift()];
  }
  function paintStyle(btn, url) {
    var box = btn.querySelector('.mk-style-thumb'), img = box.querySelector('img');
    if (!img) { img = new Image(); img.alt = ''; img.decoding = 'async'; box.appendChild(img); }
    if (img.getAttribute('src') !== url) img.src = url;
    box.classList.add('is-ready');
  }
  /* The queue: visible cards first, one build at a time, dropped when the form closes. */
  function queueThumb(F, btn) {
    var P = F.picker;
    if (!P || P.queue.indexOf(btn) >= 0) return;
    var key = thumbKey(F, btn.getAttribute('data-style'), cardBrand(F, btn));
    if (ST.styleThumbs[key]) { paintStyle(btn, ST.styleThumbs[key]); return; }
    P.queue.push(btn);
    pumpThumbs(F);
  }
  function pumpThumbs(F) {
    var P = F.picker;
    if (!P || P.busy || ST.form !== F) return;
    var btn = P.queue.shift();
    while (btn && (!btn.isConnected || !(P.visible.has(btn) || P.eager.has(btn)))) btn = P.queue.shift();
    if (!btn) return;
    P.busy = true;
    var sid = btn.getAttribute('data-style'), brand = cardBrand(F, btn), key = thumbKey(F, sid, brand), vals = clone(F.values), size = F.size;
    var dpr = Math.min(2, window.devicePixelRatio || 1), edge = Math.round((btn.querySelector('.mk-style-thumb').clientWidth || 110) * dpr * 1.15);
    images(F.c, F.m, vals).then(function (imgs) {
      if (ST.form !== F) return null;
      return M.build(F.m.id, vals, { style: sid, size: size, images: imgs, names: namesOf(F.c, F.m, vals), brand: brand }).then(function (out) {
        return M.renderPage(out.pages[0], { images: imgs, maxEdge: Math.max(120, Math.min(360, edge)) });
      });
    }).then(function (cv) {
      if (cv) { var url = cv.toDataURL('image/jpeg', 0.86); thumbStore(key, url); if (thumbKey(F, sid, cardBrand(F, btn)) === key) paintStyle(btn, url); }
    }).catch(function () { /* a style that cannot draw these values keeps its placeholder */ }).then(function () {
      P.busy = false;
      if (ST.form === F) setTimeout(function () { pumpThumbs(F); }, 0);
    });
  }
  /* After the words change: refresh the cards on screen (debounced, so typing stays smooth). */
  function refreshThumbs(F) {
    var P = F.picker;
    if (!P) return;
    clearTimeout(P.timer);
    P.timer = setTimeout(function () {
      if (ST.form !== F) return;
      P.queue = [];
      P.eager.forEach(function (btn) { queueThumb(F, btn); });
      P.visible.forEach(function (btn) { queueThumb(F, btn); });
    }, 650);
  }
  function stylePicker(F) {
    var m = F.m, groups = styleGroups(m), folds = m.styles.length > 8 && groups.length > 1;
    var sz = m.sizes.filter(function (s) { return s.id === F.size; })[0] || m.sizes[0], ratio = Math.max(0.72, Math.min(1.7, sz.w / sz.h));
    var box = el('<div class="mk-field mk-stylebox" data-le-help="maker-style-picker"><span class="mk-label" id="mk-style-label">Style <small class="mk-style-count">' + m.styles.length + ' looks</small></span></div>');
    if (F.picker && F.picker.io) F.picker.io.disconnect();
    var P = F.picker = { queue: [], visible: new Set(), eager: new Set(), busy: false, timer: 0, io: null };
    /* The first few cards draw straight away, on screen or not, so the look is ready when the person gets to it. */
    var EAGER = 6;
    if ('IntersectionObserver' in window) {
      P.io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) { P.visible.add(en.target); queueThumb(F, en.target); } else P.visible.delete(en.target);
        });
      }, { rootMargin: '120px' });
    }
    function grid(list, label, mine, open) {
      var g = el('<div class="mk-style-grid" role="group"></div>');
      g.setAttribute('aria-label', label);
      list.forEach(function (s, idx) {
        var b = el('<button type="button" class="mk-style' + (mine || F.brandAll && F.brand ? ' is-brand' : '') + '" aria-pressed="false"><span class="mk-style-thumb" aria-hidden="true"></span><span class="mk-style-name">' + esc(mine ? 'Your brand' : s.name) + '</span></button>');
        b.setAttribute('data-style', s.id);
        if (mine) b.setAttribute('data-brand', '1');
        b.setAttribute('data-le-help', mine ? 'maker-style-brand' : 'mk-style-' + m.id + '-' + s.id);
        b.querySelector('.mk-style-thumb').style.aspectRatio = ratio.toFixed(3);
        if (mine) b.title = 'Your brand kit’s colours and fonts on the ' + s.name + ' style'; else if (s.hint) b.title = s.hint;
        b.onclick = function () {
          swapSample(F, s.id);
          F.style = s.id;
          F.brandOn = !!F.brand && (mine || F.brandAll);
          markPressed(F, box);
          schedule(F, 0);
        };
        g.appendChild(b);
        var key = thumbKey(F, s.id, cardBrand(F, b));
        if (ST.styleThumbs[key]) paintStyle(b, ST.styleThumbs[key]);
        /* After the preview has drawn and the person has had a moment (a quick Make it is never held up). */
        if (P.eager.size < EAGER || s.id === F.style || (open && idx === 0)) { P.eager.add(b); setTimeout(function () { if (F.picker === P && !F.making) queueThumb(F, b); }, 1200); }
        if (P.io) P.io.observe(b); else { P.visible.add(b); queueThumb(F, b); }
      });
      return g;
    }
    /* "Your brand" first: the brand kit (or the profile's colours) on the maker's own first style, and a switch that
       puts the brand on every style's thumbnail. Without a brand, a way to add one. */
    if (F.brand) {
      var C = F.brand.colors;
      var bar = el('<div class="mk-brandbar"><span class="mk-style-head" data-le-help="maker-looks-brand">Your brand <span class="mk-brand-sw" aria-hidden="true">' +
        [C.primary, C.accent, C.background, C.text].map(function (x) { return '<i style="background:' + esc(x) + '"></i>'; }).join('') + '</span></span>' +
        '<label class="mk-toggle" data-le-help="maker-brand-all"><input type="checkbox"><span>Apply my brand to every style</span></label></div>');
      var tg = bar.querySelector('input');
      tg.checked = !!F.brandAll;
      tg.onchange = function () {
        F.brandAll = tg.checked; brandAllPref(tg.checked);
        F.brandOn = tg.checked ? true : false;
        var old = F.form.querySelector('.mk-stylebox');
        if (old) old.replaceWith(stylePicker(F));
        schedule(F, 0);
      };
      box.appendChild(bar);
      box.style.setProperty('--brand-dot', C.primary);
      if (!F.brandAll) box.appendChild(grid([m.styles[0]], 'Your brand', true));
    } else {
      var add = el('<button type="button" class="btn btn-sm btn-ghost mk-brand-add" data-le-help="maker-style-brand">' + F.c.ic('brand') + '<span>Use your brand colours</span></button>');
      add.onclick = function () { profileReady().then(function (Pf) { if (Pf) Pf.open({ where: 'makers', focus: 'business' }); }); };
      add.title = 'Set your colours in the business profile' + (F.c && F.c.openPanel ? ' or the Brand kit' : '') + ' and every style can wear them.';
      var row = el('<div class="mk-brandbar"><span class="mk-style-head" data-le-help="maker-looks-brand">Your brand</span></div>');
      row.appendChild(add);
      box.appendChild(row);
    }
    groups.forEach(function (gr, i) {
      if (!folds) {
        if (groups.length > 1) box.appendChild(el('<span class="mk-style-head"' + (gr.id === 'luxury' ? ' data-le-help="maker-looks-luxury"' : '') + '>' + esc(gr.name) + '</span>'));
        box.appendChild(grid(gr.styles, gr.name));
        return;
      }
      /* The first group (Luxury when there is one) stays open; the others fold, the one holding the chosen style open. */
      var has = gr.styles.some(function (s) { return s.id === F.style; });
      if (i === 0) { box.appendChild(el('<span class="mk-style-head"' + (gr.id === 'luxury' ? ' data-le-help="maker-looks-luxury"' : '') + '>' + esc(gr.name) + ' <small>' + gr.styles.length + '</small></span>')); box.appendChild(grid(gr.styles, gr.name)); return; }
      var d = el('<details class="le-fold mk-style-fold"><summary>' + esc(gr.name) + ' <small>' + gr.styles.length + '</small></summary></details>');
      d.setAttribute('data-le-fold', 'mk-styles-' + m.id + '-' + gr.id);
      d.setAttribute('data-le-fold-desc', gr.styles.slice(0, 3).map(function (s) { return s.name; }).join(', ') + (gr.styles.length > 3 ? ' and ' + (gr.styles.length - 3) + ' more' : ''));
      d.setAttribute('data-le-fold-preview', gr.styles.slice(0, 4).map(function (s) { return s.id; }).join(','));
      if (has) d.open = true;
      d.appendChild(grid(gr.styles, gr.name, false, has));
      box.appendChild(d);
    });
    markPressed(F, box);
    return box;
  }

  /* The form holds either the full form or one screen of the guided form (so warnings, errors, photo dates and a
     maker's own extras find the fields the same way in both). */
  function renderForm(F) {
    F.node.classList.toggle('is-wiz', F.mode === 'wizard');
    if (F.modeSeg) F.modeSeg.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === F.mode)); });
    if (F.mode === 'wizard') renderWizard(F); else renderFull(F);
    /* A maker's own form part (the menu's section editor) lives inside a field: every redraw of the form (Guided to
       All fields, the next question, a profile filling in) builds new fields, so the maker puts its part back. */
    if (typeof F.onRender === 'function') try { F.onRender(); } catch (e) { if (window.console) console.warn(e); }
  }
  function sizeField(F) {
    var m = F.m, box = el('<div class="mk-field mk-sizebox"><span class="mk-label">Size</span></div>');
    var onSize = function (v) {
      F.size = v; schedule(F, 0);
      /* New size, new thumbnails (their shape and their drawing). */
      var old = F.form.querySelector('.mk-stylebox');
      if (old) old.replaceWith(stylePicker(F));
    };
    if (m.sizes.length > 5) box.appendChild(sizeSelect(m, F, onSize));
    else box.appendChild(F.c.ui.seg(m.sizes.map(function (s) { return [s.id, s.name]; }), F.size, onSize, 'sx-seg-sm'));
    return box;
  }
  /* inp.help puts an explainer on the field; consecutive inputs with the same inp.fold share a closed fold. */
  function addFields(F, host, inputs, o) {
    var fold = null, m = F.m;
    inputs.forEach(function (inp) {
      var node = field(F, inp, o);
      if (inp.help && /^[\w-]{1,60}$/.test(inp.help)) node.setAttribute('data-le-help', inp.help);
      if (!inp.fold || (o && o.big)) { fold = null; host.appendChild(node); return; }
      if (!fold || fold.getAttribute('data-name') !== inp.fold) {
        fold = el('<details class="le-fold mk-fold" data-le-fold="mk-' + esc(m.id) + '-' + esc(String(inp.fold).toLowerCase().replace(/[^a-z0-9]+/g, '-')) + '" data-name="' + esc(inp.fold) + '"><summary>' + esc(inp.fold) + '</summary></details>');
        foldDesc(fold, inputs.filter(function (x) { return x.fold === inp.fold && !(o && o.big); }));
        host.appendChild(fold);
      }
      fold.appendChild(node);
    });
  }
  /* For the card-style folds: one line saying what is inside ("Seal, colour and logo") and the keys it can preview. */
  function foldDesc(d, inputs) {
    var names = inputs.map(function (i) { return String(i.label || i.key).replace(/\s*\(.*\)$/, ''); });
    var few = names.slice(0, 3).map(function (s, i) { return i ? s.charAt(0).toLowerCase() + s.slice(1) : s; });
    var line = few.length < 2 ? few.join('') : few.slice(0, -1).join(', ') + (names.length > 3 ? ', ' + few[few.length - 1] + ' and more' : ' and ' + few[few.length - 1]);
    d.setAttribute('data-le-fold-desc', line.slice(0, 90));
    d.setAttribute('data-le-fold-preview', inputs.slice(0, 4).map(function (i) { return i.key; }).join(','));
  }
  /* "Sample words are shown": one tap empties every field that still holds the maker's sample (or last time's words). */
  function fillBar(F) {
    var bar = el('<div class="mk-fillbar" role="status"><span></span><button type="button" class="btn btn-sm btn-ghost mk-clear" data-le-help="maker-sample-clear"></button></div>');
    fillBarUpdate(F, bar);
    bar.querySelector('button').onclick = function () {
      var keys = sampleKeys(F).concat(Object.keys(F.prev).filter(function (k) { var i = inputOf(F.m, k); return i && CLEARABLE[i.type] && !F.typed[k]; }));
      keys.forEach(function (k) { delete F.values[k]; delete F.prev[k]; F.typed[k] = 1; });
      renderForm(F); schedule(F, 0);
      var first = F.form.querySelector('.mk-field input:not([type=checkbox]):not([type=color]), .mk-field textarea');
      if (first && !coarse()) first.focus({ preventScroll: true });
      F.c.toast(keys.length === 1 ? 'Cleared 1 field' : 'Cleared ' + keys.length + ' fields');
    };
    return bar;
  }
  function fillBarUpdate(F, bar) {
    bar = bar || (F.form && F.form.querySelector('.mk-fillbar'));
    if (!bar) return;
    var s = sampleKeys(F).length, p = Object.keys(F.prev).filter(function (k) { return !F.typed[k]; }).length;
    bar.hidden = !s && !p;
    bar.querySelector('span').innerHTML = s ? 'These are <b>sample words</b>. Type over them or press Clear the sample.' : '<b>From your last ' + esc(lowerName(F.m.name)) + '</b>. Change anything, or press Start empty.';
    bar.querySelector('button').textContent = s ? 'Clear the sample' : 'Start empty';
  }
  function coarse() { try { return window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } }

  /* Full form: the essentials open, then the look, then "More details" (common) and "More options" (advanced) folded;
     inputs the business does not need are hidden behind one button. */
  var TIERS = [['common', 'More details', 'maker-fold-common'], ['advanced', 'More options', 'maker-fold-advanced']];
  function renderFull(F) {
    var m = F.m;
    /* The profile bar sits just above the fields it fills; the first-run card (le-profile-ui.js) stands in for it
       while it is open. */
    var ask = F.form.querySelector('.bp-prompt');
    F.form.innerHTML = '';
    F.node.classList.remove('is-intro', 'is-last');
    if (ask) F.form.appendChild(ask);
    if (F.profile && !schoolMaker(F.m) && !(ask && F.profile.isEmpty())) F.form.appendChild(profileBar(F));
    F.form.appendChild(fillBar(F));
    var by = { essential: [], common: [], advanced: [] }, hidden = [], looks = [];
    F.meta.forEach(function (x) {
      if (x.input.ui === 'qrlook') looks.push(x.input);
      else if (x.hidden) (F.showHidden ? by.advanced : hidden).push(x.input);
      else by[x.priority === 'essential' || x.priority === 'common' ? x.priority : 'advanced'].push(x.input);
    });
    addFields(F, F.form, by.essential);
    F.form.appendChild(stylePicker(F));
    F.form.appendChild(sizeField(F));
    /* The QR style is part of the look: a strip of real renders right under the size. */
    addFields(F, F.form, looks);
    TIERS.forEach(function (t) {
      var list = by[t[0]];
      if (!list.length) return;
      var d = el('<details class="le-fold mk-tier"><summary data-le-help="' + t[2] + '"><span>' + t[1] + '</span> <small>' + list.length + '</small></summary><div class="mk-tier-body"></div></details>');
      d.setAttribute('data-le-fold', 'mk-tier-' + m.id + '-' + t[0]);
      d.setAttribute('data-tier', t[0]);
      /* A value in use in here (different from the sample) opens the fold by itself. */
      if (list.some(function (inp) { var v = F.values[inp.key]; return v != null && v !== '' && !(Array.isArray(v) && !v.length) && JSON.stringify(v) !== JSON.stringify((F.sample || {})[inp.key]); })) { d.open = true; d.setAttribute('data-le-active', '1'); }
      foldDesc(d, list);
      addFields(F, d.querySelector('.mk-tier-body'), list);
      F.form.appendChild(d);
    });
    if (hidden.length) {
      var b = el('<button type="button" class="btn btn-sm btn-ghost mk-hidden-btn" data-le-help="maker-hidden-fields"></button>');
      b.textContent = 'Show ' + hidden.length + (hidden.length === 1 ? ' field' : ' fields') + ' your business usually skips';
      b.onclick = function () { F.showHidden = true; renderForm(F); var d = F.form.querySelector('details.mk-tier[data-tier="advanced"]'); if (d) { d.open = true; d.scrollIntoView({ block: 'nearest' }); } };
      F.form.appendChild(b);
    }
  }

  /* ---------- Guided form: one question a screen, then the look ---------- */
  function setMode(F, mode, remember) {
    if (mode !== 'wizard' && mode !== 'full') return;
    if (remember) rememberMode(F.m.id, mode);
    if (F.mode === mode) return;
    F.mode = mode;
    if (mode === 'wizard' && F.wiz.i < 0) F.wiz.i = 0;
    var keep = F.form.querySelector('.bp-prompt');
    renderForm(F);
    if (keep && !F.form.querySelector('.bp-prompt')) F.form.insertBefore(keep, F.form.firstChild);
    F.form.scrollTop = 0;
    focusFirst(F);
  }
  /* The on-screen keyboard. Android shrinks the window (the stylesheet's short-screen rules then apply by themselves);
     iOS keeps the window and covers its lower part, which only visualViewport tells. Either way: the sheet ends where
     the keyboard starts, so Make it stays in reach, the preview gets small (.is-kbd), and the field being typed in is
     brought between the two. */
  function watchView(F) {
    var vv = window.visualViewport, node = F.node, raf = 0, settle = 0;
    function typing() { var a = document.activeElement; return !!(a && node.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !/^(checkbox|radio|file|color|button|range)$/.test(a.type || '')); }
    function fit() {
      raf = 0;
      if (ST.form !== F) return;
      var cover = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
      var kb = cover > 120 && typing();
      node.style.top = kb ? Math.round(vv.offsetTop) + 'px' : '';
      node.style.bottom = kb ? 'auto' : '';
      node.style.height = kb ? Math.round(vv.height) + 'px' : '';
      var was = node.classList.contains('is-kbd');
      var short = kb || (typing() && coarse() && window.innerHeight < 560 && window.innerWidth < 900);
      node.classList.toggle('is-kbd', short);
      fitStrip(F);
      /* The studio's message bar shows above the sheet (studio-makers.css): it sits just over the buttons, so a
         message still on screen from the last make never covers Make it. */
      var foot = node.querySelector('.mk-foot');
      if (foot) document.body.style.setProperty('--mk-foot', Math.max(0, Math.round(window.innerHeight - foot.getBoundingClientRect().top)) + 'px');
      if (short && (!was || kb)) { reveal(); clearTimeout(settle); settle = setTimeout(function () { if (ST.form !== F || !node.classList.contains('is-kbd')) return; reveal(); settle = setTimeout(function () { if (ST.form === F && node.classList.contains('is-kbd')) reveal(); }, 400); }, 260); }   /* again once the smaller preview has settled */
    }
    function reveal() {
      var a = document.activeElement, body = node.querySelector('.mk-body'), pv = node.querySelector('.mk-preview');
      if (!a || !body || !body.contains(a) || !pv) return;
      var r = a.getBoundingClientRect(), b = body.getBoundingClientRect(), top = pv.getBoundingClientRect().bottom + 8, ft = node.querySelector('.mk-foot'), bottom = Math.min(b.bottom, ft ? ft.getBoundingClientRect().top : b.bottom, vv ? vv.offsetTop + vv.height : b.bottom) - 8;
      if (r.top < top) body.scrollTop -= top - r.top;
      else if (r.bottom > bottom) body.scrollTop += Math.min(r.bottom - bottom, r.top - top);
    }
    function later() { if (!raf) raf = requestAnimationFrame(fit); }
    function focused() { later(); setTimeout(later, 350); }
    if (vv) { vv.addEventListener('resize', later); vv.addEventListener('scroll', later); }
    window.addEventListener('resize', later);
    node.addEventListener('focusin', focused);
    node.addEventListener('focusout', focused);
    node.addEventListener('animationend', later);
    node.addEventListener('transitionend', later);
    later(); setTimeout(later, 500);   /* again once the sheet has slid in */
    return function () {
      document.body.style.removeProperty('--mk-foot');
      if (vv) { vv.removeEventListener('resize', later); vv.removeEventListener('scroll', later); }
      window.removeEventListener('resize', later);
      if (raf) cancelAnimationFrame(raf);
      clearTimeout(settle);
    };
  }
  function focusFirst(F) {
    if (!F.form) return;
    var f;
    if (F.mode === 'wizard') {
      /* On phones the keyboard would cover the preview: the question takes focus, the person taps the field. */
      f = F.wiz.i >= 0 && !coarse() && !F.plan.steps[F.wiz.i].look ? F.form.querySelector('.mk-wiz-step input:not([type=checkbox]):not([type=color]):not([type=file]), .mk-wiz-step textarea, .mk-wiz-step select, .mk-wiz-step .mk-opt[aria-checked="true"]') : null;
      f = f || F.form.querySelector('.mk-wiz-q') || F.form.querySelector('.mk-wiz-choice');
    } else if (!coarse()) f = F.form.querySelector('.mk-field[data-key] input:not([type=checkbox]):not([type=color]):not([type=file]), .mk-field[data-key] textarea') || F.form.querySelector('.mk-style[aria-pressed="true"]');
    f = f || F.node.querySelector('.mk-titles h2');
    if (f) try { f.focus({ preventScroll: true }); } catch (e) {}
  }
  function go(F, i) {
    var n = F.plan.steps.length;
    i = Math.max(-1, Math.min(n - 1, i));  /* -1: back to the start */
    var back = i < F.wiz.i;
    F.wiz.i = i;
    renderForm(F);
    var st = F.form.querySelector('.mk-wiz-step');
    if (st) st.classList.add(back ? 'is-back' : 'is-fwd');
    F.form.scrollTop = 0;
    var body = F.node.querySelector('.mk-body');
    if (body && body.scrollTop > 0 && window.innerWidth < 900) body.scrollTop = 0;
    focusFirst(F);
  }
  /* Next checks this screen's answers (a required one left empty, a value the maker refuses) before moving on. */
  function next(F) {
    var step = F.plan.steps[F.wiz.i];
    if (!step) return;
    if (step.keys.length) {
      var vals = clone(F.values);
      F.m.inputs.forEach(function (inp) { if (inp.today && !vals[inp.key]) vals[inp.key] = today(); });
      var errs = (M.validate(F.m.id, vals).errors || []).filter(function (e) { return step.keys.indexOf(e.key) >= 0; });
      if (errs.length) {
        showErrors(F, errs);
        var bad = F.form.querySelector('[aria-invalid="true"]');
        if (bad) bad.focus();
        return;
      }
    }
    go(F, F.wiz.i + 1);
  }
  function renderWizard(F) {
    var c = F.c, m = F.m, steps = F.plan.steps, i = F.wiz.i, n = steps.length;
    var ask = F.form.querySelector('.bp-prompt');
    F.form.innerHTML = '';
    F.node.classList.toggle('is-intro', i < 0);
    F.node.classList.toggle('is-last', i === n - 1);
    var wiz = el('<div class="mk-wiz"></div>');
    F.form.appendChild(wiz);
    if (i < 0) {
      /* The start: the design is already complete (profile, last time or sample); choose how to fill it in. */
      var asks = n - 1, intro = el('<div class="mk-wiz-step mk-wiz-intro">' +
        '<h3 class="mk-wiz-q" tabindex="-1">Let’s make your ' + esc(lowerName(m.name)) + '</h3>' +
        '<p class="mk-wiz-sub">' + (Object.keys(F.from).length && !schoolMaker(m) ? 'Your business details are already in. ' : '') + 'The preview is already a finished design. Press <b>Make it</b> to use it as it is, or change the words first:</p>' +
        '<div class="mk-wiz-choices" role="group" aria-label="Change the words first">' +
        '<button type="button" class="mk-wiz-choice is-main" data-le-help="maker-mode-guided"><span class="mk-wiz-ic" aria-hidden="true">' + c.ic('wand') + '</span><span class="mk-wiz-ct"><b>Change the words step by step</b><small>' + n + ' short steps, ending with a pick of look</small></span>' + c.ic('right') + '</button>' +
        '<button type="button" class="mk-wiz-choice" data-le-help="maker-mode-full"><span class="mk-wiz-ic" aria-hidden="true">' + c.ic('list') + '</span><span class="mk-wiz-ct"><b>Change everything on one page</b><small>Every field together, the rarely used parts folded away</small></span>' + c.ic('right') + '</button>' +
        '</div></div>');
      var cs = intro.querySelectorAll('.mk-wiz-choice');
      cs[0].onclick = function () { rememberMode(m.id, 'wizard'); go(F, 0); };
      cs[1].onclick = function () { setMode(F, 'full', true); };
      intro.appendChild(makerClip(m));
      wiz.appendChild(intro);
      if (ask) wiz.appendChild(ask);
      if (F.profile && !schoolMaker(m) && !(ask && F.profile.isEmpty())) wiz.appendChild(profileBar(F));
      var fb = fillBar(F);
      fb.classList.add('is-quiet');
      wiz.appendChild(fb);
      return;
    }
    var step = steps[i];
    var top = el('<div class="mk-wiz-top"><span class="mk-wiz-count" data-le-help="maker-wizard-progress">' + (step.look ? 'Last step' : 'Step ' + (i + 1) + ' of ' + n) + '</span>' +
      (step.look ? '' : '<button type="button" class="mk-wiz-skipall" data-le-help="maker-wizard-skip-all">Skip to the look</button>') + '</div>');
    var bar = el('<div class="mk-wiz-bar" role="progressbar" aria-valuemin="1"></div>');
    bar.setAttribute('aria-valuemax', String(n)); bar.setAttribute('aria-valuenow', String(i + 1)); bar.setAttribute('aria-label', 'Step ' + (i + 1) + ' of ' + n);
    for (var k = 0; k < n; k++) bar.appendChild(el('<i class="' + (k < i ? 'is-done' : k === i ? 'is-now' : '') + '"></i>'));
    wiz.appendChild(top);
    wiz.appendChild(bar);
    var sk = top.querySelector('.mk-wiz-skipall');
    if (sk) sk.onclick = function () { go(F, n - 1); };
    var box = el('<div class="mk-wiz-step"><h3 class="mk-wiz-q" tabindex="-1"></h3></div>');
    box.querySelector('h3').textContent = step.title;
    if (step.sub) { var sub = el('<p class="mk-wiz-sub"></p>'); sub.textContent = step.sub; box.appendChild(sub); }
    if (ask && i === 0) box.appendChild(ask);
    wiz.appendChild(box);
    if (step.look) {
      box.setAttribute('data-le-help', 'maker-wizard-look');
      box.appendChild(stylePicker(F));
      box.appendChild(sizeField(F));
      addFields(F, box, F.m.inputs.filter(function (x) { return x.ui === 'qrlook'; }));
      return;
    }
    var inputs = step.keys.map(function (key) { return inputOf(m, key); }).filter(Boolean);
    var fields = el('<div class="mk-wiz-fields"></div>');
    addFields(F, fields, inputs, { big: true, solo: inputs.length === 1 && inputs[0].type !== 'toggle', skipHint: step.sub });
    box.appendChild(fields);
  }
  /* "From your business profile": what it filled, a one-tap refill that keeps typed fields, and the editor. */
  function profileBar(F) {
    var Pf = F.profile, n = Object.keys(F.from || {}).length, empty = Pf.isEmpty();
    var bar = el('<div class="mk-prof" data-le-help="profile-maker-bar"><span></span></div>');
    var txt = bar.querySelector('span'), acts = el('<div class="mk-prof-acts"></div>');
    if (empty) txt.innerHTML = '<b>Business profile</b> · save your details once and they fill in here.';
    else txt.innerHTML = n ? '<b>' + n + (n === 1 ? ' field' : ' fields') + '</b> from your business profile' : '<b>Business profile</b> ready';
    if (!empty) {
      var use = el('<button type="button" class="btn btn-sm" data-le-help="profile-use">Use profile</button>');
      use.onclick = function () {
        var pre = Pf.prefill(F.m, F.values, { force: true, from: F.from, typed: F.typed });
        F.values = pre.values; F.from = pre.from;
        renderForm(F); schedule(F, 0);
        var k = pre.kept.length;
        F.c.toast(k ? 'Filled from your profile. Kept ' + k + (k === 1 ? ' field' : ' fields') + ' you typed.' : 'Filled from your business profile');
      };
      acts.appendChild(use);
    }
    var ed = el('<button type="button" class="btn btn-sm btn-ghost" data-le-help="profile-open">' + (empty ? 'Set up' : 'Edit') + '</button>');
    ed.onclick = function () { Pf.open({ where: 'makers' }); };
    acts.appendChild(ed);
    bar.appendChild(acts);
    return bar;
  }
  /* More than five sizes (the menu's pages, folds, tents and screens): one select, grouped by each size's group. */
  function sizeSelect(m, F, onSize) {
    var sel = el('<select class="sx-input mk-size-select" aria-label="Size" data-le-help="maker-size"></select>'), groups = {};
    m.sizes.forEach(function (s) {
      var host = sel;
      if (s.group) { if (!groups[s.group]) { groups[s.group] = document.createElement('optgroup'); groups[s.group].label = s.group; sel.appendChild(groups[s.group]); } host = groups[s.group]; }
      var op = document.createElement('option');
      op.value = s.id; op.textContent = s.name + (s.print ? ' · ' + s.print.w + ' × ' + s.print.h + ' mm' : ' · ' + s.w + ' × ' + s.h);
      host.appendChild(op);
    });
    sel.value = F.size;
    sel.addEventListener('change', function () { onSize(sel.value); });
    return sel;
  }
  function showErrors(F, errors) {
    F.form.querySelectorAll('.mk-field').forEach(function (n) {
      var e = n.querySelector('.mk-err');
      if (!e) return;
      var hit = errors.filter(function (x) { return x.key === n.getAttribute('data-key'); })[0];
      e.hidden = !hit;
      e.textContent = hit ? hit.message : '';
      for (var d = hit && n.parentNode; d && d !== F.form; d = d.parentNode) if (d.tagName === 'DETAILS') d.open = true;
      n.querySelectorAll('input,textarea,select').forEach(function (i) { if (hit) i.setAttribute('aria-invalid', 'true'); else i.removeAttribute('aria-invalid'); });
    });
  }
  function schedule(F, ms) {
    clearTimeout(F.timer);
    refreshThumbs(F);
    var token = ++F.token;
    var busy = F.node.querySelector('.mk-busy');
    /* Busy shows with the tap (not after the wait below); the picture on screen stays until the next one is ready. */
    if (busy) busy.hidden = false;
    previewFail(F, false);
    F.timer = setTimeout(function () {
      if (LE.fb) LE.fb.work(F.canvas, true);
      var vals = clone(F.values);
      images(F.c, F.m, vals).then(function (imgs) {
        if (token !== F.token) return null;
        return M.build(F.m.id, vals, { style: F.style, size: F.size, images: imgs, names: namesOf(F.c, F.m, vals), brand: buildBrand(F) }).then(function (out) {
          if (token !== F.token) return null;
          notes(F, out.warnings);
          var box = F.canvas.getBoundingClientRect();
          var dpr = Math.min(2, window.devicePixelRatio || 1);
          var edge = Math.max(320, Math.round(Math.max(box.width, box.height) * dpr));
          pagesNote(F, out.pages.length);
          if (out.pages.length < 2) return M.renderPage(out.pages[0], { images: imgs, maxEdge: edge });
          /* Long runs (a 50-page catalogue) are virtualised: only the first pages are drawn, the note gives the count. */
          var shown = out.pages.slice(0, PREVIEW_PAGES);
          var small = Math.max(240, Math.round(edge / Math.min(shown.length, 3)));
          return Promise.all(shown.map(function (pg) { return M.renderPage(pg, { images: imgs, maxEdge: small }); })).then(strip);
        });
      }).then(function (cv) {
        if (!cv || token !== F.token) return;
        if (!cv.width || !cv.height) throw new Error('empty picture');
        cv.className = 'mk-render';
        F.canvas.innerHTML = '';
        F.canvas.appendChild(cv);
        fitStrip(F);
        if (LE.fb) LE.fb.work(F.canvas, false);
        if (busy) busy.hidden = true;
        showErrors(F, []);
      }).catch(function (err) {
        if (token !== F.token) return;
        if (LE.fb) LE.fb.work(F.canvas, false);
        if (busy) busy.hidden = true;
        /* A value the maker refuses is shown under its field; anything else (the picture could not be drawn: memory, a
           photo that will not open) is said over the preview, with the last good picture left in place. */
        if (err && err.errors) { showErrors(F, err.errors.filter(function (e) { return !e.required; })); return; }
        if (window.console && console.warn) console.warn('maker preview', err);
        previewFail(F, true);
      });
    }, ms == null ? 180 : ms);
  }

  /* "The preview could not be updated" over the preview, with Try again. The form and Make it keep working. */
  function previewFail(F, on) {
    var host = F.node && F.node.querySelector('.mk-preview');
    if (!host) return;
    var n = host.querySelector('.mk-pfail');
    if (!on) { if (n) n.remove(); return; }
    if (n) return;
    n = el('<p class="mk-pfail" role="alert"><span>The preview could not be updated. Your details are safe.</span><button type="button" class="btn btn-ghost btn-sm mk-retry">Try again</button></p>');
    n.querySelector('button').onclick = function () { schedule(F, 0); };
    host.appendChild(n);
  }
  /* Several pages on a phone: fitted to the width they would be a few millimetres tall, so the strip keeps a readable
     height and scrolls sideways, with the next page peeking in (studio-makers.css .is-strip). Run again when the
     window changes (a turned phone, the keyboard). */
  function fitStrip(F) {
    var cv = F.canvas && F.canvas.querySelector('canvas.mk-render'), wide = false;
    if (!cv) return;
    cv.style.height = '';
    F.canvas.classList.remove('is-strip');
    if (cv._strip && phoneSheet()) {
      var pb = F.canvas.getBoundingClientRect();
      wide = pb.width > 0 && pb.height > 0 && pb.width * cv.height / cv.width < pb.height * 0.6;
      if (wide) cv.style.height = Math.round(Math.max(72, Math.min(pb.height, pb.width * 0.8 / (cv._ratio || 1)))) + 'px';
    }
    F.canvas.classList.toggle('is-strip', wide);
  }
  function phoneSheet() { try { return window.matchMedia('(max-width: 899px)').matches && !window.matchMedia('(max-height: 520px) and (min-width: 560px)').matches; } catch (e) { return false; } }
  var PREVIEW_PAGES = 6;
  /* "5 pages" (or "50 pages · first 6 shown") over the preview of a multi-page make. */
  function pagesNote(F, n) {
    var host = F.node.querySelector('.mk-preview'), note = host.querySelector('.mk-pages');
    if (n < 2) { if (note) note.remove(); return; }
    if (!note) {
      note = el('<span class="mk-pages" role="status" style="position:absolute;left:12px;bottom:8px;font-size:11px;font-weight:650;color:var(--faint)"></span>');
      host.appendChild(note);
    }
    note.textContent = n + ' pages' + (n > PREVIEW_PAGES ? ' · first ' + PREVIEW_PAGES + ' shown' : '');
  }
  /* Several pages side by side, one height, as one preview canvas. */
  function strip(list) {
    var hh = 600, gap = 24, w = 0;
    list.forEach(function (c) { w += Math.round(c.width * hh / c.height) + gap; });
    var out = document.createElement('canvas');
    out.width = Math.max(1, w - gap); out.height = hh;
    var g = out.getContext('2d'), x = 0;
    list.forEach(function (c) { var cw = Math.round(c.width * hh / c.height); g.drawImage(c, x, 0, cw, hh); x += cw + gap; });
    out._strip = list.length;
    out._ratio = list[0].width / list[0].height;
    return out;
  }
  /* Build warnings of kind 'input' (layer = an input key) show as a note under that field, e.g. "this link is long". */
  function notes(F, warnings) {
    F.form.querySelectorAll('.mk-note').forEach(function (n) { n.remove(); });
    (warnings || []).forEach(function (w) {
      if (w.kind !== 'input') return;
      var f = F.form.querySelector('.mk-field[data-key="' + String(w.layer).replace(/[^\w-]/g, '') + '"]');
      if (f) f.insertBefore(el('<small class="mk-hint mk-note" role="status">' + esc(w.message) + '</small>'), f.querySelector('.mk-err'));
    });
  }

  /* ---------- Making ---------- */
  function make(F) {
    var c = F.c, m = F.m;
    var vals = clone(F.values);
    m.inputs.forEach(function (inp) { if (inp.today && !vals[inp.key]) vals[inp.key] = today(); });
    var v = M.validate(m.id, vals);
    if (!v.ok) {
      /* In the guided form, back to the question that needs an answer (or the full form when it is not asked). */
      if (F.mode === 'wizard') {
        var key = v.errors[0].key, at = -1;
        F.plan.steps.forEach(function (s, i) { if (at < 0 && s.keys.indexOf(key) >= 0) at = i; });
        if (at >= 0) go(F, at); else { F.mode = 'full'; renderForm(F); }
      }
      showErrors(F, v.errors);
      var first = F.form.querySelector('[aria-invalid="true"]');
      if (first) first.focus();
      return Promise.resolve(null);
    }
    rememberValues(F, v.values);
    /* Thumbnails wait while the design is made. */
    F.making = true;
    if (F.picker) { F.picker.queue = []; F.picker.eager.clear(); }
    var btn = F.node.querySelector('.mk-make');
    btn.disabled = true;
    btn.textContent = 'Making…';
    makeFail(F, '');
    return ingestSamples(c, m, v.values).then(function (finalVals) {
      return images(c, m, finalVals).then(function (imgs) {
        return M.build(m.id, finalVals, { style: F.style, size: F.size, images: imgs, names: namesOf(c, m, finalVals), brand: buildBrand(F) });
      });
    }).then(function (out) {
      var pages = out.pages.map(function (pg) { var n = normalize(pg); n.maker.sig = M.signature(n.layers); return n; });
      var edit = F.edit;
      F.made = true;
      close();
      place(c, pages, out.name, edit);
      return pages[0];
    }).catch(function (err) {
      F.making = false;
      if (ST.form !== F) return null;
      btn.disabled = false;
      btn.textContent = 'Try again';
      if (window.console && console.warn) console.warn('maker make', err);
      makeFail(F, ((err && err.message) || 'That could not be made.') + ' Nothing you typed is lost.');
      return null;
    });
  }
  /* Why Make it did not make it, above the button (role=alert). Empty text takes it away. */
  function makeFail(F, text) {
    var foot = F.node && F.node.querySelector('.mk-foot');
    if (!foot) return;
    var n = foot.querySelector('.mk-fail');
    if (!text) { if (n) n.remove(); return; }
    if (!n) { n = el('<p class="mk-warn mk-fail" role="alert"></p>'); foot.insertBefore(n, foot.firstChild); }
    n.textContent = text;
  }
  /* Placing a make. One mechanism for every maker, one page or many:
     - a new make goes on the current page when it is empty, else on new pages after the run the current page belongs to;
     - Edit details on any page remakes the run of pages that came from the same make (same maker, style, size and
       values, so hand edits and reordering elsewhere do not break it), growing or shrinking it to fit;
     - the page being looked at is replaced through history and the rest of the run in the project, and one undo (or
       redo) on that page swaps the whole run back, because studio history is per page. Leaving the page ends that link,
       like any page history. Never overwrites work outside the run. */
  function makeKey(mk) { return mk ? mk.id + '|' + mk.style + '|' + mk.size + '|' + JSON.stringify(mk.values) : ''; }
  /* The pages around the active one that came from the same make. */
  function runOf(c) {
    var P0 = c && c.S && c.S.project;
    if (!P0) return { from: 0, to: -1 };
    c.syncProject();
    var a = P0.activePage, mk = P0.pages[a] && P0.pages[a].maker, def = mk && M.get(mk.id);
    if (!def || def.maxPages < 2) return { from: a, to: a };
    var key = makeKey(mk), from = a, to = a;
    var same = function (i) { return makeKey(P0.pages[i] && P0.pages[i].maker) === key; };
    while (from > 0 && same(from - 1)) from--;
    while (to < P0.pages.length - 1 && same(to + 1)) to++;
    return { from: from, to: to };
  }
  function docKey(d) { return M.signature(d.layers) + '|' + JSON.stringify(d.maker || null) + '|' + d.width + 'x' + d.height; }
  function place(c, pages, name, edit) {
    ST.multi = null;
    var run, pos = 0;
    if (!c.S.project) { c.newDesign(pages[0].width, pages[0].height, name); run = { from: 0, to: 0 }; }
    else {
      run = runOf(c);
      var active = c.S.project.activePage;
      if (edit) pos = Math.min(active - run.from, pages.length - 1);
      else if (!c.scene.layers().length) run = { from: active, to: active };
      else {
        /* A fresh page after the run; it is the page that takes the make through history. */
        if (active !== run.to) c.switchPage(run.to);
        c.addPage(false);
        run = { from: c.S.project.activePage, to: c.S.project.activePage };
      }
    }
    if (c.hideStart) c.hideStart();
    c.syncProject();
    var p = c.S.project;
    var multi = pages.length > 1 || run.to > run.from;
    var before = multi ? { pages: clone(p.pages), active: p.activePage, key: docKey(p.pages[p.activePage]) } : null;
    if (multi) {
      var fresh = pages.slice();
      fresh[pos] = p.pages[p.activePage];
      p.pages.splice.apply(p.pages, [run.from, run.to - run.from + 1].concat(fresh));
      p.activePage = run.from + pos;
    }
    c.replaceDoc(pages[pos], true);
    c.syncProject();
    if (multi) {
      c.S.pageThumbs = {};
      ST.multi = { project: p, before: before, after: { pages: clone(p.pages), active: p.activePage, key: docKey(p.pages[p.activePage]) }, state: 'after' };
    }
    pages.forEach(function (pg) { photoIdsOfPage(pg).forEach(function (id) { if (c.mem[id] && p) p.assets[id] = c.mem[id].meta; }); });
    followName(c, name, edit);
    c.scene.select([]);
    c.fit();
    c.markDirty();
    if (c.renderFoot) c.renderFoot();
    var n = pages.length;
    c.toast(edit ? (n > 1 ? 'Remade ' + n + ' pages' : 'Page remade') : (n > 1 ? 'Made ' + n + ' pages. Tap any part to edit it.' : 'Made. Tap any part to edit it.'), { action: { label: 'Edit details', fn: function () { editDetails(c); } } });
  }
  function swapRun(c, to) {
    var R = ST.multi, p = c.S.project, snap = R[to];
    var cur = c.scene.toJSON();
    p.pages = clone(snap.pages);
    p.pages[snap.active] = cur;
    p.activePage = snap.active;
    R.state = to;
    c.S.pageThumbs = {};
    if (c.renderFoot) c.renderFoot();
    c.markDirty();
  }
  (H.change = H.change || []).push(function (c) {
    var R = ST.multi;
    if (!R || !c.S.project) return;
    if (c.S.project !== R.project) { ST.multi = null; return; }
    var key = docKey(c.scene.toJSON());
    if (R.state === 'after' && key === R.before.key && key !== R.after.key) swapRun(c, 'before');
    else if (R.state === 'before' && key === R.after.key && key !== R.before.key) swapRun(c, 'after');
  });
  (H.page = H.page || []).push(function () { ST.multi = null; });
  function photoIdsOfPage(d) {
    var out = [];
    (d.layers || []).forEach(function (l) { if (l.type === 'image' && l.src) out.push(l.src); });
    if (d.background && d.background.src) out.push(d.background.src);
    return out;
  }
  function editDetails(c) {
    var d = c.scene.toJSON();
    /* The page's maker may not have downloaded yet in this visit (the start screen loads only its own six). */
    return (d.maker && d.maker.id ? M.ready([d.maker.id]) : Promise.resolve()).then(function () {
      if (!d.maker || !M.get(d.maker.id)) { c.toast('This page was not made with a maker.'); return null; }
      return open(c, d.maker.id, { values: d.maker.values, style: d.maker.style, size: d.maker.size, edit: true, brand: d.maker.brand || null });
    });
  }

  /* ---------- Hooks into the studio ---------- */
  (function wrapApps() {
    var spec = P.apps;
    if (!spec || typeof spec.render !== 'function') return;
    var orig = spec.render;
    spec.render = function (c, body, o) {
      if (o && o.app === 'make') {
        if (!o.back) c.S.panelOpts.back = 'apps';
        return renderGallery(c, body);
      }
      return orig.apply(this, arguments);
    };
  })();
  var homeApi = {};
  (function wrapStart() {
    var orig = P._start;
    if (typeof orig !== 'function') return;
    var add = function (c, host) {
      var inner = host.querySelector('.sx-start-inner');
      /* Not on the home's results page (le-studio-home.js, /studio/?q=): it has no makers row. */
      if (!inner || inner.querySelector('.sh-sr')) return;
      var sec = el('<div class="sx-start-sec mk-start"><div class="sx-sec-head"><h2>Quick makers</h2><button type="button" class="sx-link">See all</button></div><div class="mk-row-cards"></div></div>');
      sec.querySelector('.sx-link').onclick = function () { c.openPanel('apps', { app: 'make' }); };
      /* Loaded after the start screen was drawn (docs/LOADING.md): take the place of its skeleton row. */
      var stub = inner.querySelector('.mk-start.le-load-stub');
      if (!stub && inner.querySelector('.mk-start')) return;
      var hero = inner.querySelector('.sx-hero');
      if (stub) stub.parentNode.replaceChild(sec, stub);
      else if (hero && hero.nextSibling) inner.insertBefore(sec, hero.nextSibling); else inner.appendChild(sec);
      var row = sec.querySelector('.mk-row-cards');
      /* No maker code downloads for this row when its six have ready-made pictures (THUMBS); otherwise only those six
         makers do, not all forty. A card's maker downloads when it is opened. */
      var start = M.START || [];
      var quick = start.length && start.every(function (id) { return THUMBS[id]; });
      (quick ? Promise.resolve(start.map(function (id) { return { id: id, name: THUMBS[id][1] }; })) : M.ready(start.length ? start : null)).then(function (list) {
        list.slice(0, 6).forEach(function (m) { row.appendChild(card(c, m, true)); });   /* one row of six, as on the studio home (WP5) */
        lazyThumbs(row);
      });
    };
    P._start = function (c, host) { orig.apply(this, arguments); add(c, host); };
    /* The studio home (le-studio-home.js) draws its own "Quick makers" skeleton and asks for the row again when it switches
       back to its home view: fillStart(ctx, #sx-start). cards(ctx, host, n) fills host with n maker cards (0: all) and
       resolves with how many makers there are (the home's "Quick makers" view). */
    homeApi.fillStart = add;
    homeApi.cards = function (c, host, n) {
      return M.ready().then(function (list) { host.innerHTML = ''; (n ? list.slice(0, n) : list).forEach(function (m) { host.appendChild(card(c, m, true)); }); lazyThumbs(host); return list.length; });
    };
    var cx = window.LEStudio;
    if (cx && cx.E && cx.E.start && !cx.E.start.hidden) add(cx, cx.E.start);
  })();
  var MAKE_FALLBACK = { menu: 'catalogue', weddingsuite: 'eventkit' };
  (H.ready = H.ready || []).push(function (c) {
    var q = new URLSearchParams(location.search);
    var id = q.get('make');
    if (!id) return;
    id = id.replace(/[^a-z0-9-]/g, '').slice(0, 40);
    M.ready().then(function () {
      /* A link to a maker this copy does not have (an older cache, a maker still on its way): open the closest one,
         or the makers gallery, rather than leave a blank studio (docs/SITE.md "Deep links"). */
      if (!M.get(id)) {
        var alt = MAKE_FALLBACK[id];
        if (alt && M.get(alt)) { id = alt; }
        else { c.toast('There is no maker called “' + id + '”. Here are all the makers.'); c.openPanel('apps', { app: 'make' }); return; }
      }
      var raw = q.get('v');
      var opts = {};
      if (raw != null) {
        var d = M.decodeValues(id, raw);
        if (d.ok) opts.values = d.values;
        else c.toast('The details in that link could not be used, so the form starts fresh.');
      }
      var st = (q.get('style') || '').replace(/[^\w-]/g, ''), sz = (q.get('size') || '').replace(/[^\w-]/g, '');
      var m = M.get(id);
      if (m.styles.some(function (s) { return s.id === st; })) opts.style = st;
      if (m.sizes.some(function (s) { return s.id === sz; })) opts.size = sz;
      open(c, id, opts);
    });
  });

  /* ---------- Name and file name follow the details ----------
     The design is named from what it was made for ("Certificate - Priya Sharma"). Edit details renames it again while the
     name is still the one the maker gave (so a name the person chose stays theirs), and the file name that will be saved
     is shown in the title area and in the Download panel. */
  ST.auto = {};
  function nameHead(s) { var i = String(s || '').indexOf(' - '); return i > 0 ? s.slice(0, i) : null; }
  function followName(c, name, edit) {
    var p = c.S && c.S.project;
    if (!p || !name) return;
    var cur = String(p.name || '').replace(/\s*\u2014\s*/g, ' - '), untitled = !cur || cur === 'Untitled design';
    var ours = untitled || cur === ST.auto[p.id] || (!!nameHead(cur) && nameHead(cur) === nameHead(name));
    ST.auto[p.id] = name;
    if (!(untitled || (edit && ours))) return;
    p.name = name.slice(0, 120);
    var inp = document.getElementById('sx-name');
    if (inp) inp.value = p.name;
    paintFileName(c);
    setTimeout(function () { paintFileName(c); }, 0);
  }
  /* The file Download will save right now ("certificate-priya-sharma.png"), as the Download panel shows it. */
  function fileNameOf(c, typed) {
    var p = c.S && c.S.project;
    if (!p) return '';
    var o = c.S.exportOpts || {}, fmt = o.format || 'png';
    /* A print design downloads as a PDF unless the person picked another type for it (le-studio-export.js, autoDefaults). */
    if (c.doc && c.doc().print && !(c.S.exportMine && c.S.exportMine[p.id + '|print'])) fmt = 'pdf';
    var ext = fmt === 'jpeg' ? 'jpg' : fmt;
    var base = c.safeName(typed != null ? typed : p.name);
    var n = c.exportPages ? c.exportPages().length : p.pages.length;
    if (fmt !== 'pdf' && o.pages === 'all' && n > 1) return base + '.zip';
    return base + '.' + ext;
  }
  function hasMaker(c) { var p = c.S && c.S.project; return !!(p && p.pages.some(function (pg) { return pg && pg.maker; })); }
  function paintFileName(c) {
    var t = c.E && c.E.head && c.E.head.querySelector('.sx-title');
    if (!t) return;
    var cur = t.querySelector('.mk-fname');
    if (!hasMaker(c)) { if (cur) cur.remove(); return; }
    var txt = 'Saves as ' + fileNameOf(c);
    if (!cur) {
      cur = el('<span class="mk-fname" data-le-help="export.name"></span>');
      var lab = t.querySelector('.sx-name');
      if (lab && lab.nextSibling) t.insertBefore(cur, lab.nextSibling); else t.appendChild(cur);
    }
    if (cur.textContent !== txt) cur.textContent = txt;
  }
  /* What on the page is still the maker's sample: [{ label, value }], across the pages made with a maker. */
  function sampleLeft(c) {
    var p = c.S && c.S.project, seen = {}, out = [];
    if (!p) return Promise.resolve(out);
    c.syncProject();
    var ids = [];
    p.pages.forEach(function (pg) { var mk = pg && pg.maker; if (mk && ids.indexOf(mk.id) < 0) ids.push(mk.id); });
    if (!ids.length) return Promise.resolve(out);
    return M.ready(ids).then(function () {
      p.pages.forEach(function (pg) {
        var mk = pg && pg.maker, def = mk && M.get(mk.id);
        if (!def || !def.sample || !def.sample.values) return;
        def.inputs.forEach(function (inp) {
          if (!/^(text|longtext|list|table)$/.test(inp.type)) return;
          var k = inp.key, v = mk.values && mk.values[k], s = def.sample.values[k], id = mk.id + '.' + k;
          if (seen[id] || v == null || v === '' || s == null || !sameVal(v, s)) return;
          seen[id] = 1;
          out.push({ label: inp.label || k, value: Array.isArray(v) ? v.slice(0, 2).join(', ') : String(v).slice(0, 40) });
        });
      });
      return out;
    }).catch(function () { return out; });
  }
  function sampleNote(c, body) {
    if (body.querySelector('.mk-sample-warn')) return;
    sampleLeft(c).then(function (left) {
      if (!left.length || !body.isConnected || c.S.panel !== 'export' || body.querySelector('.mk-sample-warn')) return;
      var list = left.slice(0, 3).map(function (x) { return x.label + ' (' + x.value + ')'; }).join(', ');
      var n = el('<div class="mk-sample-warn" role="status"><span class="mk-tag">Sample</span><p>This still has sample details: ' + esc(list) + (left.length > 3 ? ' and more' : '') + '. You can download it as it is, or edit the details first.</p><button type="button" class="btn btn-sm" data-act="mk-edit-details">Edit details</button></div>');
      n.querySelector('button').onclick = function () { if (c.closePanel) c.closePanel(); editDetails(c); };
      body.insertBefore(n, body.firstChild);
    });
  }
  (H.ready = H.ready || []).push(function (c) {
    if (!c.E || !c.E.panelBody) return;
    var busy = false;
    function exportNote(body) {
      var nm = body.querySelector('.sx-field[data-le-help="export.name"]');
      if (nm && !body.querySelector('.mk-fname-note')) {
        var inp = nm.querySelector('input'), note = el('<p class="sx-note mk-fname-note" aria-live="polite"></p>');
        var show = function () { note.innerHTML = 'File name: <b>' + esc(fileNameOf(c, inp.value)) + '</b>'; };
        show(); inp.addEventListener('input', show);
        var info = body.querySelector('.sx-export-info');
        if (info) body.insertBefore(note, info); else body.appendChild(note);
      }
    }
    new MutationObserver(function () {
      if (busy) return;
      busy = true;
      try { paintFileName(c); if (c.S.panel === 'export' && c.E.panelBody.querySelector('.sxe-body, .sx-export-info') && hasMaker(c)) { sampleNote(c, c.E.panelBody); exportNote(c.E.panelBody); } } finally { busy = false; }
    }).observe(c.E.panelBody, { childList: true });
    if (c.E.head) new MutationObserver(function () { paintFileName(c); }).observe(c.E.head, { childList: true });
    if (c.E.head) c.E.head.addEventListener('change', function () { setTimeout(function () { paintFileName(c); }, 0); });
    paintFileName(c);
  });

  window.LEStudioMakers = {
    open: function (id, opts) { return open(window.LEStudio, id, opts); },
    close: close,
    edit: function () { return editDetails(window.LEStudio); },
    make: function () { return ST.form ? make(ST.form) : Promise.resolve(null); },
    form: function () { return ST.form; },
    /* The guided form ('wizard') or the full form ('full'), and the guided screen shown (-1: the start). */
    mode: function (m) { var F = ST.form; if (!F) return null; if (m) setMode(F, m, true); return F.mode; },
    step: function (i) { var F = ST.form; if (!F) return null; if (i != null && F.mode === 'wizard') go(F, i); return F.mode === 'wizard' ? F.wiz.i : null; },
    next: function () { var F = ST.form; if (F && F.mode === 'wizard') next(F); },
    fallback: MAKE_FALLBACK,
    fileName: function () { return fileNameOf(window.LEStudio); },
    sampleLeft: function () { return sampleLeft(window.LEStudio); },
    fillStart: function (c, host) { return homeApi.fillStart && homeApi.fillStart(c, host); },
    cards: function (c, host, n) { return homeApi.cards(c, host, n); },
    renderGallery: renderGallery,
    normalize: normalize,
    /* scripts/maker-thumbs.js: the live picture of a maker's card, and the ready-made ones this copy ships. */
    thumbCanvas: function (id) { return M.ready([id]).then(function () { return thumbCanvas(id); }); },
    thumbs: function () { return JSON.parse(JSON.stringify(THUMBS)); }
  };
})();

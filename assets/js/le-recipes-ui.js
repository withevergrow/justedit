/* JustEdit recipe studio (/recipes/studio/): library with live previews, filters by occasion and style, favourites,
   a detail view that is also an editor (switch steps off, reorder them, set each step's strength, rename, duplicate,
   save), share links (#r=...) and import.
   Recipes are validated by LE.recipes.validate before anything is shown, saved or run. Per-step strength is not a new
   field: it is folded into the step's own values (toward each value's "no change" point) when a recipe is previewed,
   saved, shared or downloaded, so every file stays a plain .jerecipe (docs/FORMAT-WORKFLOW.md). */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.recipes) return;
  var R = LE.recipes;
  var PK = R.packs || null;
  function $(id) { return document.getElementById(id); }
  /* Recipes 2.0 (Expert looks, le-recipes-v2.js): shown with an "Expert" tag and opened in the studio, where they are drawn. */
  var R2 = LE.recipes2 || null;
  function isX(wf) { return !!(R2 && R2.isV2(wf)); }
  function countText(wf) { var n = isX(wf) ? wf.fx.length : wf.steps.length; return isX(wf) ? (n ? n + (n === 1 ? ' effect' : ' effects') : 'Expert look') : n + (n === 1 ? ' step' : ' steps'); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function say(msg) { if (window.IT && IT.say) IT.say(msg, 3200); }
  function save(blob, name) {
    if (window.IT && IT.download) { IT.download(blob, name); return; }
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  }
  function release(cv) { if (cv && cv.getContext) { cv.width = 0; cv.height = 0; } }
  var ROOT = document.documentElement.getAttribute('data-root') || '../';
  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ICON = {
    studio: '<path d="M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M8 21h8M12 17v4"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    share: '<path d="M12 15V4M7 9l5-5 5 5"/><path d="M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5"/>',
    save: '<path d="M6 3h9l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M8 3v5h7M8 21v-7h8v7"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    file: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>',
    image: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.4"/><path d="m21 15-4.2-4.2a1.5 1.5 0 0 0-2.1 0L7 18"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    up: '<path d="m6 15 6-6 6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    grip: '<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>',
    reset: '<path d="M4 12a8 8 0 1 0 2.3-5.6"/><path d="M4 4v4h4"/>'
  };
  function icon(name) { return '<svg data-icon="' + name + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[name] + '</svg>'; }

  var ST = { photo: null, photoFull: null, photoName: '', photoKey: 'covers', q: '', cat: 'all', detail: null, mode: null, shared: null, opener: null, draft: null, view: 'split' };

  /* ---------- Favourites: a list of recipe ids on this device (never a recipe) ---------- */
  var FAV_KEY = 'le-recipe-favs';
  var FAV_ID = /^[a-z0-9-]{1,60}$/;
  var Fav = {
    all: function () {
      try {
        var v = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
        return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string' && FAV_ID.test(x); }).slice(0, 200) : [];
      } catch (e) { return []; }
    },
    has: function (id) { return this.all().indexOf(id) >= 0; },
    toggle: function (id) {
      if (!FAV_ID.test(String(id))) return false;
      var list = this.all(), i = list.indexOf(id), on = i < 0;
      if (on) list.unshift(id); else list.splice(i, 1);
      try { localStorage.setItem(FAV_KEY, JSON.stringify(list.slice(0, 200))); } catch (e) { say('This device has no room left to keep favourites.'); }
      return on;
    }
  };

  /* ---------- Images ---------- */
  var covers = {};
  /* Cover ids: occasion photos (rcp-wedding-01), collage photos (arch-01) or the bundled stock library (people-photo-18 → stock/people-photo/people-photo-18.webp). */
  var COLLAGE = /^(arch|books|garden|nature|paper|people|screen|sky|soft|still|street|travel)-\d{2}$/;
  var STOCK = /^([a-z]+(?:-[a-z]+){0,2})-\d{2,3}$/;
  function coverOk(id) { return !!id && ((PK && PK.isCover(id)) || COLLAGE.test(id) || STOCK.test(id)); }
  function coverUrl(id) {
    if (PK && PK.isCover(id)) return PK.coverUrl(id, ROOT);
    if (COLLAGE.test(id)) return ROOT + 'assets/photos/collage/' + id + '.jpg';
    return ROOT + 'assets/photos/stock/' + STOCK.exec(id)[1] + '/' + id + '.webp';
  }
  function loadCover(id) {
    if (!covers[id]) {
      covers[id] = fetch(coverUrl(id)).then(function (r) {
        if (!r.ok) throw new Error('missing');
        return r.blob();
      }).then(function (b) { return LE.load(new File([b], id + (b.type === 'image/webp' ? '.webp' : '.jpg'), { type: b.type || 'image/jpeg' })); }).then(function (cv) {
        var small = LE.fit(cv, 1000);
        release(cv);
        return small;
      });
      covers[id].catch(function () { delete covers[id]; });
    }
    return covers[id];
  }
  var samples = {};
  function sample(wf) {
    var kind = wf && wf.metadata.category === 'portrait' ? 'portrait' : 'scene';
    if (!samples[kind]) samples[kind] = LE.fit(LE.sample(kind), 1000);
    return samples[kind];
  }
  /* The picture a recipe is previewed on: the visitor's photo, else the recipe's cover, else a drawn sample. */
  function baseFor(wf) {
    if (ST.photo) return Promise.resolve({ canvas: ST.photo, label: 'your photo', key: ST.photoKey });
    var id = wf.metadata.cover;
    if (coverOk(id)) {
      return loadCover(id).then(function (cv) { return { canvas: cv, label: 'a sample photo', key: id }; }, function () { return { canvas: sample(wf), label: 'a sample picture', key: 'sample' }; });
    }
    return Promise.resolve({ canvas: sample(wf), label: 'a sample picture', key: 'sample' });
  }

  /* ---------- Card previews: lazy, sequential, cached ---------- */
  var urls = {};
  var queue = [];
  var busy = false;
  function urlFor(key, canvas) {
    return new Promise(function (res) {
      if (urls[key]) { res(urls[key]); return; }
      canvas.toBlob(function (b) { urls[key] = b ? URL.createObjectURL(b) : ''; res(urls[key]); }, 'image/jpeg', 0.84);
    });
  }
  function pump() {
    if (busy) return;
    var job = queue.shift();
    if (!job) return;
    busy = true;
    var next = function () { busy = false; setTimeout(pump, 0); };
    job().then(next, next);
  }
  function previewCard(card) {
    var wf = card._wf;
    var gen = ST.photoKey;
    queue.push(function () {
      if (gen !== ST.photoKey || !card.isConnected) return Promise.resolve();
      return baseFor(wf).then(function (base) {
        var thumb = LE.fit(base.canvas, 560);
        var bk = 'b|' + base.key;
        var ak = 'a|' + base.key + '|' + wf.metadata.id + '|' + JSON.stringify(wf.steps) + '|' + (wf.parameters[0] ? wf.parameters[0].default : 75);
        return urlFor(bk, thumb).then(function (u) {
          card.querySelector('.is-before').src = u;
          if (urls[ak]) return urls[ak];
          return R.apply(thumb, wf).then(function (res) { return urlFor(ak, res.canvas).then(function (u2) { release(res.canvas); return u2; }); });
        }).then(function (u) {
          release(thumb);
          if (gen !== ST.photoKey) return;
          var img = card.querySelector('.is-after');
          img.src = u;
          card.classList.add('is-ready');
          introWipe(card);
        });
      });
    });
    pump();
  }
  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      previewCard(e.target);
    });
  }, { rootMargin: '300px 0px' }) : null;

  /* ---------- Lists ---------- */
  function catLabel(wf, mine) { return mine ? 'Yours' : R.categoryLabel(wf.metadata.category); }
  function card(wf, mine, i) {
    var el = document.createElement('article');
    el.className = 'rx-card';
    el.setAttribute('role', 'listitem');
    el.dataset.id = wf.metadata.id;
    if (!still && i != null && i < 12) el.style.setProperty('--i', String(i));
    var fav = Fav.has(wf.metadata.id);
    el.innerHTML = '<button type="button" class="rx-card-btn" aria-label="' + esc(wf.metadata.name) + ', ' + esc(catLabel(wf, mine)) + '">' +
      '<span class="rx-card-art"><img class="is-after" alt=""><img class="is-before" alt=""><i class="rx-wipe" aria-hidden="true"></i><span class="rx-lab is-b" aria-hidden="true">Before</span><span class="rx-lab is-a" aria-hidden="true">After</span>' + (isX(wf) ? '<span class="rx-xtag">Expert</span>' : '') + '</span>' +
      '<span class="rx-card-text"><b>' + esc(wf.metadata.name) + '</b><small>' + esc(catLabel(wf, mine)) + ' · ' + countText(wf) + '</small></span></button>' +
      '<button type="button" class="rx-fav" aria-pressed="' + fav + '" aria-label="Favourite: ' + esc(wf.metadata.name) + '">' + icon('heart') + '</button>';
    el._wf = wf;
    el._mine = !!mine;
    el._text = (wf.metadata.name + ' ' + wf.metadata.description + ' ' + (wf.metadata.tags || []).join(' ') + ' ' + R.categoryLabel(wf.metadata.category) + ' ' + (wf.steps || []).map(function (s) { return s.label; }).join(' ')).toLowerCase();
    var b = el.querySelector('.rx-card-btn');
    b.addEventListener('click', function (e) {
      if (b._held) { b._held = false; e.preventDefault(); return; }
      openDetail(wf, mine ? 'mine' : 'builtin', b);
    });
    el.querySelector('.rx-fav').addEventListener('click', function () { toggleFav(wf); });
    wireCompare(el, b);
    if (io) io.observe(el); else previewCard(el);
    return el;
  }
  function toggleFav(wf) {
    var on = Fav.toggle(wf.metadata.id);
    document.querySelectorAll('.rx-card[data-id="' + wf.metadata.id + '"] .rx-fav, #rx-d-fav').forEach(function (x) {
      x.setAttribute('aria-pressed', String(on));
      if (x.id === 'rx-d-fav') x.querySelector('span').textContent = on ? 'In favourites' : 'Add to favourites';
      if (on && !still) { x.classList.remove('is-pop'); void x.offsetWidth; x.classList.add('is-pop'); }
    });
    paintCats();
    if (ST.cat === 'fav') filter();
    say(on ? 'Added “' + wf.metadata.name + '” to favourites' : 'Removed from favourites');
  }
  /* Card compare, nothing on top of the photo at rest:
     - mouse: the before follows the pointer as a wipe (left of the line is before);
     - touch: press and hold shows the whole before, release returns to the result;
     - once, when a card first fills in, a short wipe shows the change (skipped with reduced motion). */
  function setWipe(el, pct, glide) {
    var art = el.querySelector('.rx-card-art');
    art.classList.toggle('is-glide', !!glide);
    art.style.setProperty('--x', pct + '%');
    art.classList.toggle('is-cmp', pct > 0);
  }
  function wireCompare(el, b) {
    var art = el.querySelector('.rx-card-art');
    b.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse' || !el.classList.contains('is-ready')) return;
      var r = art.getBoundingClientRect();
      setWipe(el, Math.max(0, Math.min(100, (e.clientX - r.left) / r.width * 100)), false);
    });
    b.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') setWipe(el, 0, true); });
    b.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' || !el.classList.contains('is-ready')) return;
      b._held = false;
      clearTimeout(b._t);
      b._t = setTimeout(function () { b._held = true; setWipe(el, 100, true); }, 260);
    });
    ['pointerup', 'pointercancel'].forEach(function (t) {
      b.addEventListener(t, function (e) {
        if (e.pointerType === 'mouse') return;
        clearTimeout(b._t);
        if (b._held) setWipe(el, 0, true);
      });
    });
    /* A long press should not open the phone's image menu. */
    b.addEventListener('contextmenu', function (e) { if (b._held) e.preventDefault(); });
  }
  function introWipe(el) {
    if (still || el._swept) return;
    el._swept = true;
    setWipe(el, 100, false);
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      el.querySelector('.rx-card-art').classList.add('is-intro');
      setWipe(el, 0, true);
      setTimeout(function () { el.querySelector('.rx-card-art').classList.remove('is-intro'); }, 1100);
    }); });
  }
  /* Signature looks: the boldest grades, each on a photo that suits it, shown together first under All. */
  var SIGNATURE = ['teal-dream', 'subway-gold', 'press-print', 'velvet-night', 'autumn-ember', 'frost-light', 'amber-glow', 'bleach-steel', 'teal-orange'];
  function isSig(wf) { return SIGNATURE.indexOf(wf.metadata.id) >= 0; }
  function looks() { return R2 ? R2.builtins : []; }
  function libraryList() { return R.builtins.concat(looks()); }
  function paintLibrary() {
    var grid = $('rx-grid');
    grid.innerHTML = '';
    var sig = $('rx-sig');
    if (!sig) {
      sig = document.createElement('section');
      sig.id = 'rx-sig';
      sig.className = 'rx-sig';
      sig.setAttribute('aria-labelledby', 'rx-sig-h');
      sig.innerHTML = '<div class="rx-sig-head"><h3 id="rx-sig-h">Signature looks</h3><p>Bold grades, each on a photo that suits it. <span class="rx-hint-fine">Move across a card to compare.</span><span class="rx-hint-touch">Press and hold a card to see the original.</span></p></div><div class="rx-grid rx-sig-grid" role="list"></div>';
      grid.parentNode.insertBefore(sig, grid);
    }
    var sigGrid = sig.querySelector('.rx-sig-grid');
    sigGrid.innerHTML = '';
    SIGNATURE.forEach(function (id, i) {
      var wf = R.builtins.filter(function (r) { return r.metadata.id === id; })[0];
      if (wf) sigGrid.appendChild(card(wf, false, i));
    });
    libraryList().forEach(function (wf, i) { grid.appendChild(card(wf, false, i)); });
    paintCats();
    filter();
  }
  /* Filters: All, Favourites, the occasions, then the styles and Expert. Counts follow the library. */
  function catList() {
    var all = libraryList();
    var count = function (id) { return all.filter(function (w) { return w.metadata.category === id; }).length; };
    var occ = PK ? PK.list.map(function (p) { return { id: p.id, label: p.label, n: count(p.id), group: 'occasion' }; }) : [];
    var styles = R.categories.filter(function (c) { return !(PK && PK.isPack(c[0])); }).map(function (c) { return { id: c[0], label: c[1], n: count(c[0]), group: 'style' }; });
    var favN = Fav.all().filter(function (id) { return all.some(function (w) { return w.metadata.id === id; }) || LE.userRecipes.get(id); }).length;
    return [{ id: 'all', label: 'All', n: all.length }, { id: 'fav', label: 'Favourites', n: favN, fav: true }]
      .concat(occ, styles, looks().length ? [{ id: 'expert', label: 'Expert', n: looks().length, group: 'style' }] : [])
      .filter(function (c) { return c.n || c.id === 'fav' || c.id === ST.cat; });
  }
  function paintCats() {
    var cats = $('rx-cats');
    cats.innerHTML = '';
    var last = null;
    catList().forEach(function (c) {
      if (c.group && c.group !== last) {
        var sep = document.createElement('span');
        sep.className = 'rx-chip-sep';
        sep.textContent = c.group === 'occasion' ? 'Occasions' : 'Styles';
        cats.appendChild(sep);
      }
      last = c.group || last;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'rx-chip' + (c.fav ? ' is-fav' : '');
      b.dataset.cat = c.id;
      b.setAttribute('aria-pressed', String(ST.cat === c.id));
      b.innerHTML = (c.fav ? icon('heart') : '') + esc(c.label) + ' <small>' + c.n + '</small>';
      b.addEventListener('click', function () { setCat(c.id); });
      cats.appendChild(b);
    });
  }
  function setCat(id) {
    ST.cat = id;
    $('rx-cats').querySelectorAll('.rx-chip').forEach(function (x) { x.setAttribute('aria-pressed', String(x.dataset.cat === id)); });
    var u = new URL(location.href);
    if (id === 'all') u.searchParams.delete('cat'); else u.searchParams.set('cat', id);
    history.replaceState(null, '', u.pathname + u.search + u.hash);
    filter();
  }
  function filter() {
    var shown = 0;
    var favs = Fav.all();
    /* Under All with no search, the signature looks sit together at the top and are not repeated below. */
    var sigOn = ST.cat === 'all' && !ST.q;
    var sig = $('rx-sig');
    if (sig) sig.hidden = !sigOn;
    $('rx-grid').querySelectorAll('.rx-card').forEach(function (el) {
      var wf = el._wf, c = wf.metadata.category;
      var inCat = ST.cat === 'all' || (ST.cat === 'fav' ? favs.indexOf(wf.metadata.id) >= 0 : ST.cat === 'expert' ? isX(wf) : c === ST.cat);
      var ok = inCat && (!ST.q || el._text.indexOf(ST.q) >= 0) && !(sigOn && isSig(wf));
      el.hidden = !ok;
      if (ok) shown++;
    });
    var total = shown + (sigOn && sig ? sig.querySelectorAll('.rx-card').length : 0);
    $('rx-count').textContent = total + (total === 1 ? ' look' : ' looks');
    var none = $('rx-none');
    none.hidden = shown > 0;
    if (!shown) {
      $('rx-none-text').innerHTML = ST.cat === 'fav' && !ST.q
        ? '<b>No favourites yet.</b> Tap the heart on any look to keep it here, on this device.'
        : '<b>No look matches' + (ST.q ? ' “' + esc(ST.q) + '”' : '') + '.</b> Try another word, or show every recipe.';
    }
  }
  function paintMine() {
    var grid = $('rx-mine');
    grid.innerHTML = '';
    var mine = LE.userRecipes.all();
    mine.forEach(function (wf, i) { grid.appendChild(card(wf, true, i)); });
    $('rx-mine-empty').hidden = mine.length > 0;
    grid.hidden = !mine.length;
  }

  /* ---------- Your photo ---------- */
  function usePhoto(file) {
    if (!file || (file.type && !/^image\//.test(file.type))) { say('Choose an image file.'); return Promise.resolve(false); }
    return LE.load(file).then(function (cv) {
      if (ST.photoFull) release(ST.photoFull);
      ST.photoFull = Math.max(cv.width, cv.height) > 4096 ? LE.fit(cv, 4096) : cv;
      if (ST.photoFull !== cv) release(cv);
      ST.photo = LE.fit(ST.photoFull, 1000);
      ST.photoName = file.name || 'photo.jpg';
      ST.photoKey = 'photo-' + Date.now();
      $('rx-yourphoto-img').src = ST.photo.toDataURL('image/jpeg', 0.7);
      $('rx-yourphoto').hidden = false;
      refreshPreviews();
      say('Previews now use your photo. It stays on this device.');
      return true;
    }, function () { say('That image could not be read.'); return false; });
  }
  function clearPhoto() {
    release(ST.photoFull); release(ST.photo);
    ST.photo = ST.photoFull = null;
    ST.photoKey = 'covers';
    $('rx-yourphoto').hidden = true;
    refreshPreviews();
  }
  function refreshPreviews() {
    queue.length = 0;
    document.querySelectorAll('.rx-card').forEach(function (el) {
      el.classList.remove('is-ready');
      if (io) { io.unobserve(el); io.observe(el); } else previewCard(el);
    });
    if (ST.detail) renderCompare();
  }

  /* ---------- The editable draft: steps with their own strength, folded into values on use ---------- */
  function round(v, step) { var s = step || 0.01; return Math.round(Math.round(v / s) * s * 10000) / 10000; }
  function foldParams(op, params, k) {
    var out = {};
    Object.keys(params || {}).forEach(function (key) {
      var v = params[key];
      var spec = typeof v === 'number' ? R.paramSpec(op, key) : null;
      if (spec && spec.type === 'number' && spec.identity != null && k !== 1) {
        v = spec.identity + (v - spec.identity) * k;
        v = Math.min(spec.max, Math.max(spec.min, round(v, spec.step)));
      }
      out[key] = v;
    });
    return out;
  }
  function makeDraft(wf) {
    return { name: wf.metadata.name, rows: wf.steps.map(function (s) { return { step: clone(s), k: 1 }; }), dirty: false };
  }
  /* The recipe as it stands in the editor: a plain workflow, validated. */
  function current() {
    var wf = ST.detail;
    var d = ST.draft;
    if (!wf || !d || isX(wf)) return wf;
    var out = clone(wf);
    out.metadata.name = String(d.name || '').trim() || wf.metadata.name;
    out.steps = d.rows.map(function (r) { var s = clone(r.step); s.parameters = foldParams(s.operation, s.parameters, r.k); return s; });
    if (!out.steps.length) return null;
    var v = R.validate(out);
    return v.ok ? v.workflow : null;
  }
  function markDirty() {
    if (!ST.draft) return;
    ST.draft.dirty = true;
    var box = dbody.querySelector('.rx-ed');
    if (box) box.classList.add('is-dirty');
    var s = $('rx-d-save-edit');
    if (s) s.hidden = false;
  }

  /* ---------- Detail ---------- */
  var sheet = $('rx-detail');
  var dbody = sheet.querySelector('.rx-dialog-body');
  var cmp = { token: 0, base: null };
  function isSaved(wf) {
    var mine = LE.userRecipes.get(wf.metadata.id);
    return !!mine && JSON.stringify(mine.steps) === JSON.stringify(wf.steps);
  }
  function openSheet(el, opener) {
    ST.opener = opener || document.activeElement;
    el.hidden = false;
    document.documentElement.classList.add('rx-lock');
    requestAnimationFrame(function () { el.classList.add('is-on'); el.querySelector('.rx-dialog').focus(); });
  }
  function closeSheet(el) {
    if (el.hidden) return;
    el.classList.remove('is-on');
    el.hidden = true;
    if ($('rx-detail').hidden && $('rx-import').hidden) document.documentElement.classList.remove('rx-lock');
    if (ST.opener && ST.opener.focus && document.contains(ST.opener)) ST.opener.focus();
  }
  function closeDetail() {
    if (sheet.hidden) return;
    cmp.token++;
    ST.detail = null;
    ST.draft = null;
    closeSheet(sheet);
    if (!/r=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
  }
  function stepValue(s, k) {
    var p = foldParams(s.operation, s.parameters, k == null ? 1 : k);
    var keys = Object.keys(p);
    if (s.operation === 'split-tone') return 'shadows ' + Math.round(p.shadowAmount || 0) + ', highlights ' + Math.round(p.highlightAmount || 0);
    if (s.operation === 'levels') return Math.round(p.black || 0) + ' – ' + Math.round(p.white == null ? 255 : p.white);
    if (s.operation === 'resize' && p.maxWidth) return '≤ ' + p.maxWidth + ' px';
    if (s.operation === 'filter') return p.name + (p.intensity != null ? ' ' + Math.round(p.intensity) + '%' : '');
    if (keys.length === 1 && typeof p[keys[0]] === 'number') { var v = Math.round(p[keys[0]] * 100) / 100; return (v > 0 && keys[0] === 'value' ? '+' : '') + v; }
    return '';
  }
  /* A step can take its own strength when at least one of its values has a "no change" point. */
  function scalable(s) {
    return Object.keys(s.parameters || {}).some(function (k) { var sp = typeof s.parameters[k] === 'number' && R.paramSpec(s.operation, k); return sp && sp.identity != null; });
  }
  /* mode: builtin | mine | shared | import */
  function openDetail(wf, mode, opener) {
    ST.detail = wf;
    ST.mode = mode;
    ST.view = 'split';
    var meta = wf.metadata;
    var strength = wf.parameters && wf.parameters[0] ? wf.parameters[0].default : 75;
    var external = mode === 'shared' || mode === 'import';
    var x2 = isX(wf), bare = x2 && !wf.fx.length;   /* bare: a built-in look whose values live in the studio's effect packs */
    ST.draft = x2 ? null : makeDraft(wf);
    var fav = Fav.has(meta.id);
    dbody.innerHTML =
      '<div class="rx-d">' +
        '<div class="rx-d-view">' +
          '<div class="rx-compare is-loading" data-view="split" style="--split:50%"><canvas class="is-before"></canvas><canvas class="is-after"></canvas><i class="rx-split" aria-hidden="true"></i>' +
          '<input type="range" class="native" min="0" max="100" value="50" aria-label="Drag to compare before and after"><span class="rx-tag is-l">Before</span><span class="rx-tag is-r">After</span><span class="rx-loading" aria-hidden="true"></span></div>' +
          '<div class="rx-d-photo"><div class="rx-seg" role="group" aria-label="Compare">' +
            '<button type="button" data-view="split" aria-pressed="true">Split</button><button type="button" data-view="before" aria-pressed="false">Original</button><button type="button" data-view="after" aria-pressed="false">Result</button></div>' +
            '<label class="btn btn-sm rx-filebtn">' + icon('image') + '<span>' + (ST.photo ? 'Change photo' : 'Use your photo') + '</span><input type="file" accept="image/*" id="rx-d-file"></label></div>' +
          '<small class="rx-d-on" id="rx-d-on" aria-live="polite">Preparing the preview…</small>' +
        '</div>' +
        '<div class="rx-d-info">' +
          (external ? '<p class="rx-banner">' + (mode === 'shared' ? 'Shared with you' : 'Ready to import') + ' · checked and safe to use</p>' : '') +
          '<p class="kicker">' + esc(mode === 'mine' ? 'Yours' : R.categoryLabel(meta.category)) + ' · by ' + esc(meta.author) + '</p>' +
          '<h2 id="rx-d-title">' + esc(meta.name) + '</h2>' +
          (meta.description ? '<p class="rx-d-desc">' + esc(meta.description) + '</p>' : '') +
          (x2 ? '<p class="rx-xnote"><b>Expert look.</b> It uses the studio’s effects, so it is drawn there. Open it in the studio to see it on a photo; nothing in it can run code.</p>' : '') +
          '<div class="rx-strength"' + (x2 && !wf.steps.length ? ' hidden' : '') + '><div class="rx-strength-row"><label for="rx-d-strength">Strength</label><output id="rx-d-sv">' + strength + '%</output></div><input type="range" id="rx-d-strength" min="0" max="100" value="' + strength + '"></div>' +
          '<div class="rx-row rx-d-main">' +
            (x2 ? '' : '<button type="button" class="btn btn-gold" id="rx-d-result">' + icon('download') + '<span>' + (ST.photo ? 'Download result' : 'Download preview') + '</span></button>') +
            '<button type="button" class="btn' + (x2 ? ' btn-gold' : '') + '" id="rx-d-studio">' + icon('studio') + '<span>Open in Design Studio</span></button>' +
          '</div>' +
          '<div class="rx-row rx-d-more">' +
            '<button type="button" class="btn btn-sm rx-d-fav" id="rx-d-fav" aria-pressed="' + fav + '">' + icon('heart') + '<span>' + (fav ? 'In favourites' : 'Add to favourites') + '</span></button>' +
            (mode === 'builtin' ? '' : (mode === 'mine'
              ? '<button type="button" class="btn btn-sm" id="rx-d-delete">' + icon('trash') + '<span>Delete</span></button>'
              : '<button type="button" class="btn btn-sm" id="rx-d-save">' + icon(isSaved(wf) ? 'check' : 'save') + '<span>' + (isSaved(wf) ? 'Saved on this device' : 'Save to this device') + '</span></button>')) +
            (x2 ? '' : '<button type="button" class="btn btn-sm" id="rx-d-dup">' + icon('copy') + '<span>Duplicate</span></button>') +
            (bare ? '' : '<button type="button" class="btn btn-sm" id="rx-d-file-dl">' + icon('file') + '<span>Download recipe</span></button>' +
            '<button type="button" class="btn btn-sm" id="rx-d-share" aria-expanded="false">' + icon('share') + '<span>Share</span></button>') +
          '</div>' +
          '<div class="rx-sharebox" id="rx-sharebox" hidden></div>' +
          '<div class="rx-notices" id="rx-d-notices"></div>' +
          (x2 && wf.fx.length ? '<h3 class="rx-h3">Effects</h3><ol class="rx-steps">' + wf.fx.map(function (e) {
            return '<li' + (e.on === false ? ' class="is-off"' : '') + '><b>' + esc(R2.effectLabel(e.type)) + '</b><span>' + Math.round((e.amount == null ? 1 : e.amount) * 100) + '%</span>' + (e.mask ? '<small>On part of the photo</small>' : '') + '</li>';
          }).join('') + '</ol>' : '') +
          (x2 ? '' : editorHTML(mode)) +
          (bare ? '' : '<details class="rx-json"><summary>View the file</summary><pre class="mono" id="rx-d-json">' + esc(R.stringify(wf)) + '</pre></details>') +
        '</div>' +
      '</div>';
    wireCompareBox();
    var sl = $('rx-d-strength');
    var t = 0;
    sl.addEventListener('input', function () {
      $('rx-d-sv').textContent = sl.value + '%';
      clearTimeout(t);
      t = setTimeout(renderAfter, 60);
    });
    $('rx-d-file').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (f) usePhoto(f).then(function (ok) { if (ok && ST.detail) { var b = dbody.querySelector('.rx-filebtn span'); if (b) b.textContent = 'Change photo'; var r = $('rx-d-result'); if (r) r.querySelector('span').textContent = 'Download result'; } });
    });
    if ($('rx-d-result')) $('rx-d-result').addEventListener('click', downloadResult);
    $('rx-d-studio').addEventListener('click', openStudio);
    $('rx-d-fav').addEventListener('click', function () { toggleFav(wf); });
    if ($('rx-d-file-dl')) $('rx-d-file-dl').addEventListener('click', function () {
      var cur = current() || wf;
      save(new Blob([R.stringify(cur)], { type: 'application/json' }), LE.files.nameFor(cur.metadata.id, 'recipe'));
    });
    if ($('rx-d-share')) $('rx-d-share').addEventListener('click', toggleShare);
    if ($('rx-d-save')) $('rx-d-save').addEventListener('click', function () { saveHere(current() || wf); });
    if ($('rx-d-dup')) $('rx-d-dup').addEventListener('click', duplicate);
    if ($('rx-d-delete')) $('rx-d-delete').addEventListener('click', function () {
      LE.userRecipes.remove(meta.id);
      paintMine();
      closeDetail();
      say('Deleted “' + meta.name + '” from this device');
    });
    if (!x2) wireEditor(mode);
    if (!sheet.hidden) { sheet.querySelector('.rx-dialog').scrollTop = 0; } else openSheet(sheet, opener);
    if (mode === 'builtin' || mode === 'mine') history.replaceState(null, '', location.pathname + location.search + '#' + meta.id);
    renderCompare();
  }
  function wireCompareBox() {
    /* Compare: drag anywhere on the picture (mouse, pen or touch); the hidden range keeps arrow keys working. */
    var box = dbody.querySelector('.rx-compare');
    var range = box.querySelector('input');
    function setSplit(v) {
      v = Math.max(0, Math.min(100, v));
      box.style.setProperty('--split', v + '%');
      range.value = String(Math.round(v));
    }
    range.addEventListener('input', function () { setView('split'); setSplit(Number(range.value)); });
    var dragging = false;
    function fromPointer(e) { var r = box.getBoundingClientRect(); if (r.width) setSplit((e.clientX - r.left) / r.width * 100); }
    box.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      dragging = true;
      setView('split');
      try { box.setPointerCapture(e.pointerId); } catch (err) {}
      fromPointer(e);
      e.preventDefault();
      range.focus({ preventScroll: true });
    });
    box.addEventListener('pointermove', function (e) { if (dragging) fromPointer(e); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) { box.addEventListener(t, function () { dragging = false; }); });
    dbody.querySelectorAll('.rx-seg button').forEach(function (b) { b.addEventListener('click', function () { setView(b.dataset.view); }); });
  }
  function setView(v) {
    ST.view = v;
    var box = dbody.querySelector('.rx-compare');
    if (!box) return;
    box.dataset.view = v;
    dbody.querySelectorAll('.rx-seg button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.view === v)); });
  }

  /* ---------- Step editor ---------- */
  function editorHTML(mode) {
    return '<section class="rx-ed" aria-labelledby="rx-ed-h">' +
      '<div class="rx-ed-head"><h3 class="rx-h3" id="rx-ed-h">Steps</h3><span class="rx-ed-badge">Edited</span>' +
        '<button type="button" class="btn btn-sm rx-ed-reset" id="rx-ed-reset">' + icon('reset') + '<span>Reset</span></button></div>' +
      '<p class="rx-ed-hint">Switch a step off, set its strength, or drag it into a new order. The preview follows every change.</p>' +
      (mode === 'mine' ? '<label class="rx-label" for="rx-d-name">Name</label><input class="input rx-name" id="rx-d-name" maxlength="80" autocomplete="off">' : '') +
      '<ol class="rx-steps rx-steps-ed" id="rx-steps"></ol>' +
      '<div class="rx-row rx-ed-save" id="rx-d-save-edit" hidden>' +
        (mode === 'mine' ? '<button type="button" class="btn btn-ink btn-sm" id="rx-d-update">' + icon('save') + '<span>Save changes</span></button>' : '') +
        '<button type="button" class="btn btn-sm" id="rx-d-saveas">' + icon('save') + '<span>Save as my recipe</span></button>' +
      '</div>' +
    '</section>';
  }
  function wireEditor(mode) {
    var d = ST.draft;
    if (mode === 'mine') {
      var nm = $('rx-d-name');
      nm.value = d.name;
      nm.addEventListener('input', function () { d.name = nm.value; markDirty(); });
    }
    paintSteps();
    $('rx-ed-reset').addEventListener('click', function () {
      ST.draft = makeDraft(ST.detail);
      if ($('rx-d-name')) $('rx-d-name').value = ST.draft.name;
      dbody.querySelector('.rx-ed').classList.remove('is-dirty');
      $('rx-d-save-edit').hidden = true;
      paintSteps();
      renderAfter();
    });
    if ($('rx-d-update')) $('rx-d-update').addEventListener('click', function () {
      var cur = current();
      if (!cur) { say('Keep at least one step.'); return; }
      try {
        var saved = LE.userRecipes.save(cur);
        ST.detail = saved;
        ST.draft = makeDraft(saved);
        dbody.querySelector('.rx-ed').classList.remove('is-dirty');
        $('rx-d-save-edit').hidden = true;
        $('rx-d-title').textContent = saved.metadata.name;
        paintSteps();
        paintMine();
        refreshJson();
        say('Saved changes to “' + saved.metadata.name + '”');
      } catch (err) { say(err.message); }
    });
    $('rx-d-saveas').addEventListener('click', function () { saveCopy(); });
  }
  function refreshJson() {
    var pre = $('rx-d-json');
    var cur = current();
    if (pre && cur) pre.textContent = R.stringify(cur);
  }
  function paintSteps() {
    var ol = $('rx-steps');
    if (!ol) return;
    var d = ST.draft;
    ol.innerHTML = '';
    d.rows.forEach(function (r, i) {
      var s = r.step, on = s.enabled !== false, sc = scalable(s);
      var li = document.createElement('li');
      li.className = 'rx-step' + (on ? '' : ' is-off');
      li.dataset.i = String(i);
      li.innerHTML =
        '<button type="button" class="rx-grip" aria-label="Move ' + esc(s.label) + ' (arrow keys)" title="Drag to reorder">' + icon('grip') + '</button>' +
        '<span class="rx-step-n" aria-hidden="true">' + (i + 1) + '</span>' +
        '<span class="rx-step-t"><b>' + esc(s.label) + '</b><span class="rx-step-v">' + esc(stepValue(s, r.k)) + '</span></span>' +
        '<span class="rx-step-ctl">' +
          '<button type="button" class="rx-ib rx-up" aria-label="Move ' + esc(s.label) + ' up"' + (i ? '' : ' disabled') + '>' + icon('up') + '</button>' +
          '<button type="button" class="rx-ib rx-down" aria-label="Move ' + esc(s.label) + ' down"' + (i < d.rows.length - 1 ? '' : ' disabled') + '>' + icon('down') + '</button>' +
          '<label class="rx-switch"><input type="checkbox" role="switch" class="native"' + (on ? ' checked' : '') + ' aria-label="' + esc(s.label) + ' on"><i aria-hidden="true"></i></label>' +
        '</span>' +
        (s.description ? '<small class="rx-step-d">' + esc(s.description) + '</small>' : '') +
        (sc ? '<div class="rx-step-k"><label for="rx-k-' + i + '">Step strength</label><input type="range" id="rx-k-' + i + '" min="0" max="150" step="5" value="' + Math.round(r.k * 100) + '"' + (on ? '' : ' disabled') + '><output>' + Math.round(r.k * 100) + '%</output></div>' : '');
      ol.appendChild(li);
      var sw = li.querySelector('input[type=checkbox]');
      sw.addEventListener('change', function () {
        s.enabled = sw.checked;
        li.classList.toggle('is-off', !sw.checked);
        var k = li.querySelector('.rx-step-k input');
        if (k) k.disabled = !sw.checked;
        markDirty(); liveRender();
      });
      var kIn = li.querySelector('.rx-step-k input');
      if (kIn) kIn.addEventListener('input', function () {
        r.k = Number(kIn.value) / 100;
        li.querySelector('.rx-step-k output').textContent = kIn.value + '%';
        li.querySelector('.rx-step-v').textContent = stepValue(s, r.k);
        markDirty(); liveRender();
      });
      li.querySelector('.rx-up').addEventListener('click', function () { move(i, i - 1, '.rx-up'); });
      li.querySelector('.rx-down').addEventListener('click', function () { move(i, i + 1, '.rx-down'); });
      dragHandle(li.querySelector('.rx-grip'), li, i);
    });
  }
  /* Reorder with a short FLIP glide (skipped with reduced motion), keeping focus on the control that moved it. */
  function move(from, to, focusSel) {
    var rows = ST.draft.rows;
    if (to < 0 || to >= rows.length || from === to) return;
    var ol = $('rx-steps');
    var before = {};
    [].forEach.call(ol.children, function (li) { before[rows[Number(li.dataset.i)].step.id] = li.getBoundingClientRect().top; });
    var r = rows.splice(from, 1)[0];
    rows.splice(to, 0, r);
    paintSteps();
    if (!still) {
      [].forEach.call(ol.children, function (li) {
        var id = rows[Number(li.dataset.i)].step.id;
        var dy = before[id] - li.getBoundingClientRect().top;
        if (!dy || !li.animate) return;
        li.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
      });
    }
    var moved = ol.children[to];
    var f = moved && (focusSel ? moved.querySelector(focusSel) : moved.querySelector('.rx-grip'));
    if (f && f.disabled) f = moved.querySelector('.rx-grip');
    if (f) f.focus({ preventScroll: true });
    markDirty(); liveRender();
  }
  function dragHandle(handle, li, from) {
    handle.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowUp') { e.preventDefault(); move(from, from - 1); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); move(from, from + 1); }
    });
    handle.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      e.preventDefault();
      var ol = $('rx-steps');
      var startY = e.clientY, target = from;
      li.classList.add('is-drag');
      try { handle.setPointerCapture(e.pointerId); } catch (err) {}
      function onMove(ev) {
        li.style.transform = 'translateY(' + (ev.clientY - startY) + 'px)';
        target = 0;
        [].forEach.call(ol.children, function (r) { if (r === li) return; var b = r.getBoundingClientRect(); if (ev.clientY > b.top + b.height / 2) target++; });
      }
      function onUp() {
        handle.removeEventListener('pointermove', onMove);
        handle.removeEventListener('pointerup', onUp);
        handle.removeEventListener('pointercancel', onUp);
        li.classList.remove('is-drag');
        li.style.transform = '';
        if (target !== from) move(from, target); else handle.focus({ preventScroll: true });
      }
      handle.addEventListener('pointermove', onMove);
      handle.addEventListener('pointerup', onUp);
      handle.addEventListener('pointercancel', onUp);
    });
  }
  var lt = 0;
  function liveRender() { clearTimeout(lt); lt = setTimeout(function () { renderAfter(); refreshJson(); }, 70); }

  function strengthNow() { var s = $('rx-d-strength'); return s ? Number(s.value) : 75; }
  function renderCompare() {
    var wf = ST.detail;
    if (!wf) return;
    var token = ++cmp.token;
    var cbox = dbody.querySelector('.rx-compare');
    if (cbox) cbox.classList.add('is-loading');
    baseFor(wf).then(function (base) {
      if (token !== cmp.token) return;
      cmp.base = base;
      var on = $('rx-d-on');
      if (on) on.textContent = 'Previewing on ' + base.label;
      var bc = dbody.querySelector('canvas.is-before');
      bc.width = base.canvas.width; bc.height = base.canvas.height;
      bc.getContext('2d').drawImage(base.canvas, 0, 0);
      cbox.style.aspectRatio = base.canvas.width + ' / ' + base.canvas.height;
      /* The box takes the photo's shape, so the split line sits on the picture, not on empty margins. */
      cbox.style.setProperty('--ar', String(base.canvas.width / base.canvas.height));
      renderAfter();
    });
  }
  function renderAfter() {
    var wf = ST.detail;
    if (!wf || !cmp.base) return;
    var token = ++cmp.token;
    var cur = current();
    var cbox = dbody.querySelector('.rx-compare');
    if (!cur) {
      /* every step switched off: the result is the original */
      var ac0 = dbody.querySelector('canvas.is-after');
      ac0.width = cmp.base.canvas.width; ac0.height = cmp.base.canvas.height;
      ac0.getContext('2d').drawImage(cmp.base.canvas, 0, 0);
      cbox.classList.remove('is-loading');
      return;
    }
    cbox.classList.add('is-busy');
    R.apply(cmp.base.canvas, cur, { strength: strengthNow() }).then(function (res) {
      if (token !== cmp.token || !ST.detail) { release(res.canvas); return; }
      var ac = dbody.querySelector('canvas.is-after');
      ac.width = res.canvas.width; ac.height = res.canvas.height;
      ac.getContext('2d').drawImage(res.canvas, 0, 0);
      release(res.canvas);
      cbox.classList.remove('is-loading', 'is-busy');
      var notes = res.notices.filter(function (n) { return n.level !== 'optimized' || /desktop/.test(n.message); });
      $('rx-d-notices').innerHTML = notes.map(function (n) { return '<p>' + esc(n.message) + '</p>'; }).join('');
    });
  }
  function downloadResult() {
    var wf = current();
    if (!wf) { say('Switch on at least one step first.'); return; }
    var btn = $('rx-d-result');
    btn.disabled = true;
    var src = ST.photoFull ? Promise.resolve(ST.photoFull) : baseFor(wf).then(function (b) { return b.canvas; });
    src.then(function (canvas) { return R.apply(canvas, wf, { strength: strengthNow() }); }).then(function (res) {
      var fmt = (wf.export && wf.export.format) || 'jpeg';
      return LE.exportImage(res.canvas, { format: fmt, quality: ((wf.export && wf.export.quality) || 90) / 100 }).then(function (blob) {
        release(res.canvas);
        var base = ST.photo ? String(ST.photoName).replace(/\.[^.]+$/, '') : 'preview';
        save(blob, base + '-' + wf.metadata.id + '.' + (fmt === 'jpeg' ? 'jpg' : fmt));
      });
    }).catch(function () { say('That result could not be saved.'); }).then(function () { btn.disabled = false; });
  }
  function openStudio() {
    var wf = ST.detail ? (current() || ST.detail) : null;
    if (!wf) return;
    var src = ST.photoFull ? Promise.resolve(ST.photoFull) : baseFor(wf).then(function (b) { return b.canvas; });
    var name = ST.photo ? ST.photoName : (wf.metadata.cover || 'sample') + '.jpg';
    src.then(function (canvas) { return LE.toBlob(canvas, 'image/jpeg', 0.92); }).then(function (blob) {
      /* An Expert look travels beside the photo (this tab's session storage); the studio's Recipes panel picks it up and checks it again. */
      if (isX(wf)) { sessionStorage.setItem('le-recipe-v2', wf.fx.length ? JSON.stringify(wf) : JSON.stringify({ builtin: wf.metadata.id })); return LE.handoff.put(blob, { name: name }); }
      return LE.handoff.put(blob, { name: name, recipe: wf });
    }).then(function () { location.href = ROOT + 'studio/?tool=recipes'; }, function () { say('The Design Studio could not be opened from here.'); });
  }
  function saveHere(wf) {
    var copy = clone(wf);
    var existing = LE.userRecipes.get(copy.metadata.id);
    if (R.isBuiltin(copy.metadata.id) || (existing && (JSON.stringify(existing.steps) !== JSON.stringify(copy.steps) || JSON.stringify(existing.fx || null) !== JSON.stringify(copy.fx || null)))) copy.metadata.id = LE.userRecipes.freeId(copy.metadata.name);
    try {
      var saved = LE.userRecipes.save(copy);
      ST.detail = saved;
      paintMine();
      var b = $('rx-d-save');
      if (b) { b.innerHTML = icon('check') + '<span>Saved on this device</span>'; }
      say('Saved “' + saved.metadata.name + '”. It is now in the Design Studio’s Recipes panel too.');
      if (ST.shared) paintShared();
      return saved;
    } catch (err) { say(err.message); return null; }
  }
  /* Save the edited look as a new recipe of the person's own, then show it. */
  function saveCopy() {
    var cur = current();
    if (!cur) { say('Keep at least one step switched on.'); return; }
    var copy = clone(cur);
    if (ST.mode !== 'mine' || copy.metadata.name === ST.detail.metadata.name) copy.metadata.name = String(copy.metadata.name).slice(0, 70) + (ST.mode === 'mine' ? ' copy' : ' (mine)');
    copy.metadata.id = LE.userRecipes.freeId(copy.metadata.name);
    if (copy.metadata.author === 'JustEdit' || copy.metadata.author === 'Local' + 'Editor') copy.metadata.author = 'You';   /* built-in recipes from before the rename */
    copy.metadata.category = 'personal';
    try {
      var saved = LE.userRecipes.save(copy);
      paintMine();
      openDetail(saved, 'mine');
      say('Saved “' + saved.metadata.name + '” on this device. Rename it here.');
    } catch (err) { say(err.message); }
  }
  function duplicate() {
    var cur = current() || ST.detail;
    try {
      var d = LE.userRecipes.duplicate(cur);
      paintMine();
      openDetail(d, 'mine');
      var n = $('rx-d-name');
      if (n) { n.focus(); n.select(); }
      say('Duplicated as “' + d.metadata.name + '”');
    } catch (err) { say(err.message); }
  }

  /* ---------- Share ---------- */
  function qrSvg(text) {
    var q = window.qrcode;
    if (!q) return '';
    if (q.stringToBytesFuncs && q.stringToBytesFuncs['UTF-8']) q.stringToBytes = q.stringToBytesFuncs['UTF-8'];
    var qr = q(0, 'L');
    qr.addData(text, 'Byte');
    qr.make();
    var n = qr.getModuleCount(), m = 4, d = '';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (qr.isDark(y, x)) d += 'M' + (x + m) + ' ' + (y + m) + 'h1v1h-1z';
    return '<svg viewBox="0 0 ' + (n + 2 * m) + ' ' + (n + 2 * m) + '" role="img" aria-label="QR code for the recipe link" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="' + d + '" fill="#17131F"/></svg>';
  }
  function toggleShare() {
    var box = $('rx-sharebox');
    var b = $('rx-d-share');
    if (!box.hidden) { box.hidden = true; b.setAttribute('aria-expanded', 'false'); return; }
    var wf = current() || ST.detail;
    box.hidden = false;
    b.setAttribute('aria-expanded', 'true');
    box.innerHTML = '<p class="rx-muted">Making a private link…</p>';
    R.encodeLink(wf, { base: new URL(ROOT + 'recipes/studio/', location.href).href }).then(function (link) {
      box.innerHTML = '<p class="rx-muted">The recipe travels after the <b>#</b>, which browsers never send to a server. No photo is included.</p>' +
        '<div class="rx-linkrow"><input class="input" readonly aria-label="Recipe link" value="' + esc(link.url) + '"><button type="button" class="btn btn-sm" id="rx-copy">' + icon('copy') + '<span>Copy link</span></button></div>' +
        '<div class="rx-row">' + (navigator.share ? '<button type="button" class="btn btn-sm" id="rx-native">' + icon('share') + '<span>Share…</span></button>' : '') + '</div>' +
        (link.url.length <= 1200 && window.qrcode ? '<div class="rx-qr">' + qrSvg(link.url) + '<small>Scan to open this recipe on a phone</small></div>' : '');
      var input = box.querySelector('input');
      input.addEventListener('focus', function () { input.select(); });
      $('rx-copy').addEventListener('click', function () {
        var done = function () { $('rx-copy').querySelector('span').textContent = 'Copied'; say('Link copied'); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link.url).then(done, function () { input.select(); say('Press Ctrl+C to copy'); });
        else { input.select(); try { document.execCommand('copy'); done(); } catch (e) { say('Press Ctrl+C to copy'); } }
      });
      if ($('rx-native')) $('rx-native').addEventListener('click', function () {
        var file = new File([R.stringify(wf)], LE.files.nameFor(wf.metadata.id, 'recipe'), { type: 'application/json' });
        var data = { title: wf.metadata.name, text: 'A JustEdit recipe: ' + wf.metadata.name };
        if (navigator.canShare && navigator.canShare({ files: [file] })) data.files = [file]; else data.url = link.url;
        navigator.share(data).catch(function () {});
      });
    }, function (err) {
      box.innerHTML = '<p class="rx-error">' + esc(err.message) + '</p>';
    });
  }

  /* ---------- Shared links and import ---------- */
  function paintShared() {
    var box = $('rx-shared');
    var s = ST.shared;
    if (!s) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    if (!s.ok) {
      box.className = 'rx-shared is-bad';
      box.innerHTML = '<div><p class="kicker">Shared recipe</p><h2>This link could not be opened</h2><p>' + esc(s.errors[0] || 'The recipe in it is not valid.') + ' Nothing was run. Ask the sender for the recipe file, or browse the library below.</p></div>' +
        '<div class="rx-row"><button type="button" class="btn btn-sm" id="rx-shared-dismiss">Dismiss</button></div>';
      $('rx-shared-dismiss').addEventListener('click', function () { ST.shared = null; history.replaceState(null, '', location.pathname + location.search); paintShared(); });
      return;
    }
    var wf = s.workflow;
    var saved = isSaved(wf);
    box.className = 'rx-shared';
    box.innerHTML = '<div class="rx-shared-art"><img alt=""></div><div class="rx-shared-text"><p class="kicker">Shared with you</p><h2>' + esc(wf.metadata.name) + '</h2>' +
      '<p>' + (isX(wf) ? '<b>Expert look</b> · ' : '') + esc(wf.metadata.description || countText(wf)) + '</p>' +
      '<div class="rx-row"><button type="button" class="btn btn-ink btn-sm" id="rx-shared-open">Preview</button>' +
      '<button type="button" class="btn btn-sm" id="rx-shared-save"' + (saved ? ' disabled' : '') + '>' + icon(saved ? 'check' : 'save') + '<span>' + (saved ? 'Saved on this device' : 'Save to this device') + '</span></button>' +
      '<button type="button" class="btn btn-sm" id="rx-shared-studio">' + icon('studio') + '<span>Open in Design Studio</span></button></div></div>';
    $('rx-shared-open').addEventListener('click', function (e) { openDetail(wf, 'shared', e.currentTarget); });
    $('rx-shared-save').addEventListener('click', function () { saveHere(wf); });
    $('rx-shared-studio').addEventListener('click', function () { ST.detail = wf; ST.draft = null; openStudio(); });
    baseFor(wf).then(function (base) {
      var t = LE.fit(base.canvas, 360);
      return R.apply(t, wf).then(function (res) { release(t); var img = box.querySelector('img'); if (img) img.src = res.canvas.toDataURL('image/jpeg', 0.84); release(res.canvas); });
    });
  }
  function readHash() {
    var h = location.hash || '';
    if (/[#&]r=/.test(h)) {
      return R.decodeLink(h).then(function (v) {
        ST.shared = v;
        paintShared();
        if (v.ok) openDetail(v.workflow, 'shared');
        $('rx-shared').scrollIntoView({ block: 'nearest' });
      });
    }
    var id = decodeURIComponent(h.replace(/^#/, ''));
    if (id) {
      var mine = LE.userRecipes.get(id);
      var wf = mine || libraryList().filter(function (r) { return r.metadata.id === id; })[0];
      if (wf) openDetail(wf, mine ? 'mine' : 'builtin');
    }
    return Promise.resolve();
  }
  function preview(v) {
    if (!v.ok) return false;
    closeSheet($('rx-import'));
    openDetail(v.workflow, 'import');
    if (v.warnings && v.warnings.length) say(v.warnings.length + ' unknown setting' + (v.warnings.length === 1 ? ' was' : 's were') + ' left out.');
    return true;
  }
  function importText(text) {
    var t = String(text || '').trim();
    if (!t) return Promise.resolve({ ok: false, errors: ['Paste a recipe link or the text of a recipe file.'] });
    if (t.charAt(0) !== '{' && R.linkPayload(t)) return R.decodeLink(t);
    return Promise.resolve(R.validate(t));
  }
  function importFile(file) {
    if (!file) return;
    if (file.size > R.limits.bytes) { showImportError('That file is too large to be a recipe.'); return; }
    file.text().then(function (txt) {
      var v = R.validate(txt);
      if (!preview(v)) showImportError(v.errors[0]);
    });
  }
  function showImportError(msg) {
    var imp = $('rx-import');
    if (imp.hidden) openSheet(imp);
    var e = $('rx-import-error');
    e.hidden = false;
    e.textContent = msg || 'That is not a valid recipe.';
  }
  function openImport(opener) {
    $('rx-import-error').hidden = true;
    $('rx-import-text').value = '';
    openSheet($('rx-import'), opener);
  }

  /* ---------- Wiring ---------- */
  $('rx-photo').addEventListener('change', function (e) { var f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) usePhoto(f); });
  $('rx-yourphoto-clear').addEventListener('click', clearPhoto);
  $('rx-import-open').addEventListener('click', function (e) { openImport(e.currentTarget); });
  document.querySelectorAll('[data-import]').forEach(function (b) { b.addEventListener('click', function () { openImport(b); }); });
  $('rx-import-file').addEventListener('change', function (e) { var f = e.target.files && e.target.files[0]; e.target.value = ''; importFile(f); });
  $('rx-import-go').addEventListener('click', function () {
    importText($('rx-import-text').value).then(function (v) { if (!preview(v)) showImportError(v.errors[0]); });
  });
  var qInput = $('rx-q');
  var qt = 0;
  qInput.addEventListener('input', function () { clearTimeout(qt); qt = setTimeout(function () { ST.q = qInput.value.trim().toLowerCase(); filter(); }, 120); });
  $('rx-none-clear').addEventListener('click', function () { qInput.value = ''; ST.q = ''; setCat('all'); });
  document.querySelectorAll('.rx-sheet [data-close]').forEach(function (b) {
    b.addEventListener('click', function () { var s = b.closest('.rx-sheet'); if (s.id === 'rx-detail') closeDetail(); else closeSheet(s); });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!$('rx-import').hidden) closeSheet($('rx-import'));
    else if (!sheet.hidden) closeDetail();
  });
  /* Keep focus inside an open dialog. */
  document.addEventListener('focusin', function (e) {
    var open = !$('rx-import').hidden ? $('rx-import') : (!sheet.hidden ? sheet : null);
    if (open && !open.contains(e.target)) open.querySelector('.rx-dialog').focus();
  });
  /* A share link, or a recipe id typed or followed while the page is open (#golden-hour), opens that recipe. */
  window.addEventListener('hashchange', function () {
    var h = location.hash;
    if (/r=/.test(h) || (h.length > 1 && !(ST.detail && h === '#' + ST.detail.metadata.id))) readHash();
  });

  var drop = $('rx-drop');
  var depth = 0;
  function hasFiles(e) { return e.dataTransfer && [].slice.call(e.dataTransfer.types || []).indexOf('Files') >= 0; }
  document.addEventListener('dragenter', function (e) { if (!hasFiles(e)) return; depth++; drop.hidden = false; });
  document.addEventListener('dragleave', function () { depth = Math.max(0, depth - 1); if (!depth) drop.hidden = true; });
  document.addEventListener('dragover', function (e) { if (hasFiles(e)) e.preventDefault(); });
  document.addEventListener('drop', function (e) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth = 0;
    drop.hidden = true;
    var files = [].slice.call(e.dataTransfer.files || []);
    var rec = files.filter(function (f) { return LE.files.kindOfName(f.name) || /\.json$/i.test(f.name) || f.type === 'application/json'; })[0];
    if (rec) { importFile(rec); return; }
    var img = files.filter(function (f) { return /^image\//.test(f.type); })[0];
    if (img) usePhoto(img); else say('Drop a recipe file or a photo.');
  });
  document.addEventListener('paste', function (e) {
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    var text = e.clipboardData && e.clipboardData.getData('text');
    if (!text || !(/^\s*\{/.test(text) || R.linkPayload(text))) return;
    e.preventDefault();
    importText(text).then(function (v) { if (!preview(v)) showImportError(v.errors[0]); });
  });

  var sampleWf = R.builtins.filter(function (r) { return r.metadata.id === 'golden-hour'; })[0] || R.builtins[0];
  $('rx-sample-json').textContent = R.stringify(sampleWf);
  /* ?cat=<id> (the landing's "Every wedding look" links) opens the library on that filter. */
  var qCat = new URLSearchParams(location.search).get('cat');
  if (qCat && /^[a-z0-9-]{1,24}$/.test(qCat)) ST.cat = qCat;
  paintLibrary();
  paintMine();
  readHash();
  document.documentElement.classList.add('rx-ready');
  /* The filter bar sticks under the site header, whatever height the theme gives it. */
  var tools = document.querySelector('.rx-tools');
  function topOffset() {
    var top = document.querySelector('.le-top');
    var cs = top && getComputedStyle(top);
    /* The header is a floating pill: what it covers is its height plus its sticky inset. */
    var hgt = cs && cs.position === 'sticky' ? top.offsetHeight + (parseFloat(cs.top) || 0) : 0;
    document.documentElement.style.setProperty('--rx-top', hgt + 'px');
    return hgt;
  }
  if (tools) {
    var hgt0 = topOffset();
    window.addEventListener('resize', topOffset);
    window.addEventListener('scroll', function () {
      tools.classList.toggle('is-stuck', tools.getBoundingClientRect().top <= hgt0 + 1);
    }, { passive: true });
    setTimeout(function () { hgt0 = topOffset(); }, 400);
  }

  window.LERecipesPage = { openDetail: openDetail, usePhoto: usePhoto, importText: importText, state: ST, current: current, favourites: Fav, setCat: setCat };
})();

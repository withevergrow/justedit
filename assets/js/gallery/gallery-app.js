/* JustEdit Gallery: the page (sidebar, toolbar, grid, selection bar, viewer). Dialogs are in gallery-dialogs.js.
   docs/GALLERY.md. Everything stays on this device: the page reads and writes only the folders the person added. */
(function () {
  'use strict';
  var G = window.LEGallery;
  if (!G || G.app) return;
  var U = G.util;
  var $ = function (id) { return document.getElementById(id); };
  var esc = U.esc;
  var PRIVACY = 'Works offline. Your bills, IDs, and photos never leave your device.';
  var LS = 'le-gallery';
  var ICON = {
    photos: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m4 18 5-5 4 4 3-3 4 4"/></svg>',
    heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
    clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    folder: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    box: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h16v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/><path d="M3 4h18v4H3zM10 12h4"/></svg>',
    album: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="14" height="14" rx="2"/><path d="M7 3h12a2 2 0 0 1 2 2v12"/></svg>',
    tag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.4"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    dots: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18" cy="12" r="1.4"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 5 6v5c0 4.5 3 8.2 7 10 4-1.8 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/></svg>',
    chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
    down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 5v6h-6"/></svg>'
  };

  /* ---------- state ---------- */
  var prefs = (function () { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { return {}; } })();
  function savePrefs() { try { localStorage.setItem(LS, JSON.stringify(prefs)); } catch (e) {} }
  var st = {
    source: { kind: 'all' },          /* all | fav | recent | folder (id, dir) | album (id) | tag (name) */
    sort: G.query.SORTS[prefs.sort] ? prefs.sort : 'taken',
    dir: prefs.dir === 'asc' || prefs.dir === 'desc' ? prefs.dir : '',
    q: '', kind: '', orient: '',
    folders: [], albums: [], meta: {}, perms: {},
    shown: [], openDirs: {}, ready: false
  };
  var caps = G.caps();
  var grid = null;
  var app = G.app = { st: st, prefs: prefs, PRIVACY: PRIVACY, ICON: ICON };

  function metaOf(key) { return st.meta[key]; }
  app.metaOf = metaOf;
  function sortDir() { return st.dir || G.query.SORTS[st.sort].dflt; }

  /* ---------- toast ---------- */
  var toastT = 0;
  function toast(msg, o) {
    o = o || {};
    var t = $('ga-toast');
    t.innerHTML = '<span>' + esc(msg) + '</span>' + (o.action ? '<button type="button" class="btn btn-sm">' + esc(o.action.label) + '</button>' : '');
    if (o.action) t.querySelector('button').onclick = function () { t.hidden = true; o.action.fn(); };
    t.hidden = false;
    t.classList.remove('is-out');
    clearTimeout(toastT);
    toastT = setTimeout(function () { t.classList.add('is-out'); setTimeout(function () { t.hidden = true; }, 160); }, o.ms || (o.action ? 7000 : 3600));
  }
  app.toast = toast;

  /* ---------- progress line under the toolbar ---------- */
  function progress(text, frac) {
    var p = $('ga-progress');
    if (text == null) { p.hidden = true; return; }
    p.hidden = false;
    p.querySelector('span').textContent = text;
    p.querySelector('i').style.transform = 'scaleX(' + Math.max(0.02, Math.min(1, frac || 0)) + ')';
  }
  app.progress = progress;

  /* ---------- data ---------- */
  function loadMeta() {
    return G.db.all('meta').then(function (rows) { st.meta = {}; rows.forEach(function (r) { st.meta[r.key] = r; }); });
  }
  function loadAlbums() { return G.db.all('albums').then(function (rows) { st.albums = rows.sort(function (a, b) { return a.created - b.created; }); }); }
  function loadFolders() {
    return G.folders.list().then(function (list) {
      st.folders = list;
      return Promise.all(list.map(function (f) {
        if (f.kind !== 'fs') { st.perms[f.id] = 'granted'; return null; }
        return G.folders.permission(f.id).then(function (p) { st.perms[f.id] = p; }, function () { st.perms[f.id] = 'prompt'; });
      }));
    });
  }
  function setMeta(keys, fn) {
    var ops = [];
    keys.forEach(function (k) {
      var m = st.meta[k] || { key: k, tags: [], fav: false };
      fn(m);
      st.meta[k] = m;
      ops.push(m.tags.length || m.fav ? { store: 'meta', put: m } : { store: 'meta', del: k });
      if (!m.tags.length && !m.fav) delete st.meta[k];
    });
    return G.db.batch(ops).then(function () { renderSide(); if (grid) grid.refresh(keys); if (st.source.kind === 'fav' || st.source.kind === 'tag') refresh(); });
  }
  app.setMeta = setMeta;
  function folderById(id) { for (var i = 0; i < st.folders.length; i++) if (st.folders[i].id === id) return st.folders[i]; return null; }
  app.folderById = folderById;
  function albumById(id) { for (var i = 0; i < st.albums.length; i++) if (st.albums[i].id === id) return st.albums[i]; return null; }
  app.albumById = albumById;
  app.reloadAlbums = function () { return loadAlbums().then(function () { renderSide(); refresh(); }); };
  app.reloadFolders = function () { return loadFolders().then(function () { renderSide(); refresh(); }); };

  /* ---------- what is shown ---------- */
  function sourceFilter() {
    var s = st.source, f = { q: st.q, kind: st.kind, orient: st.orient };
    if (s.kind === 'fav') f.fav = true;
    else if (s.kind === 'recent') f.recent = 30 * 864e5;
    else if (s.kind === 'folder') { f.folder = s.id; f.dir = s.dir || ''; }
    else if (s.kind === 'album') { var a = albumById(s.id); f.album = new Set(a ? a.keys : []); }
    else if (s.kind === 'tag') f.tag = s.name;
    return f;
  }
  function sourceTitle() {
    var s = st.source;
    if (s.kind === 'fav') return 'Favourites';
    if (s.kind === 'recent') return 'Changed in the last 30 days';
    if (s.kind === 'folder') { var f = folderById(s.id); return (f ? f.name : 'Folder') + (s.dir ? ' / ' + s.dir.split('/').join(' / ') : ''); }
    if (s.kind === 'album') { var a = albumById(s.id); return a ? a.name : 'Album'; }
    if (s.kind === 'tag') return '#' + s.name;
    return 'All photos';
  }
  var refreshQ = 0;
  function refresh() {
    if (!st.ready) return;
    cancelAnimationFrame(refreshQ);
    refreshQ = requestAnimationFrame(doRefresh);
  }
  app.refresh = refresh;
  function doRefresh() {
    var all = G.index.all();
    var shown = G.query.sort(G.query.filter(all, sourceFilter(), metaOf), st.sort, sortDir());
    st.shown = shown;
    $('ga-title').textContent = sourceTitle();
    var srcBtn = $('ga-src-name'); if (srcBtn) srcBtn.textContent = sourceTitle();
    var bytes = 0; shown.forEach(function (it) { bytes += it.size || 0; });
    $('ga-count').textContent = shown.length ? shown.length.toLocaleString() + (shown.length === 1 ? ' photo' : ' photos') + ', ' + U.fmtBytes(bytes) : '';
    var sections = G.query.group(shown, st.sort);
    if (grid) {
      grid.setCaptions(captionsOn()); grid.setData(sections);
      /* The caption says the sorted value (size, dimensions): a new sort redraws the names on tiles already shown. */
      if (st.sort !== labelSort) { labelSort = st.sort; grid.refresh(); }
    }
    renderKinds(all);
    renderEmpty(all.length, shown.length);
    var d = sortDir(), s = st.sort;
    var dirLabel = s === 'name' || s === 'type' ? (d === 'asc' ? 'A to Z' : 'Z to A') : (s === 'taken' || s === 'mtime') ? (d === 'desc' ? 'Newest' : 'Oldest') : (d === 'desc' ? 'Largest' : 'Smallest');
    var db = $('ga-dir'); db.querySelector('span').textContent = dirLabel; db.setAttribute('aria-label', 'Order: ' + dirLabel + ' first');
    db.classList.toggle('is-asc', d === 'asc');
  }

  /* Type and shape chips: only the kinds present, so the row stays short. */
  function renderKinds(all) {
    var have = {};
    all.forEach(function (it) { var k = it.type === 'image/x-raw' ? 'raw' : /^jpe?g$/.test(it.ext) ? 'jpg' : it.ext; have[k] = (have[k] || 0) + 1; });
    var kinds = Object.keys(have).sort(function (a, b) { return have[b] - have[a]; }).slice(0, 6);
    var html = '<button type="button" class="ga-chip" data-kind="" aria-pressed="' + (!st.kind && !st.orient) + '">All</button>';
    if (kinds.length > 1) kinds.forEach(function (k) { html += '<button type="button" class="ga-chip" data-kind="' + esc(k) + '" aria-pressed="' + (st.kind === k) + '">' + esc(k.toUpperCase()) + '</button>'; });
    html += '<button type="button" class="ga-chip ga-hide-phone" data-orient="portrait" aria-pressed="' + (st.orient === 'portrait') + '">Portrait</button>' +
      '<button type="button" class="ga-chip ga-hide-phone" data-orient="landscape" aria-pressed="' + (st.orient === 'landscape') + '">Landscape</button>';
    var box = $('ga-kinds');
    if (box.getAttribute('data-sig') !== html) { box.innerHTML = html; box.setAttribute('data-sig', html); }
  }

  function renderEmpty(total, shown) {
    var e = $('ga-empty'), g = $('ga-grid');
    var start = !total && !st.folders.length;
    /* Nothing to sort, filter, search or select yet: the start card is the whole page. */
    document.body.classList.toggle('ga-is-start', start);
    if (shown) { e.hidden = true; g.hidden = false; return; }
    g.hidden = false;
    e.hidden = false;
    if (start) {
      g.hidden = true;
      e.className = 'ga-empty is-start';
      e.innerHTML =
        '<div class="ga-start">' +
          '<div class="ga-start-art" aria-hidden="true">' + ICON.photos + '</div>' +
          '<h2>All your photo folders, in one fast gallery</h2>' +
          '<p>Add the folders where your photos live. Sort them, rename many at once, make albums and edit them in bulk. ' + esc(PRIVACY) + '</p>' +
          '<div class="ga-start-acts">' +
            (caps.fs
              ? '<button type="button" class="btn btn-primary btn-lg" data-act="add">' + ICON.folder + '<span>Add a folder</span></button>'
              : '<button type="button" class="btn btn-primary btn-lg" data-act="pick">' + ICON.photos + '<span>Add photos</span></button>' +
                (caps.dirInput ? '<button type="button" class="btn btn-lg" data-act="pickdir">' + ICON.folder + '<span>Add a whole folder</span></button>' : '')) +
          '</div>' +
          (caps.fs
            ? '<p class="ga-start-note">' + ICON.lock + '<span>Your browser asks before the gallery can see a folder. It shows the photos where they are and only changes a file when you ask it to.</span></p>'
            : '<p class="ga-start-note">' + ICON.box + '<span>This browser cannot keep access to a folder. The photos you add are copied into its own storage on this device and stay there until you remove them here. Edited photos are saved there too, and you can download them.</span></p>') +
          '<ul class="ga-start-list"><li><b>Sort and find</b>by date taken, name, size, type or camera</li><li><b>Rename many</b>with a date, a counter or your own words</li><li><b>Edit in bulk</b>resize, convert, compress, add a look, saved as copies</li></ul>' +
        '</div>';
      return;
    }
    e.className = 'ga-empty';
    var why = st.q ? 'No photos match “' + esc(st.q) + '”.' : st.source.kind === 'fav' ? 'No favourites yet. Select photos and choose Favourite.' :
      st.source.kind === 'album' ? 'This album is empty. Select photos anywhere and choose Add to album.' :
      (st.kind || st.orient) ? 'No photos of this kind here.' : 'No photos here yet.';
    var f = st.source.kind === 'folder' ? folderById(st.source.id) : null;
    if (f && st.perms[f.id] !== 'granted') why = 'Allow access to see the photos in this folder again.';
    e.innerHTML = '<p>' + why + '</p>' + (st.q || st.kind || st.orient ? '<button type="button" class="btn btn-sm" data-act="reset-filters">Show all</button>' : '') +
      (f && st.perms[f.id] !== 'granted' ? '<button type="button" class="btn btn-primary btn-sm" data-allow="' + esc(f.id) + '">Allow access</button>' : '');
  }

  /* ---------- sidebar ---------- */
  function countWhere(fn) { var n = 0; G.index.all().forEach(function (it) { if (fn(it)) n++; }); return n; }
  function navBtn(attrs, icon, label, count, on, extra) {
    return '<li class="ga-nav-row">' +
      '<button type="button" class="ga-nav' + (on ? ' is-on' : '') + '" ' + attrs + (on ? ' aria-current="true"' : '') + '>' + icon +
      '<span class="ga-nav-l">' + esc(label) + '</span>' + (count ? '<span class="ga-nav-n">' + count.toLocaleString() + '</span>' : '') + '</button>' +
      (extra || '') + '</li>';
  }
  function isSrc(kind, id, dir) { var s = st.source; return s.kind === kind && (id == null || s.id === id || s.name === id) && (dir == null || (s.dir || '') === dir); }
  function dirTree(f) {
    var dirs = G.index.dirs(f.id).filter(function (d) { return d; });
    if (!dirs.length) return '';
    var counts = {};
    G.index.byFolder(f.id).forEach(function (it) { var parts = (it.dir || '').split('/'); for (var i = 1; i <= parts.length; i++) { var p = parts.slice(0, i).join('/'); if (p) counts[p] = (counts[p] || 0) + 1; } });
    var cur = st.source.kind === 'folder' && st.source.id === f.id ? (st.source.dir || '') : null;
    var out = '';
    dirs.sort(function (a, b) { return a.localeCompare(b, undefined, { numeric: true }); }).forEach(function (d) {
      var parent = d.indexOf('/') < 0 ? '' : d.slice(0, d.lastIndexOf('/'));
      /* A sub folder shows when its parent is open: the folder itself, or a sub folder the person is in. */
      var open = parent === '' || (cur != null && (cur === parent || cur.indexOf(parent + '/') === 0)) || st.openDirs[f.id + ':' + parent];
      if (!open) return;
      var depth = d.split('/').length;
      out += '<li class="ga-nav-row ga-sub" style="--depth:' + depth + '"><button type="button" class="ga-nav' + (cur === d ? ' is-on' : '') + '" data-src="folder" data-id="' + esc(f.id) + '" data-dir="' + esc(d) + '">' +
        '<span class="ga-nav-l">' + esc(d.split('/').pop()) + '</span><span class="ga-nav-n">' + (counts[d] || 0).toLocaleString() + '</span></button></li>';
    });
    return out ? '<ul class="ga-subs">' + out + '</ul>' : '';
  }
  /* Sub folders show without a click while there are only a few folders; the folder menu can still hide them. */
  function subsOpen(id) { return st.openDirs[id] != null ? !!st.openDirs[id] : st.folders.length <= 3; }
  function renderSide() {
    var all = G.index.all();
    var html = '<div class="ga-side-in">';
    html += '<div class="ga-side-sec"><ul>' +
      navBtn('data-src="all"', ICON.photos, 'All photos', all.length, isSrc('all')) +
      navBtn('data-src="fav"', ICON.heart, 'Favourites', Object.keys(st.meta).filter(function (k) { return st.meta[k].fav && G.index.get(k); }).length, isSrc('fav')) +
      navBtn('data-src="recent"', ICON.clock, 'Recently changed', countWhere(function (it) { return Date.now() - (it.mtime || 0) < 30 * 864e5; }), isSrc('recent')) +
      '</ul></div>';
    html += '<div class="ga-side-sec"><h2>Folders</h2><ul>';
    st.folders.forEach(function (f) {
      var perm = st.perms[f.id];
      var n = G.index.byFolder(f.id).length;
      var allow = f.kind === 'fs' && perm !== 'granted';
      var more = '<button type="button" class="ga-nav-more" data-folder-menu="' + esc(f.id) + '" aria-label="Folder options for ' + esc(f.name) + '" title="Read again or forget">' + ICON.dots + '</button>';
      html += navBtn('data-src="folder" data-id="' + esc(f.id) + '" data-dir=""', f.kind === 'fs' ? ICON.folder : ICON.box, f.name, allow ? null : n, isSrc('folder', f.id, ''), more);
      if (allow) html += '<li class="ga-allow"><button type="button" class="btn btn-sm btn-primary" data-allow="' + esc(f.id) + '">' + ICON.lock + '<span>Allow access again</span></button></li>';
      else if (f.kind === 'stored') html += '<li class="ga-stored-note">Copies kept in this browser</li>';
      if (!allow && (isSrc('folder', f.id) || subsOpen(f.id))) html += dirTree(f);
    });
    html += '<li class="ga-nav-row"><button type="button" class="ga-nav ga-nav-add" data-act="' + (caps.fs ? 'add' : 'pick') + '">' + ICON.plus + '<span class="ga-nav-l">' + (caps.fs ? 'Add a folder' : 'Add photos') + '</span></button></li>';
    html += '</ul></div>';
    html += '<div class="ga-side-sec"><h2>Albums</h2><ul>';
    st.albums.forEach(function (a) {
      var n = a.keys.filter(function (k) { return G.index.get(k); }).length;
      html += navBtn('data-src="album" data-id="' + esc(a.id) + '"', ICON.album, a.name, n, isSrc('album', a.id), '<button type="button" class="ga-nav-more" data-album-menu="' + esc(a.id) + '" aria-label="Album options for ' + esc(a.name) + '" title="Rename or delete the album">' + ICON.dots + '</button>');
    });
    html += '<li class="ga-nav-row"><button type="button" class="ga-nav ga-nav-add" data-act="new-album">' + ICON.plus + '<span class="ga-nav-l">New album</span></button></li></ul></div>';
    var tags = {};
    Object.keys(st.meta).forEach(function (k) { if (!G.index.get(k)) return; (st.meta[k].tags || []).forEach(function (t) { tags[t] = (tags[t] || 0) + 1; }); });
    var tagNames = Object.keys(tags).sort(function (a, b) { return a.localeCompare(b); });
    if (tagNames.length) {
      html += '<div class="ga-side-sec"><h2>Tags</h2><ul class="ga-tags">';
      tagNames.forEach(function (t) { html += '<li><button type="button" class="ga-tagchip' + (isSrc('tag', t) ? ' is-on' : '') + '" data-src="tag" data-id="' + esc(t) + '">#' + esc(t) + ' <span>' + tags[t] + '</span></button></li>'; });
      html += '</ul></div>';
    }
    html += '<p class="ga-side-privacy">' + ICON.shield + '<span>' + esc(PRIVACY) + '</span></p>';
    html += '</div>';
    var side = $('ga-side');
    var y = side.scrollTop;
    side.innerHTML = '<div class="ga-side-grip" aria-hidden="true"></div>' + html;
    side.scrollTop = y;
  }
  app.renderSide = renderSide;
  /* On a phone the sources are a sheet from the bottom edge: its grip drags it, and so does its list by the shared sheet
     rules (LE.motion.drive, le-motion.js): it rests at its own height or at full, and pulled down it closes. */
  function sideSheet() {
    var side = $('ga-side');
    if (!window.LE || !LE.motion || !LE.motion.drive || !window.matchMedia) return;
    var mq = window.matchMedia('(max-width: 900px)');
    LE.motion.drive(side, {
      handle: function (t) { return !!(t.closest && t.closest('.ga-side-grip')); },
      on: function () { return mq.matches && document.body.classList.contains('ga-side-open'); },
      close: function () { document.body.classList.remove('ga-side-open'); }
    });
  }

  function setSource(s) {
    st.source = s;
    if (s.kind === 'folder') st.openDirs[s.id] = true;
    if (grid) { grid.selection.clear(); grid.selectMode(false); }
    renderSide();
    refresh();
    document.body.classList.remove('ga-side-open');
    if (grid) $('ga-grid').scrollTop = 0;
  }
  app.setSource = setSource;

  /* ---------- folders ---------- */
  function addFolder() {
    if (!caps.fs) { $('ga-pick').click(); return; }
    G.folders.add().then(function (f) {
      if (!f) return;
      st.perms[f.id] = 'granted';
      return loadFolders().then(function () { setSource({ kind: 'folder', id: f.id, dir: '' }); toast('Added “' + f.name + '”. ' + G.index.byFolder(f.id).length.toLocaleString() + ' photos.'); });
    }).catch(function (e) {
      if (e && e.name === 'AbortError') return;
      toast(e && e.code === 'denied' ? 'The browser did not allow access to that folder.' : (e && e.message) || 'Could not add that folder.');
    });
  }
  app.addFolder = addFolder;
  /* Photos picked while a stored folder is open join it; a whole folder picked becomes its own folder in the list. */
  function addPicked(files, name, asNew) {
    files = [].slice.call(files || []).filter(function (f) { return U.isPhoto(f.name); });
    if (!files.length) { toast('No photos in what you picked.'); return; }
    progress('Keeping ' + files.length.toLocaleString() + (files.length === 1 ? ' photo' : ' photos') + ' in this browser…', 0.1);
    var target = !asNew && st.source.kind === 'folder' && folderById(st.source.id) && folderById(st.source.id).kind === 'stored' ? folderById(st.source.id) : null;
    var p = target ? G.folders.addToStored(target.id, files).then(function () { return target; }) : G.folders.addFiles(files, name || 'Added photos');
    p.then(function (f) {
      progress(null);
      return loadFolders().then(function () { setSource({ kind: 'folder', id: f.id, dir: '' }); toast('Added ' + files.length + (files.length === 1 ? ' photo' : ' photos') + ' to this browser’s storage.'); });
    }).catch(function (e) {
      progress(null);
      toast(e && e.name === 'QuotaExceededError' ? 'There is not enough space in this browser for those photos.' : (e && e.message) || 'Could not keep those photos.');
    });
  }
  function allow(id) {
    G.folders.allow(id).then(function (p) {
      st.perms[id] = p;
      renderSide(); refresh();
      if (p !== 'granted') toast('The browser did not allow access. You can try again any time.');
    }).catch(function (e) { toast((e && e.message) || 'Could not open that folder again.'); });
  }

  /* ---------- the grid ---------- */
  /* Sorted by name, size or dimensions, each photo says the value it is sorted by (unless names are switched off in View). */
  function captionsOn() { return prefs.captions != null ? !!prefs.captions : /^(name|size|dims)$/.test(st.sort); }
  app.captionsOn = captionsOn;
  var labelSort = null;
  function tileLabel(it) {
    if (st.sort === 'size' && it.size) return it.name + ' · ' + U.fmtBytes(it.size);
    if (st.sort === 'dims' && it.w) return it.name + ' · ' + it.w + ' × ' + it.h;
    return it.name;
  }
  function badges(it) {
    var b = [];
    var m = st.meta[it.key];
    if (m && m.fav) b.push({ text: 'Favourite', kind: 'fav' });
    if (it.type === 'image/x-raw') b.push({ text: 'RAW', kind: 'type' });
    else if (it.ext === 'gif') b.push({ text: 'GIF', kind: 'type' });
    else if (it.ext === 'heic' || it.ext === 'heif') b.push({ text: 'HEIC', kind: 'type' });
    return b;
  }
  function makeGrid() {
    grid = new G.Grid($('ga-grid'), {
      tile: prefs.tile || (matchMedia('(max-width: 600px)').matches ? 112 : 176),
      gap: matchMedia('(max-width: 600px)').matches ? 2 : 4,
      fit: prefs.fit === 'contain' ? 'contain' : 'cover',
      captions: captionsOn(),
      thumb: function (it, cb) { return G.thumbs.load(it, cb); },
      label: tileLabel,
      badges: badges,
      onOpen: function (it) { openViewer(it.key); },
      onSelect: updateSelbar,
      onContext: function (it, ev) { if (!grid.selection.has(it.key)) grid.selection.set([it.key]); openMenu(ev, selectionMenu()); },
      onTile: function (px) { prefs.tile = px; savePrefs(); }
    });
    app.grid = grid;
  }

  /* ---------- selection bar ---------- */
  function selected() { return grid ? st.shown.filter(function (it) { return grid.selection.has(it.key); }) : []; }
  app.selected = selected;
  function updateSelbar() {
    var n = grid.selection.size;
    var bar = $('ga-selbar');
    bar.hidden = !n;
    document.body.classList.toggle('ga-selecting', !!n);
    $('ga-selcount').textContent = n ? n.toLocaleString() + ' selected' : '';
    /* Editing a whole folder starts with one click, not a hundred. */
    var allBtn = $('ga-selall'), shownN = st.shown.length;
    allBtn.hidden = !n || n >= shownN;
    allBtn.textContent = 'Select all ' + shownN.toLocaleString();
    var sel = $('ga-select');
    sel.setAttribute('aria-pressed', n || grid.inSelectMode ? 'true' : 'false');
    var allFav = n && selected().every(function (it) { var m = st.meta[it.key]; return m && m.fav; });
    var fav = bar.querySelector('[data-act="fav"] span');
    if (fav) fav.textContent = allFav ? 'Unfavourite' : 'Favourite';
  }
  function selectionMenu() {
    var items = selected();
    var allFav = items.length && items.every(function (it) { var m = st.meta[it.key]; return m && m.fav; });
    return [
      { label: 'Edit all', sub: 'Resize, convert, compress, add a look', act: 'edit' },
      { label: 'Rename', sub: 'One name or a pattern for many', act: 'rename' },
      { label: 'Move or copy', sub: 'To another of your folders', act: 'move' },
      { label: 'Add to album', act: 'album' },
      { label: 'Tag', act: 'tag' },
      { label: allFav ? 'Unfavourite' : 'Favourite', act: 'fav' },
      { label: 'Open in Design Studio', act: 'open-studio' },
      { label: 'Open in Expert mode', act: 'open-expert' },
      { label: 'Make a PDF', sub: 'Every selected photo as a page', act: 'open-pdf' },
      { label: 'Download', sub: items.length > 1 ? 'As one ZIP file' : 'Save a copy', act: 'download' },
      { label: 'Delete', act: 'delete', danger: true }
    ];
  }

  /* ---------- menus ---------- */
  var menuFor = null;
  function openMenu(anchorOrEvent, rows) {
    var m = $('ga-menu');
    m.innerHTML = rows.map(function (r, i) {
      if (r.sep) return '<hr>';
      return '<button type="button" role="menuitem" data-i="' + i + '"' + (r.danger ? ' class="is-danger"' : '') + (r.disabled ? ' disabled' : '') + '><span>' + esc(r.label) + '</span>' + (r.sub ? '<small>' + esc(r.sub) + '</small>' : '') + '</button>';
    }).join('');
    m.hidden = false;
    var x, y, rect = null;
    if (anchorOrEvent && anchorOrEvent.getBoundingClientRect) { rect = anchorOrEvent.getBoundingClientRect(); x = rect.left; y = rect.bottom + 4; }
    else if (anchorOrEvent && anchorOrEvent.clientX != null && anchorOrEvent.clientX) { x = anchorOrEvent.clientX; y = anchorOrEvent.clientY; }
    else { var t = document.activeElement && document.activeElement.getBoundingClientRect ? document.activeElement.getBoundingClientRect() : { left: 20, bottom: 80 }; x = t.left; y = t.bottom; }
    var w = m.offsetWidth, h = m.offsetHeight;
    if (x + w > innerWidth - 8) x = Math.max(8, innerWidth - w - 8);
    if (y + h > innerHeight - 8) y = Math.max(8, (rect ? rect.top - h - 4 : innerHeight - h - 8));
    m.style.left = x + 'px'; m.style.top = y + 'px';
    m.style.transformOrigin = (rect && y < rect.top ? 'bottom' : 'top') + ' left';
    menuFor = { rows: rows, back: document.activeElement };
    var first = m.querySelector('button:not([disabled])'); if (first) first.focus();
  }
  function closeMenu(refocus) {
    var m = $('ga-menu');
    if (m.hidden) return;
    m.hidden = true;
    if (refocus && menuFor && menuFor.back && menuFor.back.focus) menuFor.back.focus();
    menuFor = null;
  }
  app.openMenu = openMenu; app.closeMenu = closeMenu;
  $('ga-menu').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-i]'); if (!b || !menuFor) return;
    var r = menuFor.rows[+b.getAttribute('data-i')];
    closeMenu(false);
    if (r.fn) r.fn(); else if (r.act) act(r.act, b);
  });
  $('ga-menu').addEventListener('keydown', function (e) {
    var bs = [].slice.call($('ga-menu').querySelectorAll('button:not([disabled])')), i = bs.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); bs[(i + 1) % bs.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(true); }
    else if (e.key === 'Tab') closeMenu(false);
  });
  document.addEventListener('pointerdown', function (e) { if (!$('ga-menu').hidden && !e.target.closest('#ga-menu')) closeMenu(false); }, true);

  /* ---------- actions ---------- */
  function need(n) { if (!grid.selection.size) { toast(n || 'Select some photos first.'); return false; } return true; }
  function dialogs() { return G.dialogs; }
  function act(a, el) {
    var D = dialogs();
    switch (a) {
      case 'add': addFolder(); break;
      case 'pick': if (caps.dirInput && !caps.fs && el && el.closest && el.closest('.ga-top')) { openMenu(el, [{ label: 'Pick photos', fn: function () { $('ga-pick').click(); } }, { label: 'Pick a whole folder', sub: 'Every photo in it', fn: function () { $('ga-pickdir').click(); } }]); } else $('ga-pick').click(); break;
      case 'pickdir': $('ga-pickdir').click(); break;
      case 'search': document.body.classList.add('ga-searching'); $('ga-q').focus(); break;
      case 'settings': D.view(el); break;
      case 'select': if (grid.selection.size || grid.inSelectMode) { grid.selection.clear(); grid.selectMode(false); } else grid.selectMode(true); updateSelbar(); break;
      case 'select-all': grid.selection.all(); updateSelbar(); break;
      case 'clear': grid.selection.clear(); grid.selectMode(false); updateSelbar(); break;
      case 'edit': if (need()) D.bulk(selected()); break;
      case 'rename': if (need()) D.rename(selected()); break;
      case 'move': if (need()) D.move(selected()); break;
      case 'album': if (need()) D.album(selected(), el); break;
      case 'tag': if (need()) D.tags(selected()); break;
      case 'fav': if (need()) { var items = selected(); var on = !items.every(function (it) { var m = st.meta[it.key]; return m && m.fav; }); setMeta(items.map(function (it) { return it.key; }), function (m) { m.fav = on; }).then(function () { updateSelbar(); toast(on ? 'Added to Favourites.' : 'Removed from Favourites.'); }); } break;
      case 'open': if (need()) openMenu(el, [
        { label: 'Design Studio', sub: grid.selection.size > 1 ? 'Opens the first selected photo' : 'Add text, shapes and more', act: 'open-studio' },
        { label: 'Expert mode', sub: 'RAW develop, curves, grading, masks', act: 'open-expert' },
        { label: 'PDF Studio', sub: 'Every selected photo as a page', act: 'open-pdf' },
        { label: 'Download', sub: grid.selection.size > 1 ? 'As one ZIP file' : 'Save a copy', act: 'download' }
      ]); break;
      case 'open-studio': if (need()) openIn('studio', selected()); break;
      case 'open-expert': if (need()) openIn('expert', selected()); break;
      case 'open-pdf': if (need()) openIn('pdf', selected()); break;
      case 'download': if (need()) download(selected()); break;
      case 'delete': if (need()) D.remove(selected()); break;
      case 'more': openMenu(el, selectionMenu().filter(function (r) { return ['album', 'tag', 'fav', 'delete', 'download', 'open-pdf'].indexOf(r.act) >= 0; })); break;
      case 'new-album': D.newAlbum([]); break;
      case 'reset-filters': st.q = ''; st.kind = ''; st.orient = ''; $('ga-q').value = ''; refresh(); break;
    }
  }
  app.act = act;

  /* ---------- open in another studio ---------- */
  var VIEWABLE = /^image\/(jpeg|png|webp|gif|avif|bmp)$/;
  function asFileFor(it, f) {
    var t = f.type || it.type || '';
    return new File([f], it.name, { type: t === 'image/x-raw' ? 'application/octet-stream' : t });
  }
  function toJpeg(it, f) {
    /* HEIC, TIFF and friends: PDF Studio takes JPEG, PNG, WebP, GIF, BMP and AVIF, so others go through the engine first. */
    if (VIEWABLE.test(f.type) || !window.LE || !LE.load) return Promise.resolve(f);
    return LE.load(f).then(function (cv) { return LE.toBlob(cv, 'image/jpeg', 0.92); }).then(function (b) { return new File([b], it.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }); });
  }
  function openIn(where, items) {
    if (!window.LE || !LE.handoff) { toast('Still loading. Try again in a moment.'); return; }
    var root = document.documentElement.getAttribute('data-root') || '../';
    if (where === 'pdf') {
      var list = items.slice(0, 200);
      progress('Getting ' + list.length + ' photos ready for PDF Studio', 0.1);
      var done = 0;
      Promise.all(list.map(function (it) { return G.files.get(it).then(function (f) { return toJpeg(it, asFileFor(it, f)); }).then(function (f) { done++; progress('Getting photos ready for PDF Studio', done / list.length); return f; }, function () { return null; }); }))
        .then(function (files) {
          files = files.filter(Boolean);
          if (!files.length) throw new Error('None of these photos could be read.');
          var meta = { name: files[0].name, from: 'gallery', files: files.map(function (f) { return { blob: f, name: f.name, type: f.type }; }) };
          return LE.handoff.put(files[0], meta);
        })
        .then(function () { try { localStorage.setItem('le-handoff-at', String(Date.now())); } catch (e) {} location.href = root + 'pdf-studio/?from=convert'; })
        .catch(function (e) { progress(null); toast((e && e.message) || 'Could not open PDF Studio.'); });
      if (items.length > 200) toast('PDF Studio takes 200 photos at a time. The first 200 are on their way.');
      return;
    }
    var it = items[0];
    G.files.get(it).then(function (f) {
      return LE.handoff.put(asFileFor(it, f), { name: it.name, from: 'gallery' });
    }).then(function () {
      try { localStorage.setItem('le-handoff-at', String(Date.now())); } catch (e) {}
      location.href = root + 'studio/' + (where === 'expert' ? '?mode=expert' : '');
    }).catch(function (e) { toast((e && e.message) || 'Could not open that photo.'); });
  }
  app.openIn = openIn;

  function saveBlob(blob, name) {
    if (window.IT && IT.download) { IT.download(blob, name); return; }
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  app.saveBlob = saveBlob;
  function download(items) {
    if (items.length === 1) { G.files.get(items[0]).then(function (f) { saveBlob(f, items[0].name); toast('Saved to Downloads.'); }); return; }
    if (!window.LE || !LE.zip) { toast('Still loading. Try again in a moment.'); return; }
    progress('Packing ' + items.length + ' photos', 0);
    var parts = [], used = {}, i = 0;
    (function next() {
      if (i >= items.length) {
        progress(null);
        saveBlob(LE.zip(parts), 'Photos.zip');
        toast('Saved ' + parts.length + ' photos to Downloads as one ZIP file.');
        return;
      }
      var it = items[i++];
      G.files.get(it).then(function (f) { return f.arrayBuffer(); }).then(function (buf) {
        var n = it.name, k = 2; while (used[n.toLowerCase()]) n = it.name.replace(/(\.[^.]+)?$/, ' (' + (k++) + ')$1');
        used[n.toLowerCase()] = 1;
        parts.push({ name: n, data: new Uint8Array(buf) });
      }, function () {}).then(function () { progress('Packing photos', i / items.length); next(); });
    })();
  }
  app.download = download;

  /* ---------- viewer ---------- */
  var vw = { key: null, url: null, info: !!prefs.info, x0: 0, y0: 0 };
  function openViewer(key) {
    var v = $('ga-viewer');
    if (v.hidden) { vw.back = document.activeElement; v.hidden = false; document.body.classList.add('ga-viewing'); }
    showInViewer(key);
  }
  app.openViewer = openViewer;
  function viewerIndex() { for (var i = 0; i < st.shown.length; i++) if (st.shown[i].key === vw.key) return i; return -1; }
  function fmtWhen(t) { try { return new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return new Date(t).toLocaleString(); } }
  function infoHtml(it) {
    var ex = it.exif || {};
    var rows = [];
    rows.push(['Name', it.name]);
    var f = folderById(it.folder);
    rows.push(['Folder', (f ? f.name : '') + (it.dir ? ' / ' + it.dir.split('/').join(' / ') : '')]);
    if (it.taken) rows.push(['Taken', fmtWhen(it.taken)]);
    rows.push(['Changed', it.mtime ? fmtWhen(it.mtime) : 'Unknown']);
    rows.push(['Size', U.fmtBytes(it.size) + (it.w ? ', ' + it.w + ' × ' + it.h + ' px' : '')]);
    rows.push(['Type', (it.ext || '').toUpperCase()]);
    var cam = [ex.make, ex.model].filter(Boolean).join(' ');
    if (cam) rows.push(['Camera', cam]);
    if (ex.lens) rows.push(['Lens', ex.lens]);
    var set = [ex.fnum ? 'f/' + (+ex.fnum).toFixed(1).replace(/\.0$/, '') : '', ex.exp ? (ex.exp < 1 ? '1/' + Math.round(1 / ex.exp) : ex.exp) + ' s' : '', ex.iso ? 'ISO ' + ex.iso : '', ex.focal ? Math.round(ex.focal) + ' mm' : ''].filter(Boolean).join(', ');
    if (set) rows.push(['Settings', set]);
    if (ex.gps) rows.push(['Location', 'Saved in the file. Edit all, then Remove details, takes it out of copies.']);
    var m = st.meta[it.key] || { tags: [] };
    return '<dl>' + rows.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>' +
      '<div class="ga-vtags"><h3>Tags</h3><div>' + (m.tags || []).map(function (t) { return '<span class="ga-tagchip">#' + esc(t) + '</span>'; }).join('') +
      '<button type="button" class="btn btn-sm" data-vact="tag">' + ICON.tag + '<span>Edit tags</span></button></div></div>';
  }
  function showInViewer(key) {
    var it = G.index.get(key);
    if (!it) { closeViewer(); return; }
    vw.key = key;
    var v = $('ga-viewer');
    var i = viewerIndex(), n = st.shown.length;
    var m = st.meta[key] || {};
    v.classList.toggle('show-info', vw.info);
    v.innerHTML =
      '<div class="ga-vtop">' +
        '<button type="button" class="ga-ib has-label" data-vact="close" aria-label="Close photo (Esc)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg><span>Close</span></button>' +
        '<div class="ga-vname"><b>' + esc(it.name) + '</b><span>' + (i >= 0 ? (i + 1).toLocaleString() + ' of ' + n.toLocaleString() : '') + '</span></div>' +
        '<div class="ga-vacts">' +
          '<button type="button" class="ga-ib has-label" data-vact="fav" aria-pressed="' + !!m.fav + '">' + ICON.heart + '<span>' + (m.fav ? 'Favourite' : 'Favourite') + '</span></button>' +
          '<button type="button" class="ga-ib has-label ga-hide-phone" data-vact="rename"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h11M4 12h7M4 17h9"/><path d="m15 17 5-5-2-2-5 5v2z"/></svg><span>Rename</span></button>' +
          '<button type="button" class="ga-ib has-label" data-vact="open" aria-haspopup="menu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg><span>Edit</span></button>' +
          '<button type="button" class="ga-ib has-label" data-vact="info" aria-pressed="' + vw.info + '"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/></svg><span>Details</span></button>' +
          '<button type="button" class="ga-ib has-label ga-hide-phone is-danger" data-vact="delete"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg><span>Delete</span></button>' +
        '</div>' +
      '</div>' +
      '<div class="ga-vstage">' +
        '<button type="button" class="ga-vnav ga-vprev" data-vact="prev" aria-label="Previous photo"' + (i <= 0 ? ' disabled' : '') + '>' + ICON.chev + '<span>Previous</span></button>' +
        '<figure class="ga-vfig"><img alt="' + esc(it.name) + '" draggable="false"><figcaption class="ga-vmsg" hidden></figcaption></figure>' +
        '<button type="button" class="ga-vnav ga-vnext" data-vact="next" aria-label="Next photo"' + (i < 0 || i >= n - 1 ? ' disabled' : '') + '>' + ICON.chev + '<span>Next</span></button>' +
      '</div>' +
      '<aside class="ga-vinfo" aria-label="Photo details">' + infoHtml(it) + '</aside>';
    var img = v.querySelector('img');
    var cached = G.thumbs.cached(key);
    if (cached) { img.src = cached; img.classList.add('is-thumb'); }
    loadFull(it, img, v.querySelector('.ga-vmsg'));
    v.querySelector('[data-vact="close"]').focus({ preventScroll: true });
    /* Neighbours' thumbnails first, so stepping through feels instant. */
    if (st.shown[i + 1]) G.thumbs.load(st.shown[i + 1], function () {});
    if (st.shown[i - 1]) G.thumbs.load(st.shown[i - 1], function () {});
  }
  function loadFull(it, img, msg) {
    var key = it.key;
    if (vw.url) { URL.revokeObjectURL(vw.url); vw.url = null; }
    G.files.get(it).then(function (f) {
      if (vw.key !== key) return null;
      var t = f.type || it.type;
      if (VIEWABLE.test(t) || t === 'image/svg+xml') return f;
      if (it.type === 'image/x-raw') { msg.hidden = false; msg.textContent = 'Camera RAW. This is the preview saved in the file. Choose Edit, then Expert mode, to develop it.'; return null; }
      if (!window.LE || !LE.load) return null;
      return LE.load(f).then(function (cv) { return LE.toBlob(cv, 'image/jpeg', 0.92); });
    }).then(function (b) {
      if (!b || vw.key !== key) return;
      vw.url = URL.createObjectURL(b);
      var pre = new Image();
      pre.onload = function () { if (vw.key !== key) return; img.src = vw.url; img.classList.remove('is-thumb'); };
      pre.onerror = function () { if (vw.key === key && !img.src) { msg.hidden = false; msg.textContent = 'This photo cannot be shown in this browser.'; } };
      pre.src = vw.url;
    }).catch(function (e) {
      if (vw.key !== key) return;
      msg.hidden = false;
      msg.textContent = e && e.code === 'denied' ? 'Allow access to this folder again to see the photo.' : e && e.code === 'gone' ? 'This file is no longer in the folder.' : 'This photo cannot be shown in this browser.';
    });
  }
  function closeViewer() {
    var v = $('ga-viewer');
    if (v.hidden) return;
    v.hidden = true; v.innerHTML = '';
    document.body.classList.remove('ga-viewing');
    if (vw.url) { URL.revokeObjectURL(vw.url); vw.url = null; }
    var k = vw.key; vw.key = null;
    if (grid && k) { grid.scrollTo(k); grid.focus(k); }
    else if (vw.back && vw.back.focus) vw.back.focus();
  }
  app.closeViewer = closeViewer;
  app.viewerKey = function () { return vw.key; };
  function step(d) { var i = viewerIndex(); var nx = st.shown[i + d]; if (nx) showInViewer(nx.key); }
  $('ga-viewer').addEventListener('click', function (e) {
    var b = e.target.closest('[data-vact]');
    if (!b) { if (e.target.classList.contains('ga-vstage')) closeViewer(); return; }
    var it = G.index.get(vw.key);
    switch (b.getAttribute('data-vact')) {
      case 'close': closeViewer(); break;
      case 'prev': step(-1); break;
      case 'next': step(1); break;
      case 'info': vw.info = !vw.info; prefs.info = vw.info; savePrefs(); $('ga-viewer').classList.toggle('show-info', vw.info); b.setAttribute('aria-pressed', vw.info); break;
      case 'fav': if (it) { var on = !(st.meta[it.key] && st.meta[it.key].fav); setMeta([it.key], function (m) { m.fav = on; }).then(function () { b.setAttribute('aria-pressed', on); }); } break;
      case 'rename': if (it) G.dialogs.rename([it]); break;
      case 'tag': if (it) G.dialogs.tags([it]); break;
      case 'delete': if (it) G.dialogs.remove([it]); break;
      case 'open': if (it) openMenu(b, [
        { label: 'Design Studio', sub: 'Add text, shapes and more', fn: function () { openIn('studio', [it]); } },
        { label: 'Expert mode', sub: 'RAW develop, curves, grading, masks', fn: function () { openIn('expert', [it]); } },
        { label: 'PDF Studio', sub: 'This photo as a PDF page', fn: function () { openIn('pdf', [it]); } },
        { label: 'Edit with the bulk tools', sub: 'Resize, convert, compress, add a look', fn: function () { G.dialogs.bulk([it]); } },
        { label: 'Download', sub: 'Save a copy', fn: function () { download([it]); } }
      ]); break;
    }
  });
  /* Swipe between photos, swipe down to close. */
  $('ga-viewer').addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse' || !e.target.closest('.ga-vstage')) return; vw.x0 = e.clientX; vw.y0 = e.clientY; vw.t0 = Date.now(); vw.pid = e.pointerId; });
  $('ga-viewer').addEventListener('pointerup', function (e) {
    if (vw.pid !== e.pointerId) return; vw.pid = null;
    var dx = e.clientX - vw.x0, dy = e.clientY - vw.y0, dt = Math.max(1, Date.now() - vw.t0);
    if (Math.abs(dx) > Math.abs(dy) && (Math.abs(dx) > 60 || Math.abs(dx) / dt > 0.4)) step(dx < 0 ? 1 : -1);
    else if (dy > 90 && Math.abs(dy) > Math.abs(dx)) closeViewer();
  });

  /* ---------- keyboard ---------- */
  document.addEventListener('keydown', function (e) {
    var tag = (e.target && e.target.tagName) || '';
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(tag) || (e.target && e.target.isContentEditable);
    if (!$('ga-viewer').hidden) {
      if ($('ga-dlg').open || !$('ga-menu').hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); closeViewer(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
      else if (!typing && (e.key === 'i' || e.key === 'I')) $('ga-viewer').querySelector('[data-vact="info"]').click();
      else if (!typing && (e.key === 'f' || e.key === 'F')) $('ga-viewer').querySelector('[data-vact="fav"]').click();
      return;
    }
    if ($('ga-dlg').open) return;
    if (!typing && e.key === '/' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); act('search'); return; }
    if (typing) { if (e.key === 'Escape' && e.target.id === 'ga-q') { if (e.target.value) { e.target.value = ''; st.q = ''; refresh(); } else { e.target.blur(); document.body.classList.remove('ga-searching'); } } return; }
    if (!grid || !grid.selection.size) return;
    /* Esc clears the selection wherever focus is (the Clear button says so), not only inside the grid. */
    if (e.key === 'Escape' && document.body.classList.contains('ga-side-open')) { e.preventDefault(); document.body.classList.remove('ga-side-open'); return; }   /* the phone's folders sheet */
    if (e.key === 'Escape' && !$('ga-menu').contains(document.activeElement) && $('ga-menu').hidden) { e.preventDefault(); act('clear'); return; }
    if (e.key === 'Delete' || (e.key === 'Backspace' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); act('delete'); }
    else if (e.key === 'F2') { e.preventDefault(); act('rename'); }
  });

  /* ---------- wiring ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target;
    var src = t.closest('[data-src]');
    if (src) { var k = src.getAttribute('data-src'); setSource({ kind: k, id: src.getAttribute('data-id') || undefined, name: k === 'tag' ? src.getAttribute('data-id') : undefined, dir: src.getAttribute('data-dir') || '' }); return; }
    var al = t.closest('[data-allow]'); if (al) { allow(al.getAttribute('data-allow')); return; }
    var fm = t.closest('[data-folder-menu]');
    if (fm) {
      var id = fm.getAttribute('data-folder-menu'), f = folderById(id);
      openMenu(fm, [
        { label: 'Read again', sub: 'Look for new and changed photos', fn: function () { syncOne(id, true); } },
        { label: subsOpen(id) ? 'Hide sub folders' : 'Show sub folders', fn: function () { st.openDirs[id] = !subsOpen(id); renderSide(); } },
        f && f.kind === 'stored' ? { label: 'Add more photos', fn: function () { setSource({ kind: 'folder', id: id, dir: '' }); $('ga-pick').click(); } } : null,
        { label: f && f.kind === 'stored' ? 'Remove from this browser' : 'Forget this folder', sub: f && f.kind === 'stored' ? 'Deletes the copies kept here' : 'The photos stay in the folder', danger: f && f.kind === 'stored', fn: function () { G.dialogs.forget(f); } }
      ].filter(Boolean));
      return;
    }
    var am = t.closest('[data-album-menu]');
    if (am) { var a = albumById(am.getAttribute('data-album-menu')); openMenu(am, [{ label: 'Rename album', fn: function () { G.dialogs.renameAlbum(a); } }, { label: 'Delete album', sub: 'The photos stay where they are', danger: true, fn: function () { G.dialogs.deleteAlbum(a); } }]); return; }
    var kb = t.closest('[data-kind],[data-orient]');
    if (kb && kb.closest('#ga-kinds')) {
      if (kb.hasAttribute('data-orient')) { var o = kb.getAttribute('data-orient'); st.orient = st.orient === o ? '' : o; }
      else { st.kind = kb.getAttribute('data-kind'); if (!st.kind) st.orient = ''; }
      refresh(); return;
    }
    var b = t.closest('[data-act]');
    if (b && !b.closest('#ga-dlg')) { act(b.getAttribute('data-act'), b); return; }
    if (t.closest('[data-side-toggle]')) { if (document.body.classList.toggle('ga-side-open')) sideSheet(); return; }
    if (document.body.classList.contains('ga-side-open') && !t.closest('#ga-side')) document.body.classList.remove('ga-side-open');
  });
  var qT = 0;
  $('ga-q').addEventListener('input', function () { clearTimeout(qT); var v = this.value; qT = setTimeout(function () { st.q = v.trim(); refresh(); }, 120); });
  $('ga-q').addEventListener('blur', function () { if (!this.value) document.body.classList.remove('ga-searching'); });
  $('ga-sort').addEventListener('change', function () { st.sort = this.value; st.dir = ''; prefs.sort = st.sort; prefs.dir = ''; savePrefs(); refresh(); });
  $('ga-dir').addEventListener('click', function () { st.dir = sortDir() === 'asc' ? 'desc' : 'asc'; prefs.dir = st.dir; savePrefs(); refresh(); });
  $('ga-pick').addEventListener('change', function () { var fs = this.files; addPicked(fs, 'Added photos'); this.value = ''; });
  $('ga-pickdir').addEventListener('change', function () {
    var fs = [].slice.call(this.files || []);
    var name = fs.length && fs[0].webkitRelativePath ? fs[0].webkitRelativePath.split('/')[0] : 'Added photos';
    addPicked(fs, name, true); this.value = '';
  });
  /* Drop a folder (Chrome and Edge give its handle) or photos anywhere on the page. */
  document.addEventListener('dragover', function (e) { if (e.dataTransfer && [].indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { e.preventDefault(); document.body.classList.add('ga-drop'); } });
  document.addEventListener('dragleave', function (e) { if (!e.relatedTarget) document.body.classList.remove('ga-drop'); });
  document.addEventListener('drop', function (e) {
    if (!e.dataTransfer) return;
    e.preventDefault();
    document.body.classList.remove('ga-drop');
    var items = [].slice.call(e.dataTransfer.items || []);
    var files = [].slice.call(e.dataTransfer.files || []);
    var h = items.length && items[0].getAsFileSystemHandle && G.folders.addHandle ? items[0].getAsFileSystemHandle() : null;
    if (h) {
      h.then(function (hd) {
        if (hd && hd.kind === 'directory') return G.folders.addHandle(hd).then(function (f) { if (f) { st.perms[f.id] = 'granted'; return loadFolders().then(function () { setSource({ kind: 'folder', id: f.id, dir: '' }); }); } });
        addPicked(files, 'Added photos');
      }).catch(function () { addPicked(files, 'Added photos'); });
      return;
    }
    if (files.length) addPicked(files, 'Added photos');
  });

  /* ---------- reading folders ---------- */
  var syncing = {};
  function syncOne(id, loud) {
    if (syncing[id]) return syncing[id];
    var f = folderById(id);
    syncing[id] = G.folders.sync(id).then(function (r) {
      delete syncing[id];
      progress(null);
      if (loud) toast(r.added || r.changed || r.removed ? 'Read “' + (f ? f.name : 'folder') + '” again: ' + [r.added ? r.added + ' new' : '', r.changed ? r.changed + ' changed' : '', r.removed ? r.removed + ' gone' : ''].filter(Boolean).join(', ') + '.' : 'Nothing changed in “' + (f ? f.name : 'folder') + '”.');
      if (r.skipped) toast('Showing the first 20,000 photos. ' + r.skipped.toLocaleString() + ' more were left out.');
      return r;
    }, function (e) {
      delete syncing[id];
      progress(null);
      if (e && e.code === 'denied') { st.perms[id] = 'prompt'; renderSide(); refresh(); }
      else if (loud) toast((e && e.message) || 'Could not read that folder.');
    });
    return syncing[id];
  }
  G.on('sync', function (d) {
    var f = folderById(d.id);
    if (d.phase === 'done' || d.phase === 'error' || d.phase === 'aborted') { progress(null); return; }
    if (!f || !d.total) { progress('Reading ' + (f ? '“' + f.name + '”' : 'folder') + (d.done ? ': ' + d.done.toLocaleString() + ' photos' : ''), 0.05); return; }
    progress('Reading “' + f.name + '”: ' + d.done.toLocaleString() + ' of ' + d.total.toLocaleString(), d.done / d.total);
  });
  var itemsT = 0;
  G.on('items', function (d) {
    if (d && d.moved && d.moved.length && grid) {
      var sel = grid.selection.keys, nk = [];
      d.moved.forEach(function (p) { if (sel.has(p[0])) nk.push(p[1]); });
      if (nk.length) grid.selection.add(nk);
      d.moved.forEach(function (p) { if (st.meta[p[0]]) { st.meta[p[1]] = st.meta[p[0]]; st.meta[p[1]].key = p[1]; delete st.meta[p[0]]; } });
      if (vw.key) d.moved.forEach(function (p) { if (p[0] === vw.key) vw.key = p[1]; });
    }
    clearTimeout(itemsT);
    itemsT = setTimeout(function () {
      loadAlbums().then(function () {
        renderSide(); refresh();
        if (vw.key && !$('ga-viewer').hidden) { if (G.index.get(vw.key)) showInViewer(vw.key); else closeViewer(); }
      });
    }, 60);
  });
  G.on('folders', function () { loadFolders().then(function () { renderSide(); refresh(); }); });
  /* Camera details arrive in the background: re-sort when the order depends on them, at most every 1.5 s. */
  var detT = 0, detLast = 0;
  G.on('details', function (d) {
    if (grid && d && d.keys) grid.refresh(d.keys);
    if (st.sort !== 'taken' && st.sort !== 'dims' && !st.orient && !/camera|lens|iso|year|month|wide|high/.test(st.q)) return;
    clearTimeout(detT);
    detT = setTimeout(function () { detLast = Date.now(); refresh(); }, Math.max(0, 1500 - (Date.now() - detLast)));
  });

  /* ---------- start ---------- */
  function sortOptions() {
    var s = $('ga-sort');
    s.innerHTML = Object.keys(G.query.SORTS).map(function (k) { return '<option value="' + k + '"' + (k === st.sort ? ' selected' : '') + '>' + esc(G.query.SORTS[k].label) + '</option>'; }).join('');
  }
  function addPhoneSource() {
    var t = document.querySelector('.ga-bar-title');
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'ga-src ga-show-phone'; b.setAttribute('data-side-toggle', ''); b.setAttribute('aria-controls', 'ga-side');
    b.innerHTML = ICON.folder + '<span id="ga-src-name">All photos</span>' + ICON.down;
    t.insertBefore(b, t.firstChild);
  }
  function start() {
    sortOptions();
    addPhoneSource();
    if (!caps.fs) { var add = document.querySelector('.ga-add'); add.setAttribute('data-act', 'pick'); add.querySelector('span').textContent = 'Add photos'; add.title = 'Add photos to this browser'; }
    makeGrid();
    Promise.all([G.index.load(), loadMeta(), loadAlbums(), loadFolders()]).then(function () {
      st.ready = true;
      renderSide();
      doRefresh();
      document.body.classList.add('ga-ready');
      /* Read granted folders again in the background; cheap when nothing changed. */
      st.folders.forEach(function (f) { if (f.kind === 'fs' && st.perms[f.id] === 'granted') syncOne(f.id, false); });
      setTimeout(function () { G.thumbs.details(G.index.all()); }, 800);
      G.db.all('jobs').then(function (jobs) { if (jobs.some(function (j) { return j.status !== 'done'; })) G.dialogs.resumeNotice(); }, function () {});
    }).catch(function (e) {
      document.body.classList.add('ga-ready');
      var n = $('ga-notice'); n.hidden = false; n.textContent = (e && e.message) || 'The gallery could not start in this browser.';
    });
  }
  app.syncOne = syncOne;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

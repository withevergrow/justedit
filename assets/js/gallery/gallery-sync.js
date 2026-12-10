/* JustEdit Gallery: folders, the index of every photo, and every change to a file (docs/GALLERY.md has the contracts).
   G.index   every item of every folder, in memory.
   G.folders add a folder, read it again, forget it, ask for access.
   G.files   read, write, rename, move, copy, delete. Every write in the gallery goes through here.
   Two kinds of folder. 'fs': a folder on the device, through the File System Access API, changed in place.
   'stored': where a browser cannot keep folder access (Safari, Firefox) the picked photos are kept as copies in this
   browser, and the same calls change those copies. Nothing is uploaded. */
(function () {
  'use strict';
  var G = window.LEGallery;
  if (!G || !G.core || G.sync) return;
  var U = G.util, db = G.db;

  var MAX_DEPTH = 16, MAX_PHOTOS = 20000, STAT_BATCH = 16, DB_BATCH = 500, STALE_MS = 60000;
  var SKIP = { '$recycle.bin': 1, 'system volume information': 1, '@eadir': 1, '.thumbnails': 1, 'node_modules': 1, '__macosx': 1 };

  /* ---------- errors ---------- */
  var MSG = {
    exists: 'A file with that name is already in this folder.',
    denied: 'This folder needs your permission again. Choose Allow access, then try again.',
    gone: 'This file is no longer in the folder.',
    readonly: 'Files in this folder cannot be changed from the browser.',
    invalid: 'That name cannot be used for a file.',
    aborted: 'Stopped.',
    unsupported: 'This browser cannot open a folder. Choose photos instead.',
    failed: 'Something went wrong with this file.'
  };
  function err(code, msg) { var e = new Error(msg || MSG[code] || MSG.failed); e.code = code; return e; }
  /* A DOMException has a numeric code; ours is one of the words above. */
  function toErr(e) {
    if (e && typeof e.code === 'string' && MSG[e.code]) return e;
    var n = e && e.name;
    var code = n === 'NotAllowedError' || n === 'SecurityError' ? 'denied' : n === 'NotFoundError' ? 'gone' : n === 'AbortError' ? 'aborted'
      : n === 'NoModificationAllowedError' ? 'readonly' : n === 'TypeMismatchError' ? 'exists' : 'failed';
    var out = err(code, n === 'QuotaExceededError' ? 'There is not enough free space to save this.' : '');
    out.cause = e;
    return out;
  }
  function noop() {}
  function aborted(signal) { return !!(signal && signal.aborted); }

  /* Let the page draw and answer input during long loops. A message channel, not a timer: timers slow to one a second
     in a background tab. */
  var lastTick = 0;
  function now() { return window.performance && performance.now ? performance.now() : Date.now(); }
  function tick() {
    return new Promise(function (res) {
      if (typeof MessageChannel !== 'function') { setTimeout(res, 0); return; }
      var c = new MessageChannel();
      c.port1.onmessage = function () { c.port1.close(); res(); };
      c.port2.postMessage(0);
    });
  }
  async function breathe() { if (now() - lastTick > 12) { await tick(); lastTick = now(); } }

  /* ---------- the index ---------- */
  var items = new Map(), byF = {}, folders = [], loading = null, isLoaded = false;
  function fmap(id) { return byF[id] || (byF[id] = new Map()); }
  function folderOf(id) { for (var i = 0; i < folders.length; i++) if (folders[i].id === id) return folders[i]; return null; }
  function keyOf(folderId, dir, name) { return U.itemKey(folderId, dir ? dir + '/' + name : name); }
  function recount(f) {
    var n = 0, b = 0;
    fmap(f.id).forEach(function (it) { n++; b += it.size || 0; });
    f.count = n; f.bytes = b;
  }
  function idxSet(it) {
    var m = fmap(it.folder), old = m.get(it.key), f = folderOf(it.folder);
    if (f) { if (old) f.bytes -= old.size || 0; else f.count = (f.count || 0) + 1; f.bytes = (f.bytes || 0) + (it.size || 0); }
    m.set(it.key, it); items.set(it.key, it);
  }
  function idxDel(key) {
    var it = items.get(key);
    if (!it) return;
    items.delete(key); dirty.delete(key);
    if (byF[it.folder]) byF[it.folder].delete(key);
    var f = folderOf(it.folder);
    if (f) { f.count = Math.max(0, (f.count || 0) - 1); f.bytes = Math.max(0, (f.bytes || 0) - (it.size || 0)); }
  }
  function makeItem(folderId, dir, name, size, mtime, base) {
    var it = base ? Object.assign({}, base) : { w: 0, h: 0, taken: 0, exif: null, bad: '' };
    it.path = dir ? dir + '/' + name : name;
    it.key = U.itemKey(folderId, it.path);
    it.folder = folderId; it.dir = dir; it.name = name; it.ext = U.ext(name); it.type = U.typeOf(name);
    it.size = size; it.mtime = mtime;
    return it;
  }
  function load() {
    if (loading) return loading;
    loading = Promise.all([db.all('folders'), db.all('items')]).then(function (r) {
      folders = r[0].sort(function (a, b) { return (a.added || 0) - (b.added || 0); });
      items = new Map(); byF = {};
      folders.forEach(function (f) { if (!f.dirs || !f.dirs.length) f.dirs = ['']; fmap(f.id); });
      r[1].forEach(function (it) { if (byF[it.folder]) { byF[it.folder].set(it.key, it); items.set(it.key, it); } });
      folders.forEach(recount);
      isLoaded = true;
    });
    loading.catch(function () { loading = null; });
    return loading;
  }
  var ready = load;

  /* Details found later (picture size, date taken) arrive one photo at a time: kept in memory at once, written in one go. */
  var dirty = new Set(), patchTimer = 0;
  function patch(key, fields) {
    var it = items.get(key);
    if (!it || !fields) return;
    for (var k in fields) if (k !== 'key' && k !== 'folder' && k !== 'path') it[k] = fields[k];
    dirty.add(key);
    if (!patchTimer) patchTimer = setTimeout(flushPatches, 400);
  }
  function flushPatches() {
    clearTimeout(patchTimer); patchTimer = 0;
    if (!dirty.size) return Promise.resolve();
    var ops = [];
    dirty.forEach(function (k) { var it = items.get(k); if (it) ops.push({ store: 'items', put: it }); });
    dirty.clear();
    return batchAll(ops).catch(noop);
  }
  function dirsOf(id) {
    var f = folderOf(id);
    return f && f.dirs && f.dirs.length ? f.dirs.slice() : [''];
  }
  function addDir(f, dir) {
    if (!f.dirs) f.dirs = [''];
    var ch = false;
    while (dir) {
      if (f.dirs.indexOf(dir) < 0) { f.dirs.push(dir); ch = true; }
      var i = dir.lastIndexOf('/');
      dir = i < 0 ? '' : dir.slice(0, i);
    }
    if (ch) f.dirs.sort();
    return ch;
  }

  /* ---------- database helpers ---------- */
  async function batchAll(ops) { for (var i = 0; i < ops.length; i += DB_BATCH) await db.batch(ops.slice(i, i + DB_BATCH)); }
  /* Many reads in one transaction; a null key gives undefined. */
  function getMany(store, keys) {
    if (!keys.some(function (k) { return k != null; })) return Promise.resolve(new Array(keys.length));
    return db.open().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(store), s = t.objectStore(store), out = new Array(keys.length);
        keys.forEach(function (k, i) { if (k == null) return; var r = s.get(k); r.onsuccess = function () { out[i] = r.result; }; });
        t.oncomplete = function () { res(out); };
        t.onabort = t.onerror = function () { rej(t.error || new Error('Gallery data could not be read.')); };
      });
    });
  }
  /* Albums name photos by key. Read and written in one transaction so an album changed by the page at the same moment
     is not written over. fn(keys) gives the new list, or null when nothing in it changed. */
  function albumsRewrite(fn, coverOf) {
    return db.open().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction('albums', 'readwrite'), s = t.objectStore('albums'), r = s.getAll();
        r.onsuccess = function () {
          r.result.forEach(function (a) {
            var keys = fn(a.keys || []);
            if (!keys) return;
            a.keys = keys;
            if (typeof a.cover === 'string' && a.cover) a.cover = coverOf(a.cover);
            s.put(a);
          });
        };
        t.oncomplete = function () { res(); };
        t.onabort = t.onerror = function () { rej(t.error || new Error('Gallery data was not saved.')); };
      });
    });
  }
  /* A folder handle is kept so the folder is still there next visit. Where the browser cannot keep one, the folder
     stays for this visit and its record is kept without it. */
  var noClone = {};
  function saveFolder(f) {
    var rec = f;
    if (noClone[f.id]) { rec = Object.assign({}, f); delete rec.handle; }
    return db.put('folders', rec).catch(function (e) {
      if (noClone[f.id] || !f.handle) throw e;
      noClone[f.id] = 1;
      return saveFolder(f);
    });
  }

  /* ---------- events ---------- */
  /* Single writes (a bulk edit saves one photo after another) are gathered into one event; folder totals likewise. */
  var queued = {}, folderDirty = {}, laterTimer = 0;
  function later() { if (!laterTimer) laterTimer = setTimeout(flushLater, 80); }
  function flushLater() {
    clearTimeout(laterTimer); laterTimer = 0;
    var q = queued; queued = {};
    Object.keys(q).forEach(function (id) { G.emit('items', { folder: id, added: q[id].added, changed: q[id].changed, removed: [], moved: [] }); });
    var ids = Object.keys(folderDirty); folderDirty = {};
    if (!ids.length) return;
    ids.forEach(function (id) { var f = folderOf(id); if (f) saveFolder(f).catch(noop); });
    G.emit('folders');
  }
  function queueItem(folderId, kind, key) {
    var q = queued[folderId] || (queued[folderId] = { added: [], changed: [] });
    if (q.added.indexOf(key) < 0 && q.changed.indexOf(key) < 0) q[kind].push(key);
    later();
  }
  function markFolder(f) { if (f) { folderDirty[f.id] = 1; later(); } }
  function emitItems(folderId, d) {
    var ev = { folder: folderId, added: d.added || [], changed: d.changed || [], removed: d.removed || [], moved: d.moved || [] };
    if (!ev.added.length && !ev.changed.length && !ev.removed.length && !ev.moved.length) return;
    if (Object.keys(queued).length) { var q = queued; queued = {}; Object.keys(q).forEach(function (id) { G.emit('items', { folder: id, added: q[id].added, changed: q[id].changed, removed: [], moved: [] }); }); }
    G.emit('items', ev);
  }

  /* ---------- one change at a time per folder ---------- */
  /* A read of a folder and a rename in it must not overlap: the read would bring the old name back. */
  var chains = {};
  function withLock(ids, fn) {
    var tails = ids.map(function (id) { return chains[id] || Promise.resolve(); });
    var run = Promise.all(tails).then(fn);
    var tail = run.then(noop, noop);
    ids.forEach(function (id) { chains[id] = tail; });
    return run;
  }
  function op(ids, fn) {
    return ready().then(function () { return withLock(typeof ids === 'function' ? ids() : ids, fn); }).catch(function (e) { throw toErr(e); });
  }
  function foldersOfKeys(keys, extra) {
    var ids = extra ? [extra] : [];
    (keys || []).forEach(function (k) { var it = items.get(k); if (it && ids.indexOf(it.folder) < 0) ids.push(it.folder); });
    return ids;
  }

  /* ---------- names ---------- */
  function splitName(n) { var i = n.lastIndexOf('.'); return i > 0 ? { stem: n.slice(0, i), ext: n.slice(i) } : { stem: n, ext: '' }; }
  /* A name the walk would hide (leading dot) is refused, or the photo would vanish from the gallery after the change. */
  function okName(n) { return U.validName(n) && String(n).charAt(0) !== '.'; }
  function hidden(n) { return !n || n.charAt(0) === '.' || !!SKIP[n.toLowerCase()]; }
  /* "name (2).jpg", "name (3).jpg" ...; taken(name) may answer later. */
  async function freeName(name, taken) {
    if (!(await taken(name))) return name;
    var p = splitName(name), m = / \((\d+)\)$/.exec(p.stem);
    var base = m ? p.stem.slice(0, m.index) : p.stem, n = m ? +m[1] + 1 : 2;
    for (var i = 0; i < 5000; i++, n++) {
      var c = base + ' (' + n + ')' + p.ext;
      if (!(await taken(c))) return c;
    }
    throw err('exists');
  }
  function cleanDir(dir) {
    dir = String(dir || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    if (!dir) return '';
    var parts = dir.split('/');
    for (var i = 0; i < parts.length; i++) if (!okName(parts[i])) throw err('invalid', 'That folder name cannot be used.');
    return parts.join('/');
  }
  /* The name a file holds for a moment during a swap. Not hidden: if the tab dies half way the photo is still in
     plain sight, under a name that says what happened. */
  function tmpName(name) { var p = splitName(name); return p.stem + '.renaming-' + Math.random().toString(36).slice(2, 8) + p.ext; }

  /* ---------- the File System Access API ---------- */
  var dirCache = {};
  async function dirHandle(f, dir, create) {
    if (!f.handle) throw err('denied');
    if (!dir) return f.handle;
    var cache = dirCache[f.id] || (dirCache[f.id] = {});
    if (cache[dir]) return cache[dir];
    var parts = dir.split('/'), h = f.handle, p = '';
    for (var i = 0; i < parts.length; i++) {
      p = p ? p + '/' + parts[i] : parts[i];
      if (!cache[p]) cache[p] = await h.getDirectoryHandle(parts[i], create ? { create: true } : undefined);
      h = cache[p];
    }
    return h;
  }
  async function permissionOf(f) {
    if (!f) return 'denied';
    if (f.kind !== 'fs') return 'granted';
    if (!f.handle) return 'denied';
    if (typeof f.handle.queryPermission !== 'function') return 'granted';
    try { return await f.handle.queryPermission({ mode: 'readwrite' }); } catch (e) { return 'denied'; }
  }
  /* Never asks: asking needs a click, and G.folders.allow is the one place that does it. */
  async function need(f) {
    if (!f) throw err('gone', 'This folder is no longer in the gallery.');
    if ((await permissionOf(f)) !== 'granted') throw err('denied');
  }
  /* What holds this name in the directory: 'file', 'dir' or ''. */
  async function probe(d, name) {
    try { await d.getFileHandle(name); return 'file'; } catch (e) {
      if (e && e.name === 'TypeMismatchError') return 'dir';
      if (e && e.name === 'NotFoundError') return '';
      throw e;
    }
  }
  /* Is there an entry with exactly this spelling? (A lookup cannot tell a.JPG from a.jpg where case is ignored.) */
  async function listedExact(d, name) {
    var it = d.values();
    for (;;) { var r = await it.next(); if (r.done) return false; if (r.value && r.value.name === name) return true; }
  }
  /* Writes the bytes under a name and checks they all arrived. fresh: the name was free, so a failed write may be
     cleaned away; when replacing, the browser keeps the old file until close() succeeds, so nothing is removed. */
  async function copyInto(d, name, blob, fresh) {
    var fh = await d.getFileHandle(name, { create: true }), w = null;
    try {
      w = await fh.createWritable();
      await w.write(blob);
      await w.close();
    } catch (e) {
      if (w) { try { await w.abort(); } catch (e2) {} }
      if (fresh) { try { await d.removeEntry(name); } catch (e3) {} }
      throw e;
    }
    var out = await fh.getFile();
    if (out.size !== blob.size) {
      if (fresh) { try { await d.removeEntry(name); } catch (e4) {} }
      throw err('failed', 'The file was not saved completely. Nothing else was changed.');
    }
    return out;
  }
  /* Moves one file to a free name. The caller has checked the name is free. The browser's own move where it has one;
     otherwise copy, check the copy, and only then remove the original. */
  async function moveEntry(sD, sName, dD, dName, sameDir) {
    var src = await sD.getFileHandle(sName);
    if (typeof src.move === 'function') {
      try {
        if (sameDir) await src.move(dName); else await src.move(dD, dName);
        return await (await dD.getFileHandle(dName)).getFile();
      } catch (e) {
        var n = e && e.name;
        if (n === 'NotAllowedError' || n === 'SecurityError') throw e;
        var sThere = await probe(sD, sName), dThere = await probe(dD, dName);
        if (!sThere && dThere) return await (await dD.getFileHandle(dName)).getFile();
        if (!sThere) throw err('gone');
        if (dThere) throw err('exists');
        src = await sD.getFileHandle(sName);   /* some devices have no move: copy instead */
      }
    }
    var file = await src.getFile();
    var out = await copyInto(dD, dName, file, true);
    try { await sD.removeEntry(sName); } catch (e5) {
      try { await dD.removeEntry(dName); } catch (e6) {}
      throw e5;
    }
    return out;
  }
  /* Rename inside one directory. Never onto another file. a.JPG to a.jpg goes through a temporary name, because
     where case is ignored the new name "exists" already: it is the file itself. */
  async function fsRename(d, oldName, newName) {
    if (oldName.toLowerCase() === newName.toLowerCase()) {
      if (await listedExact(d, newName)) throw err('exists');
      var tmp = tmpName(oldName);
      await moveEntry(d, oldName, d, tmp, true);
      try { return await moveEntry(d, tmp, d, newName, true); } catch (e) {
        try { await moveEntry(d, tmp, d, oldName, true); } catch (e2) {}
        throw e;
      }
    }
    if (await probe(d, newName)) throw err('exists');
    return moveEntry(d, oldName, d, newName, true);
  }

  /* ---------- records that follow a file ---------- */
  /* pairs: [{ from: Item, to: Item, copy: bool, blob: '' | 'carry' | 'copy' | 'drop' }]. The thumbnail, tags and
     favourite go to the new key (a copy gets its own); albums point at the new key after a move. Everything old is read
     first, then removed, then written, so a swap (a to b, b to a) in one call loses nothing. */
  async function applyMoves(pairs) {
    if (!pairs.length) return;
    var oldKeys = pairs.map(function (p) { return p.from.key; });
    var r = await Promise.all([getMany('thumbs', oldKeys), getMany('meta', oldKeys),
      getMany('blobs', pairs.map(function (p) { return p.blob === 'carry' || p.blob === 'copy' ? p.from.key : null; }))]);
    var dels = [], puts = [], map = new Map(), wasDirty = [];
    pairs.forEach(function (p, i) {
      var ok = p.from.key, nk = p.to.key, th = r[0][i], me = r[1][i], bl = r[2][i];
      /* Details read from the file while the change was under way belong to the new record too. */
      var live = items.get(ok) || p.from;
      p.to.w = live.w; p.to.h = live.h; p.to.taken = live.taken; p.to.exif = live.exif; p.to.bad = live.bad;
      wasDirty[i] = dirty.has(ok);
      if (!p.copy) { dels.push({ store: 'items', del: ok }, { store: 'thumbs', del: ok }, { store: 'meta', del: ok }); map.set(ok, nk); }
      if (p.blob === 'carry' || p.blob === 'drop') dels.push({ store: 'blobs', del: ok });
      puts.push({ store: 'items', put: p.to });
      if (th && th.blob) puts.push({ store: 'thumbs', put: Object.assign({}, th, { key: nk, sig: p.to.size + ':' + p.to.mtime }) });
      else dels.push({ store: 'thumbs', del: nk });
      if (me) puts.push({ store: 'meta', put: Object.assign({}, me, { key: nk }) }); else dels.push({ store: 'meta', del: nk });
      if (bl && bl.blob) puts.push({ store: 'blobs', put: { key: nk, blob: bl.blob } });
    });
    /* Memory first: a details write that lands meanwhile must not bring an old key back. */
    pairs.forEach(function (p) { if (!p.copy) idxDel(p.from.key); });
    pairs.forEach(function (p, i) { idxSet(p.to); if (wasDirty[i]) dirty.add(p.to.key); });
    if (dirty.size && !patchTimer) patchTimer = setTimeout(flushPatches, 400);
    await batchAll(dels.concat(puts));
    if (map.size) {
      await albumsRewrite(function (keys) {
        var ch = false, out = keys.map(function (k) { if (map.has(k)) { ch = true; return map.get(k); } return k; });
        return ch ? out : null;
      }, function (c) { return map.has(c) ? map.get(c) : c; });
    }
  }
  async function applyRemovals(keys) {
    if (!keys.length) return;
    var gone = new Set(keys), ops = [];
    keys.forEach(function (k) {
      idxDel(k);
      ops.push({ store: 'items', del: k }, { store: 'thumbs', del: k }, { store: 'meta', del: k }, { store: 'blobs', del: k });
    });
    await batchAll(ops);
    await albumsRewrite(function (ks) {
      var out = ks.filter(function (k) { return !gone.has(k); });
      return out.length === ks.length ? null : out;
    }, function (c) { return gone.has(c) ? '' : c; });
  }

  /* ---------- reading a folder ---------- */
  async function walk(f, signal, onFound) {
    var found = [], dirs = [''], skipped = 0, cache = {};
    var queue = [{ h: f.handle, path: '', depth: 1 }];
    while (queue.length) {
      var d = queue.shift(), it = d.h.values(), subs = [];
      for (;;) {
        var r = await it.next();
        if (r.done) break;
        var e = r.value, n = e && e.name;
        if (hidden(n)) continue;
        if (e.kind === 'directory') { if (d.depth < MAX_DEPTH) subs.push(e); continue; }
        if (!U.isPhoto(n)) continue;
        if (found.length >= MAX_PHOTOS) { skipped++; continue; }
        found.push({ dir: d.path, name: n, h: e, size: 0, mtime: 0, err: null });
      }
      subs.sort(function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; });
      for (var i = 0; i < subs.length; i++) {
        var p = d.path ? d.path + '/' + subs[i].name : subs[i].name;
        dirs.push(p); cache[p] = subs[i];
        queue.push({ h: subs[i], path: p, depth: d.depth + 1 });
      }
      if (aborted(signal)) throw err('aborted');
      onFound(found.length);
      await breathe();
    }
    dirs.sort();
    return { found: found, dirs: dirs, skipped: skipped, cache: cache };
  }
  async function doSync(id, signal) {
    var f = folderOf(id);
    if (!f) throw err('gone', 'This folder is no longer in the gallery.');
    if (f.kind !== 'fs') { recount(f); return { added: 0, changed: 0, removed: 0, total: f.count, skipped: f.skipped || 0 }; }
    var lastEmit = 0, lastPhase = '';
    function progress(phase, done, total, force) {
      var t = now();
      if (!force && phase === lastPhase && t - lastEmit < 120) return;
      lastEmit = t; lastPhase = phase;
      G.emit('sync', { id: id, done: done, total: total, phase: phase });
    }
    try {
      await need(f);
      progress('walk', 0, 0, true);
      var w = await walk(f, signal, function (n) { progress('walk', n, 0); });
      var found = w.found, total = found.length, denied = null;
      /* Size and date of each file: its details, not its bytes. A few at once, in step with the disk. */
      var stat = function (en) {
        return en.h.getFile().then(function (file) { en.size = file.size; en.mtime = file.lastModified; }, function (e) {
          en.err = e || new Error('unreadable');
          if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) denied = e;
        });
      };
      for (var i = 0; i < total; i += STAT_BATCH) {
        if (aborted(signal)) throw err('aborted');
        await Promise.all(found.slice(i, i + STAT_BATCH).map(stat));
        if (denied) throw denied;
        progress('read', Math.min(total, i + STAT_BATCH), total);
        await breathe();
      }
      if (aborted(signal)) throw err('aborted');
      progress('save', total, total, true);

      var m = fmap(id), seen = new Set(), ops = [], fresh = [], added = [], changed = [], removed = [], skipped = w.skipped;
      for (var j = 0; j < total; j++) {
        var en = found[j], key = keyOf(id, en.dir, en.name), old = m.get(key);
        if (en.err) {
          /* Gone since the walk: let it drop out. Unreadable for another reason: keep what is known, add nothing. */
          if (en.err.name === 'NotFoundError') continue;
          if (old) seen.add(key); else skipped++;
          continue;
        }
        seen.add(key);
        if (!old) { var item = makeItem(id, en.dir, en.name, en.size, en.mtime); fresh.push(item); added.push(key); ops.push({ store: 'items', put: item }); }
        else if (old.size !== en.size || old.mtime !== en.mtime) {
          /* Saved over since last time: its thumbnail and details are read again. */
          old.size = en.size; old.mtime = en.mtime; old.type = U.typeOf(en.name);
          old.w = 0; old.h = 0; old.taken = 0; old.exif = null; old.bad = '';
          changed.push(key);
          ops.push({ store: 'items', put: old }, { store: 'thumbs', del: key });
        }
      }
      m.forEach(function (it, key) { if (!seen.has(key)) removed.push(key); });
      var gone = removed.length ? new Set(removed) : null;
      removed.forEach(function (key) { idxDel(key); ops.push({ store: 'items', del: key }, { store: 'thumbs', del: key }, { store: 'meta', del: key }); });
      fresh.forEach(idxSet);
      var before = f.count + ':' + f.bytes + ':' + (f.skipped || 0) + ':' + (f.dirs || []).join('|') + ':' + (f.synced ? 1 : 0);
      recount(f);
      f.skipped = skipped; f.dirs = w.dirs; f.synced = Date.now();
      dirCache[id] = w.cache;
      await batchAll(ops);
      if (gone) await albumsRewrite(function (ks) {
        var out = ks.filter(function (k) { return !gone.has(k); });
        return out.length === ks.length ? null : out;
      }, function (c) { return gone.has(c) ? '' : c; });
      await saveFolder(f);
      emitItems(id, { added: added, changed: changed, removed: removed });
      if (before !== f.count + ':' + f.bytes + ':' + f.skipped + ':' + f.dirs.join('|') + ':1') G.emit('folders');
      var result = { added: added.length, changed: changed.length, removed: removed.length, total: f.count, skipped: skipped };
      G.emit('sync', { id: id, done: total, total: total, phase: 'done', result: result });
      return result;
    } catch (e) {
      var er = toErr(e);
      if (er.code === 'gone') delete dirCache[id];
      G.emit('sync', { id: id, done: 0, total: 0, phase: er.code === 'aborted' ? 'aborted' : 'error', error: er });
      throw er;
    }
  }
  var syncing = {};
  function sync(id, opts) {
    if (syncing[id]) return syncing[id];
    var signal = opts && opts.signal;
    var p = op([id], function () { return doSync(id, signal); });
    syncing[id] = p;
    var clear = function () { if (syncing[id] === p) delete syncing[id]; };
    p.then(clear, clear);
    return p;
  }
  async function syncAll(opts) {
    await ready();
    var out = [], minAge = (opts && opts.olderThan) || 0, list = folders.slice();
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      if (f.kind !== 'fs') continue;
      if (minAge && Date.now() - (f.synced || 0) < minAge) continue;
      if ((await permissionOf(f)) !== 'granted') continue;
      try { out.push({ id: f.id, result: await sync(f.id) }); } catch (e) { out.push({ id: f.id, error: toErr(e) }); }
    }
    return out;
  }

  /* ---------- folders ---------- */
  function list() { return ready().then(function () { return folders.slice(); }); }
  async function sameAs(h) {
    for (var i = 0; i < folders.length; i++) {
      var f = folders[i];
      if (f.kind !== 'fs') continue;
      if (!f.handle) { if (f.name === h.name) return f; continue; }
      try { if (typeof f.handle.isSameEntry === 'function' && await f.handle.isSameEntry(h)) return f; } catch (e) {}
    }
    return null;
  }
  function add() {
    if (typeof window.showDirectoryPicker !== 'function') return Promise.reject(err('unsupported'));
    /* The chooser must open in the click itself, before anything is awaited. */
    var pick;
    try { pick = Promise.resolve(window.showDirectoryPicker({ id: 'le-gallery', mode: 'readwrite' })); } catch (e) { pick = Promise.reject(e); }
    return pick.then(adopt, function (e) {
      if (e && e.name === 'AbortError') return null;
      throw toErr(e);
    });
  }
  /* A folder handle the page has (the chooser's, or a folder dropped on the page) becomes a gallery folder. The same
     folder a second time is the folder already here, read again. */
  async function adopt(h) {
    await ready();
    var f = await sameAs(h);
    if (f) { f.handle = h; delete noClone[f.id]; delete dirCache[f.id]; }
    else {
      f = { id: U.uid('f'), name: h.name || 'Folder', kind: 'fs', handle: h, added: Date.now(), synced: 0, count: 0, bytes: 0, skipped: 0, dirs: [''] };
      folders.push(f); fmap(f.id);
    }
    await saveFolder(f);
    G.emit('folders');
    /* The folder is added even if this first read stops; the sync event says why. */
    try { await sync(f.id); } catch (e) {}
    return f;
  }
  /* A dropped folder. The drop is the person's gesture, so the browser may be asked for access here. null when
     access is not given. */
  async function addHandle(h) {
    if (!h || h.kind !== 'directory') throw err('invalid', 'That is not a folder.');
    try {
      var state = typeof h.queryPermission === 'function' ? await h.queryPermission({ mode: 'readwrite' }) : 'granted';
      if (state !== 'granted' && typeof h.requestPermission === 'function') state = await h.requestPermission({ mode: 'readwrite' });
      if (state !== 'granted') return null;
    } catch (e) {
      if (e && e.name === 'AbortError') return null;
      throw toErr(e);
    }
    return adopt(h);
  }
  /* Picked photos kept as copies in this browser. Hidden and system folders are left out, like in a folder read. */
  async function storeFiles(f, files) {
    var m = fmap(f.id), added = [], ops = [], total = files.length, skipped = 0;
    var taken = function (dir) { return function (n) { return m.has(keyOf(f.id, dir, n)); }; };
    async function flush() {
      var b = ops; ops = [];
      try { await batchAll(b); } catch (e) {
        b.forEach(function (o) { if (o.store === 'items') { idxDel(o.put.key); var i = added.indexOf(o.put.key); if (i >= 0) added.splice(i, 1); } });
        throw err('failed', 'There is not enough free space in this browser to keep these photos.');
      }
    }
    try {
      for (var i = 0; i < total; i++) {
        var file = files[i], rel = String(file.webkitRelativePath || '');
        var parts = rel ? rel.split('/') : [file.name];
        if (rel && parts.length > 1) parts.shift();   /* the picked folder's own name */
        if (parts.some(hidden) || parts.length > MAX_DEPTH) continue;
        var name = parts.pop(), dir = parts.join('/');
        if (!U.isPhoto(name)) continue;
        if (m.size >= MAX_PHOTOS) { skipped++; continue; }
        var old = m.get(keyOf(f.id, dir, name));
        if (old) {
          if (old.size === file.size && old.mtime === file.lastModified) continue;   /* the same photo picked again */
          name = await freeName(name, taken(dir));
        }
        var item = makeItem(f.id, dir, name, file.size, file.lastModified || Date.now());
        idxSet(item); addDir(f, dir); added.push(item.key);
        ops.push({ store: 'items', put: item }, { store: 'blobs', put: { key: item.key, blob: file } });
        if (ops.length >= 50) { await flush(); G.emit('sync', { id: f.id, done: i + 1, total: total, phase: 'save' }); await breathe(); }
      }
      await flush();
    } finally {
      f.skipped = (f.skipped || 0) + skipped; f.synced = Date.now();
      await saveFolder(f).catch(noop);
      emitItems(f.id, { added: added });
      G.emit('folders');
      G.emit('sync', { id: f.id, done: total, total: total, phase: 'done', result: { added: added.length, changed: 0, removed: 0, total: f.count, skipped: skipped } });
    }
    return f;
  }
  async function addFiles(files, name) {
    await ready();
    files = Array.prototype.slice.call(files || []);
    var root = '';
    for (var i = 0; i < files.length && !root; i++) { var rel = String(files[i].webkitRelativePath || ''); if (rel.indexOf('/') > 0) root = rel.split('/')[0]; }
    var f = { id: U.uid('f'), name: String(name || root || 'Photos'), kind: 'stored', added: Date.now(), synced: Date.now(), count: 0, bytes: 0, skipped: 0, dirs: [''] };
    folders.push(f); fmap(f.id);
    await saveFolder(f);
    G.emit('folders');
    return withLock([f.id], function () { return storeFiles(f, files); }).catch(function (e) { throw toErr(e); });
  }
  function addToStored(id, files) {
    files = Array.prototype.slice.call(files || []);
    return op([id], function () {
      var f = folderOf(id);
      if (!f) throw err('gone', 'This folder is no longer in the gallery.');
      if (f.kind !== 'stored') throw err('readonly', 'Photos are added to this folder on the device itself.');
      return storeFiles(f, files);
    });
  }
  function permission(id) { return ready().then(function () { return permissionOf(folderOf(id)); }); }
  function allow(id) {
    var go = function () {
      var f = folderOf(id);
      if (!f) return Promise.reject(err('gone', 'This folder is no longer in the gallery.'));
      if (f.kind !== 'fs') return Promise.resolve('granted');
      if (!f.handle) return Promise.resolve('denied');
      if (typeof f.handle.requestPermission !== 'function') return Promise.resolve('granted');
      var ask;
      try { ask = Promise.resolve(f.handle.requestPermission({ mode: 'readwrite' })); } catch (e) { ask = Promise.reject(e); }
      return ask.then(async function (state) {
        G.emit('folders');
        if (state === 'granted') { try { await sync(id); } catch (e) {} }
        return state;
      }, function (e) { throw toErr(e); });
    };
    /* Asking must happen in the click: do not wait for anything first when the index is already in memory. */
    return isLoaded ? go() : ready().then(go);
  }
  function forget(id) {
    return op([id], async function () {
      var f = folderOf(id);
      if (!f) return;
      var keys = Array.from(fmap(id).keys()), gone = new Set(keys);
      folders.splice(folders.indexOf(f), 1);
      keys.forEach(function (k) { items.delete(k); dirty.delete(k); });
      delete byF[id]; delete dirCache[id]; delete noClone[id]; delete folderDirty[id]; delete queued[id];
      var ops = [{ store: 'folders', del: id }];
      keys.forEach(function (k) { ops.push({ store: 'items', del: k }, { store: 'thumbs', del: k }, { store: 'meta', del: k }, { store: 'blobs', del: k }); });
      await batchAll(ops);
      if (keys.length) await albumsRewrite(function (ks) {
        var out = ks.filter(function (k) { return !gone.has(k); });
        return out.length === ks.length ? null : out;
      }, function (c) { return gone.has(c) ? '' : c; });
      emitItems(id, { removed: keys });
      G.emit('folders');
    });
  }

  /* ---------- files ---------- */
  function asFile(blob, item) {
    if (typeof File === 'function' && blob instanceof File && blob.name === item.name) return blob;
    return new File([blob], item.name, { type: blob.type || item.type || '', lastModified: item.mtime || Date.now() });
  }
  /* Not queued behind changes and no permission question: thumbnails call this thousands of times. */
  async function getFile(item) {
    await ready();
    if (typeof item === 'string') item = items.get(item);
    var f = item && folderOf(item.folder);
    if (!item || !f) throw err('gone');
    try {
      if (f.kind !== 'fs') {
        var rec = await db.get('blobs', item.key);
        if (!rec || !rec.blob) throw err('gone');
        return asFile(rec.blob, item);
      }
      var d = await dirHandle(f, item.dir, false);
      return await (await d.getFileHandle(item.name)).getFile();
    } catch (e) {
      var er = toErr(e);
      if (er.code === 'gone') delete dirCache[f.id];
      throw er;
    }
  }

  function write(folderId, dir, name, blob, opts) {
    return op([folderId], async function () {
      var conflict = (opts && opts.conflict) || 'keep-both';
      var f = folderOf(folderId);
      await need(f);
      dir = cleanDir(dir); name = String(name == null ? '' : name);
      if (!okName(name)) throw err('invalid');
      if (!(blob instanceof Blob)) throw err('invalid', 'There is nothing to save.');
      var fs = f.kind === 'fs', final = name, size, mtime, d = null;
      if (!fs && !U.isPhoto(name)) throw err('invalid', 'Only photos can be kept in this folder.');
      if (fs) d = await dirHandle(f, dir, true);
      var holds = fs ? function (n) { return probe(d, n); } : function (n) { return items.has(keyOf(folderId, dir, n)) ? 'file' : ''; };
      var there = await holds(name), replace = false;
      if (there) {
        if (conflict === 'fail') throw err('exists');
        if (conflict === 'replace') { if (there !== 'file') throw err('exists'); replace = true; }
        else final = await freeName(name, holds);
      }
      var key = keyOf(folderId, dir, final), ops = [];
      if (fs) { var out = await copyInto(d, final, blob, !replace); size = out.size; mtime = out.lastModified; }
      else { size = blob.size; mtime = Date.now(); ops.push({ store: 'blobs', put: { key: key, blob: blob } }); }
      if (addDir(f, dir)) markFolder(f);
      var old = items.get(key), item;
      if (old) {
        f.bytes = Math.max(0, (f.bytes || 0) - (old.size || 0)) + size;
        old.size = size; old.mtime = mtime; old.type = U.typeOf(final);
        old.w = 0; old.h = 0; old.taken = 0; old.exif = null; old.bad = '';
        item = old;
        ops.push({ store: 'items', put: item }, { store: 'thumbs', del: key });
      } else {
        item = makeItem(folderId, dir, final, size, mtime);
        if (!U.isPhoto(final)) return item;   /* written, but the gallery lists photos only */
        idxSet(item);
        ops.push({ store: 'items', put: item });
      }
      try { await db.batch(ops); } catch (e) { if (!old) idxDel(key); throw e; }
      queueItem(folderId, old ? 'changed' : 'added', key);
      markFolder(f);
      return item;
    });
  }

  /* One directory's renames. Targets held by another photo of the same call are freed first (temporary names), so
     swaps and chains work; a target held by anything else fails with 'exists' and that photo is left alone. */
  async function renameGroup(f, dir, movers, signal, finish) {
    var fs = f.kind === 'fs', d = null, i;
    try { await need(f); if (fs) d = await dirHandle(f, dir, false); } catch (e) {
      movers.forEach(function (m) { finish(m.i, e); });
      return;
    }
    if (aborted(signal)) { movers.forEach(function (m) { finish(m.i, err('aborted')); }); return; }
    movers.forEach(function (m) { m.self = m.low === m.curLow; m.exists = false; m.fail = null; m.tmp = ''; });
    if (fs) {
      var check = function (m) {
        if (m.self) return null;
        return probe(d, m.name).then(function (x) { m.exists = !!x; }, function (e) { m.fail = e; });
      };
      for (i = 0; i < movers.length; i += STAT_BATCH) { await Promise.all(movers.slice(i, i + STAT_BATCH).map(check)); await breathe(); }
    } else {
      var names = {};
      fmap(f.id).forEach(function (it) { if (it.dir === dir) names[it.name.toLowerCase()] = 1; });
      movers.forEach(function (m) {
        if (m.self) { if (items.has(keyOf(f.id, dir, m.name))) m.fail = err('exists'); }
        else m.exists = !!names[m.low];
      });
    }
    var live = movers.filter(function (m) { if (m.fail) finish(m.i, m.fail); return !m.fail; });
    /* A taken target is fine only while its holder is itself moving away. One failure can strand another: repeat. */
    for (var again = true; again;) {
      again = false;
      var holders = {};
      live.forEach(function (m) { holders[m.curLow] = m; });
      live = live.filter(function (m) {
        if (m.self || !m.exists || holders[m.low]) return true;
        finish(m.i, err('exists')); again = true;
        return false;
      });
    }
    if (!live.length) return;
    var pairs = [];
    async function flush() {
      if (!pairs.length) return;
      var b = pairs; pairs = [];
      try {
        await applyMoves(b);
        emitItems(f.id, { moved: b.map(function (p) { return [p.from.key, p.to.key]; }) });
        b.forEach(function (p) { finish(p.i, p.error || null, p.to); });
      } catch (e) { b.forEach(function (p) { finish(p.i, e); }); }
      markFolder(f);
    }
    function pair(m, name, size, mtime, error) {
      pairs.push({ from: m.it, to: makeItem(f.id, dir, name, size, mtime, m.it), copy: false, blob: fs ? '' : 'carry', i: m.i, error: error || null });
    }
    if (!fs) {
      /* Copies kept in this browser: a rename is a change of key, and one transaction does the whole group. */
      var moving = {};
      live.forEach(function (m) { moving[m.it.key] = 1; });
      live.forEach(function (m) {
        var k = keyOf(f.id, dir, m.name);
        if (items.has(k) && !moving[k]) finish(m.i, err('exists')); else pair(m, m.name, m.it.size, m.it.mtime);
      });
      await flush();
      return;
    }
    var want = {};
    live.forEach(function (m) { want[m.low] = m; });
    var temps = live.filter(function (m) { return want[m.curLow] && want[m.curLow] !== m; });
    var rest = live.filter(function (m) { return temps.indexOf(m) < 0; });
    /* Where a file ends up when it cannot reach its new name: its old name, or the nearest free one. The index
       follows it, so no photo is ever left pointing at nothing. */
    async function putBack(m, error) {
      try {
        var back = await freeName(m.cur, function (n) { return probe(d, n); });
        var file = await moveEntry(d, m.tmp, d, back, true);
        if (back === m.cur) finish(m.i, error); else pair(m, back, file.size, file.lastModified, error);
      } catch (e) { pair(m, m.tmp, m.it.size, m.it.mtime, error); }
    }
    var stepped = [];
    for (i = 0; i < temps.length; i++) {
      var t = temps[i];
      if (aborted(signal)) {
        /* Nothing has reached a new name yet: every old name is still free, so step back and stop. */
        for (var k = 0; k < stepped.length; k++) await putBack(stepped[k], err('aborted'));
        temps.slice(i).concat(rest).forEach(function (m) { finish(m.i, err('aborted')); });
        await flush();
        return;
      }
      try { t.tmp = tmpName(t.cur); await moveEntry(d, t.cur, d, t.tmp, true); stepped.push(t); } catch (e) { t.tmp = ''; finish(t.i, e); }
    }
    /* Files under a temporary name are always finished, even after Stop. */
    for (i = 0; i < stepped.length; i++) {
      var s = stepped[i];
      try {
        if (await probe(d, s.name)) throw err('exists');
        var sf = await moveEntry(d, s.tmp, d, s.name, true);
        pair(s, s.name, sf.size, sf.lastModified);
      } catch (e) { await putBack(s, toErr(e)); }
      await breathe();
    }
    await flush();
    for (i = 0; i < rest.length; i++) {
      var m = rest[i];
      if (aborted(signal)) { finish(m.i, err('aborted')); continue; }
      try { var rf = await fsRename(d, m.cur, m.name); pair(m, m.name, rf.size, rf.lastModified); } catch (e) {
        var er = toErr(e);
        if (er.code === 'gone') delete dirCache[f.id];
        finish(m.i, er);
      }
      if (pairs.length >= 100) await flush();
      await breathe();
    }
    await flush();
  }
  function renameMany(entries, opts) {
    opts = opts || {};
    entries = Array.prototype.slice.call(entries || []);
    return op(function () { return foldersOfKeys(entries.map(function (e) { return e && e.key; })); }, async function () {
      var total = entries.length, done = 0, closed = [];
      var results = entries.map(function (e) { return { key: e && e.key, ok: false }; });
      function finish(i, error, item) {
        if (closed[i]) return;
        closed[i] = true;
        var r = results[i];
        r.ok = !error;
        if (item) r.item = item;
        if (error) r.error = toErr(error);
        done++;
        if (typeof opts.onProgress === 'function') { try { opts.onProgress({ done: done, total: total, key: r.key, ok: r.ok, error: r.error }); } catch (e) {} }
      }
      var groups = {}, order = [], seenKey = {};
      entries.forEach(function (e, i) {
        var it = e && items.get(e.key), name = e && String(e.name == null ? '' : e.name);
        if (!it) return finish(i, err('gone'));
        if (seenKey[it.key]) return finish(i, err('invalid', 'This photo is in the list twice.'));
        seenKey[it.key] = 1;
        if (!okName(name)) return finish(i, err('invalid'));
        if (!U.isPhoto(name)) return finish(i, err('invalid', 'Keep a photo ending such as .jpg or .png in the name.'));
        if (name === it.name) return finish(i, null, it);
        var gk = it.folder + '\n' + it.dir;
        if (!groups[gk]) { groups[gk] = { folder: it.folder, dir: it.dir, movers: [] }; order.push(gk); }
        groups[gk].movers.push({ i: i, it: it, name: name, low: name.toLowerCase(), cur: it.name, curLow: it.name.toLowerCase() });
      });
      for (var g = 0; g < order.length; g++) {
        var grp = groups[order[g]], count = {};
        /* Two photos asked to take one name: neither moves. */
        grp.movers.forEach(function (m) { count[m.low] = (count[m.low] || 0) + 1; });
        var movers = grp.movers.filter(function (m) { if (count[m.low] > 1) { finish(m.i, err('exists', 'Two photos were given the same name.')); return false; } return true; });
        if (movers.length) await renameGroup(folderOf(grp.folder), grp.dir, movers, opts.signal, finish);
      }
      return results;
    });
  }
  function rename(item, newName) {
    var key = typeof item === 'string' ? item : item && item.key;
    return renameMany([{ key: key, name: newName }]).then(function (r) {
      if (!r[0].ok) throw r[0].error;
      return r[0].item;
    });
  }

  function transfer(keys, dest, opts) {
    opts = opts || {}; dest = dest || {};
    keys = Array.from(new Set(keys || []));
    return op(function () { return foldersOfKeys(keys, dest.folder); }, async function () {
      var df = folderOf(dest.folder);
      await need(df);
      var ddir = cleanDir(dest.dir), copy = !!opts.copy, keepBoth = opts.conflict !== 'skip', dfs = df.kind === 'fs';
      var dH = dfs ? await dirHandle(df, ddir, true) : null;
      if (addDir(df, ddir)) markFolder(df);
      var results = [], pairs = [], reserved = new Set(), access = {}, touched = {}, total = keys.length;
      var taken = dfs ? function (n) { return probe(dH, n); }
        : function (n) { var k = keyOf(df.id, ddir, n); return items.has(k) || reserved.has(k); };
      async function flush() {
        if (!pairs.length) return;
        var b = pairs; pairs = [];
        await applyMoves(b);
        reserved.clear();
        emitItems(df.id, {
          added: b.filter(function (p) { return p.copy; }).map(function (p) { return p.to.key; }),
          moved: b.filter(function (p) { return !p.copy; }).map(function (p) { return [p.from.key, p.to.key]; })
        });
        markFolder(df);
        Object.keys(touched).forEach(function (id) { markFolder(folderOf(id)); });
      }
      /* One photo: copy it, check the copy, and only for a move remove the original afterwards. */
      async function one(it, sf, name) {
        var sfs = sf.kind === 'fs', blobMode = '', size = it.size, mtime = it.mtime, sH, out, file, rec;
        if (dfs) {
          if (sfs) {
            sH = await dirHandle(sf, it.dir, false);
            if (!copy && sf === df) out = await moveEntry(sH, it.name, dH, name, false);
            else {
              file = await (await sH.getFileHandle(it.name)).getFile();
              out = await copyInto(dH, name, file, true);
              if (!copy) { try { await sH.removeEntry(it.name); } catch (e) { try { await dH.removeEntry(name); } catch (e2) {} throw e; } }
            }
          } else {
            rec = await db.get('blobs', it.key);
            if (!rec || !rec.blob) throw err('gone');
            out = await copyInto(dH, name, rec.blob, true);
            if (!copy) blobMode = 'drop';
          }
          size = out.size; mtime = out.lastModified;
        } else {
          var nk = keyOf(df.id, ddir, name);
          if (sfs) {
            sH = await dirHandle(sf, it.dir, false);
            file = await (await sH.getFileHandle(it.name)).getFile();
            /* The bytes are in this browser once this write is done; only then may the original go. */
            await db.put('blobs', { key: nk, blob: file });
            if (!copy) { try { await sH.removeEntry(it.name); } catch (e3) { await db.del('blobs', nk).catch(noop); throw e3; } }
            size = file.size; mtime = file.lastModified;
          } else blobMode = copy ? 'copy' : 'carry';
          reserved.add(nk);
        }
        var to = makeItem(df.id, ddir, name, size, mtime, it);
        pairs.push({ from: it, to: to, copy: copy, blob: blobMode });
        touched[sf.id] = 1;
        return to;
      }
      try {
        for (var i = 0; i < total; i++) {
          var key = keys[i], res = { key: key, ok: false }, sf = null;
          try {
            if (aborted(opts.signal)) throw err('aborted');
            var it = items.get(key);
            sf = it && folderOf(it.folder);
            if (!it || !sf) throw err('gone');
            if (!(sf.id in access)) { try { await need(sf); access[sf.id] = null; } catch (e) { access[sf.id] = e; } }
            if (access[sf.id]) throw access[sf.id];
            if (sf === df && it.dir === ddir && !copy) { res.ok = true; res.item = it; }   /* already there */
            else {
              var name = it.name;
              if (await taken(name)) {
                if (!keepBoth) { res.skipped = true; throw err('exists'); }
                name = await freeName(name, taken);
              }
              res.item = await one(it, sf, name);
              res.ok = true;
            }
          } catch (e) {
            res.error = toErr(e);
            if (res.error.code === 'gone' && sf) delete dirCache[sf.id];
          }
          results.push(res);
          if (typeof opts.onProgress === 'function') { try { opts.onProgress({ done: i + 1, total: total, key: key, ok: res.ok, error: res.error }); } catch (e) {} }
          if (pairs.length >= 50) await flush();
          await breathe();
        }
      } finally { await flush(); }
      return results;
    });
  }

  function mkdir(folderId, parentDir, name) {
    return op([folderId], async function () {
      var f = folderOf(folderId);
      await need(f);
      var parent = cleanDir(parentDir);
      name = String(name == null ? '' : name);
      if (!okName(name) || SKIP[name.toLowerCase()]) throw err('invalid', 'That folder name cannot be used.');
      var path = parent ? parent + '/' + name : name;
      if (path.split('/').length >= MAX_DEPTH) throw err('invalid', 'Folders cannot go deeper than this.');
      if (f.kind === 'fs') {
        var d = await dirHandle(f, parent, true), there = false;
        try { await d.getDirectoryHandle(name); there = true; } catch (e) {
          if (e && e.name === 'TypeMismatchError') there = true; else if (!e || e.name !== 'NotFoundError') throw e;
        }
        if (there) throw err('exists', 'A folder or file with that name is already here.');
        (dirCache[f.id] || (dirCache[f.id] = {}))[path] = await d.getDirectoryHandle(name, { create: true });
      } else if ((f.dirs || []).indexOf(path) >= 0) throw err('exists', 'A folder with that name is already here.');
      addDir(f, path);
      markFolder(f);
      return path;
    });
  }

  function remove(keys, opts) {
    opts = opts || {};
    keys = Array.from(new Set(keys || []));
    return op(function () { return foldersOfKeys(keys); }, async function () {
      var results = [], pending = [], access = {}, touched = {}, total = keys.length;
      async function flush() {
        if (!pending.length) return;
        var b = pending; pending = [];
        var by = {};
        b.forEach(function (p) { (by[p.folder] = by[p.folder] || []).push(p.key); });
        await applyRemovals(b.map(function (p) { return p.key; }));
        Object.keys(by).forEach(function (id) { emitItems(id, { removed: by[id] }); markFolder(folderOf(id)); });
      }
      try {
        for (var i = 0; i < total; i++) {
          var key = keys[i], res = { key: key, ok: false }, f = null;
          try {
            var it = items.get(key);
            f = it && folderOf(it.folder);
            if (!it || !f) throw err('gone');
            if (!(f.id in access)) { try { await need(f); access[f.id] = null; } catch (e) { access[f.id] = e; } }
            if (access[f.id]) throw access[f.id];
            if (f.kind === 'fs') {
              var d = await dirHandle(f, it.dir, false);
              /* Already gone from the device is the result asked for. */
              try { await d.removeEntry(it.name); } catch (e) { if (!e || e.name !== 'NotFoundError') throw e; }
            }
            pending.push({ key: key, folder: f.id });
            touched[f.id] = 1;
            res.ok = true;
          } catch (e) {
            res.error = toErr(e);
            if (res.error.code === 'gone' && f) { delete dirCache[f.id]; }
          }
          results.push(res);
          if (typeof opts.onProgress === 'function') { try { opts.onProgress({ done: i + 1, total: total, key: key, ok: res.ok, error: res.error }); } catch (e) {} }
          if (pending.length >= 200) await flush();
          await breathe();
        }
      } finally { await flush(); }
      return results;
    });
  }

  /* ---------- public ---------- */
  G.index = {
    load: load,
    all: function () { return Array.from(items.values()); },
    get: function (key) { return items.get(key); },
    byFolder: function (id) { return byF[id] ? Array.from(byF[id].values()) : []; },
    patch: patch,
    dirs: dirsOf,
    flush: flushPatches
  };
  G.folders = { list: list, add: add, addHandle: addHandle, addFiles: addFiles, addToStored: addToStored, sync: sync, syncAll: function () { return syncAll(); },
    permission: permission, allow: allow, forget: forget };
  G.files = { get: getFile, write: write, rename: rename, renameMany: renameMany, transfer: transfer, mkdir: mkdir, remove: remove };

  /* Back on the tab: files may have changed meanwhile. Only folders already allowed, and only if not read lately. */
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') { flushPatches(); flushLater(); return; }
    if (isLoaded) syncAll({ olderThan: STALE_MS }).catch(noop);
  });
  window.addEventListener('pagehide', function () { flushPatches(); flushLater(); });

  G.sync = { version: 1 };
})();

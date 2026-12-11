/* JustEdit Design Studio: folders on this device as a photo source (module "folders" in le-studio-lazy.js; styles in
   studio-folders.css). The Photos panel (le-studio-photos.js) and the large gallery (le-studio-stock.js) call in here.
   - Add folder: the File System Access API (showDirectoryPicker, read-only) where there is one. The folder's handle is kept
     in IndexedDB (database "le-folders"), so the folder is remembered; after a restart the browser may ask once more, and
     "Allow access again" does that in one click. Elsewhere (Firefox, Safari) <input webkitdirectory> brings the folder's
     photos in for this tab only, and says so.
   - Fast with big folders: the walk reads names only (no file is opened); a file is opened when its picture is first shown.
     Thumbnails are made then (createImageBitmap with a resize: the browser decodes off the main thread), at most four at a
     time, newest request first, and kept in IndexedDB by path, size and date, so the next visit shows them at once.
   - Safe: read-only; images only (JPG, PNG, WebP, GIF, AVIF, HEIC/HEIF where the browser decodes it, SVG through the
     project's sanitiser and drawn as a picture); files over 60 MB, hidden and system folders are skipped; up to 5,000
     photos and 16 folder levels per folder. The browser never hands out links that lead outside the chosen folder.
   - Nothing is uploaded. A photo used in a design is copied into the design (c.ingest, like any photo), so the design still
     works when the folder moves.
   Changes fire window event "le-folders" ({ detail: { changed } }); localStorage "le-folders" holds how many are remembered,
   so the Photos panel knows to load this module.
   Changes fire with { changed, ids } (which folders' lists changed): the views patch what they show in place.
   window.LEStudioFolders: { supported, add, list, info, items, search, searchCount, item, observe, thumb, file, asset,
   refresh, remove, allow, notices, manage, head, side, chips, empty, notice, _stats, _forget, _dims, _heic } */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  var FLAG = 'le-folders';
  var MAX_FILES = 5000, MAX_ENTRIES = 60000, MAX_DEPTH = 16, MAX_BYTES = 60 * 1024 * 1024, MAX_SVG = 5 * 1024 * 1024, THUMB = 320;
  var TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', jpe: 'image/jpeg', jfif: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', heic: 'image/heic', heif: 'image/heif', svg: 'image/svg+xml' };
  var SKIP_DIRS = /^(?:[.$~#@]|__MACOSX$|System Volume Information$|lost\+found$|node_modules$|\$RECYCLE\.BIN$|RECYCLER$)/i;
  var IC = {
    folder: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
    folderPlus: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/><path d="M12 11v5M9.5 13.5h5"/>',
    refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>'
  };
  function ic(n) { return '<svg class="sx-ic fo-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[n] || '') + '</svg>'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  function el(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
  function C() { return window.LEStudio || null; }
  function toast(msg, o) { var c = C(); if (c && c.toast) c.toast(msg, o); else if (LE.pk && LE.pk.toast) LE.pk.toast(msg, o); }
  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function num(n) { try { return Number(n).toLocaleString('en-GB'); } catch (e) { return String(n); } }
  function photos(n) { return num(n) + ' photo' + (n === 1 ? '' : 's'); }
  function q(name) { return '“' + name + '”'; }
  function extOf(name) { var m = /\.([a-z0-9]{2,5})$/i.exec(name || ''); return m ? m[1].toLowerCase() : ''; }
  function typeOf(name) { return TYPES[extOf(name)] || ''; }
  /* HEIC/HEIF (iPhone photos): Safari decodes them, Chrome, Edge and Firefox do not. The first HEIC file met is tried once
     (a tiny decode) and the answer kept in localStorage "le-folders-heic", so a browser that cannot open them never lists
     them, never reads them again, and says how many it skipped. "Read again" asks once more. */
  var LS_HEIC = 'le-folders-heic', heicMem = '', heicTry = null;
  function isHeic(name) { var x = extOf(name); return x === 'heic' || x === 'heif'; }
  function heicState() { if (heicMem) return heicMem; try { heicMem = localStorage.getItem(LS_HEIC) || ''; } catch (e) {} return heicMem; }
  function heicNo() { return heicState() === 'no'; }
  function setHeic(v) { heicMem = v; try { if (v) localStorage.setItem(LS_HEIC, v); else localStorage.removeItem(LS_HEIC); } catch (e) {} }
  function heicProbe(getFile) {
    if (heicState()) return Promise.resolve(heicState() === 'yes');
    if (heicTry) return heicTry;
    heicTry = Promise.resolve().then(getFile).then(function (file) {
      stats.heicProbes++;
      var dec = typeof createImageBitmap === 'function' ? createImageBitmap(file, { resizeWidth: 16, resizeQuality: 'low' }).then(function (b) { if (b.close) b.close(); }) : blobUrlImage(file);
      /* A browser that cannot decode HEIC itself still opens it through the optional HEIC module (LE.load, le-heic.js),
         which asks once before its first download. Without WebAssembly or workers the answer stays no. */
      return dec.then(function () { return 'yes'; }, function () { return heicModulePossible() ? 'yes' : 'no'; });
    }, function () { return ''; }).then(function (v) {   /* the file could not be opened (access, moved): no answer yet */
      if (v) setHeic(v);
      heicTry = null;
      return v !== 'no';
    });
    return heicTry;
  }
  function norm(s) { s = String(s || '').toLowerCase(); try { s = s.normalize('NFD').replace(/[̀-ͯ]/g, ''); } catch (e) {} return s; }
  function words(s) { return norm(s).split(/[^a-z0-9]+/).filter(Boolean); }
  var collator = (window.Intl && Intl.Collator) ? new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }) : null;
  function cmpPath(a, b) {
    var da = a.p.lastIndexOf('/'), db = b.p.lastIndexOf('/');
    var A = a.p.slice(0, da + 1), B = b.p.slice(0, db + 1);
    if (A !== B) { if (!A) return -1; if (!B) return 1; return collator ? collator.compare(A, B) : (A < B ? -1 : 1); }
    return collator ? collator.compare(a.n, b.n) : (a.n < b.n ? -1 : a.n > b.n ? 1 : 0);
  }

  /* ---------- What this browser can do ---------- */
  function framed() { try { return window.self !== window.top; } catch (e) { return true; } }
  function canPick() { return typeof window.showDirectoryPicker === 'function' && !framed(); }
  function canInput() { var i = document.createElement('input'); return 'webkitdirectory' in i; }
  function supported() { return { fsa: canPick(), input: canInput(), any: canPick() || canInput() }; }

  /* ---------- IndexedDB: folders (handle, name, the list of names) and thumbnails ---------- */
  var dbp = null;
  function db() {
    if (dbp) return dbp;
    var up = function (d) {
      if (!d.objectStoreNames.contains('folders')) d.createObjectStore('folders', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('thumbs')) d.createObjectStore('thumbs');
    };
    var NO = 'Folders are not available right now. This browser is not keeping files. Private windows and blocked site data do that.';
    /* LE.safe.open (app.js): never unanswered (Safari's silent first open is asked again, 6 s limit), never throws,
       and a failure is an Error with words. */
    dbp = window.LE && LE.safe && LE.safe.open ? LE.safe.open('le-folders', 1, up, { wait: 6000, none: NO, text: 'Your folders could not be read right now. They are still on this device. Try again in a moment.' }) : new Promise(function (res, rej) {
      var r, idb = null;
      try { idb = window.indexedDB; } catch (e) {}
      if (!idb) { rej(new Error(NO)); return; }
      try { r = idb.open('le-folders', 1); } catch (e) { rej(new Error(NO)); return; }
      r.onupgradeneeded = function () { up(r.result); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error || new Error('no IndexedDB')); };
      r.onblocked = function () { rej(new Error('blocked')); };
    });
    dbp.catch(function () { dbp = null; });
    return dbp;
  }
  function req(store, mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t;
        try { t = d.transaction(store, mode); } catch (e) { rej(e); return; }
        var r;
        try { r = fn(t.objectStore(store)); } catch (e) { try { t.abort(); } catch (e2) {} rej(e); return; }
        t.oncomplete = function () { res(r && 'result' in r ? r.result : undefined); };
        t.onerror = function () { rej(t.error || (r && r.error) || new Error('not stored')); };
        t.onabort = function () { rej(t.error || new Error('aborted')); };
      });
    });
  }
  function dbAll() { return req('folders', 'readonly', function (s) { return s.getAll(); }).catch(function () { return []; }); }
  /* Where the browser refuses to keep a Blob (Safari private windows) the small picture is kept as bytes (LE.safe). */
  var SAFE = window.LE && LE.safe, asBytes = false;
  function dbThumb(key) { return req('thumbs', 'readonly', function (s) { return s.get(key); }).then(function (v) { return v && SAFE ? SAFE.unpack(v) : v; }).catch(function () { return null; }); }
  function dbPutThumb(key, v) {
    var put = function (x) { return req('thumbs', 'readwrite', function (s) { return s.put(x, key); }); };
    if (SAFE && asBytes) return SAFE.pack(v).then(put).catch(function () {});
    return put(v).catch(function (e) {
      if (!SAFE || SAFE.isQuota(e)) return;
      return SAFE.pack(v).then(put).then(function () { asBytes = true; }, function () {});
    });
  }
  function dbPurge(id) { return req('thumbs', 'readwrite', function (s) { return s.delete(IDBKeyRange.bound(id + '|', id + '|￿')); }).catch(function () {}); }
  function dbDel(id) { return req('folders', 'readwrite', function (s) { return s.delete(id); }).catch(function () {}); }

  /* ---------- The folders ---------- */
  var folders = [];        /* { id, name, handle, session, files: [entry], byPath, state, added, truncated, skipped } */
  var stats = { reads: 0, made: 0, idb: 0, mem: 0, failed: 0, scans: 0, scanMs: 0, scanEntries: 0, persisted: 0, checks: 0, stale: 0, heicProbes: 0 };
  function byId(id) { for (var i = 0; i < folders.length; i++) if (folders[i].id === id) return folders[i]; return null; }
  function setFlag() { try { var n = folders.filter(function (f) { return !f.session; }).length; if (n) localStorage.setItem(FLAG, String(n)); else localStorage.removeItem(FLAG); } catch (e) {} }
  /* detail: { changed, ids }. changed: a folder's list of photos changed (ids: which folders; null: any or unknown).
     Listeners patch what they show in place; they never start a search again because of it. */
  var emitT = 0, emitChanged = false, emitIds = {}, emitAny = false;
  function emit(changed, id) {
    if (changed) { emitChanged = true; if (id) emitIds[id] = 1; else emitAny = true; }
    clearTimeout(emitT);
    emitT = setTimeout(function () {
      var ch = emitChanged, ids = emitAny ? null : Object.keys(emitIds);
      emitChanged = false; emitIds = {}; emitAny = false;
      try { window.dispatchEvent(new CustomEvent('le-folders', { detail: { changed: ch, ids: ch ? ids : [] } })); } catch (e) {}
    }, 40);
  }
  function setFiles(f, list) {
    f.files = list;
    f.byPath = {};
    f.ver = (f.ver || 0) + 1;
    list.forEach(function (e) { f.byPath[e.p] = e; });
  }
  /* A photo that cannot be shown (does not decode, over 60 MB, gone): left out of counts and lists from now on, and
     remembered, so the next visit never opens it again. Shown tiles keep their place ("Can't show this file"). */
  function markBad(f, e, why) {
    if (e.bad === why) return;
    e.bad = why;
    e.fresh = true;
    sync(e);
    f.ver = (f.ver || 0) + 1;
    saveSoon(f);
    emit(true, f.id);
  }
  /* A record: the handle (when the browser can keep it) and, per photo, path, size, date, shape and pixel size (for the
     thumbnail key, the layout and the preview); photos that cannot be shown; how many HEIC files were skipped. */
  function record(f, withHandle) {
    var bad = [];
    var r = { id: f.id, name: f.name, added: f.added, at: f.at || 0, truncated: !!f.truncated, heic: f.heicSkipped || 0, files: f.files.map(function (e) { if (e.bad && e.bad !== 'gone') bad.push([e.p, e.bad]); return [e.p, e.s || 0, e.m || 0, e.w || 0, e.h || 0, e.pw || 0, e.ph || 0]; }) };
    r.bad = bad;
    if (withHandle && f.handle) r.handle = f.handle;
    return r;
  }
  function persist(f) {
    if (f.session || !byId(f.id)) return Promise.resolve();
    return req('folders', 'readwrite', function (s) { return s.put(record(f, true)); }).then(function () { stats.persisted++; f.kept = true; }, function () {
      /* A handle the browser cannot store (never in Chrome; a test double): keep the list, the folder is chosen again next time. */
      f.kept = false;
      return req('folders', 'readwrite', function (s) { return s.put(record(f, false)); }).catch(function () {});
    });
  }
  function saveSoon(f) { if (f.session) return; clearTimeout(f._save); f._save = setTimeout(function () { persist(f); }, 2500); }
  function fromRecord(r) {
    var f = { id: r.id, name: String(r.name || 'Folder'), handle: r.handle || null, added: r.added || 0, at: r.at || 0, truncated: !!r.truncated, kept: !!r.handle, heicSkipped: +r.heic || 0 };
    var noHeic = heicNo(), dropped = 0;
    var list = (Array.isArray(r.files) ? r.files : []).filter(function (x) {
      if (!Array.isArray(x) || typeof x[0] !== 'string' || !typeOf(x[0])) return false;
      if (noHeic && isHeic(x[0])) { dropped++; return false; }
      return true;
    }).map(function (x) {
      return { p: x[0], n: x[0].slice(x[0].lastIndexOf('/') + 1), s: +x[1] || 0, m: +x[2] || 0, w: +x[3] || 0, h: +x[4] || 0, pw: +x[5] || 0, ph: +x[6] || 0 };
    });
    if (dropped > f.heicSkipped) f.heicSkipped = dropped;
    setFiles(f, list);
    /* What could not be shown last time stays out (Read again tries those once more). */
    (Array.isArray(r.bad) ? r.bad : []).forEach(function (b) { var e = Array.isArray(b) && f.byPath[b[0]]; if (e) e.bad = String(b[1] || 'unreadable'); });
    f.state = f.handle ? 'check' : 'lost';
    return f;
  }

  /* Permission: read only. ask=true may show the browser's prompt (needs the click that called it). */
  function perm(h, ask) {
    var o = { mode: 'read' };
    if (!h) return Promise.resolve('denied');
    if (typeof h.queryPermission !== 'function') return Promise.resolve('granted');
    return Promise.resolve().then(function () { return h.queryPermission(o); }).then(function (s) {
      if (s === 'granted' || !ask || typeof h.requestPermission !== 'function') return s;
      return h.requestPermission(o);
    }).catch(function () { return 'denied'; });
  }

  /* ---------- The walk: names only, no file is opened ---------- */
  function skipDir(name) { return SKIP_DIRS.test(name); }
  function skipFile(name) { return /^[.~]/.test(name) || !typeOf(name); }
  function iterOf(dir) {
    if (typeof dir.values === 'function') return { it: dir.values(), pair: false };
    if (typeof dir.entries === 'function') return { it: dir.entries(), pair: true };
    return null;
  }
  /* retry: "Read again" also tries the photos that could not be shown before, and HEIC once more. */
  function scan(f, retry) {
    if (f.session || !f.handle) return Promise.resolve(f);
    if (f.scanning) return f.scanning;
    var first = !f.files.length, old = f.byPath || {};
    var t0 = now(), found = [], seen = 0, truncated = false, lastEmit = t0, heic = 0, heicIn = 0, probe = null, revived = false;
    f.state = 'scanning';
    f.found = 0;
    emit(false);
    /* HEIC files wait for the answer to "can this browser open HEIC?" before they are listed. */
    function shown() { return heicState() === 'yes' ? found : found.filter(function (e) { return !isHeic(e.n); }); }
    function progress() {
      var t = now();
      f.found = found.length - (heicState() === 'yes' ? 0 : heicIn);
      /* The first time, photos show as they are found (the first 60 at once); a re-read swaps the list once, at the end. */
      if (first && (found.length === 60 || t - lastEmit > 700)) { lastEmit = t; setFiles(f, shown().sort(cmpPath)); emit(true, f.id); }
      else if (!first && t - lastEmit > 700) { lastEmit = t; emit(false); }
    }
    function walk(dir, prefix, depth) {
      var src = iterOf(dir);
      if (!src) return Promise.resolve();
      var subs = [];
      function step() {
        if (found.length >= MAX_FILES || seen >= MAX_ENTRIES) { truncated = true; return Promise.resolve(); }
        return Promise.resolve(src.it.next()).then(function (r) {
          if (!r || r.done) return;
          var h = src.pair ? r.value[1] : r.value;
          seen++;
          var name = String((h && h.name) || '');
          if (!h || !name || name.indexOf('/') >= 0 || name === '..') return step();
          if (h.kind === 'directory') { if (!skipDir(name) && depth < MAX_DEPTH) subs.push([h, prefix + name + '/']); }
          else if (h.kind === 'file' && !skipFile(name)) {
            if (isHeic(name)) {
              if (heicNo()) { heic++; return step(); }
              heicIn++;
              if (!probe && heicState() !== 'yes') probe = heicProbe(function () { return h.getFile(); });
            }
            var p = prefix + name, o = old[p];
            var e = o || { p: p, n: name, s: 0, m: 0, w: 0, h: 0 };
            /* Found again: a file that was gone is back; one that could not be shown waits for Read again. */
            if (e.bad && (retry || e.bad === 'gone')) { delete e.bad; delete e.fresh; revived = true; }
            e.fh = h;
            found.push(e);
            progress();
          }
          return step();
        });
      }
      return step().then(function () {
        return subs.reduce(function (pr, s) { return pr.then(function () { return walk(s[0], s[1], depth + 1); }); }, Promise.resolve());
      });
    }
    if (retry && heicState() === 'no') setHeic('');
    f.scanning = walk(f.handle, '', 0).then(function () { return probe; }).then(function () {
      found = shown();
      f.heicSkipped = heicState() === 'yes' ? 0 : heic + heicIn;
      found.sort(cmpPath);
      var changed = first || revived || found.length !== f.files.length || found.some(function (e, i) { return f.files[i] !== e; });
      if (changed) setFiles(f, found);
      f.truncated = truncated;
      f.at = Date.now();
      f.state = 'ready';
      f.scanning = null;
      stats.scans++; stats.scanMs = Math.round(now() - t0); stats.scanEntries = seen;
      persist(f);
      emit(changed, f.id);
      retryLocked();
      return f;
    }, function (err) {
      f.scanning = null;
      var name = err && err.name;
      f.state = name === 'NotAllowedError' || name === 'SecurityError' ? 'ask' : name === 'NotFoundError' ? 'gone' : (f.files.length ? 'ready' : 'gone');
      emit(true, f.id);
      return f;
    });
    return f.scanning;
  }

  /* ---------- Add a folder ---------- */
  var addBusy = false;
  function add(c, o) {
    o = o || {};
    if (addBusy) return Promise.resolve(null);
    if (canPick() && !o.input) {
      var p;
      try { p = window.showDirectoryPicker({ id: 'le-photos', mode: 'read', startIn: 'pictures' }); }
      catch (e) { return pickInput(c); }
      addBusy = true;
      return Promise.resolve(p).then(function (h) { addBusy = false; return addHandle(c, h, o.replace); }, function (err) {
        addBusy = false;
        if (err && err.name === 'AbortError') return null;
        if (err && (err.name === 'SecurityError' || err.name === 'TypeError') && canInput()) return pickInput(c, o.replace);
        toast('Could not open that folder. Try another one.');
        return null;
      });
    }
    return pickInput(c, o.replace);
  }
  /* replace: the id of a folder that was lost or moved. It is swapped for the chosen one only once one is chosen (Cancel
     keeps it), in place: same place in the list, and its thumbnails still serve the photos that did not change. */
  function addHandle(c, h, replace) {
    if (!h || h.kind !== 'directory') return Promise.resolve(null);
    var mine = folders.filter(function (f) { return f.handle && typeof f.handle.isSameEntry === 'function'; });
    return Promise.all(mine.map(function (f) { return Promise.resolve().then(function () { return f.handle.isSameEntry(h); }).then(function (s) { return s ? f : null; }, function () { return null; }); })).then(function (same) {
      var dup = same.filter(Boolean)[0];
      if (dup) {
        dup.handle = h;
        if (replace && replace !== dup.id) remove(replace, true);
        toast(q(dup.name) + (replace === dup.id ? ' is back. Reading it again.' : ' is already here. Reading it again.'));
        return scan(dup).then(function () { return dup; });
      }
      var old = replace && byId(replace);
      if (old) {
        old.handle = h; old.session = false; old.name = String(h.name || old.name).slice(0, 120); old.state = 'scanning'; old.kept = true;
        setFlag();
        emit(true, old.id);
        return scan(old).then(function () { toast('Found ' + q(old.name) + ': ' + photos(old.files.length) + heicNote(old) + '.'); return old; });
      }
      var f = { id: 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: String(h.name || 'Folder').slice(0, 120), handle: h, added: Date.now(), at: 0, files: [], byPath: {}, state: 'scanning' };
      folders.push(f);
      setFlag();
      emit(true, f.id);
      return scan(f).then(function () {
        var n = f.files.length;
        toast(n ? 'Added ' + q(f.name) + ': ' + photos(n) + (f.truncated ? ' (the first ' + num(MAX_FILES) + ')' : '') + heicNote(f) + '. They stay on this device.' : f.heicSkipped ? heicEmpty(f) : 'No photos in ' + q(f.name) + '. Try a folder with JPG, PNG or WebP images.', { ms: f.heicSkipped ? 8000 : undefined });
        return f;
      });
    });
  }
  /* Firefox and Safari: the browser's folder chooser. The photos are here for this tab only. */
  function heicNote(f) { return f.heicSkipped ? ' (' + num(f.heicSkipped) + ' HEIC skipped: this browser cannot open HEIC)' : ''; }
  function heicEmpty(f) { return 'The ' + num(f.heicSkipped) + ' HEIC photo' + (f.heicSkipped === 1 ? '' : 's') + ' in ' + q(f.name) + ' cannot be opened in this browser. Safari can, or save them as JPG.'; }
  function pickInput(c, replace) {
    if (!canInput()) { toast('This browser cannot open folders. Use Add photos instead.'); return Promise.resolve(null); }
    return new Promise(function (res) {
      var inp = document.createElement('input');
      inp.type = 'file';
      inp.multiple = true;
      inp.setAttribute('webkitdirectory', '');
      inp.setAttribute('aria-hidden', 'true');
      inp.tabIndex = -1;
      inp.style.cssText = 'position:fixed;left:-9999px;width:1px;height:1px;opacity:0';
      var done = false;
      function end(v) { if (done) return; done = true; if (inp.parentNode) inp.parentNode.removeChild(inp); res(v); }
      inp.addEventListener('change', function () { end(fromFiles([].slice.call(inp.files || []))); });
      inp.addEventListener('cancel', function () { end(null); });
      document.body.appendChild(inp);
      inp.click();
    }).then(function (f) { if (f && replace && replace !== f.id) remove(replace, true); return f; });
  }
  function relPath(file) { return String(file.webkitRelativePath || file._lePath || file.name || ''); }
  /* -> Promise<folder | null>. Some browsers let people pick plain files here (no folder paths): those are "Chosen photos". */
  function fromFiles(list) {
    if (!list.length) return Promise.resolve(null);
    var inFolder = list.some(function (file) { return relPath(file).indexOf('/') > 0; });
    var root = inFolder ? relPath(list[0]).split('/')[0] || 'Folder' : 'Chosen photos';
    var out = [], skipped = 0, seen = {}, heic = [];
    list.forEach(function (file) {
      var parts = relPath(file).split('/').filter(Boolean);
      if (!inFolder) parts = parts.slice(-1);
      if (parts.length > 1 && parts[0] === root) parts.shift();
      if (!parts.length || parts.length > MAX_DEPTH + 1) return;
      var name = parts[parts.length - 1];
      if (skipFile(name) || parts.slice(0, -1).some(skipDir)) return;
      if (file.size > MAX_BYTES) { skipped++; return; }
      var p = parts.join('/');
      if (seen[p] || out.length >= MAX_FILES) return;
      seen[p] = 1;
      var e = { p: p, n: name, s: file.size, m: file.lastModified || 0, w: 0, h: 0, file: file };
      if (isHeic(name)) heic.push(e);
      out.push(e);
    });
    var probe = heic.length && !heicState() ? heicProbe(function () { return heic[0].file; }) : Promise.resolve();
    return probe.then(function () {
      var skipH = heic.length && heicState() !== 'yes' ? heic.length : 0;
      if (skipH) out = out.filter(function (e) { return !isHeic(e.n); });
      var f = { id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: root.slice(0, 120), session: true, handle: null, added: Date.now(), files: [], byPath: {}, state: 'ready', skipped: skipped, heicSkipped: skipH, truncated: list.length > MAX_FILES };
      setFiles(f, out.sort(cmpPath));
      folders.push(f);
      emit(true, f.id);
      toast(out.length ? photos(out.length) + ' from ' + q(f.name) + heicNote(f) + ' are here until you close this tab. This browser cannot keep folders. Nothing is uploaded.' : skipH ? heicEmpty(f) : 'No photos in ' + q(f.name) + '.', { ms: 7000 });
      return f;
    });
  }

  function refresh(id) {
    var f = byId(id);
    if (!f) return Promise.resolve(null);
    if (f.session) {
      toast('This browser cannot read a folder again. Choose it once more to see what changed.', { action: { label: 'Choose', fn: function () { pickInput(C(), id); } } });
      return Promise.resolve(f);
    }
    return perm(f.handle, true).then(function (s) {
      if (s !== 'granted') { f.state = 'ask'; emit(false); toast('JustEdit still cannot open ' + q(f.name) + '.'); return f; }
      return scan(f, true).then(function () {
        if (f.state === 'gone') toast('Could not find ' + q(f.name) + '. It may have moved. Choose it again to see its photos.');
        else if (f.state === 'ready') toast(q(f.name) + ': ' + photos(countOf(f)) + heicNote(f));
        return f;
      });
    });
  }
  function allow(id) {
    var f = byId(id);
    if (!f || !f.handle) return Promise.resolve(false);
    return perm(f.handle, true).then(function (s) {
      if (s === 'granted') { scan(f); return true; }
      f.state = 'ask';
      emit(false);
      toast('JustEdit still cannot open ' + q(f.name) + '. Your browser keeps the choice in its site settings.');
      return false;
    });
  }
  /* Remove from JustEdit (the folder and its files are untouched). Undo puts it back; its thumbnails go after a moment. */
  function remove(id, quiet) {
    var f = byId(id);
    if (!f) return;
    folders = folders.filter(function (x) { return x !== f; });
    clearTimeout(f._save);
    setFlag();
    dbDel(f.id);
    emit(true, f.id);
    var back = false;
    if (!quiet) toast('Removed ' + q(f.name) + ' from JustEdit. The folder and its photos are untouched.', { action: { label: 'Undo', fn: function () { back = true; folders.push(f); setFlag(); persist(f); emit(true, f.id); } } });
    setTimeout(function () { if (!back && !byId(f.id)) { dbPurge(f.id); f.files.forEach(function (e) { forgetUrl(e); }); } }, quiet ? 0 : 9000);
  }

  /* ---------- Items: what the Photos panel and the gallery show ---------- */
  function itemOf(f, e) {
    if (e.it) { sync(e); e.it.folderName = f.name; return e.it; }
    var base = e.n.replace(/\.[^.]+$/, '');
    e.it = { key: 'folder:' + f.id + ':' + e.p, provider: 'folder', id: base.replace(/[^\w-]+/g, '-').slice(0, 60) || 'photo', fid: f.id, path: e.p, name: e.n, alt: base, folderName: f.name, author: '', license: '', w: 1000, h: 1000, bytes: e.s || 0 };
    e.hay = words(e.p).join(' ');
    return itemOf(f, e);
  }
  function hay(f, e) { if (e.hay == null) e.hay = words(e.p).join(' '); return e.hay; }
  function match(f, e, toks) { if (!toks.length) return true; var hs = hay(f, e); for (var i = 0; i < toks.length; i++) if (hs.indexOf(toks[i]) < 0) return false; return true; }
  function usable(f) { return f.state !== 'gone'; }
  /* fresh: also the photos found unreadable in this visit, so a grid already showing them keeps their place. */
  function keep(e, fresh) { return !e.bad || (fresh && e.fresh && e.bad === 'unreadable'); }
  function items(id, query, fresh) {
    var f = byId(id);
    if (!f) return [];
    var toks = words(query);
    var out = [];
    f.files.forEach(function (e) { if (keep(e, fresh) && match(f, e, toks)) out.push(itemOf(f, e)); });
    return out;
  }
  /* Across every folder, by the words of the file name and its subfolders. o: { fresh } */
  function search(query, limit, o) {
    var toks = words(query), out = [], lim = limit || 5000, fresh = !!(o && o.fresh);
    for (var i = 0; i < folders.length && out.length < lim; i++) {
      var f = folders[i];
      if (!usable(f)) continue;
      for (var j = 0; j < f.files.length && out.length < lim; j++) { var e = f.files[j]; if (keep(e, fresh) && match(f, e, toks)) out.push(itemOf(f, e)); }
    }
    return out;
  }
  /* How many photos match, across every folder (the count beside a search). */
  function searchCount(query) {
    var toks = words(query), n = 0;
    folders.forEach(function (f) { if (usable(f)) f.files.forEach(function (e) { if (!e.bad && match(f, e, toks)) n++; }); });
    return n;
  }
  function countOf(f) { var n = 0; f.files.forEach(function (e) { if (!e.bad) n++; }); return n; }
  function entryOf(it) { var f = it && byId(it.fid); return f ? { f: f, e: f.byPath[it.path] || null } : { f: null, e: null }; }
  function item(key) {
    var m = /^folder:([^:]+):(.+)$/.exec(String(key || ''));
    if (!m) return null;
    var f = byId(m[1]), e = f && f.byPath[m[2]];
    return e && !e.bad ? itemOf(f, e) : null;
  }
  function list() {
    return folders.map(function (f) {
      return { id: f.id, name: f.name, count: countOf(f), state: f.state, session: !!f.session, truncated: !!f.truncated, found: f.found || 0, kept: f.session ? false : f.kept !== false, ver: f.ver || 0, heic: f.heicSkipped || 0 };
    });
  }

  /* ---------- Opening a file (only when its picture is shown, or it is used) ---------- */
  function handleFor(f, e) {
    if (e.fh) return Promise.resolve(e.fh);
    if (!f.handle) return Promise.reject(Object.assign(new Error('Choose the folder again to use its photos.'), { name: 'NotAllowedError' }));
    var parts = e.p.split('/'), name = parts.pop();
    return parts.reduce(function (pr, seg) { return pr.then(function (d) { return d.getDirectoryHandle(seg); }); }, Promise.resolve(f.handle)).then(function (d) { return d.getFileHandle(name); }).then(function (h) { e.fh = h; return h; });
  }
  function openFile(f, e, ask) {
    if (e.file) return Promise.resolve(e.file);
    var go = function () {
      return handleFor(f, e).then(function (h) { stats.reads++; return h.getFile(); }).then(function (file) {
        if (e.s !== file.size || e.m !== file.lastModified) { e.s = file.size; e.m = file.lastModified; saveSoon(f); }
        if (f.state === 'ask' || f.state === 'lost') { f.state = 'ready'; emit(false); setTimeout(retryLocked, 0); }
        return file;
      }, function (err) {
        var n = err && err.name;
        if (n === 'NotAllowedError' || n === 'SecurityError') { if (f.state !== 'ask' && f.handle) { f.state = 'ask'; emit(false); } }
        else if (n === 'NotFoundError' || n === 'TypeMismatchError') markBad(f, e, 'gone');
        throw err;
      });
    };
    if (!ask || !f.handle || f.state !== 'ask') return go();
    return perm(f.handle, true).then(function (s) {
      if (s !== 'granted') throw Object.assign(new Error('JustEdit needs your OK to open ' + q(f.name) + '.'), { name: 'NotAllowedError' });
      f.state = 'ready';
      emit(false);
      return go();
    });
  }
  function thumbKey(f, e) { return f.id + '|' + e.p + '|' + (e.s || 0) + '|' + (e.m || 0); }

  /* Thumbnails: memory (object URLs, newest kept) → IndexedDB → made from the file. */
  var urls = [], URL_CAP = 2500;
  function keepUrl(e, u) {
    e.url = u;
    urls.push(e);
    if (urls.length > URL_CAP) { var old = urls.shift(); if (old !== e) forgetUrl(old); }
    return u;
  }
  function forgetUrl(e) { if (e && e.url) { try { URL.revokeObjectURL(e.url); } catch (x) {} e.url = ''; } }
  function shape(e, w, h) { if (w > 0 && h > 0 && (e.w !== w || e.h !== h)) { e.w = w; e.h = h; sync(e); return true; } return false; }
  /* What the views hold (the item) follows what was learnt about the file. */
  function sync(e) {
    var it = e.it;
    if (!it) return;
    it.w = e.w ? Math.round(1000 * e.w / Math.max(e.w, e.h)) : 1000; it.h = e.h ? Math.round(1000 * e.h / Math.max(e.w, e.h)) : 1000;
    it.sized = !!e.w; it.pw = e.pw || 0; it.ph = e.ph || 0; it.bytes = e.s || 0; it.bad = e.bad || '';
  }

  var queue = [], active = 0;
  var MAXJ = Math.max(2, Math.min(4, ((navigator.hardwareConcurrency || 4) / 2) | 0));
  function pump() {
    while (active < MAXJ && queue.length) {
      var job = queue.pop();   /* newest first: what is on screen now */
      if (job.alive && !job.alive()) { job.skip(); continue; }
      active++;
      job.run().then(job.ok, job.no).then(function () { active--; pump(); });
    }
  }
  function enqueue(run, alive) {
    return new Promise(function (ok, no) {
      queue.push({ run: run, ok: ok, no: no, alive: alive, skip: function () { no(Object.assign(new Error('skipped'), { skipped: true })); } });
      pump();
    });
  }
  /* A browser found unable to open HEIC after all (a folder kept from before the check): its HEIC files leave every list. */
  function dropHeic() {
    folders.forEach(function (f) {
      var n = 0, rest = f.files.filter(function (e) { if (isHeic(e.n)) { n++; return false; } return true; });
      if (!n) return;
      f.heicSkipped = (f.heicSkipped || 0) + n;
      setFiles(f, rest);
      saveSoon(f);
      emit(true, f.id);
    });
  }
  /* One job per photo, shared by every picture that asks for it (a panel drawn again asks again for the same photo). It is
     skipped only when none of them is on the page any more; a caller that came just as it was skipped starts it again. */
  var SKIP = {};
  function thumb(it, alive) {
    var x = entryOf(it), f = x.f, e = x.e;
    if (!f || !e || e.bad) return Promise.resolve(null);
    if (e.url) { stats.mem++; verifySoon(f, e); return Promise.resolve(e.url); }
    (e.waiters = e.waiters || []).push(alive || null);
    if (!e.pend) e.pend = start(f, e);
    return e.pend.then(function (u) {
      if (u !== SKIP) return u;
      return alive && !alive() ? null : thumb(it, alive);
    });
  }
  function start(f, e) {
    var anyAlive = function () { var w = e.waiters || []; for (var i = 0; i < w.length; i++) if (!w[i] || w[i]()) return true; return false; };
    /* Size and date known (seen before): the stored thumbnail answers at once; the file's date is checked afterwards. */
    var looked = e.s && e.m && !f.session ? thumbKey(f, e) : '';
    return (looked ? dbThumb(looked) : Promise.resolve(null)).then(function (hit) {
      if (hit && hit.b) { stats.idb++; shape(e, hit.w, hit.h); verifySoon(f, e); return keepUrl(e, URL.createObjectURL(hit.b)); }
      return enqueue(function () {
        if (e.url) return Promise.resolve(e.url);
        return openFile(f, e, false).then(function (file) {
          e.checked = true;   /* just opened: its size and date are current */
          if (file.size > MAX_BYTES) { markBad(f, e, 'big'); return null; }
          return make(f, e, file, looked);
        });
      }, anyAlive);
    }).then(function (u) { e.pend = null; e.waiters = []; return u; }, function (err) {
      e.pend = null; e.waiters = [];
      if (err && err.skipped) return SKIP;
      var n = err && err.name;
      if (n !== 'NotAllowedError' && n !== 'SecurityError' && n !== 'NotFoundError') {
        stats.failed++;
        if (isHeic(e.n) && heicState() !== 'yes') { setHeic('no'); dropHeic(); }
        else markBad(f, e, 'unreadable');
      }
      return null;
    });
  }
  /* The thumbnail from a file that is open: IndexedDB by its current size and date, else made (and its pixel size read). */
  function make(f, e, file, looked) {
    var key = thumbKey(f, e);
    var px = e.pw ? Promise.resolve() : dims(file, e.n).then(function (d) { if (d && (e.pw !== d.w || e.ph !== d.h)) { e.pw = d.w; e.ph = d.h; sync(e); saveSoon(f); } });
    return px.then(function () { return key === looked || f.session ? null : dbThumb(key); }).then(function (h2) {
      if (h2 && h2.b) { stats.idb++; shape(e, h2.w, h2.h); return keepUrl(e, URL.createObjectURL(h2.b)); }
      return makeThumb(file, e.n).then(function (t) {
        stats.made++;
        if (shape(e, t.w, t.h)) saveSoon(f);
        if (!f.session) dbPutThumb(key, { b: t.blob, w: t.w, h: t.h });   /* a tab-only folder keeps them in memory only */
        return keepUrl(e, URL.createObjectURL(t.blob));
      });
    });
  }

  /* A stored thumbnail is keyed by the size and date the photo had. A photo saved over in place keeps its name, so once a
     visit, when the thumbnails on screen are done, each stored one shown is checked against the file's date (this reads
     the file's details, not its pixels). A changed photo gets a new thumbnail, and the pictures showing it update. */
  var checks = [], checking = false;
  function verifySoon(f, e) {
    if (f.session || e.checked || e.file || !f.handle || !(e.s && e.m)) return;
    e.checked = true;
    checks.push([f, e]);
    if (!checking) setTimeout(checkNext, 400);
    checking = true;
  }
  function checkNext() {
    if (active || queue.length) { setTimeout(checkNext, 300); return; }   /* pictures first */
    var job = checks.pop();
    if (!job) { checking = false; return; }
    var f = job[0], e = job[1];
    if (!byId(f.id)) { checkNext(); return; }
    if (f.state !== 'ready') { e.checked = false; checkNext(); return; }   /* not open yet: checked when shown again */
    handleFor(f, e).then(function (h) { stats.checks++; return h.getFile(); }).then(function (file) {
      if (file.size === e.s && file.lastModified === e.m) return;
      stats.stale++;
      var oldKey = thumbKey(f, e), oldUrl = e.url;
      e.s = file.size; e.m = file.lastModified; e.pw = 0; e.ph = 0;
      /* The old picture stays on screen until the new one is made; then it is let go. */
      urls = urls.filter(function (x) { return x !== e; });
      e.url = '';
      saveSoon(f);
      req('thumbs', 'readwrite', function (s) { return s.delete(oldKey); }).catch(function () {});
      if (file.size > MAX_BYTES) { markBad(f, e, 'big'); return; }
      return enqueue(function () { return make(f, e, file, ''); }, null).then(function (u) {
        if (!u) return;
        (e.imgs || []).forEach(function (img) { if (img.isConnected && img.src === oldUrl) img.src = u; });
        if (oldUrl) setTimeout(function () { try { URL.revokeObjectURL(oldUrl); } catch (x) {} }, 1000);
      });
    }).catch(function () {}).then(function () { setTimeout(checkNext, 0); });
  }
  function track(e, img) {
    var l = (e.imgs || []).filter(function (x) { return x.isConnected && x !== img; });
    l.push(img);
    e.imgs = l;
  }

  /* Shows an item's picture in img when it comes near the screen. onFail(): it cannot be shown.
     The pictures load a screen ahead of the scrolling list they are in: one observer per scrolling box (the Photos panel,
     the gallery), found once the picture is placed. */
  var roots = [], pending = [], flushing = false;
  function observe(img, it, onFail) {
    var x = entryOf(it);
    /* This module decides when a picture loads (near the screen), so the image itself loads at once: a lazy image could
       still be waiting when its object URL is let go. */
    img.loading = 'eager';
    if (img._leIo) { img._leIo.unobserve(img); img._leIo = null; }
    img._leLate = 0;
    if (x.e && x.e.url) { img._leFo = null; img.src = x.e.url; track(x.e, img); verifySoon(x.f, x.e); return; }
    img._leFo = { it: it, onFail: onFail };
    if (!('IntersectionObserver' in window)) { load(img); return; }
    pending.push(img);
    if (!flushing) { flushing = true; Promise.resolve().then(flush); }
  }
  function flush() {
    var l = pending, late = [];
    pending = []; flushing = false;
    l.forEach(function (img) {
      if (!img._leFo) return;
      if (!img.isConnected && !img._leLate) { img._leLate = 1; late.push(img); return; }
      var o = observer(img);
      img._leIo = o;
      o.observe(img);
    });
    if (late.length) requestAnimationFrame(function () { late.forEach(function (img) { pending.push(img); }); flush(); });
  }
  function scrollBox(node) {
    var seen = [], box = null;
    for (var n = node && node.parentElement; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
      if (n._leScroll !== undefined) { box = n._leScroll; break; }
      seen.push(n);
      var oy = '';
      try { oy = getComputedStyle(n).overflowY; } catch (e) {}
      if (/auto|scroll|overlay/.test(oy)) { box = n; break; }
    }
    seen.forEach(function (x) { x._leScroll = box; });
    return box;
  }
  function observer(img) {
    roots = roots.filter(function (r) { if (!r.el || r.el.isConnected) return true; r.io.disconnect(); return false; });
    var el = img.isConnected ? scrollBox(img) : null;
    for (var i = 0; i < roots.length; i++) if (roots[i].el === el) return roots[i].io;
    var io = new IntersectionObserver(function (list) {
      list.forEach(function (en) { if (en.isIntersecting) { io.unobserve(en.target); en.target._leIo = null; load(en.target); } });
    }, { root: el, rootMargin: '360px 0px 600px 0px' });
    roots.push({ el: el, io: io });
    return io;
  }
  function load(img) {
    var o = img._leFo;
    if (!o) return;
    thumb(o.it, function () { return img.isConnected && img._leFo === o; }).then(function (u) {
      /* The same picture may show another photo by now (the large preview steps on): this answer is for the old one. */
      if (!img.isConnected || img._leFo !== o) return;
      var x = entryOf(o.it);
      if (u) { img.src = u; if (x.e) track(x.e, img); return; }
      var cell = img.closest ? img.closest('[data-key]') : null;
      /* Waiting for "Allow access again": the cell stays, marked, and draws once allowed (the panel redraws). */
      if (x.e && !x.e.bad && x.f && (x.f.state === 'ask' || x.f.state === 'check' || x.f.state === 'scanning')) { if (cell) cell.classList.add('is-locked'); locked.push(img); return; }
      if (o.onFail) o.onFail(); else img.dispatchEvent(new Event('error'));
    });
  }
  /* Pictures that waited for access: drawn as soon as the folder opens again. */
  var locked = [];
  function retryLocked() {
    var l = locked;
    locked = [];
    l.forEach(function (img) {
      if (!img.isConnected) return;
      var cell = img.closest ? img.closest('[data-key]') : null;
      if (cell) cell.classList.remove('is-locked');
      load(img);
    });
  }

  /* The pixel size from the file's first bytes (JPEG with its EXIF turn, PNG, GIF, WebP, AVIF/HEIC): the preview names it. */
  function dims(file, name) {
    if (extOf(name) === 'svg' || !file.slice) return Promise.resolve(null);
    var b = file.slice(0, 256 * 1024);
    var read = b.arrayBuffer ? b.arrayBuffer() : new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = rej; r.readAsArrayBuffer(b); });
    return read.then(function (buf) { try { return parseDims(new DataView(buf)); } catch (e) { return null; } }, function () { return null; });
  }
  function parseDims(d) {
    var n = d.byteLength, u8 = function (i) { return d.getUint8(i); }, u16 = function (i, le) { return d.getUint16(i, le); }, u32 = function (i, le) { return d.getUint32(i, le); };
    var tag = function (i) { return String.fromCharCode(u8(i), u8(i + 1), u8(i + 2), u8(i + 3)); };
    var ok = function (w, h, turn) { return w > 0 && h > 0 ? (turn ? { w: h, h: w } : { w: w, h: h }) : null; };
    if (n > 24 && u32(0) === 0x89504E47) return ok(u32(16), u32(20));                                   /* PNG IHDR */
    if (n > 10 && tag(0) === 'GIF8') return ok(u16(6, true), u16(8, true));
    if (n > 30 && tag(0) === 'RIFF' && tag(8) === 'WEBP') {
      var c = tag(12);
      if (c === 'VP8X') return ok(1 + (u8(24) | u8(25) << 8 | u8(26) << 16), 1 + (u8(27) | u8(28) << 8 | u8(29) << 16));
      if (c === 'VP8L') { var b0 = u8(21), b1 = u8(22), b2 = u8(23), b3 = u8(24); return ok(1 + (((b1 & 0x3F) << 8) | b0), 1 + (((b3 & 0xF) << 10) | (b2 << 2) | ((b1 & 0xC0) >> 6))); }
      if (c === 'VP8 ') return ok(u16(26, true) & 0x3FFF, u16(28, true) & 0x3FFF);
      return null;
    }
    if (n > 4 && u16(0) === 0xFFD8) {                                                                     /* JPEG */
      var i = 2, turn = false;
      while (i + 9 < n) {
        if (u8(i) !== 0xFF) { i++; continue; }
        var m = u8(i + 1);
        if (m === 0xFF) { i++; continue; }
        if (m === 0xD8 || m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { i += 2; continue; }
        var len = u16(i + 2);
        if (m === 0xE1 && tag(i + 4) === 'Exif') turn = exifTurn(d, i + 10, Math.min(n, i + 2 + len));
        if ((m >= 0xC0 && m <= 0xCF) && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return ok(u16(i + 7), u16(i + 5), turn);
        if (m === 0xDA || len < 2) return null;
        i += 2 + len;
      }
      return null;
    }
    if (n > 16 && tag(4) === 'ftyp') {                                                                    /* AVIF, HEIC: the largest ispe, irot */
      var best = null, rot = false;
      for (var j = 8; j + 16 < n && j < 65536; j++) {
        if (u8(j) === 0x69 && tag(j) === 'ispe') { var w = u32(j + 8), h = u32(j + 12); if (w && h && (!best || w * h > best.w * best.h)) best = { w: w, h: h }; }
        else if (u8(j) === 0x69 && tag(j) === 'irot') rot = (u8(j + 4) & 3) % 2 === 1;
      }
      return best ? ok(best.w, best.h, rot) : null;
    }
    return null;
  }
  function exifTurn(d, t, end) {
    if (t + 8 > end) return false;
    var le = d.getUint16(t) === 0x4949;
    var ifd = t + d.getUint32(t + 4, le);
    if (ifd + 2 > end) return false;
    var count = d.getUint16(ifd, le);
    for (var k = 0; k < count; k++) {
      var at = ifd + 2 + k * 12;
      if (at + 10 > end) return false;
      if (d.getUint16(at, le) === 0x0112) { var o = d.getUint16(at + 8, le); return o >= 5 && o <= 8; }
    }
    return false;
  }

  /* ---------- Pixels ---------- */
  function blobUrlImage(blob) {
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(blob), im = new Image();
      im.decoding = 'async';
      im.onload = function () { URL.revokeObjectURL(u); res(im); };
      im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('Could not read that image.')); };
      im.src = u;
    });
  }
  /* An SVG from a folder: through the project's sanitiser, sized, drawn as a picture. → { img, w, h } */
  function svgImage(file) {
    if (file.size > MAX_SVG) return Promise.reject(new Error('That SVG file is too large.'));
    return file.text().then(function (text) {
      var clean = LE.project && LE.project.sanitizeSvg ? LE.project.sanitizeSvg(text) : '';
      if (!clean) throw new Error('That SVG could not be opened safely.');
      var doc = new DOMParser().parseFromString(clean, 'image/svg+xml'), r = doc.documentElement;
      var vb = String(r.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
      var px = function (v) { v = String(v || '').trim(); return /^\d+(\.\d+)?(px)?$/.test(v) ? parseFloat(v) : 0; };
      var w = px(r.getAttribute('width')), h = px(r.getAttribute('height'));
      if (!(w > 0 && h > 0)) {
        if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) { var s = 1024 / Math.max(vb[2], vb[3]); w = vb[2] * s; h = vb[3] * s; }
        else { w = 1024; h = 1024; }
      }
      r.setAttribute('width', String(w)); r.setAttribute('height', String(h));
      return blobUrlImage(new Blob([new XMLSerializer().serializeToString(r)], { type: 'image/svg+xml' })).then(function (img) { return { img: img, w: w, h: h }; });
    });
  }
  function bitmap(file) {
    if (typeof createImageBitmap !== 'function') return blobUrlImage(file);
    /* Decoded at thumbnail size by the browser (a 24 MP photo never fills memory); a very wide one again by its height. */
    return createImageBitmap(file, { resizeWidth: THUMB, resizeQuality: 'medium' }).then(function (b) {
      if (b.height >= THUMB * 0.5) return b;
      if (b.close) b.close();
      return createImageBitmap(file, { resizeHeight: Math.round(THUMB * 0.7), resizeQuality: 'medium' });
    }).catch(function () { return createImageBitmap(file); }).catch(function () { return blobUrlImage(file); }).catch(function (err) {
      /* HEIC in a browser that cannot decode it: the optional HEIC module, through LE.load. A "no" to its download hides
         HEIC files again (le-folders-heic = no) until Read again. */
      if (!LE.load || !LE.sniffImage) throw err;
      return LE.sniffImage(file).then(function (t) {
        if (!t || (t.ext !== 'heic' && t.ext !== 'heif')) throw err;
        return LE.load(file).catch(function (e) { if (e && e.code === 'declined' || /not downloaded/.test(String(e && e.message))) setHeic('no'); throw e; });
      });
    });
  }
  function heicModulePossible() {
    if (window.LE_HEIC_MODULE === false) return false;   /* a host that does not ship the module */
    return typeof WebAssembly === 'object' && typeof Worker === 'function' && !!(window.LE && LE.load && LE.imageType);
  }
  function encode(cv) {
    return new Promise(function (res, rej) {
      var done = function (b) { if (b) res(b); else rej(new Error('Could not make a thumbnail.')); };
      if (cv.convertToBlob) { cv.convertToBlob({ type: 'image/webp', quality: 0.72 }).then(done, rej); return; }
      cv.toBlob(function (b) { if (b && /webp/.test(b.type)) done(b); else cv.toBlob(done, 'image/jpeg', 0.78); }, 'image/webp', 0.72);
    });
  }
  function canvas(w, h) {
    if (typeof OffscreenCanvas === 'function') { try { return new OffscreenCanvas(w, h); } catch (e) {} }
    var c = document.createElement('canvas'); c.width = w; c.height = h; return c;
  }
  function makeThumb(file, name) {
    var isSvg = extOf(name) === 'svg' || /svg/.test(file.type || '');
    return (isSvg ? svgImage(file) : bitmap(file).then(function (b) { return { img: b, w: b.width || b.naturalWidth, h: b.height || b.naturalHeight }; })).then(function (o) {
      if (!(o.w > 0 && o.h > 0)) throw new Error('Could not read that image.');
      var s = Math.min(1, (THUMB * 1.25) / Math.max(o.w, o.h));
      var w = Math.max(1, Math.round(o.w * s)), h = Math.max(1, Math.round(o.h * s));
      var cv = canvas(w, h), x = cv.getContext('2d');
      x.imageSmoothingQuality = 'high';
      x.drawImage(o.img, 0, 0, w, h);
      if (o.img.close) o.img.close();
      return encode(cv).then(function (blob) { return { blob: blob, w: w, h: h }; });
    });
  }

  /* The full picture, as a File, for the studio's own ingest (same path as Add photos). An SVG becomes a PNG. */
  function file(it) {
    var x = entryOf(it), f = x.f, e = x.e;
    if (!f || !e) return Promise.reject(new Error('That photo is no longer in the folder.'));
    return openFile(f, e, true).then(function (fl) {
      if (fl.size > MAX_BYTES) throw new Error('That file is over 60 MB, too large to add.');
      var isSvg = extOf(e.n) === 'svg' || /svg/.test(fl.type || '');
      if (!isSvg) {
        var type = fl.type || typeOf(e.n) || 'image/jpeg';
        var out = fl.type ? fl : new File([fl], e.n, { type: type, lastModified: fl.lastModified });
        /* Its pixel size, for the preview (the first bytes only). */
        return (e.pw ? Promise.resolve() : dims(fl, e.n).then(function (d) { if (d) { e.pw = d.w; e.ph = d.h; sync(e); saveSoon(f); } })).then(function () { return out; });
      }
      return svgImage(fl).then(function (o) {
        var s = Math.min(4096, Math.max(2048, Math.max(o.w, o.h))) / Math.max(o.w, o.h);
        var cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(o.w * s)); cv.height = Math.max(1, Math.round(o.h * s));
        cv.getContext('2d').drawImage(o.img, 0, 0, cv.width, cv.height);
        return new Promise(function (res, rej) { cv.toBlob(function (b) { if (b) res(b); else rej(new Error('Could not draw that SVG.')); }, 'image/png'); }).then(function (b) {
          return new File([b], e.n.replace(/\.svg$/i, '') + '.png', { type: 'image/png' });
        });
      });
    }, function (err) {
      if (err && err.name === 'NotFoundError') throw new Error('That photo is no longer in ' + q(f.name) + '.');
      throw err;
    });
  }
  /* As an asset of this design: copied in once (the same photo again reuses it while it is in this design). */
  var used = {};
  function asset(c, it) {
    var x = entryOf(it), e = x.e;
    var k = it.key + '|' + (e ? (e.s || 0) + '|' + (e.m || 0) : '');
    var id = used[k];
    if (id && c.mem && c.mem[id] && c.S && c.S.project && c.S.project.assets && c.S.project.assets[id]) return Promise.resolve({ id: id });
    return file(it).then(function (fl) { return c.ingest(fl); }).then(function (meta) {
      used[it.key + '|' + (e ? (e.s || 0) + '|' + (e.m || 0) : '')] = meta.id;
      return { id: meta.id };
    });
  }

  /* ---------- Small UI parts ---------- */
  function stateText(f) {
    if (f.state === 'scanning') return 'Reading… ' + num(f.found || f.count || 0);
    if (f.state === 'ask') return 'Needs your OK';
    if (f.state === 'lost') return 'Choose again';
    if (f.state === 'gone') return 'Not found';
    return num(f.count);
  }
  /* One line under a folder's name: how many photos, and what to know. */
  function detail(f) {
    if (f.state !== 'ready') return stateText(f);
    return photos(f.count) + (f.session ? ' · this tab only' : '') + (f.heic ? ' · ' + num(f.heic) + ' HEIC skipped' : '');
  }
  function btn(cls, label, icon, fn, extra) {
    var b = el('<button type="button" class="' + cls + '"' + (extra || '') + '>' + (icon ? ic(icon) : '') + '<span>' + esc(label) + '</span></button>');
    b.onclick = fn;
    return b;
  }
  function iconBtn(icon, label, fn, cls) {
    var b = el('<button type="button" class="fo-act' + (cls ? ' ' + cls : '') + '" aria-label="' + esc(label) + '" title="' + esc(label) + '">' + ic(icon) + '</button>');
    b.onclick = function (ev) { ev.stopPropagation(); fn(); };
    return b;
  }
  /* A folder that moved or was not kept: choose it again. Until a folder is chosen nothing changes (Cancel keeps it). */
  function addAction(f) { if (f.state === 'lost' || f.state === 'gone') return function () { add(C(), { replace: f.id }); }; return null; }
  function infoOf(id) { var l = list(); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  /* The Photos panel, under Add photos: what needs a click (access after a restart) and what is being read. */
  function notices(c, host) {
    host.textContent = '';
    list().forEach(function (f) {
      if (f.state === 'ask') {
        var n = el('<div class="fo-note" role="group"><span class="fo-note-t">' + ic('lock') + '<span>Your browser asks again before JustEdit opens ' + esc(q(f.name)) + '.</span></span></div>');
        n.appendChild(btn('btn btn-secondary btn-sm fo-allow', 'Allow access again', '', function () { allow(f.id); }, ' data-folder="' + esc(f.id) + '"'));
        host.appendChild(n);
      } else if (f.state === 'lost' || f.state === 'gone') {
        var m = el('<div class="fo-note" role="group"><span class="fo-note-t">' + ic('folder') + '<span>' + (f.state === 'gone' ? esc(q(f.name)) + ' was moved or deleted.' : 'Choose ' + esc(q(f.name)) + ' once more to see its photos.') + '</span></span></div>');
        m.appendChild(btn('btn btn-ghost btn-sm fo-choose', 'Choose folder', '', addAction(f)));
        m.appendChild(btn('btn btn-ghost btn-sm', 'Remove', '', function () { remove(f.id); }));
        host.appendChild(m);
      } else if (f.state === 'scanning') {
        host.appendChild(el('<p class="fo-status" role="status">' + ic('folder') + '<span>Reading ' + esc(q(f.name)) + '… ' + esc(photos(f.found || 0)) + ' so far</span></p>'));
      }
    });
  }
  /* One folder: icon, name, detail, (Allow), Read again, Remove. "Your folders" (Photos › See all) and the gallery's folder view. */
  function row(f, cls, c) {
    var r = el('<div class="' + cls + '" data-folder="' + esc(f.id) + '" data-state="' + esc(f.state) + '"><span class="fo-row-ic">' + ic('folder') + '</span><span class="fo-row-t"><b></b><small></small></span><span class="fo-row-acts"></span></div>');
    r.querySelector('b').textContent = f.name;
    r.querySelector('b').title = f.name;
    r.querySelector('small').textContent = detail(f);
    var acts = r.querySelector('.fo-row-acts');
    if (f.state === 'ask') acts.appendChild(btn('btn btn-secondary btn-sm fo-allow', 'Allow', '', function () { allow(f.id); }));
    if (f.state === 'lost' || f.state === 'gone') acts.appendChild(btn('btn btn-secondary btn-sm fo-choose', 'Choose', '', addAction(f)));
    acts.appendChild(iconBtn('refresh', 'Read ' + f.name + ' again', function () { refresh(f.id); }, 'fo-refresh'));
    acts.appendChild(iconBtn('x', 'Remove ' + f.name + ' from JustEdit', function () { remove(f.id); }, 'fo-remove'));
    return r;
  }
  function manage(c, host, o) {
    o = o || {};
    var box = el('<div class="fo-manage"></div>');
    list().forEach(function (f) { box.appendChild(row(f, 'fo-row', c)); });
    if (supported().any) box.appendChild(btn('btn btn-ghost btn-sm fo-add', 'Add folder', 'folderPlus', function () { add(c); }));
    box.appendChild(el('<p class="fo-fine">Photos in your folders stay where they are. Nothing is uploaded. A photo you use is copied into your design.</p>'));
    if (host) host.appendChild(box);
    return box;
  }
  /* The gallery's folder view: which folder this is, how many photos, Read again and Remove (on a phone this is the only
     place for them; in the wide list they also show on hover). */
  function head(host, id) {
    var f = infoOf(id);
    if (!f || !host) return null;
    var r = row(f, 'fo-row fo-head', C());
    r.setAttribute('role', 'group');
    r.setAttribute('aria-label', 'Folder ' + f.name);
    host.appendChild(r);
    return r;
  }
  /* The large gallery's left list. o: { chosen, choose(id) }. The name takes the row; the actions sit over the count and
     show on hover or keyboard focus (on touch, the folder view's own row has them). */
  function side(host, o) {
    o = o || {};
    list().forEach(function (f) {
      var row = el('<div class="fo-siderow" data-folder="' + esc(f.id) + '" data-state="' + esc(f.state) + '"></div>');
      var b = el('<button type="button" class="lsg-nav fo-nav" aria-pressed="' + (o.chosen === f.id) + '" data-src="folder:' + esc(f.id) + '">' + ic('folder') + '<span></span><small></small></button>');
      b.querySelector('span').textContent = f.name;
      var sm = b.querySelector('small');
      if (f.state === 'ask') { sm.innerHTML = ic('lock') + '<span class="fo-sr"></span>'; sm.querySelector('.fo-sr').textContent = 'Needs your OK'; sm.className = 'fo-lock'; }
      else if (f.state === 'scanning') { sm.textContent = num(f.found || f.count || 0); sm.className = 'is-reading'; sm.setAttribute('aria-label', 'Reading, ' + photos(f.found || f.count || 0) + ' so far'); }
      else sm.textContent = f.state === 'ready' ? num(f.count) : stateText(f);
      b.title = f.name + ' · ' + detail(f);
      b.onclick = function () { if (o.choose) o.choose(f.id); };
      row.appendChild(b);
      var acts = el('<span class="fo-side-acts"></span>');
      acts.appendChild(iconBtn('refresh', 'Read ' + f.name + ' again', function () { refresh(f.id); }, 'fo-refresh'));
      acts.appendChild(iconBtn('x', 'Remove ' + f.name + ' from JustEdit', function () { remove(f.id); }, 'fo-remove'));
      row.appendChild(acts);
      host.appendChild(row);
    });
    if (supported().any) host.appendChild(btn('btn btn-ghost btn-sm lsg-connect-btn fo-add', 'Add folder', 'folderPlus', function () { add(C()); }, ' data-le-help="photos-folders" data-le-help-at="none"'));
  }
  /* Narrow gallery: a chip per folder after the sources, then Add folder. */
  function chips(row, o) {
    o = o || {};
    list().forEach(function (f) {
      var b = el('<button type="button" class="lsg-chip fo-chip" aria-pressed="' + (o.chosen === f.id) + '" data-src="folder:' + esc(f.id) + '">' + ic(f.state === 'ask' ? 'lock' : 'folder') + '<span></span></button>');
      b.querySelector('span').textContent = f.name;
      b.title = f.name + ' · ' + detail(f);
      b.onclick = function () { if (o.choose) o.choose(f.id); };
      row.appendChild(b);
    });
    if (supported().any && o.add !== false) {
      var a = el('<button type="button" class="lsg-chip fo-chip fo-addchip" data-le-help="photos-folders" data-le-help-at="none">' + ic('folderPlus') + '<span>Add folder</span></button>');
      a.onclick = function () { add(C()); };
      row.appendChild(a);
    }
  }
  /* The gallery's folder view with nothing to show: { wait } or { title, text, actions, icon } */
  function empty(id, query) {
    var f = byId(id);
    if (!f) return { title: 'That folder was removed', text: 'Add it again to see its photos.', actions: supported().any ? [{ label: 'Add folder', primary: true, fn: function () { add(C()); } }] : [], icon: ic('folder') };
    if (f.state === 'scanning' || f.state === 'check') return { wait: true };
    if (f.state === 'ask') return { title: 'Allow access to ' + q(f.name), text: 'Your browser asks once more after a restart. JustEdit only reads the folder. Nothing is uploaded.', actions: [{ label: 'Allow access again', primary: true, fn: function () { allow(id); } }], icon: ic('lock') };
    if (f.state === 'lost' || f.state === 'gone') return { title: f.state === 'gone' ? q(f.name) + ' was not found' : 'Choose ' + q(f.name) + ' again', text: 'It may have moved. Choose it again to see its photos.', actions: [{ label: 'Choose folder', primary: true, fn: addAction(f) }], icon: ic('folder') };
    if (query) return { title: 'No photos called “' + query + '” in ' + q(f.name), text: 'This searches file and folder names. Try part of a name.', actions: [], icon: ic('folder') };
    if (f.heicSkipped) return { title: 'No photos this browser can show in ' + q(f.name), text: heicEmpty(f), actions: [], icon: ic('folder') };
    return { title: 'No photos in ' + q(f.name), text: 'JustEdit shows JPG, PNG, WebP, GIF, AVIF and SVG files under 60 MB' + (heicNo() ? '' : ', and HEIC where the browser can open it') + '.', actions: [], icon: ic('folder') };
  }
  /* The gallery's folder view: a line above the photos when something needs a click or is being read. */
  function notice(box, id) {
    var f = byId(id);
    if (!f) return;
    if (f.state === 'ask' && f.files.length) {
      var n = el('<p class="lsg-notice fo-gnote"><span>Your browser asks again before JustEdit opens ' + esc(q(f.name)) + '.</span></p>');
      var b = el('<button type="button" class="sx-link fo-allow">Allow access again</button>');
      b.onclick = function () { allow(id); };
      n.appendChild(b);
      box.appendChild(n);
      return;
    }
    if (f.state === 'scanning') { box.appendChild(el('<p class="lsg-notice is-tip fo-gnote" role="status"><span>Reading ' + esc(q(f.name)) + '… ' + esc(photos(f.found || f.files.length)) + ' so far</span></p>')); return; }
    if (f.session) box.appendChild(el('<p class="lsg-notice is-tip fo-gnote"><span>' + esc(q(f.name)) + ' is here until you close this tab. Nothing is uploaded.</span></p>'));
    else if (f.truncated) box.appendChild(el('<p class="lsg-notice is-tip fo-gnote"><span>Showing the first ' + esc(num(MAX_FILES)) + ' photos of ' + esc(q(f.name)) + '. Add a smaller folder inside it to see the rest.</span></p>'));
    if (f.heicSkipped && countOf(f)) box.appendChild(el('<p class="lsg-notice is-tip fo-gnote fo-heic"><span>' + esc(num(f.heicSkipped)) + ' HEIC photo' + (f.heicSkipped === 1 ? ' is' : 's are') + ' skipped: this browser cannot open HEIC. Safari can, or save them as JPG.</span></p>'));
  }

  /* ---------- Start: the folders this device remembers ---------- */
  /* Each remembered folder: still allowed (Chrome may keep the permission) → read again quietly; else one click. */
  function recheck(all) {
    return Promise.all(folders.map(function (f) {
      if (f.session || !f.handle || (!all && f.state !== 'check')) return null;
      return perm(f.handle, false).then(function (s) {
        if (s === 'granted') { if (f.state === 'check' || f.state === 'ask') return scan(f); return null; }
        f.state = 'ask';
        emit(false);
        return null;
      });
    }));
  }
  /* Thumbnails of folders no longer here (removed in another tab, or a removal cut short): cleared once, when idle. */
  function sweep() {
    req('thumbs', 'readwrite', function (s) {
      var c = s.openKeyCursor ? s.openKeyCursor() : null;
      if (!c) return null;
      c.onsuccess = function () {
        var cur = c.result;
        if (!cur) return;
        var id = String(cur.key).split('|')[0];
        if (!byId(id)) s.delete(cur.key);
        cur.continue();
      };
      return null;
    }).catch(function () {});
  }
  var ready = dbAll().then(function (recs) {
    (recs || []).forEach(function (r) { if (r && r.id && !byId(r.id)) folders.push(fromRecord(r)); });
    setFlag();
    emit(true);
    setTimeout(function () { if (window.requestIdleCallback) requestIdleCallback(sweep, { timeout: 20000 }); else sweep(); }, 8000);
    return recheck(false);
  });

  window.LEStudioFolders = {
    supported: supported, add: add, list: list, items: items, search: search, item: item, observe: observe, thumb: thumb,
    file: file, asset: asset, refresh: refresh, remove: remove, allow: allow, ready: function () { return ready; },
    notices: notices, manage: manage, side: side, chips: chips, empty: empty, notice: notice, head: head, info: infoOf, icon: ic, searchCount: searchCount,
    _stats: function () { return Object.assign({ queued: queue.length, active: active, urls: urls.length }, stats); },
    /* Tests: what a new visit forgets: the pictures kept in memory (the IndexedDB copies stay), which files were checked. */
    _forget: function () { urls.slice().forEach(forgetUrl); urls = []; folders.forEach(function (f) { f.files.forEach(function (e) { e.checked = false; }); }); },
    /* Tests: what starting again does (the permission is checked; a folder no longer allowed asks once). */
    _recheck: function () { return recheck(true); },
    _fromFiles: fromFiles,
    _dims: function (blob) { return dims(blob, blob.name || 'x.jpg'); },
    _heic: function (v) { if (v !== undefined) setHeic(v); return heicState(); }
  };
})();

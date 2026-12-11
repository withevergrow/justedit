/* JustEdit Gallery: shared core (namespace, events, the le-gallery database). docs/GALLERY.md has the whole design.
   Everything the gallery keeps stays in this browser: folder access (the browser's handle), file names, sizes, dates,
   picture sizes and camera details read from the files, small thumbnails, albums and tags, and (only where a browser
   cannot keep folder access) copies of the photos the person picked. Nothing is uploaded. */
(function () {
  'use strict';
  var G = window.LEGallery = window.LEGallery || {};
  if (G.core) return;

  /* ---------- events ---------- */
  var subs = {};
  G.on = function (name, fn) { (subs[name] = subs[name] || []).push(fn); return function () { G.off(name, fn); }; };
  G.off = function (name, fn) { var l = subs[name]; if (!l) return; var i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); };
  G.emit = function (name, detail) {
    (subs[name] || []).slice().forEach(function (fn) { try { fn(detail); } catch (e) { setTimeout(function () { throw e; }); } });
    try { window.dispatchEvent(new CustomEvent('le-gallery:' + name, { detail: detail })); } catch (e) {}
  };

  /* ---------- the database ----------
     le-gallery, version 1. Stores:
       folders  keyPath id      { id, name, kind: 'fs'|'stored', handle?, added, synced, count, bytes, skipped }
       items    keyPath key     Item (below), index 'folder'
       thumbs   keyPath key     { key, sig, blob, tw, th, at }   sig = size + ':' + mtime of the file it was made from
       meta     keyPath key     { key, tags: [], fav: bool }     survives rename and move (the key is moved with the file)
       albums   keyPath id      { id, name, keys: [], created, cover }
       blobs    keyPath key     { key, blob }                    stored folders only: the picked photo itself
       jobs     keyPath id      bulk edit queue state, for resume
     Item: { key: '<folderId>:<path>', folder, path ('Trip/IMG_1.jpg', '/' separated), dir ('Trip' or ''), name, ext,
             type, size, mtime, w, h, taken (ms, 0 unknown), exif: { make, model, lens, iso, fnum, exp, focal, gps, orient } | null,
             bad: '' | reason }
     Never change this version without an upgrade path that keeps every record (people's albums and tags live here). */
  var DB_NAME = 'le-gallery', DB_VERSION = 1;
  var STORES = ['folders', 'items', 'thumbs', 'meta', 'albums', 'blobs', 'jobs'];
  var dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('This browser cannot keep data for the gallery.')); return; }
      var req;
      try { req = indexedDB.open(DB_NAME, DB_VERSION); } catch (e) { dbp = null; reject(new Error('This browser cannot keep data for the gallery.')); return; }
      /* Safari can leave the first open of a page unanswered: say so instead of waiting for ever (the next use asks again). */
      var slow = setTimeout(function () { dbp = null; reject(new Error('The gallery data did not open. Reload the page and try again.')); }, 10000);
      req.addEventListener('success', function () { clearTimeout(slow); });
      req.addEventListener('error', function () { clearTimeout(slow); });
      try { if (indexedDB.databases) indexedDB.databases().catch(function () {}); } catch (e) { /* only a nudge */ }
      req.onupgradeneeded = function () {
        var d = req.result;
        if (!d.objectStoreNames.contains('folders')) d.createObjectStore('folders', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('items')) d.createObjectStore('items', { keyPath: 'key' }).createIndex('folder', 'folder');
        if (!d.objectStoreNames.contains('thumbs')) d.createObjectStore('thumbs', { keyPath: 'key' });
        if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta', { keyPath: 'key' });
        if (!d.objectStoreNames.contains('albums')) d.createObjectStore('albums', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs', { keyPath: 'key' });
        if (!d.objectStoreNames.contains('jobs')) d.createObjectStore('jobs', { keyPath: 'id' });
      };
      req.onsuccess = function () {
        var d = req.result;
        /* Another tab (or Erase everything) may need the database: let go at once, reopen on next use. */
        d.onversionchange = function () { try { d.close(); } catch (e) {} dbp = null; };
        d.onclose = function () { dbp = null; };
        resolve(d);
      };
      req.onerror = function () { dbp = null; reject(req.error || new Error('Could not open the gallery data.')); };
      req.onblocked = function () { /* an older tab holds it; onsuccess follows once it lets go */ };
    });
    return dbp;
  }
  function done(req) { return new Promise(function (res, rej) { req.onsuccess = function () { res(req.result); }; req.onerror = function () { rej(req.error || new Error('The gallery data could not be read.')); }; }); }
  function txDone(t) { return new Promise(function (res, rej) { t.oncomplete = function () { res(); }; t.onabort = t.onerror = function () { rej(t.error || new Error('Gallery data was not saved.')); }; }); }
  var db = {
    open: open,
    get: function (store, key) { return open().then(function (d) { return done(d.transaction(store).objectStore(store).get(key)); }); },
    all: function (store) { return open().then(function (d) { return done(d.transaction(store).objectStore(store).getAll()); }); },
    byIndex: function (store, index, value) { return open().then(function (d) { return done(d.transaction(store).objectStore(store).index(index).getAll(value)); }); },
    put: function (store, value) { return open().then(function (d) { var t = d.transaction(store, 'readwrite'); t.objectStore(store).put(value); return txDone(t); }); },
    del: function (store, key) { return open().then(function (d) { var t = d.transaction(store, 'readwrite'); t.objectStore(store).delete(key); return txDone(t); }); },
    /* Many writes in one transaction: ops = [{ store, put: value } | { store, del: key }]. */
    batch: function (ops) {
      if (!ops.length) return Promise.resolve();
      var names = []; ops.forEach(function (o) { if (names.indexOf(o.store) < 0) names.push(o.store); });
      return open().then(function (d) {
        var t = d.transaction(names, 'readwrite');
        ops.forEach(function (o) { var s = t.objectStore(o.store); if ('put' in o) s.put(o.put); else s.delete(o.del); });
        return txDone(t);
      });
    },
    clear: function (store) { return open().then(function (d) { var t = d.transaction(store, 'readwrite'); t.objectStore(store).clear(); return txDone(t); }); },
    /* Rough bytes per store (blobs counted by size, records by their JSON), for the storage line in Settings. */
    usage: function () {
      return open().then(function (d) {
        var out = {};
        return Promise.all(STORES.map(function (s) {
          return done(d.transaction(s).objectStore(s).getAll()).then(function (rows) {
            var n = 0;
            rows.forEach(function (r) {
              if (r && r.blob && r.blob.size) n += r.blob.size + 64;
              else { try { n += JSON.stringify(r, function (k, v) { return k === 'handle' ? undefined : v; }).length; } catch (e) { n += 64; } }
            });
            out[s] = { count: rows.length, bytes: n };
          });
        })).then(function () { return out; });
      });
    },
    erase: function () {
      return new Promise(function (resolve) {
        var close = dbp ? dbp.then(function (d) { try { d.close(); } catch (e) {} }, function () {}) : Promise.resolve();
        dbp = null;
        close.then(function () { var r = indexedDB.deleteDatabase(DB_NAME); r.onsuccess = r.onerror = r.onblocked = function () { resolve(); }; });
      });
    },
    NAME: DB_NAME, STORES: STORES
  };
  G.db = db;

  /* ---------- small shared helpers ---------- */
  var IMAGE_EXT = { jpg: 'image/jpeg', jpeg: 'image/jpeg', jpe: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif',
    heic: 'image/heic', heif: 'image/heif', bmp: 'image/bmp', svg: 'image/svg+xml', tif: 'image/tiff', tiff: 'image/tiff', jxl: 'image/jxl' };
  /* Camera RAW files are listed (Open in Expert develops them) but get a placeholder tile, not a decoded thumbnail. */
  var RAW_EXT = { dng: 1, cr2: 1, cr3: 1, nef: 1, nrw: 1, arw: 1, srf: 1, sr2: 1, orf: 1, rw2: 1, raf: 1, pef: 1, srw: 1, '3fr': 1, iiq: 1, x3f: 1 };
  function ext(name) { var m = /\.([^./\\]+)$/.exec(String(name || '')); return m ? m[1].toLowerCase() : ''; }
  function typeOf(name) { var e = ext(name); return IMAGE_EXT[e] || (RAW_EXT[e] ? 'image/x-raw' : ''); }
  function isPhoto(name) { return !!typeOf(name); }
  function uid(p) { return (p || '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function itemKey(folderId, path) { return folderId + ':' + path; }
  function splitKey(key) { var i = String(key).indexOf(':'); return { folder: key.slice(0, i), path: key.slice(i + 1) }; }
  function fmtBytes(n) {
    n = +n || 0;
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
    if (n < 1024 * 1024 * 1024) return (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB';
    return (n / 1073741824).toFixed(1) + ' GB';
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  /* File names: what every file system the gallery writes to accepts. */
  var BAD_NAME = /[\\/:*?"<>|\u0000-\u001f]/;
  function validName(n) {
    n = String(n || '');
    if (!n.trim() || n === '.' || n === '..' || n.length > 200 || BAD_NAME.test(n) || /[. ]$/.test(n)) return false;
    return !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(n);
  }

  G.util = { ext: ext, typeOf: typeOf, isPhoto: isPhoto, uid: uid, itemKey: itemKey, splitKey: splitKey, fmtBytes: fmtBytes, esc: esc,
    validName: validName, IMAGE_EXT: IMAGE_EXT, RAW_EXT: RAW_EXT };

  /* What this browser can do with folders. fs: pick a folder and keep access (Chrome, Edge, Opera on desktop and Android).
     write: change files in it. Everywhere else the gallery keeps copies of picked photos in this browser and says so. */
  G.caps = function () {
    var fs = typeof window.showDirectoryPicker === 'function';
    var move = fs && typeof window.FileSystemHandle === 'function' && typeof FileSystemHandle.prototype.move === 'function';
    var dirInput = (function () { try { return 'webkitdirectory' in document.createElement('input'); } catch (e) { return false; } })();
    var worker = typeof Worker === 'function';
    var offscreen = typeof OffscreenCanvas === 'function' && typeof createImageBitmap === 'function';
    return { fs: fs, write: fs, move: move, dirInput: dirInput, worker: worker, offscreen: offscreen };
  };

  G.core = { version: 1 };
})();

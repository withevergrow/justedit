/* JustEdit projects: versioned documents, content-addressed assets, a local ledger, and design packs
   (.jepack; .leproject still opens). Everything from a file goes through the file gate, le-files.js. */
(function () {
  'use strict';

  var LE = window.LE = window.LE || {};
  var SCHEMA = 'justedit.project', OLD_SCHEMA = 'localeditor.project'; /* files saved before the rename still open */
  var VERSION = 1;
  var APP = '2.0';
  var DB_NAME = 'le-projects';
  var LIMITS = {
    pages: 50, layers: 600, text: 8000, name: 160, assets: 400, svg: 200000, points: 20000,
    history: 200, assetBytes: 80 * 1024 * 1024, totalBytes: 600 * 1024 * 1024, json: 12 * 1024 * 1024, entries: 1200
  };
  var BAD_KEYS = { __proto__: 1, constructor: 1, prototype: 1 };
  var DATA_BYTES = 16 * 1048576;   /* one data asset (LUT text) */
  var IMAGE_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'image/bmp': 'bmp' };
  var BLENDS = ['source-over', 'normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity'];
  var ADJUST_KEYS = ['brightness', 'contrast', 'saturation', 'warmth', 'temperature', 'tint', 'exposure', 'highlights', 'shadows', 'vibrance', 'sharpness', 'blur', 'vignette', 'grain', 'hue',
    'fade', 'clarity', 'splitShadowHue', 'splitShadowAmount', 'splitHighlightHue', 'splitHighlightAmount', 'splitBalance', 'black', 'white', 'gamma'];

  /* The file gate. The studio loads it first; a page that loads only this file gets it on first use (and starts now). */
  var HERE = document.currentScript && document.currentScript.src || '', gating = null;
  function gate() {
    if (LE.files) return Promise.resolve();
    return gating = gating || new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = HERE.replace(/le-project\.js.*$/, 'le-files.js');
      s.onload = function () { res(); };
      s.onerror = function () { gating = null; rej(new Error('Part of JustEdit did not load. Check your connection and try again.')); };
      document.head.appendChild(s);
    });
  }
  if (!LE.files) gate().catch(function () {});

  function now() { return Date.now(); }
  function uid(p) { return (p || 'p') + now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function tier() { return LE.device && LE.device.tier ? LE.device.tier() : 'desktop'; }
  function level() { return LE.perf && LE.perf.level ? LE.perf.level() : 'high'; }

  function fingerprint(str) {
    str = String(str || '');
    var h1 = 0x811c9dc5, h2 = 5381;
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
      h2 = ((h2 << 5) + h2 + c) >>> 0;
    }
    return h1.toString(16) + '-' + h2.toString(16) + '-' + str.length.toString(36);
  }

  /* ---------- SHA-256 ---------- */
  function hex(buf) {
    var b = new Uint8Array(buf), s = '';
    for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16);
    return s;
  }
  var K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  function sha256js(buf) {
    var bytes = new Uint8Array(buf);
    var len = bytes.length;
    var total = ((len + 9 + 63) >> 6) << 6;
    var m = new Uint8Array(total);
    m.set(bytes);
    m[len] = 0x80;
    var bits = len * 8;
    var dv = new DataView(m.buffer);
    dv.setUint32(total - 4, bits >>> 0);
    dv.setUint32(total - 8, Math.floor(bits / 4294967296));
    var h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var w = new Uint32Array(64);
    function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }
    for (var o = 0; o < total; o += 64) {
      for (var i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
      for (i = 16; i < 64; i++) {
        var s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        var s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
      for (i = 0; i < 64; i++) {
        var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        var ch = (e & f) ^ (~e & g);
        var t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        var mj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + mj) >>> 0;
        hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0;
      h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0;
    }
    var out = new Uint8Array(32);
    var odv = new DataView(out.buffer);
    for (i = 0; i < 8; i++) odv.setUint32(i * 4, h[i]);
    return hex(out.buffer);
  }
  function toBuffer(src) {
    if (src instanceof ArrayBuffer) return Promise.resolve(src);
    if (src && src.buffer instanceof ArrayBuffer && src.byteLength != null) return Promise.resolve(src.buffer.slice(src.byteOffset, src.byteOffset + src.byteLength));
    if (src && src.arrayBuffer) return src.arrayBuffer();
    return new Response(src).arrayBuffer();
  }
  function hash(src) {
    return toBuffer(src).then(function (buf) {
      if (window.crypto && crypto.subtle && crypto.subtle.digest) {
        return crypto.subtle.digest('SHA-256', buf).then(hex, function () { return sha256js(buf); });
      }
      return sha256js(buf);
    });
  }

  /* ---------- IndexedDB ---------- */
  /* Two databases.
     "le-projects" holds the designs, photos, versions and the ledger. It stays at version 1 and is opened without a
       version: builds before this one keep it open for the life of their tab and never let go when asked, so any version
       change would wait on every such tab (lists and saves would hang with no message). New stores never go in it.
     "le-project-cards" holds the small records the lists read, so a list never opens a whole design:
       cards   one per design: id, name, kind, dates, pages, width, height, bytes and the small thumbnail;
       vcards  one per saved version: id, projectId, at, label, kind, width, height, pages, bytes and its thumbnail.
     A design or version is written first and its card after; deleted first and its card after. Lists read the cards
     first and the record keys after, so a card whose record is missing really is left over (swept), and a record with
     no card (saved by an older build, or a card write that failed) gets one made from the record, written back when
     the page is idle. A card older than its record is put right when the design is opened. Older builds ignore the
     cards database, and the records keep their own thumbnail, so going back to an older build loses nothing. */
  var CARDS_DB = 'le-project-cards', CARDS_VERSION = 1;
  var CARD_STORES = { cards: 1, vcards: 1 };
  var OPEN_WAIT = 8000;
  var BLOCKED = 'JustEdit is open in another tab. Close or reload that tab, then try again.';
  function upgrade(d) {
    if (!d.objectStoreNames.contains('projects')) d.createObjectStore('projects', { keyPath: 'id' });
    if (!d.objectStoreNames.contains('assets')) d.createObjectStore('assets', { keyPath: 'id' });
    if (!d.objectStoreNames.contains('versions')) d.createObjectStore('versions', { keyPath: 'id' }).createIndex('projectId', 'projectId');
    if (!d.objectStoreNames.contains('ledger')) d.createObjectStore('ledger', { keyPath: 'seq', autoIncrement: true }).createIndex('projectId', 'projectId');
  }
  function upgradeCards(d) {
    if (!d.objectStoreNames.contains('cards')) d.createObjectStore('cards', { keyPath: 'id' });
    if (!d.objectStoreNames.contains('vcards')) d.createObjectStore('vcards', { keyPath: 'id' }).createIndex('projectId', 'projectId');
  }
  /* One connection per database, kept while the page lives. Nothing waits forever: an open that is blocked (a tab holds
     the database while it changes version) gives up after 4 s with a plain message, any other open after 8 s; lists show
     that with Try again. If the open gets through later, it is used and the lists hear "ready". */
  var conns = {};
  /* LE.safe (app.js): errors in plain words, and Blobs as bytes where the browser refuses Blobs. Pages without app.js
     (developer test pages) go without both. */
  var SAFE = LE.safe || null;
  var NOT_SAVED = 'That could not be saved on this device. Download your work to keep it.';
  var NOT_READ = 'That could not be read from this device right now. Reload the page and try again.';
  function mkErr(e, text) {
    if (SAFE) return SAFE.err(e, text);
    return e instanceof Error ? e : new Error(text || NOT_SAVED);
  }
  function factory() {
    if (SAFE) return SAFE.idb();
    try { return window.indexedDB || null; } catch (e) { return null; }
  }
  function notKept(err) { if (SAFE) SAFE.unsaved(err && err.quota ? 'full' : 'off'); }

  /* ---------- When the browser keeps nothing ----------
     No IndexedDB, or one that cannot be opened (blocked site data, some private windows, a broken profile): the same
     stores are kept in memory for the life of the page, so designs, photos, versions and the brand kit all work until
     the tab closes, and the person is told once that nothing is being saved on this device (LE.safe.unsaved, shown by
     le-pwa.js with Download). It speaks the few IndexedDB calls this file makes: get, put, delete, getAll, getAllKeys,
     index(...).getAll / getAllKeys, with requests answered in order and oncomplete after the last one. */
  var MEM_STORES = {
    'le-projects': { projects: { key: 'id' }, assets: { key: 'id' }, versions: { key: 'id' }, ledger: { key: 'seq', auto: true } },
    'le-project-cards': { cards: { key: 'id' }, vcards: { key: 'id' } }
  };
  var mems = {}, memAll = false;
  /* Why memory: 'none' (this browser keeps nothing) or 'failed' (the open was refused, so designs saved before may well
     be on the device: the lists and the notice say so, and the open is tried again until it works). */
  var memWhy = '';
  var silentAt = 0;   /* when storage last failed to answer in time: a photo opened soon after does not wait for it again */
  function memDb(defs) {
    var data = {}, seq = 0;
    Object.keys(defs).forEach(function (n) { data[n] = new Map(); });
    function request(t, fn) {
      var r = { result: undefined, error: null, onsuccess: null, onerror: null };
      t._q.push(function () { r.result = fn(); if (r.onsuccess) r.onsuccess({ target: r }); });
      return r;
    }
    var stamp = 0;
    function copy(rec) { return rec ? Object.assign({}, rec) : undefined; }
    function view(t, name, idx) {
      var m = data[name], def = defs[name];
      function rows(v) { var out = []; m.forEach(function (rec) { if (!idx || v === undefined || rec[idx] === v) out.push(rec); }); return out; }
      var o = {
        get: function (k) { return request(t, function () { return copy(m.get(k)); }); },
        getAll: function (v) { return request(t, function () { return rows(v).map(copy); }); },
        getAllKeys: function (v) { return request(t, function () { return rows(v).map(function (rec) { return rec[def.key]; }); }); }
      };
      if (idx) return o;
      o.put = function (v) { return request(t, function () { stamp++; var rec = copy(v); if (def.auto && rec[def.key] == null) rec[def.key] = ++seq; m.set(rec[def.key], rec); return rec[def.key]; }); };
      o.delete = function (k) { return request(t, function () { stamp++; m.delete(k); }); };
      o.clear = function () { return request(t, function () { stamp++; m.clear(); }); };
      o.index = function (n) { return view(t, name, n); };
      return o;
    }
    return {
      leMem: true, close: function () {},
      leRows: function (n) { var out = []; data[n].forEach(function (rec) { out.push(copy(rec)); }); return out; },
      leStamp: function () { return stamp; },
      transaction: function () {
        var t = { _q: [], error: null, oncomplete: null, onerror: null, onabort: null, objectStore: function (n) { return view(t, n); } };
        Promise.resolve().then(function () {
          try { while (t._q.length) t._q.shift()(); } catch (e) { t.error = e; if (t.onabort) t.onabort(); return; }
          if (t.oncomplete) t.oncomplete();
        });
        return t;
      }
    };
  }
  function useMem(name, why) {
    if (!mems[name]) mems[name] = memDb(MEM_STORES[name]);
    if (name === DB_NAME && !memAll) {
      memAll = true;
      memWhy = why === 'failed' ? 'failed' : 'none';
      if (SAFE) SAFE.unsaved(memWhy === 'failed' ? 'failed' : 'off');
      changed('memory');
      if (memWhy === 'failed') watch();
    }
    return mems[name];
  }
  /* ---------- The database opens after all ----------
     After a refused open the real database is asked for again: soon, then less often, when the tab is looked at again,
     and when the person presses Try again. When it opens, what was made in memory meanwhile is written to it in one
     transaction (all of it or none), the memory copy is dropped, and the lists and the notice hear about it. */
  var retryT = 0, retryN = 0, retrying = null, lastTry = 0;
  function watch() {
    clearTimeout(retryT);
    if (!memAll || memWhy !== 'failed') return;
    var wait = [4000, 12000, 30000][retryN] || 60000;
    retryN++;
    retryT = setTimeout(function () { retry().then(function (ok) { if (!ok) watch(); }); }, wait);
    if (!watch.on) {
      watch.on = true;
      var look = function () { if (memAll && memWhy === 'failed' && !document.hidden && Date.now() - lastTry > 3000) retry(); };
      document.addEventListener('visibilitychange', look);
      window.addEventListener('focus', look);
    }
  }
  function openReal(f, name, version, up) {
    return new Promise(function (res, rej) {
      var done = false, req;
      var t = setTimeout(function () { if (!done) { done = true; rej(new Error(NOT_READ)); } }, 5000);
      try { req = version ? f.open(name, version) : f.open(name); } catch (e) { clearTimeout(t); done = true; rej(mkErr(e, NOT_READ)); return; }
      req.onupgradeneeded = function () { up(req.result); };
      req.onsuccess = function () { clearTimeout(t); if (done) { try { req.result.close(); } catch (e) {} return; } done = true; res(req.result); };
      req.onerror = function (e) { try { if (e && e.preventDefault) e.preventDefault(); } catch (x) {} clearTimeout(t); if (!done) { done = true; rej(mkErr(req.error, NOT_READ)); } };
      req.onblocked = function () { /* the timer answers */ };
    });
  }
  function moveIn(d, round) {
    var m = mems[DB_NAME];
    if (!m) return Promise.resolve();
    var at = m.leStamp(), names = ['projects', 'versions', 'assets', 'ledger'], rows = {}, n = 0;
    names.forEach(function (s) { rows[s] = m.leRows(s); n += rows[s].length; });
    rows.ledger.forEach(function (r) { delete r.seq; });   /* the device gives its own numbers */
    if (!n) return Promise.resolve();
    /* One transaction, with a limit: Safari can leave one unanswered (neither done nor aborted) when a Blob in it is refused. */
    function go(set, only) {
      return new Promise(function (res, rej) {
        var t, last = null, over = false;
        function no(e) { if (over) return; over = true; clearTimeout(limit); var x = mkErr(e, NOT_SAVED); if (!e) x.storage = true; rej(x); }
        var limit = setTimeout(function () { try { t.abort(); } catch (x) {} no(last); }, only ? 6000 : 20000);
        try { t = d.transaction(only || names, 'readwrite'); (only || names).forEach(function (s) { var os = t.objectStore(s); set[s].forEach(function (r) { os.put(r); }); }); } catch (e) { try { if (t) t.abort(); } catch (x) {} no(e); return; }
        t.oncomplete = function () { if (over) return; over = true; clearTimeout(limit); res(); };
        t.onerror = function (e) { last = (e && e.target && e.target.error) || t.error || last; };
        t.onabort = function () { no(t.error || last); };
      });
    }
    /* Does this browser keep a Blob? Asked with one record alone (a refusal of a lone write is always answered), before
       the Blobs go in beside everything else. The record is one of those being written anyway. */
    function ask() {
      if (!SAFE || refuse) return Promise.resolve();
      var one = null;
      ['assets', 'projects', 'versions'].some(function (s) { return rows[s].some(function (r) { if (holdsBlob(r)) { one = {}; one[s] = [r]; one.store = s; return true; } return false; }); });
      if (!one) return Promise.resolve();
      return go(one, [one.store]).catch(function (err) {
        if (!err || !err.storage || err.quota) throw err;
        refuse = true; if (SAFE._refuse) SAFE._refuse();
      });
    }
    function packed() {
      var out = {};
      return Promise.all(names.map(function (s) { return Promise.all(rows[s].map(packRec)).then(function (r) { out[s] = r; }); })).then(function () { return out; });
    }
    var done = ask().then(function () { return SAFE && refuse ? packed().then(function (set) { return go(set); }) : go(rows); });
    /* Something was saved in memory while this was being written: once more, so it is not left behind. */
    return done.then(function () { if (mems[DB_NAME] === m && m.leStamp() !== at && (round || 0) < 4) return moveIn(d, (round || 0) + 1); });
  }
  function retry() {
    if (!memAll) return Promise.resolve(true);
    if (memWhy !== 'failed') return Promise.resolve(false);
    if (retrying) return retrying;
    var f = factory();
    if (!f) return Promise.resolve(false);
    lastTry = Date.now();
    var mine = retrying = openReal(f, DB_NAME, 0, upgrade).then(function (d) {
      return moveIn(d).then(function () {
        var p = Promise.resolve(d), cards = conns[CARDS_DB];
        d.onversionchange = function () { d.close(); if (conns[DB_NAME] === p) conns[DB_NAME] = null; };
        d.onclose = function () { if (conns[DB_NAME] === p) conns[DB_NAME] = null; };
        conns[DB_NAME] = p;
        conns[CARDS_DB] = null;
        if (cards) cards.then(function (c) { if (c && !c.leMem) { try { c.close(); } catch (e) {} } }, function () {});
        mems = {};
        memAll = false; memWhy = ''; retryN = 0; silentAt = 0;
        clearTimeout(retryT);
        if (SAFE) SAFE.unsaved('back');
        changed('ready');
        return true;
      }, function (err) { try { d.close(); } catch (e) {} if (err && err.quota) notKept(err); return false; });
    }, function () { return false; }).then(function (ok) { if (retrying === mine) retrying = null; return ok; });
    return mine;
  }
  function connect(name, version, up) {
    if (conns[name]) return conns[name];
    var mine = conns[name] = new Promise(function (res, rej) {
      var f = factory();
      if (!f) { res(useMem(name)); return; }
      var done = false, blocked = false, waiting = 0, timer, again;
      function stop() { clearTimeout(timer); clearTimeout(again); }
      function give(err) { if (done) return; done = true; stop(); if (conns[name] === mine) conns[name] = null; rej(err); }
      function mem(why) { if (done) return; done = true; stop(); res(useMem(name, why)); }
      timer = setTimeout(function () { if (!done) silentAt = Date.now(); give(new Error(blocked ? BLOCKED : 'Your designs could not be read right now. They are still on this device.')); }, OPEN_WAIT);
      function ask() {
        var req;
        try { req = version ? f.open(name, version) : f.open(name); } catch (e) { mem(); return; }
        waiting++;
        req.onupgradeneeded = function () { up(req.result); };
        req.onblocked = function () {
          blocked = true;
          changed('blocked');
          clearTimeout(timer);
          timer = setTimeout(function () { give(new Error(BLOCKED)); }, 4000);
        };
        req.onsuccess = function () {
          var d = req.result, p = mine;
          if (done) {
            if (conns[name]) { d.close(); return; }
            p = conns[name] = Promise.resolve(d);
          }
          /* Another tab changing the version, or "Erase everything": let go at once, open again on next use. */
          d.onversionchange = function () { d.close(); if (conns[name] === p) conns[name] = null; };
          d.onclose = function () { if (conns[name] === p) conns[name] = null; };
          silentAt = 0;
          if (!done) { done = true; stop(); res(d); }
          if (blocked) changed('ready');
        };
        /* The browser will not open it (site data blocked, a private window, a damaged profile): work in memory. */
        req.onerror = function (e) { try { if (e && e.preventDefault) e.preventDefault(); } catch (x) {} if (--waiting > 0) return; var en = req.error && req.error.name; mem(en === 'SecurityError' || en === 'InvalidStateError' ? 'none' : 'failed'); };
      }
      /* Safari can leave the first open of a page unanswered. Asking the factory for its list wakes it; if the open is
         still silent after 1.5 s it is asked once more (the first connection to arrive is used, the other closed). */
      try { if (f.databases) { var woke = f.databases(); if (woke && woke.catch) woke.catch(function () {}); } } catch (e) { /* only a nudge */ }
      again = setTimeout(function () { if (!done && !blocked) ask(); }, 1500);
      ask();
    });
    return mine;
  }
  function db(store) {
    var main = connect(DB_NAME, 0, upgrade);
    if (!CARD_STORES[store]) return main;
    var cards = connect(CARDS_DB, CARDS_VERSION, upgradeCards);
    cards.catch(function () {});
    /* Designs held in memory keep their cards in memory too (a card on the device for a design that is not would be swept). */
    return main.then(function (d) { return d.leMem ? useMem(CARDS_DB) : cards; }, function () { return cards; });
  }
  /* One transaction. A request that fails is never lost and never answers with nothing: the promise rejects with an
     Error in plain words. A connection the browser closed behind our back is opened again, once. */
  function within(store, stores, mode, fn, again) {
    return db(store).then(function (d) {
      return new Promise(function (res, rej) {
        var t, out = {}, last = null;
        try { t = d.transaction(stores, mode); } catch (e) {
          if (!again && e && e.name === 'InvalidStateError') {
            Object.keys(conns).forEach(function (k) { conns[k] = null; });
            res(within(store, stores, mode, fn, true));
          } else rej(mkErr(e, mode === 'readonly' ? NOT_READ : NOT_SAVED));
          return;
        }
        try { fn(t, out); } catch (e) { try { t.abort(); } catch (x) {} rej(mkErr(e, mode === 'readonly' ? NOT_READ : NOT_SAVED)); return; }
        /* A failed request aborts its transaction. Safari can report the failure and then never send the abort (a refused
           Blob beside other writes): the transaction is then aborted by hand, and answered here if it still says nothing. */
        var stuck = 0;
        t.oncomplete = function () { clearTimeout(stuck); res(out.v); };
        t.onerror = function (e) {
          last = (e && e.target && e.target.error) || t.error || last;
          if (!stuck) stuck = setTimeout(function () { try { t.abort(); } catch (x) {} rej(mkErr(t.error || last, mode === 'readonly' ? NOT_READ : NOT_SAVED)); }, 2500);
        };
        t.onabort = function () { clearTimeout(stuck); rej(mkErr(t.error || last, mode === 'readonly' ? NOT_READ : NOT_SAVED)); };
      });
    });
  }
  function run(store, mode, fn) {
    return within(store, store, mode, function (t, out) {
      var r = fn(t.objectStore(store));
      if (r) r.onsuccess = function () { out.v = r.result; };
    });
  }
  /* One transaction over several stores of one database: fn(t, out) queues the requests; the promise gives out.v once it commits. */
  function txn(stores, mode, fn) { return within(Array.isArray(stores) ? stores[0] : stores, stores, mode, fn); }

  /* ---------- Pictures as bytes where Blobs are refused ----------
     Safari private windows (and other short-lived profiles) refuse to keep a Blob: "Error preparing Blob/File data to be
     stored in object store". A record's pictures (blob, thumb) are then written as { leKind: 'bytes', type, buf } and
     read back as Blobs, so nothing above this notices. Records written with Blobs are never touched, and a browser that
     takes Blobs never writes the byte form. */
  var refuse = false, twins = typeof WeakMap === 'function' ? new WeakMap() : null;
  function isBlob(v) { return typeof Blob !== 'undefined' && v instanceof Blob; }
  function blobOf(v) {
    if (!SAFE || !SAFE.isPacked(v)) return v;
    var b = SAFE.unpack(v);
    if (twins) twins.set(b, v);
    return b;
  }
  function un(rec) {
    if (rec && typeof rec === 'object') {
      if (rec.blob && !isBlob(rec.blob)) rec.blob = blobOf(rec.blob);
      if (rec.thumb && !isBlob(rec.thumb)) rec.thumb = blobOf(rec.thumb);
    }
    return rec;
  }
  function holdsBlob(v) { return !!v && (isBlob(v.blob) || isBlob(v.thumb)); }
  function packRec(v) {
    var o = Object.assign({}, v);
    return Promise.all(['blob', 'thumb'].map(function (k) {
      if (!isBlob(o[k])) return null;
      var known = twins && twins.get(o[k]);
      if (known) { o[k] = known; return null; }
      return SAFE.pack(o[k]).then(function (b) { o[k] = b; });
    })).then(function () { return o; });
  }
  /* Inside a transaction (no waiting allowed): a picture read from the store goes back in the form it came in. */
  function asStored(v) {
    if (!twins || !holdsBlob(v)) return v;   /* also before a refusal is seen on this page: a card of a stored picture */
    var o = Object.assign({}, v);
    ['blob', 'thumb'].forEach(function (k) { var known = isBlob(o[k]) && twins.get(o[k]); if (known) o[k] = known; });
    return o;
  }
  function write(store, value) { return run(store, 'readwrite', function (s) { return s.put(value); }); }
  function get(store, key) { return run(store, 'readonly', function (s) { return s.get(key); }).then(un); }
  function put(store, value) {
    if (!SAFE || !holdsBlob(value)) return write(store, value);
    if (refuse) return packRec(value).then(function (v) { return write(store, v); });
    return write(store, value).catch(function (err) {
      /* Only a refusal by the browser is tried again as bytes: not a full device, and not storage that did not answer. */
      if (!err || !err.storage || err.quota) throw err;
      return packRec(value).then(function (v) { return write(store, v); }).then(function (r) { refuse = true; if (SAFE._refuse) SAFE._refuse(); return r; });
    });
  }
  function del(store, key) { return run(store, 'readwrite', function (s) { return s.delete(key); }); }
  function all(store) { return run(store, 'readonly', function (s) { return s.getAll(); }).then(function (rows) { (rows || []).forEach(un); return rows; }); }
  function byProject(store, id) { return run(store, 'readonly', function (s) { return s.index('projectId').getAll(id); }).then(function (rows) { (rows || []).forEach(un); return rows; }); }
  function dropAll(store, keys) { return txn(store, 'readwrite', function (t) { var s = t.objectStore(store); keys.forEach(function (k) { s.delete(k); }); }); }

  function log(type, projectId, detail) {
    return put('ledger', { type: type, projectId: projectId || null, at: now(), detail: detail || null }).catch(function () {});
  }

  /* ---------- Schema ---------- */
  function blankPage(w, h, bg) {
    return { v: 1, width: Math.max(1, Math.round(num(w, 1080))), height: Math.max(1, Math.round(num(h, 1080))), background: bg || { type: 'color', color: '#ffffff' }, layers: [] };
  }
  function create(opts) {
    opts = opts || {};
    var t = now();
    return {
      schema: SCHEMA, v: VERSION, id: uid('d'), name: String(opts.name || 'Untitled design').slice(0, LIMITS.name),
      kind: opts.kind || 'design', createdAt: t, updatedAt: t,
      pages: opts.pages || [blankPage(opts.width, opts.height, opts.background)], activePage: 0,
      assets: opts.assets || {}, sizeHistory: [], meta: { app: APP, tier: tier(), studio: opts.studio || {} }
    };
  }
  function assetIds(project) {
    var ids = {};
    Object.keys((project && project.assets) || {}).forEach(function (k) { ids[k] = 1; });
    function scan(doc) {
      if (!doc) return;
      if (doc.background && doc.background.src) ids[doc.background.src] = 1;
      (doc.layers || []).forEach(function (l) {
        if (l.type === 'image' && l.src) ids[l.src] = 1;
        if (l.cutout && l.cutout.asset) ids[l.cutout.asset] = 1;   /* cut-out masks */
        if (l.cutout && l.cutout.base) ids[l.cutout.base] = 1;   /* the model's full mask behind a subject choice */
        if (l.art && l.art.orig) ids[l.art.orig] = 1;   /* the photo a piece of art was drawn from */
        if (LE.Scene && LE.Scene.expertAssets) LE.Scene.expertAssets(l).forEach(function (id) { ids[id] = 1; });   /* masks, retouch overlays, maps, LUTs */
      });
      Object.keys(doc.values || {}).forEach(function (k) { if (typeof doc.values[k] === 'string') ids[doc.values[k]] = 1; });   /* photos filled into template fields */
    }
    ((project && project.pages) || []).forEach(scan);
    return Object.keys(ids).filter(function (k) { return /^[a-f0-9]{64}$/.test(k); });
  }

  /* ---------- Projects ---------- */
  /* Designs deleted in this page session. An editor can still hold a deleted design (a debounced autosave, or one
     already waiting on its thumbnail); its late write must not bring the design back. Import revives on purpose. */
  var removed = {};
  /* Lists (Your designs, the home row, search) hear about changes here: window event "le-designs", detail { type, id }. */
  function changed(type, id) {
    try { window.dispatchEvent(new CustomEvent('le-designs', { detail: { type: type, id: id || null } })); } catch (e) { /* old browsers: lists refresh on their own */ }
  }
  /* The card a list shows for a design record (the record keeps its own thumbnail too). */
  function cardOf(rec, thumb) {
    return {
      id: rec.id, name: rec.name, kind: rec.kind, createdAt: rec.createdAt, updatedAt: rec.updatedAt,
      pages: rec.pages, width: rec.width, height: rec.height, bytes: rec.bytes, thumb: thumb || rec.thumb || null
    };
  }
  function slim(c) {
    return { id: c.id, name: c.name, kind: c.kind, createdAt: c.createdAt, updatedAt: c.updatedAt, pages: c.pages, width: c.width, height: c.height, bytes: c.bytes, thumb: blobOf(c.thumb) || null };
  }
  /* A design's thumbnail: from its card (small), else from its record. */
  function thumbOf(id) {
    return get('cards', id).catch(function () { return null; }).then(function (c) {
      if (c && c.thumb) return c.thumb;
      return get('projects', id).then(function (old) { return old ? old.thumb || null : null; });
    }).catch(function () { return null; });
  }
  function save(project, opts) {
    opts = opts || {};
    if (!project || !project.id) return Promise.reject(new Error('No project to save.'));
    var id = project.id;
    if (opts.revive) delete removed[id];
    if (removed[id]) return Promise.resolve(null);
    project.updatedAt = now();
    var json = JSON.stringify(project);
    var page = project.pages && project.pages[project.activePage || 0];
    var rec = {
      id: id, name: project.name, kind: project.kind, createdAt: project.createdAt, updatedAt: project.updatedAt,
      pages: (project.pages || []).length, width: page ? page.width : 0, height: page ? page.height : 0,
      bytes: json.length, doc: JSON.parse(json), thumb: null
    };
    var keep = opts.thumb ? Promise.resolve(opts.thumb) : thumbOf(id);
    return keep.then(function (thumb) {
      if (removed[id]) return null;
      rec.thumb = thumb || null;
      /* The design first. Its card after: if that write fails the design is still saved, and its card is made again. */
      return put('projects', rec).then(function () {
        if (removed[id]) return rec;
        delete pending.cards[id];   /* a card still waiting to be written is older than this one */
        return put('cards', cardOf(rec, rec.thumb)).catch(function (err) { try { console.warn('Design card not written', err); } catch (e) {} }).then(function () { return rec; });
      });
    }).then(function (r) {
      if (r === null) return null;
      if (opts.created) log('created', id, { name: project.name });
      changed(opts.created ? 'created' : 'saved', id);
      keepHeld();
      return rec;
    }, function (err) { notKept(err); throw err; });
  }
  /* Every design as a small card, newest first. Reads the cards store only: no design and no photo is opened. */
  function list() {
    return designCards().then(function (rows) {
      var out = (rows || []).filter(function (c) { return !removed[c.id]; }).map(slim).sort(function (a, b) { return b.updatedAt - a.updatedAt; });
      remember(out.length);
      return out;
    });
  }
  /* How many designs the last list found (localStorage): lists draw their final layout before the cards arrive. */
  var COUNT_KEY = 'le-studio-designs-n';
  function remember(n) { try { if (localStorage.getItem(COUNT_KEY) !== String(n)) localStorage.setItem(COUNT_KEY, String(n)); } catch (e) { /* private mode: lists start from a skeleton */ } }
  function knownCount() { try { return Math.max(0, parseInt(localStorage.getItem(COUNT_KEY), 10) || 0); } catch (e) { return 0; } }
  /* Designs whose name has every word of q (any order, any case), newest first. From the cards only. */
  function search(q) {
    var ws = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
    return list().then(function (rows) {
      if (!ws.length) return rows;
      return rows.filter(function (r) { var n = String(r.name || '').toLowerCase(); return ws.every(function (w) { return n.indexOf(w) >= 0; }); });
    });
  }
  /* Replaces a design's list picture only (record and card): the design, its date and its place in the lists stay. */
  function setThumb(id, thumb) {
    if (!id || !thumb || removed[id]) return Promise.resolve(false);
    return get('projects', id).then(function (rec) {
      if (!rec || removed[id]) return false;
      rec.thumb = thumb;
      return put('projects', rec).then(function () { return get('cards', id).catch(function () { return null; }); }).then(function (c) {
        c = c || cardOf(rec);
        c.thumb = thumb;
        delete pending.cards[id];
        return put('cards', c).catch(function () {});
      }).then(function () { changed('saved', id); return true; });
    });
  }
  function cardById(id) { return get('cards', id).then(function (c) { return c ? slim(c) : null; }); }
  function open(id) {
    return get('projects', id).then(function (rec) {
      if (!rec) { var err = new Error('That design is no longer on this device.'); err.gone = true; throw err; }
      log('opened', id);
      touchAssets(assetIds(rec.doc));
      heal(rec);
      return clone(rec.doc);
    });
  }
  /* A card older than its record (saved by an older build, or a card write that failed) is put right, when idle, once
     the design is opened. Only an older card is replaced: a save made since has written a newer one. */
  function heal(rec) {
    later(function () {
      if (removed[rec.id]) return;
      txn('cards', 'readwrite', function (t, out) {
        var s = t.objectStore('cards');
        s.get(rec.id).onsuccess = function (e) {
          var c = e.target.result;
          if (c && (c.updatedAt || 0) >= (rec.updatedAt || 0)) return;
          s.put(asStored(cardOf(rec, rec.thumb || (c && c.thumb))));
          out.v = true;
        };
      }).then(function (fixed) { if (fixed) { delete pending.cards[rec.id]; changed('saved', rec.id); } }, function () {});
    });
  }
  /* "Last used" for the photos a design uses (storage clean-up keeps recent ones): one write, once the page is idle. */
  function touchAssets(ids) {
    if (!ids.length) return;
    later(function () {
      var t = now();
      txn('assets', 'readwrite', function (tx) {
        var s = tx.objectStore('assets');
        ids.forEach(function (aid) { s.get(aid).onsuccess = function (e) { var a = e.target.result; if (a && t - (a.lastUsed || 0) > 60000) { a.lastUsed = t; s.put(a); } }; });
      }).catch(function () {});
    });
  }
  function rename(id, name) {
    var nm = String(name || 'Untitled design').slice(0, LIMITS.name);
    var rec = null;
    return txn('projects', 'readwrite', function (t, out) {
      var ps = t.objectStore('projects');
      ps.get(id).onsuccess = function (e) {
        rec = e.target.result;
        if (!rec) return;
        rec.name = rec.doc.name = nm;
        ps.put(rec);
        out.v = nm;
      };
    }).then(function (v) {
      if (v == null) return null;
      if (pending.cards[id]) pending.cards[id].name = nm;
      if (removed[id]) return v;
      /* The card is renamed, or made now if it has none yet (a card still being made from the old record must not win). */
      return txn('cards', 'readwrite', function (t) {
        var cs = t.objectStore('cards');
        cs.get(id).onsuccess = function (e) { var c = e.target.result || cardOf(rec, pending.cards[id] && pending.cards[id].thumb); c.name = nm; cs.put(asStored(c)); };
      }).catch(function () {}).then(function () { return v; });
    }).then(function (v) {
      if (v == null) return null;
      changed('renamed', id);
      return v;
    });
  }
  function duplicate(id) {
    return Promise.all([get('projects', id), thumbOf(id)]).then(function (r) {
      var rec = r[0];
      if (!rec) throw new Error('Design not found.');
      var doc = clone(rec.doc);
      doc.id = uid('d');
      doc.name = (doc.name || 'Design') + ' copy';
      doc.createdAt = now();
      return save(doc, { thumb: r[1] }).then(function () {
        log('created', doc.id, { from: id });
        return doc;
      });
    });
  }
  /* The design and its versions go first, then their cards. Photos no other design uses are cleared after, when the
     page is idle, or before this resolves with { gc: true } (the storage manager measures again straight after). */
  function remove(id, opts) {
    opts = opts || {};
    if (id) removed[id] = true;
    delete pending.cards[id];
    Object.keys(pending.vcards).forEach(function (k) { if (pending.vcards[k].projectId === id) delete pending.vcards[k]; });
    function drop(one, many) {
      return function (t) {
        t.objectStore(one).delete(id);
        var s = t.objectStore(many);
        s.index('projectId').getAllKeys(id).onsuccess = function (e) { (e.target.result || []).forEach(function (k) { s.delete(k); }); };
      };
    }
    return txn(['projects', 'versions'], 'readwrite', drop('projects', 'versions')).then(function () {
      return txn(['cards', 'vcards'], 'readwrite', drop('cards', 'vcards')).catch(function () {});   /* cards left behind are swept by the next list */
    }).then(function () {
      log('deleted', id);
      changed('deleted', id);
      if (opts.gc) return gc().catch(function () {}).then(function () { changed('gc', id); return true; });
      later(function () { gc().then(function () { changed('gc', id); }, function () {}); });
      return true;
    });
  }

  /* ---------- Cards stay in step with the records ---------- */
  /* Each list compares keys only (cheap) with the cards it reads. A record with no card (saved before the cards existed,
     or by an older tab) is read once, its card is made in memory and the list returns at once; the cards are written to the
     store afterwards, a few per transaction while the page is idle (writing their thumbnails is the slow part). Until
     then lists use the cards held in memory. A card a save wrote in the meantime is newer and is kept; a card whose
     record is gone (deleted elsewhere) is dropped. Design and version records are only read, never changed, by this. */
  var CHUNK = 16, pending = { cards: {}, vcards: {} }, writing = {};
  function later(fn) {
    if (window.requestIdleCallback) requestIdleCallback(function () { fn(); }, { timeout: 1500 });
    else setTimeout(fn, 60);
  }
  function vcardOf(v, json) {
    var doc = v.doc || {}, page = doc.pages && doc.pages[doc.activePage || 0];
    return {
      id: v.id, projectId: v.projectId, at: v.at, label: v.label || '', kind: v.kind, pages: (doc.pages || []).length,
      width: page ? page.width : 0, height: page ? page.height : 0, bytes: json != null ? json.length : JSON.stringify(doc).length, thumb: v.thumb || null
    };
  }
  function slimV(c) {
    return { id: c.id, projectId: c.projectId, at: c.at, label: c.label || '', kind: c.kind, pages: c.pages, width: c.width, height: c.height, bytes: c.bytes, thumb: blobOf(c.thumb) || null };
  }
  /* The cards, then the keys of their records (in that order: see the note at the top). pid limits both to one design's
     versions. If the cards database cannot be opened the cards come back empty: every card is then made from its record
     (the slow way, but the list still shows). */
  var cardsDown = false;
  function snapshotOf(store, cardStore, pid) {
    db(store).catch(function () {});   /* both databases open at once on the first list */
    return txn(cardStore, 'readonly', function (t, out) {
      var s = t.objectStore(cardStore);
      (pid ? s.index('projectId').getAll(pid) : s.getAll()).onsuccess = function (e) { out.v = e.target.result || []; };
    }).then(function (cards) { cardsDown = false; return cards || []; }, function () { cardsDown = true; return []; }).then(function (cards) {
      return txn(store, 'readonly', function (t, out) {
        var s = t.objectStore(store);
        (pid ? s.index('projectId').getAllKeys(pid) : s.getAllKeys()).onsuccess = function (e) { out.v = e.target.result || []; };
      }).then(function (keys) { return { keys: keys || [], cards: cards }; });
    });
  }
  /* Reads the records with no card (one transaction) and makes their cards in memory. */
  function readMissing(store, ids, make) {
    return txn(store, 'readonly', function (t, out) {
      var s = t.objectStore(store), got = out.v = [];
      ids.forEach(function (k) { s.get(k).onsuccess = function (e) { if (e.target.result) got.push(make(e.target.result)); }; });
    });
  }
  /* Writes the cards held in memory, CHUNK per transaction, one transaction per idle moment. */
  function writeBack(cardStore) {
    if (writing[cardStore]) return writing[cardStore];
    if (cardsDown) return Promise.resolve();
    var p = writing[cardStore] = new Promise(function (res) {
      function step() {
        var ids = Object.keys(pending[cardStore]).slice(0, CHUNK);
        if (!ids.length) { delete writing[cardStore]; res(); return; }
        txn(cardStore, 'readwrite', function (t) {
          var s = t.objectStore(cardStore);
          ids.forEach(function (k) {
            var c = pending[cardStore][k];
            s.get(k).onsuccess = function (e) { if (!e.target.result && !(cardStore === 'cards' && removed[k])) s.put(asStored(c)); };
          });
        }).then(function () {
          ids.forEach(function (k) { delete pending[cardStore][k]; });
          later(step);
        }, function () { delete writing[cardStore]; res(); });   /* storage full or closed: the cards are made again next time */
      }
      later(step);
    });
    return p;
  }
  function sweep(cardStore, ids) {
    if (!ids.length || cardsDown) return Promise.resolve();
    return txn(cardStore, 'readwrite', function (t) { var s = t.objectStore(cardStore); ids.forEach(function (k) { s.delete(k); }); }).catch(function () {});
  }
  /* The cards of a store (or of one design's versions), complete. */
  function cardsOf(store, cardStore, pid, make) {
    return snapshotOf(store, cardStore, pid).then(function (r) {
      var have = {}, want = {}, held = pending[cardStore];
      r.cards.forEach(function (c) { have[c.id] = 1; });
      r.keys.forEach(function (k) { want[k] = 1; });
      var stale = r.cards.filter(function (c) { return !want[c.id]; }).map(function (c) { return c.id; });
      var add = r.keys.filter(function (k) { return !have[k]; });
      var cards = r.cards.filter(function (c) { return want[c.id]; });
      if (stale.length) sweep(cardStore, stale);
      if (!add.length) return cards;
      var need = add.filter(function (k) { return !held[k]; });
      return (need.length ? readMissing(store, need, make) : Promise.resolve([])).then(function (made) {
        made.forEach(function (c) { held[c.id] = c; });
        writeBack(cardStore);
        return cards.concat(add.map(function (k) { return held[k]; }).filter(Boolean));
      });
    });
  }
  function designCards() { return cardsOf('projects', 'cards', null, function (rec) { return cardOf(rec); }); }
  function versionCards(pid) { return cardsOf('versions', 'vcards', pid || null, function (v) { return vcardOf(v); }); }
  /* Makes and stores every missing card now (tests; lists do it on their own). */
  function migrate() {
    return Promise.all([designCards(), versionCards()]).then(function (r) {
      return Promise.all([writeBack('cards'), writeBack('vcards')]).then(function () { return { designs: r[0].length, versions: r[1].length }; });
    });
  }

  /* ---------- Assets ---------- */
  /* Photos the device would not take (no room, storage that does not answer, a browser that keeps nothing): they stay
     in memory for this page, so the photo still opens and can be edited and downloaded, and the person is told once that
     it is not saved here. Each is offered to the store again after the next save that works. */
  var held = {};
  function hold(rec, err) {
    held[rec.id] = rec;
    try { console.warn('Photo kept in memory only', err); } catch (e) {}
    notKept(err);
    return meta(rec);
  }
  function keepHeld() {
    var ids = Object.keys(held);
    if (!ids.length) return;
    later(function () {
      ids.reduce(function (p, id) {
        return p.then(function () { return held[id] ? put('assets', held[id]).then(function () { delete held[id]; }) : null; });
      }, Promise.resolve()).catch(function () {});
    });
  }
  /* Tells every list of photos on the page (window event "le-photos", detail { id } or { removed }) that it changed. */
  function photosTold(detail) { try { window.dispatchEvent(new CustomEvent('le-photos', { detail: detail })); } catch (e) { /* no page */ } }
  function putAsset(info) {
    return keepAsset(info).then(function (m) { if (m && /^image\//.test(m.type || '')) photosTold({ id: m.id }); return m; });
  }
  function keepAsset(info) {
    var blob = info.blob;
    return hash(blob).then(function (id) {
      if (held[id]) { held[id].lastUsed = now(); return meta(held[id]); }
      var quiet = function () { return Date.now() - silentAt < 60000; };
      return (quiet() ? Promise.resolve(null) : get('assets', id).catch(function () { return null; })).then(function (old) {
        var t = now();
        var source = cleanSource(info.source);
        if (old) {
          old.lastUsed = t;
          if (!old.thumb && info.thumb) old.thumb = info.thumb;
          if (source) old.source = source;
          return put('assets', old).then(function () { return meta(old); }, function () { return meta(old); });
        }
        var rec = {
          id: id, blob: blob, type: blob.type || info.type || 'image/png', name: String(info.name || 'image').slice(0, LIMITS.name),
          width: Math.round(num(info.width, 0)), height: Math.round(num(info.height, 0)), bytes: blob.size,
          thumb: info.thumb || null, createdAt: t, lastUsed: t, refs: 0
        };
        if (source) rec.source = source;
        if (quiet()) return hold(rec, null);
        return put('assets', rec).then(function () { return meta(rec); }, function (err) { return hold(rec, err); });
      });
    });
  }
  function meta(rec) {
    var m = { id: rec.id, type: rec.type, name: rec.name, width: rec.width, height: rec.height, bytes: rec.bytes, original: true };
    var source = cleanSource(rec.source);
    if (source) m.source = source;
    return m;
  }
  function getAsset(id) { return held[id] ? Promise.resolve(held[id].blob) : get('assets', id).then(function (r) { return r ? r.blob : null; }); }
  function assetRecord(id) { return held[id] ? Promise.resolve(Object.assign({}, held[id])) : get('assets', id); }
  function assets() {
    var mine = Object.keys(held);
    return all('assets').then(null, function (err) { if (mine.length) return []; throw err; }).then(function (rows) {
      rows = rows || [];
      var have = {};
      rows.forEach(function (r) { have[r.id] = 1; });
      mine.forEach(function (id) { if (held[id] && !have[id]) rows.push(held[id]); });
      return rows.map(function (r) {
        var m = meta(r);
        m.thumb = r.thumb || null;
        m.lastUsed = r.lastUsed;
        m.refs = r.refs || 0;
        return m;
      }).sort(function (a, b) { return b.lastUsed - a.lastUsed; });
    });
  }

  /* ---------- Versions ---------- */
  /* Automatic versions kept per design: the person's setting (storage manager, via setKeepCount) when given,
     else a default from the performance level. Named versions are never pruned. */
  var keepOverride = null;
  function keepCount() {
    if (keepOverride != null) return keepOverride;
    var l = level();
    return l === 'high' ? 30 : l === 'mid' ? 20 : 10;
  }
  function setKeepCount(n) {
    if (n == null) { keepOverride = null; return keepCount(); }
    var v = Math.round(Number(n));
    if (!isFinite(v)) return keepCount();
    keepOverride = Math.max(1, Math.min(200, v));
    return keepOverride;
  }
  function snapshot(id, label, opts) {
    opts = opts || {};
    if (removed[id]) return Promise.resolve(null);
    var source = opts.project ? Promise.resolve({ doc: opts.project, thumb: opts.thumb || null }) : Promise.all([get('projects', id), thumbOf(id)]).then(function (r) {
      return r[0] ? { doc: r[0].doc, thumb: opts.thumb || r[1] } : null;
    });
    return source.then(function (rec) {
      if (!rec) throw new Error('Save the design first.');
      var json = JSON.stringify(rec.doc);
      /* The thumbnail is kept on the version's card (vcards), which the history list reads; the version holds the design. */
      var v = {
        id: uid('v'), projectId: id, at: now(), label: label ? String(label).slice(0, 80) : '',
        kind: label ? 'checkpoint' : 'auto', doc: JSON.parse(json), thumb: null
      };
      var vc = vcardOf(v, json);
      vc.thumb = rec.thumb || null;
      /* The version first, its card after (a version whose card is missing gets one, without a picture, from the list). */
      return put('versions', v).then(function () {
        return removed[id] ? null : put('vcards', vc).catch(function () {});
      }).then(function () {
        log(label ? 'checkpoint' : 'autosaved', id, label ? { label: v.label } : null);
        return prune(id);
      }).then(function () { changed('version', id); return { id: v.id, at: v.at, label: v.label, kind: v.kind }; });
    });
  }
  /* Drops the oldest automatic versions past keepCount(), deciding from the version cards (no design is read). */
  function prune(id) {
    return versionCards(id).then(function (vs) {
      var autos = (vs || []).filter(function (v) { return v.kind === 'auto'; }).sort(function (a, b) { return b.at - a.at; });
      var extra = autos.slice(keepCount()).map(function (v) { return v.id; });
      if (!extra.length) return null;
      extra.forEach(function (k) { delete pending.vcards[k]; });
      return dropAll('versions', extra).then(function () { return dropAll('vcards', extra).catch(function () {}); });
    });
  }
  /* Whole versions, newest first (each holds a full design; the history list uses versionList). */
  function versions(id) {
    return Promise.all([byProject('versions', id), versionCards(id)]).then(function (r) {
      var thumbs = {};
      r[1].forEach(function (c) { thumbs[c.id] = blobOf(c.thumb); });
      return (r[0] || []).map(function (v) { if (!v.thumb && thumbs[v.id]) v.thumb = thumbs[v.id]; return v; }).sort(function (a, b) { return b.at - a.at; });
    });
  }
  /* The history list: one small card per version (id, at, label, kind, width, height, pages, bytes, thumb), newest first. */
  function versionList(id) {
    return versionCards(id).then(function (rows) { return rows.map(slimV).sort(function (a, b) { return b.at - a.at; }); });
  }
  /* One whole version, for a preview or a restore. */
  function version(versionId) {
    return Promise.all([get('versions', versionId), get('vcards', versionId)]).then(function (r) {
      var v = r[0];
      if (!v) return null;
      if (!v.thumb && r[1]) v.thumb = r[1].thumb || null;
      return v;
    });
  }
  function restore(id, versionId) {
    return version(versionId).then(function (v) {
      if (!v || v.projectId !== id) throw new Error('That version is gone.');
      var doc = clone(v.doc);
      doc.id = id;
      return save(doc, { thumb: v.thumb }).then(function () {
        log('restored', id, { version: versionId, at: v.at });
        return doc;
      });
    });
  }

  /* ---------- Ledger, usage, cleanup ---------- */
  function ledger(id) {
    var q = id ? byProject('ledger', id) : all('ledger');
    return q.then(function (rows) { return (rows || []).sort(function (a, b) { return b.at - a.at; }).slice(0, 300); });
  }
  function blobSize(b) { return b && b.size ? b.size : SAFE ? SAFE.size(b) : 0; }
  function usage() {
    /* Sizes come from the cards (each knows its design's bytes): no design or version is read. */
    return Promise.all([designCards(), all('assets'), versionCards()]).then(function (r) {
      var projects = 0, assetsBytes = 0, versionsBytes = 0;
      r[0].forEach(function (p) { projects += (p.bytes || 0) + blobSize(p.thumb); });
      r[1].forEach(function (a) { assetsBytes += (a.bytes || 0) + blobSize(a.thumb); });
      r[2].forEach(function (v) { versionsBytes += (v.bytes || 0) + blobSize(v.thumb); });
      var out = { projects: projects, assets: assetsBytes, versions: versionsBytes, total: projects + assetsBytes + versionsBytes, counts: { projects: r[0].length, assets: r[1].length, versions: r[2].length }, quota: null, usage: null };
      if (navigator.storage && navigator.storage.estimate) {
        return navigator.storage.estimate().then(function (e) { out.quota = e.quota || null; out.usage = e.usage || null; return out; }, function () { return out; });
      }
      return out;
    });
  }
  function cleanKit(k) {
    k = k && typeof k === 'object' ? k : {};
    var hex = /^#[0-9a-f]{6}$/i;
    var colors = (Array.isArray(k.colors) ? k.colors : []).filter(function (c) { return typeof c === 'string' && hex.test(c); }).map(function (c) { return c.toLowerCase(); });
    var fonts = (Array.isArray(k.fonts) ? k.fonts : []).filter(function (f) { return f && typeof f.family === 'string' && f.family.length < 80; }).map(function (f) {
      return { family: f.family.slice(0, 80), weight: Math.max(100, Math.min(900, Math.round(num(f.weight, 400) / 100) * 100)), role: oneOf(f.role, ['heading', 'subheading', 'body'], 'body') };
    });
    var logos = (Array.isArray(k.logos) ? k.logos : []).filter(function (id) { return typeof id === 'string' && /^[\w-]{1,80}$/.test(id); });
    /* Named styles (Expert): colour styles and text styles that linked layers follow. */
    var st = k.styles && typeof k.styles === 'object' ? k.styles : {}, sid = /^[\w-]{1,40}$/;
    var cstyles = (Array.isArray(st.colors) ? st.colors : []).filter(function (c) { return c && sid.test(c.id) && typeof c.value === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(c.value); })
      .map(function (c) { return { id: c.id, name: str(c.name, 40, 'Colour'), value: c.value.toLowerCase() }; }).slice(0, 60);
    var tstyles = (Array.isArray(st.text) ? st.text : []).filter(function (t) { return t && sid.test(t.id) && typeof t.font === 'string' && t.font.length < 80; }).map(function (t) {
      return { id: t.id, name: str(t.name, 40, 'Text'), font: t.font.slice(0, 80), weight: Math.max(100, Math.min(900, Math.round(num(t.weight, 400) / 100) * 100)), italic: !!t.italic,
        size: Math.max(1, Math.min(2000, num(t.size, 32))), lineHeight: Math.max(0.5, Math.min(4, num(t.lineHeight, 1.2))), letterSpacing: Math.max(-100, Math.min(400, num(t.letterSpacing, 0))),
        paraSpacing: Math.max(0, Math.min(2000, num(t.paraSpacing, 0))) };
    }).slice(0, 40);
    return { name: str(k.name, 60, 'Brand kit'), colors: colors.filter(function (c, i) { return colors.indexOf(c) === i; }).slice(0, 40), fonts: fonts.slice(0, 8), logos: logos.slice(0, 12), styles: { colors: cstyles, text: tstyles } };
  }
  function brandRows() {
    return all('ledger').then(function (rows) { return (rows || []).filter(function (r) { return r.type === 'brand' && !r.projectId; }).sort(function (a, b) { return b.seq - a.seq; }); });
  }
  function brandKit() {
    return brandRows().then(function (rows) { return cleanKit(rows[0] && rows[0].detail); }).catch(function () { return cleanKit(null); });
  }
  function saveBrandKit(kit) {
    var k = cleanKit(kit);
    return put('ledger', { type: 'brand', projectId: null, at: now(), detail: k }).then(function () {
      return brandRows();
    }).then(function (rows) {
      return Promise.all(rows.slice(5).map(function (r) { return del('ledger', r.seq); }));
    }).then(function () { return k; });
  }
  function gc(opts) {
    opts = opts || {};
    var grace = opts.grace == null ? 10 * 60 * 1000 : opts.grace;
    return Promise.all([all('projects'), all('versions'), all('assets'), brandKit()]).then(function (r) {
      var refs = {};
      function count(doc) { assetIds(doc).forEach(function (id) { refs[id] = (refs[id] || 0) + 1; }); }
      r[0].forEach(function (p) { count(p.doc); });
      r[1].forEach(function (v) { count(v.doc); });
      r[3].logos.forEach(function (id) { refs[id] = (refs[id] || 0) + 1; });
      var t = now(), removed = 0, freed = 0;
      return Promise.all(r[2].map(function (a) {
        var n = refs[a.id] || 0;
        if (!n && t - (a.createdAt || 0) > grace) {
          removed++;
          freed += a.bytes || 0;
          return del('assets', a.id);
        }
        if (a.refs !== n) { a.refs = n; return put('assets', a); }
        return null;
      })).then(function () { if (removed) photosTold({ removed: removed }); return { removed: removed, freed: freed }; });
    });
  }

  /* ---------- Validation ---------- */
  function str(v, max, d) { return typeof v === 'string' ? v.slice(0, max) : (d == null ? '' : d); }
  /* Names and labels: one line, no < >, no control or direction characters. */
  function nameStr(v, max, d) { return typeof v === 'string' ? LE.files.name(v, max) : (d == null ? '' : d); }
  function safeHttp(u) {
    if (typeof u !== 'string') return '';
    u = u.trim();
    if (!u || u.length > 500) return '';
    if (!/^https?:\/\//i.test(u)) return '';
    if (/[\s<>"']/.test(u)) return '';
    return u;
  }
  function cleanSource(s) {
    if (!s || typeof s !== 'object' || Array.isArray(s)) return null;
    var o = {};
    if (typeof s.provider === 'string' && s.provider.trim()) o.provider = nameStr(s.provider, 40);
    if (typeof s.photographer === 'string' && s.photographer.trim()) o.photographer = nameStr(s.photographer, 160);
    var page = safeHttp(s.pageUrl);
    if (page) o.pageUrl = page;
    var who = safeHttp(s.photographerUrl);
    if (who) o.photographerUrl = who;
    if (typeof s.license === 'string' && s.license.trim()) o.license = nameStr(s.license, 80);
    if (typeof s.attribution === 'string' && s.attribution.trim()) o.attribution = nameStr(s.attribution, 600);
    if (!o.provider && !o.photographer && !o.pageUrl && !o.license && !o.attribution) return null;
    return o;
  }
  function sanitizeMaskPath(d) {
    if (typeof d !== 'string' || !d || d.length > 20000) return '';
    if (!/[MmLlCcQqAaZzHhVv]/.test(d)) return '';
    if (/[^MmLlCcQqAaZzHhVv0-9eE+.,\s-]/.test(d)) return '';
    return d;
  }
  function slotSpec(s) {
    if (!s || typeof s !== 'object' || Array.isArray(s)) return null;
    var id = typeof s.id === 'string' ? s.id.replace(/[^\w.-]/g, '').slice(0, 40) : '';
    var label = typeof s.label === 'string' ? nameStr(s.label, 80) : '';
    var photo = typeof s.photo === 'string' ? s.photo.replace(/[^\w.-]/g, '').slice(0, 80) : '';
    if (!id && !label && !photo) return null;
    return { id: id, label: label, photo: photo };
  }
  function bool(v) { return v === true; }
  /* The applied-recipe note on a photo: what the recipe added, so it can be removed or re-tuned later. */
  function lookFilter(f) {
    return f && typeof f === 'object' && typeof f.name === 'string' && /^[a-z-]{1,30}$/.test(f.name) ? { name: f.name, intensity: clamp(num(f.intensity, 100), 0, 100) } : null;
  }
  function recipeMarker(m) {
    if (!m || typeof m !== 'object' || Array.isArray(m) || typeof m.id !== 'string' || !/^[\w.-]{1,80}$/.test(m.id)) return null;
    var out = { id: m.id, name: nameStr(m.name, 120), strength: clamp(num(m.strength, 75), 0, 200), add: {}, prev: {}, filter: m.filter === true, prevFilter: lookFilter(m.prevFilter) };
    ADJUST_KEYS.forEach(function (k) {
      if (m.add && typeof m.add === 'object' && m.add[k] != null && isFinite(Number(m.add[k]))) out.add[k] = clamp(Number(m.add[k]), -2000, 2000);
      if (m.prev && typeof m.prev === 'object' && Object.prototype.hasOwnProperty.call(m.prev, k)) {
        out.prev[k] = m.prev[k] == null || !isFinite(Number(m.prev[k])) ? null : clamp(Number(m.prev[k]), -1000, 1000);
      }
    });
    return out;
  }
  function oneOf(v, list, d) { return list.indexOf(v) >= 0 ? v : d; }
  function safeColor(v) {
    if (typeof v !== 'string') return null;
    var c = v.trim();
    if (c.length > 64) return null;
    if (/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(c)) return c;
    if (/^(?:rgb|hsl)a?\(\s*[\d.%\s,\/-]+\)$/i.test(c)) return c;
    if (/^[a-z]{3,24}$/i.test(c)) return c;
    return null;
  }
  var SAFE_DATA_IMAGE = /^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[a-z0-9+\/=\s]+$/i;
  /* The one SVG cleaner is LE.files.svg. '' when it is not safe, or cannot be checked here. */
  function sanitizeSvg(svg) { return LE.files && LE.files.canSvg() ? LE.files.svg(svg) : ''; }
  function fillSpec(f) {
    if (!f || typeof f !== 'object') return null;
    if (f.type === 'pattern' && LE.Scene && LE.Scene.patternFillOf) return LE.Scene.patternFillOf(f);   /* icon / emoji pattern (le-objects.js) */
    if (f.type === 'rich' && LE.Scene && LE.Scene.richFillOf) return LE.Scene.richFillOf(f);
    var type = oneOf(f.type, ['solid', 'linear', 'radial', 'none'], 'solid');
    var out = { type: type };
    var c = safeColor(f.color);
    if (c) out.color = c;
    if (Array.isArray(f.colors)) out.colors = f.colors.slice(0, 8).map(safeColor).filter(Boolean);
    if (f.angle != null) out.angle = clamp(num(f.angle, 0), -360, 360);
    return out;
  }
  function shadowSpec(s) {
    if (!s || typeof s !== 'object') return null;
    return { color: safeColor(s.color) || 'rgba(23,19,31,.35)', blur: clamp(num(s.blur, 16), 0, 500), x: clamp(num(s.x, 0), -2000, 2000), y: clamp(num(s.y, 8), -2000, 2000) };
  }
  /* Entrance animation (le-studio-animate.js; the same rules as LE.Scene.animOf): an unknown entrance drops the entry, numbers are clamped. */
  var ANIM_IN = ['fade', 'rise', 'drop', 'slide-left', 'slide-right', 'pop', 'zoom', 'wipe', 'typewriter', 'blur', 'pan'];
  function animSpec(a) {
    if (!a || typeof a !== 'object' || Array.isArray(a) || ANIM_IN.indexOf(a.in) < 0) return null;
    var r2 = function (v) { return Math.round(v * 100) / 100; };
    return { in: a.in, delay: r2(clamp(num(a.delay, 0), 0, 10)), dur: r2(clamp(num(a.dur, 0.6), 0.2, 4)), ease: oneOf(a.ease, ['out', 'inout', 'spring'], 'out') };
  }
  function pageAnimSpec(a) {
    if (!a || typeof a !== 'object' || Array.isArray(a)) return null;
    var o = { length: Math.round(clamp(num(a.length, 5), 2, 30) * 10) / 10 };
    var st = oneOf(a.style, ['rise', 'fade', 'pop', 'typewriter', 'slide', 'zoom', 'custom'], '');
    if (st) o.style = st;
    return o;
  }
  function idOk(v, max) { return typeof v === 'string' && v.length <= (max || 64) && /^[\w:.-]+$/.test(v); }
  /* A link on a layer (le-studio-links.js; the same rules as LE.Scene.linkOf, kept here so a file is cleaned without the
     scene): https:// or http:// with a host and no user name, mailto:, tel:, #page-<page id> or one whole {{field}}.
     javascript:, data:, every other scheme, and spaces, quotes, angle brackets, control or direction characters drop it. */
  var LINK_BAD = /[\s<>"'`\\\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028\u2029\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/;
  function linkSpec(v) {
    var u = typeof v === 'string' ? v : v && typeof v === 'object' && !Array.isArray(v) ? v.url : null;
    if (typeof u !== 'string') return null;
    u = u.trim();
    var f = /^\{\{ ?([\w.-]{1,40}) ?\}\}$/.exec(u);
    if (f) return { url: '{{' + f[1] + '}}' };
    if (!u || u.length > 2000 || LINK_BAD.test(u)) return null;
    if (/^#page-[\w:.-]{1,48}$/.test(u) || /^https?:\/\/[^\/?#@]+(?:[\/?#]|$)/i.test(u) || /^mailto:[^?]/i.test(u) || /^tel:[+\d(][\d().*#;=+a-z-]{1,63}$/i.test(u)) return { url: u };
    return null;
  }
  /* A vector shape's outline (docs/VECTOR.md), the only params that may hold more than numbers, points and words:
       d      an SVG path of path letters and numbers only (the pen tool, Combine shapes, Trace to vector: le-vector.js);
       nodes  Expert's pen points [{ x, y, ix, iy, ox, oy }], and open: true for a line that does not close;
       polys  Expert's combined shapes and outlined text, loops of numbers [[x, y, x, y, …], …].
     Read field by field into a new object: whatever else is there is left behind. */
  var VECTOR_KEYS = { d: 1, nodes: 1, polys: 1, open: 1 };
  var VECTOR_D = 600000;        /* the longest path the studio writes (LE.vector.MAX_D) */
  var VECTOR_POINTS = 50000;    /* points in one Expert outline */
  function vectorOutline(p, errors) {
    var out = {}, left = VECTOR_POINTS, cut = false;
    function isNum(v) { return typeof v === 'number' && isFinite(v); }
    function coord(v) { return clamp(v, -100000, 100000); }
    function say(msg) { if (errors.indexOf(msg) < 0) errors.push(msg); }
    if (typeof p.d === 'string' && p.d.length <= VECTOR_D && /^[ \t\r\n]*[Mm]/.test(p.d) && !/[^MmLlHhVvCcSsQqTtAaZz0-9eE+., \t\r\n-]/.test(p.d)) out.d = p.d;
    if (Array.isArray(p.nodes)) {
      var nodes = p.nodes.slice(0, VECTOR_POINTS).filter(function (n) { return n && isNum(n.x) && isNum(n.y); }).map(function (n) {
        var o = { x: coord(n.x), y: coord(n.y) };
        ['ix', 'iy', 'ox', 'oy'].forEach(function (k) { if (isNum(n[k])) o[k] = coord(n[k]); });
        return o;
      });
      if (p.nodes.length > VECTOR_POINTS) cut = true;
      if (nodes.length > 1) out.nodes = nodes;
    }
    if (Array.isArray(p.polys)) {
      var polys = [];
      p.polys.some(function (q) {
        if (!Array.isArray(q) || q.length < 6) return false;
        if (q.length / 2 > left) { cut = true; return true; }
        left -= q.length / 2;
        if (q.every(isNum)) polys.push(q.slice(0, q.length - q.length % 2).map(coord));
        return false;
      });
      if (polys.length) out.polys = polys;
    }
    if (typeof p.open === 'boolean') out.open = p.open;
    if (cut) say('A vector shape has too many points, so some were left out.');
    if (!out.d && !out.nodes && !out.polys) say('A vector shape has no outline that can be read, so it shows as a plain box.');
    return out;
  }
  function sanitizeLayer(src, errors) {
    if (!src || typeof src !== 'object' || Array.isArray(src)) return null;
    var types = ['image', 'text', 'shape', 'svg', 'path', 'group', 'adjust'];
    if (types.indexOf(src.type) < 0) { errors.push('A layer has an unknown type and was left out.'); return null; }
    var l = {
      id: idOk(src.id, 48) ? src.id : uid('l'), type: src.type, name: nameStr(src.name, 120, src.type),
      x: clamp(num(src.x, 0), -100000, 100000), y: clamp(num(src.y, 0), -100000, 100000),
      w: clamp(num(src.w, 100), 1, 100000), h: clamp(num(src.h, 100), 1, 100000),
      rotation: clamp(num(src.rotation, 0), -3600, 3600), opacity: clamp(num(src.opacity, 1), 0, 1),
      blend: oneOf(src.blend, BLENDS, 'source-over'), visible: src.visible !== false, locked: bool(src.locked),
      flipX: bool(src.flipX), flipY: bool(src.flipY), shadow: shadowSpec(src.shadow), groupId: idOk(src.groupId, 48) ? src.groupId : null
    };
    var link = linkSpec(src.link);   /* a link: clickable in PDFs and in Present (le-studio-links.js) */
    if (link) l.link = link;
    else if (src.link != null) errors.push('A link that is not a web address, email or phone number was left out.');
    if (l.type === 'image') {
      l.src = idOk(src.src, 80) ? src.src : '';
      var c = src.crop || {};
      l.crop = { x: clamp(num(c.x, 0), 0, 1), y: clamp(num(c.y, 0), 0, 1), w: clamp(num(c.w, 1), 0.001, 1), h: clamp(num(c.h, 1), 0.001, 1) };
      l.radius = clamp(num(src.radius, 0), 0, 100000);
      l.border = src.border && typeof src.border === 'object' ? { width: clamp(num(src.border.width, 0), 0, 2000), color: safeColor(src.border.color) || '#17131F' } : null;
      l.mask = typeof src.mask === 'string' && /^[\w-]{1,40}$/.test(src.mask) ? src.mask : 'none';
      var maskPath = sanitizeMaskPath(src.maskPath);
      if (maskPath) l.maskPath = maskPath;
      /* which pieces of a puzzle or tile frame show (le-objects.js, sanitizeMaskCells) */
      if (typeof src.maskCells === 'string' && /^[01]{2,400}$/.test(src.maskCells) && src.maskCells.indexOf('1') >= 0) l.maskCells = src.maskCells;
      var slot = slotSpec(src.slot);
      if (slot) l.slot = slot;
      l.adjust = {};
      var a = src.adjust && typeof src.adjust === 'object' ? src.adjust : {};
      ADJUST_KEYS.forEach(function (k) { if (a[k] != null && isFinite(Number(a[k]))) l.adjust[k] = clamp(Number(a[k]), -1000, 1000); });
      var recipeMark = recipeMarker(a.recipe);
      if (recipeMark) l.adjust.recipe = recipeMark;
      l.filter = src.filter && typeof src.filter.name === 'string' && /^[a-z-]{1,30}$/.test(src.filter.name) ? { name: src.filter.name, intensity: clamp(num(src.filter.intensity, 100), 0, 100) } : null;
      l.removeBg = src.removeBg && typeof src.removeBg === 'object' ? { color: safeColor(src.removeBg.color) || '#ffffff', tolerance: clamp(num(src.removeBg.tolerance, 28), 0, 255) } : null;
      var cut = src.cutout && typeof src.cutout === 'object' && !Array.isArray(src.cutout) ? src.cutout : null;
      if (cut && idOk(cut.asset, 80)) {
        var ol = cut.outline && typeof cut.outline === 'object' && num(cut.outline.width, 0) > 0 ? { color: safeColor(cut.outline.color) || '#ffffff', width: clamp(num(cut.outline.width, 0), 0, 200) } : null;
        l.cutout = { asset: cut.asset, enabled: cut.enabled !== false, model: typeof cut.model === 'string' && /^[\w.-]{1,40}$/.test(cut.model) ? cut.model : '', feather: clamp(num(cut.feather, 0), 0, 50), refine: cut.refine === 'none' ? 'none' : 'guided', version: 1, outline: ol };
        /* Several subjects (le-cutout-kit.js): the model's full mask as "base" and which subjects are kept. */
        if (idOk(cut.base, 80) && Array.isArray(cut.subjects)) {
          var bx = function (b) { return b && typeof b === 'object' ? { x: clamp(num(b.x, 0), 0, 1), y: clamp(num(b.y, 0), 0, 1), w: clamp(num(b.w, 0), 0, 1), h: clamp(num(b.h, 0), 0, 1) } : null; };
          l.cutout.base = cut.base; l.cutout.rest = cut.rest !== false;
          l.cutout.subjects = cut.subjects.slice(0, 40).filter(function (q) { return q && typeof q.id === 'string' && /^s\d{1,3}$/.test(q.id) && bx(q.box); }).map(function (q) {
            return { id: q.id, label: typeof q.label === 'string' ? q.label.slice(0, 40) : 'subject', box: bx(q.box), area: clamp(num(q.area, 0), 0, 1), score: clamp(num(q.score, 0), 0, 1), from: q.from === 'detector' || q.from === 'face' ? q.from : 'mask', keep: q.keep !== false };
          });
        }
      }
      var m3 = src.model3d && LE.Scene && LE.Scene.model3dOf ? LE.Scene.model3dOf(src.model3d) : null;   /* 3D objects (docs/3D.md) */
      if (m3) l.model3d = m3;
      var gm = src.geomap && LE.Scene && LE.Scene.geomapOf ? LE.Scene.geomapOf(src.geomap) : null;   /* maps (docs/MAPS.md) */
      if (gm) l.geomap = gm;
      var art = src.art && LE.Scene && LE.Scene.artOf ? LE.Scene.artOf(src.art) : null;   /* photo to art (docs/ART.md) */
      if (art) l.art = art;
    } else if (l.type === 'text') {
      l.text = typeof src.text === 'string' ? LE.files.text(src.text, LIMITS.text) : 'Text';
      l.font = typeof src.font === 'string' && /^[\w \-]{1,80}$/.test(src.font) ? src.font : 'Plus Jakarta Sans';
      l.weight = clamp(Math.round(num(src.weight, 700)), 100, 900);
      l.italic = bool(src.italic);
      l.size = clamp(num(src.size, 48), 1, 5000);
      l.color = safeColor(src.color) || '#17131F';
      l.fill = fillSpec(src.fill);
      l.align = oneOf(src.align, ['left', 'center', 'right'], 'left');
      l.lineHeight = clamp(num(src.lineHeight, 1.2), 0.5, 5);
      l.letterSpacing = clamp(num(src.letterSpacing, 0), -200, 2000);
      l.uppercase = bool(src.uppercase); l.underline = bool(src.underline); l.strike = bool(src.strike);
      l.stroke = src.stroke && typeof src.stroke === 'object' ? { width: clamp(num(src.stroke.width, 0), 0, 500), color: safeColor(src.stroke.color) || '#17131F' } : null;
      l.background = src.background && typeof src.background === 'object' ? { color: safeColor(src.background.color) || '#ffffff', radius: clamp(num(src.background.radius, 999), 0, 9999), padding: clamp(num(src.background.padding, 8), 0, 2000) } : null;
      if (l.background) {   /* highlight extras (le-objects.js draws them): extra line height, soft edge, opacity, shape, tilt */
        var hb = src.background;
        if (num(hb.padY, 0)) l.background.padY = clamp(num(hb.padY, 0), 0, 2000);
        if (num(hb.soft, 0)) l.background.soft = clamp(num(hb.soft, 0), 0, 400);
        if (hb.opacity != null && num(hb.opacity, 1) < 1) l.background.opacity = clamp(num(hb.opacity, 1), 0, 1);
        if (hb.shape === 'block' || hb.shape === 'marker') l.background.shape = hb.shape;
        if (num(hb.tilt, 0)) l.background.tilt = clamp(num(hb.tilt, 0), -15, 15);
      }
      l.curve = clamp(num(src.curve, 0), -360, 360);
      var tfx = src.tfx && LE.Scene && LE.Scene.tfxOf ? LE.Scene.tfxOf(src.tfx) : null;   /* poster type effects (le-text-fx.js) */
      if (tfx) l.tfx = tfx;
    } else if (l.type === 'shape') {
      l.shape = typeof src.shape === 'string' && /^[\w-]{1,40}$/.test(src.shape) ? src.shape : 'rect';
      l.params = {};
      var p = src.params && typeof src.params === 'object' ? src.params : {};
      var outline = l.shape === 'vector' ? vectorOutline(p, errors) : null;
      Object.keys(p).slice(0, 16).forEach(function (k) {
        if (BAD_KEYS[k] || !/^[a-zA-Z]{1,24}$/.test(k)) return;
        if (outline && VECTOR_KEYS[k]) { if (outline[k] !== undefined) l.params[k] = outline[k]; return; }
        if (typeof p[k] === 'number' && isFinite(p[k])) l.params[k] = clamp(p[k], -100000, 100000);
        else if (Array.isArray(p[k])) l.params[k] = p[k].slice(0, 256).map(function (pt) { return [clamp(num(pt && pt[0], 0), -100000, 100000), clamp(num(pt && pt[1], 0), -100000, 100000)]; });
        else if (typeof p[k] === 'string' && /^[a-z][a-z0-9-]{0,23}$/.test(p[k])) l.params[k] = p[k];   /* a word such as a line's kind or end ("curve", "arrow") */
      });
      l.radius = clamp(num(src.radius, 0), 0, 100000);
      l.fill = fillSpec(src.fill) || { type: 'none' };
      l.stroke = src.stroke && typeof src.stroke === 'object' ? {
        width: clamp(num(src.stroke.width, 0), 0, 2000), color: safeColor(src.stroke.color) || '#17131F',
        dash: Array.isArray(src.stroke.dash) ? src.stroke.dash.slice(0, 8).map(function (d) { return clamp(num(d, 0), 0, 5000); }) : null,
        cap: oneOf(src.stroke.cap, ['butt', 'round', 'square'], 'butt'), join: oneOf(src.stroke.join, ['miter', 'round', 'bevel'], 'miter')
      } : null;
      var redact = LE.Scene && LE.Scene.redactOf ? LE.Scene.redactOf(src.redact) : null;
      if (redact) l.redact = redact;
    } else if (l.type === 'svg') {
      l.assetId = typeof src.assetId === 'string' && /^[\w-]{1,24}:(?:[\w-]{1,40}\/)?[\w-]{1,80}$/.test(src.assetId) ? src.assetId : '';
      l.svg = src.svg ? sanitizeSvg(src.svg) : '';
      l.color = safeColor(src.color);
      l.strokeWidth = src.strokeWidth == null ? null : clamp(num(src.strokeWidth, 2), 0, 48);
      var credit = cleanSource(src.source);
      if (credit) l.source = credit;
    } else if (l.type === 'path') {
      l.points = (Array.isArray(src.points) ? src.points.slice(0, LIMITS.points) : []).map(function (pt) {
        return [clamp(num(pt && pt[0], 0), -100000, 100000), clamp(num(pt && pt[1], 0), -100000, 100000), clamp(num(pt && pt[2], 0.5), 0, 1)];
      });
      l.smoothing = clamp(num(src.smoothing, 0.55), 0, 1);
      l.width = clamp(num(src.width, 4), 0.5, 2000);
      l.color = safeColor(src.color) || '#17131F';
      l.mode = oneOf(src.mode, ['pen', 'marker', 'highlighter', 'pencil', 'calligraphy'], 'pen');
    } else if (l.type === 'adjust') l.clip = bool(src.clip);
    if (l.type === 'group' && src.chart && LE.Scene && LE.Scene.chartOf) { var chart = LE.Scene.chartOf(src.chart); if (chart) l.chart = chart; }   /* docs/CHARTS.md */
    var anim = animSpec(src.anim);   /* entrance animation (le-studio-animate.js) */
    if (anim) l.anim = anim;
    /* Expert fields (fx, layerMask, transform, retouch, maps, raw): the same shape check LE.Scene applies; LE.fx validates entries before they run. */
    if (LE.Scene && LE.Scene.expertOf) LE.Scene.expertOf(src, l);
    if (LE.Scene && LE.Scene.bindOf) LE.Scene.bindOf(src, l);   /* template fields: bind, overflow, minSize (docs/VARIABLES.md) */
    return l;
  }
  /* Photo background framing and look (see le-objects.js "Photo backgrounds"); only fields that are present are kept. */
  function photoBg(bg, out) {
    if (bg.crop && typeof bg.crop === 'object') out.crop = region(bg.crop);
    if (bg.x != null) out.x = clamp(num(bg.x, 0), -10, 10);
    if (bg.y != null) out.y = clamp(num(bg.y, 0), -10, 10);
    if (bg.scale != null) out.scale = clamp(num(bg.scale, 1), 0.05, 50);
    if (bg.rotation != null) out.rotation = clamp(num(bg.rotation, 0), -3600, 3600);
    if (bg.flipX != null) out.flipX = bool(bg.flipX);
    if (bg.flipY != null) out.flipY = bool(bg.flipY);
    if (bg.opacity != null) out.opacity = clamp(num(bg.opacity, 1), 0, 1);
    if (bg.blur != null) out.blur = clamp(num(bg.blur, 0), 0, 250);
    if (bg.dim && typeof bg.dim === 'object') out.dim = { color: safeColor(bg.dim.color) || '#000000', amount: clamp(num(bg.dim.amount, 0), 0, 1) };
    if (bg.adjust && typeof bg.adjust === 'object') {
      out.adjust = {};
      ADJUST_KEYS.forEach(function (k) { if (bg.adjust[k] != null && isFinite(Number(bg.adjust[k]))) out.adjust[k] = clamp(Number(bg.adjust[k]), -1000, 1000); });
    }
    if (bg.filter && typeof bg.filter.name === 'string' && /^[a-z-]{1,30}$/.test(bg.filter.name)) out.filter = { name: bg.filter.name, intensity: clamp(num(bg.filter.intensity, 100), 0, 100) };
    if (bg.tile && typeof bg.tile === 'object') out.tile = { size: clamp(num(bg.tile.size, 0.25), 0.02, 4), gap: clamp(num(bg.tile.gap, 0), 0, 1) };
  }
  /* What an element was before it became the page background (background.from, le-studio-bgkeep.js), so Edit map and Take
     off the background can bring it back. One layer through the layer gate, and only two kinds: a map or a 3D object (a
     picture layer kept without a picture of its own: the background's src is the picture) or a drawing (an svg layer).
     It never points at a stored file, never sits in a group and carries no link, animation or template field. */
  var BG_FROM_KEYS = ['id', 'type', 'name', 'x', 'y', 'w', 'h', 'rotation', 'opacity', 'blend', 'flipX', 'flipY'];
  function bgFrom(v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    var src = v.layer;
    if (!src || typeof src !== 'object' || Array.isArray(src) || (src.type !== 'image' && src.type !== 'svg')) return null;
    var l;
    try { l = sanitizeLayer(src, []); } catch (e) { l = null; }
    if (!l) return null;
    var o = {};
    BG_FROM_KEYS.forEach(function (k) { o[k] = l[k]; });
    if (l.type === 'image') {
      if (!l.geomap && !l.model3d) return null;
      o.src = '';
      o.mask = l.mask || 'none';
      o.radius = l.radius || 0;
      if (l.geomap) o.geomap = l.geomap;
      if (l.model3d) o.model3d = l.model3d;
    } else {
      if (!l.svg && !l.assetId) return null;
      if (l.svg && l.svg.length > 400000) return null;   /* a drawing this large stays a plain picture */
      ['assetId', 'svg', 'color', 'strokeWidth', 'source', 'shadow'].forEach(function (k) { if (l[k] != null) o[k] = l[k]; });
      if (l.fx && !(JSON.stringify(l.fx).match(/[a-f0-9]{64}/) || []).length) o.fx = l.fx;   /* effects, unless they point at stored files */
    }
    return { layer: o };
  }
  function sanitizeDoc(doc, errors) {
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) { errors.push('A page could not be read.'); return null; }
    var bg = doc.background && typeof doc.background === 'object' ? doc.background : {};
    var out = {
      v: 1, width: clamp(Math.round(num(doc.width, 1080)), 1, 20000), height: clamp(Math.round(num(doc.height, 1080)), 1, 20000),
      background: { type: oneOf(bg.type, ['color', 'gradient', 'image'], 'color') },
      layers: []
    };
    /* A page's own stable id (open design format): it travels with the page when pages are moved or deleted. */
    if (idOk(doc.id, 48)) out.id = doc.id;
    /* The page strip's title and hidden flag (le-studio-pages.js): text only, a hidden page is left out of downloads. */
    if (typeof doc.name === 'string' && doc.name.trim()) out.name = nameStr(doc.name, 80);
    if (doc.hidden === true) out.hidden = true;
    if (safeColor(bg.color)) out.background.color = safeColor(bg.color);
    else if (out.background.type === 'color') out.background.color = '#ffffff';
    if (bg.kind) out.background.kind = oneOf(bg.kind, ['linear', 'radial'], 'linear');
    if (Array.isArray(bg.colors)) out.background.colors = bg.colors.slice(0, 8).map(safeColor).filter(Boolean);
    if (bg.angle != null) out.background.angle = clamp(num(bg.angle, 0), -360, 360);
    if (bg.src && idOk(bg.src, 80)) out.background.src = bg.src;
    if (bg.fit) out.background.fit = oneOf(bg.fit, ['cover', 'contain', 'fill', 'tile'], 'cover');
    if (out.background.type === 'image') photoBg(bg, out.background);
    if (out.background.type === 'image' && out.background.src && bg.from != null) { var from = bgFrom(bg.from); if (from) out.background.from = from; }
    var spec = bgSpec(bg.spec);
    if (spec) out.background.spec = spec;
    var layers = Array.isArray(doc.layers) ? doc.layers : [];
    if (layers.length > LIMITS.layers) errors.push('This page has too many layers; extra ones were left out.');
    layers.slice(0, LIMITS.layers).forEach(function (l) { var s = sanitizeLayer(l, errors); if (s) out.layers.push(s); });
    var collage = LE.Scene && LE.Scene.collageOf ? LE.Scene.collageOf(doc.collage) : null;
    if (collage) out.collage = collage;
    var carousel = LE.Scene && LE.Scene.carouselOf ? LE.Scene.carouselOf(doc.carousel) : null;
    if (carousel) out.carousel = carousel;
    var maker = LE.Scene && LE.Scene.makerOf ? LE.Scene.makerOf(doc.maker) : null;
    if (maker) out.maker = maker;
    var print = LE.Scene && LE.Scene.printOf ? LE.Scene.printOf(doc.print) : null;
    if (print) out.print = print;
    var values = LE.Scene && LE.Scene.valuesOf ? LE.Scene.valuesOf(doc.values) : null;   /* the page's filled-in template fields */
    if (values) out.values = values;
    var anim = pageAnimSpec(doc.anim);   /* the page's animation length and style (le-studio-animate.js) */
    if (anim) out.anim = anim;
    return out;
  }
  function sizeEntry(e, errors) {
    if (!e || typeof e !== 'object') return null;
    function wh(o) { o = o || {}; return { w: clamp(Math.round(num(o.w, 1)), 1, 20000), h: clamp(Math.round(num(o.h, 1)), 1, 20000) }; }
    return {
      id: idOk(e.id, 48) ? e.id : uid('s'), at: num(e.at, now()), type: oneOf(e.type, ['resize', 'revert', 'reset'], 'resize'),
      label: nameStr(e.label, 80), from: wh(e.from), to: wh(e.to), fit: oneOf(e.fit, ['cover', 'contain', 'stretch'], 'cover'),
      source: oneOf(e.source, ['original', 'current'], 'original'), scaleContent: e.scaleContent !== false, reverted: bool(e.reverted),
      before: e.before ? sanitizeDoc(e.before, errors) : null
    };
  }
  function region(r) {
    r = r || {};
    return { x: clamp(num(r.x, 0), 0, 1), y: clamp(num(r.y, 0), 0, 1), w: clamp(num(r.w, 1), 0.001, 1), h: clamp(num(r.h, 1), 0.001, 1) };
  }
  /* Brand (docs/FORMAT-BRAND.md): a path to a brand file, or the brand inline. Plain data only: le-brand.js checks the
     shape when it is loaded; without it strings lose markup and control characters and every size is capped. */
  function brandMeta(b) {
    if (!b || typeof b !== 'object') return null;
    if (typeof b.ref === 'string') return /^(?![\/\\])(?!.*\.\.)[^\u0000-\u001f<>:\\]{1,200}$/.test(b.ref) ? { ref: b.ref } : null;
    if (!b.data || typeof b.data !== 'object') return null;
    if (LE.brand && LE.brand.read) { var r = LE.brand.read(b.data, '/brand'); return r.ok ? { data: r.brand } : null; }
    var left = 800;
    var walk = function (v, d) {
      if (--left < 0 || d > 5) return null;
      if (typeof v === 'string') return /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+\/=]+$/.test(v) ? (v.length <= 350000 ? v : '') : v.replace(/[\u0000-\u001f<>]/g, '').slice(0, 300);
      if (typeof v === 'number') return isFinite(v) ? v : 0;
      if (typeof v === 'boolean') return v;
      if (Array.isArray(v)) return v.slice(0, 40).map(function (x) { return walk(x, d + 1); });
      if (v && typeof v === 'object') { var o = {}; Object.keys(v).slice(0, 40).forEach(function (k) { if (!/^(__proto__|constructor|prototype)$/.test(k)) o[k] = walk(v[k], d + 1); }); return o; }
      return null;
    };
    return { data: walk(b.data, 0) };
  }
  /* A styled QR code's look (docs/QR.md): shape names, colours, numbers and data: pictures, copied key by key. Plain
     entries ({ text, fg, bg, ec }) come back exactly as they were; LE.qr.clean checks the rest again before drawing. */
  function qrStyle(v, o) {
    var word = function (x) { return typeof x === 'string' && /^[a-z]{1,12}$/.test(x) ? x : null; };
    var pic = function (p) { return p && typeof p === 'object' && typeof p.src === 'string' && p.src.length <= 120000 && SAFE_DATA_IMAGE.test(p.src) ? p.src : null; };
    var tint = function (to, from, keys) { keys.forEach(function (k) { var c = safeColor(from[k]); if (c) to[k] = c; }); };
    if (v.fg && typeof v.fg === 'object' && Array.isArray(v.fg.stops)) {
      var stops = v.fg.stops.slice(0, 3).map(function (s) { var c = safeColor(s && s.color); return c ? { at: clamp(num(s.at, 0), 0, 1), color: c } : null; }).filter(Boolean);
      if (stops.length > 1) o.fg = { type: v.fg.type === 'radial' ? 'radial' : 'linear', angle: clamp(Math.round(num(v.fg.angle, 45)), 0, 360), stops: stops };
    }
    if (word(v.shape)) o.shape = v.shape;
    if (v.eye && typeof v.eye === 'object') { o.eye = { outer: word(v.eye.outer) || 'square', inner: word(v.eye.inner) || 'square' }; tint(o.eye, v.eye, ['outerColor', 'innerColor']); }
    if (v.quiet != null) o.quiet = clamp(Math.round(num(v.quiet, 4)), 0, 8);
    if (v.radius != null) o.radius = clamp(num(v.radius, 0), 0, 0.25);
    var src = pic(v.image);
    if (src) { o.image = { src: src, size: clamp(num(v.image.size, 0.22), 0.1, 0.42), fit: v.image.fit === 'cover' ? 'cover' : 'contain', round: clamp(num(v.image.round, 0.2), 0, 0.5) }; if (v.image.plate === null) o.image.plate = null; else tint(o.image, v.image, ['plate']); }
    src = pic(v.picture);
    if (src) o.picture = { src: src, dim: clamp(num(v.picture.dim, 0.6), 0.35, 0.9) };
    if (v.frame && typeof v.frame === 'object' && word(v.frame.style)) { o.frame = { style: v.frame.style, text: str(v.frame.text, 32) }; tint(o.frame, v.frame, ['color', 'ink']); }
    return o;
  }
  function studioMeta(m, errors) {
    m = m && typeof m === 'object' ? m : {};
    var out = {
      baseId: idOk(m.baseId, 48) ? m.baseId : null, fit: oneOf(m.fit, ['cover', 'contain', 'stretch'], 'cover'),
      focal: { x: clamp(num(m.focal && m.focal.x, 0.5), 0, 1), y: clamp(num(m.focal && m.focal.y, 0.5), 0, 1) },
      scaleContent: m.scaleContent !== false, baseRegion: region(m.baseRegion), lastResult: str(m.lastResult, 80),
      anchor: m.anchor ? sanitizeDoc(m.anchor, errors) : null
    };
    if (m.originalSize) out.originalSize = { w: clamp(Math.round(num(m.originalSize.w, 1080)), 1, 20000), h: clamp(Math.round(num(m.originalSize.h, 1080)), 1, 20000) };
    if (Array.isArray(m.docColors)) out.docColors = m.docColors.slice(0, 24).map(safeColor).filter(Boolean);
    var icons = sideMap(m.icons, function (v) {
      var o = { style: str(v.style, 40), name: nameStr(v.name, 80), palette: str(v.palette, 60), color: safeColor(v.color) || null };
      if (Array.isArray(v.colors)) o.colors = v.colors.slice(0, 12).map(safeColor).filter(Boolean);
      return o;
    });
    if (icons) out.icons = icons;
    var qr = sideMap(m.qr, function (v) {
      return qrStyle(v, { text: str(v.text, 1200), fg: safeColor(v.fg) || '#17131f', bg: safeColor(v.bg) || null, ec: oneOf(v.ec, ['L', 'M', 'Q', 'H'], 'M') });
    });
    if (qr) out.qr = qr;
    var fx = sideMap(m.fx, function (v) {
      if (!idOk(v.src, 80)) return null;
      var o = { src: v.src, kind: oneOf(v.kind, ['duotone', 'outline', 'blurbg'], 'duotone') };
      ['a', 'b', 'color'].forEach(function (k) { if (safeColor(v[k])) o[k] = safeColor(v[k]); });
      ['width', 'amount', 'mix', 'focus', 'pad', 'outW'].forEach(function (k) { if (v[k] != null) o[k] = clamp(num(v[k], 0), 0, 40000); });
      return o;
    });
    if (fx) out.fx = fx;
    /* Open design format (le-design.js): template variables, remix credit and page ids, all plain text. */
    if (Array.isArray(m.variables) && LE.Scene && LE.Scene.variablesOf) out.variables = LE.Scene.variablesOf(m.variables);   /* docs/VARIABLES.md */
    if (m.remix && typeof m.remix === 'object') {
      var rn = nameStr(m.remix.name, 160), rb = nameStr(m.remix.by, 80);
      if (rn || rb) out.remix = { name: rn, by: rb };
    }
    var br = brandMeta(m.brand);
    if (br) out.brand = br;
    if (Array.isArray(m.pageIds)) out.pageIds = m.pageIds.slice(0, LIMITS.pages).map(function (p) { return idOk(p, 48) ? p : ''; });
    /* Agent mode (le-agent.js): notes the person pins for an assistant. Plain text, shown with textContent. */
    if (Array.isArray(m.notes)) {
      out.notes = m.notes.slice(0, 200).map(function (n) {
        if (!n || typeof n !== 'object' || !idOk(n.id, 48) || typeof n.text !== 'string' || !n.text.trim()) return null;
        var o = { id: n.id, page: clamp(Math.round(num(n.page, 0)), 0, LIMITS.pages - 1), x: clamp(num(n.x, 0), -100000, 100000), y: clamp(num(n.y, 0), -100000, 100000),
          text: LE.files.text(n.text).replace(/[<>]/g, '').slice(0, 1000), status: oneOf(n.status, ['open', 'done'], 'open'), at: num(n.at, 0) };
        if (idOk(n.layer, 48)) o.layer = n.layer;
        if (typeof n.reply === 'string' && n.reply.trim()) o.reply = LE.files.text(n.reply).replace(/[<>]/g, '').slice(0, 1000);
        return o;
      }).filter(Boolean);
    }
    if (m.guides && typeof m.guides === 'object') {
      var gd = {};
      ['x', 'y'].forEach(function (a) { gd[a] = (Array.isArray(m.guides[a]) ? m.guides[a] : []).slice(0, 40).map(function (n) { return clamp(num(n, 0), -20000, 40000); }); });
      out.guides = gd;
    }
    return out;
  }
  function sideMap(src, fn) {
    if (!src || typeof src !== 'object' || Array.isArray(src)) return null;
    var out = {};
    Object.keys(src).slice(0, LIMITS.layers).forEach(function (k) {
      if (BAD_KEYS[k] || !idOk(k, 48) || !src[k] || typeof src[k] !== 'object') return;
      var v = fn(src[k]);
      if (v) out[k] = v;
    });
    return out;
  }
  function bgSpec(s) {
    if (!s || typeof s !== 'object') return null;
    if (s.kind === 'motif') return LE.Scene && LE.Scene.motifOf ? LE.Scene.motifOf(s) : null;
    if (s.kind === 'rich') return LE.Scene && LE.Scene.richOf ? LE.Scene.richOf(s) : null;
    var o = { kind: oneOf(s.kind, ['gradient', 'pattern', 'texture'], 'gradient'), id: str(s.id, 60) };
    if (o.kind === 'gradient') {
      o.type = oneOf(s.type, ['linear', 'radial', 'conic', 'mesh'], 'linear');
      o.angle = clamp(num(s.angle, 0), -360, 360);
      o.stops = (Array.isArray(s.stops) ? s.stops : []).slice(0, 12).map(function (st) {
        var c = st && safeColor(st.color);
        return c ? { color: c, at: clamp(num(st.at, 0), 0, 1) } : null;
      }).filter(Boolean);
      if (Array.isArray(s.points)) o.points = s.points.slice(0, 8).map(function (p) { return { x: clamp(num(p && p.x, 0.5), 0, 1), y: clamp(num(p && p.y, 0.5), 0, 1), color: safeColor(p && p.color) || '#ffffff', r: clamp(num(p && p.r, 0.6), 0.05, 2) }; });
    } else {
      o.fg = safeColor(s.fg) || '#17131f';
      o.bg = safeColor(s.bg) || '#ffffff';
      o.scale = clamp(num(s.scale, 1), 0.1, 8);
    }
    return o;
  }
  /* A photo that is not in the file leaves an empty place; a missing mask gives the full photo back. */
  function missingPhotos(project, errors) {
    var have = project.assets;
    project.pages.forEach(function (p) {
      p.layers.forEach(function (l) {
        if (l.type === 'image' && l.src && !have[l.src]) errors.push('A photo in this project is missing.');
        if (l.cutout && l.cutout.base && !have[l.cutout.base]) { delete l.cutout.base; delete l.cutout.subjects; }
        if (l.art && !have[l.art.orig]) delete l.art;   /* the art stays as a plain picture */
        if (l.cutout && !have[l.cutout.asset]) { delete l.cutout; errors.push('A background-removal mask was missing, so that photo shows its full background.'); }
      });
    });
  }
  function validate(raw) {
    var errors = [];
    if (typeof raw === 'string') {
      var read = LE.files.parseJson(raw, { bytes: LIMITS.json });
      if (!read.ok) return { ok: false, errors: [read.errors[0].message] };
      raw = read.data;
    }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, errors: ['This is not a JustEdit file.'] };
    if (raw.schema !== SCHEMA && raw.schema !== OLD_SCHEMA) return { ok: false, errors: ['This is not a JustEdit file.'] };
    if (!(Number(raw.v) >= 1 && Number(raw.v) <= VERSION)) return { ok: false, errors: ['This file needs a newer JustEdit.'] };
    var pages = Array.isArray(raw.pages) ? raw.pages : [];
    if (!pages.length) return { ok: false, errors: ['This project has no pages.'] };
    if (pages.length > LIMITS.pages) errors.push('Only the first ' + LIMITS.pages + ' pages were kept.');
    var assetsIn = raw.assets && typeof raw.assets === 'object' && !Array.isArray(raw.assets) ? raw.assets : {};
    var assetsOut = {};
    var assetKeys = Object.keys(assetsIn);
    if (assetKeys.length > LIMITS.assets) return { ok: false, errors: ['This project has too many images.'] };
    assetKeys.forEach(function (k) {
      var a = assetsIn[k];
      if (!/^[a-f0-9]{64}$/.test(k) || !a || typeof a !== 'object') { errors.push('An image reference was not valid and was left out.'); return; }
      var type = typeof a.type === 'string' ? a.type.toLowerCase() : '';
      if (!IMAGE_TYPES[type]) { errors.push('An image of an unsupported type was left out.'); return; }
      assetsOut[k] = {
        id: k, type: type, name: nameStr(a.name, LIMITS.name, 'image'), width: clamp(Math.round(num(a.width, 1)), 1, 40000),
        height: clamp(Math.round(num(a.height, 1)), 1, 40000), bytes: clamp(Math.round(num(a.bytes, 0)), 0, LIMITS.assetBytes), original: a.original !== false
      };
      var source = cleanSource(a.source);
      if (source) assetsOut[k].source = source;
    });
    var out = {
      schema: SCHEMA, v: VERSION, id: idOk(raw.id, 64) ? raw.id : uid('d'), name: nameStr(raw.name, LIMITS.name) || 'Imported design',
      kind: oneOf(raw.kind, ['design', 'pdf'], 'design'), createdAt: num(raw.createdAt, now()), updatedAt: num(raw.updatedAt, now()),
      pages: [], activePage: 0, assets: assetsOut, sizeHistory: [],
      meta: { app: str(raw.meta && raw.meta.app, 24, APP), tier: oneOf(raw.meta && raw.meta.tier, ['older', 'modern', 'desktop'], tier()), studio: studioMeta(raw.meta && raw.meta.studio, errors) }
    };
    /* Data assets (LUT text and other non-image files that expert effects refer to): id → { type, name, bytes }. Up to 32. */
    var dataIn = raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data) ? raw.data : {};
    Object.keys(dataIn).slice(0, 32).forEach(function (k) {
      var a = dataIn[k];
      if (!/^[a-f0-9]{64}$/.test(k) || !a || typeof a !== 'object') return;
      (out.data = out.data || {})[k] = { id: k, type: a.type === 'application/octet-stream' ? a.type : 'text/plain', name: nameStr(a.name, LIMITS.name, 'data'), bytes: clamp(Math.round(num(a.bytes, 0)), 0, DATA_BYTES) };
    });
    pages.slice(0, LIMITS.pages).forEach(function (p) { var d = sanitizeDoc(p, errors); if (d) out.pages.push(d); });
    if (!out.pages.length) return { ok: false, errors: ['No page in this project could be read.'] };
    var seenPage = {};
    out.pages.forEach(function (p) { if (p.id) { if (seenPage[p.id]) delete p.id; else seenPage[p.id] = 1; } });
    out.activePage = clamp(Math.round(num(raw.activePage, 0)), 0, out.pages.length - 1);
    (Array.isArray(raw.sizeHistory) ? raw.sizeHistory.slice(-LIMITS.history) : []).forEach(function (e) { var s = sizeEntry(e, errors); if (s) out.sizeHistory.push(s); });
    missingPhotos(out, errors);
    return { ok: true, errors: errors, project: out };
  }

  /* ---------- Design packs (.jepack) ---------- */
  function u8(str) { return new TextEncoder().encode(str); }
  /* Writes every photo and all history of the project it is given. A file that leaves the device is cleaned first
     (LE.filesOut, le-files-out.js), which passes the cleaned copy and its photos here as opts.blobs. */
  function exportFile(project, opts) {
    opts = opts || {};
    if (!LE.files) return gate().then(function () { return exportFile(project, opts); });
    var check = validate(JSON.parse(JSON.stringify(project)));
    if (!check.ok) return Promise.reject(new Error(check.errors[0]));
    var clean = check.project;
    var ids = Object.keys(clean.assets);
    /* Non-image assets the expert data points at (LUT text): found in the store, listed in project.data, written to data/. */
    var extra = assetIds(clean).filter(function (id) { return !clean.assets[id]; }).slice(0, 32), dataFiles = [];
    return Promise.all(extra.map(function (id) {
      return assetRecord(id).then(function (rec) {
        if (!rec || !rec.blob || /^image\//.test(rec.type || rec.blob.type || '') || rec.blob.size > DATA_BYTES) return;
        return rec.blob.arrayBuffer().then(function (buf) {
          (clean.data = clean.data || {})[id] = { id: id, type: rec.type === 'application/octet-stream' ? rec.type : 'text/plain', name: String(rec.name || 'data').slice(0, LIMITS.name), bytes: rec.blob.size };
          dataFiles.push({ name: 'data/' + id + '.bin', data: new Uint8Array(buf) });
        });
      }, function () {});
    })).then(function () { return Promise.all(ids.map(function (id) {
      var inline = opts.blobs && opts.blobs[id];
      return (inline ? Promise.resolve(inline) : getAsset(id)).then(function (blob) {
        if (!blob) throw new Error('A photo in this design is missing from this device.');
        return blob.arrayBuffer().then(function (buf) {
          return { name: 'assets/' + id + '.' + (IMAGE_TYPES[clean.assets[id].type] || 'bin'), data: new Uint8Array(buf) };
        });
      });
    })); }).then(function (files) {
      files = files.concat(dataFiles);
      files.unshift({ name: 'project.json', data: u8(JSON.stringify(clean, null, 1)) });
      files.unshift({ name: 'mimetype', data: u8(LE.files.KINDS.pack.mime) });
      var thumb = opts.thumb ? opts.thumb.arrayBuffer().then(function (b) { files.push({ name: 'thumbnail.png', data: new Uint8Array(b) }); }) : Promise.resolve();
      return thumb.then(function () {
        if (!LE.zip) throw new Error('Packing is not available.');
        log('exported', project.id, { bytes: files.reduce(function (s, f) { return s + f.data.length; }, 0) });
        return new Blob([LE.zip(files)], { type: 'application/zip' });
      });
    });
  }

  function decodes(blob) {
    if (window.createImageBitmap) {
      return createImageBitmap(blob).then(function (bmp) { var ok = { width: bmp.width, height: bmp.height }; if (bmp.close) bmp.close(); return ok; });
    }
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(blob), img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); res({ width: img.naturalWidth, height: img.naturalHeight }); };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('decode')); };
      img.src = url;
    });
  }
  function inPack(n) { return n === 'project.json' || n === 'thumbnail.png' || /^assets\/[a-f0-9]{64}\.[a-z0-9]{2,5}$/.test(n) || /^data\/[a-f0-9]{64}\.bin$/.test(n); }
  /* One photo of a pack: the right bytes, a real picture of a safe size (from its header), and one this browser can show.
     → { blob, width, height, type }, null when it is not a picture at all, or { odd: true } when this browser cannot show it. */
  function readPhoto(id, data) {
    var pic = LE.files.checkImage(data);
    var blob = new Blob([data], { type: pic.type || 'application/octet-stream' });
    return hash(blob).then(function (h) {
      if (h !== id) throw new Error('A photo in this design pack does not match its fingerprint, so it was not opened.');
      if (!pic.type) return null;
      if (!pic.ok) throw new Error(pic.message);
      return decodes(blob).then(function (dim) { return { blob: blob, width: dim.width, height: dim.height, type: pic.type }; }, function () { return { odd: true }; });
    });
  }
  function readFile(file) {
    if (!file) return Promise.reject(new Error('Choose a design pack (.jepack).'));
    if (file.size > LIMITS.totalBytes) return Promise.reject(new Error('This design pack is larger than 600 MB.'));
    return gate().then(function () { return toBuffer(file); }).then(function (buf) { return LE.files.unzip(buf, { only: inPack }); }).then(function (files) {
      var json = files['project.json'];
      if (!json) throw new Error('This file has no design inside.');
      if (json.length > LIMITS.json) throw new Error('The design in this file is larger than 12 MB.');
      var check = validate(new TextDecoder().decode(json));
      if (!check.ok) throw new Error(check.errors[0]);
      var project = check.project;
      var byId = {};
      Object.keys(files).forEach(function (n) {
        var m = /^assets\/([a-f0-9]{64})\.[a-z0-9]{2,5}$/.exec(n);
        if (m) byId[m[1]] = files[n];
      });
      var blobs = {}, dataBlobs = {}, ids = Object.keys(project.assets), out = '';
      if (ids.some(function (id) { return !byId[id]; })) throw new Error('A photo is missing from this design pack.');
      /* A few at a time, so many large photos are never unpacked in memory at once. */
      function next() {
        if (!ids.length) return null;
        var some = [], px = 0;
        while (ids.length && some.length < 6 && px < 5e7) { var i = LE.files.imageInfo(byId[ids[0]]); px += i ? i.width * i.height : 0; some.push(ids.shift()); }
        return Promise.all(some.map(function (id) {
          return readPhoto(id, byId[id]).then(function (r) {
            if (!r || r.odd) { delete project.assets[id]; out = out || (r ? 'A photo in this file could not be read by this browser, so it was left out.' : 'A photo in this file is not a picture, so it was left out.'); return; }
            var a = project.assets[id];
            a.width = r.width; a.height = r.height; a.bytes = r.blob.size; a.type = r.type;
            blobs[id] = r.blob;
          });
        })).then(next);
      }
      return Promise.resolve(next()).then(function () {
        if (out) { check.errors.unshift(out); missingPhotos(project, check.errors); }
        return Promise.all(Object.keys(project.data || {}).map(function (id) {
          var raw = files['data/' + id + '.bin'], meta = project.data[id];
          if (!raw || raw.length > DATA_BYTES) { delete project.data[id]; return null; }
          var blob = new Blob([raw], { type: meta.type });
          return hash(blob).then(function (hh) { if (hh === id) { meta.bytes = blob.size; dataBlobs[id] = blob; } else delete project.data[id]; });
        }));
      }).then(function () {
        var t = files['thumbnail.png'], ti = t && LE.files.imageInfo(t);
        return { project: project, blobs: blobs, data: dataBlobs, warnings: check.errors, thumb: ti && Math.max(ti.width, ti.height) <= 4096 ? new Blob([t], { type: ti.type }) : null };
      });
    });
  }
  function importFile(file, opts) {
    opts = opts || {};
    return readFile(file).then(function (res) {
      var project = res.project;
      return Promise.all(Object.keys(res.blobs).map(function (id) {
        var a = project.assets[id];
        return putAsset({ blob: res.blobs[id], name: a.name, type: a.type, width: a.width, height: a.height, source: a.source });
      }).concat(Object.keys(res.data || {}).map(function (id) {
        return putAsset({ blob: res.data[id], name: project.data[id].name, type: project.data[id].type });
      }))).then(function () { return get('projects', project.id).catch(function () { return null; }); }).then(function (exists) {
        if (exists && !opts.replace) {
          project.id = uid('d');
          project.name = project.name + ' (imported)';
        }
        /* A device that will not keep it (no room, storage off): the design still opens; save() has said so once. */
        return save(project, { thumb: res.thumb, revive: true }).catch(function (err) { try { console.warn('Imported design not saved', err); } catch (e) {} });
      }).then(function () {
        log('imported', project.id, { warnings: res.warnings.length });
        project.warnings = res.warnings;
        return project;
      });
    });
  }

  LE.project = {
    gate: gate, SCHEMA: SCHEMA, VERSION: VERSION, LIMITS: LIMITS,
    create: create, blankPage: blankPage, hash: hash, fingerprint: fingerprint, assetIds: assetIds,
    list: list, search: search, card: cardById, setThumb: setThumb, knownCount: knownCount, open: open, save: save, rename: rename, duplicate: duplicate, remove: remove,
    DB_NAME: DB_NAME, CARDS_DB: CARDS_DB, upgrade: upgrade, migrate: migrate,
    /* For the storage manager (le-pwa-more.js): every card of a store ('cards' or 'vcards'), and dropping some. */
    cardRows: function (store) { return CARD_STORES[store] ? all(store) : Promise.reject(new Error('Not a card store.')); },
    dropCards: function (store, keys) { return CARD_STORES[store] && keys.length ? dropAll(store, keys) : Promise.resolve(); },
    snapshot: snapshot, versions: versions, versionList: versionList, version: version, keepCount: keepCount, setKeepCount: setKeepCount, restore: restore, ledger: ledger, log: log, usage: usage, gc: gc, brandKit: brandKit, saveBrandKit: saveBrandKit,
    putAsset: putAsset, getAsset: getAsset, assetRecord: assetRecord, assets: assets,
    /* 'device' normally; 'memory' when the browser keeps nothing (work lives until the tab closes). */
    storage: function () { return memAll ? 'memory' : 'device'; },
    /* true while designs saved before may be on the device but their database would not open; retry() asks again. */
    unopened: function () { return memAll && memWhy === 'failed'; },
    retry: retry,
    validate: validate, bgFrom: bgFrom, sanitizeSvg: sanitizeSvg, linkOf: linkSpec, exportFile: exportFile, readFile: readFile, importFile: importFile
  };
  /* The storage manager may have loaded first; take its "versions kept" setting now (it calls setKeepCount on change). */
  try { if (window.LEPwa && typeof LEPwa.limits === 'function') setKeepCount(LEPwa.limits().versions); } catch (e) { /* defaults stand */ }
})();

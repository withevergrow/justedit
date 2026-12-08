/* JustEdit: the template catalog client (docs/TEMPLATE-CATALOG.md), module "tplcatalog" (a dependency of "templates").
   Reads assets/data/templates/gallery/catalog.json (the pointer, always from the network) and the content-addressed shards it
   names; downloads only the shards it does not hold, verifies each one's size and sha256 (Web Crypto) and schema, and swaps
   the whole list in at once. The last good catalog lives in Cache Storage (le-templates-v1) for offline use; with nothing
   stored and no network it falls back to gallery/index.json. Never blocks: a stored list is returned at once and checked
   behind it. API: LE.templateCatalog.get(), refresh({ force, reason }), on(fn), state(). */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  if (LE.templateCatalog) return;
  var BASE = 'assets/data/templates/gallery/';
  var CACHE = 'le-templates-v1';
  var KIND = /^(justedit|localeditor)-template-catalog$/, SCHEMA = 1;
  var LIMIT = { pointer: 64 * 1024, shard: 2 * 1024 * 1024, total: 8 * 1024 * 1024, shards: 64, items: 5000, news: 200 };
  var KINDS = { taxonomy: 1, order: 1, search: 1, items: 1 };
  var ID = /^[a-z0-9][a-z0-9-]{1,63}$/, NAME = /^[a-z0-9-]{1,40}$/, HEX64 = /^[a-f0-9]{64}$/, VER = /^[a-f0-9]{16}$/;
  var FIELDS = ['id', 'name', 'size', 'style', 'cats', 'tags', 'ultra', 'brand', 'rev', 'trad'];
  var EVERY = { panel: 5 * 60000, auto: 30 * 60000 };
  var LS = 'le-tplcat-checked';
  var ST = { cur: null, stored: null, first: null, job: null, subs: [], checked: 0 };

  function root() { var r = document.documentElement.getAttribute('data-root') || '../'; return r.charAt(r.length - 1) === '/' ? r : r + '/'; }
  function abs(rel) { return new URL(root() + BASE + rel, location.href).href; }
  function noop() {}
  function fail(msg) { throw new Error('Template catalog: ' + msg); }
  function online() { return navigator.onLine !== false; }
  function saveData() { var c = navigator.connection; return !!(c && c.saveData); }
  function plainObj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }

  /* ---------- Network and hashing ---------- */
  function fetchBytes(url, mode, max) {
    var ctrl = window.AbortController ? new AbortController() : null;
    var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, 8000);
    var init = { credentials: 'same-origin', cache: mode || 'default' };
    if (ctrl) init.signal = ctrl.signal;
    return fetch(url, init).then(function (r) {
      if (!r.ok) fail(r.status + ' for ' + url);
      if (Number(r.headers.get('content-length')) > max) fail('too large ' + url);
      return r.arrayBuffer();
    }).then(function (b) { clearTimeout(t); if (b.byteLength > max) fail('too large ' + url); return b; }, function (e) { clearTimeout(t); throw e; });
  }
  function sha256(buf) {
    var s = window.crypto && crypto.subtle;
    if (!s) return Promise.reject(new Error('Template catalog: no Web Crypto here, cannot verify'));
    return s.digest('SHA-256', buf).then(function (h) {
      return Array.prototype.map.call(new Uint8Array(h), function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join('');
    });
  }
  function parse(buf) { return JSON.parse(new TextDecoder().decode(buf)); }

  /* ---------- Validation: every byte from the network or a cache is untrusted ---------- */
  function checkPointer(p) {
    if (!plainObj(p) || !KIND.test(p.kind)) fail('not a catalog');
    if (p.schema !== SCHEMA) fail('schema ' + p.schema + ' is not supported');
    if (!VER.test(p.version || '')) fail('bad version');
    var at = Date.parse(p.publishedAt);
    if (!Array.isArray(p.shards) || !p.shards.length || p.shards.length > LIMIT.shards) fail('bad shard list');
    var total = 0, names = {}, count = { taxonomy: 0, order: 0, search: 0, items: 0 };
    var shards = p.shards.map(function (s) {
      if (!plainObj(s) || !NAME.test(s.name || '') || !KINDS[s.kind] || !HEX64.test(s.sha256 || '')) fail('bad shard');
      /* The path is fixed by name and hash: nothing outside catalog/ can be named. */
      if (s.path !== 'catalog/' + s.name + '.' + s.sha256.slice(0, 12) + '.json') fail('bad shard path');
      if (!(s.bytes > 0 && s.bytes <= LIMIT.shard && s.bytes === Math.floor(s.bytes))) fail('bad shard size');
      if (names[s.name]) fail('shard twice: ' + s.name);
      names[s.name] = 1; count[s.kind]++; total += s.bytes;
      return { name: s.name, kind: s.kind, path: s.path, sha256: s.sha256, bytes: s.bytes };
    });
    if (total > LIMIT.total) fail('too large');
    if (count.taxonomy !== 1 || count.order !== 1 || count.search > 1 || count.items < 1) fail('missing shards');
    var news = null;
    if (plainObj(p.news) && Array.isArray(p.news.added) && !isNaN(Date.parse(p.news.at))) {
      news = { at: new Date(Date.parse(p.news.at)).toISOString(), added: p.news.added.filter(function (x) { return typeof x === 'string' && ID.test(x); }).slice(0, LIMIT.news) };
    }
    return { version: p.version, publishedAt: isNaN(at) ? 0 : at, shards: shards, news: news };
  }
  function ids(a, n) { return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string' && ID.test(x); }).slice(0, n || LIMIT.items) : []; }
  function objs(a) { return Array.isArray(a) ? a.filter(plainObj).slice(0, LIMIT.items) : []; }
  function words(o, list) {
    var out = Object.create(null);
    if (!plainObj(o)) return out;
    Object.keys(o).slice(0, 500).forEach(function (k) {
      if (!/^[a-z0-9-]{1,40}$/.test(k)) return;
      var v = o[k];
      if (list) { if (Array.isArray(v)) out[k] = v.filter(function (w) { return typeof w === 'string'; }).map(function (w) { return w.replace(/[<>]/g, '').toLowerCase().slice(0, 40); }).slice(0, 10); }
      else if (typeof v === 'string') out[k] = v.replace(/[<>]/g, '').toLowerCase().slice(0, 200);
    });
    return out;
  }
  function checkShard(kind, j) {
    if (!plainObj(j) || j.kind !== kind) fail('shard is not ' + kind);
    if (kind === 'taxonomy') {
      if (!Array.isArray(j.sizes)) fail('no sizes');
      return { sizes: objs(j.sizes), categories: objs(j.categories), seasons: objs(j.seasons), traditions: objs(j.traditions) };
    }
    if (kind === 'order') {
      if (!Array.isArray(j.order)) fail('no order');
      return { order: ids(j.order), featured: ids(j.featured, 1000), lead: ids(j.lead, 20) };
    }
    if (kind === 'search') return { sizeAliases: words(j.sizeAliases), synonyms: words(j.synonyms, true) };
    if (!Array.isArray(j.items) || j.items.length > LIMIT.items) fail('bad items');
    /* Known fields only, copied one by one (a "__proto__" key in the JSON stays a plain value). */
    return {
      items: j.items.filter(function (t) { return plainObj(t) && typeof t.id === 'string' && ID.test(t.id); }).map(function (t) {
        var o = {};
        FIELDS.forEach(function (k) { if (t[k] !== undefined) o[k] = t[k]; });
        return o;
      })
    };
  }
  /* The shards of one version, as the gallery index (the format of index.json) plus search and lead. */
  function assemble(p, parts) {
    var tax = null, ord = null, search = null, byId = Object.create(null), seq = [];
    p.shards.forEach(function (s, i) {
      var v = parts[i];
      if (s.kind === 'taxonomy') tax = v; else if (s.kind === 'order') ord = v; else if (s.kind === 'search') search = v;
      else v.items.forEach(function (t) { if (byId[t.id]) fail('template twice: ' + t.id); byId[t.id] = t; seq.push(t.id); });
    });
    if (seq.length > LIMIT.items) fail('too many templates');
    var list = [], used = Object.create(null);
    ord.order.concat(seq).forEach(function (id) { if (byId[id] && !used[id]) { used[id] = 1; list.push(byId[id]); } });
    var rank = Object.create(null);
    ord.featured.forEach(function (id, i) { if (!rank[id]) rank[id] = i + 1; });
    list.forEach(function (t) { if (rank[t.id]) t.feat = rank[t.id]; else delete t.feat; });
    if (!list.length) fail('no templates');
    return { v: 1, sizes: tax.sizes, categories: tax.categories, seasons: tax.seasons, traditions: tax.traditions, templates: list,
      search: search || { sizeAliases: Object.create(null), synonyms: Object.create(null) }, lead: ord.lead };
  }
  function verified(s, buf) {
    if (!buf || buf.byteLength !== s.bytes) return Promise.resolve(null);
    return sha256(buf).then(function (h) { return h === s.sha256 ? checkShard(s.kind, parse(buf)) : null; });
  }

  /* ---------- The stored catalog (le-templates-v1): shards by URL, then one record naming the version ---------- */
  function store() { return window.caches ? caches.open(CACHE) : Promise.reject(new Error('no Cache Storage')); }
  function recordUrl() { return abs('__tplcat/current'); }
  function storedBuf(c, s) { return c.match(abs(s.path)).then(function (r) { return r ? r.arrayBuffer() : null; }); }
  function readStored() {
    return store().then(function (c) {
      return c.match(recordUrl()).then(function (r) { return r ? r.json() : null; }).then(function (rec) {
        if (!rec || !rec.pointer) return null;
        var p = checkPointer(rec.pointer);
        return Promise.all(p.shards.map(function (s) { return storedBuf(c, s).then(function (b) { return verified(s, b); }); })).then(function (parts) {
          /* One shard missing or changed: the stored catalog is not used at all (never half of one version). */
          if (parts.some(function (x) { return !x; })) return null;
          return { version: p.version, publishedAt: p.publishedAt, news: p.news, data: assemble(p, parts), source: 'cache', raw: rec.pointer };
        });
      });
    });
  }
  function locked(fn) { return navigator.locks && navigator.locks.request ? navigator.locks.request('le-tplcat', fn) : fn(); }
  function commit(p, raw, bufs) {
    return locked(function () {
      return store().then(function (c) {
        return c.match(recordUrl()).then(function (r) { return r ? r.json() : null; }).catch(function () { return null; }).then(function (rec) {
          /* Never replace a newer catalog (another tab may have stored one) with an older one. */
          var have = rec && rec.pointer && Date.parse(rec.pointer.publishedAt);
          if (have && rec.pointer.version !== p.version && have > p.publishedAt) return false;
          return Promise.all(p.shards.map(function (s, i) {
            return c.put(abs(s.path), new Response(bufs[i], { headers: { 'content-type': 'application/json', 'x-le-bytes': String(s.bytes) } }));
          })).then(function () {
            return c.put(recordUrl(), new Response(JSON.stringify({ pointer: raw, at: Date.now() }), { headers: { 'content-type': 'application/json' } }));
          }).then(function () {
            var keep = {};
            p.shards.forEach(function (s) { keep[abs(s.path)] = 1; });
            return c.keys().then(function (keys) {
              return Promise.all(keys.filter(function (k) { return k.url.indexOf(abs('catalog/')) === 0 && !keep[k.url]; }).map(function (k) { return c.delete(k); }));
            });
          }).then(function () { return true; });
        });
      });
    });
  }

  /* ---------- Checking for a new version ---------- */
  function shardBuf(s) {
    var url = abs(s.path);
    var tryNet = function (mode) { return fetchBytes(url, mode, LIMIT.shard).then(function (b) { return verified(s, b).then(function (v) { return v ? { buf: b, val: v } : null; }); }); };
    return store().then(function (c) { return storedBuf(c, s); }).catch(function () { return null; }).then(function (b) {
      return b ? verified(s, b).then(function (v) { return v ? { buf: b, val: v, had: true } : null; }) : null;
    }).then(function (got) {
      if (got) return got;
      /* A copy that does not match its hash (a cache in between) is asked for once more, past every cache. */
      return tryNet('default').then(function (r) { return r || tryNet('reload'); }).then(function (r) { if (!r) fail('hash mismatch for ' + s.path); return r; });
    });
  }
  function install(p, raw) {
    return Promise.all(p.shards.map(shardBuf)).then(function (got) {
      var data = assemble(p, got.map(function (g) { return g.val; }));
      var next = { version: p.version, publishedAt: p.publishedAt, news: p.news, data: data, source: 'network', raw: raw };
      return commit(p, raw, got.map(function (g) { return g.buf; })).catch(function () { return true; }).then(function (ok) {
        if (ok === false) return { changed: false, older: true };
        var downloaded = got.filter(function (g) { return !g.had; }).length;
        swap(next);
        try { if (ST.bc) ST.bc.postMessage({ type: 'committed', version: p.version }); } catch (e) {}
        return { changed: true, version: p.version, downloaded: downloaded };
      });
    });
  }
  function lastChecked(reason) {
    var t = ST.checked;
    if (reason === 'start') { try { t = Math.max(t, Number(localStorage.getItem(LS)) || 0); } catch (e) {} }
    return t;
  }
  function markChecked() { ST.checked = Date.now(); try { localStorage.setItem(LS, String(ST.checked)); } catch (e) {} }
  function check(o) {
    o = o || {};
    if (ST.job) return ST.job;
    if (!online()) return Promise.resolve({ changed: false, offline: true });
    var bg = o.reason === 'start' || o.reason === 'online' || o.reason === 'visible';
    if (!o.force && bg && saveData()) return Promise.resolve({ changed: false, skipped: true });
    /* A failed attempt counts too, so a missing pointer is not asked for on every redraw. */
    if (!o.force && ST.cur && Date.now() - Math.max(lastChecked(o.reason), ST.tried || 0) < (bg ? EVERY.auto : EVERY.panel)) return Promise.resolve({ changed: false, skipped: true });
    ST.tried = Date.now();
    ST.job = fetchBytes(abs('catalog.json'), 'no-store', LIMIT.pointer).then(function (buf) {
      var raw = parse(buf);
      var p = checkPointer(raw);
      markChecked();
      if (ST.cur && ST.cur.version === p.version) { ST.cur.news = p.news; return { changed: false, version: p.version }; }
      /* The edge may hand out the previous pointer for up to a minute after a publish: never step back. */
      if (ST.cur && ST.cur.source !== 'legacy' && ST.cur.publishedAt > p.publishedAt) return { changed: false, older: true };
      return install(p, raw);
    }).then(function (r) { ST.job = null; ST.error = null; return r; }, function (err) { ST.job = null; ST.error = String(err && err.message || err); throw err; });
    return ST.job;
  }

  /* ---------- State and events ---------- */
  function swap(next) {
    var prev = ST.cur;
    ST.cur = next;
    var had = Object.create(null);
    if (prev) prev.data.templates.forEach(function (t) { had[t.id] = 1; });
    var added = prev ? next.data.templates.filter(function (t) { return !had[t.id]; }).map(function (t) { return t.id; }) : [];
    var ev = { version: next.version, count: next.data.templates.length, added: added, data: next.data, news: next.news, from: prev ? prev.version : null };
    ST.subs.slice().forEach(function (fn) { try { fn(ev); } catch (e) { console.error(e); } });
    try { window.dispatchEvent(new CustomEvent('le-templates-updated', { detail: { version: ev.version, count: ev.count, added: added.length } })); } catch (e) {}
  }
  function stored() {
    if (!ST.stored) ST.stored = readStored().catch(function () { return null; }).then(function (c) { if (c && !ST.cur) ST.cur = c; return c; });
    return ST.stored;
  }
  function legacy() {
    return fetchBytes(abs('index.json'), 'default', LIMIT.total).then(function (b) {
      var j = parse(b);
      if (!plainObj(j) || !Array.isArray(j.templates) || !Array.isArray(j.sizes)) fail('index.json is damaged');
      var data = { v: 1, sizes: objs(j.sizes), categories: objs(j.categories), seasons: objs(j.seasons), traditions: objs(j.traditions), templates: objs(j.templates), search: null, lead: null };
      if (!ST.cur) ST.cur = { version: 'legacy', publishedAt: 0, news: null, data: data, source: 'legacy' };
      return ST.cur;
    });
  }
  function get() {
    return stored().then(function () {
      if (ST.cur) return ST.cur;
      if (!ST.first) {
        ST.first = check({ force: true, reason: 'first' }).catch(noop).then(function () { return ST.cur || legacy(); });
        ST.first.then(function () { ST.first = null; }, function () { ST.first = null; });
      }
      return ST.first;
    });
  }
  function refresh(o) { return stored().then(function () { return check(o || {}); }); }

  LE.templateCatalog = {
    get: get,
    refresh: refresh,
    on: function (fn) { ST.subs.push(fn); return function () { ST.subs = ST.subs.filter(function (f) { return f !== fn; }); }; },
    state: function () { var c = ST.cur; return { version: c ? c.version : null, source: c ? c.source : null, publishedAt: c ? c.publishedAt : 0, count: c ? c.data.templates.length : 0, checked: ST.checked, error: ST.error || null, busy: !!ST.job }; },
    /* Tests: forget what this tab holds in memory (the stored catalog stays). */
    _reset: function () { ST.cur = null; ST.stored = null; ST.first = null; ST.checked = 0; ST.tried = 0; }
  };

  /* Other tabs: a committed version is read from the shared cache, no download. */
  try {
    ST.bc = new BroadcastChannel('le-tplcat');
    ST.bc.onmessage = function (m) {
      var d = m.data || {};
      if (d.type !== 'committed' || !VER.test(d.version || '') || (ST.cur && ST.cur.version === d.version)) return;
      readStored().then(function (c) { if (c && c.version === d.version && (!ST.cur || ST.cur.source === 'legacy' || c.publishedAt >= ST.cur.publishedAt)) swap(c); }).catch(noop);
    };
  } catch (e) { ST.bc = null; }
  /* App start (only for people who already have a catalog: first use waits for the gallery), back online, tab shown again. */
  stored().then(function (c) { if (c) check({ reason: 'start' }).catch(noop); });
  window.addEventListener('online', function () { if (ST.cur) check({ reason: 'online' }).catch(noop); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && ST.cur) check({ reason: 'visible' }).catch(noop); });
})();

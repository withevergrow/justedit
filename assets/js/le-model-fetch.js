/* JustEdit: download an on-device AI model from its pinned public sources, verify it, keep it.  window.LE.modelFetch
 *
 * Owner's rule (18 Nov 2026, Dec 2026): every AI model comes from Hugging Face first (a resolve URL pinned to a commit,
 * never `main`; Evergrow's own repository withevergrow/justedit-models for files with no copy from their publisher), then
 * a byte-identical public GitHub file where one exists (raw.githubusercontent.com; release downloads are refused by
 * browsers, no CORS), then this site's own copy, then agents.justedit.io (a 404 there just moves on). Every file is checked
 * against the SHA-256 and byte size recorded in its catalogue entry before it is used or stored; a mismatch is refused and
 * the next source is tried. Nothing is requested until the person starts the download (the "no third-party requests"
 * rule). The verified file is kept in Cache Storage 'le-models-v1' under this site's own URL for the file (entry.key), so
 * it then works offline and the storage manager lists it (x-le-model). Requests carry no referrer, and third-party
 * requests no cookies.
 *
 *   entry: { id, key (site-relative path of the file on this site), bytes, sha256, label, sources: [{ url, host }] }
 *          host: 'huggingface' | 'github' | 'site'; a site-relative url is this site's copy.
 *          An entry without a 64-hex sha256 or a positive byte size is refused before any request.
 *   LE.modelFetch.get(entry, { onProgress, signal, root }) -> Promise<{ buf: ArrayBuffer, cached, source, shared }>
 *        onProgress({ stage: 'download', loaded, total, fraction, cached, host })
 *        Rejects with err.code = 'offline' | 'download' | 'integrity' | 'cancelled' | 'missing'.
 *        Concurrent gets of the same file share one download; each caller gets its own buffer.
 *   LE.modelFetch.isCached(entry, root) / remove(entry, root)
 *   LE.modelFetch.hostName(host) -> 'Hugging Face' | 'GitHub' | 'this site'
 *   LE.modelFetch.verify(buf, entry) -> Promise<bool>
 */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.modelFetch) return;
  var CACHE = 'le-models-v1';
  var me = (document.currentScript && document.currentScript.src) || location.href;
  var ROOT = new URL('../../', me).href;
  var NAMES = { huggingface: 'Hugging Face', github: 'GitHub', site: 'this site' };
  var BIG = 50 * 1048576;

  function coded(msg, code) { var e = new Error(msg); e.code = code; return e; }
  function cancelled() { var e = coded('Cancelled', 'cancelled'); e.name = 'AbortError'; return e; }
  function isAbort(e) { return e && (e.name === 'AbortError' || e.code === 'cancelled'); }
  function keyUrl(entry, root) { return new URL(entry.key, root || ROOT).href; }
  function openCache() { return global.caches ? caches.open(CACHE).catch(function () { return null; }) : Promise.resolve(null); }
  function hex(buf) { var b = new Uint8Array(buf), s = ''; for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16); return s; }
  function plainHex(entry) { return /^[0-9a-f]{64}$/i.test(String((entry && entry.sha256) || '')); }
  function plainBytes(entry) { var n = entry && entry.bytes; return typeof n === 'number' && n > 0 && Math.floor(n) === n; }
  function hostName(h) { return NAMES[h] || h; }

  /* The one check every byte goes through before it is used or stored: cache hits, this site's copy and every remote
     source alike. No option skips it. */
  function verify(buf, entry) {
    if (!buf || !plainBytes(entry) || buf.byteLength !== entry.bytes) return Promise.resolve(false);
    if (!plainHex(entry)) return Promise.resolve(false);   /* a catalogue entry without a hash is never trusted */
    if (!(global.crypto && crypto.subtle)) return Promise.reject(coded('This browser cannot check downloaded files (no secure context).', 'integrity'));
    return crypto.subtle.digest('SHA-256', buf).then(function (d) { return hex(d) === String(entry.sha256).toLowerCase(); });
  }
  function link(signal, ctl) {
    if (!signal) return function () {};
    if (signal.aborted) { ctl.abort(); return function () {}; }
    var f = function () { ctl.abort(); };
    signal.addEventListener('abort', f, { once: true });
    return function () { signal.removeEventListener('abort', f); };
  }

  /* One source. The buffer is sized from the catalogue (never from Content-Length), and the read stops the moment a source
     sends more than that: the reader is cancelled and the request aborted, so a bad source cannot fill memory. */
  async function fromSource(src, entry, root, onProgress, signal) {
    var url = new URL(src.url, root).href, ext = new URL(url).origin !== location.origin;
    var ctl = new AbortController(), unlink = link(signal, ctl);
    var init = { signal: ctl.signal, cache: 'no-store', credentials: ext ? 'omit' : 'same-origin', referrerPolicy: 'no-referrer' };
    if (ext) init.mode = 'cors';
    try {
      var res = await fetch(url, init);
      if (!res.ok) throw coded(hostName(src.host) + ' answered ' + res.status + '.', res.status === 404 ? 'missing' : 'download');
      var rd = res.body && res.body.getReader ? res.body.getReader() : null;
      if (!rd) throw coded(hostName(src.host) + ': this browser cannot stream downloads.', 'download');
      var total = entry.bytes, loaded = 0, out = new Uint8Array(total);
      for (;;) {
        var r = await rd.read();
        if (r.done) break;
        if (loaded + r.value.length > total) {
          try { rd.cancel().catch(function () {}); } catch (e) { /* already closed */ }
          ctl.abort();
          throw coded(hostName(src.host) + ' sent more than the recorded size', 'integrity');
        }
        out.set(r.value, loaded);
        loaded += r.value.length;
        if (onProgress) onProgress({ stage: 'download', loaded: loaded, total: total, fraction: Math.min(1, loaded / total), cached: false, host: src.host });
      }
      if (loaded !== total) throw coded(hostName(src.host) + ' sent less than the recorded size', 'integrity');
      return out.buffer;
    } finally { unlink(); }
  }

  /* Ask once per page for persistent storage before keeping a big file, so the browser does not evict it first. */
  var persisted = false;
  function persistOnce(bytes) {
    if (persisted || bytes <= BIG) return Promise.resolve();
    persisted = true;
    try { if (navigator.storage && navigator.storage.persist) return navigator.storage.persist().then(function () {}, function () {}); } catch (e) { /* ignore */ }
    return Promise.resolve();
  }

  /* A caller that only knows this site's copy (the text reader's language rows) gets the full source list the build
     pinned for the same file in assets/data/models.json: Hugging Face first, then GitHub, this site and agents.justedit.io.
     Used only when the sha256 and size match, so the check after download is unchanged. */
  async function sourcesFor(entry, root) {
    if (entry.sources.some(function (s) { return /^https:/.test(s.url); })) return entry.sources;
    var pin = null;
    try { pin = await pinned(entry.key, root); } catch (e) { pin = null; }
    if (pin && pin.sha256 === String(entry.sha256).toLowerCase() && pin.bytes === entry.bytes && pin.sources && pin.sources.length) return pin.sources;
    return entry.sources;
  }

  async function load(entry, o, root, key) {
    var cache = await openCache();
    if (cache) {
      var hit = await cache.match(key);
      if (hit) {
        var b = await hit.arrayBuffer();
        if (await verify(b, entry)) { if (o.onProgress) o.onProgress({ stage: 'download', loaded: b.byteLength, total: b.byteLength, fraction: 1, cached: true }); return { buf: b, cached: true, source: 'cache' }; }
        await cache.delete(key);   /* a stored copy that no longer matches is thrown away */
      }
    }
    if (navigator.onLine === false) throw coded('You are offline, and this model has not been downloaded yet.', 'offline');
    var errors = [], bad = false, sources = await sourcesFor(entry, root);
    for (var i = 0; i < sources.length; i++) {
      var src = sources[i];
      if (o.signal && o.signal.aborted) throw cancelled();
      try {
        var buf = await fromSource(src, entry, root, o.onProgress, o.signal);
        if (!(await verify(buf, entry))) { bad = true; errors.push(hostName(src.host) + ': the file did not match its recorded checksum'); continue; }
        if (cache) {
          await persistOnce(buf.byteLength);
          /* No copy: no caller has the buffer (so none can move it to a worker) until this put has finished. */
          try { await cache.put(key, new Response(buf, { headers: { 'content-type': 'application/octet-stream', 'content-length': String(buf.byteLength), 'x-le-model': entry.id, 'x-le-source': src.host } })); } catch (e) { /* no room: it still runs this time */ }
        }
        return { buf: buf, cached: false, source: src.host };
      } catch (e) {
        if (isAbort(e) || (o.signal && o.signal.aborted)) throw cancelled();
        if (e.code === 'integrity') bad = true;
        errors.push(hostName(src.host) + ': ' + (e.code ? e.message : 'no connection'));
      }
    }
    var err = coded(bad ? 'The downloaded model did not match its checksum, so it was not used. ' + errors.join('; ') + '.' :
      'The model could not be downloaded (' + errors.join('; ') + '). Check your connection and try again.', bad ? 'integrity' : errors.every(function (x) { return /answered 404/.test(x); }) ? 'missing' : 'download');
    err.tried = errors;
    throw err;
  }

  /* Callers asking for the same file at the same time share one download. Each gets its own ArrayBuffer (the first the
     original, the others copies made before any caller resumes), so one caller moving its buffer to a worker cannot empty
     another's. A caller's own signal cancels only its wait; the shared download stops when every waiter has gone. */
  var inflight = new Map();
  function get(entry, o) {
    o = o || {};
    if (!entry || !plainHex(entry)) return Promise.reject(coded('This model has no recorded checksum, so it is not downloaded.', 'integrity'));
    if (!plainBytes(entry)) return Promise.reject(coded('This model has no recorded size, so it is not downloaded.', 'integrity'));
    if (!entry.sources || !entry.sources.length) return Promise.reject(coded('This model has no download source.', 'missing'));
    if (o.signal && o.signal.aborted) return Promise.reject(cancelled());
    var root = o.root || ROOT, key = keyUrl(entry, root), id = String(entry.sha256).toLowerCase() + '|' + key;
    var job = inflight.get(id);
    if (!job) {
      var ctl = new AbortController();
      job = { waiters: 0, live: 0, taken: 0, copies: null, ctl: ctl, progress: [] };
      var j = job;
      var shared = { signal: ctl.signal, onProgress: function (p) { j.progress.slice().forEach(function (f) { try { f(p); } catch (e) { /* the caller's own */ } }); } };
      job.p = load(entry, shared, root, key).then(function (r) {
        if (inflight.get(id) === j) inflight.delete(id);
        j.copies = [];
        for (var i = 1; i < j.waiters; i++) j.copies.push(r.buf.slice(0));
        return r;
      }, function (e) { if (inflight.get(id) === j) inflight.delete(id); throw e; });
      inflight.set(id, job);
    }
    var my = job;
    my.waiters++; my.live++;
    if (o.onProgress) my.progress.push(o.onProgress);
    var mine = my.p.then(function (r) {
      var b = my.taken++ === 0 ? r.buf : my.copies.shift();
      return { buf: b, cached: r.cached, source: r.source, shared: my.waiters > 1 };
    });
    if (!o.signal) return mine;
    return new Promise(function (resolve, reject) {
      var done = false;
      var stop = function () {
        if (done) return;
        done = true;
        if (o.onProgress) { var at = my.progress.indexOf(o.onProgress); if (at >= 0) my.progress.splice(at, 1); }
        if (--my.live === 0 && inflight.get(id) === my) { inflight.delete(id); my.ctl.abort(); }
        mine.catch(function () {});
        reject(cancelled());
      };
      o.signal.addEventListener('abort', stop, { once: true });
      mine.then(function (r) { if (done) return; done = true; o.signal.removeEventListener('abort', stop); resolve(r); },
        function (e) { if (done) return; done = true; o.signal.removeEventListener('abort', stop); reject(e); });
    });
  }

  /* The build-time catalogue (assets/data/models.json, scripts/build.js): sha256 and size for every model file, including
     the ones this site ships itself. Loaders whose own catalogue has no hash look their file up here, so they too go
     through verify(). Same-origin and small; read once per page. */
  var pins = null;
  function pinned(key, root) {
    if (!pins) {
      pins = fetch(new URL('assets/data/models.json', root || ROOT).href, { credentials: 'same-origin', referrerPolicy: 'no-referrer' })
        .then(function (r) { return r.ok ? r.json() : { models: [] }; })
        .then(function (j) { var m = {}; (j.models || []).forEach(function (e) { if (e && e.key) m[e.key] = e; }); return m; });
      pins.catch(function () { pins = null; });
    }
    return pins.then(function (m) { return m[key] || null; }, function () { return null; });
  }

  LE.modelFetch = {
    pinned: pinned,
    CACHE: CACHE,
    get: get,
    verify: verify,
    hostName: hostName,
    inflight: function () { return inflight.size; },
    isCached: function (entry, root) { return openCache().then(function (c) { return c ? c.match(keyUrl(entry, root)) : null; }).then(function (r) { return !!r; }, function () { return false; }); },
    remove: function (entry, root) { return openCache().then(function (c) { return c ? c.delete(keyUrl(entry, root)) : false; }); }
  };
})(window);

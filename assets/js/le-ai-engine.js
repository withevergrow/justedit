/* JustEdit AI engine loader (docs/DEPLOY.md, "The compressed AI engine"). Used by every worker that starts onnxruntime-web,
 * by the offline worker's pack downloads (scripts/build.js puts this file into sw.js) and by le-downloads.js.
 *
 * The engine files (assets/vendor/ort/, ort-webgpu/) are too big for CloudFront to compress, so Brotli copies of them sit at
 * assets/engine/, sent with Content-Encoding: br: 1.8 MB for 11.2 MB, 4.2 MB for 28.7 MB. A copy is only used when every
 * byte of it checks out (HTTP ok, the start of a WebAssembly file, the exact length, the SHA-256). Anything else (missing,
 * damaged, stalled, sent without its header, blocked, switched off) and the full file is used, at its old address, the old
 * way, without a word.
 *
 *   LEAiEngine.ready(url)          in a worker, before ONNX Runtime starts: makes `url` (the full file's address) answerable from
 *                                  this device. Never rejects. The next fetch(url) in this worker is then answered from here.
 *                                  Posts { type: 'engine', loaded, total, fraction } while it downloads (total: real transfer).
 *   LEAiEngine.download(url, o)    anywhere: true when the full file is now in Cache Storage; false: use the full address.
 *                                  o: { signal, onBytes(decoded bytes since the last call) }
 *
 * The good copy is kept in Cache Storage under the FULL file's address, so offline packs, the storage manager, the download
 * sizes and devices that already hold the full file need to know nothing about any of this.
 * Memory: the bytes go through to Cache Storage and from there into the streaming compiler, checked on the way: no copy of the
 * file is ever held here. A half-finished or wrong file errors that stream, and Cache Storage keeps nothing of it.
 *
 * THE OFF SWITCH: assets/engine/engine.json, { "compressed": false }. It is asked for before each download, never cached. */
(function (g) {
  'use strict';
  /* Made by scripts/engine-files.js, which checks this table against the files. `packed` is the transfer size. */
  var FILES = {
    'assets/vendor/ort/ort-wasm-simd-threaded.wasm': { copy: 'assets/engine/ort-71aef04959c5c1b6.wasm', bytes: 11210254, packed: 1801878, sha256: '71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4' },
    'assets/vendor/ort-webgpu/ort-wasm-simd-threaded.asyncify.wasm': { copy: 'assets/engine/ort-webgpu-ca319e9539cd0f1e.wasm', bytes: 28747738, packed: 4182412, sha256: 'ca319e9539cd0f1e291cf56074760121eaf39650f5dbf84b6e52c07f4b2944ec' }
  };
  if (g.LEAiEngine) return;

  var CACHE = 'le-models-v1', NOTES = 'le-engine-v1', SWITCH = 'assets/engine/engine.json';
  var T = { stall: 15000, flag: 6000, whole: 120000, skip: 12 * 3600 * 1000 };   /* ms; skip: how long a failed copy is left alone */

  /* ---------- SHA-256, a chunk at a time (crypto.subtle wants the whole file in memory at once) ---------- */
  var K = null;
  function Sha256() {
    if (!K) {
      K = new Int32Array(64);
      for (var p = 2, n = 0; n < 64; p++) { for (var d = 2; d * d <= p && p % d; d++) { /* next */ } if (d * d > p) K[n++] = (Math.pow(p, 1 / 3) % 1) * 4294967296; }
    }
    this.h = new Int32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    this.w = new Int32Array(64); this.buf = new Uint8Array(64); this.used = 0; this.total = 0;
  }
  Sha256.prototype.blocks = function (u, at, end) {
    var w = this.w, h = this.h, k = K;
    for (; at + 64 <= end; at += 64) {
      var i, a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], q = h[6], s = h[7];
      for (i = 0; i < 16; i++) { var o = at + i * 4; w[i] = (u[o] << 24) | (u[o + 1] << 16) | (u[o + 2] << 8) | u[o + 3]; }
      for (; i < 64; i++) {
        var x = w[i - 15], y = w[i - 2];
        w[i] = (w[i - 16] + w[i - 7] + (((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) + (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10))) | 0;
      }
      for (i = 0; i < 64; i++) {
        var t1 = (s + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & q)) + k[i] + w[i]) | 0;
        var t2 = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        s = q; q = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += q; h[7] += s;
    }
    return at;
  };
  Sha256.prototype.update = function (u) {
    var at = 0;
    this.total += u.length;
    if (this.used) {
      at = Math.min(64 - this.used, u.length);
      this.buf.set(u.subarray(0, at), this.used); this.used += at;
      if (this.used < 64) return this;
      this.blocks(this.buf, 0, 64); this.used = 0;
    }
    at = this.blocks(u, at, u.length);
    if (at < u.length) { this.buf.set(u.subarray(at)); this.used = u.length - at; }
    return this;
  };
  Sha256.prototype.hex = function () {
    var pad = new Uint8Array((this.used < 56 ? 64 : 128) - this.used), bits = this.total * 8, v = new DataView(pad.buffer);
    pad[0] = 0x80;
    v.setUint32(pad.length - 8, Math.floor(bits / 4294967296)); v.setUint32(pad.length - 4, bits >>> 0);
    this.update(pad);
    return Array.prototype.map.call(this.h, function (x) { return ('0000000' + (x >>> 0).toString(16)).slice(-8); }).join('');
  };

  /* Node (scripts/engine-files.js, scripts/build.js): the table only. */
  if (typeof module === 'object' && module.exports && typeof g.importScripts !== 'function') { module.exports = { FILES: FILES, Sha256: Sha256 }; return; }

  /* ---------- small things ---------- */
  function fault(why) { var e = new Error('AI engine copy: ' + why); e.fault = why; return e; }
  function find(url) {
    for (var k in FILES) { var i = url.lastIndexOf(k); if (i > 0 && i + k.length === url.length) return { key: k, url: url, root: url.slice(0, i), spec: FILES[k] }; }
    return null;
  }
  function open() { try { return g.caches ? g.caches.open(CACHE).catch(function () { return null; }) : Promise.resolve(null); } catch (e) { return Promise.resolve(null); } }
  function within(p, ms, why, late) {
    return new Promise(function (ok, no) {
      var t = setTimeout(function () { no(fault(why)); if (late) late(); }, ms);
      p.then(function (v) { clearTimeout(t); ok(v); }, function (e) { clearTimeout(t); no(e); });
    });
  }
  /* The full file, already on this device (from here, from an offline pack or from before any of this). A copy of the wrong
     length is thrown out: it cannot start. */
  function held(f) {
    return open().then(function (c) {
      if (!c) return false;
      return c.match(f.url).then(function (r) {
        if (!r) return false;
        if (r.headers.get('x-le-engine') === f.spec.sha256) return true;
        var n = +r.headers.get('x-le-bytes') || (r.headers.get('content-encoding') ? 0 : +r.headers.get('content-length'));
        return (n ? Promise.resolve(n) : r.blob().then(function (b) { return b.size; })).then(function (size) {
          return size === f.spec.bytes || c.delete(f.url).then(function () { return false; });
        });
      });
    }).catch(function () { return false; });
  }
  var flag = null;
  function switchedOn(root) {
    if (!flag) {
      flag = within(g.fetch(root + SWITCH, { cache: 'no-store', credentials: 'same-origin' }), T.flag, 'switch').then(function (r) {
        if (!r.ok) throw fault('switch');
        return r.json();
      }).then(function (j) { return !!j && j.compressed === true; }, function () { flag = null; return false; });
    }
    return flag;
  }
  /* A copy that failed on this device is not tried again for a while (kept in Cache Storage: workers have no session storage). */
  var bad = {};
  function skipKey(f) { return f.root + '__engine/' + f.spec.sha256.slice(0, 16); }
  function skipped(f) {
    if (bad[f.key]) return Promise.resolve(true);
    if (!g.caches) return Promise.resolve(false);
    return g.caches.has(NOTES).then(function (y) {
      if (!y) return false;
      return g.caches.open(NOTES).then(function (c) { return c.match(skipKey(f)); }).then(function (r) { return !!r && Date.now() - (+r.headers.get('x-le-at') || 0) < T.skip; });
    }).catch(function () { return false; });
  }
  function skip(f, why) {
    bad[f.key] = why || 'failed';
    if (g.navigator && g.navigator.onLine === false) return Promise.resolve();
    if (!g.caches) return Promise.resolve();
    return g.caches.open(NOTES).then(function (c) { return c.put(skipKey(f), new Response(bad[f.key], { headers: { 'x-le-at': String(Date.now()) } })); }).catch(function () {});
  }

  /* ---------- the compressed copy ---------- */
  /* One byte stream, checked as it passes: errors (and so leaves nothing behind) unless it is the file, whole. */
  function checker(spec, onBytes) {
    var n = 0, sha = new Sha256(), magic = [0x00, 0x61, 0x73, 0x6d];
    return {
      chunk: function (u) {
        for (var i = 0; n + i < 4 && i < u.length; i++) if (u[i] !== magic[n + i]) throw fault('not a WebAssembly file');
        n += u.length;
        if (n > spec.bytes) throw fault('too long');
        sha.update(u);
        if (onBytes) onBytes(u.length);
      },
      end: function () {
        if (n !== spec.bytes) throw fault('too short');
        if (sha.hex() !== spec.sha256) throw fault('wrong SHA-256');
      }
    };
  }
  async function ask(f, o) {
    var ac = typeof AbortController === 'function' ? new AbortController() : null;
    var stop = function () { if (ac) ac.abort(); };
    if (o.signal) { if (o.signal.aborted) throw aborted(); o.signal.addEventListener('abort', stop, { once: true }); }
    var res = await within(g.fetch(f.root + f.spec.copy, { credentials: 'same-origin', signal: ac ? ac.signal : undefined }), T.stall, 'no answer', stop);
    if (!res.ok) { stop(); throw fault('HTTP ' + res.status); }
    /* Sent without its header: these would be compressed bytes. Stop before they arrive. */
    if (!res.headers.get('content-encoding') && +res.headers.get('content-length') === f.spec.packed) { stop(); throw fault('no Content-Encoding header'); }
    var chk = checker(f.spec, o.onBytes), st = { res: res, stop: stop, done: false, why: null };
    if (!(res.body && res.body.getReader)) {
      st.whole = async function () {
        var u = new Uint8Array(await within(res.arrayBuffer(), T.whole, 'stalled', stop));
        chk.chunk(u); chk.end(); st.done = true;
        return u;
      };
      return st;
    }
    var rd = res.body.getReader();
    st.next = async function () {
      try {
        var r = await within(rd.read(), T.stall, 'stalled', stop);
        if (r.done) { chk.end(); st.done = true; return null; }
        chk.chunk(r.value);
        return r.value;
      } catch (e) { st.why = st.why || e; stop(); throw e; }
    };
    return st;
  }
  function aborted() { var e = new Error('Cancelled'); e.name = 'AbortError'; return e; }
  function headers(f) {
    return { 'content-type': 'application/wasm', 'content-length': String(f.spec.bytes), 'x-le-bytes': String(f.spec.bytes), 'x-le-at': String(Date.now()),
      'x-le-model': 'ai-engine', 'x-le-engine': f.spec.sha256 };
  }
  function streamOf(next) {
    return new ReadableStream({ pull: function (c) { return next().then(function (u) { if (u) c.enqueue(u); else c.close(); }); } });
  }
  /* Into Cache Storage. → true; throws a fault when the file is wrong, any other error when it could not be kept. */
  async function intoCache(f, o) {
    var c = await open();
    if (!c) throw new Error('no Cache Storage');
    var st = await ask(f, o), put;
    try {
      put = c.put(f.url, new Response(st.next ? streamOf(st.next) : await st.whole(), { headers: headers(f) }));
      await put;
    } catch (e) {
      st.stop();
      if (st.why) throw st.why;
      throw e;
    }
    if (!st.done) { await c.delete(f.url); throw fault('not checked'); }
    return true;
  }
  /* No room, or no Cache Storage (a private window): held in memory for this one start, in one buffer. */
  async function intoMemory(f, o) {
    var st = await ask(f, o);
    if (!st.next) return st.whole();
    var out = new Uint8Array(f.spec.bytes), at = 0, u;
    while ((u = await st.next())) { out.set(u, at); at += u.length; }
    return out;
  }
  function locked(f, signal, fn) {
    var L = g.navigator && g.navigator.locks;
    if (!L || !L.request) return fn();
    return L.request('le-ai-engine:' + f.key, signal ? { signal: signal } : {}, fn);
  }
  /* → 'held' (in Cache Storage under the full address) | Uint8Array (memory: true only) | null (use the full address). */
  async function obtain(f, o) {
    if (await held(f)) return 'held';
    if (await skipped(f) || !(await switchedOn(f.root))) return null;
    if (g.navigator && g.navigator.onLine === false) return null;
    return locked(f, o.signal, async function () {
      if (await held(f)) return 'held';   /* another tool just brought it */
      if (await skipped(f)) return null;
      var sent = 0, count = { signal: o.signal, onBytes: function (n) { sent += n; if (o.onBytes) o.onBytes(n); } };
      try {
        try { await intoCache(f, count); return 'held'; }
        catch (e) {
          if (e.fault || e.name === 'AbortError' || !o.memory) throw e;
          if (o.onBytes && sent) o.onBytes(-sent);
          sent = 0;
          return await intoMemory(f, count);
        }
      } catch (e2) {
        if (o.onBytes && sent) o.onBytes(-sent);
        if (o.signal && o.signal.aborted) throw aborted();
        await skip(f, e2.fault || String(e2 && e2.message || e2));
        return null;
      }
    });
  }

  /* ---------- in a worker: answer ONNX Runtime's own request for the file ---------- */
  var served = {}, real = null;
  function serve(f, bytes) {
    served[f.url] = { f: f, bytes: bytes, uses: 0 };
    if (real) return;
    real = g.fetch;
    g.fetch = function (input, init) {
      var s = served[typeof input === 'string' ? input : (input && (input.href || input.url)) || ''], args = arguments;
      return s ? answer(s, args) : real.apply(g, args);
    };
  }
  function answer(s, args) {
    s.uses++;
    var plain = function () { return real.apply(g, args); };
    /* ONNX Runtime asks a second time only when the first answer did not compile: drop it, and use the full file. */
    if (s.uses > 1) {
      s.bytes = null;
      return skip(s.f, 'did not compile').then(open).then(function (c) {
        if (!c) return plain();
        return c.match(s.f.url).then(function (old) {
          if (!old || s.uses > 2) return plain();
          /* out of the cache first: the offline worker would answer with it again; back in when there is no connection */
          return c.delete(s.f.url).then(plain).then(function (r) { if (!r.ok) throw fault('HTTP ' + r.status); return r; }).catch(function () {
            return c.put(s.f.url, old.clone()).catch(function () {}).then(function () { return old; });
          });
        });
      });
    }
    if (s.bytes) {
      var u = s.bytes, at = 0, size = 1 << 20;
      s.bytes = null;
      if (typeof ReadableStream !== 'function') return Promise.resolve(new Response(u, { headers: headers(s.f) }));
      return Promise.resolve(new Response(streamOf(function () { var p = u && at < u.length ? u.subarray(at, at += size) : (u = null); return Promise.resolve(p); }), { headers: headers(s.f) }));
    }
    return open().then(function (c) { return c ? c.match(s.f.url) : null; }).then(function (r) { return r || plain(); }, plain);
  }
  var starting = {};
  function ready(url) {
    var f = find(String(url || ''));
    if (!f) return Promise.resolve('full');
    if (starting[f.url]) return starting[f.url];
    var got = 0, told = 0, spec = f.spec;
    return (starting[f.url] = obtain(f, {
      memory: true,
      onBytes: function (n) {
        got = Math.max(0, got + n);
        var now = Date.now();
        if (now - told < 120 && got < spec.bytes) return;
        told = now;
        var part = Math.min(1, got / spec.bytes);
        try { g.postMessage({ type: 'engine', fraction: part, loaded: Math.round(part * spec.packed), total: spec.packed }); } catch (e) { /* not a worker */ }
      }
    }).then(function (r) {
      if (r) serve(f, r === 'held' ? null : r);
      return r === 'held' ? 'held' : r ? 'memory' : 'full';
    }, function () { return 'full'; }).then(function (how) { delete starting[f.url]; return how; }));
  }
  function download(url, o) {
    var f = find(String(url || ''));
    if (!f) return Promise.resolve(false);
    return obtain(f, Object.assign({}, o || {}, { memory: false })).then(function (r) { return r === 'held'; }, function () { return false; });
  }
  g.LEAiEngine = { FILES: FILES, ready: ready, download: download, has: function (u) { return !!find(String(u || '')); },
    _: { T: T, Sha256: Sha256, obtain: obtain, find: find, bad: bad, served: served } };
})(typeof self !== 'undefined' ? self : this);

/* JustEdit background remover: on-device subject cut-out.  window.LE.bgRemove
 *
 * Loaded on demand (LE.lazy) the first time someone asks for a cut-out; nothing here runs or downloads before that.
 * Inference runs in assets/js/le-bgremove-worker.js on onnxruntime-web (WASM, one thread unless the page is
 * cross-origin isolated). Model bytes are kept in Cache Storage 'le-models-v1', keyed by URL, with an x-le-model header.
 *
 *   LE.bgRemove.models()                         -> registry entries (see "Model registry" below) plus { url, listed, qualityLabel, speedLabel }
 *   LE.bgRemove.register(def)                    -> add an option to the registry (or queue it in window.LE_BGREMOVE_MODELS)
 *   LE.bgRemove.recommend({ people, checks, cached }) -> the one option id to pre-select
 *   LE.bgRemove.budget()                         -> { tier, maxSide }   input cap for this device
 *   LE.bgRemove.support(id)                      -> Promise<{ status: ok|limited|unsupported|unknown, reasons, suggest, canForce }>
 *   LE.bgRemove.gate(id, { title, run })         -> LE.support.gate when present, else a minimal check, then run()
 *   LE.bgRemove.downloadSize(id)                 -> Promise<{ bytes, model, engine, cached }>   what the first use will fetch
 *   LE.bgRemove.load(id, onProgress, o)          -> Promise<info>   o: { ep, threads, cache, signal }
 *   LE.bgRemove.run(src, opts)                   -> Promise<{ mask: ImageData, canvas, width, height, timings, stats, model }>
 *   LE.bgRemove.cutout(src, opts)                -> Promise<{ mask: canvas (white, alpha = mask), coverage, width, height, model, timings, maxSide }>
 *        opts: { model, onProgress, signal, maxSide, refine }. Rejects with err.code = 'no-subject' | 'memory' | 'download' |
 *        'offline' | 'unsupported' | 'cancelled' | 'timeout' | 'lost' | 'background'. Retries once at half size when the
 *        engine runs out of memory.
 *   LE.bgRemove.device()                         -> { ios, iosVersion, mobile, tight, older }   what kind of device this is (never from memory figures alone)
 *   LE.bgRemove.past(id)                         -> { failed, crashed, maxSide }   what is remembered about an option
 *   LE.bgRemove.ready                            -> Promise: a run that took the tab down last time has been noted
 * Phones and tablets: the photo is scaled to the working size on the
 * page, so the engine never holds the photo itself; the engine skips its warm-up and is ended right after the run; a run stops
 * cleanly when the page goes to the background; a run that says nothing for too long is stopped with 'timeout'.
 *   LE.bgRemove.applyMask(src, mask, w?, h?)     -> canvas
 *   LE.bgRemove.isLoaded() / unload()
 *   LE.bgRemove.isCached(id) / remove(id) / cachedModels() / clearCache()
 *   LE.bgRemove.prefetch(id, onProgress, signal)  -> Promise<{ cached, bytes }>  into Cache Storage only (fetch for next time)
 *   LE.bgRemove.space(id)                        -> Promise<{ ok, need, free }>  free-space check before a download
 * Downloads of LARGE (50 MB) or more stream straight into Cache Storage; a cancelled one leaves no entry.
 */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.bgRemove && LE.bgRemove.shared) return;

  var CACHE = 'le-models-v1';
  var scriptUrl = (document.currentScript && document.currentScript.src) || location.href;
  var cfg = { root: new URL('../../', scriptUrl).href, worker: new URL('le-bgremove-worker.js', scriptUrl).href };

  var IMAGENET = { mean: [0.485, 0.456, 0.406], std: [0.229, 0.224, 0.225] };
  var NEEDS = ['wasm', 'wasm-simd', 'worker', 'offscreen-canvas'];
  /* ---------- Model registry ----------
   * Every option the person can pick is one entry. The studio's chooser is built from these entries only, so a new option
   * (for example a larger "pro" model on WebGPU) appears without UI changes. Add one from any file, before or after this
   * script loads:
   *   (window.LE_BGREMOVE_MODELS = window.LE_BGREMOVE_MODELS || []).push(def)    // before (queued, read on load)
   *   LE.bgRemove.register(def)                                                  // after
   *
   * def (plain data):
   *   id          string, unique, [\w.-]+                  also the x-le-model id in Cache Storage and the storage manager
   *   label       short human name by purpose: "Quick", "More detail", "People and portraits"
   *   bestFor     one plain line: "Best for products and objects with clean edges"
   *   quality     1..3 (1 Good, 2 Better, 3 Best)          qualityMax defaults to 3; set it to 5 for a 1..5 scale
   *   speed       'fast' | 'medium' | 'slow'                shown as "Fast" / "Takes a little longer" / "Takes a while"
   *   downloadMB  whole MB of the model file (the engine, ENGINE_WASM / ENGINE_GPU bytes, is added on first use automatically)
   *   example     site-relative URL of a small before/after image (assets/img/cutout/*.jpg), or ''
   *   supportId   LE.support feature id; declared here in LE_SUPPORT_DEFS from needs/downloadMB (and memoryMB, when given)
   *   tier        'standard' | 'pro'                        anything else (e.g. 'eval') is hidden from the chooser
   *   runtime     'wasm' | 'webgpu'                          webgpu needs assets/vendor/ort-webgpu/ (another owner's file)
   *   subject     'general' | 'people'                      the studio recommends 'people' only for people photos
   *   path        site-relative model URL; bytes: exact file size (checked after download)
   *   size, norm { mean, std }, sigmoid                     model input (square side), normalisation, logits?
   *   memoryMB    a rough guess at working memory, 0 for small models. Never shown; at most it marks the option
   *               "experimental" on a small device (docs/SUPPORT.md, "Guesses")
   *   needs       LE.support capability ids (default: wasm, wasm-simd, worker, offscreen-canvas; webgpu adds 'webgpu')
   *   about       { model, licence, source, notes }          technical facts, shown only behind "About this option"
   */
  var MODELS = [];
  /* What the engine files take to download: their compressed copies (assets/engine/, le-ai-engine.js FILES.packed). */
  var ENGINE_WASM = 1801878, ENGINE_GPU = 4182412;
  var QUALITY = ['', 'Good', 'Better', 'Best'];
  function normDef(d) {
    if (!d || typeof d !== 'object' || !/^[\w.-]{1,60}$/.test(d.id || '')) return null;
    var m = Object.assign({
      label: d.id, bestFor: '', quality: 1, qualityMax: 3, speed: 'fast', downloadMB: d.bytes ? Math.max(1, Math.round(d.bytes / 1e6)) : 0, example: '',
      supportId: 'cutout.' + d.id, tier: 'standard', runtime: 'wasm', subject: 'general', size: 320, norm: IMAGENET, sigmoid: false, memoryMB: 0, about: {}
    }, d);
    m.needs = (d.needs || NEEDS.concat(m.runtime === 'webgpu' ? ['webgpu'] : [])).slice();
    m.listed = m.tier === 'standard' || m.tier === 'pro';
    m.bundled = m.listed;
    m.name = m.label;
    m.qualityLabel = m.qualityMax === 3 ? QUALITY[Math.max(1, Math.min(3, m.quality))] : (m.quality >= m.qualityMax ? 'Best' : m.quality > m.qualityMax / 2 ? 'Better' : 'Good');
    m.speedLabel = { fast: 'Fast', medium: 'Takes a little longer', slow: 'Takes a while' }[m.speed] || String(m.speed);
    return m;
  }
  function declare(m) {
    var defs = global.LE_SUPPORT_DEFS = global.LE_SUPPORT_DEFS || [];
    if (!defs.some(function (d) { return d && d.id === m.supportId; })) {
      defs.push({ id: m.supportId, name: 'Background remover: ' + m.label, needs: m.needs.slice(), wants: [], memoryMB: m.memoryMB, downloadMB: m.downloadMB, engineMB: Math.round((m.runtime === 'webgpu' ? ENGINE_GPU : ENGINE_WASM) / 1e6) });
    }
    if (m.listed && global.LEPwa && typeof global.LEPwa.describeModel === 'function') {
      var a = m.about || {};
      global.LEPwa.describeModel(m.id, { name: 'Background remover: ' + m.label, about: m.bestFor + (a.model ? ' (' + a.model + (a.licence ? ', ' + a.licence : '') + ')' : '') });
    }
  }
  function addModel(d) {
    var m = normDef(d);
    if (!m || find(m.id)) return false;
    MODELS.push(m);
    declare(m);
    return true;
  }
  [
    { id: 'u2netp', label: 'Quick', bestFor: 'Best for products and objects with clean edges', quality: 1, speed: 'fast', downloadMB: 5, example: 'assets/img/cutout/quick.jpg',
      supportId: 'cutout.fast', tier: 'standard', runtime: 'wasm', subject: 'general', path: 'assets/models/u2netp.onnx', bytes: 4574861,
      about: { model: 'U\u00b2-Net small (u2netp), 320 px input', licence: 'Apache-2.0', source: 'github.com/xuebinqin/U-2-Net (ONNX export via rembg)', notes: 'Trained on DUTS-TR.' } },
    { id: 'u2net-int8', label: 'More detail', bestFor: 'Best for busy edges, groups and things with thin parts', quality: 2, speed: 'medium', downloadMB: 44, example: 'assets/img/cutout/detail.jpg',
      supportId: 'cutout.detailed', tier: 'standard', runtime: 'wasm', subject: 'general', path: 'assets/models/u2net-int8.onnx', bytes: 44212603, memoryMB: 1000,
      about: { model: 'U\u00b2-Net (u2net), 8-bit quantised by JustEdit, 320 px input', licence: 'Apache-2.0', source: 'github.com/xuebinqin/U-2-Net', notes: 'Trained on DUTS-TR.' } },
    { id: 'u2net_human_seg-int8', label: 'People and portraits', bestFor: 'Best for selfies, portraits and groups of people', quality: 3, speed: 'medium', downloadMB: 44, example: 'assets/img/cutout/people.jpg',
      supportId: 'cutout.people', tier: 'standard', runtime: 'wasm', subject: 'people', path: 'assets/models/u2net_human_seg-int8.onnx', bytes: 44212602, memoryMB: 1000,
      about: { model: 'U\u00b2-Net human segmentation, 8-bit quantised by JustEdit, 320 px input', licence: 'Apache-2.0', source: 'github.com/xuebinqin/U-2-Net', notes: 'People only: poor on objects. Trained on the Supervisely Person dataset.' } }
  ].forEach(addModel);
  (global.LE_BGREMOVE_MODELS || []).forEach(addModel);
  global.LE_BGREMOVE_MODELS = { push: function (d) { return addModel(d); } };
  if (!global.LEPwa) global.addEventListener('le-pwa-ready', function () { MODELS.forEach(declare); }, { once: true });

  var worker = null, current = null, seq = 0, pending = {}, liveEp = 'wasm', leaving = null, onEngine = null;   /* onEngine: the AI engine's own download (le-ai-engine.js) */

  function abs(p) { return new URL(p, cfg.root).href; }
  function find(id) { for (var i = 0; i < MODELS.length; i++) if (MODELS[i].id === id) return MODELS[i]; return null; }
  function coded(msg, code, cause) { var e = new Error(msg); e.code = code; if (cause) e.cause = cause; return e; }
  function aborted() { var e = new Error('Cancelled'); e.name = 'AbortError'; e.code = 'cancelled'; return e; }
  function isAbort(e) { return e && (e.name === 'AbortError' || e.code === 'cancelled'); }
  function text(e) { return String(e && ((e && e.message) || e)); }
  function isLost(e) { return /(device|adapter|context)\b.{0,24}\blost|lost.{0,24}(device|context)|DXGI_ERROR_DEVICE/i.test(text(e)); }
  /* What stopped it: 'lost' (the graphics card), 'timeout', 'memory' or 'engine'. */
  function faultOf(e) { return (e && /^(lost|timeout|memory|background)$/.test(e.code || '')) ? e.code : isLost(e) ? 'lost' : /timed? ?out/i.test(text(e)) ? 'timeout' : !(e && e.code === 'engine') && isMemory(e) ? 'memory' : 'engine'; }
  function gpuSeen(a) {   /* the same note as LE.support: a card that has answered before is not a missing feature */
    if (a) { try { localStorage.setItem('le-gpu-ok', '1'); } catch (e) { /* private window */ } return true; }
    try { return localStorage.getItem('le-gpu-ok') === '1'; } catch (e) { return false; }
  }
  function isMemory(e) { return /out of memory|memory|heap|allocation|bad_alloc|RangeError|code \d+/i.test(String(e && ((e && e.message) || e))); }

  /* ---------- device budget ---------- */
  /* What kind of device this is, from what every browser tells: the user agent, the screen and the pointer. Safari has no
     navigator.deviceMemory, so nothing here needs it; where a browser has it, a small figure only ever makes things safer.
       ios     iPhone, iPod or iPad (an iPad says "Macintosh" and has a touch screen)
       mobile  a phone or tablet: the system may freeze or end a page that is not in front
       tight   little memory to spare: one copy of everything, the engine leaves memory after each run
       older   an iPhone with 2 to 3 GB (the 4.7 inch ones, or iOS before 16), or a device that reports 2 GB or less */
  var devC = null;
  function device() {
    if (devC) return devC;
    var ua = '', touch = 0, coarse = false, side = 9999, dpr = 1;
    try { ua = navigator.userAgent || ''; touch = navigator.maxTouchPoints || 0; } catch (e) { /* no navigator */ }
    try { coarse = global.matchMedia('(pointer: coarse)').matches; side = Math.min(screen.width, screen.height); dpr = global.devicePixelRatio || 1; } catch (e) { /* no screen */ }
    var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1);
    var v = ios ? (/\bOS (\d+)[_.]/.exec(ua) || /Version\/(\d+)/.exec(ua)) : null, ver = v ? +v[1] : 0;
    var mem = navigator.deviceMemory || 0;
    var mobile = ios || (coarse && side < 600) || (/Android/.test(ua) && touch > 0);
    devC = { ios: ios, iosVersion: ver, mobile: mobile, tight: mobile || (mem > 0 && mem <= 4),
      older: (mem > 0 && mem <= 2) || (ios && /iPhone|iPod/.test(ua) && ((ver > 0 && ver < 16) || (side <= 375 && dpr <= 2))) };
    return devC;
  }
  function deviceTier() {
    var t = (LE.device && LE.device.tier) ? LE.device.tier() : 'desktop';
    var mem = navigator.deviceMemory, d = device();
    if (mem && mem <= 2) t = 'older';
    /* An iPad with a wide screen is still a tablet: Safari gives its pages the same room as on a phone. */
    if (d.mobile && t === 'desktop') t = 'modern';
    if (d.older) t = 'older';
    var mode = (LE.perf && LE.perf.mode) ? LE.perf.mode() : 'auto';
    if (mode === 'saver') t = t === 'desktop' ? 'modern' : 'older';
    return t;
  }
  function budget() {
    var t = deviceTier();
    return { tier: t, maxSide: t === 'desktop' ? 2560 : t === 'modern' ? 1600 : 1024 };
  }

  /* ---------- minimal capability check (used when LE.support is not on the page) ---------- */
  var SIMD = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
  function localCheck(m) {
    var reasons = [], status = 'ok';
    var wasm = typeof WebAssembly === 'object' && typeof WebAssembly.validate === 'function';
    if (!wasm) { status = 'unsupported'; reasons.push('This browser cannot run WebAssembly, which the background remover needs.'); }
    else {
      var simd = false;
      try { simd = WebAssembly.validate(SIMD); } catch (e) { simd = false; }
      if (!simd) { status = 'unsupported'; reasons.push('This browser lacks WebAssembly SIMD. Update it, or try a current Chrome, Edge, Firefox or Safari.'); }
    }
    if (typeof Worker === 'undefined') { status = 'unsupported'; reasons.push('This browser cannot run background workers.'); }
    if (typeof OffscreenCanvas === 'undefined') { status = 'unsupported'; reasons.push('This browser lacks OffscreenCanvas (Safari 16.4 or newer has it).'); }
    if (m.runtime === 'webgpu' && !navigator.gpu) { status = 'unsupported'; reasons.push('This option needs WebGPU, which this browser does not offer.'); }
    /* The memory a browser reports is rounded and capped, and memoryMB is a guess: never a warning, at most "experimental". */
    var mem = navigator.deviceMemory, experimental = status === 'ok' && !!m.memoryMB && (mem ? mem < 8 && mem * 1024 < m.memoryMB * 2.5 : deviceTier() !== 'desktop');
    if (experimental) { status = 'limited'; reasons.push('Experimental. It may be slower on this device.'); }
    return { status: status, experimental: experimental, reasons: reasons, suggest: status === 'unsupported' ? [{ browser: 'Chrome, Edge, Firefox or Safari 16.4+', reason: 'They run WebAssembly SIMD and OffscreenCanvas.' }] : [], canForce: status !== 'unsupported' };
  }
  function support(id) {
    var m = find(id);
    if (!m) return Promise.resolve({ status: 'unknown', reasons: ['Unknown model.'], suggest: [], canForce: false });
    if (LE.support && typeof LE.support.check === 'function') {
      /* checkAsync probes first (WebGPU is only known after asking for an adapter); check() is the sync fallback. */
      return Promise.resolve().then(function () { return typeof LE.support.checkAsync === 'function' ? LE.support.checkAsync(m.supportId) : LE.support.check(m.supportId); }).then(function (r) {
        return r && r.status ? r : localCheck(m);
      }, function () { return localCheck(m); });
    }
    var r = localCheck(m);
    /* navigator.gpu only says the browser has WebGPU; whether this device has a usable adapter is known after asking. */
    if (m.runtime !== 'webgpu' || r.status === 'unsupported' || !navigator.gpu || typeof navigator.gpu.requestAdapter !== 'function') return Promise.resolve(r);
    return navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }).then(function (a) {
      if (!gpuSeen(a)) { r.status = 'unsupported'; r.canForce = false; r.reasons.unshift('This browser has WebGPU, but found no graphics adapter it can use on this device.'); }
      return r;
    }, function () { return r; });
  }
  /* Owner's rule: never block an ambiguous result; explain and allow a forced run. Only a hard "unsupported" stops. */
  function gate(id, opts) {
    var m = find(id);
    opts = opts || {};
    if (m && LE.support && typeof LE.support.gate === 'function') {
      return LE.support.gate(m.supportId, { title: opts.title || 'Remove background', run: opts.run, again: opts.again });
    }
    return support(id).then(function (r) {
      if (r.status === 'unsupported' && !opts.force) throw coded(r.reasons[0] || 'This browser cannot run the background remover.', 'unsupported');
      return opts.run ? opts.run(r) : r;
    });
  }

  /* ---------- model bytes: Cache Storage first, network second, with progress ---------- */
  function openCache() {
    if (!global.caches) return Promise.resolve(null);
    return caches.open(CACHE).catch(function () { return null; });
  }
  /* Large models (the "pro" options, 100 MB to 500 MB) stream straight into Cache Storage instead of being held in memory
     twice. Cache.put() commits only once the whole body has arrived, so a cancelled or broken download leaves nothing
     behind: the next attempt is a clean restart. Free space is checked first. */
  var LARGE = 50e6;
  async function space(bytes) {
    var need = Math.round(bytes * 1.1) + 20e6;
    if (!(global.navigator && navigator.storage && navigator.storage.estimate)) return { ok: true, need: need, free: null };
    try {
      var e = await navigator.storage.estimate();
      var free = e.quota ? e.quota - (e.usage || 0) : null;
      return { ok: free == null || free >= need, need: need, free: free };
    } catch (err) { return { ok: true, need: need, free: null }; }
  }
  function quotaError(room) {
    var e = coded('There is not enough free space on this device for this download.', 'quota');
    e.name = 'QuotaExceededError';
    e.need = room && room.need; e.free = room && room.free;
    if (global.LEPwa && typeof global.LEPwa.reportQuotaError === 'function') { try { global.LEPwa.reportQuotaError(e); } catch (x) { /* ignore */ } }
    return e;
  }
  async function streamToCache(m, req, res, cache, onProgress, signal) {
    var total = +res.headers.get('content-length') || m.bytes, loaded = 0;
    var counter = new TransformStream({
      transform: function (chunk, ctl) {
        loaded += chunk.length;
        if (onProgress) onProgress({ loaded: loaded, total: total, fraction: Math.min(1, loaded / total), cached: false });
        ctl.enqueue(chunk);
      }
    });
    var headers = { 'content-type': 'application/octet-stream', 'content-length': String(m.bytes), 'x-le-model': m.id };
    try {
      await cache.put(req, new Response(res.body.pipeThrough(counter), { headers: headers }));
    } catch (e) {
      try { await cache.delete(req); } catch (x) { /* nothing stored */ }
      if (isAbort(e) || (signal && signal.aborted)) throw aborted();
      if (global.LEPwa && global.LEPwa.isQuotaError && global.LEPwa.isQuotaError(e)) throw quotaError(null);
      if (e && e.name === 'QuotaExceededError') throw quotaError(null);
      /* The whole file arrived but the browser would not store it (private window, storage error): say that, not "connection". */
      if (m.bytes && loaded >= m.bytes - 16) throw coded('The model downloaded but this browser could not store it (' + (e && ((e && e.message) || e.name) || 'storage error') + '). Try a normal, non-private window.', 'download', e);
      throw coded('The download stopped part-way. Check your connection and try again.', 'download', e);
    }
    if (m.bytes && Math.abs(loaded - m.bytes) > 16) {
      try { await cache.delete(req); } catch (x) { /* ignore */ }
      throw coded('The model download was incomplete. Try again.', 'download');
    }
    var hit = await cache.match(req);
    if (!hit) throw coded('The model could not be stored on this device.', 'download');
    return { buf: await hit.arrayBuffer(), cached: false };
  }
  /* Models with public sources (m.sources + m.sha256, e.g. Hugging Face pinned to a commit, then this site): the shared,
     checksum-verified downloader (le-model-fetch.js), stored under this site's URL for the file so the rest is unchanged. */
  function fetcher() {
    if (LE.modelFetch) return Promise.resolve(LE.modelFetch);
    var src = new URL('le-model-fetch.js', scriptUrl).href;
    return (LE.lazy ? LE.lazy(src) : new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }))
      .then(function () { if (!LE.modelFetch) throw coded('The downloader did not load.', 'download'); return LE.modelFetch; });
  }
  /* A file that is not there, or arrived wrong, is a download that failed: nothing about this device. */
  function modelBytes(m, onProgress, useCache, signal) {
    return bytesOf(m, onProgress, useCache, signal).catch(function (e) {
      if (e && /^(missing|integrity)$/.test(e.code || '')) throw coded(e.message, 'download', e);
      throw e;
    });
  }
  async function bytesOf(m, onProgress, useCache, signal) {
    if (!m.sha256 && useCache && m.bytes && m.bytes <= LARGE) {
      /* This site's own copy, pinned by the build (assets/data/models.json): checked like every other source. */
      var F1 = await fetcher(), pin = await F1.pinned(m.path, cfg.root);
      if (pin && pin.sha256 && pin.bytes === m.bytes) {
        try { var got1 = await F1.get({ id: m.id, key: m.path, bytes: pin.bytes, sha256: pin.sha256, sources: pin.sources }, { onProgress: onProgress, signal: signal, root: cfg.root }); return { buf: got1.buf, cached: got1.cached }; }
        catch (e1) { if (isAbort(e1)) throw aborted(); throw e1; }
      }
    }
    if (m.sources && m.sources.length && m.sha256 && useCache) {
      var F = await fetcher();
      try { var got0 = await F.get({ id: m.id, key: m.path, bytes: m.bytes, sha256: m.sha256, sources: m.sources }, { onProgress: onProgress, signal: signal, root: cfg.root }); return { buf: got0.buf, cached: got0.cached }; }
      catch (e0) { if (isAbort(e0)) throw aborted(); throw e0; }
    }
    var url = abs(m.path), cache = null, req = new Request(url);
    if (useCache) cache = await openCache();
    if (cache) {
      var hit = await cache.match(req);
      if (hit) {
        var buf = await hit.arrayBuffer();
        if (onProgress) onProgress({ loaded: buf.byteLength, total: buf.byteLength, fraction: 1, cached: true });
        return { buf: buf, cached: true };
      }
    }
    if (global.navigator && navigator.onLine === false) throw coded('You are offline, and this model has not been downloaded yet.', 'offline');
    if (cache && m.bytes >= LARGE) {
      var room = await space(m.bytes);
      if (!room.ok) throw quotaError(room);
    }
    var res;
    try { res = await fetch(url, signal ? { signal: signal } : undefined); }
    catch (e) { if (isAbort(e)) throw aborted(); throw coded('The model could not be downloaded. Check your connection and try again.', navigator.onLine === false ? 'offline' : 'download', e); }
    if (!res.ok) throw coded('The model could not be downloaded (' + res.status + ').', 'download');
    if (cache && m.bytes >= LARGE && res.body && typeof TransformStream === 'function') return streamToCache(m, req, res, cache, onProgress, signal);
    var total = +res.headers.get('content-length') || m.bytes, loaded = 0, chunks = [];
    try {
      if (res.body && res.body.getReader) {
        var rd = res.body.getReader();
        for (;;) {
          var r = await rd.read();
          if (r.done) break;
          chunks.push(r.value); loaded += r.value.length;
          if (onProgress) onProgress({ loaded: loaded, total: total, fraction: Math.min(1, loaded / total), cached: false });
        }
      } else {
        chunks.push(new Uint8Array(await res.arrayBuffer())); loaded = chunks[0].length;
      }
    } catch (e2) {
      if (isAbort(e2) || (signal && signal.aborted)) throw aborted();
      throw coded('The download stopped part-way. Check your connection and try again.', 'download', e2);
    }
    if (m.bytes && Math.abs(loaded - m.bytes) > 16 && m.listed) throw coded('The model download was incomplete. Try again.', 'download');
    var out = new Uint8Array(loaded), off = 0;
    chunks.forEach(function (c) { out.set(c, off); off += c.length; });
    chunks = null;
    if (cache) {
      try {
        await cache.put(req, new Response(out.slice().buffer, { headers: { 'content-type': 'application/octet-stream', 'content-length': String(loaded), 'x-le-model': m.id } }));
      } catch (e3) { /* quota: run anyway */ }
    }
    return { buf: out.buffer, cached: false };
  }

  /* ---------- worker plumbing ---------- */
  function call(type, payload, transfer) {
    return new Promise(function (resolve, reject) {
      if (!worker) { reject(coded('The engine stopped.', 'engine')); return; }
      var id = ++seq;
      var p = pending[id] = { resolve: function (v) { clearTimeout(p.t); resolve(v); }, reject: function (e) { clearTimeout(p.t); reject(e); } };
      /* The watchdog: the engine says a word before each long step (and while its own files download), and the clock
         starts again each time. Silence for longer than a step can take means it hung, or the system froze it: the run
         is stopped with a calm 'timeout', never left spinning. Not counted while the page is hidden, where timers and
         workers are slowed or paused together (the headless engine of the command line has no "in front": it counts). */
      p.arm = function () {
        clearTimeout(p.t);
        if (document.hidden && global.LE_AGENT_HEADLESS !== true) return;
        p.t = setTimeout(function () { killWorker(coded('The model timed out.', 'timeout')); }, stallMs());
      };
      p.arm();
      var msg = payload || {}; msg.id = id; msg.type = type;
      worker.postMessage(msg, transfer || []);
    });
  }
  /* How long one step may stay silent. A phone gets a shorter wait: a model that has not moved in a minute and a half
     there is not going to, and the page is at risk for as long as it holds the memory. */
  function stallMs() {
    if (cfg.timeout) return cfg.timeout;
    var d = device();
    return liveEp === 'webgpu' ? (d.tight ? 180000 : 300000) : (d.tight ? 90000 : 300000);
  }
  function busy() { return !!worker && Object.keys(pending).length > 0; }
  function background() { var e = coded('It stopped because the page went to the background.', 'background'); e.deviceFailure = false; return e; }
  /* Leaving the page in the middle of a run. On a phone or tablet the system freezes the page's workers within seconds
     and ends the heaviest pages first, the design with them: the run is ended now, its memory is given back, and the
     person finds a calm "Try again" on return (never a spinner that will not finish). A model that is still downloading
     is left alone. Elsewhere the run goes on; only the watchdog waits. */
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (!busy()) return;
      if (device().mobile) { markEnd(); killWorker(background()); }
      else if (global.LE_AGENT_HEADLESS !== true) Object.keys(pending).forEach(function (k) { clearTimeout(pending[k].t); });
    } else Object.keys(pending).forEach(function (k) { pending[k].arm(); });
  });
  global.addEventListener('pagehide', function () { markEnd(); if (busy()) killWorker(background()); });

  /* ---------- a run that takes the tab down ----------
     A note in localStorage while a cut-out runs: which option, at what working size. It is taken away when the run ends
     in any way and when the page is left normally. A note that is still there on a later visit, with nobody holding the
     lock that goes with it, means the tab was ended in the middle (on iOS: the page reloaded by itself). That is passed
     to LE.support (which never hides or switches off an option: it stops an automatic start and asks once) and kept
     here with the working size, so "Try again" can run smaller. The lock (Web Locks) tells a dead tab from one that is
     still at it in another window without waiting, and does not need sessionStorage, which a reloaded iOS page may
     have lost; without Web Locks a note not refreshed for 15 seconds counts as dead. */
  var RUNKEY = 'le-cutout-run', CRASHKEY = 'le-cutout-crashed', LOCK = 'le-cutout-run', mine = null, beatT = 0, lockDone = [], settleP = null;
  function sget(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function sset(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private window, storage blocked or full */ } }
  function markStart(m, maxSide) {
    markEnd();
    mine = { id: m.id, sid: m.supportId, at: Date.now(), beat: Date.now(), maxSide: maxSide || 0 };
    sset(RUNKEY, mine);
    beatT = setInterval(function () { if (mine) { mine.beat = Date.now(); sset(RUNKEY, mine); } }, 2000);
    try {
      if (navigator.locks && navigator.locks.request) {
        var p = navigator.locks.request(LOCK, { mode: 'shared' }, function () { return new Promise(function (res) { if (mine) lockDone.push(res); else res(); }); });
        if (p && p.catch) p.catch(function () { /* locks refused: the 15 second rule applies */ });
      }
    } catch (e) { /* no locks here */ }
  }
  function markEnd() {
    if (!mine) return;
    clearInterval(beatT); mine = null;
    sset(RUNKEY, null);
    lockDone.splice(0).forEach(function (f) { f(); });
  }
  function settle() {
    if (settleP) return settleP;
    var r = sget(RUNKEY);
    if (!r || mine || typeof r !== 'object' || !r.id) return (settleP = Promise.resolve());
    var decide = function (dead) {
      if (!dead || mine) return;
      sset(RUNKEY, null);
      var c = sget(CRASHKEY) || {};
      c[r.id] = { at: Date.now(), maxSide: +r.maxSide || 0 };
      sset(CRASHKEY, c);
      if (r.sid && LE.support && typeof LE.support.reportFailure === 'function') { try { LE.support.reportFailure(String(r.sid), { message: 'The tab stopped', crash: true }); } catch (e) { /* storage blocked */ } }
    };
    var stale = function () { return Date.now() - (+r.beat || 0) > 15000; };
    var q = null;
    try { if (navigator.locks && navigator.locks.query) q = navigator.locks.query(); } catch (e) { q = null; }
    settleP = q ? q.then(function (st) { decide(!((st && st.held) || []).some(function (l) { return l.name === LOCK; })); }, function () { decide(stale()); }) : Promise.resolve().then(function () { decide(stale()); });
    return settleP;
  }
  function crashedHere(id) { var c = sget(CRASHKEY); return c && c[id] ? c[id] : null; }
  function forgetCrash(id) { var c = sget(CRASHKEY); if (c && c[id]) { delete c[id]; sset(CRASHKEY, Object.keys(c).length ? c : null); } }

  function rejectAll(err) {
    Object.keys(pending).forEach(function (k) { pending[k].reject(err); delete pending[k]; });
  }
  /* Headless (CLI / MCP engine): unload the model after a quiet spell (window.LE_MODEL_IDLE_MS, default 5 minutes), so
     long agent runs do not hold every model in memory. The next cut-out loads it again (from Cache Storage). */
  var idleT = null;
  function idleArm() {
    if (global.LE_AGENT_HEADLESS !== true) return;
    if (idleT) clearTimeout(idleT);
    idleT = setTimeout(function () { idleT = null; if (worker && !Object.keys(pending).length) API.unload(); }, +global.LE_MODEL_IDLE_MS || 300000);
  }
  function killWorker(err) {
    if (worker) { worker.terminate(); worker = null; }
    rejectAll(err || aborted());
    current = null;
  }
  function startWorker() {
    worker = new Worker(cfg.worker);
    worker.onmessage = function (e) {
      var d = e.data, p = pending[d.id];
      if (d.type === 'engine') { Object.keys(pending).forEach(function (k) { pending[k].arm(); }); if (onEngine) onEngine(d); return; }
      if (d.type === 'progress') { if (p) p.arm(); return; }   /* a step began: the watchdog counts from here */
      if (d.type === 'lost') { killWorker(coded(d.error || 'GPU device was lost', 'lost')); return; }
      if (!p) return;
      delete pending[d.id];
      if (d.ok) p.resolve(d); else p.reject(new Error(d.error || 'Worker error'));
    };
    worker.onerror = function (e) {
      if (e && e.preventDefault) e.preventDefault();
      var msg = (e && e.message) || 'The engine stopped';
      killWorker(coded(msg, faultOf(msg)));
    };
  }

  function canvasFromMask(u8, w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var img = c.getContext('2d').createImageData(w, h), d = img.data;
    for (var i = 0; i < u8.length; i++) { var j = i * 4; d[j] = d[j + 1] = d[j + 2] = 255; d[j + 3] = u8[i]; }
    c.getContext('2d').putImageData(img, 0, 0);
    return c;
  }

  /* Where the model looks and at what size: the same sums as plan() in le-bgremove-worker.js (keep the two in step).
     o.box (0…1 over the photo) is the region; everything else is the whole photo, scaled so its longer side is maxSide. */
  function plan(W, H, o) {
    o = o || {};
    var maxSide = o.maxSide || 2560;
    var bx = o.box, rx = 0, ry = 0, rw = W, rh = H, keep = null;
    if (bx) {
      var mg = 0.08 * Math.max(bx.w * W, bx.h * H);
      keep = { x0: bx.x * W, y0: bx.y * H, x1: (bx.x + bx.w) * W, y1: (bx.y + bx.h) * H };
      rx = Math.max(0, Math.floor(keep.x0 - mg)); ry = Math.max(0, Math.floor(keep.y0 - mg));
      rw = Math.max(1, Math.min(W, Math.ceil(keep.x1 + mg)) - rx); rh = Math.max(1, Math.min(H, Math.ceil(keep.y1 + mg)) - ry);
    }
    var k = Math.min(1, maxSide / Math.max(rw, rh), bx ? 4096 / Math.max(W, H) : 1);
    return { W: W, H: H, rx: rx, ry: ry, rw: rw, rh: rh, keep: keep, k: k, w: Math.max(1, Math.round(rw * k)), h: Math.max(1, Math.round(rh * k)) };
  }

  /* ---------- public API ---------- */
  var API = LE.bgRemove = {
    shared: true,
    /* What is remembered about an option, { failed, crashed }: it never hides one, it only stops an automatic pick. */
    past: function (id) {
      var m = find(id), h = m && LE.support && LE.support.history ? LE.support.history(m.supportId) : null, own = crashedHere(id);
      if (h && h.ok && own && h.at >= own.at) { forgetCrash(id); own = null; }   /* it has worked since */
      if (h && h.fail) return { failed: true, crashed: !!h.crash || !!own, maxSide: own ? own.maxSide : 0 };
      return own ? { failed: true, crashed: true, maxSide: own.maxSide } : { failed: false, crashed: false, maxSide: 0 };
    },
    device: function () { return Object.assign({}, device()); },
    CACHE: CACHE,
    config: function (o) {
      if (o && o.root) cfg.root = new URL(o.root, location.href).href;
      if (o && o.worker) cfg.worker = new URL(o.worker, location.href).href;
      if (o && o.timeout) cfg.timeout = +o.timeout;   /* how long one answer from the engine may take, ms */
      return cfg;
    },
    models: function () { return MODELS.map(function (m) { return Object.assign({}, m, { url: abs(m.path) }); }); },
    model: function (id) { var m = find(id); return m ? Object.assign({}, m, { url: abs(m.path) }) : null; },
    register: addModel,
    /* The one option to pre-select. ctx: { people: bool, checks: { id: status } }. Prefers an option that is already on this
       device and runs well here; otherwise the smallest standard option. A 'people' option only for people photos. */
    recommend: function (ctx) {
      ctx = ctx || {};
      var list = MODELS.filter(function (m) { return m.listed && m.tier === 'standard'; });
      var ok = function (m) { return !ctx.checks || ctx.checks[m.id] === 'ok'; };
      var have = ctx.cached || {};
      var fits = list.filter(function (m) { return (m.subject !== 'people' || ctx.people) && ok(m); });
      var ready = fits.filter(function (m) { return have[m.id]; }).sort(function (a, b) { return (b.subject === 'people' && ctx.people) - (a.subject === 'people' && ctx.people) || b.quality - a.quality; });
      if (ready.length) return ready[0].id;
      var small = list.slice().sort(function (a, b) { return a.downloadMB - b.downloadMB; });
      return (small[0] || MODELS[0]).id;
    },
    budget: budget,
    plan: plan,
    support: support,
    space: function (id) { var m = find(id); return space(m ? m.bytes : 0); },
    LARGE: LARGE,
    gate: function (id, opts) { return settle().then(function () { return gate(id, opts); }); },

    isAvailable: async function (id) {
      var m = find(id); if (!m) return false;
      try { var r = await fetch(abs(m.path), { method: 'HEAD' }); return r.ok && /octet|onnx/.test(r.headers.get('content-type') || 'octet'); } catch (e) { return false; }
    },
    /* Download a model into Cache Storage without starting the engine (background fetch for next time). */
    prefetch: async function (id, onProgress, signal) {
      var m = find(id); if (!m) throw new Error('Unknown model: ' + id);
      var got = await modelBytes(m, onProgress, true, signal);
      return { cached: got.cached, bytes: got.buf.byteLength };
    },
    isLoaded: function () { return current ? current.id : null; },
    isCached: async function (id) {
      var m = find(id), c = await openCache();
      return !!(m && c && await c.match(abs(m.path)));
    },
    /* What the first use will download: the model plus the engine, unless cached. */
    downloadSize: async function (id) {
      var m = find(id), c = await openCache();
      var model = !!(m && c && await c.match(abs(m.path)));
      var gpu = !!(m && m.runtime === 'webgpu');
      var engine = !!(c && await c.match(abs(gpu ? 'assets/vendor/ort-webgpu/ort-wasm-simd-threaded.asyncify.wasm' : 'assets/vendor/ort/ort-wasm-simd-threaded.wasm')));
      var bytes = (model ? 0 : (m ? m.bytes : 0)) + (engine ? 0 : gpu ? ENGINE_GPU : ENGINE_WASM);
      return { bytes: bytes, model: !model, engine: !engine, cached: model };
    },

    /* o: { ep: 'auto'|'wasm'|'webgpu', threads: n, cache: bool, signal } */
    load: function (id, onProgress, o) {
      o = o || {};
      var m = find(id);
      if (!m) return Promise.reject(new Error('Unknown model: ' + id));
      if (!o.ep && m.runtime === 'webgpu') o = Object.assign({}, o, { ep: 'webgpu' });
      if (current && worker && current.id === id && current.ep === (o.ep || 'wasm') && current.threads === (o.threads || 1)) return Promise.resolve(current.info);
      return (async function () {
        API.unload();
        var got = await modelBytes(m, onProgress, o.cache !== false, o.signal);
        if (o.signal && o.signal.aborted) throw aborted();
        if (onProgress) onProgress({ fraction: 1, stage: 'starting', cached: got.cached });
        if (leaving) await leaving;   /* the last engine gives its graphics memory back before the next one asks for any */
        if (o.signal && o.signal.aborted) throw aborted();
        if (document.hidden && device().mobile) throw background();
        var tight = device().tight;
        liveEp = o.ep || 'wasm';
        if (o.started) o.started();
        startWorker();
        onEngine = onProgress ? function (d) { onProgress(d.fraction >= 1 ? { fraction: 1, stage: 'starting', cached: got.cached } : { stage: 'engine', loaded: d.loaded, total: d.total, fraction: d.fraction, cached: false }); } : null;
        var onAbort = function () { killWorker(aborted()); };
        if (o.signal) o.signal.addEventListener('abort', onAbort, { once: true });
        try {
          var info = await call('init', {
            model: { id: m.id, size: m.size, mean: m.norm.mean, std: m.norm.std, sigmoid: m.sigmoid, minmax: m.minmax !== false },
            /* No warm-up run where memory is short: the engine is ended after the run there, so a warm-up would only be
               the same work done twice (o.warmup says otherwise; o.session: extra session options, for measurements). */
            bytes: got.buf, ep: o.ep || 'wasm', threads: o.threads || 1, graphOpt: o.graphOpt, needF16: !!m.fp16, session: o.session || null,
            warmup: m.warmup !== false && (o.warmup != null ? !!o.warmup : !tight),
            ortBase: abs('assets/vendor/ort/'), webgpuBase: o.ep === 'webgpu' || o.ep === 'auto' ? abs('assets/vendor/ort-webgpu/') : null
          }, [got.buf]);
          info.model = id; info.fromCache = got.cached;
          current = { id: id, ep: o.ep || 'wasm', threads: o.threads || 1, info: info };
          idleArm();
          return info;
        } catch (e) {
          if (worker) killWorker(e);
          if (isAbort(e)) throw aborted();
          if (e && e.code === 'background') throw e;
          if (/fetch|import|load|network/i.test((e && e.message) || '') && navigator.onLine === false) throw coded('You are offline, and the AI engine has not been downloaded yet.', 'offline', e);
          var ft = faultOf(e);
          throw coded(ft === 'memory' ? 'This device ran out of memory while starting the model.' : 'The AI engine could not start: ' + ((e && e.message) || e), ft, e);
        } finally {
          onEngine = null;
          if (o.signal) o.signal.removeEventListener('abort', onAbort);
        }
      })();
    },

    /* src: ImageBitmap | canvas | OffscreenCanvas | ImageData | HTMLImageElement.
       opts: { refine: 'none'|'guided', feather, harden: [lo, hi], matte, box: {x,y,w,h} 0…1, decontaminate, maxSide, stats, maskOnly, signal } */
    run: async function (src, opts) {
      opts = Object.assign({}, opts || {});
      if (!current || !worker) throw new Error('Load a model first');
      var signal = opts.signal; delete opts.signal;
      if (signal && signal.aborted) throw aborted();
      /* The photo is cut to the region and scaled to the working size here, on the page, so the engine's worker is sent
         a picture of at most maxSide a side: never a second copy of a 12 or 48 megapixel photo. The small canvas is
         given back as soon as its bitmap exists. (ImageData cannot be drawn; it goes whole, as before.) */
      var W = src.naturalWidth || src.videoWidth || src.width || 0, H = src.naturalHeight || src.videoHeight || src.height || 0, bmp = null;
      var g = W && H && !(global.ImageData && src instanceof ImageData) ? plan(W, H, opts) : null;
      if (g && (g.keep || g.w !== W || g.h !== H)) {
        var pc = document.createElement('canvas');
        pc.width = g.w; pc.height = g.h;
        try {
          /* drawn the way the worker draws (in memory, not on the graphics card), so the picture is the same one */
          var px = pc.getContext('2d', { willReadFrequently: true });
          px.imageSmoothingQuality = 'high';
          px.drawImage(src, g.rx, g.ry, g.rw, g.rh, 0, 0, g.w, g.h);
          bmp = await createImageBitmap(pc);
          opts.pre = { W: W, H: H };
        } catch (e) { bmp = null; delete opts.pre; }
        pc.width = pc.height = 0;
      }
      if (!bmp) bmp = await createImageBitmap(src);
      if (signal && signal.aborted) { if (bmp.close) bmp.close(); throw aborted(); }
      if (!worker) { if (bmp.close) bmp.close(); throw (document.hidden && device().mobile) ? background() : coded('The engine stopped.', 'engine'); }
      var onAbort = null;
      if (signal) { onAbort = function () { killWorker(aborted()); }; signal.addEventListener('abort', onAbort, { once: true }); }
      try {
        var r = await call('run', { bitmap: bmp, opts: opts }, [bmp]);
        var canvas = null;
        if (r.cut) {
          canvas = document.createElement('canvas');
          canvas.width = r.width; canvas.height = r.height;
          canvas.getContext('2d').drawImage(r.cut, 0, 0);
          r.cut.close();
        }
        var m8 = new Uint8ClampedArray(r.mask), rgba = new Uint8ClampedArray(r.width * r.height * 4);
        for (var i = 0; i < m8.length; i++) { rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = 255; rgba[i * 4 + 3] = m8[i]; }
        r.mask = m8 = null;
        return { mask: new ImageData(rgba, r.width, r.height), canvas: canvas, width: r.width, height: r.height, timings: r.timings, stats: r.stats, model: current && current.id };
      } finally {
        if (signal && onAbort) signal.removeEventListener('abort', onAbort);
        idleArm();
      }
    },

    /* One call for the studio: load (from cache when possible), run at the device's cap, check coverage, retry smaller on OOM.
       opts.matte (default true): auto-matte the uncertain edge band; opts.box ({x,y,w,h}, 0…1 of the photo): run on that region only. */
    cutout: async function (src, opts) {
      opts = opts || {};
      var id = opts.model || 'u2netp', dev = device(), mdl = find(id);
      var maxSide = opts.maxSide || budget().maxSide;
      /* Where memory is short the working size is this device's, whatever the caller asked for: a smaller one is fine,
         a larger one is how a phone's page gets ended. */
      if (dev.tight) maxSide = Math.min(maxSide, budget().maxSide);
      var srcSide = Math.max(src.naturalWidth || src.width || 0, src.naturalHeight || src.height || 0);
      if (srcSide) maxSide = Math.min(maxSide, srcSide);
      await settle();
      var t0 = performance.now(), info, res, tries = 0, started = false;
      var note = function () { if (mdl) markStart(mdl, maxSide); };
      try {
      for (;;) {
        try {
          started = false;
          info = await API.load(id, opts.onProgress, { signal: opts.signal, started: note });
          started = true;
          if (!mine) note();
          if (opts.onProgress) opts.onProgress({ fraction: 1, stage: 'running' });
          res = await API.run(src, { refine: opts.refine || 'guided', harden: [0.2, 0.8], matte: opts.matte !== false, box: opts.box || null, despeckle: opts.despeckle == null ? 0.03 : opts.despeckle, maxSide: maxSide, stats: true, maskOnly: true, signal: opts.signal });
          break;
        } catch (e) {
          if (isAbort(e) || (opts.signal && opts.signal.aborted)) throw aborted();
          if (e.code === 'offline' || e.code === 'download' || e.code === 'unsupported' || e.code === 'quota') throw e;
          if (e.code === 'background') { API.unload(); e.maxSide = maxSide; throw e; }
          /* Only real memory failures say "memory": a load error also tears the worker down, so !worker proves nothing. */
          var fault = faultOf(e), mem = fault === 'memory';
          API.unload();   /* everything goes before any other try: the worker, the model, the graphics memory */
          /* One smaller try, when the photo's working size is what ran out. A model that could not even start, or a
             graphics model (whose memory is the model's own, about the same at any working size), would only fill
             the device a second time: those go straight to the warning, where Try again is the person's choice. */
          if (tries === 0 && mem && started && !(mdl && mdl.runtime === 'webgpu') && maxSide > 512) { tries++; maxSide = Math.round(maxSide / 2); await new Promise(function (go) { setTimeout(go, 150); }); if (opts.signal && opts.signal.aborted) throw aborted(); continue; }
          var bad = coded(mem ? 'This device ran out of memory for this photo.' : ((e && e.message) || 'The cut-out failed.'), e.code && e.code !== 'engine' && fault === 'engine' ? e.code : fault, e);
          bad.maxSide = maxSide;
          throw bad;
        }
      }
      } finally {
        markEnd();
        /* The WebAssembly heap only ever grows, and the graphics memory is the engine's: ending the worker is what
           gives them back. Where memory is short that happens now, not after a quiet spell. */
        if (dev.tight && opts.keepLoaded !== true) API.unload();
      }
      forgetCrash(id);
      var coverage = res.stats && res.stats.coverage != null ? res.stats.coverage : null;
      if (coverage != null && (coverage < 0.03 || coverage > 0.97)) {
        var ns = coded('No clear subject found in this photo.', 'no-subject');
        ns.coverage = coverage;
        throw ns;
      }
      var c = document.createElement('canvas');
      c.width = res.width; c.height = res.height;
      c.getContext('2d').putImageData(res.mask, 0, 0);
      res.mask = null;
      return { mask: c, coverage: coverage, width: res.width, height: res.height, model: id, matte: !!(res.stats && res.stats.matte), band: res.stats && res.stats.band, box: res.stats && res.stats.box, timings: Object.assign({ wallMs: performance.now() - t0, loadMs: info && info.timings }, res.timings), maxSide: maxSide, retried: tries > 0 };
    },

    /* Re-compose a cut-out from any source plus a stored mask (ImageData with alpha, or a canvas whose alpha is the mask). */
    applyMask: function (src, mask, w, h) {
      var sw = w || src.naturalWidth || src.videoWidth || src.width, sh = h || src.naturalHeight || src.videoHeight || src.height;
      var c = document.createElement('canvas'); c.width = sw; c.height = sh;
      var x = c.getContext('2d');
      x.drawImage(src, 0, 0, sw, sh);
      var mc = mask;
      if (mask instanceof ImageData) { mc = document.createElement('canvas'); mc.width = mask.width; mc.height = mask.height; mc.getContext('2d').putImageData(mask, 0, 0); }
      x.globalCompositeOperation = 'destination-in';
      x.imageSmoothingQuality = 'high';
      x.drawImage(mc, 0, 0, sw, sh);
      return c;
    },
    maskCanvas: canvasFromMask,

    unload: function () {
      if (worker) {
        var w = worker, did = ++seq;
        worker = null;
        w.onerror = null;
        if (liveEp === 'webgpu') {
          /* A graphics model: the worker is asked to release its session and destroy its device, and is ended when it
             has (or after a second and a half). The next engine waits for that (load(), `leaving`). */
          leaving = new Promise(function (res) {
            var end = function () { clearTimeout(tt); try { w.terminate(); } catch (e) { /* gone */ } leaving = null; res(); };
            var tt = setTimeout(end, 1500);
            w.onmessage = function (e) { if (e.data && e.data.id === did) end(); };
            try { w.postMessage({ type: 'dispose', id: did }); } catch (e) { end(); }
          });
        } else { w.onmessage = null; w.terminate(); }
      }
      rejectAll(aborted());
      current = null;
    },

    /* Cache Storage helpers for the storage manager and the model chooser. */
    cachedModels: async function () {
      var c = await openCache(); if (!c) return [];
      var keys = await c.keys(), out = [];
      for (var i = 0; i < keys.length; i++) {
        var r = await c.match(keys[i]);
        out.push({ url: keys[i].url, id: r.headers.get('x-le-model'), bytes: +r.headers.get('content-length') || 0 });
      }
      return out;
    },
    remove: async function (id) {
      var m = find(id), c = await openCache();
      if (current && current.id === id) API.unload();
      return !!(m && c && await c.delete(abs(m.path)));
    },
    clearCache: function () { API.unload(); return global.caches ? caches.delete(CACHE) : Promise.resolve(false); }
  };
  API.ready = settle();
})(window);

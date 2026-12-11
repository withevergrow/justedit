/* JustEdit upscaler: bigger photos, on this device.  window.LE.upscale
 *
 * Loaded on demand (studio module "upscale" in le-studio-lazy.js; recipes load it through LE.capabilities when a step
 * asks for "upscale-ai"). Nothing here runs or downloads before that.
 *
 * Two methods:
 *   AI        Real-ESRGAN general x4v3 (BSD-3-Clause, Xintao Wang), exported to ONNX by scripts/fetch-models.js upscale.
 *             onnxruntime-web (the copy the background remover already ships in assets/vendor/ort/ and ort-webgpu/):
 *             WebGPU when this device has a usable graphics adapter, WASM otherwise. Tiled with an overlap in a worker
 *             (assets/js/le-upscale-worker.js), so memory stays bounded, with progress and cancel. The model (about 5 MB)
 *             downloads the first time and is kept in Cache Storage 'le-models-v1' (x-le-model: realesr-general-x4v3), so it
 *             then works offline; the storage manager lists it with a delete button.
 *   Standard  Lanczos-3 resampling and a light sharpen. No model, no download; smooth, no invented detail.
 *
 *   LE.upscale.model                         -> { id, label, path, url, bytes, scale, licence, source }
 *   LE.upscale.status()                      -> Promise<{ ai: 'ready'|'download'|'missing'|'unsupported', ep: 'webgpu'|'wasm'|null,
 *                                                         reasons: [], downloadBytes, cached }>
 *   LE.upscale.limits(w, h)                  -> { 2: { ok, width, height, why }, 4: {...} }   output caps for this device
 *   LE.upscale.prefetch(onProgress, signal)  -> Promise   download the model into Cache Storage only
 *   LE.upscale.run(src, { factor, method: 'auto'|'ai'|'classic', onProgress, signal })
 *        -> Promise<{ canvas, method, ep, ms, note }>   src: canvas | ImageBitmap | HTMLImageElement
 *        onProgress({ stage: 'download'|'start'|'upscale', fraction, loaded, total, done, tiles })
 *        Rejects with err.code = 'cancelled' | 'too-big' | 'download' | 'offline' | 'missing' | 'unsupported' | 'engine'.
 *        method 'auto' uses AI when it can run here (model on this copy, engine starts) and falls back to Standard,
 *        saying why in `note`.
 *   LE.upscale.isCached() / remove() / unload()
 */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.upscale) return;

  var CACHE = 'le-models-v1', TAG = 'realesr-general-x4v3';   /* = scripts/build.js modelIdOf() of the file, so packs and this agree */
  var me = (document.currentScript && document.currentScript.src) || location.href;
  var ROOT = new URL('../../', me).href;
  var WORKER = new URL('le-upscale-worker.js', me).href;
  /* Sources, in order (owner's rule, docs/DEPLOY.md "Model downloads"): Hugging Face pinned to a commit, then this site's
     copy (scripts/fetch-models.js upscale puts the same bytes there). The official GitHub release has only the PyTorch
     weights, not an ONNX file, so there is no GitHub source. The Hugging Face file was checked to give exactly the same
     output as our own export of the official weights (scripts/models/export_upscale.py). Hash and size are checked
     after every download (le-model-fetch.js). */
  var MODEL = {
    id: TAG, key: 'assets/models/upscale/realesr-general-x4v3.onnx', label: 'AI upscale (Real-ESRGAN)', scale: 4,
    bytes: 4866420, sha256: '7b10e80021ec3e0ff35017ae5022791879d93a799b2e201e1010a37510202266',
    sources: [
      { host: 'huggingface', url: 'https://huggingface.co/vlad-grig/realesr-general-x4v3-onnx/resolve/0e95d93e454cf6b5de9bdf5a1c9e7ec340d38231/onnx/model.onnx' },
      { host: 'site', url: 'assets/models/upscale/realesr-general-x4v3.onnx' },
      { host: 'site', url: 'https://agents.justedit.io/models/7b10e80021ec3e0ff35017ae5022791879d93a799b2e201e1010a37510202266/realesr-general-x4v3.onnx' }   /* backup copy (docs/DEPLOY.md 4h) */
    ],
    licence: 'BSD-3-Clause (Real-ESRGAN, Xintao Wang)', source: 'github.com/xinntao/Real-ESRGAN (realesr-general-x4v3)'
  };
  MODEL.path = MODEL.key;
  MODEL.url = new URL(MODEL.key, ROOT).href;
  var FETCHER = new URL('le-model-fetch.js', me).href;
  function fetcher() {
    if (LE.modelFetch) return Promise.resolve(LE.modelFetch);
    var load = LE.lazy ? LE.lazy(FETCHER) : new Promise(function (res, rej) { var s = document.createElement('script'); s.src = FETCHER; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    return load.then(function () { if (!LE.modelFetch) throw coded('The downloader did not load.', 'download'); return LE.modelFetch; });
  }
  var ENGINE = { wasm: 'assets/vendor/ort/ort-wasm-simd-threaded.wasm', gpu: 'assets/vendor/ort-webgpu/ort-wasm-simd-threaded.asyncify.wasm', wasmBytes: 1801878, gpuBytes: 4182412 };
  var SIMD = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);

  /* Device-support declaration (LE.support reads LE_SUPPORT_DEFS) and the storage manager's name for the cached model. */
  (global.LE_SUPPORT_DEFS = global.LE_SUPPORT_DEFS || []).push({ id: 'studio.upscale-ai', name: 'AI upscale', group: 'On-device AI',
    needs: ['wasm', 'wasm-simd', 'worker'], wants: ['webgpu', 'device-memory-4gb'], memoryMB: 700, downloadMB: 5, engineMB: 2,
    note: 'Uses the graphics card when the browser offers one (WebGPU), the processor otherwise.' });
  function describe() { if (global.LEPwa && typeof global.LEPwa.describeModel === 'function') global.LEPwa.describeModel(TAG, { name: 'AI upscale', about: 'Real-ESRGAN general x4v3 (BSD-3-Clause)' }); }
  if (global.LEPwa) describe(); else global.addEventListener('le-pwa-ready', describe, { once: true });

  function coded(msg, code, cause) { var e = new Error(msg); e.code = code; if (cause) e.cause = cause; return e; }
  function cancelled() { var e = coded('Cancelled', 'cancelled'); e.name = 'AbortError'; return e; }
  function isAbort(e) { return e && (e.name === 'AbortError' || e.code === 'cancelled'); }
  function tier() {
    var t = LE.device && LE.device.tier ? LE.device.tier() : 'desktop';
    var mem = navigator.deviceMemory;
    if (mem && mem <= 2) t = 'older';
    if (LE.perf && LE.perf.mode && LE.perf.mode() === 'saver') t = t === 'desktop' ? 'modern' : 'older';
    return t;
  }
  /* Output caps JustEdit keeps to on each kind of device, so a result and its canvas stay safe to hold. */
  var MAX_PX = { desktop: 64e6, modern: 32e6, older: 16e6 };
  var MAX_EDGE = { desktop: 16384, modern: 8192, older: 4096 };
  /* AI input: up to AUTO_PX the AI method is picked on its own; beyond that the processor takes many minutes, so it only
     runs when the person asks for it (marked experimental), up to MAX_IN_PX. */
  var AUTO_PX = { webgpu: 8e6, wasm: 1.5e6 }, MAX_IN_PX = 8e6;
  /* Rough time for the AI method, measured on a desktop (WASM, one core: about 0.2 ms per input pixel; WebGPU about 50x faster). */
  function estimate(w, h, ep) { return Math.round(w * h * (ep === 'webgpu' ? 0.000004 : 0.0002)); }
  function limits(w, h) {
    var t = tier(), out = {};
    [2, 4].forEach(function (f) {
      var W = w * f, H = h * f, why = '';
      if (Math.max(W, H) > MAX_EDGE[t]) why = 'The result (' + W + ' × ' + H + ' px) would be wider than the ' + MAX_EDGE[t] + ' px JustEdit makes here.';
      else if (W * H > MAX_PX[t]) why = 'The result would be ' + Math.round(W * H / 1e6) + ' megapixels. JustEdit makes up to ' + Math.round(MAX_PX[t] / 1e6) + ' here.';
      out[f] = { ok: !why, width: W, height: H, why: why };
    });
    return out;
  }

  /* ---------- what can run here ---------- */
  var gpuP = null, availP = null;
  function gpu() {
    if (gpuP) return gpuP;
    gpuP = Promise.resolve().then(function () {
      if (!navigator.gpu || typeof navigator.gpu.requestAdapter !== 'function') return false;
      return navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }).then(function (a) { return !!a; });
    }).catch(function () { return false; });
    return gpuP;
  }
  /* Never probed before a click: Hugging Face is a third party. The sources are pinned, so the answer is "yes" until a download
     says otherwise; run() then falls back to Standard and says why. */
  function available() { if (!availP) availP = Promise.resolve(MODEL.sources.length > 0); return availP; }
  function sourceName() { return LE.modelFetch ? LE.modelFetch.hostName(MODEL.sources[0].host) : MODEL.sources[0].host === 'huggingface' ? 'Hugging Face' : 'this site'; }
  function openCache() { return global.caches ? caches.open(CACHE).catch(function () { return null; }) : Promise.resolve(null); }
  function cachedModel() { return openCache().then(function (c) { return c ? c.match(MODEL.url) : null; }).catch(function () { return null; }); }
  function engineCached(path) { return openCache().then(function (c) { return c ? c.match(new URL(path, ROOT).href) : null; }).then(function (r) { return !!r; }, function () { return false; }); }
  function baseReasons() {
    var r = [];
    var simd = false;
    try { simd = typeof WebAssembly === 'object' && WebAssembly.validate(SIMD); } catch (e) { simd = false; }
    if (!simd) r.push('This browser is too old for the AI method (it has no WebAssembly SIMD). A current Chrome, Edge, Firefox or Safari can run it.');
    if (typeof Worker !== 'function') r.push('This browser cannot run background workers.');
    return r;
  }
  function status() {
    var reasons = baseReasons();
    return Promise.all([gpu(), cachedModel(), reasons.length ? Promise.resolve(false) : available()]).then(function (r) {
      var ep = reasons.length ? null : r[0] ? 'webgpu' : 'wasm';
      var cached = !!r[1];
      if (reasons.length) return { ai: 'unsupported', ep: null, reasons: reasons, downloadBytes: 0, cached: cached };
      if (!cached && !r[2]) return { ai: 'missing', ep: ep, reasons: ['This copy of JustEdit was published without the AI model file, so only the standard method can run here.'], downloadBytes: 0, cached: false };
      return engineCached(ep === 'webgpu' ? ENGINE.gpu : ENGINE.wasm).then(function (eng) {
        var dl = (cached ? 0 : MODEL.bytes) + (eng ? 0 : ep === 'webgpu' ? ENGINE.gpuBytes : ENGINE.wasmBytes);
        return { ai: cached ? 'ready' : 'download', ep: ep, reasons: [], downloadBytes: dl, modelBytes: cached ? 0 : MODEL.bytes, engineBytes: dl - (cached ? 0 : MODEL.bytes), source: sourceName(), cached: cached };
      });
    });
  }

  /* ---------- model bytes ---------- */
  async function modelBytes(onProgress, signal) {
    var F = await fetcher();
    try { return (await F.get(MODEL, { onProgress: onProgress, signal: signal, root: ROOT })).buf; }
    catch (e) {
      if (isAbort(e)) throw cancelled();
      if (e.code === 'offline') e.message = 'You are offline, and the AI model has not been downloaded yet. Connect once, or use the standard method.';
      throw e;
    }
  }

  /* ---------- worker ---------- */
  var worker = null, seq = 0, pending = {}, loaded = null, onEngine = null;   /* onEngine: the AI engine's own download (le-ai-engine.js) */
  function start() {
    if (worker) return;
    worker = new Worker(WORKER);
    worker.onmessage = function (e) {
      var d = e.data;
      if (d.type === 'engine') { if (onEngine) onEngine(d); return; }
      if (d.type === 'progress') { var j = pending[d.id]; if (j && j.onProgress) j.onProgress(d); return; }
      var p = pending[d.id];
      if (!p) return;
      delete pending[d.id];
      if (d.ok) p.resolve(d); else p.reject(coded(d.error || 'The upscaler stopped.', /memory|allocation|code \d+/i.test(d.error || '') ? 'memory' : 'engine'));
    };
    worker.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); kill(coded((e && e.message) || 'The upscaler stopped.', 'engine')); };
  }
  function kill(err) {
    if (worker) { worker.terminate(); worker = null; }
    loaded = null;
    Object.keys(pending).forEach(function (k) { pending[k].reject(err || cancelled()); delete pending[k]; });
  }
  function call(type, payload, transfer, onProgress) {
    start();
    return new Promise(function (resolve, reject) {
      var id = ++seq;
      pending[id] = { resolve: resolve, reject: reject, onProgress: onProgress };
      var msg = payload || {}; msg.id = id; msg.type = type;
      worker.postMessage(msg, transfer || []);
    });
  }
  async function loadAi(onProgress, signal) {
    if (loaded && worker) return loaded;
    var g = await gpu();
    var bytes = await modelBytes(onProgress, signal);
    if (signal && signal.aborted) throw cancelled();
    if (onProgress) onProgress({ stage: 'start', fraction: 0 });
    onEngine = onProgress ? function (d) { onProgress(d.fraction >= 1 ? { stage: 'start', fraction: 0 } : { stage: 'download', loaded: d.loaded, total: d.total, fraction: d.fraction }); } : null;
    var info;
    try { info = await call('init', { bytes: bytes, ep: g ? 'auto' : 'wasm', ortBase: new URL('assets/vendor/ort/', ROOT).href, webgpuBase: g ? new URL('assets/vendor/ort-webgpu/', ROOT).href : null }, [bytes]); } finally { onEngine = null; }
    loaded = { ep: info.ep, threads: info.threads };
    return loaded;
  }

  function pixels(src) {
    var w = src.naturalWidth || src.videoWidth || src.width, h = src.naturalHeight || src.videoHeight || src.height;
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(src, 0, 0);
    return x.getImageData(0, 0, w, h);
  }
  function toCanvas(r) {
    var c = document.createElement('canvas'); c.width = r.width; c.height = r.height;
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.data), r.width, r.height), 0, 0);
    return c;
  }

  async function run(src, o) {
    o = o || {};
    var f = o.factor === 4 ? 4 : 2, method = o.method || 'auto', signal = o.signal, t0 = performance.now(), note = '';
    if (signal && signal.aborted) throw cancelled();
    var w = src.naturalWidth || src.width, h = src.naturalHeight || src.height;
    if (!w || !h) throw coded('There is no picture to enlarge.', 'engine');
    var lim = limits(w, h)[f];
    if (!lim.ok) throw coded(lim.why, 'too-big');
    var onAbort = function () { kill(cancelled()); };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
    try {
      var useAi = method === 'ai' || method === 'auto', ep = null, aiFailed = false;
      if (useAi) {
        var st = await status();
        if (st.ai === 'unsupported' || st.ai === 'missing') {
          if (method === 'ai') throw coded(st.reasons[0], st.ai);
          useAi = false; note = st.reasons[0];
        } else if (w * h > (method === 'ai' ? MAX_IN_PX : AUTO_PX[st.ep])) {
          if (method === 'ai') throw coded('This photo is ' + Math.round(w * h / 1e6 * 10) / 10 + ' megapixels. The AI method takes photos up to ' + MAX_IN_PX / 1e6 + '.', 'too-big');
          useAi = false; note = 'The AI method would take a long time on a photo this size, so the standard method was used.';
        } else {
          try { ep = (await loadAi(o.onProgress, signal)).ep; }
          catch (e) {
            kill(e);   /* the memory the model held is free for what comes next */
            if (isAbort(e) || method === 'ai') throw e;
            aiFailed = true;
            useAi = false; note = (e && e.message ? e.message + ' ' : '') + 'The standard method was used instead.';
          }
        }
      }
      if (signal && signal.aborted) throw cancelled();
      var img = pixels(src);
      /* Fixed tile shapes (the graphics path compiles once per shape). Bigger tiles waste less on the overlap. */
      var tile = ep === 'webgpu' ? 244 : 156;
      var res = await call('run', { width: w, height: h, data: img.data.buffer, factor: f, method: useAi ? 'ai' : 'classic', tile: tile, pad: 10 }, [img.data.buffer], function (p) {
        if (o.onProgress) o.onProgress({ stage: 'upscale', fraction: p.total ? p.done / p.total : 0, done: p.done, tiles: useAi ? p.total : 0 });
      });
      return { canvas: toCanvas(res), method: useAi ? 'ai' : 'classic', ep: useAi ? ep : null, ms: Math.round(performance.now() - t0), note: note, aiFailed: aiFailed, width: res.width, height: res.height };
    } catch (e) {
      if (isAbort(e) || (signal && signal.aborted)) throw cancelled();
      if (!e.code) e.code = /memory|allocation/i.test((e && e.message) || '') ? 'memory' : 'engine';
      if (e.code === 'memory' || e.code === 'engine') kill(e);
      throw e;
    } finally {
      if (signal) signal.removeEventListener('abort', onAbort);
    }
  }

  LE.upscale = {
    model: MODEL, CACHE: CACHE,
    status: status, limits: limits, gpu: gpu, available: available, estimate: estimate, aiMaxPixels: function () { return MAX_IN_PX; }, aiAutoPixels: function (ep) { return AUTO_PX[ep] || AUTO_PX.wasm; },
    prefetch: function (onProgress, signal) { return modelBytes(onProgress, signal).then(function (b) { return { bytes: b.byteLength }; }); },
    run: run,
    isCached: function () { return cachedModel().then(function (r) { return !!r; }); },
    remove: function () { kill(); return openCache().then(function (c) { return c ? c.delete(MODEL.url) : false; }); },
    unload: function () { if (worker) kill(); },
    /* Tests: forget the probes (after a stub or a cache change). */
    _reset: function () { gpuP = null; availP = null; }
  };
  /* Recipes: the engine asks LE.capabilities for "upscale-ai" handlers once this file is here. */
  if (LE.capabilities && typeof LE.capabilities.provide === 'function') {
    LE.capabilities.provide('upscale-ai', function (canvas, p) {
      var factor = p && +p.factor >= 3 ? 4 : 2;
      return run(canvas, { factor: factor, method: 'auto' }).then(function (r) {
        var out = r.canvas;
        if (p && +p.factor === 3) { var c3 = document.createElement('canvas'); c3.width = canvas.width * 3; c3.height = canvas.height * 3; var x3 = c3.getContext('2d'); x3.imageSmoothingQuality = 'high'; x3.drawImage(out, 0, 0, c3.width, c3.height); out = c3; }
        return { canvas: out, notice: r.method === 'ai' ? null : { level: 'optimized', message: 'AI upscaling could not run here, so the standard enlargement was used. ' + (r.note || '') } };
      });
    });
  }
})(window);

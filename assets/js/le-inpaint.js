/* JustEdit object remover: takes something out of a photo and fills in what was behind it, on this device.  window.LE.inpaint
 *
 * Loaded on demand (studio module "inpaintlib" in le-studio-lazy.js). Nothing here runs or downloads before that.
 *
 * Two tiers, each an AI fill model run by onnxruntime-web in a worker (le-inpaint-worker.js, pixel work in
 * le-inpaint-core.js):
 *   quick  MI-GAN (MIT), about 28 MB, on the processor. Runs on any device with WebAssembly SIMD.
 *   best   LaMa (Apache-2.0), about 208 MB, on the graphics card (WebGPU). Better at large areas and repeating patterns.
 * Only the painted area changes. Every other pixel of the photo is left exactly as it was.
 *
 *   LE.inpaint.TIERS                        -> { quick: {...}, best: {...} }
 *   LE.inpaint.status()                     -> Promise<{ quick: S, best: S }>
 *        S = { state: 'ready' | 'download' | 'unsupported', why, downloadBytes, modelBytes, cached }
 *   LE.inpaint.pick(status, wish)           -> { tier, note }   the tier to run: the wish when it can run here, else quick
 *   LE.inpaint.fill({ canvas, mask, tier, signal, onProgress })
 *        canvas: the photo (a canvas of your own: it is CHANGED in place, part by part)
 *        mask:   { data: Uint8Array, width, height }   above 127 = remove; may be smaller than the photo
 *        -> Promise<{ tier, note, ms, undo: [{ x, y, before: ImageData }] }>   put `before` back in reverse order to undo
 *        onProgress({ stage: 'download' | 'start' | 'fill', loaded, total, fraction, part, parts })
 *        Rejects with err.code = 'cancelled' | 'empty' | 'all' | 'download' | 'offline' | 'integrity' | 'memory' | 'engine' |
 *        'unsupported'. A rejected or cancelled run leaves the canvas as it was.
 *   LE.inpaint.prefetch(tier, onProgress, signal) / remove(tier) / unload()
 */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.inpaint) return;

  var CACHE = 'le-models-v1';
  var me = (document.currentScript && document.currentScript.src) || location.href;
  var ROOT = new URL('../../', me).href;
  var WORKER = new URL('le-inpaint-worker.js', me).href, CORE = new URL('le-inpaint-core.js', me).href, FETCHER = new URL('le-model-fetch.js', me).href;

  /* Model sources, in order (owner's rule, docs/DEPLOY.md "Model downloads"): Hugging Face pinned to a commit, then the
     backup copy on agents.justedit.io (docs/DEPLOY.md 4h). These files are too big for justedit.io itself, so it is not a
     source. Size and SHA-256 are checked after every download. `key` is only the file's name on this device. */
  var QUICK = {
    id: 'migan-512',
    sources: [
      { host: 'huggingface', url: 'https://huggingface.co/andraniksargsyan/migan/resolve/406830d0fa60666da0071c342ad2fbc8f30c5c64/migan_pipeline_v2.onnx' },
      { host: 'site', url: 'https://agents.justedit.io/models/6f1f3530a1a2324b19752018ce756088b07973cda8d7d890034ace5c8a48c40b/migan-512.onnx' }
    ],
    key: 'assets/models/inpaint/migan-512.onnx', bytes: 28079181,
    sha256: '6f1f3530a1a2324b19752018ce756088b07973cda8d7d890034ace5c8a48c40b',
    label: 'Object remover (Quick)', licence: 'MIT (MI-GAN, Picsart AI Research)', source: 'github.com/Picsart-AI-Research/MI-GAN'
  };
  /* The larger model. It needs the graphics card: on a processor one fill takes minutes, so status() offers it only where
     WebGPU works. Keep `key` in the middle of each entry: scripts/build.js (scanModelCatalogue) splits the text half way
     between two keys to know which sources belong to which file. */
  var BEST = {
    id: 'lama-512',
    sources: [
      { host: 'huggingface', url: 'https://huggingface.co/Carve/LaMa-ONNX/resolve/c3c0c9e468934d62e79c329e35d82dd09ff8c444/lama_fp32.onnx' },
      { host: 'site', url: 'https://agents.justedit.io/models/1faef5301d78db7dda502fe59966957ec4b79dd64e16f03ed96913c7a4eb68d6/lama-512.onnx' }
    ],
    key: 'assets/models/inpaint/lama-512.onnx', bytes: 208044816,
    sha256: '1faef5301d78db7dda502fe59966957ec4b79dd64e16f03ed96913c7a4eb68d6',
    label: 'Object remover (Best)', licence: 'Apache-2.0 (LaMa, Samsung AI Center)', source: 'github.com/advimman/lama'
  };
  var ENGINE = { wasm: 'assets/vendor/ort/ort-wasm-simd-threaded.wasm', gpu: 'assets/vendor/ort-webgpu/ort-wasm-simd-threaded.asyncify.wasm', wasmBytes: 1801878, gpuBytes: 4182412 };
  var TIERS = {
    quick: { id: 'quick', name: 'Quick', model: QUICK, kind: 'migan', ep: 'wasm', engine: ENGINE.wasm, engineBytes: ENGINE.wasmBytes },
    best: { id: 'best', name: 'Best', model: BEST, kind: 'lama', ep: 'webgpu', engine: ENGINE.gpu, engineBytes: ENGINE.gpuBytes }
  };
  [QUICK, BEST].forEach(function (m) { m.url = new URL(m.key, ROOT).href; });
  var SIMD = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
  var MODEL_SIDE = 512;
  var MAX_VIEW = 9e6;     /* pixels: a bigger part of the photo is filled a little smaller and enlarged */

  (global.LE_SUPPORT_DEFS = global.LE_SUPPORT_DEFS || []).push(
    { id: 'studio.object-remover', name: 'Object remover', group: 'On-device AI', needs: ['wasm', 'wasm-simd', 'worker'], wants: ['device-memory-4gb'], memoryMB: 600, downloadMB: 28, engineMB: 2, note: 'Runs on the processor.' },
    { id: 'studio.object-remover-best', name: 'Object remover, Best', group: 'On-device AI', needs: ['wasm', 'wasm-simd', 'worker', 'webgpu'], wants: ['device-memory-8gb'], memoryMB: 2000, downloadMB: 208, engineMB: 4, note: 'Needs a graphics card the browser can use (WebGPU).' });
  function describe() {
    if (!global.LEPwa || typeof global.LEPwa.describeModel !== 'function') return;
    global.LEPwa.describeModel(QUICK.id, { name: 'Object remover (Quick)', about: 'MI-GAN (MIT)' });
    global.LEPwa.describeModel(BEST.id, { name: 'Object remover (Best)', about: 'LaMa (Apache-2.0)' });
  }
  if (global.LEPwa) describe(); else global.addEventListener('le-pwa-ready', describe, { once: true });

  function coded(msg, code) { var e = new Error(msg); e.code = code; return e; }
  function cancelled() { var e = coded('Cancelled', 'cancelled'); e.name = 'AbortError'; return e; }
  function isAbort(e) { return e && (e.name === 'AbortError' || e.code === 'cancelled'); }
  function script(src) {
    if (LE.lazy) return LE.lazy(src);
    return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  }
  function core() { return global.LEInpaintCore ? Promise.resolve(global.LEInpaintCore) : script(CORE).then(function () { return global.LEInpaintCore; }); }
  function fetcher() { return LE.modelFetch ? Promise.resolve(LE.modelFetch) : script(FETCHER).then(function () { return LE.modelFetch; }); }

  /* ---------- what can run here ---------- */
  var gpuP = null;
  function gpu() {
    if (gpuP) return gpuP;
    gpuP = Promise.resolve().then(function () {
      if (!navigator.gpu || typeof navigator.gpu.requestAdapter !== 'function') return { ok: false, why: 'This browser cannot use the graphics card for AI yet. A current Chrome or Edge can.' };
      return navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }).then(function (a) {
        if (!a) {
          /* it answered before: gone for now (a driver that stopped), not missing */
          gpuP = null;
          var was = false; try { was = localStorage.getItem('le-gpu-ok') === '1'; } catch (e) { /* private window */ }
          if (was) return { ok: true, why: '' };
          return { ok: false, why: 'This device has no graphics card the browser can use.' };
        }
        try { localStorage.setItem('le-gpu-ok', '1'); } catch (e) { /* private window */ }
        var room = a.limits ? Math.min(a.limits.maxStorageBufferBindingSize || 0, a.limits.maxBufferSize || 0) / 1048576 : 0;
        if (room && room < 120) return { ok: false, why: 'The graphics card in this device does not have the room it needs.' };
        if (LE.perf && LE.perf.mode && LE.perf.mode() === 'saver') return { ok: false, why: 'Battery saver is on in Settings. Switch it off to use Best.' };
        return { ok: true, why: '' };
      });
    }).catch(function () { gpuP = null; return { ok: true, why: '' }; });   /* no answer now: a try says what happens */
    return gpuP;
  }
  function base() {
    var simd = false;
    try { simd = typeof WebAssembly === 'object' && WebAssembly.validate(SIMD); } catch (e) { simd = false; }
    if (!simd) return 'This browser is too old for the object remover. A current Chrome, Edge, Firefox or Safari can run it.';
    if (typeof Worker !== 'function') return 'This browser cannot run background workers, which the object remover needs.';
    return '';
  }
  /* What is remembered about Best: it never switches it off, it only stops it being picked by itself. */
  function past() {
    var h = LE.support && LE.support.history ? LE.support.history('studio.object-remover-best') : null;
    return h && h.fail ? { failed: true, crashed: !!h.crash } : { failed: false, crashed: false };
  }
  function cached(url) {
    if (!global.caches) return Promise.resolve(false);
    return caches.open(CACHE).then(function (c) { return c.match(url); }).then(function (r) { return !!r; }, function () { return false; });
  }
  function one(t) {
    var why = base();
    var can = why ? Promise.resolve(why) : t.ep === 'webgpu' ? gpu().then(function (g) { return g.ok ? '' : g.why; }) : Promise.resolve('');
    return Promise.all([can, cached(t.model.url), cached(new URL(t.engine, ROOT).href)]).then(function (r) {
      if (r[0]) return { state: 'unsupported', why: r[0], downloadBytes: 0, modelBytes: 0, cached: r[1] };
      /* deviceMemory is a guess (rounded, capped): Best is offered all the same, marked experimental. */
      var p = t.id === 'best' ? past() : {};
      return { state: r[1] ? 'ready' : 'download', why: '', failed: !!p.failed, crashed: !!p.crashed, experimental: t.ep === 'webgpu' && !!(navigator.deviceMemory && navigator.deviceMemory < 4), modelBytes: r[1] ? 0 : t.model.bytes, downloadBytes: (r[1] ? 0 : t.model.bytes) + (r[2] ? 0 : t.engineBytes), cached: r[1] };
    });
  }
  function status() { return Promise.all([one(TIERS.quick), one(TIERS.best)]).then(function (r) { return { quick: r[0], best: r[1] }; }); }
  function pick(s, wish) {
    if (wish === 'best' && s.best.state === 'unsupported') return { tier: 'quick', note: s.best.why + ' Quick was used instead.' };
    return { tier: wish === 'best' ? 'best' : 'quick', note: '' };
  }

  /* ---------- the model and its worker ---------- */
  var worker = null, loaded = null, seq = 0, pending = {}, onEngine = null;   /* onEngine: the AI engine's own download (le-ai-engine.js) */
  function kill(err) {
    if (worker) { worker.terminate(); worker = null; }
    loaded = null;
    Object.keys(pending).forEach(function (k) { pending[k].reject(err || cancelled()); delete pending[k]; });
  }
  function start() {
    if (worker) return;
    worker = new Worker(WORKER);
    worker.onmessage = function (e) {
      var d = e.data, p = pending[d.id];
      if (d.type === 'engine') { if (onEngine) onEngine(d); return; }
      if (!p || d.type === 'progress') return;
      delete pending[d.id];
      if (d.ok) p.resolve(d); else p.reject(coded(d.error || 'The object remover stopped.', /memory|allocation|code \d+|out of/i.test(d.error || '') ? 'memory' : 'engine'));
    };
    worker.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); kill(coded((e && e.message) || 'The object remover stopped.', 'engine')); };
  }
  function call(type, payload, transfer) {
    start();
    return new Promise(function (resolve, reject) {
      var id = ++seq, msg = payload || {};
      pending[id] = { resolve: resolve, reject: reject };
      msg.id = id; msg.type = type;
      worker.postMessage(msg, transfer || []);
    });
  }
  async function bytesOf(t, onProgress, signal) {
    var F = await fetcher();
    try { return (await F.get(t.model, { onProgress: onProgress, signal: signal, root: ROOT })).buf; }
    catch (e) {
      if (isAbort(e)) throw cancelled();
      if (e.code === 'offline') e.message = 'You are offline, and the object remover has not been downloaded yet. Connect once, then it works offline.';
      throw e;
    }
  }
  async function load(t, onProgress, signal) {
    if (loaded === t.id && worker) return;
    var bytes = await bytesOf(t, onProgress, signal);
    if (signal && signal.aborted) throw cancelled();
    if (onProgress) onProgress({ stage: 'start', fraction: 0 });
    if (worker) kill();
    onEngine = onProgress ? function (d) { onProgress(d.fraction >= 1 ? { stage: 'start', fraction: 0 } : { loaded: d.loaded, total: d.total, fraction: d.fraction, cached: false }); } : null;
    try {
      await call('init', { bytes: bytes, kind: t.kind, ep: t.ep, ortBase: new URL('assets/vendor/ort/', ROOT).href, webgpuBase: new URL('assets/vendor/ort-webgpu/', ROOT).href }, [bytes]);
    } catch (e) {
      if (!isAbort(e)) kill(e);
      throw e;
    } finally { onEngine = null; }
    loaded = t.id;
  }

  /* ---------- the fill ---------- */
  function canvasOf(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  /* The painted area inside `view` at w x h, as one byte per pixel. */
  function maskPart(maskCv, sx, sy, view, w, h) {
    var c = canvasOf(w, h), x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(maskCv, view.x * sx, view.y * sy, view.w * sx, view.h * sy, 0, 0, w, h);
    var d = x.getImageData(0, 0, w, h).data, out = new Uint8Array(w * h);
    for (var i = 0; i < out.length; i++) out[i] = d[i * 4 + 3] > 100 ? 255 : 0;
    return out;
  }
  function maskCanvas(m) {
    var c = canvasOf(m.width, m.height), x = c.getContext('2d'), im = x.createImageData(m.width, m.height);
    for (var i = 0; i < m.data.length; i++) im.data[i * 4 + 3] = m.data[i];
    x.putImageData(im, 0, 0);
    return c;
  }
  /* Best is watched (LE.support.guard): a tab it takes down is remembered, so it is asked about before it starts again. */
  function fill(o) {
    var S = LE.support;
    if (!o || o.tier !== 'best' || !S || !S.guard) return fillNow(o);
    return S.guard('studio.object-remover-best', function () { return fillNow(o); }).then(function (r) { S.reportSuccess('studio.object-remover-best'); return r; });
  }
  async function fillNow(o) {
    var t0 = performance.now(), signal = o.signal, cv = o.canvas, m = o.mask, say = o.onProgress || function () {};
    if (signal && signal.aborted) throw cancelled();
    var C = await core(), W = cv.width, H = cv.height;
    var painted = 0;
    for (var i = 0; i < m.data.length; i++) if (m.data[i] > 127) painted++;
    if (!painted) throw coded('Paint over something first.', 'empty');
    if (painted > m.data.length * 0.8) throw coded('Almost the whole photo is painted, so there is nothing to fill it from. Paint a smaller area.', 'all');
    var s = await status(), p = pick(s, o.tier), t = TIERS[p.tier];
    if (s[p.tier].state === 'unsupported') throw coded(s[p.tier].why, 'unsupported');
    var undo = [], x = cv.getContext('2d');
    var onAbort = function () { kill(cancelled()); };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
    try {
      await load(t, function (q) { say(q.stage === 'start' ? q : { stage: 'download', loaded: q.loaded, total: q.total, fraction: q.fraction, cached: q.cached }); }, signal);
      var edge = Math.max(2, Math.round(Math.max(W, H) * 0.0022));   /* the painted line plus a hair, so no outline of the object is left */
      var list = C.regions(m.data, m.width, m.height, { W: W, H: H, min: MODEL_SIDE, grow: edge * 2 });
      var mcv = maskCanvas(m), sx = m.width / W, sy = m.height / H;
      for (var k = 0; k < list.length; k++) {
        if (signal && signal.aborted) throw cancelled();
        say({ stage: 'fill', part: k + 1, parts: list.length, fraction: k / list.length });
        var v = list[k].view, q = Math.min(1, Math.sqrt(MAX_VIEW / (v.w * v.h))), w = Math.max(1, Math.round(v.w * q)), h = Math.max(1, Math.round(v.h * q));
        var part = canvasOf(w, h), px = part.getContext('2d', { willReadFrequently: true });
        px.imageSmoothingQuality = 'high';
        px.drawImage(cv, v.x, v.y, v.w, v.h, 0, 0, w, h);
        var img = px.getImageData(0, 0, w, h), mk = C.grow(maskPart(mcv, sx, sy, v, w, h), w, h, Math.max(1, Math.round(edge * q)));
        var res = await call('fill', { width: w, height: h, data: img.data.buffer, mask: mk.buffer, feather: Math.max(1, Math.round(edge * q)) }, [img.data.buffer, mk.buffer]);
        var out = canvasOf(w, h);
        out.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(res.data), w, h), 0, 0);
        /* only the hole's own box is kept for undo, and only painted pixels are drawn over */
        var b = box(new Uint8ClampedArray(res.data), w, h);
        if (b) {
          var X = Math.max(0, Math.floor(v.x + b.x / q) - 1), Y = Math.max(0, Math.floor(v.y + b.y / q) - 1);
          var X2 = Math.min(W, Math.ceil(v.x + (b.x + b.w) / q) + 1), Y2 = Math.min(H, Math.ceil(v.y + (b.y + b.h) / q) + 1);
          undo.push({ x: X, y: Y, before: x.getImageData(X, Y, X2 - X, Y2 - Y) });
          x.save();
          x.globalCompositeOperation = 'source-atop';   /* a see-through photo keeps its shape */
          x.imageSmoothingQuality = 'high';
          if (q === 1) x.drawImage(out, v.x, v.y); else x.drawImage(out, 0, 0, w, h, v.x, v.y, v.w, v.h);
          x.restore();
        }
      }
      say({ stage: 'fill', part: list.length, parts: list.length, fraction: 1 });
      return { tier: p.tier, note: p.note, ms: Math.round(performance.now() - t0), undo: undo };
    } catch (e) {
      undo.reverse().forEach(function (u) { x.putImageData(u.before, u.x, u.y); });
      if (isAbort(e) || (signal && signal.aborted)) throw cancelled();
      if (!e.code) e.code = /memory|allocation/i.test((e && e.message) || '') ? 'memory' : 'engine';
      if (e.code === 'memory' || e.code === 'engine') kill(e);
      throw e;
    } finally {
      if (signal) signal.removeEventListener('abort', onAbort);
    }
  }
  function box(d, w, h) {
    var x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  LE.inpaint = {
    TIERS: TIERS, CACHE: CACHE, status: status, pick: pick, fill: fill, gpu: gpu,
    prefetch: function (tier, onProgress, signal) { return bytesOf(TIERS[tier] || TIERS.quick, onProgress, signal).then(function (b) { return { bytes: b.byteLength }; }); },
    remove: function (tier) { kill(); return global.caches ? caches.open(CACHE).then(function (c) { return c.delete((TIERS[tier] || TIERS.quick).model.url); }) : Promise.resolve(false); },
    unload: function () { if (worker) kill(); },
    _reset: function () { gpuP = null; }   /* tests */
  };
})(window);

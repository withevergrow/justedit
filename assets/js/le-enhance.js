/* JustEdit photo enhancer: makes a photo clearer, brighter and sharper, on this device.  window.LE.enhance
 *
 * Loaded on demand (studio module "enhancelib" in le-studio-lazy.js). Nothing here runs or downloads before that.
 *
 *   1. Light and colour   le-enhance-core.js: no AI, no download, instant.
 *   2. Clean and sharpen  an AI model (le-upscale-worker.js runs it):
 *                           quick  Real-ESRGAN general x4v3 (BSD-3), 5 MB: the upscaler's model. Any device.
 *                           best   Real-ESRGAN x4plus (BSD-3), 67 MB: more detail. Needs the graphics card (WebGPU).
 *   3. Faces              GFPGAN 1.4, about 170 MB, best only, and only when the photo has faces. Its licence is an owner
 *                         exception (assets/vendor/LICENSES.md, "Optional model: clearer faces in the photo enhancer").
 *   4. Size               the same, 2x or 4x: the models draw at 4x, so a bigger photo keeps more of what they found.
 *
 *   LE.enhance.status()                  -> Promise<{ quick: S, best: S, faces: S }>
 *        S = { state: 'ready' | 'download' | 'unsupported', why, downloadBytes }
 *   LE.enhance.pick(status, wish)        -> { tier, note }
 *   LE.enhance.sizes(w, h)               -> { 1: { ok, width, height, why }, 2: ..., 4: ... }
 *   LE.enhance.analyse(canvas)           -> report (le-enhance-core.js)
 *   LE.enhance.clean(canvas, { tier, size, report, signal, onProgress })
 *                                        -> Promise<{ canvas (at the new size), tier, model, note, ms }>
 *   LE.enhance.findFaces(canvas, { signal, onProgress })  -> Promise<[{ points, box, size }]>   in photo pixels, largest first
 *   LE.enhance.faces(canvas, list, { report, signal, onProgress }) -> Promise<[{ canvas, back, weight }]>   one drawn patch per face
 *   LE.enhance.compose({ photo, cleaned, faces, size, clean, face, side }) -> canvas   the mix at the strengths asked (0..100)
 *   LE.enhance.light(canvas, report, k, now) -> Promise   in place; now: on this thread (previews)
 *   LE.enhance.unload()
 *   Errors carry a code: 'cancelled' | 'download' | 'offline' | 'integrity' | 'memory' | 'engine' | 'unsupported'.
 */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.enhance) return;

  var CACHE = 'le-models-v1';
  var me = (document.currentScript && document.currentScript.src) || location.href;
  var ROOT = new URL('../../', me).href;
  var AI_WORKER = new URL('le-upscale-worker.js', me).href, LIGHT_WORKER = new URL('le-enhance-worker.js', me).href;
  var FETCHER = new URL('le-model-fetch.js', me).href, MAPS = new URL('le-maps.js', me).href;

  /* Sources in order (owner's rule, docs/DEPLOY.md "Model downloads"): Hugging Face pinned to a commit, then the backup copy
     on agents.justedit.io. These files are too big for justedit.io itself, so it is not a source. Size and SHA-256 are
     checked after every download. Keep `key` in the middle of each entry: scripts/build.js
     (scanModelCatalogue) splits the text half way between two keys to know which sources belong to which file. */
  var SHARP = {
    id: 'realesrgan-x4plus',
    sources: [
      { host: 'huggingface', url: 'https://huggingface.co/jonathanst29/tinier-upscale-models/resolve/899dc1e4b22bbf1955c2f1739c085edc080cb366/realesrgan-x4plus.onnx' },
      { host: 'site', url: 'https://agents.justedit.io/models/4ed6a45a8185bde6c8d7c7790a6e80e3c5b9f608946f634021068dd0fd0473c8/realesrgan-x4plus.onnx' }
    ],
    key: 'assets/models/enhance/realesrgan-x4plus.onnx', bytes: 67051618,
    sha256: '4ed6a45a8185bde6c8d7c7790a6e80e3c5b9f608946f634021068dd0fd0473c8',
    label: 'Photo enhancer (Best)', licence: 'BSD-3-Clause (Real-ESRGAN, Xintao Wang)', source: 'github.com/xinntao/Real-ESRGAN (RealESRGAN_x4plus)'
  };
  /* Exported by scripts/models/export_gfpgan.py from the official weights (github.com/TencentARC/GFPGAN, release v1.3.0). No
     public copy of this file exists, so agents.justedit.io is its only source. */
  var FACES = {
    id: 'gfpgan-1.4',
    sources: [
      { host: 'site', url: 'https://agents.justedit.io/models/7fae344a1f62c8d01e3f7d19becec7a5e91e0f0dccac1933a00b52fbff82ef73/gfpgan-1.4.onnx' }
    ],
    key: 'assets/models/enhance/gfpgan-1.4.onnx', bytes: 170276140,
    sha256: '7fae344a1f62c8d01e3f7d19becec7a5e91e0f0dccac1933a00b52fbff82ef73',
    label: 'Photo enhancer (faces)', licence: 'Apache-2.0 with non-commercial parts (GFPGAN, Tencent ARC): owner exception', source: 'github.com/TencentARC/GFPGAN (GFPGANv1.4)'
  };
  [SHARP, FACES].forEach(function (m) { m.url = new URL(m.key, ROOT).href; });

  var ENGINE = 'assets/vendor/ort-webgpu/ort-wasm-simd-threaded.asyncify.wasm', ENGINE_BYTES = 4182412;
  /* How long cleaning a photo may take, and the most pixels that go through the model. */
  var BUDGET = { quick: { ms: 40000, px: 6e6, floor: 2e5 }, best: { ms: 45000, px: 3e6, floor: 2e5 } };
  var TILE = { quick: { tile: 244, pad: 10 }, wasm: { tile: 156, pad: 10 }, best: { tile: 208, pad: 24, feather: 14 } };
  var MAX_PX = { desktop: 36e6, modern: 20e6, older: 12e6 };
  var FACE = 512, MAX_FACES = 10;

  (global.LE_SUPPORT_DEFS = global.LE_SUPPORT_DEFS || []).push(
    { id: 'studio.enhance', name: 'Photo enhancer', group: 'On-device AI', needs: ['wasm', 'wasm-simd', 'worker'], wants: ['webgpu', 'device-memory-4gb'], memoryMB: 700, downloadMB: 5, engineMB: 2, note: 'Uses the graphics card when the browser offers one (WebGPU), the processor otherwise.' },
    { id: 'studio.enhance-best', name: 'Photo enhancer, Best', group: 'On-device AI', needs: ['wasm', 'wasm-simd', 'worker', 'webgpu'], wants: ['device-memory-8gb'], memoryMB: 2000, downloadMB: 67, engineMB: 4, note: 'Needs a graphics card the browser can use. Faces are one more download (170 MB), and it asks first.' });
  function describe() {
    if (!global.LEPwa || typeof global.LEPwa.describeModel !== 'function') return;
    global.LEPwa.describeModel(SHARP.id, { name: 'Photo enhancer (Best)', about: 'Real-ESRGAN x4plus (BSD-3-Clause)' });
    global.LEPwa.describeModel(FACES.id, { name: 'Photo enhancer (faces)', about: 'GFPGAN 1.4' });
  }
  if (global.LEPwa) describe(); else global.addEventListener('le-pwa-ready', describe, { once: true });

  function coded(msg, code) { var e = new Error(msg); e.code = code; return e; }
  function cancelled() { var e = coded('Cancelled', 'cancelled'); e.name = 'AbortError'; return e; }
  function isAbort(e) { return e && (e.name === 'AbortError' || e.code === 'cancelled'); }
  function core() { return global.LEEnhanceCore; }
  function canvasOf(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; }
  function script(src) {
    if (LE.lazy) return LE.lazy(src);
    return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  }
  function fetcher() { return LE.modelFetch ? Promise.resolve(LE.modelFetch) : script(FETCHER).then(function () { return LE.modelFetch; }); }
  function device() {
    var t = LE.device && LE.device.tier ? LE.device.tier() : 'desktop';
    if (navigator.deviceMemory && navigator.deviceMemory <= 2) t = 'older';
    return MAX_PX[t] ? t : 'desktop';
  }

  /* ---------- what can run here ---------- */
  var gpuP = null;
  function gpu() {
    if (gpuP) return gpuP;
    gpuP = Promise.resolve().then(function () {
      if (!navigator.gpu || typeof navigator.gpu.requestAdapter !== 'function') return 'This browser cannot use the graphics card for AI yet. A current Chrome or Edge can.';
      return navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }).then(function (a) {
        if (!a) {
          /* it answered before: gone for now (a driver that stopped), not missing */
          gpuP = null;
          var was = false; try { was = localStorage.getItem('le-gpu-ok') === '1'; } catch (e) { /* private window */ }
          if (was) return '';
          return 'This device has no graphics card the browser can use.';
        }
        try { localStorage.setItem('le-gpu-ok', '1'); } catch (e) { /* private window */ }
        var room = a.limits ? Math.min(a.limits.maxStorageBufferBindingSize || 0, a.limits.maxBufferSize || 0) / 1048576 : 0;
        if (room && room < 120) return 'The graphics card in this device does not have the room it needs.';
        if (LE.perf && LE.perf.mode && LE.perf.mode() === 'saver') return 'Battery saver is on in Settings. Switch it off to use Best.';
        return '';
      });
    }).catch(function () { gpuP = null; return ''; });   /* no answer now: a try says what happens */
    return gpuP;
  }
  /* A guess (browsers round and cap what they report): Best is offered all the same, marked experimental. */
  function experimental() { return !!(navigator.deviceMemory && navigator.deviceMemory < 4); }
  function cached(url) {
    if (!global.caches) return Promise.resolve(false);
    return caches.open(CACHE).then(function (c) { return c.match(url); }).then(function (r) { return !!r; }, function () { return false; });
  }
  /* What is remembered: it never switches Best off, it only stops it being picked by itself. */
  function past(id) {
    var h = LE.support && LE.support.history ? LE.support.history(id) : null;
    return h && h.fail ? { failed: true, crashed: !!h.crash } : { failed: false, crashed: false };
  }
  function status() {
    return Promise.all([gpu(), LE.upscale.status(), cached(SHARP.url), cached(FACES.url), cached(new URL(ENGINE, ROOT).href)]).then(function (r) {
      var no = r[0] || '', up = r[1], eng = r[4] ? 0 : ENGINE_BYTES;
      var off = function (why) { return { state: 'unsupported', why: why, downloadBytes: 0 }; };
      return {
        quick: up.ai === 'unsupported' || up.ai === 'missing' ? off(up.reasons[0] || 'It cannot run here.') : { state: up.ai, why: '', downloadBytes: up.downloadBytes || 0 },
        best: no ? off(no) : { state: r[2] ? 'ready' : 'download', why: '', failed: past('studio.enhance-best').failed, crashed: past('studio.enhance-best').crashed, experimental: experimental(), downloadBytes: (r[2] ? 0 : SHARP.bytes) + eng },
        faces: no ? off(no) : { state: r[3] ? 'ready' : 'download', why: '', downloadBytes: (r[3] ? 0 : FACES.bytes) }
      };
    });
  }
  function pick(s, wish) {
    if (wish === 'best' && s.best.state === 'unsupported') return { tier: 'quick', note: s.best.why + ' Quick was used instead.' };
    return { tier: wish === 'best' ? 'best' : 'quick', note: '' };
  }
  function sizes(w, h) {
    var out = { 1: { ok: true, width: w, height: h, why: '' } }, cap = MAX_PX[device()], edge = LE.upscale.limits(w, h);
    [2, 4].forEach(function (f) {
      var px = w * f * h * f, why = edge[f].ok ? '' : edge[f].why;
      if (!why && px > cap) why = 'That would be ' + Math.round(px / 1e6) + ' megapixels. JustEdit makes up to ' + Math.round(cap / 1e6) + ' here.';
      out[f] = { ok: !why, width: w * f, height: h * f, why: why };
    });
    return out;
  }

  /* ---------- models and workers ---------- */
  var hosts = {};   /* { ai | light: { worker, pending, model, ep, perPixel } }; one AI model at a time, so the graphics card holds one */
  var seq = 0;
  function host(name, url) {
    var h = hosts[name];
    if (h) return h;
    h = hosts[name] = { worker: new Worker(url), pending: {}, model: null, ep: null, perPixel: 0 };
    h.worker.onmessage = function (e) {
      var d = e.data, p = h.pending[d.id];
      if (d.type === 'engine') { if (h.onEngine) h.onEngine(d); return; }   /* the AI engine's own download (le-ai-engine.js) */
      if (!p) return;
      if (d.type === 'progress') { if (p.onProgress) p.onProgress(d); return; }
      delete h.pending[d.id];
      if (d.ok) p.resolve(d); else p.reject(coded(d.error || 'The enhancer stopped.', /memory|allocation|code \d+|out of/i.test(d.error || '') ? 'memory' : 'engine'));
    };
    h.worker.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); kill(name, coded((e && e.message) || 'The enhancer stopped.', 'engine')); };
    return h;
  }
  function kill(name, err) {
    var h = hosts[name];
    if (!h) return;
    delete hosts[name];
    h.worker.terminate();
    Object.keys(h.pending).forEach(function (k) { h.pending[k].reject(err || cancelled()); });
  }
  function call(h, type, payload, transfer, onProgress) {
    return new Promise(function (resolve, reject) {
      var id = ++seq, msg = payload || {};
      h.pending[id] = { resolve: resolve, reject: reject, onProgress: onProgress };
      msg.id = id; msg.type = type;
      h.worker.postMessage(msg, transfer || []);
    });
  }
  async function bytesOf(model, onProgress, signal) {
    if (model === LE.upscale.model) model = Object.assign({}, model, { url: LE.upscale.model.url });
    var F = await fetcher();
    try { return (await F.get(model, { signal: signal, root: ROOT, onProgress: function (q) { if (onProgress) onProgress({ stage: 'download', loaded: q.loaded, total: q.total, fraction: q.fraction, what: model.id }); } })).buf; }
    catch (e) {
      if (isAbort(e)) throw cancelled();
      if (e.code === 'offline') e.message = 'You are offline, and this has not been downloaded yet. Connect once, then it works offline.';
      throw e;
    }
  }
  async function ready(model, ep, o) {
    var h = hosts.ai;
    if (h && h.model === model.id) return h;
    kill('ai');
    var bytes = await bytesOf(model, o.onProgress, o.signal);
    if (o.signal && o.signal.aborted) throw cancelled();
    if (o.onProgress) o.onProgress({ stage: 'start', fraction: null, what: model.id });
    h = host('ai', AI_WORKER);
    h.onEngine = o.onProgress ? function (d) { o.onProgress(d.fraction >= 1 ? { stage: 'start', fraction: null, what: 'ai-engine' } : { stage: 'download', loaded: d.loaded, total: d.total, fraction: d.fraction, what: 'ai-engine' }); } : null;
    var info = await call(h, 'init', { bytes: bytes, ep: ep, ortBase: new URL('assets/vendor/ort/', ROOT).href, webgpuBase: ep === 'wasm' ? null : new URL('assets/vendor/ort-webgpu/', ROOT).href }, [bytes]);
    h.model = model.id; h.ep = info.ep;
    return h;
  }
  function watch(signal) {   /* stopping ends the worker: a model cannot be interrupted half way */
    if (!signal) return function () {};
    if (signal.aborted) throw cancelled();
    var f = function () { kill('ai', cancelled()); };
    signal.addEventListener('abort', f, { once: true });
    return function () { signal.removeEventListener('abort', f); };
  }
  function wrap(e, signal) {
    if (isAbort(e) || (signal && signal.aborted)) return cancelled();
    if (!e.code) e.code = /memory|allocation/i.test((e && e.message) || '') ? 'memory' : 'engine';
    if (e.code === 'memory' || e.code === 'engine') kill('ai', e);
    return e;
  }
  function pixels(cv) { return cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height); }
  /* A copy at another size, in halves on the way down, so nothing is skipped. */
  function resized(cv, w, h) {
    var cur = cv, cw = cv.width, ch = cv.height;
    while (cw > w * 2 && ch > h * 2) { var nw = Math.ceil(cw / 2), nh = Math.ceil(ch / 2), t = canvasOf(nw, nh), tx = t.getContext('2d'); tx.imageSmoothingQuality = 'high'; tx.drawImage(cur, 0, 0, nw, nh); cur = t; cw = nw; ch = nh; }
    var out = canvasOf(w, h), x = out.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(cur, 0, 0, w, h);
    return out;
  }

  /* ---------- clean up and sharpen ---------- */
  /* The tile size, near the usual one, that covers this picture with the least work: a tile at the edge costs a whole tile. */
  function tileFor(w, h, t) {
    var best = t.tile, cost = Infinity;
    for (var T = Math.round(t.tile * 0.7 / 4) * 4; T <= t.tile * 1.35; T += 4) { var c = Math.ceil(w / T) * Math.ceil(h / T) * Math.pow(T + 2 * t.pad, 2); if (c < cost) { cost = c; best = T; } }
    return best;
  }
  /* Best is watched (LE.support.guard): a tab it takes down is remembered, so it is asked about before it starts again. */
  function clean(photo, o) {
    var S = LE.support;
    if (!o || o.tier !== 'best' || !S || !S.guard) return cleanNow(photo, o);
    return S.guard('studio.enhance-best', function () { return cleanNow(photo, o); }).then(function (r) { S.reportSuccess('studio.enhance-best'); return r; });
  }
  async function cleanNow(photo, o) {
    o = o || {};
    var t0 = performance.now(), size = o.size === 4 ? 4 : o.size === 2 ? 2 : 1, W = photo.width, H = photo.height, rep = o.report || { scale: 1 }, say = o.onProgress || function () {};
    var off = watch(o.signal);
    try {
      var s = await status(), p = pick(s, o.tier);
      if (s[p.tier].state === 'unsupported') throw coded(s[p.tier].why, 'unsupported');
      var onGpu = !(await gpu());
      /* The size at which the photo goes in. A soft photo goes in smaller, at the size where it is sharp: the model then draws
         the missing detail instead of copying the blur. Never so small that the result has to be stretched. */
      var limit = BUDGET.best.px / (W * H), want = o.at || Math.min(1, Math.max(rep.scale || 1, size / 4)), tier = p.tier, at, h, tile, model;
      if (tier === 'best' && Math.sqrt(limit) < want * 0.6) tier = 'quick';   /* the same rule as below, known before anything downloads */
      for (;;) {
        model = tier === 'best' ? SHARP : LE.upscale.model;
        h = await ready(model, tier === 'best' ? 'webgpu' : onGpu ? 'auto' : 'wasm', o);   /* a failure is said where the person is, with Try again and Use Quick: never another quality by itself */
        tile = tier === 'best' ? TILE.best : h.ep === 'webgpu' ? TILE.quick : TILE.wasm;
        if (!h.perPixel) { say({ stage: 'start', fraction: null, what: model.id }); h.perPixel = (await call(h, 'speed', { tile: tile.tile, pad: tile.pad })).perPixel || 0.0001; }
        var b = BUDGET[tier], max = Math.max(b.floor, Math.min(b.px, b.ms / h.perPixel));
        at = Math.min(want, Math.sqrt(max / (W * H)));
        /* A photo so large that the Best model would have to shrink it a lot loses more than it gains: the quick model reads
           it at nearly its own size instead. (Best still redraws its faces.) */
        if (tier === 'best' && at < want * 0.6) { tier = 'quick'; continue; }
        break;
      }
      var iw = Math.max(16, Math.round(W * at)), ih = Math.max(16, Math.round(H * at)), need = size / at, factor = need <= 1.01 ? 1 : need <= 2.02 ? 2 : 4;
      var input = iw === W && ih === H ? photo : resized(photo, iw, ih), img = pixels(input), began = performance.now();
      say({ stage: 'clean', fraction: 0, left: null });
      var res = await call(h, 'run', { width: iw, height: ih, data: img.data.buffer, factor: factor, method: 'ai', tile: tileFor(iw, ih, tile), pad: tile.pad, feather: tile.feather || 0 }, [img.data.buffer], function (q) {
        var f = q.total ? q.done / q.total : 0;
        say({ stage: 'clean', fraction: f, left: f > 0.02 ? (performance.now() - began) * (1 - f) / f : null });
      });
      var out = canvasOf(res.width, res.height);
      out.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(res.data), res.width, res.height), 0, 0);
      if (out.width !== W * size || out.height !== H * size) out = resized(out, W * size, H * size);
      return { canvas: out, tier: p.tier, model: model.id, at: at, note: p.note, ms: Math.round(performance.now() - t0) };
    } catch (e) { throw wrap(e, o.signal); } finally { off(); }
  }

  /* ---------- faces ---------- */
  async function findFaces(photo, o) {
    o = o || {};
    if (!LE.maps) await script(MAPS);
    var W = photo.width, H = photo.height;
    var list = await LE.maps.face(photo, { maxFaces: MAX_FACES, parts: false, blendshapes: false, confirmed: true, signal: o.signal, maxSide: Math.min(1600, Math.max(W, H)), onProgress: o.onProgress });
    var out = [];
    list.forEach(function (f) {
      if (f.score != null && f.score < 0.5) return;
      var L = f.landmarks, at = function (i) { return [L[i][0] * W, L[i][1] * H]; };
      /* the irises, the tip of the nose and the corners of the mouth */
      var points = [at(468), at(473), at(1), at(61), at(291)], m = core().align(points);
      if (!m || m.size < 40) return;   /* too small to know whose face it is: redrawing it would invent a person */
      out.push({ points: points, box: { x: f.box.x * W, y: f.box.y * H, w: f.box.w * W, h: f.box.h * H }, size: m.size, m: m });
    });
    return out.sort(function (a, b) { return b.size - a.size; }).slice(0, MAX_FACES);
  }
  var maskCv = null;
  function mask() {   /* where the redrawn face shows: an oval over the face, soft at its edge */
    if (maskCv) return maskCv;
    maskCv = canvasOf(FACE, FACE);
    var x = maskCv.getContext('2d', { willReadFrequently: true }), im = x.createImageData(FACE, FACE);
    for (var j = 0; j < FACE; j++) for (var i = 0; i < FACE; i++) {
      var d = Math.hypot((i - 256) / 205, (j - 276) / 228), a = (1 - d) / 0.24;
      a = a < 0 ? 0 : a > 1 ? 1 : a; a = a * a * (3 - 2 * a);
      im.data[(j * FACE + i) * 4 + 3] = a * 255;
    }
    x.putImageData(im, 0, 0);
    return maskCv;
  }
  async function faces(photo, list, o) {
    o = o || {};
    var say = o.onProgress || function () {}, rep = o.report || { scale: 1, noise: 0 }, out = [], off = watch(o.signal);
    if (!list.length) { off(); return out; }
    try {
      var why = await gpu();
      if (why) throw coded(why, 'unsupported');
      var h = await ready(FACES, 'webgpu', o);
      for (var n = 0; n < list.length; n++) {
        say({ stage: 'faces', face: n + 1, count: list.length, fraction: n / list.length });
        var f = list[n], m = f.m, c = canvasOf(FACE, FACE), x = c.getContext('2d', { willReadFrequently: true });
        x.fillStyle = 'rgb(133,133,133)'; x.fillRect(0, 0, FACE, FACE);
        x.imageSmoothingQuality = 'high';
        x.setTransform(m.a, m.b, m.c, m.d, m.e, m.f);
        x.drawImage(photo, 0, 0);
        x.setTransform(1, 0, 0, 1, 0, 0);
        var px = x.getImageData(0, 0, FACE, FACE), N = FACE * FACE, inp = new Float32Array(N * 3), i, k;
        for (i = 0; i < N; i++) for (k = 0; k < 3; k++) inp[k * N + i] = px.data[i * 4 + k] / 127.5 - 1;
        var r = new Float32Array((await call(h, 'infer', { data: inp.buffer, dims: [1, 3, FACE, FACE] }, [inp.buffer])).data);
        /* the face keeps the photo's own colour and light */
        var mk = mask().getContext('2d', { willReadFrequently: true }).getImageData(0, 0, FACE, FACE).data, sum = [0, 0, 0], w = 0;
        for (i = 0; i < N; i++) { var a = mk[i * 4 + 3]; if (a < 128) continue; w++; for (k = 0; k < 3; k++) sum[k] += px.data[i * 4 + k] - (r[k * N + i] + 1) * 127.5; }
        for (i = 0; i < N; i++) { for (k = 0; k < 3; k++) px.data[i * 4 + k] = (r[k * N + i] + 1) * 127.5 + (w ? sum[k] / w * 0.85 : 0); px.data[i * 4 + 3] = mk[i * 4 + 3]; }
        x.putImageData(px, 0, 0);
        /* A face that is already big and clear needs little: the model's picture of it is only 512 px. */
        var weight = rep.scale >= 1 && rep.noise < 5 ? Math.max(0.2, Math.min(1, (1100 - f.size) / 700)) : Math.max(0.5, Math.min(1, (1700 - f.size) / 900));
        out.push({ canvas: c, back: core().invert(m), weight: weight });
      }
      say({ stage: 'faces', face: list.length, count: list.length, fraction: 1 });
      return out;
    } catch (e) { throw wrap(e, o.signal); } finally { off(); }
  }

  /* ---------- putting it together ---------- */
  function compose(o) {
    var size = o.size || 1, W = o.photo.width * size, H = o.photo.height * size, k = o.side ? Math.min(1, o.side / Math.max(W, H)) : 1;
    var w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k)), c = canvasOf(w, h), x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high';
    var mix = o.cleaned ? Math.max(0, Math.min(1, (o.clean == null ? 100 : o.clean) / 100)) : 0;
    if (mix < 1) x.drawImage(o.photo, 0, 0, w, h);
    if (mix > 0) { x.globalAlpha = mix; x.drawImage(o.cleaned, 0, 0, w, h); x.globalAlpha = 1; }
    var fa = Math.max(0, Math.min(1, (o.face == null ? 100 : o.face) / 100)), s = w / o.photo.width, t = h / o.photo.height;
    if (fa > 0 && o.faces) {
      x.globalCompositeOperation = 'source-atop';
      o.faces.forEach(function (f) {
        var b = f.back;
        x.globalAlpha = fa * f.weight;
        x.setTransform(b.a * s, b.b * t, b.c * s, b.d * t, b.e * s, b.f * t);
        x.drawImage(f.canvas, 0, 0);
      });
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    }
    return c;
  }
  function light(cv, report, k, now) {
    if (!(k > 0)) return Promise.resolve(cv);
    var x = cv.getContext('2d', { willReadFrequently: true }), im = x.getImageData(0, 0, cv.width, cv.height);
    if (now) { core().light(im, report, k / 100); x.putImageData(im, 0, 0); return Promise.resolve(cv); }
    var h = host('light', LIGHT_WORKER);
    return call(h, 'light', { width: cv.width, height: cv.height, data: im.data.buffer, report: report, k: k / 100 }, [im.data.buffer]).then(function (r) {
      x.putImageData(new ImageData(new Uint8ClampedArray(r.data), cv.width, cv.height), 0, 0);
      return cv;
    });
  }

  LE.enhance = {
    MODELS: { sharp: SHARP, faces: FACES }, CACHE: CACHE,
    status: status, pick: pick, sizes: sizes, gpu: gpu,
    analyse: function (cv) { return core().analyse(pixels(cv)); },
    clean: clean, findFaces: findFaces, faces: faces, compose: compose, light: light, resized: resized,
    unload: function () { kill('ai'); kill('light'); if (LE.maps && LE.maps.unload) { try { LE.maps.unload('face'); } catch (e) { /* not loaded */ } } },
    _reset: function () { gpuP = null; }   /* tests */
  };
})(window);

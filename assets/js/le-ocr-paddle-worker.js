/* JustEdit text reader: PaddleOCR worker (assets/js/le-ocr-paddle.js starts it; one worker holds every session).
 * onnxruntime-web: the WASM build in assets/vendor/ort/ (1.22.0), which runs the PP-OCRv6 and v5 ONNX files as published
 * (checked in Chromium, 23 Nov 2026: every model in the catalogue creates a session and runs); the WebGPU build in
 * assets/vendor/ort-webgpu/ (1.31.1) only when the page asks for it (high-accuracy tier), with WASM as the fallback.
 * One thread unless the page is cross-origin isolated. Classic worker, same envelope as le-detect-worker.js:
 *   in : { id, type: 'init', ortBase, gpuBase, ep: 'wasm'|'webgpu' }
 *        { id, type: 'session', name, bytes }                         -> { inputs, outputs, ep, ms }
 *        { id, type: 'det', name, data (RGBA), w, h }                 -> { prob: Uint8Array (w*h, 0..255), w, h, ms }
 *        { id, type: 'rec', name, items:[{ data (RGBA), w }], W, H, allow? (Uint8Array, 1 per class) }
 *                                                                     -> { T, C, items:[{ idx: Int32Array(T), prob: Float32Array(T) }], ms }
 *        { id, type: 'cls', name, items:[{ data (RGBA 160x80) }] }    -> { probs:[[p0, p180]] }
 *        { id, type: 'drop', name } | { id, type: 'dispose' }
 *   out: { id, ok: true, ... } | { id, ok: false, error }
 * No document text is seen here: only pixels in and class indices out.
 */
(function () {
  'use strict';
  try { importScripts('le-ai-engine.js'); } catch (e) { /* the engine then comes from its full file */ }
  var ort = null, ep = 'wasm', gpuBase = null, ortBase = null, sessions = {};
  var DET_MEAN = [0.485, 0.456, 0.406], DET_STD = [0.229, 0.224, 0.225];
  function now() { return self.performance.now(); }
  function post(id, ok, payload, transfer) { var m = payload || {}; m.id = id; m.ok = ok; self.postMessage(m, transfer || []); }
  function explain(e) { return typeof e === 'number' ? 'ONNX Runtime error code ' + e + ' (usually out of memory)' : String(e && e.message || e); }

  function useWasm() {
    importScripts(ortBase + 'ort.wasm.min.js');
    ort = self.ort;
    ort.env.wasm.wasmPaths = { mjs: ortBase + 'ort-wasm-simd-threaded.module.js', wasm: ortBase + 'ort-wasm-simd-threaded.wasm' };
    ep = 'wasm';
  }
  function settings() {
    ort.env.wasm.simd = true; ort.env.wasm.proxy = false; ort.env.logLevel = 'error';
    ort.env.wasm.numThreads = (self.crossOriginIsolated && typeof SharedArrayBuffer !== 'undefined') ? Math.min(4, self.navigator.hardwareConcurrency || 1) : 1;
  }
  async function init(m) {
    ortBase = m.ortBase; gpuBase = m.gpuBase || null;
    if (m.ep === 'webgpu' && gpuBase && self.navigator.gpu) {
      try {
        var adapter = await self.navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
        if (!adapter) throw new Error('No WebGPU adapter');
        importScripts(gpuBase + 'ort.webgpu.min.js');
        ort = self.ort;
        ort.env.wasm.wasmPaths = { mjs: gpuBase + 'ort-wasm-simd-threaded.asyncify.module.js', wasm: gpuBase + 'ort-wasm-simd-threaded.asyncify.wasm' };
        ep = 'webgpu';
      } catch (e) { ort = null; }
    }
    if (!ort) useWasm();
    settings();
    if (self.LEAiEngine) await self.LEAiEngine.ready(ort.env.wasm.wasmPaths.wasm);
    return { ep: ep, threads: ort.env.wasm.numThreads };
  }

  async function session(m) {
    var t0 = now(), s;
    if (sessions[m.name]) { try { await sessions[m.name].release(); } catch (e) { /* ignore */ } delete sessions[m.name]; }
    var bytes = new Uint8Array(m.bytes);
    try {
      s = await ort.InferenceSession.create(bytes, { executionProviders: ep === 'webgpu' ? ['webgpu', 'wasm'] : ['wasm'], graphOptimizationLevel: 'all', logSeverityLevel: 3 });
    } catch (e) {
      if (ep !== 'webgpu') throw new Error('session create failed: ' + explain(e));
      /* a graphics adapter that cannot build this graph: the processor (the WebGPU build carries the WASM provider too) */
      s = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'], graphOptimizationLevel: 'all', logSeverityLevel: 3 });
    }
    sessions[m.name] = s;
    return { inputs: s.inputNames, outputs: s.outputNames, ep: ep, ms: now() - t0 };
  }
  function get(name) { var s = sessions[name]; if (!s) throw new Error('No session ' + name); return s; }
  async function runOne(s, data, dims) {
    var feeds = {};
    feeds[s.inputNames[0]] = new ort.Tensor('float32', data, dims);
    try { var r = await s.run(feeds); return r[s.outputNames[0]]; } catch (e) { throw new Error('inference failed: ' + explain(e)); }
  }

  /* Detector: BGR, ImageNet mean/std in channel order B, G, R; probability map back as bytes. */
  async function det(m) {
    var t0 = now(), w = m.w, h = m.h, n = w * h, px = m.data, data = new Float32Array(3 * n);
    for (var i = 0, p = 0; i < n; i++, p += 4) {
      data[i] = (px[p + 2] / 255 - DET_MEAN[0]) / DET_STD[0];
      data[n + i] = (px[p + 1] / 255 - DET_MEAN[1]) / DET_STD[1];
      data[2 * n + i] = (px[p] / 255 - DET_MEAN[2]) / DET_STD[2];
    }
    var out = await runOne(get(m.name), data, [1, 3, h, w]), d = out.data, oh = out.dims[2], ow = out.dims[3];
    var prob = new Uint8Array(ow * oh);
    for (var k = 0; k < prob.length; k++) { var v = d[k]; prob[k] = v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255); }
    if (out.dispose) out.dispose();
    return { prob: prob, w: ow, h: oh, ms: now() - t0, transfer: [prob.buffer] };
  }

  /* Recogniser: a batch of strips H high, padded to W with white; BGR, (x/255 - 0.5)/0.5. Greedy best class per step. */
  async function rec(m) {
    var t0 = now(), W = m.W, H = m.H, n = m.items.length, plane = H * W, data = new Float32Array(n * 3 * plane).fill(1);
    m.items.forEach(function (it, k) {
      var base = k * 3 * plane, d = it.data, w = Math.min(it.w, W);
      for (var y = 0; y < H; y++) for (var x = 0; x < w; x++) {
        var p = (y * it.w + x) * 4, o = y * W + x;
        data[base + o] = d[p + 2] / 127.5 - 1; data[base + plane + o] = d[p + 1] / 127.5 - 1; data[base + 2 * plane + o] = d[p] / 127.5 - 1;
      }
    });
    var out = await runOne(get(m.name), data, [n, 3, H, W]), D = out.data, T = out.dims[1], C = out.dims[2], items = [], tr = [];
    /* the published readers end in a softmax; logits (a different export) go through one here */
    var soft = true, s0 = 0;
    for (var c = 0; c < C; c++) { s0 += D[c]; if (D[c] < 0 || D[c] > 1.0001) soft = false; }
    if (Math.abs(s0 - 1) > 0.02) soft = false;
    /* allow (optional, one byte per class): classes outside the chosen languages' letters (0) are never picked; those at 2
       (other languages' letters) only at a probability of 0.9 or more (le-ocr-paddle.js SURE) */
    var allow = m.allow && m.allow.length >= C ? m.allow : null;
    for (var k = 0; k < n; k++) {
      var idx = new Int32Array(T), prob = new Float32Array(T);
      for (var t = 0; t < T; t++) {
        var o = (k * T + t) * C, best = 0, bv = -Infinity, ub = 0, uv = -Infinity;
        for (c = 0; c < C; c++) { var v = D[o + c], a = allow ? allow[c] : 1; if (v > uv) { uv = v; ub = c; } if (v > bv && (a === 1 || (a === 2 && (!soft || v >= 0.9)))) { bv = v; best = c; } }
        idx[t] = best;
        if (soft) prob[t] = bv;
        else { var s = 0; for (c = 0; c < C; c++) s += Math.exp(D[o + c] - bv); prob[t] = 1 / s; }
        /* a letter the mask took away left a blank: a negative probability (how sure the reader was of it) lets the
           decoder lower the line's score instead of dropping the letter silently */
        if (best === 0 && ub !== 0) {
          var up = uv;
          if (!soft) { var z = 0; for (c = 0; c < C; c++) z += Math.exp(D[o + c] - uv); up = 1 / z; }
          if (up >= 0.5) prob[t] = -up;
        }
      }
      items.push({ idx: idx, prob: prob }); tr.push(idx.buffer, prob.buffer);
    }
    if (out.dispose) out.dispose();
    return { T: T, C: C, items: items, ms: now() - t0, transfer: tr };
  }

  /* Upside-down check: 160 x 80, ImageNet normalisation on BGR, labels [0_degree, 180_degree]. */
  async function cls(m) {
    var n = m.items.length, plane = 80 * 160, data = new Float32Array(n * 3 * plane);
    m.items.forEach(function (it, k) {
      var base = k * 3 * plane, px = it.data;
      for (var i = 0, p = 0; i < plane; i++, p += 4) {
        data[base + i] = (px[p + 2] / 255 - DET_MEAN[0]) / DET_STD[0];
        data[base + plane + i] = (px[p + 1] / 255 - DET_MEAN[1]) / DET_STD[1];
        data[base + 2 * plane + i] = (px[p] / 255 - DET_MEAN[2]) / DET_STD[2];
      }
    });
    var out = await runOne(get(m.name), data, [n, 3, 80, 160]), D = out.data, K = out.dims[1], probs = [];
    for (var k = 0; k < n; k++) {
      var row = Array.prototype.slice.call(D, k * K, k * K + K), mx = Math.max.apply(null, row), s = 0, soft = row.every(function (v) { return v >= 0 && v <= 1; });
      if (!soft) { row = row.map(function (v) { var e = Math.exp(v - mx); s += e; return e; }); row = row.map(function (v) { return v / s; }); }
      probs.push(row);
    }
    if (out.dispose) out.dispose();
    return { probs: probs };
  }

  async function drop(m) { var s = sessions[m.name]; delete sessions[m.name]; if (s && s.release) { try { await s.release(); } catch (e) { /* ignore */ } } return {}; }

  self.onmessage = async function (e) {
    var m = e.data, id = m.id;
    try {
      var r;
      if (m.type === 'init') r = await init(m);
      else if (m.type === 'session') r = await session(m);
      else if (m.type === 'det') r = await det(m);
      else if (m.type === 'rec') r = await rec(m);
      else if (m.type === 'cls') r = await cls(m);
      else if (m.type === 'drop') r = await drop(m);
      else if (m.type === 'dispose') { for (var k in sessions) await drop({ name: k }); r = {}; }
      else return post(id, false, { error: 'Unknown message ' + m.type });
      var tr = r.transfer; delete r.transfer;
      post(id, true, r, tr);
    } catch (err) { post(id, false, { error: explain(err) }); }
  };
})();

/* JustEdit detect: object detector worker (assets/js/le-detect.js starts it).
 * Owns onnxruntime-web (the WASM build in assets/vendor/ort/) and YOLOS-tiny (COCO, 91 ids / 80 classes, Apache-2.0).
 * Classic worker, same envelope as le-maps-worker.js:
 *   in : { id, type: 'init' | 'detect' | 'dispose', ... }
 *   out: { id, ok: true, ... } | { id, ok: false, error }
 */
(function () {
  'use strict';
  try { importScripts('le-ai-engine.js'); } catch (e) { /* the engine then comes from its full file */ }
  var ort = null, session = null, spec = {};
  var MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];
  function now() { return self.performance.now(); }
  function post(id, ok, payload) { var m = payload || {}; m.id = id; m.ok = ok; self.postMessage(m); }
  function explain(e) { return typeof e === 'number' ? 'ONNX Runtime error code ' + e + ' (usually out of memory)' : String(e && e.message || e); }

  async function init(m) {
    var t0 = now();
    importScripts(m.ortBase + 'ort.wasm.min.js');
    ort = self.ort;
    ort.env.wasm.wasmPaths = { mjs: m.ortBase + 'ort-wasm-simd-threaded.module.js', wasm: m.ortBase + 'ort-wasm-simd-threaded.wasm' };
    ort.env.wasm.simd = true; ort.env.wasm.proxy = false; ort.env.logLevel = 'error';
    ort.env.wasm.numThreads = (self.crossOriginIsolated && typeof SharedArrayBuffer !== 'undefined') ? Math.max(1, m.threads || 1) : 1;
    spec = m.spec || {};
    if (self.LEAiEngine) await self.LEAiEngine.ready(ort.env.wasm.wasmPaths.wasm);
    session = await ort.InferenceSession.create(new Uint8Array(m.bytes), { executionProviders: ['wasm'], graphOptimizationLevel: 'all', logSeverityLevel: 3 });
    return { ep: 'wasm', startMs: now() - t0, inputs: session.inputNames, outputs: session.outputNames };
  }

  /* Shortest side to spec.side (512, the size YOLOS-tiny was trained at), longest capped, both multiples of 16 (patch size). */
  function inputSize(W, H) {
    var s = spec.side || 512, cap = spec.maxSide || 864, k = s / Math.min(W, H);
    if (Math.max(W, H) * k > cap) k = cap / Math.max(W, H);
    return { w: Math.max(32, Math.round(W * k / 16) * 16), h: Math.max(32, Math.round(H * k / 16) * 16) };
  }

  async function detect(m) {
    var t0 = now(), bmp = m.bitmap, sz = inputSize(bmp.width, bmp.height), w = sz.w, h = sz.h;
    var cv = new OffscreenCanvas(w, h), x = cv.getContext('2d');
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(bmp, 0, 0, w, h);
    if (bmp.close) bmp.close();
    var px = x.getImageData(0, 0, w, h).data, n = w * h, data = new Float32Array(3 * n);
    for (var i = 0; i < n; i++) for (var c = 0; c < 3; c++) data[c * n + i] = (px[i * 4 + c] / 255 - MEAN[c]) / STD[c];
    var feeds = {}; feeds[session.inputNames[0]] = new ort.Tensor('float32', data, [1, 3, h, w]);
    var t1 = now(), res;
    try { res = await session.run(feeds); } catch (e) { throw new Error('inference failed: ' + explain(e)); }
    var t2 = now();
    var logits = res.logits || res[session.outputNames[0]], boxes = res.pred_boxes || res[session.outputNames[1]];
    var Q = logits.dims[1], K = logits.dims[2], L = logits.data, B = boxes.data, minScore = m.minScore == null ? 0.25 : m.minScore, out = [];
    for (var q = 0; q < Q; q++) {
      var o = q * K, mx = -Infinity, k;
      for (k = 0; k < K; k++) if (L[o + k] > mx) mx = L[o + k];
      var sum = 0, best = -1, bp = 0;
      for (k = 0; k < K; k++) { var e = Math.exp(L[o + k] - mx); sum += e; if (k < K - 1 && e > bp) { bp = e; best = k; } }
      var p = bp / sum;
      if (p < minScore) continue;
      var cx = B[q * 4], cy = B[q * 4 + 1], bw = B[q * 4 + 2], bh = B[q * 4 + 3];
      var x0 = Math.max(0, cx - bw / 2), y0 = Math.max(0, cy - bh / 2), x1 = Math.min(1, cx + bw / 2), y1 = Math.min(1, cy + bh / 2);
      if (x1 - x0 <= 0 || y1 - y0 <= 0) continue;
      out.push({ cls: best, score: p, box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } });
    }
    return { detections: out, input: { width: w, height: h }, timings: { prepMs: t1 - t0, inferMs: t2 - t1, postMs: now() - t2 } };
  }

  self.onmessage = async function (e) {
    var m = e.data, id = m.id;
    try {
      if (m.type === 'init') post(id, true, await init(m));
      else if (m.type === 'detect') post(id, true, await detect(m));
      else if (m.type === 'dispose') { if (session && session.release) { try { await session.release(); } catch (e2) { /* ignore */ } } session = null; post(id, true, {}); }
      else post(id, false, { error: 'Unknown message ' + m.type });
    } catch (err) { post(id, false, { error: explain(err) }); }
  };
})();

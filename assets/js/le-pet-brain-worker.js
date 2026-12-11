/* JustEdit pet brain: sentence-embedding worker (assets/js/le-pet-brain.js starts it).
 * Owns onnxruntime-web (the WASM build in assets/vendor/ort/), the BERT WordPiece tokenizer (uncased, vocab.txt) and
 * all-MiniLM-L6-v2 (sentence-transformers, Apache-2.0; ONNX 8-bit by Xenova). Turns short texts into 384-number unit
 * vectors (mean pooling over tokens, then L2 normalised), the same recipe sentence-transformers uses.
 *   in : { id, type: 'init', bytes, vocabUrl, ortBase } | { id, type: 'embed', texts: [..] }
 *   out: { id, ok: true, ... } | { id, ok: false, error }
 */
(function () {
  'use strict';
  try { importScripts('le-ai-engine.js'); } catch (e) { /* the engine then comes from its full file */ }
  var ort = null, session = null, vocab = null, MAXLEN = 64, CLS = 101, SEP = 102, UNK = 100;
  function post(id, ok, payload) { var m = payload || {}; m.id = id; m.ok = ok; self.postMessage(m, m.buf ? [m.buf] : []); }

  async function init(m) {
    var t0 = performance.now();
    var txt = await (await fetch(m.vocabUrl)).text();
    vocab = new Map();
    txt.split('\n').forEach(function (w, i) { w = w.replace(/\r$/, ''); if (w) vocab.set(w, i); });
    CLS = vocab.get('[CLS]'); SEP = vocab.get('[SEP]'); UNK = vocab.get('[UNK]');
    importScripts(m.ortBase + 'ort.wasm.min.js');
    ort = self.ort;
    ort.env.wasm.wasmPaths = { mjs: m.ortBase + 'ort-wasm-simd-threaded.module.js', wasm: m.ortBase + 'ort-wasm-simd-threaded.wasm' };
    ort.env.wasm.simd = true; ort.env.wasm.proxy = false; ort.env.logLevel = 'error'; ort.env.wasm.numThreads = 1;
    if (self.LEAiEngine) await self.LEAiEngine.ready(ort.env.wasm.wasmPaths.wasm);
    session = await ort.InferenceSession.create(new Uint8Array(m.bytes), { executionProviders: ['wasm'], graphOptimizationLevel: 'all', logSeverityLevel: 3 });
    return { startMs: performance.now() - t0, inputs: session.inputNames, outputs: session.outputNames, vocab: vocab.size };
  }

  /* ---------- BERT uncased tokenizer: clean, lower-case, strip accents, split punctuation, WordPiece ---------- */
  var PUNCT = /[!-\/:-@\[-`{-~¡-¿‐-‧‰-⁞]/;
  function basic(text) {
    text = String(text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[\u0000-\u001f\u007f]/g, ' ');
    var out = [];
    text.split(/\s+/).forEach(function (w) {
      var cur = '';
      for (var i = 0; i < w.length; i++) {
        var ch = w[i];
        if (PUNCT.test(ch)) { if (cur) out.push(cur); out.push(ch); cur = ''; } else cur += ch;
      }
      if (cur) out.push(cur);
    });
    return out;
  }
  function wordpiece(word, ids) {
    if (word.length > 100) { ids.push(UNK); return; }
    var start = 0, pieces = [];
    while (start < word.length) {
      var end = word.length, hit = -1;
      while (start < end) {
        var sub = (start > 0 ? '##' : '') + word.slice(start, end);
        if (vocab.has(sub)) { hit = vocab.get(sub); break; }
        end--;
      }
      if (hit < 0) { ids.push(UNK); return; }
      pieces.push(hit); start = end;
    }
    for (var i = 0; i < pieces.length; i++) ids.push(pieces[i]);
  }
  function encode(text) {
    var ids = [CLS];
    var words = basic(text);
    for (var i = 0; i < words.length && ids.length < MAXLEN - 1; i++) wordpiece(words[i], ids);
    if (ids.length > MAXLEN - 1) ids.length = MAXLEN - 1;
    ids.push(SEP);
    return ids;
  }

  /* ---------- embed: batches of up to 16, padded to the longest text in the batch ---------- */
  async function embedBatch(texts) {
    var enc = texts.map(encode), B = enc.length, T = 0;
    enc.forEach(function (e) { if (e.length > T) T = e.length; });
    var ids = new BigInt64Array(B * T), mask = new BigInt64Array(B * T), types = new BigInt64Array(B * T);
    enc.forEach(function (e, b) { for (var t = 0; t < e.length; t++) { ids[b * T + t] = BigInt(e[t]); mask[b * T + t] = 1n; } });
    var feeds = {}, names = session.inputNames;
    if (names.indexOf('input_ids') >= 0) feeds.input_ids = new ort.Tensor('int64', ids, [B, T]);
    if (names.indexOf('attention_mask') >= 0) feeds.attention_mask = new ort.Tensor('int64', mask, [B, T]);
    if (names.indexOf('token_type_ids') >= 0) feeds.token_type_ids = new ort.Tensor('int64', types, [B, T]);
    var res = await session.run(feeds);
    var out = res.last_hidden_state || res[session.outputNames[0]], H = out.dims[2], d = out.data;
    var vecs = new Float32Array(B * H);
    for (var b = 0; b < B; b++) {
      var n = enc[b].length, o = b * H;
      for (var t = 0; t < n; t++) { var base = (b * T + t) * H; for (var k = 0; k < H; k++) vecs[o + k] += d[base + k]; }
      var s = 0;
      for (var k2 = 0; k2 < H; k2++) { vecs[o + k2] /= n; s += vecs[o + k2] * vecs[o + k2]; }
      s = Math.sqrt(s) || 1;
      for (var k3 = 0; k3 < H; k3++) vecs[o + k3] /= s;
    }
    Object.keys(res).forEach(function (k) { if (res[k] && res[k].dispose) res[k].dispose(); });
    return { vecs: vecs, dim: H };
  }
  async function embed(m) {
    var t0 = performance.now(), all = [], dim = 384;
    for (var i = 0; i < m.texts.length; i += 16) {
      var r = await embedBatch(m.texts.slice(i, i + 16));
      dim = r.dim; all.push(r.vecs);
    }
    var flat = new Float32Array(m.texts.length * dim), at = 0;
    all.forEach(function (v) { flat.set(v, at); at += v.length; });
    return { buf: flat.buffer, dim: dim, n: m.texts.length, ms: performance.now() - t0 };
  }

  self.onmessage = function (e) {
    var m = e.data || {};
    var job = m.type === 'init' ? init(m) : m.type === 'embed' ? embed(m) : Promise.reject(new Error('Unknown request ' + m.type));
    job.then(function (r) { post(m.id, true, r); }, function (err) { post(m.id, false, { error: String(err && err.message || err) }); });
  };
})();

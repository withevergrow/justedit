/* JustEdit pet brain (LE.petBrain): smarter answers for the pet companion's Ask box. Opt-in: this file loads only
 * when the person turns "Smarter answers" on, and the model downloads only on that click.
 *   LE.petBrain.state()            -> 'off' | 'downloading' | 'starting' | 'ready' | 'error'
 *   LE.petBrain.start({ onProgress }) -> Promise (downloads once, SHA-256 checked, cached in le-models-v1)
 *   LE.petBrain.search(q, k)       -> Promise<[{ id: 'h:<help id>' | 'i:<intent key>', score }]>  (cosine, best first)
 *   LE.petBrain.embed(texts)       -> Promise<Float32Array[]>   (scripts/build-pet-brain.js builds the index with it)
 * Model: all-MiniLM-L6-v2 (sentence-transformers, Apache-2.0), 8-bit ONNX by Xenova, from Hugging Face at a pinned
 * revision, then this site's copy if one was fetched (scripts/fetch-models.js embed). Runs in le-pet-brain-worker.js.
 * Index: assets/data/pet-brain.json, the help entries and the pet's intents as 8-bit unit vectors, made at build time. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.petBrain) return;
  var scriptUrl = (document.currentScript && document.currentScript.src) || new URL('assets/js/le-pet-brain.js', location.href).href;
  var ROOT = new URL('../../', scriptUrl).href;
  function abs(p) { return new URL(p, ROOT).href; }
  var MODEL = {
    id: 'pet-minilm-l6', label: 'Pet answers model', bytes: 22972370,
    sha256: 'afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1',
    path: 'assets/models/embed/minilm-l6-q8.onnx',
    sources: [
      { host: 'huggingface', url: 'https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/751bff37182d3f1213fa05d7196b954e230abad9/onnx/model_quantized.onnx' },
      { host: 'site', url: 'assets/models/embed/minilm-l6-q8.onnx' },
      { host: 'site', url: 'https://agents.justedit.io/models/afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1/minilm-l6-q8.onnx' }   /* backup copy (docs/DEPLOY.md 4h) */
    ],
    vocab: 'assets/models/embed/vocab.txt',
    about: { model: 'all-MiniLM-L6-v2 (sentence embeddings, 384 numbers), 8-bit weights', licence: 'Apache-2.0 (code and weights)', source: 'huggingface.co/sentence-transformers/all-MiniLM-L6-v2, ONNX: huggingface.co/Xenova/all-MiniLM-L6-v2' }
  };
  function coded(msg, code) { var e = new Error(msg); e.code = code; return e; }

  /* ---------- model bytes: the shared, checksum-verified downloader (le-model-fetch.js), with progress ---------- */
  function fetcher() {
    if (LE.modelFetch) return Promise.resolve(LE.modelFetch);
    var src = abs('assets/js/le-model-fetch.js');
    return (LE.lazy ? LE.lazy(src) : new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }))
      .then(function () { if (!LE.modelFetch) throw coded('The downloader did not load.', 'download'); return LE.modelFetch; });
  }
  var ENTRY = { id: MODEL.id, key: MODEL.path, bytes: MODEL.bytes, sha256: MODEL.sha256, sources: MODEL.sources, label: MODEL.label };
  async function modelBytes(o) {
    var F = await fetcher();
    var have = await F.isCached(ENTRY, ROOT);
    if (!have && navigator.onLine === false) throw coded('You are offline. Smarter answers need a one-time download.', 'offline');
    if (!have && LE.downloads && typeof LE.downloads.request === 'function') {
      var q = null; try { q = await LE.downloads.request({ id: MODEL.id, name: MODEL.label, bytes: MODEL.bytes, kind: 'model', reason: 'Smarter answers from the pet companion', confirmed: true, quiet: true }); } catch (e) { q = null; }
      if (q && !q.ok) throw coded('The download was not started (' + (q.why || 'declined') + ').', q.why === 'space' ? 'quota' : 'declined');
    }
    var cb = o && o.onProgress;
    try {
      var got = await F.get(ENTRY, { root: ROOT, signal: o && o.signal, onProgress: cb ? function (p) { cb(Math.min(0.99, p.fraction || 0)); } : null });
      return { buf: got.buf, cached: got.cached };
    } catch (e) {
      if (e && (e.code === 'offline' || e.code === 'integrity' || e.code === 'cancelled')) throw e;
      throw coded('The model could not be downloaded (' + ((e && e.message) || 'network') + ').', 'download');
    }
  }
  function cachedAlready() {
    return fetcher().then(function (F) { return F.isCached(ENTRY, ROOT); }, function () { return false; });
  }

  /* ---------- worker ---------- */
  var worker = null, ready = null, seq = 0, pending = {}, status = 'off';
  function call(type, payload, transfer) {
    return new Promise(function (resolve, reject) {
      var id = ++seq; pending[id] = { resolve: resolve, reject: reject };
      worker.postMessage(Object.assign({}, payload, { id: id, type: type }), transfer || []);
    });
  }
  /* Headless (CLI / MCP engine): let the worker and its model go after a quiet spell, so long agent runs do not keep
     every model in memory. window.LE_MODEL_IDLE_MS overrides the 5 minutes. The next call starts it again. */
  var idleT = null;
  function idleArm() {
    if (global.LE_AGENT_HEADLESS !== true) return;
    if (idleT) clearTimeout(idleT);
    idleT = setTimeout(function () { idleT = null; if (worker && !Object.keys(pending).length) { status = 'off'; kill(); } }, +global.LE_MODEL_IDLE_MS || 300000);
  }
  function kill(err) {
    if (idleT) { clearTimeout(idleT); idleT = null; }
    if (worker) worker.terminate(); worker = null; ready = null;
    Object.keys(pending).forEach(function (k) { pending[k].reject(err || coded('Stopped', 'cancelled')); delete pending[k]; });
  }
  function start(o) {
    if (ready) return ready;
    status = 'downloading';
    ready = (async function () {
      var got = await modelBytes(o);
      status = 'starting';
      worker = new Worker(abs('assets/js/le-pet-brain-worker.js'));
      worker.onmessage = function (e) { var d = e.data, p = pending[d.id]; if (!p) return; delete pending[d.id]; if (d.ok) p.resolve(d); else p.reject(new Error(d.error || 'Worker error')); };
      worker.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); status = 'error'; kill(coded((e && e.message) || 'The engine stopped', 'engine')); };
      var info = await call('init', { bytes: got.buf, vocabUrl: abs(MODEL.vocab), ortBase: abs('assets/vendor/ort/') }, [got.buf]);
      status = 'ready';
      if (o && o.onProgress) o.onProgress(1);
      return info;
    })();
    ready.catch(function () { status = 'error'; kill(); });
    return ready;
  }
  function embed(texts) {
    return start().then(function () { return call('embed', { texts: texts }); }).then(function (r) {
      idleArm();
      var all = new Float32Array(r.buf), out = [];
      for (var i = 0; i < r.n; i++) out.push(all.subarray(i * r.dim, (i + 1) * r.dim));
      return out;
    });
  }

  /* ---------- index: 8-bit vectors, base64 (scripts/build-pet-brain.js) ---------- */
  var index = null;
  function loadIndex() {
    if (index) return index;
    index = fetch(abs('assets/data/pet-brain.json')).then(function (r) { if (!r.ok) throw new Error('index ' + r.status); return r.json(); }).then(function (j) {
      var bin = atob(j.vec), q = new Int8Array(bin.length);
      for (var i = 0; i < bin.length; i++) q[i] = (bin.charCodeAt(i) << 24) >> 24;
      return { ids: j.ids, dim: j.dim, q: q, scale: j.scale || 127 };
    });
    index.catch(function () { index = null; });
    return index;
  }
  function search(text, k) {
    return Promise.all([loadIndex(), embed([text])]).then(function (r) {
      var ix = r[0], v = r[1][0], D = ix.dim, n = ix.ids.length, best = {};
      for (var i = 0; i < n; i++) {
        var s = 0, o = i * D;
        for (var d = 0; d < D; d++) s += v[d] * ix.q[o + d];
        s /= ix.scale;
        var id = ix.ids[i];
        if (!(id in best) || s > best[id]) best[id] = s;   /* an intent has several phrasings: its best one counts */
      }
      return Object.keys(best).map(function (id) { return { id: id, score: best[id] }; }).sort(function (a, b) { return b.score - a.score; }).slice(0, k || 5);
    });
  }

  LE.petBrain = {
    model: MODEL,
    state: function () { return status; },
    cached: cachedAlready,
    start: start,
    embed: embed,
    search: search,
    stop: function () { status = 'off'; kill(); }
  };
})(window);

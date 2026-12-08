/* JustEdit detect: "what is in this photo" (LE.detect). Lazy: nothing here runs or downloads until analyze() is called.
 *   LE.detect.analyze(src, o) -> { people:[{box,score,faces}], faces:[{box,score}], objects:[{label,box,score}],
 *                                  animals:[…], kind, suggestModel, suggestModels, reasons, image, timings }
 *   Boxes are photo units 0..1 { x, y, w, h }. src: HTMLImageElement | canvas | ImageBitmap | Blob | URL string.
 * Objects: YOLOS-tiny (hustvl, Apache-2.0; ONNX export by Xenova, int8) in its own worker (le-detect-worker.js).
 * Faces: the face map's BlazeFace detector (LE.maps.face, Apache-2.0), loaded on demand; o.faces:false skips it.
 * Model bytes: Hugging Face (pinned revision) first, this site's copy second, SHA-256 checked before caching. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.detect) return;
  var scriptUrl = (document.currentScript && document.currentScript.src) || new URL('assets/js/le-detect.js', location.href).href;
  var cfg = { root: new URL('../../', scriptUrl).href, worker: new URL('le-detect-worker.js', scriptUrl).href };
  var VERSION = 1;
  var MODEL = {
    id: 'detect-yolos-tiny', label: 'Object finder', bytes: 9661148,
    sha256: '82b5c1de8aaaffd763c67d67b09b742a1c53628acfee3077af3fa59233e86b6b',
    path: 'assets/models/pro/detect/yolos_tiny_q8.onnx',
    sources: [
      { host: 'huggingface', url: 'https://huggingface.co/Xenova/yolos-tiny/resolve/e2f9c7673f0fa61849efe2b56a0d7774779ebb9d/onnx/model_quantized.onnx' },
      { host: 'site', url: 'assets/models/pro/detect/yolos_tiny_q8.onnx' },
      { host: 'site', url: 'https://agents.justedit.io/models/82b5c1de8aaaffd763c67d67b09b742a1c53628acfee3077af3fa59233e86b6b/yolos_tiny_q8.onnx' }   /* backup copy (docs/DEPLOY.md 4h) */
    ],
    spec: { side: 512, maxSide: 864 },
    about: { model: 'YOLOS-tiny (COCO 2017, 80 classes), 8-bit weights', licence: 'Apache-2.0 (code and weights)', source: 'huggingface.co/hustvl/yolos-tiny, ONNX: huggingface.co/Xenova/yolos-tiny' }
  };
  /* COCO ids as the model emits them (91 slots, 'N/A' unused). */
  var LABELS = ['N/A', 'person', 'bicycle', 'car', 'motorcycle', 'airplane', 'bus', 'train', 'truck', 'boat', 'traffic light', 'fire hydrant', 'N/A', 'stop sign', 'parking meter', 'bench', 'bird', 'cat', 'dog', 'horse', 'sheep', 'cow', 'elephant', 'bear', 'zebra', 'giraffe', 'N/A', 'backpack', 'umbrella', 'N/A', 'N/A', 'handbag', 'tie', 'suitcase', 'frisbee', 'skis', 'snowboard', 'sports ball', 'kite', 'baseball bat', 'baseball glove', 'skateboard', 'surfboard', 'tennis racket', 'bottle', 'N/A', 'wine glass', 'cup', 'fork', 'knife', 'spoon', 'bowl', 'banana', 'apple', 'sandwich', 'orange', 'broccoli', 'carrot', 'hot dog', 'pizza', 'donut', 'cake', 'chair', 'couch', 'potted plant', 'bed', 'N/A', 'dining table', 'N/A', 'N/A', 'toilet', 'N/A', 'tv', 'laptop', 'mouse', 'remote', 'keyboard', 'cell phone', 'microwave', 'oven', 'toaster', 'sink', 'refrigerator', 'N/A', 'book', 'clock', 'vase', 'scissors', 'teddy bear', 'hair drier', 'toothbrush'];
  var ANIMALS = { bird: 1, cat: 1, dog: 1, horse: 1, sheep: 1, cow: 1, elephant: 1, bear: 1, zebra: 1, giraffe: 1, 'teddy bear': 0 };
  /* Furniture and room items: present in scenes, rarely "the product". */
  var SCENERY = { bench: 1, chair: 1, couch: 1, bed: 1, 'dining table': 1, toilet: 1, sink: 1, refrigerator: 1, oven: 1, 'potted plant': 1, tv: 1, car: 1, bus: 1, train: 1, truck: 1, boat: 1, airplane: 1, 'traffic light': 1 };

  function abs(p) { return new URL(p, cfg.root).href; }
  function coded(msg, code) { var e = new Error(msg); e.code = code; return e; }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function rbox(b) { return { x: r3(b.x), y: r3(b.y), w: r3(b.w), h: r3(b.h) }; }
  function area(b) { return b.w * b.h; }
  function iou(a, b) {
    var x0 = Math.max(a.x, b.x), y0 = Math.max(a.y, b.y), x1 = Math.min(a.x + a.w, b.x + b.w), y1 = Math.min(a.y + a.h, b.y + b.h);
    var i = Math.max(0, x1 - x0) * Math.max(0, y1 - y0); return i / (area(a) + area(b) - i || 1);
  }
  function inside(pt, b) { return pt[0] >= b.x && pt[0] <= b.x + b.w && pt[1] >= b.y && pt[1] <= b.y + b.h; }

  /* ---------- model bytes: the shared, checksum-verified downloader (le-model-fetch.js) ---------- */
  function fetcher() {
    if (LE.modelFetch) return Promise.resolve(LE.modelFetch);
    var src = abs('assets/js/le-model-fetch.js');
    return (LE.lazy ? LE.lazy(src) : new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }))
      .then(function () { if (!LE.modelFetch) throw coded('The downloader did not load.', 'download'); return LE.modelFetch; });
  }
  var ENTRY = { id: MODEL.id, key: MODEL.path, bytes: MODEL.bytes, sha256: MODEL.sha256, sources: MODEL.sources, label: MODEL.label };
  async function modelBytes(o) {
    var F = await fetcher();
    var have = await F.isCached(ENTRY, cfg.root);
    if (!have && navigator.onLine === false) throw coded('You are offline, and the object finder has not been downloaded yet.', 'offline');
    if (!(global.crypto && crypto.subtle)) throw coded('The object finder needs a secure page (https or localhost) to check its download.', 'insecure');
    if (!have && LE.downloads && typeof LE.downloads.request === 'function') {
      var r = null; try { r = await LE.downloads.request({ id: MODEL.id, name: MODEL.label, bytes: MODEL.bytes, kind: 'model', reason: 'Find people, faces and objects in a photo', confirmed: !!(o && o.confirmed), quiet: !!(o && o.quiet) }); } catch (e) { r = null; }
      if (r && !r.ok) {
        if (r.why === 'ask') { var nd = coded('The object finder (' + (MODEL.bytes / 1048576).toFixed(1) + ' MB) needs the person to approve to download.', 'needs-download'); nd.downloadMB = +(MODEL.bytes / 1048576).toFixed(1); throw nd; }
        throw coded('The download was not started (' + (r.why || 'declined') + ').', r.why === 'space' ? 'quota' : 'declined');
      }
    }
    try {
      var got = await F.get(ENTRY, { signal: o && o.signal, root: cfg.root });
      return { buf: got.buf, cached: got.cached, host: got.source };
    } catch (e) {
      if (e && (e.name === 'AbortError' || e.code === 'cancelled')) throw e;
      if (e && (e.code === 'offline' || e.code === 'integrity')) throw e;
      throw coded('The object finder could not be downloaded (' + ((e && e.message) || 'network') + ').', 'download');
    }
  }

  /* ---------- worker ---------- */
  var worker = null, ready = null, seq = 0, pending = {};
  function call(type, payload, transfer) {
    return new Promise(function (resolve, reject) {
      var id = ++seq; pending[id] = { resolve: resolve, reject: reject };
      var msg = Object.assign({}, payload, { id: id, type: type }); worker.postMessage(msg, transfer || []);
    });
  }
  var idleT = null, IDLE_MS = 60000;
  function idle() { if (idleT) clearTimeout(idleT); idleT = setTimeout(function () { idleT = null; if (!Object.keys(pending).length) kill(); }, IDLE_MS); }
  function kill(err) {
    if (idleT) { clearTimeout(idleT); idleT = null; }
    if (worker) worker.terminate(); worker = null; ready = null;
    Object.keys(pending).forEach(function (k) { pending[k].reject(err || coded('Cancelled', 'cancelled')); delete pending[k]; });
  }
  function ensure(o) {
    if (ready) return ready;
    ready = (async function () {
      var got = await modelBytes(o), t0 = performance.now();
      worker = new Worker(cfg.worker);
      worker.onmessage = function (e) { var d = e.data, p = pending[d.id]; if (!p) return; delete pending[d.id]; if (d.ok) p.resolve(d); else p.reject(new Error(d.error || 'Worker error')); };
      worker.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); kill(coded((e && e.message) || 'The engine stopped', 'engine')); };
      var info = await call('init', { bytes: got.buf, spec: MODEL.spec, ortBase: abs('assets/vendor/ort/'), threads: 1 }, [got.buf]);
      return { info: info, cached: got.cached, host: got.host, startMs: performance.now() - t0 };
    })();
    ready.catch(function () { kill(); });
    return ready;
  }

  /* ---------- source -> ImageBitmap (long side <= maxSide) ---------- */
  async function toBitmap(src, maxSide) {
    if (typeof src === 'string') src = await (await fetch(src)).blob();
    if (src instanceof Blob) src = await createImageBitmap(src);
    if (src && src.decode && !src.complete) await src.decode();
    var W = src.naturalWidth || src.videoWidth || src.width, H = src.naturalHeight || src.videoHeight || src.height;
    if (!W || !H) throw coded('The photo has no size (not loaded yet?).', 'invalid');
    var k = Math.min(1, maxSide / Math.max(W, H));
    var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k));
    var x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height);
    return { bmp: await createImageBitmap(c), canvas: c, W: W, H: H };
  }

  /* Per-class non-maximum suppression (YOLOS rarely needs it; duplicates still happen on crowded shots). */
  function nms(list, th) {
    list.sort(function (a, b) { return b.score - a.score; });
    var keep = [];
    list.forEach(function (d) { if (!keep.some(function (k) { return k.label === d.label && iou(k.box, d.box) > th; })) keep.push(d); });
    return keep;
  }

  /* A body box grown from a face: about 3 face widths wide, 7 face heights tall, starting just above the head. */
  function bodyFromFace(f) {
    var b = f.box, w = Math.min(1, b.w * 3.2), x = Math.max(0, b.x + b.w / 2 - w / 2), y = Math.max(0, b.y - b.h * 0.5);
    return { x: x, y: y, w: Math.min(w, 1 - x), h: Math.min(1 - y, b.h * 7.5) };
  }

  /* One person found twice (two overlapping boxes on one body, a face-grown box over a detected one): keep one.
     Overlap over the smaller box above 0.7, or IoU above 0.5, merges them; the higher score's box wins, faces are joined. */
  function inter(a, b) { return Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)); }
  function mergePeople(list) {
    list = list.slice().sort(function (a, b) { return (b.from === 'detector') - (a.from === 'detector') || b.score - a.score; });
    var out = [];
    list.forEach(function (p) {
      var twin = out.filter(function (q) {
        var i = inter(p.box, q.box), small = Math.min(area(p.box), area(q.box)) || 1;
        /* Two faces each inside its own box means two people standing close, not one. */
        var twoFaces = p.faces.length && q.faces.length && p.faces.some(function (f) { return q.faces.indexOf(f) < 0; });
        return !twoFaces && (iou(p.box, q.box) > 0.5 || i / small > 0.7);
      })[0];
      if (twin) twin.faces = twin.faces.concat(p.faces.filter(function (f) { return twin.faces.indexOf(f) < 0; }));
      else out.push({ box: p.box, score: p.score, faces: p.faces.slice(), from: p.from });
    });
    return out;
  }

  function classify(people, faces, objects, animals) {
    var reasons = [], big = function (l) { return l.filter(function (d) { return area(d.box) > 0.04; }); };
    var P = people.length, mainObj = big(objects).filter(function (d) { return !SCENERY[d.label]; }), kind;
    var maxPerson = people.reduce(function (m, p) { return Math.max(m, area(p.box)); }, 0);
    if (P >= 2) { kind = 'group'; reasons.push(P + ' people'); }
    else if (P === 1) { kind = 'portrait'; reasons.push('one person, ' + Math.round(maxPerson * 100) + '% of the frame'); }
    else if (animals.length) { kind = 'animal'; reasons.push(animals.length + ' animal' + (animals.length > 1 ? 's' : '') + ' (' + animals[0].label + ')'); }
    else if (mainObj.length && mainObj.length <= 4) { kind = 'product'; reasons.push(mainObj.map(function (d) { return d.label; }).join(', ')); }
    else { kind = 'scene'; reasons.push(objects.length ? objects.length + ' objects, none dominant' : 'nothing recognised'); }
    if (P >= 1 && (animals.length || mainObj.some(function (d) { return area(d.box) > Math.max(0.06, maxPerson * 0.35); }))) { kind = 'mixed'; reasons.push('people with ' + (animals.length ? 'animals' : 'large objects')); }
    if (P >= 1 && (maxPerson < 0.08 || (maxPerson < 0.03 && objects.length > 3))) { kind = 'scene'; reasons.push('people are small in the frame'); }
    var gpu = !!navigator.gpu;
    var list = {
      portrait: gpu ? ['ben2', 'birefnet', 'u2net_human_seg-int8'] : ['u2net_human_seg-int8', 'u2net-int8'],
      group: gpu ? ['ben2', 'birefnet', 'u2net_human_seg-int8'] : ['u2net_human_seg-int8', 'u2net-int8'],
      mixed: gpu ? ['ben2', 'birefnet', 'u2net-int8'] : ['u2net-int8', 'u2net_human_seg-int8'],
      animal: gpu ? ['ben2', 'birefnet-lite', 'birefnet', 'u2net-int8'] : ['u2net-int8', 'u2netp'],
      product: gpu ? ['ben2', 'birefnet-lite', 'birefnet', 'u2netp'] : ['u2netp', 'u2net-int8'],
      scene: gpu ? ['ben2', 'birefnet', 'u2net-int8'] : ['u2net-int8', 'u2netp']
    }[kind];
    return { kind: kind, reasons: reasons, suggestModels: list };
  }

  async function analyze(src, o) {
    o = o || {};
    var t0 = performance.now(), im = await toBitmap(src, o.maxSide || 1280), minScore = o.minScore == null ? 0.5 : o.minScore;
    var faceJob = o.faces === false ? Promise.resolve(null) : (async function () {
      try {
        if (!LE.maps) await LE.lazy(abs('assets/js/le-maps.js'));
        var list = await LE.maps.face(im.canvas, { parts: false, blendshapes: false, maxFaces: o.maxFaces || 16, quiet: true, confirmed: o.confirmed });
        return list.map(function (f) { return { box: f.box, score: f.score }; });
      } catch (e) { return { error: e.message || String(e) }; }
    })();
    var st;
    try { st = await ensure(o); } catch (e) { if (im.bmp && im.bmp.close) im.bmp.close(); throw e; }
    var bmp = im.bmp, r;
    try { r = await call('detect', { bitmap: bmp, minScore: Math.min(0.25, minScore) }, [bmp]); } finally { idle(); }
    var faces = await faceJob, faceErr = faces && faces.error ? faces.error : null;
    if (!Array.isArray(faces)) faces = [];
    var all = nms(r.detections.map(function (d) { return { label: LABELS[d.cls] || 'N/A', box: d.box, score: d.score }; }).filter(function (d) { return d.label !== 'N/A' && d.score >= minScore; }), 0.6);
    var people = all.filter(function (d) { return d.label === 'person'; }).map(function (d) { return { box: d.box, score: d.score, faces: [], from: 'detector' }; });
    var animals = all.filter(function (d) { return ANIMALS[d.label]; });
    var objects = all.filter(function (d) { return d.label !== 'person'; });
    faces.forEach(function (f, i) {
      f.id = i;
      var c = [f.box.x + f.box.w / 2, f.box.y + f.box.h / 2], best = null;
      people.forEach(function (p) { if (inside(c, p.box) && (!best || area(p.box) < area(best.box))) best = p; });
      /* A face that only touches a detected person (a turned head, a tight crop) belongs to it. */
      if (!best) people.forEach(function (p) { var ov = Math.max(0, Math.min(f.box.x + f.box.w, p.box.x + p.box.w) - Math.max(f.box.x, p.box.x)) * Math.max(0, Math.min(f.box.y + f.box.h, p.box.y + p.box.h) - Math.max(f.box.y, p.box.y)); if (ov > area(f.box) * 0.2 && (!best || area(p.box) < area(best.box))) best = p; });
      if (best) best.faces.push(i);
      /* A person the object model missed (cropped bodies, unusual poses): only from a confident face. */
      else if (f.score >= (o.faceOnly == null ? 0.8 : o.faceOnly)) people.push({ box: bodyFromFace(f), score: f.score, faces: [i], from: 'face' });
      else f.weak = true;
    });
    people = mergePeople(people);
    people.sort(function (a, b) { return a.box.x - b.box.x; });
    var cls = classify(people, faces, objects.filter(function (d) { return !ANIMALS[d.label]; }), animals);
    var out = {
      ok: true, version: VERSION,
      kind: cls.kind, reasons: cls.reasons, suggestModel: cls.suggestModels[0], suggestModels: cls.suggestModels,
      people: people.map(function (p, i) { return { id: i, box: rbox(p.box), score: r3(p.score), faces: p.faces, from: p.from }; }),
      faces: faces.map(function (f) { return { id: f.id, box: rbox(f.box), score: r3(f.score) }; }),
      /* A product shot's main items are called "product" (COCO has no such class; a can reads as "cup"); cls keeps the COCO class. */
      objects: objects.map(function (d) { var main = cls.kind === 'product' && !SCENERY[d.label] && !ANIMALS[d.label] && area(d.box) > 0.04; return main ? { label: 'product', cls: d.label, box: rbox(d.box), score: r3(d.score) } : { label: d.label, box: rbox(d.box), score: r3(d.score) }; }),
      animals: animals.map(function (d) { return { label: d.label, box: rbox(d.box), score: r3(d.score) }; }),
      image: { width: im.W, height: im.H },
      model: { objects: MODEL.id, faces: faceErr ? null : 'face-landmarks', from: st.host },
      timings: { wallMs: Math.round(performance.now() - t0), startMs: Math.round(st.startMs), inferMs: Math.round(r.timings.inferMs), prepMs: Math.round(r.timings.prepMs) }
    };
    if (faceErr) out.warnings = ['Faces were not checked: ' + faceErr];
    return out;
  }

  LE.detect = {
    VERSION: VERSION, model: function () { return JSON.parse(JSON.stringify(MODEL)); }, labels: LABELS.filter(function (l, i, a) { return l !== 'N/A' && a.indexOf(l) === i; }),
    config: function (o) { if (o && o.root) cfg.root = new URL(o.root, location.href).href; if (o && o.worker) cfg.worker = new URL(o.worker, location.href).href; return cfg; },
    analyze: analyze, iou: iou,
    isLoaded: function () { return !!worker; },
    cached: function () { return fetcher().then(function (F) { return F.isCached(ENTRY, cfg.root); }, function () { return false; }); },
    downloadMB: +(MODEL.bytes / 1048576).toFixed(1),
    unload: function () { kill(); }
  };
})(window);

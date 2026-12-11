/* JustEdit: the PaddleOCR text reader (PP-OCRv6 and v5 script readers, Apache-2.0), on this device.  window.LE.ocrPaddle
 * Spec: docs/superpowers/specs/2026-11-23-paddle-ocr-editable-office-design.md sections 2 and 3; contract C1 in
 * docs/superpowers/plans/2026-11-23-paddle-ocr-editable-office.md. LE.ocr (le-pdf-ocr.js) dispatches to this module.
 *
 *   LE.ocrPaddle.route(langs, tier)            -> { tier, engine, det, rec:[id], tess:[lang], primary, groups:[...], rtl, cjk }
 *   LE.ocrPaddle.plan({ langs, tier, orientation }) -> Promise<{ tier, engine, route, files:[{ id, bytes, cached }], bytes, notCached, reasons }>
 *   LE.ocrPaddle.recognize(src, opts)          -> Promise<the LE.ocr.recognize shape + engine, tier, route, blocks, lines[].quad/angle/script/engine/dir, words[].quad/chars>
 *        src: canvas | image | ImageBitmap | { canvas }.  opts: { langs | lang, tier: 'small'|'medium', signal, onProgress, lineReader,
 *        minConfidence, maxSide, maxPixels, prep: 'auto'|'none', orientation, limitSide, webgpu, confirmed, quiet }
 *        lineReader(canvas, { lang, psm: '7', params }) -> Promise<{ text, confidence (0-100), words?:[{ text, bbox:{x0,y0,x1,y1}, confidence }] } | null>
 *        is how the caller lends its Tesseract worker for the hybrid line reads (le-pdf-ocr.js supplies it). Without it, the
 *        hybrid steps are skipped, and a route that has no Paddle reader for the language fails with code 'needs-tesseract'.
 *   LE.ocrPaddle.unload() / isLoaded() / config({ root, worker }) / MODELS / ROUTES / _internals (pure functions, for tests)
 *
 * Coordinates in the result are source pixels (the canvas or image given), like LE.ocr.recognize. Nothing is requested
 * before recognize() (or load()) is called, and model files download only after LE.downloads.request says yes. Model bytes
 * come through LE.modelFetch (Hugging Face at a pinned commit, then this site, then the backup copy; sha256 and size
 * checked). Inference runs in le-ocr-paddle-worker.js on onnxruntime-web (WASM; WebGPU for the high-accuracy tier when
 * the caller asks and the device has it). Document text is never logged, stored or sent anywhere.
 */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.ocrPaddle) return;

  var doc = global.document;
  var scriptUrl = (doc && doc.currentScript && doc.currentScript.src) || new URL('assets/js/le-ocr-paddle.js', global.location.href).href;
  var dataRoot = doc && doc.documentElement ? doc.documentElement.getAttribute('data-root') : null;
  var cfg = {
    root: dataRoot != null ? new URL(dataRoot || './', global.location.href).href : new URL('../../', scriptUrl).href,
    worker: new URL('le-ocr-paddle-worker.js', scriptUrl).href,
    maxSide: 3600, maxPixels: 9000000
  };

  /* ---------- model catalogue (scripts/build.js reads these entries into assets/data/models.json) ----------
     Each model's sources = first then `then`: Hugging Face at a pinned commit, this site's copy, then the backup copy
     (agents.justedit.io, models/<sha256>/<file>). A dictionary is derived here and committed, so its one source is
     this site's copy (still checked against its sha256 and size). `path` sits in the middle of each entry on purpose: the
     build splits the text between two entries at the midpoint, so each entry's sha256 and sources stay on its own side
     (tests/models-catalog.test.js and tests/ocr-paddle.test.js check every entry). Dictionaries come from each reader's inference.yml
     `character_dict` (scripts/fetch-paddle-ocr.js), one entry per line, without the blank and the space. */
  var MODELS = [
    { id: 'ppocr6-small-det', role: 'det', tier: 'small',
      first: [{ host: 'huggingface', url: 'https://huggingface.co/PaddlePaddle/PP-OCRv6_small_det_onnx/resolve/28fe5895c24fd108c19eb3e8479f4ab385fbfc62/inference.onnx' }],
      sha256: 'd73e0058b7a8086bbd57f3d10b8bcd4ff95363f67e06e2762b5e814fe9c9410e',
      path: 'assets/models/ocr/paddle/ppocr6-small-det.onnx', bytes: 9880512,
      then: [{ host: 'site', url: 'assets/models/ocr/paddle/ppocr6-small-det.onnx' },
        { host: 'site', url: 'https://agents.justedit.io/models/d73e0058b7a8086bbd57f3d10b8bcd4ff95363f67e06e2762b5e814fe9c9410e/ppocr6-small-det.onnx' }],
      label: 'Line finder, standard (PP-OCRv6 small)', licence: 'Apache-2.0 (PaddleOCR models, PaddlePaddle)' },
    { id: 'ppocr6-small-rec', role: 'rec', tier: 'small', dict: 'ppocr6-small-rec-dict',
      first: [{ host: 'huggingface', url: 'https://huggingface.co/PaddlePaddle/PP-OCRv6_small_rec_onnx/resolve/b8f84f0b80c529de40b4fbb3544b84fa7233a513/inference.onnx' }],
      sha256: '5435fd747c9e0efe15a96d0b378d5bd157e9492ed8fd80edf08f30d02fa24634',
      path: 'assets/models/ocr/paddle/ppocr6-small-rec.onnx', bytes: 21159378,
      then: [{ host: 'site', url: 'assets/models/ocr/paddle/ppocr6-small-rec.onnx' },
        { host: 'site', url: 'https://agents.justedit.io/models/5435fd747c9e0efe15a96d0b378d5bd157e9492ed8fd80edf08f30d02fa24634/ppocr6-small-rec.onnx' }],
      label: 'Reader, standard (PP-OCRv6 small)', licence: 'Apache-2.0 (PaddleOCR models, PaddlePaddle)' },
    { id: 'ppocr6-small-rec-dict', role: 'dict', tier: 'small',
      first: [{ host: 'site', url: 'assets/models/ocr/paddle/ppocr6-small-rec.dict.txt' }],
      sha256: 'b5f2bfe2bdd9448429e3e82b51c789775d9b42f2403d082b00662eb77e401c5d',
      path: 'assets/models/ocr/paddle/ppocr6-small-rec.dict.txt', bytes: 74947,
      then: [],
      label: 'Reader letters, standard (PP-OCRv6, 18,708 entries)', licence: 'Apache-2.0 (PaddleOCR models, PaddlePaddle)' },
    { id: 'ppocr6-medium-det', role: 'det', tier: 'medium',
      first: [{ host: 'huggingface', url: 'https://huggingface.co/PaddlePaddle/PP-OCRv6_medium_det_onnx/resolve/61323801669c338b7891481ec7bac61ce31b576a/inference.onnx' }],
      sha256: 'eb13b44b25bb36f89528b68720af8a61d9cf381176107f465db1757b65d086e1',
      path: 'assets/models/ocr/paddle/ppocr6-medium-det.onnx', bytes: 62032837,
      then: [{ host: 'site', url: 'assets/models/ocr/paddle/ppocr6-medium-det.onnx' },
        { host: 'site', url: 'https://agents.justedit.io/models/eb13b44b25bb36f89528b68720af8a61d9cf381176107f465db1757b65d086e1/ppocr6-medium-det.onnx' }],
      label: 'Line finder, high accuracy (PP-OCRv6 medium)', licence: 'Apache-2.0 (PaddleOCR models, PaddlePaddle)' },
    { id: 'ppocr6-medium-rec', role: 'rec', tier: 'medium', dict: 'ppocr6-medium-rec-dict',
      first: [{ host: 'huggingface', url: 'https://huggingface.co/PaddlePaddle/PP-OCRv6_medium_rec_onnx/resolve/50c7eacafc52fa7bcf4194e8cd08e46f8558504b/inference.onnx' }],
      sha256: '9c09abf0957f7968c7586464b7397b84ad2387a0497a351af40e9acc71b673ba',
      path: 'assets/models/ocr/paddle/ppocr6-medium-rec.onnx', bytes: 76554979,
      then: [{ host: 'site', url: 'assets/models/ocr/paddle/ppocr6-medium-rec.onnx' },
        { host: 'site', url: 'https://agents.justedit.io/models/9c09abf0957f7968c7586464b7397b84ad2387a0497a351af40e9acc71b673ba/ppocr6-medium-rec.onnx' }],
      label: 'Reader, high accuracy (PP-OCRv6 medium)', licence: 'Apache-2.0 (PaddleOCR models, PaddlePaddle)' },
    { id: 'ppocr6-medium-rec-dict', role: 'dict', tier: 'medium',
      first: [{ host: 'site', url: 'assets/models/ocr/paddle/ppocr6-medium-rec.dict.txt' }],
      sha256: 'b5f2bfe2bdd9448429e3e82b51c789775d9b42f2403d082b00662eb77e401c5d',
      path: 'assets/models/ocr/paddle/ppocr6-medium-rec.dict.txt', bytes: 74947,
      then: [],
      label: 'Reader letters, high accuracy (PP-OCRv6, 18,708 entries)', licence: 'Apache-2.0 (PaddleOCR models, PaddlePaddle)' },
    { id: 'ppocr5-devanagari-rec', role: 'rec', tier: 'script', dict: 'ppocr5-devanagari-rec-dict',
      first: [{ host: 'huggingface', url: 'https://huggingface.co/PaddlePaddle/devanagari_PP-OCRv5_mobile_rec_onnx/resolve/251aec19e36739540d35e2cc943f6aa7503b98e5/inference.onnx' }],
      sha256: 'cb789212ce96c69d3e74728ae4309d179281d68cb3945d0616b67cafab41c986',
      path: 'assets/models/ocr/paddle/ppocr5-devanagari-rec.onnx', bytes: 7912311,
      then: [{ host: 'site', url: 'assets/models/ocr/paddle/ppocr5-devanagari-rec.onnx' },
        { host: 'site', url: 'https://agents.justedit.io/models/cb789212ce96c69d3e74728ae4309d179281d68cb3945d0616b67cafab41c986/ppocr5-devanagari-rec.onnx' }],
      label: 'Reader, Devanagari (PP-OCRv5 mobile)', licence: 'Apache-2.0 (PaddleOCR models, PaddlePaddle)' },
    { id: 'ppocr5-devanagari-rec-dict', role: 'dict', tier: 'script',
      first: [{ host: 'site', url: 'assets/models/ocr/paddle/ppocr5-devanagari-rec.dict.txt' }],
      sha256: '09c7440bfc5477e5c41052304b6b185aff8c4a5e8b2b4c23c1c706f6fe1ee9fc',
      path: 'assets/models/ocr/paddle/ppocr5-devanagari-rec.dict.txt', bytes: 1943,
      then: [],
      label: 'Reader letters, Devanagari (PP-OCRv5, 568 entries)', licence: 'Apache-2.0 (PaddleOCR models, PaddlePaddle)' },
    { id: 'ppocr5-korean-rec', role: 'rec', tier: 'script', dict: 'ppocr5-korean-rec-dict',
      first: [{ host: 'huggingface', url: 'https://huggingface.co/PaddlePaddle/korean_PP-OCRv5_mobile_rec_onnx/resolve/5c6f574b8e2230adf4287b33e736d71b9fabd28e/inference.onnx' }],
      sha256: '92f0b7785e64fc9090106a241cf4c1eb97472824558272751b88a2a4476d3a08',
      path: 'assets/models/ocr/paddle/ppocr5-korean-rec.onnx', bytes: 13418787,
      then: [{ host: 'site', url: 'assets/models/ocr/paddle/ppocr5-korean-rec.onnx' },
        { host: 'site', url: 'https://agents.justedit.io/models/92f0b7785e64fc9090106a241cf4c1eb97472824558272751b88a2a4476d3a08/ppocr5-korean-rec.onnx' }],
      label: 'Reader, Korean (PP-OCRv5 mobile)', licence: 'Apache-2.0 (PaddleOCR models, PaddlePaddle)' },
    { id: 'ppocr5-korean-rec-dict', role: 'dict', tier: 'script',
      first: [{ host: 'site', url: 'assets/models/ocr/paddle/ppocr5-korean-rec.dict.txt' }],
      sha256: 'a88071c68c01707489baa79ebe0405b7beb5cca229f4fc94cc3ef992328802d7',
      path: 'assets/models/ocr/paddle/ppocr5-korean-rec.dict.txt', bytes: 47451,
      then: [],
      label: 'Reader letters, Korean (PP-OCRv5, 11,945 entries)', licence: 'Apache-2.0 (PaddleOCR models, PaddlePaddle)' },
    { id: 'ppocr5-arabic-rec', role: 'rec', tier: 'script', dict: 'ppocr5-arabic-rec-dict',
      first: [{ host: 'huggingface', url: 'https://huggingface.co/PaddlePaddle/arabic_PP-OCRv5_mobile_rec_onnx/resolve/14aaedcd75825982689ecf5cd64ab33ee083215a/inference.onnx' }],
      sha256: '799113ebf267fbe742deb99eb36e8d42c9ddc5291ceacf92add41b4d52a59110',
      path: 'assets/models/ocr/paddle/ppocr5-arabic-rec.onnx', bytes: 7998947,
      then: [{ host: 'site', url: 'assets/models/ocr/paddle/ppocr5-arabic-rec.onnx' },
        { host: 'site', url: 'https://agents.justedit.io/models/799113ebf267fbe742deb99eb36e8d42c9ddc5291ceacf92add41b4d52a59110/ppocr5-arabic-rec.onnx' }],
      label: 'Reader, Arabic script (PP-OCRv5 mobile)', licence: 'Apache-2.0 (PaddleOCR models, PaddlePaddle)' },
    { id: 'ppocr5-arabic-rec-dict', role: 'dict', tier: 'script',
      first: [{ host: 'site', url: 'assets/models/ocr/paddle/ppocr5-arabic-rec.dict.txt' }],
      sha256: '7f92f7dbb9b75a4787a83bfb4f6d14a8ab515525130c9d40a9036f61cf6999e9',
      path: 'assets/models/ocr/paddle/ppocr5-arabic-rec.dict.txt', bytes: 2369,
      then: [],
      label: 'Reader letters, Arabic script (PP-OCRv5, 747 entries)', licence: 'Apache-2.0 (PaddleOCR models, PaddlePaddle)' },
    { id: 'ppocr-textline-ori', role: 'ori', tier: 'small',
      first: [{ host: 'huggingface', url: 'https://huggingface.co/PaddlePaddle/PP-LCNet_x0_25_textline_ori_onnx/resolve/aea1f18d97338aaf84b463f90192f2820524a00a/inference.onnx' }],
      sha256: '94a6a0a0425f2b5f08b5df72086f2d72abe40f1d22f6d12d2cd83674f11f2ff3',
      path: 'assets/models/ocr/paddle/ppocr-textline-ori.onnx', bytes: 1019454,
      then: [{ host: 'site', url: 'assets/models/ocr/paddle/ppocr-textline-ori.onnx' },
        { host: 'site', url: 'https://agents.justedit.io/models/94a6a0a0425f2b5f08b5df72086f2d72abe40f1d22f6d12d2cd83674f11f2ff3/ppocr-textline-ori.onnx' }],
      label: 'Upside-down line check (PP-LCNet x0.25)', licence: 'Apache-2.0 (PaddleOCR models, PaddlePaddle)' }
  ];
  var BY_ID = {};
  MODELS.forEach(function (m) { m.sources = m.first.concat(m.then); m.key = m.path; BY_ID[m.id] = m; });
  /* onnxruntime-web, as the upscaler counts it (assets/js/le-upscale.js). */
  var ENGINE = { wasm: 'assets/vendor/ort/ort-wasm-simd-threaded.wasm', gpu: 'assets/vendor/ort-webgpu/ort-wasm-simd-threaded.asyncify.wasm', wasmBytes: 11210254, gpuBytes: 28747738 };

  /* ---------- language -> route (spec 3.2) ----------
     id: Tesseract language code (the language list the person picks from). rec: which Paddle reader covers the script
     ('v6' = PP-OCRv6, one reader for the Latin-script languages, Greek, Chinese and Japanese). below: a line under this
     calibrated score is read again by Tesseract for that language (when the caller lends it). always: every line is also
     read by Tesseract; rec null: Tesseract reads every line that the Paddle line finder found. tessFirst (with always):
     the classic reading of a line wins whenever it has letters of the script; the v5 reader's reading is kept for lines the
     classic reader could not read (its data missing on this copy of the site, say). Benchmark B
     (docs/research/ocr-bench-2026-11.md) set tessFirst for Hindi and Arabic: on their lines the classic reader beat the v5
     Devanagari and Arabic readers (Hindi CER 1.49% -> 0.50%, poor scan 3.47% -> 0.50%; Arabic 5.45% -> 0.99%, poor scan
     6.44% -> 0.50%), and with identity calibration the higher score almost always went to the v5 reader, so reading both
     and keeping the higher score did not help. Marathi, Nepali, Sanskrit, Persian and Urdu were not measured. */
  var L = function (id, label, script, rec, extra) { var o = { id: id, label: label, script: script, rec: rec }; for (var k in extra || {}) o[k] = extra[k]; return o; };
  var LATIN = { below: 0.5 };
  var ROUTES = [
    L('eng', 'English', 'Latin', 'v6', LATIN), L('spa', 'Spanish', 'Latin', 'v6', LATIN), L('por', 'Portuguese', 'Latin', 'v6', LATIN),
    L('fra', 'French', 'Latin', 'v6', LATIN), L('deu', 'German', 'Latin', 'v6', LATIN), L('ita', 'Italian', 'Latin', 'v6', LATIN),
    L('nld', 'Dutch', 'Latin', 'v6', LATIN), L('cat', 'Catalan', 'Latin', 'v6', LATIN), L('dan', 'Danish', 'Latin', 'v6', LATIN),
    L('nor', 'Norwegian', 'Latin', 'v6', LATIN), L('swe', 'Swedish', 'Latin', 'v6', LATIN), L('fin', 'Finnish', 'Latin', 'v6', LATIN),
    L('isl', 'Icelandic', 'Latin', 'v6', LATIN), L('pol', 'Polish', 'Latin', 'v6', LATIN), L('ces', 'Czech', 'Latin', 'v6', LATIN),
    L('slk', 'Slovak', 'Latin', 'v6', LATIN), L('slv', 'Slovenian', 'Latin', 'v6', LATIN), L('hrv', 'Croatian', 'Latin', 'v6', LATIN),
    L('bos', 'Bosnian', 'Latin', 'v6', LATIN), L('hun', 'Hungarian', 'Latin', 'v6', LATIN), L('ron', 'Romanian', 'Latin', 'v6', LATIN),
    L('tur', 'Turkish', 'Latin', 'v6', LATIN), L('est', 'Estonian', 'Latin', 'v6', LATIN), L('lav', 'Latvian', 'Latin', 'v6', LATIN),
    L('lit', 'Lithuanian', 'Latin', 'v6', LATIN), L('ind', 'Indonesian', 'Latin', 'v6', LATIN), L('msa', 'Malay', 'Latin', 'v6', LATIN),
    L('tgl', 'Tagalog', 'Latin', 'v6', LATIN), L('swa', 'Swahili', 'Latin', 'v6', LATIN), L('afr', 'Afrikaans', 'Latin', 'v6', LATIN),
    L('sqi', 'Albanian', 'Latin', 'v6', LATIN), L('eus', 'Basque', 'Latin', 'v6', LATIN), L('glg', 'Galician', 'Latin', 'v6', LATIN),
    L('gle', 'Irish', 'Latin', 'v6', LATIN), L('cym', 'Welsh', 'Latin', 'v6', LATIN), L('mlt', 'Maltese', 'Latin', 'v6', LATIN),
    L('lat', 'Latin', 'Latin', 'v6', LATIN), L('ell', 'Greek', 'Greek', 'v6', LATIN),
    L('chi_sim', 'Chinese (simplified)', 'Han', 'v6', { cjk: true }), L('chi_tra', 'Chinese (traditional)', 'Han', 'v6', { cjk: true }),
    L('jpn', 'Japanese', 'Japanese', 'v6', { cjk: true }),
    L('hin', 'Hindi', 'Devanagari', 'v5-devanagari', { always: true, tessFirst: true }), L('mar', 'Marathi', 'Devanagari', 'v5-devanagari', { below: 0.6 }),
    L('nep', 'Nepali', 'Devanagari', 'v5-devanagari', { below: 0.6 }), L('san', 'Sanskrit', 'Devanagari', 'v5-devanagari', { below: 0.6 }),
    L('kor', 'Korean', 'Hangul', 'v5-korean'),
    L('ara', 'Arabic', 'Arabic', 'v5-arabic', { rtl: true, always: true, join: true, tessFirst: true }), L('fas', 'Persian', 'Arabic', 'v5-arabic', { rtl: true, always: true, join: true }),
    L('urd', 'Urdu', 'Arabic', 'v5-arabic', { rtl: true, always: true, join: true }),
    L('ben', 'Bengali', 'Bengali', null), L('tam', 'Tamil', 'Tamil', null), L('tel', 'Telugu', 'Telugu', null),
    L('kan', 'Kannada', 'Kannada', null), L('mal', 'Malayalam', 'Malayalam', null), L('guj', 'Gujarati', 'Gujarati', null),
    L('pan', 'Punjabi', 'Gurmukhi', null), L('ori', 'Odia', 'Oriya', null), L('sin', 'Sinhala', 'Sinhala', null),
    L('rus', 'Russian', 'Cyrillic', null), L('ukr', 'Ukrainian', 'Cyrillic', null), L('bel', 'Belarusian', 'Cyrillic', null),
    L('bul', 'Bulgarian', 'Cyrillic', null), L('srp', 'Serbian', 'Cyrillic', null), L('mkd', 'Macedonian', 'Cyrillic', null),
    L('kaz', 'Kazakh', 'Cyrillic', null), L('vie', 'Vietnamese', 'Latin', null), L('tha', 'Thai', 'Thai', null),
    L('heb', 'Hebrew', 'Hebrew', null, { rtl: true }), L('kat', 'Georgian', 'Georgian', null), L('hye', 'Armenian', 'Armenian', null),
    L('amh', 'Amharic', 'Ethiopic', null)
  ];
  var ROUTE_BY = {};
  ROUTES.forEach(function (r) { ROUTE_BY[r.id] = r; });
  var REC_MODEL = { 'v5-devanagari': 'ppocr5-devanagari-rec', 'v5-korean': 'ppocr5-korean-rec', 'v5-arabic': 'ppocr5-arabic-rec' };
  /* Detector input limit (longest side) per tier: spec 3.3 step 2. Benchmark B (docs/research/ocr-bench-2026-11.md) kept
     these: 960 lost lines (mixed French and Arabic 2.5% -> 16% CER) for 7% of the time, 1600 added time and nothing else. */
  var DET_LIMIT = { small: 1280, medium: 1600 };
  /* Engine scores on a common scale (spec 3.2 "Calibrated score"): score' = a * score + b. Benchmark B left it at identity:
     the Latin pages gave no line where the readers disagree, and on Hindi and Arabic the tessFirst route rule does it. */
  var CAL = { paddle: { a: 1, b: 0 }, tesseract: { a: 1, b: 0 } };
  /* Putting back dropped spaces (readLines): the bar is k x the page's 20th-percentile written space (none: the ratio used
     when the page has fewer than 3 written spaces), clamped to [min, max] of the ascender height; between digits digitK,
     clamped to [digitMin, digitMax]. Benchmark B kept k 0.75 (0.6 and off were worse; 0.9 differed by one space). With
     letterN or more letter pairs on the page, the bar is at least letterK x their 99th percentile blank (capped at
     letterCap x the 20th-percentile space); before a line's last character it is at least endK x the median space (unit
     E, the person's newspaper pages: "stil l", "Mucc i"). */
  var SPACE = { k: 0.75, min: 0.25, max: 0.6, none: 0.53, digitK: 0.95, digitMin: 0.4, digitMax: 0.7, letterN: 50, letterK: 1.2, letterCap: 0.9, endK: 0.9 };
  var REC_H = 48, REC_MAXW = 3200, TESS_H = 64, TESS_PAD = 12;

  function langList(x) { return (Array.isArray(x) ? x : String(x || 'eng').split('+')).map(function (s) { return String(s).trim(); }).filter(Boolean); }
  function routeInfo(id) { return ROUTE_BY[id] || { id: id, label: id, script: 'Other', rec: null }; }

  /* The readers for the languages picked, grouped by the reader that covers them. */
  function route(langs, tier) {
    var ids = langList(langs).slice(0, 3);
    if (!ids.length) ids = ['eng'];
    tier = tier === 'medium' ? 'medium' : tier === 'better' || tier === 'fast' ? tier : 'small';
    if (tier === 'better' || tier === 'fast') return { tier: tier, engine: 'tesseract', det: null, rec: [], tess: ids.slice(), primary: null, groups: [], rtl: ids.some(function (i) { return !!routeInfo(i).rtl; }), cjk: false, langs: ids };
    var groups = [], byRec = {};
    ids.forEach(function (id) {
      var r = routeInfo(id), recId = r.rec === 'v6' ? 'ppocr6-' + tier + '-rec' : r.rec ? REC_MODEL[r.rec] : null;
      var key = recId || 'tess:' + r.script;
      var g = byRec[key];
      if (!g) { g = byRec[key] = { rec: recId, script: r.script, langs: [], tess: [], below: r.below == null ? null : r.below, always: !!r.always || !recId, rtl: !!r.rtl, cjk: !!r.cjk, cjkAll: !!r.cjk, join: !!r.join, tessFirst: !!r.tessFirst, v6: r.rec === 'v6' }; groups.push(g); }
      else {
        /* a language joining a group adds its needs: the order of the picks does not change the route */
        g.always = g.always || !!r.always; g.tessFirst = g.tessFirst || !!r.tessFirst; g.join = g.join || !!r.join; g.rtl = g.rtl || !!r.rtl;
        g.cjk = g.cjk || !!r.cjk; g.cjkAll = g.cjkAll && !!r.cjk;
      }
      g.langs.push(id); g.tess.push(id);
      if (r.below != null) g.below = Math.max(g.below || 0, r.below);
    });
    var v6 = groups.filter(function (g) { return g.v6; })[0];
    var primary = v6 ? v6.rec : (groups.filter(function (g) { return g.rec; })[0] || {}).rec || null;
    /* A group with no standard reader (Russian, Vietnamese, Hebrew...) beside one that has one: its line reads also know the
       other group's languages, so an English line read for Russian comes back in English letters, not Cyrillic look-alikes. */
    var pg = primary ? groups.filter(function (g) { return g.rec === primary; })[0] : null;
    if (pg) groups.forEach(function (g) { if (!g.rec) pg.langs.forEach(function (l) { if (g.tess.indexOf(l) < 0) g.tess.push(l); }); });
    var rec = [], tess = [];
    groups.forEach(function (g) { if (g.rec && rec.indexOf(g.rec) < 0) rec.push(g.rec); g.tess.forEach(function (t) { if (tess.indexOf(t) < 0) tess.push(t); }); });
    var hybrid = groups.some(function (g) { return g.always; });
    return { tier: tier, engine: hybrid ? 'hybrid' : 'paddle', det: 'ppocr6-' + tier + '-det', rec: rec, tess: tess, primary: primary, groups: groups,
      rtl: groups.some(function (g) { return g.rtl; }), cjk: groups.some(function (g) { return g.cjk; }), langs: ids };
  }
  function routeFiles(rt, o) {
    var ids = [];
    if (rt.det) ids.push(rt.det);
    rt.rec.forEach(function (r) { ids.push(r, BY_ID[r].dict); });
    if (o && o.orientation && rt.det) ids.push('ppocr-textline-ori');
    return ids.map(function (id) { return BY_ID[id]; });
  }

  /* ======================================================================================================================
     Pure functions (exported on _internals for tests). Points are [x, y]; quads are [TL, TR, BR, BL].
     ==================================================================================================================== */

  /* Detector input: BGR, (x/255 - mean)/std with the ImageNet mean and std taken in channel order B, G, R (inference.yml). */
  var DET_MEAN = [0.485, 0.456, 0.406], DET_STD = [0.229, 0.224, 0.225];
  function normDet(rgba, w, h) {
    var n = w * h, out = new Float32Array(3 * n);
    for (var i = 0, p = 0; i < n; i++, p += 4) {
      out[i] = (rgba[p + 2] / 255 - DET_MEAN[0]) / DET_STD[0];
      out[n + i] = (rgba[p + 1] / 255 - DET_MEAN[1]) / DET_STD[1];
      out[2 * n + i] = (rgba[p] / 255 - DET_MEAN[2]) / DET_STD[2];
    }
    return out;
  }
  /* Longest side to `limit` (never enlarged), both sides multiples of 32. */
  function detSize(w, h, limit) {
    var k = Math.min(1, limit / Math.max(w, h));
    return { w: Math.max(32, Math.round(w * k / 32) * 32), h: Math.max(32, Math.round(h * k / 32) * 32) };
  }

  function convexHull(pts) {
    var p = pts.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    if (p.length < 3) return p;
    var cross = function (o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); };
    var lower = [], upper = [], i;
    for (i = 0; i < p.length; i++) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p[i]) <= 0) lower.pop(); lower.push(p[i]); }
    for (i = p.length - 1; i >= 0; i--) { while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p[i]) <= 0) upper.pop(); upper.push(p[i]); }
    upper.pop(); lower.pop();
    return lower.concat(upper);
  }
  /* Minimum-area rectangle of a convex hull by rotating calipers (one candidate per hull edge).
     -> { cx, cy, w, h, angle } with w along `angle` (degrees, y down). */
  function minAreaRect(hull) {
    if (!hull.length) return { cx: 0, cy: 0, w: 0, h: 0, angle: 0 };
    var best = null, n = hull.length, i, j;
    for (i = 0; i < n; i++) {
      var a = hull[i], b = hull[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      if (!len && n > 1) continue;
      var ux = len ? dx / len : 1, uy = len ? dy / len : 0, vx = -uy, vy = ux;
      var u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (j = 0; j < n; j++) {
        var pu = hull[j][0] * ux + hull[j][1] * uy, pv = hull[j][0] * vx + hull[j][1] * vy;
        if (pu < u0) u0 = pu; if (pu > u1) u1 = pu; if (pv < v0) v0 = pv; if (pv > v1) v1 = pv;
      }
      var area = (u1 - u0) * (v1 - v0);
      if (!best || area < best.area - 1e-9) {
        var cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
        best = { area: area, cx: cu * ux + cv * vx, cy: cu * uy + cv * vy, w: u1 - u0, h: v1 - v0, angle: Math.atan2(uy, ux) * 180 / Math.PI };
      }
    }
    if (!best) best = { cx: hull[0][0], cy: hull[0][1], w: 0, h: 0, angle: 0 };
    return { cx: best.cx, cy: best.cy, w: best.w, h: best.h, angle: best.angle };
  }
  /* The angle folded into (-45, 45] (swapping w and h on each quarter turn), so the width runs along the text. */
  function normRect(r) {
    var a = r.angle, w = r.w, h = r.h, t;
    while (a > 45) { a -= 90; t = w; w = h; h = t; }
    while (a <= -45) { a += 90; t = w; w = h; h = t; }
    return { cx: r.cx, cy: r.cy, w: w, h: h, angle: a };
  }
  /* Paddle's unclip of a rectangle: offset by area x ratio / perimeter on every side. */
  function unclipRect(r, ratio) {
    var d = r.w * r.h * (ratio == null ? 1.4 : ratio) / Math.max(1e-6, 2 * (r.w + r.h));
    return { cx: r.cx, cy: r.cy, w: r.w + 2 * d, h: r.h + 2 * d, angle: r.angle };
  }
  /* Corners from the rectangle's angle (never sorted by y, which swaps corners past about 30 degrees of tilt):
     TL, TR, BR, BL with TL->TR along the text. A vertical CJK column (vertical true) starts at its top: the strip is the
     column turned a quarter left, as PaddleOCR reads it (TR, BR, BL, TL of the upright box). */
  function rectCorners(r, vertical) {
    var n = normRect(r), a = n.angle * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux;
    var hw = n.w / 2, hh = n.h / 2, cx = n.cx, cy = n.cy;
    var tl = [cx - ux * hw - vx * hh, cy - uy * hw - vy * hh], tr = [cx + ux * hw - vx * hh, cy + uy * hw - vy * hh];
    var br = [cx + ux * hw + vx * hh, cy + uy * hw + vy * hh], bl = [cx - ux * hw + vx * hh, cy - uy * hw + vy * hh];
    return vertical ? [tr, br, bl, tl] : [tl, tr, br, bl];
  }
  function pointInQuad(q, x, y) {
    var sign = 0;
    for (var i = 0; i < 4; i++) {
      var a = q[i], b = q[(i + 1) % 4], c = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
      if (c !== 0) { var s = c > 0 ? 1 : -1; if (sign && s !== sign) return false; sign = s; }
    }
    return true;
  }
  /* DB post-processing on the detector's probability map (Uint8 0..255 or Float32 0..1), in map pixels.
     -> [{ quad, score, rect }] where rect is the unclipped rectangle { cx, cy, w, h, angle }. */
  function dbBoxes(prob, w, h, o) {
    o = o || {};
    var k = prob instanceof Uint8Array || prob instanceof Uint8ClampedArray ? 1 / 255 : 1;
    var thr = (o.thresh == null ? 0.2 : o.thresh) / k, boxThr = o.boxThresh == null ? 0.45 : o.boxThresh, ratio = o.unclip == null ? 1.4 : o.unclip;
    var maxC = o.maxCandidates || 3000, minSize = o.minSize == null ? 3 : o.minSize;
    var n = w * h, label = new Int32Array(n), stack = new Int32Array(n), out = [], comp = 0, i;
    for (i = 0; i < n; i++) {
      if (label[i] || prob[i] <= thr) continue;
      if (++comp > maxC) break;
      /* flood fill (8-connected), recording each row's leftmost and rightmost pixel */
      var top = 0, rows = {}, ymin = Infinity, ymax = -Infinity, count = 0;
      stack[top++] = i; label[i] = comp;
      while (top) {
        var p = stack[--top], py = (p / w) | 0, px = p - py * w, r = rows[py];
        count++;
        if (!r) { rows[py] = [px, px]; if (py < ymin) ymin = py; if (py > ymax) ymax = py; } else { if (px < r[0]) r[0] = px; if (px > r[1]) r[1] = px; }
        for (var dy = -1; dy <= 1; dy++) {
          var ny = py + dy;
          if (ny < 0 || ny >= h) continue;
          for (var dx = -1; dx <= 1; dx++) {
            var nx = px + dx;
            if ((!dx && !dy) || nx < 0 || nx >= w) continue;
            var q = ny * w + nx;
            if (!label[q] && prob[q] > thr) { label[q] = comp; stack[top++] = q; }
          }
        }
      }
      if (count < 4) continue;
      var pts = [];
      for (var y = ymin; y <= ymax; y++) { var rr = rows[y]; if (rr) pts.push([rr[0], y], [rr[1] + 1, y], [rr[0], y + 1], [rr[1] + 1, y + 1]); }
      var rect = minAreaRect(convexHull(pts));
      if (Math.min(rect.w, rect.h) < minSize) continue;
      /* score: mean probability inside the (not yet unclipped) rectangle */
      var quad0 = rectCorners(rect), bx0 = Math.max(0, Math.floor(Math.min(quad0[0][0], quad0[1][0], quad0[2][0], quad0[3][0]))), bx1 = Math.min(w - 1, Math.ceil(Math.max(quad0[0][0], quad0[1][0], quad0[2][0], quad0[3][0])));
      var by0 = Math.max(0, Math.floor(Math.min(quad0[0][1], quad0[1][1], quad0[2][1], quad0[3][1]))), by1 = Math.min(h - 1, Math.ceil(Math.max(quad0[0][1], quad0[1][1], quad0[2][1], quad0[3][1])));
      var sum = 0, cnt = 0;
      for (var sy = by0; sy <= by1; sy++) for (var sx = bx0; sx <= bx1; sx++) if (pointInQuad(quad0, sx + 0.5, sy + 0.5)) { sum += prob[sy * w + sx]; cnt++; }
      var score = cnt ? sum * k / cnt : 0;
      if (score < boxThr) continue;
      var big = unclipRect(rect, ratio);
      if (Math.min(big.w, big.h) < minSize + 2) continue;
      var nr = normRect(big), vertical = !!o.vertical && nr.h > 1.5 * nr.w;
      out.push({ quad: rectCorners(big, vertical), score: score, rect: nr, vertical: vertical });
    }
    return out;
  }

  /* Affine map of a strip (u along the text, v down, W x H pixels) onto a quad: p = TL + (TR - TL) u/W + (BL - TL) v/H.
     { a, b, c, d, e, f } in canvas setTransform order: x = a u + c v + e, y = b u + d v + f. */
  function quadAffine(q, W, H) {
    return { a: (q[1][0] - q[0][0]) / W, b: (q[1][1] - q[0][1]) / W, c: (q[3][0] - q[0][0]) / H, d: (q[3][1] - q[0][1]) / H, e: q[0][0], f: q[0][1] };
  }
  function invAffine(m) {
    var det = m.a * m.d - m.b * m.c || 1e-9;
    return { a: m.d / det, b: -m.b / det, c: -m.c / det, d: m.a / det, e: (m.c * m.f - m.d * m.e) / det, f: (m.b * m.e - m.a * m.f) / det };
  }
  function applyAffine(m, u, v) { return [m.a * u + m.c * v + m.e, m.b * u + m.d * v + m.f]; }
  /* Strip width for a quad at strip height H (the reader's input height), at least H/2. */
  function stripWidth(q, H) {
    var w = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), h = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]) || 1;
    return Math.max(Math.round(H / 2), Math.round(H * w / h));
  }
  /* Where to cut a strip longer than maxW: the middle of the widest blank run of columns, searched in the middle half of each
     piece that is still too long. profile[x] = ink in column x. -> sorted cut positions. */
  function splitPoints(profile, maxW) {
    var cuts = [];
    (function cut(x0, x1) {
      if (x1 - x0 <= maxW) return;
      var peak = 0, x;
      for (x = x0; x < x1; x++) if (profile[x] > peak) peak = profile[x];
      var blank = peak * 0.04, lo = x0 + Math.max(1, Math.round((x1 - x0) * 0.25)), hi = x1 - Math.max(1, Math.round((x1 - x0) * 0.25));
      lo = Math.max(lo, x1 - maxW); hi = Math.min(hi, x0 + maxW);
      if (lo > hi) { lo = x1 - maxW; hi = x0 + maxW; }
      var best = -1, bestLen = -1, run = 0;
      for (x = lo; x <= hi; x++) {
        if (profile[x] <= blank) { run++; if (run > bestLen) { bestLen = run; best = x - ((run / 2) | 0); } } else run = 0;
      }
      var at = best >= 0 ? best : Math.round((lo + hi) / 2);
      cuts.push(at);
      cut(x0, at); cut(at, x1);
    })(0, profile.length);
    return cuts.sort(function (a, b) { return a - b; });
  }

  /* Recogniser input: BGR, (x/255 - 0.5)/0.5; columns past the strip's width are white (1). Exported for tests; the
     worker has its own copy. */
  function normRec(items, W, H) {
    var n = items.length, plane = H * W, out = new Float32Array(n * 3 * plane).fill(1);
    items.forEach(function (it, k) {
      var base = k * 3 * plane, d = it.data, w = Math.min(it.w, W);
      for (var y = 0; y < H; y++) for (var x = 0; x < w; x++) {
        var p = (y * it.w + x) * 4, o = y * W + x;
        out[base + o] = d[p + 2] / 127.5 - 1; out[base + plane + o] = d[p + 1] / 127.5 - 1; out[base + 2 * plane + o] = d[p] / 127.5 - 1;
      }
    });
    return out;
  }
  /* Best class and its probability per time step of one [T, C] slice at `offset`. A slice whose rows are not
     probabilities (logits) goes through a softmax first. allow (optional, one byte per class, as the worker takes it):
     classes at 0 are never picked, classes at 2 only at a probability of SURE (0.9) or more. */
  function argmaxRows(data, T, C, offset, allow) {
    offset = offset || 0;
    var idx = new Int32Array(T), prob = new Float32Array(T), soft = true, t, c;
    var s0 = 0, neg = false;
    for (c = 0; c < C; c++) { var v0 = data[offset + c]; s0 += v0; if (v0 < 0 || v0 > 1.0001) neg = true; }
    if (neg || Math.abs(s0 - 1) > 0.02) soft = false;
    for (t = 0; t < T; t++) {
      var o = offset + t * C, best = 0, bv = -Infinity;
      var ub = 0, uv = -Infinity;
      for (c = 0; c < C; c++) { var v = data[o + c], a = allow ? allow[c] : 1; if (v > uv) { uv = v; ub = c; } if (v > bv && (a === 1 || (a === 2 && (!soft || v >= SURE)))) { bv = v; best = c; } }
      idx[t] = best;
      if (soft) prob[t] = bv;
      else { var s = 0; for (c = 0; c < C; c++) s += Math.exp(data[o + c] - bv); prob[t] = 1 / s; }
      /* the letter the mask took away left a blank: a negative probability says how sure the reader was of it */
      if (best === 0 && ub !== 0) {
        var up = soft ? uv : 1 / (function () { var z = 0; for (c = 0; c < C; c++) z += Math.exp(data[o + c] - uv); return z; })();
        if (up >= 0.5) prob[t] = -up;
      }
    }
    return { idx: idx, prob: prob };
  }
  /* CTC greedy decode. Class 0 is the blank, 1..dict.length the dictionary, dict.length + 1 the space (use_space_char).
     Keeps, for each character, its first and last time step and its best probability. */
  function ctcDecode(idx, prob, dict) {
    var chars = [], prev = 0, T = idx.length, space = dict.length + 1, lost = 0;
    for (var t = 0; t < T; t++) {
      var k = idx[t];
      if (k !== 0 && k === prev && chars.length && chars[chars.length - 1].t1 === t - 1) {
        var last = chars[chars.length - 1]; last.t1 = t; if (prob[t] > last.p) last.p = prob[t];
      } else if (k !== 0 && k <= space) {
        chars.push({ ch: k === space ? ' ' : dict[k - 1], k: k, t0: t, t1: t, p: prob[t] });
        /* a blank where the mask took a letter away (argmaxRows: a negative probability): this letter carries the doubt */
        if (lost) { chars[chars.length - 1].cap = 1 - lost; lost = 0; }
      } else if (k === 0 && prob[t] < 0) lost = Math.max(lost, -prob[t]);
      prev = k;
    }
    if (lost && chars.length) { var z = chars[chars.length - 1]; z.cap = Math.min(z.cap == null ? 1 : z.cap, 1 - lost); }
    var sum = 0;
    chars.forEach(function (c) { if (c.cap != null) { c.p = Math.min(c.p, c.cap); delete c.cap; } sum += c.p; });
    return { text: chars.map(function (c) { return c.ch; }).join(''), chars: chars, score: chars.length ? sum / chars.length : 0 };
  }
  function ctcGreedy(data, T, C, dict, offset) { var r = argmaxRows(data, T, C, offset); return ctcDecode(r.idx, r.prob, dict); }

  /* PaddleOCR's pred_reverse: the Arabic reader emits visual (left-to-right) order; runs of Latin letters, digits and
     " :*./%+-" keep their order, everything else is reversed, giving reading order. */
  var KEEP_RUN = /[a-zA-Z0-9 :*./%+-]/;
  function reverseRtl(s) {
    var parts = [], cur = '';
    Array.from(s).forEach(function (c) { if (!KEEP_RUN.test(c)) { if (cur) parts.push(cur); parts.push(c); cur = ''; } else cur += c; });
    if (cur) parts.push(cur);
    return parts.reverse().join('');
  }
  var CJK_PUNCT = /[\u3000-\u303f\uff00-\uff0f\uff1a-\uff20\uff3b-\uff40\uff5b-\uff65\u2018-\u201f\u2026\u00b7,.;:!?()\[\]{}"'<>\/\\|]/;
  /* Words from decoded characters with strip x (x0, x1). Spaces split words; with cjk, punctuation closes a word too.
     pad widens each word on both sides (the reader fires near a letter's middle), clamped to [0, maxX]. */
  function wordsFromChars(chars, o) {
    o = o || {};
    var words = [], cur = null, pad = o.pad || 0, maxX = o.maxX == null ? Infinity : o.maxX;
    function close() {
      if (!cur || !cur.chars.length) { cur = null; return; }
      var c = cur.chars, s = 0;
      c.forEach(function (x) { s += x.p; });
      words.push({ text: c.map(function (x) { return x.ch; }).join(''), x0: Math.max(0, c[0].x0 - pad), x1: Math.min(maxX, c[c.length - 1].x1 + pad), p: s / c.length, chars: c });
      cur = null;
    }
    chars.forEach(function (c) {
      if (c.ch === ' ' || /^\s+$/.test(c.ch)) { close(); return; }
      if (!cur) cur = { chars: [] };
      cur.chars.push(c);
      if (o.cjk && CJK_PUNCT.test(c.ch)) close();
    });
    close();
    return words;
  }

  /* Script of a text by code point share. */
  var SCRIPTS = [
    ['Latin', /[A-Za-z\u00c0-\u024f\u1e00-\u1eff]/], ['Han', /[\u3400-\u9fff\uf900-\ufaff]/], ['Japanese', /[\u3040-\u30ff\u31f0-\u31ff]/],
    ['Hangul', /[\uac00-\ud7af\u1100-\u11ff\u3130-\u318f]/], ['Arabic', /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]/],
    ['Hebrew', /[\u0590-\u05ff]/], ['Devanagari', /[\u0900-\u097f]/], ['Bengali', /[\u0980-\u09ff]/], ['Gurmukhi', /[\u0a00-\u0a7f]/],
    ['Gujarati', /[\u0a80-\u0aff]/], ['Oriya', /[\u0b00-\u0b7f]/], ['Tamil', /[\u0b80-\u0bff]/], ['Telugu', /[\u0c00-\u0c7f]/],
    ['Kannada', /[\u0c80-\u0cff]/], ['Malayalam', /[\u0d00-\u0d7f]/], ['Sinhala', /[\u0d80-\u0dff]/], ['Thai', /[\u0e00-\u0e7f]/],
    ['Cyrillic', /[\u0400-\u04ff]/], ['Greek', /[\u0370-\u03ff]/], ['Georgian', /[\u10a0-\u10ff]/], ['Armenian', /[\u0530-\u058f]/], ['Ethiopic', /[\u1200-\u137f]/]
  ];
  function scriptCounts(text) {
    var counts = {};
    Array.from(text || '').forEach(function (c) { for (var i = 0; i < SCRIPTS.length; i++) if (SCRIPTS[i][1].test(c)) { counts[SCRIPTS[i][0]] = (counts[SCRIPTS[i][0]] || 0) + 1; break; } });
    return counts;
  }
  function scriptOf(text) {
    var counts = scriptCounts(text), best = 'Common', n = 0;
    Object.keys(counts).forEach(function (k) { if (counts[k] > n) { n = counts[k]; best = k; } });
    /* Japanese text mixes kana and kanji: any kana makes it Japanese */
    if (best === 'Han' && counts.Japanese) best = 'Japanese';
    return best;
  }
  var RTL_SCRIPT = { Arabic: 1, Hebrew: 1 }, CJK_LINE = { Han: 1, Japanese: 1 };

  /* ---------- which letters the shared reader may write ----------
     PP-OCRv6 has one 18,708-entry alphabet for every language it reads, so a smudge, a photo edge or a word cut off at
     the edge of the picture can come back as a Chinese character, and a plain letter as an accented one ("Šaturday").
     When the v6 reader reads for the languages picked, it only picks from (allowMask):
       - basic Latin letters, digits, and the punctuation and symbols of ASCII, Latin-1 and the general punctuation,
         currency, letter-like, arrow, maths, enclosed, box and dingbat blocks (bullets, stars, dashes, quotes);
       - Latin-1's accented letters (À to ÿ) always, and each picked language's own accented letters (LATIN_EXTRA,
         both cases) beyond those;
       - the Greek alphabet and super/subscripts always (science and maths), every Greek letter form when Greek is
         picked; Chinese characters, kana, CJK punctuation and full-width forms when Chinese or Japanese is picked
         (then every Latin accented letter too: those pages quote names in any language).
     Readers of one script (v5 Devanagari, Korean, Arabic) have their own small alphabets and are not limited. */
  var LATIN_EXTRA = {
    eng: 'éèêëàâçïîôöüñÉ', spa: 'áéíóúüñ¿¡', por: 'áâãàçéêíóôõúü', fra: 'àâæçéèêëîïôœùûüÿ', deu: 'äöüßẞé', ita: 'àèéìíîòóùú',
    nld: 'áéëïóöüĳ', cat: 'àçèéíïòóúü·', dan: 'æøåéó', nor: 'æøåéóò', swe: 'åäöéü', fin: 'åäöšž', isl: 'áéíóúýþæöð',
    pol: 'ąćęłńóśźż', ces: 'áčďéěíňóřšťúůýž', slk: 'áäčďéíĺľňóôŕšťúýž', slv: 'čšžćđ', hrv: 'čćđšž', bos: 'čćđšž',
    hun: 'áéíóöőúüű', ron: 'ăâîșşțţ', tur: 'çğıİöşüâî', est: 'äöõüšž', lav: 'āčēģīķļņšūž', lit: 'ąčęėįšųūž', ind: 'é',
    msa: 'é', tgl: 'ñ', swa: '', afr: 'êëéèîïôûáóúýŉ', sqi: 'çë', eus: 'ñ', glg: 'áéíóúñü', gle: 'áéíóú',
    cym: 'âêîôûŵŷäëïöüáéíóúàèìòù', mlt: 'ċġħżàèìòù', lat: 'āēīōūȳăĕĭŏŭæœ', ell: ''
  };
  var COMMON_CH = /[ -~ -¿×÷‐-⁞₠-₿℀-⅏←-⇿∀-⋿①-⓿─-➿]/;
  /* every reading may write Latin-1's letters (names in the news: Sánchez, São Paulo, Søren), Greek letters and
     super/subscripts (CO₂, 10⁻⁶, α = 0.05); the stray letters came from Latin Extended and Han */
  var LATIN1_CH = /[À-ÿ]/, SCI_CH = /[Α-Ωα-ω⁰-₟]/;
  var GREEK_CH = /[Ͱ-Ͽἀ-῿]/, CJK_CH = /[　-ヿㇰ-ㇿ㐀-䶿一-鿿豈-﫿＀-￯]/;
  var ANY_LATIN = /[À-ɏḀ-ỿ]/;
  /* -> a test (ch) => 1 (allowed), 2 (allowed when the reader is sure of it: SURE) or false, for the language ids picked */
  function allowedChars(langs) {
    var extra = {}, greek = false, cjk = false;
    langList(langs).forEach(function (id) {
      var r = routeInfo(id);
      if (r.cjk) cjk = true;
      if (r.script === 'Greek') greek = true;
      Array.from(LATIN_EXTRA[id] || '').forEach(function (c) { extra[c] = 1; extra[c.toUpperCase()] = 1; });
    });
    /* English keeps lower-case loanword accents only, É aside */
    if (langList(langs).every(function (id) { return id === 'eng'; })) { extra = {}; Array.from(LATIN_EXTRA.eng).forEach(function (c) { extra[c] = 1; }); }
    else Array.from(LATIN_EXTRA.eng).forEach(function (c) { extra[c] = 1; });
    return function (ch) {
      if (!ch) return false;
      if (COMMON_CH.test(ch) || extra[ch]) return 1;
      if (greek && GREEK_CH.test(ch)) return 1;
      if (cjk && (CJK_CH.test(ch) || ANY_LATIN.test(ch))) return 1;
      /* letters of other languages in a name or a formula: only when the reader is sure (a faint mark over an I or an o
         is not an accent: "Ímaginary" at 0.53, "Reltón" at 0.82 on the person's pages) */
      if (LATIN1_CH.test(ch) || SCI_CH.test(ch)) return 2;
      return false;
    };
  }
  /* One byte per class of a reader with dictionary `dict` (1 allowed, 2 only at a probability of SURE or more, 0 never):
     class 0 (blank) and the space (dict.length + 1) always. */
  var SURE = 0.9;
  var maskCache = {};
  function allowMask(dict, langs, key) {
    var k = key ? key + '|' + langList(langs).join('+') : null;
    if (k && maskCache[k]) return maskCache[k];
    var test = allowedChars(langs), m = new Uint8Array(dict.length + 2);
    m[0] = 1; m[dict.length + 1] = 1;
    for (var i = 0; i < dict.length; i++) m[i + 1] = test(dict[i]) || 0;
    if (k) maskCache[k] = m;
    return m;
  }

  /* ---------- digits read as letters ----------
     Inside a number the reader sometimes writes o for 0 or l for 1 ("199o", "'8os"). In a token (between spaces, without
     its surrounding punctuation) made of digits and o, O, l, I, with at least as many digits as such letters and a digit
     first or last, o and O become 0 when the token has 3 digits or more, between two digits, or after a digit when the
     token has 2 digits or is a decade (a decade's s may follow: "80s"); l and I become 1 between two digits. Letters
     elsewhere are left alone: 10l (litres), 1o (Portuguese 1st), O2, O3 and a cell O12. chars: [{ ch }] changed in
     place. */
  var EDGE_PUNCT = /^['"‘’“”([{<,.;:!?)\]}>]$/;
  function fixDigits(chars) {
    var i = 0;
    while (i < chars.length) {
      if (chars[i].ch === ' ') { i++; continue; }
      var j = i;
      while (j < chars.length && chars[j].ch !== ' ') j++;
      var a = i, b = j;
      while (a < b && EDGE_PUNCT.test(chars[a].ch)) a++;
      while (b > a && EDGE_PUNCT.test(chars[b - 1].ch)) b--;
      var end = b;
      if (end - a >= 2 && chars[end - 1].ch === 's') end--;
      var core = chars.slice(a, end).map(function (c) { return c.ch; }).join('');
      var decade = end < b;
      /* a capital O then digits only is a name or a formula (O2, O3, a cell O12) */
      if (core.length >= 2 && /^[\doOlI]+$/.test(core) && /[oOlI]/.test(core) && !/^O\d+$/.test(core)) {
        var dg = core.replace(/\D/g, '').length;
        if (dg >= core.length - dg && (/^\d/.test(core) || /\d$/.test(core))) {
          for (var k = a; k < end; k++) {
            var c = chars[k].ch, pd = k > a && /^\d$/.test(chars[k - 1].ch), nd = k < end - 1 && /^[\doO]$/.test(chars[k + 1].ch);
            if (c === 'o' || c === 'O') { if (dg >= 3 || (pd && nd) || (pd && (dg >= 2 || decade))) chars[k].ch = '0'; }
            else if ((c === 'l' || c === 'I') && pd && nd) chars[k].ch = '1';
          }
        }
      }
      i = j;
    }
    return chars;
  }

  function calibrate(engine, s) { var c = CAL[engine] || CAL.paddle; return Math.max(0, Math.min(1, c.a * s + c.b)); }

  /* Page skew by projection profile (the same method as le-pdf-ocr.js): the angle, degrees in canvas convention, at which
     ink rows are sharpest. g: grey values, w x h. */
  function estimateSkew(g, w, h) {
    var f = Math.max(1, Math.floor(Math.max(w, h) / 900)), xs = [], ys = [], x, y, cx = w / 2, cy = h / 2;
    for (y = 0; y < h; y += f) for (x = 0; x < w; x += f) if (g[y * w + x] < 140) { xs.push((x - cx) / f); ys.push((y - cy) / f); }
    var n = xs.length;
    if (n < 200) return 0;
    var step = Math.max(1, Math.floor(n / 60000)), span = Math.ceil(Math.hypot(w, h) / f) + 4, bins = new Uint32Array(span * 2);
    function score(deg) {
      var a = deg * Math.PI / 180, sn = Math.sin(a), cs = Math.cos(a), i, sc = 0;
      bins.fill(0);
      for (i = 0; i < n; i += step) bins[Math.round(xs[i] * sn + ys[i] * cs) + span]++;
      for (i = 0; i < bins.length; i++) sc += bins[i] * bins[i];
      return sc;
    }
    var s0 = score(0), best = 0, bs = s0, d, sc;
    for (d = -8; d <= 8; d += 0.5) { sc = score(d); if (sc > bs) { bs = sc; best = d; } }
    var c0 = best;
    for (d = c0 - 0.5; d <= c0 + 0.5; d += 0.1) { sc = score(d); if (sc > bs) { bs = sc; best = d; } }
    return bs > s0 * 1.03 && Math.abs(best) >= 0.2 ? +best.toFixed(2) : 0;
  }
  function greyOf(rgba, n) { var g = new Uint8ClampedArray(n); for (var i = 0, p = 0; i < n; i++, p += 4) g[i] = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8; return g; }
  /* Shadow flattening for phone photos: the paper level (85th percentile on a coarse grid, max-then-mean smoothed) divides
     each colour channel, only when the paper level varies by more than `range` across the page. In place on RGBA. */
  function flattenShading(rgba, w, h, range) {
    var n = w * h, g = greyOf(rgba, n), cell = Math.max(12, Math.round(Math.max(w, h) / 60)), gw = Math.ceil(w / cell), gh = Math.ceil(h / cell);
    var bg = new Float32Array(gw * gh), hist = new Uint32Array(256), cx, cy, x, y, k;
    for (cy = 0; cy < gh; cy++) for (cx = 0; cx < gw; cx++) {
      hist.fill(0);
      var x0 = cx * cell, y0 = cy * cell, x1 = Math.min(w, x0 + cell), y1 = Math.min(h, y0 + cell), cnt = 0, acc = 0;
      for (y = y0; y < y1; y++) for (x = x0; x < x1; x++) { hist[g[y * w + x]]++; cnt++; }
      for (k = 0; k < 256; k++) { acc += hist[k]; if (acc >= cnt * 0.85) break; }
      bg[cy * gw + cx] = k;
    }
    var tmp = new Float32Array(gw * gh);
    for (var pass = 0; pass < 2; pass++) {
      for (cy = 0; cy < gh; cy++) for (cx = 0; cx < gw; cx++) { var m = 0; for (y = Math.max(0, cy - 1); y <= Math.min(gh - 1, cy + 1); y++) for (x = Math.max(0, cx - 1); x <= Math.min(gw - 1, cx + 1); x++) m = Math.max(m, bg[y * gw + x]); tmp[cy * gw + cx] = m; }
      for (cy = 0; cy < gh; cy++) for (cx = 0; cx < gw; cx++) { var s = 0, q = 0; for (y = Math.max(0, cy - 1); y <= Math.min(gh - 1, cy + 1); y++) for (x = Math.max(0, cx - 1); x <= Math.min(gw - 1, cx + 1); x++) { s += tmp[y * gw + x]; q++; } bg[cy * gw + cx] = s / q; }
    }
    var lo = 255, hi = 0;
    for (k = 0; k < bg.length; k++) { if (bg[k] < lo) lo = bg[k]; if (bg[k] > hi) hi = bg[k]; }
    if (hi - lo <= (range == null ? 40 : range)) return { flattened: false, range: hi - lo };
    for (y = 0; y < h; y++) {
      var fy = Math.min(gh - 1, Math.max(0, (y + 0.5) / cell - 0.5)), iy = Math.floor(fy), ty = fy - iy, iy2 = Math.min(gh - 1, iy + 1);
      for (x = 0; x < w; x++) {
        var fx = Math.min(gw - 1, Math.max(0, (x + 0.5) / cell - 0.5)), ix = Math.floor(fx), tx = fx - ix, ix2 = Math.min(gw - 1, ix + 1);
        var b = (bg[iy * gw + ix] * (1 - tx) + bg[iy * gw + ix2] * tx) * (1 - ty) + (bg[iy2 * gw + ix] * (1 - tx) + bg[iy2 * gw + ix2] * tx) * ty;
        var f = 245 / Math.max(40, b), p = (y * w + x) * 4;
        rgba[p] = Math.min(255, rgba[p] * f); rgba[p + 1] = Math.min(255, rgba[p + 1] * f); rgba[p + 2] = Math.min(255, rgba[p + 2] * f);
      }
    }
    return { flattened: true, range: hi - lo };
  }
  /* A line strip cleaned for Tesseract: grey, divided by a max-filtered background (radius ~0.6 x height), then the darkest
     1% to black and the 92nd percentile to white. In place on RGBA. */
  function cleanLine(rgba, w, h) {
    var n = w * h, g = greyOf(rgba, n), r = Math.max(2, Math.round(h * 0.6)), tmp = new Uint8ClampedArray(n), bg = new Uint8ClampedArray(n), x, y, k;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) { var m = 0, a = Math.max(0, x - r), b = Math.min(w - 1, x + r); for (k = a; k <= b; k++) if (g[y * w + k] > m) m = g[y * w + k]; tmp[y * w + x] = m; }
    for (x = 0; x < w; x++) for (y = 0; y < h; y++) { var mm = 0, a2 = Math.max(0, y - r), b2 = Math.min(h - 1, y + r); for (k = a2; k <= b2; k++) if (tmp[k * w + x] > mm) mm = tmp[k * w + x]; bg[y * w + x] = mm; }
    var hist = new Uint32Array(256), v = new Uint8ClampedArray(n);
    for (k = 0; k < n; k++) { v[k] = g[k] * 255 / Math.max(24, bg[k]); hist[v[k]]++; }
    var acc = 0, lo = 0, hi = 255;
    for (k = 0; k < 256; k++) { acc += hist[k]; if (acc >= n * 0.01) { lo = k; break; } }
    acc = 0;
    for (k = 0; k < 256; k++) { acc += hist[k]; if (acc >= n * 0.92) { hi = k; break; } }
    if (hi - lo < 40) { lo = Math.max(0, hi - 120); }
    for (k = 0; k < n; k++) { var o = (v[k] - lo) * 255 / Math.max(1, hi - lo); o = o < 0 ? 0 : o > 255 ? 255 : o; rgba[k * 4] = rgba[k * 4 + 1] = rgba[k * 4 + 2] = o; rgba[k * 4 + 3] = 255; }
    return rgba;
  }

  /* ---------- ink inside a line strip ----------
     pieces: [{ off, W, g (grey, W x H) }] side by side make a strip W wide. The ink threshold sits halfway between the
     3rd and 80th grey percentiles; the text band is the run of rows around the busiest row (a neighbour line's
     descenders or ascenders, cut in by the unclipped box, are left out). Table rules are not ink: a row inked across
     nine tenths of the strip, and a column inked through most of the rows outside the band (letters stay inside it).
     -> null on a blank strip. */
  function stripInk(pieces, W, H) {
    var hist = new Uint32Array(256), n = 0, i, k;
    pieces.forEach(function (p) { for (var j = 0; j < p.g.length; j++) hist[p.g[j]]++; n += p.g.length; });
    var pct = function (f) { var a = 0; for (var q = 0; q < 256; q++) { a += hist[q]; if (a >= n * f) return q; } return 255; };
    /* Light text on a dark band (white on navy, say): the background is the bulk of the strip, so when the median sits
       nearer the dark end than the light end, the strip is read as its negative (benchmark B: without this, every gap
       between letters looked like a space). */
    var p3 = pct(0.03), p50 = pct(0.5), p97 = pct(0.97);
    if (p97 - p3 >= 40 && p50 - p3 < p97 - p50) {
      pieces = pieces.map(function (p) { var g = new Uint8Array(p.g.length); for (var j = 0; j < g.length; j++) g[j] = 255 - p.g[j]; return { off: p.off, W: p.W, g: g }; });
      var flip = new Uint32Array(256);
      for (k = 0; k < 256; k++) flip[255 - k] = hist[k];
      hist = flip;
    }
    var acc = 0, lo = 0, hi = 255;
    for (k = 0; k < 256; k++) { acc += hist[k]; if (acc >= n * 0.03) { lo = k; break; } }
    acc = 0;
    for (k = 0; k < 256; k++) { acc += hist[k]; if (acc >= n * 0.8) { hi = k; break; } }
    if (hi - lo < 40) return null;
    var thr = (lo + hi) / 2, row = new Uint32Array(H), skipRow = new Uint8Array(H);
    pieces.forEach(function (p) { for (var y = 0; y < H; y++) for (var x = 0; x < p.W; x++) if (p.g[y * p.W + x] < thr) row[y]++; });
    for (i = 0; i < H; i++) if (row[i] >= 0.9 * W) { skipRow[i] = 1; row[i] = 0; }
    var max, at, floor, top, bottom, tries = 0;
    for (;;) {
      max = 0; at = 0;
      for (i = 0; i < H; i++) if (row[i] > max) { max = row[i]; at = i; }
      if (!max) return null;
      floor = Math.max(1, max * 0.03); top = at; bottom = at;
      while (top > 0 && row[top - 1] >= floor) top--;
      while (bottom < H - 1 && row[bottom + 1] >= floor) bottom++;
      /* A band a few rows thin, inked along a third of the strip, is a table rule under part of a cell (benchmark B:
         taken for the text band, it made every gap between letters a space). Text is never that thin in a 48 px strip. */
      if (tries++ < 3 && bottom - top + 1 <= Math.max(3, Math.round(H * 0.1)) && max >= 0.3 * W) { for (i = top; i <= bottom; i++) { skipRow[i] = 1; row[i] = 0; } continue; }
      break;
    }
    var base = bottom + 1;
    for (i = bottom; i >= top; i--) if (row[i] >= max * 0.35) { base = i + 1; break; }
    var col = new Uint16Array(W), outside = new Uint16Array(W), nOut = 0;
    for (i = 0; i < H; i++) if ((i < top || i > bottom) && !skipRow[i]) nOut++;
    pieces.forEach(function (p) {
      for (var y = 0; y < H; y++) {
        if (skipRow[y]) continue;
        var inBand = y >= top && y <= bottom;
        for (var x = 0; x < p.W; x++) if (p.g[y * p.W + x] < thr) { if (inBand) col[p.off + x]++; else outside[p.off + x]++; }
      }
    });
    if (nOut >= 4) for (i = 0; i < W; i++) if (outside[i] >= 0.8 * nOut) col[i] = 0;
    return { thr: thr, row: row, col: col, skipRow: skipRow, top: top, bottom: bottom + 1, base: base, pieces: pieces, W: W, H: H };
  }
  /* The ink rectangle between strip columns u0 and u1 (inside the text band). -> { u0, u1, v0, v1 } or null */
  function inkRect(ink, u0, u1) {
    var a = Math.max(0, Math.floor(u0)), b = Math.min(ink.W, Math.ceil(u1)), c0 = -1, c1 = -1, u;
    for (u = a; u < b; u++) if (ink.col[u] > 0) { if (c0 < 0) c0 = u; c1 = u; }
    if (c0 < 0) return null;
    var v0 = ink.H, v1 = -1;
    ink.pieces.forEach(function (p) {
      var x0 = Math.max(c0, p.off) - p.off, x1 = Math.min(c1 + 1, p.off + p.W) - p.off;
      for (var y = ink.top; y < ink.bottom; y++) {
        if (ink.skipRow && ink.skipRow[y]) continue;
        for (var x = x0; x < x1; x++) if (ink.col[p.off + x] && p.g[y * p.W + x] < ink.thr) { if (y < v0) v0 = y; if (y > v1) v1 = y; }
      }
    });
    return v1 < 0 ? null : { u0: c0, u1: c1 + 1, v0: v0, v1: v1 + 1 };
  }
  /* The readers sometimes drop a space (between digit groups, after a full stop): where two letters have a blank run of at
     least minRun columns between their centres, a space goes in. */
  /* The longest blank run of columns between two letters' centres. -> { run, at } */
  function blankRun(a, b, col) {
    var u0 = Math.round((a.x0 + a.x1) / 2), u1 = Math.round((b.x0 + b.x1) / 2), run = 0, best = 0, at = -1;
    for (var u = Math.max(0, u0); u <= u1 && u < col.length; u++) { if (!col[u]) { run++; if (run > best) { best = run; at = u - (run >> 1); } } else run = 0; }
    return { run: best, at: at };
  }
  /* Blank runs at the spaces the reader did write, each divided by the line's ascender height (base - top). */
  function spaceRatios(chars, ink) {
    var out = [], h = Math.max(1, ink.base - ink.top);
    for (var i = 1; i < chars.length - 1; i++) {
      if (chars[i].ch !== ' ' || chars[i - 1].ch === ' ' || chars[i + 1].ch === ' ') continue;
      var r = blankRun(chars[i - 1], chars[i + 1], ink.col).run;
      if (r > 0) out.push(r / h);
    }
    return out;
  }
  /* Blank runs between two letters the reader wrote side by side (no space), each divided by the ascender height. The
     line's last pair is left out: the reader places a line's last letter late. */
  function letterRatios(chars, ink) {
    var out = [], h = Math.max(1, ink.base - ink.top);
    for (var i = 1; i < chars.length - 1; i++) {
      var a = chars[i - 1], b = chars[i];
      if (LETTER.test(a.ch) && LETTER.test(b.ch)) out.push(blankRun(a, b, ink.col).run / h);
    }
    return out;
  }
  var NO_SPACE_BEFORE = /^[,.;:!?%)\]}'"\u2019\u201d\u3001\u3002\u0964\u0965]$/, NO_SPACE_AFTER = /^[(\[{$#@'"\u2018\u201c\u00a3\u20ac]$/;
  /* tokens that are links, paths, e-mail addresses or code names: a slash, =, @, or a full stop before a small letter */
  var CODE_TOKEN = /[\/=@\\]|\.[a-z]/, PUNCT_RUN = 0.3;
  var MARK = /^\p{M}/u, DIGIT = /^\d$/, QUOTE = /^['"\u2018\u2019\u201c\u201d]$/, CLAUSE = /^[,;?!]$/, STOP = /^[.,;:?!]$/, UPPER = /^\p{Lu}$/u, LOWER = /^\p{Ll}$/u;
  /* The readers sometimes drop a space (between digit groups, after a full stop): where two letters have a blank run of at
     least minRun columns between their centres, a space goes in; never before closing punctuation, after opening
     punctuation or before a combining mark (a vowel sign or an anusvara sits apart from its letter). Between two digits
     the bar is digitRun: a narrow figure such as 1 leaves a wide blank inside a number. o (optional):
       endRun   the bar before the line's last character: the reader places a line's last letter late, so the blank before
                it looks wide ("stil l"); a word space there is rarely dropped, so the bar is a full space.
       punct    spaces after punctuation, for languages that write them (the Latin-script ones): a comma, semicolon,
                question or exclamation mark straight before a letter, and a full stop after a word of two or more small
                letters before a capital ("you?A", "end.The"), get a space when a blank of at least 0.3 x minRun
                separates them (the gaps between a word's letters are narrower), unless the word looks like a link,
                path or code (a slash, =, @, a full stop before a small letter, an unclosed bracket). Punctuation then
                a quote then a letter ("more,'right", "wear,"he") gets one space, on the wider side of the quote (an
                opening quote takes it before, a closing quote after). Never between digits, and never after a full stop
                that follows a capital or a single letter (A.I.F., J. H.). */
  function addSpaces(chars, col, minRun, digitRun, o) {
    o = o || {};
    var out = [], last = chars.length - 1, sp = function (b) { return { ch: ' ', p: 1, x0: b.at, x1: b.at, added: true }; };
    while (last >= 0 && chars[last].ch === ' ') last--;
    /* after punctuation the blank must be a real one (wider than the gap between two letters of a word), and never
       inside a link, a path, a file or code name or a formula (watch?v=, java.util.List, f(a,b)) */
    var punctRun = Math.max(2, PUNCT_RUN * minRun);
    var codeLike = function (idx) {
      var w = '', k;
      for (k = out.length - 1; k >= 0 && out[k].ch !== ' '; k--) w = out[k].ch + w;
      for (k = idx; k < chars.length && chars[k].ch !== ' '; k++) w += chars[k].ch;
      return CODE_TOKEN.test(w) || (w.split('(').length > w.split(')').length);
    };
    chars.forEach(function (c, idx) {
      var prev = out[out.length - 1], before = out[out.length - 2];
      if (prev && prev.ch !== ' ' && c.ch !== ' ' && !MARK.test(c.ch)) {
        var b = blankRun(prev, c, col);
        if (o.punct && LETTER.test(c.ch) && (CLAUSE.test(prev.ch) || (prev.ch === '.' && UPPER.test(c.ch) && before && LOWER.test(before.ch) && out[out.length - 3] && LOWER.test(out[out.length - 3].ch)))) {
          if (b.run >= punctRun && !codeLike(idx)) out.push(sp(b));
        } else if (o.punct && LETTER.test(c.ch) && QUOTE.test(prev.ch) && before && STOP.test(before.ch)) {
          /* the wider blank of the two sides of the quote takes the space, when one is a real blank (not Inc.'s) */
          var a = blankRun(before, prev, col);
          if (Math.max(a.run, b.run) >= punctRun && !codeLike(idx)) { if (a.run > b.run) out.splice(out.length - 1, 0, sp(a)); else out.push(sp(b)); }
        } else if (!NO_SPACE_BEFORE.test(c.ch) && !NO_SPACE_AFTER.test(prev.ch)) {
          /* a decimal point or comma between digits counts as inside the number (16.16: the point and a narrow 1 leave a
             wide blank; benchmark B) */
          var inNum = DIGIT.test(c.ch) && (DIGIT.test(prev.ch) || (/^[.,]$/.test(prev.ch) && before && DIGIT.test(before.ch)));
          var need = inNum ? Math.max(minRun, digitRun || 0) : minRun;
          if (idx === last && o.endRun) need = Math.max(need, o.endRun);
          if (b.run >= need) out.push(sp(b));
        }
      }
      out.push(c);
    });
    return out;
  }

  /* ---------- reading order ---------- */
  function median(a) { if (!a.length) return 0; var s = a.slice().sort(function (x, y) { return x - y; }); return s[s.length >> 1]; }
  /* Merged intervals of [lo, hi] -> groups of ids, in increasing order, separated by gaps of at least `gap`. */
  function splitByGaps(ids, lo, hi, gap) {
    var s = ids.slice().sort(function (a, b) { return lo(a) - lo(b); }), groups = [], cur = null, end = -Infinity;
    s.forEach(function (i) {
      if (cur && lo(i) - end >= gap) { groups.push(cur); cur = null; }
      if (!cur) { cur = []; end = -Infinity; }
      cur.push(i); end = Math.max(end, hi(i));
    });
    if (cur) groups.push(cur);
    return groups;
  }
  /* Rows of a block: lines whose vertical centres fall inside each other's height; rows top to bottom, each row left to
     right (right to left when rtl). */
  function orderRows(boxes, ids, rtl) {
    var s = ids.slice().sort(function (a, b) { return (boxes[a].y0 + boxes[a].y1) - (boxes[b].y0 + boxes[b].y1); }), rows = [];
    s.forEach(function (i) {
      var b = boxes[i], c = (b.y0 + b.y1) / 2, row = rows[rows.length - 1];
      if (row) {
        var rb = row.box, rc = (rb.y0 + rb.y1) / 2;
        if ((c > rb.y0 && c < rb.y1) || (rc > b.y0 && rc < b.y1)) { row.ids.push(i); row.box = { y0: Math.min(rb.y0, b.y0), y1: Math.max(rb.y1, b.y1) }; return; }
      }
      rows.push({ ids: [i], box: { y0: b.y0, y1: b.y1 } });
    });
    var out = [];
    rows.forEach(function (r) { r.ids.sort(function (a, b) { return rtl ? boxes[b].x1 - boxes[a].x1 : boxes[a].x0 - boxes[b].x0; }); out.push.apply(out, r.ids); });
    return out;
  }
  /* Recursive XY-cut on line boxes { x0, y0, x1, y1, rtl?, words? } -> blocks [{ bbox, lines:[index], dir }] in reading
     order (words: how many words the line has, when known).
     Gutters: gaps in the projection of the region's line boxes onto x, at least `gutter` x the median line height wide
     (newspaper gutters are narrow: under one line height). Groups split by gutters are text columns, read one after the
     other, unless they look like a table (tableLike). Bands: the region split at horizontal gaps of at least `para` x the
     median height.
     When a region has both, the columns win while every band agrees with them: a band that has lines on both sides of a
     gutter must have that gutter itself (two columns whose paragraphs end on the same row keep reading column by column).
     A band that disagrees (a page header with pieces left and right, a caption or a headline across the columns) is cut
     off first. With neither, the region is cut at the first small gap where the part above and the part below differ in
     having columns (a heading over two columns, or the reverse). */
  function xyCut(boxes, o) {
    o = o || {};
    var all = boxes.map(function (b, i) { return i; });
    if (!all.length) return [];
    var medH = o.medH || median(boxes.map(function (b) { return b.y1 - b.y0; })) || 1;
    var gutter = (o.gutter == null ? 0.5 : o.gutter) * medH, para = (o.para == null ? 0.9 : o.para) * medH;
    var X0 = function (i) { return boxes[i].x0; }, X1 = function (i) { return boxes[i].x1; }, Y0 = function (i) { return boxes[i].y0; }, Y1 = function (i) { return boxes[i].y1; };
    var rtlOf = function (ids) { var n = 0; ids.forEach(function (i) { if (boxes[i].rtl) n++; }); return n * 2 > ids.length; };
    /* A line of running text: 4 words or more, or (word count unknown, as for Chinese and Japanese lines, whose words
       split only at punctuation) at least 8 line heights long. Table cells, form labels, photo credits and page-header
       pieces are short. */
    var long = function (i) { var b = boxes[i]; return b.words != null ? b.words >= 4 || X1(i) - X0(i) >= 12 * medH : X1(i) - X0(i) >= 8 * medH; };
    /* A table or a form also has gutters, but its cells are short and sit on shared rows: read it row by row. Text columns
       whose baselines line up also share rows, so rows alone do not make a table: most of its lines must be short too. */
    var tableLike = function (g) {
      var lines = 0, short = 0, gid = {}, ids = [];
      g.forEach(function (grp, gi) { grp.forEach(function (i) { gid[i] = gi; ids.push(i); lines++; if (!long(i)) short++; }); });
      if (short < 0.5 * lines) return false;
      ids.sort(function (a, b) { return Y0(a) - Y0(b); });
      var paired = 0;
      ids.forEach(function (i, k) {
        var hit = false;
        for (var m = k - 1; m >= 0 && !hit; m--) { var j = ids[m]; if (Y0(i) - Y0(j) > 4 * medH) break; if (gid[j] !== gid[i] && Math.min(Y1(i), Y1(j)) - Math.max(Y0(i), Y0(j)) >= 0.5 * Math.min(Y1(i) - Y0(i), Y1(j) - Y0(j))) hit = true; }
        for (m = k + 1; m < ids.length && !hit; m++) { j = ids[m]; if (Y0(j) > Y1(i)) break; if (gid[j] !== gid[i] && Math.min(Y1(i), Y1(j)) - Math.max(Y0(i), Y0(j)) >= 0.5 * Math.min(Y1(i) - Y0(i), Y1(j) - Y0(j))) hit = true; }
        if (hit) paired++;
      });
      return paired >= 0.6 * lines;
    };
    var rowOv = function (i, j) { return Math.min(Y1(i), Y1(j)) - Math.max(Y0(i), Y0(j)) >= 0.5 * Math.min(Y1(i) - Y0(i), Y1(j) - Y0(j)); };
    /* A column of short items, each on the first row of a stack of lines in the column beside it: list numbers or
       bullets with their hanging-indented text, the terms of a definition list, the labels of a form whose values wrap.
       Every item shares a row with a line of the neighbour, and the neighbour has lines of its own between most pairs of
       items (a narrow sidebar of credits beside a column shares every row instead). Such a pair of groups is one block,
       read row by row: the item, then its stack. */
    var anchored = function (a, n) {
      if (!a.length || n.length < 2 || !a.every(function (i) { return !long(i); })) return false;
      var paired = {}, ok = a.every(function (i) {
        var hit = false;
        n.forEach(function (j) { if (rowOv(i, j)) { paired[j] = 1; hit = true; } });
        return hit;
      });
      if (!ok) return false;
      var ys = a.slice().sort(function (x, y) { return Y0(x) - Y0(y); }), apart = 0;
      for (var k = 1; k < ys.length; k++) {
        var top = Y1(ys[k - 1]), bot = Y0(ys[k]);
        if (n.some(function (j) { return !paired[j] && Y0(j) >= top - 0.25 * medH && Y1(j) <= bot + 0.25 * medH; })) apart++;
      }
      return apart * 2 >= ys.length - 1;
    };
    /* -> { groups, gaps:[[x0, x1]] } or null */
    var cols = function (ids) {
      var g = splitByGaps(ids, X0, X1, gutter);
      for (var k = 0; k + 1 < g.length; k++) {
        if (anchored(g[k], g[k + 1]) || anchored(g[k + 1], g[k])) { g.splice(k, 2, g[k].concat(g[k + 1])); k--; }
      }
      if (g.length < 2 || tableLike(g)) return null;
      var gaps = [];
      for (var k = 1; k < g.length; k++) gaps.push([Math.max.apply(null, g[k - 1].map(X1)), Math.min.apply(null, g[k].map(X0))]);
      return { groups: g, gaps: gaps };
    };
    /* Does a band agree with the columns? Every gutter it has lines on both sides of is one of its own gutters. */
    var agrees = function (band, c) {
      var own = null, ownDone = false;
      return c.gaps.every(function (gp) {
        var mid = (gp[0] + gp[1]) / 2, left = false, right = false;
        band.forEach(function (i) { if (X1(i) <= mid) left = true; else if (X0(i) >= mid) right = true; });
        if (!left || !right) return true;
        if (!ownDone) { own = cols(band); ownDone = true; }
        return !!own && own.gaps.some(function (og) { return og[0] < gp[1] && og[1] > gp[0]; });
      });
    };
    /* A change of layout at a small gap (a heading over two columns, a caption under them): of the row gaps where one
       side has columns and the other has not, the one that leaves the most lines on the columns side. -> [up, down] or
       null (also when the region has columns of its own) */
    var layoutCut = function (ids) {
      if (cols(ids)) return null;
      var rows = splitByGaps(ids, Y0, Y1, 0.0001), best = -1, bestN = -1;
      for (var j = 1; j < rows.length; j++) {
        var up = [].concat.apply([], rows.slice(0, j)), dn = [].concat.apply([], rows.slice(j)), cuP = !!cols(up), cdN = !!cols(dn);
        if (cuP !== cdN) { var n = cuP ? up.length : dn.length; if (n > bestN) { bestN = n; best = j; } }
      }
      return best > 0 ? [[].concat.apply([], rows.slice(0, best)), [].concat.apply([], rows.slice(best))] : null;
    };
    var blocks = [];
    function leaf(ids) {
      var rtl = rtlOf(ids), order = orderRows(boxes, ids, rtl), bb = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
      ids.forEach(function (i) { var b = boxes[i]; bb.x0 = Math.min(bb.x0, b.x0); bb.y0 = Math.min(bb.y0, b.y0); bb.x1 = Math.max(bb.x1, b.x1); bb.y1 = Math.max(bb.y1, b.y1); });
      blocks.push({ bbox: bb, lines: order, dir: rtl ? 'rtl' : 'ltr' });
    }
    (function cut(ids, depth) {
      if (ids.length <= 1 || depth > 60) return leaf(ids);
      var c = cols(ids), rows = splitByGaps(ids, Y0, Y1, 0.0001);
      /* big gaps: paragraphs and sections */
      var bands = [], cur = rows[0];
      for (var i = 1; i < rows.length; i++) {
        var prevEnd = Math.max.apply(null, cur.map(Y1)), start = Math.min.apply(null, rows[i].map(Y0));
        if (start - prevEnd >= para) { bands.push(cur); cur = rows[i]; } else cur = cur.concat(rows[i]);
      }
      bands.push(cur);
      if (c && (bands.length < 2 || bands.every(function (b) { return agrees(b, c); }))) {
        var g = c.groups.slice();
        if (rtlOf(ids)) g.reverse();
        g.forEach(function (x) { cut(x, depth + 1); });
        return;
      }
      if (bands.length > 1) {
        /* runs of bands that read as one set of columns stay together (two columns whose paragraphs end on the same
           rows, above a caption across both): only the bands that break the columns are cut off. A band that has a
           heading or a caption close above or below its columns is first cut there (layoutCut). */
        bands = [].concat.apply([], bands.map(function sections(b) {
          var j = layoutCut(b);
          return j ? sections(j[0]).concat(sections(j[1])) : [b];
        }));
        var parts = [], run = [bands[0]], ids0 = bands[0];
        for (var k = 1; k < bands.length; k++) {
          var u = ids0.concat(bands[k]), cu = cols(u);
          if (cu && run.concat([bands[k]]).every(function (b) { return agrees(b, cu); })) { run.push(bands[k]); ids0 = u; }
          else { parts.push(ids0); run = [bands[k]]; ids0 = bands[k]; }
        }
        parts.push(ids0);
        parts.forEach(function (b) { cut(b, depth + 1); });
        return;
      }
      var lc = c ? null : layoutCut(ids);
      if (lc) { cut(lc[0], depth + 1); cut(lc[1], depth + 1); return; }
      leaf(ids);
    })(all, 0);
    return blocks;
  }
  /* ---------- lines run across a column gutter ----------
     The line finder can join two lines of neighbouring columns into one box when the gutter between them is narrow and
     the text is justified (a 25 px gutter at 150 dpi, benchmark en-news2). Such a line reads fine, but the columns then
     interleave line by line. A gutter is a blank, at least `wide` x the line's ascender height wide and `vsSpace` x the
     line's other word spaces (blanks over `space` x the height; when it has two or more), at the same place
     in at least `run` lines stacked one under the other, with no line in between inked across it; or in two such lines
     when lines beside them also end at the blank on its left and start at it on its right (the edges of the two
     columns). Lines that stop short of it, such as the last line of a paragraph, do not break the stack. Word spaces,
     even in justified text, are narrower and do not stay in place for three lines. Each line with such a blank is cut in
     the middle of it, and each part's box hugs its own ink.
     items: [{ cand (a reading with chars and ink, strip x), quad }] -> the same, with cut lines as two or more items. */
  var GUTTER = { wide: 0.9, space: 0.2, vsSpace: 1.5, run: 3 };
  function splitAtGutters(items) {
    var angs = items.map(function (it) { var q = it.quad; return Math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0]); });
    var med = median(angs), cr = Math.cos(-med), sr = Math.sin(-med);
    var X = function (p) { return p[0] * cr - p[1] * sr; }, Y = function (p) { return p[0] * sr + p[1] * cr; };
    /* per line: ink extent, every blank, the wide blanks, in page x (the page's own frame) */
    var info = items.map(function (it) {
      var c = it.cand, ink = c.ink;
      /* only the shared v6 reader's lines (Latin and Greek pages): Korean and Devanagari pages are not measured yet */
      if (c.engine !== 'paddle' || !ink || !c.W || (c.group && !c.group.v6)) return null;
      var aff = quadAffine(it.quad, c.W, REC_H), px = function (u) { return X(applyAffine(aff, u, ink.base)); };
      var col = ink.col, first = -1, last = -1, u;
      for (u = 0; u < col.length; u++) if (col[u]) { if (first < 0) first = u; last = u; }
      if (first < 0) return null;
      var hgt = Math.max(1, ink.base - ink.top), blanks = [], wide = [], s = -1;
      for (u = first; u <= last + 1; u++) {
        if (u <= last && !col[u]) { if (s < 0) s = u; continue; }
        if (s >= 0) { blanks.push({ u0: s, u1: u, x0: px(s), x1: px(u) }); s = -1; }
      }
      /* wide, and wider than the line's own word spaces (a justified line spreads its spaces evenly, so a run of wide
         spaces one under the other is a river, not a gutter) */
      var spaces = blanks.filter(function (b) { return b.u1 - b.u0 >= GUTTER.space * hgt; }).map(function (b) { return b.u1 - b.u0; });
      blanks.forEach(function (b) {
        var len = b.u1 - b.u0;
        if (len < GUTTER.wide * hgt) return;
        var others = spaces.slice(); others.splice(others.indexOf(len), 1);
        if (others.length >= 2 && len < GUTTER.vsSpace * median(others)) return;
        wide.push(b);
      });
      var yc = (Y(it.quad[0]) + Y(it.quad[1]) + Y(it.quad[2]) + Y(it.quad[3])) / 4, q = it.quad;
      return { e0: px(first), e1: px(last + 1), blanks: blanks, wide: wide, y: yc, h: Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]) };
    });
    var order = items.map(function (it, i) { return i; }).filter(function (i) { return info[i]; }).sort(function (a, b) { return info[a].y - info[b].y; });
    var ov = function (a, b) { return Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0); };
    var cuts = items.map(function () { return []; });
    order.forEach(function (i) {
      info[i].wide.forEach(function (w) {
        if (w.done) return;
        /* the stack of lines through this blank, upwards and downwards from this line */
        var mid = (w.x0 + w.x1) / 2, need = 0.5 * (w.x1 - w.x0), stack = [[i, w]], k = order.indexOf(i), hh = info[i].h, ends = 0, starts = 0;
        [-1, 1].forEach(function (dir) {
          var lastY = info[i].y;
          for (var m = k + dir; m >= 0 && m < order.length; m += dir) {
            var j = order[m], L = info[j];
            if (Math.abs(L.y - lastY) > 4 * hh) break;   /* a stack is lines one under the other */
            if (mid <= L.e0 || mid >= L.e1) {
              /* stops short of it: a line of the left column ending at the blank, or of the right one starting there */
              if (L.e1 <= mid && L.e1 >= w.x0 - hh) { ends++; lastY = L.y; } else if (L.e0 >= mid && L.e0 <= w.x1 + hh) { starts++; lastY = L.y; }
              continue;
            }
            var hit = null;
            L.wide.forEach(function (b) { if (!hit && ov(b, w) >= need) hit = b; });
            if (!hit) break;   /* inked across it */
            stack.push([j, hit]); lastY = L.y;
          }
        });
        /* enough lines blank there, or two and the edges of both columns beside them */
        if (stack.length < GUTTER.run && !(stack.length >= 2 && ends && starts)) return;
        stack.forEach(function (s) { if (!s[1].done) { s[1].done = true; cuts[s[0]].push(Math.round((s[1].u0 + s[1].u1) / 2)); } });
      });
    });
    var out = [];
    items.forEach(function (it, i) {
      if (!cuts[i].length) { out.push(it); return; }
      var at = cuts[i].sort(function (a, b) { return a - b; }), prev = 0;
      at.concat([it.cand.W]).forEach(function (u) { var p = subReading(it, prev, u); if (p) out.push(p); prev = u; });
    });
    return out;
  }
  /* The part of a line between strip x u0 and u1 (whole numbers), as its own line: its quad, its letters and ink shifted
     to start at 0. */
  function subReading(it, u0, u1) {
    var c = it.cand, aff = quadAffine(it.quad, c.W, REC_H), col = c.ink.col, a = -1, b = -1, u;
    var inside = c.chars.filter(function (x) { var m = (x.x0 + x.x1) / 2; return m >= u0 && m < u1; });
    /* the piece's box hugs its own ink (and its letters), with a margin of a fifth of the text height */
    for (u = u0; u < u1; u++) if (col[u]) { if (a < 0) a = u; b = u + 1; }
    inside.forEach(function (x) { if (x.ch === ' ') return; a = a < 0 ? Math.floor(x.x0) : Math.min(a, Math.floor(x.x0)); b = Math.max(b, Math.ceil(x.x1)); });
    var pad = Math.round(0.2 * Math.max(1, c.ink.base - c.ink.top));
    if (a >= 0) { u0 = Math.max(u0, a - pad); u1 = Math.min(u1, b + pad); }
    var ch = inside.map(function (x) { return Object.assign({}, x, { x0: Math.max(0, x.x0 - u0), x1: Math.min(u1 - u0, x.x1 - u0) }); });
    while (ch.length && ch[0].ch === ' ') ch.shift();
    while (ch.length && ch[ch.length - 1].ch === ' ') ch.pop();
    if (!ch.length) return null;
    var s = 0, n = 0;
    ch.forEach(function (x) { if (x.ch !== ' ') { s += x.p; n++; } });
    var ink = Object.assign({}, c.ink, { col: c.ink.col.slice(u0, u1), W: u1 - u0, pieces: c.ink.pieces.map(function (p) { return { off: p.off - u0, W: p.W, g: p.g }; }) });
    var score = n ? s / n : 0;
    return { cand: Object.assign({}, c, { chars: ch, text: ch.map(function (x) { return x.ch; }).join(''), W: u1 - u0, ink: ink, score: score, cal: calibrate('paddle', score) }),
      quad: [applyAffine(aff, u0, 0), applyAffine(aff, u1, 0), applyAffine(aff, u1, REC_H), applyAffine(aff, u0, REC_H)] };
  }
  /* Words cut off at the left or right edge of the picture (the next column of a clipping, a page photographed with its
     neighbour): short boxes (under 3 x their height) touching that edge, at least 3 of them and most of the lines that
     touch it (a column of text set against the edge has long lines), and none sharing its row with a short line of
     about its height (a tight crop of a receipt or a form keeps its right-hand column in its rows). They are read
     after everything else, so they do not break into the text they sit beside. boxes { x0, y0, x1, y1, words? } in the
     picture's pixels, W its width. -> indices */
  function edgeFragments(boxes, W) {
    var tol = Math.max(3, W * 0.004), out = [];
    /* a box that shares its row with a short line of about its height belongs to that row (the price column of a tight
       receipt crop, a label beside its value), so it is not a cut-off word; a line of running text beside it (4 words or
       more, or 8 heights long when the word count is unknown) is the column the cut-off words sit next to */
    var running = function (o) { var oh = o.y1 - o.y0; return o.words != null ? o.words >= 4 : o.x1 - o.x0 >= 8 * oh; };
    var onRow = function (b, i) {
      var h = b.y1 - b.y0;
      return boxes.some(function (o, j) {
        var oh = o.y1 - o.y0;
        return j !== i && !running(o) && oh <= 2 * h && h <= 2 * oh && Math.min(b.y1, o.y1) - Math.max(b.y0, o.y0) >= 0.5 * Math.min(h, oh);
      });
    };
    [function (b) { return b.x0 <= tol; }, function (b) { return b.x1 >= W - tol; }].forEach(function (touch) {
      var ids = [], n = 0;
      boxes.forEach(function (b, i) { if (!touch(b)) return; n++; if (b.x1 - b.x0 < 3 * (b.y1 - b.y0) && !onRow(b, i)) ids.push(i); });
      if (ids.length >= 3 && ids.length * 2 > n) out.push.apply(out, ids);
    });
    return out;
  }
  /* Same-row right-to-left pieces closer than `gap` x their height become one line (reading order: right piece first). */
  function joinRtlPieces(lines, gap) {
    gap = gap == null ? 2.5 : gap;
    var out = lines.slice(), changed = true;
    while (changed) {
      changed = false;
      outer: for (var i = 0; i < out.length; i++) for (var j = 0; j < out.length; j++) {
        if (i === j) continue;
        var a = out[i], b = out[j];   /* a right of b */
        if (a.dir !== 'rtl' || b.dir !== 'rtl') continue;
        var ah = a.bbox.y1 - a.bbox.y0, bh = b.bbox.y1 - b.bbox.y0, h = Math.max(ah, bh);
        var ov = Math.min(a.bbox.y1, b.bbox.y1) - Math.max(a.bbox.y0, b.bbox.y0);
        if (ov < 0.5 * Math.min(ah, bh)) continue;
        var dx = a.bbox.x0 - b.bbox.x1;
        if (dx < -0.2 * h || dx > gap * h) continue;
        var n = a.text.length + b.text.length || 1;
        var m = { text: a.text + ' ' + b.text, confidence: (a.confidence * a.text.length + b.confidence * b.text.length) / n,
          bbox: { x0: Math.min(a.bbox.x0, b.bbox.x0), y0: Math.min(a.bbox.y0, b.bbox.y0), x1: Math.max(a.bbox.x1, b.bbox.x1), y1: Math.max(a.bbox.y1, b.bbox.y1) },
          quad: [b.quad[0], a.quad[1], a.quad[2], b.quad[3]], baseline: { x0: b.baseline.x0, y0: b.baseline.y0, x1: a.baseline.x1, y1: a.baseline.y1 },
          size: Math.max(a.size, b.size), angle: a.angle, script: a.script, engine: a.engine === b.engine ? a.engine : 'hybrid', dir: 'rtl',
          words: a.words.concat(b.words), score: (a.score * a.text.length + b.score * b.text.length) / n };
        out.splice(Math.max(i, j), 1); out.splice(Math.min(i, j), 1, m);
        changed = true;
        break outer;
      }
    }
    return out;
  }

  /* ======================================================================================================================
     Engine: downloads, worker, page pipeline
     ==================================================================================================================== */
  function abs(p) { return new URL(p, cfg.root).href; }
  function coded(msg, code) { var e = new Error(msg); e.code = code; return e; }
  function abortErr() { var e = new DOMException('Stopped', 'AbortError'); return e; }
  function isAbort(e) { return e && (e.name === 'AbortError' || e.code === 'cancelled'); }
  function mb(n) { return (n / 1048576).toFixed(1); }

  function fetcher() {
    if (LE.modelFetch) return Promise.resolve(LE.modelFetch);
    var src = abs('assets/js/le-model-fetch.js');
    return (LE.lazy ? LE.lazy(src) : new Promise(function (res, rej) { var s = doc.createElement('script'); s.src = src; s.onload = res; s.onerror = function () { rej(coded('The downloader did not load.', 'download')); }; doc.head.appendChild(s); }))
      .then(function () { if (!LE.modelFetch) throw coded('The downloader did not load.', 'download'); return LE.modelFetch; });
  }
  function openCache() { return global.caches ? caches.has('le-models-v1').then(function (h) { return h ? caches.open('le-models-v1') : null; }).catch(function () { return null; }) : Promise.resolve(null); }
  /* Cached without loading the downloader or creating the cache (looking must not leave a trace). */
  function isCached(entry) { return openCache().then(function (c) { return c ? c.match(abs(entry.key)) : null; }).then(function (r) { return !!r; }, function () { return false; }); }

  async function plan(o) {
    o = o || {};
    var rt = route(o.langs || o.lang, o.tier), reasons = [];
    if (rt.engine === 'tesseract') return { tier: rt.tier, engine: 'tesseract', route: rt, files: [], bytes: 0, notCached: 0, reasons: ['This tier uses the classic reader.'] };
    var files = routeFiles(rt, o), rows = [];
    for (var i = 0; i < files.length; i++) rows.push({ id: files[i].id, bytes: files[i].bytes, cached: await isCached(files[i]), label: files[i].label });
    var gpu = !!o.webgpu, eng = gpu ? ENGINE.gpu : ENGINE.wasm;
    rows.push({ id: 'ai-engine', bytes: gpu ? ENGINE.gpuBytes : ENGINE.wasmBytes, cached: await isCached({ key: eng }), label: 'AI engine' });
    var bytes = 0, notCached = 0;
    rows.forEach(function (r) { bytes += r.bytes; if (!r.cached) notCached += r.bytes; });
    var noReader = rt.groups.filter(function (g) { return !g.rec; });
    if (noReader.length) reasons.push('No standard reader for ' + noReader.map(function (g) { return g.langs.map(function (l) { return routeInfo(l).label; }).join(', '); }).join(', ') + ': the classic reader reads each line.');
    return { tier: rt.tier, engine: rt.engine, route: rt, files: rows, bytes: bytes, notCached: notCached, reasons: reasons };
  }

  /* ---------- worker client ---------- */
  var worker = null, wReady = null, wEp = null, seq = 0, pending = {}, sessions = {}, dicts = {}, idleT = null, IDLE_MS = 60000;
  function call(type, payload, transfer) {
    return new Promise(function (resolve, reject) {
      if (!worker) return reject(coded('The text reader stopped.', 'engine'));
      var id = ++seq;
      pending[id] = { resolve: resolve, reject: reject };
      var m = payload || {}; m.id = id; m.type = type;
      worker.postMessage(m, transfer || []);
    });
  }
  function kill(err) {
    if (idleT) { clearTimeout(idleT); idleT = null; }
    if (worker) worker.terminate();
    worker = null; wReady = null; wEp = null; sessions = {};
    Object.keys(pending).forEach(function (k) { pending[k].reject(err || abortErr()); delete pending[k]; });
  }
  function idle() { if (idleT) clearTimeout(idleT); idleT = setTimeout(function () { idleT = null; if (!Object.keys(pending).length) kill(); }, IDLE_MS); }
  function startWorker(ep) {
    if (worker && wEp === ep) return wReady;
    if (worker) kill();
    worker = new Worker(cfg.worker);
    wEp = ep;
    worker.onmessage = function (e) {
      var d = e.data, p = pending[d.id];
      if (!p) return;
      delete pending[d.id];
      if (d.ok) p.resolve(d); else p.reject(coded(d.error || 'The text reader stopped.', /memory|allocation|code \d+/i.test(d.error || '') ? 'memory' : 'engine'));
    };
    worker.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); kill(coded((e && e.message) || 'The text reader stopped.', 'engine')); };
    wReady = call('init', { ortBase: abs('assets/vendor/ort/'), gpuBase: ep === 'webgpu' ? abs('assets/vendor/ort-webgpu/') : null, ep: ep });
    wReady.catch(function () { kill(); });
    return wReady;
  }

  /* Downloads (one prompt for everything not cached), then sessions for the route. */
  async function load(rt, o) {
    o = o || {};
    var files = routeFiles(rt, o), missing = [], F = await fetcher(), i;
    for (i = 0; i < files.length; i++) if (!(await F.isCached(files[i], cfg.root))) missing.push(files[i]);
    var need = missing.reduce(function (s, f) { return s + f.bytes; }, 0), modelBytes = need;
    /* the question counts the whole plan (spec 3.4): the AI engine on a first download, and the classic data the hybrid
       line reads will fetch (extraBytes, from LE.ocr, which knows the classic files) */
    if (missing.length && !(await isCached({ key: o.webgpu && rt.tier === 'medium' ? ENGINE.gpu : ENGINE.wasm }))) need += o.webgpu && rt.tier === 'medium' ? ENGINE.gpuBytes : ENGINE.wasmBytes;
    need += Math.max(0, +o.extraBytes || 0);
    if (missing.length || need) {
      if (missing.length && navigator.onLine === false) throw coded('You are offline, and the text reader has not been downloaded yet.', 'offline');
      if (missing.length && !(global.crypto && crypto.subtle)) throw coded('The text reader needs a secure page (https or localhost) to check its download.', 'insecure');
      var askErr = function () { var nd = coded('Text reading needs a one-time download of ' + mb(need) + ' MB.', 'needs-download'); nd.downloadMB = +mb(need); return nd; };
      if (LE.downloads && typeof LE.downloads.request === 'function') {
        var r = null;
        /* the same id as the studio's plan question (docs/DOWNLOADS.md), so a yes is per tier and languages */
        try { r = await LE.downloads.request({ id: 'ocr-' + rt.tier + '-' + rt.langs.join('+'), name: 'Text reader', bytes: need, kind: 'model', reason: 'Read the text in scans and photos on this device', confirmed: !!o.confirmed, quiet: !!o.quiet }); }
        catch (e) { r = o.confirmed ? { ok: true } : { ok: false, why: 'ask' }; }   /* the question failed: nothing comes down unasked */
        if (r && !r.ok) {
          if (r.why === 'ask') throw askErr();
          throw coded('The download was not started (' + (r.why || 'declined') + ').', r.why === 'space' ? 'quota' : 'declined');
        }
      } else if (!o.confirmed && need > 60e6) throw askErr();   /* no download manager: 60 MB or less without asking (docs/DOWNLOADS.md) */
    }
    var total = modelBytes || 1, done = 0, bufs = {};
    for (i = 0; i < files.length; i++) {
      var f = files[i];
      if (o.signal && o.signal.aborted) throw abortErr();
      if (f.role === 'dict' ? dicts[f.id] : sessions[f.id]) continue;
      var base = done, got;
      try {
        got = await F.get(f, { signal: o.signal, root: cfg.root, onProgress: function (p) { if (o.onProgress && !p.cached) o.onProgress({ stage: 'download', loaded: base + p.loaded, total: total, fraction: Math.min(1, (base + p.loaded) / total), file: f.id }); } });
      } catch (e) {
        if (isAbort(e)) throw abortErr();
        if (e && e.code === 'integrity') throw coded('The text reader download was damaged. Try again later.', 'integrity');
        throw e;
      }
      if (!got.cached) done += f.bytes;
      if (f.role === 'dict') {
        var lines = new TextDecoder('utf-8').decode(got.buf).split('\n');
        if (lines.length && lines[lines.length - 1] === '') lines.pop();
        dicts[f.id] = lines;
      } else bufs[f.id] = got.buf;
    }
    if (o.signal && o.signal.aborted) throw abortErr();
    var ep = rt.tier === 'medium' && o.webgpu ? 'webgpu' : 'wasm';
    if (o.onProgress) o.onProgress({ stage: 'start', fraction: 0 });
    /* a worker or session that cannot start marks the tier as not running on this device (LE.ocr keeps it off for the
       session); a failure while reading a page does not */
    var startup = function (e) { if (e && !isAbort(e)) e.startup = true; throw e; };
    var info = await startWorker(ep).catch(startup);
    /* free sessions this route does not use (a tier change keeps memory bounded) */
    var want = files.filter(function (f) { return f.role !== 'dict'; }).map(function (f) { return f.id; });
    for (var k in sessions) if (want.indexOf(k) < 0) { delete sessions[k]; await call('drop', { name: k }); }
    for (i = 0; i < want.length; i++) {
      if (sessions[want[i]]) continue;
      var b = bufs[want[i]];
      if (!b) { b = (await F.get(BY_ID[want[i]], { signal: o.signal, root: cfg.root })).buf; }
      sessions[want[i]] = await call('session', { name: want[i], bytes: b }, [b]).catch(startup);
    }
    return { ep: info.ep, threads: info.threads };
  }

  /* ---------- page pipeline ---------- */
  function srcSize(src) {
    var s = src && src.canvas ? src.canvas : src;
    return { el: s, w: s.naturalWidth || s.videoWidth || s.width, h: s.naturalHeight || s.videoHeight || s.height };
  }
  function makeCanvas(w, h) { var c = doc.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; }
  function ctx2d(c) { return c.getContext('2d', { willReadFrequently: true }); }

  /* Render the source to a working canvas (white behind transparency), flatten shading on photos, straighten skew over
     0.5 degrees. -> { canvas, toSrc(x, y), scale, skew, flattened } */
  function prepare(src, o) {
    var s = srcSize(src);
    if (!s.w || !s.h) throw coded('The image has no size (not loaded yet?).', 'invalid');
    var k = Math.min(1, (o.maxSide || cfg.maxSide) / Math.max(s.w, s.h), Math.sqrt((o.maxPixels || cfg.maxPixels) / (s.w * s.h)));
    var w = Math.max(1, Math.round(s.w * k)), h = Math.max(1, Math.round(s.h * k)), c = makeCanvas(w, h), x = ctx2d(c);
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
    x.drawImage(s.el, 0, 0, w, h);
    var stats = { skew: 0, flattened: false, rot: null };
    if (o.prep !== 'none') {
      var im = x.getImageData(0, 0, w, h);
      var fl = flattenShading(im.data, w, h, 40);
      stats.flattened = fl.flattened;
      if (fl.flattened) x.putImageData(im, 0, 0);
      var deg = estimateSkew(greyOf(im.data, w * h), w, h);
      if (Math.abs(deg) > 0.5) {
        var t = makeCanvas(w, h); t.getContext('2d').drawImage(c, 0, 0);
        x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
        x.save(); x.translate(w / 2, h / 2); x.rotate(deg * Math.PI / 180); x.drawImage(t, -w / 2, -h / 2); x.restore();
        t.width = t.height = 1;
        stats.skew = deg; stats.rot = { a: deg * Math.PI / 180, cx: w / 2, cy: h / 2 };
      }
    }
    var rot = stats.rot, ca = rot ? Math.cos(-rot.a) : 1, sa = rot ? Math.sin(-rot.a) : 0;
    var toSrc = function (px, py) {
      if (rot) { var dx = px - rot.cx, dy = py - rot.cy; px = rot.cx + dx * ca - dy * sa; py = rot.cy + dx * sa + dy * ca; }
      return [px / k, py / k];
    };
    return { canvas: c, toSrc: toSrc, scale: k, skew: stats.skew, flattened: stats.flattened, srcW: s.w, srcH: s.h };
  }

  /* A quad of the working canvas as a strip H pixels high (W wide, or `width`), with `pad` white pixels around. */
  function cropStrip(canvas, quad, H, o) {
    o = o || {};
    var W = o.width || stripWidth(quad, H), pad = o.pad || 0, off = o.offset || 0, aff = quadAffine(quad, o.fullWidth || W, H);
    var c = o.into && o.into.width >= W + 2 * pad && o.into.height === H + 2 * pad ? o.into : makeCanvas(W + 2 * pad, H + 2 * pad);
    var x = ctx2d(c), inv = invAffine(aff);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.save();
    x.beginPath(); x.rect(pad, pad, W, H); x.clip();
    /* strip pixel (u, v) = inv(page point) shifted by the pad and this piece's offset */
    x.setTransform(inv.a, inv.b, inv.c, inv.d, inv.e + pad - off, inv.f + pad);
    x.drawImage(canvas, 0, 0);
    x.restore();
    x.setTransform(1, 0, 0, 1, 0, 0);
    return { canvas: c, W: W, aff: aff, pad: pad, off: off };
  }

  /* Run the recogniser `name` on strips [{ data (RGBA), w, ref }] in width-sorted batches. -> same order, each
     { idx, prob, T, step } where step = strip pixels per time step. */
  async function recBatch(name, strips, signal, allow) {
    var order = strips.map(function (s, i) { return i; }).sort(function (a, b) { return strips[a].w - strips[b].w; });
    var out = new Array(strips.length), C = 20000, i = 0;
    while (i < order.length) {
      if (signal && signal.aborted) throw abortErr();
      var maxW = strips[order[Math.min(order.length - 1, i + 7)]].w, W = Math.ceil(maxW / 8) * 8;
      /* output memory: n x (W/8) x classes x 4 bytes, kept under about 64 MB */
      var n = Math.max(1, Math.min(8, order.length - i, Math.floor(64e6 / ((W / 8) * C * 4))));
      W = Math.ceil(strips[order[i + n - 1]].w / 8) * 8;
      var items = [], tr = [];
      for (var j = 0; j < n; j++) { var s = strips[order[i + j]]; items.push({ data: s.data, w: s.w }); tr.push(s.data.buffer); }
      var r = await call('rec', { name: name, items: items, W: W, H: REC_H, allow: allow || undefined }, tr);
      C = r.C || C;
      for (j = 0; j < n; j++) out[order[i + j]] = { idx: r.items[j].idx, prob: r.items[j].prob, T: r.T, step: W / r.T };
      i += n;
    }
    return out;
  }

  /* Read the lines found (quads in working-canvas pixels) with one recogniser. -> per line { text, chars (strip x), score, W } */
  async function readLines(canvas, quads, name, dict, o) {
    var strips = [], pieces = [], scratch = null;
    quads.forEach(function (q, li) {
      var W = stripWidth(q, REC_H);
      if (W <= REC_MAXW) {
        var st = cropStrip(canvas, q, REC_H, {}), px = ctx2d(st.canvas).getImageData(0, 0, W, REC_H).data;
        strips.push({ data: px, w: W });
        pieces.push({ line: li, off: 0, W: W, g: greyOf(px, W * REC_H) });
        return;
      }
      /* a very long line: cut at the widest blank run, each piece at most REC_MAXW */
      var full = cropStrip(canvas, q, REC_H, {}), d = ctx2d(full.canvas).getImageData(0, 0, W, REC_H).data, prof = new Float32Array(W);
      for (var y = 0; y < REC_H; y++) for (var x = 0; x < W; x++) { var p = (y * W + x) * 4; prof[x] += 255 - ((d[p] * 77 + d[p + 1] * 150 + d[p + 2] * 29) >> 8); }
      var cuts = splitPoints(prof, REC_MAXW), at = 0;
      cuts.concat([W]).forEach(function (c) {
        var pw = c - at;
        if (pw > 2) {
          scratch = cropStrip(canvas, q, REC_H, { width: pw, fullWidth: W, offset: at });
          var pd = ctx2d(scratch.canvas).getImageData(0, 0, pw, REC_H).data;
          strips.push({ data: pd, w: pw });
          pieces.push({ line: li, off: at, W: pw, g: greyOf(pd, pw * REC_H) });
        }
        at = c;
      });
    });
    var lines = quads.map(function (q) { return { chars: [], W: stripWidth(q, REC_H), pieces: [] }; });
    pieces.forEach(function (pc) { lines[pc.line].pieces.push({ off: pc.off, W: pc.W, g: pc.g }); });
    lines.forEach(function (L) { L.ink = stripInk(L.pieces, L.W, REC_H); delete L.pieces; });
    var res = await recBatch(name, strips, o.signal, o.allow);
    res.forEach(function (r, i) {
      var pc = pieces[i], dec = ctcDecode(r.idx, r.prob, dict), L = lines[pc.line];
      if (L.chars.length && dec.chars.length) L.chars.push({ ch: ' ', p: 1, x0: pc.off, x1: pc.off, joint: true });
      dec.chars.forEach(function (c) { L.chars.push({ ch: c.ch, p: c.p, t0: c.t0, t1: c.t1, x0: pc.off + c.t0 * r.step, x1: Math.min(pc.off + pc.W, pc.off + (c.t1 + 1) * r.step) }); });
    });
    lines.forEach(function (L) {
      var kept = L.chars.filter(function (c) { return !c.joint; }), s = 0;
      kept.forEach(function (c) { s += c.p; });
      L.score = kept.length ? s / kept.length : 0;
    });
    /* Spaces the reader dropped (not in Chinese or Japanese, which have none, nor in joined right-to-left scripts). The bar
       is three quarters of the narrowest typical space it did write on this page (its 20th percentile), relative to each
       line's ascender height (0.4 of that height when it wrote none); between digits, 0.95 of it. */
    if (!o.cjkAll && !o.rtl) {
      /* a group that reads Chinese or Japanese beside a spaced language (English and Japanese): decided line by line */
      var spaced = function (L) { return !o.cjk || !CJK_LINE[scriptOf(L.chars.map(function (c) { return c.ch; }).join(''))]; };
      lines = lines.map(function (L) { L.spaced = !!L.ink && spaced(L); return L; });
      var ratios = [], gaps = [];
      lines.forEach(function (L) { if (L.spaced) { ratios = ratios.concat(spaceRatios(L.chars, L.ink)); gaps = gaps.concat(letterRatios(L.chars, L.ink)); } });
      var up = function (a, b) { return a - b; };
      ratios.sort(up); gaps.sort(up);
      var S = SPACE, p20 = ratios.length >= 3 ? ratios[Math.floor(ratios.length * 0.2)] : S.none, p50 = ratios.length >= 3 ? ratios[ratios.length >> 1] : S.none;
      var bar = Math.min(S.max, Math.max(S.min, S.k * p20)), digitBar = Math.min(S.digitMax, Math.max(S.digitMin, S.digitK * p20));
      /* never under the blanks between the letters of a word on this page (their 99th percentile, with a margin), while
         that stays under the narrow written spaces */
      if (gaps.length >= S.letterN) bar = Math.max(bar, Math.min(S.letterK * gaps[Math.floor(gaps.length * 0.99)], S.letterCap * p20));
      var endBar = Math.max(bar, S.endK * p50);
      lines.forEach(function (L) {
        var hgt = L.ink ? L.ink.base - L.ink.top : 0;
        if (L.spaced) L.chars = addSpaces(L.chars, L.ink.col, Math.max(3, Math.round(bar * hgt)), Math.max(3, Math.round(digitBar * hgt)), { endRun: Math.max(3, Math.round(endBar * hgt)), punct: !!o.punct });
      });
    }
    lines.forEach(function (L) {
      if (o.punct) fixDigits(L.chars);
      /* trim and collapse spaces */
      var ch = [];
      L.chars.forEach(function (c) { if (c.ch === ' ' && (!ch.length || ch[ch.length - 1].ch === ' ')) return; ch.push(c); });
      while (ch.length && ch[ch.length - 1].ch === ' ') ch.pop();
      L.chars = ch;
      L.text = ch.map(function (c) { return c.ch; }).join('');
    });
    return lines;
  }

  /* A line as a Tesseract input: strip TESS_H high, cleaned, with a white margin. -> { canvas, aff, pad } */
  function tessStrip(canvas, quad) {
    var st = cropStrip(canvas, quad, TESS_H, { pad: TESS_PAD }), x = ctx2d(st.canvas);
    var w = st.canvas.width, h = st.canvas.height, im = x.getImageData(0, 0, w, h);
    cleanLine(im.data, w, h);
    x.putImageData(im, 0, 0);
    return st;
  }

  /* Build the result line from one reading (strip coordinates) and its quad. */
  function buildLine(cand, quad, prep, o) {
    var toSrc = prep.toSrc, q = quad.map(function (p) { return toSrc(p[0], p[1]); });
    var hgt = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]), size = hgt * 0.72;
    var bb = function (pts) { return { x0: Math.min(pts[0][0], pts[1][0], pts[2][0], pts[3][0]), y0: Math.min(pts[0][1], pts[1][1], pts[2][1], pts[3][1]), x1: Math.max(pts[0][0], pts[1][0], pts[2][0], pts[3][0]), y1: Math.max(pts[0][1], pts[1][1], pts[2][1], pts[3][1]) }; };
    var rtl = cand.dir === 'rtl', words = [], baseline = { x0: q[3][0], y0: q[3][1], x1: q[2][0], y1: q[2][1] };
    if (cand.engine === 'tesseract') {
      var A = cand.aff;
      (cand.words || []).forEach(function (w) {
        if (!w.text || !String(w.text).trim()) return;
        var u0 = w.bbox.x0 - cand.pad, u1 = w.bbox.x1 - cand.pad;
        /* the word's own top and bottom when the classic reader gives them (the strip is the unclipped line box, much
           taller than the letters: benchmark B word-box IoU 0.60 -> see docs/research/ocr-bench-2026-11.md) */
        var v0 = w.bbox.y0 != null ? Math.max(0, Math.min(TESS_H, w.bbox.y0 - cand.pad)) : 0, v1 = w.bbox.y1 != null ? Math.max(0, Math.min(TESS_H, w.bbox.y1 - cand.pad)) : TESS_H;
        if (!(v1 - v0 >= 4)) { v0 = 0; v1 = TESS_H; }
        var at = function (p) { var c = applyAffine(A, p[0], p[1]); return toSrc(c[0], c[1]); };
        var pts = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(at), b0 = at([u0, TESS_H]), b1 = at([u1, TESS_H]);
        words.push({ text: String(w.text).trim(), quad: pts, bbox: bb(pts), confidence: w.confidence, base: { x0: b0[0], y0: b0[1], x1: b1[0], y1: b1[1] }, size: size });
      });
      if (!words.length && cand.text.trim()) words.push({ text: cand.text.trim(), quad: q, bbox: bb(q), confidence: cand.score * 100, base: { x0: q[3][0], y0: q[3][1], x1: q[2][0], y1: q[2][1] }, size: size });
      if (rtl) words.sort(function (a, b) { return b.bbox.x1 - a.bbox.x1; });
    } else {
      var aff = quadAffine(quad, cand.W, REC_H), step = cand.step || 8, pad = o.pad == null ? step * 0.5 : o.pad, ink = cand.ink;
      var ws = wordsFromChars(cand.chars, { cjk: cand.cjk, pad: pad, maxX: cand.W });
      var at = function (u, v) { var c = applyAffine(aff, u, v); return toSrc(c[0], c[1]); };
      if (ink) {
        /* baseline and ascender height from the strip's ink rows */
        var b0 = at(0, ink.base), b1 = at(cand.W, ink.base), t0 = at(0, ink.top);
        baseline = { x0: b0[0], y0: b0[1], x1: b1[0], y1: b1[1] };
        size = Math.max(2, Math.hypot(t0[0] - b0[0], t0[1] - b0[1]));
      }
      ws.forEach(function (w, wi) {
        var u0 = w.x0, u1 = w.x1, v0 = 0, v1 = REC_H, vb = ink ? ink.base : REC_H;
        if (ink) {
          /* the word's ink, searched up to halfway to its neighbours */
          var c0 = w.chars[0], c1 = w.chars[w.chars.length - 1], pw = ws[wi - 1], nw = ws[wi + 1];
          var lo = Math.max(pw ? (pw.chars[pw.chars.length - 1].x1 + c0.x0) / 2 : 0, c0.x0 - 1.5 * step), hi = Math.min(nw ? (c1.x1 + nw.chars[0].x0) / 2 : cand.W, c1.x1 + 1.5 * step);
          var r = inkRect(ink, lo, hi);
          if (r) { u0 = r.u0; u1 = r.u1; v0 = r.v0; v1 = r.v1; }
        }
        var pts = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(function (p) { return at(p[0], p[1]); });
        var ba = at(u0, vb), bz = at(u1, vb);
        var chars = w.chars.map(function (c) { return { ch: c.ch, x0: at(c.x0, vb)[0], x1: at(c.x1, vb)[0] }; });
        words.push({ text: rtl ? reverseRtl(w.text) : w.text, quad: pts, bbox: bb(pts), confidence: w.p * 100, base: { x0: ba[0], y0: ba[1], x1: bz[0], y1: bz[1] }, size: size, chars: chars });
      });
      if (rtl) words.reverse();
    }
    var text = cand.engine === 'tesseract' ? cand.text.replace(/\s+/g, ' ').trim() : rtl ? reverseRtl(cand.text) : cand.text;
    return { text: text, confidence: cand.score * 100, score: cand.score, bbox: bb(q), quad: q, baseline: baseline, size: size,
      angle: Math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0]) * 180 / Math.PI, script: scriptOf(text) === 'Common' ? cand.script : scriptOf(text), engine: cand.engine, dir: rtl ? 'rtl' : 'ltr', words: words };
  }

  function hasScript(text, script) { return !!scriptCounts(text)[script]; }
  /* The share of a strip's inked columns that are not within `reach` columns of any character the reader wrote (0 when the
     strip has no ink measure). A reading that covers its line scores near 0. */
  var UNREAD = 0.3;
  function unreadInk(cand, reach) {
    var col = cand && cand.ink && cand.ink.col;
    if (!col) return 0;
    var near = new Uint8Array(col.length), total = 0, lost = 0, u;
    (cand.chars || []).forEach(function (c) { if (c.ch === ' ') return; for (u = Math.max(0, Math.floor(c.x0 - reach)); u < Math.min(col.length, Math.ceil(c.x1 + reach)); u++) near[u] = 1; });
    for (u = 0; u < col.length; u++) if (col[u]) { total++; if (!near[u]) lost++; }
    return total ? lost / total : 0;
  }
  function pick(cands) {
    var best = null;
    /* tessFirst routes (Hindi, Arabic): the classic reading wins when it has letters of its script (see ROUTES) */
    for (var i = 0; i < cands.length; i++) { var t = cands[i]; if (t && t.engine === 'tesseract' && t.group && t.group.tessFirst && t.text && hasScript(t.text, t.group.script)) return t; }
    /* a group with no standard reader (Russian beside English, say): its classic reading wins when it has letters the
       standard reader cannot write, or when the standard reading has no letters at all. Scores from the two engines are not
       compared for these lines: a Latin look-alike reading of a Russian line ("MOCKBA") scores high. */
    for (i = 0; i < cands.length; i++) { t = cands[i]; if (t && t.engine === 'tesseract' && t.owns) return t; }
    cands.forEach(function (c) { if (c && c.text && c.text.trim() && (!best || c.cal > best.cal)) best = c; });
    return best || cands.filter(Boolean)[0] || null;
  }
  /* Letters in a reading that the reader with dictionary `dict` cannot write. -> { n, letters } */
  var LETTER = /\p{L}/u, dictSets = {};
  function foreignLetters(text, rec) {
    var set = rec && dicts[BY_ID[rec].dict] ? (dictSets[rec] = dictSets[rec] || new Set(dicts[BY_ID[rec].dict])) : null, n = 0, letters = 0;
    Array.from(text || '').forEach(function (c) { if (!LETTER.test(c)) return; letters++; if (!set || !set.has(c)) n++; });
    return { n: n, letters: letters };
  }
  /* Does a classic reading for a group with no standard reader own its line (see pick)? first: the standard reading. */
  function ownsLine(tc, first, rec) {
    if (!tc.text || !tc.text.trim()) return false;
    var f = foreignLetters(tc.text, rec);
    if (!f.letters) return false;
    if (!first || !first.text || !foreignLetters(first.text, null).letters) return true;
    return f.n >= 2 || f.n / f.letters >= 0.25;
  }
  function guard(p, signal) {
    if (!signal) return p;
    return new Promise(function (resolve, reject) {
      if (signal.aborted) { kill(); return reject(abortErr()); }
      var f = function () { kill(); reject(abortErr()); };
      signal.addEventListener('abort', f, { once: true });
      p.then(function (v) { signal.removeEventListener('abort', f); resolve(v); }, function (e) { signal.removeEventListener('abort', f); reject(signal.aborted ? abortErr() : e); });
    });
  }

  async function recognize(src, opts) {
    opts = opts || {};
    if (opts.signal && opts.signal.aborted) throw abortErr();
    var rt = route(opts.langs || opts.lang, opts.tier);
    if (rt.engine === 'tesseract') throw coded('This tier uses the classic reader (LE.ocr).', 'tier');
    if (!rt.primary && !opts.lineReader) throw coded('Reading ' + rt.langs.join(', ') + ' needs the classic reader for each line.', 'needs-tesseract');
    /* a read in progress is not idle: the timer from the last page must not stop the worker mid-page */
    if (idleT) { clearTimeout(idleT); idleT = null; }
    return guard(run(src, opts, rt).then(function (v) { return v; }, function (e) {
      /* after a failure the sessions are not kept: out of memory frees them at once, anything else after the idle time */
      if (!isAbort(e)) { if (e && e.code === 'memory') kill(); else if (worker) idle(); }
      throw e;
    }), opts.signal);
  }

  async function run(src, opts, rt) {
    var t0 = performance.now(), signal = opts.signal, progress = opts.onProgress || function () {};
    var info = await load(rt, opts);
    var tLoad = performance.now();
    var prep = prepare(src, opts), cw = prep.canvas.width, ch = prep.canvas.height;
    /* 1. find lines */
    progress({ stage: 'find', fraction: 0 });
    var limit = opts.limitSide || DET_LIMIT[rt.tier] || 1280, ds = detSize(cw, ch, limit);
    var dc = makeCanvas(ds.w, ds.h), dx = ctx2d(dc);
    dx.imageSmoothingEnabled = true; dx.imageSmoothingQuality = 'high';
    dx.drawImage(prep.canvas, 0, 0, ds.w, ds.h);
    var rgba = dx.getImageData(0, 0, ds.w, ds.h).data;
    dc.width = dc.height = 1;
    var det = await call('det', { name: rt.det, data: rgba, w: ds.w, h: ds.h }, [rgba.buffer]);
    var tDet = performance.now();
    var boxes = dbBoxes(det.prob, ds.w, ds.h, { vertical: rt.cjk });
    var sx = cw / ds.w, sy = ch / ds.h;
    var quads = boxes.map(function (b) { return b.quad.map(function (p) { return [Math.max(0, Math.min(cw, p[0] * sx)), Math.max(0, Math.min(ch, p[1] * sy))]; }); });
    /* 2. optional: upside-down lines */
    if (opts.orientation && quads.length && sessions['ppocr-textline-ori']) {
      var oi = quads.map(function (q) { var s = cropStrip(prep.canvas, q, 80, { width: 160 }); return { data: ctx2d(s.canvas).getImageData(0, 0, 160, 80).data, w: 160, h: 80 }; });
      var orr = await call('cls', { name: 'ppocr-textline-ori', items: oi }, oi.map(function (x) { return x.data.buffer; }));
      quads = quads.map(function (q, i) { return orr.probs[i][1] > 0.9 ? [q[2], q[3], q[0], q[1]] : q; });
    }
    progress({ stage: 'read', fraction: 0, lines: quads.length });
    /* 3. first reading: the primary reader on every line */
    var groups = rt.groups, primaryGroup = rt.primary ? groups.filter(function (g) { return g.rec === rt.primary; })[0] : null;
    var cands = quads.map(function () { return []; });
    var paddleRead = async function (g, idxs) {
      var dict = dicts[BY_ID[g.rec].dict], allow = g.v6 && opts.limitLetters !== false ? allowMask(dict, g.langs, g.rec) : null;
      var res = await readLines(prep.canvas, idxs.map(function (i) { return quads[i]; }), g.rec, dict, { signal: signal, cjk: g.cjk, cjkAll: g.cjkAll, rtl: g.rtl, punct: g.v6, allow: allow });
      res.forEach(function (r, k) { var i = idxs[k]; cands[i].push({ engine: 'paddle', group: g, text: r.text, chars: r.chars, score: r.score, cal: calibrate('paddle', r.score), W: r.W, step: 8, cjk: g.cjkAll || g.cjk && !!CJK_LINE[scriptOf(r.text)], dir: g.rtl ? 'rtl' : 'ltr', script: g.script, ink: r.ink }); });
    };
    var all = quads.map(function (q, i) { return i; });
    if (primaryGroup) await paddleRead(primaryGroup, all);
    /* 4. which lines other readers see (spec 3.2) */
    var tessJobs = [], extra = {};
    groups.forEach(function (g) {
      var mine = all.filter(function (i) {
        if (g === primaryGroup) return g.always || (g.below != null && cands[i][0] && cands[i][0].cal < g.below);
        var first = cands[i][0];
        if (!first) return true;
        /* no standard reader for this script: the classic reader reads every line the line finder found (see ROUTES) */
        if (!g.rec) return true;
        /* also when the first reader left much of the line's ink unread: a Latin reading of an Arabic line can come back
           as just its digits ("1 88213") with a high score (benchmark B, fr-ar-poor) */
        return first.cal < 0.5 || (!g.v6 && hasScript(first.text, g.script)) || g.always && groups.length === 1 || (!g.v6 && unreadInk(first, first.step || 8) > UNREAD);
      });
      if (!mine.length) return;
      if (g !== primaryGroup && g.rec) extra[g.rec] = { g: g, idxs: mine };
      if (opts.lineReader && (g.always || g.below != null || !g.rec)) mine.forEach(function (i) { tessJobs.push({ i: i, g: g }); });
    });
    for (var rk in extra) { if (signal && signal.aborted) throw abortErr(); await paddleRead(extra[rk].g, extra[rk].idxs); }
    var tTess = 0;
    for (var j = 0; j < tessJobs.length; j++) {
      if (signal && signal.aborted) throw abortErr();
      var job = tessJobs[j], ts = tessStrip(prep.canvas, quads[job.i]), t1 = performance.now(), r = null;
      try { r = await opts.lineReader(ts.canvas, { lang: job.g.tess.join('+'), psm: '7', params: { preserve_interword_spaces: '0' } }); } catch (e) { if (isAbort(e)) throw e; r = null; }
      tTess += performance.now() - t1;
      if (r && r.text != null) {
        var sc = (r.confidence || 0) / 100;
        var tc = { engine: 'tesseract', group: job.g, text: String(r.text), words: r.words || [], score: sc, cal: calibrate('tesseract', sc), aff: quadAffine(quads[job.i], ts.W, TESS_H), pad: ts.pad, dir: job.g.rtl ? 'rtl' : 'ltr', script: job.g.script };
        if (!job.g.rec) tc.owns = ownsLine(tc, cands[job.i][0], rt.primary);
        cands[job.i].push(tc);
      }
      progress({ stage: 'check', fraction: (j + 1) / tessJobs.length });
    }
    /* 5. best reading per line, result lines in source pixels */
    var lines = [], items = [];
    quads.forEach(function (q, i) { var c = pick(cands[i]); if (c && c.text && c.text.trim()) items.push({ cand: c, quad: q }); });
    /* lines the line finder ran across a column gutter are cut there (splitAtGutters) */
    if (!rt.cjk && !rt.rtl) items = splitAtGutters(items);
    items.forEach(function (it) {
      var c = it.cand, q = it.quad;
      var ln = buildLine(c, q, prep, opts);
      if (ln.text) lines.push(ln);
    });
    if (groups.some(function (g) { return g.join; })) lines = joinRtlPieces(lines, 2.5);
    /* 6. reading order */
    /* order in the page's own frame: a photo taken at an angle tilts every line, and tilted boxes overlap */
    var med = median(lines.map(function (l) { return l.angle; })) * Math.PI / 180, cr = Math.cos(-med), sr = Math.sin(-med);
    var frame = lines.map(function (l) {
      var p = l.quad.map(function (pt) { return [pt[0] * cr - pt[1] * sr, pt[0] * sr + pt[1] * cr]; });
      return { x0: Math.min(p[0][0], p[3][0]), y0: Math.min(p[0][1], p[1][1]), x1: Math.max(p[1][0], p[2][0]), y1: Math.max(p[2][1], p[3][1]), rtl: l.dir === 'rtl', words: CJK_LINE[l.script] ? null : l.words.length };
    });
    /* words cut off at the picture's side edges are read last (edgeFragments), in their own blocks */
    var edge = edgeFragments(lines.map(function (l, i) { return Object.assign({}, l.bbox, { words: frame[i].words }); }), prep.srcW), isEdge = {};
    edge.forEach(function (i) { isEdge[i] = 1; });
    var blocks = [];
    [lines.map(function (l, i) { return i; }).filter(function (i) { return !isEdge[i]; }), edge].forEach(function (set) {
      xyCut(set.map(function (i) { return frame[i]; })).forEach(function (b) { b.lines = b.lines.map(function (k) { return set[k]; }); blocks.push(b); });
    });
    var ordered = [], outBlocks = [], words = [], min = opts.minConfidence == null ? 0 : opts.minConfidence, engines = {};
    blocks.forEach(function (b) {
      var ids = [];
      /* the box in source pixels: the union of its lines' boxes (xyCut's box is in the deskewed frame) */
      var box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
      b.lines.forEach(function (li) {
        var lb = lines[li].bbox;
        box.x0 = Math.min(box.x0, lb.x0); box.y0 = Math.min(box.y0, lb.y0); box.x1 = Math.max(box.x1, lb.x1); box.y1 = Math.max(box.y1, lb.y1);
        ids.push(ordered.length); ordered.push(lines[li]);
      });
      outBlocks.push({ bbox: box, lines: ids, dir: b.dir });
    });
    var chars = 0, confSum = 0;
    ordered.forEach(function (l, li) {
      engines[l.engine] = 1;
      l.words.forEach(function (w) { w.line = li; if (w.text.trim() && w.confidence >= min) words.push(w); });
      chars += l.text.length; confSum += l.confidence * l.text.length;
      delete l.score;
    });
    var text = outBlocks.map(function (b) { return b.lines.map(function (i) { return ordered[i].text; }).join('\n'); }).join('\n\n');
    var e = Object.keys(engines), engine = e.length > 1 ? 'hybrid' : e[0] || (rt.primary ? 'paddle' : 'hybrid');
    var tEnd = performance.now();
    progress({ stage: 'done', fraction: 1 });
    idle();
    var langKey = rt.langs.join('+');
    return { text: text, words: words, lines: ordered, blocks: outBlocks, found: quads.length, confidence: chars ? confSum / chars : 0, width: prep.srcW, height: prep.srcH,
      ms: Math.round(tEnd - t0), skew: prep.skew, lang: langKey, langs: rt.langs.slice(), engine: engine, tier: rt.tier,
      route: { det: rt.det, rec: rt.rec.slice(), tess: rt.tess.slice(), primary: rt.primary },
      prep: { skew: prep.skew, flattened: prep.flattened, scale: prep.scale },
      timings: { loadMs: Math.round(tLoad - t0), detMs: Math.round(tDet - tLoad), readMs: Math.round(tEnd - tDet - tTess), lineReaderMs: Math.round(tTess), ep: info.ep, detInput: [ds.w, ds.h], detInferMs: Math.round(det.ms || 0) } };
  }

  LE.ocrPaddle = {
    MODELS: MODELS,
    ROUTES: ROUTES,
    DET_LIMIT: DET_LIMIT,
    CAL: CAL,
    SPACE: SPACE,
    model: function (id) { return BY_ID[id] || null; },
    route: route,
    files: function (langs, tier, o) { return routeFiles(route(langs, tier), o).map(function (m) { return { id: m.id, bytes: m.bytes, key: m.key, label: m.label }; }); },
    plan: plan,
    load: function (o) { o = o || {}; return load(route(o.langs || o.lang, o.tier), o); },
    recognize: recognize,
    unload: function () { kill(); dicts = {}; },
    isLoaded: function () { return worker ? Object.keys(sessions) : null; },
    config: function (o) { if (o && o.root) cfg.root = new URL(o.root, global.location.href).href; if (o && o.worker) cfg.worker = new URL(o.worker, global.location.href).href; return cfg; },
    _internals: {
      normDet: normDet, detSize: detSize, convexHull: convexHull, minAreaRect: minAreaRect, normRect: normRect, unclipRect: unclipRect,
      rectCorners: rectCorners, pointInQuad: pointInQuad, dbBoxes: dbBoxes, quadAffine: quadAffine, invAffine: invAffine, applyAffine: applyAffine,
      stripWidth: stripWidth, splitPoints: splitPoints, normRec: normRec, argmaxRows: argmaxRows, ctcDecode: ctcDecode, ctcGreedy: ctcGreedy,
      reverseRtl: reverseRtl, wordsFromChars: wordsFromChars, scriptOf: scriptOf, scriptCounts: scriptCounts, calibrate: calibrate,
      estimateSkew: estimateSkew, flattenShading: flattenShading, cleanLine: cleanLine, orderRows: orderRows, xyCut: xyCut, edgeFragments: edgeFragments, splitAtGutters: splitAtGutters,
      stripInk: stripInk, inkRect: inkRect, addSpaces: addSpaces, letterRatios: letterRatios, allowedChars: allowedChars, allowMask: allowMask, fixDigits: fixDigits, blankRun: blankRun, spaceRatios: spaceRatios,
      joinRtlPieces: joinRtlPieces, unreadInk: unreadInk, pick: pick, ownsLine: ownsLine, route: route, routeFiles: routeFiles, RTL_SCRIPT: RTL_SCRIPT,
      idleArmed: function () { return !!idleT; }
    }
  };
})(window);

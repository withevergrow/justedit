'use strict';
/* assets/data/models.json (scripts/build.js modelCatalogue): every model file pinned by sha256 and bytes, built from the
   feature catalogues; the build refuses entries it cannot trust (spec S1, S11), and sw.js never touches other origins (S21). */
const fs = require('fs');
const path = require('path');
const build = require('../scripts/build.js');
const cases = {};

const HEX = 'a'.repeat(64);
const fixture = (body) => build.modelCatalogue({ files: ['fixture.js'], read: () => body, exists: () => false, warn() {} });
const throwsLike = (h, fn, re, what) => {
  let err = null;
  try { fn(); } catch (e) { err = e; }
  h.assert(err, what + ': the build did not fail');
  h.assert(re.test(err.message), what + ': ' + err.message);
};

cases['models.json matches the catalogues (no drift) and stays out of the precache'] = async ({ h }) => {
  const onDisk = JSON.parse(fs.readFileSync(path.join(build.ROOT, build.MODELS_JSON), 'utf8'));
  const fresh = build.modelCatalogue({ warn() {} });
  h.assert(JSON.stringify(onDisk) === JSON.stringify(fresh), 'models.json is stale: run node scripts/build.js');
  const ids = fresh.models.map((m) => m.id);
  ['u2netp', 'yolos_tiny_q8', 'minilm-l6-q8', 'realesr-general-x4v3', 'ben2-1024-fp16', 'ocr-eng', 'face_detector'].forEach((id) => h.assert(ids.includes(id), 'missing ' + id));
  /* Every sha256 written in a catalogue's source appears with the same bytes. */
  for (const rel of build.MODEL_CATALOGUES) {
    for (const e of build.scanModelCatalogue(rel, fs.readFileSync(path.join(build.ROOT, rel), 'utf8'))) {
      if (!e.sha256) continue;
      const m = fresh.models.find((x) => x.key === e.key);
      h.assert(m, e.key + ' not in models.json');
      h.assert.equal(m.sha256, e.sha256, e.key + ' sha256');
      if (e.bytes) h.assert.equal(m.bytes, e.bytes, e.key + ' bytes');
    }
  }
  fresh.models.forEach((m) => {
    h.assert(/^[0-9a-f]{64}$/.test(m.sha256) && m.bytes > 0 && m.sources.length, m.id + ' not pinned');
    h.assert(!/\.(m?js|wasm)$/.test(m.key), m.id + ' is code');
  });
  h.assert(build.ON_DEMAND.test(build.MODELS_JSON), 'models.json would be precached');
  h.assert(!build.precacheList().includes('./' + build.MODELS_JSON), 'models.json is in the precache');
};

cases['sw.js keeps the cross-origin early return'] = async ({ h }) => {
  const src = build.swSource({ files: [], expert: [], parts: { parts: {}, bytes: {}, full: true, limit: 1 } });
  h.assert(/if \(url\.origin !== self\.location\.origin\) return;/.test(src), 'cross-origin guard missing from sw.js');
  const at = src.indexOf("self.addEventListener('fetch'"), guard = src.indexOf('url.origin !== self.location.origin', at);
  h.assert(at > 0 && guard > at && guard - at < 200, 'guard is not the first thing the fetch handler does');
};

cases['a well-formed fixture catalogue passes'] = async ({ h }) => {
  const j = fixture("{ id: 'x', path: 'assets/models/x.onnx', bytes: 1234, sha256: '" + HEX + "', sources: [{ host: 'huggingface', url: 'https://huggingface.co/a/resolve/1/x.onnx' }, { host: 'site', url: 'models/" + HEX + "/x.onnx' }] }");
  h.assert.equal(j.models.length, 1);
  h.assert.equal(j.models[0].sources.length, 2);
};

cases['NEGATIVE missing sha256 fails the build'] = async ({ h }) => {
  throwsLike(h, () => fixture("{ id: 'x', path: 'assets/models/x.onnx', bytes: 1234, sources: [{ host: 'huggingface', url: 'https://huggingface.co/a/x.onnx' }] }"), /sha256/, 'no sha256');
  throwsLike(h, () => fixture("{ id: 'x', path: 'assets/models/x.onnx', bytes: 1234, sha256: 'abc', sources: [{ host: 'huggingface', url: 'https://huggingface.co/a/x.onnx' }] }"), /sha256/, 'short sha256');
  throwsLike(h, () => fixture("{ id: 'x', path: 'assets/models/x.onnx', bytes: 0, sha256: '" + HEX + "', sources: [{ host: 'huggingface', url: 'https://huggingface.co/a/x.onnx' }] }"), /byte size/, 'no bytes');
};

cases['NEGATIVE key ../x.onnx fails the build'] = async ({ h }) => {
  throwsLike(h, () => fixture("{ path: 'assets/models/../x.onnx', bytes: 1234, sha256: '" + HEX + "', sources: [{ host: 'huggingface', url: 'https://huggingface.co/a/x.onnx' }] }"), /plain relative path/, '..');
  throwsLike(h, () => build.validateModelEntries([{ key: '../x.onnx', sha256: HEX, bytes: 1, sources: [{ url: 'https://h/x' }] }]), /plain relative path/, '../ key');
  throwsLike(h, () => build.validateModelEntries([{ key: '/x.onnx', sha256: HEX, bytes: 1, sources: [{ url: 'https://h/x' }] }]), /plain relative path/, 'leading /');
  throwsLike(h, () => build.validateModelEntries([{ key: 'a\\x.onnx', sha256: HEX, bytes: 1, sources: [{ url: 'https://h/x' }] }]), /plain relative path/, 'backslash');
};

cases['NEGATIVE an http: source fails the build'] = async ({ h }) => {
  throwsLike(h, () => fixture("{ path: 'assets/models/x.onnx', bytes: 1234, sha256: '" + HEX + "', sources: [{ host: 'huggingface', url: 'http://huggingface.co/a/x.onnx' }] }"), /not https/, 'http source');
  throwsLike(h, () => build.validateModelEntries([{ key: 'x.onnx', sha256: HEX, bytes: 1, sources: [{ url: '//evil.example/x' }] }]), /not https/, 'protocol-relative');
  throwsLike(h, () => build.validateModelEntries([{ key: 'x.onnx', sha256: HEX, bytes: 1, sources: [{ url: '../../x' }] }]), /plain relative/, 'relative escape');
};

cases['NEGATIVE a .wasm (or .js) key fails the build'] = async ({ h }) => {
  throwsLike(h, () => fixture("{ path: 'assets/models/x.wasm', bytes: 1234, sha256: '" + HEX + "', sources: [{ host: 'huggingface', url: 'https://huggingface.co/a/x.wasm' }] }"), /never a model file/, '.wasm');
  throwsLike(h, () => build.validateModelEntries([{ key: 'assets/models/x.mjs', sha256: HEX, bytes: 1, sources: [{ url: 'https://h/x' }] }]), /never a model file/, '.mjs');
};

module.exports = cases;

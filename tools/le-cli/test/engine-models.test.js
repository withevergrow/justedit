'use strict';
/* The model store behind the engine and behind serve's /api/<t>/models/<key>.
   Usage: node tools/le-cli/test/engine-models.test.js   (TEST_CASE=<substring> runs matching cases)
   A made-up catalogue entry (random bytes, its real sha256) stands in for a model, so nothing is downloaded. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const assert = require('assert');

const LIB = path.join(__dirname, '..', 'lib');
const REPO = path.resolve(__dirname, '..', '..', '..');
const HOME_TMP = fs.mkdtempSync(path.join(os.homedir(), '.le-engine-models-test-'));
process.env.LE_RUNTIME_DIR = path.join(HOME_TMP, 'run');
process.env.LE_QUIET = '1';
process.env.LE_NO_ICACLS = '1';
if (!process.env.LE_BROWSER) { try { process.env.LE_BROWSER = require(path.join(REPO, 'tests', 'lib', 'cli-browser')).browserPath(); } catch (e) { /* engine finds one */ } }
const M = require(path.join(LIB, 'models'));
const { Service } = require(path.join(LIB, 'service'));

const cases = [];
const test = (name, fn) => cases.push({ name, fn });

const BYTES = crypto.randomBytes(300 * 1024);
const SHA = crypto.createHash('sha256').update(BYTES).digest('hex');
const KEY = 'assets/models/test-engine/fake-model.onnx';
const ENTRY = { id: 'test-fake', key: KEY, sha256: SHA, bytes: BYTES.length, licence: 'test', catalogue: 'test', sources: ['https://huggingface.co/le/test/resolve/0123456789abcdef0123456789abcdef01234567/fake-model.onnx'] };
/* What the studio's loader is given for this model: Hugging Face first, then this site's own copy (the store). */
const BROWSER_ENTRY = { id: ENTRY.id, key: KEY, bytes: ENTRY.bytes, sha256: SHA, label: 'test', sources: [{ url: ENTRY.sources[0], host: 'huggingface' }, { url: KEY, host: 'site' }] };

let n = 0;
function seededStore(tag) {
  const root = path.join(HOME_TMP, 'store-' + tag + '-' + (n++));
  fs.mkdirSync(path.join(root, 'sha256'), { recursive: true });
  fs.writeFileSync(path.join(root, M.MARKER), 'justedit model store\n');
  fs.writeFileSync(path.join(root, 'sha256', SHA), BYTES);
  const store = M.createStore({ root, siteRoot: null, catalogue: [ENTRY] });
  /* Count what the store serves. */
  const orig = store.serveHandler;
  store.served = 0;
  store.serveHandler = (prefix, o) => { const h = orig(prefix, o); return (req, res, url) => { const r = h(req, res, url); if (r && res.statusCode === 200) store.served++; return r; }; };
  return { root, store, file: path.join(root, 'sha256', SHA) };
}
/* Loads le-model-fetch.js into a page of the engine and fetches BROWSER_ENTRY. → { ok, source, bytes } or { ok:false, code } */
async function fetchInEngine(svc) {
  return svc.engine.evaluate('models-test', `(async () => {
    if (!(window.LE && LE.modelFetch)) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = '../assets/js/le-model-fetch.js'; s.onload = ok; s.onerror = () => no(new Error('script')); document.head.appendChild(s); });
    try { const r = await LE.modelFetch.get(${JSON.stringify(BROWSER_ENTRY)}); return { ok: true, source: r.source, cached: r.cached, bytes: r.buf.byteLength }; }
    catch (e) { return { ok: false, code: e.code, message: String(e.message).slice(0, 300) }; }
  })()`);
}
const nonHf = (blocked) => blocked.filter((b) => !/(^|\.)huggingface\.co$|(^|\.)hf\.co$/.test(b.host));

test('[browser] full store: the model is served from the store, blocked holds only the HF attempt', async () => {
  const s = seededStore('full');
  const svc = new Service({ root: HOME_TMP, models: s.store, maxPages: 2 });
  try {
    const r = await fetchInEngine(svc);
    assert.ok(r.ok, JSON.stringify(r));
    assert.strictEqual(r.source, 'site');
    assert.strictEqual(r.bytes, BYTES.length);
    assert.strictEqual(s.store.served, 1);
    assert.ok(svc.engine.blocked.some((b) => b.host === 'huggingface.co'), 'the HF attempt was blocked by the seal');
    assert.deepStrictEqual(nonHf(svc.engine.blocked), []);
  } finally { await svc.close(); }
});

test('[browser] a second engine on the same store reads the same file: no download, nothing but HF blocked', async () => {
  const s = seededStore('second');
  const before = fs.statSync(s.file).ino;
  for (let i = 0; i < 2; i++) {
    const svc = new Service({ root: HOME_TMP, models: s.store, maxPages: 1 });
    try {
      const r = await fetchInEngine(svc);
      assert.ok(r.ok && r.source === 'site', JSON.stringify(r));
      assert.deepStrictEqual(nonHf(svc.engine.blocked), []);
    } finally { await svc.close(); }
  }
  assert.strictEqual(s.store.served, 2);
  assert.strictEqual(fs.statSync(s.file).ino, before, 'the store file was not replaced');
  assert.deepStrictEqual(fs.readdirSync(path.join(s.root, 'sha256')), [SHA], 'no .part or extra files');
});

test('[browser] negative: a tampered store file is never handed to the page; the fetch fails with integrity/missing', async () => {
  const s = seededStore('tamper');
  const bad = Buffer.from(BYTES); bad[1000] ^= 0xff;
  fs.writeFileSync(s.file, bad);
  const svc = new Service({ root: HOME_TMP, models: s.store, maxPages: 1 });
  try {
    /* Spy: nothing may reach an ONNX session if the bytes are refused. */
    await svc.engine.evaluate('models-test', 'window.__onnxCalls = 0; window.ort = { InferenceSession: { create: function () { window.__onnxCalls++; return Promise.reject(new Error("spy")); } } }; true');
    const r = await fetchInEngine(svc);
    assert.strictEqual(r.ok, false, JSON.stringify(r));
    assert.ok(r.code === 'missing' || r.code === 'integrity' || r.code === 'download', 'code ' + r.code);
    assert.strictEqual(s.store.served, 0, 'tampered bytes were served');
    assert.ok(!fs.existsSync(s.file), 'the tampered file was deleted from the store');
    assert.strictEqual(await svc.engine.evaluate('models-test', 'window.__onnxCalls'), 0);
  } finally { await svc.close(); }
});

/* ---------- serve: /api/<t>/models/<key> ---------- */
function get(port, p, method, headers) {
  return new Promise((resolve, reject) => {
    const r = http.request({ host: '127.0.0.1', port, method: method || 'GET', path: p, headers: Object.assign({ Host: '127.0.0.1:' + port }, headers || {}) }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => { const buf = Buffer.concat(chunks); let j = null; try { j = JSON.parse(buf.toString('utf8')); } catch (e) { /* binary */ } resolve({ status: res.statusCode, headers: res.headers, buf, json: j }); });
    });
    r.on('error', reject);
    r.end();
  });
}
test('serve /api/<t>/models/<key>: verified bytes, exact key only, token-gated, no CORS; tampered -> model-missing', async () => {
  const s = seededStore('serve');
  const { Hub } = require(path.join(LIB, 'serve'));
  const svc = new Service({ root: HOME_TMP, models: s.store });
  const hub = new Hub({ root: HOME_TMP, share: false, service: svc });
  await hub.start();
  const port = hub.server.port, api = '/api/' + hub.token + '/models/';
  try {
    const ok = await get(port, api + KEY, 'GET', { Origin: 'http://127.0.0.1:' + port });
    assert.strictEqual(ok.status, 200);
    assert.strictEqual(crypto.createHash('sha256').update(ok.buf).digest('hex'), SHA);
    assert.strictEqual(ok.headers['access-control-allow-origin'], undefined);
    assert.strictEqual(ok.headers['cross-origin-resource-policy'], 'same-origin');
    const head = await get(port, api + KEY, 'HEAD');
    assert.strictEqual(head.status, 200);
    assert.strictEqual(Number(head.headers['content-length']), BYTES.length);
    /* Not an oracle and never a download trigger. */
    for (const p of ['assets/models/test-engine/other.onnx', 'assets/models/test-engine/fake-model.onnx%00', 'assets/models/test-engine/FAKE-MODEL.onnx', '..%2F..%2Fsecrets%2Fx', SHA, 'sha256/' + SHA]) {
      const r = await get(port, api + p);
      assert.ok(r.status === 404, p + ' -> ' + r.status);
      assert.ok(!r.json || r.json.code === 'model-missing' || r.json.error === 'model-missing' || r.json.code === 'not-found', p + ': ' + JSON.stringify(r.json));
    }
    assert.strictEqual((await get(port, '/api/wrongtokenwrongtoken1234/models/' + KEY)).status, 401);
    assert.strictEqual((await get(port, api + KEY, 'POST')).status, 405);
    /* The same file is not on a static path (no store bytes outside /api/). */
    const stat = await get(port, '/' + KEY);
    assert.strictEqual(stat.status, 404);
    /* Tamper: refused and removed, the answer says which model is missing. */
    const bad = Buffer.from(BYTES); bad[7] ^= 1;
    fs.writeFileSync(s.file, bad);
    const t = await get(port, api + KEY);
    assert.strictEqual(t.status, 404);
    assert.ok(t.json && (t.json.error === 'model-missing' || t.json.code === 'model-missing'), JSON.stringify(t.json));
    assert.strictEqual(t.json.id, ENTRY.id);
    assert.ok(!fs.existsSync(s.file));
  } finally { await hub.close(); }
});

test('engine serves store models only under its own secret prefix, with no fallthrough for non-model paths', async () => {
  const s = seededStore('prefix');
  const h = s.store.serveHandler('/abc', { fallthrough: true });
  const fake = () => { const res = { statusCode: 0, headers: null, writeHead(c, hd) { this.statusCode = c; this.headers = hd; }, end() {} }; return res; };
  assert.strictEqual(h({ method: 'GET' }, fake(), '/abc/assets/js/le-design.js'), false, 'non-model path falls through to site files');
  assert.strictEqual(h({ method: 'GET' }, fake(), '/other/' + KEY), false, 'other prefix');
  assert.strictEqual(h({ method: 'POST' }, fake(), '/abc/' + KEY), false);
  const res = fake();
  res.on = () => res; res.once = () => res; res.emit = () => true; res.write = () => true;
  /* A HEAD needs no stream. */
  assert.strictEqual(h({ method: 'HEAD' }, res, '/abc/' + KEY), true);
  assert.strictEqual(res.statusCode, 200);
  fs.unlinkSync(s.file);
  assert.strictEqual(h({ method: 'GET' }, fake(), '/abc/' + KEY), false, 'absent model falls through (the site copy or 404)');
});

(async () => {
  const want = process.env.TEST_CASE || '';
  let pass = 0, failN = 0;
  for (const c of cases) {
    if (want && c.name.indexOf(want) < 0) continue;
    const t = Date.now();
    try { await c.fn(); pass++; process.stdout.write('  ok   ' + c.name + ' (' + (Date.now() - t) + ' ms)\n'); } catch (e) {
      failN++; process.stdout.write('  FAIL ' + c.name + '\n       ' + String(e && e.stack || e).split('\n').slice(0, 6).join('\n       ') + '\n');
    }
  }
  try { fs.rmSync(HOME_TMP, { recursive: true, force: true }); } catch (e) { /* busy on Windows */ }
  process.stdout.write(pass + ' passed, ' + failN + ' failed\n');
  process.exit(failN ? 1 : 0);
})();

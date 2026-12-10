'use strict';
/* LE.modelFetch (assets/js/le-model-fetch.js): one download for concurrent callers, privacy of requests, and the integrity
   rules every model byte goes through (spec S1, S2): tampered, oversize, short and unpinned files are refused. */
const crypto = require('crypto');
const cases = {};

const BYTES = 256 * 1024;
const good = (() => { const b = Buffer.alloc(BYTES); for (let i = 0; i < BYTES; i++) b[i] = (i * 31 + 7) & 255; return b; })();
const SHA = crypto.createHash('sha256').update(good).digest('hex');
const HF = 'https://huggingface.co/le-test/model/resolve/0000000000000000000000000000000000000000/model.onnx';

async function page(browser, base, h) {
  const p = await h.open(browser, base, '/offline.html', 'desktop');
  await p.addScriptTag({ url: base + '/assets/js/le-model-fetch.js' });
  await p.waitForFunction(() => window.LE && LE.modelFetch);
  await p.evaluate(async () => { await caches.delete('le-models-v1'); });
  return p;
}
const entry = (key, sources, extra) => Object.assign({ id: 'test-model', key, bytes: BYTES, sha256: SHA, sources }, extra || {});
const cors = { 'access-control-allow-origin': '*', 'content-type': 'application/octet-stream' };

cases['two concurrent gets make one network fetch, and each caller gets its own buffer'] = async ({ browser, base, h }) => {
  const p = await page(browser, base, h);
  let hits = 0;
  await p.route(/huggingface\.co\/le-test\//, async (r) => { hits++; await new Promise((res) => setTimeout(res, 150)); r.fulfill({ status: 200, headers: cors, body: good }); });
  const out = await p.evaluate(async (e) => {
    const [a, b] = await Promise.all([LE.modelFetch.get(e), LE.modelFetch.get(e)]);
    const same = a.buf === b.buf;
    const w = new Worker(URL.createObjectURL(new Blob(['onmessage=function(){}'])));
    w.postMessage(a.buf, [a.buf]); w.terminate();   /* moving one caller's buffer leaves the other's intact */
    return { same, aLen: a.buf.byteLength, bLen: b.buf.byteLength, src: [a.source, b.source], shared: b.shared, inflight: LE.modelFetch.inflight() };
  }, entry('assets/models/test/dedupe.onnx', [{ host: 'huggingface', url: HF }]));
  h.assert.equal(hits, 1, 'network fetches');
  h.assert.equal(out.same, false, 'callers share one ArrayBuffer');
  h.assert.equal(out.aLen, 0, 'transferred buffer not detached');
  h.assert.equal(out.bLen, BYTES, 'second caller lost its bytes');
  h.assert.equal(out.shared, true);
  h.assert.equal(out.inflight, 0, 'in-flight map not cleared');
};

cases['requests send no referrer and no cookies, and a second get is a verified cache hit'] = async ({ browser, base, h }) => {
  const p = await page(browser, base, h);
  await p.context().addCookies([{ name: 'track', value: '1', domain: 'huggingface.co', path: '/', secure: true, sameSite: 'None' }]);
  const seen = [];
  await p.route(/huggingface\.co\/le-test\//, (r) => { seen.push(r.request().headers()); r.fulfill({ status: 200, headers: cors, body: good }); });
  const e = entry('assets/models/test/privacy.onnx', [{ host: 'huggingface', url: HF }]);
  const first = await p.evaluate((x) => LE.modelFetch.get(x).then((r) => r.source), e);
  const second = await p.evaluate((x) => LE.modelFetch.get(x).then((r) => r.source), e);
  h.assert.equal(first, 'huggingface');
  h.assert.equal(second, 'cache');
  h.assert.equal(seen.length, 1);
  h.assert(!seen[0].referer, 'referer sent: ' + seen[0].referer);
  h.assert(!seen[0].cookie, 'cookie sent: ' + seen[0].cookie);
};

cases['a corrupt cache entry is deleted and fetched again'] = async ({ browser, base, h }) => {
  const p = await page(browser, base, h);
  let hits = 0;
  await p.route(/\/assets\/models\/test\/corrupt\.onnx$/, (r) => { hits++; r.fulfill({ status: 200, headers: cors, body: good }); });
  const out = await p.evaluate(async (e) => {
    const c = await caches.open('le-models-v1');
    const bad = new Uint8Array(e.bytes); bad[0] = 1;
    await c.put(new URL(e.key, location.origin + '/').href, new Response(bad));
    const r = await LE.modelFetch.get(e, { root: location.origin + '/' });
    const kept = await (await c.match(new URL(e.key, location.origin + '/').href)).arrayBuffer();
    return { source: r.source, ok: await LE.modelFetch.verify(kept, e) };
  }, entry('assets/models/test/corrupt.onnx', [{ host: 'site', url: 'assets/models/test/corrupt.onnx' }]));
  h.assert.equal(hits, 1);
  h.assert.equal(out.source, 'site');
  h.assert.equal(out.ok, true, 'stored copy is not the verified file');
};

cases['NEGATIVE tampered site copy of the right length is refused, the next source is used, nothing bad is cached'] = async ({ browser, base, h }) => {
  const p = await page(browser, base, h);
  const evil = Buffer.from(good); evil[1000] ^= 0xff;
  await p.route(/\/assets\/models\/test\/tamper\.onnx$/, (r) => r.fulfill({ status: 200, headers: cors, body: evil }));
  await p.route(/\/models\/[0-9a-f]{64}\/tamper\.onnx$/, (r) => r.fulfill({ status: 200, headers: cors, body: good }));
  const out = await p.evaluate(async (e) => {
    const r = await LE.modelFetch.get(e, { root: location.origin + '/' });
    return { source: r.source, len: r.buf.byteLength };
  }, entry('assets/models/test/tamper.onnx', [{ host: 'site', url: 'assets/models/test/tamper.onnx' }, { host: 'site', url: 'models/' + SHA + '/tamper.onnx' }]));
  h.assert.equal(out.len, BYTES);
  /* only a tampered source: integrity error, and the cache stays empty */
  const only = await p.evaluate(async (e) => {
    await caches.delete('le-models-v1');
    try { await LE.modelFetch.get(e, { root: location.origin + '/' }); return 'resolved'; } catch (x) { return { code: x.code, cached: await LE.modelFetch.isCached(e, location.origin + '/') }; }
  }, entry('assets/models/test/tamper.onnx', [{ host: 'site', url: 'assets/models/test/tamper.onnx' }]));
  h.assert.equal(only.code, 'integrity');
  h.assert.equal(only.cached, false, 'tampered bytes were cached');
};

cases['NEGATIVE oversize stream is cut at the recorded size and reported as integrity'] = async ({ browser, base, h }) => {
  const p = await page(browser, base, h);
  const big = Buffer.concat([good, Buffer.alloc(1024 * 1024, 7)]);
  await p.route(/huggingface\.co\/le-test\//, (r) => r.fulfill({ status: 200, headers: cors, body: big }));
  const out = await p.evaluate(async (e) => {
    const allocs = [], U = window.Uint8Array;
    window.Uint8Array = new Proxy(U, { construct(t, args) { if (typeof args[0] === 'number') allocs.push(args[0]); return Reflect.construct(t, args); } });
    let code = null, msg = '';
    try { await LE.modelFetch.get(e); } catch (x) { code = x.code; msg = x.message; }
    window.Uint8Array = U;
    return { code, msg, maxAlloc: Math.max.apply(null, allocs.concat([0])) };
  }, entry('assets/models/test/big.onnx', [{ host: 'huggingface', url: HF }]));
  h.assert.equal(out.code, 'integrity');
  h.assert(/more than the recorded size/.test(out.msg), out.msg);
  h.assert(out.maxAlloc <= BYTES, 'allocated ' + out.maxAlloc);
};

cases['NEGATIVE short stream is rejected'] = async ({ browser, base, h }) => {
  const p = await page(browser, base, h);
  await p.route(/huggingface\.co\/le-test\//, (r) => r.fulfill({ status: 200, headers: cors, body: good.subarray(0, BYTES - 10) }));
  const code = await p.evaluate((e) => LE.modelFetch.get(e).then(() => 'resolved', (x) => x.code), entry('assets/models/test/short.onnx', [{ host: 'huggingface', url: HF }]));
  h.assert.equal(code, 'integrity');
};

cases['NEGATIVE entry without sha256 (or size) is refused before any network request'] = async ({ browser, base, h }) => {
  const p = await page(browser, base, h);
  let hits = 0;
  await p.route(/le-test|\/assets\/models\/test\//, (r) => { hits++; r.fulfill({ status: 200, headers: cors, body: good }); });
  const codes = await p.evaluate(async (e) => {
    const a = await LE.modelFetch.get(Object.assign({}, e, { sha256: undefined })).then(() => 'resolved', (x) => x.code);
    const b = await LE.modelFetch.get(Object.assign({}, e, { sha256: 'abc' })).then(() => 'resolved', (x) => x.code);
    const c = await LE.modelFetch.get(Object.assign({}, e, { bytes: 0 })).then(() => 'resolved', (x) => x.code);
    return [a, b, c];
  }, entry('assets/models/test/nosha.onnx', [{ host: 'huggingface', url: HF }]));
  h.assert.equal(codes.join(), 'integrity,integrity,integrity');
  h.assert.equal(hits, 0, 'a request was made');
};

cases['an absent backup copy (404) fails gracefully as missing'] = async ({ browser, base, h }) => {
  const p = await page(browser, base, h);
  const code = await p.evaluate((e) => LE.modelFetch.get(e, { root: location.origin + '/' }).then(() => 'resolved', (x) => x.code),
    entry('assets/models/test/none.onnx', [{ host: 'site', url: 'models/' + SHA + '/none.onnx' }]));
  h.assert.equal(code, 'missing');
};

cases['every model starts with Hugging Face (app-shipped reader data with this site) and ends with the backup at https://agents.justedit.io/models/<sha256>/<file>'] = async ({ h }) => {
  const j = require('../assets/data/models.json');
  const remote = j.models.filter((m) => m.sources.some((s) => /^https:/.test(s.url)));
  /* Our own export with no public copy (docs/DEPLOY.md "Model downloads"): agents.justedit.io is its only source. Add nothing
     here that has a Hugging Face copy. */
  const NO_PUBLIC_COPY = ['gfpgan-1.4'];
  h.assert(remote.length >= 4, 'remote entries: ' + remote.length);
  remote.forEach((m) => {
    const last = m.sources[m.sources.length - 1];
    h.assert.equal(last.url, 'https://agents.justedit.io/models/' + m.sha256 + '/' + m.key.split('/').pop(), m.id + ' backup source');
    /* Owner's rule: Hugging Face first. The English text-reader data and the reader dictionaries ship with the app, so
       English reading needs no outside request: those start with this site's own copy. */
    const appShipped = m.key === 'assets/models/ocr/eng.traineddata' || /\.dict\.txt$/.test(m.key);
    if (appShipped) h.assert(m.sources[0].host === 'site' && !/^https:/.test(m.sources[0].url), m.id + ' starts with this site');
    else if (NO_PUBLIC_COPY.includes(m.id)) h.assert(m.sources.length === 1, m.id + ' has agents.justedit.io only; if it now has a public copy, take it out of NO_PUBLIC_COPY');
    else h.assert.equal(m.sources[0].host, 'huggingface', m.id + ' first source');
  });
};


cases['NEGATIVE pet brain fails closed (integrity) when crypto.subtle is missing'] = async ({ browser, base, h }) => {
  const p = await h.open(browser, base, '/offline.html', 'desktop');
  await p.route(/huggingface\.co|\/models\/|minilm/, (r) => r.fulfill({ status: 200, headers: cors, body: Buffer.alloc(16) }));
  const out = await p.evaluate(async (b) => {
    await caches.delete('le-models-v1').catch(() => {});
    Object.defineProperty(window.crypto, 'subtle', { value: undefined, configurable: true });
    await new Promise((res, rej) => { const s = document.createElement('script'); s.src = b + '/assets/js/le-model-fetch.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    await new Promise((res, rej) => { const s = document.createElement('script'); s.src = b + '/assets/js/le-pet-brain.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    const e = { id: 'x', key: 'assets/models/embed/minilm-l6-q8.onnx', bytes: 16, sha256: 'a'.repeat(64), sources: [{ host: 'site', url: 'assets/models/embed/minilm-l6-q8.onnx' }] };
    try { await LE.modelFetch.get(e); return 'loaded'; } catch (err) { return err.code; }
  }, base);
  h.assert.equal(out, 'integrity', 'no crypto.subtle -> integrity error');
  h.assert(/le-model-fetch/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'assets', 'js', 'le-pet-brain.js'), 'utf8')) &&
    !/crypto\.subtle\s*&&\s*hex/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'assets', 'js', 'le-pet-brain.js'), 'utf8')), 'pet brain downloads through le-model-fetch verify(), no skip-when-missing check');
};

cases['NEGATIVE CLI static server refuses a symlink that leads out of the served folder'] = async ({ h }) => {
  const fs = require('fs'), os = require('os'), path = require('path');
  const ss = require(path.join(__dirname, '..', 'tools', 'le-cli', 'lib', 'static-server.js'));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'le-ss-root-')), out = fs.mkdtempSync(path.join(os.tmpdir(), 'le-ss-out-'));
  fs.writeFileSync(path.join(out, 'secret.txt'), 'secret');
  fs.writeFileSync(path.join(root, 'ok.txt'), 'ok');
  let linked = true;
  try { fs.symlinkSync(path.join(out, 'secret.txt'), path.join(root, 'leak.txt')); } catch (e) { linked = false; }
  try { fs.symlinkSync(out, path.join(root, 'dir'), 'junction'); } catch (e) { /* no junctions */ }
  const s = await ss.start({ root, port: 0 });
  try {
    const get = (u) => fetch(s.origin + u).then((r) => r.status);
    h.assert.equal(await get('/ok.txt'), 200, 'plain file served');
    if (linked) h.assert.equal(await get('/leak.txt'), 404, 'file symlink out of root refused');
    if (fs.existsSync(path.join(root, 'dir'))) h.assert.equal(await get('/dir/secret.txt'), 404, 'directory link out of root refused');
  } finally { await s.close(); }
};

module.exports = cases;

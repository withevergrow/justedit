'use strict';
/* Model store tests (Step 3). Run: node tools/le-cli/test/models-store.test.js
   Uses a local http fixture (allowHttp is a test-only option; real pulls are https only). */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const assert = require('assert');
const { spawn } = require('child_process');
const M = require('../lib/models');

const POSIX = process.platform !== 'win32';
const BODY = Buffer.concat(Array.from({ length: 300 * 1024 / 32 }, (_, i) => crypto.createHash('sha256').update('le' + i).digest())); /* same in child processes */
const SHA = crypto.createHash('sha256').update(BODY).digest('hex');
const ENTRY = { id: 'm1', key: 'assets/models/test/m1.onnx', sha256: SHA, bytes: BODY.length, licence: 'test', sources: [] };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'le-ms-'));

/* Fixture: behaviour per path. Counts full GETs per path. */
let hits = {};
let fixture, base;
function startFixture() {
  return new Promise((r) => {
    fixture = http.createServer((req, res) => {
      const u = req.url;
      hits[u] = (hits[u] || 0) + 1;
      const range = /bytes=(\d+)-/.exec(req.headers.range || '');
      if (u === '/ok' || u === '/slow') {
        const etag = '"v1"';
        if (range && req.headers['if-range'] === etag) {
          const s = Number(range[1]);
          res.writeHead(206, { 'Content-Range': 'bytes ' + s + '-' + (BODY.length - 1) + '/' + BODY.length, ETag: etag });
          res.end(BODY.subarray(s)); return;
        }
        res.writeHead(200, { ETag: etag });
        if (u === '/slow') { res.write(BODY.subarray(0, 1000)); setTimeout(() => res.end(BODY.subarray(1000)), 800); return; }
        res.end(BODY); return;
      }
      if (u === '/newetag') { /* If-Range does not match: full 200 */
        if (range && req.headers['if-range'] === '"v2"') { res.writeHead(206, { 'Content-Range': 'bytes ' + range[1] + '-/' + BODY.length }); res.end(BODY.subarray(Number(range[1]))); return; }
        res.writeHead(200, { ETag: '"v2"' }); res.end(BODY); return;
      }
      if (u === '/badrange') { /* 206 with the wrong start once, then 200 */
        if (range) { res.writeHead(206, { 'Content-Range': 'bytes 0-' + (BODY.length - 1) + '/' + BODY.length, ETag: '"v1"' }); res.end(BODY); return; }
        res.writeHead(200, { ETag: '"v1"' }); res.end(BODY); return;
      }
      if (u === '/bad') { const b = Buffer.from(BODY); b[5] ^= 1; res.writeHead(200); res.end(b); return; }
      if (u === '/endless') { res.writeHead(200); const t = setInterval(() => { if (!res.write(crypto.randomBytes(64 * 1024))) {} }, 1); res.on('close', () => clearInterval(t)); return; }
      let m = /^\/hop(\d+)$/.exec(u);
      if (m) { const n = Number(m[1]); res.writeHead(302, { Location: n > 0 ? '/hop' + (n - 1) : '/ok' }); res.end(); return; }
      if (u === '/to-evil') { res.writeHead(302, { Location: 'http://evil.invalid/x' }); res.end(); return; }
      res.writeHead(404); res.end();
    });
    fixture.listen(0, '127.0.0.1', () => { base = 'http://127.0.0.1:' + fixture.address().port; r(); });
  });
}
function store(root, extra) {
  return M.createStore(Object.assign({ root, siteRoot: null, catalogue: [ENTRY], allowHttp: true, hosts: { huggingface: ['127.0.0.1'] }, statfs: () => ({ bavail: 1e12, bsize: 1 }), lockWaitMs: 20000 }, extra || {}));
}
const src = (p) => [{ host: 'huggingface', url: base + p }];
function fakeRes(handler) { /* drives the handler without a socket */
  return new Promise((r) => {
    const chunks = [];
    const res = new (require('stream').Writable)({ write(c, e, cb) { chunks.push(c); cb(); } });
    res.writeHead = (s, h) => { res.statusCode = s; res.h = h; };
    const end = res.end.bind(res);
    res.end = (b) => { if (b) chunks.push(Buffer.from(b)); end(); };
    res.on('finish', () => r({ status: res.statusCode, body: Buffer.concat(chunks) }));
    handler(res);
  });
}
const get = (h, url) => fakeRes((res) => { if (!h({ method: 'GET' }, res, url)) { res.writeHead(-1); res.end(); } });
async function pulled(root) { const s = store(root); await s.pull(['m1'], { sources: src('/ok') }); return s; }

const cases = {
  async 'serving twice hashes once (last-use touch keeps the memo)'() {
    const root = tmp(); const s = await pulled(root);
    const h = s.serveHandler('/m');
    const orig = crypto.createHash; let n = 0;
    crypto.createHash = function () { n++; return orig.apply(this, arguments); };
    try {
      for (let i = 0; i < 3; i++) { const r = await get(h, '/m/' + ENTRY.key); assert.strictEqual(r.status, 200); }
    } finally { crypto.createHash = orig; }
    assert.ok(n <= 1, 'hashed ' + n + ' times for 3 serves');
  },
  async 'pull copies a verified file from the site folder; a wrong one is not used'() {
    const site = tmp(); const f = path.join(site, ENTRY.key);
    fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, BODY);
    const root = tmp(); const s = store(root, { siteRoot: site });
    const [r] = await s.pull(['m1'], { sources: src('/404') });
    assert.strictEqual(r.status, 'copied', JSON.stringify(r));
    const bad = Buffer.from(BODY); bad[5] ^= 1; fs.writeFileSync(f, bad);
    const root2 = tmp(); const s2 = store(root2, { siteRoot: site });
    const [r2] = await s2.pull(['m1'], { sources: src('/ok') });
    assert.strictEqual(r2.status, 'downloaded');
  },
  async 'a failed pull names each URL tried'() {
    const root = tmp(); const s = store(root);
    let r = null; try { [r] = await s.pull(['m1'], { sources: src('/404') }); } catch (e) { r = e; }
    assert.ok(r && r.message.indexOf(base + '/404') >= 0, r.message);
  },
  async 'full download, verified and renamed'() {
    const root = tmp(); const s = store(root);
    const [r] = await s.pull(['m1'], { sources: src('/ok') });
    assert.strictEqual(r.status, 'downloaded');
    assert.ok(fs.existsSync(path.join(root, M.MARKER)));
    assert.deepStrictEqual(fs.readdirSync(path.join(root, 'sha256')), [SHA]);
    assert.strictEqual(s.list()[0].present, true);
    assert.strictEqual(s.list({ verify: true })[0].verified, true);
  },
  async 'Range resume appends from the .part size'() {
    const root = await prep(BODY.subarray(0, 1000), '"v1"');
    let seen = null;
    const s2 = store(root, { request: (u, h) => { seen = h; return new Promise((ok) => http.get(u, { headers: h }, ok)); } });
    const [r] = await s2.pull(['m1'], { sources: src('/ok') });
    assert.strictEqual(r.status, 'downloaded'); assert.strictEqual(seen.Range, 'bytes=1000-'); assert.strictEqual(seen['If-Range'], '"v1"');
    assert.strictEqual(hashFile(path.join(root, 'sha256', SHA)), SHA);
  },
  async 'If-Range mismatch restarts the download'() {
    const root = await prep(BODY.subarray(0, 5000), '"old"');
    const [r] = await store(root).pull(['m1'], { sources: src('/newetag') });
    assert.strictEqual(r.status, 'downloaded'); assert.strictEqual(hashFile(path.join(root, 'sha256', SHA)), SHA);
  },
  async '206 with the wrong Content-Range start is discarded and restarted'() {
    const root = await prep(BODY.subarray(0, 5000), '"v1"');
    const [r] = await store(root).pull(['m1'], { sources: src('/badrange') });
    assert.strictEqual(r.status, 'downloaded'); assert.strictEqual(hashFile(path.join(root, 'sha256', SHA)), SHA);
  },
  async 'resumed .part with spliced junk fails hash, retried once from zero'() {
    const junk = crypto.randomBytes(5000);
    const root = await prep(junk, '"v1"');
    const [r] = await store(root).pull(['m1'], { sources: src('/ok') });
    assert.strictEqual(r.status, 'downloaded'); assert.strictEqual(hashFile(path.join(root, 'sha256', SHA)), SHA);
  },
  async 'bad hash leaves no file and says integrity'() {
    const root = tmp();
    await assert.rejects(store(root).pull(['m1'], { sources: src('/bad') }), (e) => e.code === 'integrity' && /checksum/.test(e.message));
    assert.deepStrictEqual(fs.readdirSync(path.join(root, 'sha256')), []);
  },
  async 'byte cap: endless upstream is aborted at entry.bytes + 1'() {
    const root = tmp();
    await assert.rejects(store(root).pull(['m1'], { sources: src('/endless') }), (e) => { if (!/larger than the catalogue|too-large/.test(e.message)) console.log(e.message); return /larger than the catalogue|too-large/.test(e.message); });
    assert.deepStrictEqual(fs.readdirSync(path.join(root, 'sha256')), []);
  },
  async 'redirects: 5 hops fine, 6 refused, off-list host refused'() {
    await store(tmp()).pull(['m1'], { sources: src('/hop4') }); // 5 redirects
    await assert.rejects(store(tmp()).pull(['m1'], { sources: src('/hop5') }), /redirect-refused|Too many/);
    await assert.rejects(store(tmp()).pull(['m1'], { sources: src('/to-evil') }), /redirect-refused|host-not-allowed/);
  },
  'hop rules: http hop, evil-hf.co, hf.co.evil.com refused; HF/GitHub CDN allowed'() {
    const hf = M.HOSTS.huggingface, gh = M.HOSTS.github;
    assert.strictEqual(M.checkHop('http://huggingface.co/x', hf), 'not-https');
    assert.strictEqual(M.checkHop('https://evil-hf.co/x', hf), 'host-not-allowed');
    assert.strictEqual(M.checkHop('https://hf.co.evil.com/x', hf), 'host-not-allowed');
    assert.strictEqual(M.checkHop('https://evilhuggingface.co/x', hf), 'host-not-allowed');
    assert.strictEqual(M.checkHop('https://u:p@huggingface.co/x', hf), 'credentials-in-url');
    assert.strictEqual(M.checkHop('https://cdn-lfs-us-1.huggingface.co/x', hf), null);
    assert.strictEqual(M.checkHop('https://cas-bridge.xethub.hf.co/x', hf), null);
    assert.strictEqual(M.checkHop('https://release-assets.githubusercontent.com/x', gh), null);
    assert.strictEqual(M.checkHop('https://objects.githubusercontent.com.evil.com/x', gh), 'host-not-allowed');
    assert.strictEqual(M.checkHop('https://huggingface.co/x', gh), 'host-not-allowed');
  },
  'source order: Hugging Face, GitHub, justedit.io backup, then site key'() {
    const e = Object.assign({}, ENTRY, { sources: [{ host: 'site', url: 'assets/x' }, { host: 'github', url: 'https://github.com/a/b' }, { host: 'huggingface', url: 'https://huggingface.co/a/b' }] });
    assert.deepStrictEqual(M.sourcesOf(e).map((s) => s.url), ['https://huggingface.co/a/b', 'https://github.com/a/b',
      'https://agents.justedit.io/models/' + SHA + '/m1.onnx', 'https://justedit.io/assets/models/test/m1.onnx']);
  },
  async 'every source failing (backup absent) fails gracefully with download-failed'() {
    const root = tmp();
    await assert.rejects(store(root).pull(['m1'], { sources: [{ host: 'huggingface', url: base + '/nope' }, { host: 'huggingface', url: base + '/nope2' }] }), (e) => e.code === 'download-failed' && e.bytes === BODY.length);
  },
  async 'in-process dedupe: parallel pulls share one download'() {
    hits = {};
    const s = store(tmp());
    const rs = await Promise.all([1, 2, 3, 4, 5].map(() => s.pull(['m1'], { sources: src('/slow') })));
    assert.strictEqual(hits['/slow'], 1); assert.ok(rs.every((r) => r[0].bytes === BODY.length));
  },
  async 'two child processes produce exactly one download'() {
    hits = {};
    const root = tmp();
    const run = () => new Promise((ok, no) => {
      const c = spawn(process.execPath, [__filename, '--child', root, base + '/slow'], { stdio: ['ignore', 'pipe', 'inherit'] });
      let out = ''; c.stdout.on('data', (d) => { out += d; }); c.on('exit', (code) => code === 0 ? ok(out.trim()) : no(new Error('child exit ' + code)));
    });
    const outs = await Promise.all([run(), run()]);
    assert.strictEqual(hits['/slow'], 1, 'downloads: ' + hits['/slow']);
    assert.deepStrictEqual(outs.sort(), ['downloaded', 'present']);
  },
  async 'stale lock (dead pid) is taken over; planted live lock gives locked'() {
    const root = await prep(Buffer.alloc(0), '"v1"');
    const d = path.join(root, 'sha256');
    fs.writeFileSync(path.join(d, SHA + '.lock'), JSON.stringify({ pid: 999999, at: new Date().toISOString(), nonce: 'foreign' }));
    const [r] = await store(root).pull(['m1'], { sources: src('/ok') });
    assert.strictEqual(r.status, 'downloaded');
    fs.unlinkSync(path.join(d, SHA));
    const sleeper = spawn(process.execPath, ['-e', 'setTimeout(()=>{},20000)']);
    try {
      fs.writeFileSync(path.join(d, SHA + '.lock'), JSON.stringify({ pid: sleeper.pid, at: new Date().toISOString(), nonce: 'foreign' }));
      await assert.rejects(store(root).pull(['m1'], { sources: src('/ok'), lockWaitMs: 0 }), (e) => e.code === 'locked');
    } finally { sleeper.kill(); }
  },
  async 'low free space fails before downloading'() {
    hits = {};
    await assert.rejects(store(tmp(), { statfs: () => ({ bavail: 100, bsize: 4096 }) }).pull(['m1'], { sources: src('/ok') }), (e) => e.code === 'disk-full');
    assert.strictEqual(hits['/ok'], undefined);
  },
  async 'budget: over LE_MODELS_MAX needs yes'() {
    await assert.rejects(store(tmp(), { max: 1000 }).pull(['m1'], { sources: src('/ok') }), (e) => e.code === 'budget');
    const [r] = await store(tmp(), { max: 1000 }).pull(['m1'], { sources: src('/ok'), yes: true });
    assert.strictEqual(r.status, 'downloaded');
  },
  async 'serve: good file streams; tampered byte → 404 model-missing, deleted, no bytes'() {
    const root = tmp(); const s = await pulled(root);
    const h = s.serveHandler('/m');
    const ok = await get(h, '/m/' + ENTRY.key);
    assert.strictEqual(ok.status, 200); assert.ok(ok.body.equals(BODY));
    const f = path.join(root, 'sha256', SHA);
    const s2 = store(root); const h2 = s2.serveHandler('/m');
    const b = fs.readFileSync(f); b[10] ^= 1; fs.writeFileSync(f, b);
    const bad = await get(h2, '/m/' + ENTRY.key);
    assert.strictEqual(bad.status, 404); assert.strictEqual(JSON.parse(bad.body).error, 'model-missing'); assert.ok(!fs.existsSync(f));
  },
  async 'serve: same-size swap after first serve is re-hashed and refused'() {
    const root = tmp(); const s = await pulled(root); const h = s.serveHandler('/m');
    assert.strictEqual((await get(h, '/m/' + ENTRY.key)).status, 200);
    const f = path.join(root, 'sha256', SHA);
    const b = Buffer.from(BODY); b[0] ^= 1;
    fs.writeFileSync(f + '.x', b); fs.unlinkSync(f); fs.renameSync(f + '.x', f); // new ino and mtime, same size
    const r = await get(h, '/m/' + ENTRY.key);
    assert.strictEqual(r.status, 404); assert.ok(!fs.existsSync(f));
  },
  async 'serve: traversal and unknown keys → 404 with no store access'() {
    const s = await pulled(tmp()); const h = s.serveHandler('/m');
    for (const k of ['../../etc/passwd', '%2e%2e/%2e%2e/x', '..\\..\\x', '/etc/passwd', 'C:/Windows/win.ini', 'a\0b', 'assets/models/test/other.onnx', SHA, ENTRY.key + '/', '%61ssets/models/test/m1.onnx']) {
      const r = await get(h, '/m/' + k);
      assert.strictEqual(r.status, 404, k); assert.strictEqual(JSON.parse(r.body).error, 'model-missing');
    }
    assert.strictEqual(h({ method: 'GET' }, {}, '/other/x'), false);
  },
  async 'serve never downloads'() {
    hits = {};
    const h = store(tmp()).serveHandler('/m');
    assert.strictEqual((await get(h, '/m/' + ENTRY.key)).status, 404);
    assert.deepStrictEqual(hits, {});
  },
  async 'symlink/junction: linked file, linked sha256/ dir, linked .part refused'() {
    const outside = tmp(); const target = path.join(outside, 'target'); fs.writeFileSync(target, BODY);
    const root = tmp(); const s = await pulled(root); const f = path.join(root, 'sha256', SHA);
    fs.unlinkSync(f);
    let fileLinks = true;
    try { fs.symlinkSync(target, f, 'file'); } catch (e) { fileLinks = false; }
    if (fileLinks) {
      assert.strictEqual((await get(store(root).serveHandler('/m'), '/m/' + ENTRY.key)).status, 404);
      fs.unlinkSync(f);
      fs.symlinkSync(target, f + '.part', 'file');
      await store(root).pull(['m1'], { sources: src('/ok') });
      assert.ok(fs.readFileSync(target).equals(BODY), 'link target untouched');
      assert.ok(!fs.lstatSync(f).isSymbolicLink());
    } else console.log('       (file symlinks need privilege on this Windows account; file-link cases skipped)');
    const root2 = tmp(); fs.writeFileSync(path.join(root2, M.MARKER), 'x');
    const ext = tmp(); fs.writeFileSync(path.join(ext, SHA), BODY);
    fs.symlinkSync(ext, path.join(root2, 'sha256'), POSIX ? 'dir' : 'junction');
    const s2 = store(root2);
    assert.strictEqual(s2.security().trusted, false);
    assert.strictEqual((await get(s2.serveHandler('/m'), '/m/' + ENTRY.key)).status, 404);
    await assert.rejects(s2.pull(['m1'], { sources: src('/ok') }), (e) => e.code === 'untrusted-store');
    assert.ok(fs.existsSync(path.join(ext, SHA)));
  },
  async 'prune: LRU by mtime, spares locked file, regex only'() {
    const root = tmp(); const s = await pulled(root); const d = path.join(root, 'sha256');
    const other = 'a'.repeat(64);
    fs.writeFileSync(path.join(d, other), 'old'); const t = new Date(Date.now() - 864e5 * 10); fs.utimesSync(path.join(d, other), t, t);
    fs.writeFileSync(path.join(d, 'notes.txt'), 'keep');
    const sleeper = spawn(process.execPath, ['-e', 'setTimeout(()=>{},20000)']);
    try {
      fs.writeFileSync(path.join(d, SHA + '.lock'), JSON.stringify({ pid: sleeper.pid, at: new Date().toISOString(), nonce: 'n' }));
      const r = s.prune({ maxSize: 0 });
      assert.deepStrictEqual(r.removed, [other]); assert.ok(r.skipped.includes(SHA));
      assert.ok(fs.existsSync(path.join(d, SHA))); assert.ok(fs.existsSync(path.join(d, 'notes.txt')));
    } finally { sleeper.kill(); }
    await new Promise((r) => setTimeout(r, 300));
    const r2 = s.prune({ olderMs: -1 });
    assert.ok(r2.removed.includes(SHA)); assert.ok(fs.existsSync(path.join(d, 'notes.txt')));
  },
  async 'unmarked non-empty dir (LE_MODELS_DIR=/ style) is refused; prune deletes nothing'() {
    const root = tmp(); fs.writeFileSync(path.join(root, 'important.doc'), 'x'); fs.mkdirSync(path.join(root, 'sha256')); fs.writeFileSync(path.join(root, 'sha256', 'b'.repeat(64)), 'x');
    const s = store(root);
    assert.strictEqual(s.security().trusted, false);
    assert.throws(() => s.prune({ maxSize: 0 }), (e) => e.code === 'untrusted-store');
    await assert.rejects(s.pull(['m1'], { sources: src('/ok') }), (e) => e.code === 'untrusted-store');
    assert.ok(fs.existsSync(path.join(root, 'sha256', 'b'.repeat(64))));
    assert.strictEqual(M.createStore({ root: 'relative/dir', siteRoot: null, catalogue: [ENTRY] }).security().trusted, false);
    const site = tmp();
    assert.strictEqual(M.createStore({ root: path.join(site, 'models'), siteRoot: site, catalogue: [ENTRY] }).security().trusted, false);
  },
  async 'POSIX: group-writable store fixed to 0700'() {
    if (!POSIX) { console.log('       (POSIX permission case skipped on Windows)'); return; }
    const root = await pulledRoot(); fs.chmodSync(root, 0o775);
    const sec = store(root).security();
    assert.strictEqual(sec.trusted, true); assert.strictEqual(fs.statSync(root).mode & 0o777, 0o700);
  },
  async 'POSIX: store owned by another uid is untrusted (needs root to set up)'() {
    if (!POSIX || process.getuid() !== 0) { console.log('       (other-uid case skipped: ' + (POSIX ? 'not root' : 'Windows') + ')'); return; }
    const root = await pulledRoot(); fs.chownSync(root, 65534, 65534);
    assert.strictEqual(store(root).security().trusted, false);
  },
  async 'Windows custom dir: icacls applied best effort on pull, warning in security()'() {
    if (POSIX) return;
    const calls = [];
    const s = store(tmp(), { icacls: (d) => calls.push(d) });
    await s.pull(['m1'], { sources: src('/ok') });
    assert.strictEqual(calls.length, 1);
    assert.ok(s.security().warnings.some((w) => /icacls|only you/.test(w)));
  },
  'real catalogue loads and every entry is valid'() {
    const s = M.createStore({ root: tmp() });
    assert.ok(s.catalogue.length >= 10, 'entries: ' + s.catalogue.length);
    for (const e of s.catalogue) assert.ok(M.sourcesOf(e).every((x) => x.url.startsWith('https://')));
  }
};
function hashFile(f) { return crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'); }
async function prep(partBytes, etag) {
  const root = tmp(); fs.writeFileSync(path.join(root, M.MARKER), 'x'); fs.mkdirSync(path.join(root, 'sha256'));
  fs.writeFileSync(path.join(root, 'sha256', SHA + '.part'), partBytes); fs.writeFileSync(path.join(root, 'sha256', SHA + '.etag'), etag);
  return root;
}
async function pulledRoot() { const root = tmp(); await pulled(root); return root; }

async function child() {
  const [root, url] = process.argv.slice(3);
  const s = M.createStore({ log: (m) => console.error('[child ' + process.pid + '] ' + m), root, siteRoot: null, catalogue: [ENTRY], allowHttp: true, hosts: { huggingface: ['127.0.0.1'] }, statfs: () => ({ bavail: 1e12, bsize: 1 }) });
  const [r] = await s.pull(['m1'], { sources: [{ host: 'huggingface', url }] });
  process.stdout.write(r.status + '\n');
}

if (process.argv[2] === '--child') child().catch((e) => { console.error(e); process.exit(1); });
else (async () => {
  await startFixture();
  const only = process.env.TEST_CASE || '';
  let pass = 0, fail = 0;
  for (const name of Object.keys(cases)) {
    if (only && name.indexOf(only) < 0) continue;
    const t0 = Date.now();
    try { await cases[name](); pass++; console.log('  ok   models-store › ' + name + ' (' + (Date.now() - t0) + 'ms)'); } catch (e) { fail++; console.log('  FAIL models-store › ' + name + '\n       ' + String(e && e.stack || e).split('\n').slice(0, 3).join('\n       ')); }
  }
  fixture.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();

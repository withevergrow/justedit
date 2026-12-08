'use strict';
/* On-demand asset store tests. Run: node tools/le-cli/test/assets-store.test.js
   A local http fixture stands in for https://agents.justedit.io (LE_ASSETS_ORIGIN accepts only http://127.0.0.1). */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const assert = require('assert');
const { execFileSync } = require('child_process');

const PKG = path.resolve(__dirname, '..');
const REPO = path.resolve(PKG, '..', '..');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'le-as-'));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

const A_BODY = crypto.randomBytes(200 * 1024), B_BODY = crypto.randomBytes(300 * 1024), T_BODY = crypto.randomBytes(1000);
const FILES = { 'assets/photos/fixture/a.webp': A_BODY, 'assets/fonts/library/fixture/b.woff2': B_BODY, 'assets/data/illustrations/fixture/t.json': T_BODY };
let hits = {}, fixture, origin;
function startFixture() {
  return new Promise((r) => {
    fixture = http.createServer((req, res) => {
      const p = decodeURIComponent(req.url.slice(1));
      hits[p] = (hits[p] || 0) + 1;
      if (req.headers.cookie || req.headers.referer) { res.writeHead(400); res.end('no cookies or referrer'); return; }
      const b = FILES[p];
      if (!b) { res.writeHead(404); res.end(); return; }
      const out = p.indexOf('/t.json') > 0 ? Buffer.from(b).fill(7, 0, 10) : b; /* t.json: served tampered */
      setTimeout(() => { res.writeHead(200, { 'Content-Length': out.length }); res.end(out); }, 150);
    });
    fixture.listen(0, '127.0.0.1', () => { origin = 'http://127.0.0.1:' + fixture.address().port + '/'; r(); });
  });
}
/* A packaged-style site: just enough for siteRoot() plus the asset manifest. */
function makeSite(extra) {
  const site = tmp();
  for (const f of ['studio/index.html', 'assets/js/le-design.js']) { fs.mkdirSync(path.dirname(path.join(site, f)), { recursive: true }); fs.writeFileSync(path.join(site, f), '<!-- x -->'); }
  const files = {};
  for (const [k, b] of Object.entries(FILES)) files[k] = { sha256: sha(b), bytes: b.length };
  Object.assign(files, extra || {});
  fs.mkdirSync(path.join(site, 'assets', 'data'), { recursive: true });
  fs.writeFileSync(path.join(site, 'assets', 'data', 'asset-store.json'), JSON.stringify({ version: 1, files }));
  return site;
}
function get(base, p) {
  return new Promise((r, j) => http.get(base + p, (res) => { const c = []; res.on('data', (d) => c.push(d)); res.on('end', () => r({ status: res.statusCode, body: Buffer.concat(c) })); }).on('error', j));
}
function getH(base, p, headers) {
  return new Promise((r, j) => http.get(base + p, { headers }, (res) => { const c = []; res.on('data', (d) => c.push(d)); res.on('end', () => r({ status: res.statusCode, headers: res.headers, body: Buffer.concat(c) })); }).on('error', j));
}
async function withServer(env, fn) {
  const keep = {};
  for (const k of Object.keys(env)) { keep[k] = process.env[k]; if (env[k] == null) delete process.env[k]; else process.env[k] = env[k]; }
  const A = require('../lib/assets'); A.reset();
  const S = require('../lib/static-server');
  const srv = await S.start({ root: env.LE_SITE_ROOT, prefix: '' });
  try { return await fn(srv.origin, A.get(env.LE_SITE_ROOT)); } finally {
    await srv.close();
    for (const k of Object.keys(keep)) { if (keep[k] === undefined) delete process.env[k]; else process.env[k] = keep[k]; }
  }
}

const cases = {
  async 'package: no photos or font library, under 25 MB packed'() {
    const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const out = execFileSync(npm, ['pack', '--dry-run', '--json'], { cwd: PKG, encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 });
    const info = JSON.parse(out.slice(out.indexOf('[')))[0];
    const names = info.files.map((f) => f.path.replace(/\\/g, '/'));
    const heavy = names.filter((n) => !/^site\/assets\/fonts\/library\/(plus-jakarta-sans|fraunces|inter|instrument-serif)\//.test(n) && /^site\/assets\/(photos\/|fonts\/(library|originals|cjk)\/|data\/(withicons|illustrations|3d|collages|templates)\/|data\/(emoji|phosphor|lucide)\.json$)/.test(n));
    assert.deepStrictEqual(heavy.slice(0, 5), [], 'heavy files in the package');
    assert.ok(names.includes('site/assets/data/asset-store.json'), 'the asset manifest ships');
    assert.ok(names.includes('site/studio/index.html'));
    assert.ok(names.some((n) => /^site\/assets\/fonts\/[^/]+\.woff2$/.test(n)), 'the default fonts ship');
    assert.ok(!names.some((n) => /(^|\/)(secrets|dist)\//.test(n)));
    console.log('       packed ' + (info.size / 1048576).toFixed(1) + ' MB, unpacked ' + (info.unpackedSize / 1048576).toFixed(1) + ' MB, ' + info.entryCount + ' files');
    assert.ok(info.size < 25 * 1048576, 'packed size ' + info.size);
    assert.ok(names.length < 2000);
  },
  async 'on-demand fetch with sha check, then served from the store'() {
    const site = makeSite(), store = tmp();
    hits = {};
    await withServer({ LE_SITE_ROOT: site, LE_ASSETS_DIR: store, LE_ASSETS_ORIGIN: origin, LE_CHECKOUT: site, LE_OFFLINE: null }, async (base) => {
      const r = await get(base, '/assets/photos/fixture/a.webp');
      assert.strictEqual(r.status, 200);
      assert.ok(r.body.equals(A_BODY));
      assert.ok(fs.existsSync(path.join(store, 'sha256', sha(A_BODY))));
      const r2 = await get(base, '/assets/photos/fixture/a.webp');
      assert.ok(r2.body.equals(A_BODY));
      assert.strictEqual(hits['assets/photos/fixture/a.webp'], 1);
      const n = await get(base, '/assets/photos/fixture/nope.webp');
      assert.strictEqual(n.status, 404);
    });
  },
  async 'tampered download refused, tampered store file re-fetched'() {
    const site = makeSite(), store = tmp();
    hits = {};
    await withServer({ LE_SITE_ROOT: site, LE_ASSETS_DIR: store, LE_ASSETS_ORIGIN: origin, LE_CHECKOUT: site, LE_OFFLINE: null }, async (base) => {
      const r = await get(base, '/assets/data/illustrations/fixture/t.json');
      assert.strictEqual(r.status, 502);
      assert.ok(/checksum/.test(JSON.parse(r.body).message));
      assert.ok(!fs.existsSync(path.join(store, 'sha256', sha(T_BODY))));
      /* A good file changed on disk afterwards: refused on serve, deleted and fetched again. */
      await get(base, '/assets/fonts/library/fixture/b.woff2');
      const f = path.join(store, 'sha256', sha(B_BODY));
      const bad = Buffer.from(B_BODY); bad[100] ^= 1; fs.writeFileSync(f, bad);
      const again = await get(base, '/assets/fonts/library/fixture/b.woff2');
      assert.strictEqual(again.status, 200);
      assert.ok(again.body.equals(B_BODY));
      assert.strictEqual(hits['assets/fonts/library/fixture/b.woff2'], 2);
    });
  },
  async 'offline: asset-missing naming the pull command'() {
    const site = makeSite(), store = tmp();
    hits = {};
    await withServer({ LE_SITE_ROOT: site, LE_ASSETS_DIR: store, LE_ASSETS_ORIGIN: origin, LE_CHECKOUT: site, LE_OFFLINE: '1' }, async (base) => {
      const r = await get(base, '/assets/photos/fixture/a.webp');
      assert.strictEqual(r.status, 404);
      const j = JSON.parse(r.body);
      assert.strictEqual(j.error, 'asset-missing');
      assert.strictEqual(j.fix, 'justedit assets pull assets/photos/fixture/a.webp');
      assert.strictEqual(hits['assets/photos/fixture/a.webp'], undefined);
    });
  },
  async 'concurrent: 20 parallel requests, 1 download'() {
    const site = makeSite(), store = tmp();
    hits = {};
    await withServer({ LE_SITE_ROOT: site, LE_ASSETS_DIR: store, LE_ASSETS_ORIGIN: origin, LE_CHECKOUT: site, LE_OFFLINE: null }, async (base) => {
      const all = await Promise.all(Array.from({ length: 20 }, () => get(base, '/assets/fonts/library/fixture/b.woff2')));
      all.forEach((r) => { assert.strictEqual(r.status, 200); assert.ok(r.body.equals(B_BODY)); });
      assert.strictEqual(hits['assets/fonts/library/fixture/b.woff2'], 1);
    });
  },
  async 'checkout fallback: copied from the repository, no network, even offline'() {
    const rel = JSON.parse(fs.readFileSync(path.join(REPO, 'assets/data/stock-local.json'), 'utf8')).images[0].file;
    const body = fs.readFileSync(path.join(REPO, rel));
    const site = makeSite({ [rel]: { sha256: sha(body), bytes: body.length } }), store = tmp();
    hits = {};
    await withServer({ LE_SITE_ROOT: site, LE_ASSETS_DIR: store, LE_ASSETS_ORIGIN: origin, LE_CHECKOUT: REPO, LE_OFFLINE: '1' }, async (base, A) => {
      assert.strictEqual(A.checkout, REPO);
      const r = await get(base, '/' + rel);
      assert.strictEqual(r.status, 200);
      assert.ok(r.body.equals(body));
      assert.strictEqual(Object.keys(hits).length, 0);
    });
  },
  async 'a cross-site page cannot start a download; same-origin can'() {
    const site = makeSite(), store = tmp();
    hits = {};
    await withServer({ LE_SITE_ROOT: site, LE_ASSETS_DIR: store, LE_ASSETS_ORIGIN: origin, LE_CHECKOUT: site, LE_OFFLINE: null }, async (base, A) => {
      const host = base.replace(/^http:\/\//, '').replace(/\/$/, '');
      const r = await getH(base, '/assets/photos/fixture/a.webp', { Referer: 'https://evil.example/page' });
      assert.strictEqual(r.status, 404);
      assert.strictEqual(JSON.parse(r.body).error, 'asset-missing');
      assert.strictEqual(hits['assets/photos/fixture/a.webp'], undefined, 'no download');
      assert.strictEqual(A.mayFetch({ headers: { 'sec-fetch-site': 'cross-site' } }), false);
      assert.strictEqual(A.mayFetch({ headers: { 'sec-fetch-site': 'same-origin' } }), true);
      assert.strictEqual(A.mayFetch({ headers: { host, referer: base.replace(/\/?$/, '/') + 'studio/' } }), true);
      const ok = await getH(base, '/assets/photos/fixture/a.webp', { 'Sec-Fetch-Site': 'same-origin' });
      assert.strictEqual(ok.status, 200);
      assert.strictEqual(hits['assets/photos/fixture/a.webp'], 1);
    });
  },
  async 'missing files during a render are recorded for a warning'() {
    const site = makeSite(), store = tmp();
    await withServer({ LE_SITE_ROOT: site, LE_ASSETS_DIR: store, LE_ASSETS_ORIGIN: origin, LE_CHECKOUT: site, LE_OFFLINE: '1' }, async (base) => {
      const A = require('../lib/assets');
      const n0 = A.missedCount();
      const r = await get(base, '/assets/fonts/library/fixture/b.woff2');
      assert.strictEqual(r.status, 404);
      const j = JSON.parse(r.body);
      assert.ok(/without --offline/.test(j.message), 'offline advice says to drop --offline: ' + j.message);
      const m = A.missedSince(n0);
      assert.deepStrictEqual(m.map((x) => x.key), ['assets/fonts/library/fixture/b.woff2']);
    });
  },
  async 'default render fonts ship; the store may not sit inside the packaged site'() {
    const A = require('../lib/assets');
    assert.strictEqual(A.isHeavy('assets/fonts/library/fraunces/fraunces-latin-v.52ab09.woff2'), false);
    assert.strictEqual(A.isHeavy('assets/fonts/library/plus-jakarta-sans/x.woff2'), false);
    assert.strictEqual(A.isHeavy('assets/fonts/library/abril-fatface/x.woff2'), true);
    const site = makeSite();
    const a = A.createAssetStore({ siteRoot: site, checkout: null, root: path.join(site, 'assets', 'x') });
    const sec = a.security();
    assert.ok(sec.problems.some((p) => /inside/.test(p)), JSON.stringify(sec.problems));
  },
  async 'copyTo copies from the verified fd and refuses a changed store file'() {
    const site = makeSite(), store = tmp(), out = tmp();
    hits = {};
    await withServer({ LE_SITE_ROOT: site, LE_ASSETS_DIR: store, LE_ASSETS_ORIGIN: origin, LE_CHECKOUT: site, LE_OFFLINE: null }, async (base, A) => {
      const [r] = await A.ensure(['assets/photos/fixture/a.webp']);
      assert.ok(r.ok);
      const dest = path.join(out, 'a.webp');
      assert.strictEqual(A.copyTo('assets/photos/fixture/a.webp', dest), true);
      assert.ok(fs.readFileSync(dest).equals(A_BODY));
      const f = path.join(store, 'sha256', sha(A_BODY));
      fs.appendFileSync(f, 'x');
      assert.strictEqual(A.copyTo('assets/photos/fixture/a.webp', path.join(out, 'b.webp')), false);
      assert.ok(!fs.existsSync(path.join(out, 'b.webp')));
    });
  },
  async 'from a git checkout nothing is fetched (no manifest)'() {
    const A = require('../lib/assets'); A.reset();
    const a = A.createAssetStore({ siteRoot: REPO, checkout: null });
    assert.strictEqual(a.keys.size, 0);
  },
  async 'only the exact host: redirects and other hosts refused'() {
    const M = require('../lib/models');
    assert.strictEqual(M.checkHop('https://agents.justedit.io/assets/x', ['agents.justedit.io']), null);
    assert.strictEqual(M.checkHop('https://evil.justedit.io/assets/x', ['agents.justedit.io']), 'host-not-allowed');
    assert.strictEqual(M.checkHop('http://agents.justedit.io/assets/x', ['agents.justedit.io']), 'not-https');
    const keep = process.env.LE_ASSETS_ORIGIN; process.env.LE_ASSETS_ORIGIN = 'http://evil.example/';
    try { const a = require('../lib/assets').createAssetStore({ siteRoot: null, checkout: null }); assert.strictEqual(a.origin, 'https://agents.justedit.io/'); }
    finally { if (keep === undefined) delete process.env.LE_ASSETS_ORIGIN; else process.env.LE_ASSETS_ORIGIN = keep; }
  }
};

(async () => {
  await startFixture();
  const only = process.env.TEST_CASE || '';
  let pass = 0, fail = 0;
  for (const name of Object.keys(cases)) {
    if (only && name.indexOf(only) < 0) continue;
    const t0 = Date.now();
    try { await cases[name](); pass++; console.log('  ok   assets-store › ' + name + ' (' + (Date.now() - t0) + 'ms)'); } catch (e) { fail++; console.log('  FAIL assets-store › ' + name + '\n       ' + String(e && e.stack || e).split('\n').slice(0, 4).join('\n       ')); }
  }
  fixture.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();

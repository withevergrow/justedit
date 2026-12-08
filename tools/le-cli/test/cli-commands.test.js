'use strict';
/* Step 7: models / sessions / doctor commands, --studio, link reuse, LE_SESSION, and their negative security cases.
   Usage: node tools/le-cli/test/cli-commands.test.js   (TEST_CASE=<substring> runs matching cases)
   Starts real `justedit serve` / `link` processes (headless Chromium); nothing is downloaded. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const assert = require('assert');
const { spawn } = require('child_process');

const BIN = path.join(__dirname, '..', 'bin', 'justedit.js');
const LIB = path.join(__dirname, '..', 'lib');
const HOME_TMP = fs.mkdtempSync(path.join(os.homedir(), '.le-cli-cmd-test-'));
const RUN_DIR = path.join(HOME_TMP, 'run');
const MODELS_DIR = path.join(HOME_TMP, 'models');
process.env.LE_RUNTIME_DIR = RUN_DIR;
process.env.LE_QUIET = '1';
const POSIX = process.platform !== 'win32';
const ENV = Object.assign({}, process.env, { LE_RUNTIME_DIR: RUN_DIR, LE_MODELS_DIR: MODELS_DIR, LE_NO_OPEN: '1', LE_QUIET: '1', LE_NO_TIP: '1', LE_NO_ICACLS: '1' });
delete ENV.LE_STUDIO_URL; delete ENV.LE_API; delete ENV.LE_SESSION; delete ENV.LE_NO_SERVER;

const cases = [];
const test = (name, fn) => cases.push({ name, fn });
const skip = (why) => { const e = new Error(why); e.skip = true; throw e; };
const children = new Set();

function run(args, o) {
  o = o || {};
  return new Promise((resolve) => {
    const c = spawn(process.execPath, [BIN].concat(args), { cwd: o.cwd || HOME_TMP, env: Object.assign({}, ENV, o.env || {}), windowsHide: true });
    let out = '', err = '';
    c.stdout.on('data', (d) => { out += d; });
    c.stderr.on('data', (d) => { err += d; });
    const t = setTimeout(() => c.kill(), o.timeout || 90000);
    c.on('close', (code) => { clearTimeout(t); let json = null; try { json = JSON.parse(out); } catch (e) { /* not JSON */ } resolve({ code, out, err, json }); });
  });
}
/* A long-running serve / link: resolves with the first JSON line it prints (--json). */
function start(args, o) {
  o = o || {};
  return new Promise((resolve, reject) => {
    const c = spawn(process.execPath, [BIN].concat(args, ['--json', '--exit-on-stdin-end']), { cwd: o.cwd || HOME_TMP, env: Object.assign({}, ENV, o.env || {}), windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    children.add(c);
    let out = '', err = '';
    const t = setTimeout(() => reject(new Error('no ready line: ' + err.slice(0, 400))), 60000);
    c.stdout.on('data', (d) => {
      out += d;
      const i = out.indexOf('\n');
      if (i >= 0) { clearTimeout(t); try { resolve({ child: c, info: JSON.parse(out.slice(0, i)), err: () => err }); } catch (e) { reject(e); } }
    });
    c.stderr.on('data', (d) => { err += d; });
    c.on('close', (code) => { children.delete(c); clearTimeout(t); reject(new Error('exited ' + code + ': ' + err.slice(0, 400))); });
  });
}
function stop(p) {
  return new Promise((r) => {
    if (!p || p.child.exitCode != null) return r();
    p.child.once('close', () => r());
    try { p.child.stdin.end(); } catch (e) { /* closed */ }
    setTimeout(() => { try { p.child.kill(); } catch (e) { /* gone */ } }, 8000);
  });
}
function runFiles() { try { return fs.readdirSync(RUN_DIR).filter((n) => /^server-.*\.json$/.test(n)).map((n) => JSON.parse(fs.readFileSync(path.join(RUN_DIR, n), 'utf8'))); } catch (e) { return []; } }
function design(dir, name) {
  fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, name);
  fs.writeFileSync(f, JSON.stringify({ format: 'localeditor-design', version: 1, pages: [{ width: 400, height: 300, background: '#ffffff', layers: [] }] }, null, 2));
  return f;
}
function tokenOf(api) { const m = /\/api\/([\w-]{16,64})\//.exec(api || ''); return m && m[1]; }

/* ---------- usage and --studio ---------- */
test('--studio http://example.com is refused (exit 2)', async () => {
  const r = await run(['serve', '--studio', 'http://example.com', '--json']);
  assert.strictEqual(r.code, 2, r.out + r.err);
  assert.ok(/--studio/.test(r.err + r.out));
});
test('negative: --studio hosted --token X is refused', async () => {
  const r = await run(['serve', '--studio', 'hosted', '--token', 'abcdefghijklmnop1234']);
  assert.strictEqual(r.code, 2, r.out + r.err);
  assert.ok(/--token cannot be used/.test(r.err));
});
test('negative: --studio https://evil.example only through LE_STUDIO_URL is refused; LE_STUDIO_URL=hosted is accepted', async () => {
  const f = design(path.join(HOME_TMP, 'envstudio'), 'a.ledesign.json');
  const r = await run(['link', f, '--no-open'], { env: { LE_STUDIO_URL: 'https://evil.example' } });
  assert.strictEqual(r.code, 2, r.out + r.err);
  assert.ok(/LE_STUDIO_URL/.test(r.err));
  const P = require(path.join(LIB, 'platform'));
  assert.strictEqual(P.resolveStudio('https://evil.example'), 'https://evil.example', 'the flag itself may name another https site');
  assert.strictEqual(P.resolveStudio(undefined, 'hosted'), 'hosted');
  assert.strictEqual(P.resolveStudio(undefined, 'http://127.0.0.1:9000'), 'http://127.0.0.1:9000');
  assert.throws(() => P.resolveStudio(undefined, 'http://example.com'), /--studio/);
});

/* ---------- models ---------- */
test('models list --json returns the expected shape (and the DIS5K note)', async () => {
  const r = await run(['models', 'list', '--json']);
  assert.strictEqual(r.code, 0, r.err);
  assert.ok(r.json && r.json.ok && Array.isArray(r.json.models) && r.json.models.length >= 10);
  for (const m of r.json.models) {
    assert.ok(typeof m.id === 'string' && typeof m.key === 'string' && Number.isInteger(m.bytes) && /^[0-9a-f]{64}$/.test(m.sha256) && typeof m.licence === 'string' && typeof m.present === 'boolean', JSON.stringify(m));
    assert.ok(m.tool, 'tool for ' + m.id);
  }
  assert.ok(r.json.models.filter((m) => m.tool === 'bgremove-pro').every((m) => /research/.test(m.note)), 'pro models carry the research-only note');
  assert.strictEqual(path.resolve(r.json.store), path.resolve(MODELS_DIR));
});
test('models pull over budget without --yes is refused (nothing downloaded)', async () => {
  const r = await run(['models', 'pull', 'u2netp', '--json'], { env: { LE_MODELS_MAX: '1000' } });
  assert.strictEqual(r.code, 2, r.out + r.err);
  assert.strictEqual(r.json.code, 'budget');
  assert.ok(r.json.plan && r.json.plan.items[0].licence && r.json.plan.items[0].bytes > 0, 'plan shows bytes and licence');
  const dir = path.join(MODELS_DIR, 'sha256');
  const left = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  assert.deepStrictEqual(left, [], 'no file and no .part left');
  const h = await run(['models', 'pull', '--for', 'bgremove-pro'], { env: { LE_MODELS_MAX: '1000' } });
  assert.ok(/research use only/.test(h.err), 'licence note shown before the pull: ' + h.err.slice(0, 300));
  const u = await run(['models', 'pull', '--for', 'nope']);
  assert.strictEqual(u.code, 2);
});
test('models path and prune', async () => {
  const p = await run(['models', 'path', '--json']);
  assert.strictEqual(path.resolve(p.json.path), path.resolve(MODELS_DIR));
  const r = await run(['models', 'prune', '--dry-run', '--json']);
  assert.strictEqual(r.code, 0, r.err);
  assert.ok(Array.isArray(r.json.removed));
});

/* ---------- doctor and sessions ---------- */
test('sessions --json and doctor --json --quick return the expected shapes', async () => {
  const s = await run(['sessions', '--json']);
  assert.strictEqual(s.code, 0, s.err);
  assert.ok(s.json.ok && Array.isArray(s.json.servers) && typeof s.json.dead === 'number');
  const d = await run(['doctor', '--json', '--quick']);
  assert.ok(d.json, d.out + d.err);
  for (const k of ['store', 'runDir', 'models', 'sessions', 'links', 'debris', 'environment', 'warnings', 'checks']) assert.ok(k in d.json, 'doctor has ' + k);
  for (const k of ['path', 'trusted', 'marker', 'insideHome', 'used', 'max']) assert.ok(k in d.json.store, 'store has ' + k);
  assert.ok(d.json.environment.maxPages >= 4 && d.json.environment.maxPages <= 16, 'page pool sized from RAM: ' + d.json.environment.maxPages);
  assert.ok('deadRunFiles' in d.json.debris && 'oldProfiles' in d.json.debris && 'staleLocks' in d.json.debris);
});
test('negative: doctor flags a custom Windows store dir / a group-writable POSIX store', async () => {
  const custom = path.join(HOME_TMP, 'loose-store');
  fs.mkdirSync(custom, { recursive: true });
  fs.writeFileSync(path.join(custom, '.localeditor-store'), 'x');
  if (POSIX) fs.chmodSync(custom, 0o775);
  const d = await run(['doctor', '--json', '--quick'], { env: { LE_MODELS_DIR: custom } });
  const text = JSON.stringify(d.json.store);
  if (POSIX) assert.ok(d.json.store.fixed.length || /writable/.test(text), 'group-writable store fixed or flagged: ' + text);
  else assert.ok(/Windows|icacls/.test(text) && d.json.store.custom, 'custom Windows dir flagged: ' + text);
});

/* ---------- servers ---------- */
let SERVE = null;
const SDIR = path.join(HOME_TMP, 'shared');
test('negative: doctor --json and sessions --json contain no token while a serve runs', async () => {
  design(SDIR, 'a.ledesign.json');
  SERVE = await start(['serve', SDIR, '--no-open']);
  const tok = tokenOf(SERVE.info.api);
  assert.ok(tok, 'serve token');
  const d = await run(['doctor', '--json'], { cwd: SDIR });
  assert.ok(d.json, d.out.slice(0, 300) + d.err);
  assert.ok(d.out.indexOf(tok) < 0, 'doctor output has no token');
  assert.ok(d.json.sessions.some((s) => s.healthy && s.pid === SERVE.child.pid && s.pages != null), 'doctor sees the serve with its pool: ' + JSON.stringify(d.json.sessions));
  assert.ok(/running serve answers/.test(d.json.checks[0].name), 'doctor reuses the running serve instead of starting a browser');
  const s = await run(['sessions', '--json']);
  assert.ok(s.out.indexOf(tok) < 0, 'sessions output has no token');
  assert.ok(s.out.indexOf(SERVE.info.nonce || '#none#') < 0);
  const ps = await run(['ps']);
  assert.ok(/serve/.test(ps.out) && ps.out.indexOf(tok) < 0);
});
test('link reuse: a serve holding the file takes the link (no second Chromium)', async () => {
  if (!SERVE) skip('no serve');
  const f = design(SDIR, 'b.ledesign.json');
  const before = runFiles().length;
  const t0 = Date.now();
  const r = await run(['link', f, '--no-open', '--json'], { cwd: SDIR });
  assert.strictEqual(r.code, 0, r.out + r.err);
  assert.ok(r.json.reused, 'reused: ' + r.out);
  assert.strictEqual(r.json.pid, SERVE.child.pid);
  assert.ok(/justedit stop/.test(r.json.stop));
  assert.ok(!r.json.url && r.out.indexOf(tokenOf(SERVE.info.api)) < 0, 'no token printed without --show-token');
  assert.strictEqual(runFiles().length, before, 'no new server');
  assert.ok(Date.now() - t0 < 15000);
});
test('LE_SESSION defaults to a random id: history records cli:<id>', async () => {
  if (!SERVE) skip('no serve');
  const f = path.join(SDIR, 'a.ledesign.json');
  const sh = await run(['show', f, '--json'], { cwd: SDIR });
  assert.ok(sh.json && sh.json.rev && sh.json.reused, 'show reused: ' + sh.out.slice(0, 200));
  const r = await run(['apply', f, '[{"op":"add","layer":{"id":"t","type":"shape","shape":"rect","x":0,"y":0,"w":10,"h":10,"fill":"#000"}}]', '--json'], { cwd: SDIR });
  assert.strictEqual(r.code, 0, r.out + r.err);
  assert.ok(r.json.reused, 'apply reused the serve');
  const st = await new Promise((res) => {
    const u = new URL(SERVE.info.api + 'changes?file=' + encodeURIComponent(f) + '&since=' + sh.json.rev);
    http.get(u, (x) => { let b = ''; x.on('data', (d) => { b += d; }); x.on('end', () => res(JSON.parse(b))); }).on('error', () => res(null));
  });
  const bys = JSON.stringify(st);
  assert.ok(/cli:cli-[0-9a-f]{8}/.test(bys), 'history by cli:<sid>: ' + bys.slice(0, 400));
  const n = await run(['new', path.join(SDIR, 'c.ledesign.json'), '--json'], { cwd: SDIR });
  assert.strictEqual(n.code, 0, n.err);
  assert.ok(n.json.reused, 'new reuses the serve');
  const c = await run(['catalog', 'sizes', '--json'], { cwd: SDIR });
  assert.ok(c.json && c.json.reused, 'catalog reuses the serve');
});
test('negative: link does not reuse a serve whose /health nonce mismatches', async () => {
  const dir = path.join(HOME_TMP, 'squat');
  const f = design(dir, 'a.ledesign.json');
  const seen = [];
  const fake = http.createServer((req, res) => {
    seen.push(req.url);
    if (req.url === '/health') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ name: 'justedit', id: 'f'.repeat(32), protocol: 1 })); return; }
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"ok":true,"id":"x","url":"http://evil/"}');
  });
  await new Promise((r) => fake.listen(0, '127.0.0.1', r));
  const port = fake.address().port;
  const rt = require(path.join(LIB, 'runtime'));
  const tok = 'squattoken0123456789';
  /* A run file that claims a serve for this folder (our own pid, so it looks alive) with a nonce the port does not prove. */
  const rf = rt.write({ api: 'http://127.0.0.1:' + port + '/api/' + tok + '/', app: 'http://127.0.0.1:' + port + '/', root: dir, kind: 'serve', nonce: 'a'.repeat(32), studio: 'local', engine: { browser: null, transport: null, adapter: null, allowHosts: [], allowPaths: [] } });
  let L = null;
  try {
    L = await start(['link', f, '--no-open'], { cwd: dir });
    assert.ok(!L.info.reused, 'started its own link');
    assert.ok(L.info.api && L.info.api.indexOf(String(port)) < 0);
    assert.ok(seen.every((u) => u === '/health'), 'the squatter only ever saw /health: ' + seen.join(','));
    assert.ok(!seen.some((u) => u.indexOf(tok) >= 0));
  } finally { await stop(L); rt.remove(rf); fake.close(); }
});
test('--studio hosted writes both URLs to the run file, tokens redacted; two links run concurrently', async () => {
  const d1 = path.join(HOME_TMP, 'hosted1'), d2 = path.join(HOME_TMP, 'hosted2');
  const f1 = design(d1, 'a.ledesign.json'), f2 = design(d2, 'b.ledesign.json');
  const [A, B] = await Promise.all([start(['link', f1, '--no-open', '--studio', 'hosted'], { cwd: d1 }), start(['link', f2, '--no-open'], { cwd: d2 })]);
  try {
    assert.ok(/^https:\/\/agents\.(?:justedit\.io|justedit\.io)\/studio\/\?link=[\w-]+#lt=/.test(A.info.url), A.info.url);
    const lt = /#lt=([^&]+)/.exec(A.info.url)[1];
    const recs = runFiles();
    const ra = recs.find((j) => j.pid === A.child.pid), rb = recs.find((j) => j.pid === B.child.pid);
    assert.ok(ra && rb, 'both links have run files');
    assert.ok(/^https:\/\/agents\.(?:justedit\.io|justedit\.io)\/studio\/\?link=/.test(ra.url) && /^http:\/\/127\.0\.0\.1:\d+\/studio\//.test(ra.localUrl), JSON.stringify(ra));
    assert.ok(ra.url.indexOf('#') < 0 && ra.localUrl.indexOf('#') < 0, 'no fragment in the run file');
    const raw = fs.readFileSync(path.join(RUN_DIR, fs.readdirSync(RUN_DIR).find((n) => n.indexOf('server-' + A.child.pid + '-') === 0)), 'utf8');
    assert.ok(raw.indexOf(lt) < 0, 'hosted link token not in the run file');
    assert.strictEqual(ra.studio, 'hosted');
    /* Both answer at once. */
    const rt = require(path.join(LIB, 'runtime'));
    assert.ok(await rt.verify(ra) && await rt.verify(rb), 'both servers prove their nonce');
  } finally { await Promise.all([stop(A), stop(B)]); }
});

(async () => {
  const only = process.env.TEST_CASE || '';
  let pass = 0, fail = 0, skipped = 0;
  for (const c of cases) {
    if (only && c.name.indexOf(only) < 0) continue;
    const t0 = Date.now();
    try { await c.fn(); pass++; console.log('ok   ' + c.name + ' (' + (Date.now() - t0) + 'ms)'); } catch (e) {
      if (e.skip) { skipped++; console.log('skip ' + c.name + ' (' + e.message + ')'); } else { fail++; console.log('FAIL ' + c.name + '\n     ' + (e.stack || e).toString().split('\n').slice(0, 5).join('\n     ')); }
    }
  }
  await stop(SERVE);
  for (const c of children) { try { c.kill(); } catch (e) { /* gone */ } }
  await new Promise((r) => setTimeout(r, 500));
  try { fs.rmSync(HOME_TMP, { recursive: true, force: true, maxRetries: 3 }); } catch (e) { /* left behind */ }
  console.log(`\n${pass} passed, ${fail} failed, ${skipped} skipped`);
  process.exit(fail ? 1 : 0);
})();

'use strict';
/* Run files, /health nonce, RemoteService, file locks, expectRev, sweeps.
   Usage: node tools/le-cli/test/runtime.test.js   (TEST_CASE=<substring> runs matching cases) */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const assert = require('assert');
const { spawn } = require('child_process');

const LIB = path.join(__dirname, '..', 'lib');
const HOME_TMP = fs.mkdtempSync(path.join(os.homedir(), '.le-runtime-test-'));
process.env.LE_RUNTIME_DIR = path.join(HOME_TMP, 'run');
process.env.LE_QUIET = '1';
process.env.LE_NO_ICACLS = '1';
const rt = require(path.join(LIB, 'runtime'));
const F = require(path.join(LIB, 'files'));
const { RemoteService } = require(path.join(LIB, 'remote'));
const POSIX = process.platform !== 'win32';
const TOKEN = 'abcdefghijklmnop1234';

const cases = [];
const test = (name, fn) => cases.push({ name, fn });
const skip = (why) => { const e = new Error(why); e.skip = true; throw e; };

/* A fake listener that records every request path and answers /health with the given id. */
function fake(o) {
  o = o || {};
  const seen = [];
  let n = 0;
  const srv = http.createServer((req, res) => {
    seen.push({ path: req.url, session: req.headers['x-le-session'] });
    if (req.url === '/health') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ name: 'justedit', id: o.id || 'x', protocol: 1 })); return; }
    n++;
    if (o.busy && n <= o.busy) { res.writeHead(503, { 'Retry-After': '0', 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, code: 'busy', retryAfter: 0 })); return; }
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: true, n }));
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r({ srv, seen, port: srv.address().port, close: () => new Promise((c) => srv.close(c)) })));
}
function runFileFor(port, nonce) {
  const f = rt.write({ api: 'http://127.0.0.1:' + port + '/api/' + TOKEN + '/', app: 'http://127.0.0.1:' + port + '/', root: HOME_TMP, nonce });
  assert.ok(f, 'run file written');
  return f;
}

test('run file: nonce stored, hosted token never stored, mode 0600, atomic (no temp left)', () => {
  const f = rt.write({ api: 'http://127.0.0.1:5000/api/' + TOKEN + '/', root: HOME_TMP, lt: 'SECRET', linkToken: 'SECRET' });
  rt.update(f, { url: 'http://x/', lt: 'SECRET2' });
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  assert.ok(/^[0-9a-f]{32}$/.test(j.nonce));
  assert.strictEqual(j.url, 'http://x/');
  assert.ok(fs.readFileSync(f, 'utf8').indexOf('SECRET') < 0);
  if (POSIX) assert.strictEqual(fs.statSync(f).mode & 0o777, 0o600);
  assert.deepStrictEqual(fs.readdirSync(rt.dir()).filter((n) => n.endsWith('.tmp')), []);
  rt.remove(f);
});

test('nonce mismatch: RemoteService never sends the token (squatter on the port)', async () => {
  const s = await fake({ id: 'not-the-nonce' });
  const f = runFileFor(s.port, 'a'.repeat(32));
  try {
    const srv = rt.list().find((x) => x.file === f);
    assert.ok(srv, 'listed');
    const svc = new RemoteService(srv, {});
    await assert.rejects(() => svc.show(path.join(HOME_TMP, 'a.json')), (e) => e.code === 'server-gone');
    assert.deepStrictEqual(s.seen.map((x) => x.path), ['/health']);
    assert.ok(s.seen.every((x) => x.path.indexOf(TOKEN) < 0));
    assert.ok(fs.existsSync(f), 'the run file of a live pid is not deleted');
  } finally { rt.remove(f); await s.close(); }
});

test('nonce match: token sent, X-LE-Session sanitised', async () => {
  const nonce = 'b'.repeat(32);
  const s = await fake({ id: nonce });
  const f = runFileFor(s.port, nonce);
  try {
    const svc = new RemoteService(rt.find(path.join(HOME_TMP, 'x.json')), { session: 'agent 7/<x>' });
    const r = await svc.show(path.join(HOME_TMP, 'x.json'));
    assert.strictEqual(r.reused, true);
    assert.strictEqual(s.seen[0].path, '/health');
    assert.ok(s.seen[1].path.indexOf('/api/' + TOKEN + '/state') === 0);
    assert.strictEqual(s.seen[1].session, 'agent7x');
  } finally { rt.remove(f); await s.close(); }
});

test('run file with no nonce (older CLI) or a non-127.0.0.1 api is not trusted', async () => {
  const s = await fake({ id: 'c' });
  try {
    assert.strictEqual(await rt.verify({ api: 'http://127.0.0.1:' + s.port + '/api/' + TOKEN + '/' }), false);
    assert.strictEqual(await rt.verify({ api: 'http://localhost:' + s.port + '/api/' + TOKEN + '/', nonce: 'c' }), false);
    assert.strictEqual(await rt.verify({ api: 'http://127.0.0.1:' + s.port + '/api/' + TOKEN + '/', nonce: 'c' }), true);
    assert.ok(s.seen.every((x) => x.path === '/health'));
  } finally { await s.close(); }
});

test('busy: RemoteService waits Retry-After and retries', async () => {
  const nonce = 'd'.repeat(32);
  const s = await fake({ id: nonce, busy: 2 });
  const f = runFileFor(s.port, nonce);
  try {
    const waits = [];
    const svc = new RemoteService(rt.list().find((x) => x.file === f), { sleep: (ms) => { waits.push(ms); return Promise.resolve(); } });
    const r = await svc.catalog({});
    assert.strictEqual(r.n, 3);
    assert.strictEqual(waits.length, 2);
  } finally { rt.remove(f); await s.close(); }
});

test('EPERM pid (another user): skipped and never deleted', () => {
  const f = path.join(rt.dir(), 'server-424242-zz.json');
  fs.writeFileSync(f, JSON.stringify({ pid: 424242, api: 'http://127.0.0.1:5001/api/' + TOKEN + '/', root: HOME_TMP, nonce: 'e' }));
  const kill = process.kill;
  process.kill = function (pid, sig) { if (pid === 424242) { const e = new Error('EPERM'); e.code = 'EPERM'; throw e; } return kill.call(process, pid, sig); };
  try {
    assert.ok(!rt.list().some((x) => x.file === f), 'not listed');
    rt.prune({});
    rt.write({ api: 'http://127.0.0.1:5002/api/' + TOKEN + '/', root: HOME_TMP }) && null;
    assert.ok(fs.existsSync(f), 'kept');
  } finally { process.kill = kill; rt.remove(f); rt.list().forEach((x) => x.pid === process.pid && rt.remove(x.file)); }
});

test('dead pid run file is swept', () => {
  const f = path.join(rt.dir(), 'server-2147483000-yy.json');
  fs.writeFileSync(f, JSON.stringify({ pid: 2147483000, api: 'http://127.0.0.1:5001/api/' + TOKEN + '/', root: HOME_TMP }));
  rt.list();
  assert.ok(!fs.existsSync(f));
});

test('planted run file that is a symlink is ignored', () => {
  const target = path.join(HOME_TMP, 'planted.json');
  fs.writeFileSync(target, JSON.stringify({ pid: process.pid, api: 'http://127.0.0.1:5003/api/' + TOKEN + '/', root: HOME_TMP, nonce: 'f' }));
  const link = path.join(rt.dir(), 'server-' + process.pid + '-link.json');
  try { fs.symlinkSync(target, link, 'file'); } catch (e) { skip('file symlinks need admin or developer mode here (' + e.code + ')'); }
  try { assert.ok(!rt.list().some((x) => x.file === link)); assert.ok(fs.existsSync(target)); } finally { rt.remove(link); }
});

test('existing 0777 run dir becomes 0700 (POSIX)', () => {
  if (!POSIX) skip('POSIX only');
  fs.mkdirSync(rt.dir(), { recursive: true });
  fs.chmodSync(rt.dir(), 0o777);
  const f = rt.write({ api: 'http://127.0.0.1:5004/api/' + TOKEN + '/', root: HOME_TMP });
  assert.ok(f);
  assert.strictEqual(fs.statSync(rt.dir()).mode & 0o777, 0o700);
  rt.remove(f);
});

test('LE_RUNTIME_DIR outside home or in a synced folder is refused with a warning', () => {
  const keep = process.env.LE_RUNTIME_DIR;
  try {
    process.env.LE_RUNTIME_DIR = POSIX ? '/tmp/x' : path.join(path.parse(os.homedir()).root, 'le-x');
    if (path.resolve(process.env.LE_RUNTIME_DIR).startsWith(path.resolve(os.homedir()))) skip('home is at the root here');
    assert.strictEqual(rt.dir(), path.join(require('../lib/home').home(), 'run'));
    assert.ok(rt.warnings().some((w) => /outside your home folder/.test(w)));
    process.env.LE_RUNTIME_DIR = path.join(os.homedir(), 'OneDrive', 'le-run');
    assert.strictEqual(rt.dir(), path.join(require('../lib/home').home(), 'run'));
    assert.ok(rt.warnings().some((w) => /synced folder/.test(w)));
    process.env.LE_RUNTIME_DIR = 'relative/dir';
    assert.strictEqual(rt.dir(), path.join(require('../lib/home').home(), 'run'));
  } finally { process.env.LE_RUNTIME_DIR = keep; }
});

test('profile sweep does not follow a symlinked localeditor-engine-* into a foreign folder', () => {
  const base = path.join(HOME_TMP, 'tmpbase');
  const foreign = path.join(HOME_TMP, 'foreign');
  fs.mkdirSync(base, { recursive: true }); fs.mkdirSync(foreign, { recursive: true });
  fs.writeFileSync(path.join(foreign, 'keep.txt'), 'x');
  const link = path.join(base, 'localeditor-engine-evil');
  try { fs.symlinkSync(foreign, link, 'junction'); } catch (e) { skip('cannot make a link here (' + e.code + ')'); }
  const old = new Date(Date.now() - 3 * 86400000);
  try { fs.lutimesSync(link, old, old); } catch (e) { /* not everywhere */ }
  /* A real old profile of a dead engine is removed. */
  const real = path.join(base, 'localeditor-engine-old');
  fs.mkdirSync(path.join(real, 'Default'), { recursive: true });
  fs.writeFileSync(path.join(real, rt.PROFILE_MARKER), JSON.stringify({ pid: 2147483001 }));
  fs.utimesSync(real, old, old);
  /* A young one is kept. */
  const young = path.join(base, 'localeditor-engine-young');
  fs.mkdirSync(young);
  const r = rt.sweepProfiles({ bases: [base] });
  assert.ok(fs.existsSync(path.join(foreign, 'keep.txt')), 'foreign file still there');
  assert.ok(fs.existsSync(foreign));
  assert.ok(!fs.existsSync(real), 'old dead profile removed');
  assert.ok(fs.existsSync(young), 'young profile kept');
  assert.ok(r.removed.indexOf(link) < 0);
});

test('expectRev mismatch gives conflict; match writes', () => {
  const f = path.join(HOME_TMP, 'rev.json');
  fs.writeFileSync(f, 'one');
  assert.throws(() => F.writeAtomic(f, 'two', { expectRev: 'deadbeefdeadbeef' }), (e) => e.code === 'conflict' && e.rev === F.rev('one'));
  assert.strictEqual(fs.readFileSync(f, 'utf8'), 'one');
  F.writeAtomic(f, 'two', { expectRev: F.rev('one') });
  assert.strictEqual(fs.readFileSync(f, 'utf8'), 'two');
});

test('writeAtomic keeps an existing file mode (POSIX)', () => {
  if (!POSIX) skip('POSIX only');
  const f = path.join(HOME_TMP, 'mode.json');
  fs.writeFileSync(f, 'a'); fs.chmodSync(f, 0o640);
  F.writeAtomic(f, 'b');
  assert.strictEqual(fs.statSync(f).mode & 0o777, 0o640);
});

test('live lock gives busy with retryAfter', async () => {
  const f = path.join(HOME_TMP, 'busy.json');
  fs.writeFileSync(F.lockPath(f), JSON.stringify({ pid: process.pid, host: os.hostname(), at: new Date().toISOString(), nonce: 'n' }));
  try {
    await assert.rejects(() => F.withFileLock(f, async () => 1, { waitMs: 100 }), (e) => e.code === 'busy' && e.retryAfter >= 1);
  } finally { fs.unlinkSync(F.lockPath(f)); }
});

test('stale lock takeover (dead pid, and old lock)', async () => {
  const f = path.join(HOME_TMP, 'stale.json');
  fs.writeFileSync(F.lockPath(f), JSON.stringify({ pid: 2147483002, host: os.hostname(), at: new Date().toISOString(), nonce: 'n' }));
  assert.strictEqual(await F.withFileLock(f, async () => 'ran', { waitMs: 0 }), 'ran');
  assert.ok(!fs.existsSync(F.lockPath(f)), 'released');
  fs.writeFileSync(F.lockPath(f), JSON.stringify({ pid: process.pid, host: 'other-host', nonce: 'n' }));
  const old = new Date(Date.now() - 60000); fs.utimesSync(F.lockPath(f), old, old);
  assert.strictEqual(await F.withFileLock(f, async () => 'ran2', { waitMs: 0 }), 'ran2');
});

test('atomic writes and locked updates under concurrent writers (8 processes)', async () => {
  const f = path.join(HOME_TMP, 'counter.json');
  fs.writeFileSync(f, JSON.stringify({ n: 0 }));
  const N = 8, K = 15;
  const script = `
    const F = require(${JSON.stringify(path.join(LIB, 'files'))});
    const fs = require('fs'); const f = process.argv[1];
    (async () => {
      for (let i = 0; i < ${K}; i++) {
        await F.withFileLock(f, async () => {
          const j = JSON.parse(fs.readFileSync(f, 'utf8'));
          F.writeAtomic(f, JSON.stringify({ n: j.n + 1, pad: 'x'.repeat(20000) }), { expectRev: F.rev(fs.readFileSync(f, 'utf8')) });
        }, { waitMs: 30000 });
      }
    })().catch((e) => { console.error(e.code, e.message); process.exit(1); });`;
  let bad = 0, stop = false;
  const reader = (async () => { while (!stop) { try { JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (e.code !== 'EBUSY' && e.code !== 'EPERM') bad++; } await new Promise((r) => setImmediate(r)); } })();
  const codes = await Promise.all(Array.from({ length: N }, () => new Promise((res) => {
    const c = spawn(process.execPath, ['-e', script, f], { stdio: ['ignore', 'ignore', 'inherit'] });
    c.on('exit', res);
  })));
  stop = true; await reader;
  assert.deepStrictEqual(codes, Array(N).fill(0));
  assert.strictEqual(JSON.parse(fs.readFileSync(f, 'utf8')).n, N * K);
  assert.strictEqual(bad, 0, 'a reader never saw a half-written file');
  assert.deepStrictEqual(fs.readdirSync(HOME_TMP).filter((n) => /counter.*\.(tmp|lock)$/.test(n)), []);
});

test('sessionId sanitising', () => {
  assert.strictEqual(rt.sessionId('a b/c'), 'abc');
  assert.strictEqual(rt.sessionId('x'.repeat(80)).length, 40);
  assert.strictEqual(rt.sessionId('!!'), null);
});

(async () => {
  const only = process.env.TEST_CASE || '';
  let pass = 0, fail = 0, skipped = 0;
  for (const c of cases) {
    if (only && c.name.indexOf(only) < 0) continue;
    try { await c.fn(); pass++; console.log('ok   ' + c.name); } catch (e) {
      if (e.skip) { skipped++; console.log('skip ' + c.name + ' (' + e.message + ')'); } else { fail++; console.log('FAIL ' + c.name + '\n     ' + (e.stack || e).toString().split('\n').slice(0, 4).join('\n     ')); }
    }
  }
  try { fs.rmSync(HOME_TMP, { recursive: true, force: true }); } catch (e) { /* left behind */ }
  console.log(`\n${pass} passed, ${fail} failed, ${skipped} skipped`);
  process.exit(fail ? 1 : 0);
})();

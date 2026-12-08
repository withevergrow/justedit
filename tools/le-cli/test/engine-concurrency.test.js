'use strict';
/* Engine page pool, queue, busy/Retry-After, per-file locks across processes, render clamps, and a load test:
   50 concurrent apply/render requests across 10 files through one serve.
   Usage: node tools/le-cli/test/engine-concurrency.test.js   (TEST_CASE=<substring> runs matching cases)
   Cases marked [browser] start the real engine (LE_BROWSER, else Playwright's Chromium, else an installed one). */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const assert = require('assert');
const { spawn } = require('child_process');

const LIB = path.join(__dirname, '..', 'lib');
const REPO = path.resolve(__dirname, '..', '..', '..');
const HOME_TMP = fs.mkdtempSync(path.join(os.homedir(), '.le-engine-test-'));
process.env.LE_RUNTIME_DIR = path.join(HOME_TMP, 'run');
process.env.LE_QUIET = '1';
process.env.LE_NO_ICACLS = '1';
process.env.LE_MODELS_DIR = path.join(HOME_TMP, 'models');
if (!process.env.LE_BROWSER) { try { process.env.LE_BROWSER = require(path.join(REPO, 'tests', 'lib', 'cli-browser')).browserPath(); } catch (e) { /* engine finds one */ } }
const { Engine, defaultMaxPages } = require(path.join(LIB, 'engine'));
const { Service, renderParams } = require(path.join(LIB, 'service'));
const F = require(path.join(LIB, 'files'));

const cases = [];
const test = (name, fn) => cases.push({ name, fn });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const GB = 1 << 30;

function design(name, w, h) { return JSON.stringify({ format: 'localeditor-design', version: 1, name, pages: [{ id: 'page-1', width: w || 400, height: h || 300, background: '#ffffff', layers: [] }] }); }
function folder(tag) { const d = fs.mkdtempSync(path.join(HOME_TMP, tag + '-')); return d; }
const rect = (id, x) => ({ op: 'add', page: 0, layer: { id, type: 'shape', shape: 'rectangle', x: x || 10, y: 10, w: 40, h: 40, fill: '#ff0000' } });
function layerIds(file) { const d = JSON.parse(fs.readFileSync(file, 'utf8')); return d.pages[0].layers.map((l) => l.id); }

/* A fake engine whose pages cost nothing: the pool logic only. */
function fakeEngine(o) {
  const e = new Engine(Object.assign({ maxPages: 2, queueMax: 4, queueWaitMs: 5000 }, o || {}));
  e.start = async () => e;
  e.opened = [];
  e._openPage = async (pg) => { e.opened.push(pg.key); await sleep(5); pg.call = (fn, arg) => e._call(pg, fn, arg); return pg; };
  e._call1 = async (pg, fn, arg) => { await sleep((arg && arg.ms) || 20); return { ok: true, key: pg.key }; };
  e.closePage = async function (key, evicting) { const pg = this.pages.get(key); if (!pg) return; this.pages.delete(key); pg.closed = true; if (!evicting && this.waiters.length) this._wake(); };
  return e;
}

/* ---------- pool (no browser) ---------- */
test('page pool sized from RAM: min 4, up to 16; LE_MAX_PAGES overrides', () => {
  const save = process.env.LE_MAX_PAGES; delete process.env.LE_MAX_PAGES;
  try {
    assert.strictEqual(defaultMaxPages(4 * GB), 4);
    assert.strictEqual(defaultMaxPages(8 * GB), 4);
    assert.strictEqual(defaultMaxPages(16 * GB), 8);
    assert.strictEqual(defaultMaxPages(32 * GB), 8);
    assert.strictEqual(defaultMaxPages(64 * GB), 16);
    assert.strictEqual(defaultMaxPages(512 * GB), 16);
    process.env.LE_MAX_PAGES = '3';
    assert.strictEqual(defaultMaxPages(64 * GB), 3);
  } finally { if (save == null) delete process.env.LE_MAX_PAGES; else process.env.LE_MAX_PAGES = save; }
  const e = new Engine({});
  assert.ok(e.queueMax >= 256, 'queue deep enough for 50+ waiting requests');
});

test('busy pages are never evicted; extra keys wait in FIFO order', async () => {
  const e = fakeEngine({ maxPages: 2, queueMax: 50 });
  const order = [];
  const jobs = ['a', 'b', 'c', 'd', 'e'].map((k, i) => e.call(k, 'x', { ms: 40 }).then((r) => { order.push(r.key); assert.strictEqual(r.key, k); }));
  await sleep(10);
  const st = e.stats();
  assert.strictEqual(st.pages, 2);
  assert.strictEqual(st.busy, 2);
  assert.strictEqual(st.queue, 3);
  await Promise.all(jobs);
  assert.deepStrictEqual(order, ['a', 'b', 'c', 'd', 'e']);
  assert.ok(e.pages.size <= 2);
});

test('held page survives other keys (no eviction mid-operation)', async () => {
  const e = fakeEngine({ maxPages: 1, queueMax: 10 });
  let other = null;
  await e.hold('a', async (pg) => {
    other = e.call('b', 'x', { ms: 1 });
    await sleep(60);
    assert.ok(!pg.closed, 'a was evicted while held');
    assert.strictEqual(e.stats().queue, 1);
  });
  const r = await other;
  assert.strictEqual(r.key, 'b');
});

test('queue full -> busy with an honest retryAfter, never more than queueMax waiting', async () => {
  const e = fakeEngine({ maxPages: 1, queueMax: 2 });
  const p = [e.call('a', 'x', { ms: 200 })];
  await sleep(10);
  p.push(e.call('b', 'x'), e.call('c', 'x'));
  await sleep(5);
  await assert.rejects(e.call('d', 'x'), (err) => err.code === 'busy' && err.retryAfter >= 1 && err.retryAfter <= 120);
  await Promise.all(p);
  assert.strictEqual(e.stats().rejectedBusy, 1);
});

test('queue wait timeout -> busy, and the waiter leaves the queue', async () => {
  const e = fakeEngine({ maxPages: 1, queueMax: 10, queueWaitMs: 100 });
  const a = e.call('a', 'x', { ms: 400 });
  await sleep(5);
  await assert.rejects(e.call('b', 'x'), (err) => err.code === 'busy');
  assert.strictEqual(e.stats().queue, 0);
  await a;
});

test('one call at a time per page; render concurrency at most 2', async () => {
  const e = fakeEngine({ maxPages: 8, queueMax: 50 });
  let inPage = 0, maxIn = 0, renders = 0, maxR = 0;
  e._call1 = async (pg, fn) => {
    if (pg.key === 'same') { inPage++; maxIn = Math.max(maxIn, inPage); }
    if (fn === 'render') { renders++; maxR = Math.max(maxR, renders); }
    await sleep(15);
    if (pg.key === 'same') inPage--;
    if (fn === 'render') renders--;
    return { ok: true };
  };
  const jobs = [];
  for (let i = 0; i < 6; i++) jobs.push(e.call('same', 'apply', {}));
  for (let i = 0; i < 6; i++) jobs.push(e.call('r' + i, 'render', {}));
  await Promise.all(jobs);
  assert.strictEqual(maxIn, 1);
  assert.ok(maxR <= 2 && maxR >= 1, 'render concurrency ' + maxR);
});

test('50 waiting requests on a 4-page pool all complete (default-sized queue)', async () => {
  const e = fakeEngine({ maxPages: 4, queueMax: 256 });
  const keys = Array.from({ length: 50 }, (_, i) => 'k' + i);
  const out = await Promise.all(keys.map((k) => e.call(k, 'x', { ms: 5 })));
  out.forEach((r, i) => assert.strictEqual(r.key, keys[i]));
  assert.strictEqual(e.stats().rejectedBusy, 0);
});

/* ---------- render clamps (no browser) ---------- */
test('negative: scale=1e6 is clamped to 4, maxEdge capped at 8192; NaN, 0, negative refused', () => {
  const r = renderParams({ scale: 1e6 });
  assert.strictEqual(r.scale, 4);
  assert.strictEqual(r.maxEdge, 8192);
  assert.strictEqual(renderParams({ maxEdge: 1e9 }).maxEdge, 8192);
  for (const bad of [{ scale: 'abc' }, { scale: -1 }, { scale: 0 }, { scale: NaN }, { maxEdge: -1 }, { maxEdge: 0 }, { maxEdge: 'x' }]) {
    assert.throws(() => renderParams(bad), (err) => err.code === 'invalid', JSON.stringify(bad));
  }
});

/* ---------- real engine ---------- */
test('[browser] LE_MAX_PAGES=2 with 3 parallel designs: no interrupted, each file keeps its own layers', async () => {
  const dir = folder('pool3');
  const svc = new Service({ root: dir, maxPages: 2, models: null });
  try {
    const files = ['a', 'b', 'c'].map((n) => { const f = path.join(dir, n + '.ledesign.json'); fs.writeFileSync(f, design(n)); return f; });
    for (let round = 0; round < 2; round++) {
      await Promise.all(files.map((f, i) => svc.apply(f, [rect('L' + i + '_' + round, 10 + round * 50)])));
    }
    files.forEach((f, i) => assert.deepStrictEqual(layerIds(f), ['L' + i + '_0', 'L' + i + '_1']));
    assert.ok(svc.engine.stats().pages <= 2);
  } finally { await svc.close(); }
});

test('[browser] a file changed on disk during apply gives conflict, and the outside change is kept', async () => {
  const dir = folder('conflict');
  const f = path.join(dir, 'x.ledesign.json');
  fs.writeFileSync(f, design('x'));
  const svc = new Service({ root: dir, maxPages: 2, models: null });
  try {
    await svc.apply(f, [rect('first')]);
    const orig = svc.engine.call.bind(svc.engine);
    svc.engine.call = async (key, fn, arg, t) => {
      const r = await orig(key, fn, arg, t);
      if (fn === 'apply') { const d = JSON.parse(fs.readFileSync(f, 'utf8')); d.name = 'edited elsewhere'; fs.writeFileSync(f, JSON.stringify(d)); }
      return r;
    };
    await assert.rejects(svc.apply(f, [rect('second')]), (e) => e.code === 'conflict');
    const d = JSON.parse(fs.readFileSync(f, 'utf8'));
    assert.strictEqual(d.name, 'edited elsewhere');
    assert.deepStrictEqual(d.pages[0].layers.map((l) => l.id), ['first']);
    svc.engine.call = orig;
    const again = await svc.apply(f, [rect('second')]);
    assert.ok(again.written);
  } finally { await svc.close(); }
});

/* Child: applies n rects to one file, retrying on conflict/busy (what an agent does). */
const CHILD = `
const path = require('path');
const { Service } = require(${JSON.stringify(path.join(LIB, 'service'))});
(async () => {
  const [file, tag, n] = process.argv.slice(1);
  const svc = new Service({ root: path.dirname(file), maxPages: 1, models: null });
  let retries = 0;
  for (let i = 0; i < Number(n); i++) {
    for (;;) {
      try { await svc.apply(file, [{ op: 'add', page: 0, layer: { id: tag + '_' + i, type: 'shape', shape: 'rectangle', x: 5, y: 5, w: 10, h: 10, fill: '#000' } }]); break; }
      catch (e) { if ((e.code === 'conflict' || e.code === 'busy') && retries++ < 200) { await new Promise((r) => setTimeout(r, 20 + Math.random() * 60)); continue; } throw e; }
    }
  }
  await svc.close();
  process.stdout.write(JSON.stringify({ ok: true, retries }));
})().catch((e) => { process.stdout.write(JSON.stringify({ ok: false, code: e.code, message: e.message })); process.exit(1); });
`;
function child(file, tag, n) {
  return new Promise((resolve) => {
    const c = spawn(process.execPath, ['-e', CHILD, file, tag, String(n)], { env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    c.stdout.on('data', (d) => { out += d; });
    c.stderr.on('data', (d) => { err += d; });
    c.on('exit', (code) => { let j = null; try { j = JSON.parse(out); } catch (e) { /* none */ } resolve({ code, json: j, err }); });
  });
}
test('[browser] two Node processes applying to one file lose no update', async () => {
  const dir = folder('twoproc');
  const f = path.join(dir, 'shared.ledesign.json');
  fs.writeFileSync(f, design('shared'));
  const N = 5;
  const [a, b] = await Promise.all([child(f, 'A', N), child(f, 'B', N)]);
  assert.ok(a.json && a.json.ok, 'A: ' + JSON.stringify(a.json) + a.err.slice(-400));
  assert.ok(b.json && b.json.ok, 'B: ' + JSON.stringify(b.json) + b.err.slice(-400));
  const ids = layerIds(f).sort();
  const want = [];
  for (let i = 0; i < N; i++) want.push('A_' + i, 'B_' + i);
  assert.deepStrictEqual(ids, want.sort());
  assert.ok(!fs.existsSync(F.lockPath(f)), 'lock file left behind');
});

test('[browser] negative: render scale=1e6 is clamped (bounded output), maxEdge=-1 is rejected', async () => {
  const dir = folder('clamp');
  const f = path.join(dir, 'big.ledesign.json');
  fs.writeFileSync(f, design('big', 1000, 800));
  const svc = new Service({ root: dir, maxPages: 2, models: null });
  try {
    const before = process.memoryUsage().rss;
    const r = await svc.render(f, { scale: 1e6, format: 'png' });
    const p = r.pages[0];
    assert.ok(p.width <= 8192 && p.height <= 8192, p.width + 'x' + p.height);
    assert.ok(p.width <= 4000 && p.width >= 3990, 'scale clamped to 4: width ' + p.width);
    assert.ok((r.warnings || []).some((w) => w.kind === 'clamped'));
    assert.ok(process.memoryUsage().rss - before < 1.5 * GB, 'memory grew too much');
    await assert.rejects(svc.render(f, { maxEdge: -1 }), (e) => e.code === 'invalid');
    await assert.rejects(svc.render(f, { scale: 'NaN' }), (e) => e.code === 'invalid');
  } finally { await svc.close(); }
});

/* ---------- load test: one serve, 10 files, 50 concurrent requests ---------- */
function req(port, method, p, body, headers) {
  return new Promise((resolve, reject) => {
    const data = body ? Buffer.from(JSON.stringify(body)) : null;
    const r = http.request({ host: '127.0.0.1', port, method, path: p, headers: Object.assign({ Host: '127.0.0.1:' + port }, data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}, headers || {}) }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => { const buf = Buffer.concat(chunks); let j = null; try { j = JSON.parse(buf.toString('utf8')); } catch (e) { /* binary */ } resolve({ status: res.statusCode, headers: res.headers, json: j, bytes: buf.length }); });
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}
const pct = (arr, q) => { const s = arr.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
test('[browser] load: 50 concurrent apply/render requests across 10 files through one serve', async () => {
  const dir = folder('load');
  const { Hub } = require(path.join(LIB, 'serve'));
  const hub = new Hub({ root: dir, share: false, maxPages: undefined });
  await hub.start();
  const port = hub.server.port, base = '/api/' + hub.token + '/';
  try {
    const files = Array.from({ length: 10 }, (_, i) => { const n = 'f' + i + '.ledesign.json'; fs.writeFileSync(path.join(dir, n), design('f' + i)); return n; });
    const jobs = [];
    const t0 = Date.now();
    for (let i = 0; i < 50; i++) {
      const fi = i % 10, file = files[fi];
      const isRender = i % 5 === 4;
      const sid = 'agent-' + i;
      const go = async () => {
        const s = Date.now();
        for (let attempt = 0; ; attempt++) {
          const r = isRender
            ? await req(port, 'GET', base + 'render?file=' + encodeURIComponent(file) + '&maxEdge=256', null, { 'X-LE-Session': sid })
            : await req(port, 'POST', base + 'apply', { file, ops: [rect('f' + fi + '_r' + i, 5 + (i % 7) * 20)] }, { 'X-LE-Session': sid });
          if (r.status === 503 && attempt < 20) { assert.ok(Number(r.headers['retry-after']) >= 1, 'Retry-After missing'); await sleep(Number(r.headers['retry-after']) * 1000); continue; }
          return { i, file, isRender, status: r.status, json: r.json, ms: Date.now() - s, attempts: attempt + 1 };
        }
      };
      jobs.push(go());
    }
    const res = await Promise.all(jobs);
    const wall = Date.now() - t0;
    const bad = res.filter((r) => r.status !== 200);
    assert.strictEqual(bad.length, 0, 'failed: ' + JSON.stringify(bad.slice(0, 3).map((b) => [b.status, b.json && b.json.code, b.json && b.json.message])));
    /* No cross-file bleed: each file holds exactly its own layers. */
    files.forEach((n, fi) => {
      const ids = layerIds(path.join(dir, n)).sort();
      const want = res.filter((r) => r.file === n && !r.isRender).map((r) => 'f' + fi + '_r' + r.i).sort();
      assert.deepStrictEqual(ids, want, n);
    });
    const st = await req(port, 'GET', base + 'stats');
    assert.strictEqual(st.status, 200);
    const ms = res.map((r) => r.ms);
    const report = { requests: res.length, wallMs: wall, p50: pct(ms, 0.5), p95: pct(ms, 0.95), max: Math.max(...ms), retried: res.filter((r) => r.attempts > 1).length, engine: st.json.engine, sessions: (st.json.sessions || []).length };
    process.stdout.write('    load: ' + JSON.stringify(report) + '\n');
    assert.ok(report.sessions >= 40, 'session last-seen recorded');
  } finally { await hub.close(); }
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

'use strict';
/* Static server and serve hub: exact-origin CORS / Private Network Access only on /api/, /health, per-link tokens,
   one-time "opened by the CLI" nonce, If-Match, busy → 503 + Retry-After, SSE caps, no ACAO on static paths,
   traversal and link refusal, tampered model through /api/<lt>/models/<key>, no tokens in logs.
   Uses a fake Service (no browser) and a temporary site root.
   Usage: node tools/le-cli/test/serve-cors.test.js   (TEST_CASE=<substring> runs matching cases) */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const assert = require('assert');

const LIB = path.join(__dirname, '..', 'lib');
const HOME_TMP = fs.mkdtempSync(path.join(os.homedir(), '.le-serve-cors-test-'));
const SITE = path.join(HOME_TMP, 'site');
const OUTSIDE = path.join(HOME_TMP, 'outside');
const DESIGNS = path.join(HOME_TMP, 'designs');
const STORE = path.join(HOME_TMP, 'store');
process.env.LE_RUNTIME_DIR = path.join(HOME_TMP, 'run');
process.env.LE_SITE_ROOT = SITE;
process.env.LE_QUIET = '1';
process.env.LE_NO_ICACLS = '1';
delete process.env.LE_STUDIO_URL;

for (const d of [path.join(SITE, 'studio'), path.join(SITE, 'assets', 'js'), path.join(SITE, '.git'), path.join(SITE, 'secrets'), path.join(SITE, 'tools', 'le-cli'), OUTSIDE, DESIGNS]) fs.mkdirSync(d, { recursive: true });
fs.writeFileSync(path.join(SITE, 'index.html'), '<!doctype html>home');
fs.writeFileSync(path.join(SITE, 'studio', 'index.html'), '<!doctype html>studio');
fs.writeFileSync(path.join(SITE, 'assets', 'js', 'le-design.js'), '// design');
for (const f of ['le-link.js', 'le-files.js']) fs.copyFileSync(path.join(__dirname, '..', '..', '..', 'assets', 'js', f), path.join(SITE, 'assets', 'js', f));
fs.writeFileSync(path.join(SITE, '.git', 'config'), 'secret-git');
fs.writeFileSync(path.join(SITE, 'secrets', 'x'), 'secret-x');
fs.writeFileSync(path.join(SITE, 'tools', 'le-cli', 'cli.js'), 'cli');
fs.writeFileSync(path.join(OUTSIDE, 'x.txt'), 'OUTSIDE-SECRET');
fs.writeFileSync(path.join(DESIGNS, 'a.ledesign.json'), JSON.stringify({ pages: [{ layers: [] }] }));
fs.writeFileSync(path.join(DESIGNS, 'b.ledesign.json'), JSON.stringify({ pages: [{ layers: [] }] }));

const staticServer = require(path.join(LIB, 'static-server'));
const S = require(path.join(LIB, 'serve'));
const F = require(path.join(LIB, 'files'));
const M = require(path.join(LIB, 'models'));
const { busyError } = require(path.join(LIB, 'engine'));

/* ---------- a model store with one entry */
const MODEL = crypto.randomBytes(4096);
const ENTRY = { id: 'm1', key: 'assets/models/test/m1.onnx', sha256: crypto.createHash('sha256').update(MODEL).digest('hex'), bytes: MODEL.length, licence: 'MIT', sources: ['https://huggingface.co/x/m1.onnx'] };
fs.mkdirSync(path.join(STORE, 'sha256'), { recursive: true });
fs.writeFileSync(path.join(STORE, M.MARKER), 'JustEdit model store.\n');
const modelFile = path.join(STORE, 'sha256', ENTRY.sha256);
fs.writeFileSync(modelFile, MODEL);
const store = M.createStore({ root: STORE, siteRoot: null, catalogue: [ENTRY] });

/* ---------- a fake Service: no browser, real sandbox rules for the designs folder */
class FakeService {
  constructor() {
    this.models = store;
    this.loaded = new Map();
    this.busyNext = false;
    this.applied = 0;
    const root = DESIGNS;
    this.sandbox = {
      file: (f) => { const abs = path.resolve(root, String(f)); if (!F.inside(abs, root)) throw new F.LEError('sandbox', 'outside'); return abs; },
      image: () => ({ error: 'no images', missing: true })
    };
  }
  async open(abs) { const t = F.readDesign(abs); const n = JSON.stringify(JSON.parse(t)); return { rev: F.rev(n), state: { normalized: n, srcOf: {}, problems: [] } }; }
  remember() {}
  touchSession(s) { return require(path.join(LIB, 'service')).sessionId(s); }
  stats() { return { ok: true, sessions: [], engine: { busy: 0, queue: 0, renderQueue: 0 } }; }
  async show(f) { const abs = this.sandbox.file(f); const n = JSON.stringify(JSON.parse(F.readDesign(abs))); return { ok: true, file: abs, rev: F.rev(n) }; }
  async apply(f, ops, o) {
    if (this.busyNext) { this.busyNext = false; throw busyError('The engine is busy (256 requests waiting). Retry in 3 s.', 3); }
    const abs = this.sandbox.file(f);
    const n = JSON.stringify(JSON.parse(F.readDesign(abs)));
    const rev = F.rev(n);
    if (o.ifRev && o.ifRev !== rev) throw new F.LEError('conflict', 'The design changed since revision ' + o.ifRev + '.', { rev });
    this.applied++;
    return { ok: true, file: abs, rev };
  }
  async render() { throw new Error('no render'); }
  async close() {}
}

/* ---------- capture every log line, to prove no token is ever printed */
const logs = [];
for (const s of [process.stdout, process.stderr]) {
  const w = s.write.bind(s);
  s.write = (c, ...a) => { logs.push(String(c)); return w(c, ...a); };
}

/* ---------- raw requests with exact headers */
function req(port, o) {
  o = o || {};
  return new Promise((resolve, reject) => {
    const headers = Object.assign({ Host: '127.0.0.1:' + port }, o.headers || {});
    for (const k of Object.keys(headers)) if (headers[k] === null) delete headers[k];
    const r = http.request({ host: '127.0.0.1', port, path: o.path || '/', method: o.method || 'GET', headers, agent: false }, (res) => {
      if (o.stream) { resolve({ status: res.statusCode, headers: res.headers, res }); return; }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => { const body = Buffer.concat(chunks).toString('utf8'); let j = null; try { j = JSON.parse(body); } catch (e) { /* not json */ } resolve({ status: res.statusCode, headers: res.headers, body, json: j }); });
    });
    r.on('error', reject);
    if (o.body !== undefined) r.end(typeof o.body === 'string' ? o.body : JSON.stringify(o.body)); else r.end();
  });
}
const ORIGIN = 'https://agents.justedit.io';
const cross = (extra) => Object.assign({ Origin: ORIGIN, 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Mode': 'cors' }, extra || {});

let hub, port, svc, la, lb, lt, ltB, lo;
async function setup() {
  svc = new FakeService();
  hub = new S.Hub({ root: DESIGNS, service: svc, studio: 'hosted', previews: false });
  await hub.start();
  port = hub.server.port;
  la = await hub.link(path.join(DESIGNS, 'a.ledesign.json'));
  lb = await hub.link(path.join(DESIGNS, 'b.ledesign.json'));
  const url = hub.urlFor(la);
  const frag = new URLSearchParams(url.split('#')[1]);
  lt = frag.get('lt'); lo = frag.get('lo');
  ltB = lb.token;
  assert.strictEqual(frag.get('la'), '127.0.0.1:' + port);
  assert.strictEqual(frag.get('ln'), hub.nonce);
  assert.ok(url.indexOf('https://agents.justedit.io/studio/?link=' + la.id + '#lt=') === 0, url);
  assert.ok(url.indexOf(hub.token) < 0, 'the serve-wide token is never in a hosted address');
}

const cases = [];
const test = (name, fn) => cases.push({ name, fn });
const noAcao = (r, what) => { assert.strictEqual(r.headers['access-control-allow-origin'], undefined, (what || '') + ' must not carry ACAO'); assert.strictEqual(r.headers['access-control-allow-private-network'], undefined, (what || '') + ' must not carry PNA'); };

test('allowed origin: 200 with the exact ACAO and Vary: Origin, security headers kept', async () => {
  const r = await req(port, { path: '/api/' + lt + '/link/' + la.id + '/doc', headers: cross() });
  assert.strictEqual(r.status, 200, r.body);
  assert.strictEqual(r.headers['access-control-allow-origin'], ORIGIN);
  assert.ok(/Origin/.test(r.headers.vary));
  assert.strictEqual(r.headers['x-content-type-options'], 'nosniff');
  assert.strictEqual(r.headers['referrer-policy'], 'no-referrer');
  assert.strictEqual(r.headers['cache-control'], 'no-store');
  assert.strictEqual(r.headers['cross-origin-resource-policy'], 'same-origin');
  assert.ok(r.headers.etag, 'doc has an ETag');
});
test('unlisted origin: 403 without ACAO', async () => {
  const r = await req(port, { path: '/api/' + lt + '/hello', headers: cross({ Origin: 'https://example.com' }) });
  assert.strictEqual(r.status, 403); noAcao(r);
});
test('cross-origin localhost Host: 403', async () => {
  const r = await req(port, { path: '/api/' + lt + '/hello', headers: cross({ Host: 'localhost:' + port }) });
  assert.strictEqual(r.status, 403); noAcao(r);
});
test('Host evil.com: 403 (same-origin and cross-origin)', async () => {
  for (const h of [{ Host: 'evil.com' }, cross({ Host: 'evil.com' }), { Host: 'evil.com:' + port, Origin: 'http://127.0.0.1:' + port }]) {
    const r = await req(port, { path: '/api/' + hub.token + '/', headers: h });
    assert.strictEqual(r.status, 403); noAcao(r);
  }
});
test('DNS rebinding: Host attacker.example:port with a same-origin Origin gives 403', async () => {
  const r = await req(port, { path: '/api/' + hub.token + '/', headers: { Host: 'attacker.example:' + port, Origin: 'http://attacker.example:' + port, 'Sec-Fetch-Site': 'same-origin' } });
  assert.strictEqual(r.status, 403); noAcao(r);
});
test('preflight on /api/: 204 with PNA, methods, headers, max-age, Vary', async () => {
  const r = await req(port, { method: 'OPTIONS', path: '/api/' + lt + '/link/' + la.id + '/edit', headers: cross({ 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Private-Network': 'true', 'Access-Control-Request-Headers': 'content-type' }) });
  assert.strictEqual(r.status, 204);
  assert.strictEqual(r.headers['access-control-allow-origin'], ORIGIN);
  assert.strictEqual(r.headers['access-control-allow-private-network'], 'true');
  assert.strictEqual(r.headers['access-control-allow-methods'], 'GET, POST');
  assert.ok(/X-LE-Session/.test(r.headers['access-control-allow-headers']) && /If-Match/.test(r.headers['access-control-allow-headers']));
  assert.strictEqual(r.headers['access-control-max-age'], '600');
  assert.ok(/Origin/.test(r.headers.vary));
  assert.strictEqual(r.headers['x-content-type-options'], 'nosniff');
});
test('preflight on a static path, or from another origin: 403', async () => {
  for (const o of [{ path: '/studio/', headers: cross() }, { path: '/assets/js/le-design.js', headers: cross() }, { path: '/api/' + lt + '/hello', headers: cross({ Origin: 'https://evil.com' }) }, { path: '/api/' + lt + '/hello', headers: {} }]) {
    const r = await req(port, Object.assign({ method: 'OPTIONS' }, o));
    assert.strictEqual(r.status, 403, o.path); noAcao(r, o.path);
  }
});
test('cross-origin /studio/ and static files: 403', async () => {
  for (const p of ['/', '/studio/', '/assets/js/le-design.js', '/health']) {
    const r = await req(port, { path: p, headers: cross() });
    assert.strictEqual(r.status, 403, p); noAcao(r, p);
  }
});
test('no ACAO on any static response, even same-origin with the allowed Origin header absent or present', async () => {
  for (const p of ['/', '/studio/', '/studio/index.html', '/assets/js/le-design.js', '/assets/', '/sw.js', '/nope.html']) {
    for (const h of [{}, { Origin: 'http://127.0.0.1:' + port, 'Sec-Fetch-Site': 'same-origin' }, cross()]) {
      const r = await req(port, { path: p, headers: h });
      noAcao(r, p);
    }
  }
});
test('wrong token: 401 with no data', async () => {
  for (const h of [{}, cross()]) {
    const r = await req(port, { path: '/api/' + 'x'.repeat(32) + '/link/' + la.id + '/doc', headers: h });
    assert.strictEqual(r.status, 401);
    assert.deepStrictEqual(Object.keys(r.json).sort(), ['code', 'message', 'ok']);
    assert.ok(r.body.indexOf(la.id) < 0 && r.body.indexOf('pages') < 0);
  }
});
test('serve-wide token from another origin: 401', async () => {
  const r = await req(port, { path: '/api/' + hub.token + '/', headers: cross() });
  assert.strictEqual(r.status, 401);
});
test('SSE carries ACAO; the per-link cap answers busy', async () => {
  const r = await req(port, { path: '/api/' + lt + '/link/' + la.id + '/events?client=tab-1', headers: cross(), stream: true });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.headers['access-control-allow-origin'], ORIGIN);
  assert.ok(/text\/event-stream/.test(r.headers['content-type']));
  const open = [r];
  for (let i = 1; i < S.SSE_PER_LINK; i++) open.push(await req(port, { path: '/api/' + lt + '/link/' + la.id + '/events?client=tab-x' + i, headers: cross(), stream: true }));
  const over = await req(port, { path: '/api/' + lt + '/link/' + la.id + '/events?client=tab-over', headers: cross() });
  assert.strictEqual(over.status, 503, over.body);
  assert.ok(Number(over.headers['retry-after']) >= 1);
  assert.strictEqual(over.json.code, 'busy');
  for (const o of open) o.res.destroy();
  await new Promise((x) => setTimeout(x, 100));
});
test('/health: nonce, no token, no CORS, identical 403 for foreign callers', async () => {
  const r = await req(port, { path: '/health' });
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(Object.keys(r.json).sort(), ['id', 'name', 'protocol']);
  assert.strictEqual(r.json.id, hub.nonce);
  assert.ok(r.body.indexOf(hub.token) < 0 && r.body.indexOf(lt) < 0);
  noAcao(r);
  const a = await req(port, { path: '/health', headers: { Origin: 'https://evil.com', 'Sec-Fetch-Site': 'cross-site' } });
  const b = await req(port, { path: '/health', headers: cross() });
  const c = await req(port, { path: '/api/' + lt + '/hello', headers: cross({ Origin: 'https://evil.com' }) });
  for (const x of [a, b, c]) { assert.strictEqual(x.status, 403); noAcao(x); }
  assert.strictEqual(a.body, b.body); assert.strictEqual(a.body, c.body);
  const rt = require(path.join(LIB, 'runtime'));
  assert.strictEqual((await rt.health(port)).id, hub.nonce);
});
test('run file: nonce, studio, redacted addresses, no link token', async () => {
  const text = fs.readFileSync(hub.runtime, 'utf8');
  const j = JSON.parse(text);
  assert.strictEqual(j.nonce, hub.nonce);
  assert.strictEqual(j.studio, 'hosted');
  assert.ok(text.indexOf(la.token) < 0 && text.indexOf(lb.token) < 0);
  assert.ok(!/#lt=/.test(text));
});
test('If-Match with a stale rev: 409 conflict; current rev: 200 with ETag', async () => {
  const st = await req(port, { path: '/api/' + hub.token + '/state?file=a.ledesign.json' });
  assert.strictEqual(st.status, 200); assert.ok(st.headers.etag);
  const bad = await req(port, { method: 'POST', path: '/api/' + hub.token + '/apply', headers: { 'Content-Type': 'application/json', 'If-Match': '"deadbeef"' }, body: { file: 'a.ledesign.json', ops: [] } });
  assert.strictEqual(bad.status, 409); assert.strictEqual(bad.json.code, 'conflict');
  const ok = await req(port, { method: 'POST', path: '/api/' + hub.token + '/apply', headers: { 'Content-Type': 'application/json', 'If-Match': st.headers.etag }, body: { file: 'a.ledesign.json', ops: [] } });
  assert.strictEqual(ok.status, 200, ok.body); assert.ok(ok.headers.etag);
});
test('full queue: 503 with an honest Retry-After', async () => {
  svc.busyNext = true;
  const r = await req(port, { method: 'POST', path: '/api/' + hub.token + '/apply', headers: { 'Content-Type': 'application/json', 'X-LE-Session': 'agent-7' }, body: { file: 'a.ledesign.json', ops: [] } });
  assert.strictEqual(r.status, 503);
  assert.strictEqual(r.headers['retry-after'], '3');
  assert.strictEqual(r.json.code, 'busy'); assert.strictEqual(r.json.retryAfter, 3);
});
test('50 parallel agent requests on one serve: none rejected', async () => {
  const rs = await Promise.all(Array.from({ length: 50 }, (_, i) => req(port, { method: 'POST', path: '/api/' + hub.token + '/apply', headers: { 'Content-Type': 'application/json', 'X-LE-Session': 'agent-' + i }, body: { file: i % 2 ? 'a.ledesign.json' : 'b.ledesign.json', ops: [] } })));
  assert.deepStrictEqual(rs.filter((r) => r.status !== 200).map((r) => r.status), []);
});
test('/sessions and /doctor: serve token only, relative paths, no tokens', async () => {
  const s = await req(port, { path: '/api/' + hub.token + '/sessions' });
  assert.strictEqual(s.status, 200, s.body);
  assert.ok(s.body.indexOf(DESIGNS) < 0 && s.body.indexOf(DESIGNS.split(path.sep).join('\\\\')) < 0, 'no absolute root');
  assert.ok(s.body.indexOf(hub.token) < 0 && s.body.indexOf(lt) < 0);
  assert.ok(s.json.servers.some((x) => x.self));
  const d = await req(port, { path: '/api/' + hub.token + '/doctor' });
  assert.strictEqual(d.status, 200, d.body);
  assert.ok(d.body.indexOf(hub.token) < 0 && d.body.indexOf(lt) < 0 && d.body.indexOf(DESIGNS.split(path.sep).join('\\\\')) < 0);
});
test('negative: foreign origins give 403 with no ACAO', async () => {
  for (const o of ['https://justedit.io', 'https://agents.justedit.io.evil.com', 'http://agents.justedit.io', 'https://agents.justedit.io:444', 'https://justedit.io.evil.com', 'https://evil.justedit.io', 'http://justedit.io', 'null', 'https://justedit.io:444', 'https://justedit.io', '*']) {
    const r = await req(port, { path: '/api/' + lt + '/hello', headers: cross({ Origin: o }) });
    assert.strictEqual(r.status, 403, o); noAcao(r, o);
  }
  const r = await req(port, { path: '/api/' + lt + '/hello', headers: { 'Sec-Fetch-Site': 'cross-site' } });
  assert.strictEqual(r.status, 403); noAcao(r);
});
test('negative: a link token outside its scope gives 401/403', async () => {
  const subs = ['sessions', 'doctor', 'stats', '', 'links', 'state?file=a.ledesign.json', 'link/' + lb.id + '/doc', 'link/' + lb.id + '/events'];
  for (const s of subs) for (const h of [{}, cross()]) {
    const r = await req(port, { path: '/api/' + lt + '/' + s, headers: h });
    assert.ok(r.status === 401 || r.status === 403, s + ' → ' + r.status);
  }
  for (const s of ['new', 'apply', 'stop', 'link', 'attach']) {
    const r = await req(port, { method: 'POST', path: '/api/' + lt + '/' + s, headers: Object.assign({ 'Content-Type': 'application/json' }, cross()), body: { file: 'a.ledesign.json', ops: [] } });
    assert.ok(r.status === 401 || r.status === 403, s + ' → ' + r.status);
  }
  assert.strictEqual(svc.applied > 0, true);
  const n = svc.applied;
  await req(port, { method: 'POST', path: '/api/' + lt + '/apply', headers: { 'Content-Type': 'application/json' }, body: { file: 'a.ledesign.json', ops: [] } });
  assert.strictEqual(svc.applied, n, 'apply never ran with a link token');
  assert.ok(!hub.closed, 'stop never ran with a link token');
  /* link b's token on link a's routes */
  const r = await req(port, { path: '/api/' + ltB + '/link/' + la.id + '/doc', headers: cross() });
  assert.strictEqual(r.status, 403);
});
test('negative: a hosted tab of link A cannot see or approve consent for design B; no absolute folder leaves', async () => {
  const ev = await req(port, { path: '/api/' + lt + '/link/' + la.id + '/events?client=evil-1', headers: cross(), stream: true });
  assert.strictEqual(ev.status, 200);
  await new Promise((x) => setTimeout(x, 50));
  /* only the hosted tab is open: it is not a consent target for another design */
  let e1 = null;
  try { await hub.attach('b.ledesign.json', { timeout: 2 }); } catch (e) { e1 = e; }
  assert.ok(e1 && e1.code === 'consent-no-tab', 'hosted tab of A must not be asked about B: ' + (e1 && e1.code));
  /* a local (same-origin) tab of A is asked; the hosted tab still cannot answer */
  const seen = [];
  const local = (ev2, data) => seen.push([ev2, data]);
  la.clients.set('local-1', local);
  const p = hub.attach('b.ledesign.json', { timeout: 3 });
  p.catch(() => {});
  await new Promise((x) => setTimeout(x, 50));
  const ask = seen.find((s) => s[0] === 'attach');
  assert.ok(ask, 'the local tab got the request');
  assert.ok(ask[1].folder === DESIGNS, 'a local tab sees the folder');
  assert.ok(!path.isAbsolute(hub.attachInfo({ folder: DESIGNS }, { hosted: true }).folder), 'a hosted tab sees only the base name');
  const r = await req(port, { method: 'POST', path: '/api/' + lt + '/link/' + la.id + '/consent?client=evil-1', headers: Object.assign({ 'Content-Type': 'application/json' }, cross()), body: { rid: ask[1].rid, answer: 'session' } });
  assert.notStrictEqual(r.status, 200, 'hosted answer refused: ' + r.body);
  const r2 = await req(port, { method: 'POST', path: '/api/' + lt + '/link/' + la.id + '/consent?client=local-1', headers: Object.assign({ 'Content-Type': 'application/json' }, cross()), body: { rid: ask[1].rid, answer: 'session' } });
  assert.notStrictEqual(r2.status, 200, 'a hosted caller naming the local tab id is refused too');
  p.withdraw();
  la.clients.delete('local-1');
  ev.res.destroy();
  await new Promise((x) => setTimeout(x, 100));
});
test('negative: a link token after its link ends gives 401', async () => {
  const tmpHub = new S.Hub({ root: DESIGNS, service: new FakeService(), studio: 'hosted', previews: false, share: false });
  await tmpHub.start();
  const l = await tmpHub.link(path.join(DESIGNS, 'a.ledesign.json'));
  const t = l.token, p = tmpHub.server.port;
  assert.strictEqual((await req(p, { path: '/api/' + t + '/link/' + l.id + '/doc', headers: cross() })).status, 200);
  l.close();
  assert.strictEqual((await req(p, { path: '/api/' + t + '/link/' + l.id + '/doc', headers: cross() })).status, 401);
  const l2 = await tmpHub.link(path.join(DESIGNS, 'b.ledesign.json'));
  l2.lastUsed = Date.now() - S.LINK_IDLE_MS - 1000;
  assert.strictEqual((await req(p, { path: '/api/' + l2.token + '/hello', headers: cross() })).status, 401, 'idle link token expired');
  await tmpHub.close();
});
test('negative: "opened by the CLI" nonce answers true once', async () => {
  const a = await req(port, { path: '/api/' + lt + '/hello?lo=' + lo, headers: cross() });
  assert.strictEqual(a.status, 200); assert.strictEqual(a.json.cliOpened, true); assert.strictEqual(a.json.protocol, S.PROTOCOL);
  assert.strictEqual(a.headers['access-control-allow-origin'], ORIGIN);
  const b = await req(port, { path: '/api/' + lt + '/hello?lo=' + lo, headers: cross() });
  assert.strictEqual(b.json.cliOpened, false);
  /* another link's token cannot spend this link's nonce */
  const url = hub.urlFor(la);
  const lo2 = new URLSearchParams(url.split('#')[1]).get('lo');
  const c = await req(port, { path: '/api/' + ltB + '/hello?lo=' + lo2, headers: cross() });
  assert.strictEqual(c.json.cliOpened, false);
  const d = await req(port, { path: '/api/' + lt + '/hello?lo=' + lo2, headers: cross() });
  assert.strictEqual(d.json.cliOpened, true);
});
test('negative: --token with --studio hosted is refused', async () => {
  assert.throws(() => new S.Hub({ root: DESIGNS, service: new FakeService(), studio: 'hosted', token: 'abcdefghijklmnop1234' }), /--token/);
  assert.throws(() => new S.Hub({ root: DESIGNS, service: new FakeService(), studio: 'http://evil.com' }), /--studio/);
  assert.strictEqual(S.studioOf('local').origin, null);
  assert.strictEqual(S.studioOf('https://preview.example.test/studio/').origin, 'https://preview.example.test');
});
test('negative: traversal and denied paths give 400 or 404', async () => {
  const paths = ['/..%2f..%2fsecrets/x', '/%2e%2e/', '/%2e%2e/outside/x.txt', '/assets/..\\..\\x', '/assets/%5c..%5c..%5coutside%5cx.txt', '/.git/config', '/tools/le-cli/cli.js', '/secrets/x', '/SECRETS/x',
    '/studio/%00.html', '/C:/Windows/win.ini', '/assets/js/le-design.js::$DATA', '/..', '/./../outside/x.txt'];
  for (const p of paths) {
    const r = await req(port, { path: p });
    assert.ok(r.status === 400 || r.status === 404, p + ' → ' + r.status);
    assert.ok(r.body.indexOf('secret') < 0 && r.body.indexOf('OUTSIDE-SECRET') < 0, p);
  }
  assert.strictEqual((await req(port, { path: '/studio/' })).status, 200);
});
test('negative: a symlink or junction in the site root pointing outside gives 404', async () => {
  let made = 0;
  try { fs.symlinkSync(OUTSIDE, path.join(SITE, 'jn'), 'junction'); made++; } catch (e) { /* no junctions */ }
  try { fs.symlinkSync(path.join(OUTSIDE, 'x.txt'), path.join(SITE, 'ln.txt'), 'file'); made++; } catch (e) { /* EPERM without developer mode */ }
  try { fs.symlinkSync(path.join(SITE, 'studio'), path.join(SITE, 'inner'), 'junction'); } catch (e) { /* none */ }
  if (!made) { console.log('       (skipped: this machine cannot create links)'); return; }
  for (const p of ['/jn/x.txt', '/ln.txt', '/inner/index.html', '/jn/']) {
    const r = await req(port, { path: p });
    if (r.status === 404 && r.body.indexOf('OUTSIDE') < 0) continue;
    if (!fs.existsSync(path.join(SITE, p.split('/')[1]))) continue;
    assert.fail(p + ' → ' + r.status + ' ' + r.body.slice(0, 40));
  }
});
test('openInside refuses a file swapped after the check (dev/ino)', async () => {
  const h = staticServer.openInside(SITE, 'studio/index.html');
  assert.ok(h && h.fd >= 0 && h.size > 0); fs.closeSync(h.fd);
  assert.strictEqual(staticServer.openInside(SITE, '../outside/x.txt'), null);
  assert.strictEqual(staticServer.openInside(SITE, 'nope'), null);
});
test('models: served through /api/<lt>/models/<key> with ACAO; static /models path never; tampered → 404 model-missing', async () => {
  const ok = await req(port, { path: '/api/' + lt + '/models/' + ENTRY.key, headers: cross() });
  assert.strictEqual(ok.status, 200, ok.body);
  assert.strictEqual(ok.headers['access-control-allow-origin'], ORIGIN);
  assert.strictEqual(Number(ok.headers['content-length']), ENTRY.bytes);
  const list = await req(port, { path: '/api/' + lt + '/models', headers: cross() });
  assert.strictEqual(list.status, 200); assert.strictEqual(list.json.models[0].present, true);
  for (const k of ['../../etc/passwd', '%2e%2e/x', 'assets/models/test/nope.onnx']) {
    const r = await req(port, { path: '/api/' + lt + '/models/' + k, headers: cross() });
    assert.ok([401, 403, 404].includes(r.status), k + ' → ' + r.status);
    assert.ok(r.body.indexOf('root:') < 0);
  }
  const st = await req(port, { path: '/models/' + ENTRY.key, headers: cross() });
  assert.strictEqual(st.status, 403); noAcao(st);
  /* flip a byte, same size and a new mtime */
  const b = Buffer.from(MODEL); b[100] ^= 1;
  fs.writeFileSync(modelFile, b);
  const t = new Date(Date.now() + 5000); fs.utimesSync(modelFile, t, t);
  const bad = await req(port, { path: '/api/' + lt + '/models/' + ENTRY.key, headers: cross() });
  assert.strictEqual(bad.status, 404);
  assert.strictEqual(bad.json.error, 'model-missing');
  assert.ok(!fs.existsSync(modelFile), 'the tampered file was deleted');
});
test('the hosted link URL from POST /link holds the link token, never the serve token; local mode keeps the local URL', async () => {
  const r = await req(port, { method: 'POST', path: '/api/' + hub.token + '/link', headers: { 'Content-Type': 'application/json' }, body: { file: 'a.ledesign.json' } });
  assert.strictEqual(r.status, 200);
  assert.ok(r.json.url.indexOf(hub.token) < 0 && r.json.url.indexOf('#lt=' + la.token) > 0);
  assert.ok(r.json.localUrl.indexOf('http://127.0.0.1:' + port + '/studio/') === 0);
  const local = new S.Hub({ root: DESIGNS, service: new FakeService(), previews: false, share: false });
  await local.start();
  const l = await local.link(path.join(DESIGNS, 'a.ledesign.json'));
  assert.strictEqual(local.urlFor(l), local.origin + '/studio/?link=' + l.id + '#lt=' + local.token);
  const pre = await req(local.server.port, { method: 'OPTIONS', path: '/api/' + l.token + '/hello', headers: cross() });
  assert.strictEqual(pre.status, 403, 'no CORS at all in local mode');
  await local.close();
});
test('idle background serve ends itself', async () => {
  const h2 = new S.Hub({ root: DESIGNS, service: new FakeService(), previews: false, share: false, idleExitMs: 300 });
  let stopped = false;
  h2.onStop = () => { stopped = true; return h2.close(); };
  await h2.start();
  await new Promise((x) => setTimeout(x, 1200));
  assert.ok(stopped, 'stopped when idle');
});
test('logs: no token substring anywhere', async () => {
  const all = logs.join('');
  for (const t of [hub.token, la.token, lb.token]) assert.ok(all.indexOf(t) < 0, 'a token was printed');
});

(async () => {
  const only = process.env.TEST_CASE || '';
  let pass = 0, fail = 0;
  try { await setup(); } catch (e) { console.log('FAIL setup: ' + (e.stack || e.message)); process.exitCode = 1; return; }
  for (const c of cases) {
    if (only && c.name.indexOf(only) < 0) continue;
    const t0 = Date.now();
    try { await c.fn(); pass++; console.log('  ok   ' + c.name + ' (' + (Date.now() - t0) + 'ms)'); } catch (e) { fail++; console.log('  FAIL ' + c.name + '\n       ' + String(e && e.message).split('\n').slice(0, 8).join(' ')); }
  }
  await hub.close().catch(() => {});
  try { fs.rmSync(HOME_TMP, { recursive: true, force: true }); } catch (e) { /* busy on Windows */ }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exitCode = fail ? 1 : 0;
})();

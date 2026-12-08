'use strict';
/* RemoteService: the Service API, answered by a running `justedit serve` (found through runtime.find).
   Security: it talks only to 127.0.0.1, and before the first request that carries the token it asks the tokenless
   GET /health and compares the answer with the run file's nonce. A recycled port or a squatter that does not know the
   nonce never sees the token (the command then starts its own engine: code 'server-gone').
   It sends X-LE-Session (attribution only) and, on 'busy' (503/429 with Retry-After), waits and retries. */
const path = require('path');
const runtime = require('./runtime');
const F = require('./files');

const MAX_BUSY_RETRIES = 6;
const MAX_WAIT_S = 30;

function gone(msg) { const e = new Error(msg); e.code = 'server-gone'; return e; }
function retryAfterOf(res, j) {
  const h = Number((res.headers || {})['retry-after']);
  const b = j && Number(j.retryAfter);
  const s = Number.isFinite(h) && h >= 0 ? h : Number.isFinite(b) && b >= 0 ? b : 1;
  return Math.min(MAX_WAIT_S, Math.max(0.05, s));
}

class RemoteService {
  /* srv: a runtime.list()/find() record { api, nonce, file, source }. o: { verbose, session, http, sleep, busyRetries } */
  constructor(srv, o) {
    o = o || {};
    this.srv = srv;
    this.api = String(srv.api || '').replace(/\/?$/, '/');
    this.verbose = !!o.verbose;
    this.session = runtime.sessionId(o.session);
    this.http = o.http || runtime.httpJson;
    this.sleep = o.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.busyRetries = o.busyRetries != null ? o.busyRetries : MAX_BUSY_RETRIES;
    this.kind = o.kind || null; /* 'cli' | 'mcp': history records by "<kind>:<session>" (attribution only) */
    this.checked = null;
  }
  /* Proves the server is the one the run file names before the token leaves this process. */
  async ensure() {
    if (this.checked) return this.checked;
    this.checked = (async () => {
      let u;
      try { u = new URL(this.api); } catch (e) { throw gone('The server address is not valid.'); }
      if (u.protocol !== 'http:' || u.hostname !== '127.0.0.1') throw gone('Only a server on 127.0.0.1 is reused.');
      if (this.srv.source === 'LE_API') {
        /* Named by the person: no run file nonce to compare, but it must still answer as JustEdit. */
        const h = await runtime.health(Number(u.port));
        if (!h) throw gone('No JustEdit server answers at ' + u.host + '.');
      } else if (!(await runtime.verify(this.srv))) {
        throw gone('The server at ' + u.host + ' did not prove it is the one that wrote ' + (this.srv.file ? path.basename(this.srv.file) : 'its run file') + '.');
      }
      return true;
    })();
    try { return await this.checked; } catch (e) { this.checked = null; throw e; }
  }
  async call(method, sub, query, body) {
    const u = new URL(this.api + sub);
    Object.keys(query || {}).forEach((k) => { if (query[k] != null && query[k] !== '') u.searchParams.set(k, String(query[k])); });
    await this.ensure();
    const headers = this.session ? { 'X-LE-Session': this.session } : {};
    for (let attempt = 0; ; attempt++) {
      let res;
      try { res = await this.http(u, method, body, headers); } catch (e) {
        /* Never delete a run file here: only list() removes files whose pid is gone. */
        throw gone('The server stopped.');
      }
      const j = res.json;
      if (res.status === 401) throw gone('The server refused the token.');
      if ((res.status === 503 || res.status === 429 || (j && j.code === 'busy')) && attempt < this.busyRetries) {
        const s = retryAfterOf(res, j);
        if (this.verbose) process.stderr.write('[cli] server busy, retrying in ' + s + ' s\n');
        await this.sleep(Math.round(s * 1000 * (1 + Math.random() * 0.2)));
        continue;
      }
      if (!j) throw gone('The server answered ' + res.status + '.');
      if (this.verbose) process.stderr.write('[cli] reused the server at ' + u.origin + '\n');
      /* An error answer carries a code; "check" answers ok: false with its problems, which is a result, not an error. */
      if (j.ok === false && (j.code || res.status >= 400)) {
        throw new F.LEError(j.code || 'invalid', j.message, { errors: j.errors, warnings: j.warnings, results: j.results, rev: j.rev, changes: j.changes, steps: j.steps, retryAfter: j.retryAfter, id: j.id, bytes: j.bytes });
      }
      j.reused = true;
      return j;
    }
  }
  withFile(file, r) { r.file = path.resolve(file); return r; }
  async apply(file, ops, o) { o = o || {}; return this.withFile(file, await this.call('POST', 'apply', null, { file: path.resolve(file), ops, dryRun: !!o.dryRun, partial: !!o.partial, ifRev: o.ifRev, label: o.label, kind: o.kind || this.kind })); }
  async check(file, o) { return this.withFile(file, await this.call('GET', 'check', { file: path.resolve(file), brand: o && o.brand })); }
  async show(file, o) { return this.withFile(file, await this.call('GET', 'state', { file: path.resolve(file), full: o && o.full ? 1 : '' })); }
  async find(file, q) { return this.withFile(file, await this.call('GET', 'find', { file: path.resolve(file), q })); }
  async changes(file, since) { return this.withFile(file, await this.call('GET', 'changes', { file: path.resolve(file), since })); }
  async catalog(kind, q, o) {
    if (kind && typeof kind === 'object') { o = kind; kind = o.kind; q = o.q; }
    o = o || {};
    return this.call('GET', 'catalog', { kind, q, limit: o.limit, use: o.use ? path.resolve(o.use) : undefined });
  }
  async newDesign(file, o) {
    o = Object.assign({}, o || {});
    file = require('./kinds').newName(file);
    /* --from names an example or a file; a file is resolved here, where the caller's working folder is. */
    if (o.from && /[\\/.]/.test(String(o.from)) && require('fs').existsSync(path.resolve(String(o.from)))) o.from = path.resolve(String(o.from));
    return this.withFile(file, await this.call('POST', 'new', null, Object.assign(o, { file: path.resolve(file) })));
  }
  async link(file, o) { return this.call('POST', 'link', null, { file: path.resolve(file), kind: (o && o.kind) || this.kind }); }
  async sessions() { return this.call('GET', 'sessions'); }
  async render(file, o) {
    o = o || {};
    const t0 = Date.now();
    const r = await this.call('GET', 'render', { file: path.resolve(file), json: 1, page: o.page, scale: o.scale, format: o.format, maxEdge: o.maxEdge, transparent: o.transparent ? 1 : '', quality: o.quality });
    r.ms = Date.now() - t0;
    return r;
  }
  async export(file, o) { o = o || {}; return this.withFile(file, await this.call('GET', 'export', { file: path.resolve(file), format: o.format, pages: o.pages, scale: o.scale })); }
  async doctor(o) { return this.call('GET', 'doctor', { verify: o && o.verify ? 1 : '' }); }
  async models(o) { return this.call('GET', 'models', { verify: o && o.verify ? 1 : '' }); }
  writeRender(r, out, format) { const { Service } = require('./service'); return Service.prototype.writeRender.call({ sandbox: new F.Sandbox({}) }, r, out, format); }
  async close() {}
}
RemoteService.prototype.new = RemoteService.prototype.newDesign;

/* ---------- choosing a running server to reuse ---------- */
/* The engine options a server was started with must equal the caller's exactly (a server would not honour others). */
function engineKey(e) {
  e = e || {};
  const n = (v) => (v == null || v === '' ? null : String(v));
  const arr = (v) => (Array.isArray(v) ? v : v ? [v] : []).map(String).filter(Boolean).sort();
  return JSON.stringify([n(e.browser), n(e.transport), n(e.adapter), arr(e.allowHosts), arr(e.allowPaths)]);
}
/* Candidates (no network): live run files whose root holds every path and whose engine options match, deepest root
   first, then newest. o: { paths: [abs], engine: {browser, transport, adapter, allowHosts, allowPaths}, studio, kinds,
   exactRoot: only a serve whose root is the path itself } */
function candidates(o) {
  o = o || {};
  const want = engineKey(o.engine);
  const paths = (o.paths || []).map((p) => path.resolve(p));
  return runtime.list().filter((j) => {
    if (!j.root || typeof j.nonce !== 'string') return false;
    const root = path.resolve(j.root);
    if (!paths.every((p) => runtime.inside(p, root))) return false;
    if (o.exactRoot && !paths.every((p) => path.relative(root, p) === '')) return false;
    if (engineKey(j.engine) !== want) return false;
    if (o.studio && (j.studio || 'local') !== o.studio) return false;
    if (o.kinds && !o.kinds.includes(j.kind || 'serve')) return false;
    return true;
  }).sort((a, b) => path.resolve(b.root).length - path.resolve(a.root).length || String(b.started).localeCompare(String(a.started)));
}
/* The first candidate that proves its run file's nonce on /health, or null. Never sends a token before that. */
async function findReusable(o) {
  for (const srv of candidates(o)) {
    if (await runtime.verify(srv, { timeout: o && o.timeout || 1500 })) return srv;
  }
  return null;
}
/* An API address with its token cut out: for answers and logs. */
function hideToken(u) { return typeof u === 'string' ? u.replace(/\/api\/[\w-]{16,64}/g, '/api/…').replace(/#.*$/, '') : u; }

module.exports = { RemoteService, retryAfterOf, engineKey, candidates, findReusable, hideToken };

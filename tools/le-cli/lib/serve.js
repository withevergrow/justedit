'use strict';
/* justedit serve / link — the app for people on 127.0.0.1, a small JSON API for agents under /api/<token>/, and the
   live-link bridge between a design file on disk and open studio tabs.

   Security: bound to 127.0.0.1 only; every request must carry our own Host (and Origin, when a browser sends one) and
   must not be marked cross-site by Fetch metadata; every API path carries the per-run token, compared in constant
   time; bodies are JSON only and capped; files are limited to the served folder. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const staticServer = require('./static-server');
const F = require('./files');
const { LEError } = F;

const runtime = require('./runtime');

const MAX_BODY = 24 * 1024 * 1024;
/* The wire protocol of /health, /api/<t>/hello and the hosted studio client. */
const PROTOCOL = 1;
const HOSTED_ORIGIN = 'https://agents.justedit.io';
/* A hosted link token ends with its link, or after this long without a request or an open tab. */
const LINK_IDLE_MS = 12 * 60 * 60 * 1000;
/* Live-update streams: per link (tabs) and per server (agents watching files). */
const SSE_PER_LINK = 16;
const SSE_EVENTS = 128;

/* --studio local | hosted | <https or loopback URL> (or LE_STUDIO_URL) → { mode, origin, base }. */
function studioOf(v) {
  const s = v == null ? '' : String(v).trim();
  if (!s || s === 'local') return { mode: 'local', origin: null, base: null };
  if (s === 'hosted') return { mode: 'hosted', origin: HOSTED_ORIGIN, base: HOSTED_ORIGIN + '/studio/' };
  const origin = staticServer.exactOrigin(s);
  if (!origin) throw new LEError('usage', '--studio is "local", "hosted" or an https:// (or http://127.0.0.1) address.');
  let base;
  try { const u = new URL(s); base = origin + (/\/studio\/?$/.test(u.pathname) ? u.pathname.replace(/\/?$/, '/') : u.pathname.replace(/\/?$/, '/') + 'studio/'); } catch (e) { base = origin + '/studio/'; }
  return { mode: 'url', origin, base };
}
/* An address without its #fragment (where tokens live): safe for run files and logs. */
function redact(u) { return typeof u === 'string' ? u.replace(/#.*$/, '') : u; }
/* If-Match: "rev" or W/"rev" → rev. */
function ifMatch(req) { const v = String(req.headers['if-match'] || '').trim(); return v ? v.replace(/^W\//, '').replace(/^"|"$/g, '') : ''; }

function json(res, status, obj, extra) {
  const body = JSON.stringify(obj);
  res.writeHead(status, staticServer.securityHeaders(Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) }, extra || {})));
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (type !== 'application/json') { reject(new LEError('invalid', 'Send JSON with Content-Type: application/json.')); req.resume(); return; }
    const chunks = [];
    let size = 0;
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { reject(new LEError('too-large', 'The request body is larger than 24 MB.')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(new LEError('invalid', 'The body is not valid JSON.')); } });
    req.on('error', reject);
  });
}
function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
const STATUS = { invalid: 422, conflict: 409, 'not-found': 404, sandbox: 403, 'too-large': 413, exists: 409, unsupported: 501, 'no-session': 404,
  busy: 503, locked: 423, 'model-missing': 404, integrity: 502,
  'consent-refused': 403, 'consent-cancelled': 403, 'consent-timeout': 504, 'consent-tab-closed': 409, 'consent-no-tab': 409 };
function fail(res, e) {
  const code = e.code || 'error';
  /* busy: an honest Retry-After (seconds), the same number in the body for callers that only read JSON. */
  const ra = code === 'busy' ? Math.max(1, Math.ceil(Number(e.retryAfter) || 1)) : undefined;
  json(res, STATUS[code] || (code === 'no-browser' ? 503 : 500), { ok: false, code, message: e.message, errors: e.errors || [{ path: '', message: e.message }], warnings: e.warnings, results: e.results, url: e.url, rev: e.rev, changes: e.changes, steps: e.steps, retryAfter: ra },
    ra ? { 'Retry-After': String(ra) } : undefined);
}
function sse(res) {
  res.writeHead(200, staticServer.securityHeaders({ 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' }));
  res.write('retry: 1500\n\n');
  const send = (event, data) => { try { res.write('event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n'); } catch (e) { /* closed */ } };
  const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch (e) {} }, 15000);
  ping.unref();
  res.on('close', () => clearInterval(ping));
  return send;
}

/* Watches one file: fs.watch on its folder (survives an editor's write-then-rename save) plus a slow poll. */
class Watcher {
  constructor(file, onChange) {
    this.file = file;
    this.onChange = onChange;
    this.timer = null;
    this.sig = this.signature();
    const dir = path.dirname(file), base = path.basename(file);
    try {
      this.w = fs.watch(dir, { persistent: false }, (ev, name) => { if (!name || name === base) this.kick(); });
      this.w.on('error', () => {});
    } catch (e) { this.w = null; }
    this.poll = setInterval(() => { if (this.signature() !== this.sig) this.kick(); }, 600);
    this.poll.unref();
  }
  signature() { try { const s = fs.statSync(this.file); return s.size + ':' + s.mtimeMs + ':' + s.ino; } catch (e) { return 'gone'; } }
  kick() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.sig = this.signature(); this.onChange(this.sig); }, 120);
  }
  close() { clearTimeout(this.timer); clearInterval(this.poll); if (this.w) this.w.close(); }
}

/* ------------------------------------------------------------------ the live link */
class Link {
  constructor(hub, abs) {
    this.hub = hub;
    this.svc = hub.svc;
    this.abs = abs;
    this.id = crypto.randomBytes(9).toString('base64url');
    this.clients = new Map(); /* client id → send */
    this.history = new Map();
    this.base = null; this.rev = null; this.srcOf = {};
    this.lastWritten = null;
    this.chain = Promise.resolve();
    this.gone = false;
    this.lastConflicts = [];
    this.errors = [];
    this.seq = 0;
    this.refs = new Set(); /* pictures the design on disk has named: all a link token may read */
    /* The per-link token: opens only this link's routes, /hello and /models (hosted studio). Never written to disk. */
    this.token = staticServer.token(24);
    this.lastUsed = Date.now();
    this.ended = false;
  }
  get name() { return path.basename(this.abs); }
  expired(now) { return this.ended || (this.clients.size === 0 && (now || Date.now()) - this.lastUsed > LINK_IDLE_MS); }
  serial(fn) { const p = this.chain.then(fn, fn); this.chain = p.catch(() => {}); return p; }
  remember(rev, doc) {
    this.history.set(rev, doc);
    while (this.history.size > 40) this.history.delete(this.history.keys().next().value);
  }
  async start() {
    await this.serial(() => this.loadFromDisk(true));
    this.watcher = new Watcher(this.abs, () => this.serial(() => this.loadFromDisk(false)));
    return this;
  }
  broadcast(event, data, except) { for (const [cid, send] of this.clients) if (cid !== except) send(event, data); }

  async loadFromDisk(first) {
    let text;
    try { text = F.readDesign(this.abs); } catch (e) {
      if (!this.gone) {
        this.gone = true;
        this.lastFileText = null;
        this.lastWritten = null;
        this.broadcast('gone', { file: this.name });
        this.writeStatus({ ok: false, errors: [{ path: '', message: 'The design file was deleted or moved. The last good version is still open in the browser.' }] });
      }
      if (first) throw e;
      return;
    }
    this.gone = false;
    /* An editor (or an agent) may be half-way through writing: give a file that is not JSON yet one more look. */
    if (!first) { try { JSON.parse(text); } catch (e) { await new Promise((r) => setTimeout(r, 350)); try { text = F.readDesign(this.abs); } catch (e2) { return; } } }
    /* The same bytes as the last sync: nothing to do, unless an error is showing (a broken file put back as it was). */
    if (!first && !this.errors.length && text === this.lastWritten) return;
    if (!first && !this.errors.length && this.lastFileText === text) return;
    /* A broken file saved again with the same bytes: the error is already showing, say nothing more. */
    if (!first && this.errors.length && this.lastBadText === text) return;
    this.lastFileText = text;
    let r;
    try { r = await this.svc.open(this.abs); } catch (e) {
      this.lastBadText = text;
      this.errors = e.errors || [{ path: '', message: e.message }];
      this.writeStatus({ ok: false, errors: this.errors, warnings: e.warnings || [] });
      this.broadcast('status', { ok: false, errors: this.errors });
      if (first) throw e;
      return;
    }
    const recovered = this.errors.length > 0;
    this.errors = [];
    const normalized = r.state.normalized;
    this.srcOf = Object.assign({}, this.srcOf, r.state.srcOf || {});
    this.base = JSON.parse(normalized);
    F.opsImageRefs([JSON.parse(text).pages, this.base.pages]).forEach((r) => this.refs.add(r.src));
    this.rev = F.rev(normalized);
    this.baseText = normalized;
    this.remember(this.rev, this.base);
    this.seq++;
    this.lastConflicts = [];
    if (!first) this.broadcast('doc', { rev: this.rev, seq: this.seq, text: normalized, srcOf: this.srcOf, from: 'file' });
    this.svc.remember(this.abs, normalized, 'file', r.rev);
    /* Valid again after an error (fixed, or put back as it was, even with the same revision): say so at once, before
       the preview is drawn, so the tab does not keep showing an error that is gone. */
    if (recovered) { this.writeStatus({ ok: true, errors: [], warnings: r.state.problems || [] }); this.broadcast('status', { ok: true, rev: this.rev, errors: [], recovered: true }); }
    await this.feedback(r.state.problems);
  }

  /* status.json and preview-<page>.png next to the design, after every sync. */
  writeStatus(extra) {
    const dir = F.statusDir(this.abs);
    const notes = this.base && Array.isArray(this.base.notes) ? this.base.notes : [];
    /* Each write starts from the last status (so a tab connecting does not hide an error), then refreshes the rest. */
    const st = Object.assign({ ok: true, errors: [], warnings: [] }, this.lastStatus || {}, extra || {}, {
      rev: this.rev, file: this.name, updated: new Date().toISOString(), tabs: this.clients.size, conflicts: this.lastConflicts,
      notes: { open: notes.filter((n) => n.status !== 'done').length, list: notes.filter((n) => n.status !== 'done') },
      /* What the person is pointing at in the tab that reported last: "make this bigger" → these ids. */
      selection: this.pointing().selection, page: this.pointing().page
    });
    st.linked = extra && extra.linked === false ? false : !this.hub.closed;
    this.lastStatus = st;
    try { F.writeAtomic(path.join(dir, 'status.json'), JSON.stringify(st, null, 2) + '\n'); } catch (e) { /* folder not writable */ }
    return st;
  }
  async feedback(problems) {
    this.writeStatus({ ok: true, errors: [], warnings: problems || [] });
    if (this.hub.opts.previews === false) return;
    try {
      const r = await this.svc.render(this.abs, { page: 'all', maxEdge: 1080, format: 'png' });
      const dir = F.statusDir(this.abs);
      fs.mkdirSync(dir, { recursive: true });
      r.pages.forEach((p) => F.writeAtomic(path.join(dir, 'preview-' + p.index + '.png'), Buffer.from(p.data, 'base64')));
      for (const f of fs.readdirSync(dir)) { const m = /^preview-(\d+)\.png$/.exec(f); if (m && Number(m[1]) >= r.pages.length) fs.unlinkSync(path.join(dir, f)); }
      this.broadcast('status', { ok: true, rev: this.rev, previews: r.pages.length });
    } catch (e) { /* the status file already says ok; previews are best effort */ }
  }

  /* Pictures this design already names. A link token reads only these, and cannot add another file by editing it in. */
  owns(rel) { return this.refs.has(rel) || Object.values(this.srcOf).includes(rel) || F.opsImageRefs(this.base && this.base.pages).some((r) => r.src === rel); }
  /* The person edited in a tab. Three-way merge against the base the tab started from; the person wins per layer. */
  edit(body, client, own) {
    return this.serial(async () => {
      if (!body || typeof body !== 'object' || !body.doc || typeof body.doc !== 'object') throw new LEError('invalid', 'Send { baseRev, doc, assets }.');
      /* The agent may have written the file a moment ago and the watcher not fired yet: read it first. */
      await this.loadFromDisk(false).catch(() => {});
      const ours = JSON.parse(JSON.stringify(body.doc));
      this.storeAssets(body.assets || {});
      mapSrc(ours, this.srcOf);
      if (own) {
        const other = F.opsImageRefs(ours).find((r) => r.src && F.isRelative(r.src) && !this.owns(r.src));
        if (other) throw new LEError('sandbox', 'A link token cannot add the file ' + other.src.slice(0, 200) + ' to the design. Send the picture itself in "assets".');
      }
      const base0 = this.history.get(body.baseRev) || this.base;
      /* A tab cannot show a picture that is not on disk yet; it sends that layer without its path. Keep the path. */
      keepUnresolved(ours, base0, (rel) => !!this.svc.sandbox.image(this.abs, rel).missing);
      const core = require('./link-core');
      const m = core.merge(strip(base0), strip(ours), strip(this.base));
      const merged = m.doc;
      /* Notes: the tab may have added some; merge already unioned them. */
      const r = await this.svc.loadText(this.abs, JSON.stringify(merged), this.abs).catch((e) => { throw e; });
      const text = r.text;
      this.lastWritten = text;
      this.lastFileText = text;
      await F.withFileLock(this.abs, async () => F.writeAtomic(this.abs, text));
      this.svc.loaded.set(this.abs, { rev: F.rev(text), srcOf: r.srcOf, problems: r.problems, warnings: r.warnings, remote: r.remote, normalized: text });
      this.srcOf = Object.assign({}, this.srcOf, r.srcOf || {});
      this.base = JSON.parse(text);
      this.baseText = text;
      this.rev = F.rev(text);
      this.remember(this.rev, this.base);
      this.seq++;
      this.svc.remember(this.abs, text, 'person');
      this.lastConflicts = m.conflicts.map((c) => ({ page: c.page, layer: c.layer, field: c.field, kind: c.kind, kept: 'person', agent: c.agent, message: c.layer ? 'The person changed "' + c.layer + '" while you did; their version was kept. Yours is in "agent".' : 'The person and you both changed ' + (c.field || 'a page') + '; theirs was kept.' }));
      const mergedFromAgent = !core.same(strip(this.base), core.keepIds(strip(ours), this.base));
      this.broadcast('doc', { rev: this.rev, seq: this.seq, text, srcOf: this.srcOf, from: 'tab' }, client);
      this.feedback(r.problems).catch(() => {});
      return { ok: true, rev: this.rev, seq: this.seq, text, srcOf: this.srcOf, conflicts: this.lastConflicts, merged: mergedFromAgent, problems: r.problems };
    });
  }
  /* What the person points at now: only while the tab that reported it is open, and only layers that still exist. */
  pointing() {
    const p = this.pointer;
    if (!p || (p.client && !this.clients.has(p.client))) return { selection: [], page: p && !p.client ? p.page : 0 };
    const pg = this.base && Array.isArray(this.base.pages) ? this.base.pages[p.page] : null;
    const ids = new Set(pg && Array.isArray(pg.layers) ? pg.layers.map((l) => l && l.id) : []);
    return { selection: this.base ? p.selection.filter((x) => ids.has(x)) : p.selection, page: p.page };
  }
  /* A tab reports what the person selected and which page is open (ids only, checked here). */
  point(body, client) {
    const sel = Array.isArray(body && body.selection) ? body.selection.filter((x) => typeof x === 'string' && /^[\w:.-]{1,48}$/.test(x)).slice(0, 50) : [];
    const page = Number.isInteger(body && body.page) && body.page >= 0 && body.page < 1000 ? body.page : 0;
    const same = this.pointer && this.pointer.page === page && JSON.stringify(this.pointer.selection) === JSON.stringify(sel);
    this.pointer = { selection: sel, page, client: client || null, at: new Date().toISOString() };
    if (!same) { this.writeStatus(); this.broadcast('pointer', { selection: sel, page }, client); }
    return { ok: true };
  }
  storeAssets(assets) {
    for (const id of Object.keys(assets)) {
      if (!/^[0-9a-f]{64}$/.test(id) || this.srcOf[id]) continue;
      const m = /^data:image\/(png|jpeg|webp|gif|avif);base64,([A-Za-z0-9+/=]+)$/.exec(String(assets[id] || ''));
      if (!m) continue;
      const buf = Buffer.from(m[2], 'base64');
      if (buf.length > 80 * 1024 * 1024) continue;
      if (crypto.createHash('sha256').update(buf).digest('hex') !== id) continue;
      const rel = 'assets/' + id.slice(0, 16) + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1]);
      const target = this.svc.sandbox.file(path.join(path.dirname(this.abs), rel), 'the picture');
      if (!fs.existsSync(target)) { fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, buf); }
      this.srcOf[id] = rel;
    }
  }
  note(body) {
    return this.serial(async () => {
      const text = String((body && body.text) || '').trim();
      if (!text) throw new LEError('invalid', 'A note needs text.');
      const op = { op: 'note.add', note: { text, layer: body.layer || undefined, page: typeof body.page === 'number' ? body.page : undefined, by: 'person', at: new Date().toISOString(), status: 'open' } };
      Object.keys(op.note).forEach((k) => op.note[k] === undefined && delete op.note[k]);
      const r = await this.svc.apply(this.abs, [op], { label: 'note', returnText: true, by: 'person' });
      this.lastWritten = r.text; this.lastFileText = r.text;
      this.base = JSON.parse(r.text); this.baseText = r.text; this.rev = r.rev; this.remember(this.rev, this.base);
      this.svc.remember(this.abs, r.text, 'person');
      this.seq++;
      this.broadcast('doc', { rev: this.rev, seq: this.seq, text: r.text, srcOf: this.srcOf, from: 'note' });
      this.writeStatus({ ok: true, errors: [], warnings: r.problems || [] });
      return { ok: true, rev: this.rev, seq: this.seq, notes: this.base.notes || [] };
    });
  }
  file(rel, res, own) {
    if (own && !this.owns(rel)) { json(res, 403, { ok: false, code: 'sandbox', message: 'A link token opens only the pictures of its own design.' }); return; }
    const got = this.svc.sandbox.image(this.abs, rel);
    if (got.error) { json(res, got.missing ? 404 : 403, { ok: false, code: got.missing ? 'not-found' : 'sandbox', message: got.error }); return; }
    const ext = path.extname(got.abs).toLowerCase();
    const type = staticServer.TYPES[ext];
    if (!type || !/^image\//.test(type) || ext === '.svg') { json(res, 415, { ok: false, code: 'unsupported', message: 'Only images are served.' }); return; }
    res.writeHead(200, staticServer.securityHeaders({ 'Content-Type': type }));
    fs.createReadStream(got.abs).pipe(res);
  }
  close() {
    this.ended = true;
    if (this.watcher) this.watcher.close();
    this.broadcast('bye', { reason: 'The local server stopped.' });
    for (const send of this.clients.values()) { try { send.res.end(); } catch (e) { /* gone */ } }
    this.writeStatus({ linked: false });
  }
}
function strip(d) { const o = JSON.parse(JSON.stringify(d || {})); delete o.$schema; return o; }
function keepUnresolved(ours, base, isMissing) {
  if (!base || !Array.isArray(base.pages) || !ours || !Array.isArray(ours.pages)) return;
  ours.pages.forEach((pg, pi) => {
    const bp = base.pages[pi];
    if (!pg || !bp || !Array.isArray(pg.layers)) return;
    const by = new Map((bp.layers || []).filter((l) => l && l.id != null).map((l) => [l.id, l]));
    for (const l of pg.layers) {
      const b = l && by.get(l.id);
      if (b && l.type === 'image' && !l.src && typeof b.src === 'string' && F.isRelative(b.src) && !/^data:/i.test(b.src) && isMissing(b.src)) { l.src = b.src; if (b.crop && !l.crop) l.crop = JSON.parse(JSON.stringify(b.crop)); }
    }
    if (bp.background && typeof bp.background.src === 'string' && F.isRelative(bp.background.src) && !(pg.background && pg.background.src) && isMissing(bp.background.src)) pg.background = JSON.parse(JSON.stringify(bp.background));
  });
}
function mapSrc(o, srcOf) {
  if (Array.isArray(o)) { o.forEach((x) => mapSrc(x, srcOf)); return; }
  if (!o || typeof o !== 'object') return;
  for (const k of Object.keys(o)) {
    if (k === 'src' && typeof o[k] === 'string' && /^[0-9a-f]{64}$/.test(o[k]) && srcOf[o[k]]) o[k] = srcOf[o[k]];
    else mapSrc(o[k], srcOf);
  }
}

/* ------------------------------------------------------------------ the hub: static app + API + links */
class Hub {
  constructor(opts) {
    this.opts = opts;
    const { Service } = require('./service');
    this.root = path.resolve(opts.root || process.cwd());
    this.svc = opts.service || new Service({ root: this.root, browser: opts.browser, transport: opts.transport, allowHosts: opts.allowHosts, allowPaths: opts.allowPaths, verbose: opts.verbose, adapter: opts.adapter });
    /* A token the caller chose is used as given, or refused: never swapped silently for a random one. */
    if (opts.token != null && !/^[\w-]{16,64}$/.test(String(opts.token))) throw new LEError('usage', '--token must be 16 to 64 letters, digits, "-" or "_" (it guards the API). Leave it out for a random one.');
    this.studio = studioOf(opts.studio != null ? opts.studio : process.env.LE_STUDIO_URL);
    /* The serve-wide token is for agents on this computer; it never goes into a hosted address. */
    if (this.studio.origin && opts.token != null) throw new LEError('usage', '--token cannot be used with --studio ' + this.studio.mode + ': hosted tabs get a short-lived token per link. Leave --token out.');
    this.token = opts.token ? String(opts.token) : staticServer.token(24);
    this.nonce = crypto.randomBytes(16).toString('hex');
    this.openNonces = new Map(); /* lo → { link, at }: "the command line opened this tab", answered once */
    this.streams = 0;
    this.lastActive = Date.now();
    this.links = new Map(); /* id → Link */
    this.byFile = new Map(); /* abs → Link */
    this.watchers = new Map();
    this.attaches = new Map(); /* request id → a tool waiting for a person's answer in an open tab */
    this.closed = false;
  }

  /* ---------- consent: driving a tab that is already open ----------
     A tab the command opened itself carries the token in its address (#lt=…): opening it is the person's own act.
     A tab that is already open on another design of this server is different: before it switches to a file a tool
     names, the person is asked in that tab (Allow once / Allow for this session / Refuse). The tool waits here.
     attach(file, { tool, timeout }) → Promise<{ ok, consent: 'once' | 'session' | 'linked', link, file, tab }>, or an
     LEError: consent-refused, consent-cancelled, consent-timeout, consent-tab-closed, consent-no-tab. Nothing is
     remembered on this side; "for this session" is kept by the tab, in memory, until it closes or reloads. */
  connected(cid) { for (const l of this.links.values()) if (l.clients.has(cid)) return l.clients.get(cid); return null; }
  attach(file, opts) {
    opts = opts || {};
    let rid = null;
    const p = (async () => {
      const abs = this.svc.sandbox.file(file, 'the design');
      const l = await this.link(abs);
      const info = { link: l.id, file: path.relative(this.root, abs), url: this.urlFor(l) };
      if (l.clients.size) return Object.assign({ ok: true, consent: 'linked', tabs: l.clients.size }, info);
      const targets = new Map();
      for (const o of this.links.values()) for (const [cid, send] of o.clients) if (!send.hosted || o.id === l.id) targets.set(cid, send); // hosted (link-token) tabs only ever answer for their own design
      if (!targets.size) throw new LEError('consent-no-tab', 'No open tab is connected to this server. Ask the person to open the address in "url".', { url: info.url });
      const seconds = Math.max(1, Math.min(600, Number(opts.timeout) || 120));
      rid = crypto.randomBytes(9).toString('base64url');
      const tool = String(opts.tool || '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 60) || 'A program on this computer';
      return new Promise((resolve, reject) => {
        const req = { rid, tool, folder: this.root, file: info.file, link: l.id, targets, refused: new Set() };
        req.done = (err, val) => {
          if (this.attaches.get(rid) !== req) return;
          clearTimeout(req.timer);
          this.attaches.delete(rid);
          for (const cid of targets.keys()) { const send = this.connected(cid); if (send) send('attach-done', { rid, reason: err ? err.code : 'allowed', by: val ? val.tab : null }); }
          if (err) reject(err); else resolve(Object.assign({ ok: true }, val, info));
        };
        req.timer = setTimeout(() => req.done(new LEError('consent-timeout', 'Nobody answered in the open tab within ' + seconds + ' s. The request was withdrawn; ask the person before trying again.')), seconds * 1000);
        this.attaches.set(rid, req);
        for (const send of targets.values()) send('attach', this.attachInfo(req, send));
      });
    })();
    p.withdraw = () => { const req = rid && this.attaches.get(rid); if (req) req.done(new LEError('consent-cancelled', 'The tool stopped waiting.')); };
    return p;
  }
  /* A hosted (other-origin) tab gets only the folder's base name; a local tab may show the full path. */
  attachInfo(req, send) { return { rid: req.rid, tool: req.tool, folder: send && send.hosted ? path.basename(req.folder) : req.folder, file: req.file, link: req.link }; }
  /* A tab's answer: { rid, answer: 'once' | 'session' | 'refuse' | 'cancel' }. */
  answer(cid, body, linkId, hosted) {
    const req = this.attaches.get(String((body && body.rid) || ''));
    if (!req || !req.targets.has(cid) || (hosted && req.link !== linkId)) throw new LEError('not-found', 'This request is no longer waiting for an answer.');
    const a = body.answer;
    if (a === 'once' || a === 'session') { req.done(null, { consent: a, tab: cid }); return { ok: true, link: req.link }; }
    if (a === 'cancel') { req.done(new LEError('consent-cancelled', 'The person cancelled the request in the tab.')); return { ok: true }; }
    if (a !== 'refuse') throw new LEError('invalid', 'answer is "once", "session", "refuse" or "cancel".');
    req.refused.add(cid);
    this.settle(req);
    return { ok: true };
  }
  /* Refused when every tab that was asked said no; "tab closed" when the tabs went away without an answer. */
  settle(req) {
    const open = [...req.targets.keys()].filter((cid) => !req.refused.has(cid));
    if (open.length) return;
    if (req.refused.size) req.done(new LEError('consent-refused', 'The person refused in the open tab. Do not ask again unless they ask you to.'));
    else req.done(new LEError('consent-tab-closed', 'The tab was closed before anyone answered.'));
  }
  tabOpened(cid, send, linkId) { for (const req of this.attaches.values()) if (!req.targets.has(cid) && (!send.hosted || req.link === linkId)) { req.targets.set(cid, send); send('attach', this.attachInfo(req, send)); } }
  /* A dropped connection may be a reconnect, so wait a moment before calling the tab closed. */
  tabClosed(cid) {
    if (!this.attaches.size) return;
    const t = setTimeout(() => {
      if (this.connected(cid)) return;
      for (const req of [...this.attaches.values()]) if (req.targets.delete(cid)) this.settle(req);
    }, 2500);
    t.unref();
  }
  /* state answers say what the person points at when the design is open in a linked tab. */
  withPointer(f, r) {
    try {
      const l = this.byFile.get(this.svc.sandbox.file(f, 'the design'));
      if (l) r.linked = { tabs: l.clients.size, selection: l.pointing().selection, page: l.pointing().page };
    } catch (e) { /* not linked */ }
    return r;
  }
  async start() {
    this.server = await staticServer.start({ root: staticServer.siteRoot(), prefix: '', swNoop: true, port: Number(this.opts.port) || 0,
      allowOrigin: this.studio.origin, health: () => ({ id: this.nonce, protocol: PROTOCOL }),
      handler: (req, res, url, chk) => this.route(req, res, url, chk) });
    this.origin = this.server.origin;
    this.api = this.origin + '/api/' + this.token;
    /* kind and file: `justedit stop <file>` stops the link for that file, not every server in its folder.
       nonce: what /health answers, so a client checks it before it sends the token. */
    if (this.opts.share !== false) {
      this.runtime = runtime.write({ api: this.api + '/', app: this.origin + '/', root: this.root, kind: this.opts.kind || 'serve', design: this.opts.file || undefined,
        nonce: this.nonce, studio: this.studio.mode, localUrl: this.origin + '/studio/',
        engine: { browser: this.opts.browser || null, transport: this.opts.transport || null, adapter: this.opts.adapter || null, allowHosts: this.opts.allowHosts || [], allowPaths: this.opts.allowPaths || [] } });
    }
    /* A background serve (started by MCP) ends itself when nobody has used it for idleExitMs. */
    const idle = Number(this.opts.idleExitMs) || 0;
    if (idle > 0) {
      this.idleTimer = setInterval(() => {
        if (this.closed || !this.idle(idle)) return;
        clearInterval(this.idleTimer);
        (this.onStop || (() => this.close()))();
      }, Math.max(250, Math.min(30000, Math.floor(idle / 4))));
      if (this.idleTimer.unref) this.idleTimer.unref();
    }
    return this;
  }
  touch() { this.lastActive = Date.now(); }
  idle(ms) {
    if (Date.now() - this.lastActive < ms || this.streams > 0 || this.attaches.size) return false;
    for (const l of this.links.values()) if (l.clients.size) return false;
    try { const e = this.svc.engine && this.svc.engine.stats && this.svc.engine.stats(); if (e && (e.busy > 0 || e.queue > 0 || e.renderQueue > 0)) return false; } catch (x) { /* no stats */ }
    return true;
  }
  async link(file) {
    const abs = this.svc.sandbox.file(file, 'the design');
    const had = this.byFile.get(abs);
    if (had && !had.expired()) return had;
    if (had) { had.close(); this.links.delete(had.id); this.byFile.delete(abs); }
    const l = new Link(this, abs);
    await l.start();
    this.links.set(l.id, l);
    this.byFile.set(abs, l);
    return l;
  }
  modelsHandler() {
    if (this._models === undefined) {
      const store = this.svc.models;
      this._models = store && typeof store.serveHandler === 'function' ? store.serveHandler('/models') : null;
    }
    return this._models;
  }
  /* Local: this server's own studio, with the serve token (as before). Hosted: the hosted studio, with the link's own
     token, this server's address and nonce, and a one-time "the command line opened it" nonce. */
  localUrlFor(l) { return this.origin + '/studio/?link=' + l.id + '#lt=' + this.token; }
  urlFor(l) {
    if (!this.studio.origin) return this.localUrlFor(l);
    const lo = staticServer.token(12);
    this.openNonces.set(lo, { link: l.id, at: Date.now() });
    while (this.openNonces.size > 256) this.openNonces.delete(this.openNonces.keys().next().value);
    return this.studio.base + '?link=' + l.id + '#lt=' + l.token + '&la=127.0.0.1:' + this.server.port + '&ln=' + this.nonce + '&lo=' + lo;
  }
  linkByToken(tok) { for (const l of this.links.values()) if (safeEqual(tok, l.token)) return l; return null; }

  route(req, res, url, chk) {
    const u = new URL(url, this.origin);
    if (!u.pathname.startsWith('/api/')) return false;
    this.touch();
    const rest = u.pathname.slice(5);
    const slash = rest.indexOf('/');
    const tok = slash < 0 ? rest : rest.slice(0, slash);
    const sub = slash < 0 ? '' : rest.slice(slash + 1);
    /* Tokenless nonce check for the hosted studio: the same body as /health, reachable only through the /api/ CORS
       path (so only the one allowed origin can read it). The client sends its token only after id matches. */
    if (tok === 'health' && !sub) {
      if (req.method !== 'GET') { json(res, 405, { ok: false, code: 'method' }); return true; }
      json(res, 200, { name: 'justedit', id: this.nonce, protocol: PROTOCOL });
      return true;
    }
    const deny = () => { json(res, 401, { ok: false, code: 'unauthorized', message: 'Missing or wrong API token.' }); return true; };
    let scope = null;
    if (safeEqual(tok, this.token)) scope = { full: true };
    else { const l = this.linkByToken(tok); if (l) scope = { link: l }; }
    if (!scope) return deny();
    /* The serve-wide token is for this computer's own pages and agents: never from another origin. */
    if (scope.full && chk && chk.cross) return deny();
    if (scope.link) {
      const l = scope.link;
      if (l.expired()) return deny();
      const ok = sub === 'hello' || sub === 'models' || sub.indexOf('models/') === 0 || sub.indexOf('link/' + l.id + '/') === 0;
      if (!ok) { json(res, 403, { ok: false, code: 'sandbox', message: 'A link token opens only its own design.' }); return true; }
      l.lastUsed = Date.now();
    }
    this.api_(req, res, sub, u, scope).catch((e) => fail(res, e));
    return true;
  }
  /* Paths in an answer: absolute ones inside the served folder become relative; others keep only their name. */
  relDeep(o) {
    const fix = (v) => {
      if (typeof v === 'string' && path.isAbsolute(v)) return runtime.inside(path.resolve(v), this.root) ? (path.relative(this.root, v) || '.').split(path.sep).join('/') : path.basename(v);
      if (Array.isArray(v)) return v.map(fix);
      if (v && typeof v === 'object') { const out = {}; for (const k of Object.keys(v)) out[k] = fix(v[k]); return out; }
      return v;
    };
    return fix(o);
  }
  sessions() {
    let servers = [];
    try {
      servers = runtime.list().filter((j) => j.root && (runtime.inside(path.resolve(j.root), this.root) || runtime.inside(this.root, path.resolve(j.root)))).map((j) => {
        let port = null; try { port = Number(new URL(j.api).port); } catch (e) { /* none */ }
        return { pid: j.pid, kind: j.kind || 'serve', port, root: j.root, design: j.design || undefined, studio: j.studio || 'local', started: j.started, self: j.pid === process.pid && j.nonce === this.nonce };
      });
    } catch (e) { /* no run folder */ }
    const st = this.svc.stats ? this.svc.stats() : {};
    return this.relDeep({ ok: true, protocol: PROTOCOL, pid: process.pid, port: this.server.port, studio: this.studio.mode, links: this.links.size, servers, sessions: st.sessions || [], engine: st.engine || null });
  }
  /* The design a request names: "file" (or "path", as the MCP tools call it), relative to the served folder. */
  file(u, body) {
    const f = (body && (body.file || body.path)) || u.searchParams.get('file') || u.searchParams.get('path');
    if (!f) throw new LEError('invalid', 'Name the design with "file" (you can also write "path"), relative to the served folder.');
    return f;
  }
  /* Paths in answers are relative to the served folder: no absolute local paths leave the server. */
  rel(r) {
    if (!r || typeof r !== 'object') return r;
    const fix = (p) => (typeof p === 'string' && path.isAbsolute(p) ? (path.relative(this.root, p) || '.').split(path.sep).join('/') : p);
    if (r.file) r.file = fix(r.file);
    if (r.a) r.a = fix(r.a);
    if (r.b) r.b = fix(r.b);
    if (r.brand && r.brand.source) r.brand.source = fix(r.brand.source);
    return r;
  }

  async api_(req, res, sub, u, scope) {
    scope = scope || { full: true };
    const m = req.method;
    const session = this.svc.touchSession ? this.svc.touchSession(req.headers['x-le-session']) : '';
    /* hello: the authenticated skew check (protocol, CLI version, features). lo: answered true once, for its link. */
    if (sub === 'hello' && m === 'GET') {
      const lo = u.searchParams.get('lo') || '';
      const rec = lo && this.openNonces.get(lo);
      let cliOpened = false;
      if (rec && (scope.full || rec.link === scope.link.id)) { this.openNonces.delete(lo); cliOpened = true; }
      let cli = null; try { cli = require('../package.json').version; } catch (e) { /* none */ }
      json(res, 200, { ok: true, name: 'justedit', protocol: PROTOCOL, cli, studio: this.studio.mode, features: ['link', 'models', 'sse', 'if-match', 'retry-after'], cliOpened, link: scope.link ? scope.link.id : undefined });
      return;
    }
    /* Models: GET/HEAD /api/<t>/models/<catalogue key>, verified files from the store only (exact key, never a
       download). Token-gated, so hosted pages never need CORS on static paths. */
    if (sub.indexOf('models/') === 0) {
      const h = this.modelsHandler();
      if (!h || !h(req, res, '/' + sub)) json(res, 404, { ok: false, code: 'model-missing', message: 'This model is not in the local store. Run: justedit models pull' });
      return;
    }
    if (sub === 'models' && m === 'GET') {
      const store = this.svc.models;
      json(res, 200, { ok: true, models: store && typeof store.list === 'function' ? store.list().map((r) => ({ id: r.id, key: r.key, bytes: r.bytes, sha256: r.sha256, licence: r.licence, present: r.present })) : [] });
      return;
    }
    /* Everything below needs the serve-wide token (a link token was already limited to its routes in route()). */
    if (!scope.full && sub.indexOf('link/') !== 0) { json(res, 403, { ok: false, code: 'sandbox', message: 'A link token opens only its own design.' }); return; }
    if (sub === 'stats' && m === 'GET') { json(res, 200, this.svc.stats ? this.svc.stats() : { ok: true }); return; }
    if (sub === 'sessions' && m === 'GET') { json(res, 200, this.sessions()); return; }
    if (sub === 'doctor' && m === 'GET') {
      const store = this.svc.models;
      let models = null, store_ = null;
      try { if (store) { store_ = store.security(); models = store.list(); } } catch (e) { store_ = { error: e.message }; }
      let warnings = [];
      try { warnings = runtime.warnings ? runtime.warnings() : []; } catch (e) { /* none */ }
      json(res, 200, this.relDeep({ ok: true, protocol: PROTOCOL, server: { pid: process.pid, port: this.server.port, studio: this.studio.mode, links: [...this.links.values()].map((l) => ({ id: l.id, file: path.relative(this.root, l.abs).split(path.sep).join('/'), tabs: l.clients.size, localUrl: redact(this.localUrlFor(l)) })) },
        sessions: this.sessions(), store: store_, models, runtime: warnings }));
      return;
    }
    const lm = /^link\/([\w-]{4,64})\/(doc|file|events|edit|note|status|consent)$/.exec(sub);
    if (lm) {
      const l = this.links.get(lm[1]);
      if (!l) { json(res, 404, { ok: false, code: 'not-found', message: 'This link is not active (the server may have restarted). Run justedit link again.' }); return; }
      const what = lm[2];
      if (what === 'doc' && m === 'GET') { json(res, 200, { ok: true, file: l.name, rev: l.rev, seq: l.seq, text: l.baseText, srcOf: l.srcOf, errors: l.errors }, l.rev ? { ETag: '"' + l.rev + '"' } : undefined); return; }
      if (what === 'file' && m === 'GET') { l.file(u.searchParams.get('path') || '', res, !!scope.link); return; }
      if (what === 'events' && m === 'GET') {
        if (l.clients.size >= SSE_PER_LINK) throw new LEError('busy', 'Too many tabs are following this design (' + SSE_PER_LINK + '). Close one and retry.', { retryAfter: 5 });
        const send = sse(res);
        send.res = res;
        send.hosted = !!scope.link;
        const cid = /^[\w-]{4,64}$/.test(u.searchParams.get('client') || '') ? u.searchParams.get('client') : crypto.randomBytes(6).toString('hex');
        l.clients.set(cid, send);
        send('hello', { rev: l.rev, file: l.name });
        l.writeStatus();
        this.tabOpened(cid, send, l.id);
        res.on('close', () => { if (l.clients.get(cid) === send) l.clients.delete(cid); if (l.pointer && l.pointer.client === cid) l.pointer = null; l.writeStatus(); this.tabClosed(cid); });
        return;
      }
      if (what === 'consent' && m === 'POST') { const b = await readBody(req); json(res, 200, this.answer(u.searchParams.get('client') || '', b, l.id, !!scope.link)); return; }
      if (what === 'edit' && m === 'POST') { const b = await readBody(req); json(res, 200, await l.edit(b, u.searchParams.get('client'), !!scope.link)); return; }
      if (what === 'note' && m === 'POST') { const b = await readBody(req); json(res, 200, await l.note(b)); return; }
      if (what === 'status' && m === 'POST') { const b = await readBody(req); json(res, 200, l.point(b, u.searchParams.get('client'))); return; }
      json(res, 405, { ok: false, code: 'invalid', message: 'Method not allowed.' });
      return;
    }
    if (sub === '' && m === 'GET') { json(res, 200, { ok: true, name: 'justedit', root: path.basename(this.root), endpoints: ['GET state?file=', 'POST apply {file, ops, dryRun, partial, ifRev}', 'GET check?file=&brand=', 'GET find?file=&q=', 'GET render?file=&page=&scale=&format=&json=1', 'GET changes?file=&since=<rev>', 'GET events?file=', 'GET catalog?kind=&q=', 'POST new {file, size|preset|from}', 'POST link {file}', 'GET links', 'POST stop'] }); return; }
    if (sub === 'state' && m === 'GET') { const f = this.file(u); const r = this.withPointer(f, this.rel(await this.svc.show(f, { full: u.searchParams.get('full') === '1' }))); json(res, 200, r, r && r.rev ? { ETag: '"' + r.rev + '"' } : undefined); return; }
    if (sub === 'check' && m === 'GET') { json(res, 200, this.rel(await this.svc.check(this.file(u), { brand: u.searchParams.get('brand') || undefined }))); return; }
    if (sub === 'find' && m === 'GET') { json(res, 200, this.rel(await this.svc.find(this.file(u), u.searchParams.get('q') || ''))); return; }
    if (sub === 'changes' && m === 'GET') { json(res, 200, this.rel(await this.svc.changes(this.file(u), u.searchParams.get('since') || ''))); return; }
    if (sub === 'catalog' && m === 'GET') {
      const kind = u.searchParams.get('kind') || '';
      const r = await this.svc.catalog(kind, u.searchParams.get('q') || '', { limit: Number(u.searchParams.get('limit')) || undefined, use: u.searchParams.get('use') || undefined });
      /* Photos: no absolute paths of the app's files leave the server; an agent writes "stock:<id>". */
      if (Array.isArray(r.items) && r.kind === 'photos') r.items.forEach((i) => { delete i.file; i.ref = 'stock:' + i.id; });
      json(res, 200, this.rel(r));
      return;
    }
    if (sub === 'render' && m === 'GET') {
      const fmt = (u.searchParams.get('format') || 'png').toLowerCase();
      const r = await this.svc.render(this.file(u), { page: u.searchParams.get('page') || undefined, scale: u.searchParams.get('scale') || 1, maxEdge: u.searchParams.get('maxEdge') || undefined, format: fmt,
        transparent: u.searchParams.get('transparent') === '1', quality: Number(u.searchParams.get('quality')) || undefined });
      /* json=1: every page (base64), for callers that write several files (the command line reusing this server). */
      if (u.searchParams.get('json') === '1') { json(res, 200, Object.assign({ ok: true }, r)); return; }
      const p = r.pages[0];
      const buf = Buffer.from(p.data, 'base64');
      res.writeHead(200, staticServer.securityHeaders({ 'Content-Type': p.mime, 'Content-Length': buf.length, 'X-Page': String(p.index), 'X-Width': String(p.width || ''), 'X-Height': String(p.height || '') }));
      res.end(buf);
      return;
    }
    if (sub === 'apply' && m === 'POST') {
      const b = await readBody(req);
      const f = this.file(u, b);
      const r = await this.svc.apply(f, b.ops, { dryRun: !!b.dryRun, partial: !!b.partial, ifRev: b.ifRev || ifMatch(req) || undefined, label: b.label || 'API', kind: b.kind === 'cli' || b.kind === 'mcp' ? b.kind : 'api', session });
      json(res, 200, this.rel(r), r && r.rev ? { ETag: '"' + r.rev + '"' } : undefined);
      return;
    }
    /* justedit stop: answer first, then stop (the server, its links and its browser). */
    if (sub === 'stop' && m === 'POST') { json(res, 200, { ok: true, stopping: true, pid: process.pid }); setTimeout(() => { (this.onStop || (() => this.close()))(); }, 50); return; }
    if (sub === 'new' && m === 'POST') { const b = await readBody(req); json(res, 200, this.rel(await this.svc.newDesign(this.file(u, b), { size: b.size, preset: b.preset, from: b.from, name: b.name, force: !!b.force, background: b.background }))); return; }
    if (sub === 'attach' && m === 'POST') {
      const b = await readBody(req);
      const p = this.attach(this.file(u, b), { tool: b.tool, timeout: b.timeout });
      res.on('close', () => { if (!res.writableEnded) p.withdraw(); });
      json(res, 200, await p);
      return;
    }
    if (sub === 'link' && m === 'POST') { const b = await readBody(req); const l = await this.link(this.file(u, b)); json(res, 200, { ok: true, id: l.id, url: this.urlFor(l), localUrl: this.localUrlFor(l), studio: this.studio.mode, file: l.name }); return; }
    if (sub === 'links' && m === 'GET') { json(res, 200, { ok: true, links: [...this.links.values()].map((l) => ({ id: l.id, file: path.relative(this.root, l.abs), rev: l.rev, tabs: l.clients.size })) }); return; }
    if (sub === 'events' && m === 'GET') {
      const abs = this.svc.sandbox.file(this.file(u), 'the design');
      if (this.streams >= SSE_EVENTS) throw new LEError('busy', 'Too many event streams are open on this server (' + SSE_EVENTS + '). Retry in 5 s.', { retryAfter: 5 });
      this.streams++;
      res.on('close', () => { this.streams--; });
      const send = sse(res);
      const w = new Watcher(abs, async (sig) => {
        if (sig === 'gone') { send('gone', { file: path.relative(this.root, abs) }); return; }
        try { const r = await this.svc.check(abs); send('change', { file: path.relative(this.root, abs), rev: r.rev, problems: r.problems }); } catch (e) { send('invalid', { file: path.relative(this.root, abs), errors: e.errors || [{ path: '', message: e.message }] }); }
      });
      send('hello', { file: path.relative(this.root, abs) });
      res.on('close', () => w.close());
      return;
    }
    json(res, 404, { ok: false, code: 'not-found', message: 'No such endpoint. GET /api/<token>/ lists them.' });
  }

  async close() {
    if (this.closed) return;
    this.closed = true;
    if (this.idleTimer) clearInterval(this.idleTimer);
    runtime.remove(this.runtime);
    for (const l of this.links.values()) l.close();
    await new Promise((r) => setTimeout(r, 150));
    if (this.server) await this.server.close();
    await this.svc.close();
  }
}

const openBrowser = require('./sysexe').openUrl;

async function serve(args, linkFile) {
  const root = path.resolve(args._[0] && !linkFile ? args._[0] : (linkFile ? path.dirname(path.resolve(linkFile)) : process.cwd()));
  const file = linkFile || args.open;
  const hub = new Hub({ root, port: args.port, token: args.token, browser: args.browser, transport: args.transport, allowHosts: args['allow-host'], allowPaths: args['allow-path'], verbose: !!args.verbose, previews: args['no-previews'] ? false : true, adapter: args.adapter || process.env.LE_CLI_ADAPTER, share: !args['no-share'],
    kind: linkFile ? 'link' : 'serve', file: file ? path.resolve(file) : null, studio: args.studio,
    idleExitMs: (Number(args['idle-exit']) || Number(process.env.LE_SERVE_IDLE_EXIT) || 0) * 1000 });
  await hub.start();
  /* --warm (opt-in): start the browser now, so the first request does not wait for it. No network is touched. */
  if (args.warm && hub.svc.engine && typeof hub.svc.engine.start === 'function') hub.svc.engine.start().catch((e) => process.stderr.write('serve: warm-up failed: ' + e.message + '\n'));
  let l = null;
  if (file) {
    try { l = await hub.link(path.resolve(file)); } catch (e) { await hub.close(); throw e; }
  }
  const info = { ready: true, url: l ? hub.urlFor(l) : hub.origin + '/studio/', localUrl: l ? hub.localUrlFor(l) : hub.origin + '/studio/', studio: hub.studio.mode, app: hub.origin + '/', api: hub.api + '/', token: hub.token, root, link: l ? { id: l.id, file: l.name, statusDir: F.statusDir(l.abs) } : null };
  /* The run record names the addresses without their #fragment: no token is written there (also with --json). */
  if (l && hub.runtime) runtime.update(hub.runtime, { url: redact(info.url), localUrl: redact(info.localUrl) });
  const opened = file && !args['no-open'] && !process.env.LE_NO_OPEN ? openBrowser(info.url) : false;
  if (args.json) process.stdout.write(JSON.stringify(info) + '\n');
  else {
    /* The token guards the API: it is not printed into a log by default. The address with it is in the run file (only
       this user can read it); --show-token prints it here. Without a run file (--no-share) the address is printed, as
       there is nowhere else to find it, unless the token was chosen with --token. */
    const show = !!args['show-token'] || (!hub.runtime && !args.token);
    const hidden = (u) => u.replace(hub.token, '…');
    process.stdout.write('JustEdit is running at ' + info.app + ' (only this computer can reach it)\n');
    process.stdout.write('API for agents: ' + (show ? info.api : hidden(info.api) + ' (the address with its token is in ' + hub.runtime + '; --show-token prints it)') + '\n');
    const oldNote = require('./home').oldNote(hub.runtime);
    if (oldNote) process.stdout.write(oldNote + '\n');
    if (l) process.stdout.write('Linked ' + F.plain(l.name) + (show ? '. Open: ' + info.url : opened ? '. Opened in your browser.' : '. To print the address to open, add --show-token.') + '\nFeedback for agents: ' + path.relative(process.cwd(), info.link.statusDir) + '/status.json and preview-<page>.png\n');
    if (hub.runtime) process.stdout.write('Commands run in this folder (justedit apply, check, render, show, find) now reuse this engine.\n');
    process.stdout.write('Stop with Ctrl+C, or from any terminal: justedit stop' + (hub.runtime ? (file ? ' ' + path.relative(process.cwd(), path.resolve(file)) : (args._[0] && !linkFile ? ' ' + args._[0] : '')) : ' --api ' + (show ? info.api : hidden(info.api))) + '\n');
  }
  let stopping = false;
  const stop = async () => {
    /* A second Ctrl+C, or a clean-up that hangs (a stuck browser), still ends the process. */
    if (stopping) { process.exit(130); return; }
    stopping = true;
    if (!args.json) process.stderr.write('Stopping…\n');
    const t = setTimeout(() => process.exit(0), 4000);
    await hub.close().catch(() => {});
    clearTimeout(t);
    process.exit(0);
  };
  hub.onStop = stop;
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  process.on('SIGHUP', stop);
  /* Windows: Ctrl+Break too. (Ctrl+C in a Windows console arrives as SIGINT; terminals that kill the process instead,
     or a shell that left it in the background, are what `justedit stop` is for.) */
  if (process.platform === 'win32') process.on('SIGBREAK', stop);
  process.on('unhandledRejection', (e) => process.stderr.write('serve: ' + (e && e.message || e) + '\n'));
  /* --exit-on-stdin-end: a parent stops the server by closing its stdin, which works the same on Windows, where a
     signal from another process ends it at once (no clean-up). */
  if (args['exit-on-stdin-end']) { process.stdin.on('end', stop); process.stdin.on('error', stop); process.stdin.resume(); }
  return null;
}
/* Asks a running `justedit serve` / `link` (its API base, with the token) to show a design in a tab that is already
   open, and waits for the person's answer there. → the server's answer, or an LEError with its code. */
async function attachVia(api, file, opts) {
  opts = opts || {};
  const m = /^(http:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):\d{1,5}\/api\/[\w-]{16,64})\/?$/.exec(String(api || '').trim());
  if (!m) throw new LEError('invalid', 'Give the API address that "justedit serve" printed: http://127.0.0.1:<port>/api/<token>/');
  let r;
  try {
    r = await fetch(m[1] + '/attach', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file: path.resolve(file), tool: opts.tool, timeout: opts.timeout }) });
  } catch (e) { throw new LEError('not-found', 'No JustEdit server answers at that address. Is "justedit serve" still running?'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new LEError(j.code || 'error', j.message || ('The server answered ' + r.status + '.'), { url: j.url });
  return j;
}
async function link(args) {
  const file = args._[0];
  if (!file) { const e = new Error('justedit link <file>'); e.code = 'usage'; throw e; }
  if (args.attach) {
    const r = await attachVia(args.attach, file, { tool: args.tool || 'JustEdit CLI', timeout: args.timeout });
    if (args.json) process.stdout.write(JSON.stringify(r, null, 2) + '\n');
    else process.stdout.write(r.consent === 'linked' ? F.plain(r.file) + ' is already open in a tab.\n' : 'Allowed (' + (r.consent === 'session' ? 'for this session' : 'once') + '): ' + F.plain(r.file) + ' is now open in the tab.\n');
    return 0;
  }
  return serve(args, file);
}

/* justedit stop [dir|file] [--all] [--api <address>]: stops running serve / link servers. Without arguments, the
   ones whose folder holds the current folder or lies inside it. → { ok, stopped: [{ pid, root, how }] } */
async function stopServers(args) {
  const out = [];
  let targets;
  if (args.api) {
    const a = String(args.api).trim();
    if (!runtime.API_RE.test(a)) throw new LEError('usage', 'Give the API address that "justedit serve" printed: http://127.0.0.1:<port>/api/<token>/');
    targets = [{ api: a.replace(/\/?$/, '/'), root: null, pid: null }];
  } else {
    const where = path.resolve(F.normPath(args._[0] || '.'));
    let here = where, isFile = false;
    try { if (fs.statSync(where).isFile()) { here = path.dirname(where); isFile = true; } } catch (e) { isFile = /\.json$/i.test(where) || require('./kinds').isKind(where, 'pack'); if (isFile) here = path.dirname(where); }
    const all = runtime.list();
    if (args.all) targets = all;
    else if (isFile) {
      /* A file: the link (or serve --open) for that very file; else the one serve whose folder holds it, the nearest. */
      const same = (a, b) => process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
      targets = all.filter((j) => j.design && same(path.resolve(j.design), where));
      if (!targets.length) {
        const holders = all.filter((j) => (j.kind || 'serve') === 'serve' && runtime.inside(here, path.resolve(j.root)));
        const deepest = holders.reduce((m, j) => Math.max(m, path.resolve(j.root).length), -1);
        targets = holders.filter((j) => path.resolve(j.root).length === deepest).slice(0, 1);
      }
      /* Servers started before files were recorded: a link has its file's folder as root. */
      if (!targets.length) targets = all.filter((j) => !j.kind && same(path.resolve(j.root), here)).slice(0, 1);
    } else targets = all.filter((j) => runtime.inside(here, path.resolve(j.root)) || runtime.inside(path.resolve(j.root), here));
  }
  for (const t of targets) {
    let how = 'stopped';
    try {
      const r = await runtime.httpJson(new URL(t.api + 'stop'), 'POST', {});
      const j = r.json || {};
      if (!j.ok) throw new Error('refused');
      if (!t.pid) t.pid = j.pid;
    } catch (e) { how = 'no answer'; }
    /* Wait for it to go; a server that does not answer, or does not stop, is ended. */
    const until = Date.now() + 6000;
    while (t.pid && runtime.alive(t.pid) && Date.now() < until) await new Promise((r) => setTimeout(r, 150));
    if (t.pid && runtime.alive(t.pid)) { try { process.kill(t.pid); how = 'ended'; } catch (e) { how = 'could not stop'; } }
    else if (t.pid) how = how === 'no answer' ? 'stopped' : how;
    if (t.file) runtime.remove(t.file);
    out.push({ pid: t.pid, root: t.root, design: t.design, kind: t.kind, app: t.api.replace(/api\/.*$/, ''), how });
  }
  return { ok: out.every((x) => x.how === 'stopped' || x.how === 'ended'), stopped: out };
}

module.exports = { serve, link, attachVia, stopServers, Hub, Link, Watcher, studioOf, redact, PROTOCOL, HOSTED_ORIGIN, SSE_PER_LINK, LINK_IDLE_MS };

'use strict';
/* The on-demand asset store: the heavy app files the npm package leaves out (stock photos, the font library, big icon
   and illustration data, 3D, collages, the template gallery), kept in ~/.justedit/assets (or LE_ASSETS_DIR).

   Root of trust: assets/data/asset-store.json in the packaged site (path → sha256, bytes), written at pack time by
   scripts/prepack.js. It is the model store (lib/models.js) with a different catalogue and one source, so it has the
   same protections: content-addressed files (sha256/<hex>), sha256 checked on download and on serve, lstat / realpath /
   fd checks, a size cap (LE_ASSETS_MAX, 2 GB), one download per file across processes (lock) and inside one (Map),
   resume with Range + If-Range, https only, exact host (agents.justedit.io), no redirect off it, no cookies,
   no referrer.

   Order for a missing heavy file: the site folder itself (a git checkout has everything) → a checkout copy
   (LE_CHECKOUT, or the repository around tools/le-cli) after a sha256 check → the store → a download, unless offline
   (--offline / LE_OFFLINE=1), which answers 'asset-missing' naming `justedit assets pull <path>`. */
const fs = require('fs');
const path = require('path');
const M = require('./models');

const MANIFEST = 'assets/data/asset-store.json';
const ORIGIN = 'https://agents.justedit.io/';
/* What the package leaves out and fetches on demand. Paths are site-relative, forward slashes. */
const HEAVY = [
  /^assets\/photos\//, /^assets\/fonts\/(library|originals|cjk)\//,
  /^assets\/data\/(emoji|phosphor|lucide|fonts-cjk)\.json$/,
  /^assets\/data\/(withicons|illustrations|3d|collages|templates)\//
];
/* The library fonts the studio and engine load for a first render (UI, default text, template defaults): shipped in
   the package so an offline first render draws the right faces. */
const KEEP_FONTS = /^assets\/fonts\/library\/(plus-jakarta-sans|fraunces|inter|instrument-serif)\//;
const isHeavy = (rel) => !KEEP_FONTS.test(String(rel)) && HEAVY.some((re) => re.test(String(rel)));
/* Heavy files a server could not supply (process-wide), so a render can warn instead of silently using a fallback. */
const missed = [];
function noteMissed(key, code) { missed.push({ key, code: code || 'asset-missing' }); if (missed.length > 500) missed.splice(0, missed.length - 500); }
function missedSince(n) { return missed.slice(Math.min(n, missed.length)); }

function err(code, message, extra) { const e = new Error(message); e.code = code; if (extra) Object.assign(e, extra); return e; }
const offlineEnv = () => /^(1|true|yes)$/i.test(String(process.env.LE_OFFLINE || ''));
const encodeKey = (k) => k.split('/').map(encodeURIComponent).join('/');

/* A checkout that holds the full assets: LE_CHECKOUT, else the repository two levels above the package. */
function findCheckout(siteRoot) {
  const pkg = path.resolve(__dirname, '..');
  const c = [process.env.LE_CHECKOUT && path.resolve(process.env.LE_CHECKOUT), path.resolve(pkg, '..', '..')].filter(Boolean);
  for (const d of c) {
    if (siteRoot && path.resolve(d) === path.resolve(siteRoot)) continue;
    if (fs.existsSync(path.join(d, 'studio', 'index.html')) && fs.existsSync(path.join(d, 'assets', 'photos'))) return d;
  }
  return null;
}
function readManifest(siteRoot) {
  if (!siteRoot) return null;
  try { return JSON.parse(fs.readFileSync(path.join(siteRoot, MANIFEST), 'utf8')); } catch (e) { return null; }
}

/* createAssetStore({ siteRoot, manifest, root, checkout, origin, offline, allowHttp, hosts, statfs, log, lockWaitMs }) */
function createAssetStore(opts) {
  opts = opts || {};
  const siteRoot = opts.siteRoot || null;
  const man = opts.manifest || readManifest(siteRoot) || { files: {} };
  let origin = opts.origin || ORIGIN;
  /* Tests only: a loopback http origin (LE_ASSETS_ORIGIN=http://127.0.0.1:<port>/). Anything else is ignored. */
  let allowHttp = !!opts.allowHttp, hosts = opts.hosts;
  const envO = process.env.LE_ASSETS_ORIGIN;
  if (!opts.origin && envO) {
    try { const u = new URL(envO); if (u.protocol === 'http:' && u.hostname === '127.0.0.1' && !u.username && !u.password) { origin = u.origin + '/'; allowHttp = true; } } catch (e) { /* ignored */ }
  }
  if (!hosts) hosts = { site: [new URL(origin).hostname] };
  const catalogue = Object.keys(man.files || {}).filter(isHeavy).map((key) => ({ id: key, key, sha256: man.files[key].sha256, bytes: man.files[key].bytes }));
  const checkout = opts.checkout === undefined ? findCheckout(siteRoot) : opts.checkout;
  const store = M.createStore({
    root: opts.root, envRoot: 'LE_ASSETS_DIR', envMax: 'LE_ASSETS_MAX', defaultDir: 'assets', siteRoot: checkout, catalogue,
    guardRoots: [siteRoot, checkout].filter(Boolean),
    hosts, allowHttp, statfs: opts.statfs, log: opts.log, lockWaitMs: opts.lockWaitMs,
    sourcesOf: (e) => [{ host: 'site', url: origin + encodeKey(e.key) }]
  });
  const keys = new Set(store.catalogue.map((e) => e.key));
  const offline = () => (opts.offline != null ? !!opts.offline : offlineEnv());
  const hint = (rel) => 'justedit assets pull ' + rel;
  const offHint = (rel) => offline() ? 'run without --offline / LE_OFFLINE=1 (or on a computer with network): justedit assets pull ' + rel : hint(rel);

  /* ensure(keys, { offline }) → results. Copies from a checkout or downloads what the store lacks. */
  async function ensure(list, o) {
    o = o || {};
    const off = o.offline != null ? o.offline : offline();
    const want = list.filter((k) => keys.has(k));
    const unknown = list.filter((k) => !keys.has(k));
    const res = await Promise.all(want.map((k) => store.pull([k], Object.assign({ yes: o.yes }, off ? { sources: [] } : {}))
      .then((r) => Object.assign({ ok: true, key: k }, r[0]))
      .catch((x) => ({ ok: false, key: k, code: off && x.code === 'download-failed' ? 'asset-missing' : x.code, bytes: x.bytes,
        message: off && x.code === 'download-failed' ? k + ' is not in the asset store and the network is off (--offline / LE_OFFLINE). To fetch it, ' + offHint(k) : x.message }))));
    return res.concat(unknown.map((k) => ({ ok: false, key: k, code: 'not-found', message: k + ' is not in the asset list (' + MANIFEST + ').' })));
  }
  /* The verified store file for a key (opens and checks it), or null. */
  function storePath(key) {
    if (!keys.has(key)) return null;
    const e = store.entry(key);
    const h = store._openVerified(e);
    if (!h) return null;
    fs.closeSync(h.fd);
    return path.join(store.dir, e.sha256);
  }
  /* Copies the verified store file for a key to dest from the open, checked fd (never reopened by path). → true/false. */
  function copyTo(key, dest) {
    if (!keys.has(key)) return false;
    const h = store._openVerified(store.entry(key));
    if (!h) return false;
    const tmp = dest + '.' + process.pid + '.' + Date.now() + '.part';
    let out = null;
    try {
      out = fs.openSync(tmp, 'wx', 0o644);
      const buf = Buffer.allocUnsafe(1 << 20);
      let pos = 0;
      while (pos < h.size) {
        const n = fs.readSync(h.fd, buf, 0, Math.min(buf.length, h.size - pos), pos);
        if (n <= 0) break;
        fs.writeSync(out, buf, 0, n);
        pos += n;
      }
      fs.closeSync(out); out = null;
      if (pos !== h.size) { fs.unlinkSync(tmp); return false; }
      fs.renameSync(tmp, dest);
      return true;
    } catch (x) {
      if (out != null) try { fs.closeSync(out); } catch (y) { /* closed */ }
      try { fs.unlinkSync(tmp); } catch (y) { /* gone */ }
      throw x;
    } finally { fs.closeSync(h.fd); }
  }
  /* May a request start a download? Browsers mark cross-site requests (Sec-Fetch-Site); hostOk already refuses those,
     and for older browsers without fetch metadata a Referer from another origin is refused too. Clients that send
     neither (the CLI's own browser on the page origin, curl, agents) may fetch. */
  function mayFetch(req) {
    const h = (req && req.headers) || {};
    const site = h['sec-fetch-site'];
    if (site) return site === 'same-origin' || site === 'none';
    const ref = h.referer;
    if (!ref) return true;
    try { return new URL(ref).host === String(h.host || '').toLowerCase(); } catch (e) { return false; }
  }
  /* For static-server: serves a missing heavy file. → true when handled (always for a known key). */
  function serve(rel, req, res, headers, type) {
    if (!keys.has(rel)) return false;
    const e = store.entry(rel);
    const send = () => {
      let h = null;
      try { h = store._openVerified(e); } catch (x) { h = null; }
      if (!h) return false;
      res.writeHead(200, headers({ 'Content-Type': type, 'Content-Length': h.size }));
      if (req.method === 'HEAD') { fs.closeSync(h.fd); res.end(); return true; }
      const rs = fs.createReadStream(null, { fd: h.fd, start: 0, end: h.size - 1, autoClose: true });
      rs.on('error', () => res.destroy());
      res.on('close', () => rs.destroy());
      rs.pipe(res);
      return true;
    };
    if (send()) return true;
    const answer = (r) => {
      if (res.headersSent) return;
      const code = r.code || 'asset-missing';
      noteMissed(rel, code);
      const busy = code === 'locked' || code === 'timeout' || code === 'busy';
      const status = code === 'asset-missing' ? 404 : busy ? 503 : 502;
      const body = JSON.stringify({ error: code, path: rel, bytes: e.bytes, message: r.message || ('Could not get ' + rel + '.'), fix: hint(rel), retry: busy || status === 502 });
      res.writeHead(status, headers(Object.assign({ 'Content-Type': 'application/json' }, busy ? { 'Retry-After': '2' } : {})));
      res.end(body);
    };
    const off = !mayFetch(req);
    ensure([rel], off ? { offline: true } : {}).then(([r]) => {
      if (r.ok && send()) return;
      answer(off && !r.ok ? { code: 'asset-missing', message: rel + ' is not in the asset store, and a request from another site cannot start a download. Fetch it with: ' + hint(rel) } : r);
    }, (x) => answer({ code: (x && x.code) || 'download-failed', message: x && x.message }));
    return true;
  }
  function list(o) {
    return store.list(o).map((r) => ({ path: r.key, bytes: r.bytes, sha256: r.sha256, present: r.present, verified: r.verified, lastUsed: r.lastUsed }));
  }
  /* Selector → keys: --all, --photos, --fonts, a path or folder prefix, or a stock photo id. */
  function select(sel) {
    const all = store.catalogue.map((e) => e.key);
    const out = new Set();
    const add = (f) => all.filter(f).forEach((k) => out.add(k));
    if (sel.all) add(() => true);
    if (sel.photos) add((k) => k.startsWith('assets/photos/'));
    if (sel.fonts) add((k) => k.startsWith('assets/fonts/'));
    const missing = [];
    for (const raw of sel.items || []) {
      const p = String(raw).replace(/\\/g, '/').replace(/^\/+/, '');
      const n = out.size;
      if (keys.has(p)) { out.add(p); continue; }
      add((k) => k.startsWith(p.replace(/\/?$/, '/')));
      if (out.size === n) {
        try { const hit = require('./photos').byRef(/^stock:/.test(p) ? p : 'stock:' + p); if (hit && keys.has(hit.file)) out.add(hit.file); } catch (x) { /* no photos */ }
      }
      if (out.size === n) missing.push(raw);
    }
    return { keys: Array.from(out), missing };
  }
  function bytesOf(list) { return list.reduce((t, k) => t + (store.entry(k).bytes || 0), 0); }
  return { root: store.root, store, keys, origin, checkout, isKnown: (k) => keys.has(k), ensure, storePath, copyTo, serve, mayFetch, list, select, bytesOf,
    prune: (o) => store.prune(o), security: () => store.security(), offline, hint };
}

let shared = null;
/* One store per process (all engines and servers share its in-process download map). */
function get(siteRoot) {
  if (!shared || shared._site !== siteRoot) { shared = createAssetStore({ siteRoot }); shared._site = siteRoot; }
  return shared;
}
function reset() { shared = null; }

module.exports = { createAssetStore, get, reset, isHeavy, HEAVY, KEEP_FONTS, missedSince, missedCount: () => missed.length, MANIFEST, ORIGIN, findCheckout };

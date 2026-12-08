'use strict';
/* The Node model store: ~/.justedit/models (or LE_MODELS_DIR), content-addressed by sha256.

   Trust rule: the pinned catalogue (assets/data/models.json, built by scripts/build.js) is the root of trust.
   The store's contents, the upstream hosts and the network are not trusted. So:
   - files live only at <root>/sha256/<hex>; the root carries a .justedit-store marker (S8; the older .localeditor-store still counts);
   - a download goes to <hex>.part (wx, 0600), is capped at entry.bytes (S2), sha256-checked, then renamed (S5);
   - only exact catalogue URLs are fetched; every redirect hop is https and on the source's host allowlist (S12);
   - a cross-process <hex>.lock {pid, at, nonce} and an in-process Map give one download per file (S10);
   - serving maps an exact catalogue key to its sha256, refuses links, streams from the fd it checked and
     re-hashes on first serve per (size, mtimeMs, ino) (S1, S3, S4, S13). A GET never downloads.
   - POSIX: the store must be ours and not group/world writable, else it is fixed (chmod 0700) or ignored (S6).
   Nothing here touches the network unless pull() is called. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const http = require('http');
const https = require('https');

const MARKER = '.justedit-store', OLD_MARKER = '.localeditor-store';
const NAME_RE = /^[0-9a-f]{64}(\.part|\.lock|\.etag)?$/;
const HEX_RE = /^[0-9a-f]{64}$/;
const GB = 1024 * 1024 * 1024;
const DEFAULT_MAX = 2 * GB;
const STALE_MS = 30 * 60 * 1000;
const MAX_HOPS = 5;
const UA = 'justedit-cli';
const BACKUP_ORIGIN = 'https://agents.justedit.io/';
const POSIX = process.platform !== 'win32';

/* Per-source redirect allowlist: exact host, or "*.suffix" for any subdomain, or a RegExp. */
const HOSTS = {
  huggingface: ['huggingface.co', '*.huggingface.co', 'hf.co', '*.hf.co', /^cdn-lfs[\w.-]*\.huggingface\.co$/],
  github: ['github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com', 'raw.githubusercontent.com'],
  site: ['agents.justedit.io', 'justedit.io']
};

function err(code, message, extra) { const e = new Error(message); e.code = code; if (extra) Object.assign(e, extra); return e; }
function inside(child, parent) {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}
function alive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}
function lstatOrNull(p) { try { return fs.lstatSync(p, { bigint: true }); } catch (e) { return null; } }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function hostAllowed(host, list) {
  host = String(host || '').toLowerCase();
  return (list || []).some((rule) => {
    if (rule instanceof RegExp) return rule.test(host);
    if (rule.startsWith('*.')) return host.endsWith(rule.slice(1)) && host.length > rule.length - 1;
    return host === rule;
  });
}
/* → null when the hop is fine, else the reason. allowHttp exists only for the local test fixture. */
function checkHop(url, list, opts) {
  let u;
  try { u = new URL(url); } catch (e) { return 'bad-url'; }
  if (u.username || u.password) return 'credentials-in-url';
  if (u.protocol !== 'https:' && !(opts && opts.allowHttp && u.protocol === 'http:')) return 'not-https';
  if (!hostAllowed(u.hostname, list)) return 'host-not-allowed';
  return null;
}

/* Default catalogue: the built models.json in the site root (repo checkout or packaged site/). */
function defaultSiteRoot() {
  const pkg = path.resolve(__dirname, '..');
  const c = [process.env.LE_SITE_ROOT && path.resolve(process.env.LE_SITE_ROOT), path.join(pkg, 'site'), path.resolve(pkg, '..', '..')].filter(Boolean);
  for (const d of c) if (fs.existsSync(path.join(d, 'assets', 'data', 'models.json'))) return d;
  return null;
}
function loadCatalogue(siteRoot) {
  if (!siteRoot) return [];
  try { return JSON.parse(fs.readFileSync(path.join(siteRoot, 'assets', 'data', 'models.json'), 'utf8')).models || []; } catch (e) { return []; }
}
function validEntry(e) {
  return e && HEX_RE.test(e.sha256) && Number.isInteger(e.bytes) && e.bytes > 0 && typeof e.key === 'string' &&
    !/(^|\/)\.\.(\/|$)|^\/|\\|[:?#\0]/.test(e.key) && !/\.(m?js|wasm)$/i.test(e.key);
}
/* Network sources, in order: Hugging Face, GitHub, then the agents.justedit.io backup copy
   (https://agents.justedit.io/models/<sha256>/<file>, docs/DEPLOY.md 4h), then the justedit.io path of the key. */
function sourcesOf(e) {
  const out = [];
  const src = Array.isArray(e.sources) ? e.sources : [];
  for (const host of ['huggingface', 'github']) for (const s of src) if (s && s.host === host && /^https:\/\//.test(s.url)) out.push({ host, url: s.url });
  const file = path.posix.basename(e.key);
  const backup = 'models/' + e.sha256 + '/' + file;
  out.push({ host: 'site', url: BACKUP_ORIGIN + backup });
  out.push({ host: 'site', url: 'https://justedit.io/' + e.key });
  const seen = new Set();
  return out.filter((s) => !seen.has(s.url) && seen.add(s.url));
}

function hashFd(fd, size) {
  const h = crypto.createHash('sha256');
  const buf = Buffer.allocUnsafe(1 << 20);
  let pos = 0;
  while (pos < size) {
    const n = fs.readSync(fd, buf, 0, Math.min(buf.length, size - pos), pos);
    if (!n) break;
    h.update(buf.subarray(0, n));
    pos += n;
  }
  return pos === size ? h.digest('hex') : null;
}
function hashFile(file) {
  const fd = fs.openSync(file, 'r');
  try { return hashFd(fd, fs.fstatSync(fd).size); } finally { fs.closeSync(fd); }
}
/* Streams a file through SHA-256 without blocking the event loop. → hex or null. */
function hashFileAsync(file) {
  return new Promise((resolve) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(file).on('error', () => resolve(null)).on('data', (b) => h.update(b)).on('end', () => resolve(h.digest('hex')));
  });
}
async function renameRetry(from, to) {
  for (let i = 0; ; i++) {
    try { fs.renameSync(from, to); return; } catch (e) {
      if (i >= 20 || !/^(EPERM|EBUSY|EACCES)$/.test(e.code)) throw e;
      await sleep(50 + i * 50);
    }
  }
}

/* createStore({ root, siteRoot, catalogue, hosts, max, statfs, request, allowHttp, lockWaitMs, staleMs, icacls, log }) */
function createStore(opts) {
  opts = opts || {};
  const envRoot = process.env[opts.envRoot || 'LE_MODELS_DIR'];
  const custom = !!(opts.root || envRoot);
  const root = opts.root || envRoot || path.join(require('./home').home(), opts.defaultDir || 'models');
  const siteRoot = opts.siteRoot === undefined ? defaultSiteRoot() : opts.siteRoot;
  const catalogue = (opts.catalogue || loadCatalogue(siteRoot)).filter(validEntry);
  const byKey = new Map(), byId = new Map(), bySha = new Map();
  for (const e of catalogue) { byKey.set(e.key, e); byId.set(e.id, e); bySha.set(e.sha256, e); }
  const hosts = Object.assign({}, HOSTS, opts.hosts || {});
  const max = opts.max != null ? opts.max : (Number(process.env[opts.envMax || 'LE_MODELS_MAX']) > 0 ? Number(process.env[opts.envMax || 'LE_MODELS_MAX']) : (opts.defaultMax || DEFAULT_MAX));
  const staleMs = opts.staleMs || STALE_MS;
  const log = opts.log || (() => {});
  const dir = path.join(root, 'sha256');
  const pending = new Map();
  const memo = new Map(); // hex → 'size:mtimeMs:ino' that hashed fine
  let state = null;

  /* Checks the store (and, when create, makes it). → { trusted, problems, warnings, ... }. Never throws. */
  function check(create) {
    const s = { root, dir, custom, trusted: false, marker: false, insideHome: inside(path.resolve(root), os.homedir()), problems: [], warnings: [], fixed: [] };
    if (!path.isAbsolute(root)) { s.problems.push('LE_MODELS_DIR must be an absolute path.'); return s; }
    if ([siteRoot].concat(opts.guardRoots || []).filter(Boolean).some((g) => inside(root, g) || inside(g, root))) { s.problems.push('The model store must not be inside (or contain) the site folder.'); return s; }
    if (!s.insideHome) s.warnings.push('The model store is outside your home folder: ' + root);
    if (POSIX) {
      const parent = lstatOrNull(path.dirname(root));
      if (parent && (Number(parent.mode) & 0o002) && !(Number(parent.mode) & 0o1000)) { s.problems.push('The model store\'s parent folder is world-writable without the sticky bit.'); return s; }
    }
    let st = lstatOrNull(root);
    if (!st) {
      if (!create) { s.missing = true; s.trusted = true; return s; }
      try { fs.mkdirSync(root, { recursive: true, mode: 0o700 }); } catch (e) { s.problems.push('Could not create the model store: ' + e.code); return s; }
      st = lstatOrNull(root);
      try { fs.writeFileSync(path.join(root, MARKER), 'JustEdit model store. Files in sha256/ are named by their SHA-256.\n', { flag: 'wx', mode: 0o600 }); } catch (e) { if (e.code !== 'EEXIST') { s.problems.push('Could not write the store marker: ' + e.code); return s; } }
    }
    if (!st || st.isSymbolicLink() || !st.isDirectory()) { s.problems.push('The model store is not a plain folder (a link or a file).'); return s; }
    if (![MARKER, OLD_MARKER].some((m) => { const mk = lstatOrNull(path.join(root, m)); return mk && mk.isFile(); })) {
      let names = [];
      try { names = fs.readdirSync(root); } catch (e) { /* unreadable */ }
      if (names.length) { s.problems.push('The folder ' + root + ' has other files and no ' + MARKER + ' marker, so it is not used as a model store.'); return s; }
      if (!create) { s.trusted = true; s.missing = true; return s; }
      try { fs.writeFileSync(path.join(root, MARKER), 'JustEdit model store.\n', { flag: 'wx', mode: 0o600 }); } catch (e) { s.problems.push('Could not write the store marker: ' + e.code); return s; }
    }
    s.marker = true;
    for (const d of [root, dir]) {
      let ds = lstatOrNull(d);
      if (!ds && d === dir) {
        if (!create) { s.trusted = true; s.empty = true; break; }
        try { fs.mkdirSync(dir, { mode: 0o700 }); } catch (e) { if (e.code !== 'EEXIST') { s.problems.push('Could not create ' + dir + ': ' + e.code); return s; } }
        ds = lstatOrNull(d);
      }
      if (!ds || ds.isSymbolicLink() || !ds.isDirectory()) { s.problems.push(d + ' is not a plain folder (a link or a file).'); return s; }
      if (POSIX) {
        if (process.getuid && Number(ds.uid) !== process.getuid()) { s.problems.push(d + ' is owned by another user.'); return s; }
        const mode = Number(ds.mode) & 0o777;
        if (d === root) { s.owner = Number(ds.uid); s.mode = '0' + mode.toString(8); }
        if (mode & 0o022) {
          try { fs.chmodSync(d, 0o700); s.fixed.push('chmod 0700 ' + d); if (d === root) s.mode = '0700'; } catch (e) { s.problems.push(d + ' is group or world writable and could not be fixed.'); return s; }
        }
      }
    }
    if (!POSIX && custom) s.warnings.push('Custom model store on Windows: check that only you can write to ' + root + ' (models pull restricts it with icacls).');
    s.trusted = true;
    return s;
  }
  function ready(create) {
    if (!state || !state.trusted || (create && (state.missing || state.empty))) state = check(create);
    return state;
  }
  function restrictWindows() {
    if (POSIX || !custom || state.icacls) return;
    state.icacls = true;
    const run = opts.icacls || ((d) => require('child_process').execFileSync(require('./sysexe').systemExe('icacls'), [d, '/inheritance:r', '/grant:r', (process.env.USERNAME || os.userInfo().username) + ':(OI)(CI)F'], { stdio: 'ignore', windowsHide: true }));
    try { run(root); } catch (e) { state.warnings.push('Could not restrict ' + root + ' with icacls.'); }
  }

  const fileOf = (hex) => path.join(dir, hex);
  function present(e) {
    const st = lstatOrNull(fileOf(e.sha256));
    return !!(st && st.isFile() && !st.isSymbolicLink() && Number(st.size) === e.bytes);
  }
  function storeSize() {
    let n = 0;
    try { for (const f of fs.readdirSync(dir)) if (NAME_RE.test(f)) { const st = lstatOrNull(path.join(dir, f)); if (st && st.isFile()) n += Number(st.size); } } catch (e) { /* empty */ }
    return n;
  }
  function resolve(idOrKey) {
    const e = byId.get(idOrKey) || byKey.get(idOrKey) || bySha.get(idOrKey);
    if (!e) throw err('unknown-model', 'No model named ' + JSON.stringify(String(idOrKey).slice(0, 80)) + ' in the catalogue.');
    return e;
  }

  /* ---------- lock ---------- */
  function readLock(p) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; } }
  function lockStale(hex, info, lockPath) {
    if (!info) { const st = lockPath && lstatOrNull(lockPath); return !st || Date.now() - Number(st.mtimeMs) > 10000; } // being written, or junk
    if (!alive(info.pid)) return true;
    const part = lstatOrNull(fileOf(hex) + '.part');
    const last = part ? Number(part.mtimeMs) : Date.parse(info.at) || 0;
    return Date.now() - last > staleMs;
  }
  async function lock(hex, waitMs) {
    const p = fileOf(hex) + '.lock';
    const nonce = crypto.randomBytes(12).toString('hex');
    const until = Date.now() + waitMs;
    for (;;) {
      try {
        const fd = fs.openSync(p, 'wx', 0o600);
        fs.writeSync(fd, JSON.stringify({ pid: process.pid, at: new Date().toISOString(), nonce }));
        fs.closeSync(fd);
        return { release: () => { const cur = readLock(p); if (cur && cur.nonce === nonce) { try { fs.unlinkSync(p); } catch (e) { /* gone */ } } } };
      } catch (e) {
        if (e.code !== 'EEXIST') throw e;
      }
      const st = lstatOrNull(p);
      if (st && !st.isFile()) throw err('locked', 'The lock for ' + hex + ' is not a plain file.');
      const info = readLock(p);
      if (lockStale(hex, info, p)) {
        const again = readLock(p);
        if ((again && info && again.nonce === info.nonce) || (!again && !info)) { try { fs.unlinkSync(p); log('took over a stale lock for ' + hex); } catch (e) { /* raced */ } }
        continue;
      }
      if (present(bySha.get(hex) || { sha256: hex, bytes: -1 })) return null;
      if (Date.now() >= until) throw err('locked', 'Another process (pid ' + (info && info.pid) + ') is downloading this model.', { pid: info && info.pid });
      await sleep(200);
    }
  }

  /* ---------- network ---------- */
  function request(url, headers) {
    if (opts.request) return opts.request(url, headers);
    return new Promise((res, rej) => {
      const mod = url.startsWith('https:') ? https : http;
      const req = mod.get(url, { headers, agent: false, timeout: 60000 }, res);
      req.on('timeout', () => req.destroy(err('timeout', 'The download stalled.')));
      req.on('error', rej);
    });
  }
  async function open(src, headers) {
    let url = src.url;
    for (let hop = 0; ; hop++) {
      const why = checkHop(url, hosts[src.host], opts);
      if (why) throw err('redirect-refused', 'Refused ' + why + ' for ' + new URL(url).host);
      const res = await request(url, headers);
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        if (hop >= MAX_HOPS) throw err('redirect-refused', 'Too many redirects.');
        url = new URL(res.headers.location, url).href;
        continue;
      }
      return res;
    }
  }
  /* One attempt from one source. → true when the verified file is in place. */
  async function fetchOnce(e, src, fresh) {
    const final = fileOf(e.sha256), part = final + '.part', etagFile = final + '.etag';
    let offset = 0, etag = null;
    const pst = lstatOrNull(part);
    if (pst) {
      const bad = pst.isSymbolicLink() || !pst.isFile() || (POSIX && process.getuid && Number(pst.uid) !== process.getuid());
      if (bad || fresh || Number(pst.size) > e.bytes) { try { fs.unlinkSync(part); } catch (x) { /* gone */ } try { fs.unlinkSync(etagFile); } catch (x) { /* none */ } }
      else { offset = Number(pst.size); try { etag = fs.readFileSync(etagFile, 'utf8').trim().slice(0, 200) || null; } catch (x) { /* none */ } }
    }
    const headers = { 'User-Agent': UA, Accept: '*/*', 'Accept-Encoding': 'identity' };
    if (offset > 0) { headers.Range = 'bytes=' + offset + '-'; if (etag) headers['If-Range'] = etag; }
    const res = await open(src, headers);
    let resumed = false;
    if (res.statusCode === 206 && offset > 0) {
      const m = /^bytes (\d+)-\d+\/(\d+|\*)$/.exec(String(res.headers['content-range'] || ''));
      if (!m || Number(m[1]) !== offset) { res.destroy(); log('bad Content-Range, restarting'); return fetchOnce(e, src, true); }
      resumed = true;
    } else if (res.statusCode === 200) {
      offset = 0;
    } else { res.resume(); throw err('http', 'HTTP ' + res.statusCode); }
    let fd;
    if (resumed) {
      fd = fs.openSync(part, fs.constants.O_WRONLY | fs.constants.O_APPEND);
      const a = fs.fstatSync(fd, { bigint: true }), b = lstatOrNull(part);
      if (!b || b.isSymbolicLink() || a.ino !== b.ino || a.dev !== b.dev || Number(a.size) !== offset) { fs.closeSync(fd); res.destroy(); return fetchOnce(e, src, true); }
    } else {
      try { fs.unlinkSync(part); } catch (x) { /* none */ }
      fd = fs.openSync(part, 'wx', 0o600);
    }
    const tag = res.headers.etag;
    if (tag && /^(W\/)?"[^"\r\n]{1,190}"$/.test(tag)) { try { fs.writeFileSync(etagFile, tag, { mode: 0o600 }); } catch (x) { /* resume without If-Range is refused below */ } }
    else { try { fs.unlinkSync(etagFile); } catch (x) { /* none */ } }
    let got = offset;
    try {
      await new Promise((ok, no) => {
        res.on('data', (chunk) => {
          if (got + chunk.length > e.bytes) { no(err('too-large', 'The download is larger than the catalogue size.')); res.destroy(); return; }
          fs.writeSync(fd, chunk); got += chunk.length;
        });
        res.on('end', ok); res.on('error', no); res.on('aborted', () => no(err('aborted', 'The download was cut off.')));
      });
      fs.fsyncSync(fd);
    } catch (x) {
      fs.closeSync(fd);
      if (x.code === 'too-large') { try { fs.unlinkSync(part); } catch (y) { /* gone */ } }
      throw x;
    }
    fs.closeSync(fd);
    if (got !== e.bytes) throw err('aborted', 'The download ended early (' + got + ' of ' + e.bytes + ' bytes).');
    const sum = hashFile(part);
    if (sum !== e.sha256) {
      try { fs.unlinkSync(part); } catch (y) { /* gone */ }
      try { fs.unlinkSync(etagFile); } catch (y) { /* none */ }
      if (resumed) { log('hash failed after resume, retrying from zero'); return fetchOnce(e, src, true); }
      throw err('integrity', 'The downloaded model did not match its checksum, so it was not used.');
    }
    await renameRetry(part, final);
    try { fs.unlinkSync(etagFile); } catch (y) { /* none */ }
    return true;
  }
  async function download(e, o) {
    const s = ready(true);
    if (!s.trusted) throw err('untrusted-store', s.problems.join(' '));
    restrictWindows();
    if (present(e)) { touch(e); return { id: e.id, status: 'present', bytes: e.bytes }; }
    const statfs = opts.statfs || ((p) => fs.statfsSync(p));
    let free = Infinity;
    try { const f = statfs(root); free = Number(f.bavail) * Number(f.bsize); } catch (x) { /* unknown: go on */ }
    if (free < e.bytes + GB) throw err('disk-full', 'Not enough free disk space for ' + e.id + ': it needs ' + e.bytes + ' bytes plus 1 GB to spare.');
    if (storeSize() + e.bytes > max && !o.yes) throw err('budget', 'Downloading ' + e.id + ' would take the model store over LE_MODELS_MAX (' + max + ' bytes). Pass yes / --yes, or prune.');
    const held = await lock(e.sha256, o.lockWaitMs != null ? o.lockWaitMs : (opts.lockWaitMs != null ? opts.lockWaitMs : 2 * 60 * 60 * 1000));
    if (!held) return { id: e.id, status: 'present', bytes: e.bytes };
    try {
      if (present(e)) return { id: e.id, status: 'present', bytes: e.bytes };
      if (await copyLocal(e)) return { id: e.id, status: 'copied', bytes: e.bytes, source: 'checkout' };
      const errors = [];
      for (const src of (o.sources || (opts.sourcesOf || sourcesOf)(e))) {
        try { await fetchOnce(e, src, false); return { id: e.id, status: 'downloaded', bytes: e.bytes, source: src.host }; } catch (x) { errors.push(src.host + ' ' + src.url + ': ' + (x.code || x.message)); log(e.id + ' from ' + src.host + ' failed: ' + x.message); }
      }
      const integrity = errors.some((m) => /integrity/.test(m));
      throw err(integrity ? 'integrity' : 'download-failed', (integrity ? 'The downloaded model did not match its checksum, so it was not used. ' : 'Could not download ' + e.id + '. ') + errors.join('; '), { id: e.id, bytes: e.bytes });
    } finally { held.release(); }
  }
  /* A checkout or packaged site that already ships the model file: copy it in after checking its SHA-256. */
  async function copyLocal(e) {
    if (!siteRoot) return false;
    const src = path.join(siteRoot, e.key);
    const st = lstatOrNull(src);
    if (!st || st.isSymbolicLink() || !st.isFile() || Number(st.size) !== e.bytes) return false;
    if (await hashFileAsync(src) !== e.sha256) { log(e.id + ': the copy in the site folder does not match its checksum, so it was not used'); return false; }
    const final = fileOf(e.sha256), part = final + '.part';
    try {
      fs.copyFileSync(src, part);
      if (await hashFileAsync(part) !== e.sha256) { try { fs.unlinkSync(part); } catch (y) { /* gone */ } return false; }
      await renameRetry(part, final);
      return true;
    } catch (x) { log(e.id + ': copy from the site folder failed: ' + x.message); try { fs.unlinkSync(part); } catch (y) { /* gone */ } return false; }
  }
  /* Records last use for prune. Changing mtime would void the hash memo, so the memo entry is carried over
     when this file had already hashed fine (otherwise every serve would re-hash the whole model). At most once a minute. */
  const touched = new Map();
  function touch(e) {
    const t = Date.now();
    if (t - (touched.get(e.sha256) || 0) < 60000) return;
    touched.set(e.sha256, t);
    const file = fileOf(e.sha256);
    let before = null;
    try { const b = fs.statSync(file, { bigint: true }); before = b.size + ':' + b.mtimeMs + ':' + b.ino; } catch (x) { return; }
    const ok = memo.get(e.sha256) === before;
    try { fs.utimesSync(file, new Date(t), new Date(t)); } catch (x) { return; /* read-only */ }
    if (ok) { try { const b = fs.statSync(file, { bigint: true }); memo.set(e.sha256, b.size + ':' + b.mtimeMs + ':' + b.ino); } catch (x) { memo.delete(e.sha256); } }
  }

  /* ---------- public ---------- */
  function pull(ids, o) {
    o = o || {};
    const list = (ids && ids.length ? ids : catalogue.map((e) => e.id)).map(resolve);
    return Promise.all(list.map((e) => {
      if (!pending.has(e.sha256)) pending.set(e.sha256, download(e, o).finally(() => pending.delete(e.sha256)));
      return pending.get(e.sha256);
    }));
  }
  function list(o) {
    o = o || {};
    ready(false);
    return catalogue.map((e) => {
      const st = lstatOrNull(fileOf(e.sha256));
      const row = { id: e.id, key: e.key, bytes: e.bytes, sha256: e.sha256, licence: e.licence, present: !!(state.trusted && st && st.isFile() && !st.isSymbolicLink() && Number(st.size) === e.bytes) };
      if (row.present) row.lastUsed = new Date(Number(st.mtimeMs)).toISOString();
      if (o.verify && row.present) { try { row.verified = hashFile(fileOf(e.sha256)) === e.sha256; } catch (x) { row.verified = false; } }
      return row;
    });
  }
  /* prune({ maxSize, olderMs, dryRun }) → { removed:[names], kept, skipped:[names] } */
  function prune(o) {
    o = o || {};
    const s = ready(false);
    if (!s.trusted) throw err('untrusted-store', s.problems.join(' '));
    const out = { removed: [], skipped: [], freed: 0 };
    let names = [];
    try { names = fs.readdirSync(dir); } catch (x) { return out; }
    const rm = (n, size) => { if (o.dryRun) { out.removed.push(n); out.freed += size; return; } try { fs.unlinkSync(path.join(dir, n)); out.removed.push(n); out.freed += size; } catch (x) { out.skipped.push(n); } };
    const lockedHex = new Set();
    for (const n of names) {
      if (!n.endsWith('.lock') || !NAME_RE.test(n)) continue;
      const hex = n.slice(0, 64);
      const st = lstatOrNull(path.join(dir, n));
      if (!st || !st.isFile()) continue;
      if (lockStale(hex, readLock(path.join(dir, n)), path.join(dir, n))) rm(n, 0); else lockedHex.add(hex);
    }
    const done = [];
    for (const n of names) {
      if (!NAME_RE.test(n) || n.endsWith('.lock')) continue;
      const hex = n.slice(0, 64);
      const st = lstatOrNull(path.join(dir, n));
      if (!st || st.isSymbolicLink() || !st.isFile()) { out.skipped.push(n); continue; }
      if (lockedHex.has(hex)) { out.skipped.push(n); continue; }
      if (n.length > 64) { if (Date.now() - Number(st.mtimeMs) > staleMs || o.parts) rm(n, Number(st.size)); continue; }
      done.push({ n, size: Number(st.size), mtime: Number(st.mtimeMs) });
    }
    done.sort((a, b) => a.mtime - b.mtime);
    let total = done.reduce((t, f) => t + f.size, 0);
    for (const f of done) {
      const old = o.olderMs != null && Date.now() - f.mtime > o.olderMs;
      const over = o.maxSize != null && total > o.maxSize;
      if (old || over) { rm(f.n, f.size); total -= f.size; }
    }
    return out;
  }
  function security() { const s = check(false); state = s.trusted && !s.missing ? s : state; return Object.assign({ max, used: s.trusted ? storeSize() : 0 }, s); }

  /* Verifies the file for entry e and opens it. → { fd, size } or null (and deletes a tampered file). */
  function openVerified(e) {
    const s = ready(false);
    if (!s.trusted || s.missing) return null;
    const file = fileOf(e.sha256);
    const a = lstatOrNull(file);
    if (!a || a.isSymbolicLink() || !a.isFile()) return null;
    let fd;
    try { fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0)); } catch (x) { return null; }
    const b = fs.fstatSync(fd, { bigint: true });
    if (!b.isFile() || b.ino !== a.ino || b.dev !== a.dev || Number(b.size) !== e.bytes) { fs.closeSync(fd); return null; }
    const sig = b.size + ':' + b.mtimeMs + ':' + b.ino;
    if (memo.get(e.sha256) !== sig) {
      if (hashFd(fd, e.bytes) !== e.sha256) { fs.closeSync(fd); memo.delete(e.sha256); try { fs.unlinkSync(file); } catch (x) { /* gone */ } log('removed a tampered model file ' + e.sha256); return null; }
      memo.set(e.sha256, sig);
    }
    return { fd, size: e.bytes };
  }
  /* serveHandler('/prefix') → (req, res, url) → bool, for static-server's handler hook.
     Serves <prefix>/<catalogue key> from the store; anything else under the prefix is 404 model-missing. */
  function serveHandler(prefix, o) {
    prefix = String(prefix || '').replace(/\/+$/, '');
    /* fallthrough: a key that is not in the catalogue, or not (verified) in the store, is left to the next handler
       (the engine's site files) instead of answering 404. The browser re-verifies whatever it gets. */
    const through = !!(o && o.fallthrough);
    const headers = (extra) => Object.assign({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin', 'Cache-Control': 'no-store' }, extra);
    return function (req, res, url) {
      const p = String(url || '').split('?')[0].split('#')[0];
      if (p.indexOf(prefix + '/') !== 0) return false;
      const key = p.slice(prefix.length + 1);
      const e = byKey.get(key);
      const missing = () => { res.writeHead(404, headers({ 'Content-Type': 'application/json' })); res.end(JSON.stringify({ error: 'model-missing', id: e ? e.id : undefined, bytes: e ? e.bytes : undefined })); };
      if (through && (!e || (req.method !== 'GET' && req.method !== 'HEAD'))) return false;
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, headers()); res.end(); return true; }
      if (!e) { missing(); return true; }
      let h = null;
      try { h = openVerified(e); } catch (x) { h = null; }
      if (!h) { if (through) return false; missing(); return true; }
      touch(e);
      res.writeHead(200, headers({ 'Content-Type': 'application/octet-stream', 'Content-Length': h.size }));
      if (req.method === 'HEAD') { fs.closeSync(h.fd); res.end(); return true; }
      fs.createReadStream(null, { fd: h.fd, start: 0, end: h.size - 1, autoClose: true }).pipe(res);
      return true;
    };
  }

  return { root, dir, catalogue, pull, list, prune, security, serveHandler, path: () => root, sourcesOf, entry: resolve, _openVerified: openVerified };
}

module.exports = { createStore, checkHop, hostAllowed, sourcesOf, HOSTS, NAME_RE, MARKER, DEFAULT_MAX };

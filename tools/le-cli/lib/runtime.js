'use strict';
/* Running servers, so a command can reuse a warm engine instead of starting a browser of its own.
   `justedit serve` / `link` writes one small file per run into a folder only this user can read
   (~/.justedit/run, or LE_RUNTIME_DIR), like Jupyter's runtime files:
   { pid, api (with its token), app, root, nonce, engine, studio, localUrl, kind }.
   The file goes when the server stops; a file whose process is gone is ignored and removed.
   A command uses a server only when the design is inside that server's folder, and only after GET /health on that
   port answers this file's nonce (a recycled port or a squatter never sees the token).
   LE_API=<api address> names one directly; LE_NO_SERVER=1 or --no-server always starts a fresh engine.

   Security (S20, S24):
   - the folder is created 0700 and, on POSIX, re-chmodded and checked to belong to this user; on Windows a
     current-user icacls grant is applied once (best effort, `warnings()` says when it failed);
   - LE_RUNTIME_DIR outside the home folder, or inside a synced folder, is refused with a warning (the default is used);
   - run files are written atomically (temp file created with wx, mode 0600, then renamed);
   - a run file that is a link, or (POSIX) owned by someone else, is ignored; a file whose pid answers EPERM belongs
     to another user's process and is skipped, never deleted;
   - a hosted-link token is never written to a run file. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const API_RE = /^http:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):\d{1,5}\/api\/[\w-]{16,64}\/?$/;
const NAME_RE = /^server-\d+-[a-z0-9]+\.json$/;
const TMP_RE = /^\.server-\d+-[a-z0-9]+\.json\.[0-9a-f]+\.tmp$/;
const PROFILE_RE = /^localeditor-engine-/;
const PROFILE_MARKER = '.justedit-engine', OLD_PROFILE_MARKER = '.localeditor-engine';
const PROFILE_MAX_AGE = 24 * 3600 * 1000;
const SYNCED_RE = /(^|[\\/])(OneDrive[^\\/]*|Dropbox|iCloud ?Drive|iCloudDrive|Mobile Documents|Google ?Drive|Box)([\\/]|$)/i;
/* Fields that must never reach a run file (hosted-link tokens). */
const SECRET_KEYS = ['lt', 'linkToken', 'hostedToken', 'tokenHosted'];
const POSIX = process.platform !== 'win32';

const warned = new Set();
const warnList = [];
function warn(msg) {
  if (warned.has(msg)) return;
  warned.add(msg); warnList.push(msg);
  if (!process.env.LE_QUIET) { try { process.stderr.write('[justedit] ' + msg + '\n'); } catch (e) { /* closed */ } }
}
function warnings() { return warnList.slice(); }

function inside(child, parent) {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}
function defaultDir() { return path.join(require('./home').home(), 'run'); }
/* LE_RUNTIME_DIR must be absolute, inside the home folder and not in a synced folder; otherwise the default is used. */
function dir() {
  const env = String(process.env.LE_RUNTIME_DIR || '').trim();
  if (!env) return defaultDir();
  const why = checkDir(env);
  if (why) { warn('LE_RUNTIME_DIR ' + why + ', so it was ignored and ' + defaultDir() + ' is used.'); return defaultDir(); }
  return path.resolve(env);
}
function checkDir(d) {
  if (!path.isAbsolute(d)) return 'is not an absolute path';
  const abs = path.resolve(d);
  const home = path.resolve(os.homedir());
  const cmp = POSIX ? (a) => a : (a) => a.toLowerCase();
  if (!inside(cmp(abs), cmp(home)) || cmp(abs) === cmp(home)) return 'is outside your home folder';
  if (SYNCED_RE.test(path.relative(home, abs))) return 'is inside a synced folder';
  return null;
}

/* 'alive' | 'dead' | 'foreign' (EPERM: another user's process, which must be left alone). */
function pidState(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return 'dead';
  try { process.kill(pid, 0); return 'alive'; } catch (e) { return e.code === 'EPERM' ? 'foreign' : 'dead'; }
}
function alive(pid) { return pidState(pid) !== 'dead'; }
function myUid() { return POSIX && typeof process.getuid === 'function' ? process.getuid() : null; }

/* Makes the folder and checks it. → the folder, or null when it cannot be trusted or written. */
const prepared = new Set();
function ensureDir() {
  const d = dir();
  try {
    let created = false;
    try { fs.lstatSync(d); } catch (e) { fs.mkdirSync(d, { recursive: true, mode: 0o700 }); created = true; }
    const st = fs.lstatSync(d);
    if (st.isSymbolicLink() || !st.isDirectory()) { warn('The run folder ' + d + ' is a link or not a folder, so servers are not shared.'); return null; }
    if (POSIX) {
      const uid = myUid();
      if (uid != null && st.uid !== uid) { warn('The run folder ' + d + ' belongs to another user, so servers are not shared.'); return null; }
      if ((st.mode & 0o077) !== 0) { try { fs.chmodSync(d, 0o700); } catch (e) { warn('Could not make ' + d + ' private (chmod 700 it), so servers are not shared.'); return null; } }
    } else if (!prepared.has(d) && (created || process.env.LE_RUNTIME_DIR)) {
      icacls(d);
    }
    prepared.add(d);
    return d;
  } catch (e) { return null; }
}
function icacls(d) {
  if (process.env.LE_NO_ICACLS) return true;
  try {
    const user = process.env.USERNAME || os.userInfo().username;
    const r = require('child_process').spawnSync(require('./sysexe').systemExe('icacls'), [d, '/inheritance:r', '/grant:r', user + ':(OI)(CI)F'], { windowsHide: true, timeout: 5000, stdio: 'ignore' });
    if (r.status !== 0) { warn('Could not limit ' + d + ' to your account (icacls). Run: icacls "' + d + '" /inheritance:r /grant:r %USERNAME%:(OI)(CI)F'); return false; }
    return true;
  } catch (e) { return false; }
}

/* Writes JSON to file atomically: a temp file created with wx (0600), then renamed over (retried on Windows locks). */
function writeJsonAtomic(file, obj) {
  const tmp = path.join(path.dirname(file), '.' + path.basename(file) + '.' + crypto.randomBytes(5).toString('hex') + '.tmp');
  const fd = fs.openSync(tmp, 'wx', 0o600);
  try { fs.writeSync(fd, JSON.stringify(obj) + '\n'); } finally { fs.closeSync(fd); }
  let err = null;
  for (let i = 0; i < 6; i++) {
    try { fs.renameSync(tmp, file); return; } catch (e) { err = e; if (!/^(EPERM|EACCES|EBUSY)$/.test(e.code)) break; sleepSync(10 * (i + 1)); }
  }
  try { fs.unlinkSync(tmp); } catch (e) { /* gone */ }
  throw err;
}
function sleepSync(ms) { try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); } catch (e) { /* no wait */ } }
function scrub(obj) { const o = Object.assign({}, obj); SECRET_KEYS.forEach((k) => delete o[k]); return o; }

/* → the file written, or null when the folder cannot be written (the server then simply is not shared). */
function write(info) {
  try {
    const d = ensureDir();
    if (!d) return null;
    sweep(d);
    const file = path.join(d, 'server-' + process.pid + '-' + Date.now().toString(36) + crypto.randomBytes(2).toString('hex') + '.json');
    const rec = Object.assign({ pid: process.pid, started: new Date().toISOString(), nonce: crypto.randomBytes(16).toString('hex'), kind: 'serve' }, scrub(info || {}));
    writeJsonAtomic(file, rec);
    const off = () => remove(file);
    process.once('exit', off);
    return file;
  } catch (e) { return null; }
}
/* The nonce of a run file this process wrote (the server answers it on GET /health). */
function nonceOf(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')).nonce || null; } catch (e) { return null; } }
/* Adds fields to a run file this process wrote (the linked tab's address, once the link exists). */
function update(file, extra) {
  if (!file) return;
  try {
    const st = fs.lstatSync(file);
    if (!st.isFile()) return;
    const j = JSON.parse(fs.readFileSync(file, 'utf8'));
    writeJsonAtomic(file, Object.assign(j, scrub(extra || {}), { pid: j.pid, nonce: j.nonce }));
  } catch (e) { /* not shared */ }
}
function remove(file) { if (file) { try { fs.unlinkSync(file); } catch (e) { /* already gone */ } } }

/* Reads one run file without following links. → { state: 'ok'|'dead'|'foreign'|'skip', rec } */
function readRun(f) {
  let st;
  try { st = fs.lstatSync(f); } catch (e) { return { state: 'skip' }; }
  if (!st.isFile()) return { state: 'skip' };
  const uid = myUid();
  if (uid != null && st.uid !== uid) return { state: 'skip' };
  let j = null;
  try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return { state: 'skip' }; }
  if (!j || typeof j !== 'object') return { state: 'skip' };
  const s = pidState(j.pid);
  return { state: s === 'alive' ? 'ok' : s, rec: j };
}

/* Removes dead run files and old temp files in the run folder. */
function sweep(d) {
  const out = { runFiles: 0, tmp: 0 };
  let names = [];
  try { names = fs.readdirSync(d); } catch (e) { return out; }
  for (const n of names) {
    const f = path.join(d, n);
    if (NAME_RE.test(n)) { if (readRun(f).state === 'dead') { remove(f); out.runFiles++; } }
    else if (TMP_RE.test(n)) {
      try { const st = fs.lstatSync(f); if (st.isFile() && Date.now() - st.mtimeMs > 60000) { remove(f); out.tmp++; } } catch (e) { /* gone */ }
    }
  }
  return out;
}

/* Every live server this user started (newest first); files of servers that are gone are removed. */
function list() {
  const d = dir();
  let names = [];
  try { const st = fs.lstatSync(d); if (st.isSymbolicLink() || !st.isDirectory()) return []; names = fs.readdirSync(d).filter((f) => NAME_RE.test(f)); } catch (e) { return []; }
  const live = [];
  for (const n of names) {
    const f = path.join(d, n);
    const r = readRun(f);
    if (r.state === 'dead') { remove(f); continue; }
    if (r.state !== 'ok') continue; /* foreign (EPERM) or unreadable: leave it alone */
    const j = r.rec;
    if (!API_RE.test(String(j.api || '')) || typeof j.root !== 'string') continue;
    live.push(Object.assign(j, { file: f, source: 'runtime' }));
  }
  live.sort((a, b) => String(b.started).localeCompare(String(a.started)));
  return live;
}

/* The newest live server whose folder holds this design, or null. */
function find(designAbs) {
  const env = String(process.env.LE_API || '').trim();
  if (env) {
    if (!API_RE.test(env)) return null;
    return { api: env.replace(/\/?$/, '/'), root: null, source: 'LE_API' };
  }
  return list().filter((j) => !designAbs || inside(path.resolve(designAbs), path.resolve(j.root)))[0] || null;
}

/* Tokenless GET http://127.0.0.1:<port>/health → { name, id, protocol } or null. Never sends a token. */
function health(port, o) {
  o = o || {};
  port = Number(port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = require('http').request({ host: '127.0.0.1', port, path: '/health', method: 'GET', agent: false,
      headers: { Host: '127.0.0.1:' + port, Connection: 'close', Accept: 'application/json' } }, (res) => {
      const chunks = []; let size = 0;
      res.on('data', (c) => { size += c.length; if (size > 4096) { req.destroy(); resolve(null); } else chunks.push(c); });
      res.on('end', () => {
        if (res.statusCode !== 200) return resolve(null);
        try { const j = JSON.parse(Buffer.concat(chunks).toString('utf8')); resolve(j && (j.name === 'justedit' || j.name === 'localeditor') && typeof j.id === 'string' ? j : null); } catch (e) { resolve(null); }
      });
      res.on('error', () => resolve(null));
    });
    req.setTimeout(o.timeout || 2000, () => { req.destroy(); resolve(null); });
    req.on('error', () => resolve(null));
    req.end();
  });
}
/* True when the server a run file names answers its nonce on /health. A file with no nonce (older CLI) is not trusted. */
async function verify(srv, o) {
  if (!srv || typeof srv.nonce !== 'string' || !srv.nonce) return false;
  let u;
  try { u = new URL(srv.api); } catch (e) { return false; }
  if (u.hostname !== '127.0.0.1') return false;
  const h = await health(Number(u.port), o);
  return !!h && h.id === srv.nonce;
}

/* Old engine profiles left by a crash: localeditor-engine-* in the temp folder, older than a day, with no live pid.
   lstat only, never follows links; on POSIX the folder must be ours and hold the marker the engine writes. */
function sweepProfiles(o) {
  o = o || {};
  const bases = o.bases || Array.from(new Set([os.tmpdir()].concat(POSIX ? ['/tmp'] : [])));
  const maxAge = o.maxAgeMs != null ? o.maxAgeMs : PROFILE_MAX_AGE;
  const out = { removed: [], kept: 0 };
  const uid = myUid();
  for (const base of bases) {
    let names = [];
    try { names = fs.readdirSync(base).filter((n) => PROFILE_RE.test(n)); } catch (e) { continue; }
    for (const n of names) {
      const p = path.join(base, n);
      let st;
      try { st = fs.lstatSync(p); } catch (e) { continue; }
      if (st.isSymbolicLink() || !st.isDirectory()) { out.kept++; continue; }
      if (Date.now() - st.mtimeMs < maxAge) { out.kept++; continue; }
      if (uid != null && st.uid !== uid) { out.kept++; continue; }
      let marker = null;
      for (const m of [PROFILE_MARKER, OLD_PROFILE_MARKER]) {
        try { if (!marker && fs.lstatSync(path.join(p, m)).isFile()) marker = JSON.parse(fs.readFileSync(path.join(p, m), 'utf8')); } catch (e) { /* none */ }
      }
      if (POSIX && !marker) { out.kept++; continue; }
      if (marker && pidState(marker.pid) !== 'dead') { out.kept++; continue; }
      if (o.dryRun) { out.removed.push(p); continue; }
      try { fs.rmSync(p, { recursive: true, force: true, maxRetries: 2 }); out.removed.push(p); } catch (e) { out.kept++; }
    }
  }
  return out;
}

/* doctor --prune: dead run files, stale temp files, old engine profiles. */
function prune(o) {
  o = o || {};
  const d = dir();
  const r = o.dryRun ? { runFiles: 0, tmp: 0 } : sweep(d);
  r.profiles = sweepProfiles(o).removed;
  return r;
}

/* One request, no kept-alive socket: fetch's pooled connection can still be closing when the command exits, which
   aborts Node on Windows (libuv "UV_HANDLE_CLOSING" assertion). → { status, json, headers } */
function httpJson(u, method, body, headers) {
  return new Promise((resolve, reject) => {
    const data = body ? Buffer.from(JSON.stringify(body)) : null;
    const req = require('http').request({ host: u.hostname.replace(/^\[|\]$/g, ''), port: Number(u.port) || 80, path: u.pathname + u.search, method, agent: false,
      headers: Object.assign({ Host: u.host, Connection: 'close' }, headers || {}, data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}) }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => { let j = null; try { j = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (e) { /* not JSON */ } resolve({ status: res.statusCode, json: j, headers: res.headers }); });
      res.on('error', reject);
    });
    req.on('error', reject);
    req.end(data || undefined);
  });
}

/* Session id for attribution only (never authorisation): [\w-]{1,40} or null. */
function sessionId(v) {
  const s = String(v == null ? (process.env.LE_SESSION || '') : v).replace(/[^\w-]/g, '').slice(0, 40);
  return s || null;
}

module.exports = { dir, checkDir, ensureDir, write, update, remove, find, list, alive, pidState, inside, httpJson, health, verify, nonceOf,
  sweep, sweepProfiles, prune, warnings, sessionId, writeJsonAtomic, API_RE, PROFILE_MARKER };

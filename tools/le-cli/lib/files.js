'use strict';
/* Files on disk: the sandbox (which paths may be read or written), image references next to a design, atomic writes
   and revisions. Nothing outside the allowed folders is ever read: path traversal (..) and symlinks that lead out are
   refused after resolving real paths. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

class LEError extends Error {
  constructor(code, message, extra) {
    super(message);
    this.code = code;
    if (extra) Object.assign(this, extra);
  }
}

const MAX_JSON = 12 * 1024 * 1024;
const MAX_IMAGE = 80 * 1024 * 1024;
const MAX_IMAGES_TOTAL = 200 * 1024 * 1024;

/* A path as a person or a shell on Windows may write it: "C:\x", "C:/x", Git Bash / MSYS "/c/x", Cygwin "/cygdrive/c/x"
   and WSL "/mnt/c/x" all name C:\x. Elsewhere paths are left as they are. */
function normPath(p, platform) {
  if (typeof p !== 'string') return p;
  if ((platform || process.platform) !== 'win32') return p;
  const m = /^\/(?:cygdrive\/|mnt\/)?([a-z])(?:\/(.*))?$/i.exec(p.replace(/\\/g, '/'));
  if (m) return m[1].toUpperCase() + ':\\' + (m[2] || '').split('/').filter(Boolean).join('\\');
  return p;
}

function realOrParent(p) {
  /* The real path of p, or of its closest existing ancestor joined with the rest (for files about to be created). */
  let cur = path.resolve(p), hops = 0;
  const rest = [];
  for (;;) {
    try { return path.join(fs.realpathSync.native(cur), ...rest.slice().reverse()); } catch (e) {
      /* A link to something that does not exist yet: writing to it would create its target, so that is the real path. */
      let to = null;
      try { to = fs.readlinkSync(cur); } catch (x) { /* not a link */ }
      if (to != null) {
        if (++hops > 40) throw new LEError('sandbox', 'The path ' + p + ' goes round in a circle of symbolic links.');
        cur = path.resolve(fs.realpathSync.native(path.dirname(cur)), to);
        continue;
      }
      const parent = path.dirname(cur);
      if (parent === cur) return path.resolve(p);
      rest.push(path.basename(cur));
      cur = parent;
    }
  }
}
function inside(child, parent) {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

class Sandbox {
  /* root: null (anything the caller names) or a folder everything must stay in. allow: extra folders photos and other
     inputs may be read from; nothing is ever written there. */
  constructor(opts) {
    opts = opts || {};
    this.root = opts.root ? realOrParent(normPath(opts.root)) : null;
    this.allow = (opts.allow || []).map((p) => realOrParent(normPath(p)));
  }
  /* A file the caller wants read as an input (a photo, a PDF, a CSV): in the root or an allowed folder. */
  input(p, what) { return this.file(p, what, this.allow); }
  /* A design or output path given by the caller: in the root only. */
  file(p, what, extra) {
    if (typeof p !== 'string' || !p.trim()) throw new LEError('invalid', 'Give a file path' + (what ? ' for ' + what : '') + '.');
    if (p.indexOf('\0') >= 0) throw new LEError('invalid', 'That path is not valid.');
    const abs = path.resolve(this.root || process.cwd(), normPath(p));
    if (this.root) {
      const roots = [this.root].concat(extra || []);
      const outside = () => new LEError('sandbox', 'The path ' + p + ' is outside the allowed folder (' + this.root + ').');
      const named = roots.some((a) => inside(abs, a));
      /* Windows: only looking at \\server\share already contacts that server and can send it the person's sign-in hash. */
      if (!named && /^[\\/]{2}/.test(abs)) throw outside();
      const real = realOrParent(abs);
      if (!roots.some((a) => inside(real, a))) throw !named ? outside() : new LEError('sandbox', 'The path ' + p + ' leads outside the allowed folder through a symbolic link.');
    }
    return abs;
  }
  /* An image reference from inside a design: relative to the design's folder, never out of it (or out of --allow-path). */
  image(designFile, rel) {
    if (typeof rel !== 'string' || !rel || rel.length > 400) return { error: 'empty path' };
    if (/^[a-z][a-z0-9+.-]*:/i.test(rel) || rel.startsWith('/') || rel.indexOf('\\') >= 0 || /[?#\0]/.test(rel) || rel.split('/').some((s) => s === '..')) return { error: 'Image paths are relative to the design, without "..", "\\", "?", "#" or a leading "/".' };
    const dir = path.dirname(path.resolve(designFile));
    const abs = path.resolve(dir, rel);
    const realDir = realOrParent(dir);
    let real;
    try { real = fs.realpathSync.native(abs); } catch (e) { return { error: 'not found', missing: true }; }
    const okDir = inside(real, realDir) && (!this.root || inside(real, this.root));
    const okAllow = this.allow.some((a) => inside(real, a));
    if (!okDir && !okAllow) return { error: 'The image ' + rel + ' leads outside the design folder; it was not read. (Use --allow-path to permit a folder.)', refused: true };
    return { abs: real };
  }
}

/* Every image reference in an open-format document (object). */
function imageRefs(doc) {
  const out = [];
  const pages = (doc && Array.isArray(doc.pages)) ? doc.pages : [];
  pages.forEach((p, pi) => {
    if (!p || typeof p !== 'object') return;
    if (p.background && typeof p.background === 'object' && typeof p.background.src === 'string') out.push({ path: '/pages/' + pi + '/background/src', src: p.background.src });
    (Array.isArray(p.layers) ? p.layers : []).forEach((l, li) => {
      if (!l || typeof l !== 'object') return;
      if (typeof l.src === 'string') out.push({ path: '/pages/' + pi + '/layers/' + li + '/src', src: l.src, layer: l.id });
      if (l.fx && typeof l.fx === 'object' && typeof l.fx.src === 'string') out.push({ path: '/pages/' + pi + '/layers/' + li + '/fx/src', src: l.fx.src, layer: l.id });
    });
  });
  return out;
}
function opsImageRefs(ops) {
  const out = [];
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') for (const k of Object.keys(v)) { if (k === 'src' && typeof v[k] === 'string') out.push({ src: v[k] }); else walk(v[k]); }
  };
  walk(ops);
  return out;
}
const isRelative = (s) => typeof s === 'string' && !/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^[0-9a-f]{64}$/.test(s);

/* Reads the relative images a document (or a batch of operations) refers to → { files: { rel: base64 }, notes: [] } */
function collectImages(sandbox, designFile, refs) {
  const files = {};
  const notes = [];
  let total = 0;
  for (const r of refs) {
    if (!isRelative(r.src) || files[r.src]) continue;
    const got = sandbox.image(designFile, r.src);
    if (got.error) { notes.push({ path: r.path || '', layer: r.layer || null, kind: got.refused ? 'refused-path' : 'missing-image', message: got.missing ? 'The image ' + r.src + ' was not found next to the design.' : got.error }); continue; }
    let st;
    try { st = fs.statSync(got.abs); } catch (e) { continue; }
    if (!st.isFile()) continue;
    if (st.size > MAX_IMAGE) { notes.push({ path: r.path || '', kind: 'too-large', message: 'The image ' + r.src + ' is larger than 80 MB.' }); continue; }
    total += st.size;
    if (total > MAX_IMAGES_TOTAL) throw new LEError('too-large', 'The images of this design add up to more than 200 MB.');
    files[r.src] = fs.readFileSync(got.abs).toString('base64');
  }
  return { files, notes };
}

/* Text from a file (names, notes, messages) for a terminal: no escape codes or other control characters, which can
   retitle the window or write to the clipboard, and no characters that reverse the reading order. */
function plain(s) { return String(s == null ? '' : s).replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, ''); }

function readDesign(file) {
  let st;
  try { st = fs.statSync(file); } catch (e) { throw new LEError('not-found', 'There is no file at ' + file + '.'); }
  if (!st.isFile()) throw new LEError('invalid', file + ' is not a file.');
  if (st.size > MAX_JSON) throw new LEError('too-large', 'This design file is larger than 12 MB. Use relative image paths instead of embedded images.');
  return fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
}

const rev = (text) => crypto.createHash('sha256').update(text).digest('hex').slice(0, 16);

/* Atomic write: a temporary file in the same folder, then rename over the target (retried: on Windows a reader or a
   virus scanner can hold the target for a moment). An existing file keeps its mode; design files keep normal user
   permissions. o.expectRev: only write while the file on disk is still at that rev, else LEError 'conflict' with its rev. */
function writeAtomic(file, data, o) {
  o = o || {};
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  if (o.expectRev != null) {
    let cur = null;
    try { cur = rev(fs.readFileSync(file, 'utf8').replace(/^﻿/, '')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    if (cur !== o.expectRev) throw new LEError('conflict', 'The file changed since revision ' + o.expectRev + (cur ? ' (it is now ' + cur + ')' : ' (it is gone)') + '. Read it again and retry.', { rev: cur });
  }
  const tmp = path.join(dir, '.' + path.basename(file) + '.' + crypto.randomBytes(5).toString('hex') + '.tmp');
  let mode;
  try { mode = fs.statSync(file).mode & 0o777; } catch (e) { mode = o.mode != null ? o.mode : 0o644; }
  fs.writeFileSync(tmp, data, { mode, flag: 'wx' });
  let err = null;
  for (let i = 0; i <= RENAME_RETRIES; i++) {
    try { fs.renameSync(tmp, file); return; } catch (e) {
      err = e;
      if (i === RENAME_RETRIES || !/^(EPERM|EACCES|EBUSY)$/.test(e.code)) break;
      sleepSync(Math.min(200, 10 * Math.pow(2, i)));
    }
  }
  try { fs.unlinkSync(tmp); } catch (e2) { /* gone */ }
  throw err;
}
const RENAME_RETRIES = 5;
function sleepSync(ms) { try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); } catch (e) { /* no wait */ } }

/* withFileLock(abs, fn [, o]) — one writer per design across processes: .<name>.lock next to it, created with wx,
   holding { pid, host, at, nonce }. Stale when its pid is dead (same host) or it is older than o.staleMs (30 s) without
   a refresh; a stale lock is taken over. A live lock → LEError 'busy' with retryAfter (seconds) once o.waitMs has passed.
   Reads never take it. When the folder cannot be written there is nothing to protect: fn runs without a lock. */
const LOCK_STALE_MS = 30000;
function lockPath(abs) { return path.join(path.dirname(abs), '.' + path.basename(abs) + '.lock'); }
function pidDead(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return true;
  try { process.kill(pid, 0); return false; } catch (e) { return e.code !== 'EPERM'; }
}
function lockStale(lp, staleMs) {
  let st, j = null;
  try { st = fs.lstatSync(lp); } catch (e) { return e.code === 'ENOENT' ? 'gone' : false; }
  if (!st.isFile()) return false;
  try { j = JSON.parse(fs.readFileSync(lp, 'utf8')); } catch (e) { /* half written or junk: judge by age */ }
  if (Date.now() - st.mtimeMs > staleMs) return true;
  if (j && j.host === require('os').hostname() && pidDead(j.pid)) return true;
  return false;
}
function folderWritable(dir) {
  const probe = path.join(dir, '.le-w-' + crypto.randomBytes(5).toString('hex'));
  try { fs.writeFileSync(probe, '', { flag: 'wx' }); fs.unlinkSync(probe); return true; } catch (e) { return false; }
}
async function withFileLock(abs, fn, o) {
  o = o || {};
  const staleMs = o.staleMs || LOCK_STALE_MS;
  const waitMs = o.waitMs != null ? o.waitMs : 2000;
  const lp = lockPath(abs);
  const nonce = crypto.randomBytes(8).toString('hex');
  const body = () => JSON.stringify({ pid: process.pid, host: require('os').hostname(), at: new Date().toISOString(), nonce }) + '\n';
  const until = Date.now() + waitMs;
  let held = false;
  for (;;) {
    try { fs.writeFileSync(lp, body(), { flag: 'wx', mode: 0o600 }); held = true; break; } catch (e) {
      if (e.code === 'EROFS' || e.code === 'ENOENT') break;
      if (e.code === 'EACCES' || e.code === 'EPERM') {
        /* On Windows a lock that another process is deleting answers EPERM: wait for it. A folder we cannot write
           at all (no lock file there) has nothing to protect. */
        if (!folderWritable(path.dirname(abs))) break;
        if (Date.now() >= until) throw new LEError('busy', 'Another process is writing ' + path.basename(abs) + '. Retry in 1 s.', { retryAfter: 1 });
        await new Promise((r) => setTimeout(r, 10 + Math.floor(Math.random() * 20)));
        continue;
      }
      if (e.code !== 'EEXIST') throw e;
    }
    const s = lockStale(lp, staleMs);
    if (s === true) {
      /* Take over: rename the stale lock aside first so two takers cannot both delete a fresh one. */
      const aside = lp + '.' + nonce + '.stale';
      try { fs.renameSync(lp, aside); fs.unlinkSync(aside); } catch (e) { /* someone else took it */ }
      continue;
    }
    if (s === 'gone') continue;
    if (Date.now() >= until) {
      let retryAfter = 1;
      try { retryAfter = Math.max(1, Math.ceil((staleMs - (Date.now() - fs.lstatSync(lp).mtimeMs)) / 1000)); retryAfter = Math.min(retryAfter, 5); } catch (e) { /* gone */ }
      throw new LEError('busy', 'Another process is writing ' + path.basename(abs) + '. Retry in ' + retryAfter + ' s.', { retryAfter });
    }
    await new Promise((r) => setTimeout(r, 25 + Math.floor(Math.random() * 50)));
  }
  let timer = null;
  if (held) {
    timer = setInterval(() => { try { const now = new Date(); fs.utimesSync(lp, now, now); } catch (e) { /* gone */ } }, Math.max(1000, Math.floor(staleMs / 3)));
    if (timer.unref) timer.unref();
  }
  try { return await fn(); } finally {
    if (timer) clearInterval(timer);
    if (held) { try { const j = JSON.parse(fs.readFileSync(lp, 'utf8')); if (j.nonce === nonce) fs.unlinkSync(lp); } catch (e) { /* gone or taken over */ } }
  }
}

/* The feedback folder next to a design: poster.jedesign.json → poster.jestatus. A design with the old name keeps poster.le. */
function statusDir(file) {
  const dir = path.dirname(file), isDir = (n) => { try { return fs.statSync(path.join(dir, n)).isDirectory(); } catch (e) { return false; } };
  return path.join(dir, require('./kinds').files.statusDirName(path.basename(file), isDir));
}

/* How many letters differ (Levenshtein): for "Did you mean". */
function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

module.exports = {
  editDistance, plain, LEError, Sandbox, normPath, imageRefs, opsImageRefs, collectImages, readDesign, rev, writeAtomic, withFileLock, lockPath, statusDir, isRelative, inside, realOrParent, MAX_JSON };

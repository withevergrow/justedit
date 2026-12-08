'use strict';
/* A small static server for the JustEdit site, bound to 127.0.0.1 only.
   - Every request must carry Host 127.0.0.1:<port> or localhost:<port> (DNS-rebinding protection);
     a request with an Origin header must come from that same origin.
   - Optional path prefix (a random per-run token): only /<token>/… is served.
   - Dotfiles, .git, node_modules and the CLI package itself are never served. */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.gif': 'image/gif',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.wasm': 'application/wasm', '.onnx': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml', '.pdf': 'application/pdf', '.md': 'text/plain; charset=utf-8', '.traineddata': 'application/octet-stream'
};

/* The site root: <package>/site (filled by `npm pack` via scripts/prepack.js) or the repository checkout two levels up. */
function siteRoot() {
  const pkg = path.resolve(__dirname, '..');
  const candidates = [path.join(pkg, 'site'), path.resolve(pkg, '..', '..')];
  if (process.env.LE_SITE_ROOT) candidates.unshift(path.resolve(process.env.LE_SITE_ROOT));
  for (const c of candidates) if (fs.existsSync(path.join(c, 'studio', 'index.html')) && fs.existsSync(path.join(c, 'assets', 'js', 'le-design.js'))) return c;
  const err = new Error('The JustEdit app files were not found (looked in ' + candidates.join(', ') + ').');
  err.code = 'no-site';
  throw err;
}

const token = (n) => crypto.randomBytes(n || 18).toString('base64url');

/* hostOk(req, port, allowOrigin) → { ok, cross }.
   Same-origin (the default): Host 127.0.0.1:<port> or localhost:<port>; an Origin, when sent, is that same origin;
   Fetch metadata must not say cross-site. Cross-origin (hosted studio): only when allowOrigin is set, the Origin is
   exactly that string (never "null", never a wildcard), the path is under /api/ and the Host is exactly
   127.0.0.1:<port> (a cross-origin "localhost" Host is refused: DNS rebinding). Every refusal looks the same. */
function hostOk(req, port, allowOrigin) {
  const NO = { ok: false, cross: false };
  const host = String(req.headers.host || '').toLowerCase();
  const origin = req.headers.origin;
  const site = req.headers['sec-fetch-site'];
  if (allowOrigin && typeof origin === 'string' && origin !== 'null' && origin === allowOrigin) {
    const p = String(req.url || '').split('?')[0];
    if (host !== '127.0.0.1:' + port || p.indexOf('/api/') !== 0) return NO;
    return { ok: true, cross: true };
  }
  if (host !== '127.0.0.1:' + port && host !== 'localhost:' + port) return NO;
  if (origin !== undefined && origin !== 'http://127.0.0.1:' + port && origin !== 'http://localhost:' + port) return NO;
  /* Fetch metadata: refuse anything a browser marks as cross-site or same-site (another port). */
  if (site && site !== 'same-origin' && site !== 'none') return NO;
  return { ok: true, cross: false };
}
/* The one origin a hosted studio may call from: https (or a loopback http origin), no wildcard. → origin or null. */
function exactOrigin(o) {
  if (!o) return null;
  let u;
  try { u = new URL(String(o)); } catch (e) { return null; }
  const loop = u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost');
  if (u.protocol !== 'https:' && !loop) return null;
  if (u.username || u.password || u.hostname.indexOf('*') >= 0) return null;
  return u.origin;
}

function securityHeaders(extra) {
  return Object.assign({
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin',
    'Cache-Control': 'no-store', 'X-Frame-Options': 'SAMEORIGIN'
  }, extra || {});
}

const DENY = /(^|\/)(\.[^/]*|node_modules|secrets|tools\/le-cli)(\/|$)/i;

/* openInside(root, rel) → { fd, size } | { dir: true } | null.
   Every path component under root is lstat'ed and must not be a link (symlink, junction or reparse point); the
   realpath must stay inside realpath(root); the file is opened and its fd fstat'ed, and must be the same regular file
   (dev/ino) that was checked. The caller streams from that fd (no second open, no swap in between). */
const realRoots = new Map();
const realpath = (p) => (fs.realpathSync.native ? fs.realpathSync.native(p) : fs.realpathSync(p));
function realRoot(root) {
  let r = realRoots.get(root);
  if (!r) { r = realpath(root); realRoots.set(root, r); }
  return r;
}
function insideDir(child, dir) {
  const win = process.platform === 'win32';
  const c = win ? child.toLowerCase() : child, d = win ? dir.toLowerCase() : dir;
  return c === d || c.startsWith(d.endsWith(path.sep) ? d : d + path.sep);
}
function openInside(root, rel) {
  const parts = String(rel).split('/').filter(Boolean);
  if (!parts.length) return null;
  let cur = root, st = null;
  for (const part of parts) {
    if (part === '.' || part === '..') return null;
    cur = path.join(cur, part);
    try { st = fs.lstatSync(cur, { bigint: true }); } catch (e) { return null; }
    if (st.isSymbolicLink()) return null;
  }
  let real;
  try { real = realpath(cur); } catch (e) { return null; }
  if (!insideDir(real, realRoot(root))) return null;
  if (st.isDirectory()) return { dir: true };
  if (!st.isFile()) return null;
  let fd;
  try { fd = fs.openSync(cur, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0)); } catch (e) { return null; }
  let f;
  try { f = fs.fstatSync(fd, { bigint: true }); } catch (e) { fs.closeSync(fd); return null; }
  if (!f.isFile() || f.ino !== st.ino || f.dev !== st.dev) { fs.closeSync(fd); return null; }
  return { fd, size: Number(f.size) };
}

/* Serves a file from root for a URL path (already without the prefix). Returns true when handled. */
function serveFile(root, urlPath, req, res, opts) {
  const bad = (code) => { res.writeHead(code, securityHeaders({ 'Content-Type': 'text/plain' })); res.end(code === 404 ? 'Not found' : ''); return true; };
  let p;
  try { p = decodeURIComponent(urlPath.split('?')[0].split('#')[0]); } catch (e) { return bad(400); }
  /* NUL, backslashes (a separator on Windows), ":" (drive letters, NTFS streams) and any ".." segment: refused. */
  if (/[\0\\:]/.test(p) || /(^|\/)\.\.(\/|$)/.test(p)) return bad(400);
  if (p.endsWith('/')) p += 'index.html';
  const rel = path.posix.normalize(p).replace(/^\/+/, '');
  if (rel.startsWith('..') || DENY.test(rel) || (opts && opts.deny && opts.deny.test(rel))) return bad(404);
  const file = path.join(root, rel);
  if (!file.startsWith(root + path.sep)) return bad(404);
  let h = null;
  try { h = openInside(root, rel); } catch (e) { h = null; }
  if (h && h.dir) { res.writeHead(301, securityHeaders({ Location: (opts && opts.prefix || '') + '/' + rel + '/' })); res.end(); return true; }
  if (!h) {
    /* A heavy file the npm package leaves out: checkout copy → store → download (lib/assets.js). */
    const A = opts && opts.assets && opts.assets();
    if (A && A.isKnown(rel) && A.serve(rel, req, res, securityHeaders, TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream')) return true;
    return bad(404);
  }
  res.writeHead(200, securityHeaders({ 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': h.size }));
  if (req.method === 'HEAD' || h.size === 0) { fs.closeSync(h.fd); res.end(); return true; }
  const rs = fs.createReadStream(null, { fd: h.fd, start: 0, end: h.size - 1, autoClose: true });
  rs.on('error', () => res.destroy());
  res.on('close', () => rs.destroy());
  rs.pipe(res);
  return true;
}

/* CORS answers for the one allowed origin (only ever on /api/ paths). */
function corsHeaders(origin) {
  return { 'Access-Control-Allow-Origin': origin, Vary: 'Origin', 'Access-Control-Expose-Headers': 'Retry-After, ETag, X-Page, X-Width, X-Height' };
}
function preflightHeaders(origin) {
  return securityHeaders(Object.assign(corsHeaders(origin), {
    'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type, X-LE-Session, If-Match',
    'Access-Control-Allow-Private-Network': 'true', 'Access-Control-Max-Age': '600', 'Content-Length': '0'
  }));
}

/* start({ root, prefix: true|string|'' , port: 0, handler(req, res, url, {cross}) → bool, deny, allowOrigin, health }) → { server, port, origin, base, prefix, close } */
function start(opts) {
  opts = opts || {};
  const root = opts.root || siteRoot();
  /* The on-demand asset store, only when the site carries its manifest (a packaged site; a checkout has every file). */
  let assetStore;
  const assets = () => {
    if (assetStore === undefined) {
      assetStore = null;
      if (opts.assets !== false && fs.existsSync(path.join(root, 'assets', 'data', 'asset-store.json'))) { try { assetStore = require('./assets').get(root); } catch (e) { assetStore = null; } }
    }
    return assetStore;
  };
  const prefix = opts.prefix === true ? '/' + token(18) : (opts.prefix ? '/' + String(opts.prefix).replace(/^\/+/, '') : '');
  return new Promise((resolve, reject) => {
    let port = 0;
    const allowOrigin = exactOrigin(opts.allowOrigin);
    const forbid = (res) => { res.writeHead(403, securityHeaders({ 'Content-Type': 'text/plain' })); res.end('Forbidden: wrong Host or Origin.'); };
    const server = http.createServer((req, res) => {
      const chk = hostOk(req, port, allowOrigin);
      if (!chk.ok) { forbid(res); return; }
      const url = req.url || '/';
      if (req.method === 'OPTIONS') {
        /* Preflight: only for /api/ and the exact allowed origin (hostOk already checked both). */
        if (!chk.cross) { forbid(res); return; }
        res.writeHead(204, preflightHeaders(req.headers.origin)); res.end(); return;
      }
      /* Tokenless discovery: { name, id, protocol }, same-origin only, never any CORS header. */
      if (opts.health && url.split('?')[0] === '/health') {
        if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, securityHeaders()); res.end(); return; }
        const h = (typeof opts.health === 'function' ? opts.health() : opts.health) || {};
        const body = JSON.stringify({ name: 'justedit', id: String(h.id || ''), protocol: h.protocol || 1 });
        res.writeHead(200, securityHeaders({ 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) }));
        res.end(req.method === 'HEAD' ? undefined : body);
        return;
      }
      if (chk.cross) {
        const c = corsHeaders(req.headers.origin);
        for (const k of Object.keys(c)) res.setHeader(k, c[k]);
      }
      if (opts.handler) {
        let handled = false;
        try { handled = opts.handler(req, res, url, chk); } catch (e) { if (!res.headersSent) { res.writeHead(500, securityHeaders()); } res.end(); return; }
        if (handled) return;
      }
      /* Cross-origin never reaches static files, and static responses never carry ACAO. */
      if (chk.cross) { for (const k of ['Access-Control-Allow-Origin', 'Vary', 'Access-Control-Expose-Headers']) res.removeHeader(k); forbid(res); return; }
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, securityHeaders()); res.end(); return; }
      if (opts.swNoop && url.split('?')[0] === prefix + '/sw.js') {
        res.writeHead(200, securityHeaders({ 'Content-Type': 'text/javascript; charset=utf-8' }));
        res.end("self.addEventListener('install',function(){self.skipWaiting()});self.addEventListener('activate',function(e){e.waitUntil(self.registration.unregister())});");
        return;
      }
      if (prefix) {
        if (url !== prefix && url.indexOf(prefix + '/') !== 0) { res.writeHead(404, securityHeaders()); res.end('Not found'); return; }
        serveFile(root, url.slice(prefix.length) || '/', req, res, { prefix, deny: opts.deny, assets });
      } else serveFile(root, url, req, res, { prefix: '', deny: opts.deny, assets });
    });
    server.on('error', reject);
    server.keepAliveTimeout = 2000;
    server.listen(opts.port || 0, '127.0.0.1', () => {
      port = server.address().port;
      const origin = 'http://127.0.0.1:' + port;
      resolve({
        server, port, origin, prefix, root, base: origin + prefix,
        close: () => new Promise((r) => { server.close(() => r()); if (server.closeAllConnections) server.closeAllConnections(); })
      });
    });
  });
}

module.exports = { start, siteRoot, token, hostOk, exactOrigin, securityHeaders, serveFile, openInside, corsHeaders, TYPES, DENY };

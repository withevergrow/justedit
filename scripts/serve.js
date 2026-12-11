#!/usr/bin/env node
/* Local preview server that always shows the latest files.

     node scripts/serve.js [port] [folder]      (defaults: 8765, the repo root)

   Two things make an ordinary static server show old designs after an edit:
     1. No cache rules, so the browser guesses how long to keep each file.
     2. The offline worker (sw.js) only notices a new version when sw.js itself changes, which needs `node scripts/build.js`.
   This server sends `Cache-Control: no-store` on every response, and serves sw.js with its version set to the newest
   file time in the site. Saving any file therefore makes a new version: switch back to the tab (or reload) and the page offers
   "A new version of JustEdit is ready"; "Update now" saves open work first, then reloads on the new files.
   Projects, settings, downloaded fonts and AI models stay where they are: only the app's own file copies are replaced.
   Binds to 127.0.0.1 only. No dependencies. */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.argv[2]) || 8765;
const ROOT = path.resolve(process.argv[3] || path.join(__dirname, '..'));
/* Folders the site never serves; skipping them keeps the change scan fast. */
const SKIP = new Set(['.git', 'node_modules', '.benchtmp', '.claude', 'tests', 'docs', 'dist', 'secrets', 'infra', 'scripts', 'tools']);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
  '.xml': 'application/xml', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm', '.onnx': 'application/octet-stream', '.pdf': 'application/pdf'
};

/* Newest modification time of any served file, rescanned at most every 1.5 s. */
let scanAt = 0, newest = 0;
function scan(dir) {
  let max = 0;
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    if (d.name === 'sw.js' && dir === ROOT) continue;
    const p = path.join(dir, d.name);
    if (d.isDirectory()) { if (!SKIP.has(d.name) && !(dir === ROOT && d.name.startsWith('.'))) max = Math.max(max, scan(p)); }
    else if (d.isFile()) max = Math.max(max, fs.statSync(p).mtimeMs);
  }
  return max;
}
function latest() {
  if (Date.now() - scanAt > 1500) { newest = scan(ROOT); scanAt = Date.now(); }
  return newest;
}
function stampOf(ms) {
  const t = new Date(ms);
  const two = (n) => String(n).padStart(2, '0');
  return `${t.getFullYear()}${two(t.getMonth() + 1)}${two(t.getDate())}${two(t.getHours())}${two(t.getMinutes())}${two(t.getSeconds())}`;
}

function send(res, code, headers, body) {
  res.writeHead(code, Object.assign({ 'Cache-Control': 'no-store, max-age=0', 'X-Content-Type-Options': 'nosniff' }, headers));
  res.end(body);
}

/* Dotfiles, key files and these folders are never served, whatever the spelling (case, "secrets.", short names). */
const DENY = /(^|[\\/])(\.[^\\/]*|secrets|dist)([\\/]|$)|\.key(\.json)?$|\.pem$/i;

http.createServer((req, res) => {
  /* Only this computer's own address: a website whose name is pointed at 127.0.0.1 sends its own name here. */
  if (!/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i.test(String(req.headers.host || ''))) return send(res, 403, {}, 'Not served');
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { Allow: 'GET, HEAD' }, '');
  let rel;
  try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { return send(res, 400, {}, 'Bad address'); }
  let file = path.join(ROOT, rel);
  if (path.relative(ROOT, file).startsWith('..') || DENY.test(path.relative(ROOT, file))) return send(res, 403, {}, 'Not served');
  /* No symlinks: lstat, and the real path must stay inside the real root. */
  const REAL = fs.realpathSync.native(ROOT);
  const look = (f) => { try { const s = fs.lstatSync(f); if (s.isSymbolicLink()) return null; const r = fs.realpathSync.native(f); return r === REAL || (r.startsWith(REAL + path.sep) && !DENY.test(path.relative(REAL, r))) ? s : null; } catch (e) { return null; } };
  let st = look(file);
  if (st && st.isDirectory()) {
    if (!rel.endsWith('/')) return send(res, 301, { Location: rel.replace(/^[\\/]+/, '/') + '/' }, '');
    file = path.join(file, 'index.html');
    st = look(file);
  }
  if (!st || !st.isFile()) {
    const nf = path.join(ROOT, '404.html');
    return send(res, 404, { 'Content-Type': TYPES['.html'] }, req.method === 'HEAD' ? '' : (fs.existsSync(nf) ? fs.readFileSync(nf) : 'Not found'));
  }
  const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
  let body = fs.readFileSync(file);
  if (rel === '/sw.js') {
    /* A new version whenever any file changed since the last build. */
    const v = stampOf(Math.max(latest(), st.mtimeMs));
    body = Buffer.from(body.toString('utf8').replace(/(version )\d+/, '$1' + v).replace(/\}\)\("\d+",/, '})("' + v + '",'));
  }
  /* The AI engine's copies are Brotli files: sent with the header the live site sends (scripts/deploy.sh). */
  const br = /^\/assets\/engine\/[\w-]+\.wasm$/.test(rel) ? { 'Content-Encoding': 'br' } : {};
  send(res, 200, Object.assign({ 'Content-Type': type, 'Content-Length': body.length }, br), req.method === 'HEAD' ? '' : body);
}).listen(PORT, '127.0.0.1', () => {
  console.log(`JustEdit preview: http://127.0.0.1:${PORT}/  (serving ${ROOT}, never cached)`);
  console.log('After saving a change, switch back to the tab: it offers the new version. Your saved work is kept.');
});

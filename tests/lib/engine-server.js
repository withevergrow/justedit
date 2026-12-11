/* The site on a port of its own, with the AI engine's compressed copies (assets/engine/) sent right or wrong on request.
   Used by tests/ai-engine.test.js and tests/engine-matrix.js.
     const s = await start(port?); s.fault = { copy: 'corrupt', full: '500', switch: 'off', prelude: '...' }; s.log; s.close()
   copy:   ok | no-header | truncated | short | corrupt | html | 404 | 500 | stall | silent | slow
   full:   ok | 500 | stall
   prelude: code put in front of le-ai-engine.js, so a worker can be made to look like an older browser. */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const ROOT = path.resolve(__dirname, '..', '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.onnx': 'application/octet-stream' };
const FILES = require('../../assets/js/le-ai-engine.js').FILES;
const COPY = Object.fromEntries(Object.entries(FILES).map(([full, f]) => ['/' + f.copy, '/' + full]));
const FULL = new Set(Object.keys(FILES).map((f) => '/' + f));
const made = {};   /* quick Brotli of a changed engine, kept */
function broken(full, how) {
  return made[how + full] = made[how + full] || (() => {
    let raw = Buffer.from(fs.readFileSync(path.join(ROOT, full)));
    if (how === 'short') raw = raw.subarray(0, raw.length - 4096);
    if (how === 'corrupt') raw[raw.length >> 1] ^= 0x55;
    return zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 3 } });
  })();
}
function start(port, o) {
  const s = { fault: {}, log: [], sockets: new Set(), cors: !!(o && o.isolated) };
  s.count = (re) => s.log.filter((l) => re.test(l)).length;
  s.copies = () => s.count(/^\/assets\/engine\/.*\.wasm/);
  s.fulls = () => s.log.filter((l) => FULL.has(l)).length;
  s.reset = (fault) => { s.fault = fault || {}; s.log.length = 0; };
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p === '/__blank') { res.writeHead(200, { 'Content-Type': TYPES['.html'] }); res.end('<!doctype html><meta charset=utf-8><title>t</title><link rel="icon" href="data:,"><body>'); return; }
    if (p.endsWith('/')) p += 'index.html';
    s.log.push(p);
    const f = s.fault, file = path.join(ROOT, p), head = { 'Content-Type': TYPES[path.extname(p).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' };
    if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
    const code = (n) => { res.writeHead(n, { 'Content-Type': 'text/plain' }); res.end(String(n)); };
    if (p === '/assets/engine/engine.json' && f.switch) { if (f.switch === '404') return code(404); if (f.switch === 'silent') return; res.writeHead(200, head); res.end(JSON.stringify({ compressed: f.switch !== 'off' })); return; }
    if (p === '/assets/js/le-ai-engine.js' && f.prelude) { res.writeHead(200, head); res.end(';(function(){' + f.prelude + '})();\n' + fs.readFileSync(file, 'utf8')); return; }
    if (FULL.has(p) && f.full && f.full !== 'ok') { if (f.full === '500') return code(500); if (f.full === 'stall') { res.writeHead(200, head); res.write(fs.readFileSync(file).subarray(0, 65536)); return; } }
    let buf;
    /* LE_MODELS_FROM: another checkout whose git-ignored models (assets/models/) may be read */
    try { buf = fs.readFileSync(file); } catch (e) { try { if (!process.env.LE_MODELS_FROM || p.indexOf('/assets/models/')) throw e; buf = fs.readFileSync(path.join(process.env.LE_MODELS_FROM, p)); } catch (e2) { return code(404); } }
    if (COPY[p]) {
      const how = f.copy || 'ok', full = COPY[p].slice(1);
      if (how === '404') return code(404);
      if (how === '500') return code(500);
      if (how === 'silent') return;
      if (how === 'html') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<h1>Sign in to the hotel network</h1>'); return; }
      if (how !== 'no-header') head['Content-Encoding'] = 'br';
      if (how === 'short' || how === 'corrupt') buf = broken(full, how);
      if (how === 'truncated') buf = buf.subarray(0, buf.length >> 1);
      if (how === 'stall') { res.writeHead(200, head); res.write(buf.subarray(0, 300000)); return; }
      if (how === 'slow') { res.writeHead(200, head); let at = 0; const t = setInterval(() => { if (at >= buf.length) { clearInterval(t); res.end(); } else { res.write(buf.subarray(at, at += 100000)); } }, 60); res.on('close', () => clearInterval(t)); return; }
      head['Content-Length'] = buf.length;
    }
    res.writeHead(200, head); res.end(buf);
  });
  server.on('connection', (c) => { s.sockets.add(c); c.on('close', () => s.sockets.delete(c)); });
  s.close = () => { s.sockets.forEach((c) => c.destroy()); server.close(); };
  return new Promise((ok) => server.listen(port || 0, '127.0.0.1', () => { s.base = 'http://127.0.0.1:' + server.address().port; ok(s); }));
}
/* In the page: one real cut-out with the smallest model. → { ms, sum (of the mask), cover } */
async function cut(page, base, model) {
  await page.evaluate(() => window.LE && LE.bgRemove ? 0 : new Promise((ok, no) => { const t = document.createElement('script'); t.src = '/assets/js/le-bgremove.js'; t.onload = ok; t.onerror = no; document.head.appendChild(t); }));
  return page.evaluate(async (mod) => {
    const c = document.createElement('canvas'); c.width = 480; c.height = 480;
    const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 480, 480); g.addColorStop(0, '#cfe3ff'); g.addColorStop(1, '#eef6e8');
    x.fillStyle = g; x.fillRect(0, 0, 480, 480); x.fillStyle = '#b3261e'; x.beginPath(); x.arc(240, 250, 120, 0, 7); x.fill(); x.fillStyle = '#402020'; x.fillRect(220, 90, 24, 60);
    const t0 = performance.now(), seen = [];
    const r = await LE.bgRemove.cutout(c, { model: mod || 'u2netp', onProgress: (p) => { if (p.stage === 'engine') seen.push(p); } });
    const d = r.mask.getContext('2d').getImageData(0, 0, r.width, r.height).data; let sum = 0; for (let i = 3; i < d.length; i += 4) sum = (sum * 31 + d[i]) % 2147483647;
    return { ms: Math.round(performance.now() - t0), sum, cover: r.coverage, progress: seen.map((p) => Math.round(p.fraction * 100)), total: seen.length ? seen[0].total : 0 };
  }, model || null);
}
module.exports = { start, cut, FILES, COPY, FULL };

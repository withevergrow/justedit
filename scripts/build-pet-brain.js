#!/usr/bin/env node
'use strict';
/* Builds assets/data/pet-brain.json: the pet companion's answer index for "Smarter answers" (le-pet-brain.js).
 *   node scripts/build-pet-brain.js
 * Every photo-studio help entry (title + short line) and every pet intent phrasing (le-studio-pets.js INTENTS .ex)
 * becomes a 384-number unit vector, made by the SAME code the app runs (le-pet-brain.js + its worker, in Chromium via
 * Playwright), so the index and a person's question are always encoded alike. Vectors are stored as 8-bit integers
 * (one shared scale) in base64. Re-run after help text or intents change.
 * The model (22.97 MB, SHA-256 checked) is downloaded once from Hugging Face at the pinned revision into
 * assets/models/embed/minilm-l6-q8.onnx (git-ignored; deploy it too if you want a self-hosted fallback). */
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'assets/data/pet-brain.json');
const MODEL_FILE = path.join(ROOT, 'assets/models/embed/minilm-l6-q8.onnx');
const MODEL_URL = 'https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/751bff37182d3f1213fa05d7196b954e230abad9/onnx/model_quantized.onnx';
const MODEL_SHA = 'afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1';

async function ensureModel() {
  const ok = (buf) => crypto.createHash('sha256').update(buf).digest('hex') === MODEL_SHA;
  if (fs.existsSync(MODEL_FILE) && ok(fs.readFileSync(MODEL_FILE))) return;
  console.log('Downloading the model from Hugging Face (23 MB, once)…');
  const res = await fetch(MODEL_URL);
  if (!res.ok) throw new Error('model download: ' + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  if (!ok(buf)) throw new Error('model checksum mismatch');
  fs.mkdirSync(path.dirname(MODEL_FILE), { recursive: true });
  fs.writeFileSync(MODEL_FILE, buf);
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.txt': 'text/plain', '.onnx': 'application/octet-stream', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
function serve() {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((resolve) => srv.listen(0, '127.0.0.1', () => resolve(srv)));
}

(async function main() {
  await ensureModel();
  const { chromium } = require('playwright');
  const srv = await serve();
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    /* The page asks Hugging Face first: answer from the local copy so the build needs the network only once. */
    await ctx.route(/huggingface\.co\/Xenova\/all-MiniLM-L6-v2/, (route) => route.fulfill({ status: 200, contentType: 'application/octet-stream', body: fs.readFileSync(MODEL_FILE) }));
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.error('page:', e.message));
    await page.addInitScript(() => { try { localStorage.setItem('le-pet2', JSON.stringify({ pet: 'cat' })); } catch (e) {} });
    await page.goto(base + '/studio/');
    await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene, null, { timeout: 30000 });
    await page.waitForFunction(() => window.LEStudioPets, null, { timeout: 30000 });
    await page.addScriptTag({ url: base + '/assets/js/le-pet-brain.js' });
    const out = await page.evaluate(async () => {
      const P = window.LEStudioPets, B = window.LE.petBrain;
      const docs = await P._helpDocs(), ids = [], texts = [];
      docs.forEach((d) => { ids.push('h:' + d.id); texts.push(d.text); });
      P._intents().forEach((it) => it.ex.forEach((t) => { ids.push('i:' + it.k); texts.push(t); }));
      const t0 = performance.now();
      const vecs = await B.embed(texts);
      const dim = vecs[0].length;
      let max = 0;
      vecs.forEach((v) => { for (let i = 0; i < dim; i++) max = Math.max(max, Math.abs(v[i])); });
      const scale = 127 / max, q = new Int8Array(vecs.length * dim);
      vecs.forEach((v, n) => { for (let i = 0; i < dim; i++) q[n * dim + i] = Math.round(v[i] * scale); });
      let bin = '';
      const u = new Uint8Array(q.buffer);
      for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
      return { ids, dim, scale, vec: btoa(bin), ms: Math.round(performance.now() - t0), help: docs.length };
    });
    const json = { about: 'Pet companion answer index (scripts/build-pet-brain.js): help entries (h:) and intent phrasings (i:) as 8-bit unit vectors from all-MiniLM-L6-v2; dot product / scale = cosine.', model: 'Xenova/all-MiniLM-L6-v2@751bff37182d3f1213fa05d7196b954e230abad9 onnx/model_quantized.onnx', dim: out.dim, scale: Math.round(out.scale * 1000) / 1000, ids: out.ids, vec: out.vec };
    fs.writeFileSync(OUT, JSON.stringify(json));
    console.log('Wrote ' + path.relative(ROOT, OUT) + ': ' + out.ids.length + ' vectors (' + out.help + ' help entries), ' + Math.round(fs.statSync(OUT).size / 1024) + ' KB, embedded in ' + out.ms + ' ms.');
  } finally {
    await browser.close();
    srv.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });

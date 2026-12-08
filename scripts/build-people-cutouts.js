#!/usr/bin/env node
/* Cut-out people for the job-role banners and the maker designs (scripts/design-templates/role-banners.js, maker-cutouts.js):
   real photos from Pixabay (Pixabay Content License), cut out once with JustEdit's own high-quality remover (the "Best
   for people" model, BEN2 with soft hair edges: the same model and matte an agent asks for with
   `image.cutout { model: "ben2", matte: true }`), cropped to the person and stored as transparent WebP in the stock library
   (category people-photo, ids people-photo-40 and up, tag "cutout"). Templates name them by id (L.S('people-photo-41')).

     node scripts/build-people-cutouts.js             every planned cut-out not on disk yet
     node scripts/build-people-cutouts.js --only 41,52 just these (made again)

   Pixabay key: secrets/pixabay.key.json of this checkout or, in a git worktree, of the main checkout ({ apiKey | key }). The key
   is read here only, used in the request, never printed or written, and redacted from errors. The model is not in the
   repository (docs/DOWNLOADS.md): it is served from assets/models/pro/ of this checkout, the main checkout or LE_MODEL_ROOT.
   Needs installed Chrome (or LE_CHANNEL=msedge) with WebGPU, and Python 3 with Pillow for the WebP encoding. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawnSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const CAT = 'people-photo';
const DIR = path.join(ROOT, 'assets', 'photos', 'stock', CAT);
const MANIFEST = path.join(ROOT, 'assets', 'data', 'stock-local.json');
const args = process.argv.slice(2);
const ONLY = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;

/* n, Pixabay photo id, alt (the scene only, no nationality words), tags. */
const PLAN = require('./people-cutouts-plan.json');

function roots() {
  const out = [ROOT];
  if (process.env.LE_MODEL_ROOT) out.push(path.resolve(process.env.LE_MODEL_ROOT));
  const g = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: ROOT });
  if (g.status === 0) { const main = path.resolve(ROOT, g.stdout.toString().trim(), '..'); if (main !== ROOT) out.push(main); }
  return out;
}
let KEY = '';
function redact(s) { s = String(s == null ? '' : s); return KEY ? s.split(KEY).join('[redacted]').split(encodeURIComponent(KEY)).join('[redacted]') : s; }
function loadKey() {
  for (const r of roots()) {
    const f = path.join(r, 'secrets', 'pixabay.key.json');
    if (!fs.existsSync(f)) continue;
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    KEY = String(j && (j.apiKey || j.PIXABAY_API_KEY || j.key) || '').trim();
    if (KEY) return;
  }
  KEY = String(process.env.PIXABAY_API_KEY || '').trim();
  if (!KEY) throw new Error('no Pixabay key (secrets/pixabay.key.json or PIXABAY_API_KEY)');
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.onnx': 'application/octet-stream' };
function serve(tmp) {
  const all = roots();
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0].split('#')[0]);
      if (p.endsWith('/')) p += 'index.html';
      let file = null;
      if (/^\/__src\/[\w.-]+$/.test(p)) file = path.join(tmp, path.basename(p));
      else {
        const list = /^\/assets\/models\//.test(p) ? all : [ROOT];
        file = list.map((r) => path.join(r, p)).find((f) => list.some((r) => f.startsWith(r)) && fs.existsSync(f) && fs.statSync(f).isFile());
      }
      if (!file || !fs.existsSync(file)) { res.writeHead(404); res.end('Not found'); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, base: 'http://127.0.0.1:' + server.address().port }));
  });
}

/* Crop to the person (alpha above a whisper), long side 1280 at most, transparent WebP under 380 KB, and a 400 px thumbnail. */
const PY = String.raw`
import sys, os
from PIL import Image
src, out, th = sys.argv[1], sys.argv[2], sys.argv[3]
im = Image.open(src).convert('RGBA')
a = im.getchannel('A').point(lambda v: 255 if v > 10 else 0)
box = a.getbbox()
im = im.crop(box)
def fit(im, side):
    s = side / max(im.size)
    return im.copy() if s >= 1 else im.resize((round(im.size[0]*s), round(im.size[1]*s)), Image.LANCZOS)
b = fit(im, 1280)
q = 84
b.save(out, 'WEBP', quality=q, method=6, alpha_quality=90)
while os.path.getsize(out) > 380000 and q > 50:
    q -= 6; b.save(out, 'WEBP', quality=q, method=6, alpha_quality=85)
fit(im, 400).save(th, 'WEBP', quality=76, method=6)
print(b.size[0], b.size[1])
`;
function python() {
  for (const c of [['py', ['-3']], ['python3', []], ['python', []]]) {
    const r = spawnSync(c[0], c[1].concat(['-c', 'import PIL']), { encoding: 'utf8' });
    if (r.status === 0) return c;
  }
  throw new Error('Python 3 with Pillow is needed to encode WebP');
}
function writeManifest(man) {
  const head = JSON.stringify({ version: man.version, generator: man.generator });
  fs.writeFileSync(MANIFEST, head.slice(0, -1) + ',"images":[\n' + man.images.map((m) => JSON.stringify(m)).join(',\n') + '\n]}\n');
}

async function main() {
  loadKey();
  const py = python();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'le-cut-'));
  const man = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  const todo = PLAN.filter((p) => (ONLY ? ONLY.indexOf(String(p.n)) >= 0 : !fs.existsSync(path.join(DIR, CAT + '-' + p.n + '.webp')) || !man.images.some((m) => m.id === CAT + '-' + p.n)));
  if (!todo.length) { console.log('All ' + PLAN.length + ' cut-outs are on disk.'); return; }
  const { server, base } = await serve(tmp);
  const browser = await chromium.launch({ channel: process.env.LE_CHANNEL || 'chrome', args: ['--enable-unsafe-webgpu'] });
  try {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    await ctx.route(/huggingface\.co|agents\.(?:justedit\.io|justedit\.io)/, (r) => r.abort());
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log('  pageerror', e.message.slice(0, 160)));
    await page.goto(base + '/labs/bg-remove/', { waitUntil: 'load' });
    await page.waitForFunction(() => window.LE && LE.bgRemove);
    for (const p of todo) {
      const id = CAT + '-' + p.n;
      try {
        const q = 'https://pixabay.com/api/?key=' + encodeURIComponent(KEY) + '&id=' + p.pixabay;
        const res = await fetch(q);
        const text = await res.text();
        if (!res.ok) throw new Error('lookup ' + res.status + ' ' + redact(text).slice(0, 120));
        const h = JSON.parse(text).hits[0];
        if (!h) throw new Error('no such Pixabay photo ' + p.pixabay);
        const img = await fetch(h.largeImageURL);
        if (!img.ok) throw new Error('download ' + img.status);
        fs.writeFileSync(path.join(tmp, id + '.jpg'), Buffer.from(await img.arrayBuffer()));
        const t0 = Date.now();
        const out = await page.evaluate(async (src) => {
          const im = new Image(); im.src = src; await im.decode();
          const r = await LE.bgRemove.cutout(im, { model: 'ben2', matte: true, maxSide: 2048 });
          return { url: LE.bgRemove.applyMask(im, r.mask).toDataURL('image/png'), cov: r.coverage, model: r.model };
        }, '/__src/' + id + '.jpg');
        if (!/ben2/.test(out.model || '')) throw new Error('cut with ' + out.model + ', not BEN2');
        const png = path.join(tmp, id + '.png');
        fs.writeFileSync(png, Buffer.from(out.url.split(',')[1], 'base64'));
        fs.mkdirSync(DIR, { recursive: true });
        const file = path.join(DIR, id + '.webp');
        const r = spawnSync(py[0], py[1].concat(['-c', PY, png, file, path.join(DIR, id + '-t.webp')]), { encoding: 'utf8' });
        if (r.status !== 0) throw new Error('encode failed ' + String(r.stderr).slice(0, 300));
        const [w, hh] = r.stdout.trim().split(/\s+/).map(Number);
        const row = { id, cat: CAT, file: 'assets/photos/stock/' + CAT + '/' + id + '.webp', thumb: 'assets/photos/stock/' + CAT + '/' + id + '-t.webp', w, h: hh,
          alt: p.alt, tags: p.tags.concat(['cutout', 'people']), model: 'photo/pixabay',
          credit: { source: 'Pixabay', url: h.pageURL, author: h.user, license: 'Pixabay Content License', licenseUrl: 'https://pixabay.com/service/license-summary/', pixabayId: h.id, edit: 'Background removed with JustEdit (BEN2), cropped' } };
        const i = man.images.findIndex((m) => m.id === id);
        if (i >= 0 && man.images[i].picker) row.picker = man.images[i].picker;
        if (i >= 0) man.images[i] = row; else man.images.push(row);
        writeManifest(man);
        console.log(id, w + 'x' + hh, Math.round(fs.statSync(file).size / 1024) + ' KB', 'coverage ' + (out.cov || 0).toFixed(2), (Date.now() - t0) + ' ms', h.user);
      } catch (e) { console.log(id, 'error', redact(e.message)); }
    }
  } finally {
    await browser.close();
    server.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
main().catch((e) => { console.error(redact(e.message)); process.exit(1); });

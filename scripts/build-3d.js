#!/usr/bin/env node
/* Builds the 3D objects (docs/3D.md): every model in scripts/three-d/models.js becomes
   assets/data/3d/models/<id>.glb (quantized, no textures) and assets/data/3d/thumbs/<id>.webp (256 px, the default view),
   listed in assets/data/3d/index.json. Needs Playwright (Chromium with SwiftShader WebGL).
   node scripts/build-3d.js [id ...]   (no ids: all of them)
   node scripts/build-3d.js --manifest  (only rewrite index.json from the models and the GLB files on disk) */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'assets', 'data', '3d');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.webp': 'image/webp' };

/* The colours a person can change, read back from the GLB: the main and accent materials (sRGB hex). */
function roles(file) {
  const b = fs.readFileSync(file), json = JSON.parse(b.slice(20, 20 + b.readUInt32LE(12)).toString());
  const hex = (f) => '#' + f.slice(0, 3).map((c) => { const s = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; return ('0' + Math.round(Math.max(0, Math.min(1, s)) * 255).toString(16)).slice(-2); }).join('').toUpperCase();
  const out = {};
  (json.materials || []).forEach((m) => { if ((m.name === 'main' || m.name === 'accent') && !out[m.name]) out[m.name] = hex((m.pbrMetallicRoughness && m.pbrMetallicRoughness.baseColorFactor) || [1, 1, 1, 1]); });
  return out;
}

(async () => {
  const only = process.argv.slice(2).filter((a) => a !== '--manifest');
  const manifestOnly = process.argv.includes('--manifest');
  fs.mkdirSync(path.join(OUT, 'models'), { recursive: true });
  fs.mkdirSync(path.join(OUT, 'thumbs'), { recursive: true });
  const browser = manifestOnly ? null : await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = manifestOnly ? null : await browser.newPage();
  if (manifestOnly) { const { list, cats } = await listOnly(); return writeManifest(list, cats); }
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text()); });
  page.on('pageerror', (e) => console.log('[page error]', e.message));
  await page.route('http://le.local/**', (route) => {
    const rel = decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\/+/, '');
    const f = path.join(ROOT, rel);
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return route.fulfill({ status: 404, body: 'missing' });
    route.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' } });
  });
  await page.goto('http://le.local/scripts/three-d/build.html');
  await page.waitForFunction(() => window.ready === true, null, { timeout: 60000 });
  const list = await page.evaluate(() => window.list());
  const cats = await page.evaluate(() => window.cats());
  const ids = list.map((d) => d.id).filter((id) => !only.length || only.includes(id));
  const stats = {};
  for (let i = 0; i < ids.length; i += 6) {
    const batch = ids.slice(i, i + 6);
    const res = await page.evaluate((b) => window.build(b), batch);
    res.forEach((r) => {
      fs.writeFileSync(path.join(OUT, 'models', r.id + '.glb'), Buffer.from(r.glb, 'base64'));
      fs.writeFileSync(path.join(OUT, 'thumbs', r.id + '.webp'), Buffer.from(r.thumb, 'base64'));
      stats[r.id] = r;
      console.log(r.id.padEnd(18), String(Math.round(Buffer.from(r.glb, 'base64').length / 1024)).padStart(4) + ' KB', r.verts + ' verts', r.tris + ' tris');
    });
  }
  await browser.close();
  writeManifest(list, cats);
})().catch((e) => { console.error(e); process.exit(1); });

/* The catalogue without building anything: models.js run in a page only for its list. */
async function listOnly() {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.route('http://le.local/**', (route) => {
    const rel = decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\/+/, '');
    const f = path.join(ROOT, rel);
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return route.fulfill({ status: 404, body: 'missing' });
    route.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' } });
  });
  await page.goto('http://le.local/scripts/three-d/build.html');
  await page.waitForFunction(() => window.ready === true, null, { timeout: 60000 });
  const list = await page.evaluate(() => window.list()), cats = await page.evaluate(() => window.cats());
  await browser.close();
  return { list, cats };
}

function writeManifest(list, cats) {
  /* The manifest lists every model whose file exists (a partial build keeps the others). */
  const models = list.filter((d) => fs.existsSync(path.join(OUT, 'models', d.id + '.glb'))).map((d) => {
    const r = roles(path.join(OUT, 'models', d.id + '.glb'));
    const o = { id: d.id, name: d.name, cat: d.cat, tags: d.tags.split(/\s+/).filter(Boolean), main: r.main || d.main };
    if (r.accent) o.accent = r.accent;
    if (d.view) o.view = d.view;
    o.kb = Math.round(fs.statSync(path.join(OUT, 'models', d.id + '.glb')).size / 1024);
    return o;
  });
  const manifest = {
    version: 1,
    note: 'Generated by scripts/build-3d.js from scripts/three-d/models.js. Original JustEdit models, CC0-1.0. Files: models/<id>.glb, thumbs/<id>.webp.',
    licence: 'CC0-1.0',
    cats: cats.map(([id, title]) => ({ id, title })).filter((c) => models.some((m) => m.cat === c.id)),
    models
  };
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(manifest, null, 1) + '\n');
  const total = models.reduce((a, m) => a + m.kb, 0);
  console.log(models.length + ' models, ' + (total / 1024).toFixed(2) + ' MB of GLB');
}

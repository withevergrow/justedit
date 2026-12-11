#!/usr/bin/env node
'use strict';
/* Fills tools/le-cli/site/ with the app files the engine and `justedit serve` need, so a published package works
   without the repository. Runs from `npm pack` / `npm publish` (prepack); `--clean` removes the copy (postpack).
   The copy is never committed (tools/le-cli/.gitignore). Large optional data is left out: background-remover and
   OCR models, the onnx and tesseract runtimes, screenshots. Heavy files (lib/assets.js HEAVY: stock photos, the font
   library, big icon / illustration / 3D / collage / template data) are not copied either: they are listed in
   site/assets/data/asset-store.json (path → sha256, bytes) and fetched on demand from https://agents.justedit.io/. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { isHeavy, MANIFEST } = require('../lib/assets');

const PKG = path.resolve(__dirname, '..');
const REPO = path.resolve(PKG, '..', '..');
const OUT = path.join(PKG, 'site');

if (process.argv.includes('--clean')) {
  fs.rmSync(OUT, { recursive: true, force: true });
  process.exit(0);
}
if (!fs.existsSync(path.join(REPO, 'studio', 'index.html'))) {
  console.error('prepack: run this from a JustEdit checkout (studio/index.html not found at ' + REPO + ').');
  process.exit(1);
}

const SKIP_TOP = new Set(['.git', '.github', '.claude', '.benchtmp', 'secrets', 'dist', 'node_modules', 'tests', 'scripts', 'infra', 'tools', 'labs', 'agent-kit', 'sw.js']);
const SKIP = [
  /^assets\/models\//, /^assets\/vendor\/ort/, /^assets\/engine\//, /^assets\/vendor\/tesseract\//, /^assets\/screenshots\//,
  /* Website-only media: page and tool usage clips, launch GIFs and design-review files. */
  /^assets\/media\//, /^docs\/(launch|redesign)\//,
  /(^|\/)\.[^/]+$/, /\.md$/
];
const KEEP_DOCS = ['docs/FORMAT-DESIGN.md', 'docs/AGENT-CLI.md', 'docs/FORMAT-BRAND.md', 'docs/DESIGN-AS-CODE.md'];

let files = 0, bytes = 0, heavyBytes = 0;
const heavy = {};
function copy(rel) {
  if (isHeavy(rel)) {
    const buf = fs.readFileSync(path.join(REPO, rel));
    heavy[rel] = { sha256: crypto.createHash('sha256').update(buf).digest('hex'), bytes: buf.length };
    heavyBytes += buf.length;
    return;
  }
  const src = path.join(REPO, rel), dst = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  files++; bytes += fs.statSync(src).size;
}
function walk(rel) {
  for (const name of fs.readdirSync(path.join(REPO, rel))) {
    const r = rel ? rel + '/' + name : name;
    if (!rel && SKIP_TOP.has(name)) continue;
    if (name.startsWith('.')) continue; // dot folders and files (local scratch, editor state) never ship
    if (!rel && name === 'docs') continue;
    const st = fs.lstatSync(path.join(REPO, r));
    if (st.isSymbolicLink()) continue;
    if (st.isDirectory()) { if (!SKIP.some((re) => re.test(r + '/'))) walk(r); continue; }
    if (SKIP.some((re) => re.test(r))) continue;
    copy(r);
  }
}
fs.rmSync(OUT, { recursive: true, force: true });
walk('');
KEEP_DOCS.forEach((d) => { if (fs.existsSync(path.join(REPO, d))) copy(d); });
{
  const sorted = {};
  Object.keys(heavy).sort().forEach((k) => { sorted[k] = heavy[k]; });
  const dst = path.join(OUT, MANIFEST);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, JSON.stringify({ version: 1, origin: 'https://agents.justedit.io/', files: sorted }) + '\n');
}
/* Hard stop: nothing that looks like a secret or local scratch may ever be packed. */
const FORBIDDEN = /(^|\/)(secrets|dist|\.[^/]+)(\/|$)|\.key(\.json)?$|\.pem$/i;
(function check(rel) {
  for (const name of fs.readdirSync(path.join(OUT, rel))) {
    const r = rel ? rel + '/' + name : name;
    if (FORBIDDEN.test(r)) { fs.rmSync(OUT, { recursive: true, force: true }); console.error('prepack: refused, forbidden file in package: site/' + r); process.exit(1); }
    if (fs.lstatSync(path.join(OUT, r)).isDirectory()) check(r);
  }
})('');
console.log('prepack: copied ' + files + ' files (' + (bytes / 1048576).toFixed(1) + ' MB) into ' + path.relative(process.cwd(), OUT) +
  '; ' + Object.keys(heavy).length + ' heavy files (' + (heavyBytes / 1048576).toFixed(1) + ' MB) left to the asset store');
